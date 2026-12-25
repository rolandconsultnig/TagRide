const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const jwt = require("jsonwebtoken");

const challengeRepository = require("../repositories/phoneVerification.repository");
const smsService = require("../services/sms.service");
const phoneService = require("../services/phoneVerification.service");
const { normalizePhoneNumber } = require("../utils/phone.util");
const { validateRuntimeConfig } = require("../config/runtime");

const SECRET = "phone-verification-test-secret-at-least-32-characters";

function configure(t, enabled = true) {
  const previous = {
    JWT_SECRET: process.env.JWT_SECRET,
    PHONE_VERIFICATION_ENABLED: process.env.PHONE_VERIFICATION_ENABLED,
  };
  process.env.JWT_SECRET = SECRET;
  process.env.PHONE_VERIFICATION_ENABLED = enabled ? "true" : "false";
  t.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
}

function response() {
  return {
    statusCode: null,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
}

test("Phone normalization accepts Nigerian local and international formats", () => {
  assert.equal(normalizePhoneNumber("08012345678"), "2348012345678");
  assert.equal(normalizePhoneNumber("8012345678"), "2348012345678");
  assert.equal(normalizePhoneNumber("+234 801 234 5678"), "2348012345678");
  assert.equal(normalizePhoneNumber("123456"), null);
});

test("Phone verification start stores a hash and sends only to the normalized phone", async (t) => {
  configure(t);
  let stored;
  let sent;
  t.mock.method(challengeRepository, "createChallenge", async (input) => {
    stored = input;
    return { id: input.id };
  });
  t.mock.method(smsService, "sendTransactionalSms", async (phone, message) => {
    sent = { phone, message };
    return { messageId: "test-message" };
  });

  const result = await phoneService.startPhoneVerification({
    phone: "08012345678",
    userType: "user",
  });
  const otp = sent.message.match(/\b\d{6}\b/)[0];
  const expectedHash = crypto.createHmac("sha256", SECRET).update(otp).digest("hex");
  assert.equal(sent.phone, "2348012345678");
  assert.equal(stored.otpHash, expectedHash);
  assert.equal(stored.otpHash.includes(otp), false);
  assert.equal(JSON.stringify(result).includes(otp), false);
  assert.equal(result.challengeId, stored.id);
});

test("Phone verification discards an unsent challenge when the provider fails", async (t) => {
  configure(t);
  let discarded;
  t.mock.method(challengeRepository, "createChallenge", async ({ id }) => ({ id }));
  t.mock.method(challengeRepository, "discardChallenge", async (id) => {
    discarded = id;
  });
  t.mock.method(smsService, "sendTransactionalSms", async () => {
    const error = new Error("Provider unavailable");
    error.code = "SMS_DELIVERY_FAILED";
    throw error;
  });
  await assert.rejects(
    phoneService.startPhoneVerification({ phone: "8012345678", userType: "driver" }),
    (error) => error.code === "SMS_DELIVERY_FAILED"
  );
  assert.ok(discarded);
});

test("Phone verification rejects expired, incorrect, and exhausted codes", async (t) => {
  configure(t);
  const input = {
    challengeId: crypto.randomUUID(),
    phone: "8012345678",
    userType: "user",
    otp: "123456",
  };
  for (const [status, code, httpStatus] of [
    ["expired", "OTP_EXPIRED", 400],
    ["invalid", "OTP_INVALID", 400],
    ["attempts_exceeded", "OTP_ATTEMPTS_EXCEEDED", 429],
  ]) {
    t.mock.method(challengeRepository, "verifyChallenge", async () => ({ status }));
    await assert.rejects(
      phoneService.verifyPhoneVerification(input),
      (error) => error.code === code && error.status === httpStatus
    );
    challengeRepository.verifyChallenge.mock.restore();
  }
});

test("Phone verification issues a short-lived role and phone-bound token", async (t) => {
  configure(t);
  const challengeId = crypto.randomUUID();
  t.mock.method(challengeRepository, "verifyChallenge", async () => ({
    status: "verified",
    challengeId,
  }));
  const result = await phoneService.verifyPhoneVerification({
    challengeId,
    phone: "8012345678",
    userType: "driver",
    otp: "123456",
  });
  const payload = jwt.verify(result.phoneVerificationToken, SECRET);
  assert.equal(payload.purpose, "phone-verification");
  assert.equal(payload.phone, "2348012345678");
  assert.equal(payload.userType, "driver");
  assert.equal(payload.challengeId, challengeId);
  assert.ok(payload.exp - payload.iat <= 900);
});

test("Registration rejects missing, tampered, mismatched, and wrong-role tokens", (t) => {
  configure(t);
  assert.throws(
    () => phoneService.assertRegistrationPhoneVerified(null, "8012345678", "user"),
    (error) => error.code === "PHONE_VERIFICATION_REQUIRED"
  );
  const token = jwt.sign(
    {
      purpose: "phone-verification",
      phone: "2348012345678",
      userType: "user",
      challengeId: crypto.randomUUID(),
    },
    SECRET,
    { expiresIn: "15m" }
  );
  assert.throws(
    () => phoneService.assertRegistrationPhoneVerified(`${token}x`, "8012345678", "user"),
    (error) => error.code === "PHONE_VERIFICATION_INVALID"
  );
  assert.throws(
    () => phoneService.assertRegistrationPhoneVerified(token, "8012345699", "user"),
    (error) => error.code === "PHONE_VERIFICATION_MISMATCH"
  );
  assert.throws(
    () => phoneService.assertRegistrationPhoneVerified(token, "8012345678", "driver"),
    (error) => error.code === "PHONE_VERIFICATION_MISMATCH"
  );
  assert.deepEqual(
    phoneService.assertRegistrationPhoneVerified(token, "08012345678", "user"),
    { phone: "2348012345678", userType: "user", phoneVerified: true }
  );
});

test("Development registration remains compatible only when explicitly disabled", (t) => {
  configure(t, false);
  assert.deepEqual(
    phoneService.assertRegistrationPhoneVerified(null, "8012345678", "user"),
    { phone: "2348012345678", userType: "user", phoneVerified: false }
  );
});

test("Rider and Driver controllers require verification and persist phoneVerified", async (t) => {
  configure(t);
  const accounts = require("../repositories/accounts.repository");
  const userService = require("../services/user.service");
  const driverService = require("../services/driver.service");
  const emailService = require("../services/emailVerification.service");
  t.mock.method(emailService, "sendAccountVerificationEmail", async () => {});
  t.mock.method(accounts, "findUserByEmail", async () => null);
  t.mock.method(accounts, "findDriverByEmail", async () => null);
  let savedUser;
  let savedDriver;
  t.mock.method(userService, "createUser", async (...args) => {
    savedUser = args;
    return {
      _id: "user-id",
      fullname: { firstname: "Test", lastname: "Rider" },
      email: "rider@example.net",
      phone: args[4],
      phoneVerified: args[5],
      rides: [],
      emailVerified: false,
      generateAuthToken: () => "auth-token",
    };
  });
  t.mock.method(driverService, "createDriver", async (...args) => {
    savedDriver = args;
    return {
      _id: "driver-id",
      fullname: { firstname: "Test", lastname: "Driver" },
      email: "driver@example.net",
      phone: args[4],
      phoneVerified: args[9],
      vehicle: {},
      rides: [],
      status: "inactive",
      emailVerified: false,
      generateAuthToken: () => "auth-token",
    };
  });
  const userControllerPath = require.resolve("../controllers/user.controller");
  const driverControllerPath = require.resolve("../controllers/driver.controller");
  delete require.cache[userControllerPath];
  delete require.cache[driverControllerPath];
  t.after(() => {
    delete require.cache[userControllerPath];
    delete require.cache[driverControllerPath];
  });
  const userController = require(userControllerPath);
  const driverController = require(driverControllerPath);
  const baseUser = {
    fullname: { firstname: "Test", lastname: "Rider" },
    email: "rider@example.net",
    password: "password123",
    phone: "8012345678",
  };
  await assert.rejects(
    userController.registerUser({ body: baseUser }, response()),
    (error) => error.code === "PHONE_VERIFICATION_REQUIRED"
  );
  const userToken = jwt.sign(
    {
      purpose: "phone-verification",
      phone: "2348012345678",
      userType: "user",
      challengeId: crypto.randomUUID(),
    },
    SECRET
  );
  const userResponse = response();
  await userController.registerUser(
    { body: { ...baseUser, phoneVerificationToken: userToken } },
    userResponse
  );
  assert.equal(userResponse.statusCode, 201);
  assert.equal(savedUser[5], true);
  assert.equal(userResponse.body.user.phoneVerified, true);

  const driverToken = jwt.sign(
    {
      purpose: "phone-verification",
      phone: "2348012345678",
      userType: "driver",
      challengeId: crypto.randomUUID(),
    },
    SECRET
  );
  const driverResponse = response();
  await driverController.registerDriver(
    {
      body: {
        ...baseUser,
        fullname: { firstname: "Test", lastname: "Driver" },
        email: "driver@example.net",
        phoneVerificationToken: driverToken,
        vehicle: { color: "Blue", number: "ABC123", capacity: 4, type: "car" },
      },
    },
    driverResponse
  );
  assert.equal(driverResponse.statusCode, 201);
  assert.equal(savedDriver[9], true);
  assert.equal(driverResponse.body.driver.phoneVerified, true);
});

test("SMS provider accepts only documented success and maps failures safely", async (t) => {
  const previous = {
    BULK_SMS_EMAIL: process.env.BULK_SMS_EMAIL,
    BULK_SMS_PASSWORD: process.env.BULK_SMS_PASSWORD,
  };
  process.env.BULK_SMS_EMAIL = "provider@example.net";
  process.env.BULK_SMS_PASSWORD = "not-a-real-secret";
  t.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  t.mock.method(globalThis, "fetch", async () => ({
    ok: true,
    json: async () => ({ status: "success", statusCode: 600, messageid: "id" }),
  }));
  assert.deepEqual(await smsService.sendTransactionalSms("2348012345678", "Test"), {
    messageId: "id",
  });
  globalThis.fetch.mock.restore();
  t.mock.method(globalThis, "fetch", async () => ({
    ok: true,
    json: async () => ({
      status: "success",
      statusCode: "609",
      messageid: "deferred-id",
      deferred: true,
      scheduledfor: "2026-12-11T08:30:00+01:00",
    }),
  }));
  await assert.rejects(
    smsService.sendTransactionalSms("2348012345678", "Test"),
    (error) => error.code === "SMS_DELIVERY_DEFERRED" && error.status === 503
  );
  globalThis.fetch.mock.restore();
  t.mock.method(globalThis, "fetch", async () => ({
    ok: true,
    json: async () => ({ status: "error", statusCode: "604" }),
  }));
  await assert.rejects(
    smsService.sendTransactionalSms("2348012345678", "Test"),
    (error) => error.code === "SMS_INSUFFICIENT_BALANCE" && !error.message.includes("not-a-real-secret")
  );
});

test("SMS provider diagnostics identify route errors without leaking secrets", async (t) => {
  const previous = {
    BULK_SMS_EMAIL: process.env.BULK_SMS_EMAIL,
    BULK_SMS_PASSWORD: process.env.BULK_SMS_PASSWORD,
  };
  process.env.BULK_SMS_EMAIL = "provider@example.net";
  process.env.BULK_SMS_PASSWORD = "not-a-real-secret";
  t.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  const logs = [];
  t.mock.method(console, "error", (...args) => logs.push(args.join(" ")));
  t.mock.method(globalThis, "fetch", async () => ({
    ok: true,
    json: async () => ({
      status: "error",
      statusCode: "608",
      message: "Route denied for 2348012345678; OTP 123456",
    }),
  }));

  await assert.rejects(
    smsService.sendTransactionalSms("2348012345678", "OTP 123456"),
    (error) => error.code === "SMS_ROUTE_NOT_AUTHORIZED" && error.status === 503
  );
  const output = logs.join("\n");
  assert.match(output, /608/);
  assert.match(output, /Route denied/);
  assert.match(output, /retrying promotional delivery/);
  assert.doesNotMatch(output, /2348012345678|123456|not-a-real-secret/);
});

test("SMS provider falls back to promotional delivery when transactional is unauthorised", async (t) => {
  const previous = {
    BULK_SMS_EMAIL: process.env.BULK_SMS_EMAIL,
    BULK_SMS_PASSWORD: process.env.BULK_SMS_PASSWORD,
    BULK_SMS_BASE_URL: process.env.BULK_SMS_BASE_URL,
  };
  process.env.BULK_SMS_EMAIL = "provider@example.net";
  process.env.BULK_SMS_PASSWORD = "not-a-real-secret";
  process.env.BULK_SMS_BASE_URL = "https://account.bulk-sms.ng/api/transactional/v2";
  t.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  const urls = [];
  t.mock.method(globalThis, "fetch", async (url) => {
    urls.push(String(url));
    if (String(url).includes("transactional")) {
      return {
        ok: true,
        json: async () => ({ status: "error", statusCode: "608" }),
      };
    }
    return {
      ok: true,
      json: async () => ({ status: "success", statusCode: "600", messageid: "promo-id" }),
    };
  });

  assert.deepEqual(await smsService.sendTransactionalSms("2348012345678", "Test"), {
    messageId: "promo-id",
  });
  assert.equal(urls.length, 2);
  assert.match(urls[1], /promotional\/send/);
});

test("Phone verification auto-enables when SMS credentials exist and the flag is unset", async (t) => {
  const { isPhoneVerificationEnabled } = require("../config/runtime");
  const previous = {
    PHONE_VERIFICATION_ENABLED: process.env.PHONE_VERIFICATION_ENABLED,
    BULK_SMS_EMAIL: process.env.BULK_SMS_EMAIL,
    BULK_SMS_PASSWORD: process.env.BULK_SMS_PASSWORD,
    JWT_SECRET: process.env.JWT_SECRET,
  };
  delete process.env.PHONE_VERIFICATION_ENABLED;
  process.env.BULK_SMS_EMAIL = "provider@example.net";
  process.env.BULK_SMS_PASSWORD = "not-a-real-secret";
  process.env.JWT_SECRET = SECRET;
  t.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  assert.equal(isPhoneVerificationEnabled(), true);
  let sent;
  t.mock.method(challengeRepository, "createChallenge", async (input) => ({ id: input.id }));
  t.mock.method(smsService, "sendTransactionalSms", async (phone) => {
    sent = phone;
    return { messageId: "auto" };
  });
  const result = await phoneService.startPhoneVerification({
    phone: "08012345678",
    userType: "user",
  });
  assert.equal(sent, "2348012345678");
  assert.equal(typeof result.challengeId, "string");
});

test("Production requires SMS settings when phone verification is enabled", () => {
  const production = {
    NODE_ENV: "production",
    ENVIRONMENT: "production",
    JWT_SECRET: "j".repeat(40),
    OFFICE_JWT_SECRET: "o".repeat(40),
    METRICS_TOKEN: "m".repeat(40),
    DATABASE_URL: "postgresql://tagride:password@database.example.net/tagride",
    CLIENT_URL: "https://tagride.example",
    NOMINATIM_BASE_URL: "https://nominatim.example.net",
    OSRM_BASE_URL: "https://routing.example.net",
    OSRM_FALLBACK_BASE_URL: "https://backup-routing.example.net",
    OSM_USER_AGENT: "TagRide/1.0 (ops@example.net)",
    MAIL_ENABLED: "false",
    DELIVERY_ENABLED: "false",
    PHONE_VERIFICATION_ENABLED: "true",
  };
  assert.throws(
    () => validateRuntimeConfig(production),
    /BULK_SMS_EMAIL and BULK_SMS_PASSWORD/
  );
  assert.doesNotThrow(() =>
    validateRuntimeConfig({
      ...production,
      BULK_SMS_EMAIL: "provider@example.net",
      BULK_SMS_PASSWORD: "secret",
      BULK_SMS_SENDER_ID: "TagRide",
    })
  );
});

test("SMS provider retries transient outage and falls back to DND corporate gateway", async (t) => {
  const previous = {
    BULK_SMS_EMAIL: process.env.BULK_SMS_EMAIL,
    BULK_SMS_PASSWORD: process.env.BULK_SMS_PASSWORD,
    BULK_SMS_BASE_URL: process.env.BULK_SMS_BASE_URL,
  };
  process.env.BULK_SMS_EMAIL = "provider@example.net";
  process.env.BULK_SMS_PASSWORD = "not-a-real-secret";
  process.env.BULK_SMS_BASE_URL = "https://account.bulk-sms.ng/api/transactional/v2";
  t.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  const attempts = [];
  t.mock.method(globalThis, "fetch", async (url, init) => {
    const body = JSON.parse(init.body);
    attempts.push({ url: String(url), smsgateway: body.smsgateway || null });
    if (String(url).includes("transactional")) {
      return {
        ok: true,
        json: async () => ({ status: "error", statusCode: "606" }),
      };
    }
    return {
      ok: true,
      json: async () => ({ status: "success", statusCode: "600", messageid: "dnd-ok" }),
    };
  });

  const res = await smsService.sendTransactionalSms("2348012345678", "Test OTP");
  assert.equal(res.messageId, "dnd-ok");
  // 2 primary transactional attempts + 1 promotional DND corporate gateway ("2") attempt
  assert.equal(attempts.length, 3);
  assert.equal(attempts[2].smsgateway, "2");
});

test("Registration supports phone-only accounts (email optional) and allows phoneVerified access", async (t) => {
  configure(t);
  const accounts = require("../repositories/accounts.repository");
  const userService = require("../services/user.service");
  const emailService = require("../services/emailVerification.service");
  const { requireVerifiedEmail } = require("../middlewares/auth.middleware");

  let mailCalled = false;
  t.mock.method(emailService, "sendAccountVerificationEmail", async () => {
    mailCalled = true;
  });
  t.mock.method(accounts, "findUserByPhone", async () => null);
  t.mock.method(userService, "createUser", async (fn, ln, email, pw, phone, phoneVerified) => ({
    _id: "phone-only-user",
    fullname: { firstname: fn, lastname: ln },
    email: email || "",
    phone,
    phoneVerified,
    rides: [],
    emailVerified: false,
    generateAuthToken: () => "phone-only-jwt",
  }));

  const userControllerPath = require.resolve("../controllers/user.controller");
  delete require.cache[userControllerPath];
  t.after(() => {
    delete require.cache[userControllerPath];
  });
  const userController = require(userControllerPath);

  const token = jwt.sign(
    {
      purpose: "phone-verification",
      phone: "2348012345678",
      userType: "user",
      challengeId: crypto.randomUUID(),
    },
    SECRET
  );

  const res = response();
  await userController.registerUser(
    {
      body: {
        fullname: { firstname: "Chidi", lastname: "Okeke" },
        email: "",
        password: "Password1@",
        phone: "08012345678",
        phoneVerificationToken: token,
      },
    },
    res
  );
  assert.equal(res.statusCode, 201);
  assert.equal(res.body.user.email, "");
  assert.equal(res.body.user.phoneVerified, true);
  assert.equal(mailCalled, false);

  let passed = false;
  requireVerifiedEmail({ user: { emailVerified: false, phoneVerified: true } }, response(), () => {
    passed = true;
  });
  assert.equal(passed, true);
});

test("Phone verification allows explicit Email OTP option during registration", async (t) => {
  configure(t);
  const mailService = require("../services/mail.service");
  const prevMail = process.env.MAIL_ENABLED;
  process.env.MAIL_ENABLED = "true";
  t.after(() => {
    if (prevMail === undefined) delete process.env.MAIL_ENABLED;
    else process.env.MAIL_ENABLED = prevMail;
  });

  await assert.rejects(
    phoneService.startPhoneVerification({
      phone: "08012345678",
      userType: "user",
      channel: "email",
      email: "",
    }),
    (error) => error.code === "EMAIL_REQUIRED_FOR_OTP" && error.status === 400
  );

  let sentMail;
  t.mock.method(challengeRepository, "createChallenge", async (input) => ({ id: input.id }));
  t.mock.method(mailService, "sendMail", async (to, subject, html) => {
    sentMail = { to, subject, html };
  });

  const res = await phoneService.startPhoneVerification({
    phone: "08012345678",
    userType: "driver",
    channel: "email",
    email: "driver.otp@example.com",
  });
  assert.equal(res.channel, "email");
  assert.equal(sentMail.to, "driver.otp@example.com");
  assert.match(sentMail.html, /\b\d{6}\b/);
});

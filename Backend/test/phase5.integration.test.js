process.env.NODE_ENV = "test";
process.env.JWT_SECRET = process.env.JWT_SECRET || "phase5-test-jwt-secret";
process.env.RATE_LIMIT_DISABLED = "true";

const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

// In-memory PostgreSQL repository harness so contract, auth, authorization,
// concurrency, and lifecycle tests run reliably without MongoDB or an external DB.
const users = new Map();
const drivers = new Map();
const rides = new Map();
const blacklistedTokens = new Set();
let idCounter = 1;
const nextId = () => `507f1f77bcf86cd79943${String(idCounter++).padStart(4, "0")}`;

function attachAccountMethods(record, userType) {
  const clone = { ...record };
  clone.comparePassword = async (plain) => bcrypt.compare(plain, record.password);
  clone.generateAuthToken = () =>
    jwt.sign(
      { id: record._id, userType, tokenVersion: record.tokenVersion || 0 },
      process.env.JWT_SECRET,
      { expiresIn: "24h" }
    );
  return clone;
}

const mockAccountsRepo = {
  hashPassword: (plain) => bcrypt.hash(plain, 10),
  findUserById: async (id, { includePassword = false } = {}) => {
    const u = users.get(String(id));
    if (!u) return null;
    const mapped = attachAccountMethods(u, "user");
    if (!includePassword) delete mapped.password;
    return mapped;
  },
  findUserByEmail: async (email, { includePassword = false } = {}) => {
    const u = [...users.values()].find((item) => item.email === String(email).toLowerCase());
    if (!u) return null;
    const mapped = attachAccountMethods(u, "user");
    if (!includePassword) delete mapped.password;
    return mapped;
  },
  createUser: async (payload) => {
    const _id = nextId();
    const record = {
      _id,
      tokenVersion: 0,
      rides: [],
      rating: { average: 5, count: 0 },
      ...payload,
      email: String(payload.email).toLowerCase(),
    };
    users.set(_id, record);
    return attachAccountMethods(record, "user");
  },
  updateUser: async (id, patch) => {
    const u = users.get(String(id));
    if (!u) return null;
    Object.assign(u, patch);
    return attachAccountMethods(u, "user");
  },
  addRideToUser: async (id, rideId) => {
    const u = users.get(String(id));
    if (u && !u.rides.includes(String(rideId))) u.rides.push(String(rideId));
  },
  findDriverById: async (id, { includePassword = false } = {}) => {
    const d = drivers.get(String(id));
    if (!d) return null;
    const mapped = attachAccountMethods(d, "driver");
    if (!includePassword) delete mapped.password;
    return mapped;
  },
  findDriverByEmail: async (email, { includePassword = false } = {}) => {
    const d = [...drivers.values()].find((item) => item.email === String(email).toLowerCase());
    if (!d) return null;
    const mapped = attachAccountMethods(d, "driver");
    if (!includePassword) delete mapped.password;
    return mapped;
  },
  createDriver: async (payload) => {
    const _id = nextId();
    const record = {
      _id,
      tokenVersion: 0,
      rides: [],
      wallet: { balance: 0, transactions: [] },
      rating: { average: 5, count: 0 },
      ...payload,
      email: String(payload.email).toLowerCase(),
    };
    drivers.set(_id, record);
    return attachAccountMethods(record, "driver");
  },
  updateDriver: async (id, patch) => {
    const d = drivers.get(String(id));
    if (!d) return null;
    Object.assign(d, patch);
    return attachAccountMethods(d, "driver");
  },
  addRideToDriver: async (id, rideId) => {
    const d = drivers.get(String(id));
    if (d && !d.rides.includes(String(rideId))) d.rides.push(String(rideId));
  },
  removeRideFromDriver: async () => {},
  findNearbyDrivers: async () => [],
  findEligibleDrivers: async () => [],
  countUsers: async () => users.size,
  countDrivers: async () => drivers.size,
  incrementDriverStat: async () => {},
  mapAccount: (x) => x,
};

const mockRidesRepo = {
  findRideById: async (id) => {
    const r = rides.get(String(id));
    return r ? { ...r } : null;
  },
  findRideWithParticipants: async (id) => {
    const r = rides.get(String(id));
    if (!r) return null;
    const u = users.get(String(r.user));
    const d = r.driver ? drivers.get(String(r.driver)) : null;
    return {
      ...r,
      user: u ? { _id: u._id, fullname: u.fullname, email: u.email, phone: u.phone } : r.user,
      driver: d ? { _id: d._id, fullname: d.fullname, email: d.email, phone: d.phone, vehicle: d.vehicle } : null,
    };
  },
  createRideRecord: async (user, payload) => {
    const _id = nextId();
    const record = {
      _id,
      user: String(user._id || user),
      driver: null,
      status: "pending",
      paymentMethod: "cash",
      paymentStatus: "pending",
      messages: [],
      ...payload,
    };
    rides.set(_id, record);
    return { ...record };
  },
  acceptRideAtomically: async (rideId, driverId) => {
    const r = rides.get(String(rideId));
    if (!r || r.status !== "pending" || r.driver) return null;
    r.status = "accepted";
    r.driver = String(driverId);
    await mockAccountsRepo.addRideToDriver(driverId, rideId);
    return mockRidesRepo.findRideWithParticipants(rideId);
  },
  startRideAtomically: async (rideId, driverId, otp) => {
    const r = rides.get(String(rideId));
    if (!r || r.status !== "accepted" || String(r.driver) !== String(driverId) || r.otp !== otp) {
      return null;
    }
    r.status = "ongoing";
    return mockRidesRepo.findRideWithParticipants(rideId);
  },
  finishRideAtomically: async (rideId, driverId) => {
    const r = rides.get(String(rideId));
    if (!r || String(r.driver) !== String(driverId)) return null;
    const d = drivers.get(String(driverId));
    if (d && !d.wallet.transactions.some((tx) => String(tx.rideId) === String(rideId))) {
      const commission = Math.round(Number(r.fare || 0) * 0.15);
      d.wallet.balance -= commission;
      d.wallet.transactions.push({ rideId: String(rideId), amount: -commission, type: "commission" });
    }
    r.status = "completed";
    r.paymentStatus = "reported_cash";
    return mockRidesRepo.findRideWithParticipants(rideId);
  },
  cancelRideByUser: async (rideId, userId) => {
    const r = rides.get(String(rideId));
    if (!r || String(r.user) !== String(userId)) return null;
    r.status = "cancelled";
    return { ...r };
  },
  appendRideMessage: async () => {},
  submitRideRating: async () => ({ error: "RIDE_NOT_FOUND" }),
  claimDispatchWindow: async () => null,
  findDueDispatchRides: async () => [],
  findExpiredRides: async () => [],
  cancelRideIfStatus: async () => null,
  driverRideStats: async () => ({}),
  demandHeatmap: async () => [],
};

const mockSecurityRepo = {
  isTokenBlacklisted: async (token) => blacklistedTokens.has(token),
  blacklistToken: async (token) => blacklistedTokens.add(token),
};

// Inject repository mocks before requiring app so controllers/middlewares bind to them
for (const [rel, exportsObj] of [
  ["../repositories/accounts.repository", mockAccountsRepo],
  ["../repositories/rides.repository", mockRidesRepo],
  ["../repositories/security.repository", mockSecurityRepo],
]) {
  const resolved = require.resolve(path.join(__dirname, rel));
  require.cache[resolved] = {
    id: resolved,
    filename: resolved,
    loaded: true,
    exports: exportsObj,
  };
}

const app = require("../app");

let server;
let baseUrl;
let rider;
let otherRider;
let driverA;
let driverB;
let riderToken;
let otherRiderToken;
let driverAToken;
let driverBToken;

async function api(routePath, { method = "GET", token, body } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body) headers["Content-Type"] = "application/json";

  const response = await fetch(`${baseUrl}${routePath}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  const text = await response.text();
  let parsed = text;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    // keep raw text
  }
  return { status: response.status, body: parsed };
}

function createPendingRide(overrides = {}) {
  return mockRidesRepo.createRideRecord(rider, {
    pickup: "6.5244, 3.3792",
    destination: "6.6018, 3.3515",
    fare: 1500,
    vehicle: "car",
    otp: "135790",
    ...overrides,
  });
}

test.before(async () => {
  const password = await mockAccountsRepo.hashPassword("Passw0rd!x");

  rider = await mockAccountsRepo.createUser({
    fullname: { firstname: "Rita", lastname: "Rider" },
    email: "rita.rider@phase5test.com",
    password,
    phone: "8010000001",
    emailVerified: true,
    phoneVerified: true,
  });

  otherRider = await mockAccountsRepo.createUser({
    fullname: { firstname: "Otto", lastname: "Other" },
    email: "otto.other@phase5test.com",
    password,
    phone: "8010000002",
    emailVerified: true,
    phoneVerified: true,
  });

  const driverPassword = await mockAccountsRepo.hashPassword("Passw0rd!x");
  const vehicle = (plate) => ({
    color: "Blue",
    number: plate,
    capacity: 4,
    type: "car",
  });

  driverA = await mockAccountsRepo.createDriver({
    fullname: { firstname: "Ada", lastname: "Driver" },
    email: "ada.driver@phase5test.com",
    password: driverPassword,
    phone: "8010000011",
    emailVerified: true,
    phoneVerified: true,
    status: "active",
    vehicle: vehicle("AAA-111"),
  });

  driverB = await mockAccountsRepo.createDriver({
    fullname: { firstname: "Ben", lastname: "Driver" },
    email: "ben.driver@phase5test.com",
    password: driverPassword,
    phone: "8010000012",
    emailVerified: true,
    phoneVerified: true,
    status: "active",
    vehicle: vehicle("BBB-222"),
  });

  riderToken = rider.generateAuthToken();
  otherRiderToken = otherRider.generateAuthToken();
  driverAToken = driverA.generateAuthToken();
  driverBToken = driverB.generateAuthToken();

  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
});

test("Contract: profile rejects missing tokens and never returns the password", async () => {
  const anonymous = await api("/user/profile");
  assert.equal(anonymous.status, 401);

  const authed = await api("/user/profile", { token: riderToken });
  assert.equal(authed.status, 200);
  assert.equal(authed.body.user.email, rider.email);
  assert.equal(authed.body.user.password, undefined);
});

test("Auth: password hashing round-trips through login", async () => {
  const valid = await api("/user/login", {
    method: "POST",
    body: { email: rider.email, password: "Passw0rd!x" },
  });
  assert.equal(valid.status, 200);
  assert.equal(typeof valid.body.token, "string");

  const invalid = await api("/user/login", {
    method: "POST",
    body: { email: rider.email, password: "wrong-password" },
  });
  assert.equal(invalid.status, 401);
});

test("Contract: ride creation validates vehicle type", async () => {
  const response = await api("/ride/create", {
    method: "POST",
    token: riderToken,
    body: { pickup: "Ikeja", destination: "Lekki", vehicleType: "helicopter" },
  });

  assert.equal(response.status, 400);
  assert.ok(Array.isArray(response.body.errors));
});

test("Contract: ride creation rejects unavailable card payments", async () => {
  const response = await api("/ride/create", {
    method: "POST",
    token: riderToken,
    body: {
      pickup: "Ikeja",
      destination: "Lekki",
      vehicleType: "car",
      paymentMethod: "card",
    },
  });

  assert.equal(response.status, 400);
  assert.ok(Array.isArray(response.body.errors));
});

test("Contract: fare endpoint requires authentication", async () => {
  const response = await api("/ride/get-fare?pickup=Ikeja&destination=Lekki");
  assert.equal(response.status, 401);
});

test("Authorization: a rider cannot read another rider's chat details", async () => {
  const ride = await createPendingRide();

  const outsider = await api(`/ride/chat-details/${ride._id}`, {
    token: otherRiderToken,
  });
  assert.equal(outsider.status, 403);

  const owner = await api(`/ride/chat-details/${ride._id}`, {
    token: riderToken,
  });
  assert.equal(owner.status, 200);
  assert.equal(String(owner.body.user._id), String(rider._id));
});

test("Authorization: a rider cannot cancel another rider's ride", async () => {
  const ride = await createPendingRide();

  const denied = await api("/ride/cancel", {
    method: "POST",
    token: otherRiderToken,
    body: { rideId: String(ride._id) },
  });
  assert.equal(denied.status, 404);

  const cancelled = await api("/ride/cancel", {
    method: "POST",
    token: riderToken,
    body: { rideId: String(ride._id) },
  });
  assert.equal(cancelled.status, 200);
  assert.equal(cancelled.body.status, "cancelled");
});

test("Concurrency: only one of two simultaneous accepts wins the ride", async () => {
  const ride = await createPendingRide();

  const [first, second] = await Promise.all([
    api("/ride/confirm", {
      method: "POST",
      token: driverAToken,
      body: { rideId: String(ride._id) },
    }),
    api("/ride/confirm", {
      method: "POST",
      token: driverBToken,
      body: { rideId: String(ride._id) },
    }),
  ]);

  const successes = [first, second].filter((r) => r.status === 200);
  const failures = [first, second].filter((r) => r.status !== 200);

  assert.equal(successes.length, 1, "exactly one driver must win");
  assert.equal(failures.length, 1);
  assert.ok([400, 409].includes(failures[0].status));

  const winner = successes[0];
  assert.equal(winner.body.status, "accepted");
  assert.equal(winner.body.otp, undefined, "driver must not receive the ride OTP");

  const stored = await mockRidesRepo.findRideById(ride._id);
  assert.equal(stored.status, "accepted");
  assert.equal(
    String(stored.driver),
    String(winner.body.driver._id || winner.body.driver)
  );

  const assignedCount = [...drivers.values()].filter((d) =>
    d.rides.includes(String(ride._id))
  ).length;
  assert.equal(assignedCount, 1, "ride must be linked to exactly one driver");
});

test("Lifecycle: accept -> start with OTP -> end, with OTP redacted throughout", async () => {
  const ride = await createPendingRide({ otp: "246810" });

  const accepted = await api("/ride/confirm", {
    method: "POST",
    token: driverAToken,
    body: { rideId: String(ride._id) },
  });
  assert.equal(accepted.status, 200);
  assert.equal(accepted.body.otp, undefined);

  const withOtp = await mockRidesRepo.findRideById(ride._id);
  assert.equal(withOtp.otp, "246810");

  const wrongOtp = await api("/ride/start-ride", {
    method: "POST",
    token: driverAToken,
    body: { rideId: String(ride._id), otp: "000000" },
  });
  assert.notEqual(wrongOtp.status, 200);

  const started = await api("/ride/start-ride", {
    method: "POST",
    token: driverAToken,
    body: { rideId: String(ride._id), otp: "246810" },
  });
  assert.equal(started.status, 200);
  assert.equal(started.body.status, "ongoing");
  assert.equal(started.body.otp, undefined);

  const finishRide = () =>
    api("/ride/end-ride", {
      method: "POST",
      token: driverAToken,
      body: { rideId: String(ride._id) },
    });
  const ended = await Promise.all([finishRide(), finishRide()]);
  assert.ok(ended.every((response) => response.status === 200));
  assert.ok(ended.every((response) => response.body.status === "completed"));
  assert.ok(ended.every((response) => response.body.otp === undefined));

  const updatedDriver = drivers.get(String(driverA._id));
  assert.ok(updatedDriver.wallet.balance < 0, "cash commission should be debited");
  assert.equal(
    updatedDriver.wallet.transactions.filter(
      (transaction) => String(transaction.rideId) === String(ride._id)
    ).length,
    1,
    "concurrent ride completion must only record the commission once"
  );
  const completedRide = await mockRidesRepo.findRideById(ride._id);
  assert.equal(completedRide.paymentStatus, "reported_cash");
});

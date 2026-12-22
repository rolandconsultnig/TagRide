const test = require("node:test");
const assert = require("node:assert/strict");

test("Dispatch: acceptance window is clamped to the 15-30 second range", () => {
  const { resolveAcceptWindow } = require("../services/dispatch.service");

  assert.equal(resolveAcceptWindow(undefined), 20000);
  assert.equal(resolveAcceptWindow("1000"), 15000);
  assert.equal(resolveAcceptWindow("45000"), 30000);
  assert.equal(resolveAcceptWindow("25000"), 25000);
});

test("DriverTracking: heartbeat freshness honours DRIVER_LOCATION_TTL_MS", () => {
  const { isFresh, DRIVER_LOCATION_TTL_MS } = require("../services/driverTracking.service");

  const now = 1_700_000_000_000;
  assert.equal(isFresh(now, now), true);
  assert.equal(isFresh(now - DRIVER_LOCATION_TTL_MS + 1, now), true);
  assert.equal(isFresh(now - DRIVER_LOCATION_TTL_MS - 1, now), false);
  assert.equal(isFresh(NaN, now), false);
});

test("RideModel: persists encoded polyline and dispatch deadline", () => {
  const rideModel = require("../models/ride.model");
  const ride = new rideModel({
    user: "507f1f77bcf86cd799439011",
    pickup: "Lekki Phase 1",
    destination: "Ikeja City Mall",
    fare: 1500,
    vehicle: "car",
    otp: "123456",
    polyline: "_p~iF~ps|U_ulLnnqC",
  });

  const err = ride.validateSync();
  assert.equal(err, undefined);
  assert.equal(ride.polyline, "_p~iF~ps|U_ulLnnqC");
  assert.equal(ride.dispatchExpiresAt, null);
});

test("RateLimiter: in-memory fallback enforces the limit without Redis", async () => {
  const { createRateLimiter } = require("../middlewares/rateLimit.middleware");
  const limiter = createRateLimiter({
    name: `test-${Date.now()}`,
    windowMs: 60 * 1000,
    max: 2,
  });

  const headers = {};
  let statusCode = 200;
  let payload = null;

  const res = {
    setHeader: (key, value) => {
      headers[key] = value;
    },
    status: (code) => {
      statusCode = code;
      return res;
    },
    json: (body) => {
      payload = body;
      return res;
    },
  };

  const req = { ip: "203.0.113.10" };
  let passed = 0;
  const next = () => {
    passed += 1;
  };

  await limiter(req, res, next);
  await limiter(req, res, next);
  await limiter(req, res, next);

  assert.equal(passed, 2);
  assert.equal(statusCode, 429);
  assert.equal(headers["RateLimit-Limit"], 2);
  assert.equal(headers["RateLimit-Remaining"], 0);
  assert.ok(headers["Retry-After"] >= 1);
  assert.match(payload.message, /Too many requests/i);
});

test("RateLimiter: successful logins are rewarded and account buckets are isolated", async () => {
  const { createRateLimiter } = require("../middlewares/rateLimit.middleware");
  const limiter = createRateLimiter({
    name: `test-login-${Date.now()}`,
    windowMs: 60 * 1000,
    max: 1,
    keyGenerator: (req) => `${req.ip}:${req.body.email}`,
  });
  const req = { ip: "203.0.113.11", body: { email: "rider@example.com" } };
  let passed = 0;

  const run = async (request) => {
    const res = {
      headersSent: false,
      setHeader: () => {},
      status: () => res,
      json: () => {
        res.headersSent = true;
      },
    };
    await limiter(request, res, () => {
      passed += 1;
    });
    return res.headersSent;
  };

  assert.equal(await run(req), false);
  await limiter.reward(req);
  assert.equal(await run(req), false);
  assert.equal(
    await run({ ip: req.ip, body: { email: "driver@example.com" } }),
    false
  );
  assert.equal(passed, 3);
});

test("LoginLimiter: unrelated accounts do not share lockouts and successes do not accumulate", async () => {
  const { loginLimiter, rewardLoginAttempts } = require("../middlewares/rateLimit.middleware");
  const run = async (req) => {
    let passed = false;
    const res = {
      headersSent: false,
      setHeader: () => {},
      status: () => res,
      json: () => {
        res.headersSent = true;
      },
    };
    await loginLimiter(req, res, () => {
      passed = true;
    });
    return passed;
  };
  const passenger = {
    ip: "203.0.113.12",
    body: { email: "passenger@example.com" },
  };

  for (let attempt = 0; attempt < 10; attempt += 1) {
    assert.equal(await run(passenger), true);
  }
  assert.equal(await run(passenger), false);
  assert.equal(
    await run({ ip: passenger.ip, body: { email: "driver@example.com" } }),
    true
  );

  const successfulLogin = {
    ip: "203.0.113.13",
    body: { email: "rider@example.com" },
  };
  for (let attempt = 0; attempt < 55; attempt += 1) {
    assert.equal(await run(successfulLogin), true);
    await rewardLoginAttempts(successfulLogin);
  }
});

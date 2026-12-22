const test = require("node:test");
const assert = require("node:assert/strict");

// 1. Test coordinate extraction in map.service
test("MapService: extracts coordinates from Android 'Current location (lat, lng)'", async () => {
  const mapService = require("../services/map.service");
  const result = await mapService.getAddressCoordinate("Current location (28.6139, 77.2090)");
  assert.equal(result.ltd, 28.6139);
  assert.equal(result.lng, 77.2090);
});

test("MapService: extracts coordinates from raw 'lat, lng' string", async () => {
  const mapService = require("../services/map.service");
  const result = await mapService.getAddressCoordinate("19.0760, 72.8777");
  assert.equal(result.ltd, 19.0760);
  assert.equal(result.lng, 72.8777);
});

// 2. Test Driver schema indexes and defaults
test("DriverModel: contains 2dsphere index on location", () => {
  const driverModel = require("../models/driver.model");
  const indexes = driverModel.schema.indexes();
  const has2dSphere = indexes.some(
    ([fields]) => fields.location === "2dsphere"
  );
  assert.equal(has2dSphere, true, "Driver schema must have a 2dsphere index on location");
});

test("DriverModel: allows creation with default location coordinates", () => {
  const driverModel = require("../models/driver.model");
  const driver = new driverModel({
    fullname: { firstname: "Al", lastname: "Smith" },
    email: "driver.test@example.com",
    password: "hashedpassword123",
    phone: "1234567890",
    vehicle: {
      color: "Blue",
      number: "AB12CD3456",
      capacity: 4,
      type: "car",
    },
  });

  const err = driver.validateSync();
  assert.equal(err, undefined, "Driver with default location should pass Mongoose validation without error");
  assert.deepEqual(driver.location.coordinates, [0, 0]);
  assert.equal(driver.location.type, "Point");
});

// 3. Test User schema minlength
test("UserModel: validates firstname with 2 characters", () => {
  const userModel = require("../models/user.model");
  const user = new userModel({
    fullname: { firstname: "Jo", lastname: "Do" },
    email: "jo.do@example.com",
    password: "password123",
    phone: "1234567890",
  });

  const err = user.validateSync();
  assert.equal(err, undefined, "User with 2-character names should pass validation");
});

// 4. Test Auth middleware token extraction
test("AuthMiddleware: parses Bearer token from Authorization header", () => {
  const authMiddleware = require("../middlewares/auth.middleware");

  const reqBearer = {
    headers: { authorization: "Bearer my.jwt.token" },
    cookies: {},
  };
  assert.equal(authMiddleware.getToken(reqBearer), "my.jwt.token");

  const reqNoLegacy = {
    headers: { token: "legacy.token.123" },
    cookies: {},
  };
  assert.equal(authMiddleware.getToken(reqNoLegacy), null);

  const reqCookie = {
    headers: {},
    cookies: { token: "cookie.token.456" },
  };
  assert.equal(authMiddleware.getToken(reqCookie), "cookie.token.456");
});

test("AuthMiddleware: blocks protected actions for unverified accounts", () => {
  const { requireVerifiedEmail } = require("../middlewares/auth.middleware");
  const response = {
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

  requireVerifiedEmail({ user: { emailVerified: false } }, response, () => {
    assert.fail("Unverified account must not reach the protected handler");
  });

  assert.equal(response.statusCode, 403);
  assert.equal(response.body.error.code, "EMAIL_NOT_VERIFIED");
});

test("RuntimeConfig: rejects incomplete or unsafe production settings", () => {
  const { validateRuntimeConfig } = require("../config/runtime");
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
    MAIL_HOST: "smtp.example.net",
    MAIL_USER: "tagride@example.net",
    MAIL_PASS: "mail-password",
    OSM_USER_AGENT: "TagRide/1.0 (ops@example.net)",
    DELIVERY_CURRENCY: "NGN",
    DELIVERY_FEE_DOCUMENT: "1000",
    DELIVERY_FEE_UP_TO_1KG: "1500",
    DELIVERY_FEE_UP_TO_5KG: "2000",
    DELIVERY_FEE_UP_TO_10KG: "3000",
    DELIVERY_SERVICE_AREA_POLYGON:
      "[[3.0,6.0],[4.0,6.0],[4.0,7.0],[3.0,7.0],[3.0,6.0]]",
  };

  assert.doesNotThrow(() => validateRuntimeConfig(production));
  assert.throws(
    () => validateRuntimeConfig({ ...production, CLIENT_URL: "http://tagride.example" }),
    /CLIENT_URL must contain only explicit HTTPS origins/
  );
  assert.throws(
    () => validateRuntimeConfig({ ...production, DATABASE_URL: "postgresql://tagride:password@localhost/tagride" }),
    /must not point to a local PostgreSQL database/
  );
  assert.throws(
    () => validateRuntimeConfig({ ...production, OFFICE_JWT_SECRET: production.JWT_SECRET }),
    /OFFICE_JWT_SECRET must be a separate secret/
  );
  assert.throws(
    () => validateRuntimeConfig({ ...production, OFFICE_JWT_SECRET: "short" }),
    /OFFICE_JWT_SECRET must be a separate secret/
  );
  assert.throws(
    () => validateRuntimeConfig({ ...production, OFFICE_JWT_SECRET: production.METRICS_TOKEN }),
    /OFFICE_JWT_SECRET must be a separate secret/
  );
  assert.throws(
    () => validateRuntimeConfig({ ...production, DELIVERY_SERVICE_AREA_POLYGON: "[]" }),
    /must be a closed ring/
  );
});

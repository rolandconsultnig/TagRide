const test = require("node:test");
const assert = require("node:assert/strict");
const { sendSuccess, sendError } = require("../utils/response.util");

function mockResponse() {
  const res = {
    statusCode: null,
    jsonData: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(data) {
      this.jsonData = data;
      return this;
    },
  };
  return res;
}

test("Envelope: sendSuccess formats uniform success structure", () => {
  const res = mockResponse();
  const data = { user: { id: "123", email: "test@tagride.com" }, token: "jwt.token.abc" };
  sendSuccess(res, data, 200, "Operation succeeded");

  assert.equal(res.statusCode, 200);
  assert.equal(res.jsonData.success, true);
  assert.deepEqual(res.jsonData.data, data);
  assert.equal(res.jsonData.message, "Operation succeeded");
  // Backwards compatibility top-level fields
  assert.equal(res.jsonData.token, "jwt.token.abc");
  assert.deepEqual(res.jsonData.user, data.user);
});

test("Envelope: sendSuccess handles array data correctly", () => {
  const res = mockResponse();
  const suggestions = ["Lekki Phase 1", "Victoria Island", "Ikeja GRA"];
  sendSuccess(res, suggestions, 200);

  assert.equal(res.statusCode, 200);
  assert.equal(res.jsonData.success, true);
  assert.deepEqual(res.jsonData.data, suggestions);
});

test("Envelope: sendError formats uniform error structure with code and message", () => {
  const res = mockResponse();
  sendError(res, "Ride not found", 404, "RIDE_NOT_FOUND");

  assert.equal(res.statusCode, 404);
  assert.equal(res.jsonData.success, false);
  assert.deepEqual(res.jsonData.error, {
    code: "RIDE_NOT_FOUND",
    message: "Ride not found",
  });
  // Backwards-compatible top-level message
  assert.equal(res.jsonData.message, "Ride not found");
});

test("Envelope: sendError formats validation details in error object and top-level errors", () => {
  const res = mockResponse();
  const validationDetails = [
    { msg: "Invalid email", path: "email" },
    { msg: "Password must be at least 8 characters", path: "password" },
  ];
  sendError(res, "Validation failed", 400, "VALIDATION_ERROR", validationDetails);

  assert.equal(res.statusCode, 400);
  assert.equal(res.jsonData.success, false);
  assert.equal(res.jsonData.error.code, "VALIDATION_ERROR");
  assert.equal(res.jsonData.error.message, "Validation failed");
  assert.deepEqual(res.jsonData.error.details, validationDetails);
  // Backwards compatibility for express-validator consumers
  assert.deepEqual(res.jsonData.errors, validationDetails);
});

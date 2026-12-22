const test = require("node:test");
const assert = require("node:assert/strict");
const {
  isValidPassword,
  validatePassword,
  PASSWORD_POLICY_MESSAGE,
} = require("../utils/password.util");

test("PasswordPolicy: accepts 6+ alphanumeric characters with symbol", () => {
  assert.equal(isValidPassword("Samolan123@"), true);
  assert.equal(isValidPassword("Ab1!cd"), true);
  assert.equal(isValidPassword("a9#xyz"), true);
  assert.equal(validatePassword("Samolan123@"), true);
});

test("PasswordPolicy: rejects passwords under 6 characters", () => {
  assert.equal(isValidPassword("Ab1!c"), false);
  assert.equal(isValidPassword("a1@"), false);
  assert.equal(isValidPassword(""), false);
  assert.throws(() => validatePassword("Ab1!c"), new RegExp(PASSWORD_POLICY_MESSAGE));
});

test("PasswordPolicy: requires letter, number, and symbol", () => {
  assert.equal(isValidPassword("123456!"), false, "missing letter");
  assert.equal(isValidPassword("Abcdef!"), false, "missing number");
  assert.equal(isValidPassword("Abc123"), false, "missing symbol");
  assert.equal(isValidPassword("Abc 123"), false, "whitespace alone is not a symbol");
  assert.equal(isValidPassword("A1!".repeat(25)), false, "exceeds 72 UTF-8 bytes");
});

const test = require("node:test");
const assert = require("node:assert/strict");
const { isValidPhoneNumber } = require("../utils/phone.util");

test("phone validation accepts 10- and 11-digit numbers", () => {
  assert.equal(isValidPhoneNumber("8022222445"), true);
  assert.equal(isValidPhoneNumber("08022222445"), true);
});

test("phone validation rejects non-numeric and unsupported lengths", () => {
  assert.equal(isValidPhoneNumber("802222245"), false);
  assert.equal(isValidPhoneNumber("080222224455"), false);
  assert.equal(isValidPhoneNumber("08022222a45"), false);
  assert.equal(isValidPhoneNumber(""), false);
});

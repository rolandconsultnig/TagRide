const crypto = require("crypto");

function createId() {
  return crypto.randomBytes(12).toString("hex");
}

function recordId(value) {
  if (!value) return null;
  return String(value._id || value);
}

module.exports = { createId, recordId };

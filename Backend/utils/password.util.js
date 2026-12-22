const MIN_PASSWORD_LENGTH = 6;
const MAX_PASSWORD_BYTES = 72;
const PASSWORD_POLICY_MESSAGE =
  "Password must be at least 6 characters long and include a letter, a number, and a symbol";

function isValidPassword(password) {
  if (typeof password !== "string") return false;
  if (password.length < MIN_PASSWORD_LENGTH) return false;
  if (Buffer.byteLength(password, "utf8") > MAX_PASSWORD_BYTES) return false;
  if (!/[A-Za-z]/.test(password)) return false;
  if (!/\d/.test(password)) return false;
  if (!/[^A-Za-z0-9\s]/.test(password)) return false;
  return true;
}

function validatePassword(password) {
  if (!isValidPassword(password)) {
    throw new Error(PASSWORD_POLICY_MESSAGE);
  }
  return true;
}

module.exports = {
  MIN_PASSWORD_LENGTH,
  MAX_PASSWORD_BYTES,
  PASSWORD_POLICY_MESSAGE,
  isValidPassword,
  validatePassword,
};

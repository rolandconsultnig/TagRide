export const MIN_PASSWORD_LENGTH = 6;
export const PASSWORD_POLICY_MESSAGE =
  "Password must be at least 6 characters long and include a letter, a number, and a symbol.";

export function isValidPassword(password) {
  if (typeof password !== "string") return false;
  if (password.length < MIN_PASSWORD_LENGTH) return false;
  if (new TextEncoder().encode(password).length > 72) return false;
  if (!/[A-Za-z]/.test(password)) return false;
  if (!/\d/.test(password)) return false;
  if (!/[^A-Za-z0-9\s]/.test(password)) return false;
  return true;
}

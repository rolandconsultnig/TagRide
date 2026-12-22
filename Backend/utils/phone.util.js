function normalizePhoneNumber(value) {
  if (typeof value !== "string") return null;
  let phone = value.trim().replace(/[\s()-]/g, "");
  if (phone.startsWith("+")) phone = phone.slice(1);
  if (!/^\d+$/.test(phone)) return null;

  if (phone.length === 11 && phone.startsWith("0")) {
    phone = `234${phone.slice(1)}`;
  } else if (phone.length === 10 && !phone.startsWith("0")) {
    phone = `234${phone}`;
  }

  return /^234\d{10}$/.test(phone) ? phone : null;
}

function isValidPhoneNumber(value) {
  return normalizePhoneNumber(value) !== null;
}

module.exports = { isValidPhoneNumber, normalizePhoneNumber };

const { createDriver: insertDriver, hashPassword } = require("../repositories/accounts.repository");

module.exports.createDriver = async (
  firstname,
  lastname,
  email,
  password,
  phone,
  color,
  number,
  capacity,
  type,
  phoneVerified = false,
  make = "",
  model = ""
) => {
  if (!firstname || !password || !phone) {
    throw new Error("First name, phone number, and password are required");
  }

  const hashedPassword = await hashPassword(password);

  const driver = await insertDriver({
    fullname: {
      firstname,
      lastname,
    },
    email: typeof email === "string" && email.trim() ? email.trim().toLowerCase() : null,
    password: hashedPassword,
    phone,
    phoneVerified,
    vehicle: {
      color: String(color || "").trim(),
      number: String(number || "").trim().toUpperCase(),
      capacity,
      type,
      make: String(make || "").trim(),
      model: String(model || "").trim(),
    },
  });

  return driver;
};

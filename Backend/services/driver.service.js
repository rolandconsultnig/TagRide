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
  phoneVerified = false
) => {
  if (!firstname || !email || !password) {
    throw new Error("All fields are required");
  }

  const hashedPassword = await hashPassword(password);

  const driver = await insertDriver({
    fullname: {
      firstname,
      lastname,
    },
    email,
    password: hashedPassword,
    phone,
    phoneVerified,
    vehicle: {
      color,
      number,
      capacity,
      type,
    },
  });

  return driver;
};

const { createUser: insertUser, hashPassword } = require("../repositories/accounts.repository");

module.exports.createUser = async (
  firstname,
  lastname,
  email,
  password,
  phone,
  phoneVerified = false
) => {
  if (!firstname || !password || !phone) {
    throw new Error("First name, phone number, and password are required");
  }

  const hashedPassword = await hashPassword(password);

  const user = await insertUser({
    fullname: {
      firstname,
      lastname,
    },
    email: typeof email === "string" && email.trim() ? email.trim().toLowerCase() : null,
    password: hashedPassword,
    phone,
    phoneVerified,
  });

  return user;
};

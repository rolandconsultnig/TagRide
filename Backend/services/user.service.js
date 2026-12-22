const { createUser: insertUser, hashPassword } = require("../repositories/accounts.repository");

module.exports.createUser = async (
  firstname,
  lastname,
  email,
  password,
  phone,
  phoneVerified = false
) => {
  if (!firstname || !email || !password || !phone) {
    throw new Error("All fields are required");
  }

  const hashedPassword = await hashPassword(password);

  const user = await insertUser({
    fullname: {
      firstname,
      lastname,
    },
    email,
    password: hashedPassword,
    phone,
    phoneVerified,
  });

  return user;
};

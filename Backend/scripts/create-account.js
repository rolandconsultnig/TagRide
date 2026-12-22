require("dotenv").config();

const { closePostgres, connectPostgres } = require("../config/postgres");
const {
  createDriver,
  createUser,
  findDriverByEmail,
  findUserByEmail,
  hashPassword,
  updateDriverById,
  updateUserById,
} = require("../repositories/accounts.repository");
const { isValidPassword, PASSWORD_POLICY_MESSAGE } = require("../utils/password.util");
const { isValidPhoneNumber, normalizePhoneNumber } = require("../utils/phone.util");

function safeErrorMessage(error) {
  const message = error instanceof Error ? error.message : "Unknown error";
  return message.replace(/postgres(?:ql)?:\/\/[^\s]+/gi, "[redacted PostgreSQL URI]");
}

async function provisionAccount() {
  const databaseUrl = process.env.DATABASE_URL;
  const accountType = (process.env.ACCOUNT_TYPE || "").trim().toLowerCase();
  const firstname = (process.env.ACCOUNT_FIRSTNAME || "").trim();
  const lastname = (process.env.ACCOUNT_LASTNAME || "").trim();
  const email = (process.env.ACCOUNT_EMAIL || "").trim().toLowerCase();
  const password = process.env.ACCOUNT_PASSWORD || "";
  const rawPhone = (process.env.ACCOUNT_PHONE || "").trim();
  const emailVerified = process.env.ACCOUNT_EMAIL_VERIFIED !== "false";
  const phoneVerified = process.env.ACCOUNT_PHONE_VERIFIED !== "false";

  if (process.env.ACCOUNT_BOOTSTRAP_CONFIRM !== "CREATE_PLATFORM_ACCOUNT") {
    throw new Error("Set ACCOUNT_BOOTSTRAP_CONFIRM=CREATE_PLATFORM_ACCOUNT to confirm provisioning");
  }
  if (!databaseUrl || !/^postgres(?:ql)?:\/\//i.test(databaseUrl)) {
    throw new Error("DATABASE_URL must be configured for PostgreSQL");
  }
  if (accountType !== "user" && accountType !== "driver") {
    throw new Error("ACCOUNT_TYPE must be 'user' or 'driver'");
  }
  if (firstname.length < 2) {
    throw new Error("ACCOUNT_FIRSTNAME must be at least 2 characters");
  }
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error("ACCOUNT_EMAIL must be a valid email address");
  }
  if (!isValidPassword(password)) {
    throw new Error(`ACCOUNT_PASSWORD: ${PASSWORD_POLICY_MESSAGE}`);
  }
  if (!isValidPhoneNumber(rawPhone)) {
    throw new Error("ACCOUNT_PHONE must be a valid Nigerian phone number");
  }

  const phone = normalizePhoneNumber(rawPhone);
  const hashedPassword = await hashPassword(password);

  await connectPostgres(databaseUrl);

  if (accountType === "user") {
    const existing = await findUserByEmail(email);
    if (existing) {
      await updateUserById(existing._id, {
        fullname: { firstname, lastname },
        password: hashedPassword,
        phone,
        emailVerified,
        phoneVerified,
      });
      console.log(`Updated rider account: ${email} (verified=${emailVerified})`);
      return;
    }

    const user = await createUser({
      fullname: { firstname, lastname },
      email,
      password: hashedPassword,
      phone,
      emailVerified,
      phoneVerified,
    });
    console.log(`Created rider account: ${user.email} (id=${user._id})`);
    return;
  }

  const vehicleType = (process.env.ACCOUNT_VEHICLE_TYPE || "car").trim().toLowerCase();
  if (!["car", "bike", "auto"].includes(vehicleType)) {
    throw new Error("ACCOUNT_VEHICLE_TYPE must be 'car', 'bike', or 'auto'");
  }
  const vehicleColor = (process.env.ACCOUNT_VEHICLE_COLOR || "Silver").trim();
  const vehicleNumber = (process.env.ACCOUNT_VEHICLE_NUMBER || "LAG-101-TR").trim();
  const vehicleCapacity = Number.parseInt(
    process.env.ACCOUNT_VEHICLE_CAPACITY || (vehicleType === "bike" ? "1" : "4"),
    10
  );
  const deliveryApproved =
    process.env.ACCOUNT_DELIVERY_APPROVED === "true" || vehicleType === "bike";
  const documentStatus = process.env.ACCOUNT_DOCUMENT_STATUS || "approved";

  const existingDriver = await findDriverByEmail(email);
  if (existingDriver) {
    await updateDriverById(existingDriver._id, {
      fullname: { firstname, lastname },
      password: hashedPassword,
      phone,
      emailVerified,
      phoneVerified,
      deliveryApproved,
      documentStatus,
      vehicle: {
        color: vehicleColor,
        number: vehicleNumber,
        capacity: vehicleCapacity,
        type: vehicleType,
      },
    });
    console.log(
      `Updated driver account: ${email} (vehicle=${vehicleType}, deliveryApproved=${deliveryApproved})`
    );
    return;
  }

  const driver = await createDriver({
    fullname: { firstname, lastname },
    email,
    password: hashedPassword,
    phone,
    emailVerified,
    phoneVerified,
    deliveryApproved,
    documentStatus,
    vehicle: {
      color: vehicleColor,
      number: vehicleNumber,
      capacity: vehicleCapacity,
      type: vehicleType,
    },
  });
  console.log(
    `Created driver account: ${driver.email} (id=${driver._id}, vehicle=${vehicleType}, deliveryApproved=${deliveryApproved})`
  );
}

provisionAccount()
  .catch((error) => {
    console.error(`Account provisioning failed: ${safeErrorMessage(error)}`);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closePostgres();
  });

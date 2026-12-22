require("dotenv").config();

const bcrypt = require("bcryptjs");
const { closePostgres, connectPostgres } = require("../config/postgres");
const {
  createStaff,
  findStaffByEmail,
} = require("../repositories/office.repository");

const {
  OFFICE_DEPARTMENTS,
  OFFICE_ROLES,
} = require("../middlewares/office-auth.middleware");
const {
  isValidPassword,
  PASSWORD_POLICY_MESSAGE,
} = require("../utils/password.util");

function safeErrorMessage(error) {
  const message = error instanceof Error ? error.message : "Unknown error";
  return message.replace(/postgres(?:ql)?:\/\/[^\s]+/gi, "[redacted PostgreSQL URI]");
}

async function createOfficeStaff() {
  const databaseUrl = process.env.DATABASE_URL;
  const name = process.env.OFFICE_BOOTSTRAP_NAME?.trim();
  const email = process.env.OFFICE_BOOTSTRAP_EMAIL?.trim().toLowerCase();
  const password = process.env.OFFICE_BOOTSTRAP_PASSWORD;
  const role = process.env.OFFICE_BOOTSTRAP_ROLE || "platform_admin";
  const department = process.env.OFFICE_BOOTSTRAP_DEPARTMENT || "operations";

  if (process.env.OFFICE_BOOTSTRAP_CONFIRM !== "CREATE_STAFF_ACCOUNT") {
    throw new Error("Set OFFICE_BOOTSTRAP_CONFIRM=CREATE_STAFF_ACCOUNT to confirm staff provisioning");
  }
  if (!databaseUrl || !/^postgres(?:ql)?:\/\//i.test(databaseUrl)) {
    throw new Error("DATABASE_URL must be configured for PostgreSQL");
  }
  if (!name || name.length < 2 || name.length > 100) {
    throw new Error("OFFICE_BOOTSTRAP_NAME must contain 2 to 100 characters");
  }
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error("OFFICE_BOOTSTRAP_EMAIL must be a valid email address");
  }
  if (!isValidPassword(password)) {
    throw new Error(
      `OFFICE_BOOTSTRAP_PASSWORD: ${PASSWORD_POLICY_MESSAGE} (max 72 UTF-8 bytes)`
    );
  }
  if (!OFFICE_ROLES.includes(role)) {
    throw new Error(`OFFICE_BOOTSTRAP_ROLE must be one of: ${OFFICE_ROLES.join(", ")}`);
  }
  if (!OFFICE_DEPARTMENTS.some((entry) => entry.key === department)) {
    throw new Error(
      `OFFICE_BOOTSTRAP_DEPARTMENT must be one of: ${OFFICE_DEPARTMENTS.map((entry) => entry.key).join(", ")}`
    );
  }

  await connectPostgres(databaseUrl);
  if (await findStaffByEmail(email)) {
    throw new Error("A Backend Office account already exists for that email");
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const staff = await createStaff({
    name,
    email,
    password: passwordHash,
    role,
    department,
  });
  console.log(`Created Backend Office staff account: ${staff.email} (${staff.role}, ${staff.department})`);
}

createOfficeStaff()
  .catch((error) => {
    console.error(`Backend Office staff provisioning failed: ${safeErrorMessage(error)}`);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closePostgres();
  });

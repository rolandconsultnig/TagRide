const test = require("node:test");
const assert = require("node:assert/strict");

test("Backend Office: role permissions follow least-privilege defaults", () => {
  const { hasOfficePermission } = require("../middlewares/office-auth.middleware");

  assert.equal(hasOfficePermission("platform_admin", "office:support:read"), true);
  assert.equal(hasOfficePermission("operations", "office:support:read"), true);
  assert.equal(hasOfficePermission("support", "office:overview:read"), true);
  assert.equal(hasOfficePermission("finance", "office:support:read"), false);
  assert.equal(hasOfficePermission("auditor", "office:support:read"), false);
  assert.equal(hasOfficePermission("unknown", "office:overview:read"), false);
});

test("Backend Office: staff password is excluded from normal queries", () => {
  const officeStaff = require("../models/office-staff.model");

  assert.equal(officeStaff.schema.path("password").options.select, false);
  assert.deepEqual(officeStaff.schema.path("role").enumValues, [
    "platform_admin",
    "operations",
    "support",
    "finance",
    "auditor",
  ]);
});

test("Backend Office: denies support-case reads to finance staff", () => {
  const { requireOfficePermission } = require("../middlewares/office-auth.middleware");
  const middleware = requireOfficePermission("office:support:read");
  let nextCalled = false;
  const response = {
    statusCode: null,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };

  middleware({ officeStaff: { role: "finance" } }, response, () => {
    nextCalled = true;
  });

  assert.equal(nextCalled, false);
  assert.equal(response.statusCode, 403);
  assert.equal(response.body.error.code, "OFFICE_FORBIDDEN");
});

test("Backend Office: protected API rejects missing staff credentials", async () => {
  const { authenticateOffice } = require("../middlewares/office-auth.middleware");
  let nextCalled = false;
  const response = {
    statusCode: null,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };

  await authenticateOffice({ headers: {} }, response, () => {
    nextCalled = true;
  });

  assert.equal(nextCalled, false);
  assert.equal(response.statusCode, 401);
  assert.equal(response.body.error.code, "OFFICE_UNAUTHORIZED");
});

test("Backend Office: refuses bcrypt passwords above its byte limit", () => {
  const officeStaff = require("../models/office-staff.model");

  assert.throws(
    () => officeStaff.hashPassword("x".repeat(73)),
    /72 UTF-8 bytes or fewer/
  );
});

test("Backend Office: supports all 8 recommended roles and 12 operating departments", () => {
  const {
    OFFICE_DEPARTMENTS,
    OFFICE_ROLES,
    hasOfficePermission,
  } = require("../middlewares/office-auth.middleware");

  assert.equal(OFFICE_DEPARTMENTS.length, 12);
  for (const role of [
    "super_admin",
    "operations_manager",
    "finance_officer",
    "verification_officer",
    "support_agent",
    "haulage_officer",
    "marketing_officer",
    "read_only_auditor",
  ]) {
    assert.equal(OFFICE_ROLES.includes(role), true, `Missing role ${role}`);
  }

  assert.equal(hasOfficePermission("super_admin", "office:admin:write"), true);
  assert.equal(hasOfficePermission("verification_officer", "office:drivers:review"), true);
  assert.equal(hasOfficePermission("verification_officer", "office:finance:write"), false);
  assert.equal(hasOfficePermission("haulage_officer", "office:haulage:write"), true);
  assert.equal(hasOfficePermission("haulage_officer", "office:marketing:write"), false);
  assert.equal(hasOfficePermission("marketing_officer", "office:marketing:write"), true);
  assert.equal(hasOfficePermission("marketing_officer", "office:haulage:write"), false);
  assert.equal(hasOfficePermission("read_only_auditor", "office:reports:read"), true);
  assert.equal(hasOfficePermission("read_only_auditor", "office:bookings:write"), false);
  assert.equal(hasOfficePermission("support_agent", "office:support:write"), true);
  assert.equal(hasOfficePermission("finance_officer", "office:finance:write"), true);
});

const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { getPostgresPool } = require("../config/postgres");
const { createId, recordId } = require("../database/ids");
const { mapAccount } = require("./accounts.repository");

function mapStaff(row, includePassword = false) {
  if (!row) return null;
  const data = { ...row.data };
  if (!includePassword) delete data.password;
  return {
    ...data,
    _id: row.id,
    email: row.email,
    role: row.role,
    department: row.department || data.department || "operations",
    active: row.active,
    tokenVersion: row.token_version,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    generateOfficeToken() {
      if (!process.env.OFFICE_JWT_SECRET || process.env.OFFICE_JWT_SECRET.length < 32) {
        const error = new Error("Backend Office authentication is not configured");
        error.code = "OFFICE_AUTH_UNAVAILABLE";
        throw error;
      }
      return jwt.sign(
        { id: this._id, pv: this.tokenVersion, type: "office" },
        process.env.OFFICE_JWT_SECRET,
        {
          expiresIn: "8h",
          issuer: "tagride-backend-office",
          audience: "tagride-backend-office",
        }
      );
    },
  };
}

async function findStaffById(id) {
  const result = await getPostgresPool().query(
    `SELECT id, email, role, department, active, token_version, data, created_at, updated_at
     FROM office_staff WHERE id = $1`,
    [recordId(id)]
  );
  return mapStaff(result.rows[0]);
}

async function findStaffByEmail(email, { includePassword = false } = {}) {
  const result = await getPostgresPool().query(
    `SELECT id, email, role, department, active, token_version, data, created_at, updated_at
     FROM office_staff WHERE email = $1`,
    [email]
  );
  return mapStaff(result.rows[0], includePassword);
}

async function createStaff({ name, email, password, role, department = "operations", createdBy = null }) {
  const result = await getPostgresPool().query(
    `INSERT INTO office_staff (id, email, role, department, created_by, data)
     VALUES ($1, $2, $3, $4, $5, $6::jsonb)
     RETURNING id, email, role, department, active, token_version, data, created_at, updated_at`,
    [
      createId(),
      email,
      role,
      department,
      createdBy ? recordId(createdBy) : null,
      JSON.stringify({
        name,
        password,
        department,
        lastLoginAt: null,
      }),
    ]
  );
  return mapStaff(result.rows[0]);
}

async function updateStaffLogin(id, lastLoginAt = new Date()) {
  await getPostgresPool().query(
    `UPDATE office_staff
     SET data = jsonb_set(data, '{lastLoginAt}', $2::jsonb, true),
         updated_at = now()
     WHERE id = $1`,
    [recordId(id), JSON.stringify(lastLoginAt.toISOString())]
  );
}

async function incrementStaffTokenVersion(id, tokenVersion) {
  const result = await getPostgresPool().query(
    `UPDATE office_staff
     SET token_version = token_version + 1, updated_at = now()
     WHERE id = $1 AND token_version = $2`,
    [recordId(id), tokenVersion]
  );
  return result.rowCount;
}

async function createAuditEntry({
  actorId,
  actorRole,
  action,
  outcome,
  requestId = null,
  resourceType = null,
  resourceId = null,
  details = {},
}) {
  await getPostgresPool().query(
    `INSERT INTO office_audit_logs
       (id, actor_id, actor_role, action, outcome, request_id,
        resource_type, resource_id, details)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb)`,
    [
      createId(),
      recordId(actorId),
      actorRole,
      action,
      outcome,
      requestId,
      resourceType,
      resourceId,
      JSON.stringify(details),
    ]
  );
}

async function getOfficeOverview() {
  const result = await getPostgresPool().query(
    `SELECT
       (SELECT count(*)::int FROM users) AS users,
       (SELECT count(*)::int FROM drivers) AS drivers,
       (SELECT count(*)::int FROM drivers WHERE status = 'active') AS active_drivers,
       (SELECT count(*)::int FROM rides) AS rides,
       (SELECT count(*)::int FROM rides WHERE status = 'pending') AS pending_rides,
       (SELECT count(*)::int FROM deliveries) AS deliveries,
       (SELECT count(*)::int FROM deliveries WHERE status = 'pending') AS pending_deliveries,
       (SELECT count(*)::int FROM deliveries WHERE status = 'failed' AND support_status = 'open') AS failed_deliveries`
  );
  return result.rows[0];
}

async function listOpenDeliverySupportCases(page, limit) {
  const offset = (page - 1) * limit;
  const [deliveryResult, countResult] = await Promise.all([
    getPostgresPool().query(
      `SELECT d.id, d.sender_id, d.courier_id, d.status, d.support_status,
              d.data, d.created_at, u.data AS sender_data,
              u.created_at AS sender_created_at, u.updated_at AS sender_updated_at,
              c.data AS courier_data, c.status AS courier_status,
              c.vehicle_type AS courier_vehicle_type, c.latitude AS courier_latitude,
              c.longitude AS courier_longitude, c.created_at AS courier_created_at,
              c.updated_at AS courier_updated_at
       FROM deliveries d
       LEFT JOIN users u ON u.id = d.sender_id
       LEFT JOIN drivers c ON c.id = d.courier_id
       WHERE d.status = 'failed' AND d.support_status = 'open'
       ORDER BY (d.data->>'supportOpenedAt')::timestamptz NULLS LAST, d.created_at
       LIMIT $1 OFFSET $2`,
      [limit, offset]
    ),
    getPostgresPool().query(
      "SELECT count(*)::int AS total FROM deliveries WHERE status = 'failed' AND support_status = 'open'"
    ),
  ]);
  const cases = deliveryResult.rows.map((row) => {
    const sender = row.sender_data
      ? mapAccount(
          {
            id: row.sender_id,
            data: row.sender_data,
            created_at: row.sender_created_at,
            updated_at: row.sender_updated_at,
          },
          { userType: "user" }
        )
      : null;
    const courier = row.courier_data
      ? mapAccount(
          {
            id: row.courier_id,
            data: row.courier_data,
            status: row.courier_status,
            vehicle_type: row.courier_vehicle_type,
            latitude: row.courier_latitude,
            longitude: row.courier_longitude,
            created_at: row.courier_created_at,
            updated_at: row.courier_updated_at,
          },
          { userType: "driver" }
        )
      : null;
    return {
      id: row.id,
      ...row.data,
      supportStatus: row.support_status,
      createdAt: row.created_at,
      sender,
      courier,
    };
  });
  return { cases, total: countResult.rows[0].total };
}

async function verifyStaffPassword(staff, password) {
  if (!staff?.password) return false;
  return bcrypt.compare(password, staff.password);
}

module.exports = {
  createAuditEntry,
  createStaff,
  findStaffByEmail,
  findStaffById,
  getOfficeOverview,
  incrementStaffTokenVersion,
  listOpenDeliverySupportCases,
  updateStaffLogin,
  verifyStaffPassword,
};

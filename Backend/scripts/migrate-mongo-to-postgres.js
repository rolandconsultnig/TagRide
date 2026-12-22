require("dotenv").config();

const mongoose = require("mongoose");
const {
  connectPostgres,
  getPostgresPool,
} = require("../config/postgres");

const TARGET_TABLES = [
  "users",
  "drivers",
  "rides",
  "deliveries",
  "office_staff",
  "office_audit_logs",
  "blacklist_tokens",
  "backend_logs",
  "frontend_logs",
];

function normalize(value) {
  if (value instanceof mongoose.Types.ObjectId) return value.toString();
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map(normalize);
  if (value && typeof value === "object") {
    if (typeof value.toObject === "function") return normalize(value.toObject());
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, normalize(item)])
    );
  }
  return value;
}

function documentData(document, excluded = []) {
  const omit = new Set(["_id", "createdAt", "updatedAt", ...excluded]);
  return normalize(
    Object.fromEntries(
      Object.entries(document).filter(([key]) => !omit.has(key))
    )
  );
}

function recordId(value) {
  if (!value) return null;
  return String(value._id || value);
}

function dateValue(value) {
  return value ? new Date(value) : new Date();
}

function jsonValue(value) {
  return JSON.stringify(normalize(value));
}

async function readCollection(database, names, name) {
  if (!names.has(name)) return [];
  return database.collection(name).find({}).toArray();
}

async function insertUsers(client, documents) {
  for (const document of documents) {
    const data = documentData(document);
    data.rides = (document.rides || []).map(recordId);
    await client.query(
      `INSERT INTO users (id, email, data, created_at, updated_at)
       VALUES ($1, $2, $3::jsonb, $4, $5)`,
      [
        recordId(document._id),
        document.email,
        jsonValue(data),
        dateValue(document.createdAt),
        dateValue(document.updatedAt || document.createdAt),
      ]
    );
  }
}

async function insertDrivers(client, documents) {
  const ids = new Set();
  for (const document of documents) {
    const id = recordId(document._id);
    if (ids.has(id)) {
      throw new Error(`Duplicate driver ID found while migrating: ${id}`);
    }
    ids.add(id);

    const data = documentData(document);
    data.rides = (document.rides || []).map(recordId);
    const coordinates = document.location?.coordinates || [0, 0];
    await client.query(
      `INSERT INTO drivers
         (id, email, status, vehicle_type, latitude, longitude, data, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9)`,
      [
        id,
        document.email,
        document.status || "inactive",
        document.vehicle?.type || null,
        Number(coordinates[1]) || 0,
        Number(coordinates[0]) || 0,
        jsonValue(data),
        dateValue(document.createdAt),
        dateValue(document.updatedAt || document.createdAt),
      ]
    );
  }
}

async function insertOfficeStaff(client, documents) {
  const createdByReferences = [];
  for (const document of documents) {
    const data = documentData(document, ["createdBy"]);
    await client.query(
      `INSERT INTO office_staff
         (id, email, role, active, token_version, created_by, data, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9)`,
      [
        recordId(document._id),
        document.email,
        document.role,
        document.active !== false,
        Number(document.tokenVersion) || 0,
        null,
        jsonValue(data),
        dateValue(document.createdAt),
        dateValue(document.updatedAt || document.createdAt),
      ]
    );
    if (document.createdBy) {
      createdByReferences.push({
        id: recordId(document._id),
        createdBy: recordId(document.createdBy),
      });
    }
  }
  for (const reference of createdByReferences) {
    await client.query(
      "UPDATE office_staff SET created_by = $1 WHERE id = $2",
      [reference.createdBy, reference.id]
    );
  }
}

async function insertRides(client, documents) {
  for (const document of documents) {
    const data = documentData(document, [
      "user",
      "driver",
      "captain",
      "captainRating",
    ]);
    data.messages = (document.messages || []).map((message) => ({
      ...normalize(message),
      by: message.by === "captain" ? "driver" : message.by,
    }));
    if (document.driverRating || document.captainRating) {
      data.driverRating = normalize(
        document.driverRating || document.captainRating
      );
    }
    await client.query(
      `INSERT INTO rides (id, user_id, driver_id, status, dispatch_expires_at, data, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8)`,
      [
        recordId(document._id),
        recordId(document.user),
        recordId(document.driver || document.captain),
        document.status || "pending",
        document.dispatchExpiresAt || null,
        jsonValue(data),
        dateValue(document.createdAt),
        dateValue(document.updatedAt || document.createdAt),
      ]
    );
  }
}

async function insertDeliveries(client, documents) {
  for (const document of documents) {
    const data = documentData(document, [
      "sender",
      "courier",
      "idempotencyKey",
      "status",
      "supportStatus",
      "dispatchExpiresAt",
    ]);
    await client.query(
      `INSERT INTO deliveries
         (id, sender_id, courier_id, idempotency_key, status, support_status,
          dispatch_expires_at, data, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9, $10)`,
      [
        recordId(document._id),
        recordId(document.sender),
        recordId(document.courier),
        document.idempotencyKey,
        document.status || "pending",
        document.supportStatus || "none",
        document.dispatchExpiresAt || null,
        jsonValue(data),
        dateValue(document.createdAt),
        dateValue(document.updatedAt || document.createdAt),
      ]
    );
  }
}

async function insertAuditLogs(client, documents) {
  for (const document of documents) {
    await client.query(
      `INSERT INTO office_audit_logs
         (id, actor_id, actor_role, action, outcome, request_id, resource_type,
          resource_id, details, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10)`,
      [
        recordId(document._id),
        recordId(document.actor),
        document.actorRole,
        document.action,
        document.outcome,
        document.requestId || null,
        document.resourceType || null,
        document.resourceId || null,
        jsonValue(document.details || {}),
        dateValue(document.createdAt),
      ]
    );
  }
}

async function insertBlacklistTokens(client, documents) {
  for (const document of documents) {
    const createdAt = dateValue(document.createdAt);
    await client.query(
      `INSERT INTO blacklist_tokens (token, created_at, expires_at)
       VALUES ($1, $2, $3)`,
      [document.token, createdAt, new Date(createdAt.getTime() + 86_400_000)]
    );
  }
}

async function insertLogs(client, table, documents) {
  for (const document of documents) {
    await client.query(
      `INSERT INTO ${table} (id, data, created_at) VALUES ($1, $2::jsonb, $3)`,
      [
        recordId(document._id),
        jsonValue(documentData(document)),
        dateValue(document.timestamp || document.createdAt),
      ]
    );
  }
}

async function migrateMongoToPostgres({
  mongoUrl = process.env.MONGODB_DEV_URL,
  databaseUrl = process.env.DATABASE_URL,
} = {}) {
  if (!mongoUrl) throw new Error("MONGODB_DEV_URL must be configured for migration");
  if (!databaseUrl) throw new Error("DATABASE_URL must be configured for migration");

  await mongoose.connect(mongoUrl);
  try {
    await connectPostgres(databaseUrl);
    const mongoDatabase = mongoose.connection.db;
    const collections = await mongoDatabase
      .listCollections({}, { nameOnly: true })
      .toArray();
    const collectionNames = new Set(collections.map(({ name }) => name));
    const [users, drivers, captains, rides, deliveries, officeStaff, auditLogs,
      blacklistTokens, backendLogs, frontendLogs] = await Promise.all([
      readCollection(mongoDatabase, collectionNames, "users"),
      readCollection(mongoDatabase, collectionNames, "drivers"),
      readCollection(mongoDatabase, collectionNames, "captains"),
      readCollection(mongoDatabase, collectionNames, "rides"),
      readCollection(mongoDatabase, collectionNames, "deliveries"),
      readCollection(mongoDatabase, collectionNames, "officestaffs"),
      readCollection(mongoDatabase, collectionNames, "officeauditlogs"),
      readCollection(mongoDatabase, collectionNames, "blacklisttokens"),
      readCollection(mongoDatabase, collectionNames, "backendlogs"),
      readCollection(mongoDatabase, collectionNames, "frontendlogs"),
    ]);

    const allDrivers = [...drivers, ...captains];
    const pool = getPostgresPool();
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const existingCounts = [];
      for (const table of TARGET_TABLES) {
        const result = await client.query(
          `SELECT count(*)::int AS count FROM ${table}`
        );
        existingCounts.push([table, result.rows[0].count]);
      }
      const populatedTables = existingCounts
        .filter(([, count]) => count > 0)
        .map(([table]) => table);
      if (populatedTables.length) {
        throw new Error(
          `PostgreSQL target is not empty (${populatedTables.join(", ")}); no MongoDB records were migrated`
        );
      }

      await insertUsers(client, users);
      await insertDrivers(client, allDrivers);
      await insertOfficeStaff(client, officeStaff);
      await insertRides(client, rides);
      await insertDeliveries(client, deliveries);
      await insertAuditLogs(client, auditLogs);
      await insertBlacklistTokens(client, blacklistTokens);
      await insertLogs(client, "backend_logs", backendLogs);
      await insertLogs(client, "frontend_logs", frontendLogs);
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }

    console.log(
      JSON.stringify(
        {
          migrated: {
            users: users.length,
            drivers: allDrivers.length,
            rides: rides.length,
            deliveries: deliveries.length,
            officeStaff: officeStaff.length,
            officeAuditLogs: auditLogs.length,
            blacklistTokens: blacklistTokens.length,
            backendLogs: backendLogs.length,
            frontendLogs: frontendLogs.length,
          },
        },
        null,
        2
      )
    );
  } finally {
    await mongoose.disconnect();
  }
}

if (require.main === module) {
  migrateMongoToPostgres().catch((error) => {
    console.error("MongoDB to PostgreSQL migration failed:", error.message);
    process.exitCode = 1;
  });
}

module.exports = {
  migrateMongoToPostgres,
  normalize,
  documentData,
};

const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { getPostgresPool } = require("../config/postgres");
const { createId, recordId } = require("../database/ids");
const { normalizePhoneNumber } = require("../utils/phone.util");

function mapAccount(row, { userType, includePassword = false } = {}) {
  if (!row) return null;
  const data = { ...row.data };
  if (!includePassword) delete data.password;
  data.rides = data.rides || [];
  data.email = data.email || "";
  data.emailVerified = data.emailVerified ?? false;
  data.phoneVerified = data.phoneVerified ?? false;
  data.rating = data.rating ?? 5;
  data.ratingCount = data.ratingCount ?? 0;
  data.tokenVersion = data.tokenVersion ?? 0;
  if (userType === "driver") {
    data.status = row.status || "inactive";
    data.deliveryApproved = data.deliveryApproved === true;
    data.wallet = data.wallet || {
      balance: 0,
      debtLimit: -1000,
      transactions: [],
    };
    if (data.vehicle) data.vehicle.type = row.vehicle_type || data.vehicle.type;
    data.location = {
      type: "Point",
      coordinates: [Number(row.longitude) || 0, Number(row.latitude) || 0],
    };
  }
  return {
    ...data,
    _id: row.id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    generateAuthToken() {
      return jwt.sign(
        { id: this._id, userType, pv: this.tokenVersion || 0 },
        process.env.JWT_SECRET,
        { expiresIn: "24h" }
      );
    },
    comparePassword(password) {
      if (!includePassword || !this.password) {
        throw new Error("Password was not selected for this account");
      }
      return bcrypt.compare(password, this.password);
    },
  };
}

async function findAccount(table, id, userType, includePassword) {
  const driverColumns =
    userType === "driver"
      ? ", status, vehicle_type, latitude, longitude"
      : "";
  const result = await getPostgresPool().query(
    `SELECT id, data, created_at, updated_at${driverColumns}
     FROM ${table} WHERE id = $1`,
    [recordId(id)]
  );
  return mapAccount(result.rows[0], { userType, includePassword });
}

async function findAccountByEmail(table, email, userType, includePassword) {
  const clean = typeof email === "string" ? email.trim().toLowerCase() : "";
  if (!clean) return null;
  const driverColumns =
    userType === "driver"
      ? ", status, vehicle_type, latitude, longitude"
      : "";
  const result = await getPostgresPool().query(
    `SELECT id, data, created_at, updated_at${driverColumns}
     FROM ${table} WHERE LOWER(email) = LOWER($1)`,
    [clean]
  );
  return mapAccount(result.rows[0], { userType, includePassword });
}

function phoneVariants(rawPhone) {
  const raw = typeof rawPhone === "string" ? rawPhone.trim() : "";
  const normalized = normalizePhoneNumber(raw);
  const set = new Set();
  if (raw) set.add(raw);
  if (normalized) {
    set.add(normalized);
    set.add(`+${normalized}`);
    if (normalized.startsWith("234") && normalized.length === 13) {
      set.add(`0${normalized.slice(3)}`);
      set.add(normalized.slice(3));
    }
  }
  return Array.from(set);
}

async function findAccountByPhone(table, phone, userType, includePassword) {
  const variants = phoneVariants(phone);
  if (!variants.length) return null;
  const driverColumns =
    userType === "driver"
      ? ", status, vehicle_type, latitude, longitude"
      : "";
  const result = await getPostgresPool().query(
    `SELECT id, data, created_at, updated_at${driverColumns}
     FROM ${table} WHERE (data->>'phone') = ANY($1::text[])
     LIMIT 1`,
    [variants]
  );
  return mapAccount(result.rows[0], { userType, includePassword });
}

async function findAccountByIdentifier(table, identifier, userType, includePassword) {
  const clean = typeof identifier === "string" ? identifier.trim() : "";
  if (!clean) return null;
  if (clean.includes("@")) {
    return findAccountByEmail(table, clean, userType, includePassword);
  }
  const byPhone = await findAccountByPhone(table, clean, userType, includePassword);
  if (byPhone) return byPhone;
  return findAccountByEmail(table, clean, userType, includePassword);
}

async function createAccount(table, userType, accountData) {
  const id = createId();
  const dbEmail =
    typeof accountData.email === "string" && accountData.email.trim()
      ? accountData.email.trim().toLowerCase()
      : null;
  const storedData = {
    ...accountData,
    email: dbEmail || "",
  };
  const result =
    userType === "driver"
      ? await getPostgresPool().query(
          `INSERT INTO drivers
             (id, email, status, vehicle_type, latitude, longitude, data)
           VALUES ($1, $2, 'inactive', $3, $4, $5, $6::jsonb)
           RETURNING id, data, created_at, updated_at, status, vehicle_type, latitude, longitude`,
          [
            id,
            dbEmail,
            storedData.vehicle?.type || null,
            Number(storedData.location?.coordinates?.[1]) || 0,
            Number(storedData.location?.coordinates?.[0]) || 0,
            JSON.stringify(storedData),
          ]
        )
      : await getPostgresPool().query(
          `INSERT INTO users (id, email, data)
           VALUES ($1, $2, $3::jsonb)
           RETURNING id, data, created_at, updated_at`,
          [id, dbEmail, JSON.stringify(storedData)]
        );
  return mapAccount(result.rows[0], { userType, includePassword: true });
}

async function updateAccount(table, userType, id, patch) {
  const cleanPatch = { ...patch };
  const result =
    userType === "driver"
      ? await getPostgresPool().query(
          `UPDATE drivers
           SET email = COALESCE($2, email),
               status = COALESCE($3, status),
               vehicle_type = COALESCE($4, vehicle_type),
               latitude = COALESCE($5, latitude),
               longitude = COALESCE($6, longitude),
               data = data || $7::jsonb,
               updated_at = now()
           WHERE id = $1
           RETURNING id, data, created_at, updated_at, status, vehicle_type, latitude, longitude`,
          [
            recordId(id),
            cleanPatch.email || null,
            cleanPatch.status || null,
            cleanPatch.vehicle?.type || null,
            cleanPatch.location?.coordinates
              ? Number(cleanPatch.location.coordinates[1])
              : null,
            cleanPatch.location?.coordinates
              ? Number(cleanPatch.location.coordinates[0])
              : null,
            JSON.stringify(cleanPatch),
          ]
        )
      : await getPostgresPool().query(
          `UPDATE users
           SET email = COALESCE($2, email),
               data = data || $3::jsonb,
               updated_at = now()
           WHERE id = $1
           RETURNING id, data, created_at, updated_at`,
          [
            recordId(id),
            cleanPatch.email || null,
            JSON.stringify(cleanPatch),
          ]
        );
  return mapAccount(result.rows[0], { userType });
}

async function addRideToAccount(table, id, rideId) {
  await getPostgresPool().query(
    `UPDATE ${table}
     SET data = jsonb_set(
       data,
       '{rides}',
       (
         SELECT COALESCE(jsonb_agg(ride_id), '[]'::jsonb)
         FROM (
           SELECT DISTINCT ride_id
           FROM (
             SELECT jsonb_array_elements_text(COALESCE(data->'rides', '[]'::jsonb)) AS ride_id
             UNION ALL
             SELECT $2::text AS ride_id
           ) AS ride_ids
         ) AS distinct_rides
       ),
       true
     ),
     updated_at = now()
     WHERE id = $1`,
    [recordId(id), recordId(rideId)]
  );
}

async function removeRideFromDriver(id, rideId) {
  await getPostgresPool().query(
    `UPDATE drivers
     SET data = jsonb_set(
       data,
       '{rides}',
       COALESCE(
         (
           SELECT jsonb_agg(value)
           FROM jsonb_array_elements_text(COALESCE(data->'rides', '[]'::jsonb)) AS value
           WHERE value <> $2
         ),
         '[]'::jsonb
       ),
       true
     ),
     updated_at = now()
     WHERE id = $1`,
    [recordId(id), recordId(rideId)]
  );
}

async function findNearbyDrivers({
  latitude,
  longitude,
  radiusKm,
  vehicleType,
  limit = 50,
}) {
  const result = await getPostgresPool().query(
    `SELECT id, data, created_at, updated_at, status, vehicle_type, latitude, longitude
     FROM drivers
     WHERE status = 'active'
       AND vehicle_type = $3
       AND EXISTS (
         SELECT 1 FROM driver_daily_passes p
         WHERE p.driver_id = drivers.id
           AND p.status = 'active'
           AND p.expires_at > now()
       )
       AND 6371 * 2 * asin(sqrt(
         power(sin(radians(latitude - $1) / 2), 2) +
         cos(radians($1)) * cos(radians(latitude)) *
         power(sin(radians(longitude - $2) / 2), 2)
       )) <= $4
     ORDER BY 6371 * 2 * asin(sqrt(
       power(sin(radians(latitude - $1) / 2), 2) +
       cos(radians($1)) * cos(radians(latitude)) *
       power(sin(radians(longitude - $2) / 2), 2)
     ))
     LIMIT $5`,
    [latitude, longitude, vehicleType, radiusKm, limit]
  );
  return result.rows.map((row) =>
    mapAccount(row, { userType: "driver" })
  );
}

async function findEligibleDrivers({
  driverIds,
  vehicleType,
  excludeIds = [],
  limit = 50,
}) {
  if (!driverIds.length) return [];
  const excluded = new Set(excludeIds.map(String));
  const result = await getPostgresPool().query(
    `SELECT id, data, created_at, updated_at, status, vehicle_type, latitude, longitude
     FROM drivers
     WHERE id = ANY($1::text[])
       AND status = 'active'
       AND vehicle_type = $2
       AND EXISTS (
         SELECT 1 FROM driver_daily_passes p
         WHERE p.driver_id = drivers.id
           AND p.status = 'active'
           AND p.expires_at > now()
       )
     LIMIT $3`,
    [driverIds.map(recordId).filter((id) => !excluded.has(id)), vehicleType, limit]
  );
  return result.rows.map((row) => mapAccount(row, { userType: "driver" }));
}

async function countAccounts(table, filters = {}) {
  const conditions = [];
  const values = [];
  if (filters.status) {
    values.push(filters.status);
    conditions.push(`status = $${values.length}`);
  }
  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
  const result = await getPostgresPool().query(
    `SELECT count(*)::int AS count FROM ${table} ${where}`,
    values
  );
  return result.rows[0].count;
}

async function hashPassword(password) {
  return bcrypt.hash(password, 10);
}

/**
 * Atomically increments a numeric counter inside the driver's stats object.
 * field must be an internal constant — it is interpolated into the JSONB path.
 */
async function incrementDriverStat(id, field) {
  if (!/^[a-zA-Z]+$/.test(field)) throw new Error("Invalid stats field");
  await getPostgresPool().query(
    `UPDATE drivers
     SET data = jsonb_set(
       data,
       '{stats}',
       jsonb_set(
         COALESCE(data->'stats', '{}'::jsonb),
         '{${field}}',
         to_jsonb(COALESCE((data->'stats'->>'${field}')::int, 0) + 1),
         true
       ),
       true
     ),
     updated_at = now()
     WHERE id = $1`,
    [recordId(id)]
  );
}

module.exports = {
  mapAccount,
  findUserById: (id, options = {}) =>
    findAccount("users", id, "user", options.includePassword),
  findUserByEmail: (email, options = {}) =>
    findAccountByEmail("users", email, "user", options.includePassword),
  findUserByPhone: (phone, options = {}) =>
    findAccountByPhone("users", phone, "user", options.includePassword),
  findUserByIdentifier: (identifier, options = {}) =>
    findAccountByIdentifier("users", identifier, "user", options.includePassword),
  createUser: (data) => createAccount("users", "user", data),
  updateUser: (id, patch) => updateAccount("users", "user", id, patch),
  addRideToUser: (id, rideId) => addRideToAccount("users", id, rideId),
  countUsers: () => countAccounts("users"),
  findDriverById: (id, options = {}) =>
    findAccount("drivers", id, "driver", options.includePassword),
  findDriverByEmail: (email, options = {}) =>
    findAccountByEmail("drivers", email, "driver", options.includePassword),
  findDriverByPhone: (phone, options = {}) =>
    findAccountByPhone("drivers", phone, "driver", options.includePassword),
  findDriverByIdentifier: (identifier, options = {}) =>
    findAccountByIdentifier("drivers", identifier, "driver", options.includePassword),
  createDriver: (data) => createAccount("drivers", "driver", data),
  updateDriver: (id, patch) => updateAccount("drivers", "driver", id, patch),
  addRideToDriver: (id, rideId) =>
    addRideToAccount("drivers", id, rideId),
  removeRideFromDriver,
  findNearbyDrivers,
  findEligibleDrivers,
  countDrivers: (filters) => countAccounts("drivers", filters),
  hashPassword,
  incrementDriverStat,
};

const { getPostgresPool } = require("../config/postgres");
const { createId, recordId } = require("../database/ids");
const { mapAccount } = require("./accounts.repository");

function mapDelivery(row) {
  if (!row) return null;
  return {
    ...row.data,
    _id: row.id,
    sender: row.sender_id,
    courier: row.courier_id,
    idempotencyKey: row.idempotency_key,
    status: row.status,
    supportStatus: row.support_status,
    dispatchExpiresAt: row.dispatch_expires_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapDeliveryWithParticipants(row) {
  const delivery = mapDelivery(row);
  delivery.sender = row.sender_data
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
  delivery.courier = row.courier_data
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
  return delivery;
}

async function findDeliveryById(id, { withParticipants = false } = {}) {
  const joins = withParticipants
    ? `, u.data AS sender_data, u.created_at AS sender_created_at,
         u.updated_at AS sender_updated_at,
         c.data AS courier_data, c.status AS courier_status,
         c.vehicle_type AS courier_vehicle_type, c.latitude AS courier_latitude,
         c.longitude AS courier_longitude, c.created_at AS courier_created_at,
         c.updated_at AS courier_updated_at`
    : "";
  const from = withParticipants
    ? `LEFT JOIN users u ON u.id = d.sender_id
       LEFT JOIN drivers c ON c.id = d.courier_id`
    : "";
  const result = await getPostgresPool().query(
    `SELECT d.id, d.sender_id, d.courier_id, d.idempotency_key,
            d.status, d.support_status, d.dispatch_expires_at, d.data,
            d.created_at, d.updated_at${joins}
     FROM deliveries d ${from} WHERE d.id = $1`,
    [recordId(id)]
  );
  const row = result.rows[0];
  if (!row) return null;
  return withParticipants ? mapDeliveryWithParticipants(row) : mapDelivery(row);
}

async function findDeliveryByIdempotency(senderId, key) {
  const result = await getPostgresPool().query(
    `SELECT id, sender_id, courier_id, idempotency_key, status, support_status,
            dispatch_expires_at, data, created_at, updated_at
     FROM deliveries WHERE sender_id = $1 AND idempotency_key = $2`,
    [recordId(senderId), key]
  );
  return mapDelivery(result.rows[0]);
}

async function createDeliveryRecord({
  senderId,
  idempotencyKey,
  data,
}) {
  const result = await getPostgresPool().query(
    `INSERT INTO deliveries
       (id, sender_id, idempotency_key, status, support_status, data)
     VALUES ($1, $2, $3, 'pending', 'none', $4::jsonb)
     ON CONFLICT (sender_id, idempotency_key) DO NOTHING
     RETURNING id, sender_id, courier_id, idempotency_key, status,
               support_status, dispatch_expires_at, data, created_at, updated_at`,
    [createId(), recordId(senderId), idempotencyKey, JSON.stringify(data)]
  );
  return result.rows[0] ? mapDelivery(result.rows[0]) : null;
}

async function findDeliveriesBySender(senderId) {
  const result = await getPostgresPool().query(
    `SELECT id, sender_id, courier_id, idempotency_key, status, support_status,
            dispatch_expires_at, data, created_at, updated_at
     FROM deliveries WHERE sender_id = $1 ORDER BY created_at DESC`,
    [recordId(senderId)]
  );
  return result.rows.map(mapDelivery);
}

async function findDeliveryHistory(userType, accountId) {
  const ownerColumn = userType === "driver" ? "courier_id" : "sender_id";
  const result = await getPostgresPool().query(
    `SELECT d.id, d.sender_id, d.courier_id, d.idempotency_key,
            d.status, d.support_status, d.dispatch_expires_at, d.data,
            d.created_at, d.updated_at,
            u.data AS sender_data, u.created_at AS sender_created_at,
            u.updated_at AS sender_updated_at,
            c.data AS courier_data, c.status AS courier_status,
            c.vehicle_type AS courier_vehicle_type, c.latitude AS courier_latitude,
            c.longitude AS courier_longitude, c.created_at AS courier_created_at,
            c.updated_at AS courier_updated_at
     FROM deliveries d
     LEFT JOIN users u ON u.id = d.sender_id
     LEFT JOIN drivers c ON c.id = d.courier_id
     WHERE d.${ownerColumn} = $1
     ORDER BY d.created_at DESC
     LIMIT 50`,
    [recordId(accountId)]
  );
  return result.rows.map(mapDeliveryWithParticipants);
}

async function findEligibleCouriers(driverIds, excludeIds, limit) {
  if (!driverIds.length) return [];
  const excluded = new Set(excludeIds.map(String));
  const ids = driverIds.map(recordId).filter((id) => !excluded.has(id));
  if (!ids.length) return [];
  const result = await getPostgresPool().query(
    `SELECT id, email, status, vehicle_type, latitude, longitude, data,
            created_at, updated_at
     FROM drivers
     WHERE id = ANY($1::text[]) AND status = 'active'
       AND vehicle_type = 'bike' AND data->>'deliveryApproved' = 'true'
     LIMIT $2`,
    [ids, limit]
  );
  return result.rows.map((row) =>
    mapAccount(row, { userType: "driver" })
  );
}

async function claimDeliveryOffers(id, courierIds, expiresAt) {
  const result = await getPostgresPool().query(
    `UPDATE deliveries
     SET dispatch_expires_at = $3,
         data = jsonb_set(
           data,
           '{notifiedCouriers}',
           (
             SELECT COALESCE(jsonb_agg(driver_id), '[]'::jsonb)
             FROM (
               SELECT DISTINCT driver_id
               FROM (
                 SELECT jsonb_array_elements_text(
                   COALESCE(data->'notifiedCouriers', '[]'::jsonb)
                 ) AS driver_id
                 UNION ALL
                 SELECT unnest($2::text[]) AS driver_id
               ) AS ids
             ) AS unique_ids
           ),
           true
         ),
         updated_at = now()
     WHERE id = $1 AND status = 'pending'
     RETURNING id, sender_id, courier_id, idempotency_key, status,
               support_status, dispatch_expires_at, data, created_at, updated_at`,
    [recordId(id), courierIds.map(recordId), expiresAt]
  );
  return mapDelivery(result.rows[0]);
}

async function acceptDeliveryRecord(id, courierId) {
  const result = await getPostgresPool().query(
    `UPDATE deliveries
     SET status = 'accepted', courier_id = $2, updated_at = now(),
         data = jsonb_set(
           data,
           '{statusHistory}',
           COALESCE(data->'statusHistory', '[]'::jsonb) || $3::jsonb,
           true
         )
     WHERE id = $1 AND status = 'pending'
       AND dispatch_expires_at > now()
       AND COALESCE(data->'notifiedCouriers', '[]'::jsonb) ? $2
     RETURNING id`,
    [
      recordId(id),
      recordId(courierId),
      JSON.stringify([{ status: "accepted", actorType: "driver", actorId: recordId(courierId) }]),
    ]
  );
  return result.rowCount ? findDeliveryById(id, { withParticipants: true }) : null;
}

async function transitionDelivery({
  id,
  courierId,
  requiredStatus,
  nextStatus,
  dataPatch = {},
  actorId,
  actorType = "driver",
}) {
  const historyEntry = {
    status: nextStatus,
    actorType,
    actorId: recordId(actorId),
  };
  const result = await getPostgresPool().query(
    `UPDATE deliveries
     SET status = $3, updated_at = now(),
         data = jsonb_set(
           data || $4::jsonb,
           '{statusHistory}',
           COALESCE(data->'statusHistory', '[]'::jsonb) || $5::jsonb,
           true
         )
     WHERE id = $1 AND courier_id = $2 AND status = $6
     RETURNING id`,
    [
      recordId(id),
      recordId(courierId),
      nextStatus,
      JSON.stringify(dataPatch),
      JSON.stringify([historyEntry]),
      requiredStatus,
    ]
  );
  return result.rowCount ? findDeliveryById(id, { withParticipants: true }) : null;
}

async function recordCodeFailure({
  id,
  courierId,
  status,
  codeField,
  attemptsField,
  code,
}) {
  const client = await getPostgresPool().connect();
  try {
    await client.query("BEGIN");
    const result = await client.query(
      `SELECT data FROM deliveries
       WHERE id = $1 AND courier_id = $2 AND status = $3 FOR UPDATE`,
      [recordId(id), recordId(courierId), status]
    );
    const row = result.rows[0];
    if (!row) {
      await client.query("ROLLBACK");
      return { kind: "unavailable" };
    }
    if (row.data[codeField] !== code) {
      const attempts = Number(row.data[attemptsField]) || 0;
      if (attempts >= 5) {
        await client.query("ROLLBACK");
        return { kind: "exceeded" };
      }
      await client.query(
        `UPDATE deliveries
         SET data = jsonb_set(data, $2::text[], to_jsonb($3::integer), true),
             updated_at = now()
         WHERE id = $1`,
        [recordId(id), [attemptsField], attempts + 1]
      );
      await client.query("COMMIT");
      return { kind: "invalid" };
    }
    await client.query("COMMIT");
    return { kind: "valid" };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

async function retryableDelivery(id, senderId) {
  const result = await getPostgresPool().query(
    `SELECT id, sender_id, courier_id, idempotency_key, status, support_status,
            dispatch_expires_at, data, created_at, updated_at
     FROM deliveries
     WHERE id = $1 AND sender_id = $2 AND status = 'pending'
       AND (dispatch_expires_at IS NULL OR dispatch_expires_at <= now())`,
    [recordId(id), recordId(senderId)]
  );
  return mapDelivery(result.rows[0]);
}

async function declineDeliveryOffer(id, courierId) {
  const result = await getPostgresPool().query(
    `SELECT id, sender_id, courier_id, idempotency_key, status, support_status,
            dispatch_expires_at, data, created_at, updated_at
     FROM deliveries
     WHERE id = $1 AND status = 'pending'
       AND COALESCE(data->'notifiedCouriers', '[]'::jsonb) ? $2`,
    [recordId(id), recordId(courierId)]
  );
  return mapDelivery(result.rows[0]);
}

async function cancelDeliveryRecord(id, senderId) {
  const result = await getPostgresPool().query(
    `UPDATE deliveries
     SET status = 'cancelled', updated_at = now(),
         data = jsonb_set(
           data,
           '{statusHistory}',
           COALESCE(data->'statusHistory', '[]'::jsonb) || $3::jsonb,
           true
         )
     WHERE id = $1 AND sender_id = $2 AND status IN ('pending', 'accepted')
     RETURNING id`,
    [
      recordId(id),
      recordId(senderId),
      JSON.stringify([{ status: "cancelled", actorType: "user", actorId: recordId(senderId) }]),
    ]
  );
  return result.rowCount ? findDeliveryById(id, { withParticipants: true }) : null;
}

module.exports = {
  acceptDeliveryRecord,
  cancelDeliveryRecord,
  claimDeliveryOffers,
  createDeliveryRecord,
  declineDeliveryOffer,
  findDeliveryById,
  findDeliveryByIdempotency,
  findDeliveryHistory,
  findDeliveriesBySender,
  findEligibleCouriers,
  recordCodeFailure,
  retryableDelivery,
  transitionDelivery,
};

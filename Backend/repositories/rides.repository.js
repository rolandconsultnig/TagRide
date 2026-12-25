const { getPostgresPool } = require("../config/postgres");
const { createId, recordId } = require("../database/ids");
const { mapAccount } = require("./accounts.repository");

function mapRide(row) {
  if (!row) return null;
  return {
    ...row.data,
    _id: row.id,
    user: row.user_id,
    driver: row.driver_id,
    status: row.status,
    dispatchExpiresAt: row.dispatch_expires_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function findRideById(id) {
  const result = await getPostgresPool().query(
    `SELECT id, user_id, driver_id, status, dispatch_expires_at, data,
            created_at, updated_at
     FROM rides WHERE id = $1`,
    [recordId(id)]
  );
  return mapRide(result.rows[0]);
}

async function findRideWithParticipants(id) {
  const result = await getPostgresPool().query(
    `SELECT r.id, r.user_id, r.driver_id, r.status, r.dispatch_expires_at,
            r.data, r.created_at, r.updated_at,
            u.data AS user_data, u.created_at AS user_created_at,
            u.updated_at AS user_updated_at,
            d.data AS driver_data, d.status AS driver_status,
            d.vehicle_type AS driver_vehicle_type, d.latitude AS driver_latitude,
            d.longitude AS driver_longitude, d.created_at AS driver_created_at,
            d.updated_at AS driver_updated_at
     FROM rides r
     LEFT JOIN users u ON u.id = r.user_id
     LEFT JOIN drivers d ON d.id = r.driver_id
     WHERE r.id = $1`,
    [recordId(id)]
  );
  const row = result.rows[0];
  if (!row) return null;
  const ride = mapRide(row);
  ride.user = row.user_data
    ? mapAccount(
        {
          id: row.user_id,
          data: row.user_data,
          created_at: row.user_created_at,
          updated_at: row.user_updated_at,
        },
        { userType: "user" }
      )
    : null;
  ride.driver = row.driver_data
    ? mapAccount(
        {
          id: row.driver_id,
          data: row.driver_data,
          status: row.driver_status,
          vehicle_type: row.driver_vehicle_type,
          latitude: row.driver_latitude,
          longitude: row.driver_longitude,
          created_at: row.driver_created_at,
          updated_at: row.driver_updated_at,
        },
        { userType: "driver" }
      )
    : null;
  return ride;
}

async function createRideRecord(userId, data) {
  const client = await getPostgresPool().connect();
  try {
    await client.query("BEGIN");
    const id = createId();
    const result = await client.query(
      `INSERT INTO rides (id, user_id, status, data)
       VALUES ($1, $2, 'pending', $3::jsonb)
       RETURNING id, user_id, driver_id, status, dispatch_expires_at, data,
                 created_at, updated_at`,
      [id, recordId(userId), JSON.stringify(data)]
    );
    await client.query(
      `UPDATE users
       SET data = jsonb_set(
         data,
         '{rides}',
         COALESCE(data->'rides', '[]'::jsonb) || to_jsonb($2::text),
         true
       ),
       updated_at = now()
       WHERE id = $1`,
      [recordId(userId), id]
    );
    await client.query("COMMIT");
    return mapRide(result.rows[0]);
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

async function acceptRideAtomically(rideId, driverId, expectedVehicleType) {
  const pool = getPostgresPool();
  const client = await pool.connect();
  let accepted = false;
  try {
    await client.query("BEGIN");
    const driverResult = await client.query(
      `SELECT id, data, status, vehicle_type
       FROM drivers WHERE id = $1 FOR UPDATE`,
      [recordId(driverId)]
    );
    const driver = driverResult.rows[0];
    if (!driver || driver.status !== "active") {
      const error = new Error("Driver must be active to accept rides");
      error.code = "DRIVER_NOT_ACTIVE";
      throw error;
    }
    if (driver.vehicle_type !== expectedVehicleType) {
      throw new Error("Vehicle type does not match this ride");
    }

    const wallet = driver.data.wallet || {};
    const balance = Number(wallet.balance ?? 0);
    const debtLimit = Number(wallet.debtLimit ?? -1000);
    if (balance < debtLimit) {
      const error = new Error(
        "Wallet balance is below the minimum limit. Please contact support."
      );
      error.code = "DRIVER_WALLET_LIMIT";
      throw error;
    }

    const rideResult = await client.query(
      `UPDATE rides
       SET status = 'accepted', driver_id = $2, updated_at = now()
       WHERE id = $1 AND status = 'pending' AND driver_id IS NULL
       RETURNING id`,
      [recordId(rideId), recordId(driverId)]
    );
    if (!rideResult.rowCount) {
      throw new Error("This ride is no longer available");
    }

    await client.query(
      `UPDATE drivers
       SET data = jsonb_set(
         data,
         '{rides}',
         (
           SELECT COALESCE(jsonb_agg(ride_id), '[]'::jsonb)
           FROM (
             SELECT DISTINCT ride_id
             FROM (
               SELECT jsonb_array_elements_text(COALESCE(data->'rides', '[]'::jsonb)) AS ride_id
               UNION ALL SELECT $2::text AS ride_id
             ) AS existing_and_new_rides
           ) AS distinct_rides
         ),
         true
       ),
       updated_at = now()
       WHERE id = $1`,
      [recordId(driverId), recordId(rideId)]
    );

    await client.query("COMMIT");
    accepted = true;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
  return accepted ? findRideWithParticipants(rideId) : null;
}

async function startRideAtomically(rideId, driverId, otp) {
  const result = await getPostgresPool().query(
    `UPDATE rides
     SET status = 'ongoing', updated_at = now()
     WHERE id = $1 AND driver_id = $2 AND status = 'accepted'
       AND data->>'otp' = $3
     RETURNING id`,
    [recordId(rideId), recordId(driverId), otp]
  );
  return result.rowCount ? findRideWithParticipants(rideId) : null;
}

async function finishRideAtomically(rideId, driverId) {
  const pool = getPostgresPool();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const rideResult = await client.query(
      `SELECT id, user_id, driver_id, status, data
       FROM rides WHERE id = $1 AND driver_id = $2 FOR UPDATE`,
      [recordId(rideId), recordId(driverId)]
    );
    const ride = rideResult.rows[0];
    if (!ride) throw new Error("Ride not found");
    const method = ride.data.paymentMethod || "cash";
    if (method !== "cash" && method !== "pay_later") {
      const error = new Error("Card payments are not available");
      error.code = "CARD_PAYMENT_UNAVAILABLE";
      throw error;
    }
    if (!["ongoing", "completed"].includes(ride.status)) {
      throw new Error("Ride not ongoing");
    }

    const driverResult = await client.query(
      "SELECT data FROM drivers WHERE id = $1 FOR UPDATE",
      [recordId(driverId)]
    );
    const driverData = driverResult.rows[0]?.data;
    if (!driverData) throw new Error("Driver not found");

    const commission = 0; // Fixed Daily Pass model: 0% per-trip commission (driver keeps 100%)
    const fareAmount = Math.max(0, Math.round(Number(ride.data.fare || 0)));

    if (ride.status === "ongoing") {
      const nextPaymentStatus = method === "pay_later" ? "platform_settled" : "reported_cash";
      await client.query(
        `UPDATE rides
         SET status = 'completed', updated_at = now(),
             data = data || $2::jsonb
         WHERE id = $1 AND status = 'ongoing'`,
        [
          ride.id,
          JSON.stringify({
            commission,
            paymentStatus: nextPaymentStatus,
            completedAt: new Date().toISOString(),
          }),
        ]
      );

      // Ride-Now-Pay-Later: Platform pays driver 100% IMMEDIATELY into wallet and debits rider's Pay-Later balance
      if (method === "pay_later" && fareAmount > 0) {
        const wallet = driverData.wallet || { balance: 0, debtLimit: -1000, transactions: [] };
        const nextWallet = {
          ...wallet,
          balance: Number(wallet.balance || 0) + fareAmount,
          transactions: [
            ...(Array.isArray(wallet.transactions) ? wallet.transactions : []),
            {
              type: "credit",
              amount: fareAmount,
              description: `Instant TagRide payout (Pay-Later trip to ${ride.data.destination || "drop-off"})`,
              rideId: ride.id,
              timestamp: new Date().toISOString(),
            },
          ].slice(-100),
        };
        await client.query(
          `UPDATE drivers
           SET data = jsonb_set(data, '{wallet}', $2::jsonb, true), updated_at = now()
           WHERE id = $1`,
          [recordId(driverId), JSON.stringify(nextWallet)]
        );

        await client.query(
          `UPDATE rider_pay_later_profiles
           SET used_balance_ngn = used_balance_ngn + $2, updated_at = now()
           WHERE user_id = $1`,
          [ride.user_id, fareAmount]
        );
        await client.query(
          `INSERT INTO rider_pay_later_ledger (id, user_id, ride_id, entry_type, amount_ngn, description, payment_method, reference)
           VALUES ($1,$2,$3,'ride_charge',$4,$5,'pay_later',$6)`,
          [
            createId(),
            ride.user_id,
            ride.id,
            fareAmount,
            `Ride-Now-Pay-Later trip: ${ride.data.pickup || ""} → ${ride.data.destination || ""}`.slice(0, 220),
            `RIDE-${ride.id}`,
          ]
        );
      }
    }
    await client.query(
      `UPDATE rides
       SET data = jsonb_set(data, '{paymentStatus}', '"reported_cash"'::jsonb, true),
           updated_at = now()
       WHERE id = $1 AND status = 'completed' AND data->>'paymentMethod' = 'cash'`,
      [ride.id]
    );
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
  return findRideWithParticipants(rideId);
}

async function cancelRideByUser(rideId, userId) {
  const result = await getPostgresPool().query(
    `UPDATE rides
     SET status = 'cancelled', updated_at = now()
     WHERE id = $1 AND user_id = $2 AND status IN ('pending', 'accepted')
     RETURNING id, user_id, driver_id, status, dispatch_expires_at, data,
               created_at, updated_at`,
    [recordId(rideId), recordId(userId)]
  );
  return mapRide(result.rows[0]);
}

async function appendRideMessage(rideId, message) {
  await getPostgresPool().query(
    `UPDATE rides
     SET data = jsonb_set(
       data,
       '{messages}',
       COALESCE(data->'messages', '[]'::jsonb) || $2::jsonb,
       true
     ),
     updated_at = now()
     WHERE id = $1`,
    [recordId(rideId), JSON.stringify([message])]
  );
}

async function submitRideRating({
  rideId,
  userId,
  userType,
  rating,
  review,
}) {
  const client = await getPostgresPool().connect();
  try {
    await client.query("BEGIN");
    const rideResult = await client.query(
      `SELECT id, user_id, driver_id, status, data
       FROM rides WHERE id = $1 FOR UPDATE`,
      [recordId(rideId)]
    );
    const ride = rideResult.rows[0];
    if (!ride) {
      await client.query("ROLLBACK");
      return { error: "RIDE_NOT_FOUND" };
    }
    if (ride.status !== "completed") {
      await client.query("ROLLBACK");
      return { error: "RIDE_NOT_COMPLETED" };
    }

    const isRider = userType === "user" && ride.user_id === recordId(userId);
    const isDriver = userType === "driver" && ride.driver_id === recordId(userId);
    if (!isRider && !isDriver) {
      await client.query("ROLLBACK");
      return { error: "FORBIDDEN" };
    }

    const ratingField = isRider ? "riderRating" : "driverRating";
    if (ride.data[ratingField]?.rating) {
      await client.query("ROLLBACK");
      return { error: "ALREADY_RATED" };
    }

    const accountTable = isRider ? "drivers" : "users";
    const accountId = isRider ? ride.driver_id : ride.user_id;
    if (accountId) {
      const accountResult = await client.query(
        `SELECT data FROM ${accountTable} WHERE id = $1 FOR UPDATE`,
        [accountId]
      );
      const accountData = accountResult.rows[0]?.data;
      if (accountData) {
        const count = Number(accountData.ratingCount) || 0;
        const average = Number(accountData.rating) || 5;
        const nextCount = count + 1;
        const nextAverage = Number(
          ((average * count + rating) / nextCount).toFixed(2)
        );
        await client.query(
          `UPDATE ${accountTable}
           SET data = jsonb_set(
             jsonb_set(data, '{rating}', to_jsonb($2::numeric), true),
             '{ratingCount}', to_jsonb($3::integer), true
           ),
           updated_at = now()
           WHERE id = $1`,
          [accountId, nextAverage, nextCount]
        );
      }
    }

    await client.query(
      `UPDATE rides
       SET data = jsonb_set(data, $2::text[], $3::jsonb, true),
           updated_at = now()
       WHERE id = $1`,
      [
        ride.id,
        [ratingField],
        JSON.stringify({ rating, review, createdAt: new Date().toISOString() }),
      ]
    );
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
  return { ride: await findRideWithParticipants(rideId) };
}

async function claimDispatchWindow(id, { force, windowMs }) {
  const result = await getPostgresPool().query(
    `UPDATE rides
     SET dispatch_expires_at = now() + ($3::double precision * interval '1 millisecond'),
         updated_at = now()
     WHERE id = $1
       AND status = 'pending'
       AND ($2::boolean OR dispatch_expires_at IS NULL OR dispatch_expires_at <= now())
     RETURNING id, user_id, driver_id, status, dispatch_expires_at, data,
               created_at, updated_at`,
    [recordId(id), force, windowMs]
  );
  return mapRide(result.rows[0]);
}

async function findDueDispatchRides(limit) {
  const result = await getPostgresPool().query(
    `SELECT id, user_id, driver_id, status, dispatch_expires_at, data,
            created_at, updated_at
     FROM rides
     WHERE status = 'pending' AND dispatch_expires_at <= now()
     ORDER BY dispatch_expires_at
     LIMIT $1`,
    [limit]
  );
  return result.rows.map(mapRide);
}

async function findExpiredRides(status, cutoff, timestampColumn, limit) {
  if (!["created_at", "updated_at"].includes(timestampColumn)) {
    throw new Error("Unsupported ride timestamp column");
  }
  const result = await getPostgresPool().query(
    `SELECT id, user_id, driver_id, status, dispatch_expires_at, data,
            created_at, updated_at
     FROM rides
     WHERE status = $1 AND ${timestampColumn} <= $2
     ORDER BY ${timestampColumn}
     LIMIT $3`,
    [status, cutoff, limit]
  );
  return result.rows.map(mapRide);
}

async function cancelRideIfStatus(id, expectedStatus) {
  const result = await getPostgresPool().query(
    `UPDATE rides
     SET status = 'cancelled', updated_at = now()
     WHERE id = $1 AND status = $2
     RETURNING id, user_id, driver_id, status, dispatch_expires_at, data,
               created_at, updated_at`,
    [recordId(id), expectedStatus]
  );
  return mapRide(result.rows[0]);
}

async function driverRideStats(driverId) {
  const result = await getPostgresPool().query(
    `SELECT
       count(*) FILTER (WHERE status = 'completed')::int AS completed,
       count(*) FILTER (WHERE status = 'cancelled')::int AS cancelled,
       COALESCE(
         sum((data->>'fare')::numeric) FILTER (WHERE status = 'completed'),
         0
       )::int AS gross_earnings
     FROM rides
     WHERE driver_id = $1`,
    [recordId(driverId)]
  );
  const row = result.rows[0] || {};
  return {
    completed: row.completed || 0,
    cancelled: row.cancelled || 0,
    grossEarnings: row.gross_earnings || 0,
  };
}

/**
 * Demand heatmap: recent ride requests whose pickup was recorded as
 * "lat, lng" coordinates, aggregated into ~1km grid cells.
 */
async function demandHeatmap({ sinceMinutes = 120, cellDegrees = 0.01, limit = 200 } = {}) {
  const result = await getPostgresPool().query(
    `WITH coord_rides AS (
       SELECT
         (regexp_match(data->>'pickup', '^\\s*(-?\\d+(?:\\.\\d+)?)\\s*,\\s*(-?\\d+(?:\\.\\d+)?)\\s*$'))[1]::float AS lat,
         (regexp_match(data->>'pickup', '^\\s*(-?\\d+(?:\\.\\d+)?)\\s*,\\s*(-?\\d+(?:\\.\\d+)?)\\s*$'))[2]::float AS lng
       FROM rides
       WHERE created_at >= now() - ($1 || ' minutes')::interval
         AND data->>'pickup' ~ '^\\s*-?\\d+(?:\\.\\d+)?\\s*,\\s*-?\\d+(?:\\.\\d+)?\\s*$'
     )
     SELECT
       round((avg(lat))::numeric, 4)::float AS lat,
       round((avg(lng))::numeric, 4)::float AS lng,
       count(*)::int AS requests
     FROM coord_rides
     GROUP BY floor(lat / $2), floor(lng / $2)
     ORDER BY requests DESC
     LIMIT $3`,
    [String(sinceMinutes), cellDegrees, limit]
  );
  return result.rows;
}

async function updateRideData(rideId, patch = {}) {
  const result = await getPostgresPool().query(
    `UPDATE rides
     SET data = data || $2::jsonb, updated_at = now()
     WHERE id = $1
     RETURNING id, user_id, driver_id, status, dispatch_expires_at, data,
               created_at, updated_at`,
    [recordId(rideId), JSON.stringify(patch)]
  );
  return mapRide(result.rows[0]);
}

async function approveLongPickupFee(rideId, userId, extraFeeNgn = 1000) {
  const result = await getPostgresPool().query(
    `UPDATE rides
     SET data = data || jsonb_build_object(
           'fare', COALESCE(NULLIF(data->>'fare', '')::numeric, 0) + $3::numeric,
           'longPickupFeeApproved', true,
           'longPickupFeeNgn', $3::numeric,
           'longPickupFeeStatus', 'approved',
           'longPickupApprovedAt', to_jsonb(now())
         ),
         dispatch_expires_at = NULL,
         updated_at = now()
     WHERE id = $1
       AND user_id = $2
       AND status = 'pending'
       AND COALESCE((data->>'longPickupFeeApproved')::boolean, false) = false
     RETURNING id, user_id, driver_id, status, dispatch_expires_at, data,
               created_at, updated_at`,
    [recordId(rideId), recordId(userId), Number(extraFeeNgn)]
  );
  return mapRide(result.rows[0]);
}

async function findPendingRidesForVehicle(vehicleType, limit = 30, driverId = null) {
  const params = [vehicleType, limit];
  let offerClause = "";
  if (driverId) {
    params.push(recordId(driverId));
    offerClause = `AND r.data->>'offeredDriverId' = $3`;
  }
  const result = await getPostgresPool().query(
    `SELECT r.id, r.user_id, r.driver_id, r.status, r.dispatch_expires_at, r.data,
            r.created_at, r.updated_at,
            u.data AS user_data, u.created_at AS user_created_at, u.updated_at AS user_updated_at
     FROM rides r
     LEFT JOIN users u ON u.id = r.user_id
     WHERE r.status = 'pending'
       AND r.driver_id IS NULL
       AND r.data->>'vehicle' = $1
       AND COALESCE(r.data->>'longPickupFeeStatus', '') <> 'pending_rider_approval'
       AND r.created_at >= now() - interval '45 minutes'
       ${offerClause}
     ORDER BY r.created_at DESC
     LIMIT $2`,
    params
  );

  return result.rows.map((row) => {
    const ride = mapRide(row);
    if (row.user_data) {
      const userObj = { ...row.user_data };
      delete userObj.password;
      ride.user = {
        _id: row.user_id,
        fullname: userObj.fullname,
        phone: userObj.phone,
        rating: userObj.rating ?? 5,
      };
    }
    // Redact price & destination on pre-acceptance offers so drivers pick based on server assignment & pickup
    delete ride.otp;
    delete ride.fare;
    delete ride.destination;
    delete ride.distance;
    delete ride.duration;
    delete ride.polyline;
    ride.pickupDistanceKm =
      ride.offeredDriverDistanceKm != null ? Number(ride.offeredDriverDistanceKm) : null;
    return ride;
  });
}

async function markDriverArrived(rideId, driverId) {
  const result = await getPostgresPool().query(
    `UPDATE rides
     SET data = data || $3::jsonb, updated_at = now()
     WHERE id = $1 AND driver_id = $2 AND status = 'accepted'
     RETURNING id`,
    [recordId(rideId), recordId(driverId), JSON.stringify({ arrivedAt: new Date().toISOString() })]
  );
  return result.rowCount ? findRideWithParticipants(rideId) : null;
}

async function cancelRideByDriver(rideId, driverId, reason = "driver_cancelled") {
  const result = await getPostgresPool().query(
    `UPDATE rides
     SET status = 'cancelled',
         data = data || $3::jsonb,
         updated_at = now()
     WHERE id = $1 AND driver_id = $2 AND status = 'accepted'
     RETURNING id`,
    [
      recordId(rideId),
      recordId(driverId),
      JSON.stringify({
        cancelledBy: "driver",
        cancellationReason: String(reason || "driver_cancelled").slice(0, 200),
        cancelledAt: new Date().toISOString(),
      }),
    ]
  );
  return result.rowCount ? findRideWithParticipants(rideId) : null;
}

async function findActiveRideForDriver(driverId) {
  const result = await getPostgresPool().query(
    `SELECT id, user_id, driver_id, status
     FROM rides
     WHERE driver_id = $1 AND status IN ('accepted', 'ongoing')
     ORDER BY updated_at DESC
     LIMIT 1`,
    [recordId(driverId)]
  );
  return result.rows[0] || null;
}

function hydrateJoinedRideRow(row, { includeOtpForRider = false } = {}) {
  const ride = mapRide(row);
  if (row.user_data) {
    const u = { ...row.user_data };
    delete u.password;
    ride.user = {
      _id: row.user_id,
      fullname: u.fullname,
      phone: u.phone,
      rating: u.rating ?? 5,
    };
  }
  if (row.driver_data) {
    const d = { ...row.driver_data };
    delete d.password;
    ride.driver = {
      _id: row.driver_id,
      fullname: d.fullname,
      phone: d.phone,
      rating: d.rating ?? 5,
      vehicle: d.vehicle || null,
    };
  }
  delete ride.paymentID;
  delete ride.orderId;
  delete ride.signature;
  delete ride.messages;
  const allowOtp =
    includeOtpForRider && (ride.status === "pending" || ride.status === "accepted");
  if (!allowOtp) {
    delete ride.otp;
  }
  if (!["pending", "accepted", "ongoing"].includes(ride.status)) {
    delete ride.polyline;
  }
  return ride;
}

async function findRidesForUser(userId, limit = 30) {
  const result = await getPostgresPool().query(
    `SELECT r.id, r.user_id, r.driver_id, r.status, r.dispatch_expires_at,
            r.data, r.created_at, r.updated_at,
            u.data AS user_data,
            d.data AS driver_data
     FROM rides r
     LEFT JOIN users u ON u.id = r.user_id
     LEFT JOIN drivers d ON d.id = r.driver_id
     WHERE r.user_id = $1
     ORDER BY r.created_at DESC
     LIMIT $2`,
    [recordId(userId), limit]
  );
  return result.rows.map((row) =>
    hydrateJoinedRideRow(row, { includeOtpForRider: true })
  );
}

async function findRidesForDriver(driverId, limit = 30) {
  const result = await getPostgresPool().query(
    `SELECT r.id, r.user_id, r.driver_id, r.status, r.dispatch_expires_at,
            r.data, r.created_at, r.updated_at,
            u.data AS user_data,
            d.data AS driver_data
     FROM rides r
     LEFT JOIN users u ON u.id = r.user_id
     LEFT JOIN drivers d ON d.id = r.driver_id
     WHERE r.driver_id = $1
     ORDER BY r.created_at DESC
     LIMIT $2`,
    [recordId(driverId), limit]
  );
  return result.rows.map((row) =>
    hydrateJoinedRideRow(row, { includeOtpForRider: false })
  );
}

module.exports = {
  findRideById,
  findRideWithParticipants,
  findActiveRideForDriver,
  findRidesForUser,
  findRidesForDriver,
  createRideRecord,
  acceptRideAtomically,
  startRideAtomically,
  finishRideAtomically,
  cancelRideByUser,
  cancelRideByDriver,
  markDriverArrived,
  updateRideData,
  approveLongPickupFee,
  findPendingRidesForVehicle,
  appendRideMessage,
  submitRideRating,
  claimDispatchWindow,
  findDueDispatchRides,
  findExpiredRides,
  cancelRideIfStatus,
  driverRideStats,
  demandHeatmap,
};

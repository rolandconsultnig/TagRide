const { findEligibleDrivers, incrementDriverStat } = require("../repositories/accounts.repository");
const {
  claimDispatchWindow: claimRideDispatchWindow,
  findDueDispatchRides,
  findRideById,
  findRideWithParticipants,
  updateRideData,
} = require("../repositories/rides.repository");
const mapService = require("./map.service");
const driverTracking = require("./driverTracking.service");
const { getRedisClient } = require("../config/redis");
const pushService = require("./push.service");

const MIN_ACCEPT_WINDOW_MS = 15 * 1000;
const MAX_ACCEPT_WINDOW_MS = 30 * 1000;
const DISPATCH_STATE_TTL_SECONDS = 15 * 60;
const LONG_PICKUP_THRESHOLD_KM = Number(process.env.LONG_PICKUP_THRESHOLD_KM) || 4.0;
const LONG_PICKUP_EXTRA_FEE_NGN = Number(process.env.LONG_PICKUP_EXTRA_FEE_NGN) || 1000;

function resolveAcceptWindow(value) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return 20 * 1000;
  return Math.min(
    MAX_ACCEPT_WINDOW_MS,
    Math.max(MIN_ACCEPT_WINDOW_MS, Math.round(parsed))
  );
}

const ACCEPT_WINDOW_MS = resolveAcceptWindow(
  process.env.DISPATCH_ACCEPT_WINDOW_MS
);
const SWEEP_INTERVAL_MS =
  Number(process.env.DISPATCH_SWEEP_INTERVAL_MS) || 8 * 1000;
const RADIUS_KM = Number(process.env.DISPATCH_RADIUS_KM) || 30;
const MAX_CANDIDATES_PER_BATCH =
  Number(process.env.DISPATCH_MAX_CANDIDATES) || 30;
const MAX_RIDES_PER_SWEEP = 100;

const memoryState = new Map();
let sweepTimer = null;
let isSweeping = false;

function haversineKm(lat1, lng1, lat2, lng2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function notifiedKey(rideId) {
  return `dispatch:notified:${rideId}`;
}

function declinedKey(rideId) {
  return `dispatch:declined:${rideId}`;
}

function readMemorySet(key) {
  const entry = memoryState.get(key);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    memoryState.delete(key);
    return null;
  }
  return entry.values;
}

async function addToSet(key, values) {
  const members = values.map(String);
  if (!members.length) return;

  const client = getRedisClient();
  if (client) {
    try {
      await client.sAdd(key, members);
      await client.expire(key, DISPATCH_STATE_TTL_SECONDS);
      return;
    } catch (error) {
      console.warn(`Redis dispatch state write failed: ${error.message}`);
    }
  }

  const existing = readMemorySet(key) || new Set();
  members.forEach((member) => existing.add(member));
  memoryState.set(key, {
    values: existing,
    expiresAt: Date.now() + DISPATCH_STATE_TTL_SECONDS * 1000,
  });
}

async function getSetMembers(key) {
  const client = getRedisClient();
  if (client) {
    try {
      const members = await client.sMembers(key);
      return members.map(String);
    } catch (error) {
      console.warn(`Redis dispatch state read failed: ${error.message}`);
    }
  }
  return Array.from(readMemorySet(key) || []);
}

async function deleteKeys(keys) {
  const client = getRedisClient();
  if (client) {
    try {
      await client.del(keys);
    } catch (error) {
      console.warn(`Redis dispatch state delete failed: ${error.message}`);
    }
  }
  keys.forEach((key) => memoryState.delete(key));
}

async function getNotifiedDriverIds(rideId) {
  return getSetMembers(notifiedKey(rideId));
}

async function getDeclinedDriverIds(rideId) {
  return getSetMembers(declinedKey(rideId));
}

function sendToUser(userId, event, data) {
  const { sendMessageToUserId } = require("../socket");
  sendMessageToUserId(userId, { event, data });
}

function sendToDriver(driverId, event, data) {
  sendToUser(driverId, event, data);
}

/**
 * Builds the blind offer payload delivered to the assigned closest driver:
 * intentionally omits fare/price and destination so drivers cannot cherry-pick by price or drop-off.
 */
function buildBlindDriverOfferPayload(ride, { distanceKm, expiresAt }) {
  const safeUser = ride.user && typeof ride.user === "object"
    ? {
        _id: String(ride.user._id || ""),
        fullname: ride.user.fullname || { firstname: "Rider", lastname: "" },
        rating: ride.user.rating ?? 5,
      }
    : undefined;

  return {
    _id: String(ride._id),
    pickup: ride.pickup,
    pickupCoords: ride.pickupCoords || null,
    vehicle: ride.vehicle,
    status: ride.status,
    paymentMethod: ride.paymentMethod || "cash",
    pickupDistanceKm: Number.isFinite(distanceKm) ? Number(distanceKm.toFixed(1)) : null,
    longPickupFeeApproved: Boolean(ride.longPickupFeeApproved),
    longPickupFeeNgn: ride.longPickupFeeApproved
      ? Number(ride.longPickupFeeNgn || LONG_PICKUP_EXTRA_FEE_NGN)
      : 0,
    ...(safeUser ? { user: safeUser } : {}),
    createdAt: ride.createdAt,
    dispatch: {
      expiresAt: expiresAt instanceof Date ? expiresAt.toISOString() : String(expiresAt || ""),
      acceptWindowMs: ACCEPT_WINDOW_MS,
    },
  };
}

async function claimDispatchWindow(rideId, { force = false } = {}) {
  return claimRideDispatchWindow(rideId, { force, windowMs: ACCEPT_WINDOW_MS });
}

async function findClosestCandidate(ride, excludeIds) {
  let coordinates;
  try {
    if (
      ride.pickupCoords &&
      Number.isFinite(Number(ride.pickupCoords.lat)) &&
      Number.isFinite(Number(ride.pickupCoords.lng)) &&
      (Number(ride.pickupCoords.lat) !== 0 || Number(ride.pickupCoords.lng) !== 0)
    ) {
      coordinates = {
        ltd: Number(ride.pickupCoords.lat),
        lng: Number(ride.pickupCoords.lng),
      };
    } else {
      coordinates = await mapService.getAddressCoordinate(ride.pickup);
    }
  } catch (error) {
    console.warn(
      `Dispatch skipped for ride ${ride._id}: pickup geocoding failed (${error.message})`
    );
    return { candidate: null, distanceKm: null, source: "unavailable" };
  }

  const exclude = Array.from(new Set(excludeIds.map(String)));

  let nearbyIds = await driverTracking.findNearbyDriverIds({
    ltd: coordinates.ltd,
    lng: coordinates.lng,
    radiusKm: RADIUS_KM,
    vehicleType: ride.vehicle,
    limit: MAX_CANDIDATES_PER_BATCH,
  });

  let source = "redis";
  if (nearbyIds === null || nearbyIds.length === 0) {
    source = "postgres";
    try {
      const drivers = await mapService.getDriversInTheRadius(
        coordinates.ltd,
        coordinates.lng,
        RADIUS_KM,
        ride.vehicle
      );
      nearbyIds = drivers.map((driver) => String(driver._id));
    } catch (error) {
      console.warn(
        `Dispatch skipped for ride ${ride._id}: geospatial lookup failed (${error.message})`
      );
      return { candidate: null, distanceKm: null, source: "unavailable" };
    }
  }

  if (!nearbyIds.length) return { candidate: null, distanceKm: null, source };

  // PostgreSQL remains authoritative for eligibility and exact coordinates.
  const eligible = await findEligibleDrivers({
    driverIds: nearbyIds,
    excludeIds: exclude,
    vehicleType: ride.vehicle,
    limit: MAX_CANDIDATES_PER_BATCH,
  });

  if (!eligible.length) return { candidate: null, distanceKm: null, source };

  // Sort strictly by ascending live distance to pickup so server ALWAYS assigns to the closest driver.
  const ranked = eligible
    .map((driver) => {
      const coords = driver.location?.coordinates;
      const dLng = Array.isArray(coords) ? Number(coords[0]) : NaN;
      const dLat = Array.isArray(coords) ? Number(coords[1]) : NaN;
      const distanceKm =
        Number.isFinite(dLat) && Number.isFinite(dLng) && (dLat !== 0 || dLng !== 0)
          ? haversineKm(dLat, dLng, coordinates.ltd, coordinates.lng)
          : 0;
      return { driver, distanceKm };
    })
    .sort((a, b) => a.distanceKm - b.distanceKm);

  const closest = ranked[0];
  return {
    candidate: closest.driver,
    distanceKm: closest.distanceKm,
    source,
  };
}

async function dispatchRide(rideId, { force = false, excludeIds = [] } = {}) {
  const currentRide = await findRideById(rideId);
  if (!currentRide || currentRide.status !== "pending") {
    return { dispatched: 0, reason: "not-pending" };
  }

  // Wait for rider to accept or decline the ₦1,000 long-pickup surcharge before notifying any driver.
  if (
    currentRide.longPickupFeeStatus === "pending_rider_approval" &&
    !currentRide.longPickupFeeApproved
  ) {
    return { dispatched: 0, reason: "awaiting-rider-long-pickup-approval" };
  }

  const claimed = await claimDispatchWindow(rideId, { force });
  if (!claimed) return { dispatched: 0, reason: "not-claimable" };

  const [notified, declined] = await Promise.all([
    getNotifiedDriverIds(rideId),
    getDeclinedDriverIds(rideId),
  ]);
  const exclude = [...notified, ...declined, ...excludeIds];

  // If a previously offered driver timed out without accepting, clear their offer card
  if (currentRide.offeredDriverId && !excludeIds.includes(String(currentRide.offeredDriverId))) {
    sendToDriver(currentRide.offeredDriverId, "ride-taken", {
      _id: String(rideId),
      status: "reassigned",
    });
  }

  const { candidate, distanceKm, source } = await findClosestCandidate(claimed, exclude);
  if (!candidate) {
    await updateRideData(rideId, { offeredDriverId: null, offeredDriverDistanceKm: null }).catch(() => {});
    return { dispatched: 0, source };
  }

  // Far-pickup rule (>= 4 km): notify the RIDER first that +₦1,000 will be added.
  // Only notify the driver AFTER the rider accepts.
  if (
    Number.isFinite(distanceKm) &&
    distanceKm >= LONG_PICKUP_THRESHOLD_KM &&
    currentRide.longPickupFeeApproved !== true
  ) {
    const roundedKm = Number(distanceKm.toFixed(1));
    const currentFare = Number(currentRide.fare || 0);
    const newFare = currentFare + LONG_PICKUP_EXTRA_FEE_NGN;

    await updateRideData(rideId, {
      longPickupFeeStatus: "pending_rider_approval",
      longPickupFeeNgn: LONG_PICKUP_EXTRA_FEE_NGN,
      longPickupDistanceKm: roundedKm,
      pendingFarDriverId: String(candidate._id),
      offeredDriverId: null,
      offeredDriverDistanceKm: null,
    });

    sendToUser(currentRide.user, "long-pickup-fee-prompt", {
      rideId: String(rideId),
      distanceKm: roundedKm,
      extraFeeNgn: LONG_PICKUP_EXTRA_FEE_NGN,
      currentFare,
      newFare,
      message: `The closest available driver is ${roundedKm} km away from your pickup. An extra ₦${LONG_PICKUP_EXTRA_FEE_NGN.toLocaleString()} will be added (New fare: ₦${newFare.toLocaleString()}). Do you accept?`,
    });

    console.log(
      `Ride ${rideId}: closest driver ${candidate._id} is ${roundedKm} km away (>= ${LONG_PICKUP_THRESHOLD_KM} km); awaiting rider +₦${LONG_PICKUP_EXTRA_FEE_NGN} approval`
    );
    return {
      dispatched: 0,
      awaitingRiderLongPickupApproval: true,
      distanceKm: roundedKm,
      extraFeeNgn: LONG_PICKUP_EXTRA_FEE_NGN,
      source,
    };
  }

  const assignedDriverId = String(candidate._id);
  const roundedKm = Number.isFinite(distanceKm) ? Number(distanceKm.toFixed(1)) : 0;

  await addToSet(notifiedKey(rideId), [assignedDriverId]);
  await updateRideData(rideId, {
    offeredDriverId: assignedDriverId,
    offeredDriverDistanceKm: roundedKm,
    offeredAt: new Date().toISOString(),
  });

  const populated = (await findRideWithParticipants(rideId)) || currentRide;
  const payload = buildBlindDriverOfferPayload(populated, {
    distanceKm: roundedKm,
    expiresAt: claimed.dispatchExpiresAt,
  });

  sendToDriver(assignedDriverId, "new-ride", payload);
  incrementDriverStat(assignedDriverId, "offersReceived").catch(() => {});

  const candidateTokens = Array.isArray(candidate.fcmTokens) ? candidate.fcmTokens : [];
  if (candidateTokens.length) {
    pushService
      .sendPushNotification({
        tokens: candidateTokens,
        title: populated.longPickupFeeApproved
          ? "New Trip (+₦1,000 Long Pickup Approved)"
          : "New Trip Assigned to You",
        body: `Pickup: ${populated.pickup} (${roundedKm} km away)`,
        data: {
          type: "ride_offer",
          rideId: String(rideId),
          pickup: String(populated.pickup),
        },
      })
      .catch((error) => console.warn(`FCM dispatch failed: ${error.message}`));
  }

  console.log(
    `Assigned ride ${rideId} to closest driver ${assignedDriverId} (${roundedKm} km away) via ${source}`
  );
  return { dispatched: 1, assignedDriverId, distanceKm: roundedKm, source };
}

async function recordDecline(rideId, driverId) {
  if (!rideId || !driverId) return { declined: false };
  await addToSet(declinedKey(rideId), [driverId]);
  await updateRideData(rideId, { offeredDriverId: null, offeredDriverDistanceKm: null }).catch(() => {});
  const result = await dispatchRide(rideId, {
    force: true,
    excludeIds: [String(driverId)],
  });
  return { declined: true, ...result };
}

async function markRideAccepted(rideId, acceptedDriverId) {
  const notified = await getNotifiedDriverIds(rideId);
  await clearDispatchState(rideId);

  notified
    .filter((driverId) => driverId !== String(acceptedDriverId))
    .forEach((driverId) =>
      sendToDriver(driverId, "ride-taken", {
        _id: rideId,
        status: "accepted",
      })
    );
}

async function clearDispatchState(rideId) {
  if (!rideId) return;
  await deleteKeys([notifiedKey(rideId), declinedKey(rideId)]);
}

async function pruneMemoryState() {
  const now = Date.now();
  for (const [key, entry] of memoryState) {
    if (entry.expiresAt <= now) memoryState.delete(key);
  }
}

async function sweepDispatch() {
  if (isSweeping) return;
  isSweeping = true;

  try {
    const dueRides = await findDueDispatchRides(MAX_RIDES_PER_SWEEP);

    for (const ride of dueRides) {
      try {
        const result = await dispatchRide(ride._id);
        if (result.dispatched === 0 && !result.awaitingRiderLongPickupApproval) {
          console.log(
            `Ride ${ride._id} still pending with no new closest driver (${result.source || result.reason})`
          );
        }
      } catch (error) {
        console.error(
          `Re-dispatch failed for ride ${ride._id}: ${error.message}`
        );
      }
    }

    await pruneMemoryState();
  } catch (error) {
    console.error("Dispatch sweep failed:", error.message);
  } finally {
    isSweeping = false;
  }
}

function startDispatchSweeper() {
  if (sweepTimer) return sweepTimer;
  sweepTimer = setInterval(() => {
    sweepDispatch().catch(() => {});
  }, SWEEP_INTERVAL_MS);
  sweepTimer.unref();
  return sweepTimer;
}

function stopDispatchSweeper() {
  if (!sweepTimer) return;
  clearInterval(sweepTimer);
  sweepTimer = null;
}

module.exports = {
  dispatchRide,
  recordDecline,
  markRideAccepted,
  clearDispatchState,
  sweepDispatch,
  startDispatchSweeper,
  stopDispatchSweeper,
  resolveAcceptWindow,
  buildBlindDriverOfferPayload,
  haversineKm,
  getNotifiedDriverIds,
  getDeclinedDriverIds,
  ACCEPT_WINDOW_MS,
  MIN_ACCEPT_WINDOW_MS,
  MAX_ACCEPT_WINDOW_MS,
  LONG_PICKUP_THRESHOLD_KM,
  LONG_PICKUP_EXTRA_FEE_NGN,
};

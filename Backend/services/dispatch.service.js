const { findEligibleDrivers, incrementDriverStat } = require("../repositories/accounts.repository");
const {
  claimDispatchWindow: claimRideDispatchWindow,
  findDueDispatchRides,
  findRideById,
} = require("../repositories/rides.repository");
const mapService = require("./map.service");
const driverTracking = require("./driverTracking.service");
const { getRedisClient } = require("../config/redis");
const pushService = require("./push.service");

const MIN_ACCEPT_WINDOW_MS = 15 * 1000;
const MAX_ACCEPT_WINDOW_MS = 30 * 1000;
const DISPATCH_STATE_TTL_SECONDS = 15 * 60;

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
  Number(process.env.DISPATCH_SWEEP_INTERVAL_MS) || 10 * 1000;
const RADIUS_KM = Number(process.env.DISPATCH_RADIUS_KM) || 25;
const MAX_CANDIDATES_PER_BATCH =
  Number(process.env.DISPATCH_MAX_CANDIDATES) || 25;
const MAX_RIDES_PER_SWEEP = 100;

const memoryState = new Map();
let sweepTimer = null;
let isSweeping = false;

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

function sendToDriver(driverId, event, data) {
  // Required lazily: socket.js imports this module for the decline handler.
  const { sendMessageToUserId } = require("../socket");
  sendMessageToUserId(driverId, { event, data });
}

async function claimDispatchWindow(rideId, { force = false } = {}) {
  return claimRideDispatchWindow(rideId, { force, windowMs: ACCEPT_WINDOW_MS });
}

async function findCandidates(ride, excludeIds) {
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
    return { candidates: [], candidateTokens: [], source: "unavailable" };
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
      return { candidates: [], candidateTokens: [], source: "unavailable" };
    }
  }

  if (!nearbyIds.length) return { candidates: [], candidateTokens: [], source };

  // Redis supplies proximity; PostgreSQL remains authoritative for eligibility.
  const drivers = await findEligibleDrivers({
    driverIds: nearbyIds,
    excludeIds: exclude,
    vehicleType: ride.vehicle,
    limit: MAX_CANDIDATES_PER_BATCH,
  });

  return {
    candidates: drivers.map((driver) => String(driver._id)),
    candidateTokens: drivers.flatMap((driver) =>
      Array.isArray(driver.fcmTokens) ? driver.fcmTokens : []
    ),
    source,
  };
}

async function dispatchRide(rideId, { force = false, excludeIds = [] } = {}) {
  const claimed = await claimDispatchWindow(rideId, { force });
  if (!claimed) return { dispatched: 0, reason: "not-claimable" };

  const [notified, declined] = await Promise.all([
    getNotifiedDriverIds(rideId),
    getDeclinedDriverIds(rideId),
  ]);
  const exclude = [...notified, ...declined, ...excludeIds];

  const { candidates, candidateTokens = [], source } = await findCandidates(claimed, exclude);
  if (!candidates.length) {
    return { dispatched: 0, source };
  }

  await addToSet(notifiedKey(rideId), candidates);

  const ride = await findRideById(rideId);
  if (!ride) return { dispatched: 0, source };

  const payload = {
    _id: String(ride._id),
    pickup: ride.pickup,
    pickupCoords: ride.pickupCoords || null,
    destination: ride.destination,
    fare: ride.fare,
    vehicle: ride.vehicle,
    status: ride.status,
    distance: ride.distance,
    duration: ride.duration,
    dispatch: {
      expiresAt: claimed.dispatchExpiresAt.toISOString(),
      acceptWindowMs: ACCEPT_WINDOW_MS,
    },
  };

  candidates.forEach((driverId) => {
    sendToDriver(driverId, "new-ride", payload);
    // Performance counter; failures must not block dispatch.
    incrementDriverStat(driverId, "offersReceived").catch(() => {});
  });

  if (candidateTokens.length) {
    pushService.sendPushNotification({
      tokens: candidateTokens,
      title: "New ride request",
      body: `${ride.pickup} to ${ride.destination}`,
      data: {
        type: "ride_offer",
        rideId: String(ride._id),
        pickup: String(ride.pickup),
        destination: String(ride.destination),
      },
    }).catch((error) => console.warn(`FCM dispatch failed: ${error.message}`));
  }

  console.log(
    `Dispatched ride ${rideId} to ${candidates.length} driver(s) via ${source}`
  );
  return { dispatched: candidates.length, source };
}

async function recordDecline(rideId, driverId) {
  if (!rideId || !driverId) return { declined: false };
  await addToSet(declinedKey(rideId), [driverId]);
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
        if (result.dispatched === 0) {
          console.log(
            `Ride ${ride._id} still pending with no new candidates (${result.source})`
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
  getNotifiedDriverIds,
  getDeclinedDriverIds,
  ACCEPT_WINDOW_MS,
  MIN_ACCEPT_WINDOW_MS,
  MAX_ACCEPT_WINDOW_MS,
};

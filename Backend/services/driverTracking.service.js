const { getRedisClient } = require("../config/redis");

const DRIVER_GEO_KEY = "drivers:geo";
const DRIVER_SEEN_KEY = "drivers:seen";
const DRIVER_META_KEY = "drivers:meta";
const PRESENCE_TTL_SECONDS = Number(process.env.PRESENCE_TTL_SECONDS) || 300;

const DRIVER_LOCATION_TTL_MS =
  Number(process.env.DRIVER_LOCATION_TTL_MS) || 90 * 1000;
const PRUNE_INTERVAL_MS =
  Number(process.env.DRIVER_PRUNE_INTERVAL_MS) || 30 * 1000;
const PRUNE_BATCH = 500;

let pruneTimer = null;

function isFresh(seenAt, now = Date.now()) {
  return Number.isFinite(seenAt) && now - seenAt <= DRIVER_LOCATION_TTL_MS;
}

function presenceKey(userType, userId) {
  return `presence:${userType}:${userId}`;
}

async function upsertDriver({ driverId, ltd, lng, vehicleType }) {
  const client = getRedisClient();
  if (!client) return false;

  const member = String(driverId);
  try {
    await client
      .multi()
      .geoAdd(DRIVER_GEO_KEY, { member, longitude: lng, latitude: ltd })
      .zAdd(DRIVER_SEEN_KEY, { score: Date.now(), value: member })
      .hSet(
        DRIVER_META_KEY,
        member,
        JSON.stringify({ vehicleType: vehicleType || null, status: "active" })
      )
      .exec();
    return true;
  } catch (error) {
    console.warn(`Redis driver upsert failed: ${error.message}`);
    return false;
  }
}

async function removeDriver(driverId) {
  const client = getRedisClient();
  if (!client) return false;

  const member = String(driverId);
  try {
    await client
      .multi()
      .zRem(DRIVER_GEO_KEY, member)
      .zRem(DRIVER_SEEN_KEY, member)
      .hDel(DRIVER_META_KEY, member)
      .exec();
    return true;
  } catch (error) {
    console.warn(`Redis driver removal failed: ${error.message}`);
    return false;
  }
}

/**
 * Returns driver ids near a point, sorted by distance, with stale drivers
 * filtered out by the heartbeat sorted set. Returns null when Redis is
 * unavailable so callers can fall back to the MongoDB geospatial query.
 */
async function findNearbyDriverIds({
  ltd,
  lng,
  radiusKm,
  vehicleType,
  limit = 50,
}) {
  const client = getRedisClient();
  if (!client) return null;

  try {
    const members = await client.geoSearch(
      DRIVER_GEO_KEY,
      { longitude: lng, latitude: ltd },
      { radius: radiusKm, unit: "km" },
      { SORT: "ASC", COUNT: limit }
    );

    if (!members.length) return [];

    const now = Date.now();
    const pipeline = client.multi();
    for (const member of members) {
      pipeline.zScore(DRIVER_SEEN_KEY, member);
      pipeline.hGet(DRIVER_META_KEY, member);
    }
    const replies = await pipeline.execAsPipeline();

    const nearby = [];
    const stale = [];
    for (let i = 0; i < members.length; i += 1) {
      const member = String(members[i]);
      const seenAt = Number(replies[i * 2]);
      const metaRaw = replies[i * 2 + 1];

      if (!isFresh(seenAt, now)) {
        stale.push(member);
        continue;
      }

      let meta = null;
      try {
        meta = metaRaw ? JSON.parse(metaRaw) : null;
      } catch {
        meta = null;
      }
      if (meta && meta.status && meta.status !== "active") continue;
      if (vehicleType && meta && meta.vehicleType && meta.vehicleType !== vehicleType) {
        continue;
      }

      nearby.push(member);
    }

    if (stale.length) {
      Promise.allSettled(stale.map((member) => removeDriver(member))).catch(
        () => {}
      );
    }

    return nearby;
  } catch (error) {
    console.warn(`Redis geo search failed: ${error.message}`);
    return null;
  }
}

async function pruneStaleDrivers() {
  const client = getRedisClient();
  if (!client) return 0;

  try {
    const stale = await client.zRangeByScore(
      DRIVER_SEEN_KEY,
      0,
      Date.now() - DRIVER_LOCATION_TTL_MS,
      { LIMIT: { offset: 0, count: PRUNE_BATCH } }
    );
    if (!stale.length) return 0;

    const pipeline = client.multi();
    for (const member of stale) {
      pipeline.zRem(DRIVER_GEO_KEY, member);
      pipeline.zRem(DRIVER_SEEN_KEY, member);
      pipeline.hDel(DRIVER_META_KEY, member);
    }
    await pipeline.exec();
    return stale.length;
  } catch (error) {
    console.warn(`Redis driver prune failed: ${error.message}`);
    return 0;
  }
}

function startDriverTracking() {
  if (pruneTimer) return pruneTimer;
  pruneTimer = setInterval(() => {
    pruneStaleDrivers().catch(() => {});
  }, PRUNE_INTERVAL_MS);
  pruneTimer.unref();
  return pruneTimer;
}

function stopDriverTracking() {
  if (!pruneTimer) return;
  clearInterval(pruneTimer);
  pruneTimer = null;
}

async function addPresence(userType, userId, socketId) {
  const client = getRedisClient();
  if (!client) return null;

  const key = presenceKey(userType, userId);
  try {
    await client.sAdd(key, String(socketId));
    await client.expire(key, PRESENCE_TTL_SECONDS);
    return client.sCard(key);
  } catch (error) {
    console.warn(`Redis presence add failed: ${error.message}`);
    return null;
  }
}

async function refreshPresence(userType, userId) {
  const client = getRedisClient();
  if (!client) return false;
  try {
    await client.expire(presenceKey(userType, userId), PRESENCE_TTL_SECONDS);
    return true;
  } catch {
    return false;
  }
}

/**
 * Removes a socket from presence. Returns the remaining socket count, or
 * null when Redis is unavailable (callers should use local state instead).
 */
async function removePresence(userType, userId, socketId) {
  const client = getRedisClient();
  if (!client) return null;

  const key = presenceKey(userType, userId);
  try {
    await client.sRem(key, String(socketId));
    const remaining = await client.sCard(key);
    if (remaining <= 0) await client.del(key);
    return remaining;
  } catch (error) {
    console.warn(`Redis presence removal failed: ${error.message}`);
    return null;
  }
}

module.exports = {
  upsertDriver,
  removeDriver,
  findNearbyDriverIds,
  pruneStaleDrivers,
  startDriverTracking,
  stopDriverTracking,
  addPresence,
  refreshPresence,
  removePresence,
  isFresh,
  DRIVER_LOCATION_TTL_MS,
};

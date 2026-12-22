const { createClient } = require("redis");

const REDIS_URL = process.env.REDIS_URL || "";
const KEY_PREFIX = process.env.REDIS_KEY_PREFIX || "tagride:";
const CONNECT_TIMEOUT_MS = Number(process.env.REDIS_CONNECT_TIMEOUT_MS) || 5000;
const RETRY_INTERVAL_MS = Number(process.env.REDIS_RETRY_INTERVAL_MS) || 30000;

let commandClient = null;
let pubClient = null;
let subClient = null;
let connectPromise = null;
let retryTimer = null;
let lastError = null;
let hasConnectedOnce = false;

function isRedisEnabled() {
  return Boolean(REDIS_URL);
}

function isRedisReady() {
  return Boolean(commandClient && commandClient.isReady);
}

function getRedisClient() {
  return isRedisReady() ? commandClient : null;
}

function getRedisClients() {
  if (!isRedisReady() || !pubClient || !subClient) return null;
  return { command: commandClient, pub: pubClient, sub: subClient };
}

function buildClient(name) {
  const client = createClient({
    url: REDIS_URL,
    keyPrefix: KEY_PREFIX,
    name: `tagride-${name}`,
    disableOfflineQueue: true,
    socket: {
      connectTimeout: CONNECT_TIMEOUT_MS,
      // Startup probes give up quickly so the API can boot without Redis.
      // Once a healthy connection existed, keep retrying so Socket.IO's
      // adapter (which owns these clients) recovers after an outage.
      reconnectStrategy: (retries) => {
        if (!hasConnectedOnce) {
          return retries > 2 ? false : Math.min(500 * 2 ** retries, 3000);
        }
        return Math.min(500 * 2 ** Math.min(retries, 6), 30000);
      },
    },
  });

  client.on("error", (error) => {
    // Log each distinct failure once; Redis outages should not spam the console.
    if (lastError !== error.message) {
      lastError = error.message;
      console.warn(`Redis (${name}) error: ${error.message}`);
    }
  });

  client.on("ready", () => {
    lastError = null;
  });

  return client;
}

async function disposeClients() {
  const clients = [commandClient, pubClient, subClient].filter(Boolean);
  commandClient = null;
  pubClient = null;
  subClient = null;

  await Promise.allSettled(
    clients.map(async (client) => {
      if (!client.isOpen) return;
      try {
        await client.quit();
      } catch {
        client.destroy();
      }
    })
  );
}

function scheduleRetry() {
  if (retryTimer || !isRedisEnabled()) return;
  retryTimer = setInterval(async () => {
    if (isRedisReady()) return;
    try {
      await connectRedis();
    } catch {
      // connectRedis already logs and degrades gracefully.
    }
  }, RETRY_INTERVAL_MS);
  retryTimer.unref();
}

async function connectRedis() {
  if (!isRedisEnabled()) {
    console.log("Redis disabled (REDIS_URL not set); using in-memory fallbacks");
    return null;
  }
  if (isRedisReady()) return commandClient;
  if (connectPromise) return connectPromise;

  connectPromise = (async () => {
    commandClient = buildClient("commands");
    pubClient = buildClient("pub");
    subClient = buildClient("sub");

    try {
      await Promise.all([
        commandClient.connect(),
        pubClient.connect(),
        subClient.connect(),
      ]);
      hasConnectedOnce = true;
      console.log("Connected to Redis");
      lastError = null;
      return commandClient;
    } catch (error) {
      console.warn(
        `Redis unavailable (${error.message}); continuing with in-memory fallbacks`
      );
      await disposeClients();
      scheduleRetry();
      return null;
    } finally {
      connectPromise = null;
    }
  })();

  return connectPromise;
}

async function closeRedis() {
  if (retryTimer) {
    clearInterval(retryTimer);
    retryTimer = null;
  }
  await disposeClients();
}

module.exports = {
  connectRedis,
  closeRedis,
  isRedisEnabled,
  isRedisReady,
  getRedisClient,
  getRedisClients,
  REDIS_KEY_PREFIX: KEY_PREFIX,
};

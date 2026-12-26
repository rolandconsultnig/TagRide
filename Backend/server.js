require("dotenv").config();
const { createServer } = require("http");

const app = require("./app");
const socket = require("./socket");
const { startRideTimeoutSweeper } = require("./services/rideTimeout.service");
const {
  startDriverTracking,
  stopDriverTracking,
} = require("./services/driverTracking.service");
const {
  startDispatchSweeper,
  stopDispatchSweeper,
} = require("./services/dispatch.service");
const {
  startDailyPassSweeper,
  stopDailyPassSweeper,
} = require("./services/dailyPass.service");
const { connectDatabase } = require("./config/db");
const { connectRedis, closeRedis } = require("./config/redis");
const { validateRuntimeConfig } = require("./config/runtime");

const PORT = process.env.PORT || 4000;
const server = createServer(app);

function closeHttpServer() {
  return new Promise((resolve) => {
    const timeout = setTimeout(() => {
      console.warn("HTTP server did not close in time; forcing shutdown");
      resolve();
    }, 10_000);
    timeout.unref();

    server.close(() => {
      clearTimeout(timeout);
      resolve();
    });
  });
}

async function startServer() {
  try {
    validateRuntimeConfig();
    await connectDatabase();
  } catch (error) {
    console.error("Database startup failed:", error.message);
    process.exit(1);
  }

  // Redis is optional; when unavailable, the app uses its in-memory fallbacks.
  await connectRedis();

  await socket.initializeSocket(server);
  startRideTimeoutSweeper();
  startDriverTracking();
  startDispatchSweeper();
  startDailyPassSweeper();

  server.listen(PORT, () => {
    console.log("Server is listening on port", PORT);
  });
}

let shuttingDown = false;

async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`${signal} received, shutting down`);

  stopDailyPassSweeper();
  stopDispatchSweeper();
  stopDriverTracking();
  await closeHttpServer();
  await closeRedis();
  const { closePostgres } = require("./config/postgres");
  await closePostgres().catch((error) =>
    console.error("PostgreSQL shutdown failed:", error.message)
  );
  process.exit(0);
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

startServer();

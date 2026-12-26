const moment = require("moment-timezone");
const jwt = require("jsonwebtoken");
const { Server } = require("socket.io");
const { createAdapter } = require("@socket.io/redis-adapter");
const { getRedisClients, REDIS_KEY_PREFIX } = require("./config/redis");
const fraudService = require("./services/fraud.service");
const driverTracking = require("./services/driverTracking.service");
const dispatchService = require("./services/dispatch.service");
const {
  findDriverById,
  findUserById,
  updateDriver,
} = require("./repositories/accounts.repository");
const { findStaffById } = require("./repositories/office.repository");
const { isTokenBlacklisted } = require("./repositories/security.repository");
const {
  appendRideMessage,
  findActiveRideForDriver,
  findRideById,
} = require("./repositories/rides.repository");
const { createId } = require("./database/ids");

const MAX_MESSAGE_LENGTH = 1000;
const MAX_LOG_FIELD_LENGTH = 2048;

let io;
const socketsByUser = new Map();
const activeCallParticipants = new Map();
let adapterPublishError = null;

const OFFICE_ROOM = "office:live";

function userRoom(userId) {
  return `user:${String(userId)}`;
}

function getHandshakeToken(socket) {
  const authToken = socket.handshake.auth?.token;
  if (typeof authToken === "string" && authToken) {
    return authToken.replace(/^Bearer\s+/i, "");
  }

  const headerAuth = socket.handshake.headers?.authorization;
  if (typeof headerAuth === "string" && headerAuth) {
    return headerAuth.replace(/^Bearer\s+/i, "");
  }

  return null;
}

function isParticipant(ride, userType, userId) {
  if (userType === "user") return String(ride.user) === userId;
  if (userType === "driver") {
    return Boolean(ride.driver) && String(ride.driver) === userId;
  }
  return false;
}

function isValidRecordId(id) {
  return typeof id === "string" && /^[a-f\d]{24}$/i.test(id);
}

// @socket.io/redis-adapter ignores the publish promise, so a Redis outage
// would surface as an unhandled rejection and kill the process.
function guardAdapterPublish(client) {
  const originalPublish = client.publish.bind(client);
  client.publish = (...args) => {
    const pending = originalPublish(...args);
    if (pending && typeof pending.then === "function") {
      pending
        .then(() => {
          adapterPublishError = null;
        })
        .catch((error) => {
          if (adapterPublishError !== error.message) {
            adapterPublishError = error.message;
            console.warn(
              `Socket.IO adapter publish failed (${error.message}); delivery continues locally`
            );
          }
        });
    }
    return pending;
  };
}

async function initializeSocket(server) {
  io = new Server(server, {
    maxHttpBufferSize: 1e5,
    cors: {
      origin: process.env.CLIENT_URL
        ? process.env.CLIENT_URL.split(",")
            .map((origin) => origin.trim())
            .filter(Boolean)
        : "*",
      methods: ["GET", "POST"],
    },
  });

  const redisClients = getRedisClients();
  if (redisClients) {
    guardAdapterPublish(redisClients.pub);
    io.adapter(
      createAdapter(redisClients.pub, redisClients.sub, {
        key: `${REDIS_KEY_PREFIX}socket.io`,
      })
    );
    console.log("Socket.IO Redis adapter enabled (multi-instance broadcast)");
  } else {
    console.log("Socket.IO running with in-memory adapter (single instance)");
  }

  io.use(async (socket, next) => {
    try {
      const token = getHandshakeToken(socket);
      if (!token) return next(new Error("Unauthorized"));

      const isBlacklisted = await isTokenBlacklisted(token);
      if (isBlacklisted) return next(new Error("Unauthorized"));

      // Allow authenticated Back Office staff to join the live control-centre room
      if (
        socket.handshake.auth?.role === "office" &&
        process.env.OFFICE_JWT_SECRET &&
        process.env.OFFICE_JWT_SECRET.length >= 32
      ) {
        try {
          const officeDecoded = jwt.verify(token, process.env.OFFICE_JWT_SECRET, {
            issuer: "tagride-backend-office",
            audience: "tagride-backend-office",
          });
          if (officeDecoded.type === "office" && officeDecoded.id) {
            const staff = await findStaffById(officeDecoded.id);
            if (staff && staff.active && officeDecoded.pv === staff.tokenVersion) {
              socket.data.userId = String(staff._id);
              socket.data.userType = "office";
              socket.data.staffRole = staff.role;
              return next();
            }
          }
        } catch {
          return next(new Error("Unauthorized"));
        }
        return next(new Error("Unauthorized"));
      }

      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      if (!["user", "driver", "captain"].includes(decoded.userType)) {
        return next(new Error("Unauthorized"));
      }
      if (!isValidRecordId(decoded.id)) {
        return next(new Error("Unauthorized"));
      }

      const account =
        decoded.userType === "driver" || decoded.userType === "captain"
          ? await findDriverById(decoded.id)
          : await findUserById(decoded.id);
      if (
        !account ||
        !(account.emailVerified || account.phoneVerified) ||
        (decoded.pv || 0) !== (account.tokenVersion || 0)
      ) {
        return next(new Error("Unauthorized"));
      }

      socket.data.userId = String(decoded.id);
      socket.data.userType =
        decoded.userType === "captain" ? "driver" : decoded.userType;
      return next();
    } catch (error) {
      return next(new Error("Unauthorized"));
    }
  });

  io.on("connection", (socket) => {
    const { userId, userType } = socket.data;
    console.log(`Client connected: ${socket.id} (${userType})`);

    if (userType === "office") {
      socket.join(OFFICE_ROOM);
      socket.emit("office:connected", {
        connectedAt: new Date().toISOString(),
        staffId: userId,
      });
      return;
    }

    // Every socket joins its participant room so REST handlers can reach it
    // through the Redis adapter from any backend instance.
    socket.join(userRoom(userId));
    if (!socketsByUser.has(userId)) socketsByUser.set(userId, new Set());
    socketsByUser.get(userId).add(socket.id);
    driverTracking.addPresence(userType, userId, socket.id).catch(() => {});

    socket.on("join", async () => {
      try {
        driverTracking.addPresence(userType, userId, socket.id).catch(() => {});
        if (userType === "driver") {
          const driver = await findDriverById(userId);
          if (driver) {
            socket.data.vehicleType = driver.vehicle?.type || null;
          }
          // Strict 24-hour subscription check: only stay online with an active unexpired Daily Pass
          const dailyPassService = require("./services/dailyPass.service");
          const activePass = await dailyPassService.getActivePassForDriver(userId).catch(() => null);
          if (activePass) {
            await updateDriver(userId, { status: "active" });
            broadcastToOffice("office:driver-status", {
              driverId: String(userId),
              status: "online",
              updatedAt: new Date().toISOString(),
            });
          } else if (driver?.status === "active") {
            await updateDriver(userId, { status: "inactive" });
            await driverTracking.removeDriver(userId);
            socket.emit("daily-pass-expired", {
              reason: "expired_24h",
              message:
                "Your 24-hour Daily Pass has expired and stopped automatically. Activate a new 24-hour Daily Pass to go back online.",
            });
            broadcastToOffice("office:driver-status", {
              driverId: String(userId),
              status: "offline",
              reason: "daily_pass_expired",
              updatedAt: new Date().toISOString(),
            });
          }
        }
      } catch (error) {
        console.error("Error registering socket:", error.message);
      }
    });

    socket.on("driver-status", async (payload) => {
      try {
        if (userType !== "driver") return;
        let desired = payload?.status === "active" ? "active" : "inactive";
        if (desired === "active") {
          const dailyPassService = require("./services/dailyPass.service");
          const activePass = await dailyPassService.getActivePassForDriver(userId).catch(() => null);
          if (!activePass) {
            desired = "inactive";
            socket.emit("daily-pass-expired", {
              reason: "expired_24h",
              message:
                "Your 24-hour Daily Pass has expired. Activate a new 24-hour Daily Pass to go online.",
            });
          }
        }
        await updateDriver(userId, { status: desired });
        if (desired === "inactive") {
          await driverTracking.removeDriver(userId);
        }
        broadcastToOffice("office:driver-status", {
          driverId: String(userId),
          status: desired === "active" ? "online" : "offline",
          updatedAt: new Date().toISOString(),
        });
      } catch (error) {
        console.error("Error updating driver status:", error.message);
      }
    });

    socket.on("heartbeat", () => {
      driverTracking.refreshPresence(userType, userId).catch(() => {});
    });

    socket.on("disconnect", async () => {
      try {
        const userSockets = socketsByUser.get(userId);
        if (userSockets) {
          userSockets.delete(socket.id);
          if (userSockets.size === 0) socketsByUser.delete(userId);
        }

        const remaining = await driverTracking.removePresence(
          userType,
          userId,
          socket.id
        );
        const noSocketsLeft = remaining === null ? !socketsByUser.has(userId) : remaining === 0;

        if (userType === "driver" && noSocketsLeft) {
          await updateDriver(userId, { status: "inactive" });
          await driverTracking.removeDriver(userId);
          broadcastToOffice("office:driver-status", {
            driverId: String(userId),
            status: "offline",
            updatedAt: new Date().toISOString(),
          });
        }
      } catch (error) {
        console.error("Error clearing socket:", error.message);
      }
    });

    socket.on("update-location-driver", async (data) => {
      try {
        if (userType !== "driver") {
          return socket.emit("error", { message: "Unauthorized" });
        }

        const ltd = data?.location?.ltd;
        const lng = data?.location?.lng;
        if (
          typeof ltd !== "number" ||
          typeof lng !== "number" ||
          !Number.isFinite(ltd) ||
          !Number.isFinite(lng) ||
          Math.abs(ltd) > 90 ||
          Math.abs(lng) > 180
        ) {
          return socket.emit("error", { message: "Invalid location data" });
        }

        await updateDriver(userId, {
          location: {
            type: "Point",
            coordinates: [lng, ltd],
          },
        });
        fraudService
          .checkDriverLocationSpoofing({ driverId: userId, lat: ltd, lng })
          .catch(() => {});

        if (!socket.data.vehicleType) {
          const driver = await findDriverById(userId);
          socket.data.vehicleType = driver?.vehicle?.type || null;
        }

        const dailyPassService = require("./services/dailyPass.service");
        const activePass = await dailyPassService.getActivePassForDriver(userId).catch(() => null);
        if (!activePass) {
          await updateDriver(userId, { status: "inactive" }).catch(() => {});
          await driverTracking.removeDriver(userId).catch(() => {});
          socket.emit("daily-pass-expired", {
            reason: "expired_24h",
            message:
              "Your 24-hour Daily Pass has expired and stopped automatically. Activate a new 24-hour Daily Pass to continue driving.",
          });
          broadcastToOffice("office:driver-status", {
            driverId: String(userId),
            status: "offline",
            reason: "daily_pass_expired",
            updatedAt: new Date().toISOString(),
          });
          return;
        }

        await driverTracking.upsertDriver({
          driverId: userId,
          ltd,
          lng,
          vehicleType: socket.data.vehicleType,
        });
        driverTracking.refreshPresence(userType, userId).catch(() => {});

        const nowIso = new Date().toISOString();
        broadcastToOffice("office:driver-location", {
          driverId: String(userId),
          lat: ltd,
          lng,
          kind: socket.data.vehicleType === "bike" ? "bike" : "car",
          status: "online",
          updatedAt: nowIso,
        });

        // Uber/Bolt live driver tracking: forward GPS updates directly to the active rider
        findActiveRideForDriver(userId)
          .then((activeRide) => {
            if (activeRide?.user_id) {
              io.to(userRoom(activeRide.user_id)).emit("driver-location-updated", {
                rideId: String(activeRide.id),
                driverId: String(userId),
                location: { ltd, lng },
                status: activeRide.status,
                updatedAt: nowIso,
              });
            }
          })
          .catch(() => {});
      } catch (error) {
        console.error("Error updating location:", error.message);
      }
    });

    socket.on("decline-ride", async (rideId, acknowledge) => {
      try {
        if (userType !== "driver") {
          socket.emit("error", { message: "Unauthorized" });
          return acknowledge?.({ ok: false });
        }
        if (!isValidRecordId(rideId)) {
          socket.emit("error", { message: "Invalid ride id" });
          return acknowledge?.({ ok: false });
        }

        const result = await dispatchService.recordDecline(rideId, userId);
        return acknowledge?.({ ok: true, ...result });
      } catch (error) {
        console.error("Error declining ride:", error.message);
        return acknowledge?.({ ok: false });
      }
    });

    socket.on("join-room", async (rideId) => {
      try {
        if (!isValidRecordId(rideId)) {
          return socket.emit("error", { message: "Invalid ride id" });
        }

        const ride = await findRideById(rideId);
        if (!ride) return socket.emit("error", { message: "Ride not found" });
        if (!isParticipant(ride, userType, userId)) {
          return socket.emit("error", { message: "Unauthorized" });
        }

        socket.join(String(rideId));
      } catch (error) {
        console.error("Error joining room:", error.message);
      }
    });

    socket.on("message", async (payload) => {
      try {
        const rideId = payload?.rideId;
        if (!isValidRecordId(rideId)) return;
        if (typeof payload?.msg !== "string" || !payload.msg.trim()) return;

        const ride = await findRideById(rideId);
        if (!ride || !isParticipant(ride, userType, userId)) {
          return socket.emit("error", { message: "Unauthorized" });
        }

        // Auto-join room so brief reconnects never break in-ride messaging
        if (!socket.rooms.has(String(rideId))) {
          socket.join(String(rideId));
        }

        const msg = payload.msg.trim().slice(0, MAX_MESSAGE_LENGTH);
        const time =
          typeof payload?.time === "string" && payload.time.trim()
            ? payload.time.trim().slice(0, 20)
            : moment().tz("Africa/Lagos").format("hh:mm A");

        const entry = {
          msg,
          by: userType,
          time,
          date: moment().tz("Africa/Lagos").format("MMM DD"),
          timestamp: new Date().toISOString(),
        };

        await appendRideMessage(rideId, entry);

        // Deliver directly to the other participant's userRoom so they receive
        // it immediately even if their Chat screen isn't open yet or socket reconnected.
        const recipientId = userType === "user" ? ride.driver : ride.user;
        if (recipientId) {
          sendMessageToUserId(recipientId, {
            event: "receiveMessage",
            data: { rideId: String(rideId), msg, by: userType, time },
          });
        }
      } catch (error) {
        console.error("Error saving message:", error.message);
      }
    });

    // In-App Voice Call Signaling & Low-Latency G.711 μ-Law Audio Relay (zero paid API keys)
    socket.on("call-offer", async (payload) => {
      try {
        const rideId = payload?.rideId;
        if (!isValidRecordId(rideId)) return;
        const ride = await findRideById(rideId);
        if (!ride || !ride.driver || !isParticipant(ride, userType, userId)) {
          return socket.emit("call-ended", { rideId: String(rideId || ""), reason: "unavailable" });
        }
        const key = String(rideId);
        activeCallParticipants.set(key, {
          userId: String(ride.user),
          driverId: String(ride.driver),
          updatedAt: Date.now(),
        });
        const recipientId = userType === "user" ? ride.driver : ride.user;
        const callerName =
          typeof payload?.callerName === "string" && payload.callerName.trim()
            ? payload.callerName.trim().slice(0, 60)
            : userType === "driver"
              ? "Your Driver"
              : "Your Rider";
        sendMessageToUserId(recipientId, {
          event: "call-incoming",
          data: { rideId: key, fromRole: userType, callerName },
        });
      } catch (error) {
        console.error("Error handling call-offer:", error.message);
      }
    });

    socket.on("call-answer", async (payload) => {
      try {
        const rideId = payload?.rideId;
        if (!isValidRecordId(rideId)) return;
        const key = String(rideId);
        let pair = activeCallParticipants.get(key);
        if (!pair) {
          const ride = await findRideById(rideId);
          if (!ride || !ride.driver || !isParticipant(ride, userType, userId)) return;
          pair = { userId: String(ride.user), driverId: String(ride.driver), updatedAt: Date.now() };
          activeCallParticipants.set(key, pair);
        } else if (
          (userType === "user" && pair.userId !== userId) ||
          (userType === "driver" && pair.driverId !== userId)
        ) {
          return;
        }
        const recipientId = userType === "user" ? pair.driverId : pair.userId;
        sendMessageToUserId(recipientId, {
          event: "call-answered",
          data: { rideId: key, byRole: userType },
        });
      } catch (error) {
        console.error("Error handling call-answer:", error.message);
      }
    });

    socket.on("call-audio", (payload) => {
      try {
        const rideId = payload?.rideId;
        const audio = payload?.audio;
        if (typeof rideId !== "string" || typeof audio !== "string" || !audio.length || audio.length > 24000) {
          return;
        }
        const pair = activeCallParticipants.get(rideId);
        if (!pair) return;
        const isAllowed =
          (userType === "user" && pair.userId === userId) ||
          (userType === "driver" && pair.driverId === userId);
        if (!isAllowed) return;
        const recipientId = userType === "user" ? pair.driverId : pair.userId;
        sendMessageToUserId(recipientId, {
          event: "call-audio",
          data: { rideId, audio, byRole: userType },
        });
      } catch {
        // drop malformed audio frames silently
      }
    });

    socket.on("call-end", async (payload) => {
      try {
        const rideId = payload?.rideId;
        if (!isValidRecordId(rideId)) return;
        const key = String(rideId);
        let pair = activeCallParticipants.get(key);
        if (!pair) {
          const ride = await findRideById(rideId);
          if (!ride || !ride.driver || !isParticipant(ride, userType, userId)) return;
          pair = { userId: String(ride.user), driverId: String(ride.driver) };
        } else if (
          (userType === "user" && pair.userId !== userId) ||
          (userType === "driver" && pair.driverId !== userId)
        ) {
          return;
        }
        activeCallParticipants.delete(key);
        const recipientId = userType === "user" ? pair.driverId : pair.userId;
        const reason = typeof payload?.reason === "string" ? payload.reason.slice(0, 40) : "ended";
        sendMessageToUserId(recipientId, {
          event: "call-ended",
          data: { rideId: key, byRole: userType, reason },
        });
      } catch (error) {
        console.error("Error handling call-end:", error.message);
      }
    });

    if (process.env.ENABLE_DB_LOGGING === "true") {
      socket.on("log", async (log) => {
        try {
          let url = null;
          if (typeof log?.url === "string") {
            const parsedUrl = new URL(log.url);
            parsedUrl.search = "";
            parsedUrl.hash = "";
            url = parsedUrl.toString().slice(0, MAX_LOG_FIELD_LENGTH);
          }
          const path =
            typeof log?.path === "string"
              ? log.path.split("?")[0].split("#")[0].slice(0, MAX_LOG_FIELD_LENGTH)
              : null;
          if (!url || !path) return;

          const params = Array.isArray(log.params)
            ? log.params
                .slice(0, 20)
                .filter((param) => param && typeof param.key === "string")
                .map((param) => ({
                  key: param.key.slice(0, 100),
                  value: "[REDACTED]",
                }))
            : undefined;

          await require("./config/postgres").getPostgresPool().query(
            "INSERT INTO frontend_logs (id, data) VALUES ($1, $2::jsonb)",
            [
              createId(),
              JSON.stringify({
                url,
                path,
                params,
                formattedTimestamp: moment()
                  .tz("Asia/Kolkata")
                  .format("MMM DD hh:mm:ss A"),
              }),
            ]
          );
        } catch (error) {
          console.log("Error sending logs...");
        }
      });
    }
  });

  return io;
}

const sendMessageToUserId = (userId, messageObject) => {
  if (!io || !userId) return;
  // While Redis is down the adapter cannot publish; io.local delivers to the
  // sockets attached to this instance instead of rejecting in the background.
  const operator = getRedisClients() ? io : io.local;
  operator.to(userRoom(userId)).emit(messageObject.event, messageObject.data);
};

const broadcastToOffice = (event, data) => {
  if (!io) return;
  const operator = getRedisClients() ? io : io.local;
  operator.to(OFFICE_ROOM).emit(event, data);
};

const disconnectUserSockets = (userId) => {
  if (!io || !userId) return;
  io.in(userRoom(userId)).disconnectSockets(true);
};

module.exports = {
  initializeSocket,
  sendMessageToUserId,
  broadcastToOffice,
  disconnectUserSockets,
};

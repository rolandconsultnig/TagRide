require("dotenv").config();

const crypto = require("crypto");
const express = require("express");
const cors = require("cors");
const cookieParser = require("cookie-parser");
const morgan = require("morgan");

const userRoutes = require("./routes/user.routes");
const driverRoutes = require("./routes/driver.routes");
const mapsRoutes = require("./routes/maps.routes");
const rideRoutes = require("./routes/ride.routes");
const deliveryRoutes = require("./routes/delivery.routes");
const officeRoutes = require("./routes/office.routes");
const mailRoutes = require("./routes/mail.routes");
const supportRoutes = require("./routes/support.routes");
const haulageRoutes = require("./routes/haulage.routes");
const paymentRoutes = require("./routes/payment.routes");
const dbStream = require("./services/logging.service");
const metrics = require("./services/metrics.service");
const { isRedisEnabled, isRedisReady } = require("./config/redis");
const { sendError } = require("./utils/response.util");
const { checkPostgres } = require("./config/postgres");

const app = express();

app.disable("x-powered-by");

const trustProxy = process.env.TRUST_PROXY;
app.set("trust proxy", trustProxy === "false" ? false : Number(trustProxy || 1));

app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "SAMEORIGIN");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  next();
});

app.use((req, res, next) => {
  const supplied = req.headers["x-request-id"];
  req.id =
    typeof supplied === "string" && /^[A-Za-z0-9._-]{1,100}$/.test(supplied)
      ? supplied
      : crypto.randomUUID();
  res.setHeader("X-Request-Id", req.id);
  next();
});

app.use((req, res, next) => {
  const startedAt = process.hrtime.bigint();
  res.on("finish", () => {
    const durationMs =
      Number(process.hrtime.bigint() - startedAt) / 1_000_000;
    const route = req.route ? `${req.baseUrl}${req.route.path}` : "unmatched";
    metrics.recordRequest(req.method, route, res.statusCode, durationMs);
  });
  next();
});

// Never log query strings: they carry OTPs, reset tokens and addresses.
morgan.token("safe-url", (req) => req.path);
const logFormat =
  ":method :safe-url :status :response-time ms - :res[content-length]";

if (process.env.NODE_ENV !== "test") {
  const skipProbes = (req) =>
    ["/health", "/ready", "/metrics"].includes(req.path);
  if (process.env.ENVIRONMENT == "production") {
    app.use(morgan(logFormat, { stream: dbStream, skip: skipProbes }));
  } else {
    app.use(morgan(logFormat, { skip: skipProbes }));
  }
}

const allowedOrigins = process.env.CLIENT_URL
  ? process.env.CLIENT_URL.split(",")
      .map((origin) => origin.trim())
      .filter(Boolean)
  : true;

app.use(cors({ origin: allowedOrigins }));
app.use(cookieParser());
app.use(
  ["/payments/webhook/paystack", "/v1/payments/webhook/paystack"],
  express.raw({ type: "application/json", limit: "100kb" })
);
// Document uploads carry base64 images and need a larger body limit; this
// parser must be registered before the global 100kb JSON parser.
app.use(
  ["/driver/documents", "/captain/documents", "/v1/driver/documents", "/v1/captain/documents"],
  express.json({ limit: "14mb" })
);
app.use(express.json({ limit: "100kb" }));
app.use(express.urlencoded({ extended: true, limit: "100kb" }));

app.get("/health", (req, res) => {
  res.status(200).json({
    status: "ok",
    uptimeSeconds: Math.round(process.uptime()),
    requestId: req.id,
  });
});

app.get("/ready", async (req, res, next) => {
  try {
    const postgresReady = await checkPostgres();
    const redisEnabled = isRedisEnabled();
    const redisReady = isRedisReady();

    res.status(postgresReady ? 200 : 503).json({
      status: postgresReady
        ? redisEnabled && !redisReady
          ? "degraded"
          : "ready"
        : "not_ready",
      checks: {
        postgres: postgresReady,
        redis: redisEnabled ? redisReady : "disabled",
      },
    });
  } catch (error) {
    next(error);
  }
});

app.get("/metrics", (req, res, next) => {
  const requiredToken = process.env.METRICS_TOKEN;
  if (
    requiredToken &&
    req.headers.authorization !== `Bearer ${requiredToken}`
  ) {
    return sendError(res, "Unauthorized", 401, "UNAUTHORIZED");
  }
  metrics
    .renderPrometheus()
    .then((output) => res.type("text/plain; version=0.0.4").send(output))
    .catch((error) => next(error));
});

app.get("/", (req, res) => {
  res.json("Hello, World!");
});

app.get("/reload", (req, res) => {
  res.json("Server Reloaded");
});

app.use("/user", userRoutes);
app.use("/driver", driverRoutes);
app.use("/captain", legacyDriverApi, driverRoutes);
app.use("/map", mapsRoutes);
app.use("/ride", rideRoutes);
app.use("/delivery", deliveryRoutes);
app.use("/office", officeRoutes);
app.use("/mail", mailRoutes);
app.use("/support", supportRoutes);
app.use("/haulage", haulageRoutes);
app.use("/payments", paymentRoutes);
app.use("/v1/user", userRoutes);
app.use("/v1/driver", driverRoutes);
app.use("/v1/captain", legacyDriverApi, driverRoutes);
app.use("/v1/map", mapsRoutes);
app.use("/v1/ride", rideRoutes);
app.use("/v1/delivery", deliveryRoutes);
app.use("/v1/office", officeRoutes);
app.use("/v1/mail", mailRoutes);
app.use("/v1/support", supportRoutes);
app.use("/v1/haulage", haulageRoutes);
app.use("/v1/payments", paymentRoutes);
app.use(
  ["/phone-verification", "/v1/phone-verification"],
  require("./routes/phoneVerification.routes")
);

// 404 Handler
app.use((req, res) => {
  return sendError(
    res,
    `Route not found: ${req.method} ${req.originalUrl}`,
    404,
    "ROUTE_NOT_FOUND"
  );
});

// Global Error Handler
app.use((err, req, res, next) => {
  console.error("Unhandled error:", err);
  const status = err.status || err.statusCode || 500;
  return sendError(
    res,
    err.message || "Internal server error",
    status,
    err.code || "INTERNAL_SERVER_ERROR"
  );
});

module.exports = app;

function legacyDriverApi(req, res, next) {
  req.legacyDriverApi = true;
  if (req.body?.captainData && !req.body.driverData) {
    req.body.driverData = req.body.captainData;
  }
  next();
}

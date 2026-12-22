const { createHash } = require("node:crypto");
const {
  RateLimiterMemory,
  RateLimiterRedis,
} = require("rate-limiter-flexible");
const { getRedisClient } = require("../config/redis");
const { sendError } = require("../utils/response.util");

// Each limiter keeps an in-memory store as insurance: it is used when Redis is
// not configured, not ready, or a Redis call fails mid-request. With Redis up,
// counters are shared by every backend instance behind the load balancer.
function createRateLimiter({
  name,
  windowMs,
  max,
  message,
  keyGenerator = (req) => req.ip,
}) {
  const memoryLimiter = new RateLimiterMemory({
    keyPrefix: `rl:${name}`,
    points: max,
    duration: windowMs / 1000,
  });

  let redisLimiter = null;
  let redisBoundClient = null;

  function getActiveLimiter() {
    const client = getRedisClient();
    if (!client) return memoryLimiter;

    if (redisBoundClient !== client) {
      redisBoundClient = client;
      redisLimiter = new RateLimiterRedis({
        storeClient: client,
        // node-redis v4+ exposes the command API this package expects, but its
        // constructor name (not "Commander" as in v4) defeats autodetection.
        useRedisPackage: true,
        keyPrefix: `rl:${name}`,
        points: max,
        duration: windowMs / 1000,
        rejectIfRedisNotReady: true,
        insuranceLimiter: new RateLimiterMemory({
          keyPrefix: `rl-insurance:${name}`,
          points: max,
          duration: windowMs / 1000,
        }),
      });
    }

    return redisLimiter;
  }

  const middleware = async (req, res, next) => {
    if (process.env.RATE_LIMIT_DISABLED === "true") return next();

    const limiter = getActiveLimiter();
    try {
      const result = await limiter.consume(keyGenerator(req));
      res.setHeader("RateLimit-Limit", max);
      res.setHeader("RateLimit-Remaining", result.remainingPoints);
      res.setHeader(
        "RateLimit-Reset",
        Math.max(1, Math.ceil(result.msBeforeNext / 1000))
      );
      return next();
    } catch (rejection) {
      if (rejection instanceof Error) {
        // Storage failure with no usable fallback: do not take the endpoint
        // down over rate limiting. Log loudly and allow the request.
        console.warn(`Rate limiter (${name}) unavailable: ${rejection.message}`);
        return next();
      }

      const retryAfter = Math.max(1, Math.ceil(rejection.msBeforeNext / 1000));
      res.setHeader("RateLimit-Limit", max);
      res.setHeader("RateLimit-Remaining", 0);
      res.setHeader("RateLimit-Reset", retryAfter);
      res.setHeader("Retry-After", retryAfter);
      return sendError(
        res,
        message || "Too many requests, please try again later",
        429,
        "RATE_LIMIT_EXCEEDED"
      );
    }
  };

  middleware.reward = (req, points = 1) =>
    getActiveLimiter().reward(keyGenerator(req), points);
  return middleware;
}

function composeRateLimiters(limiters) {
  return (req, res, next) => {
    let index = 0;
    const run = (error) => {
      if (error) return next(error);
      if (res.headersSent) return;
      if (index >= limiters.length) return next();
      return limiters[index++](req, res, run);
    };
    return run();
  };
}

const loginIpLimiter = createRateLimiter({
  name: "login-ip-v2",
  windowMs: 15 * 60 * 1000,
  max: 50,
  message: "Too many login attempts from this network. Please try again later",
});

const loginIdentityLimiter = createRateLimiter({
  name: "login-identity-v2",
  windowMs: 15 * 60 * 1000,
  max: 10,
  keyGenerator: (req) => {
    const email = typeof req.body?.email === "string"
      ? req.body.email.trim().toLowerCase()
      : "";
    const emailHash = createHash("sha256").update(email).digest("hex");
    return `${req.ip}:${emailHash}`;
  },
  message: "Too many login attempts, please try again in a few minutes",
});

const loginLimiters = [loginIpLimiter, loginIdentityLimiter];
module.exports.loginLimiter = composeRateLimiters(loginLimiters);
module.exports.rewardLoginAttempts = async (req) => {
  if (process.env.RATE_LIMIT_DISABLED === "true") return;

  await Promise.all(loginLimiters.map(async (limiter) => {
    try {
      await limiter.reward(req);
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      console.warn(`Login rate-limit reward failed: ${detail}`);
    }
  }));
};

module.exports.registerLimiter = createRateLimiter({
  name: "register",
  windowMs: 60 * 60 * 1000,
  max: 5,
});

module.exports.passwordResetLimiter = createRateLimiter({
  name: "password-reset",
  windowMs: 15 * 60 * 1000,
  max: 10,
});

module.exports.forgotPasswordLimiter = createRateLimiter({
  name: "forgot-password",
  windowMs: 60 * 60 * 1000,
  max: 5,
});

module.exports.verifyEmailLimiter = createRateLimiter({
  name: "verify-email",
  windowMs: 15 * 60 * 1000,
  max: 5,
});

module.exports.otpLimiter = createRateLimiter({
  name: "otp",
  windowMs: 10 * 60 * 1000,
  max: 20,
  message: "Too many attempts, please wait before trying again",
});

module.exports.mapsLimiter = createRateLimiter({
  name: "maps",
  windowMs: 10 * 60 * 1000,
  max: 300,
});

module.exports.fareLimiter = createRateLimiter({
  name: "fare",
  windowMs: 10 * 60 * 1000,
  max: 60,
});

module.exports.createRideLimiter = createRateLimiter({
  name: "create-ride",
  windowMs: 60 * 60 * 1000,
  max: 30,
});

module.exports.createRateLimiter = createRateLimiter;

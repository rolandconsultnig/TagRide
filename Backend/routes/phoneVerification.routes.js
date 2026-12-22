const express = require("express");
const controller = require("../controllers/phoneVerification.controller");
const { createRateLimiter } = require("../middlewares/rateLimit.middleware");

const router = express.Router();
const startLimiter = createRateLimiter({
  name: "phone-verification-start",
  windowMs: 15 * 60 * 1000,
  max: 12,
  message: "Too many verification requests from this network. Please try again later",
});
const verifyLimiter = createRateLimiter({
  name: "phone-verification-check",
  windowMs: 15 * 60 * 1000,
  max: 30,
  message: "Too many verification attempts from this network. Please try again later",
});

router.post("/start", startLimiter, controller.start);
router.post("/verify", verifyLimiter, controller.verify);

module.exports = router;

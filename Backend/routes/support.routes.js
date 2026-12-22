const express = require("express");
const { body } = require("express-validator");
const supportController = require("../controllers/support.controller");
const { authAny } = require("../middlewares/auth.middleware");
const { createRateLimiter } = require("../middlewares/rateLimit.middleware");

const router = express.Router();

const supportLimiter = createRateLimiter({
  name: "support-tickets",
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: "Too many support requests. Please wait and try again.",
});

router.post(
  "/tickets",
  authAny,
  supportLimiter,
  body("category").isString().trim().notEmpty(),
  body("subject").isString().trim().isLength({ min: 3, max: 120 }),
  body("message").isString().trim().isLength({ min: 10, max: 4000 }),
  body("relatedRideId").optional().isString(),
  body("relatedDeliveryId").optional().isString(),
  supportController.createSupportTicket
);

router.get("/tickets/mine", authAny, supportController.listMyTickets);

module.exports = router;

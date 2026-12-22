const express = require("express");
const { body, param } = require("express-validator");
const deliveryController = require("../controllers/delivery.controller");
const auth = require("../middlewares/auth.middleware");
const {
  createRideLimiter,
  fareLimiter,
  otpLimiter,
} = require("../middlewares/rateLimit.middleware");

const router = express.Router();
const { sendError } = require("../utils/response.util");

router.use((req, res, next) => {
  if (process.env.DELIVERY_ENABLED === "false") {
    return sendError(
      res,
      "Delivery is temporarily unavailable",
      503,
      "DELIVERY_DISABLED"
    );
  }
  next();
});

const deliveryId = param("id").isMongoId().withMessage("Invalid delivery id");
const weightValidator = body("parcel.weightKg")
  .isFloat({ min: 0.1, max: 10 })
  .withMessage("Motorcycle parcels must weigh between 0.1 kg and 10 kg");
const categoryValidator = body("parcel.category")
  .isIn(["document", "small_goods"])
  .withMessage("Unsupported parcel category");

router.post(
  "/quote",
  fareLimiter,
  auth.authUser,
  auth.requireVerifiedEmail,
  body("pickup").isString().trim().isLength({ min: 3, max: 300 }),
  body("destination").isString().trim().isLength({ min: 3, max: 300 }),
  categoryValidator,
  weightValidator,
  deliveryController.quote
);

router.post(
  "/create",
  createRideLimiter,
  auth.authUser,
  auth.requireVerifiedEmail,
  body("pickup").isString().trim().isLength({ min: 3, max: 300 }),
  body("destination").isString().trim().isLength({ min: 3, max: 300 }),
  body("recipient.name").isString().trim().isLength({ min: 2, max: 100 }),
  body("recipient.phone").isMobilePhone("any"),
  categoryValidator,
  weightValidator,
  body("parcel.notes").optional().isString().isLength({ max: 500 }),
  body("termsVersion").equals("delivery-v1"),
  body("expectedFare").optional().isInt({ min: 1 }),
  deliveryController.create
);

router.get(
  "/mine",
  auth.authAny,
  auth.requireVerifiedEmail,
  deliveryController.mine
);

router.post(
  "/:id/dispatch",
  fareLimiter,
  auth.authUser,
  auth.requireVerifiedEmail,
  deliveryId,
  deliveryController.retryDispatch
);

router.post(
  "/:id/accept",
  auth.authDriver,
  auth.requireVerifiedEmail,
  deliveryId,
  deliveryController.accept
);

router.post(
  "/:id/decline",
  auth.authDriver,
  auth.requireVerifiedEmail,
  deliveryId,
  deliveryController.decline
);

router.post(
  "/:id/pickup",
  otpLimiter,
  auth.authDriver,
  auth.requireVerifiedEmail,
  deliveryId,
  body("code").isString().matches(/^\d{6}$/),
  deliveryController.pickup
);

router.post(
  "/:id/complete",
  otpLimiter,
  auth.authDriver,
  auth.requireVerifiedEmail,
  deliveryId,
  body("code").isString().matches(/^\d{6}$/),
  deliveryController.complete
);

router.post(
  "/:id/fail",
  auth.authDriver,
  auth.requireVerifiedEmail,
  deliveryId,
  body("reason").isIn(["recipient_unreachable", "parcel_issue", "safety_concern"]),
  deliveryController.fail
);

router.post(
  "/:id/cancel",
  auth.authUser,
  auth.requireVerifiedEmail,
  deliveryId,
  deliveryController.cancel
);

module.exports = router;

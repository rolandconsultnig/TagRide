const express = require("express");
const { body } = require("express-validator");
const haulageController = require("../controllers/haulage.controller");
const { authUser, requireVerifiedEmail } = require("../middlewares/auth.middleware");

const router = express.Router();

router.post(
  "/quote",
  authUser,
  body("truckType").optional().isIn(["van", "3_tonne", "5_tonne", "10_tonne", "30_tonne_flatbed"]),
  body("weightTonnes").optional().isFloat({ min: 0.1, max: 60 }),
  body("distanceKm").optional().isFloat({ min: 1, max: 3000 }),
  haulageController.getQuote
);

router.post(
  "/bookings",
  authUser,
  requireVerifiedEmail,
  body("loadingPoint").isString().isLength({ min: 3 }).withMessage("Loading point is required"),
  body("offloadingPoint").isString().isLength({ min: 3 }).withMessage("Offloading point is required"),
  body("cargoDescription").isString().isLength({ min: 3 }).withMessage("Cargo description is required"),
  body("truckType").optional().isIn(["van", "3_tonne", "5_tonne", "10_tonne", "30_tonne_flatbed"]),
  haulageController.createBooking
);

router.get("/bookings/mine", authUser, haulageController.listMyBookings);

module.exports = router;

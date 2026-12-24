const { validationResult } = require("express-validator");
const officePortalRepo = require("../repositories/office-portal.repository");
const { sendError, sendSuccess } = require("../utils/response.util");

const TRUCK_BASE_RATES = {
  van: { base: 12000, perKm: 525, perTonneKm: 180 },
  "3_tonne": { base: 22500, perKm: 825, perTonneKm: 270 },
  "5_tonne": { base: 37500, perKm: 1125, perTonneKm: 360 },
  "10_tonne": { base: 67500, perKm: 1650, perTonneKm: 480 },
  "30_tonne_flatbed": { base: 142500, perKm: 2700, perTonneKm: 675 },
};

function computeHaulageFare({ truckType = "3_tonne", weightTonnes = 1, distanceKm = 15, insured = false }) {
  const rates = TRUCK_BASE_RATES[truckType] || TRUCK_BASE_RATES["3_tonne"];
  const dist = Math.max(1, Number(distanceKm) || 15);
  const weight = Math.max(0.5, Number(weightTonnes) || 1);
  const baseFare = rates.base;
  const distanceCharge = Math.round(dist * rates.perKm);
  const weightCharge = Math.round(weight * dist * rates.perTonneKm);
  const insuranceFee = insured ? Math.round((baseFare + distanceCharge) * 0.03) : 0;
  const totalFare = baseFare + distanceCharge + weightCharge + insuranceFee;
  return {
    truckType,
    distanceKm: dist,
    weightTonnes: weight,
    baseFare,
    distanceCharge,
    weightCharge,
    insuranceFee,
    fareNgn: totalFare,
    currency: "NGN",
  };
}

module.exports.computeHaulageFare = computeHaulageFare;

module.exports.getQuote = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return sendError(res, "Validation failed", 400, "VALIDATION_ERROR", errors.array());
  }
  const quote = computeHaulageFare(req.body);
  return sendSuccess(res, { quote }, 200);
};

module.exports.createBooking = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return sendError(res, "Validation failed", 400, "VALIDATION_ERROR", errors.array());
  }
  try {
    const quote = computeHaulageFare(req.body);
    const customerName =
      req.body.customerName ||
      `${req.user?.fullname?.firstname || ""} ${req.user?.fullname?.lastname || ""}`.trim() ||
      req.user?.email;

    const booking = await officePortalRepo.createHaulageBooking({
      customerId: String(req.user._id),
      customerName,
      customerPhone: req.body.customerPhone || req.user?.phone || "",
      loadingPoint: req.body.loadingPoint,
      offloadingPoint: req.body.offloadingPoint,
      cargoDescription: req.body.cargoDescription,
      weightTonnes: quote.weightTonnes,
      truckTypeRequired: quote.truckType,
      insuranceIncluded: Boolean(req.body.insured),
      fareNgn: quote.fareNgn,
      scheduledAt: req.body.scheduledAt || null,
    });

    return sendSuccess(res, { booking, quote }, 201, "Haulage booking created");
  } catch (err) {
    return sendError(res, err.message || "Could not create haulage booking", 500, "HAULAGE_BOOKING_FAILED");
  }
};

module.exports.listMyBookings = async (req, res) => {
  try {
    const all = await officePortalRepo.listHaulageBookings({});
    const mine = all.filter(
      (b) =>
        String(b.customer_id || "") === String(req.user._id) ||
        (req.user.phone && b.customer_phone === req.user.phone)
    );
    return sendSuccess(res, { bookings: mine }, 200);
  } catch (err) {
    return sendError(res, err.message || "Could not load haulage bookings", 500, "HAULAGE_LIST_FAILED");
  }
};

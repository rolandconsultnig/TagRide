const crypto = require("crypto");
const mapService = require("./map.service");
const accountsRepo = require("../repositories/accounts.repository");
const ridesRepo = require("../repositories/rides.repository");
const officePortalRepo = require("../repositories/office-portal.repository");
const payLaterService = require("./payLater.service");

// TagRide Win-Win Nigeria Pricing Scheme (+50% adjusted, paired with ₦6,000 Fixed Daily Pass · 0% per-trip commission)
const WIN_WIN_DEFAULT_TARIFFS = {
  auto: { baseFare: 525, perKm: 180, perMinute: 22.5, minFare: 1050, maxSurge: 1.25 },
  car: { baseFare: 900, perKm: 277.5, perMinute: 45, minFare: 1800, maxSurge: 1.35 },
};
const MAX_RIDE_SURGE_MULTIPLIER = 1.35;

function roundFareNgn(amount) {
  return Math.max(0, Math.round(amount / 50) * 50);
}

function computeVehicleFare({ distanceMeters, durationSeconds, rate, surgeMultiplier = 1, promo = null }) {
  const cappedSurge = Math.min(rate.maxSurge || MAX_RIDE_SURGE_MULTIPLIER, Math.max(1, Number(surgeMultiplier) || 1));
  const distanceComponent = (Number(distanceMeters || 0) / 1000) * rate.perKm;
  const timeComponent = (Number(durationSeconds || 0) / 60) * rate.perMinute;
  const rawSubtotal = Math.round((rate.baseFare + distanceComponent + timeComponent) * cappedSurge);
  const floored = Math.max(Number(rate.minFare || 0), rawSubtotal);
  const roundedSubtotal = roundFareNgn(floored);
  const { finalFare, discount } = applyPromoDiscount(roundedSubtotal, promo);
  return {
    finalFare,
    breakdown: {
      base: rate.baseFare,
      distance: Math.round(distanceComponent),
      time: Math.round(timeComponent),
      minFare: Number(rate.minFare || 0),
      perKmRate: rate.perKm,
      perMinuteRate: rate.perMinute,
      surgeMultiplier: cappedSurge,
      maxSurgeCap: rate.maxSurge || MAX_RIDE_SURGE_MULTIPLIER,
      discount,
      promoCode: promo?.code || null,
    },
  };
}

async function loadDynamicPricing(pickup, promoCode) {
  const defaults = {
    tariffs: {
      auto: { ...WIN_WIN_DEFAULT_TARIFFS.auto },
      car: { ...WIN_WIN_DEFAULT_TARIFFS.car },
    },
    surgeMultiplier: 1,
    appliedSurge: null,
    promo: null,
  };

  if (!process.env.DATABASE_URL) return defaults;

  try {
    const [tariffs, surgeRules, promos] = await Promise.all([
      officePortalRepo.listTariffs().catch(() => []),
      officePortalRepo.listSurgeRules().catch(() => []),
      promoCode ? officePortalRepo.listPromoCodes().catch(() => []) : Promise.resolve([]),
    ]);

    for (const t of tariffs) {
      if (t.service_type !== "ride" || !t.active) continue;
      if (t.category === "economy" || t.category === "car") {
        defaults.tariffs.car = {
          ...defaults.tariffs.car,
          baseFare: Number(t.base_fare) || defaults.tariffs.car.baseFare,
          perKm: Number(t.per_km) || defaults.tariffs.car.perKm,
          perMinute: Number(t.per_minute) || defaults.tariffs.car.perMinute,
          minFare: Number(t.min_fare) || defaults.tariffs.car.minFare,
        };
      } else if (t.category === "auto") {
        defaults.tariffs.auto = {
          ...defaults.tariffs.auto,
          baseFare: Number(t.base_fare) || defaults.tariffs.auto.baseFare,
          perKm: Number(t.per_km) || defaults.tariffs.auto.perKm,
          perMinute: Number(t.per_minute) || defaults.tariffs.auto.perMinute,
          minFare: Number(t.min_fare) || defaults.tariffs.auto.minFare,
        };
      }
    }

    const pickupLower = String(pickup || "").toLowerCase();
    const hourNow = new Date().getHours();
    const activeSurge = surgeRules.find((rule) => {
      if (!rule.active) return false;
      if (rule.service_type !== "all" && rule.service_type !== "ride") return false;
      const zoneText = String(rule.zone_name || rule.area_name || "").toLowerCase();
      const cityText = String(rule.city || "").toLowerCase();
      const areaMatch =
        (!zoneText || zoneText === "all" || pickupLower.includes(zoneText)) ||
        (cityText && pickupLower.includes(cityText));
      const startH = rule.start_hour != null ? Number(rule.start_hour) : 0;
      const endH = rule.end_hour != null ? Number(rule.end_hour) : 23;
      const hourMatch = hourNow >= startH && hourNow <= endH;
      return areaMatch && hourMatch;
    });

    if (activeSurge && Number(activeSurge.multiplier) > 1) {
      const capped = Math.min(MAX_RIDE_SURGE_MULTIPLIER, Number(activeSurge.multiplier));
      defaults.surgeMultiplier = capped;
      defaults.appliedSurge = {
        id: activeSurge.id,
        area: activeSurge.zone_name || activeSurge.area_name || activeSurge.city || "Peak Zone",
        multiplier: capped,
      };
    }

    if (promoCode) {
      const code = String(promoCode).trim().toUpperCase();
      const matched = promos.find(
        (p) =>
          p.active &&
          String(p.code).toUpperCase() === code &&
          (p.service_type === "all" || p.service_type === "ride") &&
          (!p.expires_at || new Date(p.expires_at).getTime() > Date.now()) &&
          (!p.max_uses || Number(p.used_count || 0) < Number(p.max_uses))
      );
      if (matched) defaults.promo = matched;
    }
  } catch {
    return defaults;
  }
  return defaults;
}

function applyPromoDiscount(amount, promo) {
  if (!promo || amount <= 0) return { finalFare: amount, discount: 0 };
  let discount = 0;
  if (promo.discount_type === "fixed") {
    discount = Math.min(amount, Math.round(Number(promo.discount_value || 0)));
  } else {
    discount = Math.round((amount * Number(promo.discount_value || 0)) / 100);
    if (promo.max_discount_ngn) {
      discount = Math.min(discount, Math.round(Number(promo.max_discount_ngn)));
    }
  }
  return { finalFare: Math.max(0, amount - discount), discount };
}

const getFare = async (pickup, destination, options = {}) => {
  if (!pickup || !destination) {
    throw new Error("Pickup and destination are required");
  }

  const [distanceTime, dynamic] = await Promise.all([
    mapService.getDistanceTime(pickup, destination),
    loadDynamicPricing(pickup, options.promoCode),
  ]);

  const fare = {};
  const breakdown = {};
  for (const vehicleType of ["auto", "car"]) {
    const rate = dynamic.tariffs[vehicleType];
    const computed = computeVehicleFare({
      distanceMeters: distanceTime.distance.value,
      durationSeconds: distanceTime.duration.value,
      rate,
      surgeMultiplier: dynamic.surgeMultiplier,
      promo: dynamic.promo,
    });
    fare[vehicleType] = computed.finalFare;
    breakdown[vehicleType] = computed.breakdown;
  }

  return {
    fare,
    breakdown,
    distanceTime,
    surge: dynamic.appliedSurge,
    promoCode: dynamic.promo?.code || null,
    polyline: distanceTime.polyline || null,
  };
};

module.exports.getFare = getFare;
module.exports.computeVehicleFare = computeVehicleFare;
module.exports.WIN_WIN_DEFAULT_TARIFFS = WIN_WIN_DEFAULT_TARIFFS;
module.exports.MAX_RIDE_SURGE_MULTIPLIER = MAX_RIDE_SURGE_MULTIPLIER;

function getOtp(length) {
  return crypto
    .randomInt(Math.pow(10, length - 1), Math.pow(10, length))
    .toString();
}

module.exports.createRide = async ({
  user,
  pickup,
  pickupLat = null,
  pickupLng = null,
  destination,
  vehicleType,
  paymentMethod = "cash",
  promoCode = null,
  scheduledAt = null,
}) => {
  if (!user || !pickup || !destination || !vehicleType) {
    throw new Error("All fields are required");
  }
  if (!["auto", "car"].includes(vehicleType)) {
    const error = new Error("Passenger rides are only available by car or auto");
    error.code = "UNSUPPORTED_RIDE_VEHICLE";
    throw error;
  }
  const paymentEnabled = Boolean(process.env.PAYSTACK_SECRET_KEY);
  if (paymentMethod !== "cash" && paymentMethod !== "pay_later" && !paymentEnabled) {
    const error = new Error("Card payments are not available");
    error.code = "CARD_PAYMENT_UNAVAILABLE";
    throw error;
  }

  const parsedLat = pickupLat != null ? Number(pickupLat) : NaN;
  const parsedLng = pickupLng != null ? Number(pickupLng) : NaN;
  const hasExactPickupCoords =
    Number.isFinite(parsedLat) &&
    Number.isFinite(parsedLng) &&
    (parsedLat !== 0 || parsedLng !== 0) &&
    Math.abs(parsedLat) <= 90 &&
    Math.abs(parsedLng) <= 180;
  const pickupCoords = hasExactPickupCoords ? { lat: parsedLat, lng: parsedLng } : null;
  const routingOrigin = pickupCoords ? `${pickupCoords.lat},${pickupCoords.lng}` : pickup;

  const { fare, distanceTime, polyline, surge, promoCode: appliedPromo } = await getFare(
    routingOrigin,
    destination,
    { promoCode }
  );

  if (paymentMethod === "pay_later") {
    await payLaterService.assertRiderCanBookPayLater(user, fare[vehicleType]);
  }
  return ridesRepo.createRideRecord(user, {
    pickup,
    pickupCoords,
    destination,
    otp: getOtp(6),
    fare: fare[vehicleType],
    vehicle: vehicleType,
    distance: distanceTime.distance.value,
    duration: distanceTime.duration.value,
    polyline,
    paymentMethod,
    paymentStatus: "pending",
    promoCode: appliedPromo || null,
    surgeMultiplier: surge?.multiplier || 1,
    scheduledAt: scheduledAt ? new Date(scheduledAt).toISOString() : null,
    messages: [],
  });
};

module.exports.confirmRide = async ({ rideId, driver }) => {
  if (!rideId) throw new Error("Ride id is required");

  const ride = await ridesRepo.findRideById(rideId);
  if (!ride || ride.status !== "pending" || ride.driver) {
    throw new Error("This ride is no longer available");
  }

  const accepted = await ridesRepo.acceptRideAtomically(rideId, driver._id, ride.vehicle);
  if (accepted) {
    accountsRepo.incrementDriverStat(driver._id, "offersAccepted").catch(() => {});
  }
  return accepted;
};

module.exports.startRide = async ({ rideId, otp, driver }) => {
  if (!rideId || !otp) throw new Error("Ride id and OTP are required");

  const ride = await ridesRepo.findRideById(rideId);
  if (!ride || String(ride.driver) !== String(driver._id)) {
    throw new Error("Ride not found");
  }
  if (ride.status !== "accepted") throw new Error("Ride not accepted");
  if (ride.otp !== otp) throw new Error("Invalid OTP");

  const startedRide = await ridesRepo.startRideAtomically(rideId, driver._id, otp);
  if (!startedRide) {
    const error = new Error("Ride state changed before it could start");
    error.code = "RIDE_STATE_CONFLICT";
    throw error;
  }
  return startedRide;
};

module.exports.endRide = async ({ rideId, driver }) => {
  if (!rideId) throw new Error("Ride id is required");

  const ride = await ridesRepo.findRideById(rideId);
  if (!ride || String(ride.driver) !== String(driver._id)) {
    throw new Error("Ride not found");
  }
  if (ride.paymentMethod && ride.paymentMethod !== "cash") {
    const error = new Error("Card payments are not available");
    error.code = "CARD_PAYMENT_UNAVAILABLE";
    throw error;
  }
  if (!["ongoing", "completed"].includes(ride.status)) {
    throw new Error("Ride not ongoing");
  }

  const finished = await ridesRepo.finishRideAtomically(rideId, driver._id);
  if (finished && Number(finished.distance || 0) > 0) {
    const vehicleCareService = require("./vehicleCare.service");
    vehicleCareService
      .recordCompletedTripDistance(driver._id, finished.distance)
      .catch(() => {});
  }
  return finished;
};

const crypto = require("crypto");
const deliveriesRepository = require("../repositories/deliveries.repository");
const { recordId } = require("../database/ids");
const mapService = require("./map.service");
const driverTracking = require("./driverTracking.service");

const MAX_DISPATCH_CANDIDATES = 20;
const DEFAULT_DISPATCH_RADIUS_KM = 5;
const OFFER_WINDOW_MS = 30 * 1000;
const DELIVERY_TERMS_VERSION = "delivery-v1";
const DELIVERY_TERMS_TEXT =
  "Parcels must not contain illegal items, weapons, dangerous goods, cash, live animals, or temperature-sensitive perishables.";

function getDeliveryConfig(env = process.env) {
  const feeByBand = {
    document: Number(env.DELIVERY_FEE_DOCUMENT),
    upTo1Kg: Number(env.DELIVERY_FEE_UP_TO_1KG),
    upTo5Kg: Number(env.DELIVERY_FEE_UP_TO_5KG),
    upTo10Kg: Number(env.DELIVERY_FEE_UP_TO_10KG),
  };
  if (Object.values(feeByBand).some((fee) => !Number.isSafeInteger(fee) || fee < 1)) {
    const error = new Error("Delivery price bands are not configured");
    error.code = "DELIVERY_PRICING_UNAVAILABLE";
    throw error;
  }
  let serviceArea = null;
  if (env.DELIVERY_SERVICE_AREA_POLYGON) {
    try {
      serviceArea = JSON.parse(env.DELIVERY_SERVICE_AREA_POLYGON);
    } catch {
      const error = new Error("Delivery service-area polygon is invalid JSON");
      error.code = "DELIVERY_CONFIGURATION_INVALID";
      throw error;
    }
  }
  if (
    serviceArea &&
    (!Array.isArray(serviceArea) ||
      serviceArea.length < 4 ||
      serviceArea.some(
        (point) =>
          !Array.isArray(point) ||
          point.length !== 2 ||
          !Number.isFinite(point[0]) ||
          !Number.isFinite(point[1]) ||
          Math.abs(point[0]) > 180 ||
          Math.abs(point[1]) > 90
      ))
  ) {
    const error = new Error("Delivery service-area polygon must contain valid [longitude, latitude] points");
    error.code = "DELIVERY_CONFIGURATION_INVALID";
    throw error;
  }
  return { feeByBand, serviceArea };
}

function isWithinServiceArea(point, polygon) {
  if (!polygon) return process.env.ENVIRONMENT !== "production";
  const [longitude, latitude] = point;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = polygon[i];
    const [xj, yj] = polygon[j];
    const crosses =
      yi > latitude !== yj > latitude &&
      longitude < ((xj - xi) * (latitude - yi)) / (yj - yi) + xi;
    if (crosses) inside = !inside;
  }
  return inside;
}

function feeForParcel(category, weightKg, feeByBand) {
  if (category === "document") return feeByBand.document;
  if (weightKg <= 1) return feeByBand.upTo1Kg;
  if (weightKg <= 5) return feeByBand.upTo5Kg;
  return feeByBand.upTo10Kg;
}

async function getQuote({ pickup, destination, category, weightKg }) {
  if (!pickup || !destination || !category || !Number.isFinite(Number(weightKg))) {
    const error = new Error("Pickup, destination, parcel category, and weight are required");
    error.code = "INVALID_DELIVERY_REQUEST";
    throw error;
  }
  const weight = Number(weightKg);
  if (!["document", "small_goods"].includes(category)) {
    const error = new Error("Unsupported parcel category");
    error.code = "INVALID_DELIVERY_REQUEST";
    throw error;
  }
  if (weight < 0.1 || weight > 10) {
    const error = new Error("Motorcycle parcels must weigh between 0.1 kg and 10 kg");
    error.code = "PARCEL_WEIGHT_UNSUPPORTED";
    throw error;
  }

  const { feeByBand, serviceArea } = getDeliveryConfig();
  const route = await mapService.getDistanceTime(pickup, destination);
  const pickupCoordinates = await mapService.getAddressCoordinate(pickup);
  const destinationCoordinates = await mapService.getAddressCoordinate(destination);
  if (
    !isWithinServiceArea([pickupCoordinates.lng, pickupCoordinates.ltd], serviceArea) ||
    !isWithinServiceArea([destinationCoordinates.lng, destinationCoordinates.ltd], serviceArea)
  ) {
    const error = new Error("Pickup and destination must be within the configured delivery area");
    error.code = "DELIVERY_OUTSIDE_SERVICE_AREA";
    throw error;
  }

  const fare = feeForParcel(category, weight, feeByBand);
  return {
    fare,
    currency: process.env.DELIVERY_CURRENCY || "NGN",
    category,
    weightKg: weight,
    termsVersion: DELIVERY_TERMS_VERSION,
    termsText: DELIVERY_TERMS_TEXT,
    distanceMeters: route.distance.value,
    durationSeconds: route.duration.value,
    quoteExpiresAt: new Date(Date.now() + 5 * 60 * 1000).toISOString(),
  };
}

function createCode() {
  return crypto.randomInt(100000, 1000000).toString();
}

async function dispatchToCouriers(delivery) {
  const pickupCoordinates = await mapService.getAddressCoordinate(delivery.pickup);
  const radiusKm =
    Number(process.env.DELIVERY_DISPATCH_RADIUS_KM) || DEFAULT_DISPATCH_RADIUS_KM;
  let courierIds = await driverTracking.findNearbyDriverIds({
    ltd: pickupCoordinates.ltd,
    lng: pickupCoordinates.lng,
    radiusKm,
    vehicleType: "bike",
    limit: MAX_DISPATCH_CANDIDATES,
  });

  if (courierIds === null) {
    const nearby = await mapService.getDriversInTheRadius(
      pickupCoordinates.ltd,
      pickupCoordinates.lng,
      radiusKm,
      "bike"
    );
    courierIds = nearby.map(({ _id }) => String(_id));
  }
  if (!courierIds.length) return 0;

  const eligible = await deliveriesRepository.findEligibleCouriers(
    courierIds,
    delivery.notifiedCouriers || [],
    MAX_DISPATCH_CANDIDATES
  );
  if (!eligible.length) return 0;

  const ids = eligible.map(({ _id }) => String(_id));
  const expiresAt = new Date(Date.now() + OFFER_WINDOW_MS);
  const updated = await deliveriesRepository.claimDeliveryOffers(
    delivery._id,
    ids,
    expiresAt
  );
  if (!updated) return 0;

  const { sendMessageToUserId } = require("../socket");
  const offer = {
    _id: String(updated._id),
    pickup: updated.pickup,
    destination: updated.destination,
    parcel: {
      category: updated.parcel.category,
      weightKg: updated.parcel.weightKg,
    },
    fare: updated.fare,
    estimatedEarnings: Math.round(updated.fare * 0.85),
    expiresAt: expiresAt.toISOString(),
  };
  for (const courier of eligible) {
    sendMessageToUserId(courier._id, { event: "new-delivery", data: offer });
  }
  return eligible.length;
}

async function createDelivery({
  sender,
  pickup,
  destination,
  recipient,
  parcel,
  termsVersion,
  expectedFare,
  idempotencyKey,
}) {
  if (termsVersion !== DELIVERY_TERMS_VERSION) {
    const error = new Error("Review and accept the current delivery terms before booking");
    error.code = "DELIVERY_TERMS_REQUIRED";
    throw error;
  }
  if (typeof idempotencyKey !== "string" || !idempotencyKey.trim()) {
    const error = new Error("Idempotency-Key header is required");
    error.code = "IDEMPOTENCY_KEY_REQUIRED";
    throw error;
  }
  const requestFingerprint = crypto
    .createHash("sha256")
    .update(JSON.stringify({ pickup, destination, recipient, parcel }))
    .digest("hex");
  const existing = await deliveriesRepository.findDeliveryByIdempotency(
    sender,
    idempotencyKey.trim()
  );
  if (existing) {
    if (existing.requestFingerprint !== requestFingerprint) {
      const error = new Error("Idempotency-Key was already used for a different delivery");
      error.code = "IDEMPOTENCY_KEY_CONFLICT";
      throw error;
    }
    const populated = await deliveriesRepository.findDeliveryById(existing._id, {
      withParticipants: true,
    });
    return { delivery: serializeDelivery(populated, "sender"), offersSent: 0, replayed: true };
  }
  const quote = await getQuote({
    pickup,
    destination,
    category: parcel.category,
    weightKg: parcel.weightKg,
  });
  if (expectedFare !== undefined && Number(expectedFare) !== quote.fare) {
    const error = new Error("Delivery quote changed; review the new price before booking");
    error.code = "DELIVERY_QUOTE_CHANGED";
    error.quote = quote;
    throw error;
  }

  const delivery = await deliveriesRepository.createDeliveryRecord({
    senderId: sender,
    idempotencyKey: idempotencyKey.trim(),
    data: {
      requestFingerprint,
      pickup,
      destination,
      recipient,
      parcel,
      termsVersion: DELIVERY_TERMS_VERSION,
      termsAcceptedAt: new Date().toISOString(),
      fare: quote.fare,
      distanceMeters: quote.distanceMeters,
      durationSeconds: quote.durationSeconds,
      paymentMethod: "cash",
      paymentStatus: "pending",
      pickupCode: createCode(),
      handoffCode: createCode(),
      pickupCodeAttempts: 0,
      handoffCodeAttempts: 0,
      notifiedCouriers: [],
      statusHistory: [{ status: "pending", actorType: "user", actorId: recordId(sender) }],
    },
  });
  if (!delivery) {
    const raced = await deliveriesRepository.findDeliveryByIdempotency(
      sender,
      idempotencyKey.trim()
    );
    if (!raced) throw new Error("Delivery idempotency conflict could not be resolved");
    if (raced.requestFingerprint !== requestFingerprint) {
      const error = new Error("Idempotency-Key was already used for a different delivery");
      error.code = "IDEMPOTENCY_KEY_CONFLICT";
      throw error;
    }
    const populated = await deliveriesRepository.findDeliveryById(raced._id, {
      withParticipants: true,
    });
    return { delivery: serializeDelivery(populated, "sender"), offersSent: 0, replayed: true };
  }
  const populated = await deliveriesRepository.findDeliveryById(delivery._id, {
    withParticipants: true,
  });
  let offersSent = 0;
  try {
    offersSent = await dispatchToCouriers(delivery);
  } catch (error) {
    console.error(`Delivery ${delivery._id} dispatch failed: ${error.message}`);
  }
  return {
    delivery: serializeDelivery(populated, "sender"),
    offersSent,
    replayed: false,
  };
}

function serializeDelivery(delivery, viewer) {
  if (!delivery) return null;
  const result = delivery.toObject ? delivery.toObject() : { ...delivery };
  delete result.notifiedCouriers;
  delete result.idempotencyKey;
  if (viewer !== "sender") {
    delete result.pickupCode;
    delete result.handoffCode;
  }
  if (viewer === "courier" && result.sender) {
    result.sender = {
      _id: result.sender._id,
      fullname: result.sender.fullname,
      phone: result.sender.phone,
    };
  }
  return result;
}

async function acceptDelivery({ deliveryId, courier }) {
  if (
    courier.status !== "active" ||
    courier.vehicle?.type !== "bike" ||
    !courier.deliveryApproved
  ) {
    const error = new Error("Only manually approved motorcycle couriers can accept deliveries");
    error.code = "COURIER_NOT_ELIGIBLE";
    throw error;
  }
  const delivery = await deliveriesRepository.acceptDeliveryRecord(
    deliveryId,
    courier._id
  );
  if (!delivery) {
    const error = new Error("Delivery offer has expired or was accepted by another courier");
    error.code = "DELIVERY_UNAVAILABLE";
    throw error;
  }

  const safe = serializeDelivery(delivery, "courier");
  const { sendMessageToUserId } = require("../socket");
  sendMessageToUserId(delivery.sender?._id, { event: "delivery-confirmed", data: safe });
  sendMessageToUserId(delivery.courier?._id, { event: "delivery-confirmed", data: safe });
  return safe;
}

async function verifyPickup({ deliveryId, courier, code }) {
  const codeResult = await deliveriesRepository.recordCodeFailure({
    id: deliveryId,
    courierId: courier._id,
    status: "accepted",
    codeField: "pickupCode",
    attemptsField: "pickupCodeAttempts",
    code,
  });
  if (codeResult.kind === "unavailable") {
    const error = new Error("Accepted delivery not found");
    error.code = "DELIVERY_UNAVAILABLE";
    throw error;
  }
  if (codeResult.kind === "exceeded") {
    const error = new Error("Pickup code attempt limit reached");
    error.code = "DELIVERY_CODE_ATTEMPTS_EXCEEDED";
    throw error;
  }
  if (codeResult.kind === "invalid") {
    const error = new Error("Pickup code is invalid");
    error.code = "INVALID_PICKUP_CODE";
    throw error;
  }
  const updated = await deliveriesRepository.transitionDelivery({
    id: deliveryId,
    courierId: courier._id,
    requiredStatus: "accepted",
    nextStatus: "picked_up",
    actorId: courier._id,
  });
  if (!updated) {
    const error = new Error("Delivery state changed before pickup could be confirmed");
    error.code = "DELIVERY_STATE_CONFLICT";
    throw error;
  }
  return updated;
}

async function completeDelivery({ deliveryId, courier, code }) {
  const codeResult = await deliveriesRepository.recordCodeFailure({
    id: deliveryId,
    courierId: courier._id,
    status: "picked_up",
    codeField: "handoffCode",
    attemptsField: "handoffCodeAttempts",
    code,
  });
  if (codeResult.kind === "unavailable") {
    const error = new Error("Picked-up delivery not found");
    error.code = "DELIVERY_UNAVAILABLE";
    throw error;
  }
  if (codeResult.kind === "exceeded") {
    const error = new Error("Recipient code attempt limit reached");
    error.code = "DELIVERY_CODE_ATTEMPTS_EXCEEDED";
    throw error;
  }
  if (codeResult.kind === "invalid") {
    const error = new Error("Recipient handoff code is invalid");
    error.code = "INVALID_HANDOFF_CODE";
    throw error;
  }
  const updated = await deliveriesRepository.transitionDelivery({
    id: deliveryId,
    courierId: courier._id,
    requiredStatus: "picked_up",
    nextStatus: "delivered",
    dataPatch: {
      paymentStatus: "reported_cash",
      deliveredAt: new Date().toISOString(),
    },
    actorId: courier._id,
  });
  if (!updated) {
    const error = new Error("Delivery state changed before handoff could be confirmed");
    error.code = "DELIVERY_STATE_CONFLICT";
    throw error;
  }
  const { sendMessageToUserId } = require("../socket");
  const safe = serializeDelivery(updated, "courier");
  sendMessageToUserId(updated.sender?._id, { event: "delivery-completed", data: safe });
  return safe;
}

async function reportFailedDelivery({ deliveryId, courier, reason }) {
  const supportOpenedAt = new Date();
  const updated = await deliveriesRepository.transitionDelivery({
    id: deliveryId,
    courierId: courier._id,
    requiredStatus: "picked_up",
    nextStatus: "failed",
    dataPatch: {
      failureReason: reason,
      supportStatus: "open",
      supportOpenedAt: supportOpenedAt.toISOString(),
    },
    actorId: courier._id,
  });
  if (!updated) {
    const error = new Error("Only a picked-up delivery can be reported failed");
    error.code = "DELIVERY_STATE_CONFLICT";
    throw error;
  }
  const { sendMessageToUserId } = require("../socket");
  sendMessageToUserId(updated.sender?._id, {
    event: "delivery-failed",
    data: serializeDelivery(updated, "sender"),
  });
  return serializeDelivery(updated, "courier");
}

async function retryDispatch({ deliveryId, sender }) {
  const delivery = await deliveriesRepository.retryableDelivery(deliveryId, sender);
  if (!delivery) {
    const error = new Error("Delivery is not waiting for a courier offer");
    error.code = "DELIVERY_UNAVAILABLE";
    throw error;
  }
  const offersSent = await dispatchToCouriers(delivery);
  return { offersSent };
}

async function declineDelivery({ deliveryId, courier }) {
  const delivery = await deliveriesRepository.declineDeliveryOffer(
    deliveryId,
    courier._id
  );
  if (!delivery) {
    const error = new Error("Delivery offer is no longer available");
    error.code = "DELIVERY_UNAVAILABLE";
    throw error;
  }
  if (!delivery.dispatchExpiresAt || delivery.dispatchExpiresAt <= new Date()) {
    await dispatchToCouriers(delivery);
  }
  return { declined: true };
}

async function cancelDelivery({ deliveryId, sender }) {
  const updated = await deliveriesRepository.cancelDeliveryRecord(
    deliveryId,
    sender
  );
  if (!updated) {
    const error = new Error("Delivery cannot be cancelled at its current stage");
    error.code = "DELIVERY_STATE_CONFLICT";
    throw error;
  }
  if (updated.courier) {
    const { sendMessageToUserId } = require("../socket");
    sendMessageToUserId(updated.courier?._id, {
      event: "delivery-cancelled",
      data: { _id: updated._id, status: updated.status },
    });
  }
  return serializeDelivery(updated, "sender");
}

module.exports = {
  DELIVERY_TERMS_VERSION,
  DELIVERY_TERMS_TEXT,
  getDeliveryConfig,
  getQuote,
  createDelivery,
  dispatchToCouriers,
  acceptDelivery,
  verifyPickup,
  completeDelivery,
  reportFailedDelivery,
  retryDispatch,
  declineDelivery,
  cancelDelivery,
  serializeDelivery,
};

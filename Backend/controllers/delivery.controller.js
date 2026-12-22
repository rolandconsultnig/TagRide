const { validationResult } = require("express-validator");
const deliveryService = require("../services/delivery.service");
const { findDeliveryHistory } = require("../repositories/deliveries.repository");
const { sendSuccess, sendError } = require("../utils/response.util");

function validationError(res, req) {
  const errors = validationResult(req);
  if (errors.isEmpty()) return false;
  sendError(res, "Validation failed", 400, "VALIDATION_ERROR", errors.array());
  return true;
}

function respondError(res, error) {
  const statusByCode = {
    DELIVERY_PRICING_UNAVAILABLE: 503,
    DELIVERY_CONFIGURATION_INVALID: 503,
    DELIVERY_UNAVAILABLE: 409,
    DELIVERY_STATE_CONFLICT: 409,
    DELIVERY_QUOTE_CHANGED: 409,
    IDEMPOTENCY_KEY_CONFLICT: 409,
    COURIER_NOT_APPROVED: 403,
    COURIER_NOT_ELIGIBLE: 403,
    DELIVERY_OUTSIDE_SERVICE_AREA: 422,
    DELIVERY_CODE_ATTEMPTS_EXCEEDED: 429,
  };
  const status = statusByCode[error.code] || 400;
  return sendError(res, error.message, status, error.code || "DELIVERY_REQUEST_FAILED", error.quote);
}

exports.quote = async (req, res) => {
  if (validationError(res, req)) return;
  try {
    const quote = await deliveryService.getQuote({
      pickup: req.body.pickup,
      destination: req.body.destination,
      category: req.body.parcel.category,
      weightKg: req.body.parcel.weightKg,
    });
    return sendSuccess(res, { quote }, 200);
  } catch (error) {
    return respondError(res, error);
  }
};

exports.create = async (req, res) => {
  if (validationError(res, req)) return;
  try {
    const result = await deliveryService.createDelivery({
      sender: req.user._id,
      pickup: req.body.pickup,
      destination: req.body.destination,
      recipient: req.body.recipient,
      parcel: req.body.parcel,
      termsVersion: req.body.termsVersion,
      expectedFare: req.body.expectedFare,
      idempotencyKey: req.get("Idempotency-Key"),
    });
    const status = result.replayed ? 200 : 201;
    return sendSuccess(
      res,
      result,
      status,
      result.offersSent
        ? "Delivery requested; courier offers sent"
        : "Delivery requested; waiting for an approved courier"
    );
  } catch (error) {
    return respondError(res, error);
  }
};

exports.mine = async (req, res) => {
  const isCourier = req.userType === "driver";
  const accountId = isCourier ? req.driver._id : req.user._id;
  try {
    const deliveries = await findDeliveryHistory(req.userType, accountId);
    return sendSuccess(
      res,
      {
        deliveries: deliveries.map((delivery) =>
          deliveryService.serializeDelivery(delivery, isCourier ? "courier" : "sender")
        ),
      },
      200
    );
  } catch (error) {
    console.error("Could not load delivery history:", error.message);
    return sendError(res, "Could not load delivery history", 500, "DELIVERY_HISTORY_FAILED");
  }
};

exports.accept = async (req, res) => {
  if (validationError(res, req)) return;
  try {
    const delivery = await deliveryService.acceptDelivery({
      deliveryId: req.params.id,
      courier: req.driver,
    });
    return sendSuccess(res, { delivery }, 200, "Delivery accepted");
  } catch (error) {
    return respondError(res, error);
  }
};

exports.decline = async (req, res) => {
  if (validationError(res, req)) return;
  try {
    const result = await deliveryService.declineDelivery({
      deliveryId: req.params.id,
      courier: req.driver,
    });
    return sendSuccess(res, result, 200, "Delivery offer declined");
  } catch (error) {
    return respondError(res, error);
  }
};

exports.retryDispatch = async (req, res) => {
  if (validationError(res, req)) return;
  try {
    const result = await deliveryService.retryDispatch({
      deliveryId: req.params.id,
      sender: req.user._id,
    });
    return sendSuccess(
      res,
      result,
      202,
      result.offersSent
        ? "New courier offers sent"
        : "No new approved couriers are currently available"
    );
  } catch (error) {
    return respondError(res, error);
  }
};

exports.pickup = async (req, res) => {
  if (validationError(res, req)) return;
  try {
    const delivery = await deliveryService.verifyPickup({
      deliveryId: req.params.id,
      courier: req.driver,
      code: req.body.code,
    });
    return sendSuccess(res, { delivery }, 200, "Pickup confirmed");
  } catch (error) {
    return respondError(res, error);
  }
};

exports.complete = async (req, res) => {
  if (validationError(res, req)) return;
  try {
    const delivery = await deliveryService.completeDelivery({
      deliveryId: req.params.id,
      courier: req.driver,
      code: req.body.code,
    });
    return sendSuccess(res, { delivery }, 200, "Recipient handoff confirmed");
  } catch (error) {
    return respondError(res, error);
  }
};

exports.fail = async (req, res) => {
  if (validationError(res, req)) return;
  try {
    const delivery = await deliveryService.reportFailedDelivery({
      deliveryId: req.params.id,
      courier: req.driver,
      reason: req.body.reason,
    });
    return sendSuccess(
      res,
      { delivery },
      202,
      "Delivery marked failed; support resolution is required"
    );
  } catch (error) {
    return respondError(res, error);
  }
};

exports.cancel = async (req, res) => {
  if (validationError(res, req)) return;
  try {
    const delivery = await deliveryService.cancelDelivery({
      deliveryId: req.params.id,
      sender: req.user._id,
    });
    return sendSuccess(res, { delivery }, 200, "Delivery cancelled");
  } catch (error) {
    return respondError(res, error);
  }
};


const asyncHandler = require("express-async-handler");
const { validationResult } = require("express-validator");
const {
  createTicket,
  listTicketsForRequester,
} = require("../repositories/support.repository");
const { sendSuccess, sendError } = require("../utils/response.util");

const CATEGORIES = [
  "cancellation",
  "no_show",
  "lost_item",
  "fare_dispute",
  "account",
  "safety",
  "incident",
  "other",
];

function requester(req) {
  if (req.userType === "driver") return { type: "driver", id: req.driver._id };
  return { type: "user", id: req.user._id };
}

module.exports.createSupportTicket = asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return sendError(res, "Validation failed", 400, "VALIDATION_ERROR", errors.array());
  }

  const { category, subject, message, relatedRideId, relatedDeliveryId } = req.body;
  if (!CATEGORIES.includes(category)) {
    return sendError(res, "Unsupported support category", 400, "INVALID_CATEGORY");
  }

  const { type, id } = requester(req);
  const ticket = await createTicket({
    requesterType: type,
    requesterId: id,
    category,
    subject: subject.trim(),
    message: message.trim(),
    relatedRideId: relatedRideId || null,
    relatedDeliveryId: relatedDeliveryId || null,
  });

  return sendSuccess(res, { ticket }, 201, "Support request submitted");
});

module.exports.listMyTickets = asyncHandler(async (req, res) => {
  const { type, id } = requester(req);
  const tickets = await listTicketsForRequester(type, id);
  return sendSuccess(res, { tickets }, 200);
});

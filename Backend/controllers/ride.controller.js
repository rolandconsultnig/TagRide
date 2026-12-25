const jwt = require("jsonwebtoken");
const { createSafetyAlert } = require("../repositories/office-portal.repository");
const rideService = require("../services/ride.service");
const { validationResult } = require("express-validator");
const mapService = require("../services/map.service");
const dispatchService = require("../services/dispatch.service");
const { broadcastToOffice, sendMessageToUserId } = require("../socket");
const pushService = require("../services/push.service");
const {
  appendRideMessage,
  approveLongPickupFee,
  cancelRideByDriver,
  cancelRideByUser,
  findPendingRidesForVehicle,
  findRideById,
  findRideWithParticipants,
  markDriverArrived,
  submitRideRating,
} = require("../repositories/rides.repository");
const { sendSuccess, sendError } = require("../utils/response.util");

function publicParticipant(participant, includeVehicle = false) {
  if (!participant?.fullname) return participant;
  const safe = {
    _id: participant._id,
    fullname: participant.fullname,
    phone: participant.phone,
    rating: participant.rating,
  };
  if (includeVehicle) {
    safe.vehicle = participant.vehicle;
  }
  return safe;
}

function withoutOtp(ride) {
  if (!ride) return ride;
  const plain = typeof ride.toObject === "function" ? ride.toObject() : { ...ride };
  delete plain.otp;
  delete plain.paymentID;
  delete plain.orderId;
  delete plain.signature;
  delete plain.messages;
  plain.user = publicParticipant(ride.user);
  plain.driver = publicParticipant(ride.driver || ride.captain, true);
  if (plain.captain !== undefined) {
    plain.captain = plain.driver;
  }
  return plain;
}

module.exports.withoutOtp = withoutOtp;

module.exports.chatDetails = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return sendError(res, "Validation failed", 400, "VALIDATION_ERROR", errors.array());
  }

  const { id } = req.params;
  try {
    const ride = await findRideWithParticipants(id);

    if (!ride) {
      return sendError(res, "Ride not found", 404, "RIDE_NOT_FOUND");
    }

    const requesterId = String(req.user?._id || req.driver?._id || "");
    const isUser =
      req.userType === "user" && String(ride.user?._id) === requesterId;
    const isDriver =
      req.userType === "driver" &&
      ride.driver &&
      String(ride.driver._id) === requesterId;

    if (!isUser && !isDriver) {
      return sendError(
        res,
        "You are not a participant in this ride",
        403,
        "FORBIDDEN"
      );
    }

    const response = {
      user: {
        fullname: ride.user?.fullname,
        phone: ride.user?.phone,
        _id: ride.user?._id,
      },
      driver: {
        fullname: ride.driver?.fullname,
        phone: ride.driver?.phone,
        _id: ride.driver?._id,
      },
      captain: {
        fullname: ride.driver?.fullname,
        phone: ride.driver?.phone,
        _id: ride.driver?._id,
      },
      messages: Array.isArray(ride.messages) ? ride.messages : [],
    };

    return sendSuccess(res, response, 200);
  } catch (error) {
    console.error(error);
    return sendError(res, "Server error", 500, "INTERNAL_SERVER_ERROR");
  }
};

module.exports.sendChatMessage = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return sendError(res, "Validation failed", 400, "VALIDATION_ERROR", errors.array());
  }

  const { rideId, msg, time } = req.body;
  try {
    const ride = await findRideById(rideId);
    if (!ride) {
      return sendError(res, "Ride not found", 404, "RIDE_NOT_FOUND");
    }

    const requesterId = String(req.user?._id || req.driver?._id || "");
    const senderRole = req.userType === "driver" ? "driver" : "user";
    const isUser = senderRole === "user" && String(ride.user) === requesterId;
    const isDriver =
      senderRole === "driver" && ride.driver && String(ride.driver) === requesterId;

    if (!isUser && !isDriver) {
      return sendError(
        res,
        "You are not a participant in this ride",
        403,
        "FORBIDDEN"
      );
    }

    const cleanMsg = String(msg || "").trim().slice(0, 1000);
    if (!cleanMsg) {
      return sendError(res, "Message cannot be empty", 400, "VALIDATION_ERROR");
    }

    const cleanTime =
      typeof time === "string" && time.trim()
        ? time.trim().slice(0, 20)
        : new Date().toLocaleTimeString("en-NG", {
            hour: "2-digit",
            minute: "2-digit",
            timeZone: "Africa/Lagos",
          });

    const entry = {
      msg: cleanMsg,
      by: senderRole,
      time: cleanTime,
      timestamp: new Date().toISOString(),
    };

    await appendRideMessage(rideId, entry);

    const recipientId = senderRole === "user" ? ride.driver : ride.user;
    if (recipientId) {
      sendMessageToUserId(recipientId, {
        event: "receiveMessage",
        data: { rideId: String(rideId), msg: cleanMsg, by: senderRole, time: cleanTime },
      });
    }

    return sendSuccess(res, { message: entry }, 201, "Message sent");
  } catch (error) {
    console.error("Failed to send chat message:", error);
    return sendError(res, "Could not send message", 500, "CHAT_SEND_FAILED");
  }
};

module.exports.createRide = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return sendError(res, "Validation failed", 400, "VALIDATION_ERROR", errors.array());
  }

  const {
    pickup,
    pickupLat,
    pickupLng,
    destination,
    vehicleType,
    paymentMethod,
    promoCode,
    scheduledAt,
  } = req.body;

  try {
    const ride = await rideService.createRide({
      user: req.user._id,
      pickup,
      pickupLat,
      pickupLng,
      destination,
      vehicleType,
      paymentMethod,
      promoCode,
      scheduledAt,
    });

    // Only dispatch immediately if not scheduled for the future
    const isFutureScheduled =
      scheduledAt && new Date(scheduledAt).getTime() > Date.now() + 5 * 60_000;
    if (!isFutureScheduled) {
      dispatchService
        .dispatchRide(ride._id)
        .catch((error) => console.error("Initial dispatch failed:", error.message));
    }

    const populated = (await findRideWithParticipants(ride._id)) || ride;
    broadcastToOffice("office:sync", {
      kind: "ride",
      action: "created",
      rideId: String(ride._id),
      status: ride.status,
      updatedAt: new Date().toISOString(),
    });
    const safeCreated = {
      ...withoutOtp(populated),
      otp: ride.otp,
    };
    return sendSuccess(res, safeCreated, 201, "Ride created successfully");
  } catch (err) {
    const statusCode = err.code === "UNSUPPORTED_RIDE_VEHICLE" ? 400 : 500;
    return sendError(
      res,
      err.message,
      statusCode,
      err.code || "RIDE_CREATION_FAILED"
    );
  }
};

module.exports.getFare = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return sendError(res, "Validation failed", 400, "VALIDATION_ERROR", errors.array());
  }

  const { pickup, destination } = req.query;

  try {
    const { fare, breakdown, distanceTime, polyline } = await rideService.getFare(
      pickup,
      destination
    );
    return sendSuccess(res, { fare, breakdown, distanceTime, polyline }, 200);
  } catch (err) {
    return sendError(res, err.message, 500, "FARE_CALCULATION_FAILED");
  }
};

module.exports.confirmRide = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return sendError(res, "Validation failed", 400, "VALIDATION_ERROR", errors.array());
  }

  const { rideId } = req.body;

  try {
    const rideDetails = await findRideById(rideId);

    if (!rideDetails) {
      return sendError(res, "Ride not found.", 404, "RIDE_NOT_FOUND");
    }

    switch (rideDetails.status) {
      case "accepted":
        return sendError(
          res,
          "The ride is accepted by another driver before you. Better luck next time.",
          400,
          "RIDE_ALREADY_ACCEPTED"
        );

      case "ongoing":
        return sendError(
          res,
          "The ride is currently ongoing with another driver.",
          400,
          "RIDE_ONGOING"
        );

      case "completed":
        return sendError(
          res,
          "The ride has already been completed.",
          400,
          "RIDE_COMPLETED"
        );

      case "cancelled":
        return sendError(
          res,
          "The ride has been cancelled.",
          400,
          "RIDE_CANCELLED"
        );

      default:
        break;
    }

    const ride = await rideService.confirmRide({
      rideId,
      driver: req.driver,
    });

    const riderPayload = {
      ...withoutOtp(ride),
      otp: ride.otp,
    };
    sendMessageToUserId(ride.user._id || ride.user, {
      event: "ride-confirmed",
      data: riderPayload,
    });
    const riderTokens = Array.isArray(ride.user?.fcmTokens)
      ? ride.user.fcmTokens
      : [];
    if (riderTokens.length) {
      pushService.sendPushNotification({
        tokens: riderTokens,
        title: "Driver found",
        body: "A driver has accepted your ride.",
        data: { type: "ride_confirmed", rideId: String(ride._id) },
      }).catch((error) => console.warn(`Rider FCM delivery failed: ${error.message}`));
    }

    await dispatchService.markRideAccepted(rideId, ride.driver?._id);
    broadcastToOffice("office:sync", {
      kind: "ride",
      action: "accepted",
      rideId: String(ride._id),
      driverId: ride.driver?._id ? String(ride.driver._id) : null,
      status: "accepted",
      updatedAt: new Date().toISOString(),
    });

    return sendSuccess(res, withoutOtp(ride), 200, "Ride confirmed successfully");
  } catch (err) {
    if (err.message === "This ride is no longer available") {
      return sendError(res, err.message, 409, "RIDE_UNAVAILABLE");
    }
    if (
      err.code === "DRIVER_NOT_ACTIVE" ||
      err.code === "DRIVER_WALLET_LIMIT" ||
      err.code === "DRIVER_NOT_ELIGIBLE"
    ) {
      return sendError(res, err.message, 403, err.code);
    }
    return sendError(res, err.message, 500, "RIDE_CONFIRM_FAILED");
  }
};

module.exports.startRide = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return sendError(res, "Validation failed", 400, "VALIDATION_ERROR", errors.array());
  }

  const rideId = req.body?.rideId || req.query?.rideId;
  const otp = req.body?.otp || req.query?.otp;

  try {
    const ride = await rideService.startRide({
      rideId,
      otp,
      driver: req.driver,
    });

    sendMessageToUserId(ride.user._id || ride.user, {
      event: "ride-started",
      data: withoutOtp(ride),
    });

    await dispatchService.clearDispatchState(rideId);
    broadcastToOffice("office:sync", {
      kind: "ride",
      action: "started",
      rideId: String(ride._id),
      status: "ongoing",
      updatedAt: new Date().toISOString(),
    });

    return sendSuccess(res, withoutOtp(ride), 200, "Ride started successfully");
  } catch (err) {
    if (err.code === "RIDE_STATE_CONFLICT") {
      return sendError(res, err.message, 409, err.code);
    }
    return sendError(res, err.message, 500, "RIDE_START_FAILED");
  }
};

module.exports.endRide = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return sendError(res, "Validation failed", 400, "VALIDATION_ERROR", errors.array());
  }

  const { rideId } = req.body;

  try {
    const ride = await rideService.endRide({ rideId, driver: req.driver });

    sendMessageToUserId(ride.user._id || ride.user, {
      event: "ride-ended",
      data: withoutOtp(ride),
    });

    await dispatchService.clearDispatchState(rideId);
    broadcastToOffice("office:sync", {
      kind: "ride",
      action: "completed",
      rideId: String(ride._id),
      status: "completed",
      fare: ride.fare,
      updatedAt: new Date().toISOString(),
    });

    return sendSuccess(res, withoutOtp(ride), 200, "Ride ended successfully");
  } catch (err) {
    if (err.code === "CARD_PAYMENT_UNAVAILABLE") {
      return sendError(res, err.message, 409, err.code);
    }
    return sendError(res, err.message, 500, "RIDE_END_FAILED");
  }
};

module.exports.cancelRide = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return sendError(res, "Validation failed", 400, "VALIDATION_ERROR", errors.array());
  }

  const { rideId } = req.body;

  try {
    const ride = await cancelRideByUser(rideId, req.user._id);

    if (!ride) {
      // Idempotent handling: if this user's own ride is already cancelled (e.g. dispatch timeout
      // or driver cancelled first), return 200 OK instead of trapping the app in a 404 cancel loop.
      const existing = await findRideById(rideId);
      if (existing && String(existing.user) === String(req.user._id)) {
        if (existing.status === "cancelled") {
          await dispatchService.clearDispatchState(rideId).catch(() => {});
          const populatedExisting = (await findRideWithParticipants(existing._id)) || existing;
          return sendSuccess(res, withoutOtp(populatedExisting), 200, "Ride is already cancelled");
        }
        if (existing.status === "ongoing") {
          return sendError(
            res,
            "Trip is already in progress. Ask your driver to end the trip.",
            409,
            "RIDE_IN_PROGRESS"
          );
        }
        if (existing.status === "completed") {
          return sendError(
            res,
            "This trip has already been completed",
            409,
            "RIDE_ALREADY_COMPLETED"
          );
        }
      }
      return sendError(
        res,
        "Ride not found or can no longer be cancelled",
        404,
        "RIDE_NOT_FOUND"
      );
    }

    await dispatchService.clearDispatchState(rideId);

    if (ride.driver) {
      sendMessageToUserId(ride.driver, {
        event: "ride-cancelled",
        data: { _id: ride._id, status: ride.status },
      });
    }

    try {
      const pickupCoordinates = await mapService.getAddressCoordinate(
        ride.pickup
      );
      const driversInRadius = await mapService.getDriversInTheRadius(
        pickupCoordinates.ltd,
        pickupCoordinates.lng,
        4,
        ride.vehicle
      );

      driversInRadius.forEach((driver) => {
        sendMessageToUserId(driver._id, {
          event: "ride-cancelled",
          data: ride,
        });
      });
    } catch (notifyError) {
      console.error(
        "Failed to notify drivers about cancellation:",
        notifyError.message
      );
    }

    const populated = (await findRideWithParticipants(ride._id)) || ride;
    broadcastToOffice("office:sync", {
      kind: "ride",
      action: "cancelled",
      rideId: String(ride._id),
      status: "cancelled",
      updatedAt: new Date().toISOString(),
    });
    return sendSuccess(res, withoutOtp(populated), 200, "Ride cancelled successfully");
  } catch (err) {
    return sendError(res, err.message, 500, "RIDE_CANCEL_FAILED");
  }
};

module.exports.rateRide = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return sendError(res, "Validation failed", 400, "VALIDATION_ERROR", errors.array());
  }

  const { rideId, rating, review } = req.body;
  const numRating = Number(rating);

  try {
    const requesterId = String(req.user?._id || req.driver?._id || "");
    const result = await submitRideRating({
      rideId,
      userId: requesterId,
      userType: req.userType,
      rating: numRating,
      review: review || "",
    });
    if (result.error === "RIDE_NOT_FOUND") {
      return sendError(res, "Ride not found", 404, "RIDE_NOT_FOUND");
    }
    if (result.error === "RIDE_NOT_COMPLETED") {
      return sendError(res, "Only completed rides can be rated", 400, "RIDE_NOT_COMPLETED");
    }
    if (result.error === "FORBIDDEN") {
      return sendError(res, "You are not an authorized participant in this ride", 403, "FORBIDDEN");
    }
    if (result.error === "ALREADY_RATED") {
      return sendError(res, "Ride has already been rated", 400, "ALREADY_RATED");
    }

    return sendSuccess(
      res,
      { ride: result.ride },
      200,
      "Rating submitted successfully"
    );
  } catch (err) {
    return sendError(res, err.message, 500, "RATING_FAILED");
  }
};

module.exports.triggerSos = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return sendError(res, "Validation failed", 400, "VALIDATION_ERROR", errors.array());
  }

  const { rideId, location } = req.body;

  try {
    const ride = await findRideById(rideId);
    if (!ride) {
      return sendError(res, "Ride not found", 404, "RIDE_NOT_FOUND");
    }

    const requesterId = String(req.user?._id || req.driver?._id || "");
    const isParticipant =
      (ride.user && String(ride.user) === requesterId) ||
      (ride.driver && String(ride.driver) === requesterId);

    if (!isParticipant) {
      return sendError(
        res,
        "You are not a participant in this ride",
        403,
        "FORBIDDEN"
      );
    }

    const alertData = {
      rideId: ride._id,
      triggeredBy: req.userType,
      triggeredById: requesterId,
      location: location || null,
      timestamp: new Date(),
    };

    if (ride.user) {
      sendMessageToUserId(ride.user._id || ride.user, {
        event: "sos-alert",
        data: alertData,
      });
    }
    if (ride.driver) {
      sendMessageToUserId(ride.driver._id || ride.driver, {
        event: "sos-alert",
        data: alertData,
      });
    }

    let persistedAlert = null;
    try {
      persistedAlert = await createSafetyAlert({
        alertType: "sos",
        severity: "critical",
        serviceType: "ride",
        rideId: String(ride._id),
        userId: ride.user ? String(ride.user._id || ride.user) : null,
        driverId: ride.driver ? String(ride.driver._id || ride.driver) : null,
        lat: location?.lat ?? location?.ltd ?? null,
        lng: location?.lng ?? null,
        locationText: location?.address || ride.pickup || "",
        description: `SOS triggered by ${req.userType} (${requesterId}) during ride ${ride._id}`,
        metadata: alertData,
      });
    } catch {
      // Do not fail SOS acknowledgement if safety table is unreachable
    }

    broadcastToOffice("office:sos", {
      alertId: persistedAlert?.id || null,
      rideId: String(ride._id),
      triggeredBy: req.userType,
      location: location || null,
      pickup: ride.pickup || "",
      createdAt: new Date().toISOString(),
    });
    broadcastToOffice("office:sync", {
      kind: "sos",
      rideId: String(ride._id),
      updatedAt: new Date().toISOString(),
    });

    return sendSuccess(
      res,
      {
        alert: alertData,
        safetyAlertId: persistedAlert?.id || null,
      },
      202,
      persistedAlert
        ? "SOS logged with TagRide Safety Operations and sent to ride participants"
        : "SOS event submitted to ride participants"
    );
  } catch (err) {
    return sendError(res, err.message, 500, "SOS_TRIGGER_FAILED");
  }
};

module.exports.createShareLink = async (req, res) => {
  const { rideId } = req.body;
  if (!rideId) {
    return sendError(res, "rideId is required", 400, "VALIDATION_ERROR");
  }
  try {
    const ride = await findRideById(rideId);
    if (!ride) return sendError(res, "Ride not found", 404, "RIDE_NOT_FOUND");
    const requesterId = String(req.user?._id || req.driver?._id || "");
    const isParticipant =
      String(ride.user) === requesterId || String(ride.driver) === requesterId;
    if (!isParticipant) {
      return sendError(res, "Not authorized to share this ride", 403, "FORBIDDEN");
    }
    const shareToken = jwt.sign(
      { rideId: String(ride._id), scope: "trip_share" },
      process.env.JWT_SECRET,
      { expiresIn: "12h" }
    );
    const publicBase = (process.env.CLIENT_URL || "").split(",")[0].trim();
    return sendSuccess(
      res,
      {
        shareToken,
        shareUrl: publicBase ? `${publicBase}/trip-share/${shareToken}` : `/ride/share/${shareToken}`,
      },
      200,
      "Trip sharing link generated"
    );
  } catch (err) {
    return sendError(res, err.message, 500, "TRIP_SHARE_FAILED");
  }
};

module.exports.getSharedTrip = async (req, res) => {
  try {
    const payload = jwt.verify(req.params.token, process.env.JWT_SECRET);
    if (payload.scope !== "trip_share" || !payload.rideId) {
      return sendError(res, "Invalid trip share link", 400, "INVALID_SHARE_TOKEN");
    }
    const ride = await findRideWithParticipants(payload.rideId);
    if (!ride) return sendError(res, "Ride not found", 404, "RIDE_NOT_FOUND");
    return sendSuccess(res, {
      trip: {
        id: ride._id,
        status: ride.status,
        pickup: ride.pickup,
        destination: ride.destination,
        vehicle: ride.vehicle,
        driver: ride.driver
          ? {
              name: `${ride.driver.fullname?.firstname || ""} ${ride.driver.fullname?.lastname || ""}`.trim(),
              vehicle: ride.driver.vehicle || null,
            }
          : null,
        updatedAt: ride.updatedAt || ride.createdAt,
      },
    });
  } catch {
    return sendError(res, "Trip share link expired or invalid", 401, "INVALID_SHARE_TOKEN");
  }
};

module.exports.listPendingRides = async (req, res) => {
  try {
    const vehicleType = req.driver?.vehicle?.type || "car";
    const rides = await findPendingRidesForVehicle(vehicleType, 30, req.driver._id);
    return sendSuccess(res, { rides }, 200);
  } catch (err) {
    return sendError(res, err.message || "Could not load pending rides", 500, "PENDING_RIDES_FAILED");
  }
};

module.exports.declineRide = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return sendError(res, "Validation failed", 400, "VALIDATION_ERROR", errors.array());
  }
  const { rideId } = req.body;
  try {
    const result = await dispatchService.recordDecline(rideId, req.driver._id);
    broadcastToOffice("office:sync", {
      kind: "ride",
      action: "driver_declined_reassigned",
      rideId: String(rideId),
      updatedAt: new Date().toISOString(),
    });
    return sendSuccess(
      res,
      {
        declined: true,
        reassigned: (result.dispatched || 0) > 0,
        awaitingRiderLongPickupApproval: Boolean(result.awaitingRiderLongPickupApproval),
      },
      200,
      result.dispatched > 0
        ? "Trip declined and reassigned to the next closest driver"
        : "Trip declined"
    );
  } catch (err) {
    return sendError(res, err.message || "Could not decline ride", 500, "RIDE_DECLINE_FAILED");
  }
};

module.exports.respondLongPickupFee = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return sendError(res, "Validation failed", 400, "VALIDATION_ERROR", errors.array());
  }
  const { rideId, accept } = req.body;
  try {
    const existing = await findRideById(rideId);
    if (!existing || String(existing.user) !== String(req.user._id)) {
      return sendError(res, "Pending ride not found", 404, "RIDE_NOT_FOUND");
    }
    if (existing.status !== "pending") {
      return sendError(res, "This ride is no longer awaiting pickup approval", 409, "RIDE_STATE_CONFLICT");
    }

    if (accept === true) {
      const extraFee = Number(existing.longPickupFeeNgn || dispatchService.LONG_PICKUP_EXTRA_FEE_NGN);
      const updated = await approveLongPickupFee(rideId, req.user._id, extraFee);
      if (!updated) {
        const refreshed = await findRideWithParticipants(rideId);
        return sendSuccess(
          res,
          { ride: withoutOtp(refreshed || existing), approved: true },
          200,
          "Extra ₦1,000 long-pickup fee already approved"
        );
      }

      // Immediately notify the closest driver now that rider accepted the +₦1,000 fee
      const dispatchResult = await dispatchService.dispatchRide(rideId, { force: true });
      const populated = (await findRideWithParticipants(rideId)) || updated;
      broadcastToOffice("office:sync", {
        kind: "ride",
        action: "long_pickup_approved",
        rideId: String(rideId),
        fare: populated.fare,
        updatedAt: new Date().toISOString(),
      });
      return sendSuccess(
        res,
        {
          ride: { ...withoutOtp(populated), otp: populated.otp },
          approved: true,
          driverNotified: (dispatchResult.dispatched || 0) > 0,
        },
        200,
        `Extra ₦${extraFee.toLocaleString()} added (New fare: ₦${Number(populated.fare || 0).toLocaleString()}). Driver has been notified!`
      );
    }

    // Rider declined the +₦1,000 long-pickup fee -> cancel the ride cleanly
    const cancelled = await cancelRideByUser(rideId, req.user._id);
    await dispatchService.clearDispatchState(rideId).catch(() => {});
    broadcastToOffice("office:sync", {
      kind: "ride",
      action: "long_pickup_declined",
      rideId: String(rideId),
      status: "cancelled",
      updatedAt: new Date().toISOString(),
    });
    return sendSuccess(
      res,
      { ride: withoutOtp(cancelled || existing), approved: false },
      200,
      "Long-pickup surcharge declined. Ride cancelled."
    );
  } catch (err) {
    return sendError(res, err.message || "Could not process long-pickup response", 500, "LONG_PICKUP_FAILED");
  }
};

module.exports.markArrived = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return sendError(res, "Validation failed", 400, "VALIDATION_ERROR", errors.array());
  }
  const { rideId } = req.body;
  try {
    const ride = await markDriverArrived(rideId, req.driver._id);
    if (!ride) {
      return sendError(res, "Active accepted ride not found", 404, "RIDE_NOT_FOUND");
    }
    const payload = withoutOtp(ride);
    const riderArrivedPayload = {
      ...payload,
      rideId: ride._id,
      otp: ride.otp,
      arrivedAt: ride.arrivedAt || new Date().toISOString(),
      message: "Your driver has arrived at pickup! Share your 6-digit PIN to begin.",
    };
    sendMessageToUserId(ride.user._id || ride.user, {
      event: "driver-arrived",
      data: riderArrivedPayload,
    });
    broadcastToOffice("office:sync", {
      kind: "ride",
      action: "driver_arrived",
      rideId: String(ride._id),
      status: ride.status,
      updatedAt: new Date().toISOString(),
    });
    return sendSuccess(res, { ride: payload }, 200, "Rider notified that you have arrived at pickup");
  } catch (err) {
    return sendError(res, err.message, 500, "ARRIVED_FAILED");
  }
};

module.exports.driverCancelRide = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return sendError(res, "Validation failed", 400, "VALIDATION_ERROR", errors.array());
  }
  const { rideId, reason } = req.body;
  try {
    const ride = await cancelRideByDriver(rideId, req.driver._id, reason);
    if (!ride) {
      const existing = await findRideById(rideId);
      if (
        existing &&
        existing.driver &&
        String(existing.driver) === String(req.driver._id) &&
        existing.status === "cancelled"
      ) {
        await dispatchService.clearDispatchState(rideId).catch(() => {});
        return sendSuccess(res, { ride: withoutOtp(existing) }, 200, "Ride is already cancelled");
      }
      return sendError(res, "Accepted ride not found or cannot be cancelled", 404, "RIDE_NOT_FOUND");
    }
    await dispatchService.clearDispatchState(rideId);
    const payload = withoutOtp(ride);
    sendMessageToUserId(ride.user._id || ride.user, {
      event: "ride-cancelled",
      data: payload,
    });
    broadcastToOffice("office:sync", {
      kind: "ride",
      action: "driver_cancelled",
      rideId: String(ride._id),
      status: "cancelled",
      updatedAt: new Date().toISOString(),
    });
    return sendSuccess(res, { ride: payload }, 200, "Ride cancelled");
  } catch (err) {
    return sendError(res, err.message, 500, "DRIVER_CANCEL_FAILED");
  }
};

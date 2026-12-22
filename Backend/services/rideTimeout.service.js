const {
  cancelRideIfStatus,
  findExpiredRides,
} = require("../repositories/rides.repository");
const mapService = require("./map.service");
const { sendMessageToUserId } = require("../socket");

const DEFAULT_TIMEOUT_MS = 2 * 60 * 1000;
const DEFAULT_SWEEP_INTERVAL_MS = 30 * 1000;
const DEFAULT_ACCEPTED_TIMEOUT_MS = 15 * 60 * 1000;
const MAX_RIDES_PER_SWEEP = 100;

let isSweeping = false;

async function notifyCancellation(ride) {
  const payload = { _id: ride._id, status: "cancelled" };

  sendMessageToUserId(ride.user?._id || ride.user, {
    event: "ride-cancelled",
    data: payload,
  });

  try {
    const coordinates = await mapService.getAddressCoordinate(ride.pickup);
    const drivers = await mapService.getDriversInTheRadius(
      coordinates.ltd,
      coordinates.lng,
      4,
      ride.vehicle
    );

    drivers.forEach((driver) => {
      sendMessageToUserId(driver._id, {
        event: "ride-cancelled",
        data: payload,
      });
    });
  } catch (error) {
    console.error(
      "Failed to notify drivers about expired ride:",
      error.message
    );
  }
}

async function sweepExpiredRides(timeoutMs) {
  if (isSweeping) return;
  isSweeping = true;

  try {
    const deadline = new Date(Date.now() - timeoutMs);
    const expiredRides = await findExpiredRides(
      "pending",
      deadline,
      "created_at",
      MAX_RIDES_PER_SWEEP
    );

    const acceptedDeadline = new Date(Date.now() - (
      Number(process.env.RIDE_ACCEPTED_TIMEOUT_MS) ||
      DEFAULT_ACCEPTED_TIMEOUT_MS
    ));
    const staleAcceptedRides = await findExpiredRides(
      "accepted",
      acceptedDeadline,
      "updated_at",
      MAX_RIDES_PER_SWEEP
    );

    for (const ride of staleAcceptedRides) {
      const cancelled = await cancelRideIfStatus(ride._id, "accepted");
      if (cancelled) await notifyCancellation(ride);
    }

    for (const ride of expiredRides) {
      const cancelled = await cancelRideIfStatus(ride._id, "pending");

      if (!cancelled) continue;

      await notifyCancellation(ride);
    }

    if (expiredRides.length > 0) {
      console.log(`Auto-cancelled ${expiredRides.length} expired ride(s)`);
    }
  } catch (error) {
    console.error("Ride timeout sweep failed:", error.message);
  } finally {
    isSweeping = false;
  }
}

function startRideTimeoutSweeper() {
  const timeoutMs =
    Number(process.env.RIDE_TIMEOUT_MS) || DEFAULT_TIMEOUT_MS;
  const sweepIntervalMs =
    Number(process.env.RIDE_SWEEP_INTERVAL_MS) || DEFAULT_SWEEP_INTERVAL_MS;

  const timer = setInterval(() => {
    sweepExpiredRides(timeoutMs);
  }, sweepIntervalMs);
  timer.unref();

  return timer;
}

module.exports = { startRideTimeoutSweeper };

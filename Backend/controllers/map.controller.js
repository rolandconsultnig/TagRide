const mapService = require("../services/map.service");
const { validationResult } = require("express-validator");
const { sendSuccess, sendError } = require("../utils/response.util");

module.exports.getCoordinates = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return sendError(res, "Validation failed", 400, "VALIDATION_ERROR", errors.array());
  }

  const { address } = req.query;

  try {
    const coordinates = await mapService.getAddressCoordinate(address);
    return sendSuccess(res, coordinates, 200);
  } catch (error) {
    return sendError(res, "Coordinates not found", 404, "COORDINATES_NOT_FOUND");
  }
};

module.exports.getDistanceTime = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return sendError(res, "Validation failed", 400, "VALIDATION_ERROR", errors.array());
    }

    const { origin, destination } = req.query;

    const distanceTime = await mapService.getDistanceTime(origin, destination);

    return sendSuccess(res, distanceTime, 200);
  } catch (err) {
    console.error(err);
    return sendError(res, "Internal server error", 500, "INTERNAL_SERVER_ERROR");
  }
};

module.exports.getRouteSteps = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return sendError(res, "Validation failed", 400, "VALIDATION_ERROR", errors.array());
    }

    const { origin, destination } = req.query;
    const route = await mapService.getRouteSteps(origin, destination);
    return sendSuccess(res, { route }, 200);
  } catch (err) {
    console.error("Route steps failed:", err.message);
    return sendError(res, "Could not calculate route directions", 500, "ROUTE_STEPS_FAILED");
  }
};

module.exports.reverseGeocode = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return sendError(res, "Validation failed", 400, "VALIDATION_ERROR", errors.array());
    }

    const { lat, lng } = req.query;
    const result = await mapService.reverseGeocode(lat, lng);
    return sendSuccess(res, result, 200);
  } catch (err) {
    console.error("Reverse geocode failed:", err.message);
    return sendError(res, "Could not resolve location address", 500, "REVERSE_GEOCODE_FAILED");
  }
};

module.exports.getAutoCompleteSuggestions = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return sendError(res, "Validation failed", 400, "VALIDATION_ERROR", errors.array());
    }

    const { input, lat, lng } = req.query;

    const suggestions = await mapService.getAutoCompleteSuggestions(input, { lat, lng });

    return sendSuccess(res, suggestions, 200);
  } catch (err) {
    console.error(err);
    return sendError(res, "Internal server error", 500, "INTERNAL_SERVER_ERROR");
  }
};

/**
 * Demand heatmap for drivers: recent ride requests aggregated into ~1km
 * grid cells. Only rides booked with coordinate pickups contribute.
 */
module.exports.getDemandHeatmap = async (req, res) => {
  try {
    const { demandHeatmap } = require("../repositories/rides.repository");
    const cells = await demandHeatmap({});
    return res.status(200).json({ success: true, data: { cells } });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: { message: "Failed to load demand data", code: "DEMAND_UNAVAILABLE" },
    });
  }
};

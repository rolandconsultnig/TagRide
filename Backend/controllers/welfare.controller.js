const welfareService = require("../services/driverWelfare.service");
const { sendSuccess, sendError } = require("../utils/response.util");

module.exports.getWelfareOverview = async (req, res) => {
  try {
    const welfare = await welfareService.getDriverWelfareOverview(req.driver._id);
    return sendSuccess(res, { welfare }, 200);
  } catch (err) {
    return sendError(res, err.message || "Could not load HMO & Insurance", err.statusCode || 500, "WELFARE_LOAD_FAILED");
  }
};

module.exports.enrollHmo = async (req, res) => {
  try {
    const welfare = await welfareService.enrollOrUpdateHmo(req.driver._id, req.body || {});
    return sendSuccess(res, { welfare }, 200, "Weekly HMO plan activated!");
  } catch (err) {
    return sendError(res, err.message || "Could not activate HMO plan", err.statusCode || 400, err.code || "HMO_ENROLL_FAILED");
  }
};

module.exports.payWeeklyHmo = async (req, res) => {
  try {
    const welfare = await welfareService.contributeWeeklyHmo(req.driver._id, req.body || {});
    return sendSuccess(res, { welfare }, 200, "Weekly HMO contribution recorded!");
  } catch (err) {
    return sendError(res, err.message || "Could not pay HMO contribution", err.statusCode || 400, err.code || "HMO_PAY_FAILED");
  }
};

module.exports.enrollOrPayInsurance = async (req, res) => {
  try {
    const welfare = await welfareService.enrollOrPayInsurance(req.driver._id, req.body || {});
    return sendSuccess(res, { welfare }, 200, "Car insurance policy updated and payment recorded!");
  } catch (err) {
    return sendError(res, err.message || "Could not process car insurance", err.statusCode || 400, err.code || "INSURANCE_FAILED");
  }
};

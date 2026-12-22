const asyncHandler = require("express-async-handler");
const { sendSuccess } = require("../utils/response.util");
const phoneVerificationService = require("../services/phoneVerification.service");

module.exports.start = asyncHandler(async (req, res) => {
  const result = await phoneVerificationService.startPhoneVerification(req.body || {});
  return sendSuccess(res, result, 200, "Verification code sent");
});

module.exports.verify = asyncHandler(async (req, res) => {
  const result = await phoneVerificationService.verifyPhoneVerification(req.body || {});
  return sendSuccess(res, result, 200, "Phone number verified");
});

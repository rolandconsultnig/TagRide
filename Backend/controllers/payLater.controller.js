const payLaterService = require("../services/payLater.service");
const { broadcastToOffice, sendMessageToUserId } = require("../socket");
const { sendSuccess, sendError } = require("../utils/response.util");

module.exports.getOverview = async (req, res) => {
  try {
    const payLater = await payLaterService.getRiderPayLaterOverview(req.user._id);
    return sendSuccess(res, { payLater }, 200);
  } catch (err) {
    return sendError(res, err.message || "Could not load Pay-Later status", err.statusCode || 500, "PAY_LATER_LOAD_FAILED");
  }
};

module.exports.apply = async (req, res) => {
  try {
    const payLater = await payLaterService.submitPayLaterApplication(req.user._id, req.body || {});
    broadcastToOffice("office:sync", { kind: "pay_later", userId: String(req.user._id), updatedAt: new Date().toISOString() });
    return sendSuccess(
      res,
      { payLater },
      201,
      "Workplace verification submitted! Once approved, you can Ride Now & Pay Later while TagRide pays your driver immediately."
    );
  } catch (err) {
    return sendError(res, err.message || "Could not submit workplace verification", err.statusCode || 400, err.code || "PAY_LATER_APPLY_FAILED");
  }
};

module.exports.repay = async (req, res) => {
  try {
    const result = await payLaterService.repayPayLaterBalance(req.user._id, req.body || {});
    return sendSuccess(
      res,
      { payLater: result.overview, repayment: result },
      200,
      `Paid ₦${result.paidAmountNgn.toLocaleString()}. Remaining Pay-Later balance: ₦${result.remainingBalanceNgn.toLocaleString()}.`
    );
  } catch (err) {
    return sendError(res, err.message || "Could not process Pay-Later repayment", err.statusCode || 400, err.code || "PAY_LATER_REPAY_FAILED");
  }
};

module.exports.officeListApplications = async (req, res) => {
  try {
    const applications = await payLaterService.listPayLaterApplications({
      status: req.query.status || "all",
      limit: req.query.limit || 50,
    });
    return sendSuccess(res, { applications }, 200);
  } catch (err) {
    return sendError(res, err.message || "Could not load Pay-Later applications", 500, "OFFICE_PAY_LATER_LIST_FAILED");
  }
};

module.exports.officeReviewApplication = async (req, res) => {
  try {
    const profile = await payLaterService.reviewPayLaterApplication(req.params.id, {
      ...(req.body || {}),
      staffId: req.officeStaff?._id || null,
    });
    if (profile?.userId || profile?.user_id) {
      sendMessageToUserId(profile.userId || profile.user_id, {
        event: "pay-later-updated",
        data: { status: profile.status, creditLimitNgn: profile.creditLimitNgn || profile.credit_limit_ngn },
      });
    }
    broadcastToOffice("office:sync", { kind: "pay_later", profileId: String(req.params.id), updatedAt: new Date().toISOString() });
    return sendSuccess(res, { profile }, 200, `Application marked ${profile.status}`);
  } catch (err) {
    return sendError(res, err.message || "Could not review Pay-Later application", err.statusCode || 400, "OFFICE_PAY_LATER_REVIEW_FAILED");
  }
};

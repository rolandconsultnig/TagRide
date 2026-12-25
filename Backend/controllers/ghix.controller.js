const ghixService = require("../services/ghix.service");
const { broadcastToOffice } = require("../socket");
const { sendSuccess, sendError } = require("../utils/response.util");

module.exports.getOverview = async (req, res) => {
  try {
    const ghix = await ghixService.getDriverGhixOverview(req.driver._id);
    return sendSuccess(res, { ghix }, 200);
  } catch (err) {
    return sendError(
      res,
      err.message || "Could not load GHIX financing dashboard",
      err.statusCode || 500,
      err.code || "GHIX_LOAD_FAILED"
    );
  }
};

module.exports.checkGuarantor = async (req, res) => {
  const identifier = String(req.query.identifier || "").trim();
  if (!identifier) {
    return sendError(res, "Enter guarantor email or phone number", 400, "VALIDATION_ERROR");
  }
  try {
    const result = await ghixService.checkGuarantorByIdentifier(req.driver._id, identifier);
    return sendSuccess(res, { guarantor: result }, 200);
  } catch (err) {
    return sendError(
      res,
      err.message || "Could not check guarantor eligibility",
      err.statusCode || 500,
      err.code || "GHIX_CHECK_FAILED"
    );
  }
};

module.exports.requestLoan = async (req, res) => {
  try {
    const ghix = await ghixService.createGhixLoanRequest(req.driver._id, req.body || {});
    broadcastToOffice("office:sync", { kind: "ghix", driverId: String(req.driver._id), updatedAt: new Date().toISOString() });
    return sendSuccess(
      res,
      { ghix },
      201,
      "GHIX car parts request created! Waiting for your 5 guarantors to accept."
    );
  } catch (err) {
    return sendError(
      res,
      err.message || "Could not create GHIX request",
      err.statusCode || 400,
      err.code || "GHIX_REQUEST_FAILED",
      err.details
    );
  }
};

module.exports.respondGuarantee = async (req, res) => {
  try {
    const { action } = req.body || {};
    const ghix = await ghixService.respondToGuarantee(req.driver._id, req.params.id, action);
    return sendSuccess(
      res,
      { ghix },
      200,
      action === "accept"
        ? "Guarantee accepted! Thank you for backing your fellow driver."
        : "Guarantee request declined."
    );
  } catch (err) {
    return sendError(
      res,
      err.message || "Could not process guarantee response",
      err.statusCode || 400,
      err.code || "GHIX_GUARANTEE_RESPONSE_FAILED"
    );
  }
};

module.exports.replaceGuarantor = async (req, res) => {
  try {
    const { guarantorRowId, newIdentifier } = req.body || {};
    const ghix = await ghixService.replaceDeclinedGuarantor(
      req.driver._id,
      req.params.id,
      guarantorRowId,
      newIdentifier
    );
    return sendSuccess(res, { ghix }, 200, "Replacement guarantor invited!");
  } catch (err) {
    return sendError(
      res,
      err.message || "Could not replace guarantor",
      err.statusCode || 400,
      err.code || "GHIX_REPLACE_FAILED"
    );
  }
};

module.exports.repayLoan = async (req, res) => {
  try {
    const result = await ghixService.makeGhixRepayment(
      req.driver._id,
      req.params.id,
      req.body || {}
    );
    broadcastToOffice("office:sync", { kind: "ghix", driverId: String(req.driver._id), updatedAt: new Date().toISOString() });
    return sendSuccess(
      res,
      { ghix: result.overview, repayment: result },
      200,
      result.paidOff
        ? "Congratulations! Your GHIX car parts loan is fully paid off."
        : `Paid ₦${result.paidAmountNgn.toLocaleString()}. Remaining balance: ₦${result.remainingBalanceNgn.toLocaleString()}.`
    );
  } catch (err) {
    return sendError(
      res,
      err.message || "Could not process GHIX repayment",
      err.statusCode || 400,
      err.code || "GHIX_REPAYMENT_FAILED"
    );
  }
};

module.exports.payGuaranteeShare = async (req, res) => {
  try {
    const ghix = await ghixService.payGuarantorLiability(
      req.driver._id,
      req.params.id,
      req.body || {}
    );
    return sendSuccess(res, { ghix }, 200, "Guarantor liability payment recorded.");
  } catch (err) {
    return sendError(
      res,
      err.message || "Could not pay guarantor share",
      err.statusCode || 400,
      err.code || "GHIX_GUARANTOR_PAY_FAILED"
    );
  }
};

// Back Office staff endpoints
module.exports.officeListLoans = async (req, res) => {
  try {
    const loans = await ghixService.listAllGhixLoans({
      status: req.query.status || "all",
      limit: req.query.limit || 50,
    });
    return sendSuccess(res, { loans }, 200);
  } catch (err) {
    return sendError(res, err.message || "Could not load GHIX loans", 500, "OFFICE_GHIX_LIST_FAILED");
  }
};

module.exports.officeDefaultLoan = async (req, res) => {
  try {
    const result = await ghixService.triggerLoanDefault(req.params.id);
    broadcastToOffice("office:sync", { kind: "ghix", loanId: String(req.params.id), updatedAt: new Date().toISOString() });
    return sendSuccess(
      res,
      { defaultResult: result },
      200,
      "Loan marked defaulted and remaining balance split across the 5 guarantors."
    );
  } catch (err) {
    return sendError(
      res,
      err.message || "Could not trigger GHIX default recovery",
      err.statusCode || 400,
      err.code || "OFFICE_GHIX_DEFAULT_FAILED"
    );
  }
};

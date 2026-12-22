const express = require("express");
const paymentService = require("../services/payment.service");
const officePortalRepo = require("../repositories/office-portal.repository");
const { authAny } = require("../middlewares/auth.middleware");
const { sendError, sendSuccess } = require("../utils/response.util");

const router = express.Router();

router.post("/initialize", authAny, async (req, res) => {
  try {
    const account = req.user || req.driver;
    const { amountNgn, serviceType = "ride", bookingId = null, channels } = req.body || {};
    const data = await paymentService.initializeTransaction({
      email: account.email,
      amountNgn,
      channels,
      metadata: {
        accountId: String(account._id),
        userType: req.userType,
        serviceType,
        bookingId,
      },
    });
    return sendSuccess(res, { payment: data }, 200, "Payment initialized");
  } catch (err) {
    const status =
      err.code === "PAYMENT_PROVIDER_UNAVAILABLE" ? 503 : err.code === "VALIDATION_ERROR" ? 400 : 502;
    return sendError(res, err.message, status, err.code || "PAYMENT_INIT_FAILED");
  }
});

router.get("/verify/:reference", authAny, async (req, res) => {
  try {
    const verified = await paymentService.verifyTransaction(req.params.reference);
    if (verified.status === "success") {
      const amountNgn = Math.round(Number(verified.amount || 0) / 100);
      await officePortalRepo
        .createTransaction({
          reference: verified.reference,
          txType: verified.metadata?.serviceType === "wallet_topup" ? "wallet_topup" : "ride_payment",
          serviceType: verified.metadata?.serviceType || "ride",
          paymentMethod: verified.channel || "card",
          amountNgn,
          commissionNgn: Math.round(amountNgn * 0.15),
          vatNgn: Math.round(amountNgn * 0.075),
          status: "completed",
          notes: `Verified via Paystack (${verified.reference})`,
        })
        .catch(() => {});
    }
    return sendSuccess(res, { verified }, 200);
  } catch (err) {
    const status = err.code === "PAYMENT_PROVIDER_UNAVAILABLE" ? 503 : 502;
    return sendError(res, err.message, status, err.code || "PAYMENT_VERIFY_FAILED");
  }
});

router.post("/webhook/paystack", async (req, res) => {
  const signature = req.headers["x-paystack-signature"];
  if (!paymentService.verifyWebhookSignature(req.body, signature)) {
    return sendError(res, "Invalid Paystack signature", 401, "INVALID_SIGNATURE");
  }
  let event;
  try {
    event = Buffer.isBuffer(req.body)
      ? JSON.parse(req.body.toString("utf8"))
      : req.body;
  } catch {
    return sendError(res, "Invalid Paystack JSON payload", 400, "INVALID_PAYLOAD");
  }
  if (event?.event === "charge.success" && event.data?.reference) {
    const amountNgn = Math.round(Number(event.data.amount || 0) / 100);
    await officePortalRepo
      .createTransaction({
        reference: event.data.reference,
        txType: event.data.metadata?.serviceType === "wallet_topup" ? "wallet_topup" : "ride_payment",
        serviceType: event.data.metadata?.serviceType || "ride",
        paymentMethod: event.data.channel || "card",
        amountNgn,
        commissionNgn: Math.round(amountNgn * 0.15),
        vatNgn: Math.round(amountNgn * 0.075),
        status: "completed",
        notes: "Paystack webhook charge.success",
      })
      .catch(() => {});
  }
  return res.status(200).json({ received: true });
});

module.exports = router;

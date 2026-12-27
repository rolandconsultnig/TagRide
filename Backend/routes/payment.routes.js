const express = require("express");
const paymentService = require("../services/payment.service");
const dailyPassService = require("../services/dailyPass.service");
const { authAny, authDriver } = require("../middlewares/auth.middleware");
const { sendError, sendSuccess } = require("../utils/response.util");

const router = express.Router();

function escapeHtml(text) {
  return String(text || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function renderCallbackPage({ ok, title, subtitle, reference, amountNgn }) {
  const accent = ok ? "#065F46" : "#991B1B";
  const badge = ok ? "PAYMENT CONFIRMED" : "PAYMENT STATUS";
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>TagRide · ${escapeHtml(title)}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #f8fafc; color: #0f172a; margin: 0; padding: 24px; display: flex; min-height: 100vh; align-items: center; justify-content: center; }
    .card { max-width: 440px; width: 100%; background: #fff; border-radius: 20px; padding: 28px; box-shadow: 0 18px 40px rgba(15,23,42,.12); border: 1px solid #e2e8f0; text-align: center; }
    .pill { display: inline-block; padding: 6px 14px; border-radius: 999px; background: ${accent}; color: #fff; font-size: 11px; font-weight: 800; letter-spacing: .06em; }
    h1 { margin: 16px 0 8px; font-size: 22px; color: #0f172a; }
    p { margin: 0 0 14px; font-size: 14px; line-height: 1.5; color: #475569; }
    .meta { background: #f1f5f9; border-radius: 12px; padding: 12px; font-size: 12px; color: #334155; margin-bottom: 18px; word-break: break-all; }
    .btn { display: inline-block; width: 100%; box-sizing: border-box; background: #800000; color: #fff; text-decoration: none; font-weight: 700; padding: 14px 18px; border-radius: 12px; font-size: 14px; }
  </style>
</head>
<body>
  <div class="card">
    <span class="pill">${badge}</span>
    <h1>${escapeHtml(title)}</h1>
    <p>${escapeHtml(subtitle)}</p>
    <div class="meta">
      ${amountNgn ? `<strong>Amount:</strong> ₦${Number(amountNgn).toLocaleString()}<br/>` : ""}
      ${reference ? `<strong>Reference:</strong> ${escapeHtml(reference)}` : ""}
    </div>
    <a class="btn" href="/driver/home">Return to TagRide</a>
    <p style="margin-top:12px;font-size:12px;">If you opened this from the TagRide Android App, simply switch back to the app — your balance is already updated.</p>
  </div>
</body>
</html>`;
}

router.get("/config", (req, res) => {
  return sendSuccess(res, { config: paymentService.getPaymentConfig() }, 200);
});

router.post("/initialize", authAny, async (req, res) => {
  try {
    const account = req.user || req.driver;
    const {
      amountNgn: requestedAmount,
      purpose: requestedPurpose,
      serviceType = "ride",
      bookingId = null,
      channels,
      callbackUrl,
    } = req.body || {};

    const purpose = paymentService.resolvePaymentPurpose({
      purpose: requestedPurpose,
      serviceType,
    });

    let amountNgn = Number(requestedAmount);
    if (purpose === "daily_pass" && (!Number.isFinite(amountNgn) || amountNgn <= 0)) {
      const pricing = await dailyPassService.getDailyPassPricing();
      amountNgn = Number(pricing[serviceType] ?? pricing.ride ?? 6000);
    }

    const data = await paymentService.initializeTransaction({
      email: paymentService.resolvePaystackEmail(account),
      amountNgn,
      channels:
        Array.isArray(channels) && channels.length
          ? channels
          : ["bank_transfer", "card", "ussd", "bank"],
      callbackUrl,
      metadata: {
        accountId: String(account._id),
        userType: req.userType,
        purpose,
        serviceType,
        bookingId,
      },
    });

    return sendSuccess(
      res,
      {
        payment: data,
        purpose,
        amountNgn,
      },
      200,
      "Paystack checkout initialized"
    );
  } catch (err) {
    const status =
      err.code === "PAYMENT_PROVIDER_UNAVAILABLE"
        ? 503
        : err.code === "VALIDATION_ERROR"
          ? 400
          : 502;
    return sendError(res, err.message, status, err.code || "PAYMENT_INIT_FAILED");
  }
});

router.get("/verify/:reference", authAny, async (req, res) => {
  try {
    const verified = await paymentService.verifyTransaction(req.params.reference);
    let fulfillment = { fulfilled: false };
    if (verified.status === "success") {
      fulfillment = await paymentService.fulfillVerifiedTransaction(verified);
    }
    return sendSuccess(
      res,
      { verified, fulfillment },
      200,
      fulfillment.message || (verified.status === "success" ? "Payment confirmed" : `Payment status: ${verified.status}`)
    );
  } catch (err) {
    const status = err.code === "PAYMENT_PROVIDER_UNAVAILABLE" ? 503 : 502;
    return sendError(res, err.message, status, err.code || "PAYMENT_VERIFY_FAILED");
  }
});

router.get("/callback", async (req, res) => {
  const reference = String(req.query.reference || req.query.trxref || "").trim();
  if (!reference) {
    return res
      .status(400)
      .type("text/html")
      .send(
        renderCallbackPage({
          ok: false,
          title: "Missing Payment Reference",
          subtitle: "Return to the TagRide app and try verifying your payment again.",
        })
      );
  }

  try {
    const verified = await paymentService.verifyTransaction(reference);
    if (verified.status === "success") {
      const fulfillment = await paymentService.fulfillVerifiedTransaction(verified);
      return res
        .status(200)
        .type("text/html")
        .send(
          renderCallbackPage({
            ok: true,
            title: "Payment Successful!",
            subtitle: fulfillment.message || "Your TagRide account has been updated.",
            reference,
            amountNgn: fulfillment.amountNgn || Math.round(Number(verified.amount || 0) / 100),
          })
        );
    }

    return res
      .status(200)
      .type("text/html")
      .send(
        renderCallbackPage({
          ok: false,
          title: "Payment Not Completed",
          subtitle: `Paystack reported status: ${verified.status || "pending"}. If you were debited, tap Verify in TagRide.`,
          reference,
        })
      );
  } catch (err) {
    return res
      .status(200)
      .type("text/html")
      .send(
        renderCallbackPage({
          ok: false,
          title: "Could Not Verify Right Now",
          subtitle: err.message || "Return to the TagRide app and tap Verify Payment.",
          reference,
        })
      );
  }
});

router.get("/virtual-account", authDriver, async (req, res) => {
  return sendSuccess(
    res,
    {
      virtualAccount: req.driver?.virtualAccount || null,
      configured: paymentService.isPaymentConfigured(),
    },
    200
  );
});

router.post("/virtual-account", authDriver, async (req, res) => {
  try {
    const virtualAccount = await paymentService.getOrCreateDedicatedVirtualAccount(req.driver);
    return sendSuccess(
      res,
      { virtualAccount },
      200,
      "Dedicated bank transfer account ready"
    );
  } catch (err) {
    const status = err.code === "PAYMENT_PROVIDER_UNAVAILABLE" ? 503 : 400;
    return sendError(
      res,
      err.message || "Dedicated Virtual Account is not enabled on this Paystack account yet. Use Pay with Transfer checkout instead.",
      status,
      err.code || "DVA_UNAVAILABLE"
    );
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
    try {
      await paymentService.fulfillVerifiedTransaction(event.data);
    } catch (err) {
      console.error("Paystack webhook fulfillment failed:", err.message);
    }
  }

  return res.status(200).json({ received: true });
});

module.exports = router;

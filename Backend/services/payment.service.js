const crypto = require("crypto");

const PAYSTACK_BASE = "https://api.paystack.co";

function isPaymentConfigured() {
  return Boolean(process.env.PAYSTACK_SECRET_KEY && process.env.PAYSTACK_SECRET_KEY.trim().length > 10);
}

function verifyWebhookSignature(rawBody, signature) {
  if (!isPaymentConfigured() || !signature) return false;
  const payload =
    Buffer.isBuffer(rawBody)
      ? rawBody.toString("utf8")
      : typeof rawBody === "string"
        ? rawBody
        : JSON.stringify(rawBody || {});
  const expected = crypto
    .createHmac("sha512", process.env.PAYSTACK_SECRET_KEY)
    .update(payload)
    .digest("hex");
  try {
    return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(String(signature)));
  } catch {
    return false;
  }
}

async function initializeTransaction({
  email,
  amountNgn,
  reference,
  channels = ["card", "bank", "ussd", "bank_transfer"],
  metadata = {},
  callbackUrl,
}) {
  if (!isPaymentConfigured()) {
    const err = new Error("Payment provider (PAYSTACK_SECRET_KEY) is not configured");
    err.code = "PAYMENT_PROVIDER_UNAVAILABLE";
    throw err;
  }

  const amountKobo = Math.round(Number(amountNgn) * 100);
  if (!Number.isFinite(amountKobo) || amountKobo < 10000) {
    const err = new Error("Minimum NGN payment amount is ₦100");
    err.code = "VALIDATION_ERROR";
    throw err;
  }

  const res = await fetch(`${PAYSTACK_BASE}/transaction/initialize`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      email,
      amount: amountKobo,
      currency: "NGN",
      reference: reference || `TR-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`,
      channels,
      metadata,
      ...(callbackUrl ? { callback_url: callbackUrl } : {}),
    }),
  });
  const body = await res.json();
  if (!res.ok || !body.status) {
    const err = new Error(body.message || "Paystack initialization failed");
    err.code = "PAYMENT_INIT_FAILED";
    throw err;
  }
  return body.data;
}

async function verifyTransaction(reference) {
  if (!isPaymentConfigured()) {
    const err = new Error("Payment provider (PAYSTACK_SECRET_KEY) is not configured");
    err.code = "PAYMENT_PROVIDER_UNAVAILABLE";
    throw err;
  }

  const res = await fetch(`${PAYSTACK_BASE}/transaction/verify/${encodeURIComponent(reference)}`, {
    headers: {
      Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`,
    },
  });
  const body = await res.json();
  if (!res.ok || !body.status) {
    const err = new Error(body.message || "Paystack verification failed");
    err.code = "PAYMENT_VERIFY_FAILED";
    throw err;
  }
  return body.data;
}

module.exports = {
  isPaymentConfigured,
  verifyWebhookSignature,
  initializeTransaction,
  verifyTransaction,
};

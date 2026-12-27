const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("crypto");
const {
  getPaymentConfig,
  resolvePaystackEmail,
  resolvePaymentPurpose,
  verifyWebhookSignature,
} = require("../services/payment.service");

test("Paystack: synthesizes safe email for phone-only TagRide accounts", () => {
  assert.equal(
    resolvePaystackEmail({ email: "driver1@tagride.online", phone: "2348030000001" }),
    "driver1@tagride.online"
  );
  assert.equal(
    resolvePaystackEmail({ email: "", phone: "+234 803-000-0001" }),
    "2348030000001@pay.tagride.online"
  );
});

test("Paystack: resolves payment purposes cleanly including DVA transfers", () => {
  assert.equal(resolvePaymentPurpose({ purpose: "daily_pass" }, "card"), "daily_pass");
  assert.equal(resolvePaymentPurpose({ serviceType: "wallet_topup" }, "bank_transfer"), "wallet_topup");
  assert.equal(resolvePaymentPurpose({ purpose: "pay_later_repay" }, "ussd"), "pay_later_repay");
  assert.equal(resolvePaymentPurpose({}, "dedicated_nuban"), "wallet_topup");
});

test("Paystack: exposes webhook URL and verifies HMAC-SHA512 signatures strictly", () => {
  const prev = process.env.PAYSTACK_SECRET_KEY;
  process.env.PAYSTACK_SECRET_KEY = "sk_test_tagride_unit_secret_key_12345";
  try {
    const cfg = getPaymentConfig();
    assert.equal(cfg.configured, true);
    assert.equal(cfg.provider, "paystack");
    assert.match(cfg.webhookUrl, /\/payments\/webhook\/paystack$/);

    const payload = JSON.stringify({ event: "charge.success", data: { reference: "TR-123" } });
    const sig = crypto
      .createHmac("sha512", process.env.PAYSTACK_SECRET_KEY)
      .update(payload)
      .digest("hex");

    assert.equal(verifyWebhookSignature(Buffer.from(payload), sig), true);
    assert.equal(verifyWebhookSignature(Buffer.from(payload), "bad_signature"), false);
  } finally {
    if (prev === undefined) delete process.env.PAYSTACK_SECRET_KEY;
    else process.env.PAYSTACK_SECRET_KEY = prev;
  }
});

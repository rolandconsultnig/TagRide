process.env.NODE_ENV = "test";

const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("crypto");

const fraudService = require("../services/fraud.service");
const haulageController = require("../controllers/haulage.controller");
const paymentService = require("../services/payment.service");
const pushService = require("../services/push.service");

test("FraudService: flags impossible GPS teleportation jumps (>220 km/h)", async () => {
  fraudService.resetFraudState();
  const driverId = "driver-gps-test-1";
  const t0 = Date.now();

  const first = await fraudService.checkDriverLocationSpoofing({
    driverId,
    lat: 6.5244,
    lng: 3.3792,
    timestamp: t0,
  });
  assert.equal(first.flagged, false);

  // Move ~120 km (Lagos -> Ibadan) in 60 seconds (~7,200 km/h)
  const second = await fraudService.checkDriverLocationSpoofing({
    driverId,
    lat: 7.3775,
    lng: 3.947,
    timestamp: t0 + 60_000,
  });
  assert.equal(second.flagged, true);
  assert.ok(second.speedKmh > 220);
});

test("HaulageController: computes NGN fare by truck type, weight, distance, and insurance", () => {
  const quote = haulageController.computeHaulageFare({
    truckType: "5_tonne",
    weightTonnes: 4,
    distanceKm: 25,
    insured: true,
  });
  assert.equal(quote.currency, "NGN");
  assert.equal(quote.baseFare, 25000);
  assert.equal(quote.distanceCharge, 18750);
  assert.equal(quote.weightCharge, 24000);
  assert.ok(quote.insuranceFee > 0);
  assert.equal(
    quote.fareNgn,
    quote.baseFare + quote.distanceCharge + quote.weightCharge + quote.insuranceFee
  );
});

test("PaymentService: verifies Paystack HMAC-SHA512 webhook signatures accurately", () => {
  const prev = process.env.PAYSTACK_SECRET_KEY;
  process.env.PAYSTACK_SECRET_KEY = "sk_test_tagride_verification_key_12345";
  try {
    const payload = { event: "charge.success", data: { reference: "TR-123", amount: 250000 } };
    const validSig = crypto
      .createHmac("sha512", process.env.PAYSTACK_SECRET_KEY)
      .update(JSON.stringify(payload))
      .digest("hex");
    const rawPayload = Buffer.from(JSON.stringify(payload));
    const rawSig = crypto
      .createHmac("sha512", process.env.PAYSTACK_SECRET_KEY)
      .update(rawPayload)
      .digest("hex");

    assert.equal(paymentService.isPaymentConfigured(), true);
    assert.equal(paymentService.verifyWebhookSignature(payload, validSig), true);
    assert.equal(paymentService.verifyWebhookSignature(rawPayload, rawSig), true);
    assert.equal(paymentService.verifyWebhookSignature(payload, "deadbeef"), false);
  } finally {
    if (prev === undefined) delete process.env.PAYSTACK_SECRET_KEY;
    else process.env.PAYSTACK_SECRET_KEY = prev;
  }
});

test("PushService: reports unconfigured state cleanly without throwing when FCM key is absent", async () => {
  const prev = process.env.FCM_SERVER_KEY;
  delete process.env.FCM_SERVER_KEY;
  try {
    const res = await pushService.sendPushNotification({
      tokens: ["fcm-sample-device-token-0123456789abcdef"],
      title: "TagRide Test",
      body: "Hello",
    });
    assert.equal(res.configured, false);
    assert.equal(res.sent, 0);
  } finally {
    if (prev !== undefined) process.env.FCM_SERVER_KEY = prev;
  }
});

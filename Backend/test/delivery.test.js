const test = require("node:test");
const assert = require("node:assert/strict");

function configureDeliveryEnv() {
  const keys = [
    "DELIVERY_FEE_DOCUMENT",
    "DELIVERY_FEE_UP_TO_1KG",
    "DELIVERY_FEE_UP_TO_5KG",
    "DELIVERY_FEE_UP_TO_10KG",
    "DELIVERY_SERVICE_AREA_POLYGON",
    "DELIVERY_CURRENCY",
    "ENVIRONMENT",
  ];
  const previous = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  process.env.DELIVERY_FEE_DOCUMENT = "800";
  process.env.DELIVERY_FEE_UP_TO_1KG = "1000";
  process.env.DELIVERY_FEE_UP_TO_5KG = "1500";
  process.env.DELIVERY_FEE_UP_TO_10KG = "2000";
  process.env.DELIVERY_CURRENCY = "NGN";
  process.env.DELIVERY_SERVICE_AREA_POLYGON =
    "[[3.0,6.0],[4.0,6.0],[4.0,7.0],[3.0,7.0],[3.0,6.0]]";
  process.env.ENVIRONMENT = "development";
  return () => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  };
}

test("DeliveryService: applies configured NGN parcel weight bands", async (t) => {
  const restore = configureDeliveryEnv();
  t.after(restore);
  const mapService = require("../services/map.service");
  t.mock.method(mapService, "getDistanceTime", async () => ({
    distance: { value: 5000 },
    duration: { value: 900 },
  }));
  t.mock.method(mapService, "getAddressCoordinate", async () => ({
    ltd: 6.5,
    lng: 3.5,
  }));
  const deliveryService = require("../services/delivery.service");

  const documentQuote = await deliveryService.getQuote({
    pickup: "Pickup address",
    destination: "Dropoff address",
    category: "document",
    weightKg: 0.3,
  });
  const parcelQuote = await deliveryService.getQuote({
    pickup: "Pickup address",
    destination: "Dropoff address",
    category: "small_goods",
    weightKg: 4,
  });

  assert.equal(documentQuote.fare, 800);
  assert.equal(parcelQuote.fare, 1500);
  assert.equal(documentQuote.currency, "NGN");
  assert.equal(parcelQuote.distanceMeters, 5000);
  assert.equal(documentQuote.termsVersion, "delivery-v1");
  assert.match(documentQuote.termsText, /weapons.*dangerous goods.*cash/);
});

test("DeliveryService: blocks overweight and out-of-area parcels", async (t) => {
  const restore = configureDeliveryEnv();
  t.after(restore);
  const mapService = require("../services/map.service");
  t.mock.method(mapService, "getDistanceTime", async () => ({
    distance: { value: 5000 },
    duration: { value: 900 },
  }));
  t.mock.method(mapService, "getAddressCoordinate", async (address) =>
    address === "Outside" ? { ltd: 8, lng: 8 } : { ltd: 6.5, lng: 3.5 }
  );
  const deliveryService = require("../services/delivery.service");

  await assert.rejects(
    deliveryService.getQuote({
      pickup: "Pickup",
      destination: "Dropoff",
      category: "small_goods",
      weightKg: 10.1,
    }),
    (error) => error.code === "PARCEL_WEIGHT_UNSUPPORTED"
  );
  await assert.rejects(
    deliveryService.getQuote({
      pickup: "Pickup",
      destination: "Outside",
      category: "small_goods",
      weightKg: 1,
    }),
    (error) => error.code === "DELIVERY_OUTSIDE_SERVICE_AREA"
  );
});

test("DeliveryModel: constrains parcels and keeps handoff codes private by default", () => {
  const Delivery = require("../models/delivery.model");
  const delivery = new Delivery({
    sender: "507f1f77bcf86cd799439011",
    idempotencyKey: "request-key",
    requestFingerprint: "fingerprint",
    pickup: "Pickup",
    destination: "Dropoff",
    recipient: { name: "Recipient", phone: "+2348012345678" },
    termsVersion: "delivery-v1",
    parcel: { category: "small_goods", weightKg: 10.1 },
    fare: 1000,
    distanceMeters: 1000,
    durationSeconds: 100,
    pickupCode: "123456",
    handoffCode: "654321",
  });
  const error = delivery.validateSync();

  assert.ok(error.errors["parcel.weightKg"]);
  assert.equal(Delivery.schema.path("pickupCode").options.select, false);
  assert.equal(Delivery.schema.path("handoffCode").options.select, false);
});

test("DeliveryService: atomically limits pickup and recipient code failures", async (t) => {
  const deliveriesRepository = require("../repositories/deliveries.repository");
  const deliveryService = require("../services/delivery.service");
  const attempts = { accepted: 0, picked_up: 0 };
  t.mock.method(deliveriesRepository, "recordCodeFailure", async ({ status }) => {
    attempts[status] += 1;
    return { kind: attempts[status] <= 5 ? "invalid" : "exceeded" };
  });

  for (const [status, action] of [
    ["accepted", deliveryService.verifyPickup],
    ["picked_up", deliveryService.completeDelivery],
  ]) {
    const failedAttempts = Array.from({ length: 5 }, () =>
      assert.rejects(
        action({
          deliveryId: "507f1f77bcf86cd799439011",
          courier: { _id: "507f1f77bcf86cd799439012" },
          code: "222222",
        }),
        (error) =>
          error.code ===
          (status === "accepted"
            ? "INVALID_PICKUP_CODE"
            : "INVALID_HANDOFF_CODE")
      )
    );
    await Promise.all(failedAttempts);
    await assert.rejects(
      action({
        deliveryId: "507f1f77bcf86cd799439011",
        courier: { _id: "507f1f77bcf86cd799439012" },
        code: "222222",
      }),
      (error) => error.code === "DELIVERY_CODE_ATTEMPTS_EXCEEDED"
    );
  }
});

test("DeliveryService: accepts only active eligible couriers who received the offer", async (t) => {
  const deliveriesRepository = require("../repositories/deliveries.repository");
  const deliveryService = require("../services/delivery.service");
  const courier = {
    _id: "507f1f77bcf86cd799439012",
    status: "active",
    deliveryApproved: true,
    vehicle: { type: "bike" },
  };
  t.mock.method(deliveriesRepository, "acceptDeliveryRecord", async (deliveryId, courierId) => {
    assert.equal(deliveryId, "507f1f77bcf86cd799439011");
    assert.equal(courierId, courier._id);
    return null;
  });

  await assert.rejects(
    deliveryService.acceptDelivery({
      deliveryId: "507f1f77bcf86cd799439011",
      courier,
    }),
    (error) => error.code === "DELIVERY_UNAVAILABLE"
  );
  await assert.rejects(
    deliveryService.acceptDelivery({
      deliveryId: "507f1f77bcf86cd799439011",
      courier: { ...courier, status: "offline" },
    }),
    (error) => error.code === "COURIER_NOT_ELIGIBLE"
  );
});

test("DeliveryController: returns handoff codes only in sender delivery history", async (t) => {
  const deliveriesRepository = require("../repositories/deliveries.repository");
  const histories = {
    user: [
      {
        _id: "delivery-id",
        pickupCode: "123456",
        handoffCode: "654321",
        sender: { _id: "sender-id" },
      },
    ],
    driver: [
      {
        _id: "delivery-id",
        pickupCode: "123456",
        handoffCode: "654321",
        sender: { _id: "sender-id", fullname: "Sender", phone: "123" },
      },
    ],
  };
  t.mock.method(deliveriesRepository, "findDeliveryHistory", async (userType) =>
    histories[userType]
  );
  const deliveryController = require("../controllers/delivery.controller");
  const response = {
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };

  await deliveryController.mine(
    { userType: "user", user: { _id: "sender-id" } },
    response
  );
  assert.equal(response.body.data.deliveries[0].pickupCode, "123456");
  assert.equal(response.body.data.deliveries[0].handoffCode, "654321");
  await deliveryController.mine(
    { userType: "driver", driver: { _id: "courier-id" } },
    response
  );

  assert.equal(response.body.data.deliveries[0].pickupCode, undefined);
  assert.equal(response.body.data.deliveries[0].handoffCode, undefined);
  assert.deepEqual(response.body.data.deliveries[0].sender, {
    _id: "sender-id",
    fullname: "Sender",
    phone: "123",
  });
});

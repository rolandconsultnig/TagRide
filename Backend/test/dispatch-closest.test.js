const test = require("node:test");
const assert = require("node:assert/strict");
const {
  buildBlindDriverOfferPayload,
  haversineKm,
  LONG_PICKUP_THRESHOLD_KM,
  LONG_PICKUP_EXTRA_FEE_NGN,
} = require("../services/dispatch.service");

test("Closest-Driver Dispatch: long pickup threshold is 4.0 km and surcharge is 1000 NGN", () => {
  assert.equal(LONG_PICKUP_THRESHOLD_KM, 4);
  assert.equal(LONG_PICKUP_EXTRA_FEE_NGN, 1000);
});

test("Blind Driver Offer: omits fare, destination, distance, duration, and polyline before acceptance", () => {
  const payload = buildBlindDriverOfferPayload(
    {
      _id: "ride_123",
      pickup: "Allen Avenue, Ikeja, Lagos",
      pickupCoords: { lat: 6.6018, lng: 3.3515 },
      destination: "Victoria Island, Lagos",
      fare: 8500,
      distance: 18500,
      duration: 2100,
      polyline: "encoded_secret_polyline",
      vehicle: "car",
      status: "pending",
      paymentMethod: "cash",
      longPickupFeeApproved: true,
      longPickupFeeNgn: 1000,
      user: {
        _id: "user_1",
        fullname: { firstname: "Ada", lastname: "Okafor" },
        rating: 4.9,
        phone: "+2348012345678",
      },
      createdAt: "2026-05-01T10:00:00.000Z",
    },
    { distanceKm: 4.63, expiresAt: new Date("2026-05-01T10:00:25.000Z") }
  );

  assert.equal(payload._id, "ride_123");
  assert.equal(payload.pickup, "Allen Avenue, Ikeja, Lagos");
  assert.equal(payload.pickupDistanceKm, 4.6);
  assert.equal(payload.longPickupFeeApproved, true);
  assert.equal(payload.longPickupFeeNgn, 1000);
  assert.equal(payload.fare, undefined);
  assert.equal(payload.destination, undefined);
  assert.equal(payload.distance, undefined);
  assert.equal(payload.duration, undefined);
  assert.equal(payload.polyline, undefined);
  assert.equal(payload.user.phone, undefined);
});

test("Haversine distance distinguishes near (<4km) and far (>=4km) pickups accurately", () => {
  const nearKm = haversineKm(6.6018, 3.3515, 6.6063, 3.3515);
  assert.ok(nearKm > 0.4 && nearKm < 0.6, `expected ~0.5km, got ${nearKm}`);
  assert.ok(nearKm < LONG_PICKUP_THRESHOLD_KM);

  const farKm = haversineKm(6.6018, 3.3515, 6.4281, 3.4219);
  assert.ok(farKm > 18 && farKm < 23, `expected ~20.8km, got ${farKm}`);
  assert.ok(farKm >= LONG_PICKUP_THRESHOLD_KM);
});

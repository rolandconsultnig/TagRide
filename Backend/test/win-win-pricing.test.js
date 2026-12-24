const test = require("node:test");
const assert = require("node:assert/strict");
const {
  computeVehicleFare,
  WIN_WIN_DEFAULT_TARIFFS,
  MAX_RIDE_SURGE_MULTIPLIER,
} = require("../services/ride.service");

test("Win-Win Pricing: computes fair NGN car fare for 8km 20min trip", () => {
  const res = computeVehicleFare({
    distanceMeters: 8000,
    durationSeconds: 1200,
    rate: WIN_WIN_DEFAULT_TARIFFS.car,
    surgeMultiplier: 1,
  });
  // 900 + 8*277.5 + 20*45 = 4020 -> rounded to nearest ₦50 = ₦4,000
  assert.equal(res.finalFare, 4000);
  assert.equal(res.breakdown.perKmRate, 277.5);
  assert.equal(res.breakdown.perMinuteRate, 45);
});

test("Win-Win Pricing: enforces minimum fare floor on short hops", () => {
  const carShort = computeVehicleFare({
    distanceMeters: 600,
    durationSeconds: 180,
    rate: WIN_WIN_DEFAULT_TARIFFS.car,
  });
  assert.equal(carShort.finalFare, 1800);

  const autoShort = computeVehicleFare({
    distanceMeters: 500,
    durationSeconds: 120,
    rate: WIN_WIN_DEFAULT_TARIFFS.auto,
  });
  assert.equal(autoShort.finalFare, 1050);
});

test("Win-Win Pricing: strictly caps surge at 1.35x for car and 1.25x for auto", () => {
  assert.equal(MAX_RIDE_SURGE_MULTIPLIER, 1.35);

  const carSurge = computeVehicleFare({
    distanceMeters: 10000,
    durationSeconds: 1200,
    rate: WIN_WIN_DEFAULT_TARIFFS.car,
    surgeMultiplier: 2.8,
  });
  assert.equal(carSurge.breakdown.surgeMultiplier, 1.35);

  const autoSurge = computeVehicleFare({
    distanceMeters: 10000,
    durationSeconds: 1200,
    rate: WIN_WIN_DEFAULT_TARIFFS.auto,
    surgeMultiplier: 2.5,
  });
  assert.equal(autoSurge.breakdown.surgeMultiplier, 1.25);
});

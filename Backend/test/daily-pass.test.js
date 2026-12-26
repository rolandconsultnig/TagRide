const test = require("node:test");
const assert = require("node:assert/strict");
const {
  DAILY_PASS_DURATION_HOURS,
  DAILY_PASS_DURATION_MS,
  DEFAULT_DAILY_PASS_PRICING,
  getLagosPassWindow,
  isPassActiveAt,
} = require("../services/dailyPass.service");

test("DailyPass: default pricing is ₦6,000 fixed 24-hour daily pass with driver keeping 100% fare", () => {
  assert.equal(DEFAULT_DAILY_PASS_PRICING.ride, 6000);
  assert.equal(DEFAULT_DAILY_PASS_PRICING.car, 6000);
  assert.equal(DEFAULT_DAILY_PASS_PRICING.bike, 6000);
  assert.equal(DEFAULT_DAILY_PASS_PRICING.haulage, 6000);
  assert.equal(DEFAULT_DAILY_PASS_PRICING.firstDayFreeTrialEnabled, true);
  assert.equal(DEFAULT_DAILY_PASS_PRICING.cancellationFeeRecipient, "driver");
  assert.equal(DEFAULT_DAILY_PASS_PRICING.durationHours, 24);
  assert.equal(DEFAULT_DAILY_PASS_PRICING.expiryRule, "rolling_24h");
  assert.equal(DAILY_PASS_DURATION_HOURS, 24);
});

test("DailyPass: subscription runs for exactly 24 hours from activation and stops automatically", () => {
  const sample = new Date("2026-12-23T09:15:00.000Z"); // Dec 23 10:15 AM WAT
  const window = getLagosPassWindow(sample);

  assert.equal(window.passDate, "2026-12-23");
  assert.equal(window.durationHours, 24);
  assert.equal(
    window.expiresAt.getTime() - window.startsAt.getTime(),
    DAILY_PASS_DURATION_MS
  );
  assert.equal(window.expiresAt.toISOString(), "2026-12-24T09:15:00.000Z");
  assert.match(window.expiresLabel, /Dec 24.*10:15 AM WAT/);

  const activePass = { status: "active", expires_at: window.expiresAt };
  // Still active 1 second before 24 hours elapse
  assert.equal(
    isPassActiveAt(activePass, new Date(window.expiresAt.getTime() - 1000)),
    true
  );
  // Automatically expired at exactly 24 hours
  assert.equal(isPassActiveAt(activePass, window.expiresAt), false);
  // Automatically expired after 24 hours
  assert.equal(
    isPassActiveAt(activePass, new Date(window.expiresAt.getTime() + 1000)),
    false
  );
});

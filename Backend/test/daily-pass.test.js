const test = require("node:test");
const assert = require("node:assert/strict");
const {
  DEFAULT_DAILY_PASS_PRICING,
  getLagosPassWindow,
} = require("../services/dailyPass.service");

test("DailyPass: default pricing is ₦6,000 fixed daily pass with driver keeping 100% fare", () => {
  assert.equal(DEFAULT_DAILY_PASS_PRICING.ride, 6000);
  assert.equal(DEFAULT_DAILY_PASS_PRICING.car, 6000);
  assert.equal(DEFAULT_DAILY_PASS_PRICING.bike, 6000);
  assert.equal(DEFAULT_DAILY_PASS_PRICING.haulage, 6000);
  assert.equal(DEFAULT_DAILY_PASS_PRICING.firstDayFreeTrialEnabled, true);
  assert.equal(DEFAULT_DAILY_PASS_PRICING.cancellationFeeRecipient, "driver");
});

test("DailyPass: Lagos pass window expires at 11:59 PM WAT on the same day", () => {
  const sample = new Date("2026-12-23T09:15:00.000Z"); // 10:15 WAT
  const window = getLagosPassWindow(sample);
  assert.equal(window.passDate, "2026-12-23");
  assert.equal(window.expiresLabel, "Today at 11:59 PM WAT");
  assert.ok(window.expiresAt.getTime() > sample.getTime());
  // 23:59:59.999 WAT = 22:59:59.999 UTC
  assert.equal(window.expiresAt.getUTCHours(), 22);
  assert.equal(window.expiresAt.getUTCMinutes(), 59);
});

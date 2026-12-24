const test = require("node:test");
const assert = require("node:assert/strict");
const {
  HMO_PLANS,
  INSURANCE_PLANS,
  getInsuranceInstallment,
} = require("../services/driverWelfare.service");
const {
  computeRecommendedCreditLimit,
  computeNextSalaryDueDate,
} = require("../services/payLater.service");

test("Driver Welfare: exposes 4 weekly HMO categories and 3 car insurance categories", () => {
  assert.deepEqual(Object.keys(HMO_PLANS), ["bronze", "silver", "gold", "platinum"]);
  assert.equal(HMO_PLANS.bronze.weeklyAmountNgn, 1500);
  assert.equal(HMO_PLANS.silver.weeklyAmountNgn, 3500);
  assert.equal(HMO_PLANS.gold.weeklyAmountNgn, 6500);
  assert.equal(HMO_PLANS.platinum.weeklyAmountNgn, 11000);

  assert.deepEqual(Object.keys(INSURANCE_PLANS), [
    "third_party",
    "third_party_fire_theft",
    "comprehensive",
  ]);
  assert.equal(getInsuranceInstallment(INSURANCE_PLANS.third_party, "annual"), 15000);
  assert.equal(getInsuranceInstallment(INSURANCE_PLANS.comprehensive, "weekly"), 2500);
  assert.equal(getInsuranceInstallment(INSURANCE_PLANS.third_party_fire_theft, "monthly"), 4000);
});

test("Rider Pay-Later: computes verified workplace credit limit safely (25% of salary, clamped)", () => {
  assert.equal(computeRecommendedCreditLimit(30000), 0); // below ₦50,000 minimum salary
  assert.equal(computeRecommendedCreditLimit(200000), 50000);
  assert.equal(computeRecommendedCreditLimit(60000), 15000);
  assert.equal(computeRecommendedCreditLimit(2000000), 250000); // capped at ₦250,000

  const due = computeNextSalaryDueDate(28, new Date("2026-12-10T10:00:00Z"));
  assert.ok(new Date(due).getTime() > new Date("2026-12-10T10:00:00Z").getTime());
});

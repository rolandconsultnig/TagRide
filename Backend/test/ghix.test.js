const test = require("node:test");
const assert = require("node:assert/strict");
const {
  GHIX_REQUIRED_GUARANTORS,
  GHIX_MIN_TENURE_DAYS,
  calculateGhixQuote,
  validateGuarantorEligibility,
  computeDefaultGuarantorShares,
} = require("../services/ghix.service");

test("GHIX: calculates 1m (5%), 3m (10%), and 6m (15%) car parts financing quotes accurately", () => {
  const q1 = calculateGhixQuote(100000, 1);
  assert.equal(q1.interestRate, 5);
  assert.equal(q1.interestAmountNgn, 5000);
  assert.equal(q1.totalRepayableNgn, 105000);
  assert.equal(q1.monthlyInstallmentNgn, 105000);

  const q3 = calculateGhixQuote(100000, 3);
  assert.equal(q3.interestRate, 10);
  assert.equal(q3.interestAmountNgn, 10000);
  assert.equal(q3.totalRepayableNgn, 110000);

  const q6 = calculateGhixQuote(100000, 6);
  assert.equal(q6.interestRate, 15);
  assert.equal(q6.interestAmountNgn, 15000);
  assert.equal(q6.totalRepayableNgn, 115000);

  assert.throws(() => calculateGhixQuote(100000, 12), /Tenor must be/);
});

test("GHIX: requires 5 guarantors with >= 3 months (90 days) tenure and no outstanding loan", () => {
  assert.equal(GHIX_REQUIRED_GUARANTORS, 5);
  assert.equal(GHIX_MIN_TENURE_DAYS, 90);

  const now = new Date("2026-12-24T12:00:00Z");
  const eligibleDriver = { id: "drv-2", created_at: "2026-08-01T00:00:00Z" }; // > 140 days
  const newDriver = { id: "drv-3", created_at: "2026-11-20T00:00:00Z" }; // 34 days

  const ok = validateGuarantorEligibility(eligibleDriver, {
    borrowerId: "drv-1",
    hasOutstandingLoan: false,
    now,
  });
  assert.equal(ok.eligible, true);

  const selfGuarantee = validateGuarantorEligibility(
    { id: "drv-1", created_at: "2026-01-01T00:00:00Z" },
    { borrowerId: "drv-1", hasOutstandingLoan: false, now }
  );
  assert.equal(selfGuarantee.eligible, false);

  const tooNew = validateGuarantorEligibility(newDriver, {
    borrowerId: "drv-1",
    hasOutstandingLoan: false,
    now,
  });
  assert.equal(tooNew.eligible, false);
  assert.match(tooNew.reason, /3 months/i);

  const hasDebt = validateGuarantorEligibility(eligibleDriver, {
    borrowerId: "drv-1",
    hasOutstandingLoan: true,
    now,
  });
  assert.equal(hasDebt.eligible, false);
  assert.match(hasDebt.reason, /outstanding GHIX loan/i);
});

test("GHIX: splits unpaid default balance equally across all 5 guarantors", () => {
  const sharesEven = computeDefaultGuarantorShares(75000, 5);
  assert.deepEqual(sharesEven, [15000, 15000, 15000, 15000, 15000]);

  const sharesOdd = computeDefaultGuarantorShares(50003, 5);
  assert.equal(sharesOdd.length, 5);
  assert.equal(
    sharesOdd.reduce((acc, v) => acc + v, 0),
    50003
  );
});

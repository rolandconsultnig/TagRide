const { getPostgresPool } = require("../config/postgres");
const { createId, recordId } = require("../database/ids");

const MIN_VERIFIED_SALARY_NGN = 50000;
const MIN_CREDIT_LIMIT_NGN = 15000;
const MAX_CREDIT_LIMIT_NGN = 250000;

function computeRecommendedCreditLimit(monthlySalaryNgn) {
  const salary = Math.max(0, Math.round(Number(monthlySalaryNgn) || 0));
  if (salary < MIN_VERIFIED_SALARY_NGN) return 0;
  // Recommended Ride-Now-Pay-Later cap: 25% of verified monthly salary, clamped ₦15,000 – ₦250,000
  const raw = Math.round((salary * 0.25) / 1000) * 1000;
  return Math.min(MAX_CREDIT_LIMIT_NGN, Math.max(MIN_CREDIT_LIMIT_NGN, raw));
}

function computeNextSalaryDueDate(salaryPayDay = 28, now = new Date()) {
  const day = Math.min(28, Math.max(1, Number(salaryPayDay) || 28));
  const candidate = new Date(now.getFullYear(), now.getMonth(), day, 23, 59, 0, 0);
  if (candidate.getTime() <= now.getTime() + 3 * 86_400_000) {
    candidate.setMonth(candidate.getMonth() + 1);
  }
  return candidate.toISOString();
}

function mapProfileRow(row) {
  if (!row) return null;
  const limit = Number(row.credit_limit_ngn || 0);
  const used = Number(row.used_balance_ngn || 0);
  return {
    id: row.id,
    userId: row.user_id,
    employerName: row.employer_name,
    workEmail: row.work_email,
    workPhone: row.work_phone,
    employerAddress: row.employer_address,
    jobTitle: row.job_title,
    staffIdNumber: row.staff_id_number,
    monthlySalaryNgn: Number(row.monthly_salary_ngn || 0),
    salaryPayDay: Number(row.salary_pay_day || 28),
    status: row.status,
    creditLimitNgn: limit,
    usedBalanceNgn: used,
    availableCreditNgn: row.status === "approved" ? Math.max(0, limit - used) : 0,
    reviewNote: row.review_note || "",
    reviewedAt: row.reviewed_at,
    nextDueAt: row.next_due_at,
    createdAt: row.created_at,
  };
}

async function getRiderPayLaterOverview(userId) {
  const pool = getPostgresPool();
  const id = recordId(userId);
  const [profileRes, ledgerRes] = await Promise.all([
    pool.query(`SELECT * FROM rider_pay_later_profiles WHERE user_id = $1`, [id]),
    pool.query(
      `SELECT * FROM rider_pay_later_ledger WHERE user_id = $1 ORDER BY created_at DESC LIMIT 30`,
      [id]
    ),
  ]);

  const profile = mapProfileRow(profileRes.rows[0]);
  return {
    profile,
    eligibleToBookPayLater: Boolean(profile && profile.status === "approved" && profile.availableCreditNgn >= 1200),
    minSalaryNgn: MIN_VERIFIED_SALARY_NGN,
    howItWorks:
      "Verified salary earners ride now and settle on payday — TagRide pays your driver 100% immediately upon trip completion.",
    ledger: ledgerRes.rows.map((l) => ({
      id: l.id,
      rideId: l.ride_id || "",
      entryType: l.entry_type,
      amountNgn: Number(l.amount_ngn || 0),
      description: l.description,
      paymentMethod: l.payment_method || "",
      reference: l.reference || "",
      createdAt: l.created_at,
    })),
  };
}

async function submitPayLaterApplication(
  userId,
  {
    employerName,
    workEmail,
    workPhone,
    employerAddress,
    jobTitle,
    staffIdNumber,
    monthlySalaryNgn,
    salaryPayDay = 28,
  }
) {
  const cleanEmployer = String(employerName || "").trim();
  const cleanWorkEmail = String(workEmail || "").trim().toLowerCase();
  const cleanWorkPhone = String(workPhone || "").trim();
  const cleanAddress = String(employerAddress || "").trim();
  const cleanTitle = String(jobTitle || "").trim();
  const cleanStaffId = String(staffIdNumber || "").trim();
  const salary = Math.round(Number(monthlySalaryNgn) || 0);
  const payDay = Math.min(31, Math.max(1, Math.round(Number(salaryPayDay) || 28)));

  if (cleanEmployer.length < 2 || cleanAddress.length < 4 || cleanTitle.length < 2 || cleanStaffId.length < 2) {
    const err = new Error("Please provide your company name, office address, job title, and staff ID number");
    err.statusCode = 400;
    throw err;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanWorkEmail)) {
    const err = new Error("Please enter a valid official work email address");
    err.statusCode = 400;
    throw err;
  }
  if (cleanWorkPhone.length < 7) {
    const err = new Error("Please enter a valid HR / work contact phone number");
    err.statusCode = 400;
    throw err;
  }
  if (salary < MIN_VERIFIED_SALARY_NGN) {
    const err = new Error(`Minimum declared monthly salary is ₦${MIN_VERIFIED_SALARY_NGN.toLocaleString()}`);
    err.statusCode = 400;
    throw err;
  }

  const pool = getPostgresPool();
  const id = recordId(userId);
  const existing = await pool.query(`SELECT status FROM rider_pay_later_profiles WHERE user_id = $1`, [id]);
  if (existing.rows[0]?.status === "approved") {
    const err = new Error("Your Ride-Now-Pay-Later account is already verified and active");
    err.statusCode = 409;
    throw err;
  }

  const recommendedLimit = computeRecommendedCreditLimit(salary);
  const nextDue = computeNextSalaryDueDate(payDay);

  await pool.query(
    `INSERT INTO rider_pay_later_profiles
       (id, user_id, employer_name, work_email, work_phone, employer_address, job_title,
        staff_id_number, monthly_salary_ngn, salary_pay_day, status, credit_limit_ngn, next_due_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'pending_verification',$11,$12)
     ON CONFLICT (user_id) DO UPDATE SET
       employer_name = EXCLUDED.employer_name,
       work_email = EXCLUDED.work_email,
       work_phone = EXCLUDED.work_phone,
       employer_address = EXCLUDED.employer_address,
       job_title = EXCLUDED.job_title,
       staff_id_number = EXCLUDED.staff_id_number,
       monthly_salary_ngn = EXCLUDED.monthly_salary_ngn,
       salary_pay_day = EXCLUDED.salary_pay_day,
       status = 'pending_verification',
       credit_limit_ngn = EXCLUDED.credit_limit_ngn,
       review_note = NULL,
       next_due_at = EXCLUDED.next_due_at,
       updated_at = now()`,
    [
      createId(),
      id,
      cleanEmployer.slice(0, 120),
      cleanWorkEmail.slice(0, 120),
      cleanWorkPhone.slice(0, 30),
      cleanAddress.slice(0, 200),
      cleanTitle.slice(0, 100),
      cleanStaffId.slice(0, 60),
      salary,
      payDay,
      recommendedLimit,
      nextDue,
    ]
  );

  return getRiderPayLaterOverview(id);
}

async function assertRiderCanBookPayLater(userId, estimatedFareNgn) {
  const pool = getPostgresPool();
  const res = await pool.query(
    `SELECT * FROM rider_pay_later_profiles WHERE user_id = $1`,
    [recordId(userId)]
  );
  const profile = mapProfileRow(res.rows[0]);
  if (!profile) {
    const err = new Error("Apply and get your workplace verified in 'Pay Later' before booking a Ride-Now-Pay-Later trip");
    err.statusCode = 403;
    err.code = "PAY_LATER_NOT_APPLIED";
    throw err;
  }
  if (profile.status !== "approved") {
    const err = new Error(
      profile.status === "pending_verification"
        ? "Your workplace verification for Ride-Now-Pay-Later is still pending review"
        : "Your Ride-Now-Pay-Later account is not active"
    );
    err.statusCode = 403;
    err.code = "PAY_LATER_NOT_APPROVED";
    throw err;
  }
  const needed = Math.max(0, Number(estimatedFareNgn) || 0);
  if (profile.availableCreditNgn < needed) {
    const err = new Error(
      `Insufficient Pay-Later credit (₦${profile.availableCreditNgn.toLocaleString()} available, trip is ₦${needed.toLocaleString()}). Repay part of your balance or pay Cash.`
    );
    err.statusCode = 403;
    err.code = "PAY_LATER_INSUFFICIENT_CREDIT";
    throw err;
  }
  return profile;
}

async function repayPayLaterBalance(userId, { amountNgn, paymentMethod = "bank_transfer", reference = "" }) {
  const raw = Math.round(Number(amountNgn) || 0);
  if (raw < 500) {
    const err = new Error("Minimum Pay-Later repayment is ₦500");
    err.statusCode = 400;
    throw err;
  }
  const pool = getPostgresPool();
  const id = recordId(userId);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const res = await client.query(
      `SELECT * FROM rider_pay_later_profiles WHERE user_id = $1 FOR UPDATE`,
      [id]
    );
    const row = res.rows[0];
    if (!row) {
      const err = new Error("No Pay-Later account found");
      err.statusCode = 404;
      throw err;
    }
    const owed = Number(row.used_balance_ngn || 0);
    if (owed <= 0) {
      const err = new Error("You have no outstanding Pay-Later balance");
      err.statusCode = 409;
      throw err;
    }
    const payAmount = Math.min(raw, owed);
    const nextUsed = Math.max(0, owed - payAmount);
    await client.query(
      `UPDATE rider_pay_later_profiles SET used_balance_ngn = $2, updated_at = now() WHERE user_id = $1`,
      [id, nextUsed]
    );
    await client.query(
      `INSERT INTO rider_pay_later_ledger (id, user_id, entry_type, amount_ngn, description, payment_method, reference)
       VALUES ($1,$2,'repayment',$3,'Ride-Now-Pay-Later balance repayment',$4,$5)`,
      [createId(), id, payAmount, String(paymentMethod || "bank_transfer").slice(0, 30), reference || `RNPL-${Date.now()}`]
    );
    await client.query("COMMIT");
    return {
      paidAmountNgn: payAmount,
      remainingBalanceNgn: nextUsed,
      overview: await getRiderPayLaterOverview(id),
    };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

// Back Office staff list & verification approval
async function listPayLaterApplications({ status = "all", limit = 50 } = {}) {
  const pool = getPostgresPool();
  const params = [];
  let where = "";
  if (status && status !== "all") {
    params.push(status);
    where = `WHERE p.status = $1`;
  }
  params.push(Math.min(100, Number(limit) || 50));
  const res = await pool.query(
    `SELECT p.*, u.email AS user_email, u.data AS user_data
     FROM rider_pay_later_profiles p
     JOIN users u ON u.id = p.user_id
     ${where}
     ORDER BY p.created_at DESC
     LIMIT $${params.length}`,
    params
  );
  return res.rows.map((r) => ({
    ...mapProfileRow(r),
    riderName: [r.user_data?.fullname?.firstname, r.user_data?.fullname?.lastname]
      .filter(Boolean)
      .join(" ") || r.user_email,
    riderEmail: r.user_email,
    riderPhone: r.user_data?.phone || "",
  }));
}

async function reviewPayLaterApplication(applicationId, { decision, creditLimitNgn, reviewNote = "", staffId = null }) {
  if (!["approved", "rejected", "suspended"].includes(decision)) {
    const err = new Error("Decision must be 'approved', 'rejected', or 'suspended'");
    err.statusCode = 400;
    throw err;
  }
  const pool = getPostgresPool();
  const res = await pool.query(`SELECT * FROM rider_pay_later_profiles WHERE id = $1`, [recordId(applicationId)]);
  const row = res.rows[0];
  if (!row) {
    const err = new Error("Pay-Later application not found");
    err.statusCode = 404;
    throw err;
  }
  const approvedLimit =
    decision === "approved"
      ? Math.min(
          MAX_CREDIT_LIMIT_NGN,
          Math.max(
            MIN_CREDIT_LIMIT_NGN,
            Math.round(Number(creditLimitNgn) || computeRecommendedCreditLimit(row.monthly_salary_ngn))
          )
        )
      : Number(row.credit_limit_ngn || 0);

  const updated = await pool.query(
    `UPDATE rider_pay_later_profiles
     SET status = $2,
         credit_limit_ngn = $3,
         review_note = $4,
         reviewed_by = $5,
         reviewed_at = now(),
         updated_at = now()
     WHERE id = $1
     RETURNING *`,
    [row.id, decision, approvedLimit, String(reviewNote || "").slice(0, 300), staffId || null]
  );
  return mapProfileRow(updated.rows[0]);
}

module.exports = {
  MIN_VERIFIED_SALARY_NGN,
  MIN_CREDIT_LIMIT_NGN,
  MAX_CREDIT_LIMIT_NGN,
  computeRecommendedCreditLimit,
  computeNextSalaryDueDate,
  getRiderPayLaterOverview,
  submitPayLaterApplication,
  assertRiderCanBookPayLater,
  repayPayLaterBalance,
  listPayLaterApplications,
  reviewPayLaterApplication,
};

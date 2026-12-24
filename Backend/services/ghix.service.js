const { getPostgresPool } = require("../config/postgres");
const { createId, recordId } = require("../database/ids");

const GHIX_REQUIRED_GUARANTORS = 5;
const GHIX_MIN_TENURE_DAYS = Number(process.env.GHIX_MIN_TENURE_DAYS || 90); // 3 months on platform
const GHIX_MIN_PRINCIPAL_NGN = 5000;
const GHIX_MAX_PRINCIPAL_NGN = 2000000;
const GHIX_MIN_REPAYMENT_NGN = 500;

const GHIX_PLANS = {
  1: { tenorMonths: 1, interestRate: 5, label: "1 Month · 5% Interest" },
  3: { tenorMonths: 3, interestRate: 10, label: "3 Months · 10% Interest" },
  6: { tenorMonths: 6, interestRate: 15, label: "6 Months · 15% Interest" },
};

const OUTSTANDING_LOAN_STATUSES = ["pending_guarantors", "active", "defaulted"];

function formatDriverName(data, fallback = "Driver") {
  const fn = data?.fullname;
  if (!fn) return fallback;
  return [fn.firstname, fn.lastname].filter(Boolean).join(" ").trim() || fallback;
}

function calculateGhixQuote(principalNgn, tenorMonths) {
  const principal = Math.round(Number(principalNgn));
  const tenor = Number(tenorMonths);
  const plan = GHIX_PLANS[tenor];

  if (!plan) {
    const err = new Error("Tenor must be 1 month (5%), 3 months (10%), or 6 months (15%)");
    err.code = "INVALID_GHIX_TENOR";
    err.statusCode = 400;
    throw err;
  }
  if (!Number.isFinite(principal) || principal < GHIX_MIN_PRINCIPAL_NGN || principal > GHIX_MAX_PRINCIPAL_NGN) {
    const err = new Error(
      `Car parts amount must be between ₦${GHIX_MIN_PRINCIPAL_NGN.toLocaleString()} and ₦${GHIX_MAX_PRINCIPAL_NGN.toLocaleString()}`
    );
    err.code = "INVALID_GHIX_AMOUNT";
    err.statusCode = 400;
    throw err;
  }

  const interestAmountNgn = Math.round((principal * plan.interestRate) / 100);
  const totalRepayableNgn = principal + interestAmountNgn;
  const monthlyInstallmentNgn = Math.ceil(totalRepayableNgn / tenor);
  const weeklyInstallmentNgn = Math.ceil(totalRepayableNgn / (tenor * 4));
  const dailyInstallmentNgn = Math.ceil(totalRepayableNgn / (tenor * 30));

  return {
    principalNgn: principal,
    tenorMonths: tenor,
    interestRate: plan.interestRate,
    interestAmountNgn,
    totalRepayableNgn,
    monthlyInstallmentNgn,
    weeklyInstallmentNgn,
    dailyInstallmentNgn,
    label: plan.label,
  };
}

function getTenureDays(createdAt, now = new Date()) {
  if (!createdAt) return 0;
  const createdMs = new Date(createdAt).getTime();
  if (!Number.isFinite(createdMs)) return 0;
  return Math.max(0, Math.floor((now.getTime() - createdMs) / 86_400_000));
}

function validateGuarantorEligibility(
  guarantorDriver,
  { borrowerId, hasOutstandingLoan = false, minTenureDays = GHIX_MIN_TENURE_DAYS, now = new Date() }
) {
  if (!guarantorDriver) {
    return { eligible: false, reason: "Driver account not found on TagRide" };
  }
  if (String(guarantorDriver.id || guarantorDriver._id) === String(borrowerId)) {
    return { eligible: false, reason: "You cannot guarantee your own GHIX request" };
  }
  if (hasOutstandingLoan) {
    return {
      eligible: false,
      reason: "Driver already has an outstanding GHIX loan or unpaid guarantee liability",
    };
  }
  const tenureDays = getTenureDays(guarantorDriver.created_at || guarantorDriver.createdAt, now);
  if (tenureDays < minTenureDays) {
    const remainingDays = minTenureDays - tenureDays;
    return {
      eligible: false,
      tenureDays,
      reason: `Driver has been on TagRide for ${tenureDays} day(s) — must have at least 3 months (${minTenureDays} days); ${remainingDays} day(s) remaining`,
    };
  }
  return { eligible: true, tenureDays, reason: null };
}

function computeDefaultGuarantorShares(remainingBalanceNgn, guarantorCount = GHIX_REQUIRED_GUARANTORS) {
  const total = Math.max(0, Math.round(Number(remainingBalanceNgn) || 0));
  const count = Math.max(1, Number(guarantorCount) || GHIX_REQUIRED_GUARANTORS);
  const baseShare = Math.floor(total / count);
  const remainder = total - baseShare * count;
  return Array.from({ length: count }, (_, idx) => baseShare + (idx < remainder ? 1 : 0));
}

async function driverHasOutstandingGhixObligation(clientOrPool, driverId) {
  const id = recordId(driverId);
  const [loanRes, guaranteeRes] = await Promise.all([
    clientOrPool.query(
      `SELECT 1 FROM ghix_loans
       WHERE driver_id = $1 AND status = ANY($2::text[]) AND remaining_balance_ngn > 0
       LIMIT 1`,
      [id, OUTSTANDING_LOAN_STATUSES]
    ),
    clientOrPool.query(
      `SELECT 1 FROM ghix_guarantors
       WHERE guarantor_driver_id = $1
         AND (
           status = 'charged' AND (liability_amount_ngn - paid_amount_ngn) > 0
         )
       LIMIT 1`,
      [id]
    ),
  ]);
  return loanRes.rowCount > 0 || guaranteeRes.rowCount > 0;
}

async function findDriverByIdentifier(clientOrPool, rawIdentifier) {
  const clean = String(rawIdentifier || "").trim();
  if (!clean) return null;
  const lowered = clean.toLowerCase();
  const digits = clean.replace(/[^\d+]/g, "");
  const res = await clientOrPool.query(
    `SELECT id, email, status, data, created_at
     FROM drivers
     WHERE lower(email) = $1
        OR lower(COALESCE(data->>'email', '')) = $1
        OR COALESCE(data->>'phone', '') = $2
        OR regexp_replace(COALESCE(data->>'phone', ''), '[^0-9+]', '', 'g') = $3
     LIMIT 1`,
    [lowered, clean, digits || clean]
  );
  return res.rows[0] || null;
}

async function checkGuarantorByIdentifier(borrowerDriverId, identifier) {
  const pool = getPostgresPool();
  const found = await findDriverByIdentifier(pool, identifier);
  if (!found) {
    return {
      identifier: String(identifier || "").trim(),
      found: false,
      eligible: false,
      reason: "No TagRide driver found with that email or phone number",
    };
  }
  const hasLoan = await driverHasOutstandingGhixObligation(pool, found.id);
  const check = validateGuarantorEligibility(found, {
    borrowerId: borrowerDriverId,
    hasOutstandingLoan: hasLoan,
  });
  return {
    identifier: String(identifier || "").trim(),
    found: true,
    driverId: found.id,
    driverName: formatDriverName(found.data, found.email),
    driverEmail: found.email,
    driverPhone: found.data?.phone || "",
    tenureDays: check.tenureDays ?? getTenureDays(found.created_at),
    hasOutstandingLoan: hasLoan,
    eligible: check.eligible,
    reason: check.reason,
  };
}

function mapLoanRow(row, guarantors = [], repayments = []) {
  const total = Number(row.total_repayable_ngn || 0);
  const paid = Number(row.amount_paid_ngn || 0);
  const remaining = Number(row.remaining_balance_ngn || 0);
  const acceptedCount = guarantors.filter((g) =>
    ["accepted", "charged", "settled"].includes(g.status)
  ).length;

  return {
    id: row.id,
    driverId: row.driver_id,
    partName: row.part_name,
    partCategory: row.part_category,
    partDetails: row.part_details || "",
    principalNgn: Number(row.principal_ngn || 0),
    tenorMonths: Number(row.tenor_months),
    interestRate: Number(row.interest_rate),
    interestAmountNgn: Number(row.interest_amount_ngn || 0),
    totalRepayableNgn: total,
    amountPaidNgn: paid,
    remainingBalanceNgn: remaining,
    dailyInstallmentNgn: Number(row.daily_installment_ngn || 0),
    weeklyInstallmentNgn: Number(row.weekly_installment_ngn || 0),
    monthlyInstallmentNgn: Number(row.monthly_installment_ngn || 0),
    progressPercent: total > 0 ? Math.min(100, Math.round((paid / total) * 100)) : 0,
    status: row.status,
    acceptedGuarantorsCount: acceptedCount,
    requiredGuarantorsCount: GHIX_REQUIRED_GUARANTORS,
    dueDate: row.due_date,
    approvedAt: row.approved_at,
    defaultedAt: row.defaulted_at,
    paidOffAt: row.paid_off_at,
    createdAt: row.created_at,
    guarantors,
    repayments,
  };
}

async function getDriverGhixOverview(driverId) {
  const pool = getPostgresPool();
  const id = recordId(driverId);

  const [driverRes, hasOutstanding, loansRes, incomingGuaranteesRes] = await Promise.all([
    pool.query(`SELECT id, email, data, created_at FROM drivers WHERE id = $1`, [id]),
    driverHasOutstandingGhixObligation(pool, id),
    pool.query(
      `SELECT * FROM ghix_loans WHERE driver_id = $1 ORDER BY created_at DESC LIMIT 20`,
      [id]
    ),
    pool.query(
      `SELECT g.*, l.part_name, l.principal_ngn, l.tenor_months, l.interest_rate,
              l.total_repayable_ngn, l.remaining_balance_ngn, l.status AS loan_status,
              l.due_date, l.driver_id AS borrower_driver_id,
              bd.email AS borrower_email, bd.data AS borrower_data
       FROM ghix_guarantors g
       JOIN ghix_loans l ON l.id = g.loan_id
       JOIN drivers bd ON bd.id = l.driver_id
       WHERE g.guarantor_driver_id = $1
       ORDER BY g.created_at DESC
       LIMIT 30`,
      [id]
    ),
  ]);

  const driver = driverRes.rows[0];
  const loanIds = loansRes.rows.map((r) => r.id);
  let guarantorsByLoan = new Map();
  let repaymentsByLoan = new Map();

  if (loanIds.length) {
    const [gRows, rRows] = await Promise.all([
      pool.query(
        `SELECT g.*, d.email, d.data, d.created_at AS driver_created_at
         FROM ghix_guarantors g
         JOIN drivers d ON d.id = g.guarantor_driver_id
         WHERE g.loan_id = ANY($1::text[])
         ORDER BY g.created_at ASC`,
        [loanIds]
      ),
      pool.query(
        `SELECT r.*, d.email, d.data
         FROM ghix_repayments r
         JOIN drivers d ON d.id = r.payer_driver_id
         WHERE r.loan_id = ANY($1::text[])
         ORDER BY r.created_at DESC
         LIMIT 50`,
        [loanIds]
      ),
    ]);

    for (const row of gRows.rows) {
      const list = guarantorsByLoan.get(row.loan_id) || [];
      list.push({
        id: row.id,
        loanId: row.loan_id,
        guarantorDriverId: row.guarantor_driver_id,
        driverName: formatDriverName(row.data, row.email),
        driverEmail: row.email,
        driverPhone: row.data?.phone || "",
        tenureDays: getTenureDays(row.driver_created_at),
        status: row.status,
        liabilityAmountNgn: Number(row.liability_amount_ngn || 0),
        paidAmountNgn: Number(row.paid_amount_ngn || 0),
        respondedAt: row.responded_at,
        chargedAt: row.charged_at,
      });
      guarantorsByLoan.set(row.loan_id, list);
    }

    for (const row of rRows.rows) {
      const list = repaymentsByLoan.get(row.loan_id) || [];
      list.push({
        id: row.id,
        loanId: row.loan_id,
        payerName: formatDriverName(row.data, row.email),
        payerRole: row.payer_role,
        amountNgn: Number(row.amount_ngn || 0),
        paymentMethod: row.payment_method,
        reference: row.reference || "",
        createdAt: row.created_at,
      });
      repaymentsByLoan.set(row.loan_id, list);
    }
  }

  const myLoans = loansRes.rows.map((row) =>
    mapLoanRow(row, guarantorsByLoan.get(row.id) || [], repaymentsByLoan.get(row.id) || [])
  );

  const guaranteeRequests = incomingGuaranteesRes.rows.map((row) => ({
    id: row.id,
    loanId: row.loan_id,
    borrowerName: formatDriverName(row.borrower_data, row.borrower_email),
    borrowerEmail: row.borrower_email,
    borrowerPhone: row.borrower_data?.phone || "",
    partName: row.part_name,
    principalNgn: Number(row.principal_ngn || 0),
    tenorMonths: Number(row.tenor_months),
    interestRate: Number(row.interest_rate),
    totalRepayableNgn: Number(row.total_repayable_ngn || 0),
    remainingBalanceNgn: Number(row.remaining_balance_ngn || 0),
    estimatedShareIfDefaultNgn: Math.ceil(
      Number(row.total_repayable_ngn || 0) / GHIX_REQUIRED_GUARANTORS
    ),
    loanStatus: row.loan_status,
    status: row.status,
    liabilityAmountNgn: Number(row.liability_amount_ngn || 0),
    paidAmountNgn: Number(row.paid_amount_ngn || 0),
    remainingLiabilityNgn: Math.max(
      0,
      Number(row.liability_amount_ngn || 0) - Number(row.paid_amount_ngn || 0)
    ),
    dueDate: row.due_date,
    createdAt: row.created_at,
  }));

  return {
    plans: Object.values(GHIX_PLANS),
    rules: {
      requiredGuarantors: GHIX_REQUIRED_GUARANTORS,
      minTenureDays: GHIX_MIN_TENURE_DAYS,
      minPrincipalNgn: GHIX_MIN_PRINCIPAL_NGN,
      maxPrincipalNgn: GHIX_MAX_PRINCIPAL_NGN,
      minRepaymentNgn: GHIX_MIN_REPAYMENT_NGN,
      defaultSplitRule:
        "All 5 driver guarantors must have spent at least 3 months (90 days) on TagRide with no outstanding loan. If the borrower defaults, the unpaid balance is split equally among all 5 guarantors.",
    },
    driverTenureDays: getTenureDays(driver?.created_at),
    walletBalance: Number(driver?.data?.wallet?.balance || 0),
    hasOutstandingLoan: hasOutstanding,
    myLoans,
    guaranteeRequests,
  };
}

async function createGhixLoanRequest(
  borrowerDriverId,
  { partName, partCategory = "spare_parts", partDetails = "", principalNgn, tenorMonths, guarantorIdentifiers = [] }
) {
  const pool = getPostgresPool();
  const borrowerId = recordId(borrowerDriverId);
  const cleanPart = String(partName || "").trim();
  if (cleanPart.length < 2) {
    const err = new Error("Please enter the car part you are requesting");
    err.code = "INVALID_PART_NAME";
    err.statusCode = 400;
    throw err;
  }

  const quote = calculateGhixQuote(principalNgn, tenorMonths);

  const rawIdentifiers = Array.isArray(guarantorIdentifiers)
    ? guarantorIdentifiers.map((v) => String(v || "").trim()).filter(Boolean)
    : [];
  if (rawIdentifiers.length !== GHIX_REQUIRED_GUARANTORS) {
    const err = new Error(
      `You must provide exactly ${GHIX_REQUIRED_GUARANTORS} other TagRide drivers as guarantors`
    );
    err.code = "GUARANTORS_COUNT_INVALID";
    err.statusCode = 400;
    throw err;
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const borrowerHasLoan = await driverHasOutstandingGhixObligation(client, borrowerId);
    if (borrowerHasLoan) {
      const err = new Error(
        "You already have an active or pending GHIX obligation. Finish paying it off before requesting another."
      );
      err.code = "BORROWER_HAS_OUTSTANDING_LOAN";
      err.statusCode = 409;
      throw err;
    }

    const resolvedGuarantors = [];
    const seenIds = new Set();
    const failures = [];

    for (let i = 0; i < rawIdentifiers.length; i += 1) {
      const identifier = rawIdentifiers[i];
      const gDriver = await findDriverByIdentifier(client, identifier);
      if (!gDriver) {
        failures.push(`Guarantor #${i + 1} (${identifier}): Driver not found on TagRide`);
        continue;
      }
      if (seenIds.has(gDriver.id)) {
        failures.push(`Guarantor #${i + 1} (${identifier}): Duplicate guarantor — all 5 must be different drivers`);
        continue;
      }
      seenIds.add(gDriver.id);

      const gHasLoan = await driverHasOutstandingGhixObligation(client, gDriver.id);
      const check = validateGuarantorEligibility(gDriver, {
        borrowerId,
        hasOutstandingLoan: gHasLoan,
      });
      if (!check.eligible) {
        failures.push(`Guarantor #${i + 1} (${formatDriverName(gDriver.data, identifier)}): ${check.reason}`);
        continue;
      }
      resolvedGuarantors.push(gDriver);
    }

    if (failures.length > 0 || resolvedGuarantors.length !== GHIX_REQUIRED_GUARANTORS) {
      const err = new Error(failures.join("; "));
      err.code = "GUARANTOR_INELIGIBLE";
      err.statusCode = 400;
      err.details = failures;
      throw err;
    }

    const loanId = createId();
    await client.query(
      `INSERT INTO ghix_loans
         (id, driver_id, part_name, part_category, part_details, principal_ngn, tenor_months,
          interest_rate, interest_amount_ngn, total_repayable_ngn, amount_paid_ngn,
          remaining_balance_ngn, daily_installment_ngn, weekly_installment_ngn,
          monthly_installment_ngn, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,0,$10,$11,$12,$13,'pending_guarantors')`,
      [
        loanId,
        borrowerId,
        cleanPart.slice(0, 120),
        String(partCategory || "spare_parts").slice(0, 60),
        String(partDetails || "").slice(0, 500),
        quote.principalNgn,
        quote.tenorMonths,
        quote.interestRate,
        quote.interestAmountNgn,
        quote.totalRepayableNgn,
        quote.dailyInstallmentNgn,
        quote.weeklyInstallmentNgn,
        quote.monthlyInstallmentNgn,
      ]
    );

    for (const gDriver of resolvedGuarantors) {
      await client.query(
        `INSERT INTO ghix_guarantors (id, loan_id, guarantor_driver_id, status)
         VALUES ($1, $2, $3, 'pending')`,
        [createId(), loanId, gDriver.id]
      );
    }

    await client.query("COMMIT");
    return getDriverGhixOverview(borrowerId);
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

async function respondToGuarantee(guarantorDriverId, guaranteeId, action) {
  const pool = getPostgresPool();
  const gDriverId = recordId(guarantorDriverId);
  const gId = recordId(guaranteeId);
  if (!["accept", "decline"].includes(action)) {
    const err = new Error("Action must be 'accept' or 'decline'");
    err.statusCode = 400;
    throw err;
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const rowRes = await client.query(
      `SELECT g.*, l.status AS loan_status, l.tenor_months, l.driver_id AS borrower_id
       FROM ghix_guarantors g
       JOIN ghix_loans l ON l.id = g.loan_id
       WHERE g.id = $1 AND g.guarantor_driver_id = $2
       FOR UPDATE`,
      [gId, gDriverId]
    );
    const row = rowRes.rows[0];
    if (!row) {
      const err = new Error("Guarantee request not found");
      err.statusCode = 404;
      throw err;
    }
    if (row.status !== "pending" || row.loan_status !== "pending_guarantors") {
      const err = new Error("This guarantee request has already been processed");
      err.statusCode = 409;
      throw err;
    }

    if (action === "accept") {
      const driverRes = await client.query(`SELECT id, email, data, created_at FROM drivers WHERE id = $1`, [gDriverId]);
      const hasLoan = await driverHasOutstandingGhixObligation(client, gDriverId);
      const check = validateGuarantorEligibility(driverRes.rows[0], {
        borrowerId: row.borrower_id,
        hasOutstandingLoan: hasLoan,
      });
      if (!check.eligible) {
        const err = new Error(check.reason);
        err.statusCode = 400;
        throw err;
      }

      await client.query(
        `UPDATE ghix_guarantors SET status = 'accepted', responded_at = now() WHERE id = $1`,
        [gId]
      );

      const countRes = await client.query(
        `SELECT count(*)::int AS accepted_count
         FROM ghix_guarantors
         WHERE loan_id = $1 AND status = 'accepted'`,
        [row.loan_id]
      );
      if (countRes.rows[0].accepted_count >= GHIX_REQUIRED_GUARANTORS) {
        const dueDate = new Date();
        dueDate.setDate(dueDate.getDate() + Number(row.tenor_months) * 30);
        await client.query(
          `UPDATE ghix_loans
           SET status = 'active', approved_at = now(), due_date = $2, updated_at = now()
           WHERE id = $1 AND status = 'pending_guarantors'`,
          [row.loan_id, dueDate.toISOString()]
        );
      }
    } else {
      await client.query(
        `UPDATE ghix_guarantors SET status = 'declined', responded_at = now() WHERE id = $1`,
        [gId]
      );
    }

    await client.query("COMMIT");
    return getDriverGhixOverview(gDriverId);
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

async function replaceDeclinedGuarantor(borrowerDriverId, loanId, guarantorRowId, newIdentifier) {
  const pool = getPostgresPool();
  const borrowerId = recordId(borrowerDriverId);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const loanRes = await client.query(
      `SELECT * FROM ghix_loans WHERE id = $1 AND driver_id = $2 FOR UPDATE`,
      [recordId(loanId), borrowerId]
    );
    const loan = loanRes.rows[0];
    if (!loan || loan.status !== "pending_guarantors") {
      const err = new Error("Pending GHIX loan not found");
      err.statusCode = 404;
      throw err;
    }

    const existingRes = await client.query(
      `SELECT * FROM ghix_guarantors WHERE loan_id = $1`,
      [loan.id]
    );
    const target = existingRes.rows.find((g) => g.id === recordId(guarantorRowId));
    if (!target || target.status !== "declined") {
      const err = new Error("Only a declined guarantor can be replaced");
      err.statusCode = 400;
      throw err;
    }

    const candidate = await findDriverByIdentifier(client, newIdentifier);
    if (!candidate) {
      const err = new Error("Replacement driver not found on TagRide");
      err.statusCode = 404;
      throw err;
    }
    if (existingRes.rows.some((g) => g.guarantor_driver_id === candidate.id && g.id !== target.id)) {
      const err = new Error("This driver is already listed as a guarantor on this request");
      err.statusCode = 409;
      throw err;
    }
    const hasLoan = await driverHasOutstandingGhixObligation(client, candidate.id);
    const check = validateGuarantorEligibility(candidate, {
      borrowerId,
      hasOutstandingLoan: hasLoan,
    });
    if (!check.eligible) {
      const err = new Error(check.reason);
      err.statusCode = 400;
      throw err;
    }

    await client.query(
      `UPDATE ghix_guarantors
       SET guarantor_driver_id = $2, status = 'pending', responded_at = NULL
       WHERE id = $1`,
      [target.id, candidate.id]
    );

    await client.query("COMMIT");
    return getDriverGhixOverview(borrowerId);
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

async function debitDriverWalletTx(client, driverId, amountNgn, description, allowOverdraft = false) {
  const res = await client.query(`SELECT data FROM drivers WHERE id = $1 FOR UPDATE`, [driverId]);
  const data = res.rows[0]?.data || {};
  const wallet = data.wallet || { balance: 0, debtLimit: -1000, transactions: [] };
  const currentBalance = Number(wallet.balance || 0);
  if (!allowOverdraft && currentBalance < amountNgn) {
    const err = new Error(
      `Insufficient wallet balance (₦${currentBalance.toLocaleString()}). Top up or pay via bank transfer/cash.`
    );
    err.statusCode = 400;
    err.code = "INSUFFICIENT_WALLET_BALANCE";
    throw err;
  }
  const nextBalance = currentBalance - amountNgn;
  const txEntry = {
    type: "debit",
    amount: amountNgn,
    description,
    timestamp: new Date().toISOString(),
  };
  const nextWallet = {
    ...wallet,
    balance: nextBalance,
    transactions: [...(Array.isArray(wallet.transactions) ? wallet.transactions : []), txEntry].slice(-100),
  };
  await client.query(
    `UPDATE drivers SET data = jsonb_set(data, '{wallet}', $2::jsonb, true), updated_at = now() WHERE id = $1`,
    [driverId, JSON.stringify(nextWallet)]
  );
  return nextBalance;
}

async function makeGhixRepayment(borrowerDriverId, loanId, { amountNgn, paymentMethod = "wallet", reference = "" }) {
  const pool = getPostgresPool();
  const driverId = recordId(borrowerDriverId);
  const rawAmount = Math.round(Number(amountNgn));
  if (!Number.isFinite(rawAmount) || rawAmount < GHIX_MIN_REPAYMENT_NGN) {
    const err = new Error(`Minimum little-by-little repayment is ₦${GHIX_MIN_REPAYMENT_NGN.toLocaleString()}`);
    err.statusCode = 400;
    throw err;
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const loanRes = await client.query(
      `SELECT * FROM ghix_loans WHERE id = $1 AND driver_id = $2 FOR UPDATE`,
      [recordId(loanId), driverId]
    );
    const loan = loanRes.rows[0];
    if (!loan) {
      const err = new Error("GHIX loan not found");
      err.statusCode = 404;
      throw err;
    }
    if (!["active", "defaulted"].includes(loan.status)) {
      const err = new Error("Repayments can only be made on active GHIX loans");
      err.statusCode = 409;
      throw err;
    }

    const remainingBefore = Number(loan.remaining_balance_ngn || 0);
    if (remainingBefore <= 0) {
      const err = new Error("This GHIX loan is already fully paid off");
      err.statusCode = 409;
      throw err;
    }
    const payAmount = Math.min(rawAmount, remainingBefore);
    const method = ["wallet", "bank_transfer", "card", "cash"].includes(paymentMethod)
      ? paymentMethod
      : "wallet";

    if (method === "wallet") {
      await debitDriverWalletTx(client, driverId, payAmount, `GHIX parts repayment: ${loan.part_name}`);
    }

    const nextPaid = Number(loan.amount_paid_ngn || 0) + payAmount;
    const nextRemaining = Math.max(0, remainingBefore - payAmount);
    const paidOff = nextRemaining <= 0;

    await client.query(
      `INSERT INTO ghix_repayments (id, loan_id, payer_driver_id, payer_role, amount_ngn, payment_method, reference)
       VALUES ($1, $2, $3, 'borrower', $4, $5, $6)`,
      [createId(), loan.id, driverId, payAmount, method, reference || `GHIX-${Date.now()}`]
    );

    await client.query(
      `UPDATE ghix_loans
       SET amount_paid_ngn = $2,
           remaining_balance_ngn = $3,
           status = CASE WHEN $4 THEN 'paid_off' ELSE status END,
           paid_off_at = CASE WHEN $4 THEN now() ELSE paid_off_at END,
           updated_at = now()
       WHERE id = $1`,
      [loan.id, nextPaid, nextRemaining, paidOff]
    );

    if (paidOff) {
      await client.query(
        `UPDATE ghix_guarantors SET status = 'settled' WHERE loan_id = $1 AND status IN ('accepted', 'charged')`,
        [loan.id]
      );
    }

    await client.query("COMMIT");
    return {
      paidAmountNgn: payAmount,
      remainingBalanceNgn: nextRemaining,
      paidOff,
      overview: await getDriverGhixOverview(driverId),
    };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

async function triggerLoanDefault(loanId) {
  const pool = getPostgresPool();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const loanRes = await client.query(
      `SELECT l.*, d.email AS borrower_email, d.data AS borrower_data
       FROM ghix_loans l
       JOIN drivers d ON d.id = l.driver_id
       WHERE l.id = $1 FOR UPDATE`,
      [recordId(loanId)]
    );
    const loan = loanRes.rows[0];
    if (!loan) {
      const err = new Error("GHIX loan not found");
      err.statusCode = 404;
      throw err;
    }
    if (loan.status !== "active") {
      const err = new Error(`Only active loans can be defaulted (current status: ${loan.status})`);
      err.statusCode = 409;
      throw err;
    }
    const remaining = Number(loan.remaining_balance_ngn || 0);
    if (remaining <= 0) {
      const err = new Error("Loan has no unpaid balance");
      err.statusCode = 409;
      throw err;
    }

    const guarantorsRes = await client.query(
      `SELECT * FROM ghix_guarantors WHERE loan_id = $1 AND status = 'accepted' ORDER BY created_at ASC FOR UPDATE`,
      [loan.id]
    );
    const guarantors = guarantorsRes.rows;
    if (!guarantors.length) {
      const err = new Error("No accepted guarantors found on this loan");
      err.statusCode = 409;
      throw err;
    }

    const shares = computeDefaultGuarantorShares(remaining, guarantors.length);
    const borrowerName = formatDriverName(loan.borrower_data, loan.borrower_email);

    await client.query(
      `UPDATE ghix_loans SET status = 'defaulted', defaulted_at = now(), updated_at = now() WHERE id = $1`,
      [loan.id]
    );

    const chargedGuarantors = [];
    for (let i = 0; i < guarantors.length; i += 1) {
      const g = guarantors[i];
      const share = shares[i];
      await client.query(
        `UPDATE ghix_guarantors
         SET status = 'charged', liability_amount_ngn = $2, charged_at = now()
         WHERE id = $1`,
        [g.id, share]
      );
      await debitDriverWalletTx(
        client,
        g.guarantor_driver_id,
        share,
        `GHIX default guarantee recovery (${i + 1}/${guarantors.length}) for ${borrowerName} — ${loan.part_name}`,
        true
      );
      chargedGuarantors.push({
        guaranteeId: g.id,
        guarantorDriverId: g.guarantor_driver_id,
        shareAmountNgn: share,
      });
    }

    await client.query("COMMIT");
    return {
      loanId: loan.id,
      status: "defaulted",
      remainingBalanceNgn: remaining,
      guarantorsCharged: chargedGuarantors,
    };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

async function payGuarantorLiability(guarantorDriverId, guaranteeId, { amountNgn, paymentMethod = "wallet" }) {
  const pool = getPostgresPool();
  const gDriverId = recordId(guarantorDriverId);
  const rawAmount = Math.round(Number(amountNgn));
  if (!Number.isFinite(rawAmount) || rawAmount < GHIX_MIN_REPAYMENT_NGN) {
    const err = new Error(`Minimum repayment is ₦${GHIX_MIN_REPAYMENT_NGN.toLocaleString()}`);
    err.statusCode = 400;
    throw err;
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const gRes = await client.query(
      `SELECT g.*, l.part_name, l.amount_paid_ngn, l.remaining_balance_ngn
       FROM ghix_guarantors g
       JOIN ghix_loans l ON l.id = g.loan_id
       WHERE g.id = $1 AND g.guarantor_driver_id = $2
       FOR UPDATE`,
      [recordId(guaranteeId), gDriverId]
    );
    const g = gRes.rows[0];
    if (!g || g.status !== "charged") {
      const err = new Error("No active guarantor liability found");
      err.statusCode = 404;
      throw err;
    }

    const liabilityLeft = Math.max(0, Number(g.liability_amount_ngn || 0) - Number(g.paid_amount_ngn || 0));
    const payAmount = Math.min(rawAmount, liabilityLeft);
    if (payAmount <= 0) {
      const err = new Error("Your guarantor share is already settled");
      err.statusCode = 409;
      throw err;
    }

    const method = ["wallet", "bank_transfer", "card", "cash"].includes(paymentMethod)
      ? paymentMethod
      : "wallet";
    if (method === "wallet") {
      await debitDriverWalletTx(client, gDriverId, payAmount, `GHIX guarantor share payment: ${g.part_name}`);
    }

    const nextGPaid = Number(g.paid_amount_ngn || 0) + payAmount;
    const settled = nextGPaid >= Number(g.liability_amount_ngn || 0);

    await client.query(
      `UPDATE ghix_guarantors
       SET paid_amount_ngn = $2, status = CASE WHEN $3 THEN 'settled' ELSE status END
       WHERE id = $1`,
      [g.id, nextGPaid, settled]
    );

    await client.query(
      `INSERT INTO ghix_repayments (id, loan_id, payer_driver_id, payer_role, amount_ngn, payment_method, reference)
       VALUES ($1, $2, $3, 'guarantor', $4, $5, $6)`,
      [createId(), g.loan_id, gDriverId, payAmount, method, `GHIX-GUAR-${Date.now()}`]
    );

    const nextLoanPaid = Number(g.amount_paid_ngn || 0) + payAmount;
    const nextLoanRemaining = Math.max(0, Number(g.remaining_balance_ngn || 0) - payAmount);
    await client.query(
      `UPDATE ghix_loans
       SET amount_paid_ngn = $2,
           remaining_balance_ngn = $3,
           status = CASE WHEN $3 <= 0 THEN 'paid_off' ELSE status END,
           paid_off_at = CASE WHEN $3 <= 0 THEN now() ELSE paid_off_at END,
           updated_at = now()
       WHERE id = $1`,
      [g.loan_id, nextLoanPaid, nextLoanRemaining]
    );

    await client.query("COMMIT");
    return getDriverGhixOverview(gDriverId);
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

async function listAllGhixLoans({ status = "all", limit = 50 } = {}) {
  const pool = getPostgresPool();
  const params = [];
  let where = "";
  if (status && status !== "all") {
    params.push(status);
    where = `WHERE l.status = $1`;
  }
  params.push(Math.min(100, Number(limit) || 50));
  const res = await pool.query(
    `SELECT l.*, d.email AS borrower_email, d.data AS borrower_data
     FROM ghix_loans l
     JOIN drivers d ON d.id = l.driver_id
     ${where}
     ORDER BY l.created_at DESC
     LIMIT $${params.length}`,
    params
  );
  return res.rows.map((row) => ({
    ...mapLoanRow(row),
    borrowerName: formatDriverName(row.borrower_data, row.borrower_email),
    borrowerEmail: row.borrower_email,
    borrowerPhone: row.borrower_data?.phone || "",
  }));
}

module.exports = {
  GHIX_PLANS,
  GHIX_REQUIRED_GUARANTORS,
  GHIX_MIN_TENURE_DAYS,
  GHIX_MIN_PRINCIPAL_NGN,
  GHIX_MAX_PRINCIPAL_NGN,
  calculateGhixQuote,
  getTenureDays,
  validateGuarantorEligibility,
  computeDefaultGuarantorShares,
  checkGuarantorByIdentifier,
  getDriverGhixOverview,
  createGhixLoanRequest,
  respondToGuarantee,
  replaceDeclinedGuarantor,
  makeGhixRepayment,
  triggerLoanDefault,
  payGuarantorLiability,
  listAllGhixLoans,
};

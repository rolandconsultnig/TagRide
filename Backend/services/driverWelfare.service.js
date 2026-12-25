const { getPostgresPool } = require("../config/postgres");
const { createId, recordId } = require("../database/ids");

const HMO_PLANS = {
  bronze: {
    tier: "bronze",
    name: "Bronze HMO (Driver Only)",
    weeklyAmountNgn: 1500,
    maxDependents: 0,
    coverageSummary: "General consultations, malaria/typhoid lab tests, basic drugs & emergency care at partner clinics.",
  },
  silver: {
    tier: "silver",
    name: "Silver HMO (Driver + 1)",
    weeklyAmountNgn: 3500,
    maxDependents: 1,
    coverageSummary: "Outpatient & lab diagnostics, minor procedures, dental/optical basics, plus 1 family member.",
  },
  gold: {
    tier: "gold",
    name: "Gold HMO (Family · Up to 4)",
    weeklyAmountNgn: 6500,
    maxDependents: 3,
    coverageSummary: "Full family cover (spouse + 2 children), hospital admissions, maternity, surgeries & nationwide hospitals.",
  },
  platinum: {
    tier: "platinum",
    name: "Platinum HMO (Executive · Up to 6)",
    weeklyAmountNgn: 11000,
    maxDependents: 5,
    coverageSummary: "VIP private hospital network, specialist care, ambulance evacuation & comprehensive surgery cover.",
  },
};

const INSURANCE_PLANS = {
  third_party: {
    tier: "third_party",
    name: "Third-Party Statutory Motor",
    annualPremiumNgn: 15000,
    weeklyInstallmentNgn: 350,
    monthlyInstallmentNgn: 1400,
    coverageSummary: "NIID-compliant statutory third-party injury & property damage cover up to ₦3,000,000.",
  },
  third_party_fire_theft: {
    tier: "third_party_fire_theft",
    name: "Third-Party, Fire & Theft",
    annualPremiumNgn: 45000,
    weeklyInstallmentNgn: 1000,
    monthlyInstallmentNgn: 4000,
    coverageSummary: "Third-party liability plus vehicle fire damage and theft protection across Nigeria.",
  },
  comprehensive: {
    tier: "comprehensive",
    name: "Comprehensive Commercial Cover",
    annualPremiumNgn: 120000,
    weeklyInstallmentNgn: 2500,
    monthlyInstallmentNgn: 10500,
    coverageSummary: "Full collision, accident repair, theft, fire, windscreen, towing & passenger liability cover.",
  },
};

function getInsuranceInstallment(plan, frequency = "weekly") {
  if (frequency === "annual") return plan.annualPremiumNgn;
  if (frequency === "monthly") return plan.monthlyInstallmentNgn;
  return plan.weeklyInstallmentNgn;
}

async function debitWalletIfNeeded(client, driverId, amountNgn, description, paymentMethod) {
  if (paymentMethod !== "wallet") return;
  const res = await client.query(`SELECT data FROM drivers WHERE id = $1 FOR UPDATE`, [driverId]);
  const data = res.rows[0]?.data || {};
  const wallet = data.wallet || { balance: 0, debtLimit: -1000, transactions: [] };
  const bal = Number(wallet.balance || 0);
  if (bal < amountNgn) {
    const err = new Error(
      `Insufficient wallet balance (₦${bal.toLocaleString()}). Need ₦${amountNgn.toLocaleString()} or choose Bank Transfer.`
    );
    err.statusCode = 400;
    err.code = "INSUFFICIENT_WALLET_BALANCE";
    throw err;
  }
  const nextWallet = {
    ...wallet,
    balance: bal - amountNgn,
    transactions: [
      ...(Array.isArray(wallet.transactions) ? wallet.transactions : []),
      { type: "debit", amount: amountNgn, description, timestamp: new Date().toISOString() },
    ].slice(-100),
  };
  await client.query(
    `UPDATE drivers SET data = jsonb_set(data, '{wallet}', $2::jsonb, true), updated_at = now() WHERE id = $1`,
    [driverId, JSON.stringify(nextWallet)]
  );
}

async function getDriverWelfareOverview(driverId) {
  const pool = getPostgresPool();
  const id = recordId(driverId);

  const [driverRes, hmoRes, insRes, payRes] = await Promise.all([
    pool.query(`SELECT id, data FROM drivers WHERE id = $1`, [id]),
    pool.query(`SELECT * FROM driver_hmo_enrollments WHERE driver_id = $1`, [id]),
    pool.query(`SELECT * FROM driver_insurance_policies WHERE driver_id = $1`, [id]),
    pool.query(
      `SELECT * FROM driver_welfare_payments WHERE driver_id = $1 ORDER BY created_at DESC LIMIT 20`,
      [id]
    ),
  ]);

  const hmoRow = hmoRes.rows[0];
  const insRow = insRes.rows[0];
  const walletBalance = Number(driverRes.rows[0]?.data?.wallet?.balance || 0);
  const vehicle = driverRes.rows[0]?.data?.vehicle || {};

  return {
    walletBalance,
    vehiclePlate: vehicle.number || "",
    hmoPlans: Object.values(HMO_PLANS),
    insurancePlans: Object.values(INSURANCE_PLANS),
    hmoEnrollment: hmoRow
      ? {
          id: hmoRow.id,
          planTier: hmoRow.plan_tier,
          planName: HMO_PLANS[hmoRow.plan_tier]?.name || hmoRow.plan_tier,
          weeklyAmountNgn: Number(hmoRow.weekly_amount_ngn || 0),
          dependentsCount: Number(hmoRow.dependents_count || 0),
          dependentsNames: hmoRow.dependents_names || "",
          preferredHospital: hmoRow.preferred_hospital || "",
          policyNumber: hmoRow.policy_number,
          autoDeduct: Boolean(hmoRow.auto_deduct),
          weeksPaid: Number(hmoRow.weeks_paid || 0),
          totalContributedNgn: Number(hmoRow.total_contributed_ngn || 0),
          status: hmoRow.status,
          lastPaidAt: hmoRow.last_paid_at,
          nextDueAt: hmoRow.next_due_at,
        }
      : null,
    insurancePolicy: insRow
      ? {
          id: insRow.id,
          planTier: insRow.plan_tier,
          planName: INSURANCE_PLANS[insRow.plan_tier]?.name || insRow.plan_tier,
          paymentFrequency: insRow.payment_frequency,
          installmentAmountNgn: Number(insRow.installment_amount_ngn || 0),
          annualPremiumNgn: Number(insRow.annual_premium_ngn || 0),
          vehiclePlate: insRow.vehicle_plate,
          vehicleModel: insRow.vehicle_model || "",
          vehicleValueNgn: Number(insRow.vehicle_value_ngn || 0),
          policyNumber: insRow.policy_number,
          totalPaidNgn: Number(insRow.total_paid_ngn || 0),
          remainingAnnualNgn: Math.max(
            0,
            Number(insRow.annual_premium_ngn || 0) - Number(insRow.total_paid_ngn || 0)
          ),
          status: insRow.status,
          startsAt: insRow.starts_at,
          expiresAt: insRow.expires_at,
          lastPaidAt: insRow.last_paid_at,
        }
      : null,
    recentPayments: payRes.rows.map((p) => ({
      id: p.id,
      welfareType: p.welfare_type,
      planTier: p.plan_tier,
      amountNgn: Number(p.amount_ngn || 0),
      paymentMethod: p.payment_method,
      reference: p.reference || "",
      createdAt: p.created_at,
    })),
  };
}

async function enrollOrUpdateHmo(
  driverId,
  { planTier, dependentsCount = 0, dependentsNames = "", preferredHospital = "", autoDeduct = false, payFirstWeek = true, paymentMethod = "wallet" }
) {
  const plan = HMO_PLANS[String(planTier || "").toLowerCase()];
  if (!plan) {
    const err = new Error("Select a valid HMO category: bronze, silver, gold, or platinum");
    err.statusCode = 400;
    throw err;
  }
  const safeDeps = Math.min(plan.maxDependents, Math.max(0, Number(dependentsCount) || 0));
  const method = ["wallet", "bank_transfer", "card"].includes(paymentMethod) ? paymentMethod : "wallet";
  const id = recordId(driverId);
  const pool = getPostgresPool();
  const client = await pool.connect();

  try {
    await client.query("BEGIN");
    const existingRes = await client.query(
      `SELECT * FROM driver_hmo_enrollments WHERE driver_id = $1 FOR UPDATE`,
      [id]
    );
    const existing = existingRes.rows[0];
    const policyNumber =
      existing?.policy_number || `TR-HMO-${Math.floor(100000 + Math.random() * 900000)}`;

    let weeksAdded = 0;
    let amountPaid = 0;
    if (payFirstWeek) {
      amountPaid = plan.weeklyAmountNgn;
      weeksAdded = 1;
      await debitWalletIfNeeded(
        client,
        id,
        amountPaid,
        `Weekly HMO contribution (${plan.name})`,
        method
      );
      await client.query(
        `INSERT INTO driver_welfare_payments (id, driver_id, welfare_type, plan_tier, amount_ngn, payment_method, reference)
         VALUES ($1,$2,'hmo',$3,$4,$5,$6)`,
        [createId(), id, plan.tier, amountPaid, method, `${policyNumber}-W${Date.now()}`]
      );
    }

    const nextDue = new Date(Date.now() + 7 * 86_400_000).toISOString();
    if (existing) {
      await client.query(
        `UPDATE driver_hmo_enrollments
         SET plan_tier = $2,
             weekly_amount_ngn = $3,
             dependents_count = $4,
             dependents_names = $5,
             preferred_hospital = $6,
             auto_deduct = $7,
             weeks_paid = weeks_paid + $8,
             total_contributed_ngn = total_contributed_ngn + $9,
             status = 'active',
             last_paid_at = CASE WHEN $8 > 0 THEN now() ELSE last_paid_at END,
             next_due_at = CASE WHEN $8 > 0 THEN $10 ELSE COALESCE(next_due_at, $10) END,
             updated_at = now()
         WHERE driver_id = $1`,
        [
          id,
          plan.tier,
          plan.weeklyAmountNgn,
          safeDeps,
          String(dependentsNames || "").slice(0, 250),
          String(preferredHospital || "").slice(0, 140),
          Boolean(autoDeduct),
          weeksAdded,
          amountPaid,
          nextDue,
        ]
      );
    } else {
      await client.query(
        `INSERT INTO driver_hmo_enrollments
           (id, driver_id, plan_tier, weekly_amount_ngn, dependents_count, dependents_names,
            preferred_hospital, policy_number, auto_deduct, weeks_paid, total_contributed_ngn,
            status, last_paid_at, next_due_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'active', $12, $13)`,
        [
          createId(),
          id,
          plan.tier,
          plan.weeklyAmountNgn,
          safeDeps,
          String(dependentsNames || "").slice(0, 250),
          String(preferredHospital || "").slice(0, 140),
          policyNumber,
          Boolean(autoDeduct),
          weeksAdded,
          amountPaid,
          weeksAdded > 0 ? new Date().toISOString() : null,
          nextDue,
        ]
      );
    }
    await client.query("COMMIT");
    return getDriverWelfareOverview(id);
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

async function contributeWeeklyHmo(driverId, { weeks = 1, paymentMethod = "wallet" } = {}) {
  const numWeeks = Math.min(12, Math.max(1, Math.round(Number(weeks) || 1)));
  const method = ["wallet", "bank_transfer", "card"].includes(paymentMethod) ? paymentMethod : "wallet";
  const id = recordId(driverId);
  const pool = getPostgresPool();
  const client = await pool.connect();

  try {
    await client.query("BEGIN");
    const res = await client.query(
      `SELECT * FROM driver_hmo_enrollments WHERE driver_id = $1 FOR UPDATE`,
      [id]
    );
    const enrollment = res.rows[0];
    if (!enrollment) {
      const err = new Error("Enroll in an HMO plan first before making a weekly contribution");
      err.statusCode = 404;
      throw err;
    }
    const plan = HMO_PLANS[enrollment.plan_tier];
    const amountNgn = Math.round(Number(enrollment.weekly_amount_ngn || plan?.weeklyAmountNgn || 1500) * numWeeks);
    await debitWalletIfNeeded(
      client,
      id,
      amountNgn,
      `HMO weekly contribution (${numWeeks} wk · ${plan?.name || enrollment.plan_tier})`,
      method
    );

    const baseDate = enrollment.next_due_at && new Date(enrollment.next_due_at).getTime() > Date.now()
      ? new Date(enrollment.next_due_at).getTime()
      : Date.now();
    const nextDue = new Date(baseDate + numWeeks * 7 * 86_400_000).toISOString();

    await client.query(
      `UPDATE driver_hmo_enrollments
       SET weeks_paid = weeks_paid + $2,
           total_contributed_ngn = total_contributed_ngn + $3,
           status = 'active',
           last_paid_at = now(),
           next_due_at = $4,
           updated_at = now()
       WHERE driver_id = $1`,
      [id, numWeeks, amountNgn, nextDue]
    );

    await client.query(
      `INSERT INTO driver_welfare_payments (id, driver_id, welfare_type, plan_tier, amount_ngn, payment_method, reference)
       VALUES ($1,$2,'hmo',$3,$4,$5,$6)`,
      [createId(), id, enrollment.plan_tier, amountNgn, method, `${enrollment.policy_number}-W${Date.now()}`]
    );

    await client.query("COMMIT");
    return getDriverWelfareOverview(id);
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

async function enrollOrPayInsurance(
  driverId,
  { planTier, paymentFrequency = "weekly", vehiclePlate = "", vehicleModel = "", vehicleValueNgn = 0, paymentMethod = "wallet" }
) {
  const plan = INSURANCE_PLANS[String(planTier || "").toLowerCase()];
  if (!plan) {
    const err = new Error("Select a valid car insurance category: third_party, third_party_fire_theft, or comprehensive");
    err.statusCode = 400;
    throw err;
  }
  const freq = ["weekly", "monthly", "annual"].includes(paymentFrequency) ? paymentFrequency : "weekly";
  const installment = getInsuranceInstallment(plan, freq);
  const method = ["wallet", "bank_transfer", "card"].includes(paymentMethod) ? paymentMethod : "wallet";
  const id = recordId(driverId);
  const pool = getPostgresPool();
  const client = await pool.connect();

  try {
    await client.query("BEGIN");
    const [drvRes, existingRes] = await Promise.all([
      client.query(`SELECT data FROM drivers WHERE id = $1`, [id]),
      client.query(`SELECT * FROM driver_insurance_policies WHERE driver_id = $1 FOR UPDATE`, [id]),
    ]);
    const existing = existingRes.rows[0];
    const plate =
      String(vehiclePlate || "").trim().toUpperCase() ||
      existing?.vehicle_plate ||
      String(drvRes.rows[0]?.data?.vehicle?.number || "UNASSIGNED").toUpperCase();
    const policyNumber =
      existing?.policy_number || `TR-INS-${Math.floor(100000 + Math.random() * 900000)}`;

    await debitWalletIfNeeded(
      client,
      id,
      installment,
      `Car insurance ${freq} payment (${plan.name})`,
      method
    );

    const expiresAt = new Date(Date.now() + 365 * 86_400_000).toISOString();
    if (existing) {
      await client.query(
        `UPDATE driver_insurance_policies
         SET plan_tier = $2,
             payment_frequency = $3,
             installment_amount_ngn = $4,
             annual_premium_ngn = $5,
             vehicle_plate = $6,
             vehicle_model = COALESCE(NULLIF($7, ''), vehicle_model),
             vehicle_value_ngn = CASE WHEN $8 > 0 THEN $8 ELSE vehicle_value_ngn END,
             total_paid_ngn = total_paid_ngn + $4,
             status = 'active',
             last_paid_at = now(),
             expires_at = GREATEST(expires_at, $9::timestamptz),
             updated_at = now()
         WHERE driver_id = $1`,
        [
          id,
          plan.tier,
          freq,
          installment,
          plan.annualPremiumNgn,
          plate,
          String(vehicleModel || "").slice(0, 100),
          Math.max(0, Number(vehicleValueNgn) || 0),
          expiresAt,
        ]
      );
    } else {
      await client.query(
        `INSERT INTO driver_insurance_policies
           (id, driver_id, plan_tier, payment_frequency, installment_amount_ngn, annual_premium_ngn,
            vehicle_plate, vehicle_model, vehicle_value_ngn, policy_number, total_paid_ngn,
            status, starts_at, expires_at, last_paid_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$5,'active',now(),$11,now())`,
        [
          createId(),
          id,
          plan.tier,
          freq,
          installment,
          plan.annualPremiumNgn,
          plate,
          String(vehicleModel || "").slice(0, 100),
          Math.max(0, Number(vehicleValueNgn) || 0),
          policyNumber,
          expiresAt,
        ]
      );
    }

    await client.query(
      `INSERT INTO driver_welfare_payments (id, driver_id, welfare_type, plan_tier, amount_ngn, payment_method, reference)
       VALUES ($1,$2,'insurance',$3,$4,$5,$6)`,
      [createId(), id, plan.tier, installment, method, `${policyNumber}-${Date.now()}`]
    );

    await client.query("COMMIT");
    return getDriverWelfareOverview(id);
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

async function getOfficeWelfareOverview() {
  const pool = getPostgresPool();
  const [hmoRes, insRes, payRes] = await Promise.all([
    pool.query(`
      SELECT e.*, d.email AS driver_email, d.data AS driver_data
      FROM driver_hmo_enrollments e
      LEFT JOIN drivers d ON d.id = e.driver_id
      ORDER BY e.updated_at DESC
      LIMIT 100
    `),
    pool.query(`
      SELECT p.*, d.email AS driver_email, d.data AS driver_data
      FROM driver_insurance_policies p
      LEFT JOIN drivers d ON d.id = p.driver_id
      ORDER BY p.updated_at DESC
      LIMIT 100
    `),
    pool.query(`
      SELECT w.*, d.email AS driver_email, d.data AS driver_data
      FROM driver_welfare_payments w
      LEFT JOIN drivers d ON d.id = w.driver_id
      ORDER BY w.created_at DESC
      LIMIT 60
    `),
  ]);

  const driverName = (data, email) => {
    const fn = data?.fullname;
    return [fn?.firstname, fn?.lastname].filter(Boolean).join(" ").trim() || email || "Driver";
  };

  const hmoEnrollments = hmoRes.rows.map((r) => ({
    id: r.id,
    driverId: r.driver_id,
    driverName: driverName(r.driver_data, r.driver_email),
    driverPhone: r.driver_data?.phone || "",
    planTier: r.plan_tier,
    planName: HMO_PLANS[r.plan_tier]?.name || r.plan_tier,
    weeklyAmountNgn: Number(r.weekly_amount_ngn || 0),
    dependentsCount: Number(r.dependents_count || 0),
    preferredHospital: r.preferred_hospital || "",
    policyNumber: r.policy_number,
    weeksPaid: Number(r.weeks_paid || 0),
    totalContributedNgn: Number(r.total_contributed_ngn || 0),
    status: r.status,
    nextDueAt: r.next_due_at,
  }));

  const insurancePolicies = insRes.rows.map((r) => ({
    id: r.id,
    driverId: r.driver_id,
    driverName: driverName(r.driver_data, r.driver_email),
    driverPhone: r.driver_data?.phone || "",
    planTier: r.plan_tier,
    planName: INSURANCE_PLANS[r.plan_tier]?.name || r.plan_tier,
    paymentFrequency: r.payment_frequency,
    installmentAmountNgn: Number(r.installment_amount_ngn || 0),
    annualPremiumNgn: Number(r.annual_premium_ngn || 0),
    vehiclePlate: r.vehicle_plate,
    vehicleModel: r.vehicle_model || "",
    policyNumber: r.policy_number,
    totalPaidNgn: Number(r.total_paid_ngn || 0),
    status: r.status,
    expiresAt: r.expires_at,
  }));

  const recentPayments = payRes.rows.map((r) => ({
    id: r.id,
    driverId: r.driver_id,
    driverName: driverName(r.driver_data, r.driver_email),
    welfareType: r.welfare_type,
    planTier: r.plan_tier,
    amountNgn: Number(r.amount_ngn || 0),
    paymentMethod: r.payment_method,
    reference: r.reference || "",
    createdAt: r.created_at,
  }));

  return {
    summary: {
      activeHmoCount: hmoEnrollments.filter((h) => h.status === "active").length,
      activeInsuranceCount: insurancePolicies.filter((i) => i.status === "active").length,
      totalHmoContributedNgn: hmoEnrollments.reduce((s, h) => s + h.totalContributedNgn, 0),
      totalInsurancePaidNgn: insurancePolicies.reduce((s, i) => s + i.totalPaidNgn, 0),
    },
    hmoEnrollments,
    insurancePolicies,
    recentPayments,
  };
}

module.exports = {
  HMO_PLANS,
  INSURANCE_PLANS,
  getInsuranceInstallment,
  getDriverWelfareOverview,
  getOfficeWelfareOverview,
  enrollOrUpdateHmo,
  contributeWeeklyHmo,
  enrollOrPayInsurance,
};

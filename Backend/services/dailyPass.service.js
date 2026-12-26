const moment = require("moment-timezone");
const { getPostgresPool } = require("../config/postgres");
const { createId, recordId } = require("../database/ids");

const LAGOS_TZ = "Africa/Lagos";
const DAILY_PASS_DURATION_HOURS = 24;
const DAILY_PASS_DURATION_MS = DAILY_PASS_DURATION_HOURS * 60 * 60 * 1000;
const DAILY_PASS_SWEEP_INTERVAL_MS =
  Number(process.env.DAILY_PASS_SWEEP_INTERVAL_MS) || 30 * 1000;

let sweepTimer = null;
let isSweeping = false;

const DEFAULT_DAILY_PASS_PRICING = {
  ride: 6000,
  car: 6000,
  auto: 6000,
  bike: 6000,
  haulage: 6000,
  cancellationFeeRecipient: "driver",
  firstDayFreeTrialEnabled: true,
  durationHours: DAILY_PASS_DURATION_HOURS,
  expiryRule: "rolling_24h",
};

function formatPassExpiryLabel(expiresAt) {
  if (!expiresAt) return "Runs for 24 hours from activation";
  const m = moment(expiresAt).tz(LAGOS_TZ);
  if (!m.isValid()) return "Runs for 24 hours from activation";
  return `Expires ${m.format("MMM D, hh:mm A")} WAT`;
}

function isPassActiveAt(pass, now = new Date()) {
  if (!pass || pass.status !== "active") return false;
  const expiresMs = new Date(pass.expires_at || pass.expiresAt).getTime();
  return Number.isFinite(expiresMs) && expiresMs > now.getTime();
}

function getLagosPassWindow(now = new Date()) {
  const startsAt = new Date(now);
  const m = moment(startsAt).tz(LAGOS_TZ);
  const passDate = m.format("YYYY-MM-DD");
  const expiresAt = new Date(startsAt.getTime() + DAILY_PASS_DURATION_MS);
  return {
    passDate,
    startsAt,
    expiresAt,
    durationHours: DAILY_PASS_DURATION_HOURS,
    expiresLabel: formatPassExpiryLabel(expiresAt),
  };
}

function resolveServiceType(vehicleType, requestedService) {
  if (requestedService && ["ride", "bike", "haulage"].includes(requestedService)) {
    return requestedService;
  }
  if (vehicleType === "bike") return "bike";
  if (vehicleType === "truck" || vehicleType === "haulage") return "haulage";
  return "ride";
}

async function getDailyPassPricing() {
  try {
    const result = await getPostgresPool().query(
      "SELECT value FROM office_settings WHERE key = 'daily_pass_pricing'"
    );
    const saved = result.rows[0]?.value;
    if (saved && typeof saved === "object") {
      return {
        ...DEFAULT_DAILY_PASS_PRICING,
        ...saved,
        ride: Number(saved.ride ?? saved.car ?? 6000),
        car: Number(saved.car ?? saved.ride ?? 6000),
        auto: Number(saved.auto ?? saved.ride ?? 6000),
        bike: Number(saved.bike ?? 6000),
        haulage: Number(saved.haulage ?? 6000),
      };
    }
  } catch {
    // fallback to defaults when settings table isn't populated
  }
  return { ...DEFAULT_DAILY_PASS_PRICING };
}

async function saveDailyPassPricing(config, updatedBy = null) {
  const current = await getDailyPassPricing();
  const next = {
    ...current,
    ride: Math.max(0, Number(config.ride ?? config.car ?? current.ride)),
    car: Math.max(0, Number(config.car ?? config.ride ?? current.car)),
    auto: Math.max(0, Number(config.auto ?? config.ride ?? current.auto)),
    bike: Math.max(0, Number(config.bike ?? current.bike)),
    haulage: Math.max(0, Number(config.haulage ?? current.haulage)),
    cancellationFeeRecipient:
      config.cancellationFeeRecipient === "platform" ? "platform" : "driver",
    firstDayFreeTrialEnabled: config.firstDayFreeTrialEnabled !== false,
    durationHours: DAILY_PASS_DURATION_HOURS,
    expiryRule: "rolling_24h",
  };

  await getPostgresPool().query(
    `INSERT INTO office_settings (key, category, value, updated_by, updated_at)
     VALUES ('daily_pass_pricing', 'pricing', $1::jsonb, $2, now())
     ON CONFLICT (key) DO UPDATE SET
       value = EXCLUDED.value,
       updated_by = EXCLUDED.updated_by,
       updated_at = now()`,
    [JSON.stringify(next), updatedBy ? recordId(updatedBy) : null]
  );

  return next;
}

async function getActivePassForDriver(driverId) {
  const result = await getPostgresPool().query(
    `SELECT * FROM driver_daily_passes
     WHERE driver_id = $1
       AND status = 'active'
       AND expires_at > now()
     ORDER BY expires_at DESC
     LIMIT 1`,
    [recordId(driverId)]
  );
  return result.rows[0] || null;
}

async function getDriverDailyPassOverview(driverId) {
  const pool = getPostgresPool();
  const id = recordId(driverId);

  const [driverRes, passesRes, pricing, earningsRes] = await Promise.all([
    pool.query(
      "SELECT id, status, vehicle_type, data FROM drivers WHERE id = $1",
      [id]
    ),
    pool.query(
      `SELECT * FROM driver_daily_passes
       WHERE driver_id = $1
       ORDER BY created_at DESC
       LIMIT 30`,
      [id]
    ),
    getDailyPassPricing(),
    pool.query(
      `SELECT
         COALESCE(SUM(CASE WHEN updated_at >= date_trunc('day', now() AT TIME ZONE 'Africa/Lagos') AT TIME ZONE 'Africa/Lagos' AND status = 'completed' THEN COALESCE((data->>'fare')::numeric, 0) ELSE 0 END), 0)::numeric AS today_gross,
         COUNT(*) FILTER (WHERE updated_at >= date_trunc('day', now() AT TIME ZONE 'Africa/Lagos') AT TIME ZONE 'Africa/Lagos' AND status = 'completed')::int AS today_trips,
         COALESCE(SUM(CASE WHEN updated_at >= now() - interval '7 days' AND status = 'completed' THEN COALESCE((data->>'fare')::numeric, 0) ELSE 0 END), 0)::numeric AS weekly_gross,
         COUNT(*) FILTER (WHERE updated_at >= now() - interval '7 days' AND status = 'completed')::int AS weekly_trips,
         COALESCE(SUM(CASE WHEN updated_at >= now() - interval '30 days' AND status = 'completed' THEN COALESCE((data->>'fare')::numeric, 0) ELSE 0 END), 0)::numeric AS monthly_gross,
         COUNT(*) FILTER (WHERE updated_at >= now() - interval '30 days' AND status = 'completed')::int AS monthly_trips,
         COUNT(*) FILTER (WHERE status = 'completed')::int AS total_completed,
         COUNT(*) FILTER (WHERE status = 'cancelled')::int AS total_cancelled
       FROM rides
       WHERE driver_id = $1`,
      [id]
    ),
  ]);

  const driver = driverRes.rows[0];
  if (!driver) return null;

  const passes = passesRes.rows;
  const now = Date.now();
  const activePass =
    passes.find((p) => p.status === "active" && new Date(p.expires_at).getTime() > now) ||
    null;

  const hasUsedFreeTrial = passes.some((p) => p.is_free_trial);
  const serviceType = resolveServiceType(driver.vehicle_type, driver.data?.serviceMode);
  const priceNgn = Number(pricing[serviceType] ?? pricing.ride ?? 6000);
  const walletBalance = Number(driver.data?.wallet?.balance ?? 0);

  const todayDateStr = moment().tz(LAGOS_TZ).format("YYYY-MM-DD");
  const weekCutoff = now - 7 * 24 * 60 * 60 * 1000;
  const monthCutoff = now - 30 * 24 * 60 * 60 * 1000;

  let todayPassPaid = 0;
  let weeklyPassPaid = 0;
  let monthlyPassPaid = 0;

  for (const p of passes) {
    if (p.status === "refunded") continue;
    const amt = Number(p.amount_ngn || 0);
    const createdMs = new Date(p.created_at).getTime();
    const passDateStr =
      p.pass_date instanceof Date
        ? moment(p.pass_date).format("YYYY-MM-DD")
        : String(p.pass_date || "").slice(0, 10);
    if (passDateStr === todayDateStr) todayPassPaid += amt;
    if (createdMs >= weekCutoff) weeklyPassPaid += amt;
    if (createdMs >= monthCutoff) monthlyPassPaid += amt;
  }

  const earn = earningsRes.rows[0] || {};
  const todayGross = Number(earn.today_gross || 0);
  const todayTrips = Number(earn.today_trips || 0);
  const weeklyGross = Number(earn.weekly_gross || 0);
  const weeklyTrips = Number(earn.weekly_trips || 0);
  const monthlyGross = Number(earn.monthly_gross || 0);
  const monthlyTrips = Number(earn.monthly_trips || 0);

  const status = activePass
    ? "active"
    : passes.length > 0
      ? "expired"
      : "not_purchased";

  const remainingMs = activePass
    ? Math.max(0, new Date(activePass.expires_at).getTime() - now)
    : 0;

  return {
    status,
    serviceType,
    priceNgn,
    pricesByService: {
      ride: pricing.ride,
      bike: pricing.bike,
      haulage: pricing.haulage,
    },
    cancellationFeeRecipient: pricing.cancellationFeeRecipient,
    freeTrialEligible: pricing.firstDayFreeTrialEnabled && !hasUsedFreeTrial && !activePass,
    autoBuyDailyPass: Boolean(driver.data?.autoBuyDailyPass),
    walletBalance,
    lowBalanceAlert: walletBalance < priceNgn,
    activePass: activePass
      ? {
          id: activePass.id,
          serviceType: activePass.service_type,
          passDate: activePass.pass_date,
          amountNgn: Number(activePass.amount_ngn),
          paymentMethod: activePass.payment_method,
          isFreeTrial: Boolean(activePass.is_free_trial),
          reference: activePass.reference,
          startsAt: activePass.starts_at,
          expiresAt: activePass.expires_at,
          durationHours: DAILY_PASS_DURATION_HOURS,
          expiresLabel: formatPassExpiryLabel(activePass.expires_at),
          remainingMinutes: Math.ceil(remainingMs / 60000),
          remainingSeconds: Math.ceil(remainingMs / 1000),
        }
      : null,
    history: passes.map((p) => ({
      id: p.id,
      serviceType: p.service_type,
      passDate: p.pass_date,
      amountNgn: Number(p.amount_ngn),
      paymentMethod: p.payment_method,
      status:
        p.status === "active" && new Date(p.expires_at).getTime() <= now
          ? "expired"
          : p.status,
      isFreeTrial: Boolean(p.is_free_trial),
      reference: p.reference,
      notes: p.notes,
      startsAt: p.starts_at,
      expiresAt: p.expires_at,
      createdAt: p.created_at,
    })),
    earnings: {
      todayGross,
      todayPassPaid,
      todayNetProfit: todayGross - todayPassPaid,
      todayTrips,
      avgPerTrip: todayTrips > 0 ? Math.round(todayGross / todayTrips) : 0,
      weeklyGross,
      weeklyPassPaid,
      weeklyNetProfit: weeklyGross - weeklyPassPaid,
      weeklyTrips,
      monthlyGross,
      monthlyPassPaid,
      monthlyNetProfit: monthlyGross - monthlyPassPaid,
      monthlyTrips,
      totalCompleted: Number(earn.total_completed || 0),
      totalCancelled: Number(earn.total_cancelled || 0),
    },
  };
}

async function activateDailyPass({
  driverId,
  paymentMethod = "wallet",
  serviceType = null,
  useFreeTrial = false,
}) {
  const pool = getPostgresPool();
  const id = recordId(driverId);
  const pricing = await getDailyPassPricing();
  const window = getLagosPassWindow();

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const driverRes = await client.query(
      "SELECT id, vehicle_type, data FROM drivers WHERE id = $1 FOR UPDATE",
      [id]
    );
    const driver = driverRes.rows[0];
    if (!driver) {
      const error = new Error("Driver not found");
      error.code = "DRIVER_NOT_FOUND";
      throw error;
    }

    const existingRes = await client.query(
      `SELECT * FROM driver_daily_passes
       WHERE driver_id = $1 AND status = 'active' AND expires_at > now()
       ORDER BY expires_at DESC LIMIT 1`,
      [id]
    );
    if (existingRes.rows[0]) {
      await client.query("COMMIT");
      return { alreadyActive: true, pass: existingRes.rows[0] };
    }

    const resolvedService = resolveServiceType(
      driver.vehicle_type,
      serviceType || driver.data?.serviceMode
    );
    const priceNgn = Number(pricing[resolvedService] ?? pricing.ride ?? 6000);

    let finalMethod = paymentMethod;
    let amountNgn = priceNgn;
    let isFreeTrial = false;
    let notes = `Daily Pass (${resolvedService}) — Keep 100% of fares`;

    if (useFreeTrial) {
      const trialCheck = await client.query(
        "SELECT 1 FROM driver_daily_passes WHERE driver_id = $1 AND is_free_trial = true LIMIT 1",
        [id]
      );
      if (!pricing.firstDayFreeTrialEnabled || trialCheck.rowCount > 0) {
        const error = new Error("First-day free trial has already been used for this account");
        error.code = "FREE_TRIAL_USED";
        throw error;
      }
      finalMethod = "free_trial";
      amountNgn = 0;
      isFreeTrial = true;
      notes = "First Day Free Trial — Keep 100% of fares today";
    } else if (paymentMethod === "wallet") {
      const wallet = driver.data?.wallet || { balance: 0, debtLimit: 0, transactions: [] };
      const currentBalance = Number(wallet.balance || 0);
      if (currentBalance < priceNgn) {
        const error = new Error(
          `Insufficient wallet balance (₦${currentBalance.toLocaleString()}). Top up at least ₦${priceNgn.toLocaleString()} to buy today's Daily Pass.`
        );
        error.code = "INSUFFICIENT_WALLET_BALANCE";
        throw error;
      }
      const nextTransactions = Array.isArray(wallet.transactions)
        ? [...wallet.transactions]
        : [];
      nextTransactions.push({
        type: "daily_pass",
        amount: -priceNgn,
        description: `Daily Pass (${window.passDate}) — 100% fares kept`,
        timestamp: new Date().toISOString(),
      });
      wallet.balance = currentBalance - priceNgn;
      wallet.transactions = nextTransactions;
      await client.query(
        `UPDATE drivers
         SET data = jsonb_set(data, '{wallet}', $2::jsonb, true),
             updated_at = now()
         WHERE id = $1`,
        [id, JSON.stringify(wallet)]
      );
    } else {
      const error = new Error(
        "Top up your TagRide wallet via bank transfer/card or activate your First Day Free Trial."
      );
      error.code = "UNSUPPORTED_PASS_PAYMENT_METHOD";
      throw error;
    }

    const passId = createId();
    const reference = `DP-${window.passDate.replaceAll("-", "")}-${passId.slice(-6).toUpperCase()}`;

    const insertRes = await client.query(
      `INSERT INTO driver_daily_passes
         (id, driver_id, service_type, pass_date, amount_ngn, payment_method, status, is_free_trial, reference, notes, starts_at, expires_at)
       VALUES ($1, $2, $3, $4::date, $5, $6, 'active', $7, $8, $9, $10, $11)
       RETURNING *`,
      [
        passId,
        id,
        resolvedService,
        window.passDate,
        amountNgn,
        finalMethod,
        isFreeTrial,
        reference,
        notes,
        window.startsAt,
        window.expiresAt,
      ]
    );

    if (amountNgn > 0) {
      await client.query(
        `INSERT INTO office_transactions
           (id, reference, booking_type, booking_id, driver_id, tx_type, payment_method, amount_ngn, commission_ngn, vat_ngn, status, notes)
         VALUES ($1, $2, $3, $4, $5, 'payment', $6, $7, $7, 0, 'completed', $8)
         ON CONFLICT (reference) DO NOTHING`,
        [
          createId(),
          reference,
          resolvedService,
          passId,
          id,
          finalMethod,
          amountNgn,
          notes,
        ]
      );
    }

    await client.query("COMMIT");
    return { alreadyActive: false, pass: insertRes.rows[0] };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

async function grantPromoDailyPass({
  driverId,
  serviceType = "ride",
  note = "Promo / Referral Free Daily Pass",
  issuedBy = null,
}) {
  const pool = getPostgresPool();
  const id = recordId(driverId);
  const window = getLagosPassWindow();
  const passId = createId();
  const reference = `PROMO-${window.passDate.replaceAll("-", "")}-${passId.slice(-6).toUpperCase()}`;

  const result = await pool.query(
    `INSERT INTO driver_daily_passes
       (id, driver_id, service_type, pass_date, amount_ngn, payment_method, status, is_free_trial, reference, notes, issued_by, starts_at, expires_at)
     VALUES ($1, $2, $3, $4::date, 0, 'promo', 'active', false, $5, $6, $7, $8, $9)
     RETURNING *`,
    [
      passId,
      id,
      serviceType,
      window.passDate,
      reference,
      note,
      issuedBy ? recordId(issuedBy) : null,
      window.startsAt,
      window.expiresAt,
    ]
  );
  return result.rows[0];
}

async function getOfficeDailyPassReport() {
  const pool = getPostgresPool();
  const todayDate = moment().tz(LAGOS_TZ).format("YYYY-MM-DD");

  const [summaryRes, byServiceRes, recentRes, unpaidOnlineRes, pricing] = await Promise.all([
    pool.query(
      `SELECT
         COALESCE(SUM(amount_ngn) FILTER (WHERE pass_date = $1::date AND status = 'active'), 0)::numeric AS today_sales_ngn,
         COUNT(*) FILTER (WHERE pass_date = $1::date AND status = 'active' AND amount_ngn > 0)::int AS paid_drivers_today,
         COUNT(*) FILTER (WHERE pass_date = $1::date AND status = 'active' AND (is_free_trial = true OR payment_method = 'promo'))::int AS free_promo_today,
         COALESCE(SUM(amount_ngn) FILTER (WHERE created_at >= now() - interval '30 days' AND status != 'refunded'), 0)::numeric AS monthly_sales_ngn
       FROM driver_daily_passes`,
      [todayDate]
    ),
    pool.query(
      `SELECT
         service_type,
         COUNT(*)::int AS pass_count,
         COALESCE(SUM(amount_ngn), 0)::numeric AS revenue_ngn
       FROM driver_daily_passes
       WHERE created_at >= now() - interval '30 days' AND status != 'refunded'
       GROUP BY service_type`,
      []
    ),
    pool.query(
      `SELECT p.*, d.email AS driver_email, d.data->'fullname' AS driver_name, d.vehicle_type
       FROM driver_daily_passes p
       LEFT JOIN drivers d ON d.id = p.driver_id
       ORDER BY p.created_at DESC
       LIMIT 50`
    ),
    pool.query(
      `SELECT COUNT(*)::int AS count
       FROM drivers d
       WHERE d.status = 'active'
         AND NOT EXISTS (
           SELECT 1 FROM driver_daily_passes p
           WHERE p.driver_id = d.id AND p.status = 'active' AND p.expires_at > now()
         )`
    ),
    getDailyPassPricing(),
  ]);

  const s = summaryRes.rows[0] || {};
  return {
    pricing,
    summary: {
      todaySalesNgn: Number(s.today_sales_ngn || 0),
      paidDriversToday: Number(s.paid_drivers_today || 0),
      freePromoToday: Number(s.free_promo_today || 0),
      monthlySalesNgn: Number(s.monthly_sales_ngn || 0),
      onlineWithoutPass: Number(unpaidOnlineRes.rows[0]?.count || 0),
    },
    byService: byServiceRes.rows.map((r) => ({
      serviceType: r.service_type,
      passCount: Number(r.pass_count || 0),
      revenueNgn: Number(r.revenue_ngn || 0),
    })),
    recentPasses: recentRes.rows.map((r) => ({
      id: r.id,
      driverId: r.driver_id,
      driverEmail: r.driver_email,
      driverName: r.driver_name
        ? `${r.driver_name.firstname || ""} ${r.driver_name.lastname || ""}`.trim()
        : r.driver_email,
      vehicleType: r.vehicle_type,
      serviceType: r.service_type,
      passDate: r.pass_date,
      amountNgn: Number(r.amount_ngn || 0),
      paymentMethod: r.payment_method,
      status: r.status,
      isFreeTrial: Boolean(r.is_free_trial),
      reference: r.reference,
      notes: r.notes,
      expiresAt: r.expires_at,
      createdAt: r.created_at,
    })),
  };
}

async function sweepExpiredDailyPasses() {
  if (isSweeping) return { expiredPasses: 0, stoppedDrivers: 0 };
  isSweeping = true;

  try {
    const pool = getPostgresPool();
    const expiredPassesRes = await pool.query(
      `UPDATE driver_daily_passes
       SET status = 'expired'
       WHERE status = 'active'
         AND expires_at <= now()
       RETURNING id, driver_id`
    );

    const stoppedDriversRes = await pool.query(
      `UPDATE drivers d
       SET status = 'inactive',
           updated_at = now()
       WHERE d.status = 'active'
         AND NOT EXISTS (
           SELECT 1
           FROM driver_daily_passes p
           WHERE p.driver_id = d.id
             AND p.status = 'active'
             AND p.expires_at > now()
         )
       RETURNING d.id`
    );

    const expiredPassesCount = expiredPassesRes.rowCount || 0;
    const stoppedDriverIds = stoppedDriversRes.rows.map((r) => String(r.id));
    const notifyIds = Array.from(
      new Set([
        ...expiredPassesRes.rows.map((r) => String(r.driver_id)),
        ...stoppedDriverIds,
      ])
    );

    if (notifyIds.length > 0) {
      const driverTracking = require("./driverTracking.service");
      const { broadcastToOffice, sendMessageToUserId } = require("../socket");
      const nowIso = new Date().toISOString();

      for (const driverId of notifyIds) {
        await driverTracking.removeDriver(driverId).catch(() => {});
        sendMessageToUserId(driverId, {
          event: "daily-pass-expired",
          data: {
            reason: "expired_24h",
            expiredAt: nowIso,
            message:
              "Your 24-hour Daily Pass has expired and stopped automatically. Activate a new 24-hour Daily Pass to continue receiving trips.",
          },
        });
        broadcastToOffice("office:driver-status", {
          driverId,
          status: "offline",
          reason: "daily_pass_expired",
          updatedAt: nowIso,
        });
      }

      broadcastToOffice("office:sync", {
        kind: "daily_pass",
        action: "expired_24h_auto_stop",
        expiredPassesCount,
        stoppedDriversCount: stoppedDriverIds.length,
        updatedAt: nowIso,
      });

      console.log(
        `DailyPass 24h expiry sweep: marked ${expiredPassesCount} pass(es) expired, stopped ${stoppedDriverIds.length} driver(s) automatically`
      );
    }

    return {
      expiredPasses: expiredPassesCount,
      stoppedDrivers: stoppedDriverIds.length,
    };
  } catch (error) {
    console.error("DailyPass 24h expiry sweep failed:", error.message);
    return { expiredPasses: 0, stoppedDrivers: 0 };
  } finally {
    isSweeping = false;
  }
}

function startDailyPassSweeper() {
  if (sweepTimer) return sweepTimer;
  sweepExpiredDailyPasses().catch(() => {});
  sweepTimer = setInterval(() => {
    sweepExpiredDailyPasses().catch(() => {});
  }, DAILY_PASS_SWEEP_INTERVAL_MS);
  sweepTimer.unref();
  return sweepTimer;
}

function stopDailyPassSweeper() {
  if (!sweepTimer) return;
  clearInterval(sweepTimer);
  sweepTimer = null;
}

module.exports = {
  DAILY_PASS_DURATION_HOURS,
  DAILY_PASS_DURATION_MS,
  DEFAULT_DAILY_PASS_PRICING,
  formatPassExpiryLabel,
  isPassActiveAt,
  getLagosPassWindow,
  getDailyPassPricing,
  saveDailyPassPricing,
  getActivePassForDriver,
  getDriverDailyPassOverview,
  activateDailyPass,
  grantPromoDailyPass,
  getOfficeDailyPassReport,
  sweepExpiredDailyPasses,
  startDailyPassSweeper,
  stopDailyPassSweeper,
};

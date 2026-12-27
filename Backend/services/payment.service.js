const crypto = require("crypto");
const { getPostgresPool } = require("../config/postgres");
const { createId, recordId } = require("../database/ids");

const PAYSTACK_BASE = "https://api.paystack.co";
const DEFAULT_PUBLIC_URL = (process.env.APP_PUBLIC_URL || "https://tagride.online").replace(/\/$/, "");
const PAYSTACK_WEBHOOK_CODE = process.env.PAYSTACK_WEBHOOK_CODE || "WHK_51c4be40";

function isPaymentConfigured() {
  return Boolean(
    process.env.PAYSTACK_SECRET_KEY &&
      process.env.PAYSTACK_SECRET_KEY.trim().length > 10
  );
}

function getPaymentConfig() {
  return {
    configured: isPaymentConfigured(),
    provider: "paystack",
    publicKey: process.env.PAYSTACK_PUBLIC_KEY || "",
    webhookCode: PAYSTACK_WEBHOOK_CODE,
    webhookUrl: `${DEFAULT_PUBLIC_URL}/payments/webhook/paystack`,
    callbackUrl: `${DEFAULT_PUBLIC_URL}/payments/callback`,
    channels: ["bank_transfer", "card", "ussd", "bank"],
  };
}

function resolvePaystackEmail(account) {
  const raw = String(account?.email || "").trim().toLowerCase();
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw)) return raw;
  const digits = String(account?.phone || account?._id || "member").replace(/\D/g, "") || "member";
  return `${digits}@pay.tagride.online`;
}

function resolvePaymentPurpose(metadata = {}, channel = "") {
  const raw = String(metadata.purpose || metadata.serviceType || "").trim().toLowerCase();
  if (["daily_pass", "wallet_topup", "pay_later_repay", "ride_payment"].includes(raw)) {
    return raw;
  }
  if (String(channel || "").toLowerCase() === "dedicated_nuban") {
    return "wallet_topup";
  }
  return "wallet_topup";
}

function verifyWebhookSignature(rawBody, signature) {
  if (!isPaymentConfigured() || !signature) return false;
  const payload = Buffer.isBuffer(rawBody)
    ? rawBody.toString("utf8")
    : typeof rawBody === "string"
      ? rawBody
      : JSON.stringify(rawBody || {});
  const expected = crypto
    .createHmac("sha512", process.env.PAYSTACK_SECRET_KEY)
    .update(payload)
    .digest("hex");
  try {
    return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(String(signature)));
  } catch {
    return false;
  }
}

async function paystackRequest(path, { method = "GET", body = null } = {}) {
  if (!isPaymentConfigured()) {
    const err = new Error(
      "Paystack is not configured on the server yet. Add PAYSTACK_SECRET_KEY to the server .env to enable live checkout."
    );
    err.code = "PAYMENT_PROVIDER_UNAVAILABLE";
    throw err;
  }

  const res = await fetch(`${PAYSTACK_BASE}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY.trim()}`,
      "Content-Type": "application/json",
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.status) {
    const err = new Error(json.message || `Paystack request failed (${res.status})`);
    err.code = "PAYMENT_PROVIDER_ERROR";
    err.httpStatus = res.status;
    throw err;
  }
  return json.data;
}

async function initializeTransaction({
  email,
  amountNgn,
  reference,
  channels = ["bank_transfer", "card", "ussd", "bank"],
  metadata = {},
  callbackUrl,
}) {
  if (!isPaymentConfigured()) {
    const err = new Error(
      "Paystack is not configured on the server yet. Add PAYSTACK_SECRET_KEY to enable live payments."
    );
    err.code = "PAYMENT_PROVIDER_UNAVAILABLE";
    throw err;
  }

  const amountKobo = Math.round(Number(amountNgn) * 100);
  if (!Number.isFinite(amountKobo) || amountKobo < 10000) {
    const err = new Error("Minimum NGN payment amount is ₦100");
    err.code = "VALIDATION_ERROR";
    throw err;
  }

  const finalRef =
    reference ||
    `TR-${Date.now()}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;

  const data = await paystackRequest("/transaction/initialize", {
    method: "POST",
    body: {
      email,
      amount: amountKobo,
      currency: "NGN",
      reference: finalRef,
      channels,
      metadata: {
        app: "tagride",
        webhookCode: PAYSTACK_WEBHOOK_CODE,
        ...metadata,
      },
      callback_url: callbackUrl || `${DEFAULT_PUBLIC_URL}/payments/callback`,
    },
  });

  return data;
}

async function verifyTransaction(reference) {
  if (!isPaymentConfigured()) {
    const err = new Error("Payment provider (PAYSTACK_SECRET_KEY) is not configured");
    err.code = "PAYMENT_PROVIDER_UNAVAILABLE";
    throw err;
  }
  return paystackRequest(`/transaction/verify/${encodeURIComponent(reference)}`);
}

async function getOrCreateDedicatedVirtualAccount(driver) {
  if (driver?.virtualAccount?.accountNumber) {
    return driver.virtualAccount;
  }
  const email = resolvePaystackEmail(driver);
  const firstName = driver?.fullname?.firstname || "TagRide";
  const lastName = driver?.fullname?.lastname || "Driver";
  const phone = driver?.phone || "";

  const customer = await paystackRequest("/customer", {
    method: "POST",
    body: {
      email,
      first_name: firstName,
      last_name: lastName,
      phone,
      metadata: {
        app: "tagride",
        driverId: String(driver._id),
      },
    },
  });

  const dva = await paystackRequest("/dedicated_account", {
    method: "POST",
    body: {
      customer: customer.customer_code,
      preferred_bank: process.env.PAYSTACK_DVA_BANK || "wema-bank",
    },
  });

  const record = {
    bankName: dva.bank?.name || "Wema Bank",
    accountNumber: dva.account_number || "",
    accountName: dva.account_name || `${firstName} ${lastName}`.trim(),
    customerCode: customer.customer_code,
    createdAt: new Date().toISOString(),
  };

  if (record.accountNumber) {
    const { updateDriver } = require("../repositories/accounts.repository");
    await updateDriver(driver._id, { virtualAccount: record }).catch(() => {});
  }
  return record;
}

/**
 * Atomically fulfills a verified Paystack transaction exactly once across
 * webhooks, browser callbacks, and explicit /verify/:reference calls.
 */
async function fulfillVerifiedTransaction(verifiedTx) {
  if (!verifiedTx || verifiedTx.status !== "success" || !verifiedTx.reference) {
    return { fulfilled: false, reason: "not_successful" };
  }

  const reference = String(verifiedTx.reference).trim();
  const amountNgn = Math.round(Number(verifiedTx.amount || 0) / 100);
  if (!Number.isFinite(amountNgn) || amountNgn <= 0) {
    return { fulfilled: false, reason: "invalid_amount" };
  }

  const metadata = verifiedTx.metadata && typeof verifiedTx.metadata === "object"
    ? verifiedTx.metadata
    : {};
  const channel = String(verifiedTx.channel || "card");
  const purpose = resolvePaymentPurpose(metadata, channel);
  const pool = getPostgresPool();

  let accountId = metadata.accountId ? recordId(metadata.accountId) : null;
  let userType = metadata.userType || (purpose === "pay_later_repay" || purpose === "ride_payment" ? "user" : "driver");

  // Resolve DVA customer by email when bank transfer arrives via webhook without metadata.accountId
  if (!accountId && verifiedTx.customer?.email) {
    const customerEmail = String(verifiedTx.customer.email).trim().toLowerCase();
    const drvMatch = await pool.query(
      `SELECT id FROM drivers WHERE lower(email) = $1 LIMIT 1`,
      [customerEmail]
    );
    if (drvMatch.rows[0]) {
      accountId = drvMatch.rows[0].id;
      userType = "driver";
    }
  }

  const client = await pool.connect();
  let summaryMessage = `Payment of ₦${amountNgn.toLocaleString()} confirmed via Paystack`;
  let dailyPassActivated = false;
  let walletCreditedNgn = 0;

  try {
    await client.query("BEGIN");

    // Atomic idempotency lock via office_transactions(reference UNIQUE)
    const txType =
      purpose === "daily_pass"
        ? "payment"
        : purpose === "wallet_topup"
          ? "wallet_topup"
          : purpose === "pay_later_repay"
            ? "pay_later_repay"
            : "ride_payment";
    const commissionNgn = purpose === "daily_pass" ? amountNgn : 0;

    const lockRes = await client.query(
      `INSERT INTO office_transactions
         (id, reference, booking_type, booking_id, user_id, driver_id,
          tx_type, payment_method, amount_ngn, commission_ngn, vat_ngn, status, notes)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 0, 'completed', $11)
       ON CONFLICT (reference) DO NOTHING
       RETURNING id`,
      [
        createId(),
        reference,
        metadata.serviceType || "ride",
        metadata.bookingId || null,
        userType === "user" ? accountId : null,
        userType === "driver" ? accountId : null,
        txType,
        `paystack:${channel}`,
        amountNgn,
        commissionNgn,
        `Paystack ${purpose} (${channel})`,
      ]
    );

    if (lockRes.rowCount === 0) {
      await client.query("COMMIT");
      return {
        fulfilled: true,
        alreadyProcessed: true,
        reference,
        amountNgn,
        purpose,
        message: "This Paystack payment was already confirmed and credited.",
      };
    }

    if (purpose === "daily_pass" && accountId && userType === "driver") {
      const dailyPassService = require("./dailyPass.service");
      const pricing = await dailyPassService.getDailyPassPricing();
      const drvRes = await client.query(
        "SELECT id, vehicle_type, data FROM drivers WHERE id = $1 FOR UPDATE",
        [accountId]
      );
      const driverRow = drvRes.rows[0];

      if (driverRow) {
        const serviceType =
          metadata.serviceType && ["ride", "bike", "haulage"].includes(metadata.serviceType)
            ? metadata.serviceType
            : driverRow.vehicle_type === "bike"
              ? "bike"
              : "ride";
        const passPrice = Number(pricing[serviceType] ?? pricing.ride ?? 6000);
        const existingPassRes = await client.query(
          `SELECT id FROM driver_daily_passes
           WHERE driver_id = $1 AND status = 'active' AND expires_at > now()
           LIMIT 1`,
          [accountId]
        );

        let walletCredit = 0;
        if (existingPassRes.rowCount === 0 && amountNgn >= passPrice) {
          const window = dailyPassService.getLagosPassWindow();
          await client.query(
            `INSERT INTO driver_daily_passes
               (id, driver_id, service_type, pass_date, amount_ngn, payment_method, status, is_free_trial, reference, notes, starts_at, expires_at)
             VALUES ($1, $2, $3, $4::date, $5, $6, 'active', false, $7, $8, $9, $10)`,
            [
              createId(),
              accountId,
              serviceType,
              window.passDate,
              passPrice,
              `paystack_${channel}`,
              reference,
              `24-Hour Daily Pass via Paystack (${channel}) — Keep 100% of fares`,
              window.startsAt,
              window.expiresAt,
            ]
          );
          dailyPassActivated = true;
          walletCredit = Math.max(0, amountNgn - passPrice);
          summaryMessage =
            walletCredit > 0
              ? `24-Hour Daily Pass activated + ₦${walletCredit.toLocaleString()} excess added to wallet!`
              : `24-Hour Daily Pass (₦${passPrice.toLocaleString()}) activated! Keep 100% of your fares for 24 hours.`;
        } else {
          // Already has an active pass or paid less than pass price -> credit full amount to wallet
          walletCredit = amountNgn;
          summaryMessage = `₦${amountNgn.toLocaleString()} credited to your Driver Wallet via Paystack.`;
        }

        if (walletCredit > 0) {
          const wallet = driverRow.data?.wallet || { balance: 0, debtLimit: 0, transactions: [] };
          const nextTx = Array.isArray(wallet.transactions) ? [...wallet.transactions] : [];
          nextTx.push({
            type: "topup",
            amount: walletCredit,
            description: `Paystack ${channel} (${reference})`,
            timestamp: new Date().toISOString(),
          });
          wallet.balance = Number(wallet.balance || 0) + walletCredit;
          wallet.transactions = nextTx.slice(-100);
          await client.query(
            `UPDATE drivers
             SET data = jsonb_set(data, '{wallet}', $2::jsonb, true),
                 updated_at = now()
             WHERE id = $1`,
            [accountId, JSON.stringify(wallet)]
          );
          walletCreditedNgn = walletCredit;
        }
      }
    } else if (purpose === "wallet_topup" && accountId && userType === "driver") {
      const drvRes = await client.query(
        "SELECT id, data FROM drivers WHERE id = $1 FOR UPDATE",
        [accountId]
      );
      const driverRow = drvRes.rows[0];
      if (driverRow) {
        const wallet = driverRow.data?.wallet || { balance: 0, debtLimit: 0, transactions: [] };
        const nextTx = Array.isArray(wallet.transactions) ? [...wallet.transactions] : [];
        nextTx.push({
          type: "topup",
          amount: amountNgn,
          description: `Wallet top-up via Paystack ${channel} (${reference})`,
          timestamp: new Date().toISOString(),
        });
        wallet.balance = Number(wallet.balance || 0) + amountNgn;
        wallet.transactions = nextTx.slice(-100);
        await client.query(
          `UPDATE drivers
           SET data = jsonb_set(data, '{wallet}', $2::jsonb, true),
               updated_at = now()
           WHERE id = $1`,
          [accountId, JSON.stringify(wallet)]
        );
        walletCreditedNgn = amountNgn;
        summaryMessage = `₦${amountNgn.toLocaleString()} added to your TagRide Driver Wallet!`;
      }
    } else if (purpose === "ride_payment" && metadata.bookingId) {
      const rideId = recordId(metadata.bookingId);
      const rideRes = await client.query(
        "SELECT id, driver_id, data FROM rides WHERE id = $1 FOR UPDATE",
        [rideId]
      );
      const rideRow = rideRes.rows[0];
      if (rideRow) {
        const nextRideData = {
          ...(rideRow.data || {}),
          paymentMethod: "paystack",
          paymentStatus: "paid",
          paymentReference: reference,
        };
        await client.query(
          "UPDATE rides SET data = $2::jsonb, updated_at = now() WHERE id = $1",
          [rideId, JSON.stringify(nextRideData)]
        );
        if (rideRow.driver_id) {
          const drvRes = await client.query(
            "SELECT id, data FROM drivers WHERE id = $1 FOR UPDATE",
            [rideRow.driver_id]
          );
          const driverRow = drvRes.rows[0];
          if (driverRow) {
            const wallet = driverRow.data?.wallet || { balance: 0, debtLimit: 0, transactions: [] };
            const nextTx = Array.isArray(wallet.transactions) ? [...wallet.transactions] : [];
            nextTx.push({
              type: "card_payout",
              amount: amountNgn,
              description: `100% Ride Fare via Paystack (${reference})`,
              timestamp: new Date().toISOString(),
            });
            wallet.balance = Number(wallet.balance || 0) + amountNgn;
            wallet.transactions = nextTx.slice(-100);
            await client.query(
              `UPDATE drivers
               SET data = jsonb_set(data, '{wallet}', $2::jsonb, true),
                   updated_at = now()
               WHERE id = $1`,
              [rideRow.driver_id, JSON.stringify(wallet)]
            );
          }
        }
        summaryMessage = `Trip payment of ₦${amountNgn.toLocaleString()} confirmed via Paystack!`;
      }
    }

    await client.query("COMMIT");

    // Settle Rider Ride-Now-Pay-Later outside the main transaction (it runs its own atomic tx)
    if (purpose === "pay_later_repay" && accountId && userType === "user") {
      const payLaterService = require("./payLater.service");
      await payLaterService
        .repayPayLaterBalance(accountId, {
          amountNgn,
          paymentMethod: `paystack_${channel}`,
          reference,
        })
        .catch((err) => console.warn("Pay-Later Paystack settlement warning:", err.message));
      summaryMessage = `Pay-Later repayment of ₦${amountNgn.toLocaleString()} confirmed via Paystack!`;
    }

    // Notify participant & Back Office in real time
    try {
      const { broadcastToOffice, sendMessageToUserId } = require("../socket");
      const nowIso = new Date().toISOString();
      if (accountId) {
        sendMessageToUserId(accountId, {
          event: "payment-confirmed",
          data: {
            reference,
            amountNgn,
            purpose,
            dailyPassActivated,
            walletCreditedNgn,
            message: summaryMessage,
            confirmedAt: nowIso,
          },
        });
      }
      broadcastToOffice("office:sync", {
        kind: "payment",
        action: purpose,
        reference,
        amountNgn,
        updatedAt: nowIso,
      });
    } catch {
      // socket broadcast is best-effort
    }

    return {
      fulfilled: true,
      alreadyProcessed: false,
      reference,
      amountNgn,
      purpose,
      dailyPassActivated,
      walletCreditedNgn,
      message: summaryMessage,
    };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

module.exports = {
  PAYSTACK_WEBHOOK_CODE,
  isPaymentConfigured,
  getPaymentConfig,
  resolvePaystackEmail,
  resolvePaymentPurpose,
  verifyWebhookSignature,
  initializeTransaction,
  verifyTransaction,
  getOrCreateDedicatedVirtualAccount,
  fulfillVerifiedTransaction,
};

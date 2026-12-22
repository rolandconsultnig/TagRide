const { getPostgresPool } = require("../config/postgres");

function challengeError(message, code, status, retryAfterSeconds) {
  const error = new Error(message);
  error.code = code;
  error.status = status;
  if (retryAfterSeconds) error.retryAfterSeconds = retryAfterSeconds;
  return error;
}

async function createChallenge({
  id,
  phone,
  userType,
  otpHash,
  expiresAt,
  resendAfterSeconds,
  maxPerHour,
}) {
  const pool = getPostgresPool();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [
      `${userType}:${phone}`,
    ]);
    const latest = await client.query(
      `SELECT created_at FROM phone_verification_challenges
       WHERE phone = $1 AND user_type = $2
       ORDER BY created_at DESC LIMIT 1`,
      [phone, userType]
    );
    if (latest.rows[0]) {
      const elapsedSeconds = (Date.now() - new Date(latest.rows[0].created_at).getTime()) / 1000;
      if (elapsedSeconds < resendAfterSeconds) {
        throw challengeError(
          "Please wait before requesting another verification code",
          "OTP_RESEND_TOO_SOON",
          429,
          Math.max(1, Math.ceil(resendAfterSeconds - elapsedSeconds))
        );
      }
    }
    const recent = await client.query(
      `SELECT count(*)::int AS count FROM phone_verification_challenges
       WHERE phone = $1 AND user_type = $2
         AND created_at > now() - interval '1 hour'`,
      [phone, userType]
    );
    if (recent.rows[0].count >= maxPerHour) {
      throw challengeError(
        "Too many verification codes have been requested. Please try again later",
        "OTP_REQUEST_LIMIT_EXCEEDED",
        429
      );
    }
    await client.query(
      `UPDATE phone_verification_challenges SET consumed_at = now()
       WHERE phone = $1 AND user_type = $2 AND consumed_at IS NULL`,
      [phone, userType]
    );
    await client.query(
      `INSERT INTO phone_verification_challenges
         (id, phone, user_type, otp_hash, expires_at)
       VALUES ($1, $2, $3, $4, $5)`,
      [id, phone, userType, otpHash, expiresAt]
    );
    await client.query("COMMIT");
    return { id, phone, userType, expiresAt };
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

async function discardChallenge(id) {
  await getPostgresPool().query(
    `DELETE FROM phone_verification_challenges
     WHERE id = $1 AND consumed_at IS NULL`,
    [id]
  );
}

async function verifyChallenge({ id, phone, userType, otpHash, maxAttempts }) {
  const pool = getPostgresPool();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await client.query(
      `SELECT id, phone, user_type, otp_hash, expires_at, attempts, consumed_at
       FROM phone_verification_challenges WHERE id = $1 FOR UPDATE`,
      [id]
    );
    const challenge = result.rows[0];
    if (
      !challenge ||
      challenge.phone !== phone ||
      challenge.user_type !== userType ||
      challenge.consumed_at
    ) {
      await client.query("ROLLBACK");
      return { status: "invalid" };
    }
    if (new Date(challenge.expires_at).getTime() <= Date.now()) {
      await client.query("ROLLBACK");
      return { status: "expired" };
    }
    if (challenge.attempts >= maxAttempts) {
      await client.query("ROLLBACK");
      return { status: "attempts_exceeded" };
    }
    if (challenge.otp_hash !== otpHash) {
      const attempts = challenge.attempts + 1;
      await client.query(
        "UPDATE phone_verification_challenges SET attempts = $2 WHERE id = $1",
        [id, attempts]
      );
      await client.query("COMMIT");
      return { status: attempts >= maxAttempts ? "attempts_exceeded" : "invalid" };
    }
    await client.query(
      "UPDATE phone_verification_challenges SET consumed_at = now() WHERE id = $1",
      [id]
    );
    await client.query("COMMIT");
    return { status: "verified", challengeId: id };
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

module.exports = { createChallenge, discardChallenge, verifyChallenge };

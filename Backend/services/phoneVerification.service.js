const crypto = require("node:crypto");
const jwt = require("jsonwebtoken");
const challengeRepository = require("../repositories/phoneVerification.repository");
const smsService = require("../services/sms.service");
const { isPhoneVerificationEnabled } = require("../config/runtime");
const { normalizePhoneNumber } = require("../utils/phone.util");

const OTP_TTL_MS = 5 * 60 * 1000;
const RESEND_AFTER_SECONDS = 60;
const MAX_ATTEMPTS = 5;
const MAX_PER_HOUR = 5;

function verificationError(message, code, status = 400) {
  const error = new Error(message);
  error.code = code;
  error.status = status;
  return error;
}

function normalizeUserType(value) {
  if (value === "captain") return "driver";
  if (value === "user" || value === "driver") return value;
  throw verificationError("User type must be user or driver", "INVALID_USER_TYPE");
}

function requiredPhone(value) {
  const phone = normalizePhoneNumber(value);
  if (!phone) {
    throw verificationError(
      "Enter a valid Nigerian phone number",
      "INVALID_PHONE_NUMBER"
    );
  }
  return phone;
}

function requireEnabled() {
  if (!isPhoneVerificationEnabled()) {
    throw verificationError(
      "Phone verification is temporarily unavailable",
      "PHONE_VERIFICATION_DISABLED",
      503
    );
  }
}

function hashOtp(otp) {
  return crypto
    .createHmac("sha256", process.env.JWT_SECRET)
    .update(otp)
    .digest("hex");
}

async function startPhoneVerification({ phone: rawPhone, userType: rawUserType }) {
  requireEnabled();
  const phone = requiredPhone(rawPhone);
  const userType = normalizeUserType(rawUserType);
  const otp = String(crypto.randomInt(0, 1_000_000)).padStart(6, "0");
  const id = crypto.randomUUID();
  const expiresAt = new Date(Date.now() + OTP_TTL_MS);

  await challengeRepository.createChallenge({
    id,
    phone,
    userType,
    otpHash: hashOtp(otp),
    expiresAt,
    resendAfterSeconds: RESEND_AFTER_SECONDS,
    maxPerHour: MAX_PER_HOUR,
  });

  try {
    await smsService.sendTransactionalSms(
      phone,
      `Your TagRide verification code is ${otp}. It expires in 5 minutes. Do not share this code.`
    );
  } catch (error) {
    await challengeRepository.discardChallenge(id).catch(() => {});
    throw error;
  }

  return {
    challengeId: id,
    phone,
    userType,
    expiresAt: expiresAt.toISOString(),
    resendAfterSeconds: RESEND_AFTER_SECONDS,
  };
}

async function verifyPhoneVerification({
  challengeId,
  phone: rawPhone,
  userType: rawUserType,
  otp: rawOtp,
}) {
  requireEnabled();
  const phone = requiredPhone(rawPhone);
  const userType = normalizeUserType(rawUserType);
  const otp = String(rawOtp ?? "").replace(/\D/g, "");
  if (typeof challengeId !== "string" || !/^[a-f0-9-]{36}$/i.test(challengeId)) {
    throw verificationError("The verification challenge is invalid", "OTP_INVALID");
  }
  if (!/^\d{6}$/.test(otp)) {
    throw verificationError("Enter the 6-digit verification code", "OTP_INVALID");
  }

  const result = await challengeRepository.verifyChallenge({
    id: challengeId,
    phone,
    userType,
    otpHash: hashOtp(otp),
    maxAttempts: MAX_ATTEMPTS,
  });
  if (result.status === "expired") {
    throw verificationError("This verification code has expired", "OTP_EXPIRED");
  }
  if (result.status === "attempts_exceeded") {
    throw verificationError(
      "Too many incorrect attempts. Request a new verification code",
      "OTP_ATTEMPTS_EXCEEDED",
      429
    );
  }
  if (result.status !== "verified") {
    throw verificationError("The verification code is incorrect", "OTP_INVALID");
  }

  const phoneVerificationToken = jwt.sign(
    {
      purpose: "phone-verification",
      phone,
      userType,
      challengeId,
    },
    process.env.JWT_SECRET,
    { expiresIn: "15m" }
  );
  return { phoneVerificationToken, phone, userType, expiresInSeconds: 900 };
}

function assertRegistrationPhoneVerified(token, rawPhone, rawUserType) {
  const phone = requiredPhone(rawPhone);
  const userType = normalizeUserType(rawUserType);
  if (!isPhoneVerificationEnabled()) {
    return { phone, userType, phoneVerified: false };
  }
  if (typeof token !== "string" || !token) {
    throw verificationError(
      "Verify your phone number before creating an account",
      "PHONE_VERIFICATION_REQUIRED"
    );
  }

  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    throw verificationError(
      "Phone verification is invalid or has expired. Please verify again",
      "PHONE_VERIFICATION_INVALID"
    );
  }
  if (
    payload.purpose !== "phone-verification" ||
    payload.phone !== phone ||
    payload.userType !== userType ||
    typeof payload.challengeId !== "string"
  ) {
    throw verificationError(
      "Phone verification does not match this account",
      "PHONE_VERIFICATION_MISMATCH"
    );
  }
  return { phone, userType, phoneVerified: true };
}

module.exports = {
  startPhoneVerification,
  verifyPhoneVerification,
  assertRegistrationPhoneVerified,
};

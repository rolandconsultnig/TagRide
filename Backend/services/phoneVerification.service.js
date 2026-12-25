const crypto = require("node:crypto");
const jwt = require("jsonwebtoken");
const challengeRepository = require("../repositories/phoneVerification.repository");
const smsService = require("../services/sms.service");
const mailService = require("../services/mail.service");
const { isPhoneVerificationEnabled } = require("../config/runtime");
const { normalizePhoneNumber } = require("../utils/phone.util");

function isEmailOtpEnabled(env = process.env) {
  return env.MAIL_ENABLED !== "false";
}

const OTP_TTL_MS = 10 * 60 * 1000; // 10 minutes to tolerate delayed Nigerian telecom SMS
const RESEND_AFTER_SECONDS = 30;
const MAX_ATTEMPTS = 5;
const MAX_PER_HOUR = 8;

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

function optionalValidEmail(value) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim().toLowerCase();
  if (!trimmed) return null;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed) ? trimmed : null;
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

function normalizeChannel(value) {
  const clean = String(value || "sms").trim().toLowerCase();
  if (clean === "email" || clean === "mail") return "email";
  return "sms";
}

async function sendEmailOtp(email, phone, otp, isFallback = false) {
  if (!isEmailOtpEnabled()) {
    throw verificationError(
      "Email OTP delivery is temporarily unavailable. Please use SMS.",
      "EMAIL_OTP_UNAVAILABLE",
      503
    );
  }
  const intro = isFallback
    ? `SMS delivery was delayed for <strong>+${phone}</strong>. Use this 6-digit code to verify your TagRide account:`
    : `Use this 6-digit code to verify your TagRide registration for <strong>+${phone}</strong>:`;
  await mailService.sendMail(
    email,
    "Your TagRide Verification Code",
    `<div style="font-family:sans-serif;max-width:480px;margin:auto;padding:24px;border:1px solid #eee;border-radius:12px;">
       <h2 style="color:#800000;margin-top:0;">TagRide Verification Code</h2>
       <p>${intro}</p>
       <p style="font-size:32px;font-weight:700;letter-spacing:6px;color:#111;margin:20px 0;">${otp}</p>
       <p style="color:#666;font-size:13px;">Valid for 10 minutes. Do not share this code with anyone.</p>
     </div>`
  );
}

async function startPhoneVerification({
  phone: rawPhone,
  userType: rawUserType,
  email: rawEmail,
  channel: rawChannel,
}) {
  requireEnabled();
  const phone = requiredPhone(rawPhone);
  const userType = normalizeUserType(rawUserType);
  const requestedChannel = normalizeChannel(rawChannel);
  const fallbackEmail = optionalValidEmail(rawEmail);

  if (requestedChannel === "email" && !fallbackEmail) {
    throw verificationError(
      "Enter a valid email address to receive your verification code by email",
      "EMAIL_REQUIRED_FOR_OTP",
      400
    );
  }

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

  let channel = requestedChannel;
  if (requestedChannel === "email") {
    try {
      await sendEmailOtp(fallbackEmail, phone, otp, false);
    } catch (mailError) {
      await challengeRepository.discardChallenge(id).catch(() => {});
      throw mailError;
    }
  } else {
    try {
      // Crisp single-segment GSM-7 message (<100 chars) for fast delivery across MTN/Airtel/Glo/9mobile
      await smsService.sendTransactionalSms(
        phone,
        `TagRide verification code: ${otp}. Valid for 10 minutes. Do not share.`
      );
    } catch (smsError) {
      // If SMS gateway failed/deferred and the user supplied an optional email, rescue via email OTP!
      if (fallbackEmail && isEmailOtpEnabled()) {
        try {
          await sendEmailOtp(fallbackEmail, phone, otp, true);
          channel = "email";
        } catch {
          await challengeRepository.discardChallenge(id).catch(() => {});
          throw smsError;
        }
      } else {
        await challengeRepository.discardChallenge(id).catch(() => {});
        throw smsError;
      }
    }
  }

  return {
    challengeId: id,
    phone,
    userType,
    channel,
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
      challengeId: result.challengeId || challengeId,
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

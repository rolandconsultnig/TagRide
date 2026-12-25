import { useEffect, useRef, useState } from "react";
import axios from "axios";

function apiError(error, fallback) {
  return (
    error.response?.data?.error?.message ||
    error.response?.data?.message ||
    error.response?.data?.errors?.[0]?.msg ||
    fallback
  );
}

function PhoneVerification({ phone, email = "", userType, onVerified }) {
  const [challenge, setChallenge] = useState(null);
  const [otp, setOtp] = useState("");
  const [channel, setChannel] = useState("sms");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [verified, setVerified] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const operation = useRef(0);

  useEffect(() => {
    operation.current += 1;
    setChallenge(null);
    setOtp("");
    setLoading(false);
    setMessage("");
    setError("");
    setVerified(false);
    setResendCooldown(0);
    onVerified(null, phone);
  }, [phone, userType]);

  useEffect(() => {
    if (resendCooldown <= 0) return undefined;
    const timer = setInterval(() => {
      setResendCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

  const sendCode = async (selectedChannel = channel) => {
    if (!phone || loading || resendCooldown > 0) return;
    const cleanEmail = (email || "").trim();
    if (selectedChannel === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError("Enter a valid email address in the Email field to receive your OTP via Email.");
      return;
    }

    const currentOperation = ++operation.current;
    setLoading(true);
    setError("");
    setMessage("");
    setVerified(false);
    onVerified(null, phone);
    try {
      const payload = {
        phone,
        userType,
        channel: selectedChannel,
        ...(cleanEmail ? { email: cleanEmail } : {}),
      };
      const response = await axios.post(
        `${import.meta.env.VITE_SERVER_URL}/phone-verification/start`,
        payload
      );
      if (operation.current !== currentOperation) return;
      const data = response.data.data || response.data;
      setChallenge(data);
      setOtp("");
      setResendCooldown(Number(data.resendAfterSeconds) || 30);
      setMessage(
        data.channel === "email"
          ? `A 6-digit code was sent to ${cleanEmail || "your email"} (valid 10 mins).`
          : "A 6-digit SMS code was sent to your phone (valid 10 mins)."
      );
    } catch (requestError) {
      if (operation.current === currentOperation) {
        const retrySec = requestError.response?.data?.error?.retryAfterSeconds;
        if (retrySec) setResendCooldown(Number(retrySec));
        setError(apiError(requestError, "We could not send the code. Please try again."));
      }
    } finally {
      if (operation.current === currentOperation) setLoading(false);
    }
  };

  const verifyCode = async () => {
    if (!challenge || otp.length !== 6 || loading) return;
    const currentOperation = ++operation.current;
    setLoading(true);
    setError("");
    try {
      const response = await axios.post(
        `${import.meta.env.VITE_SERVER_URL}/phone-verification/verify`,
        {
          challengeId: challenge.challengeId,
          phone: challenge.phone,
          userType,
          otp,
        }
      );
      if (operation.current !== currentOperation) return;
      const result = response.data.data || response.data;
      setVerified(true);
      setMessage("Verification complete.");
      onVerified(result.phoneVerificationToken, phone);
    } catch (requestError) {
      if (operation.current === currentOperation) {
        setError(apiError(requestError, "We could not verify this code. Please try again."));
      }
    } finally {
      if (operation.current === currentOperation) setLoading(false);
    }
  };

  return (
    <section
      aria-label="Account verification"
      className={`my-3 rounded-2xl border p-4 ${
        verified ? "border-emerald-200 bg-emerald-50" : "border-slate-200 bg-slate-50"
      }`}
    >
      <p className={`text-sm font-semibold ${verified ? "text-emerald-800" : "text-slate-900"}`}>
        {verified ? "Verified" : "Verify with OTP (SMS or Email)"}
      </p>
      <p className="mt-1 text-xs leading-5 text-slate-600">
        {message || "Choose whether to receive your 6-digit verification code via SMS or Email."}
      </p>

      {!verified && (
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={loading}
            onClick={() => {
              setChannel("sms");
              setError("");
            }}
            className={`min-h-10 rounded-xl border text-xs font-semibold transition ${
              channel === "sms"
                ? "border-[#800000] bg-[#800000] text-white"
                : "border-slate-300 bg-white text-slate-700 hover:border-[#800000]"
            }`}
          >
            SMS to Phone
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => {
              setChannel("email");
              setError("");
            }}
            className={`min-h-10 rounded-xl border text-xs font-semibold transition ${
              channel === "email"
                ? "border-[#800000] bg-[#800000] text-white"
                : "border-slate-300 bg-white text-slate-700 hover:border-[#800000]"
            }`}
          >
            Email OTP
          </button>
        </div>
      )}

      {!verified && !challenge && (
        <button
          className="mt-3 min-h-11 w-full rounded-xl bg-[#800000] px-4 py-2.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
          disabled={!phone || loading}
          onClick={() => sendCode(channel)}
          type="button"
        >
          {loading
            ? "Sending code…"
            : channel === "email"
            ? "Send verification code via Email"
            : "Send verification code via SMS"}
        </button>
      )}

      {!verified && challenge && (
        <div className="mt-3">
          <label className="block text-sm font-medium text-slate-700">
            6-digit verification code
            <input
              autoComplete="one-time-code"
              className="mt-1.5 h-12 w-full rounded-xl border border-slate-300 bg-white px-3 tracking-[0.35em] outline-none focus:border-[#800000] focus:ring-2 focus:ring-red-100"
              disabled={loading}
              inputMode="numeric"
              maxLength={6}
              onChange={(event) => {
                setOtp(event.target.value.replace(/\D/g, "").slice(0, 6));
                setError("");
              }}
              placeholder="••••••"
              value={otp}
            />
          </label>
          <button
            className="mt-3 min-h-11 w-full rounded-xl bg-[#800000] px-4 py-2.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
            disabled={otp.length !== 6 || loading}
            onClick={verifyCode}
            type="button"
          >
            {loading ? "Verifying…" : "Verify code"}
          </button>
          <button
            className="mt-1 min-h-11 w-full text-sm font-semibold text-[#800000] disabled:opacity-50"
            disabled={loading || resendCooldown > 0}
            onClick={() => sendCode(channel)}
            type="button"
          >
            {resendCooldown > 0
              ? `Resend via ${channel === "email" ? "Email" : "SMS"} in ${resendCooldown}s`
              : `Resend code via ${channel === "email" ? "Email" : "SMS"}`}
          </button>
        </div>
      )}
      {error && <p className="mt-2 text-xs leading-5 text-red-700" role="alert">{error}</p>}
    </section>
  );
}

export default PhoneVerification;

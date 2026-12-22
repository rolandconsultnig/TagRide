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

function PhoneVerification({ phone, userType, onVerified }) {
  const [challenge, setChallenge] = useState(null);
  const [otp, setOtp] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [verified, setVerified] = useState(false);
  const operation = useRef(0);

  useEffect(() => {
    operation.current += 1;
    setChallenge(null);
    setOtp("");
    setLoading(false);
    setMessage("");
    setError("");
    setVerified(false);
    onVerified(null, phone);
  }, [phone, userType]);

  const sendCode = async () => {
    if (!phone || loading) return;
    const currentOperation = ++operation.current;
    setLoading(true);
    setError("");
    setMessage("");
    setVerified(false);
    onVerified(null, phone);
    try {
      const response = await axios.post(
        `${import.meta.env.VITE_SERVER_URL}/phone-verification/start`,
        { phone, userType }
      );
      if (operation.current !== currentOperation) return;
      setChallenge(response.data.data || response.data);
      setOtp("");
      setMessage("A 6-digit code was sent to your phone.");
    } catch (requestError) {
      if (operation.current === currentOperation) {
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
      setMessage("Phone number verified.");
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
      aria-label="Phone verification"
      className={`my-3 rounded-2xl border p-4 ${
        verified ? "border-emerald-200 bg-emerald-50" : "border-slate-200 bg-slate-50"
      }`}
    >
      <p className={`text-sm font-semibold ${verified ? "text-emerald-800" : "text-slate-900"}`}>
        {verified ? "Phone verified" : "Verify your phone"}
      </p>
      <p className="mt-1 text-xs leading-5 text-slate-600">
        {message || "We will text you a 6-digit code. This is required before account creation."}
      </p>

      {!verified && !challenge && (
        <button
          className="mt-3 min-h-11 w-full rounded-xl bg-[#800000] px-4 py-2.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
          disabled={!phone || loading}
          onClick={sendCode}
          type="button"
        >
          {loading ? "Sending code…" : "Send verification code"}
        </button>
      )}

      {!verified && challenge && (
        <div className="mt-3">
          <label className="block text-sm font-medium text-slate-700">
            6-digit SMS code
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
            {loading ? "Verifying…" : "Verify phone number"}
          </button>
          <button
            className="mt-1 min-h-11 w-full text-sm font-semibold text-[#800000] disabled:opacity-50"
            disabled={loading}
            onClick={sendCode}
            type="button"
          >
            Resend code
          </button>
        </div>
      )}
      {error && <p className="mt-2 text-xs leading-5 text-red-700" role="alert">{error}</p>}
    </section>
  );
}

export default PhoneVerification;

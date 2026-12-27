import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  CarFront,
  Clock3,
  Download,
  Eye,
  EyeOff,
  LoaderCircle,
  LockKeyhole,
  Mail,
  Route,
  ShieldCheck,
  WalletCards,
} from "lucide-react";
import axios from "axios";
import Console from "../utils/console";
import { setToken, saveUserData } from "../utils/session";

const zebraStyle = {
  background:
    "repeating-linear-gradient(135deg, #faf4ea 0 8px, #faf4ea 8px 11px, transparent 11px 24px)",
};

function DriverLogin() {
  const [responseError, setResponseError] = useState("");
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const navigation = useNavigate();

  const {
    handleSubmit,
    register,
    formState: { errors },
  } = useForm({ mode: "onBlur" });

  const loginDriver = async (data) => {
    setResponseError("");
    setLoading(true);
    try {
      const response = await axios.post(
        `${import.meta.env.VITE_SERVER_URL}/driver/login`,
        { email: data.email.trim(), password: data.password }
      );
      setToken(response.data.token);
      saveUserData({ type: "driver", data: response.data.driver });
      navigation("/driver/home");
    } catch (error) {
      Console.log(error);
      setResponseError(
        error.response?.data?.message ||
          "We could not sign you in. Check your connection and try again."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!responseError) return undefined;
    const timeout = setTimeout(() => setResponseError(""), 7000);
    return () => clearTimeout(timeout);
  }, [responseError]);

  return (
    <main className="min-h-dvh bg-[#f7f5f2] text-[#282124]">
      <header className="mx-auto flex w-full max-w-7xl items-center justify-between px-5 py-6 sm:px-8 lg:px-10">
        <Link
          to="/"
          aria-label="TagRide home"
          className="rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#5a0e1a]"
        >
          <img src="/tagride-driver-logo.png" alt="TagRide Driver" className="h-11 w-auto sm:h-12" />
        </Link>
        <Link
          to="/login"
          className="inline-flex min-h-11 items-center gap-2 rounded-full border border-[#d8ceca] bg-[#fffdfa] px-4 text-sm font-semibold text-[#4c4144] transition hover:border-[#800000] hover:text-[#800000] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#800000]"
        >
          Rider sign in <ArrowRight aria-hidden="true" size={16} />
        </Link>
      </header>

      <div className="mx-auto grid w-full max-w-7xl items-center gap-12 px-5 pb-12 pt-6 sm:px-8 lg:grid-cols-[.9fr_1.1fr] lg:gap-16 lg:px-10 lg:pb-16 lg:pt-10">
        <section className="w-full max-w-md lg:ml-4" aria-labelledby="driver-login-title">
          <div className="mb-8">
            <div className="mb-5 inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-[#800000]">
              <CarFront aria-hidden="true" size={16} />
              Driver account
            </div>
            <h1 id="driver-login-title" className="text-4xl font-semibold leading-[1.12] tracking-[-0.04em] text-[#282124] sm:text-[44px]">
              Ready for your next trip?
            </h1>
            <p className="mt-4 max-w-sm text-base leading-7 text-[#6f6265]">
              Sign in to manage requests, navigate journeys, and track your earnings.
            </p>
          </div>

          <form className="space-y-5" onSubmit={handleSubmit(loginDriver)} noValidate>
            <div>
              <label htmlFor="driver-email" className="mb-2 block text-sm font-semibold text-[#3c3235]">Phone number or Email</label>
              <div className="relative">
                <Mail aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[#7d7073]" size={19} />
                <input
                  id="driver-email"
                  type="text"
                  autoComplete="username"
                  placeholder="08012345678 or you@example.com"
                  disabled={loading}
                  aria-invalid={Boolean(errors.email)}
                  aria-describedby={errors.email ? "driver-email-error" : undefined}
                  className="min-h-[54px] w-full rounded-xl border border-[#d8ceca] bg-[#fffdfa] py-3 pl-12 pr-4 text-base text-[#282124] outline-none transition placeholder:text-[#8e8184] hover:border-[#b7a6a8] focus:border-[#800000] focus:ring-4 focus:ring-[#800000]/10 disabled:cursor-not-allowed disabled:opacity-60"
                  {...register("email", {
                    required: "Enter your phone number or email address.",
                    validate: (value) => {
                      const v = String(value || "").trim();
                      if (/^\S+@\S+\.\S+$/.test(v)) return true;
                      if (/^(?:0\d{10}|[1-9]\d{9}|(?:\+?234)\d{10})$/.test(v.replace(/[\s()-]/g, ""))) return true;
                      return "Enter a valid Nigerian phone number or email address.";
                    },
                  })}
                />
              </div>
              {errors.email && <p id="driver-email-error" role="alert" className="mt-2 text-sm text-[#9b1c31]">{errors.email.message}</p>}
            </div>

            <div>
              <label htmlFor="driver-password" className="mb-2 block text-sm font-semibold text-[#3c3235]">Password</label>
              <div className="relative">
                <LockKeyhole aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[#7d7073]" size={19} />
                <input
                  id="driver-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  disabled={loading}
                  aria-invalid={Boolean(errors.password)}
                  aria-describedby={errors.password ? "driver-password-error" : undefined}
                  className="min-h-[54px] w-full rounded-xl border border-[#d8ceca] bg-[#fffdfa] py-3 pl-12 pr-14 text-base text-[#282124] outline-none transition placeholder:text-[#8e8184] hover:border-[#b7a6a8] focus:border-[#800000] focus:ring-4 focus:ring-[#800000]/10 disabled:cursor-not-allowed disabled:opacity-60"
                  {...register("password", { required: "Enter your password." })}
                />
                <button
                  type="button"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-pressed={showPassword}
                  onClick={() => setShowPassword((visible) => !visible)}
                  className="absolute right-1.5 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-lg text-[#6f6265] transition hover:bg-[#f1e8e6] hover:text-[#5a0e1a] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#800000]"
                >
                  {showPassword ? <EyeOff aria-hidden="true" size={20} /> : <Eye aria-hidden="true" size={20} />}
                </button>
              </div>
              {errors.password && <p id="driver-password-error" role="alert" className="mt-2 text-sm text-[#9b1c31]">{errors.password.message}</p>}
            </div>

            <div className="flex justify-end">
              <Link
                to="/driver/forgot-password"
                className="rounded text-sm font-semibold text-[#800000] underline decoration-[#800000]/30 underline-offset-4 transition hover:decoration-[#800000] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#800000]"
              >
                Forgot password?
              </Link>
            </div>

            {responseError && (
              <div role="alert" className="rounded-xl border border-[#e4b7bf] bg-[#fff2f4] px-4 py-3 text-sm leading-6 text-[#861528]">
                {responseError}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="inline-flex min-h-[54px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#5a0e1a] px-5 py-3 text-base font-semibold text-[#fffaf3] shadow-lg shadow-[#5a0e1a]/15 transition hover:bg-[#430911] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#5a0e1a] active:translate-y-px disabled:cursor-not-allowed disabled:opacity-65"
            >
              {loading ? (
                <><LoaderCircle aria-hidden="true" className="animate-spin" size={20} />Signing in…</>
              ) : (
                <>Sign in to Driver<ArrowRight aria-hidden="true" size={19} /></>
              )}
            </button>
          </form>

          <p className="mt-6 text-sm leading-6 text-[#6f6265]">
            New to TagRide Driver?{" "}
            <Link to="/driver/signup" className="rounded font-semibold text-[#800000] underline decoration-[#800000]/30 underline-offset-4 transition hover:decoration-[#800000] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#800000]">
              Apply to drive
            </Link>
          </p>

          <a
            href="/downloads/tagride-driver.apk?v=2.19"
            download="tagride-driver-v2.19.apk"
            className="mt-5 flex items-center justify-between gap-3 rounded-2xl border border-[#065f46]/30 bg-[#f0fdf9] px-4 py-3.5 text-sm font-semibold text-[#064e3b] transition hover:border-[#065f46]"
          >
            <div className="flex items-center gap-3">
              <img src="/tagride-driver-icon.png" alt="TagRide Driver App Icon" className="h-11 w-11 shrink-0 rounded-xl shadow-sm" />
              <div>
                <p className="font-semibold text-[#064e3b]">Download TagRide Driver App (v2.19)</p>
                <p className="text-xs font-normal text-[#065f46]/80">Android APK · Emerald &amp; Gold Driver Logo, Paystack, 24h Pass, Mileage &amp; EV Care</p>
              </div>
            </div>
            <Download aria-hidden="true" size={18} className="shrink-0 text-[#800000]" />
          </a>

          <div className="mt-8 flex items-center gap-2 text-xs leading-5 text-[#776a6d]">
            <ShieldCheck aria-hidden="true" size={17} className="shrink-0 text-[#800000]" />
            <span>Your sign-in details are encrypted in transit.</span>
          </div>

          <div className="mt-10 overflow-hidden rounded-[24px] bg-[#31080f] lg:hidden">
            <div className="relative h-48">
              <img src="/driver-login-editorial.webp" alt="Driver sitting comfortably in the driver seat of a car" className="h-full w-full object-cover object-[62%_center]" />
              <div className="absolute inset-0 bg-gradient-to-t from-[#31080f]/75 via-transparent to-transparent" />
              <div aria-hidden="true" className="absolute inset-x-0 top-0 h-2 bg-[#5a0e1a]" style={zebraStyle} />
              <p className="absolute bottom-4 left-5 text-lg font-semibold text-[#fffaf3]">Ready when you are.</p>
            </div>
          </div>
        </section>

        <aside className="relative hidden overflow-hidden rounded-[36px] bg-[#31080f] shadow-2xl shadow-[#31080f]/15 lg:block" aria-label="Driver benefits">
          <div aria-hidden="true" className="absolute inset-x-0 top-0 z-10 h-3 bg-[#5a0e1a]" style={zebraStyle} />
          <img
            src="/driver-login-editorial.webp"
            alt="Driver sitting comfortably in the driver seat of a car"
            className="h-[430px] w-full object-cover object-center xl:h-[480px]"
          />
          <div className="bg-[#31080f] p-8 text-[#fffaf3] xl:p-10">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#efcfa9]">DRIVE WITH CONFIDENCE</p>
            <h2 className="mt-3 text-3xl font-semibold tracking-[-0.03em]">Your time. Your next trip.</h2>
            <div className="mt-7 grid gap-5 sm:grid-cols-3">
              <Benefit icon={Route} label="Trip requests" />
              <Benefit icon={WalletCards} label="Earnings overview" />
              <Benefit icon={Clock3} label="Flexible availability" />
            </div>
          </div>
        </aside>
      </div>
    </main>
  );
}

function Benefit({ icon: Icon, label }) {
  return (
    <div className="flex items-start gap-3">
      <Icon aria-hidden="true" className="mt-0.5 shrink-0 text-[#efcfa9]" size={21} />
      <span className="text-sm font-medium leading-6 text-[#fffaf3]">{label}</span>
    </div>
  );
}

export default DriverLogin;

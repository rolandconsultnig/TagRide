import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { Link, useNavigate } from "react-router-dom";
import axios from "axios";
import {
  ArrowLeft,
  ArrowRight,
  CarFront,
  Check,
  ClipboardCheck,
  MapPin,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { isValidPassword, PASSWORD_POLICY_MESSAGE } from "../utils/password";
import { setToken } from "../utils/session";
import PhoneVerification from "../components/PhoneVerification";
import { PHONE_VERIFICATION_ENABLED } from "../utils/features";

const API_URL = `${import.meta.env.VITE_SERVER_URL}/driver/register`;

function DriverSignup() {
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [responseError, setResponseError] = useState("");
  const [registrationToken, setRegistrationToken] = useState("");
  const [registeredName, setRegisteredName] = useState("");
  const [phoneVerificationToken, setPhoneVerificationToken] = useState(null);
  const [verifiedPhone, setVerifiedPhone] = useState("");
  const navigate = useNavigate();
  const {
    register,
    handleSubmit,
    trigger,
    watch,
    formState: { errors },
  } = useForm({
    mode: "onTouched",
    defaultValues: {
      capacity: 4,
      type: "car",
    },
  });

  const vehicleType = watch("type");
  const phone = watch("phone") || "";
  const email = watch("email") || "";

  useEffect(() => {
    const previousTitle = document.title;
    document.title = "Drive with TagRide | Driver registration";
    return () => {
      document.title = previousTitle;
    };
  }, []);

  const continueToVehicle = async () => {
    const accountIsValid = await trigger([
      "firstname",
      "lastname",
      "phone",
      "email",
      "password",
    ]);
    if (!accountIsValid) return;
    if (
      PHONE_VERIFICATION_ENABLED &&
      (!phoneVerificationToken || verifiedPhone !== phone)
    ) {
      setResponseError("Verify your phone number before continuing.");
      return;
    }
    setResponseError("");
    setStep(2);
  };

  const registerDriver = async (data) => {
    if (
      PHONE_VERIFICATION_ENABLED &&
      (!phoneVerificationToken || verifiedPhone !== data.phone)
    ) {
      setResponseError("Your phone number changed. Return to account details and verify it again.");
      return;
    }
    const cleanEmail = (data.email || "").trim();
    const driverData = {
      fullname: {
        firstname: data.firstname.trim(),
        lastname: data.lastname.trim(),
      },
      ...(cleanEmail ? { email: cleanEmail } : {}),
      password: data.password,
      phone: data.phone,
      ...(PHONE_VERIFICATION_ENABLED ? { phoneVerificationToken } : {}),
      vehicle: {
        color: data.color.trim(),
        number: data.number.trim().toUpperCase(),
        capacity: Number(data.capacity),
        type: data.type,
      },
    };

    setLoading(true);
    setResponseError("");
    try {
      const response = await axios.post(API_URL, driverData);
      setRegistrationToken(response.data.token);
      setRegisteredName(driverData.fullname.firstname);
    } catch (error) {
      setResponseError(
        error.response?.data?.error?.message ||
          error.response?.data?.message ||
          "We could not submit your registration. Check your connection and try again."
      );
    } finally {
      setLoading(false);
    }
  };

  const continueToDriverApp = () => {
    if (!registrationToken) return;
    setToken(registrationToken);
    navigate("/driver/home", { replace: true });
  };

  if (registrationToken) {
    return (
      <RegistrationNextSteps
        firstName={registeredName}
        onContinue={continueToDriverApp}
      />
    );
  }

  return (
    <div className="min-h-dvh bg-[#faf8f7] text-slate-950">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex min-h-[72px] max-w-7xl items-center justify-between gap-4 px-5 sm:px-8">
          <Link aria-label="TagRide home" to="/">
            <img alt="TagRide Driver" className="h-9 w-auto" src="/tagride-driver-logo.png" />
          </Link>
          <p className="hidden text-sm text-slate-600 sm:block">
            Already registered?{" "}
            <Link className="font-semibold text-[#800000] hover:underline" to="/driver/login">
              Driver sign in
            </Link>
          </p>
          <Link
            aria-label="Go back to TagRide home"
            className="rounded-full border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 sm:hidden"
            to="/"
          >
            Home
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-5 py-8 sm:px-8 sm:py-12">
        <div className="mx-auto max-w-5xl">
          <div className="mb-8 max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#800000]">
              Drive with TagRide
            </p>
            <h1 className="mt-3 text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">
              Pay ₦6,000 for the day. Keep 100% of your fares.
            </h1>
            <p className="mt-3 text-sm leading-6 text-slate-600 sm:text-base">
              No per-trip percentage commission — pay one flat Daily Pass on the
              days you drive, get your first day free to test TagRide, and keep
              every naira you earn. Create your account and add your vehicle to
              get started.
            </p>
          </div>

          <div className="grid gap-6 lg:grid-cols-[1.05fr_.95fr] lg:items-stretch">
            <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8">
              <StepProgress step={step} />
              <div className="mb-6 mt-8">
                <p className="text-sm font-medium text-[#800000]">
                  Step {step} of 2
                </p>
                <h2 className="mt-1 text-2xl font-semibold">
                  {step === 1 ? "Your details" : "Your vehicle"}
                </h2>
                <p className="mt-2 text-sm text-slate-500">
                  {step === 1
                    ? "Use the contact details you can verify and access."
                    : "Enter the vehicle you will bring for an in-person review."}
                </p>
              </div>

              <form
                className="space-y-4"
                key={step}
                onSubmit={handleSubmit(registerDriver)}
              >
                {step === 1 ? (
                  <>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <FormField
                        error={errors.firstname}
                        label="First name"
                        name="firstname"
                        register={register}
                        rules={{
                          required: "Enter your first name",
                          minLength: { value: 3, message: "Use at least 3 characters" },
                        }}
                      />
                      <FormField
                        error={errors.lastname}
                        label="Last name"
                        name="lastname"
                        register={register}
                        rules={{
                          required: "Enter your last name",
                          minLength: { value: 2, message: "Use at least 2 characters" },
                        }}
                      />
                    </div>
                    <FormField
                      autoComplete="tel-national"
                      error={errors.phone}
                      inputMode="tel"
                      label="Phone number"
                      maxLength={14}
                      name="phone"
                      placeholder="08012345678"
                      register={register}
                      rules={{
                        required: "Enter your phone number",
                        pattern: {
                          value: /^(?:0\d{10}|[1-9]\d{9}|(?:\+?234)\d{10})$/,
                          message: "Enter a valid Nigerian phone number",
                        },
                      }}
                    />
                    <FormField
                      autoComplete="email"
                      error={errors.email}
                      label="Email address (optional — also for Email OTP)"
                      name="email"
                      placeholder="Optional — you@example.com"
                      register={register}
                      rules={{
                        validate: (value) =>
                          !value ||
                          !value.trim() ||
                          /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim()) ||
                          "Enter a valid email address",
                      }}
                      type="email"
                    />
                    {PHONE_VERIFICATION_ENABLED && (
                      <PhoneVerification
                        email={email}
                        phone={phone}
                        userType="driver"
                        onVerified={(token, verifiedValue) => {
                          setPhoneVerificationToken(token);
                          setVerifiedPhone(token ? verifiedValue : "");
                          setResponseError("");
                        }}
                      />
                    )}
                    <FormField
                      autoComplete="new-password"
                      error={errors.password}
                      label="Create password"
                      name="password"
                      placeholder="Min 6 chars (letter, number & symbol)"
                      register={register}
                      rules={{
                        required: "Create a password",
                        validate: (value) => isValidPassword(value) || PASSWORD_POLICY_MESSAGE,
                      }}
                      type="password"
                    />
                    {responseError && (
                      <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
                        {responseError}
                      </p>
                    )}
                    <button
                      className="mt-3 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#800000] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#650000]"
                      onClick={continueToVehicle}
                      type="button"
                    >
                      Continue to vehicle details <ArrowRight size={17} />
                    </button>
                  </>
                ) : (
                  <>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <FormField
                        error={errors.color}
                        label="Vehicle colour"
                        name="color"
                        register={register}
                        rules={{
                          required: "Enter the vehicle colour",
                          minLength: { value: 3, message: "Use at least 3 characters" },
                        }}
                      />
                      <FormField
                        autoComplete="off"
                        error={errors.number}
                        label="Plate number"
                        name="number"
                        placeholder="e.g. ABC 123 XY"
                        register={register}
                        rules={{
                          required: "Enter the plate number",
                          minLength: { value: 3, message: "Enter a valid plate number" },
                        }}
                      />
                    </div>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <FormField
                        error={errors.capacity}
                        label="Passenger capacity"
                        max="12"
                        min="1"
                        name="capacity"
                        register={register}
                        rules={{
                          required: "Enter the passenger capacity",
                          min: { value: 1, message: "Capacity must be at least 1" },
                          max: { value: 12, message: "Capacity cannot exceed 12" },
                          valueAsNumber: true,
                        }}
                        type="number"
                      />
                      <label className="block text-sm font-medium text-slate-700">
                        Vehicle type
                        <select
                          className="mt-1.5 h-12 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm outline-none transition focus:border-[#800000] focus:ring-2 focus:ring-red-100"
                          {...register("type", { required: "Choose a vehicle type" })}
                        >
                          <option value="car">Car</option>
                          <option value="auto">Auto</option>
                          <option value="bike">Motorcycle (delivery)</option>
                        </select>
                        {errors.type && (
                          <span className="mt-1 block text-xs text-red-700" role="alert">
                            {errors.type.message}
                          </span>
                        )}
                      </label>
                    </div>

                    <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-5 text-amber-950">
                      <ShieldCheck className="mt-0.5 shrink-0" size={18} />
                      <p>
                        Registration is not vehicle approval. You must bring
                        this vehicle to a TagRide centre for inspection before
                        starting driver work.
                      </p>
                    </div>

                    {responseError && (
                      <p
                        className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
                        role="alert"
                      >
                        {responseError}
                      </p>
                    )}

                    <div className="flex flex-col-reverse gap-3 pt-1 sm:flex-row sm:justify-between">
                      <button
                        className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-slate-300 px-5 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                        onClick={() => {
                          setResponseError("");
                          setStep(1);
                        }}
                        type="button"
                      >
                        <ArrowLeft size={17} /> Back
                      </button>
                      <button
                        className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-[#800000] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#650000] disabled:cursor-not-allowed disabled:opacity-60 sm:flex-none"
                        disabled={loading}
                        type="submit"
                      >
                        {loading ? "Creating account…" : "Create driver account"}
                        {!loading && <Check size={17} />}
                      </button>
                    </div>
                  </>
                )}
              </form>

              <p className="mt-6 text-center text-sm text-slate-600 sm:hidden">
                Already registered?{" "}
                <Link className="font-semibold text-[#800000]" to="/driver/login">
                  Sign in
                </Link>
              </p>
              <p className="mt-6 text-xs leading-5 text-slate-500">
                By creating an account, you agree to TagRide&apos;s applicable
                account and service terms.
              </p>
            </section>

            <aside className="flex flex-col overflow-hidden rounded-3xl bg-[#800000] text-white shadow-lg shadow-[#800000]/10">
              <div className="flex min-h-64 flex-1 flex-col justify-between p-6 sm:p-8">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.18em] text-white/65">
                    Your vehicle. Your next step.
                  </p>
                  <h2 className="mt-3 max-w-sm text-2xl font-semibold leading-tight sm:text-3xl">
                    Verification happens in person.
                  </h2>
                  <p className="mt-3 max-w-md text-sm leading-6 text-white/75">
                    A registration is only the start. Bring your registered
                    vehicle and original documents to a TagRide centre.
                  </p>
                </div>
                <img
                  alt={vehicleType === "bike" ? "Motorcycle for delivery" : "Car for passenger rides"}
                  className="mx-auto mt-5 h-40 w-full max-w-sm rounded-2xl bg-white object-contain p-3"
                  src={vehicleType === "bike" ? "/bike.webp" : "/car.png"}
                />
              </div>

              <div className="space-y-4 bg-black/10 p-6 sm:p-8">
                <ReviewStep
                  detail="We compare the vehicle with the details in your application."
                  icon={CarFront}
                  title="Vehicle inspection"
                />
                <ReviewStep
                  detail="Bring your original ID and valid driver and vehicle documents."
                  icon={UserRound}
                  title="Identity and documents"
                />
                <ReviewStep
                  detail="The centre confirms the biometric method and obtains your explicit consent before enrollment."
                  icon={ClipboardCheck}
                  title="In-person biometric registration"
                />
              </div>
            </aside>
          </div>
          <p className="mx-auto mt-6 flex max-w-5xl items-start gap-2 text-xs leading-5 text-slate-500">
            <MapPin className="mt-0.5 shrink-0 text-[#800000]" size={15} />
            Find an accredited centre by city and state in the{" "}
            <Link
              className="font-semibold text-[#800000] underline underline-offset-2"
              to="/verification-centers"
            >
              centre directory
            </Link>
            . Listings are being prepared; do not travel to an unconfirmed
            location.
          </p>
          <div className="mx-auto mt-5 max-w-5xl text-sm text-slate-600">
            <Link className="font-semibold text-[#800000] hover:underline" to="/">
              Back to TagRide home
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}

function StepProgress({ step }) {
  return (
    <div aria-label={`Registration step ${step} of 2`} className="flex items-center gap-3">
      <div className="flex items-center gap-2">
        <span className="grid size-8 place-items-center rounded-full bg-[#800000] text-sm font-semibold text-white">
          {step > 1 ? <Check size={16} /> : "1"}
        </span>
        <span className={`text-xs font-semibold sm:text-sm ${step === 1 ? "text-slate-900" : "text-slate-500"}`}>
          Account
        </span>
      </div>
      <span className="h-px flex-1 bg-slate-200" />
      <div className="flex items-center gap-2">
        <span
          className={`grid size-8 place-items-center rounded-full text-sm font-semibold ${
            step === 2 ? "bg-[#800000] text-white" : "bg-slate-100 text-slate-500"
          }`}
        >
          2
        </span>
        <span className={`text-xs font-semibold sm:text-sm ${step === 2 ? "text-slate-900" : "text-slate-500"}`}>
          Vehicle
        </span>
      </div>
    </div>
  );
}

function FormField({
  autoComplete,
  error,
  inputMode,
  label,
  max,
  maxLength,
  min,
  name,
  placeholder,
  register,
  rules,
  type = "text",
}) {
  return (
    <label className="block text-sm font-medium text-slate-700">
      {label}
      <input
        autoComplete={autoComplete}
        aria-invalid={Boolean(error)}
        className={`mt-1.5 h-12 w-full rounded-xl border bg-white px-3 text-sm outline-none transition placeholder:text-slate-400 focus:ring-2 ${
          error
            ? "border-red-400 focus:border-red-500 focus:ring-red-100"
            : "border-slate-300 focus:border-[#800000] focus:ring-red-100"
        }`}
        inputMode={inputMode}
        max={max}
        maxLength={maxLength}
        min={min}
        placeholder={placeholder}
        type={type}
        {...register(name, rules)}
      />
      {error && (
        <span className="mt-1 block text-xs text-red-700" role="alert">
          {error.message}
        </span>
      )}
    </label>
  );
}

function ReviewStep({ detail, icon: Icon, title }) {
  return (
    <div className="flex items-start gap-3">
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-white/10">
        <Icon aria-hidden="true" size={19} />
      </span>
      <div>
        <h3 className="text-sm font-semibold">{title}</h3>
        <p className="mt-1 text-xs leading-5 text-white/70">{detail}</p>
      </div>
    </div>
  );
}

function RegistrationNextSteps({ firstName, onContinue }) {
  return (
    <div className="min-h-dvh bg-[#faf8f7] px-5 py-10 text-slate-950 sm:px-8 sm:py-16">
      <main className="mx-auto max-w-3xl">
        <Link aria-label="TagRide home" className="inline-block" to="/">
          <img alt="TagRide Driver" className="h-9 w-auto" src="/tagride-driver-logo.png" />
        </Link>
        <section className="mt-8 overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
          <div className="bg-[#800000] px-6 py-8 text-white sm:px-10 sm:py-10">
            <span className="grid size-12 place-items-center rounded-2xl bg-white/10">
              <Check aria-hidden="true" size={25} />
            </span>
            <p className="mt-5 text-xs font-semibold uppercase tracking-[0.18em] text-white/65">
              Registration received
            </p>
            <h1 className="mt-2 text-3xl font-semibold sm:text-4xl">
              {firstName ? `Thanks, ${firstName}.` : "Thanks for registering."}
            </h1>
            <p className="mt-3 max-w-xl text-sm leading-6 text-white/75">
              Your next step is an in-person vehicle and driver review at a
              TagRide centre.
            </p>
          </div>

          <div className="space-y-6 p-6 sm:p-10">
            <div className="rounded-2xl border border-[#e8d2ce] bg-[#fbf6f5] p-5">
              <h2 className="font-semibold text-slate-900">
                Bring your registered vehicle and original documents
              </h2>
              <p className="mt-2 text-sm leading-6 text-slate-600">
                The centre will inspect the vehicle and verify your identity
                and relevant driver and vehicle documents. Ask the centre to
                confirm the exact document checklist before your visit.
              </p>
            </div>

            <div>
              <h2 className="font-semibold text-slate-900">
                Biometric registration takes place in person
              </h2>
              <p className="mt-2 text-sm leading-6 text-slate-600">
                The centre will explain the biometric method and request your
                explicit consent before enrollment. Biometric samples are not
                collected in this app; record any completed verification as
                status only.
              </p>
            </div>

            <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-950">
              <MapPin className="mt-0.5 shrink-0" size={19} />
              <p>
                Choose your city and state in the{" "}
                <Link
                  className="font-semibold underline underline-offset-2"
                  to="/verification-centers"
                >
                  accredited centre directory
                </Link>
                . Listings are being prepared; do not travel until a centre and
                visit arrangements are confirmed.
              </p>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row">
              <Link
                className="inline-flex min-h-12 flex-1 items-center justify-center rounded-xl border border-slate-300 px-5 py-3 text-center text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                to="/verification-centers"
              >
                Find an accredited centre
              </Link>
              <button
                className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-[#800000] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#650000]"
                onClick={onContinue}
                type="button"
              >
                Continue to driver account <ArrowRight size={17} />
              </button>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}

export default DriverSignup;

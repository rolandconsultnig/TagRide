import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { Link, useNavigate } from "react-router-dom";
import { Button, Heading, Input } from "../components";
import PhoneVerification from "../components/PhoneVerification";
import { PHONE_VERIFICATION_ENABLED } from "../utils/features";
import axios from "axios";
import { setToken } from "../utils/session";
import { isValidPassword, PASSWORD_POLICY_MESSAGE } from "../utils/password";

function UserSignup() {
  const [responseError, setResponseError] = useState("");
  const [loading, setLoading] = useState(false);
  const [phoneVerificationToken, setPhoneVerificationToken] = useState(null);
  const [verifiedPhone, setVerifiedPhone] = useState("");

  const {
    handleSubmit,
    register,
    watch,
    formState: { errors },
  } = useForm();
  const phone = watch("phone") || "";
  const email = watch("email") || "";
  const navigation = useNavigate();

  const signupUser = async (data) => {
    if (!isValidPassword(data.password)) {
      setResponseError(PASSWORD_POLICY_MESSAGE);
      return;
    }
    if (
      PHONE_VERIFICATION_ENABLED &&
      (!phoneVerificationToken || verifiedPhone !== data.phone)
    ) {
      setResponseError("Verify your phone number before creating your account.");
      return;
    }
    const cleanEmail = (data.email || "").trim();
    const userData = {
      fullname: {
        firstname: data.firstname,
        lastname: data.lastname,
      },
      ...(cleanEmail ? { email: cleanEmail } : {}),
      password: data.password,
      phone: data.phone,
      ...(PHONE_VERIFICATION_ENABLED ? { phoneVerificationToken } : {}),
    };

    try {
      setLoading(true);
      setResponseError("");
      const response = await axios.post(
        `${import.meta.env.VITE_SERVER_URL}/user/register`,
        userData
      );
      setToken(response.data.token);
      navigation("/home");
    } catch (error) {
      setResponseError(
        error.response?.data?.error?.message ||
          error.response?.data?.message ||
          error.response?.data?.errors?.[0]?.msg ||
          "We could not create your account. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timeout = setTimeout(() => setResponseError(""), 7000);
    return () => clearTimeout(timeout);
  }, [responseError]);

  return (
    <div className="flex min-h-dvh w-full flex-col justify-between p-4 pt-6">
      <div>
        <Heading title={"User Sign Up🧑🏻"} />
        <form onSubmit={handleSubmit(signupUser)}>
          <div className="-mb-2 flex gap-4">
            <Input label="First name" name="firstname" register={register} error={errors.firstname} />
            <Input label="Last name" name="lastname" register={register} error={errors.lastname} />
          </div>
          <Input
            label="Phone Number"
            type="tel"
            name="phone"
            placeholder="08012345678"
            register={register}
            error={errors.phone}
          />
          <Input
            label="Email (optional — also for Email OTP)"
            type="email"
            name="email"
            placeholder="Optional — you@example.com"
            register={register}
            error={errors.email}
          />
          {PHONE_VERIFICATION_ENABLED && (
            <PhoneVerification
              phone={phone}
              email={email}
              userType="user"
              onVerified={(token, verifiedValue) => {
                setPhoneVerificationToken(token);
                setVerifiedPhone(token ? verifiedValue : "");
                setResponseError("");
              }}
            />
          )}
          <Input
            label="Password"
            type="password"
            name="password"
            placeholder="Min 6 chars (letter, number & symbol)"
            register={register}
            error={errors.password}
          />
          {responseError && (
            <p className="mb-4 text-center text-sm text-red-500" role="alert">{responseError}</p>
          )}
          <Button title="Sign Up" loading={loading} type="submit" />
        </form>
        <p className="mt-4 text-center text-sm font-normal">
          Already have an account? <Link to="/login" className="font-semibold">Login</Link>
        </p>
      </div>
      <div className="mt-6">
        <Button type="link" path="/driver/signup" title="Sign Up as Driver" classes="bg-orange-500" />
      </div>
    </div>
  );
}

export default UserSignup;

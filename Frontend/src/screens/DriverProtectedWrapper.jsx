import axios from "axios";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useDriver } from "../contexts/DriverContext";
import VerifyEmail from "../components/VerifyEmail";
import Loading from "./Loading";
import { clearSession, saveUserData } from "../utils/session";

function DriverProtectedWrapper({ children }) {
  const token = localStorage.getItem("token");
  const navigate = useNavigate();
  const { driver, setDriver } = useDriver();

  const [loading, setLoading] = useState(true);
  const [isVerified, setIsVerified] = useState(null);

  useEffect(() => {
    if (!token) {
      navigate("/driver/login");
      return;
    }

    axios
      .get(`${import.meta.env.VITE_SERVER_URL}/driver/profile`, {
        headers: {
          token: token,
        },
      })
      .then((response) => {
        const driverProfile = response.data.driver;
        setDriver(driverProfile);
        saveUserData({ type: "driver", data: driverProfile });
        setIsVerified(driverProfile.emailVerified);
      })
      .catch(() => {
        clearSession();
        navigate("/driver/login");
      })
      .finally(() => {
        setLoading(false);
      });
  }, [token]);

  if (loading) return <Loading />;

  if (isVerified === false) {
    return <VerifyEmail user={driver} role={"driver"} />;
  }

  return <>{children}</>;
}

export default DriverProtectedWrapper;

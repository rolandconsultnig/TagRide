import { useEffect } from "react";
import { ArrowRight } from "lucide-react";
import { Button } from "../components/index";
import { useNavigate } from "react-router-dom";
import logoWhite from "/tagride-logo-white.png";

function GetStarted() {
  const navigate = useNavigate();
  useEffect(() => {
    const userData = localStorage.getItem("userData");
    if (userData) {
      if (JSON.parse(userData).type == "user") {
        navigate("/home");
      } else if (JSON.parse(userData).type == "driver") {
        navigate("/driver/home");
      }
    }
  }, []);
  return (
    <div className="flex flex-col justify-between w-full h-full bg-brand">
      <div className="flex-1 flex flex-col items-center justify-center gap-6 p-6 text-white">
        <img
          className="h-14 object-contain"
          src={logoWhite}
          alt="TagRide"
        />
        <h1 className="text-3xl font-bold text-center leading-tight">
          Tag Along.
          <br />
          Ride Easy.
        </h1>
        <p className="text-sm text-white/80 text-center max-w-xs">
          Affordable, reliable rides on demand. Safe, comfortable, and ready
          when you are.
        </p>
      </div>

      <div
        className="flex flex-col bg-white p-4 pb-8 gap-8 rounded-t-lg
      "
      >
        <h1 className="text-2xl font-semibold">Get started with TagRide</h1>
        <Button
          title={"Continue"}
          path={"/login"}
          type={"link"}
          icon={<ArrowRight />}
        />
      </div>
    </div>
  );
}

export default GetStarted;

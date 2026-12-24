import { BrowserRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";
import BackendOffice from "./screens/BackendOffice";
import PublicWebsite from "./screens/PublicWebsite";
import VerificationCenters from "./screens/VerificationCenters";
import CustomerServicesHub from "./screens/CustomerServicesHub";
import DriverServicesHub from "./screens/DriverServicesHub";
import TripShareView from "./screens/TripShareView";
import {
  UserLogin,
  DriverLogin,
  UserHomeScreen,
  DriverHomeScreen,
  UserProtectedWrapper,
  DriverProtectedWrapper,
  UserSignup,
  DriverSignup,
  RideHistory,
  UserEditProfile,
  DriverEditProfile,
  Error,
  ChatScreen,
  VerifyEmail,
  ResetPassword,
  ForgotPassword
} from "./screens/";
import { logger } from "./utils/logger";
import { SocketDataContext } from "./contexts/SocketContext";
import { useEffect, useContext } from "react";
import { ChevronLeft, Trash2 } from "lucide-react";

function App() {
  return (
    <BrowserRouter>
      <AppRouter />
    </BrowserRouter>
  );
}

function AppRouter() {
  const location = useLocation();
  const isOffice = location.pathname.startsWith("/office");
  const isPublicWebsite = location.pathname === "/";
  const isDriverSignup = location.pathname.startsWith("/driver/signup");
  const isVerificationCenters = location.pathname === "/verification-centers";
  const isRiderLogin = location.pathname === "/login";
  const isDriverLogin = location.pathname === "/driver/login";
  const isWideSurface =
    isOffice ||
    isPublicWebsite ||
    isDriverSignup ||
    isVerificationCenters ||
    isRiderLogin ||
    isDriverLogin ||
    location.pathname === "/home" ||
    location.pathname.startsWith("/driver/home") ||
    location.pathname.startsWith("/services") ||
    location.pathname.startsWith("/driver/hub") ||
    location.pathname.startsWith("/trip-share");

  return (
    <div className={isWideSurface ? "min-h-dvh w-full bg-slate-100" : "w-full h-dvh flex items-center"}>
      <div className={isWideSurface ? "min-h-dvh w-full bg-white" : "relative w-full sm:min-w-96 sm:w-96 h-full bg-white overflow-hidden"}>
        {!isWideSurface && (
          <div className="absolute top-36 -right-11 opacity-20 hover:opacity-100 z-50 flex items-center p-1 PL-0 gap-1 bg-zinc-50 border-2 border-r-0 border-gray-300 hover:-translate-x-11 rounded-l-md transition-all duration-300">
            <ChevronLeft />
            <button
              className="flex justify-center items-center w-10 h-10 rounded-lg border-2 border-red-300 bg-red-200 text-red-500"
              onClick={() => {
                alert("This will clear all your data and log you out to fix the app in case it got corrupted. Please confirm to proceed.");
                if (confirm("Are you sure you want to reset the app?")) {
                  localStorage.clear();
                  sessionStorage.clear();
                  window.location.reload();
                }
              }}
            >
              <Trash2 strokeWidth={1.8} width={18} />
            </button>
          </div>
        )}
        <LoggingWrapper />
        <Routes>
          <Route path="/office/*" element={<BackendOffice />} />
          <Route path="/" element={<PublicWebsite />} />
          <Route path="/download" element={<Navigate to="/#download" replace />} />
          <Route path="/downloads" element={<Navigate to="/#download" replace />} />
          <Route
            path="/home"
            element={
              <UserProtectedWrapper>
                <UserHomeScreen />
              </UserProtectedWrapper>
            }
          />
          <Route path="/login" element={<UserLogin />} />
          <Route path="/signup" element={<UserSignup />} />
          <Route
            path="/user/edit-profile"
            element={
              <UserProtectedWrapper>
                <UserEditProfile />
              </UserProtectedWrapper>
            }
          />
          <Route
            path="/user/rides"
            element={
              <UserProtectedWrapper>
                <RideHistory />
              </UserProtectedWrapper>
            }
          />
          <Route
            path="/driver/home"
            element={
              <DriverProtectedWrapper>
                <DriverHomeScreen />
              </DriverProtectedWrapper>
            }
          />
          <Route path="/driver/login" element={<DriverLogin />} />
          <Route path="/captain/*" element={<LegacyDriverRedirect />} />
          <Route path="/driver/signup" element={<DriverSignup />} />
          <Route
            path="/verification-centers"
            element={<VerificationCenters />}
          />
          <Route
            path="/driver/edit-profile"
            element={
              <DriverProtectedWrapper>
                <DriverEditProfile />
              </DriverProtectedWrapper>
            }
          />
          <Route
            path="/driver/rides"
            element={
              <DriverProtectedWrapper>
                <RideHistory />
              </DriverProtectedWrapper>
            }
          />
          <Route path="/:userType/chat/:rideId" element={<ChatScreen />} />
          <Route path="/verify-email/:userType" element={<VerifyEmail />} />
          <Route path="/reset-password/:userType" element={<ResetPassword />} />
          <Route path="/:userType/verify-email/" element={<VerifyEmail />} />
          <Route path="/:userType/forgot-password/" element={<ForgotPassword />} />
          <Route path="/:userType/reset-password/" element={<ResetPassword />} />
          <Route
            path="/services"
            element={
              <UserProtectedWrapper>
                <CustomerServicesHub />
              </UserProtectedWrapper>
            }
          />
          <Route
            path="/driver/hub"
            element={
              <DriverProtectedWrapper>
                <DriverServicesHub />
              </DriverProtectedWrapper>
            }
          />
          <Route path="/trip-share/:token" element={<TripShareView />} />
          <Route path="*" element={<Error />} />
        </Routes>
      </div>
      {!isWideSurface && (
        <div className="hidden sm:block w-full h-full bg-[#eae1fe] overflow-hidden select-none border-l-2 border-black">
          <img
            className="h-full object-cover mx-auto select-none"
            src="/get_started_illustration.jpg"
            alt="TagRide side illustration"
          />
        </div>
      )}
    </div>
  );
}

export default App;

function LoggingWrapper() {
  const location = useLocation();
  const { socket } = useContext(SocketDataContext);

  useEffect(() => {
    if (socket?.connected) {
      logger(socket);
    }
  }, [location.pathname, location.search, socket]);
  return null;
}

function LegacyDriverRedirect() {
  const location = useLocation();
  const driverPath = location.pathname.replace(/^\/captain(?=\/|$)/, "/driver");
  return <Navigate to={`${driverPath}${location.search}${location.hash}`} replace />;
}
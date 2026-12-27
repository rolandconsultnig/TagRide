import { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import {
  AlertTriangle,
  Award,
  Bike,
  Car,
  CheckCircle2,
  Clock,
  Coffee,
  Compass,
  FileCheck2,
  Flame,
  Landmark,
  MapPin,
  MessageSquare,
  Moon,
  Navigation,
  Phone,
  Power,
  RefreshCw,
  Share2,
  ShieldAlert,
  Sparkles,
  Star,
  Sun,
  TrendingUp,
  Truck,
  Wallet,
  Wrench,
  XCircle,
  Zap,
} from "lucide-react";
import { useDriver } from "../contexts/DriverContext";
import { SocketDataContext } from "../contexts/SocketContext";
import { Alert, Sidebar } from "../components";
import OsmMap from "../components/OsmMap";
import { useAlert } from "../hooks/useAlert";
import { geocodeAddress } from "../utils/geocode";
import { decodePolyline } from "../utils/polyline";
import { formatCurrency } from "../utils/formatters";
import Console from "../utils/console";

const API = import.meta.env.VITE_SERVER_URL;

const WORKING_AREAS = [
  { label: "Lagos — Ikeja & Mainland", lat: 6.6018, lng: 3.3515 },
  { label: "Lagos — Victoria Island", lat: 6.4281, lng: 3.4219 },
  { label: "Lagos — Lekki Phase 1", lat: 6.4474, lng: 3.4723 },
  { label: "Lagos — Surulere & Yaba", lat: 6.5059, lng: 3.3781 },
  { label: "Lagos — Apapa & Port", lat: 6.4488, lng: 3.359 },
  { label: "Abuja — Wuse & Maitama", lat: 9.0765, lng: 7.4951 },
  { label: "Port Harcourt — GRA", lat: 4.8156, lng: 7.0498 },
];

const HEAT_ZONES = [
  { name: "Victoria Island", lat: 6.4281, lng: 3.4219, intensity: 95, radiusMeters: 2200, label: "Very High Demand" },
  { name: "Lekki Phase 1", lat: 6.4474, lng: 3.4723, intensity: 88, radiusMeters: 2000, label: "High Demand" },
  { name: "Ikeja GRA / Airport", lat: 6.5818, lng: 3.3461, intensity: 92, radiusMeters: 2200, label: "Airport Surge" },
  { name: "Yaba & Surulere", lat: 6.5095, lng: 3.3711, intensity: 76, radiusMeters: 1800, label: "Busy Commute" },
  { name: "Apapa Corridor", lat: 6.4488, lng: 3.359, intensity: 72, radiusMeters: 1700, label: "Haulage & Cargo" },
];

const CANCEL_REASONS = [
  { key: "rider_no_show", label: "Rider did not show up at pickup" },
  { key: "far_pickup", label: "Pickup location is too far / traffic blocked" },
  { key: "vehicle_issue", label: "Vehicle mechanical / fuel issue" },
  { key: "safety_concern", label: "Safety concern at pickup area" },
  { key: "other", label: "Other reason" },
];

const DOC_FIELDS = [
  { key: "nin", label: "National ID (NIN)" },
  { key: "license", label: "Driving Licence" },
  { key: "profilePhoto", label: "Driver Profile Photo" },
  { key: "insurance", label: "Vehicle Insurance" },
  { key: "roadworthiness", label: "Road Worthiness Certificate" },
  { key: "bikePapers", label: "Bike Papers (Bike Couriers)" },
  { key: "deliveryBoxPhoto", label: "Delivery Box Photo (Bike Couriers)" },
  { key: "truckPapers", label: "Truck Papers (Haulage)" },
];

function playBeep() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    gain.gain.setValueAtTime(0.18, ctx.currentTime);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.28);
  } catch {
    // ignore autoplay restriction
  }
  try {
    if (navigator.vibrate) navigator.vibrate([180, 90, 180]);
  } catch {
    // ignore
  }
}

function driverTier(trips, rating) {
  if (trips >= 200 && rating >= 4.8) return { name: "Platinum", color: "bg-indigo-600 text-white" };
  if (trips >= 80 && rating >= 4.6) return { name: "Gold", color: "bg-amber-500 text-slate-950" };
  if (trips >= 25 && rating >= 4.4) return { name: "Silver", color: "bg-slate-400 text-slate-950" };
  return { name: "Bronze", color: "bg-amber-800 text-white" };
}

function DriverHomeScreen() {
  const { driver, setDriver } = useDriver();
  const { socket, connected } = useContext(SocketDataContext);
  const { alert, showAlert, hideAlert } = useAlert();

  const [tab, setTab] = useState("drive");
  const [darkMode, setDarkMode] = useState(false);
  const [showHeatMap, setShowHeatMap] = useState(true);
  const [loading, setLoading] = useState(false);

  // Availability & Preferences
  const [isOnline, setIsOnline] = useState(driver?.status === "active");
  const [breakUntil, setBreakUntil] = useState(null);
  const [serviceMode, setServiceMode] = useState(
    driver?.vehicle?.type === "bike" ? "bike" : "ride"
  );
  const [workingArea, setWorkingArea] = useState(WORKING_AREAS[0].label);
  const [destinationMode, setDestinationMode] = useState("");

  // Location & Map
  const [driverCoords, setDriverCoords] = useState([WORKING_AREAS[0].lat, WORKING_AREAS[0].lng]);
  const [gpsSource, setGpsSource] = useState("city_default");
  const [mapMarkers, setMapMarkers] = useState([
    { position: [WORKING_AREAS[0].lat, WORKING_AREAS[0].lng], label: "Your Location", color: "#800000" },
  ]);
  const [mapRoute, setMapRoute] = useState([]);

  // Daily Pass, Stats & Vehicle Care
  const [dailyPass, setDailyPass] = useState(null);
  const [stats, setStats] = useState(null);
  const [docsData, setDocsData] = useState(null);
  const [vehicleCare, setVehicleCare] = useState(null);
  const [careTipsTab, setCareTipsTab] = useState("mine");
  const [odoForm, setOdoForm] = useState({ currentOdometerKm: "", lastServiceOdometerKm: "", serviceIntervalKm: "" });
  const [serviceForm, setServiceForm] = useState({ serviceType: "", odometerKm: "", costNgn: "", notes: "" });
  const [topUpAmount, setTopUpAmount] = useState(6000);
  const [pendingPaystackRef, setPendingPaystackRef] = useState("");

  // Dispatch & Active Ride
  const [incomingOffer, setIncomingOffer] = useState(null);
  const [offerCountdown, setOfferCountdown] = useState(25);
  const [pendingRides, setPendingRides] = useState([]);
  const [activeRide, setActiveRide] = useState(null);
  const [rideStage, setRideStage] = useState("idle"); // idle | accepted | arrived | ongoing
  const [otp, setOtp] = useState("");
  const [otpError, setOtpError] = useState("");
  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState(CANCEL_REASONS[0].key);

  // Forms (Bank, Docs, Safety Incident)
  const [bankForm, setBankForm] = useState({ bankName: "", accountNumber: "", accountName: "" });
  const [docUploads, setDocUploads] = useState({});
  const [incidentForm, setIncidentForm] = useState({
    category: "safety",
    subject: "",
    message: "",
  });

  const coordsRef = useRef(driverCoords);
  coordsRef.current = driverCoords;

  const isPassActive = dailyPass?.status === "active";
  const passPrice = dailyPass?.priceNgn ?? 6000;

  // Load Daily Pass, Stats, Documents, Profile
  const loadDriverData = useCallback(async () => {
    try {
      const [passRes, statsRes, docsRes, profRes, careRes] = await Promise.all([
        axios.get(`${API}/driver/daily-pass`).catch(() => null),
        axios.get(`${API}/driver/stats`).catch(() => null),
        axios.get(`${API}/driver/documents/status`).catch(() => null),
        axios.get(`${API}/driver/profile`).catch(() => null),
        axios.get(`${API}/driver/vehicle-care`).catch(() => null),
      ]);

      if (passRes?.data?.dailyPass) {
        setDailyPass(passRes.data.dailyPass);
      }
      if (statsRes?.data?.stats) {
        setStats(statsRes.data.stats);
      }
      if (docsRes?.data) {
        setDocsData(docsRes.data);
      }
      const vc = careRes?.data?.vehicleCare || careRes?.data?.data?.vehicleCare;
      if (vc) {
        setVehicleCare(vc);
        setOdoForm({
          currentOdometerKm: String(Math.round(vc.currentOdometerKm || 0)),
          lastServiceOdometerKm: String(Math.round(vc.lastServiceOdometerKm || 0)),
          serviceIntervalKm: String(vc.serviceIntervalKm || 5000),
        });
      }
      const latestDriver = profRes?.data?.driver;
      if (latestDriver) {
        setDriver(latestDriver);
        setIsOnline(latestDriver.status === "active");
        if (latestDriver.workingArea) setWorkingArea(latestDriver.workingArea);
        if (latestDriver.serviceMode) setServiceMode(latestDriver.serviceMode);
        if (latestDriver.destinationMode) setDestinationMode(latestDriver.destinationMode);
        if (latestDriver.bankDetails) {
          setBankForm({
            bankName: latestDriver.bankDetails.bankName || "",
            accountNumber: latestDriver.bankDetails.accountNumber || "",
            accountName: latestDriver.bankDetails.accountName || "",
          });
        }
        // Restore any ongoing/accepted ride directly from authoritative profile
        const existingActive = (latestDriver.rides || []).find((r) =>
          ["accepted", "ongoing"].includes(r?.status)
        );
        if (existingActive) {
          setActiveRide(existingActive);
          setRideStage(
            existingActive.status === "ongoing"
              ? "ongoing"
              : existingActive.arrivedAt
                ? "arrived"
                : "accepted"
          );
        }
      }
    } catch (error) {
      Console.error("Failed to load driver dashboard data:", error);
    }
  }, [setDriver]);

  useEffect(() => {
    if (driver?._id) loadDriverData();
  }, [driver?._id, loadDriverData]);

  // Fetch waiting pending rides matching this driver's vehicle
  const loadPendingRides = useCallback(async () => {
    if (!isOnline || activeRide) return;
    try {
      const res = await axios.get(`${API}/ride/pending`);
      const list = res.data?.rides || [];
      setPendingRides(list);
    } catch {
      // ignore transient errors
    }
  }, [isOnline, activeRide]);

  useEffect(() => {
    if (!isOnline || activeRide) {
      setPendingRides([]);
      return;
    }
    loadPendingRides();
    const timer = setInterval(loadPendingRides, 8000);
    return () => clearInterval(timer);
  }, [isOnline, activeRide, loadPendingRides]);

  // Broadcast live location (with automatic Working Area fallback if browser GPS fails)
  const broadcastLocation = useCallback(
    (explicitCoords = null) => {
      const sendCoords = (lat, lng, sourceLabel) => {
        setDriverCoords([lat, lng]);
        setGpsSource(sourceLabel);
        if (!activeRide) {
          setMapMarkers([{ position: [lat, lng], label: "You (Driver)", color: "#800000" }]);
          setMapRoute([]);
        }
        if (socket.connected) {
          socket.emit("update-location-driver", { location: { ltd: lat, lng } });
          socket.emit("heartbeat");
        }
      };

      if (Array.isArray(explicitCoords) && explicitCoords.every(Number.isFinite)) {
        sendCoords(explicitCoords[0], explicitCoords[1], "area_pin");
        return;
      }

      if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            sendCoords(pos.coords.latitude, pos.coords.longitude, "live_gps");
          },
          () => {
            // Fallback to selected city working area so dispatch ALWAYS works
            const area = WORKING_AREAS.find((a) => a.label === workingArea) || WORKING_AREAS[0];
            sendCoords(area.lat, area.lng, "city_default");
          },
          { enableHighAccuracy: true, timeout: 6000, maximumAge: 10000 }
        );
      } else {
        const area = WORKING_AREAS.find((a) => a.label === workingArea) || WORKING_AREAS[0];
        sendCoords(area.lat, area.lng, "city_default");
      }
    },
    [socket, activeRide, workingArea]
  );

  // Socket lifecycle: always join + send location on connect AND reconnect
  useEffect(() => {
    if (!driver?._id) return;

    const registerPresence = () => {
      socket.emit("join");
      if (isOnline) {
        socket.emit("driver-status", { status: "active" });
        broadcastLocation();
      }
    };

    if (socket.connected) registerPresence();
    socket.on("connect", registerPresence);

    const handleNewRide = (ride) => {
      if (!isOnline || activeRide) return;
      if (breakUntil && new Date(breakUntil).getTime() > Date.now()) return;
      playBeep();
      setIncomingOffer(ride);
      setOfferCountdown(25);
      loadPendingRides();
    };

    const handleRideCancelled = (ride) => {
      if (incomingOffer && String(incomingOffer._id) === String(ride?._id)) {
        setIncomingOffer(null);
      }
      if (activeRide && String(activeRide._id) === String(ride?._id)) {
        setActiveRide(null);
        setRideStage("idle");
        showAlert("Trip Cancelled", "The rider cancelled this trip.", "warning");
        broadcastLocation();
      }
      loadPendingRides();
    };

    const handleRideTaken = (ride) => {
      const takenId = String(ride?._id || ride?.rideId || "");
      if (!takenId) return;
      if (incomingOffer && String(incomingOffer._id) === takenId) {
        setIncomingOffer(null);
      }
      setPendingRides((prev) => prev.filter((r) => String(r._id) !== takenId));
    };

    const handleDailyPassExpired = (payload) => {
      setIsOnline(false);
      setIncomingOffer(null);
      setPendingRides([]);
      showAlert(
        "24-Hour Daily Pass Expired",
        payload?.message ||
          "Your 24-hour Daily Pass has expired and stopped automatically. Activate a new 24-hour pass to continue driving.",
        "warning"
      );
      setTab("pass");
      loadDriverData();
    };

    const handlePaymentConfirmed = (payload) => {
      setPendingPaystackRef("");
      showAlert(
        "Paystack Payment Confirmed",
        payload?.message || "Your Paystack payment has been credited!",
        "success"
      );
      loadDriverData();
    };

    socket.on("new-ride", handleNewRide);
    socket.on("ride-cancelled", handleRideCancelled);
    socket.on("ride-taken", handleRideTaken);
    socket.on("daily-pass-expired", handleDailyPassExpired);
    socket.on("payment-confirmed", handlePaymentConfirmed);

    const locInterval = setInterval(() => {
      if (isOnline) broadcastLocation();
    }, 12000);

    return () => {
      clearInterval(locInterval);
      socket.off("connect", registerPresence);
      socket.off("new-ride", handleNewRide);
      socket.off("ride-cancelled", handleRideCancelled);
      socket.off("ride-taken", handleRideTaken);
      socket.off("daily-pass-expired", handleDailyPassExpired);
      socket.off("payment-confirmed", handlePaymentConfirmed);
    };
  }, [driver?._id, socket, isOnline, activeRide, breakUntil, incomingOffer, broadcastLocation, loadPendingRides, showAlert]);

  // Countdown timer for incoming ride request
  useEffect(() => {
    if (!incomingOffer) return;
    if (offerCountdown <= 0) {
      setIncomingOffer(null);
      return;
    }
    const timer = setTimeout(() => setOfferCountdown((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [incomingOffer, offerCountdown]);

  // Update map route whenever activeRide or rideStage changes
  useEffect(() => {
    if (!activeRide) return;
    let cancelled = false;
    const renderTripRoute = async () => {
      const road = decodePolyline(activeRide.polyline);
      const targetText =
        rideStage === "ongoing" ? activeRide.destination : activeRide.pickup;
      const targetLabel = rideStage === "ongoing" ? "Drop-off" : "Pickup";

      if (rideStage === "ongoing" && road.length > 1) {
        if (cancelled) return;
        setMapMarkers([
          { position: road[0], label: "Pickup", color: "#15803D" },
          { position: road[road.length - 1], label: "Drop-off", color: "#800000", permanent: true },
        ]);
        setMapRoute(road);
        return;
      }

      const targetCoords = await geocodeAddress(targetText);
      if (cancelled || !targetCoords) return;
      const current = coordsRef.current;
      setMapMarkers([
        { position: current, label: "You", color: "#0f172a" },
        {
          position: targetCoords,
          label: targetLabel,
          color: targetLabel === "Pickup" ? "#15803D" : "#800000",
          permanent: true,
        },
      ]);
      setMapRoute([current, targetCoords]);
    };
    renderTripRoute();
    return () => {
      cancelled = true;
    };
  }, [activeRide, rideStage]);

  // Daily Pass & Paystack Checkout Actions
  const startPaystackCheckout = async ({ purpose, amountNgn }) => {
    setLoading(true);
    try {
      const res = await axios.post(`${API}/payments/initialize`, {
        purpose,
        amountNgn,
        serviceType: serviceMode,
      });
      const data = res.data?.data || res.data;
      const url = data?.payment?.authorization_url;
      const ref = data?.payment?.reference;
      if (ref) setPendingPaystackRef(ref);
      if (url) {
        window.open(url, "_blank", "noopener,noreferrer");
        showAlert(
          "Paystack Checkout Opened",
          "Complete payment via Bank Transfer, Card, or USSD in the Paystack window, then click 'Verify Payment'.",
          "success"
        );
      }
    } catch (err) {
      showAlert(
        "Paystack Payment",
        err.response?.data?.error?.message || err.response?.data?.message || "Could not start Paystack checkout.",
        "failure"
      );
    } finally {
      setLoading(false);
    }
  };

  const verifyPaystackPayment = async (refOverride = null) => {
    const ref = refOverride || pendingPaystackRef;
    if (!ref) return;
    setLoading(true);
    try {
      const res = await axios.get(`${API}/payments/verify/${encodeURIComponent(ref)}`);
      const data = res.data?.data || res.data;
      if (data?.fulfillment?.fulfilled) {
        setPendingPaystackRef("");
        showAlert("Payment Confirmed", data.fulfillment.message || "Paystack payment verified!", "success");
        await loadDriverData();
      } else {
        showAlert("Still Pending", res.data?.message || "Payment is not confirmed yet. Complete checkout and retry.", "warning");
      }
    } catch (err) {
      showAlert(
        "Verification Failed",
        err.response?.data?.error?.message || err.response?.data?.message || "Could not verify Paystack payment.",
        "failure"
      );
    } finally {
      setLoading(false);
    }
  };

  const activatePass = async ({ useFreeTrial = false, paymentMethod = "wallet" }) => {
    setLoading(true);
    try {
      const res = await axios.post(`${API}/driver/daily-pass/activate`, {
        useFreeTrial,
        paymentMethod,
        serviceType: serviceMode,
      });
      if (res.data?.dailyPass) setDailyPass(res.data.dailyPass);
      showAlert("Daily Pass Active", res.data?.message || "Keep 100% of your fares today!", "success");
      await loadDriverData();
    } catch (err) {
      showAlert(
        "Daily Pass",
        err.response?.data?.error?.message || err.response?.data?.message || "Could not activate Daily Pass.",
        "failure"
      );
    } finally {
      setLoading(false);
    }
  };

  // Toggle Online / Offline
  const toggleOnline = async (nextOnline) => {
    setLoading(true);
    try {
      const area = WORKING_AREAS.find((a) => a.label === workingArea) || WORKING_AREAS[0];
      const lat = driverCoords?.[0] || area.lat;
      const lng = driverCoords?.[1] || area.lng;
      await axios.patch(`${API}/driver/status`, {
        status: nextOnline ? "active" : "inactive",
        location: { ltd: lat, lng },
      });
      setIsOnline(nextOnline);
      setBreakUntil(null);
      if (socket.connected) {
        socket.emit("driver-status", { status: nextOnline ? "active" : "inactive" });
        if (nextOnline) {
          socket.emit("join");
          socket.emit("update-location-driver", { location: { ltd: lat, lng } });
        }
      }
      showAlert(
        nextOnline ? "You Are Online" : "You Are Offline",
        nextOnline
          ? "Ready to receive trips. You keep 100% of every fare today!"
          : "You will not receive new trip requests.",
        "success"
      );
      await loadDriverData();
    } catch (err) {
      const code = err.response?.data?.error?.code;
      const msg = err.response?.data?.error?.message || err.response?.data?.message || "Could not update status.";
      showAlert(code === "DAILY_PASS_REQUIRED" ? "Daily Pass Required" : "Status Error", msg, "failure");
      if (code === "DAILY_PASS_REQUIRED") setTab("pass");
    } finally {
      setLoading(false);
    }
  };

  const startBreak = async (minutes) => {
    const until = new Date(Date.now() + minutes * 60000).toISOString();
    setBreakUntil(until);
    await toggleOnline(false);
    await axios.patch(`${API}/driver/preferences`, { breakUntil: until }).catch(() => {});
    showAlert("Break Mode Active", `Requests paused for ${minutes} minutes.`, "warning");
  };

  const handleWorkingAreaChange = async (label) => {
    setWorkingArea(label);
    const area = WORKING_AREAS.find((a) => a.label === label);
    if (area) {
      broadcastLocation([area.lat, area.lng]);
    }
    await axios.patch(`${API}/driver/preferences`, { workingArea: label }).catch(() => {});
  };

  const toggleAutoBuy = async () => {
    const nextVal = !dailyPass?.autoBuyDailyPass;
    try {
      await axios.patch(`${API}/driver/preferences`, { autoBuyDailyPass: nextVal });
      setDailyPass((prev) => (prev ? { ...prev, autoBuyDailyPass: nextVal } : prev));
      showAlert(
        "Auto-Buy Updated",
        nextVal ? "Daily Pass will auto-activate when wallet has ₦6,000+." : "Auto-buy disabled.",
        "success"
      );
    } catch {
      showAlert("Error", "Could not update auto-buy setting.", "failure");
    }
  };

  // Ride Lifecycle Actions
  const acceptRide = async (rideToAccept) => {
    const target = rideToAccept || incomingOffer;
    if (!target?._id) return;
    setLoading(true);
    try {
      const res = await axios.post(`${API}/ride/confirm`, { rideId: target._id });
      const confirmed = res.data?.data || res.data;
      setActiveRide(confirmed);
      setRideStage("accepted");
      setIncomingOffer(null);
      setPendingRides((prev) => prev.filter((r) => String(r._id) !== String(target._id)));
      socket.emit("join-room", confirmed._id);
      showAlert("Trip Accepted", "Navigate to pickup. You keep 100% of this fare!", "success");
    } catch (err) {
      showAlert(
        "Could Not Accept Trip",
        err.response?.data?.error?.message || err.response?.data?.message || "Ride is no longer available.",
        "failure"
      );
      setIncomingOffer(null);
      loadPendingRides();
    } finally {
      setLoading(false);
    }
  };

  const declineOffer = async (rideToDecline) => {
    const target = rideToDecline || incomingOffer;
    setIncomingOffer(null);
    setPendingRides((prev) => prev.filter((r) => String(r._id) !== String(target?._id)));
    if (target?._id) {
      try {
        await axios.post(`${API}/ride/decline`, { rideId: target._id });
      } catch {
        if (socket.connected) {
          socket.emit("decline-ride", target._id);
        }
      }
    }
  };

  const markArrived = async () => {
    if (!activeRide?._id) return;
    setLoading(true);
    try {
      await axios.post(`${API}/ride/arrived`, { rideId: activeRide._id });
      setRideStage("arrived");
      showAlert("Rider Notified", "Rider has been notified that you have arrived at pickup.", "success");
    } catch (err) {
      showAlert("Notice", err.response?.data?.message || "Could not notify rider.", "failure");
    } finally {
      setLoading(false);
    }
  };

  const verifyOtpAndStart = async () => {
    if (!activeRide?._id || otp.trim().length !== 6) {
      setOtpError("Enter the 6-digit OTP from the rider.");
      return;
    }
    setLoading(true);
    setOtpError("");
    try {
      const res = await axios.post(`${API}/ride/start-ride`, {
        rideId: activeRide._id,
        otp: otp.trim(),
      });
      setActiveRide(res.data?.data || res.data);
      setRideStage("ongoing");
      setOtp("");
      showAlert("Trip Started", "Drive safely! 100% of this fare is yours.", "success");
    } catch (err) {
      setOtpError(err.response?.data?.error?.message || err.response?.data?.message || "Invalid OTP");
    } finally {
      setLoading(false);
    }
  };

  const completeTrip = async () => {
    if (!activeRide?._id) return;
    setLoading(true);
    try {
      const fareCollected = activeRide.fare || 0;
      await axios.post(`${API}/ride/end-ride`, { rideId: activeRide._id });
      setActiveRide(null);
      setRideStage("idle");
      broadcastLocation();
      showAlert(
        "Trip Completed!",
        `Collect ${formatCurrency(fareCollected)} — You keep 100% (₦0 TagRide commission).`,
        "success"
      );
      await loadDriverData();
    } catch (err) {
      showAlert("Error", err.response?.data?.message || "Could not end trip.", "failure");
    } finally {
      setLoading(false);
    }
  };

  const submitDriverCancel = async () => {
    if (!activeRide?._id) return;
    setLoading(true);
    try {
      await axios.post(`${API}/ride/driver-cancel`, {
        rideId: activeRide._id,
        reason: cancelReason,
      });
      setCancelModalOpen(false);
      setActiveRide(null);
      setRideStage("idle");
      broadcastLocation();
      showAlert("Trip Cancelled", "Trip cancelled with reason recorded.", "warning");
      await loadDriverData();
    } catch (err) {
      showAlert("Cancel Failed", err.response?.data?.message || "Could not cancel trip.", "failure");
    } finally {
      setLoading(false);
    }
  };

  const triggerSos = async () => {
    if (!window.confirm("Trigger Emergency SOS alert to TagRide Safety Desk?")) return;
    try {
      if (activeRide?._id) {
        await axios.post(`${API}/ride/sos`, {
          rideId: activeRide._id,
          location: { lat: driverCoords[0], lng: driverCoords[1] },
        });
      } else {
        await axios.post(`${API}/support/tickets`, {
          category: "safety",
          subject: "Driver Emergency SOS Alert",
          message: `SOS triggered at coordinates (${driverCoords[0].toFixed(5)}, ${driverCoords[1].toFixed(5)}). Immediate assistance requested.`,
        });
      }
      showAlert("SOS Alert Sent", "TagRide Safety & Operations Desk has received your alert. Call 112 for immediate emergency response.", "warning");
    } catch (err) {
      showAlert("SOS Error", err.response?.data?.message || "Please call 112 immediately.", "failure");
    }
  };

  const shareLiveTrip = async () => {
    if (!activeRide?._id) return;
    try {
      const res = await axios.post(`${API}/ride/share`, { rideId: activeRide._id });
      const url = res.data?.shareUrl || res.data?.data?.shareUrl;
      if (url && navigator.clipboard) {
        await navigator.clipboard.writeText(url);
        showAlert("Live Location Link Copied", `Share this link with family: ${url}`, "success");
      } else {
        showAlert("Share Link Ready", url || "Trip share link generated.", "success");
      }
    } catch (err) {
      showAlert("Share Failed", err.response?.data?.message || "Could not generate share link.", "failure");
    }
  };

  const saveBank = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await axios.patch(`${API}/driver/bank`, bankForm);
      showAlert("Bank Details Saved", "Your payout bank account has been updated.", "success");
      loadDriverData();
    } catch (err) {
      showAlert("Bank Update Failed", err.response?.data?.message || "Check bank details.", "failure");
    } finally {
      setLoading(false);
    }
  };

  const handleDocFile = (key, file) => {
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      showAlert("File Too Large", "Please choose an image smaller than 4 MB.", "failure");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setDocUploads((prev) => ({
        ...prev,
        [key]: { ...(prev[key] || {}), image: reader.result, fileName: file.name },
      }));
    };
    reader.readAsDataURL(file);
  };

  const submitDocuments = async (e) => {
    e.preventDefault();
    const payload = {};
    for (const [key, val] of Object.entries(docUploads)) {
      if (val?.image) {
        payload[key] = { image: val.image, expiresAt: val.expiresAt || undefined };
      }
    }
    if (!Object.keys(payload).length) {
      showAlert("Select Files", "Choose at least one document photo to upload.", "warning");
      return;
    }
    setLoading(true);
    try {
      await axios.post(`${API}/driver/documents`, { documents: payload });
      setDocUploads({});
      showAlert("Documents Submitted", "Your documents are now pending Back Office review.", "success");
      loadDriverData();
    } catch (err) {
      showAlert("Upload Failed", err.response?.data?.message || "Could not submit documents.", "failure");
    } finally {
      setLoading(false);
    }
  };

  const updateVehicleCareSettings = async (patch) => {
    setLoading(true);
    try {
      const res = await axios.patch(`${API}/driver/vehicle-care`, patch);
      const vc = res.data?.vehicleCare || res.data?.data?.vehicleCare;
      if (vc) {
        setVehicleCare(vc);
        setOdoForm({
          currentOdometerKm: String(Math.round(vc.currentOdometerKm || 0)),
          lastServiceOdometerKm: String(Math.round(vc.lastServiceOdometerKm || 0)),
          serviceIntervalKm: String(vc.serviceIntervalKm || 5000),
        });
      }
      showAlert("Vehicle Care Updated", "Mileage and engine service advisor updated.", "success");
    } catch (err) {
      showAlert("Update Failed", err.response?.data?.error?.message || err.response?.data?.message || "Could not save vehicle settings.", "failure");
    } finally {
      setLoading(false);
    }
  };

  const submitVehicleService = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await axios.post(`${API}/driver/vehicle-care/service`, {
        serviceType: serviceForm.serviceType || vehicleCare?.primaryServiceTitle,
        odometerKm: serviceForm.odometerKm ? Number(serviceForm.odometerKm) : vehicleCare?.currentOdometerKm,
        costNgn: serviceForm.costNgn ? Number(serviceForm.costNgn) : 0,
        notes: serviceForm.notes,
      });
      const vc = res.data?.vehicleCare || res.data?.data?.vehicleCare;
      if (vc) setVehicleCare(vc);
      setServiceForm({ serviceType: "", odometerKm: "", costNgn: "", notes: "" });
      showAlert("Service Logged", "Next service countdown has been reset!", "success");
    } catch (err) {
      showAlert("Log Failed", err.response?.data?.error?.message || err.response?.data?.message || "Could not log service.", "failure");
    } finally {
      setLoading(false);
    }
  };

  const submitIncident = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await axios.post(`${API}/support/tickets`, {
        ...incidentForm,
        relatedRideId: activeRide?._id || undefined,
      });
      setIncidentForm({ category: "safety", subject: "", message: "" });
      showAlert("Report Submitted", "TagRide Support & Safety team has logged your ticket.", "success");
    } catch (err) {
      showAlert("Failed", err.response?.data?.message || "Could not submit report.", "failure");
    } finally {
      setLoading(false);
    }
  };

  const earnings = dailyPass?.earnings || {
    todayGross: 0,
    todayPassPaid: 0,
    todayNetProfit: 0,
    todayTrips: 0,
    avgPerTrip: 0,
    weeklyGross: 0,
    weeklyPassPaid: 0,
    weeklyNetProfit: 0,
    monthlyGross: 0,
    monthlyPassPaid: 0,
    monthlyNetProfit: 0,
    totalCompleted: 0,
    totalCancelled: 0,
  };

  const tier = useMemo(
    () => driverTier(stats?.tripsCompleted || earnings.totalCompleted || 0, stats?.rating || driver?.rating || 5),
    [stats, earnings.totalCompleted, driver?.rating]
  );

  const surfaceBg = darkMode ? "bg-slate-950 text-slate-100" : "bg-slate-50 text-slate-900";
  const cardBg = darkMode
    ? "bg-slate-900 border border-slate-800 text-slate-100"
    : "bg-white border border-slate-200 text-slate-900";
  const mutedText = darkMode ? "text-slate-400" : "text-slate-500";

  return (
    <div className={`min-h-dvh w-full flex flex-col ${surfaceBg}`}>
      <Alert
        heading={alert.heading}
        text={alert.text}
        isVisible={alert.isVisible}
        onClose={hideAlert}
        type={alert.type}
      />

      {/* Top Driver Control Header */}
      <header className="sticky top-0 z-30 flex flex-wrap items-center justify-between gap-3 bg-[#800000] px-4 py-3 text-white shadow-md">
        <div className="flex items-center gap-3">
          <div className="relative flex h-10 w-10 items-center justify-center rounded-full bg-white/15 font-bold text-white">
            {driver?.fullname?.firstname?.[0] || "D"}
            {driver?.fullname?.lastname?.[0] || ""}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base font-bold leading-tight">
                {driver?.fullname?.firstname} {driver?.fullname?.lastname}
              </h1>
              <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${tier.color}`}>
                {tier.name}
              </span>
              <span className="inline-flex items-center gap-0.5 text-xs font-semibold text-amber-300">
                <Star size={12} fill="currentColor" /> {Number(driver?.rating || 5).toFixed(1)}
              </span>
            </div>
            <p className="text-xs text-white/80">
              {driver?.vehicle?.color} {driver?.vehicle?.type?.toUpperCase()} · {driver?.vehicle?.number} ·{" "}
              <span className={connected ? "text-emerald-300 font-semibold" : "text-amber-300"}>
                {connected ? "Live Connected" : "Connecting..."}
              </span>
            </p>
          </div>
        </div>

        {/* Status, Pass Pill, Quick Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setTab("pass")}
            className={`rounded-full px-3 py-1.5 text-xs font-bold transition ${
              isPassActive
                ? "bg-emerald-500/20 text-emerald-200 ring-1 ring-emerald-400/50"
                : "bg-amber-400 text-slate-950 hover:bg-amber-300"
            }`}
          >
            {isPassActive
              ? `24h Pass Active · ${
                  dailyPass?.activePass?.remainingMinutes > 0
                    ? `${Math.floor(dailyPass.activePass.remainingMinutes / 60)}h ${dailyPass.activePass.remainingMinutes % 60}m left`
                    : dailyPass?.activePass?.expiresLabel || "Runs 24h"
                }`
              : `Activate 24h Daily Pass · ${formatCurrency(passPrice)}`}
          </button>

          <button
            type="button"
            disabled={loading}
            onClick={() => toggleOnline(!isOnline)}
            className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-bold shadow transition ${
              isOnline
                ? "bg-emerald-500 text-white hover:bg-emerald-600"
                : "bg-white text-[#800000] hover:bg-slate-100"
            }`}
          >
            <Power size={14} />
            {isOnline ? "ONLINE (Tap to Pause)" : "GO ONLINE"}
          </button>

          <button
            type="button"
            onClick={() => setShowHeatMap((v) => !v)}
            title="Toggle Demand Heat Map"
            className={`rounded-lg p-2 text-xs transition ${showHeatMap ? "bg-orange-500 text-white" : "bg-white/15 text-white hover:bg-white/25"}`}
          >
            <Flame size={16} />
          </button>

          <button
            type="button"
            onClick={() => setDarkMode((v) => !v)}
            title="Toggle Night Driving Mode"
            className="rounded-lg bg-white/15 p-2 text-white hover:bg-white/25"
          >
            {darkMode ? <Sun size={16} /> : <Moon size={16} />}
          </button>

          <button
            type="button"
            onClick={triggerSos}
            className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-bold text-white shadow hover:bg-red-700"
          >
            <ShieldAlert size={14} /> SOS
          </button>

          <div className="relative ml-8">
            <Sidebar />
          </div>
        </div>
      </header>

      {/* Selling Proposition Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-900 px-4 py-2 text-xs text-white">
        <div className="flex items-center gap-2 font-semibold">
          <Sparkles size={14} className="text-amber-400" />
          <span>Pay {formatCurrency(passPrice)} for the day. Keep 100% of your fares — ₦0 commission per trip.</span>
        </div>
        <div className="flex items-center gap-4">
          <span>
            Today Gross: <strong className="text-emerald-300">{formatCurrency(earnings.todayGross)}</strong>
          </span>
          <span>
            Net Profit:{" "}
            <strong className={earnings.todayNetProfit >= 0 ? "text-emerald-300" : "text-amber-300"}>
              {formatCurrency(earnings.todayNetProfit)}
            </strong>
          </span>
          <span>
            Wallet: <strong>{formatCurrency(dailyPass?.walletBalance || 0)}</strong>
          </span>
        </div>
      </div>

      {/* Navigation Tabs */}
      <nav className={`flex gap-1 overflow-x-auto border-b px-4 py-2 ${darkMode ? "border-slate-800 bg-slate-900" : "border-slate-200 bg-white"}`}>
        {[
          { key: "drive", label: "Drive & Live Map", icon: Navigation },
          { key: "pass", label: "Daily Pass & Wallet", icon: Wallet },
          { key: "earnings", label: "Net Profit & Performance", icon: TrendingUp },
          { key: "vehicle", label: "Mileage & Car Care", icon: Wrench },
          { key: "docs", label: "Documents & Safety", icon: FileCheck2 },
        ].map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              tab === key
                ? "bg-[#800000] text-white shadow-sm"
                : darkMode
                  ? "text-slate-300 hover:bg-slate-800"
                  : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <Icon size={15} />
            {label}
          </button>
        ))}
      </nav>

      {/* Main Content */}
      <main className="flex-1 w-full">
        {tab === "drive" && (
          <div className="grid h-[calc(100dvh-154px)] min-h-[560px] grid-cols-1 lg:grid-cols-12">
            {/* Left Control Column */}
            <aside className={`order-2 lg:order-1 lg:col-span-5 xl:col-span-4 overflow-y-auto p-4 space-y-4 ${darkMode ? "bg-slate-950" : "bg-slate-50"}`}>
              {/* Daily Pass Gate Notice when not purchased */}
              {!isPassActive && (
                <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-slate-900 shadow-sm">
                  <div className="flex items-start gap-3">
                    <AlertTriangle className="mt-0.5 shrink-0 text-amber-600" size={20} />
                    <div className="flex-1 space-y-2">
                      <p className="text-sm font-bold">Activate your Daily Pass to go online</p>
                      <p className="text-xs text-slate-700">
                        Pay {formatCurrency(passPrice)} for a <strong>24-hour pass</strong> (stops automatically after 24 hours) and keep <strong>100% of every trip fare</strong>.
                      </p>
                      <div className="flex flex-wrap gap-2 pt-1">
                        {dailyPass?.freeTrialEligible && (
                          <button
                            type="button"
                            disabled={loading}
                            onClick={() => activatePass({ useFreeTrial: true })}
                            className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                          >
                            Claim 1st Day Free Trial (₦0)
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={loading}
                          onClick={() => activatePass({ paymentMethod: "wallet" })}
                          className="rounded-lg bg-[#800000] px-3 py-2 text-xs font-bold text-white hover:bg-[#5c0009]"
                        >
                          Buy Pass from Wallet ({formatCurrency(passPrice)})
                        </button>
                        <button
                          type="button"
                          disabled={loading}
                          onClick={() => startPaystackCheckout({ purpose: "daily_pass", amountNgn: passPrice })}
                          className="rounded-lg bg-sky-500 px-3 py-2 text-xs font-extrabold text-slate-950 hover:bg-sky-400"
                        >
                          Pay via Paystack (Transfer/Card/USSD)
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Active Trip Card */}
              {activeRide ? (
                <section className={`rounded-2xl p-4 shadow-md space-y-3 ${cardBg}`}>
                  <div className="flex items-center justify-between">
                    <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800 uppercase">
                      {rideStage === "ongoing"
                        ? "Trip Ongoing"
                        : rideStage === "arrived"
                          ? "Arrived at Pickup"
                          : "Heading to Pickup"}
                    </span>
                    <div className="text-right">
                      <p className="text-[11px] font-bold text-emerald-600">YOU KEEP 100%</p>
                      <p className="text-xl font-extrabold text-[#800000]">
                        {formatCurrency(activeRide.fare)}
                      </p>
                    </div>
                  </div>

                  {/* Rider Info */}
                  <div className={`flex items-center justify-between rounded-xl p-3 ${darkMode ? "bg-slate-800" : "bg-slate-100"}`}>
                    <div>
                      <p className="font-bold text-sm">
                        {activeRide.user?.fullname?.firstname || "Passenger"}{" "}
                        {activeRide.user?.fullname?.lastname || ""}
                      </p>
                      <p className={`text-xs ${mutedText}`}>
                        ★ {Number(activeRide.user?.rating || 5).toFixed(1)} · {activeRide.user?.phone || "Verified Rider"} · Cash Trip
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <Link
                        to={`/driver/chat/${activeRide._id}`}
                        className="flex h-9 w-9 items-center justify-center rounded-full bg-[#800000] text-white"
                        title="Chat with rider"
                      >
                        <MessageSquare size={16} />
                      </Link>
                      {activeRide.user?.phone && (
                        <a
                          href={`tel:${activeRide.user.phone}`}
                          className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-600 text-white"
                          title="Call rider"
                        >
                          <Phone size={16} />
                        </a>
                      )}
                    </div>
                  </div>

                  {/* Pickup & Dropoff */}
                  <div className="space-y-2 text-xs">
                    <div className="flex items-start gap-2">
                      <MapPin size={15} className="mt-0.5 shrink-0 text-emerald-600" />
                      <div>
                        <p className={`text-[10px] uppercase font-semibold ${mutedText}`}>Pickup</p>
                        <p className="font-semibold">{activeRide.pickup}</p>
                      </div>
                    </div>
                    <div className="flex items-start gap-2">
                      <MapPin size={15} className="mt-0.5 shrink-0 text-[#800000]" />
                      <div>
                        <p className={`text-[10px] uppercase font-semibold ${mutedText}`}>Drop-off</p>
                        <p className="font-semibold">{activeRide.destination}</p>
                      </div>
                    </div>
                  </div>

                  {/* Google Maps Navigation + Share Live Trip */}
                  <div className="grid grid-cols-2 gap-2">
                    <a
                      href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
                        rideStage === "ongoing" ? activeRide.destination : activeRide.pickup
                      )}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-3 py-2.5 text-xs font-bold text-white hover:bg-blue-700"
                    >
                      <Navigation size={14} /> Google Maps
                    </a>
                    <button
                      type="button"
                      onClick={shareLiveTrip}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-800 px-3 py-2.5 text-xs font-bold text-white hover:bg-slate-700"
                    >
                      <Share2 size={14} /> Share Trip
                    </button>
                  </div>

                  {/* Stage Controls */}
                  {rideStage !== "ongoing" ? (
                    <div className="space-y-2.5 pt-1">
                      {rideStage === "accepted" && (
                        <button
                          type="button"
                          disabled={loading}
                          onClick={markArrived}
                          className="w-full rounded-xl bg-amber-500 py-3 text-sm font-bold text-slate-950 hover:bg-amber-400"
                        >
                          I Have Arrived at Pickup
                        </button>
                      )}
                      <div className="space-y-1.5">
                        <label className="block text-xs font-semibold">
                          Enter Rider 6-Digit OTP to Start Trip
                        </label>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            inputMode="numeric"
                            maxLength={6}
                            value={otp}
                            onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
                            placeholder="6-digit PIN"
                            className={`flex-1 rounded-xl border px-3 py-2.5 text-sm font-mono tracking-widest ${
                              darkMode ? "border-slate-700 bg-slate-800 text-white" : "border-slate-300 bg-slate-50"
                            }`}
                          />
                          <button
                            type="button"
                            disabled={loading || otp.length !== 6}
                            onClick={verifyOtpAndStart}
                            className="rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                          >
                            Start Trip
                          </button>
                        </div>
                        {otpError && <p className="text-xs text-red-500">{otpError}</p>}
                      </div>
                      <button
                        type="button"
                        onClick={() => setCancelModalOpen(true)}
                        className="w-full rounded-xl border border-red-300 py-2 text-xs font-semibold text-red-600 hover:bg-red-50"
                      >
                        Cancel Trip with Reason
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={loading}
                      onClick={completeTrip}
                      className="w-full rounded-xl bg-[#800000] py-3.5 text-sm font-bold text-white shadow hover:bg-[#5c0009]"
                    >
                      End Trip · Collect {formatCurrency(activeRide.fare)} (Keep 100%)
                    </button>
                  )}
                </section>
              ) : (
                <>
                  {/* Service Selector + Working Area + Break Mode + Destination Mode */}
                  <section className={`rounded-2xl p-4 shadow-sm space-y-3 ${cardBg}`}>
                    <div className="flex items-center justify-between">
                      <h2 className="text-sm font-bold">Driver Work Controls</h2>
                      <span className={`text-[11px] ${mutedText}`}>
                        GPS: {gpsSource === "live_gps" ? "Live Device GPS" : "Working Area Pin"}
                      </span>
                    </div>

                    {/* One App, Three Incomes */}
                    <div className="grid grid-cols-3 gap-2">
                      {[
                        { key: "ride", label: "Ride", icon: Car },
                        { key: "bike", label: "Bike Delivery", icon: Bike },
                        { key: "haulage", label: "Haulage", icon: Truck },
                      ].map(({ key, label, icon: Icon }) => (
                        <button
                          key={key}
                          type="button"
                          onClick={() => {
                            setServiceMode(key);
                            axios.patch(`${API}/driver/preferences`, { serviceMode: key }).catch(() => {});
                          }}
                          className={`flex flex-col items-center gap-1 rounded-xl border py-2.5 text-xs font-semibold transition ${
                            serviceMode === key
                              ? "border-[#800000] bg-[#800000]/10 text-[#800000]"
                              : darkMode
                                ? "border-slate-700 text-slate-300"
                                : "border-slate-200 text-slate-600"
                          }`}
                        >
                          <Icon size={16} />
                          {label}
                        </button>
                      ))}
                    </div>

                    {/* Working Area */}
                    <div>
                      <label className={`mb-1 block text-xs font-semibold ${mutedText}`}>
                        Working Area / City
                      </label>
                      <select
                        value={workingArea}
                        onChange={(e) => handleWorkingAreaChange(e.target.value)}
                        className={`h-10 w-full rounded-xl border px-3 text-xs font-medium ${
                          darkMode ? "border-slate-700 bg-slate-800 text-white" : "border-slate-300 bg-white"
                        }`}
                      >
                        {WORKING_AREAS.map((area) => (
                          <option key={area.label} value={area.label}>
                            {area.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Destination Mode */}
                    <div>
                      <label className={`mb-1 flex items-center gap-1 text-xs font-semibold ${mutedText}`}>
                        <Compass size={13} /> Destination Mode (Going Home)
                      </label>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={destinationMode}
                          onChange={(e) => setDestinationMode(e.target.value)}
                          placeholder="e.g. Heading towards Lekki / Ikeja..."
                          className={`h-9 flex-1 rounded-xl border px-3 text-xs ${
                            darkMode ? "border-slate-700 bg-slate-800 text-white" : "border-slate-300 bg-white"
                          }`}
                        />
                        <button
                          type="button"
                          onClick={() => {
                            axios.patch(`${API}/driver/preferences`, { destinationMode }).catch(() => {});
                            showAlert("Destination Mode Saved", destinationMode ? `Prioritizing trips toward ${destinationMode}.` : "Destination filter cleared.", "success");
                          }}
                          className="rounded-xl bg-slate-900 px-3 text-xs font-semibold text-white"
                        >
                          Set
                        </button>
                      </div>
                    </div>

                    {/* Break Mode */}
                    <div className="flex items-center justify-between pt-1">
                      <span className={`inline-flex items-center gap-1 text-xs font-semibold ${mutedText}`}>
                        <Coffee size={13} /> Break Mode:
                      </span>
                      <div className="flex gap-1.5">
                        {[15, 30, 60].map((m) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => startBreak(m)}
                            className={`rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                              darkMode
                                ? "border-slate-700 hover:bg-slate-800"
                                : "border-slate-300 hover:bg-slate-100"
                            }`}
                          >
                            {m}m
                          </button>
                        ))}
                      </div>
                    </div>
                  </section>

                  {/* Live Assigned Trip Requests Queue (Blind: No Price or Destination Before Acceptance) */}
                  <section className={`rounded-2xl p-4 shadow-sm space-y-3 ${cardBg}`}>
                    <div className="flex items-center justify-between">
                      <div>
                        <h2 className="text-sm font-bold">
                          Assigned Trip Requests ({pendingRides.length})
                        </h2>
                        <p className={`text-[11px] ${mutedText}`}>
                          Server assigns the closest driver automatically. Rejecting reassigns immediately.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={loadPendingRides}
                        className="rounded-lg p-2 hover:bg-slate-200/40"
                        title="Refresh assigned rides"
                      >
                        <RefreshCw size={15} />
                      </button>
                    </div>

                    {!isOnline ? (
                      <div className={`rounded-xl p-4 text-center text-xs ${darkMode ? "bg-slate-800 text-slate-300" : "bg-slate-100 text-slate-600"}`}>
                        Go <strong>ONLINE</strong> above to receive live trip requests.
                      </div>
                    ) : pendingRides.length === 0 ? (
                      <div className={`rounded-xl p-4 text-center text-xs ${darkMode ? "bg-slate-800 text-slate-300" : "bg-slate-100 text-slate-600"}`}>
                        Listening for closest {driver?.vehicle?.type || "car"} requests in {workingArea}...
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {pendingRides.map((r) => (
                          <div
                            key={r._id}
                            className={`rounded-xl border p-3 space-y-2 ${
                              darkMode ? "border-slate-700 bg-slate-800/60" : "border-slate-200 bg-slate-50"
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                                {Number.isFinite(Number(r.pickupDistanceKm))
                                  ? `${Number(r.pickupDistanceKm).toFixed(1)} km to pickup`
                                  : "Closest Driver Match"}
                              </span>
                              <span className={`text-xs ${mutedText}`}>
                                ★ {Number(r.user?.rating || 5).toFixed(1)} · {r.paymentMethod === "pay_later" ? "Pay Later" : "Cash"}
                              </span>
                            </div>
                            {r.longPickupFeeApproved && (
                              <div className="rounded-lg bg-emerald-700 px-2.5 py-1 text-[11px] font-bold text-white">
                                +{formatCurrency(r.longPickupFeeNgn || 1000)} Long-Pickup Fee Approved by Rider
                              </div>
                            )}
                            <p className="text-xs">
                              <strong className="text-emerald-600">Pickup:</strong> {r.pickup}
                            </p>
                            <div className="flex gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() => declineOffer(r)}
                                className="flex-1 rounded-lg border border-slate-300 py-2 text-xs font-semibold"
                              >
                                Reject (Reassign)
                              </button>
                              <button
                                type="button"
                                disabled={loading}
                                onClick={() => acceptRide(r)}
                                className="flex-1 rounded-lg bg-emerald-600 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                              >
                                Accept Trip
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                </>
              )}
            </aside>

            {/* Right Interactive Live Map */}
            <section className="order-1 lg:order-2 lg:col-span-7 xl:col-span-8 relative h-[400px] sm:h-[460px] lg:h-[calc(100dvh-64px)]">
              <OsmMap
                markers={mapMarkers}
                route={mapRoute}
                heatZones={HEAT_ZONES}
                showHeatMap={showHeatMap}
                darkMode={darkMode}
                center={driverCoords}
                onRecenter={() => broadcastLocation()}
                className="w-full h-full"
              />
            </section>
          </div>
        )}

        {/* TAB 2: DAILY PASS & WALLET */}
        {tab === "pass" && (
          <div className="mx-auto max-w-5xl p-4 sm:p-6 space-y-6">
            <div className="rounded-2xl bg-gradient-to-r from-[#800000] to-[#4a0000] p-6 text-white shadow-lg">
              <p className="text-xs font-bold uppercase tracking-wider text-amber-300">
                Fixed Daily Commission Model
              </p>
              <h2 className="mt-1 text-2xl font-extrabold">
                Pay {formatCurrency(passPrice)} for the day. Keep 100% of your fares.
              </h2>
              <p className="mt-1 text-sm text-white/85">
                No 15%–25% cut per trip. Whether you make ₦30,000 or ₦120,000 today, TagRide never removes another kobo after your Daily Pass.
              </p>
            </div>

            <div className="grid gap-5 md:grid-cols-2">
              {/* Pass Status Card */}
              <div className={`rounded-2xl p-5 shadow-sm space-y-4 ${cardBg}`}>
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-base">Today&apos;s Daily Pass</h3>
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-bold uppercase ${
                      isPassActive
                        ? "bg-emerald-100 text-emerald-800"
                        : dailyPass?.status === "expired"
                          ? "bg-amber-100 text-amber-800"
                          : "bg-slate-200 text-slate-700"
                    }`}
                  >
                    {isPassActive ? "Active" : dailyPass?.status === "expired" ? "Expired" : "Not Purchased"}
                  </span>
                </div>

                {isPassActive ? (
                  <div className="rounded-xl bg-emerald-50 p-4 text-emerald-950 space-y-1">
                    <div className="flex items-center gap-2 font-bold text-sm">
                      <CheckCircle2 size={18} className="text-emerald-600" />
                      {dailyPass.activePass?.isFreeTrial
                        ? "First Day Free Trial Active"
                        : "Daily Pass Paid & Active"}
                    </div>
                    <p className="text-xs">
                      <Clock size={12} className="inline mr-1" />
                      {dailyPass.activePass?.expiresLabel} (
                      {Math.floor((dailyPass.activePass?.remainingMinutes || 0) / 60)}h{" "}
                      {(dailyPass.activePass?.remainingMinutes || 0) % 60}m left · stops automatically after 24h)
                    </p>
                    <p className="text-xs font-mono">Ref: {dailyPass.activePass?.reference}</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <p className={`text-xs ${mutedText}`}>
                      Activate your 24-hour pass to go online and receive rides. Runs for 24 hours from activation, then stops automatically.
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {dailyPass?.freeTrialEligible && (
                        <button
                          type="button"
                          disabled={loading}
                          onClick={() => activatePass({ useFreeTrial: true })}
                          className="rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-700"
                        >
                          Activate 1st Day Free Trial (₦0)
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={loading}
                        onClick={() => activatePass({ paymentMethod: "wallet" })}
                        className="rounded-xl bg-[#800000] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#5c0009]"
                      >
                        Buy Pass from Wallet ({formatCurrency(passPrice)})
                      </button>
                      <button
                        type="button"
                        disabled={loading}
                        onClick={() => startPaystackCheckout({ purpose: "daily_pass", amountNgn: passPrice })}
                        className="rounded-xl bg-sky-500 px-4 py-2.5 text-xs font-extrabold text-slate-950 hover:bg-sky-400"
                      >
                        Pay {formatCurrency(passPrice)} via Paystack (Transfer · Card · USSD)
                      </button>
                    </div>
                  </div>
                )}

                {pendingPaystackRef && (
                  <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-950">
                    <span>Pending Paystack Ref: <strong className="font-mono">{pendingPaystackRef}</strong></span>
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => verifyPaystackPayment()}
                      className="rounded-lg bg-emerald-600 px-3 py-1.5 font-bold text-white hover:bg-emerald-700"
                    >
                      Verify Payment Now
                    </button>
                  </div>
                )}

                <div className="flex items-center justify-between border-t border-slate-200/60 pt-3">
                  <div>
                    <p className="text-xs font-semibold">Auto-Buy Daily Pass from Wallet</p>
                    <p className={`text-[11px] ${mutedText}`}>
                      Automatically renew when going online if balance ≥ {formatCurrency(passPrice)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={toggleAutoBuy}
                    className={`h-7 w-12 rounded-full p-1 transition ${
                      dailyPass?.autoBuyDailyPass ? "bg-emerald-500" : "bg-slate-300"
                    }`}
                  >
                    <span
                      className={`block h-5 w-5 rounded-full bg-white shadow transition ${
                        dailyPass?.autoBuyDailyPass ? "translate-x-5" : "translate-x-0"
                      }`}
                    />
                  </button>
                </div>
              </div>

              {/* Wallet & Low Balance Alert */}
              <div className={`rounded-2xl p-5 shadow-sm space-y-4 ${cardBg}`}>
                <div className="flex items-center justify-between">
                  <h3 className="flex items-center gap-2 font-bold text-base">
                    <Wallet size={18} className="text-[#800000]" /> Driver Wallet
                  </h3>
                  <span className="text-2xl font-extrabold">
                    {formatCurrency(dailyPass?.walletBalance || 0)}
                  </span>
                </div>

                {dailyPass?.lowBalanceAlert && (
                  <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
                    <strong>Low Balance Alert:</strong> Your wallet is below {formatCurrency(passPrice)}. Top up via Paystack (Bank Transfer, Card, or USSD) to work without interruption.
                  </div>
                )}

                <div className="space-y-2.5">
                  <p className="text-xs font-bold">Top Up Wallet via Paystack (Transfer · Card · USSD)</p>
                  <div className="flex flex-wrap gap-1.5">
                    {[6000, 12000, 18000, 30000].map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => setTopUpAmount(amt)}
                        className={`rounded-lg px-2.5 py-1.5 text-xs font-bold transition ${
                          topUpAmount === amt
                            ? "bg-emerald-600 text-white"
                            : darkMode
                              ? "bg-slate-800 text-slate-200"
                              : "bg-slate-200 text-slate-800"
                        }`}
                      >
                        {formatCurrency(amt)}
                      </button>
                    ))}
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="number"
                      min="100"
                      value={topUpAmount}
                      onChange={(e) => setTopUpAmount(Math.max(100, Number(e.target.value) || 0))}
                      className={`h-10 w-36 rounded-xl border px-3 text-sm font-bold ${darkMode ? "border-slate-700 bg-slate-800" : "border-slate-300"}`}
                    />
                    <button
                      type="button"
                      disabled={loading || topUpAmount < 100}
                      onClick={() => startPaystackCheckout({ purpose: "wallet_topup", amountNgn: topUpAmount })}
                      className="flex-1 rounded-xl bg-emerald-600 py-2 text-xs font-extrabold text-white hover:bg-emerald-700"
                    >
                      Top Up {formatCurrency(topUpAmount)} via Paystack
                    </button>
                  </div>
                </div>

                <div className={`rounded-xl p-3 text-xs space-y-1 ${darkMode ? "bg-slate-800" : "bg-slate-100"}`}>
                  <p className="font-bold">Daily Pass Pricing by Service</p>
                  <p>Car Ride: <strong>{formatCurrency(dailyPass?.pricesByService?.ride ?? 6000)}/day</strong></p>
                  <p>Bike Delivery: <strong>{formatCurrency(dailyPass?.pricesByService?.bike ?? 6000)}/day</strong></p>
                  <p>Haulage: <strong>{formatCurrency(dailyPass?.pricesByService?.haulage ?? 6000)}/day</strong></p>
                </div>
              </div>
            </div>

            {/* Payout Bank Details + Pass History */}
            <div className="grid gap-5 md:grid-cols-2">
              <form onSubmit={saveBank} className={`rounded-2xl p-5 shadow-sm space-y-3 ${cardBg}`}>
                <h3 className="flex items-center gap-2 font-bold text-base">
                  <Landmark size={18} className="text-[#800000]" /> Bank Account for Daily Payouts
                </h3>
                <input
                  className={`h-10 w-full rounded-xl border px-3 text-sm ${darkMode ? "border-slate-700 bg-slate-800" : "border-slate-300"}`}
                  placeholder="Bank Name (e.g. GTBank, Zenith, OPay)"
                  required
                  value={bankForm.bankName}
                  onChange={(e) => setBankForm({ ...bankForm, bankName: e.target.value })}
                />
                <input
                  className={`h-10 w-full rounded-xl border px-3 text-sm ${darkMode ? "border-slate-700 bg-slate-800" : "border-slate-300"}`}
                  placeholder="10-Digit Account Number"
                  required
                  value={bankForm.accountNumber}
                  onChange={(e) => setBankForm({ ...bankForm, accountNumber: e.target.value })}
                />
                <input
                  className={`h-10 w-full rounded-xl border px-3 text-sm ${darkMode ? "border-slate-700 bg-slate-800" : "border-slate-300"}`}
                  placeholder="Account Holder Name"
                  required
                  value={bankForm.accountName}
                  onChange={(e) => setBankForm({ ...bankForm, accountName: e.target.value })}
                />
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full rounded-xl bg-slate-900 py-2.5 text-sm font-bold text-white hover:bg-slate-800"
                >
                  Save Payout Bank Account
                </button>
              </form>

              <div className={`rounded-2xl p-5 shadow-sm space-y-3 ${cardBg}`}>
                <h3 className="font-bold text-base">Daily Pass Payment History</h3>
                {(dailyPass?.history || []).length === 0 ? (
                  <p className={`text-xs ${mutedText}`}>No Daily Pass payments yet.</p>
                ) : (
                  <div className="space-y-2 max-h-64 overflow-y-auto">
                    {dailyPass.history.map((item) => (
                      <div
                        key={item.id}
                        className={`flex items-center justify-between rounded-xl p-3 text-xs ${darkMode ? "bg-slate-800" : "bg-slate-50"}`}
                      >
                        <div>
                          <p className="font-bold">
                            {item.isFreeTrial ? "First Day Free Trial" : `Daily Pass (${item.serviceType})`}
                          </p>
                          <p className={mutedText}>
                            {String(item.passDate).slice(0, 10)} · {item.reference}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="font-bold">{formatCurrency(item.amountNgn)}</p>
                          <span className="text-[10px] uppercase font-semibold text-emerald-600">
                            {item.status}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: NET PROFIT & PERFORMANCE */}
        {tab === "earnings" && (
          <div className="mx-auto max-w-5xl p-4 sm:p-6 space-y-6">
            {/* Today's Net Profit Breakdown */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className={`rounded-2xl p-5 shadow-sm ${cardBg}`}>
                <p className={`text-xs font-semibold ${mutedText}`}>Today&apos;s Gross Fares</p>
                <p className="mt-1 text-2xl font-extrabold">{formatCurrency(earnings.todayGross)}</p>
                <p className={`mt-1 text-xs ${mutedText}`}>
                  {earnings.todayTrips} trip{earnings.todayTrips === 1 ? "" : "s"} · Avg {formatCurrency(earnings.avgPerTrip)}/trip
                </p>
              </div>
              <div className={`rounded-2xl p-5 shadow-sm ${cardBg}`}>
                <p className={`text-xs font-semibold ${mutedText}`}>Less: Daily Pass Paid</p>
                <p className="mt-1 text-2xl font-extrabold text-amber-600">
                  − {formatCurrency(earnings.todayPassPaid)}
                </p>
                <p className={`mt-1 text-xs ${mutedText}`}>₦0 per-trip commission</p>
              </div>
              <div className="rounded-2xl bg-emerald-600 p-5 text-white shadow-sm">
                <p className="text-xs font-semibold text-emerald-100">Today&apos;s Net Profit</p>
                <p className="mt-1 text-2xl font-extrabold">{formatCurrency(earnings.todayNetProfit)}</p>
                <p className="mt-1 text-xs text-emerald-100">100% of every extra trip is pure profit</p>
              </div>
              <div className={`rounded-2xl p-5 shadow-sm ${cardBg}`}>
                <p className={`text-xs font-semibold ${mutedText}`}>Driver Level & Rating</p>
                <p className="mt-1 text-2xl font-extrabold flex items-center gap-2">
                  <Award className="text-amber-500" size={22} /> {tier.name}
                </p>
                <p className={`mt-1 text-xs ${mutedText}`}>
                  ★ {Number(stats?.rating || driver?.rating || 5).toFixed(2)} ({stats?.ratingCount || 0} reviews)
                </p>
              </div>
            </div>

            {/* Weekly & Monthly Summary */}
            <div className="grid gap-4 md:grid-cols-2">
              <div className={`rounded-2xl p-5 shadow-sm space-y-2 ${cardBg}`}>
                <h3 className="font-bold text-sm">Weekly Summary (Last 7 Days)</h3>
                <div className="flex justify-between text-xs">
                  <span className={mutedText}>Total Gross Fares ({earnings.weeklyTrips} trips)</span>
                  <span className="font-bold">{formatCurrency(earnings.weeklyGross)}</span>
                </div>
                <div className="flex justify-between text-xs">
                  <span className={mutedText}>Total Daily Passes Paid</span>
                  <span className="font-bold text-amber-600">− {formatCurrency(earnings.weeklyPassPaid)}</span>
                </div>
                <div className="flex justify-between border-t border-slate-200/60 pt-2 text-sm font-extrabold">
                  <span>Weekly Net Profit</span>
                  <span className="text-emerald-600">{formatCurrency(earnings.weeklyNetProfit)}</span>
                </div>
              </div>

              <div className={`rounded-2xl p-5 shadow-sm space-y-2 ${cardBg}`}>
                <h3 className="font-bold text-sm">Monthly Summary (Last 30 Days)</h3>
                <div className="flex justify-between text-xs">
                  <span className={mutedText}>Total Gross Fares ({earnings.monthlyTrips} trips)</span>
                  <span className="font-bold">{formatCurrency(earnings.monthlyGross)}</span>
                </div>
                <div className="flex justify-between text-xs">
                  <span className={mutedText}>Total Daily Passes Paid</span>
                  <span className="font-bold text-amber-600">− {formatCurrency(earnings.monthlyPassPaid)}</span>
                </div>
                <div className="flex justify-between border-t border-slate-200/60 pt-2 text-sm font-extrabold">
                  <span>Monthly Net Profit</span>
                  <span className="text-emerald-600">{formatCurrency(earnings.monthlyNetProfit)}</span>
                </div>
              </div>
            </div>

            {/* Performance Metrics & Trip Breakdown */}
            <div className={`rounded-2xl p-5 shadow-sm space-y-4 ${cardBg}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-bold text-base">Performance & Completed Trips</h3>
                <div className="flex gap-4 text-xs">
                  <span>Completed: <strong>{earnings.totalCompleted}</strong></span>
                  <span>Cancelled: <strong>{earnings.totalCancelled}</strong></span>
                  <span>
                    Acceptance:{" "}
                    <strong>
                      {stats?.acceptanceRate != null ? `${Math.round(stats.acceptanceRate * 100)}%` : "100%"}
                    </strong>
                  </span>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className={mutedText}>
                    <tr className="border-b border-slate-200/60">
                      <th className="py-2 pr-3">Route</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2 pr-3">Fare Collected</th>
                      <th className="py-2 pr-3">TagRide Cut</th>
                      <th className="py-2">Your Earning</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/40">
                    {(driver?.rides || []).slice(0, 15).map((r) => (
                      <tr key={r._id}>
                        <td className="py-2.5 pr-3">
                          <p className="font-semibold truncate max-w-xs">{r.pickup}</p>
                          <p className={`truncate max-w-xs ${mutedText}`}>→ {r.destination}</p>
                        </td>
                        <td className="py-2.5 pr-3 capitalize">{r.status}</td>
                        <td className="py-2.5 pr-3 font-semibold">{formatCurrency(r.fare || 0)}</td>
                        <td className="py-2.5 pr-3 text-emerald-600 font-bold">₦0 (0%)</td>
                        <td className="py-2.5 font-extrabold text-emerald-600">{formatCurrency(r.fare || 0)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3.5: VEHICLE MILEAGE, ENGINE SERVICE ADVISOR & EV CARE TIPS */}
        {tab === "vehicle" && vehicleCare && (
          <div className="mx-auto max-w-5xl p-4 sm:p-6 space-y-6">
            {/* Hero Status Banner */}
            <div
              className={`rounded-2xl p-6 text-white shadow-lg ${
                vehicleCare.serviceStatus === "overdue"
                  ? "bg-gradient-to-r from-red-800 to-red-950"
                  : vehicleCare.serviceStatus === "due_soon"
                    ? "bg-gradient-to-r from-amber-700 to-amber-900"
                    : "bg-gradient-to-r from-emerald-700 to-emerald-950"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1 text-xs font-extrabold uppercase">
                  {vehicleCare.isElectric ? <Zap size={13} /> : <Wrench size={13} />}
                  {vehicleCare.engineLabel}
                </span>
                <span className="text-xs font-extrabold uppercase tracking-wider">
                  {vehicleCare.serviceStatus === "overdue"
                    ? "SERVICE OVERDUE"
                    : vehicleCare.serviceStatus === "due_soon"
                      ? "SERVICE DUE SOON"
                      : "GOOD SHAPE"}
                </span>
              </div>
              <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
                <div>
                  <p className="text-3xl font-extrabold">
                    {Math.round(vehicleCare.currentOdometerKm || 0).toLocaleString()} km
                  </p>
                  <p className="text-xs text-white/85">
                    Current Odometer · Next service at {Math.round(vehicleCare.nextServiceAtKm || 0).toLocaleString()} km
                  </p>
                </div>
                <div className="text-right text-xs">
                  <p className="font-bold">
                    {vehicleCare.kmUntilNextService <= 0
                      ? `Overdue by ${Math.abs(Math.round(vehicleCare.kmUntilNextService)).toLocaleString()} km`
                      : `${Math.round(vehicleCare.kmUntilNextService).toLocaleString()} km remaining`}
                  </p>
                  <p className="text-white/80">
                    {Math.round(vehicleCare.kmSinceLastService || 0).toLocaleString()} / {vehicleCare.serviceIntervalKm.toLocaleString()} km driven
                  </p>
                </div>
              </div>
              <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-white/20">
                <div
                  className="h-full rounded-full bg-white transition-all"
                  style={{ width: `${Math.min(100, vehicleCare.serviceProgressPct || 0)}%` }}
                />
              </div>
              <p className="mt-3 rounded-xl bg-black/20 p-3 text-xs font-semibold">
                {vehicleCare.headlineAdvice}
              </p>
            </div>

            {/* Powertrain Switcher + Auto-Tracked Trip Mileage */}
            <div className="grid gap-5 md:grid-cols-2">
              <div className={`rounded-2xl p-5 shadow-sm space-y-3 ${cardBg}`}>
                <h3 className="font-bold text-base">Select Engine / Powertrain Type</h3>
                <p className={`text-xs ${mutedText}`}>{vehicleCare.powertrainSummary}</p>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { key: "petrol", label: "Petrol (5,000 km)" },
                    { key: "diesel", label: "Diesel (5,000 km)" },
                    { key: "hybrid", label: "Hybrid (7,500 km)" },
                    { key: "electric", label: "Electric EV (15,000 km)" },
                  ].map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      disabled={loading}
                      onClick={() => updateVehicleCareSettings({ engineType: opt.key })}
                      className={`rounded-xl border px-3 py-2.5 text-xs font-bold transition ${
                        vehicleCare.engineType === opt.key
                          ? opt.key === "electric"
                            ? "border-emerald-600 bg-emerald-600 text-white"
                            : "border-[#800000] bg-[#800000] text-white"
                          : darkMode
                            ? "border-slate-700 text-slate-200 hover:bg-slate-800"
                            : "border-slate-300 text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className={`rounded-2xl p-5 shadow-sm space-y-3 ${cardBg}`}>
                <h3 className="font-bold text-base">Auto-Tracked TagRide Trip Mileage</h3>
                <p className={`text-xs ${mutedText}`}>
                  Completed TagRide trips automatically add distance to your car odometer.
                </p>
                <div className="grid grid-cols-3 gap-2 text-center">
                  {[
                    { label: "Today", val: `${vehicleCare.tripMileage?.todayKm ?? 0} km` },
                    { label: "Last 7 Days", val: `${vehicleCare.tripMileage?.weeklyKm ?? 0} km` },
                    { label: "Last 30 Days", val: `${vehicleCare.tripMileage?.monthlyKm ?? 0} km` },
                  ].map((m) => (
                    <div
                      key={m.label}
                      className={`rounded-xl p-3 ${darkMode ? "bg-slate-800" : "bg-slate-100"}`}
                    >
                      <p className={`text-[11px] ${mutedText}`}>{m.label}</p>
                      <p className="text-base font-extrabold">{m.val}</p>
                    </div>
                  ))}
                </div>
                <p className="text-xs font-semibold text-[#800000]">
                  Total Tracked: {vehicleCare.tripMileage?.totalTrackedKm ?? 0} km across{" "}
                  {vehicleCare.tripMileage?.completedTripsCount ?? 0} completed trips
                </p>
              </div>
            </div>

            {/* Calibrate Odometer + Log Service Completed */}
            <div className="grid gap-5 md:grid-cols-2">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  updateVehicleCareSettings({
                    currentOdometerKm: Number(odoForm.currentOdometerKm),
                    lastServiceOdometerKm: Number(odoForm.lastServiceOdometerKm),
                    serviceIntervalKm: Number(odoForm.serviceIntervalKm),
                  });
                }}
                className={`rounded-2xl p-5 shadow-sm space-y-3 ${cardBg}`}
              >
                <h3 className="font-bold text-base">Calibrate Odometer & Service Interval</h3>
                <input
                  type="number"
                  min="0"
                  placeholder="Current Car Odometer (km)"
                  value={odoForm.currentOdometerKm}
                  onChange={(e) => setOdoForm({ ...odoForm, currentOdometerKm: e.target.value })}
                  className={`h-10 w-full rounded-xl border px-3 text-sm ${darkMode ? "border-slate-700 bg-slate-800" : "border-slate-300"}`}
                />
                <input
                  type="number"
                  min="0"
                  placeholder="Odometer at Last Service (km)"
                  value={odoForm.lastServiceOdometerKm}
                  onChange={(e) => setOdoForm({ ...odoForm, lastServiceOdometerKm: e.target.value })}
                  className={`h-10 w-full rounded-xl border px-3 text-sm ${darkMode ? "border-slate-700 bg-slate-800" : "border-slate-300"}`}
                />
                <input
                  type="number"
                  min="1000"
                  max="50000"
                  placeholder="Service Interval (km)"
                  value={odoForm.serviceIntervalKm}
                  onChange={(e) => setOdoForm({ ...odoForm, serviceIntervalKm: e.target.value })}
                  className={`h-10 w-full rounded-xl border px-3 text-sm ${darkMode ? "border-slate-700 bg-slate-800" : "border-slate-300"}`}
                />
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full rounded-xl bg-[#800000] py-2.5 text-sm font-bold text-white hover:bg-[#5c0009]"
                >
                  Save Odometer Settings
                </button>
              </form>

              <form onSubmit={submitVehicleService} className={`rounded-2xl p-5 shadow-sm space-y-3 ${cardBg}`}>
                <h3 className="font-bold text-base">Log Completed Service</h3>
                <input
                  placeholder={vehicleCare.primaryServiceTitle}
                  value={serviceForm.serviceType}
                  onChange={(e) => setServiceForm({ ...serviceForm, serviceType: e.target.value })}
                  className={`h-10 w-full rounded-xl border px-3 text-sm ${darkMode ? "border-slate-700 bg-slate-800" : "border-slate-300"}`}
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    min="0"
                    placeholder={`Odometer (${Math.round(vehicleCare.currentOdometerKm || 0)} km)`}
                    value={serviceForm.odometerKm}
                    onChange={(e) => setServiceForm({ ...serviceForm, odometerKm: e.target.value })}
                    className={`h-10 w-full rounded-xl border px-3 text-sm ${darkMode ? "border-slate-700 bg-slate-800" : "border-slate-300"}`}
                  />
                  <input
                    type="number"
                    min="0"
                    placeholder="Cost in ₦ (optional)"
                    value={serviceForm.costNgn}
                    onChange={(e) => setServiceForm({ ...serviceForm, costNgn: e.target.value })}
                    className={`h-10 w-full rounded-xl border px-3 text-sm ${darkMode ? "border-slate-700 bg-slate-800" : "border-slate-300"}`}
                  />
                </div>
                <input
                  placeholder="Mechanic / service notes (optional)"
                  value={serviceForm.notes}
                  onChange={(e) => setServiceForm({ ...serviceForm, notes: e.target.value })}
                  className={`h-10 w-full rounded-xl border px-3 text-sm ${darkMode ? "border-slate-700 bg-slate-800" : "border-slate-300"}`}
                />
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full rounded-xl bg-emerald-600 py-2.5 text-sm font-bold text-white hover:bg-emerald-700"
                >
                  Log Service & Reset Countdown
                </button>
              </form>
            </div>

            {/* Component Schedule */}
            <div className={`rounded-2xl p-5 shadow-sm space-y-3 ${cardBg}`}>
              <h3 className="font-bold text-base">
                {vehicleCare.isElectric ? "Electric Vehicle Maintenance Schedule" : `${vehicleCare.engineLabel} Service Schedule`}
              </h3>
              <div className="grid gap-3 md:grid-cols-2">
                {(vehicleCare.schedule || []).map((item) => (
                  <div
                    key={item.id}
                    className={`rounded-xl border p-3.5 space-y-1.5 ${darkMode ? "border-slate-700 bg-slate-800/60" : "border-slate-200 bg-slate-50"}`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-bold">{item.title}</span>
                      <span
                        className={`font-extrabold ${
                          item.status === "overdue"
                            ? "text-red-600"
                            : item.status === "due_soon"
                              ? "text-amber-600"
                              : "text-emerald-600"
                        }`}
                      >
                        {item.remainingKm <= 0 ? "OVERDUE" : `${item.remainingKm.toLocaleString()} km left`}
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-300/60">
                      <div
                        className={`h-full rounded-full ${
                          item.status === "overdue"
                            ? "bg-red-600"
                            : item.status === "due_soon"
                              ? "bg-amber-500"
                              : "bg-emerald-600"
                        }`}
                        style={{ width: `${Math.min(100, item.progressPct || 0)}%` }}
                      />
                    </div>
                    <p className={`text-[11px] ${mutedText}`}>
                      Every {item.intervalKm.toLocaleString()} km · {item.note}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {/* Keep Your Car in Top Shape — Tips (Including Dedicated EV Care Tips) */}
            <div className={`rounded-2xl p-5 shadow-sm space-y-4 ${cardBg}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-bold text-base">Tips to Keep Your Car in Top Shape</h3>
                {!vehicleCare.isElectric && (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setCareTipsTab("mine")}
                      className={`rounded-lg px-3 py-1.5 text-xs font-bold ${
                        careTipsTab === "mine" ? "bg-[#800000] text-white" : "bg-slate-200 text-slate-700"
                      }`}
                    >
                      {vehicleCare.engineLabel} Tips
                    </button>
                    <button
                      type="button"
                      onClick={() => setCareTipsTab("electric")}
                      className={`rounded-lg px-3 py-1.5 text-xs font-bold ${
                        careTipsTab === "electric" ? "bg-emerald-600 text-white" : "bg-slate-200 text-slate-700"
                      }`}
                    >
                      Electric Engine (EV) Tips
                    </button>
                  </div>
                )}
              </div>
              <div className="grid gap-3 md:grid-cols-2">
                {(vehicleCare.isElectric || careTipsTab === "electric"
                  ? vehicleCare.electricCareTips || vehicleCare.careTips
                  : vehicleCare.careTips || []
                ).map((tip, idx) => (
                  <div
                    key={`${tip.title}-${idx}`}
                    className={`rounded-xl border p-3.5 space-y-1 ${darkMode ? "border-slate-700 bg-slate-800/50" : "border-slate-200 bg-slate-50"}`}
                  >
                    <span className="inline-block rounded-md bg-emerald-100 px-2 py-0.5 text-[10px] font-extrabold uppercase text-emerald-800">
                      {tip.category}
                    </span>
                    <p className="text-sm font-bold">{tip.title}</p>
                    <p className={`text-xs leading-relaxed ${mutedText}`}>{tip.detail}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: DOCUMENTS & SAFETY */}
        {tab === "docs" && (
          <div className="mx-auto max-w-5xl p-4 sm:p-6 grid gap-6 md:grid-cols-2">
            {/* Document Verification */}
            <form onSubmit={submitDocuments} className={`rounded-2xl p-5 shadow-sm space-y-4 ${cardBg}`}>
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-base">Document Verification</h3>
                <span className="rounded-full bg-slate-200 px-3 py-1 text-xs font-bold uppercase text-slate-800">
                  {docsData?.documentStatus || driver?.documentStatus || "not_submitted"}
                </span>
              </div>
              <p className={`text-xs ${mutedText}`}>
                Upload clear photos of your ID and vehicle documents for Back Office approval.
              </p>

              <div className="space-y-3">
                {DOC_FIELDS.map(({ key, label }) => {
                  const existing = docsData?.documents?.[key];
                  return (
                    <div
                      key={key}
                      className={`rounded-xl border p-3 space-y-1.5 ${darkMode ? "border-slate-700" : "border-slate-200"}`}
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold">{label}</span>
                        {existing?.status && (
                          <span className="rounded bg-emerald-100 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-800">
                            {existing.status}
                          </span>
                        )}
                      </div>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => handleDocFile(key, e.target.files?.[0])}
                        className="block w-full text-xs"
                      />
                      {docUploads[key]?.fileName && (
                        <p className="text-[11px] text-emerald-600">Selected: {docUploads[key].fileName}</p>
                      )}
                    </div>
                  );
                })}
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-xl bg-[#800000] py-3 text-sm font-bold text-white hover:bg-[#5c0009]"
              >
                Submit Documents for Review
              </button>
            </form>

            {/* Safety & Incident Reporting */}
            <div className="space-y-5">
              <div className="rounded-2xl border border-red-200 bg-red-50 p-5 text-red-950 space-y-3">
                <h3 className="flex items-center gap-2 font-bold text-base text-red-700">
                  <ShieldAlert size={18} /> Emergency Safety Controls
                </h3>
                <p className="text-xs">
                  In an emergency, trigger SOS to alert the TagRide Safety Desk with your live GPS coordinates, or dial 112 immediately.
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={triggerSos}
                    className="flex-1 rounded-xl bg-red-600 py-2.5 text-xs font-bold text-white hover:bg-red-700"
                  >
                    Trigger SOS Alert
                  </button>
                  <a
                    href="tel:112"
                    className="flex-1 rounded-xl bg-slate-900 py-2.5 text-center text-xs font-bold text-white hover:bg-slate-800"
                  >
                    Call 112 Emergency
                  </a>
                </div>
              </div>

              <form onSubmit={submitIncident} className={`rounded-2xl p-5 shadow-sm space-y-3 ${cardBg}`}>
                <h3 className="font-bold text-base">Report Accident, Incident or Rider Misconduct</h3>
                <select
                  value={incidentForm.category}
                  onChange={(e) => setIncidentForm({ ...incidentForm, category: e.target.value })}
                  className={`h-10 w-full rounded-xl border px-3 text-xs ${darkMode ? "border-slate-700 bg-slate-800" : "border-slate-300"}`}
                >
                  <option value="safety">Safety / Emergency</option>
                  <option value="incident">Road Accident / Vehicle Incident</option>
                  <option value="fare_dispute">Rider Misconduct / Cash Dispute</option>
                  <option value="account">App / Account Support</option>
                </select>
                <input
                  required
                  placeholder="Short summary *"
                  value={incidentForm.subject}
                  onChange={(e) => setIncidentForm({ ...incidentForm, subject: e.target.value })}
                  className={`h-10 w-full rounded-xl border px-3 text-sm ${darkMode ? "border-slate-700 bg-slate-800" : "border-slate-300"}`}
                />
                <textarea
                  required
                  rows={4}
                  placeholder="Describe what happened..."
                  value={incidentForm.message}
                  onChange={(e) => setIncidentForm({ ...incidentForm, message: e.target.value })}
                  className={`w-full rounded-xl border p-3 text-sm ${darkMode ? "border-slate-700 bg-slate-800" : "border-slate-300"}`}
                />
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full rounded-xl bg-slate-900 py-2.5 text-sm font-bold text-white hover:bg-slate-800"
                >
                  Submit to TagRide Support
                </button>
              </form>
            </div>
          </div>
        )}
      </main>

      {/* Incoming Ride Popup Modal (Closest-Driver Dispatch — Price & Destination Hidden Before Acceptance) */}
      {incomingOffer && !activeRide && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 text-slate-900 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <span className="rounded-full bg-[#800000] px-3 py-1 text-xs font-extrabold text-white">
                CLOSEST MATCH · ASSIGNED TO YOU
              </span>
              <span className="rounded-full bg-red-100 px-3 py-1 text-sm font-extrabold text-red-700">
                {offerCountdown}s
              </span>
            </div>

            <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 text-center">
              <p className="text-xs font-bold uppercase tracking-wide text-emerald-700">
                You Keep 100% · ₦0 Commission
              </p>
              <p className="text-2xl font-extrabold text-emerald-900">
                {Number.isFinite(Number(incomingOffer.pickupDistanceKm))
                  ? `${Number(incomingOffer.pickupDistanceKm).toFixed(1)} km to pickup`
                  : "Closest Available Driver"}
              </p>
              <p className="text-xs text-emerald-800 mt-0.5">
                Rider ★ {Number(incomingOffer.user?.rating || 5).toFixed(1)} ·{" "}
                {incomingOffer.paymentMethod === "pay_later" ? "Pay Later (Instant Pay)" : "Cash Trip"}
              </p>
            </div>

            {incomingOffer.longPickupFeeApproved && (
              <div className="rounded-xl bg-emerald-700 px-3.5 py-2.5 text-center text-xs font-extrabold text-white">
                +{formatCurrency(incomingOffer.longPickupFeeNgn || 1000)} LONG-PICKUP FEE APPROVED BY RIDER
              </div>
            )}

            <div className="space-y-2.5 text-sm">
              <div className="flex items-start gap-2">
                <MapPin size={17} className="mt-0.5 shrink-0 text-emerald-600" />
                <div>
                  <p className="text-[11px] font-bold uppercase text-slate-500">Pickup Location</p>
                  <p className="font-semibold">{incomingOffer.pickup}</p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                onClick={() => declineOffer(incomingOffer)}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 py-3 text-sm font-bold text-slate-700 hover:bg-slate-100"
              >
                <XCircle size={16} /> Reject
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => acceptRide(incomingOffer)}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 py-3 text-sm font-bold text-white shadow hover:bg-emerald-700"
              >
                <CheckCircle2 size={16} /> Accept Trip
              </button>
            </div>
            <p className="text-center text-[11px] text-slate-500">
              Rejecting immediately reassigns this trip to the next closest driver.
            </p>
          </div>
        </div>
      )}

      {/* Cancel Trip with Reason Modal */}
      {cancelModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 text-slate-900 shadow-xl space-y-4">
            <h3 className="text-base font-bold">Cancel Trip — Select Reason</h3>
            <div className="space-y-2">
              {CANCEL_REASONS.map((r) => (
                <label key={r.key} className="flex items-center gap-2 text-xs cursor-pointer">
                  <input
                    type="radio"
                    name="cancelReason"
                    checked={cancelReason === r.key}
                    onChange={() => setCancelReason(r.key)}
                  />
                  {r.label}
                </label>
              ))}
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setCancelModalOpen(false)}
                className="flex-1 rounded-xl border border-slate-300 py-2 text-xs font-bold"
              >
                Keep Trip
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={submitDriverCancel}
                className="flex-1 rounded-xl bg-red-600 py-2 text-xs font-bold text-white"
              >
                Confirm Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default DriverHomeScreen;

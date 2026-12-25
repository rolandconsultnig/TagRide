import { useCallback, useContext, useEffect, useRef, useState } from "react";
import { useUser } from "../contexts/UserContext";
import {
  Button,
  LocationSuggestions,
  SelectVehicle,
  RideDetails,
  Sidebar,
} from "../components";
import axios from "axios";
import debounce from "lodash.debounce";
import { SocketDataContext } from "../contexts/SocketContext";
import Console from "../utils/console";
import OsmMap from "../components/OsmMap";
import { geocodeAddress } from "../utils/geocode";
import { decodePolyline } from "../utils/polyline";

function UserHomeScreen() {
  const token = localStorage.getItem("token"); // this token is in use
  const { socket } = useContext(SocketDataContext);
  const { user } = useUser();
  const [messages, setMessages] = useState(
    JSON.parse(localStorage.getItem("messages")) || []
  );
  const [loading, setLoading] = useState(false);
  const [selectedInput, setSelectedInput] = useState("pickup");
  const [locationSuggestion, setLocationSuggestion] = useState([]);
  const [mapMarkers, setMapMarkers] = useState([]);
  const [mapRoute, setMapRoute] = useState([]);
  const [driverArrivedNotice, setDriverArrivedNotice] = useState("");
  const [longPickupPrompt, setLongPickupPrompt] = useState(null);
  const [longPickupLoading, setLongPickupLoading] = useState(false);
  const [tripError, setTripError] = useState("");
  const [rideCreated, setRideCreated] = useState(false);

  // Ride details
  const [pickupLocation, setPickupLocation] = useState("");
  const [destinationLocation, setDestinationLocation] = useState("");
  const pickupEditedRef = useRef(false);
  const [currentCoords, setCurrentCoords] = useState(null);
  const currentCoordsRef = useRef(null);
  const bestAccuracyRef = useRef(Infinity);
  const lastReverseKeyRef = useRef("");
  const [selectedVehicle, setSelectedVehicle] = useState("car");
  const [fare, setFare] = useState({
    auto: 0,
    car: 0,
  });
  const [confirmedRideData, setConfirmedRideData] = useState(null);
  const rideTimeout = useRef(null);

  // Panels
  const [showFindTripPanel, setShowFindTripPanel] = useState(true);
  const [showSelectVehiclePanel, setShowSelectVehiclePanel] = useState(false);
  const [showRideDetailsPanel, setShowRideDetailsPanel] = useState(false);

  const handleLocationChange = useCallback(
    debounce(async (inputValue, authToken) => {
      if (inputValue.trim().length >= 2) {
        try {
          const coords = currentCoordsRef.current;
          const bias = coords ? `&lat=${coords[0]}&lng=${coords[1]}` : "";
          const response = await axios.get(
            `${import.meta.env.VITE_SERVER_URL}/map/get-suggestions?input=${encodeURIComponent(
              inputValue.trim()
            )}${bias}`,
            {
              headers: {
                Authorization: `Bearer ${authToken}`,
                token: authToken,
              },
            }
          );
          const items = Array.isArray(response.data?.data)
            ? response.data.data
            : Array.isArray(response.data)
              ? response.data
              : [];
          Console.log(items);
          setLocationSuggestion(items);
        } catch (error) {
          Console.error(error);
        }
      }
    }, 450),
    []
  );

  const onChangeHandler = (e) => {
    setSelectedInput(e.target.id);
    const value = e.target.value;
    if (e.target.id == "pickup") {
      pickupEditedRef.current = value.trim().length > 0;
      setPickupLocation(value);
    } else if (e.target.id == "destination") {
      setDestinationLocation(value);
    }

    handleLocationChange(value, token);

    if (e.target.value.trim().length < 2) {
      setLocationSuggestion([]);
    }
  };

  const showRoute = async (fromText, toText, extraMarkers = [], encoded = null) => {
    const road = decodePolyline(encoded);
    let from = road[0];
    let to = road[road.length - 1];

    if (!from || !to) {
      [from, to] = await Promise.all([
        geocodeAddress(fromText),
        geocodeAddress(toText),
      ]);
    }

    const markers = [...extraMarkers];
    if (from) markers.push({ position: from, label: "Pickup", color: "#15803D" });
    if (to) markers.push({ position: to, label: "Drop-off", color: "#800000" });
    setMapMarkers(markers);
    setMapRoute(road.length > 1 ? road : from && to ? [from, to] : []);
  };

  const showPoint = (position, label) => {
    if (!Array.isArray(position) || !position.every(Number.isFinite)) {
      setMapMarkers([]);
      setMapRoute([]);
      return;
    }
    setMapMarkers([{ position, label, color: "#800000" }]);
    setMapRoute([]);
  };

  const getDistanceAndFare = async (pickupText, destinationText) => {
    Console.log(pickupText, destinationText);
    setTripError("");
    try {
      setLoading(true);
      const response = await axios.get(
        `${import.meta.env.VITE_SERVER_URL}/ride/get-fare?pickup=${encodeURIComponent(
          pickupText.trim()
        )}&destination=${encodeURIComponent(destinationText.trim())}`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
            token: token,
          },
        }
      );
      Console.log(response);
      const payload = response.data?.data || response.data;
      setFare(payload.fare || { auto: 0, car: 0 });
      showRoute(pickupText, destinationText, [], payload.polyline);

      setShowFindTripPanel(false);
      setShowSelectVehiclePanel(true);
      setLocationSuggestion([]);
      setLoading(false);
    } catch (error) {
      Console.log(error);
      setTripError(
        error.response?.data?.error?.message ||
          error.response?.data?.message ||
          "Could not calculate fare for that route. Try picking a place from the list."
      );
      setLoading(false);
    }
  };

  const createRide = async () => {
    setTripError("");
    try {
      setLoading(true);
      const response = await axios.post(
        `${import.meta.env.VITE_SERVER_URL}/ride/create`,
        {
          pickup: pickupLocation.trim(),
          destination: destinationLocation.trim(),
          vehicleType: selectedVehicle,
          paymentMethod: "cash",
        },
        {
          headers: {
            Authorization: `Bearer ${token}`,
            token: token,
          },
        }
      );
      Console.log(response);
      const created = response.data?.data || response.data;
      const rideData = {
        pickup: pickupLocation,
        destination: destinationLocation,
        vehicleType: selectedVehicle,
        fare: fare,
        confirmedRideData: confirmedRideData,
        _id: created._id,
      };
      localStorage.setItem("rideDetails", JSON.stringify(rideData));
      setLoading(false);
      setRideCreated(true);

      // Automatically cancel the ride after 1.5 minutes
      const timeoutMs = Number(import.meta.env.VITE_RIDE_TIMEOUT) || 90000;
      rideTimeout.current = setTimeout(() => {
        cancelRide();
      }, timeoutMs);
    } catch (error) {
      Console.log(error);
      setTripError(
        error.response?.data?.error?.message ||
          error.response?.data?.message ||
          "Could not request ride. Please check pickup & destination and try again."
      );
      setLoading(false);
    }
  };

  const cancelRide = async () => {
    const rideDetails = JSON.parse(localStorage.getItem("rideDetails"));
    const rideId = rideDetails?._id || rideDetails?.confirmedRideData?._id;

    if (!rideId) {
      setShowRideDetailsPanel(false);
      setShowSelectVehiclePanel(false);
      setShowFindTripPanel(true);
      setDefaults();
      localStorage.removeItem("rideDetails");
      return;
    }

    try {
      setLoading(true);
      await axios.post(
        `${import.meta.env.VITE_SERVER_URL}/ride/cancel`,
        { rideId },
        {
          headers: {
            Authorization: `Bearer ${token}`,
            token: token,
          },
        }
      );
    } catch (error) {
      Console.log(error);
      const status = error.response?.status;
      if (status !== 404 && status !== 409) {
        setTripError(
          error.response?.data?.error?.message ||
            error.response?.data?.message ||
            "Could not cancel ride. Please try again."
        );
        setLoading(false);
        return;
      }
    } finally {
      clearTimeout(rideTimeout.current);
    }
    setLoading(false);
    updateLocation();
    setShowRideDetailsPanel(false);
    setShowSelectVehiclePanel(false);
    setShowFindTripPanel(true);
    setDefaults();
    localStorage.removeItem("rideDetails");
    localStorage.removeItem("panelDetails");
    localStorage.removeItem("messages");
    localStorage.removeItem("showPanel");
    localStorage.removeItem("showBtn");
  };
  // Set ride details to default values
  const setDefaults = () => {
    setPickupLocation("");
    setDestinationLocation("");
    setSelectedVehicle("car");
    setFare({
      auto: 0,
      car: 0,
    });
    setConfirmedRideData(null);
    setRideCreated(false);
    setLongPickupPrompt(null);
  };

  const respondLongPickup = async (accept) => {
    if (!longPickupPrompt?.rideId) return;
    setLongPickupLoading(true);
    setTripError("");
    try {
      const response = await axios.post(
        `${import.meta.env.VITE_SERVER_URL}/ride/long-pickup-response`,
        { rideId: longPickupPrompt.rideId, accept },
        {
          headers: {
            Authorization: `Bearer ${token}`,
            token: token,
          },
        }
      );
      const payload = response.data?.data || response.data;
      setLongPickupPrompt(null);
      if (accept) {
        if (payload?.ride?.fare) {
          setFare((prev) => ({
            ...prev,
            [selectedVehicle]: payload.ride.fare,
          }));
        }
        setDriverArrivedNotice(
          `Extra ₦${(longPickupPrompt.extraFeeNgn || 1000).toLocaleString()} approved. Closest driver has been notified!`
        );
        const timeoutMs = Number(import.meta.env.VITE_RIDE_TIMEOUT) || 90000;
        clearTimeout(rideTimeout.current);
        rideTimeout.current = setTimeout(() => {
          cancelRide();
        }, timeoutMs);
      } else {
        clearTimeout(rideTimeout.current);
        setShowRideDetailsPanel(false);
        setShowSelectVehiclePanel(false);
        setShowFindTripPanel(true);
        setDefaults();
        localStorage.removeItem("rideDetails");
        localStorage.removeItem("panelDetails");
      }
    } catch (error) {
      setTripError(
        error.response?.data?.error?.message ||
          error.response?.data?.message ||
          "Could not submit your response. Please try again."
      );
    } finally {
      setLongPickupLoading(false);
    }
  };

  // Silently populate Pickup with human-readable landmark/address from geo-location on launch
  const applyPosition = useCallback(
    (position, forcePickupReset = false) => {
      const { latitude: lat, longitude: lng, accuracy } = position.coords;
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) return;
      if (
        !forcePickupReset &&
        bestAccuracyRef.current <= 100 &&
        Number.isFinite(accuracy) &&
        accuracy > 300
      ) {
        return;
      }
      if (Number.isFinite(accuracy) && accuracy < bestAccuracyRef.current) {
        bestAccuracyRef.current = accuracy;
      }
      currentCoordsRef.current = [lat, lng];
      setCurrentCoords([lat, lng]);
      showPoint([lat, lng], "You");

      if (forcePickupReset || !pickupEditedRef.current) {
        const revKey = `${lat.toFixed(4)},${lng.toFixed(4)}`;
        if (lastReverseKeyRef.current !== revKey) {
          lastReverseKeyRef.current = revKey;
          axios
            .get(
              `${import.meta.env.VITE_SERVER_URL}/map/reverse-geocode?lat=${lat}&lng=${lng}`,
              { headers: { Authorization: `Bearer ${token}` } }
            )
            .then((res) => {
              const addr = res.data?.address || res.data?.data?.address;
              if (!pickupEditedRef.current) {
                setPickupLocation(addr || `${lat.toFixed(5)}, ${lng.toFixed(5)}`);
              }
            })
            .catch(() => {
              if (!pickupEditedRef.current) {
                setPickupLocation((prev) => prev || `${lat.toFixed(5)}, ${lng.toFixed(5)}`);
              }
            });
        }
      }
    },
    [token]
  );

  const updateLocation = (forcePickupReset = false) => {
    if (forcePickupReset) {
      pickupEditedRef.current = false;
      bestAccuracyRef.current = Infinity;
      lastReverseKeyRef.current = "";
    }
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (position) => applyPosition(position, forcePickupReset),
        (error) => console.error("Error fetching position:", error),
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
      );
    }
  };

  // Continuous watchPosition so browser/phone GPS tightens to exact satellite accuracy
  useEffect(() => {
    if (!navigator.geolocation) return undefined;
    const watchId = navigator.geolocation.watchPosition(
      (position) => applyPosition(position, false),
      (error) => console.error("GPS watch error:", error),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
    return () => navigator.geolocation.clearWatch(watchId);
  }, [applyPosition]);

  // Socket Events
  useEffect(() => {
    const emitJoin = () => {
      if (user._id) socket.emit("join");
    };
    if (socket.connected) emitJoin();
    socket.on("connect", emitJoin);

    const handleRideConfirmed = (data) => {
      Console.log("Clearing Timeout", rideTimeout);
      clearTimeout(rideTimeout.current);
      Console.log("Cleared Timeout");
      Console.log("Ride Confirmed");
      Console.log(data.driver.location);
      const driverCoords = data?.driver?.location?.coordinates;
      if (driverCoords) {
        geocodeAddress(pickupLocation).then((pickupPoint) => {
          const markers = [
            {
              position: [driverCoords[1], driverCoords[0]],
              label: "Driver",
              color: "#0F766E",
            },
          ];
          if (pickupPoint)
            markers.push({ position: pickupPoint, label: "Pickup", color: "#15803D" });
          setMapMarkers(markers);
          setMapRoute([]);
        });
      }
      setConfirmedRideData(data);
    };

    const handleRideStarted = (data) => {
      Console.log("Ride started");
      showRoute(data.pickup, data.destination, [], data.polyline);
    };

    const handleRideEnded = () => {
      Console.log("Ride Ended");
      clearTimeout(rideTimeout.current);
      setShowRideDetailsPanel(false);
      setShowSelectVehiclePanel(false);
      setShowFindTripPanel(true);
      setDefaults();
      localStorage.removeItem("rideDetails");
      localStorage.removeItem("panelDetails");

      updateLocation();
    };

    const handleRideCancelled = (data) => {
      const stored = JSON.parse(localStorage.getItem("rideDetails") || "null");
      const storedId = stored?._id || stored?.confirmedRideData?._id;
      if (!data?._id || String(data._id) !== String(storedId)) return;

      clearTimeout(rideTimeout.current);
      setShowRideDetailsPanel(false);
      setShowSelectVehiclePanel(false);
      setShowFindTripPanel(true);
      setDefaults();
      localStorage.removeItem("rideDetails");
      localStorage.removeItem("panelDetails");
      localStorage.removeItem("messages");
      localStorage.removeItem("showPanel");
      localStorage.removeItem("showBtn");
    };

    const handleDriverArrived = (data) => {
      clearTimeout(rideTimeout.current);
      if (data?.otp || data?.driver) {
        setConfirmedRideData((prev) => ({
          ...(prev || {}),
          ...data,
          otp: data?.otp || prev?.otp,
        }));
      }
      setDriverArrivedNotice(
        data?.otp
          ? `Your driver has arrived! Share PIN ${data.otp} to begin.`
          : data?.message || "Your driver has arrived at the pickup point!"
      );
    };

    const handleDriverLocation = (data) => {
      const ltd = data?.location?.ltd;
      const lng = data?.location?.lng;
      if (!Number.isFinite(ltd) || !Number.isFinite(lng)) return;
      setMapMarkers((prev) => {
        const filtered = prev.filter((m) => m.label !== "Driver (Live)");
        return [
          ...filtered,
          { position: [ltd, lng], label: "Driver (Live)", color: "#059669", radius: 12, permanent: true },
        ];
      });
    };

    const handleLongPickupPrompt = (data) => {
      clearTimeout(rideTimeout.current);
      setLongPickupPrompt(data);
    };

    socket.on("ride-confirmed", handleRideConfirmed);
    socket.on("ride-started", handleRideStarted);
    socket.on("ride-ended", handleRideEnded);
    socket.on("ride-cancelled", handleRideCancelled);
    socket.on("driver-arrived", handleDriverArrived);
    socket.on("driver-location-updated", handleDriverLocation);
    socket.on("long-pickup-fee-prompt", handleLongPickupPrompt);

    return () => {
      socket.off("connect", emitJoin);
      socket.off("ride-confirmed", handleRideConfirmed);
      socket.off("ride-started", handleRideStarted);
      socket.off("ride-ended", handleRideEnded);
      socket.off("ride-cancelled", handleRideCancelled);
      socket.off("driver-arrived", handleDriverArrived);
      socket.off("driver-location-updated", handleDriverLocation);
      socket.off("long-pickup-fee-prompt", handleLongPickupPrompt);
    };
  }, [user, socket]);

  // Get ride details
  useEffect(() => {
    const storedRideDetails = localStorage.getItem("rideDetails");
    const storedPanelDetails = localStorage.getItem("panelDetails");

    if (storedRideDetails) {
      const ride = JSON.parse(storedRideDetails);
      if (ride.confirmedRideData && ride.pickup) {
        pickupEditedRef.current = true;
        setPickupLocation(ride.pickup);
      }
      setDestinationLocation(ride.destination || "");
      setSelectedVehicle(ride.vehicleType || "car");
      setFare(ride.fare || { auto: 0, car: 0 });
      setConfirmedRideData(ride.confirmedRideData || null);
    }

    if (storedPanelDetails) {
      const panels = JSON.parse(storedPanelDetails);
      setShowFindTripPanel(panels.showFindTripPanel);
      setShowSelectVehiclePanel(panels.showSelectVehiclePanel);
      setShowRideDetailsPanel(panels.showRideDetailsPanel);
    }
  }, []);

  // Store Ride Details
  useEffect(() => {
    const rideData = {
      pickup: pickupLocation,
      destination: destinationLocation,
      vehicleType: selectedVehicle,
      fare: fare,
      confirmedRideData: confirmedRideData,
    };
    localStorage.setItem("rideDetails", JSON.stringify(rideData));
  }, [
    pickupLocation,
    destinationLocation,
    selectedVehicle,
    fare,
    confirmedRideData,
  ]);

  // Store panel information
  useEffect(() => {
    const panelDetails = {
      showFindTripPanel,
      showSelectVehiclePanel,
      showRideDetailsPanel,
    };
    localStorage.setItem("panelDetails", JSON.stringify(panelDetails));
  }, [showFindTripPanel, showSelectVehiclePanel, showRideDetailsPanel]);

  useEffect(() => {
    localStorage.setItem("messages", JSON.stringify(messages));
  }, [messages]);

  useEffect(() => {
    socket.emit("join-room", confirmedRideData?._id);

    socket.on("receiveMessage", (msg) => {
      setMessages((prev) => [...prev, { msg, by: "other" }]);
    });

    return () => {
      socket.off("receiveMessage");
    };
  }, [confirmedRideData]);

  return (
    <div className="relative w-full h-dvh overflow-hidden bg-slate-100">
      <Sidebar />
      <OsmMap
        markers={mapMarkers}
        route={mapRoute}
        className="absolute inset-0 w-full h-full"
      />
      {driverArrivedNotice && (
        <div className="absolute top-4 left-1/2 -translate-x-1/2 z-30 flex items-center gap-3 rounded-full bg-emerald-700 px-5 py-2.5 text-sm font-bold text-white shadow-xl">
          <span>{driverArrivedNotice}</span>
          <button
            type="button"
            onClick={() => setDriverArrivedNotice("")}
            className="rounded-full bg-white/20 px-2 py-0.5 text-xs hover:bg-white/30"
          >
            OK
          </button>
        </div>
      )}
      {/* Find a trip component */}
      {showFindTripPanel && (
        <div className="absolute bottom-0 left-0 right-0 sm:bottom-auto sm:top-6 sm:left-6 sm:right-auto sm:w-[400px] z-20 flex flex-col justify-start p-5 pb-4 gap-4 rounded-t-2xl sm:rounded-2xl bg-white shadow-2xl ring-1 ring-slate-200 max-h-[80dvh]">
          <h1 className="text-2xl font-bold text-slate-900">Find a trip</h1>
          <div className="flex items-center relative w-full h-fit">
            <div className="h-3/5 w-[3px] flex flex-col items-center justify-between bg-black rounded-full absolute left-4">
              <div className="w-2.5 h-2.5 rounded-full border-[3px] bg-white border-emerald-600"></div>
              <div className="w-2.5 h-2.5 rounded-sm border-[3px] bg-white border-[#800000]"></div>
            </div>
            <div className="w-full">
              <div className="relative mb-2">
                <input
                  id="pickup"
                  placeholder="Enter pickup landmark or street"
                  className="w-full bg-zinc-100 pl-10 pr-10 py-3 rounded-xl outline-[#800000] text-sm truncate"
                  value={pickupLocation}
                  onChange={onChangeHandler}
                  autoComplete="off"
                />
                {pickupLocation && (
                  <button
                    type="button"
                    onClick={() => {
                      pickupEditedRef.current = true;
                      setPickupLocation("");
                      setLocationSuggestion([]);
                    }}
                    title="Clear pickup to type a landmark"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full px-2 py-0.5 text-xs font-bold text-slate-500 hover:bg-slate-200 hover:text-slate-800"
                  >
                    ✕
                  </button>
                )}
              </div>
              <input
                id="destination"
                placeholder="Add a drop-off location"
                className="w-full bg-zinc-100 pl-10 pr-4 py-3 rounded-xl outline-[#800000] text-sm truncate"
                value={destinationLocation}
                onChange={onChangeHandler}
                autoComplete="off"
              />
            </div>
          </div>
          {pickupLocation.trim().length >= 2 && destinationLocation.trim().length >= 2 && (
            <Button
              title={"Search"}
              loading={loading}
              fun={() => {
                getDistanceAndFare(pickupLocation, destinationLocation);
              }}
            />
          )}

          {tripError && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700">
              {tripError}
            </div>
          )}

          {locationSuggestion.length > 0 && (
            <div className="w-full max-h-60 overflow-y-auto rounded-xl border border-slate-200 bg-white px-2">
              <LocationSuggestions
                suggestions={locationSuggestion}
                setSuggestions={setLocationSuggestion}
                setPickupLocation={(val) => {
                  pickupEditedRef.current = true;
                  setPickupLocation(val);
                  geocodeAddress(val).then((pt) => pt && showPoint(pt, "Pickup"));
                }}
                setDestinationLocation={(val) => {
                  setDestinationLocation(val);
                  if (pickupLocation.trim().length >= 2) {
                    showRoute(pickupLocation, val);
                  } else {
                    geocodeAddress(val).then((pt) => pt && showPoint(pt, "Drop-off"));
                  }
                }}
                input={selectedInput}
              />
            </div>
          )}
        </div>
      )}

      {/* Select Vehicle Panel */}
      <div className="sm:max-w-[420px]">
        <SelectVehicle
          selectedVehicle={setSelectedVehicle}
          showPanel={showSelectVehiclePanel}
          setShowPanel={setShowSelectVehiclePanel}
          showPreviousPanel={setShowFindTripPanel}
          showNextPanel={setShowRideDetailsPanel}
          fare={fare}
        />
      </div>

      {/* Ride Details Panel */}
      <div className="sm:max-w-[420px]">
        <RideDetails
          pickupLocation={pickupLocation}
          destinationLocation={destinationLocation}
          selectedVehicle={selectedVehicle}
          fare={fare}
          showPanel={showRideDetailsPanel}
          setShowPanel={setShowRideDetailsPanel}
          showPreviousPanel={setShowSelectVehiclePanel}
          createRide={createRide}
          cancelRide={cancelRide}
          loading={loading}
          rideCreated={rideCreated}
          confirmedRideData={confirmedRideData}
        />
      </div>

      {/* Far-Pickup (+₦1,000) Rider Approval Modal */}
      {longPickupPrompt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 text-slate-900 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <span className="rounded-full bg-[#800000] px-3 py-1 text-xs font-extrabold text-white">
                LONG-DISTANCE PICKUP
              </span>
              <span className="text-xs font-bold text-slate-500">
                {Number(longPickupPrompt.distanceKm || 4).toFixed(1)} km away
              </span>
            </div>
            <h3 className="text-lg font-extrabold text-slate-900">
              Extra ₦{Number(longPickupPrompt.extraFeeNgn || 1000).toLocaleString()} Pickup Surcharge
            </h3>
            <p className="text-sm text-slate-600">
              The closest available driver is{" "}
              <strong>{Number(longPickupPrompt.distanceKm || 4).toFixed(1)} km</strong> away from your
              pickup (4 km or more). An extra{" "}
              <strong>₦{Number(longPickupPrompt.extraFeeNgn || 1000).toLocaleString()}</strong> will
              be added to your fare.
            </p>
            <div className="rounded-xl bg-slate-100 p-3.5 text-sm space-y-1.5">
              {Number(longPickupPrompt.currentFare) > 0 && (
                <div className="flex justify-between text-slate-600">
                  <span>Original fare</span>
                  <span className="font-semibold">
                    ₦{Number(longPickupPrompt.currentFare).toLocaleString()}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-[#800000] font-bold">
                <span>Long-pickup surcharge</span>
                <span>+₦{Number(longPickupPrompt.extraFeeNgn || 1000).toLocaleString()}</span>
              </div>
              {Number(longPickupPrompt.newFare) > 0 && (
                <div className="flex justify-between border-t border-slate-300 pt-1.5 text-base font-extrabold text-emerald-700">
                  <span>New total fare</span>
                  <span>₦{Number(longPickupPrompt.newFare).toLocaleString()}</span>
                </div>
              )}
            </div>
            <p className="text-xs text-slate-500">
              Once you accept, the closest driver will be notified immediately.
            </p>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                disabled={longPickupLoading}
                onClick={() => respondLongPickup(false)}
                className="rounded-xl border border-red-300 py-3 text-sm font-bold text-red-700 hover:bg-red-50"
              >
                Decline & Cancel
              </button>
              <button
                type="button"
                disabled={longPickupLoading}
                onClick={() => respondLongPickup(true)}
                className="rounded-xl bg-emerald-600 py-3 text-sm font-bold text-white shadow hover:bg-emerald-700"
              >
                {longPickupLoading ? "Confirming..." : "Accept (+₦1,000)"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default UserHomeScreen;

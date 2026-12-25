import axios from "axios";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Circle,
  CircleMarker,
  MapContainer,
  Polyline,
  Popup,
  TileLayer,
  Tooltip,
  useMap,
} from "react-leaflet";
import "leaflet/dist/leaflet.css";
import {
  AlertTriangle,
  Crosshair,
  Flame,
  Layers,
  MapPin,
  Navigation,
  Radio,
} from "lucide-react";
import { InlineNotice, MetricCard, SectionHeader, StatusBadge } from "./shared";
import { decodePolyline, useOfficeSocket } from "./useOfficeSocket";
import { formatDate, formatLabel, formatNaira, officeApi } from "./utils";

const TILE_PROVIDERS = {
  osm: {
    id: "osm",
    label: "Streets",
    url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
    attribution: "&copy; OpenStreetMap contributors",
    maxZoom: 19,
  },
  arcgis: {
    id: "arcgis",
    label: "Pro Map",
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}",
    attribution: "Tiles &copy; Esri &mdash; Source: Esri, HERE, Garmin, OSM",
    maxZoom: 19,
  },
  satellite: {
    id: "satellite",
    label: "Satellite",
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    attribution: "Tiles &copy; Esri &mdash; World Imagery",
    maxZoom: 19,
  },
};

const CITY_PRESETS = {
  abuja: { label: "Abuja", center: [9.0643, 7.4892], zoom: 12 },
  lagos: { label: "Lagos", center: [6.5244, 3.3792], zoom: 11 },
  ph: { label: "Port Harcourt", center: [4.8156, 7.0498], zoom: 12 },
};

function OfficeMapController({ points, focusTarget, autoFitVersion }) {
  const map = useMap();
  const hasFittedRef = useRef(false);

  useEffect(() => {
    const refresh = () => {
      try {
        map.invalidateSize({ animate: false });
      } catch {
        // ignore unmount
      }
    };
    refresh();
    const t1 = setTimeout(refresh, 150);
    const t2 = setTimeout(refresh, 500);
    const container = map.getContainer();
    let observer;
    if (typeof ResizeObserver !== "undefined" && container) {
      observer = new ResizeObserver(refresh);
      observer.observe(container);
    }
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      if (observer) observer.disconnect();
    };
  }, [map]);

  useEffect(() => {
    if (focusTarget?.center) {
      map.setView(focusTarget.center, focusTarget.zoom || 14, { animate: true });
      return;
    }
    if (focusTarget?.bounds?.length > 1) {
      map.fitBounds(focusTarget.bounds, { padding: [50, 50], maxZoom: 15, animate: true });
    }
  }, [map, focusTarget]);

  useEffect(() => {
    if (!points.length) return;
    if (hasFittedRef.current && autoFitVersion === 0) return;
    hasFittedRef.current = true;
    if (points.length === 1) {
      map.setView(points[0], 14, { animate: true });
    } else {
      map.fitBounds(points, { padding: [48, 48], maxZoom: 14, animate: true });
    }
  }, [map, points, autoFitVersion]);

  return null;
}

export default function OfficeOverview() {
  const [dashboard, setDashboard] = useState(null);
  const [mapData, setMapData] = useState({
    fleet: [],
    activeTrips: [],
    activeAlerts: [],
    heatZones: [],
    syncedAt: null,
  });
  const [showHeatmap, setShowHeatmap] = useState(true);
  const [showTrips, setShowTrips] = useState(true);
  const [fleetFilter, setFleetFilter] = useState("all");
  const [providerKey, setProviderKey] = useState("osm");
  const [focusTarget, setFocusTarget] = useState(null);
  const [autoFitVersion, setAutoFitVersion] = useState(0);
  const [sosBanner, setSosBanner] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const tileErrorsRef = useRef(0);
  const syncTimerRef = useRef(null);

  const loadData = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    setError("");
    try {
      const [dashRes, mapRes] = await Promise.all([
        axios.get(`${officeApi}/dashboard`),
        axios.get(`${officeApi}/map/live`),
      ]);
      setDashboard(dashRes.data.dashboard);
      setMapData({
        fleet: mapRes.data.fleet || [],
        activeTrips: mapRes.data.activeTrips || [],
        activeAlerts: mapRes.data.activeAlerts || [],
        heatZones: mapRes.data.heatZones || [],
        syncedAt: mapRes.data.syncedAt || new Date().toISOString(),
      });
    } catch (requestError) {
      if (!silent) {
        setError(requestError.response?.data?.message || "Could not load live operations dashboard.");
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  const scheduleSilentSync = useCallback(() => {
    if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
    syncTimerRef.current = setTimeout(() => {
      loadData({ silent: true });
    }, 350);
  }, [loadData]);

  // Real-time Socket.IO stream synced directly with Driver & Rider apps
  const { connected: socketConnected } = useOfficeSocket({
    onDriverLocation: (payload) => {
      if (!payload?.driverId || !Number.isFinite(payload.lat) || !Number.isFinite(payload.lng)) return;
      setMapData((prev) => {
        let found = false;
        const nextFleet = prev.fleet.map((unit) => {
          if (String(unit.id) !== String(payload.driverId)) return unit;
          found = true;
          return {
            ...unit,
            lat: Number(payload.lat),
            lng: Number(payload.lng),
            status: "online",
            updatedAt: payload.updatedAt || new Date().toISOString(),
          };
        });
        const nextTrips = prev.activeTrips.map((trip) =>
          String(trip.driverId) === String(payload.driverId)
            ? { ...trip, driverCoords: { lat: Number(payload.lat), lng: Number(payload.lng) } }
            : trip
        );
        if (!found) {
          scheduleSilentSync();
        }
        return {
          ...prev,
          fleet: nextFleet,
          activeTrips: nextTrips,
          syncedAt: payload.updatedAt || new Date().toISOString(),
        };
      });
    },
    onDriverStatus: (payload) => {
      if (!payload?.driverId) return;
      setMapData((prev) => ({
        ...prev,
        fleet: prev.fleet.map((u) =>
          String(u.id) === String(payload.driverId)
            ? { ...u, status: payload.status, updatedAt: payload.updatedAt }
            : u
        ),
        syncedAt: payload.updatedAt || new Date().toISOString(),
      }));
      scheduleSilentSync();
    },
    onSync: () => {
      scheduleSilentSync();
    },
    onSos: (payload) => {
      setSosBanner(payload);
      if (payload?.location?.lat && payload?.location?.lng) {
        setFocusTarget({ center: [Number(payload.location.lat), Number(payload.location.lng)], zoom: 15 });
      }
      scheduleSilentSync();
    },
  });

  useEffect(() => {
    loadData();
    const interval = setInterval(() => loadData({ silent: true }), 10_000);
    return () => {
      clearInterval(interval);
      if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
    };
  }, [loadData]);

  const filteredFleet = useMemo(
    () =>
      mapData.fleet.filter((item) => {
        if (fleetFilter === "online") return item.status === "online" || item.status === "on_trip";
        return fleetFilter === "all" || item.kind === fleetFilter;
      }),
    [mapData.fleet, fleetFilter]
  );

  // Build auto-fit bounds prioritizing live online drivers + active trips
  const liveFocusPoints = useMemo(() => {
    const pts = [];
    mapData.activeTrips.forEach((t) => {
      if (t.pickupCoords) pts.push([t.pickupCoords.lat, t.pickupCoords.lng]);
      if (t.driverCoords) pts.push([t.driverCoords.lat, t.driverCoords.lng]);
    });
    const onlineFleet = mapData.fleet.filter((u) => u.status === "online" || u.status === "on_trip");
    (onlineFleet.length ? onlineFleet : mapData.fleet).forEach((u) => {
      if (Number.isFinite(u.lat) && Number.isFinite(u.lng) && (u.lat !== 0 || u.lng !== 0)) {
        pts.push([u.lat, u.lng]);
      }
    });
    return pts;
  }, [mapData.fleet, mapData.activeTrips]);

  const markerColor = (unit) => {
    if (unit.status !== "online" && unit.status !== "on_trip") return "#64748b";
    if (unit.kind === "bike") return "#d97706";
    if (unit.kind === "truck") return "#4f46e5";
    return "#059669";
  };

  const activeProvider = TILE_PROVIDERS[providerKey] || TILE_PROVIDERS.osm;
  const cycleProvider = () => {
    tileErrorsRef.current = 0;
    const keys = Object.keys(TILE_PROVIDERS);
    setProviderKey((prev) => keys[(keys.indexOf(prev) + 1) % keys.length]);
  };

  const focusTripOnMap = (trip) => {
    const coords = [];
    if (trip.pickupCoords) coords.push([trip.pickupCoords.lat, trip.pickupCoords.lng]);
    if (trip.driverCoords) coords.push([trip.driverCoords.lat, trip.driverCoords.lng]);
    const poly = decodePolyline(trip.polyline);
    if (poly.length > 0) {
      coords.push(poly[0], poly[poly.length - 1]);
    }
    if (coords.length > 1) {
      setFocusTarget({ bounds: coords, ts: Date.now() });
    } else if (coords.length === 1) {
      setFocusTarget({ center: coords[0], zoom: 15, ts: Date.now() });
    }
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        actions={
          <div className="flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700">
            <Radio
              size={14}
              className={socketConnected ? "animate-pulse text-emerald-600" : "text-amber-500"}
            />
            <span>{socketConnected ? "Live App Sync Connected" : "Auto-Sync Polling (10s)"}</span>
            {mapData.syncedAt && (
              <span className="text-[11px] font-normal text-slate-400">
                · {new Date(mapData.syncedAt).toLocaleTimeString("en-NG")}
              </span>
            )}
          </div>
        }
        loading={loading}
        onRefresh={() => loadData()}
        subtitle="Real-time control centre synced live with Rider & Driver apps across Passenger Rides, Bike Delivery, and Haulage."
        title="Live Operations Dashboard"
      />

      {sosBanner && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-900">
          <div className="flex items-center gap-2 font-semibold">
            <AlertTriangle className="text-red-600" size={18} />
            <span>
              LIVE SOS ALERT triggered by {formatLabel(sosBanner.triggeredBy)} on ride {sosBanner.rideId}
              {sosBanner.pickup ? ` near ${sosBanner.pickup}` : ""}!
            </span>
          </div>
          <button
            className="rounded-lg bg-red-700 px-3 py-1 text-xs font-bold text-white"
            onClick={() => setSosBanner(null)}
            type="button"
          >
            Acknowledge
          </button>
        </div>
      )}

      {error && <InlineNotice>{error}</InlineNotice>}

      {dashboard ? (
        <>
          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <MetricCard
              detail={`${dashboard.trips.completedToday} completed · ${dashboard.trips.cancelledToday} cancelled`}
              label="Trips Today"
              value={dashboard.trips.today}
            />
            <MetricCard
              detail={`Ride: ${dashboard.trips.byService.ride.ongoing} · Bike: ${dashboard.trips.byService.bike.ongoing} · Haulage: ${dashboard.trips.byService.haulage.ongoing}`}
              label="Live Active Trips"
              value={dashboard.trips.ongoing}
            />
            <MetricCard
              detail={`This week: ${formatNaira(dashboard.revenue.week)}`}
              label="Revenue Today (NGN)"
              value={formatNaira(dashboard.revenue.today)}
            />
            <MetricCard
              detail="Gross across Ride, Bike & Haulage"
              label="Revenue This Month (NGN)"
              value={formatNaira(dashboard.revenue.month)}
            />
          </section>

          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <MetricCard
              detail={`${dashboard.online.totalRiders} registered riders`}
              label="Active Riders"
              value={dashboard.online.activeRiders}
            />
            <MetricCard
              detail={`${dashboard.online.carDrivers} total car drivers`}
              label="Car Drivers Online"
              value={dashboard.online.onlineCarDrivers}
            />
            <MetricCard
              detail={`${dashboard.online.bikeCouriers} total bike couriers`}
              label="Bike Couriers Online"
              value={dashboard.online.onlineBikeCouriers}
            />
            <MetricCard
              alert={dashboard.online.failedDeliveriesNeedingSupport > 0}
              detail={`${dashboard.online.haulagePartners} partners · ${dashboard.online.failedDeliveriesNeedingSupport} failed deliveries`}
              label="Haulage Trucks Online"
              value={dashboard.online.onlineTrucks}
            />
          </section>

          <div className="grid gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <section className="overflow-hidden rounded-xl bg-white shadow-sm ring-1 ring-slate-200">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3.5">
                <div className="flex items-center gap-2">
                  <MapPin className="text-[#800000]" size={18} />
                  <h3 className="font-semibold text-slate-900">
                    Live Fleet, Active Trips & Heat Map
                  </h3>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium"
                    onChange={(e) => setFleetFilter(e.target.value)}
                    value={fleetFilter}
                  >
                    <option value="all">All Fleet ({mapData.fleet.length})</option>
                    <option value="online">
                      Online Only ({mapData.fleet.filter((u) => u.status === "online" || u.status === "on_trip").length})
                    </option>
                    <option value="car">Car Drivers</option>
                    <option value="bike">Bike Couriers</option>
                    <option value="truck">Haulage Trucks</option>
                  </select>
                  <button
                    className={`flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition ${
                      showTrips
                        ? "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200"
                        : "border border-slate-300 bg-white text-slate-600"
                    }`}
                    onClick={() => setShowTrips((v) => !v)}
                    type="button"
                  >
                    <Navigation size={13} />
                    Trips ({mapData.activeTrips.length})
                  </button>
                  <button
                    className={`flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition ${
                      showHeatmap
                        ? "bg-red-50 text-[#800000] ring-1 ring-red-200"
                        : "border border-slate-300 bg-white text-slate-600"
                    }`}
                    onClick={() => setShowHeatmap((v) => !v)}
                    type="button"
                  >
                    <Flame size={13} />
                    Heat Map
                  </button>
                  <button
                    className="flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    onClick={cycleProvider}
                    type="button"
                  >
                    <Layers size={13} className="text-[#800000]" />
                    {activeProvider.label}
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 bg-slate-50 px-5 py-2 text-xs">
                <span className="font-semibold text-slate-500">Quick Focus:</span>
                <button
                  className="inline-flex items-center gap-1 rounded-md bg-[#800000] px-2.5 py-1 font-semibold text-white hover:bg-[#5c0009]"
                  onClick={() => {
                    setFocusTarget(null);
                    setAutoFitVersion((v) => v + 1);
                  }}
                  type="button"
                >
                  <Crosshair size={12} /> Fit Live Fleet
                </button>
                {Object.entries(CITY_PRESETS).map(([key, preset]) => (
                  <button
                    className="rounded-md border border-slate-300 bg-white px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-100"
                    key={key}
                    onClick={() => setFocusTarget({ center: preset.center, zoom: preset.zoom, ts: Date.now() })}
                    type="button"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              <div className="relative h-[460px] w-full">
                <MapContainer center={[9.0643, 7.4892]} className="h-full w-full" zoom={12}>
                  <TileLayer
                    key={activeProvider.id}
                    attribution={activeProvider.attribution}
                    url={activeProvider.url}
                    maxZoom={activeProvider.maxZoom}
                    eventHandlers={{
                      tileerror: () => {
                        tileErrorsRef.current += 1;
                        if (tileErrorsRef.current >= 3) cycleProvider();
                      },
                    }}
                  />
                  <OfficeMapController
                    autoFitVersion={autoFitVersion}
                    focusTarget={focusTarget}
                    points={liveFocusPoints}
                  />

                  {showHeatmap &&
                    mapData.heatZones.map((zone) => (
                      <Circle
                        center={[zone.lat, zone.lng]}
                        key={zone.id}
                        pathOptions={{
                          color: zone.demandScore >= 80 ? "#dc2626" : "#f59e0b",
                          fillColor: zone.demandScore >= 80 ? "#ef4444" : "#f59e0b",
                          fillOpacity: 0.18,
                          weight: 1.5,
                        }}
                        radius={Math.max(1500, zone.radiusKm * 220)}
                      >
                        <Popup>
                          <strong>{zone.zoneName}</strong> ({zone.city})<br />
                          Demand Score: {zone.demandScore}/100 · {formatLabel(zone.launchStatus)}
                        </Popup>
                      </Circle>
                    ))}

                  {showTrips &&
                    mapData.activeTrips.map((trip) => {
                      const routeCoords = decodePolyline(trip.polyline);
                      const destCoord = routeCoords.length > 1 ? routeCoords[routeCoords.length - 1] : null;
                      return (
                        <Fragment key={`trip-layer-${trip.id}`}>
                          {routeCoords.length > 1 && (
                            <>
                              <Polyline
                                positions={routeCoords}
                                pathOptions={{ color: "#ffffff", weight: 7, opacity: 0.85 }}
                              />
                              <Polyline
                                positions={routeCoords}
                                pathOptions={{
                                  color: trip.status === "ongoing" ? "#059669" : "#800000",
                                  weight: 4,
                                  opacity: 0.92,
                                }}
                              />
                            </>
                          )}
                          {trip.pickupCoords && (
                            <CircleMarker
                              center={[trip.pickupCoords.lat, trip.pickupCoords.lng]}
                              pathOptions={{
                                color: "#ffffff",
                                weight: 2.5,
                                fillColor: "#16a34a",
                                fillOpacity: 1,
                              }}
                              radius={8}
                            >
                              <Tooltip direction="top">
                                Pickup · {trip.riderName} ({formatLabel(trip.status)})
                              </Tooltip>
                              <Popup>
                                <strong>{formatLabel(trip.serviceType)} · {formatLabel(trip.status)}</strong><br />
                                Rider: {trip.riderName} ({trip.riderPhone || "N/A"})<br />
                                Driver: {trip.driverName} ({trip.driverPhone || "N/A"})<br />
                                Vehicle: {[trip.driverVehicleColor, trip.driverVehicleMake, trip.driverVehicleType].filter(Boolean).join(" ")} {trip.driverPlate ? `· ${trip.driverPlate}` : ""}<br />
                                Pickup: {trip.pickup}<br />
                                Drop-off: {trip.destination}<br />
                                Fare: <strong>{formatNaira(trip.fareNgn)}</strong> ({formatLabel(trip.paymentMethod)})
                              </Popup>
                            </CircleMarker>
                          )}
                          {destCoord && (
                            <CircleMarker
                              center={destCoord}
                              pathOptions={{
                                color: "#ffffff",
                                weight: 2.5,
                                fillColor: "#800000",
                                fillOpacity: 1,
                              }}
                              radius={7}
                            >
                              <Tooltip direction="top">Drop-off · {trip.destination}</Tooltip>
                            </CircleMarker>
                          )}
                        </Fragment>
                      );
                    })}

                  {filteredFleet.map((unit) => (
                    <CircleMarker
                      center={[unit.lat, unit.lng]}
                      key={`fleet-${unit.kind}-${unit.id}`}
                      pathOptions={{
                        color: unit.status === "online" ? "#ffffff" : "#cbd5e1",
                        weight: unit.status === "online" ? 3 : 1.5,
                        fillColor: markerColor(unit),
                        fillOpacity: unit.status === "online" ? 1 : 0.6,
                      }}
                      radius={unit.status === "online" ? 9 : 6}
                    >
                      <Tooltip direction="top">
                        {unit.name} · {unit.status === "online" ? "ONLINE" : "Offline"}
                      </Tooltip>
                      <Popup>
                        <strong>{unit.name}</strong><br />
                        Vehicle: {[unit.vehicleColor, unit.vehicleMake, unit.vehicleModel].filter(Boolean).join(" ") || formatLabel(unit.kind)} ({formatLabel(unit.kind)})<br />
                        Plate: <strong>{unit.plate}</strong><br />
                        Status: <strong>{formatLabel(unit.status)}</strong>
                        {unit.dailyPassActive ? " · Daily Pass Active (100%)" : ""}<br />
                        {unit.phone ? <>Phone: {unit.phone}<br /></> : null}
                        {unit.workingArea ? <>Zone: {unit.workingArea}<br /></> : null}
                        {unit.destinationMode ? <>Heading to: {unit.destinationMode}<br /></> : null}
                        {unit.updatedAt ? <>Last GPS: {formatDate(unit.updatedAt)}</> : null}
                      </Popup>
                    </CircleMarker>
                  ))}

                  {mapData.activeAlerts
                    .filter((a) => Number.isFinite(a.lat) && Number.isFinite(a.lng))
                    .map((a) => (
                      <CircleMarker
                        center={[a.lat, a.lng]}
                        key={`alert-${a.id}`}
                        pathOptions={{
                          color: "#ffffff",
                          weight: 3,
                          fillColor: "#dc2626",
                          fillOpacity: 1,
                        }}
                        radius={11}
                      >
                        <Tooltip permanent direction="top">SOS / ALERT</Tooltip>
                        <Popup>
                          <strong className="text-red-700">{formatLabel(a.alertType)} ({formatLabel(a.severity)})</strong><br />
                          {a.description}<br />
                          {a.locationText}
                        </Popup>
                      </CircleMarker>
                    ))}
                </MapContainer>
              </div>

              <div className="flex flex-wrap gap-4 border-t border-slate-100 px-5 py-2.5 text-xs text-slate-600">
                <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-emerald-600" /> Online Car Driver</span>
                <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-amber-600" /> Bike Courier</span>
                <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-indigo-600" /> Haulage Truck</span>
                <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-slate-500" /> Offline (Last GPS)</span>
                <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#800000]" /> Active Trip Drop-off</span>
                <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-red-600" /> Active SOS Alert</span>
              </div>
            </section>

            <section className="overflow-hidden rounded-xl bg-white shadow-sm ring-1 ring-slate-200">
              <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="text-amber-600" size={18} />
                  <h3 className="font-semibold text-slate-900">Live Alerts</h3>
                </div>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                  {dashboard.alerts.length} active
                </span>
              </div>
              {dashboard.alerts.length === 0 ? (
                <p className="p-5 text-sm text-slate-500">
                  No active SOS, delay, accident, or failed payment alerts.
                </p>
              ) : (
                <ul className="max-h-[460px] divide-y divide-slate-100 overflow-y-auto">
                  {dashboard.alerts.map((alert) => (
                    <li className="space-y-1.5 p-4" key={alert.id}>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-slate-900">
                          {formatLabel(alert.alert_type)}
                        </span>
                        <StatusBadge status={alert.severity} />
                      </div>
                      <p className="text-xs text-slate-600">{alert.description}</p>
                      <p className="text-[11px] text-slate-400">
                        {alert.location_text || formatLabel(alert.service_type)} · {formatDate(alert.created_at)}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          {/* Live Active Trips Feed synced with Rider & Driver apps */}
          <section className="overflow-hidden rounded-xl bg-white shadow-sm ring-1 ring-slate-200">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <div className="flex items-center gap-2">
                <Navigation className="text-[#800000]" size={17} />
                <h3 className="font-semibold text-slate-900">
                  Live Active Trips ({mapData.activeTrips.length})
                </h3>
              </div>
              <span className="text-xs text-slate-500">Click any trip to focus on the live map</span>
            </div>
            {mapData.activeTrips.length === 0 ? (
              <p className="p-5 text-sm text-slate-500">
                No pending, accepted, or ongoing trips right now. New bookings from the Rider app appear here instantly.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-2.5">Trip</th>
                      <th className="px-4 py-2.5">Rider</th>
                      <th className="px-4 py-2.5">Driver</th>
                      <th className="px-4 py-2.5">Fare & Payment</th>
                      <th className="px-4 py-2.5">Status</th>
                      <th className="px-4 py-2.5">Map</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {mapData.activeTrips.map((trip) => (
                      <tr className="hover:bg-slate-50" key={trip.id}>
                        <td className="px-4 py-2.5">
                          <p className="font-semibold text-slate-900">{trip.pickup}</p>
                          <p className="text-slate-500">→ {trip.destination}</p>
                        </td>
                        <td className="px-4 py-2.5">
                          <p className="font-medium text-slate-900">{trip.riderName}</p>
                          <p className="text-slate-500">{trip.riderPhone || "N/A"}</p>
                        </td>
                        <td className="px-4 py-2.5">
                          <p className="font-medium text-slate-900">{trip.driverName}</p>
                          <p className="text-slate-500">{trip.driverPlate || "Awaiting driver"}</p>
                        </td>
                        <td className="px-4 py-2.5">
                          <p className="font-bold text-slate-900">{formatNaira(trip.fareNgn)}</p>
                          <p className="text-slate-500">{formatLabel(trip.paymentMethod)}</p>
                        </td>
                        <td className="px-4 py-2.5">
                          <StatusBadge status={trip.driverArrived && trip.status === "accepted" ? "arrived" : trip.status} />
                        </td>
                        <td className="px-4 py-2.5">
                          <button
                            className="rounded-md border border-slate-300 px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-100"
                            onClick={() => focusTripOnMap(trip)}
                            type="button"
                          >
                            Focus
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      ) : (
        <p className="rounded-xl bg-white p-8 text-center text-slate-500">Loading live metrics…</p>
      )}
    </div>
  );
}

import axios from "axios";
import { useCallback, useEffect, useState } from "react";
import { Circle, CircleMarker, MapContainer, Popup, TileLayer } from "react-leaflet";
import { AlertTriangle, Flame, MapPin } from "lucide-react";
import { InlineNotice, MetricCard, SectionHeader, StatusBadge } from "./shared";
import { formatDate, formatLabel, formatNaira, officeApi } from "./utils";

export default function OfficeOverview() {
  const [dashboard, setDashboard] = useState(null);
  const [mapData, setMapData] = useState({ fleet: [], heatZones: [] });
  const [showHeatmap, setShowHeatmap] = useState(true);
  const [fleetFilter, setFleetFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [dashRes, mapRes] = await Promise.all([
        axios.get(`${officeApi}/dashboard`),
        axios.get(`${officeApi}/map/live`),
      ]);
      setDashboard(dashRes.data.dashboard);
      setMapData({ fleet: mapRes.data.fleet || [], heatZones: mapRes.data.heatZones || [] });
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Could not load live operations dashboard.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filteredFleet = mapData.fleet.filter(
    (item) => fleetFilter === "all" || item.kind === fleetFilter
  );

  const markerColor = (kind) => {
    if (kind === "bike") return "#d97706";
    if (kind === "truck") return "#4f46e5";
    return "#059669";
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        loading={loading}
        onRefresh={loadData}
        subtitle="Real-time control centre across Passenger Rides, Bike Delivery, and Haulage."
        title="Live Operations Dashboard"
      />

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
              label="Ongoing Trips"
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
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
                <div className="flex items-center gap-2">
                  <MapPin className="text-[#800000]" size={18} />
                  <h3 className="font-semibold text-slate-900">Live Fleet & High-Demand Heat Map</h3>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium"
                    onChange={(e) => setFleetFilter(e.target.value)}
                    value={fleetFilter}
                  >
                    <option value="all">All Fleet ({mapData.fleet.length})</option>
                    <option value="car">Car Drivers</option>
                    <option value="bike">Bike Couriers</option>
                    <option value="truck">Haulage Trucks</option>
                  </select>
                  <button
                    className={`flex h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition ${
                      showHeatmap
                        ? "bg-red-50 text-[#800000] ring-1 ring-red-200"
                        : "border border-slate-300 bg-white text-slate-600"
                    }`}
                    onClick={() => setShowHeatmap((v) => !v)}
                    type="button"
                  >
                    <Flame size={14} />
                    Heat Map {showHeatmap ? "On" : "Off"}
                  </button>
                </div>
              </div>
              <div className="h-[420px] w-full">
                <MapContainer center={[6.5244, 3.3792]} className="h-full w-full" zoom={11}>
                  <TileLayer
                    attribution="&copy; OpenStreetMap contributors"
                    url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
                    maxZoom={19}
                  />
                  {showHeatmap &&
                    mapData.heatZones.map((zone) => (
                      <Circle
                        center={[zone.lat, zone.lng]}
                        key={zone.id}
                        pathOptions={{
                          color: zone.demandScore >= 80 ? "#dc2626" : "#f59e0b",
                          fillColor: zone.demandScore >= 80 ? "#ef4444" : "#f59e0b",
                          fillOpacity: 0.22,
                        }}
                        radius={Math.max(1500, zone.radiusKm * 220)}
                      >
                        <Popup>
                          <strong>{zone.zoneName}</strong> ({zone.city})<br />
                          Demand Score: {zone.demandScore}/100 · {formatLabel(zone.launchStatus)}
                        </Popup>
                      </Circle>
                    ))}
                  {filteredFleet.map((unit) => (
                    <CircleMarker
                      center={[unit.lat, unit.lng]}
                      key={unit.id}
                      pathOptions={{
                        color: "#ffffff",
                        weight: 2,
                        fillColor: markerColor(unit.kind),
                        fillOpacity: 0.95,
                      }}
                      radius={7}
                    >
                      <Popup>
                        <strong>{unit.name}</strong><br />
                        Type: {formatLabel(unit.kind)} · Plate: {unit.plate}<br />
                        Status: {formatLabel(unit.status)}
                      </Popup>
                    </CircleMarker>
                  ))}
                </MapContainer>
              </div>
              <div className="flex flex-wrap gap-4 border-t border-slate-100 px-5 py-2.5 text-xs text-slate-600">
                <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-emerald-600" /> Car Drivers</span>
                <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-amber-600" /> Bike Couriers</span>
                <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-indigo-600" /> Haulage Trucks</span>
                <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-red-500/60" /> High-Demand Zone</span>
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
                <ul className="max-h-[420px] divide-y divide-slate-100 overflow-y-auto">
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
        </>
      ) : (
        <p className="rounded-xl bg-white p-8 text-center text-slate-500">Loading live metrics…</p>
      )}
    </div>
  );
}

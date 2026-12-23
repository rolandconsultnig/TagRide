import { useEffect, useMemo } from "react";
import {
  Circle,
  CircleMarker,
  MapContainer,
  Polyline,
  TileLayer,
  Tooltip,
  useMap,
} from "react-leaflet";
import { Crosshair } from "lucide-react";
import "leaflet/dist/leaflet.css";

const BRAND = "#800000";

function MapLifecycle({ points, focusCenter }) {
  const map = useMap();
  const pointsKey = useMemo(() => JSON.stringify(points), [points]);
  const focusKey = useMemo(() => JSON.stringify(focusCenter || null), [focusCenter]);

  // Keep Leaflet tile layout crisp on mount and whenever parent layout resizes.
  useEffect(() => {
    const refreshSize = () => {
      try {
        map.invalidateSize({ animate: false });
      } catch {
        // ignore if map is unmounting
      }
    };

    refreshSize();
    const t1 = setTimeout(refreshSize, 150);
    const t2 = setTimeout(refreshSize, 500);

    const container = map.getContainer();
    let observer;
    if (typeof ResizeObserver !== "undefined" && container) {
      observer = new ResizeObserver(refreshSize);
      observer.observe(container);
    }

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      if (observer) observer.disconnect();
    };
  }, [map]);

  useEffect(() => {
    if (points.length === 1) {
      map.setView(points[0], 14, { animate: true });
    } else if (points.length > 1) {
      map.fitBounds(points, { padding: [56, 56], maxZoom: 15, animate: true });
    } else if (Array.isArray(focusCenter) && focusCenter.every(Number.isFinite)) {
      map.setView(focusCenter, 13, { animate: true });
    }
  }, [map, pointsKey, focusKey]);

  return null;
}

function OsmMap({
  markers = [],
  route = [],
  heatZones = [],
  showHeatMap = false,
  darkMode = false,
  center: explicitCenter = null,
  onRecenter = null,
  className = "w-full h-full",
}) {
  const validMarkers = useMemo(
    () =>
      markers.filter(
        (m) => Array.isArray(m?.position) && m.position.length === 2 && m.position.every(Number.isFinite)
      ),
    [markers]
  );

  const validRoute = useMemo(
    () =>
      route.filter(
        (p) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite)
      ),
    [route]
  );

  const points = useMemo(
    () => [...validMarkers.map((m) => m.position), ...validRoute],
    [validMarkers, validRoute]
  );

  const defaultCenter =
    (Array.isArray(explicitCenter) && explicitCenter.every(Number.isFinite) && explicitCenter) ||
    points[0] ||
    [6.5244, 3.3792]; // Lagos default

  const tileUrl = darkMode
    ? "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
    : "https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png";

  return (
    <div className={`relative isolate z-0 overflow-hidden bg-slate-200 ${className}`}>
      <MapContainer
        center={defaultCenter}
        zoom={13}
        scrollWheelZoom={true}
        zoomControl={true}
        className="w-full h-full"
        style={{ width: "100%", height: "100%" }}
      >
        <TileLayer
          url={tileUrl}
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>'
          maxZoom={19}
        />
        <MapLifecycle points={points} focusCenter={explicitCenter} />

        {showHeatMap &&
          heatZones.map((zone, idx) => (
            <Circle
              key={`heat-${zone.name || idx}`}
              center={[zone.lat, zone.lng]}
              radius={zone.radiusMeters || 1800}
              pathOptions={{
                color: zone.intensity >= 80 ? "#dc2626" : "#ea580c",
                fillColor: zone.intensity >= 80 ? "#ef4444" : "#f97316",
                fillOpacity: 0.24,
                weight: 1.5,
              }}
            >
              <Tooltip sticky>
                <span className="font-semibold">{zone.name}</span> — {zone.label || "High Demand"}
              </Tooltip>
            </Circle>
          ))}

        {validRoute.length > 1 && (
          <Polyline
            positions={validRoute}
            pathOptions={{ color: BRAND, weight: 5, opacity: 0.85 }}
          />
        )}

        {validMarkers.map((m, i) => (
          <CircleMarker
            key={`${m.position.join(",")}-${i}`}
            center={m.position}
            radius={m.radius || 10}
            pathOptions={{
              color: "#ffffff",
              weight: 3,
              fillColor: m.color || BRAND,
              fillOpacity: 1,
            }}
          >
            {m.label ? <Tooltip permanent={Boolean(m.permanent)} direction="top">{m.label}</Tooltip> : null}
          </CircleMarker>
        ))}
      </MapContainer>

      {onRecenter && (
        <button
          type="button"
          onClick={onRecenter}
          title="Recenter map on my location"
          className="absolute bottom-4 right-4 z-[450] flex h-11 w-11 items-center justify-center rounded-full bg-white text-slate-800 shadow-lg ring-1 ring-slate-200 transition hover:bg-slate-50 active:scale-95"
        >
          <Crosshair size={20} />
        </button>
      )}
    </div>
  );
}

export default OsmMap;

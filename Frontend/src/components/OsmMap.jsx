import { useEffect, useMemo, useRef, useState } from "react";
import {
  Circle,
  CircleMarker,
  MapContainer,
  Polyline,
  TileLayer,
  Tooltip,
  useMap,
} from "react-leaflet";
import { Crosshair, Layers } from "lucide-react";
import "leaflet/dist/leaflet.css";

const BRAND = "#800000";

// 100% free, zero-API-key, zero-payment map tile providers verified with full Lagos/Nigeria street coverage.
const TILE_PROVIDERS = {
  osm: {
    id: "osm",
    label: "Streets",
    url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    maxZoom: 19,
  },
  arcgis: {
    id: "arcgis",
    label: "Pro Map",
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}",
    attribution: "Tiles &copy; Esri &mdash; Source: Esri, HERE, Garmin, OpenStreetMap contributors",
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

const PROVIDER_ORDER = ["osm", "arcgis", "satellite"];

function MapLifecycle({ points, focusCenter }) {
  const map = useMap();
  const pointsKey = useMemo(() => JSON.stringify(points), [points]);
  const focusKey = useMemo(() => JSON.stringify(focusCenter || null), [focusCenter]);

  useEffect(() => {
    const refreshSize = () => {
      try {
        map.invalidateSize({ animate: false });
      } catch {
        // ignore if map is unmounting
      }
    };

    refreshSize();
    const t1 = setTimeout(refreshSize, 120);
    const t2 = setTimeout(refreshSize, 450);
    const t3 = setTimeout(refreshSize, 1000);

    const container = map.getContainer();
    let observer;
    if (typeof ResizeObserver !== "undefined" && container) {
      observer = new ResizeObserver(refreshSize);
      observer.observe(container);
    }

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
      if (observer) observer.disconnect();
    };
  }, [map]);

  useEffect(() => {
    if (points.length === 1) {
      map.setView(points[0], 14, { animate: true });
    } else if (points.length > 1) {
      map.fitBounds(points, { padding: [56, 56], maxZoom: 16, animate: true });
    } else if (Array.isArray(focusCenter) && focusCenter.every(Number.isFinite)) {
      map.setView(focusCenter, 14, { animate: true });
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
  const [providerKey, setProviderKey] = useState("osm");
  const errorCountRef = useRef(0);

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

  const activeProvider = TILE_PROVIDERS[providerKey] || TILE_PROVIDERS.osm;

  const handleTileError = () => {
    errorCountRef.current += 1;
    // Automatically fail over to the next free no-API-key provider if tiles fail to load
    if (errorCountRef.current >= 3) {
      errorCountRef.current = 0;
      setProviderKey((prev) => (prev === "osm" ? "arcgis" : prev === "arcgis" ? "satellite" : "osm"));
    }
  };

  const cycleProvider = () => {
    errorCountRef.current = 0;
    setProviderKey((prev) => {
      const idx = PROVIDER_ORDER.indexOf(prev);
      return PROVIDER_ORDER[(idx + 1) % PROVIDER_ORDER.length];
    });
  };

  const hasExplicitPosition = /\b(absolute|fixed|sticky)\b/.test(className);
  const positionClass = hasExplicitPosition ? "" : "relative";
  const applyDarkFilter = darkMode && providerKey !== "satellite";

  return (
    <div
      className={`${positionClass} isolate z-0 overflow-hidden bg-slate-200 ${
        applyDarkFilter ? "tagride-map-dark" : ""
      } ${className}`}
      style={hasExplicitPosition ? undefined : { minHeight: "340px" }}
    >
      <MapContainer
        center={defaultCenter}
        zoom={13}
        scrollWheelZoom={true}
        zoomControl={true}
        className="w-full h-full"
        style={{ width: "100%", height: "100%" }}
      >
        <TileLayer
          key={activeProvider.id}
          url={activeProvider.url}
          attribution={activeProvider.attribution}
          maxZoom={activeProvider.maxZoom}
          crossOrigin="anonymous"
          eventHandlers={{
            tileerror: handleTileError,
          }}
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
          <>
            <Polyline
              positions={validRoute}
              pathOptions={{ color: "#ffffff", weight: 9, opacity: 0.92 }}
            />
            <Polyline
              positions={validRoute}
              pathOptions={{ color: BRAND, weight: 5, opacity: 0.95 }}
            />
          </>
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

      {/* Free Zero-API-Key Map Layer Switcher */}
      <div className="absolute top-3 right-3 z-[450] flex items-center gap-1 rounded-full bg-white/95 p-1 shadow-lg ring-1 ring-slate-200 backdrop-blur">
        <button
          type="button"
          onClick={cycleProvider}
          title="Switch map layer (Streets, Pro Map, Satellite)"
          className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold text-slate-800 transition hover:bg-slate-100"
        >
          <Layers size={14} className="text-[#800000]" />
          <span>{activeProvider.label}</span>
        </button>
      </div>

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

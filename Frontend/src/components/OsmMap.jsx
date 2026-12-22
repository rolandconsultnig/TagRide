import { useEffect } from "react";
import {
  CircleMarker,
  MapContainer,
  Polyline,
  TileLayer,
  Tooltip,
  useMap,
} from "react-leaflet";
import "leaflet/dist/leaflet.css";

const BRAND = "#800000";

function MapController({ points }) {
  const map = useMap();
  useEffect(() => {
    if (!points.length) return;
    if (points.length === 1) {
      map.setView(points[0], 14);
    } else {
      map.fitBounds(points, { padding: [48, 48] });
    }
  }, [map, JSON.stringify(points)]);
  return null;
}

function OsmMap({
  markers = [],
  route = [],
  className = "absolute inset-0 w-full h-full z-0",
}) {
  const validMarkers = markers.filter(
    (m) => Array.isArray(m.position) && m.position.every(Number.isFinite)
  );
  const validRoute = route.filter(
    (p) => Array.isArray(p) && p.every(Number.isFinite)
  );
  const points = [...validMarkers.map((m) => m.position), ...validRoute];
  const center = points[0] || [6.5244, 3.3792];

  return (
    <MapContainer
      center={center}
      zoom={13}
      scrollWheelZoom={true}
      className={className}
    >
      <TileLayer
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
      />
      <MapController points={points} />
      {validMarkers.map((m, i) => (
        <CircleMarker
          key={`${m.position.join(",")}-${i}`}
          center={m.position}
          radius={9}
          pathOptions={{
            color: m.color || BRAND,
            fillColor: m.color || BRAND,
            fillOpacity: 1,
          }}
        >
          {m.label ? <Tooltip>{m.label}</Tooltip> : null}
        </CircleMarker>
      ))}
      {validRoute.length > 1 && (
        <Polyline
          positions={validRoute}
          pathOptions={{ color: BRAND, weight: 4, opacity: 0.8 }}
        />
      )}
    </MapContainer>
  );
}

export default OsmMap;

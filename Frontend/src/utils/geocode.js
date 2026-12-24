import axios from "axios";

const cache = new Map();

// Free, zero-API-key client-side geocoder with Nigeria-biased multi-provider fallback:
// Direct coordinates -> Photon (Komoot/OSM) -> Esri/ArcGIS World Geocoder -> Nominatim
async function geocodeAddress(address) {
  if (!address || String(address).trim().length < 2) return null;
  const raw = String(address).trim();

  const coordMatch = raw.match(/(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)/);
  if (coordMatch) {
    const lat = parseFloat(coordMatch[1]);
    const lng = parseFloat(coordMatch[2]);
    if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
      return [lat, lng];
    }
  }

  const key = raw.toLowerCase();
  if (cache.has(key)) return cache.get(key);

  // 1. Photon (OSM fuzzy search biased toward Lagos/Nigeria)
  try {
    const res = await axios.get("https://photon.komoot.io/api/", {
      params: { q: raw, lat: 6.5244, lon: 3.3792, limit: 3 },
      timeout: 6000,
    });
    const features = Array.isArray(res.data?.features) ? res.data.features : [];
    const hit =
      features.find((f) => String(f?.properties?.countrycode || "").toUpperCase() === "NG") ||
      features[0];
    if (hit?.geometry?.coordinates?.length >= 2) {
      const point = [Number(hit.geometry.coordinates[1]), Number(hit.geometry.coordinates[0])];
      cache.set(key, point);
      return point;
    }
  } catch {
    // fall through to ArcGIS
  }

  // 2. Esri / ArcGIS World Geocoder (free public endpoint, strong Nigeria coverage)
  try {
    const res = await axios.get(
      "https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/findAddressCandidates",
      {
        params: { f: "json", SingleLine: raw, sourceCountry: "NGA", maxLocations: 1 },
        timeout: 6000,
      }
    );
    const cand = res.data?.candidates?.[0];
    if (cand?.location && Number.isFinite(cand.location.y) && Number.isFinite(cand.location.x)) {
      const point = [Number(cand.location.y), Number(cand.location.x)];
      cache.set(key, point);
      return point;
    }
  } catch {
    // fall through to Nominatim
  }

  // 3. OpenStreetMap Nominatim fallback
  try {
    const res = await axios.get("https://nominatim.openstreetmap.org/search", {
      params: { format: "json", q: raw, countrycodes: "ng", limit: 1 },
      timeout: 6000,
    });
    const hit = res.data?.[0];
    if (hit?.lat && hit?.lon) {
      const point = [parseFloat(hit.lat), parseFloat(hit.lon)];
      cache.set(key, point);
      return point;
    }
  } catch (error) {
    console.error("Geocoding failed:", error);
  }

  return null;
}

export { geocodeAddress };

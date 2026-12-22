import axios from "axios";

const cache = new Map();

// Client-side geocoding via OpenStreetMap Nominatim.
// Nominatim usage policy: https://operations.osmfoundation.org/policies/nominatim/
async function geocodeAddress(address) {
  if (!address || address.trim().length < 3) return null;
  const key = address.trim().toLowerCase();
  if (cache.has(key)) return cache.get(key);

  try {
    const response = await axios.get("https://nominatim.openstreetmap.org/search", {
      params: { format: "json", q: address, limit: 1 },
    });
    const hit = response.data[0];
    if (!hit) {
      cache.set(key, null);
      return null;
    }
    const point = [parseFloat(hit.lat), parseFloat(hit.lon)];
    cache.set(key, point);
    return point;
  } catch (error) {
    console.error("Geocoding failed:", error);
    return null;
  }
}

export { geocodeAddress };

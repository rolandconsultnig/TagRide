const axios = require("axios");
const { findNearbyDrivers } = require("../repositories/accounts.repository");

// OpenStreetMap-based geocoding and routing.
// Nominatim usage policy: https://operations.osmfoundation.org/policies/nominatim/
// Primary OSRM demo: https://router.project-osrm.org; fallback: FOSSGIS public instance.
const NOMINATIM_BASE_URL =
  process.env.NOMINATIM_BASE_URL || "https://nominatim.openstreetmap.org";
const OSRM_BASE_URL =
  process.env.OSRM_BASE_URL || "https://router.project-osrm.org";
const OSRM_FALLBACK_BASE_URL =
  process.env.OSRM_FALLBACK_BASE_URL || "https://routing.openstreetmap.de/routed-car";
const USER_AGENT = process.env.OSM_USER_AGENT || "TagRide/1.0 (local dev)";

const http = axios.create({
  timeout: 12000,
  headers: { "User-Agent": USER_AGENT },
  validateStatus: (status) => status >= 200 && status < 300,
});

async function routeVia(baseUrl, coordinates) {
  const response = await http.get(`${baseUrl}/route/v1/driving/${coordinates}`, {
    // Full geometry as an encoded polyline so clients can draw the real road
    // trajectory instead of a straight line between pickup and drop-off.
    params: {
      overview: "full",
      geometries: "polyline",
      alternatives: "false",
    },
  });
  const route = response.data.routes && response.data.routes[0];
  if (!route) {
    throw new Error("No routes found");
  }
  return route;
}

// Nominatim asks for at most ~1 request/second, and fares re-geocode the same
// addresses constantly, so cache results briefly to stay well inside policy.
const GEOCODE_TTL_MS = 10 * 60 * 1000;
const GEOCODE_CACHE_LIMIT = 500;
const geocodeCache = new Map();

function cacheGeocode(key, value) {
  if (geocodeCache.size >= GEOCODE_CACHE_LIMIT) {
    geocodeCache.delete(geocodeCache.keys().next().value);
  }
  geocodeCache.set(key, { value, expiresAt: Date.now() + GEOCODE_TTL_MS });
}

async function geocode(address) {
  const coordMatch = address.match(/(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)/);
  if (coordMatch) {
    const lat = parseFloat(coordMatch[1]);
    const lon = parseFloat(coordMatch[2]);
    if (Math.abs(lat) <= 90 && Math.abs(lon) <= 180) {
      return { lat, lon };
    }
  }

  const key = address.trim().toLowerCase();
  const cached = geocodeCache.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  const response = await http.get(`${NOMINATIM_BASE_URL}/search`, {
    params: { format: "json", q: address, limit: 1 },
  });
  const hit = response.data[0];
  if (!hit) {
    throw new Error("Unable to fetch coordinates");
  }
  const coordinates = { lat: parseFloat(hit.lat), lon: parseFloat(hit.lon) };
  cacheGeocode(key, coordinates);
  return coordinates;
}

module.exports.getAddressCoordinate = async (address) => {
  if (!address) {
    throw new Error("Address is required");
  }
  try {
    const { lat, lon } = await geocode(address);
    return { ltd: lat, lng: lon };
  } catch (error) {
    console.error(error);
    throw error;
  }
};

module.exports.getDistanceTime = async (origin, destination) => {
  if (!origin || !destination) {
    throw new Error("Origin and destination are required");
  }

  try {
    const [from, to] = await Promise.all([geocode(origin), geocode(destination)]);
    const coordinates = `${from.lon},${from.lat};${to.lon},${to.lat}`;

    let route;
    try {
      route = await routeVia(OSRM_BASE_URL, coordinates);
    } catch (primaryError) {
      console.warn(`Primary OSRM failed (${primaryError.message}); trying fallback`);
      route = await routeVia(OSRM_FALLBACK_BASE_URL, coordinates);
    }

    // Match the shape the rest of the backend expects (meters / seconds).
    return {
      distance: { value: Math.round(route.distance) },
      duration: { value: Math.round(route.duration) },
      polyline: typeof route.geometry === "string" ? route.geometry : null,
    };
  } catch (error) {
    console.error(error);
    throw error;
  }
};

module.exports.getAutoCompleteSuggestions = async (input) => {
  if (!input) {
    throw new Error("query is required");
  }

  try {
    const response = await http.get(`${NOMINATIM_BASE_URL}/search`, {
      params: { format: "json", q: input, limit: 5 },
    });
    return response.data.map((place) => place.display_name).filter(Boolean);
  } catch (err) {
    console.log(err.message);
    throw err;
  }
};

module.exports.getDriversInTheRadius = async (ltd, lng, radius, vehicleType) => {
  return findNearbyDrivers({
    latitude: ltd,
    longitude: lng,
    radiusKm: radius,
    vehicleType,
  });
};

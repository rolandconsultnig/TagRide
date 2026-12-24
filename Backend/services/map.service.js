const axios = require("axios");
const { findNearbyDrivers } = require("../repositories/accounts.repository");

// 100% Free, Zero-API-Key, Zero-Payment Geocoding & Routing Stack:
// - Geocoding: Coordinate parse -> Nigeria Hub Shorthands -> Nominatim (OSM) -> Photon (Komoot) -> Esri/ArcGIS World Geocoder
// - Routing: Primary OSRM -> FOSSGIS OSRM -> Haversine safe fallback
const NOMINATIM_BASE_URL =
  process.env.NOMINATIM_BASE_URL || "https://nominatim.openstreetmap.org";
const PHOTON_BASE_URL =
  process.env.PHOTON_BASE_URL || "https://photon.komoot.io";
const ARCGIS_GEOCODE_URL =
  process.env.ARCGIS_GEOCODE_URL ||
  "https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/findAddressCandidates";
const ARCGIS_SUGGEST_URL =
  process.env.ARCGIS_SUGGEST_URL ||
  "https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/suggest";
const ARCGIS_REVERSE_URL =
  process.env.ARCGIS_REVERSE_URL ||
  "https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/reverseGeocode";
const OSRM_BASE_URL =
  process.env.OSRM_BASE_URL || "https://router.project-osrm.org";
const OSRM_FALLBACK_BASE_URL =
  process.env.OSRM_FALLBACK_BASE_URL || "https://routing.openstreetmap.de/routed-car";
const USER_AGENT = process.env.OSM_USER_AGENT || "TagRide/1.3 (https://tagride.online)";

const http = axios.create({
  timeout: 10000,
  headers: { "User-Agent": USER_AGENT },
  validateStatus: (status) => status >= 200 && status < 300,
});

// High-frequency Nigerian abbreviations & hubs that strict OSM queries often miss
const NIGERIA_LANDMARKS = [
  { aliases: ["vi", "vi lagos", "victoria island", "victoria island lagos"], label: "Victoria Island, Lagos, Nigeria", lat: 6.4281, lon: 3.4219 },
  { aliases: ["lekki", "lekki phase 1", "lekki phase one", "lekki 1", "lekki lagos"], label: "Lekki Phase 1, Lagos, Nigeria", lat: 6.4474, lon: 3.4723 },
  { aliases: ["lekki phase 2", "lekki 2"], label: "Lekki Phase 2, Lagos, Nigeria", lat: 6.4412, lon: 3.5326 },
  { aliases: ["ikoyi", "ikoyi lagos"], label: "Ikoyi, Lagos, Nigeria", lat: 6.4549, lon: 3.4346 },
  { aliases: ["banana island", "banana island lagos"], label: "Banana Island, Ikoyi, Lagos, Nigeria", lat: 6.4647, lon: 3.4526 },
  { aliases: ["ikeja", "ikeja lagos"], label: "Ikeja, Lagos, Nigeria", lat: 6.5958, lon: 3.3371 },
  { aliases: ["ikeja gra", "gra ikeja"], label: "Ikeja GRA, Lagos, Nigeria", lat: 6.5818, lon: 3.3461 },
  { aliases: ["ikeja city mall", "icm", "alausa"], label: "Ikeja City Mall, Alausa, Lagos, Nigeria", lat: 6.6144, lon: 3.3578 },
  { aliases: ["mmia", "mm2", "lagos airport", "murtala muhammed airport", "murtala muhammed international airport"], label: "Murtala Muhammed International Airport, Ikeja, Lagos, Nigeria", lat: 6.5774, lon: 3.3212 },
  { aliases: ["yaba", "yaba lagos"], label: "Yaba, Lagos, Nigeria", lat: 6.5095, lon: 3.3711 },
  { aliases: ["surulere", "surulere lagos"], label: "Surulere, Lagos, Nigeria", lat: 6.4972, lon: 3.3568 },
  { aliases: ["ajah", "ajah lagos"], label: "Ajah, Lagos, Nigeria", lat: 6.4698, lon: 3.5852 },
  { aliases: ["sangotedo", "shoprite sangotedo", "novare mall sangotedo"], label: "Sangotedo, Eti-Osa, Lagos, Nigeria", lat: 6.471, lon: 3.6356 },
  { aliases: ["vgc", "victoria garden city"], label: "Victoria Garden City (VGC), Lagos, Nigeria", lat: 6.4658, lon: 3.5535 },
  { aliases: ["chevron", "chevron drive", "chevron lekki"], label: "Chevron Drive, Lekki, Lagos, Nigeria", lat: 6.4414, lon: 3.5398 },
  { aliases: ["cms", "cms lagos", "marina", "marina lagos"], label: "CMS / Marina, Lagos Island, Nigeria", lat: 6.4531, lon: 3.3958 },
  { aliases: ["berger", "ojodu berger", "ojodu"], label: "Ojodu Berger, Lagos, Nigeria", lat: 6.6476, lon: 3.3738 },
  { aliases: ["oshodi", "oshodi lagos"], label: "Oshodi, Lagos, Nigeria", lat: 6.5569, lon: 3.3489 },
  { aliases: ["festac", "festac town"], label: "Festac Town, Lagos, Nigeria", lat: 6.4664, lon: 3.2835 },
  { aliases: ["maryland", "maryland lagos", "maryland mall"], label: "Maryland, Lagos, Nigeria", lat: 6.5736, lon: 3.3686 },
  { aliases: ["gbagada", "gbagada lagos"], label: "Gbagada, Lagos, Nigeria", lat: 6.5538, lon: 3.3869 },
  { aliases: ["ogba", "ogba lagos"], label: "Ogba, Ikeja, Lagos, Nigeria", lat: 6.6327, lon: 3.3378 },
  { aliases: ["apapa", "apapa lagos"], label: "Apapa, Lagos, Nigeria", lat: 6.4488, lon: 3.359 },
  { aliases: ["wuse", "wuse 2", "wuse ii", "wuse abuja"], label: "Wuse 2, Abuja, Nigeria", lat: 9.0765, lon: 7.476 },
  { aliases: ["maitama", "maitama abuja"], label: "Maitama, Abuja, Nigeria", lat: 9.0882, lon: 7.4934 },
  { aliases: ["garki", "garki abuja", "garki area 11", "area 11 abuja"], label: "Garki, Abuja, Nigeria", lat: 9.0331, lon: 7.4898 },
  { aliases: ["gwarinpa", "gwarinpa abuja"], label: "Gwarinpa, Abuja, Nigeria", lat: 9.1099, lon: 7.4042 },
  { aliases: ["asokoro", "asokoro abuja"], label: "Asokoro, Abuja, Nigeria", lat: 9.0479, lon: 7.5155 },
  { aliases: ["jabi", "jabi abuja", "jabi lake mall"], label: "Jabi Lake Mall, Jabi, Abuja, Nigeria", lat: 9.0766, lon: 7.4252 },
  { aliases: ["utako", "utako abuja", "utako market"], label: "Utako, Abuja, Nigeria", lat: 9.0663, lon: 7.4426 },
  { aliases: ["dakibiu", "dakibiyu", "dakibiu abuja"], label: "Dakibiu, Abuja, Nigeria", lat: 9.0600, lon: 7.4296 },
  { aliases: ["wuye", "wuye abuja"], label: "Wuye, Abuja, Nigeria", lat: 9.0569, lon: 7.4437 },
  { aliases: ["life camp", "lifecamp", "life camp abuja"], label: "Life Camp, Abuja, Nigeria", lat: 9.0792, lon: 7.3948 },
  { aliases: ["mabushi", "mabushi abuja"], label: "Mabushi, Abuja, Nigeria", lat: 9.0798, lon: 7.4520 },
  { aliases: ["jahi", "jahi abuja"], label: "Jahi, Abuja, Nigeria", lat: 9.0928, lon: 7.4419 },
  { aliases: ["kado", "kado estate", "kado abuja"], label: "Kado, Abuja, Nigeria", lat: 9.0870, lon: 7.4193 },
  { aliases: ["katampe", "katampe extension", "katampe abuja"], label: "Katampe, Abuja, Nigeria", lat: 9.1066, lon: 7.4660 },
  { aliases: ["cbd", "central business district", "central area abuja"], label: "Central Business District, Abuja, Nigeria", lat: 9.0579, lon: 7.4951 },
  { aliases: ["apo", "apo legislative quarters", "apo abuja"], label: "Apo, Abuja, Nigeria", lat: 8.9946, lon: 7.4981 },
  { aliases: ["gudu", "gudu abuja"], label: "Gudu, Abuja, Nigeria", lat: 9.0079, lon: 7.4744 },
  { aliases: ["lokogoma", "lokogoma abuja"], label: "Lokogoma, Abuja, Nigeria", lat: 8.9794, lon: 7.4488 },
  { aliases: ["lugbe", "lugbe abuja"], label: "Lugbe, Abuja, Nigeria", lat: 8.9866, lon: 7.3728 },
  { aliases: ["kubwa", "kubwa abuja"], label: "Kubwa, Abuja, Nigeria", lat: 9.1538, lon: 7.3220 },
  { aliases: ["abuja airport", "nnamdi azikiwe airport"], label: "Nnamdi Azikiwe International Airport, Abuja, Nigeria", lat: 9.0068, lon: 7.2632 },
  { aliases: ["port harcourt", "ph", "gra port harcourt"], label: "Port Harcourt, Rivers, Nigeria", lat: 4.8156, lon: 7.0498 },
  { aliases: ["ibadan", "bodija ibadan"], label: "Ibadan, Oyo, Nigeria", lat: 7.3775, lon: 3.947 },
  { aliases: ["kano", "kano nigeria"], label: "Kano, Nigeria", lat: 12.0022, lon: 8.592 },
];

const LANDMARK_INDEX = new Map();
for (const entry of NIGERIA_LANDMARKS) {
  for (const alias of entry.aliases) {
    LANDMARK_INDEX.set(alias, { lat: entry.lat, lon: entry.lon, label: entry.label });
  }
}

function normalizeQuery(str) {
  return String(str || "")
    .trim()
    .toLowerCase()
    .replace(/[,.;]+/g, " ")
    .replace(/\s+/g, " ");
}

function haversineMeters(from, to) {
  const R = 6371000;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(to.lat - from.lat);
  const dLon = toRad(to.lon - from.lon);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(from.lat)) * Math.cos(toRad(to.lat)) * Math.sin(dLon / 2) ** 2;
  return Math.max(0, Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))));
}

function encodeSimplePolyline(points) {
  let lastLat = 0;
  let lastLng = 0;
  let out = "";
  const encodeSigned = (val) => {
    let v = val < 0 ? ~(val << 1) : val << 1;
    let chunk = "";
    while (v >= 0x20) {
      chunk += String.fromCharCode((0x20 | (v & 0x1f)) + 63);
      v >>= 5;
    }
    chunk += String.fromCharCode(v + 63);
    return chunk;
  };
  for (const pt of points) {
    const lat = Math.round(pt.lat * 1e5);
    const lng = Math.round(pt.lon * 1e5);
    out += encodeSigned(lat - lastLat) + encodeSigned(lng - lastLng);
    lastLat = lat;
    lastLng = lng;
  }
  return out;
}

async function routeVia(baseUrl, coordinates, { includeSteps = false } = {}) {
  const response = await http.get(`${baseUrl}/route/v1/driving/${coordinates}`, {
    params: {
      overview: "full",
      geometries: "polyline",
      alternatives: "false",
      steps: includeSteps ? "true" : "false",
    },
  });
  const route = response.data.routes && response.data.routes[0];
  if (!route) {
    throw new Error("No routes found");
  }
  return route;
}

function formatManeuverInstruction(step) {
  const type = step?.maneuver?.type || "continue";
  const modifier = step?.maneuver?.modifier || "";
  const road = step?.name ? step.name.trim() : "";
  const onto = road ? ` onto ${road}` : "";
  const on = road ? ` on ${road}` : "";

  switch (type) {
    case "depart":
      return road ? `Head ${modifier || "forward"} on ${road}` : "Start driving along the highlighted route";
    case "arrive":
      return modifier ? `Arrive at your destination on the ${modifier}` : "You have arrived at your destination";
    case "roundabout":
    case "rotary": {
      const exitNum = step?.maneuver?.exit;
      const exitText = exitNum ? `take exit ${exitNum}` : "exit the roundabout";
      return `Enter the roundabout and ${exitText}${onto}`;
    }
    case "merge":
      return `Merge ${modifier || "ahead"}${onto}`;
    case "fork":
      return `Keep ${modifier || "straight"} at the fork${onto}`;
    case "on ramp":
    case "off ramp":
      return `Take the ${modifier ? `${modifier} ` : ""}ramp${onto}`;
    case "end of road":
      return `At the end of the road, turn ${modifier || "ahead"}${onto}`;
    case "turn":
    case "new name":
    case "continue":
    default:
      if (modifier === "uturn") return `Make a U-turn${onto}`;
      if (modifier === "straight" || !modifier) return `Continue straight${on}`;
      return `Turn ${modifier}${onto}`;
  }
}

const GEOCODE_TTL_MS = 10 * 60 * 1000;
const GEOCODE_CACHE_LIMIT = 500;
const geocodeCache = new Map();

function cacheGeocode(key, value) {
  if (geocodeCache.size >= GEOCODE_CACHE_LIMIT) {
    geocodeCache.delete(geocodeCache.keys().next().value);
  }
  geocodeCache.set(key, { value, expiresAt: Date.now() + GEOCODE_TTL_MS });
}

async function geocodeViaNominatim(query, { restrictNigeria = true } = {}) {
  try {
    const params = { format: "json", q: query, limit: 1 };
    if (restrictNigeria) params.countrycodes = "ng";
    const response = await http.get(`${NOMINATIM_BASE_URL}/search`, { params });
    const hit = Array.isArray(response.data) ? response.data[0] : null;
    if (hit && hit.lat && hit.lon) {
      return { lat: parseFloat(hit.lat), lon: parseFloat(hit.lon) };
    }
  } catch (err) {
    console.warn(`Nominatim geocode failed for "${query}": ${err.message}`);
  }
  return null;
}

async function geocodeViaPhoton(query) {
  try {
    const response = await http.get(`${PHOTON_BASE_URL}/api/`, {
      params: { q: query, lat: 6.5244, lon: 3.3792, limit: 3 },
    });
    const features = Array.isArray(response.data?.features) ? response.data.features : [];
    // Prefer a Nigerian result when multiple exist
    const ngHit =
      features.find((f) => String(f?.properties?.countrycode || "").toUpperCase() === "NG") ||
      features[0];
    const coords = ngHit?.geometry?.coordinates;
    if (Array.isArray(coords) && coords.length >= 2) {
      return { lat: Number(coords[1]), lon: Number(coords[0]) };
    }
  } catch (err) {
    console.warn(`Photon geocode failed for "${query}": ${err.message}`);
  }
  return null;
}

async function geocodeViaArcGIS(query, { restrictNigeria = true } = {}) {
  try {
    const params = {
      f: "json",
      SingleLine: query,
      maxLocations: 1,
    };
    if (restrictNigeria) params.sourceCountry = "NGA";
    const response = await http.get(ARCGIS_GEOCODE_URL, { params });
    const cand = response.data?.candidates?.[0];
    if (cand?.location && Number.isFinite(cand.location.y) && Number.isFinite(cand.location.x)) {
      return { lat: Number(cand.location.y), lon: Number(cand.location.x) };
    }
  } catch (err) {
    console.warn(`ArcGIS geocode failed for "${query}": ${err.message}`);
  }
  return null;
}

async function geocode(address) {
  const raw = String(address || "").trim();
  if (!raw) {
    throw new Error("Unable to fetch coordinates");
  }

  // 1. Direct coordinates (e.g. "Current location (6.5244, 3.3792)" or "6.5244, 3.3792")
  const coordMatch = raw.match(/(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)/);
  if (coordMatch) {
    const lat = parseFloat(coordMatch[1]);
    const lon = parseFloat(coordMatch[2]);
    if (Math.abs(lat) <= 90 && Math.abs(lon) <= 180) {
      return { lat, lon };
    }
  }

  const key = raw.toLowerCase();
  const cached = geocodeCache.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  // 2. Instant match for common Nigerian hubs & shorthand names
  const normalized = normalizeQuery(raw);
  const landmarkHit = LANDMARK_INDEX.get(normalized);
  if (landmarkHit) {
    const coords = { lat: landmarkHit.lat, lon: landmarkHit.lon };
    cacheGeocode(key, coords);
    return coords;
  }

  // 3. Try Nigeria-biased free geocoders in order: Photon + ArcGIS + Nominatim
  const candidateQueries = [raw];
  const commaParts = raw.split(",").map((p) => p.trim()).filter(Boolean);
  if (commaParts.length >= 2) {
    candidateQueries.push(commaParts.slice(1).join(", "));
  }
  if (!/nigeria/i.test(raw)) {
    candidateQueries.push(`${raw}, Nigeria`);
  }

  for (const q of candidateQueries) {
    // Run ArcGIS (NGA) and Photon in parallel first — fast and tolerant of Nigerian addresses
    const [arcgisHit, photonHit] = await Promise.all([
      geocodeViaArcGIS(q, { restrictNigeria: true }),
      geocodeViaPhoton(q),
    ]);
    const best = arcgisHit || photonHit;
    if (best) {
      cacheGeocode(key, best);
      return best;
    }

    const nominatimNg = await geocodeViaNominatim(q, { restrictNigeria: true });
    if (nominatimNg) {
      cacheGeocode(key, nominatimNg);
      return nominatimNg;
    }
  }

  // 4. Global fallback (non-Nigeria addresses)
  const [globalNominatim, globalArcgis] = await Promise.all([
    geocodeViaNominatim(raw, { restrictNigeria: false }),
    geocodeViaArcGIS(raw, { restrictNigeria: false }),
  ]);
  const fallbackHit = globalNominatim || globalArcgis;
  if (fallbackHit) {
    cacheGeocode(key, fallbackHit);
    return fallbackHit;
  }

  throw new Error("Unable to fetch coordinates");
}

function formatPhotonLabel(feature) {
  const p = feature?.properties || {};
  return [p.name, p.street, p.district || p.suburb, p.city || p.county, p.state, p.country]
    .filter(Boolean)
    .filter((v, idx, arr) => arr.indexOf(v) === idx)
    .join(", ");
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
    const directMeters = haversineMeters(from, to);

    // Side-by-side / same-compound precision: do not let OSRM snap off-road pins to a 250m+ road loop.
    if (directMeters <= 45) {
      return {
        distance: { value: directMeters },
        duration: { value: Math.max(0, Math.round(directMeters / 1.4)) },
        polyline: encodeSimplePolyline([from, to]),
      };
    }

    const coordinates = `${from.lon},${from.lat};${to.lon},${to.lat}`;

    let route = null;
    try {
      route = await routeVia(OSRM_BASE_URL, coordinates);
    } catch (primaryError) {
      console.warn(`Primary OSRM failed (${primaryError.message}); trying fallback`);
      try {
        route = await routeVia(OSRM_FALLBACK_BASE_URL, coordinates);
      } catch (fallbackError) {
        console.warn(`Fallback OSRM failed (${fallbackError.message}); using Haversine estimate`);
      }
    }

    if (route) {
      const routeDist = Math.round(route.distance);
      // Guard against OSRM U-turn detours when pins are closely adjacent (<180m)
      if (directMeters <= 180 && routeDist > Math.max(180, directMeters * 2.8)) {
        return {
          distance: { value: directMeters },
          duration: { value: Math.max(10, Math.round(directMeters / 1.4)) },
          polyline: encodeSimplePolyline([from, to]),
        };
      }
      return {
        distance: { value: routeDist },
        duration: { value: Math.round(route.duration) },
        polyline: typeof route.geometry === "string" ? route.geometry : null,
      };
    }

    const estDistance = directMeters <= 150 ? directMeters : Math.round(directMeters * 1.25);
    const estDuration = Math.max(30, Math.round(estDistance / 7.5)); // ~27 km/h city average
    return {
      distance: { value: estDistance },
      duration: { value: estDuration },
      polyline: encodeSimplePolyline([from, to]),
    };
  } catch (error) {
    console.error(error);
    throw error;
  }
};

module.exports.reverseGeocode = async (lat, lng) => {
  const numLat = Number(lat);
  const numLng = Number(lng);
  if (!Number.isFinite(numLat) || !Number.isFinite(numLng) || Math.abs(numLat) > 90 || Math.abs(numLng) > 180) {
    throw new Error("Valid lat and lng coordinates are required");
  }

  const key = `rev:${numLat.toFixed(4)},${numLng.toFixed(4)}`;
  const cached = geocodeCache.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  const [arcRes, nomRes, phoRes] = await Promise.allSettled([
    http.get(ARCGIS_REVERSE_URL, {
      params: { f: "json", location: `${numLng},${numLat}` },
    }),
    http.get(`${NOMINATIM_BASE_URL}/reverse`, {
      params: { format: "json", lat: numLat, lon: numLng, zoom: 18, addressdetails: 1 },
    }),
    http.get(`${PHOTON_BASE_URL}/reverse`, {
      params: { lat: numLat, lon: numLng, limit: 1 },
    }),
  ]);

  let address = "";

  if (arcRes.status === "fulfilled" && arcRes.value.data?.address) {
    const a = arcRes.value.data.address;
    const parts = [a.PlaceName || a.Address || a.ShortLabel, a.Neighborhood || a.District, a.City || a.Subregion, a.Region]
      .map((s) => String(s || "").trim())
      .filter(Boolean)
      .filter((v, idx, arr) => arr.findIndex((x) => x.toLowerCase() === v.toLowerCase()) === idx);
    address = parts.slice(0, 3).join(", ") || String(a.Match_addr || "").replace(/,\s*NGA$/i, "").trim();
  }

  if (!address && nomRes.status === "fulfilled" && nomRes.value.data) {
    const d = nomRes.value.data;
    const a = d.address || {};
    const parts = [
      a.amenity || a.building || a.road || a.neighbourhood || a.suburb,
      a.suburb || a.city_district || a.town || a.city,
      a.state,
    ]
      .map((s) => String(s || "").trim())
      .filter(Boolean)
      .filter((v, idx, arr) => arr.findIndex((x) => x.toLowerCase() === v.toLowerCase()) === idx);
    address = parts.slice(0, 3).join(", ") || String(d.display_name || "").split(",").slice(0, 3).join(",").trim();
  }

  if (!address && phoRes.status === "fulfilled" && Array.isArray(phoRes.value.data?.features)) {
    const f = phoRes.value.data.features[0];
    if (f) address = formatPhotonLabel(f);
  }

  if (!address) {
    address = `${numLat.toFixed(5)}, ${numLng.toFixed(5)}`;
  }

  const result = { address, lat: numLat, lng: numLng };
  cacheGeocode(key, result);
  return result;
};

module.exports.getAutoCompleteSuggestions = async (input, { lat = null, lng = null } = {}) => {
  if (!input) {
    throw new Error("query is required");
  }

  const query = String(input).trim();
  const norm = normalizeQuery(query);
  const biasLat = Number.isFinite(Number(lat)) && Number(lat) !== 0 ? Number(lat) : 9.06;
  const biasLng = Number.isFinite(Number(lng)) && Number(lng) !== 0 ? Number(lng) : 7.45;
  const results = [];
  const seen = new Set();

  const pushUnique = (label) => {
    const clean = String(label || "")
      .replace(/,\s*NGA$/i, ", Nigeria")
      .trim();
    if (!clean) return;
    const k = clean.toLowerCase();
    if (seen.has(k)) return;
    seen.add(k);
    results.push(clean);
  };

  // 1. Query ArcGIS Suggest (Google-Maps-style Nigerian landmarks, malls, hotels, streets),
  //    Photon (OSM fuzzy POI search biased to rider's actual city), and Nominatim (NG) in parallel.
  const [arcSuggestRes, photonRes, arcFindRes, nominatimRes] = await Promise.allSettled([
    http.get(ARCGIS_SUGGEST_URL, {
      params: {
        f: "json",
        text: query,
        countryCode: "NGA",
        location: `${biasLng},${biasLat}`,
        maxSuggestions: 6,
      },
    }),
    http.get(`${PHOTON_BASE_URL}/api/`, {
      params: { q: query, lat: biasLat, lon: biasLng, limit: 6 },
    }),
    http.get(ARCGIS_GEOCODE_URL, {
      params: { f: "json", SingleLine: query, sourceCountry: "NGA", location: `${biasLng},${biasLat}`, maxLocations: 4 },
    }),
    http.get(`${NOMINATIM_BASE_URL}/search`, {
      params: { format: "json", q: query, countrycodes: "ng", limit: 4 },
    }),
  ]);

  if (arcSuggestRes.status === "fulfilled" && Array.isArray(arcSuggestRes.value.data?.suggestions)) {
    for (const s of arcSuggestRes.value.data.suggestions) {
      pushUnique(s.text);
    }
  }

  if (photonRes.status === "fulfilled" && Array.isArray(photonRes.value.data?.features)) {
    for (const f of photonRes.value.data.features) {
      pushUnique(formatPhotonLabel(f));
    }
  }

  if (arcFindRes.status === "fulfilled" && Array.isArray(arcFindRes.value.data?.candidates)) {
    for (const c of arcFindRes.value.data.candidates) {
      pushUnique(c.address);
    }
  }

  if (nominatimRes.status === "fulfilled" && Array.isArray(nominatimRes.value.data)) {
    for (const place of nominatimRes.value.data) {
      pushUnique(place.display_name);
    }
  }

  // Fallback Nigerian hub matches if providers returned sparse hits
  if (results.length < 4) {
    for (const entry of NIGERIA_LANDMARKS) {
      if (entry.aliases.some((a) => a.includes(norm) || norm.includes(a)) || entry.label.toLowerCase().includes(norm)) {
        pushUnique(entry.label);
      }
      if (results.length >= 6) break;
    }
  }

  return results.slice(0, 6);
};

module.exports.getRouteSteps = async (origin, destination) => {
  if (!origin || !destination) {
    throw new Error("Origin and destination are required");
  }

  const [from, to] = await Promise.all([geocode(origin), geocode(destination)]);
  const directMeters = haversineMeters(from, to);

  // Close-range / side-by-side accuracy guard: avoid OSRM road-snapping loops (200m+ detours)
  if (directMeters <= 45) {
    const durationSeconds = Math.max(0, Math.round(directMeters / 1.4));
    const instruction =
      directMeters <= 15
        ? "You are right at the pickup location"
        : `Proceed ${directMeters} m directly to the pin`;
    return {
      origin: { lat: from.lat, lng: from.lon },
      destination: { lat: to.lat, lng: to.lon },
      distanceMeters: directMeters,
      durationSeconds,
      polyline: encodeSimplePolyline([from, to]),
      summary: directMeters <= 15 ? `At location · ${directMeters} m` : `Direct approach · ${directMeters} m`,
      steps: [
        {
          index: 0,
          instruction,
          maneuverType: directMeters <= 15 ? "arrive" : "depart",
          modifier: "straight",
          roadName: "",
          distanceMeters: directMeters,
          durationSeconds,
          lat: to.lat,
          lng: to.lon,
        },
      ],
    };
  }

  const coordinates = `${from.lon},${from.lat};${to.lon},${to.lat}`;

  let route = null;
  try {
    route = await routeVia(OSRM_BASE_URL, coordinates, { includeSteps: true });
  } catch (primaryError) {
    console.warn(`Primary OSRM steps failed (${primaryError.message}); trying fallback`);
    try {
      route = await routeVia(OSRM_FALLBACK_BASE_URL, coordinates, { includeSteps: true });
    } catch (fallbackError) {
      console.warn(`Fallback OSRM steps failed (${fallbackError.message}); using direct route guidance`);
    }
  }

  // If OSRM returns a road-snap loop >2.8x the straight-line separation for adjacent pins (<=180m), prefer direct approach
  if (route && directMeters <= 180 && Math.round(route.distance || 0) > Math.max(180, directMeters * 2.8)) {
    route = null;
  }

  if (!route) {
    const distanceMeters = directMeters <= 180 ? directMeters : Math.round(directMeters * 1.25);
    const durationSeconds = Math.max(15, Math.round(distanceMeters / 7.5));
    const distLabel = distanceMeters < 1000 ? `${distanceMeters} m` : `${(distanceMeters / 1000).toFixed(1)} km`;
    const minText = Math.max(1, Math.round(durationSeconds / 60));
    return {
      origin: { lat: from.lat, lng: from.lon },
      destination: { lat: to.lat, lng: to.lon },
      distanceMeters,
      durationSeconds,
      polyline: encodeSimplePolyline([from, to]),
      summary: `Direct route · ${distLabel} (${minText} min)`,
      steps: [
        {
          index: 0,
          instruction: `Head ${distLabel} toward ${destination}`,
          maneuverType: "depart",
          modifier: "straight",
          roadName: "",
          distanceMeters,
          durationSeconds,
          lat: from.lat,
          lng: from.lon,
        },
        {
          index: 1,
          instruction: "Arrive at your destination",
          maneuverType: "arrive",
          modifier: "straight",
          roadName: "",
          distanceMeters: 0,
          durationSeconds: 0,
          lat: to.lat,
          lng: to.lon,
        },
      ],
    };
  }

  const leg = route.legs && route.legs[0];
  const rawSteps = Array.isArray(leg?.steps) ? leg.steps : [];
  const steps = rawSteps.map((step, index) => {
    const loc = step?.maneuver?.location || [from.lon, from.lat];
    return {
      index,
      instruction: formatManeuverInstruction(step),
      maneuverType: step?.maneuver?.type || "continue",
      modifier: step?.maneuver?.modifier || "straight",
      roadName: step?.name || "",
      distanceMeters: Math.round(step?.distance || 0),
      durationSeconds: Math.round(step?.duration || 0),
      lat: Number(loc[1]),
      lng: Number(loc[0]),
    };
  });

  const distanceMeters = Math.round(route.distance || 0);
  const durationSeconds = Math.round(route.duration || 0);
  const viaRoad = leg?.summary ? ` via ${leg.summary}` : "";
  const kmText = (distanceMeters / 1000).toFixed(1);
  const minText = Math.max(1, Math.round(durationSeconds / 60));

  return {
    origin: { lat: from.lat, lng: from.lon },
    destination: { lat: to.lat, lng: to.lon },
    distanceMeters,
    durationSeconds,
    polyline: typeof route.geometry === "string" ? route.geometry : null,
    summary: `Fastest route${viaRoad} · ${kmText} km (${minText} min)`,
    steps,
  };
};

module.exports.formatManeuverInstruction = formatManeuverInstruction;
module.exports.haversineMeters = haversineMeters;

module.exports.getDriversInTheRadius = async (ltd, lng, radius, vehicleType) => {
  return findNearbyDrivers({
    latitude: ltd,
    longitude: lng,
    radiusKm: radius,
    vehicleType,
  });
};

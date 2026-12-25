const axios = require("axios");
const { findNearbyDrivers } = require("../repositories/accounts.repository");
const { NIGERIA_LANDMARKS } = require("../data/nigeria-landmarks");

// 100% Free, Zero-API-Key, Zero-Payment Multi-Source Addressing & Routing Stack:
// - Reverse Geocoding: Nominatim (zoom=18) + Photon (limit=5) + ArcGIS + BigDataCloud + Overpass nearby landmark fallback
// - Autocomplete / Search: Curated Nigeria Landmarks + Photon (OSM) + Nominatim (NG viewbox) + ArcGIS Suggest/Find (NGA), proximity & relevance ranked
// - Forward Geocoding: Direct Coords -> Curated Landmarks -> Specificity-ranked Nominatim + Photon + ArcGIS
// - Routing: Primary OSRM -> FOSSGIS OSRM -> Exact close-range & Haversine fallback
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
const BIGDATACLOUD_REVERSE_URL =
  process.env.BIGDATACLOUD_REVERSE_URL ||
  "https://api.bigdatacloud.net/data/reverse-geocode-client";
const OVERPASS_API_URL =
  process.env.OVERPASS_API_URL || "https://overpass-api.de/api/interpreter";
const OSRM_BASE_URL =
  process.env.OSRM_BASE_URL || "https://router.project-osrm.org";
const OSRM_FALLBACK_BASE_URL =
  process.env.OSRM_FALLBACK_BASE_URL || "https://routing.openstreetmap.de/routed-car";
const USER_AGENT = process.env.OSM_USER_AGENT || "TagRide/2.11 (https://tagride.online)";

const http = axios.create({
  timeout: 7000,
  headers: { "User-Agent": USER_AGENT },
  validateStatus: (status) => status >= 200 && status < 300,
});

function normalizeQuery(str) {
  return String(str || "")
    .trim()
    .toLowerCase()
    .replace(/[,.;()\-/]+/g, " ")
    .replace(/\s+/g, " ");
}

const LANDMARK_INDEX = new Map();
for (const entry of NIGERIA_LANDMARKS) {
  const payload = { lat: entry.lat, lon: entry.lon, label: entry.label, city: entry.city || "" };
  LANDMARK_INDEX.set(normalizeQuery(entry.label), payload);
  for (const alias of entry.aliases) {
    LANDMARK_INDEX.set(normalizeQuery(alias), payload);
  }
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
const GEOCODE_CACHE_LIMIT = 800;
const geocodeCache = new Map();

function cacheGeocode(key, value) {
  if (geocodeCache.size >= GEOCODE_CACHE_LIMIT) {
    geocodeCache.delete(geocodeCache.keys().next().value);
  }
  geocodeCache.set(key, { value, expiresAt: Date.now() + GEOCODE_TTL_MS });
}

function dedupeAddressParts(parts) {
  const cleaned = [];
  for (const raw of parts) {
    const p = String(raw || "")
      .replace(/\bMunicipal Area Council\b/gi, "")
      .replace(/\bFederal Capital Territory\b/gi, "Abuja")
      .replace(/^\s*(Nigeria|NGA)\s*$/i, "")
      .trim()
      .replace(/^,+|,+$/g, "")
      .trim();
    if (!p) continue;
    const low = p.toLowerCase();
    const redundant = cleaned.some((existing) => {
      const exLow = existing.toLowerCase();
      return exLow === low || exLow.includes(low) || low === `${exLow} district`;
    });
    if (!redundant) cleaned.push(p);
  }
  return cleaned;
}

function formatPhotonLabel(feature) {
  const p = feature?.properties || {};
  const parts = dedupeAddressParts([
    p.name,
    p.housenumber,
    p.street,
    p.district || p.suburb || p.locality,
    p.city || p.county,
    p.state,
  ]);
  return parts.slice(0, 5).join(", ");
}

function formatNominatimLabel(place) {
  const a = place?.address || {};
  const primary =
    place?.name ||
    a.amenity ||
    a.building ||
    a.shop ||
    a.tourism ||
    a.leisure ||
    a.office ||
    a.university ||
    a.hospital ||
    a.residential ||
    a.estate;
  const house = a.house_number;
  const road = a.road || a.pedestrian || a.footway || a.path;
  const area = a.neighbourhood || a.suburb || a.quarter || a.city_district || a.village;
  const city = a.city || a.town || a.state_district || a.state;
  const parts = dedupeAddressParts([primary, house, road, area, city]);
  if (parts.length >= 2) return parts.slice(0, 5).join(", ");
  return dedupeAddressParts(String(place?.display_name || "").split(",").slice(0, 4)).join(", ");
}

function scoreReverseCandidate({ hasPoiOrBuilding, hasHouse, hasStreet, hasArea, hasCity, isLocalityOnly }) {
  let score = 0;
  if (hasPoiOrBuilding) score += 50;
  if (hasHouse) score += 30;
  if (hasStreet) score += 30;
  if (hasArea) score += 15;
  if (hasCity) score += 10;
  if (isLocalityOnly) score -= 40;
  return score;
}

async function fetchOverpassNearbyLandmarks(lat, lng, radiusMeters = 450) {
  try {
    const query = `[out:json][timeout:4];(node(around:${radiusMeters},${lat},${lng})["name"];way(around:${radiusMeters},${lat},${lng})["name"];);out center 15;`;
    const res = await http.post(OVERPASS_API_URL, query, {
      headers: { "Content-Type": "text/plain", "User-Agent": USER_AGENT },
      timeout: 4500,
    });
    const elements = Array.isArray(res.data?.elements) ? res.data.elements : [];
    const seen = new Set();
    const list = [];
    for (const el of elements) {
      const name = String(el?.tags?.name || "").trim();
      if (!name || name.length < 3) continue;
      const key = name.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      const ptLat = el.lat ?? el.center?.lat;
      const ptLon = el.lon ?? el.center?.lon;
      const dist =
        Number.isFinite(ptLat) && Number.isFinite(ptLon)
          ? haversineMeters({ lat, lon: lng }, { lat: ptLat, lon: ptLon })
          : 999;
      const isPoi = Boolean(
        el.tags?.amenity ||
          el.tags?.shop ||
          el.tags?.tourism ||
          el.tags?.building ||
          el.tags?.landuse === "residential"
      );
      list.push({ name, dist, isPoi });
    }
    list.sort((a, b) => (b.isPoi - a.isPoi) * 120 + (a.dist - b.dist));
    return list;
  } catch {
    return [];
  }
}

// Forward geocoders returning { lat, lon, specificity }
async function geocodeViaNominatim(query, { restrictNigeria = true } = {}) {
  try {
    const params = { format: "json", q: query, limit: 2, addressdetails: 1 };
    if (restrictNigeria) params.countrycodes = "ng";
    const response = await http.get(`${NOMINATIM_BASE_URL}/search`, { params });
    const hit = Array.isArray(response.data) ? response.data[0] : null;
    if (hit && hit.lat && hit.lon) {
      const specificity =
        hit.class === "building" || hit.class === "amenity" || hit.class === "shop" || hit.class === "tourism"
          ? 90
          : hit.class === "highway"
          ? 75
          : 55;
      return { lat: parseFloat(hit.lat), lon: parseFloat(hit.lon), specificity };
    }
  } catch (err) {
    console.warn(`Nominatim geocode failed for "${query}": ${err.message}`);
  }
  return null;
}

async function geocodeViaPhoton(query, { biasLat = 9.06, biasLon = 7.45 } = {}) {
  try {
    const response = await http.get(`${PHOTON_BASE_URL}/api/`, {
      params: { q: query, lat: biasLat, lon: biasLon, limit: 4 },
    });
    const features = Array.isArray(response.data?.features) ? response.data.features : [];
    const ngHit =
      features.find((f) => String(f?.properties?.countrycode || "").toUpperCase() === "NG") ||
      features[0];
    const coords = ngHit?.geometry?.coordinates;
    if (Array.isArray(coords) && coords.length >= 2) {
      const p = ngHit.properties || {};
      const specificity = p.housenumber || p.type === "house" ? 95 : p.street ? 80 : 60;
      return { lat: Number(coords[1]), lon: Number(coords[0]), specificity };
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
      outFields: "Addr_type,Match_addr",
    };
    if (restrictNigeria) params.sourceCountry = "NGA";
    const response = await http.get(ARCGIS_GEOCODE_URL, { params });
    const cand = response.data?.candidates?.[0];
    if (cand?.location && Number.isFinite(cand.location.y) && Number.isFinite(cand.location.x)) {
      const addrType = String(cand.attributes?.Addr_type || "");
      const isSpecific = ["PointAddress", "StreetAddress", "POI", "Subaddress"].includes(addrType);
      const specificity = isSpecific ? 88 : addrType === "StreetName" ? 72 : 45;
      return { lat: Number(cand.location.y), lon: Number(cand.location.x), specificity };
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

  // 1. Direct coordinates (e.g. "Current location (9.0601, 7.4291)" or "9.0601, 7.4291")
  const coordMatch = raw.match(/(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)/);
  if (coordMatch) {
    const lat = parseFloat(coordMatch[1]);
    const lon = parseFloat(coordMatch[2]);
    if (Math.abs(lat) <= 90 && Math.abs(lon) <= 180) {
      return { lat, lon };
    }
  }

  const key = `geo:${raw.toLowerCase()}`;
  const cached = geocodeCache.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  // 2. Instant verified match in curated Nigeria Landmarks (aliases + exact labels)
  const normalized = normalizeQuery(raw);
  const landmarkHit = LANDMARK_INDEX.get(normalized);
  if (landmarkHit) {
    const coords = { lat: landmarkHit.lat, lon: landmarkHit.lon };
    cacheGeocode(key, coords);
    return coords;
  }

  // Bias Photon toward the city mentioned in the address if recognizable
  let biasLat = 9.06;
  let biasLon = 7.45;
  if (/\blagos\b|\blekki\b|\bikeja\b|\bikoyi\b|\bvi\b|\bsurulere\b|\byaba\b/i.test(raw)) {
    biasLat = 6.5244;
    biasLon = 3.3792;
  } else if (/\bport harcourt\b|\brivers\b/i.test(raw)) {
    biasLat = 4.8156;
    biasLon = 7.0498;
  } else if (/\bibadan\b/i.test(raw)) {
    biasLat = 7.3775;
    biasLon = 3.947;
  } else if (/\bkano\b/i.test(raw)) {
    biasLat = 12.0022;
    biasLon = 8.592;
  }

  // 3. Query Nominatim, Photon, and ArcGIS in parallel; pick the highest-specificity match
  const candidateQueries = [raw];
  const commaParts = raw.split(",").map((p) => p.trim()).filter(Boolean);
  if (commaParts.length >= 2) {
    candidateQueries.push(commaParts.slice(1).join(", "));
  }
  if (!/nigeria/i.test(raw)) {
    candidateQueries.push(`${raw}, Nigeria`);
  }

  for (const q of candidateQueries) {
    const [nomHit, photonHit, arcgisHit] = await Promise.all([
      geocodeViaNominatim(q, { restrictNigeria: true }),
      geocodeViaPhoton(q, { biasLat, biasLon }),
      geocodeViaArcGIS(q, { restrictNigeria: true }),
    ]);
    const hits = [nomHit, photonHit, arcgisHit].filter(Boolean);
    if (hits.length) {
      hits.sort((a, b) => (b.specificity || 0) - (a.specificity || 0));
      const best = { lat: hits[0].lat, lon: hits[0].lon };
      cacheGeocode(key, best);
      return best;
    }
  }

  // 4. Global fallback (non-Nigeria addresses)
  const [globalNominatim, globalArcgis] = await Promise.all([
    geocodeViaNominatim(raw, { restrictNigeria: false }),
    geocodeViaArcGIS(raw, { restrictNigeria: false }),
  ]);
  const fallbackHit = globalNominatim || globalArcgis;
  if (fallbackHit) {
    const coords = { lat: fallbackHit.lat, lon: fallbackHit.lon };
    cacheGeocode(key, coords);
    return coords;
  }

  throw new Error("Unable to fetch coordinates");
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
    const estDuration = Math.max(30, Math.round(estDistance / 7.5));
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

/**
 * Multi-source Precision Reverse Geocoder:
 * Queries Nominatim (zoom=18), Photon (limit=5), ArcGIS, and BigDataCloud in parallel,
 * picks the MOST SPECIFIC street/building/estate/house address (never settling for a
 * bare district name when Nominatim/Photon know the exact estate & house number!),
 * and enriches with Overpass nearby landmarks when street data is sparse.
 */
module.exports.reverseGeocode = async (lat, lng) => {
  const numLat = Number(lat);
  const numLng = Number(lng);
  if (!Number.isFinite(numLat) || !Number.isFinite(numLng) || Math.abs(numLat) > 90 || Math.abs(numLng) > 180) {
    throw new Error("Valid lat and lng coordinates are required");
  }

  const key = `rev2:${numLat.toFixed(4)},${numLng.toFixed(4)}`;
  const cached = geocodeCache.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  const [nomRes, phoRes, arcRes, bdcRes] = await Promise.allSettled([
    http.get(`${NOMINATIM_BASE_URL}/reverse`, {
      params: { format: "json", lat: numLat, lon: numLng, zoom: 18, addressdetails: 1, namedetails: 1 },
    }),
    http.get(`${PHOTON_BASE_URL}/reverse`, {
      params: { lat: numLat, lon: numLng, limit: 5 },
    }),
    http.get(ARCGIS_REVERSE_URL, {
      params: { f: "json", location: `${numLng},${numLat}` },
    }),
    http.get(BIGDATACLOUD_REVERSE_URL, {
      params: { latitude: numLat, longitude: numLng, localityLanguage: "en" },
      timeout: 4500,
    }),
  ]);

  const candidates = [];
  const nearbyLandmarks = [];
  const seenLandmarks = new Set();
  const addLandmark = (name) => {
    const clean = String(name || "").trim();
    if (!clean || clean.length < 3) return;
    const k = clean.toLowerCase();
    if (seenLandmarks.has(k)) return;
    seenLandmarks.add(k);
    nearbyLandmarks.push(clean);
  };

  // 1. Nominatim (often has exact Nigerian estates, house numbers, plazas & residential streets)
  if (nomRes.status === "fulfilled" && nomRes.value.data && !nomRes.value.data.error) {
    const d = nomRes.value.data;
    const a = d.address || {};
    const label = formatNominatimLabel(d);
    if (label) {
      const hasPoiOrBuilding = Boolean(
        d.name || a.amenity || a.building || a.shop || a.tourism || a.university || a.hospital || a.residential
      );
      const hasHouse = Boolean(a.house_number);
      const hasStreet = Boolean(a.road || a.pedestrian);
      const hasArea = Boolean(a.neighbourhood || a.suburb || a.city_district || a.quarter);
      const hasCity = Boolean(a.city || a.town || a.state);
      const isLocalityOnly = !hasPoiOrBuilding && !hasHouse && !hasStreet;
      candidates.push({
        label,
        source: "nominatim",
        score: scoreReverseCandidate({ hasPoiOrBuilding, hasHouse, hasStreet, hasArea, hasCity, isLocalityOnly }),
      });
      if (d.name) addLandmark(d.name);
    }
  }

  // 2. Photon (OSM buildings + nearby streets/schools/estates)
  if (phoRes.status === "fulfilled" && Array.isArray(phoRes.value.data?.features)) {
    const features = phoRes.value.data.features;
    features.forEach((f, idx) => {
      const p = f?.properties || {};
      if (p.name) addLandmark(p.name);
      if (idx === 0) {
        const label = formatPhotonLabel(f);
        if (label) {
          const hasPoiOrBuilding = Boolean(p.name && (p.osm_key === "building" || p.osm_key === "amenity" || p.osm_key === "shop" || p.type === "house"));
          const hasHouse = Boolean(p.housenumber);
          const hasStreet = Boolean(p.street || p.osm_key === "highway");
          const hasArea = Boolean(p.district || p.suburb || p.locality);
          const hasCity = Boolean(p.city || p.state);
          const isLocalityOnly = !hasPoiOrBuilding && !hasHouse && !hasStreet;
          candidates.push({
            label,
            source: "photon",
            score: scoreReverseCandidate({ hasPoiOrBuilding, hasHouse, hasStreet, hasArea, hasCity, isLocalityOnly }),
          });
        }
      }
    });
  }

  // 3. ArcGIS (great when it returns a PointAddress/StreetAddress/POI; penalize vague Locality-only hits)
  if (arcRes.status === "fulfilled" && arcRes.value.data?.address) {
    const a = arcRes.value.data.address;
    const addrType = String(a.Addr_type || "");
    const isLocalityOnly = ["Locality", "District", "Postal", "Subregion", "Region"].includes(addrType) && !a.Address && !a.AddNum;
    const parts = dedupeAddressParts([
      a.PlaceName && !isLocalityOnly ? a.PlaceName : "",
      a.Address,
      a.Neighborhood || a.District,
      a.City || a.Subregion,
      a.Region,
    ]);
    const label = parts.slice(0, 4).join(", ");
    if (label) {
      candidates.push({
        label,
        source: "arcgis",
        score: scoreReverseCandidate({
          hasPoiOrBuilding: Boolean(a.PlaceName && !isLocalityOnly),
          hasHouse: Boolean(a.AddNum),
          hasStreet: Boolean(a.Address),
          hasArea: Boolean(a.Neighborhood || a.District),
          hasCity: Boolean(a.City),
          isLocalityOnly,
        }),
      });
    }
  }

  // 4. BigDataCloud fallback (reliable city/locality safety net)
  if (bdcRes.status === "fulfilled" && bdcRes.value.data) {
    const b = bdcRes.value.data;
    const label = dedupeAddressParts([b.locality, b.city, b.principalSubdivision]).slice(0, 3).join(", ");
    if (label) {
      candidates.push({ label, source: "bigdatacloud", score: 5 });
    }
  }

  candidates.sort((a, b) => b.score - a.score);
  let best = candidates[0];

  // 5. If none of the primary geocoders had an exact building/street (score < 55),
  //    check Overpass for nearest real estate/landmark within 450m!
  if (!best || best.score < 55) {
    const overpassHits = await fetchOverpassNearbyLandmarks(numLat, numLng, 450);
    for (const h of overpassHits.slice(0, 4)) addLandmark(h.name);
    if (overpassHits.length > 0 && best?.label) {
      const topLandmark = overpassHits[0].name;
      if (!best.label.toLowerCase().includes(topLandmark.toLowerCase())) {
        best = {
          label: `Near ${topLandmark}, ${best.label}`,
          source: `${best.source}+overpass`,
          score: 65,
        };
      }
    }
  }

  // 6. Check proximity to curated major Nigerian landmarks (if within 250m and address is still generic)
  if (!best || best.score < 40) {
    let nearestCurated = null;
    for (const lm of NIGERIA_LANDMARKS) {
      const d = haversineMeters({ lat: numLat, lon: numLng }, { lat: lm.lat, lon: lm.lon });
      if (d <= 300 && (!nearestCurated || d < nearestCurated.dist)) {
        nearestCurated = { label: lm.label, dist: d };
      }
    }
    if (nearestCurated) {
      best = { label: nearestCurated.label, source: "curated", score: 70 };
    }
  }

  const address = best?.label || `${numLat.toFixed(5)}, ${numLng.toFixed(5)}`;
  const result = {
    address,
    lat: numLat,
    lng: numLng,
    nearbyLandmarks: nearbyLandmarks.slice(0, 5),
  };
  cacheGeocode(key, result);
  return result;
};

/**
 * Multi-source Proximity & Relevance-Ranked Autocomplete:
 * Fuses Curated Nigeria Landmarks (160+ POIs) + Photon (OSM) + Nominatim (NG viewbox) + ArcGIS (NGA),
 * ranks by text relevance + distance to rider's current city, and deduplicates cleanly.
 */
module.exports.getAutoCompleteSuggestions = async (input, { lat = null, lng = null } = {}) => {
  if (!input) {
    throw new Error("query is required");
  }

  const query = String(input).trim();
  const norm = normalizeQuery(query);
  const tokens = norm.split(" ").filter((t) => t.length >= 2);
  const hasUserLoc = Number.isFinite(Number(lat)) && Number.isFinite(Number(lng)) && (Number(lat) !== 0 || Number(lng) !== 0);
  const biasLat = hasUserLoc ? Number(lat) : 9.06;
  const biasLng = hasUserLoc ? Number(lng) : 7.45;
  const explicitCityInQuery = /\b(lagos|abuja|port harcourt|ph|ibadan|kano|enugu|benin|kaduna|uyo|abeokuta|calabar|owerri|warri|asaba|jos|ilorin)\b/i.test(norm);

  const scoredCandidates = [];

  const scoreAndAdd = (rawLabel, { ptLat = null, ptLon = null, sourceBonus = 0 } = {}) => {
    const clean = dedupeAddressParts(String(rawLabel || "").split(",")).join(", ");
    if (!clean || clean.length < 3) return;
    const cleanNorm = normalizeQuery(clean);

    // Text relevance score
    let score = sourceBonus;
    if (cleanNorm === norm) score += 120;
    else if (cleanNorm.startsWith(norm)) score += 85;
    else if (cleanNorm.includes(norm)) score += 60;

    if (tokens.length > 0) {
      const matchedTokens = tokens.filter((t) => cleanNorm.includes(t)).length;
      score += Math.round((matchedTokens / tokens.length) * 55);
      if (matchedTokens === tokens.length) score += 25;
      else if (matchedTokens === 0) score -= 50;
    }

    // Distance proximity score (strongly prefers landmarks in user's current city unless user named another city)
    if (Number.isFinite(ptLat) && Number.isFinite(ptLon)) {
      const distKm = haversineMeters({ lat: biasLat, lon: biasLng }, { lat: ptLat, lon: ptLon }) / 1000;
      if (distKm <= 15) score += 55;
      else if (distKm <= 45) score += 40;
      else if (distKm <= 120) score += 18;
      else if (distKm > 300 && !explicitCityInQuery) score -= 22;
    }

    // Specificity bonus (prefer rich landmark + street + city over 1-word hits)
    const commaCount = (clean.match(/,/g) || []).length;
    if (commaCount >= 2) score += 12;
    else if (commaCount === 1) score += 5;

    scoredCandidates.push({ label: clean, key: cleanNorm, score });
  };

  // 1. Instant Curated Nigeria Landmarks (160+ verified everyday Nigerian malls, plazas, hospitals, universities, estates)
  for (const entry of NIGERIA_LANDMARKS) {
    const labelNorm = normalizeQuery(entry.label);
    const aliasHit = entry.aliases.some((a) => {
      const an = normalizeQuery(a);
      return an.includes(norm) || norm.includes(an) || (tokens.length > 0 && tokens.every((t) => an.includes(t)));
    });
    const labelHit =
      labelNorm.includes(norm) || (tokens.length > 0 && tokens.every((t) => labelNorm.includes(t)));
    if (aliasHit || labelHit) {
      const exactAlias = entry.aliases.some((a) => normalizeQuery(a) === norm || normalizeQuery(a).startsWith(norm));
      scoreAndAdd(entry.label, {
        ptLat: entry.lat,
        ptLon: entry.lon,
        sourceBonus: exactAlias ? 55 : 35,
      });
    }
  }

  // 2. Parallel Free Live Map Providers (Photon + Nominatim viewbox + ArcGIS Suggest/Find)
  const viewbox = `${(biasLng - 0.5).toFixed(3)},${(biasLat + 0.5).toFixed(3)},${(biasLng + 0.5).toFixed(3)},${(biasLat - 0.5).toFixed(3)}`;
  const [photonRes, nominatimRes, arcSuggestRes, arcFindRes] = await Promise.allSettled([
    http.get(`${PHOTON_BASE_URL}/api/`, {
      params: { q: query, lat: biasLat, lon: biasLng, limit: 8 },
    }),
    http.get(`${NOMINATIM_BASE_URL}/search`, {
      params: { format: "json", q: query, countrycodes: "ng", addressdetails: 1, viewbox, limit: 6 },
    }),
    http.get(ARCGIS_SUGGEST_URL, {
      params: {
        f: "json",
        text: query,
        countryCode: "NGA",
        location: `${biasLng},${biasLat}`,
        maxSuggestions: 6,
      },
    }),
    http.get(ARCGIS_GEOCODE_URL, {
      params: {
        f: "json",
        SingleLine: query,
        sourceCountry: "NGA",
        location: `${biasLng},${biasLat}`,
        maxLocations: 6,
      },
    }),
  ]);

  if (photonRes.status === "fulfilled" && Array.isArray(photonRes.value.data?.features)) {
    for (const f of photonRes.value.data.features) {
      if (String(f?.properties?.countrycode || "").toUpperCase() !== "NG") continue;
      const coords = f?.geometry?.coordinates || [];
      scoreAndAdd(formatPhotonLabel(f), {
        ptLat: Number(coords[1]),
        ptLon: Number(coords[0]),
        sourceBonus: 22,
      });
    }
  }

  if (nominatimRes.status === "fulfilled" && Array.isArray(nominatimRes.value.data)) {
    for (const place of nominatimRes.value.data) {
      scoreAndAdd(formatNominatimLabel(place), {
        ptLat: parseFloat(place.lat),
        ptLon: parseFloat(place.lon),
        sourceBonus: 20,
      });
    }
  }

  if (arcFindRes.status === "fulfilled" && Array.isArray(arcFindRes.value.data?.candidates)) {
    for (const c of arcFindRes.value.data.candidates) {
      scoreAndAdd(c.address, {
        ptLat: Number(c.location?.y),
        ptLon: Number(c.location?.x),
        sourceBonus: 14,
      });
    }
  }

  if (arcSuggestRes.status === "fulfilled" && Array.isArray(arcSuggestRes.value.data?.suggestions)) {
    for (const s of arcSuggestRes.value.data.suggestions) {
      scoreAndAdd(s.text, { sourceBonus: 10 });
    }
  }

  // Sort by highest combined relevance + proximity score and deduplicate near-duplicates
  scoredCandidates.sort((a, b) => b.score - a.score);
  const finalResults = [];
  const keptFingerprints = [];

  const keptPrimaries = new Set();

  for (const item of scoredCandidates) {
    const parts = item.label.split(",").map((p) => p.trim()).filter(Boolean);
    const primaryToken = (parts[0] || "").toLowerCase();
    const cityToken = (parts[parts.length - 1] || "").toLowerCase();
    const fingerprint = `${primaryToken}|${cityToken}`;
    const isBareDuplicate = parts.length === 1 && keptPrimaries.has(primaryToken);
    const isDuplicate =
      isBareDuplicate ||
      keptFingerprints.some((fp) => fp === fingerprint || fp === item.key);
    if (isDuplicate) continue;
    keptPrimaries.add(primaryToken);
    keptFingerprints.push(fingerprint, item.key);
    finalResults.push(item.label);
    if (finalResults.length >= 8) break;
  }

  return finalResults;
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
module.exports.NIGERIA_LANDMARKS = NIGERIA_LANDMARKS;

module.exports.getDriversInTheRadius = async (ltd, lng, radius, vehicleType) => {
  return findNearbyDrivers({
    latitude: ltd,
    longitude: lng,
    radiusKm: radius,
    vehicleType,
  });
};

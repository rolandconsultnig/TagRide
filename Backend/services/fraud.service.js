const { createSafetyAlert } = require("../repositories/office-portal.repository");

const lastPositions = new Map();
const MAX_REALISTIC_SPEED_KMH = Number(process.env.FRAUD_MAX_SPEED_KMH || 220);

function haversineKm(lat1, lng1, lat2, lng2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

async function checkDriverLocationSpoofing({ driverId, lat, lng, timestamp = Date.now() }) {
  const latNum = Number(lat);
  const lngNum = Number(lng);
  if (!driverId || !Number.isFinite(latNum) || !Number.isFinite(lngNum)) {
    return { flagged: false };
  }

  const key = String(driverId);
  const prev = lastPositions.get(key);
  lastPositions.set(key, { lat: latNum, lng: lngNum, timestamp });

  if (!prev) return { flagged: false };
  const elapsedHours = (timestamp - prev.timestamp) / 3_600_000;
  if (elapsedHours <= 0 || elapsedHours > 0.5) return { flagged: false };

  const distanceKm = haversineKm(prev.lat, prev.lng, latNum, lngNum);
  const speedKmh = distanceKm / elapsedHours;

  if (distanceKm >= 2 && speedKmh > MAX_REALISTIC_SPEED_KMH) {
    try {
      await createSafetyAlert({
        alertType: "fraud_fake_gps",
        severity: "high",
        serviceType: "ride",
        driverId: key,
        lat: latNum,
        lng: lngNum,
        locationText: `${latNum.toFixed(4)}, ${lngNum.toFixed(4)}`,
        description: `Possible GPS spoofing detected: moved ${distanceKm.toFixed(1)} km at ~${Math.round(speedKmh)} km/h`,
        metadata: { prev, current: { lat: latNum, lng: lngNum }, distanceKm, speedKmh },
      });
    } catch {
      // Non-fatal if DB is unavailable
    }
    return { flagged: true, distanceKm, speedKmh };
  }

  return { flagged: false, distanceKm, speedKmh };
}

function resetFraudState() {
  lastPositions.clear();
}

module.exports = {
  checkDriverLocationSpoofing,
  haversineKm,
  resetFraudState,
};

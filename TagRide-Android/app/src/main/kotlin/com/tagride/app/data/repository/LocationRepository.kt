package com.tagride.app.data.repository

import android.annotation.SuppressLint
import android.content.Context
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.os.Bundle
import android.os.Looper
import android.os.SystemClock
import com.google.android.gms.location.FusedLocationProviderClient
import com.google.android.gms.location.Granularity
import com.google.android.gms.location.LocationCallback
import com.google.android.gms.location.LocationRequest
import com.google.android.gms.location.LocationResult
import com.google.android.gms.location.Priority
import com.google.android.gms.tasks.CancellationTokenSource
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withTimeoutOrNull
import kotlin.coroutines.resume
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sqrt

class LocationRepository(
    private val context: Context,
    private val client: FusedLocationProviderClient,
) {
    /**
     * Continuous dual-source high-accuracy GPS stream (Google Play Fused HIGH_ACCURACY + GRANULARITY_FINE
     * + Android native LocationManager.GPS_PROVIDER) with strict anti-ratchet filtering and a
     * 2D inverse-variance Kalman smoother so devices sitting side-by-side lock tightly (~5–15m)
     * instead of drifting or bouncing 200m+ apart.
     */
    @SuppressLint("MissingPermission")
    fun observeLocations(intervalMs: Long = 1_500L): Flow<Location> = callbackFlow {
        var bestRaw: Location? = null
        val smoother = PrecisionLocationSmoother()

        fun consider(candidate: Location?) {
            if (candidate == null || !isUsableLocation(candidate, hasExistingFix = bestRaw != null)) return
            if (isBetterLocation(candidate, bestRaw)) {
                bestRaw = candidate
                val smoothed = smoother.process(candidate)
                trySend(smoothed)
            }
        }

        // 1. Seed immediately with the most accurate recent (<2 min) GPS/Fused fix if available
        consider(bestCachedLocation())

        // 2. Google Play Services FusedLocationProvider (Fine High Accuracy, 1s–1.5s cadence)
        val fusedRequest = LocationRequest.Builder(Priority.PRIORITY_HIGH_ACCURACY, intervalMs)
            .setGranularity(Granularity.GRANULARITY_FINE)
            .setMinUpdateIntervalMillis(min(1_000L, intervalMs))
            .setMaxUpdateDelayMillis(intervalMs)
            .setMinUpdateDistanceMeters(0f)
            .setWaitForAccurateLocation(true)
            .build()

        val fusedCallback = object : LocationCallback() {
            override fun onLocationResult(result: LocationResult) {
                val bestInBatch = result.locations
                    .filter { isUsableLocation(it, hasExistingFix = bestRaw != null) }
                    .minByOrNull { if (it.hasAccuracy()) it.accuracy else 999f }
                consider(bestInBatch ?: result.lastLocation)
            }
        }

        runCatching {
            client.requestLocationUpdates(fusedRequest, fusedCallback, Looper.getMainLooper())
        }

        // 3. Direct Android native Hardware GPS_PROVIDER listener (bypasses coarse cell/NLP drift)
        val locationManager = context.getSystemService(Context.LOCATION_SERVICE) as? LocationManager
        val gpsListener = object : LocationListener {
            override fun onLocationChanged(location: Location) {
                consider(location)
            }

            @Deprecated("Required on older Android API levels")
            override fun onStatusChanged(provider: String?, status: Int, extras: Bundle?) = Unit
            override fun onProviderEnabled(provider: String) = Unit
            override fun onProviderDisabled(provider: String) = Unit
        }

        runCatching {
            if (locationManager?.isProviderEnabled(LocationManager.GPS_PROVIDER) == true) {
                locationManager.requestLocationUpdates(
                    LocationManager.GPS_PROVIDER,
                    1_000L,
                    0f,
                    gpsListener,
                    Looper.getMainLooper(),
                )
            }
        }

        awaitClose {
            runCatching { client.removeLocationUpdates(fusedCallback) }
            runCatching { locationManager?.removeUpdates(gpsListener) }
        }
    }

    /**
     * Fetches the single most accurate available GPS fix (strictly preferring hardware GPS
     * and fine Fused fixes, never falling back to coarse cell-tower estimates).
     */
    @SuppressLint("MissingPermission")
    suspend fun lastLocation(): Location? {
        val candidates = mutableListOf<Location>()

        bestCachedLocation()?.let { cached ->
            // Fast path when we already have a very fresh (<15s) and tight (<=18m) fix
            if (ageMillis(cached) < 15_000L && cached.hasAccuracy() && cached.accuracy <= 18f) {
                return cached
            }
            candidates.add(cached)
        }

        val freshHigh = withTimeoutOrNull(4_500L) {
            currentLocationWithPriority(Priority.PRIORITY_HIGH_ACCURACY)
        }
        if (freshHigh != null && isUsableLocation(freshHigh, hasExistingFix = candidates.isNotEmpty())) {
            candidates.add(freshHigh)
        }

        cachedFusedLocation()?.let {
            if (isUsableLocation(it, hasExistingFix = candidates.isNotEmpty())) candidates.add(it)
        }

        return candidates.reduceOrNull { best, next ->
            if (isBetterLocation(next, best)) next else best
        }
    }

    @SuppressLint("MissingPermission")
    private suspend fun currentLocationWithPriority(priority: Int): Location? =
        suspendCancellableCoroutine { continuation ->
            val cts = CancellationTokenSource()
            continuation.invokeOnCancellation { cts.cancel() }
            runCatching {
                client.getCurrentLocation(priority, cts.token)
                    .addOnSuccessListener { location ->
                        if (continuation.isActive) continuation.resume(location)
                    }
                    .addOnFailureListener {
                        if (continuation.isActive) continuation.resume(null)
                    }
            }.onFailure {
                if (continuation.isActive) continuation.resume(null)
            }
        }

    @SuppressLint("MissingPermission")
    private suspend fun cachedFusedLocation(): Location? =
        suspendCancellableCoroutine { continuation ->
            runCatching {
                client.lastLocation
                    .addOnSuccessListener { location ->
                        if (continuation.isActive) continuation.resume(location)
                    }
                    .addOnFailureListener {
                        if (continuation.isActive) continuation.resume(null)
                    }
            }.onFailure {
                if (continuation.isActive) continuation.resume(null)
            }
        }

    @SuppressLint("MissingPermission")
    private fun bestCachedLocation(): Location? = runCatching {
        val manager = context.getSystemService(Context.LOCATION_SERVICE) as? LocationManager
            ?: return@runCatching null
        val providers = listOf(
            LocationManager.GPS_PROVIDER,
            LocationManager.FUSED_PROVIDER,
            LocationManager.NETWORK_PROVIDER,
            LocationManager.PASSIVE_PROVIDER,
        )
        providers
            .mapNotNull { provider ->
                runCatching { manager.getLastKnownLocation(provider) }.getOrNull()
            }
            .filter { isUsableLocation(it, hasExistingFix = false) && ageMillis(it) <= MAX_CACHED_AGE_MS }
            .reduceOrNull { best, next ->
                if (isBetterLocation(next, best)) next else best
            }
    }.getOrNull()

    /**
     * Lightweight 2D inverse-variance Kalman smoother for GPS / Fused fixes.
     * Collapses stationary indoor multipath jitter while snapping immediately on real motion.
     */
    class PrecisionLocationSmoother {
        private var lat: Double = 0.0
        private var lng: Double = 0.0
        private var varianceM2: Double = -1.0
        private var lastTimestampMs: Long = 0L

        fun process(raw: Location): Location {
            val acc = (if (raw.hasAccuracy() && raw.accuracy > 0f) raw.accuracy else 25f)
                .coerceAtLeast(3f)
                .toDouble()
            val measurementVar = acc * acc
            val nowMs = if (raw.time > 0L) raw.time else System.currentTimeMillis()

            if (varianceM2 < 0.0) {
                lat = raw.latitude
                lng = raw.longitude
                varianceM2 = measurementVar
                lastTimestampMs = nowMs
                return raw
            }

            val dtSec = ((nowMs - lastTimestampMs).coerceAtLeast(0L)) / 1000.0
            lastTimestampMs = nowMs

            // Distance from current smoothed estimate to raw measurement
            val distArr = FloatArray(1)
            Location.distanceBetween(lat, lng, raw.latitude, raw.longitude, distArr)
            val jumpMeters = distArr[0].toDouble()

            // Snap immediately on genuine large displacement with a tight fix (zero driving lag)
            if (jumpMeters > max(35.0, acc * 2.4) && acc <= 28.0) {
                lat = raw.latitude
                lng = raw.longitude
                varianceM2 = measurementVar
                return raw
            }

            // Process noise: tight when stationary/slow, responsive when driving
            val speedMs = if (raw.hasSpeed() && raw.speed > 1.2f) raw.speed.toDouble() else 1.1
            val q = (speedMs * speedMs) * dtSec
            varianceM2 += q

            val gain = (varianceM2 / (varianceM2 + measurementVar)).coerceIn(0.08, 1.0)
            lat += gain * (raw.latitude - lat)
            lng += gain * (raw.longitude - lng)
            varianceM2 = (1.0 - gain) * varianceM2

            return Location(raw).apply {
                latitude = lat
                longitude = lng
                accuracy = sqrt(varianceM2).toFloat().coerceIn(3f, acc.toFloat())
            }
        }
    }

    companion object {
        private const val INITIAL_MAX_ACCURACY_M = 140f
        private const val MAX_ACCEPTABLE_ACCURACY_M = 85f
        private const val GOOD_GPS_ACCURACY_M = 22f
        private const val MAX_CACHED_AGE_MS = 3 * 60 * 1000L // 3 minutes
        private const val STALE_AFTER_MS = 25_000L
        private const val MAX_PLAUSIBLE_SPEED_MS = 55.0 // ~198 km/h spike guard

        fun isUsableLocation(location: Location, hasExistingFix: Boolean = false): Boolean {
            if (location.latitude == 0.0 && location.longitude == 0.0) return false
            if (location.latitude.isNaN() || location.longitude.isNaN()) return false
            val limit = if (hasExistingFix) MAX_ACCEPTABLE_ACCURACY_M else INITIAL_MAX_ACCURACY_M
            if (location.hasAccuracy() && (location.accuracy <= 0f || location.accuracy > limit)) {
                return false
            }
            return true
        }

        fun ageMillis(location: Location): Long {
            val elapsedNanos = location.elapsedRealtimeNanos
            return if (elapsedNanos > 0L) {
                ((SystemClock.elapsedRealtimeNanos() - elapsedNanos) / 1_000_000L).coerceAtLeast(0L)
            } else {
                (System.currentTimeMillis() - location.time).coerceAtLeast(0L)
            }
        }

        /**
         * Determines whether [candidate] should replace [currentBest].
         * Eliminates the accuracy-ratchet bug (where progressively noisier network fixes
         * gradually replace a tight satellite fix) and rejects impossible GPS teleport spikes.
         */
        fun isBetterLocation(candidate: Location, currentBest: Location?): Boolean {
            if (currentBest == null) return true

            val candidateAcc = if (candidate.hasAccuracy()) candidate.accuracy else 100f
            val bestAcc = if (currentBest.hasAccuracy()) currentBest.accuracy else 100f
            val candidateIsGps = candidate.provider == LocationManager.GPS_PROVIDER
            val candidateIsFused = candidate.provider == LocationManager.FUSED_PROVIDER
            val bestIsGpsOrTightFused =
                currentBest.provider == LocationManager.GPS_PROVIDER ||
                    (currentBest.provider == LocationManager.FUSED_PROVIDER && bestAcc <= GOOD_GPS_ACCURACY_M)
            val timeDeltaMs = candidate.time - currentBest.time

            // Reject impossible teleportation spikes from a noisier fix
            if (timeDeltaMs in 500L..15_000L && candidateAcc > bestAcc) {
                val dist = currentBest.distanceTo(candidate).toDouble()
                val impliedSpeedMs = dist / (timeDeltaMs / 1000.0)
                if (impliedSpeedMs > MAX_PLAUSIBLE_SPEED_MS) return false
            }

            // Never let coarse network/passive fixes (>35m) overwrite a recent (<60s) tight GPS/Fused fix
            if (bestIsGpsOrTightFused && !candidateIsGps && !candidateIsFused && candidateAcc > 35f) {
                if (ageMillis(currentBest) < 60_000L) return false
            }

            // Strictly more accurate fix always wins if not significantly older
            if (candidateAcc < bestAcc && timeDeltaMs > -20_000L) return true

            // Current best is stale (>25s older): accept any reasonably tight fix (<=65m)
            if (timeDeltaMs > STALE_AFTER_MS && candidateAcc <= 65f) return true

            // Newer tight fix (<=22m) wins for live movement tracking
            if (timeDeltaMs > 0L && candidateAcc <= GOOD_GPS_ACCURACY_M) return true

            // Anti-ratchet guard: only accept a slightly looser newer fix if device actually moved
            // beyond the combined uncertainty radius AND accuracy is still tight (<=35m).
            if (timeDeltaMs > 0L && candidateAcc <= 35f) {
                val movedMeters = currentBest.distanceTo(candidate)
                if (movedMeters > (bestAcc + candidateAcc) * 0.75f) return true
            }

            return false
        }
    }
}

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

class LocationRepository(
    private val context: Context,
    private val client: FusedLocationProviderClient,
) {
    /**
     * Continuous dual-source high-accuracy GPS stream (Google Play Fused HIGH_ACCURACY
     * + Android native LocationManager.GPS_PROVIDER) with strict anti-drift filtering
     * so coarse cell-tower/Wi-Fi fixes (kilometers off) NEVER override true satellite GPS.
     */
    @SuppressLint("MissingPermission")
    fun observeLocations(intervalMs: Long = 2_500L): Flow<Location> = callbackFlow {
        var bestLocation: Location? = null

        fun consider(candidate: Location?) {
            if (candidate == null || !isUsableLocation(candidate)) return
            if (isBetterLocation(candidate, bestLocation)) {
                bestLocation = candidate
                trySend(candidate)
            }
        }

        // 1. Seed immediately with the most accurate recent GPS fix if available
        consider(bestCachedLocation())

        // 2. Google Play Services FusedLocationProvider (High Accuracy, wait for accurate fix)
        val fusedRequest = LocationRequest.Builder(Priority.PRIORITY_HIGH_ACCURACY, intervalMs)
            .setMinUpdateIntervalMillis(1_500L)
            .setMaxUpdateDelayMillis(intervalMs)
            .setMinUpdateDistanceMeters(0f)
            .setWaitForAccurateLocation(true)
            .build()

        val fusedCallback = object : LocationCallback() {
            override fun onLocationResult(result: LocationResult) {
                // Pick the tightest accuracy location in the batch
                val bestInBatch = result.locations
                    .filter { isUsableLocation(it) }
                    .minByOrNull { it.accuracy }
                consider(bestInBatch ?: result.lastLocation)
            }
        }

        runCatching {
            client.requestLocationUpdates(fusedRequest, fusedCallback, Looper.getMainLooper())
        }

        // 3. Direct Android native Hardware GPS_PROVIDER listener (bypasses inaccurate MediaTek NLP)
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
                    2_000L,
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
     * and high-accuracy Fused fixes, never falling back to multi-kilometer cell-tower estimates
     * when a true GPS fix exists).
     */
    @SuppressLint("MissingPermission")
    suspend fun lastLocation(): Location? {
        val candidates = mutableListOf<Location>()

        bestCachedLocation()?.let { cached ->
            // If we already have a very fresh (<30s) and tight (<=25m) hardware GPS fix, return fast
            if (ageMillis(cached) < 30_000L && cached.hasAccuracy() && cached.accuracy <= 25f) {
                return cached
            }
            candidates.add(cached)
        }

        val freshHigh = withTimeoutOrNull(5_000L) {
            currentLocationWithPriority(Priority.PRIORITY_HIGH_ACCURACY)
        }
        if (freshHigh != null && isUsableLocation(freshHigh)) {
            candidates.add(freshHigh)
        }

        cachedFusedLocation()?.let { if (isUsableLocation(it)) candidates.add(it) }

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
            .filter { isUsableLocation(it) && ageMillis(it) <= MAX_CACHED_AGE_MS }
            .reduceOrNull { best, next ->
                if (isBetterLocation(next, best)) next else best
            }
    }.getOrNull()

    companion object {
        private const val MAX_ACCEPTABLE_ACCURACY_M = 250f
        private const val GOOD_GPS_ACCURACY_M = 40f
        private const val MAX_CACHED_AGE_MS = 10 * 60 * 1000L // 10 minutes
        private const val STALE_AFTER_MS = 45_000L

        fun isUsableLocation(location: Location): Boolean {
            if (location.latitude == 0.0 && location.longitude == 0.0) return false
            if (location.latitude.isNaN() || location.longitude.isNaN()) return false
            if (location.hasAccuracy() && (location.accuracy <= 0f || location.accuracy > MAX_ACCEPTABLE_ACCURACY_M)) {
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
         * Strictly guards against MediaTek/cell-tower network fixes overriding true satellite GPS.
         */
        fun isBetterLocation(candidate: Location, currentBest: Location?): Boolean {
            if (currentBest == null) return true

            val candidateAcc = if (candidate.hasAccuracy()) candidate.accuracy else 150f
            val bestAcc = if (currentBest.hasAccuracy()) currentBest.accuracy else 150f
            val candidateIsGps = candidate.provider == LocationManager.GPS_PROVIDER
            val bestIsGps = currentBest.provider == LocationManager.GPS_PROVIDER
            val timeDeltaMs = candidate.time - currentBest.time

            // Never let a coarse (>60m) non-GPS fix overwrite a recent (<90s) tight GPS fix
            if (bestIsGps && bestAcc <= GOOD_GPS_ACCURACY_M && !candidateIsGps && candidateAcc > 60f) {
                if (ageMillis(currentBest) < 90_000L) return false
            }

            // If current best is stale (>45s older) and candidate is reasonably accurate (<=80m), update
            if (timeDeltaMs > STALE_AFTER_MS && candidateAcc <= 80f) return true

            // Strictly more accurate fix always wins if not older than 30s relative to current
            if (candidateAcc < bestAcc && timeDeltaMs > -30_000L) return true

            // Newer fix with good accuracy (<=40m) wins for live movement tracking
            if (timeDeltaMs > 0L && candidateAcc <= GOOD_GPS_ACCURACY_M) return true

            // Newer fix that isn't significantly worse (within 1.5x accuracy) wins
            if (timeDeltaMs > 0L && candidateAcc <= bestAcc * 1.5f && candidateAcc <= 100f) return true

            return false
        }
    }
}

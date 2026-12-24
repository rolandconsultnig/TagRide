package com.tagride.app.data.repository

import android.annotation.SuppressLint
import android.content.Context
import android.location.Location
import android.location.LocationManager
import com.google.android.gms.location.FusedLocationProviderClient
import com.google.android.gms.location.Priority
import com.google.android.gms.tasks.CancellationTokenSource
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withTimeoutOrNull
import kotlin.coroutines.resume

class LocationRepository(
    private val context: Context,
    private val client: FusedLocationProviderClient,
) {
    /**
     * Fetches a live GPS/network coordinate fix via Google Play FusedLocationProvider,
     * falling back to cached Fused location and Android's native LocationManager
     * (GPS / Network / Passive) so indoor tablets reliably obtain coordinates.
     */
    @SuppressLint("MissingPermission")
    suspend fun lastLocation(): Location? {
        val freshHigh = withTimeoutOrNull(4000L) {
            currentLocationWithPriority(Priority.PRIORITY_HIGH_ACCURACY)
        }
        if (freshHigh != null) return freshHigh

        val freshBalanced = withTimeoutOrNull(3000L) {
            currentLocationWithPriority(Priority.PRIORITY_BALANCED_POWER_ACCURACY)
        }
        if (freshBalanced != null) return freshBalanced

        val fusedCached = cachedLastLocation()
        if (fusedCached != null) return fusedCached

        return nativeLocationManagerLastKnown()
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
    private suspend fun cachedLastLocation(): Location? =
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
    private fun nativeLocationManagerLastKnown(): Location? = runCatching {
        val manager = context.getSystemService(Context.LOCATION_SERVICE) as? LocationManager
            ?: return@runCatching null
        val providers = listOf(
            LocationManager.GPS_PROVIDER,
            LocationManager.NETWORK_PROVIDER,
            LocationManager.PASSIVE_PROVIDER,
        )
        providers
            .mapNotNull { provider -> runCatching { manager.getLastKnownLocation(provider) }.getOrNull() }
            .maxByOrNull { it.time }
    }.getOrNull()
}

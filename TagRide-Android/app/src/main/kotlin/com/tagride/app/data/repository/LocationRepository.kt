package com.tagride.app.data.repository

import android.annotation.SuppressLint
import android.location.Location
import com.google.android.gms.location.FusedLocationProviderClient
import com.google.android.gms.location.Priority
import com.google.android.gms.tasks.CancellationTokenSource
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withTimeoutOrNull
import kotlin.coroutines.resume

class LocationRepository(
    private val client: FusedLocationProviderClient,
) {
    /**
     * Fetches a fresh GPS/network coordinate fix first, falling back to balanced
     * Wi-Fi/cell location and finally cached lastLocation so tablets and fresh
     * installs reliably get live pickup coordinates.
     */
    @SuppressLint("MissingPermission")
    suspend fun lastLocation(): Location? {
        val freshHigh = withTimeoutOrNull(4500L) {
            currentLocationWithPriority(Priority.PRIORITY_HIGH_ACCURACY)
        }
        if (freshHigh != null) return freshHigh

        val freshBalanced = withTimeoutOrNull(3500L) {
            currentLocationWithPriority(Priority.PRIORITY_BALANCED_POWER_ACCURACY)
        }
        if (freshBalanced != null) return freshBalanced

        return cachedLastLocation()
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
}

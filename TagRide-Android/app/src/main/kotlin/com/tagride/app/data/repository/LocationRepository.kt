package com.tagride.app.data.repository

import android.annotation.SuppressLint
import android.location.Location
import com.google.android.gms.location.FusedLocationProviderClient
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlin.coroutines.resume

class LocationRepository(
    private val client: FusedLocationProviderClient,
) {
    @SuppressLint("MissingPermission")
    suspend fun lastLocation(): Location? = suspendCancellableCoroutine { continuation ->
        val task = client.lastLocation
        task.addOnSuccessListener { location -> continuation.resume(location) }
        task.addOnFailureListener { continuation.resume(null) }
    }
}

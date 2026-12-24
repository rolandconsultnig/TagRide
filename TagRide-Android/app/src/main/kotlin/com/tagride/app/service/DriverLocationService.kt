package com.tagride.app.service

import android.annotation.SuppressLint
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.os.Build
import android.os.Bundle
import android.os.IBinder
import android.os.Looper
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import com.google.android.gms.location.Granularity
import com.google.android.gms.location.LocationCallback
import com.google.android.gms.location.LocationRequest
import com.google.android.gms.location.LocationResult
import com.google.android.gms.location.LocationServices
import com.google.android.gms.location.Priority
import com.tagride.app.MainActivity
import com.tagride.app.R
import com.tagride.app.data.repository.LocationRepository
import com.tagride.app.di.ServiceLocator
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch

/**
 * Foreground GPS tracking for on-duty drivers. Keeps a persistent notification,
 * requests high-accuracy fixes every few seconds and streams them to the
 * dispatch backend over the realtime socket — including when the app is
 * backgrounded.
 */
class DriverLocationService : Service() {

    private val serviceScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val fusedClient by lazy { LocationServices.getFusedLocationProviderClient(this) }
    private val locationManager by lazy { getSystemService(Context.LOCATION_SERVICE) as? LocationManager }
    private var tracking = false
    private var bestLocation: Location? = null
    private val smoother = LocationRepository.PrecisionLocationSmoother()

    private fun handleLocationFix(candidate: Location?) {
        if (candidate == null || !LocationRepository.isUsableLocation(candidate, hasExistingFix = bestLocation != null)) return
        // Reject coarse >65m network jumps when streaming driver GPS to riders
        if (candidate.hasAccuracy() && candidate.accuracy > 65f) return
        if (!LocationRepository.isBetterLocation(candidate, bestLocation)) return
        bestLocation = candidate
        val smoothed = smoother.process(candidate)
        runCatching {
            ServiceLocator.socket().updateDriverLocation(smoothed.latitude, smoothed.longitude)
        }
    }

    private val locationCallback = object : LocationCallback() {
        override fun onLocationResult(result: LocationResult) {
            val bestInBatch = result.locations
                .filter { LocationRepository.isUsableLocation(it) }
                .minByOrNull { it.accuracy }
            handleLocationFix(bestInBatch ?: result.lastLocation)
        }
    }

    private val gpsListener = object : LocationListener {
        override fun onLocationChanged(location: Location) {
            handleLocationFix(location)
        }

        @Deprecated("Required on older Android API levels")
        override fun onStatusChanged(provider: String?, status: Int, extras: Bundle?) = Unit
        override fun onProviderEnabled(provider: String) = Unit
        override fun onProviderDisabled(provider: String) = Unit
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_START -> startTracking()
            ACTION_STOP -> stopTracking()
        }
        return START_STICKY
    }

    @SuppressLint("MissingPermission")
    private fun startTracking() {
        if (tracking) return
        createNotificationChannel()
        startForegroundWithNotification()

        serviceScope.launch {
            val session = ServiceLocator.sessions().current() ?: return@launch
            runCatching { ServiceLocator.socket().connect(session.token) }
        }

        val request = LocationRequest.Builder(Priority.PRIORITY_HIGH_ACCURACY, INTERVAL_MS)
            .setGranularity(Granularity.GRANULARITY_FINE)
            .setMinUpdateIntervalMillis(MIN_INTERVAL_MS)
            .setMinUpdateDistanceMeters(MIN_DISTANCE_M)
            .setWaitForAccurateLocation(true)
            .build()
        fusedClient.requestLocationUpdates(request, locationCallback, Looper.getMainLooper())
        runCatching {
            if (locationManager?.isProviderEnabled(LocationManager.GPS_PROVIDER) == true) {
                locationManager?.requestLocationUpdates(
                    LocationManager.GPS_PROVIDER,
                    MIN_INTERVAL_MS,
                    MIN_DISTANCE_M,
                    gpsListener,
                    Looper.getMainLooper(),
                )
            }
        }
        tracking = true
    }

    private fun stopTracking() {
        if (tracking) {
            fusedClient.removeLocationUpdates(locationCallback)
            runCatching { locationManager?.removeUpdates(gpsListener) }
            tracking = false
        }
        stopForeground(STOP_FOREGROUND_REMOVE)
        stopSelf()
    }

    private fun startForegroundWithNotification() {
        val notification = buildNotification()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(
                NOTIFICATION_ID,
                notification,
                ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION,
            )
        } else {
            startForeground(NOTIFICATION_ID, notification)
        }
    }

    private fun buildNotification(): Notification {
        val openApp = PendingIntent.getActivity(
            this,
            0,
            Intent(this, MainActivity::class.java),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
        )
        val stopAction = PendingIntent.getService(
            this,
            1,
            Intent(this, DriverLocationService::class.java).setAction(ACTION_STOP),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
        )
        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle("TagRide Driver — you are online")
            .setContentText("Sharing your location with nearby riders")
            .setContentIntent(openApp)
            .addAction(0, "Go offline", stopAction)
            .setOngoing(true)
            .setCategory(NotificationCompat.CATEGORY_SERVICE)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .build()
    }

    private fun createNotificationChannel() {
        val manager = getSystemService(NOTIFICATION_SERVICE) as NotificationManager
        val channel = NotificationChannel(
            CHANNEL_ID,
            "Driver location tracking",
            NotificationManager.IMPORTANCE_LOW,
        ).apply {
            description = "Shown while you are online and sharing your location"
        }
        manager.createNotificationChannel(channel)
    }

    override fun onDestroy() {
        fusedClient.removeLocationUpdates(locationCallback)
        runCatching { locationManager?.removeUpdates(gpsListener) }
        serviceScope.cancel()
        super.onDestroy()
    }

    companion object {
        private const val ACTION_START = "com.tagride.app.action.START_TRACKING"
        private const val ACTION_STOP = "com.tagride.app.action.STOP_TRACKING"
        private const val CHANNEL_ID = "driver_location_tracking"
        private const val NOTIFICATION_ID = 1001
        private const val INTERVAL_MS = 2_000L
        private const val MIN_INTERVAL_MS = 1_500L
        private const val MIN_DISTANCE_M = 2f

        fun start(context: Context) {
            val intent = Intent(context, DriverLocationService::class.java).setAction(ACTION_START)
            ContextCompat.startForegroundService(context, intent)
        }

        fun stop(context: Context) {
            val intent = Intent(context, DriverLocationService::class.java).setAction(ACTION_STOP)
            context.startService(intent)
        }
    }
}

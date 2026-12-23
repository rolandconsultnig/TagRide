package com.tagride.app.util

import org.osmdroid.util.GeoPoint
import kotlin.math.roundToInt

/**
 * Decodes Google/OSRM precision-5 encoded polylines into OsmDroid GeoPoints.
 */
fun decodePolyline(encoded: String?): List<GeoPoint> {
    if (encoded.isNullOrBlank()) return emptyList()
    val result = ArrayList<GeoPoint>()
    var index = 0
    val len = encoded.length
    var lat = 0
    var lng = 0

    while (index < len) {
        var b: Int
        var shift = 0
        var res = 0
        do {
            b = encoded[index++].code - 63
            res = res or ((b and 0x1f) shl shift)
            shift += 5
        } while (b >= 0x20 && index < len)
        val dlat = if ((res and 1) != 0) (res shr 1).inv() else (res shr 1)
        lat += dlat

        shift = 0
        res = 0
        while (index < len) {
            b = encoded[index++].code - 63
            res = res or ((b and 0x1f) shl shift)
            shift += 5
            if (b < 0x20) break
        }
        val dlng = if ((res and 1) != 0) (res shr 1).inv() else (res shr 1)
        lng += dlng

        result.add(GeoPoint(lat / 1e5, lng / 1e5))
    }
    return result
}

fun formatStepDistance(meters: Int): String = when {
    meters <= 0 -> "Now"
    meters < 1000 -> "${meters} m"
    else -> String.format(java.util.Locale.US, "%.1f km", meters / 1000.0)
}

fun formatDurationMinutes(seconds: Int): String {
    val mins = (seconds / 60.0).roundToInt().coerceAtLeast(1)
    return if (mins >= 60) {
        val h = mins / 60
        val m = mins % 60
        if (m == 0) "${h} hr" else "${h} hr ${m} min"
    } else {
        "$mins min"
    }
}

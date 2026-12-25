package com.tagride.app.ui.components

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.Typeface
import android.graphics.drawable.BitmapDrawable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.LocationOn
import androidx.compose.material.icons.filled.Place
import androidx.compose.material.icons.filled.Star
import androidx.compose.material3.FloatingActionButton
import androidx.compose.material3.FloatingActionButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.SmallFloatingActionButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalLifecycleOwner
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import com.tagride.app.data.remote.DemandCellDto
import com.tagride.app.data.remote.RouteDetailsDto
import com.tagride.app.ui.theme.BrandMaroon
import com.tagride.app.util.LatLng
import com.tagride.app.util.decodePolyline
import org.osmdroid.tileprovider.tilesource.OnlineTileSourceBase
import org.osmdroid.tileprovider.tilesource.TileSourceFactory
import org.osmdroid.tileprovider.tilesource.XYTileSource
import org.osmdroid.util.BoundingBox
import org.osmdroid.util.GeoPoint
import org.osmdroid.util.MapTileIndex
import org.osmdroid.views.MapView
import org.osmdroid.views.overlay.Marker
import org.osmdroid.views.overlay.Polygon
import org.osmdroid.views.overlay.Polyline
import org.osmdroid.views.overlay.TilesOverlay

// 100% Free, Zero-API-Key, Zero-Payment Tile Sources with rich Nigerian street detail
private val OSM_STANDARD: OnlineTileSourceBase = object : XYTileSource(
    "OSMStandard",
    0,
    19,
    256,
    ".png",
    arrayOf("https://tile.openstreetmap.org/"),
    "© OpenStreetMap contributors",
) {
    override fun getTileURLString(pMapTileIndex: Long): String {
        val z = MapTileIndex.getZoom(pMapTileIndex)
        val x = MapTileIndex.getX(pMapTileIndex)
        val y = MapTileIndex.getY(pMapTileIndex)
        return "$baseUrl$z/$x/$y.png"
    }
}

private val ARCGIS_WORLD_STREET: OnlineTileSourceBase = object : XYTileSource(
    "ArcGISWorldStreet",
    0,
    19,
    256,
    "",
    arrayOf("https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/"),
    "© Esri, HERE, Garmin, OpenStreetMap contributors",
) {
    override fun getTileURLString(pMapTileIndex: Long): String {
        val z = MapTileIndex.getZoom(pMapTileIndex)
        val x = MapTileIndex.getX(pMapTileIndex)
        val y = MapTileIndex.getY(pMapTileIndex)
        // ArcGIS tile URLs use {z}/{y}/{x}
        return "$baseUrl$z/$y/$x"
    }
}

private val ARCGIS_SATELLITE: OnlineTileSourceBase = object : XYTileSource(
    "ArcGISSatellite",
    0,
    19,
    256,
    "",
    arrayOf("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/"),
    "© Esri World Imagery",
) {
    override fun getTileURLString(pMapTileIndex: Long): String {
        val z = MapTileIndex.getZoom(pMapTileIndex)
        val x = MapTileIndex.getX(pMapTileIndex)
        val y = MapTileIndex.getY(pMapTileIndex)
        return "$baseUrl$z/$y/$x"
    }
}

private enum class FreeMapStyle(val shortLabel: String, val tileSource: OnlineTileSourceBase) {
    STREETS("MAP", OSM_STANDARD),
    PRO_STREET("PRO", ARCGIS_WORLD_STREET),
    SATELLITE("SAT", ARCGIS_SATELLITE),
    ;

    fun next(): FreeMapStyle = entries[(ordinal + 1) % entries.size]
}

private data class DefaultHeatZone(val name: String, val lat: Double, val lng: Double, val radiusMeters: Double)

private val LAGOS_DEFAULT_HEAT_ZONES = listOf(
    DefaultHeatZone("Victoria Island — High Demand", 6.4281, 3.4219, 1800.0),
    DefaultHeatZone("Lekki Phase 1 — Busy", 6.4474, 3.4723, 1600.0),
    DefaultHeatZone("Ikeja GRA / Airport — Surge", 6.5818, 3.3461, 1800.0),
    DefaultHeatZone("Yaba & Surulere — Peak", 6.5095, 3.3711, 1500.0),
)

private fun createBadgeDrawable(
    context: Context,
    fillColor: Int,
    label: String,
    sizeDp: Int = 36,
): BitmapDrawable {
    val density = context.resources.displayMetrics.density
    val px = (sizeDp * density).toInt().coerceAtLeast(48)
    val bitmap = Bitmap.createBitmap(px, px, Bitmap.Config.ARGB_8888)
    val canvas = Canvas(bitmap)
    val cx = px / 2f
    val cy = px / 2f
    val radius = px * 0.42f

    val shadowPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = android.graphics.Color.argb(80, 0, 0, 0)
        style = Paint.Style.FILL
    }
    canvas.drawCircle(cx, cy + 2f * density, radius, shadowPaint)

    val borderPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = android.graphics.Color.WHITE
        style = Paint.Style.FILL
    }
    canvas.drawCircle(cx, cy, radius, borderPaint)

    val fillPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = fillColor
        style = Paint.Style.FILL
    }
    canvas.drawCircle(cx, cy, radius * 0.80f, fillPaint)

    val textPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = android.graphics.Color.WHITE
        textSize = px * 0.38f
        typeface = Typeface.DEFAULT_BOLD
        textAlign = Paint.Align.CENTER
    }
    val textY = cy - (textPaint.descent() + textPaint.ascent()) / 2f
    canvas.drawText(label, cx, textY, textPaint)

    return BitmapDrawable(context.resources, bitmap)
}

/**
 * Pronounced, high-contrast interactive OpenStreetMap navigation view with:
 * - Dual-cased thick road-following route polyline
 * - Distinct high-visibility custom badge markers (You/Driver, Pickup, Drop-off, Next Turn)
 * - Optional demand heatmap overlay
 * - Night driving dark map tiles toggle
 * - Recenter, Zoom +/-, and optional Voice Command mic controls
 */
@Composable
fun TagRideNavigationMap(
    location: LatLng?,
    locationAccuracyMeters: Float? = null,
    driverLocation: LatLng? = null,
    routeDetails: RouteDetailsDto? = null,
    encodedPolyline: String? = null,
    currentStepIndex: Int = 0,
    demandCells: List<DemandCellDto> = emptyList(),
    showHeatMap: Boolean = false,
    darkMapMode: Boolean = false,
    isDriverRole: Boolean = false,
    onToggleDarkMap: (() -> Unit)? = null,
    onToggleHeatMap: (() -> Unit)? = null,
    onVoiceCommandClick: (() -> Unit)? = null,
    onRecenter: (() -> Unit)? = null,
    modifier: Modifier = Modifier,
) {
    var mapView by remember { mutableStateOf<MapView?>(null) }
    var lastFramedKey by remember { mutableStateOf<String?>(null) }
    var mapStyle by remember { mutableStateOf(FreeMapStyle.STREETS) }

    val decodedPoints = remember(routeDetails?.polyline, encodedPolyline) {
        decodePolyline(routeDetails?.polyline ?: encodedPolyline)
    }

    Box(modifier = modifier) {
        AndroidView(
            modifier = Modifier.fillMaxSize(),
            factory = { context ->
                MapView(context).apply {
                    setUseDataConnection(true)
                    setTileSource(mapStyle.tileSource)
                    setMultiTouchControls(true)
                    isTilesScaledToDpi = true
                    minZoomLevel = 4.0
                    maxZoomLevel = 19.5
                    controller.setZoom(15.5)
                    controller.setCenter(
                        if (location != null) GeoPoint(location.latitude, location.longitude)
                        else GeoPoint(6.5244, 3.3792),
                    )
                    overlayManager.tilesOverlay.loadingBackgroundColor =
                        android.graphics.Color.parseColor("#E2E8F0")
                    overlayManager.tilesOverlay.loadingLineColor =
                        android.graphics.Color.parseColor("#CBD5E1")
                    overlayManager.tilesOverlay.setColorFilter(
                        if (darkMapMode && mapStyle != FreeMapStyle.SATELLITE) TilesOverlay.INVERT_COLORS else null,
                    )
                    onResume()
                    mapView = this
                }
            },
            update = { map ->
                val targetSource = mapStyle.tileSource
                if (map.tileProvider.tileSource.name() != targetSource.name()) {
                    runCatching { map.setTileSource(targetSource) }
                        .onFailure { map.setTileSource(TileSourceFactory.MAPNIK) }
                }
                map.overlayManager.tilesOverlay.setColorFilter(
                    if (darkMapMode && mapStyle != FreeMapStyle.SATELLITE) TilesOverlay.INVERT_COLORS else null,
                )

                map.overlays.clear()

                // 1. Demand Heat Map Circles (when enabled)
                if (showHeatMap) {
                    val cells = if (demandCells.isNotEmpty()) {
                        demandCells.map {
                            DefaultHeatZone("${it.requests} ride request(s)", it.lat, it.lng, 900.0)
                        }
                    } else {
                        LAGOS_DEFAULT_HEAT_ZONES
                    }
                    cells.forEach { zone ->
                        val circle = Polygon(map).apply {
                            points = Polygon.pointsAsCircle(GeoPoint(zone.lat, zone.lng), zone.radiusMeters)
                            fillPaint.color = android.graphics.Color.argb(68, 239, 68, 68)
                            outlinePaint.color = android.graphics.Color.argb(165, 220, 38, 38)
                            outlinePaint.strokeWidth = 3f
                            title = zone.name
                        }
                        map.overlays.add(circle)
                    }
                }

                // 2. Dual-layered Pronounced Route Polyline (outer white casing + bold maroon/emerald stroke)
                if (decodedPoints.size >= 2) {
                    val casing = Polyline(map).apply {
                        setPoints(decodedPoints)
                        outlinePaint.color = android.graphics.Color.WHITE
                        outlinePaint.strokeWidth = 20f
                        outlinePaint.strokeCap = Paint.Cap.ROUND
                        outlinePaint.strokeJoin = Paint.Join.ROUND
                    }
                    val mainLine = Polyline(map).apply {
                        setPoints(decodedPoints)
                        outlinePaint.color = if (isDriverRole) {
                            android.graphics.Color.parseColor("#059669") // Vivid Emerald for active driver route
                        } else {
                            android.graphics.Color.parseColor("#800000") // TagRide Maroon for rider route
                        }
                        outlinePaint.strokeWidth = 12f
                        outlinePaint.strokeCap = Paint.Cap.ROUND
                        outlinePaint.strokeJoin = Paint.Join.ROUND
                    }
                    map.overlays.add(casing)
                    map.overlays.add(mainLine)

                    // Pickup & Drop-off badges
                    val startPt = decodedPoints.first()
                    val endPt = decodedPoints.last()
                    map.overlays.add(
                        Marker(map).apply {
                            position = startPt
                            title = "Pickup Point"
                            icon = createBadgeDrawable(
                                map.context,
                                android.graphics.Color.parseColor("#15803D"),
                                "P",
                                36,
                            )
                            setAnchor(Marker.ANCHOR_CENTER, Marker.ANCHOR_CENTER)
                        },
                    )
                    map.overlays.add(
                        Marker(map).apply {
                            position = endPt
                            title = "Drop-off Destination"
                            icon = createBadgeDrawable(
                                map.context,
                                android.graphics.Color.parseColor("#800000"),
                                "D",
                                38,
                            )
                            setAnchor(Marker.ANCHOR_CENTER, Marker.ANCHOR_CENTER)
                        },
                    )

                    // Highlight Next Turn Maneuver on the map
                    val nextStep = routeDetails?.steps?.getOrNull(currentStepIndex)
                    if (nextStep != null && (nextStep.lat != 0.0 || nextStep.lng != 0.0)) {
                        map.overlays.add(
                            Marker(map).apply {
                                position = GeoPoint(nextStep.lat, nextStep.lng)
                                title = nextStep.instruction
                                icon = createBadgeDrawable(
                                    map.context,
                                    android.graphics.Color.parseColor("#D97706"),
                                    "→",
                                    32,
                                )
                                setAnchor(Marker.ANCHOR_CENTER, Marker.ANCHOR_CENTER)
                            },
                        )
                    }

                    val frameKey = "${decodedPoints.size}:${startPt.latitude}:${endPt.latitude}"
                    if (lastFramedKey != frameKey) {
                        lastFramedKey = frameKey
                        runCatching {
                            val box = BoundingBox.fromGeoPoints(decodedPoints)
                            map.post {
                                runCatching { map.zoomToBoundingBox(box, true, 120) }
                            }
                        }
                    }
                }

                // 3. Current User / Driver Location Badge + Translucent GPS Accuracy Ring
                if (location != null) {
                    val mePoint = GeoPoint(location.latitude, location.longitude)
                    val accMeters = (locationAccuracyMeters ?: 18f).toDouble().coerceIn(8.0, 200.0)
                    val accuracyRing = Polygon(map).apply {
                        points = Polygon.pointsAsCircle(mePoint, accMeters)
                        fillPaint.color = android.graphics.Color.argb(38, 29, 78, 216)
                        outlinePaint.color = android.graphics.Color.argb(120, 29, 78, 216)
                        outlinePaint.strokeWidth = 2f
                    }
                    map.overlays.add(accuracyRing)
                    map.overlays.add(
                        Marker(map).apply {
                            position = mePoint
                            title = if (isDriverRole) {
                                "Your Vehicle (±${accMeters.toInt()}m)"
                            } else {
                                "Your Location (±${accMeters.toInt()}m)"
                            }
                            icon = createBadgeDrawable(
                                map.context,
                                android.graphics.Color.parseColor("#1D4ED8"),
                                if (isDriverRole) "C" else "U",
                                38,
                            )
                            setAnchor(Marker.ANCHOR_CENTER, Marker.ANCHOR_CENTER)
                        },
                    )
                    if (decodedPoints.size < 2 && driverLocation == null) {
                        val locKey = "loc:${String.format(java.util.Locale.US, "%.4f,%.4f", location.latitude, location.longitude)}"
                        if (lastFramedKey != locKey) {
                            lastFramedKey = locKey
                            map.controller.animateTo(mePoint)
                        }
                    }
                }

                // 4. Live Moving Assigned Driver Marker (visible on Rider map during accepted/ongoing trips)
                if (!isDriverRole && driverLocation != null) {
                    val carPoint = GeoPoint(driverLocation.latitude, driverLocation.longitude)
                    map.overlays.add(
                        Marker(map).apply {
                            position = carPoint
                            title = "Your Driver (Live)"
                            icon = createBadgeDrawable(
                                map.context,
                                android.graphics.Color.parseColor("#059669"),
                                "CAR",
                                42,
                            )
                            setAnchor(Marker.ANCHOR_CENTER, Marker.ANCHOR_CENTER)
                        },
                    )
                    if (decodedPoints.size < 2) {
                        val pts = listOfNotNull(
                            location?.let { GeoPoint(it.latitude, it.longitude) },
                            carPoint,
                        )
                        val frameKey = "pickup:${String.format(java.util.Locale.US, "%.4f,%.4f", carPoint.latitude, carPoint.longitude)}"
                        if (lastFramedKey != frameKey) {
                            lastFramedKey = frameKey
                            if (pts.size >= 2) {
                                runCatching {
                                    val box = BoundingBox.fromGeoPoints(pts)
                                    map.post { runCatching { map.zoomToBoundingBox(box, true, 140) } }
                                }
                            } else {
                                map.controller.animateTo(carPoint)
                            }
                        }
                    }
                }

                map.invalidate()
            },
        )

        // Floating Right-Side Map & Voice Command Controls
        Column(
            verticalArrangement = Arrangement.spacedBy(8.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            modifier = Modifier
                .align(Alignment.CenterEnd)
                .padding(end = 12.dp),
        ) {
            if (onVoiceCommandClick != null) {
                FloatingActionButton(
                    onClick = onVoiceCommandClick,
                    shape = CircleShape,
                    containerColor = BrandMaroon,
                    contentColor = Color.White,
                    elevation = FloatingActionButtonDefaults.elevation(defaultElevation = 6.dp),
                    modifier = Modifier.size(48.dp),
                ) {
                    Text("MIC", fontSize = 11.sp, fontWeight = FontWeight.ExtraBold)
                }
            }

            SmallFloatingActionButton(
                onClick = { mapView?.controller?.zoomIn() },
                shape = CircleShape,
                containerColor = Color.White,
                contentColor = Color(0xFF0F172A),
            ) {
                Icon(Icons.Filled.Add, contentDescription = "Zoom in", modifier = Modifier.size(18.dp))
            }

            SmallFloatingActionButton(
                onClick = { mapView?.controller?.zoomOut() },
                shape = CircleShape,
                containerColor = Color.White,
                contentColor = Color(0xFF0F172A),
            ) {
                Text("−", fontSize = 20.sp, fontWeight = FontWeight.Bold)
            }

            SmallFloatingActionButton(
                onClick = {
                    onRecenter?.invoke()
                    val map = mapView ?: return@SmallFloatingActionButton
                    if (decodedPoints.size >= 2) {
                        runCatching {
                            map.zoomToBoundingBox(BoundingBox.fromGeoPoints(decodedPoints), true, 120)
                        }
                    } else if (location != null) {
                        map.controller.animateTo(GeoPoint(location.latitude, location.longitude))
                        map.controller.setZoom(16.0)
                    }
                },
                shape = CircleShape,
                containerColor = Color.White,
                contentColor = BrandMaroon,
            ) {
                Icon(Icons.Filled.LocationOn, contentDescription = "Recenter", modifier = Modifier.size(18.dp))
            }

            SmallFloatingActionButton(
                onClick = { mapStyle = mapStyle.next() },
                shape = CircleShape,
                containerColor = if (mapStyle == FreeMapStyle.STREETS) Color.White else BrandMaroon,
                contentColor = if (mapStyle == FreeMapStyle.STREETS) Color(0xFF0F172A) else Color.White,
            ) {
                Text(mapStyle.shortLabel, fontSize = 10.sp, fontWeight = FontWeight.ExtraBold)
            }

            if (onToggleHeatMap != null) {
                SmallFloatingActionButton(
                    onClick = onToggleHeatMap,
                    shape = CircleShape,
                    containerColor = if (showHeatMap) Color(0xFFEA580C) else Color.White,
                    contentColor = if (showHeatMap) Color.White else Color(0xFF0F172A),
                ) {
                    Icon(Icons.Filled.Place, contentDescription = "Heat Map", modifier = Modifier.size(18.dp))
                }
            }

            if (onToggleDarkMap != null) {
                SmallFloatingActionButton(
                    onClick = onToggleDarkMap,
                    shape = CircleShape,
                    containerColor = if (darkMapMode) Color(0xFF0F172A) else Color.White,
                    contentColor = if (darkMapMode) Color(0xFFFACC15) else Color(0xFF0F172A),
                ) {
                    Icon(Icons.Filled.Star, contentDescription = "Night Map", modifier = Modifier.size(18.dp))
                }
            }
        }
    }

    val lifecycleOwner = LocalLifecycleOwner.current
    DisposableEffect(lifecycleOwner) {
        val observer = LifecycleEventObserver { _, event ->
            when (event) {
                Lifecycle.Event.ON_RESUME -> mapView?.onResume()
                Lifecycle.Event.ON_PAUSE -> mapView?.onPause()
                else -> Unit
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose {
            lifecycleOwner.lifecycle.removeObserver(observer)
            mapView?.onDetach()
        }
    }
}

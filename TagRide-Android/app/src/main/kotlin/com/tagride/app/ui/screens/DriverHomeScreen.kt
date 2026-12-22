package com.tagride.app.ui.screens

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Call
import androidx.compose.material.icons.filled.DateRange
import androidx.compose.material.icons.filled.ExitToApp
import androidx.compose.material.icons.filled.LocationOn
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.Place
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.tagride.app.data.remote.DemandCellDto
import com.tagride.app.data.remote.RideDto
import com.tagride.app.R
import com.tagride.app.di.ServiceLocator
import com.tagride.app.service.DriverLocationService
import com.tagride.app.util.formatCurrency
import com.tagride.app.ui.theme.BrandMaroon
import com.tagride.app.ui.theme.Danger
import com.tagride.app.ui.theme.Muted
import com.tagride.app.ui.theme.Success
import com.tagride.app.viewmodel.DriverUiState
import com.tagride.app.viewmodel.DriverViewModel
import org.osmdroid.tileprovider.tilesource.TileSourceFactory
import org.osmdroid.util.GeoPoint
import org.osmdroid.views.MapView
import org.osmdroid.views.overlay.Marker
import org.osmdroid.views.overlay.Polygon

@Composable
fun DriverHomeScreen(
    onSignedOut: () -> Unit,
    onOpenProfile: () -> Unit = {},
    viewModel: DriverViewModel = viewModel(factory = ServiceLocator.driverViewModelFactory),
) {
    val state by viewModel.state.collectAsStateWithLifecycle()
    val context = LocalContext.current
    val snackbarHostState = remember { SnackbarHostState() }
    var showSosConfirm by remember { mutableStateOf(false) }
    var showHistory by remember { mutableStateOf(false) }

    val notificationPermissionLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission(),
    ) { }

    val setOnline: (Boolean) -> Unit = { online ->
        viewModel.toggleOnline(online)
        if (online) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
                ContextCompat.checkSelfPermission(
                    context,
                    Manifest.permission.POST_NOTIFICATIONS,
                ) != PackageManager.PERMISSION_GRANTED
            ) {
                notificationPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
            }
            DriverLocationService.start(context)
        } else {
            DriverLocationService.stop(context)
        }
    }

    val permissionLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions(),
    ) { granted ->
        if (granted.values.any { it }) viewModel.refreshLocation()
    }

    LaunchedEffect(Unit) {
        val fine = ContextCompat.checkSelfPermission(
            context,
            Manifest.permission.ACCESS_FINE_LOCATION,
        ) == PackageManager.PERMISSION_GRANTED
        if (!fine) {
            permissionLauncher.launch(
                arrayOf(
                    Manifest.permission.ACCESS_FINE_LOCATION,
                    Manifest.permission.ACCESS_COARSE_LOCATION,
                ),
            )
        } else {
            viewModel.refreshLocation()
        }
    }

    LaunchedEffect(state.signedOut) {
        if (state.signedOut) onSignedOut()
    }

    LaunchedEffect(state.error) {
        state.error?.let {
            snackbarHostState.showSnackbar(it)
            viewModel.clearError()
        }
    }

    LaunchedEffect(state.message) {
        state.message?.let {
            snackbarHostState.showSnackbar(it)
            viewModel.clearMessage()
        }
    }

    if (showHistory) {
        DriverHistoryScreen(
            driver = state.driver,
            stats = state.stats,
            onBack = { showHistory = false },
        )
        return
    }

    if (state.chatOpen && state.activeRide != null) {
        ChatScreen(
            participantName = "Rider Chat",
            currentRole = "driver",
            messages = state.chatMessages,
            loading = state.chatLoading,
            onSendMessage = viewModel::sendChatMessage,
            onBack = viewModel::closeChat,
        )
        return
    }

    Scaffold(
        snackbarHost = { SnackbarHost(snackbarHostState) },
        topBar = {
            DriverTopBar(
                state = state,
                onToggleOnline = setOnline,
                onOpenWallet = viewModel::openWalletDialog,
                onOpenHistory = { showHistory = true },
                onOpenProfile = onOpenProfile,
                onLogout = {
                    DriverLocationService.stop(context)
                    viewModel.signOut()
                },
            )
        },
    ) { innerPadding ->
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding),
        ) {
            DriverMapView(
                location = state.location,
                modifier = Modifier.fillMaxSize(),
                demandCells = if (state.isOnline && state.activeRide == null) {
                    state.demandCells
                } else {
                    emptyList()
                },
            )

            // Bottom Active Ride Panel
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .align(Alignment.BottomCenter),
            ) {
                if (state.activeRide != null) {
                    ActiveDriverRidePanel(
                        ride = state.activeRide!!,
                        status = state.rideStatus ?: state.activeRide!!.status,
                        otp = state.otpInput,
                        loading = state.loading,
                        onOtpChange = viewModel::onOtpChange,
                        onStartTrip = viewModel::startTrip,
                        onEndTrip = viewModel::endTrip,
                        onOpenChat = viewModel::openChat,
                        onTriggerSos = { showSosConfirm = true },
                        onNavigate = { destination ->
                            val intent = Intent(
                                Intent.ACTION_VIEW,
                                Uri.parse("google.navigation:q=" + Uri.encode(destination)),
                            ).apply { setPackage("com.google.android.apps.maps") }
                            if (intent.resolveActivity(context.packageManager) != null) {
                                context.startActivity(intent)
                            } else {
                                val generic = Intent(
                                    Intent.ACTION_VIEW,
                                    Uri.parse("geo:0,0?q=" + Uri.encode(destination)),
                                )
                                context.startActivity(generic)
                            }
                        },
                    )
                } else if (!state.isOnline) {
                    OfflineCard(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(16.dp),
                        onGoOnline = { setOnline(true) },
                    )
                }
            }

            // Incoming Ride Request Alert Dialog
            state.incomingRide?.let { incoming ->
                IncomingRideDialog(
                    ride = incoming,
                    countdown = state.countdown,
                    loading = state.loading,
                    onAccept = viewModel::acceptIncomingRide,
                    onDecline = viewModel::declineIncomingRide,
                )
            }
        }

        if (showSosConfirm) {
            SosConfirmDialog(
                onConfirmSos = {
                    showSosConfirm = false
                    viewModel.triggerSos()
                    runCatching {
                        context.startActivity(Intent(Intent.ACTION_DIAL, Uri.parse("tel:112")))
                    }
                },
                onDismiss = { showSosConfirm = false },
            )
        }

        if (state.showWalletDialog) {
            WalletDialog(
                wallet = state.driver?.wallet ?: com.tagride.app.data.remote.WalletDto(),
                onDismiss = viewModel::closeWalletDialog,
            )
        }

        if (state.showRatingDialog && state.completedRideToRate != null) {
            RatingDialog(
                targetName = "Passenger",
                onRate = viewModel::rateRide,
                onDismiss = viewModel::dismissRatingDialog,
            )
        }
    }
}

@Composable
private fun DriverTopBar(
    state: DriverUiState,
    onToggleOnline: (Boolean) -> Unit,
    onOpenWallet: () -> Unit,
    onOpenHistory: () -> Unit,
    onOpenProfile: () -> Unit,
    onLogout: () -> Unit,
) {
    Surface(color = MaterialTheme.colorScheme.surface, shadowElevation = 2.dp) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp, vertical = 12.dp),
        ) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = "TAGRIDE DRIVER",
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.secondary,
                    )
                    Text(
                        text = state.driver?.fullname?.displayName?.ifBlank { "Driver" } ?: "Driver",
                        style = MaterialTheme.typography.titleLarge,
                        color = MaterialTheme.colorScheme.onSurface,
                        maxLines = 1,
                    )
                    Text(
                        text = state.driver?.vehicle?.let {
                            "${it.color} ${it.type.uppercase()} · ${it.number}"
                        } ?: "Your driver workspace",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        maxLines = 1,
                    )
                }
                IconButton(onClick = onOpenHistory) {
                    Icon(Icons.Filled.DateRange, contentDescription = "Trips and earnings")
                }
                IconButton(onClick = onOpenProfile) {
                    Icon(Icons.Filled.Person, contentDescription = "My profile")
                }
                IconButton(onClick = onLogout) {
                    Icon(Icons.Filled.ExitToApp, contentDescription = "Log out")
                }
            }

            Spacer(Modifier.height(12.dp))
            Row(verticalAlignment = Alignment.CenterVertically) {
                Surface(
                    color = if (state.isOnline) {
                        MaterialTheme.colorScheme.tertiaryContainer
                    } else {
                        MaterialTheme.colorScheme.surfaceVariant
                    },
                    contentColor = if (state.isOnline) {
                        MaterialTheme.colorScheme.onTertiaryContainer
                    } else {
                        MaterialTheme.colorScheme.onSurfaceVariant
                    },
                    shape = RoundedCornerShape(12.dp),
                ) {
                    Text(
                        text = if (state.isOnline) "Online" else "Offline",
                        style = MaterialTheme.typography.labelMedium,
                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                    )
                }
                Switch(
                    checked = state.isOnline,
                    onCheckedChange = onToggleOnline,
                    colors = SwitchDefaults.colors(
                        checkedThumbColor = Color.White,
                        checkedTrackColor = MaterialTheme.colorScheme.secondary,
                        uncheckedThumbColor = MaterialTheme.colorScheme.surface,
                        uncheckedTrackColor = MaterialTheme.colorScheme.outline,
                    ),
                )
                Spacer(Modifier.weight(1f))
                Surface(
                    shape = RoundedCornerShape(12.dp),
                    color = MaterialTheme.colorScheme.secondaryContainer,
                    contentColor = MaterialTheme.colorScheme.onSecondaryContainer,
                    modifier = Modifier.clickable { onOpenWallet() },
                ) {
                    Text(
                        text = formatCurrency(state.driver?.wallet?.balance),
                        style = MaterialTheme.typography.labelLarge,
                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 9.dp),
                    )
                }
                Spacer(Modifier.width(10.dp))
                Text(
                    text = "★ ${String.format(java.util.Locale.US, "%.1f", state.driver?.rating ?: 5.0)}",
                    color = MaterialTheme.colorScheme.onSurface,
                    style = MaterialTheme.typography.labelLarge,
                )
            }
        }
    }
}

@Composable
private fun OfflineCard(modifier: Modifier = Modifier, onGoOnline: () -> Unit) {
    Card(
        shape = RoundedCornerShape(28.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        elevation = CardDefaults.cardElevation(defaultElevation = 10.dp),
        modifier = modifier,
    ) {
        Column(modifier = Modifier.fillMaxWidth().padding(22.dp)) {
            com.tagride.app.ui.components.TagRideStatusPill(text = "YOU ARE OFFLINE")
            Spacer(Modifier.height(12.dp))
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = "Ready for your next trip?",
                        style = MaterialTheme.typography.headlineMedium,
                    )
                    Spacer(Modifier.height(6.dp))
                    Text(
                        text = "Go online when you want to receive nearby requests. You stay in control of your availability.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = Muted,
                    )
                }
                Image(
                    painter = painterResource(R.drawable.tagride_car),
                    contentDescription = null,
                    contentScale = ContentScale.Fit,
                    modifier = Modifier.size(width = 108.dp, height = 82.dp),
                )
            }
            Spacer(Modifier.height(18.dp))
            Button(
                onClick = onGoOnline,
                colors = ButtonDefaults.buttonColors(containerColor = Success),
                shape = RoundedCornerShape(16.dp),
                modifier = Modifier.fillMaxWidth().height(54.dp),
            ) {
                Text("Go online", style = MaterialTheme.typography.labelLarge)
            }
        }
    }
}

@Composable
private fun IncomingRideDialog(
    ride: RideDto,
    countdown: Int,
    loading: Boolean,
    onAccept: () -> Unit,
    onDecline: () -> Unit,
) {
    AlertDialog(
        onDismissRequest = onDecline,
        shape = RoundedCornerShape(24.dp),
        containerColor = MaterialTheme.colorScheme.surface,
        title = {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
                modifier = Modifier.fillMaxWidth(),
            ) {
                Text(
                    text = "New ride request",
                    style = MaterialTheme.typography.titleLarge,
                )
                Surface(
                    color = MaterialTheme.colorScheme.errorContainer,
                    contentColor = MaterialTheme.colorScheme.onErrorContainer,
                    shape = RoundedCornerShape(50),
                ) {
                    Text(
                        text = "${countdown}s",
                        style = MaterialTheme.typography.labelLarge,
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                    )
                }
            }
        },
        text = {
            Column(modifier = Modifier.fillMaxWidth()) {
                Text("Estimated fare", style = MaterialTheme.typography.labelLarge, color = Muted)
                Text(
                    text = formatCurrency(ride.fare),
                    style = MaterialTheme.typography.headlineLarge,
                    color = MaterialTheme.colorScheme.secondary,
                )
                Spacer(Modifier.height(18.dp))
                Row(verticalAlignment = Alignment.Top) {
                    Icon(Icons.Filled.Place, contentDescription = null, tint = Success, modifier = Modifier.size(20.dp))
                    Spacer(Modifier.width(10.dp))
                    Column {
                        Text("PICKUP", style = MaterialTheme.typography.labelSmall, color = Muted)
                        Text(text = ride.pickup, style = MaterialTheme.typography.bodyLarge)
                    }
                }
                Spacer(Modifier.height(14.dp))
                Row(verticalAlignment = Alignment.Top) {
                    Icon(Icons.Filled.LocationOn, contentDescription = null, tint = Danger, modifier = Modifier.size(20.dp))
                    Spacer(Modifier.width(10.dp))
                    Column {
                        Text("DROP-OFF", style = MaterialTheme.typography.labelSmall, color = Muted)
                        Text(text = ride.destination, style = MaterialTheme.typography.bodyLarge)
                    }
                }
            }
        },
        confirmButton = {
            Button(
                onClick = onAccept,
                enabled = !loading,
                colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.secondary),
                shape = RoundedCornerShape(14.dp),
                modifier = Modifier.height(48.dp),
            ) {
                if (loading) {
                    CircularProgressIndicator(color = Color.White, modifier = Modifier.size(18.dp))
                } else {
                    Text("Accept trip")
                }
            }
        },
        dismissButton = {
            OutlinedButton(
                onClick = onDecline,
                enabled = !loading,
                shape = RoundedCornerShape(14.dp),
                modifier = Modifier.height(48.dp),
            ) {
                Text("Decline")
            }
        },
    )
}

@Composable
private fun ActiveDriverRidePanel(
    ride: RideDto,
    status: String,
    otp: String,
    loading: Boolean,
    onOtpChange: (String) -> Unit,
    onStartTrip: () -> Unit,
    onEndTrip: () -> Unit,
    onOpenChat: () -> Unit,
    onTriggerSos: () -> Unit,
    onNavigate: (String) -> Unit,
) {
    Surface(
        color = MaterialTheme.colorScheme.surface,
        shape = RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp),
        shadowElevation = 16.dp,
        modifier = Modifier.fillMaxWidth(),
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(20.dp)
                .verticalScroll(rememberScrollState()),
        ) {
            com.tagride.app.ui.components.TagRideStatusPill(
                text = if (status == "accepted") "NEXT: PICK UP RIDER" else "TRIP IN PROGRESS",
                tone = if (status == "ongoing") {
                    com.tagride.app.ui.components.TagRideStatusTone.POSITIVE
                } else {
                    com.tagride.app.ui.components.TagRideStatusTone.BRAND
                },
            )
            Spacer(Modifier.height(10.dp))
            Row(verticalAlignment = Alignment.Top, modifier = Modifier.fillMaxWidth()) {
                Text(
                    text = if (status == "accepted") "Head to pickup" else "Take your rider to the destination",
                    style = MaterialTheme.typography.headlineMedium,
                    modifier = Modifier.weight(1f),
                )
                Spacer(Modifier.width(12.dp))
                Column(horizontalAlignment = Alignment.End) {
                    Text("Fare", style = MaterialTheme.typography.labelMedium, color = Muted)
                    Text(
                        text = formatCurrency(ride.fare),
                        style = MaterialTheme.typography.titleLarge,
                        color = BrandMaroon,
                    )
                }
            }

            Spacer(Modifier.height(16.dp))
            Surface(
                color = MaterialTheme.colorScheme.surfaceVariant,
                shape = RoundedCornerShape(16.dp),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Column(modifier = Modifier.padding(14.dp)) {
                    Text("PICKUP", style = MaterialTheme.typography.labelSmall, color = Success)
                    Text(text = ride.pickup, style = MaterialTheme.typography.bodyMedium)
                    Spacer(Modifier.height(10.dp))
                    Text("DROP-OFF", style = MaterialTheme.typography.labelSmall, color = BrandMaroon)
                    Text(text = ride.destination, style = MaterialTheme.typography.bodyMedium)
                }
            }

            Spacer(Modifier.height(16.dp))
            Row(
                horizontalArrangement = Arrangement.spacedBy(10.dp),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Button(
                    onClick = {
                        val dest = if (status == "accepted") ride.pickup else ride.destination
                        onNavigate(dest)
                    },
                    shape = RoundedCornerShape(14.dp),
                    colors = ButtonDefaults.buttonColors(
                        containerColor = com.tagride.app.ui.theme.DriverAccent,
                    ),
                    modifier = Modifier.weight(1f).height(50.dp),
                ) {
                    Icon(Icons.Filled.PlayArrow, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(4.dp))
                    Text("Navigate")
                }
                OutlinedButton(
                    onClick = onOpenChat,
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier.weight(1f).height(50.dp),
                ) {
                    Text("Chat with rider")
                }
            }

            Spacer(Modifier.height(16.dp))
            if (status == "accepted") {
                Text(
                    text = "Confirm the rider's 6-digit OTP to start",
                    style = MaterialTheme.typography.titleSmall,
                )
                Spacer(Modifier.height(8.dp))
                Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth()) {
                    OutlinedTextField(
                        value = otp,
                        onValueChange = onOtpChange,
                        placeholder = { Text("6-digit OTP") },
                        singleLine = true,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                        modifier = Modifier.weight(1f),
                    )
                    Spacer(Modifier.width(10.dp))
                    Button(
                        onClick = onStartTrip,
                        enabled = otp.length == 6 && !loading,
                        colors = ButtonDefaults.buttonColors(containerColor = Success),
                        shape = RoundedCornerShape(14.dp),
                        modifier = Modifier.height(52.dp),
                    ) {
                        if (loading) {
                            CircularProgressIndicator(color = Color.White, modifier = Modifier.size(18.dp))
                        } else {
                            Text("Start trip")
                        }
                    }
                }
            } else if (status == "ongoing") {
                Button(
                    onClick = onEndTrip,
                    enabled = !loading,
                    colors = ButtonDefaults.buttonColors(containerColor = Success),
                    shape = RoundedCornerShape(16.dp),
                    modifier = Modifier.fillMaxWidth().height(54.dp),
                ) {
                    if (loading) {
                        CircularProgressIndicator(color = Color.White, modifier = Modifier.size(18.dp))
                    } else {
                        Text("Complete trip · Collect ${formatCurrency(ride.fare)}")
                    }
                }
            }

            if (status == "accepted" || status == "ongoing") {
                Spacer(Modifier.height(10.dp))
                Button(
                    onClick = onTriggerSos,
                    colors = ButtonDefaults.buttonColors(containerColor = Danger),
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier.fillMaxWidth().height(50.dp),
                ) {
                    Icon(
                        imageVector = Icons.Filled.Warning,
                        contentDescription = "SOS",
                        tint = Color.White,
                        modifier = Modifier.size(18.dp),
                    )
                    Spacer(Modifier.width(8.dp))
                    Text("Emergency SOS", color = Color.White, fontWeight = FontWeight.Bold)
                }
            }
        }
    }
}

@Composable
private fun DriverMapView(
    location: com.tagride.app.util.LatLng?,
    modifier: Modifier = Modifier,
    demandCells: List<DemandCellDto> = emptyList(),
) {
    AndroidView(
        modifier = modifier,
        factory = { ctx ->
            MapView(ctx).apply {
                setTileSource(TileSourceFactory.MAPNIK)
                setMultiTouchControls(true)
                controller.setZoom(16.0)
            }
        },
        update = { map ->
            map.overlays.removeAll { it is Marker || it is Polygon }

            demandCells.forEach { cell ->
                val circle = Polygon(map).apply {
                    points = Polygon.pointsAsCircle(
                        GeoPoint(cell.lat, cell.lng),
                        600.0,
                    )
                    fillPaint.color = android.graphics.Color.argb(
                        (40 + (cell.requests.coerceAtMost(10) * 12)).coerceAtMost(160),
                        255,
                        87,
                        34,
                    )
                    outlinePaint.color = android.graphics.Color.argb(120, 255, 87, 34)
                    outlinePaint.strokeWidth = 2f
                    title = "${cell.requests} recent request(s)"
                }
                map.overlays.add(circle)
            }

            if (location != null) {
                val point = GeoPoint(location.latitude, location.longitude)
                map.controller.setCenter(point)
                val marker = Marker(map).apply {
                    position = point
                    title = "Your Location"
                    setAnchor(Marker.ANCHOR_CENTER, Marker.ANCHOR_BOTTOM)
                }
                map.overlays.add(marker)
            }
            map.invalidate()
        },
    )
}

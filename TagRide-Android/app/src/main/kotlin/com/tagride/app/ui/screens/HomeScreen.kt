package com.tagride.app.ui.screens

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.shape.CircleShape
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
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.DateRange
import androidx.compose.material.icons.filled.Email
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.ExitToApp
import androidx.compose.material.icons.filled.Phone
import androidx.compose.material.icons.filled.Place
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLifecycleOwner
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.tagride.app.R
import com.tagride.app.di.ServiceLocator
import com.tagride.app.data.remote.DriverDto
import com.tagride.app.data.remote.RideDto
import com.tagride.app.data.remote.SavedPlaceDto
import com.tagride.app.ui.theme.BrandMaroon
import com.tagride.app.ui.theme.Danger
import com.tagride.app.ui.theme.Muted
import com.tagride.app.ui.theme.Success
import com.tagride.app.util.LatLng
import com.tagride.app.util.formatCurrency
import com.tagride.app.viewmodel.DeliveryUiState
import com.tagride.app.viewmodel.DeliveryViewModel
import com.tagride.app.viewmodel.HomeUiState
import com.tagride.app.viewmodel.HomeViewModel
import kotlinx.coroutines.delay
import org.osmdroid.tileprovider.tilesource.TileSourceFactory
import org.osmdroid.util.GeoPoint
import org.osmdroid.views.MapView
import org.osmdroid.views.overlay.Marker

@Composable
fun HomeScreen(
    onSignedOut: () -> Unit,
    onOpenProfile: () -> Unit = {},
    viewModel: HomeViewModel = viewModel(factory = ServiceLocator.homeViewModelFactory),
    deliveryViewModel: DeliveryViewModel = viewModel(
        factory = ServiceLocator.deliveryViewModelFactory,
    ),
) {
    val state by viewModel.state.collectAsStateWithLifecycle()
    val deliveryState by deliveryViewModel.state.collectAsStateWithLifecycle()
    val context = LocalContext.current
    val snackbarHostState = remember { SnackbarHostState() }
    var showHistory by remember { mutableStateOf(false) }
    var showSosConfirm by remember { mutableStateOf(false) }
    var selectedService by remember { mutableStateOf("ride") }

    val permissionLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions(),
    ) { granted ->
        if (granted.values.any { it }) {
            viewModel.refreshLocation()
            deliveryViewModel.refreshLocation()
        }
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
            deliveryViewModel.refreshLocation()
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

    LaunchedEffect(deliveryState.error) {
        deliveryState.error?.let {
            snackbarHostState.showSnackbar(it)
            deliveryViewModel.clearError()
        }
    }

    LaunchedEffect(deliveryState.message) {
        deliveryState.message?.let {
            snackbarHostState.showSnackbar(it)
            deliveryViewModel.clearMessage()
        }
    }

    LaunchedEffect(state.pickup, state.destination, state.activeRide, selectedService) {
        if (selectedService == "ride" &&
            state.activeRide == null &&
            state.pickup.trim().length >= 3 &&
            state.destination.trim().length >= 3
        ) {
            delay(800)
            viewModel.fetchFare()
        }
    }

    if (showHistory) {
        HistoryScreen(
            state = state,
            onBack = { showHistory = false },
            onLogout = viewModel::signOut,
            onRebook = { ride ->
                viewModel.rebook(ride)
                selectedService = "ride"
                showHistory = false
            },
        )
        return
    }

    if (state.chatOpen && state.activeRide != null) {
        val driverName = state.activeRide?.driver?.fullname?.displayName ?: "Your Driver"
        ChatScreen(
            participantName = driverName,
            currentRole = "user",
            messages = state.chatMessages,
            loading = state.chatLoading,
            onSendMessage = viewModel::sendChatMessage,
            onBack = viewModel::closeChat,
        )
        return
    }

    Scaffold(
        snackbarHost = { SnackbarHost(snackbarHostState) },
        containerColor = MaterialTheme.colorScheme.background,
    ) { innerPadding ->
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding),
        ) {
            // The osmdroid MapView is a real Android view and always draws above
            // Compose content composed before it, so it goes first and all UI chrome
            // is composed after it.
            TagRideMap(location = state.location, modifier = Modifier.fillMaxSize())

            Column(modifier = Modifier.fillMaxSize()) {
                TopBar(
                    onHistory = { showHistory = true },
                    onProfile = onOpenProfile,
                    onLogout = viewModel::signOut,
                )

                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .weight(1f),
                ) {
                    if (state.location == null) {
                        Surface(
                            color = MaterialTheme.colorScheme.surface.copy(alpha = 0.9f),
                            shape = RoundedCornerShape(8.dp),
                            modifier = Modifier
                                .align(Alignment.TopCenter)
                                .padding(12.dp),
                        ) {
                            Text(
                                text = "Enable location to see yourself on the map",
                                style = MaterialTheme.typography.bodyMedium,
                                modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                            )
                        }
                    }
                }

                if (state.activeRide != null) {
                    ActiveRidePanel(
                        ride = state.activeRide!!,
                        status = state.rideStatus ?: state.activeRide!!.status,
                        cancelling = state.cancellingRide,
                        onCancel = viewModel::cancelRide,
                        onDone = viewModel::dismissRide,
                        onOpenChat = viewModel::openChat,
                        onTriggerSos = { showSosConfirm = true },
                    )
                } else if (deliveryState.currentDelivery != null) {
                    DeliveryStatusPanel(
                        state = deliveryState,
                        viewModel = deliveryViewModel,
                    )
                } else {
                    BookingPanel(
                        state = state,
                        deliveryState = deliveryState,
                        deliveryViewModel = deliveryViewModel,
                        selectedService = selectedService,
                        onServiceChange = { selectedService = it },
                        onPickupChange = viewModel::onPickupChange,
                        onDestinationChange = viewModel::onDestinationChange,
                        onSelectSuggestion = viewModel::selectSuggestion,
                        onApplySavedPlace = viewModel::applySavedPlace,
                        onSavePlace = viewModel::saveCurrentDestination,
                        onVehicleChange = viewModel::onVehicleTypeChange,
                        onRequestRide = viewModel::requestRide,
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
            if (state.showRatingDialog && state.completedRideToRate != null) {
                RatingDialog(
                    targetName = state.completedRideToRate?.driver?.fullname?.displayName?.ifBlank { "Driver" } ?: "Driver",
                    onRate = viewModel::rateRide,
                    onDismiss = viewModel::dismissRatingDialog,
                )
            }
        }

    }
}

@Composable
private fun TopBar(onHistory: () -> Unit, onProfile: () -> Unit, onLogout: () -> Unit) {
    Surface(color = MaterialTheme.colorScheme.surface, shadowElevation = 2.dp) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            modifier = Modifier
                .fillMaxWidth()
                .height(76.dp)
                .padding(horizontal = 16.dp),
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Image(
                    painter = painterResource(
                        if (androidx.compose.foundation.isSystemInDarkTheme()) R.drawable.tagride_logo_white
                        else R.drawable.tagride_logo,
                    ),
                    contentDescription = "TagRide Rider",
                    modifier = Modifier.size(width = 124.dp, height = 34.dp),
                )
                Text(
                    text = "RIDES, MADE SIMPLE",
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.typography.labelSmall,
                )
            }
            listOf(
                Triple(Icons.Filled.DateRange, "Ride history", onHistory),
                Triple(Icons.Filled.Person, "My profile", onProfile),
                Triple(Icons.Filled.ExitToApp, "Log out", onLogout),
            ).forEach { (icon, description, action) ->
                Surface(
                    color = MaterialTheme.colorScheme.surfaceVariant,
                    shape = CircleShape,
                    modifier = Modifier.size(44.dp),
                ) {
                    IconButton(onClick = action) {
                        Icon(
                            icon,
                            contentDescription = description,
                            tint = MaterialTheme.colorScheme.onSurface,
                            modifier = Modifier.size(20.dp),
                        )
                    }
                }
                Spacer(Modifier.width(6.dp))
            }
        }
    }
}

@Composable
private fun BookingPanel(
    state: HomeUiState,
    deliveryState: DeliveryUiState,
    deliveryViewModel: DeliveryViewModel,
    selectedService: String,
    onServiceChange: (String) -> Unit,
    onPickupChange: (String) -> Unit,
    onDestinationChange: (String) -> Unit,
    onSelectSuggestion: (String) -> Unit,
    onApplySavedPlace: (SavedPlaceDto) -> Unit,
    onSavePlace: (String) -> Unit,
    onVehicleChange: (String) -> Unit,
    onRequestRide: () -> Unit,
) {
    val fare = when (state.vehicleType) {
        "auto" -> state.fare?.auto
        else -> state.fare?.car
    }

    Surface(
        shape = RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp),
        shadowElevation = 16.dp,
        color = MaterialTheme.colorScheme.surface,
        modifier = Modifier.fillMaxWidth(),
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 20.dp, vertical = 14.dp),
        ) {
            Box(
                modifier = Modifier
                    .align(Alignment.CenterHorizontally)
                    .width(40.dp)
                    .height(4.dp)
                    .background(MaterialTheme.colorScheme.outline, RoundedCornerShape(50)),
            )
            Spacer(Modifier.height(18.dp))
            ServiceSelector(selectedService, onServiceChange)
            Spacer(Modifier.height(24.dp))
            if (selectedService == "delivery") {
                DeliveryBookingFields(
                    state = deliveryState,
                    viewModel = deliveryViewModel,
                )
            } else {
                com.tagride.app.ui.components.TagRideSectionTitle(
                    title = "Where are you going?",
                    subtitle = "Add both addresses to see your upfront fare before booking.",
                )
                Spacer(Modifier.height(18.dp))

                com.tagride.app.ui.components.TagRideTextField(
                    value = state.pickup,
                    onValueChange = onPickupChange,
                    label = "Pickup",
                    placeholder = "Current location or address",
                    leadingIcon = {
                        Box(Modifier.size(10.dp).background(Success, CircleShape))
                    },
                )
                Spacer(Modifier.height(16.dp))
                com.tagride.app.ui.components.TagRideTextField(
                    value = state.destination,
                    onValueChange = onDestinationChange,
                    label = "Destination",
                    placeholder = "Where are you going?",
                    leadingIcon = {
                        Icon(Icons.Filled.Place, contentDescription = null, tint = BrandMaroon)
                    },
                )
                SavedPlacesEditor(
                    savedPlaces = state.user?.savedPlaces.orEmpty(),
                    destination = state.destination,
                    saving = state.savingPlace,
                    onApplySavedPlace = onApplySavedPlace,
                    onSavePlace = onSavePlace,
                )

                if (state.suggestions.isNotEmpty()) {
                    Surface(
                        color = MaterialTheme.colorScheme.surfaceVariant,
                        shape = RoundedCornerShape(10.dp),
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(vertical = 4.dp),
                    ) {
                        Column(modifier = Modifier.padding(4.dp)) {
                            state.suggestions.take(4).forEach { item ->
                                Text(
                                    text = item,
                                    style = MaterialTheme.typography.bodySmall,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clickable { onSelectSuggestion(item) }
                                        .padding(horizontal = 10.dp, vertical = 8.dp),
                                )
                            }
                        }
                    }
                }

                Spacer(Modifier.height(12.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    VehicleChip("auto", "Auto", state.vehicleType, onVehicleChange)
                    VehicleChip("car", "Car", state.vehicleType, onVehicleChange)
                }

                Spacer(Modifier.height(12.dp))
                Surface(
                    color = if (state.fareError != null) {
                        MaterialTheme.colorScheme.errorContainer
                    } else {
                        MaterialTheme.colorScheme.primaryContainer
                    },
                    shape = RoundedCornerShape(16.dp),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Column(modifier = Modifier.padding(14.dp)) {
                        when {
                            state.fareLoading -> Text(
                                "Checking your upfront fare…",
                                color = Muted,
                                style = MaterialTheme.typography.bodyMedium,
                            )
                            fare != null -> {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Text(
                                        "Estimated fare",
                                        color = Muted,
                                        style = MaterialTheme.typography.labelLarge,
                                        modifier = Modifier.weight(1f),
                                    )
                                    Text(
                                        formatCurrency(fare),
                                        color = BrandMaroon,
                                        style = MaterialTheme.typography.headlineMedium,
                                    )
                                }
                                state.fareBreakdown[state.vehicleType]?.let { component ->
                                    Spacer(Modifier.height(4.dp))
                                    Text(
                                        "Base ${formatCurrency(component.base)} · " +
                                            "Distance ${formatCurrency(component.distance)} · " +
                                            "Time ${formatCurrency(component.time)}",
                                        color = Muted,
                                        style = MaterialTheme.typography.bodySmall,
                                    )
                                }
                            }
                            state.fareError != null -> Text(
                                text = state.fareError,
                                color = MaterialTheme.colorScheme.error,
                                style = MaterialTheme.typography.bodyMedium,
                            )
                            else -> Text(
                                "Your fare breakdown will appear here before you book.",
                                color = Muted,
                                style = MaterialTheme.typography.bodyMedium,
                            )
                        }
                    }
                }

                Spacer(Modifier.height(12.dp))
                PrimaryButton(
                    label = "Find a ride",
                    loading = state.creatingRide,
                    enabled = state.pickup.trim().length >= 3 && state.destination.trim().length >= 3,
                    onClick = onRequestRide,
                )
            }
        }
    }
}

@Composable
private fun SavedPlacesEditor(
    savedPlaces: List<SavedPlaceDto>,
    destination: String,
    saving: Boolean,
    onApplySavedPlace: (SavedPlaceDto) -> Unit,
    onSavePlace: (String) -> Unit,
) {
    val quickPlaces = savedPlaces.filter { it.label in setOf("home", "work", "school") }.take(3)
    if (quickPlaces.isNotEmpty()) {
        Spacer(Modifier.height(8.dp))
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            quickPlaces.forEach { place ->
                FilterChip(
                    selected = destination == place.address,
                    onClick = { onApplySavedPlace(place) },
                    label = { Text(place.label.replaceFirstChar { it.uppercase() }) },
                )
            }
        }
    }

    if (destination.trim().length >= 3) {
        Spacer(Modifier.height(4.dp))
        Text(
            "Save current destination as",
            color = Muted,
            style = MaterialTheme.typography.bodySmall,
        )
        Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
            listOf("home", "work", "school").forEach { label ->
                TextButton(
                    onClick = { onSavePlace(label) },
                    enabled = !saving,
                ) {
                    Text(label.replaceFirstChar { it.uppercase() })
                }
            }
        }
    }

    if (saving) {
        Text(
            "Saving place…",
            color = Muted,
            style = MaterialTheme.typography.bodySmall,
        )
    }
}

@Composable
private fun ServiceArtwork(selectedService: String) {
    val isDelivery = selectedService == "delivery"
    Surface(
        color = BrandMaroon.copy(alpha = 0.06f),
        shape = RoundedCornerShape(14.dp),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp),
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = if (isDelivery) "Small-parcel delivery" else "Passenger rides",
                    style = MaterialTheme.typography.titleSmall,
                    color = BrandMaroon,
                    fontWeight = FontWeight.SemiBold,
                )
                Text(
                    text = if (isDelivery) "Motorcycle couriers • up to 10 kg" else "A comfortable ride across town",
                    style = MaterialTheme.typography.bodySmall,
                    color = Muted,
                )
            }
            Image(
                painter = painterResource(
                    if (isDelivery) R.drawable.tagride_delivery_bike else R.drawable.tagride_car,
                ),
                contentDescription = if (isDelivery) {
                    "Motorcycle for parcel delivery"
                } else {
                    "Passenger car"
                },
                contentScale = ContentScale.Fit,
                modifier = Modifier
                    .size(width = 104.dp, height = 68.dp)
                    .background(Color.White, RoundedCornerShape(10.dp))
                    .clip(RoundedCornerShape(10.dp))
                    .padding(4.dp),
            )
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun VehicleChip(
    value: String,
    label: String,
    selectedValue: String,
    onSelect: (String) -> Unit,
) {
    FilterChip(
        selected = selectedValue == value,
        onClick = { onSelect(value) },
        label = { Text(label, style = MaterialTheme.typography.labelLarge) },
        shape = RoundedCornerShape(14.dp),
        colors = FilterChipDefaults.filterChipColors(
            selectedContainerColor = MaterialTheme.colorScheme.primary,
            selectedLabelColor = MaterialTheme.colorScheme.onPrimary,
        ),
        modifier = Modifier.height(48.dp),
    )
}

@Composable
private fun ActiveRidePanel(
    ride: RideDto,
    status: String,
    cancelling: Boolean,
    onCancel: () -> Unit,
    onDone: () -> Unit,
    onOpenChat: () -> Unit,
    onTriggerSos: () -> Unit,
) {
    val context = LocalContext.current
    val canCancel = status == "pending" || status == "accepted"
    val isFinished = status == "completed" || status == "cancelled"

    Surface(
        shape = RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp),
        shadowElevation = 16.dp,
        color = MaterialTheme.colorScheme.surface,
        modifier = Modifier.fillMaxWidth(),
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 20.dp, vertical = 16.dp),
        ) {
            com.tagride.app.ui.components.TagRideStatusPill(
                text = when (status) {
                    "pending" -> "MATCHING"
                    "accepted" -> "DRIVER ASSIGNED"
                    "ongoing" -> "ON TRIP"
                    "completed" -> "COMPLETED"
                    "cancelled" -> "CANCELLED"
                    else -> status.uppercase()
                },
                tone = when (status) {
                    "ongoing", "completed" -> com.tagride.app.ui.components.TagRideStatusTone.POSITIVE
                    "cancelled" -> com.tagride.app.ui.components.TagRideStatusTone.NEGATIVE
                    else -> com.tagride.app.ui.components.TagRideStatusTone.BRAND
                },
            )
            Spacer(Modifier.height(10.dp))
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text(statusTitle(status), style = MaterialTheme.typography.headlineMedium)
                    Spacer(Modifier.height(2.dp))
                    Text(
                        statusSubtitle(status),
                        color = Muted,
                        style = MaterialTheme.typography.bodyMedium,
                    )
                }
                if (status == "pending") {
                    CircularProgressIndicator(
                        color = BrandMaroon,
                        strokeWidth = 2.dp,
                        modifier = Modifier.size(24.dp),
                    )
                }
            }

            Spacer(Modifier.height(16.dp))
            RouteRow(pickup = ride.pickup, destination = ride.destination)

            if (ride.fare > 0) {
                Spacer(Modifier.height(12.dp))
                Text("Trip fare", color = Muted, style = MaterialTheme.typography.labelMedium)
                Text(
                    formatCurrency(ride.fare),
                    style = MaterialTheme.typography.headlineMedium,
                    color = BrandMaroon,
                )
            }

            val driver = ride.driver
            if (driver != null && (status == "accepted" || status == "ongoing")) {
                Spacer(Modifier.height(12.dp))
                DriverCard(
                    driver = driver,
                    onCall = {
                        if (driver.phone.isNotBlank()) {
                            runCatching {
                                context.startActivity(
                                    Intent(
                                        Intent.ACTION_DIAL,
                                        Uri.parse("tel:${driver.phone}"),
                                    ),
                                )
                            }
                        }
                    },
                    onChat = onOpenChat,
                )
            }

            if (status == "accepted" && !ride.otp.isNullOrBlank()) {
                Spacer(Modifier.height(12.dp))
                Surface(
                    color = BrandMaroon,
                    shape = RoundedCornerShape(10.dp),
                ) {
                    Text(
                        text = "Share OTP ${ride.otp} with your driver",
                        color = Color.White,
                        style = MaterialTheme.typography.titleMedium,
                        modifier = Modifier.padding(horizontal = 14.dp, vertical = 10.dp),
                    )
                }
            }

            if (status == "accepted" || status == "ongoing") {
                Spacer(Modifier.height(10.dp))
                OutlinedButton(
                    onClick = {
                        val driverInfo = ride.driver?.let {
                            "${it.fullname.displayName} • ${it.vehicle.color} " +
                                "${it.vehicle.type.uppercase()} ${it.vehicle.number}"
                        } ?: "Driver being assigned"
                        val shareText = "I'm on a TagRide trip (${statusTitle(status)}).\n" +
                            "From: ${ride.pickup}\nTo: ${ride.destination}\n$driverInfo"
                        val intent = Intent(Intent.ACTION_SEND).apply {
                            type = "text/plain"
                            putExtra(Intent.EXTRA_TEXT, shareText)
                        }
                        runCatching {
                            context.startActivity(Intent.createChooser(intent, "Share trip"))
                        }
                    },
                    shape = RoundedCornerShape(10.dp),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Text("Share trip with a contact")
                }
                Spacer(Modifier.height(10.dp))
                Button(
                    onClick = onTriggerSos,
                    colors = ButtonDefaults.buttonColors(containerColor = Danger),
                    shape = RoundedCornerShape(10.dp),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Icon(
                        imageVector = Icons.Filled.Warning,
                        contentDescription = "SOS",
                        tint = Color.White,
                        modifier = Modifier.size(18.dp),
                    )
                    Spacer(Modifier.width(8.dp))
                    Text("EMERGENCY SOS", color = Color.White, fontWeight = FontWeight.Bold)
                }
            }

            Spacer(Modifier.height(12.dp))
            when {
                isFinished -> PrimaryButton(label = "Done", loading = false, onClick = onDone)
                canCancel -> TextButton(
                    onClick = onCancel,
                    enabled = !cancelling,
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    if (cancelling) {
                        CircularProgressIndicator(
                            color = Danger,
                            strokeWidth = 2.dp,
                            modifier = Modifier.size(18.dp),
                        )
                    } else {
                        Text("Cancel ride", color = Danger, fontWeight = FontWeight.SemiBold)
                    }
                }
            }
        }

    }
}

@Composable
private fun DriverCard(driver: DriverDto, onCall: () -> Unit, onChat: () -> Unit) {
    Surface(
        color = MaterialTheme.colorScheme.surfaceVariant,
        shape = RoundedCornerShape(12.dp),
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            modifier = Modifier
                .fillMaxWidth()
                .padding(12.dp),
        ) {
            Icon(
                Icons.Filled.Person,
                contentDescription = null,
                tint = BrandMaroon,
            )
            Spacer(Modifier.width(10.dp))
            Column(Modifier.weight(1f)) {
                Text(
                    driver.fullname.displayName.ifBlank { "Your driver" },
                    style = MaterialTheme.typography.titleMedium,
                )
                val vehicleDescription = listOf(
                    driver.vehicle.color,
                    driver.vehicle.type,
                    driver.vehicle.number,
                ).filter { it.isNotBlank() }.joinToString(" • ")
                if (vehicleDescription.isNotBlank()) {
                    Text(
                        vehicleDescription,
                        color = Muted,
                        style = MaterialTheme.typography.bodyMedium,
                    )
                }
            }
            IconButton(onClick = onChat) {
                Icon(Icons.Filled.Email, contentDescription = "Chat with driver", tint = BrandMaroon)
            }
            IconButton(onClick = onCall) {
                Icon(Icons.Filled.Phone, contentDescription = "Call driver", tint = BrandMaroon)
            }
        }
    }
}

@Composable
private fun RouteRow(pickup: String, destination: String) {
    Column {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Box(
                Modifier
                    .size(10.dp)
                    .background(Success, CircleShape),
            )
            Spacer(Modifier.width(8.dp))
            Text(
                pickup,
                style = MaterialTheme.typography.bodyMedium,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        }
        Spacer(Modifier.height(6.dp))
        Row(verticalAlignment = Alignment.CenterVertically) {
            Icon(Icons.Filled.Place, contentDescription = null, tint = Danger, modifier = Modifier.size(16.dp))
            Spacer(Modifier.width(8.dp))
            Text(
                destination,
                style = MaterialTheme.typography.bodyMedium,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        }
    }
}

private fun statusTitle(status: String): String = when (status) {
    "pending" -> "Finding your driver…"
    "accepted" -> "Driver is on the way"
    "ongoing" -> "You're on your way"
    "completed" -> "Ride completed"
    "cancelled" -> "Ride cancelled"
    else -> status.replaceFirstChar { it.uppercase() }
}

private fun statusSubtitle(status: String): String = when (status) {
    "pending" -> "Hang tight while nearby drivers respond."
    "accepted" -> "Meet your driver at the pickup point."
    "ongoing" -> "Sit back and enjoy the ride."
    "completed" -> "Thanks for riding with TagRide."
    "cancelled" -> "This ride is no longer active."
    else -> ""
}

@Composable
private fun TagRideMap(location: LatLng?, modifier: Modifier = Modifier) {
    var mapView by remember { mutableStateOf<MapView?>(null) }

    AndroidView(
        factory = { context ->
            MapView(context).apply {
                setTileSource(TileSourceFactory.MAPNIK)
                setMultiTouchControls(true)
                controller.setZoom(15.0)
                controller.setCenter(GeoPoint(6.5244, 3.3792))
                overlayManager.tilesOverlay.loadingBackgroundColor =
                    android.graphics.Color.parseColor("#F7E6E8")
                overlayManager.tilesOverlay.loadingLineColor =
                    android.graphics.Color.parseColor("#EED2D6")
                mapView = this
            }
        },
        update = { map ->
            val point = location ?: return@AndroidView
            val geoPoint = GeoPoint(point.latitude, point.longitude)
            map.controller.animateTo(geoPoint)
            map.overlays.removeAll { it is Marker }
            map.overlays.add(
                Marker(map).apply {
                    position = geoPoint
                    setAnchor(Marker.ANCHOR_CENTER, Marker.ANCHOR_BOTTOM)
                    title = "You"
                },
            )
            map.invalidate()
        },
        modifier = modifier,
    )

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

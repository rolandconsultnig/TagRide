package com.tagride.app.ui.screens

import android.Manifest
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.speech.RecognizerIntent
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
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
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
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.AlertDialog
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
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.tagride.app.R
import com.tagride.app.di.ServiceLocator
import com.tagride.app.data.remote.DriverDto
import com.tagride.app.data.remote.RideDto
import com.tagride.app.data.remote.SavedPlaceDto
import com.tagride.app.ui.components.CallOptionsDialog
import com.tagride.app.ui.components.InAppCallOverlay
import com.tagride.app.ui.components.RouteGuidanceHud
import com.tagride.app.ui.components.TagRideNavigationMap
import com.tagride.app.ui.theme.BrandMaroon
import com.tagride.app.ui.theme.Danger
import com.tagride.app.ui.theme.Success
import com.tagride.app.ui.theme.readableBrand
import com.tagride.app.ui.theme.readableDanger
import com.tagride.app.ui.theme.readableMuted
import com.tagride.app.ui.theme.readableSuccess
import com.tagride.app.util.InAppVoiceCallEngine
import com.tagride.app.util.TripRequestAlertPlayer
import com.tagride.app.util.VoiceCommand
import com.tagride.app.util.VoiceLanguage
import com.tagride.app.util.VoiceNavigator
import com.tagride.app.util.formatCurrency
import com.tagride.app.viewmodel.DeliveryUiState
import com.tagride.app.viewmodel.DeliveryViewModel
import com.tagride.app.viewmodel.HomeUiState
import com.tagride.app.viewmodel.HomeViewModel
import com.tagride.app.viewmodel.LongPickupPromptState
import kotlinx.coroutines.delay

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
    var showPayLater by remember { mutableStateOf(false) }
    var showSosConfirm by remember { mutableStateOf(false) }
    var showCallOptions by remember { mutableStateOf(false) }
    var pendingCallAction by remember { mutableStateOf<(() -> Unit)?>(null) }
    var selectedService by remember { mutableStateOf("ride") }
    var voiceEnabled by remember { mutableStateOf(true) }
    var voiceLanguage by remember { mutableStateOf(VoiceLanguage.ENGLISH) }
    var darkMapMode by remember { mutableStateOf(false) }

    val voiceNavigator = remember(context) { VoiceNavigator(context) }
    val chatAlertPlayer = remember(context) { TripRequestAlertPlayer(context) }
    val callEngine = remember(context) { InAppVoiceCallEngine(context) }
    DisposableEffect(voiceNavigator, chatAlertPlayer, callEngine) {
        onDispose {
            callEngine.stopAll()
            chatAlertPlayer.release()
            voiceNavigator.shutdown()
        }
    }
    LaunchedEffect(voiceEnabled) { voiceNavigator.enabled = voiceEnabled }
    LaunchedEffect(voiceLanguage) { voiceNavigator.language = voiceLanguage }
    LaunchedEffect(state.lastIncomingChatAt) {
        if (state.lastIncomingChatAt > 0L) {
            chatAlertPlayer.playChatPing()
        }
    }

    val micPermissionLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission(),
    ) { granted ->
        if (granted) {
            pendingCallAction?.invoke()
        } else {
            voiceNavigator.speak("Microphone permission is needed for in-app voice calls.")
        }
        pendingCallAction = null
    }

    val runWithMicPermission: (() -> Unit) -> Unit = { action ->
        val granted = ContextCompat.checkSelfPermission(
            context,
            Manifest.permission.RECORD_AUDIO,
        ) == PackageManager.PERMISSION_GRANTED
        if (granted) {
            action()
        } else {
            pendingCallAction = action
            micPermissionLauncher.launch(Manifest.permission.RECORD_AUDIO)
        }
    }

    LaunchedEffect(state.callStatus) {
        when (state.callStatus) {
            "incoming" -> callEngine.startRinging(incoming = true)
            "outgoing" -> callEngine.startRinging(incoming = false)
            "connected" -> {
                callEngine.setMuted(state.callMuted)
                callEngine.startVoiceSession(speakerOn = state.callSpeakerOn) { frame ->
                    viewModel.sendInAppCallAudio(frame)
                }
            }
            else -> callEngine.stopAll()
        }
    }
    LaunchedEffect(state.callMuted) { callEngine.setMuted(state.callMuted) }
    LaunchedEffect(state.callSpeakerOn) {
        if (state.callStatus == "connected") callEngine.setSpeakerphone(state.callSpeakerOn)
    }
    LaunchedEffect(Unit) {
        viewModel.incomingCallAudio.collect { (rideId, audio) ->
            if (state.callStatus == "connected" && (state.callRideId == null || state.callRideId == rideId)) {
                callEngine.playIncomingAudio(audio)
            }
        }
    }

    // Announce live rider trip status transitions aloud (no turn-by-turn driver route chatter)
    LaunchedEffect(state.rideStatus) {
        when (val st = state.rideStatus) {
            "accepted", "ongoing", "cancelled" ->
                voiceNavigator.announceRiderStatus(st, state.activeRide?.driver?.fullname?.displayName)
            "completed" ->
                voiceNavigator.announceTripCompleted(formatCurrency(state.activeRide?.fare ?: 0), isDriver = false)
            else -> Unit
        }
    }

    val speechLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.StartActivityForResult(),
    ) { result ->
        if (result.resultCode == Activity.RESULT_OK) {
            val spoken = result.data
                ?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)
                ?.firstOrNull()
                .orEmpty()
            if (spoken.isNotBlank()) {
                when (val cmd = VoiceNavigator.parseVoiceCommand(spoken)) {
                    is VoiceCommand.SetDestination -> {
                        viewModel.onDestinationChange(cmd.destination)
                        voiceNavigator.speak("Setting destination to ${cmd.destination}")
                    }
                    VoiceCommand.BookRide -> {
                        viewModel.requestRide()
                        voiceNavigator.speak("Requesting your TagRide now")
                    }
                    VoiceCommand.CancelRide -> {
                        viewModel.cancelRide()
                        voiceNavigator.speak("Cancelling your ride")
                    }
                    VoiceCommand.RepeatDirections -> {
                        val step = state.routeDetails?.steps?.getOrNull(state.currentStepIndex)
                        if (step != null) voiceNavigator.announceRouteStep(step)
                        else voiceNavigator.speak("No active route yet. Say go to followed by your destination.")
                    }
                    VoiceCommand.TriggerSos -> showSosConfirm = true
                    else -> {
                        // Treat any direct spoken place name as a destination lookup
                        if (state.activeRide == null && spoken.length >= 3) {
                            viewModel.onDestinationChange(spoken)
                            voiceNavigator.speak("Searching destination $spoken")
                        }
                    }
                }
            }
        }
    }

    val launchVoiceCommand: () -> Unit = {
        val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
            putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            putExtra(RecognizerIntent.EXTRA_PROMPT, "Say destination (e.g. 'Go to Lekki') or 'Book ride'")
        }
        runCatching { speechLauncher.launch(intent) }
            .onFailure { voiceNavigator.speak("Voice recognition is not available on this device.") }
    }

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

    LaunchedEffect(state.paystackCheckoutUrl) {
        val url = state.paystackCheckoutUrl ?: return@LaunchedEffect
        viewModel.consumePaystackCheckoutUrl()
        runCatching {
            context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
        }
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

    LaunchedEffect(state.driverArrived) {
        if (state.driverArrived) {
            voiceNavigator.speak("Your TagRide driver has arrived at the pickup point. Please share your 6-digit PIN to begin your trip.")
        }
    }
    LaunchedEffect(state.longPickupPrompt?.rideId) {
        state.longPickupPrompt?.let { prompt ->
            voiceNavigator.speak(
                "The closest available driver is ${String.format(java.util.Locale.US, "%.1f", prompt.distanceKm)} kilometers away. An extra ${prompt.extraFeeNgn} Naira will be added to your fare. Please accept or decline on your screen.",
            )
        }
    }
    LaunchedEffect(state.pickup, state.pickupGeoCoords, state.destination, state.activeRide, selectedService) {
        val hasPickup = state.pickup.trim().length >= 2 ||
            (!state.pickupEditedByUser && state.pickupGeoCoords != null)
        if (selectedService == "ride" &&
            state.activeRide == null &&
            hasPickup &&
            state.destination.trim().length >= 2
        ) {
            delay(700)
            viewModel.fetchFare()
        }
    }

    if (showPayLater) {
        PayLaterScreen(
            state = state,
            onBack = { showPayLater = false },
            onRefresh = viewModel::loadPayLater,
            onApply = viewModel::applyPayLater,
            onRepay = viewModel::repayPayLater,
            onRepayViaPaystack = viewModel::startPaystackPayLaterRepay,
            onVerifyPaystack = viewModel::verifyPendingPaystackPayment,
            onClearError = viewModel::clearError,
            onClearMessage = viewModel::clearMessage,
        )
        return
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

    val activeStatus = state.rideStatus ?: state.activeRide?.status
    // Only engage the live map when the driver is enroute for pickup ("accepted") or the trip has started ("ongoing").
    val engageMap = state.activeRide != null && activeStatus in setOf("accepted", "ongoing")

    Scaffold(
        snackbarHost = { SnackbarHost(snackbarHostState) },
        containerColor = MaterialTheme.colorScheme.background,
    ) { innerPadding ->
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding),
        ) {
            if (engageMap) {
                TagRideNavigationMap(
                    location = state.location,
                    locationAccuracyMeters = state.locationAccuracyMeters,
                    driverLocation = state.driverLocation,
                    routeDetails = null,
                    encodedPolyline = if (activeStatus == "ongoing") state.activeRide?.polyline else null,
                    currentStepIndex = 0,
                    darkMapMode = darkMapMode,
                    isDriverRole = false,
                    onToggleDarkMap = { darkMapMode = !darkMapMode },
                    onVoiceCommandClick = null,
                    onRecenter = viewModel::refreshLocation,
                    modifier = Modifier.fillMaxSize(),
                )
            }

            Column(modifier = Modifier.fillMaxSize()) {
                TopBar(
                    onPayLater = { showPayLater = true },
                    onHistory = { showHistory = true },
                    onProfile = onOpenProfile,
                    onLogout = viewModel::signOut,
                )

                if (engageMap) {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .weight(1f),
                    ) {
                        Surface(
                            color = MaterialTheme.colorScheme.surface.copy(alpha = 0.94f),
                            shape = RoundedCornerShape(14.dp),
                            shadowElevation = 4.dp,
                            modifier = Modifier
                                .align(Alignment.TopCenter)
                                .padding(top = 10.dp),
                        ) {
                            Text(
                                text = when {
                                    activeStatus == "ongoing" -> "Trip in progress · Live map"
                                    state.driverArrived -> "Your driver has arrived at pickup"
                                    else -> "Driver enroute for pickup · Live tracking"
                                },
                                style = MaterialTheme.typography.labelLarge,
                                color = if (activeStatus == "ongoing" || state.driverArrived) {
                                    readableSuccess()
                                } else {
                                    readableBrand()
                                },
                                modifier = Modifier.padding(horizontal = 14.dp, vertical = 8.dp),
                            )
                        }
                    }

                    ActiveRidePanel(
                        ride = state.activeRide!!,
                        status = activeStatus ?: state.activeRide!!.status,
                        driverArrived = state.driverArrived,
                        cancelling = state.cancellingRide,
                        onCancel = viewModel::cancelRide,
                        onDone = viewModel::dismissRide,
                        onOpenChat = viewModel::openChat,
                        onOpenCallOptions = { showCallOptions = true },
                        onTriggerSos = { showSosConfirm = true },
                    )
                } else if (state.activeRide != null) {
                    Box(
                        contentAlignment = Alignment.BottomCenter,
                        modifier = Modifier
                            .fillMaxWidth()
                            .weight(1f),
                    ) {
                        ActiveRidePanel(
                            ride = state.activeRide!!,
                            status = activeStatus ?: state.activeRide!!.status,
                            driverArrived = state.driverArrived,
                            cancelling = state.cancellingRide,
                            onCancel = viewModel::cancelRide,
                            onDone = viewModel::dismissRide,
                            onOpenChat = viewModel::openChat,
                            onOpenCallOptions = { showCallOptions = true },
                            onTriggerSos = { showSosConfirm = true },
                        )
                    }
                } else if (deliveryState.currentDelivery != null) {
                    Box(
                        contentAlignment = Alignment.BottomCenter,
                        modifier = Modifier
                            .fillMaxWidth()
                            .weight(1f),
                    ) {
                        DeliveryStatusPanel(
                            state = deliveryState,
                            viewModel = deliveryViewModel,
                        )
                    }
                } else {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .weight(1f),
                    ) {
                        BookingPanel(
                            state = state,
                            deliveryState = deliveryState,
                            deliveryViewModel = deliveryViewModel,
                            selectedService = selectedService,
                            onServiceChange = { selectedService = it },
                            onPickupChange = viewModel::onPickupChange,
                            onClearPickup = viewModel::clearPickup,
                            onDestinationChange = viewModel::onDestinationChange,
                            onSelectSuggestion = viewModel::selectSuggestion,
                            onApplySavedPlace = viewModel::applySavedPlace,
                            onSavePlace = viewModel::saveCurrentDestination,
                            onVehicleChange = viewModel::onVehicleTypeChange,
                            onPaymentMethodChange = { method ->
                                if (method == "pay_later" && state.payLater?.eligibleToBookPayLater != true) {
                                    showPayLater = true
                                } else {
                                    viewModel.onPaymentMethodChange(method)
                                }
                            },
                            onOpenPayLater = { showPayLater = true },
                            onRequestRide = viewModel::requestRide,
                        )
                    }
                }
            }
            if (showCallOptions && state.activeRide?.driver != null) {
                val drv = state.activeRide!!.driver!!
                CallOptionsDialog(
                    participantName = drv.fullname.displayName.ifBlank { "Your Driver" },
                    phoneNumber = drv.phone,
                    onInAppCall = {
                        showCallOptions = false
                        runWithMicPermission { viewModel.startInAppCall() }
                    },
                    onNetworkCall = {
                        showCallOptions = false
                        if (drv.phone.isNotBlank()) {
                            runCatching {
                                context.startActivity(Intent(Intent.ACTION_DIAL, Uri.parse("tel:${drv.phone}")))
                            }
                        }
                    },
                    onDismiss = { showCallOptions = false },
                )
            }
            if (state.callStatus != "idle") {
                val drvPhone = state.activeRide?.driver?.phone.orEmpty()
                InAppCallOverlay(
                    callStatus = state.callStatus,
                    peerName = state.callPeerName,
                    phoneNumber = drvPhone,
                    muted = state.callMuted,
                    speakerOn = state.callSpeakerOn,
                    onAnswer = { runWithMicPermission { viewModel.answerInAppCall() } },
                    onDecline = { viewModel.endInAppCall("declined") },
                    onEnd = { viewModel.endInAppCall("ended") },
                    onToggleMute = viewModel::toggleCallMute,
                    onToggleSpeaker = viewModel::toggleCallSpeaker,
                    onSwitchToNetworkCall = {
                        viewModel.endInAppCall("switched_to_gsm")
                        if (drvPhone.isNotBlank()) {
                            runCatching {
                                context.startActivity(Intent(Intent.ACTION_DIAL, Uri.parse("tel:$drvPhone")))
                            }
                        }
                    },
                )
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
            state.longPickupPrompt?.let { prompt ->
                LongPickupFeeDialog(
                    prompt = prompt,
                    loading = state.longPickupResponding,
                    onAccept = { viewModel.respondLongPickupFee(true) },
                    onDecline = { viewModel.respondLongPickupFee(false) },
                )
            }
        }

    }
}

@Composable
private fun TopBar(
    onPayLater: () -> Unit,
    onHistory: () -> Unit,
    onProfile: () -> Unit,
    onLogout: () -> Unit,
) {
    Surface(color = MaterialTheme.colorScheme.surface, shadowElevation = 2.dp) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            modifier = Modifier
                .fillMaxWidth()
                .statusBarsPadding()
                .height(68.dp)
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
            Surface(
                color = BrandMaroon,
                shape = RoundedCornerShape(12.dp),
                modifier = Modifier.clickable { onPayLater() },
            ) {
                Text(
                    text = "Pay Later",
                    color = Color.White,
                    style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.ExtraBold),
                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 8.dp),
                )
            }
            Spacer(Modifier.width(6.dp))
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
    onClearPickup: () -> Unit,
    onDestinationChange: (String) -> Unit,
    onSelectSuggestion: (String) -> Unit,
    onApplySavedPlace: (SavedPlaceDto) -> Unit,
    onSavePlace: (String) -> Unit,
    onVehicleChange: (String) -> Unit,
    onPaymentMethodChange: (String) -> Unit,
    onOpenPayLater: () -> Unit,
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
        modifier = Modifier
            .fillMaxWidth()
            .imePadding(),
    ) {
        val showingSuggestions = state.suggestionsLoading || state.suggestions.isNotEmpty()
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
            Spacer(Modifier.height(12.dp))
            if (!showingSuggestions) {
                ServiceSelector(selectedService, onServiceChange)
                Spacer(Modifier.height(16.dp))
            }
            if (selectedService == "delivery") {
                DeliveryBookingFields(
                    state = deliveryState,
                    viewModel = deliveryViewModel,
                )
            } else {
                if (!showingSuggestions) {
                    com.tagride.app.ui.components.TagRideSectionTitle(
                        title = "Where are you going?",
                        subtitle = "Confirm your pickup or enter any landmark.",
                    )
                    Spacer(Modifier.height(14.dp))
                }

                com.tagride.app.ui.components.TagRideTextField(
                    value = state.pickup,
                    onValueChange = onPickupChange,
                    label = "Pickup",
                    placeholder = "Enter pickup landmark or street",
                    leadingIcon = {
                        Box(Modifier.size(10.dp).background(Success, CircleShape))
                    },
                    trailingIcon = if (state.pickup.isNotBlank()) {
                        {
                            TextButton(onClick = onClearPickup) {
                                Text(
                                    text = "✕",
                                    color = readableMuted(),
                                    fontWeight = FontWeight.Bold,
                                )
                            }
                        }
                    } else {
                        null
                    },
                )

                // Show live suggestions immediately under Pickup while typing in Pickup
                if (state.activeSearchField == "pickup" && showingSuggestions) {
                    SuggestionsDropdownCard(
                        suggestions = state.suggestions,
                        loading = state.suggestionsLoading,
                        onSelect = onSelectSuggestion,
                    )
                }

                Spacer(Modifier.height(12.dp))
                com.tagride.app.ui.components.TagRideTextField(
                    value = state.destination,
                    onValueChange = onDestinationChange,
                    label = "Destination",
                    placeholder = "Enter destination landmark or address",
                    leadingIcon = {
                        Icon(Icons.Filled.Place, contentDescription = null, tint = readableBrand())
                    },
                )

                // Show live suggestions immediately under Destination while typing in Destination
                if (state.activeSearchField != "pickup" && showingSuggestions) {
                    SuggestionsDropdownCard(
                        suggestions = state.suggestions,
                        loading = state.suggestionsLoading,
                        onSelect = onSelectSuggestion,
                    )
                }

                if (!showingSuggestions) {
                    SavedPlacesEditor(
                        savedPlaces = state.user?.savedPlaces.orEmpty(),
                        destination = state.destination,
                        saving = state.savingPlace,
                        onApplySavedPlace = onApplySavedPlace,
                        onSavePlace = onSavePlace,
                    )
                }

                Spacer(Modifier.height(12.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    VehicleChip("auto", "Auto", state.vehicleType, onVehicleChange)
                    VehicleChip("car", "Car", state.vehicleType, onVehicleChange)
                }

                Spacer(Modifier.height(10.dp))
                val payLaterEligible = state.payLater?.eligibleToBookPayLater == true
                val payLaterAvail = state.payLater?.profile?.availableCreditNgn ?: 0.0
                Row(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    FilterChip(
                        selected = state.paymentMethod == "cash",
                        onClick = { onPaymentMethodChange("cash") },
                        label = { Text("Cash", fontWeight = FontWeight.Bold) },
                        colors = FilterChipDefaults.filterChipColors(
                            containerColor = MaterialTheme.colorScheme.surfaceVariant,
                            labelColor = MaterialTheme.colorScheme.onSurface,
                            selectedContainerColor = BrandMaroon,
                            selectedLabelColor = Color.White,
                        ),
                    )
                    FilterChip(
                        selected = state.paymentMethod == "pay_later",
                        onClick = { onPaymentMethodChange("pay_later") },
                        label = {
                            Text(
                                text = if (payLaterEligible) {
                                    "Pay Later (${formatCurrency(payLaterAvail)})"
                                } else {
                                    "Ride Now · Pay Later"
                                },
                                fontWeight = FontWeight.Bold,
                            )
                        },
                        colors = FilterChipDefaults.filterChipColors(
                            containerColor = MaterialTheme.colorScheme.surfaceVariant,
                            labelColor = MaterialTheme.colorScheme.onSurface,
                            selectedContainerColor = Success,
                            selectedLabelColor = Color.White,
                        ),
                    )
                }

                Spacer(Modifier.height(12.dp))
                val fareContainer = if (state.fareError != null) {
                    MaterialTheme.colorScheme.errorContainer
                } else {
                    MaterialTheme.colorScheme.primaryContainer
                }
                val fareContent = if (state.fareError != null) {
                    MaterialTheme.colorScheme.onErrorContainer
                } else {
                    MaterialTheme.colorScheme.onPrimaryContainer
                }
                Surface(
                    color = fareContainer,
                    contentColor = fareContent,
                    shape = RoundedCornerShape(16.dp),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Column(modifier = Modifier.padding(14.dp)) {
                        when {
                            state.fareLoading -> Text(
                                "Checking your upfront fare…",
                                color = fareContent,
                                style = MaterialTheme.typography.bodyMedium,
                            )
                            fare != null -> {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Text(
                                        "Estimated fare",
                                        color = fareContent,
                                        style = MaterialTheme.typography.labelLarge,
                                        modifier = Modifier.weight(1f),
                                    )
                                    Text(
                                        formatCurrency(fare),
                                        color = fareContent,
                                        style = MaterialTheme.typography.headlineMedium,
                                    )
                                }
                                state.fareBreakdown[state.vehicleType]?.let { component ->
                                    Spacer(Modifier.height(4.dp))
                                    Text(
                                        "Base ${formatCurrency(component.base)} · " +
                                            "Distance ${formatCurrency(component.distance)} · " +
                                            "Time ${formatCurrency(component.time)}",
                                        color = fareContent.copy(alpha = 0.88f),
                                        style = MaterialTheme.typography.bodySmall,
                                    )
                                }
                            }
                            state.fareError != null -> Text(
                                text = state.fareError,
                                color = MaterialTheme.colorScheme.onErrorContainer,
                                style = MaterialTheme.typography.bodyMedium,
                            )
                            else -> Text(
                                "Enter pickup & destination to see your upfront fare and route.",
                                color = fareContent,
                                style = MaterialTheme.typography.bodyMedium,
                            )
                        }
                    }
                }

                Spacer(Modifier.height(12.dp))
                PrimaryButton(
                    label = if (fare != null && fare > 0) {
                        "Request ${state.vehicleType.replaceFirstChar { it.uppercase() }} · ${formatCurrency(fare)}"
                    } else {
                        "Find a ride"
                    },
                    loading = state.creatingRide,
                    enabled = (state.pickup.trim().length >= 2 || (!state.pickupEditedByUser && state.pickupGeoCoords != null)) &&
                        state.destination.trim().length >= 2,
                    onClick = onRequestRide,
                )
            }
        }
    }
}

@Composable
private fun SuggestionsDropdownCard(
    suggestions: List<String>,
    loading: Boolean,
    onSelect: (String) -> Unit,
) {
    Surface(
        color = MaterialTheme.colorScheme.surface,
        tonalElevation = 4.dp,
        shadowElevation = 6.dp,
        shape = RoundedCornerShape(16.dp),
        modifier = Modifier
            .fillMaxWidth()
            .padding(top = 6.dp, bottom = 4.dp),
    ) {
        Column(modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp)) {
            if (loading && suggestions.isEmpty()) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    modifier = Modifier.fillMaxWidth().padding(horizontal = 14.dp, vertical = 12.dp),
                ) {
                    CircularProgressIndicator(
                        color = readableBrand(),
                        strokeWidth = 2.dp,
                        modifier = Modifier.size(16.dp),
                    )
                    Spacer(Modifier.width(10.dp))
                    Text(
                        text = "Searching places on map…",
                        style = MaterialTheme.typography.bodySmall,
                        color = readableMuted(),
                    )
                }
            }
            suggestions.take(5).forEachIndexed { index, item ->
                val parts = item.split(",", limit = 2)
                val primary = parts.firstOrNull()?.trim().orEmpty()
                val secondary = parts.getOrNull(1)?.trim().orEmpty()
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    modifier = Modifier
                        .fillMaxWidth()
                        .clickable { onSelect(item) }
                        .padding(horizontal = 12.dp, vertical = 10.dp),
                ) {
                    Surface(
                        color = MaterialTheme.colorScheme.primaryContainer,
                        shape = CircleShape,
                        modifier = Modifier.size(32.dp),
                    ) {
                        Box(contentAlignment = Alignment.Center) {
                            Icon(
                                Icons.Filled.Place,
                                contentDescription = null,
                                tint = MaterialTheme.colorScheme.onPrimaryContainer,
                                modifier = Modifier.size(18.dp),
                            )
                        }
                    }
                    Spacer(Modifier.width(10.dp))
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = primary.ifBlank { item },
                            color = MaterialTheme.colorScheme.onSurface,
                            style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.SemiBold),
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                        if (secondary.isNotBlank()) {
                            Text(
                                text = secondary,
                                style = MaterialTheme.typography.bodySmall,
                                color = readableMuted(),
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                        }
                    }
                }
                if (index < suggestions.take(5).lastIndex) {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 14.dp)
                            .height(1.dp)
                            .background(MaterialTheme.colorScheme.outline.copy(alpha = 0.25f)),
                    )
                }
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
            color = readableMuted(),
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
            color = readableMuted(),
            style = MaterialTheme.typography.bodySmall,
        )
    }
}

@Composable
private fun ServiceArtwork(selectedService: String) {
    val isDelivery = selectedService == "delivery"
    Surface(
        color = MaterialTheme.colorScheme.primaryContainer,
        contentColor = MaterialTheme.colorScheme.onPrimaryContainer,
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
                    color = MaterialTheme.colorScheme.onPrimaryContainer,
                    fontWeight = FontWeight.SemiBold,
                )
                Text(
                    text = if (isDelivery) "Motorcycle couriers • up to 10 kg" else "A comfortable ride across town",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onPrimaryContainer.copy(alpha = 0.85f),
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
            containerColor = MaterialTheme.colorScheme.surfaceVariant,
            labelColor = MaterialTheme.colorScheme.onSurface,
            selectedContainerColor = BrandMaroon,
            selectedLabelColor = Color.White,
        ),
        modifier = Modifier.height(48.dp),
    )
}

@Composable
private fun ActiveRidePanel(
    ride: RideDto,
    status: String,
    driverArrived: Boolean,
    cancelling: Boolean,
    onCancel: () -> Unit,
    onDone: () -> Unit,
    onOpenChat: () -> Unit,
    onOpenCallOptions: () -> Unit,
    onTriggerSos: () -> Unit,
) {
    val context = LocalContext.current
    val canCancel = status == "pending" || status == "accepted"
    val isFinished = status == "completed" || status == "cancelled"

    var searchSeconds by remember(ride.id, status) { mutableStateOf(0) }
    LaunchedEffect(ride.id, status) {
        if (status == "pending") {
            while (true) {
                delay(1000)
                searchSeconds += 1
            }
        }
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
                .padding(horizontal = 20.dp, vertical = 16.dp),
        ) {
            if (driverArrived && status == "accepted") {
                Surface(
                    color = Color(0xFF065F46),
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Text(
                        text = "YOUR DRIVER HAS ARRIVED AT PICKUP!",
                        color = Color.White,
                        style = MaterialTheme.typography.labelLarge.copy(fontWeight = FontWeight.ExtraBold),
                        modifier = Modifier.padding(horizontal = 14.dp, vertical = 10.dp),
                    )
                }
                Spacer(Modifier.height(10.dp))
            }

            if (status == "accepted" && !ride.otp.isNullOrBlank()) {
                Surface(
                    color = Color(0xFF31080F),
                    shape = RoundedCornerShape(16.dp),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Column(
                        horizontalAlignment = Alignment.CenterHorizontally,
                        modifier = Modifier.padding(14.dp),
                    ) {
                        Text(
                            text = "TRIP START PIN — SHARE WITH YOUR DRIVER",
                            color = Color(0xFFFDE68A),
                            style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.ExtraBold),
                        )
                        Spacer(Modifier.height(8.dp))
                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            ride.otp.forEach { digit ->
                                Surface(
                                    color = Color.White,
                                    shape = RoundedCornerShape(10.dp),
                                ) {
                                    Text(
                                        text = digit.toString(),
                                        color = BrandMaroon,
                                        style = MaterialTheme.typography.titleLarge.copy(fontWeight = FontWeight.ExtraBold),
                                        modifier = Modifier.padding(horizontal = 11.dp, vertical = 6.dp),
                                    )
                                }
                            }
                        }
                    }
                }
                Spacer(Modifier.height(12.dp))
            }

            com.tagride.app.ui.components.TagRideStatusPill(
                text = when {
                    status == "pending" -> "MATCHING · ${searchSeconds / 60}:${String.format(java.util.Locale.US, "%02d", searchSeconds % 60)}"
                    status == "accepted" && driverArrived -> "DRIVER WAITING AT PICKUP"
                    status == "accepted" -> "DRIVER ON THE WAY"
                    status == "ongoing" -> "ON TRIP"
                    status == "completed" -> "COMPLETED"
                    status == "cancelled" -> "CANCELLED"
                    else -> status.uppercase()
                },
                tone = when {
                    status == "ongoing" || status == "completed" || driverArrived ->
                        com.tagride.app.ui.components.TagRideStatusTone.POSITIVE
                    status == "cancelled" -> com.tagride.app.ui.components.TagRideStatusTone.NEGATIVE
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
                        color = readableMuted(),
                        style = MaterialTheme.typography.bodyMedium,
                    )
                }
                if (status == "pending") {
                    CircularProgressIndicator(
                        color = readableBrand(),
                        strokeWidth = 2.dp,
                        modifier = Modifier.size(24.dp),
                    )
                }
            }

            Spacer(Modifier.height(16.dp))
            RouteRow(pickup = ride.pickup, destination = ride.destination)

            if (ride.fare > 0) {
                Spacer(Modifier.height(12.dp))
                Text("Trip fare", color = readableMuted(), style = MaterialTheme.typography.labelMedium)
                Text(
                    formatCurrency(ride.fare),
                    style = MaterialTheme.typography.headlineMedium,
                    color = readableBrand(),
                )
            }

            val driver = ride.driver
            if (driver != null && (status == "accepted" || status == "ongoing")) {
                Spacer(Modifier.height(12.dp))
                DriverCard(
                    driver = driver,
                    onCall = onOpenCallOptions,
                    onChat = onOpenChat,
                )
            }

            if (status == "accepted" || status == "ongoing") {
                Spacer(Modifier.height(10.dp))
                OutlinedButton(
                    onClick = {
                        val driverInfo = ride.driver?.let {
                            val vehDesc = listOf(it.vehicle.color, it.vehicle.makeModel, it.vehicle.type.uppercase(), it.vehicle.number)
                                .filter { s -> s.isNotBlank() }
                                .joinToString(" · ")
                            "${it.fullname.displayName} (${it.phone.ifBlank { "N/A" }}) • $vehDesc"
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
                        Text("Cancel ride", color = readableDanger(), fontWeight = FontWeight.SemiBold)
                    }
                }
            }
        }

    }
}

@Composable
private fun DriverCard(driver: DriverDto, onCall: () -> Unit, onChat: () -> Unit) {
    val vehicleTypeLabel = when (driver.vehicle.type.lowercase()) {
        "bike" -> "Motorcycle"
        "auto" -> "Auto (Keke)"
        "car" -> "Car"
        else -> driver.vehicle.type.replaceFirstChar { it.uppercase() }
    }
    val makeAndType = listOf(
        driver.vehicle.makeModel,
        vehicleTypeLabel,
    ).filter { it.isNotBlank() }.joinToString(" · ")

    Surface(
        color = MaterialTheme.colorScheme.surfaceVariant,
        shape = RoundedCornerShape(16.dp),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Column(modifier = Modifier.fillMaxWidth().padding(14.dp)) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                modifier = Modifier.fillMaxWidth(),
            ) {
                Surface(
                    color = MaterialTheme.colorScheme.primaryContainer,
                    shape = CircleShape,
                    modifier = Modifier.size(44.dp),
                ) {
                    Box(contentAlignment = Alignment.Center) {
                        Icon(
                            Icons.Filled.Person,
                            contentDescription = null,
                            tint = MaterialTheme.colorScheme.onPrimaryContainer,
                            modifier = Modifier.size(24.dp),
                        )
                    }
                }
                Spacer(Modifier.width(10.dp))
                Column(Modifier.weight(1f)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(
                            text = driver.fullname.displayName.ifBlank { "Your driver" },
                            style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
                            color = MaterialTheme.colorScheme.onSurface,
                        )
                        Spacer(Modifier.width(8.dp))
                        Text(
                            text = "★ ${String.format(java.util.Locale.US, "%.1f", driver.rating)}",
                            style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.Bold),
                            color = readableBrand(),
                        )
                    }
                    if (driver.phone.isNotBlank()) {
                        Text(
                            text = "Phone: ${driver.phone}",
                            color = MaterialTheme.colorScheme.onSurface,
                            style = MaterialTheme.typography.bodySmall.copy(fontWeight = FontWeight.SemiBold),
                        )
                    }
                }
                IconButton(onClick = onChat) {
                    Icon(Icons.Filled.Email, contentDescription = "Chat with driver", tint = readableBrand())
                }
                IconButton(onClick = onCall) {
                    Icon(Icons.Filled.Phone, contentDescription = "Call driver", tint = readableBrand())
                }
            }

            Spacer(Modifier.height(10.dp))
            Surface(
                color = MaterialTheme.colorScheme.surface,
                shape = RoundedCornerShape(12.dp),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween,
                    modifier = Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 10.dp),
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = makeAndType.ifBlank { "Assigned Vehicle" },
                            style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.Bold),
                            color = MaterialTheme.colorScheme.onSurface,
                        )
                        if (driver.vehicle.color.isNotBlank()) {
                            Text(
                                text = "Color: ${driver.vehicle.color.replaceFirstChar { it.uppercase() }}",
                                style = MaterialTheme.typography.bodySmall,
                                color = readableMuted(),
                            )
                        }
                    }
                    if (driver.vehicle.number.isNotBlank()) {
                        Surface(
                            color = BrandMaroon,
                            contentColor = Color.White,
                            shape = RoundedCornerShape(8.dp),
                        ) {
                            Text(
                                text = driver.vehicle.number.uppercase(),
                                color = Color.White,
                                style = MaterialTheme.typography.labelLarge.copy(fontWeight = FontWeight.ExtraBold),
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp),
                            )
                        }
                    }
                }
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
private fun LongPickupFeeDialog(
    prompt: LongPickupPromptState,
    loading: Boolean,
    onAccept: () -> Unit,
    onDecline: () -> Unit,
) {
    AlertDialog(
        onDismissRequest = {},
        containerColor = MaterialTheme.colorScheme.surface,
        titleContentColor = MaterialTheme.colorScheme.onSurface,
        textContentColor = MaterialTheme.colorScheme.onSurface,
        title = {
            Column {
                Text(
                    text = "Long-Distance Pickup (+${formatCurrency(prompt.extraFeeNgn)})",
                    style = MaterialTheme.typography.titleLarge.copy(fontWeight = FontWeight.ExtraBold),
                    color = readableBrand(),
                )
            }
        },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text(
                    text = "The closest available driver is ${String.format(java.util.Locale.US, "%.1f", prompt.distanceKm)} km away from your pickup location (4 km or more).",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurface,
                )
                Surface(
                    color = MaterialTheme.colorScheme.surfaceVariant,
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Column(
                        verticalArrangement = Arrangement.spacedBy(4.dp),
                        modifier = Modifier.padding(12.dp),
                    ) {
                        if (prompt.currentFare > 0) {
                            Row(
                                horizontalArrangement = Arrangement.SpaceBetween,
                                modifier = Modifier.fillMaxWidth(),
                            ) {
                                Text("Original fare", style = MaterialTheme.typography.bodySmall, color = readableMuted())
                                Text(formatCurrency(prompt.currentFare), style = MaterialTheme.typography.bodySmall, fontWeight = FontWeight.Bold)
                            }
                        }
                        Row(
                            horizontalArrangement = Arrangement.SpaceBetween,
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Text("Long-pickup surcharge", style = MaterialTheme.typography.bodySmall, color = readableMuted())
                            Text(
                                "+${formatCurrency(prompt.extraFeeNgn)}",
                                style = MaterialTheme.typography.bodySmall,
                                fontWeight = FontWeight.ExtraBold,
                                color = readableBrand(),
                            )
                        }
                        if (prompt.newFare > 0) {
                            Row(
                                horizontalArrangement = Arrangement.SpaceBetween,
                                modifier = Modifier.fillMaxWidth(),
                            ) {
                                Text("New total fare", style = MaterialTheme.typography.labelLarge, fontWeight = FontWeight.Bold)
                                Text(
                                    formatCurrency(prompt.newFare),
                                    style = MaterialTheme.typography.titleMedium,
                                    fontWeight = FontWeight.ExtraBold,
                                    color = readableSuccess(),
                                )
                            }
                        }
                    }
                }
                Text(
                    text = "Once you accept, we will immediately notify the closest driver to pick you up.",
                    style = MaterialTheme.typography.bodySmall,
                    color = readableMuted(),
                )
            }
        },
        confirmButton = {
            Button(
                onClick = onAccept,
                enabled = !loading,
                colors = ButtonDefaults.buttonColors(
                    containerColor = Success,
                    contentColor = Color.White,
                ),
                shape = RoundedCornerShape(12.dp),
            ) {
                if (loading) {
                    CircularProgressIndicator(color = Color.White, strokeWidth = 2.dp, modifier = Modifier.size(16.dp))
                } else {
                    Text(
                        "Accept (+${formatCurrency(prompt.extraFeeNgn)})",
                        color = Color.White,
                        fontWeight = FontWeight.ExtraBold,
                    )
                }
            }
        },
        dismissButton = {
            OutlinedButton(
                onClick = onDecline,
                enabled = !loading,
                shape = RoundedCornerShape(12.dp),
            ) {
                Text("Decline & Cancel", color = readableDanger(), fontWeight = FontWeight.Bold)
            }
        },
    )
}

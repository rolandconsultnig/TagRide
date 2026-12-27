package com.tagride.app.ui.screens

import android.Manifest
import android.app.Activity
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.media.AudioManager
import android.media.ToneGenerator
import android.net.Uri
import android.os.Build
import android.os.VibrationEffect
import android.os.Vibrator
import android.speech.RecognizerIntent
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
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
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Build
import androidx.compose.material.icons.filled.Call
import androidx.compose.material.icons.filled.DateRange
import androidx.compose.material.icons.filled.ExitToApp
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.filled.List
import androidx.compose.material.icons.filled.LocationOn
import androidx.compose.material.icons.filled.Menu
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
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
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
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.mutableIntStateOf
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
import androidx.core.content.ContextCompat
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.tagride.app.data.remote.RideDto
import com.tagride.app.R
import com.tagride.app.di.ServiceLocator
import com.tagride.app.service.DriverLocationService
import com.tagride.app.ui.components.CallOptionsDialog
import com.tagride.app.ui.components.InAppCallOverlay
import com.tagride.app.ui.components.RouteGuidanceHud
import com.tagride.app.ui.components.TagRideNavigationMap
import com.tagride.app.util.InAppVoiceCallEngine
import com.tagride.app.util.TripRequestAlertPlayer
import com.tagride.app.util.VoiceCommand
import com.tagride.app.util.VoiceLanguage
import com.tagride.app.util.VoiceNavigator
import com.tagride.app.util.formatCurrency
import com.tagride.app.ui.components.tagRideTextFieldColors
import com.tagride.app.ui.theme.BrandMaroon
import com.tagride.app.ui.theme.Danger
import com.tagride.app.ui.theme.DriverAccent
import com.tagride.app.ui.theme.Success
import com.tagride.app.ui.theme.readableBrand
import com.tagride.app.ui.theme.readableDanger
import com.tagride.app.ui.theme.readableInfo
import com.tagride.app.ui.theme.readableMuted
import com.tagride.app.ui.theme.readableSuccess
import com.tagride.app.ui.theme.readableWarning
import com.tagride.app.ui.theme.softSuccessContainer
import com.tagride.app.viewmodel.DriverUiState
import com.tagride.app.viewmodel.DriverViewModel

@Composable
fun DriverHomeScreen(
    onSignedOut: () -> Unit,
    onOpenProfile: () -> Unit = {},
    onOpenDocuments: () -> Unit = {},
    onOpenSupport: () -> Unit = {},
    viewModel: DriverViewModel = viewModel(factory = ServiceLocator.driverViewModelFactory),
) {
    val state by viewModel.state.collectAsStateWithLifecycle()
    val context = LocalContext.current
    val snackbarHostState = remember { SnackbarHostState() }
    var selectedTab by remember { mutableIntStateOf(0) } // 0=Drive, 1=Earnings, 2=GHIX, 3=HMO/Ins, 4=Hub
    var showSosConfirm by remember { mutableStateOf(false) }
    var showHistory by remember { mutableStateOf(false) }
    var showWelfare by remember { mutableStateOf(false) }
    var showVehicleCare by remember { mutableStateOf(false) }
    var showCallOptions by remember { mutableStateOf(false) }
    var pendingCallAction by remember { mutableStateOf<(() -> Unit)?>(null) }
    var voiceEnabled by remember { mutableStateOf(true) }
    var voiceLanguage by remember { mutableStateOf(VoiceLanguage.ENGLISH) }
    var showHeatMap by remember { mutableStateOf(true) }
    var darkMapMode by remember { mutableStateOf(false) }

    val voiceNavigator = remember(context) { VoiceNavigator(context) }
    val alertPlayer = remember(context) { TripRequestAlertPlayer(context) }
    val callEngine = remember(context) { InAppVoiceCallEngine(context) }
    DisposableEffect(voiceNavigator, alertPlayer, callEngine) {
        onDispose {
            callEngine.stopAll()
            alertPlayer.release()
            voiceNavigator.shutdown()
        }
    }
    LaunchedEffect(voiceEnabled) { voiceNavigator.enabled = voiceEnabled }
    LaunchedEffect(voiceLanguage) { voiceNavigator.language = voiceLanguage }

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

    // Auto-switch back to Drive map tab whenever an incoming trip offer arrives
    LaunchedEffect(state.incomingRide?.id) {
        val offer = state.incomingRide
        if (offer != null) {
            selectedTab = 0
            alertPlayer.startIncomingTripAlert()
            voiceNavigator.announceIncomingRide(
                pickup = offer.pickup,
                pickupDistanceKm = offer.pickupDistanceKm,
                longPickupApproved = offer.longPickupFeeApproved,
            )
        } else {
            alertPlayer.stopIncomingTripAlert()
        }
    }

    // Play crisp 2-note chat ping whenever a new message arrives from the rider
    LaunchedEffect(state.lastIncomingChatAt) {
        if (state.lastIncomingChatAt > 0L) {
            alertPlayer.playChatPing()
        }
    }
    LaunchedEffect(state.routeDetails?.summary) {
        val route = state.routeDetails ?: return@LaunchedEffect
        val firstStep = route.steps.firstOrNull()
        if (firstStep != null) {
            voiceNavigator.announceRouteStep(firstStep)
        } else {
            voiceNavigator.announceRouteOverview(route.summary, route.distanceMeters, route.durationSeconds)
        }
    }
    LaunchedEffect(state.arrivedAtPickup) {
        if (state.arrivedAtPickup) voiceNavigator.announceArrivedAtPickup()
    }
    LaunchedEffect(state.rideStatus) {
        if (state.rideStatus == "ongoing") {
            state.activeRide?.let { voiceNavigator.announceTripStarted(it.destination) }
        }
    }
    LaunchedEffect(state.completedRideToRate?.id) {
        state.completedRideToRate?.let {
            voiceNavigator.announceTripCompleted(formatCurrency(it.fare), isDriver = true)
        }
    }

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

    // Automatically stop background location service when 24-hour Daily Pass expires and forces driver offline
    LaunchedEffect(state.isOnline) {
        if (!state.isOnline) {
            DriverLocationService.stop(context)
        }
    }

    // Open Paystack hosted checkout (Card / Bank Transfer / USSD) in browser when initialized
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

    if (showHistory) {
        DriverHistoryScreen(
            driver = state.driver,
            stats = state.stats,
            onBack = { showHistory = false },
        )
        return
    }

    if (showWelfare) {
        DriverWelfareScreen(
            state = state,
            onBack = { showWelfare = false },
            onRefresh = viewModel::loadWelfare,
            onEnrollHmo = viewModel::enrollHmo,
            onPayWeeklyHmo = viewModel::payWeeklyHmo,
            onEnrollOrPayInsurance = viewModel::enrollOrPayInsurance,
            onClearError = viewModel::clearError,
            onClearMessage = viewModel::clearMessage,
        )
        return
    }

    if (showVehicleCare) {
        VehicleCareScreen(
            state = state,
            onBack = { showVehicleCare = false },
            onRefresh = viewModel::loadVehicleCare,
            onUpdateCare = viewModel::updateVehicleCare,
            onLogService = viewModel::logVehicleService,
            onOpenGhix = {
                showVehicleCare = false
                selectedTab = 3
                viewModel.loadGhix()
            },
            onClearError = viewModel::clearError,
            onClearMessage = viewModel::clearMessage,
        )
        return
    }

    if (state.chatOpen && state.activeRide != null) {
        val riderName = state.activeRide?.user?.fullname?.displayName?.ifBlank { "Rider Chat" } ?: "Rider Chat"
        ChatScreen(
            participantName = riderName,
            currentRole = "driver",
            messages = state.chatMessages,
            loading = state.chatLoading,
            onSendMessage = viewModel::sendChatMessage,
            onBack = viewModel::closeChat,
        )
        return
    }

    val openExternalMaps: (String) -> Unit = { destination ->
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
                when (VoiceNavigator.parseVoiceCommand(spoken)) {
                    VoiceCommand.AcceptRide -> {
                        val offer = state.incomingRide ?: state.pendingRides.firstOrNull()
                        if (offer != null) viewModel.acceptRide(offer)
                        else voiceNavigator.speak("No pending ride request to accept.")
                    }
                    VoiceCommand.DeclineRide -> {
                        viewModel.declineIncomingRide()
                        voiceNavigator.speak("Request declined.")
                    }
                    VoiceCommand.Arrived -> {
                        viewModel.markArrivedAtPickup()
                    }
                    VoiceCommand.Navigate -> {
                        val ride = state.activeRide
                        if (ride != null) {
                            val target = if (state.rideStatus == "ongoing") ride.destination else ride.pickup
                            openExternalMaps(target)
                        } else {
                            voiceNavigator.speak("No active trip to navigate.")
                        }
                    }
                    VoiceCommand.RepeatDirections -> {
                        val step = state.routeDetails?.steps?.getOrNull(state.currentStepIndex)
                        if (step != null) voiceNavigator.announceRouteStep(step)
                        else voiceNavigator.speak("No active route directions right now.")
                    }
                    VoiceCommand.GoOnline -> {
                        setOnline(true)
                        voiceNavigator.announceOnlineStatus(true)
                    }
                    VoiceCommand.GoOffline -> {
                        setOnline(false)
                        voiceNavigator.announceOnlineStatus(false)
                    }
                    VoiceCommand.TriggerSos -> showSosConfirm = true
                    else -> voiceNavigator.speak("Heard: $spoken. Try Accept, Navigate, Arrived, Repeat directions, Go online, or SOS.")
                }
            }
        }
    }

    val launchVoiceCommand: () -> Unit = {
        val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
            putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            putExtra(RecognizerIntent.EXTRA_PROMPT, "Say: Accept, Navigate, Arrived, Repeat directions, or SOS")
        }
        runCatching { speechLauncher.launch(intent) }
            .onFailure { voiceNavigator.speak("Voice recognition is not available on this device.") }
    }

    Scaffold(
        snackbarHost = { SnackbarHost(snackbarHostState) },
        topBar = {
            if (selectedTab == 0 || selectedTab == 1 || selectedTab == 2 || selectedTab == 4) {
                DriverTopBar(
                    state = state,
                    onToggleOnline = setOnline,
                    onOpenWallet = viewModel::openWalletDialog,
                    onOpenDailyPass = { selectedTab = 2 },
                    onOpenSos = { showSosConfirm = true },
                )
            }
        },
        bottomBar = {
            NavigationBar(
                containerColor = MaterialTheme.colorScheme.surface,
                contentColor = MaterialTheme.colorScheme.onSurface,
                tonalElevation = 6.dp,
            ) {
                val navBrand = readableBrand()
                val navSuccess = readableSuccess()
                val navUnselected = MaterialTheme.colorScheme.onSurfaceVariant
                val navBrandIndicator = MaterialTheme.colorScheme.primaryContainer
                val navSuccessIndicator = MaterialTheme.colorScheme.tertiaryContainer
                val reqCount = state.pendingRides.size
                val ghixBadge = state.ghix?.guaranteeRequests?.count {
                    it.status == "pending" || it.status == "charged"
                } ?: 0
                NavigationBarItem(
                    selected = selectedTab == 0,
                    onClick = { selectedTab = 0 },
                    icon = { Icon(Icons.Filled.LocationOn, contentDescription = "Drive") },
                    label = { Text("Drive", fontSize = 11.sp, maxLines = 1, fontWeight = FontWeight.SemiBold) },
                    colors = NavigationBarItemDefaults.colors(
                        selectedIconColor = MaterialTheme.colorScheme.onPrimaryContainer,
                        selectedTextColor = navBrand,
                        unselectedIconColor = navUnselected,
                        unselectedTextColor = navUnselected,
                        indicatorColor = navBrandIndicator,
                    ),
                )
                NavigationBarItem(
                    selected = selectedTab == 1,
                    onClick = {
                        selectedTab = 1
                        viewModel.loadPendingRides(allowWhenOffline = true)
                    },
                    icon = { Icon(Icons.Filled.List, contentDescription = "Trip Requests") },
                    label = {
                        Text(
                            if (reqCount > 0) "Trips($reqCount)" else "Requests",
                            fontSize = 11.sp,
                            maxLines = 1,
                            fontWeight = FontWeight.SemiBold,
                        )
                    },
                    colors = NavigationBarItemDefaults.colors(
                        selectedIconColor = MaterialTheme.colorScheme.onTertiaryContainer,
                        selectedTextColor = navSuccess,
                        unselectedIconColor = navUnselected,
                        unselectedTextColor = navUnselected,
                        indicatorColor = navSuccessIndicator,
                    ),
                )
                NavigationBarItem(
                    selected = selectedTab == 2,
                    onClick = {
                        selectedTab = 2
                        viewModel.loadDailyPass()
                        viewModel.loadStats()
                    },
                    icon = { Icon(Icons.Filled.DateRange, contentDescription = "Earnings") },
                    label = { Text("Earnings", fontSize = 11.sp, maxLines = 1, fontWeight = FontWeight.SemiBold) },
                    colors = NavigationBarItemDefaults.colors(
                        selectedIconColor = MaterialTheme.colorScheme.onPrimaryContainer,
                        selectedTextColor = navBrand,
                        unselectedIconColor = navUnselected,
                        unselectedTextColor = navUnselected,
                        indicatorColor = navBrandIndicator,
                    ),
                )
                NavigationBarItem(
                    selected = selectedTab == 3,
                    onClick = {
                        selectedTab = 3
                        viewModel.loadGhix()
                    },
                    icon = { Icon(Icons.Filled.Build, contentDescription = "GHIX Parts") },
                    label = {
                        Text(
                            if (ghixBadge > 0) "GHIX($ghixBadge)" else "GHIX",
                            fontSize = 11.sp,
                            maxLines = 1,
                            fontWeight = FontWeight.SemiBold,
                        )
                    },
                    colors = NavigationBarItemDefaults.colors(
                        selectedIconColor = MaterialTheme.colorScheme.onPrimaryContainer,
                        selectedTextColor = navBrand,
                        unselectedIconColor = navUnselected,
                        unselectedTextColor = navUnselected,
                        indicatorColor = navBrandIndicator,
                    ),
                )
                NavigationBarItem(
                    selected = selectedTab == 4,
                    onClick = { selectedTab = 4 },
                    icon = { Icon(Icons.Filled.Menu, contentDescription = "Driver Hub") },
                    label = { Text("Hub", fontSize = 11.sp, maxLines = 1, fontWeight = FontWeight.SemiBold) },
                    colors = NavigationBarItemDefaults.colors(
                        selectedIconColor = MaterialTheme.colorScheme.onPrimaryContainer,
                        selectedTextColor = navBrand,
                        unselectedIconColor = navUnselected,
                        unselectedTextColor = navUnselected,
                        indicatorColor = navBrandIndicator,
                    ),
                )
            }
        },
    ) { innerPadding ->
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding),
        ) {
            when (selectedTab) {
                1 -> DriverRequestsBoardTab(
                    state = state,
                    onRefresh = { viewModel.loadPendingRides(allowWhenOffline = true) },
                    onGoOnline = {
                        setOnline(true)
                        voiceNavigator.announceOnlineStatus(true)
                    },
                    onAcceptRide = { ride ->
                        viewModel.acceptRide(ride)
                        selectedTab = 0
                    },
                    onSkipRide = { ride -> viewModel.dismissPendingRide(ride.id) },
                    onOpenActiveTrip = { selectedTab = 0 },
                )
                2 -> DriverEarningsPassTab(
                    state = state,
                    onActivateTrial = { viewModel.activateDailyPass(useFreeTrial = true) },
                    onBuyDailyPass = { viewModel.activateDailyPass(useFreeTrial = false) },
                    onPayDailyPassPaystack = {
                        val price = state.dailyPass?.priceNgn ?: 6000
                        viewModel.startPaystackCheckout("daily_pass", price)
                    },
                    onTopUpWalletPaystack = { amt ->
                        viewModel.startPaystackCheckout("wallet_topup", amt)
                    },
                    onVerifyPaystack = viewModel::verifyPendingPaystackPayment,
                    onToggleAutoBuy = { enabled ->
                        viewModel.updatePreferences(autoBuyDailyPass = enabled)
                    },
                    onOpenWallet = viewModel::openWalletDialog,
                    onOpenFullHistory = { showHistory = true },
                    onRefresh = {
                        viewModel.loadDailyPass()
                        viewModel.loadStats()
                    },
                )
                3 -> GhixScreen(
                    state = state,
                    onBack = { selectedTab = 0 },
                    onRefresh = viewModel::loadGhix,
                    onCheckGuarantor = viewModel::checkGhixGuarantor,
                    onClearGuarantorCheck = viewModel::clearGhixGuarantorCheck,
                    onSubmitRequest = viewModel::requestGhixLoan,
                    onRespondGuarantee = viewModel::respondGhixGuarantee,
                    onRepayLoan = viewModel::repayGhixLoan,
                    onPayGuaranteeShare = viewModel::payGhixGuaranteeShare,
                    onClearError = viewModel::clearError,
                    onClearMessage = viewModel::clearMessage,
                )
                4 -> DriverToolsHubTab(
                    state = state,
                    onUpdatePreferences = { svc, area, dest, autoBuy, breakMins, clearBrk ->
                        viewModel.updatePreferences(
                            serviceMode = svc,
                            workingArea = area,
                            destinationMode = dest,
                            autoBuyDailyPass = autoBuy,
                            breakMinutes = breakMins,
                            clearBreak = clearBrk,
                        )
                    },
                    onOpenEarnings = { selectedTab = 2 },
                    onOpenGhix = { selectedTab = 3 },
                    onOpenWelfare = {
                        viewModel.loadWelfare()
                        showWelfare = true
                    },
                    onOpenVehicleCare = {
                        viewModel.loadVehicleCare()
                        showVehicleCare = true
                    },
                    onOpenHistory = { showHistory = true },
                    onOpenDocuments = onOpenDocuments,
                    onOpenProfile = onOpenProfile,
                    onOpenSupport = onOpenSupport,
                    onOpenSos = { showSosConfirm = true },
                    onLogout = {
                        DriverLocationService.stop(context)
                        viewModel.signOut()
                    },
                )
                else -> Box(modifier = Modifier.fillMaxSize()) {
                    TagRideNavigationMap(
                        location = state.location,
                        locationAccuracyMeters = state.locationAccuracyMeters,
                        routeDetails = state.routeDetails,
                        encodedPolyline = state.activeRide?.polyline,
                        currentStepIndex = state.currentStepIndex,
                        demandCells = state.demandCells,
                        showHeatMap = showHeatMap && state.activeRide == null,
                        darkMapMode = darkMapMode,
                        isDriverRole = true,
                        onToggleDarkMap = { darkMapMode = !darkMapMode },
                        onToggleHeatMap = { showHeatMap = !showHeatMap },
                        onVoiceCommandClick = launchVoiceCommand,
                        onRecenter = viewModel::refreshLocation,
                        modifier = Modifier.fillMaxSize(),
                    )

                    // Top Turn-by-Turn Route Advice & Interactive Voice HUD
                    state.routeDetails?.let { route ->
                        RouteGuidanceHud(
                            route = route,
                            currentStepIndex = state.currentStepIndex,
                            voiceEnabled = voiceEnabled,
                            voiceLanguage = voiceLanguage,
                            onStepChange = { idx ->
                                viewModel.selectRouteStep(idx)
                                route.steps.getOrNull(idx)?.let { voiceNavigator.announceRouteStep(it) }
                            },
                            onSpeakCurrentStep = {
                                val step = route.steps.getOrNull(state.currentStepIndex)
                                if (step != null) voiceNavigator.announceRouteStep(step)
                                else voiceNavigator.announceRouteOverview(
                                    route.summary,
                                    route.distanceMeters,
                                    route.durationSeconds,
                                )
                            },
                            onToggleVoice = { voiceEnabled = !voiceEnabled },
                            onCycleLanguage = {
                                val values = VoiceLanguage.values()
                                voiceLanguage = values[(voiceLanguage.ordinal + 1) % values.size]
                                voiceNavigator.language = voiceLanguage
                                voiceNavigator.speak("Voice language set to ${voiceLanguage.label}")
                            },
                            onLaunchExternalNav = state.activeRide?.let { ride ->
                                {
                                    val dest = if (state.rideStatus == "ongoing") ride.destination else ride.pickup
                                    openExternalMaps(dest)
                                }
                            },
                            modifier = Modifier
                                .align(Alignment.TopCenter)
                                .padding(12.dp),
                        )
                    }

                    // Bottom Active Ride / Pending Requests / Online Status / Daily Pass Panel
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .align(Alignment.BottomCenter),
                    ) {
                        if (state.activeRide != null) {
                            ActiveDriverRidePanel(
                                ride = state.activeRide!!,
                                status = state.rideStatus ?: state.activeRide!!.status,
                                arrivedAtPickup = state.arrivedAtPickup,
                                arrivedAtMillis = state.arrivedAtMillis,
                                otp = state.otpInput,
                                loading = state.loading,
                                onOtpChange = viewModel::onOtpChange,
                                onMarkArrived = viewModel::markArrivedAtPickup,
                                onStartTrip = viewModel::startTrip,
                                onEndTrip = viewModel::endTrip,
                                onCancelRide = { viewModel.cancelActiveRide("other") },
                                onOpenChat = viewModel::openChat,
                                onOpenCallOptions = { showCallOptions = true },
                                onTriggerSos = { showSosConfirm = true },
                                onNavigate = openExternalMaps,
                            )
                        } else if (state.incomingRide != null) {
                            IncomingRideOfferCard(
                                ride = state.incomingRide!!,
                                countdown = state.countdown,
                                loading = state.loading,
                                onAccept = viewModel::acceptIncomingRide,
                                onDecline = viewModel::declineIncomingRide,
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(12.dp),
                            )
                        } else if (state.isOnline && state.pendingRides.isNotEmpty()) {
                            PendingRidesStrip(
                                rides = state.pendingRides,
                                loading = state.loading,
                                onAccept = viewModel::acceptRide,
                                onReject = { ride -> viewModel.dismissPendingRide(ride.id) },
                                onViewAllRequests = { selectedTab = 1 },
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(12.dp),
                            )
                        } else if (state.isOnline) {
                            OnlineReadyStrip(
                                state = state,
                                onOpenRequests = {
                                    selectedTab = 1
                                    viewModel.loadPendingRides(allowWhenOffline = true)
                                },
                                onOpenEarnings = { selectedTab = 2 },
                                onOpenGhix = { selectedTab = 3 },
                                onOpenWelfare = {
                                    viewModel.loadWelfare()
                                    showWelfare = true
                                },
                                onOpenVehicleCare = {
                                    viewModel.loadVehicleCare()
                                    showVehicleCare = true
                                },
                                onOpenHub = { selectedTab = 4 },
                                onQuickBreak = { viewModel.updatePreferences(breakMinutes = 15) },
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(12.dp),
                            )
                        } else {
                            OfflineCard(
                                dailyPass = state.dailyPass,
                                pendingCount = state.pendingRides.size,
                                loading = state.loading,
                                onActivateTrial = { viewModel.activateDailyPass(useFreeTrial = true) },
                                onBuyDailyPass = { viewModel.activateDailyPass(useFreeTrial = false) },
                                onOpenRequests = {
                                    selectedTab = 1
                                    viewModel.loadPendingRides(allowWhenOffline = true)
                                },
                                onOpenGhix = { selectedTab = 3 },
                                onOpenWelfare = {
                                    viewModel.loadWelfare()
                                    showWelfare = true
                                },
                                onOpenVehicleCare = {
                                    viewModel.loadVehicleCare()
                                    showVehicleCare = true
                                },
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(12.dp),
                                onGoOnline = {
                                    setOnline(true)
                                    voiceNavigator.announceOnlineStatus(true)
                                },
                            )
                        }
                    }
                }
            }
        }

        if (showCallOptions && state.activeRide != null) {
            val rider = state.activeRide!!.user
            val riderName = rider?.fullname?.displayName?.ifBlank { "Your Rider" } ?: "Your Rider"
            val riderPhone = rider?.phone.orEmpty()
            CallOptionsDialog(
                participantName = riderName,
                phoneNumber = riderPhone,
                onInAppCall = {
                    showCallOptions = false
                    runWithMicPermission { viewModel.startInAppCall() }
                },
                onNetworkCall = {
                    showCallOptions = false
                    if (riderPhone.isNotBlank()) {
                        runCatching {
                            context.startActivity(Intent(Intent.ACTION_DIAL, Uri.parse("tel:$riderPhone")))
                        }
                    }
                },
                onDismiss = { showCallOptions = false },
            )
        }

        if (state.callStatus != "idle") {
            val riderPhone = state.activeRide?.user?.phone.orEmpty()
            InAppCallOverlay(
                callStatus = state.callStatus,
                peerName = state.callPeerName,
                phoneNumber = riderPhone,
                muted = state.callMuted,
                speakerOn = state.callSpeakerOn,
                onAnswer = { runWithMicPermission { viewModel.answerInAppCall() } },
                onDecline = { viewModel.endInAppCall("declined") },
                onEnd = { viewModel.endInAppCall("ended") },
                onToggleMute = viewModel::toggleCallMute,
                onToggleSpeaker = viewModel::toggleCallSpeaker,
                onSwitchToNetworkCall = {
                    viewModel.endInAppCall("switched_to_gsm")
                    if (riderPhone.isNotBlank()) {
                        runCatching {
                            context.startActivity(Intent(Intent.ACTION_DIAL, Uri.parse("tel:$riderPhone")))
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
    onOpenDailyPass: () -> Unit,
    onOpenSos: () -> Unit,
) {
    val passActive = state.dailyPass?.status == "active"
    Surface(color = MaterialTheme.colorScheme.surface, shadowElevation = 2.dp) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .statusBarsPadding()
                .padding(horizontal = 14.dp, vertical = 10.dp),
        ) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(modifier = Modifier.weight(1f)) {
                    Image(
                        painter = painterResource(
                            if (androidx.compose.foundation.isSystemInDarkTheme()) R.drawable.tagride_logo_white
                            else R.drawable.tagride_logo,
                        ),
                        contentDescription = "TagRide Driver",
                        contentScale = ContentScale.Fit,
                        alignment = Alignment.CenterStart,
                        modifier = Modifier.size(width = 148.dp, height = 34.dp),
                    )
                    Text(
                        text = state.driver?.fullname?.displayName?.ifBlank { "Driver" } ?: "Driver",
                        style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
                        color = MaterialTheme.colorScheme.onSurface,
                        maxLines = 1,
                    )
                    Text(
                        text = state.driver?.vehicle?.let {
                            listOf(
                                it.color,
                                it.makeModel.ifBlank { it.type.uppercase() },
                                it.number,
                            ).filter { s -> s.isNotBlank() }.joinToString(" · ")
                        } ?: "Your driver workspace",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        maxLines = 1,
                    )
                }
                Surface(
                    shape = RoundedCornerShape(12.dp),
                    color = MaterialTheme.colorScheme.secondaryContainer,
                    contentColor = MaterialTheme.colorScheme.onSecondaryContainer,
                    modifier = Modifier.clickable { onOpenWallet() },
                ) {
                    Text(
                        text = formatCurrency(state.driver?.wallet?.balance),
                        style = MaterialTheme.typography.labelLarge.copy(fontWeight = FontWeight.Bold),
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 7.dp),
                    )
                }
                Spacer(Modifier.width(6.dp))
                Text(
                    text = "★ ${String.format(java.util.Locale.US, "%.1f", state.driver?.rating ?: 5.0)}",
                    color = MaterialTheme.colorScheme.onSurface,
                    style = MaterialTheme.typography.labelLarge,
                )
            }

            Spacer(Modifier.height(8.dp))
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
                    shape = RoundedCornerShape(10.dp),
                ) {
                    Text(
                        text = if (state.isOnline) "Online" else "Offline",
                        style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.Bold),
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                    )
                }
                Spacer(Modifier.width(4.dp))
                Switch(
                    checked = state.isOnline,
                    onCheckedChange = onToggleOnline,
                    colors = SwitchDefaults.colors(
                        checkedThumbColor = Color.White,
                        checkedTrackColor = Success,
                        uncheckedThumbColor = MaterialTheme.colorScheme.surface,
                        uncheckedTrackColor = MaterialTheme.colorScheme.outline,
                    ),
                )
                Spacer(Modifier.weight(1f))
                Surface(
                    shape = RoundedCornerShape(10.dp),
                    color = if (passActive) Color(0xFF065F46) else BrandMaroon,
                    contentColor = Color.White,
                    modifier = Modifier.clickable { onOpenDailyPass() },
                ) {
                    Text(
                        text = if (passActive) {
                            val mins = state.dailyPass?.activePass?.remainingMinutes ?: 0
                            if (mins > 0) "Pass · ${mins / 60}h ${mins % 60}m" else "24h Pass Active"
                        } else {
                            "24h Pass ₦${state.dailyPass?.priceNgn ?: 6000}"
                        },
                        style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.Bold),
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 7.dp),
                    )
                }
                Spacer(Modifier.width(6.dp))
                IconButton(onClick = onOpenSos, modifier = Modifier.size(36.dp)) {
                    Icon(Icons.Filled.Warning, contentDescription = "SOS Emergency", tint = readableDanger())
                }
            }
        }
    }
}

@Composable
private fun OnlineReadyStrip(
    state: DriverUiState,
    onOpenRequests: () -> Unit,
    onOpenEarnings: () -> Unit,
    onOpenGhix: () -> Unit,
    onOpenWelfare: () -> Unit,
    onOpenVehicleCare: () -> Unit,
    onOpenHub: () -> Unit,
    onQuickBreak: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val serviceLabel = when (state.serviceMode) {
        "bike" -> "Bike Delivery"
        "haulage" -> "Haulage"
        else -> "Car Ride"
    }
    Card(
        shape = RoundedCornerShape(22.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        elevation = CardDefaults.cardElevation(defaultElevation = 10.dp),
        modifier = modifier,
    ) {
        Column(modifier = Modifier.fillMaxWidth().padding(14.dp)) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
                modifier = Modifier.fillMaxWidth(),
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = "You're Online · Ready for $serviceLabel",
                        style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.Bold),
                        color = readableSuccess(),
                    )
                    Text(
                        text = buildString {
                            append(state.workingArea.ifBlank { "Active Zone" })
                            if (state.destinationMode.isNotBlank()) {
                                append(" · Heading to ${state.destinationMode}")
                            } else {
                                append(" · You keep 100% of fares")
                            }
                        },
                        style = MaterialTheme.typography.bodySmall,
                        color = readableMuted(),
                        maxLines = 1,
                    )
                }
            }
            Spacer(Modifier.height(10.dp))
            Row(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                modifier = Modifier.horizontalScroll(rememberScrollState()),
            ) {
                QuickChip(
                    if (state.pendingRides.isNotEmpty()) "Pick Trip (${state.pendingRides.size})" else "Trip Requests",
                    readableSuccess(),
                    onOpenRequests,
                )
                QuickChip("Net Profit", readableBrand(), onOpenEarnings)
                QuickChip(
                    when (state.vehicleCare?.serviceStatus) {
                        "overdue" -> "Service Overdue!"
                        "due_soon" -> "Service Due Soon"
                        else -> "Mileage & Care"
                    },
                    when (state.vehicleCare?.serviceStatus) {
                        "overdue" -> readableDanger()
                        "due_soon" -> readableWarning()
                        else -> readableInfo()
                    },
                    onOpenVehicleCare,
                )
                QuickChip("GHIX Parts", readableBrand(), onOpenGhix)
                QuickChip("HMO & Insurance", readableSuccess(), onOpenWelfare)
                QuickChip("15m Break", readableWarning(), onQuickBreak)
                QuickChip("All Tools", readableInfo(), onOpenHub)
            }
        }
    }
}

@Composable
private fun QuickChip(label: String, tint: Color, onClick: () -> Unit) {
    Surface(
        shape = RoundedCornerShape(10.dp),
        color = tint.copy(alpha = 0.18f),
        contentColor = tint,
        modifier = Modifier.clickable { onClick() },
    ) {
        Text(
            text = label,
            style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.Bold),
            modifier = Modifier.padding(horizontal = 10.dp, vertical = 7.dp),
        )
    }
}

@Composable
private fun OfflineCard(
    dailyPass: com.tagride.app.data.remote.DailyPassOverviewDto?,
    pendingCount: Int,
    loading: Boolean,
    onActivateTrial: () -> Unit,
    onBuyDailyPass: () -> Unit,
    onOpenRequests: () -> Unit,
    onOpenGhix: () -> Unit,
    onOpenWelfare: () -> Unit,
    onOpenVehicleCare: () -> Unit,
    modifier: Modifier = Modifier,
    onGoOnline: () -> Unit,
) {
    val passActive = dailyPass?.status == "active"
    val priceNgn = dailyPass?.priceNgn ?: 6000
    Card(
        shape = RoundedCornerShape(28.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        elevation = CardDefaults.cardElevation(defaultElevation = 10.dp),
        modifier = modifier,
    ) {
        Column(modifier = Modifier.fillMaxWidth().padding(20.dp)) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
                modifier = Modifier.fillMaxWidth(),
            ) {
                com.tagride.app.ui.components.TagRideStatusPill(
                    text = if (passActive) "DAILY PASS ACTIVE · KEEP 100%" else "FIXED DAILY PASS · ${formatCurrency(priceNgn)}",
                )
            }
            Spacer(Modifier.height(10.dp))
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = "Pay ${formatCurrency(priceNgn)} for the day. Keep 100% of your fares.",
                        style = MaterialTheme.typography.titleLarge.copy(fontWeight = FontWeight.Bold),
                    )
                    Spacer(Modifier.height(4.dp))
                    Text(
                        text = if (passActive) {
                            "Your 24-hour pass is active (${dailyPass?.activePass?.expiresLabel ?: "Stops automatically after 24 hours"}). Go online to receive trips with ₦0 commission."
                        } else {
                            "Activate a 24-hour Daily Pass or claim your 1st Day Free Trial. Subscription runs for 24 hours and stops automatically."
                        },
                        style = MaterialTheme.typography.bodySmall,
                        color = readableMuted(),
                    )
                }
                Image(
                    painter = painterResource(R.drawable.tagride_car),
                    contentDescription = null,
                    contentScale = ContentScale.Fit,
                    modifier = Modifier.size(width = 92.dp, height = 72.dp),
                )
            }
            Spacer(Modifier.height(14.dp))
            if (!passActive) {
                Row(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    if (dailyPass?.freeTrialEligible == true) {
                        Button(
                            onClick = onActivateTrial,
                            enabled = !loading,
                            colors = ButtonDefaults.buttonColors(
                                containerColor = Success,
                                contentColor = Color.White,
                            ),
                            shape = RoundedCornerShape(14.dp),
                            modifier = Modifier.weight(1f).height(48.dp),
                        ) {
                            Text("1st Day Free", fontWeight = FontWeight.Bold, color = Color.White)
                        }
                    }
                    Button(
                        onClick = onBuyDailyPass,
                        enabled = !loading,
                        colors = ButtonDefaults.buttonColors(
                            containerColor = BrandMaroon,
                            contentColor = Color.White,
                        ),
                        shape = RoundedCornerShape(14.dp),
                        modifier = Modifier.weight(1f).height(48.dp),
                    ) {
                        Text("Buy Pass (${formatCurrency(priceNgn)})", fontWeight = FontWeight.Bold, color = Color.White)
                    }
                }
                Spacer(Modifier.height(8.dp))
            }
            Button(
                onClick = onGoOnline,
                enabled = !loading,
                colors = ButtonDefaults.buttonColors(
                    containerColor = Success,
                    contentColor = Color.White,
                ),
                shape = RoundedCornerShape(16.dp),
                modifier = Modifier.fillMaxWidth().height(52.dp),
            ) {
                Text("Go online", style = MaterialTheme.typography.labelLarge, color = Color.White)
            }
            Spacer(Modifier.height(8.dp))
            OutlinedButton(
                onClick = onOpenRequests,
                shape = RoundedCornerShape(14.dp),
                modifier = Modifier.fillMaxWidth().height(44.dp),
            ) {
                Text(
                    text = if (pendingCount > 0) {
                        "Browse Trip Requests ($pendingCount Waiting)"
                    } else {
                        "Browse Waiting Trip Requests"
                    },
                    color = readableSuccess(),
                    fontWeight = FontWeight.Bold,
                    fontSize = 12.sp,
                )
            }
            Spacer(Modifier.height(6.dp))
            OutlinedButton(
                onClick = onOpenGhix,
                shape = RoundedCornerShape(14.dp),
                modifier = Modifier.fillMaxWidth().height(44.dp),
            ) {
                Text(
                    "GHIX Car Parts · Pay Little by Little (1m / 3m / 6m)",
                    color = readableBrand(),
                    fontWeight = FontWeight.Bold,
                    fontSize = 12.sp,
                )
            }
            Spacer(Modifier.height(6.dp))
            OutlinedButton(
                onClick = onOpenWelfare,
                shape = RoundedCornerShape(14.dp),
                modifier = Modifier.fillMaxWidth().height(44.dp),
            ) {
                Text(
                    "Weekly HMO Cover & Car Insurance",
                    color = readableSuccess(),
                    fontWeight = FontWeight.Bold,
                    fontSize = 12.sp,
                )
            }
            Spacer(Modifier.height(6.dp))
            OutlinedButton(
                onClick = onOpenVehicleCare,
                shape = RoundedCornerShape(14.dp),
                modifier = Modifier.fillMaxWidth().height(44.dp),
            ) {
                Text(
                    "Mileage Calculator, Engine Service & EV Care Tips",
                    color = readableInfo(),
                    fontWeight = FontWeight.Bold,
                    fontSize = 12.sp,
                )
            }
        }
    }
}

@Composable
private fun PendingRidesStrip(
    rides: List<RideDto>,
    loading: Boolean,
    onAccept: (RideDto) -> Unit,
    onReject: (RideDto) -> Unit,
    onViewAllRequests: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val first = rides.firstOrNull() ?: return
    val distLabel = first.pickupDistanceKm?.let {
        String.format(java.util.Locale.US, "%.1f km away", it)
    } ?: "Closest match"
    Card(
        shape = RoundedCornerShape(22.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        elevation = CardDefaults.cardElevation(defaultElevation = 12.dp),
        modifier = modifier,
    ) {
        Column(modifier = Modifier.fillMaxWidth().padding(16.dp)) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
                modifier = Modifier.fillMaxWidth(),
            ) {
                Text(
                    text = "ASSIGNED TO YOU (${rides.size})",
                    style = MaterialTheme.typography.labelMedium.copy(
                        color = readableBrand(),
                        fontWeight = FontWeight.ExtraBold,
                    ),
                )
                Surface(
                    color = softSuccessContainer(),
                    shape = RoundedCornerShape(10.dp),
                ) {
                    Text(
                        text = distLabel,
                        color = readableSuccess(),
                        style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.Bold),
                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
                    )
                }
            }
            if (first.longPickupFeeApproved) {
                Spacer(Modifier.height(6.dp))
                Surface(
                    color = Color(0xFF065F46),
                    shape = RoundedCornerShape(8.dp),
                ) {
                    Text(
                        text = "+${formatCurrency(if (first.longPickupFeeNgn > 0) first.longPickupFeeNgn else 1000)} Long Pickup Approved",
                        color = Color.White,
                        fontSize = 11.sp,
                        fontWeight = FontWeight.ExtraBold,
                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
                    )
                }
            }
            Spacer(Modifier.height(6.dp))
            Text(
                text = "Pickup: ${first.pickup}",
                style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.SemiBold),
                color = MaterialTheme.colorScheme.onSurface,
                maxLines = 2,
            )
            Spacer(Modifier.height(10.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                OutlinedButton(
                    onClick = { onReject(first) },
                    enabled = !loading,
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier.weight(0.38f).height(48.dp),
                ) {
                    Text(
                        "Reject",
                        fontWeight = FontWeight.Bold,
                        color = readableBrand(),
                    )
                }
                Button(
                    onClick = { onAccept(first) },
                    enabled = !loading,
                    colors = ButtonDefaults.buttonColors(
                        containerColor = Success,
                        contentColor = Color.White,
                    ),
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier.weight(0.62f).height(48.dp),
                ) {
                    Text("Accept Trip", fontWeight = FontWeight.Bold, color = Color.White)
                }
            }
        }
    }
}

@Composable
private fun IncomingRideOfferCard(
    ride: RideDto,
    countdown: Int,
    loading: Boolean,
    onAccept: () -> Unit,
    onDecline: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val progress = (countdown.coerceIn(0, 20) / 20f)
    val barColor = when {
        countdown > 10 -> Color(0xFF10B981)
        countdown > 5 -> Color(0xFFF59E0B)
        else -> Color(0xFFEF4444)
    }
    val pickupDistLabel = ride.pickupDistanceKm?.let {
        String.format(java.util.Locale.US, "%.1f km to pickup", it)
    } ?: "Closest available driver"
    val riderName = ride.user?.fullname?.displayName?.ifBlank { "TagRide Rider" } ?: "TagRide Rider"
    val riderRating = ride.user?.rating ?: 5.0

    Card(
        shape = RoundedCornerShape(26.dp),
        colors = CardDefaults.cardColors(containerColor = Color(0xFF0F172A)),
        elevation = CardDefaults.cardElevation(defaultElevation = 18.dp),
        modifier = modifier,
    ) {
        Column(modifier = Modifier.fillMaxWidth().padding(18.dp)) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
                modifier = Modifier.fillMaxWidth(),
            ) {
                Surface(color = Color(0xFF065F46), shape = RoundedCornerShape(10.dp)) {
                    Text(
                        text = "CLOSEST MATCH · ASSIGNED TO YOU",
                        color = Color(0xFFA7F3D0),
                        fontSize = 11.sp,
                        fontWeight = FontWeight.ExtraBold,
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp),
                    )
                }
                Surface(color = barColor, shape = RoundedCornerShape(50)) {
                    Text(
                        text = "${countdown}s",
                        color = Color.White,
                        fontWeight = FontWeight.ExtraBold,
                        fontSize = 13.sp,
                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 4.dp),
                    )
                }
            }

            Spacer(Modifier.height(10.dp))
            LinearProgressIndicator(
                progress = progress,
                color = barColor,
                trackColor = Color.White.copy(alpha = 0.16f),
                modifier = Modifier
                    .fillMaxWidth()
                    .height(6.dp)
                    .clip(RoundedCornerShape(50)),
            )

            Spacer(Modifier.height(14.dp))
            Column {
                Text(
                    text = pickupDistLabel,
                    color = Color.White,
                    fontSize = 26.sp,
                    fontWeight = FontWeight.ExtraBold,
                )
                Text(
                    text = "$riderName · ★ ${String.format(java.util.Locale.US, "%.1f", riderRating)} · ${if (ride.paymentMethod == "pay_later") "Pay Later (Instant Platform Pay)" else "Cash Trip"}",
                    color = Color(0xFF6EE7B7),
                    fontSize = 12.sp,
                    fontWeight = FontWeight.SemiBold,
                )
            }

            if (ride.longPickupFeeApproved) {
                Spacer(Modifier.height(10.dp))
                Surface(
                    color = Color(0xFF065F46),
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Text(
                        text = "+${formatCurrency(if (ride.longPickupFeeNgn > 0) ride.longPickupFeeNgn else 1000)} LONG-PICKUP FEE APPROVED BY RIDER",
                        color = Color(0xFFFDE68A),
                        fontSize = 11.sp,
                        fontWeight = FontWeight.ExtraBold,
                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                    )
                }
            }

            Spacer(Modifier.height(14.dp))
            Surface(
                color = Color.White.copy(alpha = 0.08f),
                shape = RoundedCornerShape(16.dp),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Row(
                    verticalAlignment = Alignment.Top,
                    modifier = Modifier.padding(12.dp),
                ) {
                    Icon(Icons.Filled.Place, contentDescription = null, tint = Color(0xFF34D399), modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(8.dp))
                    Column {
                        Text("PICKUP LOCATION", color = Color(0xFF94A3B8), fontSize = 10.sp, fontWeight = FontWeight.Bold)
                        Text(ride.pickup, color = Color.White, fontSize = 14.sp, maxLines = 3)
                    }
                }
            }

            Spacer(Modifier.height(14.dp))
            Row(
                horizontalArrangement = Arrangement.spacedBy(10.dp),
                modifier = Modifier.fillMaxWidth(),
            ) {
                OutlinedButton(
                    onClick = onDecline,
                    enabled = !loading,
                    shape = RoundedCornerShape(16.dp),
                    modifier = Modifier.weight(0.38f).height(56.dp),
                ) {
                    Text("Reject", color = Color.White, fontWeight = FontWeight.Bold)
                }
                Button(
                    onClick = onAccept,
                    enabled = !loading,
                    colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF059669)),
                    shape = RoundedCornerShape(16.dp),
                    modifier = Modifier.weight(0.62f).height(56.dp),
                ) {
                    if (loading) {
                        CircularProgressIndicator(color = Color.White, modifier = Modifier.size(20.dp))
                    } else {
                        Text(
                            text = "ACCEPT TRIP",
                            color = Color.White,
                            fontSize = 16.sp,
                            fontWeight = FontWeight.ExtraBold,
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun ActiveDriverRidePanel(
    ride: RideDto,
    status: String,
    otp: String,
    arrivedAtPickup: Boolean,
    arrivedAtMillis: Long?,
    loading: Boolean,
    onOtpChange: (String) -> Unit,
    onMarkArrived: () -> Unit,
    onStartTrip: () -> Unit,
    onEndTrip: () -> Unit,
    onCancelRide: () -> Unit,
    onOpenChat: () -> Unit,
    onOpenCallOptions: () -> Unit,
    onTriggerSos: () -> Unit,
    onNavigate: (String) -> Unit,
) {
    var waitSeconds by remember(arrivedAtMillis) { mutableStateOf(0) }
    LaunchedEffect(arrivedAtPickup, arrivedAtMillis, status) {
        if (status == "accepted" && arrivedAtPickup) {
            val start = arrivedAtMillis ?: System.currentTimeMillis()
            while (true) {
                waitSeconds = ((System.currentTimeMillis() - start) / 1000L).toInt().coerceAtLeast(0)
                kotlinx.coroutines.delay(1000)
            }
        }
    }
    val waitLabel = String.format(java.util.Locale.US, "%02d:%02d", waitSeconds / 60, waitSeconds % 60)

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
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
                modifier = Modifier.fillMaxWidth(),
            ) {
                com.tagride.app.ui.components.TagRideStatusPill(
                    text = when {
                        status == "ongoing" -> "TRIP IN PROGRESS"
                        arrivedAtPickup -> "ARRIVED · WAITING $waitLabel"
                        else -> "NEXT: PICK UP RIDER"
                    },
                    tone = if (status == "ongoing" || arrivedAtPickup) {
                        com.tagride.app.ui.components.TagRideStatusTone.POSITIVE
                    } else {
                        com.tagride.app.ui.components.TagRideStatusTone.BRAND
                    },
                )
            }
            Spacer(Modifier.height(10.dp))
            Row(verticalAlignment = Alignment.Top, modifier = Modifier.fillMaxWidth()) {
                Text(
                    text = when {
                        status == "ongoing" -> "Take your rider to the destination"
                        arrivedAtPickup -> "Waiting for rider OTP"
                        else -> "Head to pickup"
                    },
                    style = MaterialTheme.typography.headlineMedium,
                    modifier = Modifier.weight(1f),
                )
                Spacer(Modifier.width(12.dp))
                Column(horizontalAlignment = Alignment.End) {
                    Text(
                        text = "You keep 100%",
                        style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.Bold),
                        color = readableSuccess(),
                    )
                    Text(
                        text = formatCurrency(ride.fare),
                        style = MaterialTheme.typography.titleLarge,
                        color = readableBrand(),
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
                    Text(
                        text = "PICKUP",
                        style = MaterialTheme.typography.labelSmall,
                        color = readableSuccess(),
                    )
                if (ride.paymentMethod == "pay_later") {
                    Surface(
                        color = Color(0xFF065F46),
                        shape = RoundedCornerShape(10.dp),
                        modifier = Modifier.fillMaxWidth().padding(vertical = 6.dp),
                    ) {
                        Text(
                            text = "RIDE-NOW-PAY-LATER · PAID BY TAGRIDE PLATFORM IMMEDIATELY — DO NOT COLLECT CASH",
                            color = Color.White,
                            fontSize = 11.sp,
                            fontWeight = FontWeight.ExtraBold,
                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                        )
                    }
                }
                    Text(text = ride.pickup, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurface)
                    Spacer(Modifier.height(10.dp))
                    Text("DROP-OFF", style = MaterialTheme.typography.labelSmall, color = readableBrand())
                    Text(text = ride.destination, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurface)
                }
            }

            Spacer(Modifier.height(16.dp))
            Row(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Button(
                    onClick = {
                        val dest = if (status == "accepted") ride.pickup else ride.destination
                        onNavigate(dest)
                    },
                    shape = RoundedCornerShape(14.dp),
                    colors = ButtonDefaults.buttonColors(
                        containerColor = DriverAccent,
                        contentColor = Color.White,
                    ),
                    modifier = Modifier.weight(1.1f).height(50.dp),
                ) {
                    Icon(Icons.Filled.PlayArrow, contentDescription = null, tint = Color.White, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(3.dp))
                    Text("Maps", fontSize = 13.sp, color = Color.White)
                }
                Button(
                    onClick = onOpenCallOptions,
                    shape = RoundedCornerShape(14.dp),
                    colors = ButtonDefaults.buttonColors(
                        containerColor = Success,
                        contentColor = Color.White,
                    ),
                    modifier = Modifier.weight(1f).height(50.dp),
                ) {
                    Icon(Icons.Filled.Call, contentDescription = null, tint = Color.White, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(4.dp))
                    Text("Call", fontSize = 13.sp, fontWeight = FontWeight.Bold, color = Color.White)
                }
                OutlinedButton(
                    onClick = onOpenChat,
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier.weight(1f).height(50.dp),
                ) {
                    Text("Chat", fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurface)
                }
            }

            Spacer(Modifier.height(14.dp))
            if (status == "accepted") {
                if (!arrivedAtPickup) {
                    Button(
                        onClick = onMarkArrived,
                        enabled = !loading,
                        colors = ButtonDefaults.buttonColors(
                            containerColor = BrandMaroon,
                            contentColor = Color.White,
                        ),
                        shape = RoundedCornerShape(14.dp),
                        modifier = Modifier.fillMaxWidth().height(50.dp),
                    ) {
                        Text("I Have Arrived at Pickup", fontWeight = FontWeight.Bold, color = Color.White)
                    }
                    Spacer(Modifier.height(12.dp))
                }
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
                        colors = tagRideTextFieldColors(),
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                        modifier = Modifier.weight(1f),
                    )
                    Spacer(Modifier.width(10.dp))
                    Button(
                        onClick = onStartTrip,
                        enabled = otp.length == 6 && !loading,
                        colors = ButtonDefaults.buttonColors(
                            containerColor = Success,
                            contentColor = Color.White,
                        ),
                        shape = RoundedCornerShape(14.dp),
                        modifier = Modifier.height(52.dp),
                    ) {
                        if (loading) {
                            CircularProgressIndicator(color = Color.White, modifier = Modifier.size(18.dp))
                        } else {
                            Text("Start trip", color = Color.White)
                        }
                    }
                }
                Spacer(Modifier.height(10.dp))
                OutlinedButton(
                    onClick = onCancelRide,
                    enabled = !loading,
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier.fillMaxWidth().height(46.dp),
                ) {
                    Text("Cancel trip", color = readableDanger(), fontWeight = FontWeight.SemiBold)
                }
            } else if (status == "ongoing") {
                Button(
                    onClick = onEndTrip,
                    enabled = !loading,
                    colors = ButtonDefaults.buttonColors(
                        containerColor = Success,
                        contentColor = Color.White,
                    ),
                    shape = RoundedCornerShape(16.dp),
                    modifier = Modifier.fillMaxWidth().height(54.dp),
                ) {
                    if (loading) {
                        CircularProgressIndicator(color = Color.White, modifier = Modifier.size(18.dp))
                    } else {
                        Text("Complete trip · Keep ${formatCurrency(ride.fare)}", color = Color.White)
                    }
                }
            }

            if (status == "accepted" || status == "ongoing") {
                Spacer(Modifier.height(10.dp))
                Button(
                    onClick = onTriggerSos,
                    colors = ButtonDefaults.buttonColors(
                        containerColor = Danger,
                        contentColor = Color.White,
                    ),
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

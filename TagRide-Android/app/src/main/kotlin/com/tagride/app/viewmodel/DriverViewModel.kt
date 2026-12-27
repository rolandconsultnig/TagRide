package com.tagride.app.viewmodel

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.tagride.app.data.realtime.RideSocket
import com.tagride.app.data.realtime.RideSocketEvent
import com.tagride.app.data.remote.DailyPassOverviewDto
import com.tagride.app.data.remote.DriverDto
import com.tagride.app.data.remote.DriverPreferencesRequest
import com.tagride.app.data.remote.ChatMessageDto
import com.tagride.app.data.remote.DemandCellDto
import com.tagride.app.data.remote.DriverStatsDto
import com.tagride.app.data.remote.DriverWelfareOverviewDto
import com.tagride.app.data.remote.GhixGuarantorCheckDto
import com.tagride.app.data.remote.GhixOverviewDto
import com.tagride.app.data.remote.HmoEnrollRequest
import com.tagride.app.data.remote.InsuranceEnrollRequest
import com.tagride.app.data.remote.LogVehicleServiceRequest
import com.tagride.app.data.remote.RideDto
import com.tagride.app.data.remote.RouteDetailsDto
import com.tagride.app.data.remote.UpdateVehicleCareRequest
import com.tagride.app.data.remote.VehicleCareOverviewDto
import com.tagride.app.data.repository.AuthRepository
import com.tagride.app.data.repository.LocationRepository
import com.tagride.app.data.repository.RideRepository
import com.tagride.app.util.ApiException
import com.tagride.app.util.LatLng
import com.tagride.app.util.apiErrorMessage
import com.tagride.app.util.formatCurrency
import com.tagride.app.util.isUnauthorized
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

data class DriverUiState(
    val driver: DriverDto? = null,
    val isOnline: Boolean = false,
    val location: LatLng? = null,
    val locationAccuracyMeters: Float? = null,
    val incomingRide: RideDto? = null,
    val countdown: Int = 30,
    val activeRide: RideDto? = null,
    val rideStatus: String? = null,
    val otpInput: String = "",
    val loading: Boolean = false,
    val error: String? = null,
    val message: String? = null,
    val signedOut: Boolean = false,
    val chatOpen: Boolean = false,
    val chatMessages: List<ChatMessageDto> = emptyList(),
    val chatLoading: Boolean = false,
    val unreadChatCount: Int = 0,
    val lastIncomingChatAt: Long = 0L,
    val callStatus: String = "idle",
    val callPeerName: String = "",
    val callRideId: String? = null,
    val callMuted: Boolean = false,
    val callSpeakerOn: Boolean = false,
    val showRatingDialog: Boolean = false,
    val completedRideToRate: RideDto? = null,
    val showWalletDialog: Boolean = false,
    val sosLoading: Boolean = false,
    val stats: DriverStatsDto? = null,
    val demandCells: List<DemandCellDto> = emptyList(),
    val dailyPass: DailyPassOverviewDto? = null,
    val pendingRides: List<RideDto> = emptyList(),
    val routeDetails: RouteDetailsDto? = null,
    val currentStepIndex: Int = 0,
    val arrivedAtPickup: Boolean = false,
    val arrivedAtMillis: Long? = null,
    val ghix: GhixOverviewDto? = null,
    val ghixLoading: Boolean = false,
    val ghixGuarantorChecks: Map<Int, GhixGuarantorCheckDto> = emptyMap(),
    val welfare: DriverWelfareOverviewDto? = null,
    val welfareLoading: Boolean = false,
    val vehicleCare: VehicleCareOverviewDto? = null,
    val vehicleCareLoading: Boolean = false,
    val paystackLoading: Boolean = false,
    val pendingPaystackRef: String? = null,
    val paystackCheckoutUrl: String? = null,
    val serviceMode: String = "ride",
    val workingArea: String = "Abuja / Lagos",
    val destinationMode: String = "",
    val autoBuyDailyPass: Boolean = false,
    val breakUntil: String? = null,
    val preferencesSaving: Boolean = false,
)

class DriverViewModel(
    private val authRepository: AuthRepository,
    private val rideRepository: RideRepository,
    private val locationRepository: LocationRepository,
    private val socket: RideSocket,
) : ViewModel() {
    private val _state = MutableStateFlow(DriverUiState())
    val state: StateFlow<DriverUiState> = _state.asStateFlow()
    val incomingCallAudio = socket.callAudio

    private var token: String? = null
    private var locationStreamJob: Job? = null
    private var pendingRidesJob: Job? = null
    private var passExpiryJob: Job? = null
    private var countdownJob: Job? = null
    private var chatPollJob: Job? = null
    private val declinedRideIds = mutableSetOf<String>()

    init {
        viewModelScope.launch {
            val session = authRepository.session()
            token = session?.token
            _state.update { it.copy(driver = session?.driver) }
            if (session != null) {
                socket.connect(session.token)
                refreshProfile()
                loadStats()
                loadDemand()
                loadDailyPass()
                loadGhix()
                loadWelfare()
                loadVehicleCare()
                loadPendingRides(allowWhenOffline = true)
            }
        }
        viewModelScope.launch { socket.events.collect(::handleSocketEvent) }
        refreshLocation()
    }

    fun loadWelfare() {
        val currentToken = token ?: return
        viewModelScope.launch {
            _state.update { it.copy(welfareLoading = true) }
            rideRepository.getDriverWelfare(currentToken)
                .onSuccess { w -> _state.update { it.copy(welfare = w, welfareLoading = false) } }
                .onFailure { _state.update { it.copy(welfareLoading = false) } }
        }
    }

    fun loadVehicleCare() {
        val currentToken = token ?: return
        viewModelScope.launch {
            _state.update { it.copy(vehicleCareLoading = true) }
            rideRepository.getVehicleCare(currentToken)
                .onSuccess { vc -> _state.update { it.copy(vehicleCare = vc, vehicleCareLoading = false) } }
                .onFailure { _state.update { it.copy(vehicleCareLoading = false) } }
        }
    }

    fun updateVehicleCare(
        engineType: String? = null,
        currentOdometerKm: Double? = null,
        lastServiceOdometerKm: Double? = null,
        serviceIntervalKm: Int? = null,
    ) {
        val currentToken = token ?: return
        viewModelScope.launch {
            _state.update { it.copy(vehicleCareLoading = true, error = null) }
            rideRepository.updateVehicleCare(
                currentToken,
                UpdateVehicleCareRequest(
                    engineType = engineType,
                    currentOdometerKm = currentOdometerKm,
                    lastServiceOdometerKm = lastServiceOdometerKm,
                    serviceIntervalKm = serviceIntervalKm,
                ),
            )
                .onSuccess { vc ->
                    _state.update {
                        it.copy(
                            vehicleCare = vc,
                            vehicleCareLoading = false,
                            message = "Vehicle mileage & ${vc.engineLabel} settings saved!",
                        )
                    }
                }
                .onFailure { err ->
                    _state.update { it.copy(vehicleCareLoading = false, error = apiErrorMessage(err)) }
                }
        }
    }

    fun logVehicleService(
        serviceType: String? = null,
        odometerKm: Double? = null,
        costNgn: Int = 0,
        notes: String = "",
    ) {
        val currentToken = token ?: return
        viewModelScope.launch {
            _state.update { it.copy(vehicleCareLoading = true, error = null) }
            rideRepository.logVehicleService(
                currentToken,
                LogVehicleServiceRequest(
                    serviceType = serviceType,
                    odometerKm = odometerKm,
                    costNgn = costNgn,
                    notes = notes,
                ),
            )
                .onSuccess { vc ->
                    _state.update {
                        it.copy(
                            vehicleCare = vc,
                            vehicleCareLoading = false,
                            message = "Service logged! Next service countdown reset.",
                        )
                    }
                }
                .onFailure { err ->
                    _state.update { it.copy(vehicleCareLoading = false, error = apiErrorMessage(err)) }
                }
        }
    }

    fun updatePreferences(
        serviceMode: String? = null,
        workingArea: String? = null,
        destinationMode: String? = null,
        autoBuyDailyPass: Boolean? = null,
        breakMinutes: Int? = null,
        clearBreak: Boolean = false,
    ) {
        val currentToken = token ?: return
        val breakIso = when {
            clearBreak -> ""
            breakMinutes != null && breakMinutes > 0 -> {
                val fmt = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US).apply {
                    timeZone = java.util.TimeZone.getTimeZone("UTC")
                }
                fmt.format(Date(System.currentTimeMillis() + breakMinutes * 60_000L))
            }
            else -> null
        }
        viewModelScope.launch {
            _state.update { it.copy(preferencesSaving = true, error = null) }
            rideRepository.updateDriverPreferences(
                currentToken,
                DriverPreferencesRequest(
                    autoBuyDailyPass = autoBuyDailyPass,
                    workingArea = workingArea,
                    serviceMode = serviceMode,
                    destinationMode = destinationMode,
                    breakUntil = breakIso,
                ),
            )
                .onSuccess { prefs ->
                    _state.update {
                        it.copy(
                            preferencesSaving = false,
                            serviceMode = prefs.serviceMode,
                            workingArea = prefs.workingArea,
                            destinationMode = prefs.destinationMode,
                            autoBuyDailyPass = prefs.autoBuyDailyPass,
                            breakUntil = prefs.breakUntil?.takeIf { b -> b.isNotBlank() },
                            message = when {
                                breakMinutes != null && breakMinutes > 0 -> "Break mode active for $breakMinutes min."
                                clearBreak -> "Break ended. Ready to go online!"
                                else -> "Driver preferences saved."
                            },
                        )
                    }
                    if (breakMinutes != null && breakMinutes > 0 && _state.value.isOnline) {
                        toggleOnline(false)
                    }
                    loadDailyPass()
                }
                .onFailure { err ->
                    _state.update { it.copy(preferencesSaving = false, error = apiErrorMessage(err)) }
                }
        }
    }

    fun enrollHmo(tier: String, dependents: Int, names: String, hospital: String, autoDeduct: Boolean) {
        val currentToken = token ?: return
        viewModelScope.launch {
            _state.update { it.copy(welfareLoading = true, error = null) }
            rideRepository.enrollHmo(
                currentToken,
                HmoEnrollRequest(
                    planTier = tier,
                    dependentsCount = dependents,
                    dependentsNames = names,
                    preferredHospital = hospital,
                    autoDeduct = autoDeduct,
                ),
            )
                .onSuccess { w ->
                    _state.update {
                        it.copy(
                            welfareLoading = false,
                            welfare = w,
                            message = "Weekly HMO plan activated (${w.hmoEnrollment?.policyNumber ?: ""})!",
                        )
                    }
                    refreshProfile()
                }
                .onFailure { err ->
                    _state.update { it.copy(welfareLoading = false, error = apiErrorMessage(err)) }
                }
        }
    }

    fun payWeeklyHmo(weeks: Int) {
        val currentToken = token ?: return
        viewModelScope.launch {
            _state.update { it.copy(welfareLoading = true, error = null) }
            rideRepository.payWeeklyHmo(currentToken, weeks)
                .onSuccess { w ->
                    _state.update {
                        it.copy(
                            welfareLoading = false,
                            welfare = w,
                            message = "Paid $weeks week(s) HMO contribution!",
                        )
                    }
                    refreshProfile()
                }
                .onFailure { err ->
                    _state.update { it.copy(welfareLoading = false, error = apiErrorMessage(err)) }
                }
        }
    }

    fun enrollOrPayInsurance(tier: String, frequency: String, plate: String, model: String, valueNgn: Int) {
        val currentToken = token ?: return
        viewModelScope.launch {
            _state.update { it.copy(welfareLoading = true, error = null) }
            rideRepository.enrollOrPayInsurance(
                currentToken,
                InsuranceEnrollRequest(
                    planTier = tier,
                    paymentFrequency = frequency,
                    vehiclePlate = plate,
                    vehicleModel = model,
                    vehicleValueNgn = valueNgn,
                ),
            )
                .onSuccess { w ->
                    _state.update {
                        it.copy(
                            welfareLoading = false,
                            welfare = w,
                            message = "Car Insurance active (${w.insurancePolicy?.policyNumber ?: ""})!",
                        )
                    }
                    refreshProfile()
                }
                .onFailure { err ->
                    _state.update { it.copy(welfareLoading = false, error = apiErrorMessage(err)) }
                }
        }
    }

    fun loadGhix() {
        val currentToken = token ?: return
        viewModelScope.launch {
            _state.update { it.copy(ghixLoading = true) }
            rideRepository.getGhixOverview(currentToken)
                .onSuccess { overview ->
                    _state.update { it.copy(ghix = overview, ghixLoading = false) }
                }
                .onFailure {
                    _state.update { it.copy(ghixLoading = false) }
                }
        }
    }

    fun checkGhixGuarantor(slotIndex: Int, identifier: String) {
        val currentToken = token ?: return
        val clean = identifier.trim()
        if (clean.length < 3) {
            _state.update { it.copy(error = "Enter a valid driver email or phone number for Guarantor #${slotIndex + 1}.") }
            return
        }
        viewModelScope.launch {
            _state.update { it.copy(ghixLoading = true, error = null) }
            rideRepository.checkGhixGuarantor(currentToken, clean)
                .onSuccess { res ->
                    _state.update {
                        it.copy(
                            ghixLoading = false,
                            ghixGuarantorChecks = it.ghixGuarantorChecks + (slotIndex to res),
                        )
                    }
                }
                .onFailure { err ->
                    _state.update { it.copy(ghixLoading = false, error = apiErrorMessage(err)) }
                }
        }
    }

    fun clearGhixGuarantorCheck(slotIndex: Int) {
        _state.update { it.copy(ghixGuarantorChecks = it.ghixGuarantorChecks - slotIndex) }
    }

    fun requestGhixLoan(
        partName: String,
        partCategory: String,
        partDetails: String,
        principalNgn: Int,
        tenorMonths: Int,
        guarantorIdentifiers: List<String>,
        onSuccess: () -> Unit = {},
    ) {
        val currentToken = token ?: return
        viewModelScope.launch {
            _state.update { it.copy(ghixLoading = true, error = null) }
            rideRepository.requestGhixLoan(
                token = currentToken,
                partName = partName,
                partCategory = partCategory,
                partDetails = partDetails,
                principalNgn = principalNgn,
                tenorMonths = tenorMonths,
                guarantorIdentifiers = guarantorIdentifiers,
            )
                .onSuccess { overview ->
                    _state.update {
                        it.copy(
                            ghixLoading = false,
                            ghix = overview,
                            ghixGuarantorChecks = emptyMap(),
                            message = "GHIX parts request submitted! Waiting for your 5 guarantors to accept.",
                        )
                    }
                    onSuccess()
                }
                .onFailure { err ->
                    _state.update { it.copy(ghixLoading = false, error = apiErrorMessage(err)) }
                }
        }
    }

    fun respondGhixGuarantee(guaranteeId: String, action: String) {
        val currentToken = token ?: return
        viewModelScope.launch {
            _state.update { it.copy(ghixLoading = true, error = null) }
            rideRepository.respondGhixGuarantee(currentToken, guaranteeId, action)
                .onSuccess { overview ->
                    _state.update {
                        it.copy(
                            ghixLoading = false,
                            ghix = overview,
                            message = if (action == "accept") {
                                "Guarantee accepted! Thank you for backing your fellow driver."
                            } else {
                                "Guarantee request declined."
                            },
                        )
                    }
                }
                .onFailure { err ->
                    _state.update { it.copy(ghixLoading = false, error = apiErrorMessage(err)) }
                }
        }
    }

    fun repayGhixLoan(loanId: String, amountNgn: Int, paymentMethod: String = "wallet") {
        val currentToken = token ?: return
        viewModelScope.launch {
            _state.update { it.copy(ghixLoading = true, error = null) }
            rideRepository.repayGhixLoan(currentToken, loanId, amountNgn, paymentMethod)
                .onSuccess { overview ->
                    _state.update {
                        it.copy(
                            ghixLoading = false,
                            ghix = overview,
                            message = "Paid ${formatCurrency(amountNgn)} toward your GHIX car parts balance.",
                        )
                    }
                    refreshProfile()
                }
                .onFailure { err ->
                    _state.update { it.copy(ghixLoading = false, error = apiErrorMessage(err)) }
                }
        }
    }

    fun payGhixGuaranteeShare(guaranteeId: String, amountNgn: Int, paymentMethod: String = "wallet") {
        val currentToken = token ?: return
        viewModelScope.launch {
            _state.update { it.copy(ghixLoading = true, error = null) }
            rideRepository.payGhixGuaranteeShare(currentToken, guaranteeId, amountNgn, paymentMethod)
                .onSuccess { overview ->
                    _state.update {
                        it.copy(
                            ghixLoading = false,
                            ghix = overview,
                            message = "Paid ${formatCurrency(amountNgn)} toward guarantor liability.",
                        )
                    }
                    refreshProfile()
                }
                .onFailure { err ->
                    _state.update { it.copy(ghixLoading = false, error = apiErrorMessage(err)) }
                }
        }
    }

    fun startPaystackCheckout(purpose: String, amountNgn: Int) {
        val currentToken = token ?: return
        viewModelScope.launch {
            _state.update { it.copy(paystackLoading = true, error = null) }
            rideRepository.initializePaystack(
                token = currentToken,
                amountNgn = amountNgn,
                purpose = purpose,
                serviceType = _state.value.serviceMode.ifBlank { "ride" },
            )
                .onSuccess { res ->
                    val url = res.payment.authorizationUrl
                    val ref = res.payment.reference
                    if (url.isNotBlank()) {
                        _state.update {
                            it.copy(
                                paystackLoading = false,
                                pendingPaystackRef = ref.ifBlank { null },
                                paystackCheckoutUrl = url,
                            )
                        }
                    } else {
                        _state.update {
                            it.copy(
                                paystackLoading = false,
                                error = "Paystack did not return a checkout link. Please try again.",
                            )
                        }
                    }
                }
                .onFailure { err ->
                    _state.update { it.copy(paystackLoading = false, error = apiErrorMessage(err)) }
                }
        }
    }

    fun consumePaystackCheckoutUrl() {
        _state.update { it.copy(paystackCheckoutUrl = null) }
    }

    fun verifyPendingPaystackPayment() {
        val ref = _state.value.pendingPaystackRef ?: return
        val currentToken = token ?: return
        viewModelScope.launch {
            _state.update { it.copy(paystackLoading = true, error = null) }
            rideRepository.verifyPaystack(currentToken, ref)
                .onSuccess { res ->
                    if (res.fulfilled) {
                        _state.update {
                            it.copy(
                                paystackLoading = false,
                                pendingPaystackRef = null,
                                message = res.message ?: "Paystack payment confirmed!",
                            )
                        }
                        loadDailyPass()
                        refreshProfile()
                    } else {
                        _state.update {
                            it.copy(
                                paystackLoading = false,
                                error = res.message ?: "Payment is not completed yet. Complete checkout in your browser, then tap Verify.",
                            )
                        }
                    }
                }
                .onFailure { err ->
                    _state.update { it.copy(paystackLoading = false, error = apiErrorMessage(err)) }
                }
        }
    }

    fun loadDailyPass() {
        val currentToken = token ?: return
        viewModelScope.launch {
            rideRepository.getDailyPass(currentToken)
                .onSuccess { dp ->
                    _state.update { it.copy(dailyPass = dp) }
                    schedulePassExpiryCheck(dp)
                }
                .onFailure { /* best effort */ }
        }
    }

    private fun schedulePassExpiryCheck(dp: DailyPassOverviewDto) {
        passExpiryJob?.cancel()
        val active = dp.activePass
        if (dp.status != "active" || active == null) return
        val remainingMs = when {
            active.remainingSeconds > 0 -> active.remainingSeconds * 1000L
            active.remainingMinutes > 0 -> active.remainingMinutes * 60_000L
            else -> 0L
        }
        if (remainingMs <= 0L) return
        passExpiryJob = viewModelScope.launch {
            delay(remainingMs + 2_000L)
            stopPendingRidesPolling()
            countdownJob?.cancel()
            _state.update {
                it.copy(
                    isOnline = false,
                    incomingRide = null,
                    pendingRides = emptyList(),
                    error = "Your 24-hour Daily Pass has expired and stopped automatically. Activate a new 24-hour pass to continue driving.",
                )
            }
            loadDailyPass()
            refreshProfile()
        }
    }

    fun activateDailyPass(useFreeTrial: Boolean = false) {
        val currentToken = token ?: return
        viewModelScope.launch {
            _state.update { it.copy(loading = true, error = null) }
            rideRepository.activateDailyPass(currentToken, useFreeTrial = useFreeTrial)
                .onSuccess { dp ->
                    _state.update {
                        it.copy(
                            loading = false,
                            dailyPass = dp,
                            message = if (useFreeTrial) {
                                "First Day Free Trial active for 24 hours! Keep 100% of your fares."
                            } else {
                                "24-Hour Daily Pass active! Stops automatically after 24 hours."
                            },
                        )
                    }
                    schedulePassExpiryCheck(dp)
                }
                .onFailure { err ->
                    if (isUnauthorized(err)) {
                        signOut()
                        return@onFailure
                    }
                    _state.update { it.copy(loading = false, error = apiErrorMessage(err)) }
                }
        }
    }

    fun loadPendingRides(allowWhenOffline: Boolean = true) {
        val currentToken = token ?: return
        if (_state.value.activeRide != null) {
            _state.update { it.copy(pendingRides = emptyList()) }
            return
        }
        if (!allowWhenOffline && !_state.value.isOnline) {
            return
        }
        viewModelScope.launch {
            rideRepository.getPendingRides(currentToken)
                .onSuccess { rides ->
                    val visible = rides.filter { it.id !in declinedRideIds }
                    _state.update { it.copy(pendingRides = visible) }
                    // Uber/Bolt instant engagement when driver is Online:
                    // auto-pop the newest unseen waiting request with countdown & audio/vibration cue.
                    if (_state.value.isOnline && _state.value.incomingRide == null && _state.value.activeRide == null) {
                        val freshOffer = visible.firstOrNull()
                        if (freshOffer != null) {
                            startCountdown(freshOffer)
                        }
                    }
                }
                .onFailure { /* silent poll */ }
        }
    }

    fun dismissPendingRide(rideId: String) {
        declinedRideIds.add(rideId)
        if (_state.value.incomingRide?.id == rideId) {
            countdownJob?.cancel()
        }
        _state.update { current ->
            current.copy(
                pendingRides = current.pendingRides.filterNot { it.id == rideId },
                incomingRide = if (current.incomingRide?.id == rideId) null else current.incomingRide,
            )
        }
        val currentToken = token
        if (currentToken != null) {
            viewModelScope.launch {
                rideRepository.declineRide(currentToken, rideId)
                    .onSuccess { res ->
                        if (res.reassigned) {
                            _state.update { it.copy(message = "Trip rejected and reassigned to the next closest driver.") }
                        }
                    }
                    .onFailure {
                        socket.declineRide(rideId)
                    }
            }
        } else {
            socket.declineRide(rideId)
        }
    }

    fun loadRouteDirections(origin: String, destination: String) {
        val currentToken = token ?: return
        if (origin.trim().length < 2 || destination.trim().length < 2) return
        viewModelScope.launch {
            rideRepository.getRouteSteps(currentToken, origin, destination)
                .onSuccess { route ->
                    _state.update { it.copy(routeDetails = route, currentStepIndex = 0) }
                }
                .onFailure { /* keep polyline fallback */ }
        }
    }

    fun selectRouteStep(index: Int) {
        _state.update { it.copy(currentStepIndex = index.coerceAtLeast(0)) }
    }

    fun loadStats() {
        val currentToken = token ?: return
        viewModelScope.launch {
            rideRepository.getDriverStats(currentToken)
                .onSuccess { stats -> _state.update { it.copy(stats = stats) } }
                .onFailure { /* stats are best-effort; the trips tab still works */ }
        }
    }

    fun loadDemand() {
        val currentToken = token ?: return
        viewModelScope.launch {
            rideRepository.getDemand(currentToken)
                .onSuccess { cells -> _state.update { it.copy(demandCells = cells) } }
                .onFailure { /* demand overlay is best-effort */ }
        }
    }

    fun toggleOnline(online: Boolean) {
        val currentToken = token
        if (currentToken != null) {
            viewModelScope.launch {
                _state.update { it.copy(loading = true, error = null) }
                var loc = _state.value.location
                if (online && loc == null) {
                    val fresh = locationRepository.lastLocation()
                    if (fresh != null) {
                        loc = LatLng(fresh.latitude, fresh.longitude)
                        _state.update {
                            it.copy(
                                location = loc,
                                locationAccuracyMeters = if (fresh.hasAccuracy()) fresh.accuracy else null,
                            )
                        }
                    }
                }
                if (online && loc == null) {
                    _state.update {
                        it.copy(
                            loading = false,
                            isOnline = false,
                            error = "Waiting for accurate GPS lock — ensure Location/GPS is enabled on this device and try again.",
                        )
                    }
                    refreshLocation()
                    return@launch
                }
                rideRepository.updateDriverStatus(
                    currentToken,
                    status = if (online) "active" else "inactive",
                    lat = loc?.latitude,
                    lng = loc?.longitude,
                )
                    .onSuccess { msg ->
                        _state.update { it.copy(loading = false, isOnline = online, message = msg) }
                        if (online) {
                            refreshLocation()
                            startPendingRidesPolling()
                            loc?.let { socket.updateDriverLocation(it.latitude, it.longitude) }
                        } else {
                            stopPendingRidesPolling()
                        }
                        loadDailyPass()
                    }
                    .onFailure { err ->
                        if (isUnauthorized(err)) {
                            signOut()
                            return@onFailure
                        }
                        _state.update {
                            it.copy(
                                loading = false,
                                isOnline = false,
                                error = apiErrorMessage(err),
                            )
                        }
                    }
            }
            return
        }
        _state.update { it.copy(isOnline = online) }
        if (online) {
            refreshLocation()
            startPendingRidesPolling()
        } else {
            stopPendingRidesPolling()
        }
    }

    private fun startPendingRidesPolling() {
        pendingRidesJob?.cancel()
        pendingRidesJob = viewModelScope.launch {
            while (isActive) {
                loadPendingRides()
                delay(4000)
            }
        }
    }

    private fun stopPendingRidesPolling() {
        pendingRidesJob?.cancel()
        pendingRidesJob = null
        // Keep loading open requests on demand so drivers can still preview the Requests board
        loadPendingRides(allowWhenOffline = true)
    }

    fun refreshLocation() {
        // Continuous dual-source GPS stream keeps the driver pin locked at satellite precision (~5–15m)
        // and streams live accurate coordinates to the backend & assigned rider when online.
        locationStreamJob?.cancel()
        locationStreamJob = viewModelScope.launch {
            locationRepository.observeLocations(intervalMs = 1_500L).collect { loc ->
                val accuracy = if (loc.hasAccuracy()) loc.accuracy else null
                _state.update {
                    it.copy(
                        location = LatLng(loc.latitude, loc.longitude),
                        locationAccuracyMeters = accuracy,
                    )
                }
                if (_state.value.isOnline) {
                    socket.updateDriverLocation(loc.latitude, loc.longitude)
                }
            }
        }
    }

    private fun stopLocationBroadcasting() {
        locationStreamJob?.cancel()
        locationStreamJob = null
    }

    fun acceptIncomingRide() {
        val ride = _state.value.incomingRide ?: return
        acceptRide(ride)
    }

    fun acceptRide(ride: RideDto) {
        val currentToken = token ?: return
        countdownJob?.cancel()
        viewModelScope.launch {
            _state.update { it.copy(loading = true, error = null) }
            rideRepository.confirmRide(currentToken, ride.id)
                .onSuccess { confirmed ->
                    socket.joinRoom(confirmed.id)
                    _state.update {
                        it.copy(
                            loading = false,
                            incomingRide = null,
                            pendingRides = emptyList(),
                            activeRide = confirmed,
                            rideStatus = "accepted",
                            arrivedAtPickup = false,
                            message = "Ride accepted! Head to pickup — you keep 100% of this fare.",
                        )
                    }
                    val originStr = _state.value.location?.let { "${it.latitude},${it.longitude}" }
                        ?: confirmed.pickup
                    val pickupTarget = confirmed.pickupCoords
                        ?.takeIf { it.lat != 0.0 || it.lng != 0.0 }
                        ?.let { "${it.lat},${it.lng}" }
                        ?: confirmed.pickup
                    loadRouteDirections(originStr, pickupTarget)
                }
                .onFailure { error ->
                    _state.update {
                        it.copy(
                            loading = false,
                            incomingRide = null,
                            error = apiErrorMessage(error),
                        )
                    }
                    loadPendingRides()
                }
        }
    }

    fun markArrivedAtPickup() {
        val ride = _state.value.activeRide ?: return
        val currentToken = token ?: return
        viewModelScope.launch {
            _state.update { it.copy(loading = true, error = null) }
            rideRepository.markArrived(currentToken, ride.id)
                .onSuccess { msg ->
                    _state.update {
                        it.copy(
                            loading = false,
                            arrivedAtPickup = true,
                            arrivedAtMillis = System.currentTimeMillis(),
                            message = msg,
                        )
                    }
                }
                .onFailure { err ->
                    if (isUnauthorized(err)) {
                        signOut()
                        return@onFailure
                    }
                    val statusCode = (err as? ApiException)?.statusCode
                    if (statusCode == 404 || statusCode == 409) {
                        _state.update {
                            it.copy(
                                loading = false,
                                activeRide = null,
                                rideStatus = null,
                                routeDetails = null,
                                arrivedAtPickup = false,
                                arrivedAtMillis = null,
                                message = "Trip is no longer active.",
                            )
                        }
                        loadPendingRides()
                    } else {
                        _state.update { it.copy(loading = false, error = apiErrorMessage(err)) }
                    }
                }
        }
    }

    fun cancelActiveRide(reason: String = "other") {
        val ride = _state.value.activeRide ?: return
        val currentToken = token ?: return
        viewModelScope.launch {
            _state.update { it.copy(loading = true, error = null) }
            rideRepository.driverCancelRide(currentToken, ride.id, reason)
                .onSuccess { msg ->
                    _state.update {
                        it.copy(
                            loading = false,
                            activeRide = null,
                            rideStatus = null,
                            routeDetails = null,
                            arrivedAtPickup = false,
                            message = msg,
                        )
                    }
                    loadPendingRides()
                }
                .onFailure { err ->
                    if (isUnauthorized(err)) {
                        signOut()
                        return@onFailure
                    }
                    val statusCode = (err as? ApiException)?.statusCode
                    if (statusCode == 404 || statusCode == 409) {
                        _state.update {
                            it.copy(
                                loading = false,
                                activeRide = null,
                                rideStatus = null,
                                routeDetails = null,
                                arrivedAtPickup = false,
                                arrivedAtMillis = null,
                                message = "Trip is no longer active.",
                            )
                        }
                        loadPendingRides()
                    } else {
                        _state.update { it.copy(loading = false, error = apiErrorMessage(err)) }
                    }
                }
        }
    }

    fun declineIncomingRide() {
        val rideId = _state.value.incomingRide?.id
        countdownJob?.cancel()
        if (rideId != null) {
            dismissPendingRide(rideId)
        } else {
            _state.update { it.copy(incomingRide = null) }
        }
    }

    fun onOtpChange(value: String) {
        if (value.length <= 6 && value.all { it.isDigit() }) {
            _state.update { it.copy(otpInput = value) }
        }
    }

    fun startTrip() {
        val ride = _state.value.activeRide ?: return
        val currentToken = token ?: return
        val otp = _state.value.otpInput.trim()
        if (otp.length != 6) {
            _state.update { it.copy(error = "Enter the 6-digit OTP from rider.") }
            return
        }

        viewModelScope.launch {
            _state.update { it.copy(loading = true, error = null) }
            rideRepository.startRide(currentToken, ride.id, otp)
                .onSuccess { started ->
                    _state.update {
                        it.copy(
                            loading = false,
                            activeRide = started,
                            rideStatus = "ongoing",
                            arrivedAtMillis = null,
                            otpInput = "",
                            message = "Trip started! Follow voice directions to drop-off.",
                        )
                    }
                    val tripOrigin = started.pickupCoords
                        ?.takeIf { it.lat != 0.0 || it.lng != 0.0 }
                        ?.let { "${it.lat},${it.lng}" }
                        ?: _state.value.location?.let { "${it.latitude},${it.longitude}" }
                        ?: started.pickup
                    loadRouteDirections(tripOrigin, started.destination)
                }
                .onFailure { error ->
                    _state.update {
                        it.copy(loading = false, error = apiErrorMessage(error))
                    }
                }
        }
    }

    fun endTrip() {
        val ride = _state.value.activeRide ?: return
        val currentToken = token ?: return
        viewModelScope.launch {
            _state.update { it.copy(loading = true, error = null) }
            rideRepository.endRide(currentToken, ride.id)
                .onSuccess { completed ->
                    _state.update {
                        it.copy(
                            loading = false,
                            activeRide = null,
                            rideStatus = null,
                            routeDetails = null,
                            arrivedAtPickup = false,
                            chatOpen = false,
                            showRatingDialog = completed.driverRating == null,
                            completedRideToRate = completed,
                            message = if (completed.paymentMethod == "pay_later") {
                                "Trip completed! ${formatCurrency(completed.fare)} credited IMMEDIATELY to your wallet by TagRide Platform (Rider Pay-Later)."
                            } else {
                                "Trip completed! Collect ${formatCurrency(completed.fare)} — You keep 100% (₦0 commission)."
                            },
                        )
                    }
                    refreshProfile()
                    loadStats()
                    loadDailyPass()
                    loadVehicleCare()
                }
                .onFailure { error ->
                    _state.update {
                        it.copy(loading = false, error = apiErrorMessage(error))
                    }
                }
        }
    }

    fun openChat() {
        val rideId = _state.value.activeRide?.id ?: return
        val currentToken = token ?: return
        _state.update { it.copy(chatOpen = true, chatLoading = true, unreadChatCount = 0) }
        socket.joinRoom(rideId)
        startChatSyncLoop(currentToken, rideId)
    }

    private fun startChatSyncLoop(currentToken: String, rideId: String) {
        chatPollJob?.cancel()
        chatPollJob = viewModelScope.launch {
            var firstLoad = true
            while (true) {
                rideRepository.getChatDetails(currentToken, rideId)
                    .onSuccess { response ->
                        _state.update {
                            it.copy(
                                chatMessages = response.messages,
                                chatLoading = false,
                                unreadChatCount = 0,
                            )
                        }
                    }
                    .onFailure { error ->
                        if (firstLoad) {
                            _state.update { it.copy(chatLoading = false, error = apiErrorMessage(error)) }
                        }
                    }
                firstLoad = false
                if (!_state.value.chatOpen || _state.value.activeRide?.id != rideId) break
                delay(3_500L)
            }
        }
    }

    fun closeChat() {
        chatPollJob?.cancel()
        _state.update { it.copy(chatOpen = false, unreadChatCount = 0) }
    }

    // In-App Voice Call controls
    fun startInAppCall() {
        val ride = _state.value.activeRide ?: return
        val myName = _state.value.driver?.fullname?.displayName?.ifBlank { "Your Driver" } ?: "Your Driver"
        val riderName = ride.user?.fullname?.displayName?.ifBlank { "Your Rider" } ?: "Your Rider"
        socket.sendCallOffer(ride.id, myName)
        _state.update {
            it.copy(
                callStatus = "outgoing",
                callPeerName = riderName,
                callRideId = ride.id,
                callMuted = false,
                callSpeakerOn = true,
            )
        }
    }

    fun answerInAppCall() {
        val rideId = _state.value.callRideId ?: _state.value.activeRide?.id ?: return
        socket.sendCallAnswer(rideId)
        _state.update { it.copy(callStatus = "connected") }
    }

    fun endInAppCall(reason: String = "ended") {
        val rideId = _state.value.callRideId ?: _state.value.activeRide?.id
        if (rideId != null) {
            socket.sendCallEnd(rideId, reason)
        }
        _state.update {
            it.copy(
                callStatus = "idle",
                callPeerName = "",
                callRideId = null,
                callMuted = false,
                callSpeakerOn = false,
            )
        }
    }

    fun sendInAppCallAudio(audioBase64: String) {
        val rideId = _state.value.callRideId ?: _state.value.activeRide?.id ?: return
        if (_state.value.callStatus == "connected" && !_state.value.callMuted) {
            socket.sendCallAudio(rideId, audioBase64)
        }
    }

    fun toggleCallMute() {
        _state.update { it.copy(callMuted = !it.callMuted) }
    }

    fun toggleCallSpeaker() {
        _state.update { it.copy(callSpeakerOn = !it.callSpeakerOn) }
    }

    fun sendChatMessage(text: String) {
        val rideId = _state.value.activeRide?.id ?: return
        val clean = text.trim()
        if (clean.isBlank()) return
        val time = SimpleDateFormat("hh:mm a", Locale.getDefault()).format(Date())
        val outgoing = ChatMessageDto(msg = clean, by = "driver", time = time, rideId = rideId)
        _state.update { it.copy(chatMessages = it.chatMessages + outgoing) }
        val currentToken = token
        if (currentToken != null) {
            viewModelScope.launch {
                rideRepository.sendChatMessage(currentToken, rideId, clean, time)
                    .onFailure {
                        socket.sendChatMessage(rideId, clean, time)
                    }
            }
        } else {
            socket.sendChatMessage(rideId, clean, time)
        }
    }

    fun signOut() {
        viewModelScope.launch {
            stopLocationBroadcasting()
            socket.disconnect()
            authRepository.logout()
            _state.update { it.copy(signedOut = true) }
        }
    }

    fun clearError() {
        _state.update { it.copy(error = null) }
    }

    fun clearMessage() {
        _state.update { it.copy(message = null) }
    }

    fun triggerSos() {
        val rideId = _state.value.activeRide?.id ?: return
        val currentToken = token ?: return
        val loc = _state.value.location
        viewModelScope.launch {
            _state.update { it.copy(sosLoading = true) }
            rideRepository.triggerSos(currentToken, rideId, loc?.latitude, loc?.longitude)
                .onSuccess {
                    _state.update {
                        it.copy(
                            sosLoading = false,
                            message = "SOS event submitted; delivery to participants is not confirmed. Emergency services were not contacted.",
                        )
                    }
                }
                .onFailure { error ->
                    _state.update {
                        it.copy(sosLoading = false, error = apiErrorMessage(error))
                    }
                }
        }
    }

    fun rateRide(rating: Int, review: String) {
        val rideId = _state.value.completedRideToRate?.id ?: return
        val currentToken = token ?: return
        viewModelScope.launch {
            _state.update { it.copy(loading = true) }
            rideRepository.rateRide(currentToken, rideId, rating, review)
                .onSuccess {
                    _state.update {
                        it.copy(
                            loading = false,
                            showRatingDialog = false,
                            completedRideToRate = null,
                            message = "Passenger rated successfully!",
                        )
                    }
                }
                .onFailure { error ->
                    _state.update {
                        it.copy(
                            loading = false,
                            showRatingDialog = false,
                            completedRideToRate = null,
                            error = apiErrorMessage(error),
                        )
                    }
                }
        }
    }

    fun dismissRatingDialog() {
        _state.update { it.copy(showRatingDialog = false, completedRideToRate = null) }
    }

    fun openWalletDialog() {
        _state.update { it.copy(showWalletDialog = true) }
    }

    fun closeWalletDialog() {
        _state.update { it.copy(showWalletDialog = false) }
    }

    private suspend fun refreshProfile() {
        authRepository.refreshDriverProfile()
            .onSuccess { driver ->
                val hadActiveRide = _state.value.activeRide != null
                _state.update { current ->
                    // Trust server truth for active rides so cancelled/reset rides clear cleanly
                    val active = driver.rides.firstOrNull { it.status in listOf("accepted", "ongoing") }
                    current.copy(
                        driver = driver,
                        isOnline = driver.status == "active",
                        activeRide = active,
                        rideStatus = active?.status,
                        arrivedAtPickup = if (active == null) false else current.arrivedAtPickup,
                        arrivedAtMillis = if (active == null) null else current.arrivedAtMillis,
                        routeDetails = if (active == null) null else current.routeDetails,
                        serviceMode = driver.serviceMode.ifBlank { current.serviceMode },
                        workingArea = driver.workingArea.ifBlank { current.workingArea },
                        destinationMode = driver.destinationMode,
                        autoBuyDailyPass = driver.autoBuyDailyPass,
                        breakUntil = driver.breakUntil?.takeIf { it.isNotBlank() },
                    )
                }
                // Always rejoin the trip room after process death or a socket reconnect
                // so chat and trip events keep flowing for the active job.
                val restored = _state.value.activeRide
                if (restored != null) {
                    socket.joinRoom(restored.id)
                }
            }
            .onFailure { error ->
                if (isUnauthorized(error)) {
                    socket.disconnect()
                    authRepository.logout()
                    _state.update { it.copy(signedOut = true) }
                }
            }
    }

    private fun handleSocketEvent(event: RideSocketEvent) {
        when (event) {
            is RideSocketEvent.NewRide -> {
                if (_state.value.isOnline && _state.value.activeRide == null) {
                    startCountdown(event.ride)
                }
            }
            is RideSocketEvent.RideTaken -> {
                if (_state.value.incomingRide?.id == event.rideId) {
                    countdownJob?.cancel()
                }
                _state.update { current ->
                    current.copy(
                        incomingRide = if (current.incomingRide?.id == event.rideId) null else current.incomingRide,
                        pendingRides = current.pendingRides.filterNot { it.id == event.rideId },
                    )
                }
            }
            is RideSocketEvent.RideCancelled -> {
                if (_state.value.activeRide?.id == event.ride.id) {
                    _state.update {
                        it.copy(
                            activeRide = null,
                            rideStatus = null,
                            chatOpen = false,
                            error = "Rider cancelled the ride.",
                        )
                    }
                } else if (_state.value.incomingRide?.id == event.ride.id) {
                    countdownJob?.cancel()
                    _state.update { it.copy(incomingRide = null) }
                }
            }
            is RideSocketEvent.ChatMessageReceived -> {
                val activeId = _state.value.activeRide?.id
                val incomingRideId = event.message.rideId
                if (incomingRideId != null && activeId != null && incomingRideId != activeId) return
                _state.update { current ->
                    val last = current.chatMessages.lastOrNull()
                    val isDup = last != null &&
                        last.msg == event.message.msg &&
                        last.by == event.message.by &&
                        last.time == event.message.time
                    val nextList = if (isDup) current.chatMessages else current.chatMessages + event.message
                    val fromOther = event.message.by != "driver"
                    current.copy(
                        chatMessages = nextList,
                        unreadChatCount = if (!current.chatOpen && fromOther && !isDup) {
                            current.unreadChatCount + 1
                        } else {
                            current.unreadChatCount
                        },
                        lastIncomingChatAt = if (fromOther && !isDup) System.currentTimeMillis() else current.lastIncomingChatAt,
                        message = if (!current.chatOpen && fromOther && !isDup) {
                            "Rider message: ${event.message.msg}"
                        } else {
                            current.message
                        },
                    )
                }
            }
            is RideSocketEvent.CallIncoming -> {
                _state.update {
                    it.copy(
                        callStatus = "incoming",
                        callPeerName = event.callerName,
                        callRideId = event.rideId,
                        callMuted = false,
                        callSpeakerOn = true,
                    )
                }
            }
            is RideSocketEvent.CallAnswered -> {
                if (_state.value.callStatus == "outgoing") {
                    _state.update { it.copy(callStatus = "connected") }
                }
            }
            is RideSocketEvent.CallEnded -> {
                if (_state.value.callStatus != "idle") {
                    _state.update {
                        it.copy(
                            callStatus = "idle",
                            callPeerName = "",
                            callRideId = null,
                            callMuted = false,
                            callSpeakerOn = false,
                            message = if (event.reason == "declined") "Call declined." else "In-app call ended.",
                        )
                    }
                }
            }
            is RideSocketEvent.DailyPassExpired -> {
                passExpiryJob?.cancel()
                stopPendingRidesPolling()
                countdownJob?.cancel()
                _state.update {
                    it.copy(
                        isOnline = false,
                        incomingRide = null,
                        pendingRides = emptyList(),
                        error = event.message,
                    )
                }
                loadDailyPass()
            }
            is RideSocketEvent.PaymentConfirmed -> {
                _state.update {
                    it.copy(
                        paystackLoading = false,
                        pendingPaystackRef = null,
                        message = event.message,
                    )
                }
                loadDailyPass()
                viewModelScope.launch { refreshProfile() }
            }
            is RideSocketEvent.SosAlert -> {
                _state.update { it.copy(message = event.message) }
            }
            // After a reconnect, reconcile the active job with the server.
            is RideSocketEvent.Connected -> viewModelScope.launch { refreshProfile() }
            else -> Unit
        }
    }

    private fun startCountdown(ride: RideDto) {
        countdownJob?.cancel()
        _state.update { it.copy(incomingRide = ride, countdown = 20) }
        countdownJob = viewModelScope.launch {
            for (sec in 20 downTo 1) {
                _state.update { it.copy(countdown = sec) }
                delay(1000)
            }
            if (_state.value.incomingRide?.id == ride.id) {
                dismissPendingRide(ride.id)
            }
        }
    }
}

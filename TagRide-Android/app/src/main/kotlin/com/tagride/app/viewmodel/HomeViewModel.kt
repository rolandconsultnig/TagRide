package com.tagride.app.viewmodel

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.tagride.app.data.realtime.RideSocket
import com.tagride.app.data.realtime.RideSocketEvent
import com.tagride.app.data.remote.ChatMessageDto
import com.tagride.app.data.remote.FareComponentDto
import com.tagride.app.data.remote.FareDto
import com.tagride.app.data.remote.PayLaterApplyRequest
import com.tagride.app.data.remote.PayLaterOverviewDto
import com.tagride.app.data.remote.RideDto
import com.tagride.app.data.remote.RouteDetailsDto
import com.tagride.app.data.remote.SavedPlaceDto
import com.tagride.app.data.remote.UserDto
import com.tagride.app.data.repository.AuthRepository
import com.tagride.app.data.repository.LocationRepository
import com.tagride.app.data.repository.RideRepository
import com.tagride.app.util.ApiException
import com.tagride.app.util.LatLng
import com.tagride.app.util.apiErrorMessage
import com.tagride.app.util.isUnauthorized
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

data class LongPickupPromptState(
    val rideId: String,
    val distanceKm: Double,
    val extraFeeNgn: Int = 1000,
    val currentFare: Int = 0,
    val newFare: Int = 0,
    val message: String = "",
)

data class HomeUiState(
    val user: UserDto? = null,
    val location: LatLng? = null,
    val locationAccuracyMeters: Float? = null,
    val pickup: String = "",
    val pickupGeoCoords: LatLng? = null,
    val pickupEditedByUser: Boolean = false,
    val destination: String = "",
    val vehicleType: String = "car",
    val paymentMethod: String = "cash", // "cash" or "pay_later"
    val payLater: PayLaterOverviewDto? = null,
    val payLaterLoading: Boolean = false,
    val fare: FareDto? = null,
    val fareBreakdown: Map<String, FareComponentDto> = emptyMap(),
    val farePolyline: String? = null,
    val routeDetails: RouteDetailsDto? = null,
    val currentStepIndex: Int = 0,
    val fareLoading: Boolean = false,
    val fareError: String? = null,
    val creatingRide: Boolean = false,
    val savingPlace: Boolean = false,
    val cancellingRide: Boolean = false,
    val activeRide: RideDto? = null,
    val rideStatus: String? = null,
    val driverLocation: LatLng? = null,
    val driverArrived: Boolean = false,
    val history: List<RideDto> = emptyList(),
    val error: String? = null,
    val message: String? = null,
    val signedOut: Boolean = false,
    val suggestions: List<String> = emptyList(),
    val suggestionsLoading: Boolean = false,
    val activeSearchField: String? = null,
    val chatOpen: Boolean = false,
    val chatMessages: List<ChatMessageDto> = emptyList(),
    val chatLoading: Boolean = false,
    val unreadChatCount: Int = 0,
    val lastIncomingChatAt: Long = 0L,
    val callStatus: String = "idle", // "idle", "outgoing", "incoming", "connected"
    val callPeerName: String = "",
    val callRideId: String? = null,
    val callMuted: Boolean = false,
    val callSpeakerOn: Boolean = false,
    val showRatingDialog: Boolean = false,
    val completedRideToRate: RideDto? = null,
    val longPickupPrompt: LongPickupPromptState? = null,
    val longPickupResponding: Boolean = false,
    val paystackLoading: Boolean = false,
    val pendingPaystackRef: String? = null,
    val paystackCheckoutUrl: String? = null,
    val sosLoading: Boolean = false,
    val loading: Boolean = false,
)

class HomeViewModel(
    private val authRepository: AuthRepository,
    private val rideRepository: RideRepository,
    private val locationRepository: LocationRepository,
    private val socket: RideSocket,
) : ViewModel() {
    private val _state = MutableStateFlow(HomeUiState())
    val state: StateFlow<HomeUiState> = _state.asStateFlow()
    val incomingCallAudio = socket.callAudio

    private var token: String? = null
    private var searchTimeoutJob: Job? = null
    private var fareJob: Job? = null
    private var suggestionsJob: Job? = null
    private var locationStreamJob: Job? = null
    private var reverseGeocodeJob: Job? = null
    private var chatPollJob: Job? = null
    private var lastReverseGeocodedKey: String? = null

    init {
        viewModelScope.launch {
            val session = authRepository.session()
            token = session?.token
            _state.update {
                it.copy(user = session?.user, history = sortedRides(session?.user?.rides))
            }
            if (session != null) {
                socket.connect(session.token)
                _state.value.location?.let { loc ->
                    if (!_state.value.pickupEditedByUser) {
                        maybeReverseGeocodePickup(loc)
                    }
                }
                refreshProfile()
                loadPayLater()
            }
        }
        viewModelScope.launch { socket.events.collect(::handleSocketEvent) }
        refreshLocation()
    }

    fun loadPayLater() {
        val currentToken = token ?: return
        viewModelScope.launch {
            _state.update { it.copy(payLaterLoading = true) }
            rideRepository.getPayLaterOverview(currentToken)
                .onSuccess { pl -> _state.update { it.copy(payLater = pl, payLaterLoading = false) } }
                .onFailure { _state.update { it.copy(payLaterLoading = false) } }
        }
    }

    fun onPaymentMethodChange(method: String) {
        if (method !in setOf("cash", "pay_later")) return
        _state.update { it.copy(paymentMethod = method) }
    }

    fun applyPayLater(
        employerName: String,
        workEmail: String,
        workPhone: String,
        employerAddress: String,
        jobTitle: String,
        staffIdNumber: String,
        monthlySalaryNgn: Int,
        salaryPayDay: Int,
    ) {
        val currentToken = token ?: return
        viewModelScope.launch {
            _state.update { it.copy(payLaterLoading = true, error = null) }
            rideRepository.applyPayLater(
                currentToken,
                PayLaterApplyRequest(
                    employerName = employerName,
                    workEmail = workEmail,
                    workPhone = workPhone,
                    employerAddress = employerAddress,
                    jobTitle = jobTitle,
                    staffIdNumber = staffIdNumber,
                    monthlySalaryNgn = monthlySalaryNgn,
                    salaryPayDay = salaryPayDay,
                ),
            )
                .onSuccess { pl ->
                    _state.update {
                        it.copy(
                            payLaterLoading = false,
                            payLater = pl,
                            message = "Workplace verification submitted! You will be unlocked for Ride-Now-Pay-Later once verified.",
                        )
                    }
                }
                .onFailure { err ->
                    _state.update { it.copy(payLaterLoading = false, error = apiErrorMessage(err)) }
                }
        }
    }

    fun repayPayLater(amountNgn: Int) {
        val currentToken = token ?: return
        viewModelScope.launch {
            _state.update { it.copy(payLaterLoading = true, error = null) }
            rideRepository.repayPayLater(currentToken, amountNgn)
                .onSuccess { pl ->
                    _state.update {
                        it.copy(
                            payLaterLoading = false,
                            payLater = pl,
                            message = "Pay-Later repayment recorded!",
                        )
                    }
                }
                .onFailure { err ->
                    _state.update { it.copy(payLaterLoading = false, error = apiErrorMessage(err)) }
                }
        }
    }

    fun startPaystackPayLaterRepay(amountNgn: Int) {
        val currentToken = token ?: return
        viewModelScope.launch {
            _state.update { it.copy(paystackLoading = true, error = null) }
            rideRepository.initializePaystack(
                token = currentToken,
                amountNgn = amountNgn,
                purpose = "pay_later_repay",
                serviceType = "ride",
            )
                .onSuccess { res ->
                    val url = res.payment.authorizationUrl
                    if (url.isNotBlank()) {
                        _state.update {
                            it.copy(
                                paystackLoading = false,
                                pendingPaystackRef = res.payment.reference.ifBlank { null },
                                paystackCheckoutUrl = url,
                            )
                        }
                    } else {
                        _state.update {
                            it.copy(
                                paystackLoading = false,
                                error = "Could not open Paystack checkout. Please try again.",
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
                        loadPayLater()
                    } else {
                        _state.update {
                            it.copy(
                                paystackLoading = false,
                                error = res.message ?: "Payment not yet confirmed. Complete checkout and tap Verify.",
                            )
                        }
                    }
                }
                .onFailure { err ->
                    _state.update { it.copy(paystackLoading = false, error = apiErrorMessage(err)) }
                }
        }
    }

    fun refreshLocation() {
        // Silently acquire the device geo-location on launch and keep it updated,
        // filling Pickup with a clean street/landmark name unless the rider edits it.
        locationStreamJob?.cancel()
        locationStreamJob = viewModelScope.launch {
            locationRepository.observeLocations(intervalMs = 1_500L).collect { location ->
                val latLng = LatLng(location.latitude, location.longitude)
                val accuracy = if (location.hasAccuracy()) location.accuracy else null
                var shouldResolvePickup = false
                _state.update { current ->
                    val autoFill = !current.pickupEditedByUser
                    shouldResolvePickup = autoFill
                    current.copy(
                        location = latLng,
                        locationAccuracyMeters = accuracy,
                        pickupGeoCoords = if (autoFill) latLng else current.pickupGeoCoords,
                    )
                }
                if (shouldResolvePickup) {
                    maybeReverseGeocodePickup(latLng)
                }
            }
        }
    }

    private fun maybeReverseGeocodePickup(loc: LatLng) {
        val currentToken = token ?: return
        if (_state.value.pickupEditedByUser) return
        val key = String.format(Locale.US, "%.4f,%.4f", loc.latitude, loc.longitude)
        if (key == lastReverseGeocodedKey && _state.value.pickup.isNotBlank()) return
        lastReverseGeocodedKey = key

        reverseGeocodeJob?.cancel()
        reverseGeocodeJob = viewModelScope.launch {
            rideRepository.reverseGeocode(currentToken, loc.latitude, loc.longitude)
                .onSuccess { res ->
                    val resolved = res.address.trim()
                    if (resolved.isNotBlank() && !_state.value.pickupEditedByUser) {
                        _state.update { it.copy(pickup = resolved, pickupGeoCoords = loc) }
                    }
                }
                .onFailure {
                    lastReverseGeocodedKey = null
                    if (!_state.value.pickupEditedByUser && _state.value.pickup.isBlank()) {
                        val fallback = String.format(Locale.US, "%.5f, %.5f", loc.latitude, loc.longitude)
                        _state.update { it.copy(pickup = fallback, pickupGeoCoords = loc) }
                    }
                }
        }
    }

    fun clearPickup() {
        fareJob?.cancel()
        reverseGeocodeJob?.cancel()
        suggestionsJob?.cancel()
        _state.update {
            it.copy(
                pickup = "",
                pickupEditedByUser = true,
                pickupGeoCoords = null,
                fare = null,
                fareBreakdown = emptyMap(),
                fareError = null,
                suggestions = emptyList(),
                suggestionsLoading = false,
                activeSearchField = "pickup",
            )
        }
    }

    fun onPickupChange(value: String) {
        fareJob?.cancel()
        reverseGeocodeJob?.cancel()
        _state.update {
            it.copy(
                pickup = value,
                pickupEditedByUser = true,
                pickupGeoCoords = null,
                fare = null,
                fareBreakdown = emptyMap(),
                fareError = null,
                activeSearchField = "pickup",
            )
        }
        fetchSuggestions(value)
    }

    fun onDestinationChange(value: String) {
        fareJob?.cancel()
        _state.update {
            it.copy(
                destination = value,
                fare = null,
                fareBreakdown = emptyMap(),
                fareError = null,
                activeSearchField = "destination",
            )
        }
        fetchSuggestions(value)
    }

    fun selectSuggestion(item: String) {
        val field = _state.value.activeSearchField
        fareJob?.cancel()
        suggestionsJob?.cancel()
        _state.update {
            if (field == "pickup") {
                it.copy(
                    pickup = item,
                    pickupEditedByUser = true,
                    fare = null,
                    fareBreakdown = emptyMap(),
                    fareError = null,
                    suggestions = emptyList(),
                    suggestionsLoading = false,
                    activeSearchField = null,
                )
            } else {
                it.copy(
                    destination = item,
                    fare = null,
                    fareBreakdown = emptyMap(),
                    fareError = null,
                    suggestions = emptyList(),
                    suggestionsLoading = false,
                    activeSearchField = null,
                )
            }
        }
        val updated = _state.value
        if (updated.pickup.trim().length >= 2 && updated.destination.trim().length >= 2) {
            fetchFare()
        }
    }

    fun applySavedPlace(place: SavedPlaceDto) {
        if (place.address.isBlank()) return
        fareJob?.cancel()
        _state.update {
            it.copy(
                destination = place.address,
                fare = null,
                fareBreakdown = emptyMap(),
                fareError = null,
                suggestions = emptyList(),
                activeSearchField = null,
            )
        }
    }

    fun saveCurrentDestination(label: String) {
        val normalizedLabel = label.lowercase(Locale.US)
        if (normalizedLabel !in setOf("home", "work", "school")) return
        val current = _state.value
        val address = current.destination.trim()
        if (address.length < 3) {
            _state.update { it.copy(error = "Enter a destination before saving it.") }
            return
        }
        if (current.savingPlace) return

        val places = current.user?.savedPlaces.orEmpty()
            .filterNot { it.label == normalizedLabel } +
            SavedPlaceDto(label = normalizedLabel, address = address)
        viewModelScope.launch {
            _state.update { it.copy(savingPlace = true, error = null) }
            authRepository.updateSavedPlaces(places)
                .onSuccess { updated ->
                    _state.update {
                        it.copy(
                            user = it.user?.copy(savedPlaces = updated),
                            savingPlace = false,
                            message = "${normalizedLabel.replaceFirstChar(Char::uppercase)} saved.",
                        )
                    }
                }
                .onFailure { error ->
                    _state.update {
                        it.copy(savingPlace = false, error = apiErrorMessage(error))
                    }
                }
        }
    }

    fun rebook(ride: RideDto) {
        fareJob?.cancel()
        _state.update {
            it.copy(
                pickup = ride.pickup,
                pickupEditedByUser = true,
                destination = ride.destination,
                vehicleType = if (ride.vehicle in setOf("car", "auto")) ride.vehicle else "car",
                fare = null,
                fareBreakdown = emptyMap(),
                fareError = null,
                suggestions = emptyList(),
                activeSearchField = null,
                message = "Previous trip loaded. Check the fare, then request your ride.",
            )
        }
    }

    fun dismissSuggestions() {
        _state.update { it.copy(suggestions = emptyList(), activeSearchField = null) }
    }

    private fun fetchSuggestions(query: String) {
        if (query.trim().length < 2) {
            suggestionsJob?.cancel()
            _state.update { it.copy(suggestions = emptyList(), suggestionsLoading = false) }
            return
        }
        val currentToken = token ?: return
        val biasLoc = _state.value.location
        suggestionsJob?.cancel()
        suggestionsJob = viewModelScope.launch {
            _state.update { it.copy(suggestionsLoading = true) }
            delay(250)
            rideRepository.getSuggestions(
                token = currentToken,
                input = query.trim(),
                lat = biasLoc?.latitude,
                lng = biasLoc?.longitude,
            )
                .onSuccess { list ->
                    _state.update { it.copy(suggestions = list, suggestionsLoading = false) }
                }
                .onFailure { err ->
                    _state.update { it.copy(suggestionsLoading = false) }
                    if (isUnauthorized(err)) signOut()
                }
        }
    }

    fun onVehicleTypeChange(value: String) {
        _state.update { it.copy(vehicleType = value) }
    }

    private fun pickupQuery(current: HomeUiState): String {
        val pickup = current.pickup.trim()
        // When pickup comes from live device GPS (not manually typed), ALWAYS route using exact
        // GPS coordinates to prevent 200m+ reverse->forward geocoding centroid drift.
        if (!current.pickupEditedByUser && current.pickupGeoCoords != null) {
            return String.format(
                Locale.US,
                "%.6f,%.6f",
                current.pickupGeoCoords.latitude,
                current.pickupGeoCoords.longitude,
            )
        }
        return if (pickup.startsWith("Current location")) {
            current.location?.let {
                String.format(Locale.US, "%.6f,%.6f", it.latitude, it.longitude)
            } ?: pickup
        } else {
            pickup
        }
    }

    fun fetchFare() {
        val current = _state.value
        val currentToken = token ?: return
        val originArg = pickupQuery(current)
        if (originArg.length < 2 || current.destination.trim().length < 2) return

        fareJob?.cancel()
        fareJob = viewModelScope.launch {
            _state.update { it.copy(fareLoading = true, fareError = null) }
            val destArg = current.destination.trim()
            rideRepository.getFare(currentToken, originArg, destArg)
                .onSuccess { response ->
                    _state.update {
                        it.copy(
                            fare = response.fare,
                            fareBreakdown = response.breakdown,
                            farePolyline = response.polyline,
                            fareLoading = false,
                        )
                    }
                }
                .onFailure { error ->
                    if (isUnauthorized(error)) {
                        signOut()
                        return@onFailure
                    }
                    _state.update {
                        it.copy(
                            fare = null,
                            farePolyline = null,
                            fareLoading = false,
                            fareError = apiErrorMessage(error),
                        )
                    }
                }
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

    fun requestRide() {
        val current = _state.value
        val currentToken = token ?: return
        val originArg = pickupQuery(current)
        if (originArg.length < 2 || current.destination.trim().length < 2) {
            _state.update { it.copy(error = "Enter both pickup and destination.") }
            return
        }
        // Keep clean human-readable address label for display while sending exact device GPS coords
        val pickupLabel = current.pickup.trim().ifBlank { originArg }
        val exactPickup = if (!current.pickupEditedByUser) current.pickupGeoCoords ?: current.location else null

        viewModelScope.launch {
            _state.update { it.copy(creatingRide = true, error = null) }
            rideRepository.createRide(
                token = currentToken,
                pickup = pickupLabel,
                destination = current.destination.trim(),
                vehicleType = current.vehicleType,
                paymentMethod = current.paymentMethod,
                pickupLat = exactPickup?.latitude,
                pickupLng = exactPickup?.longitude,
            )
                .onSuccess { ride ->
                    _state.update {
                        it.copy(
                            creatingRide = false,
                            activeRide = ride,
                            rideStatus = ride.status,
                            error = null,
                        )
                    }
                    startSearchTimeout(ride.id)
                }
                .onFailure { error ->
                    _state.update {
                        it.copy(creatingRide = false, error = apiErrorMessage(error))
                    }
                }
        }
    }

    fun cancelRide() {
        val ride = _state.value.activeRide ?: return
        val currentToken = token ?: return
        viewModelScope.launch {
            _state.update { it.copy(cancellingRide = true, error = null) }
            rideRepository.cancelRide(currentToken, ride.id)
                .onSuccess {
                    searchTimeoutJob?.cancel()
                    _state.update {
                        it.copy(
                            cancellingRide = false,
                            activeRide = null,
                            rideStatus = null,
                            driverLocation = null,
                            driverArrived = false,
                            longPickupPrompt = null,
                            longPickupResponding = false,
                            routeDetails = null,
                            farePolyline = null,
                            destination = "",
                            fare = null,
                            message = "Ride cancelled.",
                            chatOpen = false,
                        )
                    }
                }
                .onFailure { error ->
                    if (isUnauthorized(error)) {
                        signOut()
                        return@onFailure
                    }
                    val statusCode = (error as? ApiException)?.statusCode
                    // If the ride no longer exists or is already cancelled/finished on the server,
                    // clear the stale UI state so the rider is never trapped in a cancel loop.
                    if (statusCode == 404 || statusCode == 409) {
                        searchTimeoutJob?.cancel()
                        _state.update {
                            it.copy(
                                cancellingRide = false,
                                activeRide = null,
                                rideStatus = null,
                                driverLocation = null,
                                driverArrived = false,
                                routeDetails = null,
                                farePolyline = null,
                                destination = "",
                                fare = null,
                                chatOpen = false,
                                message = "Trip is no longer active.",
                            )
                        }
                        refreshProfile()
                    } else {
                        _state.update {
                            it.copy(cancellingRide = false, error = apiErrorMessage(error))
                        }
                    }
                }
        }
    }

    fun dismissRide() {
        _state.update {
            it.copy(
                activeRide = null,
                rideStatus = null,
                longPickupPrompt = null,
                longPickupResponding = false,
                destination = "",
                fare = null,
                chatOpen = false,
            )
        }
    }

    fun respondLongPickupFee(accept: Boolean) {
        val prompt = _state.value.longPickupPrompt ?: return
        val currentToken = token ?: return
        viewModelScope.launch {
            _state.update { it.copy(longPickupResponding = true, error = null) }
            rideRepository.respondLongPickupFee(currentToken, prompt.rideId, accept)
                .onSuccess { res ->
                    if (accept) {
                        val updatedRide = res.ride?.let { r ->
                            val preservedOtp = r.otp?.takeIf { it.isNotBlank() }
                                ?: _state.value.activeRide?.otp
                            r.copy(otp = preservedOtp)
                        } ?: _state.value.activeRide?.copy(
                            fare = prompt.newFare.takeIf { it > 0 } ?: (_state.value.activeRide?.fare ?: 0) + prompt.extraFeeNgn,
                            longPickupFeeApproved = true,
                            longPickupFeeStatus = "approved",
                        )
                        _state.update {
                            it.copy(
                                longPickupResponding = false,
                                longPickupPrompt = null,
                                activeRide = updatedRide,
                                rideStatus = updatedRide?.status ?: it.rideStatus,
                                message = "Extra ₦${prompt.extraFeeNgn} approved. Driver has been notified!",
                            )
                        }
                        updatedRide?.id?.takeIf { it.isNotBlank() }?.let { startSearchTimeout(it) }
                    } else {
                        searchTimeoutJob?.cancel()
                        _state.update {
                            it.copy(
                                longPickupResponding = false,
                                longPickupPrompt = null,
                                activeRide = null,
                                rideStatus = null,
                                driverLocation = null,
                                driverArrived = false,
                                destination = "",
                                fare = null,
                                chatOpen = false,
                                message = "Long-pickup fee declined. Ride cancelled.",
                            )
                        }
                    }
                }
                .onFailure { err ->
                    _state.update {
                        it.copy(
                            longPickupResponding = false,
                            error = apiErrorMessage(err),
                        )
                    }
                }
        }
    }

    // In-app Real-time Chat (HTTPS persistence + live Socket.IO push + 3.5s safety sync)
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
        val myName = _state.value.user?.fullname?.displayName?.ifBlank { "Your Rider" } ?: "Your Rider"
        val driverName = ride.driver?.fullname?.displayName?.ifBlank { "Your Driver" } ?: "Your Driver"
        socket.sendCallOffer(ride.id, myName)
        _state.update {
            it.copy(
                callStatus = "outgoing",
                callPeerName = driverName,
                callRideId = ride.id,
                callMuted = false,
                callSpeakerOn = false,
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
        val outgoing = ChatMessageDto(msg = clean, by = "user", time = time, rideId = rideId)
        _state.update { it.copy(chatMessages = it.chatMessages + outgoing) }
        val currentToken = token
        if (currentToken != null) {
            viewModelScope.launch {
                rideRepository.sendChatMessage(currentToken, rideId, clean, time)
                    .onFailure {
                        // Fallback to socket emit if HTTP had a transient blip
                        socket.sendChatMessage(rideId, clean, time)
                    }
            }
        } else {
            socket.sendChatMessage(rideId, clean, time)
        }
    }

    fun signOut() {
        viewModelScope.launch {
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
                            message = "Thank you for rating your trip!",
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

    private suspend fun refreshProfile() {
        authRepository.refreshProfile()
            .onSuccess { user ->
                val restoredRide: RideDto?
                _state.update { current ->
                    val history = sortedRides(user.rides).filter { it.status.isNotBlank() }
                    // Always reconcile against server truth so cancelled/expired/reset rides
                    // are cleared instead of staying stuck on screen forever.
                    val activeFromServer = history.firstOrNull { it.status in ACTIVE_STATUSES }
                    val currentId = current.activeRide?.id
                    val serverMatchForCurrent = currentId?.let { id -> history.firstOrNull { it.id == id } }
                    val rawReconciled = when {
                        activeFromServer != null -> activeFromServer
                        serverMatchForCurrent != null && serverMatchForCurrent.status !in ACTIVE_STATUSES -> null
                        currentId != null && history.isNotEmpty() && history.none { it.id == currentId } -> null
                        else -> current.activeRide
                    }
                    // Never lose the rider's 6-digit OTP when reconciling against profile updates.
                    val reconciledRide = rawReconciled?.let { r ->
                        val preservedOtp = r.otp?.takeIf { it.isNotBlank() }
                            ?: if (r.id == current.activeRide?.id) current.activeRide.otp else null
                        r.copy(otp = preservedOtp)
                    }
                    val arrivedFromServer = !reconciledRide?.arrivedAt.isNullOrBlank()
                    val promptFromServer = if (
                        reconciledRide != null &&
                        reconciledRide.status == "pending" &&
                        reconciledRide.longPickupFeeStatus == "pending_rider_approval" &&
                        !reconciledRide.longPickupFeeApproved
                    ) {
                        val distKm = reconciledRide.longPickupDistanceKm ?: 4.0
                        val extra = if (reconciledRide.longPickupFeeNgn > 0) reconciledRide.longPickupFeeNgn else 1000
                        val curFare = reconciledRide.fare
                        LongPickupPromptState(
                            rideId = reconciledRide.id,
                            distanceKm = distKm,
                            extraFeeNgn = extra,
                            currentFare = curFare,
                            newFare = curFare + extra,
                            message = "Closest driver is ${String.format(Locale.US, "%.1f", distKm)} km away. An extra ₦$extra will be added. Do you accept?",
                        )
                    } else if (reconciledRide == null || reconciledRide.status != "pending") {
                        null
                    } else {
                        current.longPickupPrompt
                    }
                    current.copy(
                        user = user,
                        history = history,
                        activeRide = reconciledRide,
                        rideStatus = reconciledRide?.status,
                        longPickupPrompt = promptFromServer,
                        driverLocation = if (reconciledRide == null) null else current.driverLocation,
                        driverArrived = if (reconciledRide == null) {
                            false
                        } else {
                            current.driverArrived || arrivedFromServer
                        },
                    )
                }
                restoredRide = _state.value.activeRide
                // Resume live updates and dispatch safeguards for a ride that
                // was in progress when the process died or the socket dropped.
                if (restoredRide != null) {
                    when (_state.value.rideStatus) {
                        "pending" -> startSearchTimeout(restoredRide.id)
                        "accepted", "ongoing" -> socket.joinRoom(restoredRide.id)
                    }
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
            is RideSocketEvent.RideConfirmed -> {
                searchTimeoutJob?.cancel()
                _state.update { current ->
                    val preservedOtp = event.ride.otp?.takeIf { it.isNotBlank() }
                        ?: current.activeRide?.otp?.takeIf { it.isNotBlank() }
                    val mergedRide = event.ride.copy(otp = preservedOtp)
                    current.copy(
                        activeRide = mergedRide,
                        rideStatus = mergedRide.status.ifBlank { "accepted" },
                        longPickupPrompt = null,
                        driverArrived = !mergedRide.arrivedAt.isNullOrBlank(),
                        message = "Driver confirmed your ride and is on the way!",
                    )
                }
                socket.joinRoom(event.ride.id)
            }
            is RideSocketEvent.LongPickupFeePrompt -> {
                searchTimeoutJob?.cancel()
                _state.update { current ->
                    current.copy(
                        longPickupPrompt = LongPickupPromptState(
                            rideId = event.rideId,
                            distanceKm = event.distanceKm,
                            extraFeeNgn = event.extraFeeNgn,
                            currentFare = event.currentFare,
                            newFare = event.newFare,
                            message = event.message,
                        ),
                    )
                }
            }
            is RideSocketEvent.DriverArrived -> {
                searchTimeoutJob?.cancel()
                _state.update { current ->
                    val preservedOtp = event.otp?.takeIf { it.isNotBlank() }
                        ?: event.ride?.otp?.takeIf { it.isNotBlank() }
                        ?: current.activeRide?.otp?.takeIf { it.isNotBlank() }
                    val baseRide = when {
                        current.activeRide != null -> current.activeRide.copy(
                            status = "accepted",
                            otp = preservedOtp,
                            driver = event.ride?.driver ?: current.activeRide.driver,
                        )
                        event.ride != null && event.ride.id.isNotBlank() -> event.ride.copy(
                            status = "accepted",
                            otp = preservedOtp,
                        )
                        else -> null
                    }
                    current.copy(
                        activeRide = baseRide,
                        rideStatus = if (baseRide != null) "accepted" else current.rideStatus,
                        driverArrived = true,
                        message = event.message,
                    )
                }
            }
            is RideSocketEvent.DriverLocationUpdated -> {
                _state.update {
                    it.copy(driverLocation = LatLng(event.lat, event.lng))
                }
            }
            is RideSocketEvent.RideStarted -> {
                _state.update {
                    it.copy(
                        activeRide = event.ride,
                        rideStatus = "ongoing",
                        driverArrived = false,
                        message = "Trip started! Enjoy your TagRide.",
                    )
                }
            }
            is RideSocketEvent.RideEnded -> {
                _state.update {
                    it.copy(
                        activeRide = event.ride,
                        rideStatus = "completed",
                        driverLocation = null,
                        driverArrived = false,
                        message = "Ride completed. Thanks for riding with TagRide.",
                        showRatingDialog = event.ride.riderRating == null,
                        completedRideToRate = event.ride,
                    )
                }
                viewModelScope.launch { refreshProfile() }
            }
            is RideSocketEvent.SosAlert -> {
                _state.update { it.copy(message = event.message) }
            }
            is RideSocketEvent.RideCancelled -> {
                if (_state.value.activeRide?.id == event.ride.id) {
                    _state.update {
                        it.copy(
                            activeRide = null,
                            rideStatus = null,
                            longPickupPrompt = null,
                            driverLocation = null,
                            driverArrived = false,
                            chatOpen = false,
                            message = "Ride cancelled.",
                        )
                    }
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
                    val fromOther = event.message.by != "user"
                    current.copy(
                        chatMessages = nextList,
                        unreadChatCount = if (!current.chatOpen && fromOther && !isDup) {
                            current.unreadChatCount + 1
                        } else {
                            current.unreadChatCount
                        },
                        lastIncomingChatAt = if (fromOther && !isDup) System.currentTimeMillis() else current.lastIncomingChatAt,
                        message = if (!current.chatOpen && fromOther && !isDup) {
                            "Driver message: ${event.message.msg}"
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
            is RideSocketEvent.NewRide -> Unit
            is RideSocketEvent.RideTaken -> Unit
            is RideSocketEvent.DailyPassExpired -> Unit
            is RideSocketEvent.PaymentConfirmed -> {
                _state.update {
                    it.copy(
                        paystackLoading = false,
                        pendingPaystackRef = null,
                        message = event.message,
                    )
                }
                loadPayLater()
            }
            is RideSocketEvent.Failure -> Unit
            // After a reconnect, reconcile with the server — the socket alone
            // does not prove the trip state is current.
            RideSocketEvent.Connected -> viewModelScope.launch { refreshProfile() }
            RideSocketEvent.Disconnected -> Unit
        }
    }

    private fun startSearchTimeout(rideId: String) {
        searchTimeoutJob?.cancel()
        searchTimeoutJob = viewModelScope.launch {
            delay(SEARCH_TIMEOUT_MS)
            val current = _state.value
            if (current.activeRide?.id == rideId && current.rideStatus == "pending") {
                val currentToken = token
                if (currentToken != null) {
                    rideRepository.cancelRide(currentToken, rideId)
                }
                _state.update {
                    it.copy(
                        activeRide = null,
                        rideStatus = null,
                        destination = "",
                        fare = null,
                        message = "No driver found. Your request was cancelled.",
                    )
                }
            }
        }
    }

    private fun sortedRides(rides: List<RideDto>?): List<RideDto> {
        return (rides ?: emptyList()).sortedByDescending { it.createdAt ?: "" }
    }

    companion object {
        private const val SEARCH_TIMEOUT_MS = 90_000L
        private val ACTIVE_STATUSES = setOf("pending", "accepted", "ongoing")
    }
}

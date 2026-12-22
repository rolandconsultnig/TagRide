package com.tagride.app.viewmodel

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.tagride.app.data.realtime.RideSocket
import com.tagride.app.data.realtime.RideSocketEvent
import com.tagride.app.data.remote.DriverDto
import com.tagride.app.data.remote.ChatMessageDto
import com.tagride.app.data.remote.DemandCellDto
import com.tagride.app.data.remote.DriverStatsDto
import com.tagride.app.data.remote.RideDto
import com.tagride.app.data.repository.AuthRepository
import com.tagride.app.data.repository.LocationRepository
import com.tagride.app.data.repository.RideRepository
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
    val showRatingDialog: Boolean = false,
    val completedRideToRate: RideDto? = null,
    val showWalletDialog: Boolean = false,
    val sosLoading: Boolean = false,
    val stats: DriverStatsDto? = null,
    val demandCells: List<DemandCellDto> = emptyList(),
)

class DriverViewModel(
    private val authRepository: AuthRepository,
    private val rideRepository: RideRepository,
    private val locationRepository: LocationRepository,
    private val socket: RideSocket,
) : ViewModel() {
    private val _state = MutableStateFlow(DriverUiState())
    val state: StateFlow<DriverUiState> = _state.asStateFlow()

    private var token: String? = null
    private var locationBroadcastJob: Job? = null
    private var countdownJob: Job? = null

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
            }
        }
        viewModelScope.launch { socket.events.collect(::handleSocketEvent) }
        refreshLocation()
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
        _state.update { it.copy(isOnline = online) }
        if (online) {
            startLocationBroadcasting()
        } else {
            stopLocationBroadcasting()
        }
    }

    fun refreshLocation() {
        viewModelScope.launch {
            val location = locationRepository.lastLocation() ?: return@launch
            _state.update { it.copy(location = LatLng(location.latitude, location.longitude)) }
        }
    }

    private fun startLocationBroadcasting() {
        locationBroadcastJob?.cancel()
        locationBroadcastJob = viewModelScope.launch {
            while (isActive) {
                val loc = locationRepository.lastLocation()
                if (loc != null) {
                    _state.update { it.copy(location = LatLng(loc.latitude, loc.longitude)) }
                }
                delay(4000)
            }
        }
    }

    private fun stopLocationBroadcasting() {
        locationBroadcastJob?.cancel()
        locationBroadcastJob = null
    }

    fun acceptIncomingRide() {
        val ride = _state.value.incomingRide ?: return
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
                            activeRide = confirmed,
                            rideStatus = "accepted",
                            message = "Ride accepted! Head to pickup location.",
                        )
                    }
                }
                .onFailure { error ->
                    _state.update {
                        it.copy(
                            loading = false,
                            incomingRide = null,
                            error = apiErrorMessage(error),
                        )
                    }
                }
        }
    }

    fun declineIncomingRide() {
        countdownJob?.cancel()
        _state.update { it.copy(incomingRide = null) }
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
                            otpInput = "",
                            message = "Trip started! Drive safe.",
                        )
                    }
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
                            chatOpen = false,
                            showRatingDialog = completed.driverRating == null,
                            completedRideToRate = completed,
                            message = "Trip completed. Cash collection reported: ${formatCurrency(completed.fare)} (not independently verified).",
                        )
                    }
                    refreshProfile()
                    loadStats()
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
        _state.update { it.copy(chatOpen = true, chatLoading = true) }
        socket.joinRoom(rideId)
        viewModelScope.launch {
            rideRepository.getChatDetails(currentToken, rideId)
                .onSuccess { response ->
                    _state.update { it.copy(chatMessages = response.messages, chatLoading = false) }
                }
                .onFailure { error ->
                    _state.update { it.copy(chatLoading = false, error = apiErrorMessage(error)) }
                }
        }
    }

    fun closeChat() {
        _state.update { it.copy(chatOpen = false) }
    }

    fun sendChatMessage(text: String) {
        val rideId = _state.value.activeRide?.id ?: return
        if (text.isBlank()) return
        val time = SimpleDateFormat("hh:mm a", Locale.getDefault()).format(Date())
        socket.sendChatMessage(rideId, text.trim(), time)
        val outgoing = ChatMessageDto(msg = text.trim(), by = "driver", time = time)
        _state.update { it.copy(chatMessages = it.chatMessages + outgoing) }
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
                    val active = driver.rides.firstOrNull { it.status in listOf("accepted", "ongoing") }
                    current.copy(
                        driver = driver,
                        activeRide = active ?: current.activeRide,
                        rideStatus = active?.status ?: current.rideStatus,
                    )
                }
                // Rejoin the trip room after process death or a socket reconnect
                // so chat and trip events keep flowing for the active job.
                val restored = _state.value.activeRide
                if (!hadActiveRide && restored != null) {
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
                _state.update { it.copy(chatMessages = it.chatMessages + event.message) }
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
        _state.update { it.copy(incomingRide = ride, countdown = 30) }
        countdownJob = viewModelScope.launch {
            for (sec in 30 downTo 1) {
                _state.update { it.copy(countdown = sec) }
                delay(1000)
            }
            _state.update { it.copy(incomingRide = null) }
        }
    }
}

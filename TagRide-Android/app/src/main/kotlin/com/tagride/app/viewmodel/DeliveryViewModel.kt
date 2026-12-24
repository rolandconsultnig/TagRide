package com.tagride.app.viewmodel

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.tagride.app.data.remote.DeliveryDto
import com.tagride.app.data.remote.DeliveryParcelDto
import com.tagride.app.data.remote.DeliveryQuoteDto
import com.tagride.app.data.remote.DeliveryRecipientDto
import com.tagride.app.data.repository.AuthRepository
import com.tagride.app.data.repository.DeliveryRepository
import com.tagride.app.data.repository.LocationRepository
import com.tagride.app.util.apiErrorMessage
import com.tagride.app.util.isUnauthorized
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import java.util.Locale
import java.util.UUID

data class DeliveryUiState(
    val pickup: String = "",
    val destination: String = "",
    val recipientName: String = "",
    val recipientPhone: String = "",
    val parcelCategory: String = "small_goods",
    val weightKg: String = "0.5",
    val parcelNotes: String = "",
    val quote: DeliveryQuoteDto? = null,
    val quoteLoading: Boolean = false,
    val creating: Boolean = false,
    val refreshing: Boolean = false,
    val cancelling: Boolean = false,
    val retryingDispatch: Boolean = false,
    val termsAccepted: Boolean = false,
    val emailVerified: Boolean = false,
    val currentDelivery: DeliveryDto? = null,
    val history: List<DeliveryDto> = emptyList(),
    val suggestions: List<String> = emptyList(),
    val activeSearchField: String? = null,
    val error: String? = null,
    val refreshError: String? = null,
    val message: String? = null,
)

class DeliveryViewModel(
    private val authRepository: AuthRepository,
    private val deliveryRepository: DeliveryRepository,
    private val locationRepository: LocationRepository,
) : ViewModel() {
    private val _state = MutableStateFlow(DeliveryUiState())
    val state: StateFlow<DeliveryUiState> = _state.asStateFlow()

    private var token: String? = null
    private var idempotencyKey: String? = null
    private var suggestionsJob: Job? = null
    private var quoteJob: Job? = null
    private var pollingJob: Job? = null
    private var lastLat: Double? = null
    private var lastLng: Double? = null

    init {
        viewModelScope.launch {
            val session = authRepository.session()
            token = session?.token
            _state.update { it.copy(emailVerified = session?.user?.emailVerified == true) }
            if (session != null && !session.isDriver) {
                refreshDeliveries()
                startStatusPolling()
            }
        }
    }

    fun refreshLocation() {
        viewModelScope.launch {
            val location = locationRepository.lastLocation() ?: return@launch
            lastLat = location.latitude
            lastLng = location.longitude
            val currentToken = token
            val fallback = String.format(Locale.US, "%.5f, %.5f", location.latitude, location.longitude)
            val resolved = if (currentToken != null) {
                deliveryRepository.reverseGeocode(currentToken, location.latitude, location.longitude)
                    .getOrNull()
                    ?.address
                    ?.trim()
                    ?.takeIf { it.isNotBlank() }
                    ?: fallback
            } else {
                fallback
            }
            _state.update { current ->
                if (current.pickup.isBlank()) {
                    current.copy(pickup = resolved)
                } else {
                    current
                }
            }
        }
    }

    fun onPickupChange(value: String) {
        invalidateQuote { it.copy(pickup = value, activeSearchField = "pickup") }
        fetchSuggestions(value)
    }

    fun onDestinationChange(value: String) {
        invalidateQuote { it.copy(destination = value, activeSearchField = "destination") }
        fetchSuggestions(value)
    }

    fun onRecipientNameChange(value: String) {
        invalidateQuote { it.copy(recipientName = value) }
    }

    fun onRecipientPhoneChange(value: String) {
        invalidateQuote { it.copy(recipientPhone = value) }
    }

    fun onParcelCategoryChange(value: String) {
        if (value !in setOf("document", "small_goods")) return
        invalidateQuote { it.copy(parcelCategory = value) }
    }

    fun onWeightChange(value: String) {
        if (value.length <= 5 && value.all { it.isDigit() || it == '.' }) {
            invalidateQuote { it.copy(weightKg = value) }
        }
    }

    fun onParcelNotesChange(value: String) {
        if (value.length <= 500) invalidateQuote { it.copy(parcelNotes = value) }
    }

    fun setTermsAccepted(accepted: Boolean) {
        _state.update { it.copy(termsAccepted = accepted) }
    }

    fun selectSuggestion(item: String) {
        val field = _state.value.activeSearchField
        invalidateQuote {
            when (field) {
                "pickup" -> it.copy(
                    pickup = item,
                    suggestions = emptyList(),
                    activeSearchField = null,
                )
                else -> it.copy(
                    destination = item,
                    suggestions = emptyList(),
                    activeSearchField = null,
                )
            }
        }
    }

    fun dismissSuggestions() {
        _state.update { it.copy(suggestions = emptyList(), activeSearchField = null) }
    }

    fun requestQuote() {
        val current = _state.value
        val currentToken = requireDeliveryToken(current.emailVerified) ?: return
        val weight = current.weightKg.toDoubleOrNull()
        if (current.pickup.trim().length < 3 || current.destination.trim().length < 3) {
            _state.update { it.copy(error = "Enter both pickup and destination.") }
            return
        }
        if (weight == null || weight !in 0.1..10.0) {
            _state.update { it.copy(error = "Parcel weight must be between 0.1 kg and 10 kg.") }
            return
        }

        quoteJob?.cancel()
        quoteJob = viewModelScope.launch {
            _state.update { it.copy(quoteLoading = true, quote = null, termsAccepted = false, error = null) }
            deliveryRepository.getQuote(
                token = currentToken,
                pickup = pickupQuery(current.pickup),
                destination = current.destination.trim(),
                parcel = parcel(current, weight),
            ).onSuccess { quote ->
                _state.update { it.copy(quote = quote, quoteLoading = false) }
            }.onFailure { error ->
                _state.update {
                    it.copy(
                        quote = null,
                        quoteLoading = false,
                        error = apiErrorMessage(error),
                    )
                }
            }
        }
    }

    fun requestDelivery() {
        val current = _state.value
        val currentToken = requireDeliveryToken(current.emailVerified) ?: return
        val quote = current.quote
        val weight = current.weightKg.toDoubleOrNull()
        if (quote == null || !current.termsAccepted) {
            _state.update { it.copy(error = "Review the quote and accept the delivery terms first.") }
            return
        }
        if (current.recipientName.trim().length < 2 || current.recipientPhone.trim().isEmpty()) {
            _state.update { it.copy(error = "Enter the recipient's name and phone number.") }
            return
        }
        if (weight == null || weight !in 0.1..10.0) {
            _state.update { it.copy(error = "Parcel weight must be between 0.1 kg and 10 kg.") }
            return
        }

        val requestKey = idempotencyKey ?: UUID.randomUUID().toString().also {
            idempotencyKey = it
        }
        viewModelScope.launch {
            _state.update { it.copy(creating = true, error = null) }
            deliveryRepository.createDelivery(
                token = currentToken,
                idempotencyKey = requestKey,
                pickup = pickupQuery(current.pickup),
                destination = current.destination.trim(),
                recipient = DeliveryRecipientDto(
                    name = current.recipientName.trim(),
                    phone = current.recipientPhone.trim(),
                ),
                parcel = parcel(current, weight),
                termsVersion = quote.termsVersion,
                expectedFare = quote.fare,
            ).onSuccess { response ->
                idempotencyKey = null
                _state.update {
                    it.copy(
                        creating = false,
                        currentDelivery = response.delivery,
                        history = listOf(response.delivery) + it.history.filterNot { old ->
                            old.id == response.delivery.id
                        },
                        quote = null,
                        termsAccepted = false,
                        message = if (response.offersSent > 0) {
                            "Delivery requested. Courier offers were sent."
                        } else {
                            "Delivery saved. No approved courier is available yet."
                        },
                    )
                }
                startStatusPolling()
            }.onFailure { error ->
                val message = apiErrorMessage(error)
                val quoteChanged =
                    message.contains("quote", ignoreCase = true) &&
                        message.contains("changed", ignoreCase = true)
                _state.update {
                    it.copy(
                        creating = false,
                        quote = if (quoteChanged) null else it.quote,
                        termsAccepted = if (quoteChanged) false else it.termsAccepted,
                        error = message,
                    )
                }
            }
        }
    }

    fun refreshDeliveries() {
        val currentToken = token ?: return
        viewModelScope.launch {
            _state.update { it.copy(refreshing = true, refreshError = null) }
            deliveryRepository.getDeliveries(currentToken)
                .onSuccess { deliveries ->
                    _state.update { current ->
                        val existingId = current.currentDelivery?.id
                        val selected = deliveries.firstOrNull { it.id == existingId }
                            ?: deliveries.firstOrNull { it.status in ACTIVE_STATUSES }
                            ?: current.currentDelivery
                        current.copy(
                            refreshing = false,
                            history = deliveries,
                            currentDelivery = selected,
                        )
                    }
                    startStatusPolling()
                }
                .onFailure { error ->
                    if (isUnauthorized(error)) {
                        _state.update {
                            it.copy(
                                refreshing = false,
                                refreshError = "Your session expired. Sign in again to refresh deliveries.",
                            )
                        }
                    } else {
                        _state.update {
                            it.copy(
                                refreshing = false,
                                refreshError = "Couldn't refresh delivery status. Check your connection and try again.",
                            )
                        }
                    }
                }
        }
    }

    fun retryDispatch() {
        val current = _state.value.currentDelivery ?: return
        val currentToken = token ?: return
        if (current.status != "pending") return
        viewModelScope.launch {
            _state.update { it.copy(retryingDispatch = true, refreshError = null) }
            deliveryRepository.retryDispatch(currentToken, current.id)
                .onSuccess { result ->
                    _state.update {
                        it.copy(
                            retryingDispatch = false,
                            message = if (result.offersSent > 0) {
                                "New courier offers were sent."
                            } else {
                                "No new approved couriers are available right now."
                            },
                        )
                    }
                    refreshDeliveries()
                }
                .onFailure { error ->
                    _state.update {
                        it.copy(
                            retryingDispatch = false,
                            refreshError = apiErrorMessage(error),
                        )
                    }
                }
        }
    }

    fun cancelDelivery() {
        val current = _state.value.currentDelivery ?: return
        val currentToken = token ?: return
        if (current.status !in setOf("pending", "accepted")) return
        viewModelScope.launch {
            _state.update { it.copy(cancelling = true, error = null) }
            deliveryRepository.cancelDelivery(currentToken, current.id)
                .onSuccess { delivery ->
                    _state.update {
                        it.copy(
                            cancelling = false,
                            currentDelivery = delivery,
                            history = it.history.map { item ->
                                if (item.id == delivery.id) delivery else item
                            },
                            message = "Delivery cancelled.",
                        )
                    }
                }
                .onFailure { error ->
                    _state.update {
                        it.copy(cancelling = false, error = apiErrorMessage(error))
                    }
                }
        }
    }

    fun openDelivery(delivery: DeliveryDto) {
        _state.update { it.copy(currentDelivery = delivery, refreshError = null) }
        startStatusPolling()
    }

    fun dismissDelivery() {
        _state.update { it.copy(currentDelivery = null, refreshError = null) }
        idempotencyKey = null
    }

    fun clearError() {
        _state.update { it.copy(error = null) }
    }

    fun clearMessage() {
        _state.update { it.copy(message = null) }
    }

    private fun invalidateQuote(transform: (DeliveryUiState) -> DeliveryUiState) {
        quoteJob?.cancel()
        idempotencyKey = null
        _state.update {
            transform(it).copy(
                quote = null,
                quoteLoading = false,
                termsAccepted = false,
                error = null,
            )
        }
    }

    private fun fetchSuggestions(query: String) {
        if (query.trim().length < 2) {
            _state.update { it.copy(suggestions = emptyList()) }
            return
        }
        val currentToken = token ?: return
        suggestionsJob?.cancel()
        suggestionsJob = viewModelScope.launch {
            delay(250)
            deliveryRepository.getSuggestions(currentToken, query.trim(), lastLat, lastLng)
                .onSuccess { items -> _state.update { it.copy(suggestions = items) } }
        }
    }

    private fun startStatusPolling() {
        if (pollingJob?.isActive == true) return
        pollingJob = viewModelScope.launch {
            while (isActive) {
                val delivery = _state.value.currentDelivery
                if (delivery == null || delivery.status !in ACTIVE_STATUSES) break
                delay(STATUS_REFRESH_INTERVAL_MS)
                if (_state.value.currentDelivery?.id == delivery.id) {
                    refreshDeliveriesAndWait()
                }
            }
        }
    }

    private suspend fun refreshDeliveriesAndWait() {
        val currentToken = token ?: return
        _state.update { it.copy(refreshing = true, refreshError = null) }
        deliveryRepository.getDeliveries(currentToken)
            .onSuccess { deliveries ->
                _state.update { current ->
                    val existingId = current.currentDelivery?.id
                    current.copy(
                        refreshing = false,
                        history = deliveries,
                        currentDelivery = deliveries.firstOrNull { it.id == existingId }
                            ?: current.currentDelivery,
                    )
                }
            }
            .onFailure {
                _state.update {
                    it.copy(
                        refreshing = false,
                        refreshError = "Couldn't refresh delivery status. Check your connection.",
                    )
                }
            }
    }

    private fun requireDeliveryToken(verified: Boolean): String? {
        val currentToken = token
        if (currentToken == null) {
            _state.update { it.copy(error = "Sign in to request a delivery.") }
            return null
        }
        if (!verified) {
            _state.update { it.copy(error = "Verify your email before requesting a delivery.") }
            return null
        }
        return currentToken
    }

    private fun parcel(current: DeliveryUiState, weight: Double) = DeliveryParcelDto(
        category = current.parcelCategory,
        weightKg = weight,
        notes = current.parcelNotes.trim(),
    )

    private fun pickupQuery(value: String): String {
        if (!value.startsWith("Current location")) return value.trim()
        val location = _state.value.pickup
        val match = CURRENT_LOCATION_PATTERN.matchEntire(location) ?: return value.trim()
        return "${match.groupValues[1]},${match.groupValues[2]}"
    }

    companion object {
        private const val STATUS_REFRESH_INTERVAL_MS = 15_000L
        private val ACTIVE_STATUSES = setOf("pending", "accepted", "picked_up")
        private val CURRENT_LOCATION_PATTERN =
            Regex("Current location \\((-?\\d+(?:\\.\\d+)?), (-?\\d+(?:\\.\\d+)?)\\)")
    }
}

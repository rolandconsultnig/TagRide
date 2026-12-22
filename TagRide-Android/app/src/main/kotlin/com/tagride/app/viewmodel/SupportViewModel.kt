package com.tagride.app.viewmodel

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.tagride.app.data.remote.SupportTicketDto
import com.tagride.app.data.repository.AuthRepository
import com.tagride.app.data.repository.RideRepository
import com.tagride.app.util.apiErrorMessage
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class SupportUiState(
    val tickets: List<SupportTicketDto> = emptyList(),
    val loading: Boolean = false,
    val submitting: Boolean = false,
    val error: String? = null,
    val message: String? = null,
    val submitted: Boolean = false,
)

class SupportViewModel(
    private val authRepository: AuthRepository,
    private val rideRepository: RideRepository,
) : ViewModel() {
    private val _state = MutableStateFlow(SupportUiState())
    val state: StateFlow<SupportUiState> = _state.asStateFlow()

    private var token: String? = null

    init {
        viewModelScope.launch {
            token = authRepository.session()?.token
            refresh()
        }
    }

    fun refresh() {
        val currentToken = token ?: return
        viewModelScope.launch {
            _state.update { it.copy(loading = true) }
            rideRepository.getMyTickets(currentToken)
                .onSuccess { tickets ->
                    _state.update { it.copy(loading = false, tickets = tickets) }
                }
                .onFailure { error ->
                    _state.update { it.copy(loading = false, error = apiErrorMessage(error)) }
                }
        }
    }

    fun submit(
        category: String,
        subject: String,
        message: String,
        relatedRideId: String? = null,
        relatedDeliveryId: String? = null,
    ) {
        if (_state.value.submitting) return
        val validationError = when {
            subject.trim().length < 3 -> "Give your request a short subject."
            message.trim().length < 10 -> "Describe the issue in at least 10 characters."
            else -> null
        }
        if (validationError != null) {
            _state.update { it.copy(error = validationError) }
            return
        }
        val currentToken = token ?: return
        viewModelScope.launch {
            _state.update { it.copy(submitting = true, error = null, message = null) }
            rideRepository.createSupportTicket(
                currentToken,
                category,
                subject.trim(),
                message.trim(),
                relatedRideId,
                relatedDeliveryId,
            )
                .onSuccess { msg ->
                    _state.update {
                        it.copy(submitting = false, submitted = true, message = msg)
                    }
                    refresh()
                }
                .onFailure { error ->
                    _state.update { it.copy(submitting = false, error = apiErrorMessage(error)) }
                }
        }
    }

    fun clearSubmitted() {
        _state.update { it.copy(submitted = false) }
    }

    fun clearError() {
        _state.update { it.copy(error = null) }
    }

    fun clearMessage() {
        _state.update { it.copy(message = null) }
    }
}

package com.tagride.app.viewmodel

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.tagride.app.BuildConfig
import com.tagride.app.data.local.Session
import com.tagride.app.data.repository.AuthRepository
import com.tagride.app.util.PASSWORD_POLICY_MESSAGE
import com.tagride.app.util.apiErrorMessage
import com.tagride.app.util.isSupportedPhoneNumber
import com.tagride.app.util.isValidPassword
import com.tagride.app.util.normalizeSupportedPhoneNumber
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class AuthUiState(
    val initialized: Boolean = false,
    val loading: Boolean = false,
    val error: String? = null,
    val session: Session? = null,
    val isDriverMode: Boolean = BuildConfig.APP_ROLE == "driver",
    val phoneChallengeId: String? = null,
    val phoneChallengePhone: String? = null,
    val phoneVerificationToken: String? = null,
    val phoneVerificationMessage: String? = null,
    val resendCountdownSeconds: Int = 0,
)

class AuthViewModel(
    private val authRepository: AuthRepository,
) : ViewModel() {
    private val isDriverApp = BuildConfig.APP_ROLE == "driver"
    private val userType = if (isDriverApp) "driver" else "user"
    private val _state = MutableStateFlow(AuthUiState())
    val state: StateFlow<AuthUiState> = _state.asStateFlow()
    private var resendTimerJob: Job? = null

    init {
        viewModelScope.launch {
            val session = authRepository.session()
            _state.update {
                it.copy(
                    initialized = true,
                    session = session?.takeIf { session.isDriver == isDriverApp },
                    isDriverMode = isDriverApp,
                )
            }
        }
    }

    fun toggleRole(isDriver: Boolean) {
        if (isDriver != isDriverApp) return
        _state.update { it.copy(isDriverMode = isDriver, error = null) }
    }

    fun login(email: String, password: String, isDriver: Boolean = isDriverApp) {
        if (_state.value.loading) return
        if (email.isBlank() || password.isBlank()) {
            _state.update { it.copy(error = "Enter your phone number or email and password.") }
            return
        }
        viewModelScope.launch {
            _state.update { it.copy(loading = true, error = null) }
            val result = if (isDriverApp) {
                authRepository.loginDriver(email, password)
            } else {
                authRepository.login(email, password)
            }
            result
                .onSuccess { session ->
                    if (session.isDriver != isDriverApp) {
                        _state.update {
                            it.copy(loading = false, error = "This account belongs in the other TagRide app.")
                        }
                    } else {
                        _state.update { it.copy(loading = false, session = session, error = null) }
                    }
                }
                .onFailure { error ->
                    _state.update { it.copy(loading = false, error = apiErrorMessage(error)) }
                }
        }
    }

    fun requestPhoneCode(phone: String, email: String = "", channel: String = "sms") {
        if (_state.value.loading || _state.value.resendCountdownSeconds > 0) return
        if (!isSupportedPhoneNumber(phone.trim())) {
            _state.update { it.copy(error = "Enter a valid Nigerian phone number.") }
            return
        }
        val cleanEmail = email.trim()
        if (channel == "email" && (!cleanEmail.contains("@") || !cleanEmail.contains("."))) {
            _state.update {
                it.copy(error = "Enter a valid email address above to receive your OTP by email.")
            }
            return
        }
        viewModelScope.launch {
            _state.update { it.copy(loading = true, error = null, phoneVerificationMessage = null) }
            authRepository.startPhoneVerification(phone, userType, cleanEmail, channel)
                .onSuccess { challenge ->
                    val cooldown = challenge.resendAfterSeconds.coerceAtLeast(15)
                    _state.update {
                        it.copy(
                            loading = false,
                            phoneChallengeId = challenge.challengeId,
                            phoneChallengePhone = challenge.phone,
                            phoneVerificationToken = null,
                            phoneVerificationMessage = if (challenge.channel == "email") {
                                "A 6-digit code was sent to ${cleanEmail.ifBlank { "your email" }} (valid 10 mins)."
                            } else {
                                "A 6-digit SMS code was sent to your phone (valid 10 mins)."
                            },
                            resendCountdownSeconds = cooldown,
                        )
                    }
                    startResendCountdown(cooldown)
                }
                .onFailure { error ->
                    _state.update { it.copy(loading = false, error = apiErrorMessage(error)) }
                }
        }
    }

    private fun startResendCountdown(seconds: Int) {
        resendTimerJob?.cancel()
        resendTimerJob = viewModelScope.launch {
            var remaining = seconds
            while (remaining > 0) {
                delay(1_000L)
                remaining -= 1
                _state.update { it.copy(resendCountdownSeconds = remaining) }
            }
        }
    }

    fun verifyPhoneCode(otp: String) {
        val current = _state.value
        if (current.loading) return
        val challengeId = current.phoneChallengeId
        val phone = current.phoneChallengePhone
        if (challengeId == null || phone == null) {
            _state.update { it.copy(error = "Request a verification code first.") }
            return
        }
        if (!Regex("^\\d{6}$").matches(otp)) {
            _state.update { it.copy(error = "Enter the 6-digit code from your SMS.") }
            return
        }
        viewModelScope.launch {
            _state.update { it.copy(loading = true, error = null, phoneVerificationMessage = null) }
            authRepository.verifyPhone(challengeId, phone, userType, otp)
                .onSuccess { verification ->
                    _state.update {
                        it.copy(
                            loading = false,
                            phoneVerificationToken = verification.phoneVerificationToken,
                            phoneChallengePhone = verification.phone,
                            phoneVerificationMessage = "Phone number verified.",
                        )
                    }
                }
                .onFailure { error ->
                    _state.update { it.copy(loading = false, error = apiErrorMessage(error)) }
                }
        }
    }

    fun resetPhoneVerification() {
        resendTimerJob?.cancel()
        _state.update {
            it.copy(
                phoneChallengeId = null,
                phoneChallengePhone = null,
                phoneVerificationToken = null,
                phoneVerificationMessage = null,
                resendCountdownSeconds = 0,
                error = null,
            )
        }
    }

    fun register(
        firstname: String,
        lastname: String,
        email: String,
        phone: String,
        password: String,
        phoneVerificationToken: String,
    ) {
        if (isDriverApp) {
            _state.update { it.copy(error = "Use TagRide Driver to register a driver account.") }
            return
        }
        val validationError = validateBasicFields(
            firstname, lastname, email, phone, password, requireLastName = false,
        ) ?: verifiedTokenError(phone, phoneVerificationToken)
        if (validationError != null) {
            _state.update { it.copy(error = validationError) }
            return
        }

        viewModelScope.launch {
            _state.update { it.copy(loading = true, error = null) }
            authRepository.register(firstname, lastname, email, phone, password, phoneVerificationToken)
                .onSuccess { session ->
                    _state.update { it.copy(loading = false, session = session, error = null) }
                }
                .onFailure { error ->
                    _state.update { it.copy(loading = false, error = apiErrorMessage(error)) }
                }
        }
    }

    fun registerDriver(
        firstname: String,
        lastname: String,
        email: String,
        phone: String,
        password: String,
        vehicleColor: String,
        vehiclePlate: String,
        vehicleCapacity: Int,
        vehicleType: String,
        phoneVerificationToken: String,
        vehicleMakeModel: String = "",
    ) {
        if (!isDriverApp) {
            _state.update { it.copy(error = "Use TagRide Passenger to register a passenger account.") }
            return
        }
        val validationError = validateBasicFields(firstname, lastname, email, phone, password)
            ?: verifiedTokenError(phone, phoneVerificationToken)
            ?: when {
                vehicleColor.isBlank() -> "Vehicle color is required."
                vehiclePlate.isBlank() -> "License plate number is required."
                vehicleCapacity < 1 -> "Capacity must be at least 1."
                vehicleType.isBlank() -> "Vehicle type is required."
                else -> null
            }
        if (validationError != null) {
            _state.update { it.copy(error = validationError) }
            return
        }

        viewModelScope.launch {
            _state.update { it.copy(loading = true, error = null) }
            authRepository.registerDriver(
                firstname = firstname,
                lastname = lastname,
                email = email,
                phone = phone,
                password = password,
                vehicleColor = vehicleColor,
                vehiclePlate = vehiclePlate,
                vehicleCapacity = vehicleCapacity,
                vehicleType = vehicleType,
                phoneVerificationToken = phoneVerificationToken,
                vehicleMakeModel = vehicleMakeModel,
            )
                .onSuccess { session ->
                    _state.update { it.copy(loading = false, session = session, error = null) }
                }
                .onFailure { error ->
                    _state.update { it.copy(loading = false, error = apiErrorMessage(error)) }
                }
        }
    }

    private fun verifiedTokenError(phone: String, token: String): String? {
        val current = _state.value
        return when {
            token.isBlank() || current.phoneVerificationToken != token ->
                "Verify your phone number before creating your account."
            current.phoneChallengePhone != normalizeSupportedPhoneNumber(phone) ->
                "Your phone number changed. Verify the new number before continuing."
            else -> null
        }
    }

    private fun validateBasicFields(
        firstname: String,
        lastname: String,
        email: String,
        phone: String,
        password: String,
        requireLastName: Boolean = true,
    ): String? {
        val trimmedEmail = email.trim()
        return when {
            firstname.trim().length < 2 -> "First name must be at least 2 characters."
            requireLastName && lastname.trim().length < 2 -> "Last name must be at least 2 characters."
            trimmedEmail.isNotEmpty() && (!trimmedEmail.contains("@") || !trimmedEmail.contains(".")) ->
                "Enter a valid email address or leave it blank."
            !isSupportedPhoneNumber(phone.trim()) -> "Enter a valid Nigerian phone number."
            !isValidPassword(password) -> PASSWORD_POLICY_MESSAGE
            else -> null
        }
    }

    fun clearError() {
        _state.update { it.copy(error = null) }
    }

    fun signedOut() {
        _state.update {
            AuthUiState(initialized = true, isDriverMode = isDriverApp)
        }
    }
}

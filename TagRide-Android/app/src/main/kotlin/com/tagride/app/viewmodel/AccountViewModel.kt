package com.tagride.app.viewmodel

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.tagride.app.data.local.Session
import com.tagride.app.data.remote.DriverDocumentDto
import com.tagride.app.data.remote.SubmitDocumentDto
import com.tagride.app.data.remote.VehicleDto
import com.tagride.app.data.repository.AuthRepository
import com.tagride.app.util.PASSWORD_POLICY_MESSAGE
import com.tagride.app.util.apiErrorMessage
import com.tagride.app.util.isSupportedPhoneNumber
import com.tagride.app.util.isValidPassword
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class AccountUiState(
    val session: Session? = null,
    val loading: Boolean = false,
    val error: String? = null,
    val message: String? = null,
    val resetEmailSent: Boolean = false,
    val passwordResetDone: Boolean = false,
    val verificationEmailSent: Boolean = false,
    val emailVerified: Boolean = false,
    val profileSaved: Boolean = false,
    val documents: Map<String, DriverDocumentDto> = emptyMap(),
    val documentStatus: String = "not_submitted",
    val documentsLoading: Boolean = false,
)

class AccountViewModel(
    private val authRepository: AuthRepository,
) : ViewModel() {
    private val _state = MutableStateFlow(AccountUiState())
    val state: StateFlow<AccountUiState> = _state.asStateFlow()

    init {
        viewModelScope.launch {
            val session = authRepository.session()
            _state.update {
                it.copy(
                    session = session,
                    emailVerified = session?.user?.emailVerified == true,
                )
            }
        }
    }

    fun requestPasswordReset(email: String, userType: String) {
        if (_state.value.loading) return
        if (!email.contains("@") || !email.contains(".")) {
            _state.update { it.copy(error = "Enter a valid email address.") }
            return
        }
        viewModelScope.launch {
            _state.update { it.copy(loading = true, error = null, message = null) }
            authRepository.forgotPassword(email, userType)
                .onSuccess { msg ->
                    _state.update {
                        it.copy(loading = false, resetEmailSent = true, message = msg)
                    }
                }
                .onFailure { error ->
                    _state.update { it.copy(loading = false, error = apiErrorMessage(error)) }
                }
        }
    }

    fun resetPassword(token: String, password: String, confirm: String, userType: String) {
        if (_state.value.loading) return
        val validationError = when {
            token.isBlank() -> "Paste the reset token from your email."
            !isValidPassword(password) -> PASSWORD_POLICY_MESSAGE
            password != confirm -> "Passwords do not match."
            else -> null
        }
        if (validationError != null) {
            _state.update { it.copy(error = validationError) }
            return
        }
        viewModelScope.launch {
            _state.update { it.copy(loading = true, error = null, message = null) }
            authRepository.resetPassword(token, password, userType)
                .onSuccess { msg ->
                    _state.update {
                        it.copy(loading = false, passwordResetDone = true, message = msg)
                    }
                }
                .onFailure { error ->
                    _state.update { it.copy(loading = false, error = apiErrorMessage(error)) }
                }
        }
    }

    fun sendVerificationEmail() {
        if (_state.value.loading) return
        viewModelScope.launch {
            _state.update { it.copy(loading = true, error = null, message = null) }
            authRepository.sendVerificationEmail()
                .onSuccess { msg ->
                    _state.update {
                        it.copy(loading = false, verificationEmailSent = true, message = msg)
                    }
                }
                .onFailure { error ->
                    _state.update { it.copy(loading = false, error = apiErrorMessage(error)) }
                }
        }
    }

    fun verifyEmail(token: String) {
        if (_state.value.loading) return
        if (token.isBlank()) {
            _state.update { it.copy(error = "Paste the verification token from your email.") }
            return
        }
        val userType = if (_state.value.session?.isDriver == true) "driver" else "user"
        viewModelScope.launch {
            _state.update { it.copy(loading = true, error = null, message = null) }
            authRepository.verifyEmail(token, userType)
                .onSuccess { msg ->
                    // Refresh the stored profile so emailVerified flips to true.
                    if (userType == "driver") authRepository.refreshDriverProfile()
                    else authRepository.refreshProfile()
                    _state.update {
                        it.copy(
                            loading = false,
                            emailVerified = true,
                            message = msg,
                            session = authRepository.session(),
                        )
                    }
                }
                .onFailure { error ->
                    _state.update { it.copy(loading = false, error = apiErrorMessage(error)) }
                }
        }
    }

    fun saveProfile(firstname: String, lastname: String, phone: String) {
        saveProfileInternal(firstname, lastname, phone, vehicle = null)
    }

    fun saveDriverProfile(
        firstname: String,
        lastname: String,
        phone: String,
        vehicleColor: String,
        vehiclePlate: String,
        vehicleCapacity: Int,
        vehicleType: String,
        vehicleMakeModel: String = "",
    ) {
        val validationError = when {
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
        val parts = vehicleMakeModel.trim().split(Regex("\\s+"), limit = 2)
        val make = parts.firstOrNull().orEmpty()
        val model = parts.getOrNull(1).orEmpty()
        saveProfileInternal(
            firstname,
            lastname,
            phone,
            vehicle = VehicleDto(
                color = vehicleColor.trim(),
                number = vehiclePlate.trim().uppercase(),
                capacity = vehicleCapacity,
                type = vehicleType,
                make = make,
                model = model,
            ),
        )
    }

    private fun saveProfileInternal(
        firstname: String,
        lastname: String,
        phone: String,
        vehicle: VehicleDto?,
    ) {
        if (_state.value.loading) return
        val isDriver = _state.value.session?.isDriver == true
        val validationError = when {
            firstname.trim().length < 2 -> "First name must be at least 2 characters."
            lastname.trim().length < 2 -> "Last name must be at least 2 characters."
            !isSupportedPhoneNumber(phone.trim()) -> "Phone number must contain 10 or 11 digits."
            else -> null
        }
        if (validationError != null) {
            _state.update { it.copy(error = validationError) }
            return
        }

        viewModelScope.launch {
            _state.update { it.copy(loading = true, error = null, message = null) }
            val result = if (isDriver) {
                authRepository.updateDriverProfile(firstname, lastname, phone, vehicle)
            } else {
                authRepository.updateProfile(firstname, lastname, phone)
            }
            result
                .onSuccess {
                    _state.update {
                        it.copy(
                            loading = false,
                            profileSaved = true,
                            message = "Profile updated successfully",
                            session = authRepository.session(),
                        )
                    }
                }
                .onFailure { error ->
                    _state.update { it.copy(loading = false, error = apiErrorMessage(error)) }
                }
        }
    }

    fun loadDocuments() {
        if (_state.value.session?.isDriver != true) return
        viewModelScope.launch {
            _state.update { it.copy(documentsLoading = true) }
            authRepository.getDocumentStatus()
                .onSuccess { response ->
                    _state.update {
                        it.copy(
                            documentsLoading = false,
                            documents = response.documents,
                            documentStatus = response.documentStatus,
                        )
                    }
                }
                .onFailure { error ->
                    _state.update {
                        it.copy(documentsLoading = false, error = apiErrorMessage(error))
                    }
                }
        }
    }

    fun submitDocument(type: String, imageDataUrl: String) {
        if (_state.value.loading) return
        viewModelScope.launch {
            _state.update { it.copy(loading = true, error = null, message = null) }
            authRepository.submitDocuments(mapOf(type to SubmitDocumentDto(imageDataUrl)))
                .onSuccess { response ->
                    _state.update {
                        it.copy(
                            loading = false,
                            documents = response.documents,
                            documentStatus = response.documentStatus,
                            message = "Document submitted for review",
                        )
                    }
                }
                .onFailure { error ->
                    _state.update { it.copy(loading = false, error = apiErrorMessage(error)) }
                }
        }
    }

    fun saveBankDetails(bankName: String, accountNumber: String, accountName: String) {
        if (_state.value.loading) return
        val validationError = when {
            bankName.trim().length < 2 -> "Bank name is required."
            !accountNumber.trim().all(Char::isDigit) ||
                accountNumber.trim().length !in 6..20 -> "Account number must be 6-20 digits."
            accountName.trim().length < 2 -> "Account name is required."
            else -> null
        }
        if (validationError != null) {
            _state.update { it.copy(error = validationError) }
            return
        }
        viewModelScope.launch {
            _state.update { it.copy(loading = true, error = null, message = null) }
            authRepository.updateBankDetails(bankName, accountNumber, accountName)
                .onSuccess {
                    authRepository.refreshDriverProfile()
                    _state.update {
                        it.copy(
                            loading = false,
                            message = "Bank details saved",
                            session = authRepository.session(),
                        )
                    }
                }
                .onFailure { error ->
                    _state.update { it.copy(loading = false, error = apiErrorMessage(error)) }
                }
        }
    }

    fun clearError() {
        _state.update { it.copy(error = null) }
    }

    fun clearMessage() {
        _state.update { it.copy(message = null) }
    }
}

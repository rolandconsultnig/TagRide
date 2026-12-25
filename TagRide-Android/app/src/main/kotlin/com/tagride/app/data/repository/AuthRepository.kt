package com.tagride.app.data.repository

import com.tagride.app.data.local.Session
import com.tagride.app.data.local.SessionStore
import com.tagride.app.data.remote.BankDetailsDto
import com.tagride.app.data.remote.DocumentsStatusResponse
import com.tagride.app.data.remote.DriverDto
import com.tagride.app.data.remote.DriverRegisterRequest
import com.tagride.app.data.remote.DriverUpdateData
import com.tagride.app.data.remote.DriverUpdateRequest
import com.tagride.app.data.remote.EmailVerificationRequest
import com.tagride.app.data.remote.ForgotPasswordRequest
import com.tagride.app.data.remote.FullnameDto
import com.tagride.app.data.remote.LoginRequest
import com.tagride.app.data.remote.PhoneVerificationCheckRequest
import com.tagride.app.data.remote.PhoneVerificationStartRequest
import com.tagride.app.data.remote.RegisterRequest
import com.tagride.app.data.remote.ResetPasswordRequest
import com.tagride.app.data.remote.SavedPlaceDto
import com.tagride.app.data.remote.SavedPlacesRequest
import com.tagride.app.data.remote.SubmitDocumentDto
import com.tagride.app.data.remote.SubmitDocumentsRequest
import com.tagride.app.data.remote.TagRideApi
import com.tagride.app.data.remote.UpdateProfileRequest
import com.tagride.app.data.remote.UserDto
import com.tagride.app.data.remote.VehicleDto
import com.tagride.app.util.apiCall

class AuthRepository(
    private val api: TagRideApi,
    private val store: SessionStore,
) {
    suspend fun session(): Session? = store.current()

    suspend fun login(email: String, password: String): Result<Session> = apiCall {
        val response = api.login(LoginRequest(email.trim(), password))
        val session = Session(token = response.token, user = response.user, role = "user")
        store.save(response.token, response.user)
        session
    }

    suspend fun loginDriver(email: String, password: String): Result<Session> = apiCall {
        val response = api.driverLogin(LoginRequest(email.trim(), password))
        val session = Session(token = response.token, driver = response.driver, role = "driver")
        store.saveDriver(response.token, response.driver)
        session
    }

    suspend fun startPhoneVerification(
        phone: String,
        userType: String,
        email: String? = null,
        channel: String = "sms",
    ) = apiCall {
        api.startPhoneVerification(
            PhoneVerificationStartRequest(
                phone = phone.trim(),
                userType = userType,
                email = email?.trim()?.takeIf { it.isNotBlank() },
                channel = channel,
            ),
        )
    }

    suspend fun verifyPhone(challengeId: String, phone: String, userType: String, otp: String) = apiCall {
        api.verifyPhone(PhoneVerificationCheckRequest(challengeId, phone.trim(), userType, otp.trim()))
    }

    suspend fun register(
        firstname: String,
        lastname: String,
        email: String,
        phone: String,
        password: String,
        phoneVerificationToken: String,
    ): Result<Session> = apiCall {
        val response = api.register(
            RegisterRequest(
                fullname = FullnameDto(firstname.trim(), lastname.trim()),
                email = email.trim().takeIf { it.isNotBlank() },
                password = password,
                phone = phone.trim(),
                phoneVerificationToken = phoneVerificationToken,
            ),
        )
        val session = Session(token = response.token, user = response.user, role = "user")
        store.save(response.token, response.user)
        session
    }

    suspend fun registerDriver(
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
    ): Result<Session> = apiCall {
        val parts = vehicleMakeModel.trim().split(Regex("\\s+"), limit = 2)
        val response = api.driverRegister(
            DriverRegisterRequest(
                fullname = FullnameDto(firstname.trim(), lastname.trim()),
                email = email.trim().takeIf { it.isNotBlank() },
                password = password,
                phone = phone.trim(),
                phoneVerificationToken = phoneVerificationToken,
                vehicle = VehicleDto(
                    color = vehicleColor.trim(),
                    number = vehiclePlate.trim().uppercase(),
                    capacity = vehicleCapacity,
                    type = vehicleType,
                    make = parts.firstOrNull().orEmpty(),
                    model = parts.getOrNull(1).orEmpty(),
                ),
            ),
        )
        val session = Session(token = response.token, driver = response.driver, role = "driver")
        store.saveDriver(response.token, response.driver)
        session
    }

    suspend fun refreshProfile(): Result<UserDto> = apiCall {
        val token = store.current()?.token ?: error("You are not signed in.")
        val user = api.profile(token).user
        store.updateUser(user)
        user
    }

    suspend fun refreshDriverProfile(): Result<DriverDto> = apiCall {
        val token = store.current()?.token ?: error("You are not signed in.")
        val driver = api.driverProfile(token).driver
        store.updateDriver(driver)
        driver
    }

    suspend fun updateProfile(
        firstname: String,
        lastname: String,
        phone: String,
    ): Result<UserDto> = apiCall {
        val token = store.current()?.token ?: error("You are not signed in.")
        val user = api.updateProfile(
            token,
            UpdateProfileRequest(FullnameDto(firstname.trim(), lastname.trim()), phone.trim()),
        ).user
        store.updateUser(user)
        user
    }

    suspend fun updateDriverProfile(
        firstname: String,
        lastname: String,
        phone: String,
        vehicle: VehicleDto? = null,
    ): Result<DriverDto> = apiCall {
        val token = store.current()?.token ?: error("You are not signed in.")
        val driver = api.updateDriverProfile(
            token,
            DriverUpdateRequest(
                DriverUpdateData(
                    fullname = FullnameDto(firstname.trim(), lastname.trim()),
                    phone = phone.trim(),
                    vehicle = vehicle,
                ),
            ),
        ).driver
        store.updateDriver(driver)
        driver
    }

    /** userType is "user" or "driver"; the server answers with a generic message either way. */
    suspend fun forgotPassword(email: String, userType: String): Result<String> = apiCall {
        api.forgotPassword(userType, ForgotPasswordRequest(email.trim())).message
            ?: "If an account with that email exists, a password reset link has been sent"
    }

    suspend fun resetPassword(token: String, password: String, userType: String): Result<String> =
        apiCall {
            api.resetPassword(userType, ResetPasswordRequest(token.trim(), password)).message
                ?: "Password updated successfully"
        }

    suspend fun verifyEmail(token: String, userType: String): Result<String> = apiCall {
        api.verifyEmail(userType, EmailVerificationRequest(token.trim())).message
            ?: "Email verified successfully"
    }

    /** Sends a fresh verification email to the currently signed-in account. */
    suspend fun sendVerificationEmail(): Result<String> = apiCall {
        val session = store.current() ?: error("You are not signed in.")
        val userType = if (session.isDriver) "driver" else "user"
        api.sendVerificationEmail(session.token, userType).message
            ?: "Verification email sent"
    }

    suspend fun submitDocuments(
        documents: Map<String, SubmitDocumentDto>,
    ): Result<DocumentsStatusResponse> = apiCall {
        val token = store.current()?.token ?: error("You are not signed in.")
        api.submitDocuments(token, SubmitDocumentsRequest(documents))
    }

    suspend fun getDocumentStatus(): Result<DocumentsStatusResponse> = apiCall {
        val token = store.current()?.token ?: error("You are not signed in.")
        api.getDocumentStatus(token)
    }

    suspend fun updateSavedPlaces(places: List<SavedPlaceDto>): Result<List<SavedPlaceDto>> =
        apiCall {
            val token = store.current()?.token ?: error("You are not signed in.")
            val updated = api.updateSavedPlaces(token, SavedPlacesRequest(places)).savedPlaces
            store.current()?.user?.let { user ->
                store.updateUser(user.copy(savedPlaces = updated))
            }
            updated
        }

    suspend fun updateBankDetails(
        bankName: String,
        accountNumber: String,
        accountName: String,
    ): Result<BankDetailsDto> = apiCall {
        val token = store.current()?.token ?: error("You are not signed in.")
        api.updateBankDetails(
            token,
            BankDetailsDto(
                bankName = bankName.trim(),
                accountNumber = accountNumber.trim(),
                accountName = accountName.trim(),
            ),
        ).bankDetails
    }

    suspend fun logout() {
        val session = store.current()
        if (session != null) {
            runCatching {
                if (session.isDriver) api.driverLogout(session.token) else api.logout(session.token)
            }
        }
        store.clear()
    }
}

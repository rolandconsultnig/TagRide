package com.tagride.app.data.remote

import com.google.gson.Gson
import com.google.gson.JsonParser
import com.tagride.app.util.ApiException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.HttpUrl
import okhttp3.HttpUrl.Companion.toHttpUrl
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody
import okhttp3.RequestBody.Companion.toRequestBody

class TagRideApi(
    private val client: OkHttpClient,
    private val gson: Gson,
    private val baseUrl: String,
) {
    suspend fun login(body: LoginRequest): AuthResponse =
        post("user/login", body, AuthResponse::class.java)

    suspend fun register(body: RegisterRequest): AuthResponse =
        post("user/register", body, AuthResponse::class.java)

    suspend fun startPhoneVerification(
        body: PhoneVerificationStartRequest,
    ): PhoneVerificationStartResponse =
        post("phone-verification/start", body, PhoneVerificationStartResponse::class.java)

    suspend fun verifyPhone(
        body: PhoneVerificationCheckRequest,
    ): PhoneVerificationCheckResponse =
        post("phone-verification/verify", body, PhoneVerificationCheckResponse::class.java)

    suspend fun profile(token: String): ProfileResponse =
        get("user/profile", ProfileResponse::class.java, token)

    suspend fun updateProfile(token: String, body: UpdateProfileRequest): UpdateProfileResponse =
        patch("user/update", body, UpdateProfileResponse::class.java, token)

    suspend fun updateDriverProfile(token: String, body: DriverUpdateRequest): DriverUpdateResponse =
        patch("driver/update", body, DriverUpdateResponse::class.java, token)

    /** Sends a password-reset email. userType is "user" or "driver". */
    suspend fun forgotPassword(userType: String, body: ForgotPasswordRequest): MessageResponse =
        post("mail/$userType/reset-password", body, MessageResponse::class.java)

    /** Completes a password reset with the token from the reset email. */
    suspend fun resetPassword(userType: String, body: ResetPasswordRequest): MessageResponse =
        post("$userType/reset-password", body, MessageResponse::class.java)

    /** Verifies an account email with the token from the verification email. */
    suspend fun verifyEmail(userType: String, body: EmailVerificationRequest): MessageResponse =
        post("$userType/verify-email", body, MessageResponse::class.java)

    /** Sends a fresh verification email to the signed-in account. */
    suspend fun sendVerificationEmail(token: String, userType: String): MessageResponse =
        get("mail/verify-$userType-email", MessageResponse::class.java, token)

    suspend fun logout(token: String): MessageResponse =
        post("user/logout", emptyMap<String, String>(), MessageResponse::class.java, token)

    suspend fun driverLogout(token: String): MessageResponse =
        post("driver/logout", emptyMap<String, String>(), MessageResponse::class.java, token)

    suspend fun getFare(token: String, pickup: String, destination: String): FareResponse =
        get(
            path = "ride/get-fare",
            type = FareResponse::class.java,
            token = token,
            query = mapOf("pickup" to pickup, "destination" to destination),
        )

    suspend fun getDeliveryQuote(token: String, body: DeliveryQuoteRequest): DeliveryQuoteResponse =
        post("delivery/quote", body, DeliveryQuoteResponse::class.java, token)

    suspend fun createDelivery(
        token: String,
        idempotencyKey: String,
        body: DeliveryRequestDto,
    ): DeliveryBookingResponse =
        post(
            "delivery/create",
            body,
            DeliveryBookingResponse::class.java,
            token,
            mapOf("Idempotency-Key" to idempotencyKey),
        )

    suspend fun getDeliveries(token: String): DeliveryHistoryResponse =
        get("delivery/mine", DeliveryHistoryResponse::class.java, token)

    suspend fun retryDeliveryDispatch(token: String, deliveryId: String): DeliveryDispatchResponse =
        post(
            "delivery/$deliveryId/dispatch",
            emptyMap<String, String>(),
            DeliveryDispatchResponse::class.java,
            token,
        )

    suspend fun cancelDelivery(token: String, deliveryId: String): DeliveryBookingResponse =
        post(
            "delivery/$deliveryId/cancel",
            emptyMap<String, String>(),
            DeliveryBookingResponse::class.java,
            token,
        )

    // Courier-side bike parcel delivery lifecycle endpoints
    suspend fun acceptDelivery(token: String, deliveryId: String): DeliveryBookingResponse =
        post("delivery/$deliveryId/accept", emptyMap<String, String>(), DeliveryBookingResponse::class.java, token)

    suspend fun declineDelivery(token: String, deliveryId: String): MessageResponse =
        post("delivery/$deliveryId/decline", emptyMap<String, String>(), MessageResponse::class.java, token)

    suspend fun pickupDelivery(token: String, deliveryId: String, pickupCode: String): DeliveryBookingResponse =
        post("delivery/$deliveryId/pickup", mapOf("code" to pickupCode), DeliveryBookingResponse::class.java, token)

    suspend fun completeDelivery(token: String, deliveryId: String, recipientCode: String): DeliveryBookingResponse =
        post("delivery/$deliveryId/complete", mapOf("code" to recipientCode), DeliveryBookingResponse::class.java, token)

    suspend fun failDelivery(token: String, deliveryId: String, reason: String): DeliveryBookingResponse =
        post("delivery/$deliveryId/fail", mapOf("reason" to reason), DeliveryBookingResponse::class.java, token)

    suspend fun createRide(token: String, body: CreateRideRequest): RideDto =
        post("ride/create", body, RideDto::class.java, token)

    suspend fun cancelRide(token: String, body: CancelRideRequest): RideDto =
        post("ride/cancel", body, RideDto::class.java, token)

    suspend fun getSuggestions(
        token: String,
        input: String,
        lat: Double? = null,
        lng: Double? = null,
    ): List<String> {
        val params = buildMap {
            put("input", input)
            if (lat != null && lng != null) {
                put("lat", lat.toString())
                put("lng", lng.toString())
            }
        }
        return get(
            path = "map/get-suggestions",
            type = Array<String>::class.java,
            token = token,
            query = params,
        ).toList()
    }

    suspend fun reverseGeocode(
        token: String,
        lat: Double,
        lng: Double,
    ): ReverseGeocodeResponse =
        get(
            path = "map/reverse-geocode",
            type = ReverseGeocodeResponse::class.java,
            token = token,
            query = mapOf("lat" to lat.toString(), "lng" to lng.toString()),
        )

    suspend fun getChatDetails(token: String, rideId: String): ChatDetailsResponse =
        get("ride/chat-details/$rideId", ChatDetailsResponse::class.java, token)

    suspend fun sendChatMessage(token: String, body: SendChatMessageRequest): SendChatMessageResponse =
        post("ride/chat-message", body, SendChatMessageResponse::class.java, token)

    suspend fun driverLogin(body: LoginRequest): DriverAuthResponse =
        post("driver/login", body, DriverAuthResponse::class.java)

    suspend fun driverRegister(body: DriverRegisterRequest): DriverAuthResponse =
        post("driver/register", body, DriverAuthResponse::class.java)

    suspend fun driverProfile(token: String): DriverProfileResponse =
        get("driver/profile", DriverProfileResponse::class.java, token)

    suspend fun confirmRide(token: String, body: ConfirmRideRequest): RideDto =
        post("ride/confirm", body, RideDto::class.java, token)

    suspend fun declineRide(token: String, body: DeclineRideRequest): DeclineRideResponse =
        post("ride/decline", body, DeclineRideResponse::class.java, token)

    suspend fun respondLongPickupFee(
        token: String,
        body: LongPickupResponseRequest,
    ): LongPickupResponseDto =
        post("ride/long-pickup-response", body, LongPickupResponseDto::class.java, token)

    suspend fun startRide(token: String, body: StartRideRequest): RideDto =
        post("ride/start-ride", body, RideDto::class.java, token)

    suspend fun endRide(token: String, body: EndRideRequest): RideDto =
        post("ride/end-ride", body, RideDto::class.java, token)

    suspend fun rateRide(token: String, body: RateRideRequest): RateRideResponse =
        post("ride/rate", body, RateRideResponse::class.java, token)

    suspend fun triggerSos(token: String, body: SosRequest): SosResponse =
        post("ride/sos", body, SosResponse::class.java, token)

    suspend fun getDriverWallet(token: String): WalletResponse =
        get("driver/wallet", WalletResponse::class.java, token)

    suspend fun submitDocuments(token: String, body: SubmitDocumentsRequest): DocumentsStatusResponse =
        post("driver/documents", body, DocumentsStatusResponse::class.java, token)

    suspend fun getDocumentStatus(token: String): DocumentsStatusResponse =
        get("driver/documents/status", DocumentsStatusResponse::class.java, token)

    suspend fun updateBankDetails(token: String, body: BankDetailsDto): BankDetailsResponse =
        patch("driver/bank", body, BankDetailsResponse::class.java, token)

    suspend fun getDriverStats(token: String): DriverStatsResponse =
        get("driver/stats", DriverStatsResponse::class.java, token)

    suspend fun getDemand(token: String): DemandResponse =
        get("map/demand", DemandResponse::class.java, token)

    suspend fun getRouteSteps(token: String, origin: String, destination: String): RouteStepsResponse =
        get(
            path = "map/get-route-steps",
            type = RouteStepsResponse::class.java,
            token = token,
            query = mapOf("origin" to origin, "destination" to destination),
        )

    suspend fun getDailyPass(token: String): DailyPassResponse =
        get("driver/daily-pass", DailyPassResponse::class.java, token)

    suspend fun activateDailyPass(token: String, body: ActivateDailyPassRequest): DailyPassResponse =
        post("driver/daily-pass/activate", body, DailyPassResponse::class.java, token)

    suspend fun updateDriverStatus(token: String, body: DriverStatusRequest): MessageResponse =
        patch("driver/status", body, MessageResponse::class.java, token)

    suspend fun updateDriverPreferences(
        token: String,
        body: DriverPreferencesRequest,
    ): DriverPreferencesResponse =
        patch("driver/preferences", body, DriverPreferencesResponse::class.java, token)

    // GHIX Car Parts Financing endpoints
    suspend fun getGhixOverview(token: String): GhixOverviewResponse =
        get("driver/ghix", GhixOverviewResponse::class.java, token)

    suspend fun checkGhixGuarantor(token: String, identifier: String): GhixGuarantorCheckResponse =
        get(
            path = "driver/ghix/check-guarantor",
            type = GhixGuarantorCheckResponse::class.java,
            token = token,
            query = mapOf("identifier" to identifier),
        )

    suspend fun requestGhixLoan(token: String, body: GhixLoanRequestBody): GhixOverviewResponse =
        post("driver/ghix/request", body, GhixOverviewResponse::class.java, token)

    suspend fun respondGhixGuarantee(
        token: String,
        guaranteeId: String,
        action: String,
    ): GhixOverviewResponse =
        post(
            "driver/ghix/guarantees/$guaranteeId/respond",
            GhixRespondGuaranteeBody(action),
            GhixOverviewResponse::class.java,
            token,
        )

    suspend fun repayGhixLoan(
        token: String,
        loanId: String,
        amountNgn: Int,
        paymentMethod: String = "wallet",
    ): GhixOverviewResponse =
        post(
            "driver/ghix/loans/$loanId/repay",
            GhixRepayBody(amountNgn, paymentMethod),
            GhixOverviewResponse::class.java,
            token,
        )

    suspend fun payGhixGuaranteeShare(
        token: String,
        guaranteeId: String,
        amountNgn: Int,
        paymentMethod: String = "wallet",
    ): GhixOverviewResponse =
        post(
            "driver/ghix/guarantees/$guaranteeId/pay",
            GhixRepayBody(amountNgn, paymentMethod),
            GhixOverviewResponse::class.java,
            token,
        )

    // Driver Welfare: Weekly HMO & Car Insurance
    suspend fun getDriverWelfare(token: String): DriverWelfareResponse =
        get("driver/welfare", DriverWelfareResponse::class.java, token)

    suspend fun enrollHmo(token: String, body: HmoEnrollRequest): DriverWelfareResponse =
        post("driver/welfare/hmo", body, DriverWelfareResponse::class.java, token)

    suspend fun payWeeklyHmo(token: String, body: HmoPayRequest): DriverWelfareResponse =
        post("driver/welfare/hmo/pay", body, DriverWelfareResponse::class.java, token)

    suspend fun enrollOrPayInsurance(token: String, body: InsuranceEnrollRequest): DriverWelfareResponse =
        post("driver/welfare/insurance", body, DriverWelfareResponse::class.java, token)

    // Vehicle Mileage Calculation, Engine Service Advisor & EV Care Tips
    suspend fun getVehicleCare(token: String): VehicleCareResponse =
        get("driver/vehicle-care", VehicleCareResponse::class.java, token)

    suspend fun updateVehicleCare(token: String, body: UpdateVehicleCareRequest): VehicleCareResponse =
        patch("driver/vehicle-care", body, VehicleCareResponse::class.java, token)

    suspend fun logVehicleService(token: String, body: LogVehicleServiceRequest): VehicleCareResponse =
        post("driver/vehicle-care/service", body, VehicleCareResponse::class.java, token)

    // Paystack Payment Checkout & Verification
    suspend fun initializePaystack(token: String, body: PaystackInitRequest): PaystackInitResponse =
        post("payments/initialize", body, PaystackInitResponse::class.java, token)

    suspend fun verifyPaystack(token: String, reference: String): PaystackVerifyResponse =
        get("payments/verify/$reference", PaystackVerifyResponse::class.java, token)

    // Rider Ride-Now-Pay-Later
    suspend fun getPayLaterOverview(token: String): PayLaterResponse =
        get("user/pay-later", PayLaterResponse::class.java, token)

    suspend fun applyPayLater(token: String, body: PayLaterApplyRequest): PayLaterResponse =
        post("user/pay-later/apply", body, PayLaterResponse::class.java, token)

    suspend fun repayPayLater(token: String, body: PayLaterRepayRequest): PayLaterResponse =
        post("user/pay-later/repay", body, PayLaterResponse::class.java, token)

    suspend fun getPendingRides(token: String): PendingRidesResponse =
        get("ride/pending", PendingRidesResponse::class.java, token)

    suspend fun markArrived(token: String, body: ArrivedRequest): MessageResponse =
        post("ride/arrived", body, MessageResponse::class.java, token)

    suspend fun driverCancelRide(token: String, body: DriverCancelRequest): MessageResponse =
        post("ride/driver-cancel", body, MessageResponse::class.java, token)

    suspend fun createSupportTicket(token: String, body: CreateTicketRequest): MessageResponse =
        post("support/tickets", body, MessageResponse::class.java, token)

    suspend fun getMyTickets(token: String): SupportTicketsResponse =
        get("support/tickets/mine", SupportTicketsResponse::class.java, token)

    suspend fun updateSavedPlaces(token: String, body: SavedPlacesRequest): SavedPlacesResponse =
        put("user/saved-places", body, SavedPlacesResponse::class.java, token)

    private suspend fun <T> get(
        path: String,
        type: Class<T>,
        token: String? = null,
        query: Map<String, String> = emptyMap(),
    ): T = withContext(Dispatchers.IO) {
        parse(execute("GET", path, token, null, query), type)
    }

    private suspend fun <T> post(
        path: String,
        body: Any,
        type: Class<T>,
        token: String? = null,
        headers: Map<String, String> = emptyMap(),
    ): T = withContext(Dispatchers.IO) {
        parse(execute("POST", path, token, body, headers = headers), type)
    }

    private suspend fun <T> patch(
        path: String,
        body: Any,
        type: Class<T>,
        token: String? = null,
    ): T = withContext(Dispatchers.IO) {
        parse(execute("PATCH", path, token, body), type)
    }

    private suspend fun <T> put(
        path: String,
        body: Any,
        type: Class<T>,
        token: String? = null,
    ): T = withContext(Dispatchers.IO) {
        parse(execute("PUT", path, token, body), type)
    }

    private fun execute(
        method: String,
        path: String,
        token: String?,
        body: Any?,
        query: Map<String, String> = emptyMap(),
        headers: Map<String, String> = emptyMap(),
    ): String {
        val requestBody: RequestBody? = if (method == "POST" || method == "PATCH" || method == "PUT") {
            requireNotNull(body) { "$method requests require a body" }
            gson.toJson(body).toRequestBody(JSON)
        } else {
            null
        }

        val request = Request.Builder()
            .url(buildUrl(path, query))
            .method(method, requestBody)
            .header("Accept", "application/json")
            .apply {
                headers.forEach { (name, value) -> header(name, value) }
                token?.let {
                    header("Authorization", "Bearer $it")
                }
            }
            .build()

        client.newCall(request).execute().use { response ->
            val text = response.body?.string().orEmpty()
            if (!response.isSuccessful) {
                throw ApiException(response.code, extractMessage(text))
            }
            return text
        }
    }

    private fun buildUrl(path: String, query: Map<String, String>): HttpUrl {
        val builder = "${baseUrl.trimEnd('/')}/$path".toHttpUrl().newBuilder()
        query.forEach { (key, value) -> builder.addQueryParameter(key, value) }
        return builder.build()
    }

    private fun <T> parse(body: String, type: Class<T>): T {
        return runCatching {
            val json = JsonParser.parseString(body)
            if (json.isJsonObject) {
                val obj = json.asJsonObject
                if (obj.has("success") && obj.has("data")) {
                    val dataElement = obj.get("data")
                    return@runCatching gson.fromJson(dataElement, type)
                }
            }
            gson.fromJson(body, type)
        }.getOrElse {
            gson.fromJson(body, type)
        }
    }

    private fun extractMessage(body: String): String? = runCatching {
        val json = JsonParser.parseString(body)
        if (json.isJsonArray) {
            json.asJsonArray
                .mapNotNull { element ->
                    element.asJsonObject.get("msg")?.takeIf { !it.isJsonNull }?.asString
                }
                .firstOrNull()
        } else if (json.isJsonObject) {
            val obj = json.asJsonObject
            obj.get("error")?.takeIf { it.isJsonObject }?.asJsonObject?.get("message")?.takeIf { !it.isJsonNull }?.asString
                ?: obj.get("message")?.takeIf { !it.isJsonNull }?.asString
                ?: obj.get("error")?.takeIf { it.isJsonPrimitive }?.asString
        } else {
            null
        }
    }.getOrNull()

    private companion object {
        val JSON = "application/json; charset=utf-8".toMediaType()
    }
}

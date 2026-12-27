package com.tagride.app.data.repository

import com.tagride.app.data.remote.ActivateDailyPassRequest
import com.tagride.app.data.remote.ArrivedRequest
import com.tagride.app.data.remote.CancelRideRequest
import com.tagride.app.data.remote.ChatDetailsResponse
import com.tagride.app.data.remote.ConfirmRideRequest
import com.tagride.app.data.remote.CreateRideRequest
import com.tagride.app.data.remote.CreateTicketRequest
import com.tagride.app.data.remote.DailyPassOverviewDto
import com.tagride.app.data.remote.DeclineRideRequest
import com.tagride.app.data.remote.DeclineRideResponse
import com.tagride.app.data.remote.DemandCellDto
import com.tagride.app.data.remote.DriverCancelRequest
import com.tagride.app.data.remote.DriverPreferencesDto
import com.tagride.app.data.remote.DriverPreferencesRequest
import com.tagride.app.data.remote.DriverStatsDto
import com.tagride.app.data.remote.DriverStatusLocationDto
import com.tagride.app.data.remote.DriverStatusRequest
import com.tagride.app.data.remote.DriverWelfareOverviewDto
import com.tagride.app.data.remote.EndRideRequest
import com.tagride.app.data.remote.GhixGuarantorCheckDto
import com.tagride.app.data.remote.GhixLoanRequestBody
import com.tagride.app.data.remote.GhixOverviewDto
import com.tagride.app.data.remote.HmoEnrollRequest
import com.tagride.app.data.remote.HmoPayRequest
import com.tagride.app.data.remote.InsuranceEnrollRequest
import com.tagride.app.data.remote.LogVehicleServiceRequest
import com.tagride.app.data.remote.LongPickupResponseDto
import com.tagride.app.data.remote.LongPickupResponseRequest
import com.tagride.app.data.remote.PayLaterApplyRequest
import com.tagride.app.data.remote.PayLaterOverviewDto
import com.tagride.app.data.remote.PayLaterRepayRequest
import com.tagride.app.data.remote.PaystackFulfillmentDto
import com.tagride.app.data.remote.PaystackInitRequest
import com.tagride.app.data.remote.PaystackInitResponse
import com.tagride.app.data.remote.SupportTicketDto
import com.tagride.app.data.remote.UpdateVehicleCareRequest
import com.tagride.app.data.remote.VehicleCareOverviewDto
import com.tagride.app.data.remote.FareResponse
import com.tagride.app.data.remote.RateRideRequest
import com.tagride.app.data.remote.RateRideResponse
import com.tagride.app.data.remote.ReverseGeocodeResponse
import com.tagride.app.data.remote.RideDto
import com.tagride.app.data.remote.RouteDetailsDto
import com.tagride.app.data.remote.SendChatMessageRequest
import com.tagride.app.data.remote.SosLocationDto
import com.tagride.app.data.remote.SosRequest
import com.tagride.app.data.remote.SosResponse
import com.tagride.app.data.remote.StartRideRequest
import com.tagride.app.data.remote.TagRideApi
import com.tagride.app.data.remote.WalletResponse
import com.tagride.app.util.apiCall

class RideRepository(private val api: TagRideApi) {
    suspend fun getFare(token: String, pickup: String, destination: String): Result<FareResponse> =
        apiCall { api.getFare(token, pickup, destination) }

    suspend fun createRide(
        token: String,
        pickup: String,
        destination: String,
        vehicleType: String,
        paymentMethod: String = "cash",
        pickupLat: Double? = null,
        pickupLng: Double? = null,
    ): Result<RideDto> = apiCall {
        api.createRide(
            token,
            CreateRideRequest(
                pickup = pickup,
                destination = destination,
                vehicleType = vehicleType,
                paymentMethod = paymentMethod,
                pickupLat = pickupLat,
                pickupLng = pickupLng,
            ),
        )
    }

    suspend fun cancelRide(token: String, rideId: String): Result<RideDto> = apiCall {
        api.cancelRide(token, CancelRideRequest(rideId))
    }

    suspend fun getSuggestions(
        token: String,
        input: String,
        lat: Double? = null,
        lng: Double? = null,
    ): Result<List<String>> = apiCall {
        api.getSuggestions(token, input, lat, lng)
    }

    suspend fun reverseGeocode(
        token: String,
        lat: Double,
        lng: Double,
    ): Result<ReverseGeocodeResponse> = apiCall {
        api.reverseGeocode(token, lat, lng)
    }

    suspend fun getChatDetails(token: String, rideId: String): Result<ChatDetailsResponse> = apiCall {
        api.getChatDetails(token, rideId)
    }

    suspend fun sendChatMessage(
        token: String,
        rideId: String,
        msg: String,
        time: String,
    ): Result<ChatDetailsResponse?> = apiCall {
        api.sendChatMessage(token, SendChatMessageRequest(rideId, msg, time))
        null
    }

    suspend fun confirmRide(token: String, rideId: String): Result<RideDto> = apiCall {
        api.confirmRide(token, ConfirmRideRequest(rideId))
    }

    suspend fun declineRide(token: String, rideId: String): Result<DeclineRideResponse> = apiCall {
        api.declineRide(token, DeclineRideRequest(rideId))
    }

    suspend fun respondLongPickupFee(
        token: String,
        rideId: String,
        accept: Boolean,
    ): Result<LongPickupResponseDto> = apiCall {
        api.respondLongPickupFee(token, LongPickupResponseRequest(rideId, accept))
    }

    suspend fun startRide(token: String, rideId: String, otp: String): Result<RideDto> = apiCall {
        api.startRide(token, StartRideRequest(rideId, otp))
    }

    suspend fun endRide(token: String, rideId: String): Result<RideDto> = apiCall {
        api.endRide(token, EndRideRequest(rideId))
    }

    suspend fun rateRide(
        token: String,
        rideId: String,
        rating: Int,
        review: String = "",
    ): Result<RateRideResponse> = apiCall {
        api.rateRide(token, RateRideRequest(rideId, rating, review))
    }

    suspend fun triggerSos(
        token: String,
        rideId: String,
        lat: Double? = null,
        lng: Double? = null,
    ): Result<SosResponse> = apiCall {
        val location = if (lat != null && lng != null) SosLocationDto(lat, lng) else null
        api.triggerSos(token, SosRequest(rideId, location))
    }

    suspend fun getDriverWallet(token: String): Result<WalletResponse> = apiCall {
        api.getDriverWallet(token)
    }

    suspend fun getDriverStats(token: String): Result<DriverStatsDto> = apiCall {
        api.getDriverStats(token).stats
    }

    suspend fun getDemand(token: String): Result<List<DemandCellDto>> = apiCall {
        api.getDemand(token).cells
    }

    suspend fun getRouteSteps(token: String, origin: String, destination: String): Result<RouteDetailsDto> =
        apiCall { api.getRouteSteps(token, origin, destination).route }

    suspend fun getDailyPass(token: String): Result<DailyPassOverviewDto> =
        apiCall { api.getDailyPass(token).dailyPass }

    suspend fun activateDailyPass(
        token: String,
        useFreeTrial: Boolean = false,
        paymentMethod: String = "wallet",
    ): Result<DailyPassOverviewDto> = apiCall {
        api.activateDailyPass(
            token,
            ActivateDailyPassRequest(paymentMethod = paymentMethod, useFreeTrial = useFreeTrial),
        ).dailyPass
    }

    suspend fun updateDriverStatus(
        token: String,
        status: String,
        lat: Double? = null,
        lng: Double? = null,
    ): Result<String> = apiCall {
        val loc = if (lat != null && lng != null) DriverStatusLocationDto(lat, lng) else null
        api.updateDriverStatus(token, DriverStatusRequest(status, loc)).message ?: "Status updated"
    }

    suspend fun updateDriverPreferences(
        token: String,
        request: DriverPreferencesRequest,
    ): Result<DriverPreferencesDto> = apiCall {
        api.updateDriverPreferences(token, request).preferences
    }

    suspend fun getPendingRides(token: String): Result<List<RideDto>> =
        apiCall { api.getPendingRides(token).rides }

    suspend fun markArrived(token: String, rideId: String): Result<String> =
        apiCall { api.markArrived(token, ArrivedRequest(rideId)).message ?: "Rider notified" }

    suspend fun driverCancelRide(token: String, rideId: String, reason: String): Result<String> =
        apiCall { api.driverCancelRide(token, DriverCancelRequest(rideId, reason)).message ?: "Ride cancelled" }

    suspend fun createSupportTicket(
        token: String,
        category: String,
        subject: String,
        message: String,
        relatedRideId: String? = null,
        relatedDeliveryId: String? = null,
    ): Result<String> = apiCall {
        api.createSupportTicket(
            token,
            CreateTicketRequest(category, subject, message, relatedRideId, relatedDeliveryId),
        ).message ?: "Support request submitted"
    }

    suspend fun getMyTickets(token: String): Result<List<SupportTicketDto>> = apiCall {
        api.getMyTickets(token).tickets
    }

    // GHIX Car Parts Financing
    suspend fun getGhixOverview(token: String): Result<GhixOverviewDto> = apiCall {
        api.getGhixOverview(token).ghix
    }

    suspend fun checkGhixGuarantor(token: String, identifier: String): Result<GhixGuarantorCheckDto> =
        apiCall { api.checkGhixGuarantor(token, identifier).guarantor }

    suspend fun requestGhixLoan(
        token: String,
        partName: String,
        partCategory: String,
        partDetails: String,
        principalNgn: Int,
        tenorMonths: Int,
        guarantorIdentifiers: List<String>,
    ): Result<GhixOverviewDto> = apiCall {
        api.requestGhixLoan(
            token,
            GhixLoanRequestBody(
                partName = partName,
                partCategory = partCategory,
                partDetails = partDetails,
                principalNgn = principalNgn,
                tenorMonths = tenorMonths,
                guarantorIdentifiers = guarantorIdentifiers,
            ),
        ).ghix
    }

    suspend fun respondGhixGuarantee(
        token: String,
        guaranteeId: String,
        action: String,
    ): Result<GhixOverviewDto> = apiCall {
        api.respondGhixGuarantee(token, guaranteeId, action).ghix
    }

    suspend fun repayGhixLoan(
        token: String,
        loanId: String,
        amountNgn: Int,
        paymentMethod: String = "wallet",
    ): Result<GhixOverviewDto> = apiCall {
        api.repayGhixLoan(token, loanId, amountNgn, paymentMethod).ghix
    }

    suspend fun payGhixGuaranteeShare(
        token: String,
        guaranteeId: String,
        amountNgn: Int,
        paymentMethod: String = "wallet",
    ): Result<GhixOverviewDto> = apiCall {
        api.payGhixGuaranteeShare(token, guaranteeId, amountNgn, paymentMethod).ghix
    }

    // Driver Welfare: Weekly HMO & Car Insurance
    suspend fun getDriverWelfare(token: String): Result<DriverWelfareOverviewDto> = apiCall {
        api.getDriverWelfare(token).welfare
    }

    suspend fun enrollHmo(token: String, body: HmoEnrollRequest): Result<DriverWelfareOverviewDto> = apiCall {
        api.enrollHmo(token, body).welfare
    }

    suspend fun payWeeklyHmo(token: String, weeks: Int, paymentMethod: String = "wallet"): Result<DriverWelfareOverviewDto> =
        apiCall { api.payWeeklyHmo(token, HmoPayRequest(weeks, paymentMethod)).welfare }

    suspend fun enrollOrPayInsurance(token: String, body: InsuranceEnrollRequest): Result<DriverWelfareOverviewDto> =
        apiCall { api.enrollOrPayInsurance(token, body).welfare }

    // Vehicle Mileage Calculation, Engine Service Advisor & EV Care Tips
    suspend fun getVehicleCare(token: String): Result<VehicleCareOverviewDto> = apiCall {
        api.getVehicleCare(token).vehicleCare
    }

    suspend fun updateVehicleCare(
        token: String,
        body: UpdateVehicleCareRequest,
    ): Result<VehicleCareOverviewDto> = apiCall {
        api.updateVehicleCare(token, body).vehicleCare
    }

    suspend fun logVehicleService(
        token: String,
        body: LogVehicleServiceRequest,
    ): Result<VehicleCareOverviewDto> = apiCall {
        api.logVehicleService(token, body).vehicleCare
    }

    // Paystack Payment Checkout & Verification
    suspend fun initializePaystack(
        token: String,
        amountNgn: Int,
        purpose: String,
        serviceType: String = "ride",
        bookingId: String? = null,
    ): Result<PaystackInitResponse> = apiCall {
        api.initializePaystack(
            token,
            PaystackInitRequest(
                amountNgn = amountNgn,
                purpose = purpose,
                serviceType = serviceType,
                bookingId = bookingId,
            ),
        )
    }

    suspend fun verifyPaystack(
        token: String,
        reference: String,
    ): Result<PaystackFulfillmentDto> = apiCall {
        api.verifyPaystack(token, reference).fulfillment
    }

    // Rider Ride-Now-Pay-Later
    suspend fun getPayLaterOverview(token: String): Result<PayLaterOverviewDto> = apiCall {
        api.getPayLaterOverview(token).payLater
    }

    suspend fun applyPayLater(token: String, body: PayLaterApplyRequest): Result<PayLaterOverviewDto> = apiCall {
        api.applyPayLater(token, body).payLater
    }

    suspend fun repayPayLater(token: String, amountNgn: Int, paymentMethod: String = "bank_transfer"): Result<PayLaterOverviewDto> =
        apiCall { api.repayPayLater(token, PayLaterRepayRequest(amountNgn, paymentMethod)).payLater }

}

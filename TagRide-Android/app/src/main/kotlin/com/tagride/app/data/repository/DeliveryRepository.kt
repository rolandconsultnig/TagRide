package com.tagride.app.data.repository

import com.tagride.app.data.remote.DeliveryBookingResponse
import com.tagride.app.data.remote.DeliveryDispatchResponse
import com.tagride.app.data.remote.DeliveryDto
import com.tagride.app.data.remote.DeliveryHistoryResponse
import com.tagride.app.data.remote.DeliveryParcelDto
import com.tagride.app.data.remote.DeliveryQuoteDto
import com.tagride.app.data.remote.DeliveryQuoteRequest
import com.tagride.app.data.remote.DeliveryRecipientDto
import com.tagride.app.data.remote.DeliveryRequestDto
import com.tagride.app.data.remote.ReverseGeocodeResponse
import com.tagride.app.data.remote.TagRideApi
import com.tagride.app.util.apiCall

class DeliveryRepository(private val api: TagRideApi) {
    suspend fun getQuote(
        token: String,
        pickup: String,
        destination: String,
        parcel: DeliveryParcelDto,
    ): Result<DeliveryQuoteDto> = apiCall {
        api.getDeliveryQuote(
            token,
            DeliveryQuoteRequest(pickup, destination, parcel),
        ).quote
    }

    suspend fun createDelivery(
        token: String,
        idempotencyKey: String,
        pickup: String,
        destination: String,
        recipient: DeliveryRecipientDto,
        parcel: DeliveryParcelDto,
        termsVersion: String,
        expectedFare: Int,
    ): Result<DeliveryBookingResponse> = apiCall {
        api.createDelivery(
            token,
            idempotencyKey,
            DeliveryRequestDto(
                pickup = pickup,
                destination = destination,
                recipient = recipient,
                parcel = parcel,
                termsVersion = termsVersion,
                expectedFare = expectedFare,
            ),
        )
    }

    suspend fun getDeliveries(token: String): Result<List<DeliveryDto>> = apiCall {
        api.getDeliveries(token).deliveries
    }

    suspend fun retryDispatch(
        token: String,
        deliveryId: String,
    ): Result<DeliveryDispatchResponse> = apiCall {
        api.retryDeliveryDispatch(token, deliveryId)
    }

    suspend fun cancelDelivery(token: String, deliveryId: String): Result<DeliveryDto> = apiCall {
        api.cancelDelivery(token, deliveryId).delivery
    }

    suspend fun acceptDelivery(token: String, deliveryId: String): Result<DeliveryDto> = apiCall {
        api.acceptDelivery(token, deliveryId).delivery
    }

    suspend fun declineDelivery(token: String, deliveryId: String): Result<Unit> = apiCall {
        api.declineDelivery(token, deliveryId)
        Unit
    }

    suspend fun pickupDelivery(token: String, deliveryId: String, pickupCode: String): Result<DeliveryDto> = apiCall {
        api.pickupDelivery(token, deliveryId, pickupCode).delivery
    }

    suspend fun completeDelivery(token: String, deliveryId: String, recipientCode: String): Result<DeliveryDto> = apiCall {
        api.completeDelivery(token, deliveryId, recipientCode).delivery
    }

    suspend fun failDelivery(token: String, deliveryId: String, reason: String): Result<DeliveryDto> = apiCall {
        api.failDelivery(token, deliveryId, reason).delivery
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
}

package com.tagride.app.data.realtime

import com.google.gson.Gson
import com.google.gson.JsonParser
import com.tagride.app.BuildConfig
import com.tagride.app.data.remote.RideDto
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.launch
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.WebSocket
import okhttp3.WebSocketListener

sealed interface RideSocketEvent {
    data object Connected : RideSocketEvent
    data object Disconnected : RideSocketEvent
    data class RideConfirmed(val ride: RideDto) : RideSocketEvent
    data class RideStarted(val ride: RideDto) : RideSocketEvent
    data class RideEnded(val ride: RideDto) : RideSocketEvent
    data class RideCancelled(val ride: RideDto) : RideSocketEvent
    data class NewRide(val ride: RideDto) : RideSocketEvent
    data class RideTaken(val rideId: String) : RideSocketEvent
    data class LongPickupFeePrompt(
        val rideId: String,
        val distanceKm: Double,
        val extraFeeNgn: Int,
        val currentFare: Int,
        val newFare: Int,
        val message: String,
    ) : RideSocketEvent
    data class DriverArrived(
        val rideId: String,
        val message: String,
        val otp: String? = null,
        val ride: RideDto? = null,
    ) : RideSocketEvent
    data class DriverLocationUpdated(val rideId: String, val lat: Double, val lng: Double) : RideSocketEvent
    data class ChatMessageReceived(val message: com.tagride.app.data.remote.ChatMessageDto) : RideSocketEvent
    data class CallIncoming(val rideId: String, val fromRole: String, val callerName: String) : RideSocketEvent
    data class CallAnswered(val rideId: String, val byRole: String) : RideSocketEvent
    data class CallEnded(val rideId: String, val reason: String) : RideSocketEvent
    data class DailyPassExpired(val message: String) : RideSocketEvent
    data class PaymentConfirmed(
        val reference: String,
        val amountNgn: Int,
        val purpose: String,
        val message: String,
    ) : RideSocketEvent
    data class SosAlert(val message: String) : RideSocketEvent
    data class Failure(val message: String) : RideSocketEvent
}

/**
 * Minimal Socket.IO v4 client over Engine.IO v4 websocket transport.
 * The backend runs socket.io v4, so a full client library is unnecessary here.
 */
class RideSocket(
    private val client: OkHttpClient,
    private val gson: Gson,
) {
    private val _events = MutableSharedFlow<RideSocketEvent>(extraBufferCapacity = 32)
    val events: SharedFlow<RideSocketEvent> = _events.asSharedFlow()

    // Dedicated high-frequency audio channel so 10Hz voice chunks never trigger UI recomposition
    private val _callAudio = MutableSharedFlow<Pair<String, String>>(extraBufferCapacity = 64)
    val callAudio: SharedFlow<Pair<String, String>> = _callAudio.asSharedFlow()

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private var socket: WebSocket? = null
    private var authToken: String? = null
    private var reconnectJob: Job? = null
    private var stopped = true

    @Synchronized
    fun connect(token: String) {
        authToken = token
        stopped = false
        if (socket == null) openSocket()
    }

    @Synchronized
    fun disconnect() {
        stopped = true
        authToken = null
        reconnectJob?.cancel()
        socket?.close(1000, "logout")
        socket = null
        _events.tryEmit(RideSocketEvent.Disconnected)
    }

    fun joinRoom(rideId: String) {
        socket?.send("42[\"join-room\",\"$rideId\"]")
    }

    fun declineRide(rideId: String) {
        socket?.send("42[\"decline-ride\",\"$rideId\"]")
    }

    fun sendChatMessage(rideId: String, text: String, time: String) {
        val payload = mapOf("rideId" to rideId, "msg" to text, "time" to time)
        socket?.send("42[\"message\",${gson.toJson(payload)}]")
    }

    fun updateDriverLocation(lat: Double, lng: Double) {
        val payload = mapOf("location" to mapOf("ltd" to lat, "lng" to lng))
        socket?.send("42[\"update-location-driver\",${gson.toJson(payload)}]")
    }

    fun sendCallOffer(rideId: String, callerName: String) {
        val payload = mapOf("rideId" to rideId, "callerName" to callerName)
        socket?.send("42[\"call-offer\",${gson.toJson(payload)}]")
    }

    fun sendCallAnswer(rideId: String) {
        val payload = mapOf("rideId" to rideId)
        socket?.send("42[\"call-answer\",${gson.toJson(payload)}]")
    }

    fun sendCallAudio(rideId: String, audioBase64: String) {
        val payload = mapOf("rideId" to rideId, "audio" to audioBase64)
        socket?.send("42[\"call-audio\",${gson.toJson(payload)}]")
    }

    fun sendCallEnd(rideId: String, reason: String = "ended") {
        val payload = mapOf("rideId" to rideId, "reason" to reason)
        socket?.send("42[\"call-end\",${gson.toJson(payload)}]")
    }

    @Synchronized
    private fun openSocket() {
        val token = authToken ?: return
        val request = Request.Builder().url(webSocketUrl()).build()
        socket = client.newWebSocket(request, Listener(token))
    }

    @Synchronized
    private fun handleClosed() {
        socket = null
        _events.tryEmit(RideSocketEvent.Disconnected)
        if (stopped) return

        reconnectJob?.cancel()
        reconnectJob = scope.launch {
            delay(RECONNECT_DELAY_MS)
            if (!stopped && socket == null) openSocket()
        }
    }

    private fun webSocketUrl(): String {
        val base = BuildConfig.API_BASE_URL.trimEnd('/')
        val wsBase = when {
            base.startsWith("https://") -> "wss://" + base.removePrefix("https://")
            base.startsWith("http://") -> "ws://" + base.removePrefix("http://")
            else -> base
        }
        return "$wsBase/socket.io/?EIO=4&transport=websocket"
    }

    private fun handleMessage(text: String) {
        when {
            text == "2" -> socket?.send("3")
            text.startsWith("0") -> {
                socket?.send("40${gson.toJson(mapOf("token" to authToken))}")
            }
            text.startsWith("40") -> {
                _events.tryEmit(RideSocketEvent.Connected)
                socket?.send("42[\"join\"]")
            }
            text.startsWith("41") -> handleClosed()
            text.startsWith("42") -> handleEvent(text.removePrefix("42"))
            text.startsWith("44") -> {
                val message = runCatching {
                    JsonParser.parseString(text.removePrefix("44"))
                        .asJsonObject.get("message")?.asString
                }.getOrNull() ?: "Realtime connection was rejected"
                _events.tryEmit(RideSocketEvent.Failure(message))
            }
        }
    }

    private fun handleEvent(payload: String) {
        val parsed = runCatching { JsonParser.parseString(payload).asJsonArray }.getOrNull() ?: return
        if (parsed.size() == 0) return
        val event = parsed.get(0).asString
        if (parsed.size() < 2) return
        val data = parsed.get(1).takeIf { it.isJsonObject } ?: return
        when (event) {
            "ride-confirmed" -> {
                val ride = runCatching { gson.fromJson(data, RideDto::class.java) }.getOrNull() ?: return
                _events.tryEmit(RideSocketEvent.RideConfirmed(ride))
            }
            "ride-started" -> {
                val ride = runCatching { gson.fromJson(data, RideDto::class.java) }.getOrNull() ?: return
                _events.tryEmit(RideSocketEvent.RideStarted(ride))
            }
            "ride-ended" -> {
                val ride = runCatching { gson.fromJson(data, RideDto::class.java) }.getOrNull() ?: return
                _events.tryEmit(RideSocketEvent.RideEnded(ride))
            }
            "ride-cancelled" -> {
                val ride = runCatching { gson.fromJson(data, RideDto::class.java) }.getOrNull() ?: return
                _events.tryEmit(RideSocketEvent.RideCancelled(ride))
            }
            "new-ride" -> {
                val ride = runCatching { gson.fromJson(data, RideDto::class.java) }.getOrNull() ?: return
                _events.tryEmit(RideSocketEvent.NewRide(ride))
            }
            "ride-taken" -> {
                val obj = data.asJsonObject
                val rideId = obj.get("_id")?.takeIf { !it.isJsonNull }?.asString
                    ?: obj.get("rideId")?.takeIf { !it.isJsonNull }?.asString
                    ?: return
                _events.tryEmit(RideSocketEvent.RideTaken(rideId))
            }
            "long-pickup-fee-prompt" -> {
                val obj = data.asJsonObject
                val rideId = obj.get("rideId")?.takeIf { !it.isJsonNull }?.asString ?: return
                val distanceKm = obj.get("distanceKm")?.takeIf { !it.isJsonNull }?.asDouble ?: 4.0
                val extraFeeNgn = obj.get("extraFeeNgn")?.takeIf { !it.isJsonNull }?.asInt ?: 1000
                val currentFare = obj.get("currentFare")?.takeIf { !it.isJsonNull }?.asInt ?: 0
                val newFare = obj.get("newFare")?.takeIf { !it.isJsonNull }?.asInt ?: (currentFare + extraFeeNgn)
                val msg = obj.get("message")?.takeIf { !it.isJsonNull }?.asString
                    ?: "Closest driver is ${String.format(java.util.Locale.US, "%.1f", distanceKm)} km away. An extra ₦$extraFeeNgn will be added. Do you accept?"
                _events.tryEmit(
                    RideSocketEvent.LongPickupFeePrompt(
                        rideId = rideId,
                        distanceKm = distanceKm,
                        extraFeeNgn = extraFeeNgn,
                        currentFare = currentFare,
                        newFare = newFare,
                        message = msg,
                    ),
                )
            }
            "driver-arrived" -> {
                val obj = data.asJsonObject
                val parsedRide = runCatching { gson.fromJson(data, RideDto::class.java) }.getOrNull()
                val rideId = obj.get("rideId")?.takeIf { !it.isJsonNull }?.asString
                    ?: obj.get("_id")?.takeIf { !it.isJsonNull }?.asString
                    ?: obj.getAsJsonObject("ride")?.get("_id")?.takeIf { !it.isJsonNull }?.asString
                    ?: parsedRide?.id
                    ?: ""
                val msg = obj.get("message")?.takeIf { !it.isJsonNull }?.asString
                    ?: "Your driver has arrived at pickup! Share your 6-digit PIN to begin."
                val otp = obj.get("otp")?.takeIf { !it.isJsonNull }?.asString
                    ?: parsedRide?.otp
                _events.tryEmit(RideSocketEvent.DriverArrived(rideId, msg, otp, parsedRide))
            }
            "driver-location-updated" -> {
                val obj = data.asJsonObject
                val locObj = obj.getAsJsonObject("location") ?: return
                val lat = locObj.get("ltd")?.asDouble ?: return
                val lng = locObj.get("lng")?.asDouble ?: return
                val rideId = obj.get("rideId")?.asString ?: ""
                _events.tryEmit(RideSocketEvent.DriverLocationUpdated(rideId, lat, lng))
            }
            "receiveMessage" -> {
                val chat = runCatching { gson.fromJson(data, com.tagride.app.data.remote.ChatMessageDto::class.java) }.getOrNull() ?: return
                _events.tryEmit(RideSocketEvent.ChatMessageReceived(chat))
            }
            "call-incoming" -> {
                val obj = data.asJsonObject
                val rideId = obj.get("rideId")?.takeIf { !it.isJsonNull }?.asString ?: return
                val fromRole = obj.get("fromRole")?.takeIf { !it.isJsonNull }?.asString ?: ""
                val callerName = obj.get("callerName")?.takeIf { !it.isJsonNull }?.asString ?: "TagRide Call"
                _events.tryEmit(RideSocketEvent.CallIncoming(rideId, fromRole, callerName))
            }
            "call-answered" -> {
                val obj = data.asJsonObject
                val rideId = obj.get("rideId")?.takeIf { !it.isJsonNull }?.asString ?: return
                val byRole = obj.get("byRole")?.takeIf { !it.isJsonNull }?.asString ?: ""
                _events.tryEmit(RideSocketEvent.CallAnswered(rideId, byRole))
            }
            "call-audio" -> {
                val obj = data.asJsonObject
                val rideId = obj.get("rideId")?.takeIf { !it.isJsonNull }?.asString ?: return
                val audio = obj.get("audio")?.takeIf { !it.isJsonNull }?.asString ?: return
                _callAudio.tryEmit(rideId to audio)
            }
            "call-ended" -> {
                val obj = data.asJsonObject
                val rideId = obj.get("rideId")?.takeIf { !it.isJsonNull }?.asString ?: ""
                val reason = obj.get("reason")?.takeIf { !it.isJsonNull }?.asString ?: "ended"
                _events.tryEmit(RideSocketEvent.CallEnded(rideId, reason))
            }
            "daily-pass-expired" -> {
                val obj = data.asJsonObject
                val msg = obj.get("message")?.takeIf { !it.isJsonNull }?.asString
                    ?: "Your 24-hour Daily Pass has expired and stopped automatically. Activate a new 24-hour pass to continue driving."
                _events.tryEmit(RideSocketEvent.DailyPassExpired(msg))
            }
            "payment-confirmed" -> {
                val obj = data.asJsonObject
                val ref = obj.get("reference")?.takeIf { !it.isJsonNull }?.asString ?: ""
                val amt = obj.get("amountNgn")?.takeIf { !it.isJsonNull }?.asInt ?: 0
                val purpose = obj.get("purpose")?.takeIf { !it.isJsonNull }?.asString ?: "wallet_topup"
                val msg = obj.get("message")?.takeIf { !it.isJsonNull }?.asString
                    ?: "Payment confirmed via Paystack!"
                _events.tryEmit(RideSocketEvent.PaymentConfirmed(ref, amt, purpose, msg))
            }
            "sos-alert" -> {
                _events.tryEmit(RideSocketEvent.SosAlert("SOS alert received from someone on this ride."))
            }
        }
    }

    private inner class Listener(private val token: String) : WebSocketListener() {
        override fun onMessage(webSocket: WebSocket, text: String) {
            handleMessage(text)
        }

        override fun onClosing(webSocket: WebSocket, code: Int, reason: String) {
            webSocket.close(1000, null)
        }

        override fun onClosed(webSocket: WebSocket, code: Int, reason: String) {
            handleClosed()
        }

        override fun onFailure(webSocket: WebSocket, t: Throwable, response: okhttp3.Response?) {
            if (!stopped) {
                _events.tryEmit(
                    RideSocketEvent.Failure(t.message ?: "Realtime connection failed"),
                )
            }
            handleClosed()
        }
    }

    private companion object {
        const val RECONNECT_DELAY_MS = 3_000L
    }
}

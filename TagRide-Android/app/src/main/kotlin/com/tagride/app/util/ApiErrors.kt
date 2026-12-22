package com.tagride.app.util

import java.io.IOException
import java.net.ConnectException
import java.net.SocketTimeoutException

fun apiErrorMessage(error: Throwable): String {
    if (error is ApiException) {
        if (!error.serverMessage.isNullOrBlank()) return error.serverMessage

        return when (error.statusCode) {
            401 -> "Your session has expired. Please log in again."
            404 -> "We couldn't find what you were looking for."
            429 -> "Too many attempts. Please wait a moment and try again."
            in 500..599 -> "The server is unavailable right now. Please try again."
            else -> "Request failed (${error.statusCode})"
        }
    }

    return when (error) {
        is ConnectException, is SocketTimeoutException ->
            "Can't reach the TagRide server. Check your connection."
        is IOException -> "Network error. Check your connection and try again."
        else -> error.message?.takeIf { it.isNotBlank() } ?: "Something went wrong."
    }
}

fun isUnauthorized(error: Throwable): Boolean = error is ApiException && error.statusCode == 401

suspend fun <T> apiCall(block: suspend () -> T): Result<T> {
    return try {
        Result.success(block())
    } catch (error: kotlinx.coroutines.CancellationException) {
        throw error
    } catch (error: Exception) {
        Result.failure(error)
    }
}

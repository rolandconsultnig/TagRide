package com.tagride.app.util

class ApiException(
    val statusCode: Int,
    val serverMessage: String? = null,
    message: String = serverMessage ?: "Request failed ($statusCode)",
) : Exception(message)

package com.tagride.app.util

internal fun normalizeSupportedPhoneNumber(phone: String): String? {
    var value = phone.trim().replace(Regex("[\\s()\\-]"), "")
    if (value.startsWith("+")) value = value.substring(1)
    if (!value.all(Char::isDigit)) return null
    value = when {
        value.length == 11 && value.startsWith("0") -> "234${value.substring(1)}"
        value.length == 10 && !value.startsWith("0") -> "234$value"
        else -> value
    }
    return value.takeIf { Regex("^234\\d{10}$").matches(it) }
}

internal fun isSupportedPhoneNumber(phone: String): Boolean =
    normalizeSupportedPhoneNumber(phone) != null

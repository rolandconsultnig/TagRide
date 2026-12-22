package com.tagride.app.util

import com.tagride.app.BuildConfig
import java.text.SimpleDateFormat
import java.text.NumberFormat
import java.util.Currency
import java.util.Date
import java.util.Locale
import java.util.TimeZone

private val isoPatterns = listOf(
    "yyyy-MM-dd'T'HH:mm:ss.SSS'Z'",
    "yyyy-MM-dd'T'HH:mm:ss'Z'",
)

fun formatCurrency(amount: Number?): String {
    val formatter = NumberFormat.getCurrencyInstance(Locale.forLanguageTag(BuildConfig.LOCALE_TAG))
    formatter.currency = Currency.getInstance(BuildConfig.CURRENCY_CODE)
    formatter.maximumFractionDigits = 2
    return formatter.format(amount?.toDouble() ?: 0.0)
}

fun formatRideDate(iso: String?): String {
    if (iso.isNullOrBlank()) return ""
    val date = parseIso(iso) ?: return iso.take(10)
    val formatter = SimpleDateFormat("dd MMM yyyy, h:mm a", Locale.US)
    return formatter.format(date)
}

fun parseIsoDate(iso: String?): Date? {
    if (iso.isNullOrBlank()) return null
    return parseIso(iso)
}

private fun parseIso(iso: String): Date? {
    for (pattern in isoPatterns) {
        val parsed = runCatching {
            SimpleDateFormat(pattern, Locale.US).apply {
                timeZone = TimeZone.getTimeZone("UTC")
            }.parse(iso)
        }.getOrNull()
        if (parsed != null) return parsed
    }
    return null
}

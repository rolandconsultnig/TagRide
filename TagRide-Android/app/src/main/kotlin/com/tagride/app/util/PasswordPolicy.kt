package com.tagride.app.util

const val MIN_PASSWORD_LENGTH = 6
const val PASSWORD_POLICY_MESSAGE =
    "Password must be at least 6 characters and include a letter, a number, and a symbol."

fun isValidPassword(password: String): Boolean {
    if (password.length < MIN_PASSWORD_LENGTH) return false
    if (password.toByteArray(Charsets.UTF_8).size > 72) return false
    val hasLetter = password.any { it in 'a'..'z' || it in 'A'..'Z' }
    val hasDigit = password.any { it in '0'..'9' }
    val hasSymbol = password.any { !it.isLetterOrDigit() && !it.isWhitespace() }
    return hasLetter && hasDigit && hasSymbol
}

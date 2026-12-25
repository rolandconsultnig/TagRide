package com.tagride.app.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

// Core brand fills (always pair with Color.White text when used as backgrounds)
val OxBlood = Color(0xFF6A1020)
val BrandMaroon = OxBlood
val BrandDark = Color(0xFF2B080F)
val BrandLight = Color(0xFFF6E7E9)
val BrandSurface = Color(0xFFF1F3F5)
val ZebraIvory = Color(0xFFFAF4EA)
val WarmCanvas = Color(0xFFF8F9FA)
val WarmSurface = Color(0xFFFFFFFF)

// High-contrast light-mode ink & borders (WCAG AAA)
val Ink = Color(0xFF0F172A)
val Muted = Color(0xFF334155)
val SoftOutline = Color(0xFF94A3B8)

// Core semantic button/badge fills (always pair with Color.White text when used as solid backgrounds)
val Success = Color(0xFF047857)
val SuccessLight = Color(0xFFE5F6EE)
val Danger = Color(0xFFB91C1C)
val DangerLight = Color(0xFFFDECEC)
val DriverAccent = Color(0xFF0F5E59)
val DriverAccentLight = Color(0xFFE2F2F0)
val Warning = Color(0xFF92400E)
val WarningLight = Color(0xFFFEF3C7)

// Theme-aware readable foreground & tinted container helpers for BOTH Light & Dark modes
@Composable
fun readableBrand(): Color =
    if (isSystemInDarkTheme()) Color(0xFFFF9EAE) else OxBlood

@Composable
fun readableMuted(): Color =
    MaterialTheme.colorScheme.onSurfaceVariant

@Composable
fun readableSuccess(): Color =
    if (isSystemInDarkTheme()) Color(0xFF4ADE80) else Color(0xFF047857)

@Composable
fun readableDanger(): Color =
    if (isSystemInDarkTheme()) Color(0xFFFCA5A5) else Color(0xFFB91C1C)

@Composable
fun readableWarning(): Color =
    if (isSystemInDarkTheme()) Color(0xFFFCD34D) else Color(0xFF92400E)

@Composable
fun readableInfo(): Color =
    if (isSystemInDarkTheme()) Color(0xFF93C5FD) else Color(0xFF1D4ED8)

@Composable
fun readablePurple(): Color =
    if (isSystemInDarkTheme()) Color(0xFFC4B5FD) else Color(0xFF6D28D9)

@Composable
fun readableTeal(): Color =
    if (isSystemInDarkTheme()) Color(0xFF5EEAD4) else Color(0xFF0F766E)

@Composable
fun readableSlate(): Color =
    if (isSystemInDarkTheme()) Color(0xFFCBD5E1) else Color(0xFF334155)

@Composable
fun softBrandContainer(): Color =
    if (isSystemInDarkTheme()) Color(0xFF3B151D) else Color(0xFFF8EAEC)

@Composable
fun softSuccessContainer(): Color =
    if (isSystemInDarkTheme()) Color(0xFF0D3326) else Color(0xFFE6F6EE)

@Composable
fun softWarningContainer(): Color =
    if (isSystemInDarkTheme()) Color(0xFF3B2809) else Color(0xFFFFFBEB)

@Composable
fun softDangerContainer(): Color =
    if (isSystemInDarkTheme()) Color(0xFF3F1518) else Color(0xFFFEF2F2)

@Composable
fun softInfoContainer(): Color =
    if (isSystemInDarkTheme()) Color(0xFF172554) else Color(0xFFDBEAFE)

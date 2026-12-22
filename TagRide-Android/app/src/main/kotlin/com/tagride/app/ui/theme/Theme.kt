package com.tagride.app.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp

private val LightColors = lightColorScheme(
    primary = BrandMaroon,
    onPrimary = Color.White,
    primaryContainer = BrandLight,
    onPrimaryContainer = BrandDark,
    secondary = DriverAccent,
    onSecondary = Color.White,
    secondaryContainer = DriverAccentLight,
    onSecondaryContainer = Color(0xFF083F3C),
    tertiary = Success,
    onTertiary = Color.White,
    tertiaryContainer = SuccessLight,
    onTertiaryContainer = Color(0xFF06452B),
    background = WarmCanvas,
    onBackground = Ink,
    surface = WarmSurface,
    onSurface = Ink,
    surfaceVariant = BrandSurface,
    onSurfaceVariant = Muted,
    outline = SoftOutline,
    outlineVariant = Color(0xFFE8EAED),
    error = Danger,
    onError = Color.White,
    errorContainer = DangerLight,
    onErrorContainer = Color(0xFF7A1D17),
)

private val DarkColors = darkColorScheme(
    primary = Color(0xFFF3B5BF),
    onPrimary = Color(0xFF4B1420),
    primaryContainer = Color(0xFF54202C),
    onPrimaryContainer = Color(0xFFFFDCE1),
    secondary = Color(0xFF9DD5CE),
    onSecondary = Color(0xFF063B37),
    secondaryContainer = Color(0xFF214B47),
    onSecondaryContainer = Color(0xFFD2F0EB),
    tertiary = Color(0xFF8BD8AE),
    onTertiary = Color(0xFF063D25),
    tertiaryContainer = Color(0xFF234D36),
    onTertiaryContainer = Color(0xFFD8F5E3),
    background = Color(0xFF11161B),
    onBackground = Color(0xFFF0F2F4),
    surface = Color(0xFF192027),
    onSurface = Color(0xFFF0F2F4),
    surfaceVariant = Color(0xFF252E36),
    onSurfaceVariant = Color(0xFFC1CAD3),
    outline = Color(0xFF707B86),
    outlineVariant = Color(0xFF37414A),
    error = Color(0xFFFFB4AB),
    onError = Color(0xFF690005),
    errorContainer = Color(0xFF67251F),
    onErrorContainer = Color(0xFFFFDAD6),
)

private val TagRideShapes = Shapes(
    extraSmall = RoundedCornerShape(8.dp),
    small = RoundedCornerShape(12.dp),
    medium = RoundedCornerShape(16.dp),
    large = RoundedCornerShape(20.dp),
    extraLarge = RoundedCornerShape(28.dp),
)

@Composable
fun TagRideTheme(
    darkTheme: Boolean = isSystemInDarkTheme(),
    content: @Composable () -> Unit,
) {
    MaterialTheme(
        colorScheme = if (darkTheme) DarkColors else LightColors,
        typography = TagRideTypography,
        shapes = TagRideShapes,
        content = content,
    )
}

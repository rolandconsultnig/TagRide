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
    onPrimaryContainer = Color(0xFF3A0810),
    secondary = DriverAccent,
    onSecondary = Color.White,
    secondaryContainer = DriverAccentLight,
    onSecondaryContainer = Color(0xFF063B38),
    tertiary = Success,
    onTertiary = Color.White,
    tertiaryContainer = SuccessLight,
    onTertiaryContainer = Color(0xFF04442A),
    background = WarmCanvas,
    onBackground = Ink,
    surface = WarmSurface,
    onSurface = Ink,
    surfaceVariant = BrandSurface,
    onSurfaceVariant = Muted,
    outline = SoftOutline,
    outlineVariant = Color(0xFFCBD5E1),
    error = Danger,
    onError = Color.White,
    errorContainer = DangerLight,
    onErrorContainer = Color(0xFF7F1D1D),
)

private val DarkColors = darkColorScheme(
    primary = Color(0xFFFF9EAE),
    onPrimary = Color(0xFF24040A),
    primaryContainer = Color(0xFF4A1824),
    onPrimaryContainer = Color(0xFFFFE4E8),
    secondary = Color(0xFF5EEAD4),
    onSecondary = Color(0xFF042F2E),
    secondaryContainer = Color(0xFF134E4A),
    onSecondaryContainer = Color(0xFFCCFBF1),
    tertiary = Color(0xFF4ADE80),
    onTertiary = Color(0xFF052E16),
    tertiaryContainer = Color(0xFF14532D),
    onTertiaryContainer = Color(0xFFDCFCE7),
    background = Color(0xFF0F141A),
    onBackground = Color(0xFFF8FAFC),
    surface = Color(0xFF182028),
    onSurface = Color(0xFFF8FAFC),
    surfaceVariant = Color(0xFF242F3A),
    onSurfaceVariant = Color(0xFFD5DEE8),
    outline = Color(0xFF8B98A5),
    outlineVariant = Color(0xFF3B4856),
    error = Color(0xFFFCA5A5),
    onError = Color(0xFF450A0A),
    errorContainer = Color(0xFF5C1919),
    onErrorContainer = Color(0xFFFEE2E2),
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

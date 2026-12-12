package com.ardindan.app.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

private val Light = lightColorScheme(
    primary = Color(0xFF2F5D62),
    onPrimary = Color(0xFFFFFFFF),
    primaryContainer = Color(0xFFCFE3E0),
    onPrimaryContainer = Color(0xFF0F2D30),
    secondary = Color(0xFF4F6B5C),
    onSecondary = Color(0xFFFFFFFF),
    secondaryContainer = Color(0xFFDCE8DF),
    onSecondaryContainer = Color(0xFF15281D),
    tertiary = Color(0xFF8A5A2B),
    onTertiary = Color(0xFFFFFFFF),
    tertiaryContainer = Color(0xFFF6DFC6),
    onTertiaryContainer = Color(0xFF2E1800),
    error = Color(0xFFB3261E),
    errorContainer = Color(0xFFF9DEDC),
    onErrorContainer = Color(0xFF410E0B),
    background = Color(0xFFF7F5F0),
    onBackground = Color(0xFF1B1C1A),
    surface = Color(0xFFF7F5F0),
    onSurface = Color(0xFF1B1C1A),
    surfaceVariant = Color(0xFFE2E4DE),
    onSurfaceVariant = Color(0xFF444843),
    surfaceContainerLowest = Color(0xFFFFFFFF),
    surfaceContainerLow = Color(0xFFF2F1EB),
    surfaceContainer = Color(0xFFECEBE5),
    surfaceContainerHigh = Color(0xFFE6E5DF),
    surfaceContainerHighest = Color(0xFFE0DFDA),
    outline = Color(0xFF747872),
    outlineVariant = Color(0xFFC4C8C1),
)

private val Dark = darkColorScheme(
    primary = Color(0xFF9CCBC4),
    onPrimary = Color(0xFF00363A),
    primaryContainer = Color(0xFF1F4A4E),
    onPrimaryContainer = Color(0xFFCFE3E0),
    secondary = Color(0xFFB4CDBE),
    onSecondary = Color(0xFF203529),
    secondaryContainer = Color(0xFF364C3F),
    onSecondaryContainer = Color(0xFFDCE8DF),
    tertiary = Color(0xFFE8C29A),
    onTertiary = Color(0xFF462A0B),
    tertiaryContainer = Color(0xFF603F1E),
    onTertiaryContainer = Color(0xFFF6DFC6),
    error = Color(0xFFF2B8B5),
    errorContainer = Color(0xFF8C1D18),
    onErrorContainer = Color(0xFFF9DEDC),
    background = Color(0xFF121615),
    onBackground = Color(0xFFE2E3DE),
    surface = Color(0xFF121615),
    onSurface = Color(0xFFE2E3DE),
    surfaceVariant = Color(0xFF424843),
    onSurfaceVariant = Color(0xFFC2C8C1),
    surfaceContainerLowest = Color(0xFF0D100F),
    surfaceContainerLow = Color(0xFF1A1E1D),
    surfaceContainer = Color(0xFF1E2221),
    surfaceContainerHigh = Color(0xFF282C2B),
    surfaceContainerHighest = Color(0xFF333736),
    outline = Color(0xFF8C928B),
    outlineVariant = Color(0xFF424843),
)

@Composable
fun ArdindanTheme(content: @Composable () -> Unit) {
    MaterialTheme(colorScheme = if (isSystemInDarkTheme()) Dark else Light, content = content)
}

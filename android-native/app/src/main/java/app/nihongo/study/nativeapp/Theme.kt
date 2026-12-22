package app.nihongo.study.nativeapp

import android.content.Context
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontVariation
import androidx.compose.ui.text.font.FontWeight

/**
 * The web's palette (src/brandTheme.css): Sakura Cream (light) and Poko Night (dark).
 * Old names stay so screens need no change: cream = canvas, card = surface, brand/brandDeep = primary.
 */
object Poko {
    /** "dark", "light" or null (follow the system), like the web's saved "nihongo-theme". Colors read it, so a switch recomposes every screen. */
    var choice by mutableStateOf<String?>(null)
    var system by mutableStateOf(false)
    val dark get() = when (choice) { "dark" -> true; "light" -> false; else -> system }
    private fun c(light: Long, night: Long) = Color(if (dark) night else light)
    val cream get() = c(0xFFFAF5ED, 0xFF171D2D)      // --ui-canvas
    val card get() = c(0xFFFFFDF9, 0xFF222A3E)       // --ui-surface
    val soft get() = c(0xFFF2E9DC, 0xFF2B354A)       // --ui-soft
    val raised get() = c(0xFFFFF5EE, 0xFF30394F)     // --ui-raised
    val ink get() = c(0xFF283149, 0xFFFFF1DF)        // --ui-ink
    val muted get() = c(0xFF726C67, 0xFFB5B7C4)      // --ui-muted
    val line get() = c(0xFFE9DDCC, 0xFF384156)       // --ui-line
    val brand get() = c(0xFFC94553, 0xFFF2B35E)      // --ui-primary
    val brandDeep get() = brand
    val onBrand get() = c(0xFFFFFAF4, 0xFF292334)    // --ui-on-primary
    val accent get() = c(0xFFA46923, 0xFFF2B35E)     // --ui-accent
    val tint get() = c(0xFFFAE9E8, 0xFF423342)       // --ui-tint
    val info get() = c(0xFF44769A, 0xFF97C0DF)       // --ui-info
    val furigana get() = c(0xFF4A7EA3, 0xFF9CC3E0)   // --ui-furigana
    val success get() = c(0xFF367558, 0xFF9BCEAC)    // --ui-success
    val successSoft get() = c(0xFFE5F1E8, 0xFF253D35)
    val error get() = c(0xFFB0394B, 0xFFF4A0AC)      // --ui-error
    val errorSoft get() = c(0xFFFBE7EA, 0xFF492E3B)
}

/** Web: saved choice ("nihongo-theme"), else the system setting. */
object ThemePref {
    fun get(context: Context): String? = context.getSharedPreferences("ui", Context.MODE_PRIVATE).getString("theme", null)
    fun set(context: Context, dark: Boolean) {
        context.getSharedPreferences("ui", Context.MODE_PRIVATE).edit().putString("theme", if (dark) "dark" else "light").apply()
        Poko.choice = if (dark) "dark" else "light"
    }
}

/** The web's --font-sans: Plus Jakarta Sans for Latin/Vietnamese; Japanese falls back to the system's Noto Sans CJK. */
@OptIn(androidx.compose.ui.text.ExperimentalTextApi::class)
private fun jakarta(w: Int) = Font(R.font.plus_jakarta_sans, FontWeight(w), variationSettings = FontVariation.Settings(FontVariation.weight(w)))
val Jakarta = FontFamily(jakarta(400), jakarta(500), jakarta(600), jakarta(700), jakarta(800))

private fun Typography.withFont(f: FontFamily): Typography {
    fun TextStyle.f() = copy(fontFamily = f)
    return copy(displayLarge.f(), displayMedium.f(), displaySmall.f(), headlineLarge.f(), headlineMedium.f(), headlineSmall.f(),
        titleLarge.f(), titleMedium.f(), titleSmall.f(), bodyLarge.f(), bodyMedium.f(), bodySmall.f(), labelLarge.f(), labelMedium.f(), labelSmall.f())
}

@Composable
fun PokoTheme(content: @Composable () -> Unit) {
    val context = androidx.compose.ui.platform.LocalContext.current
    androidx.compose.runtime.remember { ThemePref.get(context)?.let { Poko.choice = it } }
    val system = isSystemInDarkTheme()
    if (Poko.system != system) Poko.system = system
    val scheme = if (Poko.dark) darkColorScheme(
        primary = Poko.brand, onPrimary = Poko.onBrand, secondary = Poko.brand, onSecondary = Poko.onBrand,
        background = Poko.cream, onBackground = Poko.ink, surface = Poko.card, onSurface = Poko.ink,
        surfaceVariant = Poko.soft, onSurfaceVariant = Poko.muted, outline = Poko.line, outlineVariant = Poko.line,
        secondaryContainer = Poko.tint, onSecondaryContainer = Poko.brand, surfaceContainer = Poko.card,
        surfaceContainerHigh = Poko.raised, surfaceContainerHighest = Poko.soft, surfaceContainerLow = Poko.card,
        error = Poko.error, errorContainer = Poko.errorSoft,
    ) else lightColorScheme(
        primary = Poko.brand, onPrimary = Poko.onBrand, secondary = Poko.brand, onSecondary = Poko.onBrand,
        background = Poko.cream, onBackground = Poko.ink, surface = Poko.card, onSurface = Poko.ink,
        surfaceVariant = Poko.soft, onSurfaceVariant = Poko.muted, outline = Poko.line, outlineVariant = Poko.line,
        secondaryContainer = Poko.tint, onSecondaryContainer = Poko.brand, surfaceContainer = Poko.card,
        surfaceContainerHigh = Poko.raised, surfaceContainerHighest = Poko.soft, surfaceContainerLow = Poko.card,
        error = Poko.error, errorContainer = Poko.errorSoft,
    )
    val view = androidx.compose.ui.platform.LocalView.current
    val dark = Poko.dark
    if (!view.isInEditMode) androidx.compose.runtime.SideEffect {
        (view.context as? android.app.Activity)?.window?.let { w ->
            androidx.core.view.WindowCompat.getInsetsController(w, view).run { isAppearanceLightStatusBars = !dark; isAppearanceLightNavigationBars = !dark }
        }
    }
    MaterialTheme(colorScheme = scheme, typography = Typography().withFont(Jakarta)) {
        androidx.compose.runtime.CompositionLocalProvider(androidx.compose.material3.LocalContentColor provides Poko.ink, content = content)
    }
}

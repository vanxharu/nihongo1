package app.nihongo.study.nativeapp

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

object Poko {
    val brand = Color(0xFFF36A78)
    val brandDeep = Color(0xFFBE123C)
    val cream = Color(0xFFFBF5EE)
    val card = Color(0xFFFFFDFA)
    val line = Color(0xFFEDE3D6)
    val ink = Color(0xFF0F172A)
    val muted = Color(0xFF64748B)
}

@Composable
fun PokoTheme(content: @Composable () -> Unit) = MaterialTheme(
    colorScheme = lightColorScheme(
        primary = Poko.ink, onPrimary = Color.White,
        secondary = Poko.brand, onSecondary = Color.White,
        background = Poko.cream, onBackground = Poko.ink,
        surface = Poko.card, onSurface = Poko.ink,
        surfaceVariant = Color(0xFFF6EEE3), onSurfaceVariant = Poko.muted,
        outline = Poko.line,
    ),
    content = content,
)

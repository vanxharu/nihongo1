package app.nihongo.study.nativeapp

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.wrapContentSize
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.graphics.ColorMatrix
import androidx.compose.foundation.shape.GenericShape
import androidx.compose.ui.graphics.Matrix
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.graphics.vector.PathParser
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp

// web AchievementMascotIcon.tsx: rank palettes [ring light, ring dark], frames, poses per track and tints.
private val PALETTES = listOf(0xFFc9e7d4 to 0xFF6fb592, 0xFFcfe3f6 to 0xFF6a9fd1, 0xFFe0d4f7 to 0xFF9479d6, 0xFFfbd9c9 to 0xFFe0916c,
    0xFFfbe7a6 to 0xFFd9a621, 0xFFf9c6d8 to 0xFFd9628f, 0xFFbfeaf0 to 0xFF2fa4b8, 0xFFd6e2a8 to 0xFF7b9a2a, 0xFFf6b7b0 to 0xFFcf4a3d, 0xFFffe27a to 0xFFe08a00)
private val FRAMES by lazy { listOf(
    "M50 4a46 46 0 1 0 .01 0Z",
    "M30 4h40a26 26 0 0 1 26 26v40a26 26 0 0 1-26 26H30A26 26 0 0 1 4 70V30A26 26 0 0 1 30 4Z",
    "M50 3 91 26v48L50 97 9 74V26Z",
    "M50 3c14 8 29 10 42 10v34c0 25-18 41-42 50C26 88 8 72 8 47V13c13 0 28-2 42-10Z",
    "M32 4h36l28 28v36L68 96H32L4 68V32Z",
).map { PathParser().parsePathString(it).toPath() } }
private const val STAR = "M0-9l2.6 6 6.4.6-4.9 4.2 1.5 6.3L0 4.7-5.6 8l1.5-6.3-4.9-4.2 6.4-.6Z"
private const val SPARK = "M0-7C1 -2 2-1 7 0 2 1 1 2 0 7-1 2-2 1-7 0-2-1-1-2 0-7Z"
private val starPath by lazy { PathParser().parsePathString(STAR).toPath() }
private val sparkPath by lazy { PathParser().parsePathString(SPARK).toPath() }
private val TRACK_POSES = mapOf(
    "days" to listOf(16, 0, 4, 6, 17, 13, 18, 5, 8, 14), "streak" to listOf(4, 13, 6, 15, 5, 18, 19, 8, 9, 14),
    "vocab" to listOf(0, 3, 2, 11, 1, 6, 5, 17, 8, 14), "kanji" to listOf(4, 1, 3, 10, 6, 11, 5, 8, 19, 14),
    "grammar" to listOf(7, 4, 3, 12, 1, 11, 6, 5, 8, 14), "tests" to listOf(7, 1, 11, 3, 4, 6, 13, 5, 8, 14),
    "perfect" to listOf(4, 7, 6, 5, 15, 13, 17, 18, 8, 14), "roadmap" to listOf(13, 9, 18, 17, 6, 5, 15, 19, 8, 14),
    "notebook" to listOf(1, 0, 3, 11, 4, 2, 6, 19, 8, 14), "xp" to listOf(0, 6, 5, 15, 13, 18, 17, 8, 19, 14))
private val TINT = mapOf("days" to 0xFFffe3c2, "streak" to 0xFFffd2b0, "vocab" to 0xFFd9e8ff, "kanji" to 0xFFffd9dc, "grammar" to 0xFFdfe0ff,
    "tests" to 0xFFd6f1e4, "perfect" to 0xFFfff0b8, "roadmap" to 0xFFd6efff, "notebook" to 0xFFe6dcff, "xp" to 0xFFffeaa8)
// The web draws an SVG glyph per track; Android shows the closest emoji (see WEB_PARITY.md).
private val GLYPH = mapOf("days" to "🐾", "streak" to "🔥", "vocab" to "📖", "kanji" to "字", "grammar" to "🧩", "tests" to "📝",
    "perfect" to "⭐", "roadmap" to "⛰️", "notebook" to "📒", "xp" to "👑")
private val POSE_RES = intArrayOf(R.drawable.poko_pose_0, R.drawable.poko_pose_1, R.drawable.poko_pose_2, R.drawable.poko_pose_3, R.drawable.poko_pose_4,
    R.drawable.poko_pose_5, R.drawable.poko_pose_6, R.drawable.poko_pose_7, R.drawable.poko_pose_8, R.drawable.poko_pose_9, R.drawable.poko_pose_10,
    R.drawable.poko_pose_11, R.drawable.poko_pose_12, R.drawable.poko_pose_13, R.drawable.poko_pose_14, R.drawable.poko_pose_15,
    R.drawable.poko_pose_16, R.drawable.poko_pose_17, R.drawable.poko_pose_18, R.drawable.poko_pose_19)
private val GRAY = ColorFilter.colorMatrix(ColorMatrix().apply { setToSaturation(0.1f) })

/** Web's fmt(): 1000 → 1K, 1000000 → 1M. */
internal fun badgeFmt(n: Int): String = when {
    n >= 1_000_000 -> "${(n / 1_000_000.0).toString().removeSuffix(".0")}M"
    n >= 1000 -> "${(n / 1000.0).toString().removeSuffix(".0")}K"
    else -> n.toString()
}

/** A frame shape in the web's 0..100 viewBox, scaled to the box (inset like the SVG's translate(7 7) scale(.86)). */
private fun frameShape(path: Path, inset: Boolean) = GenericShape { size, _ ->
    val k = size.width / 100f
    addPath(Path().apply { addPath(path); transform(Matrix().apply { if (inset) { translate(7f * k, 7f * k); scale(0.86f * k, 0.86f * k) } else scale(k, k) }) })
}

@Composable
fun BadgeEmblem(number: Int, metric: String, threshold: Int?, unlocked: Boolean, size: Dp) {
    val r = ((number - 1) % 10).coerceIn(0, 9)
    val (light, dark) = PALETTES[r].let { Color(it.first) to Color(it.second) }
    val frame = FRAMES[r % 5]
    val pose = (TRACK_POSES[metric] ?: TRACK_POSES.getValue("days"))[r]
    val tint = Color(TINT[metric] ?: 0xFFFFFFFF)
    val inner = remember(r) { frameShape(frame, true) }
    val stars = if (r >= 3) minOf(5, r - 1) else 0
    val fs = with(LocalDensity.current) { (size * 0.12f).toSp() }
    Box(Modifier.size(size).semantics { contentDescription = "Huy hiệu $number" }.alpha(if (unlocked) 1f else 0.55f)) {
        Canvas(Modifier.size(size)) {
            val k = this.size.width / 100f
            scale(k, k, pivot = androidx.compose.ui.geometry.Offset.Zero) {
                if (r >= 8) for (i in 0 until 12) drawLine(dark.copy(alpha = 0.5f), androidx.compose.ui.geometry.Offset(50f, 50f),
                    androidx.compose.ui.geometry.Offset(50f + 62f * kotlin.math.cos(i * Math.PI / 6).toFloat(), 50f + 62f * kotlin.math.sin(i * Math.PI / 6).toFloat()), 2f)
                drawPath(frame, Brush.verticalGradient(listOf(light, dark), 0f, 100f))
            }
        }
        Box(Modifier.size(size).clip(inner).background(Brush.radialGradient(listOf(Color.White, tint))), contentAlignment = Alignment.TopCenter) {
            Image(painterResource(POSE_RES[pose]), null, Modifier.padding(top = size * 0.06f).size(size * 0.76f), colorFilter = if (unlocked) null else GRAY)
        }
        Canvas(Modifier.size(size)) {
            val k = this.size.width / 100f
            scale(k, k, pivot = androidx.compose.ui.geometry.Offset.Zero) {
                translate(7f, 7f) { scale(0.86f, 0.86f, pivot = androidx.compose.ui.geometry.Offset.Zero) { drawPath(frame, Color.White, style = Stroke(1.6f / 0.86f)) } }
                if (r >= 6) {
                    drawPath(PathParser().parsePathString("M14 70c-8-10-8-26-2-38").toPath(), dark, style = Stroke(2.6f, cap = androidx.compose.ui.graphics.StrokeCap.Round))
                    drawPath(PathParser().parsePathString("M86 70c8-10 8-26 2-38").toPath(), dark, style = Stroke(2.6f, cap = androidx.compose.ui.graphics.StrokeCap.Round))
                }
                for (i in 0 until stars) {
                    val a = if (stars == 1) Math.PI * 1.5 else Math.PI * (1.15 + 0.7 * i / maxOf(1, stars - 1))
                    translate((50 + 44 * kotlin.math.cos(a)).toFloat(), (54 + 44 * kotlin.math.sin(a)).toFloat()) {
                        scale(0.34f, 0.34f, pivot = androidx.compose.ui.geometry.Offset.Zero) {
                            drawPath(starPath, Color(0xFFffd45e)); drawPath(starPath, Color(0xFFb9770e), style = Stroke(1.4f))
                        }
                    }
                }
                if (r >= 1) listOf(16f to 28f, 84f to 24f, 90f to 52f, 10f to 52f, 78f to 12f).take(minOf(5, r + 1)).forEachIndexed { i, (x, y) ->
                    translate(x, y) { val s = 0.5f + (i % 2) * 0.25f; scale(s, s, pivot = androidx.compose.ui.geometry.Offset.Zero) {
                        drawPath(sparkPath, Color.White); drawPath(sparkPath, dark, style = Stroke(1f)) } }
                }
            }
        }
        // Corner glyph disc (translate(5 56), r 15).
        Box(Modifier.offset(size * 0.05f, size * 0.56f).size(size * 0.30f).clip(CircleShape).background(Color.White).border(size * 0.02f, dark, CircleShape),
            contentAlignment = Alignment.Center) { Text(GLYPH[metric] ?: "⭐", fontSize = fs, color = Color(0xFF2b3350), fontWeight = FontWeight.Black) }
        if (threshold != null) Box(Modifier.offset(size * 0.28f, size * 0.80f).size(size * 0.44f, size * 0.16f).clip(RoundedCornerShape(50))
            .background(dark).border(1.dp, Color.White, RoundedCornerShape(50)), contentAlignment = Alignment.Center) {
            Text(if (threshold == 0) "START" else badgeFmt(threshold), color = Color.White, fontSize = fs * 0.9f, lineHeight = fs * 0.9f, fontWeight = FontWeight.Black,
                maxLines = 1, softWrap = false, modifier = Modifier.wrapContentSize(unbounded = true))
        }
        Text(number.toString().padStart(3, '0'), color = Color.White, fontSize = fs, fontWeight = FontWeight.Black,
            modifier = Modifier.align(Alignment.TopEnd).offset(2.dp, (-2).dp).clip(RoundedCornerShape(6.dp)).background(dark).padding(horizontal = 4.dp))
    }
}

package app.nihongo.study.nativeapp

import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.graphics.vector.PathParser
import androidx.compose.ui.unit.dp
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.offset

/** The web's Lucide icons (24 × 24, stroke 2, round), from their SVG paths: no icon library needed. */
object Lucide {
    private fun icon(name: String, vararg d: String) = ImageVector.Builder(name, 24.dp, 24.dp, 24f, 24f).apply {
        d.forEach { addPath(PathParser().parsePathString(it).toNodes(), stroke = SolidColor(androidx.compose.ui.graphics.Color.Black), strokeLineWidth = 2f,
            strokeLineCap = StrokeCap.Round, strokeLineJoin = StrokeJoin.Round) }
    }.build()
    val Volume2 by lazy { icon("volume-2", "M11 5L6 9H2v6h4l5 4V5z", "M15.54 8.46a5 5 0 0 1 0 7.07", "M19.07 4.93a10 10 0 0 1 0 14.14") }
    val Home by lazy { icon("home", "M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z", "M9 22V12h6v10") }
    val BookOpen by lazy { icon("book-open", "M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z", "M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z") }
    val Languages by lazy { icon("languages", "m5 8 6 6", "m4 14 6-6 2-3", "M2 5h12", "M7 2h1", "m22 22-5-10-5 10", "M14 18h6") }
    val PenLine by lazy { icon("pen-line", "M13 21h8", "M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z") }
    val HandHeart by lazy { icon("hand-heart", "M11 14h2a2 2 0 0 0 0-4h-3c-.6 0-1.1.2-1.4.6L3 16", "m14.45 13.39 5.05-4.694C20.196 8 21 6.85 21 5.75a2.75 2.75 0 0 0-4.797-1.837.276.276 0 0 1-.406 0A2.75 2.75 0 0 0 11 5.75c0 1.2.802 2.248 1.5 2.946L16 11.95", "m2 15 6 6", "m7 20 1.6-1.4c.3-.4.8-.6 1.4-.6h4c1.1 0 2.1-.4 2.8-1.2l4.6-4.4a1 1 0 0 0-2.75-2.91") }
    val User by lazy { icon("user", "M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2", "M16 7a4 4 0 1 1-8 0a4 4 0 1 1 8 0") }
    val Headphones by lazy { icon("headphones", "M3 14h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a9 9 0 0 1 18 0v7a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3") }
    val Layers by lazy { icon("layers", "m12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z", "m22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65", "m22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65") }
    val TrendingUp by lazy { icon("trending-up", "M22 7 13.5 15.5 8.5 10.5 2 17", "M16 7h6v6") }
    val Music by lazy { icon("music", "M9 18V5l12-2v13", "M3 18a3 3 0 1 0 6 0a3 3 0 1 0-6 0", "M15 16a3 3 0 1 0 6 0a3 3 0 1 0-6 0") }
    val ListIcon by lazy { icon("list", "M3 12h.01", "M3 18h.01", "M3 6h.01", "M8 12h13", "M8 18h13", "M8 6h13") }
    val Menu by lazy { icon("menu", "M4 12h16", "M4 6h16", "M4 18h16") }
}

/** web mascot/Mascot.tsx: a Poko pose (bundled poses 0 default, 4 curious, 5 celebrating, 7 empty) with the equipped "Phụ kiện Poko" (brandTheme.css .shiba-acc). */
@androidx.compose.runtime.Composable
fun PokoMascot(pose: Int, size: androidx.compose.ui.unit.Dp) {
    val res = when (pose) { 4 -> R.drawable.poko_pose_4; 5 -> R.drawable.poko_pose_5; 7 -> R.drawable.poko_pose_7; else -> R.drawable.poko_pose_0 }
    val acc = LocalProfile.current.user["equipped"].obj()?.str("shiba").orEmpty()
    val (icon, top) = when (acc) { "shiba_ribbon" -> "🎀" to 0.02f; "shiba_sakura" -> "🌸" to 0.02f; "shiba_glasses" -> "🕶️" to 0.30f
        "shiba_hat" -> "🎩" to -0.12f; "shiba_crown" -> "👑" to -0.10f; else -> "" to 0f }
    androidx.compose.foundation.layout.Box(androidx.compose.ui.Modifier.size(size), contentAlignment = androidx.compose.ui.Alignment.TopCenter) {
        androidx.compose.foundation.Image(androidx.compose.ui.res.painterResource(res), null, androidx.compose.ui.Modifier.size(size))
        if (icon.isNotEmpty()) androidx.compose.material3.Text(icon, fontSize = with(androidx.compose.ui.platform.LocalDensity.current) { (size * 0.28f).coerceAtLeast(10.dp).toSp() },
            modifier = androidx.compose.ui.Modifier.offset(y = size * top))
    }
}

/** TalkBack name for an emoji or symbol button (it would read "gear" or "twisted rightwards arrows"). */
fun androidx.compose.ui.Modifier.a11y(label: String) = this.then(androidx.compose.ui.Modifier.semantics { contentDescription = label })


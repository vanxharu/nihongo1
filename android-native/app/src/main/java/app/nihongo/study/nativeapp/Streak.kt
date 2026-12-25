package app.nihongo.study.nativeapp

import androidx.activity.compose.BackHandler
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.systemBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.graphics.vector.PathParser
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.min
import androidx.compose.ui.unit.sp
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.sin

/** Streaks with the bigger celebration (web src/utils/streak.ts STREAK_MILESTONES). */
internal val STREAK_MILESTONES = setOf(7, 14, 30, 50, 100, 200, 365)

private val RED = Color(0xFFE5383B)
private val GOLD = Color(0xFFFFB703)
private val NAVY = Color(0xFF262A4F)
private val OFF = Color(0xFFEADFCA)
private val SPARKS = listOf(RED, GOLD, NAVY)

private val FLAME_OUT by lazy { PathParser().parsePathString("M50 4C54 22 84 38 84 72C84 98 68 114 50 114C32 114 16 98 16 72C16 56 24 46 31 38C33 46 37 50 41 50C46 40 42 22 50 4Z").toPath() }
private val FLAME_IN by lazy { PathParser().parsePathString("M51 52C54 64 68 70 68 87C68 100 60 107 50 107C40 107 32 100 32 88C32 79 38 74 42 68C44 73 46 75 48 74C51 68 49 60 51 52Z").toPath() }

/** Web StreakFlame: grey while today has no study yet, burning red once it has. [heat] (0..1) blends between the two. */
@Composable
internal fun StreakFlame(lit: Boolean, modifier: Modifier = Modifier, heat: () -> Float = { if (lit) 1f else 0f }) {
    val sway = if (lit) rememberInfiniteTransition(label = "flame").animateFloat(0f, 1f,
        infiniteRepeatable(tween(900, easing = FastOutSlowInEasing), RepeatMode.Reverse), label = "sway") else null
    Canvas(modifier.aspectRatio(100f / 118f)) {
        val h = heat(); val s = (sway?.value ?: 0f) * h
        withTransform({ scale(size.width / 100f, size.width / 100f, Offset.Zero) }) {
            scale(1f + .02f * s, 1f + .05f * s, Offset(50f, 114f)) { drawPath(FLAME_OUT, lerp(Color(0xFFC9CCD6), RED, h)) }
            scale(1f - .04f * s, 1f + .10f * s, Offset(50f, 107f)) { drawPath(FLAME_IN, lerp(Color(0xFFE6E8EE), GOLD, h)) }
        }
    }
}

/** 0..1 while the clock runs from [start] for [length] ms. */
private fun part(ms: Float, start: Int, length: Int) = ((ms - start) / length).coerceIn(0f, 1f)
/** Ends at 1 after going a little past it. */
private fun back(p: Float): Float { val q = p - 1; return 1 + 2.7f * q * q * q + 1.7f * q * q }
/** Straight lines through (time 0..1 to value) points. */
private fun keys(p: Float, vararg k: Pair<Float, Float>): Float {
    val i = k.indexOfLast { it.first <= p }.coerceIn(0, k.size - 2)
    return k[i].second + (k[i + 1].second - k[i].second) * ((p - k[i].first) / (k[i + 1].first - k[i].first)).coerceIn(0f, 1f)
}

/** What the two celebration screens share: background, jumping Poko, sparks, sound and "Tiếp tục". [big] adds the golden rays. */
@Composable
private fun CelebrationFrame(big: Boolean, confetti: Boolean, flame: Boolean, at: Int?, onClose: () -> Unit,
                             content: @Composable ColumnScope.(Animatable<Float, *>, (Int) -> Modifier) -> Unit) {
    val clock = remember { Animatable(at?.toFloat() ?: 0f) }
    val end = if (confetti) 6000 else 3400
    if (at == null) {
        LaunchedEffect(Unit) { clock.animateTo(end.toFloat(), tween(end, easing = LinearEasing)) }
        DisposableEffect(Unit) { val stop = Sfx.streak(big); onDispose(stop) }
        BackHandler(onBack = onClose)
    }
    val ready by remember { derivedStateOf { clock.value >= 2500f } }
    val rise = { start: Int -> Modifier.graphicsLayer { val p = part(clock.value, start, 400); alpha = p; translationY = (1 - p) * 18.dp.toPx() } }

    BoxWithConstraints(Modifier.fillMaxSize().background(Color(0xFFFFF7E8)).clickable(remember { MutableInteractionSource() }, null) {}
        .then(if (big) Modifier.drawBehind {
            // Milestone: slow golden rays behind Poko.
            val c = Offset(size.width / 2, size.height * .32f); val r = size.height * 1.5f; val a = part(clock.value, 2100, 500) * .22f
            if (a > 0) rotate(clock.value * .009f, c) { repeat(15) { drawArc(GOLD.copy(alpha = a), it * 24f, 12f, true, Offset(c.x - r, c.y - r), Size(r * 2, r * 2)) } }
        } else Modifier), contentAlignment = Alignment.Center) {
        val poko = min(180.dp, maxHeight * .24f)
        Column(Modifier.fillMaxSize().systemBarsPadding().padding(horizontal = 20.dp, vertical = 16.dp), horizontalAlignment = Alignment.CenterHorizontally) {
            Column(Modifier.weight(1f), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
                Box(contentAlignment = Alignment.Center) {
                    Row(verticalAlignment = Alignment.Bottom) {
                        Image(painterResource(if (big) R.drawable.poko_hero else R.drawable.poko_yatta), null, Modifier.size(poko).graphicsLayer {
                            val p = part(clock.value, 750, 900); transformOrigin = TransformOrigin(.5f, 1f)
                            translationY = keys(p, 0f to 0f, .2f to 0f, .5f to -34f, .8f to 3f, 1f to 0f).dp.toPx()
                            scaleX = keys(p, 0f to 1f, .2f to 1.08f, .5f to 1f, 1f to 1f); scaleY = keys(p, 0f to 1f, .2f to .88f, .5f to 1f, .8f to .96f, 1f to 1f)
                        })
                        if (flame) StreakFlame(true, Modifier.offset(x = (-14).dp).width(poko * .55f).graphicsLayer {
                            val p = part(clock.value, 700, 700); transformOrigin = TransformOrigin(.5f, 1f)
                            translationY = keys(p, 0f to 0f, .25f to 0f, .6f to -16f, 1f to 0f).dp.toPx()
                            scaleX = keys(p, 0f to 1f, .25f to 1.15f, .6f to 1.12f, 1f to 1f); scaleY = keys(p, 0f to 1f, .25f to .75f, .6f to 1.22f, 1f to 1f)
                        }) { part(clock.value, 750, 120) }
                    }
                    Canvas(Modifier.matchParentSize()) {
                        val p = part(clock.value, 850, 900)
                        if (p > 0f && p < 1f) repeat(14) { i ->
                            val a = i / 14f * 2 * PI.toFloat(); val out = 1 - (1 - p) * (1 - p); val r = (130 + i % 3 * 26).dp.toPx() * out
                            drawCircle(SPARKS[i % 3], 5.dp.toPx() * (.4f + .6f * p), center + Offset(cos(a) * r, sin(a) * r), alpha = ((1 - p) / .3f).coerceAtMost(1f))
                        }
                    }
                }
                content(clock, rise)
            }
            Text("TIẾP TỤC", color = Color.White, fontSize = 16.sp, fontWeight = FontWeight.Black, letterSpacing = .6.sp, textAlign = androidx.compose.ui.text.style.TextAlign.Center,
                modifier = Modifier.then(rise(2500)).widthIn(max = 380.dp).fillMaxWidth().background(Color(0xFF14172F), RoundedCornerShape(16.dp)).padding(bottom = 4.dp)
                    .background(NAVY, RoundedCornerShape(16.dp)).clickable(enabled = ready, onClick = onClose).padding(vertical = 15.dp))
        }
        if (confetti) Canvas(Modifier.fillMaxSize()) {
            repeat(36) { i ->
                val p = part(clock.value, 2200 + i % 9 * 120, 2200 + i % 5 * 200)
                if (p > 0f && p < 1f) {
                    val c = Offset((i * 37 % 100) / 100f * size.width, -20.dp.toPx() + p * (size.height + 40.dp.toPx())); val w = 9.dp.toPx(); val h = 14.dp.toPx()
                    rotate(p * 620, c) { drawRect(SPARKS[i % 3], Offset(c.x - w / 2, c.y - h / 2), Size(w, h), alpha = ((1 - p) / .15f).coerceAtMost(1f)) }
                }
            }
        }
    }
}

/**
 * Web StreakCelebration (Duolingo-like, with Poko). One clock in ms drives everything, on the beats of the sound (scripts/make-streak-sound.py):
 * 700 the flame lights, 1050 the number rolls, 1450 the week, 1900 today's dot, 2200 Poko's words, 2500 the button.
 * It stays until "Tiếp tục"; before the button shows, a tap meant for the lesson behind does nothing.
 * With animations turned off on the phone the clock jumps straight to the end. [at] freezes it for screenshots.
 */
@Composable
internal fun StreakScreen(streak: Int, studyDays: Set<String>, today: String = Profile.vnDate(), at: Int? = null, onClose: () -> Unit) {
    val big = streak in STREAK_MILESTONES
    CelebrationFrame(big, big, true, at, onClose) { clock, rise ->
        Column(Modifier.clearAndSetSemantics { liveRegion = LiveRegionMode.Polite; contentDescription = "Chuỗi $streak ngày liên tiếp" }, horizontalAlignment = Alignment.CenterHorizontally) {
            Box(Modifier.fillMaxWidth().clipToBounds(), contentAlignment = Alignment.Center) {
                Text("${streak - 1}", fontSize = 88.sp, lineHeight = 104.sp, fontWeight = FontWeight.Black, color = Color(0xFFA9ADBB), modifier = Modifier.graphicsLayer {
                    val p = part(clock.value, 950, 400); alpha = 1 - p; translationY = -p * p * size.height })
                Text("$streak", fontSize = 88.sp, lineHeight = 104.sp, fontWeight = FontWeight.Black, color = RED, modifier = Modifier.graphicsLayer {
                    val p = part(clock.value, 1050, 450); alpha = (p * 2).coerceAtMost(1f); translationY = (1 - back(p)) * size.height })
            }
            Text("ngày streak!", fontSize = 22.sp, fontWeight = FontWeight.Black, color = RED)
        }
        if (big) Text("🏅 MỐC $streak NGÀY", fontSize = 15.sp, fontWeight = FontWeight.Black, color = NAVY, modifier = Modifier.padding(top = 10.dp).graphicsLayer {
            val p = part(clock.value, 2200, 500); val s = .3f + .7f * back(p); alpha = (p * 3).coerceAtMost(1f); scaleX = s; scaleY = s; rotationZ = -8 * (1 - p)
        }.background(GOLD, RoundedCornerShape(50)).padding(horizontal = 16.dp, vertical = 6.dp))
        Row(Modifier.padding(top = 18.dp).then(rise(1450)).widthIn(max = 330.dp).fillMaxWidth().background(Color.White, RoundedCornerShape(18.dp)).padding(horizontal = 8.dp, vertical = 12.dp)) {
            val monday = Profile.epochDay(today) - Profile.mondayIndex(today)
            WEEK.forEachIndexed { i, label ->
                val day = Profile.fromEpochDay(monday + i); val now = day == today; val done = day in studyDays
                Column(Modifier.weight(1f).clearAndSetSemantics { contentDescription = "$label: ${if (done) "đã học" else "chưa học"}" }, horizontalAlignment = Alignment.CenterHorizontally) {
                    Text(label, fontSize = 12.sp, fontWeight = FontWeight.Bold, color = if (now) RED else NAVY)
                    Box(Modifier.padding(top = 4.dp).size(32.dp).graphicsLayer {
                        val s = if (now) .6f + .52f * back(part(clock.value, 1900, 500)) else 1f; scaleX = s; scaleY = s
                    }.drawBehind { drawCircle(if (!done) OFF else if (now) lerp(OFF, RED, part(clock.value, 1900, 200)) else RED) }, contentAlignment = Alignment.Center) {
                        if (done) Text("✓", color = Color.White, fontSize = 15.sp, fontWeight = FontWeight.Black,
                            modifier = Modifier.graphicsLayer { alpha = if (now) part(clock.value, 1900, 200) else 1f })
                    }
                }
            }
        }
        Text(if (big) "Poko: Bạn siêu thật đấy! Mình cùng tới mốc tiếp theo nhé 🐧" else "Poko: Giỏi lắm! Mai gặp lại nhé 🐧", fontSize = 14.sp, color = NAVY,
            textAlign = androidx.compose.ui.text.style.TextAlign.Center, modifier = Modifier.padding(top = 14.dp).then(rise(2200)))
    }
}

/** Web LessonScreen: every card of a lesson done, with the numbers of this run. Only the first try of a card counts. */
@Composable
internal fun LessonScreen(d: Reward.LessonDone, at: Int? = null, onClose: () -> Unit) {
    val answered = d.right + d.wrong
    val perfect = answered > 0 && d.wrong == 0
    val big = if (answered > 0) "${Math.round(d.right * 100f / answered)}%" else "${d.cards}"
    CelebrationFrame(perfect, true, false, at, onClose) { clock, rise ->
        val center = androidx.compose.ui.text.style.TextAlign.Center
        Text(if (perfect) "Hoàn hảo!" else "Xong bài rồi!", fontSize = 22.sp, fontWeight = FontWeight.Black, color = RED, modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite })
        Text(d.name, fontSize = 14.sp, fontWeight = FontWeight.Bold, color = NAVY, textAlign = center, maxLines = 2)
        Text(big, fontSize = 76.sp, lineHeight = 88.sp, fontWeight = FontWeight.Black, color = RED, maxLines = 1, modifier = Modifier.graphicsLayer {
            val p = part(clock.value, 1050, 450); val s = .3f + .7f * back(p); alpha = (p * 2).coerceAtMost(1f); scaleX = s; scaleY = s })
        Text(if (answered > 0) "đúng ngay lần đầu (${d.right}/$answered thẻ)" else "thẻ đã xem hết", fontSize = 14.sp, fontWeight = FontWeight.Bold, color = NAVY, textAlign = center)
        if (d.xp > 0) Text("+${d.xp} EXP", fontSize = 15.sp, fontWeight = FontWeight.Black, color = NAVY, modifier = Modifier.padding(top = 10.dp).then(rise(2200))
            .background(GOLD, RoundedCornerShape(50)).padding(horizontal = 16.dp, vertical = 6.dp))
        val time = Triple("⏱️", "%d:%02d".format(d.seconds / 60, d.seconds % 60), "Thời gian")
        val stats = if (answered > 0) listOf(Triple("✅", "${d.right}", "Đúng ngay"), Triple("💪", "${d.wrong}", "Cần ôn thêm"), Triple("🔥", "${d.best}", "Đúng liên tiếp"), time) else listOf(time)
        Column(Modifier.padding(top = 16.dp).then(rise(1450)).widthIn(max = 330.dp).fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            stats.chunked(2).forEach { row ->
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    row.forEach { (icon, value, label) ->
                        Column(Modifier.weight(1f).background(Color.White, RoundedCornerShape(16.dp)).padding(horizontal = 8.dp, vertical = 10.dp)
                            .clearAndSetSemantics { contentDescription = "$label: $value" }, horizontalAlignment = Alignment.CenterHorizontally) {
                            Text(value, fontSize = 22.sp, fontWeight = FontWeight.Black, color = RED)
                            Text("$icon $label", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = NAVY, textAlign = center)
                        }
                    }
                }
            }
        }
        Text("Poko: " + when { perfect -> "Không sai thẻ nào luôn! Siêu quá 🐧"; answered > 0 -> "Giỏi lắm! Mấy thẻ sai mình ôn lại sau nhé 🐧"; else -> "Giỏi lắm! Mình học tiếp nhé 🐧" },
            fontSize = 14.sp, color = NAVY, textAlign = center, modifier = Modifier.padding(top = 14.dp).then(rise(2200)))
    }
}

/** Web utils/lessonRun.ts: one run through a lesson; the first answer of a card counts, and a card adds at most one minute. */
internal class LessonRun(now: Long = System.currentTimeMillis()) {
    private val first = linkedMapOf<Int, Boolean>()
    private var ms = 0L
    private var since = now
    fun answer(card: Int, ok: Boolean) { first.putIfAbsent(card, ok) }
    fun leave(now: Long = System.currentTimeMillis()) { ms += (now - since).coerceIn(0, 60_000); since = now }
    fun done(name: String, cards: Int, xp: Int): Reward.LessonDone {
        var inRow = 0; var best = 0
        first.values.forEach { inRow = if (it) inRow + 1 else 0; best = maxOf(best, inRow) }
        val right = first.values.count { it }
        return Reward.LessonDone(name, cards, right, first.size - right, best, Math.round(ms / 1000f), xp)
    }
}

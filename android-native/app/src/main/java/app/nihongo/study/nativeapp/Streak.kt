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
import androidx.compose.ui.zIndex
import androidx.compose.foundation.layout.requiredWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.Spacer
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
import androidx.compose.ui.graphics.Brush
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

/** Web StreakFlame: grey while today has no study yet, burning red once it has. [heat] (0..1) blends between the two; [colors] repaint a long streak's fire. */
@Composable
internal fun StreakFlame(lit: Boolean, modifier: Modifier = Modifier, colors: Pair<Color, Color> = RED to GOLD, heat: () -> Float = { if (lit) 1f else 0f }) {
    val sway = if (lit) rememberInfiniteTransition(label = "flame").animateFloat(0f, 1f,
        infiniteRepeatable(tween(900, easing = FastOutSlowInEasing), RepeatMode.Reverse), label = "sway") else null
    Canvas(modifier.aspectRatio(100f / 118f)) {
        val h = heat(); val s = (sway?.value ?: 0f) * h
        withTransform({ scale(size.width / 100f, size.width / 100f, Offset.Zero) }) {
            scale(1f + .02f * s, 1f + .05f * s, Offset(50f, 114f)) { drawPath(FLAME_OUT, lerp(Color(0xFFC9CCD6), colors.first, h)) }
            scale(1f - .04f * s, 1f + .10f * s, Offset(50f, 107f)) { drawPath(FLAME_IN, lerp(Color(0xFFE6E8EE), colors.second, h)) }
        }
    }
}

// Web utils/celebrate.ts: how big (1 → 5) a celebration is; a longer streak or a better lesson gets more.
/** Streak: 1-2 · 3-6 · 7-29 · 30-99 · 100+. */
internal fun streakTier(streak: Int) = when { streak >= 100 -> 5; streak >= 30 -> 4; streak >= 7 -> 3; streak >= 3 -> 2; else -> 1 }
/** Lesson: <50% · 50-79% · 80-94% · 95-99% · 100%. Cards only looked at, nothing answered → 2. */
internal fun lessonTier(right: Int, answered: Int): Int {
    if (answered <= 0) return 2
    val pct = right * 100f / answered
    return when { pct >= 100 -> 5; pct >= 95 -> 4; pct >= 80 -> 3; pct >= 50 -> 2; else -> 1 }
}
/** Stars (0-3) on the lesson screen. */
internal fun lessonStars(right: Int, answered: Int): Int {
    val t = lessonTier(right, answered)
    return if (answered <= 0) 0 else when { t >= 5 -> 3; t >= 3 -> 2; t >= 2 -> 1; else -> 0 }
}
/** Title band by level, same steps as levelInfo: 0 Tập sự … 6 Huyền thoại. */
internal fun levelBand(level: Int) = when { level >= 36 -> 6; level >= 26 -> 5; level >= 19 -> 4; level >= 13 -> 3; level >= 8 -> 2; level >= 4 -> 1; else -> 0 }

/** Level up: a higher title gets more effects, a new title one step more (web levelTier). */
internal fun levelTier(from: Int, to: Int) = minOf(5, maxOf(2, levelBand(to)) + if (levelBand(from) != levelBand(to)) 1 else 0)

/** Web comeback: back after a break, the days missed and the streak that ended; null when yesterday was studied or there is no earlier day. */
internal fun comeback(studyDays: Set<String>, today: String): Pair<Int, Int>? {
    val past = studyDays.filter { it < today }.sorted()
    val last = past.lastOrNull() ?: return null
    val gap = Profile.epochDay(today) - Profile.epochDay(last)
    if (gap <= 1) return null
    return (gap - 1).toInt() to Profile.computeStreak(past.toSet(), last)
}

/** Web Welcome: a new account, or back after the streak ended. */
internal sealed interface Welcome {
    data class New(val name: String) : Welcome
    data class Back(val away: Int, val lost: Int) : Welcome
}

/** 0..1 while the clock runs from [start] for [length] ms. */
private fun part(ms: Float, start: Int, length: Int) = ((ms - start) / length).coerceIn(0f, 1f)
/** Like [part], over and over ([times] runs; 0 = forever). */
private fun loop(ms: Float, start: Int, length: Int, times: Int): Float {
    if (ms < start) return 0f
    val n = ((ms - start) / length).toInt()
    return if (times > 0 && n >= times) 1f else (ms - start - n * length) / length
}
/** Ends at 1 after going a little past it. */
private fun back(p: Float): Float { val q = p - 1; return 1 + 2.7f * q * q * q + 1.7f * q * q }
/** Straight lines through (time 0..1 to value) points. */
private fun keys(p: Float, vararg k: Pair<Float, Float>): Float {
    val i = k.indexOfLast { it.first <= p }.coerceIn(0, k.size - 2)
    return k[i].second + (k[i + 1].second - k[i].second) * ((p - k[i].first) / (k[i + 1].first - k[i].first)).coerceIn(0f, 1f)
}

private val CONFETTI = intArrayOf(0, 0, 24, 40, 60, 84)
/** Fire of a long streak (web streak.css): orange 7+, blue 30+, purple 100+. */
private fun flameColors(tier: Int) = when (tier) { 3 -> Color(0xFFFF6B00) to GOLD; 4 -> Color(0xFF3A86FF) to Color(0xFF9BE7FF); 5 -> Color(0xFF9D4EDD) to Color(0xFFFFB3F0); else -> RED to GOLD }
/** Number and label colour by tier: blue 4, purple-pink 5. */
internal fun tierInk(tier: Int) = when (tier) { 4 -> Color(0xFF1D5FD1); 5 -> Color(0xFFC026D3); else -> RED }

/**
 * What the celebration screens share: background, jumping Poko, sparks, sound and "Tiếp tục".
 * [tier] 1-5 adds effects step by step (web streak.css data-tier): confetti (2+), rays and halo (3+), fireworks and confetti that keeps falling (4+),
 * rainbow background (5). [above] goes over Poko, who then hops from the old step to the new one drawn by [content] (level up). [big] is the big version (sound, hero Poko). [readyAt] (ms) is when "Tiếp tục" shows.
 */
@Composable
private fun CelebrationFrame(tier: Int, big: Boolean, flame: Boolean, at: Int?, onClose: () -> Unit, readyAt: Int = 2500,
                             above: (@Composable ColumnScope.(Animatable<Float, *>, (Int) -> Modifier) -> Unit)? = null,
                             content: @Composable ColumnScope.(Animatable<Float, *>, (Int) -> Modifier) -> Unit) {
    val clock = remember { Animatable(at?.toFloat() ?: 0f) }
    // Tier 4+ keeps its confetti and fireworks going until "Tiếp tục".
    val end = if (tier >= 4) 120_000 else maxOf(readyAt + 500, if (CONFETTI[tier] > 0) 6000 else 3400)
    if (at == null) {
        LaunchedEffect(Unit) { clock.animateTo(end.toFloat(), tween(end, easing = LinearEasing)) }
        DisposableEffect(Unit) { val stop = Sfx.streak(big); onDispose(stop) }
        BackHandler(onBack = onClose)
    }
    val ready by remember { derivedStateOf { clock.value >= readyAt } }
    val rise = { start: Int -> Modifier.graphicsLayer { val p = part(clock.value, start, 400); alpha = p; translationY = (1 - p) * 18.dp.toPx() } }
    val bg = when (tier) {
        4 -> Brush.radialGradient(listOf(Color(0xFFFFF1C1), Color(0xFFFFE0A3), Color(0xFFFFC971)))
        5 -> Brush.radialGradient(listOf(Color(0xFFFFF6D8), Color(0xFFFFD6E8), Color(0xFFD9C8FF), Color(0xFFBCD6FF)))
        else -> androidx.compose.ui.graphics.SolidColor(Color(0xFFFFF7E8))
    }
    val rayColors = if (tier >= 5) listOf(Color(0xFFFF5FA2), GOLD, Color(0xFF7B6CFF)) else listOf(GOLD)

    BoxWithConstraints(Modifier.fillMaxSize().background(bg).clickable(remember { MutableInteractionSource() }, null) {}
        .then(if (tier >= 3) Modifier.drawBehind {
            // Slow rays behind Poko; tier 5 adds a second set turning the other way.
            val c = Offset(size.width / 2, size.height * .32f); val r = size.height * 1.5f; val a = part(clock.value, 2100, 500) * .22f
            if (a > 0) {
                rotate(clock.value * .009f, c) { repeat(15) { drawArc(rayColors[it % rayColors.size].copy(alpha = a), it * 24f, 12f, true, Offset(c.x - r, c.y - r), Size(r * 2, r * 2)) } }
                if (tier >= 5) rotate(-clock.value * .006f, c) { repeat(15) { drawArc(rayColors[(it + 1) % rayColors.size].copy(alpha = a * .7f), it * 24f + 6, 8f, true, Offset(c.x - r, c.y - r), Size(r * 2, r * 2)) } }
            }
        } else Modifier), contentAlignment = Alignment.Center) {
        val poko = min(180.dp, maxHeight * .24f)
        val climb = stepHeight(maxHeight) * .42f
        val flameWidth = poko * when { tier >= 5 -> .75f; tier >= 3 -> .65f; else -> .55f }
        Column(Modifier.fillMaxSize().systemBarsPadding().padding(horizontal = 20.dp, vertical = 16.dp), horizontalAlignment = Alignment.CenterHorizontally) {
            Column(Modifier.weight(1f), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
                if (above != null) { above(clock, rise); Spacer(Modifier.weight(1f)) }
                Box(if (above != null) Modifier.offset(y = 10.dp).zIndex(1f) else Modifier, contentAlignment = Alignment.Center) {
                    if (tier >= 3) Canvas(Modifier.matchParentSize()) {
                        // Halo: fades in at 0.8 s, then breathes.
                        val show = part(clock.value, 800, 600); val breathe = (kotlin.math.sin((clock.value - 1400) / 1800f * PI.toFloat()) + 1) / 2
                        val glow = if (tier >= 5) Color(0xFFFF8FD0) else Color(0xFFFFD166)
                        drawCircle(Brush.radialGradient(listOf(glow.copy(alpha = .65f * show), Color.Transparent), center, 130.dp.toPx() * (.85f + .3f * breathe)), 130.dp.toPx() * (.85f + .3f * breathe))
                    }
                    Row(verticalAlignment = Alignment.Bottom) {
                        Image(painterResource(if (big && above == null) R.drawable.poko_hero else R.drawable.poko_yatta), null, Modifier.size(poko).graphicsLayer {
                            if (above != null) {
                                // Crouch on the old step, jump, land on the new one at 1050 with the number's sound.
                                val q = part(clock.value, 300, 750); val fly = ((q - .15f) / .73f).coerceIn(0f, 1f); transformOrigin = TransformOrigin(.5f, 1f)
                                translationX = -128.dp.toPx() * (1 - fly)
                                translationY = climb.toPx() * (1 - fly) - 4 * 80.dp.toPx() * fly * (1 - fly)
                                scaleX = keys(q, 0f to 1f, .15f to 1.1f, .4f to .97f, .88f to 1f, .94f to 1.1f, 1f to 1f); scaleY = keys(q, 0f to 1f, .15f to .86f, .4f to 1.05f, .88f to 1f, .94f to .88f, 1f to 1f)
                                return@graphicsLayer
                            }
                            val p = part(clock.value, 750, 900); transformOrigin = TransformOrigin(.5f, 1f)
                            translationY = keys(p, 0f to 0f, .2f to 0f, .5f to -34f, .8f to 3f, 1f to 0f).dp.toPx()
                            scaleX = keys(p, 0f to 1f, .2f to 1.08f, .5f to 1f, 1f to 1f); scaleY = keys(p, 0f to 1f, .2f to .88f, .5f to 1f, .8f to .96f, 1f to 1f)
                        })
                        if (flame) StreakFlame(true, Modifier.offset(x = (-14).dp).width(flameWidth).graphicsLayer {
                            val p = part(clock.value, 700, 700); transformOrigin = TransformOrigin(.5f, 1f)
                            translationY = keys(p, 0f to 0f, .25f to 0f, .6f to -16f, 1f to 0f).dp.toPx()
                            scaleX = keys(p, 0f to 1f, .25f to 1.15f, .6f to 1.12f, 1f to 1f); scaleY = keys(p, 0f to 1f, .25f to .75f, .6f to 1.22f, 1f to 1f)
                        }, flameColors(tier)) { part(clock.value, 750, 120) }
                    }
                    Canvas(Modifier.matchParentSize()) {
                        val p = part(clock.value, 850, 900); val n = 10 + tier * 4
                        if (p > 0f && p < 1f) repeat(n) { i ->
                            val a = i / n.toFloat() * 2 * PI.toFloat(); val out = 1 - (1 - p) * (1 - p); val r = (130 + i % 3 * 26).dp.toPx() * out
                            drawCircle(SPARKS[i % 3], 5.dp.toPx() * (.4f + .6f * p), center + Offset(cos(a) * r, sin(a) * r), alpha = ((1 - p) / .3f).coerceAtMost(1f))
                        }
                    }
                }
                content(clock, rise)
            }
            Text("TIẾP TỤC", color = Color.White, fontSize = 16.sp, fontWeight = FontWeight.Black, letterSpacing = .6.sp, textAlign = androidx.compose.ui.text.style.TextAlign.Center,
                modifier = Modifier.then(rise(readyAt)).widthIn(max = 380.dp).fillMaxWidth().background(Color(0xFF14172F), RoundedCornerShape(16.dp)).padding(bottom = 4.dp)
                    .background(NAVY, RoundedCornerShape(16.dp)).clickable(enabled = ready, onClick = onClose).padding(vertical = 15.dp))
        }
        Canvas(Modifier.fillMaxSize()) {
            repeat(CONFETTI[tier]) { i ->
                val p = loop(clock.value, 2200 + i % 12 * 150, 2200 + i % 5 * 350, if (tier >= 4) 0 else 1)
                if (p > 0f && p < 1f) {
                    val c = Offset((i * 37 % 100) / 100f * size.width, -20.dp.toPx() + p * (size.height + 40.dp.toPx())); val w = 9.dp.toPx(); val h = 14.dp.toPx()
                    rotate(p * 620, c) { drawRect(SPARKS[i % 3], Offset(c.x - w / 2, c.y - h / 2), Size(w, h), alpha = ((1 - p) / .15f).coerceAtMost(1f)) }
                }
            }
            // Fireworks (tier 4+): rings of dots popping over the top of the screen.
            repeat(if (tier >= 4) (tier - 3) * 3 else 0) { f ->
                val p = loop(clock.value, 2300 + f * 600, 1200, if (tier >= 5) 0 else 2)
                if (p > 0f && p < 1f) {
                    val c = Offset((12 + (f * 37) % 76) / 100f * size.width, (8 + (f * 23) % 36) / 100f * size.height); val out = 1 - (1 - p) * (1 - p)
                    repeat(12) { i ->
                        val a = i / 12f * 2 * PI.toFloat()
                        drawCircle(SPARKS[(i + f) % 3], 3.5.dp.toPx(), c + Offset(cos(a), sin(a)) * (60.dp.toPx() * out), alpha = ((1 - p) / .4f).coerceAtMost(1f))
                    }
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
    val milestone = streak in STREAK_MILESTONES
    val tier = minOf(5, streakTier(streak) + if (milestone) 1 else 0)
    val ink = tierInk(tier)
    CelebrationFrame(tier, milestone || tier >= 4, true, at, onClose) { clock, rise ->
        Column(Modifier.clearAndSetSemantics { liveRegion = LiveRegionMode.Polite; contentDescription = "Chuỗi $streak ngày liên tiếp" }, horizontalAlignment = Alignment.CenterHorizontally) {
            Box(Modifier.fillMaxWidth().clipToBounds(), contentAlignment = Alignment.Center) {
                Text("${streak - 1}", fontSize = 88.sp, lineHeight = 104.sp, fontWeight = FontWeight.Black, color = Color(0xFFA9ADBB), modifier = Modifier.graphicsLayer {
                    val p = part(clock.value, 950, 400); alpha = 1 - p; translationY = -p * p * size.height })
                Text("$streak", fontSize = 88.sp, lineHeight = 104.sp, fontWeight = FontWeight.Black, color = ink, modifier = Modifier.graphicsLayer {
                    val p = part(clock.value, 1050, 450); alpha = (p * 2).coerceAtMost(1f); translationY = (1 - back(p)) * size.height })
            }
            Text("ngày streak!", fontSize = 22.sp, fontWeight = FontWeight.Black, color = ink)
        }
        if (milestone) Text("🏅 MỐC $streak NGÀY", fontSize = 15.sp, fontWeight = FontWeight.Black, color = NAVY, modifier = Modifier.padding(top = 10.dp).graphicsLayer {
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
        Text("Poko: " + when { milestone || tier >= 4 -> "Bạn siêu thật đấy! Mình cùng tới mốc tiếp theo nhé 🐧"; tier >= 2 -> "Lửa đang cháy to dần rồi! Mai gặp lại nhé 🐧"; else -> "Giỏi lắm! Mai gặp lại nhé 🐧" },
            fontSize = 14.sp, color = NAVY, textAlign = androidx.compose.ui.text.style.TextAlign.Center, modifier = Modifier.padding(top = 14.dp).then(rise(2200)))
    }
}

/** Web LessonScreen: every card of a lesson done, with the numbers of this run. Only the first try of a card counts; a better run gets more stars and a longer count. */
@Composable
internal fun LessonScreen(d: Reward.LessonDone, at: Int? = null, onClose: () -> Unit) {
    val answered = d.right + d.wrong
    val perfect = answered > 0 && d.wrong == 0
    val tier = lessonTier(d.right, answered)
    val stars = lessonStars(d.right, answered)
    val target = if (answered > 0) Math.round(d.right * 100f / answered) else d.cards
    val countFor = 1000 + tier * 400 // the better the run, the longer the number counts up
    val starsAt = 1050 + countFor
    val ink = tierInk(tier)
    CelebrationFrame(tier, perfect, false, at, onClose, readyAt = maxOf(2500, starsAt + 300 * stars)) { clock, rise ->
        val center = androidx.compose.ui.text.style.TextAlign.Center
        Text(if (perfect) "Hoàn hảo!" else if (tier >= 3) "Xuất sắc!" else "Xong bài rồi!", fontSize = 22.sp, fontWeight = FontWeight.Black, color = ink,
            modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite })
        Text(d.name, fontSize = 14.sp, fontWeight = FontWeight.Bold, color = NAVY, textAlign = center, maxLines = 2)
        val p = part(clock.value, 1050, countFor); val shown = Math.round(target * (1 - (1 - p) * (1 - p) * (1 - p)))
        Text(if (answered > 0) "$shown%" else "$shown", fontSize = 76.sp, lineHeight = 88.sp, fontWeight = FontWeight.Black, color = ink, maxLines = 1,
            modifier = Modifier.clearAndSetSemantics { contentDescription = if (answered > 0) "$target%" else "$target thẻ" }.graphicsLayer {
                val q = part(clock.value, 1050, 450); val s = .3f + .7f * back(q); alpha = (q * 2).coerceAtMost(1f); scaleX = s; scaleY = s })
        if (answered > 0) Row(Modifier.clearAndSetSemantics { contentDescription = "$stars trên 3 sao" }, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            repeat(3) { i ->
                val on = i < stars
                Text("★", fontSize = 40.sp, lineHeight = 44.sp, color = if (on) GOLD else Color(0xFFD8D2C6), modifier = Modifier.graphicsLayer {
                    if (on) { val q = part(clock.value, starsAt + i * 300, 500); val s = .3f + .7f * back(q); alpha = (q * 3).coerceAtMost(1f); scaleX = s; scaleY = s }
                })
            }
        }
        Text(if (answered > 0) "đúng ngay lần đầu (${d.right}/$answered thẻ)" else "thẻ đã xem hết", fontSize = 14.sp, fontWeight = FontWeight.Bold, color = NAVY, textAlign = center)
        if (d.xp > 0) Text("+${d.xp} EXP", fontSize = 15.sp, fontWeight = FontWeight.Black, color = NAVY, modifier = Modifier.padding(top = 10.dp).then(rise(starsAt))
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
        Text("Poko: " + when {
            perfect -> "Không sai thẻ nào luôn! Siêu quá 🐧"; tier >= 3 -> "Gần như hoàn hảo! Sắp chạm 100% rồi 🐧"
            answered > 0 -> "Giỏi lắm! Mấy thẻ sai mình ôn lại sau nhé 🐧"; else -> "Giỏi lắm! Mình học tiếp nhé 🐧" },
            fontSize = 14.sp, color = NAVY, textAlign = center, modifier = Modifier.padding(top = 14.dp).then(rise(2200)))
    }
}

private fun stepHeight(screen: androidx.compose.ui.unit.Dp) = min(220.dp, screen * .26f)

/** Web LevelScreen: Poko hops from the old level's step onto the new one, which turns red under its feet. */
@Composable
internal fun LevelScreen(l: Reward.LevelUp, at: Int? = null, onClose: () -> Unit) {
    val title = levelInfo(50 * (l.to - 1) * l.to).title.substringAfter(' ')
    val tier = levelTier(l.from, l.to)
    BoxWithConstraints {
        val h = stepHeight(maxHeight); val width = maxWidth
        CelebrationFrame(tier, tier >= 4, false, at, onClose, above = { clock, rise ->
            Column(Modifier.padding(top = 16.dp).semantics(mergeDescendants = true) { liveRegion = LiveRegionMode.Polite }, horizontalAlignment = Alignment.CenterHorizontally) {
                Text("Lên cấp rồi!", fontSize = 22.sp, fontWeight = FontWeight.Black, color = tierInk(tier))
                Row {
                    Text("Lv.", fontSize = 36.sp, fontWeight = FontWeight.Black, color = NAVY, modifier = Modifier.alignByBaseline())
                    Text("${l.to}", fontSize = 92.sp, lineHeight = 104.sp, fontWeight = FontWeight.Black, color = NAVY, modifier = Modifier.alignByBaseline().graphicsLayer {
                        val p = part(clock.value, 1050, 450); alpha = (p * 2).coerceAtMost(1f); translationY = (1 - back(p)) * size.height })
                }
                Text(title, fontSize = 19.sp, fontWeight = FontWeight.Black, color = NAVY)
                if (levelBand(l.from) != levelBand(l.to)) Text("🏅 Danh hiệu mới", fontSize = 14.sp, fontWeight = FontWeight.Bold, color = NAVY, modifier = Modifier.padding(top = 2.dp).then(rise(1450)))
                if (l.bonus > 0) Text("+${l.bonus} EXP thưởng", fontSize = 15.sp, fontWeight = FontWeight.Black, color = NAVY, modifier = Modifier.padding(top = 10.dp).then(rise(2200))
                    .background(GOLD, RoundedCornerShape(50)).padding(horizontal = 16.dp, vertical = 6.dp))
            }
        }) { clock, _ ->
            Row(Modifier.padding(bottom = 24.dp).requiredWidth(width).height(h).clearAndSetSemantics {}, verticalAlignment = Alignment.Bottom) {
                val ink = Color(0xFF756A52); val edge = Color(0xFFD8C9AB)
                @Composable fun Step(text: String, tall: androidx.compose.ui.unit.Dp, modifier: Modifier, align: Alignment, big: Boolean, body: () -> Color, top: () -> Color, color: () -> Color) =
                    Box(modifier.fillMaxHeight().drawBehind {
                        val y = size.height - tall.toPx(); drawRect(body(), Offset(0f, y), Size(size.width, tall.toPx())); drawRect(top(), Offset(0f, y), Size(size.width, 12.dp.toPx()))
                    }, contentAlignment = align) {
                        Text(text, fontSize = if (big) 56.sp else 32.sp, fontWeight = FontWeight.Black, color = color(), modifier = Modifier.offset(y = h - tall + 18.dp)
                            .padding(start = if (align == Alignment.TopStart) 48.dp else 0.dp, end = if (align == Alignment.TopEnd) 48.dp else 0.dp), softWrap = false)
                    }
                Step("${l.from}", h * .58f, Modifier.weight(1f), Alignment.TopEnd, false, { OFF }, { edge }, { ink })
                val lit by remember { derivedStateOf { part(clock.value, 1050, 250) } }
                Step("${l.to}", h, Modifier.width(145.dp), Alignment.TopCenter, true, { lerp(OFF, RED, lit) }, { lerp(edge, Color(0xFFFF6B61), lit) }, { lerp(ink, Color.White, lit) })
                Step("${l.to + 1}", h + 60.dp, Modifier.weight(1f), Alignment.TopStart, false, { Color(0xFFF3EAD8) }, { Color(0xFFE4D6BB) }, { ink })
            }
        }
    }
}

/** Web WelcomeScreen: a new account, or back to study after the streak ended. */
@Composable
internal fun WelcomeScreen(w: Welcome, at: Int? = null, onClose: () -> Unit) {
    val center = androidx.compose.ui.text.style.TextAlign.Center
    @Composable fun Ja(text: String, clock: Animatable<Float, *>) = Text(text, fontSize = 30.sp, fontWeight = FontWeight.Black, color = RED,
        style = androidx.compose.ui.text.TextStyle(localeList = JaLocale), modifier = Modifier.graphicsLayer {
            val p = part(clock.value, 900, 600); val s = .3f + .7f * back(p); alpha = (p * 3).coerceAtMost(1f); scaleX = s; scaleY = s })
    when (w) {
        is Welcome.New -> CelebrationFrame(4, true, false, at, onClose) { clock, rise ->
            Ja("ようこそ!", clock)
            Text(if (w.name.isNotBlank()) "Chào mừng, ${w.name}!" else "Chào mừng bạn!", fontSize = 22.sp, fontWeight = FontWeight.Black, color = RED, textAlign = center,
                modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite })
            Text("Poko sẽ học tiếng Nhật cùng bạn mỗi ngày", fontSize = 14.sp, fontWeight = FontWeight.Bold, color = NAVY, textAlign = center)
            Column(Modifier.padding(top = 16.dp).widthIn(max = 330.dp).fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf("🔥 Học mỗi ngày để giữ lửa chuỗi ngày", "⭐ Kiếm EXP để lên cấp và mở danh hiệu mới", "🎯 Mục tiêu mỗi ngày: 50 EXP").forEachIndexed { i, tip ->
                    Text(tip, fontSize = 14.sp, fontWeight = FontWeight.Bold, color = NAVY, modifier = Modifier.then(rise(1450 + i * 200)).fillMaxWidth()
                        .background(Color.White, RoundedCornerShape(14.dp)).padding(horizontal = 12.dp, vertical = 10.dp))
                }
            }
            Text("Poko: Mình bắt đầu bài đầu tiên nhé 🐧", fontSize = 14.sp, color = NAVY, textAlign = center, modifier = Modifier.padding(top = 14.dp).then(rise(2200)))
        }
        is Welcome.Back -> CelebrationFrame(3, false, true, at, onClose) { clock, rise ->
            Ja("おかえりなさい!", clock)
            Text("Mừng bạn trở lại!", fontSize = 22.sp, fontWeight = FontWeight.Black, color = RED, modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite })
            Text((if (w.away == 1) "Bạn vừa nghỉ 1 ngày" else "Bạn đã nghỉ ${w.away} ngày") + if (w.lost > 1) ", chuỗi ${w.lost} ngày đã dừng" else "",
                fontSize = 14.sp, fontWeight = FontWeight.Bold, color = NAVY, textAlign = center)
            Text("Học 1 bài hôm nay để thắp lửa mới", fontSize = 15.sp, fontWeight = FontWeight.Black, color = NAVY, textAlign = center, modifier = Modifier.padding(top = 10.dp).then(rise(2200))
                .background(GOLD, RoundedCornerShape(50)).padding(horizontal = 16.dp, vertical = 6.dp))
            Text("Poko: Nhớ bạn lắm! Mình học tiếp từ chỗ cũ nhé 🐧", fontSize = 14.sp, color = NAVY, textAlign = center, modifier = Modifier.padding(top = 14.dp).then(rise(2200)))
        }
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

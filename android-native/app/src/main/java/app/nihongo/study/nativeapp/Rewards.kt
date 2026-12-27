package app.nihongo.study.nativeapp

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.tween
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.scale
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch

private class Burst(val id: Long, val r: Reward.Burst)

/** Web RewardBurst + StreakCelebration + LevelUpCelebration + the 50 EXP goal particles, over every screen. */
@Composable
fun BoxScope.RewardOverlay(session: Session? = null) {
    val profile = LocalProfile.current
    val context = androidx.compose.ui.platform.LocalContext.current
    var welcome by remember { mutableStateOf<Welcome?>(null) }
    val bursts = remember { mutableStateListOf<Burst>() }
    var streak by remember { mutableStateOf<Int?>(null) }
    var lesson by remember { mutableStateOf<Reward.LessonDone?>(null) }
    var level by remember { mutableStateOf<Reward.LevelUp?>(null) }
    var confetti by remember { mutableStateOf(0) }
    LaunchedEffect(profile) {
        // Web App.tsx: an account made on this phone gets the welcome screen once; otherwise, once a day, "Mừng bạn trở lại"
        // after days without study, unless a streak freeze kept the streak. Read from the server's copy, not the saved one.
        session?.takeNewAccount()?.let { delay(800); welcome = Welcome.New(it); return@LaunchedEffect }
        snapshotFlow { profile.synced }.first { it }
        val today = Profile.vnDate(); val key = "backChecked_${profile.user.str("uid")}"
        val prefs = context.getSharedPreferences("rewards", android.content.Context.MODE_PRIVATE)
        if (prefs.getString(key, null) == today) return@LaunchedEffect
        prefs.edit().putString(key, today).apply()
        val days = profile.list("studyDays").mapNotNull { (it as? kotlinx.serialization.json.JsonPrimitive)?.content }.toSet()
        val before = Profile.computeStreak(days, Profile.fromEpochDay(Profile.epochDay(today) - 1))
        val back = comeback(days, today)
        if (back != null && !(before > 0 && (profile.user.int("streakFreezes") ?: 0) > 0)) { delay(800); welcome = Welcome.Back(back.first, back.second) }
    }
    LaunchedEffect(profile) {
        // Later celebrations wait for "Tiếp tục" on the welcome, streak and end-of-lesson screens.
        suspend fun afterStreak() { snapshotFlow { welcome == null && streak == null && lesson == null }.first { it } }
        profile.rewards.collect { r ->
            when (r) {
                is Reward.Burst -> { val b = Burst(System.nanoTime(), r); if (bursts.size >= 5) bursts.removeAt(0); bursts += b
                    launch { delay(1400); bursts.remove(b) } }
                is Reward.StreakUp -> streak = r.streak
                is Reward.LessonDone -> lesson = r // shown after the streak screen
                is Reward.LevelUp -> launch {
                    afterStreak(); Sfx.milestone(); delay(400)
                    level = r // LevelUpScreen closes itself after 7 s
                }
                Reward.Goal -> launch { afterStreak(); Sfx.milestone(); delay(500); confetti++ }
            }
        }
    }
    bursts.forEach { b -> key(b.id) { BurstView(b.r) } }
    if (confetti > 0) key(confetti) { Particles(listOf("🎉", "✨", "⭐", "🌸"), 24, 0.45f) }
    welcome?.let { w -> WelcomeScreen(w) { welcome = null }; return }
    if (streak == null) lesson?.let { LessonScreen(it) { lesson = null } }
    streak?.let { n ->
        StreakScreen(n, remember(n) { profile.list("studyDays").mapNotNull { (it as? kotlinx.serialization.json.JsonPrimitive)?.content }.toSet() }) { streak = null }
    }
    level?.let { l -> key(l) { LevelUpScreen(l) { if (level == l) level = null } } }
}

/** Each title band its colour and flying icons (web LevelUpCelebration BANDS); a higher level gets more rings, fireworks and stars. */
private val BANDS = listOf(140f to listOf("🌱", "🍃", "✨", "🌸"), 210f to listOf("📘", "✏️", "⭐", "✨"), 24f to listOf("🎯", "🔥", "⭐", "🎉"),
    268f to listOf("🚀", "🌟", "💫", "✨"), 48f to listOf("⚡", "💥", "✨", "⭐"), 38f to listOf("👑", "💎", "🏆", "✨"), 250f to listOf("🌌", "🪐", "🌠", "💫"))
private val CHEERS = listOf("やった!" to "Tuyệt quá!", "すごい!" to "Giỏi ghê!", "がんばったね!" to "Bạn đã cố gắng nhiều rồi!", "その調子!" to "Cứ thế mà tiến!",
    "おめでとう!" to "Chúc mừng bạn!", "天才かも!" to "Thiên tài là đây!", "最高!" to "Đỉnh nhất luôn!", "かっこいい!" to "Ngầu quá đi!")

/** Web LevelUpScreen: full screen over everything; a tap (after 1.2 s, so a tap meant for the quiz does not close it) or 7 s closes it. [at] freezes it for screenshots. */
@Composable
internal fun BoxScope.LevelUpScreen(l: Reward.LevelUp, at: Int? = null, onClose: () -> Unit) {
    val band = levelBand(l.to)
    val (baseHue, icons) = BANDS[band]
    val hue = ((baseHue + (l.to * 47) % 40 - 20) % 360 + 360) % 360 // every level a slightly different colour
    val accent = Color.hsv(hue, .55f, 1f); val deep = Color.hsv(hue, .7f, .22f)
    val title = levelInfo(levelStart(l.to)).title
    val newTitle = levelBand(l.from) != band
    val (ja, vi) = CHEERS[l.to % CHEERS.size]
    val bursts = 16 + band * 4 + (l.to % 4) * 2
    val rings = 1 + minOf(4, (band + 1) / 2 + l.to % 2)
    val fireworks = if (band >= 2) band - 1 + (if (newTitle) 2 else 0) else if (newTitle) 1 else 0
    val clock = remember { Animatable(at?.toFloat() ?: 0f) }
    if (at == null) LaunchedEffect(Unit) { clock.animateTo(7000f, tween(7000, easing = androidx.compose.animation.core.LinearEasing)); onClose() }
    val t = clock.value
    Box(Modifier.matchParentSize().background(Brush.radialGradient(listOf(deep.copy(alpha = .94f), Color(0xF00B1020))))
        .clickable(remember { MutableInteractionSource() }, null) { if (clock.value > 1200f) onClose() }
        .semantics { liveRegion = LiveRegionMode.Polite }, contentAlignment = Alignment.Center) {
        androidx.compose.foundation.Canvas(Modifier.matchParentSize()) {
            val c = center.copy(y = size.height * .4f)
            if (band == 6) drawRect(Brush.verticalGradient(listOf(Color(0x5534D399), Color(0x447C3AED), Color.Transparent), 0f, size.height * .6f))
            // Turning rays; band 3+ adds a second set the other way.
            val rayA = (t / 500f).coerceIn(0f, 1f) * .16f; val r = size.maxDimension
            rotate(t * .012f * if (l.to % 2 == 1) 1 else -1, c) { repeat(18) { drawArc(accent.copy(alpha = rayA), it * 20f, 8f + l.to % 5 * 2, true, c - Offset(r, r), Size(r * 2, r * 2)) } }
            if (band >= 3) rotate(-t * .008f, c) { repeat(18) { drawArc(Color.White.copy(alpha = rayA * .5f), it * 20f + 10, 5f, true, c - Offset(r, r), Size(r * 2, r * 2)) } }
            if (band >= 4) repeat(30) { i ->
                val tw = (kotlin.math.sin((t / 1000f + i % 10 * .25f) * 3.14f) + 1) / 2
                drawCircle(Color.White, 1.5.dp.toPx() + tw * 1.5.dp.toPx(), Offset((i * 37 + l.to * 11) % 100 / 100f * size.width, (i * 53 + l.to * 7) % 100 / 100f * size.height), alpha = .3f + .7f * tw)
            }
            repeat(rings) { i ->
                val p = ((t - 200 - i * 350) / 1600f).coerceIn(0f, 1f)
                if (p > 0f && p < 1f) drawCircle(accent, 40.dp.toPx() + p * 220.dp.toPx(), c, alpha = (1 - p) * .8f, style = androidx.compose.ui.graphics.drawscope.Stroke(4.dp.toPx() * (1 - p) + 1))
            }
            repeat(fireworks) { f ->
                val start = 1100 + f * 550
                val p = if (band == 6) ((t - start).coerceAtLeast(0f) % 1200f) / 1200f else ((t - start) / 1200f).coerceIn(0f, 1f)
                if (t > start && p > 0f && p < 1f) {
                    val fc = Offset((15 + (f * 41 + l.to * 13) % 70) / 100f * size.width, (12 + (f * 29 + l.to * 5) % 45) / 100f * size.height); val out = 1 - (1 - p) * (1 - p)
                    repeat(12) { i ->
                        val a = i / 12f * 6.283f
                        drawCircle(Color.hsv((hue + f * 50) % 360, .6f, 1f), 3.dp.toPx(), fc + Offset(kotlin.math.cos(a), kotlin.math.sin(a)) * (70.dp.toPx() * out), alpha = ((1 - p) / .4f).coerceAtMost(1f))
                    }
                }
            }
        }
        Particles(icons, bursts, 0.42f)
        Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.padding(horizontal = 24.dp)) {
            Pop { Text(title.substringBefore(' '), fontSize = 110.sp) }
            Text("LÊN CẤP!", fontSize = 18.sp, fontWeight = FontWeight.Black, color = accent, letterSpacing = 5.sp, modifier = Modifier.padding(top = 12.dp))
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("Lv.", fontSize = 40.sp, color = Color(0xFFFDE68A).copy(alpha = .8f))
                Counter(l.from, l.to) { Text("$it", fontSize = 72.sp, fontWeight = FontWeight.Black, color = Color(0xFFFCD34D)) }
            }
            Text(title.substringAfter(' '), fontSize = 20.sp, fontWeight = FontWeight.Bold, color = Color.White, modifier = Modifier.padding(top = 8.dp))
            if (newTitle) Text("🏅 DANH HIỆU MỚI", fontSize = 13.sp, fontWeight = FontWeight.Black, color = Color(0xFF1F2937), modifier = Modifier.padding(top = 8.dp)
                .alpha(((t - 1500) / 400f).coerceIn(0f, 1f)).background(Color(0xFFFCD34D), RoundedCornerShape(50)).padding(horizontal = 14.dp, vertical = 4.dp))
            Text(buildAnnotatedString {
                withStyle(androidx.compose.ui.text.SpanStyle(fontWeight = FontWeight.Black, color = Color.White, localeList = JaLocale)) { append(ja) }
                append(" $vi" + (if (l.bonus > 0) " · +${l.bonus} EXP thưởng" else "") + " 🐧")
            }, fontSize = 14.sp, color = Color(0xFFCBD5E1), textAlign = androidx.compose.ui.text.style.TextAlign.Center, modifier = Modifier.padding(top = 6.dp))
            Text("Chạm để tiếp tục", fontSize = 12.sp, color = Color(0xFF94A3B8), modifier = Modifier.padding(top = 18.dp).alpha(((t - 1200) / 400f).coerceIn(0f, 1f)))
        }
    }
}

private fun levelStart(level: Int) = 50 * (level - 1) * (level - 1) + 50 * (level - 1)

@Composable
private fun BoxScope.BurstView(r: Reward.Burst) {
    val t = remember { Animatable(0f) }
    LaunchedEffect(Unit) { t.animateTo(1f, tween(1300, easing = androidx.compose.animation.core.CubicBezierEasing(.2f, .8f, .3f, 1f))) }
    val p = t.value
    val alpha = when { p < .15f -> p / .15f; else -> 1f - (p - .15f) / .85f }
    val rise = when { p < .15f -> -60f + (p / .15f) * -50f; p < .3f -> -110f - (p - .15f) / .15f * 15f; else -> -125f - (p - .3f) / .7f * 135f }
    Column(Modifier.align(Alignment.Center).offset { IntOffset(0, (rise * 0.8f).dp.roundToPx()) }.alpha(alpha.coerceIn(0f, 1f))
        .scale(if (p < .15f) .7f + p / .15f * .38f else if (p < .3f) 1.08f - (p - .15f) / .15f * .08f else 1f)
        .semantics { liveRegion = LiveRegionMode.Polite }, horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(2.dp)) {
        if (r.xp > 0) Text("+${r.xp} EXP", fontSize = 18.sp, fontWeight = FontWeight.Black, color = Color.White,
            modifier = Modifier.background(Brush.linearGradient(listOf(Color(0xFF6366F1), Color(0xFF0EA5E9))), RoundedCornerShape(50)).padding(horizontal = 10.dp, vertical = 2.dp))
        if (r.combo) Text("Combo ×5 🔥", fontSize = 13.sp, fontWeight = FontWeight.Black, color = Color(0xFFF97316),
            modifier = Modifier.background(Color(0xFFFFF7ED), RoundedCornerShape(50)).padding(horizontal = 8.dp, vertical = 1.dp))
        r.note?.let { Text(it, fontSize = 11.sp, fontWeight = FontWeight.Black, color = Color(0xFF64748B),
            modifier = Modifier.background(Color.White, RoundedCornerShape(6.dp)).padding(horizontal = 6.dp, vertical = 1.dp)) }
    }
}

/** Scale 0 → 1.35 → 1 with a small turn, like the web's badge pop. */
@Composable
private fun Pop(content: @Composable () -> Unit) {
    val t = remember { Animatable(0f) }
    LaunchedEffect(Unit) { t.animateTo(1f, tween(800, easing = FastOutSlowInEasing)) }
    val p = t.value
    val s = if (p < .6f) p / .6f * 1.35f else 1.35f - (p - .6f) / .4f * .35f
    val rot = if (p < .6f) -12f + p / .6f * 18f else 6f - (p - .6f) / .4f * 6f
    Box(Modifier.graphicsLayer { scaleX = s; scaleY = s; rotationZ = rot }) { content() }
}

/** The number slides from [from] up to [to] after 0.7 s. */
@Composable
private fun Counter(from: Int, to: Int, text: @Composable (Int) -> Unit) {
    var shown by remember { mutableStateOf(from) }
    LaunchedEffect(to) { delay(700); shown = to }
    androidx.compose.animation.AnimatedContent(shown, transitionSpec = {
        (androidx.compose.animation.slideInVertically(tween(400)) { it } + androidx.compose.animation.fadeIn(tween(400))) togetherWith
            (androidx.compose.animation.slideOutVertically(tween(400)) { -it } + androidx.compose.animation.fadeOut(tween(400)))
    }, label = "counter") { text(it) }
}

/** Emojis flying out from the middle and fading, like the web's motion spans. */
@Composable
private fun BoxScope.Particles(icons: List<String>, count: Int, top: Float) {
    val t = remember { Animatable(0f) }
    LaunchedEffect(Unit) { delay(250); t.animateTo(1f, tween(1450, easing = FastOutSlowInEasing)) }
    val p = t.value
    if (p >= 1f) return
    Box(Modifier.matchParentSize()) {
        repeat(count) { i ->
            val a = i / count.toFloat() * 6.283f
            val dist = 150 + (i % 3) * 60
            Text(icons[i % icons.size], fontSize = 24.sp, modifier = Modifier.align(androidx.compose.ui.BiasAlignment(0f, top * 2 - 1))
                .offset { IntOffset((kotlin.math.cos(a) * dist * p).dp.roundToPx(), ((kotlin.math.sin(a) * dist - 40) * p).dp.roundToPx()) }
                .graphicsLayer { alpha = 1f - p; scaleX = .4f + .8f * p; scaleY = .4f + .8f * p })
        }
    }
}

/** Web GiftPopup: "Bạn vừa nhận quà" once per gift the admin sent; closing tells the server and reloads the wallet. */
@Composable
fun GiftPopup(hidden: Boolean) {
    val profile = LocalProfile.current
    val api = LocalApi.current
    val context = androidx.compose.ui.platform.LocalContext.current
    val prefs = remember { context.getSharedPreferences("ui", android.content.Context.MODE_PRIVATE) }
    var closed by remember { mutableStateOf(prefs.getString("gifts_seen", "")!!.split(',').filter { it.isNotEmpty() }) }
    val inbox = profile.user["giftInbox"].arr().mapNotNull { it.obj() }.filter { it.str("id") !in closed }
    var ready by remember { mutableStateOf(false) }
    LaunchedEffect(Unit) { delay(800); ready = true }
    if (!ready || inbox.isEmpty() || hidden) return
    val scope = androidx.compose.runtime.rememberCoroutineScope()
    val close = {
        closed = (closed + inbox.map { it.str("id") }).takeLast(50)
        prefs.edit().putString("gifts_seen", closed.joinToString(",")).apply()
        scope.launch { runCatching { api.post("/api/user/gifts/seen", "{}") }; profile.refresh() }
        Unit
    }
    androidx.compose.ui.window.Dialog(close) {
        Column(Modifier.background(Poko.card, RoundedCornerShape(24.dp)).padding(20.dp), horizontalAlignment = Alignment.CenterHorizontally) {
            Box(Modifier.fillMaxWidth()) {
                Text("✕", color = Poko.muted, fontSize = 18.sp, modifier = Modifier.align(Alignment.TopEnd).clickable(onClick = close).padding(4.dp).a11y("Đóng"))
            }
            coil3.compose.AsyncImage(BuildConfig.SITE + "/mail/poko/yatta.png", null, Modifier.padding(bottom = 4.dp).size(120.dp))
            Text("Quà từ Poko", color = Poko.brand, fontWeight = FontWeight.Bold, fontSize = 12.sp, letterSpacing = 1.sp)
            Text("Bạn vừa nhận quà! 🎁", fontWeight = FontWeight.Black, fontSize = 20.sp, modifier = Modifier.padding(top = 2.dp))
            Column(Modifier.padding(vertical = 10.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                inbox.flatMap { g -> g["lines"].arr().map { (it as? kotlinx.serialization.json.JsonPrimitive)?.content.orEmpty() } }.filter { it.isNotEmpty() }.forEach { l ->
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) { Text("✦", color = Poko.accent); Text(l, fontWeight = FontWeight.SemiBold, fontSize = 14.sp) }
                }
            }
            inbox.map { it.str("message") }.filter { it.isNotEmpty() }.forEach { Text("💌 $it", fontSize = 13.sp, color = Poko.ink, modifier = Modifier.padding(bottom = 6.dp)) }
            Text("Quà đã được cộng sẵn vào tài khoản của bạn.", color = Poko.muted, fontSize = 12.sp)
            Text("Nhận quà", color = Poko.onBrand, fontWeight = FontWeight.Black, fontSize = 15.sp,
                modifier = Modifier.padding(top = 12.dp).background(Poko.brand, RoundedCornerShape(14.dp)).clickable(onClick = close).padding(horizontal = 28.dp, vertical = 10.dp))
        }
    }
}

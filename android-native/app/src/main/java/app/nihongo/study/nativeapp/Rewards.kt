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
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.scale
import androidx.compose.ui.graphics.Brush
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
import kotlinx.coroutines.launch

private class Burst(val id: Long, val r: Reward.Burst)

/** Web RewardBurst + StreakCelebration + LevelUpCelebration + the 50 EXP goal particles, over every screen. */
@Composable
fun BoxScope.RewardOverlay() {
    val profile = LocalProfile.current
    val bursts = remember { mutableStateListOf<Burst>() }
    var streak by remember { mutableStateOf<Int?>(null) }
    var level by remember { mutableStateOf<Reward.LevelUp?>(null) }
    var confetti by remember { mutableStateOf(0) }
    LaunchedEffect(profile) {
        var lastStreakAt = 0L
        profile.rewards.collect { r ->
            when (r) {
                is Reward.Burst -> { val b = Burst(System.nanoTime(), r); if (bursts.size >= 5) bursts.removeAt(0); bursts += b
                    launch { delay(1400); bursts.remove(b) } }
                is Reward.StreakUp -> { streak = r.streak; lastStreakAt = System.currentTimeMillis(); launch { delay(3200); if (streak == r.streak) streak = null } }
                is Reward.LevelUp -> launch {
                    Sfx.milestone()
                    // Web: wait for the streak celebration to end first.
                    delay(if (System.currentTimeMillis() - lastStreakAt < 3000) 3400 else 400)
                    level = r; delay(3800); if (level == r) level = null
                }
                Reward.Goal -> launch { Sfx.milestone(); delay(500); confetti++ }
            }
        }
    }
    bursts.forEach { b -> key(b.id) { BurstView(b.r) } }
    if (confetti > 0) key(confetti) { Particles(listOf("🎉", "✨", "⭐", "🌸"), 24, 0.45f) }
    streak?.let { n ->
        Celebration({ streak = null }) {
            Particles(listOf("🔥", "✨"), 18, 0.45f)
            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                Pop { Text("🔥", fontSize = 120.sp) }
                Counter(n - 1, n) { Text("$it", fontSize = 72.sp, fontWeight = FontWeight.Black, color = Color(0xFFFCD34D)) }
                Text("ngày liên tiếp!", fontSize = 20.sp, fontWeight = FontWeight.Bold, color = Color.White, modifier = Modifier.padding(top = 8.dp))
                Text("Giữ lửa nhé, mai gặp lại 🐧", fontSize = 14.sp, color = Color(0xFFCBD5E1), modifier = Modifier.padding(top = 4.dp))
            }
        }
    }
    level?.let { l ->
        val title = levelInfo(levelStart(l.to)).title
        Celebration({ level = null }) {
            Particles(listOf("⭐", "✨", "🎉", "🍡"), 20, 0.42f)
            Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.padding(horizontal = 24.dp)) {
                Pop { Text(title.substringBefore(' '), fontSize = 110.sp) }
                Text("LÊN CẤP!", fontSize = 18.sp, fontWeight = FontWeight.Black, color = Color(0xFF6EE7B7), letterSpacing = 5.sp, modifier = Modifier.padding(top = 12.dp))
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Lv.", fontSize = 40.sp, color = Color(0xFFFDE68A).copy(alpha = .8f))
                    Counter(l.from, l.to) { Text("$it", fontSize = 72.sp, fontWeight = FontWeight.Black, color = Color(0xFFFCD34D)) }
                }
                Text(title.substringAfter(' '), fontSize = 20.sp, fontWeight = FontWeight.Bold, color = Color.White, modifier = Modifier.padding(top = 8.dp))
                Text((if (l.bonus > 0) "+${l.bonus} EXP thưởng · " else "") + "Poko mở tiệc mochi 🐧", fontSize = 14.sp, color = Color(0xFFCBD5E1), modifier = Modifier.padding(top = 4.dp))
            }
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

@Composable
private fun BoxScope.Celebration(onClose: () -> Unit, content: @Composable BoxScope.() -> Unit) {
    Box(Modifier.matchParentSize().background(Color(0xE60B1020)).clickable(remember { MutableInteractionSource() }, null, onClick = onClose)
        .semantics { liveRegion = LiveRegionMode.Polite }, contentAlignment = Alignment.Center, content = content)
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

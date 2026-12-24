package app.nihongo.study.nativeapp

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutHorizontally
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import kotlinx.coroutines.delay
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject

/** One floating notice of web ActivityToasts: an event, "vượt mặt bạn", a sale or a coupon. */
data class ActToast(val id: String, val at: Long, val kind: String, val text: String = "", val percent: Int = 0, val until: Long = 0,
                    val code: String = "", val left: Int = 0)

/** web data/activity.ts. */
object Activity {
    fun text(e: JsonObject): String {
        val who = e.str("name").ifEmpty { "Một học viên" }
        return when (e.str("kind")) {
            "rank" -> "$who vừa lên top ${e.str("rank")} bảng xếp hạng tuần"
            "vip" -> "$who vừa nâng cấp VIP ${e.str("plan")}"
            else -> "$who vừa lên cấp ${e.str("level")}"
        }
    }
    fun overtake(a: JsonObject): String {
        val who = a.str("by").ifEmpty { "Một học viên" }
        val count = a.str("count").toIntOrNull() ?: 1
        val more = if (count > 1) " và ${count - 1} người khác" else ""
        val rank = a.str("rank").toIntOrNull()
        return "$who$more vừa vượt mặt bạn trên bảng xếp hạng tuần${if (rank != null) ", bạn đang hạng #$rank" else ""}"
    }
    /** "2 ngày 03:14:05" / "3:14:05". */
    fun countdown(until: Long, now: Long): String {
        val s = maxOf(0L, until - now) / 1000; val d = s / 86400
        val hms = "${(s / 3600) % 24}:${"%02d".format((s / 60) % 60)}:${"%02d".format(s % 60)}"
        return if (d > 0) "$d ngày $hms" else hms
    }
    fun ago(at: Long, now: Long): String {
        val m = maxOf(0L, Math.round((now - at) / 60_000.0))
        return if (m < 1) "vừa xong" else if (m < 60) "$m phút trước" else "${Math.round(m / 60.0)} giờ trước"
    }
    val ICON = mapOf("vip" to "👑", "level" to "🎉", "rank" to "🏆", "overtaken" to "💪", "sale" to "🔥", "coupon" to "🎟️")
}

private const val POLL_MS = 45_000L
private const val FIRST_RECENT_MS = 30 * 60_000L
private const val PROMO_EVERY_MS = 15 * 60_000L
private const val LIFETIME_VIP = "9999-12-31T00:00:00.000Z"
private val ActGold = Color(0xFFE89A3C)

/** Shows one notice at a time at the top: 5 s each (9 s for a sale or coupon), 2.5 s apart; asks again every 45 s. */
@Composable
fun BoxScope.ActivityToasts(hidden: Boolean) {
    val api = LocalApi.current
    val go = LocalGo.current
    val user = LocalProfile.current.user
    val uid = user.str("uid")
    val lifetime = user.str("isVip") == "true" && user.str("vipUntil").let { it.isEmpty() || it == LIFETIME_VIP }
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    // Web keeps these per browser tab (sessionStorage); here they last while the app is open.
    val seen = remember { mutableSetOf<String>() }
    val promoAt = remember { mutableMapOf<String, Long>() }
    val queue = remember { mutableStateListOf<ActToast>() }
    var current by remember { mutableStateOf<ActToast?>(null) }
    var first by remember { mutableStateOf(true) }

    LaunchedEffect(uid, lifetime) {
        delay(4_000)
        lifecycle.repeatOnLifecycle(Lifecycle.State.RESUMED) {
            while (true) {
                val now = System.currentTimeMillis()
                val feed = runCatching { Json.parseToJsonElement(api.send("GET", "/api/activity/feed${if (uid.isNotEmpty()) "?me=$uid" else ""}")).obj() }.getOrNull()?.takeIf { it.str("success") == "true" }
                val mine = if (uid.isEmpty()) null else runCatching { Json.parseToJsonElement(api.send("GET", "/api/user/alerts")).obj() }.getOrNull()
                    ?.takeIf { it.str("success") == "true" }?.get("overtaken").obj()
                if (mine != null) queue.add(0, ActToast("overtaken-${mine.str("at")}", Srs.parseIso(mine.str("at")) ?: now, "overtaken", "${Activity.overtake(mine)}. Học thêm để giành lại nhé!"))
                if (feed != null) {
                    val events = feed["events"].arr().mapNotNull { it.obj() }
                    val fresh = events.filter { it.str("id") !in seen && it.str("mine") != "true" }.sortedBy { it.str("at") }
                    events.forEach { seen += it.str("id") }
                    val toasts = fresh.map { ActToast(it.str("id"), Srs.parseIso(it.str("at")) ?: now, it.str("kind"), Activity.text(it)) }
                    // First look: only the latest event of the last 30 minutes, not the whole day.
                    val pick = (if (first) toasts.filter { now - it.at < FIRST_RECENT_MS }.takeLast(1) else toasts.takeLast(5)).toMutableList()
                    first = false
                    val promo = feed["promo"].obj()
                    val promos = buildList {
                        promo?.get("sale").obj()?.let { s -> Srs.parseIso(s.str("until"))?.takeIf { !lifetime && it > now }?.let { u ->
                            add(ActToast("sale:${s.str("percent")}:${s.str("until")}", now, "sale", percent = s.str("percent").toDoubleOrNull()?.toInt() ?: 0, until = u)) } }
                        promo?.get("coupon").obj()?.let { c -> val left = c.str("left").toDoubleOrNull()?.toInt() ?: 0
                            if (!lifetime && left > 0) add(ActToast("coupon:${c.str("code")}", now, "coupon", c.str("text"), code = c.str("code"), left = left,
                                until = Srs.parseIso(c.str("expiresAt")) ?: 0L)) }
                    }
                    for (p in promos) {
                        if (now - (promoAt[p.id] ?: 0L) < PROMO_EVERY_MS || queue.any { it.id == p.id }) continue
                        promoAt[p.id] = now; pick += p
                    }
                    queue += pick
                }
                delay(POLL_MS)
            }
        }
    }
    // Plays the queue: one notice, then a gap.
    LaunchedEffect(Unit) {
        while (true) {
            val next = queue.firstOrNull()
            if (next == null) { delay(500); continue }
            queue.removeAt(0)
            current = next
            val shown = System.currentTimeMillis()
            while (current == next && System.currentTimeMillis() - shown < if (next.kind == "sale" || next.kind == "coupon") 9_000 else 5_000) delay(100)
            current = null
            delay(2_500)
        }
    }
    AnimatedVisibility(current != null && !hidden, Modifier.align(Alignment.TopCenter).statusBarsPadding().padding(top = 12.dp).fillMaxWidth(0.92f).widthIn(max = 320.dp),
        enter = fadeIn() + slideInVertically { -it / 4 }, exit = fadeOut() + slideOutHorizontally { it / 4 }) {
        val t = current ?: return@AnimatedVisibility
        ToastCard(t, close = { current = null }) { path -> current = null; go(path) }
    }
}

@Composable
internal fun ToastCard(t: ActToast, close: () -> Unit = {}, open: (String) -> Unit) {
    var now by remember { mutableLongStateOf(System.currentTimeMillis()) }
    if (t.until > 0) LaunchedEffect(t.id) { while (true) { delay(1000); now = System.currentTimeMillis() } }
    val bg = when (t.kind) { "vip" -> Color(0x33F59E0B); "level" -> Color(0x3310B981); "rank" -> Color(0x33EAB308); "coupon" -> Color(0x330EA5E9); else -> Color(0x33F43F5E) }
    Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(Color(0xF21B223C)).border(1.dp, ActGold.copy(alpha = 0.5f), RoundedCornerShape(16.dp))
        .padding(horizontal = 12.dp, vertical = 10.dp), verticalAlignment = Alignment.CenterVertically) {
        Box(Modifier.size(36.dp).clip(CircleShape).background(bg), Alignment.Center) { Text(Activity.ICON[t.kind] ?: "🔔", fontSize = 16.sp) }
        Column(Modifier.weight(1f).padding(horizontal = 12.dp)) {
            // Web text-amber-50 / -200 / -300 and text-sky-200 as the site theme repaints them (accent, info); the dark #1B223C card and amber-100/80 stay raw.
            val amber = Poko.accent
            val sub = Color(0xFFFEF3C7).copy(alpha = 0.8f)
            when (t.kind) {
                "sale" -> {
                    Text("Giảm ${t.percent}% tất cả gói VIP 🔥", color = Poko.accent, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                    Text(buildAnnotatedString {
                        append("Kết thúc sau "); withStyle(SpanStyle(color = amber, fontWeight = FontWeight.Bold)) { append(Activity.countdown(t.until, now)) }
                        append(" · "); withStyle(SpanStyle(color = Poko.accent, fontWeight = FontWeight.Bold, textDecoration = TextDecoration.Underline)) { append("Xem giá") }
                    }, color = sub, fontSize = 11.sp, modifier = Modifier.clickable { open("/nang-cap") })
                }
                "coupon" -> {
                    Text(buildAnnotatedString {
                        append("Mã "); withStyle(SpanStyle(color = Poko.info, fontWeight = FontWeight.Black)) { append(t.code) }; append(": ${t.text}")
                    }, color = Poko.accent, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                    Text(buildAnnotatedString {
                        append("Chỉ còn "); withStyle(SpanStyle(color = amber, fontWeight = FontWeight.Bold)) { append("%,d suất".format(t.left).replace(',', '.')) }
                        if (t.until > 0) { append(" · hết hạn sau "); withStyle(SpanStyle(color = amber, fontWeight = FontWeight.Bold)) { append(Activity.countdown(t.until, now)) } }
                        append(" · "); withStyle(SpanStyle(color = Poko.accent, fontWeight = FontWeight.Bold, textDecoration = TextDecoration.Underline)) { append("Dùng ngay") }
                    }, color = sub, fontSize = 11.sp, modifier = Modifier.clickable { open("/nang-cap?ma=${t.code}") })
                }
                else -> {
                    Text("${t.text} ${Activity.ICON[t.kind].orEmpty()}", color = Poko.accent, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                    Text(Activity.ago(t.at, System.currentTimeMillis()), color = Color(0xFFFEF3C7).copy(alpha = 0.6f), fontSize = 10.sp)
                }
            }
        }
        Text("✕", color = Color(0xFFFEF3C7).copy(alpha = 0.6f), fontSize = 14.sp, modifier = Modifier.clip(RoundedCornerShape(8.dp)).clickable(onClick = close).padding(4.dp).a11y("Đóng thông báo"))
    }
}

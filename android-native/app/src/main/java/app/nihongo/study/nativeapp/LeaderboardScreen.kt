package app.nihongo.study.nativeapp

import androidx.compose.runtime.LaunchedEffect
import kotlinx.coroutines.withContext
import kotlinx.coroutines.Dispatchers
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.border
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil3.compose.AsyncImage
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import java.text.NumberFormat
import java.util.Locale

private val TABS = listOf("week" to "Tuần", "month" to "Tháng", "total" to "Tổng EXP", "streak" to "Streak")
private val MEDAL = listOf("🥇", "🥈", "🥉")
private fun fmt(n: Int) = NumberFormat.getInstance(Locale("vi", "VN")).format(n)

/** Web's rewardLine. */
internal fun rewardLine(tab: String) = if (tab == "week" || tab == "month")
    "Top 1-3 cuối ${if (tab == "week") "tuần" else "tháng"} nhận khung avatar vàng/bạc/đồng${if (tab == "month") " có viền sáng" else ""} và huy hiệu, giữ mãi"
    else "Top 1-3 có huy hiệu vàng, bạc, đồng"

/** Web's countdown. */
internal fun countdown(endsAt: String, now: Long = System.currentTimeMillis()): String {
    val ms = (Srs.parseIso(endsAt) ?: return "") - now
    if (ms <= 0) return "đang chốt kết quả"
    val h = ms / 3_600_000
    return if (h >= 24) "còn ${h / 24} ngày ${h % 24} giờ" else "còn $h giờ ${(ms % 3_600_000) / 60_000} phút"
}

/** Web's reward banner text (data/leaderboard.ts periodLabel, badgeLabel; shop frame names). */
internal fun rewardText(r: JsonObject): Pair<String, String> {
    val rank = r.int("rank") ?: 0
    val kind = r.str("kind"); val period = r.str("period")
    val (y, rest) = period.split("-").let { it[0] to it.getOrElse(1) { "" } }
    val label = if (kind == "week") "tuần ${rest.removePrefix("W").toIntOrNull() ?: 0}/$y" else "tháng ${rest.toIntOrNull() ?: 0}/$y"
    val title = "Chúc mừng! Bạn đạt hạng $rank ${if (kind == "week") "tuần" else "tháng"} $period."
    val frame = r.str("frame")
    val rankTitle = listOf("Quán quân", "Á quân", "Hạng 3").getOrElse(rank - 1) { "Hạng $rank" }
    val body = when {
        frame.isNotEmpty() -> "Bạn nhận khung avatar $rankTitle ${if (frame.startsWith("frame_week")) "tuần" else "tháng"} và huy hiệu " +
            "${MEDAL.getOrElse(rank - 1) { "🏅" }} $rankTitle $label (xem ở trang Cá nhân)."
        (r.int("points") ?: 0) > 0 -> "Đã cộng ${fmt(r.int("points")!!)} EXP vào tài khoản."
        else -> "Đã cộng ${r.int("vipDays") ?: 0} ngày VIP."
    }
    return title to body
}

/** Web's lastSeenText. */
internal fun lastSeen(iso: String, now: Long = System.currentTimeMillis()): String {
    val t = Srs.parseIso(iso) ?: return "chưa rõ"
    val min = maxOf(0L, (now - t) / 60_000)
    return when {
        min < 5 -> "Đang online"
        min < 60 -> "$min phút trước"
        min / 60 < 24 -> "${min / 60} giờ trước"
        min / 1440 == 1L -> "hôm qua"
        min / 1440 < 30 -> "${min / 1440} ngày trước"
        else -> iso.take(10).split("-").reversed().joinToString("/")
    }
}

@Composable
fun LeaderboardScreen(modifier: Modifier) {
    val api = LocalApi.current
    val profile = LocalProfile.current
    val scope = rememberCoroutineScope()
    var tab by rememberSaveable { mutableStateOf("week") }
    val path = "/api/leaderboard?tab=$tab"
    var fresh by remember(tab) { mutableStateOf<JsonObject?>(null) }
    var error by remember(tab) { mutableStateOf<String?>(null) }
    var reload by remember { mutableStateOf(0) }
    // Cached board first, then the server; a failure shows the web's error with "Thử lại" instead of retrying silently.
    LaunchedEffect(tab, reload) {
        error = null
        if (fresh == null) fresh = withContext(Dispatchers.IO) { api.cached(path) }?.let { runCatching { kotlinx.serialization.json.Json.parseToJsonElement(it).obj() }.getOrNull() }
        runCatching { kotlinx.serialization.json.Json.parseToJsonElement(api.get(path)).obj()!! }
            .onSuccess { fresh = it }.onFailure { error = it.friendly("Không tải được bảng xếp hạng.") }
    }
    val data = fresh
    Column(modifier.fillMaxSize()) {
        LazyRow(contentPadding = PaddingValues(16.dp, 8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            items(TABS) { (k, label) -> FilterChip(tab == k, { tab = k }, { Text(label) },
                colors = FilterChipDefaults.filterChipColors(selectedContainerColor = Poko.brand.copy(alpha = 0.2f))) }
        }
        Text(rewardLine(tab) + (data?.str("endsAt")?.takeIf { it.isNotEmpty() }?.let { " · " + countdown(it) } ?: ""),
            color = Poko.muted, fontSize = 13.sp, modifier = Modifier.padding(horizontal = 16.dp))
        val me = data?.get("me").obj()
        var seen by remember { mutableStateOf(false) }
        val reward = me?.get("reward").obj()?.takeIf { !seen && (it["seen"] as? JsonPrimitive)?.booleanOrNull != true }
        if (reward != null) Row(Modifier.fillMaxWidth().padding(16.dp, 8.dp).clip(RoundedCornerShape(16.dp)).background(Color(0x1AFACC15))
            .border(1.dp, Color(0x66FACC15), RoundedCornerShape(16.dp)).padding(14.dp), verticalAlignment = Alignment.Top) {
            Text("🎁", fontSize = 22.sp, modifier = Modifier.padding(end = 10.dp))
            Column(Modifier.weight(1f)) { rewardText(reward).let { (title, body) ->
                Text(title, fontWeight = FontWeight.Bold, fontSize = 14.sp); Text(body, color = Poko.muted, fontSize = 14.sp)
                if (reward.str("frame").isNotEmpty()) { val go = LocalGo.current
                    Text("Đổi khung", color = Poko.accent, fontWeight = FontWeight.Bold, fontSize = 14.sp, textDecoration = androidx.compose.ui.text.style.TextDecoration.Underline,
                        modifier = Modifier.clickable { go("/shop") }.padding(vertical = 6.dp)) } } }
            TextButton({ seen = true; scope.launch { runCatching { api.post("/api/leaderboard/reward-seen", "{}") } } },
                colors = androidx.compose.material3.ButtonDefaults.textButtonColors(containerColor = Poko.accent, contentColor = Poko.onBrand)) { Text("Tuyệt!", fontSize = 12.sp, fontWeight = FontWeight.Bold) }
        }
        error?.let { e ->
            Row(Modifier.fillMaxWidth().padding(16.dp, 8.dp).clip(RoundedCornerShape(16.dp)).border(1.dp, Poko.line, RoundedCornerShape(16.dp)).padding(16.dp),
                verticalAlignment = Alignment.CenterVertically) {
                Text(e, fontSize = 14.sp, modifier = Modifier.weight(1f))
                Text("↻ Thử lại", color = Poko.accent, fontWeight = FontWeight.Bold, fontSize = 14.sp,
                    modifier = Modifier.clickable(role = androidx.compose.ui.semantics.Role.Button) { reload++ }.padding(start = 12.dp))
            }
        }
        Board(data, tab, profile.user.str("uid"), Modifier.weight(1f))
        if (me == null) Text("Đang tải hạng của bạn…", color = Poko.muted, fontSize = 13.sp,
            modifier = Modifier.fillMaxWidth().background(Poko.card).padding(16.dp, 12.dp))
        if (me != null) Row(Modifier.fillMaxWidth().background(Poko.card).padding(16.dp, 8.dp), verticalAlignment = Alignment.CenterVertically) {
            val hidden = (me["hidden"] as? JsonPrimitive)?.booleanOrNull == true
            Text(if (hidden) "Bạn đang ẩn khỏi bảng xếp hạng (không nhận thưởng top)."
                else "Hạng của bạn: ${me.int("rank")?.let { "#$it" } ?: "chưa có"} · ${fmt(me.int("score") ?: 0)} ${if (tab == "streak") "ngày" else "EXP"}",
                fontSize = 13.sp, modifier = Modifier.weight(1f))
            TextButton({ scope.launch { runCatching {
                api.post("/api/leaderboard/visibility", JsonObject(mapOf("hidden" to JsonPrimitive(!hidden))).toString())
                fresh = kotlinx.serialization.json.Json.parseToJsonElement(api.get(path)).obj()
            } } }) {
                Text(if (hidden) "Hiện lại tên tôi" else "Ẩn tôi khỏi bảng", fontSize = 12.sp)
            }
        }
    }
}

@Composable
internal fun Board(data: JsonObject?, tab: String, uid: String, modifier: Modifier) {
    // null while this tab's board is still loading: no "nobody yet" message before the data arrives.
    val rows = data?.takeIf { it.str("tab") == tab }?.let { d -> d["leaderboard"].arr().mapNotNull { it.obj() } }
    LazyColumn(modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        if (rows != null && rows.isEmpty()) item { Text("Chưa có ai trên bảng ${TABS.first { it.first == tab }.second.lowercase()}. Học một bài để là người đầu tiên!", color = Poko.muted) }
        items(rows.orEmpty(), key = { it.str("id") }) { e ->
            val rank = e.int("rank") ?: 0
            val mine = e.str("id") == uid
            val seen = lastSeen(e.str("lastSeenAt"))
            Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(if (mine) Poko.brand.copy(alpha = 0.12f) else Poko.card).padding(12.dp),
                verticalAlignment = Alignment.CenterVertically) {
                Text(if (rank in 1..3) MEDAL[rank - 1] else "$rank", fontWeight = FontWeight.ExtraBold, fontSize = 18.sp, modifier = Modifier.width(36.dp))
                Avatar(e.str("avatar"), 40, e.str("frame").ifEmpty { null })
                Column(Modifier.weight(1f).padding(horizontal = 10.dp)) {
                    Text(e.str("name") + (if (mine) " (bạn)" else "") + (if ((e["isVip"] as? JsonPrimitive)?.booleanOrNull == true) " 👑" else ""),
                        fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    Text(listOf(e.str("level"), e.str("badge"), if (seen == "Đang online") "● Đang online" else "Online $seen").filter { it.isNotEmpty() }.joinToString(" · "),
                        color = if (seen == "Đang online") Poko.success else Poko.muted, fontSize = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                }
                Column(horizontalAlignment = Alignment.End) {
                    Text((if (tab == "streak") "🔥" else "") + fmt(e.int("score") ?: 0), fontWeight = FontWeight.ExtraBold)
                    Text(if (tab == "streak") "ngày" else "EXP", color = Poko.muted, fontSize = 10.sp)
                }
            }
        }
    }
}

/** An avatar: an emoji, a site path, a link or an uploaded data: URI (the web stores uploads as base64). */
@Composable
internal fun Avatar(a: String, size: Int, frame: String? = null) {
    val img: Any? = remember(a) {
        when {
            a.startsWith("data:") -> runCatching { android.util.Base64.decode(a.substringAfter(","), android.util.Base64.DEFAULT) }.getOrNull()
            a.startsWith("/") -> BuildConfig.SITE + a
            a.startsWith("http") -> a
            else -> null
        }
    }
    // Web brandTheme.css frame_* box-shadows as rings: inner gap then the frame color.
    val ring = FRAMES[frame]
    Box(Modifier.then(if (ring != null) Modifier.border(2.dp, Color(ring.second), CircleShape).padding(2.dp).border(2.dp, Color(ring.first), CircleShape) else Modifier)
        .size(size.dp).clip(CircleShape).background(Poko.cream), contentAlignment = Alignment.Center) {
        if (img != null) AsyncImage(img, null, contentScale = ContentScale.Crop, modifier = Modifier.fillMaxSize())
        else Text(a.takeIf { it.isNotEmpty() && it.length <= 8 && !it.startsWith("data:") } ?: "🎓", fontSize = (size / 2).sp)
    }
}

/** frame id to (inner ring, outer ring) from brandTheme.css. */
private val FRAMES = mapOf(
    "frame_sakura" to (0xFFFFFFFF to 0xFFF4A6C0), "frame_matcha" to (0xFFFFFFFF to 0xFF7FB069), "frame_night" to (0xFF312E81 to 0xFF818CF8),
    "frame_fire" to (0xFFF97316 to 0xFFFBBF24), "frame_gold" to (0xFFFDE68A to 0xFFD4A017),
    "frame_week_1" to (0xFFFFF7D6 to 0xFFE0A800), "frame_week_2" to (0xFFF8FAFC to 0xFFA3ACB9), "frame_week_3" to (0xFFFDEEE0 to 0xFFC27A3A),
    "frame_month_1" to (0xFFE0A800 to 0xFFFDE68A), "frame_month_2" to (0xFF94A3B8 to 0xFFE2E8F0), "frame_month_3" to (0xFFB8692E to 0xFFF3C9A0),
    "frame_event_sakura" to (0xFFEC6F9C to 0xFFFBCFE0), "frame_event_star" to (0xFF6366F1 to 0xFFFDE68A), "frame_event_fire" to (0xFFEA580C to 0xFFFDBA74),
).mapValues { (_, v) -> v.first.toInt() to v.second.toInt() }

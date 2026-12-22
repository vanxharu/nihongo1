package app.nihongo.study.nativeapp

import androidx.compose.foundation.background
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
    val data = fresh ?: rememberData(path) { e: JsonElement -> e.obj() }
    Column(modifier.fillMaxSize()) {
        LazyRow(contentPadding = PaddingValues(16.dp, 8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            items(TABS) { (k, label) -> FilterChip(tab == k, { tab = k }, { Text(label) },
                colors = FilterChipDefaults.filterChipColors(selectedContainerColor = Poko.brand.copy(alpha = 0.2f))) }
        }
        Board(data, tab, profile.user.str("uid"), Modifier.weight(1f))
        val me = data?.get("me").obj()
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
    val rows = data?.takeIf { it.str("tab") == tab }?.get("leaderboard").arr().mapNotNull { it.obj() }
    LazyColumn(modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        if (rows != null && rows.isEmpty()) item { Text("Chưa có ai trên bảng ${TABS.first { it.first == tab }.second.lowercase()}. Học một bài để là người đầu tiên!", color = Poko.muted) }
        items(rows.orEmpty(), key = { it.str("id") }) { e ->
            val rank = e.int("rank") ?: 0
            val mine = e.str("id") == uid
            val seen = lastSeen(e.str("lastSeenAt"))
            Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(if (mine) Poko.brand.copy(alpha = 0.12f) else Poko.card).padding(12.dp),
                verticalAlignment = Alignment.CenterVertically) {
                Text(if (rank in 1..3) MEDAL[rank - 1] else "$rank", fontWeight = FontWeight.ExtraBold, fontSize = 18.sp, modifier = Modifier.width(36.dp))
                Avatar(e.str("avatar"), 40)
                Column(Modifier.weight(1f).padding(horizontal = 10.dp)) {
                    Text(e.str("name") + (if (mine) " (bạn)" else "") + (if ((e["isVip"] as? JsonPrimitive)?.booleanOrNull == true) " 👑" else ""),
                        fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    Text(listOf(e.str("level"), e.str("badge"), if (seen == "Đang online") "● Đang online" else "Online $seen").filter { it.isNotEmpty() }.joinToString(" · "),
                        color = if (seen == "Đang online") Color(0xFF16A34A) else Poko.muted, fontSize = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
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
internal fun Avatar(a: String, size: Int) {
    val img: Any? = remember(a) {
        when {
            a.startsWith("data:") -> runCatching { android.util.Base64.decode(a.substringAfter(","), android.util.Base64.DEFAULT) }.getOrNull()
            a.startsWith("/") -> BuildConfig.SITE + a
            a.startsWith("http") -> a
            else -> null
        }
    }
    Box(Modifier.size(size.dp).clip(CircleShape).background(Poko.cream), contentAlignment = Alignment.Center) {
        if (img != null) AsyncImage(img, null, contentScale = ContentScale.Crop, modifier = Modifier.fillMaxSize())
        else Text(a.takeIf { it.isNotEmpty() && it.length <= 8 && !it.startsWith("data:") } ?: "🎓", fontSize = (size / 2).sp)
    }
}

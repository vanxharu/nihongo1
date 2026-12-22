package app.nihongo.study.nativeapp

import android.content.Context
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil3.compose.AsyncImage
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.doubleOrNull

/** Web utils/watchProgress: position per video every 5 s, watched at 90 %, "Xem tiếp" offer. Kept on this device. */
internal object WatchProgress {
    data class Entry(val t: Double, val d: Double, val watched: Boolean)
    private fun prefs(c: Context) = c.getSharedPreferences("shadowing", Context.MODE_PRIVATE)
    fun all(c: Context): Map<String, Entry> = runCatching {
        Json.parseToJsonElement(prefs(c).getString("watch", "{}")!!).obj()!!.mapValues { (_, v) ->
            val o = v.obj(); Entry((o?.get("t") as? JsonPrimitive)?.doubleOrNull ?: 0.0, (o?.get("d") as? JsonPrimitive)?.doubleOrNull ?: 0.0,
                (o?.get("watched") as? JsonPrimitive)?.booleanOrNull == true)
        }
    }.getOrDefault(emptyMap())
    private fun write(c: Context, m: Map<String, Entry>) = prefs(c).edit().putString("watch", JsonObject(m.mapValues { (_, e) ->
        JsonObject(mapOf("t" to JsonPrimitive(e.t), "d" to JsonPrimitive(e.d), "watched" to JsonPrimitive(e.watched), "at" to JsonPrimitive(System.currentTimeMillis())))
    }).toString()).apply()
    fun save(c: Context, id: String, t: Double, d: Double) {
        if (id.isEmpty() || t < 0 || d <= 0) return
        val m = all(c).toMutableMap(); val prev = m[id]
        m[id] = Entry(minOf(t, d), d, prev?.watched == true || t >= d * 0.9); write(c, m)
    }
    fun setWatched(c: Context, id: String, watched: Boolean) {
        val m = all(c).toMutableMap(); val prev = m[id]
        m[id] = Entry(if (watched) prev?.t ?: 0.0 else 0.0, prev?.d ?: 0.0, watched); write(c, m)
    }
    /** Offer to resume after 10 s watched and before the last 15 s. */
    fun resumeAt(e: Entry?): Double = if (e != null && !e.watched && e.t > 10 && (e.d == 0.0 || e.t < e.d - 15)) e.t else 0.0
}

/** Web parseShadowingVideoId: a YouTube link or the 11-character id. */
internal fun parseVideoId(input: String): String? {
    val s = input.trim()
    if (Regex("^[A-Za-z0-9_-]{11}$").matches(s)) return s
    return Regex("(?:v=|youtu\\.be/|/embed/|/shorts/|/live/)([A-Za-z0-9_-]{11})").find(s)?.groupValues?.get(1)
}

internal fun fmtDuration(sec: Double): String { val s = sec.toInt(); return if (s >= 3600) "%d:%02d:%02d".format(s / 3600, s / 60 % 60, s % 60) else "%d:%02d".format(s / 60, s % 60) }

private fun isNew(createdAt: String): Boolean = runCatching {
    val t = java.time.Instant.parse(createdAt).toEpochMilli(); val now = System.currentTimeMillis()
    now - t < 14 * 86_400_000L && now >= t
}.getOrDefault(false)

@Composable
private fun Cover(v: JsonObject, watch: WatchProgress.Entry?, featured: Boolean = false) {
    val pct = if (watch?.watched == true) 100 else if (watch != null && watch.d > 0) minOf(100, Math.round(100 * watch.t / watch.d).toInt()) else 0
    Box(Modifier.fillMaxWidth().aspectRatio(16 / 9f).clip(RoundedCornerShape(10.dp)).background(Poko.soft).border(1.dp, Poko.line, RoundedCornerShape(10.dp))) {
        AsyncImage(v.str("thumbnail").ifEmpty { "https://i.ytimg.com/vi/${v.str("id")}/mqdefault.jpg" }, null, contentScale = ContentScale.Crop, modifier = Modifier.fillMaxSize())
        Row(Modifier.padding(6.dp), horizontalArrangement = Arrangement.spacedBy(4.dp)) {
            Tag(v.str("level"), Color(0xCC000000), Color.White)
            if (isNew(v.str("createdAt"))) Tag("Mới", Color(0xFFEF4444), Color.White)
        }
        if (v.str("duration").isNotEmpty()) Tag(v.str("duration"), Color(0xCC000000), Color.White, Modifier.align(Alignment.BottomEnd).padding(6.dp))
        if (featured) Box(Modifier.align(Alignment.Center).size(52.dp).clip(CircleShape).background(Color(0xE6FFFFFF)), contentAlignment = Alignment.Center) {
            Text("▶", color = Poko.brand, fontSize = 22.sp)
        }
        if (watch?.watched == true) Tag("✓ Đã xem", Poko.success, Color.White, Modifier.align(Alignment.BottomStart).padding(6.dp))
        else if (pct > 0) Tag("Đang xem $pct%", Color(0xCC000000), Color.White, Modifier.align(Alignment.BottomStart).padding(6.dp))
        if (pct > 0) Box(Modifier.align(Alignment.BottomStart).fillMaxWidth().height(3.dp).background(Color(0x66FFFFFF))
            .semantics { contentDescription = if (watch?.watched == true) "Đã xem" else "Đã xem $pct%" }) {
            Box(Modifier.fillMaxHeight().fillMaxWidth(pct / 100f).background(Color(0xFFEF4444)))
        }
    }
}

@Composable
private fun Tag(t: String, bg: Color, fg: Color, modifier: Modifier = Modifier) =
    Text(t, color = fg, fontSize = 10.sp, fontWeight = FontWeight.Bold, modifier = modifier.clip(RoundedCornerShape(4.dp)).background(bg).padding(5.dp, 1.dp))

@Composable
private fun Act(label: String, primary: Boolean, enabled: Boolean = true, modifier: Modifier = Modifier, onClick: () -> Unit) =
    Text(label, color = if (primary) Poko.onBrand else Poko.ink, fontSize = 12.sp, fontWeight = FontWeight.SemiBold,
        modifier = modifier.clip(RoundedCornerShape(9.dp)).background(if (primary) Poko.brand else Poko.soft)
            .clickable(enabled = enabled, role = Role.Button, onClick = onClick).padding(12.dp, 9.dp))

/** Web ShadowingLibrary: banner, channel header, topic tabs with search, level filter, "Gợi ý hôm nay", a section per source, "Video của tôi". */
@Composable
internal fun ShadowingLibrary(videos: List<JsonObject>, personal: List<JsonObject>, progress: Map<String, WatchProgress.Entry>, modifier: Modifier,
                              onOpen: (String, String) -> Unit, onUrl: (String) -> String?) {
    var tab by rememberSaveable { mutableStateOf("home") }
    var query by rememberSaveable { mutableStateOf("") }
    var level by rememberSaveable { mutableStateOf("") }
    var url by rememberSaveable { mutableStateOf("") }
    var urlError by remember { mutableStateOf<String?>(null) }
    val expanded = remember { mutableStateMapOf<String, Boolean>() }
    val sources = videos.map { it.str("source") }.distinct()
    val search = query.trim().lowercase()
    val levels = listOf("N5", "N4", "N3", "N2", "N1").filter { l -> videos.any { it.str("level") == l } }
    val filtered = videos.filter { v -> (tab == "home" || tab == v.str("source")) && (level.isEmpty() || v.str("level") == level) &&
        (search.isEmpty() || "${v.str("title")} ${v.str("source")} ${v.str("code")} ${v.str("level")}".lowercase().contains(search)) }
    val feature = filtered.firstOrNull()
    fun title(v: JsonObject) = (if (v.str("code").isNotEmpty()) "${v.str("code")} · " else "") + v.str("title")
    LazyColumn(modifier.fillMaxSize(), contentPadding = androidx.compose.foundation.layout.PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        item {
            Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(Brush.linearGradient(listOf(Poko.brand, Color(0xFF705BE7))))
                .padding(18.dp, 14.dp), verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text("ようこそ!", color = Color(0xFFFFE99D), fontSize = 24.sp, fontWeight = FontWeight.Black)
                    Text("Shadowing", color = Poko.onBrand, fontSize = 24.sp, fontWeight = FontWeight.ExtraBold)
                    Text("& Chép chính tả", color = Poko.onBrand, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                }
                Image(painterResource(R.drawable.poko_music), "Poko đeo tai nghe", Modifier.size(96.dp))
                Column(horizontalAlignment = Alignment.End, verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Tag("LUYỆN NGHE", Color.White, Poko.brandDeep); Tag("SHADOWING", Color(0xFFFFE99D), Color(0xFF553E2A)); Tag("DICTATION", Color.White, Poko.brandDeep)
                    Text("Nghe kỹ · Nói tự tin", color = Poko.onBrand, fontSize = 10.sp)
                }
            }
        }
        item {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.size(72.dp).clip(CircleShape).background(Poko.soft).border(1.dp, Poko.line, CircleShape), contentAlignment = Alignment.Center) {
                    Image(painterResource(R.drawable.poko_music), null, Modifier.size(58.dp))
                }
                Column(Modifier.padding(start = 14.dp)) {
                    Text("Shadowing & Chép chính tả", fontSize = 20.sp, fontWeight = FontWeight.ExtraBold)
                    Text("PokoNihongo · ${sources.size} chủ đề · ${videos.size} video", color = Poko.muted, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                }
            }
            Text("Luyện nghe, nói theo từng câu và chép chính tả cùng video tiếng Nhật có phụ đề.", color = Poko.muted, fontSize = 12.sp, modifier = Modifier.padding(top = 6.dp))
            Row(Modifier.padding(top = 10.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Act("🎧 Bắt đầu Shadowing", true, videos.isNotEmpty()) { videos.firstOrNull()?.let { onOpen(it.str("id"), "shadowing") } }
                Act("✎ Chép chính tả", false, videos.isNotEmpty()) { videos.firstOrNull()?.let { onOpen(it.str("id"), "dictation") } }
            }
        }
        item {
            Column {
                LazyRow(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                    items(listOf("home" to "Trang chủ", "personal" to "Video của tôi") + sources.map { it to it }) { (id, label) ->
                        val on = tab == id
                        Column(Modifier.clickable(role = Role.Button) { tab = id }.semantics { contentDescription = "Chủ đề luyện nghe: $label" }) {
                            Text(label, color = if (on) Poko.brand else Poko.muted, fontSize = 12.sp, fontWeight = if (on) FontWeight.Bold else FontWeight.Normal, modifier = Modifier.padding(10.dp, 10.dp))
                            Box(Modifier.height(2.dp).fillMaxWidth().background(if (on) Poko.brand else Color.Transparent))
                        }
                    }
                }
                Box(Modifier.fillMaxWidth().height(1.dp).background(Poko.line))
                OutlinedTextField(query, { query = it }, placeholder = { Text("Tìm bài nghe…", fontSize = 13.sp) }, singleLine = true, leadingIcon = { Text("🔍") },
                    shape = RoundedCornerShape(12.dp), modifier = Modifier.fillMaxWidth().padding(top = 8.dp).semantics { contentDescription = "Tìm bài nghe" })
            }
        }
        if (tab != "personal" && levels.size > 1) item {
            LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.semantics { contentDescription = "Lọc theo cấp độ" }) {
                items(listOf("") + levels) { l ->
                    val on = level == l
                    Text(l.ifEmpty { "Mọi cấp độ" }, color = if (on) Poko.onBrand else Poko.ink, fontSize = 12.sp, fontWeight = FontWeight.SemiBold,
                        modifier = Modifier.clip(RoundedCornerShape(50)).background(if (on) Poko.brand else Poko.soft).clickable(role = Role.Button) { level = l }.padding(12.dp, 6.dp))
                }
            }
        }
        if (tab == "personal") {
            item {
                Text("Video của tôi", fontSize = 18.sp, fontWeight = FontWeight.Bold)
                Text("Dán link YouTube để luyện nghe hoặc soạn phụ đề của riêng bạn.", color = Poko.muted, fontSize = 12.sp)
                OutlinedTextField(url, { url = it; urlError = null }, label = { Text("Đường dẫn video YouTube") }, placeholder = { Text("Dán link YouTube hoặc ID video…") },
                    singleLine = true, shape = RoundedCornerShape(12.dp), modifier = Modifier.fillMaxWidth().padding(top = 8.dp))
                Act("🔗 Mở video", true, url.isNotBlank(), Modifier.padding(top = 8.dp)) { urlError = onUrl(url) }
                urlError?.let { Text(it, color = Poko.error, fontSize = 12.sp, modifier = Modifier.padding(top = 6.dp)) }
            }
            val mine = personal.filter { search.isEmpty() || it.str("title").lowercase().contains(search) }
            if (personal.isEmpty()) item {
                Column(Modifier.fillMaxWidth().padding(24.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                    Text("🎬", fontSize = 30.sp); Text("Chưa có video riêng", fontWeight = FontWeight.Bold)
                    Text("Video đã lưu trong tài khoản của bạn sẽ xuất hiện tại đây.", color = Poko.muted, fontSize = 12.sp)
                }
            } else items(mine, key = { "p" + it.str("videoId") }) { v ->
                Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(Poko.card).clickable(role = Role.Button) { onOpen(v.str("videoId"), "shadowing") }.padding(12.dp),
                    verticalAlignment = Alignment.CenterVertically) {
                    Text("▶", color = Poko.brand, modifier = Modifier.padding(end = 10.dp))
                    Text(v.str("title"), fontWeight = FontWeight.SemiBold, modifier = Modifier.weight(1f), maxLines = 2)
                    v.int("cueCount")?.let { Text("$it câu", color = Poko.muted, fontSize = 11.sp) }
                }
            }
        } else {
            item {
                if (feature == null) Column(Modifier.fillMaxWidth().padding(24.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                    Text("🎧", fontSize = 30.sp); Text("Chưa tìm thấy bài nghe", fontWeight = FontWeight.Bold, fontSize = 16.sp)
                    Text("Thử tìm bằng tên bài, nguồn video hoặc chọn cấp độ khác.", color = Poko.muted, fontSize = 12.sp)
                } else Column(Modifier.semantics { contentDescription = "Bài nghe nổi bật" }) {
                    Box(Modifier.clickable(role = Role.Button) { onOpen(feature.str("id"), "shadowing") }) { Cover(feature, progress[feature.str("id")], featured = true) }
                    Text("GỢI Ý HÔM NAY", color = Poko.brand, fontSize = 11.sp, fontWeight = FontWeight.ExtraBold, letterSpacing = 1.sp, modifier = Modifier.padding(top = 10.dp))
                    Text(title(feature), fontSize = 18.sp, fontWeight = FontWeight.ExtraBold)
                    Text("🎧 ${feature.str("level")} · ${feature.str("duration").ifEmpty { "Video luyện nghe" }}${feature.int("cueCount")?.takeIf { it > 0 }?.let { " · $it câu" } ?: ""} · ${feature.str("source")}",
                        color = Poko.muted, fontSize = 12.sp)
                    if (feature.str("description").isNotEmpty()) Text(feature.str("description"), fontSize = 13.sp, modifier = Modifier.padding(top = 4.dp))
                    Text("Nghe từng câu, nói theo phụ đề rồi chuyển sang chép chính tả để kiểm tra khả năng nghe.", color = Poko.muted, fontSize = 12.sp, modifier = Modifier.padding(top = 4.dp))
                    Row(Modifier.padding(top = 10.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Act("Bắt đầu luyện →", true) { onOpen(feature.str("id"), "shadowing") }
                        Act("✎ Chép chính tả", false) { onOpen(feature.str("id"), "dictation") }
                    }
                }
            }
            sources.filter { tab == "home" || tab == it }.forEach { source ->
                val list = filtered.filter { it.str("source") == source }
                if (list.isEmpty()) return@forEach
                item(key = "s$source") {
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text(source, fontSize = 16.sp, fontWeight = FontWeight.ExtraBold)
                            Text("  ${list.size} bài nghe", color = Poko.muted, fontSize = 12.sp, modifier = Modifier.weight(1f))
                            Act("▶ Bắt đầu chủ đề", false) { onOpen(list[0].str("id"), "shadowing") }
                        }
                        val shown = if (expanded[source] == true) list else list.take(4)
                        shown.chunked(2).forEach { row ->
                            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                row.forEach { v ->
                                    Column(Modifier.weight(1f).clip(RoundedCornerShape(10.dp)).clickable(role = Role.Button) { onOpen(v.str("id"), "shadowing") }) {
                                        Cover(v, progress[v.str("id")])
                                        Text(title(v), fontSize = 13.sp, fontWeight = FontWeight.Bold, maxLines = 2, overflow = TextOverflow.Ellipsis, modifier = Modifier.padding(top = 6.dp))
                                        Text(v.str("source"), color = Poko.muted, fontSize = 11.sp, maxLines = 1)
                                        Text("🎧 ${v.str("level")} · ${v.int("cueCount")?.takeIf { it > 0 }?.let { "$it câu" } ?: if (v.str("hasAnswers") == "true") "Có đáp án" else "Luyện nghe"}${v.str("duration").takeIf { it.isNotEmpty() }?.let { " · $it" } ?: ""}",
                                            color = Poko.muted, fontSize = 11.sp)
                                    }
                                }
                                if (row.size == 1) Spacer(Modifier.weight(1f))
                            }
                        }
                        if (list.size > 4) Act("${if (expanded[source] == true) "Thu gọn" else "Xem tất cả"} · ${list.size} bài nghe", false, modifier = Modifier.fillMaxWidth()) {
                            expanded[source] = expanded[source] != true
                        }
                    }
                }
            }
        }
    }
}

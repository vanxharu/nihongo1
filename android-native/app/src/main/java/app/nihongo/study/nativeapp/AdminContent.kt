package app.nihongo.study.nativeapp

import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.border
import androidx.compose.ui.draw.clip
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil3.compose.AsyncImage
import kotlinx.coroutines.async
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.withContext
import kotlinx.coroutines.launch
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import java.net.URLEncoder

private fun enc(s: String) = URLEncoder.encode(s, "UTF-8")

@Composable
private fun AdminColumn(modifier: Modifier, content: @Composable () -> Unit) =
    Column(modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) { content() }

@Composable
private fun Field(label: String, value: String, modifier: Modifier = Modifier.fillMaxWidth(), lines: Int = 1, secret: Boolean = false, onChange: (String) -> Unit) =
    OutlinedTextField(value, onChange, label = { Text(label) }, singleLine = lines == 1, minLines = lines, modifier = modifier,
        visualTransformation = if (secret) PasswordVisualTransformation() else androidx.compose.ui.text.input.VisualTransformation.None)

@Composable
private fun adminConfig() = rememberData(null, "data/admin-config.json") { e: JsonElement -> e.obj() }

// ── Từ vựng / Ngữ pháp / Kanji ──────────────────────────────────────────────

private val DATA_KINDS = mapOf(
    "vocab" to ("/api/vocabularies" to "vocabularies"), "grammar" to ("/api/grammars" to "grammars"), "kanji" to ("/api/kanji-master" to "kanji-master"))

/** Admin: browse, search and delete the study data, like AdminDataPanel. Excel import stays on the web (needs an .xlsx reader). */
@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun AdminData(kind: String, modifier: Modifier) {
    val api = LocalApi.current
    val toast = rememberToast()
    val scope = rememberCoroutineScope()
    val (list, name) = DATA_KINDS.getValue(kind)
    var rows by remember { mutableStateOf<List<JsonObject>?>(null) }
    var reload by remember { mutableIntStateOf(0) }
    var q by remember { mutableStateOf("") }
    var lesson by remember { mutableStateOf("") }
    var sure by remember { mutableStateOf("") }
    LaunchedEffect(reload) {
        runCatching { api.get(list).let { t -> withContext(Dispatchers.Default) { Json.parseToJsonElement(t).arr().mapNotNull { it.obj() } } } }
            .onSuccess { r -> rows = if (kind == "kanji") r.sortedWith(compareBy({ it.int("chapter") ?: 0 }, { it.int("lesson") ?: 0 })) else r }
            .onFailure { toast(it.friendly("Không tải được dữ liệu học tập. Vui lòng thử lại.")) }
    }
    fun lessonOf(it: JsonObject) = if (kind == "kanji") "${it.str("chapter")}.${it.str("lesson")}" else it.str("lessonId").ifEmpty { it.str("lessonNumber") }
    val all = rows.orEmpty()
    val lessons = remember(all) { all.map(::lessonOf).filter { it.isNotEmpty() }.distinct().sortedWith { a, b -> a.split('.').map { it.toIntOrNull() ?: 0 }.zip(b.split('.').map { it.toIntOrNull() ?: 0 }).map { (x, y) -> x.compareTo(y) }.firstOrNull { it != 0 } ?: a.compareTo(b) } }
    val shown = remember(all, q, lesson) {
        val t = q.trim().lowercase()
        all.filter { r ->
            (t.isEmpty() || listOf("word", "kanji", "reading", "meaning", "structure", "meaningVi", "hanViet").any { r.str(it).lowercase().contains(t) }) &&
                (lesson.isEmpty() || lessonOf(r) == lesson)
        }
    }
    AdminColumn(modifier) {
        OutlinedTextField(q, { q = it }, label = { Text("Tìm từ, kanji, nghĩa…") }, singleLine = true, modifier = Modifier.fillMaxWidth())
        if (lessons.size > 1) FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            WebChip(lesson.isEmpty(), "Tất cả bài") { lesson = "" }
            lessons.take(60).forEach { l -> WebChip(lesson == l, "Bài $l") { lesson = l } }
        }
        Text(if (rows == null) "Đang tải…" else "${shown.size} / ${all.size} mục" + if (shown.size > 100) " · hiện 100 mục đầu" else "", color = Poko.muted, fontSize = 12.sp)
        if (kind == "vocab") Text("Nhập từ vựng từ file Excel làm trên trang web (mục Từ vựng → Nhập Excel).", color = Poko.muted, fontSize = 12.sp)
        shown.take(100).forEach { r ->
            val id = r.str("id")
            Card {
                when (kind) {
                    "grammar" -> Text(r.str("structure"), fontWeight = FontWeight.ExtraBold, fontSize = 16.sp)
                    "kanji" -> Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(r.str("kanji"), fontWeight = FontWeight.Black, fontSize = 22.sp, color = Poko.brandDeep)
                        Text("  (" + r.str("onyomi").ifEmpty { r.str("kunyomi").ifEmpty { r.str("reading") } } + ")" +
                            r.str("word").let { if (it.isEmpty()) "" else " · $it" + r.str("wordReading").let { w -> if (w.isEmpty()) "" else "（$w）" } }, fontSize = 13.sp)
                    }
                    else -> {
                        Text(r.str("word"), fontWeight = FontWeight.ExtraBold, fontSize = 16.sp)
                        val kj = r.str("kanji")
                        Text((if (kj.isNotEmpty() && kj != r.str("word")) "Chữ Hán: $kj · " else "") + "Đọc: ${r.str("reading")}", color = Poko.muted, fontSize = 12.sp)
                    }
                }
                r.str("hanViet").takeIf { it.isNotEmpty() }?.let { Text(it.uppercase(), color = Poko.brandDeep, fontSize = 12.sp, fontWeight = FontWeight.Bold) }
                Text(r.str("meaning").ifEmpty { r.str("meaningVi") }, fontSize = 14.sp)
                r.str("exampleJp").takeIf { it.isNotEmpty() }?.let { Text(it, color = Poko.muted, fontSize = 12.sp, maxLines = 1) }
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text("ID $id · Bài ${lessonOf(r).ifEmpty { "1" }}", color = Poko.muted, fontSize = 11.sp, fontFamily = FontFamily.Monospace, modifier = Modifier.weight(1f))
                    TextButton({
                        if (sure != id) { sure = id; return@TextButton }
                        sure = ""
                        // The web strips the v_/g_ prefix of merged rows before deleting.
                        val raw = r["id"]
                        val del = if (id.startsWith("v_") || id.startsWith("g_")) JsonPrimitive(id.split('_')[1]) else raw ?: JsonPrimitive(id)
                        scope.launch {
                            runCatching { api.post("/api/admin/$name/delete", JsonObject(mapOf("id" to del)).toString()) }
                                .onSuccess { toast("Đã xoá."); reload++ }.onFailure { toast(it.friendly("Xóa thất bại. Vui lòng kiểm tra quyền Admin.")) }
                        }
                    }) { Text(if (sure == id) "Bấm lần nữa để xoá vĩnh viễn" else "Xoá", color = Poko.error) }
                }
            }
        }
    }
}

// ── Video Shadowing ─────────────────────────────────────────────────────────

private val SH_LEVELS = listOf("N5", "N4", "N3", "N2", "N1")
private val SH_CATEGORIES = listOf("Listening Practice" to "Luyện nghe", "Sample Exam" to "Đề mẫu", "Mock Test" to "Đề thi thử", "JLPT-style" to "Dạng JLPT", "Official Sample" to "Đề chính thức")
private val SH_STATUS = mapOf("ready" to "Sẵn sàng", "no-captions" to "Thiếu phụ đề", "blocked" to "Không nhúng được", "duplicate" to "Đã có")

/** "00:01:02,345", "01:02.345" or "62.3" → seconds. */
private fun subtitleTime(t: String): Double? {
    val parts = t.replace(',', '.').split(':')
    if (parts.size > 3) return null
    return parts.fold(0.0 as Double?) { acc, p -> p.toDoubleOrNull()?.let { n -> acc?.times(60)?.plus(n) } }
}

/** SRT/VTT text → cues {id,text,start,end}, like parseShadowingSubtitles (timed captions only; throws on a bad time). */
internal fun parseSubtitles(input: String): List<JsonObject> {
    require(input.length <= 50_000) { "Phụ đề quá dài. Hãy nhập tối đa 50.000 ký tự mỗi lần." }
    val lines = input.replace("\r", "").split('\n')
    val cues = mutableListOf<Triple<String, Double, Double>>()
    var i = 0
    while (i < lines.size && cues.size < 500) {
        if ("-->" in lines[i]) {
            val m = Regex("""^(\S+)\s+-->\s+(\S+)""").find(lines[i].trim())
            val start = m?.groupValues?.get(1)?.let(::subtitleTime)
            val end = m?.groupValues?.get(2)?.let(::subtitleTime)
            require(start != null && end != null && end > start) { "Có mốc thời gian phụ đề không hợp lệ. Hãy kiểm tra file SRT/VTT." }
            val text = buildList { while (i + 1 < lines.size && lines[i + 1].isNotBlank()) add(lines[++i]) }.joinToString(" ")
                .replace(Regex("<[^>]+>|\\{[^}]*\\}"), "").replace(Regex("\\s+"), " ").trim()
            if (text.isNotEmpty()) cues += Triple(text, start, end)
        }
        i++
    }
    return cues.sortedBy { it.second }.mapIndexed { n, (text, s, e) -> JsonObject(body("id" to "caption-$n", "text" to text, "start" to s, "end" to e)) }
}

private class ShDraft(val item: JsonObject) {
    val id = item.str("videoId")
    var title by mutableStateOf(item.str("title"))
    var source by mutableStateOf(item.str("channel"))
    var level by mutableStateOf("N4")
    var category by mutableStateOf("Listening Practice")
    var description by mutableStateOf("")
    var srt by mutableStateOf("")
    var prepare by mutableStateOf(true)
    var progress by mutableStateOf("")
    var error by mutableStateOf("")
    var saved by mutableStateOf(false)
    val cues = item["cues"].arr()
    val editable get() = item.str("status") in setOf("ready", "no-captions") && !saved
}

/** Admin: add YouTube videos to the Shadowing library and manage it, like ShadowingCatalogPanel. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun AdminShadowing(modifier: Modifier) {
    val api = LocalApi.current
    val toast = rememberToast()
    val scope = rememberCoroutineScope()
    val go = LocalGo.current
    val builtin = rememberData(null, "data/shadowing.json") { e: JsonElement -> e.arr().mapNotNull { it.obj() } }.orEmpty()
    var entries by remember { mutableStateOf<List<JsonObject>>(emptyList()) }
    var listError by remember { mutableStateOf("") }
    var links by remember { mutableStateOf("") }
    var checking by remember { mutableStateOf(false) }
    var notes by remember { mutableStateOf<List<String>>(emptyList()) }
    val drafts = remember { mutableStateListOf<ShDraft>() }
    var pending by remember { mutableIntStateOf(0) }
    var busy by remember { mutableStateOf("") }
    var editing by remember { mutableStateOf<String?>(null) }
    var sure by remember { mutableStateOf("") }
    suspend fun load() {
        runCatching { api.admin("/api/admin/shadowing/catalog") }.onSuccess { entries = it["entries"].arr().mapNotNull { e -> e.obj() }; listError = "" }
            .onFailure { listError = it.friendly() }
    }
    LaunchedEffect(Unit) { load() }
    val videos = remember(builtin, entries) { mergeShadowing(builtin, entries) }
    fun update(id: String, b: Map<String, JsonElement>, then: () -> Unit = {}) {
        busy = id
        scope.launch {
            runCatching { api.send("PATCH", "/api/admin/shadowing/catalog/${enc(id)}", JsonObject(b).toString()) }.onSuccess { then() }
                .onFailure { toast(it.friendly("Chưa cập nhật được.")) }
            load(); busy = ""
        }
    }
    fun move(i: Int, by: Int) {
        val a = videos.getOrNull(i) ?: return
        val b = videos.getOrNull(i + by) ?: return
        val oa = a.int("order") ?: i
        val ob = b.int("order") ?: (i + by)
        busy = a.str("id")
        scope.launch {
            runCatching {
                api.send("PATCH", "/api/admin/shadowing/catalog/${enc(a.str("id"))}", JsonObject(body("order" to if (oa == ob) ob + by else ob)).toString())
                api.send("PATCH", "/api/admin/shadowing/catalog/${enc(b.str("id"))}", JsonObject(body("order" to oa)).toString())
            }.onFailure { toast(it.friendly("Chưa đổi được thứ tự.")) }
            load(); busy = ""
        }
    }
    suspend fun save(d: ShDraft) {
        val cues: List<JsonElement> = d.cues.ifEmpty {
            val parsed = runCatching { parseSubtitles(d.srt) }.getOrElse { d.error = it.message ?: "Phụ đề chưa hợp lệ."; return }
            if (parsed.isEmpty()) { d.error = "Cần dán phụ đề SRT/VTT có mốc thời gian."; return }
            parsed
        }
        if (d.title.isBlank()) { d.error = "Nhập tên video."; return }
        d.error = ""; d.progress = "Đang lưu…"
        runCatching {
            val next = cues.toMutableList()
            if (d.prepare) for (i in next.indices step 25) {
                d.progress = "Furigana + dịch: $i/${next.size} câu…"
                val chunk = next.subList(i, minOf(i + 25, next.size)).toList()
                val r = api.admin("/api/shadowing/prepare", mapOf("cues" to JsonArray(chunk)))["cues"].arr()
                r.forEachIndexed { k, c -> if (i + k < next.size) next[i + k] = c }
            }
            d.progress = "Đang lưu vào thư viện…"
            api.admin("/api/admin/shadowing/catalog", body("videoId" to d.id, "channel" to d.item.str("channel"), "title" to d.title, "source" to d.source,
                "level" to d.level, "category" to d.category, "description" to d.description, "cues" to JsonArray(next)))
            next.size
        }.onSuccess { n -> d.saved = true; d.progress = "Đã thêm $n câu vào thư viện."; load() }
            .onFailure { d.progress = ""; d.error = it.friendly("Chưa lưu được.") }
    }

    AdminColumn(modifier) {
        Section("Thêm video YouTube vào Shadowing") {
            Text("Dán một hoặc nhiều link video, hoặc link playlist (tối đa 20 video mỗi lượt). App kiểm tra video có nhúng được, có phụ đề tiếng Nhật và chưa có trong thư viện.", color = Poko.muted, fontSize = 12.sp)
            Field("Link YouTube", links, lines = 3) { links = it }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Button({
                    checking = true; notes = emptyList(); drafts.clear()
                    scope.launch {
                        runCatching { api.admin("/api/admin/shadowing/resolve", body("links" to links)) }.onSuccess { r ->
                            notes = r.strs("notes")
                            val ids = r.strs("videoIds")
                            pending = ids.size
                            // One video per request, three at a time: caption fetches are slow.
                            ids.chunked(3).forEach { group ->
                                group.map { id ->
                                    async {
                                        val item = runCatching { api.admin("/api/admin/shadowing/inspect", body("videoId" to id)) }
                                            .getOrElse { JsonObject(body("videoId" to id, "status" to "blocked", "reason" to it.friendly("Không kiểm tra được."))) }
                                        drafts += ShDraft(item); pending--
                                    }
                                }.awaitAll()
                            }
                            drafts.sortBy { ids.indexOf(it.id) }
                        }.onFailure { notes = listOf(it.friendly("Chưa kiểm tra được link.")) }
                        checking = false
                    }
                }, enabled = !checking && links.isNotBlank()) { Text(if (checking) "Đang kiểm tra… ($pending)" else "Kiểm tra link") }
                val ready = drafts.filter { it.editable }
                if (ready.size > 1) Button({ scope.launch { ready.forEach { save(it) } } }, colors = ButtonDefaults.buttonColors(containerColor = Poko.brandDeep)) { Text("Lưu tất cả (${ready.size})") }
            }
            notes.forEach { Text(it, color = Poko.accent, fontSize = 12.sp) }
        }
        drafts.forEach { d ->
            Card {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    AsyncImage(d.item.str("thumbnail").ifEmpty { "https://i.ytimg.com/vi/${d.id}/mqdefault.jpg" }, null, Modifier.size(96.dp, 54.dp), contentScale = ContentScale.Crop)
                    Column(Modifier.padding(start = 10.dp)) {
                        Text(SH_STATUS[d.item.str("status")] ?: d.item.str("status"), fontWeight = FontWeight.Bold, color = Poko.brandDeep, fontSize = 12.sp)
                        Text(d.id + (if (d.cues.isNotEmpty()) " · ${d.cues.size} câu phụ đề" else "") + d.item.str("channel").let { if (it.isEmpty()) "" else " · $it" }, color = Poko.muted, fontSize = 11.sp)
                    }
                }
                d.item.str("reason").takeIf { it.isNotEmpty() }?.let { Text(it, fontSize = 12.sp) }
                if (d.cues.isNotEmpty()) Text("「" + d.cues.take(2).joinToString(" ") { it.obj().str("text") } + "」", color = Poko.muted, fontSize = 12.sp, maxLines = 1)
                if (d.editable) {
                    Field("Tên video", d.title) { d.title = it }
                    Field("Chủ đề (nhóm trên kệ)", d.source) { d.source = it }
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) { SH_LEVELS.forEach { l -> WebChip(d.level == l, l) { d.level = l } } }
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) { SH_CATEGORIES.forEach { (c, l) -> WebChip(d.category == c, l) { d.category = c } } }
                    Field("Mô tả ngắn", d.description, lines = 2) { d.description = it }
                    if (d.cues.isEmpty()) Field("Dán nội dung SRT/VTT tiếng Nhật…", d.srt, lines = 4) { d.srt = it }
                    Check("Tạo furigana và bản dịch tiếng Việt trước khi lưu", d.prepare) { d.prepare = it }
                    Button({ scope.launch { save(d) } }, enabled = d.progress.isEmpty() || d.error.isNotEmpty()) { Text("Lưu vào thư viện") }
                }
                if (d.progress.isNotEmpty()) Text(d.progress, color = Poko.brandDeep, fontSize = 12.sp)
                if (d.error.isNotEmpty()) Text(d.error, color = Poko.error, fontSize = 12.sp)
            }
        }
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text("Thư viện Shadowing (${videos.size} video)", fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
            TextButton({ scope.launch { load() } }) { Text("Tải lại") }
        }
        if (listError.isNotEmpty()) Text("$listError — đang hiện danh sách có sẵn trong app.", color = Poko.error, fontSize = 12.sp)
        videos.forEachIndexed { i, v ->
            val id = v.str("id")
            val hidden = v.str("status") == "hidden"
            val added = v.str("added") == "true"
            Card {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    AsyncImage("https://i.ytimg.com/vi/$id/default.jpg", null, Modifier.size(64.dp, 40.dp), contentScale = ContentScale.Crop, alpha = if (hidden) 0.5f else 1f)
                    Column(Modifier.weight(1f).padding(start = 10.dp)) {
                        Text(v.str("title"), fontWeight = FontWeight.Bold, fontSize = 14.sp, maxLines = 2, color = if (hidden) Poko.muted else androidx.compose.ui.graphics.Color.Unspecified)
                        Text("${v.str("level")} · ${v.str("source")}" + v.str("duration").let { if (it.isEmpty()) "" else " · $it" } +
                            (v.int("cueCount")?.let { " · $it câu" } ?: "") + (if (added) " · thêm qua quản trị" else " · có sẵn") + (if (hidden) " · đang ẩn" else ""),
                            color = Poko.muted, fontSize = 11.sp)
                    }
                }
                FlowRow(horizontalArrangement = Arrangement.spacedBy(2.dp), verticalArrangement = Arrangement.Center) {
                    if (added) TextButton({ go("/shadowing?v=$id&edit=1&catalog=1") }) { Text("Sửa phụ đề") }
                    TextButton({ move(i, -1) }, enabled = busy.isEmpty() && i > 0) { Text("↑ Lên") }
                    TextButton({ move(i, 1) }, enabled = busy.isEmpty() && i < videos.lastIndex) { Text("↓ Xuống") }
                    TextButton({ update(id, body("status" to if (hidden) "active" else "hidden")) }, enabled = busy != id) { Text(if (hidden) "Hiện" else "Ẩn") }
                    TextButton({ editing = if (editing == id) null else id }) { Text("Sửa") }
                    if (added) TextButton({
                        if (sure != id) { sure = id; return@TextButton }
                        sure = ""; busy = id
                        scope.launch {
                            runCatching { api.send("DELETE", "/api/admin/shadowing/catalog/${enc(id)}") }.onFailure { toast(it.friendly("Chưa xoá được.")) }
                            load(); busy = ""
                        }
                    }, enabled = busy != id) { Text(if (sure == id) "Xoá cả phụ đề? Bấm lần nữa" else "Xoá", color = Poko.error) }
                }
                if (editing == id) ShadowingEdit(v, busy == id) { b -> update(id, b + body("level" to (b["level"] ?: JsonPrimitive(v.str("level"))))) { editing = null } }
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun ShadowingEdit(v: JsonObject, busy: Boolean, onSave: (Map<String, JsonElement>) -> Unit) {
    var title by remember { mutableStateOf(v.str("title")) }
    var source by remember { mutableStateOf(v.str("source")) }
    var level by remember { mutableStateOf(v.str("level")) }
    var category by remember { mutableStateOf(v.str("category")) }
    var description by remember { mutableStateOf(v.str("description")) }
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Field("Tên video", title) { title = it }
        Field("Chủ đề", source) { source = it }
        FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) { SH_LEVELS.forEach { l -> WebChip(level == l, l) { level = l } } }
        FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) { SH_CATEGORIES.forEach { (c, l) -> WebChip(category == c, l) { category = c } } }
        Field("Mô tả", description, lines = 2) { description = it }
        Button({ onSave(body("title" to title, "source" to source, "level" to level, "category" to category, "description" to description)) }, enabled = !busy) { Text("Lưu thông tin") }
    }
}

// ── Giọng đọc ───────────────────────────────────────────────────────────────

/** Admin: Giọng đọc. Making the mp3s needs VOICEVOX/AivisSpeech/VoiceStudio running on a computer, so the phone shows the queue. */
@Composable
internal fun AdminVoice(modifier: Modifier) {
    val api = LocalApi.current
    val context = LocalContext.current
    var queue by remember { mutableStateOf<Int?>(null) }
    var error by remember { mutableStateOf("") }
    LaunchedEffect(Unit) { runCatching { api.admin("/api/admin/voice/queue") }.onSuccess { queue = it["items"].arr().size }.onFailure { error = it.friendly() } }
    AdminColumn(modifier) {
        Section("Giọng đọc VOICEVOX / AivisSpeech / VoiceStudio") {
            Text(when { queue != null -> "Câu web đã cần mà chưa có giọng: $queue"; error.isNotEmpty() -> error; else -> "Đang tải…" }, fontWeight = FontWeight.Bold)
            Text("Giọng đọc được tạo bằng phần mềm VOICEVOX, AivisSpeech hoặc VoiceStudio chạy trên máy tính rồi tải lên web; điện thoại không chạy được các phần mềm này. " +
                "Mở trang quản trị trên máy tính (mục Giọng đọc), kết nối phần mềm và bấm \"Tạo câu web đã cần\".", fontSize = 13.sp, color = Poko.muted)
            TextButton({ context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(BuildConfig.SITE + "/admin"))) }) { Text("Mở trang quản trị trên web") }
        }
    }
}

// ── Mẫu mail ────────────────────────────────────────────────────────────────

private val MAIL_JOBS = listOf(Triple("dawn", "Sáng sớm", "Bỏ học hôm qua"), Triple("morning", "Buổi sáng", "Mất chuỗi · Vắng 3 ngày · Gọi quay lại · VIP sắp/đã hết hạn"),
    Triple("evening", "Buổi tối", "Nhắc học (7 bản) · Chuỗi sắp mất"), Triple("nag", "Nhắc lần 2", "Người đã nhận nhắc tối mà vẫn chưa học (phải sau giờ buổi tối)"),
    Triple("weekly", "Tổng kết tuần", "Tổng kết tuần"), Triple("report", "Báo cáo cho admin", "Tin Telegram về hôm qua"))
private val WEEK_DAYS = listOf("CN", "T2", "T3", "T4", "T5", "T6", "T7")

private fun JsonObject.at(vararg path: String): JsonObject = path.fold(this) { o, k -> o[k].obj() ?: JsonObject(emptyMap()) }
private fun JsonObject.put(path: List<String>, value: JsonElement): JsonObject =
    if (path.size == 1) JsonObject(this + (path[0] to value)) else JsonObject(this + (path[0] to at(path[0]).put(path.drop(1), value)))

/** Admin: automatic mail times and the mail templates (text or HTML, languages, test, send now, reset), like MailTemplatesPanel. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun AdminMail(modifier: Modifier) {
    val api = LocalApi.current
    val toast = rememberToast()
    val scope = rememberCoroutineScope()
    val cfg = adminConfig()
    val defs = cfg?.get("mails").arr().mapNotNull { it.obj() }
    val varLabels = cfg?.get("vars").obj()
    val langs = cfg?.get("langs").arr().mapNotNull { it.obj() }
    var all by remember { mutableStateOf<JsonObject?>(null) }
    val custom = remember { mutableStateListOf<String>() }
    var key by remember { mutableStateOf("welcome") }
    var tpl by remember { mutableStateOf<JsonObject?>(null) }
    var lang by remember { mutableStateOf("vi") }
    var busy by remember { mutableStateOf(false) }
    var sending by remember { mutableStateOf(false) }
    var sure by remember { mutableStateOf("") }
    var schedule by remember { mutableStateOf<JsonObject?>(null) }
    var sample by remember { mutableStateOf<JsonObject?>(null) }
    var savedSchedule by remember { mutableStateOf<JsonObject?>(null) }
    LaunchedEffect(Unit) {
        runCatching { api.admin("/api/admin/mail-templates") }.onSuccess { r -> all = r["templates"].obj(); sample = r["sample"].obj(); custom.clear(); custom += r.strs("customized") }
            .onFailure { toast(it.friendly("Không tải được mẫu mail.")) }
        runCatching { api.admin("/api/admin/mail-schedule") }.onSuccess { r -> schedule = r["schedule"].obj(); savedSchedule = schedule }
    }
    LaunchedEffect(key, all) { all?.get(key).obj()?.let { tpl = it; lang = it.strs("langs").firstOrNull() ?: "vi" } }
    val def = defs.firstOrNull { it.str("key") == key }
    AdminColumn(modifier) {
        schedule?.let { s ->
            Section("Giờ gửi tự động (giờ Việt Nam, có thể trễ tối đa ~1 tiếng)") {
                MAIL_JOBS.filter { it.first in s }.forEach { (j, name, mails) ->
                    val job = s.at(j)
                    Check("$name · $mails", job.bool("on")) { schedule = s.put(listOf(j, "on"), JsonPrimitive(it)) }
                    if (job.bool("on")) Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        if (j == "weekly") FlowRow(horizontalArrangement = Arrangement.spacedBy(4.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            WEEK_DAYS.forEachIndexed { d, l -> WebChip(job.int("day") == d, l) { schedule = s.put(listOf(j, "day"), JsonPrimitive(d)) } }
                        }
                        NumField("Giờ (0–23)", job.int("hour"), Modifier.size(width = 120.dp, height = 64.dp)) { h -> schedule = s.put(listOf(j, "hour"), JsonPrimitive(h.coerceIn(0, 23))) }
                    }
                }
                Button({
                    busy = true
                    scope.launch {
                        runCatching { api.admin("/api/admin/mail-schedule", s) }.onSuccess { r -> schedule = r["schedule"].obj(); savedSchedule = schedule; toast("Đã lưu giờ gửi ✓") }
                            .onFailure { toast(it.friendly("Không lưu được giờ gửi.")) }
                        busy = false
                    }
                }, enabled = !busy && s != savedSchedule) { Text("Lưu giờ gửi") }
            }
        }
        val t = tpl
        if (all == null || t == null || def == null) { Text("Đang tải mẫu mail…", color = Poko.muted); return@AdminColumn }
        defs.groupBy { it.str("group") }.forEach { (group, items) ->
            Text(group, color = Poko.brandDeep, fontWeight = FontWeight.Bold, fontSize = 12.sp)
            FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                items.forEach { m ->
                    val k = m.str("key")
                    val off = all?.at(k)?.str("enabled") == "false"
                    WebChip(k == key, m.str("label") + (if (k in custom) " ✎" else "") + (if (off) " (tắt)" else "")) { key = k; sure = "" }
                }
            }
        }
        val dirty = t != all?.at(key)
        Section(def.str("label")) {
            Check("Đang gửi", t.str("enabled") != "false") { tpl = t.put(listOf("enabled"), JsonPrimitive(it)) }
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                WebChip(t.str("mode") != "html", "Chữ + khung") { tpl = t.put(listOf("mode"), JsonPrimitive("text")) }
                WebChip(t.str("mode") == "html", "HTML") { tpl = t.put(listOf("mode"), JsonPrimitive("html")) }
            }
            Text("Ngôn ngữ gửi (bấm theo thứ tự muốn hiện; nhiều ngôn ngữ = nối tiếp trong 1 mail)", color = Poko.muted, fontSize = 12.sp)
            val on = t.strs("langs")
            FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                langs.forEach { l ->
                    val id = l.str("id")
                    val i = on.indexOf(id)
                    WebChip(i >= 0, (if (i >= 0) "${i + 1}. " else "") + l.str("label")) {
                        val next = if (i >= 0) on - id else on + id
                        if (next.isEmpty()) toast("Cần ít nhất 1 ngôn ngữ.") else { tpl = t.put(listOf("langs"), JsonArray(next.map(::JsonPrimitive))); if (lang !in next) lang = next[0] }
                    }
                }
            }
            Text("Biến tự điền (gõ đúng như dưới vào nội dung): " + def.strs("vars").joinToString(" · ") { "{$it} ${varLabels.str(it)}" } +
                if (t.str("mode") == "html") " · {unsubscribe_url}" else "", color = Poko.muted, fontSize = 12.sp)
            if (t.str("mode") == "html") {
                Field("Tiêu đề mail", t.at("html").str("subject")) { tpl = t.put(listOf("html", "subject"), JsonPrimitive(it)) }
                Field("HTML toàn bộ mail", t.at("html").str("html"), lines = 12) { tpl = t.put(listOf("html", "html"), JsonPrimitive(it)) }
                Text("Ở chế độ HTML, phần chọn ngôn ngữ phía trên không áp dụng: bạn tự viết các khối ngôn ngữ trong HTML. Bản HTML ban đầu tạo từ bản chữ trên trang web.", color = Poko.muted, fontSize = 11.sp)
            } else {
                FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    langs.forEach { l -> WebChip(lang == l.str("id"), l.str("label") + if (l.str("id") !in on) " (không gửi)" else "") { lang = l.str("id") } }
                }
                val text = t.at("text", lang)
                fun set(f: String, v: String) { tpl = t.put(listOf("text", lang, f), JsonPrimitive(v)) }
                Field("Tiêu đề mail", text.str("subject")) { set("subject", it) }
                Field("Dòng tiêu đề trong mail", text.str("title")) { set("title", it) }
                Field("Nội dung (dòng trống = đoạn mới · **đậm** · \"- \" gạch đầu dòng)", text.str("body"), lines = 8) { set("body", it) }
                if (def["path"] !is kotlinx.serialization.json.JsonNull && def["path"] != null) Field("Chữ trên nút (mở ${def.str("path")}; để trống = không có nút)", text.str("cta")) { set("cta", it) }
            }
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Button({
                    busy = true
                    scope.launch {
                        runCatching { Json.parseToJsonElement(api.send("PUT", "/api/admin/mail-templates/$key", t.toString())).jsonObject }.onSuccess { r ->
                            if (r.str("success") == "false") toast(r.str("error").ifEmpty { "Không lưu được." })
                            else { all = all!!.put(listOf(key), r["template"] ?: t); if (key !in custom) custom += key; toast("Đã lưu mẫu ✓") }
                        }.onFailure { toast(it.friendly("Không lưu được.")) }
                        busy = false
                    }
                }, enabled = !busy && dirty) { Text("Lưu mẫu") }
                Button({
                    busy = true
                    scope.launch {
                        runCatching { api.admin("/api/admin/mail-templates/$key/test", t) }.onSuccess { toast("Đã gửi thử tới email của bạn") }.onFailure { toast(it.friendly()) }
                        busy = false
                    }
                }, enabled = !busy, colors = ButtonDefaults.buttonColors(containerColor = Poko.muted)) { Text("Gửi thử cho tôi") }
                if (def.str("sendNow") == "true") Button({ sending = !sending }, enabled = !busy && !dirty, colors = ButtonDefaults.buttonColors(containerColor = Poko.brandDeep)) { Text("Gửi ngay cho học viên") }
                if (key in custom) TextButton({
                    if (sure != "reset") { sure = "reset"; return@TextButton }
                    sure = ""
                    scope.launch {
                        runCatching { Json.parseToJsonElement(api.send("DELETE", "/api/admin/mail-templates/$key")).jsonObject }.onSuccess { r ->
                            r["template"]?.let { all = all!!.put(listOf(key), it) }; custom -= key; toast("Đã khôi phục mặc định")
                        }.onFailure { toast(it.friendly()) }
                    }
                }) { Text(if (sure == "reset") "Bản đã sửa sẽ mất. Bấm lần nữa" else "Khôi phục mặc định", color = Poko.error) }
            }
            if (dirty) Text("Chưa lưu", color = Poko.accent, fontSize = 12.sp)
        }
        val preview = remember(t, key, sample) { runCatching { MailPreview.render(t, def, sample, BuildConfig.SITE) }.getOrNull() }
        if (preview != null) Section("Xem trước (dữ liệu mẫu)") {
            Text(preview.first, color = Poko.ink, fontWeight = FontWeight.Bold, fontSize = 14.sp)
            MailFrame(preview.second)
        }
        if (sending) MailSendNow(key, def.str("label")) { sending = false }
    }
}

/** The web shows the mail in a sandboxed iframe; Android shows the same HTML in a WebView with JavaScript off (only for this preview). */
@Composable
private fun MailFrame(html: String) {
    androidx.compose.ui.viewinterop.AndroidView({ c -> android.webkit.WebView(c).apply { settings.javaScriptEnabled = false; isVerticalScrollBarEnabled = true
        // As in the Shadowing player: without MATCH_PARENT the WebView lays out at content height, so a long mail can't scroll inside the box.
        layoutParams = android.view.ViewGroup.LayoutParams(android.view.ViewGroup.LayoutParams.MATCH_PARENT, android.view.ViewGroup.LayoutParams.MATCH_PARENT) } },
        Modifier.fillMaxWidth().height(620.dp).clip(RoundedCornerShape(8.dp)).border(1.dp, Poko.line, RoundedCornerShape(8.dp)),
        onRelease = { it.destroy() },
        update = { w -> if (w.tag != html) { w.tag = html; w.loadDataWithBaseURL(BuildConfig.SITE, html, "text/html", "utf-8", null) } })
}

@Composable
private fun MailSendNow(key: String, label: String, onDone: () -> Unit) {
    val api = LocalApi.current
    val toast = rememberToast()
    val scope = rememberCoroutineScope()
    var users by remember { mutableStateOf<List<JsonObject>?>(null) }
    var all by remember { mutableStateOf(true) }
    val picked = remember { mutableStateListOf<String>() }
    var q by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var sure by remember { mutableStateOf(false) }
    LaunchedEffect(Unit) { runCatching { api.admin("/api/admin/users") }.onSuccess { users = it["users"].arr().mapNotNull { u -> u.obj() }.filter { u -> u.str("email").isNotEmpty() } } }
    val count = if (all) users?.size ?: 0 else picked.size
    Section("Gửi ngay: $label") {
        Text("Gửi bản mẫu đã lưu. Biến như {due}, {streak}, {balance} lấy đúng số của từng người.", color = Poko.muted, fontSize = 12.sp)
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            WebChip(all, "Tất cả học viên (${users?.size ?: "…"})") { all = true }
            WebChip(!all, "Chọn từng người (${picked.size})") { all = false }
        }
        if (!all) {
            OutlinedTextField(q, { q = it }, label = { Text("Tìm tên hoặc email…") }, singleLine = true, modifier = Modifier.fillMaxWidth())
            users.orEmpty().filter { "${it.str("name")} ${it.str("email")}".lowercase().contains(q.lowercase()) }.take(50).forEach { u ->
                val uid = u.str("uid")
                Check("${u.str("name").ifEmpty { "Học viên" }} · ${u.str("email")}", uid in picked) { if (it) picked += uid else picked -= uid }
            }
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            TextButton(onDone) { Text("Huỷ") }
            Button({
                if (!sure) { sure = true; return@Button }
                busy = true
                scope.launch {
                    runCatching { api.admin("/api/admin/mail-templates/$key/send", mapOf("uids" to JsonArray(if (all) emptyList() else picked.map(::JsonPrimitive)))) }.onSuccess { r ->
                        toast("Đã gửi ${r.str("sent")}/${r.str("total")}" + (r.int("skipped")?.takeIf { it > 0 }?.let { " · bỏ qua $it (huỷ nhận hoặc lỗi)" } ?: "") +
                            (r.int("unfinished")?.takeIf { it > 0 }?.let { " · còn $it chưa gửi, bấm gửi lại" } ?: ""))
                        onDone()
                    }.onFailure { toast(it.friendly("Gửi không được.")) }
                    busy = false; sure = false
                }
            }, enabled = !busy && count > 0) { Text(if (busy) "Đang gửi…" else if (sure) "Không thu hồi được. Gửi $count người?" else "Gửi cho $count người") }
        }
    }
}

// ── Gửi khuyến mãi ──────────────────────────────────────────────────────────

/** The web's salePromoText: subject and content of the promo mail for a VIP sale. */
internal fun salePromoText(percent: Int, untilIso: String, plans: List<Pair<String, Int>>): Pair<String, String> {
    val until = Srs.parseIso(untilIso) ?: return "" to ""
    if (percent !in 1..99) return "" to ""
    val when_ = java.text.SimpleDateFormat("HH:mm dd/MM/yyyy", java.util.Locale.ROOT).apply { timeZone = java.util.TimeZone.getTimeZone("Asia/Ho_Chi_Minh") }.format(java.util.Date(until))
    val rows = plans.joinToString("\n") { (label, price) -> "- VIP $label: ${adminVnd(price)} → **${adminVnd(Math.round(price * (100 - percent) / 100.0 / 1000).toInt() * 1000)}**" }
    return "🎉 Giảm $percent% gói VIP, chỉ đến $when_" to
        "Poko vừa mở đợt **giảm $percent%** cho tất cả gói VIP. Ưu đãi kết thúc lúc **$when_** (giờ Việt Nam).\n\n$rows\n\nVIP mở khoá AI không giới hạn, đề thi JLPT, Kaiwa AI, Shadowing và luyện dịch không giới hạn.\n\nSố dư ví hiện tại của bạn: **{balance}**. Nâng cấp ngay trước khi hết hạn nhé!"
}

@OptIn(ExperimentalLayoutApi::class)
/** Admin: VIP sale, automatic promo mails and the promo mail to everyone, like BillingAdminPanel's "Gửi khuyến mãi". */
@Composable
internal fun AdminPromo(modifier: Modifier) {
    val api = LocalApi.current
    val toast = rememberToast()
    val scope = rememberCoroutineScope()
    val plans = adminConfig()?.get("plans").arr().mapNotNull { it.obj() }.map { it.str("label") to (it.int("priceVnd") ?: 0) }
    var percent by remember { mutableIntStateOf(10) }
    var until by remember { mutableStateOf(vnAt(0, 23, 59)) }
    var saleNow by remember { mutableStateOf<JsonObject?>(null) }
    var saleAnnounce by remember { mutableStateOf(true) }
    var auto by remember { mutableStateOf<JsonObject?>(null) }
    var hours by remember { mutableStateOf("") }
    var subject by remember { mutableStateOf("") }
    var content by remember { mutableStateOf("") }
    var announce by remember { mutableStateOf(true) }
    var nextOffset by remember { mutableStateOf<Int?>(null) }
    var busy by remember { mutableStateOf("") }
    var sure by remember { mutableStateOf(false) }
    suspend fun loadSale() {
        runCatching { api.admin("/api/admin/vip-sale") }.onSuccess { r ->
            val s = r["sale"].obj()?.takeIf { (it.int("percent") ?: 0) > 0 && (Srs.parseIso(it.str("until")) ?: 0) > System.currentTimeMillis() }
            saleNow = s
            if (s != null) { percent = s.int("percent") ?: percent; until = vnDateTime(s.str("until")) }
        }
    }
    LaunchedEffect(Unit) {
        loadSale()
        runCatching { api.admin("/api/admin/promo-mail") }.onSuccess { r -> auto = r["settings"].obj(); hours = auto?.get("saleHours").arr().joinToString(", ") { it.toString() } }
    }
    // Changing % or end time refills the promo text; the admin can still edit it afterwards.
    LaunchedEffect(percent, until, plans.size) { vnToIso(until)?.let { iso -> salePromoText(percent, iso, plans).takeIf { it.first.isNotEmpty() }?.let { (s, c) -> subject = s; content = c } } }
    fun sendPromo(test: Boolean, offset: Int = 0) {
        busy = "promo"
        scope.launch {
            runCatching { api.admin("/api/admin/email/promo", body("subject" to subject, "content" to content, "announce" to announce, "test" to test, "offset" to offset)) }
                .onSuccess { r ->
                    if (!test) nextOffset = r.int("nextOffset")
                    toast("Đã gửi ${r.str("sent")} mail" + (if (test) " thử" else " (đến người thứ ${r.int("nextOffset") ?: r.str("total")}/${r.str("total")})") + if (r.str("announced") == "true") " · đã đăng lên thông báo" else "")
                }.onFailure { if (!test) nextOffset = offset.takeIf { it > 0 }; toast(it.friendly("Lỗi gửi mail")) }
            busy = ""
        }
    }
    AdminColumn(modifier) {
        Section("Giảm giá VIP") {
            Text("Bật để trang Nâng cấp hiện giá giảm và tính tiền theo giá giảm cho mọi gói, tự hết lúc kết thúc.", color = Poko.muted, fontSize = 12.sp)
            Text(saleNow?.let { "Đang giảm ${it.str("percent")}% đến ${vnDateTime(it.str("until"))}" } ?: "Không có đợt giảm giá nào đang chạy.", fontWeight = FontWeight.Bold,
                color = if (saleNow != null) Poko.accent else Poko.muted)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                NumField("Giảm %", percent, Modifier.weight(1f)) { percent = it.coerceIn(0, 90) }
                Field("Đến (dd/MM/yyyy HH:mm)", until, Modifier.weight(2f)) { until = it }
            }
            Check("Đăng luôn thông báo (mẫu Khuyến mãi VIP: cửa sổ + bảng tin, ghim; hết đợt hoặc bấm Tắt thì bài tự bỏ ghim)", saleAnnounce) { saleAnnounce = it }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf(false, true).forEach { off ->
                    if (off && saleNow == null) return@forEach
                    Button({
                        val iso = vnToIso(until)
                        if (!off && (iso == null || percent < 1)) { toast("Nhập % giảm và giờ kết thúc dạng dd/MM/yyyy HH:mm."); return@Button }
                        busy = "sale"
                        scope.launch {
                            runCatching { api.admin("/api/admin/vip-sale", if (off) body("percent" to 0) else body("percent" to percent, "until" to iso, "announce" to saleAnnounce)) }
                                .onSuccess { r -> toast(if (off) "Đã tắt giảm giá VIP · bài thông báo của đợt tự kết thúc" else "Đã bật giảm $percent% VIP" + if (r.str("announced") == "true") " · đã đăng thông báo" else "") }
                                .onFailure { toast(it.friendly()) }
                            loadSale(); busy = ""
                        }
                    }, enabled = busy.isEmpty(), colors = ButtonDefaults.buttonColors(containerColor = if (off) Poko.muted else androidx.compose.ui.graphics.Color(0xFFF59E0B))) {
                        Text(if (off) "Tắt" else "Bật giảm giá")
                    }
                }
            }
        }
        Section("Mail tự động") {
            Text("Gửi theo giờ thật của đợt giảm giá và số suất thật của mã, kiểm mỗi giờ. Mỗi học viên nhận mỗi mốc đúng một lần, bỏ qua ai đã huỷ nhận mail và VIP trọn đời.", color = Poko.muted, fontSize = 12.sp)
            val a = auto
            if (a == null) Text("Đang tải…", color = Poko.muted) else {
                Check("Mail khi vừa bật đợt giảm giá", a.bool("saleStart")) { auto = a.put(listOf("saleStart"), JsonPrimitive(it)) }
                Field("Đếm ngược: gửi khi còn … giờ (vd 24, 3; trống = tắt)", hours) { hours = it }
                Check("Mail khi mã coupon (đã bật \"Báo hết suất\") sắp hết suất", a.bool("coupon")) { auto = a.put(listOf("coupon"), JsonPrimitive(it)) }
                NumField("Còn ≤ bao nhiêu suất", a.int("couponLeft")) { auto = a.put(listOf("couponLeft"), JsonPrimitive(maxOf(1, it))) }
                Button({
                    busy = "auto"
                    scope.launch {
                        runCatching { api.admin("/api/admin/promo-mail", a + body("saleHours" to hours)) }
                            .onSuccess { r -> auto = r["settings"].obj(); hours = auto?.get("saleHours").arr().joinToString(", ") { it.toString() }; toast("Đã lưu mail khuyến mãi tự động") }
                            .onFailure { toast(it.friendly()) }
                        busy = ""
                    }
                }, enabled = busy.isEmpty()) { Text(if (busy == "auto") "Đang lưu…" else "Lưu mail tự động") }
            }
        }
        Section("Mail khuyến mãi") {
            Text("Tiêu đề và nội dung tự điền theo % giảm và hạn ở trên, sửa tay thoải mái trước khi gửi. Dùng được {user}, {balance}. Mỗi lần bấm gửi tối đa 300 mail; còn nữa thì bấm \"Gửi tiếp\".", color = Poko.muted, fontSize = 12.sp)
            Field("Tiêu đề", subject) { subject = it.take(150) }
            Field("Nội dung (dòng trống = đoạn mới, **đậm**, - gạch đầu dòng)", content, lines = 7) { content = it.take(5000) }
            Check("Đăng luôn lên Thông báo (cửa sổ khi mở web + bảng tin trang chủ)", announce) { announce = it }
            val ok = busy.isEmpty() && subject.isNotBlank() && content.isNotBlank()
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Button({ sendPromo(true) }, enabled = ok, colors = ButtonDefaults.buttonColors(containerColor = Poko.muted)) { Text("Gửi thử cho tôi") }
                Button({ if (!sure) { sure = true; return@Button }; sure = false; sendPromo(false) }, enabled = ok) { Text(if (sure) "Gửi cho mọi học viên chưa huỷ nhận? Bấm lần nữa" else "Gửi tất cả học viên") }
                nextOffset?.let { n -> Button({ sendPromo(false, n) }, enabled = busy.isEmpty(), colors = ButtonDefaults.buttonColors(containerColor = androidx.compose.ui.graphics.Color(0xFFF59E0B))) { Text("Gửi tiếp từ người thứ ${n + 1}") } }
            }
        }
    }
}

// ── Cấu hình & API ──────────────────────────────────────────────────────────

private fun upperNoMarks(v: String) = java.text.Normalizer.normalize(v, java.text.Normalizer.Form.NFD).replace(Regex("\\p{Mn}+"), "").replace('đ', 'd').replace('Đ', 'D').uppercase()

/** Admin: live service checks and the editable API keys / SMTP / bank / Telegram settings, like SystemStatus + RuntimeConfig. Secrets come back masked. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun AdminSystem(modifier: Modifier) {
    val api = LocalApi.current
    val toast = rememberToast()
    val scope = rememberCoroutineScope()
    val context = LocalContext.current
    val email = LocalProfile.current.user.str("email")
    val cfg = adminConfig()
    val meta = cfg?.get("config").obj()
    val banks = cfg?.get("banks").arr().mapNotNull { it.arr().takeIf { b -> b.size >= 2 } }.map { it[0].jsonPrimitive.content to it[1].jsonPrimitive.content }
    var checks by remember { mutableStateOf<JsonObject?>(null) }
    var checkError by remember { mutableStateOf("") }
    var items by remember { mutableStateOf<List<JsonObject>>(emptyList()) }
    val draft = remember { mutableStateMapOf<String, String>() }
    var busy by remember { mutableStateOf(false) }
    var msg by remember { mutableStateOf("") }
    var hook by remember { mutableStateOf<JsonObject?>(null) }
    var bankQ by remember { mutableStateOf("") }
    suspend fun run() {
        checkError = ""
        runCatching { api.admin("/api/admin/system-status") }.onSuccess { checks = it }.onFailure { checkError = it.friendly("Không kiểm tra được.") }
    }
    suspend fun config(values: Map<String, String>?) {
        busy = true; msg = ""
        runCatching {
            Json.parseToJsonElement(if (values == null) api.get("/api/admin/runtime-config")
            else api.send("PUT", "/api/admin/runtime-config", JsonObject(mapOf("values" to JsonObject(values.mapValues { JsonPrimitive(it.value) }))).toString())).jsonObject
        }.onSuccess { j -> items = j["items"].arr().mapNotNull { it.obj() }; draft.clear(); if (values != null) { msg = "Đã lưu, có hiệu lực ngay (máy chủ khác cập nhật trong ~1 phút)."; run() } }
            .onFailure { msg = it.friendly("Không lưu được.") }
        busy = false
    }
    suspend fun loadHook() { runCatching { api.admin("/api/admin/telegram/webhook") }.onSuccess { hook = it } }
    LaunchedEffect(Unit) { run(); config(null); loadHook() }
    val changed = draft.filterValues { it.isNotBlank() }
    AdminColumn(modifier) {
        Section("Kết nối hạ tầng") {
            Text(checks?.let { "Kiểm tra lúc ${vnDateTime(it.str("checkedAt")).substringAfter(' ')}" } ?: "Máy chủ kiểm tra trực tiếp từng dịch vụ.", color = Poko.muted, fontSize = 12.sp)
            if (checkError.isNotEmpty()) Text(checkError, color = Poko.error)
            checks?.get("checks").arr().mapNotNull { it.obj() }.filter { it.str("id") in setOf("firestore", "tokenizer") }.forEach { c ->
                val ok = c.str("ok") == "true"
                Text("${if (ok) "🟢" else "🔴"} ${c.str("label")}: ${if (ok) "✓" else "✗"} ${c.str("detail")}", fontSize = 13.sp)
            }
            TextButton({ scope.launch { run() } }) { Text("Kiểm tra lại") }
        }
        Section("Khóa API & cấu hình") {
            Text("Giá trị lưu ở đây ghi đè biến môi trường Vercel. Để trống ô = giữ nguyên. Khóa bí mật không bao giờ hiện đủ.", color = Poko.muted, fontSize = 12.sp)
            Button({ scope.launch { config(changed) } }, enabled = !busy && changed.isNotEmpty()) { Text(if (busy) "Đang lưu…" else "Lưu" + if (changed.isNotEmpty()) " (${changed.size})" else "") }
            if (msg.isNotEmpty()) Text(msg, fontSize = 12.sp)
        }
        items.groupBy { it.str("group") }.forEach { (group, list) ->
            Section(group) {
                if (group == "Gửi mail") FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    cfg?.get("smtp").arr().mapNotNull { it.obj() }.forEach { p ->
                        WebChip(draft["SMTP_HOST"] == p.str("host"), p.str("name")) {
                            draft["SMTP_HOST"] = p.str("host"); draft["SMTP_PORT"] = p.str("port")
                            if (email.isNotEmpty()) { if (draft["SMTP_USER"].isNullOrBlank()) draft["SMTP_USER"] = email; if (draft["MAIL_FROM"].isNullOrBlank()) draft["MAIL_FROM"] = "PokoNihongo <$email>" }
                        }
                    }
                }
                list.forEach { i ->
                    val k = i.str("key")
                    val m = meta?.get(k).obj()
                    val src = i.str("source")
                    Text("${if (src.isNotEmpty()) "🟢" else "🔴"} ${m.str("label").ifEmpty { k }}", fontWeight = FontWeight.Bold, fontSize = 14.sp)
                    Text(k + when { i.str("readOnly") == "true" -> if (src.isNotEmpty()) " · Đã đặt ở Vercel" else " · Chưa đặt ở Vercel"; src == "env" -> " · Vercel"; src == "admin" -> " · Đặt ở đây"; else -> "" },
                        fontFamily = FontFamily.Monospace, fontSize = 10.sp, color = Poko.muted)
                    when {
                        i.str("readOnly") == "true" -> TextButton({
                            val v = java.security.SecureRandom().let { r -> ByteArray(24).also(r::nextBytes) }.joinToString("") { "%02x".format(it) }
                            (context.getSystemService(android.content.Context.CLIPBOARD_SERVICE) as android.content.ClipboardManager).setPrimaryClip(android.content.ClipData.newPlainText(k, v))
                            msg = "Đã tạo và sao chép mã mới. Dán vào biến CRON_SECRET trên Vercel rồi Redeploy."
                        }) { Text("Tạo mã ngẫu nhiên & sao chép") }
                        k == "BANK_ID" -> {
                            val cur = draft[k] ?: i.str("value")
                            Text("Đang chọn: " + (banks.firstOrNull { it.first == cur }?.second ?: cur.ifEmpty { "chưa có" }), fontSize = 13.sp)
                            OutlinedTextField(bankQ, { bankQ = it }, label = { Text("Tìm ngân hàng") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                            if (bankQ.isNotBlank()) FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                banks.filter { upperNoMarks("${it.second} ${it.first}").contains(upperNoMarks(bankQ)) }.take(12).forEach { (bin, name) ->
                                    WebChip(cur == bin, name) { draft[k] = bin; bankQ = "" }
                                }
                            }
                        }
                        else -> OutlinedTextField(draft[k] ?: "", { v -> draft[k] = if (k == "BANK_ACCOUNT_NAME") upperNoMarks(v) else v },
                            placeholder = { Text(i.str("value").ifEmpty { m.str("placeholder").ifEmpty { "Chưa cấu hình" } } + if (src == "env" && i.str("value").isNotEmpty()) "  (từ Vercel)" else "", maxLines = 1) },
                            singleLine = true, modifier = Modifier.fillMaxWidth(),
                            visualTransformation = if (i.str("secret") == "true") PasswordVisualTransformation() else androidx.compose.ui.text.input.VisualTransformation.None,
                            keyboardOptions = if (k == "SMTP_PORT" || k == "BANK_ACCOUNT") KeyboardOptions(keyboardType = KeyboardType.Number) else KeyboardOptions.Default)
                    }
                    m.str("hint").takeIf { it.isNotEmpty() }?.let { Text(it, color = Poko.muted, fontSize = 11.sp) }
                    m.str("link").takeIf { it.isNotEmpty() }?.let { link -> TextButton({ context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(link))) }) { Text("Lấy ở đây") } }
                    if (src == "admin" && i.str("readOnly") != "true") TextButton({ scope.launch { config(mapOf(k to "")) } }, enabled = !busy) { Text("Dùng lại biến Vercel") }
                }
                if (group == "Telegram admin") TelegramTools(draft, hook, busy, { busy = it }, { items = it }, { scope.launch { loadHook() } })
            }
        }
    }
}

@Composable
private fun TelegramTools(draft: MutableMap<String, String>, hook: JsonObject?, busy: Boolean, setBusy: (Boolean) -> Unit, setItems: (List<JsonObject>) -> Unit, reloadHook: () -> Unit) {
    val api = LocalApi.current
    val scope = rememberCoroutineScope()
    var tg by remember { mutableStateOf("") }
    var hookMsg by remember { mutableStateOf("") }
    Text("Nhắn /start cho bot (tạo bot với @BotFather), dán Bot token, để trống Chat id rồi bấm Gửi thử: app tự lấy chat id.", color = Poko.muted, fontSize = 11.sp)
    Button({
        setBusy(true); tg = ""
        scope.launch {
            // Sends the token / chat id being typed so they need no Lưu first.
            runCatching { Json.parseToJsonElement(api.post("/api/admin/telegram/test", JsonObject(body("TELEGRAM_BOT_TOKEN" to (draft["TELEGRAM_BOT_TOKEN"] ?: ""), "TELEGRAM_CHAT_ID" to (draft["TELEGRAM_CHAT_ID"] ?: ""))).toString())).jsonObject }
                .onSuccess { j ->
                    j["items"]?.let { setItems(it.arr().mapNotNull { x -> x.obj() }); draft.remove("TELEGRAM_BOT_TOKEN"); draft.remove("TELEGRAM_CHAT_ID") }
                    tg = if (j.str("success") == "true") "✓ Đã gửi tin thử. Mở Telegram để xem" + j.str("chatId").let { if (it.isEmpty()) "." else " (đã tự lưu chat id $it)." } else "✗ " + j.str("error")
                }.onFailure { tg = "✗ " + it.friendly("Không kết nối được máy chủ, thử lại sau.") }
            setBusy(false)
        }
    }, enabled = !busy) { Text(if (busy) "Đang gửi…" else "Gửi thử Telegram") }
    if (tg.isNotEmpty()) Text(tg, fontSize = 12.sp, fontWeight = FontWeight.Bold)
    Text("Chat với học viên: tin hỗ trợ về Telegram; bấm Trả lời (Reply) tin đó để nhắn lại. " +
        (hook?.let { if (it.str("active") == "true") "Đang bật." else if (it.str("url").isNotEmpty()) "Webhook đang trỏ tới tên miền khác." else "Chưa bật nhận trả lời." } ?: "") +
        (hook?.str("lastError")?.takeIf { it.isNotEmpty() }?.let { " Lỗi gần nhất từ Telegram: $it" } ?: ""), fontSize = 12.sp)
    Button({
        setBusy(true); hookMsg = ""
        scope.launch {
            runCatching { api.admin("/api/admin/telegram/webhook", emptyMap()) }.onSuccess { hookMsg = "✓ Đã bật. Từ giờ bấm Trả lời (Reply) tin hỗ trợ trên Telegram là học viên nhận được." }
                .onFailure { hookMsg = "✗ " + it.friendly() }
            reloadHook(); setBusy(false)
        }
    }, enabled = !busy, colors = ButtonDefaults.buttonColors(containerColor = Poko.muted)) { Text(if (hook?.str("active") == "true") "Đăng ký lại webhook" else "Bật nhận trả lời từ Telegram") }
    if (hookMsg.isNotEmpty()) Text(hookMsg, fontSize = 12.sp, fontWeight = FontWeight.Bold)
}

// ── Vi phạm CSP ─────────────────────────────────────────────────────────────

/** Admin: CSP violations collected while the policy is report-only, like CspReportsPanel. */
@Composable
internal fun AdminCsp(modifier: Modifier) {
    val api = LocalApi.current
    var rows by remember { mutableStateOf<List<JsonObject>?>(null) }
    var error by remember { mutableStateOf("") }
    LaunchedEffect(Unit) { runCatching { api.admin("/api/admin/csp-reports") }.onSuccess { rows = it["reports"].arr().mapNotNull { r -> r.obj() } }.onFailure { error = it.friendly("Chưa tải được báo cáo CSP.") } }
    AdminColumn(modifier) {
        Text("Trình duyệt báo lại các nguồn mà chính sách bảo mật nội dung sẽ chặn nếu bật chế độ chặn thật. Danh sách rỗng sau thời gian dùng đủ tính năng là điều kiện để bật chặn.", color = Poko.muted, fontSize = 12.sp)
        if (error.isNotEmpty()) Text(error, color = Poko.error)
        rows?.let { if (it.isEmpty()) Text("Chưa có vi phạm nào.", color = Poko.brandDeep) }
        rows.orEmpty().forEach { r ->
            Card {
                Text(r.str("directive"), fontFamily = FontFamily.Monospace, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                Text(r.str("blocked"), fontFamily = FontFamily.Monospace, fontSize = 12.sp)
                Text("${r.str("page")} · ${r.str("count")} lần · lần cuối ${vnDateTime(r.str("lastSeen"))}", color = Poko.muted, fontSize = 12.sp)
            }
        }
    }
}

/** The web's mergeCatalog: code videos with admin overrides, then videos added in Admin; sorted by order. Students see only status active. */
internal fun mergeShadowing(builtin: List<JsonObject>, entries: List<JsonObject>): List<JsonObject> {
    val byId = entries.associateBy { it.str("videoId") }
    val codeIds = builtin.map { it.str("id") }.toSet()
    val fromCode = builtin.mapIndexed { i, v ->
        val o = byId[v.str("id")]
        fun pick(k: String, ok: String = k) = o?.str(ok)?.ifEmpty { null } ?: v.str(k)
        JsonObject(body("id" to v.str("id"), "title" to pick("title"), "level" to pick("level"), "category" to pick("category"), "source" to pick("source"),
            "description" to pick("description"), "status" to (o?.str("status")?.ifEmpty { null } ?: "active"), "duration" to v.str("duration"), "code" to v.str("code"),
            "order" to (o?.int("order") ?: v.int("order") ?: i), "added" to false, "durationSeconds" to v.int("durationSeconds"),
            "hasAnswers" to (v.str("hasAnswers") == "true"), "cueCount" to v.int("cueCount")?.takeIf { it > 0 }, "createdAt" to v.str("createdAt")))
    }
    val added = entries.filter { it.str("videoId") !in codeIds && it.str("builtin") != "true" }.map { e ->
        JsonObject(body("id" to e.str("videoId"), "title" to e.str("title"), "level" to e.str("level"), "category" to e.str("category"),
            "source" to e.str("source").ifEmpty { e.str("channel").ifEmpty { "Video Shadowing" } },
            "description" to e.str("description").ifEmpty { "Video luyện nghe ${e.str("level")}${e.str("channel").takeIf { it.isNotEmpty() }?.let { " của kênh $it" } ?: ""}, có phụ đề tiếng Nhật." },
            "status" to e.str("status"), "order" to (e.int("order") ?: 0), "duration" to (e.int("durationSeconds")?.let { "%d:%02d".format(it / 60, it % 60) } ?: ""), "cueCount" to e.int("cueCount"), "added" to true,
            "durationSeconds" to e.int("durationSeconds"), "createdAt" to e.str("createdAt"), "thumbnail" to e.str("thumbnail")))
    }
    return (fromCode + added).sortedBy { it.int("order") ?: 0 }
}

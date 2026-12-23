package app.nihongo.study.nativeapp

import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.liveRegion
import android.content.Context
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.launch
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

/** Web parseShadowingTime: seconds or mm:ss / hh:mm:ss (comma or dot decimals), never negative. */
internal fun parseShadowingTime(input: String): Double? {
    val v = input.trim().replace(',', '.')
    if (!Regex("""^\d+(?:\.\d+)?$""").matches(v) && !Regex("""^\d+:\d{2}(?::\d{2})?(?:\.\d+)?$""").matches(v)) return null
    val parts = v.split(':').map { it.toDouble() }
    if (parts.drop(1).any { it >= 60 }) return null
    return parts.fold(0.0) { s, p -> s * 60 + p }
}

/** Web shadowing-draft:<uid>:<videoId>: unsaved caption edits survive closing the app. */
internal object ShadowingDraft {
    private fun prefs(c: Context) = c.getSharedPreferences("shadowing", Context.MODE_PRIVATE)
    fun load(c: Context, key: String): Pair<List<JsonObject>, String?>? = runCatching {
        val o = Json.parseToJsonElement(prefs(c).getString("draft:$key", null) ?: return null).obj() ?: return null
        o["cues"].arr().mapNotNull { it.obj() }.takeIf { it.isNotEmpty() }?.let { it to o.str("revision").ifEmpty { null } }
    }.getOrNull()
    fun save(c: Context, key: String, cues: List<JsonObject>, revision: String?) =
        prefs(c).edit().putString("draft:$key", JsonObject(mapOf("cues" to JsonArray(cues), "revision" to JsonPrimitive(revision))).toString()).apply()
    fun clear(c: Context, key: String) = prefs(c).edit().remove("draft:$key").apply()
}

/** Web shadowing/SubtitleEditor.tsx: edit a video's captions line by line or from SRT/VTT, then save them to the learner's own copy (POST /api/shadowing/video). */
@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun SubtitleEditor(videoId: String, title: String, cues: List<JsonObject>, selected: Int, revision: String?, modifier: Modifier,
                            catalog: Boolean = false, onChange: (List<JsonObject>) -> Unit, onSaved: (String, String) -> Unit) {
    val api = LocalApi.current
    val scope = rememberCoroutineScope()
    var name by remember { mutableStateOf(title.ifEmpty { "Video Shadowing của tôi" }) }
    LaunchedEffect(title) { if (title.isNotEmpty()) name = title }
    var bulk by remember { mutableStateOf("") }
    var showBulk by remember { mutableStateOf(false) }
    // Web: picking another line (or changing the draft) loads that line into the fields.
    val cur = cues.getOrNull(selected)
    fun num(k: String, d: Double) = jsNum((cur?.get(k) as? JsonPrimitive)?.content?.toDoubleOrNull() ?: d)
    var text by remember(selected, cues) { mutableStateOf(cur.str("text")) }
    var translation by remember(selected, cues) { mutableStateOf(cur.str("translation")) }
    var start by remember(selected, cues) { mutableStateOf(num("start", 0.0)) }
    var end by remember(selected, cues) { mutableStateOf(num("end", 5.0)) }
    var notice by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    fun saveLine(add: Boolean) {
        val from = parseShadowingTime(start); val to = parseShadowingTime(end)
        if (text.isBlank() || from == null || to == null || to <= from) { notice = "Nhập câu và thời gian kết thúc lớn hơn bắt đầu."; return }
        val prev = if (add) null else cues.getOrNull(selected)
        val same = prev?.str("text") == text.trim()
        val next = buildMap<String, JsonElement> {
            put("id", JsonPrimitive(prev?.str("id")?.ifEmpty { null } ?: "manual-${java.util.UUID.randomUUID()}"))
            put("text", JsonPrimitive(text.trim())); put("start", JsonPrimitive(from)); put("end", JsonPrimitive(to)); put("translation", JsonPrimitive(translation.trim()))
            if (same) prev!!["readings"]?.let { put("readings", it) }
            if (same && prev!!.str("start").toDoubleOrNull() == from && prev.str("end").toDoubleOrNull() == to) prev["timings"]?.let { put("timings", it) }
        }
        onChange(if (prev != null) cues.toMutableList().also { it[selected] = JsonObject(next) } else cues + JsonObject(next))
        notice = "Đã cập nhật bản nháp. Bấm Lưu vào database để đồng bộ."
    }
    fun save(prepare: Boolean) {
        if (cues.isEmpty()) { notice = "Thêm ít nhất một câu có mốc thời gian."; return }
        busy = true; notice = ""
        scope.launch {
            runCatching {
                var next = cues.toMutableList()
                if (prepare) for (i in next.indices step 25) {
                    notice = "Đang chuẩn bị cách đọc và bản dịch: $i/${next.size} câu…"
                    val r = Json.parseToJsonElement(api.post("/api/shadowing/prepare", JsonObject(mapOf("cues" to JsonArray(next.subList(i, minOf(i + 25, next.size))))).toString())).obj()
                    val got = r?.get("cues").arr().mapNotNull { it.obj() }
                    if (got.isEmpty()) error(r.str("error").ifEmpty { "Chưa chuẩn bị được phụ đề." })
                    next = (next.subList(0, i) + got + next.subList(minOf(i + got.size, next.size), next.size)).toMutableList()
                    onChange(next.toList())
                }
                // Admin editing a library video saves to the shared catalog instead of the learner's own copy.
                val r = Json.parseToJsonElement(if (catalog) api.send("PUT", "/api/admin/shadowing/catalog/$videoId/captions", JsonObject(mapOf("cues" to JsonArray(next))).toString())
                    else api.post("/api/shadowing/video", JsonObject(mapOf("videoId" to JsonPrimitive(videoId), "title" to JsonPrimitive(name),
                    "cues" to JsonArray(next), "revision" to JsonPrimitive(revision))).toString())).obj()
                if (r.str("success") == "false") error(r.str("error").ifEmpty { "Chưa lưu được phụ đề." })
                onSaved(r.str("revision").ifEmpty { revision ?: "" }, name)
                notice = if (catalog) "Đã lưu ${next.size} câu vào thư viện chung." else "Đã lưu ${next.size} câu vào database của bạn."
            }.onFailure { notice = it.friendly("Chưa lưu được dữ liệu. Bản nháp vẫn được giữ.") }
            busy = false
        }
    }
    // Web classes as the site theme repaints them: section bg-slate-900 / fields bg-slate-950 / buttons bg-slate-700 → soft, slate-600 borders → line,
    // slate-100 text → ink, slate-400 → muted, violet / blue-600 buttons → primary, amber-200 notice → accent.
    @Composable fun Field(label: String, value: String, enabled: Boolean = true, minLines: Int = 1, modifier: Modifier = Modifier.fillMaxWidth(), onValue: (String) -> Unit) =
        Column(modifier) {
            Text(label, color = Poko.ink, fontSize = 14.sp)
            androidx.compose.foundation.text.BasicTextField(value, onValue, enabled = enabled, singleLine = minLines == 1, minLines = minLines,
                textStyle = androidx.compose.ui.text.TextStyle(color = if (enabled) Poko.ink else Poko.muted, fontSize = 15.sp, localeList = JaLocale),
                cursorBrush = androidx.compose.ui.graphics.SolidColor(Poko.ink),
                modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(8.dp)).background(Poko.soft).border(1.dp, Poko.line, RoundedCornerShape(8.dp)).padding(8.dp).a11y(label))
        }
    @Composable fun Btn(label: String, primary: Boolean, enabled: Boolean = !busy, on: () -> Unit) =
        Text(label, color = if (primary) Poko.onBrand else Poko.ink, fontSize = 14.sp, modifier = Modifier.alpha(if (enabled || !primary) 1f else 0.4f).clip(RoundedCornerShape(8.dp))
            .background(if (primary) Poko.brand else Poko.soft).clickable(enabled = enabled, role = androidx.compose.ui.semantics.Role.Button, onClick = on).padding(8.dp))
    Column(modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(Poko.soft).border(1.dp, Poko.line, RoundedCornerShape(12.dp)).verticalScroll(rememberScrollState()).padding(16.dp)
        .a11y("Soạn phụ đề video"), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Text(if (catalog) "Sửa phụ đề thư viện chung" else "Soạn phụ đề", color = Poko.ink, fontWeight = FontWeight.Bold)
        Field("Tên video", name) { name = it }
        // Android: no file picker here; paste the SRT / VTT text (the web also takes a file).
        Text((if (showBulk) "▾ " else "▸ ") + "Nhập SRT / VTT", color = Poko.ink, fontSize = 14.sp, modifier = Modifier.clickable { showBulk = !showBulk })
        if (showBulk) {
            Field("Nội dung SRT hoặc VTT", bulk, minLines = 5) { bulk = it }
            Btn("Dùng phụ đề này", false) {
                val parsed = runCatching { parseSubtitles(bulk) }.getOrElse { notice = it.message ?: "Cần phụ đề SRT/VTT có mốc thời gian."; return@Btn }
                if (parsed.isEmpty()) { notice = "Cần phụ đề SRT/VTT có mốc thời gian."; return@Btn }
                onChange(parsed); notice = "Đã nhập phụ đề vào bản nháp."
            }
        }
        Text("Câu ${selected + 1} · chọn câu trong bản chép để sửa", color = Poko.muted, fontSize = 14.sp)
        Field("Tiếng Nhật", text, enabled = !busy, minLines = 3) { text = it; translation = "" }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Field("Bắt đầu (giây / mm:ss)", start, modifier = Modifier.weight(1f)) { start = it }
            Field("Kết thúc", end, modifier = Modifier.weight(1f)) { end = it }
        }
        Field("Nghĩa tiếng Việt", translation, minLines = 2) { translation = it }
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Btn("Cập nhật câu", false) { saveLine(false) }
            Btn("Thêm câu mới", false) { saveLine(true) }
            Btn("Bỏ câu khỏi bản nháp", false, !busy && cues.isNotEmpty()) { onChange(cues.filterIndexed { i, _ -> i != selected }) }
        }
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Btn("Tạo Furigana, dịch và lưu", true) { save(true) }
            Btn("Lưu vào database", true) { save(false) }
        }
        if (notice.isNotEmpty()) Text(notice, color = Poko.accent, fontSize = 14.sp, modifier = Modifier.semantics { liveRegion = androidx.compose.ui.semantics.LiveRegionMode.Polite })
    }
}

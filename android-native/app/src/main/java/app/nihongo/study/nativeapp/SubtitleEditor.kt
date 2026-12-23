package app.nihongo.study.nativeapp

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
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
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
    // Web field: bg-slate-950, text-slate-100, border-slate-600.
    val fc = androidx.compose.material3.OutlinedTextFieldDefaults.colors(focusedTextColor = Color(0xFFF1F5F9), unfocusedTextColor = Color(0xFFF1F5F9), disabledTextColor = Color(0xFF94A3B8),
        focusedContainerColor = Color(0xFF020617), unfocusedContainerColor = Color(0xFF020617), disabledContainerColor = Color(0xFF020617),
        focusedBorderColor = Color(0xFF94A3B8), unfocusedBorderColor = Color(0xFF475569), focusedLabelColor = Color(0xFFCBD5E1), unfocusedLabelColor = Color(0xFF94A3B8), cursorColor = Color.White)
    @Composable fun Btn(label: String, color: Color, enabled: Boolean = !busy, on: () -> Unit) =
        Button(on, enabled = enabled, shape = RoundedCornerShape(8.dp), colors = ButtonDefaults.buttonColors(containerColor = color)) { Text(label, fontSize = 13.sp) }
    Column(modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(Color(0xFF1E293B)).verticalScroll(rememberScrollState()).padding(14.dp)
        .a11y("Soạn phụ đề video"), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(if (catalog) "Sửa phụ đề thư viện chung" else "Soạn phụ đề", color = Color.White, fontWeight = FontWeight.Bold)
        OutlinedTextField(name, { name = it }, label = { Text("Tên video") }, singleLine = true, colors = fc, modifier = Modifier.fillMaxWidth())
        // Android: no file picker here; paste the SRT / VTT text (the web also takes a file).
        TextButton({ showBulk = !showBulk }) { Text((if (showBulk) "▾ " else "▸ ") + "Nhập SRT / VTT", color = Color(0xFFCBD5E1), fontSize = 13.sp) }
        if (showBulk) {
            OutlinedTextField(bulk, { bulk = it }, label = { Text("Nội dung SRT hoặc VTT") }, minLines = 4, colors = fc, modifier = Modifier.fillMaxWidth())
            Btn("Dùng phụ đề này", Color(0xFF334155)) {
                val parsed = runCatching { parseSubtitles(bulk) }.getOrElse { notice = it.message ?: "Cần phụ đề SRT/VTT có mốc thời gian."; return@Btn }
                if (parsed.isEmpty()) { notice = "Cần phụ đề SRT/VTT có mốc thời gian."; return@Btn }
                onChange(parsed); notice = "Đã nhập phụ đề vào bản nháp."
            }
        }
        Text("Câu ${selected + 1} · chọn câu trong bản chép để sửa", color = Color(0xFF94A3B8), fontSize = 13.sp)
        OutlinedTextField(text, { text = it; translation = "" }, label = { Text("Tiếng Nhật") }, enabled = !busy, minLines = 2, colors = fc, modifier = Modifier.fillMaxWidth())
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedTextField(start, { start = it }, label = { Text("Bắt đầu (giây / mm:ss)") }, singleLine = true, colors = fc, modifier = Modifier.weight(1f))
            OutlinedTextField(end, { end = it }, label = { Text("Kết thúc") }, singleLine = true, colors = fc, modifier = Modifier.weight(1f))
        }
        OutlinedTextField(translation, { translation = it }, label = { Text("Nghĩa tiếng Việt") }, colors = fc, modifier = Modifier.fillMaxWidth())
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Btn("Cập nhật câu", Color(0xFF334155)) { saveLine(false) }
            Btn("Thêm câu mới", Color(0xFF334155)) { saveLine(true) }
            Btn("Bỏ câu khỏi bản nháp", Color(0xFF334155), !busy && cues.isNotEmpty()) { onChange(cues.filterIndexed { i, _ -> i != selected }) }
        }
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Btn("Tạo Furigana, dịch và lưu", Color(0xFF7C3AED)) { save(true) }
            Btn("Lưu vào database", Color(0xFF2563EB)) { save(false) }
        }
        if (notice.isNotEmpty()) Text(notice, color = Color(0xFFFDE68A), fontSize = 13.sp)
    }
}

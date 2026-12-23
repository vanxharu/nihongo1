package app.nihongo.study.nativeapp

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Row
import androidx.compose.ui.text.*
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.launch
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import java.security.MessageDigest

/** Web ai/AiAnalyzeButton: shared AI analyses (static file, then /api/ai/analysis/lookup, then create, which needs sign-in). */
private val AI_TITLES = mapOf("vocab" to "Phân tích từ vựng", "sentence" to "Phân tích câu ví dụ", "reading" to "Phân tích bài đọc",
    "video" to "Phân tích câu thoại", "grammar" to "Phân tích ngữ pháp", "question" to "Phân tích câu hỏi")
private val aiMemo = HashMap<String, JsonObject>()

/** Server analysisKey: sha256("kind\ntext.trim()") hex, first 40 chars; names the static /ai-analysis/<key>.json. */
internal fun analysisKey(kind: String, text: String) =
    MessageDigest.getInstance("SHA-256").digest("$kind\n${text.trim()}".toByteArray()).joinToString("") { "%02x".format(it) }.take(40)

@Composable
fun AiAnalyzeButton(kind: String, text: String, context: String = "") {
    if (text.isBlank()) return
    val api = LocalApi.current
    val scope = rememberCoroutineScope()
    var open by remember { mutableStateOf(false) }
    var state by remember { mutableStateOf("idle") }
    var result by remember { mutableStateOf<JsonObject?>(null) }
    var error by remember { mutableStateOf("") }
    val title = AI_TITLES[kind] ?: "Phân tích"
    val key = "$kind\n${text.trim()}"
    fun run() {
        open = true
        aiMemo[key]?.let { result = it; state = "done"; return }
        state = "loading"; error = ""
        scope.launch {
            try {
                val ready = runCatching { Json.parseToJsonElement(api.send("GET", "/ai-analysis/${analysisKey(kind, text)}.json")).obj()?.get("analysis").obj() }.getOrNull()
                val found = ready ?: try {
                    Json.parseToJsonElement(api.post("/api/ai/analysis/lookup", JsonObject(mapOf("kind" to JsonPrimitive(kind), "text" to JsonPrimitive(text))).toString())).obj()?.get("analysis").obj()
                } catch (e: java.io.IOException) { if (e.message == "Chưa có phân tích.") null else throw e }
                val a = found ?: Json.parseToJsonElement(api.post("/api/ai/analysis", JsonObject(mapOf("kind" to JsonPrimitive(kind), "text" to JsonPrimitive(text),
                    "context" to JsonPrimitive(context))).toString())).obj()?.get("analysis").obj() ?: throw java.io.IOException("AI chưa phân tích được.")
                aiMemo[key] = a; result = a; state = "done"
            } catch (e: Exception) {
                error = if (e is java.net.UnknownHostException || e is java.net.SocketTimeoutException) "Mất kết nối, thử lại sau." else e.message ?: "Có lỗi xảy ra."
                state = "error"
            }
        }
    }
    val points = result?.get("points").arr().mapNotNull { it.obj() }.map { it.str("title") to it.str("body") }
    val marked = remember(result, text) { if (result != null && text.length <= 400) AnalysisHighlights.of(text, points) else null }
    val hl = marked?.first?.takeIf { it.isNotEmpty() }
    var picked by remember(result) { mutableIntStateOf(0) }
    val sel = hl?.get(minOf(picked, hl.size - 1))
    // Words inside the picked chunk; homographs take the meaning this analysis' translation uses.
    val chunkCtx = if (hl?.any { it.type == "chunk" } == true && kind != "vocab" && kind != "grammar") (listOf(result!!.str("translation")) + points.map { it.second }).joinToString(" ") else null
    val spans = if (chunkCtx != null) rememberSpans(text, chunkCtx) else null
    TextButton({ run() }) { Text("✨", color = Poko.brand, modifier = Modifier.semantics { contentDescription = "$title bằng AI" }) }
    if (open) AlertDialog({ open = false }, confirmButton = { TextButton({ open = false }) { Text("Đóng") } },
        title = { Column {
            Text("✨ ${title.uppercase()}", color = Poko.brand, fontSize = 12.sp, fontWeight = FontWeight.Black)
            if (hl != null && state == "done") Text(buildAnnotatedString {
                append(text)
                hl.forEachIndexed { i, h ->
                    val on = h === sel
                    val (bg, line) = when (h.type) { "vocab" -> (if (on) Blue else Blue.copy(alpha = 0.18f)) to Blue; "chunk" -> Teal.copy(alpha = if (on) 0.32f else 0.12f) to Teal; else -> Orange.copy(alpha = if (on) 0.35f else 0.16f) to Orange }
                    addLink(LinkAnnotation.Clickable("h$i", TextLinkStyles(SpanStyle(background = bg, color = if (on && h.type == "vocab") Color.White else Color.Unspecified,
                        textDecoration = TextDecoration.Underline, fontWeight = FontWeight.Bold))) { picked = i }, h.start, h.end)
                }
            }, fontSize = 20.sp, lineHeight = 36.sp, fontWeight = FontWeight.Bold, style = TextStyle(localeList = JaLocale), modifier = Modifier.padding(top = 8.dp))
            else Text(text, fontSize = 16.sp, fontWeight = FontWeight.Bold, maxLines = 3, style = TextStyle(localeList = JaLocale), modifier = Modifier.padding(top = 4.dp))
        } },
        text = { Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            when (state) {
                "loading" -> Text("Đang tải phân tích…", color = Poko.muted, fontSize = 14.sp)
                "error" -> { Text(error, color = Color(0xFFFB7185), fontSize = 14.sp); TextButton({ run() }) { Text("Thử lại") } }
                "done" -> result?.let { r ->
                    if (hl != null && sel != null) {
                        Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                            listOf("chunk" to "Cụm câu", "vocab" to "Từ vựng", "grammar" to "Ngữ pháp").filter { (t, _) -> hl.any { it.type == t } }.forEach { (t, l) ->
                                Text("▁ $l", fontSize = 11.sp, color = when (t) { "vocab" -> Blue; "chunk" -> Teal; else -> Orange })
                            }
                            Text("Bấm vào phần tô màu để xem", fontSize = 11.sp, color = Poko.muted)
                        }
                        val c = when (sel.type) { "vocab" -> Blue; "chunk" -> Teal; else -> Orange }
                        Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(c.copy(alpha = 0.08f)).border(1.dp, c.copy(alpha = 0.45f), RoundedCornerShape(12.dp)).padding(12.dp)) {
                            Text(buildAnnotatedString { withStyle(SpanStyle(fontWeight = FontWeight.Bold, fontSize = 18.sp)) { append(sel.label) }; if (sel.reading.isNotEmpty()) withStyle(SpanStyle(color = Poko.muted)) { append("  " + sel.reading) } },
                                style = TextStyle(localeList = JaLocale))
                            Text(sel.meaning, fontSize = 15.sp)
                            sel.inner.forEach { w -> Text(buildAnnotatedString { withStyle(SpanStyle(fontWeight = FontWeight.Bold)) { append(w.label) }; if (w.reading.isNotEmpty()) withStyle(SpanStyle(color = Poko.muted)) { append(" " + w.reading) }; append(": " + w.meaning) },
                                fontSize = 13.sp, modifier = Modifier.padding(top = 4.dp)) }
                            var at = 0
                            val inChunk = if (sel.type != "chunk") emptyList() else spans.orEmpty().mapNotNull { sp -> val start = at; at += sp.t.length; sp.hit?.takeIf { start >= sel.start && start + sp.t.length <= sel.end } }
                            if (inChunk.isNotEmpty()) Column(Modifier.padding(top = 8.dp)) {
                                Text("Từ trong cụm", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = Poko.muted)
                                inChunk.forEach { h ->
                                    val m = SenseMeaning(h.surface ?: h.word, h.meaning, JaWords.sentenceAt(text, h.at))
                                    Text(buildAnnotatedString { withStyle(SpanStyle(fontWeight = FontWeight.Bold)) { append(h.word) }; if (h.reading.isNotEmpty() && h.reading != h.word) withStyle(SpanStyle(color = Poko.muted)) { append(" " + h.reading) }; append(": "); append(m) },
                                        fontSize = 13.sp, style = TextStyle(localeList = JaLocale))
                                }
                            }
                        }
                    }
                    if (r.str("translation").isNotEmpty()) Column {
                        if (hl == null) Text("Dịch", color = Poko.muted, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                        Text(r.str("translation"), fontSize = if (hl != null) 16.sp else 14.sp)
                    }
                    if (r.str("summary").isNotEmpty()) Text(r.str("summary"), fontSize = 14.sp)
                    points.forEachIndexed { i, (t, b) ->
                        if (marked?.second?.contains(i) != true) Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(Poko.soft).padding(12.dp)) {
                            Text(t, fontWeight = FontWeight.Bold, fontSize = 14.sp); Text(b, fontSize = 14.sp)
                        }
                    }
                    Text("Phân tích bằng AI, có thể chưa chính xác — hãy đối chiếu với giáo trình.", color = Poko.muted, fontSize = 11.sp)
                }
            }
        } })
}

private val Blue = Color(0xFF3B82F6)
private val Teal = Color(0xFF0D9488)
private val Orange = Color(0xFFEA580C)

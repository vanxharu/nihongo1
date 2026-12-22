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
    TextButton({ run() }) { Text("✨", color = Poko.brand, modifier = Modifier.semantics { contentDescription = "$title bằng AI" }) }
    if (open) AlertDialog({ open = false }, confirmButton = { TextButton({ open = false }) { Text("Đóng") } },
        title = { Column {
            Text("✨ ${title.uppercase()}", color = Poko.brand, fontSize = 12.sp, fontWeight = FontWeight.Black)
            Text(text, fontSize = 16.sp, fontWeight = FontWeight.Bold, maxLines = 3, style = TextStyle(localeList = JaLocale), modifier = Modifier.padding(top = 4.dp))
        } },
        text = { Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            when (state) {
                "loading" -> Text("Đang tải phân tích…", color = Poko.muted, fontSize = 14.sp)
                "error" -> { Text(error, color = Color(0xFFFB7185), fontSize = 14.sp); TextButton({ run() }) { Text("Thử lại") } }
                "done" -> result?.let { r ->
                    if (r.str("translation").isNotEmpty()) Column { Text("Dịch", color = Poko.muted, fontSize = 12.sp, fontWeight = FontWeight.Bold); Text(r.str("translation"), fontSize = 14.sp) }
                    if (r.str("summary").isNotEmpty()) Text(r.str("summary"), fontSize = 14.sp)
                    r["points"].arr().mapNotNull { it.obj() }.forEach { p ->
                        Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(Poko.soft).padding(12.dp)) {
                            Text(p.str("title"), fontWeight = FontWeight.Bold, fontSize = 14.sp); Text(p.str("body"), fontSize = 14.sp)
                        }
                    }
                    Text("Phân tích bằng AI, có thể chưa chính xác — hãy đối chiếu với giáo trình.", color = Poko.muted, fontSize = 11.sp)
                }
            }
        } })
}

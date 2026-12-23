package app.nihongo.study.nativeapp

import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.draw.alpha
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.clickable
import androidx.compose.foundation.border
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.launch
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

private val QUICK = listOf(
    "Phân biệt 尊敬語 và 謙譲語 thật dễ hiểu, kèm mẹo nhớ.",
    "Kiểm tra câu của tôi: 先生がおっしゃられました。",
    "Đổi sang kính ngữ khi nói với khách hàng: 社長はいま会議中です。",
    "伺う và 参る khác nhau thế nào?",
)

/** One chat turn: (role "user" | "ai", text, isError). */
private data class Turn(val role: String, val text: String, val error: Boolean = false)

/** The web's KeigoAssistant: ask about keigo or paste a sentence to check (/api/keigo/assist). */
@Composable
internal fun KeigoAssistant(modifier: Modifier, initialDraft: String = "", initialContext: String? = null) {
    val api = LocalApi.current
    val scope = rememberCoroutineScope()
    val turns = remember { mutableStateListOf<Turn>() }
    var draft by remember { mutableStateOf(initialDraft) }
    var context by remember { mutableStateOf(initialContext) }
    var busy by remember { mutableStateOf(false) }
    var job by remember { mutableStateOf<kotlinx.coroutines.Job?>(null) }
    val list = rememberLazyListState()
    LaunchedEffect(turns.size, busy) { if (turns.isNotEmpty()) list.animateScrollToItem(turns.size - if (busy) 0 else 1) }
    fun send(text: String = draft) {
        val q = text.trim()
        if (q.isEmpty() || busy) return
        val history = turns.filter { !it.error } + Turn("user", q)
        turns += Turn("user", q); draft = ""; busy = true
        job = scope.launch {
            val body = JsonObject(buildMap {
                put("messages", JsonArray(history.map { JsonObject(mapOf("role" to JsonPrimitive(it.role), "text" to JsonPrimitive(it.text))) }))
                context?.let { put("context", JsonPrimitive(it)) }
            })
            runCatching { Json.parseToJsonElement(api.post("/api/keigo/assist", body.toString())).obj().str("reply").ifEmpty { error("Trợ lý AI chưa trả lời được. Vui lòng thử lại.") } }
                .onSuccess { turns += Turn("ai", it) }
                .onFailure { if (it is kotlinx.coroutines.CancellationException) throw it; turns += Turn("ai", it.friendly("Trợ lý AI chưa trả lời được. Vui lòng thử lại."), error = true) }
            busy = false
        }
    }
    Column(modifier.fillMaxSize()) {
        Row(Modifier.fillMaxWidth().padding(16.dp, 4.dp), verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
            Text("Trợ lý kính ngữ", fontWeight = FontWeight.Bold, fontSize = 15.sp)
            Text("Giải thích, sửa câu, đổi câu sang 敬語. AI có thể sai, nên đối chiếu với phần Lý thuyết.", color = Poko.muted, fontSize = 12.sp)
            }
            if (turns.isNotEmpty()) TextButton({ job?.cancel(); turns.clear(); context = null; busy = false },
                Modifier.semantics { contentDescription = "Xoá cuộc trò chuyện" }) { Text("🗑", color = Poko.muted) }
        }
        LazyColumn(Modifier.weight(1f).fillMaxWidth(), state = list, contentPadding = androidx.compose.foundation.layout.PaddingValues(16.dp, 8.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)) {
            if (turns.isEmpty()) {
                item { Text("Hỏi bất cứ điều gì về kính ngữ, hoặc dán một câu để AI kiểm tra. Gợi ý:", color = Poko.muted, fontSize = 14.sp) }
                QUICK.forEach { q -> item { Text(q, style = TextStyle(localeList = JaLocale), fontSize = 14.sp, modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).border(1.dp, Poko.line, RoundedCornerShape(12.dp))
                    .clickable(role = androidx.compose.ui.semantics.Role.Button) { send(q) }.padding(12.dp, 8.dp)) } }
            }
            context?.let { c ->
                item {
                    Text("Đang hỏi về: $c", color = Poko.muted, fontSize = 12.sp, lineHeight = 20.sp, style = TextStyle(localeList = JaLocale),
                        modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(Poko.soft).padding(12.dp, 8.dp))
                }
            }
            itemsIndexed(turns) { _, t ->
                val mine = t.role == "user"
                Row(Modifier.fillMaxWidth(), horizontalArrangement = if (mine) Arrangement.End else Arrangement.Start) {
                    if (mine) Spacer(Modifier.width(40.dp))
                    Text(t.text, fontSize = 15.sp, lineHeight = 24.sp, style = TextStyle(localeList = JaLocale),
                        color = when { mine -> Poko.onBrand; t.error -> Poko.error; else -> Poko.ink },
                        modifier = Modifier.weight(1f, fill = false).clip(RoundedCornerShape(16.dp))
                            .background(when { mine -> Poko.brand; t.error -> Poko.errorSoft; else -> Poko.soft }).padding(12.dp, 8.dp))
                    if (!mine) Spacer(Modifier.width(40.dp))
                }
            }
            if (busy) item { Text("Đang suy nghĩ…", color = Poko.muted, fontSize = 14.sp) }
        }
        Box(Modifier.fillMaxWidth().height(1.dp).background(Poko.line))
        Row(Modifier.fillMaxWidth().padding(12.dp), verticalAlignment = Alignment.Bottom, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            WebField(draft, { draft = it.take(1500) }, "Nhập câu hỏi hoặc câu tiếng Nhật cần kiểm tra…", Modifier.weight(1f), fontSize = 14, ja = true, maxLines = 4)
            val can = !busy && draft.isNotBlank()
            Box(Modifier.size(44.dp).alpha(if (can) 1f else 0.4f).clip(RoundedCornerShape(12.dp)).background(Poko.brand)
                .clickable(enabled = can, role = androidx.compose.ui.semantics.Role.Button) { send() }.a11y("Gửi"), contentAlignment = Alignment.Center) {
                Text("➤", color = Poko.onBrand, fontSize = 16.sp)
            }
        }
    }
}

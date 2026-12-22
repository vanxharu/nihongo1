package app.nihongo.study.nativeapp

import android.content.Context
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
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.AssistChip
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.draw.clip
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.launch
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

private val LEVELS = listOf("N5", "N4", "N3", "N2", "N1")

/** Saved conversations (web: "Lịch sử trò chuyện", kept on this device): {id, persona, level, at, messages}, newest first. */
internal fun archiveThread(archive: List<JsonObject>, persona: String, level: String, messages: List<JsonObject>, now: Long = System.currentTimeMillis()): List<JsonObject> {
    if (messages.none { it.str("sender") == "user" }) return archive
    val entry = JsonObject(mapOf("id" to JsonPrimitive("$now"), "persona" to JsonPrimitive(persona), "level" to JsonPrimitive(level),
        "at" to JsonPrimitive(now), "messages" to JsonArray(messages.takeLast(60))))
    return (listOf(entry) + archive).take(20)
}
private fun prefs(c: Context) = c.getSharedPreferences("chat", Context.MODE_PRIVATE)
private fun msg(sender: String, text: String, extra: Map<String, String> = emptyMap()) =
    JsonObject(mapOf("sender" to JsonPrimitive(sender), "text" to JsonPrimitive(text)) + extra.filterValues { it.isNotEmpty() }.mapValues { JsonPrimitive(it.value) })

/** Chat AI (VIP): talk with one of the web's partners (data/chat-personas.json) via /api/japanese-chat; each partner and level keeps its own thread. */
@Composable
fun ChatScreen(modifier: Modifier) {
    val profile = LocalProfile.current
    if (!profile.vip) { VipOnly("Chat AI dành cho VIP", "Nâng cấp VIP để trò chuyện tiếng Nhật với AI không giới hạn.", modifier); return }
    val personas = rememberData(null, "data/chat-personas.json") { e: JsonElement -> e.arr().mapNotNull { it.obj() } } ?: return
    ChatRoom(personas, modifier)
}

@Composable
internal fun ChatRoom(personas: List<JsonObject>, modifier: Modifier) {
    val api = LocalApi.current
    val speech = LocalSpeech.current
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val chip = FilterChipDefaults.filterChipColors(selectedContainerColor = Poko.brand.copy(alpha = 0.2f))
    var personaId by rememberSaveable { mutableStateOf(prefs(context).getString("persona", personas.first().str("id"))!!) }
    var level by rememberSaveable { mutableStateOf(prefs(context).getString("level", "N4")!!) }
    val persona = personas.firstOrNull { it.str("id") == personaId } ?: personas.first()
    val greeting = persona["greeting"].obj()?.get(level).obj()
    val threadKey = "thread_${persona.str("id")}_$level"
    var messages by remember(threadKey) {
        mutableStateOf(runCatching { Json.parseToJsonElement(prefs(context).getString(threadKey, "")!!).arr().mapNotNull { it.obj() } }.getOrNull()
            ?: listOf(msg("ai", greeting.str("japanese"), mapOf("vietnameseTranslation" to greeting.str("vietnamese")))))
    }
    var hints by remember(threadKey) { mutableStateOf(greeting.strs("hints")) }
    var input by rememberSaveable { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var job by remember { mutableStateOf<kotlinx.coroutines.Job?>(null) }
    fun stop() { job?.cancel(); busy = false }
    var error by remember { mutableStateOf<String?>(null) }
    var replyTo by remember(threadKey) { mutableStateOf<String?>(null) }
    var archive by remember { mutableStateOf(runCatching { Json.parseToJsonElement(prefs(context).getString("archive", "[]")!!).arr().mapNotNull { it.obj() } }.getOrDefault(emptyList())) }
    var showHistory by remember { mutableStateOf(false) }
    fun saveArchive(a: List<JsonObject>) { archive = a; prefs(context).edit().putString("archive", JsonArray(a).toString()).apply() }
    fun fresh() = listOf(msg("ai", greeting.str("japanese"), mapOf("vietnameseTranslation" to greeting.str("vietnamese"))))
    val list = rememberLazyListState()
    LaunchedEffect(messages.size) { if (messages.isNotEmpty()) list.animateScrollToItem(messages.size - 1) }
    fun store(m: List<JsonObject>) { messages = m; prefs(context).edit().putString(threadKey, JsonArray(m.takeLast(60)).toString()).apply() }

    // Web "Gọi thoại Live": listen → AI answers aloud → listen again, until the learner closes the recognizer or ends the call.
    var calling by rememberSaveable { mutableStateOf(false) }
    val listenRef = remember { arrayOfNulls<() -> Unit>(1) }
    fun send(text: String = input.trim()) {
        if (text.isEmpty() || busy) return
        val quote = replyTo
        val history = messages + msg("user", text, if (quote != null) mapOf("quote" to quote) else emptyMap())
        store(history); input = ""; replyTo = null; busy = true; error = null
        job = scope.launch {
            val body = JsonObject(mapOf(
                "messages" to JsonArray(history.map { JsonObject(mapOf("sender" to JsonPrimitive(it.str("sender")), "text" to JsonPrimitive(it.str("quote").let { q -> if (q.isNotEmpty()) "（「$q」への返信）${it.str("text")}" else it.str("text") }))) }),
                "persona" to JsonObject(mapOf("name" to JsonPrimitive(persona.str("japaneseName")), "role" to JsonPrimitive(persona.str("roleJapanese")),
                    "description" to JsonPrimitive(persona.str("description")), "speakingStyle" to JsonPrimitive(persona.str("speakingStyle")))),
                "level" to JsonPrimitive(level), "responseLength" to JsonPrimitive("natural")))
            runCatching { Json.parseToJsonElement(api.post("/api/japanese-chat", body.toString())).obj() }
                .onSuccess { d ->
                    val reply = d.str("japaneseResponse")
                    if (reply.isBlank()) { error = "AI chưa trả về câu trả lời hợp lệ. Bạn có thể gửi lại."; store(messages.dropLast(1)); input = text; replyTo = quote; return@onSuccess }
                    store(history + msg("ai", reply, mapOf("furigana" to d.str("furiganaText"), "vietnameseTranslation" to d.str("vietnameseTranslation"),
                        "correctionAdvice" to d.str("correctionAdvice"), "explanation" to d.str("japaneseExplanation"))))
                    d.strs("hints").takeIf { it.isNotEmpty() }?.let { hints = it }
                    speech.say(reply) { if (calling) listenRef[0]?.invoke() }
                }
                // Never keep a made-up answer: the unsent text goes back to the box.
                .onFailure { if (it is kotlinx.coroutines.CancellationException) throw it; calling = false; error = it.message?.takeIf { m -> !m.startsWith("HTTP") } ?: "Không thể kết nối với dịch vụ AI. Vui lòng thử gửi lại."; store(messages.dropLast(1)); input = text; replyTo = quote }
            busy = false
        }
    }

    if (showHistory) androidx.compose.material3.AlertDialog({ showHistory = false }, confirmButton = { TextButton({ showHistory = false }) { Text("Đóng") } },
        title = { Text("Lịch sử trò chuyện") }, text = {
            LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                item { Text("Lưu trên máy này, tối đa 20 cuộc. Mở lại một cuộc thì cuộc đang nói được cất vào đây.", color = Poko.muted, fontSize = 12.sp) }
                if (archive.isEmpty()) item { Text("Chưa có cuộc trò chuyện được lưu.", color = Poko.muted, fontSize = 13.sp) }
                items(archive, key = { it.str("id") }) { t ->
                    val ms = t["messages"].arr().mapNotNull { it.obj() }
                    val p = personas.firstOrNull { it.str("id") == t.str("persona") }
                    Row(Modifier.fillMaxWidth().background(Poko.cream, RoundedCornerShape(12.dp)), verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f).clickable {
                            stop()
                            val rest = archive.filter { it.str("id") != t.str("id") }
                            saveArchive(archiveThread(rest, persona.str("id"), level, messages))
                            val key = "thread_${t.str("persona")}_${t.str("level")}"
                            prefs(context).edit().putString(key, JsonArray(ms).toString()).putString("persona", t.str("persona")).putString("level", t.str("level")).apply()
                            if (key == threadKey) messages = ms
                            personaId = t.str("persona"); level = t.str("level"); showHistory = false
                        }.padding(10.dp)) {
                            Text("${p?.str("name") ?: "Đối tác AI"} · ${t.str("level")}", fontWeight = FontWeight.Bold, fontSize = 14.sp)
                            Text(ms.lastOrNull { it.str("sender") == "user" }?.str("text").orEmpty(), fontSize = 12.sp, maxLines = 1,
                                overflow = androidx.compose.ui.text.style.TextOverflow.Ellipsis, style = TextStyle(localeList = JaLocale))
                            Text(java.text.SimpleDateFormat("HH:mm dd/MM/yyyy", java.util.Locale.ROOT).format(t.str("at").toLongOrNull() ?: 0L), color = Poko.muted, fontSize = 11.sp)
                        }
                        TextButton({ saveArchive(archive.filter { it.str("id") != t.str("id") }) }) { Text("🗑", modifier = Modifier.a11y("Xóa cuộc trò chuyện")) }
                    }
                }
            }
        })
    Column(modifier.fillMaxSize()) {
        LazyRow(contentPadding = PaddingValues(16.dp, 4.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            items(personas) { p -> FilterChip(p.str("id") == persona.str("id"), { personaId = p.str("id"); prefs(context).edit().putString("persona", personaId).apply() },
                { Text(p.str("name")) }, colors = chip, leadingIcon = if (p.str("id") == "nihon-shiba") ({ PokoMascot(0, 24.dp) }) else null) }
        }
        LazyRow(contentPadding = PaddingValues(16.dp, 0.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            items(LEVELS) { l -> FilterChip(level == l, { level = l; prefs(context).edit().putString("level", l).apply() }, { Text(l) }, colors = chip) }
            item { TextButton({ stop(); saveArchive(archiveThread(archive, persona.str("id"), level, messages)); store(fresh()); hints = greeting.strs("hints"); replyTo = null }) { Text("Cuộc trò chuyện mới") } }
            item { TextButton({ showHistory = true }) { Text("🕘 Lịch sử (${archive.size})") } }
        }
        val listen = rememberVoiceInput(onCancel = { calling = false }) { send(it) }
        listenRef[0] = listen
        if (listen != null) {
            if (calling) Row(Modifier.fillMaxWidth().padding(16.dp, 4.dp).clip(RoundedCornerShape(14.dp)).background(Poko.successSoft).padding(12.dp, 8.dp),
                verticalAlignment = Alignment.CenterVertically) {
                PokoMascot(0, 28.dp)
                Text(if (busy) "Đang xử lý hội thoại..." else "Đang gọi thoại với ${persona.str("japaneseName")}", fontSize = 13.sp, fontWeight = FontWeight.Bold,
                    modifier = Modifier.weight(1f).padding(start = 8.dp))
                TextButton({ calling = false; speech.say("") }) { Text("Kết thúc", color = Poko.error, fontWeight = FontWeight.Bold) }
            } else TextButton({ calling = true; listen() }, Modifier.padding(horizontal = 8.dp)) { Text("📞 Gọi thoại Live với AI") }
        }
        LazyColumn(Modifier.weight(1f), state = list, contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            items(messages) { m -> Bubble(m) { replyTo = m.str("text") } }
            if (busy) item { Text("${persona.str("japaneseName")} đang trả lời…", color = Poko.muted, fontSize = 13.sp) }
        }
        error?.let { Text(it, color = Poko.brandDeep, fontSize = 13.sp, modifier = Modifier.padding(horizontal = 16.dp)) }
        LazyRow(contentPadding = PaddingValues(16.dp, 0.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            items(hints) { h -> AssistChip({ send(h) }, { Text(h, style = TextStyle(localeList = JaLocale)) }) }
        }
        replyTo?.let { q ->
            Row(Modifier.fillMaxWidth().padding(16.dp, 4.dp).background(Poko.cream, RoundedCornerShape(10.dp)).padding(start = 10.dp), verticalAlignment = Alignment.CenterVertically) {
                Text("↩ Trả lời ${persona.str("japaneseName")}: $q", fontSize = 12.sp, color = Poko.muted, maxLines = 1,
                    overflow = androidx.compose.ui.text.style.TextOverflow.Ellipsis, style = TextStyle(localeList = JaLocale), modifier = Modifier.weight(1f))
                TextButton({ replyTo = null }) { Text("✕", color = Poko.muted, modifier = Modifier.a11y("Bỏ trả lời")) }
            }
        }
        Row(Modifier.padding(16.dp, 8.dp), verticalAlignment = Alignment.CenterVertically) {
            MicButton { input = if (input.isBlank()) it else "$input $it" }
            OutlinedTextField(input, { input = it }, placeholder = { Text("Nhắn bằng tiếng Nhật…") }, maxLines = 4,
                shape = RoundedCornerShape(14.dp), modifier = Modifier.weight(1f))
            Button({ send() }, enabled = !busy && input.isNotBlank(), colors = ButtonDefaults.buttonColors(containerColor = Poko.brand),
                modifier = Modifier.padding(start = 8.dp)) { Text("Gửi") }
        }
    }
}

@Composable
private fun Bubble(m: JsonObject, onReply: () -> Unit) {
    val speech = LocalSpeech.current
    val mine = m.str("sender") == "user"
    var more by remember { mutableStateOf(false) }
    Box(Modifier.fillMaxWidth(), contentAlignment = if (mine) Alignment.CenterEnd else Alignment.CenterStart) {
        Column(Modifier.widthIn(max = 320.dp).background(if (mine) Poko.brand.copy(alpha = 0.15f) else Poko.card, RoundedCornerShape(16.dp))
            .clickable(enabled = !mine) { speech.say(m.str("text")) }.padding(12.dp)) {
            if (m.str("quote").isNotEmpty()) Text("↩ ${m.str("quote")}", fontSize = 12.sp, color = Poko.muted, maxLines = 2,
                overflow = androidx.compose.ui.text.style.TextOverflow.Ellipsis, style = TextStyle(localeList = JaLocale), modifier = Modifier.padding(bottom = 4.dp))
            Text(m.str("text"), fontSize = 16.sp, lineHeight = 24.sp, style = TextStyle(localeList = JaLocale))
            if (!mine && (m.str("vietnameseTranslation") + m.str("correctionAdvice") + m.str("explanation")).isNotEmpty()) {
                if (more) {
                    if (m.str("furigana").isNotEmpty()) Text(m.str("furigana"), color = Poko.muted, fontSize = 12.sp, style = TextStyle(localeList = JaLocale))
                    if (m.str("vietnameseTranslation").isNotEmpty()) Text(m.str("vietnameseTranslation"), color = Poko.muted, fontSize = 14.sp, modifier = Modifier.padding(top = 4.dp))
                    if (m.str("correctionAdvice").isNotEmpty()) Text("Sửa lỗi: " + m.str("correctionAdvice"), color = Poko.brandDeep, fontSize = 13.sp, modifier = Modifier.padding(top = 4.dp))
                    if (m.str("explanation").isNotEmpty()) Text(m.str("explanation"), color = Poko.muted, fontSize = 13.sp, modifier = Modifier.padding(top = 4.dp))
                }
            }
            if (!mine) Row(Modifier.padding(top = 6.dp), horizontalArrangement = Arrangement.spacedBy(16.dp)) {
                if ((m.str("vietnameseTranslation") + m.str("correctionAdvice") + m.str("explanation")).isNotEmpty())
                    Text(if (more) "Ẩn" else "Dịch · giải thích", color = Poko.brandDeep, fontSize = 12.sp, fontWeight = FontWeight.Bold, modifier = Modifier.clickable { more = !more })
                Text("↩ Trả lời", color = Poko.muted, fontSize = 12.sp, fontWeight = FontWeight.Bold, modifier = Modifier.clickable(onClick = onReply))
            }
        }
    }
}

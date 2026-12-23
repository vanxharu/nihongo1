package app.nihongo.study.nativeapp

import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.ui.res.imageResource
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.border
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow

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
import kotlinx.serialization.json.booleanOrNull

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

/** Web JapaneseAiChat as the site paints it (aiChat.css + the theme's repaint of its dark Tailwind classes):
 *  feed canvas, header / composer surface, AI bubble soft + ink, own bubble primary + on-primary, slate text → ink / muted, blue → primary. */
private val Feed get() = Poko.cream
private val Bar get() = Poko.card
private val AiBubble get() = Poko.soft
private val AiBorder get() = Poko.line
private val Slate300 get() = Poko.ink
private val Slate400 get() = Poko.muted
private val Slate800 get() = Poko.soft
private val Blue get() = Poko.brand

/** Web PersonaPortrait: Poko for the mascot, else one square of the three-portrait strip (Tanaka, Yuki, Sato). */
@Composable
private fun PersonaAvatar(id: String, size: androidx.compose.ui.unit.Dp) {
    if (id == "nihon-shiba") { PokoMascot(0, size); return }
    val strip = androidx.compose.ui.graphics.ImageBitmap.imageResource(R.drawable.persona_strip)
    val col = when (id) { "tanaka-sensei" -> 0; "yuki-chan" -> 1; else -> 2 }
    Canvas(Modifier.size(size).clip(CircleShape)) {
        val side = strip.height
        drawImage(strip, srcOffset = androidx.compose.ui.unit.IntOffset(col * side, 0), srcSize = androidx.compose.ui.unit.IntSize(side, side),
            dstSize = androidx.compose.ui.unit.IntSize(this.size.width.toInt(), this.size.height.toInt()))
    }
}

private fun now() = java.text.SimpleDateFormat("HH:mm", java.util.Locale.ROOT).format(java.util.Date())

@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun ChatRoom(personas: List<JsonObject>, modifier: Modifier) {
    val api = LocalApi.current
    val speech = LocalSpeech.current
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val pr = prefs(context)
    var personaId by rememberSaveable { mutableStateOf(pr.getString("persona", personas.first().str("id"))!!) }
    var level by rememberSaveable { mutableStateOf(pr.getString("level", "N4")!!) }
    // Web chat settings, kept with the session (showFurigana on, translation off, auto speech on, 1.0x, natural).
    var showFurigana by rememberSaveable { mutableStateOf(pr.getBoolean("showFurigana", true)) }
    var showVietnamese by rememberSaveable { mutableStateOf(pr.getBoolean("showVietnamese", false)) }
    var autoSpeech by rememberSaveable { mutableStateOf(pr.getBoolean("autoSpeech", true)) }
    var speechRate by rememberSaveable { mutableStateOf(pr.getFloat("speechRate", 1f)) }
    var responseLength by rememberSaveable { mutableStateOf(pr.getString("responseLength", "natural")!!) }
    fun setting(k: String, v: Any) { pr.edit().apply { when (v) { is Boolean -> putBoolean(k, v); is Float -> putFloat(k, v); else -> putString(k, v.toString()) } }.apply() }
    val persona = personas.firstOrNull { it.str("id") == personaId } ?: personas.first()
    val greeting = persona["greeting"].obj()?.get(level).obj()
    val threadKey = "thread_${persona.str("id")}_$level"
    fun fresh() = listOf(msg("ai", greeting.str("japanese"), mapOf("vietnameseTranslation" to greeting.str("vietnamese"), "provider" to "Lời chào mẫu", "time" to now())))
    var messages by remember(threadKey) {
        mutableStateOf(runCatching { Json.parseToJsonElement(pr.getString(threadKey, "")!!).arr().mapNotNull { it.obj() } }.getOrNull() ?: fresh())
    }
    var hints by remember(threadKey) { mutableStateOf(greeting.strs("hints")) }
    var input by rememberSaveable { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var job by remember { mutableStateOf<kotlinx.coroutines.Job?>(null) }
    // Web typewriter: a new reply appears one or two characters at a time (message index to characters shown); "Dừng" cuts it there.
    var streaming by remember(threadKey) { mutableStateOf<Pair<Int, Int>?>(null) }
    fun stop() { job?.cancel(); busy = false; streaming = null }
    var error by remember { mutableStateOf<String?>(null) }
    var replyTo by remember(threadKey) { mutableStateOf<String?>(null) }
    var archive by remember { mutableStateOf(runCatching { Json.parseToJsonElement(pr.getString("archive", "[]")!!).arr().mapNotNull { it.obj() } }.getOrDefault(emptyList())) }
    var showHistory by remember { mutableStateOf(false) }
    var showSettings by remember { mutableStateOf(false) }
    var showPersonas by remember { mutableStateOf(false) }
    var speaking by remember { mutableStateOf<Int?>(null) }
    // Per message (index): translation shown (null = follow showVietnamese), grammar shown, and assist loading / error.
    val transOpen = remember(threadKey, showVietnamese) { mutableStateMapOf<Int, Boolean>() }
    val grammarOpen = remember(threadKey) { mutableStateMapOf<Int, Boolean>() }
    val assist = remember(threadKey) { mutableStateMapOf<String, String>() }
    fun saveArchive(a: List<JsonObject>) { archive = a; pr.edit().putString("archive", JsonArray(a).toString()).apply() }
    val list = rememberLazyListState()
    LaunchedEffect(messages.size, busy) { if (messages.isNotEmpty()) list.animateScrollToItem(messages.size - (if (busy) 0 else 1)) }
    fun store(m: List<JsonObject>) { messages = m; pr.edit().putString(threadKey, JsonArray(m.takeLast(60)).toString()).apply() }
    LaunchedEffect(streaming) {
        val (i, n) = streaming ?: return@LaunchedEffect
        val total = messages.getOrNull(i)?.str("text")?.let { it.codePointCount(0, it.length) } ?: 0
        if (n >= total) { kotlinx.coroutines.delay(400); streaming = null; return@LaunchedEffect }
        kotlinx.coroutines.delay(45L + (0..60).random())
        streaming = i to n + 1 + (0..1).random()
    }
    /** Web stopStream: keep only the characters shown, drop the reply's extras, and mark it "— Đã dừng tại đây". */
    fun stopStream() {
        val (i, n) = streaming ?: return
        val m = messages.getOrNull(i) ?: return
        val t = m.str("text"); val cut = t.substring(0, t.offsetByCodePoints(0, minOf(n, t.codePointCount(0, t.length))))
        store(messages.toMutableList().also { it[i] = JsonObject(m - setOf("furigana", "furiganaHtml", "vietnameseTranslation", "explanation", "correctionAdvice", "grammarDetail") +
            mapOf("text" to JsonPrimitive(cut), "stopped" to JsonPrimitive(true))) })
        streaming = null
    }
    // Greeting readings: the web asks /api/furigana once for a greeting without them.
    LaunchedEffect(threadKey) {
        val first = messages.firstOrNull() ?: return@LaunchedEffect
        if (first.str("text") == greeting.str("japanese") && first.str("furiganaHtml").isEmpty() && first.str("text").isNotEmpty())
            runCatching { Json.parseToJsonElement(api.post("/api/furigana", JsonObject(mapOf("text" to JsonPrimitive(first.str("text")))).toString())).obj().str("furiganaHtml") }
                .getOrNull()?.takeIf { it.isNotEmpty() }?.let { html ->
                    if (messages.firstOrNull()?.str("text") == first.str("text")) store(listOf(JsonObject(first + ("furiganaHtml" to JsonPrimitive(html)))) + messages.drop(1))
                }
    }
    fun play(i: Int, text: String, then: (() -> Unit)? = null) {
        if (speaking == i) { speaking = null; speech.say(""); return }
        speaking = i
        speech.say(text, { if (speaking == i) speaking = null; then?.invoke() }, speechRate)
    }

    // Web "Gọi thoại Live": listen → AI answers aloud → listen again, until the learner closes the recognizer or ends the call.
    var calling by rememberSaveable { mutableStateOf(false) }
    val listenRef = remember { arrayOfNulls<() -> Unit>(1) }
    fun send(text: String = input.trim()) {
        if (text.isEmpty() || busy) return
        val quote = replyTo
        val history = messages + msg("user", text, mapOf("quote" to (quote ?: ""), "time" to now()))
        store(history); input = ""; replyTo = null; busy = true; error = null
        job = scope.launch {
            val body = JsonObject(mapOf(
                "messages" to JsonArray(history.map { JsonObject(mapOf("sender" to JsonPrimitive(it.str("sender")), "text" to JsonPrimitive(it.str("quote").let { q -> if (q.isNotEmpty()) "（「$q」への返信）${it.str("text")}" else it.str("text") }))) }),
                "persona" to JsonObject(mapOf("name" to JsonPrimitive(persona.str("japaneseName")), "role" to JsonPrimitive(persona.str("roleJapanese")),
                    "description" to JsonPrimitive(persona.str("description")), "speakingStyle" to JsonPrimitive(persona.str("speakingStyle")))),
                "level" to JsonPrimitive(level), "responseLength" to JsonPrimitive(responseLength)))
            runCatching { Json.parseToJsonElement(api.post("/api/japanese-chat", body.toString())).obj() }
                .onSuccess { d ->
                    val reply = d.str("japaneseResponse")
                    if (reply.isBlank()) { error = "AI chưa trả về câu trả lời hợp lệ. Bạn có thể gửi lại."; store(messages.dropLast(1)); input = text; replyTo = quote; return@onSuccess }
                    val next = history + msg("ai", reply, mapOf("furigana" to d.str("furiganaText"), "furiganaHtml" to d.str("furiganaHtml"),
                        "vietnameseTranslation" to d.str("vietnameseTranslation"), "correctionAdvice" to d.str("correctionAdvice"),
                        "explanation" to d.str("japaneseExplanation"), "provider" to d.str("provider").ifEmpty { "AI" }, "time" to now()))
                    store(next); streaming = next.lastIndex to 0
                    d.strs("hints").takeIf { it.isNotEmpty() }?.let { hints = it }
                    if (autoSpeech || calling) play(next.lastIndex, reply) { if (calling) listenRef[0]?.invoke() }
                }
                // Never keep a made-up answer: the unsent text goes back to the box.
                .onFailure { if (it is kotlinx.coroutines.CancellationException) throw it; calling = false; error = it.message?.takeIf { m -> !m.startsWith("HTTP") }
                    ?: if (it.message?.startsWith("HTTP 429") == true) "AI đang bị giới hạn lượt gọi. Bạn hãy gửi lại sau." else "Không thể kết nối với dịch vụ AI. Vui lòng thử gửi lại."; store(messages.dropLast(1)); input = text; replyTo = quote }
            busy = false
        }
    }
    /** Web handleMessageAssist: show / hide a translation or grammar note, asking /api/japanese-chat/assist only when the reply lacks it. */
    fun assistFor(i: Int, action: String) {
        val m = messages.getOrNull(i) ?: return
        val isT = action == "translation"
        val visible = if (isT) transOpen[i] ?: showVietnamese else grammarOpen[i] == true
        val existing = if (isT) m.str("vietnameseTranslation") else m.str("grammarDetail")
        val key = "$i:$action"
        if (visible && (existing.isNotBlank() || assist[key] == "…")) { if (isT) transOpen[i] = false else grammarOpen[i] = false; return }
        if (isT) transOpen[i] = true else grammarOpen[i] = true
        if (existing.isNotBlank() || assist[key] == "…") return
        assist[key] = "…"
        val thread = threadKey
        scope.launch {
            runCatching {
                val r = Json.parseToJsonElement(api.post("/api/japanese-chat/assist", JsonObject(mapOf("action" to JsonPrimitive(action), "text" to JsonPrimitive(m.str("text")))).toString())).obj()
                r.str("value").trim().ifEmpty { error("AI chưa trả về nội dung. Vui lòng thử lại.") }
            }.onSuccess { v ->
                assist.remove(key)
                if (thread == threadKey && messages.getOrNull(i)?.str("text") == m.str("text"))
                    store(messages.toMutableList().also { it[i] = JsonObject(it[i] + ((if (isT) "vietnameseTranslation" else "grammarDetail") to JsonPrimitive(v))) })
            }.onFailure { if (it is kotlinx.coroutines.CancellationException) throw it; assist[key] = it.message?.takeIf { m2 -> !m2.startsWith("HTTP") } ?: "Không thể tải nội dung, vui lòng thử lại." }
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
    if (showSettings) ChatDialog("⚙ Cài Đặt Trò Chuyện & Giọng Đọc", { showSettings = false }) {
        DialogLabel("Tốc độ giọng đọc Nhật:")
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            listOf(0.8f to "0.8x (Chậm)", 1f to "1.0x (Chuẩn)", 1.2f to "1.2x (Nhanh)").forEach { (v, l) -> Pill(l, speechRate == v, Modifier.weight(1f)) { speechRate = v; setting("speechRate", v) } }
        }
        DialogLabel("Độ dài câu trả lời của AI:")
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            listOf("concise" to "Ngắn gọn", "natural" to "Tự nhiên", "detailed" to "Chi tiết").forEach { (v, l) -> Pill(l, responseLength == v, Modifier.weight(1f)) { responseLength = v; setting("responseLength", v) } }
        }
        Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(Poko.soft).padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
            Text("🔊", modifier = Modifier.padding(end = 10.dp))
            Column(Modifier.weight(1f)) {
                Text("Tự động phát âm", color = Poko.ink, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                Text("Đọc to câu trả lời của AI khi nhận tin", color = Slate400, fontSize = 11.sp)
            }
            Switch(autoSpeech, { autoSpeech = it; setting("autoSpeech", it) }, Modifier.semantics { contentDescription = "Tự động phát âm" },
                colors = SwitchDefaults.colors(checkedTrackColor = Poko.success))
        }
        Text("↺ Cuộc trò chuyện mới (giữ lịch sử cũ)", color = Poko.error, fontWeight = FontWeight.Bold, fontSize = 13.sp, textAlign = TextAlign.Center,
            modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).border(1.dp, Color(0x66F43F5E), RoundedCornerShape(12.dp))
                .clickable(role = Role.Button) {
                    showSettings = false; stop(); saveArchive(archiveThread(archive, persona.str("id"), level, messages)); store(fresh()); hints = greeting.strs("hints"); replyTo = null
                }.padding(12.dp))
    }
    if (showPersonas) ChatDialog("👤 Đổi Đối Tác & Cấp Độ JLPT", { showPersonas = false }) {
        DialogLabel("Cấp độ hội thoại:")
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            LEVELS.forEach { l -> Pill(l, level == l, Modifier.weight(1f)) { stop(); level = l; setting("level", l) } }
        }
        DialogLabel("Chọn đối tác AI:")
        personas.forEach { p ->
            val on = p.str("id") == persona.str("id")
            Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(if (on) androidx.compose.ui.graphics.lerp(Poko.card, Poko.info, 0.12f) else Poko.soft)
                .border(1.dp, if (on) Blue else Slate800, RoundedCornerShape(12.dp))
                .clickable(role = Role.Button) { stop(); personaId = p.str("id"); setting("persona", personaId); showPersonas = false }.padding(12.dp),
                verticalAlignment = Alignment.CenterVertically) {
                PersonaAvatar(p.str("id"), 40.dp)
                Column(Modifier.weight(1f).padding(start = 12.dp)) {
                    Text("${p.str("japaneseName")} (${p.str("name")})", color = Poko.ink, fontWeight = FontWeight.Bold, fontSize = 14.sp, style = TextStyle(localeList = JaLocale))
                    Text(p.str("role"), color = Slate400, fontSize = 12.sp)
                }
                if (on) Text("✓", color = Poko.info, fontWeight = FontWeight.Black)
            }
        }
    }
    val listen = rememberVoiceInput(onCancel = { calling = false }) { send(it) }
    listenRef[0] = listen
    Column(modifier.fillMaxSize().background(Feed)) {
        // 1. Messenger header: partner (tap to change), Live Call, history, あ furigana, 🌐 translation, settings.
        Row(Modifier.fillMaxWidth().heightIn(min = 58.dp).background(Bar).padding(12.dp, 6.dp), verticalAlignment = Alignment.CenterVertically) {
            Row(Modifier.weight(1f).clip(RoundedCornerShape(12.dp)).clickable(role = Role.Button) { showPersonas = true }.semantics { contentDescription = "Chạm để đổi đối tác AI & Cấp độ" },
                verticalAlignment = Alignment.CenterVertically) {
                Box { PersonaAvatar(persona.str("id"), 36.dp)
                    Box(Modifier.align(Alignment.BottomEnd).size(10.dp).clip(CircleShape).background(Poko.success).border(2.dp, Bar, CircleShape)) }
                Column(Modifier.padding(start = 8.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(persona.str("japaneseName"), color = Poko.ink, fontWeight = FontWeight.Bold, fontSize = 14.sp, maxLines = 1, style = TextStyle(localeList = JaLocale))
                        Text(" (${persona.str("name")})", color = Slate400, fontSize = 11.sp, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f, fill = false))
                        Text(level, color = Poko.info, fontSize = 10.sp, fontWeight = FontWeight.Black,
                            modifier = Modifier.padding(start = 4.dp).clip(RoundedCornerShape(6.dp)).background(androidx.compose.ui.graphics.lerp(Poko.card, Poko.info, 0.12f)).padding(5.dp, 1.dp))
                    }
                    Text("● Đang hoạt động • Đổi ▾", color = Poko.success, fontSize = 11.sp)
                }
            }
            if (listen != null) Text("📞 Live Call", color = Poko.error, fontSize = 11.sp, fontWeight = FontWeight.Bold,
                modifier = Modifier.clip(RoundedCornerShape(50)).background(Color(0x33E11D48)).border(1.dp, Color(0x66F43F5E), RoundedCornerShape(50))
                    .clickable(role = Role.Button) { calling = true; listen() }.padding(8.dp, 5.dp).semantics { contentDescription = "Gọi thoại Live với AI" })
            HeadIcon("🕘", false, "Mở lịch sử trò chuyện") { showHistory = true }
            HeadIcon("あ", showFurigana, if (showFurigana) "Tắt Furigana" else "Bật Furigana", Poko.accent) { showFurigana = !showFurigana; setting("showFurigana", showFurigana) }
            HeadIcon("🌐", showVietnamese, if (showVietnamese) "Tắt dịch tiếng Việt" else "Bật dịch tiếng Việt", Poko.info) { showVietnamese = !showVietnamese; setting("showVietnamese", showVietnamese) }
            HeadIcon("⚙", false, "Cài đặt trò chuyện") { showSettings = true }
        }
        Box(Modifier.fillMaxWidth().height(1.dp).background(Poko.line))
        if (calling && listen != null) Row(Modifier.fillMaxWidth().padding(12.dp, 6.dp).clip(RoundedCornerShape(14.dp)).background(androidx.compose.ui.graphics.lerp(Poko.card, Poko.success, 0.12f)).padding(12.dp, 8.dp),
            verticalAlignment = Alignment.CenterVertically) {
            PersonaAvatar(persona.str("id"), 28.dp)
            Text(if (busy) "Đang xử lý hội thoại..." else "Đang gọi thoại với ${persona.str("japaneseName")}", color = Poko.ink, fontSize = 13.sp, fontWeight = FontWeight.Bold,
                modifier = Modifier.weight(1f).padding(start = 8.dp))
            TextButton({ calling = false; speech.say("") }) { Text("Kết thúc", color = Poko.error, fontWeight = FontWeight.Bold) }
        }
        // 2. Message feed.
        LazyColumn(Modifier.weight(1f), state = list, contentPadding = PaddingValues(10.dp, 12.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            itemsIndexed(messages) { i, m ->
                Bubble(m, streaming?.takeIf { it.first == i }?.second, persona.str("id"), showFurigana, transOpen[i] ?: showVietnamese, grammarOpen[i] == true, speaking == i,
                    assist["$i:translation"], assist["$i:grammar"], onPlay = { play(i, m.str("text")) },
                    onTranslate = { assistFor(i, "translation") }, onGrammar = { assistFor(i, "grammar") }) { replyTo = m.str("text") }
            }
            if (busy) item {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    PersonaAvatar(persona.str("id"), 26.dp)
                    Text("${persona.str("japaneseName")} đang soạn tin nhắn...", color = Slate400, fontSize = 12.sp,
                        modifier = Modifier.padding(start = 8.dp).clip(RoundedCornerShape(16.dp)).background(AiBubble).padding(12.dp, 8.dp))
                }
            }
        }
        // 3. Quick suggestions: aiChat.css hides them below 1024 px wide.
        if (androidx.compose.ui.platform.LocalConfiguration.current.screenWidthDp >= 1024) LazyRow(contentPadding = PaddingValues(12.dp, 4.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            items(hints) { h -> Text(h, color = Poko.info, fontSize = 12.sp, fontWeight = FontWeight.SemiBold, style = TextStyle(localeList = JaLocale),
                modifier = Modifier.clip(RoundedCornerShape(50)).background(Color(0x1A3B82F6)).border(1.dp, Color(0x4D3B82F6), RoundedCornerShape(50))
                    .clickable(role = Role.Button) { send(h) }.padding(12.dp, 6.dp)) }
        }
        replyTo?.let { q ->
            Row(Modifier.fillMaxWidth().padding(12.dp, 4.dp).clip(RoundedCornerShape(10.dp)).background(Slate800).padding(start = 10.dp), verticalAlignment = Alignment.CenterVertically) {
                Text("Trả lời ${persona.str("japaneseName")}: $q", fontSize = 12.sp, color = Slate300, maxLines = 1,
                    overflow = TextOverflow.Ellipsis, style = TextStyle(localeList = JaLocale), modifier = Modifier.weight(1f))
                TextButton({ replyTo = null }) { Text("✕", color = Slate400, modifier = Modifier.a11y("Hủy trả lời")) }
            }
        }
        error?.let { e ->
            Row(Modifier.fillMaxWidth().padding(12.dp, 4.dp).clip(RoundedCornerShape(12.dp)).background(androidx.compose.ui.graphics.lerp(Poko.card, Poko.error, 0.12f)).padding(10.dp), verticalAlignment = Alignment.CenterVertically) {
                Text("$e Tin nhắn đã được giữ lại.", color = Poko.error, fontSize = 12.sp, modifier = Modifier.weight(1f))
                TextButton({ send() }, enabled = !busy && input.isNotBlank()) { Text("Gửi lại", color = Poko.ink, fontWeight = FontWeight.Bold, fontSize = 12.sp) }
            }
        }
        // 5. Composer: mic, input (max 500), send or stop.
        Box(Modifier.fillMaxWidth().height(1.dp).background(Poko.line))
        Row(Modifier.fillMaxWidth().background(Bar).padding(7.dp, 8.dp), verticalAlignment = Alignment.CenterVertically) {
            MicButton { input = (if (input.isBlank()) it else "$input $it").take(500) }
            OutlinedTextField(input, { input = it.take(500) }, placeholder = { Text("Nhắn tin bằng tiếng Nhật (日本語)...", color = Slate400, fontSize = 14.sp) }, maxLines = 4,
                shape = RoundedCornerShape(24.dp), modifier = Modifier.weight(1f).semantics { contentDescription = "Tin nhắn tiếng Nhật" },
                textStyle = TextStyle(fontSize = 16.sp, localeList = JaLocale),
                colors = OutlinedTextFieldDefaults.colors(focusedContainerColor = Slate800, unfocusedContainerColor = Slate800, focusedTextColor = Poko.ink,
                    unfocusedTextColor = Poko.ink, unfocusedBorderColor = Color.Transparent, focusedBorderColor = Color.Transparent))
            if (streaming != null) Text("■ Dừng", color = Poko.onBrand, fontWeight = FontWeight.Bold, fontSize = 13.sp,
                modifier = Modifier.padding(start = 6.dp).clip(RoundedCornerShape(50)).background(Poko.error).clickable(role = Role.Button) { stopStream() }
                    .padding(12.dp, 10.dp).semantics { contentDescription = "Dừng câu trả lời" })
            else Box(Modifier.padding(start = 6.dp).size(40.dp).clip(CircleShape).background(if (input.isNotBlank() && !busy) Blue else Slate800)
                .clickable(enabled = input.isNotBlank() && !busy, role = Role.Button) { send() }.semantics { contentDescription = "Gửi" }, contentAlignment = Alignment.Center) {
                Text("➤", color = if (input.isNotBlank() && !busy) Poko.onBrand else Poko.muted, fontSize = 16.sp)
            }
        }
    }
}

@Composable
private fun HeadIcon(icon: String, on: Boolean, label: String, onColor: Color = Poko.ink, onClick: () -> Unit) {
    Box(Modifier.padding(start = 4.dp).size(32.dp).clip(CircleShape).background(if (on) onColor.copy(alpha = 0.2f) else Slate800)
        .border(1.dp, if (on) onColor.copy(alpha = 0.5f) else Poko.line, CircleShape)
        .clickable(role = Role.Button, onClick = onClick).semantics { contentDescription = label }, contentAlignment = Alignment.Center) {
        Text(icon, color = if (on) onColor else Slate400, fontSize = 13.sp, fontWeight = FontWeight.Bold)
    }
}

@Composable
private fun ChatDialog(title: String, onClose: () -> Unit, content: @Composable ColumnScope.() -> Unit) {
    androidx.compose.ui.window.Dialog(onClose) {
        Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(24.dp)).background(Poko.card).border(1.dp, Poko.line, RoundedCornerShape(24.dp))
            .verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(title, color = Poko.ink, fontWeight = FontWeight.Black, fontSize = 15.sp, modifier = Modifier.weight(1f))
                Text("✕", color = Slate400, fontSize = 18.sp, modifier = Modifier.clickable(role = Role.Button, onClick = onClose).padding(8.dp).a11y("Đóng"))
            }
            content()
        }
    }
}

@Composable
private fun DialogLabel(t: String) = Text(t, color = Slate300, fontWeight = FontWeight.Bold, fontSize = 12.sp, modifier = Modifier.padding(top = 4.dp))

@Composable
private fun Pill(label: String, on: Boolean, modifier: Modifier, onClick: () -> Unit) {
    Text(label, color = if (on) Poko.onBrand else Slate400, fontSize = 12.sp, fontWeight = FontWeight.Bold, textAlign = TextAlign.Center,
        modifier = modifier.clip(RoundedCornerShape(12.dp)).background(if (on) Blue else Poko.soft).border(1.dp, if (on) Blue else Poko.line, RoundedCornerShape(12.dp))
            .clickable(role = Role.Button, onClick = onClick).padding(vertical = 8.dp))
}

/** Web GrammarDetail: 「…」 lines bold amber, ■ headings indigo, the rest indented; rule lines dropped. */
@Composable
private fun GrammarDetail(text: String) {
    text.split('\n').map { it.trim() }.filter { it.isNotEmpty() && !Regex("^[-─—*=]{3,}$").matches(it) }.forEachIndexed { i, l ->
        when {
            l.startsWith("「") -> Text(l, color = Poko.accent, fontWeight = FontWeight.Bold, fontSize = 12.sp, style = TextStyle(localeList = JaLocale), modifier = Modifier.padding(top = if (i > 0) 6.dp else 0.dp))
            l.startsWith("■") -> Text(l.drop(1).trim(), color = Poko.brand, fontWeight = FontWeight.Bold, fontSize = 12.sp, modifier = Modifier.padding(top = 8.dp))
            else -> Text(l, color = Poko.ink, fontSize = 12.sp, lineHeight = 18.sp, style = TextStyle(localeList = JaLocale), modifier = Modifier.padding(start = 12.dp))
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun Bubble(m: JsonObject, shown: Int?, personaId: String, furigana: Boolean, transOpen: Boolean, grammarOpen: Boolean, speaking: Boolean,
                   transStatus: String?, grammarStatus: String?, onPlay: () -> Unit, onTranslate: () -> Unit, onGrammar: () -> Unit, onReply: () -> Unit) {
    val clipboard = androidx.compose.ui.platform.LocalClipboardManager.current
    val mine = m.str("sender") == "user"
    var copied by remember { mutableStateOf(false) }
    LaunchedEffect(copied) { if (copied) { kotlinx.coroutines.delay(1500); copied = false } }
    Row(Modifier.fillMaxWidth(), horizontalArrangement = if (mine) Arrangement.End else Arrangement.Start) {
        if (!mine) Box(Modifier.padding(end = 8.dp, top = 2.dp)) { PersonaAvatar(personaId, 26.dp) }
        Column(Modifier.widthIn(max = 300.dp)) {
            // aiChat.css .ai-bubble: 20 px corners with the speaker's bottom corner at 5 px, no border, 12 / 16 px padding.
            Column(Modifier.clip(RoundedCornerShape(topStart = 20.dp, topEnd = 20.dp, bottomStart = if (mine) 20.dp else 5.dp, bottomEnd = if (mine) 5.dp else 20.dp))
                .background(if (mine) Blue else AiBubble).padding(horizontal = 16.dp, vertical = 12.dp)) {
                if (m.str("quote").isNotEmpty()) Text(m.str("quote"), fontSize = 11.sp, color = if (mine) Poko.onBrand else Slate400, maxLines = 2,
                    overflow = TextOverflow.Ellipsis, style = TextStyle(localeList = JaLocale),
                    modifier = Modifier.padding(bottom = 6.dp).border(width = 0.dp, color = Color.Transparent).background(Poko.ink.copy(alpha = 0.1f), RoundedCornerShape(6.dp)).padding(6.dp, 3.dp))
                if (!mine && m.str("provider").isNotEmpty()) Text(when (m.str("provider")) { "Lời chào mẫu" -> "Lời chào có sẵn"; "AI" -> "AI"; else -> "AI trực tuyến · ${m.str("provider")}" },
                    color = Slate400, fontSize = 9.sp, fontWeight = FontWeight.Bold, letterSpacing = 0.5.sp, modifier = Modifier.padding(bottom = 4.dp))
                val html = m.str("furiganaHtml")
                val stopped = (m["stopped"] as? JsonPrimitive)?.booleanOrNull == true
                if (shown != null) { val t = m.str("text"); Text(androidx.compose.ui.text.buildAnnotatedString { append(t.substring(0, t.offsetByCodePoints(0, minOf(shown, t.codePointCount(0, t.length)))))
                    pushStyle(androidx.compose.ui.text.SpanStyle(color = Poko.info)); append("▍"); pop() },
                    color = if (mine) Poko.onBrand else Poko.ink, fontSize = 15.sp, lineHeight = 24.sp, style = TextStyle(localeList = JaLocale)) }
                else if (!mine && furigana && html.isNotEmpty()) RubyText(parseFuriganaHtml(html), size = 15.sp, color = Poko.ink, rubyColor = Slate400)
                else Text(m.str("text"), color = if (mine) Poko.onBrand else Poko.ink, fontSize = 15.sp, lineHeight = 24.sp, style = TextStyle(localeList = JaLocale))
                if (stopped) Text("— Đã dừng tại đây", color = Slate400, fontSize = 12.sp, fontWeight = FontWeight.Bold, modifier = Modifier.padding(top = 4.dp))
                if (shown == null && !mine && transOpen && (m.str("vietnameseTranslation").isNotEmpty() || transStatus != null)) {
                    val t = m.str("vietnameseTranslation").ifEmpty { if (transStatus == "…") "Đang dịch bằng AI..." else "$transStatus Nhấn Dịch để thử lại." }
                    Text("🌐 $t", color = Poko.info, fontSize = 12.sp, lineHeight = 18.sp,
                        modifier = Modifier.padding(top = 8.dp).fillMaxWidth().clip(RoundedCornerShape(10.dp)).background(Poko.info.copy(alpha = 0.1f)).padding(8.dp))
                }
                if (!mine && shown == null) FlowRow(Modifier.padding(top = 8.dp), horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Chip(if (speaking) "🔊 Đang đọc..." else "🔊 Nghe", speaking, Poko.success, if (speaking) "Dừng đọc" else "Nghe phát âm", onPlay)
                    Chip("🌐 " + when { transStatus == "…" -> "Đang dịch..."; transOpen && m.str("vietnameseTranslation").isNotEmpty() -> "Ẩn dịch"; else -> "Dịch" }, transOpen, Poko.info, null, onTranslate)
                    Chip("💡 " + if (grammarStatus == "…") "Đang phân tích..." else "Ngữ pháp", grammarOpen, Poko.brand, null, onGrammar)
                    Chip(if (copied) "✓" else "⧉", false, Slate300, "Sao chép") { clipboard.setText(androidx.compose.ui.text.AnnotatedString(m.str("text"))); copied = true }
                    Chip("↩", false, Slate300, "Trả lời", onReply)
                }
                Text(m.str("time"), color = if (mine) Poko.onBrand.copy(alpha = 0.7f) else Color(0xFF64748B), fontSize = 9.sp, modifier = Modifier.align(Alignment.End).padding(top = 4.dp))
            }
            if (!mine && m.str("correctionAdvice").isNotEmpty()) Column(Modifier.padding(top = 6.dp).fillMaxWidth().clip(RoundedCornerShape(12.dp))
                .background(Poko.success.copy(alpha = 0.1f)).border(1.dp, Poko.success.copy(alpha = 0.3f), RoundedCornerShape(12.dp)).padding(10.dp)) {
                Text("✓ Gợi ý cách diễn đạt tự nhiên hơn:", color = Poko.success, fontWeight = FontWeight.Bold, fontSize = 11.sp)
                Text(m.str("correctionAdvice"), color = Poko.success, fontSize = 12.sp, lineHeight = 18.sp, style = TextStyle(localeList = JaLocale))
            }
            if (!mine && grammarOpen && (m.str("grammarDetail") + m.str("explanation")).isNotEmpty() || (!mine && grammarOpen && grammarStatus != null))
                Column(Modifier.padding(top = 6.dp).fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(Color(0x1A6366F1))
                    .border(1.dp, Color(0x4D6366F1), RoundedCornerShape(12.dp)).padding(10.dp)) {
                    Text("💡 Phân tích ngữ pháp:", color = Poko.brand, fontWeight = FontWeight.Bold, fontSize = 11.sp)
                    if (m.str("grammarDetail").isNotEmpty()) GrammarDetail(m.str("grammarDetail"))
                    else Text(when { grammarStatus == "…" -> "Đang phân tích chi tiết từng cụm…"; grammarStatus != null -> "$grammarStatus Nhấn Ngữ pháp để thử lại."; else -> m.str("explanation") },
                        color = Poko.ink, fontSize = 12.sp, lineHeight = 18.sp, style = TextStyle(localeList = JaLocale))
                }
        }
    }
}

@Composable
private fun Chip(label: String, on: Boolean, onColor: Color, description: String?, onClick: () -> Unit) {
    Text(label, color = if (on) onColor else Slate300, fontSize = 11.sp, fontWeight = FontWeight.Bold,
        modifier = Modifier.clip(RoundedCornerShape(50)).background(if (on) onColor.copy(alpha = 0.18f) else Poko.soft)
            .border(1.dp, if (on) onColor.copy(alpha = 0.45f) else Poko.line, RoundedCornerShape(50))
            .clickable(role = Role.Button, onClick = onClick).padding(9.dp, 4.dp).then(if (description != null) Modifier.semantics { contentDescription = description } else Modifier))
}

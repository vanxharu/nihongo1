package app.nihongo.study.nativeapp

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.style.TextAlign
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
import androidx.compose.ui.Modifier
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

private fun kmsg(sender: String, text: String, romaji: String = "", vi: String = "", correction: String = "") =
    JsonObject(mapOf("sender" to JsonPrimitive(sender), "text" to JsonPrimitive(text), "romaji" to JsonPrimitive(romaji), "vi" to JsonPrimitive(vi), "correction" to JsonPrimitive(correction)))

/** Cộng đồng (Kaiwa, VIP as on the web): role-play a situation with a character via /api/kaiwa/chat. */
@Composable
fun KaiwaScreen(modifier: Modifier) {
    val profile = LocalProfile.current
    if (!profile.vip) { VipOnly("Kaiwa AI dành cho VIP", "Nâng cấp VIP để luyện hội thoại theo tình huống với AI.", modifier); return }
    val topics = rememberData(null, "data/kaiwa.json") { e: JsonElement -> e.arr().mapNotNull { it.obj() } } ?: return
    KaiwaRoom(topics, modifier)
}

@Composable
internal fun KaiwaRoom(topics: List<JsonObject>, modifier: Modifier) {
    val api = LocalApi.current
    val speech = LocalSpeech.current
    val scope = rememberCoroutineScope()
    val chip = FilterChipDefaults.filterChipColors(selectedContainerColor = Poko.brand.copy(alpha = 0.2f))
    var topicId by rememberSaveable { mutableStateOf(topics.first().str("id")) }
    var level by rememberSaveable { mutableStateOf("N5") }
    val topic = topics.firstOrNull { it.str("id") == topicId } ?: topics.first()
    val characters = topic["characters"].arr().mapNotNull { it.obj() }
    var charId by remember(topicId) { mutableStateOf(characters.first().str("id")) }
    val character = characters.firstOrNull { it.str("id") == charId } ?: characters.first()
    val opening = topic["initialMessages"].obj()?.get(level).obj()
    var messages by remember(topicId, level, charId) { mutableStateOf(listOf(kmsg("bot", opening.str("text"), opening.str("romaji"), opening.str("vi")))) }
    var hints by remember(topicId, level, charId) { mutableStateOf(opening.strs("hints")) }
    var input by rememberSaveable { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    // Web toggles: translation hidden by default ("Chế độ Thử thách"), furigana, hints and corrections on.
    var showVi by rememberSaveable { mutableStateOf(false) }
    var furigana by rememberSaveable { mutableStateOf(true) }
    var showHints by rememberSaveable { mutableStateOf(true) }
    var showCorrection by rememberSaveable { mutableStateOf(true) }
    var drawer by remember { mutableStateOf(false) }
    // Web: each bubble has its own "Xem bản dịch Việt" besides the global switch.
    val shown = remember(topicId, level, charId) { androidx.compose.runtime.mutableStateListOf<Int>() }
    val rubies = remember { androidx.compose.runtime.mutableStateMapOf<String, List<Ruby>>() }
    val list = rememberLazyListState()
    LaunchedEffect(messages.size) { list.animateScrollToItem(messages.size) }

    fun send(text: String = input.trim()) {
        if (text.isEmpty() || busy) return
        val history = messages + kmsg("user", text)
        messages = history; input = ""; busy = true; error = null
        scope.launch {
            val body = JsonObject(mapOf(
                "messages" to JsonArray(history.map { JsonObject(mapOf("sender" to JsonPrimitive(it.str("sender")), "text" to JsonPrimitive(it.str("text")))) }),
                "situation" to JsonPrimitive(topic.str("title")), "context" to JsonPrimitive(topic.str("context")),
                "difficulty" to JsonPrimitive(level), "character" to character))
            runCatching { Json.parseToJsonElement(api.post("/api/kaiwa/chat", body.toString())).obj() }
                .onSuccess { d ->
                    if (messages !== history) return@onSuccess // "Trò chuyện lại" was tapped meanwhile
                    if (d.str("japanese").isBlank()) { error = "AI chưa trả lời được, bạn gửi lại nhé."; messages = messages.dropLast(1); input = text; return@onSuccess }
                    messages = history + kmsg("bot", d.str("japanese"), d.str("romaji"), d.str("vietnamese"), d.str("correction"))
                    hints = d.strs("hints")
                    speech.say(d.str("japanese"))
                }
                .onFailure { if (messages !== history) return@onFailure; error = it.message?.takeIf { m -> !m.startsWith("HTTP") } ?: "Không kết nối được AI, bạn gửi lại nhé."; messages = messages.dropLast(1); input = text }
            busy = false
        }
    }

    fun restart() { messages = listOf(kmsg("bot", opening.str("text"), opening.str("romaji"), opening.str("vi"))); hints = opening.strs("hints"); error = null; shown.clear() }
    val penguin = character.str("avatar") == "🐧"
    @Composable fun Avatar(size: androidx.compose.ui.unit.Dp) = Box(Modifier.size(size).clip(CircleShape).background(if (penguin) Color(0xFFFEF3C7) else Poko.soft).border(1.dp, Poko.line, CircleShape),
        contentAlignment = Alignment.Center) { if (penguin) PokoMascot(0, size - 6.dp) else Text(character.str("avatar"), fontSize = (size.value * 0.5f).sp) }

    Column(modifier.fillMaxSize()) {
        Row(Modifier.fillMaxWidth().background(Poko.card).padding(12.dp, 10.dp), verticalAlignment = Alignment.CenterVertically) {
            Avatar(40.dp)
            Column(Modifier.weight(1f).padding(horizontal = 10.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(character.str("name"), color = Poko.ink, fontWeight = FontWeight.ExtraBold, fontSize = 15.sp, maxLines = 1, overflow = androidx.compose.ui.text.style.TextOverflow.Ellipsis, modifier = Modifier.weight(1f, fill = false))
                    Text(level, color = Poko.brand, fontWeight = FontWeight.Black, fontSize = 10.sp, modifier = Modifier.padding(start = 6.dp).background(Poko.tint, RoundedCornerShape(6.dp)).padding(6.dp, 1.dp))
                }
                Text("${character.str("role")} · ${topic.str("title")}", color = Poko.muted, fontSize = 11.sp, maxLines = 1)
            }
            Text("☰", fontSize = 18.sp, color = Poko.ink, modifier = Modifier.clip(RoundedCornerShape(12.dp)).border(1.dp, Poko.line, RoundedCornerShape(12.dp))
                .clickable(role = Role.Button) { drawer = true }.padding(10.dp, 6.dp).a11y("Thiết lập nhanh"))
            // Web hides the "Trò chuyện lại" word below sm; the icon keeps it as its label.
            Text("↻", fontSize = 18.sp, fontWeight = FontWeight.Bold, color = Poko.ink, modifier = Modifier.padding(start = 6.dp).clip(RoundedCornerShape(12.dp))
                .border(1.dp, Poko.line, RoundedCornerShape(12.dp)).clickable(role = Role.Button) { restart() }.padding(12.dp, 5.dp).a11y("Trò chuyện lại"))
        }
        if (!showVi) Row(Modifier.fillMaxWidth().background(Poko.tint).padding(12.dp, 8.dp), verticalAlignment = Alignment.CenterVertically) {
            Text("🙈 Chế độ Thử thách đang bật. Bản dịch đã ẩn để bạn tự dịch! Bấm \"Xem bản dịch Việt\" dưới câu để xem nghĩa.", color = Poko.ink, fontSize = 11.sp, modifier = Modifier.weight(1f))
            Text("Hiện dịch", color = Poko.onBrand, fontSize = 11.sp, fontWeight = FontWeight.Bold, modifier = Modifier.padding(start = 8.dp).clip(RoundedCornerShape(8.dp))
                .background(Poko.brand).clickable(role = Role.Button) { showVi = true }.padding(10.dp, 5.dp))
        }
        LazyColumn(Modifier.weight(1f), state = list, contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            items(messages.size) { i -> val m = messages[i]
                val mine = m.str("sender") == "user"
                val reveal = showVi || i in shown
                Row(Modifier.fillMaxWidth(), horizontalArrangement = if (mine) Arrangement.End else Arrangement.Start) {
                    if (!mine) Avatar(32.dp)
                    Column(Modifier.widthIn(max = 300.dp).padding(horizontal = 8.dp), horizontalAlignment = if (mine) Alignment.End else Alignment.Start) {
                        val shape = RoundedCornerShape(16.dp, 16.dp, 16.dp, 16.dp).let { if (mine) it.copy(topEnd = androidx.compose.foundation.shape.CornerSize(4.dp)) else it.copy(topStart = androidx.compose.foundation.shape.CornerSize(4.dp)) }
                        Column((if (mine) Modifier.background(Poko.ink, shape) else Modifier.background(Poko.card, shape).border(1.dp, Poko.line, shape)).padding(14.dp)) {
                            Row(verticalAlignment = Alignment.Top) {
                                val t = m.str("text")
                                if (furigana && t.any { it in '\u4e00'..'\u9fff' }) LaunchedEffect(t) {
                                    if (t !in rubies) runCatching { Json.parseToJsonElement(api.post("/api/furigana", JsonObject(mapOf("text" to JsonPrimitive(t))).toString())).obj().str("furiganaHtml") }
                                        .getOrNull()?.takeIf { it.isNotEmpty() }?.let { rubies[t] = parseFuriganaHtml(it) }
                                }
                                val r = rubies[t]
                                val fg = if (mine) Poko.cream else Poko.ink
                                Box(Modifier.weight(1f, fill = false)) {
                                    if (furigana && r != null) RubyText(r, size = 16.sp, color = fg, rubyColor = if (mine) Poko.cream.copy(alpha = 0.8f) else Poko.furigana)
                                    else Text(t, color = fg, fontSize = 16.sp, lineHeight = 24.sp, style = TextStyle(localeList = JaLocale))
                                }
                                Text("🔊", fontSize = 14.sp, modifier = Modifier.padding(start = 6.dp).clip(CircleShape).clickable(role = Role.Button) { speech.say(t) }.padding(4.dp)
                                    .a11y("Phát giọng đọc Nhật chuẩn Azure Neural"))
                            }
                            if (!mine && !showVi && m.str("vi").isNotEmpty()) Text(if (reveal) "🙈 Ẩn dịch câu này" else "👁 Xem bản dịch Việt", color = Poko.info, fontSize = 11.sp,
                                fontWeight = FontWeight.Bold, modifier = Modifier.padding(top = 8.dp).clickable(role = Role.Button) { if (i in shown) shown.remove(i) else shown.add(i) }.padding(vertical = 2.dp))
                        }
                        if (reveal && m.str("vi").isNotEmpty()) Text("💡 ${m.str("vi")}", color = Poko.muted, fontSize = 12.sp, modifier = Modifier.padding(top = 4.dp, start = 4.dp))
                        if (showCorrection && m.str("correction").let { it.isNotEmpty() && it != "null" }) Row(Modifier.padding(top = 4.dp).background(Poko.errorSoft, RoundedCornerShape(10.dp)).padding(8.dp, 5.dp),
                            verticalAlignment = Alignment.CenterVertically) {
                            Text("Sửa lỗi", color = Poko.onBrand, fontSize = 10.sp, fontWeight = FontWeight.Black, modifier = Modifier.background(Poko.error, RoundedCornerShape(5.dp)).padding(5.dp, 1.dp))
                            Text(m.str("correction"), color = Poko.error, fontSize = 12.sp, modifier = Modifier.padding(start = 6.dp))
                        }
                    }
                    if (mine) Box(Modifier.size(32.dp).clip(CircleShape).background(Color(0xFF059669)), contentAlignment = Alignment.Center) { Text("👤", fontSize = 15.sp) }
                }
            }
            if (busy) item { Row(verticalAlignment = Alignment.CenterVertically) { Avatar(32.dp)
                Text("⏳ Đối tác đang gõ câu trả lời...", color = Poko.muted, fontSize = 12.sp, modifier = Modifier.padding(start = 8.dp).background(Poko.card, RoundedCornerShape(14.dp)).padding(12.dp, 8.dp)) } }
        }
        Column(Modifier.fillMaxWidth().background(Poko.card).padding(top = 8.dp)) {
            if (showHints && hints.isNotEmpty()) {
                Text("💡 Gợi ý phản xạ nhanh:", color = Poko.muted, fontSize = 11.sp, fontWeight = FontWeight.Bold, modifier = Modifier.padding(horizontal = 16.dp))
                LazyRow(contentPadding = PaddingValues(16.dp, 4.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    items(hints) { h -> Text(h, fontSize = 12.sp, color = Poko.ink, style = TextStyle(localeList = JaLocale), modifier = Modifier.clip(RoundedCornerShape(10.dp))
                        .background(Poko.soft).border(1.dp, Poko.line, RoundedCornerShape(10.dp)).clickable(role = Role.Button) { send(h.substringBefore(" (").trim()) }.padding(10.dp, 6.dp)) }
                }
            }
            error?.let { Row(Modifier.padding(16.dp, 4.dp).fillMaxWidth().background(Poko.errorSoft, RoundedCornerShape(10.dp)).padding(10.dp, 6.dp), verticalAlignment = Alignment.CenterVertically) {
                Text("⚠️ $it", color = Poko.error, fontSize = 12.sp, modifier = Modifier.weight(1f))
                Text("Đóng", color = Poko.error, fontSize = 12.sp, fontWeight = FontWeight.Bold, modifier = Modifier.clickable { error = null }.padding(4.dp)) } }
            Row(Modifier.padding(12.dp, 8.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                WebField(input, { input = it }, "Nhập hoặc nói câu trả lời tiếng Nhật...", Modifier.weight(1f), fontSize = 14, ja = true, maxLines = 4)
                Text("➤", fontSize = 18.sp, color = if (!busy && input.isNotBlank()) Poko.brand else Poko.muted, modifier = Modifier.clickable(enabled = !busy && input.isNotBlank(), role = Role.Button) { send() }.padding(8.dp).a11y("Gửi"))
                MicButton { input = if (input.isBlank()) it else "$input $it" }
            }
        }
    }

    if (drawer) androidx.compose.ui.window.Dialog({ drawer = false }) {
        Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(24.dp)).background(Poko.card).verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("☰ Thiết lập hội thoại", color = Poko.ink, fontWeight = FontWeight.Black, fontSize = 15.sp, modifier = Modifier.weight(1f))
                Text("Đóng", color = Poko.muted, fontSize = 13.sp, fontWeight = FontWeight.Bold, modifier = Modifier.clip(RoundedCornerShape(8.dp)).clickable(role = Role.Button) { drawer = false }.padding(8.dp))
            }
            @Composable fun Label(t: String) = Text(t, color = Poko.muted, fontSize = 11.sp, fontWeight = FontWeight.Black, modifier = Modifier.padding(top = 6.dp))
            @Composable fun Pick(on: Boolean, onClick: () -> Unit, content: @Composable () -> Unit) = Box(Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp))
                .background(if (on) Poko.soft else Poko.cream).border(1.dp, if (on) Poko.muted.copy(alpha = 0.5f) else Poko.line, RoundedCornerShape(12.dp)).clickable(role = Role.Button, onClick = onClick).padding(10.dp)) { content() }
            Label("Trình độ / Độ khó")
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf("N5" to "N5 (Dễ)", "N4" to "N4 (Vừa)", "N3" to "N3 (Khó)").forEach { (l, t) ->
                    Text(t, Modifier.weight(1f).clip(RoundedCornerShape(12.dp)).background(if (level == l) Poko.ink else Poko.cream).border(1.dp, if (level == l) Poko.ink else Poko.line, RoundedCornerShape(12.dp))
                        .clickable(role = Role.Button) { level = l }.padding(vertical = 8.dp), color = if (level == l) Poko.cream else Poko.ink, fontSize = 12.sp, fontWeight = FontWeight.Bold, textAlign = TextAlign.Center)
                }
            }
            Label("Chủ đề giao tiếp")
            topics.forEach { t -> Pick(t.str("id") == topic.str("id"), { topicId = t.str("id"); drawer = false }) {
                Row(verticalAlignment = Alignment.CenterVertically) { Text(t.str("emoji"), fontSize = 20.sp)
                    Column(Modifier.padding(start = 10.dp)) { Text(t.str("title"), color = Poko.ink, fontSize = 13.sp, fontWeight = FontWeight.Bold); Text(t.str("category"), color = Poko.muted, fontSize = 11.sp) } } } }
            Label("Bạn hội thoại (Nhân vật)")
            characters.forEach { c -> Pick(c.str("id") == character.str("id"), { charId = c.str("id") }) {
                Row(verticalAlignment = Alignment.CenterVertically) { if (c.str("avatar") == "🐧") PokoMascot(0, 26.dp) else Text(c.str("avatar"), fontSize = 20.sp)
                    Column(Modifier.padding(start = 10.dp)) { Text(c.str("name"), color = Poko.ink, fontSize = 13.sp, fontWeight = FontWeight.Bold); Text(c.str("role"), color = Poko.muted, fontSize = 11.sp) } } } }
            Label("Tùy chọn hiển thị")
            @Composable fun Toggle(t: String, on: Boolean, set: () -> Unit) = Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(Poko.cream).border(1.dp, Poko.line, RoundedCornerShape(12.dp))
                .clickable(role = Role.Switch, onClick = set).padding(12.dp, 8.dp), verticalAlignment = Alignment.CenterVertically) {
                Text(t, color = if (on) Poko.ink else Poko.muted, fontSize = 12.sp, fontWeight = FontWeight.Medium, modifier = Modifier.weight(1f)); Switch(on, null, colors = SwitchDefaults.colors(checkedTrackColor = Poko.brand)) }
            Toggle("Hiện tất cả dịch", showVi) { showVi = !showVi; shown.clear() }
            Toggle("Furigana", furigana) { furigana = !furigana }
            // Android: the web's tablet sidebar ("Hỗ trợ học tập", "Từ vựng trọng tâm bài này") has no room on a phone, so it lives in this drawer.
            Label("Hỗ trợ học tập")
            Toggle("Hiện gợi ý trả lời nhanh", showHints) { showHints = !showHints }
            Toggle("Sửa lỗi ngữ pháp/trợ từ", showCorrection) { showCorrection = !showCorrection }
            Label("📖 Từ vựng trọng tâm bài này")
            topic["vocabList"].arr().mapNotNull { it.obj() }.forEach { v ->
                Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(10.dp)).background(Poko.cream).clickable { speech.say(v.str("kanji")) }.padding(10.dp, 6.dp), verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) { Text(v.str("kanji"), color = Poko.ink, fontSize = 14.sp, fontWeight = FontWeight.Bold, style = TextStyle(localeList = JaLocale)); Text(v.str("romaji"), color = Poko.muted, fontSize = 10.sp) }
                    Text(v.str("meaning"), color = Poko.ink, fontSize = 12.sp)
                }
            }
        }
    }
}

/** Kuroshiro "furigana" HTML from /api/furigana (<ruby>今日<rp>(</rp><rt>きょう</rt><rp>)</rp></ruby>は…) as ruby parts. */
internal fun parseFuriganaHtml(html: String): List<Ruby> {
    val out = ArrayList<Ruby>()
    var at = 0
    for (m in Regex("<ruby>(.*?)(?:<rp>.*?</rp>)?<rt>(.*?)</rt>(?:<rp>.*?</rp>)?</ruby>").findAll(html)) {
        if (m.range.first > at) out += Ruby(html.substring(at, m.range.first).replace(Regex("<[^>]+>"), ""), null)
        out += Ruby(m.groupValues[1], m.groupValues[2])
        at = m.range.last + 1
    }
    if (at < html.length) out += Ruby(html.substring(at).replace(Regex("<[^>]+>"), ""), null)
    return out.filter { it.base.isNotEmpty() }
}

package app.nihongo.study.nativeapp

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
    var showVi by rememberSaveable { mutableStateOf(false) }
    var showVocab by remember { mutableStateOf(false) }
    // Web: each bubble has its own "Xem bản dịch Việt" besides the global switch.
    val shown = remember(topicId, level, charId) { androidx.compose.runtime.mutableStateListOf<Int>() }
    // Web toggles.furigana (on by default): readings over kanji, from /api/furigana, fetched once per sentence.
    var furigana by rememberSaveable { mutableStateOf(true) }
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
                    if (d.str("japanese").isBlank()) { error = "AI chưa trả lời được, bạn gửi lại nhé."; messages = messages.dropLast(1); input = text; return@onSuccess }
                    messages = history + kmsg("bot", d.str("japanese"), d.str("romaji"), d.str("vietnamese"), d.str("correction"))
                    hints = d.strs("hints")
                    speech.say(d.str("japanese"))
                }
                .onFailure { error = it.message?.takeIf { m -> !m.startsWith("HTTP") } ?: "Không kết nối được AI, bạn gửi lại nhé."; messages = messages.dropLast(1); input = text }
            busy = false
        }
    }

    Column(modifier.fillMaxSize()) {
        LazyRow(contentPadding = PaddingValues(16.dp, 4.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            items(topics) { t -> FilterChip(t.str("id") == topic.str("id"), { topicId = t.str("id") }, { Text("${t.str("emoji")} ${t.str("title")}") }, colors = chip) }
        }
        LazyRow(contentPadding = PaddingValues(16.dp, 0.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            items(listOf("N5", "N4", "N3")) { l -> FilterChip(level == l, { level = l }, { Text(l) }, colors = chip) }
            items(characters) { c -> FilterChip(c.str("id") == character.str("id"), { charId = c.str("id") }, { Text(if (c.str("avatar") == "🐧") c.str("name") else "${c.str("avatar")} ${c.str("name")}") }, colors = chip,
                leadingIcon = if (c.str("avatar") == "🐧") ({ PokoMascot(0, 24.dp) }) else null) }
        }
        Row(Modifier.padding(horizontal = 8.dp)) {
            TextButton({ furigana = !furigana }) { Text(if (furigana) "Furigana ✓" else "Furigana") }
            TextButton({ showVocab = !showVocab }) { Text(if (showVocab) "Ẩn từ vựng" else "Từ vựng tình huống") }
            TextButton({ showVi = !showVi; shown.clear() }) { Text(if (showVi) "Ẩn dịch" else "Hiện tất cả dịch") }
            TextButton({ messages = listOf(kmsg("bot", opening.str("text"), opening.str("romaji"), opening.str("vi"))); hints = opening.strs("hints"); error = null; shown.clear() }) { Text("Trò chuyện lại") }
        }
        if (showVocab) Column(Modifier.padding(horizontal = 16.dp)) {
            topic["vocabList"].arr().mapNotNull { it.obj() }.forEach { v ->
                Text("${v.str("kanji")} (${v.str("romaji")}) · ${v.str("meaning")}", fontSize = 13.sp, style = TextStyle(localeList = JaLocale),
                    modifier = Modifier.clickable { speech.say(v.str("kanji")) }.padding(vertical = 2.dp))
            }
        }
        LazyColumn(Modifier.weight(1f), state = list, contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            items(messages.size) { i -> val m = messages[i]
                val mine = m.str("sender") == "user"
                Box(Modifier.fillMaxWidth(), contentAlignment = if (mine) Alignment.CenterEnd else Alignment.CenterStart) {
                    Column(Modifier.widthIn(max = 320.dp).background(if (mine) Poko.brand.copy(alpha = 0.15f) else Poko.card, RoundedCornerShape(16.dp))
                        .clickable(enabled = !mine) { speech.say(m.str("text")) }.padding(12.dp)) {
                        if (!mine) androidx.compose.foundation.layout.Row(verticalAlignment = Alignment.CenterVertically) {
                            if (character.str("avatar") == "🐧") PokoMascot(0, 20.dp)
                            Text(if (character.str("avatar") == "🐧") " ${character.str("name")}" else "${character.str("avatar")} ${character.str("name")}", color = Poko.brandDeep, fontSize = 11.sp, fontWeight = FontWeight.Bold) }
                        val t = m.str("text")
                        if (furigana && t.any { it in '\u4e00'..'\u9fff' }) LaunchedEffect(t) {
                            if (t !in rubies) runCatching { Json.parseToJsonElement(api.post("/api/furigana", JsonObject(mapOf("text" to JsonPrimitive(t))).toString())).obj().str("furiganaHtml") }
                                .getOrNull()?.takeIf { it.isNotEmpty() }?.let { rubies[t] = parseFuriganaHtml(it) }
                        }
                        val r = rubies[t]
                        if (furigana && r != null) RubyText(r, size = 16.sp, rubyColor = Poko.furigana)
                        else Text(t, fontSize = 16.sp, lineHeight = 24.sp, style = TextStyle(localeList = JaLocale))
                        if (!mine && m.str("romaji").isNotEmpty()) Text(m.str("romaji"), color = Poko.muted, fontSize = 12.sp)
                        if (!mine && (showVi || i in shown) && m.str("vi").isNotEmpty()) Text(m.str("vi"), color = Poko.muted, fontSize = 13.sp)
                        if (!mine && !showVi && m.str("vi").isNotEmpty()) Text(if (i in shown) "🙈 Ẩn dịch câu này" else "Xem bản dịch Việt", color = Poko.info, fontSize = 12.sp,
                            fontWeight = FontWeight.SemiBold, modifier = Modifier.clickable { if (i in shown) shown.remove(i) else shown.add(i) }.padding(top = 6.dp, bottom = 2.dp))
                        if (!mine && m.str("correction").isNotEmpty()) Text("Sửa lỗi: " + m.str("correction"), color = Poko.brandDeep, fontSize = 13.sp, modifier = Modifier.padding(top = 4.dp))
                    }
                }
            }
            if (busy) item { Text("Đối tác đang gõ câu trả lời...", color = Poko.muted, fontSize = 13.sp) }
        }
        error?.let { Text(it, color = Poko.brandDeep, fontSize = 13.sp, modifier = Modifier.padding(horizontal = 16.dp)) }
        if (hints.isNotEmpty()) Text("Gợi ý phản xạ nhanh:", color = Poko.muted, fontSize = 12.sp, fontWeight = FontWeight.Bold, modifier = Modifier.padding(horizontal = 16.dp))
        LazyRow(contentPadding = PaddingValues(16.dp, 0.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            items(hints) { h -> AssistChip({ send(h.substringBefore(" (").trim()) }, { Text(h, style = TextStyle(localeList = JaLocale)) }) }
        }
        Row(Modifier.padding(16.dp, 8.dp), verticalAlignment = Alignment.CenterVertically) {
            MicButton { input = if (input.isBlank()) it else "$input $it" }
            OutlinedTextField(input, { input = it }, placeholder = { Text("Trả lời bằng tiếng Nhật…") }, maxLines = 4, shape = RoundedCornerShape(14.dp), modifier = Modifier.weight(1f))
            Button({ send() }, enabled = !busy && input.isNotBlank(), colors = ButtonDefaults.buttonColors(containerColor = Poko.brand),
                modifier = Modifier.padding(start = 8.dp)) { Text("Gửi") }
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

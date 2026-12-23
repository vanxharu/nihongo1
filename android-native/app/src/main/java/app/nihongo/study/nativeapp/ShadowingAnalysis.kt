package app.nihongo.study.nativeapp

import android.content.Context
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.longOrNull

/** Sentence analysis of a video (web /api/shadowing/analysis-file, version 1): caption text → analysis. Rows for other text are ignored. */
internal fun parseAnalysisFile(e: kotlinx.serialization.json.JsonElement?, videoId: String): Map<String, JsonObject> {
    val o = e.obj() ?: return emptyMap()
    if (o.int("version") != 1 || o.str("videoId") != videoId) return emptyMap()
    return o["sentences"].arr().mapNotNull { it.obj() }.mapNotNull { r -> r["analysis"].obj()?.takeIf { it.str("translation").isNotBlank() }?.let { r.str("text") to it } }.toMap()
}

private val HAS_KANJI = Regex("[\\p{IsHan}\\p{IsKatakana}\\p{Nd}]")
private fun ja() = TextStyle(localeList = JaLocale)

@Composable
private fun Seg(items: List<Pair<String, String>>, value: String, onPick: (String) -> Unit) {
    Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(Poko.soft).padding(3.dp)) {
        items.forEach { (id, label) ->
            val on = value == id
            Text(label, fontSize = 12.sp, fontWeight = FontWeight.Bold, textAlign = TextAlign.Center, color = if (on) Poko.ink else Poko.muted,
                modifier = Modifier.weight(1f).clip(RoundedCornerShape(9.dp)).background(if (on) Poko.card else Poko.soft)
                    .clickable(role = Role.Button) { onPick(id) }.padding(vertical = 7.dp))
        }
    }
}

@Composable
private fun Item(content: @Composable () -> Unit) = Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(Poko.card)
    .border(1.dp, Poko.line, RoundedCornerShape(12.dp)).padding(12.dp), verticalArrangement = Arrangement.spacedBy(3.dp)) { content() }

@Composable
private fun Empty(t: String) = Text(t, color = Poko.muted, fontSize = 13.sp, modifier = Modifier.padding(vertical = 8.dp))

@Composable
private fun WordTitle(word: String, reading: String) = Row(verticalAlignment = Alignment.Bottom) {
    Text(word, fontWeight = FontWeight.Bold, fontSize = 16.sp, style = ja())
    if (HAS_KANJI.containsMatchIn(word) && reading.isNotEmpty()) Text("  $reading", color = Poko.muted, fontSize = 12.sp, style = ja())
}

/** Web SentenceInsights: the tapped caption with Nghĩa / Từ vựng / Kanji / Ngữ pháp from the video's analysis. */
@Composable
internal fun SentenceInsights(text: String, data: JsonObject?, onClose: () -> Unit) {
    var tab by remember(text) { mutableStateOf("meaning") }
    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(Poko.soft).padding(14.dp).semantics { contentDescription = "Nghĩa và phân tích câu đã chọn" },
        verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text("Câu đã chọn", fontWeight = FontWeight.Bold, fontSize = 14.sp, modifier = Modifier.weight(1f))
            Text("✕", color = Poko.muted, modifier = Modifier.clickable(role = Role.Button, onClick = onClose).padding(6.dp).a11y("Đóng phân tích câu"))
        }
        Text(text, fontSize = 17.sp, lineHeight = 26.sp, style = ja())
        Seg(listOf("meaning" to "Nghĩa", "vocabulary" to "Từ vựng", "kanji" to "Kanji", "grammar" to "Ngữ pháp"), tab) { tab = it }
        if (data == null) { Empty("Chưa có phân tích câu này. Mở tab Phân tích để tải prompt cho Claude và nhập JSON kết quả."); return@Column }
        when (tab) {
            "meaning" -> Text(data.str("translation").ifEmpty { "Chưa có bản dịch câu này. Bạn có thể xem nghĩa từng từ ở tab Từ vựng." }, fontSize = 14.sp)
            "vocabulary" -> data["vocabulary"].arr().mapNotNull { it.obj() }.ifEmpty { null }?.forEach { v ->
                Item { WordTitle(v.str("word"), v.str("reading")); Text(SenseMeaning(v.str("word"), v.str("meaning"), text), fontSize = 13.sp); if (v.str("type").isNotEmpty()) Text(v.str("type"), color = Poko.muted, fontSize = 11.sp) }
            } ?: Empty("Chưa tìm thấy từ vựng trong câu này.")
            "kanji" -> data["kanji"].arr().mapNotNull { it.obj() }.ifEmpty { null }?.forEach { k ->
                Item {
                    Row(verticalAlignment = Alignment.Bottom) { Text(k.str("character"), fontSize = 22.sp, fontWeight = FontWeight.Bold, style = ja()); Text("  ${k.str("meaning")}", fontSize = 13.sp) }
                    Text("Âm On: ${k.str("onyomi").ifEmpty { "—" }} · Âm Kun: ${k.str("kunyomi").ifEmpty { "—" }}", fontSize = 12.sp, style = ja())
                    if (k.str("radical").isNotEmpty()) Text("Bộ thủ: ${k.str("radical")}", fontSize = 12.sp)
                    if (k.str("components").isNotEmpty()) Text("Cấu tạo: ${k.str("components")}", fontSize = 12.sp)
                    if (k.str("mnemonic").isNotEmpty()) Text(k.str("mnemonic"), color = Poko.muted, fontSize = 12.sp)
                }
            } ?: Empty("Chưa có dữ liệu kanji cho câu này.")
            else -> data["grammar"].arr().mapNotNull { it.obj() }.ifEmpty { null }?.forEach { g ->
                Item {
                    Text(g.str("pattern"), fontWeight = FontWeight.Bold, color = Poko.brandDeep, style = ja())
                    Text(g.str("meaning"), fontSize = 13.sp); Text(g.str("explanation"), color = Poko.muted, fontSize = 12.sp)
                    if (g.str("example").isNotEmpty()) Text(g.str("example"), fontSize = 12.sp, style = ja())
                }
            } ?: Empty("Chưa có phân tích ngữ pháp cho câu này.")
        }
        if (data.str("note").isNotEmpty()) Text(data.str("note"), color = Poko.muted, fontSize = 12.sp)
    }
}

/** Web VideoLearningPanel cards (nihon:video-learning:v1:<id>): saved sentences / words with a 1→2→4… day review. */
internal object VideoCards {
    data class Card(val id: String, val text: String, val translation: String, val due: Long, val interval: Int, val seen: Int)
    private fun prefs(c: Context) = c.getSharedPreferences("video-learning", Context.MODE_PRIVATE)
    fun load(c: Context, video: String): List<Card> = runCatching {
        Json.parseToJsonElement(prefs(c).getString(video, "[]")!!).arr().mapNotNull { it.obj() }.map {
            Card(it.str("id"), it.str("text"), it.str("translation"), (it["due"] as? JsonPrimitive)?.longOrNull ?: 0, it.int("interval") ?: 0, it.int("seen") ?: 0)
        }.filter { it.id.isNotEmpty() }
    }.getOrDefault(emptyList())
    fun save(c: Context, video: String, cards: List<Card>) = prefs(c).edit().putString(video, JsonArray(cards.map {
        JsonObject(mapOf("id" to JsonPrimitive(it.id), "text" to JsonPrimitive(it.text), "translation" to JsonPrimitive(it.translation),
            "due" to JsonPrimitive(it.due), "interval" to JsonPrimitive(it.interval), "seen" to JsonPrimitive(it.seen)))
    }).toString()).apply()
    fun review(card: Card, good: Boolean, now: Long = System.currentTimeMillis()): Card {
        val days = if (good) minOf(60, maxOf(1, card.interval * 2)) else 1
        return card.copy(interval = days, due = now + days * 86_400_000L, seen = card.seen + 1)
    }
}

/** Web VideoLearningPanel ("Phân tích" tab): the playing sentence, its words / kanji / grammar, and the video's own flashcards and quiz. */
@Composable
internal fun VideoLearning(videoId: String, cues: List<Cue>, selected: Int, time: Double, analysis: Map<String, JsonObject>, furigana: Boolean, translation: Boolean,
                           modifier: Modifier, onOpenInsights: (Cue) -> Unit) {
    val context = androidx.compose.ui.platform.LocalContext.current
    val speech = LocalSpeech.current
    var tab by remember(videoId) { mutableStateOf("vocabulary") }
    var cards by remember(videoId) { mutableStateOf(VideoCards.load(context, videoId)) }
    fun update(next: List<VideoCards.Card>) { cards = next; VideoCards.save(context, videoId, next) }
    var flip by remember { mutableStateOf(false) }
    var cardIndex by remember(videoId) { mutableIntStateOf(0) }
    var answer by remember { mutableStateOf("") }
    var checked by remember { mutableStateOf(false) }
    var correct by remember(videoId) { mutableIntStateOf(0) }
    var total by remember(videoId) { mutableIntStateOf(0) }
    val cue = cues.getOrNull(selected)
    val a = cue?.let { analysis[it.text] }
    fun save(text: String, tr: String) { if (cards.none { it.id == text }) update(cards + VideoCards.Card(text, text, tr, 0, 0, 0)) }
    Column(modifier.verticalScroll(rememberScrollState()).padding(12.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(Poko.soft).clickable(enabled = cue != null) { cue?.let(onOpenInsights) }.padding(14.dp)
            .semantics { contentDescription = "Câu đang phát" }) {
            if (cue == null) Text("Phát video để xem câu đang phát.", color = Poko.muted, fontSize = 13.sp)
            else {
                Text("Câu ${selected + 1}/${cues.size}", color = Poko.muted, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                RubyText(cue.parts, size = 18.sp, furigana = furigana)
                val tr = a?.str("translation")?.ifEmpty { null } ?: cue.translation
                if (translation && tr.isNotEmpty()) Text(tr, color = Poko.muted, fontSize = 13.sp)
            }
        }
        Seg(listOf("vocabulary" to "Từ vựng", "kanji" to "Kanji", "grammar" to "Ngữ pháp", "cards" to "Flashcard (${cards.size})", "quiz" to "Kiểm tra"), tab) { tab = it }
        when (tab) {
            "vocabulary" -> a?.get("vocabulary").arr().mapNotNull { it.obj() }.distinctBy { it.str("word") }.ifEmpty { null }?.forEach { v ->
                Item {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Row(Modifier.weight(1f)) { WordTitle(v.str("word"), v.str("reading")) }
                        Text("＋ Thẻ", color = Poko.brandDeep, fontSize = 12.sp, fontWeight = FontWeight.Bold, modifier = Modifier.clickable(role = Role.Button) { save(v.str("word"), v.str("meaning")) }.padding(6.dp))
                    }
                    Text(SenseMeaning(v.str("word"), v.str("meaning"), cue?.text.orEmpty()), fontSize = 13.sp)
                }
            } ?: Empty("Chưa có dữ liệu từ vựng cho câu đang phát.")
            "kanji" -> a?.get("kanji").arr().mapNotNull { it.obj() }.distinctBy { it.str("character") }.ifEmpty { null }?.forEach { k ->
                Item {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(k.str("character"), fontSize = 28.sp, style = ja(), modifier = Modifier.padding(end = 12.dp))
                        Column(Modifier.weight(1f)) {
                            Text(k.str("meaning").ifEmpty { "Chưa có nghĩa" }, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                            Text("ON: ${k.str("onyomi").ifEmpty { "—" }} · KUN: ${k.str("kunyomi").ifEmpty { "—" }}", fontSize = 12.sp, style = ja())
                            Text("＋ Flashcard", color = Poko.brandDeep, fontSize = 12.sp, fontWeight = FontWeight.Bold, modifier = Modifier.clickable(role = Role.Button) { save(k.str("character"), k.str("meaning")) }.padding(vertical = 4.dp))
                        }
                    }
                }
            } ?: Empty("Chưa có dữ liệu Kanji cho câu đang phát.")
            "grammar" -> a?.get("grammar").arr().mapNotNull { it.obj() }.distinctBy { it.str("pattern") }.ifEmpty { null }?.forEach { g ->
                Item {
                    Text(g.str("pattern"), fontWeight = FontWeight.Bold, color = Poko.brandDeep, style = ja())
                    Text(g.str("meaning"), fontSize = 13.sp); Text(g.str("explanation"), color = Poko.muted, fontSize = 12.sp)
                    if (g.str("example").isNotEmpty()) Text(g.str("example"), fontSize = 12.sp, style = ja())
                }
            } ?: Empty("Chưa có dữ liệu ngữ pháp cho câu đang phát.")
            "cards" -> if (cards.isEmpty()) Empty("Lưu câu thoại, từ vựng hoặc Kanji để tạo flashcard riêng cho video này.") else {
                val i = cardIndex.coerceIn(0, cards.lastIndex); val c = cards[i]
                Text("Thẻ ${i + 1}/${cards.size} · Đến hạn: ${cards.count { it.due <= System.currentTimeMillis() }}", color = Poko.muted, fontSize = 12.sp)
                Column(Modifier.fillMaxWidth().heightIn(min = 140.dp).clip(RoundedCornerShape(16.dp)).background(Poko.card).border(1.dp, Poko.line, RoundedCornerShape(16.dp))
                    .clickable { flip = !flip }.padding(16.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
                    Text(if (flip) "Nghĩa" else "Chạm để lật thẻ", color = Poko.muted, fontSize = 11.sp)
                    Text(if (flip) c.translation.ifEmpty { "Chưa có bản dịch" } else c.text, fontSize = 20.sp, fontWeight = FontWeight.Bold, textAlign = TextAlign.Center, style = ja())
                }
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceEvenly) {
                    Text("←", fontSize = 20.sp, modifier = Modifier.clickable { cardIndex = (i + cards.size - 1) % cards.size }.padding(10.dp))
                    Text("🔊", fontSize = 18.sp, modifier = Modifier.clickable { speech.say(c.text) }.padding(10.dp))
                    Text("→", fontSize = 20.sp, modifier = Modifier.clickable { cardIndex = (i + 1) % cards.size; flip = false }.padding(10.dp))
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    listOf(false to "Cần ôn lại", true to "Đã nhớ").forEach { (good, label) ->
                        Text(label, fontWeight = FontWeight.Bold, fontSize = 13.sp, textAlign = TextAlign.Center, color = if (good) Poko.success else Poko.error,
                            modifier = Modifier.weight(1f).clip(RoundedCornerShape(12.dp)).border(1.dp, if (good) Poko.success else Poko.error, RoundedCornerShape(12.dp))
                                .clickable(role = Role.Button) { update(cards.map { if (it.id == c.id) VideoCards.review(it, good) else it }); flip = false; cardIndex = minOf(i + 1, cards.lastIndex) }.padding(10.dp))
                    }
                }
                Text("Xóa thẻ này", color = Poko.muted, fontSize = 12.sp, modifier = Modifier.clickable { update(cards.filter { it.id != c.id }); cardIndex = 0 }.padding(6.dp))
            }
            else -> {
                val quiz = cards.filter { it.translation.isNotBlank() }
                if (quiz.size < 2) Empty("Cần ít nhất 2 thẻ có bản dịch để kiểm tra. Hãy lưu thêm câu hoặc từ vựng đã được phân tích.") else {
                    val q = quiz[total % quiz.size]
                    Text("Đúng $correct/$total", color = Poko.muted, fontSize = 12.sp)
                    Text(q.text, fontSize = 20.sp, fontWeight = FontWeight.Bold, style = ja())
                    Text("Nhập nghĩa hoặc bản dịch của thẻ này", color = Poko.muted, fontSize = 12.sp)
                    OutlinedTextField(answer, { answer = it; checked = false }, placeholder = { Text("Nhập câu trả lời...") }, shape = RoundedCornerShape(12.dp), modifier = Modifier.fillMaxWidth())
                    if (checked) Text("Đáp án đã lưu: ${q.translation}", fontSize = 13.sp)
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text(if (checked) "Câu tiếp theo →" else "Hiện đáp án", color = Poko.onBrand, fontWeight = FontWeight.Bold, fontSize = 13.sp,
                            modifier = Modifier.clip(RoundedCornerShape(12.dp)).background(Poko.brand).clickable(role = Role.Button) {
                                if (!checked) { checked = true; return@clickable }
                                total++; if (normalizeDictation(answer) == normalizeDictation(q.translation)) correct++
                                answer = ""; checked = false
                            }.padding(14.dp, 10.dp))
                        Text("Làm lại", fontWeight = FontWeight.Bold, fontSize = 13.sp, modifier = Modifier.clip(RoundedCornerShape(12.dp)).background(Poko.soft)
                            .clickable(role = Role.Button) { correct = 0; total = 0; answer = ""; checked = false }.padding(14.dp, 10.dp))
                    }
                }
            }
        }
    }
}

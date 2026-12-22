package app.nihongo.study.nativeapp

import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.foundation.background
import android.content.Context
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.foundation.clickable
import kotlinx.serialization.json.JsonArray
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.launch
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

/** A sentence to translate; [wordId] ties a deck sentence to its word (the web's sentenceKey). */
data class Sentence(val ja: String, val vi: String, val wordId: String? = null, val reading: String = "",
                    val context: String = "", val topic: String = "", val grammar: String = "", val ai: Boolean = false,
                    /** Web SentenceHint: word, reading, meaning (AI hints, else the deck word). */
                    val hints: List<Triple<String, String, String>> = emptyList()) {
    val key get() = wordId ?: "ai:$ja"
}

/**
 * Web's src/utils/dailyReview.ts: sentence SRS, at most 500 records.
 * shortcut: kept on this device; /api/user/profile does not store sentenceSrs yet (the web loses it on reload). Move to the profile once the server keeps it.
 */
object SentenceSrs {
    const val PASS = 70
    private const val MAX = 500

    fun record(map: JsonObject, s: Sentence, score: Int, level: String): JsonObject {
        val rec = JsonObject(buildMap {
            put("ja", JsonPrimitive(s.ja)); put("vi", JsonPrimitive(s.vi)); s.wordId?.let { put("wordId", JsonPrimitive(it)) }
            put("level", JsonPrimitive(level)); put("srs", Srs.review(map[s.key].obj()?.get("srs").obj(), score >= PASS))
        })
        val next = map + (s.key to rec)
        if (next.size <= MAX) return JsonObject(next)
        // Drop the longest-known sentences first, as the web does.
        val drop = next.entries.sortedByDescending { it.value.obj()?.get("srs").obj().int("interval") ?: 0 }.take(next.size - MAX).map { it.key }.toSet()
        return JsonObject(next - drop)
    }

    fun due(map: JsonObject, level: String) = map.values.mapNotNull { it.obj() }
        .filter { it.str("level") == level && Srs.isDue(it["srs"].obj()) }
        .map { Sentence(it.str("ja"), it.str("vi"), it.str("wordId").ifEmpty { null }) }

    /** Due sentences of the level first, then every example of the deck in random order. */
    fun queue(deck: List<Word>, map: JsonObject, level: String): List<Sentence> {
        val due = due(map, level)
        val dueKeys = due.map { it.key }.toSet()
        val words = deckLevel(level)
        return due + deck.filter { it.level == words && it.example.isNotEmpty() && it.exampleVi.isNotEmpty() && it.example != it.word && it.id !in dueKeys }
            .shuffled().map { Sentence(it.example, it.exampleVi, it.id) }
    }
}

internal val TRANSLATE_LEVELS = listOf("N5", "N4", "N3", "N2", "N1", "BIZ")
// shortcut: N2/N1 use the N3 sentences like the web, until those decks exist.
internal fun deckLevel(level: String) = if (level == "N2" || level == "N1") "N3" else level

/** The web's Công sở deck: [id, word, reading, meaning, example, exampleVi]. */
internal fun parseBusiness(json: String) = Json.parseToJsonElement(json).arr().mapNotNull { r ->
    val a = r.arr().map { (it as? JsonPrimitive)?.content.orEmpty() }
    if (a.size < 6) null else Word(a[0], a[1], a[2], a[3], "BIZ", a[4], a[5], listOf(Ruby(a[1], null)), listOf(Ruby(a[4], null)), null)
}

private val TOPICS = listOf("daily" to "Đời sống", "food" to "Ăn uống", "shopping" to "Mua sắm", "travel" to "Đi lại & du lịch",
    "school" to "Trường học", "work" to "Công việc", "health" to "Sức khoẻ", "friends" to "Bạn bè & gia đình", "weather" to "Thời tiết & mùa")

private fun prefs(c: Context) = c.getSharedPreferences("translate", Context.MODE_PRIVATE)

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun TranslateScreen(modifier: Modifier) {
    val api = LocalApi.current
    val profile = LocalProfile.current
    val speech = LocalSpeech.current
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val chip = FilterChipDefaults.filterChipColors(selectedContainerColor = Poko.brand.copy(alpha = 0.2f))
    var level by rememberSaveable { mutableStateOf(if (profile.user.str("studyTrack") == "business") "BIZ" else profile.user.str("targetLevel").takeIf { it in TRANSLATE_LEVELS } ?: "N5") }
    var jaToVi by rememberSaveable { mutableStateOf(prefs(context).getBoolean("jaToVi", false)) }
    var aiSource by rememberSaveable { mutableStateOf(prefs(context).getBoolean("ai", false)) }
    var topic by rememberSaveable { mutableStateOf(prefs(context).getString("topic", "")!!) }
    var deck by remember { mutableStateOf<List<Word>>(emptyList()) }
    LaunchedEffect(Unit) {
        deck = Words.load(context, "words.json") + runCatching { parseBusiness(context.assets.open("data/business.json").bufferedReader().readText()) }.getOrDefault(emptyList())
    }
    // The AI writes at a JLPT level; Công sở uses the learner's target with the business topic (web: jlpt + topic 'business').
    val jlpt = if (level == "BIZ") profile.user.str("targetLevel").ifEmpty { "N3" } else level
    var map by remember { mutableStateOf(runCatching { Json.parseToJsonElement(prefs(context).getString("srs", "{}")!!).obj() }.getOrNull() ?: JsonObject(emptyMap())) }
    val record = { s: Sentence, score: Int, lv: String -> map = SentenceSrs.record(map, s, score, lv); prefs(context).edit().putString("srs", map.toString()).apply() }
    // The queue is fixed per deck/level so grading does not reshuffle the sentence being worked on.
    val queue = remember(deck, level) { SentenceSrs.queue(deck, map, level) }
    var pos by remember(queue) { mutableIntStateOf(0) }
    var sentence by remember { mutableStateOf<Sentence?>(null) }
    var answer by remember { mutableStateOf("") }
    var grade by remember { mutableStateOf<JsonObject?>(null) }
    var revealed by remember { mutableStateOf(false) }
    var busy by remember { mutableStateOf("") }
    var error by remember { mutableStateOf<String?>(null) }
    var locked by remember { mutableStateOf(profile.freeLocked("translate")) }
    val reset = { answer = ""; grade = null; revealed = false; error = null }
    // Like the web's side panel: this session's count / average / passes and the last attempts (kept on the device).
    var sessionN by rememberSaveable { mutableIntStateOf(0) }
    var sessionSum by rememberSaveable { mutableIntStateOf(0) }
    var sessionPass by rememberSaveable { mutableIntStateOf(0) }
    var history by remember { mutableStateOf(runCatching { Json.parseToJsonElement(prefs(context).getString("history", "[]")!!).arr().mapNotNull { it.obj() } }.getOrDefault(emptyList())) }

    fun loadAi() {
        reset(); busy = "load"
        scope.launch {
            val word = if (topic.isEmpty()) queue.getOrNull((Math.random() * queue.size).toInt())?.wordId?.let { id -> deck.firstOrNull { it.id == id } } else null
            val body = JsonObject(buildMap {
                put("level", JsonPrimitive(jlpt)); (if (level == "BIZ") "business" else topic).takeIf { it.isNotEmpty() }?.let { put("topic", JsonPrimitive(it)) }
                word?.let { put("word", JsonObject(mapOf("word" to JsonPrimitive(it.word), "reading" to JsonPrimitive(it.reading), "meaning" to JsonPrimitive(it.meaning)))) }
            })
            runCatching { Json.parseToJsonElement(api.post("/api/ai/translate-sentence", body.toString())).obj() }
                .onSuccess { s -> sentence = Sentence(s.str("ja"), s.str("vi"), null, s.str("reading"), s.str("context"), s.str("topic"),
                    s?.get("grammar").obj().let { g -> listOf(g.str("pattern"), g.str("meaning")).filter { it.isNotEmpty() }.joinToString(" · ") }, ai = true,
                    hints = s?.get("hints").arr().mapNotNull { it.obj() }.map { Triple(it.str("word"), it.str("reading"), it.str("meaning")) }.filter { it.first.isNotEmpty() }) }
                .onFailure { error = it.message ?: "AI đang bận, thử lại sau." }
            busy = ""
        }
    }
    LaunchedEffect(queue, aiSource, topic) {
        reset(); pos = 0
        if (!aiSource) sentence = queue.firstOrNull() else if (deck.isNotEmpty()) loadAi()
    }
    fun next() { if (aiSource) loadAi() else { reset(); pos++; sentence = queue.getOrNull(pos % queue.size.coerceAtLeast(1)) } }
    fun submit() {
        val s = sentence ?: return
        if (answer.isBlank() || busy.isNotEmpty()) return
        busy = "grade"; error = null
        val lv = level
        scope.launch {
            val body = JsonObject(mapOf("dir" to JsonPrimitive(if (jaToVi) "ja-vi" else "vi-ja"), "level" to JsonPrimitive(jlpt),
                "source" to JsonPrimitive(if (jaToVi) s.ja else s.vi), "reference" to JsonPrimitive(if (jaToVi) s.vi else s.ja), "answer" to JsonPrimitive(answer.trim())))
            runCatching { Json.parseToJsonElement(api.post("/api/ai/translate-grade", body.toString())).obj()!! }
                .onSuccess { g ->
                    val score = g.int("score") ?: 0
                    record(s, score, lv)
                    if (sentence === s) grade = g // the learner may have moved on while the AI graded
                    sessionN++; sessionSum += score; if (score >= PASS_SCORE) sessionPass++
                    history = (listOf(JsonObject(mapOf("at" to JsonPrimitive(System.currentTimeMillis()), "dir" to JsonPrimitive(if (jaToVi) "ja-vi" else "vi-ja"),
                        "ja" to JsonPrimitive(s.ja), "vi" to JsonPrimitive(s.vi), "answer" to JsonPrimitive(answer.trim()), "score" to JsonPrimitive(score)))) + history).take(30)
                    prefs(context).edit().putString("history", JsonArray(history).toString()).apply()
                    profile.useFree("translate"); locked = profile.freeLocked("translate")
                }
                .onFailure { error = it.message?.takeIf { m -> !m.startsWith("HTTP") } ?: "AI đang bận, thử lại sau." }
            busy = ""
        }
    }

    Column(modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        val dueList = SentenceSrs.due(map, level)
        val todayStart = java.util.Calendar.getInstance().apply { set(java.util.Calendar.HOUR_OF_DAY, 0); set(java.util.Calendar.MINUTE, 0); set(java.util.Calendar.SECOND, 0); set(java.util.Calendar.MILLISECOND, 0) }.timeInMillis
        Text("LUYỆN TẬP · DỊCH CÂU", color = Poko.accent, fontSize = 11.sp, fontWeight = FontWeight.Bold)
        Text("Luyện dịch câu", fontSize = 24.sp, fontWeight = FontWeight.Black)
        Text("Dịch câu đúng trình độ, AI chấm điểm và chỉ ra từng lỗi để sửa.", color = Poko.muted, fontSize = 13.sp)
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            listOf("Đến hạn ôn" to "↺ ${dueList.size}", "Hôm nay" to "${history.count { (it.str("at").toLongOrNull() ?: 0L) >= todayStart }} câu",
                "Điểm TB" to (if (sessionN > 0) "${sessionSum / sessionN}" else "—")).forEach { (l, v) ->
                Column(Modifier.weight(1f).background(Poko.card, RoundedCornerShape(14.dp)).padding(10.dp)) {
                    Text(l, color = Poko.muted, fontSize = 11.sp); Text(v, fontWeight = FontWeight.ExtraBold, fontSize = 18.sp)
                }
            }
        }
        Text("Trình độ", color = Poko.muted, fontSize = 12.sp, fontWeight = FontWeight.Bold)
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            TRANSLATE_LEVELS.forEach { l -> FilterChip(level == l, { level = l }, { Text(if (l == "BIZ") "Công sở" else l) }, colors = chip) }
        }
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Text("Chiều dịch", color = Poko.muted, fontSize = 12.sp, fontWeight = FontWeight.Bold)
            OutlinedButton({ jaToVi = !jaToVi; prefs(context).edit().putBoolean("jaToVi", jaToVi).apply(); reset() }, modifier = Modifier.a11y("Đổi chiều dịch")) {
                Text(if (jaToVi) "Nhật ⇄ Việt" else "Việt ⇄ Nhật", fontWeight = FontWeight.Bold)
            }
        }
        Text("Nguồn câu", color = Poko.muted, fontSize = 12.sp, fontWeight = FontWeight.Bold)
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            FilterChip(!aiSource, { aiSource = false; prefs(context).edit().putBoolean("ai", false).apply() }, { Text("Câu mẫu") }, colors = chip)
            FilterChip(aiSource, { aiSource = true; prefs(context).edit().putBoolean("ai", true).apply() }, { Text("AI theo chủ đề") }, colors = chip)
        }
        if (aiSource && level != "BIZ") Text("Chủ đề", color = Poko.muted, fontSize = 12.sp, fontWeight = FontWeight.Bold)
        if (aiSource && level != "BIZ") FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            (listOf("" to "Theo từ đang học") + TOPICS).forEach { (id, label) ->
                FilterChip(topic == id, { topic = id; prefs(context).edit().putString("topic", id).apply() }, { Text(label) }, colors = chip)
            }
        }
        val s = sentence
        when {
            locked && grade == null -> VipLimit("Luyện dịch")
            busy == "load" || deck.isEmpty() -> Row(verticalAlignment = Alignment.CenterVertically) {
                CircularProgressIndicator(color = Poko.brand); Text(if (busy == "load") "  AI đang soạn câu đúng trình độ…" else "  Đang tải câu…", color = Poko.muted)
            }
            s == null -> Column {
                Text(error ?: "Bộ từ này chưa có câu mẫu.", color = Poko.muted)
                Button({ if (aiSource) loadAi() else { aiSource = true; prefs(context).edit().putBoolean("ai", true).apply() } },
                    colors = ButtonDefaults.buttonColors(containerColor = Poko.brand)) { Text("✨ Cho AI soạn câu") }
            }
            else -> Card {
                val tags = listOfNotNull(if (s.ai) "Câu AI" + if (s.topic.isNotEmpty()) " · ${s.topic}" else "" else "Câu mẫu ${if (level == "BIZ") "Công sở" else level}")
                val dueNow = map[s.key].obj()?.let { Srs.isDue(it["srs"].obj()) } == true
                Text((if (dueNow) "↺ Ôn lại · " else "") + tags.joinToString(), color = Poko.brandDeep, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                if (s.context.isNotEmpty()) Text(s.context, color = Poko.muted, fontSize = 13.sp)
                Text(if (jaToVi) s.ja else s.vi, fontSize = 20.sp, lineHeight = 28.sp, style = TextStyle(localeList = if (jaToVi) JaLocale else androidx.compose.ui.text.intl.LocaleList.current),
                    modifier = Modifier.padding(vertical = 8.dp))
                if (jaToVi) TextButton({ speech.say(s.ja) }) { Text("🔊 Nghe câu") }
                val hints = s.hints.ifEmpty { s.wordId?.let { id -> deck.firstOrNull { it.id == id } }?.let { listOf(Triple(it.word, it.reading, it.meaning)) }.orEmpty() }
                var showWords by remember(s) { mutableStateOf(false) }
                var showGrammar by remember(s) { mutableStateOf(false) }
                if (hints.isNotEmpty() || s.grammar.isNotEmpty()) Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (hints.isNotEmpty()) FilterChip(showWords, { showWords = !showWords }, { Text("💡 Gợi ý từ") }, colors = chip)
                    if (s.grammar.isNotEmpty()) FilterChip(showGrammar, { showGrammar = !showGrammar }, { Text("📖 Gợi ý ngữ pháp") }, colors = chip)
                }
                if (showWords) hints.forEach { (w, r, m) ->
                    Row(Modifier.fillMaxWidth().clickable { speech.say(r.ifEmpty { w }) }.padding(vertical = 4.dp).a11y("Nghe $w"), verticalAlignment = Alignment.CenterVertically) {
                        Text(w, fontWeight = FontWeight.Bold, style = TextStyle(localeList = JaLocale))
                        if (r.isNotEmpty() && r != w) Text(" $r", color = Poko.muted, fontSize = 12.sp, style = TextStyle(localeList = JaLocale))
                        Text("  $m", color = Poko.muted, fontSize = 13.sp)
                    }
                }
                if (showGrammar && s.grammar.isNotEmpty()) Text(s.grammar, fontSize = 14.sp, style = TextStyle(localeList = JaLocale))
                if (grade == null && !revealed) {
                    OutlinedTextField(answer, { answer = it }, minLines = 3, modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(14.dp),
                        placeholder = { Text(if (jaToVi) "Dịch sang tiếng Việt…" else "Viết câu tiếng Nhật… (gõ bằng bộ gõ tiếng Nhật)") })
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.padding(top = 8.dp)) {
                        Button(::submit, enabled = busy.isEmpty() && answer.isNotBlank(), colors = ButtonDefaults.buttonColors(containerColor = Poko.brand)) {
                            Text(if (busy == "grade") "Đang chấm…" else "Chấm điểm")
                        }
                        // Showing the answer counts as a miss: the sentence comes back tomorrow, without spending an AI use.
                        OutlinedButton({ revealed = true; record(s, 0, level) }) { Text("Xem đáp án") }
                        TextButton(::next) { Text("Bỏ qua") }
                    }
                } else {
                    grade?.let { GradeView(it, answer.trim(), !jaToVi, jlpt) } ?: Column {
                        Text("Đáp án", color = Poko.brandDeep, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                        Text(if (jaToVi) s.vi else s.ja, fontSize = 18.sp, style = TextStyle(localeList = JaLocale))
                        if (!jaToVi && s.reading.isNotEmpty()) Text(s.reading, color = Poko.muted, fontSize = 13.sp, style = TextStyle(localeList = JaLocale))
                        if (!jaToVi) TextButton({ speech.say(s.ja) }) { Text("🔊", modifier = Modifier.a11y("Nghe đáp án")) }
                        Text("Câu này sẽ quay lại trong phần ôn ngày mai.", color = Poko.muted, fontSize = 13.sp)
                    }
                    Row(Modifier.padding(top = 8.dp)) {
                        TextButton(reset) { Text("Làm lại câu này") }
                        Button(::next, colors = ButtonDefaults.buttonColors(containerColor = Poko.brand)) { Text("Câu tiếp ›") }
                    }
                }
                if (s.grammar.isNotEmpty() && (grade != null || revealed)) Text("Ngữ pháp: ${s.grammar}", color = Poko.muted, fontSize = 13.sp)
                error?.let { Text(it, color = Poko.brandDeep, modifier = Modifier.padding(top = 6.dp)) }
            }
        }
        Card {
            Text("Phiên này", fontWeight = FontWeight.Bold)
            Row(Modifier.fillMaxWidth().padding(top = 6.dp)) {
                listOf("$sessionN" to "câu đã chấm", (if (sessionN > 0) "${sessionSum / sessionN}" else "—") to "điểm TB", "$sessionPass" to "đạt ≥$PASS_SCORE").forEach { (v, l) ->
                    Column(Modifier.weight(1f), horizontalAlignment = Alignment.CenterHorizontally) {
                        Text(v, fontWeight = FontWeight.ExtraBold, fontSize = 20.sp); Text(l, color = Poko.muted, fontSize = 11.sp)
                    }
                }
            }
        }
        Card {
            Text("↺ Câu đến hạn ôn  ${dueList.size}", fontWeight = FontWeight.Bold)
            if (dueList.isEmpty()) Text("Chưa có câu nào đến hạn. Câu dịch dưới $PASS_SCORE điểm sẽ quay lại vào ngày mai.", color = Poko.muted, fontSize = 13.sp)
            dueList.take(4).forEach { d ->
                Row(Modifier.fillMaxWidth().clickable { reset(); sentence = d }.padding(vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text(if (jaToVi) d.ja else d.vi, maxLines = 1, fontSize = 14.sp, modifier = Modifier.weight(1f)); Text("›", color = Poko.muted)
                }
            }
        }
        Card {
            Text("Lịch sử gần đây", fontWeight = FontWeight.Bold)
            if (history.isEmpty()) Text("Các câu bạn đã dịch sẽ hiện ở đây kèm điểm.", color = Poko.muted, fontSize = 13.sp)
            var open by remember { mutableStateOf(-1L) }
            history.take(6).forEach { h ->
                val at = h.str("at").toLongOrNull() ?: 0L
                val toJa = h.str("dir") != "ja-vi"
                Column(Modifier.fillMaxWidth().clickable { open = if (open == at) -1L else at }.padding(vertical = 6.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        val sc = h.int("score") ?: 0
                        Text("$sc", color = scoreColor(sc), fontWeight = FontWeight.Bold, modifier = Modifier.padding(end = 8.dp))
                        Text(if (toJa) h.str("vi") else h.str("ja"), maxLines = if (open == at) 4 else 1, fontSize = 14.sp, modifier = Modifier.weight(1f))
                    }
                    if (open == at) {
                        Text("Bạn: ${h.str("answer")}", fontSize = 13.sp, style = TextStyle(localeList = if (toJa) JaLocale else androidx.compose.ui.text.intl.LocaleList.current))
                        Text("Mẫu: ${if (toJa) h.str("ja") else h.str("vi")}", color = Poko.muted, fontSize = 13.sp,
                            style = TextStyle(localeList = if (toJa) JaLocale else androidx.compose.ui.text.intl.LocaleList.current))
                        Text(timeAgo(at), color = Poko.muted, fontSize = 11.sp)
                    }
                }
            }
        }
    }
}

private const val PASS_SCORE = 70

private fun scoreColor(n: Int) = when { n >= 80 -> Poko.success; n >= 50 -> Poko.accent; else -> Poko.error }
private fun rank(n: Int) = when { n >= 90 -> "Xuất sắc"; n >= 75 -> "Tốt"; n >= 50 -> "Khá"; n >= 25 -> "Cần luyện thêm"; else -> "Chưa đạt" }

/** AI grading result (/api/ai/translate-grade): score, criteria, answer vs corrected vs model, errors, keywords, tip. */
@Composable
internal fun GradeView(g: JsonObject, answer: String, ja: Boolean, level: String = "") {
    val speech = LocalSpeech.current
    val score = g.int("score") ?: 0
    val jaStyle = TextStyle(localeList = JaLocale)
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text("$score", fontSize = 34.sp, fontWeight = FontWeight.ExtraBold, color = scoreColor(score))
            Column(Modifier.padding(start = 12.dp)) {
                Text(rank(score), fontWeight = FontWeight.Bold, color = scoreColor(score))
                Text(g.str("verdict"), fontSize = 14.sp)
            }
        }
        val c = g["criteria"].obj()
        listOf("meaning" to "Đúng nghĩa", "grammar" to "Ngữ pháp", "vocab" to "Từ vựng", "natural" to "Tự nhiên").forEach { (k, label) ->
            val v = c.int(k) ?: score
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(label, fontSize = 12.sp, color = Poko.muted, modifier = Modifier.width(84.dp))
                LinearProgressIndicator({ v / 100f }, color = scoreColor(v), trackColor = Poko.cream, modifier = Modifier.weight(1f))
                Text(" $v", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = scoreColor(v))
            }
        }
        Labeled("Bài của bạn") { Text(answer, style = jaStyle) }
        if (g.str("corrected").isNotEmpty() && g.str("corrected") != answer) Labeled("Đã sửa") { Text(g.str("corrected"), style = jaStyle) }
        Labeled("Câu mẫu") {
            Text(g.str("reference"), fontWeight = FontWeight.Bold, style = jaStyle)
            if (g.str("referenceReading").isNotEmpty()) Text(g.str("referenceReading"), color = Poko.muted, fontSize = 12.sp, style = jaStyle)
            if (ja) TextButton({ speech.say(g.str("reference")) }) { Text("🔊 Nghe câu mẫu") }
        }
        g["errors"].arr().mapNotNull { it.obj() }.takeIf { it.isNotEmpty() }?.let { errs ->
            Text("Lỗi cần sửa (${errs.size})", color = Color(0xFFFDA4AF), fontWeight = FontWeight.Bold, fontSize = 12.sp)
            errs.forEach { e ->
                Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(10.dp)).background(Poko.soft).padding(8.dp)) {
                    Text(buildAnnotatedString {
                        if (e.str("type").isNotEmpty()) withStyle(SpanStyle(color = Poko.muted, fontSize = 11.sp)) { append(e.str("type") + "  ") }
                        if (e.str("wrong").isNotEmpty()) withStyle(SpanStyle(color = Color(0xFFFDA4AF), textDecoration = androidx.compose.ui.text.style.TextDecoration.LineThrough)) { append(e.str("wrong")) }
                        if (e.str("wrong").isNotEmpty() && e.str("fix").isNotEmpty()) append(" → ")
                        if (e.str("fix").isNotEmpty()) withStyle(SpanStyle(color = Poko.success, fontWeight = FontWeight.Bold)) { append(e.str("fix")) }
                    }, fontSize = 14.sp, style = jaStyle)
                    if (e.str("why").isNotEmpty()) Text(e.str("why"), fontSize = 12.sp, color = Poko.muted)
                }
            }
        }
        g["keywords"].arr().mapNotNull { it.obj() }.takeIf { it.isNotEmpty() }?.let { ks ->
            Text("Từ khoá trong câu", color = Poko.muted, fontWeight = FontWeight.Bold, fontSize = 12.sp)
            ks.forEach { k ->
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Row(Modifier.weight(1f).clip(RoundedCornerShape(8.dp)).clickable { speech.say(k.str("reading").ifEmpty { k.str("word") }) }.padding(vertical = 4.dp).a11y("Nghe ${k.str("word")}"),
                        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text(k.str("word"), fontWeight = FontWeight.Bold, fontSize = 14.sp, style = jaStyle)
                        if (k.str("reading").isNotEmpty() && k.str("reading") != k.str("word")) Text(k.str("reading"), color = Poko.muted, fontSize = 11.sp, style = jaStyle)
                        Text(k.str("meaning"), fontSize = 12.sp, color = Poko.muted)
                    }
                    SaveWordHeart(k.str("word"), k.str("reading"), k.str("meaning"), level)
                }
            }
        }
        if (g.str("tip").isNotEmpty()) Text("💡 ${g.str("tip")}", fontSize = 13.sp, color = Color(0xFFFCD34D))
    }
}

@Composable
private fun Labeled(label: String, content: @Composable () -> Unit) = Column {
    Text(label, color = Poko.brandDeep, fontSize = 12.sp, fontWeight = FontWeight.Bold)
    content()
}

/** VIP-only section for a free account; while the profile is still loading (first sign-in, slow network) a VIP must not see it. */
@Composable
fun VipOnly(title: String, text: String, modifier: Modifier) = Column(modifier.padding(16.dp)) {
    if (!LocalProfile.current.loaded) { Text("Đang tải hồ sơ…", color = Poko.muted); return@Column }
    Card {
        Text(title, fontWeight = FontWeight.Bold, fontSize = 17.sp)
        Text(text, color = Poko.muted, fontSize = 14.sp)
    }
}

/** Shown when a free user has used today's AI allowance (web's VipLimitCard). */
@Composable
fun VipLimit(feature: String) = Card {
    Text("Hết lượt miễn phí hôm nay", fontWeight = FontWeight.Bold, fontSize = 17.sp)
    Text("$feature: tài khoản miễn phí dùng ${Profile.FREE_PER_DAY} lượt AI mỗi ngày. Nâng cấp VIP để dùng không giới hạn, hoặc quay lại vào ngày mai.",
        color = Poko.muted, fontSize = 14.sp)
}

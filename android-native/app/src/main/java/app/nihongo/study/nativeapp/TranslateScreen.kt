package app.nihongo.study.nativeapp

import androidx.compose.ui.draw.clip
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.border
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.layout.wrapContentSize
import androidx.compose.foundation.layout.size
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.style.TextAlign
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
        // Kept as sent: the learner may skip on or turn the direction round while the AI grades.
        val lv = level; val sent = answer.trim(); val dir = if (jaToVi) "ja-vi" else "vi-ja"
        scope.launch {
            val body = JsonObject(mapOf("dir" to JsonPrimitive(if (jaToVi) "ja-vi" else "vi-ja"), "level" to JsonPrimitive(jlpt),
                "source" to JsonPrimitive(if (jaToVi) s.ja else s.vi), "reference" to JsonPrimitive(if (jaToVi) s.vi else s.ja), "answer" to JsonPrimitive(sent)))
            runCatching { Json.parseToJsonElement(api.post("/api/ai/translate-grade", body.toString())).obj()!! }
                .onSuccess { g ->
                    val score = g.int("score") ?: 0
                    record(s, score, lv)
                    Buddy.react(score >= PASS_SCORE)
                    if (sentence === s) grade = g // the learner may have moved on while the AI graded
                    sessionN++; sessionSum += score; if (score >= PASS_SCORE) sessionPass++
                    history = (listOf(JsonObject(mapOf("at" to JsonPrimitive(System.currentTimeMillis()), "dir" to JsonPrimitive(dir),
                        "ja" to JsonPrimitive(s.ja), "vi" to JsonPrimitive(s.vi), "answer" to JsonPrimitive(sent), "score" to JsonPrimitive(score)))) + history).take(30)
                    prefs(context).edit().putString("history", JsonArray(history).toString()).apply()
                    profile.useFree("translate"); locked = profile.freeLocked("translate")
                }
                .onFailure { error = it.message?.takeIf { m -> !m.startsWith("HTTP") } ?: "AI đang bận, thử lại sau." }
            if (busy == "grade") busy = "" // skipping on may already be loading the next AI sentence
        }
    }

    Column(modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        val dueList = SentenceSrs.due(map, level)
        val todayStart = java.util.Calendar.getInstance().apply { set(java.util.Calendar.HOUR_OF_DAY, 0); set(java.util.Calendar.MINUTE, 0); set(java.util.Calendar.SECOND, 0); set(java.util.Calendar.MILLISECOND, 0) }.timeInMillis
        // Web tp-hero: kicker, title (sub hidden on phones), three stat boxes.
        Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(20.dp)).background(Poko.cream).border(1.dp, Poko.line, RoundedCornerShape(20.dp)).padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Column {
                Text("Luyện tập · Dịch câu", color = Poko.muted, fontSize = 13.sp, fontWeight = FontWeight.Bold)
                Text("Luyện dịch câu", fontSize = 20.sp, fontWeight = FontWeight.ExtraBold)
            }
            // Equal-height boxes: on a 320dp phone a label wraps to two lines and the value sits at the bottom of each.
            Row(Modifier.height(androidx.compose.foundation.layout.IntrinsicSize.Min), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                val avg = if (sessionN > 0) sessionSum / sessionN else null
                listOf(Triple("Đến hạn ôn", "↺ ${dueList.size}", Poko.ink), Triple("Hôm nay", "${history.count { (it.str("at").toLongOrNull() ?: 0L) >= todayStart }} câu", Poko.ink),
                    Triple("Điểm TB", avg?.toString() ?: "—", avg?.let(::scoreColor) ?: Poko.ink)).forEach { (l, v, c) ->
                    Column(Modifier.weight(1f).fillMaxHeight().clip(RoundedCornerShape(14.dp)).background(Poko.card).border(1.dp, Poko.line, RoundedCornerShape(14.dp)).padding(10.dp, 8.dp)) {
                        Text(l, color = Poko.muted, fontSize = 12.sp, fontWeight = FontWeight.SemiBold, lineHeight = 15.sp, maxLines = 2, modifier = Modifier.weight(1f))
                        // The unit ("câu") smaller so "12 câu" still fits one line on a narrow phone with large text.
                        Text(androidx.compose.ui.text.buildAnnotatedString { val k = v.indexOf(" câu"); if (k < 0) append(v) else { append(v.take(k))
                            pushStyle(androidx.compose.ui.text.SpanStyle(fontSize = 12.sp, fontWeight = FontWeight.Bold)); append(v.drop(k)); pop() } },
                            color = c, fontWeight = FontWeight.ExtraBold, fontSize = 18.sp, maxLines = 1, softWrap = false)
                    }
                }
            }
        }
        // Web tp-controls (labels hidden on phones): level chips scroll sideways, direction button + source segment, topic chips.
        Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(Poko.card).border(1.dp, Poko.line, RoundedCornerShape(16.dp)).padding(12.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(Modifier.fadingHorizontalScroll(rememberScrollState(), Poko.card), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                TRANSLATE_LEVELS.forEach { l -> WebChip(level == l, if (l == "BIZ") "Công sở" else l) { level = l } }
            }
            FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(buildAnnotatedString { withStyle(SpanStyle(fontWeight = FontWeight.Bold)) { append(if (jaToVi) "Nhật" else "Việt") }
                    withStyle(SpanStyle(color = Poko.brand)) { append("  ⇄  ") }; withStyle(SpanStyle(fontWeight = FontWeight.Bold)) { append(if (jaToVi) "Việt" else "Nhật") } },
                    fontSize = 13.sp, modifier = Modifier.clip(RoundedCornerShape(10.dp)).background(Poko.soft).border(1.dp, Poko.line, RoundedCornerShape(10.dp))
                        .clickable(role = Role.Button) { jaToVi = !jaToVi; prefs(context).edit().putBoolean("jaToVi", jaToVi).apply(); reset() }
                        .padding(9.dp, 6.dp).a11y("Đổi chiều dịch"))
                Row(Modifier.clip(RoundedCornerShape(12.dp)).background(Poko.soft).border(1.dp, Poko.line, RoundedCornerShape(12.dp)).padding(3.dp)) {
                    listOf(false to "Câu mẫu", true to "AI theo chủ đề").forEach { (ai, label) ->
                        val on = aiSource == ai
                        Text(label, color = if (on) Poko.brand else Poko.muted, fontSize = 12.5.sp, fontWeight = FontWeight.Bold, maxLines = 1, softWrap = false,
                            modifier = Modifier.clip(RoundedCornerShape(9.dp)).background(if (on) Poko.card else Color.Transparent)
                                .clickable(role = Role.Button) { aiSource = ai; prefs(context).edit().putBoolean("ai", ai).apply() }.semantics { selected = on }.padding(10.dp, 6.dp))
                    }
                }
            }
            if (aiSource && level != "BIZ") Row(Modifier.fadingHorizontalScroll(rememberScrollState(), Poko.card), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                (listOf("" to "🔀 Theo từ đang học") + TOPICS).forEach { (id, label) ->
                    WebChip(topic == id, label) { topic = id; prefs(context).edit().putString("topic", id).apply() }
                }
            }
        }
        val s = sentence
        when {
            locked && grade == null -> VipLimit("Luyện dịch")
            // Web tp-loading / tp-empty: centred in the drill card.
            busy == "load" || deck.isEmpty() -> WebCard {
                Row(Modifier.fillMaxWidth().heightIn(min = 180.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.Center) {
                    CircularProgressIndicator(Modifier.size(18.dp), color = Poko.muted, strokeWidth = 2.dp)
                    Text(if (busy == "load") "  AI đang soạn câu đúng trình độ…" else "  Đang tải câu…", color = Poko.muted, fontSize = 14.sp)
                }
            }
            s == null -> WebCard {
                Column(Modifier.fillMaxWidth().heightIn(min = 180.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(12.dp, Alignment.CenterVertically)) {
                    Text(error ?: "Bộ từ này chưa có câu mẫu.", color = Poko.muted, fontSize = 14.sp, textAlign = TextAlign.Center)
                    WebButton("✨ Cho AI soạn câu") { if (aiSource) loadAi() else { aiSource = true; prefs(context).edit().putBoolean("ai", true).apply() } }
                }
            }
            else -> WebCard {
                val dueNow = map[s.key].obj()?.let { Srs.isDue(it["srs"].obj()) } == true
                var showWords by remember(s) { mutableStateOf(false) }
                var showGrammar by remember(s) { mutableStateOf(false) }
                // Web tp-drill-top: tags (Ôn lại · Câu AI / Câu mẫu · grammar once hinted) and 🔊 at the right.
                Row(Modifier.fillMaxWidth().padding(bottom = 12.dp), verticalAlignment = Alignment.CenterVertically) {
                    FlowRow(Modifier.weight(1f), horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        @Composable fun Tag(t: String, bg: Color, fg: Color) = Text(t, color = fg, fontSize = 11.5.sp, fontWeight = FontWeight.Bold,
                            modifier = Modifier.clip(RoundedCornerShape(99.dp)).background(bg).padding(10.dp, 3.dp))
                        if (dueNow) Tag("↺ Ôn lại", Poko.tint, Poko.brand)
                        if (s.ai) Tag("✨ Câu AI" + if (s.topic.isNotEmpty()) " · ${s.topic}" else "", mix(Poko.info, 0.16f), Poko.info)
                        else Tag("📖 Câu mẫu ${if (level == "BIZ") "Công sở" else level}", Poko.soft, Poko.muted)
                        if (showGrammar && s.grammar.isNotEmpty()) Tag(s.grammar.substringBefore(" — ").substringBefore("：").take(24), Poko.successSoft, Poko.success)
                    }
                    if (jaToVi) Text("🔊", fontSize = 17.sp, color = Poko.info, modifier = Modifier.size(34.dp).clip(CircleShape).clickable(role = Role.Button) { speech.say(s.ja) }
                        .wrapContentSize().a11y("Nghe câu"))
                }
                if (s.context.isNotEmpty()) Text("📍 ${s.context}", color = Poko.muted, fontSize = 13.sp, lineHeight = 19.sp, modifier = Modifier.padding(bottom = 8.dp))
                Text(if (jaToVi) s.ja else s.vi, fontSize = 17.sp, lineHeight = 26.sp, fontWeight = FontWeight.Bold,
                    style = TextStyle(localeList = if (jaToVi) JaLocale else androidx.compose.ui.text.intl.LocaleList.current),
                    modifier = Modifier.fillMaxWidth().padding(bottom = 14.dp).clip(RoundedCornerShape(14.dp)).background(Poko.soft).padding(14.dp, 12.dp))
                val hints = s.hints.ifEmpty { s.wordId?.let { id -> deck.firstOrNull { it.id == id } }?.let { listOf(Triple(it.word, it.reading, it.meaning)) }.orEmpty() }
                // Web tp-hint-btn (dashed, accent) and tp-hint-box with word cards (tap to hear) and the grammar card.
                if (hints.isNotEmpty() || s.grammar.isNotEmpty()) Row(Modifier.padding(bottom = 10.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    @Composable fun Hint(on: Boolean, label: String, click: () -> Unit) = Text(label, color = Poko.accent, fontSize = 12.5.sp, fontWeight = FontWeight.Bold,
                        modifier = Modifier.clip(RoundedCornerShape(10.dp)).background(if (on) mix(Poko.accent, 0.10f) else Color.Transparent)
                            .then(if (on) Modifier.border(1.dp, Poko.accent, RoundedCornerShape(10.dp)) else Modifier.dashed(Poko.line, 10.dp))
                            .clickable(role = Role.Button, onClick = click).semantics { selected = on }.padding(11.dp, 5.dp))
                    if (hints.isNotEmpty()) Hint(showWords, "💡 Gợi ý từ") { showWords = !showWords }
                    if (s.grammar.isNotEmpty()) Hint(showGrammar, "📖 Gợi ý ngữ pháp") { showGrammar = !showGrammar }
                }
                if (showWords || showGrammar) FlowRow(Modifier.fillMaxWidth().padding(bottom = 12.dp).clip(RoundedCornerShape(12.dp)).background(mix(Poko.accent, 0.07f))
                    .border(1.dp, mix(Poko.accent, 0.35f), RoundedCornerShape(12.dp)).padding(10.dp), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (showWords) hints.forEach { (w, r, m) ->
                        Column(Modifier.clip(RoundedCornerShape(10.dp)).background(Poko.card).border(1.dp, Poko.line, RoundedCornerShape(10.dp))
                            .clickable(role = Role.Button) { speech.say(r.ifEmpty { w }) }.padding(10.dp, 6.dp).a11y("Nghe $w")) {
                            Text(buildAnnotatedString { withStyle(SpanStyle(fontWeight = FontWeight.Bold, fontSize = 15.sp)) { append(w) }
                                if (r.isNotEmpty() && r != w) withStyle(SpanStyle(color = Poko.muted, fontSize = 11.5.sp)) { append("  $r") } }, style = TextStyle(localeList = JaLocale))
                            Text(m, color = Poko.brand, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                        }
                    }
                    if (showGrammar && s.grammar.isNotEmpty()) Text(s.grammar, color = Poko.success, fontSize = 15.sp, fontWeight = FontWeight.Bold, style = TextStyle(localeList = JaLocale),
                        modifier = Modifier.clip(RoundedCornerShape(10.dp)).background(Poko.card).border(1.dp, Poko.line, RoundedCornerShape(10.dp)).padding(10.dp, 6.dp))
                }
                if (grade == null && !revealed) {
                    WebField(answer, { answer = it }, if (jaToVi) "Dịch sang tiếng Việt…" else "Viết câu tiếng Nhật… (gõ bằng bộ gõ tiếng Nhật)", minLines = 3, fontSize = 17, ja = !jaToVi)
                    // Web tp-actions on phones: Xem đáp án · Bỏ qua, then Chấm điểm stretched.
                    FlowRow(Modifier.fillMaxWidth().padding(top = 12.dp), horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.End), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        // Showing the answer counts as a miss: the sentence comes back tomorrow, without spending an AI use.
                        WebButton("👁 Xem đáp án", ghost = true) { revealed = true; record(s, 0, level) }
                        WebButton("Bỏ qua", ghost = true, onClick = ::next)
                        WebButton(if (busy == "grade") "Đang chấm…" else "✓ Chấm điểm", Modifier.weight(1f), enabled = busy.isEmpty() && answer.isNotBlank(), onClick = ::submit)
                    }
                } else {
                    grade?.let { GradeView(it, answer.trim(), !jaToVi, jlpt) } ?: Box(Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(Poko.successSoft)
                        .border(1.dp, mix(Poko.success, 0.3f), RoundedCornerShape(14.dp))) {
                        Column(Modifier.padding(start = 16.dp, top = 14.dp, end = 50.dp, bottom = 14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            Text("Đáp án", color = Poko.success, fontSize = 12.sp, fontWeight = FontWeight.ExtraBold)
                            Text(if (jaToVi) s.vi else s.ja, fontSize = 18.sp, fontWeight = FontWeight.Bold, style = TextStyle(localeList = JaLocale))
                            if (!jaToVi && s.reading.isNotEmpty()) Text(s.reading, color = Poko.muted, fontSize = 13.sp, style = TextStyle(localeList = JaLocale))
                            Text("Câu này sẽ quay lại trong phần ôn ngày mai.", color = Poko.muted, fontSize = 12.sp, modifier = Modifier.padding(top = 4.dp))
                        }
                        if (!jaToVi) Text("🔊", fontSize = 17.sp, color = Poko.info, modifier = Modifier.align(Alignment.TopEnd).padding(10.dp).size(34.dp).clip(CircleShape)
                            .clickable(role = Role.Button) { speech.say(s.ja) }.wrapContentSize().a11y("Nghe đáp án"))
                    }
                    FlowRow(Modifier.fillMaxWidth().padding(top = 12.dp), horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.End), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        WebButton("↺ Làm lại câu này", ghost = true, onClick = reset)
                        WebButton("Câu tiếp ›", Modifier.weight(1f), onClick = ::next)
                    }
                }
                if (s.grammar.isNotEmpty() && (grade != null || revealed)) Text("Ngữ pháp: ${s.grammar}", color = Poko.muted, fontSize = 13.sp)
                error?.let { Text(it, color = Poko.error, fontSize = 13.sp, modifier = Modifier.padding(top = 10.dp)) }
            }
        }
        WebCard {
            Text("Phiên này", fontWeight = FontWeight.ExtraBold, fontSize = 14.sp, modifier = Modifier.padding(bottom = 10.dp))
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                val avg = if (sessionN > 0) sessionSum / sessionN else null
                listOf(Triple("$sessionN", "câu đã chấm", Poko.ink), Triple(avg?.toString() ?: "—", "điểm TB", avg?.let(::scoreColor) ?: Poko.ink),
                    Triple("$sessionPass", "đạt ≥$PASS_SCORE", Poko.success)).forEach { (v, l, c) ->
                    Column(Modifier.weight(1f).clip(RoundedCornerShape(12.dp)).background(Poko.soft).padding(4.dp, 8.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                        Text(v, color = c, fontWeight = FontWeight.ExtraBold, fontSize = 20.sp); Text(l, color = Poko.muted, fontSize = 11.sp, textAlign = TextAlign.Center)
                    }
                }
            }
        }
        WebCard {
            Row(Modifier.fillMaxWidth().padding(bottom = 10.dp), verticalAlignment = Alignment.CenterVertically) {
                Text("↺", color = Poko.brand, fontSize = 15.sp); Text(" Câu đến hạn ôn", fontWeight = FontWeight.ExtraBold, fontSize = 14.sp, modifier = Modifier.weight(1f))
                Text("${dueList.size}", color = Poko.brand, fontSize = 12.sp, fontWeight = FontWeight.Bold, modifier = Modifier.clip(RoundedCornerShape(99.dp)).background(Poko.tint).padding(9.dp, 1.dp))
            }
            if (dueList.isEmpty()) Text("Chưa có câu nào đến hạn. Câu dịch dưới $PASS_SCORE điểm sẽ quay lại vào ngày mai.", color = Poko.muted, fontSize = 12.5.sp, lineHeight = 19.sp)
            dueList.take(4).forEach { d ->
                Row(Modifier.fillMaxWidth().padding(bottom = 6.dp).clip(RoundedCornerShape(10.dp)).border(1.dp, Poko.line, RoundedCornerShape(10.dp))
                    .clickable { reset(); sentence = d }.padding(10.dp, 8.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text(if (jaToVi) d.ja else d.vi, maxLines = 1, overflow = TextOverflow.Ellipsis, fontSize = 13.sp, modifier = Modifier.weight(1f)); Text("›", color = Poko.muted)
                }
            }
        }
        WebCard {
            Text("🕘 Lịch sử gần đây", fontWeight = FontWeight.ExtraBold, fontSize = 14.sp, modifier = Modifier.padding(bottom = 10.dp))
            if (history.isEmpty()) Text("Các câu bạn đã dịch sẽ hiện ở đây kèm điểm.", color = Poko.muted, fontSize = 13.sp)
            var open by remember { mutableStateOf(-1L) }
            history.take(6).forEach { h ->
                val at = h.str("at").toLongOrNull() ?: 0L
                val toJa = h.str("dir") != "ja-vi"
                Column(Modifier.fillMaxWidth().padding(bottom = 6.dp).clip(RoundedCornerShape(10.dp)).border(1.dp, Poko.line, RoundedCornerShape(10.dp))
                    .clickable { open = if (open == at) -1L else at }.padding(10.dp, 7.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        val sc = h.int("score") ?: 0
                        Text("$sc", color = scoreColor(sc), fontWeight = FontWeight.ExtraBold, fontSize = 12.sp, textAlign = TextAlign.Center,
                            modifier = Modifier.padding(end = 8.dp).width(30.dp).clip(RoundedCornerShape(8.dp)).background(Poko.soft).padding(vertical = 2.dp))
                        Text(if (toJa) h.str("vi") else h.str("ja"), maxLines = if (open == at) 4 else 1, overflow = TextOverflow.Ellipsis, fontSize = 13.sp, modifier = Modifier.weight(1f))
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

internal const val PASS_SCORE = 70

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

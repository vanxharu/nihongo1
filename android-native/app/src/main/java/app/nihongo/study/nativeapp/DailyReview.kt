package app.nihongo.study.nativeapp

import android.content.Context
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.launch
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

/** Web utils/dailyReview.ts. */
internal object Daily {
    val COUNTS = listOf(5, 10, 15, 20, 30)
    const val DEFAULT = 10
    fun translateCount(n: Int) = maxOf(1, (n + 4) / 5)

    /** Due SRS words first, then new words of the deck. */
    fun queue(deck: List<Word>, status: Map<String, kotlinx.serialization.json.JsonElement>, n: Int, now: Long = System.currentTimeMillis()): List<Word> {
        val usable = deck.filter { it.word.isNotEmpty() && it.meaning.isNotEmpty() }
        val due = usable.filter { Srs.isDue(status[it.id] as? JsonObject, now) }
        val fresh = usable.filter { status[it.id] == null }
        return (due + fresh).take(n)
    }

    /** The deck's example sentences, a different slice each day. */
    fun sentences(deck: List<Word>, ymd: String, n: Int): List<Sentence> {
        val pool = deck.filter { it.example.isNotEmpty() && it.exampleVi.isNotEmpty() && it.example != it.word }
        if (pool.isEmpty()) return emptyList()
        val days = Profile.epochDay(ymd)
        val start = ((days * 7) % pool.size).toInt()
        return (0 until minOf(n, pool.size)).map { i -> pool[(start + i * 13) % pool.size] }
            .map { Sentence(it.example, it.exampleVi, it.id, hints = listOf(Triple(it.word, it.reading, it.meaning))) }
    }
}

private fun dailyPrefs(c: Context) = c.getSharedPreferences("daily_review", Context.MODE_PRIVATE)

/** Web DailyReview: "Ôn hôm nay": SRS word cards, then translation sentences graded by AI. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun DailyReview() {
    val profile = LocalProfile.current
    val speech = LocalSpeech.current
    val context = LocalContext.current
    val u = profile.user
    val choice = if (u.str("studyTrack") == "business") "BIZ" else u.str("targetLevel").ifEmpty { "N5" }
    val total = u.int("dailyReviewCount") ?: Daily.DEFAULT
    var deck by remember { mutableStateOf<List<Word>>(emptyList()) }
    LaunchedEffect(choice) {
        deck = if (choice == "BIZ") runCatching { parseBusiness(context.assets.open("data/business.json").bufferedReader().readText()) }.getOrDefault(emptyList())
        else Words.all(context).filter { it.level == deckLevel(choice) }
    }
    val today = Profile.vnDate()
    var doneWords by remember(today) { mutableIntStateOf(dailyPrefs(context).getInt("$today:words", 0)) }
    var doneSentences by remember(today) { mutableIntStateOf(dailyPrefs(context).getInt("$today:sentences", 0)) }
    var settings by remember { mutableStateOf(false) }
    var active by remember { mutableStateOf(false) }
    var flipped by remember { mutableStateOf(false) }
    var queue by remember { mutableStateOf<List<Word>>(emptyList()) }
    // The last sentence's grade stays on screen until "Câu tiếp" (counting it used to remove the drill at once).
    var reading by remember { mutableStateOf(false) }
    val status = profile.map("vocabStatus")
    val wordsLeft = maxOf(0, total - doneWords)
    val preview = remember(deck, status, wordsLeft) { Daily.queue(deck, status, wordsLeft) }
    val dueCount = remember(deck, status) { deck.count { Srs.isDue(status[it.id] as? JsonObject) } }
    val sentencesTotal = Daily.translateCount(total)
    val sentencesLeft = maxOf(0, sentencesTotal - doneSentences)
    val word = if (active) queue.firstOrNull() else null
    val dailySentences = remember(deck, today) { Daily.sentences(deck, today, 30) }
    fun bump(words: Boolean) {
        if (words) doneWords++ else doneSentences++
        dailyPrefs(context).edit().putInt("$today:${if (words) "words" else "sentences"}", if (words) doneWords else doneSentences).apply()
    }
    val allDone = wordsLeft == 0 && sentencesLeft == 0
    Card {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Text("Ôn hôm nay", fontWeight = FontWeight.Bold, fontSize = 14.sp, modifier = Modifier.weight(1f))
            Text("$doneWords/$total từ · $doneSentences/$sentencesTotal câu dịch", color = Poko.muted, fontSize = 11.sp)
            Text("⚙", color = Poko.muted, fontSize = 16.sp, modifier = Modifier.clip(CircleShape).clickable { settings = !settings }.padding(6.dp).a11y("Cài đặt ôn hôm nay"))
        }
        if (settings) Column(Modifier.padding(top = 6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Segmented("Số từ mỗi ngày", total, Daily.COUNTS.map { it to "$it" }) { profile.setField("dailyReviewCount", JsonPrimitive(it)) }
            Segmented("Trình độ", choice, listOf("N5", "N4", "N3", "N2", "N1", "BIZ").map { it to if (it == "BIZ") "Công sở" else it }) { t ->
                if (t == "BIZ") profile.setField("studyTrack", JsonPrimitive("business"))
                else { profile.setField("targetLevel", JsonPrimitive(t)); profile.setField("studyTrack", JsonPrimitive("jlpt")) }
            }
        }
        @Composable fun done() { Text("Đã xong bài ôn hôm nay 🎉", color = Poko.success, fontWeight = FontWeight.Bold, fontSize = 14.sp, modifier = Modifier.padding(top = 8.dp)) }
        when {
            !active -> if (allDone) done() else Row(Modifier.fillMaxWidth().padding(top = 8.dp).clip(RoundedCornerShape(12.dp)).background(Poko.soft)
                .clickable { queue = preview; active = true }.padding(horizontal = 12.dp, vertical = 10.dp), verticalAlignment = Alignment.CenterVertically) {
                val due = minOf(dueCount, wordsLeft)
                Text(if (wordsLeft > 0) "$due từ đến hạn · ${maxOf(0, preview.size - due)} từ mới" else "Còn $sentencesLeft câu dịch", fontSize = 13.sp, modifier = Modifier.weight(1f))
                Text("Ôn ngay", color = Poko.onBrand, fontWeight = FontWeight.Bold, fontSize = 13.sp,
                    modifier = Modifier.clip(RoundedCornerShape(10.dp)).background(Poko.brand).padding(horizontal = 12.dp, vertical = 6.dp))
            }
            word != null -> Column(Modifier.padding(top = 8.dp)) {
                @Composable fun face(back: Boolean) = Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally) {
                    Text(word.word, fontSize = 28.sp, fontWeight = FontWeight.Bold, style = androidx.compose.ui.text.TextStyle(localeList = JaLocale))
                    if (back) {
                        if (word.reading.isNotEmpty() && word.reading != word.word) Text(word.reading, color = Poko.muted, fontSize = 14.sp)
                        Text(word.meaning, color = Poko.success, fontWeight = FontWeight.Bold, fontSize = 15.sp, textAlign = TextAlign.Center)
                    } else Text("Chạm để lật", color = Poko.muted, fontSize = 11.sp)
                }
                FlipFaces(flipped, Modifier.fillMaxWidth().heightIn(min = 110.dp).clip(RoundedCornerShape(14.dp)).background(Poko.soft)
                    .clickable { flipped = !flipped }.a11y(if (flipped) "Úp thẻ" else "Lật thẻ xem nghĩa").padding(12.dp),
                    front = { face(false) }, back = { face(true) })
                Row(Modifier.fillMaxWidth().padding(top = 8.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text("🔊", modifier = Modifier.clip(CircleShape).clickable { speech.sayWord(word, false) }.padding(6.dp).a11y("Nghe ${word.word}"))
                    SaveWordHeart(word.word, word.reading, word.meaning, word.level, word.example, word.exampleVi, word.hanViet)
                    Row(Modifier.weight(1f)) {}
                    listOf(false to "Quên", true to "Nhớ").forEach { (ok, label) ->
                        Text(label, fontWeight = FontWeight.Bold, fontSize = 14.sp, color = if (ok) Color(0xFF06231F) else Poko.ink,
                            modifier = Modifier.clip(RoundedCornerShape(10.dp)).background(if (ok) Color(0xFF2DD4BF) else Poko.raised)
                                .clickable {
                                    profile.setStatus("vocabStatus", word.id, Srs.review(status[word.id] as? JsonObject, ok))
                                    Buddy.react(ok)
                                    queue = queue.drop(1); flipped = false; bump(true)
                                }.padding(horizontal = 16.dp, vertical = 8.dp))
                    }
                }
            }
            sentencesLeft > 0 || reading -> TranslateDrill(if (choice == "BIZ") u.str("targetLevel").ifEmpty { "N3" } else choice, dailySentences, deck,
                onNext = { reading = false }) { reading = true; bump(false) }
            else -> done()
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun <T> Segmented(label: String, value: T, options: List<Pair<T, String>>, onPick: (T) -> Unit) {
    Row(verticalAlignment = Alignment.CenterVertically) {
        Text(label, color = Poko.muted, fontSize = 11.sp, modifier = Modifier.width(96.dp))
        FlowRow(horizontalArrangement = Arrangement.spacedBy(4.dp), verticalArrangement = Arrangement.spacedBy(4.dp), modifier = Modifier.a11y(label)) {
            options.forEach { (v, t) ->
                val on = v == value
                Text(t, fontSize = 11.sp, fontWeight = FontWeight.Bold, color = if (on) Color(0xFF06231F) else Poko.muted,
                    modifier = Modifier.clip(RoundedCornerShape(6.dp)).background(if (on) Color(0xFF2DD4BF) else Poko.raised).clickable { onPick(v) }.padding(horizontal = 8.dp, vertical = 2.dp))
            }
        }
    }
}

/** Web TranslateDrill: one sentence and AI grading; the list loops, "Câu AI" adds a new one. Direction shared with Luyện dịch. */
@Composable
internal fun TranslateDrill(level: String, sentences: List<Sentence>, deck: List<Word>, onNext: () -> Unit = {}, onGraded: (JsonObject) -> Unit) {
    val api = LocalApi.current
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val tp = context.getSharedPreferences("translate", Context.MODE_PRIVATE)
    var jaToVi by remember { mutableStateOf(tp.getBoolean("jaToVi", false)) }
    var sentence by remember(sentences) { mutableStateOf(sentences.firstOrNull()) }
    var used by remember(sentences) { mutableIntStateOf(0) }
    var answer by remember(sentences) { mutableStateOf("") }
    var grade by remember(sentences) { mutableStateOf<JsonObject?>(null) }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf("") }
    suspend fun call(path: String, body: JsonObject): JsonObject = runCatching { Json.parseToJsonElement(api.post(path, body.toString())).obj()!! }
        .getOrElse { throw Exception(if (it is AuthException) "Đăng nhập để dùng AI chấm điểm." else it.message?.takeIf { m -> !m.startsWith("HTTP") } ?: "AI đang bận, thử lại sau.") }
    Column(Modifier.padding(top = 8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Text("${if (jaToVi) "Nhật → Việt" else "Việt → Nhật"} ⇄", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = Poko.ink,
                modifier = Modifier.clip(RoundedCornerShape(8.dp)).background(Poko.raised).clickable {
                    jaToVi = !jaToVi; tp.edit().putBoolean("jaToVi", jaToVi).apply(); grade = null; answer = ""
                }.padding(horizontal = 10.dp, vertical = 4.dp).a11y("Đổi chiều dịch"))
            Text("✨ Câu AI", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = Poko.brand,
                modifier = Modifier.clip(RoundedCornerShape(8.dp)).background(Poko.raised).clickable(enabled = !busy) {
                    busy = true; error = ""; grade = null; answer = ""
                    scope.launch {
                        val w = sentences.mapNotNull { s -> s.wordId?.let { id -> deck.firstOrNull { it.id == id } } }.randomOrNull()
                        runCatching {
                            val s = call("/api/ai/translate-sentence", JsonObject(buildMap {
                                put("level", JsonPrimitive(level))
                                w?.let { put("word", JsonObject(mapOf("word" to JsonPrimitive(it.word), "reading" to JsonPrimitive(it.reading), "meaning" to JsonPrimitive(it.meaning)))) }
                            }))
                            Sentence(s.str("ja"), s.str("vi"), null, s.str("reading"), s.str("context"), s.str("topic"), ai = true)
                        }.onSuccess { sentence = it }.onFailure { error = it.message.orEmpty() }
                        busy = false
                    }
                }.padding(horizontal = 10.dp, vertical = 4.dp))
        }
        val s = sentence
        if (s == null) Text("Hết câu ví dụ, bấm \"Câu AI\" để AI tạo câu mới.", color = Poko.muted, fontSize = 12.sp)
        else {
            if (s.context.isNotEmpty()) Text("📍 ${s.context}", color = Poko.muted, fontSize = 11.sp)
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(if (jaToVi) s.ja else s.vi, fontSize = 15.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.weight(1f))
                s.wordId?.let { id -> deck.firstOrNull { it.id == id } }?.let { w -> SaveWordHeart(w.word, w.reading, w.meaning, w.level, w.example, w.exampleVi, w.hanViet) }
            }
            val g = grade
            if (g == null) Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                val submit = {
                    if (answer.isNotBlank() && !busy) {
                        busy = true; error = ""
                        scope.launch {
                            runCatching {
                                call("/api/ai/translate-grade", JsonObject(mapOf("dir" to JsonPrimitive(if (jaToVi) "ja-vi" else "vi-ja"), "level" to JsonPrimitive(level),
                                    "source" to JsonPrimitive(if (jaToVi) s.ja else s.vi), "reference" to JsonPrimitive(if (jaToVi) s.vi else s.ja), "answer" to JsonPrimitive(answer))))
                            }.onSuccess { grade = it; Buddy.react((it.int("score") ?: 0) >= PASS_SCORE); onGraded(it) }.onFailure { error = it.message.orEmpty() }
                            busy = false
                        }
                    }
                }
                OutlinedTextField(answer, { answer = it }, singleLine = true, modifier = Modifier.weight(1f).a11y("Bài dịch của bạn"),
                    placeholder = { Text(if (jaToVi) "Dịch sang tiếng Việt…" else "Viết câu tiếng Nhật…", fontSize = 14.sp) },
                    keyboardOptions = KeyboardOptions(imeAction = ImeAction.Send), keyboardActions = KeyboardActions(onSend = { submit() }), shape = RoundedCornerShape(12.dp))
                Text(if (busy) "…" else "Chấm", color = Poko.onBrand, fontWeight = FontWeight.Bold,
                    modifier = Modifier.clip(RoundedCornerShape(10.dp)).background(if (answer.isBlank() || busy) Poko.brand.copy(alpha = .4f) else Poko.brand)
                        .clickable(enabled = answer.isNotBlank() && !busy) { submit() }.padding(horizontal = 14.dp, vertical = 10.dp))
            } else Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                GradeView(g, answer.trim(), !jaToVi, level)
                Text("Câu tiếp", color = Poko.ink, fontWeight = FontWeight.Bold, fontSize = 14.sp, textAlign = TextAlign.Center,
                    modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(10.dp)).background(Poko.raised).clickable {
                        grade = null; answer = ""; error = ""; used++; onNext()
                        sentence = if (sentences.isEmpty()) null else sentences[used % sentences.size]
                    }.padding(vertical = 10.dp))
            }
        }
        if (error.isNotEmpty()) Text(error, color = Poko.error, fontSize = 12.sp)
    }
}

/** Web SaveWordHeart: save/unsave a word in "Từ vựng của tôi" (notebook default_fav). */
@Composable
internal fun SaveWordHeart(kanji: String, furigana: String, meaning: String, level: String, example: String = "", exampleMeaning: String = "", hanViet: String = "") {
    val profile = LocalProfile.current
    val match = { w: JsonObject -> w.str("notebookId") == "default_fav" && w.str("kanji") == kanji && !w.str("id").startsWith("init_") }
    val saved = MyWords.all(profile).any(match)
    Text(if (saved) "♥" else "♡", color = if (saved) Color(0xFFF43F5E) else Poko.muted, fontSize = 18.sp,
        modifier = Modifier.clip(CircleShape).clickable {
            if (saved) profile.setField("myWords", JsonArray(profile.list("myWords").filterNot { e -> e.obj()?.let(match) == true }))
            else MyWords.add(profile, mapOf("kanji" to kanji, "furigana" to furigana, "meaning" to meaning, "hanViet" to hanViet, "example" to example,
                "exampleMeaning" to exampleMeaning, "level" to level, "source" to "lesson").filterValues { it.isNotEmpty() })
        }.padding(6.dp).a11y(if (saved) "Bỏ lưu $kanji" else "Lưu $kanji vào Từ vựng của tôi"))
}

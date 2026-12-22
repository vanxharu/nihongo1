package app.nihongo.study.nativeapp

import android.content.Context
import android.media.AudioAttributes
import android.media.MediaPlayer
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import kotlinx.coroutines.launch
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil3.compose.AsyncImage
import kotlinx.coroutines.delay
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonObject

data class ExamQ(
    val id: String, val question: String, val hint: String, val options: List<String>, val correct: Int,
    val section: String, val explanation: String, val optionExplanations: List<String>, val audioUrl: String?,
    val audioScript: String, val imageUrl: String?, val passage: String, val heading: String, val paperNo: Int?,
)

data class Exam(val id: String, val title: String, val level: String, val category: String, val minutes: Int, val questions: List<ExamQ>)

internal fun parseExams(e: JsonElement) = e.arr().mapNotNull { it.obj() }.map { o ->
    Exam(o.str("id"), o.str("title"), o.str("level"), o.str("category"), o.int("durationMinutes") ?: 60,
        o["questions"].arr().mapNotNull { it.obj() }.map { q ->
            ExamQ(q.str("id"), q.str("question"), q.str("hint"), q.strs("options"), q.int("correctIndex") ?: 0, q.str("section"),
                q.str("explanation"), q.strs("optionExplanations"),
                q.str("audioUrl").ifEmpty { q.str("audioTrack").takeIf { it.isNotEmpty() }?.let { "/audio/$it" }.orEmpty() }.ifEmpty { null },
                q.str("audioScript"), q.str("imageUrl").ifEmpty { null },
                q.str("readingPassage").ifEmpty { q.str("contextPassage") }, q.str("paperHeading"), q.int("paperNo"))
        })
}

/** Wrong answers go on an SM-2 schedule (web: SRS tự động); a right one only stretches it, and 4 in a row drops it. Keys are "examId|questionId". */
internal object ExamSrs {
    const val REVIEW_ID = "srs-review"
    fun key(exam: Exam, q: ExamQ) = if (exam.id == REVIEW_ID) q.id else "${exam.id}|${q.id}"
    fun update(map: JsonObject, exam: Exam, qs: List<ExamQ>, answers: Map<String, Int>, now: Long = System.currentTimeMillis()): JsonObject {
        val m = map.toMutableMap()
        for (q in qs) {
            val k = key(exam, q)
            val prev = m[k].obj()
            if (answers[q.id] == null) continue // web: a blank is not a wrong answer
            if (answers[q.id] != q.correct) m[k] = Srs.review(prev, false, now)
            else if (prev != null) { val next = Srs.review(prev, true, now); if ((next.int("repetitions") ?: 0) >= 4) m.remove(k) else m[k] = next }
        }
        return JsonObject(m)
    }
    /** Due questions as one exam, each question carrying its key as id. */
    fun due(map: JsonObject, all: List<Exam>, level: String, now: Long = System.currentTimeMillis()): Exam? {
        val byId = all.associateBy { it.id }
        val qs = map.filter { Srs.isDue(it.value.obj(), now) }.keys.mapNotNull { k ->
            val (e, q) = k.split('|', limit = 2).takeIf { it.size == 2 } ?: return@mapNotNull null
            byId[e]?.questions?.firstOrNull { it.id == q }?.copy(id = k)
        }
        return if (qs.isEmpty()) null else Exam(REVIEW_ID, "Ôn SRS · câu đã sai", level, "mock_daily", 30, qs)
    }
}

private val EXAM_PARTS = listOf("ALL" to "Cả đề", "moji-goi" to "Từ vựng", "bunpou" to "Ngữ pháp", "dokkai" to "Đọc hiểu", "choukai" to "Nghe hiểu")
private val Good get() = Poko.success
private val Bad get() = Poko.error

@Composable
fun ExamScreen(modifier: Modifier) {
    // Web: /jlpt sits behind VipGate("Đề thi JLPT").
    if (!LocalProfile.current.vip) { VipOnly("Đề thi JLPT dành cho VIP", "Nâng cấp VIP để luyện đề thi JLPT thật, chấm điểm và xem giải thích.", modifier); return }
    val bundled = rememberData(null, "data/exams.json", ::parseExams)
    val custom = rememberData("/api/custom-exams", null, ::parseExams)
    val context = LocalContext.current
    val examPrefs = remember { context.getSharedPreferences("exam", Context.MODE_PRIVATE) }
    // Web localStorage jlpt_ai_exams: exams the AI wrote for this learner, newest first.
    var aiRaw by remember { mutableStateOf(runCatching { Json.parseToJsonElement(examPrefs.getString("ai", "[]")!!) }.getOrDefault(JsonArray(emptyList()))) }
    val aiExams = remember(aiRaw) { parseExams(aiRaw) }
    val all = remember(bundled, custom, aiExams) { aiExams + (bundled.orEmpty() + custom.orEmpty()).filter { it.category == "mock_daily" || it.questions.size >= 10 } }
    val profile = LocalProfile.current
    var level by rememberSaveable { mutableStateOf("ALL") }
    var running by remember { mutableStateOf<Triple<Exam, String, Boolean>?>(null) } // exam, section, timed
    var picked by rememberSaveable { mutableStateOf<String?>(null) }

    running?.let { (exam, section, timed) ->
        BackHandler { running = null }
        ExamPlayer(exam, section, timed, modifier) { running = null }
        return
    }
    val exam = all.firstOrNull { it.id == picked }
    if (exam != null) {
        BackHandler { picked = null }
        Column(modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(20.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            TextButton(onClick = { picked = null }) { Text("‹ Thư viện đề") }
            Text(exam.title, fontWeight = FontWeight.ExtraBold, fontSize = 20.sp)
            Text("${exam.level} · ${exam.questions.size} câu · ${exam.minutes} phút", color = Poko.muted)
            EXAM_PARTS.forEach { (id, label) ->
                val n = if (id == "ALL") exam.questions.size else exam.questions.count { it.section == id }
                if (n > 0) Card {
                    Text("$label · $n câu", fontWeight = FontWeight.Bold)
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.padding(top = 8.dp)) {
                        OutlinedButton(onClick = { running = Triple(exam, id, false) }) { Text("Luyện tập") }
                        Button(onClick = { running = Triple(exam, id, true) }, colors = ButtonDefaults.buttonColors(containerColor = Poko.ink)) { Text("Thi thử") }
                    }
                }
            }
        }
        return
    }
    val levels = listOf("ALL") + all.map { it.level }.distinct().sortedDescending()
    val api = LocalApi.current
    val scope = rememberCoroutineScope()
    var aiLevel by rememberSaveable { mutableStateOf(profile.user.str("targetLevel").ifEmpty { "N4" }) }
    var generating by remember { mutableStateOf(false) }
    var genError by remember { mutableStateOf<String?>(null) }
    fun generate() {
        generating = true; genError = null
        scope.launch {
            runCatching { Json.parseToJsonElement(api.post("/api/exam/generate-ai", JsonObject(mapOf("level" to JsonPrimitive(aiLevel))).toString())).obj()!! }
                .onSuccess { d ->
                    val made = JsonObject(d + mapOf("id" to JsonPrimitive("ai_exam_${System.currentTimeMillis()}"), "category" to JsonPrimitive("ai_generated")))
                    // shortcut: keeps the newest 20 (the web keeps all in localStorage); raise if learners want more.
                    val list = JsonArray((listOf(made) + aiRaw.arr()).take(20))
                    examPrefs.edit().putString("ai", list.toString()).apply()
                    aiRaw = list
                    parseExams(JsonArray(listOf(made))).firstOrNull()?.takeIf { it.questions.isNotEmpty() }?.let { running = Triple(it, "ALL", false) }
                }
                .onFailure { genError = it.message?.takeIf { m -> !m.startsWith("HTTP") } ?: "Không thể kết nối máy chủ AI" }
            generating = false
        }
    }
    val history = profile.list("dailyTestResults")
    Column(modifier.fillMaxSize()) {
        LazyRow(contentPadding = PaddingValues(16.dp, 8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            items(levels) { l ->
                FilterChip(selected = level == l, onClick = { level = l }, label = { Text(if (l == "ALL") "Mọi cấp" else l) },
                    colors = FilterChipDefaults.filterChipColors(selectedContainerColor = Poko.brand.copy(alpha = 0.2f)))
            }
        }
        Column(Modifier.padding(horizontal = 16.dp, vertical = 4.dp).fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(Color(0xFF1E1B4B)).padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text("✒️ JLPT Builder Studio · Đã soạn ${aiExams.size} đề", color = Color(0xFFFCD34D), fontSize = 11.sp, fontWeight = FontWeight.Bold)
            Text("Tạo một đề luyện dành cho bạn", color = Color.White, fontWeight = FontWeight.Black, fontSize = 16.sp)
            Text("Hệ thống tự động tổng hợp Từ vựng, Ngữ pháp, Đọc hiểu & Nghe hiểu chuẩn khung thi thực tế.", color = Color(0xFFCBD5E1), fontSize = 12.sp)
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                listOf("N5", "N4", "N3", "N2", "N1").forEach { l ->
                    Text(l, color = Color.White, fontWeight = FontWeight.Black, fontSize = 13.sp, textAlign = androidx.compose.ui.text.style.TextAlign.Center,
                        modifier = Modifier.weight(1f).clip(RoundedCornerShape(12.dp)).background(if (aiLevel == l) Color(0xFF4F46E5) else Color(0xCC1E293B))
                            .clickable(enabled = !generating) { aiLevel = l }.padding(vertical = 12.dp))
                }
            }
            Button({ generate() }, enabled = !generating, modifier = Modifier.fillMaxWidth(),
                colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFFBBF24), contentColor = Color(0xFF020617))) {
                Text(if (generating) "Đang soạn đề thi..." else "🚀 Soạn Đề $aiLevel Ngay", fontWeight = FontWeight.Black)
            }
            genError?.let { Text(it, color = Color(0xFFFDA4AF), fontSize = 12.sp) }
        }
        val srsDue = remember(all, running) {
            val map = runCatching { Json.parseToJsonElement(context.getSharedPreferences("exam", Context.MODE_PRIVATE).getString("srs", "{}")!!).obj() }.getOrNull()
            map?.let { ExamSrs.due(it, all, profile.user.str("targetLevel").ifEmpty { "N4" }) }
        }
        srsDue?.let { r ->
            Box(Modifier.padding(horizontal = 16.dp, vertical = 4.dp)) {
                Card(onClick = { running = Triple(r, "ALL", false) }) {
                    Text("${r.questions.size} câu đến hạn ôn hôm nay", fontWeight = FontWeight.Bold)
                    Text("Ôn SRS ngay · các câu bạn từng làm sai", color = Poko.muted, fontSize = 13.sp)
                }
            }
        }
        Text("${all.count { level == "ALL" || it.level == level }} đề · ${history.size} lượt làm", color = Poko.muted, fontSize = 12.sp,
            modifier = Modifier.padding(horizontal = 16.dp))
        LazyColumn(contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            items(all.filter { level == "ALL" || it.level == level }, key = { it.id }) { e ->
                val last = history.lastOrNull { it.obj().str("examId") == e.id }.obj()
                Card(onClick = { picked = e.id }) {
                    Text(e.title, fontWeight = FontWeight.Bold)
                    Text("${e.level} · ${e.questions.size} câu · ${e.minutes} phút" +
                        (last?.let { " · lần gần nhất ${it.str("score")}/${it.str("total")}" } ?: ""), color = Poko.muted, fontSize = 13.sp)
                }
            }
        }
    }
}

/** Plays one exam part: practice (answer shown at once) or timed test (results at the end). */
@Composable
internal fun ExamPlayer(exam: Exam, section: String, timed: Boolean, modifier: Modifier, onExit: () -> Unit) {
    val qs = remember(exam, section) { if (section == "ALL") exam.questions else exam.questions.filter { it.section == section } }
    val answers = remember { mutableStateMapOf<String, Int>() }
    var index by rememberSaveable { mutableIntStateOf(0) }
    var submitted by rememberSaveable { mutableStateOf(false) }
    val totalSec = remember { (exam.minutes * 60L * qs.size / exam.questions.size.coerceAtLeast(1)).coerceAtLeast(60) }
    var left by remember { mutableStateOf(totalSec) }
    val profile = LocalProfile.current
    val context = LocalContext.current

    fun submit() {
        if (submitted) return
        submitted = true
        val correct = qs.count { answers[it.id] == it.correct }
        // EXP once per exam part per day, like the web: score % + 20.
        val claimKey = "exam_xp:${Profile.vnDate()}"
        val prefs = context.getSharedPreferences("exam", Context.MODE_PRIVATE)
        val claimed = prefs.getStringSet(claimKey, emptySet()).orEmpty()
        val part = "${exam.id}:$section"
        if (answers.isNotEmpty() && part !in claimed) {
            prefs.edit().putStringSet(claimKey, claimed + part).apply()
            profile.earnXp(100 * correct / qs.size.coerceAtLeast(1) + 20)
        }
        fun sec(k: String, test: (ExamQ) -> Boolean) = buildJsonObject {
            put("correct", qs.count { test(it) && answers[it.id] == it.correct }); put("total", qs.count(test))
        }
        val record = buildJsonObject {
            put("date", Profile.vnDate()); put("score", correct); put("total", qs.size); put("level", exam.level)
            put("examId", exam.id); put("fullExam", section == "ALL")
            put("sections", JsonObject(mapOf(
                "knowledge" to sec("k") { it.section == "moji-goi" || it.section == "bunpou" },
                "reading" to sec("r") { it.section == "dokkai" }, "listening" to sec("l") { it.section == "choukai" })))
        }
        profile.setField("dailyTestResults", JsonArray(profile.list("dailyTestResults") + record))
        val srs = runCatching { Json.parseToJsonElement(prefs.getString("srs", "{}")!!).obj() }.getOrNull() ?: JsonObject(emptyMap())
        prefs.edit().putString("srs", ExamSrs.update(srs, exam, qs, answers).toString()).apply()
    }

    if (timed) LaunchedEffect(submitted) { while (!submitted && left > 0) { delay(1000); left-- }; if (left <= 0L) { submit(); index = qs.size } }

    // Leaving a timed test loses the answers: Back and "Thoát" ask first.
    var askExit by remember { mutableStateOf(false) }
    val exit = { if (timed && !submitted && answers.isNotEmpty()) askExit = true else onExit() }
    BackHandler(onBack = exit)
    if (askExit) androidx.compose.material3.AlertDialog(onDismissRequest = { askExit = false },
        title = { Text("Thoát bài thi?") }, text = { Text("Bài đang làm dở sẽ không được lưu.") },
        confirmButton = { TextButton({ askExit = false; onExit() }) { Text("Thoát", color = Bad) } },
        dismissButton = { TextButton({ askExit = false }) { Text("Làm tiếp") } })

    if (submitted && index >= qs.size) { Results(exam, qs, answers, modifier, onReview = { index = 0 }, onExit = onExit); return }
    val q = qs.getOrNull(index) ?: run { index = 0; return }
    val chosen = answers[q.id]
    val reveal = (!timed && chosen != null) || submitted
    Column(modifier.fillMaxSize()) {
        Row(Modifier.fillMaxWidth().padding(16.dp, 8.dp), verticalAlignment = Alignment.CenterVertically) {
            TextButton(onClick = exit) { Text("‹ Thoát") }
            Text("Câu ${index + 1}/${qs.size}", fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
            if (timed && !submitted) Text("⏱ %02d:%02d".format(left / 60, left % 60), color = if (left < 60) Bad else Poko.muted)
            if (timed && !submitted) TextButton(onClick = { submit(); index = qs.size }) { Text("Nộp bài") }
            if (submitted) TextButton(onClick = { index = qs.size }) { Text("Kết quả") }
        }
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(horizontal = 16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            if (q.heading.isNotEmpty()) Text(q.heading, color = Poko.muted, fontSize = 13.sp, style = TextStyle(localeList = JaLocale))
            if (q.audioUrl != null || (q.section == "choukai" && q.audioScript.isNotEmpty())) AudioBar(q)
            q.imageUrl?.let { AsyncImage(BuildConfig.SITE + it, null, contentScale = ContentScale.FillWidth, modifier = Modifier.fillMaxWidth().background(Color.White, RoundedCornerShape(12.dp))) }
            if (q.passage.isNotEmpty()) Text(q.passage, fontSize = 16.sp, lineHeight = 26.sp, style = TextStyle(localeList = JaLocale),
                modifier = Modifier.fillMaxWidth().background(Poko.card, RoundedCornerShape(14.dp)).padding(14.dp))
            if (q.passage.isNotEmpty()) Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.End) { AiAnalyzeButton("reading", q.passage) }
            Text(formatQuestion(q.question), fontSize = 18.sp, lineHeight = 28.sp, style = TextStyle(localeList = JaLocale))
            if (q.hint.isNotEmpty()) Text(q.hint, color = Poko.muted, fontSize = 13.sp)
            q.options.forEachIndexed { i, opt ->
                val color = when {
                    reveal && i == q.correct -> Good
                    reveal && i == chosen -> Bad
                    i == chosen -> Poko.brand
                    else -> Poko.line
                }
                Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).border(2.dp, color, RoundedCornerShape(16.dp)).background(Poko.card)
                    .clickable(enabled = !submitted && (timed || chosen == null)) { answers[q.id] = i }.padding(14.dp)) {
                    Text("${i + 1}", fontWeight = FontWeight.Bold, color = Poko.muted, modifier = Modifier.padding(end = 12.dp))
                    Text(opt, fontSize = 17.sp, style = TextStyle(localeList = JaLocale))
                }
            }
            if (reveal) Section(if (chosen == q.correct) "✓ Chính xác" else "✗ Đáp án: ${q.correct + 1}") {
                if (q.explanation.isNotEmpty()) Text(q.explanation, fontSize = 14.sp, lineHeight = 21.sp)
                q.optionExplanations.forEachIndexed { i, e -> if (e.isNotEmpty()) Text("${i + 1}. $e", fontSize = 13.sp, color = Poko.muted) }
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text("Phân tích bằng AI", fontSize = 13.sp, fontWeight = FontWeight.Bold)
                    AiAnalyzeButton("question", (listOf(q.audioScript, q.question) + q.options.mapIndexed { k, o -> "${k + 1}. $o" }).filter { it.isNotEmpty() }.joinToString("\n").take(3000),
                        "Đáp án đúng: ${q.correct + 1}")
                }
                if (q.section == "choukai" && q.audioScript.isNotEmpty()) Text(q.audioScript, fontSize = 14.sp, style = TextStyle(localeList = JaLocale), color = Poko.muted)
            }
        }
        Row(Modifier.fillMaxWidth().padding(16.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            OutlinedButton(onClick = { index-- }, enabled = index > 0, modifier = Modifier.weight(1f)) { Text("‹ Câu trước") }
            Button(onClick = { if (index == qs.size - 1) { submit(); index = qs.size } else index++ },
                colors = ButtonDefaults.buttonColors(containerColor = Poko.ink), modifier = Modifier.weight(1f)) {
                Text(if (index == qs.size - 1) (if (submitted || !timed) "Xong" else "Nộp bài") else "Câu sau ›")
            }
        }
    }
}


/** 【…】 underlined like the paper test; empty （ ） shown as a blank. */
private fun formatQuestion(text: String) = buildAnnotatedString {
    val t = text.replace(Regex("[（(][\\s\\u3000]*[）)]"), "（＿＿＿）")
    var last = 0
    for (m in Regex("【([^】]+)】").findAll(t)) {
        append(t.substring(last, m.range.first))
        withStyle(SpanStyle(textDecoration = TextDecoration.Underline, fontWeight = FontWeight.Bold, color = Poko.brandDeep)) { append(m.groupValues[1]) }
        last = m.range.last + 1
    }
    append(t.substring(last))
}

/** Listening audio from the site; questions with only a script are read by the phone's voice. */
@Composable
private fun AudioBar(q: ExamQ) {
    val speech = LocalSpeech.current
    var player by remember(q.id) { mutableStateOf<MediaPlayer?>(null) }
    var playing by remember(q.id) { mutableStateOf(false) }
    DisposableEffect(q.id) { onDispose { player?.release() } }
    Row(Modifier.fillMaxWidth().background(Poko.card, RoundedCornerShape(14.dp)).padding(8.dp), verticalAlignment = Alignment.CenterVertically) {
        Button(onClick = {
            val url = q.audioUrl
            val p = player
            when {
                url == null -> speech.say(q.audioScript.lines().filterNot { it.startsWith("（") }.joinToString("\n"))
                p == null -> player = MediaPlayer().apply {
                    setAudioAttributes(AudioAttributes.Builder().setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build())
                    setDataSource(BuildConfig.SITE + url)
                    setOnPreparedListener { it.start(); playing = true }
                    setOnCompletionListener { playing = false }
                    // Bad link or no network: drop the player so the next tap tries again instead of doing nothing.
                    setOnErrorListener { mp, _, _ -> mp.release(); player = null; playing = false; true }
                    prepareAsync()
                }
                playing -> { p.pause(); playing = false }
                else -> runCatching { p.start(); playing = true } // still preparing: ignore the tap
            }
        }, colors = ButtonDefaults.buttonColors(containerColor = Poko.brand)) { Text(if (playing) "⏸ Tạm dừng" else "▶ Nghe") }
        Text(if (q.audioUrl == null) "Giọng đọc của máy" else "Âm thanh đề thi", color = Poko.muted, fontSize = 13.sp, modifier = Modifier.padding(start = 12.dp))
    }
}

@Composable
private fun Results(exam: Exam, qs: List<ExamQ>, answers: Map<String, Int>, modifier: Modifier, onReview: () -> Unit, onExit: () -> Unit) {
    val correct = qs.count { answers[it.id] == it.correct }
    LazyColumn(modifier.fillMaxSize(), contentPadding = PaddingValues(20.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        item {
            Text(exam.title, color = Poko.muted)
            Text("$correct / ${qs.size} câu đúng", fontSize = 28.sp, fontWeight = FontWeight.ExtraBold)
            Text("${100 * correct / qs.size.coerceAtLeast(1)}%", fontSize = 18.sp, color = if (correct * 100 >= qs.size * 60) Good else Bad)
        }
        EXAM_PARTS.drop(1).forEach { (id, label) ->
            val inSec = qs.filter { it.section == id }
            if (inSec.isNotEmpty()) item { Card { Text("$label: ${inSec.count { answers[it.id] == it.correct }}/${inSec.size}") } }
        }
        item {
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                OutlinedButton(onClick = onReview) { Text("Xem lại từng câu") }
                Button(onClick = onExit, colors = ButtonDefaults.buttonColors(containerColor = Poko.ink)) { Text("Về thư viện") }
            }
        }
    }
}

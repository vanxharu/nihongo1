package app.nihongo.study.nativeapp

import android.content.Context
import android.media.MediaPlayer
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.layout.LastBaseline
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import coil3.compose.AsyncImage
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull

// web data/n4PaperExams.ts + components/exam/N4PaperPractice.tsx: the 13 N4 papers answered one question at a time.

data class PaperQ(val id: String, val mondai: Int, val number: Int, val correctOption: Int, val optionCount: Int, val section: String)
data class PaperSection(val id: String, val title: String, val questions: List<PaperQ>)
data class PaperExam(
    val id: String, val title: String, val year: String, val kind: String, val minutes: Int, val pdfUrl: String,
    val answerKeyUrl: String, val answerKeyPage: Int, val scriptUrl: String, val audioUrl: String?, val extraAudioUrl: String?,
    val revision: String, val linkedInteractiveId: String?, val sections: List<PaperSection>,
)

internal fun parsePapers(e: JsonElement) = e.arr().mapNotNull { it.obj() }.map { o ->
    val id = o.str("id")
    PaperExam(id, o.str("title"), o.str("year"), o.str("kind"), o.int("durationMinutes") ?: 125, o.str("pdfUrl"), o.str("answerKeyUrl"),
        o.int("answerKeyPage") ?: 1, o.str("scriptUrl"), o.str("audioUrl").ifEmpty { null }, o.str("extraAudioUrl").ifEmpty { null }, o.str("revision"),
        if (id == "n4-paper-2018") "jlpt_n4_official_sample_2018" else null,
        o["sections"].arr().mapNotNull { it.obj() }.map { s ->
            PaperSection(s.str("id"), s.str("title"), s["questions"].arr().mapNotNull { it.obj() }.map { q ->
                PaperQ(q.str("id"), q.int("mondai") ?: 0, q.int("number") ?: 0, q.int("correctOption") ?: 1, q.int("optionCount") ?: 4, s.str("id"))
            })
        })
}

internal val PAPER_MODE_LABELS = mapOf("ALL" to "Toàn bộ đề", "moji-goi" to "Từ vựng", "bunpou" to "Ngữ pháp", "dokkai" to "Đọc hiểu", "choukai" to "Nghe hiểu")

internal fun paperSections(e: PaperExam, mode: String = "ALL") = e.sections.filter { (mode == "ALL" || it.id == mode) && (it.id != "choukai" || e.audioUrl != null) }
internal fun paperQuestions(e: PaperExam, mode: String = "ALL") = paperSections(e, mode).flatMap { it.questions }
internal fun paperMinutes(e: PaperExam, mode: String = "ALL") = when (mode) {
    "ALL" -> e.minutes - (if (e.audioUrl != null) 0 else 35)
    "choukai" -> 35
    "bunpou" -> 30
    else -> if (e.minutes >= 125) 30 else 25
}

private fun normalized(s: String) = java.text.Normalizer.normalize(s.lowercase(), java.text.Normalizer.Form.NFD).replace(Regex("\\p{M}"), "").replace('đ', 'd')

/** web filterPaperExams: N4 only, by kind and every query word; past papers first, newest first. */
internal fun filterPapers(all: List<PaperExam>, level: String, category: String, query: String): List<PaperExam> {
    if (level != "ALL" && level != "N4") return emptyList()
    val words = normalized(query.trim()).split(Regex("\\s+")).filter { it.isNotEmpty() }
    return all.filter { e ->
        if (category == "ai_generated") return@filter false
        if (category == "mock_daily" && e.kind != "practice") return@filter false
        if (category == "official_past" && e.kind == "practice") return@filter false
        val hay = normalized("${e.title} ${e.year} ${e.id} de goc N4")
        words.all { it in hay }
    }.sortedWith(compareBy<PaperExam> { it.kind == "practice" }.thenByDescending { it.id })
}

data class PaperGrade(val correct: Int, val answered: Int, val total: Int) {
    val wrong get() = answered - correct
    val unanswered get() = total - answered
    val percentage get() = if (total == 0) 0 else Math.round(correct * 100f / total)
}

internal fun gradePaper(e: PaperExam, answers: Map<String, Int>, mode: String = "ALL"): PaperGrade {
    val qs = paperQuestions(e, mode)
    return PaperGrade(qs.count { answers[it.id] == it.correctOption }, qs.count { (answers[it.id] ?: 0) in 1..it.optionCount }, qs.size)
}

/** One saved try of a paper (web PaperAttempt, localStorage nihongo_n4_paper_v1:<id>:<mode>). Answers are 1-based. */
data class PaperAttempt(
    val id: String, val answers: Map<String, Int>, val remainingSeconds: Int, val questionId: String?,
    val submitted: Boolean, val historySaved: Boolean, val hinted: Map<String, List<Int>>,
)

internal fun newAttempt(e: PaperExam, mode: String) = PaperAttempt("${System.currentTimeMillis()}-${(Math.random() * 1e9).toLong().toString(36)}",
    emptyMap(), paperMinutes(e, mode) * 60, paperQuestions(e, mode).firstOrNull()?.id, submitted = false, historySaved = false, hinted = emptyMap())

private fun paperPrefs(c: Context) = c.getSharedPreferences("n4paper", Context.MODE_PRIVATE)
private fun paperKey(e: PaperExam, mode: String) = "${e.id}:$mode"

/** web readPaperAttempt: drops a try from another revision and any answer or hint out of range. */
internal fun parseAttempt(e: PaperExam, mode: String, raw: String?): PaperAttempt? = runCatching {
    val v = Json.parseToJsonElement(raw ?: return null).obj() ?: return null
    if (v.str("revision") != e.revision || v.str("id").isEmpty()) return null
    val base = newAttempt(e, mode)
    val qs = paperQuestions(e, mode)
    val answers = qs.mapNotNull { q -> v["answers"].obj()?.int(q.id)?.takeIf { it in 1..q.optionCount }?.let { q.id to it } }.toMap()
    val hinted = qs.mapNotNull { q ->
        v["hinted"].obj()?.get(q.id).arr().mapNotNull { (it as? JsonPrimitive)?.content?.toIntOrNull() }
            .filter { it in 0 until q.optionCount && it != q.correctOption - 1 }.takeIf { it.isNotEmpty() }?.let { q.id to it }
    }.toMap()
    PaperAttempt(v.str("id"), answers, (v.int("remainingSeconds") ?: base.remainingSeconds).coerceIn(0, base.remainingSeconds),
        v.str("questionId").takeIf { id -> qs.any { it.id == id } } ?: base.questionId,
        (v["submitted"] as? JsonPrimitive)?.booleanOrNull == true, (v["historySaved"] as? JsonPrimitive)?.booleanOrNull == true, hinted)
}.getOrNull()

internal fun attemptJson(e: PaperExam, mode: String, a: PaperAttempt) = JsonObject(mapOf(
    "version" to JsonPrimitive(1), "id" to JsonPrimitive(a.id), "examId" to JsonPrimitive(e.id), "revision" to JsonPrimitive(e.revision), "mode" to JsonPrimitive(mode),
    "answers" to JsonObject(a.answers.mapValues { JsonPrimitive(it.value) }), "remainingSeconds" to JsonPrimitive(a.remainingSeconds),
    "questionId" to JsonPrimitive(a.questionId ?: ""), "submitted" to JsonPrimitive(a.submitted), "historySaved" to JsonPrimitive(a.historySaved),
    "hinted" to JsonObject(a.hinted.mapValues { JsonArray(it.value.map(::JsonPrimitive)) })))

internal fun readAttempt(c: Context, e: PaperExam, mode: String) = parseAttempt(e, mode, paperPrefs(c).getString(paperKey(e, mode), null))
private fun writeAttempt(c: Context, e: PaperExam, mode: String, a: PaperAttempt) =
    runCatching { paperPrefs(c).edit().putString(paperKey(e, mode), attemptJson(e, mode, a).toString()).apply(); true }.getOrDefault(false)

/** web examHistoryStorage: newest first, at most 50 (prefs "exam"/"history"). Holds what the review needs, not a copy of the paper. */
internal object ExamHistory {
    fun read(c: Context): List<JsonObject> = runCatching { Json.parseToJsonElement(c.getSharedPreferences("exam", 0).getString("history", "[]")!!).arr().mapNotNull { it.obj() } }.getOrDefault(emptyList())
    fun write(c: Context, list: List<JsonObject>) = c.getSharedPreferences("exam", 0).edit().putString("history", JsonArray(list.take(50)).toString()).apply()
    fun add(c: Context, r: JsonObject) = write(c, listOf(r) + read(c))
    fun delete(c: Context, id: String) = write(c, read(c).filter { it.str("id") != id })
    fun restore(c: Context, r: JsonObject) { val l = read(c); if (l.none { it.str("id") == r.str("id") }) write(c, (listOf(r) + l).sortedByDescending { it.str("date") }) }
    private fun dmy(t: Long) = java.text.SimpleDateFormat("dd/MM/yyyy", java.util.Locale.US).format(java.util.Date(t))
    /** web dateGroupLabel. */
    fun group(dateMs: Long?, now: Long = System.currentTimeMillis()): String = when {
        dateMs == null -> "Khác"
        dmy(dateMs) == dmy(now) -> "Hôm nay (${dmy(dateMs)})"
        dmy(dateMs) == dmy(now - 86_400_000L) -> "Hôm qua (${dmy(dateMs)})"
        else -> "Ngày ${dmy(dateMs)}"
    }
}

private val PaperAccent = Color(0xFFFBAD92)
private val PaperInk = Color(0xFF29221E)
private val OkBg = Color(0xFFD9F4E8); private val OkLine = Color(0xFF3CAA7E); private val OkInk = Color(0xFF14583C)
private val BadBg = Color(0xFFFFE2DE); private val BadLine = Color(0xFFDF8277); private val BadInk = Color(0xFF922C25)

/** web N4RichRuns: ruby, underlined targets and the ★ answer slots, wrapping like text. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun RichRuns(runs: List<JsonObject>, size: TextUnit, color: Color = Poko.ink) {
    val base = TextStyle(fontSize = size, color = color, localeList = JaLocale, lineHeight = size * 1.3f)
    val top = TextStyle(fontSize = size * 0.53f, color = color, localeList = JaLocale, lineHeight = size * 0.6f)
    val hasRuby = runs.any { it.str("ruby").isNotEmpty() }
    val em = with(LocalDensity.current) { size.toDp() }
    FlowRow(verticalArrangement = Arrangement.Bottom) {
        runs.forEach { r ->
            val text = r.str("text")
            when {
                (r["blank"] as? JsonPrimitive)?.booleanOrNull == true -> Column(Modifier.alignBy(LastBaseline), horizontalAlignment = Alignment.CenterHorizontally) {
                    if (hasRuby) Text("", style = top)
                    Text(if (text == "★") "★" else "　", style = base.copy(color = if (text == "★") color else Color.Transparent), textAlign = TextAlign.Center,
                        modifier = Modifier.padding(horizontal = 2.dp).widthIn(min = em * 2.25f).drawBottomLine(color)
                            .semantics { contentDescription = if (text == "★") "Ô có dấu sao ★" else "Ô trống" })
                }
                r.str("ruby").isNotEmpty() -> Column(Modifier.alignBy(LastBaseline), horizontalAlignment = Alignment.CenterHorizontally) {
                    Text(r.str("ruby"), style = top, maxLines = 1)
                    Text(text, style = base, textDecoration = if ((r["underline"] as? JsonPrimitive)?.booleanOrNull == true) TextDecoration.Underline else null)
                }
                else -> text.split('\n').forEachIndexed { li, line ->
                    if (li > 0) Spacer(Modifier.fillMaxWidth())
                    cellsOf(line).forEach { cell ->
                        Column(Modifier.alignBy(LastBaseline)) {
                            if (hasRuby) Text("", style = top)
                            Text(cell, style = base, textDecoration = if ((r["underline"] as? JsonPrimitive)?.booleanOrNull == true) TextDecoration.Underline else null)
                        }
                    }
                }
            }
        }
    }
}

private fun Modifier.drawBottomLine(color: Color) = this.then(Modifier.drawBehind {
    val y = size.height - 1.5f
    drawLine(color, androidx.compose.ui.geometry.Offset(0f, y), androidx.compose.ui.geometry.Offset(size.width, y), 1.5.dp.toPx())
})

@Composable
private fun RichBlocks(blocks: List<JsonObject>, size: TextUnit, label: (Int) -> String, onEnlarge: (JsonObject) -> Unit) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        blocks.forEachIndexed { i, b ->
            if (b.str("kind") == "image") b["image"].obj()?.let { im -> SourceImage(im, label(i), onEnlarge) }
            else RichRuns(b["runs"].arr().mapNotNull { it.obj() }, size)
        }
    }
}

@Composable
private fun SourceImage(im: JsonObject, label: String, onEnlarge: (JsonObject) -> Unit) {
    var failed by remember { mutableStateOf(false) }
    var retry by remember { mutableStateOf(0) }
    if (failed) Row(verticalAlignment = Alignment.CenterVertically) {
        Text("Chưa tải được hình câu hỏi. ", color = Poko.muted, fontSize = 13.sp)
        TextButton({ failed = false; retry++ }) { Text("Thử lại") }
    } else {
        val w = (im.int("width") ?: 600) / 1.5f
        AsyncImage(BuildConfig.SITE + im.str("url") + if (retry > 0) "?r=$retry" else "", label, contentScale = ContentScale.FillWidth,
            onError = { failed = true },
            modifier = Modifier.widthIn(max = w.dp).fillMaxWidth().clip(RoundedCornerShape(8.dp)).background(Color.White).clickable { onEnlarge(im) }
                .padding(5.dp).semantics { contentDescription = "Phóng to $label" })
    }
}

/** The whole-paper listening track (web <audio controls>): play / pause and seek. */
@Composable
private fun AudioBar(url: String) {
    val uri = LocalUriHandler.current
    var player by remember(url) { mutableStateOf<MediaPlayer?>(null) }
    var playing by remember(url) { mutableStateOf(false) }
    var pos by remember(url) { mutableFloatStateOf(0f) }
    var dur by remember(url) { mutableFloatStateOf(0f) }
    var error by remember(url) { mutableStateOf(false) }
    var preparing by remember(url) { mutableStateOf(false) }
    DisposableEffect(url) { onDispose { player?.release(); player = null } }
    LaunchedEffect(playing) { while (playing) { player?.let { pos = it.currentPosition.toFloat() }; delay(500) } }
    fun toggle() {
        val p = player
        if (p == null) {
            preparing = true
            player = MediaPlayer().apply {
                setOnPreparedListener { dur = it.duration.toFloat(); preparing = false; it.seekTo(pos.toInt()); it.start(); playing = true }
                setOnCompletionListener { playing = false }
                setOnErrorListener { _, _, _ -> error = true; preparing = false; playing = false; true }
                runCatching { setDataSource(BuildConfig.SITE + url); prepareAsync() }.onFailure { error = true; preparing = false }
            }
        } else if (playing) { p.pause(); playing = false } else { p.start(); playing = true }
    }
    fun mmss(ms: Float) = (ms / 1000).toInt().let { "%d:%02d".format(it / 60, it % 60) }
    Row(verticalAlignment = Alignment.CenterVertically) {
        TextButton(::toggle, enabled = !preparing) { Text(if (playing) "⏸" else "▶", fontSize = 20.sp, modifier = Modifier.semantics { contentDescription = if (playing) "Tạm dừng" else "Phát" }) }
        Slider(pos, { pos = it; player?.seekTo(it.toInt()) }, valueRange = 0f..maxOf(1f, dur), enabled = dur > 0f, modifier = Modifier.weight(1f),
            colors = SliderDefaults.colors(thumbColor = PaperInk, activeTrackColor = PaperInk))
        Text(" ${mmss(pos)} / ${if (dur > 0) mmss(dur) else "--:--"}", fontSize = 11.sp, color = Poko.muted)
    }
    if (error) Row(verticalAlignment = Alignment.CenterVertically) {
        Text("Chưa phát được file nghe. ", color = Poko.error, fontSize = 13.sp)
        TextButton({ runCatching { uri.openUri(BuildConfig.SITE + url) } }) { Text("Mở file nghe") }
    }
}

@OptIn(ExperimentalLayoutApi::class, ExperimentalFoundationApi::class)
@Composable
fun N4PaperPractice(exam: PaperExam, mode: String, review: JsonObject?, modifier: Modifier, onExit: () -> Unit) {
    val content = rememberData(null, "data/n4QuestionContent.json") { e: JsonElement -> e.obj() } ?: return
    N4PaperBody(exam, mode, review, content, modifier, onExit)
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun N4PaperBody(exam: PaperExam, mode: String, review: JsonObject?, content: JsonObject, modifier: Modifier, onExit: () -> Unit) {
    val context = LocalContext.current
    val uri = LocalUriHandler.current
    val api = LocalApi.current
    val explanations = remember(exam.id) { mutableStateOf<JsonObject?>(null) }
    val qs = remember(exam, mode) { paperQuestions(exam, mode) }
    val sections = remember(exam, mode) { paperSections(exam, mode) }
    var attempt by remember(exam.id, mode, review?.str("id")) {
        mutableStateOf(review?.let { r ->
            PaperAttempt(r["sourcePaper"].obj()?.str("attemptId").orEmpty().ifEmpty { r.str("id") },
                r["userAnswers"].obj().orEmpty().mapNotNull { (k, v) -> (v as? JsonPrimitive)?.content?.toIntOrNull()?.let { k to it + 1 } }.toMap(),
                maxOf(0, paperMinutes(exam, mode) * 60 - (r.int("timeSpentSeconds") ?: 0)), qs.firstOrNull()?.id, submitted = true, historySaved = true, hinted = emptyMap())
        } ?: readAttempt(context, exam, mode) ?: newAttempt(exam, mode))
    }
    var running by remember { mutableStateOf(false) }
    var confirmSubmit by remember { mutableStateOf(false) }
    var storageOk by remember { mutableStateOf(true) }
    var enlarged by remember { mutableStateOf<JsonObject?>(null) }
    var contextOpen by rememberSaveable { mutableStateOf(true) }
    val scroll = rememberScrollState()
    val index = maxOf(0, qs.indexOfFirst { it.id == attempt.questionId })
    val q = qs.getOrNull(index)
    val c = q?.let { content[it.id].obj() }
    val section = sections.firstOrNull { it.id == q?.section } ?: sections.firstOrNull()
    val grade = gradePaper(exam, attempt.answers, mode)
    val minutes = paperMinutes(exam, mode)
    val supplemental = if (q?.section == "choukai" && q.mondai == 4 && q.number == 2) exam.extraAudioUrl else null
    val audioUrl = supplemental ?: exam.audioUrl
    BackHandler(onBack = onExit)

    suspend fun loadExplanations() {
        if (explanations.value != null) return
        explanations.value = runCatching { Json.parseToJsonElement(api.send("GET", "/exam-explanations/${exam.id}.json")).obj() }.getOrNull() ?: JsonObject(emptyMap())
    }
    LaunchedEffect(attempt) { if (review == null) storageOk = writeAttempt(context, exam, mode, attempt) }
    LaunchedEffect(attempt.submitted) { if (attempt.submitted) loadExplanations() }
    LaunchedEffect(running, attempt.submitted) {
        if (!running || attempt.submitted || review != null) return@LaunchedEffect
        val deadline = System.currentTimeMillis() + attempt.remainingSeconds * 1000L
        while (true) {
            delay(1000)
            val left = maxOf(0, ((deadline - System.currentTimeMillis() + 999) / 1000).toInt())
            attempt = attempt.copy(remainingSeconds = left, submitted = attempt.submitted || left == 0)
            if (left == 0) { running = false; break }
        }
    }
    // First time a try is submitted: one history record (web saveExamAttempt).
    LaunchedEffect(attempt.submitted) {
        if (!attempt.submitted) return@LaunchedEffect
        running = false; confirmSubmit = false
        if (review != null || attempt.historySaved) return@LaunchedEffect
        scroll.animateScrollTo(0)
        if (ExamHistory.read(context).none { it["sourcePaper"].obj()?.str("attemptId") == attempt.id }) {
            val now = System.currentTimeMillis()
            ExamHistory.add(context, JsonObject(mapOf(
                "id" to JsonPrimitive("exam_hist_${now}_${(Math.random() * 1e7).toLong().toString(36)}"), "examId" to JsonPrimitive(exam.id),
                "examTitle" to JsonPrimitive(exam.title), "level" to JsonPrimitive("N4"), "date" to JsonPrimitive(now),
                "formattedDate" to JsonPrimitive(java.text.SimpleDateFormat("dd/MM/yyyy, HH:mm", java.util.Locale.US).format(java.util.Date(now))),
                "score" to JsonPrimitive(grade.correct), "totalQuestions" to JsonPrimitive(grade.total), "percentage" to JsonPrimitive(grade.percentage),
                "passed" to JsonPrimitive(grade.percentage >= 60), "sectionMode" to JsonPrimitive("Trắc nghiệm · ${PAPER_MODE_LABELS[mode]}"),
                "timeSpentSeconds" to JsonPrimitive(maxOf(0, minutes * 60 - attempt.remainingSeconds)),
                "userAnswers" to JsonObject(attempt.answers.mapValues { JsonPrimitive(it.value - 1) }),
                "sourcePaper" to JsonObject(mapOf("id" to JsonPrimitive(exam.id), "attemptId" to JsonPrimitive(attempt.id), "mode" to JsonPrimitive(mode))))))
        }
        attempt = attempt.copy(historySaved = true)
    }
    LaunchedEffect(attempt.questionId) { if (attempt.questionId != null) scroll.animateScrollTo(0) }

    if (q == null || c == null) {
        Column(modifier.padding(16.dp)) {
            TextButton(onExit) { Text("Quay lại kho đề") }
            Text("Chưa mở được nội dung câu hỏi.")
        }
        return
    }
    fun jump(id: String) { attempt = attempt.copy(questionId = id) }
    val chosen = attempt.answers[q.id]
    val hinted = attempt.hinted[q.id].orEmpty()
    val options = c.strs("options")
    val optionRuns = c["optionRuns"].arr().map { it.arr().mapNotNull { r -> r.obj() } }
    val ex = explanations.value?.get(q.id).obj()
    val scope = androidx.compose.runtime.rememberCoroutineScope()
    fun mmss(s: Int) = "%02d:%02d".format(s / 60, s % 60)
    val line = Poko.line

    Column(modifier.fillMaxSize().verticalScroll(scroll).padding(12.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        // Header
        Row(verticalAlignment = Alignment.CenterVertically) {
            OutlinedButton(onExit, shape = RoundedCornerShape(10.dp)) { Text("← Kho đề", fontWeight = FontWeight.Bold) }
            Spacer(Modifier.weight(1f))
            Text("🕒 ", fontSize = 15.sp)
            Text(mmss(attempt.remainingSeconds), fontWeight = FontWeight.ExtraBold, fontSize = 17.sp, modifier = Modifier.semantics { contentDescription = "Thời gian còn lại ${mmss(attempt.remainingSeconds)}" })
            if (!attempt.submitted) TextButton({ running = !running }) { Text(if (running) "⏸ Tạm dừng" else "▶ Tính giờ", fontWeight = FontWeight.Bold) }
        }
        Column {
            Text("N4 · TRẮC NGHIỆM TỪNG CÂU", color = Poko.muted, fontSize = 11.sp, fontWeight = FontWeight.Bold)
            Text(exam.title, fontSize = 20.sp, fontWeight = FontWeight.ExtraBold)
            Text("${grade.total} câu · " + when { review != null -> "Xem bài đã làm"; storageOk -> "Tiến độ được tự lưu trên máy này"; else -> "Máy chưa lưu được tiến độ" },
                color = Poko.muted, fontSize = 12.sp)
        }
        if (exam.audioUrl == null) Text("🎧 Bộ tài liệu này chưa có file nghe. Bài luyện hiện chấm phần từ vựng, ngữ pháp và đọc hiểu.", fontSize = 13.sp,
            modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(PaperAccent.copy(alpha = 0.15f)).padding(12.dp))
        if (attempt.submitted) Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(Poko.card).border(1.dp, line, RoundedCornerShape(16.dp)).padding(16.dp)) {
            Text("KẾT QUẢ THEO ĐÁP ÁN GỐC", color = Poko.muted, fontSize = 11.sp, fontWeight = FontWeight.Bold)
            Row(verticalAlignment = Alignment.Bottom) {
                Text("${grade.correct}", fontSize = 30.sp, fontWeight = FontWeight.ExtraBold)
                Text(" / ${grade.total} câu đúng", color = Poko.muted, modifier = Modifier.padding(bottom = 5.dp))
            }
            Text("${grade.percentage}% đúng · ${grade.wrong} câu sai · ${grade.unanswered} câu bỏ trống", fontSize = 13.sp)
            FlowRow(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                TextButton({ runCatching { uri.openUri("${BuildConfig.SITE}${exam.answerKeyUrl}#page=${exam.answerKeyPage}") } }) { Text("Bảng đáp án gốc ↗") }
                TextButton({ runCatching { uri.openUri(BuildConfig.SITE + exam.scriptUrl) } }) { Text("Lời thoại nghe ↗") }
                if (review == null) TextButton({ running = false; attempt = newAttempt(exam, mode) }) { Text("↺ Làm lại") }
            }
        }
        // Sections
        Row(Modifier.horizontalScroll(rememberScrollState()).semantics { contentDescription = "Phần của đề" }, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            sections.forEach { s ->
                val on = section?.id == s.id
                Row(Modifier.clip(RoundedCornerShape(10.dp)).background(if (on) PaperAccent else Poko.card).border(1.dp, if (on) PaperAccent else line, RoundedCornerShape(10.dp))
                    .clickable { jump(s.questions.first().id) }.padding(horizontal = 12.dp, vertical = 10.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text(s.title, fontSize = 13.sp, fontWeight = FontWeight.SemiBold, color = if (on) PaperInk else Poko.ink)
                    Text(" ${s.questions.size}", fontSize = 11.sp, color = if (on) PaperInk else Poko.muted)
                }
            }
        }
        // Question
        Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(Poko.card).border(1.dp, line, RoundedCornerShape(14.dp))) {
            Row(Modifier.fillMaxWidth().padding(15.dp), verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text("${section?.title} · Mondai ${q.mondai} · Số ${q.number} trong đề", color = Poko.muted, fontSize = 11.sp)
                    Row(verticalAlignment = Alignment.Bottom) {
                        Text("Câu ${index + 1}", fontSize = 25.sp, fontWeight = FontWeight.ExtraBold)
                        Text(" / ${qs.size}", fontSize = 14.sp, color = Poko.muted, modifier = Modifier.padding(bottom = 4.dp))
                    }
                }
                TextButton({ runCatching { uri.openUri("${BuildConfig.SITE}${exam.pdfUrl}#page=${c.int("sourcePage") ?: 1}") } },
                    modifier = Modifier.semantics { contentDescription = "Đối chiếu câu hỏi với đề gốc" }) { Text("↗ Đề gốc", color = Poko.muted, fontSize = 12.sp) }
            }
            Box(Modifier.fillMaxWidth().height(1.dp).background(line))
            Column(Modifier.padding(horizontal = 13.dp, vertical = 12.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                if (section?.id == "choukai" && audioUrl != null) Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).border(1.dp, line, RoundedCornerShape(12.dp)).padding(10.dp)) {
                    Text("🎧 " + if (supplemental != null) "Bài nghe bổ sung · Mondai 4, câu 2" else "Audio toàn đề", fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                    AudioBar(audioUrl)
                    if (supplemental == null) Text("Bài nghe phát liên tục theo thứ tự câu trong đề.", color = Poko.muted, fontSize = 12.sp)
                }
                val ctx = c["contextBlocks"].arr().mapNotNull { it.obj() }
                if (ctx.isNotEmpty()) Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).border(1.dp, line, RoundedCornerShape(12.dp))) {
                    Text((if (contextOpen) "▾ " else "▸ ") + "Đoạn văn / thông tin dùng cho câu hỏi", fontSize = 13.sp, fontWeight = FontWeight.SemiBold,
                        modifier = Modifier.fillMaxWidth().clickable { contextOpen = !contextOpen }.padding(14.dp))
                    if (contextOpen) Box(Modifier.padding(start = 8.dp, end = 8.dp, bottom = 12.dp).heightIn(max = 480.dp).verticalScroll(rememberScrollState())) {
                        RichBlocks(ctx, 17.sp, { "Hình / bảng cho đoạn đọc, phần ${it + 1}" }) { enlarged = it }
                    }
                }
                RichBlocks(c["promptBlocks"].arr().mapNotNull { it.obj() }, 18.sp, { if (it > 0) "Hình minh họa cho câu hỏi (phần ${it + 1})" else "Hình minh họa cho câu hỏi" }) { enlarged = it }
                if (!attempt.submitted && canHint(options.size, hinted)) Box(Modifier.clip(RoundedCornerShape(10.dp)).background(PaperAccent.copy(alpha = 0.1f))
                    .border(1.dp, PaperAccent, RoundedCornerShape(10.dp))) {
                    HintButton("Gợi ý: loại 2 đáp án sai") {
                        val gone = hintEliminate(q.optionCount, q.correctOption - 1, hinted)
                        val answers = attempt.answers.toMutableMap()
                        if (answers[q.id]?.let { it - 1 in gone } == true) answers.remove(q.id)
                        attempt = attempt.copy(answers = answers, hinted = attempt.hinted + (q.id to gone))
                        scope.launch { loadExplanations() }
                    }
                }
                if (!attempt.submitted) HintNote(hinted, ex?.strs("o"))
                Text("Chọn một đáp án", color = Poko.muted, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                options.forEachIndexed { i, option ->
                    val n = i + 1
                    val gone = !attempt.submitted && i in hinted
                    val correct = attempt.submitted && n == q.correctOption
                    val wrong = attempt.submitted && chosen == n && !correct
                    val selected = chosen == n
                    val bg = when { correct -> Color(0xFF42AF80).copy(alpha = 0.13f); wrong -> Color(0xFFD76B65).copy(alpha = 0.13f); selected -> PaperAccent.copy(alpha = 0.13f); else -> Color.Transparent }
                    val border = when { correct -> Color(0xFF42AF80); wrong -> Color(0xFFD76B65); selected -> PaperAccent; else -> line }
                    Row(Modifier.fillMaxWidth().heightIn(min = 60.dp).alpha(if (gone) 0.38f else 1f).clip(RoundedCornerShape(13.dp)).background(bg)
                        .border(if (selected && !attempt.submitted) 2.dp else 1.dp, border, RoundedCornerShape(13.dp))
                        .clickable(enabled = !attempt.submitted && !gone) { attempt = attempt.copy(answers = attempt.answers + (q.id to n)) }
                        .semantics(mergeDescendants = true) { contentDescription = "Đáp án $n: $option" }.padding(12.dp),
                        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(11.dp)) {
                        Text("$n", fontSize = 13.sp, fontWeight = FontWeight.Bold, textAlign = TextAlign.Center, color = if (selected) PaperInk else Poko.ink,
                            modifier = Modifier.size(31.dp).clip(CircleShape).background(if (selected) PaperAccent else Color.Transparent)
                                .border(1.dp, if (selected) PaperAccent else line, CircleShape).padding(top = 6.dp))
                        Box(Modifier.weight(1f)) {
                            val runs = optionRuns.getOrNull(i).orEmpty()
                            if (runs.isNotEmpty()) RichRuns(runs, 17.sp) else Text(option, fontSize = 17.sp, lineHeight = 30.sp,
                                textDecoration = if (gone) TextDecoration.LineThrough else null,
                                style = if (q.section == "choukai" || (c["visualChoices"] as? JsonPrimitive)?.booleanOrNull == true) TextStyle.Default else TextStyle(localeList = JaLocale))
                        }
                        if (correct) Text("✓", color = Color(0xFF299568), fontSize = 20.sp, fontWeight = FontWeight.Bold, modifier = Modifier.semantics { contentDescription = "Đáp án đúng" })
                        if (wrong) Text("✕", color = Color(0xFFC15550), fontSize = 20.sp, fontWeight = FontWeight.Bold, modifier = Modifier.semantics { contentDescription = "Đáp án sai" })
                    }
                }
                if (attempt.submitted && ex != null) Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).border(1.dp, line, RoundedCornerShape(12.dp)).padding(14.dp)) {
                    Text(ex.str("e"), fontWeight = FontWeight.SemiBold, fontSize = 14.sp, lineHeight = 25.sp)
                    ex.strs("o").forEachIndexed { k, t ->
                        val ok = k + 1 == q.correctOption
                        Text("${k + 1}. ${if (ok) "✔ " else "✘ "}$t", fontSize = 14.sp, lineHeight = 25.sp, color = if (ok) Color(0xFF299568) else Poko.muted,
                            fontWeight = if (ok) FontWeight.SemiBold else FontWeight.Normal)
                    }
                }
                if (attempt.submitted) Text((if (chosen == null) "Bạn chưa trả lời câu này." else if (chosen == q.correctOption) "Bạn trả lời đúng." else "Bạn chọn đáp án $chosen.") +
                    " Đáp án đúng: ${q.correctOption}. ${options.getOrNull(q.correctOption - 1).orEmpty()}", fontSize = 14.sp, lineHeight = 25.sp,
                    modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(PaperAccent.copy(alpha = 0.1f)).border(1.dp, line, RoundedCornerShape(12.dp)).padding(16.dp))
            }
            Box(Modifier.fillMaxWidth().height(1.dp).background(line))
            Row(Modifier.fillMaxWidth().padding(13.dp), verticalAlignment = Alignment.CenterVertically) {
                OutlinedButton({ jump(qs[index - 1].id) }, enabled = index > 0, shape = RoundedCornerShape(10.dp)) { Text("‹ Câu trước") }
                Text("${index + 1} / ${qs.size}", color = Poko.muted, fontSize = 12.sp, textAlign = TextAlign.Center, modifier = Modifier.weight(1f))
                when {
                    index < qs.size - 1 -> Button({ jump(qs[index + 1].id) }, shape = RoundedCornerShape(10.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = PaperAccent, contentColor = PaperInk)) { Text("Câu tiếp ›") }
                    !attempt.submitted -> Button({ confirmSubmit = true }, shape = RoundedCornerShape(10.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = PaperAccent, contentColor = PaperInk)) { Text("Nộp bài ✓") }
                    else -> OutlinedButton(onExit, shape = RoundedCornerShape(10.dp)) { Text("Kho đề ›") }
                }
            }
        }
        // Palette
        Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(Poko.card).border(1.dp, line, RoundedCornerShape(14.dp)).padding(15.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("Tiến độ làm bài", fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
                Text("${grade.answered}/${grade.total} đã chọn", color = Poko.muted, fontSize = 12.sp)
            }
            LinearProgressIndicator({ grade.answered / maxOf(1, grade.total).toFloat() }, color = PaperAccent, trackColor = Poko.cream, modifier = Modifier.fillMaxWidth())
            sections.forEach { s ->
                Text(s.title, color = Poko.muted, fontSize = 12.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(top = 6.dp))
                FlowRow(horizontalArrangement = Arrangement.spacedBy(9.dp), verticalArrangement = Arrangement.spacedBy(9.dp)) {
                    qs.filter { it.section == s.id }.forEach { pq ->
                        val n = qs.indexOf(pq) + 1
                        val a = attempt.answers[pq.id]
                        val (bg, bd, ink) = when {
                            attempt.submitted && a != null && a == pq.correctOption -> Triple(OkBg, OkLine, OkInk)
                            attempt.submitted && a != null -> Triple(BadBg, BadLine, BadInk)
                            a != null -> Triple(PaperAccent.copy(alpha = 0.18f), PaperAccent, Poko.ink)
                            else -> Triple(Color.Transparent, line, Poko.ink)
                        }
                        Text("$n", fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = ink, textAlign = TextAlign.Center,
                            modifier = Modifier.width(42.dp).heightIn(min = 44.dp)
                                .then(if (pq.id == q.id) Modifier.border(2.dp, Poko.ink, RoundedCornerShape(11.dp)).padding(2.dp) else Modifier)
                                .clip(RoundedCornerShape(9.dp)).background(bg).border(1.dp, bd, RoundedCornerShape(9.dp)).clickable { jump(pq.id) }
                                .semantics { contentDescription = "Câu $n, " + when { a == null -> "chưa trả lời"; attempt.submitted -> if (a == pq.correctOption) "đúng" else "sai"; else -> "đã chọn đáp án" } }
                                .padding(top = 12.dp))
                    }
                }
            }
            Text("Chọn số câu để xem hoặc sửa đáp án.", color = Poko.muted, fontSize = 11.sp)
            if (!attempt.submitted) Button({ confirmSubmit = true }, modifier = Modifier.fillMaxWidth().heightIn(min = 44.dp), shape = RoundedCornerShape(10.dp),
                colors = ButtonDefaults.buttonColors(containerColor = PaperAccent, contentColor = PaperInk)) { Text("Nộp bài · Chấm điểm", fontWeight = FontWeight.Bold) }
        }
    }
    if (confirmSubmit) AlertDialog({ confirmSubmit = false },
        title = { Text("Nộp bài để xem kết quả?") },
        text = { Text(if (grade.unanswered > 0) "Bạn còn ${grade.unanswered} câu chưa chọn đáp án." else "Bạn đã chọn đáp án cho toàn bộ câu hỏi.") },
        confirmButton = { Button({ attempt = attempt.copy(submitted = true) }, colors = ButtonDefaults.buttonColors(containerColor = PaperAccent, contentColor = PaperInk)) { Text("Nộp bài") } },
        dismissButton = { TextButton({ confirmSubmit = false }) { Text("Làm tiếp") } })
    enlarged?.let { im ->
        var zoom by remember(im) { mutableFloatStateOf(1f) }
        Dialog({ enlarged = null }, DialogProperties(usePlatformDefaultWidth = false)) {
            Column(Modifier.fillMaxWidth(0.95f).clip(RoundedCornerShape(16.dp)).background(Poko.card).semantics { contentDescription = "Phóng to nội dung đề" }) {
                Row(Modifier.fillMaxWidth().padding(9.dp), horizontalArrangement = Arrangement.End, verticalAlignment = Alignment.CenterVertically) {
                    TextButton({ zoom = maxOf(0.75f, zoom - 0.25f) }, enabled = zoom > 0.75f) { Text("－", modifier = Modifier.semantics { contentDescription = "Thu nhỏ" }) }
                    Text("${Math.round(zoom * 100)}%", fontSize = 12.sp)
                    TextButton({ zoom = minOf(3f, zoom + 0.25f) }, enabled = zoom < 3f) { Text("＋", modifier = Modifier.semantics { contentDescription = "Phóng to" }) }
                    TextButton({ enlarged = null }) { Text("✕", modifier = Modifier.semantics { contentDescription = "Đóng ảnh" }) }
                }
                Box(Modifier.fillMaxWidth().heightIn(max = 600.dp).background(Color(0xFFE8E8E5)).verticalScroll(rememberScrollState())
                    .horizontalScroll(rememberScrollState()).padding(18.dp)) {
                    AsyncImage(BuildConfig.SITE + im.str("url"), "Nội dung câu hỏi phóng to từ bản đề gốc", contentScale = ContentScale.FillWidth,
                        modifier = Modifier.width(((im.int("width") ?: 600) / 1.5f * zoom).dp).background(Color.White))
                }
            }
        }
    }
}


package app.nihongo.study.nativeapp

import android.content.Context
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.foundation.layout.widthIn
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.draw.drawBehind
import android.media.AudioAttributes
import android.media.MediaPlayer
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.ui.focus.onFocusChanged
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
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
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
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.runtime.produceState
import androidx.compose.foundation.layout.wrapContentHeight
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.heightIn
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.selected
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.Spacer
import androidx.compose.material3.Icon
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

data class Exam(val id: String, val title: String, val level: String, val category: String, val minutes: Int, val questions: List<ExamQ>,
    val session: String = "", val year: String = "", val fixed: Boolean = false)

internal fun parseExams(e: JsonElement) = e.arr().mapNotNull { it.obj() }.map { o ->
    Exam(o.str("id"), o.str("title"), o.str("level"), o.str("category"), o.int("durationMinutes") ?: 60,
        o["questions"].arr().mapNotNull { it.obj() }.map { q ->
            ExamQ(q.str("id"), q.str("question"), q.str("hint"), q.strs("options"), q.int("correctIndex") ?: 0, q.str("section"),
                q.str("explanation"), q.strs("optionExplanations"),
                q.str("audioUrl").ifEmpty { q.str("audioTrack").takeIf { it.isNotEmpty() }?.let { "/audio/$it" }.orEmpty() }.ifEmpty { null },
                q.str("audioScript"), q.str("imageUrl").ifEmpty { null },
                q.str("readingPassage").ifEmpty { q.str("contextPassage") }, q.str("paperHeading"), q.int("paperNo"))
        }, o.str("session"), o.str("year"), o.str("durationMode") == "fixed")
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

private val SECTION_SHORT = listOf("ALL" to "Toàn bộ đề", "moji-goi" to "Từ vựng (Moji-Goi)", "bunpou" to "Ngữ pháp (Bunpou)",
    "dokkai" to "Đọc hiểu (Dokkai)", "choukai" to "Nghe hiểu (Choukai)")
private val StudyAccent = Color(0xFFFBAD92)

private data class Run(val exam: Exam, val section: String, val resume: JsonObject? = null)

@OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)
@Composable
fun ExamScreen(modifier: Modifier) {
    // Web: /jlpt sits behind VipGate("Đề thi JLPT").
    if (!LocalProfile.current.vip) { VipOnly("Đề thi JLPT dành cho VIP", "Nâng cấp VIP để luyện đề thi JLPT thật, chấm điểm và xem giải thích.", modifier); return }
    val bundled = rememberData(null, "data/exams.json", ::parseExams)
    val custom = rememberData("/api/custom-exams", null, ::parseExams)
    val papers = rememberData(null, "data/n4PaperExams.json", ::parsePapers).orEmpty()
    val context = LocalContext.current
    val examPrefs = remember { context.getSharedPreferences("exam", Context.MODE_PRIVATE) }
    // Web localStorage jlpt_ai_exams: exams the AI wrote for this learner earlier, listed with the rest.
    val aiExams = remember { parseExams(runCatching { Json.parseToJsonElement(examPrefs.getString("ai", "[]")!!) }.getOrDefault(JsonArray(emptyList()))) }
    val all = remember(bundled, custom, aiExams) { aiExams + bundled.orEmpty() + custom.orEmpty() }
    val profile = LocalProfile.current
    var level by rememberSaveable { mutableStateOf("ALL") }
    var category by rememberSaveable { mutableStateOf("ALL") }
    var query by rememberSaveable { mutableStateOf("") }
    var mode by rememberSaveable { mutableStateOf("ALL") }
    var running by remember { mutableStateOf<Run?>(null) }
    var paperRun by remember { mutableStateOf<Triple<PaperExam, String, JsonObject?>?>(null) }
    var showHistory by rememberSaveable { mutableStateOf(false) }
    var srsOn by remember { mutableStateOf(examPrefs.getBoolean("srsAuto", true)) }
    var tick by remember { mutableStateOf(0) } // re-reads saved progress after a try

    running?.let { r ->
        BackHandler { running = null; tick++ }
        androidx.compose.runtime.key(r) { ExamPlayer(r.exam, r.section, true, modifier, r.resume, onRestart = { sec -> running = Run(r.exam, sec) }) { running = null; tick++ } }
        return
    }
    paperRun?.let { (paper, m, review) ->
        N4PaperPractice(paper, m, review, modifier) { paperRun = null; tick++ }
        return
    }
    fun start(e: Exam, m: String) { running = Run(pickBatch(e), m) }
    fun resume(e: Exam, m: String) {
        val saved = ExamProgress.get(context, e.id, m) ?: return
        running = Run(pickBatch(e, saved["ids"].arr().mapNotNull { (it as? JsonPrimitive)?.content }), m, saved)
    }
    val q = query.trim().lowercase()
    val filtered = all.filter { e -> (level == "ALL" || e.level == level) && (category == "ALL" || e.category.ifEmpty { "official_past" } == category) &&
        (q.isEmpty() || q in e.title.lowercase() || q in e.session.lowercase()) }
    val visiblePapers = filterPapers(papers, level, category, query)
    val visibleExams = filtered.filter { e -> visiblePapers.none { it.linkedInteractiveId == e.id } }
    val history = profile.list("dailyTestResults")
    val srsDue = remember(all, running, srsOn, tick) {
        if (!srsOn) null else runCatching { Json.parseToJsonElement(examPrefs.getString("srs", "{}")!!).obj() }.getOrNull()
            ?.let { ExamSrs.due(it, all, profile.user.str("targetLevel").ifEmpty { "N4" }) }
    }
    val line = Poko.line
    LazyColumn(modifier.fillMaxSize(), contentPadding = PaddingValues(12.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        item {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("${if (level == "ALL") "Mọi cấp" else level} · ${visibleExams.size + visiblePapers.size} đề · ${history.size} lượt làm",
                    color = Poko.muted, fontSize = 12.sp, modifier = Modifier.weight(1f))
                // web SrsSwitch: one switch shared with Từ vựng and Luyện tập, on by default.
                Row(Modifier.clip(RoundedCornerShape(20.dp)).border(1.dp, if (srsOn) Poko.accent else line, RoundedCornerShape(20.dp))
                    .background(if (srsOn) Poko.accent.copy(alpha = 0.12f) else Color.Transparent)
                    .clickable { srsOn = !srsOn; examPrefs.edit().putBoolean("srsAuto", srsOn).apply() }
                    .semantics { contentDescription = if (srsOn) "SRS tự động đang bật: tự ôn từ đến hạn" else "SRS tự động đang tắt" }
                    .padding(start = 12.dp, end = 4.dp, top = 4.dp, bottom = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text("🔁 SRS ", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = if (srsOn) Poko.accent else Poko.muted, modifier = Modifier.padding(end = 4.dp))
                    WebSwitch(srsOn, Poko.accent, Poko.soft, height = 24.dp)
                }
                TextButton({ showHistory = true }) { Text("🕘 Lịch sử", fontSize = 12.sp) }
            }
            srsDue?.let { r ->
                Row(Modifier.fillMaxWidth().padding(top = 8.dp).clip(RoundedCornerShape(14.dp)).background(StudyAccent.copy(alpha = 0.15f))
                    .border(1.dp, StudyAccent, RoundedCornerShape(14.dp)).clickable { running = Run(r, "ALL") }.padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text("${r.questions.size} câu đến hạn ôn hôm nay", fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
                    Text("Ôn SRS ngay", color = Poko.accent, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                }
            }
            Row(Modifier.padding(top = 8.dp).clip(RoundedCornerShape(20.dp)).border(1.dp, StudyAccent, RoundedCornerShape(20.dp)).padding(horizontal = 14.dp, vertical = 8.dp),
                verticalAlignment = Alignment.CenterVertically) {
                Text("📖 ", fontSize = 14.sp); Text("Kho đề luyện", fontWeight = FontWeight.Bold, fontSize = 13.sp)
            }
            FlowRow(Modifier.padding(top = 8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text("Luyện theo:", color = Poko.muted, fontSize = 12.sp, modifier = Modifier.align(Alignment.CenterVertically))
                SECTION_SHORT.forEach { (k, label) -> StudyChip(label, mode == k, skill = true) { mode = k } }
            }
        }
        item {
            Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(20.dp)).background(Poko.card).border(1.dp, line, RoundedCornerShape(20.dp)).padding(14.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp)) {
                // web .study-search: canvas field, 46dp, radius 14, line border (accent while typing).
                var focused by remember { mutableStateOf(false) }
                Row(Modifier.fillMaxWidth().heightIn(min = 46.dp).clip(RoundedCornerShape(14.dp)).background(Poko.cream)
                    .border(1.dp, if (focused) StudyAccent else line, RoundedCornerShape(14.dp)).padding(horizontal = 14.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text("🔍", fontSize = 14.sp, color = Poko.muted, modifier = Modifier.padding(end = 10.dp))
                    androidx.compose.foundation.text.BasicTextField(query, { query = it.take(100) }, singleLine = true,
                        textStyle = androidx.compose.ui.text.TextStyle(fontSize = 14.sp, color = Poko.ink), cursorBrush = androidx.compose.ui.graphics.SolidColor(Poko.ink),
                        modifier = Modifier.weight(1f).onFocusChanged { focused = it.isFocused }.semantics { contentDescription = "Tìm đề thi" },
                        decorationBox = { inner -> Box { if (query.isEmpty()) Text("Tìm đề theo tên, năm, kỳ thi…", fontSize = 14.sp, color = Poko.muted); inner() } })
                    if (query.isNotEmpty()) Text("✕", color = Poko.muted, modifier = Modifier.clip(CircleShape).clickable { query = "" }.semantics { contentDescription = "Xóa tìm kiếm" }.padding(6.dp))
                }
                LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.semantics { contentDescription = "Trình độ" }) {
                    items(listOf("ALL", "N5", "N4", "N3", "N2", "N1")) { l -> StudyChip(if (l == "ALL") "Mọi cấp" else l, level == l) { level = l } }
                }
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.semantics { contentDescription = "Loại đề" }) {
                    listOf("ALL" to "Tất cả", "official_past" to "Đề có sẵn", "mock_daily" to "Thi thử").forEach { (k, label) ->
                        StudyChip(label, category == k) { category = k }
                    }
                }
            }
        }
        if (visiblePapers.isNotEmpty()) {
            item {
                Text("Đề N4 theo năm", fontSize = 18.sp, fontWeight = FontWeight.Bold)
                Text("Làm trắc nghiệm từng câu · ${visiblePapers.size} bộ tài liệu", color = Poko.muted, fontSize = 12.sp)
                Text("Có hình, đoạn văn và đáp án từng câu", color = Poko.accent, fontSize = 11.sp, fontWeight = FontWeight.Bold, modifier = Modifier.padding(top = 4.dp)
                    .clip(RoundedCornerShape(8.dp)).background(StudyAccent.copy(alpha = 0.12f)).padding(horizontal = 8.dp, vertical = 3.dp))
            }
            items(visiblePapers, key = { "p-" + it.id }) { paper ->
                val n = paperQuestions(paper, mode).size
                val saved = remember(paper.id, mode, tick) { readAttempt(context, paper, mode) }
                val linked = all.firstOrNull { it.id == paper.linkedInteractiveId }
                ExamCard("N4", paper.title, listOf("📄 $n câu · ${paperMinutes(paper, mode)} phút", if (paper.audioUrl != null) "🎧 Có file nghe" else "🎧 Chưa có file nghe")) {
                    // Web order: the linked button is first (outlined), so the main one is a plain outlined button too.
                    if (linked != null) ExamAction("Đề mẫu có giải thích", first = false, height = 40) { start(linked, mode) }
                    ExamAction(saved?.let { if (it.submitted) "Xem bài đã làm" else "Tiếp tục" } ?: "Làm bài trắc nghiệm", first = linked == null, enabled = n > 0, height = 40) {
                        paperRun = Triple(paper, mode, null) }
                }
            }
        }
        if (visibleExams.isEmpty() && visiblePapers.isEmpty()) item {
            Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(Poko.card).padding(24.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                Icon(Lucide.BookOpen, null, tint = Poko.brand.copy(alpha = 0.6f), modifier = Modifier.size(32.dp))
                Text("Không tìm thấy đề thi phù hợp", fontWeight = FontWeight.Bold, fontSize = 13.sp)
                Text(if (level != "ALL" && all.none { it.level == level }) "Hiện chưa có đề $level." else "Thử chọn trình độ khác hoặc tìm kiếm với từ khóa khác.",
                    color = Poko.muted, fontSize = 12.sp, textAlign = androidx.compose.ui.text.style.TextAlign.Center)
                if (level != "ALL" || query.isNotEmpty() || category != "ALL") Text("Xem tất cả đề", fontSize = 12.sp, fontWeight = FontWeight.Bold, modifier = Modifier.padding(top = 12.dp)
                    .clip(RoundedCornerShape(8.dp)).border(1.dp, Poko.line, RoundedCornerShape(8.dp)).clickable(role = Role.Button) { level = "ALL"; query = ""; category = "ALL" }.padding(12.dp, 6.dp))
            }
        }
        items(visibleExams, key = { it.id }) { e ->
            val qs = if (mode == "ALL") e.questions else e.questions.filter { it.section == mode }
            val saved = remember(e.id, mode, tick) { ExamProgress.get(context, e.id, mode) }
            val spec = if (e.category == "ai_generated") "Đề do AI soạn" else e.session.ifEmpty { if (e.year.isNotEmpty()) "Năm ${e.year}" else "Đề luyện tập" }
            ExamCard(e.level, e.title, listOf(spec, "📄 ${pickBatch(e.copy(questions = qs)).questions.size} câu")) {
                if (saved != null) ExamAction("Tiếp tục") { resume(e, mode) }
                else ExamAction("Luyện", enabled = qs.isNotEmpty()) { start(e, mode) }
            }
        }
        if (level == "ALL" || level == "N4") item { JlptN4Resources("exam", category, query) }
    }
    if (showHistory) ExamHistoryDialog(onClose = { showHistory = false }) { rec ->
        val src = rec["sourcePaper"].obj()
        papers.firstOrNull { it.id == src?.str("id") }?.let { paperRun = Triple(it, src?.str("mode")?.ifEmpty { "ALL" } ?: "ALL", rec) }
        showHistory = false
    }
}

/** web .study-exam-card: level tag, title, spec line and the action buttons. */
@Composable
internal fun ExamCard(level: String, title: String, spec: List<String>, actions: @Composable androidx.compose.foundation.layout.RowScope.() -> Unit) {
    // Web .study-exam .study-exam-card on phones: a 5px level stripe, level pill + title/spec on one row, actions full width below.
    val lv = LEVEL_HUE[level] ?: StudyAccent
    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(Poko.card).border(1.dp, Poko.line, RoundedCornerShape(12.dp))
        .drawBehind { drawRect(lv, size = androidx.compose.ui.geometry.Size(5.dp.toPx(), size.height)) }.padding(start = 17.dp, top = 10.dp, end = 12.dp, bottom = 10.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            Text(level, color = Color(0xFF1D1613), fontSize = 15.sp, fontWeight = FontWeight.Black, letterSpacing = 0.6.sp, textAlign = TextAlign.Center,
                modifier = Modifier.widthIn(min = 40.dp).clip(RoundedCornerShape(8.dp)).background(lv).padding(horizontal = 12.dp, vertical = 4.dp))
            Column(Modifier.weight(1f)) {
                Text(title, fontSize = 14.sp, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) { spec.forEach { Text(it, color = Poko.muted, fontSize = 11.sp) } }
            }
        }
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically, content = actions)
    }
}

/** .study-exam-actions button: the first one is ink with canvas text and takes the row; the rest are outlined. */
@Composable
internal fun androidx.compose.foundation.layout.RowScope.ExamAction(label: String, first: Boolean = true, enabled: Boolean = true, height: Int = 32, onClick: () -> Unit) =
    Text(label, color = if (first) Poko.cream else Poko.ink, fontSize = 12.sp, fontWeight = if (first) FontWeight.ExtraBold else FontWeight.Normal, textAlign = TextAlign.Center,
        maxLines = 1, softWrap = false, modifier = (if (first) Modifier.weight(1f) else Modifier.weight(1f, fill = false)).heightIn(min = height.dp).alpha(if (enabled) 1f else 0.4f)
            .clip(RoundedCornerShape(12.dp)).background(if (first) Poko.ink else Color.Transparent).border(1.dp, if (first) Poko.ink else Poko.line, RoundedCornerShape(12.dp))
            .clickable(enabled = enabled, role = Role.Button, onClick = onClick).wrapContentHeight().padding(horizontal = 12.dp))

private val LEVEL_HUE = mapOf("N5" to Color(0xFF7BDDC4), "N4" to Color(0xFF7CC4FA), "N3" to Color(0xFFFBC66A), "N2" to Color(0xFFFBAD92), "N1" to Color(0xFFD49CF5))

/** web ExamHistoryModal: saved tries grouped by day; open one to see it again, delete with undo. No PDF on Android (see WEB_PARITY.md). */
@Composable
private fun ExamHistoryDialog(onClose: () -> Unit, onOpen: (JsonObject) -> Unit) {
    val context = LocalContext.current
    var list by remember { mutableStateOf(ExamHistory.read(context)) }
    var undo by remember { mutableStateOf<JsonObject?>(null) }
    androidx.compose.ui.window.Dialog(onClose, androidx.compose.ui.window.DialogProperties(usePlatformDefaultWidth = false)) {
        Column(Modifier.fillMaxWidth(0.95f).fillMaxSize(0.9f).clip(RoundedCornerShape(16.dp)).background(Poko.card).semantics { contentDescription = "Lịch sử bài thi" }) {
            // Web header bg-slate-900 text-amber-50, as the site theme repaints it (soft, accent).
            Row(Modifier.fillMaxWidth().background(Poko.soft).padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text("🕘 Lịch Sử Làm Bài & Các Phiên Bản Lưu", color = Poko.accent, fontWeight = FontWeight.Bold, fontSize = 17.sp)
                    Text("Tự động lưu theo ngày • Mở xem lại bất kỳ lúc nào", color = Poko.muted, fontSize = 12.sp)
                }
                TextButton(onClose) { Text("✕", color = Poko.muted, modifier = Modifier.semantics { contentDescription = "Đóng" }) }
            }
            LazyColumn(Modifier.weight(1f), contentPadding = PaddingValues(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                if (list.isEmpty()) item {
                    Column(Modifier.fillMaxWidth().padding(vertical = 40.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                        Text("🕘", fontSize = 32.sp)
                        Text("Chưa có lịch sử làm bài nào", fontWeight = FontWeight.Bold, fontSize = 17.sp)
                        Text("Khi bạn hoàn thành bất kỳ đề thi JLPT nào, hệ thống sẽ tự động lưu lại phiên bản đầy đủ với toàn bộ câu trả lời, lời giải và điểm số theo từng ngày.",
                            color = Poko.muted, fontSize = 13.sp, textAlign = androidx.compose.ui.text.style.TextAlign.Center)
                    }
                }
                list.groupBy { ExamHistory.group(it.str("date").toLongOrNull()) }.forEach { (group, records) ->
                    item(key = "g-$group") {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text("📅 $group", fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
                            Text("${records.size} phiên bản", fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = Poko.muted)
                        }
                    }
                    items(records, key = { it.str("id") }) { rec ->
                        val paper = rec["sourcePaper"].obj() != null
                        val passed = (rec["passed"] as? JsonPrimitive)?.content == "true"
                        val secs = rec.int("timeSpentSeconds") ?: 0
                        Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).border(1.dp, Poko.line, RoundedCornerShape(14.dp)).padding(12.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Text(rec.str("level"), fontSize = 12.sp, fontWeight = FontWeight.Bold, color = Poko.accent,
                                    modifier = Modifier.clip(RoundedCornerShape(4.dp)).background(androidx.compose.ui.graphics.lerp(Poko.card, Poko.accent, 0.12f)).padding(horizontal = 8.dp, vertical = 2.dp))
                                Spacer(Modifier.weight(1f))
                                Text(when { paper -> "✓ ĐÃ CHẤM"; passed -> "✓ ĐỖ (合格)"; else -> "! CHƯA ĐỖ" }, fontSize = 12.sp, fontWeight = FontWeight.Bold,
                                    color = when { paper -> Poko.ink; passed -> Poko.success; else -> Poko.error })
                            }
                            Text(rec.str("examTitle"), fontWeight = FontWeight.Bold, fontSize = 16.sp, maxLines = 2)
                            Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(8.dp)).background(Poko.cream).padding(8.dp)) {
                                listOf((if (paper) "Câu đúng" else "Điểm số") to "${rec.int("score")}/${rec.int("totalQuestions")}",
                                    "Tỷ lệ đúng" to "${rec.int("percentage")}%", "Thời gian" to "🕒 ${secs / 60}p${secs % 60}s").forEach { (k, v) ->
                                    Column(Modifier.weight(1f), horizontalAlignment = Alignment.CenterHorizontally) {
                                        Text(k, fontSize = 11.sp, color = Poko.muted)
                                        Text(v, fontWeight = FontWeight.Bold, color = if (k == "Tỷ lệ đúng") (if (passed) Poko.success else Poko.error) else Poko.ink)
                                    }
                                }
                            }
                            Text("🕒 Lưu lúc: ${rec.str("formattedDate")}", fontSize = 12.sp, color = Poko.muted)
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                Button({ onOpen(rec) }, Modifier.weight(1f), colors = ButtonDefaults.buttonColors(containerColor = Poko.soft, contentColor = Poko.ink)) {
                                    Text(if (paper) "👁 Xem bài trên đề gốc" else "👁 Mở xem lại", fontSize = 12.sp)
                                }
                                OutlinedButton({ ExamHistory.delete(context, rec.str("id")); list = ExamHistory.read(context); undo = rec }) {
                                    Text("🗑", modifier = Modifier.semantics { contentDescription = "Xóa bản lưu này" })
                                }
                            }
                        }
                    }
                }
            }
            undo?.let { rec ->
                Row(Modifier.fillMaxWidth().background(Poko.ink).padding(horizontal = 14.dp, vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text("Đã xóa bản lưu bài thi", color = Poko.cream, fontSize = 13.sp, modifier = Modifier.weight(1f))
                    TextButton({ ExamHistory.restore(context, rec); list = ExamHistory.read(context); undo = null }) { Text("Hoàn tác", color = StudyAccent) }
                }
            }
            Row(Modifier.fillMaxWidth().background(Poko.cream).padding(horizontal = 16.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                Text("Tổng số phiên bản đã lưu: ", fontSize = 12.sp, color = Poko.muted)
                Text("${list.size}", fontSize = 12.sp, fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
                Button(onClose, colors = ButtonDefaults.buttonColors(containerColor = Poko.soft, contentColor = Poko.ink)) { Text("Đóng", fontWeight = FontWeight.Bold) }
            }
        }
    }
}

/** Web getSectionStandardDuration: JLPT minutes for one section by level. */
internal fun examSectionMinutes(section: String, level: String): Int {
    val i = listOf("N5", "N4", "N3", "N2").indexOf(level.uppercase()).let { if (it < 0) 4 else it }
    return when (section) {
        "moji-goi" -> listOf(25, 25, 30, 30, 25); "bunpou" -> listOf(25, 30, 30, 35, 40)
        "dokkai" -> listOf(25, 30, 40, 50, 60); "choukai" -> listOf(30, 35, 40, 50, 60)
        else -> listOf(105, 115, 140, 155, 170)
    }[i]
}

/** Web getPartsByLevel: the timed parts of a whole JLPT exam (sections, minutes). Unknown levels count as N4, like the web. */
internal fun examParts(level: String): List<Pair<Set<String>, Int>> = when (level.uppercase()) {
    "N1" -> listOf(setOf("moji-goi", "bunpou", "dokkai") to 110, setOf("choukai") to 60)
    "N2" -> listOf(setOf("moji-goi", "bunpou", "dokkai") to 105, setOf("choukai") to 50)
    "N3" -> listOf(setOf("moji-goi") to 30, setOf("bunpou", "dokkai") to 70, setOf("choukai") to 40)
    "N5" -> listOf(setOf("moji-goi") to 25, setOf("bunpou", "dokkai") to 50, setOf("choukai") to 30)
    else -> listOf(setOf("moji-goi") to 25, setOf("bunpou", "dokkai") to 55, setOf("choukai") to 35)
}

/** Plays one exam part: practice (answer shown at once) or timed test (results at the end). */
@Composable
internal fun ExamPlayer(exam: Exam, section: String, timed: Boolean, modifier: Modifier, resume: JsonObject? = null, onRestart: ((String) -> Unit)? = null, onExit: () -> Unit) {
    val qs = remember(exam, section) { if (section == "ALL") exam.questions else exam.questions.filter { it.section == section } }
    val answers = remember { mutableStateMapOf<String, Int>().apply { resume?.get("answers").obj()?.forEach { (k, v) -> (v as? JsonPrimitive)?.content?.toIntOrNull()?.let { put(k, it) } } } }
    var index by rememberSaveable { mutableIntStateOf(resume?.int("index") ?: 0) }
    val eliminated = remember { mutableStateMapOf<String, List<Int>>() }
    val uiPrefs = LocalContext.current.getSharedPreferences("exam", Context.MODE_PRIVATE)
    // web "Hiện đáp án" (localStorage exam-instant, off by default): show right/wrong as soon as an option is picked.
    var instant by remember { mutableStateOf(uiPrefs.getBoolean("instant", false)) }
    var submitted by rememberSaveable { mutableStateOf(false) }
    // Web DailyExamQuiz timing: an authored shortened test (fixed) counts down once (a part gets its share); one section gets the JLPT
    // standard minutes for it; a whole exam runs one clock per JLPT part (the part of the question on screen counts down).
    val parts = remember(exam, section) {
        when {
            exam.fixed -> listOf(qs.map { it.section }.toSet() to if (section == "ALL") exam.minutes * 60L
                else Math.ceil(exam.minutes * 60.0 * qs.size / exam.questions.size.coerceAtLeast(1)).toLong())
            section != "ALL" -> listOf(setOf(section) to examSectionMinutes(section, exam.level) * 60L)
            else -> examParts(exam.level).map { (sections, min) -> sections to min * 60L }
        }
    }
    val partLeft = remember(parts) { androidx.compose.runtime.mutableStateListOf<Long>().apply { addAll(parts.map { it.second }) } }
    val part = parts.indexOfFirst { qs.getOrNull(index)?.section in it.first }.coerceAtLeast(0)
    val left = partLeft.getOrElse(part) { 0L }
    val onPart by androidx.compose.runtime.rememberUpdatedState(part)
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
        // web: SRS tự động is a switch (on by default).
        if (prefs.getBoolean("srsAuto", true)) prefs.edit().putString("srs", ExamSrs.update(srs, exam, qs, answers).toString()).apply()
        ExamProgress.clear(context, exam.id, section)
    }
    // web jlpt_exam_progress: an unfinished try is kept per exam and part, so "Tiếp tục" can pick it up.
    LaunchedEffect(answers.toMap(), index) {
        if (!submitted && answers.isNotEmpty() && exam.id != ExamSrs.REVIEW_ID) ExamProgress.save(context, exam.id, section, answers, index, qs.map { it.id })
    }

    if (timed) LaunchedEffect(submitted) {
        while (!submitted && partLeft.any { it > 0 }) { delay(1000); val p = onPart; if (partLeft[p] > 0) partLeft[p] = partLeft[p] - 1 }
        if (!submitted) { submit(); index = qs.size }
    }

    // web: Back asks first ("Thoát bài thi?") until the test is handed in; the answers stay for "Tiếp tục".
    var askExit by remember { mutableStateOf(false) }
    var palette by remember { mutableStateOf(false) }
    var confirm by remember { mutableStateOf(false) }
    var cardsOpen by remember { mutableStateOf(false) }
    var keywords by remember { mutableStateOf(false) }
    val exit = { if (!submitted && answers.isNotEmpty()) askExit = true else onExit() }
    BackHandler(onBack = exit)
    if (askExit) androidx.compose.material3.AlertDialog(onDismissRequest = { askExit = false },
        title = { Text("Thoát bài thi?", fontWeight = FontWeight.Black) },
        text = { Text("Đáp án đã chọn được lưu. Bạn có thể bấm \"Tiếp tục\" ở danh sách đề để làm tiếp (đồng hồ sẽ tính lại từ đầu).", fontSize = 13.sp) },
        confirmButton = { Button({ askExit = false; onExit() }, colors = ButtonDefaults.buttonColors(containerColor = Bad)) { Text("Thoát") } },
        dismissButton = { OutlinedButton({ askExit = false }) { Text("Làm tiếp") } })

    if (submitted && index >= qs.size) { Results(exam, qs, answers, modifier, onReview = { index = 0 }, onRestart = onRestart ?: {}, retry = onRestart != null, section = section, onExit = onExit); return }
    val q = qs.getOrNull(index) ?: run { index = 0; return }
    val chosen = answers[q.id]
    val showAll = submitted || !timed || instant
    val reveal = submitted || ((!timed || instant) && chosen != null)
    val gone = if (reveal) emptyList() else eliminated[q.id].orEmpty()
    val answered = qs.count { answers[it.id] != null }
    val vi by produceState<Pair<Map<String, String>, Map<String, String>>?>(null) { value = runCatching { ExamVi.load(context) }.getOrNull() }
    val handIn = { confirm = false; submit(); index = qs.size }
    if (palette) QuestionPalette(qs, answers, index, showAll, { index = it }, if (timed && !submitted) ({ confirm = true }) else null) { palette = false }
    if (confirm) SubmitConfirm(answered, qs.size, handIn) { confirm = false }
    if (cardsOpen) ExamCardsDialog(remember(exam) { examCards(exam.questions) }) { cardsOpen = false }
    Column(modifier.fillMaxSize()) {
        Column(Modifier.fillMaxWidth().background(Poko.card).padding(12.dp, 8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(5.dp)) {
                Text("←", fontSize = 18.sp, color = Poko.ink, modifier = Modifier.clip(RoundedCornerShape(8.dp)).clickable(onClick = exit).a11y("Thoát bài thi về trang danh sách").padding(8.dp, 4.dp))
                if (timed && !submitted) TimerPill(left)
                // Small phone or large system font: the controls scroll sideways instead of falling off the edge.
                Row(Modifier.weight(1f).horizontalScroll(rememberScrollState(), reverseScrolling = true), horizontalArrangement = Arrangement.spacedBy(5.dp, Alignment.End),
                    verticalAlignment = Alignment.CenterVertically) {
                if (timed && !submitted) BarChip("Hiện đáp án", instant) { instant = !instant; uiPrefs.edit().putBoolean("instant", instant).apply() }
                BarChip("Từ khóa", keywords, Color(0xFFF59E0B)) { keywords = !keywords }
                BarChip("Thẻ nhớ") { cardsOpen = true }
                val printCtx = androidx.compose.ui.platform.LocalContext.current
                BarChip("In đề") { ExamPrint.print(printCtx, exam) }
                Text("$answered/${qs.size}", fontFamily = FontFamily.Monospace, fontWeight = FontWeight.Bold, fontSize = 12.sp, softWrap = false, modifier = Modifier.a11y("Số câu đã làm $answered/${qs.size}"))
                if (submitted) BarChip("📜 Kết quả") { index = qs.size }
                }
            }
            ExamProgressBar(answered, qs.size)
        }
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            if (q.passage.isNotEmpty()) Column(Modifier.fillMaxWidth().background(Poko.card, RoundedCornerShape(16.dp)).border(1.dp, Poko.line, RoundedCornerShape(16.dp)).padding(16.dp)) {
                TappableJa(q.passage, keywords, passageMarks(q.passage, q.id, reveal))
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.End) { AiAnalyzeButton("reading", q.passage) }
                ReadingHelper(q.id, q.passage, reveal)
            }
            Column(Modifier.fillMaxWidth().background(Poko.card, RoundedCornerShape(16.dp)).border(1.dp, Poko.line, RoundedCornerShape(16.dp)).padding(18.dp),
                verticalArrangement = Arrangement.spacedBy(14.dp)) {
                if (q.audioUrl != null || (q.section == "choukai" && q.audioScript.isNotEmpty())) AudioBar(q)
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(exam.level, fontSize = 11.sp, fontWeight = FontWeight.Bold, color = Poko.muted,
                        modifier = Modifier.border(1.dp, Poko.line, RoundedCornerShape(6.dp)).padding(6.dp, 1.dp))
                    Text(SECTION_NAMES[q.section].orEmpty(), fontSize = 11.sp, fontWeight = FontWeight.Bold, color = Poko.muted, modifier = Modifier.weight(1f), maxLines = 1)
                    Text("Câu ${index + 1}/${qs.size}", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = Poko.muted, fontFamily = FontFamily.Monospace)
                }
                if (q.heading.isNotEmpty()) Text(q.heading, color = Poko.muted, fontSize = 13.sp, style = TextStyle(localeList = JaLocale))
                if (q.section == "dokkai") TappableJa(q.question, keywords, fontSize = 18.sp, lineHeight = 28.sp, fontWeight = FontWeight.Bold)
                else Text(formatQuestion(q.question), fontSize = 18.sp, lineHeight = 28.sp, fontWeight = FontWeight.Bold, style = TextStyle(localeList = JaLocale))
                q.imageUrl?.let { AsyncImage(BuildConfig.SITE + it, "Hình minh họa câu hỏi", contentScale = ContentScale.FillWidth, modifier = Modifier.fillMaxWidth().background(Color.White, RoundedCornerShape(12.dp))) }
                if (q.hint.isNotEmpty()) Text(q.hint, color = Poko.muted, fontSize = 13.sp)
                q.options.forEachIndexed { i, opt ->
                    val color = when {
                        reveal && i == q.correct -> Good
                        reveal && i == chosen -> Bad
                        i == chosen -> Poko.brand
                        else -> Poko.line
                    }
                    Row(Modifier.fillMaxWidth().heightIn(min = 56.dp).alpha(if (i in gone) 0.3f else if (reveal && i != q.correct && i != chosen) 0.5f else 1f)
                        .clip(RoundedCornerShape(14.dp)).border(if (color == Poko.line) 1.dp else 2.dp, color, RoundedCornerShape(14.dp))
                        .background(when { reveal && i == q.correct -> Poko.successSoft; reveal && i == chosen -> Poko.errorSoft; else -> Poko.card })
                        .clickable(enabled = !reveal && i !in gone) { answers[q.id] = i }.padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
                        Text("${i + 1}", fontWeight = FontWeight.Black, fontSize = 12.sp, fontFamily = FontFamily.Monospace, color = if (i == chosen) Poko.accent else Poko.muted,
                            textAlign = androidx.compose.ui.text.style.TextAlign.Center,
                            // Web bg-[#1F2639]/#F4EDE2 with their borders: the site theme paints both as surface + line.
                            modifier = Modifier.size(28.dp).background(Poko.card, RoundedCornerShape(8.dp)).border(1.dp, Poko.line, RoundedCornerShape(8.dp)).wrapContentHeight())
                        Spacer(Modifier.width(14.dp))
                        Text(opt, fontSize = 17.sp, style = TextStyle(localeList = JaLocale), textDecoration = if (i in gone) TextDecoration.LineThrough else null, modifier = Modifier.weight(1f))
                        when {
                            !reveal && i == chosen -> Text("✓", color = Poko.accent, fontWeight = FontWeight.Black)
                            reveal && i == q.correct -> Text("✓ Đúng", color = Good, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                            reveal && i == chosen -> Text("✗ Bạn chọn", color = Bad, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                        }
                    }
                }
                if (!reveal && canHint(q.options.size, gone)) HintButton("Gợi ý: loại 2 đáp án sai") {
                    eliminated[q.id] = hintEliminate(q.options.size, q.correct, eliminated[q.id].orEmpty())
                    if (answers[q.id] in eliminated[q.id].orEmpty()) answers.remove(q.id)
                }
                if (!reveal) HintNote(gone, q.optionExplanations)
                if (reveal) Column(Modifier.fillMaxWidth().border(2.dp, Good, RoundedCornerShape(12.dp)).padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Đáp án đúng: ${q.correct + 1}. ${q.options.getOrElse(q.correct) { "" }}", color = Good, fontWeight = FontWeight.Bold, fontSize = 14.sp, style = TextStyle(localeList = JaLocale))
                    if (q.explanation.isNotEmpty()) Text(q.explanation, fontSize = 14.sp, lineHeight = 21.sp)
                    q.optionExplanations.forEachIndexed { i, e -> if (e.isNotEmpty()) Text("${i + 1}. $e", fontSize = 13.sp) }
                    if (q.section != "choukai") WordsIn("${q.question} ${q.options.joinToString(" ")}")
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text("Phân tích bằng AI", fontSize = 13.sp, fontWeight = FontWeight.Bold)
                        AiAnalyzeButton("question", (listOf(q.audioScript, q.question) + q.options.mapIndexed { k, o -> "${k + 1}. $o" }).filter { it.isNotEmpty() }.joinToString("\n").take(3000),
                            "Đáp án đúng: ${q.correct + 1}")
                    }
                    vi?.first?.get(q.id)?.let { Text(buildAnnotatedString { withStyle(SpanStyle(fontWeight = FontWeight.Bold)) { append("Dịch câu hỏi: ") }; append(it) }, fontSize = 13.sp) }
                    if (q.audioScript.isNotEmpty()) Text("🎧 " + q.audioScript, fontSize = 13.sp, style = TextStyle(localeList = JaLocale), color = Poko.muted)
                    vi?.second?.get(q.id)?.let { Text(buildAnnotatedString { withStyle(SpanStyle(fontWeight = FontWeight.Bold)) { append("Dịch lời nghe:\n") }; append(it) }, fontSize = 13.sp) }
                }
            }
        }
        Row(Modifier.fillMaxWidth().background(Poko.card).padding(16.dp, 10.dp), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            OutlinedButton(onClick = { index-- }, enabled = index > 0, modifier = Modifier.height(48.dp).a11y("Câu trước")) { Text("‹", color = ExamAmber, fontWeight = FontWeight.Black, fontSize = 18.sp) }
            OutlinedButton(onClick = { palette = true }, modifier = Modifier.weight(1f).height(48.dp)) {
                Text("▦ Bảng câu hỏi ($answered/${qs.size})", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = Poko.ink, maxLines = 1)
            }
            when {
                index < qs.size - 1 -> Button(onClick = { index++ }, colors = ButtonDefaults.buttonColors(containerColor = ExamAmber, contentColor = Color(0xFF0F172A)),
                    modifier = Modifier.height(48.dp).a11y("Câu tiếp")) { Text("›", fontWeight = FontWeight.Black, fontSize = 18.sp) }
                timed && !submitted -> Button(onClick = { confirm = true }, colors = ButtonDefaults.buttonColors(containerColor = Bad, contentColor = Color.White),
                    modifier = Modifier.height(48.dp)) { Text("✓ Nộp bài thi", fontWeight = FontWeight.Black, fontSize = 13.sp) }
                else -> Button(onClick = { submit(); index = qs.size }, colors = ButtonDefaults.buttonColors(containerColor = Poko.ink), modifier = Modifier.height(48.dp)) { Text("Xong") }
            }
        }
    }
}


/** web jlpt_exam_progress (prefs "exam"/"progress"): unfinished tries keyed "examId|part". */
internal object ExamProgress {
    private fun read(c: Context) = runCatching { Json.parseToJsonElement(c.getSharedPreferences("exam", 0).getString("progress", "{}")!!).obj() }.getOrNull() ?: JsonObject(emptyMap())
    private fun write(c: Context, m: Map<String, JsonElement>) = c.getSharedPreferences("exam", 0).edit().putString("progress", JsonObject(m).toString()).apply()
    fun get(c: Context, id: String, part: String) = read(c)["$id|$part"].obj()
    fun save(c: Context, id: String, part: String, answers: Map<String, Int>, index: Int, ids: List<String>) = write(c, read(c) + ("$id|$part" to JsonObject(mapOf(
        "mode" to JsonPrimitive(part), "answers" to JsonObject(answers.mapValues { JsonPrimitive(it.value) }), "index" to JsonPrimitive(index),
        "ids" to JsonArray(ids.map(::JsonPrimitive))))))
    fun clear(c: Context, id: String, part: String) = write(c, read(c) - "$id|$part")
}

/** web JLPT_LEVEL_TARGETS: questions per part in a real paper. */
private val LEVEL_TARGETS = mapOf("N5" to listOf(35, 23, 4, 5), "N4" to listOf(35, 25, 5, 5), "N3" to listOf(35, 22, 11, 5), "N2" to listOf(30, 21, 15, 5), "N1" to listOf(25, 19, 17, 5))

/**
 * web pickExamBatch: a big question bank cannot be done in one sitting, so each try takes a random paper-sized set per part
 * (kept whole when a part has at most 1.5× that). Paper exams (paperNo) and resumed tries keep their questions.
 */
internal fun pickBatch(exam: Exam, ids: List<String>? = null): Exam {
    if (ids != null) return exam.copy(questions = exam.questions.filter { it.id in ids })
    if (exam.fixed || exam.questions.any { it.paperNo != null }) return exam
    val t = LEVEL_TARGETS[exam.level] ?: LEVEL_TARGETS.getValue("N5")
    val keep = listOf("moji-goi", "bunpou", "dokkai", "choukai").zip(t).flatMap { (sec, cap) ->
        val qs = exam.questions.filter { it.section == sec }
        if (qs.size <= cap * 1.5) qs else qs.shuffled().take(cap)
    }.map { it.id }.toSet()
    return exam.copy(questions = exam.questions.filter { it.id in keep })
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

/** Listening audio from the site; questions with only a script are read by the phone's voice. web: play/stop and 0.8×/1×/1.2×. */
@Composable
private fun AudioBar(q: ExamQ) {
    val speech = LocalSpeech.current
    var player by remember(q.id) { mutableStateOf<MediaPlayer?>(null) }
    var playing by remember(q.id) { mutableStateOf(false) }
    var rate by rememberSaveable { mutableStateOf(1f) }
    fun stop() { player?.release(); player = null; if (playing && q.audioUrl == null) speech.say(""); playing = false }
    DisposableEffect(q.id) { onDispose { player?.release() } }
    // Web bg-[#1F2639] / #121724 / text #A6B2C8 / text-slate-950 as the site theme repaints them: surface, muted, ink (amber and red buttons keep their colour).
    Column(Modifier.fillMaxWidth().background(Poko.card, RoundedCornerShape(16.dp)).padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text("PHẦN THI NGHE HIỂU (CHOUKAI)", color = Poko.accent, fontWeight = FontWeight.Black, fontSize = 11.sp)
                Text(if (playing) "Đang phát âm thanh đề thi..." else "Nhấn nút phát bên dưới để nghe", color = Poko.muted, fontSize = 11.sp, fontFamily = FontFamily.Monospace)
            }
        }
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Button(onClick = {
                val url = q.audioUrl
                when {
                    playing -> stop()
                    url == null -> { playing = true; speech.say(q.audioScript.lines().filterNot { it.startsWith("（") }.joinToString("\n"), { playing = false }, rate) }
                    else -> player = MediaPlayer().apply {
                        setAudioAttributes(AudioAttributes.Builder().setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build())
                        setDataSource(BuildConfig.SITE + url)
                        setOnPreparedListener { runCatching { it.playbackParams = it.playbackParams.setSpeed(rate) }; it.start() }
                        setOnCompletionListener { playing = false }
                        // Bad link or no network: drop the player so the next tap tries again instead of doing nothing.
                        setOnErrorListener { mp, _, _ -> mp.release(); player = null; playing = false; true }
                        prepareAsync(); playing = true
                    }
                }
            }, colors = ButtonDefaults.buttonColors(containerColor = if (playing) Bad else ExamAmber, contentColor = Poko.ink),
                modifier = Modifier.height(44.dp)) { Text(if (playing) "■ Dừng phát" else "▶ Phát bài nghe", fontWeight = FontWeight.Bold, fontSize = 12.sp) }
            Spacer(Modifier.weight(1f))
            Row(Modifier.background(Poko.card, RoundedCornerShape(8.dp)).border(1.dp, Poko.line, RoundedCornerShape(8.dp)).padding(6.dp, 4.dp), verticalAlignment = Alignment.CenterVertically) {
                Text("Tốc độ:", color = Poko.muted, fontSize = 10.sp)
                listOf(0.8f, 1f, 1.2f).forEach { r ->
                    Text("${if (r == 1f) "1.0" else r.toString()}x", fontSize = 10.sp, fontWeight = FontWeight.Bold, color = if (rate == r) Poko.ink else Poko.muted,
                        modifier = Modifier.padding(start = 4.dp).clip(RoundedCornerShape(4.dp)).background(if (rate == r) ExamAmber else Color.Transparent)
                            .clickable { rate = r; player?.let { p -> runCatching { if (p.isPlaying) p.playbackParams = p.playbackParams.setSpeed(r) } } }.padding(5.dp, 2.dp))
                }
            }
        }
    }
}

/** web JlptOfficialScoreReport: score, answered / to review / unanswered, per-skill bars with "Luyện kỹ năng này", retry or another test. */
@Composable
internal fun Results(exam: Exam, qs: List<ExamQ>, answers: Map<String, Int>, modifier: Modifier, onReview: () -> Unit, onRestart: (String) -> Unit, retry: Boolean, section: String, onExit: () -> Unit) {
    val correct = qs.count { answers[it.id] == it.correct }
    val answered = qs.count { answers[it.id] != null }
    val percent = if (qs.isEmpty()) 0 else Math.round(correct * 100f / qs.size)
    LazyColumn(modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        item {
            Row(Modifier.fillMaxWidth().background(Poko.soft, RoundedCornerShape(12.dp)).padding(6.dp), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                Text("📜 Kết quả bài luyện JLPT", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = Poko.cream,
                    modifier = Modifier.background(Poko.ink, RoundedCornerShape(8.dp)).padding(10.dp, 6.dp))
                Text("📝 Xem lại từng câu", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = Poko.ink,
                    modifier = Modifier.clip(RoundedCornerShape(8.dp)).clickable(onClick = onReview).padding(10.dp, 6.dp))
            }
        }
        item {
            Column(Modifier.fillMaxWidth().background(Poko.card, RoundedCornerShape(24.dp)).border(1.dp, Poko.line, RoundedCornerShape(24.dp)).padding(18.dp)) {
                Text("HOÀN THÀNH BÀI LUYỆN · ${exam.level}", fontSize = 10.sp, letterSpacing = 2.sp, fontWeight = FontWeight.ExtraBold, color = StudyAccent)
                Text("Một bước tiến đáng ghi nhận.", fontSize = 23.sp, fontWeight = FontWeight.ExtraBold, modifier = Modifier.padding(vertical = 10.dp))
                Text(exam.title, color = Poko.muted, fontSize = 13.sp)
                Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(vertical = 16.dp)) {
                    Text(buildAnnotatedString { append("$correct"); withStyle(SpanStyle(fontSize = 24.sp, color = Poko.muted)) { append(" / ${qs.size}") } },
                        fontSize = 58.sp, fontWeight = FontWeight.ExtraBold, color = Poko.accent)
                    Text("câu đúng · $percent%", fontSize = 13.sp, modifier = Modifier.padding(start = 20.dp))
                }
                Text("Đây là kết quả bài luyện, không phải điểm quy đổi chính thức của JLPT.", color = Poko.muted, fontSize = 13.sp, lineHeight = 22.sp)
            }
        }
        item {
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                listOf(answered to "Đã trả lời", answered - correct to "Cần xem lại", qs.size - answered to "Chưa trả lời").forEach { (n, t) ->
                    Column(Modifier.weight(1f).background(Poko.card, RoundedCornerShape(14.dp)).border(1.dp, Poko.line, RoundedCornerShape(14.dp)).padding(10.dp)) {
                        Text("$n", fontSize = 24.sp, fontWeight = FontWeight.Bold)
                        Text(t, fontSize = 10.sp, color = Poko.muted)
                    }
                }
            }
        }
        item { Text("Ôn tiếp theo từng kỹ năng", fontWeight = FontWeight.Bold, modifier = Modifier.padding(top = 8.dp)) }
        listOf("moji-goi" to "Từ vựng & chữ Hán", "bunpou" to "Ngữ pháp", "dokkai" to "Đọc hiểu", "choukai" to "Nghe hiểu").forEach { (id, title) ->
            val sub = qs.filter { it.section == id }
            if (sub.isNotEmpty()) item {
                val n = sub.count { answers[it.id] == it.correct }
                Column(Modifier.fillMaxWidth().background(Poko.card, RoundedCornerShape(16.dp)).border(1.dp, Poko.line, RoundedCornerShape(16.dp)).padding(18.dp)) {
                    Row { Text(title, fontSize = 12.sp, fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f)); Text("$n/${sub.size} câu đúng", fontSize = 12.sp, color = Poko.muted) }
                    androidx.compose.material3.LinearProgressIndicator({ n / sub.size.toFloat() }, Modifier.fillMaxWidth().padding(vertical = 16.dp).height(5.dp).a11y("Kết quả $title"),
                        color = Poko.accent, trackColor = Poko.line, drawStopIndicator = {})
                    if (retry) Text("Luyện kỹ năng này →", fontSize = 12.sp, color = Poko.accent, modifier = Modifier.clickable { onRestart(id) })
                }
            }
        }
        item {
            Row(Modifier.fillMaxWidth().padding(top = 12.dp), horizontalArrangement = Arrangement.spacedBy(10.dp, Alignment.End)) {
                if (retry) OutlinedButton(onClick = { onRestart(section) }) { Text("↻ Làm lại đề", color = Poko.accent, fontSize = 12.sp) }
                OutlinedButton(onClick = onExit) { Text("Chọn đề khác →", color = Poko.accent, fontSize = 12.sp) }
            }
        }
    }
}

/** web studyExperience.css .study-exam .study-chip-row / .study-skill-strip buttons: pill, ink when pressed. */
@Composable
private fun StudyChip(label: String, on: Boolean, skill: Boolean = false, onClick: () -> Unit) = Text(label,
    color = if (on) Poko.cream else if (skill) Poko.ink else Poko.muted, fontSize = 12.sp, fontWeight = if (skill) FontWeight.Normal else FontWeight.SemiBold,
    modifier = Modifier.heightIn(min = if (skill) 34.dp else 28.dp).clip(RoundedCornerShape(20.dp)).background(if (on) Poko.ink else if (skill) Poko.card else Color.Transparent)
        .border(1.dp, if (on) Poko.ink else Poko.line, RoundedCornerShape(20.dp)).clickable(role = androidx.compose.ui.semantics.Role.Button, onClick = onClick)
        .semantics { selected = on }.wrapContentHeight().padding(horizontal = 12.dp, vertical = 4.dp))

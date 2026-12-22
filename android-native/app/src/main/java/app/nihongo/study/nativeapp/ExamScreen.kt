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
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.Spacer
import androidx.compose.material3.OutlinedTextField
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
        ExamPlayer(r.exam, r.section, true, modifier, r.resume) { running = null; tick++ }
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
    val chip = FilterChipDefaults.filterChipColors(selectedContainerColor = StudyAccent.copy(alpha = 0.12f), selectedLabelColor = Poko.accent)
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
                    Text("🔁 SRS ", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = if (srsOn) Poko.accent else Poko.muted)
                    androidx.compose.material3.Switch(srsOn, null, Modifier.height(24.dp),
                        colors = androidx.compose.material3.SwitchDefaults.colors(checkedTrackColor = Poko.accent))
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
                SECTION_SHORT.forEach { (k, label) -> FilterChip(mode == k, { mode = k }, { Text(label, fontSize = 12.sp) }, colors = chip) }
            }
        }
        item {
            Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(20.dp)).background(Poko.card).border(1.dp, line, RoundedCornerShape(20.dp)).padding(14.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(query, { query = it }, singleLine = true, placeholder = { Text("Tìm đề theo tên, năm, kỳ thi…") }, shape = RoundedCornerShape(14.dp),
                    leadingIcon = { Text("🔍") }, trailingIcon = { if (query.isNotEmpty()) TextButton({ query = "" }) { Text("✕", modifier = Modifier.semantics { contentDescription = "Xóa tìm kiếm" }) } },
                    modifier = Modifier.fillMaxWidth().semantics { contentDescription = "Tìm đề thi" })
                LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.semantics { contentDescription = "Trình độ" }) {
                    items(listOf("ALL", "N5", "N4", "N3", "N2", "N1")) { l -> FilterChip(level == l, { level = l }, { Text(if (l == "ALL") "Mọi cấp" else l) }, colors = chip) }
                }
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.semantics { contentDescription = "Loại đề" }) {
                    listOf("ALL" to "Tất cả", "official_past" to "Đề có sẵn", "mock_daily" to "Thi thử").forEach { (k, label) ->
                        FilterChip(category == k, { category = k }, { Text(label) }, colors = chip)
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
                    Button({ paperRun = Triple(paper, mode, null) }, enabled = n > 0, shape = RoundedCornerShape(12.dp), modifier = Modifier.weight(1f),
                        colors = ButtonDefaults.buttonColors(containerColor = StudyAccent, contentColor = Poko.ink)) {
                        Text(saved?.let { if (it.submitted) "Xem bài đã làm" else "Tiếp tục" } ?: "Làm bài trắc nghiệm", fontWeight = FontWeight.ExtraBold, fontSize = 12.sp)
                    }
                    if (linked != null) OutlinedButton({ start(linked, mode) }, shape = RoundedCornerShape(12.dp)) { Text("Đề mẫu có giải thích", fontSize = 12.sp) }
                }
            }
        }
        if (visibleExams.isEmpty() && visiblePapers.isEmpty()) item {
            Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(Poko.card).padding(24.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                Icon(Lucide.BookOpen, null, tint = Poko.brand.copy(alpha = 0.6f), modifier = Modifier.size(32.dp))
                Text("Không tìm thấy đề thi phù hợp", fontWeight = FontWeight.Bold, fontSize = 13.sp)
                Text(if (level != "ALL" && all.none { it.level == level }) "Hiện chưa có đề $level." else "Thử chọn trình độ khác hoặc tìm kiếm với từ khóa khác.",
                    color = Poko.muted, fontSize = 12.sp, textAlign = androidx.compose.ui.text.style.TextAlign.Center)
                if (level != "ALL" || query.isNotEmpty() || category != "ALL") OutlinedButton({ level = "ALL"; query = ""; category = "ALL" }, modifier = Modifier.padding(top = 8.dp)) { Text("Xem tất cả đề") }
            }
        }
        items(visibleExams, key = { it.id }) { e ->
            val qs = if (mode == "ALL") e.questions else e.questions.filter { it.section == mode }
            val saved = remember(e.id, mode, tick) { ExamProgress.get(context, e.id, mode) }
            val spec = if (e.category == "ai_generated") "Đề do AI soạn" else e.session.ifEmpty { if (e.year.isNotEmpty()) "Năm ${e.year}" else "Đề luyện tập" }
            ExamCard(e.level, e.title, listOf(spec, "📄 ${pickBatch(e.copy(questions = qs)).questions.size} câu")) {
                if (saved != null) Button({ resume(e, mode) }, shape = RoundedCornerShape(12.dp), modifier = Modifier.weight(1f),
                    colors = ButtonDefaults.buttonColors(containerColor = StudyAccent, contentColor = Poko.ink)) { Text("Tiếp tục", fontWeight = FontWeight.ExtraBold) }
                else Button({ start(e, mode) }, enabled = qs.isNotEmpty(), shape = RoundedCornerShape(12.dp), modifier = Modifier.weight(1f),
                    colors = ButtonDefaults.buttonColors(containerColor = StudyAccent, contentColor = Poko.ink)) { Text("Luyện", fontWeight = FontWeight.ExtraBold) }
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
private fun ExamCard(level: String, title: String, spec: List<String>, actions: @Composable androidx.compose.foundation.layout.RowScope.() -> Unit) {
    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(22.dp)).background(Poko.card).border(1.dp, Poko.line, RoundedCornerShape(22.dp)).padding(18.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Text(level, color = Poko.accent, fontSize = 12.sp, fontWeight = FontWeight.ExtraBold, modifier = Modifier.clip(RoundedCornerShape(10.dp))
            .background(StudyAccent.copy(alpha = 0.1f)).border(1.dp, StudyAccent.copy(alpha = 0.2f), RoundedCornerShape(10.dp)).padding(horizontal = 10.dp, vertical = 6.dp))
        Text(title, fontSize = 17.sp, fontWeight = FontWeight.Bold, lineHeight = 26.sp)
        Row(horizontalArrangement = Arrangement.spacedBy(16.dp)) { spec.forEach { Text(it, color = Poko.muted, fontSize = 12.sp) } }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically, content = actions)
    }
}

/** web ExamHistoryModal: saved tries grouped by day; open one to see it again, delete with undo. No PDF on Android (see WEB_PARITY.md). */
@Composable
private fun ExamHistoryDialog(onClose: () -> Unit, onOpen: (JsonObject) -> Unit) {
    val context = LocalContext.current
    var list by remember { mutableStateOf(ExamHistory.read(context)) }
    var undo by remember { mutableStateOf<JsonObject?>(null) }
    androidx.compose.ui.window.Dialog(onClose, androidx.compose.ui.window.DialogProperties(usePlatformDefaultWidth = false)) {
        Column(Modifier.fillMaxWidth(0.95f).fillMaxSize(0.9f).clip(RoundedCornerShape(16.dp)).background(Poko.card).semantics { contentDescription = "Lịch sử bài thi" }) {
            Row(Modifier.fillMaxWidth().background(Color(0xFF0F172A)).padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text("🕘 Lịch Sử Làm Bài & Các Phiên Bản Lưu", color = Color(0xFFFFFBEB), fontWeight = FontWeight.Bold, fontSize = 17.sp)
                    Text("Tự động lưu theo ngày • Mở xem lại bất kỳ lúc nào", color = Color(0xFF94A3B8), fontSize = 12.sp)
                }
                TextButton(onClose) { Text("✕", color = Color.White, modifier = Modifier.semantics { contentDescription = "Đóng" }) }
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
                                Text(rec.str("level"), fontSize = 12.sp, fontWeight = FontWeight.Bold, color = Color(0xFF78350F),
                                    modifier = Modifier.clip(RoundedCornerShape(4.dp)).background(Color(0xFFFEF3C7)).padding(horizontal = 8.dp, vertical = 2.dp))
                                Spacer(Modifier.weight(1f))
                                Text(when { paper -> "✓ ĐÃ CHẤM"; passed -> "✓ ĐỖ (合格)"; else -> "! CHƯA ĐỖ" }, fontSize = 12.sp, fontWeight = FontWeight.Bold,
                                    color = when { paper -> Color(0xFF334155); passed -> Color(0xFF065F46); else -> Color(0xFF9F1239) })
                            }
                            Text(rec.str("examTitle"), fontWeight = FontWeight.Bold, fontSize = 16.sp, maxLines = 2)
                            Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(8.dp)).background(Poko.cream).padding(8.dp)) {
                                listOf((if (paper) "Câu đúng" else "Điểm số") to "${rec.int("score")}/${rec.int("totalQuestions")}",
                                    "Tỷ lệ đúng" to "${rec.int("percentage")}%", "Thời gian" to "🕒 ${secs / 60}p${secs % 60}s").forEach { (k, v) ->
                                    Column(Modifier.weight(1f), horizontalAlignment = Alignment.CenterHorizontally) {
                                        Text(k, fontSize = 11.sp, color = Poko.muted)
                                        Text(v, fontWeight = FontWeight.Bold, color = if (k == "Tỷ lệ đúng") (if (passed) Color(0xFF047857) else Color(0xFFBE123C)) else Poko.ink)
                                    }
                                }
                            }
                            Text("🕒 Lưu lúc: ${rec.str("formattedDate")}", fontSize = 12.sp, color = Poko.muted)
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                Button({ onOpen(rec) }, Modifier.weight(1f), colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF0F172A))) {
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
                    Text("Đã xóa bản lưu bài thi", color = Color.White, fontSize = 13.sp, modifier = Modifier.weight(1f))
                    TextButton({ ExamHistory.restore(context, rec); list = ExamHistory.read(context); undo = null }) { Text("Hoàn tác", color = StudyAccent) }
                }
            }
            Row(Modifier.fillMaxWidth().background(Poko.cream).padding(horizontal = 16.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                Text("Tổng số phiên bản đã lưu: ", fontSize = 12.sp, color = Poko.muted)
                Text("${list.size}", fontSize = 12.sp, fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
                Button(onClose, colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF1E293B))) { Text("Đóng", fontWeight = FontWeight.Bold) }
            }
        }
    }
}

/** Plays one exam part: practice (answer shown at once) or timed test (results at the end). */
@Composable
internal fun ExamPlayer(exam: Exam, section: String, timed: Boolean, modifier: Modifier, resume: JsonObject? = null, onExit: () -> Unit) {
    val qs = remember(exam, section) { if (section == "ALL") exam.questions else exam.questions.filter { it.section == section } }
    val answers = remember { mutableStateMapOf<String, Int>().apply { resume?.get("answers").obj()?.forEach { (k, v) -> (v as? JsonPrimitive)?.content?.toIntOrNull()?.let { put(k, it) } } } }
    var index by rememberSaveable { mutableIntStateOf(resume?.int("index") ?: 0) }
    val eliminated = remember { mutableStateMapOf<String, List<Int>>() }
    val uiPrefs = LocalContext.current.getSharedPreferences("exam", Context.MODE_PRIVATE)
    // web "Hiện đáp án" (localStorage exam-instant, off by default): show right/wrong as soon as an option is picked.
    var instant by remember { mutableStateOf(uiPrefs.getBoolean("instant", false)) }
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
        // web: SRS tự động is a switch (on by default).
        if (prefs.getBoolean("srsAuto", true)) prefs.edit().putString("srs", ExamSrs.update(srs, exam, qs, answers).toString()).apply()
        ExamProgress.clear(context, exam.id, section)
    }
    // web jlpt_exam_progress: an unfinished try is kept per exam and part, so "Tiếp tục" can pick it up.
    LaunchedEffect(answers.toMap(), index) {
        if (!submitted && answers.isNotEmpty() && exam.id != ExamSrs.REVIEW_ID) ExamProgress.save(context, exam.id, section, answers, index, qs.map { it.id })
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
    val reveal = submitted || ((!timed || instant) && chosen != null)
    val gone = if (reveal) emptyList() else eliminated[q.id].orEmpty()
    Column(modifier.fillMaxSize()) {
        Row(Modifier.fillMaxWidth().padding(16.dp, 8.dp), verticalAlignment = Alignment.CenterVertically) {
            TextButton(onClick = exit) { Text("‹ Thoát") }
            Text("Câu ${index + 1}/${qs.size}", fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
            if (timed && !submitted) TextButton({ instant = !instant; uiPrefs.edit().putBoolean("instant", instant).apply() },
                modifier = Modifier.clip(RoundedCornerShape(8.dp)).background(if (instant) Color(0xFF10B981) else Color.Transparent)) {
                Text("Hiện đáp án", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = if (instant) Color.White else Poko.muted)
            }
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
                Row(Modifier.fillMaxWidth().alpha(if (i in gone) 0.3f else 1f).clip(RoundedCornerShape(16.dp)).border(2.dp, color, RoundedCornerShape(16.dp)).background(Poko.card)
                    .clickable(enabled = !reveal && i !in gone) { answers[q.id] = i }.padding(14.dp)) {
                    Text("${i + 1}", fontWeight = FontWeight.Bold, color = Poko.muted, modifier = Modifier.padding(end = 12.dp))
                    Text(opt, fontSize = 17.sp, style = TextStyle(localeList = JaLocale), textDecoration = if (i in gone) TextDecoration.LineThrough else null)
                }
            }
            if (!reveal && canHint(q.options.size, gone)) HintButton("Gợi ý: loại 2 đáp án sai") {
                eliminated[q.id] = hintEliminate(q.options.size, q.correct, eliminated[q.id].orEmpty())
                if (answers[q.id] in eliminated[q.id].orEmpty()) answers.remove(q.id)
            }
            if (!reveal) HintNote(gone, q.optionExplanations)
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

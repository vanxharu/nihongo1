package app.nihongo.study.nativeapp

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.*
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog

private val Mark = Color(0xFFFDE68A)
private val MarkSoft = Color(0xFFFEF3C7)

/** Word spans of [text], or null while loading or offline (then the text shows plain, nothing guessed). */
@Composable
fun rememberSpans(text: String, context: String = ""): List<Span>? {
    val c = LocalContext.current; val api = LocalApi.current
    var spans by remember(text, context) { mutableStateOf<List<Span>?>(null) }
    LaunchedEffect(text, context) { if (text.isNotBlank()) spans = runCatching { JaStudy.spans(c, api, text, context) }.getOrNull() }
    return spans
}

/** web SenseMeaning: the meaning, with a homograph resolved from its sentence. */
@Composable
fun SenseMeaning(word: String, meaning: String, sentence: String): AnnotatedString {
    val alts = JaWords.unresolvedAlts(meaning)
    val api = LocalApi.current
    var round by remember { mutableIntStateOf(0) }
    var got by remember(word, sentence, meaning, round) { mutableStateOf<String?>("…") }
    LaunchedEffect(word, sentence, meaning, round) {
        got = if (alts == null || sentence.isBlank()) null else runCatching { alts[JaStudy.sense(api, word, sentence, alts)] }.getOrNull()
    }
    return buildAnnotatedString {
        when {
            alts == null -> append(meaning)
            got == "…" -> { append(meaning); withStyle(SpanStyle(fontSize = 11.sp, color = Poko.muted)) { append(" · đang xác định nghĩa theo câu…") } }
            got != null -> { append(got!!); withStyle(SpanStyle(fontSize = 11.sp, color = Poko.muted)) { append(" (nghĩa theo câu)") } }
            else -> { append(meaning); withLink(LinkAnnotation.Clickable("retry", TextLinkStyles(SpanStyle(fontSize = 11.sp, textDecoration = TextDecoration.Underline))) { round++ }) { append(" Thử lại") } }
        }
    }
}

/** web TappableJa: Japanese text whose dictionary words open their meaning; [highlight] ("Từ khóa") tints them, [marks] are sentences that lead to the answer. */
@Composable
fun TappableJa(text: String, highlight: Boolean = false, marks: List<String> = emptyList(), fontSize: TextUnit = 16.sp, lineHeight: TextUnit = 26.sp, fontWeight: FontWeight? = null) {
    val c = LocalContext.current
    var ctx by remember(text) { mutableStateOf("") }
    LaunchedEffect(text) { ctx = runCatching { JaStudy.sentences(c, text)?.joinToString(" ") { it.vi } }.getOrNull().orEmpty() }
    val spans = rememberSpans(text, ctx)
    var sel by remember { mutableStateOf<Hit?>(null) }
    val ranges = marks.filter { it.isNotEmpty() }.mapNotNull { m -> text.indexOf(m).takeIf { it >= 0 }?.let { it until it + m.length } }
    val shown = buildAnnotatedString {
        append(text)
        ranges.forEach { addStyle(SpanStyle(background = Mark, color = Color(0xFF1F2639)), it.first, it.last + 1) }
        var at = 0
        for (sp in spans.orEmpty()) {
            val hit = sp.hit
            if (hit != null) {
                val end = at + sp.t.length
                addLink(LinkAnnotation.Clickable("w$at", TextLinkStyles(SpanStyle(textDecoration = TextDecoration.Underline,
                    background = if (highlight || ranges.any { at in it }) Mark else Color.Unspecified, color = if (highlight) Color(0xFF1F2639) else Color.Unspecified))) { sel = hit }, at, end)
            }
            at += sp.t.length
        }
    }
    Text(shown, fontSize = fontSize, lineHeight = lineHeight, fontWeight = fontWeight, style = TextStyle(localeList = JaLocale))
    sel?.let { h ->
        val speech = LocalSpeech.current
        Dialog({ sel = null }) {
            Column(Modifier.fillMaxWidth().background(Poko.card, RoundedCornerShape(16.dp)).border(1.dp, Poko.line, RoundedCornerShape(16.dp)).padding(16.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(buildAnnotatedString { withStyle(SpanStyle(fontWeight = FontWeight.Bold, fontSize = 18.sp)) { append(h.word) }; withStyle(SpanStyle(fontSize = 14.sp, color = Poko.muted)) { append("  " + h.reading) } },
                        style = TextStyle(localeList = JaLocale), modifier = Modifier.weight(1f))
                    TextButton({ speech.say(h.reading.ifEmpty { h.word }, rate = 0.9f) }, Modifier.a11y("Phát âm")) { Text("🔊") }
                    TextButton({ sel = null }, Modifier.a11y("Đóng")) { Text("✕", color = Poko.muted) }
                }
                Text(SenseMeaning(h.surface ?: h.word, h.meaning, JaWords.sentenceAt(text, h.at)), fontSize = 14.sp, modifier = Modifier.padding(top = 4.dp))
            }
        }
    }
}

/** web WordsIn: "Từ trong câu" (first 8 dictionary words of the question and its options). */
@Composable
fun WordsIn(text: String) {
    val hits = rememberSpans(text)?.mapNotNull { it.hit }?.distinctBy { it.surface }?.take(8).orEmpty()
    if (hits.isEmpty()) return
    val parts = hits.map { it to SenseMeaning(it.surface ?: it.word, it.meaning, JaWords.sentenceAt(text, it.at)) }
    Text(buildAnnotatedString {
        withStyle(SpanStyle(fontWeight = FontWeight.Bold)) { append("Từ trong câu: ") }
        parts.forEachIndexed { i, (h, m) -> if (i > 0) append(" · "); append("${h.word} (${h.reading}) = "); append(m) }
    }, fontSize = 13.sp, style = TextStyle(localeList = JaLocale))
}

/** web ReadingHelper: the passage's words and a tap-to-translate list of its sentences (examStudyData.json). */
@Composable
fun ReadingHelper(qid: String, passage: String, revealed: Boolean) {
    var open by remember(passage) { mutableStateOf(false) }
    var sent by remember(passage) { mutableStateOf<Int?>(null) }
    val c = LocalContext.current
    var data by remember(passage) { mutableStateOf<List<JaStudy.Sentence>?>(null) }
    LaunchedEffect(passage) { data = runCatching { JaStudy.sentences(c, passage) }.getOrNull() }
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(if (open) "Ẩn trợ giúp bài đọc" else "Học từ vựng & dịch bài đọc", fontSize = 12.sp, fontWeight = FontWeight.Bold,
            modifier = Modifier.clip(RoundedCornerShape(8.dp)).background(Poko.card).border(1.dp, Poko.line, RoundedCornerShape(8.dp)).clickable { open = !open }.padding(12.dp, 8.dp))
        if (open) Column(Modifier.fillMaxWidth().background(Poko.card, RoundedCornerShape(12.dp)).border(1.dp, Poko.line, RoundedCornerShape(12.dp)).padding(12.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)) {
            val ctx = data?.joinToString(" ") { it.vi }.orEmpty()
            val words = rememberSpans(passage, ctx)?.mapNotNull { it.hit }?.distinctBy { it.surface }.orEmpty()
            Text("Từ vựng (${words.size})", fontSize = 12.sp, fontWeight = FontWeight.Bold)
            if (words.isEmpty()) Text("Không có từ nào khớp kho từ vựng.", color = Poko.muted, fontSize = 13.sp)
            words.forEach { w ->
                val m = SenseMeaning(w.surface ?: w.word, w.meaning, JaWords.sentenceAt(passage, w.at))
                Text(buildAnnotatedString { withStyle(SpanStyle(fontWeight = FontWeight.Bold)) { append(w.word) }; withStyle(SpanStyle(color = Poko.muted)) { append(" ${w.reading}") }; append(" — "); append(m) },
                    fontSize = 13.sp, style = TextStyle(localeList = JaLocale))
            }
            Text("Chạm vào câu để xem bản dịch", fontSize = 12.sp, fontWeight = FontWeight.Bold)
            val list = data ?: passage.split(Regex("(?<=[。！？])|\n")).map { it.trim() }.filter { it.isNotEmpty() }.map { JaStudy.Sentence(it, "", emptyList()) }
            list.forEachIndexed { i, s ->
                val lead = revealed && qid in s.forIds
                Column {
                    Text(buildAnnotatedString { append(s.ja); if (lead) withStyle(SpanStyle(fontSize = 11.sp, fontWeight = FontWeight.Bold, color = Color(0xFFB45309))) { append("  ← dẫn tới đáp án") } },
                        // Web inline style: both highlights carry #1F2639 text, so the sentence stays readable on yellow in the dark theme too.
                        fontSize = 14.sp, lineHeight = 26.sp, style = TextStyle(localeList = JaLocale), color = if (lead || sent == i) Color(0xFF1F2639) else Color.Unspecified,
                        modifier = Modifier.background(if (lead) Mark else if (sent == i) MarkSoft else Color.Transparent).clickable { sent = if (sent == i) null else i })
                    if (sent == i) Text(s.vi.ifEmpty { "Chưa có bản dịch cho câu này." }, color = Poko.success, fontSize = 13.sp, modifier = Modifier.padding(start = 12.dp))
                }
            }
        }
    }
}

/** Sentences of [passage] that lead to [qid]'s answer, tinted once the answer shows (web passageMarks). */
@Composable
fun passageMarks(passage: String, qid: String, revealed: Boolean): List<String> {
    val c = LocalContext.current
    var marks by remember(passage, qid, revealed) { mutableStateOf(emptyList<String>()) }
    LaunchedEffect(passage, qid, revealed) {
        if (revealed) marks = runCatching { JaStudy.sentences(c, passage)?.filter { qid in it.forIds }?.map { it.ja } }.getOrNull().orEmpty()
    }
    return marks
}

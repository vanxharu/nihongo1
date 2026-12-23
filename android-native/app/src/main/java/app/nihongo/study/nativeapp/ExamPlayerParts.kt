package app.nihongo.study.nativeapp

import android.content.Context
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.itemsIndexed
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject

/** web JLPT_SECTION_METAS[...].name, shown above each question. */
internal val SECTION_NAMES = mapOf("moji-goi" to "Kiến thức ngôn ngữ (Từ vựng & Chữ Hán)", "bunpou" to "Kiến thức ngôn ngữ (Ngữ pháp)", "dokkai" to "Đọc hiểu", "choukai" to "Nghe hiểu")

/** web data/examTranslations.json: q = question with its answer in Vietnamese, s = listening script; keyed by question id. */
internal object ExamVi {
    @Volatile private var data: Pair<Map<String, String>, Map<String, String>>? = null
    suspend fun load(c: Context) = data ?: withContext(Dispatchers.IO) {
        val o = Json.parseToJsonElement(c.assets.open("data/examTranslations.json").bufferedReader().readText()).obj() ?: JsonObject(emptyMap())
        fun m(k: String) = o[k].obj()?.mapValues { (it.value as? kotlinx.serialization.json.JsonPrimitive)?.content.orEmpty() }.orEmpty()
        (m("q") to m("s")).also { data = it }
    }
}

/** web exam flashcards: from the vocabulary/grammar questions, the 【word】 (or the whole question) and its right answer. */
internal data class ExamCard(val id: String, val front: String, val back: String, val note: String)
internal fun examCards(qs: List<ExamQ>) = qs.filter { it.section != "choukai" && it.section != "dokkai" && it.options.getOrNull(it.correct)?.isNotEmpty() == true }.map { q ->
    val br = Regex("【([^】]+)】").find(q.question)
    ExamCard(q.id, br?.groupValues?.get(1) ?: q.question, q.options[q.correct], if (q.explanation.startsWith("Đáp án theo bảng")) "" else q.explanation)
}

internal val ExamAmber = Color(0xFFF4A643)
private val Pin = Color(0xFFF59E0B)
private val Green = Color(0xFF10B981)
private val Red = Color(0xFFD82B3A)

/** The countdown pill: amber under 10 minutes, red under 5 (web isTimerWarning / isTimerCritical). */
@Composable
internal fun TimerPill(left: Long) {
    val (bg, fg) = when { left in 1..300 -> Color(0xFFFEF2F2) to Red; left in 301..600 -> Color(0xFFFFFBEB) to Color(0xFFD97706); else -> Poko.soft to Poko.ink }
    Text("⏱ %02d:%02d".format(left / 60, left % 60), color = fg, fontFamily = FontFamily.Monospace, fontWeight = if (left in 1..300) FontWeight.Black else FontWeight.Bold,
        fontSize = 14.sp, modifier = Modifier.background(bg, RoundedCornerShape(12.dp)).border(1.dp, if (left in 1..600) fg.copy(alpha = 0.4f) else Poko.line, RoundedCornerShape(12.dp)).padding(10.dp, 4.dp))
}

@Composable
internal fun BarChip(label: String, on: Boolean = false, onColor: Color = Green, onClick: () -> Unit) =
    Text(label, fontSize = 11.sp, fontWeight = FontWeight.Bold, color = if (on) Color.White else Poko.muted, maxLines = 1,
        modifier = Modifier.clip(RoundedCornerShape(8.dp)).background(if (on) onColor else Poko.card).border(1.dp, if (on) onColor else Poko.line, RoundedCornerShape(8.dp))
            .clickable(onClick = onClick).padding(7.dp, 6.dp))

/** Answered share of the part, amber to red like the web's progress meter. */
@Composable
internal fun ExamProgressBar(done: Int, total: Int) = Box(Modifier.fillMaxWidth().height(6.dp).clip(RoundedCornerShape(3.dp)).background(Poko.line)) {
    Box(Modifier.fillMaxWidth(done / total.coerceAtLeast(1).toFloat()).fillMaxHeight().background(Brush.horizontalGradient(listOf(ExamAmber, Red))))
}

/** "Danh sách câu hỏi": jump to any question; colours as the web palette (right/wrong once answers show). */
@Composable
internal fun QuestionPalette(qs: List<ExamQ>, answers: Map<String, Int>, current: Int, show: Boolean, onJump: (Int) -> Unit, onSubmit: (() -> Unit)?, onClose: () -> Unit) {
    val done = qs.count { answers[it.id] != null }
    Dialog(onClose) {
        Column(Modifier.background(Poko.card, RoundedCornerShape(20.dp)).padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text("Danh sách câu hỏi", fontWeight = FontWeight.Bold, fontSize = 15.sp)
                    Text("Đã làm $done/${qs.size} câu", color = Poko.muted, fontSize = 12.sp)
                }
                TextButton(onClose, Modifier.a11y("Đóng")) { Text("✕", color = Poko.muted) }
            }
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                listOf(Poko.ink to "Đã làm", Poko.cream to "Chưa làm", ExamAmber to "Đang chọn").forEach { (c, t) ->
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Box(Modifier.size(12.dp).background(c, RoundedCornerShape(3.dp)).border(1.dp, Poko.line, RoundedCornerShape(3.dp)))
                        Text(" $t", fontSize = 11.sp, color = Poko.muted, fontWeight = FontWeight.SemiBold)
                    }
                }
            }
            LazyVerticalGrid(GridCells.Fixed(5), Modifier.heightIn(max = 360.dp), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                itemsIndexed(qs, key = { _, q -> q.id }) { i, q ->
                    val a = answers[q.id]
                    val (bg, fg) = when {
                        i == current -> ExamAmber to Color(0xFF0F172A)
                        a != null && show -> (if (a == q.correct) Green else Red) to Color.White
                        a != null -> Poko.ink to Poko.cream
                        else -> Poko.cream to Poko.ink
                    }
                    Box(Modifier.height(40.dp).clip(RoundedCornerShape(12.dp)).background(bg).border(1.dp, if (bg == Poko.cream) Poko.line else bg, RoundedCornerShape(12.dp))
                        .clickable { onJump(i); onClose() }, contentAlignment = Alignment.Center) {
                        Text("${i + 1}", color = fg, fontSize = 12.sp, fontFamily = FontFamily.Monospace, fontWeight = if (i == current) FontWeight.Black else FontWeight.Bold)
                    }
                }
            }
            Row(verticalAlignment = Alignment.CenterVertically) {
                TextButton(onClose) { Text("Đóng lại", color = Poko.muted, fontWeight = FontWeight.Bold, fontSize = 12.sp) }
                Spacer(Modifier.weight(1f))
                if (onSubmit != null) Button({ onClose(); onSubmit() }, colors = ButtonDefaults.buttonColors(containerColor = Red, contentColor = Color.White)) {
                    Text("Nộp bài thi ngay", fontWeight = FontWeight.Bold, fontSize = 12.sp)
                }
            }
        }
    }
}

/** "Xác nhận nộp bài thi JLPT": answered / unanswered counts and the warning that blanks score 0. */
@Composable
internal fun SubmitConfirm(answered: Int, total: Int, onSubmit: () -> Unit, onClose: () -> Unit) {
    val left = total - answered
    Dialog(onClose) {
        Column(Modifier.background(Poko.card, RoundedCornerShape(20.dp)).padding(20.dp), verticalArrangement = Arrangement.spacedBy(14.dp), horizontalAlignment = Alignment.CenterHorizontally) {
            PokoMascot(if (left > 0) 4 else 5, 72.dp)
            Text("Xác nhận nộp bài thi JLPT", fontWeight = FontWeight.Black, fontSize = 18.sp, textAlign = TextAlign.Center)
            Text(if (left > 0) "Poko nhắc bạn kiểm tra kỹ trước khi bấm nộp bài nhé!" else "Bạn đã hoàn thành tất cả câu hỏi! Hãy cùng xem kết quả thi nhé.",
                color = Poko.muted, fontSize = 12.sp, textAlign = TextAlign.Center)
            Row(Modifier.fillMaxWidth().background(Poko.cream, RoundedCornerShape(12.dp)).border(1.dp, Poko.line, RoundedCornerShape(12.dp)).padding(10.dp)) {
                listOf(Triple("Đã hoàn thành", "$answered / $total", Green), Triple("Chưa làm", "$left", Red)).forEach { (t, v, c) ->
                    Column(Modifier.weight(1f), horizontalAlignment = Alignment.CenterHorizontally) {
                        Text(t, fontSize = 10.sp, color = Poko.muted, fontWeight = FontWeight.SemiBold)
                        Text(v, fontFamily = FontFamily.Monospace, fontWeight = FontWeight.Bold, color = c)
                    }
                }
            }
            if (left > 0) Column(Modifier.fillMaxWidth().background(Color(0xFFFFFBEB), RoundedCornerShape(12.dp)).border(1.dp, Color(0xFFFDE68A), RoundedCornerShape(12.dp)).padding(12.dp)) {
                Text("⚠ Bạn còn $left câu chưa chọn đáp án!", color = Color(0xFF92400E), fontWeight = FontWeight.Bold, fontSize = 12.sp)
                Text("Điểm của các câu chưa làm sẽ tính là 0 điểm.", color = Color(0xFF92400E), fontSize = 11.sp)
            }
            Button(onSubmit, Modifier.fillMaxWidth(), colors = ButtonDefaults.buttonColors(containerColor = Red, contentColor = Color.White)) { Text("Xác nhận nộp bài", fontWeight = FontWeight.Black) }
            TextButton(onClose) { Text("Quay lại làm tiếp", fontWeight = FontWeight.Bold, fontSize = 12.sp, color = Poko.ink) }
        }
    }
}

/** "Thẻ ghi nhớ" from this exam: tap to flip, ‹ › to move, "Đã nhớ" marks a card for this sitting. */
@Composable
internal fun ExamCardsDialog(cards: List<ExamCard>, onClose: () -> Unit) {
    var idx by remember { mutableIntStateOf(0) }
    var flip by remember { mutableStateOf(false) }
    val known = remember { mutableStateMapOf<String, Boolean>() }
    val c = cards.getOrNull(idx)
    Dialog(onClose) {
        Column(Modifier.background(Poko.card, RoundedCornerShape(20.dp)).padding(18.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("Thẻ ghi nhớ · ${if (cards.isEmpty()) 0 else idx + 1}/${cards.size} · đã nhớ ${cards.count { known[it.id] == true }}", fontWeight = FontWeight.Black, fontSize = 14.sp, modifier = Modifier.weight(1f))
                TextButton(onClose, Modifier.a11y("Đóng")) { Text("✕", color = Poko.muted) }
            }
            if (c == null) Text("Đề này chưa có thẻ.", color = Poko.muted, fontSize = 14.sp)
            else Column(Modifier.fillMaxWidth().heightIn(min = 200.dp).clip(RoundedCornerShape(18.dp)).background(Poko.cream).border(1.dp, Poko.line, RoundedCornerShape(18.dp))
                .clickable { flip = !flip }.padding(20.dp), verticalArrangement = Arrangement.spacedBy(12.dp, Alignment.CenterVertically), horizontalAlignment = Alignment.CenterHorizontally) {
                Text(if (flip) c.back else c.front, fontSize = 20.sp, fontWeight = FontWeight.Bold, textAlign = TextAlign.Center, lineHeight = 30.sp,
                    style = androidx.compose.ui.text.TextStyle(localeList = JaLocale))
                if (flip && c.note.isNotEmpty()) Text(c.note, fontSize = 12.sp, color = Poko.muted, textAlign = TextAlign.Center)
                if (!flip) Text("Chạm để xem đáp án", fontSize = 11.sp, color = Poko.muted)
            }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedButton({ idx--; flip = false }, Modifier.a11y("Thẻ trước"), enabled = idx > 0) { Text("‹", fontWeight = FontWeight.Bold) }
                val on = c != null && known[c.id] == true
                Button({ c?.let { known[it.id] = !on } }, Modifier.weight(1f), colors = ButtonDefaults.buttonColors(containerColor = if (on) Green else Poko.soft, contentColor = if (on) Color.White else Poko.ink)) {
                    Text(if (on) "Đã nhớ ✓" else "Đã nhớ", fontWeight = FontWeight.Bold)
                }
                OutlinedButton({ idx++; flip = false }, Modifier.a11y("Thẻ tiếp theo"), enabled = idx < cards.size - 1) { Text("›", fontWeight = FontWeight.Bold) }
            }
        }
    }
}

package app.nihongo.study.nativeapp

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import java.text.Normalizer

/** Web utils/shadowing.ts normalizeDictation: no sound tags, NFKC, lower case, katakana as hiragana, no spaces/punctuation/symbols. */
internal fun normalizeDictation(text: String): String {
    val s = Normalizer.normalize(text.replace(Regex("\\[[^\\]]*\\]"), ""), Normalizer.Form.NFKC).lowercase()
        .map { if (it in '\u30a1'..'\u30f6') it - 0x60 else it }.joinToString("")
    return s.replace(Regex("[\\s\\p{P}\\p{S}]"), "")
}

/** Web dictationChunks (Intl.Segmenter 'ja' words): ICU word breaks, the same dictionary Chrome uses. */
internal fun dictationChunks(text: String): List<String> {
    val t = text.replace(Regex("\\[[^\\]]*\\]"), "")
    val it = java.text.BreakIterator.getWordInstance(java.util.Locale.JAPANESE).apply { setText(t) }
    val out = mutableListOf<String>(); var a = it.first(); var b = it.next()
    while (b != java.text.BreakIterator.DONE) { out += t.substring(a, b); a = b; b = it.next() }
    return out.filter { normalizeDictation(it).isNotEmpty() }
}

/** Web shuffledChunkIds: never the original order when there are two or more pieces. */
internal fun shuffledChunkIds(n: Int, random: java.util.Random = java.util.Random()): List<Int> {
    val ids = (0 until n).toMutableList()
    for (i in n - 1 downTo 1) { val j = random.nextInt(i + 1); ids[i] = ids[j].also { ids[j] = ids[i] } }
    if (n > 1 && ids.withIndex().all { (i, v) -> i == v }) ids.add(ids.removeAt(0))
    return ids
}

/** JS String(number). */
internal fun jsNum(d: Double) = if (d == Math.floor(d) && !d.isInfinite()) d.toLong().toString() else d.toString()

/** Web shadowing/DictationPanel.tsx: type or piece together the sentence you heard. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun ShadowingDictation(
    sentence: String, autoPause: Boolean, onAutoPause: (Boolean) -> Unit, onPlay: () -> Unit, onReveal: (Boolean) -> Unit,
    onPrevious: () -> Unit, onNext: () -> Unit, hasPrevious: Boolean, hasNext: Boolean, onCorrect: () -> Boolean, modifier: Modifier = Modifier,
) {
    var mode by remember(sentence) { mutableStateOf("typing") }
    var answer by remember(sentence) { mutableStateOf("") }
    var picked by remember(sentence) { mutableStateOf(listOf<Int>()) }
    var hints by remember(sentence) { mutableStateOf(setOf<Int>()) }
    var mistakes by remember(sentence) { mutableIntStateOf(0) }
    var replays by remember(sentence) { mutableIntStateOf(0) }
    var feedback by remember(sentence) { mutableStateOf("Hãy bắt đầu nghe và gõ lại câu bạn nghe được.") }
    var correct by remember(sentence) { mutableStateOf(false) }
    val chunks = remember(sentence) { dictationChunks(sentence) }
    val order = remember(chunks) { shuffledChunkIds(chunks.size) }
    val value = if (mode == "typing") answer else picked.joinToString("") { chunks[it] }
    fun edit() { correct = false; onReveal(false) }
    fun check() {
        if (normalizeDictation(value).isEmpty() || normalizeDictation(sentence).isEmpty()) return
        val matched = normalizeDictation(value) == normalizeDictation(sentence)
        val wasCorrect = correct
        correct = matched; onReveal(matched)
        if (matched) {
            val rewarded = !wasCorrect && onCorrect()
            Sfx.play(true)
            feedback = if (rewarded) "Chính xác! +20 EXP. Bạn có thể chuyển sang câu tiếp theo." else "Chính xác! Bạn có thể chuyển sang câu tiếp theo."
        } else { Sfx.play(false); mistakes++; feedback = "Chưa khớp lời thoại. Hãy nghe lại, kiểm tra từ còn thiếu hoặc dùng gợi ý từng từ." }
    }
    val box = Modifier.clip(RoundedCornerShape(12.dp)).border(1.dp, Poko.line, RoundedCornerShape(12.dp))
    Column(modifier.verticalScroll(rememberScrollState()).padding(16.dp, 8.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Column(box.background(Poko.card).padding(12.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("CHÉP CHÍNH TẢ", fontWeight = FontWeight.Bold, fontSize = 14.sp, modifier = Modifier.weight(1f))
                Text("Tự ngắt câu", fontSize = 12.sp); Switch(autoPause, onAutoPause, Modifier.padding(start = 6.dp))
            }
            Row(Modifier.padding(vertical = 8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedButton(onPrevious, Modifier.a11y("Câu chính tả trước"), enabled = hasPrevious) { Text("⏮") }
                OutlinedButton({ onPlay(); replays++ }, Modifier.a11y("Nghe lại câu chính tả"), enabled = sentence.isNotEmpty()) { Text("↺") }
                OutlinedButton(onPlay, Modifier.a11y("Phát câu chính tả"), enabled = sentence.isNotEmpty()) { Text("▶") }
                OutlinedButton(onNext, Modifier.a11y("Câu chính tả tiếp"), enabled = hasNext) { Text("⏭") }
            }
            Row(box.padding(3.dp)) {
                listOf("typing" to "Gõ chính tả", "chunks" to "Ghép câu").forEach { (id, label) ->
                    Box(Modifier.weight(1f).heightIn(min = 40.dp).clip(RoundedCornerShape(9.dp)).background(if (mode == id) Poko.brand else Poko.card)
                        .clickable { mode = id; edit(); feedback = if (id == "chunks") "Chạm các mảnh để ghép thành câu bạn nghe được." else "Gõ lại câu bạn nghe được." },
                        contentAlignment = Alignment.Center) { Text(label, fontSize = 14.sp, color = if (mode == id) Poko.onBrand else Poko.muted) }
                }
            }
            if (mode == "typing") {
                Text("GÕ NHỮNG GÌ BẠN NGHE ĐƯỢC:", color = Poko.muted, fontSize = 12.sp, modifier = Modifier.padding(top = 10.dp, bottom = 4.dp))
                OutlinedTextField(answer, { answer = it.take(2000); edit() }, Modifier.fillMaxWidth(), minLines = 3, placeholder = { Text("Gõ câu trả lời của bạn tại đây…") },
                    textStyle = TextStyle(localeList = JaLocale), shape = RoundedCornerShape(12.dp))
                FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.padding(top = 8.dp)) {
                    chunks.forEachIndexed { i, w ->
                        Text(if (i in hints) "👁 $w" else "👁 " + "•".repeat(minOf(w.codePointCount(0, w.length), 8)), fontSize = 13.sp, style = TextStyle(localeList = JaLocale),
                            modifier = box.clickable { hints = if (i in hints) hints - i else hints + i }.a11y("Gợi ý từ ${i + 1}").padding(horizontal = 10.dp, vertical = 8.dp))
                    }
                }
                Text("Bấm biểu tượng con mắt để hiện từng từ.", color = Poko.muted, fontSize = 12.sp, modifier = Modifier.padding(top = 6.dp))
            } else {
                Text("CHẠM CÁC MẢNH ĐỂ GHÉP THÀNH CÂU:", color = Poko.muted, fontSize = 12.sp, modifier = Modifier.padding(top = 10.dp, bottom = 4.dp))
                FlowRow(box.fillMaxWidth().heightIn(min = 96.dp).padding(8.dp), horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    picked.forEach { id -> Text(chunks[id], fontSize = 15.sp, style = TextStyle(localeList = JaLocale),
                        modifier = box.background(Poko.tint).clickable { picked = picked - id; edit() }.a11y("Bỏ mảnh ${picked.indexOf(id) + 1}").padding(horizontal = 10.dp, vertical = 8.dp)) }
                }
                FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.padding(top = 8.dp)) {
                    order.filter { it !in picked }.forEach { id -> Text(chunks[id], fontSize = 15.sp, style = TextStyle(localeList = JaLocale),
                        modifier = box.clickable { picked = picked + id; edit() }.padding(horizontal = 10.dp, vertical = 8.dp)) }
                }
            }
            Button(::check, Modifier.fillMaxWidth().padding(top = 10.dp).heightIn(min = 44.dp),
                enabled = normalizeDictation(value).isNotEmpty() && normalizeDictation(sentence).isNotEmpty(),
                colors = ButtonDefaults.buttonColors(containerColor = Poko.accent, contentColor = Poko.onBrand)) { Text("KIỂM TRA ĐÁP ÁN", fontWeight = FontWeight.Bold) }
            Button(onNext, Modifier.fillMaxWidth().padding(top = 6.dp).heightIn(min = 44.dp), enabled = hasNext) { Text("TIẾP THEO ▷", fontWeight = FontWeight.Bold) }
            if (sentence.isNotEmpty() && !correct) TextButton({ onReveal(true); feedback = "Đã hiện lời thoại để đối chiếu." }) {
                Text("Hiện lời thoại để đối chiếu", color = Poko.muted, fontSize = 12.sp)
            }
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Column(box.weight(1f).background(Poko.card).padding(12.dp)) { Text("Lỗi sai", color = Poko.error, fontSize = 12.sp); Text("$mistakes", fontWeight = FontWeight.Bold, modifier = Modifier.a11y("Số lần trả lời sai: $mistakes")) }
            Column(box.weight(1f).background(Poko.card).padding(12.dp)) { Text("Lượt phát lại", color = Poko.info, fontSize = 12.sp); Text("$replays", fontWeight = FontWeight.Bold, modifier = Modifier.a11y("Số lượt phát lại: $replays")) }
        }
        Text(feedback, fontSize = 14.sp, color = if (correct) Poko.success else Poko.accent,
            modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).border(1.dp, if (correct) Poko.success else Poko.line, RoundedCornerShape(12.dp)).padding(12.dp))
    }
}

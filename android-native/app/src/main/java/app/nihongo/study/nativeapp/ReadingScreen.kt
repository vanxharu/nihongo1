package app.nihongo.study.nativeapp

import android.content.Context
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil3.compose.AsyncImage
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject

private val BRACKET = Regex("\\[([^\\]]+)]\\(([^)]+)\\)")

/** "[漢字](かな)" furigana markup of the reading data. */
internal fun bracketRuby(f: String): List<Ruby> {
    val out = mutableListOf<Ruby>(); var last = 0
    BRACKET.findAll(f).forEach { m ->
        if (m.range.first > last) out += Ruby(f.substring(last, m.range.first), null)
        out += Ruby(m.groupValues[1], m.groupValues[2]); last = m.range.last + 1
    }
    if (last < f.length) out += Ruby(f.substring(last), null)
    return out
}

private fun prefs(c: Context) = c.getSharedPreferences("reading", Context.MODE_PRIVATE)
private fun questions(e: JsonObject) = e["parts"].arr().flatMap { p -> p.obj()?.get("items").arr().flatMap { it.obj()?.get("questions").arr() } }.mapNotNull { it.obj() }

/** Đọc hiểu: the web's reading library (assets/data/reading.json); best score per test kept on this device like the web. */
@Composable
fun ReadingScreen(modifier: Modifier) {
    val exams = rememberData(null, "data/reading.json") { e: JsonElement -> e.arr().mapNotNull { it.obj() } } ?: return
    val context = LocalContext.current
    var open by rememberSaveable { mutableStateOf<String?>(null) }
    var tab by rememberSaveable { mutableStateOf("all") }
    var query by rememberSaveable { mutableStateOf("") }
    val scores = remember(open) { prefs(context).all.mapValues { it.value as? Int } }
    exams.firstOrNull { it.str("id") == open }?.let { e ->
        BackHandler { open = null }
        ReadingTest(e, modifier) { score -> if (score > (scores[e.str("id")] ?: -1)) prefs(context).edit().putInt(e.str("id"), score).apply() }
        return
    }
    val levels = exams.map { it.str("level") }.distinct().sorted().reversed()
    val q = query.trim().lowercase()
    val shown = exams.filter { (tab == "all" || it.str("level") == tab || (tab == "mine" && scores[it.str("id")] != null)) &&
        (q.isEmpty() || q in (it.str("title") + " " + it.str("source")).lowercase()) }
    val chip = FilterChipDefaults.filterChipColors(selectedContainerColor = Poko.brand.copy(alpha = 0.2f))
    LazyColumn(modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        item {
            LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                items(listOf("all" to "Thư viện") + levels.map { it to it } + ("mine" to "Đã làm")) { (k, label) -> FilterChip(tab == k, { tab = k }, { Text(label) }, colors = chip) }
            }
            OutlinedTextField(query, { query = it }, placeholder = { Text("Tìm bài đọc…") }, singleLine = true, shape = RoundedCornerShape(14.dp),
                modifier = Modifier.fillMaxWidth().padding(top = 8.dp))
        }
        items(shown, key = { it.str("id") }) { e ->
            val best = scores[e.str("id")]
            Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(Poko.card).clickable { open = e.str("id") }.padding(10.dp),
                verticalAlignment = Alignment.CenterVertically) {
                if (e.str("cover").isNotEmpty()) AsyncImage(BuildConfig.SITE + e.str("cover"), null, contentScale = ContentScale.Crop,
                    modifier = Modifier.size(64.dp).clip(RoundedCornerShape(12.dp)).background(Poko.cream))
                Column(Modifier.weight(1f).padding(start = 10.dp)) {
                    Text(e.str("title"), fontWeight = FontWeight.Bold, maxLines = 2)
                    Text("${e.str("level")} · ${questions(e).size} câu" + (best?.let { " · đúng $it" } ?: ""),
                        color = if (best != null) Color(0xFF16A34A) else Poko.muted, fontSize = 12.sp)
                }
            }
        }
    }
}

@Composable
internal fun ReadingTest(exam: JsonObject, modifier: Modifier, onScore: (Int) -> Unit) {
    var furi by rememberSaveable { mutableStateOf(true) }
    var submitted by rememberSaveable { mutableStateOf(false) }
    val answers = remember { mutableStateMapOf<Int, Int>() }
    val vi = remember { mutableStateMapOf<String, Boolean>() }
    val all = questions(exam)
    val score = all.count { answers[it.int("n")] == it.int("answer") }
    val ja = TextStyle(localeList = JaLocale)
    LazyColumn(modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        item {
            Text(exam.str("title"), fontWeight = FontWeight.ExtraBold, fontSize = 18.sp)
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(if (submitted) "Kết quả: $score/${all.size} câu đúng" else "Đã làm ${answers.size}/${all.size}",
                    color = if (submitted) Color(0xFF16A34A) else Poko.muted, fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
                FilterChip(furi, { furi = !furi }, { Text("Furigana") })
            }
        }
        exam["parts"].arr().mapNotNull { it.obj() }.forEachIndexed { pi, part ->
            item { Text(part.str("title"), fontWeight = FontWeight.Bold); Text(part.str("instruction"), color = Poko.muted, fontSize = 13.sp, style = ja) }
            part["items"].arr().mapNotNull { it.obj() }.forEachIndexed { ii, it ->
                val key = "$pi-$ii"
                item(key = key) {
                    Card {
                        if (it.str("intro").isNotEmpty()) RubyText(bracketRuby(it.str("introF").ifEmpty { it.str("intro") }), size = 15.sp, color = Poko.muted, furigana = furi)
                        it["lines"].arr().mapNotNull { l -> l.obj() }.forEach { l ->
                            RubyText(bracketRuby(l.str("f").ifEmpty { l.str("jp") }), size = 17.sp, furigana = furi, modifier = Modifier.padding(vertical = 2.dp))
                            if (vi[key] == true) Text(l.str("vi"), color = Poko.muted, fontSize = 13.sp)
                        }
                        TextButton({ vi[key] = vi[key] != true }) { Text(if (vi[key] == true) "Ẩn bản dịch" else "Xem bản dịch") }
                        it["questions"].arr().mapNotNull { q -> q.obj() }.forEach { q ->
                            val n = q.int("n") ?: 0
                            Row(Modifier.padding(top = 8.dp)) { Text("$n. ", fontWeight = FontWeight.Bold); RubyText(bracketRuby(q.str("qF").ifEmpty { q.str("q") }), size = 16.sp, bold = true, furigana = furi) }
                            val optsF = q.strs("optionsF")
                            q.strs("options").forEachIndexed { oi, o ->
                                val chosen = answers[n] == oi; val right = submitted && oi == q.int("answer"); val wrong = submitted && chosen && !right
                                Row(Modifier.fillMaxWidth().padding(vertical = 3.dp).clip(RoundedCornerShape(12.dp))
                                    .border(1.5.dp, when { right -> Color(0xFF16A34A); wrong -> Color(0xFFE11D48); chosen -> Poko.brand; else -> Poko.cream }, RoundedCornerShape(12.dp))
                                    .clickable(enabled = !submitted) { answers[n] = oi }.padding(10.dp)) {
                                    Text("${oi + 1}. ")
                                    RubyText(bracketRuby(optsF.getOrNull(oi)?.ifEmpty { null } ?: o), size = 16.sp, furigana = furi)
                                    if (right) Text(" ✓", color = Color(0xFF16A34A))
                                }
                            }
                            if (submitted) Text((if (answers[n] == null) "Chưa trả lời. " else if (answers[n] == q.int("answer")) "Đúng. " else "Sai. ") + q.str("exp"),
                                color = Poko.muted, fontSize = 13.sp)
                        }
                    }
                }
            }
        }
        item {
            if (!submitted) Button({ submitted = true; onScore(score) }, colors = ButtonDefaults.buttonColors(containerColor = Poko.brand), modifier = Modifier.fillMaxWidth()) { Text("Nộp bài") }
            else TextButton({ answers.clear(); vi.clear(); submitted = false }) { Text("Làm lại") }
        }
    }
}

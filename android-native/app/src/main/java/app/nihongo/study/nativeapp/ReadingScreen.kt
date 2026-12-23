package app.nihongo.study.nativeapp

import android.content.Context
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.material3.Icon
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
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
import androidx.compose.runtime.LaunchedEffect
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
    // web ?bai=<id>: opens one article (links from the vocabulary tab).
    LaunchedEffect(deepLink.value) { takeDeep("/doc-hieu")?.let { queryParam(it, "bai") }?.takeIf { id -> exams.any { it.str("id") == id } }?.let { open = it } }
    var tab by rememberSaveable { mutableStateOf("library") }
    var query by rememberSaveable { mutableStateOf("") }
    val scores = remember(open) { prefs(context).all.mapValues { it.value as? Int } }
    exams.firstOrNull { it.str("id") == open }?.let { e ->
        BackHandler { open = null }
        ReadingTest(e, modifier, onBack = { open = null }) { score -> if (score > (scores[e.str("id")] ?: -1)) prefs(context).edit().putInt(e.str("id"), score).apply() }
        return
    }
    val q = query.trim().lowercase()
    val lines = { e: JsonObject -> e["parts"].arr().flatMap { p -> p.obj()?.get("items").arr().flatMap { it.obj()?.get("lines").arr() } }.mapNotNull { it.obj() } }
    val filtered = exams.filter { e -> (tab == "library" || tab == "mine" || e.str("level") == tab) && (tab != "mine" || scores[e.str("id")] != null) &&
        (q.isEmpty() || q in (e.str("title") + " " + lines(e).joinToString(" ") { it.str("vi") }).lowercase()) }
    val id = { e: JsonObject -> e.str("id") }
    val groups = (listOf(
        Triple("n4-practice", "N4 · Bài luyện đọc mới", filtered.filter { id(it).startsWith("n4-practice-") }),
        Triple("n4-general", "N4 · Luyện đọc theo chủ đề", filtered.filter { it.str("level") == "N4" && !id(it).startsWith("minna-") && !id(it).startsWith("n4-practice-") }),
        Triple("n4-minna", "N4 · Minna Topikku 25", filtered.filter { it.str("level") == "N4" && id(it).startsWith("minna-") }),
    ) + listOf("N5", "N3", "N2", "N1").map { lv -> Triple(lv, lv, filtered.filter { it.str("level") == lv }) }).filter { it.third.isNotEmpty() }
    val pages = remember(tab, query) { mutableStateMapOf<String, Int>() }
    val expanded = remember { mutableStateMapOf<String, Boolean>() }
    val chip = FilterChipDefaults.filterChipColors(selectedContainerColor = Poko.ink, selectedLabelColor = Poko.card)
    LazyColumn(modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        item {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Icon(Lucide.BookOpen, null, tint = Poko.brand, modifier = Modifier.size(18.dp))
                Text(" Đọc hiểu", fontSize = 20.sp, fontWeight = FontWeight.ExtraBold, modifier = Modifier.weight(1f))
                Text("${exams.size} bài · đã làm ${exams.count { scores[id(it)] != null }}", color = Poko.muted, fontSize = 12.sp)
            }
        }
        item {
            LazyRow(horizontalArrangement = Arrangement.spacedBy(4.dp), modifier = Modifier.semantics { contentDescription = "Danh mục bài đọc" }) {
                items(listOf("library" to "Thư viện", "mine" to "Bài của bạn") + listOf("N5", "N4", "N3", "N2", "N1").map { it to it }) { (k, label) ->
                    FilterChip(tab == k, { tab = k }, { Text(label) }, colors = chip)
                }
            }
            OutlinedTextField(query, { query = it }, placeholder = { Text("Tìm bài đọc…") }, singleLine = true, shape = RoundedCornerShape(14.dp),
                leadingIcon = { Text("🔍") }, modifier = Modifier.fillMaxWidth().padding(top = 6.dp).semantics { contentDescription = "Tìm bài đọc" })
        }
        if (groups.isEmpty()) item {
            Column(Modifier.fillMaxWidth().padding(vertical = 60.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Icon(Lucide.BookOpen, null, tint = Poko.muted, modifier = Modifier.size(32.dp))
                Text(if (tab == "mine") "Chưa có bài đã làm" else "Chưa có bài đọc phù hợp", fontWeight = FontWeight.Bold)
                Text(when { tab == "mine" -> "Hoàn thành một bài đọc để xem lại kết quả tại đây."; q.isNotEmpty() -> "Thử tìm bằng từ khóa khác."
                    else -> "Hiện thư viện có bài đọc N4. Các cấp độ khác sẽ được bổ sung sau." }, color = Poko.muted, fontSize = 13.sp,
                    textAlign = androidx.compose.ui.text.style.TextAlign.Center)
                TextButton({ tab = "library"; query = "" }) { Text("Về thư viện") }
            }
        }
        groups.forEach { (gid, title, list) ->
            val isOpen = expanded[gid] == true
            val last = maxOf(0, (list.size + 3) / 4 - 1)
            val page = minOf(pages[gid] ?: 0, last)
            val visible = if (isOpen) list else list.drop(page * 4).take(4)
            item(key = "h-$gid") {
                Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(top = 8.dp)) {
                    Column(Modifier.weight(1f)) {
                        Text(title, fontSize = 15.sp, fontWeight = FontWeight.Bold)
                        Text("(${list.size} bộ bài)", color = Poko.muted, fontSize = 12.sp)
                    }
                    TextButton({ expanded[gid] = !isOpen }) { Text(if (isOpen) "Thu gọn ›" else "Xem tất cả ›") }
                }
            }
            items(visible.chunked(2), key = { "r-$gid-" + id(it.first()) }) { row ->
                Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    row.forEach { e -> Box(Modifier.weight(1f)) { ReadingCard(e, scores[id(e)], lines(e)) { open = id(e) } } }
                    if (row.size == 1) Spacer(Modifier.weight(1f))
                }
            }
            if (!isOpen && list.size > 4) item(key = "p-$gid") {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.End, verticalAlignment = Alignment.CenterVertically) {
                    PageButton("‹", "Hàng trước: $title", page > 0) { pages[gid] = page - 1 }
                    Text("  ${page + 1} / ${last + 1}  ", color = Poko.muted, fontSize = 11.sp)
                    PageButton("›", "Hàng tiếp theo: $title", page < last) { pages[gid] = page + 1 }
                }
            }
        }
        if ((tab == "library" || tab == "N4") && q.isEmpty()) item { JlptN4Resources("reading") }
    }
}

@Composable
private fun PageButton(symbol: String, label: String, enabled: Boolean, onClick: () -> Unit) =
    Box(Modifier.size(30.dp).clip(androidx.compose.foundation.shape.CircleShape).background(Poko.cream).clickable(enabled, onClick = onClick)
        .semantics { contentDescription = label }.alpha(if (enabled) 1f else 0.3f), contentAlignment = Alignment.Center) { Text(symbol, fontSize = 18.sp) }

/** Web .reading-library-card: 16:9 cover with level / question count / best score, title, first translation, size. */
@Composable
private fun ReadingCard(e: JsonObject, best: Int?, lines: List<JsonObject>, onClick: () -> Unit) {
    val total = questions(e).size
    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).clickable(onClick = onClick)) {
        Box(Modifier.fillMaxWidth().aspectRatio(16f / 9f).clip(RoundedCornerShape(9.dp)).background(Color.White).border(1.dp, Poko.line, RoundedCornerShape(9.dp))) {
            AsyncImage(BuildConfig.SITE + e.str("cover").ifEmpty { if (e.str("id").startsWith("minna-")) "/reading/reading-study.webp" else "/reading/reading-conversation.webp" },
                null, contentScale = ContentScale.Crop, modifier = Modifier.fillMaxSize())
            val tag = Modifier.padding(6.dp).clip(RoundedCornerShape(4.dp))
            Text(e.str("level"), color = Poko.card, fontSize = 10.sp, fontWeight = FontWeight.Bold, modifier = tag.align(Alignment.TopStart).background(Poko.ink).padding(horizontal = 5.dp, vertical = 2.dp))
            Text("$total câu", color = Poko.card, fontSize = 10.sp, fontWeight = FontWeight.Bold, modifier = tag.align(Alignment.BottomEnd).background(Poko.ink).padding(horizontal = 5.dp, vertical = 2.dp))
            if (best != null) Text("✓ $best/$total", color = Color.White, fontSize = 10.sp, fontWeight = FontWeight.Bold,
                modifier = tag.align(Alignment.BottomStart).background(Poko.success).padding(horizontal = 5.dp, vertical = 2.dp))
        }
        Text(e.str("title").removePrefix("Minna Topikku 25 · "), fontSize = 14.sp, fontWeight = FontWeight.Bold, lineHeight = 20.sp, maxLines = 2,
            overflow = androidx.compose.ui.text.style.TextOverflow.Ellipsis, modifier = Modifier.padding(top = 9.dp))
        Text(lines.firstOrNull { it.str("vi").isNotBlank() }?.str("vi") ?: e["parts"].arr().firstOrNull()?.obj()?.str("title")?.ifEmpty { null } ?: "Luyện đọc hiểu tiếng Nhật",
            color = Poko.muted, fontSize = 11.sp, lineHeight = 16.sp, maxLines = 2, overflow = androidx.compose.ui.text.style.TextOverflow.Ellipsis, modifier = Modifier.padding(top = 3.dp))
        Text("${"%,d".format(lines.sumOf { it.str("jp").count { c -> !c.isWhitespace() } }).replace(',', '.')} ký tự · ${e["parts"].arr().size} phần",
            color = Poko.muted, fontSize = 10.sp, modifier = Modifier.padding(top = 4.dp))
    }
}

/** web JlptN4Resources: outside N4 sources, opened in the browser. */
@Composable
internal fun JlptN4Resources(mode: String, category: String = "ALL", query: String = "") {
    val all = rememberData(null, "data/jlptN4Resources.json") { e: JsonElement -> e.obj()?.get("resources").arr().mapNotNull { it.obj() } } ?: return
    val q = query.trim().lowercase()
    val list = all.filter { r -> (r[mode] as? kotlinx.serialization.json.JsonPrimitive)?.content == "true" &&
        (category == "ALL" || (if (category == "official_past") r.str("kind") == "official" else category == "mock_daily" && r.str("kind") != "official")) &&
        (q.isEmpty() || q in "${r.str("title")} ${r.str("description")}".lowercase()) }
    if (list.isEmpty()) return
    var open by rememberSaveable { mutableStateOf(false) }
    val uri = androidx.compose.ui.platform.LocalUriHandler.current
    Card {
        Row(Modifier.fillMaxWidth().clickable { open = !open }, verticalAlignment = Alignment.CenterVertically) {
            Text((if (open) "▾ " else "▸ ") + if (mode == "reading") "Đọc thêm từ các nguồn N4" else "Thêm nguồn đề N4 và thi thử",
                fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
            Text("${list.size} nguồn", color = Poko.muted, fontSize = 12.sp)
        }
        if (open) {
            Text("Chọn một nguồn để mở ở tab mới. Các đề trên trang nguồn được làm và lưu kết quả tại nguồn đó.", color = Poko.muted, fontSize = 12.sp,
                modifier = Modifier.padding(vertical = 8.dp))
            list.forEach { r ->
                Column(Modifier.fillMaxWidth().padding(vertical = 4.dp).clip(RoundedCornerShape(12.dp)).border(1.dp, Poko.line, RoundedCornerShape(12.dp))
                    .clickable { runCatching { uri.openUri(r.str("url")) } }.padding(10.dp)) {
                    Text(when (r.str("kind")) { "official" -> "Chính thức"; "mock" -> "Thi thử"; else -> "Luyện theo phần" }, color = Poko.brand, fontSize = 10.sp, fontWeight = FontWeight.Bold)
                    Text("${r.str("title")} ↗", fontWeight = FontWeight.Bold, modifier = Modifier.semantics { contentDescription = "${r.str("title")}, mở trình duyệt" })
                    Text(r.str("format"), color = Poko.muted, fontSize = 11.sp)
                    Text(r.str("description"), fontSize = 13.sp)
                    Text(r.str("access"), color = Poko.muted, fontSize = 11.sp)
                }
            }
        }
    }
}

@Composable
internal fun ReadingTest(exam: JsonObject, modifier: Modifier, onBack: (() -> Unit)? = null, onScore: (Int) -> Unit) {
    var furi by rememberSaveable { mutableStateOf(true) }
    var submitted by rememberSaveable { mutableStateOf(false) }
    val answers = remember { mutableStateMapOf<Int, Int>() }
    val vi = remember { mutableStateMapOf<String, Boolean>() }
    val all = questions(exam)
    val score = all.count { answers[it.int("n")] == it.int("answer") }
    val ja = TextStyle(localeList = JaLocale)
    LazyColumn(modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        item {
            Row(verticalAlignment = Alignment.CenterVertically) {
                if (onBack != null) androidx.compose.material3.OutlinedButton(onBack, shape = RoundedCornerShape(12.dp)) { Text("← Danh sách đề", fontWeight = FontWeight.Bold) }
                Spacer(Modifier.weight(1f))
                FilterChip(furi, { furi = !furi }, { Text("Furigana") })
            }
            Text(exam.str("title"), fontWeight = FontWeight.Bold, fontSize = 18.sp, modifier = Modifier.padding(top = 8.dp))
            if (exam.str("readingType").isNotEmpty()) Text("Bài luyện do NIHON biên soạn · Có furigana, bản dịch và giải thích đáp án.", color = Poko.muted, fontSize = 12.sp)
            if (submitted) Row(Modifier.fillMaxWidth().padding(top = 8.dp).clip(RoundedCornerShape(16.dp)).border(1.dp, Poko.success.copy(alpha = 0.4f), RoundedCornerShape(16.dp))
                .padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
                Text("Kết quả: $score/${all.size} câu đúng", fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
                Button({ answers.clear(); vi.clear(); submitted = false }, colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF4F46E5))) { Text("Làm lại") }
            } else Text("Đã làm ${answers.size}/${all.size}", color = Poko.muted, fontSize = 12.sp)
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
                                    .border(1.5.dp, when { right -> Poko.success; wrong -> Poko.error; chosen -> Poko.brand; else -> Poko.cream }, RoundedCornerShape(12.dp))
                                    .clickable(enabled = !submitted) { answers[n] = oi }.padding(10.dp)) {
                                    Text("${oi + 1}. ")
                                    RubyText(bracketRuby(optsF.getOrNull(oi)?.ifEmpty { null } ?: o), size = 16.sp, furigana = furi)
                                    if (right) Text(" ✓", color = Poko.success)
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

        }
    }
}

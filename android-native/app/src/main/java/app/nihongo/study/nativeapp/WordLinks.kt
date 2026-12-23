package app.nihongo.study.nativeapp

import android.content.Context
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlin.math.cos
import kotlin.math.sin

/** web utils/wordLinks + wordLinksData: where a Tango word appears in grammar, reading and dictation lessons. */
data class LinkSnippet(val kind: Char, val title: String, val sub: String, val jp: String, val vi: String, val url: String)
data class KanjiBrief(val hanViet: String, val meaning: String, val on: String, val kun: String)
/** Per word: [grammar total, grammar snippet ids, reading total, ids, dictation total, ids]. */
class WordLinkData(val index: Map<String, List<Pair<Int, List<Int>>>>, val snippets: List<LinkSnippet>, val kanji: Map<String, KanjiBrief>)

object WordLinks {
    private var data: WordLinkData? = null
    private val lock = kotlinx.coroutines.sync.Mutex()
    /** assets/data/wordLinks.json: the web's wordLinksIndex + wordLinksSnippets + the kanji part of kanjiDictionary, read once. */
    // Locked: every visible word row asks at once, and the 0.5 MB file must be parsed only once.
    suspend fun load(c: Context): WordLinkData = lock.withLock {
        data ?: withContext(Dispatchers.Default) { parse(c.assets.open("data/wordLinks.json").use { it.readBytes().decodeToString() }) }.also { data = it }
    }

    fun parse(text: String): WordLinkData {
        val o = Json.parseToJsonElement(text).obj()!!
        val index = o["w"].obj()!!.mapValues { (_, e) -> val a = e.arr(); (0..2).map { i -> (a[i * 2].toString().toIntOrNull() ?: 0) to a[i * 2 + 1].arr().map { it.toString().toInt() } } }
        val snippets = o["s"].arr().mapNotNull { it.obj() }.map { LinkSnippet(it.str("k").firstOrNull() ?: 'g', it.str("t"), it.str("s"), it.str("jp"), it.str("vi"), it.str("u")) }
        val kanji = o["k"].obj()!!.mapValues { (_, e) -> val a = e.arr().map { (it as? kotlinx.serialization.json.JsonPrimitive)?.content.orEmpty() }; KanjiBrief(a[0], a[1], a[2], a[3]) }
        return WordLinkData(index, snippets, kanji)
    }

    private val KANJI = Regex("[\u3400-\u9fff\uf900-\ufaff々]")
    private val KATAKANA = Regex("[\u30a0-\u30ffー]")
    private val HIRAGANA = Regex("[\u3040-\u309f]")
    fun isKanji(ch: Char) = KANJI.matches(ch.toString())
    fun kanjiChars(word: String) = word.filter(::isKanji).toList().distinct().map { it.toString() }

    /** Total and preview ids of one kind: 'g' grammar, 'r' reading, 'd' dictation. */
    fun entryOf(d: WordLinkData, id: String, kind: Char): Pair<Int, List<Int>> = d.index[id]?.getOrNull("grd".indexOf(kind)) ?: (0 to emptyList())

    private val GODAN = mapOf('う' to "わいうえおっ", 'く' to "かきくけこい", 'ぐ' to "がぎぐげごい", 'す' to "さしすせそ", 'つ' to "たちつてとっ",
        'ぬ' to "なにぬねのん", 'ぶ' to "ばびぶべぼん", 'む' to "まみむめもん", 'る' to "らりるれろっ")
    private const val ICHIDAN_NEXT = "るまたてなよられさろずし"
    private const val I_ROW = "いきぎしじちぢにひびぴみりえけげせぜてでねへべぺめれ"
    private const val I_ADJ_NEXT = "いかくけさそ"

    /** web wordPos, from the word alone (Tango rows carry no part of speech or English meaning). */
    fun wordPos(word: String): String {
        val w = word.trim(); val hasKanji = w.any(::isKanji)
        if (w.endsWith("する") && w.length > 2) return "verb"
        val prev = w.getOrNull(w.length - 2)
        if (Regex("[うくぐすつぬぶむる]$").containsMatchIn(w) && hasKanji && prev != null && (HIRAGANA.matches(prev.toString()) || isKanji(prev))) return "verb"
        if (w.endsWith("い") && hasKanji && w.length >= 2) return "iadj"
        return "other"
    }

    fun surfaceForms(raw: String): List<String> {
        val out = LinkedHashSet<String>()
        for (part in raw.split(Regex("[、,，／/・;；]"))) {
            val clean = part.replace(Regex("[〜～~…\\s]"), "").replace(Regex("[「」『』。！？!?]"), "")
            if (clean.isEmpty()) continue
            if (Regex("[（(]").containsMatchIn(clean)) { out += clean.replace(Regex("[（()）]"), ""); out += clean.replace(Regex("[（(][^）)]*[）)]"), "") } else out += clean
        }
        return out.filter { it.isNotEmpty() }
    }

    private fun esc(s: String) = Regex.escape(s)
    private fun usable(f: String) = f.any(::isKanji) || f.length >= 3
    private fun patternsFor(form: String, pos: String): List<String> {
        val first = form.first().toString(); val lastS = form.last().toString()
        val before = if (isKanji(form.first())) "(?<![\\u3400-\\u9fff々])" else if (KATAKANA.matches(first)) "(?<![\\u30a0-\\u30ffー])" else ""
        val after = if (isKanji(form.last())) "(?![\\u3400-\\u9fff々])" else if (KATAKANA.matches(lastS)) "(?![\\u30a0-\\u30ffー])" else ""
        if (pos == "verb") {
            if (form.endsWith("する") && form.length > 2) return listOf("$before${esc(form.dropLast(2))}(?:し|す|さ|せ|でき)")
            if (form.endsWith("くる") || form.endsWith("来る")) {
                val stem = form.dropLast(2)
                val kuru = if (form.endsWith("来る")) "来(?:る|ま|た|て|な|れ|ら|よ|い)" else "(?:くる|き|こ)"
                return listOf(if (stem.isNotEmpty()) "$before${esc(stem)}$kuru" else kuru)
            }
            val last = form.last(); val stem = form.dropLast(1)
            val tails0 = GODAN[last]
            if (stem.isEmpty() || tails0 == null || (stem.length == 1 && !isKanji(stem[0]))) return listOf("$before${esc(form)}")
            var tails = tails0
            if (last == 'る' && (stem.last() in I_ROW || isKanji(stem.last()))) tails += ICHIDAN_NEXT
            return listOf("$before${esc(stem)}[${tails.toSet().joinToString("")}]")
        }
        if (pos == "iadj" && form.endsWith("い") && form.length >= 2) {
            val stem = form.dropLast(1)
            if (stem.length == 1 && !isKanji(stem[0])) return listOf("$before${esc(form)}")
            return listOf("$before${esc(stem)}[$I_ADJ_NEXT]")
        }
        return listOf("$before${esc(form)}$after")
    }

    fun matcher(word: String, reading: String): Regex? {
        val pos = wordPos(word.ifEmpty { reading })
        val forms = LinkedHashSet(surfaceForms(word.ifEmpty { reading }))
        for (f in surfaceForms(reading)) if (f.length >= 4 || forms.isEmpty()) forms += f
        val parts = forms.filter(::usable).flatMap { patternsFor(it, pos) }
        return if (parts.isEmpty()) null else Regex(parts.joinToString("|"))
    }

    private val SUFFIX = Regex("^(?:ませんでした|ませんか|ません|ましょう|ました|ます|なかった|なくて|なければ|ないで|ない|たかった|たくない|たい|ています|ていました|ている|ていた|てください|てから|ても|て|ったら|たら|たり|った|た|んだ|んで|れば|ば|られる|られ|れる|れ|させる|せる|よう|ろう|う|る|く|い|かった|くない|くて|く|そう|さ|し|す)")
    private fun longestSuffix(rest: String): String {
        val direct = SUFFIX.find(rest)?.value.orEmpty()
        val viaTail = if (rest.isNotEmpty() && HIRAGANA.matches(rest[0].toString())) rest[0] + (SUFFIX.find(rest.drop(1))?.value.orEmpty()) else ""
        return if (direct.length >= viaTail.length) direct else viaTail
    }

    /** web highlightRange: the first match, stretched over a conjugated ending (食べました, 高くて). */
    fun highlightRange(word: String, reading: String, text: String): IntRange? {
        val hit = matcher(word, reading)?.find(text) ?: return null
        var end = hit.range.last + 1
        if (wordPos(word.ifEmpty { reading }) != "other") {
            val stemEnd = if (HIRAGANA.matches(text[end - 1].toString())) end - 1 else end
            end = maxOf(end, stemEnd + longestSuffix(text.substring(stemEnd)).length)
        }
        return hit.range.first until end
    }

    /** Short label on the map: the grammar pattern, the Japanese part of a reading title, or the title. */
    fun leafLabel(s: LinkSnippet): String = when (s.kind) {
        'g' -> s.title.replace(Regex("^[^\u3040-\u30ff\u4e00-\u9fff〜～]*"), "").ifEmpty { s.title }
        'r' -> (if (" — " in s.title) s.title.substringAfterLast(" — ") else s.title.substringAfterLast('·')).trim().ifEmpty { s.title }
        else -> s.title
    }
}

// color: the inline style / SVG colour (kept); text: the meta.text class as the site theme repaints it (pink → error, teal → success, indigo → primary, sky → info).
private data class KindMeta(val label: String, val short: String, val color: Color, val themed: () -> Color) { val text get() = themed() }
private val KIND = mapOf('k' to KindMeta("Kanji", "漢", Color(0xFFF472B6)) { Poko.error }, 'g' to KindMeta("Ngữ pháp", "文", Color(0xFF2DD4BF)) { Poko.success },
    'r' to KindMeta("Đọc hiểu", "読", Color(0xFF818CF8)) { Poko.brand }, 'd' to KindMeta("Nghe chép", "聴", Color(0xFF38BDF8)) { Poko.info })
// The bar sits inside the page, so the site theme repaints it: #1E212E → surface, slate-400 → muted (the map below opens outside it and keeps the raw colours).
private val LinkBg get() = Poko.card
private val Slate get() = Poko.muted

@Composable
private fun rememberWordLinks(): WordLinkData? {
    val c = LocalContext.current
    var d by remember { mutableStateOf<WordLinkData?>(null) }
    LaunchedEffect(Unit) { d = runCatching { WordLinks.load(c) }.getOrNull() }
    return d
}

private fun counts(d: WordLinkData, w: Word) = mapOf('k' to WordLinks.kanjiChars(w.word).size, 'g' to WordLinks.entryOf(d, w.id, 'g').first,
    'r' to WordLinks.entryOf(d, w.id, 'r').first, 'd' to WordLinks.entryOf(d, w.id, 'd').first)

@OptIn(ExperimentalLayoutApi::class)
/** web WordLinksBar: "Liên kết:" chips under a word card; a chip opens a preview, "Xem sơ đồ" the map. */
@Composable
fun WordLinksBar(w: Word, onKanji: (String) -> Unit) {
    val d = rememberWordLinks() ?: return
    val go = LocalGo.current
    val counts = counts(d, w)
    val kinds = "kgrd".filter { (counts[it] ?: 0) > 0 }
    if (kinds.isEmpty()) return
    var open by remember { mutableStateOf<Char?>(null) }
    var map by remember { mutableStateOf(false) }
    val openUrl: (String) -> Unit = { map = false; go(it) }
    Column(Modifier.fillMaxWidth().background(LinkBg).padding(horizontal = 12.dp, vertical = 8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Text("Liên kết:", color = Slate, fontSize = 11.sp, fontWeight = FontWeight.Bold)
            for (k in kinds) {
                val m = KIND.getValue(k); val on = open == k
                Text(buildAnnotatedString {
                    withStyle(SpanStyle(color = m.color)) { append(m.short) }; append(m.label); append(" ")
                    withStyle(SpanStyle(color = Slate)) { append("${counts[k]}") }
                }, color = if (on) m.text else Poko.ink, fontSize = 11.sp, fontWeight = FontWeight.Bold,
                    modifier = Modifier.clip(CircleShape).background(if (on) m.color.copy(alpha = 0.1f) else Color.Transparent)
                        .border(1.dp, if (on) m.color.copy(alpha = 0.5f) else Poko.line, CircleShape).clickable { open = if (on) null else k }.padding(horizontal = 8.dp, vertical = 2.dp))
            }
            Text("⌘ Xem sơ đồ", color = Poko.accent, fontSize = 11.sp, fontWeight = FontWeight.Bold,
                modifier = Modifier.clip(CircleShape).background(Color(0x1AF59E0B)).border(1.dp, androidx.compose.ui.graphics.lerp(Poko.line, Poko.accent, 0.45f).copy(alpha = 0.4f), CircleShape).clickable { map = true }.padding(horizontal = 8.dp, vertical = 2.dp))
        }
        open?.let { k ->
            if (k == 'k') WordLinks.kanjiChars(w.word).forEach { ch -> KanjiLinkCard(ch, d.kanji[ch], onKanji) }
            else {
                val (total, ids) = WordLinks.entryOf(d, w.id, k)
                ids.mapNotNull { d.snippets.getOrNull(it) }.forEach { SnippetCard(it, w, openUrl) }
                if (total > ids.size) Text("Và ${total - ids.size} bài khác có từ này.", color = Slate, fontSize = 11.sp)
            }
        }
    }
    if (map) WordLinksMap(w, d, counts, { map = false }, openUrl) { ch -> map = false; onKanji(ch) }
}

@Composable
internal fun SnippetCard(s: LinkSnippet, w: Word, open: (String) -> Unit) {
    val m = KIND.getValue(s.kind)
    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(8.dp)).background(m.color.copy(alpha = 0.1f)).border(1.dp, m.color.copy(alpha = 0.5f), RoundedCornerShape(8.dp)).padding(10.dp),
        verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Row(verticalAlignment = Alignment.Top) {
            Column(Modifier.weight(1f)) {
                Text(s.title, color = m.text, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                Text(s.sub, color = Slate, fontSize = 11.sp)
            }
            Text("Mở bài đầy đủ →", color = Poko.ink, fontSize = 11.sp, fontWeight = FontWeight.Bold,
                modifier = Modifier.padding(start = 8.dp).clip(RoundedCornerShape(6.dp)).background(Poko.soft).border(1.dp, Poko.line, RoundedCornerShape(6.dp))
                    .clickable { open(s.url) }.padding(horizontal = 8.dp, vertical = 4.dp))
        }
        val r = WordLinks.highlightRange(w.word, w.reading, s.jp)
        Text(buildAnnotatedString {
            if (r == null) append(s.jp) else {
                append(s.jp.substring(0, r.first))
                withStyle(SpanStyle(background = Color(0x40FBBF24), color = Poko.accent)) { append(s.jp.substring(r.first, r.last + 1)) }
                append(s.jp.substring(r.last + 1))
            }
        }, color = Poko.ink, fontSize = 14.sp, style = androidx.compose.ui.text.TextStyle(localeList = JaLocale))
        if (s.vi.isNotEmpty()) Text(s.vi, color = Slate, fontSize = 12.sp)
    }
}

@Composable
private fun KanjiLinkCard(ch: String, k: KanjiBrief?, open: (String) -> Unit) {
    val m = KIND.getValue('k')
    Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(8.dp)).background(m.color.copy(alpha = 0.1f)).border(1.dp, m.color.copy(alpha = 0.5f), RoundedCornerShape(8.dp)).padding(10.dp),
        verticalAlignment = Alignment.CenterVertically) {
        Text(ch, color = Poko.ink, fontSize = 30.sp, fontWeight = FontWeight.Bold, textAlign = TextAlign.Center, modifier = Modifier.width(40.dp))
        Column(Modifier.weight(1f).padding(horizontal = 12.dp)) {
            if (k != null) {
                Text(buildAnnotatedString { append(k.hanViet.uppercase()); withStyle(SpanStyle(color = Poko.ink, fontWeight = FontWeight.Medium)) { append(" · ${k.meaning}") } },
                    color = Poko.error, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                Text(buildAnnotatedString {
                    if (k.on.isNotEmpty()) { withStyle(SpanStyle(color = Poko.info, fontWeight = FontWeight.Bold)) { append("音 ") }; append(k.on) }
                    if (k.on.isNotEmpty() && k.kun.isNotEmpty()) withStyle(SpanStyle(color = Poko.muted)) { append(" | ") }
                    if (k.kun.isNotEmpty()) { withStyle(SpanStyle(color = Poko.accent, fontWeight = FontWeight.Bold)) { append("訓 ") }; append(k.kun) }
                }, color = Slate, fontSize = 11.sp)
            } else Text("Chưa có trong từ điển kanji, mở chi tiết để xem cách viết.", color = Slate, fontSize = 12.sp)
        }
        Text("Chi tiết Kanji →", color = Poko.ink, fontSize = 11.sp, fontWeight = FontWeight.Bold,
            modifier = Modifier.clip(RoundedCornerShape(6.dp)).background(Poko.soft).border(1.dp, Poko.line, RoundedCornerShape(6.dp)).clickable { open(ch) }.padding(horizontal = 8.dp, vertical = 4.dp))
    }
}

private data class Leaf(val key: String, val kind: Char, val label: String, val x: Float, val y: Float, val snippet: Int? = null, val kanji: String? = null)
private const val MW = 720f
private const val MH = 500f

/** web WordLinksMap: the word in the middle, one branch per kind, up to five leaves each; tap a leaf to preview it. */
@Composable
internal fun WordLinksMap(w: Word, d: WordLinkData, counts: Map<Char, Int>, close: () -> Unit, openUrl: (String) -> Unit, openKanji: (String) -> Unit) =
    Dialog(close, DialogProperties(usePlatformDefaultWidth = false)) {
        Box(Modifier.fillMaxSize().clickable(interactionSource = null, indication = null, onClick = close), Alignment.Center) { WordLinksMapCard(w, d, counts, close, openUrl, openKanji) }
    }

@Composable
internal fun WordLinksMapCard(w: Word, d: WordLinkData, counts: Map<Char, Int>, close: () -> Unit, openUrl: (String) -> Unit, openKanji: (String) -> Unit) {
    val kinds = "kgrd".filter { (counts[it] ?: 0) > 0 }
    val angle = mapOf('k' to -135.0, 'g' to -45.0, 'r' to 45.0, 'd' to 135.0)
    fun rad(a: Double) = Math.toRadians(a)
    val branches = kinds.map { k -> Triple(k, (MW / 2 + 120 * cos(rad(angle.getValue(k)))).toFloat(), (MH / 2 + 125 * sin(rad(angle.getValue(k)))).toFloat()) }
    val leaves = remember(w.id) {
        kinds.flatMap { k ->
            val items = if (k == 'k') WordLinks.kanjiChars(w.word).take(5).map { Triple("k$it", it, null as Int?) }
                else WordLinks.entryOf(d, w.id, k).second.take(5).map { id -> Triple("$k$id", d.snippets.getOrNull(id)?.let(WordLinks::leafLabel) ?: "…", id) }
            val spread = minOf(66.0, 17.0 * maxOf(items.size - 1, 0))
            items.mapIndexed { i, (key, label, sid) ->
                val a = angle.getValue(k) + if (items.size > 1) -spread / 2 + spread * i / (items.size - 1) else 0.0
                val r = if (i % 2 == 1) 244.0 else 214.0
                Leaf(key, k, label, (MW / 2 + r * cos(rad(a)) * 1.22).toFloat(), (MH / 2 + r * sin(rad(a)) * 0.88).toFloat(), sid, if (k == 'k') label else null)
            }
        }
    }
    var picked by remember { mutableStateOf<Leaf?>(null) }
    val title = w.word.ifEmpty { w.reading }
    fun clip(s: String, n: Int) = if (s.length > n) s.take(n - 1) + "…" else s
    Column(Modifier.padding(8.dp).widthIn(max = 720.dp).fillMaxWidth().clickable(interactionSource = null, indication = null) {}.clip(RoundedCornerShape(16.dp)).background(Color(0xFF171A26)).border(1.dp, Color(0xFF334155), RoundedCornerShape(16.dp))
        .verticalScroll(rememberScrollState())) {
        Row(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 12.dp), verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text("Sơ đồ liên kết · $title", color = Color(0xFFF1F5F9), fontSize = 14.sp, fontWeight = FontWeight.Bold)
                Text("Bấm vào một nhánh để xem trước, rồi mở bài đầy đủ ở tab kia.", color = Slate, fontSize = 11.sp)
            }
            Text("✕", color = Slate, fontSize = 18.sp, modifier = Modifier.clip(RoundedCornerShape(8.dp)).clickable(onClick = close).padding(6.dp).a11y("Đóng sơ đồ"))
        }
        BoxWithConstraints(Modifier.fillMaxWidth().aspectRatio(MW / MH)) {
            val sc = constraints.maxWidth / MW
            val density = LocalDensity.current
            fun px(v: Float) = with(density) { (v * sc).toDp() }
            Canvas(Modifier.matchParentSize()) {
                for ((k, x, y) in branches) drawLine(KIND.getValue(k).color.copy(alpha = 0.55f), Offset(MW / 2 * sc, MH / 2 * sc), Offset(x * sc, y * sc), 2.5f * sc)
                for (l in leaves) { val b = branches.first { it.first == l.kind }; drawLine(KIND.getValue(l.kind).color.copy(alpha = 0.35f), Offset(b.second * sc, b.third * sc), Offset(l.x * sc, l.y * sc), 1.5f * sc) }
            }
            val fs = { v: Float -> with(density) { (v * sc).toSp() } }
            Column(Modifier.offset(px(MW / 2 - 56), px(MH / 2 - 56)).size(px(112f)).clip(CircleShape).background(Color(0xFF3A2F1A)).border(2.dp, Color(0xFFF59E0B), CircleShape),
                horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
                Text(clip(title, 7), color = Color.White, fontSize = fs(if (title.length > 4) 20f else 28f), fontWeight = FontWeight.Bold, maxLines = 1)
                Text(clip(w.meaning, 14), color = Color(0xFFCBD5E1), fontSize = fs(13f), maxLines = 1)
            }
            for ((k, x, y) in branches) {
                val m = KIND.getValue(k)
                Column(Modifier.offset(px(x - 40), px(y - 40)).size(px(80f)).clip(CircleShape).background(Color(0xFF171A26)).border(2.dp, m.color, CircleShape),
                    horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
                    Text(m.short, color = m.color, fontSize = fs(18f), fontWeight = FontWeight.Bold, lineHeight = fs(20f))
                    Text(m.label, color = Color(0xFFE2E8F0), fontSize = fs(11f), lineHeight = fs(13f), maxLines = 1)
                    Text("${counts[k]} ${if (k == 'k') "chữ" else "bài"}", color = Slate, fontSize = fs(10f), lineHeight = fs(12f), maxLines = 1)
                }
            }
            for (l in leaves) {
                val m = KIND.getValue(l.kind); val on = picked?.key == l.key
                val label = if (l.kind == 'k') l.label else clip(l.label, 7)
                val size = if (l.kind == 'k') 20f else 14f
                val lw = if (l.kind == 'k') 40f else maxOf(56f, label.sumOf { ch -> if (ch.code in 0x3000..0x9fff || ch.code in 0xff00..0xffef) size.toDouble() else size * 0.6 }.toFloat() + 18)
                Box(Modifier.offset(px(l.x - lw / 2), px(l.y - 17)).size(px(lw), px(34f)).clip(CircleShape).background(if (on) m.color.copy(alpha = 0.3f) else Color(0xFF1E2233))
                    .border(if (on) 2.dp else 1.dp, m.color, CircleShape).clickable { picked = l }.a11y("${m.label}: ${l.label}"), Alignment.Center) {
                    Text(label, color = Color(0xFFF1F5F9), fontSize = fs(size), maxLines = 1)
                }
            }
        }
        Box(Modifier.fillMaxWidth().padding(start = 16.dp, end = 16.dp, bottom = 16.dp).heightIn(min = 88.dp)) {
            val p = picked
            when {
                p?.kanji != null -> KanjiLinkCard(p.kanji, d.kanji[p.kanji], openKanji)
                p?.snippet != null && d.snippets.getOrNull(p.snippet) != null -> SnippetCard(d.snippets[p.snippet], w, openUrl)
                else -> Text(buildAnnotatedString { append("Chọn một ô ở ngoài cùng để xem câu có từ "); withStyle(SpanStyle(color = Color(0xFFE2E8F0))) { append(title) }; append(".") },
                    color = Slate, fontSize = 12.sp, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth().padding(top = 12.dp))
            }
        }
    }
}

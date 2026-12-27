package app.nihongo.study.nativeapp

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.GridItemSpan
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.serialization.json.JsonElement

/** One row of the admin-imported Kanji Master list: a kanji with one of its words. */
data class KanjiRow(
    val chapter: Int, val chapterTitle: String, val lesson: Int, val lessonTitle: String,
    val kanji: String, val onyomi: String, val kunyomi: String, val hanViet: String, val meaning: String,
    val strokes: Int, val mnemonic: String, val word: String, val wordReading: String, val wordMeaning: String,
    val sentence: String, val sentenceVi: String, val level: String = "",
)

private fun parseKanji(e: JsonElement) = e.arr().mapNotNull { it.obj() }.map { o ->
    KanjiRow(o.int("chapter") ?: 0, o.str("chapterTitle"), o.int("lesson") ?: 0, o.str("lessonTitle"),
        o.str("kanji"), o.str("onyomi"), o.str("kunyomi"), o.str("hanViet"), o.str("meaning"), o.int("strokes") ?: 0,
        o.str("mnemonic"), o.str("word"), o.str("wordReading"), o.str("wordMeaning"), o.str("sentence"), o.str("sentenceVi"), o.str("level"))
}.sortedWith(compareBy({ it.chapter }, { it.lesson }))

private fun toHira(t: String) = t.map { if (it in '\u30a1'..'\u30f6') it - 0x60 else it }.joinToString("")
private fun splitList(s: String) = s.split(Regex("""[,、;；・/／]+""")).map { it.trim() }.filter { it.isNotEmpty() }

/** Every reading in hiragana, Kun first when the kanji is followed by kana in the sentence (the web's readingsOf). */
internal fun kanjiReadings(r: KanjiRow, sentence: String = r.sentence): List<String> {
    val on = splitList(r.onyomi).map { toHira(it.replace(Regex("[.\\-]"), "")) }
    val kun = splitList(r.kunyomi)
    val stem = kun.map { it.substringBefore('.').replace("-", "") }
    val full = kun.map { it.replace(Regex("[.\\-]"), "") }
    val plain = stripRuby(sentence)
    val i = plain.indexOf(r.kanji)
    val next = if (i >= 0) plain.getOrNull(i + r.kanji.length) else null
    val preferKun = next != null && next in '\u3041'..'\u3096'
    return (if (preferKun) stem + full + on else on + stem + full).filter { it.isNotEmpty() }.distinct()
}

/** 私{わたし}は → ruby parts (manual furigana in Kanji Master sentences). */
private val RUBY_MARK = Regex("""([\u3400-\u9fff々〆ヶ]+)(?:\{([^}|]+)\}|\[([^\]]+)\])|\{([^}|]+)\|([^}]+)\}""")

/** Plain text of a marked sentence. */
internal fun stripRuby(text: String) = braceRuby(text).joinToString("") { it.base }

internal fun braceRuby(text: String): List<Ruby> {
    val out = mutableListOf<Ruby>(); var last = 0
    // The admin's import writes 漢字{よみ}, 漢字[よみ] or {漢字|よみ}.
    for (m in RUBY_MARK.findAll(text)) {
        if (m.range.first > last) out += Ruby(text.substring(last, m.range.first), null)
        val g = m.groupValues
        out += if (g[1].isNotEmpty()) Ruby(g[1], g[2].ifEmpty { g[3] }) else Ruby(g[4], g[5]); last = m.range.last + 1
    }
    if (last < text.length) out += Ruby(text.substring(last), null)
    return out
}

/** One card per kanji of a lesson, like the web's kanjiRowsToVocab, plus the lessons for the Tango deck. */
internal fun kanjiDeck(unsorted: List<KanjiRow>): Triple<List<Word>, List<TangoLesson>, Map<String, List<Word>>> {
    val rows = unsorted.sortedWith(compareBy({ it.chapter }, { it.lesson })) // web sorts too; the admin's list comes in edit order
    val groups = rows.groupBy { "${it.chapter}-${it.lesson}_${it.kanji}" }
    val expand = mutableMapOf<String, List<Word>>()
    val words = groups.map { (key, g) ->
        val r = g.firstOrNull { it.onyomi.isNotEmpty() || it.kunyomi.isNotEmpty() || it.meaning.isNotEmpty() } ?: g.first()
        val ws = g.filter { it.word.isNotEmpty() || it.sentence.isNotEmpty() }
        val w0 = ws.firstOrNull()
        val first = g.firstOrNull { it.sentence.isNotEmpty() } ?: r
        val level = r.level.uppercase().takeIf { Regex("N[1-5]").matches(it) } ?: "N4"
        fun line(x: KanjiRow) = "${x.word}${if (x.wordReading.isNotEmpty()) "(${x.wordReading})" else ""}=${x.wordMeaning}"
        fun card(id: String, w: KanjiRow?, reading: String, wordsLine: String): Word {
            val example = w?.sentence?.ifEmpty { null } ?: w?.word?.ifEmpty { null } ?: r.kanji
            return Word(id, r.kanji, reading, r.meaning, level,
                stripRuby(example), if (w?.sentence?.isNotEmpty() == true) w.sentenceVi else w?.wordMeaning?.ifEmpty { null } ?: r.meaning,
                listOf(Ruby(r.kanji, null)), braceRuby(example), null, notes = listOf(r.mnemonic, wordsLine).filter { it.isNotEmpty() }.joinToString("\n"),
                lessonId = "kj_c${r.chapter}_s${r.lesson}", hanViet = r.hanViet)
        }
        val base = card("kj_$key", w0, kanjiReadings(r, first.sentence).joinToString(" / "), ws.filter { it.word.isNotEmpty() }.joinToString(" ・ ", transform = ::line))
        // Web expandKanjiWords: outside Lật thẻ each word of the kanji is its own question, with that word's sentence.
        if (ws.size >= 2) expand[base.id] = ws.mapIndexed { i, x ->
            card("${base.id}_w$i", x, kanjiReadings(r, x.sentence).joinToString(" / ").ifEmpty { base.reading }, if (x.word.isNotEmpty()) line(x) else "")
        }
        base
    }
    val lessons = rows.distinctBy { "${it.chapter}-${it.lesson}" }.map { r ->
        val level = words.firstOrNull { it.lessonId == "kj_c${r.chapter}_s${r.lesson}" }?.level ?: "N4"
        TangoLesson("kj_c${r.chapter}_s${r.lesson}", level, "Chương ${r.chapter} · ${r.chapterTitle}", "Bài ${r.chapter}-${r.lesson}${if (r.lessonTitle.isNotEmpty()) ": ${r.lessonTitle}" else ""}")
    }
    return Triple(words, lessons, expand)
}

/** Kanji like the web: the Tango practice on the Kanji Master list, plus the chart with each kanji's details. */
@Composable
fun KanjiScreen(modifier: Modifier, onPart: ((String) -> Unit)? = null) {
    val rows = rememberData("/api/kanji-master", null, ::parseKanji)
    var chart by rememberSaveable { mutableStateOf(false) }
    val deck = androidx.compose.runtime.remember(rows) { rows?.let(::kanjiDeck) }
    if (deck != null && deck.first.isNotEmpty() && !chart) {
        Column(modifier.fillMaxSize()) {
            val cards = androidx.compose.runtime.remember(rows) { rows?.let(::kanjiCards).orEmpty() }
            TangoDeck(deck.first, deck.second, LocalSpeech.current, Modifier.weight(1f), key = "kanji", expand = deck.third, extra = "📋 Bảng chữ Hán" to { chart = true }, kanjiCards = cards, onPart = onPart,
                levels = TANGO_LEVELS.filter { l -> deck.first.any { it.level == l } }.ifEmpty { listOf("N4") })
        }
        return
    }
    if (chart) BackHandler { chart = false }
    // While loading and on the chart there is no filter button, so the parts stay reachable here.
    if (onPart == null) KanjiChart(rows, modifier)
    else Column(modifier.fillMaxSize()) { TheoryParts("kanji", onPart); KanjiChart(rows, Modifier.weight(1f)) }
}

@Composable
private fun KanjiChart(rows: List<KanjiRow>?, modifier: Modifier) {
    var lessonKey by rememberSaveable { mutableStateOf<String?>(null) }
    var openKanji by rememberSaveable { mutableStateOf<String?>(null) }
    if (rows == null) {
        // Kanji come from the site: the first open needs the network, and the app keeps trying until it has it.
        androidx.compose.foundation.layout.Column(modifier.fillMaxSize().padding(32.dp), Arrangement.Center, Alignment.CenterHorizontally) {
            CircularProgressIndicator(color = Poko.brand)
            Text("Đang tải Kanji. Lần đầu mở cần có mạng, app sẽ tự thử lại.", color = Poko.muted, fontSize = 13.sp, modifier = Modifier.padding(top = 12.dp))
        }
        return
    }
    if (rows.isEmpty()) { Box(modifier.fillMaxSize().padding(32.dp), Alignment.Center) { Text("Chưa có dữ liệu Kanji.") }; return }

    val lessons = rows.groupBy { "${it.chapter}-${it.lesson}" }
    val open = openKanji?.let { k -> rows.filter { it.kanji == k } }?.takeIf { it.isNotEmpty() }
    if (open != null) { BackHandler { openKanji = null }; KanjiDetail(open, modifier); return }
    val current = lessonKey?.let { lessons[it] }
    if (current != null) BackHandler { lessonKey = null }

    LazyVerticalGrid(GridCells.Adaptive(76.dp), modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        if (current == null) {
            rows.groupBy { it.chapter }.forEach { (chapter, inChapter) ->
                item(span = { GridItemSpan(maxLineSpan) }) {
                    Text("Chương $chapter · ${inChapter.first().chapterTitle}", fontWeight = FontWeight.Bold,
                        color = Poko.brandDeep, modifier = Modifier.padding(top = 8.dp))
                }
                inChapter.groupBy { it.lesson }.forEach { (lesson, inLesson) ->
                    item(key = "$chapter-$lesson", span = { GridItemSpan(maxLineSpan) }) {
                        Card(onClick = { lessonKey = "$chapter-$lesson" }) {
                            Text("Bài $lesson · ${inLesson.first().lessonTitle}", fontWeight = FontWeight.Bold)
                            Text(inLesson.map { it.kanji }.distinct().joinToString(" "), fontSize = 22.sp,
                                style = TextStyle(localeList = JaLocale))
                        }
                    }
                }
            }
        } else {
            item(span = { GridItemSpan(maxLineSpan) }) { TextButton(onClick = { lessonKey = null }) { Text("‹ Tất cả bài") } }
            items(current.distinctBy { it.kanji }, key = { it.kanji }) { k ->
                Column(Modifier.aspectRatio(1f).clip(RoundedCornerShape(16.dp)).background(Poko.card)
                    .clickable { openKanji = k.kanji }, Arrangement.Center, Alignment.CenterHorizontally) {
                    Text(k.kanji, fontSize = 34.sp, style = TextStyle(localeList = JaLocale))
                    Text(k.hanViet, fontSize = 11.sp, color = Poko.muted, maxLines = 1)
                }
            }
        }
    }
}

@Composable
private fun KanjiDetail(rows: List<KanjiRow>, modifier: Modifier) {
    val k = rows.first()
    val speech = LocalSpeech.current
    val ja = TextStyle(localeList = JaLocale)
    Column(modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(20.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(k.kanji, fontSize = 72.sp, style = ja, modifier = Modifier.background(Poko.card, RoundedCornerShape(20.dp)).padding(16.dp))
            Column(Modifier.padding(start = 16.dp)) {
                Text(k.hanViet, fontWeight = FontWeight.ExtraBold, fontSize = 20.sp)
                Text(k.meaning, fontSize = 16.sp)
                if (k.strokes > 0) Text("${k.strokes} nét", color = Poko.muted, fontSize = 13.sp)
            }
        }
        Section("Âm đọc") {
            if (k.onyomi.isNotEmpty()) Text("On: ${k.onyomi}", fontSize = 16.sp, style = ja)
            if (k.kunyomi.isNotEmpty()) Text("Kun: ${k.kunyomi}", fontSize = 16.sp, style = ja)
        }
        if (k.mnemonic.isNotEmpty()) Section("Mẹo nhớ") { Text(k.mnemonic, fontSize = 14.sp) }
        Section("Từ vựng") {
            rows.filter { it.word.isNotEmpty() }.forEach { r ->
                Row(Modifier.fillMaxWidth().clickable { speech.say(r.wordReading.ifEmpty { r.word }) }.padding(vertical = 6.dp),
                    verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text("${r.word}  ${r.wordReading}", fontSize = 17.sp, style = ja)
                        Text(r.wordMeaning, color = Poko.muted, fontSize = 14.sp)
                        if (r.sentence.isNotEmpty()) {
                            RubyText(braceRuby(r.sentence), Modifier.padding(top = 4.dp), size = 15.sp)
                            Text(r.sentenceVi, color = Poko.muted, fontSize = 13.sp)
                        }
                    }
                    Text("🔊", modifier = Modifier.a11y("Nghe"))
                }
            }
        }
    }
}

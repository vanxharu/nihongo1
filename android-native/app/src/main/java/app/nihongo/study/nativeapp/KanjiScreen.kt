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
    val sentence: String, val sentenceVi: String,
)

private fun parseKanji(e: JsonElement) = e.arr().mapNotNull { it.obj() }.map { o ->
    KanjiRow(o.int("chapter") ?: 0, o.str("chapterTitle"), o.int("lesson") ?: 0, o.str("lessonTitle"),
        o.str("kanji"), o.str("onyomi"), o.str("kunyomi"), o.str("hanViet"), o.str("meaning"), o.int("strokes") ?: 0,
        o.str("mnemonic"), o.str("word"), o.str("wordReading"), o.str("wordMeaning"), o.str("sentence"), o.str("sentenceVi"))
}.sortedWith(compareBy({ it.chapter }, { it.lesson }))

@Composable
fun KanjiScreen(modifier: Modifier) {
    val rows = rememberData("/api/kanji-master", null, ::parseKanji)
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
                            Text(r.sentence, fontSize = 15.sp, style = ja, modifier = Modifier.padding(top = 4.dp))
                            Text(r.sentenceVi, color = Poko.muted, fontSize = 13.sp)
                        }
                    }
                    Text("🔊")
                }
            }
        }
    }
}

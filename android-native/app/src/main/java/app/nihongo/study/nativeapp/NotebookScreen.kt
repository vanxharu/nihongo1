package app.nihongo.study.nativeapp

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.jsonPrimitive

/** Web's default notebook folders (src/utils/notebookStorage.ts); words in other folders show under "Khác". */
private val NOTEBOOKS = linkedMapOf(
    "default_fav" to "Yêu thích", "default_news" to "Đọc báo", "default_grammar" to "Ngữ pháp", "default_kanji" to "Hán tự",
)

/** "Từ của tôi": the profile's myWords list, shared with the web's Sổ tay. */
object MyWords {
    fun all(p: Profile): List<JsonObject> = p.list("myWords").mapNotNull { it.obj() }.filter { it.str("id").isNotEmpty() }

    /** Same duplicate rule and record shape as the web's addWordToNotebook. Returns false when already saved. */
    fun add(p: Profile, fields: Map<String, String>, notebookId: String = "default_fav"): Boolean {
        val words = all(p)
        val kanji = fields["kanji"].orEmpty()
        if (words.any { it.str("notebookId") == notebookId && (it.str("kanji") == kanji ||
                (it.str("furigana").isNotEmpty() && it.str("furigana") == fields["furigana"] && it.str("meaning") == fields["meaning"])) }) return false
        val id = "nb_w_${System.currentTimeMillis()}_${(Math.random() * 1.7e6).toLong().toString(36)}"
        val word = JsonObject(fields.mapValues { JsonPrimitive(it.value) } + mapOf(
            "id" to JsonPrimitive(id), "dateAdded" to JsonPrimitive(Srs.now()), "mastered" to JsonPrimitive(false),
            "reviewCount" to JsonPrimitive(0), "notebookId" to JsonPrimitive(notebookId),
        ))
        p.setField("myWords", JsonArray(listOf(word) + words))
        return true
    }

    fun toggle(p: Profile, id: String) = p.setField("myWords", JsonArray(all(p).map { w ->
        if (w.str("id") != id) w else JsonObject(w + mapOf("mastered" to JsonPrimitive(!w.isMastered()), "reviewCount" to JsonPrimitive((w.int("reviewCount") ?: 0) + 1)))
    }))

    fun delete(p: Profile, id: String) = p.setField("myWords", JsonArray(all(p).filter { it.str("id") != id }))
}

internal fun JsonObject.isMastered() = (get("mastered") as? JsonPrimitive)?.booleanOrNull == true

@Composable
fun NotebookScreen(modifier: Modifier) {
    val profile = LocalProfile.current
    // Two tabs like the web's Sổ tay page: manage the words, or learn them with the full Từ vựng practice.
    var learn by rememberSaveable { mutableStateOf(false) }
    val words = MyWords.all(profile)
    Column(modifier.fillMaxSize()) {
        Row(Modifier.padding(horizontal = 16.dp, vertical = 4.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            val chip = FilterChipDefaults.filterChipColors(selectedContainerColor = Poko.brand.copy(alpha = 0.2f))
            FilterChip(!learn, { learn = false }, { Text("Sổ tay") }, colors = chip)
            FilterChip(learn, { learn = true }, { Text("Học từ của tôi") }, colors = chip)
        }
        if (!learn) NotebookList(words, Modifier.weight(1f), onToggle = { MyWords.toggle(profile, it) }, onDelete = { MyWords.delete(profile, it) })
        else {
            val (deck, lessons) = androidx.compose.runtime.remember(words) { myDeck(words) }
            if (deck.isEmpty()) Text("Chưa có từ nào để học. Lưu từ vào sổ tay trước nhé.", color = Poko.muted, modifier = Modifier.padding(16.dp))
            else TangoDeck(deck, lessons, LocalSpeech.current, Modifier.weight(1f), key = "my", levels = listOf(MY_LEVEL))
        }
    }
}

private const val MY_LEVEL = "Sổ tay"

/** Saved words as a Tango deck, one lesson per notebook (the web's myMode). */
internal fun myDeck(words: List<JsonObject>): Pair<List<Word>, List<TangoLesson>> {
    val list = words.filter { !it.str("id").startsWith("init_") && it.str("kanji").isNotEmpty() }
    val deck = list.map { w ->
        val kanji = w.str("kanji"); val reading = w.str("furigana").ifEmpty { kanji }
        val example = w.str("example").ifEmpty { kanji }
        Word("my_${w.str("id")}", kanji, reading, w.str("meaning"), MY_LEVEL, example, w.str("exampleMeaning"),
            listOf(Ruby(kanji, reading.takeIf { it != kanji && kanji.any { c -> c in '\u4e00'..'\u9fff' } })), listOf(Ruby(example, null)), null,
            notes = w.str("note"), lessonId = "my_${w.str("notebookId")}", hanViet = w.str("hanViet"))
    }
    val lessons = deck.map { it.lessonId }.distinct().map { id ->
        TangoLesson(id, MY_LEVEL, "Sổ tay của tôi", NOTEBOOKS[id.removePrefix("my_")] ?: "Sổ tay của tôi")
    }
    return deck to lessons
}

@Composable
internal fun NotebookList(words: List<JsonObject>, modifier: Modifier, onToggle: (String) -> Unit, onDelete: (String) -> Unit) {
    val speech = LocalSpeech.current
    var folder by rememberSaveable { mutableStateOf("") }
    var todo by rememberSaveable { mutableStateOf(false) }
    val name = { w: JsonObject -> NOTEBOOKS[w.str("notebookId")] ?: "Khác" }
    val folders = words.map(name).distinct()
    val list = words.filter { (folder.isEmpty() || name(it) == folder) && (!todo || !it.isMastered()) }
    val chip = FilterChipDefaults.filterChipColors(selectedContainerColor = Poko.brand.copy(alpha = 0.2f))
    Column(modifier.fillMaxSize()) {
        LazyRow(contentPadding = PaddingValues(16.dp, 8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            item { FilterChip(folder.isEmpty(), { folder = "" }, { Text("Tất cả") }, colors = chip) }
            items(folders) { f -> FilterChip(folder == f, { folder = f }, { Text(f) }, colors = chip) }
            item { FilterChip(todo, { todo = !todo }, { Text("Chưa thuộc") }, colors = chip) }
        }
        Text("${list.size} từ · đã thuộc ${list.count { it.isMastered() }}", color = Poko.muted, fontSize = 12.sp,
            modifier = Modifier.padding(horizontal = 16.dp))
        if (words.isEmpty()) Text("Chưa có từ nào. Tra từ trong Từ điển rồi bấm \"Lưu vào sổ tay\".", color = Poko.muted,
            modifier = Modifier.padding(16.dp))
        LazyColumn(contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            items(list, key = { it.str("id") }) { w ->
                Card(onClick = { speech.say(w.str("kanji")) }) {
                    Row(verticalAlignment = Alignment.Bottom) {
                        Text(w.str("kanji"), fontSize = 20.sp, fontWeight = FontWeight.Bold, style = TextStyle(localeList = JaLocale))
                        if (w.str("furigana").isNotEmpty() && w.str("furigana") != w.str("kanji"))
                            Text(w.str("furigana"), color = Poko.muted, fontSize = 13.sp, style = TextStyle(localeList = JaLocale),
                                modifier = Modifier.padding(start = 8.dp, bottom = 2.dp))
                        if (w.str("hanViet").isNotEmpty()) Text(w.str("hanViet"), color = Poko.brandDeep, fontSize = 12.sp,
                            modifier = Modifier.padding(start = 8.dp, bottom = 2.dp))
                    }
                    Text(w.str("meaning"), fontSize = 15.sp)
                    if (w.str("example").isNotEmpty()) Text(w.str("example"), fontSize = 14.sp, style = TextStyle(localeList = JaLocale),
                        modifier = Modifier.padding(top = 4.dp))
                    if (w.str("exampleMeaning").isNotEmpty()) Text(w.str("exampleMeaning"), color = Poko.muted, fontSize = 13.sp)
                    // Own line: beside the two buttons it was squeezed to one letter per line on narrow screens with large text.
                    Text("${w.str("level")} · ${name(w)}", color = Poko.muted, fontSize = 12.sp, modifier = Modifier.padding(top = 4.dp))
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.End, verticalAlignment = Alignment.CenterVertically) {
                        TextButton({ onToggle(w.str("id")) }) {
                            Text(if (w.isMastered()) "✓ Đã thuộc" else "Đánh dấu thuộc", color = if (w.isMastered()) Color(0xFF16A34A) else Poko.brandDeep)
                        }
                        // Two taps: a stray tap must not lose a saved word.
                        var sure by remember(w.str("id")) { mutableStateOf(false) }
                        TextButton({ if (sure) onDelete(w.str("id")) else sure = true }) { Text(if (sure) "Xoá thật?" else "Xoá", color = if (sure) Poko.brandDeep else Poko.muted) }
                    }
                }
            }
        }
    }
}

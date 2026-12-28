package app.nihongo.study.nativeapp

import androidx.compose.ui.draw.alpha
import androidx.compose.foundation.layout.wrapContentHeight
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.focus.focusProperties
import androidx.compose.foundation.layout.isImeVisible
import androidx.compose.ui.draw.shadow
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.Spacer
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.text.SpanStyle
import android.content.Context
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.foundation.layout.wrapContentSize
import androidx.compose.foundation.layout.size
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.MutableState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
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
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil3.compose.AsyncImage
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.collectLatest
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.ime
import androidx.compose.foundation.relocation.BringIntoViewRequester
import androidx.compose.foundation.relocation.bringIntoViewRequester
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.platform.LocalDensity
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonPrimitive

/** A Tango lesson ("Sec 1: 時間 (Thời gian)") inside a chapter ("Phần 1: 私たちの毎日"), as on the web. */
data class TangoLesson(val id: String, val level: String, val chapter: String, val name: String)

internal fun parseLessons(text: String) = parseLessons(kotlinx.serialization.json.Json.parseToJsonElement(text))
internal fun parseLessons(e: JsonElement) = e.jsonArray.map { r ->
    val a = r.jsonArray.map { it.jsonPrimitive.content }; TangoLesson(a[0], a[1], a[2], a[3])
}

/** The Lý thuyết hub's Tiếp tục card when Từ vựng was studied last: the deck TangoDeck reopens (level, lesson, mode). */
internal data class VocabResume(val level: String, val lesson: String, val modeName: String, val exercise: Boolean)
private val VOCAB_MODE_NAMES = mapOf("flashcard" to "Lật thẻ", "list" to "Danh sách", "quiz" to "Trắc nghiệm", "cram" to "Luyện gõ",
    "conjugate" to "Chia từ", "sentence" to "Điền từ", "dokkai" to "Đọc hiểu", "build" to "Ghép câu", "write" to "Viết Hán")
/** [last] is ui "theory_last"; level, mode and lesson are TangoDeck's saved "tango_*" values, with its own fallbacks. */
internal fun vocabResume(last: String?, level: String?, mode: String?, lessonId: (String) -> String?, lessons: List<TangoLesson>): VocabResume? {
    if (last != "vocab") return null
    val l = level?.takeIf { it in TANGO_LEVELS } ?: TANGO_LEVELS.first()
    val levelLessons = lessons.filter { it.level == l }
    val lesson = levelLessons.firstOrNull { it.id == lessonId(l) } ?: levelLessons.firstOrNull() ?: return null
    val m = mode?.takeIf { it in VOCAB_MODE_NAMES } ?: "flashcard"
    // Lật thẻ and Danh sách are learning the lesson; the other modes are its exercises.
    return VocabResume(l, lessonTitle(lesson.name), VOCAB_MODE_NAMES.getValue(m), m !in setOf("flashcard", "list"))
}

/** A kanji word question shares its kanji's SRS entry (web: srsKey strips _wN). */
internal fun srsId(id: String) = if (id.startsWith("kj_")) id.replace(Regex("_w\\d+$"), "") else id

internal val TANGO_LEVELS = listOf("N5", "N4", "N3")

/** Practice modes, named and grouped like the web's Từ vựng page. */
/** Per-mode display settings (web: VOCAB_MODE_DEFAULTS): hide what gives the answer away, show what helps. */
class ModeSettings(private val prefs: android.content.SharedPreferences, private val mode: String) {
    // web VOCAB_MODE_DEFAULTS (app "build" is the web's "shadowing" mode, Ghép câu).
    private fun def(k: String) = when (k) {
        "furigana" -> mode in setOf("dokkai", "build")
        "exampleFurigana" -> mode in setOf("flashcard", "quiz", "dokkai", "build")
        "pitch" -> mode == "build"
        "autoAdvance" -> mode == "cram"
        else -> false
    }
    var furigana by mutableStateOf(prefs.getBoolean("vm_${mode}_furigana", def("furigana")))
    var exampleFurigana by mutableStateOf(prefs.getBoolean("vm_${mode}_exampleFurigana", def("exampleFurigana")))
    var pitch by mutableStateOf(prefs.getBoolean("vm_${mode}_pitch", def("pitch")))
    var autoAdvance by mutableStateOf(prefs.getBoolean("vm_${mode}_autoAdvance", def("autoAdvance")))
    var viJp by mutableStateOf(prefs.getBoolean("vm_${mode}_viJp", false))
    fun save() = prefs.edit().putBoolean("vm_${mode}_furigana", furigana).putBoolean("vm_${mode}_exampleFurigana", exampleFurigana).putBoolean("vm_${mode}_pitch", pitch)
        .putBoolean("vm_${mode}_autoAdvance", autoAdvance).putBoolean("vm_${mode}_viJp", viJp).apply()
    /** web handleResetModeDefaults: "Khôi phục mặc định chế độ". */
    fun reset() { furigana = def("furigana"); exampleFurigana = def("exampleFurigana"); pitch = def("pitch"); autoAdvance = def("autoAdvance"); viJp = false; save() }
}

private fun JsonElement?.isMastered() = (this as? JsonPrimitive)?.content == "mastered" || (this as? JsonObject).str("status") == "mastered"

/** Section title without the repeated chapter: "Sec 1: 時間 (Thời gian) · Phần 1: …" → "Sec 1: 時間 (Thời gian)". */
internal fun lessonTitle(name: String) = name.substringBefore(" · ")

/** The Từ vựng tab: level, lesson (chapter → section), practice mode, SRS review — the web's structure. */
@Composable
fun VocabScreen(speech: Speech, modifier: Modifier, focus: String? = null, onFocused: () -> Unit = {}, onPart: ((String) -> Unit)? = null) {
    val context = LocalContext.current
    var all by remember { mutableStateOf<List<Word>>(emptyList()) }
    var lessons by remember { mutableStateOf<List<TangoLesson>>(emptyList()) }
    LaunchedEffect(Unit) {
        all = Words.all(context)
        lessons = kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.IO) {
            parseLessons(context.assets.open("data/tango-lessons.json").use { it.readBytes().decodeToString() })
        }
    }
    TangoDeck(all, lessons, speech, modifier, focus, onFocused, onPart = onPart)
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun TangoDeck(all: List<Word>, lessons: List<TangoLesson>, speech: Speech, modifier: Modifier, focus: String? = null,
                       onFocused: () -> Unit = {}, initialMode: String? = null, initialPicker: Boolean = false,
                       key: String = "tango", levels: List<String> = TANGO_LEVELS, expand: Map<String, List<Word>> = emptyMap(),
                       extra: Pair<String, () -> Unit>? = null, kanjiCards: Map<String, KanjiCard> = emptyMap(),
                       onPart: ((String) -> Unit)? = null) {
    val context = LocalContext.current
    val prefs = remember { context.getSharedPreferences("ui", Context.MODE_PRIVATE) }
    val profile = LocalProfile.current
    val status = profile.map("vocabStatus")
    val verbs = rememberData(null, "data/verbs.json") { it.obj() }
    var level by rememberSaveable { mutableStateOf(prefs.getString("${key}_level", null)?.takeIf { it in levels } ?: levels.first()) }
    var mode by rememberSaveable { mutableStateOf(initialMode ?: prefs.getString("${key}_mode", null) ?: "flashcard") }
    var lessonId by rememberSaveable(level) { mutableStateOf(prefs.getString("${key}_lesson_$level", null)) }
    // The review deck (SRS or Từ khó) is fixed when it starts and saved by id: answering removes words from "due",
    // and coming back from another tab must find the same cards under the saved position.
    var reviewIds by rememberSaveable { mutableStateOf<ArrayList<String>?>(null) }
    var hard by rememberSaveable { mutableStateOf(false) }
    val review = reviewIds != null
    var picker by remember { mutableStateOf(initialPicker) }
    var startAt by remember { mutableIntStateOf(0) }
    var session by rememberSaveable { mutableIntStateOf(0) } // a new deck (lesson, mode, review) restarts the practice

    // Opening Từ vựng makes it the last Lý thuyết part: the hub's Tiếp tục card then comes back here.
    LaunchedEffect(Unit) { if (key == "tango") prefs.edit().putString("theory_last", "vocab").apply() }

    fun savePos(l: String, m: String, id: String?) =
        prefs.edit().putString("${key}_level", l).putString("${key}_mode", m).apply { if (id != null) putString("${key}_lesson_$l", id) }.apply()

    // Opened from the widget or a notification: that word's lesson, as a flashcard.
    LaunchedEffect(focus, all) {
        val w = all.firstOrNull { it.id == focus } ?: return@LaunchedEffect
        savePos(w.level, "flashcard", w.lessonId) // changing level reads the lesson from here again
        level = w.level; lessonId = w.lessonId; mode = "flashcard"; reviewIds = null
        startAt = all.filter { it.lessonId == w.lessonId }.indexOf(w).coerceAtLeast(0); session++
        onFocused()
    }
    val levelLessons = remember(lessons, level) { lessons.filter { it.level == level } }
    val lesson = levelLessons.firstOrNull { it.id == lessonId } ?: levelLessons.firstOrNull()
    val due = remember(all, level, status) { all.filter { it.level == level && Srs.isDue(status[it.id] as? JsonObject) } }
    val hardOnes = remember(all, level, status) { Srs.hard(all.filter { it.level == level }, status) }
    val reviewDeck = remember(all, reviewIds) { val byId = all.associateBy { it.id }; reviewIds.orEmpty().mapNotNull { byId[it] } }
    val deck = remember(all, lesson, review, reviewDeck) { if (review) reviewDeck else all.filter { it.lessonId == lesson?.id } }
    if (picker) {
        BackHandler { picker = false }
        LessonPicker(levelLessons, all, status, lesson?.id, modifier) { id -> lessonId = id; reviewIds = null; startAt = 0; session++; picker = false; savePos(level, mode, id) }
        return
    }
    // While typing, only the lesson title and the practice stay above the field (the filter and the mode bar come back with the keyboard closed).
    val typing = WindowInsets.isImeVisible
    var filters by remember { mutableStateOf(false) }
    Column(modifier.fillMaxSize()) {
        // Tapping the open review again closes it.
        val toggle = { words: List<Word>, isHard: Boolean ->
            reviewIds = if (review && hard == isHard) null else ArrayList(words.map { it.id }); hard = isHard; startAt = 0; session++
        }
        val partLabel = mapOf("tango" to "Từ vựng", "kanji" to "Kanji")[key]?.takeIf { onPart != null }
        if (filters) DeckFilters(partLabel, onPart, levels, if (review) null else level, review && !hard, review && hard, due.size, hardOnes.size, { filters = false },
            onLevel = { l -> level = l; reviewIds = null; startAt = 0; session++; savePos(l, mode, null) },
            onSrs = { if (due.isNotEmpty() || review && !hard) toggle(due, false) }, onHard = { toggle(hardOnes, true) })
        if (!typing) Row(Modifier.padding(horizontal = 12.dp), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            val now = if (review) (if (hard) "💪 Từ khó" else "Ôn tập SRS") else level
            WebChip(true, listOfNotNull(partLabel, now).joinToString(" · ") + " ▾") { filters = true }
            extra?.let { (label, onClick) -> TangoChip(false, label, onClick) }
        }
        if (!review && lesson != null) {
            val i = levelLessons.indexOf(lesson)
            val done = deck.count { status[it.id].isMastered() }
            Row(Modifier.fillMaxWidth().padding(horizontal = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                TextButton({ levelLessons.getOrNull(i - 1)?.let { lessonId = it.id; startAt = 0; session++; savePos(level, mode, it.id) } }, Modifier.a11y("Bài trước"), enabled = i > 0) { Text("‹", fontSize = 22.sp) }
                Column(Modifier.weight(1f).clip(RoundedCornerShape(12.dp)).clickable { picker = true }.padding(4.dp)) {
                    Text(lessonTitle(lesson.name), fontWeight = FontWeight.Bold, fontSize = 15.sp, maxLines = 1, overflow = TextOverflow.Ellipsis, style = TextStyle(localeList = JaLocale))
                    Text("${lesson.chapter.substringBefore(" (")} · ${deck.size} ${if (key == "kanji") "chữ" else "từ"} · đã thuộc $done ▾", color = Poko.muted, fontSize = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis, style = TextStyle(localeList = JaLocale))
                }
                TextButton({ levelLessons.getOrNull(i + 1)?.let { lessonId = it.id; startAt = 0; session++; savePos(level, mode, it.id) } }, Modifier.a11y("Bài tiếp theo"), enabled = i < levelLessons.size - 1) { Text("›", fontSize = 22.sp) }
            }
        } else if (review) Text(if (hard) "Những từ $level bạn hay trả lời sai nhất · ${reviewDeck.size} từ" else "Ôn tập các từ $level đến hạn theo lịch SRS · ${reviewDeck.size} từ", color = Poko.muted, fontSize = 12.sp,
            modifier = Modifier.padding(horizontal = 16.dp))
        if (!typing) TangoModeBar(key == "kanji", mode, Modifier.padding(horizontal = 12.dp)) { id -> mode = id; startAt = 0; session++; savePos(level, id, null) }
        if (deck.isEmpty()) {
            Text(if (review && all.isNotEmpty()) "Không còn từ nào đến hạn ôn. Giỏi lắm!" else "Đang tải từ vựng…", color = Poko.muted, modifier = Modifier.padding(24.dp))
            return@Column
        }
        val deckName = if (review) (if (hard) "Từ khó của bạn" else "Ôn tập SRS") else lesson?.let { lessonTitle(it.name) }.orEmpty()
        val onFinished = {
            // Từ khó can be repeated at will, so finishing it gives no lesson bonus.
            val id = if (review) (if (hard) null else "SRS_REVIEW") else lesson?.id
            if (review) { reviewIds = null; session++ }
            id
        }
        key(session, mode) {
            when (mode) {
                "list" -> WordList(deck, status, Modifier.weight(1f), all, kanjiCards, jump = { w ->
                    // web jumpToVocabularyById: a word of this lesson opens at once; one of another lesson opens that lesson.
                    if (w in deck) startAt = deck.indexOf(w)
                    else { val l = w.level.takeIf { it in levels } ?: level; savePos(l, "flashcard", w.lessonId); level = l; lessonId = w.lessonId; reviewIds = null; startAt = all.filter { it.lessonId == w.lessonId }.indexOf(w).coerceAtLeast(0) }
                    mode = "flashcard"; session++
                }) { startAt = it; mode = "flashcard"; session++ }
                "conjugate" -> ConjugateMode(if (review) emptyList() else parseVerbs(verbs?.get(lesson?.id)), Modifier.weight(1f))
                else -> Practice(mode, if (mode == "flashcard" || expand.isEmpty()) deck else remember(deck) { deck.flatMap { expand[it.id] ?: listOf(it) } },
                    startAt, deckName, onFinished, speech, prefs, Modifier.weight(1f))
            }
        }
    }
}

@Composable
private fun TangoChip(selected: Boolean, label: String, onClick: () -> Unit) =
    WebChip(selected, label, onClick)

/** The one filter button's choices: the Lý thuyết part (when the deck is one), the level, and the SRS / Từ khó review. A pick closes it. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun DeckFilters(part: String?, onPart: ((String) -> Unit)?, levels: List<String>, level: String?, srs: Boolean, hardOn: Boolean, due: Int, hard: Int,
                        close: () -> Unit, onLevel: (String) -> Unit, onSrs: () -> Unit, onHard: () -> Unit) {
    @Composable fun Group(title: String, chips: @Composable () -> Unit) {
        Text(title, fontSize = 12.sp, fontWeight = FontWeight.Bold, color = Poko.muted)
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) { chips() }
    }
    androidx.compose.material3.AlertDialog(close, confirmButton = { TextButton(close) { Text("Đóng") } }, containerColor = Poko.card,
        text = { Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            if (part != null && onPart != null) Group("Phần học") {
                listOf("grammar" to "Ngữ pháp", "vocab" to "Từ vựng", "kanji" to "Kanji", "keigo" to "Kính ngữ").forEach { (id, label) ->
                    WebChip(label == part, label) { close(); if (label != part) onPart(id) }
                }
            }
            Group("Cấp độ") { levels.forEach { l -> WebChip(l == level, l) { close(); onLevel(l) } } }
            Group("Ôn tập") {
                WebChip(srs, "Ôn tập SRS ($due)") { close(); onSrs() }
                if (hard > 0 || hardOn) WebChip(hardOn, "💪 Từ khó ($hard)") { close(); onHard() }
            }
        } })
}

/** Lessons of a level grouped by chapter, with progress, like the web's lesson selector. */
@Composable
private fun LessonPicker(lessons: List<TangoLesson>, all: List<Word>, status: JsonObject, current: String?, modifier: Modifier, onPick: (String) -> Unit) {
    var q by remember { mutableStateOf("") }
    val counts = remember(all, status) {
        all.groupBy { it.lessonId }.mapValues { (_, ws) -> ws.size to ws.count { status[it.id].isMastered() } }
    }
    Column(modifier.fillMaxSize()) {
        WebSearch(q, { q = it }, "Tìm bài học…", Modifier.padding(12.dp))
        val shown = lessons.filter { q.isBlank() || it.name.contains(q.trim(), true) || it.chapter.contains(q.trim(), true) }
        LazyColumn(contentPadding = PaddingValues(12.dp, 0.dp, 12.dp, 16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            shown.groupBy { it.chapter }.forEach { (chapter, ls) ->
                item(key = "c$chapter") { Text(chapter, fontWeight = FontWeight.Bold, color = Poko.brandDeep, fontSize = 13.sp, style = TextStyle(localeList = JaLocale), modifier = Modifier.padding(top = 10.dp)) }
                items(ls, key = { it.id }) { l ->
                    val (n, m) = counts[l.id] ?: (0 to 0)
                    Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(if (l.id == current) Poko.brand.copy(alpha = 0.12f) else Poko.card)
                        .clickable { onPick(l.id) }.padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
                        Text(lessonTitle(l.name), Modifier.weight(1f), fontSize = 15.sp, style = TextStyle(localeList = JaLocale))
                        Text(if (n > 0 && m == n) "✓ $n" else "$m/$n", color = if (n > 0 && m == n) Poko.success else Poko.muted, fontSize = 12.sp)
                    }
                }
            }
        }
    }
}

@Composable
private fun WordList(items: List<Word>, status: JsonObject, modifier: Modifier, all: List<Word>, kanjiCards: Map<String, KanjiCard>, jump: (Word) -> Unit, onOpen: (Int) -> Unit) {
    var kanji by remember { mutableStateOf<String?>(null) }
    kanji?.let { KanjiDetailDialog(it, all, { kanji = null }, jump) }
    val context = LocalContext.current
    val profile = LocalProfile.current
    var table by remember { mutableStateOf<Map<String, KanjiLocalInfo>?>(null) }
    LaunchedEffect(Unit) { table = runCatching { KanjiLocal.load(context) }.getOrNull() }
    // ♥ like the web: saves the word to the "Yêu thích" notebook (Sổ tay); in Sổ tay itself it removes the word.
    fun toggleFav(w: Word, saved: JsonObject?) = when {
        w.id.startsWith("my_") -> MyWords.delete(profile, w.id.removePrefix("my_"))
        saved != null -> MyWords.delete(profile, saved.str("id"))
        else -> MyWords.add(profile, mapOf("kanji" to w.word, "furigana" to w.reading, "meaning" to w.meaning, "hanViet" to w.hanViet,
            "example" to w.example, "exampleMeaning" to w.exampleVi, "level" to w.level, "source" to "lesson"))
    }
    var q by rememberSaveable { mutableStateOf("") }
    val k = q.trim().lowercase()
    val shown = items.withIndex().filter { k.isEmpty() || k in it.value.searchKey }
    Column(modifier) {
        WebSearch(q, { q = it }, "Tìm từ, cách đọc, nghĩa…", Modifier.padding(horizontal = 12.dp))
        LazyColumn(contentPadding = PaddingValues(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            items(shown, key = { it.value.id }) { (i, w) ->
                // web VocabListItemCard (kanji cards keep the app's own row); Android: tapping the card opens it as a flashcard.
                val kc = kanjiCards[w.id]
                val hvWord = { t: String -> t.filter { c -> c in '\u4e00'..'\u9faf' }.mapNotNull { c -> table?.let { KanjiLocal.get(it, c.toString()).hanViet.takeIf { h -> h != c.toString() } } }.joinToString(" ") }
                if (kc != null) {
                    val saved = MyWords.all(profile).firstOrNull { it.str("notebookId") == "default_fav" && it.str("kanji") == w.word }
                    KanjiListCard(w, kc, i + 1, status[w.id].isMastered(), saved != null, hvWord, onStar = { toggleFav(w, saved) }, onKanji = { kanji = it },
                        links = { WordLinksBar(w) { kanji = it } }) { onOpen(i) }
                    return@items
                }
                if (!w.id.startsWith("kj_")) {
                    val saved = MyWords.all(profile).firstOrNull { it.str("notebookId") == "default_fav" && it.str("kanji") == w.word }
                    VocabListCard(w, w.number.takeIf { it > 0 } ?: (i + 1), status[w.id].isMastered(), saved != null || w.id.startsWith("my_"),
                        { c -> table?.let { KanjiLocal.get(it, c.toString()).hanViet.takeIf { h -> h != c.toString() } }.orEmpty() },
                        onStar = { toggleFav(w, saved) }, onKanji = { kanji = it }, links = { WordLinksBar(w) { kanji = it } }) { onOpen(i) }
                    return@items
                }
                Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(Poko.card)) {
                Row(Modifier.fillMaxWidth().clickable { onOpen(i) }.padding(12.dp),
                    verticalAlignment = Alignment.CenterVertically) {
                    if (w.image != null) AsyncImage(w.image, null, contentScale = ContentScale.Crop,
                        modifier = Modifier.padding(end = 12.dp).heightIn(max = 52.dp).aspectRatio(1f).clip(RoundedCornerShape(12.dp)).background(Poko.cream))
                    Column(Modifier.weight(1f)) {
                        RubyText(w.wordRuby, size = 19.sp, bold = true)
                        Text(listOf(w.hanViet, w.meaning).filter { it.isNotEmpty() }.joinToString(" · "), color = Poko.muted, fontSize = 14.sp, maxLines = 2)
                    }
                    when {
                        status[w.id].isMastered() -> Text("✓", color = Poko.success, fontWeight = FontWeight.Bold)
                        Srs.isDue(status[w.id] as? JsonObject) -> Text("ôn", color = Poko.brandDeep, fontSize = 12.sp)
                    }
                }
                // web VocabListItemCard: the word's links to kanji, grammar, reading and dictation lessons.
                WordLinksBar(w) { kanji = it }
                }
            }
        }
    }
}

/** One practice run over a deck: the mode's view, a progress line, settings, and the end-of-lesson reward. */
@Composable
private fun Practice(mode: String, deck: List<Word>, startAt: Int, deckName: String, onFinished: () -> String?, speech: Speech,
                     prefs: android.content.SharedPreferences, modifier: Modifier) {
    val profile = LocalProfile.current
    val settings = remember(mode) { ModeSettings(prefs, mode) }
    var shuffle by rememberSaveable { mutableStateOf(false) }
    // The shuffled order is saved by id: reshuffling after rotation would put another word under the saved index.
    val orderIds = rememberSaveable(deck.size, deck.firstOrNull()?.id, shuffle) { ArrayList(if (shuffle) deck.shuffled().map { it.id } else emptyList()) }
    val order = remember(deck, orderIds) { if (orderIds.isEmpty()) deck else deck.associateBy { it.id }.let { m -> orderIds.mapNotNull { m[it] } } }
    var index by rememberSaveable { mutableIntStateOf(startAt.coerceIn(0, (deck.size - 1).coerceAtLeast(0))) }
    var options by remember { mutableStateOf(false) }
    // Tự động lật and the Từ đơn / Ví dụ tab belong to the run, not to one card.
    val auto = rememberSaveable { mutableStateOf(false) }
    val view = rememberSaveable { mutableStateOf("word") }
    val w = order.getOrNull(index) ?: return
    // What the celebration at the end shows; a new order starts a new run.
    var run by remember(order) { mutableStateOf(LessonRun()) }
    val next: () -> Unit = {
        run.leave()
        if (index < order.size - 1) index++ else {
            // Web: +50 EXP the first time a lesson is finished; an SRS review always counts.
            val id = onFinished()
            val doneList = profile.list("completedLessons").mapNotNull { (it as? JsonPrimitive)?.content }
            val first = id == "SRS_REVIEW" || (id != null && id !in doneList)
            profile.rewards.tryEmit(run.done(deckName, order.size, if (first) 50 else 0)) // before earnXp, so a level-up shows after it
            if (first) profile.earnXp(50)
            if (id != null && id != "SRS_REVIEW" && id !in doneList)
                profile.setField("completedLessons", JsonArray((doneList + id).map(::JsonPrimitive)))
            run = LessonRun()
            auto.value = false
            index = 0
        }
    }
    /** SM-2 review like the web, plus the per-question EXP (once per question per day). */
    val answer: (Boolean, String) -> Unit = { correct, key ->
        run.answer(index, correct)
        Sfx.play(correct)
        profile.setStatus("vocabStatus", srsId(w.id), Srs.review(profile.map("vocabStatus")[srsId(w.id)] as? JsonObject, correct))
        profile.rewardAnswer(key, correct)
    }
    Column(modifier) {
        Row(Modifier.fillMaxWidth().padding(horizontal = 12.dp), verticalAlignment = Alignment.CenterVertically) {
            // Lật thẻ shows the count between ✗ and ✓ like the web.
            if (mode != "flashcard") Text("${index + 1} / ${order.size}", color = Poko.muted, fontSize = 13.sp, maxLines = 1, softWrap = false)
            Box(Modifier.weight(1f))
            TextButton({ index = 0; run = LessonRun() }, Modifier.defaultMinSize(36.dp, 36.dp), contentPadding = PaddingValues(6.dp)) { Text("↺", fontSize = 18.sp, modifier = Modifier.a11y("Học lại từ đầu")) }
            TextButton({ shuffle = !shuffle; index = 0 }, Modifier.defaultMinSize(36.dp, 36.dp).semantics { selected = shuffle }, contentPadding = PaddingValues(6.dp)) { Text("🔀", fontSize = 16.sp, color = if (shuffle) Poko.success else Poko.muted, modifier = Modifier.a11y("Đổi thứ tự ngẫu nhiên")) }
            TextButton({ options = !options }, Modifier.defaultMinSize(36.dp, 36.dp), contentPadding = PaddingValues(6.dp)) { Text("⚙", fontSize = 18.sp, color = if (options) Color(0xFFF59E0B) else Poko.muted, modifier = Modifier.a11y("Tùy chọn hiển thị & Cài đặt")) }
        }
        androidx.compose.material3.LinearProgressIndicator({ (index + 1f) / order.size }, Modifier.fillMaxWidth().padding(horizontal = 16.dp),
            color = Poko.brand, trackColor = Poko.line)
        if (options) ModeOptions(mode, settings)
        Box(Modifier.weight(1f)) {
            // Gõ từ keeps one text field across words, so the keyboard stays open from word to word.
            if (mode == "cram") Cram(w, { ok ->
                run.answer(index, ok)
                Buddy.react(ok)
                profile.setStatus("vocabStatus", srsId(w.id), Srs.review(profile.map("vocabStatus")[srsId(w.id)] as? JsonObject, ok))
                if (ok) profile.earnXp(20)
            }, next)
            else key(w.id, index) {
                when (mode) {
                    "flashcard" -> Flashcard(w, settings, speech, { index = (index - 1).coerceAtLeast(0) }, next, pos = "${index + 1} / ${order.size}", autoState = auto, viewState = view) { known ->
                        profile.setStatus("vocabStatus", srsId(w.id), Srs.review(profile.map("vocabStatus")[srsId(w.id)] as? JsonObject, known))
                        run.answer(index, known)
                        Buddy.react(known)
                        profile.earnXp(if (known) 10 else 2)
                        next()
                    }
                    "quiz" -> Quiz(w, order, settings, speech, answer, next)
                    "dokkai" -> Dokkai(w, order, settings, speech, answer, next)
                    // Web: typing the reading gives 20 EXP and an SM-2 review (Gõ từ, above); Điền từ is practice only.
                    // Web: Ghép câu gives 25 EXP when the pieces make the example sentence.
                    "build" -> BuildSentence(w, speech, { run.answer(index, it); if (it) profile.earnXp(25) }, next)
                    "write" -> KanjiWrite(w, next)
                    else -> Sentence(w, speech, { run.answer(index, it) }, next)
                }
            }
        }
    }
}

/** web "Tùy chọn hiển thị & Cài đặt" deck: mode banner with its tip, Khôi phục mặc định chế độ, then the toggles.
 *  Android: no "Phím tắt" block (phones have no keyboard shortcuts) and no "Góp ý" (the web form sends nothing). */
@OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)
@Composable
private fun ModeOptions(mode: String, s: ModeSettings) = Column(Modifier.fillMaxWidth().padding(12.dp, 4.dp)
    .background(Poko.card, RoundedCornerShape(14.dp)).border(1.dp, Poko.line, RoundedCornerShape(14.dp)).padding(12.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
    val name = when (mode) { "flashcard" -> "Lật thẻ"; "quiz" -> "Trắc nghiệm"; "cram" -> "Luyện gõ"; "sentence" -> "Điền từ"; "write" -> "Viết Hán"; "dokkai" -> "Đọc hiểu"; else -> "Ghép câu" }
    Column {
        Text("Chế độ $name", color = Poko.ink, fontWeight = FontWeight.Bold, fontSize = 13.sp)
        when (mode) {
            "flashcard" -> "💡 Bật Furigana & Dấu nhấn âm điệu để ghi nhớ chữ Nhật và âm đọc chuẩn xác nhất."
            "quiz" -> "💡 Chọn sai thì được chọn lại. Tắt Tự chuyển câu để bạn thoải mái xem đáp án, Hán tự và giải thích chi tiết."
            "cram" -> "💡 Bật Tự chuyển câu khi gõ đúng. Tạm ẩn Furigana từ khi gõ để kiểm tra khả năng nhớ mặt chữ."
            "dokkai" -> "💡 Bật Furigana câu ví dụ & từ vựng để hỗ trợ việc đọc hiểu ngữ cảnh dễ dàng."
            "build" -> "💡 Bật Furigana và Biểu đồ cao độ Pitch Accent để luyện ngữ điệu giọng chuẩn."
            else -> null
        }?.let { Text(it, color = Poko.muted, fontSize = 12.sp, lineHeight = 17.sp) }
    }
    Text("↺ Khôi phục mặc định chế độ", color = Poko.ink, fontSize = 12.sp, fontWeight = FontWeight.Bold, modifier = Modifier.clip(RoundedCornerShape(10.dp)).background(Poko.soft)
        .border(1.dp, Poko.line, RoundedCornerShape(10.dp)).clickable(role = Role.Button) { s.reset() }.padding(12.dp, 6.dp).a11y("Khôi phục thiết lập tối ưu cho chế độ này"))
    // Web on-state: bg-x-950/80 + text-x-300 + border-x-500; the site theme repaints the first two as 12% of its hue over surface and the hue itself.
    @Composable fun Opt(label: String, on: Boolean, dot: Color, hue: Color, desc: String, set: () -> Unit) = Row(Modifier.clip(RoundedCornerShape(12.dp)).background(if (on) androidx.compose.ui.graphics.lerp(Poko.card, hue, 0.12f).copy(alpha = 0.8f) else Poko.cream)
        .border(1.dp, if (on) dot else Poko.line, RoundedCornerShape(12.dp)).clickable(role = Role.Switch) { set(); s.save() }.padding(12.dp, 6.dp).semantics { contentDescription = desc; selected = on },
        verticalAlignment = Alignment.CenterVertically) {
        Text(label, color = if (on) hue else Poko.muted, fontSize = 12.sp, fontWeight = FontWeight.Bold)
        Box(Modifier.padding(start = 8.dp).size(8.dp).clip(CircleShape).background(if (on) dot else Poko.muted.copy(alpha = 0.5f)))
    }
    androidx.compose.foundation.layout.FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        if (mode !in setOf("cram", "write", "sentence", "build"))
            Text(if (s.viJp) "🇻🇳➔🇯🇵 Việt-Nhật" else "🇯🇵➔🇻🇳 Nhật-Việt", color = if (s.viJp) Poko.brand else Poko.info, fontSize = 12.sp, fontWeight = FontWeight.Bold,
                modifier = Modifier.clip(RoundedCornerShape(12.dp)).background(androidx.compose.ui.graphics.lerp(Poko.card, if (s.viJp) Poko.brand else Poko.info, 0.12f).copy(alpha = 0.8f))
                    .border(1.dp, if (s.viJp) Color(0xFFA855F7) else Color(0xFF0EA5E9), RoundedCornerShape(12.dp))
                    .clickable(role = Role.Button) { s.viJp = !s.viJp; s.save() }.padding(12.dp, 6.dp).a11y("Đổi chiều học: Nhật - Việt hoặc Việt - Nhật"))
        if (mode != "flashcard") Opt("⏩ Tự chuyển câu", s.autoAdvance, Color(0xFF10B981), Poko.success, "Tự động chuyển câu tiếp theo sau khi trả lời") { s.autoAdvance = !s.autoAdvance }
        if (mode != "sentence") Opt("Furigana từ", s.furigana, Color(0xFFF59E0B), Poko.accent, "Bật/Tắt Furigana âm đọc trên Kanji của từ") { s.furigana = !s.furigana }
        Opt("Furigana ví dụ", s.exampleFurigana, Color(0xFFF59E0B), Poko.accent, "Bật/Tắt Furigana âm đọc trong câu ví dụ") { s.exampleFurigana = !s.exampleFurigana }
        Opt("Dấu nhấn âm", s.pitch, Color(0xFF38BDF8), Poko.info, "Bật/Tắt biểu đồ dấu nhấn cao độ Pitch Accent") { s.pitch = !s.pitch }
    }
}

/** The answer side shared by the modes: word with reading, Hán Việt, meaning, example. */
@Composable
private fun AnswerFace(w: Word, s: ModeSettings, speech: Speech) = Column(horizontalAlignment = Alignment.CenterHorizontally) {
    RubyText(w.wordRuby, size = 34.sp, bold = true)
    if (s.pitch) Box(Modifier.padding(top = 2.dp)) { PitchAccentDisplay(w.word, w.reading, w.meaning) }
    if (w.hanViet.isNotEmpty()) Text(w.hanViet.uppercase(), color = Poko.success, fontWeight = FontWeight.SemiBold, fontSize = 14.sp)
    Text(w.meaning, fontSize = 17.sp, fontWeight = FontWeight.Bold, color = Poko.success, textAlign = TextAlign.Center, modifier = Modifier.padding(top = 4.dp))
    SpeakIcon("Phát âm từ vựng") { speech.sayWord(w, false) }
    // Web: the example sits under a thin rule, left aligned, with its 🔊 at the right.
    if (w.exampleRuby.isNotEmpty()) Column(Modifier.fillMaxWidth().padding(top = 8.dp)) {
        Box(Modifier.fillMaxWidth().height(1.dp).background(Poko.line))
        Row(Modifier.padding(top = 12.dp)) {
            RubyText(w.exampleRuby, Modifier.weight(1f), size = 17.sp, rubyColor = Poko.muted, furigana = s.exampleFurigana)
            SpeakIcon("Phát âm câu ví dụ") { speech.sayWord(w, true) }
        }
        if (w.exampleVi.isNotEmpty()) Text(w.exampleVi, color = Poko.muted, fontSize = 12.sp, lineHeight = 18.sp, modifier = Modifier.padding(top = 8.dp))
    }
}

@Composable
private fun SpeakIcon(label: String, onClick: () -> Unit) = Text("🔊", fontSize = 16.sp, color = Poko.muted,
    modifier = Modifier.clip(RoundedCornerShape(6.dp)).clickable(role = Role.Button, onClick = onClick).padding(6.dp).a11y(label))

/** Lật thẻ: tap to flip; tabs Từ / Câu ví dụ; Chưa thuộc / Đã thuộc rate the card (SM-2, 10 or 2 EXP) and move on. */
@Composable
@OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)
internal fun Flashcard(w: Word, s: ModeSettings, speech: Speech, prev: () -> Unit, next: () -> Unit, startFlipped: Boolean = false, pos: String = "", startView: String = "word",
                       autoState: MutableState<Boolean> = rememberSaveable { mutableStateOf(false) }, viewState: MutableState<String> = rememberSaveable { mutableStateOf(startView) }, mark: (Boolean) -> Unit) {
    var flipped by remember { mutableStateOf(startFlipped) }
    var view by viewState
    var auto by autoState
    // Tự động lật: show the front, flip, then go on.
    LaunchedEffect(auto, flipped) {
        if (!auto) return@LaunchedEffect
        delay(2500)
        if (!flipped) flipped = true else next()
    }
    val profile = LocalProfile.current
    val saved = if (w.id.startsWith("my_")) null else MyWords.all(profile).firstOrNull { it.str("notebookId") == "default_fav" && it.str("kanji") == w.word }
    // Web layout: one block = card face (☆ top right, ‹ › at the sides) + a control bar (tabs · ✗ n/total ✓ · tools).
    Column(Modifier.fillMaxSize().padding(12.dp, 4.dp).verticalScroll(rememberScrollState())) {
    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(8.dp)).background(Poko.card).border(1.dp, Poko.line, RoundedCornerShape(8.dp))) {
        var drag by remember { mutableStateOf(0f) }
        Box(Modifier.fillMaxWidth()
            // Vuốt phải = đã thuộc, vuốt trái = chưa thuộc (web: offset > 90px).
            .pointerInput(w.id) { detectHorizontalDragGestures(onDragEnd = { if (drag > 90) mark(true) else if (drag < -90) mark(false); drag = 0f },
                onDragCancel = { drag = 0f }) { _, d -> drag += d } }
            .clickable { flipped = !flipped }) {
            FlipFaces(flipped, Modifier.fillMaxWidth().heightIn(min = 250.dp), front = {
                Column(Modifier.fillMaxWidth().padding(horizontal = 48.dp, vertical = 40.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                    if (view == "word" && w.image != null) AsyncImage(w.image, null, contentScale = ContentScale.Crop,
                        modifier = Modifier.fillMaxWidth(0.6f).aspectRatio(1f).clip(RoundedCornerShape(20.dp)).background(Poko.cream))
                    when {
                        // Web: the example front is a cloze (studied word as ＿) over its translation.
                        view == "example" && w.exampleRuby.isNotEmpty() -> {
                            val blank = remember(w.id) { findBlank(w.example, w) }
                            if (blank == null) RubyText(w.exampleRuby, size = 20.sp, rubyColor = Poko.muted, furigana = s.exampleFurigana, center = true)
                            else {
                                val (before, target, after) = blank
                                val rubies = if (w.exampleRuby.joinToString("") { it.base } == w.example) cutRuby(w.exampleRuby, before.length, before.length + target.length)
                                    else listOf(Ruby(before, null), Ruby(after, null))
                                val n = target.replace(Regex("\\s"), "").let { it.codePointCount(0, it.length) }
                                RubyText(rubies, size = 20.sp, rubyColor = Poko.muted, furigana = s.exampleFurigana, insertAt = before.length, center = true,
                                    insert = { Text("＿".repeat(n), fontSize = 20.sp) })
                            }
                            if (w.exampleVi.isNotEmpty()) Text(w.exampleVi, color = Poko.muted, fontSize = 13.sp, textAlign = TextAlign.Center, modifier = Modifier.padding(top = 16.dp))
                        }
                        s.viJp -> Text(w.meaning, fontSize = 24.sp, fontWeight = FontWeight.ExtraBold, color = Poko.info, textAlign = TextAlign.Center, modifier = Modifier.padding(top = 8.dp))
                        else -> { RubyText(w.wordRuby, size = 36.sp, bold = true, furigana = s.furigana, modifier = Modifier.padding(top = 8.dp))
                            if (s.pitch) Box(Modifier.padding(top = 2.dp)) { PitchAccentDisplay(w.word, w.reading, w.meaning) } }
                    }
                    Box(Modifier.padding(top = 16.dp)) { SpeakIcon("Phát âm") { speech.sayWord(w, view == "example" && w.example.isNotEmpty()) } }
                }
            }, back = { Box(Modifier.fillMaxWidth().padding(horizontal = 48.dp, vertical = 24.dp), contentAlignment = Alignment.Center) { AnswerFace(w, s, speech) } })
            if (!w.id.startsWith("my_")) Text(if (saved != null) "★" else "☆", fontSize = 24.sp, color = if (saved != null) Color(0xFFF59E0B) else Poko.muted,
                modifier = Modifier.align(Alignment.TopEnd).padding(8.dp).size(40.dp).clip(CircleShape).clickable(role = Role.Button) {
                    if (saved != null) MyWords.delete(profile, saved.str("id"))
                    else MyWords.add(profile, mapOf("kanji" to w.word, "furigana" to w.reading, "meaning" to w.meaning, "hanViet" to w.hanViet,
                        "example" to w.example, "exampleMeaning" to w.exampleVi, "level" to w.level, "source" to "lesson"))
                }.wrapContentSize().a11y(if (saved != null) "Bỏ yêu thích" else "Yêu thích"))
            listOf(Alignment.CenterStart to ("‹" to prev), Alignment.CenterEnd to ("›" to next)).forEach { (at, b) ->
                Text(b.first, fontSize = 22.sp, color = Poko.muted, modifier = Modifier.align(at).padding(8.dp).size(36.dp).clip(CircleShape).background(Poko.soft)
                    .clickable(role = Role.Button, onClick = b.second).wrapContentSize().a11y(if (b.first == "‹") "Thẻ trước" else "Thẻ tiếp theo"))
            }
        }
        Box(Modifier.fillMaxWidth().height(1.dp).background(Poko.line))
        Row(Modifier.fillMaxWidth().padding(8.dp).heightIn(min = 40.dp),
            verticalAlignment = Alignment.CenterVertically) {
            listOf("word" to "Từ đơn", "example" to "Ví dụ").forEach { (v, label) ->
                Text(label, fontSize = 12.sp, color = if (view == v) Poko.onBrand else Poko.muted, modifier = Modifier.clip(RoundedCornerShape(6.dp))
                    .background(if (view == v) Poko.brand else Color.Transparent).clickable(role = Role.Button) { view = v; flipped = false }
                    .semantics { selected = view == v }.padding(8.dp, 4.dp))
            }
            Box(Modifier.weight(1f))
            Text("✗", fontSize = 18.sp, fontWeight = FontWeight.Bold, color = Poko.error, modifier = Modifier.size(36.dp).clip(RoundedCornerShape(8.dp))
                .background(Poko.errorSoft).clickable(role = Role.Button) { mark(false) }.wrapContentSize().a11y("Chưa thuộc"))
            Text(pos, fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = Poko.ink, maxLines = 1, softWrap = false, modifier = Modifier.padding(horizontal = 10.dp))
            Text("✓", fontSize = 18.sp, fontWeight = FontWeight.Bold, color = Poko.success, modifier = Modifier.size(36.dp).clip(RoundedCornerShape(8.dp))
                .background(Poko.successSoft).clickable(role = Role.Button) { mark(true) }.wrapContentSize().a11y("Đã thuộc"))
            Box(Modifier.weight(1f))
            Text(if (auto) "⏸" else "▶", fontSize = 16.sp, color = if (auto) Color(0xFFF59E0B) else Poko.muted, modifier = Modifier.size(32.dp, 36.dp)
                .clip(RoundedCornerShape(6.dp)).clickable(role = Role.Button) { auto = !auto }.semantics { selected = auto }.wrapContentSize()
                .a11y(if (auto) "Dừng tự động lật thẻ" else "Tự động lật thẻ"))
        }
    }
    }
}

/** Meaning without the "· thể từ điển: …" note, and its core sense, to keep two options with the same sense apart. */
private fun quizMeaning(m: String) = m.replace(Regex("\\s*·\\s*thể từ điển:.*$"), "").trim()
private fun meaningCore(m: String) = quizMeaning(m).split('(', '（')[0].trim().lowercase()

/** Four options: the answer and three others from the deck with a different value (and sense). */
internal fun quizOptions(w: Word, deck: List<Word>, value: (Word) -> String): List<String> {
    val right = value(w)
    val others = deck.asSequence().filter { it.id != w.id && value(it).isNotEmpty() && value(it) != right && meaningCore(it.meaning) != meaningCore(w.meaning) }
        .map(value).distinct().toList().shuffled().take(3)
    return (others + right).shuffled()
}

@Composable
private fun OptionButtons(opts: List<String>, right: String, picked: String?, ja: Boolean, hidden: List<String> = emptyList(), missed: List<String> = emptyList(), grid: Boolean = false, onPick: (String) -> Unit) =
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        // Web quiz choices (2×2 grid) under the site theme: soft 70% + line; right 12% success with emerald-500 border, wrong 12% error with rose-500,
        // the rest faded; 50/50 leaves the removed ones struck through and faded; a wrong pick (missed) stays red and struck through while the learner tries again.
        opts.withIndex().chunked(if (grid) 2 else 1).forEach { row ->
            Row(Modifier.fillMaxWidth().height(androidx.compose.foundation.layout.IntrinsicSize.Min), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                row.forEach { (i, o) ->
                    val gone = o in hidden
                    val (bg, line, ink) = when {
                        o in missed -> Triple(androidx.compose.ui.graphics.lerp(Poko.card, Poko.error, 0.12f).copy(alpha = 0.7f), Color(0xFFF43F5E), Poko.error)
                        picked == null && gone -> Triple(Poko.card.copy(alpha = 0.4f), Poko.line.copy(alpha = 0.4f), Color(0xFF64748B))
                        picked == null -> Triple(Poko.soft.copy(alpha = 0.7f), Poko.line, Poko.ink)
                        o == right -> Triple(androidx.compose.ui.graphics.lerp(Poko.card, Poko.success, 0.12f).copy(alpha = 0.7f), Color(0xFF10B981), Poko.success)
                        else -> Triple(Poko.card.copy(alpha = 0.4f), Poko.line.copy(alpha = 0.4f), Color(0xFF64748B))
                    }
                    val fade = when { o in missed -> 1f; picked == null && gone -> 0.25f; picked != null && o != right -> 0.35f; else -> 1f }
                    Row(Modifier.weight(1f).fillMaxHeight().alpha(fade).clip(RoundedCornerShape(6.dp)).background(bg).border(1.dp, line, RoundedCornerShape(6.dp))
                        .clickable(enabled = picked == null && !gone && o !in missed) { onPick(o) }.padding(14.dp, 10.dp), verticalAlignment = Alignment.CenterVertically) {
                        Text("${i + 1}", color = Poko.muted, fontSize = 12.sp, fontWeight = FontWeight.Bold, fontFamily = androidx.compose.ui.text.font.FontFamily.Monospace)
                        Text(o, color = ink, fontSize = if (ja) 18.sp else 14.sp, fontWeight = if (picked != null && o == right) FontWeight.Bold else FontWeight.Medium,
                            style = TextStyle(localeList = JaLocale), textDecoration = if (o in missed || picked == null && gone) androidx.compose.ui.text.style.TextDecoration.LineThrough else null,
                            modifier = Modifier.weight(1f).padding(start = 10.dp))
                        if (picked != null && o == right) Text("✓", color = Poko.success, fontWeight = FontWeight.Bold)
                    }
                }
                if (row.size < (if (grid) 2 else 1)) Spacer(Modifier.weight(1f))
            }
        }
    }

@Composable
private fun Feedback(ok: Boolean?, auto: Boolean, next: () -> Unit, say: Boolean = true) {
    if (ok == null) return
    // web: with Tự chuyển câu on, a right answer or giving up moves on after 1.5 s; a wrong pick never gets here, it stays on the question.
    LaunchedEffect(ok) { if (auto) { delay(1500); next() } }
    if (say) Text(if (ok) "🎉 Chính xác!" else "😅 Chưa đúng, xem đáp án bên dưới.", color = if (ok) Poko.success else Poko.brandDeep,
        fontWeight = FontWeight.Bold, modifier = Modifier.padding(top = 10.dp))
    WebButton(if (auto) "⏳ Tự chuyển sau 1.5s... hoặc Bấm Tiếp tục ›" else "Tiếp tục ›", Modifier.fillMaxWidth().padding(top = 8.dp), bg = Color(0xFF00C975), fg = Poko.onBrand, onClick = next)
}

/** Trắc nghiệm: Nghĩa / Cách đọc / Chữ Hán, in either direction, like the web. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun Quiz(w: Word, deck: List<Word>, s: ModeSettings, speech: Speech, answer: (Boolean, String) -> Unit, next: () -> Unit, preset: String? = null) {
    var type by rememberSaveable { mutableStateOf("meaning") }
    val reading = w.reading.ifEmpty { w.word }
    val value: (Word) -> String = if (s.viJp) { x -> if (type == "reading") x.reading.ifEmpty { x.word } else x.word }
        else { x -> when (type) { "reading" -> x.reading.ifEmpty { x.word }; "kanji" -> x.word; else -> quizMeaning(x.meaning) } }
    val opts = remember(w.id, type, s.viJp) { quizOptions(w, deck, value) }
    var picked by remember(w.id, type, s.viJp) { mutableStateOf(preset?.takeIf { it == value(w) }) }
    var missed by remember(w.id, type, s.viJp) { mutableStateOf(listOfNotNull(preset?.takeIf { it != value(w) })) }
    var hidden by remember(w.id, type, s.viJp) { mutableStateOf(emptyList<String>()) }
    val right = value(w)
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp, 8.dp), horizontalAlignment = Alignment.CenterHorizontally) {
        FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp, Alignment.CenterHorizontally)) {
            listOf("meaning" to "Nghĩa", "reading" to "Cách đọc", "kanji" to "Chữ Hán").forEach { (id, l) -> TangoChip(type == id, l) { type = id } }
        }
        // Web quiz card: the question, then on answering the reading, Hán Việt (#38bdf8, painted primary), meaning and pitch accent appear in place.
        val done = picked != null
        val hasKanji = w.word != reading
        val ja = TextStyle(localeList = JaLocale)
        Column(Modifier.fillMaxWidth().padding(vertical = 12.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(4.dp)) {
            if (s.viJp) {
                Text(w.meaning, fontSize = 22.sp, fontWeight = FontWeight.Bold, textAlign = TextAlign.Center)
                if (done) {
                    Text(w.word, fontSize = 22.sp, fontWeight = FontWeight.Bold, style = ja)
                    if (hasKanji) Text(buildAnnotatedString {
                        withStyle(SpanStyle(color = Poko.muted)) { append("Cách đọc: ") }; withStyle(SpanStyle(fontWeight = FontWeight.Bold)) { append(reading) }
                        if (w.hanViet.isNotEmpty()) withStyle(SpanStyle(color = Poko.brand, fontWeight = FontWeight.Bold)) { append("  [${w.hanViet.uppercase()}]") }
                    }, fontSize = 12.sp, style = ja)
                }
            } else {
                Text(if (type == "kanji" && !done) reading else w.word, fontSize = 32.sp, fontWeight = FontWeight.Medium, textAlign = TextAlign.Center, style = ja)
                if ((type == "meaning" || done || (s.furigana && type == "reading")) && hasKanji) Text(reading, fontSize = 14.sp, style = ja)
                if (hasKanji && (type != "meaning" || done) && w.hanViet.isNotEmpty())
                    Text(w.hanViet.uppercase(), color = Poko.brand, fontSize = 13.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.sp, textAlign = TextAlign.Center)
                if (done || type != "meaning") Text(w.meaning, fontSize = 14.sp, fontWeight = FontWeight.Medium, textAlign = TextAlign.Center)
                if (s.pitch && done) PitchAccentDisplay(w.word, w.reading, w.meaning)
            }
            TextButton({ speech.sayWord(w, false) }) { Text("🔊", modifier = Modifier.a11y("Nghe phát âm")) }
        }
        OptionButtons(opts, right, picked, ja = s.viJp || type != "meaning", hidden, missed, grid = true) { o ->
            // A wrong pick is struck through and the learner picks again or takes a hint. Only the first try counts for EXP and the review schedule.
            if (missed.isEmpty()) answer(o == right, "vocab:$type:${if (s.viJp) "VI_JP" else "JP_VI"}:${w.id}") else Sfx.play(o == right)
            if (o == right) picked = o else missed = missed + o
        }
        val out = (hidden + missed).map(opts::indexOf)
        if (picked == null && missed.isNotEmpty()) Text(if (canHint(opts.size, out)) "Chưa đúng, chọn lại hoặc bấm Gợi ý nhé!" else "Chưa đúng, chọn lại nhé!",
            color = Poko.error, fontSize = 13.sp, fontWeight = FontWeight.Bold, modifier = Modifier.padding(top = 8.dp))
        if (picked == null) Row(verticalAlignment = Alignment.CenterVertically) {
            HintButton("50/50", enabled = canHint(opts.size, out)) { hidden = hintEliminate(opts.size, opts.indexOf(right), (hidden + missed).map(opts::indexOf)).map(opts::get) - missed.toSet() }
            TextButton({ picked = ""; if (missed.isEmpty()) answer(false, "") else Sfx.play(false) }) { Text("♡ Câu này bó tay", color = Poko.muted, fontSize = 13.sp) }
        }
        else {
            QuizExample(w, s, speech)
            Feedback(picked == right, s.autoAdvance, next, say = false)
        }
    }
}

/** Web quiz "Ví dụ minh họa:" box shown after answering, above Tiếp tục. */
@Composable
private fun QuizExample(w: Word, s: ModeSettings, speech: Speech) {
    if (w.exampleRuby.isEmpty()) return
    Column(Modifier.fillMaxWidth().padding(top = 10.dp).clip(RoundedCornerShape(12.dp)).background(Poko.card.copy(alpha = 0.8f))
        .border(1.dp, Poko.line, RoundedCornerShape(12.dp)).padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text("VÍ DỤ MINH HỌA:", color = Poko.info, fontSize = 10.sp, fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
            Text("🔊 Nghe câu", color = Poko.muted, fontSize = 12.sp, modifier = Modifier.clip(RoundedCornerShape(6.dp)).clickable(role = Role.Button) { speech.sayWord(w, true) }.padding(6.dp, 2.dp))
        }
        RubyText(w.exampleRuby, size = 14.sp, furigana = s.exampleFurigana)
        if (w.exampleVi.isNotEmpty()) Text(w.exampleVi, color = Poko.muted, fontSize = 11.sp, fontStyle = androidx.compose.ui.text.font.FontStyle.Italic)
    }
}

/** Đọc hiểu, like the web's vocab-dokkai-block: "Bí quá thì nghe", ✨ and the translation eye on top, the sentence with the blank
 *  (after answering a green （word ✓） or red （chosen ➔ word）), a 2×2 choice grid, "♡ Câu này bó tay", then Tiếp tục. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun Dokkai(w: Word, deck: List<Word>, s: ModeSettings, speech: Speech, answer: (Boolean, String) -> Unit, next: () -> Unit) {
    val blank = remember(w.id) { findBlank(w.example, w) }
    if (blank == null) { NoExample(next); return }
    val opts = remember(w.id) { quizOptions(w, deck) { it.word } }
    var picked by remember(w.id) { mutableStateOf<String?>(null) }
    var missed by remember(w.id) { mutableStateOf(emptyList<String>()) } // wrong picks: struck through, the learner tries again
    var showVi by rememberSaveable { mutableStateOf(s.viJp) }
    val done = picked != null
    LaunchedEffect(picked) { if (done && s.autoAdvance) { delay(1500); next() } } // web: Tự chuyển câu moves on 1.5 s after a right answer or giving up
    val ja = TextStyle(localeList = JaLocale)
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp, 8.dp)) {
        Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(8.dp)).background(Poko.card).border(1.dp, Poko.line, RoundedCornerShape(8.dp)).padding(16.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("🔊 Bí quá thì nghe", color = Poko.muted, fontSize = 12.sp, modifier = Modifier.weight(1f).clip(RoundedCornerShape(6.dp))
                    .clickable(role = Role.Button) { speech.sayWord(w, true) }.padding(vertical = 4.dp).a11y("Nghe câu đọc hiểu"))
                AiAnalyzeButton("sentence", w.example, w.exampleVi)
                Text(if (showVi) "👁" else "🙈", fontSize = 15.sp, modifier = Modifier.padding(start = 4.dp).clip(RoundedCornerShape(6.dp))
                    .background(if (showVi) Poko.brand else Color.Transparent).clickable(role = Role.Switch) { showVi = !showVi }.padding(8.dp, 4.dp)
                    .semantics { contentDescription = "Hiện nghĩa tiếng Việt"; selected = showVi })
            }
            Column(Modifier.fillMaxWidth().heightIn(min = 130.dp).padding(horizontal = 8.dp), horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(12.dp, Alignment.CenterVertically)) {
                val (before, target, after) = blank
                val ok = picked == w.word
                val tl = target.replace(Regex("\\s"), "")
                val chip: @Composable () -> Unit = {
                    val soft = { c: Color -> androidx.compose.ui.graphics.lerp(Poko.card, c, 0.12f) }
                    when {
                        !done -> Text("＿".repeat(maxOf(2, tl.codePointCount(0, tl.length))), fontSize = 20.sp, modifier = Modifier.padding(horizontal = 4.dp))
                        ok -> Text("（$target ✓）", color = Poko.success, fontSize = 17.sp, fontWeight = FontWeight.ExtraBold, style = ja, modifier = Modifier.padding(horizontal = 6.dp)
                            .background(soft(Poko.success).copy(alpha = 0.9f), RoundedCornerShape(16.dp)).border(2.dp, Color(0xFF10B981), RoundedCornerShape(16.dp)).padding(14.dp, 4.dp))
                        else -> Text(buildAnnotatedString {
                            append("（"); withStyle(SpanStyle(textDecoration = androidx.compose.ui.text.style.TextDecoration.LineThrough, color = Poko.error.copy(alpha = 0.8f))) { append(picked.orEmpty().ifEmpty { "—" }) }
                            withStyle(SpanStyle(color = Poko.muted, fontSize = 12.sp)) { append(" ➔ ") }; withStyle(SpanStyle(color = Poko.success, fontWeight = FontWeight.Black)) { append(target) }; append("）")
                        }, color = Poko.error, fontSize = 15.sp, fontWeight = FontWeight.Bold, style = ja, modifier = Modifier.padding(horizontal = 4.dp)
                            .background(soft(Poko.error), RoundedCornerShape(16.dp)).border(2.dp, androidx.compose.ui.graphics.lerp(Poko.line, Poko.error, 0.45f), RoundedCornerShape(16.dp)).padding(12.dp, 4.dp))
                    }
                }
                // Web renders the sentence around the blank with furigana (renderExampleSentenceWithFurigana) when Furigana ví dụ is on.
                val rubies = if (w.exampleRuby.joinToString("") { it.base } == w.example) cutRuby(w.exampleRuby, before.length, before.length + target.length)
                    else listOf(Ruby(before, null), Ruby(after, null))
                RubyText(rubies, size = 20.sp, furigana = s.exampleFurigana, insertAt = before.length, insert = chip, center = true)
                if (showVi || done) Text(w.exampleVi, color = Poko.muted, fontSize = 13.sp, textAlign = TextAlign.Center)
            }
            // responsive.css .vocab-dokkai-choice: raised + line + ink; correct / incorrect in the soft success / error colours; the rest at 50%.
            opts.withIndex().chunked(2).forEach { row ->
                Row(Modifier.fillMaxWidth().padding(top = 8.dp).height(androidx.compose.foundation.layout.IntrinsicSize.Min), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    row.forEach { (i, o) ->
                        val state = if (o in missed) 2 else if (!done) 0 else if (o == w.word) 1 else 3
                        val (bg, line, ink) = when (state) { 1 -> Triple(Poko.successSoft, Poko.success, Poko.success); 2 -> Triple(Poko.errorSoft, Poko.error, Poko.error); else -> Triple(Poko.raised, Poko.line, Poko.ink) }
                        Row(Modifier.weight(1f).fillMaxHeight().heightIn(min = 54.dp).alpha(if (state == 3) 0.5f else 1f).clip(RoundedCornerShape(6.dp)).background(bg)
                            .border(1.dp, line, RoundedCornerShape(6.dp)).clickable(enabled = !done && o !in missed) {
                                if (missed.isEmpty()) answer(o == w.word, "dokkai:${w.id}") else Sfx.play(o == w.word)
                                if (o == w.word) picked = o else missed = missed + o
                            }.padding(8.dp, 12.dp),
                            verticalAlignment = Alignment.CenterVertically) {
                            Text("${i + 1}", color = Poko.muted, fontSize = 12.sp)
                            Text(o, color = ink, fontSize = 17.sp, style = ja, modifier = Modifier.weight(1f).padding(start = 7.dp))
                            if (state == 1) Text("✓", color = ink, fontWeight = FontWeight.Bold) else if (state == 2) Text("✕", color = ink, fontWeight = FontWeight.Bold)
                        }
                    }
                }
            }
            Row(Modifier.fillMaxWidth().padding(top = 8.dp), horizontalArrangement = Arrangement.End) {
                Text("♡ Câu này bó tay", color = Poko.muted, fontSize = 11.sp, modifier = Modifier.alpha(if (done) 0.4f else 1f).clip(RoundedCornerShape(6.dp))
                    .clickable(enabled = !done, role = Role.Button) { picked = ""; if (missed.isEmpty()) answer(false, "dokkai:${w.id}") else Sfx.play(false) }.padding(vertical = 8.dp, horizontal = 4.dp))
            }
            if (done) Row(Modifier.fillMaxWidth().padding(top = 8.dp), horizontalArrangement = Arrangement.End) {
                Text("Tiếp tục ›", color = Poko.success, fontSize = 12.sp, modifier = Modifier.clip(RoundedCornerShape(6.dp)).clickable(role = Role.Button, onClick = next).padding(vertical = 8.dp, horizontal = 4.dp))
            }
        }
    }
}

/** The word inside its example, as (before, word, after), when it appears unconjugated; else null (web: findBlank). */
internal fun findBlank(sentence: String, w: Word): Triple<String, String, String>? {
    fun clean(s: String) = s.replace("〈する〉", "").replace(Regex("[(（][^)）]*[)）]"), "").replace(Regex("[～〜~\\s]"), "")
    for (x in listOf(clean(w.word), clean(w.reading))) {
        if (x.isEmpty()) continue
        val at = sentence.indexOf(x)
        if (at >= 0 && x.length < sentence.length) return Triple(sentence.substring(0, at), x, sentence.substring(at + x.length))
    }
    return null
}

@Composable
private fun NoExample(next: () -> Unit) = Column(Modifier.fillMaxSize().padding(24.dp), horizontalAlignment = Alignment.CenterHorizontally) {
    Text("Từ này chưa có câu ví dụ.", color = Poko.muted, fontSize = 14.sp)
    WebButton("Từ tiếp", Modifier.padding(top = 12.dp), bg = Poko.soft, fg = Poko.ink, onClick = next)
}

/** A typing box: romaji turns into kana as it is typed (a Japanese keyboard works too). */
@Composable
private fun KanaField(text: String, onText: (String) -> Unit, enabled: Boolean, ok: Boolean?, label: String, onDone: () -> Unit) =
    OutlinedTextField(text, { onText(Kana.fromRomaji(it)) }, label = { Text(label) }, singleLine = true, enabled = enabled,
        isError = ok == false, textStyle = TextStyle(fontSize = 20.sp, localeList = JaLocale),
        keyboardOptions = KeyboardOptions(autoCorrectEnabled = false, imeAction = ImeAction.Done), keyboardActions = KeyboardActions(onDone = { onDone() }),
        shape = RoundedCornerShape(14.dp), modifier = Modifier.fillMaxWidth())

/** Gõ cách đọc: see the word (or its meaning), type the reading; 20 EXP when right. */
/** Words to write for a kanji card: "家族(かぞく)=gia đình ・ 家(いえ)=nhà" from the notes, else the kanji itself (web: KanjiWriteMode). */
internal fun writeWords(w: Word): List<Triple<String, String, String>> {
    val re = Regex("""^([^(（=]+)\s*[(（]([^)）]+)[)）]\s*=?\s*(.*)$""")
    val line = w.notes.split('\n').lastOrNull { " ・ " in it || re.matches(it.trim()) }.orEmpty()
    return line.split(" ・ ").mapNotNull { re.find(it.trim()) }.map { m -> Triple(m.groupValues[1].trim(), m.groupValues[2].trim(), m.groupValues[3].trim()) }
        .ifEmpty { listOf(Triple(w.word, w.reading.substringBefore(" / "), w.meaning)) }
}

private fun normWrite(s: String) = s.replace(Regex("[\\s。、．，,.]"), "")

/** Viết Hán: the reading and meaning are shown, the learner types the word in kanji (like 書きましょう). Practice only, as on the web. */
@Composable
private fun KanjiWrite(w: Word, next: () -> Unit) {
    val words = remember(w.id) { writeWords(w) }
    var i by remember(w.id) { mutableIntStateOf(0) }
    var text by remember(w.id) { mutableStateOf("") }
    var res by remember(w.id) { mutableStateOf<Boolean?>(null) }
    val (word, reading, meaning) = words[i.coerceAtMost(words.size - 1)]
    fun check() { if (text.isNotBlank()) res = normWrite(text) == normWrite(word) }
    fun advance() { text = ""; res = null; if (i + 1 < words.size) i++ else next() }
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp, 8.dp), horizontalAlignment = Alignment.CenterHorizontally) {
        // Web KanjiWriteMode: mono heading, reading, meaning, one centred field (slate-300 border → line), slate-900 button → soft with ink.
        Text("VIẾT CHỮ HÁN (${i + 1}/${words.size}):", color = Poko.muted, fontSize = 12.sp, fontWeight = FontWeight.Bold, fontFamily = androidx.compose.ui.text.font.FontFamily.Monospace)
        Text(reading, fontSize = 30.sp, fontWeight = FontWeight.ExtraBold, style = TextStyle(localeList = JaLocale), modifier = Modifier.padding(top = 4.dp))
        Text(meaning, color = Poko.muted, fontSize = 14.sp, textAlign = TextAlign.Center, modifier = Modifier.padding(bottom = 16.dp))
        BasicTextField(text, { text = it; if (res == false) res = null }, Modifier.fillMaxWidth().heightIn(min = 48.dp).clip(RoundedCornerShape(12.dp)).background(Poko.card)
            .border(1.dp, Poko.line, RoundedCornerShape(12.dp)).wrapContentHeight().padding(horizontal = 12.dp).a11y("Gõ chữ Hán"), singleLine = true, enabled = res != true,
            textStyle = TextStyle(color = Poko.ink, fontSize = 20.sp, textAlign = TextAlign.Center, localeList = JaLocale), cursorBrush = androidx.compose.ui.graphics.SolidColor(Poko.ink),
            keyboardOptions = KeyboardOptions(autoCorrectEnabled = false, imeAction = ImeAction.Done), keyboardActions = KeyboardActions(onDone = { if (res != null) advance() else check() }),
            decorationBox = { inner -> Box(contentAlignment = Alignment.Center) { if (text.isEmpty()) Text("Gõ chữ Hán…", color = Poko.muted, fontSize = 20.sp); inner() } })
        when (res) {
            true -> Text("Đúng!", color = Poko.success, fontSize = 14.sp, fontWeight = FontWeight.Bold, modifier = Modifier.padding(top = 16.dp))
            false -> Text("Chưa đúng. Đáp án: $word", color = Poko.error, fontSize = 14.sp, fontWeight = FontWeight.Bold, style = TextStyle(localeList = JaLocale), modifier = Modifier.padding(top = 16.dp))
            null -> {}
        }
        WebButton(if (res != null) "Tiếp" else "Kiểm tra", Modifier.fillMaxWidth().padding(top = 16.dp), enabled = res != null || text.isNotBlank(), bg = Poko.soft, fg = Poko.ink) {
            if (res != null) advance() else check() }
    }
}

/**
 * Gõ từ (web cram): the meaning is shown, the reading is typed; the keyboard's Enter (✓) key checks, then goes on.
 * 💡 Gợi ý sits in a bar on top of the keyboard and never takes focus, so the keyboard stays open and nothing moves.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun Cram(w: Word, answer: (Boolean) -> Unit, next: () -> Unit) {
    val target = remember(w.id) { cramTarget(w.reading.ifEmpty { w.word }) }
    val kata = target.any { it in 'ァ'..'ヶ' }
    // TextFieldValue so a hint can put the cursor after the revealed kana (a plain String keeps it where it was).
    var input by remember(w.id) { mutableStateOf(androidx.compose.ui.text.input.TextFieldValue("")) }
    val text = input.text
    var hints by remember(w.id) { mutableIntStateOf(0) }
    var ok by remember(w.id) { mutableStateOf<Boolean?>(null) }
    val focus = remember { androidx.compose.ui.focus.FocusRequester() }
    LaunchedEffect(w.id) { runCatching { focus.requestFocus() } }
    fun check() { if (text.isNotBlank()) { ok = Kana.isCorrect(text, w.word, w.reading.ifEmpty { w.word }); answer(ok == true) } }
    fun enter() { if (ok == true) next() else check() }
    fun hint() {
        if (ok == true) return
        val typed = cramTarget(Kana.fromRomaji(text, true)).let { if (kata) toKata(it) else it }
        val pos = if (typed.isNotEmpty() && target.startsWith(typed)) maxOf(hints, typed.length) else hints
        if (pos < target.length) { hints = pos + 1; input = androidx.compose.ui.text.input.TextFieldValue(target.take(pos + 1), androidx.compose.ui.text.TextRange(pos + 1)); ok = null }
    }
    Column(Modifier.fillMaxSize()) {
    Column(Modifier.weight(1f).fillMaxWidth().verticalScroll(rememberScrollState()).padding(16.dp, 8.dp), horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Text("NHẬP TỪ VỰNG TƯƠNG ỨNG NGHĨA:", color = Poko.muted, fontSize = 12.sp, fontWeight = FontWeight.Bold, fontFamily = androidx.compose.ui.text.font.FontFamily.Monospace)
        Text(w.meaning, fontSize = 24.sp, fontWeight = FontWeight.ExtraBold, textAlign = TextAlign.Center)
        // One field for the whole word (it used to be one box per kana); the line under it keeps the kana count.
        val tone = when (ok) { true -> Poko.success; false -> Poko.error; null -> Color(0xFF6366F1) }
        // Never disabled: a disabled field loses focus and the keyboard closes. Once right, typing is ignored instead.
        BasicTextField(input, { v ->
                if (ok == true) return@BasicTextField
                val kana = Kana.fromRomaji(v.text).let { if (kata) toKata(it) else it }
                input = if (kana == v.text) v else androidx.compose.ui.text.input.TextFieldValue(kana, androidx.compose.ui.text.TextRange(kana.length))
                if (ok != null) ok = null
            },
            Modifier.fillMaxWidth().heightIn(min = 56.dp).clip(RoundedCornerShape(16.dp)).background(if (ok == null) Poko.card else mix(tone, 0.12f))
                .border(2.dp, androidx.compose.ui.graphics.lerp(Poko.line, tone, if (ok == null) 0.7f else 0.45f), RoundedCornerShape(16.dp))
                .focusRequester(focus).a11y("Nhập từ vựng tiếng Nhật"), singleLine = true,
            textStyle = TextStyle(color = if (ok == null) Poko.ink else tone, fontSize = 22.sp, fontWeight = FontWeight.ExtraBold, textAlign = TextAlign.Center, localeList = JaLocale),
            cursorBrush = androidx.compose.ui.graphics.SolidColor(Color(0xFF6366F1)),
            keyboardOptions = KeyboardOptions(autoCorrectEnabled = false, imeAction = ImeAction.Done), keyboardActions = KeyboardActions(onDone = { enter() }),
            decorationBox = { inner -> Box(Modifier.padding(12.dp), contentAlignment = Alignment.Center) {
                if (text.isEmpty()) Text("・".repeat(target.length), color = Poko.muted, fontSize = 22.sp, style = TextStyle(localeList = JaLocale))
                inner()
            } })
        Text("${text.length}/${target.length} chữ", color = Poko.muted, fontSize = 12.sp)
        ok?.let { right ->
            val c = if (right) Poko.success else Poko.error
            Text(if (right) "🎉 Chính xác! Nhấn Enter (✓) để sang câu kế tiếp." else "😿 Chưa đúng! Gõ lại hoặc nhấn Gợi ý, rồi nhấn Enter (✓) để kiểm tra.",
                color = c, fontSize = 12.sp, fontWeight = FontWeight.Bold, textAlign = TextAlign.Center,
                modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(mix(c, 0.12f)).border(1.dp, androidx.compose.ui.graphics.lerp(Poko.line, c, 0.45f), RoundedCornerShape(12.dp)).padding(12.dp))
        }
    }
    KeyboardBar(ok == true, ::enter) {
        val canHint = ok != true && hints < target.length
        Text("💡 Gợi ý ($hints/${target.length})", color = Poko.accent, fontSize = 13.sp, fontWeight = FontWeight.Bold,
            modifier = Modifier.alpha(if (canHint) 1f else 0.4f).clip(RoundedCornerShape(10.dp)).background(mix(Poko.accent, 0.12f))
                .clickable(enabled = canHint, role = Role.Button) { hint() }.padding(14.dp, 8.dp))
    }
    }
}

/**
 * The bar on top of the keyboard (the screen already ends at the keyboard) for a typed answer: hint buttons at the left,
 * then what Enter (✓) does, or that button itself while the keyboard is closed. Nothing in it can take focus, so a tap
 * keeps the field focused and the keyboard open.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun KeyboardBar(done: Boolean, onEnter: () -> Unit, hints: @Composable androidx.compose.foundation.layout.RowScope.() -> Unit) {
    val keyboard = WindowInsets.isImeVisible
    Row(Modifier.fillMaxWidth().background(Poko.card).border(1.dp, Poko.line).padding(8.dp, 6.dp).focusProperties { canFocus = false },
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        // Hints scroll sideways on a narrow phone rather than push the Enter label off.
        Row(Modifier.weight(1f).horizontalScroll(rememberScrollState()), verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp), content = hints)
        if (keyboard) Text(if (done) "✓ câu kế tiếp" else "✓ kiểm tra", color = Poko.muted, fontSize = 12.sp, maxLines = 1, softWrap = false)
        else Text(if (done) "Câu kế tiếp" else "Kiểm tra", color = Poko.ink, fontSize = 13.sp, fontWeight = FontWeight.Bold,
            modifier = Modifier.clip(RoundedCornerShape(10.dp)).background(if (done) mix(Poko.success, 0.12f) else Poko.soft)
                .clickable(role = Role.Button, onClick = onEnter).padding(14.dp, 8.dp))
    }
}

/**
 * Keeps the answer buttons on screen when the keyboard opens: a focused field only scrolls itself into view,
 * which leaves Gợi ý / Kiểm tra under the keyboard. Runs once the keyboard height settles.
 */
@OptIn(androidx.compose.foundation.ExperimentalFoundationApi::class)
@Composable
internal fun Modifier.keepAboveKeyboard(): Modifier {
    val bring = remember { BringIntoViewRequester() }
    val ime = WindowInsets.ime
    val density = LocalDensity.current
    LaunchedEffect(Unit) {
        snapshotFlow { ime.getBottom(density) }.collectLatest { if (it > 0) { delay(150); bring.bringIntoView() } }
    }
    return bringIntoViewRequester(bring)
}

/** web normalizeCramStr on the first reading: no brackets, tildes or spaces; dashes become ー. */
internal fun cramTarget(reading: String) = reading.substringBefore(" / ").substringBefore("／").lowercase()
    .replace(Regex("[\\[\\]［］()（）{}＜＞<>「」~～〜〰]"), "").replace(Regex("[-–—]"), "ー").replace(Regex("\\s"), "")
private fun toKata(s: String) = buildString { s.forEach { append(if (it in 'ぁ'..'ゖ') it + 0x60 else it) } }

/** Điền từ: type the missing word into the example (or the whole sentence when the word is conjugated in it). */
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun Sentence(w: Word, speech: Speech, answer: (Boolean) -> Unit, next: () -> Unit) {
    if (w.example.isEmpty() || w.exampleVi.isEmpty()) { NoExample(next); return }
    val blank = remember(w.id) { findBlank(w.example, w) }
    // Web VocabSentenceMode + useRomajiField: the box keeps what was typed so a Telex keyboard keeps working; text is the keys (romaji).
    val field = remember(w.id) { RomajiField() }
    val text = field.keys
    var res by remember(w.id) { mutableStateOf<String?>(null) }
    val done = res == "ok" || res == "shown"
    val norm = { x: String -> x.replace(Regex("[\\s。、．，,.!！?？「」『』・〜~]"), "") }
    val check = {
        val t = norm(Kana.fromRomaji(text, true))
        if (t.isNotEmpty() && !done) {
            val good = if (blank != null) t == norm(blank.second) || Kana.isCorrect(text, w.word, w.reading.ifEmpty { w.word })
                else t == norm(w.example)
            res = if (good) "ok" else "bad"; answer(good)
        }
    }
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp, 8.dp), horizontalAlignment = Alignment.CenterHorizontally) {
        Text((if (blank != null) "Điền từ vào chỗ trống:" else "Viết câu tiếng Nhật:").uppercase(), color = Poko.muted, fontSize = 12.sp, fontWeight = FontWeight.Bold,
            fontFamily = androidx.compose.ui.text.font.FontFamily.Monospace)
        Text(w.exampleVi, fontSize = 20.sp, fontWeight = FontWeight.ExtraBold, textAlign = TextAlign.Center, modifier = Modifier.padding(top = 4.dp, bottom = 12.dp))
        // Web VocabSentenceMode: the input sits inside the sentence; once done the word shows there, tinted.
        val tone = when (res) { "ok" -> Color(0xFF10B981); "bad" -> androidx.compose.ui.graphics.lerp(Poko.line, Poko.error, 0.45f); else -> Poko.line }
        val fill = when (res) { "ok" -> mix(Poko.success, 0.12f); "bad" -> mix(Poko.error, 0.12f); else -> Poko.card }
        val onType = { v: androidx.compose.ui.text.input.TextFieldValue -> field.change(v); if (res == "bad") res = null }
        val keys = KeyboardOptions(autoCorrectEnabled = false, imeAction = ImeAction.Done)
        if (blank != null) {
            val (before, word, after) = blank
            RubyText((before + after).map { Ruby(it.toString(), null) }, size = 20.sp, insertAt = before.length, center = true, insert = {
                if (done) Text(word, color = if (res == "ok") Poko.success else Poko.accent, fontSize = 20.sp, fontWeight = FontWeight.Bold, style = TextStyle(localeList = JaLocale),
                    modifier = Modifier.padding(horizontal = 4.dp).clip(RoundedCornerShape(6.dp)).background(mix(if (res == "ok") Poko.success else Poko.accent, 0.12f)).padding(horizontal = 6.dp))
                else BasicTextField(field.value, onType, singleLine = true, keyboardOptions = keys, keyboardActions = KeyboardActions(onDone = { check() }),
                    textStyle = TextStyle(color = Poko.ink, fontSize = 18.sp, textAlign = TextAlign.Center, localeList = JaLocale), cursorBrush = androidx.compose.ui.graphics.SolidColor(Poko.ink),
                    modifier = Modifier.padding(horizontal = 4.dp).width((maxOf(3, w.reading.ifEmpty { word }.length) * 18 + 20).dp).height(40.dp).clip(RoundedCornerShape(12.dp))
                        .background(fill).border(2.dp, tone, RoundedCornerShape(12.dp)).wrapContentHeight().a11y("Từ còn thiếu"))
            })
        } else if (!done) BasicTextField(field.value, onType, minLines = 2, keyboardOptions = keys, keyboardActions = KeyboardActions(onDone = { check() }),
            textStyle = TextStyle(color = Poko.ink, fontSize = 18.sp, localeList = JaLocale), cursorBrush = androidx.compose.ui.graphics.SolidColor(Poko.ink),
            modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(fill).border(2.dp, tone, RoundedCornerShape(12.dp)).padding(12.dp).a11y("Cả câu (romaji hoặc kana)"),
            decorationBox = { inner -> Box { if (field.value.text.isEmpty()) Text("Gõ romaji (tự đổi sang kana) hoặc dùng bàn phím tiếng Nhật", color = Poko.muted, fontSize = 18.sp); inner() } })
        if (!done && field.preview.isNotEmpty()) Text("→ ${field.preview}", color = Poko.ink, fontSize = 18.sp, style = TextStyle(localeList = JaLocale), modifier = Modifier.padding(top = 8.dp))
        Text(buildAnnotatedString { append("Gợi ý: "); withStyle(SpanStyle(fontWeight = FontWeight.Bold)) { append(w.meaning) }
            if (blank == null) { append(" — dùng từ "); withStyle(SpanStyle(fontWeight = FontWeight.Bold)) { append(w.word) } } },
            color = Poko.muted, fontSize = 14.sp, textAlign = TextAlign.Center, modifier = Modifier.padding(top = 12.dp))
        if (res == "bad") Text("Chưa đúng, thử lại hoặc xem đáp án.", color = Poko.error, fontSize = 14.sp, fontWeight = FontWeight.Bold, modifier = Modifier.padding(top = 8.dp))
        if (res == "ok") Text("Chính xác!", color = Poko.success, fontSize = 14.sp, fontWeight = FontWeight.Bold, modifier = Modifier.padding(top = 8.dp))
        if (done) Column(Modifier.fillMaxWidth().padding(top = 8.dp).clip(RoundedCornerShape(12.dp)).background(Poko.card).border(1.dp, Poko.line, RoundedCornerShape(12.dp)).padding(12.dp),
            horizontalAlignment = Alignment.CenterHorizontally) {
            RubyText(w.exampleRuby, size = 18.sp, rubyColor = Poko.muted, center = true)
            SpeakIcon("Nghe câu") { speech.sayWord(w, true) }
        }
        // Web: Xem đáp án (surface) + Kiểm tra (amber-600 → 12% accent), then Từ tiếp (slate-900 → soft); text-white → ink.
        Row(Modifier.fillMaxWidth().padding(top = 12.dp).keepAboveKeyboard(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            if (!done) WebButton("Xem đáp án", ghost = true) { res = "shown"; answer(false) }
            if (done) WebButton("Từ tiếp", Modifier.weight(1f), bg = Poko.soft, fg = Poko.ink, onClick = next)
            else WebButton("Kiểm tra", Modifier.weight(1f), enabled = text.isNotBlank(), bg = mix(Poko.accent, 0.12f), fg = Poko.ink, onClick = check)
        }
        if (!done) Text("Bỏ qua", color = Poko.muted, fontSize = 12.sp, textDecoration = androidx.compose.ui.text.style.TextDecoration.Underline,
            modifier = Modifier.padding(top = 8.dp).clickable(role = Role.Button, onClick = next).padding(8.dp))
    }
}

/** The web's splitJapaneseSentence: pieces end after a particle or punctuation (not で|す, で|した: the copula), short sentences are cut in three. */
internal fun splitSentence(sentence: String): List<String> {
    val clean = sentence.trim()
    var parts = clean.split(Regex("(?<=は|が|を|に|で|と|も|から|まで|、|。)(?![すしょ])")).map { it.trim() }.filter { it.isNotEmpty() }
    if (parts.size < 2) parts = clean.chunked(maxOf(3, (clean.length + 2) / 3))
    return parts
}

private fun bare(s: String) = s.replace(Regex("[、。！？\\s]"), "")

/** Ghép câu: listen to the example sentence and put its shuffled pieces back in order. */
@OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)
@Composable
private fun BuildSentence(w: Word, speech: Speech, onResult: (Boolean) -> Unit, next: () -> Unit) {
    val chips = remember(w.id) { splitSentence(w.example).shuffled() }
    var picked by remember(w.id) { mutableStateOf(listOf<Int>()) }
    var result by remember(w.id) { mutableStateOf<Boolean?>(null) }
    val ja = TextStyle(localeList = JaLocale)
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp),
        horizontalAlignment = Alignment.CenterHorizontally) {
        // Web "Nghe đuổi & Sắp xếp": heading, a 🔊 player row, a dashed tray of placed pieces (tap one to take it out), numbered pieces below.
        Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Text("NGHE ĐUỔI & SẮP XẾP CÂU GHÉP CHUẨN XÁC", color = Poko.muted, fontSize = 12.sp, fontWeight = FontWeight.Bold, fontFamily = androidx.compose.ui.text.font.FontFamily.Monospace,
                textAlign = TextAlign.Center)
            Text("Hãy nghe phát âm rồi ráp mảnh ghép thành câu văn mẫu Nhật Bản hoàn chỉnh", color = Poko.muted, fontSize = 12.sp, textAlign = TextAlign.Center)
        }
        Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(Poko.card.copy(alpha = 0.5f)).border(1.dp, Poko.line, RoundedCornerShape(16.dp)).padding(16.dp),
            verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            Text("🔊", fontSize = 18.sp, modifier = Modifier.size(40.dp).shadow(1.dp, CircleShape).clip(CircleShape).background(Poko.card)
                .clickable(role = Role.Button) { speech.sayWord(w, true) }.wrapContentSize().a11y("Phát câu ví dụ"))
            Column(Modifier.weight(1f)) {
                Text("Ví dụ Nhật ngữ chuẩn mẫu", fontSize = 12.sp, fontWeight = FontWeight.Bold)
                // Android keeps the translation here (app extra) instead of the web's equalizer.
                Text(w.exampleVi, color = Poko.muted, fontSize = 11.sp)
            }
        }
        androidx.compose.foundation.layout.FlowRow(Modifier.fillMaxWidth().heightIn(min = 70.dp).clip(RoundedCornerShape(12.dp)).background(Poko.card.copy(alpha = 0.2f))
            .dashed(when (result) { true -> Poko.success; false -> Poko.error; null -> Poko.line }, 12.dp, 2.dp).padding(16.dp),
            horizontalArrangement = Arrangement.spacedBy(10.dp, Alignment.CenterHorizontally), verticalArrangement = Arrangement.spacedBy(10.dp, Alignment.CenterVertically)) {
            if (picked.isEmpty()) Text("Nhấp các từ phía dưới để ghép câu", color = Poko.muted, fontSize = 12.sp, modifier = Modifier.padding(vertical = 12.dp))
            picked.forEachIndexed { at, i ->
                Row(Modifier.shadow(1.dp, RoundedCornerShape(8.dp)).clip(RoundedCornerShape(8.dp)).background(Poko.soft)
                    .clickable(enabled = result == null, role = Role.Button) { picked = picked.filterIndexed { k, _ -> k != at } }.padding(14.dp, 6.dp),
                    verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text("${i + 1}", color = Poko.ink, fontSize = 10.sp, fontWeight = FontWeight.Bold, fontFamily = androidx.compose.ui.text.font.FontFamily.Monospace,
                        modifier = Modifier.clip(RoundedCornerShape(4.dp)).background(Poko.card).padding(6.dp, 2.dp))
                    Text(chips[i], style = ja, color = Poko.ink, fontSize = 15.sp, fontWeight = FontWeight.SemiBold)
                }
            }
        }
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                Text("DANH SÁCH MẢNH GHÉP", color = Poko.muted, fontSize = 10.sp, fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
                if (result == null && picked.isNotEmpty()) Text("⌫ Bỏ mảnh cuối", color = Poko.muted, fontSize = 11.sp, fontWeight = FontWeight.Bold,
                    modifier = Modifier.clickable(role = Role.Button) { picked = picked.dropLast(1) }.padding(6.dp, 2.dp))
            }
            androidx.compose.foundation.layout.FlowRow(Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(Poko.card.copy(alpha = 0.5f))
                .border(1.dp, Poko.line, RoundedCornerShape(12.dp)).padding(12.dp),
                horizontalArrangement = Arrangement.spacedBy(10.dp, Alignment.CenterHorizontally), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                chips.forEachIndexed { i, c ->
                    val used = i in picked
                    Row(Modifier.alpha(if (used) 0.4f else 1f).then(if (used) Modifier else Modifier.shadow(1.dp, RoundedCornerShape(12.dp))).clip(RoundedCornerShape(12.dp))
                        .background(Poko.card).border(1.dp, Poko.line, RoundedCornerShape(12.dp))
                        .clickable(enabled = !used && result == null, role = Role.Button) {
                            picked = picked + i
                            if (picked.size == chips.size) {
                                val ok = bare(picked.joinToString("") { chips[it] }) == bare(w.example)
                                result = ok; Sfx.play(ok); onResult(ok)
                            }
                        }.padding(14.dp, 8.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text("${i + 1}", color = if (used) Poko.muted else Poko.success, fontSize = 11.sp, fontWeight = FontWeight.Bold, textAlign = TextAlign.Center,
                            fontFamily = androidx.compose.ui.text.font.FontFamily.Monospace, modifier = Modifier.size(20.dp).clip(RoundedCornerShape(6.dp))
                                .background(if (used) Poko.card else mix(Poko.success, 0.12f))
                                .then(if (used) Modifier else Modifier.border(1.dp, androidx.compose.ui.graphics.lerp(Poko.line, Poko.success, 0.45f), RoundedCornerShape(6.dp))).wrapContentHeight())
                        Text(c, style = ja, fontSize = 15.sp, fontWeight = FontWeight.SemiBold, color = if (used) Poko.muted else Poko.ink)
                    }
                }
            }
        }
        result?.let { ok ->
            val c = if (ok) Poko.success else Poko.error
            Text(if (ok) "🎉 Hoàn hảo! Bạn đã sắp xếp chuẩn xác 100% ngữ pháp. +25 EXP" else "😿 Trình tự chưa chính xác! Câu đúng ở dưới, hoặc bấm Làm lại.",
                color = c, fontSize = 12.sp, fontWeight = FontWeight.Bold, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp))
                    .background(mix(c, 0.12f)).border(1.dp, androidx.compose.ui.graphics.lerp(Poko.line, c, 0.45f), RoundedCornerShape(12.dp)).padding(14.dp))
            if (!ok) RubyText(w.exampleRuby, size = 17.sp, center = true)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                if (!ok) WebButton("↺ Làm lại", ghost = true) { picked = emptyList(); result = null }
                WebButton("Tiếp tục ›", bg = mix(Poko.success, 0.12f), fg = Poko.ink, onClick = next)
            }
        }
    }
}

private class ModeTab(val label: String, val icon: androidx.compose.ui.graphics.vector.ImageVector, val bg: Color, val fg: Color, val modes: List<Pair<String, String>>)

/** web VocabularyPractice .vp-modes: one tab bar with icons (7 tabs for words, 5 groups for kanji with a row of small pills when a group has 2 modes).
 *  Colours as the site theme repaints them (brandUtilities.css): bar #151a2e → surface, blue / violet / purple-600 → primary,
 *  emerald / teal-600 → 12% success over surface, amber-600 → 12% accent, rose-600 → 12% error (text ink), slate-400 → muted.
 *  Android: "Danh sách" is one more tab, because the web shows the word list below the practice on the same long page. */
@Composable
private fun TangoModeBar(kanji: Boolean, mode: String, modifier: Modifier, onMode: (String) -> Unit) {
    fun mix(c: Color) = androidx.compose.ui.graphics.lerp(Poko.card, c, 0.12f)
    val primary = Poko.brand to Poko.onBrand
    val green = mix(Poko.success) to Poko.ink
    val tabs = if (kanji) listOf(
        ModeTab("Lật thẻ", Lucide.BookOpen, primary.first, primary.second, listOf("flashcard" to "Lật thẻ")),
        ModeTab("Trắc nghiệm", Lucide.Layers, primary.first, primary.second, listOf("quiz" to "Trắc nghiệm", "dokkai" to "Đọc hiểu")),
        ModeTab("Luyện gõ", Lucide.TrendingUp, primary.first, primary.second, listOf("cram" to "Gõ cách đọc", "write" to "Viết Hán")),
        ModeTab("Luyện câu", Lucide.PenLine, primary.first, primary.second, listOf("sentence" to "Điền từ", "build" to "Ghép câu")),
        ModeTab("Danh sách", Lucide.ListIcon, primary.first, primary.second, listOf("list" to "Danh sách")),
    ) else listOf(
        ModeTab("Lật thẻ", Lucide.BookOpen, primary.first, primary.second, listOf("flashcard" to "Lật thẻ")),
        ModeTab("Trắc nghiệm", Lucide.Layers, green.first, green.second, listOf("quiz" to "Trắc nghiệm")),
        ModeTab("Luyện gõ", Lucide.TrendingUp, mix(Poko.accent), Poko.ink, listOf("cram" to "Luyện gõ")),
        ModeTab("Chia từ", Lucide.Layers, primary.first, primary.second, listOf("conjugate" to "Chia từ")),
        ModeTab("Điền từ", Lucide.PenLine, green.first, green.second, listOf("sentence" to "Điền từ")),
        ModeTab("Đọc hiểu", Lucide.BookOpen, primary.first, primary.second, listOf("dokkai" to "Đọc hiểu")),
        ModeTab("Ghép câu", Lucide.Music, mix(Poko.error), Poko.ink, listOf("build" to "Ghép câu")),
        ModeTab("Danh sách", Lucide.ListIcon, primary.first, primary.second, listOf("list" to "Danh sách")),
    )
    val cur = tabs.firstOrNull { t -> t.modes.any { it.first == mode } } ?: tabs[0]
    Column(modifier.fillMaxWidth().padding(vertical = 4.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
        // Android: on a narrow screen or with large text the tabs keep a readable width and the bar scrolls sideways.
        val minTab = 44.dp * androidx.compose.ui.platform.LocalDensity.current.fontScale
        androidx.compose.foundation.layout.BoxWithConstraints(Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(Poko.card).border(1.dp, Poko.line, RoundedCornerShape(12.dp))) {
        val fits = maxWidth / tabs.size >= minTab
        Row(Modifier.fillMaxWidth().then(if (fits) Modifier else Modifier.horizontalScroll(rememberScrollState(maxOf(0, tabs.indexOf(cur) - 1) * 150))).padding(2.dp),
            horizontalArrangement = Arrangement.spacedBy(2.dp)) {
            tabs.forEach { t ->
                val on = t === cur
                Column((if (fits) Modifier.weight(1f) else Modifier.width(minTab + 8.dp)).clip(RoundedCornerShape(8.dp)).background(if (on) t.bg else Color.Transparent)
                    .clickable(role = androidx.compose.ui.semantics.Role.Tab) { if (!on) onMode(t.modes[0].first) }
                    .semantics { selected = on }.padding(vertical = 6.dp, horizontal = 1.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                    androidx.compose.material3.Icon(t.icon, null, tint = if (on) t.fg else Poko.muted, modifier = Modifier.size(14.dp))
                    Text(t.label, color = if (on) t.fg else Poko.muted, fontSize = 10.5.sp, fontWeight = FontWeight.Bold, maxLines = 1,
                        overflow = TextOverflow.Ellipsis, modifier = Modifier.padding(top = 2.dp))
                }
            }
        }
        }
        if (cur.modes.size > 1) Row(Modifier.fillMaxWidth().semantics { contentDescription = "Kiểu luyện" }, horizontalArrangement = Arrangement.spacedBy(6.dp, Alignment.CenterHorizontally)) {
            cur.modes.forEach { (id, label) ->
                val on = mode == id
                Text(label, color = if (on) Poko.onBrand else Poko.muted, fontSize = 12.sp, fontWeight = FontWeight.Bold,
                    modifier = Modifier.clip(CircleShape).background(if (on) Poko.brand else Color.Transparent)
                        .border(1.dp, if (on) androidx.compose.ui.graphics.lerp(Poko.line, Poko.info, 0.45f) else Poko.line, CircleShape)
                        .clickable(role = androidx.compose.ui.semantics.Role.Button) { onMode(id) }.semantics { selected = on }.padding(12.dp, 4.dp))
            }
        }
    }
}

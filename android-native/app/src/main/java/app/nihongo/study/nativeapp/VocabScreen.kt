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
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil3.compose.AsyncImage
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.graphics.Color
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive


/** Web formats: 'mastered' / 'learning' strings, or an SRS object with an optional status: 'mastered'. */
private fun JsonElement?.mastered() = (this as? JsonPrimitive)?.content == "mastered" || (this as? JsonObject).str("status") == "mastered"
private fun JsonElement?.practiced() = this != null

/**
 * A word deck: group chips (JLPT level, or lesson for Kính ngữ), search, due filter, list and flashcards.
 * Progress is the account's vocabStatus, like the web.
 */
@Composable
fun WordDeck(all: List<Word>, groups: List<String>, chip: (String) -> String, speech: Speech, modifier: Modifier,
             focus: String? = null, onFocused: () -> Unit = {}) {
    var level by rememberSaveable { mutableStateOf(groups.first()) }
    var query by rememberSaveable { mutableStateOf("") }
    var open by rememberSaveable { mutableStateOf(-1) }
    var dueOnly by rememberSaveable { mutableStateOf(false) }
    val status = LocalProfile.current.map("vocabStatus")
    var opened by remember { mutableIntStateOf(0) }
    // Opened from the widget or a notification: show that word's card.
    LaunchedEffect(focus, all) {
        val w = all.firstOrNull { it.id == focus } ?: return@LaunchedEffect
        if (w.level !in groups) return@LaunchedEffect onFocused()
        level = w.level; query = ""; dueOnly = false
        open = all.filter { it.level == w.level }.indexOf(w)
        opened++
        onFocused()
    }
    val q = query.trim().lowercase()
    val list = remember(all, level, q, dueOnly, status) {
        all.filter { it.level == level && (q.isEmpty() || q in it.searchKey) && (!dueOnly || Srs.isDue(status[it.id] as? JsonObject)) }
    }

    // The pager keeps the list it opened with: answering a card can drop it from "Đến hạn ôn", which must not move the pager.
    val pagerList = remember(open >= 0, opened) { list }
    if (open in pagerList.indices) {
        BackHandler { open = -1 }
        key(opened) { WordPager(pagerList, open, speech, modifier) }
        return
    }
    Column(modifier.fillMaxSize()) {
        LazyRow(contentPadding = PaddingValues(16.dp, 8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            items(groups) { l ->
                FilterChip(selected = level == l, onClick = { level = l }, label = { Text(chip(l)) },
                    colors = FilterChipDefaults.filterChipColors(selectedContainerColor = Poko.brand.copy(alpha = 0.2f)))
            }
            item {
                FilterChip(selected = dueOnly, onClick = { dueOnly = !dueOnly }, label = { Text("Đến hạn ôn") },
                    colors = FilterChipDefaults.filterChipColors(selectedContainerColor = Poko.brand.copy(alpha = 0.2f)))
            }
        }
        if (chip(level) != level) Text(level, fontWeight = FontWeight.Bold, modifier = Modifier.padding(horizontal = 16.dp))
        OutlinedTextField(query, { query = it }, placeholder = { Text("Tìm từ, cách đọc, nghĩa…") }, singleLine = true,
            shape = RoundedCornerShape(14.dp), modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp))
        val learned = list.count { status[it.id].mastered() }
        Text("${list.size} từ · đã thuộc $learned", color = Poko.muted, fontSize = 12.sp, modifier = Modifier.padding(16.dp, 8.dp))
        LazyColumn(contentPadding = PaddingValues(start = 16.dp, end = 16.dp, bottom = 16.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)) {
            itemsIndexed(list, key = { _, w -> w.id }, contentType = { _, _ -> 0 }) { index, w ->
                WordRow(w, status[w.id]) { open = index }
            }
        }
    }
}

@Composable
private fun WordRow(w: Word, st: JsonElement?, onClick: () -> Unit) {
    Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(Poko.card).clickable(onClick = onClick)
        .padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
        if (w.image != null) AsyncImage(w.image, null, contentScale = ContentScale.Crop,
            modifier = Modifier.size(52.dp).clip(RoundedCornerShape(12.dp)).background(Poko.cream))
        Column(Modifier.padding(start = 12.dp).weight(1f)) {
            Row(verticalAlignment = Alignment.Bottom) {
                Text(w.word, fontSize = 20.sp, fontWeight = FontWeight.Bold, style = TextStyle(localeList = JaLocale))
                if (w.reading.isNotEmpty() && w.reading != w.word)
                    Text(w.reading, color = Poko.muted, fontSize = 13.sp, style = TextStyle(localeList = JaLocale),
                        modifier = Modifier.padding(start = 8.dp, bottom = 2.dp))
            }
            Text(w.meaning, color = Poko.muted, fontSize = 14.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
        when {
            st.mastered() -> Text("✓", color = Poko.success, fontWeight = FontWeight.Bold)
            Srs.isDue(st as? JsonObject) -> Text("ôn", color = Poko.brandDeep, fontSize = 12.sp)
            st.practiced() -> Text("•", color = Poko.muted)
        }
    }
}

/** Flashcards: swipe left/right through the filtered list. */
@Composable
private fun WordPager(list: List<Word>, start: Int, speech: Speech, modifier: Modifier) {
    val pager = rememberPagerState(initialPage = start) { list.size }
    HorizontalPager(pager, modifier.fillMaxSize(), beyondViewportPageCount = 1, key = { list[it].id }) { page ->
        val w = list[page]
        Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(20.dp),
            horizontalAlignment = Alignment.CenterHorizontally) {
            Text("${page + 1} / ${list.size} · ${w.level}", color = Poko.muted, fontSize = 12.sp)
            if (w.image != null) AsyncImage(w.image, null, contentScale = ContentScale.Crop,
                modifier = Modifier.padding(top = 12.dp).fillMaxWidth(0.62f).aspectRatio(1f)
                    .clip(RoundedCornerShape(24.dp)).background(Poko.card))
            RubyText(w.wordRuby, size = 40.sp, bold = true, modifier = Modifier.padding(top = 16.dp))
            Text(w.meaning, fontSize = 18.sp, modifier = Modifier.padding(top = 8.dp))
            androidx.compose.foundation.layout.Row(verticalAlignment = Alignment.CenterVertically) {
                TextButton(onClick = { speech.sayWord(w, false) }) { Text("🔊 Nghe từ") }
                AiAnalyzeButton("vocab", w.word, "${w.reading.ifEmpty { w.word }} — ${w.meaning}")
            }
            MarkButtons(w, pager)
            if (w.exampleRuby.isNotEmpty()) Box(Modifier.fillMaxWidth().padding(top = 8.dp)
                .background(Poko.card, RoundedCornerShape(18.dp)).padding(16.dp)) {
                Column {
                    RubyText(w.exampleRuby, size = 17.sp, rubyColor = Poko.muted)
                    if (w.exampleVi.isNotEmpty()) Text(w.exampleVi, color = Poko.muted, modifier = Modifier.padding(top = 6.dp))
                    androidx.compose.foundation.layout.Row(verticalAlignment = Alignment.CenterVertically) {
                        TextButton(onClick = { speech.sayWord(w, true) }) { Text("🔊 Nghe câu") }
                        AiAnalyzeButton("sentence", w.example, w.exampleVi)
                    }
                    if (w.credit.isNotEmpty()) Text(w.credit, color = Poko.muted, fontSize = 11.sp)
                }
            }
            if (w.notes.isNotEmpty()) Box(Modifier.fillMaxWidth().padding(top = 8.dp)
                .background(Poko.card, RoundedCornerShape(18.dp)).padding(16.dp)) {
                Column {
                    Text("Mẹo / dễ nhầm", fontWeight = FontWeight.Bold, color = Poko.brandDeep, fontSize = 13.sp)
                    Text(w.notes, fontSize = 14.sp, lineHeight = 21.sp, style = TextStyle(localeList = JaLocale))
                }
            }
        }
    }
}

/** Same as the web flashcard: SM-2 review of the word, 10 EXP when known, 2 when not, then the next card. */
@Composable
private fun MarkButtons(w: Word, pager: androidx.compose.foundation.pager.PagerState) {
    val profile = LocalProfile.current
    val scope = rememberCoroutineScope()
    val st = profile.map("vocabStatus")[w.id]
    Row(horizontalArrangement = Arrangement.spacedBy(12.dp), modifier = Modifier.padding(vertical = 8.dp)) {
        listOf(false to "Chưa thuộc", true to "Đã thuộc").forEach { (known, label) ->
            Button(onClick = {
                profile.setStatus("vocabStatus", w.id, Srs.review(st as? JsonObject, known))
                profile.earnXp(if (known) 10 else 2)
                scope.launch { pager.animateScrollToPage(minOf(pager.currentPage + 1, pager.pageCount - 1)) }
            }, colors = ButtonDefaults.buttonColors(containerColor = if (known) Poko.success else Poko.brand),
                shape = RoundedCornerShape(14.dp)) { Text(label) }
        }
    }
    if (st != null) TextButton(onClick = {
        val cur = st as? JsonObject
        profile.setStatus("vocabStatus", w.id, if (st.mastered()) cur?.let { JsonObject(it - "status") }
            else JsonObject((cur ?: Srs.review(null, true)) + ("status" to JsonPrimitive("mastered"))))
    }) { Text(if (st.mastered()) "Bỏ đánh dấu đã thuộc" else "Đánh dấu đã thuộc hẳn", color = Poko.muted, fontSize = 13.sp) }
}

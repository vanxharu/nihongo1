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

private val LEVELS = listOf("N5", "N4", "N3")

@Composable
fun VocabScreen(speech: Speech, modifier: Modifier) {
    val context = LocalContext.current
    var all by remember { mutableStateOf<List<Word>>(emptyList()) }
    var level by rememberSaveable { mutableStateOf("N5") }
    var query by rememberSaveable { mutableStateOf("") }
    var open by rememberSaveable { mutableStateOf(-1) }
    LaunchedEffect(Unit) { all = Words.all(context) }
    val q = query.trim().lowercase()
    val list = remember(all, level, q) {
        all.filter { it.level == level && (q.isEmpty() || q in it.searchKey) }
    }

    if (open in list.indices) {
        BackHandler { open = -1 }
        WordPager(list, open, speech, modifier)
        return
    }
    Column(modifier.fillMaxSize()) {
        Row(Modifier.padding(horizontal = 16.dp, vertical = 8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            LEVELS.forEach { l ->
                FilterChip(selected = level == l, onClick = { level = l }, label = { Text(l) },
                    colors = FilterChipDefaults.filterChipColors(selectedContainerColor = Poko.brand.copy(alpha = 0.2f)))
            }
        }
        OutlinedTextField(query, { query = it }, placeholder = { Text("Tìm từ, cách đọc, nghĩa…") }, singleLine = true,
            shape = RoundedCornerShape(14.dp), modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp))
        Text("${list.size} từ", color = Poko.muted, fontSize = 12.sp, modifier = Modifier.padding(16.dp, 8.dp))
        LazyColumn(contentPadding = PaddingValues(start = 16.dp, end = 16.dp, bottom = 16.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)) {
            items(list, key = { it.id }, contentType = { 0 }) { w ->
                val index = list.indexOf(w)
                WordRow(w) { open = index }
            }
        }
    }
}

@Composable
private fun WordRow(w: Word, onClick: () -> Unit) {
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
            TextButton(onClick = { speech.say(w.word) }) { Text("🔊 Nghe từ") }
            if (w.exampleRuby.isNotEmpty()) Box(Modifier.fillMaxWidth().padding(top = 8.dp)
                .background(Poko.card, RoundedCornerShape(18.dp)).padding(16.dp)) {
                Column {
                    RubyText(w.exampleRuby, size = 17.sp, rubyColor = Poko.muted)
                    if (w.exampleVi.isNotEmpty()) Text(w.exampleVi, color = Poko.muted, modifier = Modifier.padding(top = 6.dp))
                    TextButton(onClick = { speech.say(w.example) }) { Text("🔊 Nghe câu") }
                }
            }
        }
    }
}

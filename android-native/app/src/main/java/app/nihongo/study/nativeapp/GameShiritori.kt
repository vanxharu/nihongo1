package app.nihongo.study.nativeapp

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil3.compose.AsyncImage
import kotlinx.coroutines.delay

/** Nối từ với Poko: endless until someone is stuck, the player ends on ん, or taps Kết thúc. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun ShiritoriGame(data: GameData, level: String, onEnd: (Int) -> Unit) {
    val speech = LocalSpeech.current
    val game = remember {
        val levels = listOf("N5", "N4", "N3").let { it.take(it.indexOf(level) + 1) }
        Shiritori(data, data.nouns.filter { it.w.level in levels })
    }
    val moves = remember { mutableStateListOf(false to game.start()) } // (by the player, word)
    var text by remember { mutableStateOf("") }
    var message by remember { mutableStateOf<String?>(null) }
    var hints by remember { mutableStateOf<List<Noun>>(emptyList()) }
    var hintsLeft by remember { mutableIntStateOf(3) }
    var over by remember { mutableStateOf<String?>(null) }
    val mine = moves.count { it.first }
    val myTurn = !moves.last().first && over == null
    val list = rememberLazyListState()

    LaunchedEffect(moves.size, over) { list.animateScrollToItem(moves.size - 1) }
    LaunchedEffect(moves.size) {
        if (!moves.last().first || over != null) return@LaunchedEffect
        delay(900)
        val n = game.poko()
        if (n == null) over = "Poko bí từ rồi, bạn thắng! 🎉" else { moves += false to n; speech.say(n.text) }
    }
    fun send() {
        if (!myTurn || text.isBlank()) return
        when (val r = game.answer(text)) {
            is Shiritori.Check.No -> message = r.why
            is Shiritori.Check.Ok -> {
                message = null; text = ""; hints = emptyList()
                if (r.endsInN) over = "「${r.noun.kana}」kết thúc bằng ん, bạn thua rồi!"
                moves += true to r.noun; speech.say(r.noun.text)
            }
        }
    }
    // The word ending in ん loses the game, so it earns no point.
    val score = if (over != null && moves.last().first && lastKana(moves.last().second.kana) == 'ん') mine - 1 else mine

    Column(Modifier.fillMaxSize().padding(horizontal = 12.dp)) {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Text("$score từ", fontWeight = FontWeight.Bold, fontSize = 20.sp, color = GameGreen, modifier = Modifier.weight(1f).padding(start = 4.dp))
            if (over == null) TextButton({ onEnd(score) }) { Text("Kết thúc", color = Poko.muted) }
        }
        LazyColumn(Modifier.weight(1f).fillMaxWidth(), state = list, contentPadding = PaddingValues(vertical = 8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            items(moves) { (byMe, n) -> Bubble(byMe, n) }
        }
        val end = over
        if (end != null) {
            Text(end, fontWeight = FontWeight.Bold, fontSize = 16.sp, color = Poko.brandDeep, style = TextStyle(localeList = JaLocale), modifier = Modifier.padding(4.dp, 8.dp))
            GameButton("Xem kết quả", modifier = Modifier.fillMaxWidth().padding(bottom = 12.dp)) { onEnd(score) }
            return@Column
        }
        if (hints.isNotEmpty()) FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            hints.forEach { h -> GameChip(false, "${h.kana} · ${shortMeaning(h.w)}") { text = h.kana; message = null } }
        }
        Text(message ?: if (myTurn) "Đến lượt bạn: từ bắt đầu bằng「${game.need}」" else "Poko đang nghĩ…", fontSize = 15.sp, fontWeight = FontWeight.Bold,
            color = if (message != null) Poko.brandDeep else Poko.ink, style = TextStyle(localeList = JaLocale), modifier = Modifier.padding(4.dp, 6.dp))
        OutlinedTextField(text, { text = Kana.fromRomaji(it); message = null }, placeholder = { Text("Gõ romaji hoặc kana") }, singleLine = true,
            shape = RoundedCornerShape(14.dp), textStyle = TextStyle(fontSize = 20.sp, localeList = JaLocale), isError = message != null,
            keyboardOptions = KeyboardOptions(autoCorrectEnabled = false, imeAction = ImeAction.Send), keyboardActions = KeyboardActions(onSend = { send() }),
            modifier = Modifier.fillMaxWidth())
        Row(Modifier.fillMaxWidth().padding(vertical = 8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            TextButton({ game.hints().let { if (it.isEmpty()) message = "Poko cũng không nghĩ ra từ nào…" else { hints = it; hintsLeft-- } } },
                enabled = myTurn && hintsLeft > 0 && hints.isEmpty()) { Text("💡 Gợi ý ($hintsLeft)") }
            GameButton("Nối từ", Poko.brand, myTurn && text.isNotBlank(), Modifier.weight(1f)) { send() }
        }
    }
}

@Composable
private fun Bubble(byMe: Boolean, n: Noun) = Row(Modifier.fillMaxWidth(), horizontalArrangement = if (byMe) Arrangement.End else Arrangement.Start, verticalAlignment = Alignment.Bottom) {
    if (!byMe) AsyncImage("${BuildConfig.SITE}/mascot/poko/hero.webp", "Poko", contentScale = ContentScale.Crop,
        modifier = Modifier.padding(end = 8.dp).size(40.dp).clip(CircleShape).background(Poko.line))
    Column(Modifier.widthIn(max = 260.dp).background(if (byMe) Poko.brand.copy(alpha = 0.16f) else Poko.card, RoundedCornerShape(18.dp))
        .border(1.dp, Poko.line, RoundedCornerShape(18.dp)).padding(14.dp, 8.dp)) {
        Text(n.text, fontSize = 22.sp, fontWeight = FontWeight.Bold, style = TextStyle(localeList = JaLocale))
        if (n.kana != n.text) Text(n.kana, color = Poko.brandDeep, fontSize = 14.sp, style = TextStyle(localeList = JaLocale))
        Text(shortMeaning(n.w), color = Poko.muted, fontSize = 13.sp)
    }
}

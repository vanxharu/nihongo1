package app.nihongo.study.nativeapp

import android.content.Context
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil3.compose.AsyncImage
import kotlinx.coroutines.delay
import kotlin.math.ceil

private const val SECONDS = 60f

/** Ghép cặp tốc độ: boards of five words and their meanings (or pictures) until the minute is over. */
@Composable
internal fun MatchGame(data: GameData, level: String, onEnd: (Int) -> Unit) {
    val prefs = LocalContext.current.getSharedPreferences("games", Context.MODE_PRIVATE)
    val speech = LocalSpeech.current
    var pictures by remember { mutableStateOf(prefs.getBoolean("match_pictures", false)) }
    val pool = remember(pictures) { data.words.filter { it.level == level && (!pictures || it.image != null) } }
    var board by remember(pictures) { mutableStateOf(matchBoard(pool)) }
    val right = remember(board) { board.shuffled() }
    var done by remember(board) { mutableStateOf(emptySet<String>()) }
    var left by remember(board) { mutableStateOf<String?>(null) } // chosen word
    var other by remember(board) { mutableStateOf<String?>(null) } // chosen meaning
    var wrong by remember(board) { mutableStateOf<Pair<String, String>?>(null) }
    val time = remember { mutableFloatStateOf(SECONDS) }
    val seconds by remember { derivedStateOf { ceil(time.floatValue).toInt() } }
    var score by remember { mutableIntStateOf(0) }

    GameClock(true) { dt -> if (time.floatValue > 0f) { time.floatValue -= dt; if (time.floatValue <= 0f) onEnd(score) } }
    LaunchedEffect(wrong) { if (wrong != null) { delay(400); wrong = null } }
    LaunchedEffect(done) { if (board.isNotEmpty() && done.size == board.size) { delay(250); board = matchBoard(pool, board.map { it.id }.toSet()) } }

    fun pick(id: String, word: Boolean) {
        if (id in done || wrong != null || time.floatValue <= 0f) return
        if (word) left = if (left == id) null else id else other = if (other == id) null else id
        val a = left ?: return; val b = other ?: return
        if (a == b) { done = done + a; score++; speech.say(board.first { it.id == a }.word) }
        else { wrong = a to b; time.floatValue = maxOf(0.01f, time.floatValue - 2f) }
        left = null; other = null
    }

    Column(Modifier.fillMaxSize().padding(16.dp, 4.dp)) {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            Text("⏱ $seconds", fontWeight = FontWeight.Bold, fontSize = 20.sp, color = if (seconds <= 10) Poko.brandDeep else Poko.ink, modifier = Modifier.weight(1f))
            // Only before the first pair: changing later would restart the board while the clock runs.
            if (score == 0 && done.isEmpty()) listOf(false to "Nghĩa", true to "Hình").forEach { (p, label) ->
                GameChip(pictures == p, label) { pictures = p; time.floatValue = SECONDS; prefs.edit().putBoolean("match_pictures", p).apply() }
            }
            Text("$score cặp", fontWeight = FontWeight.Bold, fontSize = 20.sp, color = GameGreen, textAlign = TextAlign.End, modifier = Modifier.weight(1f))
        }
        LinearProgressIndicator({ (time.floatValue / SECONDS).coerceIn(0f, 1f) }, Modifier.fillMaxWidth().padding(vertical = 8.dp), color = Poko.brand, trackColor = Poko.line)
        Row(Modifier.weight(1f).padding(bottom = 12.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            listOf(true to board, false to right).forEach { (isWord, list) ->
                Column(Modifier.weight(1f).fillMaxHeight(), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    list.forEach { w ->
                        val state = when {
                            w.id in done -> GameGreenBg
                            w.id == (if (isWord) wrong?.first else wrong?.second) -> GameRedBg
                            w.id == (if (isWord) left else other) -> Poko.brand.copy(alpha = 0.18f)
                            else -> Poko.card
                        }
                        MatchCard(w, isWord, pictures, state, w.id in done, w.id == (if (isWord) left else other), Modifier.weight(1f)) { pick(w.id, isWord) }
                    }
                }
            }
        }
    }
}

@Composable
private fun MatchCard(w: Word, isWord: Boolean, picture: Boolean, color: Color, done: Boolean, chosen: Boolean, modifier: Modifier, onClick: () -> Unit) =
    Box(modifier.fillMaxWidth().alpha(if (done) 0.35f else 1f).clip(RoundedCornerShape(16.dp)).background(color)
        .border(if (chosen) 2.dp else 1.dp, if (chosen) Poko.brand else Poko.line, RoundedCornerShape(16.dp))
        .clickable(enabled = !done, onClick = onClick).padding(8.dp), contentAlignment = Alignment.Center) {
        var failed by remember(w.id) { mutableStateOf(false) }
        when {
            isWord -> Text(w.word, fontSize = if (w.word.length > 7) 17.sp else 22.sp, fontWeight = FontWeight.Bold, textAlign = TextAlign.Center,
                maxLines = 3, overflow = TextOverflow.Ellipsis, style = TextStyle(localeList = JaLocale))
            // No picture (offline): the meaning, so the pair can still be made.
            picture && !failed -> AsyncImage(w.image, null, contentScale = ContentScale.Fit, onError = { failed = true },
                modifier = Modifier.fillMaxHeight().aspectRatio(1f, matchHeightConstraintsFirst = true).clip(RoundedCornerShape(12.dp)))
            else -> Text(shortMeaning(w), fontSize = 15.sp, lineHeight = 19.sp, textAlign = TextAlign.Center, maxLines = 4, overflow = TextOverflow.Ellipsis)
        }
    }

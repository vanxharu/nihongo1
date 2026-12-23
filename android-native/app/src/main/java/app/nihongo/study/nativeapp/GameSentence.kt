package app.nihongo.study.nativeapp

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.toRect
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.LayoutCoordinates
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.positionInRoot
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.unit.toSize
import androidx.compose.ui.zIndex

private const val ROUND = 8

/** Xếp câu: eight sentences; a sentence counts when it is put in order without looking at the answer. */
@Composable
internal fun SentenceGame(data: GameData, level: String, onEnd: (Int) -> Unit) {
    val round = remember { data.sentences.filter { it.word.level == level }.shuffled().take(ROUND) }
    var index by remember { mutableIntStateOf(0) }
    var score by remember { mutableIntStateOf(0) }
    Column(Modifier.fillMaxSize().padding(16.dp, 4.dp)) {
        Row(Modifier.fillMaxWidth()) {
            Text("Câu ${index + 1} / ${round.size}", color = Poko.muted, fontSize = 15.sp, modifier = Modifier.weight(1f))
            Text("$score câu đúng", fontWeight = FontWeight.Bold, fontSize = 15.sp, color = GameGreen)
        }
        LinearProgressIndicator({ (index + 1f) / round.size }, Modifier.fillMaxWidth().padding(vertical = 8.dp), color = Poko.brand, trackColor = Poko.line)
        key(index) {
            SentencePuzzle(round[index], Modifier.weight(1f)) { ok ->
                if (ok) score++
                if (index < round.size - 1) index++ else onEnd(score)
            }
        }
    }
}

/** Where a piece dropped at [p] goes among the answer's pieces, laid out in rows from left to right. */
internal fun dropIndex(pieces: List<Rect>, p: Offset) = pieces.count { it.bottom < p.y || it.top <= p.y && it.center.x < p.x }

@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun SentencePuzzle(s: GameSentence, modifier: Modifier, start: List<Int> = emptyList(), next: (Boolean) -> Unit) {
    val speech = LocalSpeech.current
    val order = remember { shuffledPieces(s.texts) }
    var answer by remember { mutableStateOf(start) }
    var state by remember { mutableStateOf("") } // "", "bad", "ok", "shown"
    val done = state == "ok" || state == "shown"
    val spots = remember { HashMap<Int, Rect>() }
    var box by remember { mutableStateOf(Rect.Zero) }
    var drag by remember { mutableStateOf<Int?>(null) }
    var moved by remember { mutableStateOf(Offset.Zero) }

    fun edit(new: List<Int>) { answer = new; if (state == "bad") state = "" }
    fun drop(i: Int) {
        val at = (spots[i] ?: return).center + moved
        val rest = answer - i
        edit(if (at.y <= box.bottom + 12f) rest.toMutableList().apply { add(dropIndex(rest.mapNotNull(spots::get), at), i) } else rest)
    }
    val anyRuby = remember(s) { s.pieces.any { p -> p.any { it.reading != null } } }
    @Composable fun Piece(i: Int) = key(i) {
        val wrong = state == "bad" && s.texts[i] != s.texts[answer.indexOf(i).coerceAtLeast(0)]
        val enabled by rememberUpdatedState(!done)
        val shape = RoundedCornerShape(14.dp)
        Box(Modifier
            // Measured outside the layer: a piece's place does not follow the finger.
            .onGloballyPositioned { spots[i] = it.rect() }
            .zIndex(if (drag == i) 1f else 0f)
            .graphicsLayer { if (drag == i) { translationX = moved.x; translationY = moved.y; scaleX = 1.06f; scaleY = 1.06f } }
            .background(when { done -> GameGreenBg; wrong -> GameRedBg; else -> Poko.card }, shape).border(1.dp, if (drag == i) Poko.brand else Poko.line, shape)
            .pointerInput(i) {
                detectDragGestures(onDragStart = { if (enabled) { drag = i; moved = Offset.Zero } }, onDragCancel = { drag = null },
                    onDragEnd = { if (drag == i) { if (enabled) drop(i); drag = null } }) { change, by -> change.consume(); moved += by }
            }
            .clickable(enabled = !done) { edit(if (i in answer) answer - i else answer + i) }
            .padding(12.dp, 8.dp)) { RubyText(s.pieces[i], size = 20.sp, rubyColor = Poko.muted, reserveRuby = anyRuby) }
    }

    Column(modifier.fillMaxWidth().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Text(s.word.exampleVi, fontSize = 20.sp, lineHeight = 27.sp, fontWeight = FontWeight.Bold, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth().padding(top = 8.dp))
        Box(Modifier.zIndex(if (drag in answer) 1f else 0f).fillMaxWidth().heightIn(min = 132.dp).onGloballyPositioned { box = it.rect() }
            .background(Poko.card, RoundedCornerShape(20.dp)).border(1.dp, Poko.line, RoundedCornerShape(20.dp)).padding(12.dp)) {
            if (answer.isEmpty()) Text("Kéo hoặc chạm các mảnh bên dưới", color = Poko.muted, fontSize = 14.sp, modifier = Modifier.align(Alignment.Center))
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) { answer.forEach { Piece(it) } }
        }
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) { order.filter { it !in answer }.forEach { Piece(it) } }
        when (state) {
            "bad" -> Text("Chưa khớp câu mẫu, các mảnh màu hồng đang lệch chỗ. Tiếng Nhật có khi đảo được trật tự, ở đây hãy xếp theo câu mẫu.", color = Poko.brandDeep, fontWeight = FontWeight.Bold)
            "ok" -> Text("🎉 Chính xác!", color = GameGreen, fontWeight = FontWeight.Bold)
            "shown" -> Text("Đáp án là câu ở trên.", color = Poko.muted, fontWeight = FontWeight.Bold)
        }
        if (done) {
            TextButton({ speech.say(s.word.example) }) { Text("🔊 Nghe câu") }
            GameButton("Câu tiếp") { next(state == "ok") }
        } else {
            GameButton("Kiểm tra", GameGreen, answer.size == s.pieces.size) {
                state = if (answer.map(s.texts::get) == s.texts) "ok" else "bad"
                if (state == "ok") speech.say(s.word.example)
            }
            TextButton({ answer = s.pieces.indices.toList(); state = "shown" }, Modifier.align(Alignment.CenterHorizontally)) { Text("Xem đáp án", color = Poko.muted) }
        }
    }
}

private fun LayoutCoordinates.rect(): Rect = size.toSize().toRect().translate(positionInRoot())

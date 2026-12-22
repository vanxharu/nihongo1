package app.nihongo.study.nativeapp

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.layout
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlin.random.Random

private class Drop(val w: Word, val options: List<String>, val x: Float) { val y = mutableFloatStateOf(0f) } // 0 = top, 1 = ground

/** Mưa từ vựng: up to three words fall at once; the answers are for the lowest one. Three misses end the round. */
@Composable
internal fun RainGame(data: GameData, level: String, onEnd: (Int) -> Unit) {
    val pool = remember { rainWords(data.words.filter { it.level == level }) }
    val queue = remember { ArrayDeque<Word>() }
    val drops = remember { mutableStateListOf<Drop>() }
    var score by remember { mutableIntStateOf(0) }
    var lives by remember { mutableIntStateOf(3) }
    var last by remember { mutableStateOf<Pair<Word, Boolean>?>(null) }
    val speech = LocalSpeech.current

    fun spawn() {
        if (queue.isEmpty()) queue += pool.shuffled()
        val w = queue.removeFirst()
        drops += Drop(w, readingOptions(w, pool), Random.nextFloat())
    }
    fun resolve(ok: Boolean) {
        val d = drops.removeAt(0)
        last = d.w to ok
        speech.say(d.w.word)
        if (ok) score++ else if (--lives == 0) onEnd(score)
    }
    remember { spawn() }
    GameClock(lives > 0) { dt ->
        if (lives == 0) return@GameClock
        val step = dt / fallSeconds(score)
        drops.forEach { it.y.floatValue += step }
        if (drops.firstOrNull()?.let { it.y.floatValue >= 1f } == true) resolve(false)
        // A new word once the newest has cleared the top; more overlap as the player gets going.
        val gap = if (score < 5) 0.6f else 0.36f
        if (lives > 0 && drops.size < 3 && (drops.lastOrNull()?.y?.floatValue ?: 1f) >= gap) spawn()
    }

    Column(Modifier.fillMaxSize()) {
        Row(Modifier.fillMaxWidth().padding(16.dp, 4.dp), horizontalArrangement = Arrangement.SpaceBetween) {
            Text("❤️".repeat(lives) + "🤍".repeat(3 - lives), fontSize = 18.sp)
            Text("$score từ", fontWeight = FontWeight.Bold, fontSize = 20.sp, color = GameGreen)
        }
        Box(Modifier.weight(1f).fillMaxWidth().padding(horizontal = 12.dp).clip(RoundedCornerShape(20.dp))
            .background(Brush.verticalGradient(listOf(Color(0xFFDBEAFE), Color(0xFFF0F9FF)))).border(1.dp, Poko.line, RoundedCornerShape(20.dp)).clipToBounds()) {
            drops.forEachIndexed { i, d -> key(d) { FallingWord(d, i == 0) } }
        }
        // The word just answered or missed, with its reading: this is where the learning happens.
        Text(last?.let { (w, ok) -> "${if (ok) "✓" else "✗"} ${w.word} = ${plainKana(w)} · ${shortMeaning(w)}" } ?: "Chọn cách đọc của từ được tô đậm",
            color = when (last?.second) { true -> GameGreen; false -> Poko.brandDeep; null -> Poko.muted }, fontSize = 15.sp, maxLines = 2, minLines = 2,
            textAlign = TextAlign.Center, style = TextStyle(localeList = JaLocale), modifier = Modifier.fillMaxWidth().padding(16.dp, 8.dp))
        val target = drops.firstOrNull()
        Column(Modifier.padding(12.dp, 0.dp, 12.dp, 12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            target?.options.orEmpty().chunked(2).forEach { pair ->
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    pair.forEach { o ->
                        Box(Modifier.weight(1f).heightIn(min = 58.dp).clip(RoundedCornerShape(16.dp)).background(Poko.card).border(1.dp, Poko.line, RoundedCornerShape(16.dp))
                            // The word may have landed between the touch and the click: answer only for the word these options belong to.
                            .clickable { if (lives > 0 && drops.firstOrNull() === target) resolve(o == plainKana(target!!.w)) }.padding(8.dp), contentAlignment = Alignment.Center) {
                            Text(o, fontSize = if (o.length > 8) 16.sp else 20.sp, fontWeight = FontWeight.Bold, textAlign = TextAlign.Center, style = TextStyle(localeList = JaLocale))
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun FallingWord(d: Drop, target: Boolean) = Text(d.w.word, fontSize = 24.sp, fontWeight = FontWeight.Bold, color = if (target) Color.White else Poko.muted,
    style = TextStyle(localeList = JaLocale),
    modifier = Modifier.layout { m, c ->
        val p = m.measure(c.copy(minWidth = 0, minHeight = 0))
        // The position is read while placing, so a frame moves the word without recomposing or measuring it.
        layout(c.maxWidth, c.maxHeight) { p.place((d.x * (c.maxWidth - p.width)).toInt(), (d.y.floatValue * (c.maxHeight - p.height)).toInt()) }
    }.background(if (target) Color(0xFF2563EB) else Color.White.copy(alpha = 0.85f), RoundedCornerShape(14.dp)).padding(14.dp, 8.dp))

package app.nihongo.study.nativeapp

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.compositeOver
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.serialization.json.JsonObject

private val Gold = Color(0xFFFCD581)

/** web visibleShadowingCue: the latest cue that has started (the first cue before any has). */
internal fun visibleCue(cues: List<Cue>, time: Double): Int {
    var latest = -1
    cues.forEachIndexed { i, c -> if (c.start <= time && (latest < 0 || c.start >= cues[latest].start)) latest = i }
    return if (latest >= 0) latest else if (cues.isNotEmpty()) 0 else -1
}

/** web "Hiển thị" pills beside the player: Furigana and Dịch. */
@Composable
fun ShadowingShowPills(furigana: Boolean, translation: Boolean, onFurigana: () -> Unit, onTranslation: () -> Unit, modifier: Modifier = Modifier) =
    Row(modifier, horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
        Text("Hiển thị", color = Poko.muted, fontSize = 12.sp, modifier = Modifier.width(64.dp))
        Pill("Furigana", furigana, onFurigana); Pill("Dịch", translation, onTranslation)
    }

@Composable
private fun Pill(label: String, on: Boolean, onClick: () -> Unit) =
    Text(label, color = if (on) Poko.brand else Poko.muted, fontSize = 11.sp, fontWeight = FontWeight.SemiBold,
        modifier = Modifier.height(26.dp).clip(CircleShape).background(if (on) Poko.brand.copy(alpha = 0.15f) else Color.Transparent)
            .border(1.dp, if (on) Poko.brand.copy(alpha = 0.5f) else Poko.line.copy(alpha = 0.25f), CircleShape).clickable(onClick = onClick)
            .wrapContentHeight().padding(horizontal = 9.dp))

/**
 * web ShadowingHub karaoke stage (phone): "Câu i / N", the previous line, the playing line in a gold frame (tap for meaning and analysis,
 * translation, ✨), then the other lines to jump to, the next one at the top.
 */
@Composable
fun KaraokeStage(cues: List<Cue>, index: Int, time: Double, furigana: Boolean, translation: Boolean, analysis: Map<String, JsonObject>,
                 modifier: Modifier = Modifier, hideAnswer: (() -> Unit)? = null, onInsight: (Cue) -> Unit, onJump: (Int) -> Unit) {
    val ja = TextStyle(localeList = JaLocale)
    val shown = cues.getOrNull(index)
    Column(modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(Poko.soft.copy(alpha = 0.06f).compositeOver(Poko.card))
        .border(1.dp, Poko.line.copy(alpha = 0.28f), RoundedCornerShape(16.dp)).padding(12.dp)) {
        Row(Modifier.fillMaxWidth().padding(bottom = 4.dp), verticalAlignment = Alignment.CenterVertically) {
            Text(if (shown != null) "Câu ${index + 1} / ${cues.size}" else "Sẵn sàng nghe", color = Poko.muted, fontSize = 12.sp, modifier = Modifier.weight(1f))
            hideAnswer?.let { Text("Ẩn đáp án", color = Poko.muted, fontSize = 12.sp, textDecoration = androidx.compose.ui.text.style.TextDecoration.Underline, modifier = Modifier.clickable(onClick = it)) }
        }
        // lyric-frame: previous line, then the playing line
        Column(Modifier.fillMaxWidth().height(216.dp)) {
            Box(Modifier.fillMaxWidth().height(32.dp), Alignment.Center) {
                cues.getOrNull(index - 1)?.let { p ->
                    Text(p.text, color = Poko.muted, fontSize = 13.6.sp, lineHeight = 17.sp, textAlign = TextAlign.Center, maxLines = 2, overflow = TextOverflow.Ellipsis, style = ja,
                        modifier = Modifier.fillMaxWidth().alpha(0.55f).clickable { onJump(index - 1) }.padding(horizontal = 8.dp))
                }
            }
            Box(Modifier.fillMaxWidth().weight(1f).padding(bottom = 6.dp).clip(RoundedCornerShape(14.dp)).background(Gold.copy(alpha = 0.08f))
                .border(1.5.dp, Gold.copy(alpha = 0.55f), RoundedCornerShape(14.dp))) {
                Box(Modifier.padding(start = 12.dp, top = 5.dp).size(6.dp).clip(CircleShape).background(Color(0xFF4ADE80)))
                Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(10.dp, 13.dp, 10.dp, 2.dp), verticalArrangement = Arrangement.Center,
                    horizontalAlignment = Alignment.CenterHorizontally) {
                    if (shown == null) Text("Bấm phát video hoặc chọn một câu bên dưới", color = Poko.muted, fontSize = 14.sp, textAlign = TextAlign.Center)
                    else {
                        Box(Modifier.clip(RoundedCornerShape(8.dp)).clickable { onInsight(shown) }.a11y("Xem nghĩa và phân tích câu đang phát")) {
                            RubyText(shown.parts, size = 20.8.sp, bold = true, furigana = furigana,
                                progress = if (shown.end > shown.start) ((time - shown.start) / (shown.end - shown.start)).toFloat().coerceIn(0f, 1f) else null,
                                fill = if (shown.timings.isEmpty()) null else { o -> shown.fillAt(time, o) ?: 0f })
                        }
                        val tr = analysis[shown.text]?.str("translation")?.ifEmpty { null } ?: shown.translation
                        if (translation && tr.isNotEmpty()) {
                            Box(Modifier.fillMaxWidth().padding(top = 2.dp).height(1.dp).background(Poko.line.copy(alpha = 0.05f)))
                            Text(tr, color = Poko.ink, fontSize = 13.sp, lineHeight = 18.sp, textAlign = TextAlign.Center, modifier = Modifier.padding(top = 4.dp))
                        }
                        AiAnalyzeButton("video", shown.text)
                    }
                }
            }
            Box(Modifier.fillMaxWidth().height(1.dp).background(Poko.line.copy(alpha = 0.25f)))
        }
        // lyric-scroll: the other lines; the next line stays at the top while playing.
        val others = cues.withIndex().filter { it.index != index }
        val list = rememberLazyListState(maxOf(0, others.indexOfFirst { it.index == index + 1 }))
        LaunchedEffect(index) { others.indexOfFirst { it.index == index + 1 }.let { if (it >= 0) list.animateScrollToItem(it) } }
        LazyColumn(Modifier.fillMaxWidth().height(160.dp).padding(top = 6.dp), state = list) {
            itemsIndexed(others, key = { _, c -> c.index }) { _, (i, c) ->
                Text(c.text, color = Poko.muted, fontSize = 14.4.sp, lineHeight = 21.sp, textAlign = TextAlign.Center, maxLines = 2, overflow = TextOverflow.Ellipsis, style = ja,
                    modifier = Modifier.fillMaxWidth().heightIn(min = 41.dp).clickable { onJump(i) }.wrapContentHeight().padding(horizontal = 8.dp, vertical = 6.dp))
            }
        }
    }
}

package app.nihongo.study.nativeapp

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.ui.graphics.Brush
import androidx.compose.material3.Text
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.unit.dp
import androidx.compose.foundation.layout.offset
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.intl.LocaleList
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.sp

/** Japanese locale, so kanji use Japanese glyph shapes on Vietnamese phones. */
val JaLocale = LocaleList("ja")

/**
 * Text with furigana above the kanji. Plain parts are split per character so long sentences wrap;
 * each kanji group stays together with its reading.
 */
/** Japanese wraps per character; other text (Vietnamese) wraps per word, keeping its trailing space. */
// Closing punctuation and small kana ride with the character before them, so 。 or っ never starts a line on its own (Japanese kinsoku).
private val CELL = Regex("""[(（][\s\u3000]*[)）][、。]*|[「『（〔【(]*[\u3000-\u9FFF\uFF00-\uFFEF][、。，．！？」』）〕】ー…ぁぃぅぇぉっゃゅょァィゥェォッャュョ!?.,)]*|[^\s\u3000-\u9FFF\uFF00-\uFFEF]+\s*|\s+""")
internal fun cellsOf(text: String): List<String> = CELL.findAll(text).map { it.value }.toList()

/** Text marked like {漢字|よみ} (the web's keigo furigana format) as ruby parts. */
private val MARK = Regex("""\{([^|{}]+)\|([^{}]+)\}""")
fun parseMarked(text: String): List<Ruby> {
    val src = text.replace(Regex("""\{([^|{}]+)\}"""), "$1")
    val out = mutableListOf<Ruby>(); var last = 0
    for (m in MARK.findAll(src)) {
        if (m.range.first > last) out += Ruby(src.substring(last, m.range.first), null)
        out += Ruby(m.groupValues[1], m.groupValues[2]); last = m.range.last + 1
    }
    if (last < src.length) out += Ruby(src.substring(last), null)
    return out
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun RubyText(
    parts: List<Ruby>,
    modifier: Modifier = Modifier,
    size: TextUnit = 18.sp,
    color: Color = Poko.ink,
    rubyColor: Color = Poko.brandDeep,
    bold: Boolean = false,
    furigana: Boolean = true,
    progress: Float? = null,
    litColor: Color = Poko.accent,
    /** Measured karaoke (web karaokeVisualFill): how much of the character at a text offset is sung, 0..1; wins over [progress]. */
    fill: ((Int) -> Float)? = null,
    /** Something drawn in the line before the character at this text offset (Đọc hiểu's blank / answer). */
    insertAt: Int = -1,
    insert: (@Composable () -> Unit)? = null,
    center: Boolean = false,
    /** Keep the furigana row even with no reading here, so pieces side by side (Xếp câu) stay the same height. */
    reserveRuby: Boolean = false,
) {
    val cells = remember(parts, insertAt) {
        var o = 0
        parts.flatMap { p -> if (p.reading == null) cellsOf(p.base).map { Ruby(it, null) } else listOf(p) }.flatMap { c ->
            val at = o; o += c.base.length
            // A blank inside a "は。"-style cell splits it, so the insert still has its place.
            if (c.reading == null && insertAt in (at + 1) until o) listOf(Ruby(c.base.take(insertAt - at), null), Ruby(c.base.drop(insertAt - at), null)) else listOf(c)
        }
    }
    val base = TextStyle(fontSize = size, color = color, localeList = JaLocale,
        fontWeight = if (bold) FontWeight.Bold else FontWeight.Normal, lineHeight = size * 1.25f)
    val top = TextStyle(fontSize = size * 0.45f, color = rubyColor, localeList = JaLocale, lineHeight = size * 0.5f)
    // Lines without any reading take no room for furigana.
    val showRuby = furigana && (reserveRuby || cells.any { it.reading != null })
    FlowRow(modifier, horizontalArrangement = if (center) Arrangement.Center else Arrangement.Start) {
        // Karaoke (web KaraokeCaption, estimated timing): each cell weighs its reading's length and fills character by character, like the web's --karaoke-fill.
        val weights = cells.map { maxOf(1, (it.reading ?: it.base).length) }
        val total = weights.sum().toFloat()
        var acc = 0
        var offset = 0
        for ((i, c) in cells.withIndex()) {
            val from = acc / total; acc += weights[i]; val to = acc / total
            val at = offset; offset += c.base.length
            if (insert != null && at == insertAt) Column(horizontalAlignment = Alignment.CenterHorizontally) { if (showRuby) Text("\u3000", style = top, maxLines = 1); insert() }
            val chars = cellsOf(c.base)
            val fills: List<Float>? = when {
                fill != null -> { var o = at; chars.map { ch -> fill(o).also { o += ch.length } } }
                progress != null -> { val cf = ((progress - from) / (to - from)).coerceIn(0f, 1f); chars.indices.map { k -> (cf * chars.size - k).coerceIn(0f, 1f) } }
                else -> null
            }
            val lit = fills != null && fills.all { it >= 1f }
            val current = fills != null && !lit && fills.first() > 0f
            // Cells line up on the base text's baseline whatever height their furigana line has.
            Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.alignBy(androidx.compose.ui.layout.LastBaseline).then(if (current) Modifier.offset(y = (-2).dp) else Modifier)) {
                // An empty line would use the Latin font's height, so kana cells sat higher than kanji with readings: pad with an ideographic space.
                if (showRuby) Text(c.reading ?: "\u3000", style = top, maxLines = 1)
                if (current) Row { chars.forEachIndexed { k, ch -> val f = fills!![k]
                    Text(ch, style = if (f >= 1f) base.copy(color = litColor) else if (f <= 0f) base
                        else base.copy(brush = Brush.horizontalGradient(0f to litColor, f to litColor, f to color, 1f to color))) } }
                else Text(c.base, style = if (lit) base.copy(color = litColor) else base)
            }
        }
        if (insert != null && insertAt >= offset) Column(horizontalAlignment = Alignment.CenterHorizontally) { if (showRuby) Text("\u3000", style = top, maxLines = 1); insert() }
    }
}

/** [parts] without the text from [from] until [to] (cells cut by the edges keep their text, not their reading). */
internal fun cutRuby(parts: List<Ruby>, from: Int, to: Int): List<Ruby> {
    val out = mutableListOf<Ruby>()
    var at = 0
    for (p in parts) {
        val end = at + p.base.length
        when {
            end <= from || at >= to -> out += p
            else -> {
                if (at < from) out += Ruby(p.base.substring(0, from - at), null)
                if (end > to) out += Ruby(p.base.substring(to - at), null)
            }
        }
        at = end
    }
    return out
}

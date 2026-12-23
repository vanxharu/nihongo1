package app.nihongo.study.nativeapp

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

// The web card is written in dark Tailwind colours, but the site's theme (brandUtilities.css, always on) repaints them:
// #272B3C / #1E212E → surface, slate text → ink / muted, #43EEF7 → primary, slate borders → line, x-900/60 badges → 12% of the hue over surface.
private val CardTop get() = Poko.card
private val CardBottom get() = Poko.card
private val CardLine get() = Poko.line.copy(alpha = 0.7f)
private val Slate100 get() = Poko.ink; private val Slate200 get() = Poko.ink; private val Slate300 get() = Poko.ink
private val Slate400 get() = Poko.muted; private val Slate700 get() = Poko.line; private val Slate900 get() = Poko.ink
private val Furi get() = Poko.brand
/** color-mix(in srgb, [c] 12%, var(--ui-surface)) at 60% (the theme's bg-*-900/60). */
private fun tint(c: Color) = androidx.compose.ui.graphics.lerp(Poko.card, c, 0.12f).copy(alpha = 0.6f)

private fun isKanji(c: Char) = c in '\u4e00'..'\u9faf'

/** Uniform kanji tile colours of the web (UNIFORM_KANJI_THEME), light or dark: bg, text, border, badge bg, badge text, badge border. */
/** UNIFORM_KANJI_THEME under the site theme: bg / badge bg → surface, text → ink, borders → line (the dark: variants lose to the theme's !important). */
private fun tileColors() = listOf(Poko.card, Poko.ink, Poko.line, Poko.card, Poko.ink, Poko.line)

/**
 * web VocabListItemCard (phone layout): number, the word as kanji tiles (furigana above, Hán Việt below; a tile opens Chi tiết Kanji),
 * ♥ / 🔊 / AI, the example with its 🔊 / AI, then part of speech, meanings and translations, then synonyms, antonyms, related words, notes.
 */
@Composable
fun VocabListCard(w: Word, number: Int, mastered: Boolean, starred: Boolean, hv: (Char) -> String, onStar: () -> Unit, onKanji: (String) -> Unit, modifier: Modifier = Modifier,
                  links: @Composable () -> Unit = {}, onOpen: () -> Unit) {
    val speech = LocalSpeech.current
    val ja = TextStyle(localeList = JaLocale)
    Column(modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp))
        .border(1.dp, if (mastered) Color(0x4D10B981) else CardLine, RoundedCornerShape(12.dp))) {
        Column(Modifier.fillMaxWidth().background(CardTop).clickable(onClick = onOpen)) {
            Row(Modifier.fillMaxWidth().padding(10.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                Text("$number", color = Slate100, fontSize = 18.sp, fontWeight = FontWeight.ExtraBold, fontFamily = FontFamily.Serif, modifier = Modifier.padding(top = 2.dp))
                Box(Modifier.weight(1f)) { WordTiles(w, hv, onKanji) }
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(if (starred) "♥" else "♡", color = if (starred) Color(0xFFF43F5E) else Slate400, fontSize = 20.sp,
                        modifier = Modifier.clip(RoundedCornerShape(6.dp)).clickable(onClick = onStar).a11y(if (starred) "Bỏ yêu thích" else "Yêu thích").padding(4.dp))
                    Text("🔊", color = Slate400, fontSize = 15.sp, modifier = Modifier.clip(RoundedCornerShape(6.dp)).clickable { speech.say(w.word) }.a11y("Phát âm từ vựng").padding(4.dp))
                    AiAnalyzeButton("vocab", w.word, "${w.reading.ifEmpty { w.word }} — ${w.meaning}")
                }
            }
            if (w.example.isNotEmpty()) Row(Modifier.fillMaxWidth().padding(start = 10.dp, end = 10.dp, bottom = 8.dp), verticalAlignment = Alignment.Top) {
                Box(Modifier.weight(1f).padding(top = 2.dp)) {
                    RubyText(w.exampleRuby.ifEmpty { listOf(Ruby(w.example, null)) }, size = 15.sp, color = Slate100, rubyColor = Furi)
                }
                Text("🔊", color = Slate400, fontSize = 15.sp, modifier = Modifier.clip(RoundedCornerShape(6.dp)).clickable { speech.say(w.example) }.a11y("Nghe phát âm câu ví dụ").padding(4.dp))
                AiAnalyzeButton("sentence", w.example, w.exampleVi)
            }
        }
        Column(Modifier.fillMaxWidth().background(CardBottom)) {
            Box(Modifier.fillMaxWidth().height(1.dp).background(CardLine))
            Row(Modifier.fillMaxWidth().padding(start = 10.dp, end = 10.dp, top = 8.dp, bottom = 4.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                if (w.pos.isNotEmpty()) Text(w.pos, color = Slate200, fontSize = 11.sp, fontWeight = FontWeight.Bold, fontFamily = FontFamily.Monospace, style = ja,
                    modifier = Modifier.padding(top = 2.dp).clip(RoundedCornerShape(4.dp)).background(Poko.soft).border(1.dp, Slate700, RoundedCornerShape(4.dp)).padding(horizontal = 6.dp, vertical = 2.dp))
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    if (w.english.isNotEmpty()) Text(w.english, color = Slate400, fontSize = 12.sp)
                    Text(w.meaning, color = Slate200, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                }
            }
            if (w.englishExample.isNotEmpty() || w.exampleVi.isNotEmpty()) Column(Modifier.fillMaxWidth().padding(start = 10.dp, end = 10.dp, bottom = 8.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                if (w.englishExample.isNotEmpty()) Text(w.englishExample, color = Slate400, fontSize = 12.sp)
                if (w.exampleVi.isNotEmpty()) Text(w.exampleVi, color = Slate300, fontSize = 12.sp, fontWeight = FontWeight.Medium)
            }
        }
        if (w.synonyms.isNotEmpty() || w.antonyms.isNotEmpty() || w.related.isNotEmpty() || w.listNotes.ifEmpty { w.notes }.isNotEmpty()) {
            Box(Modifier.fillMaxWidth().height(1.dp).background(CardLine))
            Column(Modifier.fillMaxWidth().background(CardTop).padding(horizontal = 14.dp, vertical = 10.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                if (w.synonyms.isNotEmpty()) NoteRow("🟰 Đồng nghĩa", tint(Poko.brand), Color(0x806366F1), Poko.brand, w.synonyms, Poko.brand)
                if (w.antonyms.isNotEmpty()) NoteRow("↔ Trái nghĩa", tint(Poko.accent), Color(0x80F59E0B), Poko.accent, w.antonyms, Poko.accent)
                if (w.related.isNotEmpty()) NoteRow("+ Liên quan", tint(Poko.success), Color(0x8010B981), Poko.success, w.related, Slate200)
                w.listNotes.ifEmpty { w.notes }.takeIf { it.isNotEmpty() }?.let { NoteRow("👉 Lưu ý", tint(Poko.info), Color(0x800EA5E9), Poko.info, it, Slate300) }
            }
        }
        links()
    }
}

@Composable
private fun NoteRow(label: String, bg: Color, line: Color, ink: Color, text: String, textColor: Color) =
    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        Text(label, color = ink, fontSize = 11.sp, fontWeight = FontWeight.Bold,
            modifier = Modifier.clip(RoundedCornerShape(4.dp)).background(bg).border(1.dp, line, RoundedCornerShape(4.dp)).padding(horizontal = 4.dp, vertical = 2.dp))
        Text(text, Modifier.weight(1f).padding(top = 2.dp), color = textColor, fontSize = 12.sp)
    }

/** web renderWordWithFuriganaInternal: each kanji in a tile, the reading of its part above, its Hán Việt below; kana as plain white text. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun WordTiles(w: Word, hv: (Char) -> String, onKanji: (String) -> Unit) {
    val ja = TextStyle(localeList = JaLocale)
    val kanji = w.word.filter(::isKanji)
    if (kanji.isEmpty()) {
        Text(w.word, color = Poko.ink, fontSize = if (w.word.length > 5) 18.sp else 20.sp, fontWeight = FontWeight.Bold, style = ja, softWrap = false)
        return
    }
    val parts = w.hanViet.trim().split(Regex("\\s+")).filter { it.isNotEmpty() }
    val hvOf = kanji.mapIndexed { i, c -> hv(c).ifEmpty { if (parts.size == kanji.length) parts[i].uppercase() else "" } }
    val anyHv = hvOf.any { it.isNotEmpty() }
    val t = tileColors(); val bg = t[0]; val ink = t[1]; val border = t[2]; val badgeBg = t[3]; val badgeInk = t[4]; val badgeBorder = t[5]
    var k = 0
    FlowRow(verticalArrangement = Arrangement.Bottom) {
        w.wordRuby.forEach { r ->
            if (r.base.none(::isKanji)) {
                Column(Modifier.align(Alignment.Bottom).padding(bottom = if (anyHv) 18.dp else 0.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                    Text(r.base, color = Poko.ink, fontSize = 20.sp, fontWeight = FontWeight.Bold, style = ja, softWrap = false)
                }
                return@forEach
            }
            Column(Modifier.padding(horizontal = 1.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                Text(r.reading.orEmpty(), color = Furi, fontSize = 11.sp, fontWeight = FontWeight.Bold, style = ja, softWrap = false, modifier = Modifier.heightIn(min = 14.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(2.dp)) {
                    r.base.forEach { c ->
                        val badge = if (isKanji(c)) hvOf.getOrElse(k++) { "" } else null
                        Column(horizontalAlignment = Alignment.CenterHorizontally) {
                            Text(c.toString(), color = if (isKanji(c)) ink else Poko.ink, fontSize = 21.sp, fontWeight = FontWeight.Black, style = ja,
                                modifier = if (isKanji(c)) Modifier.clip(RoundedCornerShape(6.dp)).background(bg).border(1.dp, border, RoundedCornerShape(6.dp))
                                    .clickable { onKanji(c.toString()) }.a11y("Bấm xem chi tiết chữ $c").padding(horizontal = 6.dp, vertical = 2.dp) else Modifier)
                            if (anyHv) Text(badge?.ifEmpty { "—" } ?: "", color = if (badge.isNullOrEmpty()) Slate400 else badgeInk, fontSize = 9.sp, fontWeight = FontWeight.Bold, softWrap = false,
                                modifier = Modifier.padding(top = 4.dp).clip(RoundedCornerShape(4.dp)).then(if (badge == null) Modifier else Modifier
                                    .background(if (badge.isEmpty()) Poko.soft else badgeBg).border(1.dp, if (badge.isEmpty()) Slate700 else badgeBorder, RoundedCornerShape(4.dp)))
                                    .padding(horizontal = 4.dp, vertical = 1.dp))
                        }
                    }
                }
            }
        }
    }
}

/** What the web's kj_ list card shows of a kanji besides its Word: readings, strokes, mnemonic and each word with its sentence. */
data class KanjiCard(val on: String, val kun: String, val strokes: Int, val mnemonic: String, val words: List<KanjiRow>)

/** Per kanji card id ("kj_<chapter>-<lesson>_<kanji>"), grouped like kanjiDeck / the web's kanjiRowsToVocab. */
internal fun kanjiCards(rows: List<KanjiRow>): Map<String, KanjiCard> = rows.groupBy { "kj_${it.chapter}-${it.lesson}_${it.kanji}" }.mapValues { (_, g) ->
    val r = g.firstOrNull { it.onyomi.isNotEmpty() || it.kunyomi.isNotEmpty() || it.meaning.isNotEmpty() } ?: g.first()
    KanjiCard(r.onyomi, r.kunyomi, r.strokes, r.mnemonic, g.filter { it.word.isNotEmpty() || it.sentence.isNotEmpty() })
}

/** web VocabListItemCard for a kanji (kj_): Hán Việt over the kanji, strokes, meaning, 音 / 訓, then each word and its sentence, then 🧩 Mẹo nhớ. */
@Composable
fun KanjiListCard(w: Word, k: KanjiCard, number: Int, mastered: Boolean, starred: Boolean, hv: (String) -> String, onStar: () -> Unit, onKanji: (String) -> Unit,
                  modifier: Modifier = Modifier, links: @Composable () -> Unit = {}, onOpen: () -> Unit) {
    val speech = LocalSpeech.current
    val ja = TextStyle(localeList = JaLocale)
    val t = tileColors()
    Column(modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).border(1.dp, if (mastered) Color(0x4D10B981) else CardLine, RoundedCornerShape(12.dp))) {
        Row(Modifier.fillMaxWidth().background(CardTop).clickable(onClick = onOpen).padding(12.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            Text("$number", color = Slate100, fontSize = 18.sp, fontWeight = FontWeight.ExtraBold, fontFamily = FontFamily.Serif)
            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                if (w.hanViet.isNotEmpty()) Text(w.hanViet.uppercase(), color = Color(0xFFF43F5E), fontSize = 11.sp, fontWeight = FontWeight.Bold)
                Text(w.word, color = t[1], fontSize = 21.sp, fontWeight = FontWeight.Black, style = ja,
                    modifier = Modifier.clip(RoundedCornerShape(6.dp)).background(t[0]).border(1.dp, t[2], RoundedCornerShape(6.dp))
                        .clickable { onKanji(w.word) }.a11y("Bấm xem chi tiết chữ ${w.word}").padding(horizontal = 6.dp, vertical = 2.dp))
            }
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(if (k.strokes > 0) "${k.strokes} nét" else "Kanji", color = Slate200, fontSize = 11.sp, fontWeight = FontWeight.Bold, fontFamily = FontFamily.Monospace,
                    modifier = Modifier.clip(RoundedCornerShape(4.dp)).background(Poko.soft).border(1.dp, Slate700, RoundedCornerShape(4.dp)).padding(horizontal = 6.dp, vertical = 2.dp))
                Text(w.meaning, color = Slate200, fontSize = 14.sp, fontWeight = FontWeight.Bold)
                if (k.on.isNotEmpty() || k.kun.isNotEmpty()) Text(androidx.compose.ui.text.buildAnnotatedString {
                    if (k.on.isNotEmpty()) { pushStyle(androidx.compose.ui.text.SpanStyle(color = Poko.info, fontWeight = FontWeight.Bold)); append("音"); pop(); append(" ${k.on}") }
                    if (k.on.isNotEmpty() && k.kun.isNotEmpty()) { pushStyle(androidx.compose.ui.text.SpanStyle(color = Color(0xFF64748B))); append("  |  "); pop() }
                    if (k.kun.isNotEmpty()) { pushStyle(androidx.compose.ui.text.SpanStyle(color = Poko.accent, fontWeight = FontWeight.Bold)); append("訓"); pop(); append(" ${k.kun}") }
                }, color = Slate300, fontSize = 12.sp, style = ja)
            }
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(if (starred) "♥" else "♡", color = if (starred) Color(0xFFF43F5E) else Slate400, fontSize = 20.sp,
                    modifier = Modifier.clip(RoundedCornerShape(6.dp)).clickable(onClick = onStar).a11y(if (starred) "Bỏ yêu thích" else "Yêu thích").padding(4.dp))
                Text("🔊", color = Slate400, fontSize = 15.sp, modifier = Modifier.clip(RoundedCornerShape(6.dp)).clickable { speech.say(w.word) }.a11y("Phát âm chữ Hán").padding(4.dp))
                AiAnalyzeButton("vocab", w.word, "${w.reading} — ${w.meaning}")
            }
        }
        Box(Modifier.fillMaxWidth().height(1.dp).background(CardLine))
        Column(Modifier.fillMaxWidth().background(CardTop).padding(horizontal = 14.dp, vertical = 10.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            val words = k.words.ifEmpty { listOf(KanjiRow(0, "", 0, "", w.word, "", "", "", "", 0, "", "", "", "", w.example, w.exampleVi)) }
            words.forEach { x ->
                Row(Modifier.height(IntrinsicSize.Min)) {
                    Box(Modifier.width(2.dp).fillMaxHeight().background(Color(0x8010B981)))
                    Column(Modifier.padding(start = 10.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        if (x.word.any { it in '\u4e00'..'\u9faf' }) hv(x.word).takeIf { it.isNotEmpty() }?.let { Text(it, color = Color(0xFFF43F5E), fontSize = 10.sp, fontWeight = FontWeight.Bold) }
                        if (x.word.isNotEmpty()) Text(androidx.compose.ui.text.buildAnnotatedString {
                            pushStyle(androidx.compose.ui.text.SpanStyle(color = Poko.success, fontWeight = FontWeight.Bold, fontSize = 16.sp)); append(x.word); pop()
                            pushStyle(androidx.compose.ui.text.SpanStyle(color = Slate400)); append(" （${x.wordReading}） "); pop(); append(x.wordMeaning)
                        }, color = Slate200, fontSize = 14.sp, style = ja)
                        if (x.sentence.isNotEmpty()) Row(verticalAlignment = Alignment.Top) {
                            Box(Modifier.weight(1f)) { RubyText(braceRuby(x.sentence), size = 15.sp, color = Slate100, rubyColor = Furi) }
                            val plain = stripRuby(x.sentence)
                            Text("🔊", color = Slate400, fontSize = 15.sp, modifier = Modifier.clip(RoundedCornerShape(6.dp)).clickable { speech.say(plain) }.a11y("Nghe câu ví dụ").padding(4.dp))
                            AiAnalyzeButton("sentence", plain, x.sentenceVi)
                        }
                        if (x.sentenceVi.isNotEmpty()) Text(x.sentenceVi, color = Slate400, fontSize = 12.sp)
                    }
                }
            }
            if (k.mnemonic.isNotEmpty()) NoteRow("🧩 Mẹo nhớ", tint(Poko.info), Color(0x800EA5E9), Poko.info, k.mnemonic, Slate300)
        }
        links()
    }
}

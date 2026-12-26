package app.nihongo.study.nativeapp

import androidx.compose.runtime.getValue
import androidx.compose.runtime.setValue
import java.text.Normalizer

/** Port of the web's romaji → kana typing and answer check (src/utils/dictation.ts). */
object Kana {
    private val ROMAJI = HashMap<String, String>().apply {
        val base = "a あ i い u う e え o お ka か ki き ku く ke け ko こ ga が gi ぎ gu ぐ ge げ go ご " +
            "sa さ si し shi し su す se せ so そ za ざ zi じ ji じ zu ず ze ぜ zo ぞ " +
            "ta た ti ち chi ち tu つ tsu つ te て to と da だ di ぢ du づ de で do ど " +
            "na な ni に nu ぬ ne ね no の ha は hi ひ hu ふ fu ふ he へ ho ほ " +
            "ba ば bi び bu ぶ be べ bo ぼ pa ぱ pi ぴ pu ぷ pe ぺ po ぽ ma ま mi み mu む me め mo も ya や yu ゆ yo よ " +
            "ra ら ri り ru る re れ ro ろ la ら li り lu る le れ lo ろ wa わ wi うぃ we うぇ wo を nn ん n' ん xn ん " +
            "xa ぁ xi ぃ xu ぅ xe ぇ xo ぉ xya ゃ xyu ゅ xyo ょ xtu っ xtsu っ ltu っ " +
            "sha しゃ shu しゅ she しぇ sho しょ cha ちゃ chu ちゅ che ちぇ cho ちょ ja じゃ ju じゅ je じぇ jo じょ " +
            "tsa つぁ fa ふぁ fi ふぃ fe ふぇ fo ふぉ thi てぃ dhi でぃ twu とぅ dwu どぅ va ゔぁ vi ゔぃ vu ゔ ve ゔぇ vo ゔぉ - ー"
        base.split(" ").chunked(2).forEach { (k, v) -> put(k, v) }
        for ((c, k) in listOf("k" to "き", "g" to "ぎ", "s" to "し", "z" to "じ", "t" to "ち", "d" to "ぢ", "n" to "に", "h" to "ひ",
                "b" to "び", "p" to "ぴ", "m" to "み", "r" to "り", "j" to "じ", "c" to "ち"))
            for ((v, small) in listOf("ya" to "ゃ", "yu" to "ゅ", "yo" to "ょ", "ye" to "ぇ")) putIfAbsent(c + v, k + small)
        for ((c, s) in listOf("sy" to "し", "zy" to "じ", "ty" to "ち", "jy" to "じ", "cy" to "ち")) {
            put(c + "a", s + "ゃ"); put(c + "u", s + "ゅ"); put(c + "o", s + "ょ")
        }
    }
    private val DOUBLE = Regex("^([bcdfghjkmpqrstvwxyz])\\1")
    private val CONSONANT = Regex("[bcdfghjkmpqrstvwxz]")

    fun toHira(s: String) = buildString { s.forEach { append(if (it in 'ァ'..'ヶ') it - 0x60 else it) } }

    /** Converts typed romaji to hiragana; an unfinished syllable stays as typed unless [final]. */
    fun fromRomaji(value: String, final: Boolean = false): String {
        val src = buildString { value.forEach { append(if (it in 'Ａ'..'Ｚ' || it in 'ａ'..'ｚ') it - 0xfee0 else it) } }
        val out = StringBuilder()
        var i = 0
        while (i < src.length) {
            val ch = src[i]
            val lower = src.substring(i, minOf(i + 4, src.length)).lowercase()
            if (!(ch.lowercaseChar() in 'a'..'z' || ch == '\'' || ch == '-')) { out.append(ch); i++; continue }
            if (DOUBLE.containsMatchIn(lower) || lower.startsWith("tch")) { out.append('っ'); i++; continue }
            if (lower.startsWith("nn")) { out.append('ん'); i += if (lower.getOrNull(2)?.let { it in "aiueoy" } == true) 1 else 2; continue }
            if (lower[0] == 'n' && lower.length > 1 && CONSONANT.matches(lower[1].toString())) { out.append('ん'); i++; continue }
            val hit = (4 downTo 1).firstNotNullOfOrNull { len -> lower.takeIf { it.length >= len }?.take(len)?.takeIf { it in ROMAJI } }
            if (hit != null) { out.append(ROMAJI[hit]); i += hit.length; continue }
            val rest = src.substring(i)
            out.append(if (final) rest.replace(Regex("n$", RegexOption.IGNORE_CASE), "ん") else rest)
            break
        }
        return out.toString()
    }

    private val VOWEL = HashMap<Char, Char>().apply {
        mapOf('あ' to "あかさたなはまやらわがざだばぱゃぁ", 'い' to "いきしちにひみりぎじぢびぴぃ", 'う' to "うくすつぬふむゆるぐずづぶぷゅぅ",
            'え' to "えけせてねへめれげぜでべぺぇ", 'お' to "おこそとのほもよろごぞどぼぽょぉを").forEach { (v, row) -> row.forEach { put(it, v) } }
    }
    private val PUNCT = Regex("[\\s、。・,.!?！？]")
    private fun longVowels(s: String) = Regex("(.)ー").replace(s) { m -> m.groupValues[1] + (VOWEL[m.groupValues[1][0]] ?: 'ー') }
    private fun norm(s: String) = longVowels(toHira(fromRomaji(PUNCT.replace(Normalizer.normalize(s, Normalizer.Form.NFKC), ""), true)))

    /** Kana typed for the reading, or the word as written (an IME may produce kanji); なんで/なにで both count. */
    fun isCorrect(input: String, text: String, reading: String): Boolean {
        val v = norm(input)
        if (v.isEmpty()) return false
        val alts = listOfNotNull(
            reading.takeIf { it.startsWith("なんで") }?.replaceFirst("なんで", "なにで"),
            reading.takeIf { it.startsWith("なにで") }?.replaceFirst("なにで", "なんで"))
        // Kanji cards list every reading as "a / b": any one of them is right.
        return (reading.split(" / ") + text + alts).any { norm(it) == v }
    }
}

private val TELEX_TONE = mapOf('\u0301' to "s", '\u0300' to "f", '\u0309' to "r", '\u0303' to "x", '\u0323' to "j")

/** A Vietnamese letter → (base letter, its Telex keys): 'ấ' → ("a", "as"), 'đ' → ("d", "d"). Other characters stay as they are. */
internal fun telexSplit(ch: String): Pair<String, String> {
    if (ch == "đ" || ch == "Đ") return (if (ch == "đ") "d" else "D") to "d"
    val nfd = Normalizer.normalize(ch, Normalizer.Form.NFD)
    val base = nfd[0]; val marks = nfd.drop(1)
    if (marks.isEmpty() || !(base.lowercaseChar() in 'a'..'z')) return ch to ""
    var shape = ""; var tone = ""
    for (m in marks) when {
        m == '\u0302' -> shape = base.lowercase()
        m == '\u0306' || m == '\u031b' -> shape = "w"
        m in TELEX_TONE -> tone = TELEX_TONE.getValue(m)
        else -> return ch to ""
    }
    return base.toString() to shape + tone
}

/**
 * Web createTelexKeyReader: reads a typing box as the keys pressed, also with a Telex keyboard on (Laban Key, Gboard Tiếng Việt).
 * Call it on every change with the box as typed (kana are never written back into the box: the keyboard counts its letters
 * to delete and retype them). Changes closer than [burstMs] (the keyboard deleting, then retyping a letter with its mark)
 * are compared with the box before the whole burst.
 */
internal class TelexKeys(private val burstMs: Long = 40) {
    private var raw = ""
    private var keys = listOf<String>()
    private var baseRaw = ""
    private var baseKeys = listOf<String>()
    private var last = Long.MIN_VALUE / 2

    fun read(value: String, at: Long, caret: Int? = null): String {
        if (at - last > burstMs) { baseRaw = raw; baseKeys = keys }
        last = at
        raw = Normalizer.normalize(value, Normalizer.Form.NFC)
        val old = baseRaw
        var p = 0
        while (p < old.length && p < raw.length && old[p] == raw[p]) p++
        var s = 0
        while (s < old.length - p && s < raw.length - p && old[old.length - 1 - s] == raw[raw.length - 1 - s]) s++
        val removed = old.substring(p, old.length - s); val added = raw.substring(p, raw.length - s)
        val r = removed.map { telexSplit(it.toString()) }; val a = added.map { telexSplit(it.toString()) }
        val rewrite = removed.isNotEmpty() && a.joinToString("") { it.first }.startsWith(r.joinToString("") { it.first })
        val mid = if (rewrite) a.mapIndexed { j, (b, _) -> if (j < r.size) baseKeys.getOrElse(p + j) { b } else b }
            // Newly typed: 'ư' on its own is the w key, 'ơ' right after 'ư' is the hook the keyboard added.
            else a.mapIndexed { j, (b, m) ->
                val ch = added[j]; val prev = added.getOrNull(j - 1) ?: raw.getOrNull(p - 1)
                when {
                    ch == 'ư' -> "w"; ch == 'Ư' -> "W"
                    (ch == 'ơ' || ch == 'Ơ') && (prev == 'ư' || prev == 'Ư') -> b
                    else -> b + m
                }
            }
        val next = (baseKeys.take(p) + mid + baseKeys.drop(old.length - s)).toMutableList()
        if (rewrite && next.isNotEmpty()) {
            // The mark key just pressed (s, f, aa, w…) belongs where the cursor is, after every key typed before it.
            val before = r.joinToString("") { it.second }
            val extra = a.joinToString("") { it.second }.toSet().filter { it !in before }.joinToString("")
            val i = ((caret ?: (p + added.length)) - 1).coerceIn(0, next.size - 1)
            if (extra.isNotEmpty()) next[i] += extra
        }
        keys = next
        return keys.joinToString("")
    }
}

/**
 * Web useRomajiField: a romaji box that also works with Telex on. The box keeps what was typed;
 * [keys] are the keys pressed (romaji) and [preview] the kana to show under the box.
 */
internal class RomajiField {
    var value by androidx.compose.runtime.mutableStateOf(androidx.compose.ui.text.input.TextFieldValue(""))
        private set
    var keys by androidx.compose.runtime.mutableStateOf("")
        private set
    private var reader = TelexKeys()

    fun change(v: androidx.compose.ui.text.input.TextFieldValue) {
        if (v.text != value.text) keys = reader.read(v.text, System.currentTimeMillis(), v.selection.end)
        value = v
    }

    /** Puts [s] in the box (a hint, the answer, or "" for the next question). */
    fun set(s: String) { value = androidx.compose.ui.text.input.TextFieldValue(s, androidx.compose.ui.text.TextRange(s.length)); keys = s; reader = TelexKeys() }

    val preview: String get() = if (LATIN.containsMatchIn(value.text)) Kana.fromRomaji(keys) else ""

    private companion object { val LATIN = Regex("[a-zA-Z\u00c0-\u1ef9]") }
}

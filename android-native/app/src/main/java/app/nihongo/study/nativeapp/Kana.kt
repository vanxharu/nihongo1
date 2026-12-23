package app.nihongo.study.nativeapp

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

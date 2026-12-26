package app.nihongo.study.nativeapp

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class KanaTest {
    @Test fun romaji() {
        assertEquals("こんにちは", Kana.fromRomaji("konnichiha"))
        assertEquals("がっこう", Kana.fromRomaji("gakkou"))
        assertEquals("しゃしん", Kana.fromRomaji("shashin", final = true))
        assertEquals("しゃしn", Kana.fromRomaji("shashin"))
        assertEquals("きょう", Kana.fromRomaji("kyou"))
        assertEquals("まっちゃ", Kana.fromRomaji("matcha"))
        assertEquals("せんぱい", Kana.fromRomaji("senpai"))
    }

    /** Same cases as the web's tests/romajiInput.test.ts: a string is the box after one key, '|' splits one burst (delete, then retype). */
    @Test fun telex() {
        fun type(vararg steps: String): String {
            val read = TelexKeys(); var out = ""; var t = 0L
            for (step in steps) { t += 200; step.split('|').forEachIndexed { n, v -> out = read.read(v, t + n, v.length) } }
            return Kana.fromRomaji(out, final = true)
        }
        assertEquals("おっと", type("o", "ot", "ott", "|ô|ôt|ôtt"))
        assertEquals("おっと", type("o", "ot", "ott", "ôtt"))
        assertEquals("かさ", type("k", "ka", "k|ká", "k|kấ"))
        assertEquals("これ", type("k", "ko", "kỏ", "k|ko|koẻ"))
        assertEquals("きっさ", type("k", "ki", "kí", "k|ki|kis", "kisa"))
        assertEquals("です", type("d", "de", "dé", "déu"))
        assertEquals("わ", type("ư", "ưa"))
        assertEquals("かわ", type("k", "ka", "kă", "kâ"))
        assertEquals("かs", type("k", "ka\u0301"))
        assertEquals("おっと", type("o", "ot", "ott", "otto"))
        assertEquals("おっと", type("お", "おっ", "おっと"))
        assertEquals("か", type("k", "ka", "kas", "ka"))
        assertEquals("わたし は", type("ư", "ưa", "ưat", "ưata", "ưatá", "ưatáh", "ưatáhi", "ưatáhi ", "ưatáhi h", "ưatáhi ha"))
        // A keyboard that puts the tone on a vowel before the cursor (Gboard): kaisha.
        assertEquals("かいしゃ", type("k", "ka", "kai", "kái", "káih", "káiha"))
    }

    @Test fun answers() {
        assertTrue(Kana.isCorrect("ikimashita", "行きました", "いきました"))
        assertTrue(Kana.isCorrect("行きました", "行きました", "いきました"))
        assertTrue(Kana.isCorrect("koohii", "コーヒー", "こーひー"))
        assertTrue(Kana.isCorrect("nanide", "何で", "なんで"))
        assertFalse(Kana.isCorrect("ikimasu", "行きました", "いきました"))
        assertFalse(Kana.isCorrect(" ", "行きました", "いきました"))
    }
}

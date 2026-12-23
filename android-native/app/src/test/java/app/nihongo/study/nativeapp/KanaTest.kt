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

    @Test fun answers() {
        assertTrue(Kana.isCorrect("ikimashita", "行きました", "いきました"))
        assertTrue(Kana.isCorrect("行きました", "行きました", "いきました"))
        assertTrue(Kana.isCorrect("koohii", "コーヒー", "こーひー"))
        assertTrue(Kana.isCorrect("nanide", "何で", "なんで"))
        assertFalse(Kana.isCorrect("ikimasu", "行きました", "いきました"))
        assertFalse(Kana.isCorrect(" ", "行きました", "いきました"))
    }
}

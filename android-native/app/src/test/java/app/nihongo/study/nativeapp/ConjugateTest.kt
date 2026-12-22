package app.nihongo.study.nativeapp

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ConjugateTest {
    @Test fun forms() {
        assertEquals("かって", conjugate("かう", 1, "te"))
        assertEquals("いった", conjugate("いく", 1, "ta"))
        assertEquals("のまない", conjugate("のむ", 1, "nai"))
        assertEquals("ない", conjugate("ある", 1, "nai"))
        assertEquals("たべられます", conjugate("たべる", 2, "potential"))
        assertEquals("来ない", conjugate("来る", 3, "nai", true))
        assertEquals("こない", conjugate("くる", 3, "nai"))
        assertEquals("べんきょうしよう", conjugate("べんきょうする", 3, "volitional"))
        assertFalse(formApplies(Verb("ある", "ある", 1, ""), "potential"))
    }

    @Test fun distractorsDiffer() {
        val v = Verb("飲む", "のむ", 1, "uống")
        val d = conjDistractors(v, "te", "のんで")
        assertEquals(3, d.size); assertFalse("のんで" in d)
        assertTrue(ruleRows(v, "te").single { it.second }.first.startsWith("み・び・に"))
    }

    @Test fun split() {
        assertEquals(listOf("私は", "学生で", "す。"), splitSentence("私は学生です。")) // same as the web
        assertEquals("ありがとう", splitSentence("ありがとう").joinToString(""))
    }
}

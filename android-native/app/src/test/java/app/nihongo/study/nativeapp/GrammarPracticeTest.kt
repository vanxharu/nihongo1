package app.nihongo.study.nativeapp

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

class GrammarPracticeTest {
    @Test fun matching() {
        assertTrue(jaMatches("私は学生です！", listOf(normJa("私は学生です。"))))
        assertFalse(jaMatches("私は先生です", listOf(normJa("私は学生です。"))))
        assertTrue(viMatches("Tôi là học sinh", "Tôi là học sinh."))
        assertTrue(orderRight(listOf(1, 2, 3, 4), listOf(2, 4, 3, 1), 3))
        assertFalse(orderRight(listOf(1, 2, 4, 3), listOf(2, 4, 3, 1), 3))
    }

    @Test fun attempt() {
        val a = grammarAttempt(null, "g1", true, 0L)
        assertEquals("learned", a.str("state")); assertEquals(1, a.int("correctCount")); assertEquals(0, a.int("srsStage"))
        val b = grammarAttempt(a, "g1", false, 0L)
        assertEquals(1, b.int("incorrectCount")); assertEquals(1, b.int("srsStage")) // wrong → scheduled
    }

    @Test fun everyOrderingIsSolvable() {
        val all = Json.parseToJsonElement(File("src/main/assets/data/grammar-practice.json").readText()) as JsonObject
        for ((k, v) in all) for (q in v.jsonObject["ord"]!!.jsonArray.map { it.jsonObject }) {
            val ids = q["options"]!!.jsonArray.map { it.jsonObject.int("id") }.toSet()
            val order = q["correctOrder"]!!.jsonArray.map { (it as JsonPrimitive).content.toInt() }
            assertEquals("$k ${q.str("id")}", ids, order.toSet())
            val text = order.joinToString("") { id -> q["options"]!!.jsonArray.map { it.jsonObject }.first { it.int("id") == id }.str("text") }.replace(" ", "")
            assertTrue("$k: $text vs ${q.str("correctSentence")}", normJa(q.str("correctSentence")).startsWith(normJa(text).take(2)))
        }
    }
}

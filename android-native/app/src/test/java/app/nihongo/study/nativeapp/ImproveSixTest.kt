package app.nihongo.study.nativeapp

import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ImproveSixTest {
    private fun word(id: String) = Word(id, id, id, id, "N4", "", "", emptyList(), emptyList(), null)

    @Test fun hardWordsAreTheOnesFailedMost() {
        fun wrong(n: Int): JsonObject { var s: JsonObject? = null; repeat(n) { s = Srs.review(s, false) }; return s!! }
        val status = JsonObject(mapOf("once" to wrong(1), "twice" to wrong(2), "four" to wrong(4), "old" to JsonPrimitive("mastered")))
        assertEquals(listOf("four", "twice"), Srs.hard(listOf("once", "twice", "four", "new", "old").map(::word), status).map { it.id })
    }

    @Test fun expSentAgainKeepsItsId() {
        var n = 0; val id = { "id${++n}" }
        val first = xpSaves(null, 10, id)
        assertEquals("""[{"id":"id1","xpGain":10}]""", first.toString())
        assertEquals("""[{"id":"id1","xpGain":10},{"id":"id2","xpGain":5}]""", xpSaves(first.toString(), 15, id).toString())
        assertEquals(first.toString(), xpSaves(first.toString(), 10, id).toString())
        assertEquals("[]", xpSaves(null, 0, id).toString())
    }

    @Test fun vietnameseAnswerNeedsMostOfTheWordsAndTheSameSense() {
        val ref = "Ngày mai tôi sẽ đi đến bệnh viện cùng mẹ."
        assertTrue(viMatches("ngày mai tôi đi đến bệnh viện cùng mẹ", ref))
        assertFalse(viMatches("ngày mai", ref))
        assertFalse(viMatches("Ngày mai trời mưa to lắm", ref))
        assertFalse(viMatches("Ngày mai tôi sẽ không đi đến bệnh viện cùng mẹ", ref))
    }

    @Test fun notebookQuizTakesAnyWordAndRepeatsWithTheSameSeed() {
        val ws = (1..40).map { JsonObject(mapOf("id" to JsonPrimitive("w$it"), "meaning" to JsonPrimitive("m$it"))) }
        val q = { seed: Int -> notebookQuiz(ws, ws, kotlin.random.Random(seed)) }
        assertEquals(q(7), q(7))
        assertTrue(q(7).any { it.first.str("id").drop(1).toInt() > 15 })
    }
}

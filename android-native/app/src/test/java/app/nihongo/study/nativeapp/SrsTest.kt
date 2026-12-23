package app.nihongo.study.nativeapp

import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertSame
import org.junit.Test

class SrsTest {
    @Test fun firstAnswers() {
        val wrong = Srs.review(null, false)
        assertEquals("1", wrong.str("interval")); assertEquals("0", wrong.str("repetitions"))
        val right = Srs.review(null, true)
        assertEquals("1", right.str("interval")); assertEquals("1", right.str("repetitions"))
        assertFalse(Srs.isDue(right))
    }

    @Test fun rightBeforeDueKeepsSchedule() {
        val s = Srs.review(null, true)
        assertSame(s, Srs.review(s, true))
    }

    @Test fun dueCardWidensAndKeepsMastered() {
        val due = JsonObject(mapOf("interval" to JsonPrimitive(1), "easeFactor" to JsonPrimitive(2.5), "repetitions" to JsonPrimitive(1),
            "nextReviewDate" to JsonPrimitive("2020-01-01T00:00:00.000Z"), "status" to JsonPrimitive("mastered")))
        val next = Srs.review(due, true)
        assertEquals("6", next.str("interval")); assertEquals("mastered", next.str("status"))
    }
}

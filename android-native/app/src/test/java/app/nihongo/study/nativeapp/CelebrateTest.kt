package app.nihongo.study.nativeapp

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** Same cases as the web's tests/celebrate.test.ts. */
class CelebrateTest {
    @Test fun tiers() {
        assertEquals(listOf(1, 1, 2, 3, 3, 4, 5), listOf(1, 2, 3, 7, 29, 30, 100).map(::streakTier))
        assertEquals(5, lessonTier(10, 10)); assertEquals(4, lessonTier(19, 20)); assertEquals(3, lessonTier(8, 10))
        assertEquals(2, lessonTier(5, 10)); assertEquals(1, lessonTier(4, 10)); assertEquals(2, lessonTier(0, 0))
        assertEquals(listOf(3, 2, 1, 0, 0), listOf(lessonStars(10, 10), lessonStars(8, 10), lessonStars(5, 10), lessonStars(1, 10), lessonStars(0, 0)))
        assertEquals(listOf(0, 1, 2, 3, 4, 5, 6), listOf(2, 4, 8, 13, 19, 26, 36).map(::levelBand))
    }

    @Test fun comebackDays() {
        assertNull(comeback(setOf("2026-12-23", "2026-12-24"), "2026-12-25"))
        assertNull(comeback(emptySet(), "2026-12-25"))
        assertEquals(1 to 3, comeback(setOf("2026-12-21", "2026-12-22", "2026-12-23"), "2026-12-25"))
        assertEquals(14 to 1, comeback(setOf("2026-12-10", "2026-12-25"), "2026-12-25"))
    }
}

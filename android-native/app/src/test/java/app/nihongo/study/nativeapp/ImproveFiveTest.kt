package app.nihongo.study.nativeapp

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class ImproveFiveTest {
    private val user = """{"studyDays":["2026-12-21","2026-12-22","2026-12-23"]}"""

    @Test fun streakReminderOnlyWhileTheStreakIsAtRisk() {
        assertEquals("🔥 Học hôm nay để giữ chuỗi 3 ngày", streakReminder(user, "2026-12-24", 20))
        assertNull(streakReminder(user, "2026-12-24", 9))
        assertNull(streakReminder(user, "2026-12-23", 20)) // studied today
        assertNull(streakReminder(user, "2026-12-26", 20)) // already broken
        assertNull(streakReminder(null, "2026-12-24", 20))
        assertNull(streakReminder("not json", "2026-12-24", 20))
    }

    @Test fun selectedTextOpensTheDictionaryWithIt() {
        val path = lookupPath("  食べる\nほか ")!!
        assertEquals("dictionary", pathTarget(path))
        assertEquals("食べる", queryParam(path, "q"))
        assertEquals("a&b=c#d", queryParam(lookupPath("a&b=c#d")!!, "q"))
        assertNull(lookupPath("   ")); assertNull(lookupPath(null))
    }
}

package app.nihongo.study.nativeapp

import org.junit.Assert.assertEquals
import org.junit.Test

/** Same numbers as the web's maintFillVars / challengeFillVars. */
class ModeFillTest {
    @Test fun maintenanceAcrossMidnight() = assertEquals(
        mapOf("maint_start" to "23:00", "maint_end" to "01:00 ngày 25/12", "maint_day" to "24/12/2026"),
        modeFillVars("2026-12-24T16:00:00.000Z" to "2026-12-24T18:00:00.000Z", null))

    @Test fun challenge() = assertEquals(
        mapOf("event_start" to "24/12", "event_end" to "31/12/2026", "challenge_goal" to "đạt 1.000 EXP", "challenge_reward" to "khung avatar \"Sao thử thách\" + huy hiệu thử thách"),
        modeFillVars(null, listOf("xp", "1000", "2026-12-24T03:00:00.000Z", "2026-12-31T16:59:00.000Z", "frame_event_star")))
}

class ExamTimingTest {
    @Test fun sectionMinutesLikeWeb() {
        assertEquals(25, examSectionMinutes("moji-goi", "N4")); assertEquals(30, examSectionMinutes("bunpou", "N4"))
        assertEquals(50, examSectionMinutes("dokkai", "N2")); assertEquals(60, examSectionMinutes("choukai", "N1"))
    }
    @Test fun n4PartsAddUpTo115() = assertEquals(listOf(25, 55, 35), examParts("N4").map { it.second })
}

class ShadowingTimeTest {
    @Test fun likeWeb() {
        assertEquals(62.5, parseShadowingTime("1:02,5")!!, 1e-9); assertEquals(3723.0, parseShadowingTime("1:02:03")!!, 1e-9); assertEquals(5.0, parseShadowingTime(" 5 ")!!, 1e-9)
        assertEquals(null, parseShadowingTime("1:75")); assertEquals(null, parseShadowingTime("-3")); assertEquals(null, parseShadowingTime("abc"))
    }
}

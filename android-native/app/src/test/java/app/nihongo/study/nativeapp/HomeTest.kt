package app.nihongo.study.nativeapp

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class HomeTest {
    @Test fun dailyPicksMatchWeb() {
        // Web: dayNumber('2026-12-22') = 20809; quiz index = (20809*17) % 62, kotowaza = 20809 % 36.
        assertEquals(20809L, dayNumber("2026-12-22"))
        assertEquals((20809 * 17) % 62, quizIndex("2026-12-22", 62))
        assertEquals(20809 % 36, kotowazaIndex("2026-12-22", 36))
    }

    @Test fun paths() {
        assertEquals("leaderboard", pathTarget("/xep-hang"))
        assertEquals("theory:vocab", pathTarget("/tango?x=1"))
        assertEquals("tab:Home", pathTarget("/"))
        assertEquals("upgrade", pathTarget("/nang-cap/"))
        assertNull(pathTarget("/khong-co"))
        // Every section target exists.
        listOf("/jlpt", "/nghe-chep", "/luyen-dich", "/doc-hieu", "/chat-ai", "/kaiwa", "/luyen-viet", "/tu-dien", "/sach", "/so-tay",
            "/nang-cap", "/nap-tien", "/gioi-thieu", "/xep-hang", "/thanh-tich", "/tai-khoan", "/admin").forEach { p ->
            val t = pathTarget(p)!!
            assert(SECTIONS.any { it.id == t }) { "$p → $t" }
        }
    }

    @Test fun helpers() {
        assertEquals("An", callName("Nguyễn Văn An"))
        assertEquals("van", callName("van@x.com"))
        assertEquals(mapOf("love" to 1), applyReaction(mapOf("like" to 1), "like", "love"))
        assertEquals("ab **cd**…", excerpt("ab **cdef**", 7))
        assertEquals("1 giờ 20 phút", durationText(80 * 60_000L))
        assertEquals("2 ngày", durationText(2 * 1440 * 60_000L))
        assertEquals("Vừa xong", timeAgo(1000L, 1000L))
    }
}

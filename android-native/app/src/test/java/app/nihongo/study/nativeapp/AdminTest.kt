package app.nihongo.study.nativeapp

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class AdminTest {
    @Test fun vnTimeToIso() {
        assertEquals("2026-12-31T16:59:00.000Z", vnToIso("31/12/2026 23:59"))
        assertNull(vnToIso("31/13/2026 23:59"))
        assertNull(vnToIso("mai"))
    }

    @Test fun isoToVnTime() = assertEquals("01/01/2027 06:59", vnDateTime("2026-12-31T23:59:00.000Z"))

    @Test fun fillTemplate() {
        val t = "Top: {{top1|[tên]}}\nMã {{coupon}}\nHết {{until}}"
        assertEquals("Top: Văn\nHết [until]", fillTokens(t, mapOf("top1" to "Văn", "coupon" to "")))
        assertEquals(listOf("[tên]"), unfilled(fillTokens("{{top1|[tên]}} [tên]", emptyMap())))
    }

    @Test fun goal() = assertEquals("đạt 1.000 EXP", goalText("xp", 1000))
}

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

    @Test fun subtitles() {
        val cues = parseSubtitles("WEBVTT\n\n00:00:02.500 --> 00:00:04.000\n<c>二番目</c>\n\n1\n00:00:01,000 --> 00:00:02,000\nこんにちは\n世界\n")
        assertEquals(listOf("こんにちは 世界", "二番目"), cues.map { it.str("text") })
        assertEquals("1.0", cues[0].str("start"))
        assertEquals("4.0", cues[1].str("end"))
        org.junit.Assert.assertThrows(IllegalArgumentException::class.java) { parseSubtitles("00:00:05,000 --> 00:00:01,000\nx") }
    }

    @Test fun promoText() {
        val (subject, content) = salePromoText(10, "2026-12-31T16:59:00.000Z", listOf("1 tháng" to 49_000))
        assertEquals("🎉 Giảm 10% gói VIP, chỉ đến 23:59 31/12/2026", subject)
        assert("- VIP 1 tháng: 49.000 ₫ → **44.000 ₫**" in content)
    }
}

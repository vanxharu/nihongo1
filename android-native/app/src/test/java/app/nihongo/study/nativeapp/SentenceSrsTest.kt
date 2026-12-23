package app.nihongo.study.nativeapp

import kotlinx.serialization.json.JsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class SentenceSrsTest {
    private val s = Sentence("友達と約束があります。", "Tôi có hẹn với bạn.", "w1")

    @Test fun failedSentenceIsDueTomorrowAndQueuedFirst() {
        val map = SentenceSrs.record(JsonObject(emptyMap()), s, 40, "N4")
        assertEquals("N4", map["w1"].obj().str("level"))
        assertEquals(1, map["w1"].obj()?.get("srs").obj().int("interval"))
        val tomorrow = System.currentTimeMillis() + 2 * 86_400_000L
        assertTrue(Srs.isDue(map["w1"].obj()?.get("srs").obj(), tomorrow))
        assertEquals(0, SentenceSrs.due(map, "N4").size) // not due yet today
    }

    @Test fun aiSentencesKeyByText() = assertEquals("ai:こんにちは", Sentence("こんにちは", "Xin chào").key)

    @Test fun keepsAtMost500() {
        var map = JsonObject(emptyMap())
        repeat(501) { map = SentenceSrs.record(map, Sentence("$it", "$it", "w$it"), 90, "N5") }
        assertEquals(500, map.size)
    }
}

class SalePriceTest {
    private fun sale(pct: Int, until: String) = kotlinx.serialization.json.Json.parseToJsonElement("""{"percent":$pct,"until":"$until"}""") as kotlinx.serialization.json.JsonObject

    @Test fun roundsToThousand() = assertEquals(39_000, salePrice(49_000, sale(20, "2999-01-01T00:00:00.000Z")))
    @Test fun endedSaleIsFullPrice() = assertEquals(49_000, salePrice(49_000, sale(20, "2001-01-01T00:00:00.000Z")))
    @Test fun referralBeatsSmallerSale() = assertEquals(39_000, bestPrice(49_000, sale(10, "2999-01-01T00:00:00.000Z"), 20))
    @Test fun saleBeatsSmallerReferral() = assertEquals(39_000, bestPrice(49_000, sale(20, "2999-01-01T00:00:00.000Z"), 10))
    @Test fun noSale() = assertEquals(49_000, salePrice(49_000, null))
}

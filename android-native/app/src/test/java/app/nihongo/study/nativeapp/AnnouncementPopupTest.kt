package app.nihongo.study.nativeapp

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class AnnouncementPopupTest {
    private fun a(id: String, popup: Boolean, at: Long) = Json.parseToJsonElement("""{"id":"$id","popup":$popup,"popupAt":$at}""") as JsonObject
    private val now = 100L * 24 * 3600_000

    @Test fun newestUnseenRecentPopupWins() {
        val list = listOf(a("old", true, now - 15L * 24 * 3600_000), a("x", false, now - 1), a("b", true, now - 2000), a("c", true, now - 1000))
        assertEquals("c", pickPopup(list, emptySet(), now)?.str("id"))
        assertEquals("b", pickPopup(list, setOf(popupKey(list[3])), now)?.str("id"))
        assertNull(pickPopup(list, setOf(popupKey(list[2]), popupKey(list[3])), now)) // the 15-day-old one is too old
    }
}

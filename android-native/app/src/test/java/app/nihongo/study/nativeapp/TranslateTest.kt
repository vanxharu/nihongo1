package app.nihongo.study.nativeapp

import kotlinx.serialization.json.JsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

class TranslateTest {
    private val biz = parseBusiness(File("src/main/assets/data/business.json").readText())
    private fun w(id: String, level: String) = Word(id, "猫", "ねこ", "mèo", level, "猫がいる。", "Có con mèo.", emptyList(), emptyList(), null)

    @Test fun businessDeck() {
        assertTrue(biz.size > 50)
        assertTrue(biz.all { it.level == "BIZ" && it.example.isNotEmpty() && it.exampleVi.isNotEmpty() })
        assertEquals(biz.size, SentenceSrs.queue(biz, JsonObject(emptyMap()), "BIZ").size)
    }

    @Test fun n2UsesN3Sentences() {
        val deck = listOf(w("a", "N3"), w("b", "N5"))
        assertEquals(listOf("a"), SentenceSrs.queue(deck, JsonObject(emptyMap()), "N2").map { it.wordId })
        assertEquals(listOf("a"), SentenceSrs.queue(deck, JsonObject(emptyMap()), "N1").map { it.wordId })
    }
}

class ChatArchiveTest {
    private fun m(sender: String) = JsonObject(mapOf("sender" to kotlinx.serialization.json.JsonPrimitive(sender), "text" to kotlinx.serialization.json.JsonPrimitive("x")))

    @Test fun keepsOnlyRealTalksNewestFirstUpTo20() {
        assertEquals(emptyList<JsonObject>(), archiveThread(emptyList(), "poko", "N4", listOf(m("ai"))))
        var a = emptyList<JsonObject>()
        repeat(25) { a = archiveThread(a, "poko", "N4", listOf(m("ai"), m("user")), now = it.toLong()) }
        assertEquals(20, a.size)
        assertEquals("24", a.first().str("id"))
    }
}

class WordOfDayTest {
    private val all = kotlinx.serialization.json.Json.parseToJsonElement(File("../../android/overlay/app/src/main/assets/words.json").readText())
        .let { it as kotlinx.serialization.json.JsonArray }.map { Words.parse(it as kotlinx.serialization.json.JsonArray) }

    // Ids computed with the web's pickWordOfDay on the same days.
    @Test fun sameWordAsTheWeb() {
        assertEquals("tango_n4_248", pickWordOfDay(all.filter { it.level == "N4" }, "2026-12-22")?.id)
        assertEquals("tango_n4_249", pickWordOfDay(all.filter { it.level == "N4" }, "2026-12-23")?.id)
        assertEquals("tango_n5_936", pickWordOfDay(all.filter { it.level == "N5" }, "2026-12-22")?.id)
    }
}

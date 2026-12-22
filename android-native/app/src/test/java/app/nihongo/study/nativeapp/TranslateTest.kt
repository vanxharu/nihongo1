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

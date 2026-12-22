package app.nihongo.study.nativeapp

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

class GrammarPracticeTest {
    @Test fun matching() {
        assertTrue(jaMatches("私は学生です！", listOf(normJa("私は学生です。"))))
        assertFalse(jaMatches("私は先生です", listOf(normJa("私は学生です。"))))
        assertTrue(viMatches("Tôi là học sinh", "Tôi là học sinh."))
        assertTrue(orderRight(listOf(1, 2, 3, 4), listOf(2, 4, 3, 1), 3))
        assertFalse(orderRight(listOf(1, 2, 4, 3), listOf(2, 4, 3, 1), 3))
    }

    @Test fun attempt() {
        val a = grammarAttempt(null, "g1", true, 0L)
        assertEquals("learned", a.str("state")); assertEquals(1, a.int("correctCount")); assertEquals(0, a.int("srsStage"))
        val b = grammarAttempt(a, "g1", false, 0L)
        assertEquals(1, b.int("incorrectCount")); assertEquals(1, b.int("srsStage")) // wrong → scheduled
    }

    @Test fun everyOrderingIsSolvable() {
        val all = Json.parseToJsonElement(File("src/main/assets/data/grammar-practice.json").readText()) as JsonObject
        for ((k, v) in all) for (q in v.jsonObject["ord"]!!.jsonArray.map { it.jsonObject }) {
            val ids = q["options"]!!.jsonArray.map { it.jsonObject.int("id") }.toSet()
            val order = q["correctOrder"]!!.jsonArray.map { (it as JsonPrimitive).content.toInt() }
            assertEquals("$k ${q.str("id")}", ids, order.toSet())
            val text = order.joinToString("") { id -> q["options"]!!.jsonArray.map { it.jsonObject }.first { it.int("id") == id }.str("text") }.replace(" ", "")
            assertTrue("$k: $text vs ${q.str("correctSentence")}", normJa(q.str("correctSentence")).startsWith(normJa(text).take(2)))
        }
    }
}

class KanjiDeckTest {
    private fun row(kanji: String, word: String, sentence: String, lesson: Int = 1) =
        KanjiRow(1, "Cơ bản", lesson, "Người", kanji, "ジン、ニン", "ひと", "NHÂN", "người", 2, "", word, "ひと", "người", sentence, "Người kia", "N5")

    @Test fun deck() {
        val (words, lessons) = kanjiDeck(listOf(row("人", "人", "あの人{ひと}は先生です"), row("人", "日本人", "日本人です")))
        assertEquals(1, words.size)
        assertEquals("kj_c1_s1", words[0].lessonId)
        assertEquals("N5", words[0].level)
        assertEquals("あの人は先生です", words[0].example)
        assertEquals(Ruby("人", "ひと"), words[0].exampleRuby[1])
        assertEquals(listOf(TangoLesson("kj_c1_s1", "N5", "Chương 1 · Cơ bản", "Bài 1-1: Người")), lessons)
        // 人 is followed by { in the raw sentence, so On first; "ひと" accepted too.
        assertTrue(Kana.isCorrect("じん", "人", words[0].reading))
        assertTrue(Kana.isCorrect("ひと", "人", words[0].reading))
        // Viết Hán writes the lesson's words; their reading in () and meaning after =.
        assertEquals(listOf("人", "日本人"), writeWords(words[0]).map { it.first })
        assertEquals(Triple(words[0].word, words[0].reading.substringBefore(" / "), words[0].meaning), writeWords(words[0].copy(notes = "")).single())
        // Outside Lật thẻ each word is its own question with its sentence, sharing the kanji's SRS entry.
        val ex = kanjiDeck(listOf(row("人", "人", "あの人{ひと}は先生です"), row("人", "日本人", "日本人です"))).third.getValue(words[0].id)
        assertEquals(listOf("あの人は先生です", "日本人です"), ex.map { it.example })
        assertEquals(listOf("人(ひと)=người"), ex.map { writeWords(it).single().let { (w, r, m) -> "$w($r)=$m" } }.take(1))
        assertTrue(ex.all { srsId(it.id) == words[0].id })
        assertEquals("n5_w1", srsId("n5_w1"))
        assertEquals("兄弟が子どもに少し", stripRuby("兄弟[きょうだい]が子[こ]どもに{少|すこ}し"))
        assertEquals(listOf(Ruby("兄弟", "きょうだい"), Ruby("が", null), Ruby("子", "こ")), braceRuby("兄弟[きょうだい]が子{こ}"))
    }
}

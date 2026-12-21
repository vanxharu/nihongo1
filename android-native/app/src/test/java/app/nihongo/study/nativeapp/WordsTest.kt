package app.nihongo.study.nativeapp

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonArray
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import java.io.File

class WordsTest {
    @Test fun parsesRowWithFuriganaAndImage() {
        val row = Json.parseToJsonElement(
            """["tango_n5_1","会う","あう","gặp","N5","友だちに会う。","Gặp bạn.",[["会","あ"],"う"],["友","だちに",["会","あ"],"う。"],1,"n5/a.webp"]"""
        ).jsonArray
        val w = Words.parse(row)
        assertEquals(listOf(Ruby("会", "あ"), Ruby("う", null)), w.wordRuby)
        assertEquals("${BuildConfig.SITE}/vocabulary-illustrations/n5/a.webp", w.image)
        assertEquals(4, w.exampleRuby.size)
    }

    @Test fun rowWithoutRubyOrImage() {
        val w = Words.parse(Json.parseToJsonElement("""["x","かれ","","anh ấy","N5","","",null,null,0,""]""").jsonArray)
        assertEquals(listOf(Ruby("かれ", null)), w.wordRuby)
        assertNull(w.image)
    }

    @Test fun bundledFileParses() {
        val text = File("../../android/overlay/app/src/main/assets/words.json").readText()
        val words = Json.parseToJsonElement(text).jsonArray.map { Words.parse(it.jsonArray) }
        assert(words.size > 3000)
        assertEquals(setOf("N5", "N4", "N3"), words.map { it.level }.toSet())
    }
}

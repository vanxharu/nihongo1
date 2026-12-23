package app.nihongo.study.nativeapp

import org.junit.Assert.assertEquals
import org.junit.Test

class CutRubyTest {
    @Test fun cutsTheBlankOutKeepingReadingsAround() {
        val parts = listOf(Ruby("毎日", "まいにち"), Ruby("学校", "がっこう"), Ruby("へ", null), Ruby("行", "い"), Ruby("きます。", null))
        assertEquals(listOf(Ruby("毎日", "まいにち"), Ruby("へ", null), Ruby("行", "い"), Ruby("きます。", null)), cutRuby(parts, 2, 4))
        // A cell cut by an edge keeps its text but loses its reading.
        assertEquals(listOf(Ruby("毎", null), Ruby("校", null), Ruby("へ", null), Ruby("行", "い"), Ruby("きます。", null)), cutRuby(parts, 1, 3))
    }
}

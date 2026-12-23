package app.nihongo.study.nativeapp

import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.platform.LocalContext
import app.cash.paparazzi.DeviceConfig
import app.cash.paparazzi.Paparazzi
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonArray
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import java.io.File

class GamesTest {
    @get:Rule val paparazzi = Paparazzi(deviceConfig = DeviceConfig.PIXEL_6, theme = "android:Theme.Material.Light.NoActionBar")

    private val words = Json.parseToJsonElement(File("../../android/overlay/app/src/main/assets/words.json").readText()).jsonArray.map { Words.parse(it.jsonArray) }
    private val json = File("src/main/assets/data/games.json").readText()
    private val data = GameData.build(words, json)

    @Composable
    private fun App(content: @Composable () -> Unit) {
        val context = LocalContext.current
        val api = Api(context, Session(context))
        CompositionLocalProvider(LocalApi provides api, LocalSpeech provides Speech(context), LocalProfile provides Profile(context, api)) {
            PokoTheme(content)
        }
    }

    /** games.json is made from words.json: fails when words.json was regenerated without running export-games.ts. */
    @Test fun gamesDataMatchesTheWords() {
        val pieces = (Json.parseToJsonElement(json) as JsonObject)["pieces"] as JsonObject
        assertEquals(pieces.size, data.sentences.size)
        for (l in listOf("N5", "N4", "N3")) {
            assertTrue(data.sentences.count { it.word.level == l } > 100)
            assertTrue(rainWords(words.filter { it.level == l }).size > 100)
            assertTrue(data.nouns.count { it.w.level == l } > 100)
        }
        for (s in data.sentences) assertTrue(s.word.example, s.pieces.size in 4..9 && s.texts.none { it.isEmpty() } && shuffledPieces(s.texts).map(s.texts::get) != s.texts)
    }

    @Test fun cutKeepsFuriganaWhole() {
        val r = listOf(Ruby("私", "わたし"), Ruby("は 走る。", null))
        assertEquals(listOf("私", "は", "走る"), cutPieces(r, listOf(1, 1, 2))!!.map { p -> p.joinToString("") { it.base } })
        assertNull(cutPieces(r, listOf(1, 1)))
        assertNull(cutPieces(listOf(Ruby("大人", "おとな")), listOf(1, 1)))
    }

    @Test fun matchBoardsHaveOnePartnerEach() = repeat(300) {
        val b = matchBoard(words.filter { it.level == "N5" })
        assertEquals(MATCH_PAIRS, b.size)
        assertEquals(MATCH_PAIRS, b.map { shortMeaning(it).lowercase() }.toSet().size)
        assertEquals(MATCH_PAIRS, b.map { it.word }.toSet().size)
    }

    @Test fun rainHasFourDifferentReadings() {
        for (l in listOf("N5", "N4", "N3")) {
            val pool = rainWords(words.filter { it.level == l })
            for (w in pool.shuffled().take(150)) {
                val o = readingOptions(w, pool)
                assertEquals(w.word, 4, o.toSet().size)
                assertTrue(plainKana(w) in o)
                // No second right answer among the options.
                assertEquals(1, o.count { r -> pool.any { it.word == w.word && plainKana(it) == r } })
            }
        }
    }

    @Test fun shiritoriEndings() {
        assertEquals('ひ', lastKana("こーひー")); assertEquals('や', lastKana("かいしゃ")); assertEquals('ん', lastKana("ごはん"))
        assertTrue(follows('が', "かさ")); assertTrue(follows('は', "ぱん")); assertTrue(follows('ぢ', "じしょ")); assertTrue(follows('づ', "すし"))
        assertFalse(follows('か', "さかな"))
    }

    @Test fun shiritoriRules() {
        fun noun(t: String, r: String = "") = nounOf(Word(t, t, r, t, "N5", "", "", emptyList(), emptyList(), null))!!
        val all = listOf(noun("しか"), noun("傘", "かさ"), noun("魚", "さかな"), noun("ごはん"), noun("計算(する)", "けいさん(する)"), noun("かんけい"))
        val g = Shiritori(GameData(all.map { it.w } + noun("かう").w, all, emptyList()), listOf(all[0]))
        assertEquals("しか", g.start().kana)
        assertTrue(g.answer("sakana") is Shiritori.Check.No)   // wrong start
        assertTrue(g.answer("かう") is Shiritori.Check.No)      // not a noun
        assertTrue(g.answer("かもめ") is Shiritori.Check.No)    // unknown
        assertEquals('か', g.need)                             // a refused word changes nothing
        assertTrue(g.answer("傘") is Shiritori.Check.Ok)
        assertEquals('さ', g.need)
        assertTrue(g.answer("sakana") is Shiritori.Check.Ok)
        assertNull(g.poko())                                    // nothing starts with な
        val h = Shiritori(GameData(all.map { it.w }, all, emptyList()), listOf(all[5])); h.start()
        assertEquals('い', h.need)
    }

    @Test fun pokoPlaysByTheRules() = repeat(30) {
        val g = Shiritori(data, data.nouns.filter { it.w.level == "N5" })
        var need = lastKana(g.start().kana); val seen = HashSet<String>()
        for (turn in 0 until 40) {
            val mine = g.hints().firstOrNull() ?: break
            val r = g.answer(mine.kana)
            assertTrue(mine.kana, r is Shiritori.Check.Ok && !r.endsInN && follows(need, mine.kana) && seen.add(mine.kana))
            need = g.need
            val p = g.poko() ?: break
            assertTrue(p.kana, follows(need, p.kana) && lastKana(p.kana) != 'ん' && seen.add(p.kana))
            need = lastKana(p.kana)
        }
        assertTrue("game too short: ${seen.size}", seen.size >= 2)
    }

    /** N5 has no noun starting with る or む: Poko must go on with a harder word instead of giving up. */
    @Test fun pokoAnswersEndingsMissingFromN5() {
        for (word in listOf("ビル", "ゲーム")) {
            val first = data.nouns.first { it.text == word }
            val g = Shiritori(data, listOf(first)); g.start()
            assertTrue(word, follows(g.need, g.poko()!!.kana))
        }
    }

    @Test fun dropPosition() {
        // Two rows: [0..100][110..200] / [0..80]
        val r = listOf(Rect(0f, 0f, 100f, 50f), Rect(110f, 0f, 200f, 50f), Rect(0f, 60f, 80f, 110f))
        assertEquals(0, dropIndex(r, Offset(10f, 20f))); assertEquals(1, dropIndex(r, Offset(90f, 20f)))
        assertEquals(2, dropIndex(r, Offset(250f, 20f))); assertEquals(2, dropIndex(r, Offset(5f, 80f))); assertEquals(3, dropIndex(r, Offset(300f, 80f)))
    }

    @Test fun expIsCapped() { assertEquals(6, gameExp(GAMES[0], 3)); assertEquals(40, gameExp(GAMES[0], 99)); assertEquals(40, gameExp(GAMES[3], 8)); assertEquals(0, gameExp(GAMES[1], 0)) }

    @Test fun hub() = paparazzi.snapshot { App { GamesHub(data, Modifier) } }
    @Test fun match() = paparazzi.snapshot { App { MatchGame(data, "N4") {} } }
    @Test fun rain() = paparazzi.snapshot { App { RainGame(data, "N4") {} } }
    @Test fun shiritori() = paparazzi.snapshot { App { ShiritoriGame(data, "N5") {} } }
    @Test fun sentence() = paparazzi.snapshot { App { val s = data.sentences.first { it.word.level == "N4" && it.pieces.size == 7 }; SentencePuzzle(s, Modifier, start = listOf(0, 1, 3)) {} } }
    @Test fun result() = paparazzi.snapshot { App { Column(Modifier.fillMaxSize(), Arrangement.spacedBy(androidx.compose.ui.unit.Dp(12f)), Alignment.CenterHorizontally) { GameResult(GAMES[0], "N4", 17, true, 17, {}, {}) } } }
}

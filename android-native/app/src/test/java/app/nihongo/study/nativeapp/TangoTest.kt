package app.nihongo.study.nativeapp

import android.content.Context
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import app.cash.paparazzi.DeviceConfig
import app.cash.paparazzi.Paparazzi
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonArray
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import java.io.File

/** The Từ vựng tab rebuilt like the web: lessons, modes, flashcard faces. */
class TangoTest {
    @get:Rule val paparazzi = Paparazzi(deviceConfig = DeviceConfig.PIXEL_6, theme = "android:Theme.Material.Light.NoActionBar")

    private val words by lazy {
        val f = File("../../android/overlay/app/src/main/assets/words.json")
        Json.parseToJsonElement(f.readText()).jsonArray.map { Words.parse(it.jsonArray) }
    }
    private val lessons by lazy { parseLessons(File("src/main/assets/data/tango-lessons.json").readText()) }
    private val n5 get() = words.filter { it.lessonId == lessons.first().id }

    @Composable
    private fun App(content: @Composable () -> Unit) {
        val context = LocalContext.current
        val api = Api(context, Session(context))
        CompositionLocalProvider(LocalApi provides api, LocalSpeech provides Speech(context), LocalProfile provides Profile(context, api)) {
            PokoTheme(content)
        }
    }
    private fun settings(context: Context, mode: String) = ModeSettings(context.getSharedPreferences("t_$mode", Context.MODE_PRIVATE), mode)

    @Test fun everyWordHasALesson() {
        assertTrue(words.all { it.lessonId.isNotEmpty() })
        assertTrue(words.map { it.lessonId }.toSet().all { id -> lessons.any { it.id == id } })
        assertEquals("Sec 1: 〜です (Là 〜)", lessonTitle(lessons.first().name))
    }

    @Test fun blankAndOptions() {
        val w = n5.first { findBlank(it.example, it) != null }
        val (before, word, after) = findBlank(w.example, w)!!
        assertEquals(w.example, before + word + after)
        val opts = quizOptions(w, n5) { it.meaning }
        assertEquals(opts.size, opts.toSet().size)
        assertTrue(w.meaning in opts)
    }

    @Test fun flashcardDeck() = paparazzi.snapshot { App { TangoDeck(words, lessons, Speech(LocalContext.current), Modifier, initialMode = "flashcard") } }
    @Test fun flashcardBack() = paparazzi.snapshot {
        App { val c = LocalContext.current; Flashcard(words.first { it.lessonId == "tango_n5_c1_s1" && it.hanViet.isNotEmpty() || it.id == "tango_n5_10" }, settings(c, "flashcard"), Speech(c), {}, {}, startFlipped = true) {} }
    }
    @Test fun quiz() = paparazzi.snapshot { App { TangoDeck(words, lessons, Speech(LocalContext.current), Modifier, initialMode = "quiz") } }
    @Test fun quizAnswered() = paparazzi.snapshot {
        App { val c = LocalContext.current; val w = n5[3]; Quiz(w, n5, settings(c, "quiz"), Speech(c), { _, _ -> }, {}, preset = w.meaning) }
    }
    @Test fun lessonPicker() = paparazzi.snapshot { App { TangoDeck(words, lessons, Speech(LocalContext.current), Modifier, initialPicker = true) } }
    @Test fun wordList() = paparazzi.snapshot { App { TangoDeck(words, lessons, Speech(LocalContext.current), Modifier, initialMode = "list") } }
    @Test fun cram() = paparazzi.snapshot { App { TangoDeck(words, lessons, Speech(LocalContext.current), Modifier, initialMode = "cram") } }
}

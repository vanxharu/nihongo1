package app.nihongo.study.nativeapp

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import app.cash.paparazzi.DeviceConfig
import app.cash.paparazzi.Paparazzi
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonArray
import org.junit.After
import org.junit.Rule
import org.junit.Test
import java.io.File

/** The web's Poko Night palette (brandTheme.css [data-theme=dark]) on the main screens. */
class DarkTest {
    @get:Rule val paparazzi = Paparazzi(deviceConfig = DeviceConfig.PIXEL_6, theme = "android:Theme.Material.NoActionBar")

    @After fun reset() { Poko.choice = null }

    @Composable
    private fun App(dark: Boolean, content: @Composable () -> Unit) {
        Poko.choice = if (dark) "dark" else "light"
        val context = LocalContext.current
        val api = Api(context, Session(context))
        CompositionLocalProvider(LocalApi provides api, LocalSpeech provides Speech(context), LocalProfile provides Profile(context, api)) {
            PokoTheme { Box(Modifier.background(Poko.cream)) { content() } }
        }
    }
    private val words by lazy { Json.parseToJsonElement(File("../../android/overlay/app/src/main/assets/words.json").readText()).jsonArray.take(10).map { Words.parse(it.jsonArray) } }
    private val lessons by lazy { parseLessons(File("src/main/assets/data/tango-lessons.json").readText()) }

    @Test fun menuDark() = paparazzi.snapshot { App(true) { MenuScreen(Modifier, {}, {}) } }
    @Test fun menuLight() = paparazzi.snapshot { App(false) { MenuScreen(Modifier, {}, {}) } }
    @Test fun flashcardDark() = paparazzi.snapshot { App(true) { TangoDeck(words, lessons, Speech(LocalContext.current), Modifier, initialMode = "flashcard") } }
    @Test fun quizDark() = paparazzi.snapshot { App(true) { TangoDeck(words, lessons, Speech(LocalContext.current), Modifier, initialMode = "quiz") } }
    @Test fun personalDark() = paparazzi.snapshot { App(true) { PersonalScreen(Modifier, {}) } }
    @Test fun personalLight() = paparazzi.snapshot { App(false) { PersonalScreen(Modifier, {}) } }
    @Test fun shadowDictation() = paparazzi.snapshot { App(false) { ShadowingDictation("今日はいい天気ですね。", true, {}, {}, {}, {}, {}, true, true, { true }) } }
    @Test fun shop() = paparazzi.snapshot { App(false) { ShopScreen(Modifier) } }
    @Test fun loginDark() = paparazzi.snapshot { App(true) { LoginScreen(Session(LocalContext.current)) {} } }
}

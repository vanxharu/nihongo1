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
import org.junit.Rule
import org.junit.Test
import java.io.File

/** Small phone (360dp wide) with the system font at 150%: text must wrap, not clip or squeeze. */
class BigFontTest {
    @get:Rule val paparazzi = Paparazzi(deviceConfig = DeviceConfig.NEXUS_5.copy(fontScale = 1.5f), theme = "android:Theme.Material.NoActionBar")

    @Composable
    private fun App(content: @Composable () -> Unit) {
        val context = LocalContext.current
        val api = Api(context, Session(context))
        CompositionLocalProvider(LocalApi provides api, LocalSpeech provides Speech(context), LocalProfile provides Profile(context, api)) {
            PokoTheme { Box(Modifier.background(Poko.cream)) { content() } }
        }
    }
    private val words by lazy { Json.parseToJsonElement(File("../../android/overlay/app/src/main/assets/words.json").readText()).jsonArray.take(10).map { Words.parse(it.jsonArray) } }
    private val lessons by lazy { parseLessons(File("src/main/assets/data/tango-lessons.json").readText()) }

    @Test fun menu() = paparazzi.snapshot { App { MenuScreen(Modifier, {}, {}) } }
    @Test fun personal() = paparazzi.snapshot { App { PersonalScreen(Modifier, {}) } }
    @Test fun flashcard() = paparazzi.snapshot { App { TangoDeck(words, lessons, Speech(LocalContext.current), Modifier, initialMode = "flashcard") } }
    @Test fun examTimed() { val exam = parseExams(Json.parseToJsonElement(File("src/main/assets/data/exams.json").readText())).first(); paparazzi.snapshot { App { ExamPlayer(exam, "moji-goi", true, Modifier) {} } } }
    @Test fun shop() = paparazzi.snapshot { App { ShopScreen(Modifier) } }
}

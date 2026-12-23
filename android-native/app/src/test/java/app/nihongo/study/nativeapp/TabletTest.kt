package app.nihongo.study.nativeapp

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

/** Tablet (Pixel C, landscape): screens must not stretch into unreadable lines or leave controls stranded. */
class TabletTest {
    @get:Rule val paparazzi = Paparazzi(deviceConfig = DeviceConfig.PIXEL_C.copy(orientation = com.android.resources.ScreenOrientation.LANDSCAPE, screenWidth = 2560, screenHeight = 1800),
        theme = "android:Theme.Material.Light.NoActionBar")

    @Composable
    private fun App(content: @Composable () -> Unit) {
        val context = LocalContext.current
        val api = Api(context, Session(context))
        CompositionLocalProvider(LocalApi provides api, LocalSpeech provides Speech(context), LocalProfile provides Profile(context, api)) { PokoTheme(content) }
    }

    @Test fun login() = paparazzi.snapshot { PokoTheme { LoginScreen(Session(LocalContext.current)) {} } }
    @Test fun menu() = paparazzi.snapshot { App { MenuScreen(Modifier, {}, {}) } }
    @Test fun examTimed() {
        val exam = parseExams(Json.parseToJsonElement(File("src/main/assets/data/exams.json").readText())).first { it.level == "N4" }
        paparazzi.snapshot { App { ExamPlayer(exam, "moji-goi", true, Modifier) {} } }
    }
    @Test fun flashcard() {
        val words = Json.parseToJsonElement(File("../../android/overlay/app/src/main/assets/words.json").readText()).jsonArray.take(10).map { Words.parse(it.jsonArray) }
        paparazzi.snapshot { App { TangoDeck(words, parseLessons(File("src/main/assets/data/tango-lessons.json").readText()), Speech(LocalContext.current), Modifier, initialMode = "flashcard") } }
    }
}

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
    private fun asset(n: String) = Json.parseToJsonElement(File("src/main/assets/$n").readText())
    @Test fun theoryHub() {
        val all = parseGrammars(asset("data/grammars.json")); val themes = asset("data/grammar-themes.json") as kotlinx.serialization.json.JsonObject
        paparazzi.snapshot { App { TheoryHub("N5", all, emptyList(), { _, n -> "Bài $n" }, Modifier, {}, {}, {}) } }
    }
    @Test fun dictation() { val l = parseDictation(asset("data/dictation.json")).first(); paparazzi.snapshot { App { DictationLesson(l, Modifier, { _, _ -> }, {}) } } }
    @Test fun chat() { val p = asset("data/chat-personas.json").jsonArray.map { it as kotlinx.serialization.json.JsonObject }; paparazzi.snapshot { App { ChatRoom(p, Modifier) } } }
    @Test fun kaiwa() { val t = asset("data/kaiwa.json").jsonArray.map { it as kotlinx.serialization.json.JsonObject }; paparazzi.snapshot { App { KaiwaRoom(t, Modifier) } } }
    @Test fun reading() { val e = asset("data/reading.json").jsonArray.first() as kotlinx.serialization.json.JsonObject; paparazzi.snapshot { App { ReadingTest(e, Modifier) {} } } }
    @Test fun saveToNotebook() = paparazzi.snapshot { App { SaveToNotebookDialog(mapOf("kanji" to "勉強", "furigana" to "べんきょう", "meaning" to "học tập", "level" to "N5")) {} } }
    @Test fun shop() = paparazzi.snapshot { App { ShopScreen(Modifier) } }
}

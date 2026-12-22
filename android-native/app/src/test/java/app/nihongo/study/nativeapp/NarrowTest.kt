package app.nihongo.study.nativeapp

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import app.cash.paparazzi.DeviceConfig
import app.cash.paparazzi.Paparazzi
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import org.junit.Rule
import org.junit.Test
import java.io.File

/** Small phone (320 dp) with large text (150%): nothing may be cut or overlap. */
class NarrowTest {
    @get:Rule val paparazzi = Paparazzi(deviceConfig = DeviceConfig.PIXEL_6.copy(screenWidth = 840, screenHeight = 2600, fontScale = 1.5f),
        theme = "android:Theme.Material.Light.NoActionBar")

    @Composable
    private fun App(content: @Composable () -> Unit) {
        val context = LocalContext.current
        val api = Api(context, Session(context))
        CompositionLocalProvider(LocalApi provides api, LocalSpeech provides Speech(context), LocalProfile provides Profile(context, api)) { PokoTheme(content) }
    }

    @Test fun homeBlocks() {
        val h = Json.parseToJsonElement(File("src/main/assets/data/home.json").readText()) as JsonObject
        val post = Json.parseToJsonElement("""{"id":"a","title":"Ra mắt app Android mới cho cả nhà học mỗi ngày","body":"Chào cả nhà!","kicker":"TÍNH NĂNG MỚI","pinned":true,"createdAt":0,"reactions":{"like":12},"commentCount":2}""").jsonObject
        paparazzi.snapshot { App { Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            DailyQuiz(h["quiz"]!!.jsonArray.map { it.jsonObject })
            DailyKotowaza(h["kotowaza"]!!.jsonArray.map { it.jsonObject }, Speech(LocalContext.current))
            AnnouncementPost(post, true, {}, null, {}) {}
        } } }
    }

    @Test fun conjugate() = paparazzi.snapshot { App { ConjugateMode(BASIC_VERBS, Modifier) } }
    @Test fun menu() = paparazzi.snapshot { App { MenuScreen(Modifier, {}, {}) } }
    private val words by lazy { Json.parseToJsonElement(File("../../android/overlay/app/src/main/assets/words.json").readText()).jsonArray.take(10).map { Words.parse(it.jsonArray) } }
    private val lessons by lazy { parseLessons(File("src/main/assets/data/tango-lessons.json").readText()) }
    @Test fun quiz() = paparazzi.snapshot { App { TangoDeck(words, lessons, Speech(LocalContext.current), Modifier, initialMode = "quiz") } }
    @Test fun cram() = paparazzi.snapshot { App { TangoDeck(words, lessons, Speech(LocalContext.current), Modifier, initialMode = "cram") } }
    @Test fun dokkai() = paparazzi.snapshot { App { TangoDeck(words, lessons, Speech(LocalContext.current), Modifier, initialMode = "dokkai") } }
    @Test fun flashcard() {
        val words = Json.parseToJsonElement(File("../../android/overlay/app/src/main/assets/words.json").readText()).jsonArray.take(10).map { Words.parse(it.jsonArray) }
        paparazzi.snapshot { App { TangoDeck(words, parseLessons(File("src/main/assets/data/tango-lessons.json").readText()), Speech(LocalContext.current), Modifier, initialMode = "flashcard") } }
    }
    @Test fun grammarPractice() {
        val g = Grammar("local_N5_1_0", "N5", 1, "Bài 1", "N1 は N2 です", "N1 là N2", "", "", "")
        val set = (Json.parseToJsonElement(File("src/main/assets/data/grammar-practice.json").readText()) as JsonObject).values.first().jsonObject
        paparazzi.snapshot { App { Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            TranslateItem(g, 1, set["v2j"]!!.jsonArray[0].jsonObject, toJa = true)
            OrderItem(g, 1, set["ord"]!!.jsonArray[0].jsonObject)
        } } }
    }
    @Test fun grammarDetail() {
        val g = Grammar("g_88", "N4", 26, "Bài 26", "[Thể thông thường] + んです", "Giải thích, hỏi lý do", "", "昨日は熱があったんです。", "Hôm qua tôi bị sốt.")
        val ai = Json.parseToJsonElement(File("src/main/assets/data/grammar-ai.json").readText()) as JsonObject
        paparazzi.snapshot { App { GrammarDetail(g, ai["g_88"] as JsonObject, Modifier) } }
    }
    @Test fun translate() = paparazzi.snapshot { App { TranslateScreen(Modifier) } }
    @Test fun kanjiWrite() {
        val (w, l) = kanjiDeck(listOf(KanjiRow(1, "Cơ bản", 1, "Người", "人", "ジン", "ひと", "NHÂN", "người", 2, "", "日本人", "にほんじん", "người Nhật", "", "", "N5")))
        paparazzi.snapshot { App { TangoDeck(w, l, Speech(LocalContext.current), Modifier, key = "kanji", initialMode = "write") } }
    }
    @Test fun keigoAssistant() = paparazzi.snapshot { App { KeigoAssistant(Modifier) } }
    @Test fun updateLog() {
        val h = Json.parseToJsonElement(File("src/main/assets/data/home.json").readText()) as JsonObject
        paparazzi.snapshot { App { Column(Modifier.padding(12.dp)) { UpdateLog(h["changelog"]!!.jsonArray.map { it.jsonObject }) {} } } }
    }
}

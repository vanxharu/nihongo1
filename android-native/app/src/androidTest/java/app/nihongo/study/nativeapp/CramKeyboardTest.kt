package app.nihongo.study.nativeapp

import android.graphics.Bitmap
import android.util.Log
import androidx.activity.ComponentActivity
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.imePadding
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.test.assertIsFocused
import androidx.compose.ui.test.assertTextContains
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performImeAction
import androidx.compose.ui.test.performTextReplacement
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import java.io.File

/**
 * Runs on the CI emulator: in Gõ từ and Chia động từ (Tự điền), the buttons on the bar on top of the keyboard and Enter
 * (Kiểm tra, then Câu kế tiếp) keep the field focused and the keyboard open. The practice screen's filter button and
 * mode bar hide while the keyboard is open and come back when it closes.
 */
@RunWith(AndroidJUnit4::class)
class CramKeyboardTest {
    @get:Rule val rule = createAndroidComposeRule<ComponentActivity>()

    private fun word(id: String, w: String, r: String, m: String) = Word(id, w, r, m, "N5", "", "", emptyList(), emptyList(), null)
    private val words = listOf(word("t1", "水", "みず", "nước"), word("t2", "山", "やま", "núi"))

    private fun keyboard(): Boolean = ViewCompat.getRootWindowInsets(rule.activity.window.decorView)?.isVisible(WindowInsetsCompat.Type.ime()) == true

    /** Waits for the keyboard to settle (it animates), then reads it. */
    private fun keyboardAfterSettle(): Boolean { Thread.sleep(1200); rule.waitForIdle(); return keyboard() }

    private fun shot(name: String) {
        val inst = InstrumentationRegistry.getInstrumentation()
        val dir = File(inst.targetContext.getExternalFilesDir(null), "shots").apply { mkdirs() }
        inst.uiAutomation.takeScreenshot()?.let { b -> File(dir, "$name.png").outputStream().use { b.compress(Bitmap.CompressFormat.PNG, 100, it) } }
    }

    @Test fun keyboardStaysOpen() {
        val answers = mutableListOf<Boolean>()
        rule.activityRule.scenario.onActivity { it.enableEdgeToEdge() }
        rule.setContent {
            var i by remember { mutableIntStateOf(0) }
            Box(Modifier.fillMaxSize().imePadding()) { Cram(words[i], { answers += it }, { i++ }) }
        }
        val field = rule.onNodeWithContentDescription("Nhập từ vựng tiếng Nhật")
        rule.waitUntil(5000) { runCatching { field.assertIsFocused() }.isSuccess }
        rule.waitUntil(8000) { keyboard() }
        shot("cram-1-open")

        rule.onNodeWithText("💡 Gợi ý (0/2)").performClick()
        field.assertTextContains("み").assertIsFocused()
        val afterHint = keyboardAfterSettle()
        shot("cram-2-after-hint")

        field.performImeAction() // み ≠ みず: wrong
        field.assertIsFocused()
        val afterWrong = keyboardAfterSettle()

        field.performTextReplacement("mizu")
        field.performImeAction() // right
        field.assertIsFocused()
        val afterRight = keyboardAfterSettle()
        shot("cram-3-right")

        field.performImeAction() // next word
        rule.onNodeWithText("núi").assertExists()
        rule.onNodeWithContentDescription("Nhập từ vựng tiếng Nhật").assertIsFocused()
        val afterNext = keyboardAfterSettle()
        shot("cram-4-next")

        Log.i(TAG, "keyboard after hint=$afterHint wrong=$afterWrong right=$afterRight next=$afterNext answers=$answers")
        assertEquals(listOf(false, true), answers)
        assertTrue("keyboard closed after Gợi ý", afterHint)
        assertTrue("keyboard closed after a wrong Enter", afterWrong)
        assertTrue("keyboard closed after a right Enter", afterRight)
        assertTrue("keyboard closed on the next word", afterNext)
    }

    @Test fun conjugateKeyboardStaysOpen() {
        val ctx = InstrumentationRegistry.getInstrumentation().targetContext
        ctx.getSharedPreferences("ui", 0).edit().putBoolean("conj_type", true).commit()
        val api = Api(ctx, Session(ctx))
        val profile = Profile(ctx, api) // signed out: no paid Nửa đáp án button, the rest is the same
        rule.activityRule.scenario.onActivity { it.enableEdgeToEdge() }
        rule.setContent {
            CompositionLocalProvider(LocalApi provides api, LocalProfile provides profile) { Box(Modifier.fillMaxSize().imePadding()) { ConjugateMode(emptyList(), Modifier) } }
        }
        val field = rule.onNodeWithContentDescription("Gõ romaji (tự đổi sang kana) hoặc kanji")
        rule.waitUntil(5000) { runCatching { field.assertIsFocused() }.isSuccess }
        rule.waitUntil(8000) { keyboard() }
        shot("conj-1-open")

        field.performTextReplacement("zzz")
        field.performImeAction() // wrong
        rule.onNodeWithText("Đáp án:", substring = true).assertExists()
        field.assertIsFocused()
        val afterWrong = keyboardAfterSettle()
        shot("conj-2-wrong")

        field.performImeAction() // next question
        rule.onNodeWithText("2/", substring = true).assertExists()
        field.assertIsFocused()
        val afterNext = keyboardAfterSettle()

        rule.onNodeWithText("👁 Đáp án").performClick() // shows the answer, counts as wrong
        field.assertIsFocused()
        val afterReveal = keyboardAfterSettle()
        shot("conj-3-reveal")

        field.performImeAction()
        rule.onNodeWithText("3/", substring = true).assertExists()
        field.assertIsFocused()
        val afterNext2 = keyboardAfterSettle()

        Log.i(TAG, "conjugate keyboard after wrong=$afterWrong next=$afterNext reveal=$afterReveal next2=$afterNext2")
        assertTrue("keyboard closed after a wrong Enter", afterWrong)
        assertTrue("keyboard closed on the next question", afterNext)
        assertTrue("keyboard closed after Đáp án", afterReveal)
        assertTrue("keyboard closed on the third question", afterNext2)
    }

    @Test fun deckHeaderHidesWhileTyping() {
        val ctx = InstrumentationRegistry.getInstrumentation().targetContext
        val api = Api(ctx, Session(ctx))
        val profile = Profile(ctx, api)
        val deck = words.map { it.copy(lessonId = "l1") }
        val lessons = listOf(TangoLesson("l1", "N5", "Phần 1 (thử)", "Sec 1: 自然 (Thiên nhiên)"))
        rule.activityRule.scenario.onActivity { it.enableEdgeToEdge() }
        rule.setContent {
            val speech = remember { Speech(ctx) }
            CompositionLocalProvider(LocalApi provides api, LocalProfile provides profile, LocalSpeech provides speech) {
                Box(Modifier.fillMaxSize().imePadding()) { TangoDeck(deck, lessons, speech, Modifier, initialMode = "cram", onPart = {}) }
            }
        }
        val field = rule.onNodeWithContentDescription("Nhập từ vựng tiếng Nhật")
        rule.waitUntil(5000) { runCatching { field.assertIsFocused() }.isSuccess }
        rule.waitUntil(8000) { keyboard() }
        rule.waitForIdle()
        shot("deck-1-typing")
        rule.onNodeWithText("Sec 1: 自然 (Thiên nhiên)").assertExists()
        assertEquals("filter button shown while typing", 0, rule.onAllNodesWithText("Từ vựng · N5 ▾").fetchSemanticsNodes().size)
        assertEquals("mode bar shown while typing", 0, rule.onAllNodesWithText("Ghép câu").fetchSemanticsNodes().size)

        rule.activityRule.scenario.onActivity { WindowCompat.getInsetsController(it.window, it.window.decorView).hide(WindowInsetsCompat.Type.ime()) }
        rule.waitUntil(8000) { !keyboard() }
        rule.waitUntil(5000) { rule.onAllNodesWithText("Từ vựng · N5 ▾").fetchSemanticsNodes().isNotEmpty() }
        rule.onNodeWithText("Ghép câu").assertExists()
        shot("deck-2-closed")

        rule.onNodeWithText("Từ vựng · N5 ▾").performClick()
        rule.onNodeWithText("Cấp độ").assertExists()
        rule.onNodeWithText("Kính ngữ").assertExists()
        rule.onNodeWithText("Ôn tập SRS (0)").assertExists()
        shot("deck-3-filters")
        rule.onNodeWithText("Đóng").performClick()
        rule.onNodeWithText("Cấp độ").assertDoesNotExist()
    }

    private companion object { const val TAG = "CramKeyboardTest" }
}

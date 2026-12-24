package app.nihongo.study.nativeapp

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import app.cash.paparazzi.DeviceConfig
import app.cash.paparazzi.Paparazzi
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import java.io.File

class PokoBuddyTest {
    @get:Rule val paparazzi = Paparazzi(deviceConfig = DeviceConfig.PIXEL_6, theme = "android:Theme.Material.Light.NoActionBar")
    private fun reactions() = PokoReactions(File("src/main/assets/data/pokoReactions.json").readText())

    @Test fun moods() {
        val r = reactions()
        assertEquals(listOf("correct", "correct", "correct", "correct", "combo"), List(5) { r.next("correct").mood })
        assertEquals(listOf("incorrect", "incorrect", "correct", "incorrect", "incorrect", "cheer"),
            listOf("incorrect", "incorrect", "correct", "incorrect", "incorrect", "incorrect").map { r.next(it).mood })
        assertEquals("milestone", r.next("milestone").mood)
        assertEquals("Đúng 10 câu liền!", r.say("combo", 10).vi)
        var last = r.say("tap", 0)
        repeat(50) { val n = r.say("tap", 0, last); assertNotEquals(last.line, n.line); last = n }
    }

    @Test fun everyPictureIsInTheApp() = assertTrue((reactions().sprites - Buddy.STRIPS.keys).isEmpty())

    @Test fun looks() = paparazzi.snapshot {
        PokoTheme {
            Column {
                listOf(Color(0xFFFFF6E9), Color(0xFF0B1120)).forEach { bg ->
                    Column(Modifier.background(bg).padding(8.dp)) {
                        listOf(null, reactions().say("correct", 1), reactions().say("incorrect", 0), reactions().say("combo", 5), reactions().say("tap", 0)).forEach { a ->
                            Row(verticalAlignment = Alignment.CenterVertically) { PokoView(a, "reading", 0) {} }
                        }
                    }
                }
            }
        }
    }
}

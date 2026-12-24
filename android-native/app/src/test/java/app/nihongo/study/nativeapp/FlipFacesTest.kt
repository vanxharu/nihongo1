package app.nihongo.study.nativeapp

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.unit.dp
import app.cash.paparazzi.DeviceConfig
import app.cash.paparazzi.Paparazzi
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test

/** A flashcard keeps its size when it flips, whichever face is taller. */
class FlipFacesTest {
    @get:Rule val paparazzi = Paparazzi(deviceConfig = DeviceConfig.PIXEL_6)

    @Test fun sameHeightOnBothSides() {
        val heights = mutableMapOf<String, Int>()
        paparazzi.snapshot {
            Column {
                listOf(40 to 150, 150 to 40, 40 to 60).forEach { (front, back) ->
                    listOf(false, true).forEach { flipped ->
                        FlipFaces(flipped, Modifier.fillMaxWidth().heightIn(min = 100.dp).onSizeChanged { heights["$front $back $flipped"] = it.height },
                            front = { Box(Modifier.height(front.dp)) }, back = { Box(Modifier.height(back.dp)) })
                    }
                }
            }
        }
        assertEquals(6, heights.size)
        listOf("40 150", "150 40", "40 60").forEach { assertEquals(heights["$it false"], heights["$it true"]) }
        assertEquals(true, heights["40 150 true"]!! > heights["40 60 true"]!!)
    }
}

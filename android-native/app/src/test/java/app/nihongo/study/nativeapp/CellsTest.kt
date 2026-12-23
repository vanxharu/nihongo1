package app.nihongo.study.nativeapp

import org.junit.Assert.assertEquals
import org.junit.Test

class CellsTest {
    @Test fun punctuationStaysWithPreviousCharacter() {
        assertEquals(listOf("で", "す。"), cellsOf("です。"))
        assertEquals(listOf("ちょっ", "と"), cellsOf("ちょっと"))
        assertEquals(listOf("「", "は", "い」"), cellsOf("「はい」"))
        assertEquals(listOf("Tôi ", "là ", "An."), cellsOf("Tôi là An."))
    }
}

package app.nihongo.study.nativeapp

import org.junit.Assert.assertEquals
import org.junit.Test

class CramTargetTest {
    @Test fun keepsOnlyTheKanaToType() {
        assertEquals("おっと", cramTarget("おっと / しゅじん"))
        assertEquals("かう", cramTarget("～かう"))
        assertEquals("コーヒー", cramTarget("コ-ヒ-"))
        assertEquals("にほんご", cramTarget("にほん ご（ご）".replace("（ご）", "")))
    }
}

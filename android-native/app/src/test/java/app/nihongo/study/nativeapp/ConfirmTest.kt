package app.nihongo.study.nativeapp

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ConfirmTest {
    @Test fun typedWordIgnoresMarksAndCase() {
        assertTrue(typedMatches("DAT LAI", "DAT LAI"))
        assertTrue(typedMatches(" đặt  lại ", "DAT LAI"))
        assertTrue(typedMatches("ĐẶT LẠI", "DAT LAI"))
        assertFalse(typedMatches("DAT", "DAT LAI"))
        assertFalse(typedMatches("", "DAT LAI"))
    }
}

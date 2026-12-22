package app.nihongo.study.nativeapp

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class AdminTest {
    @Test fun vnTimeToIso() {
        assertEquals("2026-12-31T16:59:00.000Z", vnToIso("31/12/2026 23:59"))
        assertNull(vnToIso("31/13/2026 23:59"))
        assertNull(vnToIso("mai"))
    }

    @Test fun isoToVnTime() = assertEquals("01/01/2027 06:59", vnDateTime("2026-12-31T23:59:00.000Z"))
}

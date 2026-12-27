package app.nihongo.study.nativeapp

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.padding
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import app.cash.paparazzi.DeviceConfig
import app.cash.paparazzi.Paparazzi
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import java.io.File

class AppUpdateTest {
    @get:Rule val paparazzi = Paparazzi(deviceConfig = DeviceConfig.PIXEL_6, theme = "android:Theme.Material.Light.NoActionBar")
    // SHA-256 of "abc".
    private val abc = AppRelease(26122304, "26.12.23.04", 3, "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad", 2)

    @Test fun onlyANewerVersionIsOffered() {
        val json = """{"release":{"versionCode":26122304,"versionName":"26.12.23.04","size":3,"sha256":"${abc.sha256}","count":2}}"""
        assertEquals(abc, newerRelease(json, 26122303))
        assertNull(newerRelease(json, 26122304))
        assertNull(newerRelease(json, 26122401))
        assertNull(newerRelease("""{"release":null}""", 1))
    }

    @Test fun joinedPartsMustMatchTheHash() {
        val f = File.createTempFile("update", ".apk")
        val steps = mutableListOf<Float>()
        assertTrue(joinParts(abc, f, { if (it == 0) "ab".toByteArray() else "c".toByteArray() }) { steps += it })
        assertArrayEquals("abc".toByteArray(), f.readBytes())
        assertEquals(listOf(0.5f, 1f), steps)
        assertFalse(joinParts(abc, f, { "x".toByteArray() }) {})
        f.delete()
    }

    @Test fun card() = paparazzi.snapshot { PokoTheme { Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
        val r = abc.copy(size = 5_036_518)
        AppUpdateCard(r, null, "", {}, {})
        AppUpdateCard(r, 0.4f, "", {}, {})
        AppUpdateCard(r, null, "Chưa tải được bản mới. Bạn kiểm tra mạng rồi thử lại nhé.", {}, {})
        AppUpdateCard(r, null, "", {}, {}, ready = true)
    } } }
}

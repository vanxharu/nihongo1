package app.nihongo.study.nativeapp

import android.graphics.Bitmap
import android.util.Base64
import android.util.Log
import android.webkit.JavascriptInterface
import android.webkit.WebView
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.ui.Modifier
import androidx.compose.ui.viewinterop.AndroidView
import androidx.test.core.app.ActivityScenario
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import org.junit.Assert.assertEquals
import org.junit.Test
import org.junit.runner.RunWith
import java.io.ByteArrayOutputStream
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

/** Runs on the CI emulator: the Shadowing YouTube player (same page and WebView settings as the app) must report ready, not stay black. */
@RunWith(AndroidJUnit4::class)
class ShadowingPlayerTest {
    private fun load(domStorage: Boolean): String {
        val inst = InstrumentationRegistry.getInstrumentation()
        val done = CountDownLatch(1)
        var result = "timeout"
        val bridge = object {
            @JavascriptInterface fun onReady() { result = "ready"; done.countDown() }
            @JavascriptInterface fun onError(code: Int) { result = "error $code"; done.countDown() }
            @JavascriptInterface fun time(t: Double) = Unit
        }
        var web: WebView? = null
        inst.runOnMainSync {
            web = WebView(inst.targetContext).apply {
                setupPlayer(this)
                settings.domStorageEnabled = domStorage
                addJavascriptInterface(bridge, "Android")
                loadDataWithBaseURL(BuildConfig.SITE, playerHtml("7vv2YNmlROc"), "text/html", "utf-8", null)
            }
        }
        done.await(90, TimeUnit.SECONDS)
        inst.runOnMainSync { web?.destroy() }
        Log.i("ShadowingPlayerTest", "domStorage=$domStorage -> $result")
        return result
    }

    @Test fun playerBecomesReady() = assertEquals("ready", load(domStorage = true))

    /** Not an assertion: logs what the old settings (no DOM storage) gave, to confirm the cause of the black video. */
    @Test fun withoutDomStorage() { load(domStorage = false) }

    /**
     * The player as the app shows it (Compose AndroidView, 16:9, on screen): after ready it must start playing.
     * Logs how much of the player is not black, before and while playing, plus a small JPEG (base64) of it, so the CI log shows the picture.
     */
    @Test fun playerPlaysOnScreen() {
        val inst = InstrumentationRegistry.getInstrumentation()
        val done = CountDownLatch(1)
        var result = "timeout"
        val bridge = object {
            @JavascriptInterface fun onReady() { result = "ready"; done.countDown() }
            @JavascriptInterface fun onError(code: Int) { result = "error $code"; done.countDown() }
            @JavascriptInterface fun time(t: Double) = Unit
        }
        var web: WebView? = null
        val scenario = ActivityScenario.launch(ComponentActivity::class.java)
        scenario.onActivity { a ->
            a.setContent {
                AndroidView({ ctx -> WebView(ctx).apply {
                    setupPlayer(this); addJavascriptInterface(bridge, "Android")
                    loadDataWithBaseURL(BuildConfig.SITE, playerHtml("7vv2YNmlROc"), "text/html", "utf-8", null); web = this
                } }, Modifier.fillMaxWidth().aspectRatio(16 / 9f))
            }
        }
        done.await(90, TimeUnit.SECONDS)
        Log.i(TAG, "onScreen -> $result, WebView ${WebView.getCurrentWebViewPackage()?.versionName}")
        Thread.sleep(3000)
        shot("ready", web!!)
        js(web!!, "p.mute();p.playVideo();")
        var state = ""
        for (i in 0 until 20) { Thread.sleep(1000); state = js(web!!, "p.getPlayerState()+' '+p.getCurrentTime()"); Log.i(TAG, "t+${i + 1}s state/time $state"); if (state.trim('"').split(' ').let { it[0] == "1" && (it.getOrNull(1)?.toDoubleOrNull() ?: 0.0) > 2 }) break }
        shot("playing", web!!)
        scenario.close()
        assertEquals("ready", result)
        assertEquals("1", state.trim('"').split(' ')[0])
    }

    private fun js(web: WebView, code: String): String {
        val done = CountDownLatch(1)
        var out = ""
        InstrumentationRegistry.getInstrumentation().runOnMainSync { web.evaluateJavascript(code) { out = it; done.countDown() } }
        done.await(5, TimeUnit.SECONDS)
        return out
    }

    private fun shot(label: String, web: WebView) {
        val inst = InstrumentationRegistry.getInstrumentation()
        val screen = inst.uiAutomation.takeScreenshot() ?: run { Log.i(TAG, "shot $label: no screenshot"); return }
        val at = IntArray(2); var w = 0; var h = 0
        inst.runOnMainSync { web.getLocationOnScreen(at); w = web.width; h = web.height }
        val crop = Bitmap.createBitmap(screen, at[0], at[1], minOf(w, screen.width - at[0]), minOf(h, screen.height - at[1]))
        val px = IntArray(crop.width * crop.height).also { crop.getPixels(it, 0, crop.width, 0, 0, crop.width, crop.height) }
        val lit = px.count { ((it shr 16) and 255) + ((it shr 8) and 255) + (it and 255) > 60 }
        Log.i(TAG, "shot $label at ${at[0]},${at[1]} ${crop.width}x${crop.height} not-black=${lit * 100 / px.size.coerceAtLeast(1)}%")
        val jpg = ByteArrayOutputStream().also { Bitmap.createScaledBitmap(crop, 320, 180, true).compress(Bitmap.CompressFormat.JPEG, 70, it) }
        Base64.encodeToString(jpg.toByteArray(), Base64.NO_WRAP).chunked(3000).forEachIndexed { i, c -> Log.i(TAG, "img $label $i $c") }
    }

    private companion object { const val TAG = "ShadowingPlayerTest" }
}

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
import org.junit.Assert.assertTrue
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
     * The player as the app shows it (Compose AndroidView, 16:9, on screen): once ready it must fill the box and show YouTube's picture.
     * A plain page and a second video run beside it for comparison; each logs its events, the player frame, how much of the
     * player is not black (ready and after "play"), and a small JPEG (base64) so the CI log shows the picture.
     */
    @Test fun playerPlaysOnScreen() {
        val scenario = ActivityScenario.launch(ComponentActivity::class.java)
        Log.i(TAG, "WebView ${WebView.getCurrentWebViewPackage()?.versionName}")
        variant(scenario, "control", null) { loadDataWithBaseURL(BuildConfig.SITE, "<body style='margin:0;background:#e11d48'><h1 style='color:#fff'>control</h1></body>", "text/html", "utf-8", null) }
        val app = variant(scenario, "app", "7vv2YNmlROc") { loadDataWithBaseURL(BuildConfig.SITE, playerHtml("7vv2YNmlROc"), "text/html", "utf-8", null) }
        variant(scenario, "app2", "2Qk4Hq1WqUA") { loadDataWithBaseURL(BuildConfig.SITE, playerHtml("2Qk4Hq1WqUA"), "text/html", "utf-8", null) }
        scenario.close()
        assertEquals("ready", app.event)
        // The black video on phones: the frame was 0 px tall. It must fill the 16:9 box and show YouTube's picture.
        assertTrue("player frame height ${app.frameHeight}", app.frameHeight > 100)
        assertTrue("player not black ${app.lit}%", app.lit > 5)
        // After "play" the box must still show something. Whether it actually plays is only logged: on CI's data-centre address
        // YouTube answers with "Sign in to confirm you're not a bot" (error 150, seen in the logged picture), which a phone doesn't get.
        assertTrue("player not black after play ${app.litPlay}%", app.litPlay > 5)
    }

    /** First event, height of the player frame (CSS px), share of the player not black once ready and after "play" (%), player state after "play". */
    private data class Seen(val event: String, val frameHeight: Double, val lit: Int, val litPlay: Int, val state: String)

    /** Shows one WebView, waits for ready, presses play. */
    private fun variant(scenario: ActivityScenario<ComponentActivity>, name: String, video: String?, load: WebView.() -> Unit): Seen {
        val done = CountDownLatch(1)
        val events = java.util.Collections.synchronizedList(mutableListOf<String>())
        val start = System.currentTimeMillis()
        val bridge = object {
            @JavascriptInterface fun onReady() { events += "ready@${System.currentTimeMillis() - start}"; done.countDown() }
            @JavascriptInterface fun onError(code: Int) { events += "error $code@${System.currentTimeMillis() - start}"; done.countDown() }
            @JavascriptInterface fun time(t: Double) = Unit
        }
        var web: WebView? = null
        scenario.onActivity { a ->
            a.setContent {
                androidx.compose.runtime.key(name) {
                    AndroidView({ ctx -> WebView(ctx).apply { setupPlayer(this); addJavascriptInterface(bridge, "Android"); load(); web = this } },
                        Modifier.fillMaxWidth().aspectRatio(16 / 9f))
                }
            }
        }
        if (video == null) Thread.sleep(8000) else done.await(60, TimeUnit.SECONDS)
        // YouTube's poster image can take a few seconds to arrive.
        for (i in 0 until 10) { Thread.sleep(1000); if (shot("$name-wait", web!!, image = false) > 5) break }
        Log.i(TAG, "$name events ${events.toList()}")
        val lit = shot("$name-ready", web!!)
        if (video == null) { scenario.onActivity { web?.destroy() }; return Seen("", 0.0, lit, lit, "") }
        Log.i(TAG, "$name frame " + js(web!!, "(function(){var f=document.querySelector('iframe');return (f?JSON.stringify(f.getBoundingClientRect()):'no iframe')+' url='+(p.getVideoUrl?p.getVideoUrl():'')})()"))
        val frameHeight = js(web!!, "(function(){var f=document.querySelector('iframe');return f?f.getBoundingClientRect().height:0})()").toDoubleOrNull() ?: 0.0
        js(web!!, "p.mute();p.playVideo();")
        var state = ""
        for (i in 0 until 12) { Thread.sleep(1000); state = js(web!!, "p.getPlayerState()+' '+p.getCurrentTime()").trim('"'); if (state.startsWith("1 ") && (state.substringAfter(' ').toDoubleOrNull() ?: 0.0) > 2) break }
        Log.i(TAG, "$name after play: state/time $state, events ${events.toList()}")
        val litPlay = shot("$name-play", web!!)
        scenario.onActivity { web?.destroy() }
        return Seen(events.firstOrNull()?.substringBefore('@') ?: "timeout", frameHeight, lit, litPlay, state.substringBefore(' '))
    }

    private fun js(web: WebView, code: String): String {
        val done = CountDownLatch(1)
        var out = ""
        InstrumentationRegistry.getInstrumentation().runOnMainSync { web.evaluateJavascript(code) { out = it; done.countDown() } }
        done.await(5, TimeUnit.SECONDS)
        return out
    }

    private fun shot(label: String, web: WebView, image: Boolean = true): Int {
        val inst = InstrumentationRegistry.getInstrumentation()
        val screen = inst.uiAutomation.takeScreenshot() ?: run { Log.i(TAG, "shot $label: no screenshot"); return -1 }
        val at = IntArray(2); var w = 0; var h = 0
        inst.runOnMainSync { web.getLocationOnScreen(at); w = web.width; h = web.height }
        val crop = Bitmap.createBitmap(screen, at[0], at[1], minOf(w, screen.width - at[0]), minOf(h, screen.height - at[1]))
        val px = IntArray(crop.width * crop.height).also { crop.getPixels(it, 0, crop.width, 0, 0, crop.width, crop.height) }
        val lit = px.count { ((it shr 16) and 255) + ((it shr 8) and 255) + (it and 255) > 60 }
        Log.i(TAG, "shot $label at ${at[0]},${at[1]} ${crop.width}x${crop.height} not-black=${lit * 100 / px.size.coerceAtLeast(1)}%")
        if (!image) return lit * 100 / px.size.coerceAtLeast(1)
        val jpg = ByteArrayOutputStream().also { Bitmap.createScaledBitmap(crop, 320, 180, true).compress(Bitmap.CompressFormat.JPEG, 60, it) }
        Base64.encodeToString(jpg.toByteArray(), Base64.NO_WRAP).chunked(3000).forEachIndexed { i, c -> Log.i(TAG, "img $label $i $c") }
        return lit * 100 / px.size.coerceAtLeast(1)
    }

    private companion object { const val TAG = "ShadowingPlayerTest" }
}

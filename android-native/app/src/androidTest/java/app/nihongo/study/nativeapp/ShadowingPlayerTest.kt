package app.nihongo.study.nativeapp

import android.graphics.Bitmap
import android.util.Base64
import android.util.Log
import android.webkit.JavascriptInterface
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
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
     * Other ways of loading the same page run beside it for comparison; each logs its events, how much of the player is
     * not black (ready and after "play"), and a small JPEG (base64) so the CI log shows the picture.
     */
    @Test fun playerPlaysOnScreen() {
        val scenario = ActivityScenario.launch(ComponentActivity::class.java)
        Log.i(TAG, "WebView ${WebView.getCurrentWebViewPackage()?.versionName}")
        variant(scenario, "control", null) { loadDataWithBaseURL(BuildConfig.SITE, "<body style='margin:0;background:#e11d48'><h1 style='color:#fff'>control</h1></body>", "text/html", "utf-8", null) }
        // The bare embed, no player API: does YouTube paint anything at all in this WebView?
        variant(scenario, "iframe", null) { loadDataWithBaseURL(BuildConfig.SITE, "<body style='margin:0;background:#000'><iframe style='border:0;width:100%;height:100vh' src='https://www.youtube.com/embed/7vv2YNmlROc?playsinline=1' referrerpolicy='strict-origin-when-cross-origin'></iframe></body>", "text/html", "utf-8", null) }
        val app = variant(scenario, "app", "7vv2YNmlROc") { loadDataWithBaseURL(BuildConfig.SITE, playerHtml("7vv2YNmlROc"), "text/html", "utf-8", null) }
        variant(scenario, "app2", "2Qk4Hq1WqUA") { loadDataWithBaseURL(BuildConfig.SITE, playerHtml("2Qk4Hq1WqUA"), "text/html", "utf-8", null) }
        variant(scenario, "realUrl", "7vv2YNmlROc") {
            val page = BuildConfig.SITE + "/__android_player"
            webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(view: WebView, r: WebResourceRequest): WebResourceResponse? =
                    if (r.url.toString() == page) WebResourceResponse("text/html", "utf-8", playerHtml("7vv2YNmlROc").byteInputStream()) else null
            }
            loadUrl(page)
        }
        variant(scenario, "noWv", "7vv2YNmlROc") {
            settings.userAgentString = settings.userAgentString.replace("; wv", "")
            loadDataWithBaseURL(BuildConfig.SITE, playerHtml("7vv2YNmlROc"), "text/html", "utf-8", null)
        }
        scenario.close()
        assertEquals("ready", app.first)
        assertEquals("1", app.second)
    }

    /** Shows one WebView, waits for ready, presses play; returns (first event, player state after play). */
    private fun variant(scenario: ActivityScenario<ComponentActivity>, name: String, video: String?, load: WebView.() -> Unit): Pair<String, String> {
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
        Thread.sleep(3000)
        Log.i(TAG, "$name events ${events.toList()}")
        shot("$name-ready", web!!)
        if (video == null) { scenario.onActivity { web?.destroy() }; return "" to "" }
        Log.i(TAG, "$name frame " + js(web!!, "(function(){var f=document.querySelector('iframe');return (f?JSON.stringify(f.getBoundingClientRect()):'no iframe')+' url='+(p.getVideoUrl?p.getVideoUrl():'')})()"))
        js(web!!, "p.mute();p.playVideo();")
        var state = ""
        for (i in 0 until 12) { Thread.sleep(1000); state = js(web!!, "p.getPlayerState()+' '+p.getCurrentTime()").trim('"'); if (state.startsWith("1 ") && (state.substringAfter(' ').toDoubleOrNull() ?: 0.0) > 2) break }
        Log.i(TAG, "$name after play: state/time $state, events ${events.toList()}")
        shot("$name-play", web!!)
        scenario.onActivity { web?.destroy() }
        return (events.firstOrNull()?.substringBefore('@') ?: "timeout") to state.substringBefore(' ')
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
        val jpg = ByteArrayOutputStream().also { Bitmap.createScaledBitmap(crop, 320, 180, true).compress(Bitmap.CompressFormat.JPEG, 60, it) }
        Base64.encodeToString(jpg.toByteArray(), Base64.NO_WRAP).chunked(3000).forEachIndexed { i, c -> Log.i(TAG, "img $label $i $c") }
    }

    private companion object { const val TAG = "ShadowingPlayerTest" }
}

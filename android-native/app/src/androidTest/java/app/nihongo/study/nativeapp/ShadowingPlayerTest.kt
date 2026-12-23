package app.nihongo.study.nativeapp

import android.util.Log
import android.webkit.JavascriptInterface
import android.webkit.WebView
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import org.junit.Assert.assertEquals
import org.junit.Test
import org.junit.runner.RunWith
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
}

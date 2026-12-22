package app.nihongo.study.nativeapp

import android.view.View
import android.view.ViewGroup
import android.widget.FrameLayout
import android.widget.LinearLayout
import app.cash.paparazzi.DeviceConfig
import app.cash.paparazzi.Paparazzi
import org.json.JSONArray
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import java.io.File

/** The home-screen widget at real sizes, drawn from the same RemoteViews the launcher gets. */
class WidgetTest {
    @get:Rule val paparazzi = Paparazzi(deviceConfig = DeviceConfig.PIXEL_6, theme = "android:Theme.Material.Light.NoActionBar")

    private val rows by lazy { JSONArray(File("../../android/overlay/app/src/main/assets/words.json").readText()) }
    private fun word(id: String) = (0 until rows.length()).first { rows.getJSONArray(it).getString(0) == id }
        .let { WordRepository.Word(it, rows.getJSONArray(it)) }

    private fun shoot(name: String, vararg widgets: Triple<WordRepository.Word, Pair<Int, Int>, Prefs.Style.() -> Unit>) {
        val c = paparazzi.context
        val d = c.resources.displayMetrics.density
        val page = LinearLayout(c).apply { orientation = LinearLayout.VERTICAL; setBackgroundColor(0xFF7F93A6.toInt()) }
        val hosts = widgets.map { (w, size, edit) ->
            // Where WordRepository keeps downloaded pictures; without the web app's files the letter tile shows.
            val picture = File("../../public/vocabulary-illustrations/${w.imagePath}")
            if (picture.isFile) picture.copyTo(File(c.cacheDir, "illus/${w.id}.webp"), overwrite = true).deleteOnExit()
            val host = FrameLayout(c)
            host.addView(VocabWidgetProvider.build(c, w, size.first, size.second, Prefs.Style().apply { theme = Prefs.THEME_LIGHT; edit() }).apply(c, host))
            page.addView(host, LinearLayout.LayoutParams((size.first * d).toInt(), (size.second * d).toInt()).apply { setMargins((16 * d).toInt(), (14 * d).toInt(), 0, 0) })
            host
        }
        paparazzi.snapshot(page, name)
        hosts.forEach { assertFits(it) }
    }

    /** Every visible part lies fully inside its parent. */
    private fun assertFits(group: ViewGroup) {
        for (i in 0 until group.childCount) {
            val v = group.getChildAt(i)
            if (v.visibility != View.VISIBLE) continue
            assertTrue("${v.javaClass.simpleName} ${v.contentDescription}: ${v.bottom} > ${group.height}", v.bottom <= group.height - group.paddingBottom)
            if (v is ViewGroup) assertFits(v)
        }
    }

    private val dark: Prefs.Style.() -> Unit = { theme = Prefs.THEME_DARK }
    private val police = "tango_n4_391"

    @Test fun sizes() = shoot("sizes",
        Triple(word(police), 372 to 178, {}), Triple(word(police), 372 to 282, dark), Triple(word(police), 260 to 110, {}))

    /** The picture that was once cropped at the top and sides (ある日). */
    @Test fun wholePicture() {
        val w = (0 until rows.length()).map { WordRepository.Word(it, rows.getJSONArray(it)) }.first { it.word == "ある日" }
        shoot("whole", Triple(w, 372 to 178, {}), Triple(w, 372 to 210, dark), Triple(w, 372 to 282, {}))
    }

    @Test fun options() = shoot("options",
        Triple(word(police), 372 to 178) { image = false; size = Prefs.SIZE_SMALL }, Triple(word(police), 372 to 178) { size = Prefs.SIZE_LARGE; furigana = false },
        Triple(word(police), 372 to 210, dark))

    @Test fun longTexts() {
        val all = (0 until rows.length()).map { WordRepository.Word(it, rows.getJSONArray(it)) }
        shoot("long", Triple(all.maxBy { it.word.length }, 372 to 178, {}), Triple(all.maxBy { it.meaning.length }, 372 to 282, {}),
            Triple(all.maxBy { it.example.length }, 372 to 178, dark))
    }

    @Test fun pickerPreview() {
        val v = paparazzi.inflate<View>(R.layout.widget_vocab_preview)
        val d = v.resources.displayMetrics.density
        paparazzi.snapshot(FrameLayout(paparazzi.context).apply { addView(v, FrameLayout.LayoutParams((372 * d).toInt(), (178 * d).toInt())) })
    }
}

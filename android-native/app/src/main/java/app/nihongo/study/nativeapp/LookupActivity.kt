package app.nihongo.study.nativeapp

import android.app.Activity
import android.content.Intent
import android.os.Bundle

/**
 * "Tra Poko" in the menu Android shows on selected text in any app. Hands the word to the app's own task and closes:
 * opening MainActivity here directly would run a second copy of it, with its own unsent progress.
 */
class LookupActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        lookupPath(intent.getCharSequenceExtra(Intent.EXTRA_PROCESS_TEXT))?.let { path ->
            startActivity(Intent(this, MainActivity::class.java).putExtra("path", path)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP))
        }
        finish()
    }
}

/** The dictionary path for a selection: first line, at most 30 characters; null when nothing is selected. */
internal fun lookupPath(selected: CharSequence?): String? = selected?.toString()?.trim()?.lineSequence()?.firstOrNull()?.trim()?.take(30)
    ?.ifEmpty { null }?.let { "/tu-dien?q=" + java.net.URLEncoder.encode(it, "UTF-8") }

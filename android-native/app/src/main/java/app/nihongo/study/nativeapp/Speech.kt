package app.nihongo.study.nativeapp

import android.content.Context
import android.speech.tts.TextToSpeech
import java.util.Locale

/**
 * Japanese pronunciation with the phone's own speech engine: instant and offline.
 * shortcut: uses the system TTS voice, not the site's recorded voices; switch to the site's audio files
 * once their URLs are exposed per word.
 */
class Speech(context: Context) {
    private var ready = false
    private val tts: TextToSpeech = TextToSpeech(context.applicationContext) { status ->
        ready = status == TextToSpeech.SUCCESS
        if (ready) tts.language = Locale.JAPAN
    }

    fun say(text: String) {
        if (ready && text.isNotBlank()) tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, text)
    }

    fun close() = tts.shutdown()
}

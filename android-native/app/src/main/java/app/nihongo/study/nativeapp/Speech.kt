package app.nihongo.study.nativeapp

import android.content.Context
import android.media.AudioAttributes
import android.media.MediaPlayer
import android.os.Handler
import android.os.Looper
import android.speech.tts.TextToSpeech
import android.widget.Toast
import java.net.URLEncoder
import java.util.Locale

/**
 * Japanese pronunciation in the web's order (utils/audio.ts speakSingle): the site's pre-made AivisSpeech voice
 * (/api/voice), then Azure (/api/tts), then the phone's own Japanese voice.
 * shortcut: no dialogue split into two voices and no /api/voice/miss report; add them if dialogue audio matters.
 */
class Speech(context: Context) {
    private val app = context.applicationContext
    private val main = Handler(Looper.getMainLooper())
    private var ready = false
    private var hasJapanese = true
    private var warned = false
    private var player: MediaPlayer? = null
    private var azureDownUntil = 0L
    /** Called once when the current speech ends or fails (Chat AI voice call listens again then); dropped by stop(). */
    private var onDone: (() -> Unit)? = null
    private fun done() { val d = onDone; onDone = null; d?.let { main.post(it) } }
    private val tts: TextToSpeech = TextToSpeech(app) { status ->
        ready = status == TextToSpeech.SUCCESS
        if (ready) {
            val r = tts.setLanguage(Locale.JAPAN)
            hasJapanese = r != TextToSpeech.LANG_MISSING_DATA && r != TextToSpeech.LANG_NOT_SUPPORTED
            tts.setOnUtteranceProgressListener(object : android.speech.tts.UtteranceProgressListener() {
                override fun onStart(id: String?) {}
                override fun onDone(id: String?) = done()
                @Deprecated("Deprecated in Java") override fun onError(id: String?) = done()
            })
        }
    }

    /** id → [clip number, 1 if split into word/sentence files]: assets/data/tango-clips.json (scripts/export-clips.ts). */
    @Volatile private var clips: Map<String, IntArray> = emptyMap()

    init {
        Thread {
            runCatching {
                val o = org.json.JSONObject(app.assets.open("data/tango-clips.json").bufferedReader().use { it.readText() })
                clips = o.keys().asSequence().associateWith { k -> o.getJSONArray(k).let { intArrayOf(it.getInt(0), it.getInt(1)) } }
            }
        }.start()
    }

    /** A Tango word or its example as the web's handleSpeak: the recorded clip first, else TTS (a word by its reading). */
    fun sayWord(w: Word, sentence: Boolean) {
        val text = if (sentence) w.example else w.reading.ifEmpty { w.word }
        val c = clips[w.id]
        if (c == null || (sentence && w.example.isBlank())) { say(text); return }
        stop()
        val part = if (c[1] == 1) (if (sentence) "s" else "w") else ""
        play("${BuildConfig.SITE}/audio/tango/${c[0]}$part.mp3", 10000) { say(text) }
    }

    /** [rate]: the web's speakJapanese rate (Chat AI "Tốc độ giọng đọc"); null keeps the default pace. */
    fun say(text: String, then: (() -> Unit)? = null, rate: Float? = null) {
        val clean = cleanForSpeech(text)
        stop()
        onDone = then
        if (clean.isEmpty()) { done(); return }
        val q = URLEncoder.encode(clean, "UTF-8").replace("+", "%20")
        val male = Math.random() < 0.5
        val voice = if (male) "ja-JP-KeitaNeural" else "ja-JP-NanamiNeural"
        val pct = rate?.let { Math.round((it - 1) * 100) } ?: if (clean.length > 8 || Regex("[。！？、]").containsMatchIn(clean)) 0 else -4
        val azure = "${BuildConfig.SITE}/api/tts?text=$q&voice=$voice&rate=" + URLEncoder.encode(if (pct >= 0) "+$pct%" else "$pct%", "UTF-8")
        val device = { device(clean, rate) }
        val runAzure = {
            if (System.currentTimeMillis() < azureDownUntil) device()
            else play(azure, 5000) { azureDownUntil = System.currentTimeMillis() + 5 * 60_000; device() }
        }
        play("${BuildConfig.SITE}/api/voice?text=$q&g=${if (male) "m" else "f"}", 4000, rate, runAzure)
    }

    private fun play(url: String, stallMs: Long, speed: Float? = null, next: () -> Unit) {
        val p = MediaPlayer()
        player = p
        var failed = false
        val fail = {
            if (!failed && player === p) { failed = true; player = null; p.release(); next() }
        }
        val stall = Runnable { if (player === p && !p.isPlaying) fail() }
        try {
            p.setAudioAttributes(AudioAttributes.Builder().setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build())
            p.setDataSource(url)
            p.setOnPreparedListener { if (player === p) { main.removeCallbacks(stall)
                speed?.let { v -> runCatching { it.playbackParams = it.playbackParams.setSpeed(v) } }
                it.start() } }
            p.setOnErrorListener { _, _, _ -> main.removeCallbacks(stall); fail(); true }
            p.setOnCompletionListener { if (player === p) { player = null; p.release(); done() } }
            main.postDelayed(stall, stallMs)
            p.prepareAsync()
        } catch (_: Exception) { main.removeCallbacks(stall); fail() }
    }

    private fun device(text: String, rate: Float? = null) {
        if (ready && hasJapanese) { tts.setSpeechRate(rate ?: 1f); tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, text); return }
        done()
        if (!warned) { warned = true; Toast.makeText(app, "Không tìm thấy giọng tiếng Nhật trên thiết bị.", Toast.LENGTH_SHORT).show() }
    }

    private fun stop() {
        onDone = null
        main.removeCallbacksAndMessages(null)
        player?.let { player = null; it.release() }
        if (ready) tts.stop()
    }

    fun close() { stop(); tts.shutdown() }

    companion object {
        /** Port of the web's cleanJapaneseTextForSpeech (utils/ttsStatic.ts). */
        fun cleanForSpeech(text: String): String {
            var s = text
            if ('<' in s) s = s.replace(Regex("(?is)<rt[^>]*>.*?</rt>"), "").replace(Regex("(?is)<rp[^>]*>.*?</rp>"), "").replace(Regex("<[^>]+>"), "")
            s = s.replace(Regex("(?i)^(男|女|男性|女性|山田|田中|佐藤|鈴木|Keita|Nanami|Nam|Nữ|A|B)[:：]\\s*"), "")
            s = s.replace(Regex("(^|[\\s。！？」])(?:[ABＡＢ]|男|女|医者|先生|店員|客)\\s*(?=「)"), "$1")
            s = s.replace(Regex("[①-⑳]"), " ")
            s = s.replace(Regex("[（(](?:名|名詞|ナ形|イ形|な形|い形|動|動詞|副|副詞|自|他|自動詞|他動詞)[）)]"), " ")
            s = s.replace(Regex("〈[^〉]*〉"), "").replace(Regex("^\\s*[（(][^）)]*[）)]\\s*(?=\\S)"), "")
            s = s.replace(Regex("([\\u4e00-\\u9faf]+)[（(][\\u3040-\\u309f\\u30a0-\\u30ff]+[）)]"), "$1")
            s = s.replace(Regex("([\\u4e00-\\u9faf]+)\\[[\\u3040-\\u309f\\u30a0-\\u30ff]+]"), "$1")
            s = s.replace(Regex("[【】\\[\\]()（）「」『』\"'“”]"), " ")
            s = s.replace(Regex("[／/]"), " ").replace(Regex("[～〜~]"), "")
            return s.replace(Regex("\\s+"), " ").trim()
        }
    }
}

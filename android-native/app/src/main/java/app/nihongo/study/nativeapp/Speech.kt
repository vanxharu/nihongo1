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
 * A dialogue ("男：…\n女：…", "A「…」 B「…」") is read turn by turn in a male and a female voice, like the web's speakJapanese.
 * A sentence with no pre-made voice is reported once per session (web reportVoiceMiss), so the server queues it.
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

    /** POST /api/voice/miss, set by the screen that owns the signed-in Api: (text, "f" | "m", both voices needed). */
    var onVoiceMiss: ((String, String, Boolean) -> Unit)? = null
    private val reportedMiss = HashSet<String>()
    private fun reportMiss(text: String, g: String, both: Boolean) {
        if (reportedMiss.add("$g|$both|$text")) onVoiceMiss?.invoke(text, g, both)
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
        val turns = dialogueTurns(text) ?: return sayOne(text, null, rate, then)
        val males = dialogueVoices(turns.map { it.first })
        // Each turn in its voice, 250 ms apart like the web; stop() drops the pending next turn.
        fun step(i: Int) {
            if (i >= turns.size) { then?.invoke(); return }
            sayOne(turns[i].second, males[i], rate) { main.postDelayed({ step(i + 1) }, 250) }
        }
        step(0)
    }

    private fun sayOne(text: String, maleVoice: Boolean?, rate: Float?, then: (() -> Unit)?) {
        val clean = cleanForSpeech(text)
        stop()
        onDone = then
        if (clean.isEmpty()) { done(); return }
        val q = URLEncoder.encode(clean, "UTF-8").replace("+", "%20")
        val male = maleVoice ?: (Math.random() < 0.5)
        val voice = if (male) "ja-JP-KeitaNeural" else "ja-JP-NanamiNeural"
        val pct = rate?.let { Math.round((it - 1) * 100) } ?: if (clean.length > 8 || Regex("[。！？、]").containsMatchIn(clean)) 0 else -4
        val azure = "${BuildConfig.SITE}/api/tts?text=$q&voice=$voice&rate=" + URLEncoder.encode(if (pct >= 0) "+$pct%" else "$pct%", "UTF-8")
        val device = { device(clean, rate) }
        val runAzure = {
            if (System.currentTimeMillis() < azureDownUntil) device()
            else play(azure, 5000) { azureDownUntil = System.currentTimeMillis() + 5 * 60_000; device() }
        }
        val g = if (male) "m" else "f"
        play("${BuildConfig.SITE}/api/voice?text=$q&g=$g", 4000, rate) { reportMiss(clean, g, maleVoice == null); runAzure() }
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
        private val MALE = setOf("男", "男の人", "男性", "A", "Ａ", "山田", "佐藤", "Keita", "Nam")
        private val FEMALE = setOf("女", "女の人", "女性", "B", "Ｂ", "田中", "鈴木", "Nanami", "Nữ")
        private val NOT_SPEAKERS = setOf("例", "問", "問題", "答え", "解答", "注", "注意", "意味", "訳", "ポイント", "質問", "Q", "N", "ヒント", "読み", "説明")
        private val LABEL = Regex("""^\s*(男の人|女の人|男性|女性|男|女|[ABＡＢ]|[^\s:：「」（）()\d]{1,6})\s*[:：]\s*(.*)$""")
        private val QUOTED = Regex("""^\s*(男の人|女の人|男性|女性|男|女|[ABＡＢ])\s*「(.*)」\s*$""")

        /** web parseDialogueTurns (utils/ttsStatic.ts): (speaker, text) turns, or null when the text is not a dialogue of two or more people. */
        fun dialogueTurns(raw: String): List<Pair<String, String>>? {
            if (raw.isEmpty() || !Regex("[:：「]").containsMatchIn(raw)) return null
            var t = raw
            if ('<' in t) t = t.replace(Regex("(?is)<rt[^>]*>.*?</rt>"), "").replace(Regex("(?is)<rp[^>]*>.*?</rp>"), "").replace(Regex("<[^>]+>"), "")
            t = t.replace(Regex("[①-⑳]\\s*"), "")
            t = t.replace(Regex("([。！？!?」])\\s*((?:男の人|女の人|男性|女性|男|女|[ABＡＢ])\\s*[:：「])"), "$1\n$2")
            val turns = mutableListOf<Pair<String, String>>()
            var labeled = 0
            for (line in t.split(Regex("\r?\n+"))) {
                val m = LABEL.find(line) ?: QUOTED.find(line)
                if (m != null && m.groupValues[1] !in NOT_SPEAKERS) { turns += m.groupValues[1] to m.groupValues[2].trim(); labeled++ }
                else if (turns.isNotEmpty() && turns.last().first.isNotEmpty() && line.isNotBlank()) turns[turns.lastIndex] = turns.last().let { it.first to it.second + " " + line.trim() }
                else if (line.isNotBlank()) turns += "" to line.trim()
            }
            val spoken = turns.filter { it.second.isNotEmpty() }
            if (labeled < 2 || spoken.filter { it.first.isNotEmpty() }.map { it.first }.toSet().size < 2) return null
            return spoken
        }

        /** web assignDialogueVoices: true = male voice; two people speaking in turn always get different voices. */
        fun dialogueVoices(speakers: List<String>): List<Boolean> {
            val by = HashMap<String, Boolean>()
            var prev = ""
            return speakers.map { sp ->
                by.getOrPut(sp) {
                    val prevMale = if (prev.isNotEmpty()) by[prev] else null
                    var male = when (sp) { in MALE -> true; in FEMALE -> false; else -> prevMale == false }
                    if (prevMale != null && male == prevMale) male = !prevMale
                    male
                }.also { prev = sp }
            }
        }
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

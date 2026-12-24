package app.nihongo.study.nativeapp

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioTrack
import android.media.MediaPlayer
import kotlin.math.PI
import kotlin.math.sin

/**
 * The web's answer sounds (utils/audio.ts): a rising three-note chime when right, a soft falling pair when wrong.
 * Same notes, lengths and volumes, synthesized once and played with AudioTrack. Off with "Âm thanh học tập".
 */
object Sfx {
    private const val RATE = 22050
    private var prefs: android.content.SharedPreferences? = null
    private val right by lazy { notes(listOf(Triple(659.25, 0.0, 0.09), Triple(880.0, 0.075, 0.09), Triple(1108.73, 0.15, 0.09)), 0.23) }
    private val wrong by lazy { notes(listOf(Triple(440.0, 0.0, 0.075), Triple(349.23, 0.11, 0.065)), listOf(0.18, 0.22)) }

    private var app: Context? = null

    fun init(context: Context) { app = context.applicationContext; prefs = context.getSharedPreferences("ui", Context.MODE_PRIVATE) }
    /** Web default: on (jlpt_sound_enabled !== 'false'). */
    var enabled: Boolean
        get() = prefs?.getBoolean("sound", true) ?: false
        set(v) { prefs?.edit()?.putBoolean("sound", v)?.apply() }

    // Web playMilestoneChime: C major arpeggio C5–G6.
    private val milestone by lazy {
        notes(listOf(523.25, 659.25, 783.99, 1046.50, 1318.51, 1567.98).zip(listOf(0.0, 0.08, 0.16, 0.24, 0.32, 0.40)).zip(listOf(0.08, 0.08, 0.08, 0.1, 0.12, 0.12))
            .map { (fd, v) -> Triple(fd.first, fd.second, v) }, listOf(0.6, 0.6, 0.8, 1.0, 1.2, 1.5))
    }
    fun milestone() { if (enabled) out(milestone) }

    /** The streak screen's sound, same file as the web (scripts/make-streak-sound.py). Returns what stops it. */
    fun streak(big: Boolean): () -> Unit {
        val player = if (enabled) runCatching { MediaPlayer.create(app, if (big) R.raw.streak_big else R.raw.streak,
            AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_GAME).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build(), 0)?.apply { start() } }.getOrNull() else null
        return { player?.release() }
    }

    /** The answer sound; Poko reacts too, also with the sound off. */
    fun play(correct: Boolean) {
        Buddy.react(correct)
        if (!enabled) return
        out(if (correct) right else wrong)
    }

    private fun out(pcm: ShortArray) {
        Thread {
            runCatching {
                val t = AudioTrack.Builder()
                    .setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_GAME).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build())
                    .setAudioFormat(AudioFormat.Builder().setSampleRate(RATE).setEncoding(AudioFormat.ENCODING_PCM_16BIT).setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build())
                    .setTransferMode(AudioTrack.MODE_STATIC).setBufferSizeInBytes(pcm.size * 2).build()
                t.write(pcm, 0, pcm.size); t.play()
                Thread.sleep(pcm.size * 1000L / RATE + 50); t.release()
            }
        }.start()
    }

    private fun notes(n: List<Triple<Double, Double, Double>>, duration: Double) = notes(n, n.map { duration })

    /** Sine notes (frequency, start s, volume) with a 12 ms rise and an exponential fall, like playFeedbackNote. */
    internal fun notes(n: List<Triple<Double, Double, Double>>, durations: List<Double>): ShortArray {
        val end = n.indices.maxOf { n[it].second + durations[it] }
        val out = DoubleArray((end * RATE).toInt() + 1)
        n.forEachIndexed { k, (f, start, vol) ->
            val d = durations[k]; val s0 = (start * RATE).toInt()
            for (i in 0 until (d * RATE).toInt()) {
                val t = i.toDouble() / RATE
                val g = if (t < 0.012) vol * t / 0.012 else vol * Math.pow(0.0001 / vol, (t - 0.012) / (d - 0.032)).coerceAtMost(1.0)
                if (s0 + i < out.size) out[s0 + i] += g * sin(2 * PI * f * t)
            }
        }
        return ShortArray(out.size) { (out[it].coerceIn(-1.0, 1.0) * Short.MAX_VALUE).toInt().toShort() }
    }
}

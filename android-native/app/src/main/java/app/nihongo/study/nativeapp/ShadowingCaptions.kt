package app.nihongo.study.nativeapp

import android.content.Context
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.intOrNull

/** Ports of the web's utils/shadowing.ts caption helpers, on the raw caption objects the editor also keeps. */
internal object ShadowingCaptions {
    private fun JsonObject.num(k: String) = (this[k] as? JsonPrimitive)?.doubleOrNull
    private fun validTimings(c: JsonObject): Boolean {
        val s = c.num("start") ?: return false; val e = c.num("end") ?: return false
        return parseTimings(c.str("text"), s, e, c["timings"]).isNotEmpty()
    }
    private val sentenceEnd = Regex("[。！？!?.」』）)]\\s*$")

    /** web mergeSentenceCues: join fragments that split one sentence (no closing mark, gap ≤ 1.5 s, ≤ 90 characters). */
    fun merge(cues: List<JsonObject>): List<JsonObject> {
        val out = mutableListOf<JsonObject>()
        for (cue in cues) {
            val prev = out.lastOrNull()
            val ps = prev?.num("start"); val pe = prev?.num("end"); val cs = cue.num("start"); val ce = cue.num("end")
            if (prev != null && ps != null && pe != null && cs != null && ce != null && !sentenceEnd.containsMatchIn(prev.str("text")) &&
                cs - pe <= 1.5 && prev.str("text").length + cue.str("text").length <= 90) {
                val shift = prev.str("text").length
                val timings = if (validTimings(prev) && validTimings(cue)) JsonArray(prev["timings"].arr() + cue["timings"].arr().mapNotNull { it.obj() }.map { t ->
                    JsonObject(t + mapOf("textStart" to JsonPrimitive((t.int("textStart") ?: 0) + shift), "textEnd" to JsonPrimitive((t.int("textEnd") ?: 0) + shift))) }) else null
                out[out.lastIndex] = JsonObject(buildMap {
                    put("id", JsonPrimitive("${prev.str("id")}+${cue.str("id")}")); put("text", JsonPrimitive(prev.str("text") + cue.str("text")))
                    put("start", JsonPrimitive(ps)); put("end", JsonPrimitive(maxOf(pe, ce))); timings?.let { put("timings", it) }
                })
            } else out += cue
        }
        return out
    }

    private val boundary = Regex("[。！？!?]+[」』）)]*")

    /** web splitSentenceCues: one sentence per cue, times shared out by character (word timings dropped). */
    fun split(cues: List<JsonObject>): List<JsonObject> = cues.flatMap { cue ->
        val text = cue.str("text")
        val cuts = boundary.findAll(text).map { it.range.last + 1 }.filter { end ->
            end < text.length && text.substring(end).isNotBlank() && !text.substring(end).trimStart().let { it.startsWith("と") || it.startsWith("っ") }
        }.toList()
        if (cuts.isEmpty()) return@flatMap listOf(cue)
        val segments = mutableListOf<Pair<String, Int>>(); var cursor = 0
        for (b in cuts + text.length) {
            val piece = text.substring(cursor, b)
            if (piece.isNotBlank()) { val lead = piece.length - piece.trimStart().length; segments += piece.substring(lead) to cursor + lead }
            cursor = b
        }
        if (segments.size <= 1) return@flatMap listOf(cue)
        val s = cue.num("start"); val e = cue.num("end")
        val timed = s != null && e != null && e > s
        var partStart = s
        segments.mapIndexed { i, (t, offset) ->
            val partEnd = if (!timed) e else if (i == segments.lastIndex) e else Math.round((s!! + (offset + t.length).toDouble() / text.length * (e!! - s)) * 1000) / 1000.0
            JsonObject(mapOf("id" to JsonPrimitive("${cue.str("id")}s$i"), "text" to JsonPrimitive(t), "start" to JsonPrimitive(partStart), "end" to JsonPrimitive(partEnd)))
                .also { partStart = partEnd }
        }
    }

    /** web prepareShadowingSentenceCues. */
    fun prepare(cues: List<JsonObject>) = split(merge(cues))

    /** web parseShadowingAlignment: measured word timings for every sentence of a video, or null if the file is not valid. */
    fun alignment(e: JsonElement?, videoId: String): List<JsonObject>? {
        val o = e.obj() ?: return null
        if ((o["version"] as? JsonPrimitive)?.intOrNull != 1 || o.str("videoId") != videoId) return null
        val cues = o["cues"].arr().map { it.obj() ?: return null }
        if (cues.isEmpty() || cues.size > 500) return null
        if (!cues.all { c -> val s = c.num("start"); val en = c.num("end")
                c.str("id").isNotEmpty() && c["text"] is JsonPrimitive && c.str("text").length <= 1000 && s != null && s >= 0 && en != null && en > s && (c["timings"] == null || validTimings(c)) }) return null
        if (cues.none(::validTimings)) return null
        val sorted = cues.sortedBy { it.num("start") }
        if (sorted.zipWithNext().any { (a, b) -> b.num("start")!! < a.num("end")!! - 0.001 }) return null
        return sorted
    }

    /** web localStorage shadowing-cues:<uid>:<video>: the last captions of a video, so it opens offline. */
    private fun prefs(c: Context) = c.getSharedPreferences("shadowing", Context.MODE_PRIVATE)
    fun saved(c: Context, key: String): List<JsonObject>? = runCatching {
        Json.parseToJsonElement(prefs(c).getString("cues:$key", null) ?: return null).arr().mapNotNull { it.obj() }.takeIf { it.isNotEmpty() }?.take(500)
    }.getOrNull()
    fun save(c: Context, key: String, cues: List<JsonObject>) { prefs(c).edit().putString("cues:$key", JsonArray(cues).toString()).apply() }
}

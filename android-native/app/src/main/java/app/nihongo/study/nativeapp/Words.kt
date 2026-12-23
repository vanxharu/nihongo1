package app.nihongo.study.nativeapp

import android.content.Context
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.int
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonPrimitive

/** One furigana part: [base] with an optional [reading] above it. */
data class Ruby(val base: String, val reading: String?)

data class Word(
    val id: String,
    val word: String,
    val reading: String,
    val meaning: String,
    val level: String,
    val example: String,
    val exampleVi: String,
    val wordRuby: List<Ruby>,
    val exampleRuby: List<Ruby>,
    val image: String?,
    val notes: String = "",
    val credit: String = "",
    val lessonId: String = "",
    val hanViet: String = "",
) {
    /** Lower-case text the search box matches against. */
    val searchKey: String = "$word $reading ${meaning.lowercase()}"
}

/**
 * Tango N5/N4/N3 words bundled in assets/words.json (same file as the home-screen widget):
 * [id, word, reading, meaning, level, example, exampleVi, wordRuby, exampleRuby, hasImage, imageSrc].
 * Parsed once, off the main thread.
 */
object Words {
    private val lock = Mutex()
    private val cache = HashMap<String, List<Word>>()

    suspend fun all(context: Context): List<Word> = load(context, "words.json")

    /** A deck file in the words.json row format, parsed once per process, off the main thread. */
    suspend fun load(context: Context, asset: String): List<Word> = lock.withLock {
        cache[asset] ?: withContext(Dispatchers.Default) {
            val text = context.assets.open(asset).use { it.readBytes().decodeToString() }
            Json.parseToJsonElement(text).jsonArray.map { parse(it.jsonArray) }.also { cache[asset] = it }
        }
    }

    internal fun parse(a: JsonArray): Word {
        fun s(i: Int) = (a.getOrNull(i) as? JsonPrimitive)?.takeIf { it.isString }?.content.orEmpty()
        val ruby = ::rubyParts
        val word = s(1)
        val hasImage = (a.getOrNull(9) as? JsonPrimitive)?.intOrNull == 1
        return Word(
            id = s(0), word = word, reading = s(2), meaning = s(3), level = s(4),
            example = s(5), exampleVi = s(6),
            wordRuby = ruby(a.getOrNull(7)).ifEmpty { listOf(Ruby(word, null)) },
            exampleRuby = ruby(a.getOrNull(8)),
            image = if (hasImage) "${BuildConfig.SITE}/vocabulary-illustrations/${s(10)}" else null,
            notes = s(11), credit = s(12), lessonId = s(13), hanViet = s(14),
        )
    }
}

/** Furigana parts as exported: "text" or ["base", "reading"]. */
internal fun rubyParts(e: JsonElement?): List<Ruby> = (e as? JsonArray)?.map { p ->
    if (p is JsonArray) Ruby(p[0].jsonPrimitive.content, p[1].jsonPrimitive.content)
    else Ruby(p.jsonPrimitive.content, null)
}.orEmpty()

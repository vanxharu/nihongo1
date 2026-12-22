package app.nihongo.study.nativeapp

import android.content.Context
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

/** Port of the web's utils/jaWords.ts: dictionary hits on kuromoji tokens, so a tap hits a whole word, never a piece of one. */
data class JaToken(val s: String, val b: String, val p: String, val r: String? = null) // surface, basic form, part of speech, reading (katakana)
data class Hit(val word: String, val reading: String, val meaning: String, val alts: List<String>? = null, val surface: String? = null, val at: Int = 0)
data class Entry(val kanji: String, val hiragana: String, val meaning: String, val core: Boolean)
data class Span(val t: String, val hit: Hit? = null)

object JaWords {
    private val KANJI = Regex("[\u3400-\u9fff々]")
    private val SKIP = Regex("^(助詞|助動詞|記号|フィラー|感動詞)$")
    private val STOP = setOf("của", "là", "và", "có", "một", "những", "các", "cho", "được", "với", "người", "cái", "sự", "việc", "đi", "làm", "ở", "thì", "này", "đó")
    const val MANY = "Nhiều nghĩa: "

    private fun toHira(s: String) = s.map { if (it in 'ァ'..'ヶ') it - 0x60 else it }.joinToString("")
    private fun words(m: String) = m.lowercase().split(Regex("[^\\p{L}]+")).filter { it.isNotEmpty() }.toSet()
    private fun syllables(m: String) = words(m) - STOP

    /** The candidate meanings of an unresolved homograph ("Nhiều nghĩa: a / b"). */
    fun unresolvedAlts(meaning: String) = if (meaning.startsWith(MANY)) meaning.removePrefix(MANY).split(" / ") else null

    /** web buildLookup: by written form; kana keys resolve only when the reading is unambiguous. */
    fun buildLookup(entries: List<Entry>): (String, Boolean) -> Hit? {
        val byKanji = HashMap<String, Hit>()
        val byKana = HashMap<String, MutableList<Pair<Hit, Boolean>>>()
        val clean = { x: String -> x.replace(Regex("[（(]する[）)]|[～〜~・\\s]"), "").trim() }
        for (e in entries) {
            val kana = clean(e.hiragana); val kanji = clean(e.kanji); val meaning = e.meaning.trim()
            if (meaning.isEmpty() || (kana.isEmpty() && kanji.isEmpty())) continue
            val hasKanji = KANJI.containsMatchIn(kanji)
            val written = if (hasKanji) kanji else kanji.ifEmpty { kana }
            if (hasKanji && kanji !in byKanji) byKanji[kanji] = Hit(kanji, kana, meaning)
            for (k in listOf(kana, if (hasKanji) "" else kanji).filter { it.isNotEmpty() }.map(::toHira).toSet())
                byKana.getOrPut(k) { mutableListOf() }.add(Hit(written, kana.ifEmpty { kanji }, meaning) to e.core)
        }
        val related = { a: String, b: String -> val x = words(a); words(b).any { it in x } }
        val clash = { l: List<Pair<Hit, Boolean>> -> l.any { a -> l.any { b -> !related(a.first.meaning, b.first.meaning) } } }
        return lookup@{ key, inflected ->
            if (key.isEmpty() || key == "*") return@lookup null
            byKanji[key]?.let { return@lookup it }
            if (KANJI.containsMatchIn(key)) return@lookup null
            var list = byKana[toHira(key)].orEmpty().filter { !inflected || it.first.word.endsWith(key.last()) }
            if (clash(list)) {
                val core = list.filter { it.second }
                if (core.isEmpty() || clash(core)) return@lookup Hit(key, toHira(key), "", list.map { it.first.meaning }.distinct())
                list = core
            }
            val h = list.map { it.first }.let { l -> l.firstOrNull { !KANJI.containsMatchIn(it.word) } ?: if (key.length >= 3) l.firstOrNull() else null }
            h?.let { Hit(key, if (KANJI.containsMatchIn(it.word)) it.word else it.reading, it.meaning) }
        }
    }

    /** web wordSpans: the text split on token boundaries; content words carry their dictionary hit. */
    fun wordSpans(tokens: List<JaToken>, lookup: (String, Boolean) -> Hit?, context: String = ""): List<Span> {
        val out = mutableListOf<Span>()
        val plain = { t: String -> val last = out.lastOrNull(); if (last != null && last.hit == null) out[out.size - 1] = Span(last.t + t) else out.add(Span(t)) }
        var i = 0
        while (i < tokens.size) {
            val tk = tokens[i]
            val skip = SKIP.matches(tk.p)
            if (skip && i > 0 && tokens[i - 1].p != "記号") { plain(tk.s); i++; continue }
            var done = false
            for (j in minOf(tokens.size, i + 6) downTo i + 2) {
                val run = tokens.subList(i, j)
                if (run.any { it.p == "記号" } || SKIP.matches(run.last().p)) continue
                val text = run.joinToString("") { it.s }
                val hit = lookup(text, false)
                if (hit != null && hit.alts == null) { out.add(Span(text, hit)); i = j; done = true; break }
            }
            if (done) continue
            if (skip) { plain(tk.s); i++; continue }
            val inflects = Regex("^(動詞|形容詞)$").matches(tk.p) && tk.b != tk.s
            val hit = if (inflects) lookup(tk.b, true) ?: lookup(tk.s, false) else lookup(tk.s, false) ?: if (tk.b != tk.s) lookup(tk.b, false) else null
            val viaReading = if (hit == null && KANJI.containsMatchIn(tk.s) && tk.r != null && tk.r != "*") readingHit(tk, lookup) else null
            if (hit != null || viaReading != null) out.add(Span(tk.s, hit ?: viaReading)) else plain(tk.s)
            i++
        }
        var at = 0
        val ctx = syllables(context)
        return out.map { o ->
            val h = o.hit?.copy(surface = o.t, at = at)
            at += o.t.length
            if (h?.alts == null) o.copy(hit = h) else {
                val score = { m: String -> syllables(m).count { it in ctx } }
                val best = h.alts.maxBy(score)
                o.copy(hit = h.copy(meaning = if (score(best) > 0 && h.alts.count { score(it) == score(best) } == 1) best else MANY + h.alts.joinToString(" / ")))
            }
        }
    }

    private fun readingHit(tk: JaToken, lookup: (String, Boolean) -> Hit?): Hit? {
        val tail = Regex("[\u3040-\u309f]*$").find(tk.s)!!.value
        val stem = tk.s.dropLast(tail.length); val r = toHira(tk.r!!)
        if (!r.endsWith(tail)) return null
        val inflects = Regex("^(動詞|形容詞)$").matches(tk.p) && tk.b.startsWith(stem) && tk.b != tk.s
        val word = if (inflects) tk.b else tk.s
        val reading = if (inflects) r.dropLast(tail.length) + tk.b.drop(stem.length) else r
        return lookup(reading, inflects)?.let { Hit(word, reading, it.meaning, it.alts) }
    }

    /** The sentence holding offset [at] (texts can be whole passages). */
    fun sentenceAt(text: String, at: Int = 0): String {
        var start = 0
        for (s in text.split(Regex("(?<=[。！？!?\n])"))) { if (at < start + s.length) return s.trim().take(400); start += s.length }
        return text.take(400)
    }
}

/** Exam glossary + Tango N5–N3 (web getLookup), tokens from the site's /api/ja/tokens, and examStudyData's per-sentence translations. */
object JaStudy {
    data class Sentence(val ja: String, val vi: String, val forIds: List<String>)
    private val lock = Mutex()
    private var lookup: ((String, Boolean) -> Hit?)? = null
    private var passages: Map<String, List<Sentence>>? = null
    private val tokenCache = HashMap<String, List<JaToken>>()

    private suspend fun study(c: Context) = withContext(Dispatchers.IO) { Json.parseToJsonElement(c.assets.open("data/examStudyData.json").bufferedReader().readText()).obj()!! }

    suspend fun lookup(c: Context) = lock.withLock {
        lookup ?: run {
            val glossary = study(c)["glossary"].obj().orEmpty().map { (k, g) -> Entry(k, g.obj()?.str("r").orEmpty(), g.obj()?.str("m").orEmpty(), true) }
            val tango = Words.all(c).map { Entry(it.word, it.reading, it.meaning, it.level == "N5" || it.level == "N4") }
            withContext(Dispatchers.Default) { JaWords.buildLookup(glossary + tango) }.also { lookup = it }
        }
    }

    /** web studySentences: keyed by the passage's first 20 characters. */
    suspend fun sentences(c: Context, passage: String): List<Sentence>? = lock.withLock {
        (passages ?: study(c)["passages"].obj().orEmpty().mapValues { (_, p) ->
            p.obj()?.get("sentences").arr().mapNotNull { it.obj() }.map { s -> Sentence(s.str("ja"), s.str("vi"), s["for"].arr().mapNotNull { (it as? JsonPrimitive)?.content }) }
        }.also { passages = it })[passage.take(20)]
    }

    suspend fun tokens(api: Api, text: String): List<JaToken> {
        lock.withLock { tokenCache[text] }?.let { return it }
        val r = Json.parseToJsonElement(api.post("/api/ja/tokens", buildJsonObject { put("text", text) }.toString())).obj()
        val list = r?.get("tokens").arr().mapNotNull { it.obj() }.map { JaToken(it.str("s"), it.str("b"), it.str("p"), it.str("r").ifEmpty { null }) }
        lock.withLock { tokenCache[text] = list }
        return list
    }

    suspend fun spans(c: Context, api: Api, text: String, context: String = "") = JaWords.wordSpans(tokens(api, text), lookup(c), context)

    /** web SenseMeaning: a homograph the translation did not settle is resolved from the sentence (saved answer first, then AI). */
    suspend fun sense(api: Api, word: String, sentence: String, options: List<String>): Int {
        val body = buildJsonObject { put("word", word); put("sentence", sentence); put("options", kotlinx.serialization.json.JsonArray(options.map(::JsonPrimitive))) }.toString()
        val r = runCatching { api.post("/api/ja-sense-lookup", body) }.getOrNull() ?: api.post("/api/ja/sense", body)
        return (Json.parseToJsonElement(r) as JsonObject).int("index") ?: error("no index")
    }
}

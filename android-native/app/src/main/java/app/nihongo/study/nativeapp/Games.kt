package app.nihongo.study.nativeapp

import android.content.Context
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive

/** Rules of the Trò chơi section, without any UI. Word data comes from words.json, plus games.json (scripts/export-games.ts). */
class GameData(val words: List<Word>, val nouns: List<Noun>, val sentences: List<GameSentence>) {
    companion object {
        suspend fun load(context: Context): GameData {
            val words = Words.all(context)
            return withContext(Dispatchers.Default) {
                build(words, context.assets.open("data/games.json").use { it.readBytes().decodeToString() })
            }
        }

        internal fun build(words: List<Word>, json: String): GameData {
            val root = Json.parseToJsonElement(json) as JsonObject
            val nounIds = root["nouns"]!!.jsonArray.map { it.jsonPrimitive.content }.toSet()
            val pieces = root["pieces"]!!.jsonObject
            return GameData(words, words.filter { it.id in nounIds }.mapNotNull(::nounOf), words.mapNotNull { w ->
                pieces[w.id]?.let { p -> cutPieces(w.exampleRuby, p.jsonArray.map { it.jsonPrimitive.int }) }?.let { GameSentence(w, it) }
            })
        }
    }
}

private val KANA_ONLY = Regex("[ぁ-んー]+")
private val KANJI = Regex("[一-鿿]")

/** Hiragana reading without notes such as (する) or （お）; null when it is not a single plain reading (しち/なな, 〜じ). */
internal fun plainKana(w: Word): String? =
    Kana.toHira(w.reading.ifEmpty { w.word }).replace(Regex("[(（〈][^)）〉]*[)）〉]|\\s"), "").takeIf { KANA_ONLY.matches(it) }

/** Meaning short enough for a card: no dictionary-form note, no bracketed explanation. */
internal fun shortMeaning(w: Word): String {
    val m = w.meaning.replace(Regex("\\s*·\\s*thể từ điển:.*$"), "").trim()
    return m.replace(Regex("\\s*[(（][^)）]*[)）]"), "").trim(' ', ',', ';').ifEmpty { m }
}

// ---- Ghép cặp tốc độ ----

const val MATCH_PAIRS = 5

/** Words for one board: no two with the same writing or meaning, so every word has exactly one partner. */
internal fun matchBoard(words: List<Word>, avoid: Set<String> = emptySet()): List<Word> {
    val seen = HashSet<String>(); val out = ArrayList<Word>()
    for (w in words.shuffled().sortedBy { it.id in avoid }) {
        if (w.word.startsWith("〜")) continue
        val senses = shortMeaning(w).lowercase().split(',', ';', '/').map { it.trim() }.filter { it.isNotEmpty() }
        if (w.word in seen || senses.any { it in seen }) continue
        seen += w.word; seen += senses; out += w
        if (out.size == MATCH_PAIRS) break
    }
    return out
}

// ---- Mưa từ vựng ----

/** Words whose reading has to be known: written with kanji, one plain kana reading. */
internal fun rainWords(words: List<Word>) = words.filter { KANJI.containsMatchIn(it.word) && !it.word.startsWith("〜") && plainKana(it) != null }

/** Four readings: the right one and three that look alike (same okurigana, similar length), so the ending gives nothing away. */
internal fun readingOptions(w: Word, pool: List<Word>): List<String> {
    val right = plainKana(w)!!
    val tail = w.word.takeLastWhile { it in 'ぁ'..'ん' }
    val valid = pool.filter { it.word == w.word }.mapNotNull(::plainKana).toSet()
    val near = pool.shuffled().asSequence().map { it.word.takeLastWhile { c -> c in 'ぁ'..'ん' } to plainKana(it)!! }.filter { it.second !in valid }.distinctBy { it.second }
        .sortedBy { (t, r) -> (if (t != tail) 10 else 0) + kotlin.math.abs(r.length - right.length) * 3 + (if (r[0] == right[0]) 0 else 1) }
        .map { it.second }.take(8).toList().shuffled().take(3)
    return (near + right).shuffled()
}

/** Seconds a word takes to reach the ground: faster with every right answer, down to 4.5 s. */
internal fun fallSeconds(score: Int) = maxOf(4.5f, 11f - score * 0.2f)

// ---- Nối từ (しりとり) ----

class Noun(val w: Word, val kana: String) {
    /** The word without its （する）/（お） notes. */
    val text = w.word.replace(Regex("\\s*[(（〈][^)）〉]*[)）〉]"), "")
}
internal fun nounOf(w: Word) = plainKana(w)?.takeIf { it.length >= 2 }?.let { Noun(w, it) }

private const val SMALL = "ぁぃぅぇぉゃゅょっゎ"
private const val LARGE = "あいうえおやゆよつわ"
private const val VOICED = "がぎぐげござじずぜぞだぢづでどばびぶべぼぱぴぷぺぽゔを"
private const val PLAIN = "かきくけこさしすせそたちつてとはひふへほはひふへほうお"

/** The kana the next word starts with: ー is skipped (コーヒー → ひ) and small kana count as full size (かいしゃ → や). */
internal fun lastKana(kana: String): Char {
    val c = kana.trimEnd('ー').lastOrNull() ?: 'ー'
    return SMALL.indexOf(c).let { if (it >= 0) LARGE[it] else c }
}
private fun unvoiced(c: Char) = VOICED.indexOf(c).let { if (it >= 0) PLAIN[it] else c }

/** House rule, common in Japan too: か and が (は, ば and ぱ…) are interchangeable; ぢ/じ and づ/ず sound the same. */
internal fun follows(need: Char, kana: String): Boolean {
    val first = kana.first()
    fun sound(c: Char) = when (c) { 'ぢ' -> 'じ'; 'づ' -> 'ず'; else -> c }
    return unvoiced(need) == unvoiced(first) || unvoiced(sound(need)) == unvoiced(sound(first))
}

/** One game against Poko. The player may use any noun the app knows; Poko uses [pokoNouns] (the chosen level and easier), then harder ones when those run out: N5 has no noun starting with る or む. */
class Shiritori(private val data: GameData, private val pokoNouns: List<Noun>) {
    sealed interface Check {
        class Ok(val noun: Noun, val endsInN: Boolean) : Check
        class No(val why: String) : Check
    }
    private val used = HashSet<String>()
    var need: Char = 'し'; private set

    private fun open(list: List<Noun>, from: Char) = list.filter { follows(from, it.kana) && it.kana !in used && lastKana(it.kana) != 'ん' }

    fun start(): Noun = pokoNouns.shuffled().let { l ->
        (l.firstOrNull { lastKana(it.kana) != 'ん' && open(data.nouns, lastKana(it.kana)).size >= 8 } ?: l.first()).also(::play)
    }

    private fun play(n: Noun) { used += n.kana; need = lastKana(n.kana) }

    /** Checks the player's word (kana, romaji or kanji) and plays it when it is allowed. */
    fun answer(input: String): Check {
        val typed = Kana.toHira(Kana.fromRomaji(input.trim(), true))
        if (typed.isEmpty()) return Check.No("Hãy nhập một từ.")
        fun same(kana: String, text: String) = typed == kana || input.trim() == text || kana[0] == typed[0] && Kana.isCorrect(typed, text, kana)
        val hits = data.nouns.filter { same(it.kana, it.text) }
        // The same writing can have several readings: take one that fits the turn.
        val n = hits.firstOrNull { follows(need, it.kana) && it.kana !in used } ?: hits.firstOrNull { follows(need, it.kana) } ?: hits.firstOrNull()
        return when {
            n == null && KANA_ONLY.matches(typed) && !follows(need, typed) -> Check.No("Từ phải bắt đầu bằng「$need」.")
            n == null && data.words.any { w -> plainKana(w)?.let { same(it, w.word) } == true } -> Check.No("Nối từ chỉ dùng danh từ, thử từ khác nhé.")
            n == null -> Check.No("Poko chưa biết từ「$typed」, thử từ khác nhé.")
            !follows(need, n.kana) -> Check.No("Từ phải bắt đầu bằng「$need」.")
            n.kana in used -> Check.No("Từ này đã dùng rồi.")
            else -> { play(n); Check.Ok(n, need == 'ん') }
        }
    }

    /** Poko's word, or null when Poko gives up. Poko avoids words that leave the player fewer than three answers. */
    fun poko(): Noun? {
        val mine = open(pokoNouns, need).ifEmpty { open(data.nouns, need) }.shuffled()
        return (mine.firstOrNull { open(data.nouns, lastKana(it.kana)).count { n -> n.kana != it.kana } >= 3 } ?: mine.firstOrNull())?.also(::play)
    }

/** Three words to suggest, not ones that would leave Poko stuck and end the game at once (いぬ: nothing starts with ぬ). */
    fun hints(): List<Noun> = open(pokoNouns, need).ifEmpty { open(data.nouns, need) }.let { all ->
        all.filter { open(data.nouns, lastKana(it.kana)).any { n -> n.kana != it.kana } }.ifEmpty { all }
    }.shuffled().distinctBy { it.kana }.take(3)
}

// ---- Xếp câu ----

class GameSentence(val word: Word, val pieces: List<List<Ruby>>) {
    val texts = pieces.map { p -> p.joinToString("") { it.base } }
}

/** Cuts an example into pieces of the given lengths (spaces do not count); null when they no longer fit the sentence. */
internal fun cutPieces(ruby: List<Ruby>, lengths: List<Int>): List<List<Ruby>>? {
    val rest = ArrayDeque(ruby.map { it.copy(base = it.base.replace(Regex("\\s"), "")) }.filter { it.base.isNotEmpty() })
    val out = lengths.map { n ->
        val piece = ArrayList<Ruby>(); var left = n
        while (left > 0) {
            val r = rest.removeFirstOrNull() ?: return null
            when {
                r.base.length <= left -> { piece += r; left -= r.base.length }
                r.reading != null -> return null // a furigana group must not be split
                else -> { piece += Ruby(r.base.take(left), null); rest.addFirst(Ruby(r.base.drop(left), null)); left = 0 }
            }
        }
        piece
    }
    return out.takeIf { rest.joinToString("") { it.base }.let { it.isEmpty() || it == "。" } }
}

/** A shuffled order that is never already the answer. */
internal fun shuffledPieces(texts: List<String>): List<Int> {
    repeat(20) { texts.indices.shuffled().let { o -> if (o.map(texts::get) != texts) return o } }
    return texts.indices.reversed().toList()
}

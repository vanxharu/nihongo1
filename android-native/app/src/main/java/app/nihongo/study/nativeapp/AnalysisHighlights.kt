package app.nihongo.study.nativeapp

/** Port of the web's utils/analysisHighlights.ts: an analysis' "Từ vựng" / "Ngữ pháp" points as ranges on the analysed text (design 4). */
data class Highlight(val start: Int, val end: Int, val type: String, val label: String, val reading: String, val meaning: String, val inner: MutableList<Highlight> = mutableListOf())

object AnalysisHighlights {
    private val JP = Regex("[\u3040-\u30ff\u3400-\u9fff々ー]")
    private val VOCAB = Regex("từ vựng", RegexOption.IGNORE_CASE)
    private val GRAMMAR = Regex("ngữ pháp", RegexOption.IGNORE_CASE)

    /** Ignores the spaces textbook sentences put between words, and commas. */
    fun looseRegex(s: String) = Regex(s.replace(Regex("[\\s、，,]+"), "").map { Regex.escape(it.toString()) }.joinToString("[\\s、，,]*"))

    fun vocabItems(body: String) = body.split(Regex("\\s·\\s")).mapNotNull { part ->
        val m = Regex("^\\s*([^:：（(]+?)\\s*(?:[（(]([^）)]*)[）)])?\\s*[:：]\\s*(.+)$", RegexOption.DOT_MATCHES_ALL).find(part) ?: return@mapNotNull null
        if (!JP.containsMatchIn(m.groupValues[1])) null else Triple(m.groupValues[1].trim(), m.groupValues[2].trim(), m.groupValues[3].trim())
    }

    fun grammarItems(body: String) = body.split(Regex("(?<=[.。])\\s+(?=\\S*[\u3040-\u30ff\u3400-\u9fff]|[NVA])")).mapNotNull { part ->
        val i = part.indexOfFirst { it == ':' || it == '：' }
        if (i < 0) return@mapNotNull null
        val pattern = part.take(i).trim()
        val runs = pattern.split(Regex("\\s*\\+\\s*|[〜～]|(?<![A-Za-z0-9_])[NVA][\\w-]*(?:\\([^)]*\\))?\\s*")).map { it.trim() }.filter { JP.containsMatchIn(it) }
        val key = runs.maxByOrNull { it.replace(Regex("\\s"), "").length }
        if (key != null && key.replace(Regex("\\s"), "").length >= 2) Triple(key, pattern, part.drop(i + 1).trim().removeSuffix(".")) else null
    }

    /** Non-overlapping highlights in text order, plus which points became highlights entirely. */
    fun of(text: String, points: List<Pair<String, String>>): Pair<List<Highlight>, Set<Int>> {
        val found = mutableListOf<Highlight>(); val used = mutableSetOf<Int>()
        fun free(s: Int, e: Int) = found.all { e <= it.start || s >= it.end }
        points.forEachIndexed { i, (title, body) ->
            if (VOCAB.containsMatchIn(title) || GRAMMAR.containsMatchIn(title) || !JP.containsMatchIn(title)) return@forEachIndexed
            val m = looseRegex(title).find(text)
            if (m != null && free(m.range.first, m.range.last + 1)) { found += Highlight(m.range.first, m.range.last + 1, "chunk", title, "", body); used += i }
        }
        // Grammar before vocab: a word inside a grammar match is shown inside that match's card.
        points.indices.sortedBy { if (GRAMMAR.containsMatchIn(points[it].first)) 0 else 1 }.forEach { i ->
            val (title, body) = points[i]
            val vocab = VOCAB.containsMatchIn(title); val grammar = GRAMMAR.containsMatchIn(title)
            if (!vocab && !grammar) return@forEach
            val items = if (vocab) vocabItems(body).map { (t, r, m) -> listOf(t, t, r, m) } else grammarItems(body).map { (k, l, m) -> listOf(k, l, "", m) }
            var hits = 0
            for ((key, label, reading, meaning) in items) {
                for (m in looseRegex(key).findAll(text)) {
                    val h = Highlight(m.range.first, m.range.last + 1, if (vocab) "vocab" else "grammar", label, reading, meaning)
                    if (free(h.start, h.end)) { found += h; hits++; break }
                    val outer = if (vocab) found.find { it.type == "grammar" && it.start <= h.start && h.end <= it.end } else null
                    if (outer != null) { outer.inner += h; hits++; break }
                }
            }
            if (items.isNotEmpty() && hits == items.size) used += i
        }
        return found.sortedBy { it.start } to used
    }
}

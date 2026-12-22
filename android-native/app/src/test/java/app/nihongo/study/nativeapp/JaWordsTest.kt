package app.nihongo.study.nativeapp

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class JaWordsTest {
    private val lookup = JaWords.buildLookup(listOf(
        Entry("日本語", "にほんご", "tiếng Nhật", true),
        Entry("行く", "いく", "đi", true),
        Entry("", "はし", "đũa", true), Entry("", "はし", "cây cầu", true),
        Entry("", "パン", "bánh mì", true),
    ))
    private fun t(s: String, p: String = "名詞", b: String = s, r: String? = null) = JaToken(s, b, p, r)

    @Test fun joinsSplitWordsAndKeepsParticlesPlain() {
        val spans = JaWords.wordSpans(listOf(t("日本"), t("語"), t("を", "助詞"), t("行き", "動詞", "行く"), t("ます", "助動詞")), lookup)
        assertEquals(listOf("日本語", "を", "行き", "ます"), spans.map { it.t })
        assertEquals("tiếng Nhật", spans[0].hit?.meaning)
        assertNull(spans[1].hit)
        assertEquals("đi", spans[2].hit?.meaning)
        assertEquals(4, spans[2].hit?.at) // char offset in the text
    }

    @Test fun homographTakesTheMeaningTheTranslationUses() {
        assertEquals("cây cầu", JaWords.wordSpans(listOf(t("はし")), lookup, "Tôi đi qua cầu").single().hit?.meaning)
        assertEquals(listOf("đũa", "cây cầu"), JaWords.unresolvedAlts(JaWords.wordSpans(listOf(t("はし")), lookup).single().hit!!.meaning))
    }

    @Test fun katakanaWordAndSentenceAt() {
        assertEquals("bánh mì", lookup("パン", false)?.meaning)
        assertEquals("二つ目。", JaWords.sentenceAt("一つ目。二つ目。", 5))
    }
}

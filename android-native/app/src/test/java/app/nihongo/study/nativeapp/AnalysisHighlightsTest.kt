package app.nihongo.study.nativeapp

import org.junit.Assert.assertEquals
import org.junit.Test

class AnalysisHighlightsTest {
    @Test fun vocabGrammarAndChunks() {
        val text = "ランチの 時間です。もうすぐ 会議が 始まる ところです。"
        val (hl, used) = AnalysisHighlights.of(text, listOf(
            "Từ vựng" to "時間 (じかん): thời gian · 会議 (かいぎ): cuộc họp",
            "Ngữ pháp" to "N の 時間: giờ dành cho N. V る ところです: sắp làm V.",
            "Ghi chú" to "Câu nói lịch sự.",
        ))
        assertEquals(listOf("grammar", "vocab", "grammar"), hl.map { it.type })
        assertEquals("の 時間", text.substring(hl[0].start, hl[0].end))
        assertEquals("時間", hl[0].inner.single().label) // the word inside the grammar match
        assertEquals("る ところです", text.substring(hl[2].start, hl[2].end))
        assertEquals(setOf(0, 1), used)
    }

    @Test fun chunkTitleMatchesIgnoringSpacesAndCommas() {
        val (hl, used) = AnalysisHighlights.of("毎日、3時に 起きます。", listOf("毎日3時に" to "mỗi ngày lúc 3 giờ"))
        assertEquals("chunk", hl.single().type)
        assertEquals(0 to 6, hl.single().start to hl.single().end)
        assertEquals(setOf(0), used)
    }
}

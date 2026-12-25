package app.nihongo.study.nativeapp

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** Lý thuyết's Tiếp tục card: back to the Từ vựng deck when that was studied last, else the grammar lesson. */
class TheoryResumeTest {
    private val lessons = listOf(
        TangoLesson("n5_t1", "N5", "Phần 1", "Sec 1: 時間 · x"),
        TangoLesson("n4_t1", "N4", "Phần 1", "Sec 1: 家族"),
        TangoLesson("n4_t2", "N4", "Phần 1", "Sec 2: 学校"),
    )

    @Test fun vocabLastResumesItsLessonAndMode() {
        assertEquals(VocabResume("N4", "Sec 2: 学校", "Trắc nghiệm", true),
            vocabResume("vocab", "N4", "quiz", { if (it == "N4") "n4_t2" else null }, lessons))
        assertEquals(VocabResume("N4", "Sec 1: 家族", "Lật thẻ", false), vocabResume("vocab", "N4", null, { null }, lessons))
        // Nothing saved yet: TangoDeck's own defaults (first level, its first lesson).
        assertEquals("Sec 1: 時間", vocabResume("vocab", null, "list", { null }, lessons)?.lesson)
    }

    @Test fun grammarLastOrNothingKeepsTheGrammarCard() {
        assertNull(vocabResume("grammar", "N4", "quiz", { "n4_t2" }, lessons))
        assertNull(vocabResume(null, "N4", "quiz", { "n4_t2" }, lessons))
        assertNull(vocabResume("vocab", "N4", "quiz", { "n4_t2" }, emptyList()))
    }
}

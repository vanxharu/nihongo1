package app.nihongo.study.nativeapp

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class DialogueTest {
    @Test fun splitsTurnsLikeTheWeb() {
        val t = Speech.dialogueTurns("男：明日、映画に行きませんか。\n女：いいですね。何時ですか。\n男：三時はどうですか。")!!
        assertEquals(listOf("男", "女", "男"), t.map { it.first })
        assertEquals("いいですね。何時ですか。", t[1].second)
        assertEquals(listOf(true, false, true), Speech.dialogueVoices(t.map { it.first }))
    }

    @Test fun sameLineTurnsAndQuotes() {
        val t = Speech.dialogueTurns("A「やまださんですか。」 B「ええ、そうです。」")!!
        assertEquals(listOf("A" to "やまださんですか。", "B" to "ええ、そうです。"), t)
    }

    @Test fun leadSentenceAndUnknownNames() {
        val t = Speech.dialogueTurns("会社で話しています。\nリン：おはようございます。\nキム：おはよう。")!!
        assertEquals(listOf("", "リン", "キム"), t.map { it.first })
        val v = Speech.dialogueVoices(t.map { it.first })
        assert(v[1] != v[2])
    }

    @Test fun notADialogue() {
        assertNull(Speech.dialogueTurns("毎日へ行きます。"))
        assertNull(Speech.dialogueTurns("例：たべる"))
        assertNull(Speech.dialogueTurns("男：はい。"))
    }
}

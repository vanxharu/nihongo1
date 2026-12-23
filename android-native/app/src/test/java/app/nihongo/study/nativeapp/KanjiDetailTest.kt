package app.nihongo.study.nativeapp

import org.junit.Assert.assertEquals
import org.junit.Test
import java.io.File

class KanjiDetailTest {
    private val table = KanjiLocal.parse(File("src/main/assets/data/kanji-local.json").readText())
    private fun w(id: String, t: String, level: String) = Word(id, t, "", "n", level, "", "", emptyList(), emptyList(), null)

    // Values from the web getLocalKanjiDetails / getKanjiCategory (generated with tsx).
    @Test fun localDetails() {
        assertEquals(KanjiLocalInfo("HỘI", "Gặp gỡ, hội họp, công ty", "カイ, エ", "あ.う, あ.わせる", "人 (Nhân)", 6, table.getValue("会").catEmoji, table.getValue("会").catName), KanjiLocal.get(table, "会"))
        assertEquals("THỰC", KanjiLocal.get(table, "食").hanViet)
        assertEquals("Khác / Bổ trợ", KanjiLocal.get(table, "食").catName)
        assertEquals(KanjiLocalInfo("𠀋", "chữ Hán", "—", "—", "Chưa rõ", 0, "💮", "Khác / Bổ trợ"), KanjiLocal.get(table, "𠀋"))
    }

    @Test fun familyGroups() {
        val all = listOf(w("1", "会う", "N5"), w("2", "会話", "N4"), w("3", "会議", "N3"), w("4", "会社員", "N2"), w("5", "機会", "N1"),
            w("6", "学校", "N5"), w("7", "大会", "N2"))
        val g = KanjiLocal.family(all, "会")
        assertEquals(listOf("Sơ cấp / JLPT N5-N4", "Trung cấp / JLPT N3", "Kinh tế / Công ty"), g.map { it.first })
        assertEquals(listOf("1", "2"), g[0].second.map { it.id })
        // Every N2/N1 word with 会 is in the business group (the web's regex includes 会 itself).
        assertEquals(listOf("4", "5", "7"), g[2].second.map { it.id })
        assertEquals(emptyList<Pair<String, List<Word>>>(), KanjiLocal.family(all, "猫"))
    }
}

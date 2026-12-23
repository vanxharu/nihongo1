package app.nihongo.study.nativeapp

import kotlinx.serialization.json.JsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

class TranslateTest {
    private val biz = parseBusiness(File("src/main/assets/data/business.json").readText())
    private fun w(id: String, level: String) = Word(id, "猫", "ねこ", "mèo", level, "猫がいる。", "Có con mèo.", emptyList(), emptyList(), null)

    @Test fun businessDeck() {
        assertTrue(biz.size > 50)
        assertTrue(biz.all { it.level == "BIZ" && it.example.isNotEmpty() && it.exampleVi.isNotEmpty() })
        assertEquals(biz.size, SentenceSrs.queue(biz, JsonObject(emptyMap()), "BIZ").size)
    }

    @Test fun n2UsesN3Sentences() {
        val deck = listOf(w("a", "N3"), w("b", "N5"))
        assertEquals(listOf("a"), SentenceSrs.queue(deck, JsonObject(emptyMap()), "N2").map { it.wordId })
        assertEquals(listOf("a"), SentenceSrs.queue(deck, JsonObject(emptyMap()), "N1").map { it.wordId })
    }
}

class ChatArchiveTest {
    private fun m(sender: String) = JsonObject(mapOf("sender" to kotlinx.serialization.json.JsonPrimitive(sender), "text" to kotlinx.serialization.json.JsonPrimitive("x")))

    @Test fun keepsOnlyRealTalksNewestFirstUpTo20() {
        assertEquals(emptyList<JsonObject>(), archiveThread(emptyList(), "poko", "N4", listOf(m("ai"))))
        var a = emptyList<JsonObject>()
        repeat(25) { a = archiveThread(a, "poko", "N4", listOf(m("ai"), m("user")), now = it.toLong()) }
        assertEquals(20, a.size)
        assertEquals("24", a.first().str("id"))
    }
}

class WordOfDayTest {
    private val all = kotlinx.serialization.json.Json.parseToJsonElement(File("../../android/overlay/app/src/main/assets/words.json").readText())
        .let { it as kotlinx.serialization.json.JsonArray }.map { Words.parse(it as kotlinx.serialization.json.JsonArray) }

    // Ids computed with the web's pickWordOfDay on the same days.
    @Test fun sameWordAsTheWeb() {
        assertEquals("tango_n4_248", pickWordOfDay(all.filter { it.level == "N4" }, "2026-12-22")?.id)
        assertEquals("tango_n4_249", pickWordOfDay(all.filter { it.level == "N4" }, "2026-12-23")?.id)
        assertEquals("tango_n5_936", pickWordOfDay(all.filter { it.level == "N5" }, "2026-12-22")?.id)
    }
}

class ExamSrsTest {
    private fun q(id: String) = ExamQ(id, "?", "", listOf("a", "b"), 0, "bunpou", "", emptyList(), null, "", null, "", "", null)
    private val exam = Exam("e1", "Đề 1", "N4", "mock_daily", 30, listOf(q("1"), q("2")))

    @Test fun wrongAnswersComeBackAndLeaveAfterFourRights() {
        val day = 86_400_000L
        val base = System.currentTimeMillis() // Srs dates its schedule from the real clock
        var m = ExamSrs.update(JsonObject(emptyMap()), exam, exam.questions, mapOf("1" to 1, "2" to 0), now = base)
        assertEquals(setOf("e1|1"), m.keys)
        assertEquals(null, ExamSrs.due(m, listOf(exam), "N4", now = base))
        val review = ExamSrs.due(m, listOf(exam), "N4", now = base + 400 * day)!!
        assertEquals(listOf("e1|1"), review.questions.map { it.id })
        var t = base + 400 * day
        repeat(4) { m = ExamSrs.update(m, review, review.questions, mapOf("e1|1" to 0), now = t); t += 400 * day }
        assertTrue(m.isEmpty())
    }

    @Test fun blanksAreNotWrong() {
        assertTrue(ExamSrs.update(JsonObject(emptyMap()), exam, exam.questions, emptyMap()).isEmpty())
    }
}

class LeaderboardRewardTest {
    @org.junit.Test fun webTexts() {
        val r = kotlinx.serialization.json.Json.parseToJsonElement("""{"kind":"week","period":"2026-W50","rank":1,"frame":"frame_week_1"}""") as kotlinx.serialization.json.JsonObject
        val (t, b) = rewardText(r)
        org.junit.Assert.assertEquals("Chúc mừng! Bạn đạt hạng 1 tuần 2026-W50.", t)
        org.junit.Assert.assertEquals("Bạn nhận khung avatar Quán quân tuần và huy hiệu 🥇 Quán quân tuần 50/2026 (xem ở trang Cá nhân).", b)
        org.junit.Assert.assertEquals("còn 1 ngày 2 giờ", countdown("2026-01-02T02:00:00.000Z", Srs.parseIso("2026-01-01T00:00:00.000Z")!!))
        org.junit.Assert.assertEquals("đang chốt kết quả", countdown("2026-01-01T00:00:00.000Z", Srs.parseIso("2026-01-01T00:00:01.000Z")!!))
    }
}

class LevelInfoTest {
    @org.junit.Test fun matchesWebXpSystem() {
        org.junit.Assert.assertEquals(LevelInfo(1, "🌱 Tập Sự Tiếng Nhật", 100, 0), levelInfo(0))
        org.junit.Assert.assertEquals(6, levelInfo(1563).level)
        org.junit.Assert.assertEquals(2100, levelInfo(1563).next) // 50*6*6+50*6
        org.junit.Assert.assertEquals("📘 Học Viên Chuyên Cần", levelInfo(1563).title)
        org.junit.Assert.assertEquals("🥈 Á quân tháng 12/2026", rewardBadgeLabel(kotlinx.serialization.json.Json.parseToJsonElement("""{"kind":"month","period":"2026-12","rank":2}""") as kotlinx.serialization.json.JsonObject))
        val pcm = Sfx.notes(listOf(Triple(440.0, 0.0, 0.075), Triple(349.23, 0.11, 0.065)), listOf(0.18, 0.22))
        org.junit.Assert.assertEquals((0.33 * 22050).toInt() + 1, pcm.size)
    }
}

class ShadowingDictationTest {
    @org.junit.Test fun likeWeb() {
        org.junit.Assert.assertEquals("こーひーをのみます", normalizeDictation("[音楽] コーヒーを、飲みます。".replace("飲", "の")))
        org.junit.Assert.assertEquals(normalizeDictation("ＡＢＣ　です！"), "abcです")
        val t = "今日は、いい天気ですね。"
        org.junit.Assert.assertEquals(normalizeDictation(t), normalizeDictation(dictationChunks(t).joinToString("")))
        org.junit.Assert.assertNotEquals(listOf(0, 1), shuffledChunkIds(2, java.util.Random(1)))
        org.junit.Assert.assertEquals(setOf(0, 1, 2, 3), shuffledChunkIds(4).toSet())
        org.junit.Assert.assertEquals("12", jsNum(12.0)); org.junit.Assert.assertEquals("12.5", jsNum(12.5))
    }
}

class ShopTest {
    @org.junit.Test fun pricesLikeWeb() {
        org.junit.Assert.assertEquals(29, itemYen(SHOP_ITEMS.first { it.id == "streak_freeze" }, 170.0)) // 5000/170 = 29.4
        org.junit.Assert.assertEquals(null, itemYen(SHOP_ITEMS.first { it.id == "hint" }, 170.0))
        org.junit.Assert.assertEquals(1, itemYen(ShopItem("x", "x", null, 10, "frame", ""), 170.0))
        org.junit.Assert.assertEquals(26, SHOP_ITEMS.size)
    }
}

class ParseIsoTest {
    @org.junit.Test fun likeJsDate() {
        val t = 1766361600000L // 2025-12-22T00:00:00.000Z
        org.junit.Assert.assertEquals(t, Srs.parseIso("2025-12-22T00:00:00.000Z"))
        org.junit.Assert.assertEquals(t, Srs.parseIso("2025-12-22T00:00:00Z"))
        org.junit.Assert.assertEquals(t, Srs.parseIso("2025-12-22T07:00:00+07:00"))
        org.junit.Assert.assertEquals(t, Srs.parseIso("2025-12-22"))
        org.junit.Assert.assertEquals(null, Srs.parseIso("hôm qua"))
        org.junit.Assert.assertTrue(Srs.isDue(kotlinx.serialization.json.JsonObject(mapOf("nextReviewDate" to kotlinx.serialization.json.JsonPrimitive("2025-12-22T00:00:00Z"))), t))
    }
}

class SpeechCleanTest {
    @org.junit.Test fun cleansLikeWeb() {
        org.junit.Assert.assertEquals("学生", Speech.cleanForSpeech("学生(がくせい)"))
        org.junit.Assert.assertEquals("こんにちは", Speech.cleanForSpeech("A：「こんにちは」"))
        org.junit.Assert.assertEquals("ひっこし", Speech.cleanForSpeech("ひっこし〈する〉"))
        org.junit.Assert.assertEquals("漢字", Speech.cleanForSpeech("<ruby>漢字<rt>かんじ</rt></ruby>"))
        org.junit.Assert.assertEquals("いく", Speech.cleanForSpeech("～いく"))
    }
}

class MoneyTest {
    @org.junit.Test fun formatsLikeWeb() {
        org.junit.Assert.assertEquals("17.000 ₫", Money.format(100, true, 170.0))
        org.junit.Assert.assertEquals("1.700 ₫", Money.format(10, true, 170.37))
        org.junit.Assert.assertEquals("¥1,234", Money.format(1234, false))
    }
}

class NotebookQuizTest {
    private fun w(id: String, m: String) = kotlinx.serialization.json.JsonObject(mapOf("id" to kotlinx.serialization.json.JsonPrimitive(id), "kanji" to kotlinx.serialization.json.JsonPrimitive("k$id"), "meaning" to kotlinx.serialization.json.JsonPrimitive(m)))
    @org.junit.Test fun quizLikeWeb() {
        org.junit.Assert.assertTrue(notebookQuiz(listOf(w("1", "a"))).isEmpty())
        val words = (1..20).map { w("$it", "m$it") } + w("21", "m1")
        val qs = notebookQuiz(words)
        org.junit.Assert.assertEquals(15, qs.size)
        qs.forEach { (t, o) -> org.junit.Assert.assertEquals(1, o.count { it == t.str("meaning") }); org.junit.Assert.assertEquals(4, o.size) }
    }
}

class VipAmountTest {
    @org.junit.Test fun likeWeb() {
        org.junit.Assert.assertTrue(validVipAmount(99_000, 99_000))
        org.junit.Assert.assertTrue(validVipAmount(150_000, 99_000))
        org.junit.Assert.assertFalse(validVipAmount(98_000, 99_000))
        org.junit.Assert.assertFalse(validVipAmount(99_500, 99_000))
        org.junit.Assert.assertFalse(validVipAmount(10_001_000, 99_000))
    }
}

class AnalysisKeyTest {
    // Same as node: createHash('sha256').update('vocab\n学生').digest('hex').slice(0, 40)
    @org.junit.Test fun matchesServer() = org.junit.Assert.assertEquals(KEY, analysisKey("vocab", " 学生 "))
    private companion object { const val KEY = "65278e6b0279533e51a990fd46fd21a42b84066c" }
}

class FuriganaHtmlTest {
    @org.junit.Test fun parsesKuroshiro() {
        val r = parseFuriganaHtml("<ruby>今日<rp>(</rp><rt>きょう</rt><rp>)</rp></ruby>は<ruby>学校<rp>(</rp><rt>がっこう</rt><rp>)</rp></ruby>へ<ruby>行<rp>(</rp><rt>い</rt><rp>)</rp></ruby>きます。")
        org.junit.Assert.assertEquals(listOf(Ruby("今日", "きょう"), Ruby("は", null), Ruby("学校", "がっこう"), Ruby("へ", null), Ruby("行", "い"), Ruby("きます。", null)), r)
    }
}

class BadgeFmtTest {
    @org.junit.Test fun fmt() {
        org.junit.Assert.assertEquals(listOf("7", "1K", "2.5K", "1M"), listOf(7, 1000, 2500, 1_000_000).map(::badgeFmt))
    }
}

class PaperTest {
    private val papers = parsePapers(kotlinx.serialization.json.Json.parseToJsonElement(java.io.File("src/main/assets/data/n4PaperExams.json").readText()))
    private val p2010 = papers.first { it.id == "n4-paper-2010" }

    @org.junit.Test fun filterAndOrder() {
        org.junit.Assert.assertEquals(13, filterPapers(papers, "ALL", "ALL", "").size)
        org.junit.Assert.assertTrue(filterPapers(papers, "N3", "ALL", "").isEmpty())
        org.junit.Assert.assertEquals(listOf("n4-paper-ld-01"), filterPapers(papers, "N4", "mock_daily", "").map { it.id })
        org.junit.Assert.assertEquals("n4-paper-ld-01", filterPapers(papers, "ALL", "ALL", "").last().id) // practice after past papers
        org.junit.Assert.assertEquals(listOf("n4-paper-2018"), filterPapers(papers, "ALL", "ALL", "2018 đề gốc").map { it.id })
    }

    @org.junit.Test fun minutesAndGrade() {
        org.junit.Assert.assertEquals(125, paperMinutes(p2010, "ALL"))
        org.junit.Assert.assertEquals(30, paperMinutes(p2010, "moji-goi"))
        val qs = paperQuestions(p2010)
        val g = gradePaper(p2010, mapOf(qs[0].id to qs[0].correctOption, qs[1].id to (qs[1].correctOption % 4) + 1, qs[2].id to 9))
        org.junit.Assert.assertEquals(listOf(1, 2, 1, qs.size - 2), listOf(g.correct, g.answered, g.wrong, g.unanswered))
    }

    @org.junit.Test fun attemptRoundTripDropsBadValues() {
        val qs = paperQuestions(p2010, "bunpou")
        val a = newAttempt(p2010, "bunpou").copy(answers = mapOf(qs[0].id to 2), hinted = mapOf(qs[0].id to listOf(qs[0].correctOption - 1, 0)))
        val back = parseAttempt(p2010, "bunpou", attemptJson(p2010, "bunpou", a).toString())!!
        org.junit.Assert.assertEquals(a.answers, back.answers)
        org.junit.Assert.assertFalse(back.hinted[qs[0].id].orEmpty().contains(qs[0].correctOption - 1))
        org.junit.Assert.assertNull(parseAttempt(p2010, "bunpou", attemptJson(p2010, "bunpou", a).toString().replace(p2010.revision, "old")))
    }

    @org.junit.Test fun hintLeavesRightAndOneWrong() {
        repeat(20) {
            val gone = hintEliminate(4, 2)
            org.junit.Assert.assertEquals(2, gone.size); org.junit.Assert.assertFalse(2 in gone)
        }
        org.junit.Assert.assertTrue(hintEliminate(2, 0).isEmpty())
        org.junit.Assert.assertFalse(canHint(4, listOf(0, 1)))
        org.junit.Assert.assertEquals("credit" to "còn 3 lượt", hintCost(3, 0))
        org.junit.Assert.assertEquals(null to "50 EXP", hintCost(0, 49))
    }

    @org.junit.Test fun historyGroups() {
        val now = 1_766_400_000_000L
        org.junit.Assert.assertTrue(ExamHistory.group(now, now).startsWith("Hôm nay ("))
        org.junit.Assert.assertTrue(ExamHistory.group(now - 86_400_000L, now).startsWith("Hôm qua ("))
        org.junit.Assert.assertTrue(ExamHistory.group(now - 5 * 86_400_000L, now).startsWith("Ngày "))
        org.junit.Assert.assertEquals("Khác", ExamHistory.group(null, now))
    }
}

class ShadowingLibraryTest {
    @Test fun videoIdFromLinks() {
        assertEquals("2Qk4Hq1WqUA", parseVideoId("2Qk4Hq1WqUA"))
        assertEquals("2Qk4Hq1WqUA", parseVideoId("https://www.youtube.com/watch?v=2Qk4Hq1WqUA&t=3"))
        assertEquals("2Qk4Hq1WqUA", parseVideoId("https://youtu.be/2Qk4Hq1WqUA"))
        assertEquals(null, parseVideoId("not a video"))
    }
    @Test fun resumeOnlyMidVideo() {
        assertEquals(0.0, WatchProgress.resumeAt(WatchProgress.Entry(5.0, 600.0, false)), 0.0)
        assertEquals(300.0, WatchProgress.resumeAt(WatchProgress.Entry(300.0, 600.0, false)), 0.0)
        assertEquals(0.0, WatchProgress.resumeAt(WatchProgress.Entry(590.0, 600.0, false)), 0.0)
        assertEquals(0.0, WatchProgress.resumeAt(WatchProgress.Entry(300.0, 600.0, true)), 0.0)
    }
    @Test fun cardReviewDoubles() {
        val c = VideoCards.Card("a", "a", "x", 0, 0, 0)
        val r1 = VideoCards.review(c, true, now = 0); assertEquals(1, r1.interval)
        val r2 = VideoCards.review(r1, true, now = 0); assertEquals(2, r2.interval); assertEquals(2 * 86_400_000L, r2.due)
        assertEquals(1, VideoCards.review(r2, false, now = 0).interval)
    }
    @Test fun analysisFileForThisVideoOnly() {
        val f = kotlinx.serialization.json.Json.parseToJsonElement("""{"version":1,"videoId":"v","sentences":[{"id":"1","text":"こんにちは","analysis":{"translation":"Xin chào","vocabulary":[],"kanji":[],"grammar":[]}},{"id":"2","text":"x","analysis":{"translation":""}}]}""")
        assertEquals(setOf("こんにちは"), parseAnalysisFile(f, "v").keys)
        assertTrue(parseAnalysisFile(f, "other").isEmpty())
    }
}

class GrammarHubTest {
    private val g = Grammar("g1", "N4", 26, "Bài 26", "〜んです", "", "", "", "", listOf("old1"))
    @Test fun lessonByNumberOrName() {
        assertTrue(inLesson(g, "N4", 26))
        assertTrue(inLesson(g.copy(lesson = 0, lessonName = "Bài 3 · x"), "N4", 3))
        assertFalse(inLesson(g.copy(lesson = 0, lessonName = "Bài 30"), "N4", 3))
    }
    @Test fun statusByMergedId() {
        val m = kotlinx.serialization.json.JsonObject(mapOf("old1" to kotlinx.serialization.json.JsonPrimitive(true)))
        assertTrue(grammarDone(grammarStatus(m, g)))
    }
    @Test fun srsToggleOnThenOff() {
        val on = grammarSrsToggle(null, "g1", 0L)
        assertEquals(2, on.int("srsStage")) // web grammarSrsFields: repetitions + 1; assertEquals("learning", on.str("state")); assertFalse(grammarDue(on, 0L)); assertTrue(grammarDue(on, 2L * 86_400_000))
        val off = grammarSrsToggle(on, "g1", 0L)
        assertEquals(0, off.int("srsStage")); assertEquals("new", off.str("state")); assertFalse(grammarDue(off, Long.MAX_VALUE))
    }
}

class PitchAccentTest {
    private val map = kotlinx.serialization.json.Json.parseToJsonElement(File("src/main/assets/data/pitch-accents.json").readText()) as JsonObject
    @Test fun dictionaryTypes() {
        assertEquals(0, Pitch.accent(map, "最近", "さいきん").type)
        assertEquals("Cao đầu (Atamadaka)", Pitch.accent(map, "今度", "こんど").vietnameseName)
        assertEquals(null, Pitch.accent(map, "", "ぽこぽこにほんご").type) // not in the dictionary: no guessed contour
    }
    @Test fun morasAndContour() {
        assertEquals(listOf("きょ", "う"), Pitch.moras("きょう"))
        // nakadaka type 2 on 3 moras: low-HIGH(drop)-low
        assertEquals(listOf(false to false, true to true, false to false), Pitch.pitches("あなた", 2).map { it.second to it.third })
        assertEquals("最近|さいきん", Pitch.key("最近", "サイキン"))
    }
}

class DailyReviewTest {
    private fun w(id: String, ex: String = "例$id。") = Word(id, "語$id", "ご", "nghĩa $id", "N5", ex, "câu $id", emptyList(), emptyList(), null)
    @Test fun dueFirstThenNew() {
        val due = Srs.review(null, true)                         // due in 1 day
        val later = JsonObject(due + ("nextReviewDate" to kotlinx.serialization.json.JsonPrimitive("2999-01-01T00:00:00.000Z")))
        val now = System.currentTimeMillis() + 3L * 86_400_000
        val deck = listOf(w("a"), w("b"), w("c"), w("d"))
        val q = Daily.queue(deck, mapOf("c" to due, "b" to later), 3, now)
        assertEquals(listOf("c", "a", "d"), q.map { it.id })
    }
    @Test fun translateCountOnePerFive() {
        assertEquals(listOf(1, 2, 2, 3, 4, 6), listOf(5, 10, 6, 15, 20, 30).map(Daily::translateCount))
    }
    @Test fun sentencesSkipWordOnlyExamples() {
        val deck = listOf(w("a"), w("b", ex = "語b"), w("c"))
        val s = Daily.sentences(deck, "2026-12-22", 30)
        assertEquals(2, s.size)
        assertTrue(s.none { it.wordId == "b" })
    }
}

class CatalogProgressTest {
    private fun o(vararg kv: Pair<String, String>) = JsonObject(kv.associate { it.first to kotlinx.serialization.json.JsonPrimitive(it.second) })
    @Test fun kanjiAliasesAndLevel() {
        val items = listOf(o("id" to "k_1", "character" to "日", "level" to "N5"), o("id" to "k_2", "character" to "月", "level" to "N5"), o("id" to "k_3", "level" to "N4"))
        val status = mapOf("日" to kotlinx.serialization.json.JsonPrimitive(true))
        assertEquals(Triple(2, 1, 50), catalogProgress(items, status, "N5", "kanji"))
    }
    @Test fun grammarMergedId() {
        val items = listOf(o("id" to "g_9", "grammarId" to "g_1", "level" to "N5"), o("id" to "g_9", "level" to "N5"))
        val status = mapOf("g_1" to JsonObject(mapOf("srsStage" to kotlinx.serialization.json.JsonPrimitive(2))))
        assertEquals(Triple(1, 0, 0), catalogProgress(items, status, "N5", "grammar")) // later duplicate wins, like the web Map
    }
    @Test fun calendarEndsToday() {
        val c = studyCalendar(setOf("2026-12-20"), "2026-12-22", 28)
        assertEquals(28, c.size); assertEquals("2026-12-22", c.last().first); assertTrue(c.single { it.second }.first == "2026-12-20")
    }
}

class XpRulesTest {
    @Test fun streakMultiplier() {
        assertEquals(listOf(10, 11, 13, 14, 15), listOf(0, 3, 7, 14, 30).map { Profile.earnedXp(10, it) })
        assertEquals(1, Profile.earnedXp(0, 0)) // web: at least 1
    }
    @Test fun answerXpByLevelAndCombo() {
        assertEquals(10, Profile.answerXp(1)); assertEquals(12, Profile.answerXp(6)); assertEquals(20, Profile.answerXp(60))
        assertEquals(15, Profile.answerXp(1, 5)); assertEquals(10, Profile.answerXp(1, 6))
    }
    @Test fun streakFromDays() {
        val d = setOf("2026-12-20", "2026-12-21", "2026-12-22")
        assertEquals(3, Profile.computeStreak(d, "2026-12-22"))
        assertEquals(3, Profile.computeStreak(d, "2026-12-23")) // today not studied yet
        assertEquals(0, Profile.computeStreak(d, "2026-12-25"))
    }
}

class PasswordMeterTest {
    @Test fun levels() {
        assertEquals(listOf(0, 1, 1, 2, 4), listOf("", "abc", "abcdefghij", "Abcdef1", "Abcdefgh1!").map(::pwLevel))
    }
}

class DayMathTest {
    @org.junit.Test fun epochDaysAndWeekdays() {
        org.junit.Assert.assertEquals(0L, Profile.epochDay("1970-01-01"))
        org.junit.Assert.assertEquals("2024-02-29", Profile.fromEpochDay(Profile.epochDay("2024-03-01") - 1))
        org.junit.Assert.assertEquals(0, Profile.mondayIndex("2026-12-21")) // a Monday
        org.junit.Assert.assertEquals(6, Profile.mondayIndex("2026-12-27"))
        org.junit.Assert.assertEquals(listOf("2026-12-30" to false, "2026-12-31" to true, "2027-01-01" to true), studyCalendar(setOf("2026-12-31", "2027-01-01"), "2027-01-01", 3))
    }
}

class MaintenanceTest {
    @org.junit.Test fun stateDurationAndWhen() {
        val s = Srs.parseIso("2026-12-22T16:00:00Z")!! // 23:00 VN
        val m = MaintInfo(s, s + 80 * 60_000L, "")
        org.junit.Assert.assertEquals("scheduled", Maint.state(m, s - 1))
        org.junit.Assert.assertEquals("active", Maint.state(m, s))
        org.junit.Assert.assertEquals("off", Maint.state(m, m.endsAt))
        org.junit.Assert.assertEquals("1 giờ 20 phút", Maint.durationText(80 * 60_000L))
        org.junit.Assert.assertEquals("dưới 1 phút", Maint.durationText(0))
        org.junit.Assert.assertEquals("2 ngày 3 giờ", Maint.durationText((51 * 60 + 5) * 60_000L))
        org.junit.Assert.assertEquals("23:00", Maint.vnWhen(s, s - 3_600_000L))
        org.junit.Assert.assertEquals("00:20 ngày 23/12", Maint.vnWhen(m.endsAt, s))
    }
}

class SupportChatTest {
    @org.junit.Test fun mergeKeepsOrderAndDropsDuplicates() {
        val e = kotlinx.serialization.json.Json.parseToJsonElement("""[{"id":"b","from":"admin","text":"chào","at":2000},{"id":"a","from":"user","text":"hi","at":1000}]""")
        val first = Support.parse(e)
        org.junit.Assert.assertEquals("hi", first[1].text)
        val merged = Support.merge(first.take(1), first)
        org.junit.Assert.assertEquals(listOf("a", "b"), merged.map { it.id })
        org.junit.Assert.assertTrue(merged[0].mine)
        org.junit.Assert.assertEquals("07:00", Support.time(1766361600000L)) // 2025-12-22 00:00 UTC
    }
}

class ActivityToastsTest {
    @org.junit.Test fun textsLikeWeb() {
        val e = kotlinx.serialization.json.Json.parseToJsonElement("""{"kind":"level","name":"","level":12}""").obj()!!
        org.junit.Assert.assertEquals("Một học viên vừa lên cấp 12", Activity.text(e))
        val a = kotlinx.serialization.json.Json.parseToJsonElement("""{"by":"Lan***","count":3,"rank":4}""").obj()!!
        org.junit.Assert.assertEquals("Lan*** và 2 người khác vừa vượt mặt bạn trên bảng xếp hạng tuần, bạn đang hạng #4", Activity.overtake(a))
        org.junit.Assert.assertEquals("2 ngày 3:14:05", Activity.countdown(((2 * 86400 + 3 * 3600 + 14 * 60 + 5) * 1000L), 0))
        org.junit.Assert.assertEquals("0:00:00", Activity.countdown(0, 5))
        org.junit.Assert.assertEquals("vừa xong", Activity.ago(1000, 1000))
        org.junit.Assert.assertEquals("2 giờ trước", Activity.ago(0, 2 * 3_600_000L))
    }
}

class WordLinksTest {
    @org.junit.Test fun matchesLikeWeb() {
        org.junit.Assert.assertEquals("verb", WordLinks.wordPos("食べる"))
        org.junit.Assert.assertEquals("iadj", WordLinks.wordPos("高い"))
        val t = "昨日パンを食べました。"
        val r = WordLinks.highlightRange("食べる", "たべる", t)!!
        org.junit.Assert.assertEquals("食べました", t.substring(r.first, r.last + 1))
        // 雨 must not light up inside 雨季.
        org.junit.Assert.assertNull(WordLinks.highlightRange("雨", "あめ", "雨季です"))
        org.junit.Assert.assertEquals(listOf("学", "校"), WordLinks.kanjiChars("学校"))
        org.junit.Assert.assertEquals(listOf("お茶", "茶"), WordLinks.surfaceForms("(お)茶"))
        val d = WordLinks.parse(java.io.File("src/main/assets/data/wordLinks.json").readText())
        org.junit.Assert.assertEquals(10, WordLinks.entryOf(d, "tango_n5_1", 'r').first)
        org.junit.Assert.assertEquals("theory:grammar", pathTarget("/bunpo/47?cap=N4"))
        org.junit.Assert.assertEquals("N4", queryParam("/bunpo/47?cap=N4", "cap"))
        org.junit.Assert.assertEquals("long_n4_05", queryParam("/nghe-chep?x=1&bai=long_n4_05#top", "bai"))
        org.junit.Assert.assertNull(queryParam("/doc-hieu", "bai"))
        deepLink.value = "/doc-hieu?bai=a"
        org.junit.Assert.assertNull(takeDeep("/nghe-chep"))
        org.junit.Assert.assertEquals("/doc-hieu?bai=a", takeDeep("/doc-hieu"))
        org.junit.Assert.assertNull(takeDeep("/doc-hieu"))
    }
}

class ExamPrintTest {
    @org.junit.Test fun pageHasPaperSheetAndKey() {
        val q = ExamQ("q1", "A<b>", "", listOf("x", "y", "z", "w"), 2, "goi", "", emptyList(), null, "", null, "", "問題1", 7)
        val h = ExamPrint.html(Exam("e", "Đề thử", "N4", "", 30, listOf(q)))
        org.junit.Assert.assertTrue(h.contains("A&lt;b&gt;"))
        org.junit.Assert.assertTrue(h.contains("<b class=\"n\">7</b>"))
        org.junit.Assert.assertTrue(h.contains("Phiếu tô đáp án") && h.contains("<p>7:3</p>"))
    }
}

class KaraokeTimingTest {
    @org.junit.Test fun measuredTimingsFromTheWebCaptionFile() {
        val cues = parseCues(kotlinx.serialization.json.Json.parseToJsonElement(java.io.File("../../public/shadowing-captions/7vv2YNmlROc.json").readText()))
        val c = cues.first { it.text == "これからN4の聴解試験を始めます。" }
        org.junit.Assert.assertTrue(c.timings.isNotEmpty())
        // Same per-character fill (percent) as the web's karaokeVisualFill at these times.
        val web = mapOf(4.0 to "0,0,0,0,0,0,0,0", 5.0 to "67,0,0,0,0,0,0,0", 5.1 to "100,50,0,0,0,0,0,0", 5.2 to "100,100,10,0,0,0,0,0",
            5.5 to "100,100,85,0,0,0,0,0", 6.3 to "100,100,100,100,100,59,0,0")
        for ((t, want) in web) org.junit.Assert.assertEquals("t=$t", want, (0..7).joinToString(",") { o -> Math.round(c.fillAt(t, o)!! * 100).toString() })
        // A timing that does not spell the line is dropped (estimated karaoke instead).
        val bad = kotlinx.serialization.json.Json.parseToJsonElement("""[{"text":"あ","textStart":0,"textEnd":1,"start":0,"end":0}]""")
        org.junit.Assert.assertTrue(parseTimings("あい", 0.0, 1.0, bad).isEmpty())
    }
}

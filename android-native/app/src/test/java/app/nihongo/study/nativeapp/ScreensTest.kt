package app.nihongo.study.nativeapp

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.background
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import app.cash.paparazzi.DeviceConfig
import app.cash.paparazzi.Paparazzi
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Rule
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.ui.unit.dp

/** Screenshots on the JVM: ./gradlew recordPaparazziDebug (images in app/src/test/snapshots). */
class ScreensTest {
    @get:Rule val paparazzi = Paparazzi(deviceConfig = DeviceConfig.PIXEL_6, theme = "android:Theme.Material.Light.NoActionBar")

    private fun asset(name: String) = File("src/main/assets/$name").takeIf { it.exists() }
        ?: File("../../android/overlay/app/src/main/assets/$name")
    private fun json(name: String) = Json.parseToJsonElement(asset(name).readText())
    private val words by lazy { json("words.json").jsonArray.take(40).map { Words.parse(it.jsonArray) } }

    @Composable
    private fun App(content: @Composable () -> Unit) {
        val context = LocalContext.current
        val api = Api(context, Session(context))
        CompositionLocalProvider(LocalApi provides api, LocalSpeech provides Speech(context), LocalProfile provides Profile(context, api)) {
            PokoTheme(content)
        }
    }

    @Test fun login() = paparazzi.snapshot { PokoTheme { LoginScreen(Session(LocalContext.current)) {} } }
    @Test fun home() = paparazzi.snapshot { App { HomeScreen(Session(LocalContext.current), Speech(LocalContext.current), Modifier, {}, {}) } }
    private fun streakAt(n: Int, ms: Int) = paparazzi.snapshot { PokoTheme { StreakScreen(n, setOf("2026-12-21", "2026-12-22", "2026-12-23"), "2026-12-23", ms) {} } }
    @Test fun streakIgnite() = streakAt(12, 1150)
    @Test fun streakDone() = streakAt(12, 3400)
    @Test fun streakMilestone() = streakAt(30, 3600)
    private fun lessonAt(d: Reward.LessonDone) = paparazzi.snapshot { PokoTheme { LessonScreen(d, 3600) {} } }
    @Test fun lessonDone() = lessonAt(Reward.LessonDone("Sec 1: 時間 (Thời gian) · Phần 1: 私たちの毎日", 34, 28, 6, 11, 272, 50))
    @Test fun lessonPerfect() = lessonAt(Reward.LessonDone("Ôn tập SRS", 12, 12, 0, 12, 65, 0))
    @Test fun streakHundred() = streakAt(100, 4000)
    @Test fun lessonGood() = lessonAt(Reward.LessonDone("Bài 3", 10, 9, 1, 7, 120, 30))
    private fun levelAt(l: Reward.LevelUp, ms: Int = 3400) = paparazzi.snapshot { PokoTheme { LevelScreen(l, ms) {} } }
    @Test fun levelUpJump() = levelAt(Reward.LevelUp(5, 6, 120), 700)
    @Test fun levelUp() = levelAt(Reward.LevelUp(5, 6, 120))
    @Test fun levelUpNewTitle() = levelAt(Reward.LevelUp(35, 36, 720))
    @Test fun welcomeNew() = paparazzi.snapshot { PokoTheme { WelcomeScreen(Welcome.New("Văn"), 3000) {} } }
    @Test fun welcomeBack() = paparazzi.snapshot { PokoTheme { WelcomeScreen(Welcome.Back(3, 12), 3000) {} } }
    @Test fun lessonRunCountsFirstTries() {
        val run = LessonRun(0)
        listOf(0 to true, 1 to true, 2 to false, 2 to true, 3 to true).forEach { (card, ok) -> run.answer(card, ok) }
        run.leave(5_000); run.leave(3_600_000)
        org.junit.Assert.assertEquals(Reward.LessonDone("a", 4, 3, 1, 2, 65, 0), run.done("a", 4, 0))
    }
    @Test fun homeBlocks() {
        val h = json("data/home.json") as JsonObject
        val post = Json.parseToJsonElement("""{"id":"a","title":"Ra mắt app Android mới","body":"Chào cả nhà!\n\n- **Nhanh hơn** gấp đôi\n- Học offline\n\nTải tại https://nihongojlpt.vercel.app","kicker":"TÍNH NĂNG MỚI","tone":"red","pinned":true,"createdAt":0,"reactions":{"like":12,"love":3},"myReaction":"love","commentCount":2,"linkUrl":"/tango","linkLabel":"Học ngay"}""").jsonObject
        paparazzi.snapshot { App { androidx.compose.foundation.layout.Column(Modifier.padding(16.dp), verticalArrangement = androidx.compose.foundation.layout.Arrangement.spacedBy(12.dp)) {
            DailyQuiz(h["quiz"]!!.jsonArray.map { it.jsonObject })
            DailyKotowaza(h["kotowaza"]!!.jsonArray.map { it.jsonObject }, Speech(LocalContext.current))
            AnnouncementPost(post, true, {}, null, {}) {}
            UpdateLog(h["changelog"]!!.jsonArray.map { it.jsonObject }.take(3)) {}
        } } }
    }
    @Test fun grammarPractice() = paparazzi.snapshot { App {
        GrammarPractice(Grammar("local_N5_1_0", "N5", 1, "Bài 1", "N1 は N2 です", "N1 là N2", "", "", ""), Modifier)
    } }
    @Test fun grammarPracticeItems() {
        val g = Grammar("local_N5_1_0", "N5", 1, "Bài 1", "N1 は N2 です", "N1 là N2", "", "", "")
        val set = (json("data/grammar-practice.json") as JsonObject).values.first { (it as JsonObject)["ord"]?.jsonArray?.isNotEmpty() == true } as JsonObject
        paparazzi.snapshot { App { androidx.compose.foundation.layout.Column(Modifier.padding(12.dp), verticalArrangement = androidx.compose.foundation.layout.Arrangement.spacedBy(12.dp)) {
            TranslateItem(g, 1, set["v2j"]!!.jsonArray[0].jsonObject, toJa = true, furigana = false)
            OrderItem(g, 1, set["ord"]!!.jsonArray[0].jsonObject)
        } } }
    }
    @Test fun more() = paparazzi.snapshot { App { MenuScreen(Modifier, {}, {}) } }
    @Test fun vocabList() = paparazzi.snapshot { App { WordDeck(words, listOf("N5", "N4", "N3"), { it }, Speech(LocalContext.current), Modifier) } }

    @Test fun vipPricing() {
        val plans = Json.parseToJsonElement("""[{"id":"month","label":"1 tháng","priceVnd":49000,"days":30},{"id":"half","label":"6 tháng","priceVnd":239000,"days":182},
            {"id":"year","label":"1 năm","priceVnd":399000,"days":365},{"id":"lifetime","label":"Trọn đời","priceVnd":999000,"days":"lifetime"}]""").jsonArray.map { it as JsonObject }
        paparazzi.snapshot { App { Column(Modifier.padding(16.dp)) { VipPricing(plans, { (it.int("priceVnd") ?: 0) * 9 / 10 }, false, false, false,
            "Mã TET: Giảm 10%", null, { false }, null, {}, {}) } } }
    }
    @Test fun dailyReview() = paparazzi.snapshot { App { Column(Modifier.padding(16.dp)) { DailyReview(); WordOfDay() } } }
    @Test fun progressParts() = paparazzi.snapshot { App { val p = LocalProfile.current; Column(Modifier.padding(16.dp)) { ProgressSkills(p); StudyRhythm(p) } } }
    @Test fun signupSteps() = paparazzi.snapshot { PokoTheme { Column(Modifier.padding(16.dp)) { SignupSteps({ _, _, _, _ -> "" }) {} } } }
    @Test fun confirmModal() = paparazzi.snapshot { PokoTheme { ConfirmModal("Bạn có chắc chắn muốn đăng xuất tài khoản của mình? Bạn có thể đăng nhập lại bất cứ lúc nào.", {}, {}, "Đăng xuất tài khoản?", "Đăng xuất", "Ở lại") } }
    @Test fun avatarCropper() {
        // A wide picture, left half red: dragged fully right, the 192 px crop starts on red.
        val src = android.graphics.Bitmap.createBitmap(400, 200, android.graphics.Bitmap.Config.ARGB_8888).apply {
            android.graphics.Canvas(this).apply { drawColor(android.graphics.Color.BLUE); drawRect(0f, 0f, 200f, 200f, android.graphics.Paint().apply { color = android.graphics.Color.RED }) }
        }
        val data = cropAvatar(src, 1f, 120f, 0f)
        assertTrue(data.startsWith("data:image/jpeg;base64,"))
        val bytes = android.util.Base64.decode(data.substringAfter(','), 0)
        val out = android.graphics.BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
        assertEquals(192, out.width); assertEquals(192, out.height)
        assertTrue(android.graphics.Color.red(out.getPixel(10, 96)) > 200)
        paparazzi.snapshot { PokoTheme { AvatarCropper(src, {}, {}) } }
    }
    @Test fun theoryHub() {
        val all = parseGrammars(json("data/grammars.json")); val themes = json("data/grammar-themes.json") as JsonObject
        val theme: (String, Int) -> String = { l, n -> (themes[l] as JsonObject)[n.toString()]?.jsonPrimitive?.content ?: "Bài $n" }
        paparazzi.snapshot { App { TheoryHub("N5", all, emptyList(), theme, Modifier, {}, {}, {}) } }
    }
    @Test fun grammarLesson() {
        val all = parseGrammars(json("data/grammars.json")); val themes = json("data/grammar-themes.json") as JsonObject
        val theme: (String, Int) -> String = { l, n -> (themes[l] as JsonObject)[n.toString()]?.jsonPrimitive?.content ?: "Bài $n" }
        paparazzi.snapshot { App { GrammarLesson("N5", 1, theme, all.filter { inLesson(it, "N5", 1) }, emptyList(), true, {}, Modifier, {}, {}, {}, {}) } }
    }
    @Test fun grammarDetail() {
        val g = Grammar("g_88", "N4", 26, "Bài 26", "[Thể thông thường] + んです", "Giải thích, hỏi lý do", "", "昨日は熱があったんです。", "Hôm qua tôi bị sốt.")
        val ai = json("data/grammar-ai.json") as JsonObject
        paparazzi.snapshot { App { GrammarDetail(g, ai["g_88"] as JsonObject, Modifier) } }
    }

    @Test fun examTimed() {
        val exam = parseExams(json("data/exams.json")).first()
        paparazzi.snapshot { App { ExamPlayer(exam, "moji-goi", true, Modifier, resume = Json.parseToJsonElement("""{"answers":{"${exam.questions[0].id}":1},"index":0}""") as JsonObject) {} } }
    }
    @Test fun examListening() {
        val exam = parseExams(json("data/exams.json")).first { e -> e.questions.any { it.section == "choukai" } }
        paparazzi.snapshot { App { ExamPlayer(exam, "choukai", false, Modifier) {} } }
    }
    @Test fun examResults() {
        val exam = parseExams(json("data/exams.json")).first()
        val answers = exam.questions.take(20).associate { it.id to if (it.id.hashCode() % 3 == 0) (it.correct + 1) % it.options.size else it.correct }
        paparazzi.snapshot { App { Results(exam, exam.questions, answers, Modifier, {}, {}, true, "ALL") {} } }
    }
    @Test fun announcementPopup() {
        val post = Json.parseToJsonElement("""{"id":"a1","title":"Ra mắt Đề thi thử N4 mới","body":"Chào bạn,\n\nPoko vừa thêm **13 đề N4** theo năm.\n\n- Làm từng câu có giờ\n- Có lời giải","kicker":"MỚI","tone":"red","pose":"yatta","linkUrl":"/jlpt","linkLabel":"Làm đề ngay","createdAt":"0","reactions":{"like":12,"haha":3},"commentCount":3}""") as JsonObject
        paparazzi.snapshot { App { PopupLetter(post, {}, {}, {}) } }
    }
    @Test fun maintenance() {
        val s = Srs.parseIso("2026-12-22T16:00:00Z")!!
        paparazzi.snapshot { App { MaintenanceScreen(MaintInfo(s, s + 80 * 60_000L, "Nâng cấp máy chủ đề thi."), s + 30 * 60_000L) {} } }
    }
    @Test fun quizAnswered() {
        val deck = listOf(Word("a", "学校", "がっこう", "trường học", "N5", "学校へ行きます。", "Tôi đi đến trường.", listOf(Ruby("学校", "がっこう")), listOf(Ruby("学校", "がっこう"), Ruby("へ行きます。", "")), null, hanViet = "học hiệu"),
            Word("b", "会話", "かいわ", "hội thoại", "N4", "", "", emptyList(), emptyList(), null), Word("c", "会議", "かいぎ", "cuộc họp", "N3", "", "", emptyList(), emptyList(), null),
            Word("d", "会社", "かいしゃ", "công ty", "N2", "", "", emptyList(), emptyList(), null))
        paparazzi.snapshot { App { val c = LocalContext.current
            Quiz(deck[0], deck, ModeSettings(c.getSharedPreferences("q", android.content.Context.MODE_PRIVATE), "quiz"), Speech(c), { _, _ -> }, {}, preset = "công ty") } }
    }
    @Test fun translate() = paparazzi.snapshot { App { TranslateScreen(Modifier) } }
    @Test fun dokkai() {
        val deck = listOf(Word("a", "学校", "がっこう", "trường học", "N5", "毎日学校へ行きます。", "Ngày nào tôi cũng đi học.", emptyList(), listOf(Ruby("毎日", "まいにち"), Ruby("学校", "がっこう"), Ruby("へ", null), Ruby("行", "い"), Ruby("きます。", null)), null),
            Word("b", "会話", "かいわ", "hội thoại", "N4", "", "", emptyList(), emptyList(), null), Word("c", "会議", "かいぎ", "cuộc họp", "N3", "", "", emptyList(), emptyList(), null),
            Word("d", "会社", "かいしゃ", "công ty", "N2", "", "", emptyList(), emptyList(), null))
        paparazzi.snapshot { App { val c = LocalContext.current
            Dokkai(deck[0], deck, ModeSettings(c.getSharedPreferences("d", android.content.Context.MODE_PRIVATE), "dokkai"), Speech(c), { _, _ -> }, {}) } }
    }
    @Test fun wordLinksMap() {
        val d = WordLinks.parse(File("src/main/assets/data/wordLinks.json").readText())
        val w = Word("tango_n5_4", "学校", "がっこう", "trường học", "N5", "", "", listOf(Ruby("学校", "がっこう")), emptyList(), null)
        paparazzi.snapshot { PokoTheme { WordLinksMapCard(w, d, mapOf('k' to 2, 'g' to WordLinks.entryOf(d, w.id, 'g').first, 'r' to WordLinks.entryOf(d, w.id, 'r').first, 'd' to WordLinks.entryOf(d, w.id, 'd').first), {}, {}) {} } }
    }
    @Test fun saveToNotebook() = paparazzi.snapshot { App { SaveToNotebookDialog(mapOf("kanji" to "勉強", "furigana" to "べんきょう", "meaning" to "học tập; sự chăm chỉ", "hanViet" to "miễn cường", "level" to "N5")) {} } }
    @Test fun activityToasts() {
        val now = System.currentTimeMillis()
        paparazzi.snapshot { PokoTheme { Column(Modifier.background(Poko.cream).padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            ToastCard(ActToast("1", now - 3 * 60_000L, "vip", "Minh T*** vừa nâng cấp VIP 1 năm")) {}
            ToastCard(ActToast("2", now, "overtaken", "Lan*** vừa vượt mặt bạn trên bảng xếp hạng tuần, bạn đang hạng #4. Học thêm để giành lại nhé!")) {}
            ToastCard(ActToast("3", now, "sale", percent = 30, until = now + 3 * 3_600_000L)) {}
            ToastCard(ActToast("4", now, "coupon", "Giảm thêm 10%", code = "TET2027", left = 1200, until = now + 2 * 86_400_000L)) {}
        } } }
    }
    @Test fun examList() = paparazzi.snapshot { App { Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        ExamCard("N4", "JLPT N4 Đề thi năm 2023 tháng 12", listOf("Năm 2023", "📄 35 câu")) { ExamAction("Luyện") {} }
        ExamCard("N3", "Đề luyện tập Ngữ pháp N3", listOf("Đề do AI soạn", "📄 20 câu")) { ExamAction("Tiếp tục") {} }
        ExamCard("N4", "Đề N4 năm 2019", listOf("📄 115 câu · 125 phút", "🎧 Có file nghe")) {
            ExamAction("Đề mẫu có giải thích", first = false, height = 40) {}; ExamAction("Làm bài trắc nghiệm", first = false, height = 40) {} }
    } } }
    @Test fun examSubmitConfirm() = paparazzi.snapshot { App { SubmitConfirm(3, 30, {}, {}) } }
    @Test fun examCards() { val exam = parseExams(json("data/exams.json")).first(); paparazzi.snapshot { PokoTheme { ExamCardsDialog(examCards(exam.questions)) {} } } }
    @Test fun examPalette() {
        val qs = parseExams(json("data/exams.json")).first().questions.take(20)
        paparazzi.snapshot { PokoTheme { QuestionPalette(qs, mapOf(qs[0].id to qs[0].correct, qs[1].id to 9), 2, true, {}, {}) {} } }
    }
    @Test fun examReading() {
        val exam = parseExams(json("data/exams.json")).first()
        paparazzi.snapshot { App { ExamPlayer(exam, "dokkai", false, Modifier) {} } }
    }

    @Test fun n4Paper() {
        val paper = parsePapers(json("data/n4PaperExams.json")).first { it.id == "n4-paper-2018" }
        val content = json("data/n4QuestionContent.json") as JsonObject
        paparazzi.snapshot { App { N4PaperBody(paper, "bunpou", null, content, Modifier) {} } }
    }

    @Test fun keigoConfusions() = paparazzi.snapshot { App { KeigoTheory("nham", json("data/keigo.json") as JsonObject, true) } }
    @Test fun keigoVerbs() = paparazzi.snapshot { App { KeigoTheory("bang", json("data/keigo.json") as JsonObject, true) } }

    @Test fun handwriting() = paparazzi.snapshot { App { HandwritingBody(json("data/handwriting.json") as JsonObject, Modifier) } }

    @Test fun shadowingLibrary() {
        val videos = (json("data/shadowing.json") as kotlinx.serialization.json.JsonArray).map { it as JsonObject }
        paparazzi.snapshot { App { ShadowingLibrary(videos, emptyList(), mapOf(videos[0].str("id") to WatchProgress.Entry(600.0, 2112.0, false)), Modifier, { _, _ -> }) { null } } }
    }

    @Test fun dictionary() {
        val r = Json.parseToJsonElement("""{"word":"約束","reading":"やくそく","hanViet":"ƯỚC THÚC","partOfSpeech":"Danh từ","jlpt":"N4",
          "meanings":["Lời hứa","Cuộc hẹn"],"explanation":"Dùng cho cả lời hứa lẫn cuộc hẹn đã định trước.",
          "kanjis":[{"character":"約","hanViet":"ƯỚC","on":"ヤク","kun":"","meaning":"ước định","strokes":9},
                    {"character":"束","hanViet":"THÚC","on":"ソク","kun":"たば","meaning":"bó","strokes":7}],
          "examples":[{"japanese":"友達と約束があります。","furigana":"ともだちとやくそくがあります。","vietnamese":"Tôi có hẹn với bạn."}],
          "relatedWords":[{"word":"予約","reading":"よやく","meaning":"Đặt trước"}]}""") as JsonObject
        paparazzi.snapshot { App { DictResult(r, {}, {}) } }
    }

    @Test fun notebook() {
        val words = Json.parseToJsonElement("""[
          {"id":"a","kanji":"約束","furigana":"やくそく","hanViet":"ƯỚC THÚC","meaning":"Lời hứa; Cuộc hẹn","example":"友達と約束があります。","exampleMeaning":"Tôi có hẹn với bạn.","level":"N4","notebookId":"default_fav","mastered":false},
          {"id":"b","kanji":"日本語","furigana":"にほんご","meaning":"Tiếng Nhật","level":"N5","notebookId":"default_news","mastered":true}]""").jsonArray.map { it as JsonObject }
        paparazzi.snapshot { App { NotebookManager(words, Modifier) } }
    }

    @Test fun notebookEmpty() = paparazzi.snapshot { App { NotebookManager(emptyList(), Modifier) } }

    @Test fun translateGrade() {
        val g = Json.parseToJsonElement("""{"score":72,"verdict":"Đúng ý chính, sai trợ từ.","corrected":"友達と約束があります。","reference":"友達と約束があります。",
          "referenceReading":"ともだちとやくそくがあります。","criteria":{"meaning":90,"grammar":60,"vocab":80,"natural":65},
          "errors":[{"wrong":"友達に","fix":"友達と","why":"Hẹn VỚI ai dùng と.","type":"Trợ từ"}],
          "keywords":[{"word":"約束","reading":"やくそく","meaning":"cuộc hẹn"}],"tip":"約束がある = có hẹn."}""") as JsonObject
        paparazzi.snapshot { App { Card { GradeView(g, "友達に約束があります。", true) } } }
    }

    @Test fun dictationList() {
        val lessons = parseDictation(json("data/dictation.json"))
        val done = Json.parseToJsonElement("""{"${lessons[1].id}":{"best":86,"ratio":0.8}}""").jsonObject
        paparazzi.snapshot { App { DictationList(lessons, Modifier, "N4", done, {}) {} } }
    }

    @Test fun dictation() {
        val lesson = parseDictation(json("data/dictation.json")).first()
        paparazzi.snapshot { App { DictationLesson(lesson, Modifier, { _, _ -> }, {}) } }
    }

    @Test fun chat() {
        val personas = json("data/chat-personas.json").jsonArray.map { it as JsonObject }
        paparazzi.snapshot { App { ChatRoom(personas, Modifier) } }
    }

    @Test fun achievements() {
        val items = json("data/achievements.json").jsonArray.map { it as JsonObject }
        val m = mapOf("days" to 12, "streak" to 4, "vocab" to 60, "kanji" to 8, "grammar" to 3, "tests" to 2, "perfect" to 0, "roadmap" to 0, "notebook" to 2, "xp" to 1563)
        paparazzi.snapshot { App { val p = LocalProfile.current; Achievements(items, m, emptySet(), Modifier) { WeekStrip(p) } } }
    }

    @Test fun leaderboard() {
        val d = Json.parseToJsonElement("""{"tab":"total","leaderboard":[
          {"id":"a","rank":1,"name":"Văn Văn","avatar":"🦊","level":"N4","score":1563,"isVip":true,"badge":"Quán quân tuần trước"},
          {"id":"b","rank":2,"name":"Học viên vo***","avatar":"🎓","level":"N4","score":330},
          {"id":"c","rank":4,"name":"Học viên s***","avatar":"","level":"N5","score":15}]}""") as JsonObject
        paparazzi.snapshot { App { Board(d, "total", "a", Modifier) } }
    }

    @Test fun payment() {
        val t = Json.parseToJsonElement("""{"id":"x","status":"pending","code":"NH1A2B3C","amountVnd":49000,"purpose":"vip","planLabel":"1 tháng"}""") as JsonObject
        val bank = Json.parseToJsonElement("""{"bankId":"970416","account":"83301","accountName":"NGUYEN VAN A"}""") as JsonObject
        paparazzi.snapshot { App { androidx.compose.foundation.layout.Column(androidx.compose.ui.Modifier.padding(16.dp)) { PaymentBox(t, bank) {} } } }
    }

    @OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)
    @Test fun badgeGlyphs() = paparazzi.snapshot { PokoTheme { androidx.compose.foundation.layout.FlowRow {
        listOf("days", "streak", "vocab", "kanji", "grammar", "tests", "perfect", "roadmap", "notebook", "xp").forEachIndexed { i, m -> BadgeEmblem(i * 10 + 9, m, 100, true, 120.dp) } } } }
    @Test fun vocabListCards() {
        val all = json("words.json").jsonArray.map { Words.parse(it.jsonArray) }
        val pick = listOf(all.first { it.id == "tango_n5_1" }, all.first { it.synonyms.isNotEmpty() }, all.first { it.pos.isNotEmpty() && it.english.isNotEmpty() }, all.first { it.word.none { c -> c in '\u4e00'..'\u9faf' } })
        val t = KanjiLocal.parse(java.io.File("src/main/assets/data/kanji-local.json").readText())
        paparazzi.snapshot { App { androidx.compose.foundation.layout.Column(Modifier.padding(12.dp), verticalArrangement = androidx.compose.foundation.layout.Arrangement.spacedBy(8.dp)) {
            pick.forEachIndexed { i, w -> VocabListCard(w, w.number, i == 1, i == 0, { c -> KanjiLocal.get(t, c.toString()).hanViet.takeIf { it != c.toString() }.orEmpty() }, {}, {}) {} }
        } } }
    }
    @Test fun kanjiListCard() {
        val rows = listOf(KanjiRow(1, "Cơ bản", 1, "Người", "人", "ジン、ニン", "ひと", "NHÂN", "người", 2, "Hình người đang đi.", "日本人", "にほんじん", "người Nhật", "あの人{ひと}は日本人{にほんじん}です。", "Người kia là người Nhật."),
            KanjiRow(1, "Cơ bản", 1, "Người", "人", "", "", "", "", 0, "", "三人", "さんにん", "ba người", "", ""))
        val w = kanjiDeck(rows).first.first()
        paparazzi.snapshot { App { androidx.compose.foundation.layout.Box(Modifier.padding(12.dp)) {
            KanjiListCard(w, kanjiCards(rows).getValue(w.id), 1, false, false, { "NHẬT BẢN NHÂN" }, {}, {}) {} } } }
    }
    @Test fun kanjiDetail() {
        val t = KanjiLocal.parse(java.io.File("src/main/assets/data/kanji-local.json").readText())
        val all = listOf(Word("a", "会う", "あう", "gặp", "N5", "", "", emptyList(), emptyList(), null), Word("b", "会話", "かいわ", "hội thoại", "N4", "", "", emptyList(), emptyList(), null),
            Word("c", "会議", "かいぎ", "cuộc họp", "N3", "", "", emptyList(), emptyList(), null), Word("d", "会社", "かいしゃ", "công ty", "N2", "", "", emptyList(), emptyList(), null))
        paparazzi.snapshot { App { KanjiDetailCard("会", KanjiLocal.get(t, "会"), KanjiLocal.family(all, "会"), {}, {}) {} } }
    }
    @Test fun reading() {
        val e = json("data/reading.json").jsonArray.first() as JsonObject
        paparazzi.snapshot { App { ReadingTest(e, Modifier, onBack = {}) {} } }
    }

    @Test fun shadowingCues() {
        val cues = parseCues(Json.parseToJsonElement(javaClass.getResource("/shadowing-sample.json")!!.readText())).take(12)
        // Chính tả with the answer shown: the same stage, at the chosen line, with "Ẩn đáp án".
        paparazzi.snapshot { App { KaraokeStage(cues, 5, cues[2].start, false, false, emptyMap(), Modifier.padding(12.dp), hideAnswer = {}, onInsight = {}) {} } }
    }

    @Test fun karaokeStage() {
        val cues = parseCues(Json.parseToJsonElement(javaClass.getResource("/shadowing-sample.json")!!.readText())).take(12)
        val t = cues[2].start + (cues[2].end - cues[2].start) * 0.43
        paparazzi.snapshot { App { Column(Modifier.padding(vertical = 8.dp)) {
            ShadowingShowPills(true, true, {}, {}, Modifier.padding(horizontal = 12.dp))
            KaraokeStage(cues, visibleCue(cues, t), t, true, true, emptyMap(), Modifier.padding(12.dp), onInsight = {}) {}
        } } }
    }

    @Test fun subtitleEditor() {
        val raw = Json.parseToJsonElement(javaClass.getResource("/shadowing-sample.json")!!.readText()).jsonObject["cues"]!!.jsonArray.take(3).map { it.jsonObject }
        paparazzi.snapshot { App { SubtitleEditor("abc", "Bài 01 · 2025", raw, 1, null, Modifier, onChange = {}) { _, _ -> } } }
    }

    @Test fun kaiwa() {
        val topics = json("data/kaiwa.json").jsonArray.map { it as JsonObject }
        paparazzi.snapshot { App { KaiwaRoom(topics, Modifier) } }
    }

    @Test fun account() {
        val owner = object : androidx.activity.result.ActivityResultRegistryOwner {
            override val activityResultRegistry = object : androidx.activity.result.ActivityResultRegistry() {
                override fun <I, O> onLaunch(requestCode: Int, contract: androidx.activity.result.contract.ActivityResultContract<I, O>, input: I, options: androidx.core.app.ActivityOptionsCompat?) {}
            }
        }
        paparazzi.snapshot { App { androidx.compose.runtime.CompositionLocalProvider(androidx.activity.compose.LocalActivityResultRegistryOwner provides owner) { AccountScreen(Modifier) } } }
    }

    @Test fun feedComments() {
        val post = Json.parseToJsonElement("""{"id":"a","title":"Ra mắt","body":"","createdAt":0,"commentCount":0}""").jsonObject
        paparazzi.snapshot { App { Comments(post, true, null, {}) {} } }
    }
    @Test fun password() = paparazzi.snapshot { App { PasswordScreen(Modifier) } }
    @Test fun resetConfirm() = paparazzi.snapshot { App { ConfirmModal("Xoá tiến độ?", {}, {}, "Đặt lại toàn bộ tiến độ?", "Xác nhận đặt lại", "Hủy bỏ", typeToConfirm = "DAT LAI") } }

    @Test fun adminUser() {
        val u = Json.parseToJsonElement("""{"uid":"x","name":"Văn Văn","email":"van@example.com","memberCode":"123456789012","role":"user",
          "xp":1563,"streak":4,"coins":250,"isVip":true,"vipUntil":"2099-01-01T00:00:00.000Z","avatar":"🦊"}""") as JsonObject
        paparazzi.snapshot { App { AdminUserEdit(u, Modifier, {}, {}) } }
    }

    @Test fun adminCoupons() = paparazzi.snapshot { App { AdminCoupons(Modifier) } }

    @Test fun adminModes() = paparazzi.snapshot { App { AdminModes(Modifier) } }

    @Test fun adminShadowing() = paparazzi.snapshot { App { AdminShadowing(Modifier) } }

    @Test fun adminPromo() = paparazzi.snapshot { App { AdminPromo(Modifier) } }
}

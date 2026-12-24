package app.nihongo.study.nativeapp

import android.content.Context
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil3.compose.AsyncImage
import kotlinx.coroutines.launch
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Locale
import java.util.TimeZone

private val VN = TimeZone.getTimeZone("Asia/Ho_Chi_Minh")

/** Days since 1970 of a yyyy-MM-dd date, as the web's dayNumber (picks the daily quiz and kotowaza). */
internal fun dayNumber(ymd: String): Long = SimpleDateFormat("yyyy-MM-dd", Locale.US)
    .apply { timeZone = TimeZone.getTimeZone("UTC") }.parse(ymd)!!.time / 86_400_000L

internal fun pickWordOfDay(deck: List<Word>, ymd: String): Word? {
    val usable = deck.filter { it.word.isNotEmpty() && it.meaning.isNotEmpty() }
    val pool = usable.filter { it.image != null }.ifEmpty { usable }
    return if (pool.isEmpty()) null else pool[((dayNumber(ymd) % pool.size + pool.size) % pool.size).toInt()]
}

internal fun quizIndex(ymd: String, n: Int) = (((dayNumber(ymd) * 17) % n + n) % n).toInt()
internal fun kotowazaIndex(ymd: String, n: Int) = ((dayNumber(ymd) % n + n) % n).toInt()

/** Last word of a Vietnamese full name ("Nguyễn Văn An" → "An"), or the part before @. */
internal fun callName(name: String) = name.substringBefore('@').trim().split(Regex("\\s+")).lastOrNull().orEmpty().take(20)

/** "Vừa xong", "5 phút", "3 giờ", "2 ngày", then the date, like the web's timeAgo. */
internal fun timeAgo(at: Long, now: Long = System.currentTimeMillis()): String {
    val m = Math.round(maxOf(0L, now - at) / 60_000.0)
    if (m < 1) return "Vừa xong"
    if (m < 60) return "$m phút"
    val h = Math.round(m / 60.0)
    if (h < 24) return "$h giờ"
    val d = Math.round(h / 24.0)
    if (d < 7) return "$d ngày"
    return SimpleDateFormat("d/M/yyyy", Locale.US).apply { timeZone = VN }.format(at)
}

/** ISO time from the site, with or without milliseconds. */
internal fun isoMs(s: String): Long = Srs.parseIso(s) ?: runCatching {
    SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ssXXX", Locale.US).parse(s)?.time
}.getOrNull() ?: 0L

internal fun dmy(ymd: String) = ymd.split('-').let { if (it.size == 3) "${it[2]}/${it[1]}/${it[0]}" else ymd }

/** A web path ("/xep-hang", "/tango"…) as a place in the app: "tab:<Tab>", "theory:<part>", a section id, or null. */
/** The last web path opened with LocalGo, so the screen it opens can pick its ?bai= or lesson number up. */
internal val deepLink = mutableStateOf("")
/** Takes the pending path once, if it starts with [prefix]. */
internal fun takeDeep(prefix: String): String? = deepLink.value.takeIf { it.startsWith(prefix) }?.also { deepLink.value = "" }
internal fun queryParam(path: String, key: String): String? = path.substringAfter('?', "").substringBefore('#').split('&')
    .firstOrNull { it.substringBefore('=') == key }?.substringAfter('=', "")?.let { java.net.URLDecoder.decode(it, "UTF-8") }?.ifEmpty { null }

internal fun pathTarget(path: String): String? = when (path.substringBefore('?').substringBefore('#').trimEnd('/').ifEmpty { "/" }.replace(Regex("^/bunpo/.*"), "/bunpo")) {
    "/" -> "tab:Home"
    "/shadowing", "/listening" -> "tab:Shadowing"
    "/tango", "/vocabulary" -> "theory:vocab"
    "/grammar", "/bunpo", "/bai-hoc", "/lessons" -> "theory:grammar"
    "/kanji" -> "theory:kanji"
    "/kinh-ngu" -> "theory:keigo"
    "/jlpt", "/exam", "/practice" -> "jlpt"
    "/nghe-chep" -> "dictation"
    "/luyen-dich" -> "translate"
    "/doc-hieu", "/reading" -> "reading"
    "/chat-ai", "/japanese-chat" -> "chat"
    "/kaiwa", "/cong-dong" -> "community"
    "/luyen-viet" -> "handwriting"
    "/tu-dien", "/dictionary" -> "dictionary"
    "/sach", "/study-books" -> "books"
    "/so-tay", "/notebook", "/tu-cua-toi" -> "notebook"
    "/nang-cap" -> "upgrade"
    "/nap-tien" -> "topup"
    "/gioi-thieu" -> "affiliate"
    "/xep-hang" -> "leaderboard"
    "/shop" -> "shop" // no web route: the web opens its shop with an event (openShop)
    "/thanh-tich", "/achievements", "/tien-do", "/progress" -> "achievements"
    "/tai-khoan", "/profile", "/cai-dat", "/settings" -> "profile"
    "/admin" -> "admin"
    else -> null
}

internal class LogItem(val at: Long, val icon: String, val text: String, val path: String?)

/** "Nhật ký học của bạn", from the profile like the web's buildStudyLog (bài kiểm tra, shadowing, từ đã lưu). */
internal fun studyLog(p: JsonObject, list: (String) -> List<kotlinx.serialization.json.JsonElement>, limit: Int = 15): List<LogItem> {
    fun day(s: String) = if (Regex("""^\d{4}-\d{2}-\d{2}$""").matches(s)) isoMs("${s}T12:00:00+07:00") else isoMs(s)
    val out = mutableListOf<LogItem>()
    for (t in list("dailyTestResults").mapNotNull { it.obj() }) {
        val d = t.str("date"); if (d.isEmpty()) continue
        val full = t.str("fullExam") == "true"
        out += LogItem(day(d), if (full) "📝" else "✅",
            "${if (full) "Thi thử" else "Bài kiểm tra"}${t.str("level").let { if (it.isEmpty()) "" else " $it" }}: ${t.str("score")}/${t.str("total")} câu đúng", null)
    }
    val history = (p["shadowingStats"] as? JsonObject).let { it?.get("history").arr() }
    for (h in history.mapNotNull { it.obj() }) {
        val at = h.str("timestamp"); if (at.isEmpty()) continue
        out += LogItem(isoMs(at), "🎧", "Shadowing \"${h.str("trackTitle")}\": ${h.str("score").toDoubleOrNull()?.let { Math.round(it) } ?: 0} điểm", "/shadowing")
    }
    val words = linkedMapOf<String, MutableList<String>>()
    for (w in (list("myWords") + list("savedWords")).mapNotNull { it.obj() }) {
        val d = w.str("dateAdded").take(10); if (d.isEmpty()) continue
        val l = words.getOrPut(d) { mutableListOf() }
        if (w.str("kanji") !in l) l += w.str("kanji")
    }
    for ((d, l) in words) out += LogItem(day(d), "💾", "Lưu ${l.size} từ vào sổ tay: ${l.take(3).joinToString(", ")}${if (l.size > 3) "…" else ""}", "/so-tay")
    return out.filter { it.at > 0 }.sortedByDescending { it.at }.take(limit)
}

/** Trang chủ, same blocks as the web: lời chào, Poko đố, câu nói hay, bảng tin, thử thách, nhật ký học, cộng đồng, cập nhật. */
@Composable
fun HomeScreen(session: Session, speech: Speech, modifier: Modifier, openVocab: () -> Unit, onSignOut: () -> Unit,
               openWord: (String) -> Unit = {}, open: (String) -> Unit = {}, go: (String) -> Unit = {}) {
    val home = rememberData(null, "data/home.json") { it.obj() }
    // A tapped notification opens that post's comments in the feed.
    var focus by remember { mutableStateOf<Pair<String, String>?>(null) }
    LaunchedEffect(announcementFocus.value) { announcementFocus.value?.let { focus = it; announcementFocus.value = null } }
    Column(modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 16.dp, vertical = 12.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)) {
        HomeGreeting(session) { focus = it }
        home?.let { h ->
            DailyQuiz(h["quiz"].arr().mapNotNull { it.obj() })
            DailyKotowaza(h["kotowaza"].arr().mapNotNull { it.obj() }, speech)
        }
        AnnouncementFeed(go, focus) { focus = null }
        Challenges(home?.get("frames").obj())
        StudyLogCard(go)
        CommunityLog()
        home?.let { UpdateLog(it["changelog"].arr().mapNotNull { e -> e.obj() }, go) }
    }
}

@Composable
internal fun HomeCard(title: String, right: String? = null, content: @Composable () -> Unit) {
    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(18.dp)).background(Poko.card).border(1.dp, Poko.line, RoundedCornerShape(18.dp)).padding(14.dp)) {
        Row(Modifier.fillMaxWidth().padding(bottom = 8.dp), verticalAlignment = Alignment.CenterVertically) {
            Text(title, fontWeight = FontWeight.Bold, fontSize = 15.sp, modifier = Modifier.weight(1f))
            right?.let { Text(it, color = Poko.muted, fontSize = 11.sp) }
        }
        content()
    }
}

@Composable
private fun HomeGreeting(session: Session, onNotification: (Pair<String, String>) -> Unit) {
    val profile = LocalProfile.current
    val h = Calendar.getInstance(VN).get(Calendar.HOUR_OF_DAY)
    val part = if (h < 11) "buổi sáng" else if (h < 13) "buổi trưa" else if (h < 18) "buổi chiều" else "buổi tối"
    val name = callName(profile.name.ifEmpty { session.displayName })
    val streak = profile.streak
    val studied = profile.list("studyDays").any { (it as? JsonPrimitive)?.content == Profile.vnDate() }
    val note = if (studied) "Hôm nay bạn đã học rồi, chuỗi $streak ngày 🔥. Giỏi lắm!"
        else if (streak > 0) "Chuỗi $streak ngày 🔥 rồi, hôm nay học tiếp để giữ chuỗi nhé."
        else "Học một chút hôm nay để bắt đầu chuỗi ngày học nhé."
    Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(18.dp)).background(Poko.card).border(1.dp, Poko.line, RoundedCornerShape(18.dp)).padding(12.dp),
        verticalAlignment = Alignment.CenterVertically) {
        AsyncImage(BuildConfig.SITE + "/mascot/poko/ganbaru.webp", null, Modifier.size(52.dp))
        Column(Modifier.weight(1f).padding(horizontal = 10.dp)) {
            Text("Chào $part${if (name.isNotEmpty()) ", $name" else ""}! 👋", fontWeight = FontWeight.Black, fontSize = 17.sp)
            Text(note, color = Poko.muted, fontSize = 12.sp)
            Text("Lv.${playerLevel(profile.xp)} · ⭐ ${"%,d".format(profile.xp).replace(',', '.')} EXP · ¥ ${profile.coins}", color = Poko.muted, fontSize = 12.sp)
        }
        Column(Modifier.clearAndSetSemantics { contentDescription = "Chuỗi $streak ngày" + if (studied) "" else ", hôm nay chưa học" }, horizontalAlignment = Alignment.CenterHorizontally) {
            StreakFlame(studied, Modifier.width(36.dp))
            Text("$streak", fontWeight = FontWeight.Black, fontSize = 14.sp, color = if (!studied) Poko.muted else if (Poko.dark) Color(0xFFFF7B72) else Color(0xFFE5383B))
        }
        NotificationBell(onNotification)
    }
}

/** Web HomeToday WordOfDay ("Từ vựng mỗi ngày", shown under Tiến độ like the web's StudyStats). */
@Composable
internal fun WordOfDay() {
    val context = LocalContext.current
    val speech = LocalSpeech.current
    var today by remember { mutableStateOf<Word?>(null) }
    val user = LocalProfile.current.user
    // Same word as the web: the learner's deck (Công sở for the business track), pictured words first.
    val level = if (user.str("studyTrack") == "business") "BIZ" else user.str("targetLevel").ifEmpty { "N4" }
    LaunchedEffect(level) {
        val deck = if (level == "BIZ") runCatching { parseBusiness(context.assets.open("data/business.json").bufferedReader().readText()) }.getOrDefault(emptyList())
            else Words.all(context).filter { it.level == deckLevel(level) }
        today = pickWordOfDay(deck, Profile.vnDate()) ?: return@LaunchedEffect
    }
    val w = today ?: return
    // A reading only helps when the word has kanji.
    val showReading = w.reading.isNotEmpty() && Regex("[\\u3400-\\u9fff々]").containsMatchIn(w.word) && w.reading.replace(" ", "") != w.word.replace(" ", "")
    Card {
        Row(Modifier.fillMaxWidth().padding(bottom = 8.dp), verticalAlignment = Alignment.CenterVertically) {
            Text("Từ vựng mỗi ngày", fontWeight = FontWeight.Bold, fontSize = 14.sp, modifier = Modifier.weight(1f))
            Text(if (level == "BIZ") "Công sở" else w.level, color = Poko.muted, fontSize = 11.sp)
        }
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            w.image?.let { coil3.compose.AsyncImage(it, null, Modifier.size(80.dp).clip(RoundedCornerShape(12.dp)).background(Color.White)) }
            Column(Modifier.weight(1f)) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text(w.word, fontSize = 24.sp, fontWeight = FontWeight.Bold, style = androidx.compose.ui.text.TextStyle(localeList = JaLocale))
                    Text("🔊", color = Poko.brand, modifier = Modifier.clip(CircleShape).clickable { speech.sayWord(w, false) }.padding(6.dp).a11y("Nghe phát âm ${w.word}"))
                    SaveWordHeart(w.word, w.reading, w.meaning, w.level, w.example, w.exampleVi, w.hanViet)
                }
                if (showReading) Text(w.reading, color = Poko.muted, fontSize = 12.sp)
                Text(w.meaning, color = Poko.success, fontWeight = FontWeight.Bold, fontSize = 14.sp)
            }
        }
        if (w.example.isNotEmpty()) Column(Modifier.fillMaxWidth().padding(top = 8.dp).clip(RoundedCornerShape(12.dp)).background(Poko.soft).padding(horizontal = 12.dp, vertical = 8.dp)) {
            Text(w.example, fontSize = 14.sp, style = androidx.compose.ui.text.TextStyle(localeList = JaLocale))
            if (w.exampleVi.isNotEmpty()) Text(w.exampleVi, color = Poko.muted, fontSize = 11.sp)
        }
    }
}

private val RIGHT get() = Poko.success
private val WRONG get() = Poko.error

/** "Poko đố hôm nay": one question for everyone each (VN) day; after answering, the share each option got. */
@Composable
internal fun DailyQuiz(all: List<JsonObject>) {
    if (all.isEmpty()) return
    val api = LocalApi.current
    val profile = LocalProfile.current
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val today = Profile.vnDate()
    val quiz = all[quizIndex(today, all.size)]
    val answer = quiz.int("answer") ?: 0
    val options = quiz.strs("options")
    val prefs = remember { context.getSharedPreferences("home", Context.MODE_PRIVATE) }
    val key = "quiz:${profile.user.str("uid").ifEmpty { "me" }}:$today"
    var mine by remember(key) { mutableStateOf(prefs.getInt(key, -1).takeIf { it in 0..3 }) }
    var counts by remember { mutableStateOf(listOf(0, 0, 0, 0)) }
    var sending by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf("") }
    LaunchedEffect(key) {
        runCatching { Json.parseToJsonElement(api.get("/api/daily-quiz")).obj() }.getOrNull()?.let { d ->
            if (d.str("success") == "true" && d.str("day") == today) {
                counts = d.strs("counts").map { it.toIntOrNull() ?: 0 }.ifEmpty { counts }
                d.int("mine")?.let { mine = it }
            }
        }
    }
    fun send(choice: Int) {
        if (mine != null || sending) return
        sending = true; error = ""
        scope.launch {
            runCatching { Json.parseToJsonElement(api.post("/api/daily-quiz/answer", """{"choice":$choice,"day":"$today"}""")).obj() }
                .onSuccess { d ->
                    val m = d.int("mine")
                    if (d.str("success") != "true" || m == null) { error = d.str("error").ifEmpty { "Chưa gửi được câu trả lời, hãy thử lại." }; return@onSuccess }
                    prefs.edit().putInt(key, m).apply()
                    counts = d.strs("counts").map { it.toIntOrNull() ?: 0 }
                    mine = m
                    Buddy.react(m == answer)
                    if (d.str("first") == "true" && m == answer) profile.earnOnce("daily-quiz:$today", 10)
                }
                .onFailure { error = it.friendly("Mất kết nối, hãy thử lại.") }
            sending = false
        }
    }
    val answered = mine != null
    val total = counts.sum()
    fun pct(i: Int) = if (total > 0) Math.round(counts.getOrElse(i) { 0 } * 100.0 / total).toInt() else 0
    HomeCard("🐧 Poko đố hôm nay", if (total > 0) "${"%,d".format(total).replace(',', '.')} người đã trả lời" else null) {
        Text(quiz.str("prompt"), fontWeight = FontWeight.Bold, fontSize = 14.sp)
        val ja = quiz.str("ja")
        if (ja.isNotEmpty()) {
            val pieces = ja.split("（　）")
            Text(androidx.compose.ui.text.buildAnnotatedString {
                pieces.forEachIndexed { i, s ->
                    append(s)
                    if (i < pieces.size - 1) {
                        pushStyle(androidx.compose.ui.text.SpanStyle(color = Poko.brandDeep, fontWeight = FontWeight.Bold))
                        append("（${if (answered) options.getOrElse(answer) { "" } else "　"}）"); pop()
                    }
                }
            }, fontSize = 19.sp, style = androidx.compose.ui.text.TextStyle(localeList = JaLocale), modifier = Modifier.padding(top = 4.dp))
        }
        Column(Modifier.padding(top = 8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            options.chunked(2).forEachIndexed { row, pair ->
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    pair.forEachIndexed { col, o ->
                        val i = row * 2 + col
                        val tone = when { !answered -> Poko.line; i == answer -> RIGHT; i == mine -> WRONG; else -> Poko.line }
                        Box(Modifier.weight(1f).heightIn(min = 54.dp).height(androidx.compose.foundation.layout.IntrinsicSize.Min).clip(RoundedCornerShape(12.dp)).border(2.dp, tone, RoundedCornerShape(12.dp))
                            .clickable(enabled = !answered && !sending) { send(i) }) {
                            if (answered) Box(Modifier.fillMaxHeight().fillMaxWidth(pct(i) / 100f)
                                .background(if (i == answer) RIGHT.copy(alpha = 0.18f) else Poko.line.copy(alpha = 0.6f)))
                            Column(Modifier.align(Alignment.Center).padding(horizontal = 4.dp, vertical = 6.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                                Text((if (answered && i == answer) "✓ " else "") + o, fontWeight = FontWeight.Bold, fontSize = 16.sp,
                                    color = if (answered && i == answer) RIGHT else if (answered && i == mine) WRONG else Poko.ink,
                                    style = androidx.compose.ui.text.TextStyle(localeList = JaLocale))
                                if (answered) Text("${pct(i)}%", fontSize = 10.sp, color = Poko.muted)
                            }
                        }
                    }
                    if (pair.size == 1) Box(Modifier.weight(1f))
                }
            }
        }
        if (error.isNotEmpty()) Text(error, color = WRONG, fontSize = 12.sp, modifier = Modifier.padding(top = 6.dp))
        if (!answered) Text("Trả lời đúng được +10 EXP · câu mới mỗi ngày lúc 0h", color = Poko.muted, fontSize = 11.sp, modifier = Modifier.padding(top = 6.dp))
        else {
            val right = mine == answer
            Text(androidx.compose.ui.text.buildAnnotatedString {
                pushStyle(androidx.compose.ui.text.SpanStyle(fontWeight = FontWeight.Bold)); append(if (right) "Chính xác! " else "Chưa đúng rồi. "); pop()
                append(quiz.str("explain"))
            }, color = if (right) RIGHT else Poko.ink, fontSize = 13.sp, modifier = Modifier.padding(top = 6.dp))
            if (total > 0) Text("${pct(answer)}% mọi người chọn đúng", color = Poko.muted, fontSize = 11.sp)
        }
    }
}

/** "Câu nói hay mỗi ngày": a kotowaza with furigana, its literal meaning and sense. */
@Composable
internal fun DailyKotowaza(all: List<JsonObject>, speech: Speech) {
    if (all.isEmpty()) return
    val k = all[kotowazaIndex(Profile.vnDate(), all.size)]
    val parts = rubyParts(k["parts"])
    HomeCard("🌸 Câu nói hay mỗi ngày", "ことわざ") {
        Row(verticalAlignment = Alignment.CenterVertically) {
            RubyText(parts, size = 22.sp, bold = true, rubyColor = Color(0xFF0284C7), modifier = Modifier.weight(1f))
            TextButton({ speech.say(parts.joinToString("") { it.reading ?: it.base }) }) { Text("🔊", modifier = Modifier.a11y("Nghe")) }
        }
        Text(k.str("literal"), color = Poko.brandDeep, fontWeight = FontWeight.Bold, fontSize = 14.sp)
        Text(k.str("meaning"), color = Poko.muted, fontSize = 12.sp, modifier = Modifier.padding(top = 2.dp))
    }
}

private fun metricUnit(m: String) = when (m) { "xp" -> "EXP"; "days" -> "ngày"; "streak" -> "ngày liên tiếp"; else -> "đề" }

private fun vnWhen(iso: String): String {
    val at = isoMs(iso)
    val f = { p: String -> SimpleDateFormat(p, Locale.US).apply { timeZone = VN }.format(at) }
    return if (f("yyyy-MM-dd") == Profile.vnDate()) f("HH:mm") else "${f("HH:mm")} ngày ${f("d/M")}"
}

internal fun durationText(ms: Long): String {
    val min = Math.ceil(maxOf(0L, ms) / 60_000.0).toLong()
    if (min < 1) return "dưới 1 phút"
    val d = min / 1440; val h = (min % 1440) / 60; val m = min % 60
    return listOfNotNull(if (d > 0) "$d ngày" else null, if (h > 0) "$h giờ" else null, if (d == 0L && m > 0) "$m phút" else null).joinToString(" ")
}

/** Running / coming / just-ended challenges with this student's progress (the server gives the reward on load). */
@Composable
private fun Challenges(frames: JsonObject?) {
    val api = LocalApi.current
    val profile = LocalProfile.current
    var list by remember { mutableStateOf<List<JsonObject>?>(null) }
    LaunchedEffect(profile.xp / 50) {
        val d = runCatching { Json.parseToJsonElement(api.get("/api/challenges")).obj() }.getOrNull() ?: return@LaunchedEffect
        if (d.str("success") != "true") return@LaunchedEffect
        list = d["challenges"].arr().mapNotNull { it.obj() }
        if (d.strs("earned").isNotEmpty()) profile.refresh()
    }
    val l = list?.takeIf { it.isNotEmpty() } ?: return
    val frameName = { id: String -> frames.str(id).ifEmpty { id } }
    HomeCard("🏆 Thử thách", "${l.count { it.str("doneAt").isNotEmpty() }}/${l.size} hoàn thành") {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            for (c in l) {
                val goal = c.int("goal") ?: 1
                val progress = c.int("progress") ?: 0
                val pct = minOf(100, Math.round(progress * 100.0 / maxOf(1, goal)).toInt())
                val done = c.str("doneAt").isNotEmpty()
                val state = c.str("state")
                val whenText = when (state) {
                    "upcoming" -> "Bắt đầu ${vnWhen(c.str("startsAt"))}"
                    "active" -> "Còn ${durationText(isoMs(c.str("endsAt")) - System.currentTimeMillis())}"
                    else -> "Đã kết thúc"
                }
                Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp))
                    .background(if (done) Color(0x1AF59E0B) else Poko.cream).padding(10.dp)) {
                    Row(verticalAlignment = Alignment.Top) {
                        Text(c.str("emoji"), fontSize = 20.sp, modifier = Modifier.padding(end = 8.dp))
                        Column(Modifier.weight(1f)) {
                            Text(c.str("title"), fontWeight = FontWeight.Bold, fontSize = 13.sp)
                            Text("Mục tiêu: ${goalText(c.str("metric"), goal)} · $whenText", color = Poko.muted, fontSize = 11.sp)
                        }
                    }
                    if (state != "upcoming") {
                        Box(Modifier.padding(top = 6.dp).fillMaxWidth().height(8.dp).clip(RoundedCornerShape(4.dp)).background(Poko.line)) {
                            Box(Modifier.fillMaxHeight().fillMaxWidth(maxOf(pct, 3) / 100f).background(if (done) Color(0xFFF59E0B) else Poko.brand))
                        }
                        Text("${minOf(progress, goal)} / $goal ${metricUnit(c.str("metric"))} · $pct%", fontSize = 11.sp, color = Poko.muted, modifier = Modifier.padding(top = 2.dp))
                    }
                    if (done) { val go = LocalGo.current; Text("Đã hoàn thành · đã nhận khung \"${frameName(c.str("frame"))}\" + huy hiệu · Đổi khung ›",
                        color = Poko.accent, fontSize = 11.sp, fontWeight = FontWeight.SemiBold,
                        modifier = Modifier.padding(top = 4.dp).clickable { go("/shop") }) }
                    else Text("Thưởng: khung \"${frameName(c.str("frame"))}\" + huy hiệu", color = Poko.muted, fontSize = 11.sp,
                        modifier = Modifier.padding(top = 4.dp))
                }
            }
        }
    }
}

@Composable
private fun StudyLogCard(go: (String) -> Unit) {
    val profile = LocalProfile.current
    val items = remember(profile.user) { studyLog(profile.user, profile::list) }
    HomeCard("🕘 Nhật ký học của bạn", "Chuỗi ${profile.streak} ngày 🔥") {
        if (items.isEmpty()) Text("Chưa có hoạt động nào. Làm một bài từ vựng, đề thi hay shadowing là nhật ký sẽ hiện ở đây.", color = Poko.muted, fontSize = 12.sp)
        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            for (i in items) Row(Modifier.fillMaxWidth().then(if (i.path != null) Modifier.clickable { go(i.path) } else Modifier)) {
                Text(i.icon, fontSize = 13.sp, modifier = Modifier.width(24.dp))
                Column(Modifier.weight(1f)) {
                    Text(i.text, fontSize = 13.sp)
                    Text(timeAgo(i.at), color = Poko.muted, fontSize = 10.sp)
                }
            }
        }
        Row(Modifier.padding(top = 10.dp).fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(Poko.cream).clickable { go("/thanh-tich") }.padding(10.dp)) {
            Text("Ôn hôm nay, tiến độ & lịch sử đề", fontSize = 12.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.weight(1f))
            Text("›", color = Poko.muted)
        }
    }
}

/** Community activity of the last 24 hours (who levelled up, went VIP, reached the top). */
@Composable
private fun CommunityLog() {
    val profile = LocalProfile.current
    val uid = profile.user.str("uid")
    val feed = rememberData("/api/activity/feed${if (uid.isNotEmpty()) "?me=$uid" else ""}") { it.obj()?.get("events").arr().mapNotNull { e -> e.obj() } }
    val events = feed?.takeIf { it.isNotEmpty() } ?: return
    HomeCard("👥 Cộng đồng hôm nay") {
        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            for (e in events.take(6)) Row {
                val who = e.str("name").ifEmpty { "Một học viên" }
                val text = when (e.str("kind")) {
                    "rank" -> "🏆 $who vừa lên top ${e.str("rank")} bảng xếp hạng tuần"
                    "vip" -> "👑 $who vừa nâng cấp VIP ${e.str("plan")}"
                    else -> "🎉 $who vừa lên cấp ${e.str("level")}"
                }
                Text(text, fontSize = 12.sp, modifier = Modifier.weight(1f))
                Text(timeAgo(isoMs(e.str("at"))), color = Poko.muted, fontSize = 10.sp, modifier = Modifier.padding(start = 6.dp))
            }
        }
    }
}

private val KIND = mapOf("new" to ("Mới" to Color(0xFFE5383B)), "better" to ("Cải tiến" to Color(0xFF262A4F)), "fix" to ("Sửa lỗi" to Color(0xFF2A9D8F)))

@Composable
internal fun UpdateLog(all: List<JsonObject>, go: (String) -> Unit) {
    if (all.isEmpty()) return
    var shown by remember { mutableIntStateOf(6) }
    HomeCard("🚀 Cập nhật mới") {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            for (c in all.take(shown)) Row(Modifier.fillMaxWidth().then(c.str("path").let { p -> if (p.isNotEmpty()) Modifier.clickable { go(p) } else Modifier })) {
                val (label, color) = KIND[c.str("kind")] ?: KIND.getValue("new")
                Text(label, color = Color.White, fontSize = 9.sp, fontWeight = FontWeight.Black, maxLines = 1,
                    modifier = Modifier.padding(top = 2.dp, end = 8.dp).widthIn(min = 60.dp).clip(RoundedCornerShape(10.dp)).background(color).padding(horizontal = 4.dp, vertical = 1.dp),
                    textAlign = androidx.compose.ui.text.style.TextAlign.Center)
                Column(Modifier.weight(1f)) {
                    Text(c.str("text"), fontSize = 12.sp)
                    Text(dmy(c.str("date")), color = Poko.muted, fontSize = 10.sp)
                }
            }
        }
        if (all.size > shown) TextButton({ shown += 10 }) { Text("Xem thêm", color = Poko.muted, fontSize = 12.sp) }
    }
}

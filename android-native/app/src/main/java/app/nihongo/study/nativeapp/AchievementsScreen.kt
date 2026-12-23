package app.nihongo.study.nativeapp

import androidx.compose.ui.draw.drawBehind
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.ui.draw.clip
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.foundation.clickable
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull

/** Web's practicedStatus: a status that shows the item was studied. */
internal fun practiced(s: JsonElement?): Boolean = when (s) {
    is JsonPrimitive -> s.booleanOrNull == true || s.content == "mastered"
    is JsonObject -> (s["passed"] as? JsonPrimitive)?.booleanOrNull == true || (s["mastered"] as? JsonPrimitive)?.booleanOrNull == true ||
        s.str("state") == "mastered" || listOf("repetitions", "srsStage", "correctCount").any { (s.str(it).toDoubleOrNull() ?: 0.0) > 0 }
    else -> false
}

/** Web's achievementMetrics, from the shared profile. */
internal fun achievementMetrics(p: Profile): Map<String, Int> {
    val tests = p.list("dailyTestResults").mapNotNull { it.obj() }.filter {
        val score = it.str("score").toDoubleOrNull(); val total = it.str("total").toDoubleOrNull()
        score != null && total != null && total > 0 && score >= 0 && score <= total
    }
    val saved = (p.list("savedVocab").map { it.obj().str("word") } + p.list("savedWords").map { it.obj().str("kanji") }).filter { it.isNotEmpty() }.toSet()
    return mapOf(
        "days" to p.list("studyDays").mapNotNull { (it as? JsonPrimitive)?.content }.toSet().size,
        "streak" to maxOf(0, p.streak),
        "vocab" to p.map("vocabStatus").values.count(::practiced),
        "kanji" to p.map("kanjiStatus").values.count(::practiced),
        "grammar" to p.map("grammarStatus").values.count(::practiced),
        "tests" to tests.size,
        "perfect" to tests.count { (it.int("total") ?: 0) >= 5 && it.str("score") == it.str("total") },
        "roadmap" to p.user["studyRoadmap"].obj()?.get("completedDays").arr().size,
        "notebook" to saved.size,
        "xp" to maxOf(0, p.xp),
    )
}

private val CATEGORIES = listOf("all" to "Tất cả", "onboarding" to "Hành trình", "streak" to "Thói quen", "vocab" to "Từ & Sổ tay",
    "kanji" to "Kanji", "grammar" to "Ngữ pháp", "practice" to "Luyện tập", "milestone" to "Cột mốc")

@Composable
fun AchievementsScreen(modifier: Modifier) {
    val items = rememberData(null, "data/achievements.json") { e: JsonElement -> e.arr().mapNotNull { it.obj() } } ?: return
    val profile = LocalProfile.current
    Achievements(items, achievementMetrics(profile), profile.list("unlockedBadges").mapNotNull { (it as? JsonPrimitive)?.content }.toSet(), modifier)
}

/** Web StudyStats (phone order): Ôn hôm nay, tuần này, lịch sử, từ vựng mỗi ngày; its own screen since Văn asked to split it from Thành tựu. */
@Composable
fun ProgressScreen(modifier: Modifier) {
    val profile = LocalProfile.current
    androidx.compose.foundation.lazy.LazyColumn(modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        item { DailyReview() }
        item { WeekStrip(profile) }
        item { ProgressSkills(profile) }
        item { StudyHistory(profile) }
        item { WordOfDay() }
        item { StudyRhythm(profile) }
    }
}

private val WEEK = listOf("T2", "T3", "T4", "T5", "T6", "T7", "CN")

/** "Tuần này": Monday → Sunday (VN calendar) with the days studied, like the web's WeekStrip. */
@Composable
internal fun WeekStrip(profile: Profile) {
    val today = Profile.vnDate()
    val fmt = java.text.SimpleDateFormat("yyyy-MM-dd", java.util.Locale.US).apply { timeZone = java.util.TimeZone.getTimeZone("UTC") }
    val day0 = dayNumber(today)
    val weekday = ((day0 + 3) % 7).toInt() // 1970-01-01 was a Thursday; 0 = Monday
    val studied = profile.list("studyDays").mapNotNull { (it as? JsonPrimitive)?.content }.toSet()
    val days = (0 until 7).map { i -> fmt.format(java.util.Date((day0 - weekday + i) * 86_400_000L)) }
    Card {
        Row(Modifier.fillMaxWidth()) {
            Text("Tuần này", fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
            Text("${days.count { it in studied }}/7 ngày · chuỗi ${profile.streak} ngày 🔥", color = Poko.muted, fontSize = 12.sp)
        }
        Row(Modifier.fillMaxWidth().padding(top = 8.dp)) {
            days.forEachIndexed { i, d ->
                androidx.compose.foundation.layout.Column(Modifier.weight(1f), horizontalAlignment = Alignment.CenterHorizontally) {
                    Text(WEEK[i], fontSize = 11.sp, color = if (d == today) Poko.ink else Poko.muted, fontWeight = if (d == today) FontWeight.Bold else FontWeight.Normal)
                    val done = d in studied
                    // Web: done #2dd4bf fill with #06231f tick; today a dashed #2dd4bf ring with the dot in the theme's success colour.
                    Text(if (done) "✓" else "·", color = if (done) Color(0xFF06231F) else if (d == today) Poko.success else Color.Transparent, fontWeight = FontWeight.Bold,
                        textAlign = androidx.compose.ui.text.style.TextAlign.Center,
                        modifier = Modifier.padding(top = 4.dp).size(28.dp).clip(androidx.compose.foundation.shape.CircleShape)
                            .background(if (done) Color(0xFF2DD4BF) else Color.Transparent)
                            .then(if (!done && d == today) Modifier.drawBehind { drawCircle(Color(0xFF2DD4BF), size.minDimension / 2 - 0.5.dp.toPx(), style = androidx.compose.ui.graphics.drawscope.Stroke(1.dp.toPx(), pathEffect = androidx.compose.ui.graphics.PathEffect.dashPathEffect(floatArrayOf(3.dp.toPx(), 2.dp.toPx())))) }
                                else Modifier.border(1.dp, if (done) Color(0xFF2DD4BF) else Poko.line, androidx.compose.foundation.shape.CircleShape)).padding(top = 4.dp))
                }
            }
        }
    }
}

/** Web StudyStats "Lịch sử": counts and the latest exam. */
@Composable
private fun StudyHistory(profile: Profile) {
    val go = LocalGo.current
    val context = androidx.compose.ui.platform.LocalContext.current
    val last = remember { ExamHistory.read(context).firstOrNull() }
    val count = { k: String -> profile.map(k).values.count { v -> (v as? JsonPrimitive)?.let { it.booleanOrNull != false && it.content.isNotEmpty() } ?: true } }
    Card {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Text("Lịch sử", fontWeight = FontWeight.Bold, fontSize = 14.sp, modifier = Modifier.weight(1f))
            Text("Xem tất cả ›", color = Poko.muted, fontWeight = FontWeight.SemiBold, fontSize = 12.sp, modifier = Modifier.clickable { go("/jlpt") })
        }
        Text(androidx.compose.ui.text.buildAnnotatedString {
            append("Đã ôn "); pushStyle(androidx.compose.ui.text.SpanStyle(color = Poko.info, fontWeight = FontWeight.Bold)); append("${profile.list("savedVocab").size}"); pop()
            append(" từ · "); pushStyle(androidx.compose.ui.text.SpanStyle(color = Poko.success, fontWeight = FontWeight.Bold)); append("${count("kanjiStatus")}"); pop()
            append(" kanji · "); pushStyle(androidx.compose.ui.text.SpanStyle(color = Poko.brand, fontWeight = FontWeight.Bold)); append("${count("grammarStatus")}"); pop()
            append(" mẫu ngữ pháp")
        }, fontSize = 12.sp, modifier = Modifier.padding(top = 4.dp))
        if (last != null) Text(androidx.compose.ui.text.buildAnnotatedString {
            append("Đề gần nhất: "); pushStyle(androidx.compose.ui.text.SpanStyle(color = Poko.ink, fontWeight = FontWeight.SemiBold)); append(last.str("examTitle").ifEmpty { "Đề thi JLPT" }); pop()
            append(" "); pushStyle(androidx.compose.ui.text.SpanStyle(color = Poko.success, fontWeight = FontWeight.SemiBold)); append("${last.int("score") ?: 0}/${last.int("totalQuestions") ?: 0}"); pop()
        }, color = Poko.muted, fontSize = 12.sp, maxLines = 1, overflow = androidx.compose.ui.text.style.TextOverflow.Ellipsis)
        else Text("Chưa có đề thi nào — làm đề đầu tiên ở mục Luyện thi.", color = Poko.muted, fontSize = 12.sp)
    }
}

@Composable
internal fun Achievements(items: List<JsonObject>, metrics: Map<String, Int>, unlocked: Set<String>, modifier: Modifier, header: @Composable () -> Unit = {}) {
    var category by rememberSaveable { mutableStateOf("all") }
    var status by rememberSaveable { mutableStateOf("all") }
    var selectedId by rememberSaveable { mutableStateOf<String?>(null) }
    val chip = FilterChipDefaults.filterChipColors(selectedContainerColor = Poko.accent.copy(alpha = 0.08f), selectedLabelColor = Poko.accent)
    val earned = items.filter { it.str("id") in unlocked || (metrics[it.str("metric")] ?: 0) >= (it.int("threshold") ?: 0) }.map { it.str("id") }.toSet()
    val progress = { a: JsonObject -> (metrics[a.str("metric")] ?: 0).toFloat() / (a.int("threshold") ?: 1).coerceAtLeast(1) }
    val next = items.filter { it.str("id") !in earned }.maxByOrNull(progress)
    val shown = items.filter { (category == "all" || it.str("category") == category) &&
        (status == "all" || (status == "unlocked") == (it.str("id") in earned)) }
    @Composable fun icon(a: JsonObject, size: androidx.compose.ui.unit.Dp) =
        BadgeEmblem(a.int("number") ?: 1, a.str("metric"), a.int("threshold"), a.str("id") in earned, size)
    LazyColumn(modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        item {
            Card {
                Row(verticalAlignment = Alignment.Bottom) {
                    Text("${earned.size}", fontSize = 30.sp, fontWeight = FontWeight.ExtraBold)
                    Text(" / 100 huy hiệu", color = Poko.muted, fontSize = 13.sp, modifier = Modifier.padding(bottom = 5.dp))
                }
                LinearProgressIndicator({ earned.size / 100f }, color = Poko.accent, trackColor = Poko.cream, modifier = Modifier.fillMaxWidth().padding(top = 8.dp))
            }
        }
        item { androidx.compose.foundation.layout.Column(verticalArrangement = Arrangement.spacedBy(8.dp)) { header() } }
        next?.let { n -> item {
            Card(onClick = { selectedId = n.str("id") }) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    icon(n, 60.dp)
                    androidx.compose.foundation.layout.Column(Modifier.weight(1f)) {
                        Text("MỤC TIÊU GẦN NHẤT", color = Poko.brandDeep, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                        Text(n.str("title"), fontWeight = FontWeight.Bold)
                        Text("${minOf(n.int("threshold") ?: 0, metrics[n.str("metric")] ?: 0)} / ${n.int("threshold")} · ${n.str("description")}", color = Poko.muted, fontSize = 13.sp)
                    }
                    Text("→", color = Poko.muted)
                }
            }
        } }
        item {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf("all" to "Tất cả", "unlocked" to "Đã nhận", "locked" to "Chưa nhận").forEach { (k, label) ->
                    FilterChip(status == k, { status = k }, { Text(label) }, colors = chip)
                }
            }
        }
        item {
            LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.semantics { contentDescription = "Nhóm thành tựu" }) {
                items(CATEGORIES) { (k, label) ->
                    val n = if (k == "all") 100 else items.count { it.str("category") == k }
                    FilterChip(category == k, { category = k }, { Text("$label  ", fontSize = 11.sp); Text("$n", fontSize = 8.sp, color = Poko.muted) }, colors = chip)
                }
            }
        }
        item {
            Row(Modifier.fillMaxWidth().padding(vertical = 8.dp)) {
                Text("${shown.size} huy hiệu", color = Poko.muted, fontSize = 10.sp, modifier = Modifier.weight(1f))
                Text("20 tư thế Poko · 5 kiểu huy chương", color = Poko.muted, fontSize = 10.sp)
            }
        }
        items(shown.chunked(3), key = { row -> row.first().str("id") }) { row ->
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                row.forEach { a ->
                    val got = a.str("id") in earned
                    Box(Modifier.weight(1f).semantics(mergeDescendants = true) {
                        contentDescription = "${a.str("title")}, ${if (got) "đã nhận" else "chưa nhận"}" }) { Card(onClick = { selectedId = a.str("id") }) {
                        androidx.compose.foundation.layout.Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally,
                            verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            Text(a.str("categoryName"), color = Poko.muted, fontSize = 8.sp)
                            icon(a, 72.dp)
                            Text(a.str("title"), fontSize = 11.sp, fontWeight = FontWeight.Bold, lineHeight = 16.sp, minLines = 2,
                                textAlign = androidx.compose.ui.text.style.TextAlign.Center)
                            Text(if (got) "✓ Đã nhận" else "🔒 ${"%,d".format(a.int("threshold") ?: 0).replace(',', '.')}",
                                color = if (got) Poko.ink else Poko.muted, fontSize = 9.sp)
                        }
                    } }
                }
                repeat(3 - row.size) { androidx.compose.foundation.layout.Spacer(Modifier.weight(1f)) }
            }
        }
        if (shown.isEmpty()) item {
            androidx.compose.foundation.layout.Column(Modifier.fillMaxWidth().padding(40.dp), horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(8.dp)) {
                PokoMascot(4, 80.dp)
                Text("Không có huy hiệu phù hợp. Hãy đổi bộ lọc hoặc từ tìm kiếm.", color = Poko.muted, fontSize = 12.sp,
                    textAlign = androidx.compose.ui.text.style.TextAlign.Center)
                androidx.compose.material3.TextButton({ category = "all"; status = "all" }) { Text("Xóa bộ lọc") }
            }
        }
        item {
            Text("Huy hiệu được xác định từ hoạt động đã lưu; không suy đoán thời gian học, thứ hạng hoặc điểm thi. Bộ sưu tập mới không xóa lịch sử học của bạn.",
                color = Poko.muted, fontSize = 11.sp, lineHeight = 20.sp, modifier = Modifier.padding(vertical = 20.dp))
        }
    }
    items.firstOrNull { it.str("id") == selectedId }?.let { a ->
        val got = a.str("id") in earned
        val have = metrics[a.str("metric")] ?: 0; val need = a.int("threshold") ?: 0
        val vi = { n: Int -> "%,d".format(n).replace(',', '.') }
        androidx.compose.ui.window.Dialog({ selectedId = null }) {
            Card {
                Box(Modifier.fillMaxWidth()) {
                    androidx.compose.material3.IconButton({ selectedId = null }, Modifier.align(Alignment.TopEnd).a11y("Đóng huy hiệu")) { Text("✕", fontSize = 18.sp) }
                }
                androidx.compose.foundation.layout.Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text("HUY HIỆU ${(a.int("number") ?: 0).toString().padStart(3, '0')} · ${a.str("categoryName")}", color = Poko.muted,
                        fontSize = 11.sp, fontWeight = FontWeight.Bold)
                    icon(a, 155.dp)
                    Text(a.str("title"), fontSize = 20.sp, fontWeight = FontWeight.Bold, textAlign = androidx.compose.ui.text.style.TextAlign.Center)
                    Text(a.str("description"), color = Poko.muted, textAlign = androidx.compose.ui.text.style.TextAlign.Center)
                    LinearProgressIndicator({ if (need == 0) 1f else (have.toFloat() / need).coerceIn(0f, 1f) }, color = Poko.accent, trackColor = Poko.cream,
                        modifier = Modifier.fillMaxWidth())
                    Text(if (got) "Đã mở khóa từ tiến độ của bạn." else "${vi(have)} / ${vi(need)} · Tiếp tục học để đến cột mốc này.",
                        color = Poko.muted, fontSize = 13.sp, textAlign = androidx.compose.ui.text.style.TextAlign.Center)
                    androidx.compose.material3.Button({ selectedId = null }, colors = androidx.compose.material3.ButtonDefaults.buttonColors(containerColor = Poko.brand),
                        modifier = Modifier.fillMaxWidth()) { Text("Cùng Poko tiếp tục hành trình") }
                }
            }
        }
    }
}

/** Web catalogProgress: items of one level (deduped) and how many have a practiced status under any alias. */
internal fun catalogProgress(items: List<JsonObject>, status: Map<String, JsonElement>, level: String, kind: String): Triple<Int, Int, Int> {
    val unique = LinkedHashMap<String, JsonObject>()
    for (item in items) {
        if (item.str("level").uppercase() != level) continue
        val key = listOf("id", "character", "kanji", "word").map(item::str).firstOrNull { it.isNotEmpty() } ?: continue
        unique[key] = item
    }
    val practicedCount = unique.count { (id, item) ->
        val aliases = if (kind == "kanji") listOf(id, "k_" + id.removePrefix("k_"), id.removePrefix("k_"), item.str("character"), item.str("kanji"))
            else listOf(id, item.str("grammarId"), item.str("sourceGrammarId"))
        aliases.any { it.isNotEmpty() && practiced(status[it]) }
    }
    return Triple(unique.size, practicedCount, if (unique.isEmpty()) 0 else Math.round(practicedCount * 100f / unique.size))
}

private val SKILL_COLORS = listOf(Color(0xFF87C9E3), Color(0xFFB89BEF), Color(0xFFF0BC86))

/** Web ProgressDashboard part="skills": a ring per skill for the target level, with "Tiếp tục". */
@Composable
internal fun ProgressSkills(profile: Profile) {
    val go = LocalGo.current
    val context = androidx.compose.ui.platform.LocalContext.current
    val level = profile.user.str("targetLevel").ifEmpty { "N5" }
    val list = { e: JsonElement -> e.arr().mapNotNull { it.obj() }.takeIf { it.isNotEmpty() } }
    // Server catalog first (?view=progress); offline, the bundled decks like the web's fallback.
    val vocab = rememberData("/api/vocabularies?view=progress", null, list)
    var bundled by remember { androidx.compose.runtime.mutableStateOf<List<JsonObject>?>(null) }
    androidx.compose.runtime.LaunchedEffect(Unit) {
        bundled = Words.all(context).map { JsonObject(mapOf("id" to JsonPrimitive(it.id), "level" to JsonPrimitive(it.level))) }
    }
    val grammar = rememberData("/api/grammars?view=progress", "data/grammars.json", list)
    val kanji = rememberData("/api/kanjis?view=progress", null, list)
    val skills = listOf(
        Triple("Từ vựng", catalogProgress(vocab ?: bundled.orEmpty(), profile.map("vocabStatus"), level, "vocab"), "/tango"),
        Triple("Ngữ pháp", catalogProgress(grammar.orEmpty(), profile.map("grammarStatus"), level, "grammar"), "/grammar"),
        Triple("Kanji", catalogProgress(kanji.orEmpty(), profile.map("kanjiStatus"), level, "kanji"), "/kanji"),
    )
    Card {
        skills.forEachIndexed { i, (name, p, path) ->
            val color = SKILL_COLORS[i]
            Row(Modifier.fillMaxWidth().padding(vertical = 4.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                ProgressRing(p.third, color)
                androidx.compose.foundation.layout.Column(Modifier.weight(1f)) {
                    Text(name, fontSize = 11.sp, fontWeight = FontWeight.Bold, color = androidx.compose.ui.graphics.lerp(color, Poko.ink, 0.55f),
                        modifier = Modifier.clip(RoundedCornerShape(50)).background(color.copy(alpha = 0.13f)).padding(horizontal = 8.dp, vertical = 2.dp))
                    Text("${p.second}/${p.first}", color = Poko.muted, fontSize = 11.sp, modifier = Modifier.padding(top = 4.dp))
                }
                Text("Tiếp tục →", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = Poko.accent, modifier = Modifier.clip(RoundedCornerShape(8.dp)).clickable { go(path) }.padding(6.dp))
            }
        }
    }
}

/** Web ui/ProgressRing: 56 px, 6 px stroke, percent in the middle. */
@Composable
internal fun ProgressRing(percent: Int, color: Color, size: androidx.compose.ui.unit.Dp = 56.dp) {
    val track = Poko.ink.copy(alpha = 0.15f)
    Box(Modifier.size(size), contentAlignment = Alignment.Center) {
        androidx.compose.foundation.Canvas(Modifier.size(size)) {
            val stroke = 6.dp.toPx(); val inset = 4.dp.toPx()
            val arc = androidx.compose.ui.geometry.Size(this.size.width - inset * 2, this.size.height - inset * 2)
            val tl = androidx.compose.ui.geometry.Offset(inset, inset)
            drawArc(track, 0f, 360f, false, tl, arc, style = androidx.compose.ui.graphics.drawscope.Stroke(stroke))
            drawArc(color, -90f, 360f * percent.coerceIn(0, 100) / 100f, false, tl, arc,
                style = androidx.compose.ui.graphics.drawscope.Stroke(stroke, cap = androidx.compose.ui.graphics.StrokeCap.Round))
        }
        Text("$percent%", fontSize = 11.sp, fontWeight = FontWeight.Black)
    }
}

/** Web studyCalendar: the last [length] VN days, oldest first. */
internal fun studyCalendar(days: Set<String>, today: String, length: Int): List<Pair<String, Boolean>> {
    val d0 = Profile.epochDay(today)
    return (0 until length).map { i -> Profile.fromEpochDay(d0 - (length - 1 - i)).let { it to (it in days) } }
}

/** Web ProgressDashboard part="rhythm": "Nhịp học", 28 / 91 days, columns of weeks from Monday. */
@Composable
internal fun StudyRhythm(profile: Profile) {
    var range by androidx.compose.runtime.saveable.rememberSaveable { androidx.compose.runtime.mutableIntStateOf(91) }
    val cal = studyCalendar(profile.list("studyDays").mapNotNull { (it as? JsonPrimitive)?.content }.toSet(), Profile.vnDate(), range)
    val pad = Profile.mondayIndex(cal.first().first)
    val cells: List<Pair<String, Boolean>?> = List(pad) { null } + cal
    Card {
        Row(Modifier.fillMaxWidth().padding(bottom = 8.dp), verticalAlignment = Alignment.CenterVertically) {
            Text("Nhịp học", fontWeight = FontWeight.Bold, fontSize = 14.sp, modifier = Modifier.weight(1f))
            listOf(28, 91).forEach { n ->
                val on = range == n
                Text("$n ngày", fontSize = 10.sp, fontWeight = FontWeight.SemiBold, color = if (on) Poko.accent else Poko.muted,
                    modifier = Modifier.padding(start = 4.dp).clip(RoundedCornerShape(50)).background(if (on) Poko.accent.copy(alpha = .1f) else Color.Transparent)
                        .border(1.dp, if (on) Poko.accent.copy(alpha = .25f) else Poko.line, RoundedCornerShape(50)).clickable { range = n }.padding(horizontal = 8.dp, vertical = 2.dp))
            }
        }
        androidx.compose.foundation.lazy.LazyRow(horizontalArrangement = Arrangement.spacedBy(5.dp)) {
            items(cells.chunked(7).size) { w ->
                androidx.compose.foundation.layout.Column(verticalArrangement = Arrangement.spacedBy(5.dp)) {
                    cells.chunked(7)[w].forEach { c ->
                        Box(Modifier.size(22.dp).then(if (c == null) Modifier else Modifier.clip(RoundedCornerShape(7.dp))
                            .background(if (c.second) Poko.accent.copy(alpha = .18f) else Poko.cream.copy(alpha = .6f))
                            .border(1.dp, if (c.second) Poko.accent.copy(alpha = .4f) else Poko.line.copy(alpha = .3f), RoundedCornerShape(7.dp))
                            .semantics { contentDescription = "${c.first}: ${if (c.second) "đã học" else "chưa ghi nhận"}" }))
                    }
                }
            }
        }
        Row(Modifier.padding(top = 10.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            Box(Modifier.size(7.dp).clip(RoundedCornerShape(2.dp)).background(Poko.accent.copy(alpha = .5f)))
            Text("Ngày có hoạt động đã lưu · giờ Việt Nam", color = Poko.muted, fontSize = 9.sp)
        }
    }
}

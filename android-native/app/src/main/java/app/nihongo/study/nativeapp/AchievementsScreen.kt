package app.nihongo.study.nativeapp

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.background
import androidx.compose.foundation.border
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
    Achievements(items, achievementMetrics(profile), profile.list("unlockedBadges").mapNotNull { (it as? JsonPrimitive)?.content }.toSet(), modifier) {
        WeekStrip(profile)
        StudySummary(profile)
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
                    Text(if (done) "✓" else "·", color = if (done) Color.White else Poko.muted, fontWeight = FontWeight.Bold,
                        textAlign = androidx.compose.ui.text.style.TextAlign.Center,
                        modifier = Modifier.padding(top = 4.dp).size(28.dp).clip(androidx.compose.foundation.shape.CircleShape)
                            .background(if (done) Color(0xFF2DD4BF) else Color.Transparent)
                            .border(1.dp, if (d == today) Color(0xFF2DD4BF) else Poko.line, androidx.compose.foundation.shape.CircleShape).padding(top = 4.dp))
                }
            }
        }
    }
}

/** What has been studied and what is due today, with shortcuts to review. */
@Composable
private fun StudySummary(profile: Profile) {
    val go = LocalGo.current
    val vocab = profile.map("vocabStatus")
    val due = vocab.values.count { Srs.isDue(it as? JsonObject) }
    val grammarDue = profile.map("grammarStatus").values.count { s -> (s as? JsonObject).let { (it.int("srsStage") ?: 0) > 0 && (it.str("nextReview").toLongOrNull() ?: Long.MAX_VALUE) <= System.currentTimeMillis() } }
    Card {
        Text("Ôn hôm nay", fontWeight = FontWeight.Bold)
        Text("Đã ôn ${vocab.size} từ · ${profile.map("kanjiStatus").values.count(::practiced)} kanji · ${profile.map("grammarStatus").size} mẫu ngữ pháp",
            color = Poko.muted, fontSize = 13.sp, modifier = Modifier.padding(top = 2.dp))
        Row(Modifier.padding(top = 8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            androidx.compose.material3.Button({ go("/tango") }, colors = androidx.compose.material3.ButtonDefaults.buttonColors(containerColor = Poko.brand)) {
                Text(if (due > 0) "Ôn $due từ đến hạn" else "Học từ vựng")
            }
            androidx.compose.material3.OutlinedButton({ go("/luyen-dich") }) { Text("Dịch câu") }
        }
        if (grammarDue > 0) Text("$grammarDue mẫu ngữ pháp đến hạn ôn: mở Ngữ pháp và vào Luyện tập.", color = Poko.muted, fontSize = 12.sp, modifier = Modifier.padding(top = 6.dp))
    }
}

@Composable
internal fun Achievements(items: List<JsonObject>, metrics: Map<String, Int>, unlocked: Set<String>, modifier: Modifier, header: @Composable () -> Unit = {}) {
    var category by rememberSaveable { mutableStateOf("all") }
    val chip = FilterChipDefaults.filterChipColors(selectedContainerColor = Poko.brand.copy(alpha = 0.2f))
    val earned = items.filter { it.str("id") in unlocked || (metrics[it.str("metric")] ?: 0) >= (it.int("threshold") ?: 0) }.map { it.str("id") }.toSet()
    val progress = { a: JsonObject -> (metrics[a.str("metric")] ?: 0).toFloat() / (a.int("threshold") ?: 1).coerceAtLeast(1) }
    val next = items.filter { it.str("id") !in earned }.maxByOrNull(progress)
    LazyColumn(modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        item { androidx.compose.foundation.layout.Column(verticalArrangement = Arrangement.spacedBy(8.dp)) { header() } }
        item {
            Text("${earned.size} / ${items.size} huy hiệu", fontSize = 22.sp, fontWeight = FontWeight.ExtraBold)
            LinearProgressIndicator({ earned.size / items.size.coerceAtLeast(1).toFloat() }, color = Poko.brand, trackColor = Poko.card,
                modifier = Modifier.fillMaxWidth().padding(vertical = 8.dp))
            Text("EXP ${metrics["xp"]} · streak ${metrics["streak"]} ngày · ${metrics["days"]} ngày học · ${metrics["vocab"]} từ · ${metrics["kanji"]} kanji · ${metrics["grammar"]} ngữ pháp · ${metrics["tests"]} bài thi",
                color = Poko.muted, fontSize = 13.sp)
        }
        next?.let { n -> item {
            Card {
                Text("MỤC TIÊU GẦN NHẤT", color = Poko.brandDeep, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                Text(n.str("title"), fontWeight = FontWeight.Bold)
                Text("${minOf(n.int("threshold") ?: 0, metrics[n.str("metric")] ?: 0)} / ${n.int("threshold")} · ${n.str("description")}", color = Poko.muted, fontSize = 13.sp)
            }
        } }
        item {
            LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                items(CATEGORIES) { (k, label) -> FilterChip(category == k, { category = k }, { Text(label) }, colors = chip) }
            }
        }
        items(items.filter { category == "all" || it.str("category") == category }, key = { it.str("id") }) { a ->
            val got = a.str("id") in earned
            Card {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(if (got) "🏅" else "🔒", fontSize = 24.sp, modifier = Modifier.padding(end = 12.dp))
                    androidx.compose.foundation.layout.Column(Modifier.weight(1f)) {
                        Text("#${a.int("number")} ${a.str("title")}", fontWeight = FontWeight.Bold, color = if (got) Poko.ink else Poko.muted)
                        Text(a.str("description"), color = Poko.muted, fontSize = 13.sp)
                        if (!got) LinearProgressIndicator({ progress(a).coerceIn(0f, 1f) }, color = Poko.brand, trackColor = Poko.cream,
                            modifier = Modifier.fillMaxWidth().padding(top = 6.dp))
                    }
                    if (got) Text("✓", color = Color(0xFF16A34A), fontWeight = FontWeight.Bold)
                }
            }
        }
    }
}

package app.nihongo.study.nativeapp

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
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
    Achievements(items, achievementMetrics(profile), profile.list("unlockedBadges").mapNotNull { (it as? JsonPrimitive)?.content }.toSet(), modifier)
}

@Composable
internal fun Achievements(items: List<JsonObject>, metrics: Map<String, Int>, unlocked: Set<String>, modifier: Modifier) {
    var category by rememberSaveable { mutableStateOf("all") }
    val chip = FilterChipDefaults.filterChipColors(selectedContainerColor = Poko.brand.copy(alpha = 0.2f))
    val earned = items.filter { it.str("id") in unlocked || (metrics[it.str("metric")] ?: 0) >= (it.int("threshold") ?: 0) }.map { it.str("id") }.toSet()
    val progress = { a: JsonObject -> (metrics[a.str("metric")] ?: 0).toFloat() / (a.int("threshold") ?: 1).coerceAtLeast(1) }
    val next = items.filter { it.str("id") !in earned }.maxByOrNull(progress)
    LazyColumn(modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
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

package app.nihongo.study.nativeapp

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject

data class Grammar(
    val id: String, val level: String, val lesson: Int, val lessonName: String,
    val structure: String, val meaning: String, val explanation: String,
    val example: String, val exampleVi: String, val mergedIds: List<String> = emptyList(),
) {
    /** Same lookup as the web: own id, merged ids, then the structure text. */
    fun aiIn(ai: JsonObject?): JsonObject? = ai?.let { m ->
        (listOf(id) + mergedIds + structure + structure.replace(Regex("[〜~]"), "")).firstNotNullOfOrNull { m[it].obj() }
    }
}

private fun parseGrammars(e: JsonElement) = e.arr().mapNotNull { it.obj() }.map { o ->
    Grammar(o.str("id"), o.str("level").ifEmpty { "N5" }, o.int("lessonNumber") ?: 0, o.str("lessonName"),
        o.str("structure"), o.str("meaning"), o.str("explanation"), o.str("exampleSentence"), o.str("exampleTranslation"),
        o.strs("mergedIds"))
}

private val GRAMMAR_LEVELS = listOf("N5", "N4", "N3", "N2", "N1")

@Composable
fun GrammarScreen(modifier: Modifier) {
    val local = rememberData(null, "data/grammars.json", ::parseGrammars)
    val remote = rememberData("/api/grammars", null, ::parseGrammars)
    val ai = rememberData("/api/grammar/all-ai-contents", "data/grammar-ai.json") { e ->
        val o = e.obj()
        (o?.get("data") as? JsonObject) ?: o
    }
    // Same rule as the web: levels the site has come from the site, the others from the bundled list.
    val all = remember(local, remote) {
        val r = remote.orEmpty(); val levels = r.map { it.level }.toSet()
        r + local.orEmpty().filter { it.level !in levels }
    }
    var level by rememberSaveable { mutableStateOf("N5") }
    var lesson by rememberSaveable { mutableStateOf(-1) }
    var openId by rememberSaveable { mutableStateOf<String?>(null) }

    var practice by rememberSaveable { mutableStateOf(false) }
    val open = all.firstOrNull { it.id == openId }
    if (open != null) {
        BackHandler { if (practice) practice = false else openId = null }
        if (practice) GrammarPractice(open, modifier) else GrammarDetail(open, open.aiIn(ai), modifier) { practice = true }
        return
    }
    val ofLevel = all.filter { it.level == level }
    val lessons = ofLevel.groupBy { it.lesson }.toSortedMap()
    if (lesson in lessons) BackHandler { lesson = -1 }

    Column(modifier.fillMaxSize()) {
        LazyRow(contentPadding = PaddingValues(16.dp, 8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            items(GRAMMAR_LEVELS) { l ->
                FilterChip(selected = level == l, onClick = { level = l; lesson = -1 }, label = { Text(l) },
                    colors = FilterChipDefaults.filterChipColors(selectedContainerColor = Poko.brand.copy(alpha = 0.2f)))
            }
        }
        LazyColumn(contentPadding = PaddingValues(16.dp, 4.dp, 16.dp, 16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            val points = lessons[lesson]
            if (points == null) {
                items(lessons.entries.toList(), key = { it.key }) { (n, list) ->
                    Card(onClick = { lesson = n }) {
                        Text("Bài $n", color = Poko.brandDeep, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                        Text(list.first().lessonName.ifEmpty { "Bài $n" }, fontWeight = FontWeight.Bold, fontSize = 16.sp)
                        Text(list.joinToString(" · ") { it.structure }, color = Poko.muted, fontSize = 13.sp, maxLines = 2,
                            style = TextStyle(localeList = JaLocale))
                    }
                }
            } else {
                item { TextButton(onClick = { lesson = -1 }) { Text("‹ Các bài $level") } }
                items(points, key = { it.id }) { g ->
                    Card(onClick = { openId = g.id }) {
                        Text(g.structure, fontWeight = FontWeight.Bold, fontSize = 17.sp, style = TextStyle(localeList = JaLocale))
                        Text(g.meaning, color = Poko.muted, fontSize = 14.sp)
                    }
                }
            }
        }
    }
}

@Composable
fun Card(onClick: (() -> Unit)? = null, content: @Composable () -> Unit) {
    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(18.dp)).background(Poko.card)
        .then(if (onClick != null) Modifier.clickable(onClick = onClick) else Modifier).padding(16.dp)) { content() }
}

@Composable
internal fun GrammarDetail(g: Grammar, ai: JsonObject?, modifier: Modifier, onPractice: (() -> Unit)? = null) {
    val speech = LocalSpeech.current
    val ja = TextStyle(localeList = JaLocale)
    Column(modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(20.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        Text("${g.level} · Bài ${g.lesson}", color = Poko.brandDeep, fontWeight = FontWeight.Bold, fontSize = 13.sp)
        androidx.compose.foundation.layout.Row(verticalAlignment = androidx.compose.ui.Alignment.CenterVertically) {
            Text(g.structure, fontSize = 24.sp, fontWeight = FontWeight.ExtraBold, style = ja, modifier = Modifier.weight(1f, fill = false))
            AiAnalyzeButton("grammar", g.structure, "${g.meaning}${if (g.level.isNotEmpty()) " (${g.level})" else ""}")
        }
        Text(g.meaning, fontSize = 17.sp)
        onPractice?.let { androidx.compose.material3.Button(it, colors = androidx.compose.material3.ButtonDefaults.buttonColors(containerColor = Poko.brand)) { Text("✍️ Luyện tập mẫu này", fontWeight = FontWeight.Bold) } }
        val overview = ai.str("overview")
        Section("Giải thích") { Text(overview.ifEmpty { g.explanation }, fontSize = 15.sp, lineHeight = 22.sp) }
        ai?.get("formationRules").arr().mapNotNull { it.obj() }.takeIf { it.isNotEmpty() }?.let { rules ->
            Section("Cách ghép") {
                rules.forEach { r ->
                    Text(r.str("partOfSpeech"), fontWeight = FontWeight.Bold, fontSize = 14.sp)
                    Text(r.str("rule"), fontSize = 15.sp, style = ja)
                    if (r.str("example").isNotEmpty()) Text(r.str("example"), color = Poko.brandDeep, fontSize = 15.sp, style = ja,
                        modifier = Modifier.padding(bottom = 8.dp))
                }
            }
        }
        val usage = ai?.get("usageGuide").obj()
        usage.strs("whenToUse").takeIf { it.isNotEmpty() }?.let { l -> Section("Khi nào dùng") { l.forEach { Text("• $it", fontSize = 14.sp) } } }
        usage.strs("whenNotToUse").takeIf { it.isNotEmpty() }?.let { l -> Section("Không dùng khi") { l.forEach { Text("• $it", fontSize = 14.sp) } } }
        val examples = ai?.get("examples").arr().mapNotNull { it.obj() }
            .map { (it.str("japanese").ifEmpty { it.str("jp") }) to (it.str("vietnamese").ifEmpty { it.str("vi") }) }
            .filter { it.first.isNotEmpty() }
            .ifEmpty { listOf(g.example.replace("|", "") to g.exampleVi) }
        Section("Ví dụ") {
            examples.forEach { (jp, vi) ->
                Row(Modifier.fillMaxWidth().clickable { speech.say(jp) }.padding(vertical = 6.dp)) {
                    Column(Modifier.weight(1f)) {
                        Text(jp, fontSize = 17.sp, style = ja)
                        if (vi.isNotEmpty()) Text(vi, color = Poko.muted, fontSize = 14.sp)
                    }
                    Text("🔊", modifier = Modifier.padding(start = 8.dp))
                }
            }
        }
        ai.strs("notes").takeIf { it.isNotEmpty() }?.let { l -> Section("Lưu ý") { l.forEach { Text("• $it", fontSize = 14.sp) } } }
        ai.str("memoryTip").takeIf { it.isNotEmpty() }?.let { Section("Mẹo nhớ") { Text(it, fontSize = 14.sp) } }
    }
}

@Composable
fun Section(title: String, content: @Composable () -> Unit) {
    Column(Modifier.fillMaxWidth().background(Poko.card, RoundedCornerShape(18.dp)).padding(16.dp)) {
        Text(title, fontWeight = FontWeight.Bold, color = Poko.brandDeep, fontSize = 13.sp, modifier = Modifier.padding(bottom = 6.dp))
        content()
    }
}

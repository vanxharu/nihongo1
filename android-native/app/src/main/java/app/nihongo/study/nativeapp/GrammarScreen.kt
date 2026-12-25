package app.nihongo.study.nativeapp

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.Alignment
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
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

internal fun parseGrammars(e: JsonElement) = e.arr().mapNotNull { it.obj() }.map { o ->
    Grammar(o.str("id"), o.str("level").ifEmpty { "N5" }, o.int("lessonNumber") ?: 0, o.str("lessonName"),
        o.str("structure"), o.str("meaning"), o.str("explanation"), o.str("exampleSentence"), o.str("exampleTranslation"),
        o.strs("mergedIds"))
}

/** Web TheoryHub: lessons per level (N4 is 26–50, N5 1–25, N3 1–20). */
private val HUB_LEVELS = listOf("N5", "N4", "N3")
internal fun lessonRange(level: String) = when (level) { "N4" -> 26..50; "N5" -> 1..25; else -> 1..20 }
internal fun shortTheme(t: String) = t.replace(Regex("""\s*\(.*$"""), "")
internal fun inLesson(g: Grammar, level: String, n: Int) = g.level == level && (g.lesson == n || Regex("Bài $n(?!\\d)").containsMatchIn(g.lessonName))

/** web getGrammarStatusWithAliases: own id, then merged ids. */
internal fun grammarStatus(map: JsonObject, g: Grammar): JsonElement? = map[g.id] ?: g.mergedIds.firstNotNullOfOrNull { map[it] }
internal fun grammarDone(s: JsonElement?): Boolean = when (s) {
    is JsonPrimitive -> s.booleanOrNull == true
    is JsonObject -> (s.int("correctCount") ?: 0) > 0 || s.str("state") in setOf("mastered", "learned")
    else -> false
}
internal fun grammarDue(s: JsonElement?, now: Long = System.currentTimeMillis()) = (s as? JsonObject)?.let { (it.int("srsStage") ?: 0) > 0 && (it.str("nextReview").toLongOrNull() ?: Long.MAX_VALUE) <= now } == true

/** Web handleToggleSrsReview: on = first review tomorrow as if just learned; off = out of the schedule. */
internal fun grammarSrsToggle(raw: JsonElement?, id: String, now: Long = System.currentTimeMillis()): JsonObject {
    val cur = (raw as? JsonObject) ?: buildJsonObject { put("id", id); put("correctCount", if ((raw as? JsonPrimitive)?.booleanOrNull == true) 1 else 0); put("incorrectCount", 0); put("srsStage", 0); put("state", "new"); put("isBookmarked", false) }
    val on = (cur.int("srsStage") ?: 0) == 0
    val srs = if (on) Srs.review(null, true, now).let { r -> mapOf("srsStage" to JsonPrimitive((r.int("repetitions") ?: 0) + 1), "srsInterval" to JsonPrimitive(r.int("interval") ?: 1),
        "srsEase" to (r["easeFactor"] ?: JsonPrimitive(2.5)), "nextReview" to JsonPrimitive(Srs.parseIso(r.str("nextReviewDate")) ?: now)) }
        else mapOf("srsStage" to JsonPrimitive(0), "nextReview" to JsonNull)
    return JsonObject(cur + srs + mapOf("lastReviewed" to JsonPrimitive(now), "state" to JsonPrimitive(if (on) "learning" else "new")))
}
internal fun grammarBookmark(raw: JsonElement?, id: String): JsonObject {
    val cur = (raw as? JsonObject) ?: buildJsonObject { put("id", id); put("correctCount", if ((raw as? JsonPrimitive)?.booleanOrNull == true) 1 else 0); put("incorrectCount", 0); put("srsStage", 0); put("state", "new"); put("isBookmarked", false) }
    return JsonObject(cur + ("isBookmarked" to JsonPrimitive(cur.str("isBookmarked") != "true")))
}

@Composable
fun GrammarScreen(modifier: Modifier) {
    val local = rememberData(null, "data/grammars.json", ::parseGrammars)
    val remote = rememberData("/api/grammars", null, ::parseGrammars)
    val ai = rememberData("/api/grammar/all-ai-contents", "data/grammar-ai.json") { e ->
        val o = e.obj()
        (o?.get("data") as? JsonObject) ?: o
    }
    val themes = rememberData(null, "data/grammar-themes.json") { it.obj() }
    // Same rule as the web: levels the site has come from the site, the others from the bundled list.
    val all = remember(local, remote) {
        val r = remote.orEmpty(); val levels = r.map { it.level }.toSet()
        r + local.orEmpty().filter { it.level !in levels }
    }
    val profile = LocalProfile.current
    val context = androidx.compose.ui.platform.LocalContext.current
    val target = profile.user.str("targetLevel").ifEmpty { "N5" }
    var level by rememberSaveable { mutableStateOf(target) }
    var lesson by rememberSaveable { mutableStateOf(-1) }
    var openId by rememberSaveable { mutableStateOf<String?>(null) }
    var practice by rememberSaveable { mutableStateOf(false) }
    // web /bunpo/3?cap=N3: lesson 3 of N3; without cap, lessons from 26 are N4 and the rest N5.
    LaunchedEffect(deepLink.value) {
        takeDeep("/bunpo/")?.let { p -> p.removePrefix("/bunpo/").substringBefore('?').toIntOrNull()?.let { n ->
            level = queryParam(p, "cap")?.takeIf { it in listOf("N5", "N4", "N3", "N2", "N1") } ?: if (n >= 26) "N4" else "N5"
            openId = null; lesson = n
        } }
    }
    val ui = remember { context.getSharedPreferences("ui", 0) }
    // A grammar lesson, pattern or practice makes grammar the last Lý thuyết part (the hub's Tiếp tục card).
    LaunchedEffect(lesson >= 0 || openId != null) { if (lesson >= 0 || openId != null) ui.edit().putString("theory_last", "grammar").apply() }
    var furigana by remember { mutableStateOf(ui.getBoolean("jlpt_mindmap_furigana", true)) }
    val toggleFurigana = { furigana = !furigana; ui.edit().putBoolean("jlpt_mindmap_furigana", furigana).apply() }
    val status = profile.map("grammarStatus")
    val due = all.filter { grammarDue(grammarStatus(status, it)) }
    val open = all.firstOrNull { it.id == openId }
    val lessonPoints = all.filter { inLesson(it, level, lesson) }.distinctBy { it.id }
    val theme: (String, Int) -> String = { l, n -> themes?.get(l).obj().str(n.toString()).ifEmpty { "Bài $n" } }

    if (open != null) {
        BackHandler { if (practice) practice = false else openId = null }
        if (practice) GrammarPractice(open, modifier, furigana, toggleFurigana) { practice = false }
        else GrammarDetail(open, open.aiIn(ai), modifier, onPractice = { practice = true },
            lessonPoints = all.filter { inLesson(it, open.level, open.lesson) }.distinctBy { it.id }, furigana = furigana, onFurigana = toggleFurigana,
            onBack = { openId = null; level = open.level; lesson = open.lesson }, onOpen = { openId = it.id })
        return
    }
    if (lesson >= 0) {
        BackHandler { lesson = -1 }
        GrammarLesson(level, lesson, theme, lessonPoints, due, furigana, toggleFurigana, modifier,
            onBack = { lesson = -1 }, onNext = { lesson = it }, onOpen = { openId = it.id; practice = false }, onPractice = { openId = it.id; practice = true })
        return
    }
    TheoryHub(level, all, due, theme, modifier, onLevel = { level = it }, onLesson = { lesson = it },
        onReview = { due.firstOrNull()?.let { openId = it.id; practice = true } })
}

@Composable
private fun Bar(pct: Float, modifier: Modifier = Modifier.fillMaxWidth(), color: androidx.compose.ui.graphics.Color = Poko.brand, height: androidx.compose.ui.unit.Dp = 6.dp) =
    Box(modifier.height(height).clip(RoundedCornerShape(99.dp)).background(Poko.soft)) { Box(Modifier.fillMaxWidth(pct.coerceIn(0f, 1f)).height(height).clip(RoundedCornerShape(99.dp)).background(color)) }

/** web grammar/TheoryHub.tsx: greeting, Học tiếp, Chuỗi ngày, Ngữ pháp cần ôn, the four theory parts, the lesson grid. */
@Composable
internal fun TheoryHub(level: String, all: List<Grammar>, due: List<Grammar>, theme: (String, Int) -> String, modifier: Modifier,
                      onLevel: (String) -> Unit, onLesson: (Int) -> Unit, onReview: () -> Unit) {
    val profile = LocalProfile.current
    val go = LocalGo.current
    val status = profile.map("grammarStatus")
    val levels = HUB_LEVELS.filter { l -> l == level || all.any { it.level == l } }
    val levelPoints = all.filter { it.level == level }.distinctBy { it.id }
    val lessons = lessonRange(level).map { n -> val items = levelPoints.filter { it.lesson == n }; Triple(n, items, items.count { grammarDone(grammarStatus(status, it)) }) }
    val total = levelPoints.size
    val doneTotal = lessons.sumOf { it.third }
    val pct = if (total > 0) Math.round(doneTotal * 100f / total) else 0
    val current = lessons.firstOrNull { it.second.isNotEmpty() && it.third < it.second.size }
    val nextPoint = current?.second?.firstOrNull { !grammarDone(grammarStatus(status, it)) }
    val name = profile.user.str("name").trim().split(Regex("\\s+")).lastOrNull().orEmpty()
    val tangoLessons = rememberData(null, "data/tango-lessons.json") { parseLessons(it) }
    val ui = androidx.compose.ui.platform.LocalContext.current.getSharedPreferences("ui", 0)
    val vocab = vocabResume(ui.getString("theory_last", null), ui.getString("tango_level", null), ui.getString("tango_mode", null),
        { ui.getString("tango_lesson_$it", null) }, tangoLessons.orEmpty())
    val cats = listOf(Triple("Ngữ pháp", "Mẫu câu theo bài", Color(if (Poko.dark) 0xFF2DD4BF else 0xFF0F9488)) to "/bunpo",
        Triple("Từ vựng", "Tango theo chủ đề", Color(if (Poko.dark) 0xFFFBBF24 else 0xFFD97706)) to "/tango",
        Triple("Kanji", "Âm đọc, từ ghép, viết Hán", Color(if (Poko.dark) 0xFFD8B4FE else 0xFFA855F7)) to "/kanji",
        Triple("Kính ngữ", "Tôn kính, khiêm nhường", Color(if (Poko.dark) 0xFFFDA4AF else 0xFFE11D48)) to "/kinh-ngu")
    val icons = listOf(Lucide.BookOpen, Lucide.Languages, Lucide.PenLine, Lucide.HandHeart)
    val cardShape = RoundedCornerShape(16.dp)
    @Composable fun Ico(i: Int, size: androidx.compose.ui.unit.Dp) = Box(Modifier.size(size).clip(RoundedCornerShape(12.dp)).background(cats[i].first.third), contentAlignment = Alignment.Center) {
        androidx.compose.material3.Icon(icons[i], null, tint = if (Poko.dark) Color(0xFF1B2030) else Color.White, modifier = Modifier.size(size * 0.5f)) }
    LazyColumn(modifier.fillMaxSize(), contentPadding = PaddingValues(12.dp, 12.dp, 12.dp, 24.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        item {
            Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(20.dp)).background(Poko.raised).border(1.dp, Poko.line, RoundedCornerShape(20.dp)).padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Column {
                    Text("Lý thuyết", color = Poko.muted, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                    Text(if (name.isNotEmpty()) "Chào $name, hôm nay học tiếp nhé!" else "Hôm nay học tiếp nhé!", color = Poko.ink, fontWeight = FontWeight.ExtraBold, fontSize = 20.sp, lineHeight = 26.sp)
                }
                if (vocab != null) Column(Modifier.fillMaxWidth().clip(cardShape).background(Poko.card).border(1.dp, Poko.line, cardShape).padding(14.dp, 12.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Ico(1, 40.dp)
                        Column(Modifier.weight(1f).padding(start = 12.dp)) {
                            Text("Tiếp tục · Từ vựng ${vocab.level} · ${vocab.modeName}", color = Poko.muted, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                            Text(vocab.lesson, color = Poko.ink, fontWeight = FontWeight.ExtraBold, fontSize = 15.sp, maxLines = 1,
                                overflow = TextOverflow.Ellipsis, style = TextStyle(localeList = JaLocale), modifier = Modifier.padding(vertical = 2.dp))
                        }
                    }
                    // TangoDeck reopens its saved level, lesson and mode.
                    Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(Poko.brand).clickable(role = Role.Button) { go("/tango") }.padding(10.dp),
                        horizontalArrangement = Arrangement.Center, verticalAlignment = Alignment.CenterVertically) {
                        Text(if (vocab.exercise) "▶  Làm bài tiếp" else "▶  Học tiếp", color = Poko.onBrand, fontWeight = FontWeight.Bold, fontSize = 14.sp)
                    }
                } else if (current != null) Column(Modifier.fillMaxWidth().clip(cardShape).background(Poko.card).border(1.dp, Poko.line, cardShape).padding(14.dp, 12.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Ico(0, 40.dp)
                        Column(Modifier.weight(1f).padding(start = 12.dp)) {
                            Text("Tiếp tục · Ngữ pháp $level · Bài ${current.first}", color = Poko.muted, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                            Text(nextPoint?.structure ?: shortTheme(theme(level, current.first)), color = Poko.ink, fontWeight = FontWeight.ExtraBold, fontSize = 15.sp, maxLines = 1,
                                overflow = TextOverflow.Ellipsis, style = TextStyle(localeList = JaLocale), modifier = Modifier.padding(vertical = 2.dp))
                            Bar(current.third.toFloat() / current.second.size)
                        }
                    }
                    Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(Poko.brand).clickable(role = Role.Button) { onLesson(current.first) }.padding(10.dp),
                        horizontalArrangement = Arrangement.Center, verticalAlignment = Alignment.CenterVertically) {
                        Text("▶  Học tiếp", color = Poko.onBrand, fontWeight = FontWeight.Bold, fontSize = 14.sp)
                    }
                }
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    val stat = Modifier.weight(1f).clip(RoundedCornerShape(14.dp)).background(Poko.card).border(1.dp, Poko.line, RoundedCornerShape(14.dp))
                    Column(stat.padding(16.dp, 12.dp)) {
                        Text("Chuỗi ngày", color = Poko.muted, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                        Text("🔥 ${profile.streak}", color = Poko.ink, fontWeight = FontWeight.ExtraBold, fontSize = 22.sp)
                    }
                    Column(stat.clickable(enabled = due.isNotEmpty(), role = Role.Button, onClick = onReview).padding(16.dp, 12.dp)
                        .a11y(if (due.isNotEmpty()) "Ôn ngay: ${due[0].structure}" else "Chưa có mẫu đến hạn ôn")) {
                        Text("Ngữ pháp cần ôn", color = Poko.muted, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                        Text("↻ ${due.size}", color = Poko.ink, fontWeight = FontWeight.ExtraBold, fontSize = 22.sp)
                    }
                }
            }
        }
        item {
            Column(Modifier.semantics { contentDescription = "Các phần lý thuyết" }, verticalArrangement = Arrangement.spacedBy(10.dp)) {
                cats.chunked(2).forEachIndexed { r, row -> Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    row.forEachIndexed { c, (t, path) -> val i = r * 2 + c; val on = i == 0
                        Column(Modifier.weight(1f).clip(cardShape).background(Poko.card).border(if (on) 2.dp else 1.dp, if (on) Poko.brand else Poko.line, cardShape)
                            .clickable(role = Role.Button) { if (!on) go(path) }.padding(12.dp)) {
                            Ico(i, 34.dp)
                            Text(t.first, color = Poko.ink, fontWeight = FontWeight.ExtraBold, fontSize = 14.sp, modifier = Modifier.padding(top = 8.dp, bottom = 8.dp))
                            if (on) {
                                Row { Text("$doneTotal/$total mẫu $level", color = Poko.muted, fontSize = 12.sp, fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f)); Text("$pct%", color = Poko.muted, fontSize = 12.sp, fontWeight = FontWeight.Bold) }
                                Bar(maxOf(pct, 2) / 100f, Modifier.fillMaxWidth().padding(top = 6.dp))
                            } else Text("Mở ›", color = Poko.brand, fontSize = 12.5.sp, fontWeight = FontWeight.Bold)
                        }
                    }
                } }
            }
        }
        item {
            Row(Modifier.fillMaxWidth().padding(top = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                Text("Ngữ pháp $level · ${lessons.size} bài", color = Poko.ink, fontWeight = FontWeight.ExtraBold, fontSize = 16.sp, modifier = Modifier.weight(1f))
                Row(Modifier.semantics { contentDescription = "Cấp độ" }, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    levels.forEach { l -> val on = l == level
                        Text(l, color = if (on) Poko.onBrand else Poko.muted, fontWeight = FontWeight.Bold, fontSize = 13.sp, modifier = Modifier.clip(RoundedCornerShape(99.dp))
                            .background(if (on) Poko.brand else Poko.card).border(1.dp, if (on) Poko.brand else Poko.line, RoundedCornerShape(99.dp)).clickable(role = Role.Button) { onLevel(l) }.padding(14.dp, 6.dp))
                    }
                }
            }
        }
        items(lessons.chunked(2)) { row ->
            Row(Modifier.height(IntrinsicSize.Min), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                row.forEach { (n, items, done) ->
                    val complete = items.isNotEmpty() && done == items.size
                    val cur = current?.first == n
                    Column(Modifier.weight(1f).fillMaxHeight().heightIn(min = 104.dp).clip(cardShape).background(if (complete) Poko.successSoft else Poko.card)
                        .border(if (cur) 2.dp else 1.dp, when { cur -> Poko.brand; complete -> Color.Transparent; else -> Poko.line }, cardShape)
                        .clickable(role = Role.Button) { onLesson(n) }.padding(14.dp, 12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text("第${n}課", color = when { complete -> Poko.success; cur -> Poko.brand; else -> Poko.muted }, fontWeight = FontWeight.ExtraBold, fontSize = 12.sp, style = TextStyle(localeList = JaLocale), modifier = Modifier.weight(1f))
                            if (complete) Text("✓", color = Poko.success, fontWeight = FontWeight.Black, fontSize = 14.sp, modifier = Modifier.a11y("Đã học xong"))
                            else if (cur) Text("Đang học", color = Poko.onBrand, fontSize = 11.sp, fontWeight = FontWeight.Bold, modifier = Modifier.background(Poko.brand, RoundedCornerShape(99.dp)).padding(8.dp, 2.dp))
                        }
                        Text(shortTheme(theme(level, n)), color = Poko.ink, fontWeight = FontWeight.Bold, fontSize = 13.sp, lineHeight = 17.sp, modifier = Modifier.weight(1f))
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            if (items.isNotEmpty() && items.size <= 6) Row(Modifier.weight(1f), horizontalArrangement = Arrangement.spacedBy(3.dp)) {
                                items.indices.forEach { i -> Box(Modifier.size(14.dp, 4.dp).clip(RoundedCornerShape(2.dp)).background(if (i < done) (if (complete) Poko.success else Poko.brand) else Poko.line)) }
                            } else Box(Modifier.weight(1f)) { Bar(if (items.isEmpty()) 0f else done.toFloat() / items.size, Modifier.width(56.dp), height = 4.dp) }
                            Text(if (items.isNotEmpty()) "$done/${items.size} mẫu" else "Chưa có mẫu", color = Poko.muted, fontSize = 11.5.sp)
                        }
                    }
                }
                if (row.size == 1) Box(Modifier.weight(1f))
            }
        }
    }
}

/** web grammar/GrammarLessonDetailView.tsx: Quay lại, next lesson link, title, Furigana, pattern cards with explanation and example. */
@Composable
internal fun GrammarLesson(level: String, n: Int, theme: (String, Int) -> String, points: List<Grammar>, due: List<Grammar>, furigana: Boolean, onFurigana: () -> Unit, modifier: Modifier,
                          onBack: () -> Unit, onNext: (Int) -> Unit, onOpen: (Grammar) -> Unit, onPractice: (Grammar) -> Unit) {
    val maxLesson = when (level) { "N4" -> 50; "N5" -> 25; else -> 53 }
    val ja = TextStyle(localeList = JaLocale)
    LazyColumn(modifier.fillMaxSize(), contentPadding = PaddingValues(12.dp, 16.dp, 12.dp, 24.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        if (due.isNotEmpty()) item {
            Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(Poko.tint).border(1.dp, Poko.brand.copy(alpha = 0.4f), RoundedCornerShape(12.dp))
                .clickable(role = Role.Button) { onPractice(due[0]) }.padding(14.dp, 10.dp)) {
                Text("${due.size} mẫu ngữ pháp đến hạn ôn hôm nay", color = Poko.ink, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                Text("Ôn ngay: ${due[0].structure}", color = Poko.brand, fontSize = 12.sp, style = ja)
            }
        }
        item {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("‹ Quay lại", color = Poko.info, fontSize = 13.sp, fontWeight = FontWeight.Medium, modifier = Modifier.clickable(role = Role.Button, onClick = onBack).padding(vertical = 4.dp))
                Box(Modifier.weight(1f))
                if (n < maxLesson) Text("Bài ${n + 1} · ${theme(level, n + 1)} ›", color = Poko.info, fontSize = 13.sp, fontWeight = FontWeight.Medium, maxLines = 1, overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.widthIn(max = 240.dp).clickable(role = Role.Button) { onNext(n + 1) }.padding(vertical = 4.dp))
            }
        }
        item {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Row(verticalAlignment = Alignment.CenterVertically) { PokoMascot(0, 32.dp)
                        Text("Ngữ pháp $level - 第${n}課", color = Poko.ink, fontWeight = FontWeight.Bold, fontSize = 21.sp, modifier = Modifier.padding(start = 10.dp)) }
                    Text("Bài $n · ${theme(level, n)}", color = Poko.muted, fontSize = 13.sp, modifier = Modifier.padding(top = 4.dp))
                }
                FuriganaToggle(furigana, onFurigana)
            }
        }
        if (points.isEmpty()) item { Text("Bài này chưa có mẫu ngữ pháp.", color = Poko.muted, fontSize = 14.sp, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth().padding(vertical = 40.dp)) }
        items(points, key = { it.id }) { g ->
            Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(9.dp)).background(Poko.card).border(1.dp, Poko.line, RoundedCornerShape(9.dp))) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f).clickable(role = Role.Button) { onOpen(g) }.padding(15.dp)) {
                        Text(g.structure, color = Poko.ink, fontWeight = FontWeight.Bold, fontSize = 15.sp, lineHeight = 24.sp, style = ja)
                        Text(g.meaning, color = Poko.muted, fontSize = 12.sp, lineHeight = 18.sp, modifier = Modifier.padding(top = 4.dp))
                    }
                    Text("›", color = Poko.muted, fontSize = 18.sp)
                    Box(Modifier.padding(start = 8.dp, end = 10.dp).size(32.dp).clip(RoundedCornerShape(8.dp)).background(Poko.brand).clickable(role = Role.Button) { onPractice(g) }
                        .a11y("Luyện tập: ${g.structure}"), contentAlignment = Alignment.Center) { Text("✎", color = Poko.onBrand, fontSize = 15.sp) }
                }
                if (g.explanation.isNotEmpty() || g.example.isNotEmpty()) Column(Modifier.padding(15.dp, 0.dp, 15.dp, 15.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (g.explanation.isNotEmpty()) Text(g.explanation, color = Poko.ink.copy(alpha = 0.85f), fontSize = 12.sp, lineHeight = 19.sp)
                    if (g.example.isNotEmpty()) Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(8.dp)).background(Poko.soft).border(1.dp, Poko.line, RoundedCornerShape(8.dp)).padding(12.dp, 8.dp)) {
                        FuriganaSentence(g.example.replace("|", ""), furigana, 14.sp)
                        if (g.exampleVi.isNotEmpty()) Text(g.exampleVi, color = Poko.muted, fontSize = 12.sp, modifier = Modifier.padding(top = 2.dp))
                    }
                }
            }
        }
    }
}

@Composable
private fun FuriganaToggle(on: Boolean, onClick: () -> Unit) = Text((if (on) "👁 " else "🙈 ") + "Furigana", color = if (on) Poko.brand else Poko.muted, fontSize = 12.sp, fontWeight = FontWeight.Medium,
    modifier = Modifier.clip(RoundedCornerShape(8.dp)).background(if (on) Poko.tint else Poko.soft).border(1.dp, if (on) Poko.brand else Poko.line, RoundedCornerShape(8.dp))
        .clickable(role = Role.Switch, onClick = onClick).padding(10.dp, 6.dp))

private val furiCache = androidx.compose.runtime.snapshots.SnapshotStateMap<String, List<Ruby>>()

/** web JapaneseFuriganaText: readings from /api/furigana, once per sentence; plain text while loading or offline. */
@Composable
internal fun FuriganaSentence(text: String, on: Boolean, size: androidx.compose.ui.unit.TextUnit = 16.sp) {
    val api = LocalApi.current
    if (on && text.any { it in '\u4e00'..'\u9fff' } && text !in furiCache) LaunchedEffect(text) {
        runCatching { kotlinx.serialization.json.Json.parseToJsonElement(api.post("/api/furigana", JsonObject(mapOf("text" to JsonPrimitive(text))).toString())).obj().str("furiganaHtml") }
            .getOrNull()?.takeIf { it.isNotEmpty() }?.let { furiCache[text] = parseFuriganaHtml(it) }
    }
    val r = furiCache[text]
    if (on && r != null) RubyText(r, size = size, color = Poko.ink, rubyColor = Poko.furigana)
    else Text(text, color = Poko.ink, fontSize = size, lineHeight = size * 1.6f, style = TextStyle(localeList = JaLocale))
}

@Composable
fun Card(onClick: (() -> Unit)? = null, content: @Composable () -> Unit) {
    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(18.dp)).background(Poko.card)
        .then(if (onClick != null) Modifier.clickable(onClick = onClick) else Modifier).padding(16.dp)) { content() }
}

/** web grammar/GrammarPointDetailView.tsx: back to the lesson, Furigana, Làm bài tập, ghi nhớ / lặp lại ngắt quãng, the four cards, examples, related, reading EXP, next. */
@OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)
@Composable
internal fun GrammarDetail(g: Grammar, ai: JsonObject?, modifier: Modifier, onPractice: (() -> Unit)? = null, lessonPoints: List<Grammar> = emptyList(),
                           furigana: Boolean = true, onFurigana: () -> Unit = {}, onBack: (() -> Unit)? = null, onOpen: (Grammar) -> Unit = {}) {
    val speech = LocalSpeech.current
    val profile = LocalProfile.current
    val ja = TextStyle(localeList = JaLocale)
    val st = grammarStatus(profile.map("grammarStatus"), g) as? JsonObject
    val bookmarked = st?.str("isBookmarked") == "true"
    val stage = st?.int("srsStage") ?: 0
    val idx = lessonPoints.indexOfFirst { it.id == g.id || it.id in g.mergedIds }
    val next = lessonPoints.getOrNull(idx + 1)?.takeIf { idx >= 0 }
    val related = lessonPoints.filter { it.id != g.id && it.id !in g.mergedIds }.take(3)
    val usage = ai?.get("usageGuide").obj()
    // Web bug fixed here: the web shows stock bullets even when the AI content has usage notes; the app uses them first.
    val meaning = ai.strs("explanationBullets").ifEmpty { listOfNotNull(g.explanation.ifEmpty { null } ?: ai.str("overview").ifEmpty { null }) }
        .ifEmpty { listOf("「${g.structure}」 ${g.meaning.ifEmpty { "diễn đạt ý nghĩa ngữ pháp quan trọng trong tiếng Nhật" }}.", "Thường dùng trong các cuộc trò chuyện hàng ngày để truyền đạt thông điệp tự nhiên và chính xác.") }
    val usageBullets = ai.strs("usageBullets").ifEmpty { usage.strs("whenToUse") }
        .ifEmpty { listOf("Sử dụng trong giao tiếp hàng ngày và văn viết phù hợp với cấp độ bài học.", "Chú ý chia thể động từ/tính từ chính xác trước khi kết hợp với mẫu câu.") }
    val notes = ai.strs("notesBullets").ifEmpty { ai.strs("notes") }
        .ifEmpty { listOf("Tránh nhầm lẫn với các mẫu câu có cách kết hợp tương tự.", "Lưu ý các trường hợp bất quy tắc của động từ và tính từ đuôi な / danh từ.") }
    val rules = ai?.get("formationRules").arr().mapNotNull { it.obj() }
    val examples = buildList {
        if (g.example.isNotEmpty() && g.exampleVi.isNotEmpty()) add(g.example.replace("|", "") to g.exampleVi)
        ai?.get("examples").arr().mapNotNull { it.obj() }.forEach { e -> val jp = e.str("japanese"); val vi = e.str("vietnamese")
            if (jp.isNotEmpty() && vi.isNotEmpty() && jp != g.example) add(jp to vi) }
        if ("んです" in g.structure && size < 3) addAll(listOf("かおがあかいですね。―― はずかしいんです。" to "Mặt bạn đỏ nhỉ. — Vì tôi ngượng ấy mà.",
            "なぜそんなにべんきょうするんですか。―― しけんがあるんです。" to "Sao bạn học nhiều thế? — Vì tôi có thi mà.",
            "きのうこなかったんですか。―― かぜをひいたんです。" to "Hôm qua bạn không đến à? — Vì tôi bị cảm mà."))
    }
    var seconds by remember(g.id) { mutableStateOf(0) }
    var reward by remember(g.id) { mutableStateOf("") }
    LaunchedEffect(g.id) { while (seconds < 30) { kotlinx.coroutines.delay(1000); seconds++ } }
    Column(modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(12.dp, 16.dp, 12.dp, 24.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        FlowRow(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            if (onBack != null) Text("‹ 第${g.lesson.takeIf { it > 0 } ?: 26}課 – Bài ${g.lesson.takeIf { it > 0 } ?: 26}", color = Poko.info, fontSize = 13.sp, fontWeight = FontWeight.Medium,
                modifier = Modifier.clickable(role = Role.Button, onClick = onBack).padding(vertical = 6.dp))
            Box(Modifier.weight(1f))
            FuriganaToggle(furigana, onFurigana)
            // Web bg-blue-600 + text-white: the site theme paints it primary with on-primary text.
            onPractice?.let { Text("✎ Làm bài tập", color = Poko.onBrand, fontSize = 12.sp, fontWeight = FontWeight.Bold, modifier = Modifier.clip(RoundedCornerShape(8.dp))
                .background(Poko.brand).clickable(role = Role.Button, onClick = it).padding(12.dp, 6.dp)) }
        }
        Row(verticalAlignment = Alignment.Top) {
            PokoMascot(0, 42.dp)
            Column(Modifier.padding(start = 12.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(g.structure, color = Poko.ink, fontSize = 21.sp, lineHeight = 29.sp, fontWeight = FontWeight.Bold, style = ja, modifier = Modifier.weight(1f, fill = false))
                    AiAnalyzeButton("grammar", g.structure, "${g.meaning}${if (g.level.isNotEmpty()) " (${g.level})" else ""}")
                }
                Text(g.meaning, color = Poko.muted, fontSize = 14.sp)
            }
        }
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            val chip = Modifier.clip(RoundedCornerShape(6.dp))
            Text((if (bookmarked) "🔖 Đã lưu ghi nhớ" else "🔖 Thêm vào ghi nhớ"), color = if (bookmarked) Poko.accent else Poko.muted, fontSize = 12.sp,
                modifier = chip.background(if (bookmarked) androidx.compose.ui.graphics.lerp(Poko.card, Poko.accent, 0.12f).copy(alpha = 0.6f) else Poko.card).border(1.dp, if (bookmarked) Color(0x99D97706) else Poko.line, RoundedCornerShape(6.dp))
                    .clickable(role = Role.Button) { profile.setStatus("grammarStatus", g.id, grammarBookmark(st ?: grammarStatus(profile.map("grammarStatus"), g), g.id)) }.padding(10.dp, 4.dp))
            Text("↻ Lặp lại ngắt quãng ${if (stage > 0) "(Cấp $stage)" else ""}".trim(), color = if (stage > 0) Poko.success else Poko.muted, fontSize = 12.sp,
                modifier = chip.background(if (stage > 0) Poko.successSoft else Poko.card).border(1.dp, if (stage > 0) Poko.success.copy(alpha = 0.6f) else Poko.line, RoundedCornerShape(6.dp))
                    .clickable(role = Role.Button) { profile.setStatus("grammarStatus", g.id, grammarSrsToggle(st ?: grammarStatus(profile.map("grammarStatus"), g), g.id)) }.padding(10.dp, 4.dp))
        }
        @Composable fun Core(icon: String, title: String, content: @Composable () -> Unit) = Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(10.dp)).background(Poko.soft)
            .border(1.dp, Poko.line, RoundedCornerShape(10.dp)).padding(16.dp)) {
            Text("$icon $title", color = Poko.muted, fontSize = 10.sp, fontWeight = FontWeight.Black, letterSpacing = 0.7.sp, modifier = Modifier.padding(bottom = 10.dp)); content() }
        @Composable fun Bullets(l: List<String>) = l.forEach { Row(Modifier.padding(vertical = 2.dp)) { Text("•", color = Poko.brand, fontSize = 13.sp, modifier = Modifier.padding(end = 8.dp)); Text(it, color = Poko.ink, fontSize = 13.sp, lineHeight = 23.sp) } }
        Core("⚡", "CẤU TRÚC") {
            Text(g.structure, color = Poko.brand, fontSize = 15.sp, fontWeight = FontWeight.Bold, style = ja, modifier = Modifier.clip(RoundedCornerShape(6.dp)).background(Poko.card)
                .border(1.dp, Poko.line, RoundedCornerShape(6.dp)).padding(9.dp, 6.dp))
            rules.forEach { r -> Text(androidx.compose.ui.text.buildAnnotatedString { pushStyle(androidx.compose.ui.text.SpanStyle(fontWeight = FontWeight.Bold)); append(r.str("partOfSpeech")); pop(); append(" · " + r.str("rule")) },
                color = Poko.ink, fontSize = 12.sp, lineHeight = 20.sp, style = ja, modifier = Modifier.padding(top = 6.dp)) }
            ai.str("formation").takeIf { it.isNotEmpty() }?.let { Text(it, color = Poko.muted, fontSize = 12.sp, modifier = Modifier.padding(top = 6.dp)) }
        }
        Core("📄", "GIẢI NGHĨA") { Bullets(meaning) }
        Core("🎯", "PHẠM VI SỬ DỤNG") { Bullets(usageBullets) }
        Core("⚠", "LƯU Ý") {
            Bullets(notes)
            related.firstOrNull()?.let { r -> Row(Modifier.padding(top = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                Text("Xem thêm:", color = Poko.muted, fontSize = 12.sp)
                Text(r.structure, color = Poko.info, fontSize = 12.sp, fontWeight = FontWeight.Bold, style = ja, modifier = Modifier.padding(start = 6.dp).clickable(role = Role.Button) { onOpen(r) }) } }
        }
        @Composable fun Heading(t: String) = Row(verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(4.dp, 18.dp).clip(RoundedCornerShape(2.dp)).background(Poko.brand)); Text(t, color = Poko.ink, fontWeight = FontWeight.Bold, fontSize = 17.sp, modifier = Modifier.padding(start = 8.dp)) }
        Heading("Ví dụ")
        examples.forEach { (jp, vi) ->
            Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(10.dp)).background(Poko.soft).border(1.dp, Poko.line, RoundedCornerShape(10.dp)).padding(17.dp, 14.dp), verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) { FuriganaSentence(jp, furigana); Text(vi, color = Poko.muted, fontSize = 13.sp, modifier = Modifier.padding(top = 4.dp)) }
                Text("🔊", fontSize = 16.sp, modifier = Modifier.padding(start = 8.dp).clip(CircleShape).clickable(role = Role.Button) { speech.say(jp) }.padding(6.dp).a11y("Nghe phát âm tiếng Nhật"))
            }
        }
        if (related.isNotEmpty()) {
            Heading("Mẫu liên quan")
            related.forEach { r -> Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(9.dp)).background(Poko.soft).border(1.dp, Poko.line, RoundedCornerShape(9.dp)).clickable(role = Role.Button) { onOpen(r) }.padding(14.dp)) {
                Text(r.structure, color = Poko.ink, fontWeight = FontWeight.Bold, fontSize = 14.sp, style = ja); Text(r.meaning, color = Poko.muted, fontSize = 12.sp) } }
        }
        if (onBack != null) Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally) {
            val enabled = seconds >= 30 && reward.isEmpty()
            Text(reward.ifEmpty { if (seconds < 30) "Đọc cấu trúc và ví dụ · ${30 - seconds}s" else "Đã đọc và hiểu · Nhận 5 EXP" }, color = if (enabled) Poko.onBrand else Poko.muted,
                fontSize = 13.sp, fontWeight = FontWeight.Bold, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(if (enabled) Poko.brand else Poko.soft)
                    .clickable(enabled = enabled, role = Role.Button) { reward = if (profile.earnOnce("grammar-reading:${g.id}", 5)) "Đã hoàn thành đọc bài · +5 EXP" else "Bạn đã nhận EXP cho mẫu này hôm nay." }.padding(12.dp))
            Text("Mỗi mẫu nhận EXP một lần mỗi ngày. Làm bài tập để luyện chắc hơn.", color = Poko.muted, fontSize = 11.sp, textAlign = TextAlign.Center, modifier = Modifier.padding(top = 6.dp))
        }
        next?.let { n -> Text("Mẫu tiếp: ${n.structure} ›", color = Poko.info, fontSize = 14.sp, fontWeight = FontWeight.Bold, style = ja, textAlign = TextAlign.End,
            modifier = Modifier.fillMaxWidth().clickable(role = Role.Button) { onOpen(n) }.padding(vertical = 8.dp)) }
    }
}

@Composable
fun Section(title: String, content: @Composable () -> Unit) {
    Column(Modifier.fillMaxWidth().background(Poko.card, RoundedCornerShape(18.dp)).padding(16.dp)) {
        Text(title, fontWeight = FontWeight.Bold, color = Poko.brandDeep, fontSize = 13.sp, modifier = Modifier.padding(bottom = 6.dp))
        content()
    }
}

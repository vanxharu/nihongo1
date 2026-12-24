package app.nihongo.study.nativeapp

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.ui.Alignment
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.launch
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import java.text.Normalizer

/** The web's normalizeJapanese: NFKC, then without punctuation and spaces. */
internal fun normJa(s: String) = Normalizer.normalize(s, Normalizer.Form.NFKC).replace(Regex("""[。、！？\s.,!?～〜\-「」『』・]"""), "").trim()
internal fun normVi(s: String) = Normalizer.normalize(s.lowercase(), Normalizer.Form.NFC).replace(Regex("""[.,!?…\-\s]"""), "").trim()

/** Same leniency as the web's Việt → Nhật check. */
internal fun jaMatches(user: String, accepted: List<String>): Boolean {
    val u = normJa(user)
    return accepted.any { a -> u == a || (a.length >= 3 && a in u) || (u.length >= 3 && u in a && u.length >= a.length * 0.85) }
}

/** Web matchesVietnamese: at least 70% of the words in common, and both affirmative or both negative. */
internal fun viMatches(user: String, expected: String): Boolean {
    if (normVi(user) == normVi(expected)) return true
    val words = { s: String -> Regex("""[\p{L}\p{N}]+""").findAll(Normalizer.normalize(s.lowercase(), Normalizer.Form.NFC)).map { it.value }.toList() }
    val a = words(user); val b = words(expected)
    val negative = { w: List<String> -> w.any { it in setOf("không", "chưa", "chẳng", "đừng") } }
    if (a.isEmpty() || negative(a) != negative(b)) return false
    val rest = b.toMutableList()
    return a.count { rest.remove(it) } >= 0.7 * maxOf(a.size, b.size)
}

/** Ordering: right when the whole order matches or the ★ slot holds the right piece (the JLPT question asks only for ★). */
internal fun orderRight(slots: List<Int>, correct: List<Int>, star: Int) = slots == correct || slots.getOrNull(star - 1) == correct.getOrNull(star - 1)

/** grammarStatus entry after an attempt, as the web's handleRecordAttempt (counts, state, SM-2 once scheduled or wrong). */
internal fun grammarAttempt(raw: JsonObject?, id: String, correct: Boolean, now: Long = System.currentTimeMillis()): JsonObject {
    val cur = raw ?: buildJsonObject { put("id", id); put("correctCount", 0); put("incorrectCount", 0); put("srsStage", 0); put("state", "new"); put("isBookmarked", false) }
    val stage = cur.int("srsStage") ?: 0
    val nextMs = cur.str("nextReview").toLongOrNull()
    val srs = if (stage > 0 && nextMs != null) buildJsonObject {
        put("interval", cur.str("srsInterval").toIntOrNull() ?: 1); put("easeFactor", cur.str("srsEase").toDoubleOrNull() ?: 2.5)
        put("repetitions", stage - 1); put("nextReviewDate", Srs.iso(java.util.Date(nextMs)))
    } else null
    val state = if (correct) (if (cur.str("state") == "mastered") "mastered" else "learned") else cur.str("state").ifEmpty { "new" }
    var out = cur + mapOf(
        "correctCount" to JsonPrimitive((cur.int("correctCount") ?: 0) + if (correct) 1 else 0),
        "incorrectCount" to JsonPrimitive((cur.int("incorrectCount") ?: 0) + if (correct) 0 else 1),
        "lastReviewed" to JsonPrimitive(now), "state" to JsonPrimitive(state))
    if (srs != null || !correct) {
        val r = Srs.review(srs, correct, now)
        out = out + mapOf("srsStage" to JsonPrimitive((r.int("repetitions") ?: 0) + 1), "srsInterval" to JsonPrimitive(r.int("interval") ?: 1),
            "srsEase" to (r["easeFactor"] ?: JsonPrimitive(2.5)), "nextReview" to JsonPrimitive(Srs.parseIso(r.str("nextReviewDate")) ?: now))
    }
    return JsonObject(out)
}

private val OK get() = Poko.success
private val BAD get() = Poko.error

@Composable private fun Pill(t: String, bg: Color, fg: Color, enabled: Boolean = true, border: Color? = null, onClick: () -> Unit) = Text(t, color = if (enabled) fg else fg.copy(alpha = 0.45f), fontSize = 12.sp, fontWeight = FontWeight.Bold,
    modifier = Modifier.clip(RoundedCornerShape(8.dp)).background(if (enabled) bg else bg.copy(alpha = 0.45f)).then(if (border != null) Modifier.border(1.dp, border, RoundedCornerShape(8.dp)) else Modifier)
        .clickable(enabled = enabled, role = Role.Button, onClick = onClick).padding(12.dp, 8.dp))
@Composable private fun Label(t: String) = Text(t, color = Poko.muted, fontSize = 10.sp, fontWeight = FontWeight.Black, letterSpacing = 0.6.sp)
@Composable private fun Num(n: Int) = Box(Modifier.size(26.dp).clip(RoundedCornerShape(7.dp)).background(Poko.soft).border(1.dp, Poko.line, RoundedCornerShape(7.dp)), contentAlignment = Alignment.Center) {
    Text("$n", color = Poko.ink, fontSize = 12.sp, fontWeight = FontWeight.Black) }
@Composable private fun Verdict(ok: Boolean, good: String, bad: String) = Text((if (ok) "✓ " else "✗ ") + if (ok) good else bad, color = if (ok) OK else BAD, fontWeight = FontWeight.Bold, fontSize = 13.sp)
@Composable private fun Speak(text: String) { val speech = LocalSpeech.current
    Text("🔊", fontSize = 14.sp, modifier = Modifier.clip(CircleShape).clickable(role = Role.Button) { speech.say(text) }.padding(6.dp).a11y("Nghe phát âm tiếng Nhật")) }

/** Luyện tập of one grammar point, like the web's GrammarPracticeView: Việt → Nhật, Nhật → Việt and Sắp xếp ★. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun GrammarPractice(g: Grammar, modifier: Modifier, furigana: Boolean = true, onFurigana: (() -> Unit)? = null, onBack: (() -> Unit)? = null) {
    val all = rememberData(null, "data/grammar-practice.json") { it.obj() }
    // shortcut: exercises are built at export time from the bundled grammar list; a point added on the site only gets them through its structure.
    val set = all?.let { it[g.id].obj() ?: (listOf(g.id) + g.mergedIds).firstNotNullOfOrNull { k -> it[k].obj() } ?: it["s:${g.structure}"].obj() }
    val v2j = set?.get("v2j").arr().mapNotNull { it.obj() }
    val ord = set?.get("ord").arr().mapNotNull { it.obj() }
    var tab by rememberSaveable { mutableStateOf("v2j") }
    val answered = remember(g.id) { mutableStateMapOf<String, Boolean>() }
    val ja = TextStyle(localeList = JaLocale)
    Column(modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(12.dp, 16.dp, 12.dp, 24.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            if (onBack != null) Text("‹ Quay lại mẫu ngữ pháp", color = Poko.info, fontSize = 13.sp, fontWeight = FontWeight.Medium, modifier = Modifier.clickable(role = Role.Button, onClick = onBack).padding(vertical = 4.dp))
            Box(Modifier.weight(1f))
            onFurigana?.let { Text((if (furigana) "👁 " else "🙈 ") + "Furigana", color = if (furigana) Poko.brand else Poko.muted, fontSize = 11.sp, modifier = Modifier.clip(RoundedCornerShape(7.dp))
                .background(Poko.soft).border(1.dp, if (furigana) Poko.brand else Poko.line, RoundedCornerShape(7.dp)).clickable(role = Role.Switch, onClick = it).padding(9.dp, 6.dp)) }
        }
        Text("第${g.lesson.takeIf { it > 0 } ?: 26}課 – Bài ${g.lesson.takeIf { it > 0 } ?: 26}", color = Poko.muted, fontSize = 12.sp, fontWeight = FontWeight.Bold)
        Row(verticalAlignment = Alignment.CenterVertically) {
            PokoMascot(0, 40.dp)
            Column(Modifier.padding(start = 12.dp)) {
                Text(g.structure, color = Poko.ink, fontWeight = FontWeight.Bold, fontSize = 21.sp, lineHeight = 29.sp, style = ja)
                Text(g.meaning, color = Poko.muted, fontSize = 13.sp)
            }
        }
        Text("Bài tập gồm ${v2j.size} câu Việt → Nhật, ${v2j.size} câu Nhật → Việt và ${ord.size} câu sắp xếp ★ tập trung vào mẫu này.", color = Poko.muted, fontSize = 13.sp)
        val total = if (tab == "ord") ord.size else v2j.size
        Text("Đã trả lời ${answered.keys.count { it.startsWith("$tab:") }}/$total câu", color = Poko.brand, fontSize = 11.sp, fontWeight = FontWeight.Bold,
            modifier = Modifier.background(Poko.tint, RoundedCornerShape(99.dp)).padding(10.dp, 3.dp))
        Row(Modifier.fillMaxWidth().semantics { contentDescription = "Dạng bài tập ngữ pháp" }) {
            listOf(Triple("v2j", "⇄ Việt → Nhật", v2j.size), Triple("j2v", "文 Nhật → Việt", v2j.size), Triple("ord", "☆ Sắp xếp ★", ord.size)).forEach { (id, label, n) -> val on = tab == id
                Column(Modifier.weight(1f).clip(RoundedCornerShape(8.dp, 8.dp, 0.dp, 0.dp)).background(if (on) Poko.soft else Color.Transparent).clickable(role = Role.Tab) { tab = id }.padding(top = 10.dp),
                    horizontalAlignment = Alignment.CenterHorizontally) {
                    Text("$label $n", color = if (on) Poko.brand else Poko.muted, fontSize = 11.sp, fontWeight = if (on) FontWeight.Bold else FontWeight.Medium, maxLines = 1)
                    Box(Modifier.padding(top = 8.dp).fillMaxWidth().height(2.dp).background(if (on) Poko.brand else Poko.line))
                }
            }
        }
        if (all == null) return@Column
        when (tab) {
            "ord" -> if (ord.isEmpty()) Text("Mẫu ngữ pháp này chưa có bài sắp xếp câu ★. Hãy thử các tab khác.", color = Poko.muted, fontSize = 13.sp)
                else ord.forEachIndexed { i, q -> androidx.compose.runtime.key(g.id + q.str("id")) { OrderItem(g, i + 1, q) { answered["ord:$i"] = true } } }
            else -> {
                Text(if (tab == "v2j") "Đọc câu tiếng Việt, gõ bản dịch tiếng Nhật vào ô bên dưới. Nhấn \"Kiểm tra\" để so với đáp án mẫu, hoặc \"Chấm điểm nhận xét\" để AI chấm điểm và góp ý."
                    else "Đọc câu tiếng Nhật, gõ bản dịch tiếng Việt vào ô bên dưới. Nhấn \"Kiểm tra\" để so với đáp án mẫu.", color = Poko.ink, fontSize = 12.sp, lineHeight = 18.sp,
                    modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(8.dp)).background(Poko.soft).border(1.dp, Poko.line, RoundedCornerShape(8.dp)).padding(12.dp, 10.dp))
                if (v2j.isEmpty()) Text("Mẫu này chưa có câu luyện dịch.", color = Poko.muted)
                else v2j.forEachIndexed { i, q -> androidx.compose.runtime.key(g.id + tab + q.str("id")) { TranslateItem(g, i + 1, q, toJa = tab == "v2j", furigana) { answered["$tab:$i"] = true } } }
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun TranslateItem(g: Grammar, n: Int, q: JsonObject, toJa: Boolean, furigana: Boolean = true, onAnswered: () -> Unit = {}) {
    val api = LocalApi.current
    val profile = LocalProfile.current
    val scope = rememberCoroutineScope()
    var text by rememberSaveable { mutableStateOf("") }
    var result by remember { mutableStateOf<Boolean?>(null) }
    var showAnswer by remember { mutableStateOf(false) }
    var hint by remember { mutableStateOf(false) }
    var ai by remember { mutableStateOf<JsonObject?>(null) }
    var aiBusy by remember { mutableStateOf(false) }
    // Web: each check records an attempt and gives EXP again; here only the first check of a sentence counts (no EXP farming).
    fun record(ok: Boolean) = profile.setStatus("grammarStatus", g.id, grammarAttempt(profile.map("grammarStatus")[g.id].obj(), g.id, ok))
    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(10.dp)).background(Poko.card).border(1.dp, Poko.line, RoundedCornerShape(10.dp)).padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Num(n)
        Label(if (toJa) "TIẾNG VIỆT" else "TIẾNG NHẬT")
        if (toJa) Text(q.str("vietnamese"), color = Poko.ink, fontSize = 15.sp, fontWeight = FontWeight.SemiBold)
        else Row(verticalAlignment = Alignment.CenterVertically) { Box(Modifier.weight(1f)) { FuriganaSentence(q.str("japanese"), furigana) }; Speak(q.str("japanese")) }
        if (toJa) {
            Text("💡 " + if (hint) "Ẩn gợi ý" else "Hiện gợi ý", color = Color(0xFFD97706), fontSize = 12.sp, fontWeight = FontWeight.Bold, modifier = Modifier.clickable(role = Role.Button) { hint = !hint })
            if (hint) Text(q.str("hint"), color = Poko.ink, fontSize = 12.sp, modifier = Modifier.fillMaxWidth().background(Color(0x1FD97706), RoundedCornerShape(8.dp)).padding(10.dp, 8.dp))
        }
        Label(if (toJa) "BẢN DỊCH CỦA BẠN (日本語)" else "BẢN DỊCH CỦA BẠN (TIẾNG VIỆT)")
        WebField(text, { text = it }, if (toJa) "Gõ bản dịch tiếng Nhật ở đây..." else "Gõ bản dịch tiếng Việt ở đây...", minLines = 2, ja = toJa)
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Pill("✓ Kiểm tra", Poko.brand, Poko.onBrand, text.isNotBlank()) {
                val ok = if (toJa) jaMatches(text, q.strs("acceptedAnswers")) else viMatches(text, q.str("vietnamese"))
                if (result == null) { if (ok) profile.earnXp(15); record(ok) }
                Sfx.play(ok)
                result = ok; showAnswer = true; onAnswered()
            }
            Pill(if (aiBusy) "⏳ Chấm điểm nhận xét" else "🎓 Chấm điểm nhận xét", Color(0xFF7C3AED), Color.White, text.isNotBlank() && !aiBusy) {
                aiBusy = true
                scope.launch {
                    val body = buildJsonObject { put("grammarStructure", g.structure); put("userTranslation", text)
                        if (toJa) { put("vietnamesePrompt", q.str("vietnamese")); put("expectedJapanese", q.str("japanese")) }
                        else { put("direction", "ja_to_vi"); put("sourceText", q.str("japanese")); put("expectedText", q.str("vietnamese")) } }
                    val got = runCatching { Json.parseToJsonElement(api.post(if (toJa) "/api/grammar/grade" else "/api/grammar/evaluate-translation", body.toString())).obj()?.let { it["data"].obj() ?: it } }.getOrNull()
                    val pass = got != null && got.str("isCorrect").let { if (it.isNotEmpty()) it == "true" else (got.str("score").toDoubleOrNull() ?: 0.0) >= 60 || (toJa && got.str("isNatural") == "true") }
                    // Web bug not copied: offline, the web passes any Japanese longer than 2 characters; here it says the grading failed.
                    ai = got ?: buildJsonObject { put("feedback", "Chưa chấm được lúc này (lỗi kết nối). Hãy so với đáp án mẫu và thử lại."); put("naturalAlternative", if (toJa) q.str("japanese") else q.str("vietnamese")) }
                    if (pass && result != true) profile.earnXp(20)
                    if (got != null) Sfx.play(pass)
                    result = pass; showAnswer = true; aiBusy = false; onAnswered()
                }
            }
            Pill("👁 " + if (showAnswer) "Ẩn đáp án" else "Xem đáp án", Poko.soft, Poko.ink, border = Poko.line) { showAnswer = !showAnswer; onAnswered() }
        }
        if (showAnswer) Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(10.dp)).background(Poko.soft).border(1.dp, Poko.line, RoundedCornerShape(10.dp)).padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            result?.let { Verdict(it, "Chính xác! (+15 EXP)", if (toJa) "Chưa chính xác hoặc còn khác biệt ngữ cảnh" else "Đáp án gợi ý") }
            Text(if (toJa) "Đáp án mẫu:" else "Bản dịch chuẩn:", color = Poko.muted, fontSize = 11.sp, fontWeight = FontWeight.Bold)
            if (toJa) Row(verticalAlignment = Alignment.CenterVertically) { Box(Modifier.weight(1f)) { FuriganaSentence(q.str("japanese"), furigana) }; Speak(q.str("japanese")) }
            else Text(q.str("vietnamese"), color = Poko.ink, fontSize = 14.sp)
            if (toJa && q.str("grammarNote").isNotEmpty()) Text(q.str("grammarNote"), color = Poko.muted, fontSize = 12.sp)
        }
        ai?.let { a ->
            Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(10.dp)).background(Color(0x147C3AED)).border(1.dp, Color(0x557C3AED), RoundedCornerShape(10.dp)).padding(12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text("🎓 " + when (a.str("aiProvider")) { "chatgpt" -> "ChatGPT (OpenAI)"; "gemini_fallback" -> "Gemini (Dự phòng)"; else -> "Hệ thống" } + " nhận xét:", color = Poko.ink, fontWeight = FontWeight.Bold, fontSize = 12.sp, modifier = Modifier.weight(1f))
                    val sc = a.str("score").toDoubleOrNull()
                    Text(if (sc == null) "Chưa chấm" else "${Math.round(sc / 10)}/10", color = Color(0xFF7C3AED), fontWeight = FontWeight.Black, fontSize = 13.sp)
                }
                a.str("openAiError").takeIf { it.isNotEmpty() }?.let { Text(it, color = BAD, fontSize = 11.sp) }
                a.str("feedback").takeIf { it.isNotEmpty() }?.let { Text(androidx.compose.ui.text.buildAnnotatedString { pushStyle(androidx.compose.ui.text.SpanStyle(fontWeight = FontWeight.Bold)); append("Nhận xét: "); pop(); append(it) }, color = Poko.ink, fontSize = 13.sp, lineHeight = 19.sp) }
                if (toJa) a.str("correction").takeIf { it.isNotEmpty() && it != q.str("japanese") }?.let {
                    Text("Cách diễn đạt tự nhiên gợi ý:", color = Poko.muted, fontSize = 11.sp, fontWeight = FontWeight.Bold); Text(it, color = Poko.ink, fontSize = 15.sp, style = TextStyle(localeList = JaLocale)) }
                a.str("explanation").takeIf { it.isNotEmpty() }?.let { Text(it, color = Poko.muted, fontSize = 12.sp, lineHeight = 18.sp) }
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun OrderItem(g: Grammar, n: Int, q: JsonObject, onAnswered: () -> Unit = {}) {
    val profile = LocalProfile.current
    val options = q["options"].arr().mapNotNull { it.obj() }.map { (it.int("id") ?: 0) to it.str("text") }
    val correct = q["correctOrder"].arr().mapNotNull { (it as? JsonPrimitive)?.content?.toIntOrNull() }
    val star = q.int("starPosition") ?: 3
    val slots = remember { androidx.compose.runtime.mutableStateListOf<Int>() } // option ids in slot order, as the web
    var result by remember { mutableStateOf<Boolean?>(null) }
    var counted by remember { mutableStateOf(false) }
    val ja = TextStyle(localeList = JaLocale)
    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(10.dp)).background(Poko.card).border(1.dp, Poko.line, RoundedCornerShape(10.dp)).padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Row(verticalAlignment = Alignment.Top) { Num(n)
            Column(Modifier.padding(start = 10.dp)) { Text(q.str("instruction"), color = Poko.ink, fontSize = 13.sp, fontWeight = FontWeight.Bold, style = ja); Text(q.str("subtext"), color = Poko.muted, fontSize = 12.sp) } }
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.Bottom) {
            // Web bug not copied: the web always draws 4 slots and checks only when 4 are filled, so the 150 three-word items can never be checked.
            for (i in options.indices) {
                val isStar = i == star - 1
                val opt = options.firstOrNull { it.first == slots.getOrNull(i) }
                Column(Modifier.weight(1f), horizontalAlignment = Alignment.CenterHorizontally) {
                    Text(if (isStar) "★" else " ", color = Color(0xFFF59E0B), fontSize = 14.sp, fontWeight = FontWeight.Black)
                    Box(Modifier.fillMaxWidth().height(48.dp).clip(RoundedCornerShape(8.dp)).background(if (opt != null) Poko.soft else if (isStar) Color(0x1FF59E0B) else Poko.cream)
                        .border(1.dp, if (isStar) Color(0xCCF59E0B) else Poko.line, RoundedCornerShape(8.dp)).clickable(enabled = opt != null, role = Role.Button) { slots.removeAt(i); result = null },
                        contentAlignment = Alignment.Center) { Text(opt?.second.orEmpty(), color = if (isStar) Color(0xFFB45309) else Poko.ink, fontSize = 13.sp, fontWeight = FontWeight.Bold, style = ja, textAlign = TextAlign.Center) }
                }
            }
            Text("。", color = Poko.ink, fontSize = 16.sp)
        }
        options.chunked(2).forEach { row -> Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            row.forEach { (id, t) -> val used = id in slots
                Row(Modifier.weight(1f).clip(RoundedCornerShape(8.dp)).background(Poko.cream).border(1.dp, Poko.line, RoundedCornerShape(8.dp))
                    .clickable(enabled = !used && slots.size < options.size, role = Role.Button) { slots.add(id) }.padding(12.dp).then(if (used) Modifier.graphicsLayer { alpha = 0.5f } else Modifier),
                    verticalAlignment = Alignment.CenterVertically) {
                    Text("$id", color = Poko.muted, fontSize = 11.sp, fontWeight = FontWeight.Black, modifier = Modifier.background(Poko.soft, RoundedCornerShape(5.dp)).padding(6.dp, 1.dp))
                    Text(t, color = Poko.ink, fontSize = 14.sp, fontWeight = FontWeight.SemiBold, style = ja, modifier = Modifier.padding(start = 10.dp))
                }
            }
            if (row.size == 1) Box(Modifier.weight(1f))
        } }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Pill("↺ Reset", Poko.soft, Poko.ink, border = Poko.line) { slots.clear(); result = null }
            Pill("✓ Kiểm tra", Poko.brand, Poko.onBrand, slots.size == options.size) {
                val ok = orderRight(slots.toList(), correct, star)
                if (!counted) { if (ok) profile.earnXp(20); profile.setStatus("grammarStatus", g.id, grammarAttempt(profile.map("grammarStatus")[g.id].obj(), g.id, ok)); counted = true }
                Sfx.play(ok)
                result = ok; onAnswered()
            }
        }
        result?.let { ok ->
            Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(10.dp)).background(Poko.soft).border(1.dp, Poko.line, RoundedCornerShape(10.dp)).padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Verdict(ok, "Chính xác! (+20 EXP)", "Chưa đúng trật tự câu")
                Text("Câu hoàn chỉnh:", color = Poko.muted, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                Row(verticalAlignment = Alignment.CenterVertically) { Text(q.str("correctSentence"), color = Poko.ink, fontSize = 15.sp, style = ja, modifier = Modifier.weight(1f)); Speak(q.str("correctSentence")) }
                Text(q.str("explanation"), color = Poko.muted, fontSize = 12.sp)
            }
        }
    }
}

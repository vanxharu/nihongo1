package app.nihongo.study.nativeapp

import androidx.compose.foundation.background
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
import androidx.compose.material3.OutlinedTextField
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

internal fun viMatches(user: String, expected: String): Boolean {
    val u = normVi(user); val e = normVi(expected)
    return u.length > 3 && (u == e || u in e || e.take(8) in u)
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

/** Luyện tập of one grammar point, like the web: Việt → Nhật, Nhật → Việt and Sắp xếp ★. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun GrammarPractice(g: Grammar, modifier: Modifier) {
    val all = rememberData(null, "data/grammar-practice.json") { it.obj() }
    // shortcut: exercises are built at export time from the bundled grammar list; a point added on the site only gets them through its structure.
    val set = all?.let { it[g.id].obj() ?: (listOf(g.id) + g.mergedIds).firstNotNullOfOrNull { k -> it[k].obj() } ?: it["s:${g.structure}"].obj() }
    val v2j = set?.get("v2j").arr().mapNotNull { it.obj() }
    val ord = set?.get("ord").arr().mapNotNull { it.obj() }
    var tab by rememberSaveable { mutableStateOf("v2j") }
    Column(modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Text("Luyện tập · ${g.structure}", fontWeight = FontWeight.ExtraBold, fontSize = 18.sp, style = TextStyle(localeList = JaLocale))
        FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            listOf("v2j" to "Việt → Nhật", "j2v" to "Nhật → Việt", "ord" to "Sắp xếp ★").forEach { (id, label) ->
                FilterChip(tab == id, { tab = id }, { Text(label, fontSize = 12.sp) },
                    colors = FilterChipDefaults.filterChipColors(selectedContainerColor = Poko.brand.copy(alpha = 0.2f)))
            }
        }
        if (all == null) return@Column
        when (tab) {
            "ord" -> if (ord.isEmpty()) Text("Mẫu này chưa có bài sắp xếp.", color = Poko.muted) else ord.forEachIndexed { i, q -> androidx.compose.runtime.key(g.id + q.str("id")) { OrderItem(g, i + 1, q) } }
            else -> if (v2j.isEmpty()) Text("Mẫu này chưa có câu luyện dịch.", color = Poko.muted)
                else v2j.forEachIndexed { i, q -> androidx.compose.runtime.key(g.id + tab + q.str("id")) { TranslateItem(g, i + 1, q, toJa = tab == "v2j") } }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun TranslateItem(g: Grammar, n: Int, q: JsonObject, toJa: Boolean) {
    val api = LocalApi.current
    val profile = LocalProfile.current
    val scope = rememberCoroutineScope()
    var text by rememberSaveable { mutableStateOf("") }
    var result by remember { mutableStateOf<Boolean?>(null) }
    var hint by remember { mutableStateOf(false) }
    var ai by remember { mutableStateOf<JsonObject?>(null) }
    var aiBusy by remember { mutableStateOf(false) }
    val prompt = if (toJa) q.str("vietnamese") else q.str("japanese")
    val answer = if (toJa) q.str("japanese") else q.str("vietnamese")
    fun record(ok: Boolean) = profile.setStatus("grammarStatus", g.id, grammarAttempt(profile.map("grammarStatus")[g.id].obj(), g.id, ok))
    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(Poko.card).padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text("Câu $n", color = Poko.brandDeep, fontWeight = FontWeight.Bold, fontSize = 12.sp)
        Text(prompt, fontSize = if (toJa) 15.sp else 18.sp, style = TextStyle(localeList = if (toJa) null else JaLocale))
        OutlinedTextField(text, { text = it; result = null; ai = null }, Modifier.fillMaxWidth(),
            placeholder = { Text(if (toJa) "Viết câu tiếng Nhật…" else "Viết nghĩa tiếng Việt…") }, shape = RoundedCornerShape(12.dp))
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Button({
                val ok = if (toJa) jaMatches(text, q.strs("acceptedAnswers")) else viMatches(text, q.str("vietnamese"))
                if (result == null && ok) profile.earnXp(15)
                if (result == null) record(ok)
                Sfx.play(ok)
                result = ok
            }, enabled = text.isNotBlank(), colors = ButtonDefaults.buttonColors(containerColor = Poko.brand)) { Text("Kiểm tra") }
            OutlinedButton({
                aiBusy = true
                scope.launch {
                    val body = buildJsonObject { put("grammarStructure", g.structure); put("vietnamesePrompt", q.str("vietnamese")); put("expectedJapanese", q.str("japanese")); put("userTranslation", text) }
                    ai = runCatching { Json.parseToJsonElement(api.post("/api/grammar/grade", body.toString())).obj()?.let { it["data"].obj() ?: it } }.getOrNull()
                        ?: buildJsonObject { put("feedback", "Chưa chấm được lúc này (lỗi kết nối). Hãy so với đáp án mẫu và thử lại.") }
                    val a = ai!!
                    val pass = a.str("isCorrect").let { if (it.isNotEmpty()) it == "true" else (a.str("score").toDoubleOrNull() ?: 0.0) >= 60 || a.str("isNatural") == "true" }
                    if (pass && result != true) profile.earnXp(20)
                    Sfx.play(pass)
                    result = pass
                    aiBusy = false
                }
            }, enabled = text.isNotBlank() && !aiBusy) { Text(if (aiBusy) "Đang chấm…" else "Chấm AI") }
            TextButton({ hint = !hint }) { Text("Gợi ý") }
        }
        if (hint) Text(q.str("hint").let { if (toJa) it else "Dịch sát nghĩa: ${g.meaning.ifEmpty { g.structure }}" }, color = Poko.muted, fontSize = 13.sp)
        result?.let { ok ->
            Text(if (ok) "✓ Chính xác!" else "✗ Chưa đúng", color = if (ok) OK else BAD, fontWeight = FontWeight.Bold)
            Text("Đáp án mẫu: $answer", fontSize = 15.sp, style = TextStyle(localeList = if (toJa) JaLocale else null))
            if (q.str("grammarNote").isNotEmpty()) Text(q.str("grammarNote"), color = Poko.muted, fontSize = 13.sp)
        }
        ai?.let { a ->
            Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(Poko.cream).padding(10.dp)) {
                if (a.str("score").isNotEmpty()) Text("AI chấm: ${a.str("score")} điểm", fontWeight = FontWeight.Bold, fontSize = 13.sp)
                Text(a.str("feedback"), fontSize = 13.sp)
                a.str("naturalAlternative").takeIf { it.isNotEmpty() }?.let { Text("Cách nói tự nhiên: $it", fontSize = 13.sp, style = TextStyle(localeList = JaLocale)) }
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun OrderItem(g: Grammar, n: Int, q: JsonObject) {
    val profile = LocalProfile.current
    val options = q["options"].arr().mapNotNull { it.obj() }.map { (it.int("id") ?: 0) to it.str("text") }
    val correct = q["correctOrder"].arr().mapNotNull { (it as? JsonPrimitive)?.content?.toIntOrNull() }
    val star = q.int("starPosition") ?: 3
    val slots = remember { mutableStateMapOf<Int, Int>() } // slot index → option id
    var result by remember { mutableStateOf<Boolean?>(null) }
    val ja = TextStyle(localeList = JaLocale)
    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(Poko.card).padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text("Câu $n · ${q.str("subtext")}", color = Poko.brandDeep, fontWeight = FontWeight.Bold, fontSize = 12.sp)
        Text(q.str("instruction"), fontSize = 13.sp, style = ja)
        FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            for (i in options.indices) {
                val id = slots[i]
                Text((if (i + 1 == star) "★ " else "${i + 1}. ") + (options.firstOrNull { it.first == id }?.second ?: "＿＿"), style = ja, fontSize = 16.sp,
                    modifier = Modifier.clip(RoundedCornerShape(10.dp)).border(1.5.dp, if (i + 1 == star) Poko.brand else Poko.line, RoundedCornerShape(10.dp))
                        .clickable(enabled = id != null) { slots.remove(i); result = null }.padding(horizontal = 10.dp, vertical = 8.dp))
            }
        }
        FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            for ((id, t) in options) {
                val used = id in slots.values
                Text("$id. $t", style = ja, fontSize = 16.sp, color = if (used) Poko.muted else Poko.ink,
                    modifier = Modifier.clip(RoundedCornerShape(10.dp)).background(if (used) Poko.line else Poko.cream)
                        .clickable(enabled = !used) { (0 until options.size).firstOrNull { it !in slots }?.let { slots[it] = id } }.padding(horizontal = 10.dp, vertical = 8.dp))
            }
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Button({
                val ok = orderRight(options.indices.map { slots[it] ?: 0 }, correct, star)
                if (result == null) {
                    if (ok) profile.earnXp(20)
                    profile.setStatus("grammarStatus", g.id, grammarAttempt(profile.map("grammarStatus")[g.id].obj(), g.id, ok))
                }
                Sfx.play(ok)
                result = ok
            }, enabled = slots.size == options.size, colors = ButtonDefaults.buttonColors(containerColor = Poko.brand)) { Text("Kiểm tra") }
            TextButton({ slots.clear(); result = null }) { Text("Làm lại") }
        }
        result?.let { ok ->
            Text(if (ok) "✓ Chính xác!" else "✗ Chưa đúng", color = if (ok) OK else BAD, fontWeight = FontWeight.Bold)
            Text(q.str("correctSentence"), fontSize = 16.sp, style = ja)
            Text(q.str("explanation"), color = Poko.muted, fontSize = 13.sp)
        }
    }
}

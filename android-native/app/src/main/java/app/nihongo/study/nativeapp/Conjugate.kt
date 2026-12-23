package app.nihongo.study.nativeapp

import android.content.Context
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
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.material3.OutlinedButton
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.serialization.json.JsonPrimitive

/** Verb conjugation, the web's src/data/verbConjugation.ts. */
data class Verb(val kanji: String, val kana: String, val g: Int, val vi: String)

internal val FORMS = listOf(
    "te" to ("て形" to "Thể て"), "ta" to ("た形" to "Thể た"), "nai" to ("ない形" to "Thể ない"), "dict" to ("辞書形" to "Thể từ điển"),
    "volitional" to ("意向形" to "Thể ý chí"), "conditional" to ("条件形" to "Thể điều kiện"), "passive" to ("受身形" to "Thể bị động"),
    "potential" to ("可能形" to "Thể khả năng"), "imperative" to ("命令形" to "Thể mệnh lệnh"), "prohibitive" to ("禁止形" to "Thể cấm chỉ"),
    "causative" to ("使役形" to "Thể sử dịch"),
)

private val RULES = mapOf(
    "te" to listOf("い・ち・り → って｜み・び・に → んで｜き → いて｜ぎ → いで｜し → して（いきます → いって*）", "ます → て", "します → して｜きます → きて"),
    "ta" to listOf("い・ち・り → った｜み・び・に → んだ｜き → いた｜ぎ → いだ｜し → した（いきます → いった*）", "ます → た", "します → した｜きます → きた"),
    "nai" to listOf("Hàng い → hàng あ + ない｜い → わ + ない", "ます → ない", "します → しない｜きます → こない"),
    "dict" to listOf("Hàng い → hàng う", "ます → る", "します → する｜きます → くる"),
    "volitional" to listOf("Hàng い → hàng お + う", "ます → よう", "します → しよう｜きます → こよう"),
    "conditional" to listOf("Hàng い → hàng え + ば", "ます → れば", "します → すれば｜きます → くれば"),
    "passive" to listOf("Hàng い → hàng あ + れます｜い → わ + れます", "ます → られます", "します → されます｜きます → こられます"),
    "potential" to listOf("Hàng い → hàng え + ます", "ます → られます", "します → できます｜きます → こられます"),
    "imperative" to listOf("Hàng い → hàng え", "ます → ろ", "します → しろ｜きます → こい"),
    "prohibitive" to listOf("辞書形 → 辞書形 + な", "辞書形 → 辞書形 + な", "します → するな｜きます → くるな"),
    "causative" to listOf("Hàng い → hàng あ + せます｜い → わ + せます", "ます → させます", "します → させます｜きます → こさせます"),
)

private val ROWS = mapOf(
    'う' to "わいうえお", 'く' to "かきくけこ", 'ぐ' to "がぎぐげご", 'す' to "さしすせそ", 'つ' to "たちつてと",
    'ぬ' to "なにぬねの", 'ぶ' to "ばびぶべぼ", 'む' to "まみむめも", 'る' to "らりるれろ",
)
private val TE = mapOf('う' to ("って" to "った"), 'つ' to ("って" to "った"), 'る' to ("って" to "った"), 'ぶ' to ("んで" to "んだ"), 'む' to ("んで" to "んだ"),
    'ぬ' to ("んで" to "んだ"), 'く' to ("いて" to "いた"), 'ぐ' to ("いで" to "いだ"), 'す' to ("して" to "した"))
private val KURU = mapOf("masu" to ("きます" to "来ます"), "te" to ("きて" to "来て"), "ta" to ("きた" to "来た"), "nai" to ("こない" to "来ない"),
    "volitional" to ("こよう" to "来よう"), "dict" to ("くる" to "来る"), "conditional" to ("くれば" to "来れば"), "passive" to ("こられます" to "来られます"),
    "potential" to ("こられます" to "来られます"), "imperative" to ("こい" to "来い"), "prohibitive" to ("くるな" to "来るな"), "causative" to ("こさせます" to "来させます"))
private val SURU = mapOf("masu" to "します", "te" to "して", "ta" to "した", "nai" to "しない", "volitional" to "しよう", "dict" to "する", "conditional" to "すれば",
    "passive" to "されます", "potential" to "できます", "imperative" to "しろ", "prohibitive" to "するな", "causative" to "させます")
private val G2 = mapOf("masu" to "ます", "te" to "て", "ta" to "た", "nai" to "ない", "volitional" to "よう", "dict" to "る", "conditional" to "れば",
    "passive" to "られます", "potential" to "られます", "imperative" to "ろ", "prohibitive" to "るな", "causative" to "させます")

internal fun conjugate(dict: String, g: Int, form: String, asKanji: Boolean = false): String {
    if (g == 3) {
        if (dict.endsWith("する")) return dict.dropLast(2) + SURU.getValue(form)
        return dict.dropLast(2) + KURU.getValue(form).let { if (asKanji) it.second else it.first }
    }
    if (g == 2) {
        if (form == "imperative" && (dict == "くれる" || dict == "呉れる")) return "くれ"
        return dict.dropLast(1) + G2.getValue(form)
    }
    val base = dict.dropLast(1); val end = dict.last(); val r = ROWS[end] ?: return dict
    val iku = Regex("(^|[てでに])いく$").containsMatchIn(dict) || dict.endsWith("行く")
    if ((dict == "ある" || dict == "有る" || dict == "在る") && form == "nai") return "ない"
    if (Regex("(いらっしゃる|おっしゃる|くださる|下さる|なさる|ござる)$").containsMatchIn(dict)) {
        if (form == "masu") return base + "います"
        if (form == "imperative" && !dict.endsWith("ござる")) return base + "い"
    }
    return when (form) {
        "masu" -> base + r[1] + "ます"
        "te" -> if (iku) base + "って" else base + TE.getValue(end).first
        "ta" -> if (iku) base + "った" else base + TE.getValue(end).second
        "nai" -> base + r[0] + "ない"
        "volitional" -> base + r[4] + "う"
        "dict" -> dict
        "conditional" -> base + r[3] + "ば"
        "passive" -> base + r[0] + "れます"
        "potential" -> base + r[3] + "ます"
        "imperative" -> base + r[3]
        "prohibitive" -> dict + "な"
        else -> base + r[0] + "せます"
    }
}

internal val BASIC_VERBS = listOf(
    Verb("買う", "かう", 1, "mua"), Verb("聞く", "きく", 1, "nghe"), Verb("泳ぐ", "およぐ", 1, "bơi"), Verb("話す", "はなす", 1, "nói chuyện"),
    Verb("待つ", "まつ", 1, "đợi"), Verb("飲む", "のむ", 1, "uống"), Verb("遊ぶ", "あそぶ", 1, "chơi"), Verb("死ぬ", "しぬ", 1, "chết"),
    Verb("帰る", "かえる", 1, "về"), Verb("行く", "いく", 1, "đi"), Verb("食べる", "たべる", 2, "ăn"), Verb("見る", "みる", 2, "xem"),
    Verb("起きる", "おきる", 2, "thức dậy"), Verb("する", "する", 3, "làm"), Verb("来る", "くる", 3, "đến"),
)

internal fun formApplies(v: Verb, form: String): Boolean {
    val none = Regex("^(できる|わかる|ある|みえる|きこえる)$").matches(v.kana) || v.kanji == "要る"
    return when (form) {
        "potential", "passive", "causative", "imperative", "prohibitive", "volitional" -> !none
        else -> true
    }
}

private val TE_ENDS = listOf("って" to "った", "んで" to "んだ", "いて" to "いた", "いで" to "いだ", "して" to "した")

/** 3 wrong options: the other group's rule, wrong て/た endings, then other forms of the same verb. */
internal fun conjDistractors(v: Verb, form: String, correct: String): List<String> {
    val wrong = mutableListOf<String>()
    if (v.g == 1) wrong += conjugate(v.kana, 2, form) else if (v.g == 2) wrong += conjugate(v.kana, 1, form)
    if (v.g == 1 && (form == "te" || form == "ta")) TE_ENDS.forEach { wrong += v.kana.dropLast(1) + if (form == "te") it.first else it.second }
    val other = FORMS.map { it.first }.filter { it != form }.map { conjugate(v.kana, v.g, it) }.shuffled()
    return (wrong.shuffled() + other).distinct().filter { it != correct }.take(3)
}

private val TE_LINE = mapOf('う' to 0, 'つ' to 0, 'る' to 0, 'ぶ' to 1, 'む' to 1, 'ぬ' to 1, 'く' to 2, 'ぐ' to 3, 'す' to 4)

/** Rule lines for (form × group); the line that applies to this verb is marked. */
internal fun ruleRows(v: Verb, form: String): List<Pair<String, Boolean>> {
    val lines = RULES.getValue(form)[v.g - 1].split('｜').map { it.replace(Regex("（.*?）"), "") }
    if (v.g == 1 && (form == "te" || form == "ta")) {
        if (v.kana == "いく") return listOf("き → ${if (form == "te") "いって" else "いった"}  (ngoại lệ của いきます)" to true) + lines.map { it to false }
        return lines.mapIndexed { n, t -> t to (n == TE_LINE[v.kana.last()]) }
    }
    return lines.map { it to true }
}

private val COMMON = listOf("te", "ta", "nai", "dict")

/** Chia từ: each verb of the lesson through the chosen forms; pick the answer or type it (the web's VocabConjugateMode). */
@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun ConjugateMode(lessonVerbs: List<Verb>, modifier: Modifier) {
    val context = LocalContext.current
    val prefs = remember { context.getSharedPreferences("ui", Context.MODE_PRIVATE) }
    val pool = if (lessonVerbs.size >= 3) lessonVerbs else BASIC_VERBS
    var typing by remember { mutableStateOf(prefs.getBoolean("conj_type", false)) }
    var picked by remember { mutableStateOf(prefs.getString("conj_forms", null)?.split(",")?.filter { f -> FORMS.any { it.first == f } }?.ifEmpty { null } ?: COMMON) }
    var showRule by remember { mutableStateOf(prefs.getBoolean("conj_rule", false)) }
    var settings by remember { mutableStateOf(false) }
    var run by remember { mutableIntStateOf(0) }
    var retry by remember { mutableStateOf<List<Pair<Verb, String>>?>(null) }
    var i by remember { mutableIntStateOf(0) }
    var text by remember { mutableStateOf("") }
    var chosen by remember { mutableStateOf<String?>(null) }
    var res by remember { mutableStateOf<Boolean?>(null) }
    var hinted by remember { mutableStateOf<List<String>?>(null) } // web: removed options (choice) / [] once half is filled in (typing)
    var wrong by remember { mutableStateOf(listOf<Pair<Verb, String>>()) }
    var ok by remember { mutableIntStateOf(0) }
    var total by remember { mutableIntStateOf(0) }
    fun save() = prefs.edit().putBoolean("conj_type", typing).putString("conj_forms", picked.joinToString(",")).putBoolean("conj_rule", showRule).apply()
    val qs = remember(pool, picked, run, retry) {
        retry ?: pool.shuffled().take(maxOf(1, 24 / picked.size)).flatMap { v -> FORMS.map { it.first }.filter { it in picked && formApplies(v, it) }.map { v to it } }
    }
    fun restart(r: List<Pair<Verb, String>>? = null) { retry = r; run++; i = 0; text = ""; chosen = null; res = null; wrong = emptyList(); ok = 0; total = 0 }
    val q = qs.getOrNull(i)
    val kanaAns = q?.let { conjugate(it.first.kana, it.first.g, it.second) }.orEmpty()
    val kanjiAns = q?.let { conjugate(it.first.kanji, it.first.g, it.second, true) }.orEmpty()
    val options = remember(q) { q?.let { (listOf(kanaAns) + conjDistractors(it.first, it.second, kanaAns)).shuffled() }.orEmpty() }
    fun grade(right: Boolean) { res = right; total++; if (right) ok++ else wrong = wrong + q!! }
    val ja = TextStyle(localeList = JaLocale)
    Column(modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        FlowRow(verticalArrangement = Arrangement.Center) {
            listOf(false to "Chọn đáp án", true to "Tự điền").forEach { (t, label) ->
                FilterChip(typing == t, { typing = t; save() }, { Text(label, fontSize = 12.sp) }, Modifier.padding(end = 6.dp),
                    colors = FilterChipDefaults.filterChipColors(selectedContainerColor = Poko.brand.copy(alpha = 0.2f)))
            }
            TextButton({ showRule = !showRule; save() }) { Text("📖 Quy tắc", color = if (showRule) Poko.brandDeep else Poko.muted, fontSize = 12.sp, maxLines = 1) }
            TextButton({ settings = !settings }) { Text("⚙", fontSize = 16.sp, modifier = Modifier.a11y("Cài đặt")) }
        }
        if (settings) Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(Poko.card).padding(12.dp)) {
            Text("Thể cần chia (${picked.size}/${FORMS.size}): mỗi từ được chia lần lượt qua các thể đã chọn", fontWeight = FontWeight.Bold, fontSize = 13.sp)
            FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                FORMS.forEach { (id, names) ->
                    FilterChip(id in picked, { picked = if (id in picked) (if (picked.size > 1) picked - id else picked) else picked + id; save(); restart() },
                        { Text(names.first, style = ja) }, colors = FilterChipDefaults.filterChipColors(selectedContainerColor = Poko.brand.copy(alpha = 0.2f)))
                }
            }
        }
        if (q == null) {
            Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(18.dp)).background(Poko.card).padding(20.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                Text("Xong lượt! Đúng $ok/$total", fontWeight = FontWeight.ExtraBold, fontSize = 20.sp)
                Row(Modifier.padding(top = 12.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (wrong.isNotEmpty()) Button({ restart(wrong) }, colors = ButtonDefaults.buttonColors(containerColor = Poko.brand)) { Text("Làm lại ${wrong.size} câu sai") }
                    TextButton({ restart() }) { Text("Lượt mới") }
                }
            }
            return@Column
        }
        val (verb, form) = q
        val names = FORMS.first { it.first == form }.second
        Text("Câu ${i + 1}/${qs.size} · đúng $ok", color = Poko.muted, fontSize = 12.sp)
        Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(18.dp)).background(Poko.card).padding(18.dp), horizontalAlignment = Alignment.CenterHorizontally) {
            Text(listOf("", "Nhóm 1", "Nhóm 2", "Nhóm 3")[verb.g], color = Poko.brandDeep, fontSize = 11.sp, fontWeight = FontWeight.Bold)
            Text(verb.kanji, fontSize = 30.sp, fontWeight = FontWeight.Bold, style = ja)
            if (verb.kanji != verb.kana) Text(verb.kana, color = Poko.muted, fontSize = 15.sp, style = ja)
            Text(verb.vi, color = Poko.muted, fontSize = 13.sp)
            Text("→ ${names.first} (${names.second})", fontWeight = FontWeight.Bold, fontSize = 17.sp, style = ja, modifier = Modifier.padding(top = 8.dp))
        }
        if (showRule || res == false) Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(androidx.compose.ui.graphics.lerp(Poko.card, Poko.accent, 0.12f)).border(1.dp, androidx.compose.ui.graphics.lerp(Poko.line, Poko.accent, 0.45f), RoundedCornerShape(12.dp)).padding(10.dp)) {
            ruleRows(verb, form).filter { (t, _) -> res == false || "ngoại lệ" !in t }.forEach { (t, hit) ->
                Text(t, style = ja, fontSize = 14.sp, fontWeight = if (res != false || hit) FontWeight.Bold else FontWeight.Normal,
                    color = if (res != false || hit) Poko.accent else Poko.accent.copy(alpha = 0.6f))
            }
        }
        if (!typing) {
            options.chunked(2).forEach { pair ->
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    pair.forEach { o ->
                        // Web: emerald-500 / rose-400 borders over emerald-50 / rose-50, as the site theme repaints them (12% hue fills, rose border 45% over line).
                        val tone = when { res == null -> Poko.line; o == kanaAns -> Color(0xFF10B981); o == chosen -> androidx.compose.ui.graphics.lerp(Poko.line, Poko.error, 0.45f); else -> Poko.line }
                        val fill = when { res == null -> Poko.card; o == kanaAns -> androidx.compose.ui.graphics.lerp(Poko.card, Poko.success, 0.12f); o == chosen -> androidx.compose.ui.graphics.lerp(Poko.card, Poko.error, 0.12f); else -> Poko.card }
                        val ink = when { res == null -> Poko.ink; o == kanaAns -> Poko.success; o == chosen -> Poko.error; else -> Color(0xFF64748B) }
                        val gone = res == null && hinted?.contains(o) == true
                        Text(o, style = ja, color = ink, fontSize = 18.sp, fontWeight = FontWeight.Bold, textAlign = androidx.compose.ui.text.style.TextAlign.Center,
                            textDecoration = if (gone) androidx.compose.ui.text.style.TextDecoration.LineThrough else null,
                            modifier = Modifier.weight(1f).alpha(if (gone) 0.25f else 1f).clip(RoundedCornerShape(12.dp)).background(fill).border(2.dp, tone, RoundedCornerShape(12.dp))
                                .clickable(enabled = res == null && !gone) { chosen = o; grade(o == kanaAns) }.padding(vertical = 14.dp))
                    }
                }
            }
        } else {
            OutlinedTextField(text, { if (res == null) text = Kana.fromRomaji(it) }, Modifier.fillMaxWidth(), placeholder = { Text("Gõ romaji (tự đổi sang kana) hoặc kanji") },
                singleLine = true, textStyle = ja.copy(fontSize = 18.sp))
        }
        if (res == null) Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            HintButton(if (typing) "Nửa đáp án" else "50/50", enabled = hinted == null) {
                if (!typing) hinted = options.filter { it != kanaAns }.shuffled().take(2)
                else { hinted = emptyList(); text = kanaAns.take((kanaAns.length + 1) / 2) }
            }
            if (typing) OutlinedButton({ text = kanaAns; chosen = null; grade(false) }) { Text("Xem đáp án") }
            if (typing) Button({ grade(Kana.isCorrect(text, kanjiAns, kanaAns)) }, enabled = text.isNotBlank(), modifier = Modifier.weight(1f),
                shape = RoundedCornerShape(12.dp), colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFEC4899), contentColor = Poko.ink)) { Text("Kiểm tra", fontWeight = FontWeight.Bold) }
        }
        res?.let { right ->
            Text(if (right) "Chính xác!" else "Đáp án: ${if (kanjiAns == kanaAns) kanaAns else "$kanjiAns（$kanaAns）"}", style = ja,
                color = if (right) Poko.success else Poko.error, fontWeight = FontWeight.Bold, fontSize = 16.sp)
            Button({ i++; text = ""; chosen = null; res = null; hinted = null }, Modifier.fillMaxWidth(), shape = RoundedCornerShape(12.dp), colors = ButtonDefaults.buttonColors(containerColor = Poko.soft, contentColor = Poko.ink)) { Text("Tiếp", fontWeight = FontWeight.Bold) }
        }
    }
}

internal fun parseVerbs(e: kotlinx.serialization.json.JsonElement?) = e.arr().mapNotNull { r ->
    val a = r.arr().map { (it as? JsonPrimitive)?.content.orEmpty() }
    if (a.size >= 4) Verb(a[0], a[1], a[2].toIntOrNull() ?: 1, a[3]) else null
}

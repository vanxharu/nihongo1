package app.nihongo.study.nativeapp

import android.content.Context
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.wrapContentHeight
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.Spacer
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.draw.shadow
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
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.focus.focusRequester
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
    // Web VocabConjugateMode + useRomajiField: the box keeps what was typed so a Telex keyboard keeps working; text is the keys (romaji).
    val field = remember { RomajiField() }
    val text = field.keys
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
    fun restart(r: List<Pair<Verb, String>>? = null) { retry = r; run++; i = 0; field.set(""); chosen = null; res = null; wrong = emptyList(); ok = 0; total = 0 }
    val q = qs.getOrNull(i)
    val kanaAns = q?.let { conjugate(it.first.kana, it.first.g, it.second) }.orEmpty()
    val kanjiAns = q?.let { conjugate(it.first.kanji, it.first.g, it.second, true) }.orEmpty()
    val options = remember(q) { q?.let { (listOf(kanaAns) + conjDistractors(it.first, it.second, kanaAns)).shuffled() }.orEmpty() }
    fun grade(right: Boolean) { Buddy.react(right); res = right; total++; if (right) ok++ else wrong = wrong + q!! }
    fun nextQ() { i++; field.set(""); chosen = null; res = null; hinted = null }
    // Tự điền: Enter (✓) checks, then goes on; the field stays focused across questions so the keyboard never closes.
    fun enter() { if (res != null) nextQ() else if (text.isNotBlank()) grade(Kana.isCorrect(text, kanjiAns, kanaAns)) }
    val focus = remember { androidx.compose.ui.focus.FocusRequester() }
    LaunchedEffect(typing, run) { if (typing) runCatching { focus.requestFocus() } }
    val ja = TextStyle(localeList = JaLocale)
    Column(modifier.fillMaxSize()) {
    Column(Modifier.weight(1f).fillMaxWidth().verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        // Web: a segmented "Chọn đáp án | Tự điền", then 📖 Quy tắc and ⚙ at the right (site theme: slate-100/white → surface, amber-100 → 12% accent).
        Row(verticalAlignment = Alignment.CenterVertically) {
            Row(Modifier.clip(RoundedCornerShape(8.dp)).background(Poko.card).padding(2.dp)) {
                listOf(false to "Chọn đáp án", true to "Tự điền").forEach { (t, label) ->
                    Text(label, color = if (typing == t) Poko.ink else Poko.muted, fontSize = 12.sp, fontWeight = FontWeight.Bold, maxLines = 1, softWrap = false,
                        modifier = Modifier.then(if (typing == t) Modifier.shadow(1.dp, RoundedCornerShape(6.dp)) else Modifier).clip(RoundedCornerShape(6.dp))
                            .background(if (typing == t) Poko.card else Color.Transparent).clickable(role = Role.RadioButton) { typing = t; save() }
                            .semantics { selected = typing == t }.padding(12.dp, 6.dp))
                }
            }
            Spacer(Modifier.weight(1f))
            Text("📖 Quy tắc", color = if (showRule) Poko.accent else Poko.muted, fontSize = 12.sp, fontWeight = FontWeight.Bold, maxLines = 1, softWrap = false,
                modifier = Modifier.clip(RoundedCornerShape(6.dp)).background(if (showRule) mix(Poko.accent, 0.12f) else Color.Transparent)
                    .clickable(role = Role.Button) { showRule = !showRule; save() }.semantics { selected = showRule }.padding(8.dp, 6.dp))
            Text("⚙", fontSize = 16.sp, color = if (settings) Poko.ink else Poko.muted, modifier = Modifier.padding(start = 4.dp).clip(RoundedCornerShape(6.dp))
                .background(if (settings) Poko.card else Color.Transparent).clickable(role = Role.Button) { settings = !settings }.padding(6.dp).a11y("Cài đặt thể cần chia"))
        }
        if (settings) Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(Poko.card).border(1.dp, Poko.line, RoundedCornerShape(12.dp)).padding(12.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text("Thể cần chia (${picked.size}/${FORMS.size}) — mỗi từ được chia lần lượt qua các thể đã chọn", fontWeight = FontWeight.Bold, fontSize = 14.sp)
            FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                FORMS.forEach { (id, names) ->
                    val on = id in picked
                    // pill(): slate-900 → soft with ink text, white → surface; borders → line.
                    Text(names.first, style = ja, color = Poko.ink, fontSize = 12.sp, fontWeight = FontWeight.Bold, modifier = Modifier.clip(RoundedCornerShape(6.dp))
                        .background(if (on) Poko.soft else Poko.card).border(1.dp, Poko.line, RoundedCornerShape(6.dp))
                        .clickable(role = Role.Checkbox) { picked = if (on) (if (picked.size > 1) picked - id else picked) else picked + id; save(); restart() }
                        .semantics { selected = on }.padding(10.dp, 6.dp))
                }
            }
        }
        if (q == null) {
            Column(Modifier.fillMaxWidth().padding(vertical = 32.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text("$ok/$total", color = Poko.success, fontWeight = FontWeight.Black, fontSize = 36.sp)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (wrong.isNotEmpty()) Text("Ôn lại ${wrong.size} câu sai", color = Poko.error, fontSize = 14.sp, fontWeight = FontWeight.Bold, modifier = Modifier.heightIn(min = 44.dp)
                        .clip(RoundedCornerShape(12.dp)).border(2.dp, Pink, RoundedCornerShape(12.dp)).clickable(role = Role.Button) { restart(wrong) }.wrapContentHeight().padding(horizontal = 20.dp))
                    Text("Làm lại", color = Poko.ink, fontSize = 14.sp, fontWeight = FontWeight.Bold, modifier = Modifier.heightIn(min = 44.dp).clip(RoundedCornerShape(12.dp))
                        .background(Pink).clickable(role = Role.Button) { restart() }.wrapContentHeight().padding(horizontal = 24.dp))
                }
            }
            return@Column
        }
        val (verb, form) = q
        val names = FORMS.first { it.first == form }.second
        // Web: "i/n · Đúng ok/total" in mono, a pink progress bar, then the verb centred with its NHÓM badge.
        Row(Modifier.fillMaxWidth()) {
            Text("${i + 1}/${qs.size}", color = Poko.muted, fontSize = 12.sp, fontFamily = FontFamily.Monospace, modifier = Modifier.weight(1f))
            Text("Đúng $ok/$total", color = Poko.muted, fontSize = 12.sp, fontFamily = FontFamily.Monospace)
        }
        Box(Modifier.fillMaxWidth().height(6.dp).clip(RoundedCornerShape(3.dp)).background(Poko.card)) {
            Box(Modifier.fillMaxWidth(i.toFloat() / qs.size).fillMaxHeight().background(Pink))
        }
        Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(4.dp)) {
            val hue = listOf(Poko.error, Poko.error, Poko.success, Poko.info)[verb.g]
            Text("NHÓM ${verb.g}", color = hue, fontSize = 12.sp, fontWeight = FontWeight.ExtraBold, modifier = Modifier.clip(RoundedCornerShape(6.dp)).background(mix(hue, 0.12f)).padding(8.dp, 2.dp))
            // Web ConjText(form = "masu"): the verb is shown in its ます form.
            val mk = conjugate(verb.kanji, verb.g, "masu", true); val mh = conjugate(verb.kana, verb.g, "masu")
            Text(mk, fontSize = 30.sp, fontWeight = FontWeight.ExtraBold, style = ja)
            if (mk != mh) Text(mh, color = Poko.muted, fontSize = 14.sp, style = ja)
            Text(verb.vi, color = Poko.muted, fontSize = 14.sp)
            Text(buildAnnotatedString { append("→ ${names.first} "); withStyle(SpanStyle(color = Poko.muted, fontWeight = FontWeight.Normal)) { append("(${names.second})") } },
                color = Poko.error, fontWeight = FontWeight.Bold, fontSize = 16.sp, style = ja)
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
            val tone = when (res) { true -> Color(0xFF10B981); false -> androidx.compose.ui.graphics.lerp(Poko.line, Poko.error, 0.45f); null -> Poko.line }
            // Never disabled: a disabled field loses focus and the keyboard closes. Once graded, typing is ignored instead.
            androidx.compose.foundation.text.BasicTextField(field.value, { if (res == null) field.change(it) }, singleLine = true,
                textStyle = ja.copy(fontSize = 18.sp, color = Poko.ink), cursorBrush = androidx.compose.ui.graphics.SolidColor(Poko.ink),
                keyboardOptions = androidx.compose.foundation.text.KeyboardOptions(autoCorrectEnabled = false, imeAction = androidx.compose.ui.text.input.ImeAction.Done),
                keyboardActions = androidx.compose.foundation.text.KeyboardActions(onDone = { enter() }),
                modifier = Modifier.fillMaxWidth().focusRequester(focus).heightIn(min = 48.dp).clip(RoundedCornerShape(12.dp))
                    .background(when (res) { true -> mix(Poko.success, 0.12f); false -> mix(Poko.error, 0.12f); null -> Poko.card }).border(2.dp, tone, RoundedCornerShape(12.dp))
                    .a11y("Gõ romaji (tự đổi sang kana) hoặc kanji"),
                decorationBox = { inner -> Box(Modifier.padding(12.dp, 10.dp)) { if (field.value.text.isEmpty()) Text("Gõ romaji (tự đổi sang kana) hoặc kanji", color = Poko.muted, fontSize = 18.sp); inner() } })
            if (res == null && field.preview.isNotEmpty()) Text("→ ${field.preview}", style = ja, color = Poko.ink, fontSize = 18.sp, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth())
        }
        // Chọn đáp án keeps 50/50 here; Tự điền has its buttons on the bar on top of the keyboard.
        if (res == null && !typing) HintButton("50/50", enabled = hinted == null) { hinted = options.filter { it != kanaAns }.shuffled().take(2) }
        res?.let { right ->
            Text(if (right) "Chính xác!" else "Đáp án: ${if (kanjiAns == kanaAns) kanaAns else "$kanjiAns（$kanaAns）"}", style = ja,
                color = if (right) Poko.success else Poko.error, fontWeight = FontWeight.Bold, fontSize = 14.sp)
            if (!typing) Text("Tiếp", color = Poko.ink, fontSize = 14.sp, fontWeight = FontWeight.Bold, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth().heightIn(min = 44.dp)
                .clip(RoundedCornerShape(12.dp)).background(Poko.soft).clickable(role = Role.Button) { nextQ() }.wrapContentHeight())
        }
    }
    if (typing && q != null) KeyboardBar(res != null, ::enter) {
        if (res == null) {
            HintButton("Nửa đáp án", enabled = hinted == null) { hinted = emptyList(); field.set(kanaAns.take((kanaAns.length + 1) / 2)) }
            Text("👁 Đáp án", color = Poko.muted, fontSize = 13.sp, fontWeight = FontWeight.Bold, maxLines = 1, softWrap = false,
                modifier = Modifier.clip(RoundedCornerShape(10.dp)).clickable(role = Role.Button) { field.set(kanaAns); chosen = null; grade(false) }.padding(10.dp, 8.dp))
        }
    }
    }
}

internal fun parseVerbs(e: kotlinx.serialization.json.JsonElement?) = e.arr().mapNotNull { r ->
    val a = r.arr().map { (it as? JsonPrimitive)?.content.orEmpty() }
    if (a.size >= 4) Verb(a[0], a[1], a[2].toIntOrNull() ?: 1, a[3]) else null
}

/** Tailwind pink-500: the site keeps it on Chia từ buttons and the progress bar. */
private val Pink = Color(0xFFEC4899)

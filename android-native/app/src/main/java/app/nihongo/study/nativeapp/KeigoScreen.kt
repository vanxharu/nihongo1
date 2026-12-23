package app.nihongo.study.nativeapp

import androidx.compose.runtime.key
import androidx.compose.material3.OutlinedButton
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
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
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject

/** Kính ngữ: the keigo deck (flashcards with SRS) and the 敬語の指針 theory, as on the web. */
private val Good get() = Poko.success
private val Bad get() = Poko.error
private val LocalFuri = compositionLocalOf<JsonObject?> { null }
private val LocalShowVi = compositionLocalOf { true }
/** Opens the assistant with a prepared question and the item being read as context (web useAskKeigoAi). */
private val LocalKeigoAsk = compositionLocalOf<(String, String?) -> Unit> { { _, _ -> } }

@Composable
fun KeigoScreen(modifier: Modifier) {
    val context = LocalContext.current
    val speech = LocalSpeech.current
    var deck by remember { mutableStateOf<List<Word>>(emptyList()) }
    LaunchedEffect(Unit) { deck = Words.load(context, "data/keigo-deck.json") }
    val data = rememberData(null, "data/keigo.json") { it.obj() }
    var part by rememberSaveable { mutableStateOf("deck") }
    var askDraft by rememberSaveable { mutableStateOf("") }
    var askContext by rememberSaveable { mutableStateOf<String?>(null) }
    var askKey by rememberSaveable { mutableStateOf(0) }
    var showVi by rememberSaveable { mutableStateOf(context.getSharedPreferences("ui", 0).getBoolean("keigo_show_vi", true)) }

    Column(modifier.fillMaxSize()) {
        LazyRow(contentPadding = PaddingValues(16.dp, 8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.CenterVertically) {
            items(listOf("deck" to "Thẻ từ", "nham" to "Dễ nhầm & mẹo", "loai" to "5 loại", "quy-tac" to "Quy tắc",
                "bang" to "Bảng động từ", "tinh-huong" to "Tình huống", "ai" to "✨ Hỏi AI")) { (id, label) ->
                FilterChip(selected = part == id, onClick = { part = id }, label = { Text(label) },
                    colors = FilterChipDefaults.filterChipColors(selectedContainerColor = Poko.brand.copy(alpha = 0.2f)))
            }
            item {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text("Nghĩa", fontSize = 13.sp, color = Poko.muted)
                    Switch(showVi, { showVi = it; context.getSharedPreferences("ui", 0).edit().putBoolean("keigo_show_vi", it).apply() },
                        colors = SwitchDefaults.colors(checkedTrackColor = Poko.brand), modifier = Modifier.padding(start = 4.dp))
                }
            }
        }
        if (part == "deck") {
            if (deck.isNotEmpty()) WordDeck(deck, deck.map { it.level }.distinct(), { it.substringBefore(':') }, speech, Modifier)
            return
        }
        if (part == "ai") { key(askKey) { KeigoAssistant(Modifier.weight(1f), askDraft, askContext) }; return }
        CompositionLocalProvider(LocalKeigoAsk provides { d, c -> askDraft = d; askContext = c; askKey++; part = "ai" }) {
            data?.let { KeigoTheory(part, it, showVi) }
        }
    }
}

/** One theory page of Kính ngữ ([part]: nham, loai, quy-tac, bang, tinh-huong). */
@Composable
internal fun KeigoTheory(part: String, d: JsonObject, showVi: Boolean) {
        CompositionLocalProvider(LocalFuri provides d["furigana"].obj(), LocalShowVi provides showVi) {
            LazyColumn(contentPadding = PaddingValues(16.dp, 4.dp, 16.dp, 24.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                when (part) {
                    "nham" -> {
                        item {
                            Section("3 câu tự hỏi trước khi nói") {
                                d["decision"].arr().mapNotNull { it.obj() }.forEachIndexed { i, q ->
                                    R("${i + 1}. ${q.str("q")}", bold = true)
                                    R("→ ${q.str("yes")}", color = Good)
                                    R("→ ${q.str("no")}", color = Poko.muted)
                                }
                            }
                        }
                        items(d["tips"].arr().mapNotNull { it.obj() }) { t ->
                            Section(t.str("title")) { R(t.str("body")); Examples(t["examples"]) }
                        }
                        item { Text("Các cặp dễ nhầm", fontWeight = FontWeight.Bold, fontSize = 16.sp, modifier = Modifier.padding(top = 4.dp)) }
                        items(d["confusions"].arr().mapNotNull { it.obj() }) { c -> Confusion(c) }
                    }
                    "loai" -> items(d["types"].arr().mapNotNull { it.obj() }) { t ->
                        Section("${t.str("name")}（${t.str("reading")}）· ${t.str("vi")}") {
                            R(t.str("pattern"), bold = true)
                            R(t.str("definition"), color = Poko.muted)
                            Vi(t.str("definitionVi"))
                            t.strs("points").forEach { R("• $it") }
                            if (t.strs("words").isNotEmpty()) R("Ví dụ: " + t.strs("words").joinToString("・"), color = Poko.brandDeep)
                            Examples(t["examples"])
                        }
                    }
                    "quy-tac" -> items(d["rules"].arr().mapNotNull { it.obj() }) { r ->
                        Section(r.str("title")) { R(r.str("vi")); Examples(r["good"], good = true); Examples(r["bad"], good = false) }
                    }
                    "bang" -> items(d["verbs"].arr().mapNotNull { it.obj() }) { v -> Verb(v, d["columns"].arr().mapNotNull { it.obj() }) }
                    "tinh-huong" -> d["situations"].arr().mapNotNull { it.obj() }.groupBy { it.str("group") }.forEach { (group, list) ->
                        item { Text(group, fontWeight = FontWeight.Bold, fontSize = 16.sp, modifier = Modifier.padding(top = 6.dp)) }
                        items(list) { s -> Situation(s, d["lineVi"].obj()) }
                    }
                }
                item { Credits(d["source"].obj()) }
            }
        }
}

/** Source line of the web's Credits footer (文化庁「敬語の指針」, PDF gốc, terms). */
@Composable
private fun Credits(src: JsonObject?) {
    val uri = androidx.compose.ui.platform.LocalUriHandler.current
    Column(Modifier.padding(top = 8.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Text(src.str("credit"), color = Poko.muted, fontSize = 11.sp, lineHeight = 18.sp, style = androidx.compose.ui.text.TextStyle(localeList = JaLocale))
        Text("Nguồn: ${src.str("publisher")} · PDF gốc ↗", color = Poko.muted, fontSize = 11.sp, textDecoration = androidx.compose.ui.text.style.TextDecoration.Underline,
            modifier = Modifier.clickable { runCatching { uri.openUri(src.str("url")) } })
        Text("Điều khoản: 文部科学省ウェブサイト利用規約 (tương thích CC BY 4.0). Một số câu ví dụ trên thẻ lấy từ Tatoeba (CC BY 2.0 FR, ghi số câu và tác giả ở từng thẻ). Nghĩa, bản dịch và giải thích tiếng Việt do app biên soạn.",
            color = Poko.muted, fontSize = 11.sp, lineHeight = 16.sp, modifier = Modifier.clickable { runCatching { uri.openUri(src.str("terms")) } })
    }
}

@Composable
private fun AskButton(label: String, draft: String, context: String) {
    val ask = LocalKeigoAsk.current
    OutlinedButton({ ask(draft, context) }, shape = RoundedCornerShape(50), contentPadding = PaddingValues(10.dp, 2.dp),
        modifier = Modifier.padding(top = 4.dp).height(30.dp)) { Text("✨ $label", fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = Poko.brandDeep) }
}

/** Text with the bundled keigo furigana (or {漢字|よみ} marks), like the web's <R>. */
@Composable
private fun R(text: String, bold: Boolean = false, color: Color = Poko.ink, size: Int = 15) {
    val marked = LocalFuri.current.str(text).ifEmpty { text }
    RubyText(parseMarked(marked), size = size.sp, bold = bold, color = color, rubyColor = Poko.muted)
}

@Composable
private fun Vi(text: String) { if (LocalShowVi.current && text.isNotEmpty()) R(text, color = Poko.muted, size = 13) }

@Composable
private fun Examples(list: JsonElement?, good: Boolean? = null) {
    val speech = LocalSpeech.current
    list.arr().mapNotNull { it.obj() }.forEach { ex ->
        Column(Modifier.fillMaxWidth().clickable(enabled = good != false) { speech.say(ex.str("ja").replace(Regex("[{}|]"), "")) }
            .padding(vertical = 4.dp)) {
            val mark = when (good) { true -> "✓ "; false -> "✗ "; null -> "" }
            R(mark + ex.str("ja"), color = if (good == false) Bad else Poko.ink, size = 16)
            if (ex.str("plain").isNotEmpty()) R("thường: " + ex.str("plain"), color = Poko.muted, size = 13)
            Vi(ex.str("vi"))
        }
    }
}

@Composable
private fun Confusion(c: JsonObject) {
    var open by rememberSaveable(c.str("id")) { mutableStateOf(false) }
    Card(onClick = { open = !open }) {
        val pair = c.strs("pair")
        Row(verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.weight(1f)) { R(pair.joinToString("  vs  "), bold = true, size = 16) }
            Text(c.str("ref"), color = Poko.muted, fontSize = 11.sp)
            Text(if (open) " ▴" else " ▾", color = Poko.muted)
        }
        if (open) {
            val who = c.strs("who")
            pair.forEachIndexed { i, p -> R("$p: ${who.getOrElse(i) { "" }}") }
            R("Vì sao dễ nhầm: ${c.str("trap")}")
            R("Cách nhớ: ${c.str("fix")}", color = Poko.brandDeep)
            Examples(kotlinx.serialization.json.JsonArray(listOfNotNull(c["good"])), good = true)
            Examples(kotlinx.serialization.json.JsonArray(listOfNotNull(c["bad"])), good = false)
            AskButton("Hỏi AI thêm ví dụ", "Cho tôi thêm 3 ví dụ phân biệt ${pair.getOrElse(0) { "" }} và ${pair.getOrElse(1) { "" }}, kèm giải thích ngắn.",
                "${pair.getOrElse(0) { "" }} vs ${pair.getOrElse(1) { "" }}: ${c.strs("who").joinToString(" / ")}")
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun Verb(v: JsonObject, columns: List<JsonObject>) {
    val speech = LocalSpeech.current
    Card {
        Row(verticalAlignment = Alignment.CenterVertically) {
            R(v.str("plain"), bold = true, size = 18)
            Text("  ${v.str("plainKana")} · ${v.str("vi")}", color = Poko.muted, fontSize = 13.sp)
        }
        columns.forEach { col ->
            val forms = v[col.str("key")].arr().mapNotNull { it.obj() }
            FlowRow(Modifier.padding(top = 4.dp)) {
                Text(col.str("vi"), color = Poko.brandDeep, fontSize = 13.sp, modifier = Modifier.padding(end = 8.dp))
                if (forms.isEmpty()) Text("—", color = Poko.muted)
                forms.forEach { f ->
                    Text(f.str("ja") + if (f.str("kana") != f.str("ja")) "（${f.str("kana")}）" else "", fontSize = 15.sp,
                        style = androidx.compose.ui.text.TextStyle(localeList = JaLocale),
                        modifier = Modifier.clickable { speech.say(f.str("kana")) }.padding(end = 10.dp))
                }
            }
        }
        if (v.str("note").isNotEmpty()) R(v.str("note"), color = Poko.muted, size = 13)
    }
}

@Composable
private fun Situation(s: JsonObject, lineVi: JsonObject?) {
    var open by rememberSaveable(s.str("id")) { mutableStateOf(false) }
    Card(onClick = { open = !open }) {
        Text(s.str("ref"), color = Poko.muted, fontSize = 11.sp)
        R(s.str("ja"))
        Vi(s.str("vi"))
        if (open) {
            if (s.str("bad").isNotEmpty()) { R("✗ " + s.str("bad"), color = Bad); Vi(lineVi.str(s.str("bad"))) }
            s.strs("good").forEach { R("✓ $it", color = Good); Vi(lineVi.str(it)) }
            R(s.str("explain"), color = Poko.muted, size = 14)
            val bad = s.str("bad").let { if (it.isEmpty()) "" else "✗ $it\n" }
            AskButton("Hỏi AI", "Giải thích tình huống này kỹ hơn và cho tôi thêm một tình huống tương tự để luyện.",
                "${s.str("ref")} ${s.str("ja")}\n$bad✓ ${s.strs("good").joinToString(" / ")}")
        }
    }
}

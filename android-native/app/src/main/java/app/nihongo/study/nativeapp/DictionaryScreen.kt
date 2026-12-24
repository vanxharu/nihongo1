package app.nihongo.study.nativeapp

import android.content.Context
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.alpha
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.ui.Alignment
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.font.FontFamily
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
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AssistChip
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.launch
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

/** The web's TRENDING_KEYWORDS (word, gloss). */
private val TRENDING = listOf("日本" to "Nhật Bản", "ありがとう" to "Cảm ơn", "食べる" to "Ăn (V2)", "先生" to "Thầy cô", "頑張る" to "Cố gắng",
    "友達" to "Bạn bè", "桜" to "Hoa anh đào", "大切" to "Quan trọng", "約束" to "Lời hứa", "〜てから" to "Sau khi làm V")
private val Indigo = Color(0xFF4F46E5)
private val Violet = Color(0xFF7C3AED)
private val Slate get() = Poko.muted // web text-slate-400, which the site theme paints muted

/** Last searches, newest first (the web keeps its own in todaii_dict_search_history). */
private object DictHistory {
    private fun prefs(c: Context) = c.getSharedPreferences("dictionary", Context.MODE_PRIVATE)
    fun get(c: Context): List<String> = runCatching { Json.parseToJsonElement(prefs(c).getString("history", "[]")!!).arr()
        .mapNotNull { (it as? JsonPrimitive)?.content } }.getOrDefault(emptyList())
    fun clear(c: Context) = prefs(c).edit().remove("history").apply()
    fun add(c: Context, term: String): List<String> = (listOf(term) + get(c).filter { it != term }).take(10).also { l ->
        prefs(c).edit().putString("history", JsonArray(l.map(::JsonPrimitive)).toString()).apply()
    }
}

@Composable
fun DictionaryScreen(modifier: Modifier) {
    val api = LocalApi.current
    val profile = LocalProfile.current
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var query by rememberSaveable { mutableStateOf("") }
    var history by remember { mutableStateOf(DictHistory.get(context)) }
    var result by remember { mutableStateOf<JsonObject?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    var loading by remember { mutableStateOf(false) }
    var saving by remember { mutableStateOf<Map<String, String>?>(null) }
    saving?.let { w -> SaveToNotebookDialog(w) { saving = null } }
    // The same word from the app's own N5–N3 list: shown at once, and the only answer when offline.
    var local by remember { mutableStateOf<Word?>(null) }

    fun search(term: String = query.trim()) {
        if (term.isEmpty() || loading) return
        query = term; loading = true; error = null; result = null
        history = DictHistory.add(context, term)
        local = null
        scope.launch { local = Words.all(context).firstOrNull { it.word == term || it.reading == term } }
        scope.launch {
            runCatching { api.post("/api/reading/lookup-word", JsonObject(mapOf("word" to JsonPrimitive(term))).toString()) }
                .onSuccess { text ->
                    val body = runCatching { Json.parseToJsonElement(text).obj() }.getOrNull()
                    val data = body?.get("data").obj() ?: body
                    if (data.str("word").isNotEmpty()) result = data else error = "Không tìm thấy từ vựng này. Vui lòng thử từ khóa khác."
                }
                // Never invent a meaning: an error is shown as an error.
                .onFailure { error = it.message?.takeIf { m -> !m.startsWith("HTTP") } ?: "Chưa tra được từ này (lỗi kết nối hoặc máy chủ đang bận). Vui lòng thử lại sau." }
            loading = false
        }
    }

    // "Tra Poko" on text selected in another app: "/tu-dien?q=…".
    androidx.compose.runtime.LaunchedEffect(deepLink.value) { takeDeep("/tu-dien")?.let { queryParam(it, "q") }?.let { search(it) } }
    Column(modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp))
            .background(Brush.horizontalGradient(listOf(Color(0xFF0F172A), Color(0xFF1E1B4B), Color(0xFF0F172A)))).padding(20.dp)) {
            // Web hero: the gradient keeps its colours; the theme paints text-indigo-300 primary, keeps h1/p white, and the search box soft + line + ink.
            Text("📖  TODAII JISHO NHẬT - VIỆT", color = Poko.brand, fontSize = 12.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.sp)
            Text("Tra từ điển tiếng Nhật thông minh", color = Color.White, fontSize = 24.sp, fontWeight = FontWeight.Black, lineHeight = 30.sp,
                modifier = Modifier.padding(top = 8.dp))
            Text("Tra cứu toàn diện Kanji, Hiragana, Katakana, Romaji, Hán Việt, câu ví dụ, ngữ pháp & phân tích bộ thủ chi tiết.",
                color = Color.White, fontSize = 14.sp, modifier = Modifier.padding(top = 4.dp))
            OutlinedTextField(query, { query = it }, placeholder = { Text("Kanji, kana, romaji, tiếng Việt", color = Slate) }, singleLine = true,
                leadingIcon = { Text("🔍") }, shape = RoundedCornerShape(12.dp), modifier = Modifier.fillMaxWidth().padding(top = 20.dp),
                colors = OutlinedTextFieldDefaults.colors(focusedContainerColor = Poko.soft.copy(alpha = 0.9f), unfocusedContainerColor = Poko.soft.copy(alpha = 0.9f),
                    focusedTextColor = Poko.ink, unfocusedTextColor = Poko.ink, unfocusedBorderColor = Poko.line, focusedBorderColor = Indigo),
                keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search), keyboardActions = KeyboardActions(onSearch = { search() }))
            Box(Modifier.padding(top = 8.dp).fillMaxWidth().clip(RoundedCornerShape(12.dp))
                .background(Brush.horizontalGradient(listOf(Indigo, Violet))).alpha(if (loading || query.isBlank()) 0.5f else 1f)
                .clickable(enabled = !loading && query.isNotBlank(), role = Role.Button) { search() }.padding(12.dp), contentAlignment = Alignment.Center) {
                Text(if (loading) "⏳ Đang tra..." else "🔍 Tra từ", color = Color.White, fontWeight = FontWeight.Bold, fontSize = 14.sp)
            }
        }
        if (result == null && !loading && error == null) {
            DictTrending { search(it) }
            DictHistoryChips(history, onClear = { DictHistory.clear(context); history = emptyList() }) { search(it) }
        }
        if (result == null) local?.let { w ->
            val speech = LocalSpeech.current
            Card(onClick = { speech.say(w.word) }) {
                Text("Trong bộ từ ${w.level} của app", color = Poko.brandDeep, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                RubyText(w.wordRuby, size = 28.sp, bold = true)
                Text(w.meaning, fontSize = 16.sp)
                if (w.exampleRuby.isNotEmpty()) { RubyText(w.exampleRuby, size = 15.sp, rubyColor = Poko.muted); Text(w.exampleVi, color = Poko.muted, fontSize = 13.sp) }
            }
        }
        if (loading) Card {
            Column(Modifier.fillMaxWidth().padding(24.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                CircularProgressIndicator(color = Indigo)
                Text("Đang tra cứu từ điển chuyên sâu Todaii...", color = Poko.muted, fontSize = 14.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(top = 12.dp))
            }
        }
        error?.let { Text("⚠ $it", color = Poko.error, fontSize = 14.sp, modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(Poko.errorSoft).padding(16.dp)) }
        result?.let { r ->
            DictResult(r, onSave = {
                val ex = r["examples"].arr().firstOrNull().obj()
                saving = mapOf(
                    "kanji" to r.str("word"), "furigana" to r.str("reading"), "meaning" to r.strs("meanings").joinToString("; "),
                    "hanViet" to r.str("hanViet"), "level" to r.str("jlpt").ifEmpty { "N5" }, "example" to ex.str("japanese"),
                    "exampleMeaning" to ex.str("vietnamese"), "source" to "dictionary",
                )
            }, onSearch = { search(it) })
        }
        // Web: with a result, error or loading, the keywords and history move to the bottom (order-last).
        if (result != null || error != null || loading) {
            DictTrending { search(it) }
            DictHistoryChips(history, onClear = { DictHistory.clear(context); history = emptyList() }) { search(it) }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun DictTrending(onPick: (String) -> Unit) {
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text("📈 Từ khóa thịnh hành:", color = Poko.muted, fontSize = 12.sp, fontWeight = FontWeight.Bold, modifier = Modifier.align(Alignment.CenterVertically))
        TRENDING.forEach { (w, m) ->
            Text("$w ($m)", fontSize = 12.sp, fontWeight = FontWeight.SemiBold, style = TextStyle(localeList = JaLocale),
                modifier = Modifier.clip(RoundedCornerShape(8.dp)).background(Poko.card).border(1.dp, Poko.line, RoundedCornerShape(8.dp))
                    .clickable(role = Role.Button) { onPick(w) }.padding(10.dp, 4.dp))
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun DictHistoryChips(history: List<String>, onClear: () -> Unit, onPick: (String) -> Unit) {
    if (history.isEmpty()) return
    Row(verticalAlignment = Alignment.Top) {
        FlowRow(Modifier.weight(1f), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Text("🕘 Lịch sử gần đây:", color = Slate, fontSize = 12.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.align(Alignment.CenterVertically))
            history.forEach { h ->
                Text(h, fontSize = 12.sp, fontWeight = FontWeight.Medium, style = TextStyle(localeList = JaLocale), color = Poko.ink,
                    modifier = Modifier.clip(RoundedCornerShape(6.dp)).background(Poko.soft).clickable(role = Role.Button) { onPick(h) }.padding(8.dp, 3.dp))
            }
        }
        Text("🗑", fontSize = 14.sp, modifier = Modifier.clickable(role = Role.Button, onClick = onClear).padding(6.dp).a11y("Xóa lịch sử"))
    }
}

@Composable
private fun Label(t: String) = Text(t, color = Slate, fontSize = 12.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.sp)

@Composable
internal fun DictResult(r: JsonObject, onSave: () -> Unit, onSearch: (String) -> Unit) {
    val speech = LocalSpeech.current
    val ja = TextStyle(localeList = JaLocale)
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Card {
            Row {
                Text(r.str("word"), fontSize = 32.sp, fontWeight = FontWeight.Black, style = ja, modifier = Modifier.weight(1f))
            }
            if (r.str("reading").isNotEmpty() && r.str("reading") != r.str("word"))
                Text("【${r.str("reading")}】", color = Poko.brand, fontSize = 20.sp, fontWeight = FontWeight.Bold, style = ja)
            if (r.str("hanViet").isNotEmpty()) Text("HÁN VIỆT: ${r.str("hanViet").uppercase()}", fontSize = 12.sp, fontWeight = FontWeight.Black,
                letterSpacing = 1.sp, color = Poko.ink, modifier = Modifier.padding(top = 4.dp).clip(RoundedCornerShape(8.dp)).background(Poko.soft).padding(10.dp, 4.dp))
            Row(Modifier.padding(top = 6.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                if (r.str("jlpt").isNotEmpty()) Text("JLPT ${r.str("jlpt")}", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = Poko.accent,
                    modifier = Modifier.clip(RoundedCornerShape(50)).background(androidx.compose.ui.graphics.lerp(Poko.card, Poko.accent, 0.12f)).padding(10.dp, 2.dp))
                if (r.str("partOfSpeech").isNotEmpty()) Text(r.str("partOfSpeech"), fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = Poko.brand,
                    modifier = Modifier.clip(RoundedCornerShape(50)).background(androidx.compose.ui.graphics.lerp(Poko.card, Poko.brand, 0.12f)).padding(10.dp, 2.dp))
            }
            Row(Modifier.padding(top = 10.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                Text("🔊 Phát âm", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = Poko.brand,
                    modifier = Modifier.clip(RoundedCornerShape(12.dp)).background(androidx.compose.ui.graphics.lerp(Poko.card, Poko.brand, 0.12f))
                        .clickable(role = Role.Button) { speech.say(r.str("word")) }.padding(14.dp, 8.dp).a11y("Phát âm chuẩn tiếng Nhật"))
                Text("🔖 Lưu vào Sổ tay", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = Color.White,
                    modifier = Modifier.clip(RoundedCornerShape(12.dp))
                        .background(Brush.horizontalGradient(listOf(Indigo, Violet)))
                        .clickable(role = Role.Button, onClick = onSave).padding(16.dp, 8.dp))
            }
            HorizontalDivider(Modifier.padding(vertical = 12.dp), color = Poko.line)
            Label("ĐỊNH NGHĨA & Ý NGHĨA:")
            r.strs("meanings").forEachIndexed { i, m ->
                Row(Modifier.padding(top = 6.dp)) {
                    Text("${i + 1}", fontSize = 12.sp, fontWeight = FontWeight.Black, color = Poko.brand, textAlign = TextAlign.Center,
                        modifier = Modifier.padding(end = 10.dp, top = 2.dp).size(20.dp).clip(CircleShape).background(androidx.compose.ui.graphics.lerp(Poko.card, Poko.brand, 0.12f)))
                    Text(m, fontSize = 16.sp, fontWeight = FontWeight.SemiBold)
                }
            }
            r.str("explanation").takeIf { it.isNotEmpty() }?.let {
                Text(buildAnnotatedString { append("💡 "); withStyle(SpanStyle(fontWeight = FontWeight.Bold)) { append("Sắc thái & Cách dùng:") }; append(" $it") },
                    fontSize = 13.sp, color = Poko.muted, modifier = Modifier.padding(top = 10.dp).fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(Poko.soft).padding(14.dp))
            }
        }
        r["kanjis"].arr().mapNotNull { it.obj() }.takeIf { it.isNotEmpty() }?.let { ks ->
            Section("Chi tiết chữ Hán cấu thành:") {
                ks.forEach { k ->
                    Column(Modifier.padding(vertical = 4.dp).fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(Poko.soft).padding(12.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text(k.str("character"), fontSize = 24.sp, fontWeight = FontWeight.Black, style = ja, modifier = Modifier.weight(1f))
                            if (k.str("hanViet").isNotEmpty()) Text(k.str("hanViet").uppercase(), fontSize = 12.sp, fontWeight = FontWeight.Bold, color = Poko.brand,
                                modifier = Modifier.clip(RoundedCornerShape(4.dp)).background(androidx.compose.ui.graphics.lerp(Poko.card, Poko.brand, 0.12f)).padding(8.dp, 2.dp))
                        }
                        Text(k.str("meaning"), fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                        k.str("onyomi").ifEmpty { k.str("on") }.takeIf { it.isNotEmpty() }?.let { Text("On: $it", color = Poko.muted, fontSize = 11.sp, style = ja) }
                        k.str("kunyomi").ifEmpty { k.str("kun") }.takeIf { it.isNotEmpty() }?.let { Text("Kun: $it", color = Poko.muted, fontSize = 11.sp, style = ja) }
                        k.str("strokes").takeIf { it.isNotEmpty() && it != "0" }?.let { Text("Số nét: $it", color = Poko.muted, fontSize = 11.sp) }
                    }
                }
            }
        }
        r["examples"].arr().mapNotNull { it.obj() }.takeIf { it.isNotEmpty() }?.let { exs ->
            Section("Câu ví dụ thực tế:") {
                exs.forEach { e ->
                    Column(Modifier.padding(vertical = 4.dp).fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(Poko.soft).padding(14.dp)) {
                        Row {
                            Text(e.str("japanese"), fontSize = 15.sp, fontWeight = FontWeight.Bold, style = ja, modifier = Modifier.weight(1f))
                            Text("🔊", modifier = Modifier.clickable(role = Role.Button) { speech.say(e.str("japanese")) }.padding(4.dp).a11y("Nghe câu ví dụ"))
                        }
                        if (e.str("romaji").isNotEmpty()) Text(e.str("romaji"), color = Slate, fontSize = 12.sp, fontFamily = FontFamily.Monospace)
                        Text(e.str("vietnamese"), color = Poko.muted, fontSize = 13.sp, fontWeight = FontWeight.Medium)
                    }
                }
            }
        }
        r["relatedWords"].arr().mapNotNull { it.obj() }.takeIf { it.isNotEmpty() }?.let { rel ->
            Section("Từ ghép & Từ vựng liên quan:") {
                rel.forEach { w ->
                    Row(Modifier.fillMaxWidth().clickable { onSearch(w.str("word")) }.padding(vertical = 6.dp)) {
                        Text(w.str("word"), fontWeight = FontWeight.Bold, style = ja, modifier = Modifier.padding(end = 8.dp))
                        Text(listOf(w.str("reading"), w.str("meaning")).filter { it.isNotEmpty() }.joinToString(" · "), color = Poko.muted, fontSize = 14.sp)
                    }
                }
            }
        }
    }
}

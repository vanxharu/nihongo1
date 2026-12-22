package app.nihongo.study.nativeapp

import android.content.Context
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

/** Last searches, newest first (the web keeps its own in todaii_dict_search_history). */
private object DictHistory {
    private fun prefs(c: Context) = c.getSharedPreferences("dictionary", Context.MODE_PRIVATE)
    fun get(c: Context): List<String> = runCatching { Json.parseToJsonElement(prefs(c).getString("history", "[]")!!).arr()
        .mapNotNull { (it as? JsonPrimitive)?.content } }.getOrDefault(emptyList())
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
    var saved by remember { mutableStateOf<String?>(null) }
    // The same word from the app's own N5–N3 list: shown at once, and the only answer when offline.
    var local by remember { mutableStateOf<Word?>(null) }

    fun search(term: String = query.trim()) {
        if (term.isEmpty() || loading) return
        query = term; loading = true; error = null; result = null; saved = null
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

    Column(modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        OutlinedTextField(query, { query = it }, placeholder = { Text("Kanji, kana, romaji, tiếng Việt") }, singleLine = true,
            shape = RoundedCornerShape(14.dp), modifier = Modifier.fillMaxWidth(),
            keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search), keyboardActions = KeyboardActions(onSearch = { search() }))
        if (result == null && !loading) DictHistoryChips(history) { search(it) }
        if (result == null) local?.let { w ->
            val speech = LocalSpeech.current
            Card(onClick = { speech.say(w.word) }) {
                Text("Trong bộ từ ${w.level} của app", color = Poko.brandDeep, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                RubyText(w.wordRuby, size = 28.sp, bold = true)
                Text(w.meaning, fontSize = 16.sp)
                if (w.exampleRuby.isNotEmpty()) { RubyText(w.exampleRuby, size = 15.sp, rubyColor = Poko.muted); Text(w.exampleVi, color = Poko.muted, fontSize = 13.sp) }
            }
        }
        if (loading) CircularProgressIndicator(color = Poko.brand)
        error?.let { Text(it, color = Poko.brandDeep) }
        result?.let { r ->
            DictResult(r, saved, onSave = {
                val ex = r["examples"].arr().firstOrNull().obj()
                saved = if (MyWords.add(profile, mapOf(
                        "kanji" to r.str("word"), "furigana" to r.str("reading"), "meaning" to r.strs("meanings").joinToString("; "),
                        "hanViet" to r.str("hanViet"), "level" to r.str("jlpt").ifEmpty { "N5" }, "example" to ex.str("japanese"),
                        "exampleMeaning" to ex.str("vietnamese"), "source" to "dictionary", "romaji" to "", "note" to "",
                    ))) "✓ Đã lưu!" else "Từ này đã có trong sổ tay rồi"
            }, onSearch = { search(it) })
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun DictHistoryChips(history: List<String>, onPick: (String) -> Unit) {
    if (history.isEmpty()) return
    Text("Tra gần đây", color = Poko.muted, fontSize = 12.sp)
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        history.forEach { h -> AssistChip(onClick = { onPick(h) }, label = { Text(h, style = TextStyle(localeList = JaLocale)) }) }
    }
}

@Composable
internal fun DictResult(r: JsonObject, saved: String?, onSave: () -> Unit, onSearch: (String) -> Unit) {
    val speech = LocalSpeech.current
    val ja = TextStyle(localeList = JaLocale)
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Card(onClick = { speech.say(r.str("word")) }) {
            Row {
                Text(r.str("word"), fontSize = 32.sp, fontWeight = FontWeight.ExtraBold, style = ja, modifier = Modifier.weight(1f))
                Text("🔊", modifier = Modifier.a11y("Phát âm"))
            }
            Text(listOf(r.str("reading"), r.str("hanViet"), r.str("partOfSpeech"), r.str("jlpt")).filter { it.isNotEmpty() }.joinToString(" · "),
                color = Poko.brandDeep, fontSize = 14.sp, style = ja)
            r.strs("meanings").forEachIndexed { i, m -> Text("${i + 1}. $m", fontSize = 16.sp, modifier = Modifier.padding(top = 4.dp)) }
            Button(onSave, enabled = saved == null, colors = ButtonDefaults.buttonColors(containerColor = Poko.brand),
                modifier = Modifier.padding(top = 8.dp)) { Text(saved ?: "🔖 Lưu vào Sổ tay") }
        }
        r.str("explanation").takeIf { it.isNotEmpty() }?.let { Section("Giải thích") { Text(it, fontSize = 15.sp, lineHeight = 22.sp) } }
        r["kanjis"].arr().mapNotNull { it.obj() }.takeIf { it.isNotEmpty() }?.let { ks ->
            Section("Hán tự") {
                ks.forEach { k ->
                    Row(Modifier.padding(vertical = 4.dp)) {
                        Text(k.str("character"), fontSize = 28.sp, style = ja, modifier = Modifier.padding(end = 12.dp))
                        Column {
                            Text(listOf(k.str("hanViet"), k.str("meaning")).filter { it.isNotEmpty() }.joinToString(" · "), fontWeight = FontWeight.Bold)
                            Text(listOf("On: " + k.str("on"), "Kun: " + k.str("kun"), k.int("strokes")?.let { "$it nét" }.orEmpty())
                                .filter { !it.endsWith(": ") && it.isNotEmpty() }.joinToString(" · "), color = Poko.muted, fontSize = 13.sp, style = ja)
                        }
                    }
                }
            }
        }
        r["examples"].arr().mapNotNull { it.obj() }.takeIf { it.isNotEmpty() }?.let { exs ->
            Section("Ví dụ") {
                exs.forEach { e ->
                    Column(Modifier.fillMaxWidth().clickable { speech.say(e.str("japanese")) }.padding(vertical = 6.dp)) {
                        Text(e.str("japanese"), fontSize = 17.sp, style = ja)
                        if (e.str("furigana").isNotEmpty()) Text(e.str("furigana"), color = Poko.muted, fontSize = 12.sp, style = ja)
                        Text(e.str("vietnamese"), color = Poko.muted, fontSize = 14.sp)
                    }
                }
            }
        }
        r["relatedWords"].arr().mapNotNull { it.obj() }.takeIf { it.isNotEmpty() }?.let { rel ->
            Section("Từ liên quan") {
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

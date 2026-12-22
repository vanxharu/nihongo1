package app.nihongo.study.nativeapp

import androidx.compose.foundation.background
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.key
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.ui.draw.clip
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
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
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.jsonPrimitive

/** Web's default notebook folders (src/utils/notebookStorage.ts DEFAULT_NOTEBOOKS); words in other folders show under "Khác". */
private val NOTEBOOKS = linkedMapOf(
    "default_fav" to "Từ vựng yêu thích", "default_news" to "Từ mới đọc báo Todaii", "default_grammar" to "Ngữ pháp trọng tâm", "default_kanji" to "Hán tự khó nhớ",
)
private val NOTEBOOK_COLORS = mapOf("default_fav" to 0xFFEF4444, "default_news" to 0xFF3B82F6, "default_grammar" to 0xFF10B981, "default_kanji" to 0xFF8B5CF6)

/** A notebook folder. The web keeps the folder list on the device (localStorage), so the app keeps its own in prefs; the words sync with the account. */
internal data class Folder(val id: String, val name: String, val color: Long, val description: String = "")
internal object Folders {
    private fun prefs(c: android.content.Context) = c.getSharedPreferences("notebooks", 0)
    fun all(c: android.content.Context): List<Folder> {
        val custom = runCatching { kotlinx.serialization.json.Json.parseToJsonElement(prefs(c).getString("folders", "[]")!!).arr().mapNotNull { it.obj() }
            .map { Folder(it.str("id"), it.str("name"), it.str("color").toLongOrNull() ?: 0xFF3B82F6, it.str("description")) } }.getOrDefault(emptyList())
        return NOTEBOOKS.map { (id, n) -> Folder(id, n, NOTEBOOK_COLORS[id] ?: 0xFF3B82F6) } + custom
    }
    private fun save(c: android.content.Context, custom: List<Folder>) = prefs(c).edit().putString("folders", JsonArray(custom.map { f ->
        JsonObject(mapOf("id" to JsonPrimitive(f.id), "name" to JsonPrimitive(f.name), "color" to JsonPrimitive(f.color.toString()), "description" to JsonPrimitive(f.description))) }).toString()).apply()
    /** web createNewNotebook */
    fun create(c: android.content.Context, name: String, color: Long, description: String): Folder {
        val f = Folder("nb_folder_${System.currentTimeMillis()}", name.trim().ifEmpty { "Sổ tay mới" }, color, description.trim())
        save(c, all(c).filter { !it.id.startsWith("default_") } + f); return f
    }
    /** web deleteNotebook: the folder goes, and so do its words. */
    fun delete(c: android.content.Context, p: Profile, id: String) {
        save(c, all(c).filter { !it.id.startsWith("default_") && it.id != id })
        p.setField("myWords", JsonArray(MyWords.all(p).filter { it.str("notebookId") != id }))
    }
}

/** "Từ của tôi": the profile's myWords list, shared with the web's Sổ tay. */
object MyWords {
    fun all(p: Profile): List<JsonObject> = p.list("myWords").mapNotNull { it.obj() }.filter { it.str("id").isNotEmpty() }

    /** Same duplicate rule and record shape as the web's addWordToNotebook. Returns false when already saved. */
    fun add(p: Profile, fields: Map<String, String>, notebookId: String = "default_fav"): Boolean {
        val words = all(p)
        val kanji = fields["kanji"].orEmpty()
        if (words.any { it.str("notebookId") == notebookId && (it.str("kanji") == kanji ||
                (it.str("furigana").isNotEmpty() && it.str("furigana") == fields["furigana"] && it.str("meaning") == fields["meaning"])) }) return false
        val id = "nb_w_${System.currentTimeMillis()}_${(Math.random() * 1.7e6).toLong().toString(36)}"
        val word = JsonObject(fields.mapValues { JsonPrimitive(it.value) } + mapOf(
            "id" to JsonPrimitive(id), "dateAdded" to JsonPrimitive(Srs.now()), "mastered" to JsonPrimitive(false),
            "reviewCount" to JsonPrimitive(0), "notebookId" to JsonPrimitive(notebookId),
        ))
        p.setField("myWords", JsonArray(listOf(word) + words))
        return true
    }

    fun toggle(p: Profile, id: String) = p.setField("myWords", JsonArray(all(p).map { w ->
        if (w.str("id") != id) w else JsonObject(w + mapOf("mastered" to JsonPrimitive(!w.isMastered()), "reviewCount" to JsonPrimitive((w.int("reviewCount") ?: 0) + 1)))
    }))

    fun delete(p: Profile, id: String) = p.setField("myWords", JsonArray(all(p).filter { it.str("id") != id }))
}

internal fun JsonObject.isMastered() = (get("mastered") as? JsonPrimitive)?.booleanOrNull == true

@Composable
fun NotebookScreen(modifier: Modifier) {
    val profile = LocalProfile.current
    // Two tabs like the web's Sổ tay page: manage the words, or learn them with the full Từ vựng practice.
    var learn by rememberSaveable { mutableStateOf(false) }
    val words = MyWords.all(profile)
    Column(modifier.fillMaxSize()) {
        Row(Modifier.padding(horizontal = 16.dp, vertical = 4.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            val chip = FilterChipDefaults.filterChipColors(selectedContainerColor = Poko.brand.copy(alpha = 0.2f))
            FilterChip(!learn, { learn = false }, { Text("Sổ tay") }, colors = chip)
            FilterChip(learn, { learn = true }, { Text("Học từ của tôi") }, colors = chip)
        }
        if (!learn) NotebookManager(words, Modifier.weight(1f))
        else {
            val (deck, lessons) = androidx.compose.runtime.remember(words) { myDeck(words) }
            if (deck.isEmpty()) Text("Chưa có từ nào để học. Lưu từ vào sổ tay trước nhé.", color = Poko.muted, modifier = Modifier.padding(16.dp))
            else TangoDeck(deck, lessons, LocalSpeech.current, Modifier.weight(1f), key = "my", levels = listOf(MY_LEVEL))
        }
    }
}

/** web NotebookManager: summary line, Thêm từ / Tạo sổ, folder chips, Danh sách / Flashcard 3D / Trắc nghiệm, delete a custom notebook by holding. */
@OptIn(androidx.compose.foundation.ExperimentalFoundationApi::class)
@Composable
internal fun NotebookManager(words: List<JsonObject>, modifier: Modifier) {
    val profile = LocalProfile.current
    val context = androidx.compose.ui.platform.LocalContext.current
    var version by remember { mutableStateOf(0) }
    val folders = remember(version) { Folders.all(context) }
    var folder by rememberSaveable { mutableStateOf("all") }
    var tab by rememberSaveable { mutableStateOf("list") }
    var addWord by rememberSaveable { mutableStateOf(false) }
    var addFolder by rememberSaveable { mutableStateOf(false) }
    val inFolder = if (folder == "all") words else words.filter { it.str("notebookId") == folder }
    val mastered = inFolder.count { it.isMastered() }
    val pct = if (inFolder.isNotEmpty()) Math.round(mastered * 100f / inFolder.size) else 0
    var query by rememberSaveable { mutableStateOf("") }
    var level by rememberSaveable { mutableStateOf("all") }
    var status by rememberSaveable { mutableStateOf("all") }
    val q = query.trim().lowercase()
    val filtered = inFolder.filter { w ->
        (q.isEmpty() || listOf("kanji", "furigana", "romaji", "meaning", "hanViet").any { w.str(it).lowercase().contains(q) }) &&
            (level == "all" || w.str("level") == level) && when (status) { "mastered" -> w.isMastered(); "learning" -> !w.isMastered(); else -> true }
    }
    Column(modifier.fillMaxSize()) {
        Row(Modifier.fillMaxWidth().padding(16.dp, 6.dp), verticalAlignment = Alignment.CenterVertically) {
            Text(androidx.compose.ui.text.buildAnnotatedString {
                fun b(t: Any) { pushStyle(androidx.compose.ui.text.SpanStyle(fontWeight = FontWeight.Bold, color = Poko.ink)); append(t.toString()); pop() }
                b(inFolder.size); append(" từ · "); b(mastered); append(" đã nhớ · "); b(inFolder.size - mastered); append(" cần ôn · thuộc "); b("$pct%")
            }, color = Poko.muted, fontSize = 12.sp, modifier = Modifier.weight(1f))
            Text("+ Thêm từ", color = Poko.onBrand, fontSize = 12.sp, fontWeight = FontWeight.Bold, modifier = Modifier.clip(RoundedCornerShape(8.dp)).background(Color(0xFF4F46E5))
                .clickable(role = Role.Button) { addWord = true }.padding(10.dp, 6.dp))
            Text("📁 Tạo sổ", color = Poko.ink, fontSize = 12.sp, fontWeight = FontWeight.Bold, modifier = Modifier.padding(start = 6.dp).clip(RoundedCornerShape(8.dp)).border(1.dp, Poko.line, RoundedCornerShape(8.dp))
                .clickable(role = Role.Button) { addFolder = true }.padding(10.dp, 6.dp))
        }
        LazyRow(contentPadding = PaddingValues(16.dp, 2.dp), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            item { val on = folder == "all"
                Text("☰ Tất cả (${words.size})", color = if (on) Poko.cream else Poko.ink, fontSize = 12.sp, fontWeight = FontWeight.Bold, modifier = Modifier.clip(RoundedCornerShape(8.dp))
                    .background(if (on) Poko.ink else Poko.card).border(1.dp, if (on) Poko.ink else Poko.line, RoundedCornerShape(8.dp)).clickable(role = Role.Button) { folder = "all" }.padding(12.dp, 6.dp)) }
            items(folders, key = { it.id }) { f -> val on = folder == f.id
                Row(Modifier.clip(RoundedCornerShape(8.dp)).background(if (on) Color(0xFF4F46E5) else Poko.card).border(1.dp, if (on) Color(0xFF4F46E5) else Poko.line, RoundedCornerShape(8.dp))
                    .clickable(role = Role.Button) { folder = f.id }.padding(12.dp, 6.dp), verticalAlignment = Alignment.CenterVertically) {
                    Box(Modifier.size(8.dp).clip(androidx.compose.foundation.shape.CircleShape).background(Color(f.color)))
                    Text(f.name, color = if (on) Color.White else Poko.ink, fontSize = 12.sp, fontWeight = FontWeight.Bold, modifier = Modifier.padding(horizontal = 6.dp))
                    Text("${words.count { it.str("notebookId") == f.id }}", color = if (on) Color.White else Poko.muted, fontSize = 10.sp, fontWeight = FontWeight.Bold)
                }
            }
        }
        Row(Modifier.fillMaxWidth().padding(16.dp, 6.dp).clip(RoundedCornerShape(10.dp)).background(Poko.soft).padding(3.dp)) {
            listOf("list" to "📖 Danh sách (${filtered.size})", "flashcard" to "⟳ Flashcard 3D", "quiz" to "? Trắc nghiệm").forEach { (id, label) -> val on = tab == id
                Text(label, color = if (on) Color(0xFF4F46E5) else Poko.muted, fontSize = 12.sp, fontWeight = FontWeight.Bold, textAlign = androidx.compose.ui.text.style.TextAlign.Center,
                    maxLines = 1, modifier = Modifier.weight(1f).clip(RoundedCornerShape(7.dp)).background(if (on) Poko.card else Color.Transparent).clickable(role = Role.Tab) { tab = id }.padding(vertical = 6.dp))
            }
        }
        if (folder != "all" && !folder.startsWith("default_")) {
            val name = folders.firstOrNull { it.id == folder }?.name.orEmpty()
            Text("🗑 Giữ để xóa sổ tay này", color = Poko.error, fontSize = 12.sp, fontWeight = FontWeight.Bold, modifier = Modifier.padding(horizontal = 16.dp).clip(RoundedCornerShape(8.dp))
                .border(1.dp, Poko.error.copy(alpha = 0.4f), RoundedCornerShape(8.dp)).combinedClickable(onClick = {
                    android.widget.Toast.makeText(context, "Nhấn giữ để xóa", android.widget.Toast.LENGTH_SHORT).show() }, onLongClick = {
                    Folders.delete(context, profile, folder); folder = "all"; version++
                    android.widget.Toast.makeText(context, "Đã xóa sổ tay \"$name\"", android.widget.Toast.LENGTH_SHORT).show() }).padding(10.dp, 6.dp))
        }
        when (tab) {
            "flashcard" -> NotebookFlashcards(filtered, Modifier.weight(1f)) { addWord = true }
            "quiz" -> key(folder, filtered.size) { NotebookQuiz(filtered, Modifier.weight(1f), words) }
            else -> Column(Modifier.weight(1f)) {
                androidx.compose.material3.OutlinedTextField(query, { query = it }, Modifier.fillMaxWidth().padding(16.dp, 4.dp), singleLine = true, shape = RoundedCornerShape(12.dp),
                    placeholder = { Text("Tìm kiếm từ Kanji, Furigana, Hán Việt, Romaji hoặc nghĩa tiếng Việt...", fontSize = 13.sp, maxLines = 1) })
                val chip = FilterChipDefaults.filterChipColors(selectedContainerColor = Poko.brand.copy(alpha = 0.2f))
                LazyRow(contentPadding = PaddingValues(16.dp, 2.dp), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    items(listOf("all" to "Tất cả cấp độ", "N5" to "JLPT N5", "N4" to "JLPT N4", "N3" to "JLPT N3", "N2" to "JLPT N2", "N1" to "JLPT N1")) { (id, t) -> FilterChip(level == id, { level = id }, { Text(t, fontSize = 12.sp) }, colors = chip) }
                }
                Row(Modifier.padding(16.dp, 2.dp), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    listOf("all" to "Tất cả", "learning" to "Đang học", "mastered" to "Đã thuộc").forEach { (id, t) -> FilterChip(status == id, { status = id }, { Text(t, fontSize = 12.sp) }, colors = chip) }
                }
                if (filtered.isEmpty()) {
                    val filteredOut = query.isNotEmpty() || status != "all" || level != "all"
                    Column(Modifier.fillMaxWidth().padding(24.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        PokoMascot(7, 96.dp)
                        Text(if (filteredOut) "Không có từ nào khớp bộ lọc" else "Chưa có từ vựng nào trong danh sách này", fontWeight = FontWeight.Bold, color = Poko.ink)
                        Text("Hãy nhấn nút 'Thêm từ mới' ở trên hoặc tra cứu trong Từ điển / Bài đọc để lưu vào sổ tay cùng Poko nhé!", color = Poko.muted, fontSize = 13.sp,
                            textAlign = androidx.compose.ui.text.style.TextAlign.Center)
                        TextButton({ if (filteredOut) { query = ""; status = "all"; level = "all" } else addWord = true }) { Text(if (filteredOut) "Xóa bộ lọc" else "+ Thêm từ mới vào sổ tay", fontWeight = FontWeight.Bold) }
                    }
                } else NotebookList(filtered, Modifier.weight(1f), onToggle = { id ->
                    if (filtered.firstOrNull { it.str("id") == id }?.isMastered() == false) profile.earnOnce("notebook-mastered:$id", 10)
                    MyWords.toggle(profile, id) }, onDelete = { MyWords.delete(profile, it) })
            }
        }
    }
    if (addWord) AddWordDialog(if (folder == "all") folders.first().id else folder) { addWord = false }
    if (addFolder) NewFolderDialog({ addFolder = false }) { name, color, desc -> val f = Folders.create(context, name, color, desc); version++; folder = f.id; addFolder = false }
}

/** web "Tạo Sổ tay mới": name, one of seven colours, optional description. */
@Composable
private fun NewFolderDialog(close: () -> Unit, create: (String, Long, String) -> Unit) {
    var name by rememberSaveable { mutableStateOf("") }
    var color by rememberSaveable { mutableStateOf(0xFF3B82F6) }
    var desc by rememberSaveable { mutableStateOf("") }
    androidx.compose.material3.AlertDialog(close, title = { Text("Tạo Sổ tay mới") }, dismissButton = { TextButton(close) { Text("Hủy") } },
        confirmButton = { TextButton({ create(name, color, desc) }, enabled = name.isNotBlank()) { Text("Tạo sổ tay", fontWeight = FontWeight.Bold) } },
        text = { Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text("Tên sổ tay:", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = Poko.muted)
            androidx.compose.material3.OutlinedTextField(name, { name = it }, Modifier.fillMaxWidth(), singleLine = true, placeholder = { Text("Ví dụ: Từ vựng N3 ôn cấp tốc...") })
            Text("Màu sắc nhận diện:", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = Poko.muted)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf(0xFF3B82F6, 0xFF10B981, 0xFFEF4444, 0xFF8B5CF6, 0xFFF59E0B, 0xFFEC4899, 0xFF06B6D4).forEach { c ->
                    Box(Modifier.size(28.dp).clip(androidx.compose.foundation.shape.CircleShape).background(Color(c)).border(if (color == c) 3.dp else 0.dp, Poko.ink, androidx.compose.foundation.shape.CircleShape)
                        .clickable(role = Role.RadioButton) { color = c }.semantics { selected = color == c })
                }
            }
            Text("Mô tả sổ tay (tùy chọn):", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = Poko.muted)
            androidx.compose.material3.OutlinedTextField(desc, { desc = it }, Modifier.fillMaxWidth(), minLines = 2, placeholder = { Text("Ghi chú mục tiêu học tập của sổ tay này...") })
        } })
}

/** web NotebookManager "Flashcard 3D": Thẻ i / n, Trộn ngẫu nhiên, Ẩn/Hiện Furigana, tap to flip, Cần ôn lại / Đã thuộc. */
@Composable
private fun NotebookFlashcards(words: List<JsonObject>, modifier: Modifier, onAdd: () -> Unit) {
    val profile = LocalProfile.current
    val speech = LocalSpeech.current
    var order by remember(words.size) { mutableStateOf(words.map { it.str("id") }) }
    var i by rememberSaveable { mutableStateOf(0) }
    var flipped by remember { mutableStateOf(false) }
    var furigana by rememberSaveable { mutableStateOf(true) }
    val byId = words.associateBy { it.str("id") }
    val deck = order.mapNotNull { byId[it] }
    Column(modifier.fillMaxSize().verticalScroll(androidx.compose.foundation.rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp), horizontalAlignment = Alignment.CenterHorizontally) {
        if (deck.isEmpty()) {
            PokoMascot(7, 96.dp)
            Text("Chưa có từ nào để luyện Flashcard", fontWeight = FontWeight.Bold, color = Poko.ink)
            Text("Hãy thêm từ vựng vào sổ tay hoặc chuyển sang thư mục khác để bắt đầu lật thẻ cùng Poko nhé!", color = Poko.muted, fontSize = 13.sp, textAlign = androidx.compose.ui.text.style.TextAlign.Center)
            TextButton(onAdd) { Text("+ Thêm từ mới", fontWeight = FontWeight.Bold) }
            return@Column
        }
        val idx = i.coerceIn(0, deck.size - 1)
        val w = deck[idx]
        LaunchedEffect(w.str("id")) { if (!flipped) speech.say(w.str("kanji")) } // web autoPlayAudio
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Text("Thẻ ${idx + 1} / ${deck.size}", color = Poko.muted, fontSize = 12.sp, fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
            Text("🔀", fontSize = 15.sp, modifier = Modifier.clickable(role = Role.Button) { order = order.shuffled(); i = 0; flipped = false }.padding(8.dp).a11y("Trộn ngẫu nhiên"))
            Text((if (furigana) "🙈 Ẩn Furigana" else "👁 Hiện Furigana"), color = Poko.ink, fontSize = 12.sp, fontWeight = FontWeight.Bold, modifier = Modifier.clip(RoundedCornerShape(8.dp))
                .border(1.dp, Poko.line, RoundedCornerShape(8.dp)).clickable(role = Role.Button) { furigana = !furigana }.padding(10.dp, 5.dp))
        }
        val ja = TextStyle(localeList = JaLocale)
        Column(Modifier.fillMaxWidth().heightIn(min = 280.dp).clip(RoundedCornerShape(24.dp)).background(Poko.card).border(1.dp, Poko.line, RoundedCornerShape(24.dp))
            .clickable(role = Role.Button) { flipped = !flipped }.padding(20.dp).a11y("Lật thẻ từ vựng"), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(8.dp)) {
            if (!flipped) {
                Row(Modifier.fillMaxWidth()) {
                    if (w.str("level").isNotEmpty()) Text(w.str("level"), color = Color(0xFF4F46E5), fontSize = 11.sp, fontWeight = FontWeight.Black, modifier = Modifier.background(Color(0x1A4F46E5), RoundedCornerShape(6.dp)).padding(8.dp, 2.dp))
                    Box(Modifier.weight(1f))
                    Text("🔊", fontSize = 16.sp, modifier = Modifier.clickable(role = Role.Button) { speech.say(w.str("kanji")) }.padding(4.dp).a11y("Phát âm"))
                }
                if (furigana && w.str("furigana").isNotEmpty() && w.str("furigana") != w.str("kanji")) Text(w.str("furigana"), color = Poko.info, fontSize = 16.sp, style = ja)
                Text(w.str("kanji"), color = Poko.ink, fontSize = 44.sp, fontWeight = FontWeight.Black, style = ja, textAlign = androidx.compose.ui.text.style.TextAlign.Center)
                if (w.str("hanViet").isNotEmpty()) Text("Hán Việt: ${w.str("hanViet")}", color = Poko.brand, fontSize = 13.sp, fontWeight = FontWeight.Bold)
                Text("⟳ Chạm vào thẻ để lật xem nghĩa", color = Poko.muted, fontSize = 11.sp, modifier = Modifier.padding(top = 12.dp))
            } else {
                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    Text("Ý nghĩa & Ví dụ", color = Poko.muted, fontSize = 11.sp, fontWeight = FontWeight.Black, modifier = Modifier.weight(1f))
                    Text("🔊", fontSize = 16.sp, modifier = Modifier.clickable(role = Role.Button) { speech.say(w.str("example").ifEmpty { w.str("kanji") }) }.padding(4.dp).a11y("Nghe câu ví dụ"))
                }
                Text(w.str("meaning"), color = Poko.ink, fontSize = 22.sp, fontWeight = FontWeight.Black, textAlign = androidx.compose.ui.text.style.TextAlign.Center)
                if (w.str("romaji").isNotEmpty()) Text("/${w.str("romaji")}/", color = Poko.muted, fontSize = 13.sp)
                if (w.str("example").isNotEmpty()) Column(Modifier.fillMaxWidth().background(Poko.soft, RoundedCornerShape(12.dp)).padding(12.dp)) {
                    Text(w.str("example"), color = Poko.ink, fontSize = 15.sp, style = ja)
                    if (w.str("exampleMeaning").isNotEmpty()) Text(w.str("exampleMeaning"), color = Poko.muted, fontSize = 13.sp)
                }
                Text("⟳ Chạm để quay lại mặt trước", color = Poko.muted, fontSize = 11.sp, modifier = Modifier.padding(top = 12.dp))
            }
        }
        val next = { if (idx < deck.size - 1) { flipped = false; i = idx + 1 } }
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            TextButton({ if (idx > 0) { flipped = false; i = idx - 1 } }, enabled = idx > 0) { Text("‹", fontSize = 20.sp, modifier = Modifier.a11y("Thẻ trước")) }
            Text("○ Cần ôn lại", color = Color(0xFFD97706), fontSize = 13.sp, fontWeight = FontWeight.Bold, textAlign = androidx.compose.ui.text.style.TextAlign.Center,
                modifier = Modifier.weight(1f).clip(RoundedCornerShape(12.dp)).border(1.dp, Color(0x66D97706), RoundedCornerShape(12.dp)).clickable(role = Role.Button) {
                    if (w.isMastered()) MyWords.toggle(profile, w.str("id")); next() }.padding(vertical = 12.dp))
            Text("✓ Đã thuộc", color = Color.White, fontSize = 13.sp, fontWeight = FontWeight.Bold, textAlign = androidx.compose.ui.text.style.TextAlign.Center,
                modifier = Modifier.weight(1f).clip(RoundedCornerShape(12.dp)).background(Poko.success).clickable(role = Role.Button) {
                    if (!w.isMastered()) { profile.earnOnce("notebook-mastered:${w.str("id")}", 10); MyWords.toggle(profile, w.str("id")) }; next() }.padding(vertical = 12.dp))
            TextButton(next, enabled = idx < deck.size - 1) { Text("›", fontSize = 20.sp, modifier = Modifier.a11y("Thẻ tiếp theo")) }
        }
    }
}

private const val MY_LEVEL = "Sổ tay"

/** Saved words as a Tango deck, one lesson per notebook (the web's myMode). */
internal fun myDeck(words: List<JsonObject>): Pair<List<Word>, List<TangoLesson>> {
    val list = words.filter { !it.str("id").startsWith("init_") && it.str("kanji").isNotEmpty() }
    val deck = list.map { w ->
        val kanji = w.str("kanji"); val reading = w.str("furigana").ifEmpty { kanji }
        val example = w.str("example").ifEmpty { kanji }
        Word("my_${w.str("id")}", kanji, reading, w.str("meaning"), MY_LEVEL, example, w.str("exampleMeaning"),
            listOf(Ruby(kanji, reading.takeIf { it != kanji && kanji.any { c -> c in '\u4e00'..'\u9fff' } })), listOf(Ruby(example, null)), null,
            notes = w.str("note"), lessonId = "my_${w.str("notebookId")}", hanViet = w.str("hanViet"))
    }
    val lessons = deck.map { it.lessonId }.distinct().map { id ->
        TangoLesson(id, MY_LEVEL, "Sổ tay của tôi", NOTEBOOKS[id.removePrefix("my_")] ?: "Sổ tay của tôi")
    }
    return deck to lessons
}

@Composable
internal fun NotebookList(words: List<JsonObject>, modifier: Modifier, onToggle: (String) -> Unit, onDelete: (String) -> Unit) {
    val speech = LocalSpeech.current
    val ja = TextStyle(localeList = JaLocale)
    LazyColumn(modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        items(words, key = { it.str("id") }) { w ->
            Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(Poko.card).border(1.dp, Poko.line, RoundedCornerShape(16.dp))) {
                Column(Modifier.padding(14.dp, 12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(w.str("kanji"), color = Poko.ink, fontSize = 20.sp, fontWeight = FontWeight.Black, style = ja)
                        if (w.str("furigana").isNotEmpty() && w.str("furigana") != w.str("kanji"))
                            Text("【${w.str("furigana")}】", color = Poko.info, fontSize = 13.sp, style = ja, modifier = Modifier.padding(start = 4.dp))
                        if (w.str("hanViet").isNotEmpty()) Text(w.str("hanViet"), color = Poko.brand, fontSize = 11.sp, fontWeight = FontWeight.Bold,
                            modifier = Modifier.padding(start = 6.dp).background(Poko.tint, RoundedCornerShape(5.dp)).padding(5.dp, 1.dp))
                        Box(Modifier.weight(1f))
                        Text("🔊", fontSize = 15.sp, modifier = Modifier.clickable(role = Role.Button) { speech.say(w.str("kanji")) }.padding(4.dp).a11y("Phát âm tiếng Nhật"))
                        if (w.str("level").isNotEmpty()) Text(w.str("level"), color = Color(0xFF4F46E5), fontSize = 10.sp, fontWeight = FontWeight.Black,
                            modifier = Modifier.padding(start = 4.dp).background(Color(0x1A4F46E5), RoundedCornerShape(5.dp)).padding(6.dp, 1.dp))
                    }
                    Text(w.str("meaning"), color = Poko.ink, fontSize = 15.sp, fontWeight = FontWeight.SemiBold)
                    if (w.str("example").isNotEmpty()) Column(Modifier.fillMaxWidth().background(Poko.soft, RoundedCornerShape(10.dp)).padding(10.dp, 8.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text(w.str("example"), color = Poko.ink, fontSize = 14.sp, style = ja, modifier = Modifier.weight(1f))
                            Text("🔊", fontSize = 13.sp, modifier = Modifier.clickable(role = Role.Button) { speech.say(w.str("example")) }.padding(4.dp).a11y("Nghe câu ví dụ"))
                        }
                        if (w.str("exampleMeaning").isNotEmpty()) Text(w.str("exampleMeaning"), color = Poko.muted, fontSize = 12.sp)
                    }
                    if (w.str("note").isNotEmpty()) Text("💡 ${w.str("note")}", color = Color(0xFFB45309), fontSize = 12.sp)
                }
                Row(Modifier.fillMaxWidth().background(Poko.soft).padding(14.dp, 6.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text(if (w.isMastered()) "✓ Đã thuộc" else "○ Cần ôn lại", color = if (w.isMastered()) Poko.success else Poko.muted, fontSize = 12.sp, fontWeight = FontWeight.Bold,
                        modifier = Modifier.clickable(role = Role.Button) { onToggle(w.str("id")) }.padding(vertical = 4.dp))
                    Box(Modifier.weight(1f))
                    if (w.str("source").isNotEmpty()) Text(w.str("source"), color = Poko.muted, fontSize = 10.sp, modifier = Modifier.padding(end = 8.dp))
                    // Two taps: a stray tap must not lose a saved word (the web deletes at once and offers undo in a toast).
                    var sure by remember(w.str("id")) { mutableStateOf(false) }
                    Text(if (sure) "Xoá thật?" else "🗑", color = if (sure) Poko.error else Poko.muted, fontSize = 13.sp, fontWeight = FontWeight.Bold,
                        modifier = Modifier.clickable(role = Role.Button) { if (sure) onDelete(w.str("id")) else sure = true }.padding(4.dp).a11y("Xóa từ khỏi sổ"))
                }
            }
        }
    }
}

/** Web NotebookManager quiz: up to 15 saved words, pick the meaning among 4 (distractors from the other words). */
internal fun notebookQuiz(words: List<JsonObject>, pool: List<JsonObject> = words): List<Pair<JsonObject, List<String>>> =
    if (words.size < 2) emptyList() else words.take(15).map { t ->
        val others = pool.filter { it.str("id") != t.str("id") }.map { it.str("meaning") }.filter { it.isNotEmpty() && it != t.str("meaning") }.distinct().shuffled().take(3)
        t to (others + t.str("meaning")).shuffled()
    }

@Composable
private fun NotebookQuiz(words: List<JsonObject>, modifier: Modifier, pool: List<JsonObject> = words) {
    val profile = LocalProfile.current
    val speech = LocalSpeech.current
    var round by rememberSaveable { mutableStateOf(0) }
    val qs = remember(round) { notebookQuiz(words, pool) }
    var index by rememberSaveable(round) { mutableStateOf(0) }
    var score by rememberSaveable(round) { mutableStateOf(0) }
    // The chosen meaning, not its position: options are reshuffled after rotation.
    var picked by rememberSaveable(round, index) { mutableStateOf<String?>(null) }
    var inRow by remember { mutableStateOf(0) }
    Column(modifier.fillMaxSize().verticalScroll(androidx.compose.foundation.rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp),
        horizontalAlignment = Alignment.CenterHorizontally) {
        if (qs.isEmpty()) {
            PokoMascot(7, 96.dp)
            Text("Cần ít nhất 2 từ để tạo bài trắc nghiệm", fontWeight = FontWeight.Bold)
            Text("Hãy lưu thêm từ vựng vào sổ tay để Poko tạo câu hỏi kiểm tra cho bạn nhé!", color = Poko.muted, fontSize = 13.sp)
            return@Column
        }
        if (index >= qs.size) {
            PokoMascot(5, 120.dp)
            Text(if (score == qs.size) "Xuất sắc tuyệt đối! 🌸" else "Làm tốt lắm! Đúng $score/${qs.size} câu", fontWeight = FontWeight.Bold)
            Text("Poko tự hào về bạn!", color = Poko.muted, fontSize = 12.sp)
            Text("Hoàn thành bài ôn tập!", fontSize = 22.sp, fontWeight = FontWeight.Black)
            Text("Bạn trả lời đúng $score / ${qs.size} câu.", color = Poko.muted)
            androidx.compose.material3.Button({ round++ }, colors = androidx.compose.material3.ButtonDefaults.buttonColors(containerColor = Poko.brand)) { Text("Làm lại bài trắc nghiệm") }
            return@Column
        }
        val (w, options) = qs[index]
        Row(Modifier.fillMaxWidth()) {
            Text("Câu ${index + 1} / ${qs.size}", color = Poko.muted, fontSize = 12.sp, fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
            Text("Điểm: $score", color = Poko.success, fontSize = 12.sp, fontWeight = FontWeight.Bold)
        }
        Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(Poko.soft).padding(16.dp), horizontalAlignment = Alignment.CenterHorizontally) {
            Text("Chọn nghĩa đúng của từ:", color = Poko.muted, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
            Text(w.str("kanji"), fontSize = 36.sp, fontWeight = FontWeight.Black, style = TextStyle(localeList = JaLocale))
            if (w.str("furigana").isNotEmpty() && w.str("furigana") != w.str("kanji"))
                Text("【${w.str("furigana")}】", color = Poko.info, fontSize = 14.sp, fontWeight = FontWeight.Bold, style = TextStyle(localeList = JaLocale))
            TextButton({ speech.say(w.str("kanji")) }) { Icon(Lucide.Volume2, "Nghe", tint = Poko.muted) }
        }
        options.forEach { o ->
            val right = o == w.str("meaning")
            val bg = when { picked == null -> Poko.card; right -> Poko.successSoft; picked == o -> Poko.errorSoft; else -> Poko.card }
            Text(o, fontSize = 14.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(bg)
                .border(1.dp, if (picked != null && right) Poko.success else Poko.line, RoundedCornerShape(16.dp))
                .clickable(enabled = picked == null) {
                    picked = o
                    if (right) score++
                    Sfx.play(right)
                    if (right) { inRow++; profile.earnOnce("answer:notebook-quiz:${w.str("id")}", 10 + if (inRow % 5 == 0) 5 else 0) } else inRow = 0
                }.padding(14.dp))
        }
        if (picked != null) androidx.compose.material3.Button({ index++ }, Modifier.fillMaxWidth(),
            colors = androidx.compose.material3.ButtonDefaults.buttonColors(containerColor = Poko.ink, contentColor = Poko.cream)) {
            Text(if (index < qs.size - 1) "Câu tiếp theo" else "Xem kết quả")
        }
    }
}

/** Web "Thêm từ vựng thủ công" (NotebookManager handleCreateWord): same fields, saved with source "manual". */
@Composable
private fun AddWordDialog(notebookId: String, close: () -> Unit) {
    val profile = LocalProfile.current
    val context = androidx.compose.ui.platform.LocalContext.current
    val f = remember { androidx.compose.runtime.mutableStateMapOf<String, String>() }
    var level by rememberSaveable { mutableStateOf("N5") }
    val fields = listOf(Triple("kanji", "Từ (Kanji/Kana) *", "Ví dụ: 食べる hoặc たべる"), Triple("furigana", "Furigana / Hiragana", "Ví dụ: たべる"),
        Triple("meaning", "Nghĩa tiếng Việt *", "Ví dụ: ăn, dùng bữa"), Triple("hanViet", "Âm Hán Việt", "Ví dụ: THỰC"),
        Triple("note", "Ghi chú cá nhân", "Động từ nhóm 2..."), Triple("example", "Câu ví dụ tiếng Nhật", "Ví dụ: 朝ごはんを食べます。"),
        Triple("exampleMeaning", "Dịch nghĩa câu ví dụ", "Ví dụ: Tôi ăn bữa sáng."))
    val ok = f["kanji"].orEmpty().isNotBlank() && f["meaning"].orEmpty().isNotBlank()
    androidx.compose.material3.AlertDialog(close, title = { Text("Thêm từ vựng thủ công") },
        dismissButton = { TextButton(close) { Text("Hủy") } },
        confirmButton = { TextButton({
            val k = f["kanji"].orEmpty().trim()
            val saved = MyWords.add(profile, mapOf("kanji" to k, "furigana" to f["furigana"].orEmpty().trim().ifEmpty { k }, "meaning" to f["meaning"].orEmpty().trim(),
                "hanViet" to f["hanViet"].orEmpty().trim(), "example" to f["example"].orEmpty().trim(), "exampleMeaning" to f["exampleMeaning"].orEmpty().trim(),
                "level" to level, "note" to f["note"].orEmpty().trim(), "source" to "manual"), notebookId)
            android.widget.Toast.makeText(context, if (saved) "Đã lưu từ \"$k\" vào sổ tay thành công!" else "Từ \"$k\" đã có trong sổ tay này rồi!", android.widget.Toast.LENGTH_SHORT).show()
            close()
        }, enabled = ok) { Text("Lưu từ vựng", fontWeight = FontWeight.Bold) } },
        text = { Column(Modifier.verticalScroll(androidx.compose.foundation.rememberScrollState()), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            fields.forEach { (key, label, hint) ->
                androidx.compose.material3.OutlinedTextField(f[key].orEmpty(), { f[key] = it }, label = { Text(label) }, placeholder = { Text(hint) },
                    singleLine = key != "example" && key != "exampleMeaning", modifier = Modifier.fillMaxWidth())
                if (key == "hanViet") {
                    Text("Cấp độ JLPT", fontSize = 12.sp, color = Poko.muted)
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        listOf("N5", "N4", "N3", "N2", "N1").forEach { l -> FilterChip(level == l, { level = l }, { Text(l) },
                            colors = FilterChipDefaults.filterChipColors(selectedContainerColor = Poko.brand.copy(alpha = 0.2f))) }
                    }
                }
            }
        } })
}

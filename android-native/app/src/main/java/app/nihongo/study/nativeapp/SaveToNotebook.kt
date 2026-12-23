package app.nihongo.study.nativeapp

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.delay

/**
 * web SaveToNotebookModal: pick the notebook (or make one), add a note, save.
 * [word] uses the web payload keys: kanji, furigana, meaning, hanViet, level, example, exampleMeaning, source.
 * Colours are the web's after the site theme repaints them (indigo-50 / emerald-600 / amber-100 → 12% of the hue over surface, indigo / amber text → primary / accent).
 */
@Composable
fun SaveToNotebookDialog(word: Map<String, String>, close: () -> Unit) {
    val context = LocalContext.current
    val profile = LocalProfile.current
    var folders by remember { mutableStateOf(Folders.all(context)) }
    var selected by remember { mutableStateOf(folders.firstOrNull()?.id ?: "default_fav") }
    var note by remember { mutableStateOf(word["note"].orEmpty()) }
    var creating by remember { mutableStateOf(false) }
    var newName by remember { mutableStateOf("") }
    var newColor by remember { mutableLongStateOf(0xFF3B82F6) }
    var toast by remember { mutableStateOf<String?>(null) }
    val kanji = word["kanji"].orEmpty()
    toast?.let { LaunchedEffect(it) { delay(1200); close() } }

    AlertDialog(close,
        title = {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.size(36.dp).clip(RoundedCornerShape(12.dp)).background(androidx.compose.ui.graphics.lerp(Poko.card, Poko.brand, 0.12f)), Alignment.Center) { Text("🔖", fontSize = 16.sp) }
                Column(Modifier.padding(start = 8.dp)) {
                    Text("Lưu vào Sổ tay", fontSize = 16.sp, fontWeight = FontWeight.Bold)
                    Text("Ghi chép từ vựng để ôn tập qua Flashcard & Trắc nghiệm", fontSize = 12.sp, color = Poko.muted)
                }
            }
        },
        dismissButton = { TextButton(close) { Text("Hủy") } },
        confirmButton = {
            TextButton({
                val fields = word + mapOf("note" to note.trim(), "romaji" to word["romaji"].orEmpty())
                toast = if (MyWords.add(profile, fields, selected)) "Đã lưu từ \"$kanji\" vào sổ tay thành công!" else "Từ \"$kanji\" đã có trong sổ tay này rồi!"
            }, enabled = toast == null) { Text("🔖 Lưu vào Sổ tay", fontWeight = FontWeight.Bold) }
        },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                toast?.let { Text("✓ $it", color = Poko.ink, fontWeight = FontWeight.Bold, fontSize = 14.sp,
                    modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(androidx.compose.ui.graphics.lerp(Poko.card, Poko.success, 0.12f)).padding(12.dp)) }
                Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(Poko.soft).border(1.dp, Poko.line, RoundedCornerShape(12.dp)).padding(14.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(kanji, color = Poko.ink, fontSize = 20.sp, fontWeight = FontWeight.Bold)
                        word["furigana"]?.takeIf { it.isNotEmpty() && it != kanji }?.let { Text("【$it】", color = Poko.brand, fontSize = 14.sp, modifier = Modifier.padding(start = 6.dp).weight(1f)) }
                            ?: Spacer(Modifier.weight(1f))
                        word["level"]?.takeIf { it.isNotEmpty() }?.let { Text(it, color = Poko.accent, fontSize = 12.sp, fontWeight = FontWeight.Bold,
                            modifier = Modifier.clip(CircleShape).background(androidx.compose.ui.graphics.lerp(Poko.card, Poko.accent, 0.12f)).padding(horizontal = 8.dp, vertical = 2.dp)) }
                    }
                    word["hanViet"]?.takeIf { it.isNotEmpty() }?.let { Text("HÁN VIỆT: ${it.uppercase()}", color = Poko.muted, fontSize = 12.sp, fontWeight = FontWeight.Bold, modifier = Modifier.padding(top = 4.dp)) }
                    Text(word["meaning"].orEmpty(), color = Poko.ink, fontSize = 14.sp, fontWeight = FontWeight.Medium, modifier = Modifier.padding(top = 6.dp))
                }
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text("CHỌN SỔ TAY LƯU:", color = Poko.ink, fontSize = 12.sp, fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
                    Text(if (creating) "hủy tạo mới" else "+ tạo sổ mới", color = Poko.brand, fontSize = 12.sp, fontWeight = FontWeight.SemiBold,
                        modifier = Modifier.clickable(role = Role.Button) { creating = !creating }.padding(4.dp))
                }
                if (creating) {
                    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(androidx.compose.ui.graphics.lerp(Poko.card, Poko.brand, 0.12f)).padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedTextField(newName, { newName = it }, Modifier.fillMaxWidth(), singleLine = true, placeholder = { Text("Tên sổ tay mới (vd: Từ vựng N3)...", fontSize = 14.sp) })
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            listOf(0xFF3B82F6, 0xFF10B981, 0xFFEF4444, 0xFF8B5CF6, 0xFFF59E0B).forEach { c ->
                                Box(Modifier.padding(end = 8.dp).size(24.dp).clip(CircleShape).background(Color(c).copy(alpha = if (newColor == c) 1f else 0.7f))
                                    .border(if (newColor == c) 2.dp else 0.dp, Poko.ink, CircleShape).clickable(role = Role.RadioButton) { newColor = c })
                            }
                            Spacer(Modifier.weight(1f))
                            TextButton({
                                val f = Folders.create(context, newName, newColor, ""); folders = Folders.all(context); selected = f.id; newName = ""; creating = false
                            }, enabled = newName.isNotBlank()) { Text("Tạo sổ", fontWeight = FontWeight.SemiBold) }
                        }
                    }
                } else Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    for (f in folders) {
                        val on = f.id == selected
                        Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(if (on) androidx.compose.ui.graphics.lerp(Poko.card, Poko.brand, 0.12f).copy(alpha = 0.6f) else Color.Transparent)
                            .border(1.dp, if (on) Color(0xFF6366F1) else Poko.line, RoundedCornerShape(12.dp)).clickable(role = Role.RadioButton) { selected = f.id }.padding(10.dp),
                            verticalAlignment = Alignment.CenterVertically) {
                            Box(Modifier.size(12.dp).clip(CircleShape).background(Color(f.color)))
                            Text(f.name, color = if (on) Poko.brand else Poko.ink, fontSize = 14.sp, fontWeight = FontWeight.SemiBold, maxLines = 1, modifier = Modifier.weight(1f).padding(start = 10.dp))
                            if (on) Text("✓", color = Poko.brand, fontWeight = FontWeight.Bold)
                        }
                    }
                }
                Text("Ghi chú thêm (tùy chọn):", fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = Poko.muted)
                OutlinedTextField(note, { note = it }, Modifier.fillMaxWidth(), singleLine = true, placeholder = { Text("Ví dụ: Hay dùng trong bài đọc, chú ý trợ từ...", fontSize = 12.sp) })
            }
        })
}

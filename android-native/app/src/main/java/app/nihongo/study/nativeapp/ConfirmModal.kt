package app.nihongo.study.nativeapp

import androidx.compose.foundation.background
import androidx.compose.runtime.getValue
import androidx.compose.runtime.setValue
import androidx.compose.ui.draw.alpha
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

/** Web ConfirmModal: warning icon, title, message, "Hủy bỏ" and a rose (or indigo) confirm button. */
@Composable
internal fun ConfirmModal(message: String, onConfirm: () -> Unit, onClose: () -> Unit, title: String = "Xác nhận hành động",
                          confirmText: String = "Xác nhận", cancelText: String = "Hủy bỏ", danger: Boolean = true,
                          /** When set, the confirm button stays off until this word is typed (Văn: resetting was too easy to hit). */
                          typeToConfirm: String? = null) {
    var typed by androidx.compose.runtime.saveable.rememberSaveable { androidx.compose.runtime.mutableStateOf("") }
    val ok = typeToConfirm == null || typedMatches(typed, typeToConfirm)
    Dialog(onClose) {
        Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(24.dp)).background(Poko.card).border(1.dp, Poko.line, RoundedCornerShape(24.dp))) {
            Box(Modifier.fillMaxWidth().height(6.dp).background(if (danger) Color(0xFFF43F5E) else Color(0xFF6366F1)))
            Column(Modifier.padding(24.dp)) {
                Row(horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                    Text("⚠", fontSize = 20.sp, color = if (danger) Poko.error else Poko.brand,
                        modifier = Modifier.clip(RoundedCornerShape(16.dp)).background(if (danger) Poko.errorSoft else Poko.tint).padding(horizontal = 12.dp, vertical = 8.dp))
                    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text(title, fontSize = 16.sp, fontWeight = FontWeight.ExtraBold, color = Poko.ink)
                        Text(message, fontSize = 12.sp, color = Poko.muted, fontWeight = FontWeight.Medium, lineHeight = 18.sp)
                    }
                    Text("✕", color = Poko.muted, modifier = Modifier.clip(RoundedCornerShape(50)).clickable(onClick = onClose).padding(4.dp).a11y("Đóng xác nhận"))
                }
                if (typeToConfirm != null) {
                    Text("Gõ \"$typeToConfirm\" để xác nhận:", fontSize = 12.sp, color = Poko.ink, fontWeight = FontWeight.Bold, modifier = Modifier.padding(top = 16.dp, bottom = 6.dp))
                    WebField(typed, { typed = it.take(40) }, typeToConfirm, fontSize = 14)
                }
                Row(Modifier.padding(top = 20.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text(cancelText, Modifier.weight(1f).clip(RoundedCornerShape(12.dp)).background(Poko.soft).border(1.dp, Poko.line, RoundedCornerShape(12.dp))
                        .clickable(onClick = onClose).padding(vertical = 10.dp), color = Poko.ink, fontWeight = FontWeight.Bold, fontSize = 12.sp, textAlign = TextAlign.Center)
                    Text(confirmText, Modifier.weight(1f).alpha(if (ok) 1f else 0.4f).clip(RoundedCornerShape(12.dp)).background(if (danger) Color(0xFFE11D48) else Color(0xFF4F46E5))
                        .clickable(enabled = ok) { onConfirm(); onClose() }.padding(vertical = 10.dp), color = Color.White, fontWeight = FontWeight.Bold, fontSize = 12.sp, textAlign = TextAlign.Center)
                }
            }
        }
    }
}

/** Web handleResetProgress: learning progress only; name, avatar and target stay (the server keeps recorded study days). */
internal fun resetProgress(profile: Profile) {
    val empty = JsonObject(emptyMap()); val none = JsonArray(emptyList())
    listOf("xp" to JsonPrimitive(0), "coins" to JsonPrimitive(0), "streakFreezes" to JsonPrimitive(0), "studyDays" to none, "completedLessons" to none,
        "vocabStatus" to empty, "grammarStatus" to empty, "kanjiStatus" to empty, "dailyTestResults" to none).forEach { (k, v) -> profile.setField(k, v) }
}

/** Vietnamese keyboards may add marks ("đặt lại" for "DAT LAI"): compare without marks, case or extra spaces. */
internal fun typedMatches(typed: String, want: String): Boolean {
    fun plain(t: String) = java.text.Normalizer.normalize(t.trim().replace('đ', 'd').replace('Đ', 'D'), java.text.Normalizer.Form.NFD)
        .replace(Regex("\\p{M}+"), "").replace(Regex("\\s+"), " ")
    return plain(typed).equals(plain(want), ignoreCase = true)
}

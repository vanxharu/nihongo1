package app.nihongo.study.nativeapp

import android.widget.Toast
import androidx.compose.foundation.background
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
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
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.width
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull

private val AVATARS = listOf("🐱", "🐶", "🐼", "🦁", "🐯", "🐰", "🐻", "🐨", "🐵", "🌸", "⚡")
private val TARGETS = listOf("N5", "N4", "N3", "N2", "N1", "BIZ")

/** Tài khoản & Cài đặt (one page on the web too): name, avatar, goal, mail/notification switches, password, reset progress. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun AccountScreen(modifier: Modifier) {
    val api = LocalApi.current
    val profile = LocalProfile.current
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val u = profile.user
    val toast = { m: String -> Toast.makeText(context, m, Toast.LENGTH_LONG).show() }
    val chip = FilterChipDefaults.filterChipColors(selectedContainerColor = Poko.brand.copy(alpha = 0.2f))
    var name by remember { mutableStateOf(u.str("name")) }
    val avatar = u.str("avatar")
    val target = if (u.str("studyTrack") == "business") "BIZ" else u.str("targetLevel").ifEmpty { "N5" }
    var optOut by remember { mutableStateOf((u["emailOptOut"] as? JsonPrimitive)?.booleanOrNull == true) }
    var hideName by remember { mutableStateOf((u["hideActivity"] as? JsonPrimitive)?.booleanOrNull == true) }
    var oldPw by remember { mutableStateOf("") }
    var newPw by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var sureReset by remember { mutableStateOf(false) }

    fun pref(path: String, field: String, value: Boolean, undo: () -> Unit) = scope.launch {
        runCatching { api.post(path, JsonObject(mapOf(field to JsonPrimitive(value))).toString()) }.onFailure { undo(); toast(it.message ?: "Không lưu được.") }
    }

    Column(modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Card {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Avatar(avatar, 56)
                Spacer(Modifier.width(12.dp))
                Column {
                    Text(u.str("name").ifEmpty { "Học viên" }, fontWeight = FontWeight.ExtraBold, fontSize = 20.sp)
                    Text(listOfNotNull(u.str("username").takeIf { it.isNotEmpty() }?.let { "@$it" }, u.str("email").takeIf { it.isNotEmpty() }).joinToString(" · "),
                        color = Poko.muted, fontSize = 13.sp)
                    Text("🔥 ${profile.streak} ngày · ⚡ ${profile.xp} EXP · ¥${profile.coins}", fontSize = 13.sp)
                }
            }
        }
        Section("Hồ sơ học tập") {
            OutlinedTextField(name, { name = it.take(30) }, label = { Text("Họ và tên / Biệt danh hiển thị") }, placeholder = { Text("Nhập tên của bạn...") }, singleLine = true,
                shape = RoundedCornerShape(12.dp), modifier = Modifier.fillMaxWidth())
            if (u.str("username").isNotEmpty()) Row(Modifier.padding(top = 8.dp).fillMaxWidth().background(Poko.soft, RoundedCornerShape(12.dp)).padding(14.dp, 10.dp)) {
                Text("@" + u.str("username"), color = Poko.accent, fontSize = 12.sp, fontFamily = androidx.compose.ui.text.font.FontFamily.Monospace, modifier = Modifier.weight(1f))
                Text("Dùng để đăng nhập", color = Poko.muted, fontSize = 10.sp)
            }
            Text("Ảnh đại diện", color = Poko.muted, fontSize = 12.sp, modifier = Modifier.padding(top = 8.dp))
            val photo = api.session.photoUrl
            if (photo.isNotEmpty()) OutlinedButton({ profile.setField("avatar", JsonPrimitive(photo)) }, Modifier.fillMaxWidth(),
                border = BorderStroke(if (avatar == photo) 2.dp else 1.dp, if (avatar == photo) Poko.accent else Poko.line)) {
                Avatar(photo, 24); Spacer(Modifier.width(10.dp)); Text("Dùng ảnh đại diện tài khoản", Modifier.weight(1f), fontSize = 13.sp, fontWeight = FontWeight.Bold)
            }
            var crop by remember { mutableStateOf<android.graphics.Bitmap?>(null) }
            val pick = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri ->
                if (uri != null) crop = loadPicked(context, uri) ?: run { toast("Không đọc được ảnh này."); null }
            }
            OutlinedButton({ pick.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) }, Modifier.fillMaxWidth()) {
                Text("📷 Tải ảnh từ máy", Modifier.weight(1f), fontSize = 13.sp, fontWeight = FontWeight.Bold)
            }
            crop?.let { b -> AvatarCropper(b, { profile.setField("avatar", JsonPrimitive(it)); crop = null }, { crop = null }) }
            FlowRow(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                AVATARS.forEach { a -> FilterChip(avatar == a, { profile.setField("avatar", JsonPrimitive(a)) }, { Text(a, fontSize = 18.sp) }, colors = chip) }
            }
            Text("Mục tiêu", color = Poko.muted, fontSize = 12.sp, modifier = Modifier.padding(top = 8.dp))
            FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                TARGETS.forEach { t ->
                    FilterChip(target == t, {
                        // Web's targetPatch: Công sở is a study track, the others a JLPT level.
                        if (t == "BIZ") profile.setField("studyTrack", JsonPrimitive("business"))
                        else { profile.setField("targetLevel", JsonPrimitive(t)); profile.setField("studyTrack", JsonPrimitive("jlpt")) }
                    }, { Text(if (t == "BIZ") "Công sở" else t) }, colors = chip)
                }
            }
            // web profile modal: quick stats recap
            Row(Modifier.padding(top = 10.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf("Chuỗi streak" to "🔥 ${profile.streak} ngày", "Điểm EXP" to "⚡ ${profile.xp}", "Sổ từ vựng" to "🔖 ${profile.list("savedVocab").size}").forEach { (t, v) ->
                    Column(Modifier.weight(1f).background(Poko.soft, RoundedCornerShape(12.dp)).padding(10.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                        Text(t, color = Poko.muted, fontSize = 10.sp, fontWeight = FontWeight.Bold); Text(v, fontSize = 14.sp, fontWeight = FontWeight.Black)
                    }
                }
            }
            Button({ profile.setField("name", JsonPrimitive(name.trim().ifEmpty { u.str("name") })); toast("Đã lưu thay đổi hồ sơ ✓") },
                enabled = name.trim() != u.str("name"), colors = ButtonDefaults.buttonColors(containerColor = Poko.brand), modifier = Modifier.padding(top = 8.dp)) { Text("Lưu tên") }
        }
        Section("Thông báo") {
            Toggle("Mail nhắc học", "Nhắc học, khuyến mãi qua email", !optOut) { on -> optOut = !on; pref("/api/user/email-prefs", "optOut", !on) { optOut = on } }
            Toggle("Hiện tên tôi trong thông báo", "Khi bạn mua VIP hoặc lên cấp", !hideName) { on -> hideName = !on; pref("/api/user/activity-prefs", "hide", !on) { hideName = on } }
            TextButton({ context.startActivity(android.content.Intent(context, SettingsActivity::class.java)) }) { Text("Widget và nhắc từ vựng mỗi ngày") }
        }
        if (u.str("email").isNotEmpty()) Section("Đổi mật khẩu") {
            OutlinedTextField(oldPw, { oldPw = it }, label = { Text("Mật khẩu hiện tại") }, singleLine = true, visualTransformation = PasswordVisualTransformation(),
                shape = RoundedCornerShape(12.dp), modifier = Modifier.fillMaxWidth())
            OutlinedTextField(newPw, { newPw = it }, label = { Text("Mật khẩu mới (ít nhất 6 ký tự)") }, singleLine = true, visualTransformation = PasswordVisualTransformation(),
                shape = RoundedCornerShape(12.dp), modifier = Modifier.fillMaxWidth().padding(top = 6.dp))
            Button({
                scope.launch {
                    busy = true
                    runCatching { api.session.changePassword(u.str("email"), oldPw, newPw); api.post("/api/user/password-changed", "{}") }
                        .onSuccess { oldPw = ""; newPw = ""; toast("Đã đổi mật khẩu ✓") }
                        .onFailure { toast(it.message ?: "Không đổi được mật khẩu, thử lại sau.") }
                    busy = false
                }
            }, enabled = !busy && oldPw.isNotEmpty() && newPw.isNotEmpty(), colors = ButtonDefaults.buttonColors(containerColor = Poko.brand),
                modifier = Modifier.padding(top = 8.dp)) { Text(if (busy) "Đang đổi…" else "Đổi mật khẩu") }
        }
        Section("Đặt lại tiến độ") {
            Text("Xoá EXP, Yên, ngày học và trạng thái từ vựng / ngữ pháp / kanji / bài thi. Tên, ảnh và mục tiêu giữ nguyên.", color = Poko.muted, fontSize = 13.sp)
            TextButton({ sureReset = true }) { Text("Đặt lại toàn bộ tiến độ", color = Poko.error) }
        }
    }
    if (sureReset) ConfirmModal("EXP, trạng thái từ vựng, ngữ pháp, kanji và lịch sử bài thi sẽ bị xóa. Nếu bạn đã đăng nhập, những ngày đã học (chuỗi ngày) vẫn được giữ trên tài khoản. Bạn có chắc chắn muốn tiếp tục?",
        { resetProgress(profile); toast("Đã đặt lại tiến độ") }, { sureReset = false }, "Đặt lại toàn bộ tiến độ?", "Xác nhận đặt lại", "Hủy bỏ")
}

@Composable
private fun Toggle(title: String, sub: String, on: Boolean, onChange: (Boolean) -> Unit) = Row(verticalAlignment = Alignment.CenterVertically,
    modifier = Modifier.padding(vertical = 4.dp)) {
    Column(Modifier.weight(1f)) {
        Text(title, fontWeight = FontWeight.Bold, fontSize = 15.sp)
        Text(sub, color = Poko.muted, fontSize = 12.sp)
    }
    Switch(on, onChange, colors = SwitchDefaults.colors(checkedTrackColor = Poko.brand))
}

package app.nihongo.study.nativeapp

import android.widget.Toast
import androidx.compose.ui.draw.clip
import androidx.compose.foundation.clickable
import androidx.compose.foundation.border
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.draw.shadow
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
import androidx.compose.foundation.layout.wrapContentHeight
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.IntrinsicSize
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
            // Web profile modal (MobileProfileView) as the site theme repaints it: #12172A → surface, slate borders → line, amber-500 selection stays amber.
            val amber = Color(0xFFF59E0B)
            @Composable fun Label(t: String, c: Color = Poko.ink) = Text(t, color = c, fontSize = 12.sp, fontWeight = FontWeight.Bold, modifier = Modifier.padding(top = 10.dp, bottom = 6.dp))
            @Composable fun Pick(on: Boolean, onClick: () -> Unit, content: @Composable androidx.compose.foundation.layout.RowScope.() -> Unit) =
                Row(Modifier.fillMaxWidth().padding(bottom = 6.dp).clip(RoundedCornerShape(12.dp)).background(if (on) amber.copy(alpha = 0.2f) else Poko.card)
                    .border(if (on) 2.dp else 1.dp, if (on) amber else Poko.line, RoundedCornerShape(12.dp)).clickable(role = Role.Button, onClick = onClick)
                    .padding(12.dp, 8.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp), content = content)
            Label("Ảnh đại diện")
            val photo = api.session.photoUrl
            if (photo.isNotEmpty()) Pick(avatar == photo, { profile.setField("avatar", JsonPrimitive(photo)) }) {
                Avatar(photo, 24); Text("Dùng ảnh đại diện tài khoản", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = if (avatar == photo) Poko.accent else Poko.muted)
            }
            var crop by remember { mutableStateOf<android.graphics.Bitmap?>(null) }
            val pick = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri ->
                if (uri != null) crop = loadPicked(context, uri) ?: run { toast("Không đọc được ảnh này."); null }
            }
            Pick(false, { pick.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) }) {
                Text("📷 Tải ảnh từ máy", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = Poko.muted)
            }
            crop?.let { b -> AvatarCropper(b, { profile.setField("avatar", JsonPrimitive(it)); crop = null }, { crop = null }) }
            Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(Poko.card).border(1.dp, Poko.line, RoundedCornerShape(16.dp)).padding(10.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp)) {
                AVATARS.chunked(6).forEach { row ->
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        row.forEach { a ->
                            val on = avatar == a
                            Box(Modifier.weight(1f).aspectRatio(1f).clip(RoundedCornerShape(12.dp)).background(if (on) amber.copy(alpha = 0.2f) else Poko.card.copy(alpha = 0.5f))
                                .border(if (on) 2.dp else 1.dp, if (on) amber else Poko.line.copy(alpha = 0.5f), RoundedCornerShape(12.dp))
                                .clickable(role = Role.RadioButton) { profile.setField("avatar", JsonPrimitive(a)) }.semantics { selected = on }, contentAlignment = Alignment.Center) {
                                Text(a, fontSize = 22.sp)
                            }
                        }
                        repeat(6 - row.size) { Spacer(Modifier.weight(1f)) }
                    }
                }
            }
            Label("Họ và tên / Biệt danh hiển thị")
            WebField(name, { name = it.take(30) }, "Nhập tên của bạn...", fontSize = 14)
            if (u.str("username").isNotEmpty()) {
                Label("Tên đăng nhập (Username)", Poko.muted)
                Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(Poko.card).border(1.dp, Poko.line, RoundedCornerShape(12.dp)).padding(16.dp, 10.dp),
                    verticalAlignment = Alignment.CenterVertically) {
                    Text("@" + u.str("username"), color = Poko.accent, fontSize = 12.sp, fontFamily = androidx.compose.ui.text.font.FontFamily.Monospace, modifier = Modifier.weight(1f))
                    Text("Dùng để đăng nhập", color = Poko.muted, fontSize = 10.sp)
                }
            }
            Label("Mục tiêu")
            // web grid-cols-6 lets "Công sở" wrap to two lines; equal height keeps the row even.
            Row(Modifier.height(IntrinsicSize.Min), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                TARGETS.forEach { t ->
                    val on = target == t
                    Text(if (t == "BIZ") "Công sở" else t, color = if (on) Poko.onBrand else Poko.muted, fontSize = 12.sp, fontWeight = FontWeight.Black, textAlign = TextAlign.Center,
                        lineHeight = 14.sp, maxLines = 2, modifier = Modifier.weight(1f).fillMaxHeight().then(if (on) Modifier.shadow(3.dp, RoundedCornerShape(12.dp)) else Modifier)
                            .clip(RoundedCornerShape(12.dp)).background(if (on) Poko.brand else Poko.card).then(if (on) Modifier else Modifier.border(1.dp, Poko.line, RoundedCornerShape(12.dp)))
                            .clickable(role = Role.RadioButton) {
                                // Web's targetPatch: Công sở is a study track, the others a JLPT level.
                                if (t == "BIZ") profile.setField("studyTrack", JsonPrimitive("business"))
                                else { profile.setField("targetLevel", JsonPrimitive(t)); profile.setField("studyTrack", JsonPrimitive("jlpt")) }
                            }.semantics { selected = on }.padding(vertical = 8.dp).wrapContentHeight())
                }
            }
            // web profile modal: quick stats recap
            Row(Modifier.padding(top = 12.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf(Triple("Chuỗi streak", "🔥 ${profile.streak} ngày", Poko.accent), Triple("Điểm EXP", "⚡ ${profile.xp}", Poko.success),
                    Triple("Sổ từ vựng", "🔖 ${profile.list("savedVocab").size}", Poko.info)).forEach { (t, v, c) ->
                    Column(Modifier.weight(1f).clip(RoundedCornerShape(12.dp)).background(Poko.card).border(1.dp, Poko.line, RoundedCornerShape(12.dp)).padding(10.dp),
                        horizontalAlignment = Alignment.CenterHorizontally) {
                        Text(t, color = Poko.muted, fontSize = 10.sp, fontWeight = FontWeight.Bold); Text(v, color = c, fontSize = 14.sp, fontWeight = FontWeight.Black)
                    }
                }
            }
            WebButton("✓ Lưu tên", Modifier.fillMaxWidth().padding(top = 12.dp), enabled = name.trim() != u.str("name")) {
                profile.setField("name", JsonPrimitive(name.trim().ifEmpty { u.str("name") })); toast("Đã lưu thay đổi hồ sơ ✓") }
        }
        Section("Thông báo") {
            Toggle("Mail nhắc học", "Nhắc học, khuyến mãi qua email", !optOut) { on -> optOut = !on; pref("/api/user/email-prefs", "optOut", !on) { optOut = on } }
            Toggle("Hiện tên tôi trong thông báo", "Khi bạn mua VIP hoặc lên cấp", !hideName) { on -> hideName = !on; pref("/api/user/activity-prefs", "hide", !on) { hideName = on } }
            TextButton({ context.startActivity(android.content.Intent(context, SettingsActivity::class.java)) }) { Text("Widget và nhắc từ vựng mỗi ngày") }
        }
    }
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

/** Đổi mật khẩu on its own screen (Văn, 2026-12-23), opened from Cá nhân › Mật khẩu. */
@Composable
fun PasswordScreen(modifier: Modifier) {
    val api = LocalApi.current
    val u = LocalProfile.current.user
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val toast = { m: String -> Toast.makeText(context, m, Toast.LENGTH_LONG).show() }
    var oldPw by remember { mutableStateOf("") }
    var newPw by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    Column(modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Section("Đổi mật khẩu") {
            WebField(oldPw, { oldPw = it }, "Mật khẩu hiện tại", fontSize = 14, password = true)
            WebField(newPw, { newPw = it }, "Mật khẩu mới (ít nhất 6 ký tự)", Modifier.padding(top = 6.dp), fontSize = 14, password = true)
            WebButton(if (busy) "Đang đổi…" else "Đổi mật khẩu", Modifier.padding(top = 8.dp), enabled = !busy && oldPw.isNotEmpty() && newPw.isNotEmpty()) {
                scope.launch {
                    busy = true
                    runCatching { api.session.changePassword(u.str("email"), oldPw, newPw); api.post("/api/user/password-changed", "{}") }
                        .onSuccess { oldPw = ""; newPw = ""; toast("Đã đổi mật khẩu ✓") }
                        .onFailure { toast(it.message ?: "Không đổi được mật khẩu, thử lại sau.") }
                    busy = false
                }
            }
        }
    }
}

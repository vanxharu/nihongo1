package app.nihongo.study.nativeapp

import android.widget.Toast
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.launch
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.jsonObject

/** Same menu as the web admin (AdminPanel ADMIN_NAV). */
private val ADMIN_NAV = listOf(
    "" to listOf("overview" to "Tổng quan"),
    "Người dùng" to listOf("users" to "Học viên", "gifts" to "Tặng quà", "topups" to "Nạp tiền & VIP", "coupons" to "Coupon",
        "activity" to "Số VIP & thông báo nổi", "leaderboard" to "Bảng xếp hạng", "affiliate" to "Affiliate",
        "announcements" to "Thông báo & bảng tin", "modes" to "Bảo trì & thử thách"),
    "Nội dung" to listOf("vocab" to "Từ vựng", "grammar" to "Ngữ pháp", "kanji" to "Kanji", "shadowing" to "Video Shadowing", "voice" to "Giọng đọc"),
    "Mail" to listOf("templates" to "Mẫu mail", "promo" to "Gửi khuyến mãi"),
    "Hệ thống" to listOf("system" to "Cấu hình & API", "csp" to "Vi phạm CSP"),
)

private const val LIFETIME = "9999-12-31T00:00:00.000Z"

/** Panels written so far; the rest of the menu shows that it is still being ported. */
private val ADMIN_PANELS: Map<String, @Composable (Modifier) -> Unit> = mapOf(
    "overview" to { m -> AdminOverview(m) },
    "users" to { m -> AdminUsers(m) },
    "gifts" to { m -> AdminGifts(m) },
    "topups" to { m -> AdminTopups(m) },
    "coupons" to { m -> AdminCoupons(m) },
    "activity" to { m -> AdminActivity(m) },
    "leaderboard" to { m -> AdminLeaderboard(m) },
    "affiliate" to { m -> AdminAffiliate(m) },
    "announcements" to { m -> AdminAnnouncements(m) },
    "modes" to { m -> AdminModes(m) },
    "vocab" to { m -> AdminData("vocab", m) },
    "grammar" to { m -> AdminData("grammar", m) },
    "kanji" to { m -> AdminData("kanji", m) },
    "shadowing" to { m -> AdminShadowing(m) },
    "voice" to { m -> AdminVoice(m) },
    "templates" to { m -> AdminMail(m) },
    "promo" to { m -> AdminPromo(m) },
    "system" to { m -> AdminSystem(m) },
    "csp" to { m -> AdminCsp(m) },
)

@Composable
fun AdminScreen(modifier: Modifier) {
    if (LocalProfile.current.user.str("role") != "admin") {
        Column(modifier.padding(16.dp)) { Card { Text("Trang quản trị chỉ dành cho tài khoản Admin.", fontSize = 15.sp) } }
        return
    }
    var tab by rememberSaveable { mutableStateOf<String?>(null) }
    val panel = tab?.let { ADMIN_PANELS[it] }
    if (tab != null) {
        BackHandler { tab = null }
        Column(modifier.fillMaxSize()) {
            TextButton({ tab = null }) { Text("‹ " + ADMIN_NAV.flatMap { it.second }.first { it.first == tab }.second, fontWeight = FontWeight.Bold) }
            if (panel != null) panel(Modifier.weight(1f))
            else Text("Phần này đang được viết lại bản native.", color = Poko.muted, modifier = Modifier.padding(16.dp))
        }
        return
    }
    LazyColumn(modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        ADMIN_NAV.forEach { (group, entries) ->
            if (group.isNotEmpty()) item { Text(group, color = Poko.brandDeep, fontWeight = FontWeight.Bold, fontSize = 13.sp, modifier = Modifier.padding(top = 8.dp)) }
            items(entries, key = { it.first }) { (id, label) ->
                Card(onClick = { tab = id }) {
                    Text(label, fontWeight = FontWeight.Bold, fontSize = 15.sp)
                    if (id !in ADMIN_PANELS) Text("Đang viết lại bản native", color = Poko.muted, fontSize = 12.sp)
                }
            }
        }
    }
}

/** GET /api/admin/users, shared by Tổng quan and Học viên. */
@Composable
private fun rememberAdminUsers(reload: Int): Pair<List<JsonObject>?, String?> {
    val api = LocalApi.current
    var users by remember { mutableStateOf<List<JsonObject>?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    LaunchedEffect(reload) {
        runCatching { api.admin("/api/admin/users") }
            .onSuccess { users = it["users"].arr().mapNotNull { u -> u.obj() }; error = null }
            .onFailure { error = it.message?.takeIf { m -> !m.startsWith("HTTP") } ?: "Không kết nối được dữ liệu học viên." }
    }
    return users to error
}

private fun JsonElement?.count(): Int = (this as? JsonObject)?.size ?: arr().size

internal fun vipLabel(u: JsonObject): String? {
    val until = u.str("vipUntil")
    if (u.str("isVip") != "true") return null
    if (until.isEmpty() || until == LIFETIME) return "Trọn đời"
    val left = ((Srs.parseIso(until) ?: 0L) - System.currentTimeMillis()) / 86_400_000.0
    return if (left > 0) "còn ${kotlin.math.ceil(left).toInt()} ngày" else null
}

@Composable
private fun AdminOverview(modifier: Modifier) {
    val (users, error) = rememberAdminUsers(0)
    Column(modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        error?.let { Text(it, color = Poko.brandDeep) }
        fun stat(label: String, value: String) = @Composable { Card { Text(label, color = Poko.muted, fontSize = 12.sp); Text(value, fontSize = 22.sp, fontWeight = FontWeight.Bold) } }
        val dash = "—"
        stat("Học viên đồng bộ", users?.size?.toString() ?: dash)()
        stat("Số VIP đang có", users?.count { vipLabel(it) != null }?.toString() ?: dash)()
        stat("Tổng Streak học", users?.sumOf { it.int("streak") ?: 0 }?.let { "$it ngày" } ?: dash)()
        stat("Tổng tích lũy EXP", users?.sumOf { it.int("xp") ?: 0 }?.let { "$it EXP" } ?: dash)()
    }
}

@Composable
private fun AdminUsers(modifier: Modifier) {
    var reload by remember { mutableIntStateOf(0) }
    val (users, error) = rememberAdminUsers(reload)
    var query by rememberSaveable { mutableStateOf("") }
    var editing by remember { mutableStateOf<JsonObject?>(null) }
    editing?.let { u -> AdminUserEdit(u, modifier, onChanged = { reload++ }, onClose = { editing = null; reload++ }); return }
    val me = LocalProfile.current.user.str("uid")
    val q = query.trim().lowercase()
    val shown = users.orEmpty().filter { q.isEmpty() || it.str("name").lowercase().contains(q) || it.str("email").lowercase().contains(q) || it.str("memberCode").contains(q.replace(" ", "")) }
    Column(modifier.fillMaxSize()) {
        OutlinedTextField(query, { query = it }, placeholder = { Text("Tìm theo tên, email, UID…") }, singleLine = true, modifier = Modifier.fillMaxWidth().padding(16.dp, 0.dp))
        error?.let { Row(Modifier.padding(16.dp, 4.dp), verticalAlignment = Alignment.CenterVertically) { Text(it, color = Poko.brandDeep, modifier = Modifier.weight(1f)); TextButton({ reload++ }) { Text("Thử lại") } } }
        if (users == null && error == null) Text("Đang tải học viên…", color = Poko.muted, modifier = Modifier.padding(16.dp))
        else if (users != null && shown.isEmpty()) Text(if (users.isEmpty()) "Chưa có học viên." else "Không có học viên khớp từ khóa.", color = Poko.muted, modifier = Modifier.padding(16.dp))
        LazyColumn(contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            items(shown, key = { it.str("uid") }) { u ->
                Card(onClick = { editing = u }) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(u.str("name").ifEmpty { "Học viên JLPT" }, fontWeight = FontWeight.Bold, fontSize = 15.sp, modifier = Modifier.weight(1f, fill = false))
                        vipLabel(u)?.let { Text("  VIP · $it", color = Poko.brandDeep, fontSize = 11.sp, fontWeight = FontWeight.Bold) }
                        if (u.str("role") == "admin") Text("  ADMIN", color = Poko.muted, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                        if (u.str("uid") == me) Text("  Bạn", color = Poko.muted, fontSize = 11.sp)
                    }
                    Text(u.str("email"), color = Poko.muted, fontSize = 12.sp)
                    Text("UID ${u.str("memberCode").ifEmpty { "—" }} · JLPT ${u.str("targetLevel").ifEmpty { "N4" }} · ¥${u.int("coins") ?: 0}", fontSize = 12.sp)
                    Text("🔥 ${u.int("streak") ?: 0} · ${u.int("xp") ?: 0} EXP · Từ ${u["vocabStatus"].count()} · Kanji ${u["kanjiStatus"].count()} · NP ${u["grammarStatus"].count()}", fontSize = 12.sp)
                    Text("${u["studyDays"].count()} ngày học · ${u["completedLessons"].count()} bài xong · đăng nhập ${vnDateTime(u.str("lastLoginAt")).ifEmpty { "chưa ghi nhận" }}", color = Poko.muted, fontSize = 11.sp)
                }
            }
        }
    }
}

/** "22/12/2026 09:30" in Vietnam time, like the web's vnDateTime. */
internal fun vnDateTime(iso: String): String {
    val t = Srs.parseIso(iso) ?: return ""
    return java.text.SimpleDateFormat("dd/MM/yyyy HH:mm", java.util.Locale.ROOT)
        .apply { timeZone = java.util.TimeZone.getTimeZone("Asia/Ho_Chi_Minh") }.format(java.util.Date(t))
}

@Composable
internal fun AdminUserEdit(start: JsonObject, modifier: Modifier, onChanged: () -> Unit, onClose: () -> Unit) {
    val api = LocalApi.current
    val scope = rememberCoroutineScope()
    val context = LocalContext.current
    val me = LocalProfile.current.user.str("uid")
    val toast = { m: String -> Toast.makeText(context, m, Toast.LENGTH_LONG).show() }
    BackHandler(onBack = onClose)
    var u by remember { mutableStateOf(start) }
    val uid = u.str("uid")
    var name by remember { mutableStateOf(u.str("name")) }
    var role by remember { mutableStateOf(u.str("role").ifEmpty { "user" }) }
    var xp by remember { mutableStateOf((u.int("xp") ?: 0).toString()) }
    var streak by remember { mutableStateOf((u.int("streak") ?: 0).toString()) }
    var yen by remember { mutableStateOf("100") }
    var days by remember { mutableStateOf("30") }
    var sureDelete by remember { mutableStateOf(false) }
    var busy by remember { mutableStateOf(false) }
    val lifetime = vipLabel(u) == "Trọn đời"

    fun call(path: String, body: Map<String, JsonElement>, ok: (JsonObject) -> Unit) {
        if (busy) return
        busy = true
        scope.launch {
            runCatching { Json.parseToJsonElement(api.post(path, JsonObject(body + ("uid" to JsonPrimitive(uid))).toString())).jsonObject }
                .onSuccess { d -> if (d.str("success") == "false") toast(d.str("error").ifEmpty { "Không lưu được." }) else { ok(d); onChanged() } }
                .onFailure { toast(it.message?.takeIf { m -> !m.startsWith("HTTP") } ?: "Không lưu được.") }
            busy = false
        }
    }
    fun vip(vararg body: Pair<String, JsonElement>) = call("/api/admin/users/vip", body.toMap()) { d ->
        u = JsonObject(u + (d["user"].obj() ?: JsonObject(emptyMap()))); toast("Đã cập nhật VIP.")
    }
    val num = KeyboardOptions(keyboardType = KeyboardType.Number)
    val primary = ButtonDefaults.buttonColors(containerColor = Poko.brand)

    Column(modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Section("Hồ sơ") {
            Text("${u.str("email")} · UID ${u.str("memberCode").ifEmpty { "—" }}", color = Poko.muted, fontSize = 12.sp)
            val avatar = u.str("avatar")
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("Ảnh: " + when { avatar.isEmpty() -> "chưa có (dùng ảnh Google)"; avatar.startsWith("data:") -> "ảnh tải lên"; avatar.startsWith("http") -> "ảnh liên kết"; else -> avatar },
                    fontSize = 13.sp, modifier = Modifier.weight(1f))
                if (avatar.isNotEmpty()) TextButton({ call("/api/admin/users/update", mapOf("avatar" to JsonPrimitive(""))) { u = JsonObject(u + ("avatar" to JsonPrimitive(""))); toast("Đã xóa ảnh đại diện. Lần đăng nhập sau sẽ dùng ảnh Google.") } }) { Text("Xóa ảnh") }
            }
            OutlinedTextField(name, { name = it }, label = { Text("Tên hiển thị") }, singleLine = true, modifier = Modifier.fillMaxWidth())
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(xp, { xp = it.filter(Char::isDigit) }, label = { Text("EXP") }, singleLine = true, keyboardOptions = num, modifier = Modifier.weight(1f))
                OutlinedTextField(streak, { streak = it.filter(Char::isDigit) }, label = { Text("Streak") }, singleLine = true, keyboardOptions = num, modifier = Modifier.weight(1f))
            }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                FilterChip(role == "user", { role = "user" }, { Text("Học viên") })
                FilterChip(role == "admin", { role = "admin" }, { Text("Quản trị viên") })
            }
            Button({
                call("/api/admin/users/update", mapOf("name" to JsonPrimitive(name.trim()), "role" to JsonPrimitive(role),
                    "xp" to JsonPrimitive(xp.toIntOrNull() ?: 0), "streak" to JsonPrimitive(streak.toIntOrNull() ?: 0))) { toast("Đã cập nhật tài khoản ${name.trim()} thành công!") }
            }, enabled = !busy && name.isNotBlank(), colors = primary) { Text("Cập nhật") }
        }
        Section("Thông tin đăng nhập") {
            // Server (POST /api/admin/users/account) mails the student the change, to the old and new address; never the password.
            var email by remember { mutableStateOf(u.str("email")) }
            var username by remember { mutableStateOf(u.str("username")) }
            var password by remember { mutableStateOf("") }
            var sure by remember { mutableStateOf(false) }
            val body = buildMap<String, JsonElement> {
                if (email.trim() != u.str("email")) put("email", JsonPrimitive(email.trim()))
                if (username.trim() != u.str("username")) put("username", JsonPrimitive(username.trim()))
                if (password.isNotEmpty()) put("password", JsonPrimitive(password))
            }
            OutlinedTextField(email, { email = it; sure = false }, label = { Text("Email") }, singleLine = true,
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email), modifier = Modifier.fillMaxWidth())
            OutlinedTextField(username, { username = it.lowercase().replace(Regex("[^a-z0-9_]"), ""); sure = false }, label = { Text("Tên đăng nhập") }, singleLine = true,
                modifier = Modifier.fillMaxWidth())
            OutlinedTextField(password, { password = it; sure = false }, label = { Text("Mật khẩu mới (để trống nếu không đổi)") }, singleLine = true,
                isError = password.isNotEmpty() && password.length !in 6..128, modifier = Modifier.fillMaxWidth())
            val valid = body.isNotEmpty() && (password.isEmpty() || password.length in 6..128) && ("username" !in body || username.trim().length >= 3)
            // Two taps: this changes how the student signs in.
            Button({
                if (!sure) sure = true else { sure = false
                    call("/api/admin/users/account", body) { d ->
                        d["user"].obj()?.let { n -> u = JsonObject(u + n); email = n.str("email").ifEmpty { email }; username = n.str("username").ifEmpty { username } }
                        val sentPw = "password" in body
                        password = ""
                        val mails = (d["mails"] as? kotlinx.serialization.json.JsonArray).orEmpty().mapNotNull { it.obj() }
                        val failed = mails.filter { it.str("ok") != "true" }.map { it.str("to") }
                        toast(buildString {
                            append("Đã đổi thông tin đăng nhập.")
                            append(if (failed.isEmpty()) " Đã gửi mail báo cho học viên." else " Chưa gửi được mail tới ${failed.joinToString()}.")
                            if (sentPw) append(" Mail không ghi mật khẩu: hãy tự báo mật khẩu mới cho học viên.")
                        })
                    }
                }
            }, enabled = !busy && valid, colors = primary) { Text(if (sure) "Bấm lần nữa để đổi" else "Đổi thông tin đăng nhập") }
        }
        Section("Ví Yên") {
            Text("Số dư ¥${u.int("coins") ?: 0}", fontWeight = FontWeight.Bold)
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(yen, { v -> yen = v.filterIndexed { i, c -> c.isDigit() || (i == 0 && c == '-') } }, label = { Text("Số Yên (âm để trừ)") }, singleLine = true, modifier = Modifier.weight(1f))
                val amount = yen.toIntOrNull() ?: 0
                Button({ call("/api/admin/users/coins", mapOf("amount" to JsonPrimitive(amount))) { d -> u = JsonObject(u + ("coins" to (d["coins"] ?: JsonPrimitive(0)))); toast("Đã ${if (amount > 0) "cộng" else "trừ"} ¥${kotlin.math.abs(amount)}.") } },
                    enabled = !busy && amount != 0, colors = primary) { Text(if (amount < 0) "Trừ ¥" else "Cộng ¥") }
            }
        }
        Section("Tài khoản VIP") {
            val until = u.str("vipUntil")
            Text(when (val l = vipLabel(u)) { null -> "Chưa có VIP"; "Trọn đời" -> "VIP trọn đời"; else -> "VIP đến ${vnDateTime(until).substringBefore(' ')} · $l" }, fontWeight = FontWeight.Bold)
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(days, { v -> days = v.filterIndexed { i, c -> c.isDigit() || (i == 0 && c == '-') } }, label = { Text(if (lifetime) "Số ngày tính từ hôm nay" else "Số ngày (âm để trừ)") }, singleLine = true, modifier = Modifier.weight(1f))
                val d = days.toIntOrNull() ?: 0
                Button({ if (lifetime) vip("days" to JsonPrimitive(d), "fromToday" to JsonPrimitive(true)) else vip("days" to JsonPrimitive(d)) },
                    enabled = !busy && (if (lifetime) d > 0 else d != 0), colors = primary) { Text(if (lifetime) "Đổi" else if (d < 0) "Trừ" else "Cộng") }
            }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                // Two taps: a stray tap must not give lifetime VIP or end someone's paid VIP.
                var sure by remember { mutableStateOf("") }
                if (!lifetime) OutlinedButton({ if (sure != "life") sure = "life" else { sure = ""; vip("lifetime" to JsonPrimitive(true)) } }, enabled = !busy) {
                    Text(if (sure == "life") "Xác nhận trọn đời" else "Trọn đời")
                }
                if (vipLabel(u) != null) OutlinedButton({ if (sure != "off") sure = "off" else { sure = ""; vip("off" to JsonPrimitive(true)) } }, enabled = !busy) {
                    Text(if (sure == "off") "Xác nhận hủy VIP" else "Hủy VIP")
                }
            }
        }
        if (uid != me) Section("Xóa tài khoản") {
            Text("Xóa vĩnh viễn tài khoản và toàn bộ tiến độ học. Không thể hoàn tác.", color = Poko.muted, fontSize = 13.sp)
            TextButton({
                if (!sureDelete) { sureDelete = true; return@TextButton }
                call("/api/admin/users/delete", emptyMap()) { toast("Đã xóa tài khoản \"${u.str("name")}\"."); onClose() }
            }, enabled = !busy) { Text(if (sureDelete) "Bấm lần nữa để xóa vĩnh viễn" else "Xóa vĩnh viễn", color = Poko.brandDeep) }
        }
    }
}

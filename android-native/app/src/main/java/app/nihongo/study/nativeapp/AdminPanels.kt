package app.nihongo.study.nativeapp

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.widget.Toast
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
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Checkbox
import androidx.compose.material3.FilterChip
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.jsonObject

/** The web's `billing()` helper: GET without a body, POST with one; a JSON answer with success false becomes an error. */
internal suspend fun Api.admin(path: String, body: Map<String, JsonElement>? = null): JsonObject {
    val d = Json.parseToJsonElement(if (body == null) get(path) else post(path, JsonObject(body).toString())).jsonObject
    if (d.str("success") == "false") throw java.io.IOException(d.str("error").ifEmpty { "Lỗi" })
    return d
}

internal fun Throwable.friendly(fallback: String = "Lỗi kết nối.") = message?.takeIf { !it.startsWith("HTTP") } ?: fallback

@Composable
internal fun rememberToast(): (String) -> Unit {
    val context = LocalContext.current
    return { m -> Toast.makeText(context, m, Toast.LENGTH_LONG).show() }
}

private fun p(v: Any?): JsonElement = when (v) { null -> JsonNull; is String -> JsonPrimitive(v); is Number -> JsonPrimitive(v); is Boolean -> JsonPrimitive(v); is JsonElement -> v; else -> JsonPrimitive(v.toString()) }
private fun body(vararg pairs: Pair<String, Any?>) = pairs.associate { it.first to p(it.second) }

private fun vnTime(iso: String) = vnDateTime(iso)
private fun vnd(n: Int) = "%,d ₫".format(n).replace(',', '.')
private val digits = KeyboardOptions(keyboardType = KeyboardType.Number)

// ── Tặng quà ────────────────────────────────────────────────────────────────

private val GIFT_NUMS = listOf(Triple("yen", "💴 Yên vào ví", 100_000), Triple("exp", "⭐ EXP", 1_000_000), Triple("vipDays", "👑 Ngày VIP", 3650),
    Triple("hints", "💡 Lượt Gợi ý", 99), Triple("freezes", "🧊 Đóng băng chuỗi", 10))

/** Admin: gifts (Yên, EXP, VIP, hints, freezes, decorations) to one student or everyone, like GiftAdminPanel. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun AdminGifts(modifier: Modifier) {
    val api = LocalApi.current
    val toast = rememberToast()
    val scope = rememberCoroutineScope()
    val items = rememberData(null, "data/gift-items.json") { e: JsonElement -> e.arr().mapNotNull { it.obj() } }.orEmpty()
    var people by remember { mutableStateOf<List<JsonObject>>(emptyList()) }
    var jobs by remember { mutableStateOf<List<JsonObject>>(emptyList()) }
    var all by remember { mutableStateOf(false) }
    var q by remember { mutableStateOf("") }
    var person by remember { mutableStateOf<JsonObject?>(null) }
    val nums = remember { mutableStateListOf("", "", "", "", "") }
    var lifetime by remember { mutableStateOf(false) }
    val picked = remember { mutableStateListOf<String>() }
    var message by remember { mutableStateOf("") }
    var email by remember { mutableStateOf(true) }
    var announce by remember { mutableStateOf(true) }
    var busy by remember { mutableStateOf(false) }
    var sure by remember { mutableStateOf(false) }
    var progress by remember { mutableStateOf<JsonObject?>(null) }
    var live by remember { mutableStateOf(true) }
    DisposableEffect(Unit) { onDispose { live = false } }
    suspend fun loadJobs() { runCatching { api.admin("/api/admin/gifts") }.onSuccess { jobs = it["gifts"].arr().mapNotNull { j -> j.obj() } } }
    LaunchedEffect(Unit) {
        runCatching { api.admin("/api/admin/gifts/users") }.onSuccess { people = it["users"].arr().mapNotNull { u -> u.obj() } }.onFailure { toast(it.friendly("Không tải được học viên")) }
        loadJobs()
    }
    // A run for everyone takes ~50 s per round; keep continuing while this screen is open (the hourly cron does it otherwise).
    suspend fun follow(start: JsonObject): JsonObject {
        var r = start
        progress = r
        while (live && r.str("status") != "done") {
            delay(if (r.str("status") == "busy") 15_000 else 1_000)
            val next = runCatching { api.admin("/api/admin/gifts/${java.net.URLEncoder.encode(r.str("id"), "UTF-8")}/continue", emptyMap()) }
            r = next.getOrNull() ?: run { toast(next.exceptionOrNull()!!.friendly("Chạy tiếp lỗi, cron mỗi giờ sẽ chạy tiếp.")); null } ?: break
            progress = r
        }
        loadJobs()
        return r
    }
    val gift = buildMap<String, JsonElement> {
        GIFT_NUMS.forEachIndexed { i, (k, _, max) -> val n = (nums[i].toIntOrNull() ?: 0).coerceAtMost(max); if (n > 0 && !(k == "vipDays" && lifetime)) put(k, JsonPrimitive(n)) }
        if (lifetime) put("vipLifetime", JsonPrimitive(true))
        if (picked.isNotEmpty()) put("items", JsonArray(picked.map(::JsonPrimitive)))
    }
    val summary = buildList {
        GIFT_NUMS.forEach { (k, label, _) -> gift[k]?.let { add("${label.substringBefore(' ')} ${(it as JsonPrimitive).content} ${label.substringAfter(' ')}") } }
        if (lifetime) add("👑 VIP trọn đời")
        picked.forEach { id -> items.firstOrNull { it.str("id") == id }?.let { add("${it.str("icon")} ${it.str("name")}") } }
    }
    fun label(u: JsonObject) = u.str("name").ifEmpty { u.str("username").ifEmpty { "Học viên" } } + u.str("email").let { if (it.isEmpty()) "" else " · $it" }
    val canSend = gift.isNotEmpty() && (all || person != null) && !busy

    Column(modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Section("Tặng quà cho học viên") {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                FilterChip(!all, { all = false }, { Text("Một học viên") })
                FilterChip(all, { all = true }, { Text("Tất cả (${people.size})") })
            }
            if (!all) {
                val chosen = person
                if (chosen != null) Row(verticalAlignment = Alignment.CenterVertically) {
                    Text("🎯 ${label(chosen)}", fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
                    TextButton({ person = null; q = "" }) { Text("Đổi") }
                } else {
                    OutlinedTextField(q, { q = it }, placeholder = { Text("Tìm theo email, tên, tên đăng nhập hoặc UID") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    val s = q.trim().lowercase()
                    val matches = if (s.isEmpty()) emptyList() else people.filter { u -> listOf("email", "name", "username", "memberCode", "uid").any { u.str(it).lowercase().contains(s) } }.take(8)
                    matches.forEach { u -> Text(label(u) + if (u.str("isVip") == "true") " 👑" else "", modifier = Modifier.fillMaxWidth().clickable { person = u; q = "" }.padding(vertical = 8.dp)) }
                    if (s.isNotEmpty() && matches.isEmpty()) Text("Không tìm thấy.", color = Poko.muted, fontSize = 12.sp)
                }
                Text("Học viên nhận mail riêng và thấy cửa sổ \"Bạn vừa nhận quà\" ở lần mở app kế tiếp.", color = Poko.muted, fontSize = 12.sp)
            } else Text("Mọi học viên đang có tài khoản đều nhận quà. Mail gửi dần, màn hình này tự chạy tiếp; thoát ra thì hệ thống chạy tiếp mỗi giờ. Mỗi người chỉ nhận một lần.", color = Poko.muted, fontSize = 12.sp)
            GIFT_NUMS.forEachIndexed { i, (k, label, max) ->
                OutlinedTextField(nums[i], { nums[i] = it.filter(Char::isDigit) }, label = { Text(label) }, placeholder = { Text("tối đa $max") }, singleLine = true,
                    enabled = !(k == "vipDays" && lifetime), keyboardOptions = digits, modifier = Modifier.fillMaxWidth())
            }
            Row(verticalAlignment = Alignment.CenterVertically) { Checkbox(lifetime, { lifetime = it }); Text("Tặng VIP trọn đời (thay cho số ngày)", fontSize = 13.sp) }
            Text("Đồ trang trí (ai đã có thì bỏ qua món đó)", color = Poko.muted, fontSize = 12.sp)
            FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                items.forEach { it -> val id = it.str("id"); FilterChip(id in picked, { if (id in picked) picked.remove(id) else picked.add(id) }, { Text("${it.str("icon")} ${it.str("name")}") }) }
            }
            OutlinedTextField(message, { message = it.take(500) }, placeholder = { Text("Lời nhắn (không bắt buộc)") }, minLines = 2, modifier = Modifier.fillMaxWidth())
            Row(verticalAlignment = Alignment.CenterVertically) { Checkbox(email, { email = it }); Text("Gửi mail báo quà", fontSize = 13.sp) }
            if (all) Row(verticalAlignment = Alignment.CenterVertically) { Checkbox(announce, { announce = it }); Text("Đăng lên bảng tin trang chủ", fontSize = 13.sp) }
            if (summary.isNotEmpty()) Text("Sẽ tặng: " + summary.joinToString(" · "), fontSize = 13.sp, fontWeight = FontWeight.Bold)
            progress?.takeIf { it.str("status") != "done" }?.let { r -> Text("⏳ Đang tặng: ${r.int("given") ?: 0}/${r.int("total") ?: 0} người đã nhận, còn ${r.int("unfinished") ?: 0}…", color = Poko.brandDeep, fontSize = 13.sp) }
            if (sure) Text("Quà cộng thẳng vào tài khoản, không tự thu hồi được. Bấm lần nữa để tặng.", color = Poko.brandDeep, fontSize = 13.sp)
            Button({
                if (!sure) { sure = true; return@Button }
                sure = false; busy = true
                scope.launch {
                    runCatching { api.admin("/api/admin/gifts", body("target" to if (all) "all" else "one", "uid" to if (all) null else person?.str("uid"),
                        "gift" to JsonObject(gift), "message" to message, "email" to email, "announce" to announce)) }
                        .onSuccess { r ->
                            val done = follow(r)
                            if (done.str("status") == "done") {
                                toast(if (!all) "Đã tặng quà${if (email) ", đã gửi mail" else ""}" else "Đã tặng ${done.int("given") ?: 0} học viên${if (email) ", gửi ${done.int("mailed") ?: 0} mail" else ""}")
                                for (i in nums.indices) nums[i] = ""; lifetime = false; picked.clear(); message = ""
                            }
                        }.onFailure { toast(it.friendly("Không tặng được")) }
                    busy = false
                }
            }, enabled = canSend, colors = ButtonDefaults.buttonColors(containerColor = Poko.brand)) { Text(if (busy) "Đang tặng…" else if (sure) "Xác nhận tặng quà" else "🎁 Tặng quà") }
        }
        Section("Lịch sử tặng quà") {
            if (jobs.isEmpty()) Text("Chưa tặng quà lần nào.", color = Poko.muted)
            jobs.forEach { j ->
                Column(Modifier.padding(vertical = 6.dp)) {
                    Text("${vnTime(j.str("createdAt"))} · ${if (j.str("target") == "all") "Tất cả học viên" else j.str("recipient")}", fontWeight = FontWeight.Bold, fontSize = 13.sp)
                    Text(j.str("text"), fontSize = 13.sp)
                    val done = j.str("status") == "done"
                    Text("${if (done) "Xong" else if (j.str("running") == "true") "Đang chạy" else "Chưa xong"} · ${j.int("given") ?: 0}${if (j.str("target") == "all") "/${j.int("total") ?: 0}" else ""} người nhận · " +
                        (if (j.str("email") == "false") "không gửi mail" else "${j.int("mailed") ?: 0} mail${(j.int("mailFailed") ?: 0).let { if (it > 0) ", $it lỗi" else "" }}") + " · bởi ${j.str("by")}", color = Poko.muted, fontSize = 12.sp)
                    if (j.str("message").isNotEmpty()) Text("💌 ${j.str("message")}", color = Poko.muted, fontSize = 12.sp)
                    if (!done && j.str("running") != "true" && !busy) TextButton({ busy = true; scope.launch { follow(JsonObject(mapOf("id" to JsonPrimitive(j.str("id")), "status" to JsonPrimitive("running")))); busy = false } }) { Text("Chạy tiếp") }
                }
            }
        }
    }
}

// ── Coupon ──────────────────────────────────────────────────────────────────

private val PLANS = listOf("month" to "1 tháng", "half" to "6 tháng", "year" to "1 năm", "lifetime" to "Trọn đời")

/** "dd/MM/yyyy HH:mm" in Vietnam time → ISO, or null when blank or unreadable. */
internal fun vnToIso(text: String): String? = runCatching {
    val t = java.text.SimpleDateFormat("dd/MM/yyyy HH:mm", java.util.Locale.ROOT).apply { timeZone = java.util.TimeZone.getTimeZone("Asia/Ho_Chi_Minh"); isLenient = false }.parse(text.trim())!!
    java.text.SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", java.util.Locale.ROOT).apply { timeZone = java.util.TimeZone.getTimeZone("UTC") }.format(t)
}.getOrNull()

/** Admin: VIP discount codes and gift codes, like CouponAdminPanel. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun AdminCoupons(modifier: Modifier) {
    val api = LocalApi.current
    val toast = rememberToast()
    val scope = rememberCoroutineScope()
    val context = LocalContext.current
    var rows by remember { mutableStateOf<List<JsonObject>>(emptyList()) }
    var reload by remember { mutableIntStateOf(0) }
    var code by remember { mutableStateOf("") }
    var gift by remember { mutableStateOf(false) }
    var percentOff by remember { mutableStateOf(true) }
    var percent by remember { mutableStateOf("20") }
    var amount by remember { mutableStateOf("10000") }
    val plans = remember { mutableStateListOf<String>() }
    var giftYen by remember { mutableStateOf("100") }
    var giftDays by remember { mutableStateOf("0") }
    var maxUses by remember { mutableStateOf("") }
    var expires by remember { mutableStateOf("") }
    var newOnly by remember { mutableStateOf(false) }
    var announce by remember { mutableStateOf(false) }
    var note by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf("") }
    var open by remember { mutableStateOf<String?>(null) }
    var uses by remember { mutableStateOf<List<JsonObject>>(emptyList()) }
    LaunchedEffect(reload) { runCatching { api.admin("/api/admin/coupons") }.onSuccess { rows = it["coupons"].arr().mapNotNull { c -> c.obj() } }.onFailure { toast(it.friendly()) } }
    fun run(key: String, block: suspend () -> Unit) { busy = key; scope.launch { runCatching { block() }.onFailure { toast(it.friendly()) }; busy = ""; reload++ } }
    val badExpiry = expires.isNotBlank() && vnToIso(expires) == null

    Column(modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Section("Tạo mã mới") {
            Text("Học viên nhập mã ở Nâng cấp VIP. Mỗi tài khoản dùng mỗi mã 1 lần. Mã giảm giá không cộng dồn với đợt giảm giá VIP: hệ thống lấy giá rẻ hơn.", color = Poko.muted, fontSize = 12.sp)
            Row(verticalAlignment = Alignment.CenterVertically) {
                OutlinedTextField(code, { code = it.uppercase().filterNot(Char::isWhitespace).take(24) }, label = { Text("Mã") }, singleLine = true, modifier = Modifier.weight(1f))
                TextButton({ code = (1..6).map { "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[java.security.SecureRandom().nextInt(32)] }.joinToString("") }) { Text("Ngẫu nhiên") }
            }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                FilterChip(!gift, { gift = false }, { Text("Giảm giá VIP") })
                FilterChip(gift, { gift = true }, { Text("Quà tặng") })
            }
            if (!gift) {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    FilterChip(percentOff, { percentOff = true }, { Text("Giảm %") })
                    FilterChip(!percentOff, { percentOff = false }, { Text("Giảm số tiền") })
                }
                if (percentOff) OutlinedTextField(percent, { percent = it.filter(Char::isDigit) }, label = { Text("% (1–90)") }, singleLine = true, keyboardOptions = digits, modifier = Modifier.fillMaxWidth())
                else OutlinedTextField(amount, { amount = it.filter(Char::isDigit) }, label = { Text("Số tiền (₫)") }, singleLine = true, keyboardOptions = digits, modifier = Modifier.fillMaxWidth())
                Text("Áp cho (không chọn = mọi gói)", color = Poko.muted, fontSize = 12.sp)
                FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) { PLANS.forEach { (id, l) -> FilterChip(id in plans, { if (id in plans) plans.remove(id) else plans.add(id) }, { Text(l) }) } }
            } else Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(giftYen, { giftYen = it.filter(Char::isDigit) }, label = { Text("Tặng ¥") }, singleLine = true, keyboardOptions = digits, modifier = Modifier.weight(1f))
                OutlinedTextField(giftDays, { giftDays = it.filter(Char::isDigit) }, label = { Text("+ ngày VIP") }, singleLine = true, keyboardOptions = digits, modifier = Modifier.weight(1f))
            }
            OutlinedTextField(maxUses, { maxUses = it.filter(Char::isDigit) }, label = { Text("Tổng lượt") }, placeholder = { Text("không giới hạn") }, singleLine = true, keyboardOptions = digits, modifier = Modifier.fillMaxWidth())
            OutlinedTextField(expires, { expires = it }, label = { Text("Hết hạn (dd/MM/yyyy HH:mm, giờ VN)") }, isError = badExpiry, singleLine = true, modifier = Modifier.fillMaxWidth())
            Row(verticalAlignment = Alignment.CenterVertically) { Checkbox(newOnly, { newOnly = it }); Text("Chỉ tài khoản chưa từng có VIP", fontSize = 13.sp) }
            Row(verticalAlignment = Alignment.CenterVertically) { Checkbox(announce && maxUses.isNotEmpty(), { announce = it }, enabled = maxUses.isNotEmpty()); Text("Mail cho học viên khi sắp hết suất", fontSize = 13.sp) }
            OutlinedTextField(note, { note = it.take(200) }, placeholder = { Text("Ghi chú (chỉ admin thấy)") }, modifier = Modifier.fillMaxWidth())
            Button({
                run("create") {
                    val r = api.admin("/api/admin/coupons", body("code" to code, "kind" to if (gift) "gift" else "discount", "note" to note, "newUsersOnly" to newOnly,
                        "announce" to (announce && maxUses.isNotEmpty()), "maxUses" to maxUses.toIntOrNull(), "expiresAt" to vnToIso(expires)) +
                        if (!gift) (if (percentOff) body("percent" to (percent.toIntOrNull() ?: 0)) else body("amountVnd" to (amount.toIntOrNull() ?: 0))) + body("plans" to JsonArray(plans.map(::JsonPrimitive)))
                        else body("giftYen" to (giftYen.toIntOrNull() ?: 0), "giftVipDays" to (giftDays.toIntOrNull() ?: 0)))
                    toast("Đã tạo mã ${r["coupon"].obj().str("code")}")
                    code = ""; note = ""; maxUses = ""; expires = ""; plans.clear()
                }
            }, enabled = busy.isEmpty() && code.length >= 3 && !badExpiry, colors = ButtonDefaults.buttonColors(containerColor = Poko.brand)) { Text(if (busy == "create") "Đang tạo…" else "Tạo mã") }
        }
        Section("Danh sách mã (${rows.size})") {
            if (rows.isEmpty()) Text("Chưa có mã nào.", color = Poko.muted)
            rows.forEach { c ->
                val cc = c.str("code")
                val max = c.int("maxUses")
                val used = c.int("used") ?: 0
                val off = c.str("active") == "false"
                val status = when {
                    off -> "Đã tắt"
                    c.str("expiresAt").isNotEmpty() && (Srs.parseIso(c.str("expiresAt")) ?: 0L) <= System.currentTimeMillis() -> "Hết hạn"
                    max != null && used >= max -> "Hết lượt"
                    else -> "Đang chạy"
                }
                Column(Modifier.padding(vertical = 6.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(cc, fontFamily = FontFamily.Monospace, fontWeight = FontWeight.Bold, color = Poko.brandDeep, modifier = Modifier.clickable {
                            (context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager).setPrimaryClip(ClipData.newPlainText("code", cc)); toast("Đã chép mã")
                        })
                        Text("  $status" + if (c.str("newUsersOnly") == "true") " · User mới" else "", fontSize = 12.sp, fontWeight = FontWeight.Bold)
                    }
                    Text(c.str("text"), fontSize = 13.sp)
                    Text("Đã dùng $used${max?.let { "/$it" } ?: ""}${c.str("expiresAt").let { if (it.isEmpty()) "" else " · hạn ${vnTime(it)}" }}", color = Poko.muted, fontSize = 12.sp)
                    if (c.str("note").isNotEmpty()) Text(c.str("note"), color = Poko.muted, fontSize = 12.sp)
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                        TextButton({
                            if (open == cc) open = null else { open = cc; uses = emptyList()
                                scope.launch { runCatching { api.admin("/api/admin/coupons/${java.net.URLEncoder.encode(cc, "UTF-8")}/redemptions") }.onSuccess { uses = it["redemptions"].arr().mapNotNull { u -> u.obj() } } } }
                        }) { Text(if (open == cc) "Ẩn" else "Ai đã dùng") }
                        if (max != null) TextButton({ run(cc) { api.admin("/api/admin/coupons/${java.net.URLEncoder.encode(cc, "UTF-8")}", body("announce" to (c.str("announce") != "true"))) } }, enabled = busy != cc) {
                            Text(if (c.str("announce") == "true") "📣 Báo hết suất: bật" else "Báo hết suất: tắt")
                        }
                        TextButton({ run(cc) { api.admin("/api/admin/coupons/${java.net.URLEncoder.encode(cc, "UTF-8")}", body("active" to off)) } }, enabled = busy != cc) { Text(if (off) "Bật lại" else "Tắt") }
                    }
                    if (open == cc) {
                        if (uses.isEmpty()) Text("Chưa ai dùng.", color = Poko.muted, fontSize = 12.sp)
                        uses.forEach { u ->
                            val what = if (u.str("kind") == "gift") listOfNotNull(u.int("giftYen")?.takeIf { it > 0 }?.let { "¥$it" }, u.int("giftVipDays")?.takeIf { it > 0 }?.let { "$it ngày VIP" }).joinToString(" + ")
                                else "VIP ${PLANS.firstOrNull { it.first == u.str("plan") }?.second ?: u.str("plan")}${u.int("priceVnd")?.let { " giá ${vnd(it)}" } ?: ""}${if (u.str("wallet") == "true") " · trả bằng ví" else " · chuyển khoản"}"
                            Text("${vnTime(u.str("at"))} · ${u.str("name").ifEmpty { u.str("email") }} · $what", fontSize = 12.sp)
                        }
                    }
                }
            }
        }
    }
}

// ── Nạp tiền & VIP ──────────────────────────────────────────────────────────

private val TOPUP_STATUS = listOf("pending" to "Chờ duyệt", "approved" to "Đã duyệt", "rejected" to "Từ chối", "cancelled" to "Học viên huỷ")

/** Admin: approve bank transfers (BillingAdminPanel, "topups"). */
@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun AdminTopups(modifier: Modifier) {
    val api = LocalApi.current
    val toast = rememberToast()
    val scope = rememberCoroutineScope()
    var status by remember { mutableStateOf("pending") }
    var rows by remember { mutableStateOf<List<JsonObject>>(emptyList()) }
    var reload by remember { mutableIntStateOf(0) }
    var busy by remember { mutableStateOf("") }
    var sure by remember { mutableStateOf<String?>(null) }
    LaunchedEffect(status, reload) { runCatching { api.admin("/api/admin/topups?status=$status") }.onSuccess { rows = it["topups"].arr().mapNotNull { t -> t.obj() } }.onFailure { toast(it.friendly("Không tải được.")) } }
    Column(modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) { TOPUP_STATUS.forEach { (s, l) -> FilterChip(status == s, { status = s; sure = null }, { Text(l) }) } }
        Text("Mở app ngân hàng, tìm khoản chuyển có đúng nội dung (mã) và số tiền, rồi bấm Duyệt. Ví được cộng và học viên nhận mail. Yêu cầu mục đích VIP: duyệt xong tự mua gói nếu ví đủ.", color = Poko.muted, fontSize = 12.sp)
        if (rows.isEmpty()) Text("Không có yêu cầu.", color = Poko.muted)
        rows.forEach { t ->
            val id = t.str("id")
            Card {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(t.str("code"), fontFamily = FontFamily.Monospace, fontWeight = FontWeight.Bold, color = Poko.brandDeep)
                    Text("  " + vnd(t.int("amountVnd") ?: 0), fontWeight = FontWeight.Bold)
                }
                val what = if (t.str("purpose") == "vip") "VIP ${t.str("planLabel")}${t.int("planPriceVnd")?.let { " (giá ${vnd(it)})" } ?: ""}${t.str("couponCode").let { if (it.isEmpty()) "" else " · mã $it" }}" +
                    (if (t.str("status") == "approved") if (t.str("vipActivated") == "true") " · đã kích hoạt" else " · chưa kích hoạt" else "")
                    else t.int("yen")?.let { "Gói ¥$it${t.int("bonusYen")?.takeIf { b -> b > 0 }?.let { b -> " + tặng ¥$b" } ?: ""}" } ?: "Nạp ví"
                Text(what, fontSize = 13.sp)
                Text("${t.str("name")} · ${t.str("email")}", fontSize = 13.sp)
                Text(vnDateTime(t.str("createdAt")) + t.str("decidedBy").let { if (it.isEmpty()) "" else " · bởi $it" }, color = Poko.muted, fontSize = 12.sp)
                if (t.str("status") == "pending") Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    listOf(true, false).forEach { approve ->
                        val key = "$id:$approve"
                        val label = if (approve) "Duyệt" else "Từ chối"
                        Button({
                            if (sure != key) { sure = key; return@Button }
                            sure = null; busy = id
                            scope.launch {
                                runCatching { api.admin("/api/admin/topups/$id/decide", body("approve" to approve)) }
                                    .onSuccess { r -> toast("${if (approve) "Đã cộng tiền" else "Đã từ chối"}${if (r.str("mailed") == "true") " · đã gửi mail" else " · chưa gửi được mail"}") }
                                    .onFailure { toast(it.friendly()) }
                                busy = ""; reload++
                            }
                        }, enabled = busy.isEmpty(), colors = ButtonDefaults.buttonColors(containerColor = if (approve) Poko.brand else Poko.muted)) {
                            Text(if (sure == key) "Xác nhận ${label.lowercase()} ${vnd(t.int("amountVnd") ?: 0)}" else label)
                        }
                    }
                }
            }
        }
    }
}

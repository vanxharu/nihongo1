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
    val text = if (body == null) get(path) else post(path, JsonObject(body).toString())
    // Lists such as all users can be large: parse off the main thread.
    val d = kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.Default) { Json.parseToJsonElement(text).jsonObject }
    if (d.str("success") == "false") throw java.io.IOException(d.str("error").ifEmpty { "Lỗi" })
    return d
}

internal fun Throwable.friendly(fallback: String = "Lỗi kết nối.") = message?.takeIf { !it.startsWith("HTTP") } ?: fallback

@Composable
internal fun rememberToast(): (String) -> Unit {
    val context = LocalContext.current
    return { m -> Toast.makeText(context, m, Toast.LENGTH_LONG).show() }
}

internal fun p(v: Any?): JsonElement = when (v) { null -> JsonNull; is String -> JsonPrimitive(v); is Number -> JsonPrimitive(v); is Boolean -> JsonPrimitive(v); is JsonElement -> v; else -> JsonPrimitive(v.toString()) }
internal fun body(vararg pairs: Pair<String, Any?>) = pairs.associate { it.first to p(it.second) }

private fun vnTime(iso: String) = vnDateTime(iso)
internal fun adminVnd(n: Int) = "%,d ₫".format(n).replace(',', '.')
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
                                else "VIP ${PLANS.firstOrNull { it.first == u.str("plan") }?.second ?: u.str("plan")}${u.int("priceVnd")?.let { " giá ${adminVnd(it)}" } ?: ""}${if (u.str("wallet") == "true") " · trả bằng ví" else " · chuyển khoản"}"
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
                    Text("  " + adminVnd(t.int("amountVnd") ?: 0), fontWeight = FontWeight.Bold)
                }
                val what = if (t.str("purpose") == "vip") "VIP ${t.str("planLabel")}${t.int("planPriceVnd")?.let { " (giá ${adminVnd(it)})" } ?: ""}${t.str("couponCode").let { if (it.isEmpty()) "" else " · mã $it" }}" +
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
                            Text(if (sure == key) "Xác nhận ${label.lowercase()} ${adminVnd(t.int("amountVnd") ?: 0)}" else label)
                        }
                    }
                }
            }
        }
    }
}

// ── Shared bits for settings panels ─────────────────────────────────────────

@Composable
internal fun Check(label: String, on: Boolean, enabled: Boolean = true, onChange: (Boolean) -> Unit) =
    Row(verticalAlignment = Alignment.CenterVertically) { Checkbox(on, onChange, enabled = enabled); Text(label, fontSize = 13.sp) }

internal fun JsonObject.bool(key: String, default: Boolean = false) = str(key).let { if (it.isEmpty()) default else it == "true" }
private fun JsonObject.with(key: String, value: Any?) = JsonObject(this + (key to p(value)))

@Composable
internal fun NumField(label: String, value: Int?, modifier: Modifier = Modifier.fillMaxWidth(), negative: Boolean = false, onChange: (Int) -> Unit) {
    var text by remember(value) { mutableStateOf(value?.toString() ?: "") }
    OutlinedTextField(text, { v -> text = v.filterIndexed { i, c -> c.isDigit() || (negative && i == 0 && c == '-') }; text.toIntOrNull()?.let(onChange) },
        label = { Text(label) }, singleLine = true, keyboardOptions = digits, modifier = modifier)
}

// ── Số VIP & thông báo nổi ──────────────────────────────────────────────────

private val ACTIVITY_DEFAULTS = JsonObject(body("vipCountOffset" to 0, "showVipCount" to true, "vipToasts" to true, "levelToasts" to true, "levelMin" to 5,
    "rankToasts" to true, "overtakeAlerts" to true, "saleToasts" to true, "promoCoupon" to ""))

/** Admin: the VIP count shown on Nâng cấp and the floating notifications (ActivityAdminPanel). */
@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun AdminActivity(modifier: Modifier) {
    val api = LocalApi.current
    val toast = rememberToast()
    val scope = rememberCoroutineScope()
    var s by remember { mutableStateOf(ACTIVITY_DEFAULTS) }
    var real by remember { mutableStateOf<Int?>(null) }
    var promo by remember { mutableStateOf<JsonObject?>(null) }
    var coupons by remember { mutableStateOf<List<JsonObject>>(emptyList()) }
    var busy by remember { mutableStateOf(false) }
    fun apply(r: JsonObject) { s = JsonObject(ACTIVITY_DEFAULTS + (r["settings"].obj() ?: JsonObject(emptyMap()))); real = r.int("realCount"); promo = r["promo"].obj() }
    LaunchedEffect(Unit) {
        runCatching { api.admin("/api/admin/activity") }.onSuccess(::apply).onFailure { toast(it.friendly()) }
        runCatching { api.admin("/api/admin/coupons") }.onSuccess { coupons = it["coupons"].arr().mapNotNull { c -> c.obj() } }
    }
    Column(modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Section("Số học viên VIP") {
            Text("Số VIP thật (đang còn hạn): ${real ?: "…"}", fontSize = 14.sp)
            NumField("Cộng thêm khi hiển thị (số âm để trừ)", s.int("vipCountOffset"), negative = true) { s = s.with("vipCountOffset", it) }
            Text("Học viên sẽ thấy: \"Đã có ${maxOf(0, (real ?: 0) + (s.int("vipCountOffset") ?: 0))} học viên nâng cấp VIP\"", fontWeight = FontWeight.Bold, fontSize = 13.sp)
            Check("Hiện dòng này trên tab Nâng cấp VIP", s.bool("showVipCount")) { s = s.with("showVipCount", it) }
        }
        Section("Thông báo nổi") {
            Text("Tên được che bớt (vd \"Minh T***\"). Học viên tắt \"Hiện tên tôi trong thông báo\" thì hiện \"Một học viên\".", color = Poko.muted, fontSize = 12.sp)
            Check("Báo khi có người nâng cấp VIP", s.bool("vipToasts")) { s = s.with("vipToasts", it) }
            Check("Báo khi có người lên cấp", s.bool("levelToasts")) { s = s.with("levelToasts", it) }
            NumField("Chỉ báo từ cấp", s.int("levelMin")) { s = s.with("levelMin", maxOf(1, it)) }
            Check("Báo khi có người lên top 1-3 bảng xếp hạng tuần", s.bool("rankToasts")) { s = s.with("rankToasts", it) }
            Check("Báo riêng cho học viên khi bị người khác vượt trên bảng tuần", s.bool("overtakeAlerts")) { s = s.with("overtakeAlerts", it) }
        }
        Section("Thông báo khuyến mãi") {
            Text("Chỉ dùng số liệu thật, không có gì đang chạy thì không hiện. Mỗi khuyến mãi nhắc lại tối đa 15 phút một lần, người có VIP trọn đời không thấy.", color = Poko.muted, fontSize = 12.sp)
            Check("Đếm ngược khi đang có đợt giảm giá VIP", s.bool("saleToasts")) { s = s.with("saleToasts", it) }
            val sale = promo?.get("sale").obj()
            Text(if (sale != null) "Đang chạy: giảm ${sale.int("percent")}% đến ${vnDateTime(sale.str("until"))}" else "Hiện không có đợt giảm giá (bật ở Gửi khuyến mãi).", fontSize = 12.sp)
            Text("Quảng bá mã coupon", fontSize = 13.sp, fontWeight = FontWeight.Bold)
            val chosen = s.str("promoCoupon")
            FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                FilterChip(chosen.isEmpty(), { s = s.with("promoCoupon", "") }, { Text("Không") })
                coupons.filter { it.str("code") == chosen || (it.str("active") != "false" && it.int("maxUses") != null) }.forEach { c ->
                    val max = c.int("maxUses") ?: 0
                    FilterChip(c.str("code") == chosen, { s = s.with("promoCoupon", c.str("code")) }, { Text("${c.str("code")} (${maxOf(0, max - (c.int("used") ?: 0))}/$max suất)") })
                }
            }
            val pc = promo?.get("coupon").obj()
            Text(if (pc != null) "Đang hiện: mã ${pc.str("code")}, còn ${pc.int("left")} suất" else if (chosen.isNotEmpty()) "Mã này đã hết suất, hết hạn hoặc đang tắt nên không hiện (bấm Lưu để cập nhật)." else "Chỉ chọn được mã đang bật và có giới hạn lượt. Mã sẽ hiện công khai cho mọi người.", color = Poko.muted, fontSize = 12.sp)
        }
        Button({ busy = true; scope.launch { runCatching { api.admin("/api/admin/activity", s) }.onSuccess { apply(it); toast("Đã lưu ✓") }.onFailure { toast(it.friendly()) }; busy = false } },
            enabled = !busy, colors = ButtonDefaults.buttonColors(containerColor = Poko.brand)) { Text(if (busy) "Đang lưu…" else "Lưu") }
    }
}

// ── Bảng xếp hạng ───────────────────────────────────────────────────────────

private val BOARD_SORT = listOf("weekXp" to "EXP tuần", "monthXp" to "EXP tháng", "xp" to "Tổng EXP", "streak" to "Streak", "lastSeenAt" to "Online gần nhất")

/** Admin: pick students and set week/month/total EXP, last online time, hide/show at once (LeaderboardAdminPanel). */
@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun AdminLeaderboard(modifier: Modifier) {
    val api = LocalApi.current
    val toast = rememberToast()
    val scope = rememberCoroutineScope()
    var rows by remember { mutableStateOf<List<JsonObject>>(emptyList()) }
    var period by remember { mutableStateOf("") }
    var reload by remember { mutableIntStateOf(0) }
    val picked = remember { mutableStateListOf<String>() }
    var query by remember { mutableStateOf("") }
    var sort by remember { mutableStateOf("weekXp") }
    var week by remember { mutableStateOf("") }
    var month by remember { mutableStateOf("") }
    var total by remember { mutableStateOf("") }
    var seen by remember { mutableStateOf("") }
    var hide by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    LaunchedEffect(reload) { runCatching { api.admin("/api/admin/leaderboard") }.onSuccess { rows = it["users"].arr().mapNotNull { u -> u.obj() }; period = "Tuần ${it.str("week")} · Tháng ${it.str("month")}" }.onFailure { toast(it.friendly()) } }
    val q = query.trim().lowercase()
    val shown = rows.filter { q.isEmpty() || "${it.str("name")} ${it.str("email")}".lowercase().contains(q) }
        .sortedWith(if (sort == "lastSeenAt") compareByDescending { it.str("lastSeenAt") } else compareByDescending { it.int(sort) ?: 0 })
    val badSeen = seen.isNotBlank() && vnToIso(seen) == null
    Column(modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Text("$period. Thưởng top được phát tự động khi kỳ kết thúc. Streak không sửa ở đây vì nó luôn tính lại từ ngày học.", color = Poko.muted, fontSize = 12.sp)
        Section("Sửa ${picked.size} người đã chọn") {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(week, { week = it.filter(Char::isDigit) }, label = { Text("EXP tuần") }, singleLine = true, keyboardOptions = digits, modifier = Modifier.weight(1f))
                OutlinedTextField(month, { month = it.filter(Char::isDigit) }, label = { Text("EXP tháng") }, singleLine = true, keyboardOptions = digits, modifier = Modifier.weight(1f))
                OutlinedTextField(total, { total = it.filter(Char::isDigit) }, label = { Text("Tổng") }, singleLine = true, keyboardOptions = digits, modifier = Modifier.weight(1f))
            }
            OutlinedTextField(seen, { seen = it }, label = { Text("Online gần nhất (dd/MM/yyyy HH:mm)") }, isError = badSeen, singleLine = true, modifier = Modifier.fillMaxWidth())
            FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                listOf("" to "Giữ nguyên", "hide" to "Ẩn khỏi bảng", "show" to "Hiện trên bảng").forEach { (v, l) -> FilterChip(hide == v, { hide = v }, { Text(l) }) }
            }
            Text("Ô để trống thì giữ nguyên.", color = Poko.muted, fontSize = 12.sp)
            Button({
                val set = buildMap<String, JsonElement> {
                    week.toIntOrNull()?.let { put("weekXp", JsonPrimitive(it)) }; month.toIntOrNull()?.let { put("monthXp", JsonPrimitive(it)) }; total.toIntOrNull()?.let { put("xp", JsonPrimitive(it)) }
                    vnToIso(seen)?.let { put("lastSeenAt", JsonPrimitive(it)) }; if (hide.isNotEmpty()) put("hideFromLeaderboard", JsonPrimitive(hide == "hide"))
                }
                if (set.isEmpty()) { toast("Nhập ít nhất một giá trị để sửa."); return@Button }
                busy = true
                scope.launch {
                    runCatching { api.admin("/api/admin/leaderboard/bulk", body("uids" to JsonArray(picked.map(::JsonPrimitive)), "set" to JsonObject(set))) }
                        .onSuccess { toast("Đã cập nhật ${it.int("updated") ?: 0} học viên"); week = ""; month = ""; total = ""; seen = ""; hide = ""; reload++ }
                        .onFailure { toast(it.friendly()) }
                    busy = false
                }
            }, enabled = !busy && picked.isNotEmpty() && !badSeen, colors = ButtonDefaults.buttonColors(containerColor = Poko.brand)) { Text("Áp dụng cho ${picked.size} người") }
        }
        OutlinedTextField(query, { query = it }, placeholder = { Text("Tìm tên / email") }, singleLine = true, modifier = Modifier.fillMaxWidth())
        FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) { BOARD_SORT.forEach { (k, l) -> FilterChip(sort == k, { sort = k }, { Text(l) }) } }
        val allPicked = shown.isNotEmpty() && shown.all { it.str("uid") in picked }
        Check("Chọn tất cả (${shown.size})", allPicked) { on -> shown.forEach { val id = it.str("uid"); if (on) { if (id !in picked) picked.add(id) } else picked.remove(id) } }
        shown.forEach { r ->
            val id = r.str("uid")
            Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth().clickable { if (id in picked) picked.remove(id) else picked.add(id) }) {
                Checkbox(id in picked, { if (it) picked.add(id) else picked.remove(id) })
                Column(Modifier.weight(1f)) {
                    Text(r.str("name") + if (r.str("hidden") == "true") " · Ẩn" else "", fontWeight = FontWeight.Bold, fontSize = 14.sp)
                    Text(r.str("email"), color = Poko.muted, fontSize = 11.sp)
                    Text("Tuần ${r.int("weekXp") ?: 0} · Tháng ${r.int("monthXp") ?: 0} · Tổng ${r.int("xp") ?: 0} · 🔥 ${r.int("streak") ?: 0} · ${lastSeen(r.str("lastSeenAt"))}", fontSize = 12.sp)
                }
            }
        }
    }
}

// ── Affiliate ───────────────────────────────────────────────────────────────

private val PAYOUT_STATUS = listOf("pending" to "Chờ chuyển", "paid" to "Đã trả", "rejected" to "Từ chối", "cancelled" to "Học viên huỷ")

/** Admin: referral settings, commission withdrawals, top referrers (AffiliateAdminPanel). */
@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun AdminAffiliate(modifier: Modifier) {
    val api = LocalApi.current
    val toast = rememberToast()
    val scope = rememberCoroutineScope()
    val context = LocalContext.current
    var status by remember { mutableStateOf("pending") }
    var settings by remember { mutableStateOf<JsonObject?>(null) }
    var rows by remember { mutableStateOf<List<JsonObject>>(emptyList()) }
    var top by remember { mutableStateOf<List<JsonObject>>(emptyList()) }
    var reload by remember { mutableIntStateOf(0) }
    var busy by remember { mutableStateOf("") }
    val notes = remember { androidx.compose.runtime.mutableStateMapOf<String, String>() }
    var qr by remember { mutableStateOf<String?>(null) }
    LaunchedEffect(status, reload) {
        runCatching { api.admin("/api/admin/affiliate?status=$status") }.onSuccess { r ->
            if (settings == null) settings = r["settings"].obj(); rows = r["payouts"].arr().mapNotNull { it.obj() }; top = r["affiliates"].arr().mapNotNull { it.obj() }
        }.onFailure { toast(it.friendly()) }
    }
    Column(modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Section("Cấu hình giới thiệu bạn bè") {
            Text("Mọi học viên có link /?ref=MÃ ở tab Giới thiệu bạn bè. Chỉ tài khoản mới (tạo trong 7 ngày, chưa từng có VIP hay thanh toán) gắn được link. Hoa hồng cộng khi bạn duyệt một khoản chuyển khoản của người được mời.", color = Poko.muted, fontSize = 12.sp)
            val st = settings
            if (st == null) Text("Đang tải…", color = Poko.muted) else {
                Check("Đang chạy", st.bool("enabled")) { settings = st.with("enabled", it) }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    NumField("Hoa hồng %", st.int("percent"), Modifier.weight(1f)) { settings = settings?.with("percent", it) }
                    NumField("Trong (tháng)", st.int("months"), Modifier.weight(1f)) { settings = settings?.with("months", it) }
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    NumField("Rút tối thiểu (₫)", st.int("minWithdrawVnd"), Modifier.weight(1f)) { settings = settings?.with("minWithdrawVnd", it) }
                    NumField("Người được mời giảm %", st.int("refereePercent"), Modifier.weight(1f)) { settings = settings?.with("refereePercent", it) }
                }
                Button({ busy = "settings"; scope.launch { runCatching { api.admin("/api/admin/affiliate/settings", st) }.onSuccess { settings = it["settings"].obj() ?: st; toast("Đã lưu cấu hình") }.onFailure { toast(it.friendly()) }; busy = "" } },
                    enabled = busy.isEmpty(), colors = ButtonDefaults.buttonColors(containerColor = Poko.brand)) { Text(if (busy == "settings") "Đang lưu…" else "Lưu") }
            }
        }
        Section("Yêu cầu rút hoa hồng") {
            FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) { PAYOUT_STATUS.forEach { (s, l) -> FilterChip(status == s, { status = s }, { Text(l) }) } }
            if (rows.isEmpty()) Text("Không có yêu cầu.", color = Poko.muted)
            rows.forEach { r ->
                val id = r.str("id")
                Column(Modifier.padding(vertical = 6.dp)) {
                    Text("${adminVnd(r.int("amountVnd") ?: 0)} · ${r.str("name")}", fontWeight = FontWeight.Bold)
                    Text("${r.str("email")} · ${vnDateTime(r.str("createdAt"))}", color = Poko.muted, fontSize = 12.sp)
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text("${r.str("bankName")} · ", fontSize = 13.sp)
                        Text(r.str("bankAccount"), fontFamily = FontFamily.Monospace, fontWeight = FontWeight.Bold, color = Poko.brandDeep, fontSize = 13.sp, modifier = Modifier.clickable {
                            (context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager).setPrimaryClip(ClipData.newPlainText("account", r.str("bankAccount"))); toast("Đã chép số tài khoản")
                        })
                        Text(" · ${r.str("accountName")}", fontSize = 13.sp, fontWeight = FontWeight.Bold)
                    }
                    if (status == "pending") {
                        val bin = r.str("bankBin")
                        if (bin.isNotEmpty()) {
                            TextButton({ qr = if (qr == id) null else id }) { Text(if (qr == id) "Ẩn QR" else "QR chuyển khoản") }
                            if (qr == id) coil3.compose.AsyncImage("https://img.vietqr.io/image/$bin-${java.net.URLEncoder.encode(r.str("bankAccount"), "UTF-8")}-compact2.png?amount=${r.int("amountVnd") ?: 0}&addInfo=${java.net.URLEncoder.encode("NihonGo hoa hong", "UTF-8")}&accountName=${java.net.URLEncoder.encode(r.str("accountName"), "UTF-8")}",
                                "QR chuyển khoản", Modifier.padding(4.dp).fillMaxWidth(0.6f))
                        }
                        OutlinedTextField(notes[id] ?: "", { notes[id] = it.take(200) }, placeholder = { Text("Ghi chú cho học viên (không bắt buộc)") }, modifier = Modifier.fillMaxWidth())
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            listOf(true, false).forEach { approve ->
                                Button({
                                    busy = id
                                    scope.launch {
                                        runCatching { api.admin("/api/admin/affiliate/payouts/${java.net.URLEncoder.encode(id, "UTF-8")}/decide", body("approve" to approve, "note" to (notes[id] ?: ""))) }
                                            .onSuccess { toast(if (approve) "Đã đánh dấu đã trả" else "Đã từ chối, hoàn số dư cho học viên") }.onFailure { toast(it.friendly()) }
                                        busy = ""; reload++
                                    }
                                }, enabled = busy != id, colors = ButtonDefaults.buttonColors(containerColor = if (approve) Poko.brand else Poko.muted)) { Text(if (approve) "Đã chuyển khoản" else "Từ chối") }
                            }
                        }
                    } else Text(listOf(vnDateTime(r.str("decidedAt")), r.str("decidedBy"), r.str("note")).filter { it.isNotEmpty() }.joinToString(" · "), color = Poko.muted, fontSize = 12.sp)
                }
            }
        }
        Section("Người giới thiệu có hoa hồng (${top.size})") {
            if (top.isEmpty()) Text("Chưa có ai nhận hoa hồng.", color = Poko.muted)
            top.forEach { a ->
                Text("${a.str("name")} · ${a.str("refCode")}", fontWeight = FontWeight.Bold, fontSize = 13.sp)
                Text("Tổng nhận ${adminVnd(a.int("affEarnedVnd") ?: 0)} · Đã rút ${adminVnd(a.int("affPaidVnd") ?: 0)} · Số dư ${adminVnd(a.int("affBalanceVnd") ?: 0)}", fontSize = 12.sp, modifier = Modifier.padding(bottom = 6.dp))
            }
        }
    }
}

// ── Bảo trì & thử thách ─────────────────────────────────────────────────────

/** "dd/MM/yyyy HH:mm" (VN time) `days` days from today at hour:minute, the defaults of the web's localAt. */
internal fun vnAt(days: Int, hour: Int, minute: Int = 0): String {
    val vn = java.util.TimeZone.getTimeZone("Asia/Ho_Chi_Minh")
    val c = java.util.Calendar.getInstance(vn).apply { add(java.util.Calendar.DAY_OF_YEAR, days); set(java.util.Calendar.HOUR_OF_DAY, hour); set(java.util.Calendar.MINUTE, minute) }
    return java.text.SimpleDateFormat("dd/MM/yyyy HH:mm", java.util.Locale.ROOT).apply { timeZone = vn }.format(c.time)
}

internal val METRICS = listOf(
    listOf("xp", "Đạt số EXP", "EXP", 1000, 100_000), listOf("days", "Số ngày có học", "ngày", 5, 62),
    listOf("streak", "Học liên tiếp", "ngày liên tiếp", 7, 62), listOf("exams", "Số đề thi làm", "đề", 5, 500))
internal val CHALLENGE_FRAMES = listOf("frame_event_sakura" to "🌸 Hoa thử thách", "frame_event_star" to "⭐ Sao thử thách", "frame_event_fire" to "🔥 Lửa thử thách")
/** Web challengeFillVars / maintFillVars (data/challenges.ts, data/maintenance.ts): the numbers an announcement template fills in. */
internal fun modeFillVars(maint: Pair<String, String>?, chal: List<String>?): Map<String, String> {
    val vn = java.util.TimeZone.getTimeZone("Asia/Ho_Chi_Minh")
    fun f(p: String, iso: String, back: Long = 0) = Srs.parseIso(iso)?.let { java.text.SimpleDateFormat(p, java.util.Locale.ROOT).apply { timeZone = vn }.format(java.util.Date(it - back)) } ?: ""
    fun dm(iso: String, back: Long = 0) = f("d/M", iso, back)
    fun dmy(iso: String, back: Long = 0) = f("d/M/yyyy", iso, back)
    maint?.let { (s, e) -> if (Srs.parseIso(s) == null || Srs.parseIso(e) == null) return emptyMap()
        return mapOf("maint_start" to f("HH:mm", s), "maint_end" to if (f("yyyyMMdd", s) == f("yyyyMMdd", e)) f("HH:mm", e) else "${f("HH:mm", e)} ngày ${dm(e)}", "maint_day" to dmy(s)) }
    chal?.let { (metric, goal, s, e, frame) -> if (Srs.parseIso(s) == null || Srs.parseIso(e) == null) return emptyMap()
        return mapOf("event_start" to dm(s), "event_end" to dmy(e, 1), "challenge_goal" to goalText(metric, goal.toIntOrNull() ?: 0),
            "challenge_reward" to "khung avatar \"${CHALLENGE_FRAMES.firstOrNull { it.first == frame }?.second?.substringAfter(' ') ?: frame}\" + huy hiệu thử thách") }
    return emptyMap()
}
internal fun goalText(metric: String, n: Int) = when (metric) { "xp" -> "đạt ${"%,d".format(n).replace(',', '.')} EXP"; "days" -> "học đủ $n ngày"; "streak" -> "học $n ngày liên tiếp"; else -> "làm $n đề thi" }

/** Admin: turn on / schedule maintenance, create / end challenges (MaintenanceChallengeAdminPanel). */
@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun AdminModes(modifier: Modifier) {
    val api = LocalApi.current
    val toast = rememberToast()
    val scope = rememberCoroutineScope()
    var busy by remember { mutableStateOf(false) }
    var reload by remember { mutableIntStateOf(0) }
    var maint by remember { mutableStateOf<JsonObject?>(null) }
    var list by remember { mutableStateOf<List<JsonObject>>(emptyList()) }
    var mStart by remember { mutableStateOf(vnAt(1, 23)) }
    var mEnd by remember { mutableStateOf(vnAt(2, 1)) }
    var mMsg by remember { mutableStateOf("") }
    var mAnnounce by remember { mutableStateOf(true) }
    var mMail by remember { mutableStateOf(true) }
    var cMetric by remember { mutableStateOf("streak") }
    var cGoal by remember { mutableStateOf("7") }
    var cStart by remember { mutableStateOf("") }
    var cEnd by remember { mutableStateOf(vnAt(6, 23, 59)) }
    var cFrame by remember { mutableStateOf(CHALLENGE_FRAMES[0].first) }
    var cEmoji by remember { mutableStateOf("🏆") }
    var cTitle by remember { mutableStateOf("") }
    var cAnnounce by remember { mutableStateOf(true) }
    var cMail by remember { mutableStateOf(true) }
    var sure by remember { mutableStateOf("") }
    LaunchedEffect(reload) {
        runCatching { api.admin("/api/admin/maintenance") }.onSuccess { maint = it }
        runCatching { api.admin("/api/admin/challenges") }.onSuccess { list = it["challenges"].arr().mapNotNull { c -> c.obj() } }
    }
    fun go(key: String, block: suspend () -> Unit) {
        if (sure != key) { sure = key; return }
        sure = ""; busy = true
        scope.launch { runCatching { block() }.onFailure { toast(it.friendly()) }; busy = false; reload++ }
    }
    val state = maint.str("state").ifEmpty { "off" }
    val m = maint?.get("maintenance").obj()
    val badM = (mStart.isNotBlank() && vnToIso(mStart) == null) || vnToIso(mEnd) == null
    val metric = METRICS.first { it[0] == cMetric }
    val goal = (cGoal.toIntOrNull() ?: 0).coerceIn(1, metric[4] as Int)
    val badC = (cStart.isNotBlank() && vnToIso(cStart) == null) || vnToIso(cEnd) == null
    val primary = ButtonDefaults.buttonColors(containerColor = Poko.brand)

    Column(modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Section("🛠️ Chế độ bảo trì · ${when (state) { "active" -> "Đang bảo trì"; "scheduled" -> "Đã hẹn"; else -> "Đang tắt" }}") {
            if (m != null && state != "off") {
                Text("${if (state == "active") "Học viên đang thấy màn hình bảo trì" else "Sẽ bảo trì"} từ ${vnDateTime(m.str("startsAt"))} đến ${vnDateTime(m.str("endsAt"))}${if (m.str("announcementId").isNotEmpty()) " · có bài thông báo đi kèm" else ""}", fontSize = 13.sp)
                Button({ go("stop") { api.admin("/api/admin/maintenance", body("on" to false)); toast("Đã tắt bảo trì ✓") } }, enabled = !busy, colors = primary) {
                    Text(if (sure == "stop") "Bấm lần nữa: app mở lại cho mọi học viên" else if (state == "active") "Tắt bảo trì ngay" else "Huỷ lịch bảo trì")
                }
            }
            Text("Trong giờ bảo trì học viên chỉ thấy màn hình Poko đang bảo trì (có đếm ngược), admin vẫn dùng app bình thường. Hết giờ app tự mở lại.", color = Poko.muted, fontSize = 12.sp)
            OutlinedTextField(mStart, { mStart = it }, label = { Text("Từ (dd/MM/yyyy HH:mm, trống = ngay)") }, singleLine = true, isError = mStart.isNotBlank() && vnToIso(mStart) == null, modifier = Modifier.fillMaxWidth())
            if (mStart.isBlank()) Text("Bỏ trống giờ bắt đầu = bảo trì ngay khi lưu.", color = Poko.brandDeep, fontSize = 12.sp) else TextButton({ mStart = "" }) { Text("Bắt đầu ngay") }
            OutlinedTextField(mEnd, { mEnd = it }, label = { Text("Đến") }, singleLine = true, isError = vnToIso(mEnd) == null, modifier = Modifier.fillMaxWidth())
            OutlinedTextField(mMsg, { mMsg = it.take(200) }, placeholder = { Text("Lời nhắn thêm trên màn hình bảo trì (không bắt buộc)") }, modifier = Modifier.fillMaxWidth())
            Check("Đăng thông báo từ mẫu \"Bảo trì hệ thống\"", mAnnounce) { mAnnounce = it; if (!it) mMail = false }
            Check("Gửi mail cho học viên", mMail, enabled = mAnnounce) { mMail = it }
            Button({
                go("maint") {
                    val r = api.admin("/api/admin/maintenance", body("startsAt" to (vnToIso(mStart) ?: ""), "endsAt" to vnToIso(mEnd), "message" to mMsg.trim(), "announce" to mAnnounce, "mail" to mMail))
                    toast("Đã ${if (r.str("state") == "active") "bật" else "hẹn"} bảo trì ✓${if (r.str("announcementId").isNotEmpty()) " · đã đăng thông báo" else ""}")
                    r.str("warn").takeIf { it.isNotEmpty() }?.let(toast)
                }
            }, enabled = !busy && !badM, colors = primary) {
                Text(if (sure == "maint") "Xác nhận: bảo trì ${if (mStart.isBlank()) "ngay" else "từ $mStart"} đến $mEnd" else if (state == "off") (if (mStart.isBlank()) "Bật bảo trì ngay" else "Hẹn bảo trì") else "Thay lịch bảo trì")
            }
        }
        Section("🏆 Thử thách") {
            if (list.isEmpty()) Text("Chưa có thử thách nào trong 30 ngày qua.", color = Poko.muted)
            list.forEach { c ->
                val st = c.str("state")
                Column(Modifier.padding(vertical = 6.dp)) {
                    Text("${c.str("emoji")} ${c.str("title")} · ${when (st) { "upcoming" -> "Sắp bắt đầu"; "active" -> "Đang chạy"; else -> "Đã kết thúc" }}", fontWeight = FontWeight.Bold, fontSize = 14.sp)
                    Text("${goalText(c.str("metric"), c.int("goal") ?: 0)} · ${vnDateTime(c.str("startsAt"))} → ${vnDateTime(c.str("endsAt"))} · khung \"${CHALLENGE_FRAMES.firstOrNull { it.first == c.str("frame") }?.second ?: c.str("frame")}\" · ${c.int("done") ?: 0} người hoàn thành", color = Poko.muted, fontSize = 12.sp)
                    if (st != "ended") TextButton({
                        go("end:${c.str("id")}") { val r = api.admin("/api/admin/challenges/${java.net.URLEncoder.encode(c.str("id"), "UTF-8")}/end", emptyMap()); toast(if (r.str("result") == "deleted") "Đã huỷ ✓" else "Đã kết thúc ✓") }
                    }) { Text(if (sure == "end:${c.str("id")}") "Bấm lần nữa để xác nhận" else if (st == "upcoming") "Huỷ" else "Kết thúc sớm", color = Poko.brandDeep) }
                }
            }
        }
        Section("Tạo thử thách mới") {
            FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) { METRICS.forEach { mm -> FilterChip(cMetric == mm[0], { cMetric = mm[0] as String; cGoal = mm[3].toString() }, { Text(mm[1] as String) }) } }
            OutlinedTextField(cGoal, { cGoal = it.filter(Char::isDigit) }, label = { Text("Mục tiêu (${metric[2]}, tối đa ${metric[4]})") }, singleLine = true, keyboardOptions = digits, modifier = Modifier.fillMaxWidth())
            OutlinedTextField(cStart, { cStart = it }, label = { Text("Từ (dd/MM/yyyy HH:mm, trống = ngay)") }, singleLine = true, isError = cStart.isNotBlank() && vnToIso(cStart) == null, modifier = Modifier.fillMaxWidth())
            OutlinedTextField(cEnd, { cEnd = it }, label = { Text("Đến") }, singleLine = true, isError = vnToIso(cEnd) == null, modifier = Modifier.fillMaxWidth())
            Text("Thưởng khung (+ huy hiệu thử thách, không cộng EXP)", color = Poko.muted, fontSize = 12.sp)
            FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) { CHALLENGE_FRAMES.forEach { (id, l) -> FilterChip(cFrame == id, { cFrame = id }, { Text(l) }) } }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(cEmoji, { cEmoji = it.take(4) }, label = { Text("Biểu tượng") }, singleLine = true, modifier = Modifier.weight(0.3f))
                OutlinedTextField(cTitle, { cTitle = it.take(60) }, label = { Text("Tên thử thách") }, placeholder = { Text(goalText(cMetric, goal).replaceFirstChar { it.uppercase() }) }, singleLine = true, modifier = Modifier.weight(0.7f))
            }
            Text("EXP chỉ tính phần học được trong lúc thử thách chạy; ngày học và số đề tính theo giờ Việt Nam. Đủ mục tiêu là tự nhận khung + huy hiệu.", color = Poko.muted, fontSize = 12.sp)
            Check("Đăng thông báo từ mẫu \"Sự kiện / thử thách\"", cAnnounce) { cAnnounce = it; if (!it) cMail = false }
            Check("Gửi mail cho học viên", cMail, enabled = cAnnounce) { cMail = it }
            Button({
                go("chal") {
                    val r = api.admin("/api/admin/challenges", body("title" to cTitle.trim(), "emoji" to cEmoji, "metric" to cMetric, "goal" to goal, "startsAt" to (vnToIso(cStart) ?: ""),
                        "endsAt" to vnToIso(cEnd), "frame" to cFrame, "announce" to cAnnounce, "mail" to cMail))
                    toast("Đã tạo thử thách ✓${if (r["challenge"].obj().str("announcementId").isNotEmpty()) " · đã đăng thông báo" else ""}")
                    r.str("warn").takeIf { it.isNotEmpty() }?.let(toast)
                    cTitle = ""; cStart = ""
                }
            }, enabled = !busy && !badC, colors = primary) { Text(if (sure == "chal") "Xác nhận: ${goalText(cMetric, goal)} đến $cEnd" else "Tạo thử thách") }
        }
    }
}

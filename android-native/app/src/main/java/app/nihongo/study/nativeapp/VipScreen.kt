package app.nihongo.study.nativeapp

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.widget.Toast
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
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
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil3.compose.AsyncImage
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.doubleOrNull
import java.text.NumberFormat
import java.util.Locale

private const val LIFETIME = "9999-12-31T00:00:00.000Z"
internal fun vnd(n: Int) = NumberFormat.getInstance(Locale("vi", "VN")).format(n) + " ₫"
/** web data/vip.ts validVipAmount (TOPUP_MAX_VND 10.000.000). */
internal fun validVipAmount(amountVnd: Int, priceVnd: Int) = amountVnd % 1000 == 0 && amountVnd >= priceVnd && amountVnd <= 10_000_000

private fun yen(n: Int) = "¥" + NumberFormat.getInstance(Locale.JAPAN).format(n)

/** Web's salePlan: percent off, rounded to a thousand đồng, while the sale lasts. */
internal fun salePrice(priceVnd: Int, sale: JsonObject?, now: Long = System.currentTimeMillis()): Int {
    val pct = sale.int("percent") ?: return priceVnd
    val until = Srs.parseIso(sale.str("until")) ?: return priceVnd
    return if (pct in 1..99 && until > now) Math.round(priceVnd * (100 - pct) / 100.0 / 1000).toInt() * 1000 else priceVnd
}

/** Web's bestPlan without a coupon: the cheaper of the sale and the referral discount (first VIP purchase of a referred user). */
internal fun bestPrice(priceVnd: Int, sale: JsonObject?, referralPercent: Int, now: Long = System.currentTimeMillis()): Int {
    val onSale = salePrice(priceVnd, sale, now)
    if (referralPercent <= 0) return onSale
    val ref = minOf(priceVnd, maxOf(10_000, Math.round(priceVnd * (100 - referralPercent) / 100.0 / 1000).toInt() * 1000))
    return minOf(onSale, ref)
}

/** Nâng cấp VIP and Nạp tiền: buy with the wallet, or pay by bank transfer (VietQR); the server sets every price. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun VipScreen(modifier: Modifier, part: String = "all") {
    val vipPart = part != "topup"; val topupPart = part != "vip"
    val api = LocalApi.current
    val profile = LocalProfile.current
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val config = rememberData("/api/billing/config") { e: JsonElement -> e.obj() }
    var topups by remember { mutableStateOf<List<JsonObject>>(emptyList()) }
    var shown by remember { mutableStateOf<String?>(null) }
    var couponInput by remember { mutableStateOf("") }
    var coupon by remember { mutableStateOf<JsonObject?>(null) }
    var busy by remember { mutableStateOf("") }
    var refPct by remember { mutableIntStateOf(0) }
    // Wallet purchases spend money at once: the first tap asks, the second buys.
    var confirm by remember { mutableStateOf<String?>(null) }
    val toast = { m: String -> Toast.makeText(context, m, Toast.LENGTH_LONG).show() }
    suspend fun post(path: String, body: JsonObject): JsonObject? = runCatching { Json.parseToJsonElement(api.post(path, body.toString())).obj() }
        .getOrElse { toast(it.message?.takeIf { m -> !m.startsWith("HTTP") } ?: "Lỗi kết nối, thử lại sau."); null }
            // success:false is a failure: show it and return null so callers don't also report success.
            ?.takeIf { (it["success"] as? JsonPrimitive)?.booleanOrNull != false || run { toast(it.str("error").ifEmpty { "Không thực hiện được." }); false } }
            ?.takeIf { (it["success"] as? JsonPrimitive)?.booleanOrNull != false }

    suspend fun loadTopups() {
        val r = runCatching { Json.parseToJsonElement(api.get("/api/billing/topups")).obj() }.getOrNull() ?: return
        val next = r["topups"].arr().mapNotNull { it.obj() }
        val before = topups.associate { it.str("id") to it.str("status") }
        next.filter { before[it.str("id")] == "pending" && it.str("status") == "approved" }.forEach {
            toast(if ((it["vipActivated"] as? JsonPrimitive)?.booleanOrNull == true) "Đã kích hoạt VIP ${it.str("planLabel")} 👑" else "Đã cộng tiền vào ví 🎉")
            profile.refresh()
        }
        topups = next
    }
    LaunchedEffect(Unit) { loadTopups() }
    LaunchedEffect(profile.user.str("isVip")) {
        refPct = runCatching { Json.parseToJsonElement(api.get("/api/affiliate/discount")).obj().int("percent") }.getOrNull() ?: 0
    }
    // While a transfer waits for approval, ask again every 5 seconds (only while this screen is open).
    val waiting = topups.any { it.str("status") == "pending" }
    LaunchedEffect(waiting) { while (waiting) { delay(5_000); loadTopups() } }

    fun create(body: Map<String, JsonElement>) = scope.launch {
        busy = "topup"
        post("/api/billing/topup", JsonObject(body))?.get("topup").obj()?.let { shown = it.str("id") }
        loadTopups(); busy = ""
    }

    val u = profile.user
    val active = u.str("isVip") == "true" && u.str("vipUntil").let { it.isEmpty() || (Srs.parseIso(it) ?: 0L) > System.currentTimeMillis() }
    val sale = config?.get("sale").obj()
    val rate = (config?.get("rate") as? JsonPrimitive)?.doubleOrNull ?: 170.0
    val box = topups.firstOrNull { it.str("id") == shown } ?: topups.firstOrNull { it.str("status") == "pending" }
    Column(modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Card {
            Text("Số dư ví", color = Poko.muted, fontSize = 12.sp)
            Text(Money.format(profile.coins), fontSize = 24.sp, fontWeight = FontWeight.ExtraBold)
            Text(if (active) "👑 VIP " + if (u.str("vipUntil") == LIFETIME) "trọn đời" else u.str("vipUntil").take(10).split("-").reversed().joinToString("/").let { if (it.isEmpty()) "" else "đến $it" }
                else "Tài khoản thường", color = if (active) Poko.accent else Poko.muted, fontWeight = FontWeight.Bold)
        }
        if (vipPart) Card {
            Text("Mã giảm giá / quà tặng", fontWeight = FontWeight.Bold)
            if (coupon != null) Row(verticalAlignment = Alignment.CenterVertically) {
                Text("${coupon.str("code")} · ${coupon?.get("coupon").obj().str("text")}", modifier = Modifier.weight(1f))
                TextButton({ coupon = null; couponInput = "" }) { Text("Bỏ mã") }
            } else Row(verticalAlignment = Alignment.CenterVertically) {
                OutlinedTextField(couponInput, { couponInput = it.uppercase().filterNot(Char::isWhitespace).take(24) }, singleLine = true,
                    placeholder = { Text("Nhập mã") }, modifier = Modifier.weight(1f), shape = RoundedCornerShape(12.dp))
                Button({
                    val code = couponInput
                    scope.launch {
                        busy = "coupon"
                        val r = runCatching { Json.parseToJsonElement(api.get("/api/billing/coupon?code=" + java.net.URLEncoder.encode(code, "UTF-8"))).obj() }
                            .getOrElse { toast(it.message ?: "Mã không hợp lệ."); null }
                        when {
                            r == null -> {}
                            (r["success"] as? JsonPrimitive)?.booleanOrNull != true -> toast(r.str("error").ifEmpty { "Mã không hợp lệ." })
                            r["coupon"].obj().str("kind") == "gift" -> post("/api/billing/coupon/redeem", JsonObject(mapOf("code" to JsonPrimitive(code))))?.let {
                                toast("Đã nhận quà: ${it.str("text")} 🎁"); couponInput = ""; profile.refresh()
                            }
                            else -> { coupon = JsonObject(r + ("code" to JsonPrimitive(code))); toast("Đã áp dụng mã $code") }
                        }
                        busy = ""
                    }
                }, enabled = busy.isEmpty() && couponInput.isNotBlank(), colors = ButtonDefaults.buttonColors(containerColor = Poko.brand),
                    modifier = Modifier.padding(start = 8.dp)) { Text("Áp dụng") }
            }
        }
        if (vipPart) {
        Text("Gói VIP", fontWeight = FontWeight.ExtraBold, fontSize = 18.sp)
        if (sale != null && salePrice(100_000, sale) < 100_000) Text("Đang giảm ${sale.int("percent")}% mọi gói", color = Poko.brandDeep, fontWeight = FontWeight.Bold)
        if (refPct > 0 && coupon == null) Text("Bạn được bạn bè giới thiệu: giảm $refPct% lần mua VIP đầu", color = Poko.brandDeep, fontSize = 13.sp)
        Text("AI không giới hạn · Đề thi JLPT · Kaiwa AI · Shadowing · Luyện dịch, Nghe chép, Kính ngữ không giới hạn", color = Poko.muted, fontSize = 13.sp)
        config?.get("plans").arr().mapNotNull { it.obj() }.forEach { p ->
            val id = p.str("id"); val list = p.int("priceVnd") ?: 0
            val fromCoupon = coupon?.get("prices").obj()?.get(id).obj()
            val price = fromCoupon?.int("priceVnd") ?: bestPrice(list, sale, refPct)
            val useCoupon = fromCoupon?.str("source") == "coupon"
            val owned = id == "lifetime" && u.str("vipUntil") == LIFETIME
            Card {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text("VIP ${p.str("label")}", fontWeight = FontWeight.Bold, fontSize = 16.sp, modifier = Modifier.weight(1f))
                    if (price < list) Text(vnd(list) + "  ", color = Poko.muted, fontSize = 12.sp,
                        style = androidx.compose.ui.text.TextStyle(textDecoration = androidx.compose.ui.text.style.TextDecoration.LineThrough))
                    Text(vnd(price), fontWeight = FontWeight.ExtraBold, color = Poko.brandDeep)
                }
                // Same rule as the web: the wallet may be up to 3% short because of the exchange rate.
                val canAfford = profile.coins >= Math.floor(Math.round(price / rate) * 0.97)
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.padding(top = 6.dp)) {
                    Button({
                        if (confirm != id) { confirm = id; return@Button }
                        confirm = null
                        scope.launch {
                            busy = id
                            post("/api/billing/buy-vip", JsonObject(buildMap { put("plan", JsonPrimitive(id)); if (useCoupon) put("coupon", JsonPrimitive(coupon.str("code"))) }))?.let {
                                toast("Đã kích hoạt VIP ${p.str("label")} 👑"); coupon = null; couponInput = ""; profile.refresh()
                            }
                            busy = ""
                        }
                    }, enabled = busy.isEmpty() && canAfford && !owned, colors = ButtonDefaults.buttonColors(containerColor = Poko.brand)) {
                        Text(if (confirm == id) "Bấm lần nữa để mua bằng ví" else "Mua bằng ví")
                    }
                    OutlinedButton({
                        create(buildMap { put("purpose", JsonPrimitive("vip")); put("plan", JsonPrimitive(id)); if (useCoupon) put("coupon", JsonPrimitive(coupon.str("code"))) })
                    }, enabled = busy.isEmpty() && !owned) { Text("Chuyển khoản") }
                }
            }
        }
        }
        if (topupPart) {
        Text("Nạp Yên", fontWeight = FontWeight.ExtraBold, fontSize = 18.sp)
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            config?.get("yenPacks").arr().mapNotNull { it.obj() }.forEach { pack ->
                OutlinedButton({ create(mapOf("purpose" to JsonPrimitive("yen"), "yen" to JsonPrimitive(pack.int("yen") ?: 0))) }, enabled = busy.isEmpty()) {
                    Text("${yen(pack.int("yen") ?: 0)}${pack.int("bonus")?.takeIf { it > 0 }?.let { " +${yen(it)}" }.orEmpty()} · ${vnd(pack.int("priceVnd") ?: 0)}")
                }
            }
        }
        }
        // Web TopupPage: a pending VIP code can carry more than the plan price; the rest goes to the Yên wallet.
        if (box != null && box.str("purpose") == "vip" && box.str("status") == "pending") {
            val min = box.int("planPriceVnd") ?: 0
            var amountText by remember(box.str("id")) { mutableStateOf((box.int("amountVnd") ?: min).toString()) }
            val amount = amountText.toIntOrNull() ?: 0
            val ok = validVipAmount(amount, min)
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(amountText, { t -> amountText = t.filter { it.isDigit() }.take(9) }, label = { Text("Số tiền chuyển") }, singleLine = true,
                    keyboardOptions = androidx.compose.foundation.text.KeyboardOptions(keyboardType = androidx.compose.ui.text.input.KeyboardType.Number), modifier = Modifier.weight(1f))
                if (ok && amount != box.int("amountVnd")) Button({
                    scope.launch {
                        busy = "vip"
                        post("/api/billing/topups/${box.str("id")}/cancel", JsonObject(emptyMap()))
                        create(buildMap { put("purpose", JsonPrimitive("vip")); put("plan", JsonPrimitive(box.str("plan"))); put("amountVnd", JsonPrimitive(amount))
                            box.str("couponCode").ifEmpty { null }?.let { put("coupon", JsonPrimitive(it)) } })
                    }
                }, enabled = busy.isEmpty(), colors = ButtonDefaults.buttonColors(containerColor = Poko.brand)) { Text("Cập nhật mã QR") }
            }
            Text((if (box.str("couponCode").isNotEmpty() && ok) "Đã áp mã ${box.str("couponCode")}. " else "") + when {
                !ok -> "Tối thiểu ${vnd(min)} (giá gói), chẵn nghìn."
                amount > min -> "Giá gói ${vnd(min)}. Phần dư ${vnd(amount - min)} vào ví Yên."
                else -> "Giá gói ${vnd(min)}. Muốn nạp thêm vào ví Yên thì tăng số tiền."
            }, fontSize = 12.sp, color = if (ok) Poko.muted else Color(0xFFE11D48))
        }
        box?.let { PaymentBox(it, config?.get("bank").obj(), onCancel = {
            scope.launch { post("/api/billing/topups/${it.str("id")}/cancel", JsonObject(emptyMap()))?.let { toast("Đã huỷ mã chuyển khoản") }; shown = null; loadTopups() }
        }) }
        if (topups.isNotEmpty()) Section("Lịch sử nạp (${topups.size})") {
            topups.forEach { t ->
                val status = when (t.str("status")) { "approved" -> "Đã cộng"; "rejected" -> "Từ chối"; "cancelled" -> "Đã huỷ"; else -> "Chờ duyệt" }
                Text("${t.str("createdAt").take(10)} · ${t.str("code")} · ${if (t.str("purpose") == "vip") "VIP ${t.str("planLabel")}" else yen(t.int("yen") ?: 0)} · ${vnd(t.int("amountVnd") ?: 0)} · $status",
                    fontSize = 12.sp, modifier = Modifier.padding(vertical = 3.dp))
            }
        }
    }
}

/** Transfer details: VietQR image, each line copyable, status that updates by itself. */
@Composable
internal fun PaymentBox(t: JsonObject, bank: JsonObject?, onCancel: () -> Unit) {
    val context = LocalContext.current
    val copy = { label: String, v: String ->
        (context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager).setPrimaryClip(ClipData.newPlainText(label, v))
        Toast.makeText(context, "Đã chép ${label.lowercase()}", Toast.LENGTH_SHORT).show()
    }
    Section("Chuyển khoản") {
        if (bank == null) { Text("Admin chưa cài tài khoản nhận tiền.", color = Poko.error); return@Section }
        if (t.str("status") == "approved") {
            Text(if ((t["vipActivated"] as? JsonPrimitive)?.booleanOrNull == true) "✓ Đã kích hoạt VIP ${t.str("planLabel")} 👑" else "✓ Đã cộng tiền vào ví 🎉",
                color = Poko.success, fontWeight = FontWeight.Bold)
            return@Section
        }
        if (t.str("status") != "pending") { Text("Mã ${t.str("code")}: ${t.str("status")}", color = Poko.muted); return@Section }
        Text("⏳ Đang chờ xác nhận chuyển khoản. Màn hình tự cập nhật.", color = Poko.accent, fontSize = 13.sp, fontWeight = FontWeight.Bold)
        if (t.str("qr").isNotEmpty()) AsyncImage(t.str("qr"), "Mã VietQR chuyển khoản",
            modifier = Modifier.padding(vertical = 8.dp).size(220.dp).background(Color.White, RoundedCornerShape(12.dp)))
        listOf("Số tài khoản" to bank.str("account"), "Chủ tài khoản" to bank.str("accountName"), "Số tiền" to (t.int("amountVnd") ?: 0).toString(), "Nội dung" to t.str("code"))
            .filter { it.second.isNotEmpty() }.forEach { (label, v) ->
                // Label above the value: side by side, a code like NH1A2B3C broke over two lines on narrow screens.
                Row(verticalAlignment = Alignment.CenterVertically) {
                    androidx.compose.foundation.layout.Column(Modifier.weight(1f)) {
                        Text(label, color = Poko.muted, fontSize = 12.sp)
                        Text(if (label == "Số tiền") vnd(v.toInt()) else v, fontWeight = FontWeight.Bold, color = if (label == "Nội dung") Poko.brandDeep else Poko.ink)
                    }
                    TextButton({ copy(label, v) }) { Text("Chép", fontSize = 12.sp) }
                }
            }
        Text("Quét QR bằng app ngân hàng hoặc chép từng dòng. Ghi đúng nội dung để được cộng nhanh.", color = Poko.muted, fontSize = 11.sp)
        TextButton(onCancel) { Text("Huỷ mã này", color = Poko.error) }
    }
}

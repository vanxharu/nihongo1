package app.nihongo.study.nativeapp

import android.content.ClipData
import androidx.compose.foundation.layout.wrapContentHeight
import android.content.ClipboardManager
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.MediaStore
import android.widget.Toast
import androidx.compose.foundation.background
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.draw.alpha
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDecoration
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
import androidx.compose.ui.graphics.asImageBitmap
import kotlinx.coroutines.delay
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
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
    // Web TopupPage: tapping a pack only selects it; the code (and the admin's Telegram) waits for "Tạo mã QR".
    var selVip by remember { mutableStateOf<String?>(null) }
    var selYen by remember { mutableStateOf<Int?>(null) }
    var couponInput by remember { mutableStateOf("") }
    var coupon by remember { mutableStateOf<JsonObject?>(null) }
    var busy by remember { mutableStateOf("") }
    var refPct by remember { mutableIntStateOf(0) }
    // Wallet purchases spend money at once: the first tap asks, the second buys.
    val vipCount = rememberData("/api/activity/feed") { e: JsonElement -> e.obj()?.takeIf { it.str("showVipCount") == "true" }?.int("vipCount")?.takeIf { it > 0 } }
    var confirm by remember { mutableStateOf<String?>(null) }
    val toast = { m: String -> Toast.makeText(context, m, Toast.LENGTH_LONG).show() }
    suspend fun post(path: String, body: JsonObject): JsonObject? = runCatching { Json.parseToJsonElement(api.post(path, body.toString())).obj() }
        .getOrElse { toast(it.message?.takeIf { m -> !m.startsWith("HTTP") } ?: "Lỗi kết nối, thử lại sau."); null }
            // success:false is a failure: show it and return null so callers don't also report success.
            ?.takeIf { (it["success"] as? JsonPrimitive)?.booleanOrNull != false || run { toast(it.str("error").ifEmpty { "Không thực hiện được." }); false } }
            ?.takeIf { (it["success"] as? JsonPrimitive)?.booleanOrNull != false }

    // web applyCoupon: quiet (from a /nang-cap?ma= link) shows no error and never redeems a gift by itself.
    fun applyCoupon(raw: String, quiet: Boolean) {
        val code = raw.filterNot(Char::isWhitespace).uppercase()
        if (code.isEmpty()) return
        scope.launch {
            busy = "coupon"
            val r = runCatching { Json.parseToJsonElement(api.get("/api/billing/coupon?code=" + java.net.URLEncoder.encode(code, "UTF-8"))).obj() }
                .getOrElse { if (!quiet) toast(it.message ?: "Mã không hợp lệ."); null }
            when {
                r == null -> {}
                (r["success"] as? JsonPrimitive)?.booleanOrNull != true -> if (!quiet) toast(r.str("error").ifEmpty { "Mã không hợp lệ." })
                r["coupon"].obj().str("kind") == "gift" -> if (!quiet) post("/api/billing/coupon/redeem", JsonObject(mapOf("code" to JsonPrimitive(code))))?.let {
                    toast("Đã nhận quà: ${it.str("text")} 🎁"); couponInput = ""; profile.refresh()
                }
                else -> { coupon = JsonObject(r + ("code" to JsonPrimitive(code))); if (!quiet) toast("Đã áp dụng mã $code") }
            }
            busy = ""
        }
    }
    LaunchedEffect(deepLink.value) { takeDeep("/nang-cap")?.let { queryParam(it, "ma") }?.let { couponInput = it.uppercase().take(24); applyCoupon(it, true) } }

    suspend fun loadTopups() {
        val r = runCatching { Json.parseToJsonElement(api.get("/api/billing/topups")).obj() }.getOrNull() ?: return
        val next = r["topups"].arr().mapNotNull { it.obj() }
        val before = topups.associate { it.str("id") to it.str("status") }
        next.filter { before[it.str("id")] == "pending" && it.str("status") == "rejected" }.forEach { toast("Mã ${it.str("code")} chưa được duyệt. Kiểm tra mail để biết thêm.") }
        next.filter { before[it.str("id")] == "pending" && it.str("status") == "approved" }.forEach {
            toast(if ((it["vipActivated"] as? JsonPrimitive)?.booleanOrNull == true) "Đã kích hoạt VIP ${it.str("planLabel")} 👑" else "Đã cộng tiền vào ví (${purposeText(it)}) 🎉")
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

    suspend fun createTopup(body: Map<String, JsonElement>): JsonObject? {
        val r = runCatching { Json.parseToJsonElement(api.post("/api/billing/topup", JsonObject(body).toString())).obj() }.getOrNull()
        val t = r?.takeIf { (it["success"] as? JsonPrimitive)?.booleanOrNull == true }?.get("topup").obj()
        if (t == null) toast(r?.str("error")?.ifEmpty { null } ?: "Không tạo được mã.")
        t?.let { shown = it.str("id") }
        loadTopups(); return t
    }
    fun create(body: Map<String, JsonElement>) = scope.launch { busy = "vip"; createTopup(body); busy = "" }
    val pendingVip = topups.firstOrNull { it.str("purpose") == "vip" && it.str("status") == "pending" }
    val vipTopup = topups.firstOrNull { it.str("id") == shown && it.str("purpose") == "vip" } ?: pendingVip
    val yenTopup = topups.firstOrNull { it.str("id") == shown && it.str("purpose") != "vip" } ?: topups.firstOrNull { it.str("purpose") != "vip" && it.str("status") == "pending" }
    val vipSel = selVip ?: vipTopup?.takeIf { it.str("status") == "pending" }?.str("plan")
    val yenSel = selYen ?: yenTopup?.takeIf { it.str("status") == "pending" }?.int("yen")
    val vipNeedsCode = vipSel != null && !(vipTopup?.str("status") == "pending" && vipTopup.str("plan") == vipSel)
    val yenNeedsCode = yenSel != null && !(yenTopup?.str("status") == "pending" && yenTopup.int("yen") == yenSel)
    var mode by remember { mutableStateOf("yen") }
    // Web: coming back while a VIP code waits opens the VIP part.
    LaunchedEffect(pendingVip?.str("id")) { if (pendingVip != null) mode = "vip" }
    /** Web makeVipCode: a different plan or amount cancels the old VIP code first; the server prices the plan. */
    fun makeVipCode(plan: String, amountVnd: Int?) = scope.launch {
        busy = "vip"; selVip = plan
        val p = pendingVip
        if (p != null && (p.str("plan") != plan || p.int("amountVnd") != (amountVnd ?: p.int("planPriceVnd"))))
            runCatching { api.post("/api/billing/topups/${p.str("id")}/cancel", "{}") }
        createTopup(buildMap {
            put("purpose", JsonPrimitive("vip")); put("plan", JsonPrimitive(plan)); amountVnd?.let { put("amountVnd", JsonPrimitive(it)) }
            p?.takeIf { it.str("plan") == plan }?.str("couponCode")?.ifEmpty { null }?.let { put("coupon", JsonPrimitive(it)) }
        })
        busy = ""
    }
    fun cancel(t: JsonObject) = scope.launch { post("/api/billing/topups/${t.str("id")}/cancel", JsonObject(emptyMap()))?.let { toast("Đã huỷ mã chuyển khoản") }; shown = null; loadTopups() }
    val go = LocalGo.current

    val u = profile.user
    val active = u.str("isVip") == "true" && u.str("vipUntil").let { it.isEmpty() || (Srs.parseIso(it) ?: 0L) > System.currentTimeMillis() }
    // No end date = VIP an admin gave before there were dates: it never ends, and buying a plan would shorten it.
    val lifetime = active && u.str("vipUntil").let { it.isEmpty() || it == LIFETIME }
    val sale = config?.get("sale").obj()
    val rate = (config?.get("rate") as? JsonPrimitive)?.doubleOrNull ?: 170.0
    Column(modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Card {
            Text("Số dư ví", color = Poko.muted, fontSize = 12.sp)
            Text(Money.format(profile.coins), fontSize = 24.sp, fontWeight = FontWeight.ExtraBold)
            Text(if (active) "👑 VIP " + if (lifetime) "trọn đời" else "đến " + u.str("vipUntil").take(10).split("-").reversed().joinToString("/")
                else "Tài khoản thường", color = if (active) Poko.accent else Poko.muted, fontWeight = FontWeight.Bold)
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.padding(top = 8.dp)) {
                val links = if (vipPart) listOf("Nạp tiền" to "/nap-tien", "🤝 Giới thiệu bạn bè" to "/gioi-thieu") else listOf("🛍 Cửa hàng" to "/shop", "👑 Quyền lợi VIP" to "/nang-cap")
                links.forEach { (label, path) ->
                    Text(label, fontWeight = FontWeight.Bold, fontSize = 14.sp, color = if (vipPart) Poko.ink else if (path == "/shop") Poko.brand else Color(0xFFD97706),
                        modifier = Modifier.clip(RoundedCornerShape(12.dp)).background(if (vipPart) Poko.soft else Color.Transparent).clickable { go(path) }.padding(horizontal = 12.dp, vertical = 6.dp))
                }
            }
        }
        if (vipPart) Card {
            Text("Mã giảm giá / quà tặng", fontWeight = FontWeight.Bold)
            if (coupon != null) Row(verticalAlignment = Alignment.CenterVertically) {
                Text("${coupon.str("code")} · ${coupon?.get("coupon").obj().str("text")}", modifier = Modifier.weight(1f))
                Text("Bỏ mã", color = Poko.brand, fontSize = 13.sp, fontWeight = FontWeight.Bold, modifier = Modifier.clickable { coupon = null; couponInput = "" }.padding(8.dp))
            } else Row(verticalAlignment = Alignment.CenterVertically) {
                WebField(couponInput, { couponInput = it.uppercase().filterNot(Char::isWhitespace).take(24) }, "Nhập mã", Modifier.weight(1f), fontSize = 14)
                WebButton("Áp dụng", Modifier.padding(start = 8.dp), enabled = busy.isEmpty() && couponInput.isNotBlank()) { applyCoupon(couponInput, false) }
            }
        }
        if (vipPart) {
        Text("👑 Gói VIP", fontWeight = FontWeight.ExtraBold, fontSize = 16.sp)
        if (vipCount != null) Text("👥 Đã có ${NumberFormat.getInstance(Locale("vi", "VN")).format(vipCount)} học viên nâng cấp VIP", color = Color(0xFFD97706), fontWeight = FontWeight.Bold, fontSize = 14.sp)
        val plans = config?.get("plans").arr().mapNotNull { it.obj() }
        if (plans.isNotEmpty()) {
            val priceOf = { p: JsonObject ->
                coupon?.get("prices").obj()?.get(p.str("id")).obj()?.int("priceVnd") ?: bestPrice(p.int("priceVnd") ?: 0, sale, refPct)
            }
            val couponPlan = coupon?.get("prices").obj()?.values?.any { it.obj()?.str("source") == "coupon" } == true
            VipPricing(plans, priceOf, busy.isNotEmpty(), active, lifetime,
                couponNote = when {
                    coupon != null -> if (couponPlan) "Mã ${coupon.str("code")}: ${coupon?.get("coupon").obj().str("text")}" else "Mã ${coupon.str("code")} không rẻ hơn giá hiện tại nên chưa áp dụng"
                    refPct > 0 -> "Bạn được bạn bè giới thiệu: giảm $refPct% lần mua VIP đầu"
                    else -> null
                },
                saleNote = sale?.takeIf { salePrice(100_000, it) < 100_000 }?.let { "⏰ Giảm ${it.int("percent")}% mọi gói VIP, đến ${it.str("until").take(10).split("-").reversed().joinToString("/")}" },
                // Same rule as the web: the wallet may be up to 3% short because of the exchange rate.
                canAfford = { p -> profile.coins >= Math.floor(Math.round(priceOf(p) / rate) * 0.97) },
                confirmId = confirm,
                onBuy = { p ->
                    val id = p.str("id")
                    if (confirm != id) confirm = id else {
                        confirm = null
                        val useCoupon = coupon?.get("prices").obj()?.get(id).obj()?.str("source") == "coupon"
                        scope.launch {
                            busy = id
                            post("/api/billing/buy-vip", JsonObject(buildMap { put("plan", JsonPrimitive(id)); if (useCoupon) put("coupon", JsonPrimitive(coupon.str("code"))) }))?.let {
                                toast("Đã kích hoạt VIP ${p.str("label")} 👑"); coupon = null; couponInput = ""; profile.refresh()
                            }
                            busy = ""
                        }
                    }
                },
                onPay = { p ->
                    val id = p.str("id")
                    val useCoupon = coupon?.get("prices").obj()?.get(id).obj()?.str("source") == "coupon"
                    create(buildMap { put("purpose", JsonPrimitive("vip")); put("plan", JsonPrimitive(id)); if (useCoupon) put("coupon", JsonPrimitive(coupon.str("code"))) })
                })
        }
        }
        if (topupPart) {
            Row(Modifier.fillMaxWidth().background(Poko.card, RoundedCornerShape(12.dp)).border(1.dp, Poko.line, RoundedCornerShape(12.dp)).padding(4.dp).a11y("Mục đích nạp"),
                horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                listOf("vip" to "👑 Nạp để nâng VIP", "yen" to "¥ Nạp Yên").forEach { (id, label) ->
                    val on = mode == id
                    Text(label, color = if (on) Poko.onBrand else Poko.muted, fontWeight = FontWeight.Black, fontSize = 14.sp, textAlign = TextAlign.Center,
                        modifier = Modifier.weight(1f).clip(RoundedCornerShape(8.dp)).background(if (on) Poko.brand else Color.Transparent)
                            .selectable(on, role = Role.Tab) { mode = id }.padding(horizontal = 12.dp, vertical = 8.dp))
                }
            }
            if (config != null && config["bank"].obj() == null) Text("Admin chưa cài tài khoản nhận tiền.", color = Color(0xFFF43F5E), fontSize = 12.sp)
            val noBank = config?.get("bank").obj() == null
            if (mode == "vip") Section("Nạp để nâng VIP") {
                Text(buildAnnotatedString {
                    append("Chọn gói, bấm Tạo mã QR rồi chuyển khoản đúng mã bên dưới. Admin xác nhận xong gói VIP "); withStyle(SpanStyle(fontWeight = FontWeight.Bold)) { append("tự kích hoạt") }
                    append(", không cần bấm mua lại. Chuyển nhiều hơn giá gói thì phần dư vào ví Yên.")
                }, color = Poko.muted, fontSize = 12.sp)
                if (lifetime) Text("Bạn đã có VIP trọn đời 👑", color = Color(0xFFD97706), fontWeight = FontWeight.Bold, fontSize = 14.sp)
                else Grid(config?.get("plans").arr().mapNotNull { it.obj() }) { p ->
                    val on = vipSel == p.str("id"); val coded = on && !vipNeedsCode
                    val list = p.int("priceVnd") ?: 0; val pr = salePrice(list, sale)
                    PackTile(on, busy.isEmpty() && !noBank, { selVip = p.str("id"); shown = null }) {
                        Text("VIP ${p.str("label")}", fontWeight = FontWeight.Black, fontSize = 14.sp)
                        if (pr < list) Text(vnd(list), color = Poko.muted, fontSize = 11.sp, textDecoration = TextDecoration.LineThrough)
                        Text(vnd(if (coded) vipTopup?.int("planPriceVnd") ?: pr else pr), fontWeight = FontWeight.Bold, fontSize = 14.sp)
                    }
                }
                if (vipNeedsCode && !lifetime) CreateCode(pendingVip, busy.isEmpty() && !noBank) { makeVipCode(vipSel!!, null) }
                if (busy == "vip") Text("Đang tạo mã…", color = Poko.muted, fontSize = 12.sp)
                if (vipTopup != null && vipTopup.str("status") == "pending" && !vipNeedsCode) AmountEditor(vipTopup, busy.isEmpty()) { amount -> makeVipCode(vipTopup.str("plan"), amount) }
                if (vipTopup != null && vipTopup.str("status") in setOf("pending", "approved") && !vipNeedsCode) PaymentBox(vipTopup, config?.get("bank").obj(), onCancel = { cancel(vipTopup) })
            } else Section("Nạp Yên") {
                Text(buildAnnotatedString {
                    append("Yên trong ví dùng để mua "); withStyle(SpanStyle(fontWeight = FontWeight.Bold)) { append("đóng băng chuỗi") }; append(", ")
                    withStyle(SpanStyle(fontWeight = FontWeight.Bold)) { append("gợi ý") }; append(" khi làm bài và ")
                    withStyle(SpanStyle(fontWeight = FontWeight.Bold)) { append("đồ trang trí") }; append(" (khung, hiệu ứng) trong cửa hàng, hoặc mua VIP bằng số dư. Gói lớn được tặng thêm Yên.")
                }, color = Poko.muted, fontSize = 12.sp)
                val packs = config?.get("yenPacks").arr().mapNotNull { it.obj() }
                Grid(packs) { pack ->
                    val y = pack.int("yen") ?: 0; val bonus = pack.int("bonus") ?: 0
                    val on = yenSel == y
                    Box {
                        PackTile(on, busy.isEmpty() && !noBank, { selYen = y; shown = null }, dim = busy.isNotEmpty() && busy != "yen$y") {
                            Text(yen(y), fontWeight = FontWeight.Black, fontSize = 18.sp)
                            Text(if (bonus > 0) "Tặng ${yen(bonus)}" else " ", color = Poko.success, fontWeight = FontWeight.Bold, fontSize = 11.sp)
                            Text(vnd(pack.int("priceVnd") ?: 0), fontWeight = FontWeight.Bold, fontSize = 14.sp, modifier = Modifier.padding(top = 4.dp))
                            if (busy == "yen$y") Text("Đang tạo mã…", color = Poko.muted, fontSize = 11.sp)
                        }
                        if (bonus > 0 && y > 0) Text("+${Math.round(bonus * 100.0 / y)}%", color = Color(0xFF92400E), fontWeight = FontWeight.Black, fontSize = 10.sp,
                            modifier = Modifier.align(Alignment.TopEnd).offset(x = (-8).dp, y = (-8).dp).background(Color(0xFFFEF3C7), RoundedCornerShape(50)).padding(horizontal = 6.dp, vertical = 2.dp))
                    }
                }
                if (config != null && packs.isEmpty()) Text("Chưa tải được bảng giá, thử tải lại trang.", color = Poko.muted, fontSize = 12.sp)
                Text("Giá tiền Việt theo tỉ giá Yên hôm nay. Chọn gói rồi bấm Tạo mã QR để có mã chuyển khoản.", color = Poko.muted, fontSize = 11.sp)
                if (yenNeedsCode) CreateCode(yenTopup?.takeIf { it.str("status") == "pending" }, busy.isEmpty() && !noBank) {
                    val y = yenSel!!
                    scope.launch {
                        busy = "yen$y"
                        if (yenTopup?.str("status") == "pending") post("/api/billing/topups/${yenTopup.str("id")}/cancel", JsonObject(emptyMap()))
                        createTopup(mapOf("purpose" to JsonPrimitive("yen"), "yen" to JsonPrimitive(y)))
                        busy = ""
                    }
                }
                if (yenTopup != null && yenTopup.str("status") in setOf("pending", "approved") && !yenNeedsCode) PaymentBox(yenTopup, config?.get("bank").obj(), onCancel = { cancel(yenTopup) })
            }
        } else {
            // VIP tab: a code made here shows its QR here (the web opens the Nạp tiền tab instead); an older pending one links there like the web.
            val mine = topups.firstOrNull { it.str("id") == shown }
            when {
                mine != null && mine.str("status") == "pending" && mine.str("purpose") == "vip" -> {
                    AmountEditor(mine, busy.isEmpty()) { amount -> makeVipCode(mine.str("plan"), amount) }
                    PaymentBox(mine, config?.get("bank").obj(), onCancel = { cancel(mine) })
                }
                mine != null && mine.str("status") == "approved" -> PaymentBox(mine, config?.get("bank").obj(), onCancel = {})
                pendingVip != null -> Card(onClick = { go("/nap-tien") }) {
                    Text("⏳ Bạn có mã chuyển khoản VIP ${pendingVip.str("planLabel")} (${pendingVip.str("code")}) đang chờ. Mở tab Nạp tiền để xem QR →",
                        color = Color(0xFFD97706), fontWeight = FontWeight.Bold, fontSize = 14.sp)
                }
            }
        }
        if (topupPart && topups.isNotEmpty()) {
            var open by remember { mutableStateOf(false) }
            Column(Modifier.fillMaxWidth().background(Poko.soft, RoundedCornerShape(12.dp)).padding(horizontal = 12.dp, vertical = 8.dp)) {
                Text("${if (open) "▴" else "▾"} Lịch sử nạp (${topups.size})", fontWeight = FontWeight.Bold, fontSize = 12.sp,
                    modifier = Modifier.fillMaxWidth().clickable { open = !open }.padding(vertical = 4.dp))
                if (open) topups.forEach { t ->
                    val (status, color) = when (t.str("status")) {
                        "approved" -> (if ((t["vipActivated"] as? JsonPrimitive)?.booleanOrNull == true) "Đã kích hoạt VIP" else "Đã cộng") to Poko.success
                        "rejected" -> "Từ chối" to Color(0xFFE11D48); "cancelled" -> "Đã huỷ" to Poko.muted; else -> "Chờ duyệt" to Color(0xFFD97706)
                    }
                    Row(Modifier.fillMaxWidth().clickable { shown = t.str("id"); selVip = null; selYen = null; mode = if (t.str("purpose") == "vip") "vip" else "yen" }.padding(vertical = 4.dp),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text("${dmy(t.str("createdAt").take(10))} · ${t.str("code")} · ${purposeText(t)}", fontSize = 12.sp, modifier = Modifier.weight(1f))
                        Text(buildAnnotatedString { append("${vnd(t.int("amountVnd") ?: 0)} · "); withStyle(SpanStyle(fontWeight = FontWeight.Bold, color = color)) { append(status) } }, fontSize = 12.sp)
                    }
                }
            }
        }
    }
}

private fun purposeText(t: JsonObject) = if (t.str("purpose") == "vip") "VIP ${t.str("planLabel")}${t.str("couponCode").takeIf { it.isNotEmpty() }?.let { " · mã $it" }.orEmpty()}".trim()
    else (t.int("yen") ?: 0).takeIf { it > 0 }?.let { y -> yen(y) + ((t.int("bonusYen") ?: 0).takeIf { it > 0 }?.let { " + ${yen(it)}" }.orEmpty()) } ?: "Nạp Yên"

/** Two tiles a row, like the web's grid-cols-2 on phones. */
@Composable
private fun Grid(items: List<JsonObject>, tile: @Composable (JsonObject) -> Unit) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.padding(vertical = 6.dp)) {
        items.chunked(2).forEach { row ->
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                row.forEach { Box(Modifier.weight(1f)) { tile(it) } }
                if (row.size == 1) Box(Modifier.weight(1f))
            }
        }
    }
}

/** Web CreateCode: a pending code of another pack is named before it is cancelled, in case it was already paid. */
@Composable
private fun CreateCode(old: JsonObject?, enabled: Boolean, onCreate: () -> Unit) {
    if (old != null) Text("Bạn đang có mã ${old.str("code")} (${purposeText(old)}) chờ duyệt. Nếu đã chuyển khoản theo mã đó thì đừng tạo mã mới, chỉ cần chờ admin duyệt.",
        color = Color(0xFFD97706), fontWeight = FontWeight.Bold, fontSize = 12.sp)
    Cta(if (old != null) "Huỷ mã cũ và tạo mã QR mới" else "Tạo mã QR", Modifier.fillMaxWidth().height(44.dp), RoundedCornerShape(12.dp), Poko.brand, Poko.onBrand, enabled, onCreate)
}

@Composable
private fun PackTile(on: Boolean, enabled: Boolean, onClick: () -> Unit, dim: Boolean = false, content: @Composable () -> Unit) {
    Column(Modifier.fillMaxWidth().alpha(if (dim) .6f else 1f).clip(RoundedCornerShape(12.dp)).background(Poko.soft)
        .border(2.dp, if (on) Poko.brand else Color.Transparent, RoundedCornerShape(12.dp))
        .selectable(on, enabled, role = Role.RadioButton, onClick = onClick).padding(12.dp)) { content() }
}

/** Web TopupPage: a pending VIP code can carry more than the plan price; the rest goes to the Yên wallet. */
@Composable
private fun AmountEditor(t: JsonObject, enabled: Boolean, onUpdate: (Int) -> Unit) {
    val min = t.int("planPriceVnd") ?: 0
    var amountText by remember(t.str("id")) { mutableStateOf((t.int("amountVnd") ?: min).toString()) }
    val amount = amountText.toIntOrNull() ?: 0
    val ok = validVipAmount(amount, min)
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        WebField(amountText, { v -> amountText = v.filter { it.isDigit() }.take(9) }, "Số tiền chuyển", Modifier.weight(1f), fontSize = 15, number = true)
        if (ok && amount != t.int("amountVnd")) WebButton("Cập nhật mã QR", enabled = enabled) { onUpdate(amount) }
    }
    Text((if (t.str("couponCode").isNotEmpty() && ok) "Đã áp mã ${t.str("couponCode")}. " else "") + when {
        !ok -> "Tối thiểu ${vnd(min)} (giá gói), chẵn nghìn."
        amount > min -> "Giá gói ${vnd(min)}. Phần dư ${vnd(amount - min)} vào ví Yên."
        else -> "Giá gói ${vnd(min)}. Muốn nạp thêm vào ví Yên thì tăng số tiền."
    }, fontSize = 12.sp, color = if (ok) Poko.muted else Color(0xFFE11D48))
}

/** Transfer details: VietQR image, each line copyable, status that updates by itself. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun PaymentBox(t: JsonObject, bank: JsonObject?, onCancel: () -> Unit) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val apps = remember { installedBankApps(context) }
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
        Text("⏳ Đang chờ xác nhận chuyển khoản. Trang tự cập nhật, bạn không cần tải lại.", color = Poko.accent, fontSize = 13.sp, fontWeight = FontWeight.Bold)
        if (t.str("qr").isNotEmpty()) AsyncImage(t.str("qr"), "Mã VietQR chuyển khoản",
            modifier = Modifier.padding(vertical = 8.dp).size(220.dp).background(Color.White, RoundedCornerShape(12.dp)))
        if (t.str("qr").isNotEmpty()) TextButton({ scope.launch { saveQr(context, t.str("qr"), t.str("code")) } }) { Text("⬇ Lưu ảnh QR", fontWeight = FontWeight.Bold) }
        // One button, then a list of the bank apps on this phone with their own icons. Apps that take a VietQR deeplink open with the
        // account, amount and memo filled in; for the others the QR is saved to the gallery first, to scan from there (memo copied too).
        var picking by remember { mutableStateOf(false) }
        if (apps.isNotEmpty()) TextButton({ picking = true }) { Text("🏦 Mở app ngân hàng", fontWeight = FontWeight.Bold) }
        if (picking) androidx.compose.material3.AlertDialog({ picking = false }, confirmButton = { TextButton({ picking = false }) { Text("Đóng") } },
            title = { Text("Chọn app ngân hàng") }, text = {
                Column(Modifier.verticalScroll(rememberScrollState())) {
                    apps.forEach { app ->
                        Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).clickable {
                            picking = false
                            copy("Nội dung", t.str("code"))
                            val link = app.deeplink?.let { bankDeeplink(it, bank, t.int("amountVnd") ?: 0, t.str("code")) }
                            if (link != null) runCatching { context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(link))) }.onFailure { context.startActivity(app.open) }
                            else scope.launch {
                                val saved = t.str("qr").isNotEmpty() && Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q && saveQr(context, t.str("qr"), t.str("code"), quiet = true)
                                Toast.makeText(context, if (saved) "Đã lưu mã QR. Trong app, chọn Quét QR rồi chọn ảnh từ thư viện." else "Đã chép nội dung chuyển khoản.", Toast.LENGTH_LONG).show()
                                context.startActivity(app.open)
                            }
                        }.padding(vertical = 8.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                            androidx.compose.foundation.Image(app.icon, null, Modifier.size(40.dp).clip(RoundedCornerShape(10.dp)))
                            Column(Modifier.weight(1f)) {
                                Text(app.name, fontWeight = FontWeight.Bold)
                                Text(if (app.deeplink != null) "Tự điền số tài khoản, số tiền, nội dung" else "Lưu mã QR rồi mở app, quét QR từ ảnh", color = Poko.muted, fontSize = 12.sp)
                            }
                        }
                    }
                }
            })
        Row(Modifier.padding(vertical = 4.dp), verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text("Ngân hàng", color = Poko.muted, fontSize = 12.sp)
                val id = bank.str("bankId").trim().lowercase()
                Text(VIETQR_BANKS.firstOrNull { (bin, name) -> bin == id || name.lowercase() == id }?.second ?: id.uppercase(), fontWeight = FontWeight.Bold)
            }
        }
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
        Text("Lưu ảnh QR rồi mở app ngân hàng, chọn quét QR từ ảnh; hoặc chép từng dòng. Ghi đúng nội dung để được cộng nhanh.", color = Poko.muted, fontSize = 11.sp)
        TextButton(onCancel) { Text("Huỷ mã này", color = Poko.error) }
    }
}

private val VIP_GROUPS = listOf("Ngắn hạn" to listOf("month", "half"), "Dài hạn" to listOf("year", "lifetime"))
private val VIP_NOTE = mapOf("month" to "/ 30 ngày", "half" to "/ 6 tháng", "year" to "/ năm", "lifetime" to "một lần")
private val VIP_TAG = mapOf("year" to "Phổ biến", "lifetime" to "Tốt nhất")
internal val VIP_PERKS = listOf("AI không giới hạn (user thường 10 lượt/ngày)", "Đề thi JLPT", "Kaiwa AI", "Shadowing", "Luyện dịch, Nghe chép, Kính ngữ không giới hạn (user thường 10 câu/ngày)")

@OptIn(ExperimentalLayoutApi::class)
/** Web VipPricing: kỳ hạn switch, plan radio cards, perks of the chosen plan, one buy button. */
@Composable
internal fun VipPricing(plans: List<JsonObject>, price: (JsonObject) -> Int, busy: Boolean, active: Boolean, owned: Boolean,
                        couponNote: String?, saleNote: String?, canAfford: (JsonObject) -> Boolean, confirmId: String?,
                        onBuy: (JsonObject) -> Unit, onPay: (JsonObject) -> Unit) {
    val byId = plans.associateBy { it.str("id") }
    val list = { id: String -> byId[id]?.int("priceVnd") ?: 0 }
    val save = { id: String, months: Int -> if (list("month") == 0) 0 else Math.round((1 - list(id).toDouble() / (list("month") * months)) * 100).toInt() }
    var group by remember { mutableIntStateOf(1) }
    var planId by remember { mutableStateOf("year") }
    val desc = mapOf("month" to "Dùng thử VIP 30 ngày", "half" to "182 ngày, rẻ hơn ${save("half", 6)}%",
        "year" to "365 ngày, chỉ ~${vnd(Math.round(list("year") / 12.0 / 1000).toInt() * 1000)}/tháng", "lifetime" to "Trả một lần, dùng mãi mãi")
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(14.dp), horizontalAlignment = Alignment.CenterHorizontally) {
        couponNote?.let { Text("🎟️ $it", color = Poko.brandDeep, fontWeight = FontWeight.Bold, fontSize = 13.sp, modifier = Modifier.fillMaxWidth()) }
        saleNote?.let { Text(it, color = Color(0xFFD97706), fontWeight = FontWeight.Bold, fontSize = 13.sp, modifier = Modifier.fillMaxWidth()) }
        Row(Modifier.background(Poko.card, RoundedCornerShape(999.dp)).border(1.dp, Poko.line, RoundedCornerShape(999.dp)).padding(4.dp)) {
            VIP_GROUPS.forEachIndexed { k, (label, ids) ->
                val on = group == k
                Row(Modifier.height(40.dp).clip(RoundedCornerShape(999.dp)).background(if (on) Poko.ink else Color.Transparent)
                    .clickable { group = k; planId = if (k == 0) "month" else "year" }.padding(horizontal = 18.dp),
                    verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text(label, color = if (on) Poko.card else Poko.muted, fontWeight = FontWeight.Bold, fontSize = 14.sp)
                    if (k == 1) Text("Tiết kiệm ${save("year", 12)}%", color = Color(0xFF3B1420), fontWeight = FontWeight.ExtraBold, fontSize = 11.sp,
                        modifier = Modifier.background(Brush.linearGradient(listOf(Color(0xFFFFB547), Color(0xFFFF8FA6))), RoundedCornerShape(999.dp)).padding(horizontal = 7.dp, vertical = 2.dp))
                }
            }
        }
        Text("Chọn gói VIP", modifier = Modifier.size(1.dp).a11y("Chọn gói VIP"), fontSize = 1.sp, color = Color.Transparent)
        VIP_GROUPS[group].second.mapNotNull { byId[it] }.forEach { p ->
            val id = p.str("id"); val on = id == planId; val pr = price(p)
            Row(Modifier.fillMaxWidth().heightIn(min = 96.dp)
                .shadow(if (on) 10.dp else 0.dp, RoundedCornerShape(22.dp), spotColor = Poko.brand)
                .background(Poko.card, RoundedCornerShape(22.dp)).border(if (on) 2.dp else 1.dp, if (on) Poko.brand else Poko.line, RoundedCornerShape(22.dp))
                .clip(RoundedCornerShape(22.dp)).selectable(on, role = Role.RadioButton) { planId = id }.padding(horizontal = 18.dp, vertical = 16.dp),
                verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                Box(Modifier.size(22.dp).border(2.dp, if (on) Poko.brand else Poko.muted, CircleShape), contentAlignment = Alignment.Center) {
                    if (on) Box(Modifier.size(10.dp).background(Poko.brand, CircleShape))
                }
                Column(Modifier.weight(1f)) {
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.Center) {
                        Text("VIP ${p.str("label")}", fontWeight = FontWeight.ExtraBold, fontSize = 16.sp)
                        VIP_TAG[id]?.let { Text(it, color = Poko.brand, fontWeight = FontWeight.ExtraBold, fontSize = 10.5.sp,
                            modifier = Modifier.align(Alignment.CenterVertically).background(Poko.brand.copy(alpha = .14f), RoundedCornerShape(6.dp)).padding(horizontal = 7.dp, vertical = 2.dp)) }
                    }
                    Text(desc[id].orEmpty(), color = Poko.muted, fontSize = 12.5.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(top = 3.dp))
                }
                Column(horizontalAlignment = Alignment.End) {
                    if (pr < list(id)) Text(vnd(list(id)), color = Poko.muted, fontSize = 12.sp, textDecoration = TextDecoration.LineThrough)
                    Text(vnd(pr), fontWeight = FontWeight.Black, fontSize = 24.sp, letterSpacing = (-0.9).sp)
                    Text(VIP_NOTE[id].orEmpty(), color = Poko.muted, fontSize = 11.5.sp, fontWeight = FontWeight.SemiBold)
                }
            }
        }
        val selected = byId[planId] ?: return@Column
        val days = selected.str("days")
        Column(Modifier.fillMaxWidth().padding(horizontal = 4.dp)) {
            (VIP_PERKS + if (days == "lifetime") "Không bao giờ hết hạn" else "Hạn dùng $days ngày, gia hạn cộng nối tiếp").forEach {
                Row(Modifier.heightIn(min = 30.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text("✓", color = Poko.success, fontWeight = FontWeight.Black, fontSize = 16.sp)
                    Text(it, fontSize = 13.5.sp, fontWeight = FontWeight.SemiBold)
                }
            }
        }
        val cta = Modifier.fillMaxWidth().height(54.dp)
        val shape = RoundedCornerShape(17.dp)
        val label = "VIP ${selected.str("label")}"
        when {
            // Plain filled boxes like the web's CTA (no Material ripple/elevation).
            owned -> Cta("Bạn đã có VIP trọn đời 👑", cta, shape, Poko.soft, Poko.muted, false) {}
            canAfford(selected) -> {
                Cta(if (confirmId == planId) "Bấm lần nữa để mua bằng ví" else "${if (active) "Gia hạn" else "Mua"} $label bằng số dư ví · ${vnd(price(selected))}", cta, shape, Poko.ink, Poko.card, !busy) { onBuy(selected) }
                Text("Hoặc thanh toán bằng chuyển khoản", color = Poko.muted, fontWeight = FontWeight.Bold, fontSize = 14.sp,
                    modifier = Modifier.clickable(enabled = !busy) { onPay(selected) }.padding(12.dp, 8.dp))
            }
            else -> Cta("${if (active) "Gia hạn" else "Thanh toán"} $label · ${vnd(price(selected))}", cta, shape, Poko.brand, Poko.onBrand, !busy) { onPay(selected) }
        }
    }
}

@Composable
private fun Cta(label: String, modifier: Modifier, shape: androidx.compose.ui.graphics.Shape, bg: Color, fg: Color, enabled: Boolean, onClick: () -> Unit) =
    Text(label, color = fg, fontWeight = FontWeight.Bold, fontSize = 15.sp, textAlign = TextAlign.Center, modifier = modifier.alpha(if (enabled) 1f else 0.6f).clip(shape).background(bg)
        .clickable(enabled = enabled, role = androidx.compose.ui.semantics.Role.Button, onClick = onClick).wrapContentHeight().padding(horizontal = 12.dp))

// Common Vietnamese bank / wallet apps (also listed in <queries> in the manifest so Android 11+ lets us see them).
internal val BANK_APPS = listOf(
    "Vietcombank" to "com.VCB", "VietinBank" to "com.vietinbank.ipay", "BIDV" to "com.vnpay.bidv", "Agribank" to "com.vnpay.Agribank3g",
    "Techcombank" to "vn.com.techcombank.bb.app", "MB Bank" to "com.mbmobile", "ACB" to "mobile.acb.com.vn", "VPBank" to "com.vnpay.vpbankonline",
    "TPBank" to "com.tpb.mb.gprsandroid", "Sacombank" to "com.sacombank.ewallet", "VIB" to "com.vib.myvib2", "HDBank" to "com.vnpay.hdbank",
    "MoMo" to "com.mservice.momotransfer", "ZaloPay" to "vn.com.vng.zalopay", "Cake" to "xyz.be.cake",
    "OCB OMNI" to "vn.com.ocb.awe", "OCB OMNI" to "com.ocb.omniextra",
)

/** Apps that fill in a transfer from a VietQR deeplink (vietqr.io/deeplink/bank-apps, "Autofill"): name to VietQR app id. */
// MoMo and ZaloPay have no public link that fills a bank transfer (only their merchant gateways): they open, with the memo copied.
internal val AUTOFILL_APPS = mapOf("VietinBank" to "icb", "BIDV" to "bidv", "OCB OMNI" to "ocb", "MB Bank" to "mb", "ACB" to "acb")

/** VietQR short bank code, used after the @ in a deeplink's ba (vietqr.io/deeplink: "113366668888@vcb"). */
private val BANK_CODES = mapOf(
    "970436" to "vcb", "970415" to "icb", "970418" to "bidv", "970405" to "vba", "970407" to "tcb", "970422" to "mb", "970416" to "acb",
    "970432" to "vpb", "970423" to "tpb", "970403" to "stb", "970437" to "hdb", "970441" to "vib", "970443" to "shb", "970426" to "msb",
    "970448" to "ocb", "970440" to "seab", "970431" to "eib", "970449" to "lpb", "970429" to "scb", "970428" to "nab", "970425" to "abb",
    "546034" to "cake", "963388" to "timo",
)

/** A VietQR deeplink that opens [appId] with the account, amount and memo filled in; null when the receiving bank's code is not known. */
internal fun bankDeeplink(appId: String, bank: JsonObject, amount: Int, memo: String): String? {
    val id = bank.str("bankId").trim().lowercase()
    val code = (if (id.all { it.isDigit() }) BANK_CODES[id] else id)?.takeIf { it.isNotEmpty() } ?: return null
    val q = { v: String -> java.net.URLEncoder.encode(v, "UTF-8") }
    return "https://dl.vietqr.io/pay?app=$appId&ba=${q(bank.str("account"))}@${q(code)}&am=$amount&tn=${q(memo)}&bn=${q(bank.str("accountName"))}&url=${q(BuildConfig.SITE)}"
}

internal class BankApp(val name: String, val open: Intent, val icon: androidx.compose.ui.graphics.painter.Painter, val deeplink: String?)

private fun installedBankApps(c: Context): List<BankApp> = BANK_APPS.mapNotNull { (name, pkg) ->
    val open = c.packageManager.getLaunchIntentForPackage(pkg) ?: return@mapNotNull null
    val icon = runCatching {
        val d = c.packageManager.getApplicationIcon(pkg)
        android.graphics.Bitmap.createBitmap(96, 96, android.graphics.Bitmap.Config.ARGB_8888).also { d.setBounds(0, 0, 96, 96); d.draw(android.graphics.Canvas(it)) }.asImageBitmap()
    }.getOrNull()
    BankApp(name, open, icon?.let { androidx.compose.ui.graphics.painter.BitmapPainter(it) } ?: androidx.compose.ui.graphics.painter.ColorPainter(Poko.soft), AUTOFILL_APPS[name])
}.sortedBy { it.deeplink == null } // the ones that fill in first

/** Saves the QR to Pictures/PokoNihongo (Android 10+, no permission); older phones open the image to long-press and save. */
private suspend fun saveQr(c: Context, url: String, code: String, quiet: Boolean = false): Boolean {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
        c.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
        Toast.makeText(c, "Giữ ngón tay trên ảnh để lưu về máy.", Toast.LENGTH_LONG).show(); return false
    }
    val ok = withContext(Dispatchers.IO) {
        runCatching {
            val bytes = java.net.URL(url).openStream().use { it.readBytes() }
            val values = ContentValues().apply {
                put(MediaStore.Images.Media.DISPLAY_NAME, "QR-$code.png"); put(MediaStore.Images.Media.MIME_TYPE, "image/png")
                put(MediaStore.Images.Media.RELATIVE_PATH, "Pictures/PokoNihongo")
            }
            val uri = c.contentResolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values)!!
            c.contentResolver.openOutputStream(uri)!!.use { it.write(bytes) }
        }.isSuccess
    }
    if (!quiet || !ok) Toast.makeText(c, if (ok) "Đã lưu ảnh QR vào thư viện ảnh" else "Không lưu được ảnh QR, thử lại sau.", Toast.LENGTH_SHORT).show()
    return ok
}

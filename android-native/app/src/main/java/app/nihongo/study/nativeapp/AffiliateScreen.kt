package app.nihongo.study.nativeapp

import android.content.Intent
import android.widget.Toast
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
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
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
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.launch
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

/** VietQR banks that take transfers (same list as the web's src/data/vietqrBanks.ts): BIN to short name. */
internal val VIETQR_BANKS = listOf(
    "970436" to "Vietcombank",
    "970415" to "VietinBank",
    "970418" to "BIDV",
    "970405" to "Agribank",
    "970407" to "Techcombank",
    "970422" to "MB Bank",
    "970416" to "ACB",
    "970432" to "VPBank",
    "970423" to "TPBank",
    "970403" to "Sacombank",
    "970437" to "HDBank",
    "970441" to "VIB",
    "970443" to "SHB",
    "970426" to "MSB",
    "970448" to "OCB",
    "970440" to "SeABank",
    "970431" to "Eximbank",
    "970449" to "LPBank",
    "970454" to "Bản Việt (BVBank)",
    "970429" to "SCB",
    "970428" to "Nam A Bank",
    "970409" to "Bac A Bank",
    "970412" to "PVcomBank",
    "970425" to "ABBANK",
    "970427" to "VietABank",
    "970430" to "PGBank",
    "970433" to "VietBank",
    "970438" to "BaoVietBank",
    "970452" to "KienlongBank",
    "970419" to "NCB",
    "970400" to "Saigonbank",
    "970414" to "MBV",
    "970444" to "Vietcombank Neo",
    "970424" to "Shinhan Bank",
    "970446" to "Co-opBank",
    "546034" to "CAKE by VPBank",
    "546035" to "Ubank by VPBank",
    "963388" to "Timo",
    "668888" to "KBank",
    "422589" to "CIMB",
    "970457" to "Woori Bank",
    "970434" to "Indovina Bank",
)

private val PAYOUT = mapOf("pending" to ("Chờ chuyển" to Color(0xFFD97706)), "paid" to ("Đã chuyển" to Color(0xFF16A34A)),
    "rejected" to ("Từ chối, đã hoàn" to Color(0xFFE11D48)), "cancelled" to ("Đã huỷ" to Poko.muted))

/** Giới thiệu bạn bè (web /gioi-thieu): referral link, commission, withdrawal to a bank account. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun AffiliateScreen(modifier: Modifier) {
    val api = LocalApi.current
    val context = LocalContext.current
    val clip = LocalClipboardManager.current
    val scope = rememberCoroutineScope()
    var me by remember { mutableStateOf<JsonObject?>(null) }
    var error by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf("") }
    var bin by remember { mutableStateOf("") }
    var bankName by remember { mutableStateOf("") }
    var account by remember { mutableStateOf("") }
    var holder by remember { mutableStateOf("") }
    var amount by remember { mutableIntStateOf(0) }
    var pick by remember { mutableStateOf(false) }
    val toast = { m: String -> Toast.makeText(context, m, Toast.LENGTH_LONG).show() }
    suspend fun call(path: String, body: JsonObject?): JsonObject? = runCatching {
        Json.parseToJsonElement(if (body == null) api.get(path) else api.post(path, body.toString())).obj()
    }.getOrElse { error = it.message?.takeIf { m -> !m.startsWith("HTTP") } ?: "Không tải được."; null }
    suspend fun load() {
        val r = call("/api/affiliate/me", null) ?: return
        if (r.str("success") == "false") { error = r.str("error").ifEmpty { "Không tải được." }; return }
        me = r; error = ""
        r["bank"].obj()?.takeIf { account.isEmpty() }?.let { b ->
            bin = b.str("bankBin"); bankName = b.str("bankName"); account = b.str("bankAccount"); holder = b.str("accountName")
        }
        amount = (r.int("balanceVnd") ?: 0) / 1000 * 1000
    }
    LaunchedEffect(Unit) { load() }
    val m = me ?: run { Text(error.ifEmpty { "Đang tải…" }, color = Poko.muted, modifier = modifier.padding(24.dp)); return }
    val s = m["settings"].obj()
    val code = m.str("code")
    val link = "${BuildConfig.SITE}/?ref=$code"
    val balance = m.int("balanceVnd") ?: 0
    val min = s.int("minWithdrawVnd") ?: 0
    val payouts = m["payouts"].arr().mapNotNull { it.obj() }
    val pending = payouts.firstOrNull { it.str("status") == "pending" }
    val enabled = s.str("enabled") != "false"
    Column(modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Card {
            Text("🎁 Giới thiệu bạn bè", fontWeight = FontWeight.Black, fontSize = 18.sp)
            if (!enabled) Text("Chương trình đang tạm dừng: chưa cộng hoa hồng mới. Số dư hiện có vẫn rút được khi chương trình chạy lại.",
                color = Color(0xFFD97706), fontWeight = FontWeight.Bold, fontSize = 13.sp)
            val ref = s.int("refereePercent") ?: 0
            listOfNotNull(
                "• Bạn nhận ${s.int("percent") ?: 0}% mọi khoản bạn bè nạp tiền hoặc mua VIP bằng chuyển khoản trong ${s.int("months") ?: 0} tháng kể từ khi họ đăng ký.",
                if (ref > 0) "• Bạn bè được giảm $ref% lần mua VIP đầu tiên." else null,
                "• Hoa hồng tính bằng ₫, đủ ${vnd(min)} là rút về tài khoản ngân hàng.",
                "• Chỉ áp dụng cho tài khoản mới đăng ký qua link của bạn (mở link rồi đăng ký / đăng nhập trong 7 ngày đầu).",
            ).forEach { Text(it, color = Poko.muted, fontSize = 13.sp) }
            Text(link, fontWeight = FontWeight.Bold, fontSize = 13.sp, modifier = Modifier.padding(top = 8.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Button({ clip.setText(AnnotatedString(link)); toast("Đã sao chép") }, colors = ButtonDefaults.buttonColors(containerColor = Poko.brand)) { Text("Sao chép") }
                OutlinedButton({
                    val text = "Học tiếng Nhật trên NihonGo! Đăng ký qua link này" + (if (ref > 0) " để được giảm $ref% lần mua VIP đầu" else "") + ": $link"
                    context.startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text), "Chia sẻ"))
                }) { Text("Chia sẻ") }
            }
            Text("Mã giới thiệu: $code", color = Poko.muted, fontSize = 12.sp)
            (m.int("refereePercent") ?: 0).takeIf { it > 0 }?.let {
                Text("Bạn được bạn bè giới thiệu: giảm $it% lần mua VIP đầu.", color = Color(0xFF16A34A), fontWeight = FontWeight.Bold, fontSize = 12.sp)
            }
        }
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp), maxItemsInEachRow = 2) {
            listOf("Số dư hoa hồng" to vnd(balance), "Tổng đã nhận" to vnd(m.int("earnedVnd") ?: 0), "Đã rút" to vnd(m.int("paidVnd") ?: 0),
                "Bạn đã mời" to "${m.int("friendCount") ?: 0} (${m.int("payingCount") ?: 0} đã thanh toán)").forEach { (label, value) ->
                Column(Modifier.weight(1f)) { Card { Text(label, color = Poko.muted, fontSize = 12.sp); Text(value, fontWeight = FontWeight.Black, fontSize = 16.sp) } }
            }
        }
        Section("Rút về ngân hàng") {
            when {
                pending != null -> Row(verticalAlignment = Alignment.CenterVertically) {
                    Text("Đang chờ admin chuyển ${vnd(pending.int("amountVnd") ?: 0)} vào ${pending.str("bankName")} ${pending.str("bankAccount")}.", Modifier.weight(1f), fontSize = 14.sp)
                    TextButton({ scope.launch { busy = "cancel"
                        call("/api/affiliate/payouts/${java.net.URLEncoder.encode(pending.str("id"), "UTF-8")}/cancel", JsonObject(emptyMap()))
                            ?.takeIf { it.str("success") == "false" }?.let { toast(it.str("error").ifEmpty { "Không huỷ được." }) }
                        load(); busy = "" } }, enabled = busy.isEmpty()) { Text("Huỷ yêu cầu") }
                }
                balance < min -> Text("Cần thêm ${vnd(min - balance)} nữa để rút (tối thiểu ${vnd(min)}).", color = Poko.muted, fontSize = 14.sp)
            }
            if (enabled && pending == null && balance >= min) Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedButton({ pick = true }, Modifier.fillMaxWidth()) { Text(bankName.ifEmpty { "Chọn ngân hàng" }) }
                DropdownMenu(pick, { pick = false }) {
                    VIETQR_BANKS.forEach { (b, n) -> DropdownMenuItem({ Text(n) }, { bin = b; bankName = n; pick = false }) }
                }
                OutlinedTextField(account, { account = it.filterNot(Char::isWhitespace) }, label = { Text("Số tài khoản") }, singleLine = true,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number), modifier = Modifier.fillMaxWidth())
                OutlinedTextField(holder, { holder = it.uppercase() }, label = { Text("Tên chủ tài khoản (không dấu)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(if (amount == 0) "" else amount.toString(), { amount = it.filter(Char::isDigit).take(10).toIntOrNull() ?: 0 }, label = { Text("Số tiền rút (₫)") },
                    singleLine = true, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number), modifier = Modifier.fillMaxWidth())
                Button({ scope.launch {
                    busy = "withdraw"
                    val r = call("/api/affiliate/withdraw", JsonObject(mapOf("bankBin" to JsonPrimitive(bin), "bankName" to JsonPrimitive(bankName),
                        "bankAccount" to JsonPrimitive(account), "accountName" to JsonPrimitive(holder), "amountVnd" to JsonPrimitive(amount))))
                    busy = ""
                    if (r != null) {
                        val ok = r.str("success") != "false"
                        toast(if (ok) "Đã gửi yêu cầu rút. Admin chuyển khoản xong sẽ cập nhật ở đây." else r.str("error").ifEmpty { "Không gửi được." })
                        if (ok) load()
                    }
                } }, enabled = busy.isEmpty() && bin.isNotEmpty() && account.isNotEmpty() && holder.isNotBlank() && amount in min..balance,
                    colors = ButtonDefaults.buttonColors(containerColor = Poko.brand), modifier = Modifier.fillMaxWidth()) {
                    Text(if (busy == "withdraw") "Đang gửi…" else "Rút ${vnd(amount)}")
                }
            }
            payouts.forEach { p ->
                val (label, color) = PAYOUT[p.str("status")] ?: ("" to Poko.muted)
                Row(Modifier.fillMaxWidth().padding(top = 6.dp)) {
                    Column(Modifier.weight(1f)) {
                        Text(vnd(p.int("amountVnd") ?: 0), fontWeight = FontWeight.Bold)
                        Text("${p.str("bankName")} ${p.str("bankAccount")} · ${p.str("createdAt").take(10).split("-").reversed().joinToString("/")}", color = Poko.muted, fontSize = 12.sp)
                        if (p.str("note").isNotEmpty()) Text("Ghi chú: ${p.str("note")}", color = Poko.muted, fontSize = 12.sp)
                    }
                    Text(label, color = color, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                }
            }
        }
        Section("Hoa hồng gần đây") {
            val history = m["history"].arr().mapNotNull { it.obj() }
            if (history.isEmpty()) Text("Chưa có. Gửi link cho bạn bè để bắt đầu nhé.", color = Poko.muted, fontSize = 14.sp)
            history.forEach { h ->
                Text("+${vnd(h.int("amountVnd") ?: 0)} · ${h.str("fromName")} thanh toán ${vnd(h.int("baseVnd") ?: 0)} · ${h.str("at").take(10).split("-").reversed().joinToString("/")}", fontSize = 13.sp)
            }
            val friends = m["friends"].arr().mapNotNull { it.obj() }
            if (friends.isNotEmpty()) Text("Bạn đã mời", fontWeight = FontWeight.Black, fontSize = 14.sp, modifier = Modifier.padding(top = 8.dp))
            friends.forEach { f ->
                Text("${f.str("name")} · ${f.str("at").take(10).split("-").reversed().joinToString("/")} · " +
                    ((f.int("earnedVnd") ?: 0).takeIf { it > 0 }?.let { "+" + vnd(it) } ?: "chưa thanh toán"), fontSize = 13.sp, color = Poko.muted)
            }
        }
    }
}

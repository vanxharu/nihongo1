package app.nihongo.study.nativeapp

import android.widget.Toast
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.launch
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.doubleOrNull

/** web data/shop.ts SHOP_ITEMS: id, name, EXP price, ₫ price, kind, icon, reward (not sold). */
internal data class ShopItem(val id: String, val name: String, val xp: Int?, val vnd: Int?, val kind: String, val icon: String, val reward: String? = null)
internal val SHOP_ITEMS = listOf(
    ShopItem("streak_freeze", "Đóng băng chuỗi", null, 5000, "freeze", "🧊"),
    ShopItem("hint", "Gợi ý", 50, null, "hint", "💡"),
    ShopItem("hint_pack", "Gói 5 Gợi ý", null, 2000, "hint_pack", "💡"),
    ShopItem("frame_sakura", "Khung Sakura", null, 8000, "frame", "🌸"),
    ShopItem("frame_matcha", "Khung Matcha", null, 8000, "frame", "🍵"),
    ShopItem("frame_night", "Khung Đêm sao", null, 10000, "frame", "🌙"),
    ShopItem("frame_fire", "Khung Lửa chuỗi", null, 10000, "frame", "🔥"),
    ShopItem("frame_gold", "Khung Vàng", null, 15000, "frame", "👑"),
    ShopItem("frame_week_1", "Quán quân tuần", null, null, "frame", "🥇", "Top 1 tuần"),
    ShopItem("frame_week_2", "Á quân tuần", null, null, "frame", "🥈", "Top 2 tuần"),
    ShopItem("frame_week_3", "Hạng 3 tuần", null, null, "frame", "🥉", "Top 3 tuần"),
    ShopItem("frame_month_1", "Quán quân tháng", null, null, "frame", "🏆", "Top 1 tháng"),
    ShopItem("frame_month_2", "Á quân tháng", null, null, "frame", "🏆", "Top 2 tháng"),
    ShopItem("frame_month_3", "Hạng 3 tháng", null, null, "frame", "🏆", "Top 3 tháng"),
    ShopItem("frame_event_sakura", "Hoa thử thách", null, null, "frame", "🌸", "Hoàn thành thử thách"),
    ShopItem("frame_event_star", "Sao thử thách", null, null, "frame", "⭐", "Hoàn thành thử thách"),
    ShopItem("frame_event_fire", "Lửa thử thách", null, null, "frame", "🔥", "Hoàn thành thử thách"),
    ShopItem("accent_matcha", "Màu Matcha", null, 10000, "accent", "🟩"),
    ShopItem("accent_ocean", "Màu Biển", null, 10000, "accent", "🟦"),
    ShopItem("accent_fuji", "Màu Hoa Fuji", null, 10000, "accent", "🟪"),
    ShopItem("accent_mikan", "Màu Quýt", null, 10000, "accent", "🟧"),
    ShopItem("shiba_ribbon", "Nơ", null, 5000, "shiba", "🎀"),
    ShopItem("shiba_sakura", "Hoa anh đào", null, 5000, "shiba", "🌸"),
    ShopItem("shiba_glasses", "Kính râm", null, 6500, "shiba", "🕶️"),
    ShopItem("shiba_hat", "Mũ phớt", null, 6500, "shiba", "🎩"),
    ShopItem("shiba_crown", "Vương miện", null, 8000, "shiba", "👑"),
)
private val SLOTS = listOf("frame" to "Khung avatar", "accent" to "Màu giao diện", "shiba" to "Phụ kiện Poko")
/** web itemYen / yenFromVnd. */
/** web utils/money.ts: money is stored in Yên; the learner shows it as ¥ or ₫ (pref "ui"/"currency", like nihon_currency_v1). */
object Money {
    var vnd by mutableStateOf(false)
    var rate = 170.0
    fun load(context: android.content.Context) { vnd = context.getSharedPreferences("ui", 0).getString("currency", null) == "VND" }
    fun set(context: android.content.Context, v: Boolean) { vnd = v; context.getSharedPreferences("ui", 0).edit().putString("currency", if (v) "VND" else "JPY").apply() }
    /** formatMoney: ₫ rounded to 100, vi-VN grouping; ¥ with ja-JP grouping. */
    fun format(yen: Int, vnd: Boolean = this.vnd, rate: Double = this.rate): String =
        if (vnd) java.text.NumberFormat.getInstance(java.util.Locale.forLanguageTag("vi-VN")).format(Math.round(yen * rate / 100) * 100) + " ₫"
        else "¥" + java.text.NumberFormat.getInstance(java.util.Locale.JAPAN).format(yen)
}

internal fun itemYen(item: ShopItem, rate: Double) = item.vnd?.let { maxOf(1, Math.round(it / rate).toInt()) }

/** Cửa hàng (web shop/YenShop.tsx): cosmetics, streak freeze and hint packs; the server checks and charges (/api/user/shop/buy). */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun ShopScreen(modifier: Modifier) {
    val api = LocalApi.current
    val profile = LocalProfile.current
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val u = profile.user
    // Web: the cached live rate, else 170.
    val rate = rememberData("/api/exchange-rate") { e: JsonElement -> (e.obj()?.get("rate") as? JsonPrimitive)?.doubleOrNull }?.takeIf { it > 0 } ?: 170.0
    Money.rate = rate
    var tab by remember { mutableStateOf("frame") }
    var busy by remember { mutableStateOf("") }
    val coins = profile.coins; val points = profile.xp
    val freezes = u.int("streakFreezes") ?: 0; val hints = u.int("hints") ?: 0
    val owned = u["ownedItems"].arr().mapNotNull { (it as? JsonPrimitive)?.content }.toSet()
    val equipped = u["equipped"].obj()
    fun run(id: String, equip: String? = null, done: String? = null, pay: String? = null) {
        busy = id + (equip ?: "") + (pay ?: "")
        scope.launch {
            val body = JsonObject(buildMap {
                put("item", JsonPrimitive(id)); equip?.let { put("equip", JsonPrimitive(it)) }; put("pay", JsonPrimitive(pay ?: "xp"))
                put("requestId", JsonPrimitive(java.util.UUID.randomUUID().toString().replace("-", "")))
            })
            val err = runCatching { Json.parseToJsonElement(api.post("/api/user/shop/buy", body.toString())).obj() }.fold(
                { r -> r?.get("user").obj()?.let { profile.applyWallet(it); null } ?: r?.str("error")?.ifEmpty { null } ?: "Không mua được, thử lại sau." },
                { e -> if (e is java.net.UnknownHostException || e is java.net.SocketTimeoutException || e is java.net.ConnectException) "Mất kết nối, thử lại sau."
                    else e.message?.takeIf { it.isNotBlank() && !it.startsWith("HTTP") } ?: "Không mua được, thử lại sau." })
            busy = ""
            Toast.makeText(context, err ?: done ?: "Đã mua ✓", Toast.LENGTH_SHORT).show()
        }
    }
    @Composable fun PriceButtons(item: ShopItem, blocked: Boolean = false) = Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
        item.xp?.let { x ->
            val on = busy.isEmpty() && !blocked && points >= x
            Text("✨ ${"%,d".format(x).replace(',', '.')}", color = Color.White, fontSize = 12.sp, fontWeight = FontWeight.Bold,
                modifier = Modifier.alpha(if (on) 1f else 0.4f).clip(RoundedCornerShape(8.dp)).background(Color(0xFF6366F1))
                    .clickable(enabled = on) { run(item.id, pay = "xp") }.padding(horizontal = 10.dp, vertical = 8.dp))
        }
        itemYen(item, rate)?.let { y ->
            val on = busy.isEmpty() && !blocked && coins >= y
            Text("💴 ${Money.format(y)}", color = Poko.onBrand, fontSize = 12.sp, fontWeight = FontWeight.Bold,
                modifier = Modifier.alpha(if (on) 1f else 0.4f).clip(RoundedCornerShape(8.dp)).background(Poko.brand)
                    .clickable(enabled = on) { run(item.id, pay = "yen") }.padding(horizontal = 10.dp, vertical = 8.dp))
        }
    }
    Column(modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text("Cửa hàng", fontWeight = FontWeight.Black, fontSize = 18.sp, modifier = Modifier.weight(1f))
            Row(Modifier.clip(RoundedCornerShape(8.dp)).border(1.dp, Poko.line, RoundedCornerShape(8.dp))) {
                listOf(false to "¥", true to "₫").forEach { (v, l) ->
                    Text(l, fontSize = 12.sp, fontWeight = FontWeight.Bold, color = if (Money.vnd == v) Poko.onBrand else Poko.ink,
                        modifier = Modifier.background(if (Money.vnd == v) Poko.brand else Color.Transparent).clickable { Money.set(context, v) }
                            .semantics { contentDescription = if (v) "Hiện bằng đồng" else "Hiện bằng Yên" }.padding(horizontal = 16.dp, vertical = 14.dp))
                }
            }
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            listOf(Triple("EXP", "✨ ${"%,d".format(points).replace(',', '.')}", Color(0xFF6366F1)), Triple("Ví Yên (nạp)", "💴 ${Money.format(coins)}", Poko.success)).forEach { (l, v, c) ->
                Column(Modifier.weight(1f).clip(RoundedCornerShape(12.dp)).background(Poko.soft).padding(8.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                    Text(l, color = Poko.muted, fontSize = 11.sp, fontWeight = FontWeight.Bold); Text(v, color = c, fontSize = 15.sp, fontWeight = FontWeight.Black)
                }
            }
        }
        Text("Kiếm EXP: mỗi câu trắc nghiệm đúng +10 (level càng cao càng nhiều, tối đa +20) · combo 5 câu +5 · lên cấp +20 × cấp mới. Gợi ý lẻ trừ thẳng vào EXP nên level có thể giảm.",
            color = Poko.muted, fontSize = 12.sp)
        val freeze = SHOP_ITEMS.first { it.id == "streak_freeze" }; val pack = SHOP_ITEMS.first { it.id == "hint_pack" }
        listOf(Triple(freeze, "Tự giữ chuỗi khi bạn lỡ 1 ngày. Đang có $freezes/2.", freezes >= 2),
            Triple(pack, "Dùng cho nút 💡 trong bài tập. Đang có $hints lượt (hết lượt thì nút 💡 tự trừ 50 EXP mỗi lần).", false)).forEach { (item, sub, blocked) ->
            Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(Poko.soft).padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
                Text(item.icon, fontSize = 24.sp)
                Column(Modifier.weight(1f).padding(horizontal = 10.dp)) { Text(item.name, fontWeight = FontWeight.Bold, fontSize = 14.sp); Text(sub, color = Poko.muted, fontSize = 12.sp) }
                PriceButtons(item, blocked)
            }
        }
        Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(10.dp)).background(Poko.soft).padding(2.dp)) {
            SLOTS.forEach { (slot, label) ->
                Box(Modifier.weight(1f).heightIn(min = 40.dp).clip(RoundedCornerShape(8.dp)).background(if (tab == slot) Poko.card else Poko.soft).clickable { tab = slot },
                    contentAlignment = Alignment.Center) { Text(label, fontSize = 12.sp, fontWeight = FontWeight.Bold, color = if (tab == slot) Poko.brand else Poko.muted) }
            }
        }
        FlowRow(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp), maxItemsInEachRow = 2) {
            SHOP_ITEMS.filter { it.kind == tab }.forEach { item ->
                val has = item.id in owned; val on = equipped?.str(tab) == item.id
                Column(Modifier.weight(1f).clip(RoundedCornerShape(12.dp)).background(Poko.soft).border(2.dp, if (on) Poko.brand else Color.Transparent, RoundedCornerShape(12.dp))
                    .alpha(if (item.reward != null && !has) 0.6f else 1f).padding(8.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text(item.icon, fontSize = 24.sp)
                    Text(item.name, fontSize = 12.sp, fontWeight = FontWeight.Bold, maxLines = 1, textAlign = TextAlign.Center)
                    when {
                        item.reward != null && !has -> Text("🔒 ${item.reward}", color = Poko.muted, fontSize = 11.sp, fontWeight = FontWeight.Bold, textAlign = TextAlign.Center)
                        has -> Text(if (on) "Đang dùng · Tháo" else "Dùng", color = if (on) Poko.brand else Poko.ink, fontSize = 12.sp, fontWeight = FontWeight.Bold,
                            modifier = Modifier.clip(RoundedCornerShape(8.dp)).border(1.dp, Poko.line, RoundedCornerShape(8.dp))
                                .clickable(enabled = busy.isEmpty()) { run(if (on) "" else item.id, tab, if (on) "Đã tháo" else "Đã dùng ✓") }.padding(horizontal = 10.dp, vertical = 8.dp))
                        else -> PriceButtons(item)
                    }
                }
            }
        }
    }
}

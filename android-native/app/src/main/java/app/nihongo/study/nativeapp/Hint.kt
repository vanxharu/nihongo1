package app.nihongo.study.nativeapp

import android.widget.Toast
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.foundation.background
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

/** web shop.ts HINT_XP: one hint costs 50 EXP once the pack's hints are used up. */
internal const val HINT_XP = 50

/**
 * web utils/hint.ts: removes wrong options until the right one and one wrong one are left (50/50).
 * Returns every removed index, the earlier ones included; a 2-option question removes nothing.
 */
internal fun hintEliminate(optionCount: Int, correct: Int, already: List<Int> = emptyList(), random: (Int) -> Int = { kotlin.random.Random.nextInt(it) }): List<Int> {
    val gone = already.filter { it != correct && it in 0 until optionCount }.toMutableList()
    val wrong = (0 until optionCount).filter { it != correct && it !in gone }.toMutableList()
    repeat(maxOf(0, optionCount - 2 - gone.size)) { if (wrong.isNotEmpty()) gone += wrong.removeAt(random(wrong.size)) }
    return gone
}

internal fun canHint(optionCount: Int, already: List<Int> = emptyList()) = optionCount > 2 && already.size < optionCount - 2

/** web hintCost: "còn n lượt" from the pack, else 50 EXP, else not enough. pay is "credit", "xp" or null. */
internal fun hintCost(hints: Int, xp: Int): Pair<String?, String> = when {
    hints > 0 -> "credit" to "còn $hints lượt"
    xp >= HINT_XP -> "xp" to "$HINT_XP EXP"
    else -> null to "$HINT_XP EXP"
}

/**
 * web YenShop HintButton: uses a pack hint, else takes 50 EXP (asks once by a second tap). The server takes the
 * cost before onUse runs; one request id per tap so a retry after a dropped connection is not charged twice.
 */
@Composable
fun HintButton(label: String = "Gợi ý", enabled: Boolean = true, onUse: () -> Unit) {
    val profile = LocalProfile.current
    val api = LocalApi.current
    val go = LocalGo.current
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var busy by remember { mutableStateOf(false) }
    var confirming by remember { mutableStateOf(false) }
    LaunchedEffect(confirming) { if (confirming) { delay(5000); confirming = false } }
    if (profile.user.str("uid").isEmpty()) return
    val (pay, costLabel) = hintCost(profile.user.int("hints") ?: 0, profile.xp)
    val prefs = remember { context.getSharedPreferences("ui", 0) }
    fun toast(s: String) = Toast.makeText(context, s, Toast.LENGTH_LONG).show()
    TextButton(onClick = {
        if (pay == null) {
            toast("Cần $costLabel cho 1 lần Gợi ý (đang có ${"%,d".format(profile.xp).replace(',', '.')} EXP). Làm thêm bài để kiếm EXP, hoặc mua gói Gợi ý.")
            go("/shop"); return@TextButton
        }
        if (pay != "credit" && !prefs.getBoolean("hintPaidOk", false) && !confirming) { confirming = true; return@TextButton }
        if (confirming) prefs.edit().putBoolean("hintPaidOk", true).apply()
        confirming = false; busy = true
        val id = java.util.UUID.randomUUID().toString().replace("-", "")
        scope.launch {
            suspend fun buy(): String? = runCatching {
                Json.parseToJsonElement(api.post("/api/user/shop/buy", JsonObject(mapOf("item" to JsonPrimitive("hint_auto"),
                    "pay" to JsonPrimitive("xp"), "requestId" to JsonPrimitive(id))).toString())).obj()
            }.fold({ r -> r?.get("user").obj()?.let { profile.applyWallet(it); null } ?: r?.str("error")?.ifEmpty { null } ?: "Không mua được, thử lại sau." },
                { e -> if (e is java.net.UnknownHostException || e is java.net.SocketTimeoutException || e is java.net.ConnectException) "Mất kết nối, thử lại sau."
                    else e.message?.takeIf { it.isNotBlank() && !it.startsWith("HTTP") } ?: "Không mua được, thử lại sau." })
            var err = buy()
            if (err == "Mất kết nối, thử lại sau.") err = buy() // same id: not charged twice
            busy = false
            if (err != null) { toast(err); return@launch }
            if (pay != "credit") toast("💡 Đã trừ $costLabel")
            onUse()
        }
    }, enabled = enabled && !busy, modifier = if (confirming) Modifier.border(2.dp, Color(0xFFF59E0B), RoundedCornerShape(20.dp)) else Modifier) {
        Text("💡 " + when { busy -> "Đang mở gợi ý…"; confirming -> "Bấm lần nữa để trừ $costLabel"; else -> "$label · $costLabel" },
            color = Poko.muted, fontSize = 13.sp, fontWeight = FontWeight.Bold)
    }
}

/** web HintNote: which options the hint removed and, when written, why each is wrong. Never says the right one. */
@Composable
fun HintNote(eliminated: List<Int>, reasons: List<String>? = null) {
    if (eliminated.isEmpty()) return
    val sorted = eliminated.sorted()
    val explained = sorted.filter { reasons?.getOrNull(it)?.isNotBlank() == true }
    Column(Modifier.fillMaxWidth().padding(vertical = 4.dp).clip(RoundedCornerShape(12.dp)).background(Color(0x1FF59E0B))
        .border(1.dp, Color(0x73F59E0B), RoundedCornerShape(12.dp)).padding(horizontal = 12.dp, vertical = 8.dp)) {
        Text("💡 Gợi ý: đã loại đáp án ${sorted.joinToString(" và ") { "${it + 1}" }}, đáp án đúng nằm trong ${if (sorted.size > 1) "hai" else "các"} đáp án còn lại.",
            fontWeight = FontWeight.Bold, fontSize = 14.sp, lineHeight = 22.sp)
        explained.forEach { i -> Text("${i + 1}. ${reasons!![i]}", fontSize = 14.sp, lineHeight = 22.sp) }
    }
}

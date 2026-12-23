package app.nihongo.study.nativeapp

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import coil3.compose.AsyncImage
import kotlinx.coroutines.delay
import kotlinx.serialization.json.Json

/** web data/maintenance.ts + MaintenanceGate: the admin's maintenance window, timed by the server's clock. */
data class MaintInfo(val startsAt: Long, val endsAt: Long, val message: String)

object Maint {
    /** "off" | "scheduled" | "active" (web maintenanceState). */
    fun state(m: MaintInfo?, now: Long) = when { m == null || now >= m.endsAt -> "off"; now >= m.startsAt -> "active"; else -> "scheduled" }

    /** "1 giờ 20 phút", "15 phút", "dưới 1 phút". */
    fun durationText(ms: Long): String {
        val min = Math.ceil(maxOf(0L, ms) / 60_000.0).toLong()
        if (min < 1) return "dưới 1 phút"
        val d = min / 1440; val h = (min % 1440) / 60; val m = min % 60
        return listOfNotNull(if (d > 0) "$d ngày" else null, if (h > 0) "$h giờ" else null, if (d == 0L && m > 0) "$m phút" else null).joinToString(" ")
    }

    /** "01:00 ngày 16/12", without the day when it is today (VN time). */
    fun vnWhen(at: Long, now: Long): String {
        val vn = java.util.TimeZone.getTimeZone("Asia/Ho_Chi_Minh")
        val hm = java.text.SimpleDateFormat("HH:mm", java.util.Locale.US).apply { timeZone = vn }.format(java.util.Date(at))
        val day = { t: Long -> Profile.vnDate(java.util.Date(t)) }
        val d = day(at)
        return if (d == day(now)) hm else "$hm ngày ${d.substring(8).toInt()}/${d.substring(5, 7).toInt()}"
    }
}

/** Asks /api/maintenance on start, every minute and when the app comes back; the clock follows the server's. */
@Composable
fun rememberMaintenance(): Triple<MaintInfo?, Long, () -> Unit> {
    val api = LocalApi.current
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    var info by remember { mutableStateOf<MaintInfo?>(null) }
    var offset by remember { mutableLongStateOf(0L) }
    var now by remember { mutableLongStateOf(System.currentTimeMillis()) }
    var asks by remember { mutableIntStateOf(0) }
    LaunchedEffect(asks) {
        lifecycle.repeatOnLifecycle(Lifecycle.State.RESUMED) {
            while (true) {
                runCatching { Json.parseToJsonElement(api.get("/api/maintenance")).obj() }.getOrNull()?.takeIf { it.str("success") == "true" }?.let { d ->
                    info = d["maintenance"].obj()?.let { m ->
                        val s = Srs.parseIso(m.str("startsAt")); val e = Srs.parseIso(m.str("endsAt"))
                        if (s != null && e != null) MaintInfo(s, e, m.str("message")) else null
                    }
                    Srs.parseIso(d.str("now"))?.let { offset = it - System.currentTimeMillis() }
                }
                delay(60_000)
            }
        }
    }
    // Ticks each second within a day of the window, so the screen opens and the countdown runs on time.
    LaunchedEffect(info, offset) {
        while (info != null) { now = System.currentTimeMillis() + offset; delay(if ((info?.startsAt ?: 0) - now < 86_400_000L) 1000 else 60_000) }
    }
    return Triple(info, now) { asks++ }
}

/** web MaintenanceScreen: Poko asleep with a wrench, when it opens again, and "Thử vào lại". */
@Composable
fun MaintenanceScreen(info: MaintInfo, now: Long, onRetry: () -> Unit) {
    val ink = Color(0xFF262A4F)
    val done = (((now - info.startsAt).toFloat() / maxOf(1L, info.endsAt - info.startsAt)) * 100).coerceIn(3f, 100f)
    Box(Modifier.fillMaxSize().background(Poko.cream).verticalScroll(rememberScrollState()).padding(24.dp, 24.dp), contentAlignment = Alignment.Center) {
        Column(Modifier.widthIn(max = 440.dp).fillMaxWidth().background(Color(0xFFFFFDF8), RoundedCornerShape(28.dp)).border(2.dp, ink, RoundedCornerShape(28.dp))
            .padding(24.dp, 28.dp), horizontalAlignment = Alignment.CenterHorizontally) {
            Box {
                AsyncImage(BuildConfig.SITE + "/mail/poko/flat.png", null, Modifier.size(160.dp))
                Text("🔧", fontSize = 28.sp, modifier = Modifier.align(Alignment.BottomEnd))
                Text("zZ", fontSize = 20.sp, fontWeight = FontWeight.Black, color = Color(0xFF6B6FA8), modifier = Modifier.align(Alignment.TopEnd))
            }
            Text("BẢO TRÌ · メンテナンス中", color = ink, fontSize = 11.sp, fontWeight = FontWeight.Black, letterSpacing = 1.sp,
                modifier = Modifier.padding(top = 4.dp).clip(RoundedCornerShape(999.dp)).background(Color(0xFFFFD166)).padding(12.dp, 3.dp))
            Text("Poko đang nâng cấp app một chút", color = ink, fontSize = 22.sp, fontWeight = FontWeight.Black, textAlign = TextAlign.Center, modifier = Modifier.padding(top = 8.dp))
            Text("App tạm đóng để bảo trì. Tiến độ học của bạn vẫn được giữ nguyên, quay lại sau ít phút nhé!", color = Color(0xFF4A4F7A), fontSize = 14.sp,
                textAlign = TextAlign.Center, lineHeight = 21.sp, modifier = Modifier.padding(top = 8.dp))
            if (info.message.isNotEmpty()) Text(info.message, color = Color(0xFF5C4A1E), fontSize = 13.sp,
                modifier = Modifier.padding(top = 12.dp).fillMaxWidth().background(Color(0xFFFFF1D6), RoundedCornerShape(14.dp)).padding(12.dp, 10.dp))
            Column(Modifier.padding(top = 12.dp).fillMaxWidth().background(Color(0xFFF3F1FF), RoundedCornerShape(16.dp)).padding(14.dp, 12.dp)) {
                Row { Text("Dự kiến mở lại", fontSize = 13.sp, color = ink, modifier = Modifier.weight(1f)); Text(Maint.vnWhen(info.endsAt, now), fontSize = 15.sp, fontWeight = FontWeight.Bold, color = ink) }
                Box(Modifier.padding(vertical = 8.dp).fillMaxWidth().height(10.dp).clip(CircleShape).background(Color(0xFFDCD9F5)).a11y("Tiến độ bảo trì")) {
                    Box(Modifier.fillMaxWidth(done / 100f).fillMaxHeight().clip(CircleShape).background(Color(0xFFE5383B)))
                }
                Text("Còn khoảng ${Maint.durationText(info.endsAt - now)}", fontSize = 12.sp, color = Color(0xFF6B6FA8))
            }
            Text("Thử vào lại", color = Color.White, fontWeight = FontWeight.Black, fontSize = 15.sp, textAlign = TextAlign.Center,
                modifier = Modifier.padding(top = 16.dp).fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(Color(0xFFE5383B)).border(2.dp, ink, RoundedCornerShape(16.dp))
                    .clickable(onClick = onRetry).padding(12.dp))
            Text("Trong lúc chờ: thử nhẩm lại 5 từ vựng hôm qua xem còn nhớ không? 頑張って！", color = Color(0xFF8A8DB5), fontSize = 12.sp, textAlign = TextAlign.Center,
                modifier = Modifier.padding(top = 14.dp))
        }
    }
}

/** web MaintenanceStrip: maintenance within 24 hours (or, for an admin, the window in progress); closed until the next window. */
@Composable
fun BoxScope.MaintenanceStrip(info: MaintInfo, now: Long, admin: Boolean, onManage: () -> Unit) {
    var closed by rememberSaveable(info.startsAt) { mutableStateOf(false) }
    if (closed) return
    val active = Maint.state(info, now) == "active"
    Row(Modifier.align(Alignment.TopCenter).statusBarsPadding().padding(8.dp).widthIn(max = 680.dp).clip(RoundedCornerShape(16.dp)).background(Color(0xFFFFF4D6))
        .border(1.dp, Color(0xFF262A4F), RoundedCornerShape(16.dp)).padding(12.dp, 8.dp), verticalAlignment = Alignment.CenterVertically) {
        val b = SpanStyle(fontWeight = FontWeight.Bold)
        Text(buildAnnotatedString {
            if (admin && active) {
                append("🛠️ Đang bảo trì đến "); withStyle(b) { append(Maint.vnWhen(info.endsAt, now)) }
                append(": học viên đang thấy màn hình bảo trì, bạn là admin nên vẫn vào được. ")
                withStyle(SpanStyle(color = Color(0xFFE5383B), fontWeight = FontWeight.ExtraBold)) { append("Quản lý") }
            } else {
                append("🛠️ App sẽ bảo trì từ "); withStyle(b) { append(Maint.vnWhen(info.startsAt, now)) }
                append(" đến "); withStyle(b) { append(Maint.vnWhen(info.endsAt, now)) }
                append(" (còn ${Maint.durationText(info.startsAt - now)}). Ôn bài trước giờ đó nhé!")
            }
        }, fontSize = 12.sp, color = Color(0xFF262A4F), modifier = Modifier.weight(1f).then(if (admin && active) Modifier.clickable(onClick = onManage) else Modifier))
        Text("×", fontSize = 16.sp, color = Color(0xFF262A4F), modifier = Modifier.clip(CircleShape).clickable { closed = true }.a11y("Đóng").padding(6.dp, 0.dp))
    }
}

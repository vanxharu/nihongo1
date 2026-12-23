package app.nihongo.study.nativeapp

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Checkbox
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil3.compose.AsyncImage
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

private val TOKEN = Regex("""\{\{(\w+)(?:\|([^}]*))?\}\}""")

/** Port of the web's fillTokens: {{key|fallback}} → value; an empty value drops the whole line. */
internal fun fillTokens(text: String, vars: Map<String, String>): String {
    val drop = '\u0000'
    val out = TOKEN.replace(text) { m -> val v = vars[m.groupValues[1]]; when { v == null -> if (m.groups[2] != null) m.groupValues[2] else "[${m.groupValues[1]}]"; v.isEmpty() -> drop.toString(); else -> v } }
    return out.split('\n').filterNot { drop in it }.joinToString("\n")
}

/** The [brackets] still left to fill by hand. */
internal fun unfilled(text: String) = Regex("""\[[^\]\n]{1,40}\]""").findAll(text).map { it.value }.distinct().toList()

private val POSES = listOf("hero", "yatta", "music", "ganbaru", "ikuzo", "eh", "muri", "flat", "question", "back", "reading", "fish")
private val TONES = listOf("red" to 0xFFE5383B, "ink" to 0xFF262A4F, "yellow" to 0xFFFFC83D, "soft" to 0xFFEEF0FA)
private val REACTION_EMOJI = mapOf("like" to "👍", "love" to "❤️", "care" to "🥰", "haha" to "😆", "wow" to "😮", "sad" to "😢", "angry" to "😡")
private val WEEKDAYS = listOf("Chủ nhật", "Thứ 2", "Thứ 3", "Thứ 4", "Thứ 5", "Thứ 6", "Thứ 7")
private fun poseUrl(p: String) = "${BuildConfig.SITE}/mail/poko/${if (p in POSES) p else "hero"}.png"
private fun pv(v: Any?): JsonElement = when (v) { null -> JsonNull; is String -> JsonPrimitive(v); is Number -> JsonPrimitive(v); is Boolean -> JsonPrimitive(v); is JsonElement -> v; else -> JsonPrimitive(v.toString()) }
private fun obj(vararg pairs: Pair<String, Any?>) = pairs.associate { it.first to pv(it.second) }
private fun enc(s: String) = java.net.URLEncoder.encode(s, "UTF-8")
private val num = KeyboardOptions(keyboardType = KeyboardType.Number)

private data class Draft(val id: String? = null, val title: String = "", val body: String = "", val emoji: String = "📢", val pose: String = "hero", val kicker: String = "THÔNG BÁO",
    val tone: String = "ink", val imageUrl: String = "", val linkUrl: String = "", val linkLabel: String = "", val pinned: Boolean = false, val popup: Boolean = true,
    val repopup: Boolean = false, val boostTotal: Int = 0) {
    fun json() = obj("id" to id, "title" to title, "body" to body, "emoji" to emoji, "pose" to pose, "kicker" to kicker, "tone" to tone, "imageUrl" to imageUrl,
        "linkUrl" to linkUrl, "linkLabel" to linkLabel, "pinned" to pinned, "popup" to popup, "repopup" to repopup, "boostTotal" to boostTotal).filterValues { it != JsonNull }
}

private fun JsonObject.sum(key: String) = (this[key] as? JsonObject)?.values?.sumOf { (it as? JsonPrimitive)?.content?.toIntOrNull() ?: 0 } ?: 0
private fun draftOf(a: JsonObject) = Draft(a.str("id"), a.str("title"), a.str("body"), a.str("emoji"), a.str("pose").ifEmpty { "hero" }, a.str("kicker"), a.str("tone").ifEmpty { "red" },
    a.str("imageUrl"), a.str("linkUrl"), a.str("linkLabel"), a.str("pinned") == "true", a.str("popup") == "true", false, a.sum("boost"))

/** Admin: write / edit / pin / delete posts, templates with live numbers, schedules, daily posts, comments (AnnouncementAdminPanel). */
@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun AdminAnnouncements(modifier: Modifier) {
    val api = LocalApi.current
    val toast = rememberToast()
    val scope = rememberCoroutineScope()
    val data = rememberData(null, "data/announcement-templates.json") { e: JsonElement -> e.obj() }
    val templates = data?.get("templates").arr().mapNotNull { it.obj() }
    var list by remember { mutableStateOf<List<JsonObject>>(emptyList()) }
    var settings by remember { mutableStateOf<JsonObject?>(null) }
    var schedules by remember { mutableStateOf<List<JsonObject>>(emptyList()) }
    val vars = remember { mutableStateMapOf<String, Map<String, String>>() }
    var reload by remember { mutableIntStateOf(0) }
    var d by remember { mutableStateOf(Draft()) }
    var template by remember { mutableStateOf<JsonObject?>(null) }
    var board by remember { mutableStateOf("week") }
    var raw by remember { mutableStateOf<Pair<String, String>?>(null) }
    var filled by remember { mutableStateOf<Pair<String, String>?>(null) }
    var freq by remember { mutableStateOf("none") }
    var at by remember { mutableIntStateOf(1) }
    var hour by remember { mutableIntStateOf(9) }
    var until by remember { mutableIntStateOf(0) }
    var schedPercent by remember { mutableStateOf("20") }
    var mail by remember { mutableStateOf(false) }
    var ends by remember { mutableStateOf(false) }
    var endsAt by remember { mutableStateOf(vnAt(1, 23, 59)) }
    var sale by remember { mutableStateOf(false) }
    var salePercent by remember { mutableStateOf("30") }
    var saleUntil by remember { mutableStateOf(vnAt(3, 23, 59)) }
    // Web AutoBox: maintenance / challenge templates posted once can turn the real mode on (ModeFields MAINT0 / CHAL0).
    var maint by remember { mutableStateOf(false) }
    var mStart by remember { mutableStateOf(vnAt(1, 23)) }
    var mEnd by remember { mutableStateOf(vnAt(2, 1)) }
    var mMsg by remember { mutableStateOf("") }
    var chal by remember { mutableStateOf(false) }
    var cMetric by remember { mutableStateOf("streak") }
    var cGoal by remember { mutableStateOf("7") }
    var cStart by remember { mutableStateOf("") }
    var cEnd by remember { mutableStateOf(vnAt(6, 23, 59)) }
    var cFrame by remember { mutableStateOf(CHALLENGE_FRAMES[0].first) }
    var cEmoji by remember { mutableStateOf("🏆") }
    var cTitle by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var sure by remember { mutableStateOf("") }
    var openComments by remember { mutableStateOf<String?>(null) }
    val holes = remember { mutableStateMapOf<String, String>() }

    LaunchedEffect(reload) {
        runCatching { api.admin("/api/admin/announcements") }.onSuccess { list = it["announcements"].arr().mapNotNull { a -> a.obj() }; settings = it["settings"].obj() }.onFailure { toast(it.friendly("Không tải được thông báo.")) }
        runCatching { api.admin("/api/admin/announcement-schedules") }.onSuccess { schedules = it["schedules"].arr().mapNotNull { s -> s.obj() } }
    }
    LaunchedEffect(Unit) {
        for (b in listOf("week", "month")) runCatching { api.admin("/api/admin/announcements/vars?board=$b") }.onSuccess { r ->
            vars[b] = r["vars"].obj()?.mapValues { (it.value as? JsonPrimitive)?.content.orEmpty() }.orEmpty()
        }
    }
    val t = template
    val isSale = t?.str("sale") == "true"
    // Sale templates posted once preview the sale that will be turned on.
    val maintOn = t?.str("maintenance") == "true" && maint && freq == "none"
    val chalOn = t?.str("challenge") == "true" && chal && freq == "none"
    fun nowIso() = Srs.iso(java.util.Date())
    fun extra(): Map<String, String> = when {
        maintOn -> modeFillVars((vnToIso(mStart) ?: nowIso()) to (vnToIso(mEnd) ?: ""), null)
        chalOn -> vnToIso(cEnd)?.let { modeFillVars(null, listOf(cMetric, cGoal, vnToIso(cStart) ?: nowIso(), it, cFrame)) } ?: emptyMap()
        isSale && freq == "none" && sale -> mapOf("percent" to salePercent, "sale_until" to saleUntil)
        else -> emptyMap()
    }
    fun fill(r: Pair<String, String>, b: String = board): Pair<String, String> { val all = vars[b].orEmpty() + extra(); return fillTokens(r.first, all) to fillTokens(r.second, all) }
    fun refill(b: String = board) {
        val r = raw ?: return; val f0 = filled ?: return
        val f = fill(r, b)
        d = d.copy(title = if (d.title == f0.first) f.first else d.title, body = if (d.body == f0.second) f.second else d.body)
        filled = f
    }
    LaunchedEffect(vars.size) { refill() }
    fun reset() { d = Draft(); template = null; raw = null; filled = null; freq = "none"; mail = false; ends = false; sale = false; maint = false; chal = false; holes.clear() }
    fun apply(tp: JsonObject) {
        template = tp
        sale = tp.str("sale") == "true"; salePercent = vars["week"]?.get("percent")?.ifEmpty { null } ?: "30"
        maint = tp.str("maintenance") == "true"; mStart = vnAt(1, 23); mEnd = vnAt(2, 1); mMsg = ""
        chal = tp.str("challenge") == "true"; cMetric = "streak"; cGoal = "7"; cStart = ""; cEnd = vnAt(6, 23, 59); cFrame = CHALLENGE_FRAMES[0].first; cEmoji = "🏆"; cTitle = ""
        mail = tp.str("mail") == "true"; ends = tp.str("ends") == "true"; endsAt = vnAt(if (tp.str("id") == "event") 6 else 1, 23, 59)
        val r = tp.str("title") to tp.str("body"); raw = r
        val f = fill(r); filled = f
        d = Draft(title = f.first, body = f.second, emoji = tp.str("emoji"), pose = tp.str("pose"), kicker = tp.str("kicker"), tone = tp.str("tone"),
            linkUrl = tp.str("linkUrl"), linkLabel = tp.str("linkLabel"), pinned = tp.str("pinned") == "true")
    }
    val saleOn = isSale && sale
    val timed = saleOn || maintOn || chalOn
    val cGoalN = cGoal.toIntOrNull() ?: 0
    val autoSummary = buildList {
        if (saleOn) add("bật giảm $salePercent% VIP đến $saleUntil")
        if (maintOn) add("bật bảo trì ${if (mStart.isBlank()) "ngay" else "từ $mStart"} đến $mEnd")
        if (chalOn) add("tạo thử thách \"${goalText(cMetric, cGoalN)}\" đến $cEnd")
        if (mail) add("gửi mail cho học viên")
        if (!timed && ends) add("tự kết thúc lúc $endsAt")
    }
    val badTime = (saleOn && vnToIso(saleUntil) == null) || (!timed && ends && vnToIso(endsAt) == null) ||
        (maintOn && ((mStart.isNotBlank() && vnToIso(mStart) == null) || vnToIso(mEnd) == null)) ||
        (chalOn && ((cStart.isNotBlank() && vnToIso(cStart) == null) || vnToIso(cEnd) == null || cGoalN < 1 || cGoalN > (METRICS.first { it[0] == cMetric }[4] as Int)))

    fun save(draft: Draft, confirm: Boolean = true, done: () -> Unit = {}) {
        val fresh = draft.id == null
        if (fresh && confirm && autoSummary.isNotEmpty() && sure != "post") { sure = "post"; return }
        sure = ""; busy = true
        scope.launch {
            val auto = obj("mail" to mail) + (if (saleOn) obj("sale" to JsonObject(obj("percent" to (salePercent.toIntOrNull() ?: 0), "until" to vnToIso(saleUntil)))) else emptyMap()) +
                (if (maintOn) obj("maintenance" to JsonObject(obj("startsAt" to (vnToIso(mStart) ?: ""), "endsAt" to vnToIso(mEnd), "message" to mMsg.trim()))) else emptyMap()) +
                (if (chalOn) obj("challenge" to JsonObject(obj("title" to cTitle.trim(), "emoji" to cEmoji, "metric" to cMetric, "goal" to cGoalN, "startsAt" to (vnToIso(cStart) ?: ""),
                    "endsAt" to vnToIso(cEnd), "frame" to cFrame))) else emptyMap()) +
                (if (!timed && ends) obj("endsAt" to vnToIso(endsAt)) else emptyMap())
            runCatching { api.admin("/api/admin/announcements", if (fresh) draft.json() + obj("templateId" to (t?.str("id") ?: ""), "auto" to JsonObject(auto)) else draft.json()) }
                .onSuccess { r ->
                    val a = r["auto"].obj()
                    val m = a?.get("mail")
                    val parts = listOfNotNull(a?.get("sale").obj()?.let { "đã bật giảm ${it.int("percent")}% VIP" },
                        when { m == null || m is JsonNull -> null; (m as? JsonPrimitive)?.content == "sale" -> "mail mở bán đã gửi"; m is JsonObject -> "đã gửi ${m.int("sent") ?: 0}/${m.int("total") ?: 0} mail"; else -> null },
                        a?.get("maintenance").obj()?.let { "đã hẹn bảo trì ${vnDateTime(it.str("startsAt"))} – ${vnDateTime(it.str("endsAt"))}" },
                        a?.get("challenge").obj()?.let { "đã tạo thử thách \"${it.str("title")}\"" },
                        a.str("endsAt").takeIf { it.isNotEmpty() }?.let { "tự kết thúc ${vnDateTime(it)}" })
                    toast(if (!fresh) "Đã lưu ✓" else "Đã đăng thông báo ✓" + parts.joinToString("") { " · $it" })
                    r.str("autoError").takeIf { it.isNotEmpty() }?.let(toast)
                    done(); reload++
                }.onFailure { toast(it.friendly()) }
            busy = false
        }
    }
    fun saveSchedule() {
        val r0 = raw; val f0 = filled
        val post = d.copy(title = if (r0 != null && f0 != null && d.title == f0.first) r0.first else d.title, body = if (r0 != null && f0 != null && d.body == f0.second) r0.second else d.body)
        busy = true
        scope.launch {
            runCatching { api.admin("/api/admin/announcement-schedules", obj("templateId" to (t?.str("id") ?: ""), "board" to board, "post" to JsonObject(post.json()),
                "percent" to (if (isSale) schedPercent.toIntOrNull() ?: 0 else 0), "mail" to mail,
                "rule" to JsonObject(obj("freq" to freq, "at" to at, "hour" to hour) + if (isSale) obj("until" to until) else emptyMap()))) }
                .onSuccess { toast("Đã lưu lịch đăng ✓"); reset(); reload++ }.onFailure { toast(it.friendly()) }
            busy = false
        }
    }
    fun call(path: String, b: Map<String, JsonElement>? = emptyMap(), ok: (JsonObject) -> Unit = {}) = scope.launch {
        runCatching { api.admin(path, b) }.onSuccess { ok(it); reload++ }.onFailure { toast(it.friendly()) }
    }
    val primary = ButtonDefaults.buttonColors(containerColor = Poko.brand)

    Column(modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Section(if (d.id != null) "Sửa thông báo" else "Đăng thông báo mới") {
            if (d.id != null) TextButton({ reset() }) { Text("Huỷ sửa") }
            else {
                Text("Chọn mẫu: số liệu thật tự điền; chữ còn trong [ngoặc vuông] thì điền bên dưới", color = Poko.muted, fontSize = 12.sp)
                FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    templates.forEach { tp -> WebChip(t?.str("id") == tp.str("id"), "${tp.str("emoji")} ${tp.str("name")}") { apply(tp) } }
                }
            }
            if (t?.str("board") == "true") Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                Text("Lấy top 3 từ", fontSize = 12.sp)
                listOf("week" to "Bảng tuần", "month" to "Bảng tháng").forEach { (b, l) -> WebChip(board == b, l) { board = b; refill(b) } }
            }
            OutlinedTextField(d.title, { d = d.copy(title = it.take(120)) }, label = { Text("Tiêu đề") }, modifier = Modifier.fillMaxWidth())
            OutlinedTextField(d.body, { d = d.copy(body = it.take(3000)) }, label = { Text("Nội dung") }, placeholder = { Text("Dòng trống = đoạn mới, **đậm**, '- ' = gạch đầu dòng") }, minLines = 5, modifier = Modifier.fillMaxWidth())
            unfilled("${d.title}\n${d.body}").takeIf { it.isNotEmpty() }?.let { hs ->
                Text("Điền nhanh chỗ trống (${hs.size}): bấm ✓ là thay vào tiêu đề và nội dung", color = Poko.brandDeep, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                hs.forEach { h ->
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        OutlinedTextField(holes[h] ?: "", { holes[h] = it }, label = { Text(h) }, singleLine = true, modifier = Modifier.weight(1f))
                        TextButton({
                            val v = holes[h]?.trim().orEmpty(); if (v.isEmpty()) return@TextButton
                            fun f(s: String) = s.split(h).joinToString(v)
                            d = d.copy(title = f(d.title), body = f(d.body)); raw = raw?.let { f(it.first) to f(it.second) }; filled = filled?.let { f(it.first) to f(it.second) }; holes.remove(h)
                        }) { Text("✓") }
                    }
                }
            }
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                OutlinedTextField(d.kicker, { d = d.copy(kicker = it.uppercase().take(24)) }, label = { Text("Nhãn") }, singleLine = true, modifier = Modifier.weight(1f))
                TONES.forEach { (tone, c) -> Box(Modifier.size(30.dp).background(Color(c), CircleShape).border(if (d.tone == tone) 3.dp else 1.dp, if (d.tone == tone) Poko.brandDeep else Poko.muted, CircleShape).clickable { d = d.copy(tone = tone) }) }
            }
            Text("Sticker Poko", color = Poko.muted, fontSize = 12.sp)
            FlowRow(horizontalArrangement = Arrangement.spacedBy(4.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                POSES.forEach { p -> AsyncImage(poseUrl(p), p, Modifier.size(44.dp).border(2.dp, if (d.pose == p) Poko.brandDeep else Color.Transparent, RoundedCornerShape(8.dp)).clickable { d = d.copy(pose = p) }.padding(2.dp)) }
            }
            OutlinedTextField(d.imageUrl, { d = d.copy(imageUrl = it) }, label = { Text("Ảnh thay sticker (không bắt buộc)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(d.linkUrl, { d = d.copy(linkUrl = it) }, label = { Text("Link nút") }, singleLine = true, modifier = Modifier.weight(0.6f))
                OutlinedTextField(d.linkLabel, { d = d.copy(linkLabel = it) }, label = { Text("Chữ trên nút") }, singleLine = true, modifier = Modifier.weight(0.4f))
            }
            OutlinedTextField(if (d.boostTotal == 0) "" else d.boostTotal.toString(), { d = d.copy(boostTotal = (it.filter(Char::isDigit).toIntOrNull() ?: 0).coerceAtMost(100_000)) },
                label = { Text("Cảm xúc ảo cộng thêm (học viên chỉ thấy tổng)") }, singleLine = true, keyboardOptions = num, modifier = Modifier.fillMaxWidth())
            Row(verticalAlignment = Alignment.CenterVertically) { Checkbox(d.popup, { d = d.copy(popup = it) }); Text("Hiện cửa sổ khi học viên mở app", fontSize = 13.sp) }
            Row(verticalAlignment = Alignment.CenterVertically) { Checkbox(d.pinned, { d = d.copy(pinned = it) }); Text("Ghim lên đầu bảng tin", fontSize = 13.sp) }
            if (d.id != null && d.popup) Row(verticalAlignment = Alignment.CenterVertically) { Checkbox(d.repopup, { d = d.copy(repopup = it) }); Text("Hiện lại cửa sổ cho cả người đã xem", fontSize = 13.sp) }

            if (d.id == null && t != null) {
                Text("Lặp lại", fontWeight = FontWeight.Bold, fontSize = 13.sp)
                FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    listOf("none" to "Đăng 1 lần", "weekly" to "Hàng tuần", "monthly" to "Hàng tháng").forEach { (f, l) -> WebChip(freq == f, l) { freq = f; at = 1; until = if (f == "weekly") 0 else 1; refill() } }
                }
                if (freq != "none") {
                    val days = if (freq == "weekly") WEEKDAYS.indices.map { it to WEEKDAYS[it] } else (1..31).map { it to "Ngày $it" }
                    Text(if (isSale) "Mở đợt" else "Đăng vào", fontSize = 12.sp, color = Poko.muted)
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(4.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) { days.forEach { (v, l) -> WebChip(at == v, l) { at = v } } }
                    NumPick("Lúc (giờ VN, 0–23)", hour) { hour = it.coerceIn(0, 23) }
                    if (isSale) {
                        Text("Đến hết", fontSize = 12.sp, color = Poko.muted)
                        FlowRow(horizontalArrangement = Arrangement.spacedBy(4.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) { days.forEach { (v, l) -> WebChip(until == v, l) { until = v } } }
                        OutlinedTextField(schedPercent, { schedPercent = it.filter(Char::isDigit) }, label = { Text("Giảm % mọi gói VIP") }, singleLine = true, keyboardOptions = num, modifier = Modifier.fillMaxWidth())
                    }
                    Text(if (isSale) "Tới giờ: tự bật giảm giá VIP, đăng bài và gửi mail mở bán. Hết đợt: tự bỏ ghim, giá về như cũ." else "Tới giờ Poko tự điền số liệu mới nhất rồi đăng. Còn chỗ [ngoặc vuông] thì không đăng và báo Telegram.", color = Poko.muted, fontSize = 12.sp)
                }
            }
            if (d.id == null) {
                Text(if (freq == "none") "Khi đăng, Poko tự làm luôn" else "Mỗi lần lịch đăng, Poko tự làm luôn", fontWeight = FontWeight.Bold, fontSize = 13.sp)
                if (isSale && freq == "none") {
                    Row(verticalAlignment = Alignment.CenterVertically) { Checkbox(sale, { sale = it; refill() }); Text("Bật giảm giá VIP thật", fontSize = 13.sp) }
                    if (sale) Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedTextField(salePercent, { salePercent = it.filter(Char::isDigit); refill() }, label = { Text("Giảm %") }, singleLine = true, keyboardOptions = num, modifier = Modifier.weight(0.35f))
                        OutlinedTextField(saleUntil, { saleUntil = it; refill() }, label = { Text("Đến (dd/MM/yyyy HH:mm)") }, singleLine = true, isError = vnToIso(saleUntil) == null, modifier = Modifier.weight(0.65f))
                    }
                }
                if (t?.str("maintenance") == "true" && freq == "none") {
                    Row(verticalAlignment = Alignment.CenterVertically) { Checkbox(maint, { maint = it; refill() }); Text("Bật chế độ bảo trì thật (học viên thấy màn hình bảo trì có Poko trong khung giờ này, admin vẫn vào được)", fontSize = 13.sp) }
                    if (maint) {
                        OutlinedTextField(mStart, { mStart = it; refill() }, label = { Text("Từ (dd/MM/yyyy HH:mm, trống = ngay)") }, singleLine = true, isError = mStart.isNotBlank() && vnToIso(mStart) == null, modifier = Modifier.fillMaxWidth())
                        if (mStart.isBlank()) Text("Bỏ trống giờ bắt đầu = bảo trì ngay khi lưu.", color = Poko.brandDeep, fontSize = 12.sp) else TextButton({ mStart = ""; refill() }) { Text("Bắt đầu ngay") }
                        OutlinedTextField(mEnd, { mEnd = it; refill() }, label = { Text("Đến") }, singleLine = true, isError = vnToIso(mEnd) == null, modifier = Modifier.fillMaxWidth())
                        WebField(mMsg, { mMsg = it.take(200) }, "Lời nhắn thêm trên màn hình bảo trì (không bắt buộc), vd: Nâng cấp máy chủ cho kỳ thi JLPT", fontSize = 14)
                        Text("Hết giờ app tự mở lại, bài tự ghi \"(Đã xong)\". Xoá bài này là huỷ luôn lịch bảo trì. Lịch bảo trì cũ (nếu có) sẽ bị thay.", color = Poko.muted, fontSize = 12.sp)
                    }
                }
                if (t?.str("challenge") == "true" && freq == "none") {
                    Row(verticalAlignment = Alignment.CenterVertically) { Checkbox(chal, { chal = it; refill() }); Text("Tạo thử thách thật (học viên thấy tiến độ ở trang chủ, hoàn thành nhận khung + huy hiệu)", fontSize = 13.sp) }
                    if (chal) {
                        FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) { METRICS.forEach { mm -> WebChip(cMetric == mm[0], mm[1] as String) { cMetric = mm[0] as String; cGoal = mm[3].toString(); refill() } } }
                        val mx = METRICS.first { it[0] == cMetric }
                        OutlinedTextField(cGoal, { cGoal = it.filter(Char::isDigit); refill() }, label = { Text("Mục tiêu (${mx[2]}, tối đa ${mx[4]})") }, singleLine = true, keyboardOptions = num, isError = cGoalN < 1 || cGoalN > (mx[4] as Int), modifier = Modifier.fillMaxWidth())
                        OutlinedTextField(cStart, { cStart = it; refill() }, label = { Text("Từ (dd/MM/yyyy HH:mm, trống = ngay)") }, singleLine = true, isError = cStart.isNotBlank() && vnToIso(cStart) == null, modifier = Modifier.fillMaxWidth())
                        OutlinedTextField(cEnd, { cEnd = it; refill() }, label = { Text("Đến") }, singleLine = true, isError = vnToIso(cEnd) == null, modifier = Modifier.fillMaxWidth())
                        FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) { CHALLENGE_FRAMES.forEach { (id, l) -> WebChip(cFrame == id, l) { cFrame = id; refill() } } }
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            OutlinedTextField(cEmoji, { cEmoji = it.take(4) }, label = { Text("Biểu tượng") }, singleLine = true, modifier = Modifier.weight(0.3f))
                            OutlinedTextField(cTitle, { cTitle = it.take(60) }, label = { Text("Tên thử thách") }, placeholder = { Text(goalText(cMetric, cGoalN).replaceFirstChar { it.uppercase() }) }, singleLine = true, modifier = Modifier.weight(0.7f))
                        }
                        Text("Hết hạn bài tự kết thúc. Kết thúc sớm hoặc xem số người hoàn thành ở Quản trị → Bảo trì & thử thách.", color = Poko.muted, fontSize = 12.sp)
                    }
                }
                Row(verticalAlignment = Alignment.CenterVertically) { Checkbox(mail, { mail = it }); Text("Gửi mail cho học viên", fontSize = 13.sp) }
                if (freq == "none" && !timed) {
                    Row(verticalAlignment = Alignment.CenterVertically) { Checkbox(ends, { ends = it }); Text("Tự kết thúc (bỏ ghim, tắt cửa sổ)", fontSize = 13.sp) }
                    if (ends) OutlinedTextField(endsAt, { endsAt = it }, label = { Text("Lúc (dd/MM/yyyy HH:mm)") }, singleLine = true, isError = vnToIso(endsAt) == null, modifier = Modifier.fillMaxWidth())
                }
            }
            if (sure == "post") Text("Đăng thông báo và ${autoSummary.joinToString(", ")}? Bấm lần nữa để xác nhận.", color = Poko.brandDeep, fontSize = 13.sp)
            val ready = !busy && d.title.isNotBlank() && d.body.isNotBlank()
            if (freq != "none" && d.id == null) Button({ saveSchedule() }, enabled = ready, colors = primary) { Text(if (busy) "Đang lưu…" else "Lưu lịch đăng tự động") }
            else Button({ save(d) { reset() } }, enabled = ready && !badTime, colors = primary) {
                Text(if (busy) "Đang đăng…" else if (d.id != null) "Lưu thay đổi" else if (autoSummary.isNotEmpty()) "Đăng thông báo + ${autoSummary.size} việc tự động" else "Đăng thông báo")
            }
        }

        if (schedules.isNotEmpty()) Section("Lịch đăng tự động (${schedules.size})") {
            schedules.forEach { s ->
                val id = s.str("id"); val on = s.str("on") == "true"
                Column(Modifier.padding(vertical = 6.dp)) {
                    Text(s.str("name"), fontWeight = FontWeight.Bold)
                    Text("${s.str("when")}${s.int("percent")?.takeIf { it > 0 }?.let { " · giảm $it% VIP" } ?: ""} · ${if (on) "Lần tới: ${vnDateTime(s.str("next"))}" else "Đang tắt"}", fontSize = 12.sp, color = Poko.muted)
                    val p = s["preview"].obj()
                    Text("Nếu đăng lúc đó: ${p.str("title")}", fontSize = 12.sp)
                    p.strs("missing").takeIf { it.isNotEmpty() }?.let { Text("Chưa điền được ${it.joinToString(", ")}: tới giờ sẽ không đăng.", color = Poko.brandDeep, fontSize = 12.sp) }
                    Row {
                        TextButton({ call("/api/admin/announcement-schedules/${enc(id)}/toggle", obj("on" to !on)) }) { Text(if (on) "Tắt" else "Bật") }
                        TextButton({ if (sure != "sdel:$id") sure = "sdel:$id" else { sure = ""; call("/api/admin/announcement-schedules/${enc(id)}/delete") { toast("Đã xoá lịch") } } }) {
                            Text(if (sure == "sdel:$id") "Bấm lần nữa để xoá" else "Xoá", color = Poko.brandDeep)
                        }
                    }
                }
            }
        }

        DailyPosts(data?.get("daily").arr().mapNotNull { it.obj() }) { reload++ }

        settings?.let { st ->
            Section("Cài đặt bảng tin") {
                @Composable fun toggle(key: String, label: String, default: Boolean) = Row(verticalAlignment = Alignment.CenterVertically) {
                    val on = st.str(key).let { if (it.isEmpty()) default else it == "true" }
                    Checkbox(on, { v -> val next = JsonObject(st + (key to JsonPrimitive(v))); settings = next; call("/api/admin/announcements-settings", next) { toast("Đã lưu ✓") } })
                    Text(label, fontSize = 13.sp)
                }
                toggle("commentsEnabled", "Cho học viên bình luận", true)
                toggle("notifyComments", "Báo bình luận mới về Telegram", false)
                toggle("autoHonor", "Chốt top tuần / tháng xong thì tự đăng bài Vinh danh", true)
            }
        }

        Text("Đã đăng (${list.size})", fontWeight = FontWeight.Bold, fontSize = 15.sp)
        list.forEach { a ->
            val id = a.str("id")
            Card {
                Row {
                    AsyncImage(poseUrl(a.str("pose")), null, Modifier.size(44.dp))
                    Column(Modifier.weight(1f).padding(start = 8.dp)) {
                        Text(a.str("title"), fontWeight = FontWeight.Bold, fontSize = 14.sp)
                        Text(listOfNotNull("📌 Ghim".takeIf { a.str("pinned") == "true" }, "🪟 Cửa sổ".takeIf { a.str("popup") == "true" }, "🗞️ Tự đăng".takeIf { a.str("daily").isNotEmpty() && a.str("daily") != "false" }).joinToString(" · "), fontSize = 11.sp, color = Poko.brandDeep)
                        val au = a["auto"].obj()
                        au?.get("sale").obj()?.let { Text("🏷️ Giảm ${it.int("percent")}% VIP đến ${vnDateTime(it.str("until"))}", fontSize = 11.sp) }
                        au.str("endsAt").takeIf { it.isNotEmpty() }?.let { Text(if (au.str("ended") == "true") "🏁 Đã kết thúc" else "⏰ Tự kết thúc ${vnDateTime(it)}", fontSize = 11.sp) }
                        Text(a.str("body"), maxLines = 2, color = Poko.muted, fontSize = 12.sp)
                        val boost = a.sum("boost")
                        Text("${vnDateTime(a.str("createdAt"))} · ${a.sum("reactions")} cảm xúc thật${if (boost > 0) " (+$boost ảo)" else ""} " +
                            REACTION_EMOJI.mapNotNull { (k, e) -> a["reactions"].obj().int(k)?.takeIf { it > 0 }?.let { "$e $it" } }.joinToString(" ") + " · ${a.int("commentCount") ?: 0} bình luận", fontSize = 11.sp, color = Poko.muted)
                    }
                }
                FlowRow(horizontalArrangement = Arrangement.spacedBy(2.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    TextButton({ reset(); d = draftOf(a) }) { Text("Sửa") }
                    TextButton({ save(draftOf(a).copy(pinned = a.str("pinned") != "true"), confirm = false) }, enabled = !busy) { Text(if (a.str("pinned") == "true") "Bỏ ghim" else "Ghim") }
                    TextButton({ openComments = if (openComments == id) null else id }) { Text("Bình luận (${a.int("commentCount") ?: 0})") }
                    TextButton({
                        if (sure != "del:$id") { sure = "del:$id"; return@TextButton }
                        sure = ""
                        call("/api/admin/announcements/${enc(id)}/delete") { r -> toast(when { r.str("saleOff") == "true" -> "Đã xoá · đã tắt đợt giảm giá VIP đi kèm"; r.str("maintenanceOff") == "true" -> "Đã xoá · đã huỷ lịch bảo trì đi kèm"; r.str("challengeKept") == "true" -> "Đã xoá bài · thử thách vẫn chạy"; else -> "Đã xoá" }) }
                    }) { Text(if (sure == "del:$id") "Bấm lần nữa: xoá cả cảm xúc, bình luận" else "Xoá", color = Poko.brandDeep) }
                }
                if (openComments == id) Comments(id) { reload++ }
            }
        }
    }
}

@Composable
private fun NumPick(label: String, value: Int, onChange: (Int) -> Unit) {
    var text by remember(value) { mutableStateOf(value.toString()) }
    OutlinedTextField(text, { v -> text = v.filter(Char::isDigit).take(2); text.toIntOrNull()?.let(onChange) }, label = { Text(label) }, singleLine = true, keyboardOptions = num, modifier = Modifier.fillMaxWidth())
}

/** Comment moderation: list, delete, reply as admin (/api/announcements/{id}/comments). */
@Composable
private fun Comments(id: String, onChanged: () -> Unit) {
    val api = LocalApi.current
    val toast = rememberToast()
    val scope = rememberCoroutineScope()
    var list by remember { mutableStateOf<List<JsonObject>?>(null) }
    var reply by remember { mutableStateOf("") }
    var n by remember { mutableIntStateOf(0) }
    LaunchedEffect(n) { runCatching { api.admin("/api/announcements/${enc(id)}/comments") }.onSuccess { list = it["comments"].arr().mapNotNull { c -> c.obj() } }.onFailure { toast(it.friendly()) } }
    fun go(path: String, b: Map<String, JsonElement>) = scope.launch { runCatching { api.admin(path, b) }.onSuccess { n++; onChanged() }.onFailure { toast(it.friendly()) } }
    Column(Modifier.padding(top = 6.dp)) {
        val l = list
        if (l == null) Text("Đang tải…", color = Poko.muted, fontSize = 12.sp)
        else if (l.isEmpty()) Text("Chưa có bình luận.", color = Poko.muted, fontSize = 12.sp)
        l.orEmpty().forEach { c ->
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text("${c.str("name")} · ${vnDateTime(c.str("at"))}", fontWeight = FontWeight.Bold, fontSize = 12.sp, color = if (c.str("isAdmin") == "true") Poko.brandDeep else Color.Unspecified)
                    Text(c.str("text"), fontSize = 13.sp)
                }
                TextButton({ go("/api/announcements/${enc(id)}/comments/${enc(c.str("id"))}/delete", emptyMap()) }) { Text("Xoá", color = Poko.brandDeep) }
            }
        }
        Row(verticalAlignment = Alignment.CenterVertically) {
            WebField(reply, { reply = it.take(500) }, "Trả lời với tư cách admin…", Modifier.weight(1f), fontSize = 14)
            TextButton({ go("/api/announcements/${enc(id)}/comments", obj("text" to reply.trim())); reply = "" }, enabled = reply.isNotBlank()) { Text("Gửi") }
        }
    }
}

/** Daily automatic posts: per day count, hours, topics, AI rewrite, keep days, exam milestones (DailyPostsBox). */
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun DailyPosts(topics: List<JsonObject>, onPosted: () -> Unit) {
    val api = LocalApi.current
    val toast = rememberToast()
    val scope = rememberCoroutineScope()
    var s by remember { mutableStateOf<JsonObject?>(null) }
    var plan by remember { mutableStateOf<List<JsonObject>>(emptyList()) }
    var busy by remember { mutableStateOf("") }
    var preview by remember { mutableStateOf<JsonObject?>(null) }
    var msDate by remember { mutableStateOf("") }
    var msText by remember { mutableStateOf("") }
    suspend fun load() { runCatching { api.admin("/api/admin/daily-posts") }.onSuccess { s = it["settings"].obj(); plan = it["plan"].arr().mapNotNull { p -> p.obj() } } }
    LaunchedEffect(Unit) { load() }
    fun save(next: JsonObject) { s = next; scope.launch { runCatching { api.admin("/api/admin/daily-posts", next) }.onSuccess { s = it["settings"].obj() ?: next; load() }.onFailure { toast(it.friendly("Không lưu được")) } } }
    val st = s ?: return
    val hours = st["hours"].arr().mapNotNull { (it as? JsonPrimitive)?.content?.toIntOrNull() }
    fun withHours(h: List<Int>) = JsonObject(st + ("hours" to JsonArray(h.map(::JsonPrimitive))))
    val milestones = st["milestones"].arr().mapNotNull { it.obj() }
    Section("Tự đăng bài mỗi ngày") {
        Row(verticalAlignment = Alignment.CenterVertically) { Checkbox(st.str("on") == "true", { save(JsonObject(st + ("on" to JsonPrimitive(it)))) }); Text(if (st.str("on") == "true") "Đang bật" else "Đang tắt", fontSize = 13.sp, fontWeight = FontWeight.Bold) }
        Text("Bài tự đăng không ghim, không bật cửa sổ, không gửi mail.", color = Poko.muted, fontSize = 12.sp)
        Text("Số bài mỗi ngày", fontSize = 12.sp)
        Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
            (1..5).forEach { n -> WebChip(hours.size == n, "$n") {
                val h = hours.toMutableList(); val spare = listOf(8, 12, 19, 21, 10, 15, 17).filter { it !in h }.toMutableList()
                while (h.size < n) h.add(spare.removeFirstOrNull() ?: 0); save(withHours(h.take(n)))
            } }
        }
        hours.forEachIndexed { i, h -> NumPick("Giờ đăng bài ${i + 1} (giờ VN)", h) { v -> if (hours.withIndex().any { (j, x) -> j != i && x == v }) toast("Giờ này đã có bài khác") else save(withHours(hours.mapIndexed { j, x -> if (j == i) v.coerceIn(0, 23) else x })) } }
        Text("Chủ đề (xoay vòng mỗi ngày)", fontWeight = FontWeight.Bold, fontSize = 13.sp)
        val on = st["topics"].obj()
        topics.forEach { tp ->
            val id = tp.str("id")
            Row(verticalAlignment = Alignment.CenterVertically) {
                Checkbox(on.str(id) == "true", { v -> save(JsonObject(st + ("topics" to JsonObject((on ?: JsonObject(emptyMap())) + (id to JsonPrimitive(v)))))) })
                Column(Modifier.weight(1f)) { Text("${tp.str("emoji")} ${tp.str("name")}", fontSize = 13.sp, fontWeight = FontWeight.Bold); Text(tp.str("hint"), fontSize = 11.sp, color = Poko.muted) }
            }
            Row {
                listOf("preview" to "Xem thử", "post" to "Đăng ngay").forEach { (action, label) ->
                    TextButton({
                        busy = "$action-$id"
                        scope.launch {
                            runCatching { api.admin("/api/admin/daily-posts/$action", obj("topic" to id)) }.onSuccess { preview = it["post"].obj(); if (action == "post") { toast("Đã đăng lên bảng tin"); onPosted() } }.onFailure { toast(it.friendly()) }
                            busy = ""
                        }
                    }, enabled = busy.isEmpty()) { Text(if (busy == "$action-$id") "Đang làm…" else label) }
                }
            }
        }
        Row(verticalAlignment = Alignment.CenterVertically) { Checkbox(st.str("ai") == "true", { save(JsonObject(st + ("ai" to JsonPrimitive(it)))) }); Text("Cho AI viết lại bài cho tự nhiên", fontSize = 13.sp) }
        NumPick("Tự xoá bài sau (ngày, 0 = không xoá, tối đa 14)", st.int("keepDays") ?: 0) { save(JsonObject(st + ("keepDays" to JsonPrimitive(it.coerceIn(0, 14))))) }
        Text("Mốc kỳ thi tự nhập (${milestones.size}/20)", fontWeight = FontWeight.Bold, fontSize = 13.sp)
        milestones.forEachIndexed { i, m ->
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("${m.str("date").split('-').reversed().joinToString("/")} · ${m.str("text")}", fontSize = 12.sp, modifier = Modifier.weight(1f))
                TextButton({ save(JsonObject(st + ("milestones" to JsonArray(milestones.filterIndexed { j, _ -> j != i })))) }) { Text("Xoá", color = Poko.brandDeep) }
            }
        }
        if (milestones.size < 20) {
            val iso = runCatching { java.text.SimpleDateFormat("dd/MM/yyyy", java.util.Locale.ROOT).apply { isLenient = false }.parse(msDate.trim())!!.let { java.text.SimpleDateFormat("yyyy-MM-dd", java.util.Locale.ROOT).format(it) } }.getOrNull()
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                OutlinedTextField(msDate, { msDate = it }, label = { Text("dd/MM/yyyy") }, singleLine = true, isError = msDate.isNotBlank() && iso == null, modifier = Modifier.weight(0.35f))
                OutlinedTextField(msText, { msText = it.take(160) }, label = { Text("Nội dung mốc") }, singleLine = true, modifier = Modifier.weight(0.65f))
            }
            TextButton({ save(JsonObject(st + ("milestones" to JsonArray(milestones + JsonObject(obj("date" to iso, "text" to msText.trim())))))); msDate = ""; msText = "" }, enabled = iso != null && msText.isNotBlank()) { Text("Thêm mốc") }
        }
        if (plan.isNotEmpty()) Text("Hôm nay ${if (st.str("on") == "true") "sẽ đăng" else "(nếu bật)"}: " + plan.joinToString(" · ") { p -> "${p.int("hour")}h ${topics.firstOrNull { it.str("id") == p.str("topic") }?.str("name") ?: p.str("topic")}" }, fontSize = 12.sp)
        preview?.let { p ->
            Card {
                Row { Text("Bài ${topics.firstOrNull { it.str("id") == p.str("topic") }?.str("name") ?: ""} · ${if (p.str("by") == "ai") "AI viết" else "bản soạn sẵn"}", fontSize = 12.sp, color = Poko.muted, modifier = Modifier.weight(1f)); TextButton({ preview = null }) { Text("Đóng") } }
                Text(p.str("title"), fontWeight = FontWeight.Bold)
                Text(p.str("body").replace("**", ""), fontSize = 13.sp)
            }
        }
    }
}

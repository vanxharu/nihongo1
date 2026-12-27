package app.nihongo.study.nativeapp

import android.content.Intent
import android.net.Uri
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.draw.clip
import androidx.compose.ui.Alignment
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.clickable
import androidx.compose.foundation.background
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import kotlinx.serialization.json.JsonObject
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics

/** A section of the app reached from "Thêm"; [screen] is null while it is still being rewritten. */
/** A Menu entry. [group] heads its block in the Menu, as the web's sidebar does. */
class AppSection(val id: String, val title: String, val desc: String, val group: String, val screen: @Composable (Modifier) -> Unit)

private const val PRACTICE = "Luyện tập"
private const val MINE = "Của tôi"

/** Same entries, names and order as the web's menu (sidebar and phone menu sheet), plus the app-only tools. */
val SECTIONS = listOf(
    AppSection("games", "Trò chơi", "Học mà chơi", PRACTICE) { GamesScreen(it) },
    AppSection("jlpt", "Luyện thi JLPT", "Đề thi thật, chấm điểm", PRACTICE) { ExamScreen(it) },
    AppSection("dictation", "Nghe chép", "Nghe & điền từ", PRACTICE) { DictationScreen(it) },
    AppSection("translate", "Dịch câu", "AI chấm bài dịch", PRACTICE) { TranslateScreen(it) },
    AppSection("reading", "Đọc hiểu & Tin tức", "Báo chí & Hội thoại", PRACTICE) { ReadingScreen(it) },
    AppSection("chat", "Kaiwa · Hội thoại", "Trò chuyện với AI", PRACTICE) { ChatScreen(it) },
    AppSection("community", "Kaiwa theo tình huống", "Nhập vai, AI sửa lỗi", PRACTICE) { KaiwaScreen(it) },
    AppSection("handwriting", "Luyện viết", "Viết kana và kanji", PRACTICE) { HandwritingScreen(it) },
    AppSection("dictionary", "Từ điển", "Tra từ, Hán tự", PRACTICE) { DictionaryScreen(it) },
    AppSection("books", "Sách của tôi", "Đọc sách PDF", MINE) { BooksScreen(it) },
    AppSection("notebook", "Sổ tay từ vựng", "Flashcard & Quiz", MINE) { NotebookScreen(it) },
    AppSection("upgrade", "Nâng cấp VIP", "Gói VIP, mã giảm giá", MINE) { VipScreen(it, part = "vip") },
    AppSection("shop", "Cửa hàng", "Khung avatar, màu, đóng băng chuỗi", MINE) { ShopScreen(it) },
    AppSection("topup", "Nạp tiền", "Nạp Yên vào ví", MINE) { VipScreen(it, part = "topup") },
    AppSection("affiliate", "Giới thiệu bạn bè", "Nhận hoa hồng", MINE) { AffiliateScreen(it) },
    AppSection("leaderboard", "Bảng xếp hạng", "Top tuần · tháng · streak", MINE) { LeaderboardScreen(it) },
    AppSection("achievements", "Thành tựu", "Huy hiệu đã mở", MINE) { AchievementsScreen(it) },
    // Văn (2026-12-23): Đổi mật khẩu and Tiến độ học open their own screens instead of the combined pages; not listed in the menu.
    AppSection("progress", "Tiến độ học", "Ôn tập, tuần này, lịch sử", MINE) { ProgressScreen(it) },
    AppSection("profile", "Tài khoản · Cài đặt", "Hồ sơ, thông báo", MINE) { AccountScreen(it) },
    AppSection("password", "Đổi mật khẩu", "Mật khẩu đăng nhập", MINE) { PasswordScreen(it) },
    AppSection("admin", "Quản trị", "Cài đặt hệ thống", MINE) { AdminScreen(it) },
)

/** Web player level: level k+1 once 50k² + 50k EXP is reached. */
internal fun playerLevel(xp: Int): Int = maxOf(1, ((Math.sqrt(1 + maxOf(0, xp) / 12.5) - 1) / 2).toInt() + 1)

/** The Menu tab: account card (level, streak, EXP, sign out) and every section, grouped like the web. */
@Composable
fun MenuScreen(modifier: Modifier, open: (String) -> Unit, onSignOut: () -> Unit) {
    val profile = LocalProfile.current
    val admin = profile.user.str("role") == "admin"
    var sure by remember { mutableStateOf(false) }
    LazyColumn(modifier.fillMaxSize(), contentPadding = PaddingValues(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        item {
            Row(Modifier.fillMaxWidth().background(Poko.card, RoundedCornerShape(18.dp)).padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(profile.name.ifEmpty { "Học viên" }, fontWeight = FontWeight.Bold, fontSize = 16.sp)
                        if (admin) Text(" ADMIN", color = Poko.accent, fontWeight = FontWeight.Black, fontSize = 11.sp)
                    }
                    Text("Lv.${playerLevel(profile.xp)} · 🔥 ${profile.streak} ngày · ${profile.xp} EXP", color = Poko.muted, fontSize = 13.sp)
                }
                // Two taps: signing out also forgets this phone's copy of the account (and anything not yet synced).
                // The web's header toggle (brand-theme-toggle): sáng ⇄ tối, remembered on this phone.
                val ctx = androidx.compose.ui.platform.LocalContext.current
                TextButton({ ThemePref.set(ctx, !Poko.dark) }, Modifier.semantics { contentDescription = if (Poko.dark) "Chuyển sang nền sáng" else "Chuyển sang nền tối" }) {
                    Text(if (Poko.dark) "☀" else "☾", fontSize = 18.sp, color = Poko.accent)
                }
                TextButton({ if (sure) onSignOut() else sure = true }) { Text(if (sure) "Thoát thật?" else "Thoát", color = Poko.muted) }
            }
        }
        SECTIONS.filter { (it.id != "admin" || admin) && it.id !in setOf("shop", "progress", "password") }.groupBy { it.group }.forEach { (group, list) ->
            item(key = group) { Text(group, color = Poko.brandDeep, fontWeight = FontWeight.Bold, fontSize = 13.sp, modifier = Modifier.padding(top = 8.dp)) }
            // Two per row: the list was one tall card per section.
            items(list.chunked(2), key = { it.first().id }) { pair ->
                Row(Modifier.fillMaxWidth().height(IntrinsicSize.Min), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    pair.forEach { s ->
                        Column(Modifier.weight(1f).fillMaxHeight().clip(RoundedCornerShape(14.dp)).background(Poko.card).clickable { open(s.id) }.padding(12.dp, 10.dp)) {
                            Text(s.title, fontWeight = FontWeight.Bold, fontSize = 15.sp, maxLines = 2)
                            Text(s.desc, color = Poko.muted, fontSize = 12.sp, maxLines = 2)
                        }
                    }
                    if (pair.size == 1) Spacer(Modifier.weight(1f))
                }
            }
        }
        item { VersionRow() }
    }
}

/** Lý thuyết, like the web's hub: Ngữ pháp · Từ vựng · Kanji · Kính ngữ. */
@Composable
fun TheoryScreen(part: String, onPart: (String) -> Unit, speech: Speech, modifier: Modifier, focus: String?, onFocused: () -> Unit) {
    Column(modifier.fillMaxSize()) {
        // Web: the Ngữ pháp page (TheoryHub) carries the four parts as cards, so the chip row shows only on the other parts.
        // Từ vựng and Kanji put the part in their one filter button with the level, so they have no row here either.
        if (part == "keigo") TheoryParts(part, onPart)
        val m = Modifier.weight(1f)
        when (part) {
            "vocab" -> VocabScreen(speech, m, focus, onFocused, onPart)
            "kanji" -> KanjiScreen(m, onPart)
            "keigo" -> KeigoScreen(m)
            else -> GrammarScreen(m)
        }
    }
}

/** The four Lý thuyết parts as a row of chips. */
@Composable
fun TheoryParts(part: String, onPart: (String) -> Unit) =
    androidx.compose.foundation.lazy.LazyRow(contentPadding = PaddingValues(12.dp, 4.dp, 12.dp, 0.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        items(listOf("grammar" to "Ngữ pháp", "vocab" to "Từ vựng", "kanji" to "Kanji", "keigo" to "Kính ngữ")) { (id, label) ->
            WebChip(part == id, label) { onPart(id) }
        }
    }

/** Web's player level (utils/xpSystem.ts getPlayerLevelInfo): level, title, xp of next level, percent. */
internal data class LevelInfo(val level: Int, val title: String, val next: Int, val percent: Int)
internal fun levelInfo(xp: Int): LevelInfo {
    val safe = maxOf(0, xp); val level = playerLevel(safe)
    fun need(l: Int) = 50 * (l - 1) * (l - 1) + 50 * (l - 1)
    val start = need(level); val next = need(level + 1)
    val title = when { level >= 36 -> "🌌 Huyền Thoại JLPT"; level >= 26 -> "👑 Bậc Thầy N1"; level >= 19 -> "⚡ Chinh Phục N2"
        level >= 13 -> "🚀 Bứt Phá N3"; level >= 8 -> "🎯 Cao Thủ N5-N4"; level >= 4 -> "📘 Học Viên Chuyên Cần"; else -> "🌱 Tập Sự Tiếng Nhật" }
    return LevelInfo(level, title, next, minOf(100, Math.round((safe - start) * 100f / maxOf(1, next - start))))
}

/** Cá nhân, in the order of the web's MobileProfileView: identity, EXP, streak, badges, achievements, settings, danger zone. */
@Composable
fun PersonalScreen(modifier: Modifier, open: (String) -> Unit, onSignOut: () -> Unit = {}) {
    val profile = LocalProfile.current
    val u = profile.user
    val info = levelInfo(profile.xp)
    val items = rememberData(null, "data/achievements.json") { e: kotlinx.serialization.json.JsonElement -> e.arr().mapNotNull { it.obj() } }.orEmpty()
    val metrics = achievementMetrics(profile)
    val unlocked = profile.list("unlockedBadges").mapNotNull { (it as? kotlinx.serialization.json.JsonPrimitive)?.content }.toSet()
    val earned = items.filter { it.str("id") in unlocked || (metrics[it.str("metric")] ?: 0) >= (it.int("threshold") ?: 0) }.map { it.str("id") }.toSet()
    var sound by remember { mutableStateOf(Sfx.enabled) }
    var confirm by remember { mutableStateOf<String?>(null) }
    val context = androidx.compose.ui.platform.LocalContext.current
    @Composable fun Block(content: @Composable androidx.compose.foundation.layout.ColumnScope.() -> Unit) =
        Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(20.dp)).background(Poko.card).border(1.dp, Poko.line, RoundedCornerShape(20.dp)).padding(16.dp), content = content)
    @Composable fun Heading(title: String, sub: String? = null, action: String? = null, onAction: () -> Unit = {}) = Row(verticalAlignment = Alignment.CenterVertically) {
        Column(Modifier.weight(1f)) {
            Text(title, fontWeight = FontWeight.ExtraBold, fontSize = 17.sp)
            if (sub != null) Text(sub, color = Poko.muted, fontSize = 13.sp)
        }
        if (action != null) TextButton(onAction) { Text("$action ›", color = Poko.accent, fontWeight = FontWeight.Bold, fontSize = 13.sp) }
    }
    @Composable fun SettingRow(icon: String, title: String, sub: String, onClick: (() -> Unit)?, trailing: @Composable () -> Unit = { Text("›", color = Poko.muted, fontSize = 18.sp) }) =
        Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).then(if (onClick != null) Modifier.clickable(onClick = onClick) else Modifier).padding(vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(40.dp).clip(RoundedCornerShape(12.dp)).background(Poko.soft), contentAlignment = Alignment.Center) { Text(icon, fontSize = 18.sp) }
            Column(Modifier.weight(1f).padding(horizontal = 12.dp)) { Text(title, fontWeight = FontWeight.Bold, fontSize = 15.sp); Text(sub, color = Poko.muted, fontSize = 12.sp) }
            trailing()
        }
    // Bottom room so the floating chat bubble never covers the last buttons.
    LazyColumn(modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp, 16.dp, 16.dp, 96.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        item {
            Text("GÓC HỌC TẬP CỦA BẠN", color = Poko.accent, fontWeight = FontWeight.Bold, fontSize = 11.sp, letterSpacing = 1.sp)
            Text("Cá nhân", fontWeight = FontWeight.Black, fontSize = 28.sp)
            Text("Nhìn lại hành trình, giữ nhịp học theo cách của bạn.", color = Poko.muted, fontSize = 14.sp)
        }
        item { Block {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Avatar(u.str("avatar"), 60, u["equipped"].obj()?.str("frame"))
                Column(Modifier.weight(1f).padding(horizontal = 12.dp)) {
                    Text("HỒ SƠ HỌC VIÊN", color = Poko.muted, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                    Text(profile.name.ifEmpty { "Bạn học tiếng Nhật" }, fontWeight = FontWeight.ExtraBold, fontSize = 19.sp)
                    Text("Mục tiêu ${if (u.str("studyTrack") == "business") "Công sở" else "JLPT " + u.str("targetLevel").ifEmpty { "N5" }} · Cấp ${info.level}", color = Poko.muted, fontSize = 13.sp)
                    // Web WalletChip: tap opens the shop.
                    Text("💴 ${Money.format(profile.coins)}", color = Poko.success, fontWeight = FontWeight.Bold, fontSize = 12.sp,
                        modifier = Modifier.padding(top = 4.dp).clip(RoundedCornerShape(50)).background(Poko.successSoft).clickable { open("shop") }.padding(horizontal = 8.dp, vertical = 2.dp))
                }
            }
            TextButton({ open("profile") }) { Text("Sửa hồ sơ ›", color = Poko.accent, fontWeight = FontWeight.Bold) }
        } }
        item { Block {
            Heading("Hành trình EXP")
            Row(verticalAlignment = Alignment.Bottom) {
                Text("%,d".format(profile.xp).replace(',', '.'), fontWeight = FontWeight.Black, fontSize = 30.sp)
                Text(" EXP", color = Poko.muted, fontSize = 14.sp, modifier = Modifier.padding(bottom = 5.dp))
            }
            Text(info.title, fontSize = 14.sp)
            androidx.compose.material3.LinearProgressIndicator({ info.percent / 100f }, Modifier.fillMaxWidth().padding(vertical = 8.dp).height(8.dp).clip(RoundedCornerShape(8.dp)),
                color = Poko.brand, trackColor = Poko.soft, drawStopIndicator = {})
            Row { Text("Cấp ${info.level}", color = Poko.muted, fontSize = 12.sp, modifier = Modifier.weight(1f))
                Text("Còn ${"%,d".format(maxOf(0, info.next - profile.xp)).replace(',', '.')} EXP đến cấp ${info.level + 1}", color = Poko.muted, fontSize = 12.sp) }
            TextButton({ open("progress") }) { Text("Xem tiến độ học ›", color = Poko.accent, fontWeight = FontWeight.Bold) }
        } }
        item { Block {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("🔥", fontSize = 28.sp)
                Text("${profile.streak}", fontWeight = FontWeight.Black, fontSize = 30.sp, modifier = Modifier.padding(start = 8.dp))
                Text(" ngày liên tiếp", color = Poko.muted, fontSize = 14.sp)
            }
            Text(if (profile.streak > 0) "Một chút mỗi ngày, kiến thức ở lại lâu hơn." else "Bắt đầu một bài học để tạo chuỗi ngày của bạn.", fontSize = 14.sp)
            Text("✓ ${profile.list("studyDays").distinct().size} ngày đã học", color = Poko.success, fontSize = 13.sp, fontWeight = FontWeight.Bold, modifier = Modifier.padding(top = 6.dp))
        } }
        item { Block {
            val rank = profile.list("rankBadges").mapNotNull { it.obj() }.filter { (it.str("kind") == "week" || it.str("kind") == "month") && (it.int("rank") ?: 0) in 1..3 }.reversed()
            Heading("Huy hiệu bảng xếp hạng",
                if (rank.isNotEmpty()) "${rank.size} huy hiệu · mỗi lần vào top 1-3 tuần hoặc tháng còn được tặng khung avatar riêng" else "Vào top 1-3 tuần hoặc tháng để nhận huy hiệu và khung avatar riêng",
                if (rank.isEmpty()) "Xem bảng xếp hạng" else null) { open("leaderboard") }
            rank.forEach { b -> Text(rewardBadgeLabel(b), fontSize = 14.sp, modifier = Modifier.padding(top = 4.dp)) }
            if (rank.isNotEmpty()) TextButton({ open("shop") }) { Text("Đổi khung ›", color = Poko.accent, fontWeight = FontWeight.Bold, fontSize = 13.sp) }
        } }
        // Web: "Huy hiệu thử thách", only once a challenge is won; newest first.
        val won = profile.list("challengeBadges").mapNotNull { it.obj() }.filter { it.str("id").isNotEmpty() && it.str("title").isNotEmpty() }.sortedByDescending { it.str("at") }
        if (won.isNotEmpty()) item { Block {
            Heading("Huy hiệu thử thách", "${won.size} thử thách đã hoàn thành · mỗi thử thách còn tặng một khung avatar riêng", "Đổi khung") { open("shop") }
            won.forEach { b -> Text("${b.str("icon").ifEmpty { "🏆" }} ${b.str("title").take(60)}", fontSize = 14.sp, modifier = Modifier.padding(top = 4.dp)) }
        } }
        item { Block {
            Heading("Thành tích của bạn", "${earned.size} / ${items.size} huy hiệu đã mở khóa", "Xem tất cả") { open("achievements") }
            items.sortedByDescending { it.str("id") in earned }.take(4).forEach { a ->
                Row(Modifier.fillMaxWidth().clickable { open("achievements") }.padding(vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text(if (a.str("id") in earned) "🏅" else "🔒", fontSize = 20.sp)
                    Text(a.str("title"), fontWeight = FontWeight.Bold, fontSize = 14.sp, modifier = Modifier.weight(1f).padding(horizontal = 10.dp))
                    Text(if (a.str("id") in earned) "Đã mở khóa" else "Đang chờ bạn", color = Poko.muted, fontSize = 12.sp)
                }
            }
        } }
        item { Block {
            Heading("Thiết lập học tập")
            SettingRow("🔖", "Sổ tay của tôi", "Từ đã lưu và bộ từ tự tạo", { open("notebook") })
            SettingRow(if (sound) "🔊" else "🔇", "Âm thanh học tập", "Âm phản hồi đúng/sai và phần thưởng", { sound = !sound; Sfx.enabled = sound }) {
                androidx.compose.material3.Switch(sound, { sound = it; Sfx.enabled = it }, Modifier.semantics { contentDescription = "Âm thanh học tập" })
            }
            SettingRow("🐧", "Poko học cùng", "Poko mừng khi bạn đúng, động viên khi bạn sai", { Buddy.enabled = !Buddy.enabled }) {
                androidx.compose.material3.Switch(Buddy.enabled, { Buddy.enabled = it }, Modifier.semantics { contentDescription = "Poko học cùng" })
            }
            SettingRow("👤", "Tài khoản đã kết nối", u.str("email").ifEmpty { "Đã đăng nhập" }, { open("profile") })
            // Web AccountSecurity rows, in its order.
            val vipUntil = u.str("vipUntil")
            val vip = u.str("isVip") == "true" && (vipUntil.isEmpty() || (Srs.parseIso(vipUntil) ?: 0L) > System.currentTimeMillis())
            SettingRow("👑", if (vip) "Tài khoản VIP" else "Nâng cấp VIP",
                if (!vip) "Gói tháng / năm / trọn đời" else if (vipUntil.startsWith("9999")) "Trọn đời" else if (vipUntil.isNotEmpty()) "Đến ${dmy(vipUntil.take(10))}" else "Đang hoạt động", { open("upgrade") })
            SettingRow("👛", "Nạp Yên", "Gói Yên dùng trong cửa hàng, gói lớn tặng thêm", { open("topup") })
            SettingRow("🎁", "Giới thiệu bạn bè", "Nhận hoa hồng khi bạn bè thanh toán, rút về ngân hàng", { open("affiliate") })
            val api = LocalApi.current; val scope = rememberCoroutineScope(); val ctx = LocalContext.current
            var optOut by remember { mutableStateOf((u["emailOptOut"] as? JsonPrimitive)?.booleanOrNull == true) }
            var hideName by remember { mutableStateOf((u["hideActivity"] as? JsonPrimitive)?.booleanOrNull == true) }
            fun pref(path: String, field: String, value: Boolean, undo: () -> Unit) = scope.launch {
                runCatching { api.post(path, JsonObject(mapOf(field to JsonPrimitive(value))).toString()) }
                    .onFailure { undo(); android.widget.Toast.makeText(ctx, it.message ?: "Không lưu được.", android.widget.Toast.LENGTH_SHORT).show() }
            }
            SettingRow("✉️", "Mail nhắc học", "Nhắc ôn bài, giữ chuỗi, tổng kết tuần, khuyến mãi", { optOut = !optOut; pref("/api/user/email-prefs", "optOut", optOut) { optOut = !optOut } }) {
                androidx.compose.material3.Switch(!optOut, { on -> optOut = !on; pref("/api/user/email-prefs", "optOut", !on) { optOut = on } }, Modifier.semantics { contentDescription = "Mail nhắc học" })
            }
            SettingRow("📣", "Hiện tên tôi trong thông báo", "Khi bạn lên VIP hoặc lên cấp, mọi người thấy tên đã che bớt (vd \"Minh T***\"). Tắt thì hiện \"Một học viên\".",
                { hideName = !hideName; pref("/api/user/activity-prefs", "hide", hideName) { hideName = !hideName } }) {
                androidx.compose.material3.Switch(!hideName, { on -> hideName = !on; pref("/api/user/activity-prefs", "hide", !on) { hideName = on } }, Modifier.semantics { contentDescription = "Hiện tên tôi trong thông báo" })
            }
            // web hasPassword: an account made with Google has no password to change.
            val sessionForPw = LocalApi.current.session
            var hasPw by remember { mutableStateOf<Boolean?>(null) }
            androidx.compose.runtime.LaunchedEffect(u.str("uid")) { hasPw = sessionForPw.hasPassword() }
            if (u.str("email").isNotEmpty() && hasPw != false) SettingRow("🔑", "Mật khẩu", "Đổi mật khẩu đăng nhập", { open("password") }) { Text("Đổi", color = Poko.brand, fontWeight = FontWeight.Bold, fontSize = 13.sp) }
            if (u.str("role") == "admin") SettingRow("🛡", "Quản trị", "Quản lý nội dung và học viên", { open("admin") })
        } }
        item { Block {
            Text("Vùng nguy hiểm", fontWeight = FontWeight.ExtraBold, fontSize = 17.sp, color = Poko.error)
            Text("Các thao tác này tách riêng khỏi phần học và cần xác nhận.", color = Poko.muted, fontSize = 13.sp)
            WebButton("Đăng xuất", Modifier.padding(top = 10.dp), ghost = true, fg = Poko.error) { confirm = "logout" }
            // Văn: a big red reset button was too easy to hit (and sat under the chat bubble): a quiet link, and the dialog asks to type a word.
            Text("Đặt lại toàn bộ tiến độ…", color = Poko.muted, fontSize = 12.sp, textDecoration = androidx.compose.ui.text.style.TextDecoration.Underline,
                modifier = Modifier.padding(top = 14.dp).clickable(role = androidx.compose.ui.semantics.Role.Button) { confirm = "reset" }.padding(vertical = 6.dp))
        } }
    }
    when (confirm) {
        "logout" -> ConfirmModal("Bạn có chắc chắn muốn đăng xuất tài khoản của mình? Bạn có thể đăng nhập lại bất cứ lúc nào.", onSignOut, { confirm = null },
            "Đăng xuất tài khoản?", "Đăng xuất", "Ở lại")
        "reset" -> ConfirmModal("EXP, trạng thái từ vựng, ngữ pháp, kanji và lịch sử bài thi sẽ bị xóa. Nếu bạn đã đăng nhập, những ngày đã học (chuỗi ngày) vẫn được giữ trên tài khoản. Bạn có chắc chắn muốn tiếp tục?",
            { resetProgress(profile); android.widget.Toast.makeText(context, "Đã đặt lại tiến độ", android.widget.Toast.LENGTH_SHORT).show() }, { confirm = null },
            "Đặt lại toàn bộ tiến độ?", "Xác nhận đặt lại", "Hủy bỏ", typeToConfirm = "DAT LAI")
    }
}

/** Web's badgeIcon + badgeLabel. */
internal fun rewardBadgeLabel(b: JsonObject): String {
    val rank = b.int("rank") ?: 0
    val (y, rest) = b.str("period").split("-").let { it[0] to it.getOrElse(1) { "" } }
    val period = if (b.str("kind") == "week") "tuần ${rest.removePrefix("W").toIntOrNull() ?: 0}/$y" else "tháng ${rest.toIntOrNull() ?: 0}/$y"
    return "${listOf("🥇", "🥈", "🥉").getOrElse(rank - 1) { "🏅" }} ${listOf("Quán quân", "Á quân", "Hạng 3").getOrElse(rank - 1) { "Hạng $rank" }} $period"
}

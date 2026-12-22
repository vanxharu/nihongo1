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
    AppSection("topup", "Nạp tiền", "Nạp Yên vào ví", MINE) { VipScreen(it, part = "topup") },
    AppSection("affiliate", "Giới thiệu bạn bè", "Nhận hoa hồng", MINE) { AffiliateScreen(it) },
    AppSection("leaderboard", "Bảng xếp hạng", "Top tuần · tháng · streak", MINE) { LeaderboardScreen(it) },
    AppSection("achievements", "Thành tựu", "Huy hiệu đã mở", MINE) { AchievementsScreen(it) },
    AppSection("profile", "Tài khoản · Cài đặt", "Hồ sơ, mật khẩu, thông báo", MINE) { AccountScreen(it) },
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
        SECTIONS.filter { it.id != "admin" || admin }.groupBy { it.group }.forEach { (group, list) ->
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
        item { Text("PokoNihongo v${BuildConfig.VERSION_NAME}", color = Poko.muted, fontSize = 12.sp, modifier = Modifier.padding(top = 8.dp)) }
    }
}

/** Lý thuyết, like the web's hub: Ngữ pháp · Từ vựng · Kanji · Kính ngữ. */
@Composable
fun TheoryScreen(part: String, onPart: (String) -> Unit, speech: Speech, modifier: Modifier, focus: String?, onFocused: () -> Unit) {
    Column(modifier.fillMaxSize()) {
        androidx.compose.foundation.lazy.LazyRow(contentPadding = PaddingValues(12.dp, 4.dp, 12.dp, 0.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            items(listOf("grammar" to "Ngữ pháp", "vocab" to "Từ vựng", "kanji" to "Kanji", "keigo" to "Kính ngữ")) { (id, label) ->
                androidx.compose.material3.FilterChip(part == id, { onPart(id) }, { Text(label, fontWeight = FontWeight.Bold) },
                    colors = androidx.compose.material3.FilterChipDefaults.filterChipColors(selectedContainerColor = Poko.brand.copy(alpha = 0.2f)))
            }
        }
        val m = Modifier.weight(1f)
        when (part) {
            "vocab" -> VocabScreen(speech, m, focus, onFocused)
            "kanji" -> KanjiScreen(m)
            "keigo" -> KeigoScreen(m)
            else -> GrammarScreen(m)
        }
    }
}

/** Cá nhân: the account page, with Thành tựu and Bảng xếp hạng one tap away (the web's Cá nhân tab). */
@Composable
fun PersonalScreen(modifier: Modifier, open: (String) -> Unit) = Column(modifier.fillMaxSize()) {
    Row(Modifier.fillMaxWidth().padding(12.dp, 8.dp, 12.dp, 0.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        listOf("achievements" to "🏆 Thành tựu", "leaderboard" to "🥇 Xếp hạng", "upgrade" to "👑 VIP").forEach { (id, label) ->
            androidx.compose.material3.OutlinedButton({ open(id) }, Modifier.weight(1f), contentPadding = PaddingValues(4.dp)) { Text(label, fontSize = 13.sp, maxLines = 1) }
        }
    }
    AccountScreen(Modifier.weight(1f))
}

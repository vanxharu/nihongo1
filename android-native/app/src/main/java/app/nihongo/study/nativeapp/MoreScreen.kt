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
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/** A section of the app reached from "Thêm"; [screen] is null while it is still being rewritten. */
class AppSection(val id: String, val title: String, val path: String, val screen: (@Composable (Modifier) -> Unit)?)

val SECTIONS = listOf(
    AppSection("keigo", "Kính ngữ", "/kinh-ngu") { KeigoScreen(it) },
    AppSection("jlpt", "Đề thi JLPT", "/jlpt") { ExamScreen(it) },
    AppSection("reading", "Đọc hiểu", "/doc-hieu") { ReadingScreen(it) },
    AppSection("dictation", "Nghe chép", "/nghe-chep") { DictationScreen(it) },
    AppSection("shadowing", "Shadowing", "/shadowing") { ShadowingScreen(it) },
    AppSection("translate", "Luyện dịch", "/luyen-dich") { TranslateScreen(it) },
    AppSection("handwriting", "Luyện viết", "/luyen-viet") { HandwritingScreen(it) },
    AppSection("chat", "Chat AI", "/chat-ai") { ChatScreen(it) },
    AppSection("dictionary", "Từ điển", "/tu-dien") { DictionaryScreen(it) },
    AppSection("notebook", "Sổ tay · Từ của tôi", "/so-tay") { NotebookScreen(it) },
    AppSection("books", "Sách", "/sach") { BooksScreen(it) },
    AppSection("community", "Cộng đồng · Kaiwa", "/cong-dong") { KaiwaScreen(it) },
    AppSection("achievements", "Thành tích", "/thanh-tich") { AchievementsScreen(it) },
    AppSection("leaderboard", "Xếp hạng", "/xep-hang") { LeaderboardScreen(it) },
    AppSection("profile", "Tài khoản · Cài đặt", "/tai-khoan") { AccountScreen(it) },
    AppSection("upgrade", "Nâng cấp VIP · Nạp tiền", "/nang-cap") { VipScreen(it) },
    AppSection("admin", "Quản trị hệ thống", "/admin") { AdminScreen(it) },
)

@Composable
fun MoreScreen(modifier: Modifier) {
    var open by rememberSaveable { mutableStateOf<String?>(null) }
    val context = LocalContext.current
    val section = SECTIONS.firstOrNull { it.id == open }
    if (section?.screen != null) {
        BackHandler { open = null }
        Column(modifier.fillMaxSize()) {
            TextButton(onClick = { open = null }) { Text("‹ ${section.title}", fontWeight = FontWeight.Bold, fontSize = 16.sp) }
            section.screen.invoke(Modifier)
        }
        return
    }
    val admin = LocalProfile.current.user.str("role") == "admin"
    LazyColumn(modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        items(SECTIONS.filter { it.id != "admin" || admin }, key = { it.id }) { s ->
            Card(onClick = {
                if (s.screen != null) open = s.id
                else context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(BuildConfig.SITE + s.path)))
            }) {
                Text(s.title, fontWeight = FontWeight.Bold, fontSize = 16.sp)
                if (s.screen == null) Text("Đang viết lại bản native · tạm mở trên web", color = Poko.muted, fontSize = 12.sp)
            }
        }
        item { Text("PokoNihongo v${BuildConfig.VERSION_NAME}", color = Poko.muted, fontSize = 12.sp, modifier = Modifier.padding(top = 8.dp)) }
    }
}

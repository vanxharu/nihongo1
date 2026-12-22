package app.nihongo.study.nativeapp

import android.content.Context
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil3.compose.AsyncImage

internal val GameGreen = Color(0xFF047857)
internal val GameGreenBg = Color(0xFFD1FAE5)
internal val GameRedBg = Color(0xFFFFE4E6)

/** [unit] is what the score counts; [exp] is the EXP per point, up to [MAX_EXP] a round. */
class Game(val id: String, val icon: String, val color: Color, val title: String, val desc: String, val rules: String, val unit: String, val exp: Int)

private const val MAX_EXP = 40
internal val GAMES = listOf(
    Game("match", "合", Color(0xFFF36A78), "Ghép cặp tốc độ", "Ghép từ với nghĩa hoặc hình trong 60 giây",
        "Chạm một từ rồi chạm nghĩa hoặc hình của nó. Ghép càng nhiều cặp càng tốt trong 60 giây. Ghép sai bị trừ 2 giây.", "cặp", 2),
    Game("rain", "雨", Color(0xFF3B82F6), "Mưa từ vựng", "Chọn cách đọc trước khi từ chạm đất",
        "Từ rơi từ trên xuống, càng lúc càng nhanh. Chọn cách đọc của từ được tô đậm trước khi nó chạm đất. Sai hoặc để rơi 3 lần là hết lượt.", "từ", 2),
    Game("shiritori", "し", Color(0xFFD97706), "Nối từ với Poko", "Shiritori: nối tiếp bằng âm cuối",
        "Nói một danh từ bắt đầu bằng âm cuối của từ trước, ví dụ さくら → らじお. Không dùng lại từ cũ. Từ kết thúc bằng ん là thua. か và が được coi như nhau, ー cuối từ được bỏ qua.", "từ", 2),
    Game("sentence", "文", Color(0xFF059669), "Xếp câu", "Kéo các mảnh thành câu đúng",
        "Đọc nghĩa tiếng Việt, rồi kéo hoặc chạm các mảnh để xếp thành câu tiếng Nhật. Mỗi lượt 8 câu.", "câu", 5),
)

/** Trò chơi: pick a level and a game. */
@Composable
fun GamesScreen(modifier: Modifier) {
    val context = LocalContext.current
    var data by remember { mutableStateOf<GameData?>(null) }
    LaunchedEffect(Unit) { data = GameData.load(context) }
    GamesHub(data, modifier)
}

@Composable
internal fun GamesHub(data: GameData?, modifier: Modifier) {
    val prefs = LocalContext.current.getSharedPreferences("games", Context.MODE_PRIVATE)
    var level by rememberSaveable { mutableStateOf(prefs.getString("level", null) ?: "N5") }
    var open by rememberSaveable { mutableStateOf<String?>(null) }
    val game = GAMES.firstOrNull { it.id == open }
    if (game != null) {
        BackHandler { open = null }
        if (data == null) Text("Đang tải từ vựng…", color = Poko.muted, modifier = modifier.padding(24.dp))
        else GameFrame(game, level, modifier, { open = null }) { onEnd -> PlayGame(game.id, data, level, onEnd) }
        return
    }
    Column(modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp, 8.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            listOf("N5", "N4", "N3").forEach { l -> GameChip(level == l, l) { level = l; prefs.edit().putString("level", l).apply() } }
        }
        GAMES.forEach { g ->
            val best = prefs.getInt("best_${g.id}_$level", 0)
            Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(20.dp)).background(Poko.card).border(1.dp, Poko.line, RoundedCornerShape(20.dp))
                .clickable { open = g.id }.padding(14.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                GameBadge(g, 56)
                Column(Modifier.weight(1f)) {
                    Text(g.title, fontWeight = FontWeight.Bold, fontSize = 17.sp)
                    Text(g.desc, color = Poko.muted, fontSize = 13.sp)
                    if (best > 0) Text("Kỷ lục $level: $best ${g.unit}", color = Poko.brandDeep, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                }
            }
        }
    }
}

@Composable
private fun PlayGame(id: String, data: GameData, level: String, onEnd: (Int) -> Unit) = when (id) {
    "match" -> MatchGame(data, level, onEnd)
    "rain" -> RainGame(data, level, onEnd)
    "shiritori" -> ShiritoriGame(data, level, onEnd)
    else -> SentenceGame(data, level, onEnd)
}

@Composable
internal fun GameChip(selected: Boolean, label: String, onClick: () -> Unit) =
    FilterChip(selected, onClick, { Text(label) }, colors = FilterChipDefaults.filterChipColors(selectedContainerColor = Poko.brand.copy(alpha = 0.2f)))

@Composable
private fun GameBadge(g: Game, size: Int) = Box(Modifier.size(size.dp).background(g.color, RoundedCornerShape((size / 3.5f).dp)), contentAlignment = Alignment.Center) {
    Text(g.icon, color = Color.White, fontSize = (size * 0.48f).sp, fontWeight = FontWeight.Bold, style = TextStyle(localeList = JaLocale))
}

@Composable
internal fun GameButton(label: String, color: Color = Poko.ink, enabled: Boolean = true, modifier: Modifier = Modifier.fillMaxWidth(), onClick: () -> Unit) =
    Button(onClick, modifier.heightIn(min = 50.dp), enabled = enabled, shape = RoundedCornerShape(14.dp), colors = ButtonDefaults.buttonColors(containerColor = color)) {
        Text(label, fontWeight = FontWeight.Bold, textAlign = TextAlign.Center)
    }

/** Rules → the game → result with best score and EXP (given once, when the round ends). */
@Composable
private fun GameFrame(g: Game, level: String, modifier: Modifier, onExit: () -> Unit, play: @Composable (onEnd: (Int) -> Unit) -> Unit) {
    val profile = LocalProfile.current
    val prefs = LocalContext.current.getSharedPreferences("games", Context.MODE_PRIVATE)
    var run by rememberSaveable { mutableIntStateOf(0) } // 0 = rules
    var score by rememberSaveable { mutableIntStateOf(-1) } // -1 = no result yet
    var record by rememberSaveable { mutableStateOf(false) }
    if (run > 0 && score < 0) {
        Box(modifier.fillMaxSize()) {
            key(run) {
                play { s ->
                    if (score >= 0) return@play
                    val best = prefs.getInt("best_${g.id}_$level", 0)
                    record = s > best
                    if (record) prefs.edit().putInt("best_${g.id}_$level", s).apply()
                    profile.earnXp(gameExp(g, s))
                    score = s
                }
            }
        }
        return
    }
    Column(modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(24.dp), horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(12.dp)) {
        if (score < 0) {
            GameBadge(g, 84)
            Text(g.title, fontWeight = FontWeight.ExtraBold, fontSize = 24.sp, textAlign = TextAlign.Center)
            Text("Cấp $level", color = Poko.muted, fontSize = 14.sp)
            Text(g.rules, fontSize = 16.sp, lineHeight = 24.sp, textAlign = TextAlign.Center, style = TextStyle(localeList = JaLocale))
            GameButton("Bắt đầu", g.color) { run++ }
        } else GameResult(g, level, score, record, prefs.getInt("best_${g.id}_$level", 0), { score = -1; run++ }, onExit)
    }
}

internal fun gameExp(g: Game, score: Int) = minOf(MAX_EXP, score * g.exp)

@Composable
internal fun GameResult(g: Game, level: String, score: Int, record: Boolean, best: Int, again: () -> Unit, exit: () -> Unit) {
    AsyncImage("${BuildConfig.SITE}/mascot/poko/${if (score == 0) "ganbaru" else "hero"}.webp", null, modifier = Modifier.size(140.dp))
    Text(if (record) "🎉 Kỷ lục mới!" else if (score == 0) "Thử lại nhé!" else "Giỏi lắm!", fontWeight = FontWeight.ExtraBold, fontSize = 24.sp)
    Text("$score ${g.unit}", fontWeight = FontWeight.ExtraBold, fontSize = 44.sp, color = g.color)
    if (score > 0) Text("+${gameExp(g, score)} EXP", color = GameGreen, fontWeight = FontWeight.Bold, fontSize = 18.sp)
    Text("${g.title} · $level · kỷ lục $best ${g.unit}", color = Poko.muted, fontSize = 14.sp, textAlign = TextAlign.Center)
    GameButton("Chơi lại", g.color) { again() }
    TextButton(exit) { Text("Chọn trò khác", color = Poko.muted) }
}

/** Calls [tick] every frame with the seconds passed. Time away from the app does not count, so leaving it pauses the game. */
@Composable
internal fun GameClock(running: Boolean, tick: (Float) -> Unit) = LaunchedEffect(running) {
    var last = 0L
    while (running) withFrameNanos { now ->
        if (last != 0L) tick(minOf((now - last) / 1e9f, 0.1f))
        last = now
    }
}

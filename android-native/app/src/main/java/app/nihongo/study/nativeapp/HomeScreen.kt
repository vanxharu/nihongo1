package app.nihongo.study.nativeapp

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import java.util.Calendar

@Composable
fun HomeScreen(session: Session, speech: Speech, modifier: Modifier, openVocab: () -> Unit, onSignOut: () -> Unit, openWord: (String) -> Unit = {}) {
    val context = LocalContext.current
    var today by remember { mutableStateOf<Word?>(null) }
    LaunchedEffect(Unit) {
        val all = Words.all(context).ifEmpty { return@LaunchedEffect }
        val c = Calendar.getInstance()
        val day = c.get(Calendar.YEAR) * 1000L + c.get(Calendar.DAY_OF_YEAR)
        today = all[(((day * 7 + 3) * 2654435761L) and 0x7fffffffL).rem(all.size).toInt()]
    }
    Column(modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp)) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            Column {
                Text("こんにちは", color = Poko.muted, style = androidx.compose.ui.text.TextStyle(localeList = JaLocale))
                val profile = LocalProfile.current
                Text(profile.name.ifEmpty { session.displayName.ifEmpty { "bạn" } }, fontSize = 24.sp, fontWeight = FontWeight.ExtraBold)
                Text("🔥 ${profile.streak} ngày · ⭐ ${profile.xp} EXP · ¥ ${profile.coins}", color = Poko.muted, fontSize = 13.sp)
            }
            // Two taps: signing out also forgets this phone's copy of the account (and anything not yet synced).
            var sure by remember { mutableStateOf(false) }
            TextButton(onClick = { if (sure) onSignOut() else sure = true }) { Text(if (sure) "Đăng xuất thật?" else "Đăng xuất", color = Poko.muted) }
        }
        today?.let { w ->
            Column(Modifier.fillMaxWidth().background(Poko.card, RoundedCornerShape(24.dp)).clickable { openWord(w.id) }.padding(20.dp)) {
                Text("Từ của ngày · ${w.level}", color = Poko.brandDeep, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                RubyText(w.wordRuby, size = 34.sp, bold = true, modifier = Modifier.padding(top = 8.dp))
                Text(w.meaning, fontSize = 16.sp, modifier = Modifier.padding(top = 6.dp))
                if (w.exampleRuby.isNotEmpty()) {
                    RubyText(w.exampleRuby, size = 16.sp, rubyColor = Poko.muted, modifier = Modifier.padding(top = 12.dp))
                    Text(w.exampleVi, color = Poko.muted, fontSize = 14.sp)
                }
                TextButton(onClick = { speech.say(w.word) }) { Text("🔊 Nghe") }
            }
        }
        Button(onClick = openVocab, shape = RoundedCornerShape(16.dp),
            colors = ButtonDefaults.buttonColors(containerColor = Poko.brand),
            modifier = Modifier.fillMaxWidth()) { Text("Học từ vựng", fontWeight = FontWeight.Bold) }
    }
}

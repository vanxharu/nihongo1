package app.nihongo.study.nativeapp

import android.content.Intent
import android.net.Uri
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Button
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        val session = Session(applicationContext)
        setContent {
            PokoTheme {
                var signedIn by remember { mutableStateOf(session.signedIn) }
                if (signedIn) MainScreen(session, onSignOut = { session.signOut(); signedIn = false })
                else LoginScreen(session, onSignedIn = { signedIn = true })
            }
        }
    }
}

enum class Tab(val label: String, val icon: String, val webPath: String?) {
    Home("Hôm nay", "今", null),
    Vocab("Từ vựng", "語", null),
    Kanji("Kanji", "漢", "/kanji"),
    Grammar("Ngữ pháp", "文", "/bunpo"),
    More("Thêm", "＋", "/"),
}

@Composable
fun MainScreen(session: Session, onSignOut: () -> Unit) {
    var tab by rememberSaveable { mutableStateOf(Tab.Home) }
    val context = LocalContext.current
    val speech = remember { Speech(context) }
    val api = remember { Api(context.applicationContext, session) }
    val profile = remember { Profile(context.applicationContext, api).also { it.refresh() } }
    DisposableEffect(Unit) { onDispose { speech.close() } }
    CompositionLocalProvider(LocalApi provides api, LocalSpeech provides speech, LocalProfile provides profile) {
    Scaffold(
        bottomBar = {
            NavigationBar(containerColor = Poko.card) {
                Tab.entries.forEach { t ->
                    NavigationBarItem(
                        selected = tab == t, onClick = { tab = t },
                        icon = { Text(t.icon, fontSize = 20.sp, style = androidx.compose.ui.text.TextStyle(localeList = JaLocale)) },
                        label = { Text(t.label, fontSize = 11.sp) },
                        colors = NavigationBarItemDefaults.colors(indicatorColor = Poko.brand.copy(alpha = 0.18f)),
                    )
                }
            }
        },
        containerColor = Poko.cream,
    ) { pad ->
        val m = Modifier.padding(pad)
        when (tab) {
            Tab.Home -> HomeScreen(session, speech, m, openVocab = { tab = Tab.Vocab }, onSignOut = onSignOut)
            Tab.Vocab -> VocabScreen(speech, m)
            Tab.Grammar -> GrammarScreen(m)
            Tab.Kanji -> KanjiScreen(m)
            else -> WebOnly(tab, m)
        }
    }
    }
}

/** Sections not rewritten natively yet open on the website. */
@Composable
private fun WebOnly(tab: Tab, modifier: Modifier) {
    val context = LocalContext.current
    Column(modifier.fillMaxSize().padding(32.dp), verticalArrangement = Arrangement.Center,
        horizontalAlignment = Alignment.CenterHorizontally) {
        Text("${tab.label} đang được viết lại bản native.", textAlign = TextAlign.Center, fontSize = 16.sp)
        Button(onClick = {
            context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(BuildConfig.SITE + tab.webPath)))
        }, modifier = Modifier.padding(top = 16.dp)) { Text("Mở trên web") }
    }
}


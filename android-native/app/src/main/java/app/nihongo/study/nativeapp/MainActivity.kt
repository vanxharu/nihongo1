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
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.imePadding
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
    /** Tab asked for by the widget or a notification ("/tango" → Từ vựng). */
    private val openTab = mutableStateOf<Tab?>(null)
    /** Word id the widget or a notification was showing: Từ vựng opens its card. */
    private val openWord = mutableStateOf<String?>(null)

    private fun handle(intent: Intent?) {
        if (intent?.getStringExtra("path") == "/tango") openTab.value = Tab.Vocab
        intent?.getStringExtra("word")?.let { openWord.value = it }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        handle(intent)
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        if (savedInstanceState == null) handle(intent)
        val app = applicationContext
        Thread { DailyWord.ensureScheduled(app) }.start()
        // Reminders are on by default, but Android 13+ shows none until allowed: ask once, on the first start.
        val ui = getSharedPreferences("ui", MODE_PRIVATE)
        if (android.os.Build.VERSION.SDK_INT >= 33 && Prefs.notifyEnabled(this) && !ui.getBoolean("askedNotify", false) &&
            checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) != android.content.pm.PackageManager.PERMISSION_GRANTED) {
            ui.edit().putBoolean("askedNotify", true).apply()
            requestPermissions(arrayOf(android.Manifest.permission.POST_NOTIFICATIONS), 7)
        }
        val session = Session(applicationContext)
        setContent {
            PokoTheme {
                var signedIn by remember { mutableStateOf(session.signedIn) }
                DisposableEffect(Unit) {
                    session.onSignedOut = { runOnUiThread { signedIn = false } }
                    onDispose { session.onSignedOut = null }
                }
                if (signedIn) MainScreen(session, openTab, openWord, onSignOut = { session.signOut() })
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
fun MainScreen(session: Session, openTab: androidx.compose.runtime.MutableState<Tab?>, openWord: androidx.compose.runtime.MutableState<String?>, onSignOut: () -> Unit) {
    var tab by rememberSaveable { mutableStateOf(Tab.Home) }
    androidx.compose.runtime.LaunchedEffect(openTab.value) { openTab.value?.let { tab = it; openTab.value = null } }
    val context = LocalContext.current
    val speech = remember { Speech(context) }
    val api = remember { Api(context.applicationContext, session) }
    val profile = remember { Profile(context.applicationContext, api).also { it.refresh() } }
    DisposableEffect(Unit) { onDispose { speech.close(); profile.close() } }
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
        // Text boxes (chat, translate, dictation) stay above the keyboard.
        val m = Modifier.padding(pad).consumeWindowInsets(pad).imePadding()
        when (tab) {
            Tab.Home -> HomeScreen(session, speech, m, openVocab = { tab = Tab.Vocab }, onSignOut = onSignOut,
                openWord = { openWord.value = it; tab = Tab.Vocab })
            Tab.Vocab -> VocabScreen(speech, m, openWord.value) { openWord.value = null }
            Tab.Grammar -> GrammarScreen(m)
            Tab.Kanji -> KanjiScreen(m)
            Tab.More -> MoreScreen(m)
        }
    }
    }
}

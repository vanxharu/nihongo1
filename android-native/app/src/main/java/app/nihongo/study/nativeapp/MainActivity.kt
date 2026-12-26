package app.nihongo.study.nativeapp

import android.content.Intent
import androidx.compose.ui.input.nestedscroll.nestedScroll
import android.net.Uri
import kotlinx.coroutines.launch
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.wrapContentWidth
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
import androidx.compose.foundation.layout.size
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

class MainActivity : ComponentActivity() {
    /** Tab asked for by the widget or a notification ("/tango" → Từ vựng). */
    private val openTab = mutableStateOf<Tab?>(null)
    /** Word id the widget or a notification was showing: Từ vựng opens its card. */
    private val openWord = mutableStateOf<String?>(null)

    /** Web path asked for by a launcher shortcut or "Tra Poko" on selected text. */
    private val openPath = mutableStateOf<String?>(null)

    private fun handle(intent: Intent?) {
        intent?.getStringExtra("path")?.takeIf { it != "/tango" }?.let { openPath.value = it }
        if (intent?.getStringExtra("path") == "/tango") openTab.value = Tab.Theory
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
        Money.load(this); Sfx.init(app); Buddy.init(app)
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
                if (signedIn) MainScreen(session, openTab, openWord, openPath, onSignOut = { session.signOut() })
                else LoginScreen(session, onSignedIn = { signedIn = true })
                AppUpdateGate() // also before sign-in: an old version that cannot sign in can still be updated
            }
        }
    }
}

/** Bottom tabs, as on the web's phone layout: Shadowing · Trang chủ · Lý thuyết · Cá nhân · Menu. */
enum class Tab(val label: String, val icon: () -> androidx.compose.ui.graphics.vector.ImageVector) {
    Shadowing("Shadowing", { Lucide.Volume2 }),
    Home("Trang chủ", { Lucide.Home }),
    Theory("Lý thuyết", { Lucide.BookOpen }),
    Personal("Cá nhân", { Lucide.User }),
    Menu("Menu", { Lucide.Menu }),
}

@Composable
fun MainScreen(session: Session, openTab: androidx.compose.runtime.MutableState<Tab?>, openWord: androidx.compose.runtime.MutableState<String?>,
               openPath: androidx.compose.runtime.MutableState<String?>, onSignOut: () -> Unit) {
    var tab by rememberSaveable { mutableStateOf(Tab.Home) }
    var theory by rememberSaveable { mutableStateOf("grammar") }
    // A section opened from the Menu (or Trang chủ, Cá nhân) covers the tab until Back.
    var section by rememberSaveable { mutableStateOf<String?>(null) }
    androidx.compose.runtime.LaunchedEffect(openTab.value) {
        openTab.value?.let { tab = it; if (it == Tab.Theory) theory = "vocab"; section = null; openTab.value = null }
    }
    androidx.compose.runtime.LaunchedEffect(openWord.value) { if (openWord.value != null) { tab = Tab.Theory; theory = "vocab"; section = null } }
    val tabStates = androidx.compose.runtime.saveable.rememberSaveableStateHolder()
    val context = LocalContext.current
    val speech = remember { Speech(context) }
    val api = remember { Api(context.applicationContext, session) }
    val profile = remember { Profile(context.applicationContext, api).also { it.refresh() } }
    DisposableEffect(Unit) { onDispose { speech.close(); profile.close() } }
    val missScope = androidx.compose.runtime.rememberCoroutineScope()
    DisposableEffect(speech, api) {
        // web reportVoiceMiss: the server queues sentences that still need a pre-made voice (signed-in users only; failures are ignored).
        speech.onVoiceMiss = { text, g, both ->
            missScope.launch { runCatching { api.post("/api/voice/miss", kotlinx.serialization.json.buildJsonObject {
                put("text", kotlinx.serialization.json.JsonPrimitive(text)); put("g", kotlinx.serialization.json.JsonPrimitive(g)); put("both", kotlinx.serialization.json.JsonPrimitive(both)) }.toString()) } }
        }
        onDispose { speech.onVoiceMiss = null }
    }
    // Web html[data-accent]: the equipped "Màu giao diện" recolors the app.
    profile.user["equipped"].obj()?.str("accent")?.ifEmpty { null }.let { if (Poko.accentId != it) Poko.accentId = it }
    val open: (String) -> Unit = { section = it }
    // A web path from an announcement, the study log or the update log.
    val go: (String) -> Unit = { path ->
        val t = pathTarget(path)
        deepLink.value = path
        when {
            t == null -> {}
            t.startsWith("tab:") -> { tab = Tab.valueOf(t.removePrefix("tab:")); section = null }
            t.startsWith("theory:") -> { tab = Tab.Theory; theory = t.removePrefix("theory:"); section = null }
            else -> section = t
        }
    }
    androidx.compose.runtime.LaunchedEffect(openPath.value) { openPath.value?.let { openPath.value = null; go(it) } }
    CompositionLocalProvider(LocalApi provides api, LocalSpeech provides speech, LocalProfile provides profile, LocalGo provides go) {
    androidx.compose.foundation.layout.Box(Modifier.fillMaxSize()) {
    // web MaintenanceGate: during maintenance learners see only Poko's maintenance screen; an admin keeps the app.
    val (maint, maintNow, reloadMaint) = rememberMaintenance()
    val admin = profile.user.str("role") == "admin"
    // Scrolling down tucks the admin chat bubble aside, scrolling up shows it again.
    val chatTucked = remember { mutableStateOf(false) }
    val chatTuck = remember { object : androidx.compose.ui.input.nestedscroll.NestedScrollConnection {
        override fun onPostScroll(consumed: androidx.compose.ui.geometry.Offset, available: androidx.compose.ui.geometry.Offset, source: androidx.compose.ui.input.nestedscroll.NestedScrollSource): androidx.compose.ui.geometry.Offset {
            if (consumed.y < -1f) chatTucked.value = true else if (consumed.y > 1f) chatTucked.value = false
            return androidx.compose.ui.geometry.Offset.Zero
        } } }
    // A new page starts with the bubble in view, even if it can't scroll.
    // ...and the previous screen's Japanese audio stops instead of reading on over the new one.
    androidx.compose.runtime.LaunchedEffect(section, tab) { chatTucked.value = false; speech.say("") }
    if (maint != null && Maint.state(maint, maintNow) == "active" && !admin && profile.user.str("uid").isNotEmpty()) { MaintenanceScreen(maint, maintNow, reloadMaint); return@Box }
    Scaffold(
        modifier = Modifier.nestedScroll(chatTuck),
        bottomBar = {
            NavigationBar(containerColor = Poko.card) {
                Tab.entries.forEach { t ->
                    NavigationBarItem(
                        selected = tab == t && section == null, onClick = { tab = t; section = null },
                        icon = { androidx.compose.material3.Icon(t.icon(), null, Modifier.size(22.dp)) },
                        // Large system font cut "Shadowing" to "Shadowin" on a 5-tab bar: cap the label's growth at 1.15× (Android-only, the web bar has no font scale).
                        label = { Text(t.label, fontSize = 11.sp * minOf(1f, 1.15f / androidx.compose.ui.platform.LocalDensity.current.fontScale), maxLines = 1, softWrap = false, letterSpacing = (-0.2).sp) },
                        colors = NavigationBarItemDefaults.colors(indicatorColor = Poko.tint, selectedIconColor = Poko.brand, selectedTextColor = Poko.brand,
                            unselectedIconColor = Poko.muted, unselectedTextColor = Poko.muted),
                    )
                }
            }
        },
        containerColor = Poko.cream,
    ) { pad ->
        // Text boxes (chat, translate, dictation) stay above the keyboard.
        // Android: the app keeps the web's phone layout on tablets too, so pages stay a readable column (Quản trị keeps the full width for its tables).
        val m = Modifier.padding(pad).consumeWindowInsets(pad).imePadding()
            .then(if (section == "admin") Modifier else Modifier.wrapContentWidth().widthIn(max = 840.dp))
        val s = SECTIONS.firstOrNull { it.id == section }
        if (s != null) {
            androidx.activity.compose.BackHandler { section = null }
            Column(m.fillMaxSize()) {
                androidx.compose.material3.TextButton({ section = null }) { Text("‹ ${s.title}", fontWeight = androidx.compose.ui.text.font.FontWeight.Bold, fontSize = 16.sp) }
                s.screen(Modifier.weight(1f))
            }
            return@Scaffold
        }
        // Android habit: Back on another tab goes to Trang chủ first, and only there leaves the app.
        androidx.activity.compose.BackHandler(tab != Tab.Home) { tab = Tab.Home }
        // A tab keeps its place (scroll, chosen lesson) while a section or another tab is open. Not Shadowing: it would start its video again.
        val screen = @Composable { when (tab) {
            Tab.Shadowing -> ShadowingScreen(m)
            Tab.Home -> HomeScreen(session, speech, m, openVocab = { tab = Tab.Theory; theory = "vocab" }, onSignOut = onSignOut,
                openWord = { openWord.value = it }, open = open, go = go)
            Tab.Theory -> TheoryScreen(theory, { theory = it }, speech, m, openWord.value) { openWord.value = null }
            Tab.Personal -> PersonalScreen(m, open, onSignOut)
            Tab.Menu -> MenuScreen(m, open, onSignOut)
        } }
        if (tab == Tab.Shadowing) screen() else tabStates.SaveableStateProvider(tab.name) { screen() }
    }
    if (maint != null && ((Maint.state(maint, maintNow) == "active" && admin) || (Maint.state(maint, maintNow) == "scheduled" && maint.startsAt - maintNow < 86_400_000L)))
        MaintenanceStrip(maint, maintNow, admin) { section = "admin" }
    PokoBuddy(section ?: when (tab) { Tab.Theory -> theory; Tab.Shadowing -> "shadowing"; else -> "home" })
    ActivityToasts(hidden = section == "admin")
    SupportChat(hidden = section == "admin", page = section?.let { "/$it" } ?: "/${tab.name.lowercase()}", tucked = chatTucked.value)
    RewardOverlay(session)
    GiftPopup(hidden = section == "admin")
    AnnouncementPopup(hidden = section == "admin") { id -> tab = Tab.Home; section = null; announcementFocus.value = id to "" }
    }
    }
}

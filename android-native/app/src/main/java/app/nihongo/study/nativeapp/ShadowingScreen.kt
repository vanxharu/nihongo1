package app.nihongo.study.nativeapp

import android.annotation.SuppressLint
import android.os.Handler
import android.os.Looper
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebView
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableDoubleStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import coil3.compose.AsyncImage
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.doubleOrNull
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.foundation.layout.heightIn

data class Cue(val text: String, val start: Double, val end: Double, val translation: String, val parts: List<Ruby>)

/** Sentence captions as the site stores them (/api/shadowing/video or /shadowing-captions/<id>.json). */
internal fun parseCues(e: JsonElement?): List<Cue> = e.obj()?.get("cues").arr().mapNotNull { it.obj() }.mapNotNull { c ->
    val start = (c["start"] as? JsonPrimitive)?.doubleOrNull ?: return@mapNotNull null
    val end = (c["end"] as? JsonPrimitive)?.doubleOrNull ?: return@mapNotNull null
    val text = c.str("text")
    Cue(text, start, end, c.str("translation"), readingParts(text, c["readings"].arr().mapNotNull { it.obj() }))
}.sortedBy { it.start }

/** Furigana from [{word, reading, offset}]: each word placed at its offset (or its first unused place). */
internal fun readingParts(text: String, readings: List<JsonObject>): List<Ruby> {
    val spans = mutableListOf<Triple<Int, Int, String>>(); var from = 0
    for (r in readings) {
        val word = r.str("word"); if (word.isEmpty()) continue
        val at = r.int("offset")?.takeIf { text.startsWith(word, it) } ?: text.indexOf(word, from).takeIf { it >= 0 } ?: continue
        if (spans.any { at < it.second && at + word.length > it.first }) continue
        spans += Triple(at, at + word.length, r.str("reading")); from = at + word.length
    }
    val out = mutableListOf<Ruby>(); var last = 0
    spans.sortedBy { it.first }.forEach { (s, e, reading) ->
        if (s > last) out += Ruby(text.substring(last, s), null)
        out += Ruby(text.substring(s, e), reading); last = e
    }
    if (last < text.length) out += Ruby(text.substring(last), null)
    return out
}

/** Shadowing (VIP, as on the web): YouTube video in the IFrame player, sentence captions that follow it, repeat one sentence. */
@Composable
fun ShadowingScreen(modifier: Modifier) {
    val profile = LocalProfile.current
    if (!profile.vip) { VipOnly("Shadowing dành cho VIP", "Nâng cấp VIP để luyện nói theo video có phụ đề từng câu.", modifier); return }
    val builtin = rememberData(null, "data/shadowing.json") { e: JsonElement -> e.arr().mapNotNull { it.obj() } } ?: return
    // Videos added or hidden in Admin, like the web library.
    val entries = rememberData("/api/shadowing/catalog") { e: JsonElement -> e.obj()?.get("entries").arr().mapNotNull { it.obj() } }.orEmpty()
    val videos = remember(builtin, entries) { mergeShadowing(builtin, entries).filter { it.str("status") == "active" } }
    var open by rememberSaveable { mutableStateOf<String?>(null) }
    var level by rememberSaveable { mutableStateOf("all") }
    open?.let { id ->
        BackHandler { open = null }
        ShadowingPlayer(id, videos.firstOrNull { it.str("id") == id }?.str("title").orEmpty(), modifier)
        return
    }
    val chip = FilterChipDefaults.filterChipColors(selectedContainerColor = Poko.brand.copy(alpha = 0.2f))
    LazyColumn(modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        item {
            LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                items(listOf("all") + videos.map { it.str("level") }.distinct().sorted().reversed()) { l ->
                    FilterChip(level == l, { level = l }, { Text(if (l == "all") "Tất cả" else l) }, colors = chip)
                }
            }
        }
        items(videos.filter { level == "all" || it.str("level") == level }, key = { it.str("id") }) { v ->
            Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(Poko.card).clickable { open = v.str("id") }.padding(10.dp),
                verticalAlignment = Alignment.CenterVertically) {
                AsyncImage("https://i.ytimg.com/vi/${v.str("id")}/mqdefault.jpg", null, contentScale = ContentScale.Crop,
                    modifier = Modifier.size(112.dp, 63.dp).clip(RoundedCornerShape(10.dp)).background(Poko.cream))
                Column(Modifier.weight(1f).padding(start = 10.dp)) {
                    Text(v.str("title"), fontWeight = FontWeight.Bold, maxLines = 2)
                    Text("${listOf(v.str("code"), v.str("level"), v.str("duration"), v.str("source")).filter { it.isNotEmpty() }.joinToString(" · ")}", color = Poko.muted, fontSize = 12.sp, maxLines = 1)
                }
            }
        }
    }
}

/** Bridge between the page's YouTube player and Compose. */
private class YouTube(private val onTime: (Double) -> Unit) {
    var web: WebView? = null
    private val main = Handler(Looper.getMainLooper())
    @JavascriptInterface fun time(t: Double) = main.post { onTime(t) }.let { }
    fun play(from: Double? = null) = web?.evaluateJavascript((from?.let { "p.seekTo($it,true);" } ?: "") + "p.playVideo();", null)
    fun pause() = web?.evaluateJavascript("p.pauseVideo();", null)
}

private fun playerHtml(id: String) = """
<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width,initial-scale=1">
<style>html,body{margin:0;background:#000;height:100%}#p{width:100%;height:100%}</style></head><body><div id="p"></div>
<script src="https://www.youtube.com/iframe_api"></script>
<script>var p;function onYouTubeIframeAPIReady(){p=new YT.Player('p',{videoId:'$id',playerVars:{playsinline:1,rel:0,cc_load_policy:0}});
setInterval(function(){if(p&&p.getCurrentTime)Android.time(p.getCurrentTime())},200)}</script></body></html>"""

@SuppressLint("SetJavaScriptEnabled", "JavascriptInterface") // YouTube.time is annotated; lint sees remember's T
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun ShadowingPlayer(id: String, title: String, modifier: Modifier) {
    val api = LocalApi.current
    var time by remember { mutableDoubleStateOf(0.0) }
    var stopAt by remember { mutableStateOf<Double?>(null) }
    val yt: YouTube = remember { YouTube { t -> time = t } }
    var cues by remember(id) { mutableStateOf<List<Cue>?>(null) }
    LaunchedEffect(id) {
        // Shared captions first, then the bundled file of the site; no automatic YouTube captions in the app yet.
        cues = runCatching { parseCues(Json.parseToJsonElement(api.get("/api/shadowing/video?videoId=$id"))) }.getOrNull()?.takeIf { it.isNotEmpty() }
            ?: runCatching { parseCues(Json.parseToJsonElement(api.get("/shadowing-captions/$id.json"))) }.getOrNull().orEmpty()
    }
    // Auto pause at the end of the sentence being repeated.
    LaunchedEffect(time) { stopAt?.let { if (time >= it) { yt.pause(); stopAt = null } } }
    DisposableEffect(Unit) { onDispose { yt.web?.destroy(); yt.web = null } }
    Column(modifier.fillMaxSize()) {
        AndroidView({ ctx ->
            WebView(ctx).apply {
                settings.javaScriptEnabled = true
                settings.mediaPlaybackRequiresUserGesture = false
                webChromeClient = WebChromeClient()
                addJavascriptInterface(yt, "Android")
                // The site's origin, so YouTube treats it like the web app's embed.
                loadDataWithBaseURL(BuildConfig.SITE, playerHtml(id), "text/html", "utf-8", null)
                yt.web = this
            }
        }, Modifier.fillMaxWidth().aspectRatio(16 / 9f))
        // Web ShadowingHub modes: Bắt chước (karaoke list) and Chính tả (DictationPanel, list hidden until revealed).
        var mode by rememberSaveable(id) { mutableStateOf("shadowing") }
        var selected by rememberSaveable(id) { mutableIntStateOf(0) }
        var revealed by remember(id, selected) { mutableStateOf(false) }
        var autoPause by rememberSaveable { mutableStateOf(true) }
        val profile = LocalProfile.current
        Row(Modifier.fillMaxWidth().padding(12.dp, 8.dp, 12.dp, 0.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            listOf("shadowing" to "Bắt chước", "dictation" to "Chính tả").forEach { (m, label) ->
                FilterChip(mode == m, { mode = m; revealed = false; if (m == "dictation") { yt.pause(); stopAt = null } }, { Text(label, fontWeight = FontWeight.Bold) })
            }
        }
        val list = cues
        if (mode == "dictation" && !list.isNullOrEmpty()) {
            val i = selected.coerceIn(0, list.lastIndex); val c = list[i]
            val playCue: () -> Unit = { stopAt = if (autoPause) c.end else null; yt.play(c.start) }
            ShadowingDictation(c.text, autoPause, { yt.pause(); autoPause = it }, playCue, { revealed = it },
                { selected = i - 1 }, { selected = i + 1 }, i > 0, i < list.lastIndex,
                onCorrect = { profile.earnOnce("dictation:$id:${jsNum(c.start)}:${c.text}", 20) },
                modifier = if (revealed) Modifier.fillMaxWidth().heightIn(max = 420.dp) else Modifier.weight(1f))
            if (revealed) CueList(list, time, title, Modifier.weight(1f), onRepeat = { x -> stopAt = x.end; yt.play(x.start) }, onSeek = { x -> stopAt = null; yt.play(x.start) })
        } else CueList(cues, time, title, Modifier.weight(1f), onRepeat = { c -> stopAt = c.end; yt.play(c.start) }, onSeek = { c -> stopAt = null; yt.play(c.start) })
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun CueList(cues: List<Cue>?, time: Double, title: String, modifier: Modifier, onRepeat: (Cue) -> Unit, onSeek: (Cue) -> Unit) {
    var furi by rememberSaveable { mutableStateOf(true) }
    var vi by rememberSaveable { mutableStateOf(true) }
    val active = cues?.indexOfLast { time >= it.start && time < it.end + 0.4 } ?: -1
    val list = rememberLazyListState()
    LaunchedEffect(active) { if (active >= 0) list.animateScrollToItem(maxOf(0, active)) }
    Column(modifier) {
        Row(Modifier.padding(16.dp, 8.dp), verticalAlignment = Alignment.CenterVertically) {
            Text(title, fontWeight = FontWeight.Bold, maxLines = 1, modifier = Modifier.weight(1f))
            FilterChip(furi, { furi = !furi }, { Text("Furigana") })
            FilterChip(vi, { vi = !vi }, { Text("Dịch") }, modifier = Modifier.padding(start = 6.dp))
        }
        when {
            cues == null -> Text("Đang tải phụ đề…", color = Poko.muted, modifier = Modifier.padding(16.dp))
            cues.isEmpty() -> Text("Video này chưa có phụ đề từng câu trong app. Mở trên web để tạo phụ đề.", color = Poko.muted, modifier = Modifier.padding(16.dp))
            else -> LazyColumn(state = list, contentPadding = PaddingValues(16.dp, 0.dp, 16.dp, 16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                itemsIndexed(cues) { i, c ->
                    val on = i == active
                    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(if (on) Poko.brand.copy(alpha = 0.14f) else Poko.card)
                        .clickable { onSeek(c) }.padding(12.dp)) {
                        RubyText(c.parts, size = if (on) 20.sp else 16.sp, bold = on, furigana = furi)
                        if (vi && c.translation.isNotEmpty()) Text(c.translation, color = Poko.muted, fontSize = 13.sp)
                        if (on) FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.padding(top = 6.dp)) {
                            Button({ onRepeat(c) }, colors = ButtonDefaults.buttonColors(containerColor = Poko.brand)) { Text("🔁 Nghe lại câu") }
                            cues.getOrNull(i + 1)?.let { n -> OutlinedButton({ onRepeat(n) }) { Text("Câu tiếp ›") } }
                        }
                    }
                }
            }
        }
    }
}

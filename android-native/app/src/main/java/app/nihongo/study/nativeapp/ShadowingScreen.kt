package app.nihongo.study.nativeapp

import androidx.compose.foundation.layout.Box
import androidx.compose.material3.TextButton
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.border
import android.annotation.SuppressLint
import android.os.Handler
import android.os.Looper
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebView
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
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

/** A measured word of a caption (web ShadowingTextTiming). */
data class WordTiming(val textStart: Int, val textEnd: Int, val start: Double, val end: Double)
data class Cue(val text: String, val start: Double, val end: Double, val translation: String, val parts: List<Ruby>, val timings: List<WordTiming> = emptyList()) {
    /** web karaokeVisualFill: how much of the character at [offset] is sung at [time], 0..1 (null without measured timings). */
    fun fillAt(time: Double, offset: Int): Float? {
        if (timings.isEmpty()) return null
        val i = timings.indexOfFirst { offset >= it.textStart && offset < it.textEnd }
        if (i < 0) return 0f
        val w = timings[i]
        if (time < w.start) return 0f
        val finish = if (w.end > w.start) w.end else minOf(timings.getOrNull(i + 1)?.start ?: end, end, w.start + 0.9)
        if (finish <= w.start || time >= finish) return 1f
        val chars = cellsOf(text.substring(w.textStart, w.textEnd))
        var pos = 0; var k = 0
        for (ch in chars) { if (pos >= offset - w.textStart) break; pos += ch.length; k++ }
        return (((time - w.start) / (finish - w.start)) * chars.size - k).toFloat().coerceIn(0f, 1f)
    }
}

/** web validShadowingTimings: in order, inside the cue, and together spelling the whole line; otherwise the line falls back to estimated timing. */
internal fun parseTimings(text: String, start: Double, end: Double, e: JsonElement?): List<WordTiming> {
    val raw = e.arr().map { it.obj() ?: return emptyList() }
    if (raw.isEmpty()) return emptyList()
    var prevOffset = 0; var prevTime = start
    val out = raw.map { t ->
        val s = t.int("textStart"); val en = t.int("textEnd")
        val ts = (t["start"] as? JsonPrimitive)?.doubleOrNull; val te = (t["end"] as? JsonPrimitive)?.doubleOrNull
        if (s == null || en == null || ts == null || te == null || s < prevOffset || en <= s || en > text.length || text.substring(s, en) != t.str("text") ||
            ts < prevTime || te < ts || te > end + 0.001) return emptyList()
        prevOffset = en; prevTime = te
        WordTiming(s, en, ts, te)
    }
    return if (text.filterNot(Char::isWhitespace) == raw.joinToString("") { it.str("text") }.filterNot(Char::isWhitespace)) out else emptyList()
}

/** Sentence captions as the site stores them (/api/shadowing/video or /shadowing-captions/<id>.json). */
internal fun parseCues(e: JsonElement?): List<Cue> = e.obj()?.get("cues").arr().mapNotNull { it.obj() }.mapNotNull { c ->
    val start = (c["start"] as? JsonPrimitive)?.doubleOrNull ?: return@mapNotNull null
    val end = (c["end"] as? JsonPrimitive)?.doubleOrNull ?: return@mapNotNull null
    val text = c.str("text")
    Cue(text, start, end, c.str("translation"), readingParts(text, c["readings"].arr().mapNotNull { it.obj() }), parseTimings(text, start, end, c["timings"]))
}.sortedBy { it.start }.let { sorted ->
    // web normalizeShadowingTimeline: overlapping captions end where the next one starts (measured lines keep their own end).
    sorted.mapIndexed { i, c -> if (c.timings.isNotEmpty()) c else sorted.drop(i + 1).firstOrNull { it.start > c.start }?.let { n -> c.copy(end = minOf(c.end, n.start)) } ?: c }
}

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
    val context = androidx.compose.ui.platform.LocalContext.current
    var open by rememberSaveable { mutableStateOf<String?>(null) }
    var openMode by rememberSaveable { mutableStateOf("shadowing") }
    // Web /shadowing?v=<id>&edit=1&catalog=1 (Quản trị → "Sửa phụ đề"): open the video with the subtitle editor.
    var editOpen by rememberSaveable { mutableStateOf(false) }
    var catalogEdit by rememberSaveable { mutableStateOf(false) }
    LaunchedEffect(deepLink.value) {
        takeDeep("/shadowing")?.let { p -> queryParam(p, "v")?.let { parseVideoId(it) }?.let { v ->
            openMode = "shadowing"; editOpen = queryParam(p, "edit") == "1"; catalogEdit = editOpen && queryParam(p, "catalog") == "1"; open = v } }
    }
    var progress by remember { mutableStateOf(WatchProgress.all(context)) }
    val personal = rememberData("/api/shadowing/video") { e: JsonElement -> e.obj()?.get("videos").arr().mapNotNull { it.obj() } }.orEmpty()
    open?.let { id ->
        BackHandler { open = null; progress = WatchProgress.all(context) }
        val v = videos.firstOrNull { it.str("id") == id }
        ShadowingPlayer(id, v?.str("title") ?: personal.firstOrNull { it.str("videoId") == id }?.str("title").orEmpty(), v?.int("durationSeconds")?.toDouble() ?: 0.0,
            openMode, modifier, editOpen, catalogEdit) { open = null; editOpen = false; catalogEdit = false; progress = WatchProgress.all(context) }
        return
    }
    ShadowingLibrary(videos, personal, progress, modifier, onOpen = { id, m -> openMode = m; open = id }) { input ->
        parseVideoId(input)?.let { openMode = "shadowing"; open = it; null } ?: "Nhập link YouTube hợp lệ hoặc ID video gồm 11 ký tự."
    }
}

/** Bridge between the page's YouTube player and Compose. */
private class YouTube(private val onTime: (Double) -> Unit) {
    var web: WebView? = null
    private val main = Handler(Looper.getMainLooper())
    /** Web ShadowingPlayer status line: "Đang tải video…" until ready, or why the video cannot play. */
    var message by mutableStateOf("Đang tải video…")
    var ready by mutableStateOf(false)
    @JavascriptInterface fun time(t: Double) = main.post { onTime(t) }.let { }
    @JavascriptInterface fun onReady() = main.post { ready = true; message = "" }.let { }
    @JavascriptInterface fun onError(code: Int) = main.post {
        ready = false
        message = when (code) {
            -1 -> "Không tải được trình phát YouTube. Hãy kiểm tra mạng và thử lại."
            -2 -> "Video tải quá lâu. Hãy bấm ↻ để thử lại hoặc mở trên YouTube."
            101, 150 -> "Video không cho phép nhúng. Hãy mở trên YouTube hoặc chọn video khác."
            else -> "Không phát được video. Video có thể riêng tư, bị gỡ hoặc bị giới hạn."
        }
    }.let { }
    fun reload(id: String) { ready = false; message = "Đang tải video…"; web?.loadDataWithBaseURL(BuildConfig.SITE, playerHtml(id), "text/html", "utf-8", null) }
    fun play(from: Double? = null) = web?.evaluateJavascript((from?.let { "p.seekTo($it,true);" } ?: "") + "p.playVideo();", null)
    fun pause() = web?.evaluateJavascript("p.pauseVideo();", null)
    fun seek(t: Double) = web?.evaluateJavascript("p.seekTo($t,true);", null)
    /** Web: a rate the video does not offer falls back to 1× with a note. */
    fun speed(v: Float, fellBack: () -> Unit) = web?.evaluateJavascript(
        "(function(){var r=p.getAvailablePlaybackRates?p.getAvailablePlaybackRates():[1];if(r.indexOf($v)<0){p.setPlaybackRate(1);return false}p.setPlaybackRate($v);return true})()") {
        if (it == "false") { fellBack(); message = "Video này chưa hỗ trợ tốc độ đã chọn. Đã dùng tốc độ 1×." }
    }
}

/** WebView settings for the YouTube player (shared with the emulator test in androidTest). */
@SuppressLint("SetJavaScriptEnabled")
internal fun setupPlayer(web: WebView) = with(web) {
    settings.javaScriptEnabled = true
    // The YouTube embed keeps its player state in localStorage; without DOM storage the video stays black and never becomes ready.
    settings.domStorageEnabled = true
    settings.mediaPlaybackRequiresUserGesture = false
    webChromeClient = WebChromeClient()
    // Compose's AndroidView gives a view WRAP_CONTENT layout params; a WebView then lays its page out with a zero-height viewport,
    // so the player's height:100% is 0 px and only the black page shows (seen on the emulator: iframe 412×0). The size still comes from the Modifier.
    layoutParams = android.view.ViewGroup.LayoutParams(android.view.ViewGroup.LayoutParams.MATCH_PARENT, android.view.ViewGroup.LayoutParams.MATCH_PARENT)
}

internal fun playerHtml(id: String) = """
<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="strict-origin-when-cross-origin">
<style>html,body{margin:0;background:#000;height:100%}#p{width:100%;height:100%}</style></head><body><div id="p"></div>
<script>var t=setTimeout(function(){Android.onError(-1)},15000);</script>
<script src="https://www.youtube.com/iframe_api" onerror="Android.onError(-1)"></script>
<script>var p;function onYouTubeIframeAPIReady(){clearTimeout(t);t=setTimeout(function(){Android.onError(-2)},20000);
p=new YT.Player('p',{videoId:'$id',width:'100%',height:'100%',playerVars:{playsinline:1,rel:0,origin:'${BuildConfig.SITE}',cc_lang_pref:'ja',cc_load_policy:1},
events:{onReady:function(){clearTimeout(t);Android.onReady()},onError:function(e){clearTimeout(t);Android.onError(e.data)}}});
setInterval(function(){if(p&&p.getCurrentTime)Android.time(p.getCurrentTime())},200)}</script></body></html>"""

@SuppressLint("SetJavaScriptEnabled", "JavascriptInterface") // YouTube.time is annotated; lint sees remember's T
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun ShadowingPlayer(id: String, title: String, duration: Double, initialMode: String, modifier: Modifier, editInit: Boolean = false, catalog: Boolean = false, onBack: () -> Unit) {
    val api = LocalApi.current
    val context = androidx.compose.ui.platform.LocalContext.current
    var time by remember { mutableDoubleStateOf(0.0) }
    var stopAt by remember { mutableStateOf<Double?>(null) }
    val yt: YouTube = remember { YouTube { t -> time = t } }
    var cues by remember(id) { mutableStateOf<List<Cue>?>(null) }
    // Raw caption objects (id, readings, timings) kept for the subtitle editor; revision of the learner's own copy, like the web.
    var raw by remember(id) { mutableStateOf<List<JsonObject>>(emptyList()) }
    var revision by remember(id) { mutableStateOf<String?>(null) }
    var editing by remember(id) { mutableStateOf(editInit) }
    var titleNow by remember(id) { mutableStateOf(title) }
    val draftKey = "${LocalProfile.current.user.str("uid").ifEmpty { "guest" }}:$id"
    // Same order and lines as parseCues, so a line picked in the list is the line the editor changes.
    fun apply(list: List<JsonObject>) {
        raw = list.filter { (it["start"] as? JsonPrimitive)?.doubleOrNull != null && (it["end"] as? JsonPrimitive)?.doubleOrNull != null }
            .sortedBy { (it["start"] as JsonPrimitive).doubleOrNull }
        cues = parseCues(JsonObject(mapOf("cues" to kotlinx.serialization.json.JsonArray(raw))))
        if (raw.isNotEmpty()) ShadowingCaptions.save(context, draftKey, raw)
    }
    var notice by remember(id) { mutableStateOf("") }
    LaunchedEffect(id) {
        // Web order: the last captions kept on this device, then the shared / personal copy, the site's caption file,
        // the measured alignment file, and only when none of these exist YouTube's own captions (/api/shadowing/transcript).
        val saved = ShadowingCaptions.saved(context, draftKey)?.also { apply(it) }
        val stored = runCatching { Json.parseToJsonElement(api.get("/api/shadowing/video?videoId=$id")).obj() }.getOrNull()
        val list = stored?.get("cues").arr().mapNotNull { it.obj() }.takeIf { it.isNotEmpty() }?.let(ShadowingCaptions::prepare)
            ?: runCatching { Json.parseToJsonElement(api.get("/shadowing-captions/$id.json")).obj()?.takeIf { it.str("videoId") == id }?.get("cues").arr().mapNotNull { it.obj() } }.getOrNull()?.takeIf { it.isNotEmpty() }
            ?: runCatching { ShadowingCaptions.alignment(Json.parseToJsonElement(api.get("/shadowing-alignments/$id.json")), id) }.getOrNull()
            ?: if (saved != null) null else {
                val r = runCatching { kotlinx.coroutines.withTimeoutOrNull(40_000) { Json.parseToJsonElement(api.get("/api/shadowing/transcript?videoId=$id")).obj() } }
                val cuesNow = r.getOrNull()?.get("cues").arr().mapNotNull { it.obj() }
                when {
                    r.isFailure -> { notice = r.exceptionOrNull()?.message?.takeIf { !it.startsWith("HTTP") && it.isNotBlank() } ?: "Không lấy được phụ đề."; emptyList() }
                    r.getOrNull() == null -> { notice = "Tải phụ đề quá lâu. Hãy tải lại trang để thử lại."; emptyList() }
                    cuesNow.isEmpty() -> { notice = "Video không có phụ đề tiếng Nhật."; emptyList() }
                    else -> ShadowingCaptions.prepare(cuesNow)
                }
            }
        if (stored?.str("personal") == "true") revision = stored.str("revision").ifEmpty { null }
        stored?.str("title")?.takeIf { it.isNotEmpty() }?.let { titleNow = it }
        if (list != null) apply(list)
        ShadowingDraft.load(context, draftKey)?.let { (d, rev) -> revision = rev; apply(d); editing = true }
    }
    // Shared sentence analysis of this video (web /api/shadowing/analysis-file); optional.
    var analysis by remember(id) { mutableStateOf<Map<String, JsonObject>>(emptyMap()) }
    LaunchedEffect(id) { analysis = runCatching { parseAnalysisFile(Json.parseToJsonElement(api.get("/api/shadowing/analysis-file?videoId=$id")), id) }.getOrDefault(emptyMap()) }
    var insight by remember(id) { mutableStateOf<Cue?>(null) }
    // Auto pause at the end of the sentence being repeated.
    LaunchedEffect(time) { stopAt?.let { if (time >= it) { yt.pause(); stopAt = null } } }
    // Web watch progress: save every 5 s of movement; offer "Xem tiếp" when reopened.
    var resume by remember(id) { mutableDoubleStateOf(WatchProgress.resumeAt(WatchProgress.all(context)[id])) }
    var watched by remember(id) { mutableStateOf(WatchProgress.all(context)[id]?.watched == true) }
    var lastSaved by remember(id) { mutableDoubleStateOf(-1.0) }
    val total = if (duration > 0) duration else cues?.lastOrNull()?.end ?: 0.0
    LaunchedEffect(time) {
        if (time > 1 && total > 0 && kotlin.math.abs(time - lastSaved) >= 5) { lastSaved = time; WatchProgress.save(context, id, time, total)
            if (!watched && time >= total * 0.9) watched = true }
    }
    // A WebView plays on behind other apps; YouTube's terms forbid that and the learner cannot see the captions.
    androidx.lifecycle.compose.LifecycleEventEffect(androidx.lifecycle.Lifecycle.Event.ON_STOP) { yt.pause() }
    DisposableEffect(Unit) { onDispose { yt.web?.destroy(); yt.web = null } }
    Column(modifier.fillMaxSize()) {
        AndroidView({ ctx ->
            WebView(ctx).apply {
                setupPlayer(this)
                addJavascriptInterface(yt, "Android")
                // The site's origin, so YouTube treats it like the web app's embed.
                loadDataWithBaseURL(BuildConfig.SITE, playerHtml(id), "text/html", "utf-8", null)
                yt.web = this
            }
        }, Modifier.fillMaxWidth().aspectRatio(16 / 9f))
        if (yt.message.isNotEmpty()) Row(Modifier.fillMaxWidth().padding(12.dp, 4.dp, 12.dp, 0.dp), verticalAlignment = Alignment.CenterVertically) {
            Text(yt.message, color = Color(0xFFFDE68A).takeIf { Poko.dark } ?: Color(0xFFB45309), fontSize = 12.sp, modifier = Modifier.weight(1f))
            if (!yt.ready) TextButton({ yt.reload(id) }, contentPadding = PaddingValues(4.dp)) { Text("↻", fontSize = 16.sp, modifier = Modifier.a11y("Tải lại video")) }
        }
        // Web ShadowingHub modes: Bắt chước (karaoke list) and Chính tả (DictationPanel, list hidden until revealed).
        var mode by rememberSaveable(id) { mutableStateOf(initialMode) }
        var showSettings by remember { mutableStateOf(false) }
        var speed by rememberSaveable { mutableStateOf(1f) }
        val uri = androidx.compose.ui.platform.LocalUriHandler.current
        Row(Modifier.fillMaxWidth().padding(12.dp, 8.dp, 12.dp, 0.dp), verticalAlignment = Alignment.CenterVertically) {
            if (resume > 0) {
                Text("Đang xem dở tới ", fontSize = 12.sp)
                Text(fmtDuration(resume), fontSize = 12.sp, fontWeight = FontWeight.Bold)
                TextButton({ yt.play(resume); resume = 0.0 }) { Text("Xem tiếp", fontSize = 12.sp) }
                TextButton({ resume = 0.0 }) { Text("Xem từ đầu", fontSize = 12.sp, color = Poko.muted) }
            }
            Spacer(Modifier.weight(1f))
            Text(if (watched) "✓ Đã xem" else "Đánh dấu đã xem", fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = if (watched) Poko.success else Poko.muted,
                modifier = Modifier.clip(RoundedCornerShape(50)).border(1.dp, if (watched) Poko.success else Poko.line, RoundedCornerShape(50))
                    .clickable(role = androidx.compose.ui.semantics.Role.Button) { watched = !watched; WatchProgress.setWatched(context, id, watched) }.padding(10.dp, 5.dp)
                    .a11y(if (watched) "Bỏ đánh dấu đã xem" else "Đánh dấu video đã xem"))
        }
        var selected by rememberSaveable(id) { mutableIntStateOf(0) }
        var revealed by remember(id, selected) { mutableStateOf(false) }
        var autoPause by rememberSaveable { mutableStateOf(true) }
        val profile = LocalProfile.current
        Row(Modifier.fillMaxWidth().padding(4.dp, 0.dp, 12.dp, 0.dp), horizontalArrangement = Arrangement.spacedBy(3.dp), verticalAlignment = Alignment.CenterVertically) {
            TextButton(onBack, contentPadding = PaddingValues(4.dp)) { Text("‹", fontSize = 22.sp, modifier = Modifier.a11y("Về thư viện")) }
            listOf("shadowing" to "Bắt chước", "dictation" to "Chính tả", "analysis" to "Phân tích").forEach { (m, label) ->
                val on = mode == m
                Text(label, fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = if (on) Poko.onBrand else Poko.muted, textAlign = androidx.compose.ui.text.style.TextAlign.Center, maxLines = 1,
                    modifier = Modifier.weight(1f).clip(RoundedCornerShape(99.dp)).background(if (on) Poko.brand else Color.Transparent)
                        .border(1.dp, if (on) Poko.brand else Poko.line.copy(alpha = 0.2f), RoundedCornerShape(99.dp))
                        .clickable(role = androidx.compose.ui.semantics.Role.Tab) { mode = m; revealed = false; if (m == "dictation") { yt.pause(); stopAt = null } }
                        .padding(horizontal = 3.dp, vertical = 9.dp))
            }
            TextButton({ showSettings = !showSettings }, contentPadding = PaddingValues(4.dp)) { Text("⚙", fontSize = 18.sp, modifier = Modifier.a11y("Cài đặt")) }
        }
        var furi by rememberSaveable { mutableStateOf(true) }
        var vi by rememberSaveable { mutableStateOf(true) }
        ShadowingShowPills(furi, vi, { furi = !furi }, { vi = !vi }, Modifier.padding(horizontal = 12.dp, vertical = 2.dp))
        if (showSettings) FlowRow(Modifier.fillMaxWidth().padding(12.dp, 4.dp), horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Text("Tốc độ", color = Poko.muted, fontSize = 12.sp, modifier = Modifier.align(Alignment.CenterVertically))
            listOf(0.5f, 0.75f, 1f, 1.25f).forEach { n -> WebChip(speed == n, "${if (n == n.toInt().toFloat()) n.toInt().toString() else n.toString()}×") { speed = n; yt.speed(n) { speed = 1f } } }
            Text("↗ Mở trên YouTube", color = Poko.brandDeep, fontSize = 12.sp, fontWeight = FontWeight.SemiBold,
                modifier = Modifier.align(Alignment.CenterVertically).clickable { runCatching { uri.openUri("https://www.youtube.com/watch?v=$id") } }.padding(6.dp))
        }
        val list = cues
        if (mode == "dictation" && !list.isNullOrEmpty()) {
            val i = selected.coerceIn(0, list.lastIndex); val c = list[i]
            val playCue: () -> Unit = { stopAt = if (autoPause) c.end else null; yt.play(c.start) }
            ShadowingDictation(c.text, autoPause, { yt.pause(); autoPause = it }, playCue, { revealed = it },
                { selected = i - 1 }, { selected = i + 1 }, i > 0, i < list.lastIndex,
                onCorrect = { profile.earnOnce("dictation:$id:${jsNum(c.start)}:${c.text}", 20) },
                modifier = if (revealed) Modifier.fillMaxWidth().heightIn(max = 420.dp) else Modifier.weight(1f))
            if (revealed) KaraokeStage(list, i, time, furi, vi, analysis, Modifier.padding(horizontal = 12.dp).weight(1f, fill = false), hideAnswer = { revealed = false },
                onInsight = { insight = it }) { j -> selected = j; stopAt = null; yt.play(list[j].start) }
        } else if (mode == "analysis" && !list.isNullOrEmpty()) {
            val shown = list.indexOfLast { time >= it.start }.coerceAtLeast(0)
            insight?.let { c -> SentenceInsights(c.text, analysis[c.text]) { insight = null } }
            VideoLearning(id, list, shown, time, analysis, true, true, Modifier.weight(1f)) { insight = it }
        } else Column(Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(bottom = 12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            // Web phone order: the karaoke stage (the full transcript list is desktop-only there), the sentence insights, then the editor.
            val cs = cues
            when {
                cs == null -> Text("Đang tải phụ đề…", color = Poko.muted, modifier = Modifier.padding(16.dp))
                cs.isEmpty() && notice.isNotEmpty() -> Text(notice, color = Color(0xFFFDE68A).takeIf { Poko.dark } ?: Color(0xFFB45309), fontSize = 14.sp,
                    modifier = Modifier.padding(horizontal = 12.dp).fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(Color(0x1AF59E0B))
                        .border(1.dp, Color(0x4DF59E0B), RoundedCornerShape(12.dp)).padding(12.dp))
                cs.isEmpty() -> Text("Video này chưa có phụ đề từng câu. Bấm \"Soạn phụ đề video\" để thêm.", color = Poko.muted, modifier = Modifier.padding(16.dp))
                else -> KaraokeStage(cs, visibleCue(cs, time), time, furi, vi, analysis, Modifier.padding(horizontal = 12.dp),
                    onInsight = { if (!editing) insight = it }) { j -> stopAt = null; yt.play(cs[j].start); if (editing) selected = j }
            }
            insight?.let { c -> Box(Modifier.padding(horizontal = 12.dp)) { SentenceInsights(c.text, analysis[c.text]) { insight = null } } }
            TextButton({ yt.pause(); editing = !editing }, Modifier.padding(start = 8.dp)) { Text(if (editing) "Đóng soạn phụ đề" else "Soạn phụ đề video", fontSize = 13.sp, fontWeight = FontWeight.SemiBold) }
            if (editing) SubtitleEditor(id, titleNow, raw, selected.coerceIn(0, maxOf(0, raw.lastIndex)), revision, Modifier.padding(horizontal = 12.dp).heightIn(max = 380.dp),
                catalog = catalog, onChange = { next -> apply(next); ShadowingDraft.save(context, draftKey, next, revision) },
                onSaved = { rev, t -> revision = rev; titleNow = t; ShadowingDraft.clear(context, draftKey) })
        }
    }
}


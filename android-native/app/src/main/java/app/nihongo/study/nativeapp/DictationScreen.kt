package app.nihongo.study.nativeapp

import android.content.Context
import android.media.AudioAttributes
import android.media.MediaPlayer
import android.media.PlaybackParams
import android.os.Handler
import android.os.Looper
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.border
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.material3.Icon
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.wrapContentHeight
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.foundation.layout.wrapContentWidth
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.foundation.selection.toggleable
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil3.compose.AsyncImage
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.doubleOrNull

data class DChunk(val text: String, val reading: String, val parts: List<Ruby>)
data class DLine(val sp: String, val who: String, val ja: String, val vi: String, val file: String?, val slice: Pair<Double, Double>?,
                 val chunks: List<DChunk>, val blanks: Map<String, List<Int>>)
data class DLesson(val id: String, val level: String, val source: String, val q: String, val audio: String?, val lines: List<DLine>,
                   val quiz: JsonObject?, val credit: JsonObject?)

/** assets/data/dictation.json, written by scripts/export-data.ts (words and hidden words already worked out). */
internal fun parseDictation(e: JsonElement) = e.arr().mapNotNull { it.obj() }.map { l ->
    DLesson(l.str("id"), l.str("level"), l.str("source"), l.str("q"), l.str("audio").ifEmpty { null },
        l["lines"].arr().mapNotNull { it.obj() }.map { x ->
            val t = x["t"].arr().mapNotNull { (it as? JsonPrimitive)?.doubleOrNull }
            DLine(x.str("sp"), x.str("who"), x.str("ja"), x.str("vi"), x.str("a").ifEmpty { null }, if (t.size == 2) t[0] to t[1] else null,
                x["chunks"].arr().map { c -> c.arr().let { DChunk((it[0] as JsonPrimitive).content, (it[1] as JsonPrimitive).content, rubyParts(it[2])) } },
                x["blanks"].obj().orEmpty().mapValues { (_, v) -> v.arr().mapNotNull { (it as? JsonPrimitive)?.content?.toIntOrNull() } })
        }, l["quiz"].obj(), l["credit"].obj())
}

private val RATIOS = listOf("0.5" to "50%", "0.8" to "80%", "1" to "100%")
private val RATIO_HINT = mapOf(
    "0.5" to "Dễ: ẩn khoảng 50% từ. Mỗi câu ẩn tối thiểu 1 từ. Nghe và điền từ còn thiếu.",
    "0.8" to "Vừa: ẩn khoảng 80% từ. Nghe kỹ từng cụm.",
    "1" to "Khó: ẩn toàn bộ từ, chỉ còn trợ từ và dấu câu.")
private val SPEEDS = listOf(0.7f to "Chậm", 0.85f to "Vừa", 1f to "Thường")
private fun prefs(c: Context) = c.getSharedPreferences("dictation", Context.MODE_PRIVATE)

/** Plays a whole file or a [start, end] slice of one, with the phone's voice when there is no file or it fails. */
class ClipPlayer(private val speech: Speech) {
    private val players = HashMap<String, MediaPlayer>()
    private val ready = HashSet<String>()
    private val main = Handler(Looper.getMainLooper())
    private var current: MediaPlayer? = null
    private var done: (() -> Unit)? = null
    private var want: Triple<Pair<Double, Double>?, Float, String> = Triple(null, 1f, "")

    fun play(url: String?, slice: Pair<Double, Double>?, rate: Float, text: String, onEnd: () -> Unit) {
        stop()
        if (url == null) { speech.say(text); onEnd(); return }
        done = onEnd
        // The listeners below belong to the file's first play: they read the latest request from here.
        want = Triple(slice, rate, text)
        val full = BuildConfig.SITE + url
        val p = players.getOrPut(full) {
            MediaPlayer().apply {
                setAudioAttributes(AudioAttributes.Builder().setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build())
                setDataSource(full)
                setOnPreparedListener { ready += full; if (current === this) start(this, want.first, want.second) }
                setOnErrorListener { _, _, _ -> players.remove(full); ready -= full; release(); if (current === this) { current = null; speech.say(want.third); finish() }; true }
                setOnCompletionListener { if (current === this) finish() }
                prepareAsync()
            }
        }
        current = p
        if (full in ready) start(p, slice, rate)
    }

    private fun start(p: MediaPlayer, slice: Pair<Double, Double>?, rate: Float) {
        p.seekTo(((slice?.first ?: 0.0) * 1000).toInt())
        p.start()
        runCatching { p.playbackParams = PlaybackParams().setSpeed(rate) }
        val end = slice?.second ?: return
        main.post(object : Runnable {
            override fun run() {
                if (current !== p) return
                if (p.currentPosition >= end * 1000) { p.pause(); finish() } else main.postDelayed(this, 40)
            }
        })
    }

    private fun finish() { current = null; done?.invoke().also { done = null } }

    fun stop() {
        current?.let { runCatching { if (it.isPlaying) it.pause() } }
        current = null; done = null
        main.removeCallbacksAndMessages(null)
    }

    fun release() { stop(); players.values.forEach { it.release() }; players.clear() }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun DictationScreen(modifier: Modifier) {
    val lessons = rememberData(null, "data/dictation.json", ::parseDictation) ?: return
    val context = LocalContext.current
    var open by rememberSaveable { mutableStateOf<String?>(null) }
    LaunchedEffect(deepLink.value) { takeDeep("/nghe-chep")?.let { queryParam(it, "bai") }?.takeIf { id -> lessons.any { it.id == id } }?.let { open = it } }
    var level by rememberSaveable { mutableStateOf(prefs(context).getString("level", "N4")!!) }
    var progress by remember { mutableStateOf(readProgress(context)) }
    val lesson = lessons.firstOrNull { it.id == open }
    if (lesson != null) {
        BackHandler { open = null }
        DictationLesson(lesson, modifier, onBack = { open = null }, onDone = { pct, ratio -> progress = saveProgress(context, lesson.id, pct, ratio) },
            onNext = { val list = lessons.filter { it.level == lesson.level }; open = list[(list.indexOf(lesson) + 1) % list.size].id })
        return
    }
    DictationList(lessons, modifier, level, progress, { level = it; prefs(context).edit().putString("level", it).apply() }) { open = it }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun DictationList(lessons: List<DLesson>, modifier: Modifier, level: String, progress: JsonObject, onLevel: (String) -> Unit, onOpen: (String) -> Unit) {
    val shown = lessons.filter { level == "all" || it.level == level }
    val r12 = RoundedCornerShape(12.dp)
    // Web DictationPage list: header card (icon, title, levels with counts), then one row per lesson.
    LazyColumn(modifier.fillMaxSize(), contentPadding = PaddingValues(12.dp, 12.dp, 12.dp, 96.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        item {
            Column(Modifier.fillMaxWidth().padding(bottom = 6.dp).clip(RoundedCornerShape(16.dp)).background(Poko.card).border(1.dp, Poko.line, RoundedCornerShape(16.dp)).padding(16.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Box(Modifier.size(44.dp).clip(r12).background(Poko.tint), contentAlignment = Alignment.Center) {
                        Icon(Lucide.Headphones, null, tint = Poko.brand, modifier = Modifier.size(20.dp))
                    }
                    Column(Modifier.padding(start = 12.dp)) {
                        Text("Nghe chép", fontSize = 18.sp, fontWeight = FontWeight.Bold, color = Poko.ink)
                        Text("Nghe từng câu hội thoại JLPT và điền từ còn thiếu. Gõ romaji, chữ tự đổi sang kana.", color = Poko.muted, fontSize = 14.sp)
                    }
                }
                FlowRow(Modifier.padding(top = 16.dp), horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    listOf("N5", "N4", "N3", "N2", "N1", "all").forEach { lv ->
                        val n = if (lv == "all") lessons.size else lessons.count { it.level == lv }
                        if (n == 0) return@forEach
                        val on = level == lv
                        Text(buildAnnotatedString { append(if (lv == "all") "Tất cả" else lv); append(" "); withStyle(SpanStyle(color = (if (on) Poko.onBrand else Poko.muted).copy(alpha = 0.7f))) { append("$n") } },
                            color = if (on) Poko.onBrand else Poko.muted, fontSize = 12.sp, fontWeight = FontWeight.Bold,
                            modifier = Modifier.clip(CircleShape).background(if (on) Poko.brand else Color.Transparent).border(1.dp, if (on) Color.Transparent else Poko.line, CircleShape)
                                .clickable(role = Role.Tab) { onLevel(lv) }.semantics { selected = on }.padding(12.dp, 6.dp))
                    }
                }
            }
        }
        itemsIndexed(shown, key = { _, l -> l.id }) { i, l ->
            val done = progress[l.id].obj()
            Row(Modifier.fillMaxWidth().clip(r12).background(Poko.card).border(1.dp, Poko.line, r12).clickable { onOpen(l.id) }.padding(12.dp)) {
                Box(Modifier.size(32.dp).clip(CircleShape).background(if (done != null) Poko.successSoft else Poko.soft), contentAlignment = Alignment.Center) {
                    Text(if (done != null) "✓" else "${i + 1}", color = if (done != null) Poko.success else Poko.muted, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                }
                Column(Modifier.weight(1f).padding(horizontal = 12.dp)) {
                    Text(l.q.ifEmpty { l.lines.firstOrNull()?.ja.orEmpty() }, fontSize = 15.sp, fontWeight = FontWeight.SemiBold, color = Poko.ink, maxLines = 1,
                        overflow = TextOverflow.Ellipsis, style = TextStyle(localeList = JaLocale))
                    Text("${l.level} · ${l.lines.size} câu · ${l.source}" + (if (l.quiz != null) " · có câu hỏi đề thật" else "") +
                        (done?.let { " · đúng ${it.int("best")}% (mức ${Math.round(((it["ratio"] as? JsonPrimitive)?.doubleOrNull ?: 0.0) * 100)}%)" } ?: ""),
                        color = Poko.muted, fontSize = 12.sp, modifier = Modifier.padding(top = 2.dp))
                }
                Text("›", color = Poko.muted, fontSize = 18.sp, modifier = Modifier.padding(top = 2.dp))
            }
        }
    }
}

private fun readProgress(c: Context) = runCatching { Json.parseToJsonElement(prefs(c).getString("progress", "{}")!!).obj() }.getOrNull() ?: JsonObject(emptyMap())

/** Keeps the best result, a harder level beating any score at an easier one (as on the web). */
private fun saveProgress(c: Context, id: String, pct: Int, ratio: String): JsonObject {
    val all = readProgress(c)
    val old = all[id].obj()
    val oldRatio = (old?.get("ratio") as? JsonPrimitive)?.doubleOrNull ?: -1.0
    val r = ratio.toDouble()
    if (old != null && !(r > oldRatio || (r == oldRatio && pct > (old.int("best") ?: 0)))) return all
    val next = JsonObject(all + (id to JsonObject(mapOf("best" to JsonPrimitive(pct), "ratio" to JsonPrimitive(r)))))
    prefs(c).edit().putString("progress", next.toString()).apply()
    return next
}

private data class Blank(val value: String = "", val status: String = "empty", val helped: Boolean = false, val missed: Boolean = false) {
    val finished get() = status == "ok" || status == "shown"
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun DictationLesson(lesson: DLesson, modifier: Modifier, onDone: (Int, String) -> Unit, onNext: () -> Unit, onBack: () -> Unit = {}) {
    val context = LocalContext.current
    val profile = LocalProfile.current
    val speech = LocalSpeech.current
    val player = remember { ClipPlayer(speech) }
    DisposableEffect(Unit) { onDispose { player.release() } }
    var ratio by remember { mutableStateOf(prefs(context).getString("ratio", "0.5")!!) }
    var speed by remember { mutableStateOf(prefs(context).getFloat("speed", 0.85f)) }
    var showVi by remember { mutableStateOf(prefs(context).getBoolean("showVi", false)) }
    var tapToPlay by remember { mutableStateOf(prefs(context).getBoolean("tapToPlay", true)) }
    var autoNext by remember { mutableStateOf(prefs(context).getBoolean("autoNext", true)) }
    var current by remember(lesson.id, ratio) { mutableIntStateOf(0) }
    val blanks = remember(lesson.id, ratio) { mutableStateMapOf<String, Blank>() }
    val heard = remember(lesson.id, ratio) { mutableStateMapOf<Int, Boolean>() }
    var finished by remember(lesson.id, ratio) { mutableStateOf<Pair<Int, Boolean>?>(null) }
    var playing by remember { mutableStateOf<Int?>(null) }
    var playingAll by remember { mutableStateOf(false) }
    val counted = remember(lesson.id, ratio) { HashSet<Int>() }
    var locked by remember { mutableStateOf(profile.freeLocked("dictation")) }
    val hidden = lesson.lines.map { it.blanks[ratio].orEmpty() }
    fun key(line: Int, idx: Int) = "$line:$idx"
    fun get(k: String) = blanks[k] ?: Blank()
    fun lineDone(i: Int) = if (hidden[i].isNotEmpty()) hidden[i].all { get(key(i, it)).finished } else heard[i] == true

    fun play(line: Int, all: Boolean = false) {
        val l = lesson.lines.getOrNull(line) ?: run { playing = null; return }
        playing = line; playingAll = all
        // "Vừa" is the recording's own pace.
        player.play(if (lesson.audio != null && l.slice != null) lesson.audio else l.file, l.slice?.takeIf { lesson.audio != null }, speed + 0.15f, l.ja) {
            heard[line] = true
            if (all && line + 1 < lesson.lines.size) play(line + 1, true) else { playing = null; playingAll = false }
        }
    }
    LaunchedEffect(lesson.id, ratio) { play(0) }

    fun finish() {
        val all = hidden.flatMapIndexed { line, list -> list.map { get(key(line, it)) } }
        val clean = all.count { it.status == "ok" && !it.missed && !it.helped }
        val pct = if (all.isEmpty()) 100 else Math.round(clean * 100f / all.size)
        val amount = when (ratio) { "1" -> 30; "0.8" -> 25; else -> 20 }
        finished = pct to profile.earnOnce("dictation:${lesson.id}:$ratio", amount)
        Sfx.play(true)
        onDone(pct, ratio)
    }
    fun advance() {
        // Each sentence finished for the first time uses one free try.
        if (counted.add(current)) { profile.useFree("dictation"); locked = profile.freeLocked("dictation") }
        heard[current] = true
        if (lesson.lines.indices.all(::lineDone)) { finish(); return }
        val target = lesson.lines.indices.firstOrNull { it > current && !lineDone(it) } ?: lesson.lines.indices.first { !lineDone(it) }
        current = target; if (autoNext) play(target)
    }
    fun check() {
        var wrong = 0; var empty = 0
        for (idx in hidden[current]) {
            val k = key(current, idx); val b = get(k)
            if (b.finished) continue
            if (b.value.isBlank()) { empty++; continue }
            val c = lesson.lines[current].chunks[idx]
            blanks[k] = if (Kana.isCorrect(b.value, c.text, c.reading)) b.copy(status = "ok") else { wrong++; b.copy(status = "bad", missed = true) }
        }
        if (wrong > 0) Sfx.play(false)
        if (wrong == 0 && empty == 0) { if (hidden[current].isNotEmpty()) Sfx.play(true); advance() }
    }
    fun reveal() = hidden[current].forEach { idx ->
        val k = key(current, idx); val b = get(k)
        if (b.status != "ok") blanks[k] = b.copy(value = Kana.toHira(lesson.lines[current].chunks[idx].reading), status = "shown")
    }
    fun hint() {
        val idx = hidden[current].firstOrNull { !get(key(current, it)).finished } ?: return
        val k = key(current, idx); val b = get(k); val answer = Kana.toHira(lesson.lines[current].chunks[idx].reading)
        val typed = Kana.toHira(Kana.fromRomaji(b.value, true))
        val n = typed.zip(answer).takeWhile { (a, c) -> a == c }.size
        val value = answer.take(minOf(answer.length, n + 1))
        blanks[k] = b.copy(value = value, status = if (value == answer) "ok" else "empty", helped = true)
    }

    if (locked && finished == null && !lineDone(current)) { Column(modifier.padding(16.dp)) { VipLimit("Nghe chép") }; return }
    val r12 = RoundedCornerShape(12.dp)
    fun tag(line: DLine) = when (line.sp) { "R" -> line.who; "N" -> "Dẫn"; else -> line.who.ifEmpty { if (line.sp == "M") "A" else "B" } }
    @Composable fun Seg(label: String, on: Boolean, bg: Color, fg: Color, offBg: Color, offFg: Color, shape: RoundedCornerShape, onClick: () -> Unit) =
        Text(label, color = if (on) fg else offFg, fontSize = 13.sp, fontWeight = FontWeight.Bold, modifier = Modifier.clip(shape).background(if (on) bg else offBg)
            .clickable(role = Role.Button, onClick = onClick).semantics { selected = on }.padding(horizontal = 14.dp, vertical = 8.dp))
    // Web DictationPage: back row, primary player card with a waveform per sentence, switches, level of blanks, then one sentence at a time.
    Column(modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(12.dp, 12.dp, 12.dp, 96.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text("‹ Bài nghe", color = Poko.muted, fontSize = 14.sp, fontWeight = FontWeight.SemiBold,
                modifier = Modifier.clip(RoundedCornerShape(8.dp)).clickable(role = Role.Button, onClick = onBack).padding(8.dp, 6.dp))
            Spacer(Modifier.weight(1f))
            Text(lesson.level, fontSize = 12.sp, fontWeight = FontWeight.Bold, color = Poko.ink,
                modifier = Modifier.clip(CircleShape).background(Poko.soft).padding(10.dp, 4.dp))
        }
        Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(Poko.brand).padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(44.dp).clip(CircleShape).background(Poko.onBrand)
                .clickable(role = Role.Button) { if (playingAll) { player.stop(); playing = null; playingAll = false } else play(0, true) }
                .a11y(if (playingAll) "Dừng" else "Nghe cả bài"), contentAlignment = Alignment.Center) {
                Text(if (playingAll) "❚❚" else "▶", color = Poko.brand, fontSize = 16.sp, fontWeight = FontWeight.Bold)
            }
            Column(Modifier.weight(1f).padding(start = 12.dp)) {
                Row(Modifier.fillMaxWidth().height(32.dp), horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                    lesson.lines.forEachIndexed { i, l ->
                        val alpha = if (playing == i) 1f else if (lineDone(i)) 0.7f else 0.35f
                        // Like the web's overflow-hidden: a short slot shows only the bars that fit.
                        Box(Modifier.weight(maxOf(4, l.ja.length).toFloat()).fillMaxHeight().clipToBounds().clickable { play(i) }.a11y("Nghe câu ${i + 1}").alpha(alpha)) {
                            Row(Modifier.fillMaxHeight().wrapContentWidth(Alignment.Start, unbounded = true), horizontalArrangement = Arrangement.spacedBy(2.dp), verticalAlignment = Alignment.CenterVertically) {
                                waveBars(l.ja).forEach { h -> Box(Modifier.width(2.dp).fillMaxHeight(h / 100f).clip(CircleShape).background(Poko.onBrand)) }
                            }
                        }
                    }
                }
                FlowRow(Modifier.fillMaxWidth().padding(top = 4.dp), verticalArrangement = Arrangement.Center, horizontalArrangement = Arrangement.SpaceBetween) {
                    Text("文 ${(playing ?: current) + 1} / ${lesson.lines.size} · đã xong ${lesson.lines.indices.count(::lineDone)}", color = Poko.onBrand.copy(alpha = 0.9f),
                        fontSize = 12.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(vertical = 3.dp))
                    Row(Modifier.clip(CircleShape).background(Color.Black.copy(alpha = 0.15f)).padding(2.dp).semantics { contentDescription = "Tốc độ đọc" }) {
                        SPEEDS.forEach { (s, label) ->
                            Text(label, color = if (speed == s) Poko.brand else Poko.onBrand.copy(alpha = 0.8f), fontSize = 11.sp, fontWeight = FontWeight.Bold,
                                modifier = Modifier.clip(CircleShape).background(if (speed == s) Poko.onBrand else Color.Transparent)
                                    .clickable(role = Role.Button) { speed = s; prefs(context).edit().putFloat("speed", s).apply() }.semantics { selected = speed == s }.padding(10.dp, 2.dp))
                        }
                    }
                }
            }
        }
        FlowRow(horizontalArrangement = Arrangement.spacedBy(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            listOf("Bấm vào câu là phát câu đó" to tapToPlay, "Tự phát câu tiếp theo" to autoNext).forEachIndexed { n, (label, on) ->
                Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.toggleable(on, role = Role.Switch) { v ->
                    if (n == 0) tapToPlay = v else autoNext = v
                    prefs(context).edit().putBoolean(if (n == 0) "tapToPlay" else "autoNext", v).apply()
                }) {
                    Box(Modifier.size(36.dp, 20.dp).clip(CircleShape).background(if (on) Poko.brand else Poko.line).padding(2.dp), contentAlignment = if (on) Alignment.CenterEnd else Alignment.CenterStart) {
                        Box(Modifier.size(16.dp).clip(CircleShape).background(Color.White))
                    }
                    Text(label, fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = Poko.ink, modifier = Modifier.padding(start = 8.dp))
                }
            }
        }
        FlowRow(Modifier.fillMaxWidth().clip(r12).background(Poko.card).border(1.dp, Poko.line, r12).padding(8.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp, Alignment.CenterVertically)) {
            RATIOS.forEach { (r, label) -> Seg(label, ratio == r, Poko.brand, Poko.onBrand, Poko.soft, Poko.muted, RoundedCornerShape(8.dp)) { ratio = r; prefs(context).edit().putString("ratio", r).apply() } }
            Text(RATIO_HINT[ratio].orEmpty(), color = Poko.muted, fontSize = 12.sp, modifier = Modifier.widthIn(min = 192.dp).weight(1f).align(Alignment.CenterVertically))
            Seg(if (showVi) "Ẩn bản dịch" else "Xem bản dịch", showVi, Poko.ink, Poko.card, Poko.soft, Poko.muted, RoundedCornerShape(8.dp)) {
                showVi = !showVi; prefs(context).edit().putBoolean("showVi", showVi).apply() }
        }
        Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(Poko.card).border(1.dp, Poko.line, RoundedCornerShape(16.dp)).padding(12.dp)) {
            FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.semantics { contentDescription = "Các câu" }) {
                lesson.lines.indices.forEach { i ->
                    val done = lineDone(i); val now = i == current
                    Box(Modifier.size(32.dp).clip(CircleShape).background(if (now) Poko.ink else if (done) Poko.success else Color.Transparent)
                        .border(1.dp, if (now || done) Color.Transparent else Poko.line, CircleShape)
                        .clickable(role = Role.Button) { current = i; if (tapToPlay) play(i) }.a11y("Câu ${i + 1}${if (done) ", đã xong" else ""}"), contentAlignment = Alignment.Center) {
                        Text(if (done && !now) "✓" else "${i + 1}", color = if (now || done) Poko.card else Poko.muted, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                    }
                }
            }
            val fin = finished
            if (fin != null) {
                val (pct, reward) = fin
                Column(Modifier.padding(top = 16.dp).fillMaxWidth().clip(r12).background(Poko.successSoft).padding(16.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                    Text("$pct%", fontSize = 24.sp, fontWeight = FontWeight.Bold, color = Poko.success)
                    Text("số ô đúng ngay lần đầu, không cần gợi ý" + if (reward) " · +${when (ratio) { "1" -> 30; "0.8" -> 25; else -> 20 }} EXP" else "",
                        fontSize = 14.sp, color = Poko.ink, textAlign = TextAlign.Center, modifier = Modifier.padding(top = 4.dp))
                    FlowRow(Modifier.padding(top = 12.dp), horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        @Composable fun Btn(t: String, primary: Boolean, onClick: () -> Unit) = Text(t, color = if (primary) Poko.onBrand else Poko.ink, fontSize = 14.sp, fontWeight = FontWeight.Bold,
                            modifier = Modifier.clip(RoundedCornerShape(8.dp)).background(if (primary) Poko.brand else Poko.card)
                                .border(1.dp, if (primary) Color.Transparent else Poko.line, RoundedCornerShape(8.dp)).clickable(role = Role.Button, onClick = onClick).padding(12.dp, 8.dp))
                        Btn("↺ Làm lại", false) { blanks.clear(); heard.clear(); counted.clear(); finished = null; current = 0; play(0) }
                        if (ratio != "1") Btn("Thử mức ${if (ratio == "0.5") "80" else "100"}%", false) {
                            ratio = if (ratio == "0.5") "0.8" else "1"; prefs(context).edit().putString("ratio", ratio).apply() }
                        Btn("Bài tiếp ›", true, onNext)
                    }
                    // Whole transcript for review: tap a line to hear it again.
                    lesson.lines.forEachIndexed { i, l ->
                        Row(Modifier.padding(top = 8.dp).fillMaxWidth().clip(RoundedCornerShape(8.dp)).background(Poko.card).clickable { play(i) }.padding(10.dp)) {
                            tag(l).takeIf { it.isNotEmpty() }?.let { Text(it, fontSize = 11.sp, fontWeight = FontWeight.Bold, color = Poko.ink, style = TextStyle(localeList = JaLocale),
                                modifier = Modifier.padding(top = 4.dp, end = 8.dp).clip(RoundedCornerShape(4.dp)).background(Poko.soft).padding(horizontal = 6.dp)) }
                            Column(Modifier.weight(1f)) {
                                FlowRow(verticalArrangement = Arrangement.Center) { l.chunks.forEach { RubyText(it.parts, size = 16.sp) } }
                                if (l.vi.isNotEmpty()) Text(l.vi, color = Poko.muted, fontSize = 12.sp)
                            }
                        }
                    }
                }
            } else {
                val i = current; val line = lesson.lines[i]
                Row(Modifier.padding(top = 16.dp).height(IntrinsicSize.Min)) {
                    Box(Modifier.width(4.dp).fillMaxHeight().background(Poko.brand))
                    Column(Modifier.weight(1f).padding(start = 12.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Box(Modifier.size(36.dp).clip(CircleShape).background(Poko.brand)
                                .clickable(role = Role.Button) { if (playing == i && !playingAll) { player.stop(); playing = null } else play(i) }
                                .a11y("Nghe câu này"), contentAlignment = Alignment.Center) {
                                Text(if (playing == i) "❚❚" else "🔊", color = Poko.onBrand, fontSize = 13.sp)
                            }
                            tag(line).takeIf { it.isNotEmpty() }?.let { Text(it, fontSize = 12.sp, fontWeight = FontWeight.Bold, style = TextStyle(localeList = JaLocale),
                                color = if (line.sp == "F") Poko.brand else Poko.muted, modifier = Modifier.padding(start = 8.dp).clip(RoundedCornerShape(4.dp))
                                    .background(if (line.sp == "F") Poko.tint else Poko.soft).padding(6.dp, 2.dp)) }
                            Text("文 ${i + 1}/${lesson.lines.size} · ${if (hidden[i].isEmpty()) "câu đệm" else "${hidden[i].size} ô trống"}",
                                color = Poko.muted, fontSize = 12.sp, fontWeight = FontWeight.Bold, modifier = Modifier.padding(start = 8.dp))
                        }
                        // Tapping the sentence (not a blank) replays it.
                        FlowRow(Modifier.padding(top = 12.dp).fillMaxWidth().clickable(enabled = tapToPlay, indication = null, interactionSource = null) { play(i) },
                            verticalArrangement = Arrangement.Center) {
                            line.chunks.forEachIndexed { idx, c ->
                                val k = key(i, idx); val b = get(k)
                                when {
                                    idx !in hidden[i] -> RubyText(c.parts, size = 18.sp)
                                    b.finished -> RubyText(c.parts, size = 18.sp, color = if (b.status == "ok" && !b.helped) Poko.success else Poko.accent,
                                        modifier = Modifier.padding(horizontal = 2.dp).clip(RoundedCornerShape(6.dp))
                                            .background(if (b.status == "ok" && !b.helped) Poko.successSoft else Poko.soft).padding(horizontal = 4.dp))
                                    else -> BasicTextField(b.value, { v -> blanks[k] = b.copy(value = Kana.fromRomaji(v), status = "empty") },
                                        singleLine = true, textStyle = TextStyle(fontSize = 16.sp, localeList = JaLocale, color = Poko.ink, textAlign = TextAlign.Center),
                                        cursorBrush = SolidColor(Poko.brand),
                                        keyboardOptions = KeyboardOptions(imeAction = ImeAction.Next), keyboardActions = KeyboardActions(onNext = { check() }),
                                        modifier = Modifier.padding(2.dp).width(126.dp).height(36.dp).a11y("Ô trống ${idx + 1}").clip(RoundedCornerShape(6.dp)).background(Poko.cream)
                                            .border(2.dp, if (b.status == "bad") Poko.error else Poko.line, RoundedCornerShape(6.dp)).wrapContentHeight().padding(horizontal = 6.dp))
                                }
                            }
                        }
                        if (hidden[i].isEmpty()) Text("Câu đệm — chỉ cần nghe.", color = Poko.muted, fontSize = 12.sp)
                        if (showVi && line.vi.isNotEmpty()) Text(line.vi, color = Poko.muted, fontSize = 14.sp, fontStyle = FontStyle.Italic, modifier = Modifier.padding(top = 4.dp))
                        Row(Modifier.padding(top = 16.dp).fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                            if (hidden[i].isNotEmpty() && !lineDone(i)) {
                                Text("💡 Gợi ý", color = Poko.muted, fontSize = 12.sp, fontWeight = FontWeight.Bold,
                                    modifier = Modifier.clip(RoundedCornerShape(8.dp)).clickable(role = Role.Button, onClick = ::hint).padding(10.dp, 8.dp))
                                Text("👁 Xem đáp án", color = Poko.muted, fontSize = 12.sp, fontWeight = FontWeight.Bold,
                                    modifier = Modifier.clip(RoundedCornerShape(8.dp)).clickable(role = Role.Button, onClick = ::reveal).padding(10.dp, 8.dp))
                            }
                            Spacer(Modifier.weight(1f))
                            Text(if (lineDone(i) || hidden[i].isEmpty()) "Câu tiếp theo ›" else "✓ Kiểm tra", color = Poko.onBrand, fontSize = 14.sp, fontWeight = FontWeight.Bold,
                                modifier = Modifier.clip(RoundedCornerShape(8.dp)).background(Poko.brand).clickable(role = Role.Button, onClick = ::check).padding(16.dp, 8.dp))
                        }
                    }
                }
            }
        }
        lesson.quiz?.let { DictationQuiz(lesson, it) { play(0, true) } }
        lesson.credit?.let { Text("Nguồn: ${it.str("text")}", color = Poko.muted, fontSize = 11.sp, modifier = Modifier.padding(horizontal = 4.dp)) }
    }
}

/** Web waveBars: decorative bars for a sentence, stable heights (percent) from its text. */
internal fun waveBars(text: String): List<Int> {
    if (text.isEmpty()) return List(5) { 25 }
    var h = 7
    return List(minOf(28, maxOf(5, Math.round(text.length / 1.6).toInt()))) { i -> h = (h * 31 + text[i % text.length].code) % 997; 25 + h % 75 }
}

/** The real exam question of a recorded lesson. */
@Composable
private fun DictationQuiz(lesson: DLesson, q: JsonObject, onPlayAll: () -> Unit) = Section("Câu hỏi đề thi") {
    val profile = LocalProfile.current
    var picked by rememberSaveable { mutableStateOf<Int?>(null) }
    val correct = q.int("correct") ?: -1
    Row(verticalAlignment = Alignment.CenterVertically) {
        Text("Câu hỏi thật · JLPT N4 đề mẫu ${if (lesson.audio.orEmpty().contains("2012")) 2012 else 2018}", color = Poko.brand,
            fontSize = 11.sp, fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
        TextButton(onPlayAll) { Text("▶ Nghe cả bài", fontSize = 12.sp) }
    }
    Text(q.str("q"), fontSize = 16.sp, style = TextStyle(localeList = JaLocale))
    if (q.str("image").isNotEmpty()) AsyncImage(BuildConfig.SITE + q.str("image"), null, contentScale = ContentScale.FillWidth,
        modifier = Modifier.fillMaxWidth().padding(vertical = 8.dp))
    q.strs("options").forEachIndexed { i, o ->
        val tone = when { picked == null -> Poko.ink; i == correct -> Poko.success; i == picked -> Poko.error; else -> Poko.muted }
        Text("${i + 1}. $o", color = tone, fontSize = 16.sp, style = TextStyle(localeList = JaLocale),
            modifier = Modifier.fillMaxWidth().clickable(enabled = picked == null) {
                picked = i
                Sfx.play(i == correct)
                if (i == correct) profile.earnOnce("dictation-quiz:${lesson.id}", 10)
            }.padding(vertical = 8.dp))
    }
    picked?.let { p ->
        Text(if (p == correct) "Chính xác! " else "Chưa đúng — đáp án là ${correct + 1}. ", color = if (p == correct) Poko.success else Poko.error,
            fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
        if (q.str("note").isNotEmpty()) Text(q.str("note"), color = Poko.muted, fontSize = 13.sp)
    }
}

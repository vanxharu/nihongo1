package app.nihongo.study.nativeapp

import android.content.Context
import android.media.AudioAttributes
import android.media.MediaPlayer
import android.media.PlaybackParams
import android.os.Handler
import android.os.Looper
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.border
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
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.OutlinedButton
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
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.IconButton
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
        DictationLesson(lesson, modifier, onDone = { pct, ratio -> progress = saveProgress(context, lesson.id, pct, ratio) },
            onNext = { val list = lessons.filter { it.level == lesson.level }; open = list[(list.indexOf(lesson) + 1) % list.size].id })
        return
    }
    val chip = FilterChipDefaults.filterChipColors(selectedContainerColor = Poko.brand.copy(alpha = 0.2f))
    val shown = lessons.filter { level == "all" || it.level == level }
    LazyColumn(modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        item {
            Text("Nghe từng câu hội thoại JLPT và điền từ còn thiếu. Gõ romaji, chữ tự đổi sang kana.", color = Poko.muted, fontSize = 13.sp)
            LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.padding(top = 8.dp)) {
                items(listOf("N5", "N4", "N3", "N2", "N1", "all")) { lv ->
                    val n = if (lv == "all") lessons.size else lessons.count { it.level == lv }
                    FilterChip(level == lv, { level = lv; prefs(context).edit().putString("level", lv).apply() },
                        { Text("${if (lv == "all") "Tất cả" else lv} $n") }, colors = chip)
                }
            }
        }
        items(shown, key = { it.id }) { l ->
            val done = progress[l.id].obj()
            Card(onClick = { open = l.id }) {
                Text(l.q.ifEmpty { l.lines.firstOrNull()?.ja.orEmpty() }, fontWeight = FontWeight.Bold, maxLines = 1, style = TextStyle(localeList = JaLocale))
                Text(listOfNotNull(l.level, "${l.lines.size} câu", l.source, if (l.quiz != null) "có câu hỏi đề thật" else null,
                    done?.let { "✓ đúng ${it.int("best")}% (mức ${((it["ratio"] as? JsonPrimitive)?.doubleOrNull ?: 0.0).times(100).toInt()}%)" })
                    .joinToString(" · "), color = if (done != null) Poko.success else Poko.muted, fontSize = 12.sp)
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
internal fun DictationLesson(lesson: DLesson, modifier: Modifier, onDone: (Int, String) -> Unit, onNext: () -> Unit) {
    val context = LocalContext.current
    val profile = LocalProfile.current
    val speech = LocalSpeech.current
    val player = remember { ClipPlayer(speech) }
    DisposableEffect(Unit) { onDispose { player.release() } }
    val chip = FilterChipDefaults.filterChipColors(selectedContainerColor = Poko.brand.copy(alpha = 0.2f))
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
    val counted = remember(lesson.id, ratio) { HashSet<Int>() }
    var locked by remember { mutableStateOf(profile.freeLocked("dictation")) }
    val hidden = lesson.lines.map { it.blanks[ratio].orEmpty() }
    fun key(line: Int, idx: Int) = "$line:$idx"
    fun get(k: String) = blanks[k] ?: Blank()
    fun lineDone(i: Int) = if (hidden[i].isNotEmpty()) hidden[i].all { get(key(i, it)).finished } else heard[i] == true

    fun play(line: Int, all: Boolean = false) {
        val l = lesson.lines.getOrNull(line) ?: run { playing = null; return }
        playing = line
        // "Vừa" is the recording's own pace.
        player.play(if (lesson.audio != null && l.slice != null) lesson.audio else l.file, l.slice?.takeIf { lesson.audio != null }, speed + 0.15f, l.ja) {
            heard[line] = true
            if (all && line + 1 < lesson.lines.size) play(line + 1, true) else playing = null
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
    Column(modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.Center,
            modifier = Modifier.semantics { contentDescription = "Tốc độ đọc" }) {
            SPEEDS.forEach { (s, label) -> FilterChip(speed == s, { speed = s; prefs(context).edit().putFloat("speed", s).apply() }, { Text(label) }, colors = chip) }
        }
        listOf("Bấm vào câu là phát câu đó" to tapToPlay, "Tự phát câu tiếp theo" to autoNext).forEachIndexed { n, (label, on) ->
            Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.toggleable(on, role = Role.Switch) { v ->
                if (n == 0) tapToPlay = v else autoNext = v
                prefs(context).edit().putBoolean(if (n == 0) "tapToPlay" else "autoNext", v).apply()
            }) {
                Switch(on, null, colors = SwitchDefaults.colors(checkedTrackColor = Poko.brand))
                Text("  $label", fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
            }
        }
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.Center) {
            RATIOS.forEach { (r, label) -> FilterChip(ratio == r, { ratio = r; prefs(context).edit().putString("ratio", r).apply() }, { Text(label) }, colors = chip) }
            FilterChip(showVi, { showVi = !showVi; prefs(context).edit().putBoolean("showVi", showVi).apply() },
                { Text(if (showVi) "Ẩn bản dịch" else "Xem bản dịch") }, colors = chip)
        }
        Text(RATIO_HINT[ratio].orEmpty(), color = Poko.muted, fontSize = 12.sp)
        Row(verticalAlignment = Alignment.CenterVertically) {
            Button({ if (playing != null) { player.stop(); playing = null } else play(0, true) }, colors = ButtonDefaults.buttonColors(containerColor = Poko.brand)) {
                Text(if (playing != null) "⏸ Dừng" else "▶ Nghe cả bài")
            }
            Text("  文 ${(playing ?: current) + 1} / ${lesson.lines.size} · đã xong ${lesson.lines.indices.count(::lineDone)}", color = Poko.muted, fontSize = 13.sp)
        }
        finished?.let { (pct, reward) ->
            Card {
                Text("$pct%", fontSize = 30.sp, fontWeight = FontWeight.ExtraBold, color = Poko.success)
                Text("số ô đúng ngay lần đầu, không cần gợi ý" + if (reward) " · +${when (ratio) { "1" -> 30; "0.8" -> 25; else -> 20 }} EXP" else "", fontSize = 14.sp)
                Row { TextButton({ blanks.clear(); heard.clear(); finished = null; current = 0; play(0) }) { Text("Làm lại") }
                    Button(onNext, colors = ButtonDefaults.buttonColors(containerColor = Poko.brand)) { Text("Bài tiếp ›") } }
            }
        }
        lesson.lines.forEachIndexed { i, line ->
            val active = i == current && finished == null
            val tag = when (line.sp) { "R" -> line.who; "N" -> "Dẫn"; else -> line.who.ifEmpty { if (line.sp == "M") "A" else "B" } }
            Column(Modifier.fillMaxWidth().border(if (active) 2.dp else 0.dp, if (active) Poko.brand else Color.Transparent, RoundedCornerShape(18.dp))) {
                Card(onClick = if (active) ({ if (tapToPlay) play(i) }) else ({ current = i; if (tapToPlay) play(i) })) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(if (playing == i) "🔊 $tag" else tag, color = Poko.brandDeep, fontWeight = FontWeight.Bold, fontSize = 12.sp, modifier = Modifier.weight(1f))
                        if (active) Text("文 ${i + 1}/${lesson.lines.size} · ${if (hidden[i].isEmpty()) "câu đệm" else "${hidden[i].size} ô trống"}  ",
                            color = Poko.muted, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                        IconButton({ if (playing == i) { player.stop(); playing = null } else play(i) }, Modifier.a11y("Nghe câu này")) { Text(if (playing == i) "⏸" else "🔊") }
                    }
                    FlowRow(verticalArrangement = Arrangement.Center) {
                        line.chunks.forEachIndexed { idx, c ->
                            val k = key(i, idx); val b = get(k)
                            when {
                                idx !in hidden[i] || b.finished || lineDone(i) -> RubyText(c.parts, size = 18.sp,
                                    color = when { idx !in hidden[i] -> Poko.ink; b.status == "shown" -> Poko.accent; else -> Poko.success })
                                active -> BasicTextField(b.value, { v -> blanks[k] = b.copy(value = Kana.fromRomaji(v), status = "empty") },
                                    singleLine = true, textStyle = TextStyle(fontSize = 18.sp, localeList = JaLocale, color = if (b.status == "bad") Poko.error else Poko.ink),
                                    keyboardOptions = KeyboardOptions(imeAction = ImeAction.Done), keyboardActions = KeyboardActions(onDone = { check() }),
                                    modifier = Modifier.padding(2.dp).width(IntrinsicSize.Min).widthIn(min = (c.reading.length * 18 + 16).dp)
                                        .border(1.5.dp, if (b.status == "bad") Poko.error else Poko.brand, RoundedCornerShape(8.dp)).padding(horizontal = 6.dp, vertical = 4.dp))
                                else -> Text("＿".repeat(c.reading.length.coerceIn(2, 6)), color = Poko.muted, fontSize = 18.sp)
                            }
                        }
                    }
                    if (active && hidden[i].isEmpty()) Text("Câu đệm — chỉ cần nghe.", color = Poko.muted, fontSize = 12.sp)
                    if (showVi && line.vi.isNotEmpty()) Text(line.vi, color = Poko.muted, fontSize = 14.sp)
                    if (active) FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.padding(top = 8.dp)) {
                        Button(::check, colors = ButtonDefaults.buttonColors(containerColor = Poko.brand)) { Text(if (lineDone(i) || hidden[i].isEmpty()) "Câu tiếp theo ›" else "✓ Kiểm tra") }
                        if (hidden[i].isNotEmpty() && !lineDone(i)) {
                            OutlinedButton(::hint) { Text("Gợi ý") }
                            TextButton(::reveal) { Text("Xem đáp án") }
                        }
                    }
                }
            }
        }
        lesson.quiz?.let { DictationQuiz(lesson, it) { play(0, true) } }
        lesson.credit?.let { Text("Nguồn: ${it.str("text")}", color = Poko.muted, fontSize = 11.sp) }
    }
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

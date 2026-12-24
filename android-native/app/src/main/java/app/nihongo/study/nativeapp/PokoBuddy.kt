package app.nihongo.study.nativeapp

import android.content.Context
import android.provider.Settings
import android.util.LruCache
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.imageResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.sin
import kotlin.random.Random

data class PokoReaction(val mood: String, val sprite: String, val ja: String, val vi: String, val line: Int)

/** Web utils/poko.ts: what Poko does for each answer. Data: assets/data/pokoReactions.json, a copy made by scripts/make-poko-sprites.py. */
class PokoReactions(text: String) {
    private val root = Json.parseToJsonElement(text).jsonObject
    private val moods = root["moods"]!!.jsonObject
    private val idles = root["idle"]!!.jsonObject
    private var right = 0
    private var wrong = 0
    val sprites: Set<String> get() = moods.values.flatMap { m -> strings(m.jsonObject, "sprites") }.toSet() + idles.values.map { it.jsonPrimitive.content }

    private fun strings(o: JsonObject, key: String) = o[key]!!.jsonArray.map { it.jsonPrimitive.content }
    fun idle(place: String) = (idles[place] as? JsonPrimitive ?: idles["default"]!!.jsonPrimitive).content
    fun reset() { right = 0; wrong = 0 }

    /** Every 5th right answer in a row is a bigger cheer, every 3rd wrong one is encouragement instead of teasing. */
    fun next(kind: String, last: PokoReaction? = null): PokoReaction = when (kind) {
        "correct" -> { right++; wrong = 0; say(if (right % 5 == 0) "combo" else "correct", right, last) }
        "incorrect" -> { wrong++; right = 0; say(if (wrong % 3 == 0) "cheer" else "incorrect", 0, last) }
        else -> { reset(); say("milestone", 0, last) }
    }

    /** A random line, never the one just said; line i goes with picture i (wrapping round). */
    fun say(mood: String, n: Int, last: PokoReaction? = null): PokoReaction {
        val m = moods[mood]!!.jsonObject
        val lines = m["lines"]!!.jsonArray
        val line = lines.indices.filter { lines.size == 1 || last?.mood != mood || it != last.line }.random(Random)
        val (ja, vi) = lines[line].jsonArray.map { it.jsonPrimitive.content.replace("{n}", "$n") }
        val pictures = strings(m, "sprites")
        return PokoReaction(mood, pictures[line % pictures.size], ja, vi, line)
    }
}

/** Anything a lesson reports ("correct", "incorrect", "milestone") reaches Poko through here; [Sfx.play] reports answers by itself. */
object Buddy {
    val events = MutableSharedFlow<String>(extraBufferCapacity = 8)
    fun react(correct: Boolean) { events.tryEmit(if (correct) "correct" else "incorrect") }
    fun milestone() { events.tryEmit("milestone") }

    private var prefs: android.content.SharedPreferences? = null
    private val on = mutableStateOf(true)
    fun init(context: Context) { prefs = context.getSharedPreferences("ui", Context.MODE_PRIVATE); on.value = prefs!!.getBoolean("poko", true) }
    var enabled: Boolean
        get() = on.value
        set(v) { on.value = v; prefs?.edit()?.putBoolean("poko", v)?.apply() }

    /** Strips of 16 frames, 160 px each. Listed by name because the release build drops drawables nothing refers to. */
    val STRIPS = mapOf(
        "back" to R.drawable.poko_strip_back, "e" to R.drawable.poko_strip_e, "fish" to R.drawable.poko_strip_fish, "ganbaru" to R.drawable.poko_strip_ganbaru,
        "hero" to R.drawable.poko_strip_hero, "ikuzo" to R.drawable.poko_strip_ikuzo, "muri" to R.drawable.poko_strip_muri, "music" to R.drawable.poko_strip_music,
        "question" to R.drawable.poko_strip_question, "reading" to R.drawable.poko_strip_reading, "tired" to R.drawable.poko_strip_tired, "yatta" to R.drawable.poko_strip_yatta,
    )
    private val cache = LruCache<String, ImageBitmap>(6) // about 1.6 MB each
    fun strip(context: Context, name: String): ImageBitmap =
        cache.get(name) ?: ImageBitmap.imageResource(context.resources, STRIPS.getValue(name)).also { cache.put(name, it) }
}

/** Where Poko sits in the corner; elsewhere (home, exams, games) it only pops up to react, so it never covers a question. */
private val STUDY = setOf("grammar", "vocab", "kanji", "keigo", "shadowing", "dictation", "translate", "dictionary", "handwriting", "notebook")
private const val FRAMES = 16
private const val FRAME_MS = 70L

/** Web PokoBuddy: cheers right answers, encourages after wrong ones, hops and says something in Japanese when tapped. */
@Composable
fun BoxScope.PokoBuddy(place: String) {
    if (!Buddy.enabled || place == "chat" || place == "admin") return
    val context = LocalContext.current
    val speech = LocalSpeech.current
    val reactions = remember { PokoReactions(context.assets.open("data/pokoReactions.json").bufferedReader().use { it.readText() }) }
    var act by remember(place) { mutableStateOf<PokoReaction?>(null) }
    var last by remember { mutableStateOf<PokoReaction?>(null) }
    var id by remember { mutableIntStateOf(0) }
    val show = { r: PokoReaction -> act = r; last = r; id++ }
    LaunchedEffect(place) { reactions.reset(); Buddy.events.collect { show(reactions.next(it, last)) } }
    LaunchedEffect(id) { if (act != null) { delay(2_600); act = null } }
    val resident = place in STUDY
    if (resident) LaunchedEffect(Unit) { withContext(Dispatchers.IO) { listOf("yatta", "fish", "e", "muri").forEach { Buddy.strip(context, it) } } }
    // The keyboard leaves too little room for both the answer box and Poko.
    val typing = WindowInsets.ime.getBottom(LocalDensity.current) > 0
    if (act == null && (!resident || typing)) return
    Row(Modifier.align(Alignment.BottomStart).navigationBarsPadding().imePadding().padding(start = 6.dp, bottom = if (typing) 4.dp else 84.dp), verticalAlignment = Alignment.CenterVertically) {
        PokoView(act, reactions.idle(place), id) {
            val r = reactions.say("tap", 0, last)
            show(r)
            if (Sfx.enabled) speech.say(r.ja)
        }
    }
}

@Composable
internal fun RowScope.PokoView(act: PokoReaction?, idle: String, id: Int, onTap: () -> Unit) {
    val context = LocalContext.current
    val still = remember { runCatching { Settings.Global.getFloat(context.contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f) == 0f }.getOrDefault(false) }
    val strip = Buddy.strip(context, act?.sprite ?: idle)
    var frame by remember(id, act == null) { mutableIntStateOf(0) }
    LaunchedEffect(id, act == null) {
        if (still) return@LaunchedEffect
        while (true) {
            repeat(FRAMES) { frame = it; delay(FRAME_MS) }
            if (act == null) { frame = 0; delay(7_900) } // sitting: moves once in a while
        }
    }
    val t = remember(id) { Animatable(0f) }
    LaunchedEffect(id) { if (act != null) t.animateTo(1f, tween(if (act.mood == "tap" || act.mood == "incorrect") 550 else 1_100, easing = LinearEasing)) }
    val big = act?.mood == "combo" || act?.mood == "milestone"
    Canvas(Modifier.size(if (big) 92.dp else 68.dp)
        .graphicsLayer {
            transformOrigin = TransformOrigin(0.5f, 0.92f)
            val p = t.value
            if (p <= 0f || p >= 1f) return@graphicsLayer
            when (act?.mood) {
                "incorrect" -> rotationZ = 7f * sin(p * 4 * PI).toFloat()
                "cheer" -> { rotationZ = -4f * abs(sin(p * 2 * PI)).toFloat(); val s = 1f + 0.08f * abs(sin(p * 2 * PI)).toFloat(); scaleX = s; scaleY = s }
                null -> {}
                else -> { // hops: one on a tap, two for good news
                    val up = abs(sin(p * PI * if (act.mood == "tap") 1 else 2)).toFloat()
                    translationY = -26.dp.toPx() * up; scaleX = 1.06f - 0.1f * up; scaleY = 0.92f + 0.13f * up
                }
            }
        }
        .clickable(remember { MutableInteractionSource() }, null, role = Role.Button, onClick = onTap).a11y("Chạm vào Poko")) {
        val side = strip.height
        drawImage(strip, IntOffset(frame * side, 0), IntSize(side, side), dstSize = IntSize(size.width.toInt(), size.height.toInt()))
    }
    var said by remember { mutableStateOf(act) }
    if (act != null) said = act // keeps the words while the bubble fades out
    AnimatedVisibility(act != null, Modifier.widthIn(max = 230.dp), enter = fadeIn(tween(120)) + scaleIn(tween(200), 0.6f, TransformOrigin(0f, 1f)), exit = fadeOut(tween(150))) {
        val r = said ?: return@AnimatedVisibility
        val shape = RoundedCornerShape(14.dp, 14.dp, 14.dp, 4.dp)
        // The lesson already announces right and wrong; only Poko's own words are read out.
        Column(Modifier.background(Color.White, shape).border(2.dp, Navy, shape).padding(horizontal = 11.dp, vertical = 6.dp)
            .then(if (r.mood == "tap") Modifier.semantics(true) { liveRegion = LiveRegionMode.Polite } else Modifier.clearAndSetSemantics {})) {
            Text(r.ja, color = Navy, fontSize = 14.sp, fontWeight = FontWeight.Bold, style = TextStyle(localeList = JaLocale))
            Text(r.vi, color = Color(0xFF5A5F7D), fontSize = 12.sp)
        }
    }
}

private val Navy = Color(0xFF262A4F)

package app.nihongo.study.nativeapp

import android.content.Context
import android.net.Uri
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull

/** web getLocalKanjiDetails + getKanjiCategory for one kanji (strokes 0 = not known). */
data class KanjiLocalInfo(val hanViet: String, val meaning: String, val on: String, val kun: String, val radical: String, val strokes: Int,
                          val catEmoji: String, val catName: String)

/** assets/data/kanji-local.json: the web's KANJI_DICTIONARY / LOCAL_KANJI_DICTIONARY / KANJI_TO_HAN_VIET / KANJI_CATEGORIES, already resolved. */
object KanjiLocal {
    @Volatile private var table: Map<String, KanjiLocalInfo>? = null

    fun parse(text: String): Map<String, KanjiLocalInfo> {
        val o = Json.parseToJsonElement(text).obj()!!
        val cats = o["c"].arr().map { c -> c.arr().map { (it as JsonPrimitive).content } }
        return o["k"].obj()!!.mapValues { (_, e) ->
            val a = e.arr().map { (it as JsonPrimitive).content }
            val cat = cats.getOrNull(a[6].toInt())
            KanjiLocalInfo(a[0], a[1], a[2], a[3], a[4], a[5].toIntOrNull() ?: 0, cat?.get(0) ?: "💮", cat?.get(1) ?: "Khác / Bổ trợ")
        }
    }

    suspend fun load(c: Context): Map<String, KanjiLocalInfo> = table ?: withContext(Dispatchers.Default) {
        parse(c.assets.open("data/kanji-local.json").use { it.readBytes().decodeToString() })
    }.also { table = it }

    /** web getLocalKanjiDetails for a kanji none of its tables know. */
    fun get(t: Map<String, KanjiLocalInfo>, ch: String) = t[ch] ?: KanjiLocalInfo(ch, "chữ Hán", "—", "—", "Chưa rõ", 0, "💮", "Khác / Bổ trợ")

    private val business = Regex("[会社業職働経済費営企]")
    /** web KanjiDetailModal family groups: words of the course that hold the kanji, four per group (N5–N4, N3, business). */
    fun family(all: List<Word>, ch: String): List<Pair<String, List<Word>>> {
        val related = all.filter { ch in it.word }
        val jlpt = related.filter { it.level == "N5" || it.level == "N4" }
        val common = related.filter { it.level == "N3" }
        val biz = related.filter { it.level !in setOf("N5", "N4", "N3") && business.containsMatchIn(it.word) }
        return listOf("Sơ cấp / JLPT N5-N4" to jlpt.take(4), "Trung cấp / JLPT N3" to common.take(4), "Kinh tế / Công ty" to biz.take(4))
            .filter { it.second.isNotEmpty() }
    }
}

// Web classes as the site theme repaints them (brandUtilities.css): amber-50/70 → 12% accent over surface at 70%, amber-200/60 → 45% accent over line at 60%,
// amber-800 / 950 text → accent; the same with success for emerald; sky-600 → info.
private fun mixSurface(c: Color, a: Float) = androidx.compose.ui.graphics.lerp(Poko.card, c, 0.12f).copy(alpha = a)
private fun mixLine(c: Color, a: Float) = androidx.compose.ui.graphics.lerp(Poko.line, c, 0.45f).copy(alpha = a)
private val AmberBg get() = mixSurface(Poko.accent, 0.7f); private val AmberLine get() = mixLine(Poko.accent, 0.6f); private val AmberLabel get() = Poko.accent; private val AmberInk get() = Poko.accent
private val GreenBg get() = mixSurface(Poko.success, 0.7f); private val GreenLine get() = mixLine(Poko.success, 0.6f); private val GreenLabel get() = Poko.success; private val GreenInk get() = Poko.success
private val Sky get() = Poko.info

/** web KanjiDetailModal (one kanji): Hán Việt, meaning, On / Kun, strokes, its topic group and the course words that use it. */
@Composable
fun KanjiDetailDialog(ch: String, all: List<Word>, onClose: () -> Unit, onSelectWord: (Word) -> Unit) {
    val context = LocalContext.current
    val api = LocalApi.current
    val speech = LocalSpeech.current
    var table by remember { mutableStateOf<Map<String, KanjiLocalInfo>?>(null) }
    var fromApi by remember(ch) { mutableStateOf<KanjiLocalInfo?>(null) }
    LaunchedEffect(Unit) { table = runCatching { KanjiLocal.load(context) }.getOrNull() ?: emptyMap() }
    LaunchedEffect(ch, table) {
        val t = table ?: return@LaunchedEffect
        val local = KanjiLocal.get(t, ch)
        val match = all.firstOrNull { it.word == ch || it.reading == ch }
        val q = buildString {
            append("word=").append(Uri.encode(ch))
            match?.reading?.ifEmpty { null }?.let { append("&reading=").append(Uri.encode(it)) }
            match?.meaning?.ifEmpty { null }?.let { append("&meaning=").append(Uri.encode(it)) }
        }
        val r = runCatching { Json.parseToJsonElement(api.get("/api/vocab/kanji-breakdown?$q")).obj() }.getOrNull() ?: return@LaunchedEffect
        if ((r["success"] as? JsonPrimitive)?.booleanOrNull != true || (r["isKanji"] as? JsonPrimitive)?.booleanOrNull != true) return@LaunchedEffect
        val b = r["data"].obj()?.get("kanji_breakdown").arr().firstOrNull()?.obj() ?: return@LaunchedEffect
        fun ok(s: String) = s.takeIf { it.isNotBlank() && it != "—" && it != "Chưa rõ" }
        fromApi = local.copy(hanViet = ok(b.str("han_viet")) ?: local.hanViet, meaning = ok(b.str("meaning")) ?: local.meaning,
            on = ok(b.str("onyomi")) ?: local.on, kun = ok(b.str("kunyomi")) ?: local.kun)
    }
    val d = fromApi ?: table?.let { KanjiLocal.get(it, ch) }
    val family = remember(all, ch) { KanjiLocal.family(all, ch) }
    Dialog(onClose, DialogProperties(usePlatformDefaultWidth = false)) {
        Box(Modifier.fillMaxSize().clickable(interactionSource = null, indication = null, onClick = onClose).padding(16.dp), Alignment.Center) {
            KanjiDetailCard(ch, d, family, onClose, { speech.say(ch) }) { onSelectWord(it); onClose() }
        }
    }
}

@Composable
internal fun KanjiDetailCard(ch: String, d: KanjiLocalInfo?, family: List<Pair<String, List<Word>>>, onClose: () -> Unit, speak: () -> Unit, onSelectWord: (Word) -> Unit) {
            Column(Modifier.widthIn(max = 512.dp).fillMaxWidth().heightIn(max = 640.dp).clip(RoundedCornerShape(24.dp)).background(Poko.card)
                .clickable(interactionSource = null, indication = null) {}.a11y("Chi tiết Kanji")) {
                Box(Modifier.fillMaxWidth().height(6.dp).background(Poko.soft))  // category.bg = bg-slate-800 → --ui-soft
                Column(Modifier.verticalScroll(rememberScrollState()).padding(24.dp), verticalArrangement = Arrangement.spacedBy(20.dp)) {
                    Row(horizontalArrangement = Arrangement.spacedBy(16.dp)) {
                        Box(Modifier.size(80.dp).clip(RoundedCornerShape(16.dp)).background(Poko.soft).border(1.dp, Poko.line, RoundedCornerShape(16.dp))
                            .clickable(onClick = speak).a11y("Phát âm"), Alignment.Center) {
                            Text(ch, fontSize = 36.sp, fontWeight = FontWeight.Black, color = Poko.ink, style = androidx.compose.ui.text.TextStyle(localeList = JaLocale))
                        }
                        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                                Text("${d?.catEmoji ?: "💮"} ${(d?.catName ?: "Khác / Bổ trợ").uppercase()}", fontSize = 11.sp, fontWeight = FontWeight.ExtraBold, color = Poko.ink,
                                    maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f, fill = false).clip(RoundedCornerShape(8.dp)).background(Poko.soft)
                                        .border(1.dp, Poko.line, RoundedCornerShape(8.dp)).padding(horizontal = 8.dp, vertical = 2.dp))
                                // Web shows "Nét: 8" when the stroke count is unknown (most kanji); the app leaves it out.
                                if ((d?.strokes ?: 0) > 0) Text("Nét: ${d?.strokes}", fontSize = 10.sp, fontWeight = FontWeight.Bold, color = Poko.muted,
                                    modifier = Modifier.clip(RoundedCornerShape(6.dp)).background(Poko.cream).padding(horizontal = 6.dp, vertical = 2.dp))
                            }
                            Text(d?.hanViet ?: "HÁN VIỆT", fontSize = 20.sp, fontWeight = FontWeight.Black, color = Sky)
                            Text(d?.meaning ?: "Đang lấy ý nghĩa từ từ điển...", fontSize = 14.sp, fontWeight = FontWeight.Bold, color = Sky)
                        }
                        Text("✕", color = Poko.muted, fontSize = 14.sp, modifier = Modifier.clip(CircleShape).background(Poko.cream).clickable(onClick = onClose)
                            .a11y("Đóng").padding(horizontal = 10.dp, vertical = 6.dp))
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                        Reading("ONYOMI (ÂM ON)", d?.on ?: "—", AmberBg, AmberLine, AmberLabel, AmberInk, Modifier.weight(1f))
                        Reading("KUNYOMI (ÂM KUN)", d?.kun ?: "—", GreenBg, GreenLine, GreenLabel, GreenInk, Modifier.weight(1f))
                    }
                    Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text("HỌ TỪ KANJI ($ch)", Modifier.weight(1f), fontSize = 12.sp, fontWeight = FontWeight.Black, color = Poko.ink)
                            Text("Bấm để ôn tập từ", fontSize = 10.sp, color = Poko.muted)
                        }
                        if (family.isEmpty()) Text("Chưa tìm thấy từ vựng cùng họ Kanji trong chương trình học hiện tại.", fontSize = 12.sp, fontWeight = FontWeight.SemiBold,
                            color = Poko.muted, modifier = Modifier.fillMaxWidth().border(1.dp, Poko.line, RoundedCornerShape(16.dp)).padding(16.dp))
                        family.forEach { (label, words) ->
                            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                Text(label.uppercase(), fontSize = 10.sp, fontWeight = FontWeight.Bold, color = Poko.muted)
                                words.chunked(2).forEach { pair ->
                                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                        pair.forEach { w ->
                                            Column(Modifier.weight(1f).clip(RoundedCornerShape(12.dp)).background(Poko.cream).border(1.dp, Poko.line, RoundedCornerShape(12.dp))
                                                .clickable { onSelectWord(w) }.padding(10.dp)) {
                                                Row(verticalAlignment = Alignment.CenterVertically) {
                                                    Text(w.word, Modifier.weight(1f), fontSize = 12.sp, fontWeight = FontWeight.Bold, color = Poko.ink, style = androidx.compose.ui.text.TextStyle(localeList = JaLocale))
                                                    Text("›", fontSize = 12.sp, color = Poko.muted)
                                                }
                                                Text(w.reading, fontSize = 9.sp, fontWeight = FontWeight.SemiBold, color = Poko.muted)
                                                Text(w.meaning, fontSize = 10.sp, color = Poko.ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                            }
                                        }
                                        if (pair.size == 1) Spacer(Modifier.weight(1f))
                                    }
                                }
                            }
                        }
                    }
                }
            }
}

@Composable
private fun Reading(label: String, value: String, bg: Color, line: Color, labelColor: Color, ink: Color, modifier: Modifier) =
    Column(modifier.clip(RoundedCornerShape(16.dp)).background(bg).border(1.dp, line, RoundedCornerShape(16.dp)).padding(14.dp)) {
        Text(label, fontSize = 10.sp, fontWeight = FontWeight.ExtraBold, color = labelColor)
        Text(value.ifEmpty { "—" }, fontSize = 16.sp, fontWeight = FontWeight.Bold, color = ink, fontFamily = androidx.compose.ui.text.font.FontFamily.Monospace)
    }

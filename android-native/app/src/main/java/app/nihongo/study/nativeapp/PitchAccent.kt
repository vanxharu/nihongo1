package app.nihongo.study.nativeapp

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonPrimitive

/** web utils/pitchAccent.ts: dictionary pitch accent (Kanjium, CC BY-SA 4.0); words not in it get no contour. */
internal object Pitch {
    @Volatile var data: JsonObject? = null; private set
    fun load(context: android.content.Context): JsonObject = data ?: synchronized(this) {
        data ?: runCatching { Json.parseToJsonElement(context.assets.open("data/pitch-accents.json").bufferedReader().readText()) as JsonObject }
            .getOrDefault(JsonObject(emptyMap())).also { data = it }
    }

    fun toHiragana(s: String) = s.map { if (it in 'ァ'..'ヶ') it - 0x60 else it }.joinToString("")
    fun cleanWord(s: String) = s.replace(Regex("""[（(][^）)]*[）)]|〈[^〉]*〉|\[|\]"""), "").replace(Regex("""[\s～〜~、。?？!！]"""), "")
    fun key(kanji: String, reading: String): String {
        val r = toHiragana(cleanWord(reading))
        if (r.isEmpty() || !Regex("^[ぁ-ゖー]+$").matches(r)) return ""
        return "${cleanWord(kanji).ifEmpty { r }}|$r"
    }
    fun moras(reading: String): List<String> {
        val out = ArrayList<String>()
        for (ch in reading) if (ch in "ゃゅょャュョぁぃぅぇぉァィゥェォゎヮ" && out.isNotEmpty()) out[out.size - 1] += ch else out += ch.toString()
        return out
    }
    data class Accent(val type: Int?, val name: String, val vietnameseName: String, val explanation: String)
    fun accent(map: JsonObject, kanji: String, reading: String, meaning: String = ""): Accent {
        val k = key(kanji, reading)
        val type = if (k.isEmpty()) null else (map[k] ?: map["$k#$meaning"])?.jsonPrimitive?.intOrNull
        val n = moras(cleanWord(reading)).size
        return when {
            type == null -> Accent(null, "", "Chưa có dữ liệu dấu nhấn", "Từ này chưa có trong từ điển dấu nhấn.")
            type == 0 -> Accent(0, "Heiban", "Bằng phẳng (Heiban)", "Âm đầu thấp, lên cao từ âm thứ hai và đi ngang. Trợ từ đi kèm giữ giọng cao.")
            type == 1 -> Accent(1, "Atamadaka", "Cao đầu (Atamadaka)", "Âm đầu cao, từ âm thứ hai trở đi hạ thấp xuống. Trợ từ đi kèm giữ giọng thấp.")
            type >= n -> Accent(type, "Odaka", "Cao đuôi (Odaka - Loại $type)", "Âm đầu thấp, lên cao từ âm thứ hai và giữ cao đến hết từ; trợ từ đi kèm ngay sau đó hạ thấp giọng.")
            else -> Accent(type, "Nakadaka", "Cao giữa (Nakadaka - Loại $type)", "Âm đầu thấp, lên cao từ âm thứ hai và hạ xuống ngay sau âm thứ $type. Trợ từ đi kèm giọng thấp.")
        }
    }
    /** High/low per mora; type = mora after which the pitch drops (0 = no drop). */
    fun pitches(reading: String, type: Int): List<Triple<String, Boolean, Boolean>> = moras(cleanWord(reading)).mapIndexed { i, c ->
        val pos = i + 1
        when (type) {
            0 -> Triple(c, pos > 1, false)
            1 -> Triple(c, pos == 1, pos == 1)
            else -> Triple(c, pos in 2..type, pos == type)
        }
    }
}

/** web PitchAccentDisplay: the reading with an overline on high moras, a drop mark, the type badge; tap for the explanation. */
@Composable
fun PitchAccentDisplay(kanji: String, reading: String, meaning: String = "") {
    val context = LocalContext.current
    val speech = LocalSpeech.current
    // 85 KB of JSON: parsed off the main thread the first time, so the first card doesn't stutter.
    val table by androidx.compose.runtime.produceState(Pitch.data) { if (value == null) value = kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.Default) { Pitch.load(context) } }
    val a = remember(table, kanji, reading, meaning) { table?.let { Pitch.accent(it, kanji, reading, meaning) } } ?: Pitch.Accent(null, "", "", "")
    val mono = TextStyle(fontFamily = androidx.compose.ui.text.font.FontFamily.Monospace, localeList = JaLocale)
    val type = a.type
    if (type == null) { Text(reading, color = Poko.muted, fontSize = 13.sp, fontWeight = FontWeight.SemiBold, style = mono); return }
    val ps = remember(reading, type) { Pitch.pitches(reading, type) }
    val n = ps.size
    // The badge colours of the web: heiban green, atamadaka rose, odaka amber, nakadaka indigo (web uses type == N for odaka).
    val (short, tone, particle) = when {
        type == 0 -> Triple("⓪", Color(0xFF059669), "Trợ từ \"ga\" đi kèm giữ GIỌNG CAO")
        type == 1 -> Triple("①", Color(0xFFE11D48), "Trợ từ \"ga\" đi kèm GIỌNG THẤP")
        type == n && n > 1 -> Triple("[$type]", Color(0xFFD97706), "Trợ từ \"ga\" đi kèm GIỌNG THẤP")
        else -> Triple("[$type]", Color(0xFF4F46E5), "Trợ từ \"ga\" đi kèm GIỌNG THẤP")
    }
    var open by remember { mutableStateOf(false) }
    val ink = Poko.ink
    Row(Modifier.clip(RoundedCornerShape(8.dp)).background(Poko.card).border(1.dp, Poko.line, RoundedCornerShape(8.dp)).clickable(role = Role.Button) { open = true }
        .padding(8.dp, 4.dp).a11y("Xem cao độ phát âm"), verticalAlignment = Alignment.Bottom, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        Row(verticalAlignment = Alignment.Bottom) {
            ps.forEach { (c, high, drop) ->
                Text(c, color = if (high) ink else Poko.muted, fontSize = 13.sp, fontWeight = if (high) FontWeight.ExtraBold else FontWeight.SemiBold, style = mono,
                    modifier = Modifier.drawBehind {
                        val w = 2.dp.toPx()
                        if (high) drawLine(if (drop) Color(0xFFF43F5E) else ink, Offset(0f, w / 2), Offset(size.width, w / 2), w)
                        if (drop) drawLine(Color(0xFFF43F5E), Offset(size.width - w / 2, 0f), Offset(size.width - w / 2, size.height * 0.45f), w)
                    }.padding(top = 3.dp, end = if (drop) 2.dp else 0.dp))
            }
        }
        Text(short, color = tone, fontSize = 9.sp, fontWeight = FontWeight.Bold, style = mono,
            modifier = Modifier.background(tone.copy(alpha = 0.1f), RoundedCornerShape(5.dp)).border(1.dp, tone.copy(alpha = 0.35f), RoundedCornerShape(5.dp)).padding(4.dp, 1.dp))
    }
    if (open) androidx.compose.ui.window.Dialog({ open = false }) {
        Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(Poko.card).padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(a.vietnameseName, color = Poko.ink, fontWeight = FontWeight.ExtraBold, fontSize = 13.sp, modifier = Modifier.weight(1f))
                Text("🔊", fontSize = 15.sp, modifier = Modifier.clickable(role = Role.Button) { speech.say(reading.ifEmpty { kanji }) }.padding(6.dp).a11y("Nghe phát âm"))
                Text("✕", color = Poko.muted, fontSize = 15.sp, modifier = Modifier.clickable(role = Role.Button) { open = false }.padding(6.dp).a11y("Đóng cao độ"))
            }
            Text(a.explanation, color = Poko.ink, fontSize = 12.sp, lineHeight = 18.sp)
            Text(androidx.compose.ui.text.buildAnnotatedString { pushStyle(androidx.compose.ui.text.SpanStyle(fontWeight = FontWeight.Bold)); append("Trợ từ đi kèm (が): "); pop(); append(particle) },
                color = Poko.ink, fontSize = 12.sp, modifier = Modifier.fillMaxWidth().background(Poko.soft, RoundedCornerShape(8.dp)).padding(10.dp, 8.dp))
            Text("Dữ liệu dấu nhấn: Kanjium (Uros O.), CC BY-SA 4.0", color = Poko.muted, fontSize = 10.sp)
        }
    }
}

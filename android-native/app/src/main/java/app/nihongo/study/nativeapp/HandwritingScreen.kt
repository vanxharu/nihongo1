package app.nihongo.study.nativeapp

import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.wrapContentHeight
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.draw.clip
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Box
import android.graphics.Bitmap
import android.graphics.Canvas as ACanvas
import android.graphics.Paint
import android.util.Base64
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.Row
import androidx.compose.ui.Alignment
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import java.io.ByteArrayOutputStream

/** The drawing as a white-background PNG data URL, as the web sends it to the AI grader. */
/** One finger stroke: web pen tools brush (1.4× size), gel (1×), eraser (3×, clears ink). Width in px. */
internal data class HwStroke(val points: List<Offset>, val color: Int, val width: Float, val eraser: Boolean)

private fun pngDataUrl(strokes: List<HwStroke>, size: IntSize): String {
    val bmp = Bitmap.createBitmap(size.width.coerceAtLeast(1), size.height.coerceAtLeast(1), Bitmap.Config.ARGB_8888)
    val c = ACanvas(bmp); c.drawColor(android.graphics.Color.WHITE)
    strokes.forEach { s ->
        // Erased ink turns back to the white page, as the web's canvas does when it is exported on white.
        val paint = Paint().apply { color = if (s.eraser) android.graphics.Color.WHITE else s.color; strokeWidth = s.width; style = Paint.Style.STROKE
            strokeCap = Paint.Cap.ROUND; strokeJoin = Paint.Join.ROUND; isAntiAlias = true }
        val p = android.graphics.Path(); s.points.forEachIndexed { i, o -> if (i == 0) p.moveTo(o.x, o.y) else p.lineTo(o.x, o.y) }
        if (s.points.size == 1) p.lineTo(s.points[0].x + 0.1f, s.points[0].y); c.drawPath(p, paint) }
    val out = ByteArrayOutputStream(); bmp.compress(Bitmap.CompressFormat.PNG, 100, out)
    return "data:image/png;base64," + Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
}

/** Luyện viết: write with a finger in the grid, the AI reads and grades it (/api/handwriting/grade), EXP from the grade. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun HandwritingScreen(modifier: Modifier) {
    val presets = rememberData(null, "data/handwriting.json") { e: JsonElement -> e.obj() } ?: return
    val api = LocalApi.current
    val profile = LocalProfile.current
    val speech = LocalSpeech.current
    val scope = rememberCoroutineScope()
    val context = androidx.compose.ui.platform.LocalContext.current
    val chip = FilterChipDefaults.filterChipColors(selectedContainerColor = Poko.brand.copy(alpha = 0.2f))
    var level by rememberSaveable { mutableStateOf("N5") }
    var generated by remember { mutableStateOf<List<JsonObject>?>(null) }
    val list = generated ?: presets[level].arr().mapNotNull { it.obj() }
    var index by remember(level, generated) { mutableIntStateOf(0) }
    val ex = list.getOrNull(index % list.size.coerceAtLeast(1)) ?: return
    val strokes = remember(level, index, generated) { mutableStateListOf<HwStroke>() }
    val redo = remember(level, index, generated) { mutableStateListOf<HwStroke>() }
    var drawn by remember(level, index, generated) { mutableIntStateOf(0) }
    var current by remember { mutableStateOf<List<Offset>>(emptyList()) }
    // Web defaults: brush, ink black, size 5, 田 grid, faint model character on.
    var tool by rememberSaveable { mutableStateOf("brush") }
    var penColor by rememberSaveable { mutableStateOf(0xFF0F172A.toInt()) }
    var penSize by rememberSaveable { mutableIntStateOf(5) }
    var grid by rememberSaveable { mutableStateOf("tian") }
    var ghost by rememberSaveable { mutableStateOf(true) }
    val density = androidx.compose.ui.platform.LocalDensity.current.density
    fun width() = penSize * density * when (tool) { "eraser" -> 3f; "brush" -> 1.4f; else -> 1f }
    var size by remember { mutableStateOf(IntSize.Zero) }
    var grade by remember(level, index, generated) { mutableStateOf<JsonObject?>(null) }
    var busy by remember { mutableStateOf("") }
    var topic by rememberSaveable { mutableStateOf("") }
    var history by remember { mutableStateOf(HwHistory.all(context)) }

    Column(modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            listOf("N5", "N4", "N3", "N2", "N1").forEach { l -> FilterChip(level == l, { level = l; generated = null }, { Text(l) }, colors = chip) }
        }
        Card {
            Text("${index % list.size + 1}/${list.size} · ${ex.str("title")}", color = Poko.brandDeep, fontWeight = FontWeight.Bold, fontSize = 13.sp)
            Text(ex.str("promptQuestion"), fontSize = 20.sp, fontWeight = FontWeight.Bold, style = TextStyle(localeList = JaLocale))
            Text(ex.str("instruction"), color = Poko.muted, fontSize = 13.sp)
            if (ex.str("hint").isNotEmpty()) Text("Gợi ý: " + ex.str("hint"), fontSize = 13.sp, modifier = Modifier.padding(top = 4.dp))
        }
        // Writing grid: dashed cross like a practice sheet.
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Text(if (ghost) "👁 Chữ mẫu mờ: BẬT" else "Chữ mẫu mờ: TẮT", fontSize = 12.sp, fontWeight = FontWeight.Bold,
                color = if (ghost) Poko.success else Poko.muted, modifier = Modifier.clip(RoundedCornerShape(12.dp)).border(1.dp, Poko.line, RoundedCornerShape(12.dp))
                    .clickable { ghost = !ghost }.padding(12.dp, 10.dp))
            Spacer(Modifier.weight(1f))
            Text("Đã vẽ: $drawn nét", color = Poko.muted, fontSize = 12.sp)
        }
        // Web canvas toolbar: tool, ink colour, stroke size, grid, undo / redo / clear.
        FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            listOf(Triple("brush", "🖌 Bút lông", "Bút lông thư pháp (Shodou)"), Triple("gel", "✒️ Bút mực", "Bút mực gel sắc nét"), Triple("eraser", "🧽 Tẩy", "Cục tẩy")).forEach { (id, l, d) ->
                FilterChip(tool == id, { tool = id }, { Text(l) }, colors = chip, modifier = Modifier.a11y(d))
            }
        }
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            listOf(0xFF0F172A.toInt() to "Đen mực", 0xFFDC2626.toInt() to "Đỏ son", 0xFF2563EB.toInt() to "Xanh dương", 0xFF059669.toInt() to "Xanh ngọc").forEach { (c, l) ->
                val on = penColor == c && tool != "eraser"
                Box(Modifier.size(40.dp).clip(RoundedCornerShape(50)).clickable { penColor = c; if (tool == "eraser") tool = "brush" }.a11y(l), contentAlignment = Alignment.Center) {
                    Box(Modifier.size(if (on) 30.dp else 26.dp).clip(RoundedCornerShape(50)).background(Color(c)).border(if (on) 3.dp else 0.dp, Poko.brand, RoundedCornerShape(50)))
                }
            }
            Text("Cỡ nét:", color = Poko.muted, fontSize = 11.sp, fontWeight = FontWeight.Bold, modifier = Modifier.padding(start = 6.dp))
            listOf(3, 5, 8, 12).forEach { n ->
                Text("$n", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = if (penSize == n) Color.White else Poko.muted, textAlign = androidx.compose.ui.text.style.TextAlign.Center,
                    modifier = Modifier.size(32.dp, 40.dp).clip(RoundedCornerShape(8.dp)).background(if (penSize == n) Color(0xFF4F46E5) else Color.Transparent)
                        .clickable { penSize = n }.a11y("Cỡ nét $n").wrapContentHeight())
            }
        }
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            listOf(Triple("tian", "田 Ô Điền", "Ô chữ điền (田)"), Triple("cross", "十 Chữ Thập", "Ô chữ thập (十)"), Triple("blank", "Trắng", "Trống trơn")).forEach { (id, l, d) ->
                FilterChip(grid == id, { grid = id }, { Text(l, fontSize = 12.sp) }, colors = chip, modifier = Modifier.a11y(d))
            }
            Spacer(Modifier.weight(1f))
            TextButton({ if (strokes.isNotEmpty()) redo += strokes.removeAt(strokes.lastIndex) }, contentPadding = PaddingValues(6.dp)) { Text("↶", fontSize = 20.sp, modifier = Modifier.a11y("Hoàn tác nét (Undo)")) }
            TextButton({ if (redo.isNotEmpty()) strokes += redo.removeAt(redo.lastIndex) }, contentPadding = PaddingValues(6.dp)) { Text("↷", fontSize = 20.sp, modifier = Modifier.a11y("Làm lại nét (Redo)")) }
            TextButton({ strokes.clear(); redo.clear(); grade = null }, contentPadding = PaddingValues(6.dp)) { Text("🗑", fontSize = 18.sp, modifier = Modifier.a11y("Xóa trắng khung vẽ")) }
        }
        Box(Modifier.fillMaxWidth().height(360.dp).clip(RoundedCornerShape(24.dp)).background(Color.White).border(2.dp, Color(0xFF334155), RoundedCornerShape(24.dp)),
            contentAlignment = Alignment.Center) {
            val answer = ex.str("expectedAnswer")
            // Grid and model character sit under the ink and are not sent to the grader, as on the web.
            Canvas(Modifier.fillMaxWidth().aspectRatio(1f).padding(10.dp)) {
                val dash = PathEffect.dashPathEffect(floatArrayOf(10f, 8f))
                val w = this.size.width; val h = this.size.height
                when (grid) {
                    "tian" -> { drawRect(Color(0xCCFCA5A5), style = Stroke(2.dp.toPx(), pathEffect = dash))
                        drawLine(Color(0xB3FCA5A5), Offset(w / 2, 0f), Offset(w / 2, h), 1.dp.toPx(), pathEffect = dash)
                        drawLine(Color(0xB3FCA5A5), Offset(0f, h / 2), Offset(w, h / 2), 1.dp.toPx(), pathEffect = dash) }
                    "cross" -> { drawRect(Color(0xFFBFDBFE), style = Stroke(1.dp.toPx()))
                        drawLine(Color(0x9960A5FA), Offset(w / 2, 0f), Offset(w / 2, h), 1.dp.toPx(), pathEffect = dash)
                        drawLine(Color(0x9960A5FA), Offset(0f, h / 2), Offset(w, h / 2), 1.dp.toPx(), pathEffect = dash) }
                }
            }
            if (ghost && answer.isNotEmpty()) Text(answer, color = Color(0x66CBD5E1), fontWeight = FontWeight.Light, textAlign = androidx.compose.ui.text.style.TextAlign.Center,
                fontSize = when { answer.length == 1 -> 180.sp; answer.length <= 3 -> 90.sp; else -> 36.sp }, style = TextStyle(localeList = JaLocale),
                modifier = Modifier.padding(horizontal = 24.dp))
            Canvas(Modifier.fillMaxSize().graphicsLayer { compositingStrategy = androidx.compose.ui.graphics.CompositingStrategy.Offscreen }
                .onSizeChanged { size = it }
                .pointerInput(level, index, generated) {
                    detectDragGestures(onDragStart = { current = listOf(it) }, onDragEnd = {
                            if (current.isNotEmpty()) { strokes += HwStroke(current, penColor, width(), tool == "eraser"); redo.clear(); drawn++ }
                            current = emptyList()
                        }, onDragCancel = { current = emptyList() }) { change, _ -> current = current + change.position }
                }) {
                (strokes + listOf(HwStroke(current, penColor, width(), tool == "eraser"))).filter { it.points.isNotEmpty() }.forEach { s ->
                    val p = Path().apply { s.points.forEachIndexed { i, o -> if (i == 0) moveTo(o.x, o.y) else lineTo(o.x, o.y) }
                        if (s.points.size == 1) lineTo(s.points[0].x + 0.1f, s.points[0].y) }
                    drawPath(p, if (s.eraser) Color.Black else Color(s.color), style = Stroke(s.width, cap = StrokeCap.Round, join = StrokeJoin.Round),
                        blendMode = if (s.eraser) androidx.compose.ui.graphics.BlendMode.Clear else androidx.compose.ui.graphics.BlendMode.SrcOver)
                }
            }
        }
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Button({
                if (strokes.isEmpty()) return@Button
                busy = "grade"
                scope.launch {
                    val image = withContext(Dispatchers.Default) { pngDataUrl(strokes.toList(), size) }
                    val body = JsonObject(mapOf("imageBase64" to JsonPrimitive(image), "exerciseType" to JsonPrimitive(ex.str("type")), "prompt" to JsonPrimitive(ex.str("instruction")),
                        "expectedAnswer" to JsonPrimitive(ex.str("expectedAnswer")), "level" to JsonPrimitive(level), "userContext" to JsonPrimitive(ex.str("hint"))))
                    val graded = runCatching { Json.parseToJsonElement(api.post("/api/handwriting/grade", body.toString())).obj() }.getOrNull()
                    // Web keeps the last 30 graded drawings on the device (nhai_kanji_hw_history_v1).
                    if (graded != null) history = HwHistory.add(context, JsonObject(mapOf("id" to JsonPrimitive("hist-" + System.currentTimeMillis()),
                        "exerciseTitle" to JsonPrimitive(ex.str("title")), "expectedAnswer" to JsonPrimitive(ex.str("expectedAnswer")),
                        "transcription" to JsonPrimitive(graded.str("transcription")), "score" to JsonPrimitive(graded.int("score") ?: 0),
                        "dateStr" to JsonPrimitive(java.text.SimpleDateFormat("HH:mm dd/MM/yyyy", java.util.Locale("vi", "VN")).format(java.util.Date())),
                        "snapshotImg" to JsonPrimitive(image), "overallComment" to JsonPrimitive(graded.str("overallComment")))))
                    grade = graded
                        // Never a pass or EXP for an ungraded drawing.
                        ?: JsonObject(mapOf("score" to JsonPrimitive(0), "overallComment" to JsonPrimitive("Chưa chấm được bài này (lỗi kết nối). Hãy thử gửi lại — bạn chưa được tính điểm hay EXP.")))
                    grade.int("xpEarned")?.takeIf { it > 0 }?.let { profile.earnXp(minOf(it, 50)) }
                    busy = ""
                }
            }, enabled = busy.isEmpty() && strokes.isNotEmpty(), colors = ButtonDefaults.buttonColors(containerColor = Poko.brand)) { Text(if (busy == "grade") "AI đang chấm…" else "Chấm điểm AI") }
            TextButton({ index = (index - 1 + list.size) % list.size }) { Text("‹ Bài trước") }
            TextButton({ index++ }) { Text("Bài tiếp theo ›") }
        }
        grade?.let { g ->
            Section("Kết quả") {
                val score = g.int("score") ?: 0
                Text("$score điểm" + if ((g["isCorrect"] as? JsonPrimitive)?.booleanOrNull == true) " · Đúng" else "", fontSize = 24.sp, fontWeight = FontWeight.ExtraBold,
                    color = if (score >= 70) Poko.success else Poko.accent)
                if (g.str("transcription").isNotEmpty()) Text("AI đọc được: " + g.str("transcription"), style = TextStyle(localeList = JaLocale))
                listOf(g.str("strokeFeedback"), g.str("grammarFeedback"), g.str("overallComment"), g.str("correctionTip")).filter { it.isNotEmpty() }
                    .forEach { Text(it, fontSize = 14.sp, modifier = Modifier.padding(top = 4.dp)) }
                val answer = g.str("standardAnswer").ifEmpty { ex.str("expectedAnswer") }
                Text("Đáp án: $answer  ${g.str("standardFurigana").ifEmpty { ex.str("furigana") }}", fontWeight = FontWeight.Bold, style = TextStyle(localeList = JaLocale),
                    modifier = Modifier.padding(top = 6.dp))
                Text(g.str("standardMeaningVi").ifEmpty { ex.str("meaningVi") }, color = Poko.muted, fontSize = 13.sp)
                TextButton({ speech.say(answer) }) { Text("🔊 Nghe") }
                g.int("xpEarned")?.takeIf { it > 0 }?.let { Text("+$it EXP", color = Poko.success, fontWeight = FontWeight.Bold) }
            }
        }
        Section("Lịch sử (${history.size})") {
            if (history.isEmpty()) {
                Text("Chưa có bài tập nào được chấm điểm", fontWeight = FontWeight.Bold, fontSize = 14.sp)
                Text("Nhấn \"Chấm điểm AI\" để lưu kết quả nhé!", color = Poko.muted, fontSize = 12.sp)
            } else {
                TextButton({ history = HwHistory.clear(context) }) { Text("Xóa lịch sử", color = Poko.error, fontWeight = FontWeight.Bold, fontSize = 12.sp) }
                history.forEach { h ->
                    Row(Modifier.fillMaxWidth().padding(vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                        val img = remember(h.str("id")) { runCatching { Base64.decode(h.str("snapshotImg").substringAfter(","), Base64.DEFAULT) }.getOrNull() }
                        coil3.compose.AsyncImage(img, "Chữ viết tay", Modifier.size(72.dp, 46.dp).background(Color.White, RoundedCornerShape(8.dp)))
                        Column(Modifier.weight(1f).padding(start = 10.dp)) {
                            Text(h.str("exerciseTitle"), fontWeight = FontWeight.Bold, fontSize = 13.sp, maxLines = 1)
                            Text("Đáp án: ${h.str("expectedAnswer")} · AI đọc: ${h.str("transcription")}", fontSize = 12.sp, style = TextStyle(localeList = JaLocale))
                            Text(h.str("dateStr"), color = Poko.muted, fontSize = 11.sp)
                        }
                        val sc = h.int("score") ?: 0
                        Text("$sc / 100", fontWeight = FontWeight.Black, fontSize = 12.sp, color = if (sc >= 85) Poko.success else Poko.accent)
                    }
                }
            }
        }
        Section("Đề mới bằng AI") {
            OutlinedTextField(topic, { topic = it }, placeholder = { Text("Chủ đề (không bắt buộc), vd: gia đình") }, singleLine = true,
                shape = RoundedCornerShape(12.dp), modifier = Modifier.fillMaxWidth())
            Button({
                busy = "gen"
                scope.launch {
                    val body = JsonObject(mapOf("level" to JsonPrimitive(level), "type" to JsonPrimitive("kanji"), "topic" to JsonPrimitive(topic)))
                    runCatching { Json.parseToJsonElement(api.post("/api/handwriting/generate-exercise", body.toString())).arr().mapNotNull { it.obj() } }
                        .getOrNull()?.takeIf { it.isNotEmpty() }?.let { generated = it }
                        ?: android.widget.Toast.makeText(context, "Không thể tạo đề mới lúc này. Đang dùng đề mặc định.", android.widget.Toast.LENGTH_LONG).show()
                    busy = ""
                }
            }, enabled = busy.isEmpty(), colors = ButtonDefaults.buttonColors(containerColor = Poko.brand), modifier = Modifier.padding(top = 6.dp)) {
                Text(if (busy == "gen") "Đang tạo đề…" else "Tạo đề mới")
            }
            if (generated != null) TextButton({ generated = null }) { Text("Về đề mặc định") }
        }
    }
}

/** Graded drawings, newest first, max 30, in a file (snapshots are too big for prefs). */
internal object HwHistory {
    private fun file(c: android.content.Context) = java.io.File(c.filesDir, "handwriting_history.json")
    fun all(c: android.content.Context): List<JsonObject> =
        runCatching { Json.parseToJsonElement(file(c).readText()).arr().mapNotNull { it.obj() } }.getOrDefault(emptyList())
    fun add(c: android.content.Context, item: JsonObject): List<JsonObject> =
        (listOf(item) + all(c)).take(30).also { l -> runCatching { file(c).writeText(kotlinx.serialization.json.JsonArray(l).toString()) } }
    fun clear(c: android.content.Context): List<JsonObject> { file(c).delete(); return emptyList() }
}

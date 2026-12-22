package app.nihongo.study.nativeapp

import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.window.Dialog
import androidx.compose.material3.CircularProgressIndicator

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
    rememberData(null, "data/handwriting.json") { e: JsonElement -> e.obj() }?.let { HandwritingBody(it, modifier) }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun HandwritingBody(presets: JsonObject, modifier: Modifier) {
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
    val ex = list.getOrNull(index.coerceIn(0, (list.size - 1).coerceAtLeast(0))) ?: return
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
    var topic by rememberSaveable { mutableStateOf("Cuộc sống du học") }
    var tab by rememberSaveable { mutableStateOf("practice") }
    var showGrade by remember { mutableStateOf(false) }
    var history by remember { mutableStateOf(HwHistory.all(context)) }

    fun gradeNow() {
        if (strokes.isEmpty()) { android.widget.Toast.makeText(context, "Vui lòng dùng bút viết câu hoặc chữ Hán vào ô trước khi chấm điểm nhé!", android.widget.Toast.LENGTH_LONG).show(); return }
        busy = "grade"; showGrade = true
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
            graded?.let { (it["isCorrect"] as? JsonPrimitive)?.booleanOrNull }?.let { Sfx.play(it) }
            grade = graded
                // Never a pass or EXP for an ungraded drawing.
                ?: JsonObject(mapOf("score" to JsonPrimitive(0), "overallComment" to JsonPrimitive("Chưa chấm được bài này (lỗi kết nối). Hãy thử gửi lại — bạn chưa được tính điểm hay EXP."),
                    "standardAnswer" to JsonPrimitive(ex.str("expectedAnswer"))))
            grade.int("xpEarned")?.takeIf { it > 0 }?.let { profile.earnXp(minOf(it, 50)) }
            busy = ""
        }
    }
    val dark = Color(0xE60F172A)
    val tabOn = Color(0xFF9333EA)
    Column(modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(12.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        // Web top header card: title, level switcher and the three tabs.
        Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(dark).border(1.dp, Color(0xE61E293B), RoundedCornerShape(16.dp)).padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.size(48.dp).clip(RoundedCornerShape(16.dp)).background(Brush.linearGradient(listOf(Color(0xFF4F46E5), Color(0xFF9333EA), Color(0xFFEC4899)))),
                    contentAlignment = Alignment.Center) { Text("✍️", fontSize = 22.sp) }
                Column(Modifier.padding(start = 12.dp)) {
                    Text("Luyện Viết Bằng Bút & Chấm Điểm AI", color = Color.White, fontWeight = FontWeight.Black, fontSize = 18.sp)
                    Text("Vẽ nét chữ tiếng Nhật bằng bút cảm ứng/chuột, AI tự động phân tích nét và chấm điểm", color = Color(0xFF94A3B8), fontSize = 12.sp, fontWeight = FontWeight.Medium)
                }
            }
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Row(Modifier.clip(RoundedCornerShape(12.dp)).background(Color(0xFF020617)).padding(4.dp)) {
                    listOf("N5", "N4", "N3", "N2", "N1").forEach { l ->
                        Text(l, color = if (level == l) Color.White else Color(0xFF94A3B8), fontSize = 12.sp, fontWeight = FontWeight.Black,
                            modifier = Modifier.clip(RoundedCornerShape(8.dp)).background(if (level == l) Color(0xFF4F46E5) else Color.Transparent)
                                .clickable(role = Role.Button) { level = l; generated = null }.padding(10.dp, 6.dp))
                    }
                }
                Row(Modifier.clip(RoundedCornerShape(12.dp)).background(Color(0xFF020617)).padding(4.dp)) {
                    listOf("practice" to "✍️ Luyện viết", "history" to "🕘 Lịch sử (${history.size})", "ai_generate" to "✍️ Tạo Đề Mới").forEach { (id, l) ->
                        Text(l, color = if (tab == id) Color.White else Color(0xFF94A3B8), fontSize = 12.sp, fontWeight = FontWeight.Bold,
                            modifier = Modifier.clip(RoundedCornerShape(8.dp)).background(if (tab == id) tabOn else Color.Transparent)
                                .clickable(role = Role.Button) { tab = id }.padding(10.dp, 6.dp))
                    }
                }
            }
        }
        if (tab == "practice") {
        Card {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("Bài ${index + 1} / ${list.size}", color = Color(0xFF4F46E5), fontWeight = FontWeight.Black, fontSize = 12.sp,
                    modifier = Modifier.clip(RoundedCornerShape(50)).background(Color(0x1A4F46E5)).padding(10.dp, 4.dp))
                Spacer(Modifier.weight(1f))
                TextButton({ index = maxOf(0, index - 1) }, enabled = index > 0) { Text("‹", fontSize = 20.sp, modifier = Modifier.a11y("Bài trước")) }
                TextButton({ index = minOf(list.size - 1, index + 1) }, enabled = index < list.size - 1) { Text("›", fontSize = 20.sp, modifier = Modifier.a11y("Bài tiếp")) }
            }
            Text(ex.str("title"), fontWeight = FontWeight.Black, fontSize = 18.sp, modifier = Modifier.padding(top = 6.dp))
            Text(ex.str("instruction"), color = Poko.muted, fontSize = 13.sp)
            Row(Modifier.padding(top = 10.dp).fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(Poko.soft).padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text("ĐỀ BÀI CẦN VIẾT", color = Color(0xFF4F46E5), fontSize = 10.sp, fontWeight = FontWeight.Black, letterSpacing = 1.sp)
                    Text(ex.str("promptQuestion"), fontSize = 20.sp, fontWeight = FontWeight.Bold, style = TextStyle(localeList = JaLocale))
                }
                Text("🔊", fontSize = 20.sp, modifier = Modifier.clip(RoundedCornerShape(12.dp)).clickable(role = Role.Button) { speech.say(ex.str("expectedAnswer")) }
                    .padding(10.dp).a11y("Nghe phát âm chuẩn"))
            }
            Row(Modifier.padding(top = 8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf("Nghĩa tiếng Việt" to ex.str("meaningVi"), "Cách đọc (Furigana)" to ex.str("furigana")).forEach { (l, v) ->
                    Column(Modifier.weight(1f).clip(RoundedCornerShape(12.dp)).border(1.dp, Poko.line, RoundedCornerShape(12.dp)).padding(10.dp)) {
                        Text(l, color = Poko.muted, fontSize = 10.sp, fontWeight = FontWeight.Bold)
                        Text(v, fontSize = 13.sp, fontWeight = FontWeight.SemiBold, style = TextStyle(localeList = JaLocale))
                    }
                }
            }
            if (ex.str("hint").isNotEmpty()) Row(Modifier.padding(top = 8.dp).fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(Color(0x1AF59E0B)).padding(10.dp)) {
                Text("💡", modifier = Modifier.padding(end = 8.dp))
                Column {
                    Text("Hướng dẫn viết chuẩn:", color = Color(0xFFB45309), fontSize = 12.sp, fontWeight = FontWeight.Bold)
                    Text(ex.str("hint"), fontSize = 13.sp)
                }
            }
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
            TextButton({ strokes.clear(); redo.clear(); grade = null; drawn = 0 }, contentPadding = PaddingValues(6.dp)) { Text("🗑", fontSize = 18.sp, modifier = Modifier.a11y("Xóa trắng khung vẽ")) }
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
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Text("💡 Dùng bút vẽ nét dứt khoát theo thứ tự để AI chấm điểm chính xác nhất", color = Poko.muted, fontSize = 11.sp, modifier = Modifier.weight(1f).padding(end = 8.dp))
            Text(if (busy == "grade") "⟳ Đang phân tích nét..." else "🏅 Chấm Điểm Nét Chữ", color = Color.White, fontWeight = FontWeight.Black, fontSize = 14.sp,
                modifier = Modifier.clip(RoundedCornerShape(12.dp)).background(Brush.horizontalGradient(listOf(Color(0xFF4F46E5), Color(0xFF9333EA))))
                    .alpha(if (busy == "grade") 0.6f else 1f).clickable(enabled = busy.isEmpty(), role = Role.Button) { gradeNow() }.padding(16.dp, 12.dp))
        }
        }
        if (tab == "history") Card {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text("Lịch Sử Bài Viết Đã Chấm", fontWeight = FontWeight.Black, fontSize = 18.sp)
                    Text("Xem lại các tác phẩm chữ viết tay và đánh giá của AI Sensei", color = Poko.muted, fontSize = 12.sp)
                }
                if (history.isNotEmpty()) TextButton({ history = HwHistory.clear(context) }) { Text("Xóa lịch sử", color = Poko.error, fontWeight = FontWeight.Bold, fontSize = 12.sp) }
            }
            if (history.isEmpty()) Column(Modifier.fillMaxWidth().padding(vertical = 32.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                Text("✍️", fontSize = 36.sp)
                Text("Chưa có bài tập nào được chấm điểm", fontWeight = FontWeight.Bold, fontSize = 14.sp)
                // Web names the button "Chấm Điểm Bằng AI" here, but the button reads "Chấm Điểm Nét Chữ".
                Text("Hãy chuyển sang tab \"Luyện viết\" và nhấn \"Chấm Điểm Nét Chữ\" để lưu kết quả nhé!", color = Poko.muted, fontSize = 12.sp, textAlign = TextAlign.Center)
            }
            history.forEach { h ->
                Column(Modifier.padding(top = 10.dp).fillMaxWidth().clip(RoundedCornerShape(16.dp)).border(1.dp, Poko.line, RoundedCornerShape(16.dp)).padding(12.dp)) {
                    val sc = h.int("score") ?: 0
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(h.str("exerciseTitle"), fontWeight = FontWeight.Bold, fontSize = 13.sp, maxLines = 1, modifier = Modifier.weight(1f))
                        Text("$sc / 100 điểm", fontWeight = FontWeight.Black, fontSize = 12.sp, color = if (sc >= 85) Poko.success else Color(0xFFD97706),
                            modifier = Modifier.clip(RoundedCornerShape(50)).border(1.dp, (if (sc >= 85) Poko.success else Color(0xFFD97706)).copy(alpha = 0.5f), RoundedCornerShape(50)).padding(8.dp, 2.dp))
                    }
                    val img = remember(h.str("id")) { runCatching { Base64.decode(h.str("snapshotImg").substringAfter(","), Base64.DEFAULT) }.getOrNull() }
                    coil3.compose.AsyncImage(img, "Chữ viết tay", Modifier.padding(vertical = 8.dp).fillMaxWidth().height(140.dp).background(Color.White, RoundedCornerShape(12.dp)))
                    Text("Đáp án: ${h.str("expectedAnswer")}   AI đọc: ${h.str("transcription")}", fontSize = 12.sp, style = TextStyle(localeList = JaLocale))
                    if (h.str("overallComment").isNotEmpty()) Text("\"${h.str("overallComment")}\"", color = Poko.muted, fontSize = 12.sp, fontStyle = FontStyle.Italic)
                    Text(h.str("dateStr"), color = Poko.muted, fontSize = 11.sp)
                }
            }
        }
        if (tab == "ai_generate") Card {
            Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally) {
                Text("✍️", fontSize = 32.sp)
                Text("Sinh Đề Luyện Viết Tự Động", fontWeight = FontWeight.Black, fontSize = 18.sp)
                Text("Tạo bộ đề bài luyện viết riêng theo chủ đề bạn mong muốn", color = Poko.muted, fontSize = 12.sp, textAlign = TextAlign.Center)
            }
            Text("Chọn chủ đề bài tập:", color = Poko.muted, fontSize = 12.sp, fontWeight = FontWeight.Bold, modifier = Modifier.padding(top = 14.dp, bottom = 6.dp))
            listOf("Giao tiếp hàng ngày", "Du lịch Nhật Bản", "Công sở & Phỏng vấn", "Ẩm thực & Nhà hàng", "Thời tiết & Bốn mùa", "Đời sống du học sinh").chunked(2).forEach { row ->
                Row(Modifier.padding(bottom = 8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    row.forEach { t ->
                        val on = topic == t
                        Text(t, fontSize = 12.sp, fontWeight = FontWeight.Bold, textAlign = TextAlign.Center, color = if (on) Color(0xFF4F46E5) else Poko.muted,
                            modifier = Modifier.weight(1f).clip(RoundedCornerShape(12.dp)).background(if (on) Color(0x334F46E5) else Poko.soft)
                                .border(1.dp, if (on) Color(0xFF6366F1) else Poko.line, RoundedCornerShape(12.dp)).clickable(role = Role.Button) { topic = t }.padding(10.dp))
                    }
                }
            }
            Text("Hoặc nhập chủ đề tùy chỉnh:", color = Poko.muted, fontSize = 12.sp, fontWeight = FontWeight.Bold, modifier = Modifier.padding(top = 6.dp, bottom = 6.dp))
            OutlinedTextField(topic, { topic = it }, placeholder = { Text("VD: Sở thích, Âm nhạc, Động vật, Mua sắm...") }, singleLine = true,
                shape = RoundedCornerShape(12.dp), modifier = Modifier.fillMaxWidth())
            Text(if (busy == "gen") "⟳ Đang tạo đề bài..." else "✍️ Tạo 4 Bài Tập Luyện Viết Mới", color = Color.White, fontWeight = FontWeight.Black, fontSize = 14.sp,
                textAlign = TextAlign.Center, modifier = Modifier.padding(top = 12.dp).fillMaxWidth().clip(RoundedCornerShape(12.dp))
                    .background(Brush.horizontalGradient(listOf(Color(0xFF4F46E5), Color(0xFF9333EA)))).alpha(if (busy == "gen") 0.6f else 1f)
                    .clickable(enabled = busy.isEmpty(), role = Role.Button) {
                        busy = "gen"
                        scope.launch {
                            val body = JsonObject(mapOf("level" to JsonPrimitive(level), "type" to JsonPrimitive("kanji"), "topic" to JsonPrimitive(topic)))
                            runCatching { Json.parseToJsonElement(api.post("/api/handwriting/generate-exercise", body.toString())).arr().mapNotNull { it.obj() } }
                                .getOrNull()?.takeIf { it.isNotEmpty() }?.let { generated = it; tab = "practice" }
                                ?: android.widget.Toast.makeText(context, "Không thể tạo đề mới lúc này. Đang dùng đề bài mặc định.", android.widget.Toast.LENGTH_LONG).show()
                            busy = ""
                        }
                    }.padding(14.dp))
        }
    }
    if (showGrade) Dialog({ if (busy != "grade") showGrade = false }) {
        Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(24.dp)).background(Color(0xFF0F172A)).verticalScroll(rememberScrollState()).padding(20.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)) {
            val g = grade
            if (busy == "grade" || g == null) {
                Column(Modifier.fillMaxWidth().padding(vertical = 24.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                    CircularProgressIndicator(color = Color(0xFFA855F7))
                    Text("Đang Chấm Nét Chữ...", color = Color.White, fontWeight = FontWeight.Black, fontSize = 18.sp, modifier = Modifier.padding(top = 16.dp))
                    Text("Đang nhận diện hình thái nét vẽ, thứ tự nét, độ cân xứng và ngữ pháp tiếng Nhật", color = Color(0xFF94A3B8), fontSize = 12.sp, textAlign = TextAlign.Center)
                }
            } else {
                val score = g.int("score") ?: 0
                Row(verticalAlignment = Alignment.CenterVertically) {
                    PokoMascot(if (score >= 85) 5 else if (score >= 65) 4 else 0, 44.dp)
                    Box(Modifier.padding(start = 8.dp).size(48.dp).clip(RoundedCornerShape(16.dp)).background(Brush.linearGradient(when {
                        score >= 85 -> listOf(Color(0xFF059669), Color(0xFF14B8A6)); score >= 65 -> listOf(Color(0xFFD97706), Color(0xFFF97316))
                        else -> listOf(Color(0xFFE11D48), Color(0xFFEC4899)) })), contentAlignment = Alignment.Center) {
                        Text("$score", color = Color.White, fontWeight = FontWeight.Black, fontSize = 20.sp)
                    }
                    Column(Modifier.weight(1f).padding(start = 10.dp)) {
                        Text(when { score >= 90 -> "🌟 Xuất Sắc (大変素晴らしい)"; score >= 75 -> "✨ Rất Tốt (よくできました)"; else -> "💪 Cần Rèn Thêm (もう一度)" },
                            color = Color.White, fontWeight = FontWeight.Black, fontSize = 15.sp, style = TextStyle(localeList = JaLocale))
                        Text("+${g.int("xpEarned") ?: 0} EXP kinh nghiệm luyện viết", color = Color(0xFF34D399), fontSize = 12.sp, fontWeight = FontWeight.Bold)
                    }
                    Text("✕", color = Color(0xFF94A3B8), fontSize = 18.sp, modifier = Modifier.clickable(role = Role.Button) { showGrade = false }.padding(8.dp).a11y("Đóng"))
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    listOf("AI Nhận Diện Chữ Bạn Vẽ:" to g.str("transcription").ifEmpty { "Chữ viết tay" }, "Đáp Án Chuẩn:" to g.str("standardAnswer").ifEmpty { ex.str("expectedAnswer") }).forEach { (l, v) ->
                        Column(Modifier.weight(1f).clip(RoundedCornerShape(16.dp)).background(Color(0xFF020617)).padding(12.dp)) {
                            Text(l, color = Color(0xFF94A3B8), fontSize = 10.sp, fontWeight = FontWeight.Bold)
                            Text(v, color = Color.White, fontSize = 20.sp, fontWeight = FontWeight.Bold, style = TextStyle(localeList = JaLocale))
                        }
                    }
                }
                if (g.str("strokeFeedback").isNotEmpty()) GradeNote("🏅 Đánh Giá Nét Chữ & Bố Cục:", g.str("strokeFeedback"), Color(0xFFA5B4FC))
                GradeNote("Lời Nhận Xét Của Sensei:", g.str("overallComment"), Color(0xFFD8B4FE))
                if (g.str("correctionTip").isNotEmpty()) GradeNote("💡 Mẹo viết đẹp hơn:", g.str("correctionTip"), Color(0xFFFCD34D))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("↺ Luyện lại bài này", color = Color.White, fontWeight = FontWeight.Bold, fontSize = 13.sp, textAlign = TextAlign.Center,
                        modifier = Modifier.weight(1f).clip(RoundedCornerShape(12.dp)).background(Color(0xFF1E293B))
                            .clickable(role = Role.Button) { strokes.clear(); redo.clear(); drawn = 0; showGrade = false }.padding(12.dp))
                    Text("Bài tiếp theo ›", color = Color.White, fontWeight = FontWeight.Bold, fontSize = 13.sp, textAlign = TextAlign.Center,
                        modifier = Modifier.weight(1f).clip(RoundedCornerShape(12.dp)).background(Brush.horizontalGradient(listOf(Color(0xFF4F46E5), Color(0xFF9333EA))))
                            .clickable(role = Role.Button) { showGrade = false; if (index < list.size - 1) index++ }.padding(12.dp))
                }
            }
        }
    }
}

@Composable
private fun GradeNote(label: String, text: String, color: Color) {
    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(Color(0xFF020617)).padding(12.dp)) {
        Text(label, color = color, fontSize = 12.sp, fontWeight = FontWeight.Bold)
        Text(text, color = Color(0xFFE2E8F0), fontSize = 13.sp, lineHeight = 20.sp)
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

package app.nihongo.study.nativeapp

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/** Web AuthFx PasswordMeter rules and levels. */
internal val PW_RULES = listOf<Pair<String, (String) -> Boolean>>(
    "10+ ký tự" to { it.length >= 10 }, "Chữ in hoa" to { v -> v.any { it in 'A'..'Z' } },
    "Chữ số" to { v -> v.any { it.isDigit() } }, "Ký hiệu" to { v -> v.any { !(it in 'A'..'Z' || it in 'a'..'z' || it in '0'..'9') } },
)
internal fun pwLevel(v: String) = if (v.isEmpty()) 0 else maxOf(1, PW_RULES.count { it.second(v) })
private val PW_LEVELS = listOf("Nhập mật khẩu" to null, "Yếu" to Color(0xFFE5484D), "Khá" to Color(0xFFF07A3E), "Tốt" to Color(0xFFE8B417), "Mạnh" to null)

private class Step(val label: String, val type: KeyboardType, val ph: String, val hint: String, val optional: Boolean = false, val check: (String) -> String)
private val STEPS = listOf(
    Step("Chọn tên đăng nhập", KeyboardType.Ascii, "vd: neko_chan", "Viết liền không dấu, số và gạch dưới") { if (it.length < 3) "Cần ít nhất 3 ký tự" else "" },
    Step("Bạn muốn được gọi là gì?", KeyboardType.Text, "Nickname (có thể bỏ qua)", "Tên hiển thị trong bảng xếp hạng", optional = true) { "" },
    Step("Email để đăng nhập là gì?", KeyboardType.Email, "email@example.com", "Dùng để khôi phục tài khoản") {
        if (Regex("""^[^@\s]+@[^@\s]+\.[^@\s]{2,}$""").matches(it)) "" else "Đây chưa phải email · vd: ten@example.com" },
    Step("Đặt mật khẩu", KeyboardType.Password, "Từ 6 ký tự", "Thêm số và ký hiệu để an toàn hơn") { if (it.length < 6) "Cần ít nhất 6 ký tự · hiện ${it.length}" else "" },
)

/** Web SignupSteps: one question at a time (tên đăng nhập, tên gọi, email, mật khẩu); answered steps become chips to edit. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun SignupSteps(onSubmit: suspend (username: String, displayName: String, email: String, password: String) -> String, onDone: () -> Unit) {
    val vals = remember { androidx.compose.runtime.mutableStateListOf("", "", "", "") }
    var cur by remember { mutableIntStateOf(0) }
    var err by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var done by remember { mutableStateOf(false) }
    var showPw by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    val focus = remember { FocusRequester() }
    LaunchedEffect(cur) { delay(350); runCatching { focus.requestFocus() } }
    val next: () -> Unit = next@{
        if (busy) return@next
        val s = STEPS[cur]; val v = if (cur == 3) vals[3] else vals[cur].trim()
        val bad = if (s.optional && v.isEmpty()) "" else s.check(v)
        if (bad.isNotEmpty()) { err = bad; return@next }
        if (cur < STEPS.lastIndex) { cur++; return@next }
        busy = true
        scope.launch {
            val e = onSubmit(vals[0].trim(), vals[1].trim(), vals[2].trim(), vals[3])
            busy = false
            if (e.isNotEmpty()) err = e else { done = true; delay(1400); onDone() }
        }
    }
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
            repeat(4) { i -> Box(Modifier.weight(1f).height(4.dp).clip(RoundedCornerShape(4.dp)).background(if (i < cur || done) Poko.accent else Poko.line)) }
        }
        FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.a11y("Câu trả lời của bạn")) {
            STEPS.forEachIndexed { i, s ->
                if (i < cur && (vals[i].isNotEmpty() || !s.optional)) Row(Modifier.clip(RoundedCornerShape(50)).border(1.dp, Poko.line, RoundedCornerShape(50)).background(Poko.cream)
                    .clickable { err = ""; cur = i }.padding(start = 6.dp, end = 10.dp, top = 4.dp, bottom = 4.dp).a11y("Sửa: ${s.label}"),
                    verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    Box(Modifier.size(14.dp).background(Poko.success, CircleShape), contentAlignment = Alignment.Center) { Text("✓", color = Poko.cream, fontSize = 8.sp, fontWeight = FontWeight.Black) }
                    Text(if (i == 3) "•".repeat(minOf(10, vals[3].length)) else vals[i].ifEmpty { "Bỏ qua" }, fontSize = 12.sp, color = Poko.ink, maxLines = 1)
                }
            }
        }
        if (done) Column(Modifier.fillMaxWidth().heightIn(min = 132.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
            Box(Modifier.size(56.dp).background(Poko.success, CircleShape), contentAlignment = Alignment.Center) { Text("✓", color = Poko.cream, fontSize = 28.sp, fontWeight = FontWeight.Black) }
            Text("Đăng ký thành công", fontWeight = FontWeight.Bold, fontSize = 16.sp, modifier = Modifier.padding(top = 4.dp))
            Text(vals[1].ifEmpty { vals[0] }, color = Poko.muted, fontSize = 13.sp)
        } else Column(Modifier.fillMaxWidth().heightIn(min = 132.dp)) {
            val s = STEPS[cur]; val pw = cur == 3; val bad = err.isNotEmpty()
            Text("${cur + 1} / ${STEPS.size}", color = Poko.muted, fontSize = 11.sp)
            Text(s.label, fontSize = 17.sp, fontWeight = FontWeight.Bold, color = Poko.ink, modifier = Modifier.padding(top = 2.dp, bottom = 8.dp))
            OutlinedTextField(vals[cur], { v -> err = ""; vals[cur] = if (cur == 0) v.lowercase().replace(Regex("[^a-z0-9_]"), "") else v },
                placeholder = { Text(s.ph, color = Poko.muted) }, singleLine = true, isError = bad,
                visualTransformation = if (pw && !showPw) PasswordVisualTransformation() else VisualTransformation.None,
                trailingIcon = if (pw) ({ TextButton({ showPw = !showPw }, Modifier.a11y(if (showPw) "Ẩn mật khẩu" else "Hiện mật khẩu")) { Text(if (showPw) "Ẩn" else "Hiện", color = Poko.muted, fontSize = 12.sp) } }) else null,
                keyboardOptions = KeyboardOptions(keyboardType = s.type, imeAction = if (cur == STEPS.lastIndex) ImeAction.Done else ImeAction.Next),
                keyboardActions = KeyboardActions(onNext = { next() }, onDone = { next() }),
                colors = OutlinedTextFieldDefaults.colors(unfocusedContainerColor = Poko.cream, focusedContainerColor = Poko.cream, unfocusedBorderColor = Poko.line,
                    focusedBorderColor = Poko.accent, errorBorderColor = Poko.error, errorContainerColor = Poko.cream),
                shape = RoundedCornerShape(12.dp), modifier = Modifier.fillMaxWidth().focusRequester(focus))
            if (pw) PasswordMeter(vals[3])
            Text(if (bad) err else s.hint, color = if (bad) Poko.error else Poko.muted, fontSize = 12.sp, modifier = Modifier.padding(top = 6.dp))
        }
        val last = cur == STEPS.lastIndex
        Row(Modifier.fillMaxWidth().height(46.dp).clip(RoundedCornerShape(12.dp)).background(Poko.ink.copy(alpha = if (busy || done) .5f else 1f))
            .clickable(enabled = !busy && !done) { next() }, horizontalArrangement = Arrangement.Center, verticalAlignment = Alignment.CenterVertically) {
            Text(if (last) (if (busy) "Đang tạo…" else "Tạo tài khoản") else if (STEPS[cur].optional && vals[cur].isEmpty()) "Bỏ qua" else "Tiếp",
                color = Poko.cream, fontWeight = FontWeight.Bold, fontSize = 14.sp)
            Text("  →", color = Poko.cream, fontWeight = FontWeight.Bold, fontSize = 16.sp)
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun PasswordMeter(v: String) {
    val lv = pwLevel(v)
    val color = PW_LEVELS[lv].second ?: if (lv == 4) Poko.success else Poko.ink.copy(alpha = .17f)
    Column {
        Row(Modifier.fillMaxWidth().padding(start = 4.dp, end = 4.dp, top = 14.dp), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            repeat(4) { i -> Box(Modifier.weight(1f).height(7.dp).clip(RoundedCornerShape(4.dp)).background(if (i < lv) color else Poko.soft)) }
        }
        Row(Modifier.fillMaxWidth().padding(start = 4.dp, end = 4.dp, top = 8.dp)) {
            Text("Độ mạnh", color = Poko.muted, fontSize = 13.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.weight(1f))
            Text(PW_LEVELS[lv].first, color = color, fontSize = 13.sp, fontWeight = FontWeight.Bold)
        }
        Column(Modifier.fillMaxWidth().padding(top = 14.dp).clip(RoundedCornerShape(18.dp)).background(Poko.cream).padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            PW_RULES.chunked(2).forEach { row ->
                Row {
                    row.forEach { (label, test) ->
                        val ok = test(v)
                        Row(Modifier.weight(1f), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(9.dp)) {
                            Box(Modifier.size(20.dp).clip(CircleShape).background(if (ok) Poko.success else Color.Transparent)
                                .border(1.8.dp, if (ok) Poko.success else Poko.ink.copy(alpha = .17f), CircleShape), contentAlignment = Alignment.Center) {
                                if (ok) Text("✓", color = Poko.cream, fontSize = 11.sp, fontWeight = FontWeight.Black)
                            }
                            Text(label, fontSize = 13.sp, fontWeight = FontWeight.SemiBold, color = if (ok) Poko.ink else Poko.muted)
                        }
                    }
                }
            }
        }
    }
}

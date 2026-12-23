package app.nihongo.study.nativeapp

import androidx.compose.foundation.background
import androidx.compose.runtime.getValue
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

/** web SupportChat: messages go to the admin's Telegram; replies come back here. No push, so it asks every 4 s open, every minute closed. */
data class SupportMsg(val id: String, val mine: Boolean, val text: String, val at: Long, val pending: Boolean = false)

object Support {
    const val MAX = 1000
    fun parse(e: kotlinx.serialization.json.JsonElement?) = e.arr().mapNotNull { it.obj() }.map {
        SupportMsg(it.str("id"), it.str("from") == "user", it.str("text"), it.str("at").toDoubleOrNull()?.toLong() ?: 0L)
    }
    /** Adds new messages by id, oldest first (web merge). */
    fun merge(old: List<SupportMsg>, new: List<SupportMsg>): List<SupportMsg> {
        val seen = old.map { it.id }.toSet()
        return (old + new.filter { it.id !in seen }).sortedBy { it.at }
    }
    private val vn = java.util.TimeZone.getTimeZone("Asia/Ho_Chi_Minh")
    fun time(at: Long): String = java.text.SimpleDateFormat("HH:mm", java.util.Locale.US).apply { timeZone = vn }.format(java.util.Date(at))
    fun day(at: Long): String = java.text.SimpleDateFormat("dd/MM", java.util.Locale.US).apply { timeZone = vn }.format(java.util.Date(at))
}

// Web SupportChat as the site theme repaints it: panel / header / admin bubble → surface, bg-[#E89A3C] → primary + on-primary,
// slate text → ink / muted. Not repainted, so kept: the orange border, the form strip #161B2E, slate-500 hints.
private val SupOrange = Color(0xFFE89A3C)
private val SupPrimary get() = Poko.brand
private val SupPanel get() = Poko.card
private val SupHead get() = Poko.card
private val SupForm = Color(0xFF161B2E)
private val SupAdmin get() = Poko.card

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun BoxScope.SupportChat(hidden: Boolean, page: String, tucked: Boolean = false) {
    val api = LocalApi.current
    val uid = LocalProfile.current.user.str("uid")
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    val scope = rememberCoroutineScope()
    var enabled by remember { mutableStateOf(false) }
    var open by remember { mutableStateOf(false) }
    var messages by remember(uid) { mutableStateOf(listOf<SupportMsg>()) }
    var unread by remember(uid) { mutableIntStateOf(0) }
    var text by remember { mutableStateOf("") }
    var sending by remember { mutableStateOf(false) }
    var loading by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf("") }

    // send("GET"), not get(): get() would also write every poll to the disk cache.
    suspend fun ask(full: Boolean) {
        val last = messages.filter { !it.pending }.maxOfOrNull { it.at } ?: 0L
        val q = if (!full) "peek=1" else "read=1" + if (last > 0) "&after=$last" else ""
        val j = runCatching { Json.parseToJsonElement(api.send("GET", "/api/support/messages?$q")).obj() }.getOrNull() ?: return
        enabled = j.str("enabled") == "true"
        if (!full) unread = j.str("unread").toIntOrNull() ?: 0
        else { messages = Support.merge(messages, Support.parse(j["messages"])); unread = 0 }
    }
    LaunchedEffect(open, uid) {
        lifecycle.repeatOnLifecycle(Lifecycle.State.RESUMED) {
            val full = open && uid.isNotEmpty()
            if (full && messages.none { !it.pending }) { loading = true; ask(true); loading = false }
            while (true) { ask(full); delay(if (full) 4_000 else 60_000) }
        }
    }
    if (!enabled || hidden) return

    fun send() {
        val t = text.trim()
        if (t.isEmpty() || sending) return
        sending = true; error = ""
        val temp = SupportMsg("tmp-${System.currentTimeMillis()}", true, t, System.currentTimeMillis(), pending = true)
        messages = messages + temp; text = ""
        scope.launch {
            runCatching {
                val body = JsonObject(mapOf("text" to JsonPrimitive(t), "page" to JsonPrimitive(page))).toString()
                Json.parseToJsonElement(api.post("/api/support/messages", body)).obj()?.get("message")?.let { Support.parse(kotlinx.serialization.json.JsonArray(listOf(it))) }
                    ?.takeIf { it.isNotEmpty() } ?: throw java.io.IOException("Không gửi được tin nhắn. Vui lòng thử lại.")
            }.onSuccess { m -> messages = Support.merge(messages.filter { it.id != temp.id }, m) }
                .onFailure { e -> messages = messages.filter { it.id != temp.id }; text = t; error = e.message ?: "Không gửi được tin nhắn." }
            sending = false
        }
    }

    if (open) {
        Column(
            Modifier.align(Alignment.BottomCenter).padding(start = 12.dp, end = 12.dp, bottom = 148.dp).imePadding().fillMaxWidth().heightIn(max = 520.dp).fillMaxHeight(0.7f)
                .clip(RoundedCornerShape(16.dp)).background(SupPanel).border(1.dp, SupOrange.copy(alpha = 0.4f), RoundedCornerShape(16.dp)),
        ) {
            Row(Modifier.fillMaxWidth().background(SupHead).padding(horizontal = 16.dp, vertical = 12.dp), verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.size(36.dp).clip(CircleShape).background(SupPrimary), Alignment.Center) { Text("💬", fontSize = 16.sp) }
                Column(Modifier.weight(1f).padding(start = 12.dp)) {
                    Text("Chat với admin", color = Poko.accent, fontWeight = FontWeight.Bold, fontSize = 14.sp)
                    Text("Thường trả lời trong vài giờ", color = Poko.muted, fontSize = 11.sp)
                }
                Text("✕", color = Poko.muted, fontSize = 18.sp, modifier = Modifier.clip(RoundedCornerShape(8.dp)).clickable { open = false }.padding(6.dp).a11y("Đóng chat"))
            }
            if (uid.isEmpty()) {
                Box(Modifier.weight(1f).fillMaxWidth().padding(24.dp), Alignment.Center) {
                    Text("Đăng nhập để nhắn tin với admin. Câu trả lời sẽ hiện ngay trong cửa sổ này.", color = Poko.ink, fontSize = 14.sp, textAlign = TextAlign.Center)
                }
                return@Column
            }
            val list = rememberLazyListState()
            LaunchedEffect(messages.size) { list.animateScrollToItem(messages.size + 1) }
            LazyColumn(Modifier.weight(1f).fillMaxWidth().padding(horizontal = 12.dp), state = list, verticalArrangement = Arrangement.spacedBy(8.dp),
                contentPadding = PaddingValues(vertical = 12.dp)) {
                item { SupBubble(false, "Xin chào! Bạn cần hỗ trợ gì về bài học, tài khoản hay VIP? Cứ nhắn ở đây, admin sẽ trả lời sớm nhất có thể.", null) }
                if (loading) item { Text("…", color = Color(0xFF64748B), modifier = Modifier.fillMaxWidth(), textAlign = TextAlign.Center) }
                items(messages.size, key = { messages[it].id }) { i ->
                    val m = messages[i]
                    Column {
                        if (i == 0 || Support.day(messages[i - 1].at) != Support.day(m.at))
                            Text(Support.day(m.at), color = Color(0xFF64748B), fontSize = 10.sp, modifier = Modifier.fillMaxWidth().padding(top = 4.dp, bottom = 8.dp), textAlign = TextAlign.Center)
                        SupBubble(m.mine, m.text, if (m.pending) "Đang gửi…" else Support.time(m.at))
                    }
                }
            }
            if (error.isNotEmpty()) Text(error, color = Poko.error, fontSize = 12.sp, modifier = Modifier.padding(start = 16.dp, end = 16.dp, bottom = 4.dp))
            Row(Modifier.fillMaxWidth().background(SupForm).padding(12.dp), verticalAlignment = Alignment.Bottom) {
                Box(Modifier.weight(1f).heightIn(min = 40.dp, max = 112.dp).clip(RoundedCornerShape(12.dp)).background(Poko.cream)
                    .border(1.dp, Poko.line, RoundedCornerShape(12.dp)).padding(horizontal = 12.dp, vertical = 10.dp)) {
                    if (text.isEmpty()) Text("Nhập tin nhắn…", color = Color(0xFF64748B), fontSize = 14.sp)
                    BasicTextField(text, { text = it.take(Support.MAX) }, Modifier.fillMaxWidth().a11y("Tin nhắn cho admin"),
                        textStyle = TextStyle(color = Poko.ink, fontSize = 14.sp), cursorBrush = SolidColor(SupOrange))
                }
                val can = text.isNotBlank() && !sending
                Box(Modifier.padding(start = 8.dp).size(40.dp).clip(RoundedCornerShape(12.dp)).background(SupPrimary.copy(alpha = if (can) 1f else 0.4f))
                    .clickable(enabled = can) { send() }.a11y("Gửi"), Alignment.Center) { Text(if (sending) "…" else "➤", color = Poko.onBrand, fontSize = 16.sp) }
            }
        }
    }
    // Android: with the keyboard up the round button would sit on a screen's send button, so it steps aside.
    if (WindowInsets.isImeVisible) return
    // Android (Văn: the bubble covered "Đặt lại tiến độ"): while the page scrolls down it slides mostly off the edge; scrolling up brings it back.
    val shift by androidx.compose.animation.core.animateDpAsState(if (tucked && !open) 44.dp else 0.dp, label = "chatTuck")
    Box(Modifier.align(Alignment.BottomEnd).padding(end = 16.dp, bottom = 92.dp).offset(x = shift)) {
        Box(Modifier.size(48.dp).clip(CircleShape).background(SupPrimary).clickable { open = !open }
            .a11y(if (open) "Đóng chat với admin" else "Chat với admin" + if (unread > 0) " ($unread tin mới)" else ""), Alignment.Center) {
            Text(if (open) "✕" else "💬", color = Poko.onBrand, fontSize = 18.sp)
        }
        if (!open && unread > 0) Box(Modifier.align(Alignment.TopEnd).offset(4.dp, (-4).dp).heightIn(min = 20.dp).widthIn(min = 20.dp).clip(CircleShape)
            .background(Color(0xFFF43F5E)).padding(horizontal = 4.dp), Alignment.Center) {
            Text(if (unread > 9) "9+" else "$unread", color = Poko.ink, fontSize = 11.sp, fontWeight = FontWeight.Bold)
        }
    }
}

@Composable
private fun SupBubble(mine: Boolean, text: String, meta: String?) {
    Row(Modifier.fillMaxWidth(), horizontalArrangement = if (mine) Arrangement.End else Arrangement.Start) {
        Column(Modifier.fillMaxWidth(0.82f).wrapContentWidth(if (mine) Alignment.End else Alignment.Start)
            .clip(RoundedCornerShape(16.dp, 16.dp, if (mine) 4.dp else 16.dp, if (mine) 16.dp else 4.dp))
            .background(if (mine) SupPrimary else SupAdmin).padding(horizontal = 12.dp, vertical = 8.dp)) {
            if (!mine) Text("Admin", color = Poko.accent, fontSize = 10.sp, fontWeight = FontWeight.Bold)
            Text(text, color = if (mine) Poko.onBrand else Poko.ink, fontSize = 14.sp)
            if (meta != null) Text(meta, color = if (mine) Color.White.copy(alpha = 0.7f) else Poko.muted, fontSize = 10.sp, modifier = Modifier.align(Alignment.End))
        }
    }
}

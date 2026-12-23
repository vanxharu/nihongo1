package app.nihongo.study.nativeapp

import kotlinx.serialization.json.JsonArray
import androidx.compose.ui.window.Dialog
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.height
import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.relocation.BringIntoViewRequester
import androidx.compose.foundation.relocation.bringIntoViewRequester
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.LinkAnnotation
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextLinkStyles
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.withLink
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil3.compose.AsyncImage
import kotlinx.coroutines.launch
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

private val INK get() = Poko.ink
private val RED = Color(0xFFE5383B)
private val SOFT get() = Poko.muted
private val BUBBLE get() = Poko.soft
private val TONES get() = mapOf("red" to (RED to Color.White), "ink" to (INK to Poko.cream), "yellow" to (Color(0xFFFFC83D) to INK), "soft" to (BUBBLE to INK))
internal val REACTIONS = listOf("like" to "👍", "love" to "❤️", "care" to "🥰", "haha" to "😆", "wow" to "😮", "sad" to "😢", "angry" to "😡")
private val REACTION_LABEL = mapOf("like" to "Thích", "love" to "Yêu thích", "care" to "Thương thương", "haha" to "Haha", "wow" to "Wow", "sad" to "Buồn", "angry" to "Phẫn nộ")
private val POSES = setOf("hero", "yatta", "music", "ganbaru", "ikuzo", "eh", "muri", "flat", "question", "back", "reading", "fish")
private val URL_RE = Regex("""https://[^\s<>"']+""")

/** The web's applyReaction: moves one count from the old reaction to the new one. */
internal fun applyReaction(counts: Map<String, Int>, before: String?, after: String?): Map<String, Int> {
    val next = counts.toMutableMap()
    if (before != null && before != after) next[before] = maxOf(0, (next[before] ?: 0) - 1)
    if (after != null && before != after) next[after] = (next[after] ?: 0) + 1
    return next.filterValues { it > 0 }
}

/** The web's excerpt: cut at [max], closing an open **bold**. */
internal fun excerpt(text: String, max: Int): String {
    var cut = text.take(max).trimEnd()
    if (Regex("""\*\*""").findAll(cut).count() % 2 == 1) {
        cut = cut.trimEnd('*').trimEnd()
        if (Regex("""\*\*""").findAll(cut).count() % 2 == 1) cut += "**"
    }
    return "$cut…"
}

/** One line of mail-style text: **bold** and tappable https links. */
private fun inline(line: String) = buildAnnotatedString {
    line.split("**").forEachIndexed { i, part ->
        val bold = i % 2 == 1
        var last = 0
        fun plain(s: String) = if (bold) withStyle(SpanStyle(fontWeight = FontWeight.Bold, color = INK)) { append(s) } else append(s)
        for (m in URL_RE.findAll(part)) {
            plain(part.substring(last, m.range.first))
            withLink(LinkAnnotation.Url(m.value, TextLinkStyles(SpanStyle(color = RED, textDecoration = TextDecoration.Underline)))) {
                append(m.value.removePrefix("https://").take(60))
            }
            last = m.range.last + 1
        }
        plain(part.substring(last))
    }
}

/** The web's MailText: blank line = paragraph, "- " lines = bullets, **bold**, https links. */
@Composable
internal fun MailText(text: String, size: Int = 14) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        for (block in text.split(Regex("""\n{2,}"""))) {
            val lines = block.split('\n')
            if (lines.all { it.startsWith("- ") }) Column { lines.forEach { Text(AnnotatedString("•  ") + inline(it.drop(2)), fontSize = size.sp, color = Poko.ink) } }
            else Text(lines.map(::inline).reduce { a, b -> a + AnnotatedString("\n") + b }, fontSize = size.sp, color = Poko.ink, lineHeight = (size * 1.45).sp)
        }
    }
}

private fun JsonObject.counts(): Map<String, Int> = (this["reactions"] as? JsonObject)?.mapNotNull { (k, v) -> (v as? JsonPrimitive)?.content?.toIntOrNull()?.let { k to it } }?.toMap().orEmpty()

/** Opens an announcement's link: app paths go to that screen, https in the browser. */
@Composable
private fun rememberGo(go: (String) -> Unit): (String) -> Unit {
    val context = LocalContext.current
    return { url ->
        if (url.startsWith("/")) go(url)
        else if (url.startsWith("https://")) runCatching { context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url))) }
    }
}

/** Bảng tin: the admin's announcements, pinned first, with reactions and comments. */
@Composable
internal fun AnnouncementFeed(go: (String) -> Unit, focus: Pair<String, String>?, onFocused: () -> Unit) {
    val api = LocalApi.current
    var list by remember { mutableStateOf<List<JsonObject>?>(null) }
    var commentsEnabled by remember { mutableStateOf(true) }
    var shown by remember { mutableIntStateOf(3) }
    val profile = LocalProfile.current
    LaunchedEffect(profile.user.str("uid")) {
        api.cached("/api/announcements")?.let { runCatching { Json.parseToJsonElement(it).obj() }.getOrNull() }?.let { list = it["announcements"].arr().mapNotNull { a -> a.obj() } }
        runCatching { Json.parseToJsonElement(api.get("/api/announcements")).obj() }.getOrNull()?.let { d ->
            list = d["announcements"].arr().mapNotNull { it.obj() }
            commentsEnabled = d.str("commentsEnabled") != "false"
        } ?: run { if (list == null) list = emptyList() }
    }
    LaunchedEffect(focus, list) {
        val i = list?.indexOfFirst { it.str("id") == focus?.first } ?: -1
        if (i >= 0) shown = maxOf(shown, i + 1)
    }
    val l = list ?: return
    Text("📣 Bảng tin", fontWeight = FontWeight.Bold, fontSize = 15.sp)
    if (l.isEmpty()) {
        Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(18.dp)).background(Poko.card).border(1.dp, Poko.line, RoundedCornerShape(18.dp)).padding(20.dp),
            horizontalAlignment = Alignment.CenterHorizontally) {
            AsyncImage(BuildConfig.SITE + "/mail/poko/question.png", null, Modifier.size(80.dp))
            Text("Chưa có thông báo nào", fontWeight = FontWeight.Bold, color = INK, fontSize = 14.sp)
            Text("Tin mới, ưu đãi và sự kiện của Poko sẽ hiện ở đây.", color = SOFT, fontSize = 12.sp)
        }
        return
    }
    for (a in l.take(shown)) {
        val id = a.str("id")
        androidx.compose.runtime.key(id) {
            AnnouncementPost(a, commentsEnabled, rememberGo(go), focus?.takeIf { it.first == id }?.second, onFocused) { patched ->
                list = list?.map { if (it.str("id") == id) patched else it }
            }
        }
    }
    if (l.size > shown) TextButton({ shown += 5 }, Modifier.fillMaxWidth()) { Text("Xem thông báo cũ hơn (${l.size - shown})", color = Poko.muted, fontSize = 12.sp) }
}

@OptIn(ExperimentalFoundationApi::class, androidx.compose.foundation.layout.ExperimentalLayoutApi::class)
@Composable
internal fun AnnouncementPost(a: JsonObject, commentsEnabled: Boolean, open: (String) -> Unit, focusComment: String?, onFocused: () -> Unit, onChange: (JsonObject) -> Unit) {
    val api = LocalApi.current
    val toast = rememberToast()
    val scope = rememberCoroutineScope()
    val body = a.str("body")
    var expanded by remember { mutableStateOf(body.length <= 280) }
    var showComments by remember { mutableStateOf(false) }
    var picker by remember { mutableStateOf(false) }
    var busy by remember { mutableStateOf(false) }
    val bring = remember { BringIntoViewRequester() }
    LaunchedEffect(focusComment) { if (focusComment != null) { showComments = true; bring.bringIntoView() } }
    val counts = a.counts()
    val mine = a.str("myReaction").ifEmpty { null }
    fun choose(type: String?) {
        picker = false
        if (busy) return
        val before = a
        onChange(JsonObject(a + ("reactions" to JsonObject(applyReaction(counts, mine, type).mapValues { JsonPrimitive(it.value) })) + ("myReaction" to JsonPrimitive(type))))
        busy = true
        scope.launch {
            runCatching { Json.parseToJsonElement(api.post("/api/announcements/${Uri.encode(a.str("id"))}/react", buildJsonObject { put("type", type) }.toString())).obj()!! }
                .onSuccess { r -> onChange(JsonObject(before + ("reactions" to (r["reactions"] ?: JsonObject(emptyMap()))) + ("myReaction" to (r["myReaction"] ?: JsonPrimitive(null as String?))))) }
                .onFailure { onChange(before); toast(it.friendly("Không lưu được cảm xúc.")) }
            busy = false
        }
    }
    Column(Modifier.fillMaxWidth().bringIntoViewRequester(bring).clip(RoundedCornerShape(18.dp)).background(Poko.card)
        .border(1.dp, INK, RoundedCornerShape(18.dp)).padding(start = 14.dp, end = 14.dp, top = 12.dp, bottom = 6.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            AsyncImage(BuildConfig.SITE + "/mail/poko/${a.str("pose").takeIf { it in POSES } ?: "hero"}.png", null, Modifier.size(56.dp))
            Column(Modifier.weight(1f).padding(start = 10.dp)) {
                androidx.compose.foundation.layout.FlowRow(verticalArrangement = Arrangement.Center) {
                    val kicker = a.str("kicker").ifEmpty { "THÔNG BÁO" }
                    val (bg, fg) = TONES[if (a.str("kicker").isEmpty()) "ink" else a.str("tone")] ?: TONES.getValue("red")
                    Text(kicker, color = fg, fontSize = 9.sp, fontWeight = FontWeight.Black, letterSpacing = 1.5.sp, maxLines = 1,
                        modifier = Modifier.clip(RoundedCornerShape(10.dp)).background(bg).padding(horizontal = 10.dp, vertical = 3.dp))
                    if (a.str("pinned") == "true") Text("📌 Đã ghim", color = RED, fontSize = 11.sp, fontWeight = FontWeight.Bold, maxLines = 1, modifier = Modifier.padding(start = 6.dp, top = 2.dp))
                }
                Text(a.str("title"), fontWeight = FontWeight.Black, color = INK, fontSize = 15.sp, modifier = Modifier.padding(top = 4.dp))
                Text("Poko · ${timeAgo(a.str("createdAt").toLongOrNull() ?: 0L)}", color = SOFT, fontSize = 11.sp)
            }
        }
        Box(Modifier.padding(top = 8.dp)) { MailText(if (expanded) body else excerpt(body, 260)) }
        if (!expanded) TextButton({ expanded = true }) { Text("Xem thêm", color = INK, fontWeight = FontWeight.Bold, fontSize = 12.sp) }
        a.str("imageUrl").takeIf { it.isNotEmpty() }?.let { url ->
            AsyncImage(if (url.startsWith("/")) BuildConfig.SITE + url else url, null, contentScale = ContentScale.Crop,
                modifier = Modifier.padding(top = 8.dp).fillMaxWidth().heightIn(max = 320.dp).clip(RoundedCornerShape(16.dp)))
        }
        a.str("linkUrl").takeIf { it.isNotEmpty() }?.let { link ->
            WebButton("${a.str("linkLabel").ifEmpty { "Xem ngay" }} →", Modifier.padding(top = 10.dp), bg = INK, fg = Color.White) { open(link) }
        }
        val total = counts.values.sum()
        val commentCount = a.int("commentCount") ?: 0
        if (total > 0 || commentCount > 0) Row(Modifier.fillMaxWidth().padding(vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
            if (total > 0) Text(REACTIONS.filter { (counts[it.first] ?: 0) > 0 }.sortedByDescending { counts[it.first] }.take(3).joinToString("") { it.second } + " $total",
                color = SOFT, fontSize = 12.sp)
            Box(Modifier.weight(1f))
            if (commentCount > 0) Text("$commentCount bình luận", color = SOFT, fontSize = 12.sp, modifier = Modifier.clickable { showComments = !showComments })
        }
        if (picker) Row(Modifier.clip(RoundedCornerShape(24.dp)).background(Poko.card).border(1.dp, Poko.line, RoundedCornerShape(24.dp)).padding(4.dp)) {
            for ((rid, emoji) in REACTIONS) Text(emoji, fontSize = 26.sp, modifier = Modifier.clip(CircleShape).clickable { choose(rid) }.padding(6.dp))
        }
        Row(Modifier.fillMaxWidth().padding(top = 2.dp)) {
            val label = mine?.let { m -> "${REACTIONS.firstOrNull { it.first == m }?.second ?: "👍"} ${REACTION_LABEL[m] ?: "Thích"}" } ?: "👍 Thích"
            Box(Modifier.weight(1f).clip(RoundedCornerShape(10.dp)).combinedClickable(enabled = !busy, onLongClick = { picker = !picker }) {
                if (picker) picker = false else choose(if (mine != null) null else "like")
            }.padding(vertical = 10.dp), contentAlignment = Alignment.Center) {
                Text(label, fontSize = 14.sp, fontWeight = FontWeight.SemiBold, color = if (mine != null) RED else Poko.ink)
            }
            Box(Modifier.weight(1f).clip(RoundedCornerShape(10.dp)).clickable { showComments = true }.padding(vertical = 10.dp), contentAlignment = Alignment.Center) {
                Text("💬 Bình luận", fontSize = 14.sp, fontWeight = FontWeight.SemiBold, color = Poko.ink)
            }
        }
        if (showComments) Comments(a, commentsEnabled, focusComment, onFocused) { n -> onChange(JsonObject(a + ("commentCount" to JsonPrimitive(n)))) }
    }
}

/** Comments, replies one level under their root, and the box to write one. */
@Composable
internal fun Comments(a: JsonObject, enabled: Boolean, focusComment: String?, onFocused: () -> Unit, onCount: (Int) -> Unit) {
    val api = LocalApi.current
    val profile = LocalProfile.current
    val toast = rememberToast()
    val scope = rememberCoroutineScope()
    val id = Uri.encode(a.str("id"))
    var comments by remember { mutableStateOf<List<JsonObject>?>(null) }
    var text by remember { mutableStateOf("") }
    var replyTo by remember { mutableStateOf<JsonObject?>(null) }
    var sending by remember { mutableStateOf(false) }
    val admin = profile.user.str("role") == "admin"
    LaunchedEffect(id) {
        comments = runCatching { Json.parseToJsonElement(api.get("/api/announcements/$id/comments")).obj()?.get("comments").arr().mapNotNull { it.obj() } }
            .onFailure { toast(it.friendly("Không tải được bình luận.")) }.getOrDefault(emptyList())
        if (focusComment != null) { kotlinx.coroutines.delay(2500); onFocused() } // the tapped comment stays outlined a moment
    }
    val count = a.int("commentCount") ?: 0
    val clean = { n: String -> n.replace(Regex("""\s*\(Admin\)$"""), "") }
    @Composable
    fun Item(c: JsonObject, small: Boolean) {
        Column(Modifier.padding(start = if (small) 28.dp else 0.dp)) {
            Column(Modifier.clip(RoundedCornerShape(16.dp)).background(BUBBLE)
                .then(if (c.str("id") == focusComment) Modifier.border(2.dp, RED, RoundedCornerShape(16.dp)) else Modifier)
                .padding(horizontal = 12.dp, vertical = 6.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(clean(c.str("name")), fontWeight = FontWeight.Bold, color = INK, fontSize = 12.sp)
                    if (c.str("isAdmin") == "true") Text("ADMIN", color = Color.White, fontSize = 9.sp, fontWeight = FontWeight.Black,
                        modifier = Modifier.padding(start = 6.dp).clip(RoundedCornerShape(8.dp)).background(RED).padding(horizontal = 6.dp, vertical = 1.dp))
                }
                val reply = c.str("replyToName").takeIf { it.isNotEmpty() && c.str("replyToId") != c.str("parentId") }
                Text((reply?.let { buildAnnotatedString { withStyle(SpanStyle(color = RED, fontWeight = FontWeight.Bold)) { append(clean(it) + " ") } } } ?: AnnotatedString("")) + inline(c.str("text")),
                    fontSize = 14.sp, color = Poko.ink)
            }
            Row(Modifier.padding(start = 12.dp)) {
                Text(timeAgo(c.str("at").toLongOrNull() ?: 0L), color = SOFT, fontSize = 11.sp, modifier = Modifier.padding(vertical = 4.dp))
                if (enabled || admin) Text("Trả lời", color = SOFT, fontSize = 11.sp, fontWeight = FontWeight.Bold,
                    modifier = Modifier.clickable { replyTo = c }.padding(horizontal = 10.dp, vertical = 4.dp))
                if (c.str("mine") == "true" || admin) Text("Xoá", color = SOFT, fontSize = 11.sp, modifier = Modifier.clickable {
                    scope.launch {
                        runCatching { api.post("/api/announcements/$id/comments/${Uri.encode(c.str("id"))}/delete", "{}") }
                            .onSuccess { comments = comments?.filter { it.str("id") != c.str("id") }; onCount(maxOf(0, count - 1)) }
                            .onFailure { toast(it.friendly("Không xoá được.")) }
                    }
                }.padding(horizontal = 6.dp, vertical = 4.dp))
            }
        }
    }
    Column(Modifier.fillMaxWidth().padding(top = 6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        val list = comments
        if (list == null) Text("Đang tải bình luận…", color = SOFT, fontSize = 12.sp)
        else {
            val ids = list.map { it.str("id") }.toSet()
            for (root in list.filter { it.str("parentId").let { p -> p.isEmpty() || p !in ids } }) {
                Item(root, false)
                for (r in list.filter { it.str("parentId") == root.str("id") }) Item(r, true)
            }
        }
        if (!enabled && !admin) Text("Bình luận đang tạm tắt.", color = SOFT, fontSize = 12.sp)
        else {
            replyTo?.let { r ->
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text("Đang trả lời ${clean(r.str("name"))} · ", color = SOFT, fontSize = 11.sp)
                    Text("Huỷ", color = SOFT, fontSize = 11.sp, fontWeight = FontWeight.Bold, modifier = Modifier.clickable { replyTo = null })
                }
            }
            // web AnnouncementPost: a rounded box (#eef0fa, repainted --ui-soft by brandTheme.css) with the textarea and a red send icon inside it.
            val canSend = text.isNotBlank() && !sending
            val send = {
                sending = true
                scope.launch {
                    val body = buildJsonObject { put("text", text.trim()); replyTo?.let { put("replyTo", it.str("id")) } }.toString()
                    runCatching { Json.parseToJsonElement(api.post("/api/announcements/$id/comments", body)).obj()?.get("comment").obj()!! }
                        .onSuccess { c -> text = ""; replyTo = null; comments = comments.orEmpty() + c; onCount(count + 1) }
                        .onFailure { toast(it.friendly("Không gửi được bình luận.")) }
                    sending = false
                }
            }
            Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(Poko.soft).padding(start = 12.dp, end = 4.dp, top = 4.dp, bottom = 4.dp),
                verticalAlignment = Alignment.Bottom) {
                Box(Modifier.weight(1f).padding(vertical = 6.dp)) {
                    if (text.isEmpty()) Text(if (replyTo != null) "Viết câu trả lời…" else "Viết bình luận…", color = SOFT, fontSize = 14.sp)
                    androidx.compose.foundation.text.BasicTextField(text, { if (it.length <= 500) text = it }, Modifier.fillMaxWidth(), maxLines = 5,
                        textStyle = androidx.compose.ui.text.TextStyle(color = INK, fontSize = 14.sp), cursorBrush = androidx.compose.ui.graphics.SolidColor(RED))
                }
                Text("➤", color = if (canSend) RED else Color(0xFFCBD5E1), fontSize = 18.sp, modifier = Modifier.clip(CircleShape)
                    .clickable(enabled = canSend, role = androidx.compose.ui.semantics.Role.Button) { send() }.a11y("Gửi bình luận").padding(8.dp))
            }
        }
    }
}

/** 🔔 with the unread count: replies to this student's comments. Tapping one opens that comment in the feed. */
@Composable
internal fun NotificationBell(onOpen: (Pair<String, String>) -> Unit) {
    val api = LocalApi.current
    val scope = rememberCoroutineScope()
    var list by remember { mutableStateOf<List<JsonObject>>(emptyList()) }
    var unread by remember { mutableIntStateOf(0) }
    var open by remember { mutableStateOf(false) }
    val uid = LocalProfile.current.user.str("uid")
    LaunchedEffect(uid) {
        if (uid.isEmpty()) { list = emptyList(); unread = 0; return@LaunchedEffect }
        runCatching { Json.parseToJsonElement(api.get("/api/notifications")).obj() }.getOrNull()?.let { d ->
            list = d["notifications"].arr().mapNotNull { it.obj() }; unread = d.int("unread") ?: 0
        }
    }
    Box(Modifier.clip(CircleShape).clickable { open = true }.padding(8.dp)) {
        Text("🔔", fontSize = 20.sp)
        if (unread > 0) Text(if (unread > 9) "9+" else "$unread", color = Color.White, fontSize = 9.sp, fontWeight = FontWeight.Bold,
            modifier = Modifier.align(Alignment.TopEnd).offset(x = 6.dp, y = (-4).dp).clip(CircleShape).background(RED).padding(horizontal = 4.dp))
    }
    if (open) AlertDialog(onDismissRequest = { open = false }, confirmButton = {
        if (unread > 0) TextButton({ unread = 0; list = list.map { JsonObject(it + ("read" to JsonPrimitive(true))) }; scope.launch { runCatching { api.post("/api/notifications/read", "{}") } } }) { Text("Đánh dấu đã đọc") }
    }, dismissButton = { TextButton({ open = false }) { Text("Đóng") } }, title = { Text("Thông báo") }, text = {
        Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            if (list.isEmpty()) Text("Chưa có thông báo nào. Khi ai đó trả lời bình luận của bạn, thông báo sẽ hiện ở đây.", color = Poko.muted, fontSize = 13.sp)
            for (n in list) Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp))
                .background(if (n.str("read") == "true") Color.Transparent else BUBBLE).clickable {
                    open = false
                    if (n.str("read") != "true") { unread = maxOf(0, unread - 1); scope.launch { runCatching { api.post("/api/notifications/read", buildJsonObject { put("id", n.str("id")) }.toString()) } } }
                    list = list.map { if (it.str("id") == n.str("id")) JsonObject(it + ("read" to JsonPrimitive(true))) else it }
                    onOpen(n.str("annId") to n.str("commentId"))
                }.padding(10.dp)) {
                Text(buildAnnotatedString {
                    withStyle(SpanStyle(fontWeight = FontWeight.Bold)) { append(n.str("fromName")) }
                    append(" đã trả lời bình luận của bạn ở \"${n.str("annTitle")}\": ")
                    append(n.str("text").take(80))
                }, fontSize = 13.sp)
                Text(timeAgo(n.str("at").toLongOrNull() ?: 0L), color = SOFT, fontSize = 11.sp)
            }
        }
    })
}

@Suppress("unused") private fun JsonElement?.unused() = Unit

/** A post to open in the feed with its comments (from the "Thông báo mới" window); the second value is a comment id or "". */
internal val announcementFocus = mutableStateOf<Pair<String, String>?>(null)

private const val POPUP_MAX_AGE_MS = 14L * 24 * 3600_000
internal fun popupKey(a: JsonObject) = "${a.str("id")}@${a.str("popupAt")}"
/** web pickPopup: the newest popup announcement this phone has not shown, at most 14 days old. */
internal fun pickPopup(list: List<JsonObject>, seen: Set<String>, now: Long = System.currentTimeMillis()) =
    list.filter { it.str("popup") == "true" && popupKey(it) !in seen && now - (it.str("popupAt").toLongOrNull() ?: 0L) < POPUP_MAX_AGE_MS }
        .maxByOrNull { it.str("popupAt").toLongOrNull() ?: 0L }

/** web AnnouncementPopup: a new announcement shown once per phone, 1.5 s after the app opens, as a "Thư của Poko" letter. */
@Composable
internal fun AnnouncementPopup(hidden: Boolean, onComments: (String) -> Unit) {
    val api = LocalApi.current
    val context = LocalContext.current
    val prefs = remember { context.getSharedPreferences("ui", android.content.Context.MODE_PRIVATE) }
    var a by remember { mutableStateOf<JsonObject?>(null) }
    LaunchedEffect(Unit) {
        kotlinx.coroutines.delay(1500)
        val list = runCatching { Json.parseToJsonElement(api.get("/api/announcements")).obj()?.get("announcements").arr().mapNotNull { it.obj() } }.getOrNull() ?: return@LaunchedEffect
        val seen = runCatching { Json.parseToJsonElement(prefs.getString("ann_seen", "[]")!!).arr().mapNotNull { (it as? JsonPrimitive)?.content } }.getOrDefault(emptyList())
        pickPopup(list, seen.toSet())?.let { next ->
            prefs.edit().putString("ann_seen", JsonArray((seen + popupKey(next)).takeLast(200).map(::JsonPrimitive)).toString()).apply()
            a = next
        }
    }
    val post = a ?: return
    if (hidden) return
    Dialog({ a = null }, androidx.compose.ui.window.DialogProperties(usePlatformDefaultWidth = false)) { PopupLetter(post, { a = it }, { a = null }, onComments) }
}

@Composable
@OptIn(ExperimentalFoundationApi::class)
internal fun PopupLetter(post: JsonObject, onChange: (JsonObject) -> Unit, close: () -> Unit, onComments: (String) -> Unit) {
    val api = LocalApi.current
    val go = rememberGo(LocalGo.current)
    val toast = rememberToast()
    val scope = rememberCoroutineScope()
    val counts = post.counts()
    val mine = post.str("myReaction").ifEmpty { null }
    run {
        Column(Modifier.padding(16.dp).widthIn(max = 460.dp).clip(RoundedCornerShape(30.dp)).background(Color(0xFFFFF8EC)).padding(10.dp)) {
            Box(Modifier.weight(1f, fill = false)) {
                Column(Modifier.verticalScroll(rememberScrollState()).clip(RoundedCornerShape(26.dp)).background(Color.White).border(2.dp, Color(0xFF262A4F), RoundedCornerShape(26.dp))
                    .padding(horizontal = 20.dp, vertical = 16.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                    AsyncImage(BuildConfig.SITE + "/mail/poko/logo.png", "PokoNihongo", Modifier.width(104.dp))
                    Box(Modifier.padding(vertical = 8.dp).fillMaxWidth().height(2.dp).background(Color(0xFFF1E3D0)))
                    val img = post.str("imageUrl")
                    if (img.isNotEmpty()) AsyncImage(if (img.startsWith("/")) BuildConfig.SITE + img else img, null, contentScale = ContentScale.Crop,
                        modifier = Modifier.fillMaxWidth().heightIn(max = 160.dp).clip(RoundedCornerShape(16.dp)))
                    else AsyncImage(BuildConfig.SITE + "/mail/poko/${post.str("pose").takeIf { it in POSES } ?: "hero"}.png", null, Modifier.size(100.dp))
                    if (post.str("kicker").isNotEmpty()) {
                        val (bg, fg) = TONES[post.str("tone")] ?: TONES.getValue("red")
                        Text(post.str("kicker"), color = fg, fontSize = 10.sp, fontWeight = FontWeight.Black, letterSpacing = 1.5.sp,
                            modifier = Modifier.padding(top = 8.dp).clip(RoundedCornerShape(12.dp)).background(bg).padding(horizontal = 12.dp, vertical = 4.dp))
                    }
                    Text("Thông báo mới · ${timeAgo(post.str("createdAt").toLongOrNull() ?: 0L)}", color = Color(0xFF8A8FA8), fontSize = 11.sp, modifier = Modifier.padding(top = 6.dp))
                    Text(post.str("title"), color = Color(0xFF262A4F), fontSize = 21.sp, fontWeight = FontWeight.Black, textAlign = androidx.compose.ui.text.style.TextAlign.Center,
                        modifier = Modifier.padding(vertical = 8.dp))
                    Box(Modifier.fillMaxWidth()) { MailText(post.str("body"), 15) }
                    post.str("linkUrl").takeIf { it.isNotEmpty() }?.let { link ->
                        WebButton("${post.str("linkLabel").ifEmpty { "Xem ngay" }} →", Modifier.padding(top = 16.dp), bg = Color(0xFF262A4F), fg = Color.White) { close(); go(link) }
                    }
                    val total = counts.values.sum(); val comments = post.int("commentCount") ?: 0
                    if (total > 0 || comments > 0) Row(Modifier.fillMaxWidth().padding(top = 12.dp)) {
                        if (total > 0) Text(REACTIONS.filter { (counts[it.first] ?: 0) > 0 }.sortedByDescending { counts[it.first] }.take(3).joinToString("") { it.second } + " $total", color = SOFT, fontSize = 12.sp)
                        Box(Modifier.weight(1f))
                        if (comments > 0) Text("$comments bình luận", color = SOFT, fontSize = 12.sp, modifier = Modifier.clickable { close(); onComments(post.str("id")) })
                    }
                    Box(Modifier.padding(top = 4.dp).fillMaxWidth().height(2.dp).background(Color(0xFFF1E3D0)))
                    var picker by remember { mutableStateOf(false) }
                    fun react(type: String?) {
                        picker = false; val before = post
                        onChange(JsonObject(post + ("reactions" to JsonObject(applyReaction(counts, mine, type).mapValues { JsonPrimitive(it.value) })) + ("myReaction" to JsonPrimitive(type))))
                        scope.launch {
                            runCatching { api.post("/api/announcements/${Uri.encode(post.str("id"))}/react", buildJsonObject { put("type", type) }.toString()) }
                                .onFailure { onChange(before); toast(it.friendly("Không lưu được cảm xúc.")) }
                        }
                    }
                    // web ReactionButton: tap for Thích, hold (web: hover) to pick another reaction.
                    if (picker) Row(Modifier.clip(RoundedCornerShape(24.dp)).background(Color.White).border(1.dp, Color(0xFFF1E3D0), RoundedCornerShape(24.dp)).padding(4.dp)) {
                        for ((rid, emoji) in REACTIONS) Text(emoji, fontSize = 26.sp, modifier = Modifier.clip(CircleShape).clickable { react(if (rid == mine) null else rid) }.padding(6.dp))
                    }
                    Row(Modifier.fillMaxWidth()) {
                        Box(Modifier.weight(1f).clip(RoundedCornerShape(10.dp)).combinedClickable(onLongClick = { picker = !picker }) {
                            if (picker) picker = false else react(if (mine != null) null else "like")
                        }.padding(vertical = 8.dp), contentAlignment = Alignment.Center) {
                            Text(mine?.let { m -> "${REACTIONS.firstOrNull { it.first == m }?.second ?: "👍"} ${REACTION_LABEL[m] ?: "Thích"}" } ?: "👍 Thích",
                                fontSize = 14.sp, fontWeight = FontWeight.SemiBold, color = if (mine != null) RED else Color(0xFF3B3F5C))
                        }
                        Box(Modifier.weight(1f).clip(RoundedCornerShape(10.dp)).clickable { close(); onComments(post.str("id")) }.padding(vertical = 8.dp), contentAlignment = Alignment.Center) {
                            Text("💬 Bình luận", fontSize = 14.sp, fontWeight = FontWeight.SemiBold, color = Color(0xFF3B3F5C))
                        }
                    }
                }
                Box(Modifier.align(Alignment.TopEnd).padding(10.dp).size(32.dp).clip(CircleShape).background(Color(0xFF262A4F)).clickable(onClick = close).a11y("Đóng thông báo"),
                    contentAlignment = Alignment.Center) { Text("✕", color = Color.White, fontSize = 14.sp) }
            }
            Text("Học tiếng Nhật mỗi ngày 🐧", color = Color(0xFF8A8FA8), fontSize = 11.sp, textAlign = androidx.compose.ui.text.style.TextAlign.Center,
                modifier = Modifier.fillMaxWidth().padding(vertical = 8.dp))
        }
    }
}

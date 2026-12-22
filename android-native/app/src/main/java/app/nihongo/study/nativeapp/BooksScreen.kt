package app.nihongo.study.nativeapp

import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Color as AColor
import android.graphics.pdf.PdfRenderer
import android.net.Uri
import android.provider.OpenableColumns
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext

/** The books the user added: content URIs kept readable across restarts (nothing is uploaded, as on the web). */
private object Books {
    private fun prefs(c: Context) = c.getSharedPreferences("books", Context.MODE_PRIVATE)
    fun all(c: Context): List<Pair<Uri, String>> = prefs(c).all.map { Uri.parse(it.key) to (it.value as? String).orEmpty() }.sortedBy { it.second }

    fun add(c: Context, uri: Uri) {
        runCatching { c.contentResolver.takePersistableUriPermission(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION) }
        val name = c.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { if (it.moveToFirst()) it.getString(0) else null }
        prefs(c).edit().putString(uri.toString(), name ?: uri.lastPathSegment ?: "Sách").apply()
    }

    fun remove(c: Context, uri: Uri) {
        runCatching { c.contentResolver.releasePersistableUriPermission(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION) }
        prefs(c).edit().remove(uri.toString()).apply()
    }
}

@Composable
fun BooksScreen(modifier: Modifier) {
    val context = LocalContext.current
    var books by remember { mutableStateOf(Books.all(context)) }
    var open by rememberSaveable { mutableStateOf<String?>(null) }
    val pick = rememberLauncherForActivityResult(ActivityResultContracts.OpenMultipleDocuments()) { uris ->
        uris.forEach { Books.add(context, it) }; books = Books.all(context)
    }
    open?.let { uri ->
        BackHandler { open = null }
        PdfPages(Uri.parse(uri), modifier) { open = null }
        return
    }
    LazyColumn(modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        item {
            Text("Thêm file PDF sách luyện thi (Soumatome N4…). File chỉ nằm trên máy của bạn, không tải lên máy chủ; sách hiển thị nguyên bản của nhà xuất bản.",
                color = Poko.muted, fontSize = 13.sp)
            Button({ pick.launch(arrayOf("application/pdf")) }, colors = ButtonDefaults.buttonColors(containerColor = Poko.brand),
                modifier = Modifier.padding(top = 8.dp)) { Text("+ Thêm PDF") }
        }
        if (books.isEmpty()) item { Text("Chưa có sách nào.", color = Poko.muted) }
        items(books, key = { it.first.toString() }) { (uri, name) ->
            Card(onClick = { open = uri.toString() }) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text("📖 $name", fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
                    var sure by remember(uri) { mutableStateOf(false) }
                    TextButton({ if (sure) { Books.remove(context, uri); books = Books.all(context) } else sure = true }) {
                        Text(if (sure) "Xoá thật?" else "Xoá", color = Color(0xFFE11D48))
                    }
                }
            }
        }
    }
}

/** Pages drawn by Android's own PDF renderer, one bitmap per visible page at screen width. */
@Composable
private fun PdfPages(uri: Uri, modifier: Modifier, onFail: () -> Unit) {
    val context = LocalContext.current
    val widthPx = with(LocalDensity.current) { LocalConfiguration.current.screenWidthDp.dp.roundToPx() }
    val renderer = remember(uri) {
        runCatching { context.contentResolver.openFileDescriptor(uri, "r")?.let(::PdfRenderer) }.getOrNull()
    }
    val lock = remember { Mutex() }
    // Closed under the lock: closing while a page is still rendering on IO crashes the app.
    DisposableEffect(renderer) { onDispose { renderer?.let { r -> Thread { kotlinx.coroutines.runBlocking { lock.withLock { r.close() } } }.start() } } }
    if (renderer == null) {
        LaunchedEffect(Unit) { android.widget.Toast.makeText(context, "Không mở được sách (file đã bị xoá hoặc chuyển chỗ?).", android.widget.Toast.LENGTH_LONG).show(); onFail() }
        return
    }
    // Page sizes read off the main thread: a long book would otherwise freeze the screen while it opens.
    var sizes by remember(renderer) { mutableStateOf<List<Float>?>(null) }
    LaunchedEffect(renderer) {
        sizes = withContext(Dispatchers.IO) { lock.withLock { (0 until renderer.pageCount).map { i -> renderer.openPage(i).use { it.height.toFloat() / it.width } } } }
    }
    val ratios = sizes ?: return
    LazyColumn(modifier.fillMaxSize().background(Color(0xFF444444)), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        items(ratios.size) { i ->
            @Suppress("ProduceStateDoesNotAssignValue") // lint misses the assignment inside withContext
            val bitmap by produceState<Bitmap?>(null, i) {
                value = withContext(Dispatchers.IO) {
                    lock.withLock {
                        renderer.openPage(i).use { page ->
                            Bitmap.createBitmap(widthPx, (widthPx * ratios[i]).toInt().coerceAtLeast(1), Bitmap.Config.ARGB_8888).also {
                                it.eraseColor(AColor.WHITE)
                                page.render(it, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
                            }
                        }
                    }
                }
            }
            Box(Modifier.fillMaxWidth().aspectRatio(1 / ratios[i]).background(Color.White), contentAlignment = Alignment.Center) {
                bitmap?.let { Image(it.asImageBitmap(), "Trang ${i + 1}", Modifier.fillMaxSize()) } ?: Text("${i + 1}", color = Poko.muted)
            }
        }
    }
}

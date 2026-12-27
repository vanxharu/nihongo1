package app.nihongo.study.nativeapp

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.core.content.FileProvider
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import okhttp3.Request
import java.io.File
import java.io.IOException
import java.security.MessageDigest

/** The published APK, from /api/app/latest (src/server/appRelease.ts). */
internal data class AppRelease(val code: Int, val name: String, val size: Long, val sha256: String, val count: Int)

/** The release in the server's answer when it is newer than [installed], else null. */
internal fun newerRelease(json: String, installed: Int): AppRelease? {
    val r = Json.parseToJsonElement(json).obj()?.get("release").obj() ?: return null
    val code = r.int("versionCode") ?: return null
    val count = r.int("count") ?: return null
    if (code <= installed) return null
    return AppRelease(code, r.str("versionName"), (r.int("size") ?: 0).toLong(), r.str("sha256"), count)
}

/** Joins the parts from [part] into [out]; false when the result is not the published file. */
internal fun joinParts(r: AppRelease, out: File, part: (Int) -> ByteArray, onProgress: (Float) -> Unit): Boolean {
    val sha = MessageDigest.getInstance("SHA-256")
    out.outputStream().use { o ->
        for (i in 0 until r.count) { val b = part(i); o.write(b); sha.update(b); onProgress((i + 1f) / r.count) }
    }
    return sha.digest().joinToString("") { "%02x".format(it) } == r.sha256
}

/**
 * Updating inside the app: ask the site for a newer version, download it, hand it to Android's installer.
 * The download runs outside the screen, so leaving or closing the app does not cancel it, and the checked APK is kept
 * in filesDir until that version is installed: a later tap installs it without downloading again. Android blocks an
 * installer opened from the background, so [wantInstall] waits for the app to be on screen ([AppUpdateGate]).
 */
internal object AppUpdate {
    var available by mutableStateOf<AppRelease?>(null)
    var open by mutableStateOf(false)
    /** 0..1 while downloading. */
    var progress by mutableStateOf<Float?>(null)
    var error by mutableStateOf("")
    /** The downloaded, checked APK of [available], ready to install. */
    var ready by mutableStateOf<File?>(null)
    /** Open the installer as soon as the app is on screen. */
    var wantInstall by mutableStateOf(false)
    private var askedToAllow = false
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)

    private fun dir(context: Context) = File(context.filesDir, "update")
    private fun apk(context: Context, r: AppRelease) = File(dir(context), "PokoNihongo-${r.name}.apk")

    private fun bytes(path: String): ByteArray = http.newCall(Request.Builder().url(BuildConfig.SITE + path).build()).execute().use { r ->
        if (!r.isSuccessful) throw IOException("HTTP ${r.code} $path")
        r.body!!.bytes()
    }

    /** Whether the check itself worked; [available] holds the answer, [ready] its APK if already downloaded. */
    suspend fun check(context: Context): Boolean = runCatching {
        withContext(Dispatchers.IO) {
            val r = newerRelease(bytes("/api/app/latest").decodeToString(), BuildConfig.VERSION_CODE)
            val keep = r?.let { apk(context, it) }
            // Old downloads (and the cache folder earlier versions used) go once a newer one or none is published.
            if (progress == null) { dir(context).listFiles()?.forEach { if (it != keep) it.delete() }; File(context.cacheDir, "update").deleteRecursively() }
            r to keep?.takeIf { it.exists() }
        }
    }.onSuccess { (r, f) -> available = r; ready = f }.isSuccess

    fun update(context: Context) {
        if (ready != null) { wantInstall = true; return }
        if (progress != null) return
        val app = context.applicationContext
        error = ""; progress = 0f
        scope.launch {
            try {
                check(app) // the popup may have been open for hours: only the latest version can be downloaded
                val r = available ?: run { open = false; return@launch }
                ready = ready ?: withContext(Dispatchers.IO) {
                    // Named only once complete and checked, so a file with this name is always the published APK.
                    val done = apk(app, r).also { it.parentFile!!.mkdirs() }
                    val tmp = File(dir(app), "download.tmp")
                    if (!joinParts(r, tmp, { bytes("/api/app/apk/${r.code}/$it") }) { progress = it }) { tmp.delete(); throw IOException("SHA-256") }
                    if (!tmp.renameTo(done)) throw IOException("rename")
                    done
                }
                wantInstall = true; open = true
            } catch (e: CancellationException) { throw e
            } catch (e: Exception) { error = "Chưa tải được bản mới. Bạn kiểm tra mạng rồi thử lại nhé."
            } finally { progress = null }
        }
    }

    /** Called while the app is on screen: asks to allow installs from this app if needed, then opens the installer. */
    fun install(context: Context) {
        val file = ready ?: run { wantInstall = false; return }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !context.packageManager.canRequestPackageInstalls()) {
            if (askedToAllow) { // back from the setting without allowing
                askedToAllow = false; wantInstall = false
                error = "Bạn cần bật \"Cho phép từ nguồn này\" cho PokoNihongo, rồi bấm Cài đặt."
                return
            }
            askedToAllow = true // wantInstall stays: the installer opens when the app is back on screen
            if (runCatching { context.startActivity(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:${context.packageName}"))) }.isSuccess) return
        }
        askedToAllow = false; wantInstall = false; error = ""
        // Android refuses an APK signed with another key; the system installer explains that itself.
        runCatching {
            context.startActivity(Intent(Intent.ACTION_VIEW)
                .setDataAndType(FileProvider.getUriForFile(context, "${context.packageName}.update", file), "application/vnd.android.package-archive")
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK))
        }.onFailure { error = "Không mở được trình cài đặt của Android. Bạn thử lại nhé." }
    }
}

/** Checks on start and every 6 hours; a new version opens the popup once, then waits in the Menu. */
@Composable
internal fun AppUpdateGate() {
    val context = LocalContext.current
    val ui = context.getSharedPreferences("ui", Context.MODE_PRIVATE)
    LaunchedEffect(Unit) {
        while (true) {
            AppUpdate.check(context)
            AppUpdate.available?.let { if (ui.getInt("updateSeen", 0) < it.code) AppUpdate.open = true }
            delay(6 * 3_600_000L)
        }
    }
    // Each time the app comes back on screen (after the download, or from the "allow installs" setting).
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    LaunchedEffect(Unit) {
        lifecycle.repeatOnLifecycle(Lifecycle.State.RESUMED) {
            snapshotFlow { AppUpdate.wantInstall }.collect { if (it) AppUpdate.install(context) }
        }
    }
    val r = AppUpdate.available
    if (AppUpdate.open && r != null) {
        val close = { if (AppUpdate.progress == null) { ui.edit().putInt("updateSeen", r.code).apply(); AppUpdate.open = false } }
        Dialog(close) { AppUpdateCard(r, AppUpdate.progress, AppUpdate.error, close, { AppUpdate.update(context) }, ready = AppUpdate.ready != null) }
    }
}

@Composable
internal fun AppUpdateCard(r: AppRelease, progress: Float?, error: String, onLater: () -> Unit, onUpdate: () -> Unit, ready: Boolean = false) {
    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(24.dp)).background(Poko.card).border(1.dp, Poko.line, RoundedCornerShape(24.dp)).padding(24.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text("🚀 Có phiên bản mới", fontSize = 18.sp, fontWeight = FontWeight.ExtraBold, color = Poko.ink)
        Text("v${BuildConfig.VERSION_NAME} → v${r.name} · ${"%.1f".format(java.util.Locale.GERMANY, r.size / 1_000_000f)} MB", fontSize = 13.sp, color = Poko.brand, fontWeight = FontWeight.Bold)
        Text((if (ready) "Đã tải xong, bấm Cài đặt để Android hỏi bạn có muốn cập nhật không." else "Tải xong, Android sẽ hỏi bạn có muốn cập nhật không. Bạn có thể ra khỏi app trong lúc tải.") +
            " Lần đầu bạn cần cho phép PokoNihongo cài ứng dụng. Tài khoản và tiến độ học vẫn giữ nguyên.",
            fontSize = 13.sp, color = Poko.muted, lineHeight = 19.sp)
        if (error.isNotEmpty()) Text(error, fontSize = 13.sp, color = Poko.error, fontWeight = FontWeight.Bold)
        if (progress != null) {
            LinearProgressIndicator({ progress }, Modifier.fillMaxWidth().padding(top = 8.dp), color = Poko.brand, trackColor = Poko.soft)
            Text("Đang tải ${(progress * 100).toInt()}%", fontSize = 12.sp, color = Poko.muted)
        } else Row(Modifier.padding(top = 8.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            Text("Để sau", Modifier.weight(1f).clip(RoundedCornerShape(12.dp)).background(Poko.soft).border(1.dp, Poko.line, RoundedCornerShape(12.dp))
                .clickable(onClick = onLater).padding(vertical = 12.dp), color = Poko.ink, fontWeight = FontWeight.Bold, fontSize = 13.sp, textAlign = TextAlign.Center)
            Text(if (ready) "Cài đặt" else if (error.isEmpty()) "Cập nhật ngay" else "Thử lại", Modifier.weight(1f).clip(RoundedCornerShape(12.dp)).background(Poko.brand)
                .clickable(onClick = onUpdate).padding(vertical = 12.dp), color = Poko.onBrand, fontWeight = FontWeight.Bold, fontSize = 13.sp, textAlign = TextAlign.Center)
        }
    }
}

/** Foot of the Menu: the installed version, and the update (or a manual check). */
@Composable
internal fun VersionRow() {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val r = AppUpdate.available
    Row(Modifier.fillMaxWidth().padding(top = 8.dp), verticalAlignment = androidx.compose.ui.Alignment.CenterVertically) {
        Text("PokoNihongo v${BuildConfig.VERSION_NAME}", Modifier.weight(1f), color = Poko.muted, fontSize = 12.sp)
        Text(if (r != null) "Cập nhật lên v${r.name}" else "Kiểm tra cập nhật", color = Poko.brand, fontSize = 12.sp, fontWeight = FontWeight.Bold,
            modifier = Modifier.clip(RoundedCornerShape(12.dp)).clickable {
                if (r != null) AppUpdate.open = true
                else scope.launch {
                    val ok = AppUpdate.check(context)
                    if (AppUpdate.available != null) AppUpdate.open = true
                    else android.widget.Toast.makeText(context, if (ok) "Bạn đang dùng bản mới nhất." else "Chưa kiểm tra được, thử lại khi có mạng nhé.", android.widget.Toast.LENGTH_SHORT).show()
                }
            }.padding(horizontal = 12.dp, vertical = 14.dp))
    }
}

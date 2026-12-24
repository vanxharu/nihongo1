package app.nihongo.study.nativeapp

import android.content.Context
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import java.io.File
import java.io.IOException
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import java.util.concurrent.TimeUnit

/**
 * The site's /api with the signed-in user's token. Every GET is kept on disk, so screens show the last
 * data instantly (and offline) and refresh it in the background.
 */
class Api(private val context: Context, val session: Session) {
    private val dir = File(context.cacheDir, "api").apply { mkdirs() }
    private fun file(path: String) = File(dir, path.hashCode().toUInt().toString(16) + ".json")

    fun cached(path: String): String? = file(path).takeIf { it.exists() }?.readText()

    /** Whether the copy on disk is from the last few minutes: switching tabs then needs no new download. */
    fun fresh(path: String) = System.currentTimeMillis() - file(path).lastModified() < FRESH_MS

    suspend fun get(path: String): String = withContext(Dispatchers.IO) {
        val text = request("GET", path, null)
        // Written whole then renamed: two screens saving the same path can't leave a half-written file.
        val f = file(path); val tmp = File(dir, "${f.name}.${Thread.currentThread().id}")
        // The copy is a bonus: a full disk or a cleared cache folder must not lose the answer that did arrive.
        runCatching { dir.mkdirs(); tmp.writeText(text); tmp.renameTo(f) }
        text
    }

    suspend fun post(path: String, body: String): String = withContext(Dispatchers.IO) { request("POST", path, body) }

    /** PUT, PATCH or DELETE (admin screens). */
    suspend fun send(method: String, path: String, body: String? = null): String = withContext(Dispatchers.IO) { request(method, path, body) }

    private suspend fun request(method: String, path: String, body: String?): String {
        val token = runCatching { session.idToken() }.getOrNull()
        val req = Request.Builder().url(BuildConfig.SITE + path).header("Accept", "application/json")
            .apply { token?.let { header("Authorization", "Bearer $it") } }
            .method(method, body?.toRequestBody(JSON_TYPE) ?: if (method == "GET" || method == "DELETE") null else ByteArray(0).toRequestBody(JSON_TYPE))
            .build()
        http.newCall(req).execute().use { r ->
            val text = r.body?.string().orEmpty()
            // The server's own reason ("Vui lòng đăng nhập…") is worth showing; otherwise the status code.
            if (!r.isSuccessful) throw IOException(runCatching { Json.parseToJsonElement(text).obj().str("error") }.getOrNull()?.ifEmpty { null }
                ?: "HTTP ${r.code} $path")
            return text
        }
    }

    fun asset(name: String): String? = runCatching { context.assets.open(name).use { it.readBytes().decodeToString() } }.getOrNull()
}

private const val FRESH_MS = 5 * 60_000L
private val JSON_TYPE = "application/json".toMediaType()
// One client for the app: pooled connections (HTTP/2 to the site) make each call after the first faster.
internal val http = OkHttpClient.Builder().connectTimeout(15, TimeUnit.SECONDS).readTimeout(90, TimeUnit.SECONDS).build()

val LocalApi = staticCompositionLocalOf<Api> { error("Api not provided") }
val LocalSpeech = staticCompositionLocalOf<Speech> { error("Speech not provided") }
/** Opens a web path ("/tango", "/xep-hang"…) as the matching app screen (see pathTarget). */
val LocalGo = staticCompositionLocalOf<(String) -> Unit> { {} }

/**
 * Data for a screen: the bundled asset or the disk cache first (instant), then the site's latest.
 * [parse] runs off the main thread. Returns null only until the first source is read.
 */
@Composable
fun <T> rememberData(path: String?, asset: String? = null, parse: (JsonElement) -> T): T? {
    val api = LocalApi.current
    var value by remember(path, asset) { mutableStateOf<T?>(null) }
    LaunchedEffect(path, asset) {
        val local = withContext(Dispatchers.IO) { path?.let(api::cached) ?: asset?.let(api::asset) }
        if (local != null) value = withContext(Dispatchers.Default) { runCatching { parse(Json.parseToJsonElement(local)) }.getOrNull() }
        // Nothing to show yet (first open offline): keep trying while the screen is open, so it fills in once online.
        var wait = 3_000L
        while (path != null && !(value != null && api.fresh(path))) {
            val fresh = runCatching { api.get(path) }.getOrNull()
            if (fresh != null) {
                if (fresh != local) withContext(Dispatchers.Default) { runCatching { parse(Json.parseToJsonElement(fresh)) }.getOrNull() }
                    ?.let { value = it }
                break
            }
            if (value != null) break
            delay(wait); wait = minOf(wait * 2, 60_000L)
        }
    }
    return value
}

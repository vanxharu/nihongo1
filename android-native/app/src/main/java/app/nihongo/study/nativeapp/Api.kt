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
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import java.io.File
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL

/**
 * The site's /api with the signed-in user's token. Every GET is kept on disk, so screens show the last
 * data instantly (and offline) and refresh it in the background.
 */
class Api(private val context: Context, val session: Session) {
    private val dir = File(context.cacheDir, "api").apply { mkdirs() }
    private fun file(path: String) = File(dir, path.hashCode().toUInt().toString(16) + ".json")

    fun cached(path: String): String? = file(path).takeIf { it.exists() }?.readText()

    suspend fun get(path: String): String = withContext(Dispatchers.IO) {
        val text = request("GET", path, null)
        file(path).writeText(text)
        text
    }

    suspend fun post(path: String, body: String): String = withContext(Dispatchers.IO) { request("POST", path, body) }

    private suspend fun request(method: String, path: String, body: String?): String {
        val token = runCatching { session.idToken() }.getOrNull()
        val c = URL(BuildConfig.SITE + path).openConnection() as HttpURLConnection
        try {
            c.requestMethod = method
            c.connectTimeout = 15_000; c.readTimeout = 60_000
            token?.let { c.setRequestProperty("Authorization", "Bearer $it") }
            c.setRequestProperty("Accept", "application/json")
            if (body != null) {
                c.doOutput = true
                c.setRequestProperty("Content-Type", "application/json")
                c.outputStream.use { it.write(body.toByteArray()) }
            }
            val ok = c.responseCode in 200..299
            val text = (if (ok) c.inputStream else c.errorStream)?.use { it.readBytes().decodeToString() }.orEmpty()
            // The server's own reason ("Vui lòng đăng nhập…") is worth showing; otherwise the status code.
            if (!ok) throw IOException(runCatching { Json.parseToJsonElement(text).obj().str("error") }.getOrNull()?.ifEmpty { null }
                ?: "HTTP ${c.responseCode} $path")
            return text
        } finally {
            c.disconnect()
        }
    }

    fun asset(name: String): String? = runCatching { context.assets.open(name).use { it.readBytes().decodeToString() } }.getOrNull()
}

val LocalApi = staticCompositionLocalOf<Api> { error("Api not provided") }
val LocalSpeech = staticCompositionLocalOf<Speech> { error("Speech not provided") }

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
        if (path != null) runCatching { api.get(path) }.getOrNull()?.let { fresh ->
            if (fresh != local) withContext(Dispatchers.Default) { runCatching { parse(Json.parseToJsonElement(fresh)) }.getOrNull() }
                ?.let { value = it }
        }
    }
    return value
}

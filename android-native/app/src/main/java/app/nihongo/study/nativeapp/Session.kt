package app.nihongo.study.nativeapp

import android.content.Context
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder

class AuthException(message: String) : Exception(message)

private val DEAD_TOKEN = setOf("TOKEN_EXPIRED", "USER_DISABLED", "USER_NOT_FOUND", "INVALID_REFRESH_TOKEN", "INVALID_GRANT_TYPE", "MISSING_REFRESH_TOKEN")

/**
 * Sign-in with the site's accounts through Firebase Auth's REST API (no Firebase SDK: smaller APK,
 * faster start). Usernames are turned into the account email by the site, like the web login does.
 * The refresh token is kept in private SharedPreferences; ID tokens are refreshed when they expire.
 */
class Session(private val context: Context) {
    private val prefs = context.getSharedPreferences("session", Context.MODE_PRIVATE)
    /** Called after any sign-out, including one forced by a dead refresh token, so the app returns to the login screen. */
    @Volatile var onSignedOut: (() -> Unit)? = null

    val signedIn: Boolean get() = prefs.getString("refresh", null) != null
    val displayName: String get() = prefs.getString("name", null).orEmpty()
    /** The Google account photo (web accountAvatar): only known after a Google sign-in. */
    val photoUrl: String get() = prefs.getString("photo", null).orEmpty()

    suspend fun signIn(identifier: String, password: String) = withContext(Dispatchers.IO) {
        val id = identifier.trim()
        if (id.isEmpty() || password.isEmpty()) throw AuthException("Vui lòng nhập tên đăng nhập hoặc email và mật khẩu.")
        val email = if ('@' in id) id.lowercase() else {
            val r = post("${BuildConfig.SITE}/api/auth/resolve-identifier",
                buildJsonObject { put("identifier", id); put("password", password) }.toString(), json = true)
            r["email"]?.jsonPrimitive?.content ?: throw AuthException(if (r.status == 401) WRONG else error(r) ?: "Sai tên đăng nhập hoặc mật khẩu.")
        }
        val r = post("https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${BuildConfig.FIREBASE_KEY}",
            buildJsonObject { put("email", email); put("password", password); put("returnSecureToken", true) }.toString(), json = true)
        // Web AuthModal explain(): the Firebase codes it names get its words; the rest stay in Vietnamese (the web shows Firebase's English text).
        val token = r["idToken"]?.jsonPrimitive?.content ?: throw AuthException(when (firebaseCode(r)) {
            "EMAIL_NOT_FOUND" -> "Tài khoản không tồn tại. Vui lòng kiểm tra lại tên đăng nhập hoặc email."
            "INVALID_EMAIL" -> "Địa chỉ email hoặc tên đăng nhập không hợp lệ."
            "TOO_MANY_ATTEMPTS_TRY_LATER" -> "Thử quá nhiều lần. Đợi một lát rồi thử lại."
            "USER_DISABLED" -> "Tài khoản này đã bị khóa."
            else -> WRONG
        })
        save(token, r["refreshToken"]!!.jsonPrimitive.content, r["expiresIn"]?.jsonPrimitive?.content)
        LocalStudy.restore(context, uidOf(token))
        prefs.edit().putString("name", r["displayName"]?.jsonPrimitive?.content?.ifEmpty { null } ?: email.substringBefore('@')).apply()
        reportLogin(token)
    }

    /** Signs in with a Google ID token from the account picker: the same Firebase account as "Đăng nhập bằng Google" on the web. */
    suspend fun signInWithGoogle(googleIdToken: String) = withContext(Dispatchers.IO) {
        val r = post("https://identitytoolkit.googleapis.com/v1/accounts:signInWithIdp?key=${BuildConfig.FIREBASE_KEY}",
            buildJsonObject {
                put("postBody", "id_token=" + URLEncoder.encode(googleIdToken, "UTF-8") + "&providerId=google.com")
                put("requestUri", BuildConfig.SITE); put("returnSecureToken", true)
            }.toString(), json = true)
        val token = r["idToken"]?.jsonPrimitive?.content ?: throw AuthException("Không đăng nhập được bằng Google. Thử lại hoặc dùng mật khẩu.")
        save(token, r["refreshToken"]!!.jsonPrimitive.content, r["expiresIn"]?.jsonPrimitive?.content)
        LocalStudy.restore(context, uidOf(token))
        val email = r["email"]?.jsonPrimitive?.content.orEmpty()
        val name = r["displayName"]?.jsonPrimitive?.content?.ifEmpty { null } ?: email.substringBefore('@')
        prefs.edit().putString("photo", r["photoUrl"]?.jsonPrimitive?.content).putString("name", name)
            .apply { if (r["isNewUser"]?.jsonPrimitive?.content == "true") putString("welcomeNew", name) }.apply()
        reportLogin(token)
    }

    /** Creates an account like the web's sign-up: Firebase account, display name, then the username on the site's profile. */
    suspend fun register(username: String, displayName: String, email: String, password: String) = withContext(Dispatchers.IO) {
        val user = username.trim().lowercase().replace(Regex("[^a-z0-9_]"), "")
        val mail = email.trim()
        when {
            user.length < 3 -> throw AuthException("Tên đăng nhập cần ít nhất 3 ký tự (a-z, 0-9, _).")
            !Regex("^[^@\\s]+@[^@\\s]+\\.[^@\\s]{2,}$").matches(mail) -> throw AuthException("Đây chưa phải email · vd: ten@example.com")
            password.length < 6 -> throw AuthException("Mật khẩu cần ít nhất 6 ký tự.")
        }
        val key = BuildConfig.FIREBASE_KEY
        val r = post("https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=$key",
            buildJsonObject { put("email", mail); put("password", password); put("returnSecureToken", true) }.toString(), json = true)
        val token = r["idToken"]?.jsonPrimitive?.content ?: throw AuthException(when (firebaseCode(r)) {
            "EMAIL_EXISTS" -> "Email này đã được sử dụng bởi một tài khoản khác."
            "INVALID_EMAIL" -> "Địa chỉ email hoặc tên đăng nhập không hợp lệ."
            "WEAK_PASSWORD" -> "Mật khẩu cần ít nhất 6 ký tự."
            "TOO_MANY_ATTEMPTS_TRY_LATER" -> "Thử quá nhiều lần. Đợi một lát rồi thử lại."
            else -> "Không tạo được tài khoản. Thử lại sau."
        })
        val name = displayName.trim().ifEmpty { user }
        val u = post("https://identitytoolkit.googleapis.com/v1/accounts:update?key=$key",
            buildJsonObject { put("idToken", token); put("displayName", name); put("returnSecureToken", true) }.toString(), json = true)
        save(u["idToken"]?.jsonPrimitive?.content ?: token, u["refreshToken"]?.jsonPrimitive?.content ?: r["refreshToken"]!!.jsonPrimitive.content,
            u["expiresIn"]?.jsonPrimitive?.content ?: r["expiresIn"]?.jsonPrimitive?.content)
        LocalStudy.restore(context, uidOf(token))
        prefs.edit().putString("name", name).putString("welcomeNew", name).apply()
        // Like the web, a taken username does not undo the account: the student still signs in with the email.
        site("/api/user/profile", token, buildJsonObject { put("name", name); put("username", user) }.toString())
        reportLogin(token)
    }

    /** The name of an account created on this phone, once (web: the welcome screen of a new account), else null. */
    fun takeNewAccount(): String? = prefs.getString("welcomeNew", null)?.also { prefs.edit().remove("welcomeNew").apply() }

    // Like the web: welcome mail on the first sign-in, warning on a new device. Never blocks signing in.
    private fun reportLogin(token: String) = site("/api/user/login-event", token, "{}")

    private fun site(path: String, token: String, body: String) = runCatching {
        val c = URL(BuildConfig.SITE + path).openConnection() as HttpURLConnection
        try {
            c.requestMethod = "POST"; c.connectTimeout = 10_000; c.readTimeout = 10_000
            c.setRequestProperty("Authorization", "Bearer $token"); c.setRequestProperty("Content-Type", "application/json")
            c.doOutput = true; c.outputStream.use { it.write(body.toByteArray()) }; c.responseCode
        } finally { c.disconnect() }
    }

    /** Closes the account: its study data on this phone is set aside for its next sign-in, so another account starts clean. */
    fun signOut() {
        LocalStudy.park(context, uidOf(prefs.getString("token", null)))
        prefs.edit().clear().apply()
        java.io.File(context.cacheDir, "api").deleteRecursively()
        onSignedOut?.invoke()
    }

    /** Checks the current password (like the web's reauthenticate), then sets the new one and keeps the new tokens. */
    suspend fun changePassword(email: String, old: String, new: String) = withContext(Dispatchers.IO) {
        if (new.length < 6) throw AuthException("Mật khẩu mới cần ít nhất 6 ký tự.")
        val key = BuildConfig.FIREBASE_KEY
        val r = post("https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=$key",
            buildJsonObject { put("email", email); put("password", old); put("returnSecureToken", true) }.toString(), json = true)
        val token = r["idToken"]?.jsonPrimitive?.content ?: throw AuthException("Mật khẩu hiện tại không đúng.")
        val u = post("https://identitytoolkit.googleapis.com/v1/accounts:update?key=$key",
            buildJsonObject { put("idToken", token); put("password", new); put("returnSecureToken", true) }.toString(), json = true)
        val fresh = u["idToken"]?.jsonPrimitive?.content ?: throw AuthException("Không đổi được mật khẩu, thử lại sau.")
        save(fresh, u["refreshToken"]!!.jsonPrimitive.content, u["expiresIn"]?.jsonPrimitive?.content)
    }

    /** web AccountSecurity hasPassword: whether the account can sign in with a password (a Google-only account cannot change one).
     *  null when it can't be told (no network). */
    suspend fun hasPassword(): Boolean? = runCatching {
        val r = withContext(Dispatchers.IO) { post("https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${BuildConfig.FIREBASE_KEY}",
            buildJsonObject { put("idToken", idToken()) }.toString(), json = true) }
        val user = (r["users"] as? kotlinx.serialization.json.JsonArray)?.firstOrNull() as? JsonObject ?: return@runCatching null
        (user["providerUserInfo"] as? kotlinx.serialization.json.JsonArray).orEmpty()
            .any { (it as? JsonObject)?.get("providerId")?.jsonPrimitive?.content == "password" }
    }.getOrNull()

    /** A valid ID token for `Authorization: Bearer`, refreshed when it is about to expire. */
    suspend fun idToken(): String = withContext(Dispatchers.IO) { refreshLock.withLock {
        val refresh = prefs.getString("refresh", null) ?: throw AuthException("Chưa đăng nhập.")
        val token = prefs.getString("token", null)
        if (token != null && System.currentTimeMillis() < prefs.getLong("expires", 0)) return@withContext token
        val r = post("https://securetoken.googleapis.com/v1/token?key=${BuildConfig.FIREBASE_KEY}",
            "grant_type=refresh_token&refresh_token=" + URLEncoder.encode(refresh, "UTF-8"), json = false)
        val fresh = r["id_token"]?.jsonPrimitive?.content ?: run {
            // Sign out only when Google says the refresh token is dead; a 5xx or rate limit must not log the student out.
            val code = (r["error"] as? JsonObject)?.get("message")?.jsonPrimitive?.content.orEmpty()
            if (code in DEAD_TOKEN) { signOut(); throw AuthException("Phiên đăng nhập đã hết hạn.") }
            throw AuthException("Không kết nối được. Kiểm tra mạng rồi thử lại.")
        }
        save(fresh, r["refresh_token"]?.jsonPrimitive?.content ?: refresh, r["expires_in"]?.jsonPrimitive?.content)
        fresh
    } }

    // One refresh at a time: screens start several API calls at once when the token has just expired.
    private val refreshLock = Mutex()

    private fun save(token: String, refresh: String, expiresIn: String?) {
        val ttl = (expiresIn?.toLongOrNull() ?: 3600L) - 300 // refresh 5 minutes early
        prefs.edit().putString("token", token).putString("refresh", refresh)
            .putLong("expires", System.currentTimeMillis() + ttl * 1000).apply()
    }

    private fun uidOf(token: String?): String = token?.split('.')?.getOrNull(1)?.let {
        runCatching { Json.parseToJsonElement(String(android.util.Base64.decode(it, android.util.Base64.URL_SAFE))).jsonObject["user_id"]?.jsonPrimitive?.content }.getOrNull()
    }.orEmpty()

    private val WRONG = "Sai thông tin đăng nhập hoặc mật khẩu. Vui lòng kiểm tra lại."
    private val JsonObject.status get() = this["_status"]?.jsonPrimitive?.content?.toIntOrNull()
    private fun firebaseCode(o: JsonObject) = (o["error"] as? JsonObject)?.get("message")?.jsonPrimitive?.content.orEmpty().substringBefore(' ')

    private fun error(o: JsonObject): String? = o["error"]?.let { e ->
        runCatching { e.jsonPrimitive.content }.getOrNull()
    }

    private fun post(url: String, body: String, json: Boolean): JsonObject {
        val c = URL(url).openConnection() as HttpURLConnection
        try {
            c.requestMethod = "POST"
            c.connectTimeout = 15_000; c.readTimeout = 20_000
            c.doOutput = true
            c.setRequestProperty("Content-Type", if (json) "application/json" else "application/x-www-form-urlencoded")
            // The site's web key only accepts requests from the site.
            c.setRequestProperty("Origin", BuildConfig.SITE)
            c.setRequestProperty("Referer", BuildConfig.SITE + "/")
            c.outputStream.use { it.write(body.toByteArray()) }
            val stream = if (c.responseCode in 200..299) c.inputStream else c.errorStream
            val text = stream?.use { it.readBytes().decodeToString() }.orEmpty()
            val o = runCatching { Json.parseToJsonElement(text).jsonObject }.getOrDefault(JsonObject(emptyMap()))
            return JsonObject(o + ("_status" to kotlinx.serialization.json.JsonPrimitive(c.responseCode)))
        } catch (e: IOException) {
            throw AuthException("Không kết nối được. Kiểm tra mạng rồi thử lại.")
        } finally {
            c.disconnect()
        }
    }
}

package app.nihongo.study.nativeapp

import android.content.Context
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.double
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale
import java.util.TimeZone

/**
 * The account's study profile, shared with the web: XP, streak, study days and the per-word / per-grammar
 * status maps. Read from /api/user/sync, saved with /api/user/profile (only the changed fields; the server
 * ignores the rest). Changes are applied locally first and sent shortly after, batched.
 */
class Profile(context: Context, private val api: Api) {
    private val prefs = context.getSharedPreferences("profile", Context.MODE_PRIVATE)
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    // Unsent changes survive the app being closed or offline; otherwise the next refresh would overwrite them with the server copy.
    private var pendingXp = prefs.getInt("pendingXp", 0)
    private val dirty = prefs.getStringSet("dirty", emptySet())!!.toMutableSet()
    private var saveJob: Job? = null

    /** False until this account's profile has been read once (saved copy or server): VIP screens wait instead of showing "VIP only". */
    var loaded by mutableStateOf(prefs.contains("user"))
        private set

    var user by mutableStateOf(prefs.getString("user", null)?.let { runCatching { Json.parseToJsonElement(it) as JsonObject }.getOrNull() } ?: JsonObject(emptyMap()))
        private set

    val xp get() = user.int("xp") ?: 0
    val streak get() = user.int("streak") ?: 0
    val coins get() = user.int("coins") ?: 0
    val name get() = user.str("name")

    /** Same rule as the web's hasVipAccess: admin, or isVip and not past vipUntil (no date = forever). */
    val vip get() = user.str("role") == "admin" || user.str("isVip") == "true" &&
        user.str("vipUntil").let { it.isEmpty() || (Srs.parseIso(it) ?: 0L) > System.currentTimeMillis() }

    /** EXP for a study activity at most once per (VN) day, like the web's handleStudyXp. Returns whether it was given. */
    fun earnOnce(activity: String, amount: Int): Boolean {
        val key = "rewards_${vnDate()}"
        val claimed = prefs.getStringSet(key, emptySet())!!
        if (activity in claimed) return false
        prefs.edit().apply { prefs.all.keys.filter { it.startsWith("rewards_") && it != key }.forEach(::remove) }
            .putStringSet(key, claimed + activity).apply()
        earnXp(amount)
        return true
    }

    /** Free users get FREE_PER_DAY AI uses per feature per (VN) day, counted on this device like the web. */
    fun freeLocked(feature: String) = !vip && freeUsed(feature) >= FREE_PER_DAY
    fun useFree(feature: String) { if (!vip) prefs.edit().putString("free_$feature", "${vnDate()}:${freeUsed(feature) + 1}").apply() }
    private fun freeUsed(feature: String) = prefs.getString("free_$feature", null)?.split(":")
        ?.takeIf { it.size == 2 && it[0] == vnDate() }?.get(1)?.toIntOrNull() ?: 0

    /** Status maps may be stored as JSON text by the server. */
    fun map(key: String): JsonObject = when (val v = user[key]) {
        is JsonObject -> v
        is JsonPrimitive -> runCatching { Json.parseToJsonElement(v.content) as JsonObject }.getOrNull() ?: JsonObject(emptyMap())
        else -> JsonObject(emptyMap())
    }

    fun list(key: String): List<JsonElement> = when (val v = user[key]) {
        is JsonArray -> v
        is JsonPrimitive -> runCatching { Json.parseToJsonElement(v.content) as JsonArray }.getOrNull().orEmpty()
        else -> emptyList()
    }

    /** Stops pending saves when the account is closed, so nothing is sent with the next account's sign-in. */
    fun close() = scope.cancel()

    fun refresh() = scope.launch {
        if (dirty.isNotEmpty() || pendingXp > 0) startSave()
        runCatching { api.post("/api/user/sync", "{}") }.getOrNull()?.let { text ->
            (runCatching { Json.parseToJsonElement(text) }.getOrNull() as? JsonObject)?.get("user")?.obj()?.let { if (dirty.isEmpty()) set(it) }
        }
    }

    /** After /api/user/shop/buy: take the server's wallet fields, keeping EXP earned here and not sent yet. */
    fun applyWallet(server: JsonObject) {
        val keep = listOf("coins", "hints", "streakFreezes", "ownedItems", "equipped").mapNotNull { k -> server[k]?.let { k to it } }
        val xp = (server.int("xp") ?: (user.int("xp") ?: 0) - pendingXp) + pendingXp
        set(JsonObject(user + keep + ("xp" to JsonPrimitive(xp))))
    }

    private fun set(u: JsonObject) {
        user = u; loaded = true
        prefs.edit().putString("user", u.toString()).apply()
    }

    /** Replaces one entry of a status map (vocabStatus, grammarStatus, kanjiStatus); null removes it. */
    fun setStatus(mapKey: String, id: String, value: JsonElement?) {
        val m = map(mapKey).toMutableMap()
        if (value == null) m.remove(id) else m[id] = value
        set(JsonObject(user + (mapKey to JsonObject(m))))
        dirty += mapKey
        scheduleSave()
    }

    /** Replaces a whole profile field the server accepts (e.g. dailyTestResults). */
    fun setField(key: String, value: JsonElement) {
        set(JsonObject(user + (key to value)))
        dirty += key
        scheduleSave()
    }

    /** EXP for study: counted locally and sent as xpGain, with today added to the study days. */
    fun earnXp(amount: Int) {
        if (amount <= 0) return
        pendingXp += amount
        val days = list("studyDays").mapNotNull { (it as? JsonPrimitive)?.content }
        val today = vnDate()
        val newDays = if (today in days) days else days + today
        set(JsonObject(user + ("xp" to JsonPrimitive(xp + amount)) + ("studyDays" to JsonArray(newDays.map(::JsonPrimitive)))))
        dirty += "studyDays"
        scheduleSave()
    }

    private fun scheduleSave() {
        prefs.edit().putStringSet("dirty", dirty.toSet()).putInt("pendingXp", pendingXp).apply()
        // Only the wait is restarted: cancelling a save already sent would count its xpGain twice on the retry.
        saveJob?.cancel()
        saveJob = scope.launch { delay(1500); startSave() }
    }

    private fun startSave() { scope.launch { saveLock.withLock { save() } } }
    private val saveLock = Mutex()

    private suspend fun save() {
        val keys = dirty.toList(); val gain = pendingXp; val sent = user
        if (keys.isEmpty() && gain == 0) return
        val body = JsonObject(keys.associateWith { sent[it] ?: JsonObject(emptyMap()) } + if (gain > 0) mapOf("xpGain" to JsonPrimitive(gain)) else emptyMap())
        val ok = try { api.post("/api/user/profile", body.toString()) } catch (e: java.io.IOException) { null }
        if (ok != null) {
            // A field changed again while this was on the way stays unsent.
            dirty.removeAll(keys.filter { user[it] == sent[it] }.toSet()); pendingXp -= gain
            prefs.edit().putStringSet("dirty", dirty.toSet()).putInt("pendingXp", pendingXp).apply()
            // A reply that isn't JSON (proxy page, maintenance) must not crash the app: the save itself went through.
            (runCatching { Json.parseToJsonElement(ok) }.getOrNull() as? JsonObject)?.get("user")?.obj()?.let { server ->
                // XP, Yên and hints always come from the server; unsent local changes stay.
                set(JsonObject(user + listOfNotNull("xp", "coins", "hints", "streak").mapNotNull { k -> server[k]?.let { k to it } }))
            }
        } else {
            delay(30_000); if (dirty.isNotEmpty() || pendingXp > 0) save() // offline: retry
        }
    }

    companion object {
        const val FREE_PER_DAY = 10
        fun vnDate(date: Date = Date()): String = SimpleDateFormat("yyyy-MM-dd", Locale.US)
            .apply { timeZone = TimeZone.getTimeZone("Asia/Ho_Chi_Minh") }.format(date)
    }
}

val LocalProfile = staticCompositionLocalOf<Profile> { error("Profile not provided") }

/** SM-2 as in the web (src/utils/srs.ts): a wrong answer comes back tomorrow; right answers widen only when due. */
object Srs {
    fun review(current: JsonObject?, correct: Boolean, now: Long = System.currentTimeMillis()): JsonObject =
        if (!correct) calc(current, 2) else if (current != null && !isDue(current, now)) current else calc(current, 5)

    fun isDue(s: JsonObject?, now: Long = System.currentTimeMillis()): Boolean =
        s.str("nextReviewDate").let { it.isNotEmpty() && (parseIso(it) ?: Long.MAX_VALUE) <= now }

    private fun calc(cur: JsonObject?, q: Int): JsonObject {
        var interval = cur?.get("interval")?.let { runCatching { it.jsonPrimitive.int }.getOrNull() } ?: 0
        var ease = cur?.get("easeFactor")?.let { runCatching { it.jsonPrimitive.double }.getOrNull() } ?: 2.5
        var reps = cur?.get("repetitions")?.let { runCatching { it.jsonPrimitive.int }.getOrNull() } ?: 0
        if (q < 3) { reps = 0; interval = 1 } else {
            interval = when (reps) { 0 -> 1; 1 -> 6; else -> Math.round(interval * ease).toInt() }
            reps += 1
        }
        ease = maxOf(1.3, ease + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)))
        val next = Calendar.getInstance().apply {
            add(Calendar.DAY_OF_YEAR, interval); set(Calendar.HOUR_OF_DAY, 0); set(Calendar.MINUTE, 0)
            set(Calendar.SECOND, 0); set(Calendar.MILLISECOND, 0)
        }
        return JsonObject((cur ?: JsonObject(emptyMap())) + buildJsonObject {
            put("interval", interval); put("easeFactor", ease); put("repetitions", reps)
            put("nextReviewDate", iso(next.time))
        })
    }

    fun now(): String = iso(Date())
    fun iso(d: Date) = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US).apply { timeZone = TimeZone.getTimeZone("UTC") }.format(d)
    /** Like JS new Date(iso): with or without milliseconds, "Z" or an offset, or a bare date (UTC). */
    fun parseIso(s: String): Long? = listOf("yyyy-MM-dd'T'HH:mm:ss.SSSXXX", "yyyy-MM-dd'T'HH:mm:ssXXX", "yyyy-MM-dd'T'HH:mmXXX", "yyyy-MM-dd").firstNotNullOfOrNull { f ->
        runCatching { SimpleDateFormat(f, Locale.US).apply { timeZone = TimeZone.getTimeZone("UTC"); isLenient = false }
            .parse(s.trim(), java.text.ParsePosition(0))?.takeIf { f.length > 10 || s.trim().length == 10 }?.time }.getOrNull()
    }
}

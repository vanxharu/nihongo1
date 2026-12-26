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

    /** True once the server's copy has been read in this run (the saved copy can be days old). */
    var synced by mutableStateOf(false)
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
        if (activity in claimed || claimed.size >= 400) return false // web caps a day at 400 rewarded activities
        prefs.edit().apply { prefs.all.keys.filter { it.startsWith("rewards_") && it != key }.forEach(::remove) }
            .putStringSet(key, claimed + activity).apply()
        earnXp(amount)
        return true
    }

    private var inRow = 0
    /** Web rewardAnswer: a right quiz answer earns answerXp (by level, combo every 5 in a row) once a day, shown as "+EXP". */
    fun rewardAnswer(key: String, correct: Boolean) {
        if (!correct) { inRow = 0; return }
        inRow++
        val amount = answerXp(playerLevel(xp), inRow)
        if (earnOnce("answer:$key", amount)) rewards.tryEmit(Reward.Burst(earnedXp(amount, streak), amount > answerXp(playerLevel(xp), 1)))
        else rewards.tryEmit(Reward.Burst(0, false, "Câu này đã tính EXP hôm nay"))
    }

    /** Celebrations the app shows over every screen (web RewardBurst, StreakCelebration, LevelUpCelebration, 50 EXP goal). */
    val rewards = kotlinx.coroutines.flow.MutableSharedFlow<Reward>(extraBufferCapacity = 8)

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
        // Under the save lock: an answer read before a save but arriving after it would put the old words back.
        saveLock.withLock {
            save(retry = false) // waiting here for a refused save would keep this profile from ever being read
            runCatching { api.post("/api/user/sync", "{}") }.getOrNull()?.let { text ->
                (runCatching { Json.parseToJsonElement(text) }.getOrNull() as? JsonObject)?.get("user")?.obj()?.let { if (dirty.isEmpty()) set(it); synced = true }
            }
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
        // Web handleEarnXp: the streak multiplier applies to every study EXP.
        val total = earnedXp(amount, streak)
        pendingXp += total
        val days = list("studyDays").mapNotNull { (it as? JsonPrimitive)?.content }
        val today = vnDate()
        val newDays = if (today in days) days else days + today
        val oldXp = xp; val oldStreak = streak
        val newStreak = computeStreak(newDays.toSet(), today)
        // streak is the server's to compute from studyDays; set here only so the screen shows it at once.
        set(JsonObject(user + ("xp" to JsonPrimitive(oldXp + total)) + ("studyDays" to JsonArray(newDays.map(::JsonPrimitive))) + ("streak" to JsonPrimitive(newStreak))))
        dirty += "studyDays"
        scheduleSave()
        val todayKey = "todayXp_$today"
        val todayXp = prefs.getInt(todayKey, 0) + total
        val goal = todayXp >= 50 && !prefs.getBoolean("goal_$today", false)
        prefs.edit().apply { prefs.all.keys.filter { (it.startsWith("todayXp_") || it.startsWith("goal_")) && !it.endsWith(today) }.forEach(::remove) }
            .putInt(todayKey, todayXp).apply { if (goal) putBoolean("goal_$today", true) }.apply()
        if (goal) rewards.tryEmit(Reward.Goal)
        if (newStreak > oldStreak) rewards.tryEmit(Reward.StreakUp(newStreak))
        val from = playerLevel(oldXp); val to = playerLevel(oldXp + total)
        // Celebrate only above the best level reached (EXP can drop after buying hints).
        val best = maxOf(prefs.getInt("bestLevel", 0), from)
        if (to > best) {
            prefs.edit().putInt("bestLevel", to).apply()
            rewards.tryEmit(Reward.LevelUp(from, to, (from + 1..to).sumOf { 20 * it }))
        }
    }

    private fun scheduleSave() {
        prefs.edit().putStringSet("dirty", dirty.toSet()).putInt("pendingXp", pendingXp).apply()
        // Only the wait is restarted: cancelling a save already sent would count its xpGain twice on the retry.
        saveJob?.cancel()
        saveJob = scope.launch { delay(1500); startSave() }
    }

    private fun startSave() { scope.launch { saveLock.withLock { save() } } }
    private val saveLock = Mutex()

    private suspend fun save(retry: Boolean = true) {
        val keys = dirty.toList(); val gain = pendingXp; val sent = user
        if (keys.isEmpty() && gain == 0) return
        // EXP goes out under an id kept until the site answers: sent again after a lost reply, it is not added twice.
        val saves = xpSaves(prefs.getString("xpSaves", null), gain) { java.util.UUID.randomUUID().toString() }
        prefs.edit().putString("xpSaves", saves.toString()).apply()
        val body = JsonObject(keys.associateWith { sent[it] ?: JsonObject(emptyMap()) } +
            if (gain > 0) mapOf("xpGain" to JsonPrimitive(gain), "saves" to saves) else emptyMap())
        val ok = try { api.post("/api/user/profile", body.toString()) } catch (e: java.io.IOException) { null }
        if (ok != null) {
            // A field changed again while this was on the way stays unsent.
            dirty.removeAll(keys.filter { user[it] == sent[it] }.toSet()); pendingXp -= gain
            prefs.edit().putStringSet("dirty", dirty.toSet()).putInt("pendingXp", pendingXp).remove("xpSaves").apply()
            // A reply that isn't JSON (proxy page, maintenance) must not crash the app: the save itself went through.
            (runCatching { Json.parseToJsonElement(ok) }.getOrNull() as? JsonObject)?.get("user")?.obj()?.let { server ->
                // XP, Yên and hints always come from the server; unsent local changes stay.
                set(JsonObject(user + listOfNotNull("xp", "coins", "hints", "streak").mapNotNull { k -> server[k]?.let { k to it } }))
            }
        } else if (!retry) scheduleSave() else {
            delay(30_000); if (dirty.isNotEmpty() || pendingXp > 0) save() // offline: retry
        }
    }

    companion object {
        const val FREE_PER_DAY = 10
        /** Web getStreakBonusInfo + calculateEarnedXp. */
        fun earnedXp(base: Int, streak: Int): Int {
            val m = when { streak >= 30 -> 1.5; streak >= 14 -> 1.4; streak >= 7 -> 1.25; streak >= 3 -> 1.1; else -> 1.0 }
            return Math.round(maxOf(1, base) * m).toInt()
        }
        /** Web answerXp: 10 EXP, +2 every 5 levels up to 20, +5 on every 5th right answer in a row. */
        fun answerXp(level: Int, inRow: Int = 1) = minOf(20, 10 + 2 * (maxOf(0, level - 1) / 5)) + if (inRow > 0 && inRow % 5 == 0) 5 else 0
        /** Web computeStreak: days in a row ending today (or yesterday when today has nothing yet). */
        fun computeStreak(days: Set<String>, today: String): Int {
            var d = epochDay(today).let { if (today in days) it else it - 1 }
            var n = 0
            while (fromEpochDay(d) in days) { n++; d-- }
            return n
        }
        // java.time needs API 26 (minSdk is 24): yyyy-MM-dd ⇄ days since 1970-01-01, in UTC so no DST shifts.
        private fun utcDay() = SimpleDateFormat("yyyy-MM-dd", Locale.US).apply { timeZone = TimeZone.getTimeZone("UTC") }
        fun epochDay(ymd: String): Long = utcDay().parse(ymd)!!.time / 86_400_000L
        fun fromEpochDay(n: Long): String = utcDay().format(Date(n * 86_400_000L))
        /** Monday = 0 … Sunday = 6 (1970-01-01 was a Thursday). */
        fun mondayIndex(ymd: String): Int = (((epochDay(ymd) + 3) % 7 + 7) % 7).toInt()
        fun vnDate(date: Date = Date()): String = SimpleDateFormat("yyyy-MM-dd", Locale.US)
            .apply { timeZone = TimeZone.getTimeZone("Asia/Ho_Chi_Minh") }.format(date)
    }
}

sealed interface Reward {
    /** Every card of a lesson done (web 'nihongo:lesson-done'). */
    data class LessonDone(val name: String, val cards: Int, val right: Int, val wrong: Int, val best: Int, val seconds: Int, val xp: Int) : Reward
    data class Burst(val xp: Int, val combo: Boolean, val note: String? = null) : Reward
    data class StreakUp(val streak: Int) : Reward
    data class LevelUp(val from: Int, val to: Int, val bonus: Int) : Reward
    data object Goal : Reward
}

val LocalProfile = staticCompositionLocalOf<Profile> { error("Profile not provided") }

/** Ids for the EXP waiting to be saved: those already sent once keep theirs, EXP earned since gets a new one. */
internal fun xpSaves(stored: String?, gain: Int, newId: () -> String): JsonArray {
    val old = runCatching { Json.parseToJsonElement(stored!!) as JsonArray }.getOrNull().orEmpty().mapNotNull { it.obj() }
    val more = gain - old.sumOf { it.int("xpGain") ?: 0 }
    return JsonArray(if (more > 0) old + JsonObject(mapOf("id" to JsonPrimitive(newId()), "xpGain" to JsonPrimitive(more))) else old)
}

/** Evening reminder (from 17:00, VN) for a streak that ends tonight; null when today is studied, there is no streak, or it is early. */
internal fun streakReminder(userJson: String?, today: String, hour: Int): String? {
    if (hour < 17 || userJson == null) return null
    val days = (runCatching { Json.parseToJsonElement(userJson) }.getOrNull().obj()?.get("studyDays")).arr().mapNotNull { (it as? JsonPrimitive)?.content }.toSet()
    val streak = Profile.computeStreak(days, today)
    return if (today in days || streak == 0) null else "🔥 Học hôm nay để giữ chuỗi $streak ngày"
}

/** SM-2 as in the web (src/utils/srs.ts): a wrong answer comes back tomorrow; right answers widen only when due. */
object Srs {
    fun review(current: JsonObject?, correct: Boolean, now: Long = System.currentTimeMillis()): JsonObject =
        if (!correct) calc(current, 2) else if (current != null && !isDue(current, now)) current else calc(current, 5)

    /** Web hardWords: words failed more than known (ease 2.0 or less), hardest first, at most 30. */
    fun hard(words: List<Word>, status: JsonObject): List<Word> =
        words.map { w -> w to ((status[w.id] as? JsonObject)?.str("easeFactor")?.toDoubleOrNull() ?: 2.5) }.filter { it.second <= 2.0 }.sortedBy { it.second }.take(30).map { it.first }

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

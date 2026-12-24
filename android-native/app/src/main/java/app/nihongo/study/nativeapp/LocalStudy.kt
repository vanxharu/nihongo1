package app.nihongo.study.nativeapp

import android.content.Context
import android.content.SharedPreferences

/**
 * Study data kept only on this phone (chats, exam tries, notebooks' folders, unsent progress…) belongs to one account.
 * Like the web's stopCloudLearning, signing out moves it aside under the account's id and signing in brings it back.
 */
internal object LocalStudy {
    private val FILES = listOf("profile", "chat", "daily_review", "dictation", "dictionary", "exam", "games", "n4paper", "notebooks",
        "books", "reading", "shadowing", "translate", "video-learning")

    /** Without an id (unreadable token) the data is dropped: it must never show up in another account. */
    fun park(context: Context, uid: String) {
        val profile = context.getSharedPreferences("profile", Context.MODE_PRIVATE)
        if (profile.all.isNotEmpty()) profile.edit().putLong("parkedAt", System.currentTimeMillis()).apply()
        FILES.forEach { move(context, it, if (uid.isEmpty()) null else "$it@$uid") }
    }
    fun restore(context: Context, uid: String) {
        // A screen may have written once more while the last account was closing.
        FILES.forEach { context.getSharedPreferences(it, Context.MODE_PRIVATE).edit().clear().apply() }
        if (uid.isEmpty()) return
        FILES.forEach { move(context, "$it@$uid", it) }
        // The site stores word lists whole: unsent ones from long ago would overwrite what was learned elsewhere since. EXP is added, so it stays.
        val profile = context.getSharedPreferences("profile", Context.MODE_PRIVATE)
        if (System.currentTimeMillis() - profile.getLong("parkedAt", System.currentTimeMillis()) > 86_400_000L) profile.edit().remove("dirty").apply()
    }

    private fun move(context: Context, from: String, to: String?) {
        val src = context.getSharedPreferences(from, Context.MODE_PRIVATE)
        val all = src.all
        if (all.isEmpty()) return
        // Written to disk before the source is cleared: a crash in between must not lose it.
        if (to == null || context.getSharedPreferences(to, Context.MODE_PRIVATE).edit().clear().putAll(all).commit()) src.edit().clear().apply()
    }
}

@Suppress("UNCHECKED_CAST")
internal fun SharedPreferences.Editor.putAll(values: Map<String, *>): SharedPreferences.Editor = apply {
    values.forEach { (k, v) ->
        when (v) {
            is String -> putString(k, v); is Int -> putInt(k, v); is Long -> putLong(k, v)
            is Boolean -> putBoolean(k, v); is Float -> putFloat(k, v); is Set<*> -> putStringSet(k, v as Set<String>)
        }
    }
}

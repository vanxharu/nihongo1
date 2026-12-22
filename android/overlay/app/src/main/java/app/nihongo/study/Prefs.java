package app.nihongo.study;

import android.content.Context;
import android.content.SharedPreferences;

import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/** User settings for the widget and the daily notifications (edited in SettingsActivity). */
final class Prefs {
    static final String[] LEVELS = {"N5", "N4", "N3"};
    /** Quick choices for "change word every …", in minutes; 1440 = once a day. Any other value is "custom". */
    static final int[] INTERVALS = {15, 30, 60, 180, 360, 1440};
    static final int MIN_INTERVAL = 1, MAX_INTERVAL = 1440;
    /** At most this many reminders a day. */
    static final int MAX_TIMES = 5;

    static final int SIZE_SMALL = 0, SIZE_MEDIUM = 1, SIZE_LARGE = 2;
    static final int THEME_AUTO = 0, THEME_DARK = 1, THEME_LIGHT = 2;

    private static final String FILE = "nihongo_settings";

    private static SharedPreferences p(Context c) {
        return c.getSharedPreferences(FILE, Context.MODE_PRIVATE);
    }

    // ── What the widget shows ───────────────────────────────────────────────
    /** Display options of the widget; a copy can be edited in the settings screen for the live preview. */
    static final class Style {
        boolean furigana = true, meaning = true, example = true, exampleVi = true, image = true;
        int size = SIZE_MEDIUM, theme = THEME_AUTO;

        Style copy() {
            Style s = new Style();
            s.furigana = furigana; s.meaning = meaning; s.example = example; s.exampleVi = exampleVi; s.image = image;
            s.size = size; s.theme = theme;
            return s;
        }

        /** Text scale for the size setting. */
        float scale() {
            return size == SIZE_SMALL ? 0.86f : size == SIZE_LARGE ? 1.18f : 1f;
        }
    }

    static Style style(Context c) {
        SharedPreferences s = p(c);
        Style st = new Style();
        st.furigana = s.getBoolean("showFurigana", true);
        st.meaning = s.getBoolean("showMeaning", true);
        st.example = s.getBoolean("showExample", true);
        st.exampleVi = s.getBoolean("showExampleVi", true);
        st.image = s.getBoolean("showImage", true);
        st.size = s.getInt("textSize", SIZE_MEDIUM);
        st.theme = s.getInt("theme", THEME_AUTO);
        return st;
    }

    /** True once, on the first app start: the reminders are on by default but Android 13+ needs the user's permission. */
    static boolean takeNotificationQuestion(Context c) {
        if (!notifyEnabled(c) || p(c).getBoolean("askedNotify", false)) return false;
        p(c).edit().putBoolean("askedNotify", true).apply();
        return true;
    }

    // ── Words ───────────────────────────────────────────────────────────────
    static Set<String> levels(Context c) {
        Set<String> s = p(c).getStringSet("levels", null);
        Set<String> out = new HashSet<>();
        if (s != null) out.addAll(s);
        if (out.isEmpty()) Collections.addAll(out, LEVELS);
        return out;
    }

    /** Minutes between two words on the widget (1 … 1440). */
    static int intervalMinutes(Context c) {
        return Math.max(MIN_INTERVAL, Math.min(MAX_INTERVAL, p(c).getInt("interval", 30)));
    }

    /** "15 phút", "1 giờ 30 phút", "Mỗi ngày". */
    static String intervalLabel(int minutes) {
        if (minutes >= 1440) return "Mỗi ngày";
        int h = minutes / 60, m = minutes % 60;
        if (h == 0) return m + " phút";
        return m == 0 ? h + " giờ" : h + " giờ " + m + " phút";
    }

    // ── Daily notifications ────────────────────────────────────────────────
    static boolean notifyEnabled(Context c) {
        return p(c).getBoolean("notify", true);
    }

    /** Reminder times as minutes after midnight, sorted. Defaults to the old single time (20:00). */
    static List<Integer> notifyTimes(Context c) {
        SharedPreferences s = p(c);
        List<Integer> out = new ArrayList<>();
        String raw = s.getString("notifyTimes", null);
        if (raw != null) {
            for (String part : raw.split(",")) {
                try { int v = Integer.parseInt(part.trim()); if (v >= 0 && v < 1440 && !out.contains(v)) out.add(v); }
                catch (NumberFormatException ignored) { }
            }
        }
        if (out.isEmpty()) out.add(s.getInt("notifyHour", 20) * 60 + s.getInt("notifyMinute", 0));
        Collections.sort(out);
        return out;
    }

    /** When the reminder in this slot last went off (epoch ms), so a restart does not repeat or lose it. */
    static long lastReminder(Context c, int slot) {
        return p(c).getLong("lastReminder" + slot, 0);
    }

    static void setLastReminder(Context c, int slot, long at) {
        p(c).edit().putLong("lastReminder" + slot, at).apply();
    }

    static String formatTime(int minutesOfDay) {
        return String.format(Locale.ROOT, "%02d:%02d", minutesOfDay / 60, minutesOfDay % 60);
    }

    static void save(Context c, Set<String> levels, int interval, boolean notify, List<Integer> times, Style style) {
        StringBuilder t = new StringBuilder();
        for (int v : times) { if (t.length() > 0) t.append(','); t.append(v); }
        p(c).edit()
                .putStringSet("levels", new HashSet<>(levels))
                .putInt("interval", Math.max(MIN_INTERVAL, Math.min(MAX_INTERVAL, interval)))
                .putBoolean("notify", notify)
                .putString("notifyTimes", t.toString())
                .putBoolean("showFurigana", style.furigana)
                .putBoolean("showMeaning", style.meaning)
                .putBoolean("showExample", style.example)
                .putBoolean("showExampleVi", style.exampleVi)
                .putBoolean("showImage", style.image)
                .putInt("textSize", style.size)
                .putInt("theme", style.theme)
                .apply();
    }

    /** Levels only (used by the live preview, which must not touch the other settings). */
    static void saveLevels(Context c, Set<String> levels) {
        p(c).edit().putStringSet("levels", new HashSet<>(levels)).commit();
    }

    private Prefs() {}
}

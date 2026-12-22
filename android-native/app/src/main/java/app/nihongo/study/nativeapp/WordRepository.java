package app.nihongo.study.nativeapp;

import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;

import org.json.JSONArray;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.List;
import java.util.Random;
import java.util.Set;

/**
 * Tango N5/N4/N3 words bundled in assets/words.json (built by android/overlay/build-words.ts):
 * [id, word, reading, meaning, level, example, exampleVi, wordRuby, exampleRuby, hasImage].
 * Ruby arrays hold plain strings and [base, reading] pairs. row[10] is the illustration path on the site
 * (/vocabulary-illustrations/...): downloaded once into cacheDir/illus so the APK stays small.
 */
final class WordRepository {
    static final class Word {
        final int index;
        final String id, word, reading, meaning, level, example, exampleVi;
        final JSONArray wordRuby, exampleRuby;
        final boolean hasImage;
        final String imagePath;

        Word(int index, JSONArray a) {
            this.index = index;
            id = a.optString(0); word = a.optString(1); reading = a.optString(2); meaning = a.optString(3);
            level = a.optString(4); example = a.optString(5); exampleVi = a.optString(6);
            JSONArray wr = a.optJSONArray(7), er = a.optJSONArray(8);
            wordRuby = wr != null ? wr : new JSONArray().put(word);
            exampleRuby = er != null ? er : new JSONArray();
            imagePath = a.optString(10);
            hasImage = a.optInt(9) == 1 && !imagePath.isEmpty();
        }

        private File cached(Context context) {
            return new File(new File(context.getCacheDir(), "illus"), id + ".webp");
        }

        /** The illustration if it is already downloaded, else null (never touches the network). */
        Bitmap image(Context context) {
            if (!hasImage) return null;
            File f = cached(context);
            if (!f.exists()) return null;
            Bitmap b = BitmapFactory.decodeFile(f.getPath());
            if (b == null) f.delete(); // broken file: fetched again next time
            return b;
        }

        /** Downloads the illustration into the cache. Blocking: call off the main thread. True when it is there now. */
        boolean download(Context context) {
            if (!hasImage) return false;
            File f = cached(context);
            if (f.exists()) return true;
            HttpURLConnection c = null;
            try {
                c = (HttpURLConnection) new URL(BuildConfig.SITE + "/vocabulary-illustrations/" + imagePath).openConnection();
                c.setConnectTimeout(8000);
                c.setReadTimeout(8000);
                // The site answers unknown paths with its HTML page (200): only an image may be saved.
                String type = c.getContentType();
                if (c.getResponseCode() != 200 || type == null || !type.startsWith("image/")) return false;
                f.getParentFile().mkdirs();
                // Own temp file per download: the widget and the notification may fetch the same word at once.
                File tmp = File.createTempFile(id, ".part", f.getParentFile());
                try (InputStream in = c.getInputStream(); OutputStream out = new FileOutputStream(tmp)) {
                    byte[] buf = new byte[16384];
                    int n;
                    while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
                }
                return tmp.renameTo(f) || f.exists();
            } catch (Exception e) {
                return false;
            } finally {
                if (c != null) c.disconnect();
            }
        }
    }

    private static JSONArray words;
    private static final String STATE = "vocab_widget";

    private static synchronized JSONArray all(Context context) {
        if (words != null) return words;
        try (InputStream in = context.getAssets().open("words.json")) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[32768];
            int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
            words = new JSONArray(new String(out.toByteArray(), StandardCharsets.UTF_8));
        } catch (Exception e) {
            words = new JSONArray();
        }
        return words;
    }

    /** Indexes of the words in the levels chosen in settings (all words if none match). */
    private static List<Integer> pool(Context context) {
        JSONArray list = all(context);
        Set<String> levels = Prefs.levels(context);
        List<Integer> out = new ArrayList<>();
        for (int i = 0; i < list.length(); i++) {
            JSONArray row = list.optJSONArray(i);
            if (row != null && levels.contains(row.optString(4))) out.add(i);
        }
        if (out.isEmpty()) for (int i = 0; i < list.length(); i++) out.add(i);
        return out;
    }

    private static Word pick(Context context, long seed) {
        List<Integer> pool = pool(context);
        if (pool.isEmpty()) return null;
        int i = pool.get((int) (((seed * 2654435761L) & 0x7fffffffL) % pool.size()));
        return new Word(i, all(context).optJSONArray(i));
    }

    private static long localDay() {
        Calendar c = Calendar.getInstance();
        return c.get(Calendar.YEAR) * 1000L + c.get(Calendar.DAY_OF_YEAR);
    }

    /** Word of the day for the daily notification; each reminder of the day (slot) gets its own word. */
    static Word ofTheDay(Context context) {
        return ofTheDay(context, 0);
    }

    static Word ofTheDay(Context context, int slot) {
        return pick(context, localDay() * 7 + 3 + slot * 1_000_003L);
    }

    /** Current rotation slot of the widget (interval from settings; "Mỗi ngày" follows the local date). */
    static long currentSlot(Context context) {
        int minutes = Prefs.intervalMinutes(context);
        if (minutes >= 1440) return localDay();
        return System.currentTimeMillis() / (minutes * 60_000L);
    }

    /** Word on the widget: one per slot; refresh overrides it until the next slot. */
    static Word forWidget(Context context) {
        SharedPreferences p = context.getSharedPreferences(STATE, Context.MODE_PRIVATE);
        long slot = currentSlot(context);
        if (p.getLong("slot", -1) == slot && p.getInt("interval", -1) == Prefs.intervalMinutes(context)) {
            int i = p.getInt("index", -1);
            JSONArray list = all(context);
            if (i >= 0 && i < list.length()) {
                Word w = new Word(i, list.optJSONArray(i));
                if (Prefs.levels(context).contains(w.level)) return w;
            }
        }
        return pick(context, slot);
    }

    static Word next(Context context) {
        Word w = pick(context, new Random().nextLong());
        if (w != null) {
            context.getSharedPreferences(STATE, Context.MODE_PRIVATE).edit()
                    .putLong("slot", currentSlot(context))
                    .putInt("interval", Prefs.intervalMinutes(context))
                    .putInt("index", w.index).apply();
        }
        return w;
    }

    private WordRepository() {}
}

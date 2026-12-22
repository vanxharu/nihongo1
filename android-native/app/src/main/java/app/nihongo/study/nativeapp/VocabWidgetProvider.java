package app.nihongo.study.nativeapp;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.res.Configuration;
import android.graphics.Bitmap;
import android.graphics.BitmapShader;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.Typeface;
import android.os.Bundle;
import android.os.SystemClock;
import android.text.TextUtils;
import android.util.TypedValue;
import android.view.View;
import android.widget.RemoteViews;

/**
 * Home-screen widget: illustration, word with furigana, meaning, example with furigana + translation.
 * Theme (auto / dark / light), text size and the visible parts come from the settings (Prefs.Style).
 */
public class VocabWidgetProvider extends AppWidgetProvider {
    static final String ACTION_NEXT = "app.nihongo.study.nativeapp.widget.NEXT";
    static final String ACTION_ROTATE = "app.nihongo.study.nativeapp.widget.ROTATE";

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        ensureRotation(context);
        renderAll(context, manager, ids, WordRepository.forWidget(context));
    }

    @Override
    public void onAppWidgetOptionsChanged(Context context, AppWidgetManager manager, int id, Bundle options) {
        renderAll(context, manager, new int[]{id}, WordRepository.forWidget(context));
    }

    @Override
    public void onEnabled(Context context) {
        DailyWord.ensureScheduled(context);
        ensureRotation(context);
    }

    @Override
    public void onDisabled(Context context) {
        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (am != null) am.cancel(rotationIntent(context));
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        String action = intent.getAction();
        if (ACTION_NEXT.equals(action)) {
            renderAll(context, AppWidgetManager.getInstance(context), ids(context), WordRepository.next(context));
            return;
        }
        if (ACTION_ROTATE.equals(action)) {
            refreshAll(context);
            return;
        }
        super.onReceive(context, intent);
    }

    private static int[] ids(Context context) {
        return AppWidgetManager.getInstance(context).getAppWidgetIds(new ComponentName(context, VocabWidgetProvider.class));
    }

    static void refreshAll(Context context) {
        int[] ids = ids(context);
        if (ids.length > 0) renderAll(context, AppWidgetManager.getInstance(context), ids, WordRepository.forWidget(context));
    }

    /**
     * Rotation alarm with the interval from settings, while widgets exist. Non-wakeup: it never wakes the
     * phone; while the screen is off it waits and fires when the device is awake again.
     */
    static void ensureRotation(Context context) {
        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        if (ids(context).length == 0) { am.cancel(rotationIntent(context)); return; }
        long period = Math.min(Prefs.intervalMinutes(context), 1440) * 60_000L;
        long untilNext = period >= 86_400_000L ? 60 * 60_000L : period - (System.currentTimeMillis() % period);
        // "Mỗi ngày": check hourly; the word itself follows the local date, so it changes once a day.
        long repeat = period >= 86_400_000L ? 60 * 60_000L : period;
        am.setRepeating(AlarmManager.ELAPSED_REALTIME, SystemClock.elapsedRealtime() + untilNext, repeat,
                rotationIntent(context));
    }

    private static PendingIntent rotationIntent(Context context) {
        Intent i = new Intent(context, VocabWidgetProvider.class).setAction(ACTION_ROTATE);
        return PendingIntent.getBroadcast(context, 4, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static void renderAll(Context context, AppWidgetManager manager, int[] ids, WordRepository.Word w) {
        Prefs.Style style = Prefs.style(context);
        for (int id : ids) {
            Bundle o = manager.getAppWidgetOptions(id);
            int widthDp = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0);
            int heightDp = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 0);
            manager.updateAppWidget(id, build(context, w, widthDp > 0 ? widthDp : 300, heightDp > 0 ? heightDp : 150, style));
        }
        // Illustration not downloaded yet: fetch it in the background, then draw the widget again with it.
        if (w != null && w.hasImage && w.image(context) == null) {
            Context app = context.getApplicationContext();
            new Thread(() -> { if (w.download(app)) renderAll(app, manager, ids, w); }).start();
        }
    }

    /** Colours of one theme. */
    private static final class Palette {
        final int bg, exampleBg, buttonBg, word, ruby, meaning, example, exampleRuby, muted, icon;
        Palette(boolean light) {
            bg = light ? R.drawable.widget_bg_light : R.drawable.widget_bg;
            exampleBg = light ? R.drawable.widget_example_bg_light : R.drawable.widget_example_bg;
            buttonBg = light ? R.drawable.widget_button_bg_light : R.drawable.widget_button_bg;
            word = light ? 0xFF0F172A : 0xFFFFFFFF;
            ruby = light ? 0xFFE11D48 : 0xFFF9A8B4;
            meaning = light ? 0xFFBE123C : 0xFFFDA4AF;
            example = light ? 0xFF1E293B : 0xFFE2E8F0;
            exampleRuby = light ? 0xFF64748B : 0xFF94A3B8;
            muted = light ? 0xFF64748B : 0xFF94A3B8;
            icon = light ? 0xFFBE123C : 0xFFCBD5E1;
        }
    }

    static boolean isLight(Context context, Prefs.Style style) {
        if (style.theme == Prefs.THEME_LIGHT) return true;
        if (style.theme == Prefs.THEME_DARK) return false;
        int night = context.getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK;
        return night != Configuration.UI_MODE_NIGHT_YES;
    }

    /** Builds the widget views for a word at a given size and style (also used by the settings preview). */
    static RemoteViews build(Context context, WordRepository.Word w, int widthDp, int heightDp, Prefs.Style style) {
        float d = context.getResources().getDisplayMetrics().density;
        float sp = context.getResources().getDisplayMetrics().scaledDensity;
        float k = style.scale();
        Palette c = new Palette(isLight(context, style));
        RemoteViews v = new RemoteViews(context.getPackageName(), R.layout.widget_vocab);
        v.setInt(R.id.widget_root, "setBackgroundResource", c.bg);
        v.setInt(R.id.widget_example_box, "setBackgroundResource", c.exampleBg);
        v.setInt(R.id.widget_settings, "setBackgroundResource", c.buttonBg);
        v.setInt(R.id.widget_next, "setBackgroundResource", c.buttonBg);
        v.setInt(R.id.widget_settings, "setColorFilter", c.icon);
        v.setInt(R.id.widget_next, "setColorFilter", c.icon);
        v.setTextColor(R.id.widget_caption, c.muted);
        v.setTextColor(R.id.widget_meaning, c.meaning);
        v.setTextColor(R.id.widget_example_vi, c.muted);
        v.setTextViewText(R.id.widget_caption, "Từ vựng · " + (Prefs.intervalMinutes(context) >= 1440
                ? "mỗi ngày" : "đổi sau " + Prefs.intervalLabel(Prefs.intervalMinutes(context))));

        int contentPx = (int) ((widthDp - 14 - 10 - 4) * d);    // root padding + end inset
        boolean image = style.image;
        int imageDp = (int) (72 * Math.min(k, 1.1f));
        int wordPx = contentPx - (image ? (int) ((imageDp + 12) * d) : 0);
        v.setViewVisibility(R.id.widget_image, image ? View.VISIBLE : View.GONE);

        if (w != null) {
            v.setTextViewText(R.id.widget_level, w.level);
            RubyRenderer.Style ws = new RubyRenderer.Style();
            ws.textPx = 26 * sp * k; ws.rubyPx = 11 * sp * k; ws.bold = true; ws.maxLines = 1;
            ws.textColor = c.word; ws.rubyColor = c.ruby; ws.furigana = style.furigana;
            v.setImageViewBitmap(R.id.widget_word, RubyRenderer.render(w.wordRuby, Math.max(wordPx, 1), ws));

            if (image) {
                Bitmap img = w.image(context);
                int px = (int) (imageDp * d);
                v.setImageViewBitmap(R.id.widget_image, img != null ? rounded(img, px, 16 * d)
                        : placeholder(w.word, px, 16 * d, c));
            }

            boolean tall = heightDp >= 190;
            v.setViewVisibility(R.id.widget_meaning, style.meaning ? View.VISIBLE : View.GONE);
            if (style.meaning) {
                v.setTextViewText(R.id.widget_meaning, w.meaning);
                v.setTextViewTextSize(R.id.widget_meaning, TypedValue.COMPLEX_UNIT_SP, 15 * k);
                v.setInt(R.id.widget_meaning, "setMaxLines", tall ? 3 : 2);
            }

            // Small widgets drop the translation first, then the example, instead of clipping them.
            boolean hasExample = style.example && w.exampleRuby.length() > 0 && heightDp >= 140 * k;
            boolean showVi = hasExample && style.exampleVi && !TextUtils.isEmpty(w.exampleVi) && heightDp >= 172 * k;
            v.setViewVisibility(R.id.widget_example_box, hasExample ? View.VISIBLE : View.GONE);
            if (hasExample) {
                RubyRenderer.Style es = new RubyRenderer.Style();
                es.textPx = 14.5f * sp * k; es.rubyPx = 8.5f * sp * k; es.bold = false;
                es.maxLines = heightDp >= 230 ? 2 : 1;
                es.textColor = c.example; es.rubyColor = c.exampleRuby; es.furigana = style.furigana;
                v.setImageViewBitmap(R.id.widget_example, RubyRenderer.render(w.exampleRuby,
                        Math.max(contentPx - (int) (24 * d), 1), es));
            }
            v.setViewVisibility(R.id.widget_example_vi, showVi ? View.VISIBLE : View.GONE);
            if (showVi) {
                v.setTextViewText(R.id.widget_example_vi, w.exampleVi);
                v.setTextViewTextSize(R.id.widget_example_vi, TypedValue.COMPLEX_UNIT_SP, 12.5f * k);
                v.setInt(R.id.widget_example_vi, "setMaxLines", tall ? 2 : 1);
            }
        }

        v.setOnClickPendingIntent(R.id.widget_root, DailyWord.openApp(context, "/tango", 1));
        Intent next = new Intent(context, VocabWidgetProvider.class).setAction(ACTION_NEXT);
        v.setOnClickPendingIntent(R.id.widget_next, PendingIntent.getBroadcast(context, 2, next,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        Intent settings = new Intent(context, SettingsActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        v.setOnClickPendingIntent(R.id.widget_settings, PendingIntent.getActivity(context, 5, settings,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        return v;
    }

    private static Bitmap rounded(Bitmap src, int size, float radius) {
        Bitmap out = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(out);
        Bitmap scaled = Bitmap.createScaledBitmap(src, size, size, true);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setShader(new BitmapShader(scaled, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP));
        c.drawRoundRect(new RectF(0, 0, size, size), radius, radius, p);
        return out;
    }

    /** For words without an illustration: the first character on a soft tile. */
    private static Bitmap placeholder(String word, int size, float radius, Palette pal) {
        Bitmap out = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(out);
        Paint bg = new Paint(Paint.ANTI_ALIAS_FLAG);
        bg.setColor(pal.word == 0xFFFFFFFF ? 0xFF1E293B : 0xFFFCE7EB);
        c.drawRoundRect(new RectF(0, 0, size, size), radius, radius, bg);
        // First Japanese letter (skips brackets, 〜 and other marks).
        String ch = "語";
        for (int i = 0; i < word.length(); ) {
            int cp = word.codePointAt(i);
            Character.UnicodeBlock b = Character.UnicodeBlock.of(cp);
            if (b == Character.UnicodeBlock.HIRAGANA || b == Character.UnicodeBlock.KATAKANA
                    || b == Character.UnicodeBlock.CJK_UNIFIED_IDEOGRAPHS) { ch = new String(Character.toChars(cp)); break; }
            i += Character.charCount(cp);
        }
        Paint t = new Paint(Paint.ANTI_ALIAS_FLAG);
        t.setColor(0xFFF36A78);
        t.setTypeface(Typeface.DEFAULT_BOLD);
        t.setTextLocale(java.util.Locale.JAPAN);
        t.setTextSize(size * 0.5f);
        Paint.FontMetrics fm = t.getFontMetrics();
        float tw = t.measureText(ch);
        c.drawText(ch, (size - tw) / 2f, size / 2f - (fm.ascent + fm.descent) / 2f, t);
        return out;
    }
}

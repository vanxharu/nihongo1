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
import android.graphics.Canvas;
import android.graphics.Matrix;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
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
            // Redraw only when the file now decodes, so a bad download can never loop.
            new Thread(() -> { if (w.download(app) && w.image(app) != null) renderAll(app, manager, ids, w); }).start();
        }
    }

    /** Colours of one theme. */
    private static final class Palette {
        final int bg, buttonBg, word, accent, example, muted, icon, divider, tile;
        Palette(boolean light) {
            bg = light ? R.drawable.widget_bg_light : R.drawable.widget_bg;
            buttonBg = light ? R.drawable.widget_button_bg_light : R.drawable.widget_button_bg;
            word = light ? 0xFF0F172A : 0xFFFFFFFF;
            accent = light ? 0xFFBE123C : 0xFFFDA4AF;   // furigana, meaning, level without a picture
            example = light ? 0xFF1E293B : 0xFFE2E8F0;
            muted = light ? 0xFF64748B : 0xFFA3B0C4;
            icon = light ? 0xFF0F172A : 0xFFE2E8F0;
            divider = light ? 0xFF0F172A : 0xFFF36A78;
            tile = light ? 0xFFFCE7EB : 0xFF26304D;
        }
    }

    static boolean isLight(Context context, Prefs.Style style) {
        if (style.theme == Prefs.THEME_LIGHT) return true;
        if (style.theme == Prefs.THEME_DARK) return false;
        int night = context.getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK;
        return night != Configuration.UI_MODE_NIGHT_YES;
    }

    /**
     * Builds the widget views for a word at a given size and style (also used by the settings preview).
     * The picture fills the left edge; tall widgets use it as a square with the example below, full width.
     */
    static RemoteViews build(Context context, WordRepository.Word w, int widthDp, int heightDp, Prefs.Style style) {
        float d = context.getResources().getDisplayMetrics().density;
        float sp = context.getResources().getDisplayMetrics().scaledDensity;
        float k = style.scale();
        Palette c = new Palette(isLight(context, style));
        boolean tall = style.image && heightDp >= 235;
        RemoteViews v = new RemoteViews(context.getPackageName(), tall ? R.layout.widget_vocab_tall : R.layout.widget_vocab);
        v.setInt(R.id.widget_root, "setBackgroundResource", c.bg);
        v.setInt(R.id.widget_settings, "setBackgroundResource", c.buttonBg);
        v.setInt(R.id.widget_next, "setBackgroundResource", c.buttonBg);
        v.setInt(R.id.widget_settings, "setColorFilter", c.icon);
        v.setInt(R.id.widget_next, "setColorFilter", c.icon);
        v.setTextColor(R.id.widget_meaning, c.accent);
        v.setTextColor(R.id.widget_example_vi, c.muted);

        int picW = !style.image ? 0 : (int) (tall ? Math.min(widthDp * 0.46f, 170) : Math.min(widthDp * 0.42f, heightDp));
        int picH = tall ? picW : heightDp;
        picW = Math.max(picW, style.image ? 1 : 0);                     // createBitmap rejects 0 on very narrow widgets
        v.setViewVisibility(R.id.widget_picture, style.image ? View.VISIBLE : View.GONE);
        if (!tall) {
            v.setViewVisibility(R.id.widget_level_text, style.image ? View.GONE : View.VISIBLE);
            v.setTextColor(R.id.widget_level_text, c.accent);
        }

        if (w != null) {
            v.setTextViewText(R.id.widget_level, w.level);
            if (!tall) v.setTextViewText(R.id.widget_level_text, w.level);
            if (style.image) {
                v.setImageViewBitmap(R.id.widget_image, picture(w, w.image(context), (int) (picW * d), (int) (picH * d), tall, d, c));
                v.setContentDescription(R.id.widget_image, w.meaning);
            }

            // Word: large, shrunk to fit one line; very long phrases take two lines instead of being cut.
            int sideDp = widthDp - picW - 16 - 12;                      // body paddings
            int wordPx = (int) (Math.max(tall ? sideDp : sideDp - 36 - 6, 40) * d); // wide: buttons on the right
            RubyRenderer.Style ws = new RubyRenderer.Style();
            ws.textPx = (tall ? 38 : 32) * sp * k; ws.rubyPx = 12 * sp * k; ws.bold = true; ws.maxLines = 1;
            ws.textColor = c.word; ws.rubyColor = c.accent; ws.furigana = style.furigana;
            float fit = Math.min(1, (wordPx - 1) / RubyRenderer.width(w.wordRuby, ws));
            if (fit < 0.55f) { fit = 0.55f; ws.maxLines = 2; }
            ws.textPx *= fit; ws.rubyPx *= Math.max(fit, 0.8f);
            Bitmap word = RubyRenderer.render(w.wordRuby, wordPx, ws);
            v.setImageViewBitmap(R.id.widget_word, word);
            v.setContentDescription(R.id.widget_word, TextUtils.isEmpty(w.reading) ? w.word : w.word + ", " + w.reading);

            v.setViewVisibility(R.id.widget_meaning, style.meaning ? View.VISIBLE : View.GONE);
            float used = word.getHeight();
            if (style.meaning) {
                v.setTextViewText(R.id.widget_meaning, w.meaning);
                v.setTextViewTextSize(R.id.widget_meaning, TypedValue.COMPLEX_UNIT_SP, 16 * k);
                float left = (tall ? picH - 12 - 36 : heightDp - 24) * d - used - 2 * d - (tall || style.image ? 0 : 18 * sp);
                int lines = Math.max(1, Math.min(tall ? 3 : 2, (int) (left / (16 * sp * k * 1.2f))));
                v.setInt(R.id.widget_meaning, "setMaxLines", lines);
                used += 2 * d + textHeight(w.meaning, 16 * sp * k, wordPx, lines);
            }

            // The example, then its translation, take only the height that is left: nothing is clipped.
            float free = tall ? (heightDp - picH - 10 - 12) * d
                    : heightDp * d - 24 * d - Math.max(used, 76 * d) - 4 * d;
            if (!tall && !style.image) free -= 18 * sp;                 // level line above the word
            RubyRenderer.Style es = new RubyRenderer.Style();
            es.textPx = 14 * sp * k; es.rubyPx = 8.5f * sp * k;
            es.textColor = c.example; es.rubyColor = c.accent; es.furigana = style.furigana;
            es.maxLines = Math.min(tall ? 3 : 2, (int) (free / RubyRenderer.lineHeight(es)));
            boolean hasExample = style.example && w.exampleRuby.length() > 0 && es.maxLines > 0;
            v.setViewVisibility(R.id.widget_example, hasExample ? View.VISIBLE : View.GONE);
            boolean showVi = false;
            if (hasExample) {
                int exPx = (int) ((tall ? widthDp - 18 - 14 : sideDp) * d);
                Bitmap ex = RubyRenderer.render(w.exampleRuby, exPx, es);
                v.setImageViewBitmap(R.id.widget_example, ex);
                v.setContentDescription(R.id.widget_example, w.example);
                float viPx = 12.5f * sp * k;
                int lines = Math.min(tall ? 3 : 2, (int) ((free - ex.getHeight() - 2 * d) / (viPx * 1.2f)));
                showVi = style.exampleVi && !TextUtils.isEmpty(w.exampleVi) && lines > 0;
                if (showVi) {
                    v.setTextViewText(R.id.widget_example_vi, w.exampleVi);
                    v.setTextViewTextSize(R.id.widget_example_vi, TypedValue.COMPLEX_UNIT_SP, 12.5f * k);
                    v.setInt(R.id.widget_example_vi, "setMaxLines", lines);
                }
            }
            v.setViewVisibility(R.id.widget_example_vi, showVi ? View.VISIBLE : View.GONE);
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

    /** Height a TextView needs for this text, wrapped to a width and limited to maxLines. */
    private static float textHeight(String text, float sizePx, int widthPx, int maxLines) {
        Paint p = new Paint();
        p.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL));
        p.setTextSize(sizePx);
        // Word wrapping wastes part of each line, hence the 10% margin.
        int lines = Math.min(maxLines, (int) Math.ceil(p.measureText(text) * 1.1f / widthPx));
        return lines * sizePx * 1.2f;
    }

    /**
     * The picture panel: the whole illustration (never cropped) centred on white, with the widget's rounded outer corners and a
     * line on the inner edge. Words without an illustration show their first character instead.
     */
    private static Bitmap picture(WordRepository.Word word, Bitmap img, int w, int h, boolean tall, float d, Palette pal) {
        Bitmap out = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(out);
        float r = 24 * d;
        Path clip = new Path();
        clip.addRoundRect(new RectF(0, 0, w, h), new float[]{r, r, 0, 0, 0, 0, tall ? 0 : r, tall ? 0 : r}, Path.Direction.CW);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
        if (img != null) {
            // The illustrations are drawn on white, so the space left around them blends in.
            p.setColor(0xFFFFFFFF);
            c.drawPath(clip, p);
            c.save();
            c.clipPath(clip);
            float s = Math.min((w - 2 * d) / img.getWidth(), (float) h / img.getHeight());
            Matrix m = new Matrix();
            m.setScale(s, s);
            m.postTranslate((w - 2 * d - img.getWidth() * s) / 2, (h - img.getHeight() * s) / 2);
            c.drawBitmap(img, m, p);
            c.restore();
        } else {
            p.setColor(pal.tile);
            c.drawPath(clip, p);
        }
        if (img == null) drawFirstLetter(c, word.word, w, h);
        Paint line = new Paint();
        line.setColor(pal.divider);
        c.drawRect(w - 2 * d, 0, w, h, line);
        if (tall) c.drawRect(0, h - 2 * d, w, h, line);
        return out;
    }

    private static void drawFirstLetter(Canvas c, String word, int w, int h) {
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
        t.setTextSize(Math.min(w, h) * 0.5f);
        Paint.FontMetrics fm = t.getFontMetrics();
        float tw = t.measureText(ch);
        c.drawText(ch, (w - tw) / 2f, h / 2f - (fm.ascent + fm.descent) / 2f, t);
    }
}

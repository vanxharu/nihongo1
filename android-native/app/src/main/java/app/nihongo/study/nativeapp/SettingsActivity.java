package app.nihongo.study.nativeapp;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.app.NotificationManager;
import android.app.TimePickerDialog;
import android.appwidget.AppWidgetManager;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.res.ColorStateList;
import android.content.res.Configuration;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.text.TextUtils;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.widget.FrameLayout;
import android.widget.HorizontalScrollView;
import android.widget.LinearLayout;
import android.widget.NumberPicker;
import android.widget.RemoteViews;
import android.widget.ScrollView;
import android.widget.Switch;
import android.widget.TextView;
import android.widget.Toast;

import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/**
 * Settings for the vocabulary widget and the daily notifications, in four cards:
 * what the widget shows (with a live preview), levels, how often the word changes (presets or any
 * time), and the reminder times (up to five a day). Also the widget's configuration screen (shown
 * when it is added, and from the ⚙ button / long-press "reconfigure").
 */
public class SettingsActivity extends Activity {
    private static final int BG = 0xFF0B1222, CARD = 0xFF131C31, LINE = 0xFF243150, PINK = 0xFFF36A78,
            PINK_SOFT = 0x33F36A78, MUTED = 0xFF94A3B8, TEXT = 0xFFF1F5F9;
    private int widgetId = AppWidgetManager.INVALID_APPWIDGET_ID;

    private final Set<String> levels = new HashSet<>();
    private int interval;
    private boolean notify;
    private final List<Integer> times = new ArrayList<>();
    private Prefs.Style style;

    private FrameLayout preview;
    private LinearLayout levelChips, intervalChips, timeChips, sizeChips, themeChips;
    private TextView intervalNote, permissionNote, timesNote;
    private TextView permissionButton, addTimeButton;
    private LinearLayout timesBlock;
    private boolean finishAfterPermission;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        Bundle extras = getIntent().getExtras();
        if (extras != null) widgetId = extras.getInt(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID);
        // Pressing back while adding the widget still adds it, with the current settings.
        if (widgetId != AppWidgetManager.INVALID_APPWIDGET_ID) setResult(RESULT_OK, resultIntent());
        getWindow().setStatusBarColor(BG);
        getWindow().setNavigationBarColor(BG);
        levels.addAll(Prefs.levels(this));
        interval = Prefs.intervalMinutes(this);
        notify = Prefs.notifyEnabled(this);
        times.addAll(Prefs.notifyTimes(this));
        style = Prefs.style(this);
        setContentView(buildUi());
        refreshAll();
    }

    @Override
    protected void onResume() {
        super.onResume();
        updatePermissionUi();
    }

    private Intent resultIntent() {
        return new Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId);
    }

    private int dp(float v) {
        return (int) TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics());
    }

    // ── Layout ───────────────────────────────────────────────────────────────
    private View buildUi() {
        LinearLayout page = new LinearLayout(this);
        page.setOrientation(LinearLayout.VERTICAL);
        page.setBackgroundColor(BG);
        // Android 15+ draws the page under the status and navigation bars: keep the content clear of them.
        if (Build.VERSION.SDK_INT >= 30) page.setOnApplyWindowInsetsListener((v, in) -> {
            android.graphics.Insets bars = in.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
            v.setPadding(bars.left, bars.top, bars.right, bars.bottom);
            return WindowInsets.CONSUMED;
        });

        ScrollView scroll = new ScrollView(this);
        scroll.setFillViewport(true);
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setPadding(dp(18), dp(22), dp(18), dp(16));
        scroll.addView(root);
        page.addView(scroll, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1));

        root.addView(text("Widget từ vựng", 24, Color.WHITE, true));
        TextView sub = text("Chỉnh những gì widget hiện, tốc độ đổi từ và giờ nhắc học", 13, MUTED, false);
        sub.setPadding(0, dp(4), 0, dp(14));
        root.addView(sub);

        preview = new FrameLayout(this);
        root.addView(preview, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        // 1. What the widget shows
        LinearLayout show = card(root, "Hiển thị", "Bật tắt từng phần, xem thay đổi ngay ở trên");
        show.addView(toggle("Furigana trên chữ Hán", style.furigana, on -> style.furigana = on));
        show.addView(toggle("Nghĩa tiếng Việt", style.meaning, on -> style.meaning = on));
        show.addView(toggle("Câu ví dụ", style.example, on -> style.example = on));
        show.addView(toggle("Dịch câu ví dụ", style.exampleVi, on -> style.exampleVi = on));
        show.addView(toggle("Ảnh minh hoạ", style.image, on -> style.image = on));
        show.addView(label("Cỡ chữ"));
        sizeChips = chipRow(show);
        show.addView(label("Giao diện"));
        themeChips = chipRow(show);

        // 2. Levels
        LinearLayout lv = card(root, "Cấp độ", "Chọn một hoặc nhiều cấp");
        levelChips = chipRow(lv);

        // 3. Rotation
        LinearLayout rot = card(root, "Đổi từ mới", "Widget tự đổi sang từ khác sau khoảng thời gian này");
        intervalChips = chipRow(rot);
        intervalNote = text("", 12, MUTED, false);
        intervalNote.setPadding(0, dp(8), 0, 0);
        rot.addView(intervalNote);

        // 4. Reminders
        LinearLayout rem = card(root, "Nhắc học mỗi ngày", "Thông báo một từ mới vào các giờ bạn chọn");
        rem.addView(toggle("Bật thông báo", notify, on -> { notify = on; refreshTimes(); updatePermissionUi(); }));
        timesBlock = new LinearLayout(this);
        timesBlock.setOrientation(LinearLayout.VERTICAL);
        rem.addView(timesBlock);
        timesBlock.addView(label("Giờ nhắc"));
        timeChips = chipRow(timesBlock);
        addTimeButton = button("+ Thêm giờ nhắc", CARD, TEXT, true);
        addTimeButton.setOnClickListener(v -> addTime());
        LinearLayout.LayoutParams addLp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, dp(42));
        addLp.topMargin = dp(10);
        timesBlock.addView(addTimeButton, addLp);
        timesNote = text("Chạm vào một giờ để sửa, chạm ✕ để xoá. Tối đa " + Prefs.MAX_TIMES + " lần mỗi ngày.", 12, MUTED, false);
        timesNote.setPadding(0, dp(8), 0, 0);
        timesBlock.addView(timesNote);
        permissionNote = text("Android đang chặn thông báo của PokoNihongo.", 13, 0xFFFBBF24, false);
        permissionNote.setPadding(0, dp(12), 0, dp(6));
        rem.addView(permissionNote);
        permissionButton = button("Cho phép thông báo", CARD, TEXT, true);
        permissionButton.setOnClickListener(v -> requestNotificationPermission());
        rem.addView(permissionButton, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, dp(42)));

        // Save bar stays visible at the bottom.
        LinearLayout bar = new LinearLayout(this);
        bar.setPadding(dp(18), dp(10), dp(18), dp(14));
        bar.setBackgroundColor(BG);
        TextView save = button("Lưu cài đặt", PINK, Color.WHITE, true);
        save.setTextSize(16);
        save.setOnClickListener(v -> save());
        bar.addView(save, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(52)));
        page.addView(bar);
        return page;
    }

    private TextView text(String s, float size, int color, boolean bold) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextSize(size);
        t.setTextColor(color);
        t.setTypeface(Typeface.create(bold ? "sans-serif-medium" : "sans-serif", bold ? Typeface.BOLD : Typeface.NORMAL));
        return t;
    }

    private TextView label(String s) {
        TextView t = text(s, 13, MUTED, true);
        t.setPadding(0, dp(14), 0, dp(8));
        return t;
    }

    private LinearLayout card(LinearLayout root, String title, String hint) {
        LinearLayout c = new LinearLayout(this);
        c.setOrientation(LinearLayout.VERTICAL);
        c.setPadding(dp(16), dp(14), dp(16), dp(16));
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(CARD);
        bg.setStroke(dp(1), LINE);
        bg.setCornerRadius(dp(20));
        c.setBackground(bg);
        c.addView(text(title, 17, Color.WHITE, true));
        TextView h = text(hint, 12.5f, MUTED, false);
        h.setPadding(0, dp(2), 0, dp(6));
        c.addView(h);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.topMargin = dp(14);
        root.addView(c, lp);
        return c;
    }

    private interface OnToggle { void set(boolean on); }

    /** A full-width row: label on the left, switch on the right (the whole row is tappable). */
    private View toggle(String label, boolean value, OnToggle onToggle) {
        // The label is the switch's own text, so TalkBack reads "label, on/off" as one control.
        Switch sw = new Switch(this);
        sw.setText(label);
        sw.setTextSize(15);
        sw.setTextColor(TEXT);
        sw.setMinHeight(dp(48));
        sw.setChecked(value);
        sw.setThumbTintList(new ColorStateList(new int[][]{{android.R.attr.state_checked}, {}}, new int[]{PINK, 0xFFCBD5E1}));
        sw.setTrackTintList(new ColorStateList(new int[][]{{android.R.attr.state_checked}, {}}, new int[]{0x88F36A78, 0xFF334155}));
        sw.setOnCheckedChangeListener((b, on) -> { onToggle.set(on); renderPreview(); });
        return sw;
    }

    private LinearLayout chipRow(LinearLayout parent) {
        HorizontalScrollView hs = new HorizontalScrollView(this);
        hs.setHorizontalScrollBarEnabled(false);
        LinearLayout row = new LinearLayout(this);
        row.setOrientation(LinearLayout.HORIZONTAL);
        hs.addView(row);
        parent.addView(hs);
        return row;
    }

    private TextView chip(LinearLayout row, String label, boolean selected, View.OnClickListener click) {
        TextView t = text(label, 14, selected ? Color.WHITE : TEXT, selected);
        t.setGravity(Gravity.CENTER);
        t.setPadding(dp(14), 0, dp(14), 0);
        t.setMinHeight(dp(40));
        GradientDrawable bg = new GradientDrawable();
        bg.setCornerRadius(dp(20));
        bg.setColor(selected ? PINK : 0x00000000);
        bg.setStroke(dp(1), selected ? PINK : LINE);
        t.setBackground(bg);
        t.setOnClickListener(click);
        t.setSelected(selected); // read out by TalkBack
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, dp(40));
        lp.rightMargin = dp(8);
        row.addView(t, lp);
        return t;
    }

    private TextView button(String label, int bg, int fg, boolean bold) {
        TextView b = text(label, 15, fg, bold);
        b.setGravity(Gravity.CENTER);
        b.setPadding(dp(18), 0, dp(18), 0);
        GradientDrawable d = new GradientDrawable();
        d.setColor(bg);
        d.setCornerRadius(dp(16));
        if (bg == CARD) d.setStroke(dp(1), LINE);
        b.setBackground(d);
        return b;
    }

    // ── State → views ─────────────────────────────────────────────────────────
    private void refreshAll() {
        refreshStyleChips();
        refreshLevels();
        refreshIntervals();
        refreshTimes();
        updatePermissionUi();
        renderPreview();
    }

    private void refreshStyleChips() {
        sizeChips.removeAllViews();
        String[] sizes = {"Nhỏ", "Vừa", "Lớn"};
        for (int i = 0; i < sizes.length; i++) {
            final int v = i;
            chip(sizeChips, sizes[i], style.size == v, x -> { style.size = v; refreshStyleChips(); renderPreview(); });
        }
        themeChips.removeAllViews();
        String[] themes = {"Theo máy", "Tối", "Sáng"};
        for (int i = 0; i < themes.length; i++) {
            final int v = i;
            chip(themeChips, themes[i], style.theme == v, x -> { style.theme = v; refreshStyleChips(); renderPreview(); });
        }
    }

    private void refreshLevels() {
        levelChips.removeAllViews();
        String[] notes = {"N5 · cơ bản", "N4 · sơ trung", "N3 · trung cấp"};
        for (int i = 0; i < Prefs.LEVELS.length; i++) {
            final String lv = Prefs.LEVELS[i];
            chip(levelChips, notes[i], levels.contains(lv), x -> {
                if (levels.contains(lv)) {
                    if (levels.size() == 1) { Toast.makeText(this, "Cần chọn ít nhất một cấp độ", Toast.LENGTH_SHORT).show(); return; }
                    levels.remove(lv);
                } else levels.add(lv);
                refreshLevels();
                renderPreview();
            });
        }
    }

    private void refreshIntervals() {
        intervalChips.removeAllViews();
        boolean preset = false;
        for (int m : Prefs.INTERVALS) {
            final int v = m;
            if (m == interval) preset = true;
            chip(intervalChips, Prefs.intervalLabel(m), m == interval, x -> { interval = v; refreshIntervals(); renderPreview(); });
        }
        chip(intervalChips, preset ? "Tuỳ chỉnh…" : "✎ " + Prefs.intervalLabel(interval), !preset, x -> pickInterval());
        intervalNote.setText(interval >= 1440
                ? "Mỗi ngày một từ mới. Bấm ⟳ trên widget để xem từ khác bất cứ lúc nào."
                : "Đổi từ mỗi " + Prefs.intervalLabel(interval) + ". Khi màn hình tắt, widget chờ đến lúc mở máy để tiết kiệm pin.");
    }

    /** Any interval from 1 minute to 24 hours: two wheels (hours, minutes). */
    private void pickInterval() {
        LinearLayout box = new LinearLayout(this);
        box.setGravity(Gravity.CENTER);
        box.setPadding(dp(16), dp(12), dp(16), dp(4));
        NumberPicker h = new NumberPicker(this), m = new NumberPicker(this);
        h.setMinValue(0); h.setMaxValue(24); h.setValue(Math.min(24, interval / 60));
        m.setMinValue(0); m.setMaxValue(59); m.setValue(interval >= 1440 ? 0 : interval % 60);
        h.setFormatter(v -> v + " giờ");
        m.setFormatter(v -> v + " phút");
        box.addView(h);
        TextView gap = new TextView(this);
        gap.setWidth(dp(16));
        box.addView(gap);
        box.addView(m);
        new AlertDialog.Builder(this, android.R.style.Theme_DeviceDefault_Dialog_Alert)
                .setTitle("Đổi từ mới sau")
                .setView(box)
                .setPositiveButton("Chọn", (dlg, which) -> {
                    int total = h.getValue() * 60 + m.getValue();
                    if (total < Prefs.MIN_INTERVAL) total = Prefs.MIN_INTERVAL;
                    interval = Math.min(Prefs.MAX_INTERVAL, total);
                    refreshIntervals();
                    renderPreview();
                })
                .setNegativeButton("Huỷ", null)
                .show();
    }

    private void refreshTimes() {
        timesBlock.setAlpha(notify ? 1f : 0.45f);
        timeChips.removeAllViews();
        Collections.sort(times);
        for (int i = 0; i < times.size(); i++) {
            final int index = i;
            final int t = times.get(i);
            TextView c = chip(timeChips, "⏰ " + Prefs.formatTime(t) + (times.size() > 1 ? "   ✕" : ""), true, null);
            c.setOnClickListener(v -> { if (notify) editTime(index); });
            if (times.size() > 1) {
                c.setOnLongClickListener(v -> { removeTime(index); return true; });
                // Tapping the ✕ end of the chip removes the time.
                c.setOnTouchListener((v, e) -> {
                    if (notify && e.getAction() == android.view.MotionEvent.ACTION_UP && e.getX() > v.getWidth() - dp(34)) {
                        removeTime(index);
                        return true;
                    }
                    return false;
                });
            }
        }
        addTimeButton.setVisibility(times.size() < Prefs.MAX_TIMES ? View.VISIBLE : View.GONE);
        addTimeButton.setEnabled(notify);
        timesNote.setText(times.size() >= Prefs.MAX_TIMES
                ? "Đã đủ " + Prefs.MAX_TIMES + " giờ nhắc. Chạm một giờ để sửa, chạm ✕ để xoá."
                : "Chạm một giờ để sửa" + (times.size() > 1 ? ", chạm ✕ để xoá" : "") + ". Tối đa " + Prefs.MAX_TIMES + " lần mỗi ngày, mỗi lần một từ khác.");
    }

    private void removeTime(int index) {
        if (times.size() <= 1 || index >= times.size()) return;
        times.remove(index);
        refreshTimes();
    }

    private void editTime(int index) {
        int t = times.get(index);
        new TimePickerDialog(this, android.R.style.Theme_DeviceDefault_Dialog_Alert, (tp, hh, mm) -> {
            int v = hh * 60 + mm;
            times.remove(index);
            if (!times.contains(v)) times.add(v);
            refreshTimes();
        }, t / 60, t % 60, true).show();
    }

    private void addTime() {
        if (!notify || times.size() >= Prefs.MAX_TIMES) return;
        int last = times.isEmpty() ? 20 * 60 : times.get(times.size() - 1);
        int suggest = (last + 180) % 1440;
        new TimePickerDialog(this, android.R.style.Theme_DeviceDefault_Dialog_Alert, (tp, hh, mm) -> {
            int v = hh * 60 + mm;
            if (times.contains(v)) { Toast.makeText(this, "Giờ này đã có", Toast.LENGTH_SHORT).show(); return; }
            times.add(v);
            refreshTimes();
        }, suggest / 60, suggest % 60, true).show();
    }

    private boolean notificationsAllowed() {
        // Also false when notifications are switched off in the system settings (any Android version).
        return getSystemService(NotificationManager.class).areNotificationsEnabled();
    }

    private void updatePermissionUi() {
        if (permissionNote == null) return;
        boolean show = notify && !notificationsAllowed();
        permissionNote.setVisibility(show ? View.VISIBLE : View.GONE);
        permissionButton.setVisibility(show ? View.VISIBLE : View.GONE);
    }

    private void requestNotificationPermission() {
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 7);
        } else openNotificationSettings();
    }

    private void openNotificationSettings() {
        Intent i = Build.VERSION.SDK_INT >= 26
                ? new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName())
                : new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", getPackageName(), null));
        startActivity(i);
    }

    /** Settings being edited are kept on rotation (configChanges in the manifest); only the preview depends on the width. */
    @Override
    public void onConfigurationChanged(Configuration config) {
        super.onConfigurationChanged(config);
        renderPreview();
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(requestCode, permissions, results);
        updatePermissionUi();
        if (finishAfterPermission) finish();
        // Refused twice: Android no longer shows the question, so the button would do nothing.
        else if (Build.VERSION.SDK_INT >= 33 && !notificationsAllowed()
                && !shouldShowRequestPermissionRationale(Manifest.permission.POST_NOTIFICATIONS)) openNotificationSettings();
    }

    /** Live preview: the same RemoteViews the widget uses, with the levels and display options being edited. */
    private void renderPreview() {
        if (preview == null) return;
        Set<String> saved = Prefs.levels(this);
        WordRepository.Word w;
        if (levels.equals(saved)) {
            w = WordRepository.forWidget(this);
        } else {
            // Temporarily apply the chosen levels for the preview only.
            Prefs.saveLevels(this, levels);
            w = WordRepository.forWidget(this);
            Prefs.saveLevels(this, saved);
        }
        int widthDp = (int) (getResources().getDisplayMetrics().widthPixels / getResources().getDisplayMetrics().density) - 36;
        int width = Math.min(widthDp, 380);
        RemoteViews rv = VocabWidgetProvider.build(this, w, width, 210, style);
        preview.removeAllViews();
        try {
            View v = rv.apply(this, preview);
            v.setClickable(false);
            FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(dp(width), dp(210));
            lp.gravity = Gravity.CENTER_HORIZONTAL;
            preview.addView(v, lp);
        } catch (RuntimeException e) {
            preview.addView(text("Không hiển thị được xem trước", 13, MUTED, false));
        }
    }

    private void save() {
        Prefs.save(this, levels, interval, notify, times, style);
        DailyWord.ensureScheduled(this);
        VocabWidgetProvider.ensureRotation(this);
        VocabWidgetProvider.refreshAll(this);
        String when = notify && !times.isEmpty() ? " · nhắc lúc " + TextUtils.join(", ", formatted()) : "";
        Toast.makeText(this, "Đã lưu" + when, Toast.LENGTH_SHORT).show();
        if (widgetId != AppWidgetManager.INVALID_APPWIDGET_ID) setResult(RESULT_OK, resultIntent());
        if (notify && Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            finishAfterPermission = true; // close once the user has answered the permission dialog
            requestNotificationPermission();
        } else {
            finish();
        }
    }

    private List<String> formatted() {
        List<String> out = new ArrayList<>();
        for (int t : times) out.add(Prefs.formatTime(t));
        return out;
    }
}

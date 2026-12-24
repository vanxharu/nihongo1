package app.nihongo.study.nativeapp;

import android.Manifest;
import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import android.text.TextUtils;

import java.util.Calendar;

/**
 * Daily vocabulary notifications at the times chosen in settings (default 20:00, up to 5 a day; within
 * {@link #WINDOW} of the time, no exact-alarm permission needed). Each reminder of the day shows a different word.
 * Scheduled at app start (DailyWordInit), when the widget is added, after reboot and when settings change.
 */
public class DailyWord extends BroadcastReceiver {
    static final String CHANNEL_ID = "daily_word";
    static final String ACTION_FIRE = "app.nihongo.study.nativeapp.DAILY_WORD";
    private static final int NOTIFICATION_ID = 2001;
    /** 10 minutes: the shortest window Android 12+ honours without the exact-alarm permission. */
    private static final long WINDOW = 10 * 60_000L;

    @Override
    public void onReceive(Context context, Intent intent) {
        String action = intent.getAction();
        if (ACTION_FIRE.equals(action)) {
            int slot = intent.getIntExtra("slot", 0);
            Prefs.setLastReminder(context, slot, System.currentTimeMillis());
            ensureScheduled(context); // the alarm is one-shot: book tomorrow's
            if (!Prefs.notifyEnabled(context)) return;
            // The illustration may need a download first: do the work off the main thread.
            PendingResult pending = goAsync();
            Context app = context.getApplicationContext();
            new Thread(() -> {
                try { notifyWord(app, slot); } finally { pending.finish(); }
            }).start();
        } else {
            // BOOT_COMPLETED, MY_PACKAGE_REPLACED, TIMEZONE_CHANGED
            ensureScheduled(context);
            VocabWidgetProvider.ensureRotation(context);
            VocabWidgetProvider.refreshAll(context);
        }
    }

    static void ensureChannel(Context context) {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager nm = context.getSystemService(NotificationManager.class);
        if (nm == null || nm.getNotificationChannel(CHANNEL_ID) != null) return;
        NotificationChannel ch = new NotificationChannel(CHANNEL_ID, "Từ vựng mỗi ngày", NotificationManager.IMPORTANCE_DEFAULT);
        ch.setDescription("Một từ vựng JLPT mỗi ngày, vào giờ bạn chọn trong cài đặt");
        nm.createNotificationChannel(ch);
    }

    /** Request codes 100 … 100+MAX_TIMES-1: one one-shot alarm per reminder time, booked again when it fires. */
    private static PendingIntent fireIntent(Context context, int slot) {
        Intent i = new Intent(context, DailyWord.class).setAction(ACTION_FIRE).putExtra("slot", slot);
        return PendingIntent.getBroadcast(context, 100 + slot, i,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static void ensureScheduled(Context context) {
        ensureChannel(context);
        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        // The single alarm of older versions (request code 1).
        am.cancel(PendingIntent.getBroadcast(context, 1, new Intent(context, DailyWord.class).setAction(ACTION_FIRE),
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        java.util.List<Integer> times = Prefs.notifyTimes(context);
        boolean on = Prefs.notifyEnabled(context);
        for (int slot = 0; slot < Prefs.MAX_TIMES; slot++) {
            PendingIntent pi = fireIntent(context, slot);
            if (!on || slot >= times.size()) { am.cancel(pi); continue; }
            int t = times.get(slot);
            Calendar next = Calendar.getInstance();
            next.set(Calendar.HOUR_OF_DAY, t / 60);
            next.set(Calendar.MINUTE, t % 60);
            next.set(Calendar.SECOND, 0);
            next.set(Calendar.MILLISECOND, 0);
            // A reminder still inside its window and not shown yet keeps today's turn: the app or widget may
            // start in between, and moving it to tomorrow would lose it.
            long at = next.getTimeInMillis(), now = System.currentTimeMillis();
            if (at + WINDOW <= now || (at <= now && Prefs.lastReminder(context, slot) >= at)) next.add(Calendar.DAY_OF_YEAR, 1);
            // Re-registering replaces the previous alarm (same PendingIntent), so this is safe to call often.
            am.setWindow(AlarmManager.RTC_WAKEUP, next.getTimeInMillis(), WINDOW, pi);
        }
    }

    private static void notifyWord(Context context, int slot) {
        if (Build.VERSION.SDK_INT >= 33 && context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED) return;
        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        WordRepository.Word w = WordRepository.ofTheDay(context, slot);
        if (nm == null || w == null) return;
        ensureChannel(context);
        w.download(context);

        String title = TextUtils.isEmpty(w.reading) ? w.word : w.word + "（" + w.reading + "）";
        StringBuilder body = new StringBuilder(w.meaning);
        if (!TextUtils.isEmpty(w.example)) {
            body.append("\n\n").append(w.example);
            if (!TextUtils.isEmpty(w.exampleVi)) body.append("\n").append(w.exampleVi);
        }
        String streak = ProfileKt.streakReminder(context.getSharedPreferences("profile", Context.MODE_PRIVATE).getString("user", null),
                Profile.Companion.vnDate(new java.util.Date()),
                Calendar.getInstance(java.util.TimeZone.getTimeZone("Asia/Ho_Chi_Minh")).get(Calendar.HOUR_OF_DAY));
        Notification.Builder b = Build.VERSION.SDK_INT >= 26
                ? new Notification.Builder(context, CHANNEL_ID)
                : new Notification.Builder(context);
        b.setSmallIcon(R.drawable.ic_notification_word)
                .setContentTitle(title)
                .setContentText(w.meaning)
                .setSubText(streak != null ? streak : w.level + " · Từ vựng mỗi ngày")
                .setShowWhen(true)
                .setStyle(new Notification.BigTextStyle().bigText(body.toString()))
                .setColor(0xFFF36A78)
                .setLargeIcon(w.image(context))
                .setAutoCancel(true)
                .setContentIntent(openWord(context, w, 3 + slot * 10));
        nm.notify(NOTIFICATION_ID + slot, b.build());
    }

    /** Opens Từ vựng at this word's card (the general list when there is no word). */
    static PendingIntent openWord(Context context, WordRepository.Word w, int requestCode) {
        Intent open = new Intent(context, MainActivity.class).putExtra("path", "/tango");
        if (w != null) open.putExtra("word", w.id);
        open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(context, requestCode, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** Opens the app on a tab ("/tango" opens Từ vựng). */
    static PendingIntent openApp(Context context, String path, int requestCode) {
        Intent open = new Intent(context, MainActivity.class).putExtra("path", path);
        open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(context, requestCode, open,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
}

package app.nihongo.study;

import android.content.BroadcastReceiver;

import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * One background thread for the native parts: parsing words.json (1.1 MB), decoding illustrations and
 * rendering the widget never run on the main thread, so the home screen and the app launch do not stutter.
 * A single thread also keeps widget updates in order.
 */
final class Bg {
    private static final ExecutorService EXEC = Executors.newSingleThreadExecutor(r -> {
        Thread t = new Thread(r, "poko-bg");
        t.setPriority(Thread.NORM_PRIORITY - 1);
        return t;
    });

    static void run(Runnable work) {
        EXEC.execute(work);
    }

    /** Runs a receiver's work off the main thread; the system keeps the process alive until it finishes. */
    static void run(BroadcastReceiver receiver, Runnable work) {
        BroadcastReceiver.PendingResult result = receiver.goAsync();
        EXEC.execute(() -> {
            try { work.run(); } finally { result.finish(); }
        });
    }

    private Bg() {}
}

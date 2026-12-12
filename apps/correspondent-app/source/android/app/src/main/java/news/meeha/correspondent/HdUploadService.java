package news.meeha.correspondent;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;

import androidx.core.app.NotificationCompat;
import androidx.core.app.ServiceCompat;

/**
 * r39 (site r58) — keeps the app alive while an HD original goes up.
 *
 * Field report (2026-12-11): a video sent at night still had no HD the next
 * evening. The HD file is sent by the app's own screens; when the phone puts
 * the app to sleep (screen off, another app in front) Android may stop it, and
 * the upload waits until the app is opened again.
 *
 * This is an Android "foreground service": while it runs, a notification shows
 * "HD পাঠানো হচ্ছে ৪৫%", the phone keeps the app awake (partial wake lock) and
 * does not stop it for memory. The upload itself is still done by the app's
 * screens (same resumable pieces as before), so nothing else changes.
 *
 * Swiping the app away from the recent-apps list still closes its screens.
 * Then this posts a notice "HD পাঠানো বাকি — চালু করতে ছুঁয়ে দিন", and a tap
 * opens the app, which carries on from the piece where it stopped.
 */
public class HdUploadService extends Service {

    static final String CHANNEL = "hd-upload";
    static final String CHANNEL_LEFT = "hd-left";
    static final int NOTE_ID = 4801;
    static final int NOTE_LEFT_ID = 4802;

    static final String ACTION_START = "news.meeha.correspondent.HD_START";
    static final String ACTION_UPDATE = "news.meeha.correspondent.HD_UPDATE";
    static final String ACTION_STOP = "news.meeha.correspondent.HD_STOP";

    private static volatile boolean running = false;
    private PowerManager.WakeLock wake;
    private String title = "HD ফাইল পাঠানো হচ্ছে";
    private String text = "";
    private int percent = -1;

    static boolean isRunning() {
        return running;
    }

    static void channels(Context c) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        NotificationChannel ch = new NotificationChannel(CHANNEL, "HD ভিডিও পাঠানো", NotificationManager.IMPORTANCE_LOW);
        ch.setDescription("আসল মানের ভিডিও পাঠানোর অগ্রগতি");
        ch.setShowBadge(false);
        nm.createNotificationChannel(ch);
        NotificationChannel left = new NotificationChannel(CHANNEL_LEFT, "HD পাঠানো বাকি", NotificationManager.IMPORTANCE_DEFAULT);
        left.setDescription("অ্যাপ বন্ধ হওয়ায় HD পাঠানো থেমে গেলে");
        nm.createNotificationChannel(left);
    }

    private PendingIntent openApp() {
        Intent i = new Intent(this, MainActivity.class);
        i.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0);
        return PendingIntent.getActivity(this, 0, i, flags);
    }

    private Notification build() {
        NotificationCompat.Builder b = new NotificationCompat.Builder(this, CHANNEL)
                .setSmallIcon(R.drawable.ic_stat_meeha)
                .setContentTitle(title)
                .setContentText(text)
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setSilent(true)
                .setCategory(NotificationCompat.CATEGORY_PROGRESS)
                .setContentIntent(openApp());
        if (percent >= 0) b.setProgress(100, Math.min(100, percent), false);
        else b.setProgress(0, 0, true);
        return b.build();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent != null ? intent.getAction() : null;
        if (intent != null) {
            if (intent.hasExtra("title")) title = intent.getStringExtra("title");
            if (intent.hasExtra("text")) text = intent.getStringExtra("text");
            if (intent.hasExtra("percent")) percent = intent.getIntExtra("percent", -1);
        }
        if (ACTION_STOP.equals(action)) {
            stopAll();
            return START_NOT_STICKY;
        }
        channels(this);
        if (!running) {
            try {
                int type = Build.VERSION.SDK_INT >= 29 ? ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC : 0;
                ServiceCompat.startForeground(this, NOTE_ID, build(), type);
            } catch (Exception e) {
                // Android refused (app not in front, or the daily limit for
                // this kind of service is used up): the upload still runs while
                // the app is open, as before.
                stopSelf();
                return START_NOT_STICKY;
            }
            running = true;
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) nm.cancel(NOTE_LEFT_ID);
            PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
            if (pm != null && wake == null) {
                wake = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "meeha:hd-upload");
                wake.setReferenceCounted(false);
                // never more than 3 hours at a time; the app renews it while it is still sending
                wake.acquire(3 * 60 * 60 * 1000L);
            }
        } else {
            if (wake != null) wake.acquire(3 * 60 * 60 * 1000L);
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) nm.notify(NOTE_ID, build());
        }
        return START_NOT_STICKY;
    }

    /** The app was swiped away: its screens (and the upload) are gone. Say so. */
    @Override
    public void onTaskRemoved(Intent rootIntent) {
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) {
            Notification n = new NotificationCompat.Builder(this, CHANNEL_LEFT)
                    .setSmallIcon(R.drawable.ic_stat_meeha)
                    .setContentTitle("HD পাঠানো বাকি")
                    .setContentText("অ্যাপ বন্ধ হওয়ায় থেমে গেছে। চালু করতে ছুঁয়ে দিন — যেখানে থেমেছে সেখান থেকে চলবে।")
                    .setStyle(new NotificationCompat.BigTextStyle().bigText("অ্যাপ বন্ধ হওয়ায় HD পাঠানো থেমে গেছে। চালু করতে ছুঁয়ে দিন — যেখানে থেমেছে সেখান থেকে চলবে।"))
                    .setAutoCancel(true)
                    .setContentIntent(openApp())
                    .build();
            nm.notify(NOTE_LEFT_ID, n);
        }
        stopAll();
        super.onTaskRemoved(rootIntent);
    }

    /** Android 15+: this kind of service may run 6 hours a day; stop cleanly when that is used up. */
    @Override
    public void onTimeout(int startId, int fgsType) {
        stopAll();
    }

    private void stopAll() {
        running = false;
        if (wake != null && wake.isHeld()) {
            try {
                wake.release();
            } catch (Exception ignored) {
                // already released
            }
        }
        wake = null;
        ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE);
        stopSelf();
    }

    @Override
    public void onDestroy() {
        running = false;
        if (wake != null && wake.isHeld()) {
            try {
                wake.release();
            } catch (Exception ignored) {
                // already released
            }
        }
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}

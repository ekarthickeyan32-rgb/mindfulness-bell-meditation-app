package com.zenbell.mindfulness;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.Vibrator;
import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Date;
import java.util.Locale;
import java.util.Random;

public class ZenBellService extends Service implements Runnable {
    public static final String ACTION_START = "com.zenbell.action.START";
    public static final String ACTION_UPDATE = "com.zenbell.action.UPDATE";
    public static final String ACTION_STOP = "com.zenbell.action.STOP";
    public static final String ACTION_ALARM_FIRED = "com.zenbell.action.ALARM_FIRED";
    public static final String CHANNEL_ID = "zenbell_notification_channel";

    private PowerManager.WakeLock wakeLock;
    private Handler timerHandler;
    private SharedPreferences prefs;
    private long nextChimeTimeMs = 0;

    @Override
    public void onCreate() {
        super.onCreate();
        prefs = getSharedPreferences("zenbell_prefs", MODE_PRIVATE);
        timerHandler = new Handler(Looper.getMainLooper());

        PowerManager powerManager = (PowerManager) getSystemService(Context.POWER_SERVICE);
        if (powerManager != null) {
            wakeLock = powerManager.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "ZenBell::WakeLock");
            wakeLock.acquire(24 * 60 * 60 * 1000L); // 24 hours
        }

        createNotificationChannel();
        startForeground(1001, buildNotification("ZenBell Active", "Mindfulness bell running in background"));
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                CHANNEL_ID,
                "ZenBell Mindfulness Reminders",
                NotificationManager.IMPORTANCE_LOW
            );
            channel.setDescription("Background mindfulness timer and bell chimes");
            NotificationManager manager = getSystemService(NotificationManager.class);
            if (manager != null) {
                manager.createNotificationChannel(channel);
            }
        }
    }

    private Notification buildNotification(String title, String content) {
        Intent notificationIntent = new Intent(this, MainActivity.class);
        notificationIntent.setFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent pendingIntent = PendingIntent.getActivity(
            this,
            0,
            notificationIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        Notification.Builder builder;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            builder = new Notification.Builder(this, CHANNEL_ID);
        } else {
            builder = new Notification.Builder(this);
        }

        return builder
            .setContentTitle(title)
            .setContentText(content)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentIntent(pendingIntent)
            .setOngoing(true)
            .build();
    }

    private void updateNotification(String title, String content) {
        NotificationManager manager = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager != null) {
            manager.notify(1001, buildNotification(title, content));
        }
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null) {
            String action = intent.getAction();
            if (ACTION_STOP.equals(action)) {
                cancelAlarm();
                stopSelf();
                return START_NOT_STICKY;
            }

            if (ACTION_ALARM_FIRED.equals(action)) {
                onTimerFired();
                return START_STICKY;
            }

            if (intent.hasExtra("enabled")) {
                prefs.edit()
                    .putBoolean("enabled", intent.getBooleanExtra("enabled", true))
                    .putInt("intervalMinutes", intent.getIntExtra("intervalMinutes", 5))
                    .putString("sound", intent.getStringExtra("sound"))
                    .putFloat("volume", intent.getFloatExtra("volume", 1.0f))
                    .putInt("repeats", intent.getIntExtra("repeats", 1))
                    .putBoolean("quietEnabled", intent.getBooleanExtra("quietEnabled", true))
                    .putString("quietStart", intent.getStringExtra("quietStart"))
                    .putString("quietEnd", intent.getStringExtra("quietEnd"))
                    .putBoolean("isRandom", intent.getBooleanExtra("isRandom", false))
                    .putInt("randomMin", intent.getIntExtra("randomMin", 2))
                    .putInt("randomMax", intent.getIntExtra("randomMax", 10))
                    .putBoolean("respectSilent", intent.getBooleanExtra("respectSilent", true))
                    .apply();
            }
        }

        scheduleNextBell();
        return START_STICKY;
    }

    private void scheduleNextBell() {
        timerHandler.removeCallbacks(this);

        boolean enabled = prefs.getBoolean("enabled", true);
        if (!enabled) {
            cancelAlarm();
            updateNotification("ZenBell Paused", "Tap to open and resume mindfulness chimes");
            return;
        }

        int intervalMins = Math.max(1, prefs.getInt("intervalMinutes", 5));
        boolean isRandom = prefs.getBoolean("isRandom", false);
        long nowMs = System.currentTimeMillis();
        long targetChimeTimeMs;

        if (isRandom) {
            int rMin = prefs.getInt("randomMin", 2);
            int rMax = prefs.getInt("randomMax", 10);
            int randomDelayMins = rMin + new Random().nextInt(Math.max(1, rMax - rMin + 1));
            targetChimeTimeMs = nowMs + randomDelayMins * 60 * 1000L;
        } else {
            // Clock-aligned fixed intervals: 5m -> :00, :05, :10, :15, :20, :25, :30...
            Calendar cal = Calendar.getInstance();
            cal.setTimeInMillis(nowMs);
            cal.set(Calendar.SECOND, 0);
            cal.set(Calendar.MILLISECOND, 0);

            int curTotalMins = cal.get(Calendar.HOUR_OF_DAY) * 60 + cal.get(Calendar.MINUTE);
            int nextTotalMins = ((curTotalMins / intervalMins) + 1) * intervalMins;

            int nextHour = (nextTotalMins / 60) % 24;
            int nextMin = nextTotalMins % 60;

            Calendar targetCal = Calendar.getInstance();
            targetCal.setTimeInMillis(nowMs);
            targetCal.set(Calendar.HOUR_OF_DAY, nextHour);
            targetCal.set(Calendar.MINUTE, nextMin);
            targetCal.set(Calendar.SECOND, 0);
            targetCal.set(Calendar.MILLISECOND, 0);

            if (nextTotalMins >= 1440 || targetCal.getTimeInMillis() <= nowMs) {
                if (nextTotalMins >= 1440) {
                    targetCal.add(Calendar.DAY_OF_YEAR, 1);
                } else {
                    targetCal.add(Calendar.MINUTE, intervalMins);
                }
            }
            targetChimeTimeMs = targetCal.getTimeInMillis();
        }

        // If target falls within quiet hours, defer to wake-up time
        if (isInQuietHours(targetChimeTimeMs)) {
            targetChimeTimeMs = getNextWakeUpTimeMs(targetChimeTimeMs);
        }

        nextChimeTimeMs = targetChimeTimeMs;
        long delayMs = Math.max(1000L, nextChimeTimeMs - System.currentTimeMillis());

        SimpleDateFormat sdf = new SimpleDateFormat("hh:mm a", Locale.getDefault());
        String nextTimeStr = sdf.format(new Date(nextChimeTimeMs));
        if (isInQuietHours(nowMs)) {
            updateNotification("ZenBell (Quiet Hours)", "Rest mode • Chimes resume at " + nextTimeStr);
        } else {
            updateNotification("ZenBell Active", "Every " + intervalMins + " min • Next chime at " + nextTimeStr);
        }

        // 1. In-process Handler for responsive timing when app is foreground
        timerHandler.postDelayed(this, delayMs);

        // 2. Hardware AlarmManager (wakes CPU even when app is closed / phone in deep sleep)
        setSystemAlarm(nextChimeTimeMs);
    }

    private void setSystemAlarm(long triggerTimeMs) {
        try {
            AlarmManager am = (AlarmManager) getSystemService(Context.ALARM_SERVICE);
            if (am == null) return;

            Intent alarmIntent = new Intent(this, ZenBellAlarmReceiver.class);
            alarmIntent.setAction(ZenBellAlarmReceiver.ACTION_CHIME_ALARM);
            PendingIntent pi = PendingIntent.getBroadcast(
                this,
                1002,
                alarmIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
            );

            Intent showIntent = new Intent(this, MainActivity.class);
            showIntent.setFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            PendingIntent showPi = PendingIntent.getActivity(
                this,
                1003,
                showIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
            );

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                am.setAlarmClock(new AlarmManager.AlarmClockInfo(triggerTimeMs, showPi), pi);
            } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerTimeMs, pi);
            } else {
                am.setExact(AlarmManager.RTC_WAKEUP, triggerTimeMs, pi);
            }
        } catch (Exception e) {
            e.printStackTrace();
        }
    }

    private void cancelAlarm() {
        try {
            AlarmManager am = (AlarmManager) getSystemService(Context.ALARM_SERVICE);
            if (am != null) {
                Intent alarmIntent = new Intent(this, ZenBellAlarmReceiver.class);
                alarmIntent.setAction(ZenBellAlarmReceiver.ACTION_CHIME_ALARM);
                PendingIntent pi = PendingIntent.getBroadcast(
                    this,
                    1002,
                    alarmIntent,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
                );
                am.cancel(pi);
            }
        } catch (Exception ignored) {}
    }

    @Override
    public void run() {
        onTimerFired();
    }

    private void onTimerFired() {
        boolean enabled = prefs.getBoolean("enabled", true);
        if (enabled && !isInQuietHours()) {
            boolean respectSilent = prefs.getBoolean("respectSilent", true);
            boolean inSilent = AudioPlaybackTask.isDeviceInSilent(this);

            if (respectSilent && inSilent) {
                SimpleDateFormat sdf = new SimpleDateFormat("hh:mm a", Locale.getDefault());
                updateNotification("ZenBell (Silent Mode Active)", "Chime at " + sdf.format(new Date()) + " kept silent");
            } else {
                String sound = prefs.getString("sound", "gong");
                float volume = prefs.getFloat("volume", 1.0f);
                int repeats = prefs.getInt("repeats", 1);

                // Play authentic studio meditation audio in background
                playChimeSound(this, sound, volume, repeats, false);

                // Gentle haptic vibration (only if not silent)
                vibrateDevice();

                SimpleDateFormat sdf = new SimpleDateFormat("hh:mm a", Locale.getDefault());
                updateNotification("🔔 Bell Chimed (" + sdf.format(new Date()) + ")", "Scheduling next chime...");
            }
        }

        // Loop next interval
        scheduleNextBell();
    }

    private boolean isInQuietHours() {
        return isInQuietHours(System.currentTimeMillis());
    }

    private boolean isInQuietHours(long timeMs) {
        boolean quietEnabled = prefs.getBoolean("quietEnabled", true);
        if (!quietEnabled) return false;

        String qStart = prefs.getString("quietStart", "22:00");
        String qEnd = prefs.getString("quietEnd", "07:00");

        try {
            String[] sParts = qStart.split(":");
            String[] eParts = qEnd.split(":");
            int sMins = Integer.parseInt(sParts[0]) * 60 + Integer.parseInt(sParts[1]);
            int eMins = Integer.parseInt(eParts[0]) * 60 + Integer.parseInt(eParts[1]);

            Calendar cal = Calendar.getInstance();
            cal.setTimeInMillis(timeMs);
            int curMins = cal.get(Calendar.HOUR_OF_DAY) * 60 + cal.get(Calendar.MINUTE);

            if (sMins < eMins) {
                return curMins >= sMins && curMins < eMins;
            } else {
                return curMins >= sMins || curMins < eMins;
            }
        } catch (Exception e) {
            return false;
        }
    }

    private long getNextWakeUpTimeMs(long referenceTimeMs) {
        String qEnd = prefs.getString("quietEnd", "07:00");
        try {
            String[] eParts = qEnd.split(":");
            int eH = Integer.parseInt(eParts[0]);
            int eM = Integer.parseInt(eParts[1]);

            Calendar cal = Calendar.getInstance();
            cal.setTimeInMillis(referenceTimeMs);
            cal.set(Calendar.HOUR_OF_DAY, eH);
            cal.set(Calendar.MINUTE, eM);
            cal.set(Calendar.SECOND, 0);
            cal.set(Calendar.MILLISECOND, 0);

            if (cal.getTimeInMillis() <= System.currentTimeMillis()) {
                cal.add(Calendar.DAY_OF_YEAR, 1);
            }
            return cal.getTimeInMillis();
        } catch (Exception e) {
            return referenceTimeMs + 60 * 60 * 1000L;
        }
    }

    private void vibrateDevice() {
        try {
            Vibrator v = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
            if (v != null && v.hasVibrator()) {
                v.vibrate(new long[]{0, 180, 100, 180}, -1);
            }
        } catch (Exception ignored) {}
    }

    public static void playChimeSound(Context context, String soundType, float masterVol, int repeats, boolean isManualPreview) {
        if (context == null) return;
        Thread chimeThread = new Thread(new AudioPlaybackTask(context, soundType, masterVol, repeats, isManualPreview));
        chimeThread.start();
    }

    @Override
    public void onTaskRemoved(Intent rootIntent) {
        super.onTaskRemoved(rootIntent);
        // User closed/swiped the app from Recents!
        // Schedule next exact alarm immediately so background execution never stops
        scheduleNextBell();
    }

    @Override
    public void onDestroy() {
        timerHandler.removeCallbacks(this);
        // Do NOT cancel alarm so background chimes continue even if service is destroyed
        if (wakeLock != null && wakeLock.isHeld()) {
            try {
                wakeLock.release();
            } catch (Exception ignored) {}
        }
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}

package com.zenbell.mindfulness;

import android.app.NotificationManager;
import android.content.Context;
import android.content.SharedPreferences;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.os.Build;

public class AudioPlaybackTask implements Runnable {
    private final Context context;
    private final String soundType;
    private final float masterVol;
    private final int repeats;
    private final boolean isManualPreview;

    public AudioPlaybackTask(Context context, String soundType, float masterVol, int repeats) {
        this(context, soundType, masterVol, repeats, false);
    }

    public AudioPlaybackTask(Context context, String soundType, float masterVol, int repeats, boolean isManualPreview) {
        this.context = context;
        this.soundType = soundType;
        this.masterVol = masterVol;
        this.repeats = repeats;
        this.isManualPreview = isManualPreview;
    }

    public static boolean isDeviceInSilent(Context context) {
        if (context == null) return false;
        try {
            AudioManager audioManager = (AudioManager) context.getSystemService(Context.AUDIO_SERVICE);
            if (audioManager != null) {
                int ringerMode = audioManager.getRingerMode();
                if (ringerMode == AudioManager.RINGER_MODE_SILENT || ringerMode == AudioManager.RINGER_MODE_VIBRATE) {
                    return true;
                }
                int musicVol = audioManager.getStreamVolume(AudioManager.STREAM_MUSIC);
                if (musicVol == 0) {
                    return true;
                }
            }

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                NotificationManager notifManager = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
                if (notifManager != null) {
                    int filter = notifManager.getCurrentInterruptionFilter();
                    if (filter == NotificationManager.INTERRUPTION_FILTER_NONE ||
                        filter == NotificationManager.INTERRUPTION_FILTER_ALARMS ||
                        filter == NotificationManager.INTERRUPTION_FILTER_PRIORITY) {
                        return true;
                    }
                }
            }
        } catch (Exception ignored) {}
        return false;
    }

    @Override
    public void run() {
        if (context == null) return;

        // If not manual preview, check if silent mode should mute the bell
        if (!isManualPreview) {
            SharedPreferences prefs = context.getSharedPreferences("zenbell_prefs", Context.MODE_PRIVATE);
            boolean respectSilent = prefs.getBoolean("respectSilent", true);
            if (respectSilent && isDeviceInSilent(context)) {
                return; // Device is on Silent/Vibrate/DND: Stay completely silent!
            }
        }

        try {
            int resId = R.raw.bell_chime;
            if ("healing".equals(soundType) || "tibetan".equals(soundType)) {
                resId = R.raw.healing_bell;
            } else if ("temple".equals(soundType) || "japanese".equals(soundType)) {
                resId = R.raw.temple_bell;
            } else if ("om".equals(soundType) || "gong".equals(soundType)) {
                resId = R.raw.om_bell;
            } else {
                resId = R.raw.bell_chime;
            }

            for (int r = 0; r < repeats; r++) {
                final MediaPlayer mp = MediaPlayer.create(context, resId);
                if (mp != null) {
                    float v = Math.max(0.1f, Math.min(1.0f, masterVol));
                    mp.setVolume(v, v);
                    mp.start();
                    int duration = mp.getDuration();
                    Thread.sleep(Math.max(2000, duration > 0 ? duration : 3500));
                    try {
                        mp.stop();
                        mp.release();
                    } catch (Exception ignored) {}
                }
            }
        } catch (Exception e) {
            e.printStackTrace();
        }
    }
}

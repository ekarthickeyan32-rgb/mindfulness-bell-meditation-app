package com.zenbell.mindfulness;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.os.PowerManager;

public class ZenBellAlarmReceiver extends BroadcastReceiver {
    public static final String ACTION_CHIME_ALARM = "com.zenbell.action.CHIME_ALARM";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (context == null) return;

        PowerManager pm = (PowerManager) context.getSystemService(Context.POWER_SERVICE);
        PowerManager.WakeLock wl = null;
        if (pm != null) {
            wl = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "ZenBell::AlarmWakeLock");
            wl.acquire(20000L); // 20 seconds
        }

        try {
            Intent serviceIntent = new Intent(context, ZenBellService.class);
            serviceIntent.setAction(ZenBellService.ACTION_ALARM_FIRED);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                context.startForegroundService(serviceIntent);
            } else {
                context.startService(serviceIntent);
            }
        } catch (Exception e) {
            e.printStackTrace();
        } finally {
            if (wl != null && wl.isHeld()) {
                try {
                    wl.release();
                } catch (Exception ignored) {}
            }
        }
    }
}

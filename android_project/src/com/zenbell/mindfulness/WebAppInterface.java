package com.zenbell.mindfulness;

import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.webkit.JavascriptInterface;

public class WebAppInterface {
    private Context context;

    public WebAppInterface(Context context) {
        this.context = context;
    }

    @JavascriptInterface
    public void updateSchedule(int intervalMinutes, String soundType, float volume, int repeats,
                               boolean isEnabled, boolean quietEnabled, String quietStart,
                               String quietEnd, boolean isRandom, int randomMin, int randomMax,
                               boolean respectSilent) {
        if (context == null) return;
        Intent intent = new Intent(context, ZenBellService.class);
        intent.setAction(ZenBellService.ACTION_UPDATE);
        intent.putExtra("enabled", isEnabled);
        intent.putExtra("intervalMinutes", intervalMinutes);
        intent.putExtra("sound", soundType);
        intent.putExtra("volume", volume);
        intent.putExtra("repeats", repeats);
        intent.putExtra("quietEnabled", quietEnabled);
        intent.putExtra("quietStart", quietStart);
        intent.putExtra("quietEnd", quietEnd);
        intent.putExtra("isRandom", isRandom);
        intent.putExtra("randomMin", randomMin);
        intent.putExtra("randomMax", randomMax);
        intent.putExtra("respectSilent", respectSilent);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            context.startForegroundService(intent);
        } else {
            context.startService(intent);
        }
    }

    // Overload for backwards compatibility
    @JavascriptInterface
    public void updateSchedule(int intervalMinutes, String soundType, float volume, int repeats,
                               boolean isEnabled, boolean quietEnabled, String quietStart,
                               String quietEnd, boolean isRandom, int randomMin, int randomMax) {
        updateSchedule(intervalMinutes, soundType, volume, repeats, isEnabled, quietEnabled, quietStart, quietEnd, isRandom, randomMin, randomMax, true);
    }

    @JavascriptInterface
    public void testChime(String soundType, float volume, int repeats) {
        // Manual bell strike preview
        ZenBellService.playChimeSound(context, soundType, volume, repeats, true);
    }
}

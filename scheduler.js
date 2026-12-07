/**
 * ZenBell - Smart Interval & Background Scheduler
 * Supports clock-aligned 1m, 2m, 3m, 4m, 5m, 10m, 15m, 20m, 25m, 30m, 45m, 60m schedules,
 * random surprise windows, quiet sleep hours, and live countdowns.
 */

const BellScheduler = (() => {
  const STORAGE_KEY = 'zenbell_config_v2';

  const DEFAULT_CONFIG = {
    enabled: true,
    sound: 'gong',
    volume: 1.0,
    repeats: 1,
    mode: 'fixed', // 'fixed' or 'random'
    intervalMinutes: 5,
    randomMin: 2,
    randomMax: 10,
    quietHoursEnabled: true,
    quietStart: '22:00',
    quietEnd: '07:00',
    respectSilent: true
  };

  let config = { ...DEFAULT_CONFIG };
  let nextBellTime = null;
  let timerId = null;
  let onTickCallback = null;
  let onBellCallback = null;

  function init(onTick, onBell) {
    onTickCallback = onTick;
    onBellCallback = onBell;
    loadConfig();

    if (config.enabled) {
      calculateNextBell();
    }

    startTimerLoop();
  }

  function loadConfig() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        // Clean out legacy activeHours if present
        delete parsed.activeHoursEnabled;
        delete parsed.activeStart;
        delete parsed.activeEnd;
        config = { ...DEFAULT_CONFIG, ...parsed };
      }
    } catch (e) {
      config = { ...DEFAULT_CONFIG };
    }
  }

  function saveConfig() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
    } catch (e) {}

    // Notify Android native bridge if available for background execution
    syncToAndroidBridge();
  }

  function syncToAndroidBridge() {
    if (window.AndroidBridge && typeof window.AndroidBridge.updateSchedule === 'function') {
      try {
        window.AndroidBridge.updateSchedule(
          parseInt(config.intervalMinutes, 10),
          config.sound,
          parseFloat(config.volume),
          parseInt(config.repeats, 10),
          !!config.enabled,
          !!config.quietHoursEnabled,
          config.quietStart || '22:00',
          config.quietEnd || '07:00',
          config.mode === 'random',
          parseInt(config.randomMin, 10),
          parseInt(config.randomMax, 10),
          config.respectSilent !== false
        );
      } catch (e) {
        console.warn('AndroidBridge call failed:', e);
      }
    }
  }

  function updateConfig(newSettings) {
    config = { ...config, ...newSettings };
    saveConfig();
    if (config.enabled) {
      calculateNextBell();
    } else {
      nextBellTime = null;
    }
    notifyTick();
  }

  function getConfig() {
    return { ...config };
  }

  // Determine if a given date is inside quiet hours
  function isQuietHour(date = new Date()) {
    if (!config.quietHoursEnabled) return false;
    const currentMins = date.getHours() * 60 + date.getMinutes();

    const [qStartH, qStartM] = config.quietStart.split(':').map(Number);
    const [qEndH, qEndM] = config.quietEnd.split(':').map(Number);

    const startMins = qStartH * 60 + qStartM;
    const endMins = qEndH * 60 + qEndM;

    if (startMins < endMins) {
      return currentMins >= startMins && currentMins < endMins;
    } else {
      // Over midnight, e.g. 21:00 to 07:00
      return currentMins >= startMins || currentMins < endMins;
    }
  }

  function getNextWakeUpTime(referenceDate = new Date()) {
    const [qEndH, qEndM] = config.quietEnd.split(':').map(Number);
    const wakeUp = new Date(referenceDate);
    wakeUp.setHours(qEndH, qEndM, 0, 0);
    const now = new Date();
    if (wakeUp.getTime() <= now.getTime()) {
      wakeUp.setDate(wakeUp.getDate() + 1);
    }
    return wakeUp;
  }

  function calculateNextBell() {
    const now = new Date();

    // If currently inside quiet hours, next chime is when waking up
    if (isQuietHour(now)) {
      nextBellTime = getNextWakeUpTime(now);
      return;
    }

    let candidate;

    if (config.mode === 'random') {
      const min = Math.min(config.randomMin, config.randomMax);
      const max = Math.max(config.randomMin, config.randomMax);
      const delayMinutes = Math.floor(min + Math.random() * (max - min + 1));
      candidate = new Date(now.getTime() + delayMinutes * 60 * 1000);
      candidate.setSeconds(0, 0);
    } else {
      // Clock-aligned fixed intervals:
      // When interval is 5 min, chime triggers on clean clock multiples:
      // :00, :05, :10, :15, :20, :25, :30, :35, :40, :45, :50, :55
      const interval = Math.max(1, parseInt(config.intervalMinutes, 10) || 5);
      const curTotalMins = now.getHours() * 60 + now.getMinutes();
      const nextTotalMins = (Math.floor(curTotalMins / interval) + 1) * interval;

      const nextHour = Math.floor(nextTotalMins / 60) % 24;
      const nextMin = nextTotalMins % 60;

      candidate = new Date(now);
      candidate.setHours(nextHour, nextMin, 0, 0);

      if (nextTotalMins >= 1440 || candidate.getTime() <= now.getTime()) {
        if (nextTotalMins >= 1440) {
          candidate.setDate(candidate.getDate() + 1);
        } else {
          candidate.setTime(candidate.getTime() + interval * 60 * 1000);
        }
      }
    }

    // If candidate falls into quiet hours, adjust to wake up time
    if (isQuietHour(candidate)) {
      candidate = getNextWakeUpTime(candidate);
    }

    nextBellTime = candidate;
  }

  function startTimerLoop() {
    if (timerId) clearInterval(timerId);
    timerId = setInterval(() => {
      checkTime();
    }, 1000);
  }

  function checkTime() {
    const now = new Date();

    if (config.enabled && nextBellTime) {
      const remainingMs = nextBellTime.getTime() - now.getTime();

      if (remainingMs <= 0) {
        // Bell Trigger Time!
        if (!isQuietHour(now)) {
          triggerBell();
        }
        calculateNextBell();
      }
    }

    notifyTick();
  }

  function triggerBell() {
    BellAudio.playBell(config.sound, config.volume, config.repeats);
    if (typeof onBellCallback === 'function') {
      onBellCallback(config);
    }
  }

  function notifyTick() {
    if (typeof onTickCallback !== 'function') return;

    const now = new Date();
    const inQuiet = isQuietHour(now);

    let remainingSeconds = 0;
    if (config.enabled && nextBellTime) {
      remainingSeconds = Math.max(0, Math.round((nextBellTime.getTime() - now.getTime()) / 1000));
    }

    const minutes = Math.floor(remainingSeconds / 60);
    const seconds = remainingSeconds % 60;
    const formattedRemaining = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;

    const nextBellFormatted = nextBellTime
      ? nextBellTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      : null;

    onTickCallback({
      enabled: config.enabled,
      nextBellTime,
      nextBellFormatted,
      remainingSeconds,
      formattedRemaining,
      inQuiet,
      isQuiet: inQuiet,
      statusMessage: !config.enabled
        ? 'Bell Schedule Paused'
        : inQuiet
        ? 'Quiet Hours Active (Silent)'
        : 'Active & Mindful'
    });
  }

  return {
    init,
    getConfig,
    updateConfig,
    calculateNextBell,
    triggerBell,
    isQuietHour,
    syncToAndroidBridge
  };
})();

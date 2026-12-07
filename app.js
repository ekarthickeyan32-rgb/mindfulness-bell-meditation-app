/**
 * ZenBell - App Controller & User Interactions
 * Pure Mindfulness Bell with no journal, no breathing animations, and no streaks.
 * Features 1m, 2m, 3m, 4m, 5m, 10m+ intervals and background service integration.
 */

(() => {
  let touchZoneEl;
  let strikingTimeout = null;

  function initApp() {
    touchZoneEl = document.getElementById('bellTouchZone');

    // 1. Initialize Bell Scheduler
    BellScheduler.init(handleTick, handleAutoBell);

    // 2. Sync UI to initial loaded config
    syncUiFromConfig(BellScheduler.getConfig());

    // 3. Attach Event Listeners
    setupEventListeners();

    // 4. Initial Android native service sync
    BellScheduler.syncToAndroidBridge();
  }

  function handleTick(data) {
    const { formattedRemaining, nextBellFormatted, isQuiet, enabled } = data;

    // Countdown Display
    const timerEl = document.getElementById('countdownTimer');
    const subEl = document.getElementById('nextTimeSub');
    const statusPill = document.getElementById('statusPill');
    const statusMsg = document.getElementById('statusMessage');

    if (!enabled) {
      if (timerEl) timerEl.textContent = 'PAUSED';
      if (subEl) subEl.textContent = 'Master switch is OFF';
      if (statusPill) {
        statusPill.className = 'status-pill paused';
      }
      if (statusMsg) statusMsg.textContent = 'Chimes Paused';
      return;
    }

    if (isQuiet) {
      if (timerEl) timerEl.textContent = 'REST';
      if (subEl) subEl.textContent = `Quiet Hours (Resumes at ${nextBellFormatted || BellScheduler.getConfig().quietEnd})`;
      if (statusPill) {
        statusPill.className = 'status-pill quiet';
      }
      if (statusMsg) statusMsg.textContent = 'Quiet Hours (Silent Mode)';
      return;
    }

    // Active Running State
    if (timerEl) timerEl.textContent = formattedRemaining || '--:--';
    if (subEl) subEl.textContent = nextBellFormatted ? `Next chime at ${nextBellFormatted}` : 'Scheduled';
    if (statusPill) {
      statusPill.className = 'status-pill';
    }
    if (statusMsg) statusMsg.textContent = 'Mindfulness Bell Active';
  }

  function handleAutoBell(data) {
    const config = BellScheduler.getConfig();
    triggerBellStrike(config.sound, config.volume, config.repeats);
  }

  function triggerBellStrike(sound, volume, repeats) {
    // 1. Play synthesized acoustic chime (enhanced loudness & harmonics)
    BellAudio.playBell(sound, volume, repeats);

    // 2. Trigger ripple animation
    if (touchZoneEl) {
      touchZoneEl.classList.remove('striking');
      void touchZoneEl.offsetWidth; // reflow
      touchZoneEl.classList.add('striking');

      if (strikingTimeout) clearTimeout(strikingTimeout);
      strikingTimeout = setTimeout(() => {
        if (touchZoneEl) touchZoneEl.classList.remove('striking');
      }, 3500);
    }

    // 3. Haptic feedback on mobile devices
    if (window.navigator && window.navigator.vibrate) {
      try {
        window.navigator.vibrate([180, 80, 180]);
      } catch (e) {}
    }
  }

  function syncUiFromConfig(cfg) {
    // Master Switch
    const masterToggle = document.getElementById('masterToggle');
    const masterStatusText = document.getElementById('masterStatusText');
    if (masterToggle) masterToggle.checked = !!cfg.enabled;
    if (masterStatusText) masterStatusText.textContent = cfg.enabled ? 'ON' : 'OFF';

    // Tone Chips
    document.querySelectorAll('.tone-chip').forEach(chip => {
      const isCur = chip.getAttribute('data-sound') === cfg.sound;
      chip.classList.toggle('active', isCur);
    });
    updateToneBadge(cfg.sound);

    // Mode Toggle
    const isFixed = cfg.mode === 'fixed';
    const btnFixed = document.getElementById('btnModeFixed');
    const btnRandom = document.getElementById('btnModeRandom');
    const fixedGroup = document.getElementById('fixedIntervalGroup');
    const randomGroup = document.getElementById('randomIntervalGroup');

    if (btnFixed) btnFixed.classList.toggle('active', isFixed);
    if (btnRandom) btnRandom.classList.toggle('active', !isFixed);
    if (fixedGroup) fixedGroup.classList.toggle('hidden', !isFixed);
    if (randomGroup) randomGroup.classList.toggle('hidden', isFixed);

    // Interval Pills (1m, 2m, 3m, 4m, 5m, 10m...)
    document.querySelectorAll('.interval-pills .pill').forEach(pill => {
      const mins = parseInt(pill.getAttribute('data-minutes'), 10);
      pill.classList.toggle('active', mins === cfg.intervalMinutes);
    });

    // Random Selects
    const minSel = document.getElementById('randomMinSelect');
    const maxSel = document.getElementById('randomMaxSelect');
    if (minSel) minSel.value = cfg.randomMin;
    if (maxSel) maxSel.value = cfg.randomMax;

    // Quiet Hours
    const quietToggle = document.getElementById('quietToggle');
    const quietStart = document.getElementById('quietStartTime');
    const quietEnd = document.getElementById('quietEndTime');
    if (quietToggle) quietToggle.checked = !!cfg.quietHoursEnabled;
    if (quietStart) quietStart.value = cfg.quietStart;
    if (quietEnd) quietEnd.value = cfg.quietEnd;

    // Respect Silent Mode
    const respectSilentToggle = document.getElementById('respectSilentToggle');
    if (respectSilentToggle) respectSilentToggle.checked = cfg.respectSilent !== false;

    // Volume & Repeats
    const volSlider = document.getElementById('volumeSlider');
    const volLabel = document.getElementById('volumeValueLabel');
    if (volSlider) volSlider.value = cfg.volume;
    if (volLabel) volLabel.textContent = `${Math.round(cfg.volume * 100)}%`;

    document.querySelectorAll('.repeat-btn').forEach(btn => {
      const r = parseInt(btn.getAttribute('data-repeats'), 10);
      btn.classList.toggle('active', r === cfg.repeats);
    });
  }

  function updateToneBadge(soundKey) {
    const badge = document.getElementById('currentToneBadge');
    if (!badge) return;
    const names = {
      gong: 'Meditation Gong',
      chime: 'Meditation Chime',
      tibetan: 'Tibetan Bowl',
      japanese: 'Bonshō Bell',
      tingsha: 'Meditation Chime'
    };
    badge.textContent = names[soundKey] || 'Meditation Gong';
  }

  function setupEventListeners() {
    // 1. Central Bell Touch Zone
    if (touchZoneEl) {
      touchZoneEl.addEventListener('click', () => {
        const cfg = BellScheduler.getConfig();
        triggerBellStrike(cfg.sound, cfg.volume, cfg.repeats);
      });
    }

    // 2. Master ON/OFF Switch
    const masterToggle = document.getElementById('masterToggle');
    if (masterToggle) {
      masterToggle.addEventListener('change', (e) => {
        const enabled = e.target.checked;
        const masterStatusText = document.getElementById('masterStatusText');
        if (masterStatusText) masterStatusText.textContent = enabled ? 'ON' : 'OFF';
        BellScheduler.updateConfig({ enabled });
      });
    }

    // 3. Acoustic Tone Selection
    document.querySelectorAll('.tone-chip').forEach(chip => {
      chip.addEventListener('click', () => {
        const soundKey = chip.getAttribute('data-sound');
        document.querySelectorAll('.tone-chip').forEach(c => c.classList.remove('active'));
        chip.classList.add('active');
        updateToneBadge(soundKey);
        BellScheduler.updateConfig({ sound: soundKey });

        // Preview sound on selection
        const cfg = BellScheduler.getConfig();
        triggerBellStrike(soundKey, cfg.volume, 1);
      });
    });

    // 4. Mode Selection (Fixed vs Random)
    const btnFixed = document.getElementById('btnModeFixed');
    const btnRandom = document.getElementById('btnModeRandom');
    const fixedGroup = document.getElementById('fixedIntervalGroup');
    const randomGroup = document.getElementById('randomIntervalGroup');

    if (btnFixed && btnRandom) {
      btnFixed.addEventListener('click', () => {
        btnFixed.classList.add('active');
        btnRandom.classList.remove('active');
        if (fixedGroup) fixedGroup.classList.remove('hidden');
        if (randomGroup) randomGroup.classList.add('hidden');
        BellScheduler.updateConfig({ mode: 'fixed' });
      });

      btnRandom.addEventListener('click', () => {
        btnRandom.classList.add('active');
        btnFixed.classList.remove('active');
        if (fixedGroup) fixedGroup.classList.add('hidden');
        if (randomGroup) randomGroup.classList.remove('hidden');
        BellScheduler.updateConfig({ mode: 'random' });
      });
    }

    // 5. Fixed Interval Pills (1m, 2m, 3m, 4m, 5m, 10m...)
    document.querySelectorAll('.interval-pills .pill').forEach(pill => {
      pill.addEventListener('click', () => {
        document.querySelectorAll('.interval-pills .pill').forEach(p => p.classList.remove('active'));
        pill.classList.add('active');
        const minutes = parseInt(pill.getAttribute('data-minutes'), 10);
        BellScheduler.updateConfig({ intervalMinutes: minutes });
      });
    });

    // 6. Random Min/Max Selects
    const minSel = document.getElementById('randomMinSelect');
    const maxSel = document.getElementById('randomMaxSelect');
    if (minSel) {
      minSel.addEventListener('change', () => {
        const val = parseInt(minSel.value, 10);
        BellScheduler.updateConfig({ randomMin: val });
      });
    }
    if (maxSel) {
      maxSel.addEventListener('change', () => {
        const val = parseInt(maxSel.value, 10);
        BellScheduler.updateConfig({ randomMax: val });
      });
    }

    // 7. Quiet Hours Toggle & Time Inputs
    const quietToggle = document.getElementById('quietToggle');
    const quietStart = document.getElementById('quietStartTime');
    const quietEnd = document.getElementById('quietEndTime');

    if (quietToggle) {
      quietToggle.addEventListener('change', (e) => {
        BellScheduler.updateConfig({ quietHoursEnabled: e.target.checked });
      });
    }
    if (quietStart) {
      quietStart.addEventListener('change', (e) => {
        BellScheduler.updateConfig({ quietStart: e.target.value });
      });
    }
    if (quietEnd) {
      quietEnd.addEventListener('change', (e) => {
        BellScheduler.updateConfig({ quietEnd: e.target.value });
      });
    }

    // 8. Respect Phone Silent Mode Toggle
    const respectSilentToggle = document.getElementById('respectSilentToggle');
    if (respectSilentToggle) {
      respectSilentToggle.addEventListener('change', (e) => {
        BellScheduler.updateConfig({ respectSilent: e.target.checked });
      });
    }

    // 9. Volume Slider
    const volSlider = document.getElementById('volumeSlider');
    const volLabel = document.getElementById('volumeValueLabel');
    if (volSlider) {
      volSlider.addEventListener('input', (e) => {
        const val = parseFloat(e.target.value);
        if (volLabel) volLabel.textContent = `${Math.round(val * 100)}%`;
        BellScheduler.updateConfig({ volume: val });
      });
    }

    // 9. Repeat Buttons
    document.querySelectorAll('.repeat-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.repeat-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        const repeats = parseInt(btn.getAttribute('data-repeats'), 10);
        BellScheduler.updateConfig({ repeats });
        // preview
        const cfg = BellScheduler.getConfig();
        triggerBellStrike(cfg.sound, cfg.volume, 1);
      });
    });
  }

  // Auto-boot on DOM ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initApp);
  } else {
    initApp();
  }

})();

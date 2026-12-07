/**
 * ZenBell - Authentic Meditation Audio Engine
 * Features soothing, peaceful, heavenly studio-grade meditation tones:
 * 1. "Meditation Gong" - Deep, calm, warm sacred Ohm temple resonance (zero harshness)
 * 2. "Meditation Chime - Short" - Pure, sweet, peaceful singing chime
 * 3. Soft Tibetan Bowl & Japanese Bonshō Bell
 */

const BellAudio = (() => {
  let audioCtx = null;
  const audioCache = {};

  function getAudioContext() {
    if (!audioCtx) {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (AudioContextClass) {
        audioCtx = new AudioContextClass();
      }
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume();
    }
    return audioCtx;
  }

  // Map any soundType key to the 4 user-supplied desktop sounds
  function resolveSoundKey(soundType) {
    if (soundType === 'healing' || soundType === 'tibetan') return 'healing';
    if (soundType === 'temple' || soundType === 'japanese') return 'temple';
    if (soundType === 'om' || soundType === 'gong') return 'om';
    return 'chime'; // default relaxing bell chime
  }

  // Pre-load audio elements for zero-latency instant playback
  function getAudioElement(soundType) {
    const key = resolveSoundKey(soundType);
    if (typeof MEDITATION_AUDIO_DATA !== 'undefined' && MEDITATION_AUDIO_DATA[key]) {
      const audio = new Audio(MEDITATION_AUDIO_DATA[key]);
      audio.preload = 'auto';
      return audio;
    }
    return null;
  }

  /**
   * Plays the authentic soothing meditation bell
   */
  function playBell(soundType = 'chime', volume = 1.0, repeats = 1, intervalMs = 3800) {
    // If running in Android APK, let native MediaPlayer play for highest audio fidelity
    if (window.AndroidBridge && typeof window.AndroidBridge.testChime === 'function') {
      try {
        window.AndroidBridge.testChime(soundType, volume, repeats);
        return;
      } catch (e) {
        console.warn('Native chime failed, falling back to Web Audio:', e);
      }
    }

    const key = resolveSoundKey(soundType);

    for (let r = 0; r < repeats; r++) {
      setTimeout(() => {
        playSingleStrike(key, soundType, volume);
      }, r * intervalMs);
    }
  }

  function playSingleStrike(key, originalType, volume) {
    // Priority 1: High-fidelity studio recorded audio
    const audio = getAudioElement(key);
    if (audio) {
      try {
        audio.currentTime = 0;
        audio.volume = Math.max(0.1, Math.min(1.0, volume));
        const playPromise = audio.play();
        if (playPromise !== undefined) {
          playPromise.catch(err => {
            console.warn('Audio play error, falling back to WebAudio oscillator:', err);
            playSoftSynthesizedTone(originalType, volume);
          });
        }
        return;
      } catch (e) {
        // Fallback below
      }
    }

    // Priority 2: Silky-smooth soft mathematical synthesis (NO noise, NO harshness)
    playSoftSynthesizedTone(originalType, volume);
  }

  // Ultra-gentle, silky soothing fallback synthesis (Zero clicks, zero noise, zero distortion)
  function playSoftSynthesizedTone(soundType, volume) {
    const ctx = getAudioContext();
    if (!ctx) return;

    const isChime = (soundType === 'chime' || soundType === 'tingsha');
    const f0 = isChime ? 852.0 : 136.1; // Sacred Ohm or Solfeggio 852Hz
    const decayDuration = isChime ? 4.0 : 6.0;
    const now = ctx.currentTime;

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.0001, now);
    // Soft gentle swell (50ms) - completely eliminates any click or harsh pop
    masterGain.gain.linearRampToValueAtTime(Math.max(0.1, Math.min(0.85, volume * 0.85)), now + 0.05);
    masterGain.gain.exponentialRampToValueAtTime(0.0001, now + decayDuration);
    masterGain.connect(ctx.destination);

    // Warm consonant harmonic overtones
    const harmonics = isChime
      ? [{ ratio: 1.0, gain: 0.9 }, { ratio: 2.0, gain: 0.3 }, { ratio: 3.0, gain: 0.1 }]
      : [{ ratio: 1.0, gain: 0.85 }, { ratio: 2.0, gain: 0.45 }, { ratio: 3.0, gain: 0.25 }, { ratio: 4.0, gain: 0.1 }];

    harmonics.forEach(h => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine'; // Pure silky sine wave
      osc.frequency.setValueAtTime(f0 * h.ratio, now);

      gain.gain.setValueAtTime(h.gain, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + decayDuration * (1 / h.ratio));

      osc.connect(gain);
      gain.connect(masterGain);

      osc.start(now);
      osc.stop(now + decayDuration);
    });
  }

  return {
    getAudioContext,
    playBell
  };
})();

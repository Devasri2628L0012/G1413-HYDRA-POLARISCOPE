/**
 * Reusable Web Audio API synthesizer for logic-themed UI and game sound effects.
 */
function createSoundManager() {
  const STORAGE_KEY = "hydra_polariscope_audio";
  let audioCtx = null;

  const settings = loadSettings();

  function loadSettings() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          enabled: typeof parsed.enabled === "boolean" ? parsed.enabled : true,
          volume: typeof parsed.volume === "number" ? Math.min(1, Math.max(0, parsed.volume)) : 0.6,
        };
      }
    } catch {
      // Ignore storage errors
    }
    return { enabled: true, volume: 0.6 };
  }

  function saveSettings() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Ignore storage errors
    }
  }

  function ensureContext() {
    if (!audioCtx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        audioCtx = new AudioCtx();
      }
    }
    if (audioCtx && audioCtx.state === "suspended") {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function playTone(freq, duration = 0.08, type = "sine", gainScale = 0.25) {
    if (!settings.enabled || settings.volume <= 0) return;
    const ctx = ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    const peak = Math.max(0.001, settings.volume * gainScale);
    gain.gain.setValueAtTime(peak, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration);
  }

  function playClick() {
    playTone(680, 0.045, "triangle", 0.22);
  }

  function playHover() {
    playTone(440, 0.025, "sine", 0.1);
  }

  function playStart() {
    playTone(523.25, 0.08, "triangle", 0.22);
    setTimeout(() => playTone(659.25, 0.09, "triangle", 0.22), 65);
    setTimeout(() => playTone(783.99, 0.12, "triangle", 0.24), 130);
  }

  function playSuccess() {
    playTone(587.33, 0.09, "sine", 0.22);
    setTimeout(() => playTone(880, 0.16, "sine", 0.24), 80);
  }

  function playError() {
    playTone(220, 0.12, "sawtooth", 0.18);
    setTimeout(() => playTone(164.81, 0.18, "sawtooth", 0.18), 100);
  }

  function isEnabled() {
    return settings.enabled;
  }

  function setEnabled(value) {
    settings.enabled = Boolean(value);
    saveSettings();
    if (settings.enabled) {
      playClick();
    }
  }

  function getVolume() {
    return settings.volume;
  }

  function setVolume(value) {
    settings.volume = Math.min(1, Math.max(0, Number(value)));
    saveSettings();
  }

  return {
    playClick,
    playHover,
    playStart,
    playSuccess,
    playError,
    isEnabled,
    setEnabled,
    getVolume,
    setVolume,
  };
}

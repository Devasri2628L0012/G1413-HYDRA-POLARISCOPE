/**
 * Multi-channel Web Audio API synthesizer for background music, flowing water ambience,
 * filter rotation effects, floodgate hydraulics, warning alerts, and independent volume control.
 */
function createSoundManager() {
  const STORAGE_KEY = "hydra_polariscope_audio";
  let audioCtx = null;

  // Continuous ambience nodes
  let musicTimer = null;
  let musicActive = false;
  let musicGainNode = null;
  let musicStep = 0;

  let waterSource = null;
  let waterFilter = null;
  let waterGainNode = null;
  let waterActive = false;
  let currentThroughput = 1.0;

  let lastRotateSoundTime = 0;

  const settings = loadSettings();

  function loadSettings() {
    const defaults = {
      enabled: true,
      master: 0.75,
      music: 0.45,
      water: 0.5,
      sfx: 0.75,
    };
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          enabled: typeof parsed.enabled === "boolean" ? parsed.enabled : defaults.enabled,
          master: clamp01(parsed.master ?? parsed.volume ?? defaults.master),
          music: clamp01(parsed.music ?? defaults.music),
          water: clamp01(parsed.water ?? defaults.water),
          sfx: clamp01(parsed.sfx ?? defaults.sfx),
        };
      }
    } catch {
      // Ignore storage errors
    }
    return defaults;
  }

  function clamp01(v) {
    return Math.min(1, Math.max(0, Number(v) || 0));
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

  function getEffectiveGain(channel) {
    if (!settings.enabled) return 0;
    return settings.master * (settings[channel] ?? 1);
  }

  function updateContinuousGains() {
    if (!audioCtx) return;
    const now = audioCtx.currentTime;
    if (musicGainNode) {
      musicGainNode.gain.setTargetAtTime(getEffectiveGain("music") * 0.14, now, 0.08);
    }
    if (waterGainNode) {
      const intensity = Math.min(1.4, 0.4 + currentThroughput * 0.45);
      waterGainNode.gain.setTargetAtTime(getEffectiveGain("water") * 0.16 * intensity, now, 0.1);
    }
  }

  function playTone(freq, duration = 0.08, type = "sine", gainScale = 0.25, channel = "sfx") {
    const channelGain = getEffectiveGain(channel);
    if (channelGain <= 0.001) return;
    const ctx = ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    const peak = Math.max(0.001, channelGain * gainScale);
    gain.gain.setValueAtTime(peak, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration);
  }

  // --- Ambient Background Music ---
  function startMusic() {
    if (musicActive) return;
    const ctx = ensureContext();
    if (!ctx) return;

    musicActive = true;
    if (!musicGainNode) {
      musicGainNode = ctx.createGain();
      musicGainNode.connect(ctx.destination);
    }
    updateContinuousGains();

    const notes = [261.63, 311.13, 392.0, 466.16, 392.0, 311.13, 293.66, 349.23];
    musicTimer = setInterval(() => {
      if (!musicActive || getEffectiveGain("music") <= 0.001 || !audioCtx) return;
      const now = audioCtx.currentTime;
      const freq = notes[musicStep % notes.length];
      musicStep += 1;

      const osc = audioCtx.createOscillator();
      const noteGain = audioCtx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now);

      noteGain.gain.setValueAtTime(0.001, now);
      noteGain.gain.linearRampToValueAtTime(0.45, now + 0.08);
      noteGain.gain.exponentialRampToValueAtTime(0.001, now + 0.72);

      osc.connect(noteGain);
      noteGain.connect(musicGainNode);
      osc.start(now);
      osc.stop(now + 0.75);
    }, 680);
  }

  function stopMusic() {
    musicActive = false;
    if (musicTimer) {
      clearInterval(musicTimer);
      musicTimer = null;
    }
  }

  // --- Continuous Flowing Water Ambience ---
  function startWater() {
    if (waterActive) return;
    const ctx = ensureContext();
    if (!ctx) return;

    waterActive = true;
    const bufferSize = ctx.sampleRate * 2;
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufferSize; i += 1) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.04 * white) / 1.04;
      lastOut = data[i];
      data[i] *= 2.8;
    }

    waterSource = ctx.createBufferSource();
    waterSource.buffer = noiseBuffer;
    waterSource.loop = true;

    waterFilter = ctx.createBiquadFilter();
    waterFilter.type = "bandpass";
    waterFilter.frequency.value = 480;
    waterFilter.Q.value = 0.85;

    waterGainNode = ctx.createGain();
    waterSource.connect(waterFilter);
    waterFilter.connect(waterGainNode);
    waterGainNode.connect(ctx.destination);

    waterSource.start();
    updateContinuousGains();
  }

  function stopWater() {
    waterActive = false;
    if (waterSource) {
      try {
        waterSource.stop();
        waterSource.disconnect();
      } catch {
        // Ignore already stopped
      }
      waterSource = null;
    }
  }

  function setWaterIntensity(throughput) {
    currentThroughput = Math.max(0.2, Math.min(2.5, Number(throughput) || 1));
    if (waterFilter && audioCtx) {
      const targetFreq = 320 + currentThroughput * 280;
      waterFilter.frequency.setTargetAtTime(targetFreq, audioCtx.currentTime, 0.12);
    }
    updateContinuousGains();
  }

  // --- Discrete SFX ---
  function playClick() {
    playTone(680, 0.045, "triangle", 0.22);
  }

  function playHover() {
    playTone(440, 0.025, "sine", 0.1);
  }

  function playFilterRotate(direction = 1) {
    const nowMs = performance.now();
    if (nowMs - lastRotateSoundTime < 70) return;
    lastRotateSoundTime = nowMs;
    const freq = direction >= 0 ? 540 : 480;
    playTone(freq, 0.032, "triangle", 0.12);
  }

  function playFloodgate(mode = "flush") {
    if (mode === "lock") {
      playTone(130, 0.16, "sawtooth", 0.2);
      setTimeout(() => playTone(95, 0.22, "triangle", 0.22), 90);
    } else {
      playTone(260, 0.09, "triangle", 0.22);
      setTimeout(() => playTone(420, 0.14, "sine", 0.2), 70);
    }
  }

  function playWarningAlert() {
    playTone(740, 0.09, "square", 0.16);
    setTimeout(() => playTone(580, 0.11, "square", 0.16), 100);
  }

  function playStart() {
    startMusic();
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
    updateContinuousGains();
    if (settings.enabled) {
      playClick();
    }
  }

  function getVolumes() {
    return {
      master: settings.master,
      music: settings.music,
      water: settings.water,
      sfx: settings.sfx,
    };
  }

  function setChannelVolume(channel, value) {
    if (channel in settings && channel !== "enabled") {
      settings[channel] = clamp01(value);
      saveSettings();
      updateContinuousGains();
    }
  }

  return {
    startMusic,
    stopMusic,
    startWater,
    stopWater,
    setWaterIntensity,
    playClick,
    playHover,
    playFilterRotate,
    playFloodgate,
    playWarningAlert,
    playStart,
    playSuccess,
    playError,
    isEnabled,
    setEnabled,
    getVolumes,
    setChannelVolume,
  };
}

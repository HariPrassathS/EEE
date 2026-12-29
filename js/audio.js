(function (global) {
  "use strict";

  const STORAGE_KEY = "bdv_lab_muted_v1";
  let ctx = null;
  let muted = false;

  try {
    muted = localStorage.getItem(STORAGE_KEY) === "1";
  } catch (_) {}

  function ensureContext() {
    try {
      const AC = global.AudioContext || global.webkitAudioContext;
      if (!AC) return null;
      if (!ctx) ctx = new AC();
      if (ctx.state === "suspended") ctx.resume().catch(() => {});
      return ctx;
    } catch (_) {
      return null;
    }
  }

  function unlock() {
    if (!muted) ensureContext();
  }

  function setMuted(next) {
    muted = Boolean(next);
    try {
      localStorage.setItem(STORAGE_KEY, muted ? "1" : "0");
    } catch (_) {}
  }

  function isMuted() {
    return muted;
  }

  function playRelayClick(high) {
    if (muted) return;
    const ac = ensureContext();
    if (!ac) return;
    try {
      const now = ac.currentTime;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(high ? 310 : 190, now);
      osc.frequency.exponentialRampToValueAtTime(high ? 115 : 70, now + 0.045);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.09, now + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(now);
      osc.stop(now + 0.065);
    } catch (_) {}
  }

  function playChime(freqs) {
    if (muted) return;
    const ac = ensureContext();
    if (!ac) return;
    try {
      const list = Array.isArray(freqs) ? freqs : [523.25, 659.25];
      const base = ac.currentTime;
      list.forEach((f, idx) => {
        const osc = ac.createOscillator();
        const gain = ac.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(f, base + idx * 0.085);
        gain.gain.setValueAtTime(0.0001, base + idx * 0.085);
        gain.gain.exponentialRampToValueAtTime(0.06, base + idx * 0.085 + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, base + idx * 0.085 + 0.24);
        osc.connect(gain);
        gain.connect(ac.destination);
        osc.start(base + idx * 0.085);
        osc.stop(base + idx * 0.085 + 0.26);
      });
    } catch (_) {}
  }

  function playFlashover(kv) {
    if (muted) return;
    const ac = ensureContext();
    if (!ac) return;
    try {
      const strength = Math.max(0.45, Math.min(1.0, (kv || 50) / 78));
      const duration = 0.30;
      const sampleCount = Math.floor(ac.sampleRate * duration);
      const buffer = ac.createBuffer(1, sampleCount, ac.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < sampleCount; i++) {
        const env = Math.exp(-i / (ac.sampleRate * 0.055));
        const spike = Math.random() > 0.92 ? 2.1 : 0.55;
        data[i] = (Math.random() * 2 - 1) * env * spike;
      }

      const src = ac.createBufferSource();
      src.buffer = buffer;

      const filter = ac.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.value = 1850;
      filter.Q.value = 0.65;

      const gain = ac.createGain();
      const now = ac.currentTime;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.24 * strength, now + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(ac.destination);
      src.start(now);
    } catch (_) {}
  }

  global.BDVLab = global.BDVLab || {};
  global.BDVLab.audio = { unlock, setMuted, isMuted, playRelayClick, playChime, playFlashover };
})(window);

/* ==========================================================================
   CODE BREAKER // Procedural Cyber Audio Engine (Web Audio API)
   ========================================================================== */

window.CodeBreaker = window.CodeBreaker || {};

window.CodeBreaker.Audio = (function () {
  let ctx = null;
  let enabled = true;

  function initContext() {
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        ctx = new AudioCtx();
      }
    }
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
  }

  function setEnabled(flag) {
    enabled = Boolean(flag);
  }

  function isEnabled() {
    return enabled;
  }

  function playTone(freq, duration, type = 'sine', gainVal = 0.08, delay = 0) {
    if (!enabled) return;
    initContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  return {
    setEnabled,
    isEnabled,

    keyClick() {
      playTone(860, 0.045, 'triangle', 0.055);
      playTone(1320, 0.03, 'sine', 0.025, 0.01);
    },

    keyDelete() {
      playTone(340, 0.055, 'sawtooth', 0.04);
    },

    hintScan() {
      playTone(620, 0.07, 'sine', 0.06, 0);
      playTone(930, 0.09, 'sine', 0.06, 0.07);
      playTone(1240, 0.12, 'triangle', 0.05, 0.14);
    },

    submitProbe() {
      playTone(520, 0.06, 'square', 0.04, 0);
      playTone(740, 0.08, 'triangle', 0.05, 0.06);
    },

    errorAlert() {
      playTone(170, 0.16, 'sawtooth', 0.085, 0);
      playTone(130, 0.22, 'sawtooth', 0.085, 0.12);
    },

    unlockSuccess() {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((n, idx) => {
        playTone(n, 0.22, 'triangle', 0.075, idx * 0.075);
      });
      playTone(1567.98, 0.35, 'sine', 0.06, 0.34);
    },

    bossAlert() {
      playTone(140, 0.18, 'sawtooth', 0.08, 0);
      playTone(210, 0.18, 'sawtooth', 0.08, 0.18);
      playTone(110, 0.32, 'sawtooth', 0.09, 0.36);
    },

    tick() {
      playTone(1080, 0.025, 'sine', 0.025);
    }
  };
})();

(function (global) {
  'use strict';

  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.muted = false;
      this.lastInsufficientAt = 0;
      this.lastTickAt = 0;
    }

    ensureContext() {
      if (this.muted || typeof window === 'undefined') return null;
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      if (!this.ctx) {
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    setMuted(muted) {
      this.muted = Boolean(muted);
    }

    toggleMute() {
      this.muted = !this.muted;
      return this.muted;
    }

    playTone({ freq = 440, endFreq = null, duration = 0.14, type = 'sine', gain = 0.12, delay = 0 }) {
      const ctx = this.ensureContext();
      if (!ctx) return;

      const now = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const amp = ctx.createGain();

      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq !== null) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
      }

      amp.gain.setValueAtTime(0.0001, now);
      amp.gain.linearRampToValueAtTime(gain, now + 0.015);
      amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      osc.connect(amp);
      amp.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    }

    playAllocShift() {
      const now = Date.now();
      if (now - this.lastTickAt < 45) return;
      this.lastTickAt = now;
      this.playTone({ freq: 620, endFreq: 760, duration: 0.045, type: 'triangle', gain: 0.05 });
    }

    playShieldToggle(active) {
      if (active) {
        this.playTone({ freq: 260, endFreq: 560, duration: 0.16, type: 'sine', gain: 0.12 });
        this.playTone({ freq: 520, endFreq: 780, duration: 0.14, type: 'triangle', gain: 0.06, delay: 0.04 });
      } else {
        this.playTone({ freq: 480, endFreq: 210, duration: 0.14, type: 'sine', gain: 0.09 });
      }
    }

    playInsufficientPower() {
      const now = Date.now();
      if (now - this.lastInsufficientAt < 350) return;
      this.lastInsufficientAt = now;
      this.playTone({ freq: 185, endFreq: 145, duration: 0.11, type: 'sawtooth', gain: 0.09 });
      this.playTone({ freq: 155, endFreq: 120, duration: 0.12, type: 'sawtooth', gain: 0.08, delay: 0.12 });
    }

    playPickup() {
      this.playTone({ freq: 523.25, duration: 0.09, type: 'sine', gain: 0.11 });
      this.playTone({ freq: 659.25, duration: 0.1, type: 'sine', gain: 0.11, delay: 0.07 });
      this.playTone({ freq: 880, duration: 0.16, type: 'triangle', gain: 0.1, delay: 0.14 });
    }

    playDamage(shielded) {
      if (shielded) {
        this.playTone({ freq: 740, endFreq: 420, duration: 0.11, type: 'triangle', gain: 0.09 });
      } else {
        this.playTone({ freq: 150, endFreq: 55, duration: 0.22, type: 'sawtooth', gain: 0.16 });
      }
    }

    playFlareWarning() {
      this.playTone({ freq: 640, endFreq: 880, duration: 0.18, type: 'square', gain: 0.06 });
      this.playTone({ freq: 640, endFreq: 880, duration: 0.18, type: 'square', gain: 0.06, delay: 0.28 });
    }

    playLevelClear() {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((n, idx) => {
        this.playTone({ freq: n, duration: 0.18, type: 'triangle', gain: 0.11, delay: idx * 0.09 });
      });
    }

    playGameOver() {
      const notes = [330, 261.63, 196, 130.81];
      notes.forEach((n, idx) => {
        this.playTone({ freq: n, duration: 0.24, type: 'sawtooth', gain: 0.1, delay: idx * 0.12 });
      });
    }
  }

  global.G0670 = global.G0670 || {};
  global.G0670.SoundEngine = SoundEngine;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = SoundEngine;
  }
})(typeof window !== 'undefined' ? window : globalThis);

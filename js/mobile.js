(function (global) {
  'use strict';

  class TouchControls {
    constructor(inputManager, callbacks = {}) {
      this.inputManager = inputManager;
      this.callbacks = callbacks;

      this.joystickEl = document.getElementById('touch-joystick');
      this.knobEl = document.getElementById('joystick-knob');
      this.shieldBtn = document.getElementById('touch-shield-btn');
      this.shieldStateEl = document.getElementById('touch-shield-state');

      this.activePointerId = null;
      this.maxRadius = 34;

      this._detectTouch();
      this._bindJoystick();
      this._bindShieldButton();
    }

    _detectTouch() {
      const isCoarse =
        (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) ||
        'ontouchstart' in window ||
        navigator.maxTouchPoints > 0;

      if (isCoarse) {
        document.body.classList.add('touch-enabled');
      }

      window.addEventListener(
        'touchstart',
        () => {
          document.body.classList.add('touch-enabled');
        },
        { once: true, passive: true }
      );
    }

    _bindJoystick() {
      if (!this.joystickEl || !this.knobEl) return;

      const base = this.joystickEl.querySelector('.joystick-base');
      if (!base) return;

      const updateFromEvent = (e) => {
        const rect = base.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const dx = e.clientX - cx;
        const dy = e.clientY - cy;
        const dist = Math.hypot(dx, dy);
        const clamped = Math.min(this.maxRadius, dist);
        const angle = Math.atan2(dy, dx);

        const kx = dist > 0.01 ? Math.cos(angle) * clamped : 0;
        const ky = dist > 0.01 ? Math.sin(angle) * clamped : 0;
        this.knobEl.style.transform = `translate(${kx}px, ${ky}px)`;

        const nx = clamped > 4 ? kx / this.maxRadius : 0;
        const ny = clamped > 4 ? ky / this.maxRadius : 0;
        this.inputManager.setTouchVector(nx, ny);
      };

      const resetStick = () => {
        this.activePointerId = null;
        this.knobEl.style.transform = 'translate(0px, 0px)';
        this.inputManager.setTouchVector(0, 0);
      };

      base.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.activePointerId = e.pointerId;
        if (base.setPointerCapture) {
          try {
            base.setPointerCapture(e.pointerId);
          } catch (_) {}
        }
        updateFromEvent(e);
      });

      base.addEventListener('pointermove', (e) => {
        if (this.activePointerId !== e.pointerId) return;
        e.preventDefault();
        updateFromEvent(e);
      });

      base.addEventListener('pointerup', (e) => {
        if (this.activePointerId !== e.pointerId) return;
        resetStick();
      });

      base.addEventListener('pointercancel', (e) => {
        if (this.activePointerId !== e.pointerId) return;
        resetStick();
      });
    }

    _bindShieldButton() {
      if (!this.shieldBtn) return;
      this.shieldBtn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.callbacks.onToggleShield?.();
      });
    }

    updateShieldDisplay(active, insufficient) {
      if (!this.shieldBtn || !this.shieldStateEl) return;
      this.shieldBtn.classList.toggle('active', active);
      this.shieldBtn.setAttribute('aria-pressed', String(active));
      if (insufficient) {
        this.shieldStateEl.textContent = 'LOW DEF';
      } else {
        this.shieldStateEl.textContent = active ? 'ACTIVE' : 'OFF';
      }
    }
  }

  global.G0670 = global.G0670 || {};
  global.G0670.TouchControls = TouchControls;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = TouchControls;
  }
})(typeof window !== 'undefined' ? window : globalThis);

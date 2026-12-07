(function (global) {
  'use strict';

  class InputManager {
    constructor(canvas, callbacks = {}) {
      this.canvas = canvas;
      this.callbacks = callbacks;
      this.keys = new Set();
      this.touchVector = { x: 0, y: 0 };

      this._onKeyDown = this._onKeyDown.bind(this);
      this._onKeyUp = this._onKeyUp.bind(this);
      this._onContextMenu = this._onContextMenu.bind(this);

      window.addEventListener('keydown', this._onKeyDown);
      window.addEventListener('keyup', this._onKeyUp);
      if (this.canvas) {
        this.canvas.addEventListener('contextmenu', this._onContextMenu);
      }
    }

    setTouchVector(x, y) {
      this.touchVector.x = x;
      this.touchVector.y = y;
    }

    getMoveVector() {
      let x = 0;
      let y = 0;
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) y -= 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) y += 1;
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) x -= 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) x += 1;

      if (x !== 0 || y !== 0) {
        const len = Math.hypot(x, y);
        return { x: x / len, y: y / len };
      }

      if (Math.hypot(this.touchVector.x, this.touchVector.y) > 0.05) {
        return { x: this.touchVector.x, y: this.touchVector.y };
      }

      return { x: 0, y: 0 };
    }

    clearKeys() {
      this.keys.clear();
      this.touchVector.x = 0;
      this.touchVector.y = 0;
    }

    _onContextMenu(e) {
      e.preventDefault();
      if (this.callbacks.onToggleShield) {
        this.callbacks.onToggleShield();
      }
    }

    _onKeyDown(e) {
      const code = e.code;
      if (
        ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code) &&
        document.activeElement?.tagName !== 'INPUT'
      ) {
        e.preventDefault();
      }

      if (e.repeat) {
        if (code === 'KeyQ' || code === 'BracketLeft') {
          this.callbacks.onShiftAlloc?.(-5);
        } else if (code === 'KeyE' || code === 'BracketRight') {
          this.callbacks.onShiftAlloc?.(5);
        }
        return;
      }

      this.keys.add(code);

      if (code === 'Space' || code === 'KeyF') {
        this.callbacks.onToggleShield?.();
      } else if (code === 'KeyQ' || code === 'BracketLeft') {
        this.callbacks.onShiftAlloc?.(-10);
      } else if (code === 'KeyE' || code === 'BracketRight') {
        this.callbacks.onShiftAlloc?.(10);
      } else if (code === 'Digit1') {
        this.callbacks.onSetAlloc?.(80);
      } else if (code === 'Digit2') {
        this.callbacks.onSetAlloc?.(50);
      } else if (code === 'Digit3') {
        this.callbacks.onSetAlloc?.(20);
      } else if (code === 'KeyP' || code === 'Escape') {
        this.callbacks.onPause?.();
      } else if (code === 'KeyR') {
        this.callbacks.onRestart?.();
      } else if (code === 'KeyM') {
        this.callbacks.onMute?.();
      } else if (code === 'KeyH') {
        this.callbacks.onHelp?.();
      }
    }

    _onKeyUp(e) {
      this.keys.delete(e.code);
    }

    destroy() {
      window.removeEventListener('keydown', this._onKeyDown);
      window.removeEventListener('keyup', this._onKeyUp);
      if (this.canvas) {
        this.canvas.removeEventListener('contextmenu', this._onContextMenu);
      }
    }
  }

  global.G0670 = global.G0670 || {};
  global.G0670.InputManager = InputManager;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = InputManager;
  }
})(typeof window !== 'undefined' ? window : globalThis);

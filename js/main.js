(function (global) {
  'use strict';

  document.addEventListener('DOMContentLoaded', () => {
    const {
      SoundEngine,
      ArenaRenderer,
      InputManager,
      TouchControls,
      HudController,
      GameEngine
    } = global.G0670;

    const canvas = document.getElementById('game-canvas');
    const sound = new SoundEngine();
    const renderer = new ArenaRenderer(canvas);

    let engine = null;

    const hud = new HudController({
      onStartLevel: (id) => {
        sound.ensureContext();
        engine.startLevel(id);
      },
      onResume: () => engine.resume(),
      onRestart: () => engine.restartLevel(),
      onMenu: () => engine.goToMenu(),
      onNextLevel: () => engine.nextLevel(),
      onOpenHelp: () => engine.openHelp(),
      onCloseHelp: () => engine.closeHelp(),
      onTogglePause: () => engine.togglePause(),
      onToggleMute: () => {
        const muted = sound.toggleMute();
        hud.setMuteState(muted);
      },
      onToggleShield: () => engine.toggleShield(),
      onShiftAlloc: (delta) => engine.shiftAllocation(delta),
      onSetAlloc: (val) => engine.setAllocation(val)
    });

    const input = new InputManager(canvas, {
      onToggleShield: () => engine.toggleShield(),
      onShiftAlloc: (delta) => engine.shiftAllocation(delta),
      onSetAlloc: (val) => engine.setAllocation(val),
      onPause: () => {
        if (engine.previousStateBeforeHelp) {
          engine.closeHelp();
        } else {
          engine.togglePause();
        }
      },
      onRestart: () => {
        if (['PLAYING', 'PAUSED', 'GAME_OVER', 'LEVEL_COMPLETE'].includes(engine.state)) {
          engine.restartLevel();
        }
      },
      onMute: () => {
        const muted = sound.toggleMute();
        hud.setMuteState(muted);
      },
      onHelp: () => {
        if (engine.previousStateBeforeHelp) {
          engine.closeHelp();
        } else {
          engine.openHelp();
        }
      }
    });

    const touchControls = new TouchControls(input, {
      onToggleShield: () => engine.toggleShield()
    });
    hud.setTouchControls(touchControls);

    engine = new GameEngine({
      sound,
      renderer,
      hud,
      input
    });

    // Blur range slider and buttons after interaction so Space continues toggling shield cleanly
    document.querySelectorAll('button, input[type="range"]').forEach((el) => {
      el.addEventListener('change', () => el.blur());
      el.addEventListener('click', () => el.blur());
    });

    window.addEventListener('blur', () => {
      input.clearKeys();
    });

    engine.hud.showScreen('TITLE');
    engine.startLoop();

    global.G0670.engine = engine;
  });
})(typeof window !== 'undefined' ? window : globalThis);

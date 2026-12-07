(function (global) {
  'use strict';

  const CONFIG = {
    ARENA_WIDTH: 1100,
    ARENA_HEIGHT: 700,
    ARENA_PADDING: 28,

    PLAYER: {
      RADIUS: 16,
      MAX_HULL: 100,
      BASE_SPEED: 310,
      ACCEL: 1400,
      FRICTION: 8.5,
      INVULN_DURATION: 0.45,
      STRANDED_TIMEOUT: 2.5
    },

    BATTERY: {
      MAX_CAPACITY: 100,
      INITIAL_CHARGE: 100,
      INITIAL_NAV_ALLOC: 60,
      ALLOC_STEP: 5,
      MIN_NAV_THRESHOLD: 10,
      MIN_DEF_THRESHOLD: 20,
      HARMONIC_MIN: 40,
      HARMONIC_MAX: 60,
      HARMONIC_TRICKLE_RATE: 2.2,
      NAV_DRAIN_BASE: 0.9,
      NAV_DRAIN_SCALE: 1.5,
      DEF_DRAIN_BASE: 2.2,
      DEF_DRAIN_SCALE: 2.1,
      LOW_BATTERY_WARNING: 25
    },

    SHIELD_TIERS: [
      { minDef: 70, label: 'AEGIS OVERDRIVE', absorb: 1.0, blocksMinor: true },
      { minDef: 40, label: 'STD SHIELD', absorb: 0.88, blocksMinor: true },
      { minDef: 20, label: 'LIGHT SHIELD', absorb: 0.60, blocksMinor: false },
      { minDef: 0, label: 'INSUFFICIENT DEF', absorb: 0.0, blocksMinor: false }
    ],

    SCORING: {
      CELL_PICKUP: 100,
      FLARE_SURVIVED: 150,
      LEVEL_1_CLEAR: 500,
      LEVEL_2_CLEAR: 800,
      BATTERY_MULT: 10,
      HULL_MULT: 5
    },

    LEVELS: {
      1: {
        id: 1,
        name: 'SECTOR 01: CALIBRATION DRIFT',
        subtitle: 'EASY · TUTORIAL',
        parTime: 55
      },
      2: {
        id: 2,
        name: 'SECTOR 02: CONVERGENCE STORM',
        subtitle: 'EASY · COMPETING HAZARDS',
        parTime: 70
      }
    }
  };

  global.G0670 = global.G0670 || {};
  global.G0670.CONFIG = CONFIG;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = CONFIG;
  }
})(typeof window !== 'undefined' ? window : globalThis);

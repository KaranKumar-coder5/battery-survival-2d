(function (global) {
  'use strict';

  const CONFIG =
    typeof module !== 'undefined' && module.exports
      ? require('./config')
      : global.G0670.CONFIG;

  const { RadiationZone, PulseBeam, EmpDrone, SolarFlareSystem } =
    typeof module !== 'undefined' && module.exports
      ? require('./hazards')
      : global.G0670.Hazards;

  const { RechargeBeacon, PowerCell, ExtractionGate } =
    typeof module !== 'undefined' && module.exports
      ? require('./pickups')
      : global.G0670.Pickups;

  function createLevel(levelId) {
    if (levelId === 2) {
      return buildLevel2();
    }
    return buildLevel1();
  }

  function buildLevel1() {
    const meta = CONFIG.LEVELS[1];
    return {
      id: 1,
      name: meta.name,
      subtitle: meta.subtitle,
      parTime: meta.parTime,
      initialBattery: 100,
      initialNavAlloc: 60,
      spawn: { x: 100, y: 350 },
      gate: new ExtractionGate({ x: 995, y: 350, radius: 38 }),
      walls: [
        // Zone 1 -> 2 bulkhead with generous central passage (y: 240..460)
        { x: 340, y: 28, w: 28, h: 212 },
        { x: 340, y: 460, w: 28, h: 212 },
        // Zone 2 -> 3 divider with upper (140..280) and lower (420..560) passages
        { x: 680, y: 28, w: 28, h: 112 },
        { x: 680, y: 280, w: 28, h: 140 },
        { x: 680, y: 560, w: 28, h: 112 }
      ],
      hazards: [
        new RadiationZone({
          x: 455,
          y: 350,
          radius: 92,
          damagePerSec: 12,
          label: 'RADIATION DRIFT'
        }),
        new PulseBeam({
          x1: 860,
          y1: 115,
          x2: 860,
          y2: 585,
          width: 22,
          cyclePeriod: 5.6,
          warnDuration: 2.0,
          fireDuration: 1.4,
          phaseOffset: 0.4,
          damagePerSec: 30,
          label: 'CALIBRATION PULSE'
        })
      ],
      solarFlare: null,
      beacons: [
        new RechargeBeacon({ x: 560, y: 530, radius: 46, ratePerSec: 12, safeShelter: true }),
        new RechargeBeacon({ x: 770, y: 200, radius: 44, ratePerSec: 11, safeShelter: true })
      ],
      cells: [
        new PowerCell({ x: 225, y: 350, amount: 18 }),
        new PowerCell({ x: 560, y: 175, amount: 18 }),
        new PowerCell({ x: 775, y: 515, amount: 18 })
      ],
      getGuidance(player, battery) {
        if (player.onRechargeBeacon) {
          if (battery.isHarmonicBalanced()) {
            return {
              tag: 'HARMONIC CHARGING',
              text: '50/50 Harmonic Balance active — Beacon recharging 1.5x faster!',
              warn: false
            };
          }
          return {
            tag: 'RECHARGE BEACON',
            text: 'Docked at Beacon. Press 2 (50/50 Balanced) for 1.5x Harmonic recharge bonus!',
            warn: false
          };
        }
        if (player.x < 330) {
          return {
            tag: 'TUTORIAL 1/4 · NAV',
            text: 'Use WASD / Arrows (or Joystick) to move. NAV drains battery only while thrusting.',
            warn: false
          };
        }
        if (player.x < 670) {
          if (!player.shieldActive && battery.defAllocation < 40) {
            return {
              tag: 'TUTORIAL 2/4 · DEF',
              text: 'Radiation Drift ahead! Set DEF ≥ 40% (Key 2 or 3) and press SPACE to shield through.',
              warn: true
            };
          }
          return {
            tag: 'TUTORIAL 2/4 · SHIELD',
            text: 'Press SPACE to toggle Shields ON in radiation, then turn OFF when safe. Dock at blue Beacons to recharge.',
            warn: false
          };
        }
        return {
          tag: 'TUTORIAL 3/4 · EXTRACT',
          text: 'Watch the Pulse Beam warning line, time your crossing or shield up, and reach the green Extraction Gate!',
          warn: false
        };
      }
    };
  }

  function buildLevel2() {
    const meta = CONFIG.LEVELS[2];
    return {
      id: 2,
      name: meta.name,
      subtitle: meta.subtitle,
      parTime: meta.parTime,
      initialBattery: 100,
      initialNavAlloc: 60,
      spawn: { x: 95, y: 585 },
      gate: new ExtractionGate({ x: 995, y: 120, radius: 38 }),
      walls: [
        { x: 265, y: 205, w: 28, h: 265 },
        { x: 520, y: 28, w: 28, h: 210 },
        { x: 520, y: 452, w: 28, h: 220 },
        { x: 780, y: 225, w: 28, h: 250 }
      ],
      hazards: [
        new RadiationZone({
          x: 175,
          y: 145,
          radius: 66,
          damagePerSec: 15,
          label: 'RADIATION POCKET'
        }),
        new RadiationZone({
          x: 915,
          y: 520,
          radius: 74,
          damagePerSec: 15,
          label: 'RADIATION POCKET'
        }),
        new EmpDrone({
          waypoints: [
            { x: 385, y: 125 },
            { x: 385, y: 575 }
          ],
          speed: 88,
          shockRadius: 44,
          damage: 18,
          batteryDrain: 6,
          label: 'EMP SENTINEL ALPHA'
        }),
        new EmpDrone({
          waypoints: [
            { x: 660, y: 575 },
            { x: 660, y: 125 }
          ],
          speed: 96,
          shockRadius: 44,
          damage: 18,
          batteryDrain: 6,
          label: 'EMP SENTINEL BETA'
        }),
        new PulseBeam({
          x1: 534,
          y1: 244,
          x2: 534,
          y2: 446,
          width: 20,
          cyclePeriod: 6.0,
          warnDuration: 1.9,
          fireDuration: 1.4,
          phaseOffset: 0.5,
          damagePerSec: 32,
          label: 'SECTOR PULSE A'
        }),
        new PulseBeam({
          x1: 816,
          y1: 215,
          x2: 1068,
          y2: 215,
          width: 20,
          cyclePeriod: 6.0,
          warnDuration: 1.9,
          fireDuration: 1.4,
          phaseOffset: 3.4,
          damagePerSec: 32,
          label: 'SECTOR PULSE B'
        })
      ],
      solarFlare: new SolarFlareSystem({
        interval: 15.0,
        warnDuration: 3.2,
        activeDuration: 2.5,
        damagePerSec: 20,
        initialDelay: 3.5
      }),
      beacons: [
        new RechargeBeacon({ x: 405, y: 350, radius: 44, ratePerSec: 11, safeShelter: true }),
        new RechargeBeacon({ x: 690, y: 350, radius: 44, ratePerSec: 11, safeShelter: true })
      ],
      cells: [
        new PowerCell({ x: 180, y: 360, amount: 18 }),
        new PowerCell({ x: 534, y: 345, amount: 18 }),
        new PowerCell({ x: 910, y: 335, amount: 18 })
      ],
      getGuidance(player, battery, solarFlare) {
        if (solarFlare && solarFlare.state === 'WARNING') {
          return {
            tag: `SOLAR FLARE IN ${solarFlare.remaining.toFixed(1)}s`,
            text: 'Shift power to DEF (≥40%) and press SPACE to shield, or shelter inside a blue Beacon!',
            warn: true
          };
        }
        if (solarFlare && solarFlare.state === 'ACTIVE') {
          if (player.onRechargeBeacon) {
            return {
              tag: 'FLARE SHELTERED',
              text: 'Beacon bunker shields you from the Solar Flare. Drop personal shields to recharge!',
              warn: false
            };
          }
          return {
            tag: 'SOLAR FLARE ACTIVE',
            text: player.shieldActive
              ? 'Shield holding! Drop shield as soon as the flare clears.'
              : 'WARNING: Unshielded in Solar Flare! Activate Shield (SPACE) now!',
            warn: !player.shieldActive
          };
        }
        if (player.onRechargeBeacon) {
          return {
            tag: 'BEACON SAFE ZONE',
            text: battery.isHarmonicBalanced()
              ? 'Harmonic 50/50 recharge bonus active!'
              : 'Press 2 (50/50) for 1.5x faster recharge.',
            warn: false
          };
        }
        return {
          tag: 'SECTOR 02 · ADAPT',
          text: 'Boost NAV (Key 1) to outrun EMP Sentinels; shift to DEF (Key 2/3) before Solar Flares & Beams.',
          warn: false
        };
      }
    };
  }

  global.G0670 = global.G0670 || {};
  global.G0670.createLevel = createLevel;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { createLevel };
  }
})(typeof window !== 'undefined' ? window : globalThis);

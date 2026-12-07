'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const CONFIG = require('../js/config');
const BatterySystem = require('../js/battery');
const Drone = require('../js/player');
const { RadiationZone, PulseBeam, EmpDrone, SolarFlareSystem } = require('../js/hazards');
const GameEngine = require('../js/engine');

function steerToward(player, target) {
  const dx = target.x - player.x;
  const dy = target.y - player.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 1) return { x: 0, y: 0 };
  return { x: dx / dist, y: dy / dist };
}

function runPathBot(engine, waypoints, opts = {}) {
  const dt = 0.05;
  const maxSteps = Math.ceil((opts.maxSeconds || 60) / dt);
  let wpIdx = 0;

  for (let i = 0; i < maxSteps; i++) {
    if (engine.state !== 'PLAYING') break;

    const target = waypoints[Math.min(wpIdx, waypoints.length - 1)];
    if (Math.hypot(target.x - engine.player.x, target.y - engine.player.y) < 22 && wpIdx < waypoints.length - 1) {
      wpIdx++;
    }

    if (typeof opts.onTick === 'function') {
      opts.onTick(engine, i * dt);
    }

    const move = steerToward(engine.player, waypoints[Math.min(wpIdx, waypoints.length - 1)]);
    engine.step(dt, opts.holdPosition ? { x: 0, y: 0 } : move);
  }
}

test('BatterySystem maintains strict invariants across edge inputs', () => {
  const bat = new BatterySystem({ initialCharge: 50, initialNav: 60 });
  assert.equal(bat.navAllocation + bat.defAllocation, 100);

  bat.setNavAllocation(150);
  assert.equal(bat.navAllocation, 100);
  assert.equal(bat.defAllocation, 0);

  bat.setNavAllocation(-25);
  assert.equal(bat.navAllocation, 0);
  assert.equal(bat.defAllocation, 100);

  bat.setNavAllocation(NaN);
  assert.equal(bat.navAllocation + bat.defAllocation, 100);

  bat.consume(9999);
  assert.equal(bat.charge, 0);
  bat.consume(-10);
  assert.equal(bat.charge, 0);

  bat.recharge(9999);
  assert.equal(bat.charge, CONFIG.BATTERY.MAX_CAPACITY);
  bat.recharge(NaN);
  assert.equal(bat.charge, CONFIG.BATTERY.MAX_CAPACITY);
});

test('BatterySystem Harmonic Balance provides passive trickle and 1.5x beacon boost', () => {
  const bat = new BatterySystem({ initialCharge: 50, initialNav: 50 });
  assert.equal(bat.isHarmonicBalanced(), true);

  bat.update(2.0, { isMoving: false, shieldActive: false, onRechargeBeacon: false });
  assert.ok(bat.charge > 54, `expected passive trickle recharge, got ${bat.charge}`);
  assert.equal(bat.harmonicRecharging, true);

  const batBeaconBalanced = new BatterySystem({ initialCharge: 40, initialNav: 50 });
  const batBeaconSkewed = new BatterySystem({ initialCharge: 40, initialNav: 90 });

  batBeaconBalanced.update(2.0, { isMoving: false, shieldActive: false, onRechargeBeacon: true, beaconRate: 10 });
  batBeaconSkewed.update(2.0, { isMoving: false, shieldActive: false, onRechargeBeacon: true, beaconRate: 10 });

  assert.equal(Math.round(batBeaconBalanced.charge), 70); // 40 + 10 * 1.5 * 2
  assert.equal(Math.round(batBeaconSkewed.charge), 60); // 40 + 10 * 1.0 * 2
});

test('Insufficient NAV and DEF provide clear failure feedback without crashing', () => {
  const bat = new BatterySystem({ initialCharge: 80, initialNav: 5 });
  const drone = new Drone(100, 350);

  // Trying to move with 5% NAV (<10% threshold)
  drone.update(0.1, { x: 1, y: 0 }, bat, []);
  assert.equal(drone.navInsufficient, true);
  assert.equal(drone.isThrusting, false);

  // Trying to activate Shield with <20% DEF
  bat.setNavAllocation(90); // 10% DEF
  const res = drone.toggleShield(bat);
  assert.equal(res.active, false);
  assert.equal(res.insufficient, true);
  assert.equal(drone.shieldInsufficient, true);
});

test('Hazards apply damage properly and respect shield tiers and safe shelters', () => {
  const bat = new BatterySystem({ initialCharge: 100, initialNav: 50 }); // 50% DEF -> STD SHIELD (blocksMinor)
  const drone = new Drone(200, 200);

  const rad = new RadiationZone({ x: 200, y: 200, radius: 60, damagePerSec: 20 });
  const unshielded = rad.checkPlayer(drone, bat, 0.5);
  assert.equal(unshielded.hit, true);
  assert.ok(unshielded.hullDamage > 0);

  const hullBefore = drone.hull;
  drone.toggleShield(bat);
  const shielded = rad.checkPlayer(drone, bat, 0.5);
  assert.equal(shielded.shielded, true);
  assert.equal(shielded.hullDamage, 0);
  assert.equal(drone.hull, hullBefore);

  // PulseBeam only damages while ACTIVE
  const beam = new PulseBeam({
    x1: 200,
    y1: 100,
    x2: 200,
    y2: 300,
    cyclePeriod: 4,
    warnDuration: 1,
    fireDuration: 1,
    phaseOffset: 0
  });
  beam.update(0.1);
  assert.equal(beam.state, 'IDLE');
  assert.equal(beam.checkPlayer(drone, bat, 0.1).hit, false);

  beam.update(3.1); // into ACTIVE (3.0..4.0)
  assert.equal(beam.state, 'ACTIVE');
  assert.equal(beam.checkPlayer(drone, bat, 0.1).hit, true);

  // SolarFlare respects RechargeBeacon safeShelter
  const flare = new SolarFlareSystem({ interval: 10, warnDuration: 2, activeDuration: 2, initialDelay: 8.5 });
  flare.update(0.1);
  assert.equal(flare.state, 'ACTIVE');
  assert.equal(flare.checkPlayer(drone, bat, 0.5, true).hit, false);

  // EmpDrone damages & drains battery on contact
  const emp = new EmpDrone({ waypoints: [{ x: 200, y: 200 }, { x: 300, y: 200 }], shockRadius: 40 });
  drone.setShieldRequested(false);
  drone.update(0.05, { x: 0, y: 0 }, bat, []);
  const batBefore = bat.charge;
  const empRes = emp.checkPlayer(drone, bat);
  assert.equal(empRes.hit, true);
  assert.ok(bat.charge < batBefore);
});

test('Pause, Restart, Hull Breach, and Battery Exhaustion states work accurately', () => {
  const engine = new GameEngine({ headless: true });
  engine.startLevel(1);
  assert.equal(engine.state, 'PLAYING');

  // Pause freezes time & player
  engine.step(0.1, { x: 1, y: 0 });
  const tAfterMove = engine.elapsedTime;
  const xAfterMove = engine.player.x;
  engine.togglePause();
  assert.equal(engine.state, 'PAUSED');
  engine.step(0.5, { x: 1, y: 0 });
  assert.equal(engine.elapsedTime, tAfterMove);
  assert.equal(engine.player.x, xAfterMove);

  // Resume & collect first cell, then Restart resets everything
  engine.resume();
  runPathBot(engine, [{ x: 225, y: 350 }], { maxSeconds: 3 });
  assert.ok(engine.score >= CONFIG.SCORING.CELL_PICKUP);

  engine.restartLevel();
  assert.equal(engine.state, 'PLAYING');
  assert.equal(engine.score, 0);
  assert.equal(engine.elapsedTime, 0);
  assert.equal(engine.battery.charge, 100);
  assert.equal(engine.player.hull, 100);
  assert.equal(engine.player.x, engine.level.spawn.x);
  assert.equal(engine.level.cells.every((c) => !c.collected), true);

  // Battery exhaustion triggers GAME_OVER after timeout
  engine.battery.consume(100);
  for (let i = 0; i < 65; i++) {
    if (engine.state !== 'PLAYING') break;
    engine.step(0.05, { x: 0, y: 0 });
  }
  assert.equal(engine.state, 'GAME_OVER');

  // Hull breach triggers GAME_OVER
  engine.startLevel(1);
  engine.player.takeDamage(150, engine.battery);
  engine.step(0.05, { x: 0, y: 0 });
  assert.equal(engine.state, 'GAME_OVER');
});

test('Level 1 (Structured Tutorial) is cleanly completable with balanced allocation strategy', () => {
  const engine = new GameEngine({ headless: true });
  engine.startLevel(1);

  const waypoints = [
    { x: 225, y: 350 }, // Power Cell 1
    { x: 355, y: 350 }, // Bulkhead gap
    { x: 560, y: 175 }, // Power Cell 2
    { x: 700, y: 200 }, // Upper passage + Beacon 2
    { x: 860, y: 200 }, // Pulse Beam crossing
    { x: 995, y: 350 }  // Extraction Gate
  ];

  runPathBot(engine, waypoints, {
    maxSeconds: 35,
    onTick(eng) {
      const inRad = eng.player.x > 360 && eng.player.x < 550 && eng.player.y > 245 && eng.player.y < 455;
      const pulse = eng.level.hazards.find((h) => h.type === 'pulse');
      const nearPulse = Math.abs(eng.player.x - 860) < 42 && pulse && pulse.state !== 'IDLE';

      if (inRad || nearPulse) {
        eng.setAllocation(50);
        if (!eng.player.shieldActive) eng.toggleShield();
      } else {
        if (eng.player.shieldActive) eng.toggleShield();
        eng.setAllocation(75);
      }
      assert.ok(eng.battery.charge >= 0 && eng.battery.charge <= 100);
      assert.equal(eng.battery.navAllocation + eng.battery.defAllocation, 100);
    }
  });

  assert.equal(engine.state, 'LEVEL_COMPLETE');
  assert.ok(engine.battery.charge > 40, `Expected generous battery left in L1, got ${engine.battery.charge}`);
  assert.ok(engine.player.hull > 70, `Expected high hull left in L1, got ${engine.player.hull}`);
  assert.ok(engine.score > 1000);
});

test('Level 2 (Competing Hazards) is cleanly completable by adapting NAV/DEF and shielding Solar Flares', () => {
  const engine = new GameEngine({ headless: true });
  engine.startLevel(1);

  // Advance from Level 1 to Level 2 via nextLevel simulation
  engine.loadLevel(2, { resetScore: false, keepState: false });
  assert.equal(engine.currentLevelId, 2);

  // Route from bottom-left (95, 585) -> Beacon 1 (405, 350) -> center gap (534, 345) -> Beacon 2 (690, 350) -> lower flank (800, 520) -> Extraction (995, 120)
  const waypoints = [
    { x: 180, y: 585 },
    { x: 315, y: 515 },
    { x: 405, y: 350 }, // Recharge Beacon 1
    { x: 534, y: 345 }, // Power Cell 2 + Center Gap
    { x: 690, y: 350 }, // Recharge Beacon 2
    { x: 750, y: 505 }, // Under right bulkhead
    { x: 830, y: 520 },
    { x: 960, y: 335 }, // Past radiation pocket 2
    { x: 995, y: 120 }  // Extraction Gate
  ];

  runPathBot(engine, waypoints, {
    maxSeconds: 45,
    onTick(eng) {
      const flare = eng.level.solarFlare;
      const flareDanger = flare && flare.state === 'ACTIVE' && !eng.player.onRechargeBeacon;
      const nearPulseA =
        Math.abs(eng.player.x - 534) < 35 &&
        eng.level.hazards.some((h) => h.type === 'pulse' && h.state === 'ACTIVE');

      if (flareDanger || nearPulseA) {
        eng.setAllocation(30); // 70% DEF Aegis shield!
        if (!eng.player.shieldActive) eng.toggleShield();
      } else {
        if (eng.player.shieldActive) eng.toggleShield();
        eng.setAllocation(80); // High NAV to outrun EMP Sentinels & cover distance
      }

      assert.ok(eng.battery.charge >= 0 && eng.battery.charge <= 100);
      assert.equal(eng.battery.navAllocation + eng.battery.defAllocation, 100);
    }
  });

  assert.equal(engine.state, 'GAME_WON', `Expected GAME_WON, got ${engine.state} (${engine.loseReason})`);
  assert.ok(engine.battery.charge > 15, `Expected remaining battery > 15%, got ${engine.battery.charge}`);
  assert.ok(engine.player.hull > 40, `Expected remaining hull > 40%, got ${engine.player.hull}`);
});

test('Reckless allocation strategies demonstrate clear energy vs survival tradeoffs', () => {
  // Strategy A: Leave Shield ON continuously with 0% NAV (100% DEF) -> stalls & drains battery to exhaustion
  const stalledEngine = new GameEngine({ headless: true });
  stalledEngine.startLevel(1);
  stalledEngine.setAllocation(0);
  stalledEngine.toggleShield();
  for (let i = 0; i < 650; i++) {
    if (stalledEngine.state !== 'PLAYING') break;
    stalledEngine.step(0.05, { x: 1, y: 0 });
  }
  assert.equal(stalledEngine.player.x, stalledEngine.level.spawn.x);
  assert.equal(stalledEngine.state, 'GAME_OVER');

  // Strategy B: 100% NAV (0% DEF) rushing straight through Radiation Drift without shield takes hull damage
  const unshieldedEngine = new GameEngine({ headless: true });
  unshieldedEngine.startLevel(1);
  unshieldedEngine.setAllocation(100);
  runPathBot(unshieldedEngine, [{ x: 455, y: 350 }, { x: 560, y: 350 }], { maxSeconds: 6 });
  assert.ok(unshieldedEngine.player.hull < 100, 'Expected unshielded rush through Radiation Drift to damage hull');
});

(function (global) {
  'use strict';

  const CONFIG =
    typeof module !== 'undefined' && module.exports
      ? require('./config')
      : global.G0670.CONFIG;

  const BatterySystem =
    typeof module !== 'undefined' && module.exports
      ? require('./battery')
      : global.G0670.BatterySystem;

  const Drone =
    typeof module !== 'undefined' && module.exports
      ? require('./player')
      : global.G0670.Drone;

  const { createLevel } =
    typeof module !== 'undefined' && module.exports
      ? require('./levels')
      : global.G0670;

  class GameEngine {
    constructor(opts = {}) {
      this.headless = Boolean(opts.headless);
      this.sound = opts.sound || null;
      this.renderer = opts.renderer || null;
      this.hud = opts.hud || null;
      this.input = opts.input || null;
      this.createLevelFn = opts.createLevelFn || createLevel;

      this.battery = new BatterySystem();
      this.player = new Drone();
      this.level = null;

      this.state = 'TITLE'; // TITLE | PLAYING | PAUSED | LEVEL_COMPLETE | GAME_WON | GAME_OVER
      this.previousStateBeforeHelp = null;
      this.currentLevelId = 1;
      this.score = 0;
      this.levelStartScore = 0;
      this.elapsedTime = 0;
      this.totalRunTime = 0;
      this.loseReason = '';

      this._rafId = null;
      this._lastFrameTime = 0;
      this._damageCooldown = 0;
      this._shieldCooldown = 0;
      this._alertCooldown = 0;

      this.loadLevel(1, { resetScore: true, keepState: true });
    }

    loadLevel(levelId, { resetScore = false, keepState = false } = {}) {
      this.currentLevelId = levelId;
      this.level = this.createLevelFn(levelId);

      if (resetScore) {
        this.score = 0;
        this.levelStartScore = 0;
        this.totalRunTime = 0;
      } else {
        this.levelStartScore = this.score;
      }

      this.elapsedTime = 0;
      this.loseReason = '';
      this._damageCooldown = 0;
      this._shieldCooldown = 0;
      this._alertCooldown = 0;

      this.battery.reset(this.level.initialBattery, this.level.initialNavAlloc);
      this.player.reset(this.level.spawn.x, this.level.spawn.y);
      this.renderer?.particles.clear();
      this.input?.clearKeys();
      this.hud?.hideAlert();
      this.hud?.setLevelInfo(this.level);

      if (!keepState) {
        this.state = 'PLAYING';
        this.hud?.showScreen('PLAYING');
      }

      this._syncView(0);
    }

    startLevel(levelId = 1) {
      const resetScore = levelId === 1 || this.state === 'TITLE' || this.state === 'GAME_WON';
      this.loadLevel(levelId, { resetScore, keepState: false });
    }

    restartLevel() {
      this.score = this.levelStartScore;
      this.loadLevel(this.currentLevelId, { resetScore: false, keepState: false });
    }

    nextLevel() {
      if (this.currentLevelId === 1) {
        this.loadLevel(2, { resetScore: false, keepState: false });
      }
    }

    goToMenu() {
      this.state = 'TITLE';
      this.loadLevel(1, { resetScore: true, keepState: true });
      this.hud?.showScreen('TITLE');
    }

    togglePause() {
      if (this.state === 'PLAYING') {
        this.state = 'PAUSED';
        this.input?.clearKeys();
        this.hud?.showScreen('PAUSED');
      } else if (this.state === 'PAUSED') {
        this.resume();
      }
    }

    resume() {
      if (this.state === 'PAUSED') {
        this.state = 'PLAYING';
        this._lastFrameTime = 0;
        this.hud?.showScreen('PLAYING');
      }
    }

    openHelp() {
      if (this.previousStateBeforeHelp) return;
      this.previousStateBeforeHelp = this.state;
      if (this.state === 'PLAYING') {
        this.state = 'PAUSED';
      }
      this.hud?.showScreen('HELP');
    }

    closeHelp() {
      const prev = this.previousStateBeforeHelp || 'TITLE';
      this.previousStateBeforeHelp = null;
      if (prev === 'PLAYING') {
        this.state = 'PLAYING';
        this._lastFrameTime = 0;
        this.hud?.showScreen('PLAYING');
      } else {
        this.state = prev;
        this.hud?.showScreen(prev);
      }
    }

    setAllocation(navPct) {
      if (this.battery.setNavAllocation(navPct)) {
        this.sound?.playAllocShift();
        this._syncHudOnly();
      }
    }

    shiftAllocation(delta) {
      if (this.battery.shiftNavAllocation(delta)) {
        this.sound?.playAllocShift();
        this._syncHudOnly();
      }
    }

    toggleShield() {
      if (this.state !== 'PLAYING') return;
      const res = this.player.toggleShield(this.battery);
      if (res.insufficient) {
        this.sound?.playInsufficientPower();
        const msg =
          this.battery.charge <= 0
            ? 'BATTERY DEPLETED — REACH A RECHARGE BEACON!'
            : 'INSUFFICIENT DEF POWER — ALLOCATE ≥20% TO DEF';
        this.hud?.showAlert(msg, 2.0);
      } else {
        this.sound?.playShieldToggle(res.active);
      }
      this._syncHudOnly();
    }

    step(rawDt, externalMoveVec = null) {
      if (this.state !== 'PLAYING') return;

      const dt = Math.min(0.05, Math.max(0, Number.isFinite(rawDt) ? rawDt : 0));
      if (dt <= 0) return;

      this.elapsedTime += dt;
      this.totalRunTime += dt;

      if (this._damageCooldown > 0) this._damageCooldown = Math.max(0, this._damageCooldown - dt);
      if (this._shieldCooldown > 0) this._shieldCooldown = Math.max(0, this._shieldCooldown - dt);
      if (this._alertCooldown > 0) this._alertCooldown = Math.max(0, this._alertCooldown - dt);
      this.hud?.updateTimers(dt);

      // Update world entities
      for (const h of this.level.hazards) h.update(dt);
      for (const b of this.level.beacons) b.update(dt);
      for (const c of this.level.cells) c.update(dt);
      this.level.gate.update(dt);
      if (this.level.solarFlare) {
        this.level.solarFlare.update(dt);
        if (this.level.solarFlare.justWarned) {
          this.sound?.playFlareWarning();
        }
        if (this.level.solarFlare.justEnded) {
          this.score += CONFIG.SCORING.FLARE_SURVIVED;
        }
      }

      // Check Recharge Beacons before player & battery update
      let onBeacon = false;
      let maxBeaconRate = 0;
      for (const b of this.level.beacons) {
        const inside = b.containsPlayer(this.player);
        b.active = inside;
        if (inside) {
          onBeacon = true;
          maxBeaconRate = Math.max(maxBeaconRate, b.ratePerSec);
        }
      }
      this.player.onRechargeBeacon = onBeacon;
      this.player.activeBeaconRate = maxBeaconRate;

      const moveVec = externalMoveVec || (this.input ? this.input.getMoveVector() : { x: 0, y: 0 });
      const prevShield = this.player.shieldActive;

      this.player.update(dt, moveVec, this.battery, this.level.walls);

      if (prevShield && !this.player.shieldActive && this.player.shieldInsufficient) {
        this.sound?.playInsufficientPower();
        this.hud?.showAlert('SHIELD LOST — INSUFFICIENT DEF OR BATTERY', 2.0);
      }

      if (this.player.navInsufficient && this._alertCooldown <= 0) {
        this.sound?.playInsufficientPower();
        this.hud?.showAlert(
          this.battery.charge <= 0
            ? 'BATTERY EXHAUSTED — THRUSTERS OFFLINE'
            : 'LOW NAV POWER — ALLOCATE ≥10% TO NAV',
          1.8
        );
        this._alertCooldown = 1.2;
      }

      this.battery.update(dt, {
        isMoving: this.player.isThrusting,
        thrustIntensity: this.player.thrustIntensity,
        shieldActive: this.player.shieldActive,
        onRechargeBeacon: this.player.onRechargeBeacon,
        beaconRate: this.player.activeBeaconRate
      });

      // Collect Power Cells
      for (const c of this.level.cells) {
        if (c.checkPickup(this.player, this.battery)) {
          this.score += CONFIG.SCORING.CELL_PICKUP;
          this.sound?.playPickup();
          this.renderer?.particles.burst(c.x, c.y, '#22d3ee', 14, 140);
        }
      }

      // Hazard Collisions
      let tookHullDamage = false;
      let tookShieldHit = false;

      for (const h of this.level.hazards) {
        const res = h.checkPlayer(this.player, this.battery, dt);
        if (res.hit) {
          if (res.hullDamage > 0) tookHullDamage = true;
          else if (res.shielded) tookShieldHit = true;
        }
      }

      if (this.level.solarFlare) {
        const flareRes = this.level.solarFlare.checkPlayer(
          this.player,
          this.battery,
          dt,
          this.player.onRechargeBeacon
        );
        if (flareRes.hit) {
          if (flareRes.hullDamage > 0) tookHullDamage = true;
          else if (flareRes.shielded) tookShieldHit = true;
        }
      }

      if (tookHullDamage && this._damageCooldown <= 0) {
        this.sound?.playDamage(false);
        this.renderer?.triggerShake(6, 0.22);
        this.renderer?.particles.burst(this.player.x, this.player.y, '#f43f5e', 10, 130);
        this._damageCooldown = 0.28;
      } else if (tookShieldHit && this._shieldCooldown <= 0) {
        this.sound?.playDamage(true);
        this.renderer?.particles.burst(this.player.x, this.player.y, '#f59e0b', 6, 90);
        this._shieldCooldown = 0.35;
      }

      // Check Terminal States
      if (this.player.isDestroyed()) {
        this.state = 'GAME_OVER';
        this.loseReason = 'Hull integrity reached 0%. Raise shields (DEF ≥ 40%) or avoid active hazards.';
        this.sound?.playGameOver();
        this.hud?.showScreen('GAME_OVER', this.getSummary({ reason: this.loseReason }));
      } else if (this.player.isStranded()) {
        this.state = 'GAME_OVER';
        this.loseReason =
          'Battery exhausted outside a Recharge Beacon. Toggle shields OFF when safe and use 50/50 balance.';
        this.sound?.playGameOver();
        this.hud?.showScreen('GAME_OVER', this.getSummary({ reason: this.loseReason }));
      } else if (this.level.gate.isReachedBy(this.player)) {
        const clearBonus =
          this.level.id === 1 ? CONFIG.SCORING.LEVEL_1_CLEAR : CONFIG.SCORING.LEVEL_2_CLEAR;
        const batBonus = Math.round(this.battery.charge * CONFIG.SCORING.BATTERY_MULT);
        const hullBonus = Math.round(this.player.hull * CONFIG.SCORING.HULL_MULT);
        this.score += clearBonus + batBonus + hullBonus;

        this.sound?.playLevelClear();
        this.renderer?.particles.burst(this.level.gate.x, this.level.gate.y, '#10b981', 24, 180);

        if (this.level.id === 1) {
          this.state = 'LEVEL_COMPLETE';
          this.hud?.showScreen('LEVEL_COMPLETE', this.getSummary());
        } else {
          this.state = 'GAME_WON';
          this.hud?.showScreen('GAME_WON', this.getSummary());
        }
      }

      this._syncView(dt);
    }

    getSummary(extra = {}) {
      return {
        levelId: this.currentLevelId,
        elapsedTime: this.elapsedTime,
        totalRunTime: this.totalRunTime,
        batteryLeft: this.battery.getPercent(),
        hullLeft: (this.player.hull / this.player.maxHull) * 100,
        score: this.score,
        ...extra
      };
    }

    _syncHudOnly() {
      this.hud?.update({
        battery: this.battery,
        player: this.player,
        level: this.level,
        elapsedTime: this.elapsedTime,
        score: this.score,
        state: this.state
      });
    }

    _syncView(dt) {
      if (this.headless) return;
      this.renderer?.update(dt, this.player, this.battery);
      this.renderer?.render({
        level: this.level,
        player: this.player,
        battery: this.battery
      });
      this._syncHudOnly();
    }

    startLoop() {
      if (this.headless || typeof requestAnimationFrame === 'undefined') return;
      if (this._rafId !== null) return;

      const tick = (timestamp) => {
        if (!this._lastFrameTime) this._lastFrameTime = timestamp;
        const dt = (timestamp - this._lastFrameTime) / 1000;
        this._lastFrameTime = timestamp;

        if (this.state === 'PLAYING') {
          this.step(dt);
        } else {
          this._syncView(Math.min(0.05, Math.max(0, dt)));
        }

        this._rafId = requestAnimationFrame(tick);
      };

      this._rafId = requestAnimationFrame(tick);
    }

    stopLoop() {
      if (this._rafId !== null && typeof cancelAnimationFrame !== 'undefined') {
        cancelAnimationFrame(this._rafId);
        this._rafId = null;
      }
    }
  }

  global.G0670 = global.G0670 || {};
  global.G0670.GameEngine = GameEngine;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = GameEngine;
  }
})(typeof window !== 'undefined' ? window : globalThis);

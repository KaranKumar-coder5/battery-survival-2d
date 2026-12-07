(function (global) {
  'use strict';

  function distToSegment(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const lenSq = dx * dx + dy * dy;
    if (lenSq === 0) return Math.hypot(px - x1, py - y1);
    const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
    const projX = x1 + t * dx;
    const projY = y1 + t * dy;
    return Math.hypot(px - projX, py - projY);
  }

  class RadiationZone {
    constructor({ x, y, radius, damagePerSec = 14, label = 'RADIATION ZONE' }) {
      this.type = 'radiation';
      this.x = x;
      this.y = y;
      this.radius = radius;
      this.damagePerSec = damagePerSec;
      this.label = label;
      this.phase = Math.random() * Math.PI * 2;
    }

    update(dt) {
      this.phase += dt * 2.2;
    }

    checkPlayer(player, battery, dt) {
      const dist = Math.hypot(player.x - this.x, player.y - this.y);
      if (dist <= this.radius + player.radius * 0.75) {
        const tier = battery.getShieldTier();
        if (player.shieldActive && tier.blocksMinor) {
          // Standard / Aegis shield fully neutralizes ambient radiation
          player.shieldFlashTimer = Math.max(player.shieldFlashTimer, 0.08);
          return { hit: true, hullDamage: 0, shielded: true, source: this.label };
        }
        const res = player.takeDamage(this.damagePerSec * dt, battery, { continuous: true });
        return { hit: true, ...res, source: this.label };
      }
      return { hit: false, hullDamage: 0, shielded: false };
    }
  }

  class PulseBeam {
    constructor({
      x1,
      y1,
      x2,
      y2,
      width = 22,
      cyclePeriod = 5.5,
      warnDuration = 1.8,
      fireDuration = 1.5,
      phaseOffset = 0,
      damagePerSec = 34,
      label = 'THERMAL PULSE'
    }) {
      this.type = 'pulse';
      this.x1 = x1;
      this.y1 = y1;
      this.x2 = x2;
      this.y2 = y2;
      this.width = width;
      this.cyclePeriod = cyclePeriod;
      this.warnDuration = warnDuration;
      this.fireDuration = fireDuration;
      this.elapsed = phaseOffset % cyclePeriod;
      this.damagePerSec = damagePerSec;
      this.label = label;
      this.state = 'IDLE'; // IDLE | WARNING | ACTIVE
      this.stateProgress = 0;
    }

    update(dt) {
      this.elapsed = (this.elapsed + dt) % this.cyclePeriod;
      const warnStart = this.cyclePeriod - this.warnDuration - this.fireDuration;
      const fireStart = this.cyclePeriod - this.fireDuration;

      if (this.elapsed >= fireStart) {
        this.state = 'ACTIVE';
        this.stateProgress = (this.elapsed - fireStart) / this.fireDuration;
      } else if (this.elapsed >= warnStart) {
        this.state = 'WARNING';
        this.stateProgress = (this.elapsed - warnStart) / this.warnDuration;
      } else {
        this.state = 'IDLE';
        this.stateProgress = this.elapsed / Math.max(0.01, warnStart);
      }
    }

    checkPlayer(player, battery, dt) {
      if (this.state !== 'ACTIVE') return { hit: false, hullDamage: 0, shielded: false };
      const dist = distToSegment(player.x, player.y, this.x1, this.y1, this.x2, this.y2);
      if (dist <= this.width * 0.5 + player.radius * 0.8) {
        const res = player.takeDamage(this.damagePerSec * dt, battery, { continuous: true });
        return { hit: true, ...res, source: this.label };
      }
      return { hit: false, hullDamage: 0, shielded: false };
    }
  }

  class EmpDrone {
    constructor({
      waypoints,
      speed = 92,
      radius = 15,
      shockRadius = 46,
      damage = 18,
      batteryDrain = 6,
      label = 'EMP SENTINEL'
    }) {
      this.type = 'emp';
      this.waypoints = waypoints;
      this.speed = speed;
      this.radius = radius;
      this.shockRadius = shockRadius;
      this.damage = damage;
      this.batteryDrain = batteryDrain;
      this.label = label;

      this.targetIndex = waypoints.length > 1 ? 1 : 0;
      this.x = waypoints[0].x;
      this.y = waypoints[0].y;
      this.angle = 0;
      this.pulsePhase = 0;
      this.shockFlash = 0;
    }

    update(dt) {
      this.pulsePhase += dt * 4;
      if (this.shockFlash > 0) this.shockFlash = Math.max(0, this.shockFlash - dt);
      if (this.waypoints.length < 2) return;

      const target = this.waypoints[this.targetIndex];
      const dx = target.x - this.x;
      const dy = target.y - this.y;
      const dist = Math.hypot(dx, dy);

      if (dist < 3) {
        this.targetIndex = (this.targetIndex + 1) % this.waypoints.length;
      } else {
        const step = Math.min(dist, this.speed * dt);
        this.x += (dx / dist) * step;
        this.y += (dy / dist) * step;
        this.angle = Math.atan2(dy, dx);
      }
    }

    checkPlayer(player, battery) {
      const dist = Math.hypot(player.x - this.x, player.y - this.y);
      if (dist <= this.shockRadius + player.radius * 0.6) {
        if (player.invulnTimer > 0) return { hit: false, hullDamage: 0, shielded: false };

        const res = player.takeDamage(this.damage, battery, { continuous: false });
        const drain = res.shielded ? this.batteryDrain * 0.35 : this.batteryDrain;
        battery.consume(drain);
        this.shockFlash = 0.35;
        return { hit: true, ...res, batteryDrained: drain, source: this.label };
      }
      return { hit: false, hullDamage: 0, shielded: false };
    }
  }

  class SolarFlareSystem {
    constructor({
      interval = 14,
      warnDuration = 3.2,
      activeDuration = 2.6,
      damagePerSec = 22,
      initialDelay = 4
    } = {}) {
      this.type = 'solar_flare';
      this.interval = interval;
      this.warnDuration = warnDuration;
      this.activeDuration = activeDuration;
      this.damagePerSec = damagePerSec;
      this.timer = initialDelay;
      this.state = 'IDLE'; // IDLE | WARNING | ACTIVE
      this.remaining = 0;
      this.justWarned = false;
      this.justEnded = false;
    }

    update(dt) {
      this.justWarned = false;
      this.justEnded = false;
      this.timer += dt;

      const warnStart = this.interval - this.warnDuration - this.activeDuration;
      const activeStart = this.interval - this.activeDuration;

      if (this.timer >= this.interval) {
        this.timer -= this.interval;
        this.state = 'IDLE';
        this.remaining = 0;
        this.justEnded = true;
      } else if (this.timer >= activeStart) {
        this.state = 'ACTIVE';
        this.remaining = this.interval - this.timer;
      } else if (this.timer >= warnStart) {
        if (this.state !== 'WARNING') this.justWarned = true;
        this.state = 'WARNING';
        this.remaining = activeStart - this.timer;
      } else {
        this.state = 'IDLE';
        this.remaining = warnStart - this.timer;
      }
    }

    checkPlayer(player, battery, dt, insideSafeZone = false) {
      if (this.state !== 'ACTIVE' || insideSafeZone) {
        return { hit: false, hullDamage: 0, shielded: false };
      }
      const res = player.takeDamage(this.damagePerSec * dt, battery, { continuous: true });
      return { hit: true, ...res, source: 'SOLAR FLARE' };
    }
  }

  global.G0670 = global.G0670 || {};
  global.G0670.Hazards = {
    RadiationZone,
    PulseBeam,
    EmpDrone,
    SolarFlareSystem,
    distToSegment
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      RadiationZone,
      PulseBeam,
      EmpDrone,
      SolarFlareSystem,
      distToSegment
    };
  }
})(typeof window !== 'undefined' ? window : globalThis);

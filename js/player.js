(function (global) {
  'use strict';

  const CONFIG =
    typeof module !== 'undefined' && module.exports
      ? require('./config')
      : global.G0670.CONFIG;

  class Drone {
    constructor(x = 100, y = 350) {
      this.x = x;
      this.y = y;
      this.vx = 0;
      this.vy = 0;
      this.radius = CONFIG.PLAYER.RADIUS;
      this.angle = 0;

      this.maxHull = CONFIG.PLAYER.MAX_HULL;
      this.hull = this.maxHull;

      this.shieldRequested = false;
      this.shieldActive = false;
      this.shieldInsufficient = false;
      this.navInsufficient = false;

      this.isThrusting = false;
      this.thrustIntensity = 0;

      this.invulnTimer = 0;
      this.hitFlashTimer = 0;
      this.shieldFlashTimer = 0;
      this.strandedTimer = 0;
      this.onRechargeBeacon = false;
      this.activeBeaconRate = 0;
    }

    reset(x, y) {
      this.x = x;
      this.y = y;
      this.vx = 0;
      this.vy = 0;
      this.angle = 0;
      this.hull = this.maxHull;
      this.shieldRequested = false;
      this.shieldActive = false;
      this.shieldInsufficient = false;
      this.navInsufficient = false;
      this.isThrusting = false;
      this.thrustIntensity = 0;
      this.invulnTimer = 0;
      this.hitFlashTimer = 0;
      this.shieldFlashTimer = 0;
      this.strandedTimer = 0;
      this.onRechargeBeacon = false;
      this.activeBeaconRate = 0;
    }

    setShieldRequested(active) {
      this.shieldRequested = Boolean(active);
    }

    toggleShield(battery) {
      if (!this.shieldRequested) {
        if (!battery.hasDefPower()) {
          this.shieldRequested = false;
          this.shieldActive = false;
          this.shieldInsufficient = true;
          return { active: false, insufficient: true };
        }
        this.shieldRequested = true;
        this.shieldActive = true;
        this.shieldInsufficient = false;
        return { active: true, insufficient: false };
      } else {
        this.shieldRequested = false;
        this.shieldActive = false;
        this.shieldInsufficient = false;
        return { active: false, insufficient: false };
      }
    }

    update(dt, inputVector, battery, walls = []) {
      if (!Number.isFinite(dt) || dt <= 0) return;

      if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
      if (this.hitFlashTimer > 0) this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);
      if (this.shieldFlashTimer > 0) this.shieldFlashTimer = Math.max(0, this.shieldFlashTimer - dt);

      const ix = inputVector ? inputVector.x : 0;
      const iy = inputVector ? inputVector.y : 0;
      const rawMag = Math.hypot(ix, iy);
      const clampedMag = Math.min(1, rawMag);
      const nx = rawMag > 0.001 ? ix / rawMag : 0;
      const ny = rawMag > 0.001 ? iy / rawMag : 0;

      const tryingToMove = clampedMag > 0.05;
      const navMult = battery.getNavSpeedMultiplier();

      if (tryingToMove && navMult <= 0) {
        this.navInsufficient = true;
        this.isThrusting = false;
        this.thrustIntensity = 0;
      } else {
        this.navInsufficient = false;
        this.isThrusting = tryingToMove && navMult > 0;
        this.thrustIntensity = this.isThrusting ? clampedMag : 0;
      }

      if (this.isThrusting) {
        const maxSpeed = CONFIG.PLAYER.BASE_SPEED * navMult * clampedMag;
        const targetVx = nx * maxSpeed;
        const targetVy = ny * maxSpeed;
        const blend = Math.min(1, (CONFIG.PLAYER.ACCEL * dt) / Math.max(1, maxSpeed));
        this.vx += (targetVx - this.vx) * blend;
        this.vy += (targetVy - this.vy) * blend;
        this.angle = Math.atan2(ny, nx);
      } else {
        const damp = Math.exp(-CONFIG.PLAYER.FRICTION * dt);
        this.vx *= damp;
        this.vy *= damp;
        if (Math.hypot(this.vx, this.vy) < 4) {
          this.vx = 0;
          this.vy = 0;
        }
      }

      this.x += this.vx * dt;
      this.y += this.vy * dt;

      this._resolveCollisions(walls);

      // Update shield status against available DEF allocation and charge
      if (this.shieldRequested) {
        if (battery.hasDefPower()) {
          this.shieldActive = true;
          this.shieldInsufficient = false;
        } else {
          this.shieldActive = false;
          this.shieldRequested = false;
          this.shieldInsufficient = true;
        }
      } else {
        this.shieldActive = false;
        if (battery.defAllocation >= CONFIG.BATTERY.MIN_DEF_THRESHOLD && battery.charge > 0) {
          this.shieldInsufficient = false;
        }
      }

      // Stranded tracking when battery hits 0 outside a recharge pad
      if (battery.charge <= 0 && !this.onRechargeBeacon) {
        this.strandedTimer += dt;
      } else {
        this.strandedTimer = 0;
      }
    }

    _resolveCollisions(walls) {
      const pad = CONFIG.ARENA_PADDING + this.radius;
      const maxX = CONFIG.ARENA_WIDTH - pad;
      const maxY = CONFIG.ARENA_HEIGHT - pad;

      if (this.x < pad) {
        this.x = pad;
        if (this.vx < 0) this.vx = 0;
      } else if (this.x > maxX) {
        this.x = maxX;
        if (this.vx > 0) this.vx = 0;
      }

      if (this.y < pad) {
        this.y = pad;
        if (this.vy < 0) this.vy = 0;
      } else if (this.y > maxY) {
        this.y = maxY;
        if (this.vy > 0) this.vy = 0;
      }

      for (const w of walls) {
        const closestX = Math.max(w.x, Math.min(this.x, w.x + w.w));
        const closestY = Math.max(w.y, Math.min(this.y, w.y + w.h));
        const dx = this.x - closestX;
        const dy = this.y - closestY;
        const distSq = dx * dx + dy * dy;

        if (distSq < this.radius * this.radius) {
          const dist = Math.sqrt(distSq);
          if (dist > 0.0001) {
            const overlap = this.radius - dist;
            const px = dx / dist;
            const py = dy / dist;
            this.x += px * overlap;
            this.y += py * overlap;
            const vn = this.vx * px + this.vy * py;
            if (vn < 0) {
              this.vx -= vn * px;
              this.vy -= vn * py;
            }
          } else {
            // Center inside rectangle fallback
            const leftPen = this.x - w.x;
            const rightPen = w.x + w.w - this.x;
            const topPen = this.y - w.y;
            const bottomPen = w.y + w.h - this.y;
            const minPen = Math.min(leftPen, rightPen, topPen, bottomPen);
            if (minPen === leftPen) this.x = w.x - this.radius;
            else if (minPen === rightPen) this.x = w.x + w.w + this.radius;
            else if (minPen === topPen) this.y = w.y - this.radius;
            else this.y = w.y + w.h + this.radius;
          }
        }
      }
    }

    takeDamage(rawAmount, battery, { continuous = false } = {}) {
      if (!Number.isFinite(rawAmount) || rawAmount <= 0) return { hullDamage: 0, shielded: false };
      if (!continuous && this.invulnTimer > 0) return { hullDamage: 0, shielded: false };

      let absorbed = 0;
      let shielded = false;

      if (this.shieldActive && battery.hasDefPower()) {
        const tier = battery.getShieldTier();
        absorbed = tier.absorb;
        shielded = absorbed > 0;
        this.shieldFlashTimer = 0.2;
      }

      const finalDamage = rawAmount * (1 - absorbed);
      if (finalDamage > 0) {
        this.hull = Math.max(0, this.hull - finalDamage);
        this.hitFlashTimer = Math.max(this.hitFlashTimer, continuous ? 0.12 : 0.35);
      }

      if (!continuous) {
        this.invulnTimer = CONFIG.PLAYER.INVULN_DURATION;
      }

      return { hullDamage: finalDamage, shielded };
    }

    isDestroyed() {
      return this.hull <= 0;
    }

    isStranded() {
      return this.strandedTimer >= CONFIG.PLAYER.STRANDED_TIMEOUT;
    }
  }

  global.G0670 = global.G0670 || {};
  global.G0670.Drone = Drone;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = Drone;
  }
})(typeof window !== 'undefined' ? window : globalThis);

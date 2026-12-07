(function (global) {
  'use strict';

  const CONFIG =
    typeof module !== 'undefined' && module.exports
      ? require('./config')
      : global.G0670.CONFIG;

  class BatterySystem {
    constructor(opts = {}) {
      this.maxCapacity = opts.maxCapacity ?? CONFIG.BATTERY.MAX_CAPACITY;
      this.charge = this._clampCharge(opts.initialCharge ?? CONFIG.BATTERY.INITIAL_CHARGE);
      this.navAllocation = this._clampAlloc(opts.initialNav ?? CONFIG.BATTERY.INITIAL_NAV_ALLOC);

      this.lastNavDrain = 0;
      this.lastDefDrain = 0;
      this.lastRechargeRate = 0;
      this.lastNetRate = 0;
      this.harmonicRecharging = false;
    }

    get defAllocation() {
      return 100 - this.navAllocation;
    }

    _clampCharge(val) {
      if (!Number.isFinite(val)) return 0;
      return Math.max(0, Math.min(this.maxCapacity, val));
    }

    _clampAlloc(val) {
      if (!Number.isFinite(val)) return CONFIG.BATTERY.INITIAL_NAV_ALLOC;
      return Math.max(0, Math.min(100, Math.round(val)));
    }

    reset(initialCharge = CONFIG.BATTERY.INITIAL_CHARGE, initialNav = CONFIG.BATTERY.INITIAL_NAV_ALLOC) {
      this.charge = this._clampCharge(initialCharge);
      this.navAllocation = this._clampAlloc(initialNav);
      this.lastNavDrain = 0;
      this.lastDefDrain = 0;
      this.lastRechargeRate = 0;
      this.lastNetRate = 0;
      this.harmonicRecharging = false;
    }

    setNavAllocation(pct) {
      const next = this._clampAlloc(pct);
      const changed = next !== this.navAllocation;
      this.navAllocation = next;
      return changed;
    }

    shiftNavAllocation(delta) {
      return this.setNavAllocation(this.navAllocation + delta);
    }

    hasNavPower() {
      return this.charge > 0 && this.navAllocation >= CONFIG.BATTERY.MIN_NAV_THRESHOLD;
    }

    hasDefPower() {
      return this.charge > 0 && this.defAllocation >= CONFIG.BATTERY.MIN_DEF_THRESHOLD;
    }

    isHarmonicBalanced() {
      return (
        this.navAllocation >= CONFIG.BATTERY.HARMONIC_MIN &&
        this.navAllocation <= CONFIG.BATTERY.HARMONIC_MAX
      );
    }

    getNavSpeedMultiplier() {
      if (!this.hasNavPower()) return 0;
      return 0.28 + 0.72 * (this.navAllocation / 100);
    }

    getNavStatusLabel() {
      if (this.charge <= 0) return 'DEPLETED';
      if (this.navAllocation < CONFIG.BATTERY.MIN_NAV_THRESHOLD) return 'INSUFFICIENT NAV';
      if (this.navAllocation >= 75) return 'OVERDRIVE THRUST';
      if (this.navAllocation >= 40) return 'CRUISE SPEED';
      return 'LOW THRUST';
    }

    getShieldTier() {
      for (const tier of CONFIG.SHIELD_TIERS) {
        if (this.defAllocation >= tier.minDef) {
          return tier;
        }
      }
      return CONFIG.SHIELD_TIERS[CONFIG.SHIELD_TIERS.length - 1];
    }

    getNavDrainRate(thrustIntensity = 1) {
      if (!this.hasNavPower() || thrustIntensity <= 0) return 0;
      const clampedThrust = Math.max(0, Math.min(1, thrustIntensity));
      return (
        (CONFIG.BATTERY.NAV_DRAIN_BASE + CONFIG.BATTERY.NAV_DRAIN_SCALE * (this.navAllocation / 100)) *
        clampedThrust
      );
    }

    getDefDrainRate(shieldActive) {
      if (!shieldActive || !this.hasDefPower()) return 0;
      return CONFIG.BATTERY.DEF_DRAIN_BASE + CONFIG.BATTERY.DEF_DRAIN_SCALE * (this.defAllocation / 100);
    }

    consume(amount) {
      if (!Number.isFinite(amount) || amount <= 0) return 0;
      const prev = this.charge;
      this.charge = this._clampCharge(this.charge - amount);
      return prev - this.charge;
    }

    recharge(amount) {
      if (!Number.isFinite(amount) || amount <= 0) return 0;
      const prev = this.charge;
      this.charge = this._clampCharge(this.charge + amount);
      return this.charge - prev;
    }

    update(dt, state = {}) {
      if (!Number.isFinite(dt) || dt <= 0) return;

      const {
        isMoving = false,
        thrustIntensity = 0,
        shieldActive = false,
        onRechargeBeacon = false,
        beaconRate = 0
      } = state;

      const navDrain = this.getNavDrainRate(isMoving ? thrustIntensity : 0);
      const defDrain = this.getDefDrainRate(shieldActive);
      const balanced = this.isHarmonicBalanced();

      let rechargeRate = 0;
      let harmonicPassive = false;

      if (onRechargeBeacon && beaconRate > 0) {
        rechargeRate += beaconRate * (balanced ? 1.5 : 1.0);
      } else if (balanced && !isMoving && !shieldActive && this.charge > 0 && this.charge < this.maxCapacity) {
        rechargeRate += CONFIG.BATTERY.HARMONIC_TRICKLE_RATE;
        harmonicPassive = true;
      }

      const netRate = rechargeRate - (navDrain + defDrain);
      this.charge = this._clampCharge(this.charge + netRate * dt);

      this.lastNavDrain = navDrain;
      this.lastDefDrain = defDrain;
      this.lastRechargeRate = rechargeRate;
      this.lastNetRate = netRate;
      this.harmonicRecharging = harmonicPassive || (onRechargeBeacon && balanced);
    }

    getPercent() {
      return (this.charge / this.maxCapacity) * 100;
    }

    isLow() {
      return this.charge <= CONFIG.BATTERY.LOW_BATTERY_WARNING;
    }
  }

  global.G0670 = global.G0670 || {};
  global.G0670.BatterySystem = BatterySystem;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = BatterySystem;
  }
})(typeof window !== 'undefined' ? window : globalThis);

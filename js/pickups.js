(function (global) {
  'use strict';

  class RechargeBeacon {
    constructor({ x, y, radius = 44, ratePerSec = 11, safeShelter = true, label = 'RECHARGE BEACON' }) {
      this.x = x;
      this.y = y;
      this.radius = radius;
      this.ratePerSec = ratePerSec;
      this.safeShelter = safeShelter;
      this.label = label;
      this.phase = Math.random() * Math.PI * 2;
      this.active = false;
    }

    update(dt) {
      this.phase += dt * 2.5;
    }

    containsPlayer(player) {
      return Math.hypot(player.x - this.x, player.y - this.y) <= this.radius + player.radius * 0.45;
    }
  }

  class PowerCell {
    constructor({ x, y, radius = 14, amount = 18 }) {
      this.x = x;
      this.y = y;
      this.radius = radius;
      this.amount = amount;
      this.collected = false;
      this.bobPhase = Math.random() * Math.PI * 2;
    }

    update(dt) {
      this.bobPhase += dt * 3.4;
    }

    checkPickup(player, battery) {
      if (this.collected) return false;
      const dist = Math.hypot(player.x - this.x, player.y - this.y);
      if (dist <= this.radius + player.radius) {
        this.collected = true;
        battery.recharge(this.amount);
        return true;
      }
      return false;
    }
  }

  class ExtractionGate {
    constructor({ x, y, radius = 38 }) {
      this.x = x;
      this.y = y;
      this.radius = radius;
      this.phase = 0;
    }

    update(dt) {
      this.phase += dt * 2.8;
    }

    isReachedBy(player) {
      return Math.hypot(player.x - this.x, player.y - this.y) <= this.radius + player.radius * 0.4;
    }
  }

  global.G0670 = global.G0670 || {};
  global.G0670.Pickups = {
    RechargeBeacon,
    PowerCell,
    ExtractionGate
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      RechargeBeacon,
      PowerCell,
      ExtractionGate
    };
  }
})(typeof window !== 'undefined' ? window : globalThis);

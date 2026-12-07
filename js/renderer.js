(function (global) {
  'use strict';

  const CONFIG =
    typeof module !== 'undefined' && module.exports
      ? require('./config')
      : global.G0670.CONFIG;

  class ParticleSystem {
    constructor() {
      this.particles = [];
    }

    clear() {
      this.particles.length = 0;
    }

    spawn(x, y, vx, vy, color, size = 3, life = 0.45) {
      if (this.particles.length > 260) return;
      this.particles.push({ x, y, vx, vy, color, size, life, maxLife: life });
    }

    burst(x, y, color, count = 12, speed = 120) {
      for (let i = 0; i < count; i++) {
        const a = (Math.PI * 2 * i) / count + Math.random() * 0.4;
        const s = speed * (0.45 + Math.random() * 0.75);
        this.spawn(x, y, Math.cos(a) * s, Math.sin(a) * s, color, 2.5 + Math.random() * 2.5, 0.35 + Math.random() * 0.35);
      }
    }

    update(dt) {
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.96;
        p.vy *= 0.96;
        p.life -= dt;
        if (p.life <= 0) {
          this.particles.splice(i, 1);
        }
      }
    }

    draw(ctx) {
      for (const p of this.particles) {
        const alpha = Math.max(0, p.life / p.maxLife);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.4 + 0.6 * alpha), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
  }

  class ArenaRenderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.particles = new ParticleSystem();
      this.shakeTimer = 0;
      this.shakeIntensity = 0;
      this.time = 0;
    }

    triggerShake(intensity = 6, duration = 0.22) {
      this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
      this.shakeTimer = Math.max(this.shakeTimer, duration);
    }

    update(dt, player, battery) {
      this.time += dt;
      if (this.shakeTimer > 0) {
        this.shakeTimer = Math.max(0, this.shakeTimer - dt);
        if (this.shakeTimer === 0) this.shakeIntensity = 0;
      }

      if (player && player.isThrusting && battery.hasNavPower()) {
        const backX = player.x - Math.cos(player.angle) * (player.radius + 3);
        const backY = player.y - Math.sin(player.angle) * (player.radius + 3);
        const spread = (Math.random() - 0.5) * 0.7;
        const speed = 70 + battery.navAllocation * 1.1;
        this.particles.spawn(
          backX,
          backY,
          -Math.cos(player.angle + spread) * speed,
          -Math.sin(player.angle + spread) * speed,
          battery.navAllocation >= 70 ? '#67e8f9' : '#22d3ee',
          2.8,
          0.26
        );
      }

      this.particles.update(dt);
    }

    render(world) {
      const ctx = this.ctx;
      const W = CONFIG.ARENA_WIDTH;
      const H = CONFIG.ARENA_HEIGHT;

      ctx.save();
      if (this.shakeTimer > 0) {
        const sx = (Math.random() - 0.5) * this.shakeIntensity * 2;
        const sy = (Math.random() - 0.5) * this.shakeIntensity * 2;
        ctx.translate(sx, sy);
      }

      this._drawBackground(ctx, W, H);
      this._drawBeacons(ctx, world.level.beacons, world.battery);
      this._drawGate(ctx, world.level.gate);
      this._drawHazards(ctx, world.level.hazards);
      this._drawWalls(ctx, world.level.walls);
      this._drawCells(ctx, world.level.cells);
      this.particles.draw(ctx);
      this._drawPlayer(ctx, world.player, world.battery);
      this._drawSolarFlare(ctx, world.level.solarFlare, W, H);
      this._drawArenaFrame(ctx, W, H);

      ctx.restore();
    }

    _drawBackground(ctx, W, H) {
      ctx.fillStyle = '#060c16';
      ctx.fillRect(0, 0, W, H);

      // Subtle sci-fi coordinate grid
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.065)';
      ctx.lineWidth = 1;
      const step = 50;
      ctx.beginPath();
      for (let x = step; x < W; x += step) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, H);
      }
      for (let y = step; y < H; y += step) {
        ctx.moveTo(0, y);
        ctx.lineTo(W, y);
      }
      ctx.stroke();

      // Subtle sector crosshairs
      ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
      ctx.font = '11px Consolas, monospace';
      ctx.fillText('SECTOR GRID // G0670', 38, 46);
    }

    _drawArenaFrame(ctx, W, H) {
      const p = CONFIG.ARENA_PADDING;
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.35)';
      ctx.lineWidth = 2;
      ctx.strokeRect(p, p, W - p * 2, H - p * 2);
    }

    _drawWalls(ctx, walls) {
      for (const w of walls) {
        ctx.fillStyle = '#111e33';
        ctx.fillRect(w.x, w.y, w.w, w.h);
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(w.x + 0.5, w.y + 0.5, w.w - 1, w.h - 1);

        // Diagonal hazard hash stripes on bulkheads
        ctx.save();
        ctx.beginPath();
        ctx.rect(w.x, w.y, w.w, w.h);
        ctx.clip();
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.12)';
        ctx.lineWidth = 4;
        for (let y = w.y - w.w; y < w.y + w.h + w.w; y += 18) {
          ctx.beginPath();
          ctx.moveTo(w.x, y);
          ctx.lineTo(w.x + w.w, y + w.w);
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    _drawBeacons(ctx, beacons, battery) {
      const balanced = battery.isHarmonicBalanced();
      for (const b of beacons) {
        const pulse = 0.5 + 0.5 * Math.sin(b.phase);
        const grad = ctx.createRadialGradient(b.x, b.y, 4, b.x, b.y, b.radius);
        grad.addColorStop(0, b.active ? 'rgba(56, 189, 248, 0.45)' : 'rgba(14, 165, 233, 0.28)');
        grad.addColorStop(1, 'rgba(14, 165, 233, 0.03)');

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = b.active && balanced ? '#10b981' : '#38bdf8';
        ctx.lineWidth = b.active ? 2.5 : 1.5;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.radius - 2 + pulse * 2, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = '#bae6fd';
        ctx.font = 'bold 10px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(b.active ? 'CHARGING' : 'RECHARGE', b.x, b.y + 1);
        if (b.safeShelter) {
          ctx.fillStyle = 'rgba(186, 230, 253, 0.72)';
          ctx.font = '9px Consolas, monospace';
          ctx.fillText('SAFE ZONE', b.x, b.y + 12);
        }
      }
      ctx.textAlign = 'left';
    }

    _drawGate(ctx, gate) {
      const pulse = 0.5 + 0.5 * Math.sin(gate.phase);
      const grad = ctx.createRadialGradient(gate.x, gate.y, 6, gate.x, gate.y, gate.radius * 1.35);
      grad.addColorStop(0, 'rgba(16, 185, 129, 0.72)');
      grad.addColorStop(0.6, 'rgba(16, 185, 129, 0.25)');
      grad.addColorStop(1, 'rgba(16, 185, 129, 0)');

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(gate.x, gate.y, gate.radius * 1.35, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.translate(gate.x, gate.y);
      ctx.rotate(gate.phase * 0.7);
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 3;
      ctx.setLineDash([12, 7]);
      ctx.beginPath();
      ctx.arc(0, 0, gate.radius - 4 + pulse * 3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      ctx.fillStyle = '#d1fae5';
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('EXTRACT', gate.x, gate.y + 4);
      ctx.textAlign = 'left';
    }

    _drawCells(ctx, cells) {
      for (const c of cells) {
        if (c.collected) continue;
        const bob = Math.sin(c.bobPhase) * 3;
        ctx.save();
        ctx.translate(c.x, c.y + bob);

        ctx.fillStyle = 'rgba(34, 211, 238, 0.22)';
        ctx.beginPath();
        ctx.arc(0, 0, c.radius + 5, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#0f172a';
        ctx.strokeStyle = '#22d3ee';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(-8, -11, 16, 22, 4);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#34d399';
        ctx.fillRect(-5, -5, 10, 12);
        ctx.fillStyle = '#67e8f9';
        ctx.fillRect(-4, -14, 8, 3);
        ctx.restore();
      }
    }

    _drawHazards(ctx, hazards) {
      for (const h of hazards) {
        if (h.type === 'radiation') {
          const pulse = 0.5 + 0.5 * Math.sin(h.phase);
          const grad = ctx.createRadialGradient(h.x, h.y, 10, h.x, h.y, h.radius);
          grad.addColorStop(0, 'rgba(163, 230, 53, 0.36)');
          grad.addColorStop(0.65, 'rgba(234, 179, 8, 0.22)');
          grad.addColorStop(1, 'rgba(234, 179, 8, 0.04)');

          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(h.x, h.y, h.radius, 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = `rgba(190, 242, 100, ${0.45 + pulse * 0.35})`;
          ctx.lineWidth = 2;
          ctx.setLineDash([8, 6]);
          ctx.beginPath();
          ctx.arc(h.x, h.y, h.radius - 2, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);

          ctx.fillStyle = '#bef264';
          ctx.font = 'bold 10px Consolas, monospace';
          ctx.textAlign = 'center';
          ctx.fillText('RADIATION', h.x, h.y - 4);
          ctx.fillText('DEF ≥ 40%', h.x, h.y + 10);
          ctx.textAlign = 'left';
        } else if (h.type === 'pulse') {
          if (h.state === 'IDLE') {
            ctx.strokeStyle = 'rgba(148, 163, 184, 0.24)';
            ctx.lineWidth = 2;
            ctx.setLineDash([4, 8]);
            ctx.beginPath();
            ctx.moveTo(h.x1, h.y1);
            ctx.lineTo(h.x2, h.y2);
            ctx.stroke();
            ctx.setLineDash([]);
          } else if (h.state === 'WARNING') {
            const blink = Math.sin(this.time * 18) > 0 ? 0.9 : 0.4;
            ctx.strokeStyle = `rgba(245, 158, 11, ${blink})`;
            ctx.lineWidth = 3;
            ctx.setLineDash([10, 6]);
            ctx.beginPath();
            ctx.moveTo(h.x1, h.y1);
            ctx.lineTo(h.x2, h.y2);
            ctx.stroke();
            ctx.setLineDash([]);
          } else if (h.state === 'ACTIVE') {
            ctx.save();
            ctx.lineCap = 'round';
            ctx.strokeStyle = 'rgba(244, 63, 94, 0.42)';
            ctx.lineWidth = h.width + 10;
            ctx.beginPath();
            ctx.moveTo(h.x1, h.y1);
            ctx.lineTo(h.x2, h.y2);
            ctx.stroke();

            ctx.strokeStyle = '#fb7185';
            ctx.lineWidth = h.width * 0.65;
            ctx.beginPath();
            ctx.moveTo(h.x1, h.y1);
            ctx.lineTo(h.x2, h.y2);
            ctx.stroke();

            ctx.strokeStyle = '#fff1f2';
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.moveTo(h.x1, h.y1);
            ctx.lineTo(h.x2, h.y2);
            ctx.stroke();
            ctx.restore();
          }

          // Emitter nodes
          ctx.fillStyle = '#334155';
          ctx.strokeStyle = h.state === 'ACTIVE' ? '#f43f5e' : '#f59e0b';
          ctx.lineWidth = 2;
          for (const [ex, ey] of [
            [h.x1, h.y1],
            [h.x2, h.y2]
          ]) {
            ctx.beginPath();
            ctx.arc(ex, ey, 8, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          }
        } else if (h.type === 'emp') {
          const ringAlpha = 0.25 + 0.2 * Math.sin(h.pulsePhase);
          ctx.fillStyle = h.shockFlash > 0 ? 'rgba(244, 63, 94, 0.35)' : `rgba(168, 85, 247, ${ringAlpha * 0.45})`;
          ctx.beginPath();
          ctx.arc(h.x, h.y, h.shockRadius, 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = h.shockFlash > 0 ? '#fb7185' : `rgba(192, 132, 252, ${ringAlpha + 0.3})`;
          ctx.lineWidth = 1.8;
          ctx.setLineDash([6, 5]);
          ctx.beginPath();
          ctx.arc(h.x, h.y, h.shockRadius, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);

          // EMP Sentinel body
          ctx.save();
          ctx.translate(h.x, h.y);
          ctx.rotate(h.pulsePhase * 0.5);
          ctx.fillStyle = '#1e1b4b';
          ctx.strokeStyle = '#c084fc';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(0, 0, h.radius, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = '#e879f9';
          ctx.beginPath();
          ctx.arc(0, 0, 5, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }
    }

    _drawPlayer(ctx, player, battery) {
      ctx.save();
      ctx.translate(player.x, player.y);

      // Shield dome if active
      if (player.shieldActive) {
        const tier = battery.getShieldTier();
        const color = tier.minDef >= 70 ? '#38bdf8' : '#f59e0b';
        const shieldR = player.radius + 10;

        ctx.fillStyle = player.shieldFlashTimer > 0 ? 'rgba(255,255,255,0.28)' : 'rgba(245, 158, 11, 0.14)';
        ctx.beginPath();
        ctx.arc(0, 0, shieldR, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = color;
        ctx.lineWidth = tier.minDef >= 70 ? 3 : 2.2;
        ctx.beginPath();
        ctx.arc(0, 0, shieldR, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Insufficient power halo around drone
      if (player.navInsufficient || player.shieldInsufficient || player.strandedTimer > 0) {
        ctx.strokeStyle = '#f43f5e';
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.arc(0, 0, player.radius + 14, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Drone hull
      ctx.rotate(player.angle);
      ctx.fillStyle = player.hitFlashTimer > 0 ? '#fda4af' : '#0f172a';
      ctx.strokeStyle = player.hitFlashTimer > 0 ? '#f43f5e' : '#22d3ee';
      ctx.lineWidth = 2.4;

      ctx.beginPath();
      ctx.moveTo(player.radius + 2, 0);
      ctx.lineTo(-player.radius + 2, -player.radius * 0.78);
      ctx.lineTo(-player.radius * 0.55, 0);
      ctx.lineTo(-player.radius + 2, player.radius * 0.78);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Core battery LED on drone
      ctx.fillStyle = battery.isLow() ? '#f43f5e' : battery.isHarmonicBalanced() ? '#10b981' : '#67e8f9';
      ctx.beginPath();
      ctx.arc(-2, 0, 4.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();

      // Floating status tag when stranded or insufficient
      if (player.strandedTimer > 0) {
        const left = Math.max(0, CONFIG.PLAYER.STRANDED_TIMEOUT - player.strandedTimer).toFixed(1);
        ctx.fillStyle = '#fda4af';
        ctx.font = 'bold 11px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`POWER OUT: ${left}s`, player.x, player.y - player.radius - 18);
        ctx.textAlign = 'left';
      } else if (player.navInsufficient) {
        ctx.fillStyle = '#fda4af';
        ctx.font = 'bold 11px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText('LOW NAV!', player.x, player.y - player.radius - 16);
        ctx.textAlign = 'left';
      }
    }

    _drawSolarFlare(ctx, solarFlare, W, H) {
      if (!solarFlare) return;
      if (solarFlare.state === 'WARNING') {
        const pulse = 0.2 + 0.25 * Math.sin(this.time * 12);
        ctx.strokeStyle = `rgba(245, 158, 11, ${pulse + 0.35})`;
        ctx.lineWidth = 10;
        ctx.strokeRect(5, 5, W - 10, H - 10);
      } else if (solarFlare.state === 'ACTIVE') {
        ctx.fillStyle = 'rgba(249, 115, 22, 0.16)';
        ctx.fillRect(0, 0, W, H);
        ctx.strokeStyle = 'rgba(251, 146, 60, 0.85)';
        ctx.lineWidth = 8;
        ctx.strokeRect(4, 4, W - 8, H - 8);
      }
    }
  }

  global.G0670 = global.G0670 || {};
  global.G0670.ArenaRenderer = ArenaRenderer;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { ArenaRenderer, ParticleSystem };
  }
})(typeof window !== 'undefined' ? window : globalThis);

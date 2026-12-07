(function (global) {
  'use strict';

  function formatTime(seconds) {
    const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
    const mins = Math.floor(safe / 60);
    const secs = Math.floor(safe % 60);
    const tenths = Math.floor((safe * 10) % 10);
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
  }

  class HudController {
    constructor(callbacks = {}) {
      this.callbacks = callbacks;
      this.touchControls = null;
      this.alertTimer = 0;

      this.els = {
        levelName: document.getElementById('hud-level-name'),
        difficulty: document.getElementById('hud-difficulty'),

        batteryCard: document.getElementById('battery-card'),
        batteryPct: document.getElementById('hud-battery-pct'),
        batteryBar: document.getElementById('hud-battery-bar'),
        balanceBadge: document.getElementById('hud-balance-badge'),

        hullCard: document.getElementById('hull-card'),
        hullPct: document.getElementById('hud-hull-pct'),
        hullBar: document.getElementById('hud-hull-bar'),
        shieldBadge: document.getElementById('hud-shield-badge'),

        timer: document.getElementById('hud-timer'),
        score: document.getElementById('hud-score'),

        btnMute: document.getElementById('btn-mute'),
        muteIcon: document.getElementById('mute-icon'),
        btnHelp: document.getElementById('btn-help'),
        btnPause: document.getElementById('btn-pause'),
        btnRestartTop: document.getElementById('btn-restart-top'),

        tutorialBanner: document.getElementById('hud-tutorial-banner'),
        bannerTag: document.getElementById('banner-tag'),
        bannerText: document.getElementById('banner-text'),

        alertToast: document.getElementById('hud-alert-toast'),
        alertToastText: document.getElementById('alert-toast-text'),

        navChannel: document.getElementById('nav-channel'),
        navPct: document.getElementById('hud-nav-pct'),
        navStatus: document.getElementById('hud-nav-status'),
        navDrain: document.getElementById('hud-nav-drain'),

        defChannel: document.getElementById('def-channel'),
        defPct: document.getElementById('hud-def-pct'),
        defStatus: document.getElementById('hud-def-status'),
        btnShieldToggle: document.getElementById('btn-shield-toggle'),

        allocSlider: document.getElementById('alloc-slider'),
        splitNav: document.getElementById('split-bar-nav'),
        splitDef: document.getElementById('split-bar-def'),
        btnNavLess: document.getElementById('btn-nav-less'),
        btnNavMore: document.getElementById('btn-nav-more'),
        presetBtns: Array.from(document.querySelectorAll('.preset-btn')),

        overlayBackdrop: document.getElementById('overlay-backdrop'),
        screens: {
          TITLE: document.getElementById('screen-title'),
          PAUSED: document.getElementById('screen-pause'),
          LEVEL_COMPLETE: document.getElementById('screen-level-complete'),
          GAME_WON: document.getElementById('screen-win'),
          GAME_OVER: document.getElementById('screen-lose'),
          HELP: document.getElementById('screen-help')
        },

        l1Stats: document.getElementById('l1-stats'),
        winStats: document.getElementById('win-stats'),
        loseStats: document.getElementById('lose-stats'),
        loseReason: document.getElementById('lose-reason')
      };

      this._bindControls();
    }

    setTouchControls(tc) {
      this.touchControls = tc;
    }

    _bindControls() {
      const bindClick = (id, fn) => {
        const el = document.getElementById(id);
        if (el && fn) el.addEventListener('click', fn);
      };

      bindClick('btn-start-l1', () => this.callbacks.onStartLevel?.(1));
      bindClick('btn-start-l2', () => this.callbacks.onStartLevel?.(2));
      bindClick('btn-resume', () => this.callbacks.onResume?.());
      bindClick('btn-pause-restart', () => this.callbacks.onRestart?.());
      bindClick('btn-pause-menu', () => this.callbacks.onMenu?.());
      bindClick('btn-next-level', () => this.callbacks.onNextLevel?.());
      bindClick('btn-l1-replay', () => this.callbacks.onRestart?.());
      bindClick('btn-win-replay', () => this.callbacks.onStartLevel?.(1));
      bindClick('btn-win-menu', () => this.callbacks.onMenu?.());
      bindClick('btn-retry-level', () => this.callbacks.onRestart?.());
      bindClick('btn-lose-menu', () => this.callbacks.onMenu?.());
      bindClick('btn-close-help', () => this.callbacks.onCloseHelp?.());

      this.els.btnMute?.addEventListener('click', () => this.callbacks.onToggleMute?.());
      this.els.btnHelp?.addEventListener('click', () => this.callbacks.onOpenHelp?.());
      this.els.btnPause?.addEventListener('click', () => this.callbacks.onTogglePause?.());
      this.els.btnRestartTop?.addEventListener('click', () => this.callbacks.onRestart?.());
      this.els.btnShieldToggle?.addEventListener('click', () => this.callbacks.onToggleShield?.());

      this.els.btnNavLess?.addEventListener('click', () => this.callbacks.onShiftAlloc?.(-10));
      this.els.btnNavMore?.addEventListener('click', () => this.callbacks.onShiftAlloc?.(10));

      this.els.allocSlider?.addEventListener('input', (e) => {
        const val = Number(e.target.value);
        this.callbacks.onSetAlloc?.(val);
      });

      this.els.presetBtns.forEach((btn) => {
        btn.addEventListener('click', () => {
          const val = Number(btn.dataset.nav);
          this.callbacks.onSetAlloc?.(val);
        });
      });
    }

    setLevelInfo(level) {
      if (this.els.levelName) this.els.levelName.textContent = level.name;
      if (this.els.difficulty) this.els.difficulty.textContent = level.subtitle;
    }

    setMuteState(muted) {
      if (this.els.muteIcon) {
        this.els.muteIcon.textContent = muted ? 'SFX OFF' : 'SFX ON';
      }
    }

    showAlert(message, duration = 2.0) {
      if (!this.els.alertToast || !this.els.alertToastText) return;
      this.els.alertToastText.textContent = message;
      this.els.alertToast.classList.remove('hidden');
      this.alertTimer = Math.max(this.alertTimer, duration);
    }

    hideAlert() {
      this.alertTimer = 0;
      this.els.alertToast?.classList.add('hidden');
    }

    updateTimers(dt) {
      if (this.alertTimer > 0) {
        this.alertTimer = Math.max(0, this.alertTimer - dt);
        if (this.alertTimer === 0) {
          this.els.alertToast?.classList.add('hidden');
        }
      }
    }

    update({ battery, player, level, elapsedTime, score, state }) {
      const batPct = Math.round(battery.getPercent());
      const hullPct = Math.round((player.hull / player.maxHull) * 100);

      if (this.els.batteryPct) this.els.batteryPct.textContent = `${batPct}%`;
      if (this.els.batteryBar) {
        this.els.batteryBar.style.width = `${batPct}%`;
        this.els.batteryBar.classList.toggle('low', battery.isLow());
        this.els.batteryBar.parentElement?.setAttribute('aria-valuenow', String(batPct));
      }

      const balanced = battery.isHarmonicBalanced();
      if (this.els.batteryCard) {
        this.els.batteryCard.classList.toggle('warning-pulse', battery.isLow());
        this.els.batteryCard.classList.toggle('harmonic-glow', balanced && !battery.isLow());
      }

      if (this.els.balanceBadge) {
        if (battery.harmonicRecharging) {
          this.els.balanceBadge.textContent = `HARMONIC +${battery.lastRechargeRate.toFixed(1)}%/s`;
          this.els.balanceBadge.classList.remove('hidden');
        } else if (balanced) {
          this.els.balanceBadge.textContent = 'HARMONIC READY (50/50)';
          this.els.balanceBadge.classList.remove('hidden');
        } else {
          this.els.balanceBadge.classList.add('hidden');
        }
      }

      if (this.els.hullPct) this.els.hullPct.textContent = `${hullPct}%`;
      if (this.els.hullBar) {
        this.els.hullBar.style.width = `${hullPct}%`;
        this.els.hullBar.classList.toggle('low', hullPct <= 35);
        this.els.hullBar.parentElement?.setAttribute('aria-valuenow', String(hullPct));
      }
      if (this.els.hullCard) {
        this.els.hullCard.classList.toggle('warning-pulse', hullPct <= 30);
      }

      const tier = battery.getShieldTier();
      if (this.els.shieldBadge) {
        this.els.shieldBadge.classList.remove('shield-on', 'shield-off', 'shield-insufficient');
        if (player.shieldInsufficient || !battery.hasDefPower()) {
          this.els.shieldBadge.textContent =
            battery.charge <= 0 ? 'POWER DEPLETED' : 'LOW DEF (<20%)';
          this.els.shieldBadge.classList.add('shield-insufficient');
        } else if (player.shieldActive) {
          this.els.shieldBadge.textContent = `SHIELD ON · ${tier.label}`;
          this.els.shieldBadge.classList.add('shield-on');
        } else {
          this.els.shieldBadge.textContent = 'SHIELD STANDBY';
          this.els.shieldBadge.classList.add('shield-off');
        }
      }

      if (this.els.timer) this.els.timer.textContent = formatTime(elapsedTime);
      if (this.els.score) this.els.score.textContent = String(Math.round(score));

      // Allocation console
      const nav = battery.navAllocation;
      const def = battery.defAllocation;
      if (this.els.navPct) this.els.navPct.textContent = `${nav}%`;
      if (this.els.defPct) this.els.defPct.textContent = `${def}%`;
      if (this.els.splitNav) this.els.splitNav.style.width = `${nav}%`;
      if (this.els.splitDef) this.els.splitDef.style.width = `${def}%`;
      if (this.els.allocSlider && Number(this.els.allocSlider.value) !== nav) {
        this.els.allocSlider.value = String(nav);
      }

      if (this.els.navStatus) this.els.navStatus.textContent = battery.getNavStatusLabel();
      if (this.els.navDrain) {
        this.els.navDrain.textContent = player.isThrusting
          ? `-${battery.lastNavDrain.toFixed(1)}%/s`
          : 'IDLE 0.0%/s';
      }

      if (this.els.defStatus) {
        this.els.defStatus.textContent = `${tier.label} (${Math.round(tier.absorb * 100)}%)`;
      }

      if (this.els.navChannel) {
        this.els.navChannel.classList.toggle('insufficient', player.navInsufficient || !battery.hasNavPower());
      }
      if (this.els.defChannel) {
        this.els.defChannel.classList.toggle('insufficient', player.shieldInsufficient || !battery.hasDefPower());
      }

      if (this.els.btnShieldToggle) {
        this.els.btnShieldToggle.classList.toggle('active', player.shieldActive);
        this.els.btnShieldToggle.setAttribute('aria-pressed', String(player.shieldActive));
        this.els.btnShieldToggle.textContent = player.shieldActive
          ? 'SHIELD: ON [SPACE]'
          : 'SHIELD: OFF [SPACE]';
      }

      this.els.presetBtns.forEach((btn) => {
        btn.classList.toggle('active', Number(btn.dataset.nav) === nav);
      });

      this.touchControls?.updateShieldDisplay(player.shieldActive, player.shieldInsufficient || !battery.hasDefPower());

      // Guidance banner
      if (state === 'PLAYING' && level && typeof level.getGuidance === 'function') {
        const g = level.getGuidance(player, battery, level.solarFlare);
        if (g && this.els.tutorialBanner) {
          this.els.tutorialBanner.classList.remove('hidden');
          this.els.tutorialBanner.classList.toggle('warn', Boolean(g.warn));
          if (this.els.bannerTag) this.els.bannerTag.textContent = g.tag;
          if (this.els.bannerText) this.els.bannerText.textContent = g.text;
        }
      } else {
        this.els.tutorialBanner?.classList.add('hidden');
      }
    }

    showScreen(screenName, data = {}) {
      const backdrop = this.els.overlayBackdrop;
      Object.values(this.els.screens).forEach((el) => el?.classList.add('hidden'));

      if (!screenName || screenName === 'PLAYING') {
        backdrop?.classList.add('hidden');
        return;
      }

      backdrop?.classList.remove('hidden');
      const target = this.els.screens[screenName];
      target?.classList.remove('hidden');

      if (screenName === 'LEVEL_COMPLETE' && this.els.l1Stats) {
        this._renderStats(this.els.l1Stats, data);
      } else if (screenName === 'GAME_WON' && this.els.winStats) {
        this._renderStats(this.els.winStats, data, true);
      } else if (screenName === 'GAME_OVER') {
        if (this.els.loseReason) {
          this.els.loseReason.textContent = data.reason || 'Mission systems failed.';
        }
        if (this.els.loseStats) {
          this._renderStats(this.els.loseStats, data);
        }
      }
    }

    _renderStats(container, data, includeGrade = false) {
      const tiles = [
        { label: 'TIME', val: formatTime(data.elapsedTime || 0) },
        { label: 'BATTERY LEFT', val: `${Math.round(data.batteryLeft ?? 0)}%` },
        { label: 'HULL LEFT', val: `${Math.round(data.hullLeft ?? 0)}%` },
        { label: 'SCORE', val: String(Math.round(data.score ?? 0)) }
      ];

      if (includeGrade) {
        const s = data.score ?? 0;
        const grade = s >= 2800 ? 'S' : s >= 2200 ? 'A' : s >= 1600 ? 'B' : 'C';
        tiles[3] = { label: `SCORE (GRADE ${grade})`, val: String(Math.round(s)) };
      }

      container.innerHTML = tiles
        .map(
          (t) =>
            `<div class="stat-tile"><span class="stat-tile-label">${t.label}</span><span class="stat-tile-val">${t.val}</span></div>`
        )
        .join('');
    }
  }

  global.G0670 = global.G0670 || {};
  global.G0670.HudController = HudController;
  global.G0670.formatTime = formatTime;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { HudController, formatTime };
  }
})(typeof window !== 'undefined' ? window : globalThis);

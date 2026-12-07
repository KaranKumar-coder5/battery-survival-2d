# G0670: Battery Survival

A 2D HTML5 Canvas top-down sci-fi survival game built with vanilla JavaScript, CSS, and Web Audio. Pilot autonomous scout drone **G0670** across hazardous sectors using a single finite battery shared dynamically between **Navigation (NAV)** and **Defense (DEF)**.

---

## Core Gameplay & Mechanics

- **Dynamic Power Allocation (`NAV + DEF = 100%`)**:
  - **NAV System (Thrusters)**: Controls movement speed and consumes battery *only while thrusting*. Setting NAV below `10%` stalls thrusters with an insufficient-power warning.
  - **DEF System (Energy Shield)**: Requires at least `20%` DEF allocation to activate. Shield tiers scale with DEF allocation:
    - `20%–39%` **Light Shield**: Absorbs `60%` of hazard damage.
    - `40%–69%` **Standard Shield**: Absorbs `88%` of damage and fully neutralizes ambient Radiation zones.
    - `70%–100%` **Aegis Overdrive**: Absorbs `100%` of hazard damage.
- **Harmonic Balance (`40%–60%` Split)**:
  - Holding a balanced split while stationary with shields off triggers passive capacitor trickle recharge (`+2.2%/s`, while battery `> 0`).
  - Docking on blue **Recharge Beacons** with Harmonic Balance active grants a **1.5x** recharge multiplier.
- **Win & Loss Conditions**:
  - **Win**: Reach the green **Extraction Gate** in Sector 01 and Sector 02 with hull integrity above `0%`.
  - **Lose**: Hull integrity drops to `0%`, or battery hits `0%` outside a Recharge Beacon for `2.5s` (power exhaustion).

---

## Levels

1. **Level 1 — `SECTOR 01: CALIBRATION DRIFT` (Tutorial)**
   - Introduces thruster movement, NAV/DEF allocation, shielding through a Radiation Drift zone, Harmonic Balance charging at Recharge Beacons, Power Cell pickups, and timing/shielding a Thermal Pulse Beam to reach the Extraction Gate.
2. **Level 2 — `SECTOR 02: CONVERGENCE STORM` (Competing Hazards)**
   - Layers sector-wide telegraphed **Solar Flares**, patrolling **EMP Sentinels**, alternating **Thermal Pulse Beams**, and shortcut **Radiation Pockets**. Rewards high NAV to outrun sentinels and rapid shifts to DEF (or Beacon safe shelters) during Solar Flares.

---

## Controls

### Desktop
- **Move**: `W A S D` or `Arrow Keys`
- **Adjust Allocation**: `Q` / `E` or `[` / `]` (or drag the bottom slider / `- DEF` & `NAV +` buttons)
- **Quick Presets**: `1` (`80/20 NAV`), `2` (`50/50 BAL`), `3` (`20/80 DEF`)
- **Toggle Shield**: `Space`, `F`, `Right-Click` on canvas, or the `SHIELD` button
- **Pause / Resume**: `P` or `Escape`
- **Restart Level**: `R`
- **Help / Controls**: `H` · **Mute SFX**: `M`

### Mobile / Touch
- **Virtual Analog Joystick** (bottom-left of arena) for steering
- **Touch Shield Button** (bottom-right of arena) for toggling shields
- **Touch Slider, Presets & Step Buttons** in the allocation console

---

## Project Architecture

```text
├── index.html          # Semantic shell, telemetry HUD, allocation console, modals
├── css/
│   └── style.css       # Sci-fi survival theme, animations, responsive desktop/mobile styles
├── js/
│   ├── config.js       # Balance constants, thresholds, scoring, level metadata
│   ├── audio.js        # Web Audio API procedural sci-fi sound effects
│   ├── battery.js      # BatterySystem (clamping, nav/def drain, harmonic recharge)
│   ├── player.js       # Drone physics, wall/arena collisions, shield tiers, hull damage
│   ├── hazards.js      # RadiationZone, PulseBeam, EmpDrone, SolarFlareSystem
│   ├── pickups.js      # RechargeBeacon, PowerCell, ExtractionGate
│   ├── levels.js       # Level 1 tutorial and Level 2 competing hazard layouts
│   ├── renderer.js     # HTML5 Canvas 2D sci-fi renderer and particle system
│   ├── input.js        # Desktop keyboard & mouse input manager
│   ├── mobile.js       # Multi-touch virtual joystick & mobile shield button
│   ├── hud.js          # DOM telemetry updates, alerts, tutorial banners, overlays
│   ├── engine.js       # Fixed-clamp delta-time loop, collision checks, state machine
│   └── main.js         # Bootstrap wiring all modules on DOMContentLoaded
└── tests/
    ├── game.test.js    # Node unit, invariant, hazard, and full level-completion tests
    └── browser.e2e.js  # Zero-dependency Chrome CDP E2E tests (desktop & mobile)
```

---

## Running Locally & Testing

No build step or external packages are required. Open `index.html` directly in a modern browser, or serve it locally:

```bash
python -m http.server 8080
```

Run automated tests (requires Node.js 22+ and Chrome/Edge for browser E2E):

```bash
node --test tests/game.test.js
node tests/browser.e2e.js
```

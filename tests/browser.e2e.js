'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');

const ROOT_DIR = path.resolve(__dirname, '..');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8'
};

function findBrowserBinary() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser'
  ].filter(Boolean);

  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

function startStaticServer() {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const reqPath = (req.url || '/').split('?')[0];
      const safeRel = reqPath === '/' ? 'index.html' : reqPath.replace(/^\/+/, '');
      const fullPath = path.resolve(ROOT_DIR, safeRel);
      if (!fullPath.startsWith(ROOT_DIR) || !fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
        res.writeHead(404);
        res.end('Not Found');
        return;
      }
      const ext = path.extname(fullPath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
      fs.createReadStream(fullPath).pipe(res);
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, url: `http://127.0.0.1:${addr.port}` });
    });
  });
}

class CDPClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.nextId = 1;
    this.pending = new Map();
    this.events = [];
  }

  async connect() {
    await new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve, { once: true });
      this.ws.addEventListener('error', reject, { once: true });
    });
    this.ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
      } else if (msg.method) {
        this.events.push(msg);
      }
    });
  }

  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async eval(expression) {
    const res = await this.send('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true
    });
    if (res.exceptionDetails) {
      throw new Error(`Page eval exception: ${res.exceptionDetails.text || JSON.stringify(res.exceptionDetails)}`);
    }
    return res.result ? res.result.value : undefined;
  }

  close() {
    this.ws.close();
  }
}

async function waitForDebugger(port) {
  const deadline = Date.now() + 10000;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/list`);
      if (res.ok) {
        const pages = await res.json();
        const page = pages.find((p) => p.type === 'page' && p.webSocketDebuggerUrl);
        if (page) return page.webSocketDebuggerUrl;
      }
    } catch (_) {}
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`Timed out waiting for browser DevTools on port ${port}`);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function run() {
  const browserBin = findBrowserBinary();
  if (!browserBin) {
    console.error('No Chrome/Edge binary found for browser E2E verification.');
    process.exit(1);
  }

  const { server, url } = await startStaticServer();
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'g0670-cdp-'));
  const debugPort = 9333 + Math.floor(Math.random() * 400);

  const proc = spawn(
    browserBin,
    [
      '--headless=new',
      '--disable-gpu',
      '--no-first-run',
      '--no-default-browser-check',
      `--remote-debugging-port=${debugPort}`,
      `--user-data-dir=${userDataDir}`,
      '--window-size=1280,800',
      url
    ],
    { stdio: 'ignore' }
  );

  let client = null;
  try {
    const wsUrl = await waitForDebugger(debugPort);
    client = new CDPClient(wsUrl);
    await client.connect();

    await client.send('Page.enable');
    await client.send('Runtime.enable');
    await client.send('Emulation.setDeviceMetricsOverride', {
      width: 1280,
      height: 800,
      deviceScaleFactor: 1,
      mobile: false
    });

    await sleep(600);

    // 1. Check console / runtime exceptions & title screen
    const titleText = await client.eval(`document.getElementById('title-heading').textContent.trim()`);
    assert.equal(titleText, 'G0670: BATTERY SURVIVAL');
    const titleVisible = await client.eval(`!document.getElementById('screen-title').classList.contains('hidden')`);
    assert.equal(titleVisible, true);

    // 2. Start Level 1
    await client.eval(`document.getElementById('btn-start-l1').click()`);
    await sleep(250);

    const l1State = await client.eval(`({
      state: window.G0670.engine.state,
      levelName: document.getElementById('hud-level-name').textContent,
      bannerVisible: !document.getElementById('hud-tutorial-banner').classList.contains('hidden'),
      canvasW: document.getElementById('game-canvas').getBoundingClientRect().width,
      canvasH: document.getElementById('game-canvas').getBoundingClientRect().height
    })`);
    assert.equal(l1State.state, 'PLAYING');
    assert.match(l1State.levelName, /SECTOR 01/);
    assert.equal(l1State.bannerVisible, true);
    assert.ok(l1State.canvasW > 600 && l1State.canvasH > 350);

    // Verify canvas actually drew pixels (non-empty frame)
    const nonZeroPixels = await client.eval(`(() => {
      const ctx = document.getElementById('game-canvas').getContext('2d');
      const data = ctx.getImageData(0, 0, 200, 200).data;
      let sum = 0;
      for (let i = 0; i < data.length; i += 16) sum += data[i] + data[i+1] + data[i+2];
      return sum;
    })()`);
    assert.ok(nonZeroPixels > 0, 'Expected canvas to render non-blank sci-fi arena');

    // 3. Real keyboard movement (KeyD): short burst drains battery, continued thrust picks up Power Cell 1
    const startX = await client.eval(`window.G0670.engine.player.x`);
    await client.send('Input.dispatchKeyEvent', { type: 'keyDown', code: 'KeyD', key: 'd', windowsVirtualKeyCode: 68 });
    await sleep(250);
    const midMove = await client.eval(`({
      x: window.G0670.engine.player.x,
      battery: window.G0670.engine.battery.charge
    })`);
    await sleep(450);
    await client.send('Input.dispatchKeyEvent', { type: 'keyUp', code: 'KeyD', key: 'd', windowsVirtualKeyCode: 68 });
    await sleep(100);

    const afterMove = await client.eval(`({
      x: window.G0670.engine.player.x,
      battery: window.G0670.engine.battery.charge,
      score: window.G0670.engine.score,
      timer: document.getElementById('hud-timer').textContent
    })`);
    assert.ok(midMove.x > startX + 10, `Expected drone to move right, startX=${startX}, midX=${midMove.x}`);
    assert.ok(midMove.battery < 100, `Expected battery drain before cell pickup, got ${midMove.battery}`);
    assert.ok(afterMove.x > midMove.x, `Expected continued movement, got ${afterMove.x}`);
    assert.ok(afterMove.score >= 100, `Expected Power Cell 1 pickup score >= 100, got ${afterMove.score}`);
    assert.notEqual(afterMove.timer, '00:00.0');

    // 4. Allocation presets & insufficient DEF warning
    await client.eval(`document.querySelector('.preset-btn[data-nav="50"]').click()`);
    await sleep(80);
    const balHud = await client.eval(`({
      nav: document.getElementById('hud-nav-pct').textContent,
      def: document.getElementById('hud-def-pct').textContent,
      badge: document.getElementById('hud-balance-badge').textContent
    })`);
    assert.equal(balHud.nav, '50%');
    assert.equal(balHud.def, '50%');
    assert.match(balHud.badge, /HARMONIC/);

    // Toggle shield ON at 50/50
    await client.send('Input.dispatchKeyEvent', { type: 'keyDown', code: 'Space', key: ' ', windowsVirtualKeyCode: 32 });
    await client.send('Input.dispatchKeyEvent', { type: 'keyUp', code: 'Space', key: ' ', windowsVirtualKeyCode: 32 });
    await sleep(80);
    assert.equal(await client.eval(`window.G0670.engine.player.shieldActive`), true);
    assert.match(await client.eval(`document.getElementById('btn-shield-toggle').textContent`), /SHIELD: ON/);

    // Toggle shield OFF, then shift to 90/10 (insufficient DEF) and try to activate shield
    await client.eval(`document.getElementById('btn-shield-toggle').click()`);
    await client.eval(`window.G0670.engine.setAllocation(90)`);
    await client.eval(`document.getElementById('btn-shield-toggle').click()`);
    await sleep(80);
    const insufCheck = await client.eval(`({
      shieldActive: window.G0670.engine.player.shieldActive,
      toastVisible: !document.getElementById('hud-alert-toast').classList.contains('hidden'),
      toastText: document.getElementById('alert-toast-text').textContent
    })`);
    assert.equal(insufCheck.shieldActive, false);
    assert.equal(insufCheck.toastVisible, true);
    assert.match(insufCheck.toastText, /INSUFFICIENT DEF/);

    // 5. Pause, Resume, Help, and Restart
    await client.eval(`document.getElementById('btn-pause').click()`);
    assert.equal(await client.eval(`window.G0670.engine.state`), 'PAUSED');
    assert.equal(await client.eval(`!document.getElementById('screen-pause').classList.contains('hidden')`), true);

    await client.eval(`document.getElementById('btn-resume').click()`);
    assert.equal(await client.eval(`window.G0670.engine.state`), 'PLAYING');

    await client.eval(`document.getElementById('btn-help').click()`);
    assert.equal(await client.eval(`!document.getElementById('screen-help').classList.contains('hidden')`), true);
    await client.eval(`document.getElementById('btn-close-help').click()`);
    assert.equal(await client.eval(`window.G0670.engine.state`), 'PLAYING');

    await client.eval(`document.getElementById('btn-restart-top').click()`);
    await sleep(100);
    const afterRestart = await client.eval(`({
      battery: window.G0670.engine.battery.charge,
      score: window.G0670.engine.score,
      x: window.G0670.engine.player.x,
      spawnX: window.G0670.engine.level.spawn.x
    })`);
    assert.equal(afterRestart.battery, 100);
    assert.equal(afterRestart.score, 0);
    assert.equal(afterRestart.x, afterRestart.spawnX);

    // 6. Test Level 1 -> Level 2 progression button in browser
    await client.eval(`(() => {
      const eng = window.G0670.engine;
      eng.player.x = eng.level.gate.x;
      eng.player.y = eng.level.gate.y;
    })()`);
    await sleep(120);
    assert.equal(await client.eval(`window.G0670.engine.state`), 'LEVEL_COMPLETE');
    assert.equal(await client.eval(`!document.getElementById('screen-level-complete').classList.contains('hidden')`), true);
    await client.eval(`document.getElementById('btn-next-level').click()`);
    await sleep(200);

    const l2Info = await client.eval(`({
      state: window.G0670.engine.state,
      levelId: window.G0670.engine.currentLevelId,
      levelName: document.getElementById('hud-level-name').textContent,
      hazardsCount: window.G0670.engine.level.hazards.length,
      hasSolarFlare: Boolean(window.G0670.engine.level.solarFlare)
    })`);
    assert.equal(l2Info.state, 'PLAYING');
    assert.equal(l2Info.levelId, 2);
    assert.match(l2Info.levelName, /SECTOR 02/);
    assert.equal(l2Info.hazardsCount, 6);
    assert.equal(l2Info.hasSolarFlare, true);

    // 7. Mobile Portrait (390x844) layout & touch controls check
    await client.send('Emulation.setDeviceMetricsOverride', {
      width: 390,
      height: 844,
      deviceScaleFactor: 2,
      mobile: true
    });
    await client.send('Emulation.setTouchEmulationEnabled', { enabled: true });
    await client.eval(`document.body.classList.add('touch-enabled')`);
    await sleep(200);

    // Verify touch joystick & touch shield button interactions
    await client.eval(`window.G0670.engine.setAllocation(50)`);
    const touchResult = await client.eval(`(() => {
      const base = document.querySelector('.joystick-base');
      const r = base.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      base.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 1, clientX: cx + 25, clientY: cy }));
      const vecActive = window.G0670.engine.input.getMoveVector();
      base.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 1, clientX: cx, clientY: cy }));
      const vecReset = window.G0670.engine.input.getMoveVector();
      const shieldBtn = document.getElementById('touch-shield-btn');
      shieldBtn.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 2 }));
      const shieldOn = window.G0670.engine.player.shieldActive;
      shieldBtn.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 2 }));
      return { vecActive, vecReset, shieldOn };
    })()`);
    assert.ok(touchResult.vecActive.x > 0.5, 'Expected touch joystick drag to set positive X vector');
    assert.equal(touchResult.vecReset.x, 0);
    assert.equal(touchResult.shieldOn, true);

    const mobilePortrait = await client.eval(`(() => {
      const doc = document.documentElement;
      const canvas = document.getElementById('game-canvas').getBoundingClientRect();
      const consoleRect = document.querySelector('.allocation-console').getBoundingClientRect();
      const joyRect = document.getElementById('touch-joystick').getBoundingClientRect();
      const shieldRect = document.getElementById('touch-shield-btn').getBoundingClientRect();
      return {
        scrollW: doc.scrollWidth,
        innerW: window.innerWidth,
        canvasW: canvas.width,
        canvasH: canvas.height,
        consoleBottom: consoleRect.bottom,
        innerH: window.innerHeight,
        joyW: joyRect.width,
        shieldW: shieldRect.width
      };
    })()`);
    assert.ok(mobilePortrait.scrollW <= mobilePortrait.innerW, `Horizontal overflow in portrait: ${mobilePortrait.scrollW} > ${mobilePortrait.innerW}`);
    assert.ok(mobilePortrait.canvasW > 250 && mobilePortrait.canvasH > 150);
    assert.ok(mobilePortrait.consoleBottom <= mobilePortrait.innerH + 2, `Console clipped bottom in portrait: ${mobilePortrait.consoleBottom} > ${mobilePortrait.innerH}`);
    assert.ok(mobilePortrait.joyW >= 80 && mobilePortrait.shieldW >= 70);

    // 8. Mobile Landscape (844x390) layout check
    await client.send('Emulation.setDeviceMetricsOverride', {
      width: 844,
      height: 390,
      deviceScaleFactor: 2,
      mobile: true
    });
    await sleep(200);

    const mobileLandscape = await client.eval(`(() => {
      const doc = document.documentElement;
      const canvas = document.getElementById('game-canvas').getBoundingClientRect();
      const consoleRect = document.querySelector('.allocation-console').getBoundingClientRect();
      return {
        scrollW: doc.scrollWidth,
        innerW: window.innerWidth,
        canvasW: canvas.width,
        canvasH: canvas.height,
        consoleBottom: consoleRect.bottom,
        innerH: window.innerHeight
      };
    })()`);
    assert.ok(mobileLandscape.scrollW <= mobileLandscape.innerW, `Horizontal overflow in landscape: ${mobileLandscape.scrollW} > ${mobileLandscape.innerW}`);
    assert.ok(mobileLandscape.canvasH >= 120, `Canvas too small in mobile landscape: ${mobileLandscape.canvasH}`);
    assert.ok(mobileLandscape.consoleBottom <= mobileLandscape.innerH + 2, `Console clipped in landscape: ${mobileLandscape.consoleBottom} > ${mobileLandscape.innerH}`);

    // Verify zero uncaught page exceptions or console errors
    const errors = client.events.filter(
      (ev) =>
        ev.method === 'Runtime.exceptionThrown' ||
        (ev.method === 'Runtime.consoleAPICalled' && ev.params?.type === 'error')
    );
    assert.equal(errors.length, 0, `Unexpected browser errors: ${JSON.stringify(errors)}`);

    console.log(
      JSON.stringify(
        {
          status: 'PASS',
          desktop: { level1: l1State, afterMove, balHud, level2: l2Info },
          mobilePortrait,
          mobileLandscape,
          consoleErrors: errors.length
        },
        null,
        2
      )
    );
  } finally {
    if (client) client.close();
    proc.kill();
    server.close();
    try {
      fs.rmSync(userDataDir, { recursive: true, force: true });
    } catch (_) {}
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});

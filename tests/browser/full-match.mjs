// full-match.mjs - Plays the real game in Chromium with touch swipes.
// Run with `npm run test:browser`. Needs internet (three.js loads from the CDN).
//
// The page runs on a fake clock that this file steps one frame at a time, so a
// slow computer cannot change the timing of a swing.
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png' };
const FRAME_MS = 16;
const MAX_FRAMES_PER_BALL = 1500; // 24 s of game time: far longer than any ball

let server, browser, baseUrl;

before(async () => {
  server = http.createServer(async (req, res) => {
    const path = normalize(new URL(req.url, 'http://localhost').pathname);
    try {
      const body = await readFile(join(ROOT, path === '/' ? 'index.html' : path));
      res.writeHead(200, { 'Content-Type': TYPES[extname(path)] || 'text/html' });
      res.end(body);
    } catch {
      res.writeHead(404).end();
    }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}/`;
  browser = await chromium.launch();
});

after(async () => {
  await browser?.close();
  server?.close();
});

async function openGame({ handedness = 'right' } = {}) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true,
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', err => errors.push(String(err)));
  page.on('console', msg => { if (msg.type() === 'error' && !msg.text().includes('404')) errors.push(msg.text()); });
  await page.clock.install({ time: 0 });
  await page.addInitScript(hand => {
    localStorage.setItem('cricfun3d_handedness', hand);
    // Skip the drawing itself: no graphics card here, and the rules do not need it.
    for (const name of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
      WebGL2RenderingContext.prototype[name] = () => {};
    }
  }, handedness);
  await page.goto(baseUrl);
  await page.waitForFunction(() => window.__cricfun, null, { polling: 100 });
  await page.clock.pauseAt(1000);
  const touch = await context.newCDPSession(page);
  await page.locator('#startBtn').click();
  return { context, page, touch, errors };
}

const look = page => page.evaluate(() => {
  const { State, ball, batter } = window.__cricfun;
  return {
    phase: State.phase, balls: State.balls, runs: State.runs, wkts: State.wkts,
    pos: { ...ball.pos }, vel: { ...ball.vel },
    quality: State.hitInfo?.quality ?? null, shot: batter.shotType,
    message: document.getElementById('msg').textContent,
  };
});

// A quick flick: finger down, one long move, finger up.
async function swipe(touch, dx, dy) {
  const x = 195, y = 520;
  await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  if (dx || dy) {
    await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + dx, y: y + dy }] });
  }
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

// Plays one ball. `shot` is { dx, dy, offsetMs }, or null to leave the ball.
// offsetMs is measured against where the ball really is, not the game's own estimate.
async function playBall({ page, touch }, shot) {
  const start = (await look(page)).balls;
  const seen = { phases: new Set(), hit: null, messages: new Set() };
  let swung = false;
  for (let frame = 0; frame < MAX_FRAMES_PER_BALL; frame++) {
    await page.clock.runFor(FRAME_MS);
    const now = await look(page);
    if (now.balls !== start || now.phase === 'over') return { ...seen, end: now };
    seen.phases.add(now.phase);
    seen.messages.add(now.message);
    for (const v of [...Object.values(now.pos), ...Object.values(now.vel)]) {
      assert.ok(Number.isFinite(v), `ball ${start + 1}: position or speed is not a number in phase ${now.phase}`);
    }
    if (now.quality && !seen.hit) seen.hit = now;
    if (shot && !swung && now.phase === 'flight') {
      const msToBat = (-1.0 - now.pos.z) / now.vel.z * 1000;
      // The bat arrives 120 ms after the swipe.
      if (msToBat <= 120 - shot.offsetMs) {
        swung = true;
        await swipe(touch, shot.dx, shot.dy);
      }
    }
  }
  assert.fail(`ball ${start + 1} never finished: stuck in phase ${(await look(page)).phase}`);
}

const UP = { dx: 0, dy: -160, offsetMs: 0 };

describe('full match in a browser', () => {
  it('plays from PLAY to the result screen, hitting every ball', async () => {
    const game = await openGame();
    let last = { balls: 0, runs: 0, wkts: 0 };
    let hits = 0;
    while (last.phase !== 'over') {
      assert.ok(last.balls < 12, 'match went past 12 balls');
      const ball = await playBall(game, UP);
      assert.ok(ball.hit, `ball ${last.balls + 1}: a well-timed swing did not hit (${[...ball.messages].join(', ')})`);
      hits++;
      last = ball.end;
    }
    assert.ok(hits > 0);
    assert.ok(last.runs >= 24 || last.wkts >= 3 || last.balls === 12, 'match ended without a reason');
    assert.ok(last.runs > 0, 'well-timed hits scored no runs');
    await game.page.locator('#endScreen').waitFor({ state: 'visible' });
    assert.deepStrictEqual(game.errors, []);
    await game.context.close();
  });

  it('late pulls keep scoring along the ground, including off balls that bounce', async () => {
    const game = await openGame();
    let last = { balls: 0 };
    while (last.phase !== 'over') {
      const ball = await playBall(game, { dx: -160, dy: 0, offsetMs: 60 });
      assert.strictEqual(ball.hit?.quality, 'good', `ball ${last.balls + 1}`);
      last = ball.end;
    }
    assert.ok(last.runs > 0);
    assert.deepStrictEqual(game.errors, []);
    await game.context.close();
  });

  it('finishes when every ball is left alone', async () => {
    const game = await openGame();
    let last = { balls: 0 };
    while (last.phase !== 'over') last = (await playBall(game, null)).end;
    assert.strictEqual(last.runs, 0);
    assert.ok(last.balls === 12 || last.wkts === 3);
    assert.deepStrictEqual(game.errors, []);
    await game.context.close();
  });
});

describe('one swing in a browser', () => {
  for (const [offsetMs, expected] of [[0, 'sweet'], [80, 'good'], [-80, 'good'], [145, 'ok'], [-145, 'ok'], [-260, null]]) {
    it(`${offsetMs} ms off is ${expected ?? 'a miss'}`, async () => {
      const game = await openGame();
      const ball = await playBall(game, { ...UP, offsetMs });
      assert.strictEqual(ball.hit?.quality ?? null, expected);
      if (!expected) assert.ok(ball.messages.has('BEATEN!') || ball.messages.has('BOWLED!'), [...ball.messages].join(', '));
      await game.context.close();
    });
  }

  // Screen right is +x and the bowler is at -z, for both hands.
  for (const handedness of ['right', 'left']) {
    for (const [name, dx, dy, check] of [
      ['up goes back past the bowler', 0, -160, v => v.z < 0 && Math.abs(v.x) < Math.abs(v.z) * 0.3],
      ['right goes right', 160, 0, v => v.x > 0 && Math.abs(v.z) < v.x * 0.3],
      ['left goes left', -160, 0, v => v.x < 0 && Math.abs(v.z) < -v.x * 0.3],
      ['down-right goes behind, to the right', 115, 115, v => v.x > 0 && v.z > 0],
    ]) {
      it(`${handedness}-hander: swipe ${name}`, async () => {
        const game = await openGame({ handedness });
        const ball = await playBall(game, { dx, dy, offsetMs: 0 });
        assert.ok(ball.hit, 'did not hit');
        assert.ok(check(ball.hit.vel), JSON.stringify(ball.hit.vel));
        await game.context.close();
      });
    }
  }

  it('a tap is a soft block back towards the bowler', async () => {
    const game = await openGame();
    const ball = await playBall(game, { dx: 0, dy: 0, offsetMs: 0 });
    assert.strictEqual(ball.hit?.shot, 'block');
    assert.ok(ball.hit.vel.z < 0);
    await game.context.close();
  });
});

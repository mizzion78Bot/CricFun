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
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.css':'text/css', '.svg':'image/svg+xml', '.webmanifest':'application/manifest+json' };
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

async function openGame({ handedness = 'right', viewport = { width: 390, height: 844 }, muted = false, start = true, fps = null, timingAid = 'always', mode = 'chase', seed = 1, progressSave = null, firstRun=false, profileSave=null, legacyHelmet=null } = {}) {
  const context = await browser.newContext({
    viewport, hasTouch: true, isMobile: true,
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', err => errors.push(String(err)));
  page.on('console', msg => { if (msg.type() === 'error' && !msg.text().includes('404')) errors.push(msg.text()); });
  await page.clock.install({ time: 0 });
  await page.addInitScript(({hand, muted, fps, timingAid, progressSave, firstRun, profileSave, legacyHelmet}) => {
    if(progressSave!==null)localStorage.setItem('cricfun3d_progress',progressSave);
    localStorage.setItem('cricfun3d_timingAid',timingAid);
    if (muted) localStorage.setItem('cricfun3d_muted', 'true');
    if (fps) window.requestAnimationFrame = fn => setTimeout(() => fn(performance.now()), 1000 / fps);
    if(!firstRun)localStorage.setItem('cricfun3d_handedness', hand);
    if(profileSave!==null)localStorage.setItem('cricfun3d_profile',profileSave);
    if(legacyHelmet!==null)localStorage.setItem('cricfun3d_helmet',legacyHelmet);
    // Skip the drawing itself: no graphics card here, and the rules do not need it.
    for (const name of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
      WebGL2RenderingContext.prototype[name] = () => {};
    }
  }, {hand:handedness, muted, fps, timingAid, progressSave, firstRun, profileSave, legacyHelmet});
  await page.goto(baseUrl + (seed===null?'':`?seed=${seed}`));
  await page.waitForFunction(() => window.__cricfun, null, { polling: 100 });
  await page.clock.pauseAt(600_000); // later than any real page load
  const touch = await context.newCDPSession(page);
  await page.evaluate(mode=>{window.__cricfun.State.gameMode=mode;},mode);
  if (start) await page.locator('#startBtn').click();
  return { context, page, touch, errors };
}

const look = page => page.evaluate(() => {
  const { State, ball, batter } = window.__cricfun;
  return {
    phase: State.phase, innings:State.innings, practiceBalls:State.practice.ballsCompleted, balls: State.balls, runs: State.runs, wkts: State.wkts,
    pos: { ...ball.pos }, vel: { ...ball.vel },
    quality: State.hitInfo?.quality ?? null, shot: batter.shotType,
    message: document.getElementById('msg').textContent,
    feedback: document.getElementById('timingFeedback').textContent,
    power: batter.swingPower,
    view: window.__cricfun.camera.mode,
    onScreen: (() => {
      const cam = window.__cricfun.camera.camera;
      cam.updateMatrixWorld();
      const p = cam.position.clone().copy(ball.pos).project(cam);
      return Math.abs(p.x) < 1 && Math.abs(p.y) < 1 && p.z < 1;
    })(),
    ring: (() => {
      const el = document.getElementById('timing-ring');
      return el.hidden ? null : { size: parseFloat(el.style.width), gold: el.style.borderColor === 'rgb(255, 215, 0)' };
    })(),
  };
});

// Moves a finger the way a phone reports it: one position per frame.
async function swipe({ page, touch }, dx, dy, frames) {
  const x = 195, y = 520;
  await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  for (let i = 1; i <= frames; i++) {
    await page.clock.runFor(FRAME_MS);
    await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + dx * i / frames, y: y + dy * i / frames }] });
  }
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

// Plays one ball. `shot` is { dx, dy, offsetMs }, or null to leave the ball.
// offsetMs is measured against where the ball really is, not the game's own estimate.
async function playBall(game, shot) {
  const { page } = game;
  const initial = await look(page);
  const start = initial.balls;
  const seen = { phases: new Set(), hit: null, messages: new Set(), flight: [] };
  let swung = false;
  for (let frame = 0; frame < MAX_FRAMES_PER_BALL; frame++) {
    await page.clock.runFor(FRAME_MS);
    const now = await look(page);
    if (now.balls !== start || now.practiceBalls !== initial.practiceBalls || now.phase === 'over') return { ...seen, end: now };
    seen.phases.add(now.phase);
    if (now.phase === 'flight') seen.flight.push(now);
    seen.messages.add(now.message);
    for (const v of [...Object.values(now.pos), ...Object.values(now.vel)]) {
      assert.ok(Number.isFinite(v), `ball ${start + 1}: position or speed is not a number in phase ${now.phase}`);
    }
    if (now.quality && !seen.hit) seen.hit = now;
    if (shot && !swung && now.phase === 'flight') {
      const msToBat = (-1.0 - now.pos.z) / now.vel.z * 1000;
      // The bat arrives 120 ms after the finger has moved 40px.
      const frames = shot.frames ?? 4;
      const travel = Math.ceil(40 / Math.max(1, Math.hypot(shot.dx, shot.dy)) * frames) * FRAME_MS;
      if (msToBat <= 120 + (frames && travel) - shot.offsetMs) {
        swung = true;
        await swipe(game, shot.dx, shot.dy, frames);
      }
    }
  }
  assert.fail(`ball ${start + 1} never finished: stuck in phase ${(await look(page)).phase}`);
}

const UP = { dx: 0, dy: -160, offsetMs: 0 };

describe('full match in a browser', { concurrency: 3 }, () => {
  it('plays from PLAY to the result screen, hitting every ball', async () => {
    const game = await openGame();
    let last = { balls: 0, runs: 0, wkts: 0 };
    let hits = 0;
    while (last.phase !== 'over') {
      assert.ok(last.balls < 12, 'match went past 12 balls');
      const ball = await playBall(game, UP);
      assert.ok(ball.hit, `ball ${last.balls + 1}: a well-timed swing did not hit (${[...ball.messages].join(', ')})`);
      assert.strictEqual(ball.flight[0].view, 'first', 'the batter view did not come back');
      hits++;
      last = ball.end;
    }
    assert.ok(hits > 0);
    assert.ok(last.runs >= 24 || last.wkts >= 3 || last.balls === 12, 'match ended without a reason');
    assert.ok(last.runs > 0, 'well-timed hits scored no runs');
    await game.page.locator('#endScreen').waitFor({ state: 'visible' });

    // Play Again starts a second match that also works
    await game.page.locator('#againBtn').click();
    const again = await playBall(game, UP);
    assert.ok(again.hit && again.end.balls === 1, 'second match is broken');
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

  for (const [label, options] of [
    ['upright phone', {}],
    ['left-hander', { handedness: 'left' }],
    ['sideways phone', { viewport: { width: 844, height: 390 } }],
  ]) {
    it(`every ball can be watched all the way to the bat, with a ring that closes (${label})`, async () => {
      const game = await openGame(options);
      // Leaving straight balls loses wickets; allow them all so every delivery is seen
      await game.page.evaluate(() => { window.__cricfun.State.maxWickets = 99; });
      let last = { balls: 0 };
      while (last.phase !== 'over') {
        const ball = await playBall(game, null);
        const name = `ball ${last.balls + 1}`;
        const coming = ball.flight.filter(f => f.pos.z < -0.9);
        assert.ok(coming.every(f => f.onScreen), `${name} left the screen`);
        const rings = coming.map(f => f.ring);
        assert.ok(rings.every(Boolean), `${name} had no ring`);
        assert.ok(rings.every((r, i) => i === 0 || r.gold || r.size <= rings[i - 1].size + 3), `${name}: ring opened again`);
        const gold = coming.find(f => f.ring.gold);
        const msLeft = (-1 - gold.pos.z) / gold.vel.z * 1000;
        assert.ok(msLeft > 150 && msLeft < 260, `${name}: ring turned gold ${msLeft.toFixed(0)} ms before the bat`);
        last = ball.end;
      }
      assert.strictEqual(last.runs, 0);
      assert.strictEqual(last.balls, 12);
      assert.deepStrictEqual(game.errors, []);
      await game.context.close();
    });
  }
});

describe('one swing in a browser', { concurrency: 4 }, () => {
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

  for (const [name, dy, frames, check] of [
    ['a quick flick is a lofted hit', -160, 4, h => h.shot === 'loft' && h.power > 0.85],
    ['a gentle swipe is a grounded drive, not a block', -60, 10, h => h.shot === 'drive' && h.power < 0.6],
    ['a tap with a wobbly thumb is a block', -5, 1, h => h.shot === 'block'],
  ]) {
    it(name, async () => {
      const game = await openGame();
      const ball = await playBall(game, { dx: 0, dy, offsetMs: 0, frames });
      assert.ok(ball.hit && check(ball.hit), JSON.stringify(ball.hit));
      await game.context.close();
    });
  }

  it('a thumb resting on the screen before the ball is bowled can still swipe', async () => {
    const game = await openGame();
    const send = (type, y) => game.touch.send('Input.dispatchTouchEvent', { type, touchPoints: y ? [{ x: 195, y }] : [] });
    await send('touchStart', 520);
    let now;
    do {
      await game.page.clock.runFor(FRAME_MS);
      now = await look(game.page);
    } while (now.phase !== 'flight' || (-1 - now.pos.z) / now.vel.z > 0.136);
    for (const y of [470, 420, 370]) {
      await send('touchMove', y);
      await game.page.clock.runFor(FRAME_MS);
    }
    await send('touchEnd');
    await game.page.clock.runFor(160);
    assert.strictEqual((await look(game.page)).quality, 'sweet');
    await game.context.close();
  });

  it('a tap is a soft block back towards the bowler', async () => {
    const game = await openGame();
    const ball = await playBall(game, { dx: 0, dy: 0, offsetMs: 0, frames: 0 });
    assert.strictEqual(ball.hit?.shot, 'block');
    assert.ok(ball.hit.vel.z < 0);
    await game.context.close();
  });
});


describe('dependable phone game', () => {
  it('saved mute loads; settings can be tapped and every switch works', async () => {
    const g = await openGame({muted:true});
    await g.page.locator('#settingsBtn').tap();
    await g.page.locator('#settingsOverlay').waitFor({state:'visible'});
    assert.equal((await look(g.page)).phase,'paused');
    for(const id of ['reduceMotionToggle','muteToggle','handednessToggle','helmetToggle']) await g.page.locator('#'+id).tap();
    await g.page.locator('#closeSettingsBtn').tap();
    assert.equal((await look(g.page)).phase,'guard');
    assert.deepEqual(g.errors,[]);await g.context.close();
  });
  it('pause and tap resume retain each phase and freeze its ball and timers', async () => {
    const g=await openGame();
    for(const innings of ['bat','bowl']) for(const phase of ['guard','runup','flight','contact','chase','fielding','result','replay','innings']) {
      await g.page.evaluate(({phase,innings})=>{
        const x=window.__cricfun;x.State.phase=phase;x.State.innings=innings;
        if(phase==='replay') x.State.replaySamples=[{x:0,y:1,z:-3},{x:0,y:1,z:-2},{x:0,y:1,z:-1},{x:0,y:1,z:0}];
        x.pauseGame();
      },{phase,innings});
      const before=await g.page.evaluate(()=>({pos:{...window.__cricfun.ball.pos},time:window.__cricfun.clock.now}));
      await g.page.clock.runFor(3000);
      assert.deepEqual(await g.page.evaluate(()=>({pos:{...window.__cricfun.ball.pos},time:window.__cricfun.clock.now})),before);
      await g.page.locator('#resumeBtn').tap();
      assert.equal((await look(g.page)).phase,phase);
    }
    assert.deepEqual(g.errors,[]);await g.context.close();
  });
  it('practice starts from the menu, completes ten balls and restarts cleanly',async()=>{
    const g=await openGame({start:false});await g.page.locator('#practiceBtn').tap();
    assert.equal(await g.page.locator('#startScreen').isVisible(),false);
    for(let i=0;i<1800 && (await look(g.page)).phase!=='over';i++) await g.page.clock.runFor(100);
    assert.equal((await look(g.page)).phase,'over');
    assert.equal(await g.page.locator('#endTitle').textContent(),'PRACTICE COMPLETE');
    assert.equal(await g.page.evaluate(()=>window.__cricfun.State.practice.ballsCompleted),10);
    assert.equal(await g.page.evaluate(()=>window.__cricfun.State.practice.decisionLog.length),10);
    await g.page.locator('#againBtn').tap();
    assert.equal(await g.page.evaluate(()=>window.__cricfun.State.practice.ballsCompleted),1);
    assert.deepEqual(g.errors,[]);await g.context.close();
  });
  it('three matches start with the correct field of view',async()=>{
    const g=await openGame();
    for(let n=0;n<3;n++) {
      assert.equal(await g.page.evaluate(()=>window.__cricfun.camera.camera.fov),62);
      while((await look(g.page)).phase!=='over') await playBall(g,null);
      if(n<2) await g.page.locator('#againBtn').tap();
    }
    assert.deepEqual(g.errors,[]);await g.context.close();
  });
  it('a seeded delivery and committed swipe agree at 30, 60 and 120 fps',async()=>{
    const results=[];
    for(const fps of [30,60,120]) {
      const g=await openGame({fps});
      // Commit on the same simulation tick, independent of draw frequency.
      await g.page.evaluate(()=>{
        const x=window.__cricfun;
        const wait=()=>{if(x.State.phase==='flight') {
          const at=x.clock.now+0.5;x.clock.after(0.5,()=>x.batter.commitSwing({x:0,y:1},0.5,at));
        } else x.clock.after(1/120,wait);}; wait();
      });
      const played=await playBall(g,null);results.push({runs:played.end.runs,wkts:played.end.wkts,quality:played.hit?.quality});
      assert.deepEqual(g.errors,[]);await g.context.close();
    }
    assert.deepEqual(results[0],results[1]);assert.deepEqual(results[1],results[2]);
  });
});


// A touch tap straight after fake-clock swipes can arrive without its click on some
// computers, so check the button can be seen, then send the click itself.
async function takeTheBall({page}) {
  await page.locator('#bowlBtn').waitFor({state:'visible'});
  await page.locator('#bowlBtn').dispatchEvent('click');
}
async function bowlBall(game,{dx=0,dy=0,hold=1450}={}) {
  const {page,touch}=game;
  assert.equal((await look(page)).phase,'guard');
  await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:195,y:520}]});
  await page.clock.runFor(hold);
  await touch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:195+dx,y:520+dy}]});
  await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  return playBall(game,null);
}
describe('player bowling and two innings on a phone',()=>{
  it('bats, changes ends, bowls real deliveries and starts another match cleanly',async()=>{
    const g=await openGame({mode:'match'});
    let deliveries=0;
    while((await look(g.page)).phase!=='innings'){
      assert.ok(deliveries++<12);await playBall(g,UP);
    }
    assert.equal(await g.page.locator('#inningsOverlay').isVisible(),true);
    const target=await g.page.evaluate(()=>window.__cricfun.match.target);
    assert.equal(target,(await look(g.page)).runs+1);
    await takeTheBall(g);
    assert.equal((await look(g.page)).innings,'bowl');
    await g.page.clock.runFor(100);
    assert.equal((await look(g.page)).view,'bowl');
    deliveries=0;
    while((await look(g.page)).phase!=='over'){
      assert.ok(deliveries++<30,'too many bowling deliveries');
      await bowlBall(g,{dy:deliveries%2?-60:20});
    }
    assert.match(await g.page.locator('#endTitle').textContent(),/WIN|LOSE|TIED/);
    await g.page.locator('#againBtn').tap();
    assert.equal((await look(g.page)).innings,'bat');assert.equal((await look(g.page)).runs,0);
    assert.deepEqual(g.errors,[]);await g.context.close();
  });
  it('a short touch cancels the run-up; pause and settings resume a held bowling run-up',async()=>{
    const g=await openGame({mode:'match'});
    await g.page.evaluate(()=>{const x=window.__cricfun;x.State.balls=11;x.onRuns(2);});
    await g.page.clock.runFor(2100);await takeTheBall(g);
    await g.touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:195,y:520}]});
    await g.page.clock.runFor(100);
    await g.touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    assert.equal((await look(g.page)).phase,'guard');assert.equal((await look(g.page)).balls,0);
    await g.touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:195,y:520}]});
    await g.page.clock.runFor(600);await g.page.keyboard.press('Escape');
    await g.touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await g.page.clock.runFor(3000);await g.page.locator('#resumeBtn').tap();
    assert.equal((await look(g.page)).phase,'runup');
    await g.page.locator('#settingsBtn').tap();await g.page.locator('#closeSettingsBtn').tap();
    assert.equal((await look(g.page)).phase,'runup');
    assert.deepEqual(g.errors,[]);await g.context.close();
  });
  for(const [name,batRuns,bowlRuns,title] of [['win',2,1,'YOU WIN!'],['loss',1,2,'YOU LOSE'],['tie',1,1,'MATCH TIED']]) {
    it(`complete controlled two-innings match displays a ${name}`,async()=>{
      const g=await openGame({mode:'match'});
      // Known scoring outcomes isolate innings accounting from random fielding.
      for(let n=0;n<12;n++){
        await g.page.evaluate(r=>window.__cricfun.onRuns(r),batRuns);await g.page.clock.runFor(2010);
      }
      assert.equal((await look(g.page)).phase,'innings');await takeTheBall(g);
      for(let n=0;n<12 && (await look(g.page)).phase!=='over';n++){
        await g.page.evaluate(r=>window.__cricfun.onRuns(r),bowlRuns);await g.page.clock.runFor(2010);
      }
      assert.equal(await g.page.locator('#endTitle').textContent(),title);
      await g.page.locator('#againBtn').tap();assert.equal((await look(g.page)).innings,'bat');
      assert.equal((await look(g.page)).balls,0);assert.deepEqual(g.errors,[]);await g.context.close();
    });
  }
});


describe('phone layout and screens',()=>{
 for(const viewport of [{width:360,height:640},{width:390,height:844},{width:844,height:390}])it(`visible controls fit ${viewport.width} by ${viewport.height}`,async()=>{
  const g=await openGame({viewport,start:false});
  const check=async selector=>{
   const bounds=await g.page.locator(selector).evaluateAll(es=>es.filter(e=>e.getClientRects().length).map(e=>{const r=e.getBoundingClientRect();return {id:e.id,top:r.top,bottom:r.bottom,left:r.left,right:r.right,height:r.height,width:r.width};}));
   for(const r of bounds){assert.ok(r.top>=-1 && r.bottom<=viewport.height+1 && r.left>=-1 && r.right<=viewport.width+1,JSON.stringify(r));assert.ok(r.height>=43,JSON.stringify(r));}
  };
  await check('#startScreen button');
  await g.page.locator('#settingsBtn').tap();await check('#settingsOverlay button, #settingsOverlay select, #settingsOverlay .mode-btn');
  await g.page.locator('#closeSettingsBtn').tap();await g.page.locator('#startBtn').tap();await g.page.clock.runFor(100);
  await check('#settingsBtn');
  await g.page.keyboard.press('Escape');await check('#resumeBtn');await g.page.locator('#resumeBtn').tap();
  assert.deepEqual(g.errors,[]);await g.context.close();
 });
});


describe('chases, daily play and saved progress on a phone',()=>{
 it('damaged saves load; a chase awards stars, unlocks the next and starts it in one tap',async()=>{
  const g=await openGame({start:false,progressSave:'{damaged'});
  await g.page.locator('#challengesBtn').tap();assert.equal(await g.page.locator('.challenge-card').count(),20);
  assert.equal(await g.page.locator('.challenge-card').nth(1).isDisabled(),true);
  await g.page.locator('.challenge-card').nth(0).tap();
  assert.equal(await g.page.evaluate(()=>window.__cricfun.State.target),6);
  await g.page.evaluate(()=>window.__cricfun.onBoundary(6));await g.page.clock.runFor(2050);
  assert.equal((await look(g.page)).phase,'over');
  const p=await g.page.evaluate(()=>window.__cricfun.progress);assert.equal(p.stars[0],3);assert.equal(p.unlocked,1);assert.equal(p.sixes,1);
  await g.page.locator('#nextBtn').tap();assert.equal(await g.page.evaluate(()=>window.__cricfun.State.challenge.id),1);
  assert.equal((await look(g.page)).runs,0);assert.deepEqual(g.errors,[]);await g.context.close();
 });
 it('daily play uses its date seed and offers a text result to copy',async()=>{
  const g=await openGame({start:false,seed:null});await g.page.locator('#dailyBtn').tap();
  assert.equal(await g.page.evaluate(()=>window.__cricfun.State.seed),await g.page.evaluate(()=>window.__cricfun.State.challenge.seed));
  for(let n=0;n<4;n++){await g.page.evaluate(()=>window.__cricfun.onBoundary(6));await g.page.clock.runFor(2050);}
  assert.equal((await look(g.page)).phase,'over');assert.equal(await g.page.locator('#shareBtn').isVisible(),true);
  await g.page.locator('#shareBtn').tap();assert.deepEqual(g.errors,[]);await g.context.close();
 });
 it('a full-match total over 29 is saved, and practice after bowling accepts a swipe',async()=>{
  const g=await openGame({mode:'match'});
  await g.page.evaluate(()=>{const x=window.__cricfun;x.State.runs=40;x.State.balls=11;x.onRuns(8);});await g.page.clock.runFor(2050);await takeTheBall(g);
  await g.page.evaluate(()=>{const x=window.__cricfun;x.State.balls=11;x.onRuns(0);});await g.page.clock.runFor(2050);
  assert.equal(await g.page.evaluate(()=>window.__cricfun.progress.bestTotal),48);
  await g.page.evaluate(()=>window.__cricfun.State.gameMode='practice');await g.page.locator('#againBtn').tap();
  const ball=await playBall(g,UP);assert.ok(ball.hit);assert.deepEqual(g.errors,[]);await g.context.close();
 });
});


describe('release readiness on a phone',()=>{
 it('switching mode from settings starts the selected game cleanly',async()=>{
  const g=await openGame({start:false});await g.page.locator('#settingsBtn').tap();await g.page.locator('#modePractice').tap();await g.page.locator('#closeSettingsBtn').tap();
  assert.equal(await g.page.evaluate(()=>window.__cricfun.State.practice.active),true);assert.equal(await g.page.locator('#startScreen').isVisible(),false);
  await g.page.locator('#settingsBtn').tap();await g.page.locator('#modeMatch').tap();await g.page.locator('#closeSettingsBtn').tap();
  assert.equal(await g.page.evaluate(()=>window.__cricfun.State.gameMode),'match');assert.equal((await look(g.page)).innings,'bat');assert.deepEqual(g.errors,[]);await g.context.close();
 });
 it('left-handed bowling handles a wide, replay, pause and the next ball',async()=>{
  const g=await openGame({mode:'match',handedness:'left'});
  await g.page.evaluate(()=>{const x=window.__cricfun;x.State.balls=11;x.onRuns(60);});await g.page.clock.runFor(2050);await takeTheBall(g);
  const send=(type,points)=>g.touch.send('Input.dispatchTouchEvent',{type,touchPoints:points});
  await send('touchStart',[{x:195,y:520}]);await g.page.clock.runFor(1450);await send('touchEnd',[]);
  // A deliberate wide fixture tests reach/call/accounting after a real release gesture.
  await g.page.evaluate(()=>window.__cricfun.bowler.setDelivery({type:'stock',pace:30,line:1.4,length:-6}));
  for(let i=0;i<300&&(await look(g.page)).phase!=='result';i++)await g.page.clock.runFor(16);
  assert.equal(await g.page.evaluate(()=>window.__cricfun.State.wide),true);assert.equal((await look(g.page)).runs,1);assert.equal((await look(g.page)).balls,0);
  await g.page.clock.runFor(2050);assert.equal((await look(g.page)).phase,'guard');assert.equal((await look(g.page)).balls,0);
  await send('touchStart',[{x:195,y:520}]);await g.page.clock.runFor(1450);await send('touchEnd',[]);await g.page.clock.runFor(400);
  await g.page.evaluate(()=>window.__cricfun.onBoundary(4));await g.page.locator('#replayBtn').tap();
  assert.equal((await look(g.page)).phase,'replay');await g.page.keyboard.press('Escape');await g.page.clock.runFor(1000);await g.page.locator('#resumeBtn').tap();assert.equal((await look(g.page)).phase,'replay');
  await g.page.clock.runFor(5000);assert.equal((await look(g.page)).phase,'guard');assert.equal((await look(g.page)).balls,1);
  assert.deepEqual(g.errors,[]);await g.context.close();
 });
 it('a full two-innings match plays offline after one visit', {timeout:120000}, async()=>{
  const g=await openGame({mode:'match',start:false});
  await g.page.evaluate(async()=>{
    await navigator.serviceWorker.ready;
    if(!navigator.serviceWorker.controller)await new Promise(resolve=>navigator.serviceWorker.addEventListener('controllerchange',resolve,{once:true}));
  });
  await g.context.setOffline(true);await g.page.reload();await g.page.waitForFunction(()=>window.__cricfun,null,{polling:100});
  await g.page.locator('#startBtn').tap();
  while((await look(g.page)).phase!=='innings')await playBall(g,null);
  await takeTheBall(g);let deliveries=0;
  while((await look(g.page)).phase!=='over'){assert.ok(deliveries++<30);await bowlBall(g);}
  await g.page.locator('#againBtn').tap();assert.equal((await look(g.page)).innings,'bat');assert.deepEqual(g.errors,[]);await g.context.close();
 });
 it('keeps a clear message if the 3D library cannot load',async()=>{
  const context=await browser.newContext({viewport:{width:360,height:640},isMobile:true,hasTouch:true});const page=await context.newPage();
  await context.route('**/vendor/three.module.min.js',route=>route.abort());await page.goto(baseUrl);
  await page.waitForFunction(()=>document.getElementById('startBtn').textContent==='3D UNAVAILABLE');
  assert.match(await page.locator('#loadStatus').textContent(),/could not load/);assert.equal(await page.locator('#startBtn').isDisabled(),true);await context.close();
 });
});


describe('between balls',()=>{
 it('a miss label and the umpire signal never carry over to the next ball',async()=>{
  const g=await openGame({mode:'chase'});let labelled=false;
  for(let n=0;n<2;n++) {
   const played=await playBall(g,{...UP,offsetMs:-260});if(played.flight.some(f=>/TOO/.test(f.feedback))||/TOO/.test(played.end.feedback))labelled=true;
   assert.equal(await g.page.locator('#timingFeedback').evaluate(e=>e.classList.contains('show')),false);
  }
  assert.ok(labelled,'the miss was explained');assert.deepEqual(g.errors,[]);await g.context.close();
 });
});
describe('daily course fairness',()=>{
 it('different shots and saved difficulty get the same deliveries for the date',async()=>{
  const courses=[];
  for(const [wins,shot] of [[0,null],[50,{dx:0,dy:-60,frames:10,offsetMs:0}]]){
   const g=await openGame({start:false,seed:null,progressSave:JSON.stringify({wins})});await g.page.locator('#dailyBtn').tap();
   await g.page.evaluate(()=>{window.__cricfun.State.maxWickets=99;});
   const course=[];
   for(let i=0;i<5;i++){
    course.push(await g.page.evaluate(()=>{const b=window.__cricfun.bowler;return {type:b.deliveryType,pace:b.pace,line:b.line,length:b.length};}));
    await playBall(g,shot);
   }
   courses.push(course);assert.deepEqual(g.errors,[]);await g.context.close();
  }
  assert.deepEqual(courses[0],courses[1]);
 });
});


describe('saved batter profile',()=>{
 it('first run offers defaults and a one-ball trial; trial leads to a match',async()=>{
  const g=await openGame({firstRun:true,start:false});assert.equal(await g.page.locator('#profileOverlay').isVisible(),true);
  assert.equal(await g.page.locator('[data-profile-hand="right"]').getAttribute('aria-pressed'),'true');
  await g.page.locator('#profileTrial').tap();assert.equal(await g.page.evaluate(()=>window.__cricfun.State.practice.maxPracticeBalls),1);
  await playBall(g,UP);assert.equal((await look(g.page)).phase,'over');await g.page.locator('#againBtn').tap();assert.equal(await g.page.evaluate(()=>window.__cricfun.State.gameMode),'match');
  assert.deepEqual(g.errors,[]);await g.context.close();
 });
 for(const hand of ['right','left'])for(const headgear of ['helmet','cap'])it(`preview and saved choice: ${hand}, ${headgear}`,async()=>{
  const g=await openGame({firstRun:true,start:false});await g.page.locator(`[data-profile-hand="${hand}"]`).tap();await g.page.locator(`[data-profile-headgear="${headgear}"]`).tap();
  assert.match(await g.page.locator('#previewCaption').textContent(),new RegExp(hand==='left'?'Left':'Right'));
  await g.page.locator('#profileWalk').tap();const p=await g.page.evaluate(()=>window.__cricfun.profiles.active);assert.equal(p.hand,hand);assert.equal(p.headgear,headgear);assert.equal(p.view,'first');
  await g.page.reload();await g.page.waitForFunction(()=>window.__cricfun);assert.equal(await g.page.locator('#profileOverlay').isVisible(),false);assert.match(await g.page.locator('#profileSummary').textContent(),new RegExp(hand==='left'?'Left':'Right'));
  assert.deepEqual(g.errors,[]);await g.context.close();
 });
 it('paused edits wait for the next ball; old saves migrate',async()=>{
  const g=await openGame({handedness:'left',legacyHelmet:'false'});assert.equal(await g.page.evaluate(()=>window.__cricfun.profiles.active.headgear),'cap');
  await g.page.keyboard.press('Escape');await g.page.locator('#pauseBatter').tap();await g.page.locator('[data-profile-hand="right"]').tap();await g.page.locator('[data-profile-headgear="helmet"]').tap();await g.page.locator('#profileWalk').tap();
  assert.equal(await g.page.evaluate(()=>window.__cricfun.State.handedness),'left');await g.page.locator('#resumeBtn').tap();await playBall(g,null);
  assert.equal(await g.page.evaluate(()=>window.__cricfun.State.handedness),'right');assert.equal(await g.page.evaluate(()=>window.__cricfun.State.helmetOn),true);assert.deepEqual(g.errors,[]);await g.context.close();
 });
 for(const viewport of [{width:360,height:640},{width:390,height:844},{width:844,height:390}])it(`all profile choices fit ${viewport.width}×${viewport.height}`,async()=>{
  const g=await openGame({firstRun:true,start:false,viewport});await g.page.locator('[data-profile-headgear="cap"]').tap();await g.page.locator('#profileOverlay summary').tap();
  const boxes=await g.page.locator('#profileOverlay button,#profileOverlay select,#profileOverlay summary').evaluateAll(es=>es.filter(e=>e.getClientRects().length).map(e=>{const r=e.getBoundingClientRect();return {id:e.id,t:r.top,b:r.bottom,h:r.height,l:r.left,r:r.right};}));
  for(const r of boxes){assert.ok(r.h>=43 && r.t>=0 && r.b<=viewport.height+1 && r.l>=0 && r.r<=viewport.width+1,JSON.stringify(r));}
  assert.deepEqual(g.errors,[]);await g.context.close();
 });
});

describe('decisions in the middle',{concurrency:3},()=>{
 const ev=(g,f,a)=>g.page.evaluate(f,a);
 // Bowls a chosen ball and plays a chosen shot, on the game's own clock.
 async function face(g,ball,shot) {
  while((await look(g.page)).phase!=='runup')await g.page.clock.runFor(16);
  await ev(g,ball=>window.__cricfun.bowler.setDelivery(ball),ball);
  while((await look(g.page)).phase!=='flight')await g.page.clock.runFor(16);
  if(!shot)return;
  await ev(g,shot=>{const x=window.__cricfun;const wait=()=>{const left=(-1-x.ball.pos.z)/x.ball.vel.z;if(left<=0.125)x.batter.commitSwing(shot.direction,shot.power,x.clock.now);else x.clock.after(1/120,wait);};wait();},shot);
  while((await look(g.page)).phase==='flight')await g.page.clock.runFor(16);
 }
 const until=async(g,f,max=900)=>{for(let i=0;i<max;i++){const v=await ev(g,f);if(v)return v;await g.page.clock.runFor(16);}assert.fail('never happened: '+f);};
 // Swaps in a known pickup so the race between runner and throw is exact.
 const pickup=(g,time,spot)=>ev(g,({time,spot})=>{const x=window.__cricfun;Object.assign(x.play,{kind:'fielded',time,spot,by:0});const c=x.call;c.pickup=x.play;c.plan=x.planRuns(x.play);c.closed=false;c.attempted=c.mode==='manual'?0:c.plan.safe;},{time,spot});
 const DRIVE={direction:{x:0.72,y:0.69},power:0.35},FULL={type:'stock',intent:0.2,length:-3.4,pace:30};

 it('Help me asks about a risky second; Run and Stay both work, and pausing keeps the question',async()=>{
  for(const go of [true,false]){
   const g=await openGame();await face(g,FULL,DRIVE);
   await pickup(g,4.55,{x:20,z:0});
   await until(g,()=>window.__cricfun.call.asking===2);await g.page.clock.runFor(20);assert.equal(await g.page.locator('#runCall').isVisible(),true);
   const box=await g.page.locator('#runGo').boundingBox();assert.ok(box.height>=44&&box.x+box.width<=390);
   await g.page.keyboard.press('Escape');await g.page.clock.runFor(4000);await g.page.locator('#resumeBtn').tap();assert.equal(await ev(g,()=>window.__cricfun.call.asking),2);
   await g.page.locator(go?'#runGo':'#runStay').tap();
   const end=await until(g,()=>{const s=window.__cricfun.State;return s.phase==='result'&&{runs:s.runs,wkts:s.wkts};});
   assert.deepEqual(end,{runs:go?2:1,wkts:0});assert.deepEqual(g.errors,[]);await g.context.close();
  }
 });
 it('I call: a run-out costs the wicket but keeps the completed run',async()=>{
  const g=await openGame({profileSave:JSON.stringify({hand:'right',headgear:'helmet',view:'first',buttonSide:'left',running:'manual',configured:true})});
  await face(g,FULL,DRIVE);await pickup(g,3.8,{x:10,z:0});
  await until(g,()=>window.__cricfun.call.asking===1);await g.page.clock.runFor(20);assert.ok((await g.page.locator('#runGo').boundingBox()).x<100,'buttons on the chosen side');
  await g.page.locator('#runGo').tap();await until(g,()=>window.__cricfun.call.asking===2);await g.page.clock.runFor(20);await g.page.locator('#runGo').tap();
  await until(g,()=>window.__cricfun.State.phase==='result');const s=await look(g.page);assert.equal(s.runs,1);assert.equal(s.wkts,1);assert.match(s.message,/RUN OUT/);
  assert.deepEqual(g.errors,[]);await g.context.close();
 });
 it('leaves, leg before and going over the top are judged and explained',async()=>{
  const g=await openGame();
  await face(g,{type:'stock',intent:0.42,length:-6.5,pace:30});await until(g,()=>window.__cricfun.State.phase==='result');assert.equal((await look(g.page)).message,'Well left');
  await until(g,()=>window.__cricfun.State.phase==='guard');
  await face(g,{type:'yorker',intent:-0.03,length:-2.2,pace:32});await until(g,()=>window.__cricfun.State.phase==='appeal');await until(g,()=>window.__cricfun.State.phase==='result');await g.page.clock.runFor(20);
  assert.match((await look(g.page)).message,/LEG BEFORE/);assert.equal(await g.page.locator('#ballPath').isVisible(),true);assert.equal((await look(g.page)).wkts,1);
  assert.deepEqual(g.errors,[]);await g.context.close();
 });
 it('the field view holds the bowler; guard is saved; button side is respected',async()=>{
  const g=await openGame();await g.page.clock.runFor(50);
  const b=await g.page.locator('#fieldBtn').boundingBox();const at=[{x:b.x+20,y:b.y+20}];
  await g.touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:at});await g.page.clock.runFor(4000);
  assert.equal((await look(g.page)).phase,'guard');assert.equal(await ev(g,()=>window.__cricfun.State.fieldView),true);
  await g.touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await g.page.clock.runFor(50);assert.equal(await ev(g,()=>window.__cricfun.State.fieldView),false);
  await g.page.locator('#guardBtn').tap();assert.equal(await ev(g,()=>window.__cricfun.batter.guard),0.12);
  await until(g,()=>window.__cricfun.State.phase==='flight');await g.page.reload();await g.page.waitForFunction(()=>window.__cricfun);
  assert.equal(await ev(g,()=>window.__cricfun.State.guard),'off');assert.deepEqual(g.errors,[]);await g.context.close();
 });
 it('helmet or cap: the same seed and swings give the same over',async()=>{
  const seen=[];
  for(const headgear of ['helmet','cap']){
   const g=await openGame({seed:11,profileSave:JSON.stringify({hand:'left',headgear,configured:true})});await ev(g,()=>{window.__cricfun.State.maxWickets=99;});const over=[];
   for(let n=0;n<5;n++){await ev(g,n=>{const x=window.__cricfun;const wait=()=>{if(x.State.phase!=='flight'){x.clock.after(1/120,wait);return;}const left=(-1-x.ball.pos.z)/x.ball.vel.z;if(left<=0.16)x.batter.commitSwing({x:[-0.6,0,0.7][n%3],y:0.6},[0.5,0.95][n%2],x.clock.now);else x.clock.after(1/120,wait);};wait();},n);const p=await playBall(g,null);over.push([p.end.runs,p.end.wkts,p.hit?.quality]);}
   seen.push(over);assert.deepEqual(g.errors,[]);await g.context.close();
  }
  assert.deepEqual(seen[0],seen[1]);
 });
 it('one tap skips the walk and the over card; help and results fit small phones',async()=>{
  const g=await openGame({mode:'match',viewport:{width:360,height:640}});assert.equal((await look(g.page)).phase,'walkin');
  await g.page.touchscreen.tap(180,320);assert.equal((await look(g.page)).phase,'guard');
  await ev(g,()=>{const x=window.__cricfun;x.State.balls=5;x.onRuns(2);});await g.page.clock.runFor(1500);assert.equal((await look(g.page)).phase,'overcard');
  await g.page.touchscreen.tap(180,320);assert.equal((await look(g.page)).phase,'guard');
  await ev(g,()=>{const x=window.__cricfun;x.State.gameMode='chase';x.State.target=30;x.State.balls=11;x.onRuns(1);});await g.page.clock.runFor(1500);
  for(const id of ['againBtn','nextBtn','runMap']){const r=await g.page.locator('#'+id).boundingBox();assert.ok(r&&r.y>=0&&r.y+r.height<=641,id);}
  assert.deepEqual(g.errors,[]);await g.context.close();
  for(const viewport of [{width:360,height:640},{width:844,height:390}]){const h=await openGame({start:false,viewport});await h.page.locator('#helpBtn').tap();for(const id of ['closeHelp','realPaceBtn']){const r=await h.page.locator('#'+id).boundingBox();assert.ok(r.y+r.height<=viewport.height+1&&r.height>=43,id);}
   await h.page.locator('#realPaceBtn').tap();assert.ok(await ev(h,()=>window.__cricfun.State.realPace&&window.__cricfun.bowler.pace>=37));assert.deepEqual(h.errors,[]);await h.context.close();}
 });
});

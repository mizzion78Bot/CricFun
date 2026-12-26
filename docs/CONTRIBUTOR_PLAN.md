> Historical plan. For current scope and status, read `docs/CODEX_PROMPT.md`, `docs/FINISH_PLAN.md` and the current code. This file grants no push, merge or publishing permission.

# CricFun — FINAL Contributor Plan (definitive)
## CricFun 3D: "Through the Helmet" — batter's POV cricket game

**Repo:** `mizzion78Bot/test2`, branch `main`, local `/home/tcy/test2`
**Live 3D:** https://mizzion78bot.github.io/test2/cricfun3d.html
**Live 2D:** https://mizzion78bot.github.io/test2/ — DO NOT TOUCH
**Owner rule:** Work only in `/home/tcy/test2`. STOP after Phases 1–2 and ask the owner to play on his real phone before continuing (per `AGENTS.md` §11/§12).

---

## Owner brief → requirements (final scope)

| Owner asked for | Requirement | Implemented in |
|---|---|---|
| Batter's POV through the helmet | First-person camera at batter's eye; helmet grille overlay; watch ball come, hit, follow through | Phase 1 |
| Works on mobile phone, not buggy | Portrait 393×670 @ DPR3; canvas 100%; touch targets ≥48px; zero console errors | Phase 1, Phase 9 |
| Different types of shots | Drive, cut, pull, sweep, block, loft — chosen by swipe direction + power | Phase 2, Phase 7 |
| Left-handed OR right-handed player | Settings toggle; mirrors batter eye, +X mapping, shot direction | Phase 7 |
| Hand-eye + decision-sequence practice for real match | Separate practice mode: Watch → Decide → Commit → Hit → log; wagon wheel + decision log | Phase 8 |
| Great fun overall | Target-chase (24 off 12, 3 wickets), win/lose screen, boundaries, crowd audio, haptics | Phases 3–6 |

---

## 1. Current-state review (verified by reading code + executing)

### What works
- `npm test` → 7/7 physics tests pass (`node --test tests/**/*.test.js`)
- Page loads on mobile 393×670 @ DPR 3; WebGL sky/pitch render; `window.__cricfun` exposed; phase = `menu`
- First-person camera + helmet DOM overlay + CLASSIC/HELMET view toggle exist
- Swipe input with 40px commit threshold, 60ms direction sampling, tap = deterministic block
- Bowler run-up/gather/release/follow-through jointed animation; batter backlift/downswing/contact/follow-through
- Audio synthesised (WebAudio), ambience, bat sweet/thick/edge, stumps, crowd roar/groan, whoosh
- Boundary (SIX/FOUR), bowled, caught, wickets, target-chase mode (24 off 12, 3 wkts), best-score in localStorage
- Pause on `visibilitychange`; V = view toggle; Escape = pause

### Defects / gaps to fix (this plan scopes all of them)
| # | Problem | Where | Impact |
|---|---------|-------|--------|
| M1 | THREE error at load: *"Canvas has an existing context of a different type"* | `main.js` / canvas boot | May leave a blank/broken frame on some phones until recovered |
| M2 | Canvas style sizing not guaranteed on high-DPI phones | `cricfun3d.html` CSS + `renderer.setSize(w,h,false)` | Old "can't see anything" bug can recur on portrait high-DPI |
| M3 | Timing bar (legacy) still drives UI and teaches swing early | `main.js` `updateUI` + `timingFill` | Conflicts with the new timing-ring teaching aid; gold zone ≠ contact |
| M4 | Gameplay timers use `setTimeout` + `performance.now()` | `main.js` `nextBall`, `releaseBall`, `onBoundary`, `wicket`, `checkOver` | Tab backgrounding / restart misfires balls; breaks pause/resume |
| M5 | Batter handedness not implemented (right-hand only) | `batter.js`, `camera.js` fp.eye x=-0.28 | No left/right option — user explicitly asked |
| M6 | Shot repertoire thin / no real shot selection tied to line-length | `batter.determineShotType` | Can't practise cover-drive vs pull vs sweep deliberately |
| M7 | No hand-eye / decision-sequence practice mode | None | Game is only target-chase; nothing for real-match skill rehearsal |
| M8 | Contact/boundary rules ignore `bouncedSinceHit` on some paths | `physics.isSix`/`isFour` + `main.js` | A bounced ball can be awarded SIX by height; violates cricket |
| M9 | Stumps not visually reset after a wicket | `resetStumps` is a no-op | Stumps look broken for rest of innings |
| M10 | Aim bar covers the view in first person | `AGENTS.md` defect #10 (code partially refactored) | Verify it's gone |
| M11 | No settings (helmet on/off, reduce motion, mute, handedness) persisted | `state.js` has fields but no UI | Accessibility + personalization missing |
| M12 | three.js from jsDelivr CDN | `main.js` import | CDN failure risk; plan §10 says vendor locally |

### Acceptance (owner's bar, `AGENTS.md` §12)
- Unit + browser tests pass; zero console errors over 24 seeded balls
- Screenshots of guard / release / mid-flight / contact / chase / result at 360×640, 393×670, 430×930
- New player makes contact within first 3 balls with no instructions
- Live GitHub Pages URL tested after deploy; state which real device was tested (iPhone Safari is the key manual check)

---

## 2. Scope of fixes (contributor-actionable, ordered)

### Phase 0 — Test harness (do first; every fix gets a failing test then a green one)
1. Move/keep `tests/physics.test.js`; add `package.json` (exists) with `npm test = node --test tests/**/*.test.js`
2. Add tests: `isSix`/`isFour` respect `bouncedSinceHit`; left/right batter mirroring; timing-window grades (±55 sweet / ±110 good / ±180 poor); swipe commit at 40px; tap = straight block
3. `npm test` green before any UI change. Commit.

### Phase 1 — Real geometry, first-person, helmet grille, view toggle, mobile hardening (fixes M1, M2, M10, M12; AGENTS.md phase 1)
1. **Mobile canvas:** In `cricfun3d.html`, ensure `#c { width:100%; height:100%; touch-action:none }` and `html,body { height:100%; overflow:hidden; }`. In `main.js` `onResize`, call `renderer.setSize(w, h)` (set drawing buffer) AND keep CSS; set `renderer.setPixelRatio(Math.min(devicePixelRatio,2))`; cap DPR, drop to 1.5 if slow.
2. **Fix WebGL context error:** Ensure only one `getContext` call on canvas `c` (three.js). If anything calls `getContext('2d')` on `c`, remove it. Verify no console errors on fresh mobile load.
3. **First-person camera:** Batter eye at (-0.28, 1.62, -1.0); look at bowler hand then ball; critically damped tracking `k = 1 - exp(-dt*12)`; clamp pitch/yaw so pitch never leaves frame release→contact; never roll. FOV 62 portrait / 50 landscape.
4. **Helmet overlay:** DOM/SVG, peak at top, 2–3 thin dark grille bars in LOWER third only, ~45% opacity, `pointer-events:none`. Must never cross ball path release→contact (project ball each frame; assert). Settings: helmet on/off.
5. **Body visible in first person:** Only gloves, forearms, bat, pads when looking down. Full batter hidden in first person, shown in replays.
6. **View toggle:** FIRST ↔ CLASSIC, persisted to localStorage, button says "CLASSIC VIEW" / "HELMET VIEW".
7. **Vendor three.js locally** (remove jsDelivr CDN) OR keep CDN with the existing 2D fallback. Decision: vendor `three@0.161.0` into `vendor/three.module.js` and import locally; keep load-failure fallback.
8. **Acceptance:** Ball on screen every frame release→contact for all 8 delivery types at 360×640, 393×670, 430×930. Zero console errors. Commit.

### Phase 2 — Swipe control, timing, teaching ring (fixes M3, M4 partially; AGENTS.md phase 2)
1. **Replace timing bar** with the shrinking ring on the ball (teaching aid, balls 1–6 only, then off). Remove legacy `timingFill`/`timingPerfect` from UI or hide in first person.
2. **Swipe commit:** commits at 40px movement (do not wait for release); sample direction over next 60ms using `event.timeStamp`; bat reaches ball 120ms after commit. One swing per ball. Interrupted swipe cancels without swinging. Tap = deterministic straight block along ground.
3. **Timing windows (tunable):** sweet ±55ms, good ±110, poor ±180, beyond = miss. First 6 balls ×1.5 leniency. Early pulls toward leg, late opens to off.
4. **No gameplay setTimeout:** Drive everything off one game clock (`performance.now()` delta in the loop); pause/cancel cleanly on `visibilitychange`.
5. **Acceptance:** Scripted input at -200..+200ms gives expected grades. STOP here and ask owner to play on real phone (per AGENTS.md §11).

**[STOP GATE]** Owner plays phases 1–2 on real phone. Only continue after owner confirms.

### Phase 3 — Bowler run-up, jointed release, batter shots & follow-through
1. Bowler states `mark→runup→gather→release→followthrough`; release point = hand bone position (ball never appears from nowhere).
2. Readable cues: seam tilt (swing), wrist position (spin), slower ball = slower seam rotation.
3. Delivery order: balls 1–3 slow full tosses/half volleys; 4–6 stock pace; then mix swing/spin; yorker and bouncer; never two bouncers in a row (already in `bowler.js` — keep).
4. Batter: backlift starts at release (automatic), downswing → contact → follow-through chosen by shot (drive, cut, pull, sweep, block, loft). Bat face at ball on contact frame (assert distance < 8cm on sweet hit).
5. Acceptance: release and contact distance assertions pass.

### Phase 4 — Chase camera, fielding, boundary/catch rules, umpire
1. Chase camera: after 250ms follow-through, blend 350ms to camera 6m behind / 4m above ball, never below 1.5m, always horizon; near rope drop to low side view.
2. Fielders react/run/dive; boundary rope flash on FOUR; SIX = landed beyond rope **without bouncing** (track `bouncedSinceHit`).
3. Catches ignore already-bounced balls. Bowled = ball path intersects stump volume.
4. Decide outcome at contact by simulating flight + fielder reach at fixed 1/120s step; animation plays that result (show always matches score).
5. Drama: slow to 0.35x ≤1s on close-to-rope/catch chance; fielder dives; crowd holds breath then erupts.
6. Acceptance: seeded SIX, FOUR, caught, dot, bowled each play correctly.

### Phase 5 — Stadium, sound, haptics
1. Low stands, instanced crowd colours, sight screen behind bowler, advertising boards, floodlights, soft sky; pitch texture with wear; true crease/stump dims (stumps 0.711m high, 0.229m wide).
2. All audio synthesised; unlock on PLAY; mute button persisted.
3. Haptics: `navigator.vibrate(20)` on contact where supported.
4. Sweet hit: 60ms freeze, FOV punch, crack, seam-red trail.

### Phase 6 — Target mode, onboarding, pause, settings, replay
1. "Chase 24 off 12, 3 wickets" win/lose screen + one-tap Play Again (already mostly there).
2. Settings modal: helmet on/off, reduce motion (no shake/bob/head turn; cut instead of fly), mute, handedness (L/R), classic vs helmet view default. Persist all to localStorage.
3. Optional Replay button after SIX/wicket (side-on, full batter visible). Never forced.

### Phase 7 — Left/right handed batter + shot types (fixes M5, M6)
1. **Handedness toggle:** Settings "Batting: Right / Left". When left-handed, mirror batter eye x to +0.28, +X = leg side, shot direction mapping mirrored, stumps/pitch symmetric. Reuse same assets, mirrored transforms.
2. **Shot types explicitly:** block (tap/short), drive (straight, lofted or grounded), cut (off side, horizontal), pull (leg side, short ball), sweep (low cross-bat), loft (attack). Direction of swipe = where ball goes (up = straight over bowler, right = off, left = leg, down-diagonals = behind square).
3. Shot advice: where it meets bat depends on ball line/height vs chosen shot + timing. Bad match (cross-bat to yorker) raises edge chance. Seed all randomness.
4. Acceptance: left-handed mode plays correctly; each shot type reachable.

### Phase 8 — Hand-eye & decision-sequence practice mode (fixes M7 — real-match rehearsal)
1. **Practice mode** (separate from target chase): bowler delivers a sequence; player must (a) read line/length, (b) choose shot, (c) time contact. Scored on decision + execution, not just runs.
2. **Decision sequence per ball:** "Watch → Decide → Commit → Hit → Watch result." Log each ball: delivery type, chosen shot, timing error, quality, outcome. Show a "shot wagon wheel" and decision log at end.
3. **Hand-eye drill:** Randomised line/length; player gets 1 ball to hit to a target zone; score = accuracy + timing. Repeatable.
4. **Real-match value:** Teaches picking length early, committing shot before release, playing under pressure (target chase) — transferable to real nets/matches.
5. Acceptance: new player improves decision accuracy over 10 practice balls (measurable in logs).

### Phase 9 — Performance, real-phone tuning, polish
1. Budget: <100 draw calls, <60k triangles, no per-frame allocations, shadows only near pitch.
2. DPR cap 2 → 1.5 if slow; reduce particle count on low-end; `prefers-reduced-motion` honoured.
3. Debug: `?debug&seed=1&ball=yorker`; keep `window.__cricfun`.
4. Acceptance: 60fps (30 min) on portrait phone.

---

## 3. Mobile-specific checklist (must pass before any "done")
- [ ] Portrait 393×670 @ DPR 3: ball visible release→contact
- [ ] Canvas does not overflow; `100dvh` / safe-area insets respected
- [ ] Touch targets ≥48px (start, again, view toggle)
- [ ] Swipe works on touch (pointer capture, no scroll hijack)
- [ ] Pause when tab backgrounds; resume cleanly
- [ ] iPhone Safari is the key manual check — owner must test on real phone

---

## 4. Commit & deploy rules (owner's standing instructions)
- Never `git add -A`; exclude untracked `dbg*`, `*.png`, `test*.js`, `*.bak`, `shot*`, `logo-start-*`, `verify_logo.js` (see `.gitignore`)
- Commit per phase when phase passes; push to `main`
- After every fix push: share the live GitHub Pages link + state plainly what was/was not tested
- GitHub Pages must be reachable after deploy; verify `https://mizzion78bot.github.io/test2/cricfun3d.html`

---

## 5. How a contributor should execute
1. `cd /home/tcy/test2`; `npm test` (confirm 7/7 green baseline)
2. Serve: `python3 -m http.server 8765` (NOT `file://`); open `http://localhost:8765/cricfun3d.html` on mobile DevTools (iPhone SE / Pixel 5 presets)
3. Pick the next phase → write failing test → implement → green test → commit → push → share live link
4. STOP after Phase 2 for owner phone test

---

## 6. Definition of done (per phase)
- Code committed and pushed to `main`
- Live URL reachable
- Mobile screenshot captured at all three sizes
- Owner notified with live link + tested-on statement

---
*End of plan. Any AI contributor can start at Phase 0 and follow the numbered steps without further context.*
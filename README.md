# CricFun

A phone-first 3D cricket game. Watch the bowler from the crease, swipe to place a shot, set a total, then bowl to defend it.

Plain JavaScript modules and locally vendored **three.js 0.161.0**. No build step, backend, account, API key or runtime package installation. Meshes and sound effects are generated in code.

## Play locally

Use Node.js **22 or newer** and Python 3. If you use nvm, run `nvm use` first; `.nvmrc` selects Node 22.

```sh
npm ci
npx playwright install chromium
npm run serve
```

Open **http://localhost:8765**. For a phone on the same Wi-Fi, run `ipconfig getifaddr en0` on a Mac and open `http://<that-IP>:8765`. Opening `index.html` directly does not work.

## Play

- **Match:** bat up to 12 balls with 3 wickets. Then bowl 12 legal balls to defend the total. The computer needs one more to win; equal scores tie.
- **Batting:** swipe towards a gap. A quick flick lifts the ball; a gentle swipe keeps it down. Tap to defend. Right- and left-handed batting are supported.
- **Bowling:** hold the pitch to run in, drag to move the target, release as the target's ring turns gold. Choose slow, medium or fast before starting the run-up. Wides add a run and are bowled again.
- **Quick chase:** 24 off 12. **Practice:** ten deliveries, with shot/timing feedback. **Short chases:** 20 unlockable challenges with one to three stars. **Daily:** the same seeded deliveries for everyone on a UTC date, with a text result to copy.
- Settings include handedness, helmet rim, camera view, Reduce Motion, mute and Auto / Always / Off timing help. Auto help teaches the first six lifetime balls and fades with successful timing; two misses restore it.
- Leaving the app pauses it. Tap to resume the exact phase. Tap during a result to skip the remaining wait. Replays are available after suitable deliveries.

Progress and settings stay in this browser. Damaged progress falls back safely; old settings and best scores remain compatible. There is no cloud account or synchronisation.

## Verify

```sh
npm test
npm run test:browser
npm run lint
```

Unit tests cover rules, motion, timing, deliveries, match transitions, progress, and seeded balance simulations. Browser tests drive a fake clock and touch input through the real game. Most gameplay tests suppress GPU draw calls; separate rendered review images are saved in `docs/shots/` and `docs/review/`.

See `docs/FINISH_PLAN.md` for exact results, known limitations and the current handoff. **A phone-sized Chromium window is not a real-phone feel or performance test.** The owner rejected the first phone build as robotic; a broader UX revision is awaiting another real-phone review.

## Offline and releases

After one successful visit on **HTTPS or localhost**, the service worker caches the game, local three.js, styles, icons and images for offline play. LAN HTTP is useful for phone testing but cannot install a service worker. Offline full-match behaviour is tested in Chromium; real-phone offline installation/performance still needs checking.

`sw.js` has a versioned cache. For each release, increment its cache name and keep `ASSETS` in sync with runtime files. Activation replaces older CricFun asset caches while preserving localStorage progress. Reload to use a newly installed release. `manifest.webmanifest` supports installation on compatible browsers. The three.js MIT licence is in `vendor/THREE-LICENSE.txt`.

The live site deploys from `main`. **Ask the owner before pushing, merging to `main` or publishing.** Local serving is for review and does not change the live site.

## Code map

| Area | Files |
| --- | --- |
| Scene, figures, equipment, sight cues | `js/scene.js` |
| Screens and DOM references | `js/screens.js`, `css/game.css`, `index.html` |
| Frame scheduling and 120 Hz clock | `js/loop.js`, `js/clock.js` |
| Integration and controls | `js/main.js`, `js/input.js`, `js/bowlerControl.js` |
| Pure match and delivery rules | `js/match.js`, `js/physics.js`, `js/bowler.js`, `js/delivery.js` |
| Pure batting, pose, contact and practice | `js/batter.js`, `js/batPose.js`, `js/shotResult.js`, `js/practice.js` |
| Pure fielding, difficulty and effects | `js/fielding.js`, `js/difficulty.js`, `js/effects.js`, `js/feedback.js` |
| Computer and balance models | `js/aiBatter.js`, `js/contest.js`, `js/defenceSimulation.js` |
| Independent seeded random streams | `js/random.js` |
| Guidance and saved progress | `js/guidance.js`, `js/progress.js` |
| Camera and generated audio | `js/camera.js`, `js/audio.js` |

`docs/CODEX_PROMPT.md` is the completion brief. Earlier product and UX plans are marked as history; trust current code and the finish log over them. Do not touch other projects or checkouts.

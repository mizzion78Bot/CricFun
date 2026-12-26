# CricFun handoff

Read `docs/FINISH_PLAN.md` for current work and validation, then `docs/CODEX_PROMPT.md` for the full acceptance brief. Trust code over historical plans. The repository is a local clone; all paths are relative to it.

## Boundaries

- Do not touch other projects or checkouts.
- Current development branch: `feat/finish-game`, based on `feat/bowling` (`76d5a64`). `origin/main` (`680c8c9`) was already an ancestor when fetched. Do not restart Step 0 or recreate the branch blindly.
- **Ask the owner before any push, merge to main or publication.** The live site updates from `main`. No document grants release approval.
- Never discard, stash or overwrite somebody else's work. Check status first. Stage by file name; never `git add -A`. `work/` is ignored and holds local review scripts/logs.
- Plain JS modules, locally vendored three.js **0.161.0**, no build step/framework/backend/runtime packages. All new art and sound are procedural.
- Rule and motion maths must stay usable from Node without three.js or DOM. `main.js` coordinates input, screens and drawing; pure modules produce rules/poses/results.
- Do not skip/weaken a test to make it pass. Planned behaviour changes that require test changes must be explained in the commit message.
- Keep `docs/FINISH_PLAN.md` current with every commit. Use everyday analogies when explaining new concepts.

## Run and validate

Node >=22 (use `.nvmrc`), Python 3.

```
npm ci
npx playwright install chromium
npm test
npm run test:browser
npm run lint
npm run serve
```

Serve at http://localhost:8765. Mac LAN IP: `ipconfig getifaddr en0`; phone URL `http://<LAN-IP>:8765` on the same Wi-Fi. No live deployment is needed for review. Offline service workers need HTTPS/localhost; LAN HTTP is for online feel testing.

Browser tests are in `tests/browser/full-match.mjs`, use a fake clock and touch input, and deliberately suppress drawing in most gameplay cases. Inspect rendered images as well: seven eight-frame shot strips in `docs/shots/` and phone screen reviews in `docs/review/`. Keep tests for 30/60/120 fps, settings/mute, all paused phases in both innings, practice, consecutive matches, real bowling, win/loss/tie accounting, challenges, damaged saves and offline play.

## Current review priority

The owner tried the first phone build and found **all of the UX robotic**. Mechanical test passes do not mean the game feels right. A broader revision now changes preparation/swing/recovery, camera distance and head tracking, attached curved bat/gloves/sleeves, quieter HUD/guidance, match-first menus, pitch-linked bowling timing and sound. **This revision still needs the owner's phone judgement; do not mark batting/UX accepted or publish it.**

The core match, bowling, pause/settings/practice fixes, chases/daily/stats and offline implementation are connected. Read the finish log for exact current test results and balance measurements. Real-phone frame rate, haptics, comfort and offline installation are not certified.

## Architecture / pitfalls

- `scene.js`: procedural geometry and sight cues. `screens.js` / `css/game.css`: presentation. `loop.js` / `clock.js`: rendering scheduler and fixed 1/120 s simulation. `main.js`: integration.
- `match`, `physics`, `delivery`, `bowler`, `batter`, `batPose`, `shotResult`, `practice`, `fielding`, `difficulty`, `effects`, `guidance`, `progress`: pure logic. Pose sampling drives camera and both visible batters.
- World: stumps z=0, bowler at -z, +x is right on the batter's screen. Bowler-screen right is -x. Units: metres/seconds.
- Preserve 0.12 s swipe-to-bat timing and 55/110/180 ms grade windows. Keep the ball visible for both hands; head motion and occlusion need visual checks too.
- Keep explicit canvas CSS sizing (high-DPI overflow regression), 3D-unavailable message, pointer cancellation, exact-phase pause and separate quick chase.
- The test HTTP server must serve `.css` as `text/css`; touch tests miss the canvas if styles fail and the page scrolls. The practice delivery counter differs from the match ball counter.
- Do not praise a missed practice ball as a correct shot. Do not let settings change the mode mid-delivery: closing a newly selected mode starts its full lifecycle.
- Daily/authored delivery courses must ignore prior hit random draws, saved difficulty and scoring. `random.js` separates streams; `deliveryTier` fixes the course schedule. Preserve the cross-player daily browser regression.
- `sw.js` cache version and runtime asset list must change for releases. Keep the three.js licence. Do not fetch external art/music or add a CDN dependency.
- Earlier plans under `.hermes/plans/`, `docs/CRICFUN_UX_PLAN.md` and `docs/CONTRIBUTOR_PLAN.md` are historical, not current scope/permission.

# CricFun finish plan

## Baseline / Step 0
- Clone: `~/Documents/Codex/2026-12-26/new-chat/CricFun`.
- Started from clean `feat/bowling`, `76d5a64`; inspected status, graph, branches, instructions and diff.
- Fetched origin: `origin/main` (`680c8c9`) is already an ancestor. Created local `feat/finish-game`; no main merge needed.
- `npm ci`: passed, 2 development packages, zero vulnerabilities.
- `npx playwright install chromium`: passed.
- Default shell Node 20.20.2 failed to expand the test glob; use installed Node 22.23.2 (`export PATH=~/.nvm/versions/node/v22.23.2/bin:$PATH`).
- Node 22 `npm test`: **80 passed, 0 failed**. **24 browser tests passed, 0 failed** (78.6 s).
- Never push, merge to main or publish without the owner's approval. Other projects are outside scope.

## Milestones
1. Dependable game — implemented; full checks passed (84 unit, 29 browser). Real phone check pending. Completed: reproduce defects; unified fixed clock, pause/settings/practice, swept stumps, seeds, replay/zoom/visual effects; phone browser regressions.
2. Real batter — pending: whole-body pure pose, six shots, visual contact, head/feet rhythm, contact balance, sounds/guidance; strips and owner phone feedback.
3. Fair contest — pending: delivery checks, swing/spin, fielding, 500-match balance simulations.
4. Bowling/full match — pending: connect existing bowling/AI/match logic; win/loss/tie and replay/pause/second-match tests.
5. Match-day layout — pending: consistent figures, visible ball, all screens at 360×640, 390×844, 844×390.
6. Return play — pending: 20 chases, daily, stats, robust saves and tests.
7. Release readiness — pending: local licensed three.js, offline cache, module split, lint, docs, performance settings.

## Defects reproduced and fixes in progress
- Phone Chromium confirmed settings has `pointer-events: none`, opening it throws on a missing knob, saved mute throws on missing gain, guard resumes incorrectly as flight, and practice leaves the menu visible.
- Existing practice wrapper bypassed start/reset and results referred to an undefined `hud`; replaced with explicit practice lifecycle.
- Fixed 120 Hz clock now owns delays, hit stop and replay; swept collisions use the existing pure `hitsStumps`. Added exact-phase tap-to-resume and pause on settings/visibility.
- Restored FOV per match, connected umpire arms and generated footsteps, reset damaged stumps on the next delivery and keep a sliding hit trail.
- New focused checks: clock tests passed; original timing/swipe browser tests passing so far. Full milestone checks passed: **84 unit tests, 29 browser tests**, zero failures. Inspected rendered 390×844 game/settings screenshots. Added interpolation for drawing the ball between simulation steps.

## Decisions and remaining validation
- Retain plain JS modules and three.js 0.161.0; no runtime dependencies/build step.
- Use one fixed-step clock like a metronome: simulation ticks steadily while rendering follows the screen.
- Real phone feel/performance cannot be inferred from phone-sized Chromium; owner testing remains required.

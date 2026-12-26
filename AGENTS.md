# Agent handoff: CricFun

A phone-first 3D cricket game that runs in the browser. Read this file, then follow `docs/CODEX_PROMPT.md`, which has the full plan with tables, numbers and "done when" checks. Where documents disagree, the prompt wins, then this file. Trust the code over both.

## Project
- Repo: https://github.com/mizzion78Bot/CricFun (public). Work in your clone; all paths are relative to it.
- Live site: https://mizzion78bot.github.io/CricFun/. **It updates from `main`.** Ask the owner before you push, merge or publish anything.
- Branches: `main` is live (batting only). `feat/bowling` has this file and the unfinished bowling work. Start `feat/finish-game` from it.
- Plain JavaScript modules and three.js 0.161.0 from a CDN. No build step, framework, server, login or API keys. Keep it that way.

## Set up, run and test
Needs git, Node.js 22 or newer, Python 3 and internet access (three.js loads from a CDN).

```
npm ci
npx playwright install chromium
npm test                # rules and motion, about a second
npm run test:browser    # plays full matches in Chromium, about a minute
npm run serve           # then open http://localhost:8765
```

- To try it on a phone on the same Wi-Fi, open `http://<computer's IP>:8765`. On a Mac, `ipconfig getifaddr en0` prints the IP.
- Opening `index.html` as a file does not work; use the server.
- Results on `feat/bowling` on 2026-12-26: 80 unit tests and 24 browser tests pass. They cover batting. Nothing on this branch has been checked by eye or on a real phone.
- `npm run lint` does not work yet: ESLint is not installed.

## What the owner wants
- To feel like a real batter: watch the ball through the helmet, hit, follow through, and follow it to the rope. As close to real cricket as possible, and as much fun as possible. Today the batting works but feels robotic.
- Then to bowl at the computer, and win or lose one complete match.
- It is played on a phone. Say plainly what was and was not tested. Explain new ideas with an everyday analogy.

## Where things are
| File | Job |
| --- | --- |
| `js/main.js` | Scene, game loop, outcomes, screens |
| `js/state.js` | Score, phase, settings |
| `js/physics.js` | Ball flight, bounce, boundaries |
| `js/bowler.js` | Run-up, delivery types, aiming a delivery |
| `js/batter.js`, `js/batPose.js` | Swing, shot type and timing; where the bat is drawn |
| `js/input.js`, `js/timingGauge.js` | Swipes; timing grades |
| `js/camera.js`, `js/audio.js` | Views; generated sound |
| `js/bowlerControl.js`, `js/aiBatter.js`, `js/match.js` | Bowling controls, computer batter, two innings. **Not connected yet** |
| `tests/`, `tests/browser/full-match.mjs` | Unit tests; full matches in a browser on a fake clock |

World: stumps at z = 0, bowler at -z, +x is the off side of a right-hander and the right of the screen for the batter. From the bowler's end the right of the screen is -x. Units are metres and seconds.

## State of `feat/bowling`
Connected and working:
- Deliveries are aimed at a landing spot and line (`aimDelivery` in `js/bowler.js`). Before this, the ball left the hand at 0.97 m, most types never bounced, and the bouncer passed the bat almost 6 m up. Bowled balls use `PITCH_REST` / `PITCH_FRICTION` until hit (`ball.bowled`).

Written but NOT called from `js/main.js`, never run in the browser, no new tests:
- `js/bowlerControl.js`: hold to run in, drag to aim, let go on time. `aim`, `targetOnPitch`, `planDelivery`, `PACES`, `WIDE_LINE`.
- `js/aiBatter.js`: `decideSwing` also takes line, repeats, pace change and pressure. Its numbers are first guesses; balance has not been measured.
- `js/match.js`: tied result, balls to spare. `js/state.js`: `innings`, `isBowling()`, `startBowlingInnings()`.
- `js/camera.js`: `CameraMode.BOWL`, which reads `State.bowlerZ` (nothing sets it yet). `js/bowler.js`: `runupTime`, `holdBall`. `js/input.js`: `enabled` (turn off while bowling).
- `js/physics.js`: `hitsStumps()`. `main.js` still uses a 0.2 m window at the stumps, which a quick ball can skip in one frame.

Left for bowling:
1. Bowling input, target marker, closing ring, pace buttons; a batter figure (only a bat is drawn now); hide the sight screen, which blocks the bowling camera.
2. Run `decideSwing` through `batter.commitSwing`; wides; crowd sounds and messages from the bowler's side.
3. Two innings: bat 12 balls with no target, break screen, defend the total, result screen. Then make `gameMode: 'match'` the default (still `'chase'`).
4. Tests for the above, balance the computer batter, check on a phone-sized screen and a real phone.

## The whole plan, in order
Details and acceptance checks for each are in `docs/CODEX_PROMPT.md`.
1. **A dependable game.** Fix the known problems listed there: settings can't be opened, saved mute stops loading, no way to resume after leaving the app, practice results fail, repeated deliveries, slow motion on slow phones, balls passing through the stumps, zoom that never resets, silent umpire and footsteps. Run everything on one fixed-step clock.
2. **A real batter.** The most important milestone; see below.
3. **A fair, varied contest.** Swing and spin, a sensible field, difficulty tuned with simulated players.
4. **Bowling and the full match.** Connect the work above.
5. **Match-day look and layout.** Three phone sizes, 44 px touch targets.
6. **Reasons to come back.** Short chases with stars, a daily chase, saved progress.
7. **Ready to release.** three.js stored in the repo, offline play, tidy code and documents.

### Batting plan
Why it feels robotic: the view hardly moves during a shot, the bat is held by two floating balls, every shot has the same finish, there is no footwork, perfect flicks nearly always go for six, and the player watches a ring instead of the bowler.

- **Body:** replace `batPose` with one pure function for the whole visible pose: head, hands, bat, elbows, feet and weight. Draw sleeves, gloves, pad, shoe and a shaped bat. Never cover the ball before the last 0.15 s.
- **Rhythm:** settle and tap the bat, go still in the run-up, step back and across at the gather, finish the backlift in flight, answer the swipe in the next frame, keep the head down through contact, then watch the ball for about 0.6 s before the chase camera.
- **Shots:** block, drive, cut, pull, sweep and loft each get their own feet, head movement, bat path and finish, mirrored for left-handers.
- **Results:** timing, power and whether the shot suits the ball decide the outcome. A perfect flick is a six about half the time when it suits the ball. Placed ground shots make fours. Mistimed big hits are catching chances. Tell the player why in a few words.
- **Senses:** different sounds for perfect, thick, toe and edge; stumps that fly; a small camera kick; vibration. The ring fades as the player learns, with an Auto / Always / Off setting.
- **Keep:** the bat arrives 0.12 s after the swipe commits, the timing windows (55 / 110 / 180 ms), and the ball on screen from hand to bat.

Ask the owner to try this milestone on a phone.

## Pitfalls
- The canvas needs its CSS size set, or it overflows on high-DPI phones and nothing can be seen. Keep it.
- Keep the message shown when three.js fails to load.
- An interrupted swipe must cancel without swinging.
- The old 2D game was deleted on purpose. Do not bring it back.
- Add files by name, never `git add -A`: `dbg*`, `*.png` and `test*.js` scratch files must stay out.
- No secrets, keys or personal details in this repo. It is public.
- `README.md`, `docs/CRICFUN_UX_PLAN.md`, `docs/CONTRIBUTOR_PLAN.md` and `.hermes/plans/` are history. Parts are out of date, including old paths and links.

## Memory
Append dated decisions and lessons below.

- 2026-12-26: Batting fixes went live from `main` (`680c8c9`). Bowling started on `feat/bowling`; the owner has not approved releasing it.

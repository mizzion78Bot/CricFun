# CricFun finish plan

## Current checkpoint — accepted as follow-on baseline

- Local implementation is connected through a complete bat-then-bowl match, quick/practice/challenge/daily modes, saved progress, and offline play. Nothing has been pushed, merged or published.
- **Final checks: 129 unit tests, 45 browser tests, lint and diff whitespace checks passed.** `npm ci` also passed; the reinstalled suite passed before the final RNG-only audit change.
- The owner rejected the first phone build as robotic, then reviewed the broader revision and replied “better” when asked whether it was acceptable as the follow-on baseline. Finish CricFun is accepted as that baseline; proceed with the real-cricket brief. This is not permission to push, merge or publish.
- Untested: real-phone frame rate, comfort of the revised motion, hardware haptics and phone offline installation. Chromium touch emulation, real rendered screen/shot reviews and offline full-match tests are complete.
- Last measured models: beginner 179/500 wins (35.8%), good 412/500 (82.4%), average total 20 defended 291/500 (58.2%, 27 ties). Treat these as tuning models, not observed human results.


## Baseline / Step 0
- Clone: `CricFun/` in the current chat workspace (absolute path reported in chat).
- Started from clean `feat/bowling`, `76d5a64`; inspected status, graph, branches, instructions and diff.
- Fetched origin: `origin/main` (`680c8c9`) is already an ancestor. Created local `feat/finish-game`; no main merge needed.
- `npm ci`: passed, 2 development packages, zero vulnerabilities.
- `npx playwright install chromium`: passed.
- Default shell Node 20.20.2 failed to expand the test glob; use installed Node 22.23.2 (`export PATH=~/.nvm/versions/node/v22.23.2/bin:$PATH`).
- Node 22 `npm test`: **80 passed, 0 failed**. **24 browser tests passed, 0 failed** (78.6 s).
- Never push, merge to main or publish without the owner's approval. Other projects are outside scope.

## Milestones
1. Dependable game — implemented; full checks passed (84 unit, 29 browser). Real phone check pending. Completed: reproduce defects; unified fixed clock, pause/settings/practice, swept stumps, seeds, replay/zoom/visual effects; phone browser regressions.
2. Real batter — REOPENED: owner tried the phone build and found the entire UX robotic. Completed: whole-body pure pose, six shots, visual contact, head/feet rhythm, contact balance, sounds/guidance; strips and owner phone feedback.
3. Fair contest — mechanics implemented and checked; balance targets remain open. Completed: delivery checks, swing/spin, fielding, 500-match balance simulations.
4. Bowling/full match — connected and full browser checks passed; AI balance still open. Completed: connect existing bowling/AI/match logic; win/loss/tie and replay/pause/second-match tests.
5. Match-day layout — implemented, reviewed at all three sizes; real phone remains untested. Completed: consistent figures, visible ball, all screens at 360×640, 390×844, 844×390.
6. Return play — implemented and full checks passed. Completed: 20 chases, daily, stats, robust saves and tests.
7. Release readiness — implemented; final owner UX/real-phone performance review pending. Completed: local licensed three.js, offline cache, module split, lint, docs, performance settings.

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


## Batter milestone validation
- Whole-body `batPose` drives head/camera, hands, elbows, bat, feet and weight; shared observer figure, shaped gloves, sleeves, pads and bat details.
- Six distinct finishes and mirrored left-handed drive reviewed in eight-frame rendered strips in `docs/shots/`. Continuous phone motion still needs owner feedback.
- 14 pose tests cover both hands, blade-middle error under 3 cm, head continuity and two-bone solver; existing 120 ms and timing windows retained.
- Contact now uses shot suitability and a seeded roll, with edge direction/reasons. 7,200 seeded shot samples print timing/power/boundaries. A separate 200-roll check gives full-toss perfect lofts 103 sixes (51.5%); yorkers 0 (0%). Grounded shots can reach fours.
- Auto timing help lasts six lifetime balls and fades after successes, reappearing after two misses; Always/Off settings are supported. Existing ring browser checks explicitly choose Always to continue validating ring geometry after this planned rule change.
- 0.6 s batter-view hold, 0.06 s perfect freeze, <1.5 cm kick (disabled with Reduce Motion), short trail, bounce dust/shadow, bat taps and distinct contact sounds.
- Full checks: **102 unit tests, 29 browser tests passed**. No real-phone performance measurement yet.
- Local phone URL given to owner: `http://<LAN-IP>:8765`; requested batter feel, reason clarity and motion comfort feedback asynchronously, continuing with contest/match work.


## Contest milestone
- Pure delivery prediction checks reach/wides, swing curves during flight, spin turns at the first bounce. All 10 built-in deliveries are tested from an above-head release.
- Replaced ring with a named ten-person field including keeper, visible gaps, two chasers, ground pickup/throw and catches. Pure field movement/catch/run logic shared with a headless simulation.
- Modest bounded timing help after misses; difficulty rises within the innings. Between-match progression will connect to saved wins in milestone 6.
- Full mechanics checks: **113 unit tests and 29 phone-browser tests passed**. New contest model adds 500 matches each: beginner (110 ms Gaussian error) **303/500, 60.6%**; good (50 ms) **445/500, 89.0%**. Same mixed ground/loft strategy, moderate ground power; model ignores psychological effects. These exceed targets (~33% / ~75%); tuning is still open, not claimed complete.


## Two-innings milestone
- Full match is default: bat up to 12 balls / 3 wickets without a target, innings-break screen, then defend runs + 1 while bowling up to 12 legal balls / 3 wickets. Quick 24-off-12 chase remains separate.
- Connected hold/run-up, drag target, timed release and three paces; computer decisions feed the same Batter/pose/flight/fielding code. Bowling camera hides sight screen and player batting input. Score/result/restart handle both innings.
- Browser exposed and fixed one integration error: passing an RNG result instead of the RNG function to `planDelivery` stalled a held run-up. Natural-play regression now completes both innings and restarts.
- Browser includes controlled legal scoring outcomes for win/loss/tie accounting and a natural touch-driven two-innings match; controlled result cases isolate accounting from random fielding, not substitutes for natural play.
- Full checks: **117 unit tests, 34 browser tests passed**, zero failures. Inspected real rendered bowling ready/gather/flight screenshots; bottom messages overlap controls and will be fixed in layout milestone.
- Removed free runs for blocks/pickups too close to run. Latest 500-match batting rates: **37.2% / 82.2%**. Latest 500-innings defence model: **327/500 defended (65.4%), 25 ties**, total 20, release error 80 ms. AI tuning remains above the desired ~50% defence target.


## Match-day layout milestone
- Bright sky, dark blue sight screen, pale ball with contrasting seam, both sets of stumps and corrected popping crease. Green/orange kits, consistent fielder figures, umpire legs, crowd motion/reactions.
- View button moved to settings. Settings available from menu/play, safe-area spacing, 44 px controls, accessible labelled switches and smaller messages above bowling controls.
- Reviewed nine real rendered screens at **360×640, 390×844, 844×390**; contact sheets in `docs/review/`. Added automated bounds/touch-size checks at all three sizes. Final screenshots will be refreshed after progress/offline work.
- Full checks passed: **121 unit tests** (including the prepared pure progress foundation), **37 browser tests**. No real phone test or performance measurement yet.

- Progress foundation: 20 escalating chases, stars/unlocking, UTC daily seed/share text, validated saves/stats; 4 pure tests passed.


## Return-play milestone
- Connected 20 short chases/stars/locks, same-date UTC daily, copyable text result, next goal/one-tap next chase, career wins/streaks/fours/sixes/longest carry/best total. Full-match best scores can exceed 29.
- Saved settings remain compatible; progress validates damaged JSON/fields, storage helpers tolerate failures. Saved wins now feed gentle between-match difficulty.
- Fixed practice entered after bowling: restore batting input, sight screen, camera/body kit and hide bowling controls.
- The new practice-after-bowling browser case exposed a harness assumption that balls always incremented the match counter. Practice uses its own counter; `playBall` now observes both counters, preserving all hit/phase/error assertions. Initial failed run was stopped, harness corrected, focused checks and full suite re-run.
- Full checks: **121 unit tests, 40 browser tests passed**. Latest balance: beginner **179/500 (35.8%)**, good **412/500 (82.4%)**. Defence uses the same release accuracy grades and shared 24-run AI reference: **291/500 defended (58.2%), 27 ties** for total 20 / 80 ms release spread. These are models, not observed human win rates; good-player/defence figures are still somewhat generous.


## Owner phone feedback and revised priority
- Owner tried the LAN phone build and described the UX as very robotic; confirmed this applies to all of it (swing/body, camera, controls, pacing/screens). Batting/UX is **not accepted**, regardless of passing mechanical tests.
- Release readiness checkpoint: local licensed three.js, offline worker/manifest, scene/screens/loop extraction, pure innings/practice rules, lint and adaptive rendering are implemented. **124 unit tests and lint passed**; focused phone checks for offline full match, 3D failure, mode switching, left-handed wide/replay, and pause in both innings passed (5 tests). Full final suite/docs/screenshots remain.
- Priority returns to a whole play-loop UX pass: match-first menu, quiet in-play guidance, anticipatory body rhythm, accelerating contact/looser recovery, pitch-linked bowling cue, fuller result/innings presentation and less synthetic sounds. Re-test and ask the owner to judge the revised build; do not claim feel is finished without that review.


## Revised UX checkpoint after phone feedback
- Replaced the menu/HUD/settings/results styling with a match-first layout, clearer score/wickets/balls-left/target, quieter contextual messages, and warm restrained contrast. Practice now shows ten-ball progress instead of the match scoreboard. Mode changes explicitly start the chosen game.
- Moved the eye closer to the crease and kept delivery tracking in portrait/landscape; softer breath/roll, head held down through contact, no tension zoom, 0.7 s batter-view hold then a gentler chase blend.
- Rebuilt the continuous swing with curved hand paths, lagging blade, acceleration through contact and slower recovery. Preparation starts at the bowler's gather. Changed sleeves to rounded forms entering from below the frame, attached the bevelled blade to the grip and added grip ridges. Removed visibility popping and central grille clutter.
- Bowling ring follows the pitch target. Bat contact/wind/footstep sounds rebuilt; footsteps follow the bowler's actual stride. Crowd/feedback/haptics distinguish the player's bowling from the computer batting. Ball-to-ball wait plus preparation is about 2 s; tap still skips it.
- Stumps and bails now have continuous pure debris motion tied to the paused game clock, rather than a static knocked-over pose.
- Refreshed and inspected all seven eight-frame shot strips, the actual touch-driven first-person sequence, and three-size screen contact sheets.
- **127 unit tests, 44 browser tests, lint and clean dependency installation passed.** Reinstalled unit suite also passed. Offline full two-innings match and 3D failure message passed. Real phone comfort/frame rate/haptics and acceptance of the revised UX remain unverified.
- Owner was given a cache-busting LAN link for the revision. No second phone judgement has arrived yet. Do not equate these tests with acceptance or publish.
- Final fairness audit completed below: daily courses now stay identical across inputs and saved difficulty, beyond merely sharing the initial date seed.


## Final daily fairness audit
- Separated delivery, contact/result and visual random streams. Hits no longer consume the next ball's random draw. Reset previous-bouncer memory at match start.
- Daily and authored challenge courses use a fixed ball-number difficulty schedule; saved wins, required rate and prior scoring cannot alter their delivery course. Normal matches/chases retain gentle adaptation.
- Unreachable deliveries remain wides even if a swing was committed; no legal ball is consumed.
- Added pure 12-draw stream independence and tier checks plus a phone-browser regression comparing delivery type/pace/line/length across different saved experience and different touch input. Focused daily check passed, then full **129-unit / 45-browser** suites and lint passed, zero skipped tests.
- Service-worker cache advanced to v5 with CSS and all runtime modules. README/AGENTS and historical-plan notices reflect the current implementation and the open owner UX review.

## Next owner action
Try the refreshed LAN build (`?build=ux2`) and say whether the whole delivery loop feels natural; identify any remaining robotic or uncomfortable moments. Keep all publication decisions pending until that review. If accepted, request permission before pushing, merging to main or updating the live site.

## Baseline accepted for the follow-on
The owner replied “better” to the revised-build baseline question. Continue from this finished local implementation on `feat/real-cricket`; keep the measured balance and unmeasured real-phone performance limits visible. No release approval was given.

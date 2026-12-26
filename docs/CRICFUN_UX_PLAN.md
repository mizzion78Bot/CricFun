> Historical plan. For current scope and status, read `docs/CODEX_PROMPT.md`, `docs/FINISH_PLAN.md` and the current code. This file grants no push, merge or publishing permission.

# CricFun 3D: "Through the Helmet" plan

Status: PLAN ONLY. Nothing here is implemented. Read `AGENTS.md` first.
You may correct this plan: log each change and its reason in section 13.

## 1. Goal
The player IS the batter: sees through the helmet grille, watches the bowler run in,
picks up the ball, plays the shot, follows through, turns to watch it race to the rope.
Priority order: (1) can see the ball, (2) timing feels fair, (3) contact feels great,
(4) the chase is exciting, (5) visual polish.

Target: portrait phone, one thumb, 60 fps (30 minimum), playable in 10 seconds with no manual.

## 2. Current state (commit 008895b)
- `cricfun3d.html`: single file, three.js 0.161.0 from jsDelivr, WebAudio. `index.html`: 2D version, DO NOT modify.
- Camera is third-person, behind the batter. Figures are capsules. No run-up, arm action or follow camera worth the name.
- Verified: loads, fits a 393x670 DPR3 viewport, timed hit scores, no page errors (Chromium only, not the owner's real phone).

## 3. Defects found by reading the code (reproduce each with a failing test before fixing)
1. Batter at z=+1.15 is BEHIND the stumps (z=0). He belongs at the popping crease, about z=-1.0.
2. Batter at x=+0.3 is on the off side. +X is off side for a right-hander, so he should be at x about -0.3.
3. Timing bar gold zone is at 80-86% but contact is `CONTACT_T=0.90`. The UI teaches the player to swing early.
4. `boundary(b.py > 0.25)` awards SIX by height at the rope, even if the ball bounced. Track `bouncedSinceHit`.
5. Catches ignore whether the ball already bounced.
6. Hit-stop scales `frame()` dt, but `updateHit` computes its own dt, so the ball never freezes.
7. Stumps are only reset in `startGame`, so they stay broken after a wicket.
8. A tap with no drag uses random shot direction. It must be deterministic (straight, along the ground).
9. Delivery timers use `performance.now()` and `setTimeout` with no pause or cancel: backgrounding the tab or restarting can misfire.
10. `aimBar` is drawn from the ball's position and covers the view; remove it in first person.

## 4. The experience, one ball (about 6-9 s)
| Beat | Time | Player sees | Hears | Feels / UI |
|---|---|---|---|---|
| Guard | 0.8 s | Grille edges, gloves and bat bottom-right, bowler at mark, field | crowd murmur | "Ball 3, need 12" |
| Run-up | 1.8 s | Bowler grows, arm cocks; view breathes slightly; bat taps twice | footsteps quickening, crowd rising | nothing covers the pitch |
| Release | 0.15 s | Arm comes over; ball leaves the hand (highlight it for 80 ms) | brief hush | |
| Flight | 0.6-1.2 s | Head tracks ball; seam visible; shadow on pitch; bounce puff | pitch thud | thumb swipes |
| Downswing | 0.12 s | Bat sweeps into view from backlift | whoosh | |
| Contact | 0.06 s freeze | Ball on the blade, small kick | crack: sweet / thick / edge are distinct | vibrate 20 ms where supported |
| Follow-through | 0.4 s | Bat finishes high over the shoulder or checked along ground; head turns with ball | crowd swells | EARLY / LATE / SWEET SPOT |
| Chase | 1-4 s | Camera leaves the head and follows the ball; fielder sprints and dives; rope approaches | roar builds with closeness | distance-to-rope readout |
| Result | 1.2 s | SIX / FOUR / CAUGHT / BOWLED / runs; umpire signal | cheer or groan | score ticks up |
| Reset | 0.5 s | Back to guard | | tap to skip from Chase onward |

## 5. Camera and view
World: +X off side, -Z toward bowler, stumps at z=0.
- Batter eye: (-0.28, 1.62, -1.0); crouch bob of 2 cm. Look at the bowler's hand, then ball.
- Vertical FOV 62 portrait, 50 landscape. A realistic ball is a few pixels at 20 m: render it at 2.2x radius far away, easing to 1.2x near contact. Physics radius unchanged.
- Head tracking: critically damped, frame-rate independent `k = 1 - exp(-dt*12)`. Clamp pitch and yaw so the pitch never leaves frame before contact. Never roll.
- Helmet: DOM/SVG overlay, peak at top, 2-3 thin dark grille bars in the LOWER third only, about 45% opacity, `pointer-events:none`. It must never cross the ball's path from release to contact (test this by projecting the ball each frame). Settings: helmet on/off.
- Body: only gloves, forearms, bat, and pads when looking down. The full batter model is hidden in first person and shown in replays.
- Chase camera: after 250 ms follow-through, blend over 350 ms to a camera 6 m behind and 4 m above the ball, never below 1.5 m, always with horizon. Near the rope drop to a low side view.
- Accessibility: "Reduce motion" (also honour `prefers-reduced-motion`): no shake, bob or head turn; cut instead of fly. Offer "Classic view" (current third-person) as a toggle.

## 6. Batting control
- One gesture: swipe. Direction of swipe = where the ball goes (up = straight back past the bowler, right = off side, left = leg side, down-diagonals = behind square).
- Fast/long swipe = lofted attack; short swipe = grounded; tap = defensive block.
- Swing COMMITS when the thumb has moved 40 px (do not wait for release). Sample direction over the next 60 ms. Bat reaches the ball 120 ms after commit. Timing error = (commit + 120 ms) - ideal contact time.
- Use `event.timeStamp`, not frame time. Keep pointer capture and cancel handling.
- One swing per ball. Keyboard: arrows choose direction, Space swings.
- Timing windows (start values, tune by playtest): sweet +-55 ms, good +-110, poor +-180, beyond = miss. First 6 balls multiply by 1.5. Scale down gently with pace.
- Where it meets the bat depends on ball line/height versus chosen shot, plus timing. Bad match (cross-bat to a yorker) raises edge chance. Seed all randomness.
- Early pulls toward leg, late opens to off. Edges go behind with a distinct sound.
- Teaching aid: a shrinking ring on the ball for balls 1-6 only, then off. Replace the current timing bar.

## 7. Bowler and deliveries
- States: `mark -> runup -> gather -> release -> followthrough`. Release point must equal the hand bone position, so the ball never appears from nowhere.
- Jointed low-poly figure (hips, torso, two-segment arms and legs) posed by keyframes in code. Spinners get a short walk-in.
- Readable cues: seam tilt (swing), wrist position (spin), slower ball has visibly slower seam rotation.
- Order: balls 1-3 slow full tosses / half volleys, 4-6 stock pace, then mix swing, spin, then yorker and bouncer. Never two bouncers in a row.
- Ball path must be continuous through the bounce and on past the batter into the keeper's gloves on a miss. Bowled = ball path intersects stump volume.

## 8. Follow-through, contact, the chase
- Bat animation: stance -> backlift (starts at release, automatic) -> downswing -> contact -> follow-through, chosen by shot (drive, cut, pull, sweep, block, loft). Bat face must be at the ball on the contact frame (assert distance < 8 cm on a sweet hit).
- Sweet hit: 60 ms freeze, small FOV punch, crack, short seam-red trail. Poor hit: dull thud, no freeze.
- Decide the outcome at contact by simulating the flight and fielder reach with the same fixed step (1/120 s); animation then plays that result, so what is shown always matches the score.
- Drama only where earned: close to the rope or a catch chance, slow to 0.35x for at most 1 s; fielder dives; crowd holds breath then erupts. SIX = landed beyond rope without bouncing: ball into crowd, umpire both arms up. FOUR = bounced then crossed: rope flash, arm sweep.
- Running between wickets stays automatic.
- Optional "Replay" button after SIX/wicket (side-on, full batter visible). Never forced.

## 9. World, sound, game loop
- Stadium: low stands with instanced crowd colours, sight screen behind bowler (dark/white so the ball contrasts), advertising boards inside the rope, floodlights, soft sky. No real brands or player likenesses.
- Pitch texture with wear, true crease and stump dimensions (stumps 0.711 m high, 0.229 m wide).
- Audio: all synthesised; layers for ambience, footsteps, bounce, bat (3 types), stumps, roar, groan. Unlock on PLAY. Mute button, persisted.
- Modes: first ship "Chase 24 off 12, 3 wickets" with win/lose screen and one-tap Play Again. Later: endless, daily seed.
- Rewards: boundary streak, best score, shot wagon wheel on end screen.
- UI: score and target top corners, safe-area insets, `100dvh`, pause on `visibilitychange`, nothing over the flight corridor. Targets at least 48 px.

## 10. Technical shape
- Keep static hosting, no build step. Split into `cricfun3d.html` + `js/{main,state,physics,input,camera,batter,bowler,field,effects,audio,ui}.js` ES modules once tests exist (needs a local server: `python3 -m http.server 8765`, not `file://`).
- One state machine: `menu, guard, runup, flight, contact, chase, result, over, paused`. One game clock drives everything; no gameplay `setTimeout`.
- `physics.js` is pure (no DOM/three) and unit-tested with `node --test`.
- Set canvas CSS width/height 100% (else it overflows on high-DPI phones). DPR cap 2; drop to 1.5 if slow.
- Budget: under 100 draw calls, under 60k triangles, no per-frame allocations in the loop, shadows only near the pitch.
- Debug: `?debug&seed=1&ball=yorker`; keep `window.__cricfun`.
- Keep the load-failure fallback; vendor three.js locally to remove the CDN risk.

## 11. Phases (each: failing test first, implement, verify, commit; push when the phase passes)
0. Test harness (move the checks into `tests/`, add `package.json`) and fix section 3 defects 3-9. Done when each has a red-then-green test.
1. Real geometry + first-person camera + grille + view toggle (fixes 1, 2, 10). Done when the ball is on screen every frame release-to-contact for all 8 delivery types at 360x640, 393x670, 430x930.
2. Swipe control, timing, teaching ring. Done when scripted input at -200..+200 ms gives the expected grades.
3. Bowler run-up and jointed release; batter backlift, shots, follow-through. Done when release and contact distance assertions pass.
4. Chase camera, fielding, boundary/catch rules, umpire. Done when seeded SIX, FOUR, caught, dot and bowled each play correctly.
5. Stadium, sound, haptics.
6. Target mode, onboarding, pause, settings, replay.
7. Performance and real-phone tuning.
STOP after phases 1 and 2 and ask the owner to play on his phone before going further.

## 12. Acceptance
- Unit tests and browser tests pass; zero console errors over 24 seeded balls.
- Screenshots of guard, release, mid-flight, contact, chase, result, visually inspected at all three sizes.
- A new player makes contact within the first 3 balls without instructions.
- Live GitHub Pages URL tested after deploy. Emulation is not a real phone: say which was tested. iPhone Safari is the key manual check.

## 13. Open questions / corrections
- Assumed: right-handed batter only, offline play, no accounts. Left-hander mode later.
- Is first person comfortable with swipe? Test with the owner at phase 2; Classic view is the fallback.
- Correction log:

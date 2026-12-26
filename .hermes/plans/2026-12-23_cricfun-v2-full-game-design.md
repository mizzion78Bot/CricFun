> Historical plan. For current scope and status, read `docs/CODEX_PROMPT.md`, `docs/FINISH_PLAN.md` and the current code. This file grants no push, merge or publishing permission.

# CricFun v2 — Full Game Design & Product Plan
### "Play cricket like Angry Birds plays physics" — batting AND bowling, one game, mobile-first, genuinely fun

> **For Hermes:** Use subagent-driven-development to implement phase-by-phase. Owner playtests are hard stops — do not skip them even if code "should" work.

---

## 0. Thinking process — how I got to this design

Before writing tasks, the product question: **why is Angry Birds fun, and what does that mean for a cricket game?**

Angry Birds works because of four things, not because of physics fidelity:
1. **One input, instantly readable** — drag-and-release, and you see the trajectory as you aim. No menus between you and the action.
2. **Every single attempt produces a story** — even a "bad" shot (bird falls short) is visually satisfying and tells you exactly what to change next time.
3. **Short loop, long tail** — a level is 10-30 seconds, but stars/retries create a reason to immediately go again.
4. **Asymmetric roles create variety without new mechanics** — different birds = different problems to solve with the same control scheme.

Mapping that to cricket, the current build gets (1) right (swipe-to-shot) but is missing (2), (3) fully, and is missing an entire axis of (4): **you can currently only bat.** Real cricket's appeal is adversarial — the bowler is trying to outwit you, and that tension only exists in a product sense if the player also gets to *be* the bowler sometimes and feel that same one-input, instantly-readable mastery curve from the other side.

**Core design decision: CricFun is a two-role, one-match game.** You bat an innings, then you bowl the opponent's reply, same device, same swipe-based control grammar reused for a different job (aim + release timing instead of shot + timing). This is the single biggest change in this plan and is the one that turns "a batting simulator" into "a cricket game."

Second decision, informed by the Angry-Birds lens: **cut anything that adds a menu/decision screen between the player and the next ball.** No loadouts, no shop, no pre-ball strategy screen for v2. Everything happens via swipe, in real time, during play.

---

## 1. Product verdict (carried over, unchanged)

Kill `index.html`. The 3D first-person game is the only CricFun, served at site root (`https://mizzion78bot.github.io/CricFun/`). Already decided in the prior plan — no change, just restated so this doc is self-contained.

---

## 2. The two roles — core loop design

### 2.1 Batting (exists, needs the "almost" + stakes layer from the prior plan — keep that work, it's still correct)

Swipe = shot direction + power. Timing window around release-to-contact decides quality. This is solid; carry forward unchanged from the previous plan's Phase B/C (BEATEN state, run-rate ramp, innings summary, commentary stingers).

### 2.2 Bowling — NEW, this is the headline addition

**The control grammar must feel like the sibling of batting, not a different game bolted on.**

- **Run-up + release, one continuous swipe-hold-release gesture:**
  - Tap and hold to start the run-up (camera follows bowler from behind, third-person — this is the one place first-person doesn't make sense, you ARE the bowler running toward the stumps).
  - Drag up-and-forward during the hold to set **line** (left/right sway of the drag) and **length** (how far up the drag travels = how early/late you release — short drag + early release = short ball, long drag + late release = full/yorker).
  - Release the finger at the moment of the delivery stride for the "release timing" minigame: a small moving marker on a release-point gauge (same visual grammar as the batting timing bar, re-skinned) — releasing in the sweet zone = ball does what you aimed; releasing early/late = the ball drifts off your intended line/length, which is realistic (bowlers do spray the ball) and gives a skill ceiling.
  - Post-release: a short "watch it happen" camera (bowler's eye view swooping to a 3rd-person rail cam following the ball to the bat) — this is the payoff beat, same job as watching an Angry Bird fly.
- **One bowling "shot type" selector, pre-over not pre-ball:** before each over, swipe-pick ONE pace band for the whole over (slow/medium/fast — matches the pace-band scope already decided in the prior plan). This avoids a per-ball decision screen (Angry-Birds rule: no menu between player and action) while still giving a strategic layer.
- **Outcome grammar mirrors batting's:** dot ball, runs conceded, play-and-miss ("beaten" — reuse the BEATEN state from the batting plan, same asset work pays double), wicket (bowled/caught — reuse existing boundary/catch physics, just from the other side of the contact event).

**Why this works as "Angry Birds for cricket":** aiming a delivery and watching it either nail the stumps or get carted for six IS the slingshot-and-watch-it-land loop. The release-timing gauge is the one skill mechanic, directly parallel to the batting timing window, so players transfer intuition between roles instead of learning two unrelated systems.

### 2.3 Match structure — how batting and bowling fit in one session

**v2 scope: single-innings chase, player bats first via chase mode (already built), then bowls the "opponent" second innings to defend the total.**

- Batting innings: existing chase-a-target mode becomes "set a total" mode — same mechanics, framed as "you bat 12 balls, see how many you can set."
- Bowling innings: player then bowls 12 balls at an AI batter who must chase the total the player just set. AI batter difficulty scales off how many runs the player scored batting (score 40+, AI batter is more aggressive and dangerous; score 15, AI batter is nervous and makes more mistakes) — this makes the two halves feel connected rather than being two separate mini-games glued together.
- End of match: single result screen — "You won by defending 32" / "AI chased you down with 2 balls to spare" — this is the actual win/lose moment the whole session has been building to, much stronger than "best score" alone.
- **Replay value:** same structure as Angry Birds' stars — "beat your score," but now ALSO "defend your score" — doubles the reasons to go again without doubling the content.

---

## 3. Fun-first design principles (apply to every future phase, not just this one)

1. **No screen is more than one swipe away from play.** Menus are for settings/mute only, never for pre-ball decisions.
2. **Every outcome has a visible, distinct payoff** — sound + camera reaction + score tick, no silent dot balls. A dot ball should still feel like something happened (good leave, solid defensive block, beaten outside off) not a null event.
3. **Failure teaches, it doesn't just penalize.** A miss-timed bowling release should visibly show the ball drifting from where you aimed, so the player can self-correct next ball — same principle as the batting coaching tip from the prior plan.
4. **Sessions are short by design (one innings each way, ~24 balls total ≈ 3-4 minutes)** so "one more go" is frictionless, not a 20-minute commitment.
5. **Difficulty is reactive, not selected.** No difficulty menu — the AI batter/bowler responds to how well the player is doing, same spirit as the run-rate ramp already planned for batting.

---

## 4. Scope cut / deferred (keeps this achievable)

Carried forward from the prior plan, plus new cuts specific to bowling:
- **Defer:** spin bowling, swing physics, seam-reading — v2 bowling is pace + line/length only, same as batting's bowler-variety scope.
- **Defer:** multiplayer/2-player-same-device head to head — v2 is single-player vs AI both ways; this is the natural v3 extension once both roles are proven fun solo.
- **Defer:** career mode, multiple matches, tournament structure — v2 is one match, two innings, done.
- **Cut entirely:** pre-ball field-placement/strategy screens — violates the "no menu between player and play" rule.

---

## 5. Roadmap — short-term and long-term

### SHORT-TERM (next 2-3 work sessions — ships a complete, fun, two-role game)

**Phase A — Consolidate to one game (from prior plan, unchanged, do first)**
- Remove `index.html`, repo scratch-file cleanup, `cricfun3d.html` becomes site root, onboarding pulled to balls 1-2.
- *Stop: owner plays the single URL.*

**Phase B — Batting "almost" + stakes layer (from prior plan, unchanged)**
- BEATEN outcome state, required-run-rate ramp, late-over tension state.
- *Stop: owner plays, tune numbers.*

**Phase C — Bowling mode, core loop only**
- New state machine branch: `bowl_runup -> bowl_release -> bowl_flight -> bowl_result`, mirroring the batting phases.
- Run-up hold + drag-for-line/length + release-timing gauge (reuse timing-window math from `js/batter.js`, generalized into a shared `timingGauge.js` used by both roles — this is a DRY win, not just convenience).
- AI batter: minimal decision model — swings based on delivery quality + a difficulty dial fed by the player's own batting score from the same session.
- Reuse BEATEN/boundary/catch physics from the batting side, triggered from the bowling delivery's perspective.
- *Stop: owner bowls an over on their phone. This is the single highest-risk new mechanic in the whole plan — budget a full tuning pass here.*

**Phase D — Match wrapper + result screen**
- Batting innings -> bowling innings -> single win/lose result screen with the defended/chased framing.
- Post-match summary merges both innings' stats (runs scored, wickets taken) into one shareable-feeling screen.
- *Stop: owner plays one full match start to finish, both roles, on their phone.*

### LONG-TERM (v3+, written down now so decisions aren't re-litigated later)

- Spin and swing bowling physics (both batting-read and bowling-execute sides).
- Two-player same-device mode (bat one half each) — becomes easy once both roles are independently solid.
- Daily seed / leaderboard, now that there's a real match score worth comparing.
- Career/tournament meta-structure across multiple matches.
- Commentary voice lines (real synthesis, not text stingers) once the core loop is validated as fun — don't spend production budget on flavor before the mechanic is proven.
- Left-handed batting/bowling mode.

---

## 6. Files likely to change (Phase C/D specifics; A/B unchanged from prior plan)

- New: `js/bowlerControl.js` (run-up/drag/release input, mirrors `js/input.js`), `js/timingGauge.js` (shared timing-window math extracted from `js/batter.js`), `js/aiBatter.js` (opponent decision model), `js/match.js` (two-innings wrapper, result screen state)
- Modify: `js/state.js` (new phases: `BOWL_RUNUP`, `BOWL_RELEASE`, `BOWL_FLIGHT`, `BOWL_RESULT`, `MATCH_RESULT`; match-level score for both innings), `js/camera.js` (bowler run-up third-person camera + ball-follow rail cam), `js/main.js` (wire new phases into render loop), `js/bowler.js` (becomes player-controllable, not just scripted AI)
- Tests first, per repo convention: `tests/timingGauge.test.js`, `tests/bowlerControl.test.js`, `tests/aiBatter.test.js`, `tests/match.test.js`

## 7. Validation

- `node --test tests/*.test.js` green before every commit, new tests before new code (TDD, matches existing repo discipline).
- Playwright screenshots at the three existing breakpoints for every new visual state (run-up camera, release gauge, bowling result).
- Real-phone test after every lettered phase — this is the actual acceptance bar, emulation only confirms it didn't crash.

## 8. Risks / open questions

- **Bowling control scheme is unproven** — hold+drag+release-timing is more complex than batting's single swipe. If the owner playtest in Phase C shows it's confusing, the fallback is to simplify release timing to a single tap-on-beat (like the existing batting commit mechanic) rather than a full gauge — flagged now so it's a known fallback, not a crisis.
- **AI batter needs to feel smart but beatable** — too weak and bowling has no tension, too strong and new players never defend a total. Budget real tuning time in Phase C, not just implementation time.
- **Session length doubles** (bat + bowl vs bat-only) — watch that total playtime per session doesn't exceed ~4-5 minutes or the "short loop, long tail" principle breaks down; if bowling an over runs long, consider shortening max overs from the current 12-ball match to something tighter for v2 only.

> Historical plan. For current scope and status, read `docs/CODEX_PROMPT.md`, `docs/FINISH_PLAN.md` and the current code. This file grants no push, merge or publishing permission.

# CricFun v2 — Product & Design Plan

> **For Hermes:** Use subagent-driven-development to implement this plan phase-by-phase. Do not skip the owner playtest checkpoints — they are hard stops.

**Goal:** Kill the 2D game, make the first-person 3D experience the one and only CricFun — and make it genuinely fun to pick up and replay, not just technically correct.

**Current state (audited Dec 23):** Phases 0-2 of the original UX plan are done and tested (37 passing unit tests), plus stadium dressing and a fixed chase camera, live at `https://mizzion78bot.github.io/CricFun/cricfun3d.html`. The 2D version (`index.html`, 1537 lines) is still the landing page and is not worth maintaining in parallel — it has no path to "great fun," it's a distraction, and every hour spent keeping it alive is an hour not spent on the real game.

---

## 1. Product verdict: cut the 2D version

**Decision: delete `index.html` as the product. Make `cricfun3d.html` the site root (`/`).**

Why this is the right call, not just the easy one:
- The 2D game is a top-down tap simulator. It cannot deliver "as close to real cricket as possible, maximum fun" — that's structurally a 3D/first-person problem (timing a ball coming at *you*, not abstractly at a sprite).
- Maintaining two games means every gameplay decision (timing windows, scoring, difficulty curve) has to be made twice or drifts out of sync. That's wasted effort for zero player benefit.
- Nobody picks the worse version when a better one exists on the same page. A "classic 2D mode" link is a tax on QA and a trap for new players who land on the worse experience first.
- The *only* legitimate reason to keep it would be as a fallback when WebGL/three.js fails to load. That job is already handled by the existing CDN-failure fallback inside `cricfun3d.html` — so 2D as a separate page is pure redundancy.

**What happens to it:** Archive, don't just delete blind.
- Tag current commit, then `git rm index.html` plus its unique asset dependencies (confirm nothing in `cricfun3d.html` references them first).
- Keep `angry-birds.html.bak`, `shot*.png`, `debug*.js`, `test_*.js`, `verify_logo.js` out of the repo permanently — these are scratch files per AGENTS.md and should never have been committed. Delete them in the same cleanup commit.
- Point GitHub Pages root (`/`) at what is currently `cricfun3d.html`. Live URL becomes `https://mizzion78bot.github.io/CricFun/` with no extra path.

---

## 2. What "great fun" actually requires (gap analysis against the current build)

The original plan (`docs/CRICFUN_UX_PLAN.md`) is a strong technical spec, but a technically-correct simulation is not automatically fun. Re-reviewing it as a product owner, three things are under-specified for "fun," and one scope item should be cut:

### 2a. Fun gaps to add (not in the current plan, or under-weighted)

1. **No "almost" feedback loop.** Real cricket's addictiveness comes from near-misses (play-and-miss, inside edge, dropped catch) that feel like *your* fault or *bad luck* in equal measure. Section 6 of the existing plan has timing windows but nothing about variable outcomes on marginal timing. Add: a "beaten" state (ball beats the bat entirely, visible edge-of-grille whiff) with its own sound/haptic, distinct from a miss-timed shot.
2. **No session arc / stakes escalation.** "Chase 24 off 12, 3 wickets" (section 9) is a fine first target but is static — it doesn't ratchet. Add an explicit **difficulty/stakes ramp**: required run rate visibly climbing ball-by-ball, bowler selecting more dangerous deliveries as the required rate rises, a last-ball "do-or-die" state with distinct music/camera (closer, more urgent).
3. **No positive reinforcement for skill growth.** There's a "best score" mentioned once in section 9 but no visible skill ladder. Add: post-innings summary screen with strike rate, boundary %, dismissal type, and one concrete tip ("You're playing fast bowling too early — wait for the seam to stop spinning before committing").
4. **Onboarding is listed (section 11, phase 6) but comes dead last.** For a brand-new player, the first 10 seconds decide whether they stay. Pull a *minimal* onboarding (ball 1-2 are slow half-volleys with the teaching ring, one-line caption "Swipe where you want to hit it") into Phase 1 scope, not Phase 6. Full settings/pause/replay menu can stay later.
5. **No audio personality.** Section 9 says "all synthesised," which risks sounding sterile. Add a commentary stub: 4-6 short synthesised voice-like stingers or textual commentary burst on SIX/FOUR/WICKET ("THAT'S OUT OF HERE!") — cheap to build, disproportionately raises perceived production value.

### 2b. Scope to cut or defer (the plan over-promises for a one-person weekend-scale project)

- **Spin bowling variety, yorkers, bouncers, seam-reading cues (section 7)** — keep exactly ONE axis of bowler variety for v2 (pace changes: slow / medium / fast), defer swing/spin/seam-reading mechanics to v3. Realistic-looking bowling variety without matching physics depth is a liability (players will feel cheated by deliveries that "look" the same as ones that behave differently).
- **Daily seed / endless mode (section 9)** — defer entirely. A good single chase mode, replayed, beats two shallow modes.
- **Left-hander mode, accounts (section 13)** — explicitly out of scope, no change.
- **Full replay camera system (section 8)** — keep the one-tap "Replay" on SIX/wicket only (side-on static shot), don't build a free camera.

---

## 3. Revised phase plan (supersedes section 11 of the original UX doc)

Each phase: failing test first where testable, implement, screenshot-verify at 3 breakpoints, commit, push. **Hard stop after Phase A and Phase B** — owner plays on a real phone before continuing.

### Phase A — Make it the only game (half a day)
- Remove `index.html` from the live site; `cricfun3d.html` becomes site root.
- Repo cleanup: delete committed scratch files (`debug*.js`, `shot*.png`, `test_*.js`, `verify_logo.js`, `angry-birds.html.bak`).
- Pull minimal onboarding forward: balls 1-2 forced slow half-volleys + one-line caption overlay, teaching ring stays on through ball 6 as already built.
- Update `AGENTS.md` to reflect single-game repo and new root URL.
- **Stop. Owner plays the single consolidated URL on their phone.**

### Phase B — The "almost" layer + stakes ramp
- Add `BEATEN` outcome state to the state machine (distinct from `MISS`/dot ball): ball passes the bat with no contact despite a swing inside the grille's field of view. Own sound, own brief camera reaction (head snaps to follow the ball into the keeper's gloves).
- Required-run-rate HUD element that recalculates and visibly pulses when it rises past prior thresholds (e.g. crosses 6, 9, 12 RPO).
- Bowler delivery selection weights shift toward "riskier" deliveries (for v2: faster pace, fuller/shorter length) as required rate climbs — implemented as a simple weighted table, not new physics.
- Last-two-balls state: camera FOV tightens slightly, crowd audio layer intensifies, HUD shows "NEED X OFF Y" in large text.
- **Stop. Owner plays again — this is the point where "fun" either lands or doesn't; be ready to tune numbers, not rebuild systems.**

### Phase C — Skill feedback & audio personality
- End-of-innings summary screen: runs, balls faced, strike rate, boundary count, dismissal type (or "not out"), one scripted coaching tip chosen from a small rule table based on what happened most (e.g. mostly LATE timing -> "watch the seam longer before committing").
- Commentary stingers: 5-8 short audio/text bursts tied to SIX/FOUR/WICKET/BEATEN, randomly chosen from a small pool so it doesn't repeat identically every time.
- Mute/settings/pause already partially covered by original section 9 — finish those here (persisted mute, `visibilitychange` pause).

### Phase D — Bowler variety (v2-scoped) + polish
- Exactly 3 pace bands (slow/medium/fast) with visibly different run-up length and arm speed; full/short length variation layered on top. No spin, no swing physics yet.
- Real-phone performance pass: confirm 30fps minimum on a mid-range Android and an iPhone Safari, trim draw calls/triangle budget per original section 10 if needed.
- Final QA: 24 seeded balls, zero console errors, screenshots at 360x640 / 393x670 / 430x930.

### Deferred to v3 (write down, don't build yet)
Spin/swing mechanics, daily seed/endless mode, free replay camera, left-hander mode, accounts/leaderboard.

---

## 4. Files likely to change

- Delete: `index.html`, `debug.js`, `debug2.js`, `debug3.js`, `test_cricfun.js`, `test_ls.js`, `verify_logo.js`, `angry-birds.html.bak`, `shot1-start.png` … `shot6-score.png`
- Modify: `cricfun3d.html` (becomes root-served entry), `js/main.js`, `js/state.js` (new `BEATEN` state, required-rate tracking, innings summary), `js/bowler.js` (pace-band weighting), `js/audio.js` (commentary stingers), `AGENTS.md`
- New: `js/commentary.js` (stinger pool + trigger logic), `tests/state.beaten.test.js`, `tests/bowler.paceweighting.test.js`

## 5. Validation

- `node --test tests/*.test.js` — must stay green, add tests for every new state transition before implementing it (TDD, per repo convention already in place).
- Playwright screenshot pass at the 3 breakpoints already used (`tests/` has Playwright available).
- Live Pages URL manual phone test after every phase — this is the real acceptance bar per AGENTS.md, not emulation.

## 6. Risks / open questions

- Removing `index.html` from Pages root changes the canonical URL — any existing links/bookmarks to `/` break silently (acceptable, low-traffic hobby project) and any to `/cricfun3d.html` should 301 or at minimum keep working (GitHub Pages doesn't do redirects natively; simplest fix is to rename `cricfun3d.html` to `index.html` after deleting the old one, so both old and new bookmarks land in the same place).
- Required-run-rate ramp and "BEATEN" state are subjective fun levers — expect at least one tuning pass after owner playtest, budget for it rather than treating Phase B as one-and-done.
- Commentary stingers need real synthesised samples or short WebAudio-generated blips with lyrics as text overlay — don't scope real voice synthesis, that's a cost/complexity trap for a hobby project.

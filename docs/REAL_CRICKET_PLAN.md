# Real cricket — one implementation plan

## Starting point
- Owner accepted the revised Finish CricFun baseline (“better”). Recorded on `feat/finish-game` at `d6f5da0`; new local branch `feat/real-cricket` starts there.
- Working tree was clean. Read AGENTS, original finish brief and finish log, graph and all branches. No merge/push/publication approval.
- Canonical follow-on brief: `docs/REAL_CRICKET_PROMPT.md` (owner's supplied text). Optional screen sketch was not supplied; text is sufficient.
- Baseline checks passed: npm ci (zero vulnerabilities), 129 unit tests, 45 browser tests, lint (Node 22.23.2).

## Reconcile current implementation with this brief
| Topic | Existing foundation | Single chosen plan |
|---|---|---|
| Choosing a batter | Individual legacy saved switches | One validated/migrated profile, first-run preview, deferred next-ball changes |
| Left-handers | Pose/camera/shot mirror | Central side helper; intended line/field/guard mirror; physical arm/movement stay fixed |
| Helmet | Cosmetic DOM rim, avatar helmet | Separate headgear/view/profile; camera-lit equipment, equal results, sound/evade difference |
| Shots | Six tested motions, fixed contact timing | Preserve core; add length-aware variants, leave/evade, guard, LBW/keeper decisions, real-pace practice |
| Running | Automatic distance/time award | Shared pure running/throw race; automatic safe choice, optional one-thumb call and run-outs |
| Atmosphere | Basic reactions and result cards | Skippable walk-in/off/over cards, non-striker/keeper/umpire reactions, run map and one tip |
| Balance | 500-match models and independent RNG streams | Hand parity, shot-plan/running simulations, same public timing windows; report actual rates |

## Milestones
1. Saved batter profile and choose screen — done and published. Keep hand/headgear/view/button side/running independent; queue during play.
2. True left-hander — pending. Central relative-side model, right-arm release preserved, mirrored intent/field/keeper, CPU left-hander and round-wicket variation.
3. Helmet/cap experience — pending. Camera-attached 3D shapes, visibility proofs, audio/evade differences with identical results.
4. Cricket decisions — pending. Guard/field view, bowler plans/clues, leave and length-aware existing motions, correct LBW and keeper, real-pace practice.
5. Running — pending. Non-striker, safe auto/manual second-run choice, races/throws/run-outs shared with computer.
6. Atmosphere — pending. Bounded skippable scenes, pressure and reactions, partnership/over and match run map.
7. Balance/phone — pending. Full checks and simulations, refreshed help/docs/offline; owner must try both requested combinations and feedback must be acted on.

## Decisions / limits
- Extend existing pose, timing, fixed clock, match, progress and test harness. No runtime packages or external art/sound; no commentary.
- Every choice has an automatic default. Button placement is independent of batting hand.
- Profile selection is like adjusting the seat before driving: keep the saved choice together and apply changes at the next safe stop (next ball).
- Existing daily delivery/result/visual RNG separation stays intact.
- Phone-sized Chromium is not hardware performance/comfort testing. Final owner phone trial is required.
- No online play/accounts/real teams/career/long formats/weather/decision reviews/commentary/fielder control in scope.

## Profile milestone working validation
- Pure profile validation/migration/next-ball queue has 3 unit tests passing. Focused phone run: 13 checks passed, including defaults/trial, four hand/headgear pairs, pause/deferred application/reload/legacy values and all three viewport bounds. Full milestone suites and rendered review running.

## First release, 26 December 2026
- Codex stopped mid-job; Claude took over with the owner's instruction to finish everything and publish to GitHub Pages.
- Fixed: the timing label and umpire signal carried over to later balls; first-person sleeves showed cut-off ends; the first frame drew before the camera was placed.
- 135 unit tests, 55 browser tests and lint passed.

## Second release, 26 December 2026

Milestones 2 to 7 are in the game: shots chosen by ball and swipe, true left-hander lines and fields, leaves, guard,
leg before, caught behind, running with calls and run-outs, camera-attached helmet and cap, walk-in, over card and run map.

- Balance is held by `tests/balance*.test.js`: 500 matches per hand and skill, 500 innings per batting plan and running style.
- Fixed during the visual check: a quick ball could jump past the stumps in one clock step, so a straight leg-before was
  sometimes given not out. Pads are now judged at one exact plane (`atPads`).
- Still to do: play it on a real phone. Browser tests use phone screen sizes, not phone hardware.

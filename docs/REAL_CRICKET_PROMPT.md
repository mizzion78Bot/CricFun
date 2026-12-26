# CricFun: the real cricket version

This is the follow-on to "Finish CricFun" (`docs/CODEX_PROMPT.md` in the repo). That job gives the batter a body, six shots, bowling and a full match. This job makes an over feel like real cricket: you choose who you are, take guard, read the bowler, pick the ball to hit, call the run and feel the moment.

**The test for every choice:** would a club cricketer recognise this from the middle?

Sketches of the main screens are in `real-cricket-screens.png`, if the owner gave you that file. They show layout and intent, not final art. This text wins where they differ.

## Before you start

**Do not start until the "Finish CricFun" job is complete.** Both jobs change the same files.

1. Work in your existing CricFun clone. Run `git status`, `git log --oneline --all --graph -20` and `git branch -avv`. Read `AGENTS.md`, `docs/CODEX_PROMPT.md` and `docs/FINISH_PLAN.md`.
2. Check that all seven milestones of that job are done on `feat/finish-game`. If they are not, finish them first, or tell the owner what is blocking them.
3. Find where the finished work is. If it has been merged, start from `main`. If not, start from `feat/finish-game`. Create `feat/real-cricket` there.
4. Run `npm ci`, `npm test`, `npm run test:browser` and `npm run lint`. Write down the results.
5. Read the code before you trust any detail below. The notes about existing code come from `feat/bowling` at `76d5a64`, before that job ran.

Track this job in `docs/REAL_CRICKET_PLAN.md`: each milestone, its state, decisions and what is left. Update it at every commit.

## If you already have your own plan

The owner may have asked you to plan this version too. There must be one plan, not two.

1. Put your plan and this one side by side in `docs/REAL_CRICKET_PLAN.md`, one row per topic: choosing a batter, left-handers, helmet, shots, running, atmosphere and balance.
2. Keep your version where it already meets the "Done when" checks here, or where you know the current code better. Your file names, function names and order of work are yours to choose.
3. Follow this prompt where the two differ on these points, because players will feel them: headgear never changes results; a right-arm bowler stays right-arm to a left-hander; hand, headgear and view are three separate settings; nothing covers the ball; one thumb is enough; the owner approves every push, merge and publish.
4. If your plan has a better idea that changes what the player gets, tell the owner in one or two sentences and recommend one option. Carry on with work that does not depend on the answer.
5. Finish any milestone you are in the middle of before you change direction.

## Rules

- **Ask the owner before you push, merge to `main` or publish.** The live site updates from `main`.
- Build on the finished game. Keep its pose function, shots, timing windows (55, 110 and 180 ms), 0.12 s swing, fixed game clock, bowling innings, saved progress and tests. Extend them; do not replace them.
- Never discard or overwrite work you did not make. Add files by name, never with `git add -A`. Do not touch other projects or checkouts.
- Keep plain JavaScript modules and three.js 0.161.0, with no build step, server, login or new runtime packages. Make all art and sound in code. Use no real player, team or brand names.
- Keep rules and motion as pure logic that `node --test` can check.
- Do not skip, weaken or delete a test to make it pass. If a planned change makes a test wrong, update it and say why in the commit.
- The game must stay playable with one thumb. Every new decision needs a sensible automatic choice, so a beginner can ignore it.
- Explain new ideas to the owner with a clear, everyday analogy.

## Milestone 1: Choose your batter

Make one saved profile the only source for these settings:

| Setting | Choices | Default |
| --- | --- | --- |
| Batting hand | Right, Left | Right |
| Headgear | Helmet, No helmet (a cap) | Helmet |
| View | Batter's eyes, Behind the batter | Batter's eyes |
| Button side | Left, Right | Right |
| Running | Help me, I call | Help me |

- Show "Choose your batter" before a new player's first match. It has a live 3D batter that changes at once, two large choices for hand, two for headgear, "Walk out to bat" and "Try one ball first". Use the defaults if the player just taps the main button.
- Returning players go straight to the start screen, which shows their choice, such as "Left-handed, no helmet", with a Change button.
- Allow changes from settings and pause too. Apply them from the next ball, never in the middle of one.
- Keep headgear and view separate. In the old code, "Helmet view" is the name of a camera, and changing camera also changes the helmet. The helmet choice was written to storage but I found no code that reads it back.
- Move existing saves across. Keep `cricfun3d_handedness` and `cricfun3d_helmet` values if present, and survive damaged ones.
- Button side only moves on-screen buttons. A left-handed batter may still hold the phone in the right hand.

**Done when:** browser tests cover first run, defaults, all four hand and headgear pairs, a change during pause, a reload, and an old save. Every screen fits 360 × 640, 390 × 844 and 844 × 390, with touch targets of at least 44 px.

## Milestone 2: A true left-hander

A left-hander is not just a mirrored picture. It is like driving on the other side of the road: the car is the same, but every junction feels different.

World directions: the bowler runs towards +z, and +x is the right of the batter's screen. That is the off side for a right-hander and the leg side for a left-hander. Put this in one helper, for example `sideSign(hand)`, and use it everywhere.

| Part | For a left-hander |
| --- | --- |
| Stance, eyes, hands, feet, bat, six shots, finishes | Mirrored |
| Guard and off stump | Mirrored |
| Bowler's planned line | Mirrored, so "outside off" stays outside off |
| Bowler's arm and release point | **Not mirrored.** A right-arm bowler stays right-arm, so the ball comes from a different angle |
| Physical swing and spin | **Not mirrored.** An off break that turns in to a right-hander turns away from a left-hander |
| Names and hints | Follow the batter: "in" or "away", "off side" or "leg side" |
| Field | Mirrored around the batter |
| Keeper | Stands outside off stump for the hand in use |
| Wides, shot names, cut or pull choice, early and late contact | Follow the batter's sides |
| Swipe | Always where the thumb goes on screen. Swiping right sends the ball right |

- `js/bowler.js` on `feat/bowling` has fixed lines in `LINES`, with no hand involved. An away swinger aimed at +0.35 is outside off to a right-hander but down leg to a left-hander. Separate "where I want it, relative to the batter" from "how this bowler moves it".
- Give the computer's team one left-hander in its top three. The player's bowling target, wide lines, field and hints must follow that batter too.
- Let the bowler go round the wicket to a left-hander about a third of the time, and move the run-up, umpire and release point to match.

**Done when:** tests check each row above for both hands. Over at least 500 seeded matches per hand, with the same simulated timing skill, win rates are within 5 percentage points. Every delivery stays on screen from hand to bat for both hands. Save drive and pull strips for both hands in `docs/shots/`.

## Milestone 3: With and without a helmet

The two should feel different at once, like driving with a roof and then with the top down.

| | Helmet | No helmet |
| --- | --- | --- |
| Top of view | Peak, about 9% of the height | Thin cap brim, at most 2% |
| Lower view | Two or three soft, out-of-focus grille bars in the bottom 12% | Nothing |
| Sides | Slight dark edges | Open |
| Head movement | Frame follows with a tiny lag, under 0.5 degrees | Free |
| Sound | Outside sound a little muffled, with close breathing | Clear, wider sound, with wind and bat echo |
| Short ball at the head | Batter sways or ducks. A glancing touch gives a "clonk" | Batter ducks earlier and further, the ball whips past, breathing quickens |
| Behind the batter | Helmet on the figure | Cap on the figure |

- Build the peak and grille as shapes attached to the camera in the scene, lit like the rest, not as a flat page overlay. Draw them without covering the score or buttons.
- No bar, peak or brim may cover the ball from release to contact. If a delivery would pass behind the peak, tilt the head up to follow it.
- **Headgear never changes timing windows, power, bowling or results.** The player chooses a feeling, not an advantage. After the ball has gone, the peak may hide part of a high hit until the head lifts.
- A ball at the head never causes injury, blood or a sudden stop. If the batter does not play, they evade it.
- Under "No helmet", say in small type: "In real cricket, always wear a helmet against a hard ball."
- With Reduce Motion on, remove frame lag and quickened head movement.

**Done when:** the same seed and swipes give identical results with both choices. A test projects the ball against the headgear shapes for every delivery type, both hands and three screen sizes, and finds no overlap before contact. You have looked at matching screenshots of both choices at stance, release, bounce, contact and a high hit.

## Milestone 4: Bat like a batter

Every ball should ask one question: **leave, defend, or attack?**

### Before the ball

- Offer guard: Leg, Middle or Off. Drag sideways on the batter before the run-up starts. Moves are about 12 cm and guard stays until changed. Middle is the default.
- Let the player see the field: hold a small field button to lift the view and show the gaps. The bowler does not start while it is open.
- Show a routine: tap, look up, still. Do not make the player wait more than about 2 s between balls. A tap skips it.

### Reading the bowler

- Each bowler has a simple character: height, pace, run-up and favourite ball. Name them by style, such as "Tall and quick" or "Leg spinner".
- Give honest clues in this order: grip and seam in the run-up, arm speed and release height, early flight, then bounce. A slower ball shows a slightly slower wrist. Never show the delivery name before the ball is played.
- Bowlers plan: draw the batter forward with fuller balls, then try a short one. They react to a shot the player repeats.

### Playing the ball

- **No touch is a leave.** The hands and bat lift safely out of the way. A good leave outside off earns a small "Well left" and nods from the slips. A leave on a straight ball can be bowled or leg before.
- **A tap is a defence**, with soft hands, and drops the ball near the feet.
- **A smooth swipe keeps the ball down. A quick flick goes in the air.** Keep the finished game's power thresholds, and teach this in the first three balls.
- The feet move by themselves to suit the length. The swipe chooses direction. Together they choose the shot:

| Ball | Off side | Straight | Leg side |
| --- | --- | --- | --- |
| Full | Cover drive | Straight drive, or loft | Flick off the pads |
| Good length | Back-foot punch, or late cut if late | Defence or push | Work to leg |
| Short | Cut | Back-foot defence | Pull, or hook if head-high |
| Spin, full | Drive | Loft | Sweep |

- Reuse the six existing motions. Add only what this table needs: leave, flick, late cut, back-foot defence, and sway or duck.
- A poor choice should look poor: reaching away from the body, cramped arms, or a cross-bat shot over a full ball. It then brings edges, leading edges, leg before or bowled.
- Add leg before and caught behind, with a clear appeal, the umpire's decision and a short ball-path picture. Get the leg-before rule right, including pitching outside leg and playing no shot.
- After each ball, give one short reason at most: "Good leave", "Too full to pull", "Early on the slower ball".
- Add "Real pace" to practice only. It delivers balls that take roughly half a second to arrive, like fast bowling. Say that it is hard. Leave match pace as tuned.

**Done when:** tests cover each table cell for both hands, leaves, guard changes and leg-before cases. Over at least 500 simulated innings per plan, a player who picks shots by length scores at least 25% more than one who always flicks, given the same timing. Always leaving or always blocking never wins a chase. No shot is best against every ball.

## Milestone 5: Run between the wickets

- Show the non-striker as a full figure who backs up and runs.
- "Help me" takes safe runs automatically and offers a button only when another run is a real choice. "I call" lets the player decide each run.
- When a choice exists, show two large buttons, "Stay" and "Run 2", on the chosen button side for about 1.5 s. No answer means stay. Your partner gives a short sign: yes, wait or no.
- The view turns with the runner, with footsteps, breathing and the crease coming closer. Fielders gather and throw at a stated speed, so a player can learn what is safe.
- Close calls go to a short side-on replay. A run-out costs a wicket. Completed runs count.
- To keep the short game clear, the player always faces the next ball, even after an odd number of runs. Write this in the help screen as a CricFun rule.
- When bowling, the computer's pair use the same running code.

**Done when:** tests cover one, two and three runs, a refused run, a run-out at each end, a boundary during a run, a pause during a run, and the target being reached mid-run. Simulated sensible running is worth more than never taking the second run, and always running is worse than both.

## Milestone 6: Being in the middle

- **Start:** a walk from the boundary rope to the crease, under 6 s, and skippable. The umpire gives guard, the keeper claps gloves, and the field settles.
- **Pressure:** the crowd, heartbeat and field respond to runs needed and balls left. Keep the ball and controls clear.
- **Big moments:** hear the bat first, then the crowd. Stay in the batter's eyes for about 0.6 s, then follow the ball. On a wicket, show a quiet second, how it happened, then a short walk off.
- **Between overs:** a card of 3 s at most with the score, the partnership and one useful fact, such as "8 of your 14 runs came on the off side".
- **After the match:** show a simple chart of where the runs went, the best shot and one tip. Offer Play Again as the main button.
- The non-striker, keeper and umpire react through movement. Use short on-screen words. Do not add recorded or synthetic commentary.

**Done when:** each scene can be skipped, never delays the next match by more than one tap, and respects pause, mute, Reduce Motion and both hands. A full match with all scenes shown takes no more than 25% longer than before this job.

## Milestone 7: Balance and a real phone

- Run the simulated players again for both hands. Keep the finished game's targets: a beginner, with errors of about 110 ms, wins roughly 1 in 3; a good player, about 50 ms, wins roughly 3 in 4. Report the real numbers.
- Aim for 60 frames a second and never below 30. Reduce shadows, crowd and resolution first, never the ball or timing.
- Update the help screen, `README.md`, `AGENTS.md` and offline files.

**Then ask the owner to play on a phone**, using `npm run serve` and `http://<this computer's local IP>:8765` on the same Wi-Fi. Ask for one match right-handed with a helmet, and one left-handed without. Then ask:

1. Did you feel like the batter?
2. Did left and right feel equally natural?
3. Could you feel the difference without the helmet?
4. Did you ever choose to leave a ball, and did that feel good?
5. Did anything make you dizzy, or cover the ball?

Act on the answers before you call the job finished.

## Not in this job

Online play, accounts, real teams or players, career mode, long formats, weather, reviews of umpire decisions, commentary, and controlling fielders. Write ideas for these in `docs/REAL_CRICKET_PLAN.md` and move on.

## How to check your work

- While you work, run only the tests for what you changed. At the end of each milestone, run `npm test`, `npm run test:browser` and `npm run lint` in full.
- Look at real pictures and frame strips. Motion can pass every test and still look wrong.
- Commit each finished milestone with a clear message. Say plainly what you did not test. A phone-sized browser is not a real phone.

## When to stop and ask the owner

Ask, and wait for the answer, before you push, merge, publish, delete someone else's work or drop something in this prompt. For smaller choices, pick the simplest option, write it in the plan file and continue.

## Final report

Tell the owner what they can now do, how to try it on a phone, the test and balance numbers, anything untested, and the branch and commit. End with one question: "Shall I merge this to `main` and update the live site?"

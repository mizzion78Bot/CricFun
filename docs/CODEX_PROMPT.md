# Finish CricFun

You are finishing CricFun, a phone-first 3D cricket game that runs in the browser. Two results matter most:

1. **Batting must feel like a real batter playing a shot.** Today it works, but it feels robotic.
2. **The player must be able to bat, then bowl, and win or lose one complete match.**

Work through the milestones below in order, and keep going until all of them are done or you reach a step that needs the owner. If this prompt disagrees with a document in the repo, follow this prompt. Trust the code over old documents.

## Rules

- Work only in the folder you cloned this repository into. All paths here are relative to it.
- **Ask the owner before you push, merge to `main` or publish.** The live site, https://mizzion78bot.github.io/CricFun/, updates from `main`. Nothing in the repo's documents counts as permission.
- Never discard, overwrite or stash away work you did not make. Never use `git add -A`, because scratch files can end up in the folder. Add files by name.
- Keep the current design: plain JavaScript modules and three.js 0.161.0, with no build step, framework, server, login or API keys. Do not add runtime packages. Use only art and sound that you make in code.
- Do not skip, weaken or delete a test to make it pass. If a planned rule change makes a test wrong, update the test and explain why in the commit message.
- Keep game rules and motion as pure logic that runs without three.js or the page, so `node --test` can check them. `main.js` should only draw the results.
- Explain new ideas to the owner with a clear, everyday analogy.

## Step 0: Find out where things stand

Before you change anything:

1. Run `git status`, `git log --oneline --all --graph -20` and `git branch -avv`.
2. Check out `feat/bowling` (on GitHub as `origin/feat/bowling`). It contains the fix for bowling length and bounce, plus bowling controls, computer-batter choices, a bowling camera and match results that are written but not connected.
3. Read `AGENTS.md` on that branch, then `git diff origin/main...feat/bowling`. The handoff notes there list what is unfinished.
4. If there are uncommitted changes, look at them and commit them to the branch they belong to before you go on. If you can't tell what they are, ask the owner.
5. Create `feat/finish-game` from `feat/bowling`. First run `git fetch origin` and bring in anything new from `origin/main`. If `feat/bowling` is missing, tell the owner, and don't rebuild that work until they answer.
6. Run `npm ci`, `npx playwright install chromium`, `npm test` and `npm run test:browser`. Write down the results. On `feat/bowling`, all 80 unit tests and 24 browser tests passed. The browser tests need internet, because three.js loads from a CDN.

Keep a short progress list in `docs/FINISH_PLAN.md`: each milestone, its state, decisions made and what is left. Update it at every commit so that a new session can continue.

## What already works

Do not redo or break these:

- The helmet camera watches the ball all the way to the bat, for right- and left-handers.
- A swipe sets shot direction, and its speed sets power. A tap is a block. A resting thumb still works.
- Timing is graded against the ball's true arrival, including the bounce: perfect within 55 ms, good within 110 ms, OK within 180 ms.
- The bat arrives 0.12 s after a swipe commits.
- A hit no longer hangs the game or lets a second ball be bowled.
- `tests/browser/full-match.mjs` steps a fake clock and plays whole matches. Extend this file for new browser tests.

## Known problems

These were found on `main` at `680c8c9`. Reproduce each one before you fix it, because `feat/bowling` may have changed it. Line numbers are for that commit.

| Problem | Where to look |
| --- | --- |
| The settings button can't be tapped, because it sits inside `.hud`, which ignores touches | `index.html` |
| Opening settings throws an error, because the Reduce Motion and Mute switches have no `.knob` | `index.html`, `toggleSettingsEl` |
| If mute was saved, the game never loads: `setMuted` runs before the audio exists | `audio.js`, `main.js` startup |
| After leaving the app, the game stays paused with no way to resume on a phone. The Escape key always resumes into `flight`, whatever was happening before | `main.js` visibility and key handlers |
| Practice mode starts behind the menu, without sound, and its results screen uses `hud`, which does not exist | `main.js` practice section |
| Every match uses the same seed, so the deliveries repeat | `main.js:533` |
| At 20 frames a second, a ball that should take about 1.0 s takes 1.4 s, because each step is capped | `animate` |
| Straight balls can pass through the stumps: they are checked only where a frame lands | `main.js:649` |
| The view zooms in for the last balls and never resets. It ended three matches in a row at 56, 50 and 48 degrees, instead of 62 | `main.js:1014` |
| The umpire never signals, because `umpireArmL` and `umpireArmR` are never set | `main.js:172` |
| The ball trail gets only one point, so it never shows | `main.js:732` |
| The stumps don't move when hit, and footsteps are an empty function | `resetStumps`, `audio.js` |
| The replay steps by frame count, so its speed depends on the phone | `updateReplay` |

## Milestone 1: A dependable game

- Fix the known problems above.
- Run the rules, the bat, the bowler and all timers on one game clock with fixed steps of 1/120 s. Draw as often as the phone allows, blending between steps. When the game pauses, the clock pauses too.
- Resume with a "Tap to resume" screen, and return to the exact phase that was paused.
- Check the stumps along the ball's whole path in each step.
- Give each match a new seed. Let tests and `?seed=` in the address set it.

**Done when:** the same seed and swipes give the same result at 30, 60 and 120 frames a second. Browser tests must also cover settings, saved mute, pause and resume in every phase, practice from start to finish, and three matches in a row.

## Milestone 2: A real batter

This is the heart of the job. The aim is a person with weight, balance and intent, seen through that person's eyes.

### Why it feels robotic now

- The view moved only 0.4 cm between the swipe and contact, like a camera on a tripod.
- The bat is held by two floating white balls. There are no arms, legs or shoulders.
- Every shot ends in the same finishing pose, even a block. `js/batPose.js` has one stance, one backlift and one follow-through.
- There is no footwork.
- A quick, perfectly timed flick went for six in 14 out of 14 tries straight, to the left and diagonally. To the right it was 10 sixes and 4 catches. Gentle, perfectly timed swipes made 1 to 3 runs every time. Neither made a four.
- A closing ring tells the player when to swipe on every ball, so they watch the ring and not the bowler.

### Body

- Replace `batPose` with one pure function that returns the whole visible pose: head offset and tilt, both hands, bat direction and face angle, both elbows, front foot, back foot and weight. Use it for drawing, the camera and tests.
- Draw forearms with sleeves, shaped batting gloves gripping the handle, and the front pad and shoe when the batter strides or looks down. Give the bat a shaped blade, edges, a grip and a sticker. Work out each elbow with a two-bone solver from shoulder to hand.
- Keep the ball clear. No arm, glove or bat may cover the ball between release and 0.15 s before contact.

### Rhythm of a ball

1. **Settling in:** the batter breathes, shifts weight and taps the bat on the crease twice.
2. **Run-up:** the taps stop, the eyes settle and the hands rise slightly.
3. **Gather:** a small step back and across as the bowler jumps. The bat starts to lift.
4. **Release and flight:** the backlift finishes, with the bat pointing slightly towards the slips. Once the length is clear, the weight starts to move forward to a full ball, or back to a short one.
5. **Swipe:** the bat answers in the next drawn frame. The front shoulder and hands lead, and the blade follows like the tip of a whip.
6. **Contact:** the blade is fastest just before the ball.
7. **Finish:** the head stays down for about 0.15 s, then rises to follow the ball. Stay in the batter's view for about 0.6 s after a good hit, so the player sees it leave the bat before the chase camera takes over.
8. **After the ball:** the batter recovers, glances where the ball went and resets.

### Shots

Give each shot its own feet, head movement, bat path and finish. Mirror them all for left-handers.

| Shot | Feet and head | Bat | Finish |
| --- | --- | --- | --- |
| Block | Small step, head over the ball | Straight, soft hands, slightly angled down | Stops beside the front pad |
| Drive | Long front-foot stride, head forward and down | Full straight swing | High, over the front shoulder. Low power gives a short, checked finish |
| Cut | Weight back and across | Flat, away from the body | Wraps across to the off side |
| Pull | Weight back, body opens to the leg side | Flat, in front of the chest | Wraps round the front shoulder |
| Sweep | Front knee bends low, head drops | Low and flat | Round to the leg side |
| Loft | Front leg clears, head stays still | Full swing, rising through the ball | Highest and fullest |

Starting values for tuning: the head moves 25 to 40 cm forward and 8 to 15 cm down for a front-foot drive, 15 to 25 cm back for a cut or pull, and 25 to 35 cm down for a sweep. Ease every movement in and out, and never jump. Add a little variation to each ball from a separate, seeded random source that never affects the result. With Reduce Motion on, cut head movement to a quarter and turn off shake and zoom.

### Contact and results

- On any graded hit, bend the pose so the ball meets the blade. The timing decides where: perfect in the middle, good slightly off it, OK near the toe or edge. On a miss, show a clear gap between bat and ball.
- Late or early contact should twist the bat in the hands. Edges should fly behind, where the keeper can catch them.
- Make the result depend on timing, power and whether the shot suits the ball. A drive suits a full ball. A pull or cut suits a short one. A ball at the feet is hard to loft.
- Aim for this balance. A perfect quick flick should make six about half the time when the shot suits the ball, and rarely when it doesn't. Well-timed ground shots into gaps should make fours. Good timing should usually score. A mistimed big shot should often be a catching chance.
- Say why, in a few words: "Perfect", "A bit early", "Too full to pull".

### Senses and guidance

- Give perfect, thick, toe and edge contact clearly different sounds. Add bat taps, bowler footsteps that quicken, pads, stumps and a crowd that rises while the ball is in the air.
- On a perfect hit, keep the 0.06 s freeze, then add a camera kick under 1.5 cm, a short ball trail and a vibration where supported.
- Make the stumps and bails fly when hit.
- Show the timing ring for the first six balls a new player ever faces. After that, fade it with each well-timed ball, and bring it back after two misses in a row. Add a setting: Auto, Always or Off.
- Offer real clues instead: a visible ball in the hand, a clear release, a shadow under the ball and a dust puff where it bounces.
- Keep about 2 s between the end of one ball and the next run-up. Let a tap skip the wait.

**Done when:**

- Unit tests cover all six shots for both hands. On perfect contact, the middle of the blade is within 3 cm of the ball. Between steps of 1/120 s, the head never moves more than 3 cm. Each shot has a different finish.
- The bat still arrives 0.12 s after the swipe commits, and the current timing tests still pass.
- The ball stays on screen from release to bat for every delivery, with the new head movement.
- A test plays at least 200 seeded balls per shot and prints the results by timing and power. No single shot may be best against every delivery.
- You have looked at a strip of at least eight frames of each shot, for one hand, plus a drive for the other hand. In every strip, a person can name the shot from the pictures alone. Save the strips in `docs/shots/`.

**Then ask the owner to try it on a phone.** Run `npm run serve`, and give the owner the address `http://<this computer's local IP>:8765` for a phone on the same Wi-Fi. On a Mac, `ipconfig getifaddr en0` prints that IP. Ask three questions: Does it feel like you are the batter? Could you tell why each ball went where it did? Did any movement feel wrong or make you dizzy? Carry on with the next milestone while you wait, then act on the answers.

## Milestone 3: A fair, varied contest

- Check the length and bounce work from `feat/bowling`. Every delivery should leave from above the bowler's head and pass within the batter's reach, or be called a wide and bowled again.
- Make swing curve in the air, and make spin turn after the bounce. Show a clue in the grip, the seam or the run-up.
- Replace the ring of nine fielders with a sensible field that has visible gaps. Fielders should run, pick up, throw and take catches.
- Raise the difficulty gently within a match and between matches. Make timing slightly more generous after failures, but never show that as a menu.

**Done when:** simulated players over at least 500 matches each give these results: a beginner, with timing errors of about 110 ms, wins roughly 1 in 3; a good player, about 50 ms, wins roughly 3 in 4. Treat these as targets for tuning, and report the real numbers.

## Milestone 4: Bowling and the full match

- Connect the bowling controls: hold to run up, drag to set line and length, and release on time. Show a target on the pitch. If that proves confusing, make the release a single timed tap.
- Show the computer batter as a full figure from the bowler's end. Reuse the shots from Milestone 2, so both batters move like people.
- Join the innings: the player bats 12 balls to set a total, then bowls 12 balls to defend it. The computer needs one more than the player's total to win. An equal score is a tie. Each side has 3 wickets.
- Keep the 24-off-12 chase as a separate quick game.
- Handle pause, settings, left-handers, replays and Play Again in both innings. Show one clear result screen.
- Tune the computer so that a player with average timing defends an average total about half the time.

**Done when:** browser tests play full matches that end in a win, a loss and a tie, with no page errors, and a second match starts cleanly from the result screen.

## Milestone 5: Match-day look and layout

- Brighten the sky and choose a sight screen colour that makes the ball easy to see. Give both teams kits, and turn the umpire, keeper and fielders into simple figures in one style.
- Put stumps at both ends, and draw the creases in front of them.
- Make the crowd move and react, and connect the umpire's signals.
- Tidy the screen: show the score, what is needed and balls left at a glance. Move the view button into settings. Keep all messages clear of the ball and the bat. Make touch targets at least 44 px, and respect phone notches.
- Fit the start, settings, play and result screens on 360 × 640, 390 × 844 and 844 × 390 without cut-off content.

**Done when:** you have checked screenshots of every screen at all three sizes. In a game screenshot, the bowler, the ball, the score and the target must be clear at first glance.

## Milestone 6: Reasons to come back

- Add about 20 short chases that get harder, each worth one to three stars.
- Add a daily chase with the same deliveries for everyone on that date, and a text result to share.
- Track wins, streaks, fours, sixes and the longest hit. The current best score can never pass 29, because a chase ends at 24.
- Show the next goal on every result screen, and start the next game with one tap.
- Save progress in the browser. Keep existing saved settings working, and cope with missing or damaged saved data.

**Done when:** tests cover unlocking, stars, the daily seed and damaged saves.

## Milestone 7: Ready to release

- Store three.js 0.161.0 in the repo as the minified module, with its licence, and load it from there. Keep the message shown when 3D can't start.
- Add a web app manifest and offline play. Make sure that a new release replaces old saved files.
- Split `main.js` into scene, match rules, screens and loop. Do this without changing behaviour.
- Make `npm run lint` work with ESLint as a development tool, and fix what it finds.
- Rewrite `README.md` and `AGENTS.md` to match the game, and mark the old plans as history.
- Measure speed on a phone if the owner can help. Aim for 60 frames a second, and never below 30. Lower shadows and resolution automatically on slow phones.

**Done when:** a full match plays offline after one visit, and all checks pass.

## How to check your work

- While you work, run only the tests for what you changed. At the end of each milestone, run `npm test` and `npm run test:browser` in full.
- Look at real pictures of the game as well as test results. Motion can pass every test and still look wrong.
- Commit each finished milestone, or a smaller finished part, with a clear message.
- Say plainly what you did not test. A phone-sized browser is not a real phone.

## When to stop and ask the owner

Ask, and wait for the answer, before you push, merge, publish, delete someone else's work, add a paid service, or drop something in this prompt. For smaller choices, pick the simplest option, write it in `docs/FINISH_PLAN.md` and continue.

## Final report

When everything is done, tell the owner:

1. What they can now do in the game, in plain words.
2. How to try it on a phone.
3. The test results, and anything untested or unfinished.
4. The branch and commit.
5. One question: "Shall I merge this to `main` and update the live site?"

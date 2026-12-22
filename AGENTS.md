# Agent handoff: CricFun

Read this, then `docs/CRICFUN_UX_PLAN.md`.

## Project
- Repo `mizzion78Bot/test2`, branch `main`, local `/home/tcy/test2`. Work only in this directory.
- Live 3D: https://mizzion78bot.github.io/test2/cricfun3d.html
- Live 2D: https://mizzion78bot.github.io/test2/ (leave unchanged)
- State at handoff: 3D code at commit 008895b. The plan is not implemented.

## Owner wants
- Batter's point of view through the helmet: watch the ball come, hit, follow through, excitement to the rope. As close to real cricket as possible, maximum fun.
- Plays on a mobile phone. Fixes pushed and the live link shared. Say plainly what was and was not tested.

## History / pitfalls
- "Can't see anything" on phone: WebGL canvas had no CSS size and overflowed on high-DPI. Fixed in 008895b; keep it.
- A CDN failure now shows a 2D fallback; keep it.
- Interrupted swipes must cancel without swinging.
- Untracked `dbg*`, `*.png`, `test*.js` files are old scratch: do not commit them or `git add -A`.

## Verify
`node_modules` here has Playwright. Serve with `python3 -m http.server 8765`. Check DPR 3 portrait, look at screenshots, then test the live URL.

## Memory
Append dated decisions and lessons below. No secrets or API keys in this repo.

# Agent handoff: CricFun

Read this, then `docs/CRICFUN_UX_PLAN.md`.

## Project
- Repo `mizzion78Bot/CricFun` (local dir name `/home/tcy/test2` is historical, does not match remote), branch `main`. Work only in this directory.
- Single game, served at site root: https://mizzion78bot.github.io/CricFun/ (file `index.html`, formerly `cricfun3d.html`)
- The old 2D game was deleted (Dec 2026 product decision — see `.hermes/plans/2026-12-23_cricfun-v2-product-plan.md`). Do not resurrect it.
- See `.hermes/plans/2026-12-23_cricfun-v2-full-game-design.md` for the full product plan: batting is built, bowling (player-controlled) + match wrapper (bat then bowl, single result) are the next phases.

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

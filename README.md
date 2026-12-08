# Backstreet Soccer

[![make.fun](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![Rank](https://make.fun/badge/best-soccer-game-20261207-1600/liuqian77777777-hue/backstreet-soccer/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![Reward](https://make.fun/badge/best-soccer-game-20261207-1600/liuqian77777777-hue/backstreet-soccer/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)

A complete 2D top-down soccer game that plays offline in a desktop browser. 5v5, 90-second matches, Azure vs Crimson. You control one highlighted player; teammates, opponents and goalkeepers are AI-driven. Passing, tackling, shooting, sprint stamina, goalkeeper saves, synthesized sound effects, and a match that always ends with a full-time score. A dotted aim line shows what your next pass or shot will do (gold for a shot, white for a pass), every goal is credited to its scorer, and dead-ball phases freeze until the whistle so no cheap kick-off goal is possible.

## How to play

- Move: WASD / arrow keys. Sprint: Shift (drains stamina).
- Pass / shoot: Space, aimed at the mouse cursor — or click to pass/shoot toward the cursor.
- Switch controlled player: Tab. Restart match: R.
- Run it: `node serve.ts`, then open http://localhost:8080 — or open `game/index.html` directly. No network requests, no external assets.

## Entry

Built for the make.fun bounty [Make the best soccer game](https://make.fun/bounty/best-soccer-game-20261207-1600). `main.ts` copies `game/` and `screenshots/` to `/output` and writes `dossier.json` with `buildDossier` from `vendor/makefun-game.ts`.

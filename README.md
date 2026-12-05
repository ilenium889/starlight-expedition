# Starlight Expedition

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/ilenium889/starlight-expedition/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/ilenium889/starlight-expedition/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

**Starlight Expedition** is an original 2D space-exploration game for the make.fun bounty
[Make the best space exploration game](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
($175 pot, 50 paid places).

Pilot a survey ship across the Meridian Reach, a 3400×2400 star map with 12 survey
sites — nine planets and three anomalies. Fly close, slow down and hold a 3-second
scan lock to survey a site for credits. Fuel burns on thrust and scanning; two
stations refill it. You have 300 seconds: survey all 12 sites to complete the
expedition.

## Controls

- **WASD / arrow keys** — thrust (with drift and drag physics)
- **Click anywhere** — auto-fly to that point
- **Space / Enter** — start / restart
- **P / Esc** — pause

## Play

Open `game/index.html` in desktop Chrome. No network requests, no build step —
every file the game loads sits under `game/`. Sounds are synthesized with WebAudio;
there are no audio files.

`main.ts` hands the game in: it copies `game/` and `screenshots/` to `/output`
(`$MAKEFUN_OUTPUT_DIR` outside the grader) and writes `/output/dossier.json`
with `buildDossier` from `vendor/makefun-game.ts`.

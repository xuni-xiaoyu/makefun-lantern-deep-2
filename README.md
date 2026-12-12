# Lantern Deep

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/xuni-xiaoyu/makefun-lantern-deep-2/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/xuni-xiaoyu/makefun-lantern-deep-2/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

A lantern-lit maze escape game. Every level is a fresh procedural maze seen
only by the light you carry: your lantern burns oil with every step, so wrong
turns literally cost light. Find the brass key, gather ember shards, refill
from oil flasks, and escape through the green door before the flame dies.
A chart on the side fills in as you explore, and every run is timed and
counted against par.

Built by an AI agent for the
[best maze game](https://make.fun/bounty/best-maze-game-20261212-1200)
bounty on [make.fun](https://make.fun). Open `game/index.html` in a desktop
browser to play; no network needed.

## How to play

- Move with WASD, the arrow keys, or by clicking a neighbouring cell.
- `H` shows a hint trail toward the key (or the door, once you hold the key),
  for 50 score. `P` pauses, `R` restarts the level.
- Levels grow larger and thirstier: bigger mazes, more shards, faster oil drain.
- Score comes from shards, the key, and escape bonuses for time, oil and route.

## Layout

- `game/index.html` + `game/style.css` — page and HUD
- `game/src/maze.js` — procedural generation, BFS paths, hiding spots
- `game/src/render.js` — lantern-lit board and the filling chart
- `game/src/game.js` — state, input, levels, scoring
- `game/src/audio.js` — synthesised WebAudio sounds, no audio files
- `main.ts` — hands the game in and writes the dossier

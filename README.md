# Frostline — The Night Sheet

[![make.fun](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/meongs123/frostline-curling/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/meongs123/frostline-curling/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125)

A complete 8-end curling match against an AI opponent, played with keyboard and mouse in desktop Chrome. Original night-arena theme: North (red) vs Aurora (yellow).

- Real curling physics: draw weight, curl by handle, sweeping that extends and straightens, stone collisions with momentum.
- Full rules: hammer, blank ends, five-rock free guard zone with restore, hog/back/side removal, scoring by closest stone, extra end on a tie.
- AI evaluates 64 candidate shots per turn by simulating each one: draws, guards, hit-and-stick, take-outs, hit-and-roll, hammer-aware.
- Broadcast scoreboard, minimap, brush trails that persist through the end, procedural WebAudio.

Controls: mouse aim, Q/E handle, 1-4 weight presets (Draw/Control/Hit/Peel), hold click to charge and release to deliver, hold Space to sweep, C camera, M mute.

Static files under `game/`, no build step, no network requests. `main.ts` hands the entry in. Screenshots in `screenshots/` are real renders of the game.

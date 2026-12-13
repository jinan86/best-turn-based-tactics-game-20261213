# Emberward — Tactics of the Ashen Vale

![competition](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)
![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/jinan86/best-turn-based-tactics-game-20261213/rank.svg)
![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/jinan86/best-turn-based-tactics-game-20261213/reward.svg)

Entry for [Make the best turn-based tactics game](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600) on [make.fun](https://make.fun/c/best-turn-based-tactics-game-20261213-1600).

An original turn-based tactics game. Five lantern wardens — a knight, an
archer, an ember mage, a lantern healer, and a lance rider — cross the
Ashen Vale through three missions to rout Ashlord Vex and relight the cold
pyres. Every sprite, tile, and sound is generated in code: no image or
audio assets, no network requests, fully offline.

## How to play

Open `game/index.html` in a browser (or serve the `game/` folder) and pick
a mission on the title screen.

- **Select** a warden by clicking them, or press **Tab** to cycle. Blue
  tiles are movement range; red tiles are attack range.
- **Move** by clicking a blue tile, then attack, use a skill, heal, or
  Wait. **Esc** (or right-click) undoes the move before you commit.
- **Attack** by clicking a red-outlined enemy: a combat forecast shows
  damage, hit chance, and the counterattack before you confirm with a
  second click or **Enter**.
- **End Turn** with the button, **Space**, or **E**; the enemy then moves
  and strikes in initiative order.
- Keyboard: arrows/WASD move the grid cursor, **H** help, **M** mute.

## Features

- 14×10 grid battles across **3 missions**: The Ashen Ford (river and
  bridge), Thornwood Hollow (forest cover), and Cinder Peak (forts, hills,
  and the Ashlord boss).
- **Terrain that matters**: forest DEF +2, hill DEF +1 and +1 ATK from
  high ground, fort DEF +3 with healing, impassable river and cinder rock.
- **5 warden classes** with distinct stats and skills — Aegis Wall,
  Piercing Shot, Ember Nova splash, Mend, and a distance-scaling Lance
  Charge — against husks, cinder spitters, shades, slag brutes, and a boss.
- Full turn flow: move/attack ranges, combat forecast with counterattack
  preview, enemy AI that picks targets and advances, initiative
  turn-order bar, objective panel, battle log, victory/defeat screens
  with statistics.
- Canvas-drawn art throughout (terrain textures, class figures,
  portraits), WebAudio sound effects, and deterministic screenshot modes
  via `?shot=cover|forecast|enemy|victory&seed=1`.

## Architecture

- `game/index.html` — static entry page and canvas.
- `game/src/data.js` — terrain table, unit classes, and the three
  mission maps as ASCII grids.
- `game/src/engine.js` — pure battle rules: Dijkstra movement over
  terrain costs, combat math, forecasts, enemy AI, phase flow.
- `game/src/render.js` — all canvas drawing: board, figures, panels,
  turn-order bar, title/help/end overlays.
- `game/src/main.js` — input, animation loop, sound, enemy-phase
  sequencing, and the screenshot setups.
- `main.ts` — packages `game/` and `screenshots/` into the output
  directory and writes `dossier.json` using `vendor/makefun-game.ts`.

Run `node main.ts` with `MAKEFUN_OUTPUT_DIR` set to build the submission
output; it validates the layout and prints a deterministic file summary.

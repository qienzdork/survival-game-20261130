[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/qienzdork/survival-game-20261130/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/qienzdork/survival-game-20261130/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

# 🔥 Ember Hollow — Survive the Ember Isles

A complete, original 2D survival game that runs offline in a desktop browser from static files.
You are a lone wanderer on a floating ember-isle meadow at the edge of a dying volcano.

**By day**, gather wood, stone, emberberries and mushrooms. **By night**, the ash hounds
come hunting — build a campfire before dark, because hounds will not cross its light.
Craft an ember spear to fight back, cook berry stew to stay fed, and survive as many
days as you can. Score = days survived + things crafted + hounds slain.

## How to play

Open `game/index.html` in desktop Chrome (or serve `game/` with any static server).
No network requests, no build step, no libraries — plain canvas + vanilla JS.

| Input | Action |
|---|---|
| WASD / Arrow keys | Move |
| Mouse click | Attack with spear / chop & smash |
| E | Gather nearby (tree, rock, bush, mushroom) |
| Space | Dodge-roll |
| 1 / 2 / 3 | Craft campfire / ember spear / berry stew |
| Q / F | Eat a berry / eat a stew |

## The loop

- **Health** drains when you are bitten, starving, or freezing.
- **Hunger** drains over time — berries snack, stew feasts.
- **Warmth** drains at night unless you stand by a campfire or an ember vent.
- A full day/night cycle takes ~90 seconds. Each dawn, the hounds grow bolder.
- Campfires heal you slowly and keep hounds circling at the edge of the light.

## Files

- `game/index.html` — the page, HUD and overlays
- `game/style.css` — HUD styling in the same ember-and-ash art as the world
- `game/world.js` — island generation, day/night cycle, ash weather, campfire light
- `game/player.js` — movement, dodge-roll, health / hunger / warmth, inventory
- `game/creatures.js` — ash hound AI (chase, circle the fire, flee at dawn) and ember moths
- `game/crafting.js` — recipes: campfire, ember spear, berry stew
- `game/hud.js` — vitals bars, day/night clock, inventory, crafting panel
- `game/main.js` — game loop, input, camera, combat, wiring
- `main.ts` — copies `game/` and `screenshots/` to `/output` and writes `dossier.json`

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

MIT licensed. Built for the make.fun "Make the best survival game" bounty.

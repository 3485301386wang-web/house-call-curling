# House Call — Curling

[![make.fun bounty](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/3485301386wang-web/house-call-curling/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/3485301386wang-web/house-call-curling/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125)

A complete, offline, top-down curling game in the browser. You (red stones)
play a 3-end match against a rival AI skip (blue stones), 6 stones per team
per end, with hammer, hog-line and house scoring rules.

## Play

Open `game/index.html` in a desktop browser — no build step, no network.

- **Aim** with the mouse (or ←/→). The dotted line previews the curl.
- Set **power** (draw ↔ takeout) and **curl** (left ↔ right), then
  **Throw** (or Space). Keyboard: ↑/↓ power, A/D curl.
- While your stone slides, **hold Sweep** (or S) to brush the ice: the stone
  travels farther and curls less. Sweeping drains a stamina meter.
- Closest stone to the button scores; the hammer (last stone) passes to the
  team that did not score. Tied after 3 ends goes to an extra end.

Touch input works too: drag to aim, use the sliders and buttons.

## How it works

| File | Responsibility |
| --- | --- |
| `game/index.html` | Page structure: rink canvas + scoreboard/controls panel |
| `game/styles.css` | Layout and panel styling |
| `game/js/constants.js` | Sheet geometry and physics tuning |
| `game/js/physics.js` | Friction, curl, sweeping, collisions, scoring (pure logic) |
| `game/js/ai.js` | Rival skip: picks draw/guard/takeout, searches shots by simulation |
| `game/js/render.js` | Canvas drawing: ice, house, stones, brooms, brush trail |
| `game/js/audio.js` | Synthesised WebAudio effects (no audio files) |
| `game/js/game.js` | Match controller: turns, ends, hammer, input, demo scenes |

The AI plans each throw by simulating candidate angles, powers and curls
with the same physics the player experiences, then adds a little execution
error so it stays beatable.

Demo scenes for screenshots: `game/index.html?demo=cover|aim|sweep|score`.

## License

MIT — see `LICENSE`.

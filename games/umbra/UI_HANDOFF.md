# UI handoff (engine to UI agent)

The UI agent now owns `index.html`, `css/*` and the menu and screen parts of `js/ui.js`. The engine side (sim, pose, render, ai, net, chars API, physics, balance) stays with the engine agent. This file lists what exists and what the screens can call.

## Game entry points (`MMA.game`, js/game.js)

`c` is a character id string (`'brakka'`) or a roster index. If it's omitted, the saved `localStorage['mma.char']` is used, falling back to the first registered character.

| Call | What it does |
|---|---|
| `startCPU(level, {p1, p2, arena})` | Player vs CPU. `level` is 0..2. If `p2` is omitted, the opponent is random. If `arena` is omitted, the fight uses the opponent's home arena. |
| `startCPUvsCPU(level, {p1, p2, arena})` | CPU vs CPU. |
| `startLocal({p1, p2, arena})` | Two players on one device. Sets `MMA.input.twoPlayer`. |
| `startTraining(c, {p2, dummy, level, arena})` | Training mode with infinite meter, health regen and no clock. `dummy` is `'idle'`, `'block'` or `'cpu'`. |
| `startDemo()` | Attract-mode CPU fight behind the menu. |
| `startOnline(m)` | Called by the net layer. Don't call it from the UI. |
| `home()`, `pause()`, `resume()`, `rematch()` | Rematch keeps the same characters and arena. |
| `charIndex(c)` | Resolves an id or index to a roster index. |
| `randomChar(not)` | A random roster index, excluding `not`. |
| `arenaFor(ci)` | Index of a character's home arena in `MMA.arenas`. |
| `setInput(player, bits)` | Injects input bits for a player. Pass `null` to release. |
| `update(dt)` | Manual stepping for tests. It stops the RAF auto-step. |
| `MMA.renderFrame()` | Draws one frame. |
| `G.mode` | `'none' / 'demo' / 'cpu' / 'cvc' / 'local' / 'train' / 'online'`. |
| `G.inFight()` | Whether a fight is running. |
| `G.info` | `{names, you, online, rounds, lv}`. |
| `G.state` | The sim state: `s.p[i].ch`, `.hp`, `.mt` (meter 0..1000), `s.ph`, `s.winner`, `s.method`, `s.ecl` (Eclipse). |

- `names` are now the character names: the def `name`, with the player name as a fallback.
- The result card, HUD name plates, round cards and tale of the tape read `G.info.names`. This fixes the "FIGHTER" label bug.

## Character data for the screens (`MMA.chars`)

- **Calls:**
  - `list()` returns the registered defs in roster order.
  - `get(idOrIndex)` returns one def.
  - `index(id)` returns the roster index.
  - `ROSTER` is the fixed order of all 10 ids.
- **Def fields that are useful to display:**
  - Identity: `name`, `style`, `color`, `backstory`.
  - Kit: `weapon.name`, `trait {name, desc}`, `passive {name, desc}`, `stats {power, speed, reach, stamina, grapple}`, `physics.mass`, `homeArena`.
  - Moves: `specials[] {name, input, tip, meter}`, `super {name, tip}`, `finisher {name, input, tip}`, `combos[] {name, input, moves, tip}`.
- **Silhouettes on any canvas:** `MMA.renderer.drawFighter(ctx, f, {frame, ts:4}, X, Y, k, colr, rimDir)`, where:
  - `f` is a fighter-like object: `{i:0, ch, x:0, y:0, vx:0, face:1, move, mq, pm:move, pq:0, bq:64, vr:0, ctl:0, sta:1000, hp:1000, fL, fR, sw, stF:0, stT:0, stA:0}`;
  - `move = MMA.sim.M.IDLE`, or a move id from `def._ids[...]`;
  - `colr = {rim, glove, band}`.
- **Reference implementations:** `test/charsheet.html` and `test/hands.html`, plus the select-stage loop in ui.js (`selLoop`), which plays idle and fires the first special every 150 frames.

## Arenas

- `MMA.arenas[i] = {id, name, kind, draw}`. There are 6. `MMA.arenaById(id)` returns one by id.
- To pick an arena explicitly, pass `arena: index` to any `start*` call. Online play randomises it, or the host picks one of the two home arenas through `N.arenaPick`.

## Notation and the move list

- `MMA.ui.notation(str)` renders `'D,F+P'` as arrow and button chips.
- `MMA.ui.moveListHTML(def)` returns the move list markup:
  - Specials, super, Eclipse finisher, combos and normals.
  - Normals the character doesn't override are tagged `(engine default)` with `small.gen`.
  - It also lists rows for the ground strike and the clinch strikes.
- `MMA.ui.moveList()` opens the `#movelist` screen. Restyle it freely, but keep the `(engine default)` tag. The coordinator uses it to spot generic punches.

## In-fight hooks the HUD uses

- `U.hud(s, info)` handles health and stamina bars, the timer and round pips.
- `U.extras(s, info)` draws the `#meters` super-meter bars. In training it also draws the `#inputs` input display.
- `U.logSpecial(name)` keeps the training special log.
- `U.flash(txt)` shows round, FIGHT and ECLIPSE flashes.
- `U.tape(names, lv)` shows the tale of the tape. `U.results(s, info)` shows the result card.
- Touch: `U.touchControls(mode)` and `MMA.input.bindTouch(root)`.
  - The Special button is `.tb.s` with `data-sp`.
  - It calls `U.fireSpecial(pl)`: the super if the meter is full, otherwise the character's first special via `MMA.input.macro(pl, frames)`.

## Gore

Blood and cuts are removed. `MMA.renderer.gore` is a constant `false` that nothing reads, so the toggle can go.

## Eclipse and Mercy (engine side is done; these screen pieces are the UI agent's)

- **Move list.** Show `def.finisher.input` and the range: `def.finisher.range || 'close'`; `MMA.sim.ECL_RANGE` maps names to px. Add a row for Mercy Bow, input `B+Block`, "during the Eclipse window".
- **Training.** Add a "Practice Eclipse" option that calls `MMA.game.practiceEclipse()`. It puts the dummy straight into the dazed window and re-opens it after every attempt; the canvas card also shows the input and range in training.
- **HUD during the cinematic.** `body.eclipse-window` is set while the dazed window is open and `body.eclipse-cine` during the cinematic, stamp and Mercy (game.js sets both on each frame). Please hide or fade `#hud`, the meters and the touch controls under `.eclipse-cine`. The canvas draws "ECLIPSE THEM", the countdown, the stamp and the Mercy stamp itself.
- **Engine change to ui.js.** I made one minimal change in `U.hud`: the DOM KO/TKO card is blank while `s.ecl` is 1, 2, 4, 5 or 6. Otherwise it covered the canvas stamp. A timeout (`ecl` 3) still shows KO.
- **Results.** `s.p[i].st[MMA.sim.STAT.eclipse]` and `[...STAT.mercy]` count per fighter. Show "Eclipses" in the stats and, if `s.ecl` is 4 or 6, the method line "by Eclipse: <finisher.name>" or "by Mercy". `s.method` is still KO/TKO.
- **Known error.** `ui.js:488` in `U.init` throws on boot: `Cannot read properties of null (reading 'appendChild')`. A selector finds no element in the current index.html.

## Half-done or known issues

- **Select screen:**
  - It has a stage canvas, prev/next arrows, Fighter/Story/Moves tabs, a roster strip, swatches, swipe and keyboard support, and a Random option.
  - At 892x412 the stat bars in the info panel are clipped, because the roster strip and swatches take vertical space. It needs a compact layout for short landscape.
  - There's no separate arena select. Arenas default to the opponent's home arena. An arena picker would pass `arena` to `start*`.
- **Results card:** no character silhouettes yet. A small `drawFighter` in the WIN or KO pose would fit (`MMA.sim.M.WIN` / `M.KO`).
- **How to play:** the text predates specials, the super (Grab+Kick with a full meter), the Eclipse finisher (enter the finisher input within its range while the loser is dazed after the deciding KO; Back+Block for Mercy Bow) and dashes (F,F and B,B). It needs updating.
- **Pause menu:** the Move list button and the gore toggle are there and work.

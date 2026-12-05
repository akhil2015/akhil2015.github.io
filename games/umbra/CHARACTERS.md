# Umbra character API

Each fighter is one plugin file, `js/chars/<id>.js`, that calls `MMA.chars.register(def)`.
The engine owns every shared mechanic: the deterministic sim, poses and IK, the renderer, the AI and the UI.
A character file only supplies data, keyframes, small drawing functions and optional integer hooks.

**The complete reference character is `js/chars/brakka.js`.** Copy its structure.

## Rules for character files

- Only edit your own file: `js/chars/<id>.js`. Test outputs go in `test/chars/<id>/`.
- Wrap the file in an IIFE and start with `if (!MMA.chars) return;`.
- Gameplay numbers must be **integers**. That covers frame data, damage, reach, velocities, meter and stats. Pose keyframes and render data may be floats.
- Never use `Math.random`, `Date` or `performance` in hooks. Never keep state outside the provided `ctx`. Hooks run inside the rollback sim, so state kept anywhere else will desync online play.
- The roster order is fixed in `MMA.sim.ROSTER`. Your id must be one of: `brakka`, `linsao`, `duna`, `kestrel`, `ren`, `mara`, `jinx`, `sable`, `rook`, `hask`.
- Move names are local to your file, e.g. `BOTTLE_SWING`. They are registered as `<id>.<NAME>`.
- You can also reference engine moves by bare name: `JAB`, `CROSS`, `HOOK`, `BODY`, `UPPER`, `LKICK`, `BKICK`, `HKICK`, `KNEE`, `GRAB`, `SHOOT`.

## The def object

| field | type | meaning |
|---|---|---|
| `id` | string | Roster id (see above). |
| `name`, `style` | string | Display name and short style tag, e.g. "Pub brawler". |
| `homeArena` | string | Arena id from `js/arenas.js`: `peak`, `monastery`, `alley`, `crossing`, `pub` or `cellar`. |
| `color` | `'#rrggbb'` | Default accent colour (gloves, waistband, rim tint in menus). |
| `backstory` | string | 3–4 original sentences that tie the character to their home arena. |
| `weapon` | `null` or object | See [Weapons](#weapons). |
| `hands` | string or object | Hand style. See [Hands](#hands). |
| `gnp` | move id | Ground-and-pound strike animation (engine mechanics, your keys). Without it, characters with a weapon use the engine's weapon chop (`GNP_WR`/`GNP_WL`, weapon drawn) and others the engine punch. The move list marks engine defaults as "(engine default)". |
| `clinch` | `{P, K}` | Clinch strike animations replacing the engine elbow (`P`) and knee (`K`). Author them as keys over your stance; the sim keeps the engine timing (CELBOW s6 a3 r13, CKNEE s7 a3 r13). |
| `ai` | object | CPU style hints, read by the CPU. `range` is the preferred distance: px, or `'short'`, `'mid'` or `'long'`. `poke` (also `pokes`, `prefer`, `prefers`, `open`) is used at that range. `antiAir` fires when the opponent is airborne and close. `punish` is used on whiffed recovery. `zoning` is used when far away. `close` (or `closeUp`) is used when adjacent. `approach` closes distance. Each value is a move id, a special's move or name, a combo name, or an array of these. Normals are performed with their bound input. |
| `stats` | `{power, speed, reach, stamina, grapple}` | Percent multipliers, 100 = neutral. Keep each within 85–120. **power** scales damage. **speed** scales walk speed. **reach** scales every hitbox. **stamina** divides stamina cost. **grapple** affects clinch trips and beating sprawls. The select screen bars are drawn from these. |
| `physics` | object | See [Physics knobs](#physics-knobs). |
| `stance` | pose delta | Your guard. It is applied over GUARD for idle and walk, and it is also the base that all of **your own** moves' keyframes are deltas over, so a `null` key returns to your stance. Brakka's stance is wide with both fists up; his bottle is stowed (see `weapon.stow`). Engine block, duck, dash and hit-reaction poses are shifted onto your stance automatically. |
| `gait` | `{bob, sway, lean}` | Walk feel. `bob` is how far the hips rise per step in px (default 2.2). `sway` is the hip shift over the planted foot in px (default 2.5). `lean` is the extra spine lean while walking forward (default 0.03, 60% of it backward). |
| `idle` | `{len, keys, breathe}` | Custom idle cycle. `keys` are `[frame, delta, ease]` deltas over your `stance`, looped every `len` frames, e.g. a capoeira ginga rock. By default the engine adds breathing and stamina sag on top; `breathe:false` turns that off. While walking, the gait still runs over the cycle. |
| `trait` | `{name, desc, mods}` | Always-on modifier. `mods` is described in [Modifiers](#modifiers-mods). |
| `passive` | `{name, desc, mods}` | Conditional modifier. Implement the condition in `hooks`. |
| `hooks` | `{onHit, onHurt, onFrame}` | Optional deterministic integer callbacks. See [Hooks](#hooks). |
| `body` | object | Silhouette spec. See [Silhouette](#silhouette-body). |
| `normals` | map | Maps button and direction to a move. See [Inputs](#inputs-and-notation). |
| `combos` | array | `{name, input:'P,P,K', moves:['JAB','X','Y'], tip}`. |
| `specials` | array | `{name, input:'D,F+P', move, meter, tip}`. Give each character 3–4 specials. |
| `super` | object | `{name, move, meter:1000, tip}`. Input is always Grab+Kick pressed together. |
| `finisher` | object | `{name, input:'F,B,F,D+P', move, victim, tip, range, slow, cam}`. This is the "Eclipse". See [Eclipse finisher](#eclipse-finisher). |
| `moves` | map | `NAME -> move spec`. See [Move spec](#move-spec). |

### Physics knobs

All `physics` fields are integers.

| knob | default | meaning |
|---|---|---|
| `mass` | 85 | Body mass in kg, typically 60–140. Knockback is divided by it. In pushbox contact the heavier fighter shoves the lighter one. Heavier bodies also fall a little faster. |
| `height` | 100 | Display only, in percent. Mirrors `body.sc`. |
| `accel` | 6 | Walk acceleration in 1/16 px per frame². The engine brakes at twice this rate. Heavies use about 4, light fighters about 8. |
| `walk` | 41 | Maximum forward walk speed in 1/16 px per frame (41 ≈ 2.56 px/f). Back-walk is 86% of it. Dash speed derives from it. |
| `stance` | 24 | Half stance width in px: the planted lead foot sits this far in front of the body, the rear foot 3 px further behind. Heavies use about 30, light fighters about 22. |
| `balance` | 1000 | Hidden balance meter. Hits and blocked heavy hits drain it, and it recovers while neutral. At 0 the fighter is knocked down on a clean hit, or guard-broken (stagger) on a block. |

### Walking

The engine plays walking. The sim plants the feet, steps whichever foot trails furthest behind (so the feet alternate), and leads each step by the current velocity. The pose adds a body bob, a hip shift over the planted foot and shoulder counter-rotation from your `gait`. Speed comes from `physics.walk` and `physics.accel`. Customise the walk with `stance`, `gait` and `physics.stance`. The `WALK` and `WALK_BACK` rows of the contact sheet run the real sim, so they show your actual footwork.

### Modifiers (`mods`)

Every modifier is a percent, 100 = neutral. They multiply across trait and passive, and the result is copied into the sim state when the fight is created.

| key | applies to |
|---|---|
| `dmgDealt` | All damage this fighter deals. |
| `dmgTaken` | All damage this fighter takes. |
| `headTaken` / `bodyTaken` / `legTaken` | Damage taken per zone. |
| `walk` | Walk speed. |
| `reach` | Hitbox reach. |
| `cost` | Stamina cost of attacks. |
| `regen` | Stamina regeneration. |
| `meterGain` | Meter gained. |
| `chip` | Chip damage dealt on block. |
| `grapple` | Reserved. |
| `balance` | Balance damage taken (lower is sturdier). |
| `kdResist` | Knockdown chance against you (lower is better). |

### Hooks

Hooks are pure integer callbacks. Each call receives a **fresh** `ctx`. The engine reads back only the fields listed below, coerces them with `|0` and clamps them.

Input fields on every call:

| field | meaning |
|---|---|
| `frame` | Current frame. |
| `hp`, `sta`, `mt`, `bal` | Your health (0–1000), stamina (0–1000), meter (0–1000) and balance. |
| `ohp`, `osta` | Opponent's health and stamina. |
| `combo` | Your consecutive clean hits. The count resets 60 frames after your last hit, or when you get hit. |
| `air` | 1 if you are airborne. |
| `idle` | Frames you have been neutral. |
| `v` | `[4 ints]`. Your private persistent scratch values. They live in the state and the hash. Write back into `ctx.v`. |

Per-hook fields:

- **`onHit(ctx)`**: you landed a clean hit.
  - Every hook context also has `wallBack` / `wallFront` (px to the wall behind / in front), `dist` (px to the opponent), `y` (own height), `move` (current move name) and `mf` (move frame), e.g. to gate a wall-jump follow-up.
  - Inputs: `dmg`, `zone` (0 head, 1 body, 2 legs), `weapon`, `ctr` (counter hit).
  - Output: write `ctx.dmg`. It is clamped to 0..2×+10.
- **`onHurt(ctx)`**: you are about to be hit. Same inputs as `onHit`.
  - Write `ctx.dmg` to change the damage.
  - Set `ctx.evade = 1` to dodge the hit completely. Use this for "sway" evasion, and gate it on `ctx.v` or `ctx.frame` so the outcome is deterministic.
- **`onFrame(ctx)`**: called every fight frame. Optional outputs:

  | field | range |
  |---|---|
  | `staGain` | −50..50 |
  | `mtGain` | 0..20 |
  | `balGain` | −50..50 |
  | `hpGain` | 0..5 |

### Inputs and notation

- **Directions are relative to facing**: `F` forward, `B` back, `U` up, `D` down, plus diagonals `DF`, `DB`, `UF`, `UB`.
- **Buttons**: `P` punch, `K` kick, `G` grab, `B` block.
- **`normals` keys**: `P`, `FP`, `BP`, `DP`, `UP`, `K`, `FK`, `BK`, `DK`, `UK`, `G`, `FG`, `BG`, `DG`.
  - A key with a direction prefix means "button pressed while holding that direction".
  - A missing key falls back to the engine default: P JAB, FP CROSS, BP HOOK, DP BODY, UP UPPER, K LKICK, FK BKICK, BK HKICK, DK LKICK, UK KNEE, G/FG/BG GRAB, DG SHOOT.
  - Set a key to `null` to disable it, e.g. no takedowns: `DG: null`.
- **Specials and finisher** use a sequence plus a button: `'D,F+P'`, `'B,F+K'`, `'D,D+K'`, `'F,D,F+P'`, `'B,F+G'`, `'F,B,F,D+P'`.
  - The sim keeps the last 8 direction presses with their frame numbers. This history is part of the state.
  - Timing: the whole sequence must fit in 18 frames (26 when it has 3 or more tokens, 40 for the finisher). The button must come within 10 frames of the last direction.
  - Rolling through diagonals is forgiven: D, DF, F matches `D,F`.
  - The longest sequence is matched first.
- **Specials can cancel normals.** When a normal hit or was blocked, inputting a special during its recovery cancels into it.
- **Reserved inputs**:
  - `F,F` dashes and `B,B` backdashes, so don't use those as special sequences.
  - Grab+Kick together is the super.
- **Combos** are chained links.
  - `input: 'P,P,K'` with `moves: ['JAB','BOTTLE_SWING','STOMP_KICK']` means: during JAB's cancel window, P goes to BOTTLE_SWING; during BOTTLE_SWING's window, K goes to STOMP_KICK.
  - The cancel window runs from the last active frame to the end of the move.
  - A link may need a held direction: `'P,B+P,U+P'`. Direction-specific links take priority.
- **`MMA.sim.macro('D,F+P', face)`** returns the per-frame 8-bit inputs for a notation. Tests, the CPU and the touch Special button all use it.

### Move spec

Units:

- Frames are at 60 Hz.
- Distances are local px. One character is about 190 px tall, and the guard hip height is 86.
- Velocities are in **1/16 px per frame**.
- `+x` is toward the opponent (forward) and `+y` is up.

| field | meaning |
|---|---|
| `s`, `a`, `r` | Startup, active and recovery frames. The total `len = s+a+r`. |
| `hits` | `[[start, frames], ...]` for multi-hit moves. Each window can hit once. Use it instead of `s` and `a`. |
| `len` | For `type:'anim'` or `'victim'` moves (finisher clips): the length in frames. |
| `type` | Omit for an attack. `'stance'` is a counter stance, `'anim'` a finisher clip, `'victim'` the finisher victim clip. |
| `dmg` | Base damage. Engine moves use 35 (jab) to 150 (head kick). The engine scales damage to roughly ×0.38 at full stamina, then applies power and mods. Health is 1000. |
| `z` | Zone: 0 head (blocked standing, ducked under), 1 body (blocked high or low), 2 legs (must block low; airborne fighters are immune). |
| `reach` | Hitbox length in px from your body centre. The hit lands when the opponent's centre is within `reach × stats.reach% × mods.reach%`. Weapons simply use longer reach. |
| `hv` | Heaviness 0–2. Sets the hitstop length and the minimum reaction (0 flinch, 1 snap back, 2 stagger). |
| `kb` / `force` | Knockback. `force` is the impulse in 1/16 px/f given to a 100 kg body, and the result is divided by the defender's mass. `kb` is legacy px/f, where force = kb×16. |
| `body` | 1 = body-weight strike: your mass adds to the force. |
| `bal` | Balance damage. The default is dmg×2 + impulse. |
| `chip` | HP chipped through a block. |
| `mg` | Meter gained on hit. The default is 3× damage dealt. |
| `cost` | Stamina cost. Engine moves use 25–110. |
| `sd` | Stamina damage dealt to the opponent. |
| `leg` | Leg damage, which slows walking. |
| `step` | Forward px covered during startup. Suppressed when already close. |
| `motion` | `[[fromFrame, toFrame, vx16]]`. Body velocity segments, e.g. a rush `[[4,24,80]]` = 5 px/f. |
| `jump` | `[atFrame, vy16, vx16]`. Takes off with real gravity: about 0.45 px/f², a bit more for heavy bodies. The engine lifts the whole pose by the sim height, so author air keyframes ground-relative. The move's last frame holds until landing. |
| `inv` | `[from, to)` frames where you cannot be hit. |
| `vanish` | `[from, to)` frames where you are not drawn. Use it for teleports. |
| `tele`, `td` | At frame `tele`, reappear `td` px (default 64) behind the opponent, or in front if a wall is in the way. You are turned to face them. |
| `launch` | vy16 launch on a clean hit. The victim enters the juggle state: gravity, one floor bounce, then knockdown. Each extra juggle hit launches lower. Any clean hit on an airborne opponent juggles. |
| `pull` | On hit, drag the opponent to MINSEP + pull px in front of you and stagger them. Use it for a chain or whip pull. |
| `kd` | 1 = knock down on a clean hit. |
| `throw` | Command throw. 1 = takedown to the ground game, 2 = heave into a launch. It can't be blocked, but whiffs on airborne or invulnerable targets. `dmg` is applied. |
| `counter` | `{w:[from,to], riposte:'MOVE'}`. If struck during `w`, the attacker staggers and you start `riposte`. Absorbs projectiles. |
| `up` | Uppercut-type: beats a duck. |
| `aa` | Anti-air: counter-hit damage against airborne opponents. |
| `wpn` | 1 = weapon strike. Weapon vs weapon in the same frame clangs and both recoil. |
| `pl` | Feet: 1 planted (may step), 2 planted (no steps), 0 free (pose decides). |
| `proj` | Projectile. See [Projectiles](#projectiles). |
| `nowpn` | `[from, to)` frames where the weapon is hidden, e.g. after it is thrown. |
| `hits` per-window overrides | `hits: [[4,2],[10,2],[18,3,{launch:120, kd:1, dmg:90}]]`. A third element overrides any move field for that window only, so a final hit can launch or knock down without the earlier hits doing it. |
| `armor` | `[from, to, hits]`: inside that window of **this** move, up to `hits` incoming hits land their damage and balance loss but cause no reaction (event `armor`). Launchers, knockdowns (`kd`) and throws beat armour. |
| `pull` | On hit the victim is dragged to `pull` px in front of you and keeps moving toward you briefly. |
| `throw` | `1` takedown, `2` launch away, `3` over the back (suplex): the victim lands behind you, knocked down. |
| `hands` | Hand shape for this move: `'open'` or `{L:'palm', R:'fist'}`. See [Hands](#hands). |
| `trail` | Motion streak point: `FL` lead fist, `FR` rear fist, `AL`/`AR` ankles, `KL`/`KR` knees, `H` head, `W` weapon tip. |
| `path` | Victim clips only, render-side. `[[frame, dx, dy, rot, scale, alpha]]`, interpolated. `dx` is + toward where the victim faces (the winner). `dy` is + up. `rot` is in rad, + = falls backward. |
| `keys` | Keyframes, see below. |
| `base` | Optional deltas over GUARD that serve as the base for this move's keys. |

### Projectiles

`proj` is an object with these fields:

| field | meaning |
|---|---|
| `at` | Spawn frame. |
| `ret` | 1 = returns: turns back at half its `life` and is caught (removed) when it reaches you, hitting on the way out and back (events `projret`, `catch`). Only one of your projectiles exists at a time, so you can't throw again until it's back. |
| `x` | Spawn offset forward, in px. |
| `y` | Height in px. 0 = along the floor. Projectiles at 50 or above can be ducked. |
| `vx` | Speed in 1/16 px/f. |
| `life` | Frames before it expires. |
| `w` | Half-width hitbox in px. |
| `dmg`, `z`, `hv`, `kb`/`force`, `wpn` | As in the move spec. |
| `low` | 1 = ground wave: block low or be airborne. |
| `kind` | Engine drawers: `'bottle'`, `'orb'`, `'blade'`, `'wave'`, `'chain'`. |
| `draw(c, p, k)` | Optional custom drawer, render-only. |

Projectile rules:

- Each fighter can have one projectile in flight. The special won't fire while one is out.
- Opposing projectiles that overlap clash and both vanish.
- Blocking follows the zone rules.
- A counter stance absorbs a projectile.

### Keyframes and pose params

`keys: [[frame, deltaOrNull, ease], ...]`

- Each key is applied over GUARD (or over `base`). `null` means GUARD itself.
- Keys are sampled at fractional frames.
- `ease` applies to the segment that ends at that key: `'l'` linear, `'o'` ease-out (snappy impact), `'i'` ease-in (accelerating swing), `'io'` smooth (the default), `'b'` back-overshoot.
- Use ease-out on impact keys, hold for the active frames with a `'l'` key, and recover with `'io'`. Anticipation comes before the strike: load, then strike, then follow-through.

Every pose is solved with 2-bone IK. Local space is: origin on the floor under your sim x, `+x` forward, `+y` up.

| param | guard | meaning |
|---|---|---|
| `px`, `py` | 0, 86 | Hip position. `py` 86 is standing, 66 is deep crouch. |
| `sp` | 0.14 | Spine lean in rad, + forward. |
| `ch` | 0.06 | Extra chest lean. |
| `hn` | 0.16 | Head nod, + chin down. |
| `tw` | 0.18 | Shoulder twist: + brings the rear shoulder forward (cross), − the lead shoulder (jab or hook follow-through). |
| `hw` | 0.2 | Hip twist, same sign as `tw`. |
| `lh`, `rh` | [27,6], [14,4] | Lead and rear fist targets, relative to the neck base. |
| `le`, `re` | −1, −1 | Elbow bend direction: −1 down or tucked, +1 up or out (hooks). |
| `lr`, `rr`, `lu`, `ru` | 1 | Arm length scale and upper-arm scale. Use them for foreshortening, e.g. `lu:0.62` when the elbow points at the camera. |
| `lf`, `rf` | [25,7], [−27,7] | Lead and rear foot targets (ankle). Used only with weight `lw`/`rw`. |
| `lw`, `rw` | 0 | 0 = the foot stays where the sim planted it, 1 = the foot follows `lf`/`rf`. Kicks set it to 1. |
| `lp`, `rp` | 0, 0.35 | Heel lift or pivot 0..1. |
| `lt`, `rt` | 0 | Toe point 0..1, for kicks. |
| `lk`, `rk` | 1 | Knee bend direction. |
| `w1` | 0 | Weapon angle offset in rad, added to the forearm direction (staff: added to the hand-to-hand line). With `weapon.wAbs: 1` it is an absolute pose-space angle instead (0 = pointing forward, same convention as the forearm angle), so the weapon keeps its angle while the arm moves. |
| `w2` | 0 | Weapon aux 0..1. For a chain: extension, 0 hanging and 1 fully extended to `weapon.len`. |
| `w3` | 0 | Free weapon channel, interpolated like `w1`/`w2` and ignored by the engine and default drawers. Custom `weapon.draw`/`tip` read it from `J.p.w3` (e.g. Kestrel: 1 = both tanto joined at the pommels into one double blade). |
| `spin` | — | Not a pose value. Put it on a key to add signed full turns to `rot`, e.g. `{rot:0, spin:-1}`. Every later key in the move keeps the offset, so the body completes the spin instead of unwinding back. Blending into the next move takes the short way. |
| `rot` | 0 | Whole-body rotation about the hips in rad, + = counter-clockwise (head goes back). Use it for flips, spins and cartwheels. |

**Elbow bend.** The 2-bone IK picks the bend side from `le`/`re` (±1), but which way that reads depends on where the fist sits relative to the shoulder. For an elbow that points forward (uppercut, elbow strike, guard), use `re:-1`/`le:-1` with the fist above the shoulder. If an elbow flips mid-move, check whether the fist crossed the shoulder height between keys.

Victim clips may use `lw:1` and `rw:1` so the feet follow the keys.

### Weapons

`weapon: {kind, name, hand:'L'|'R', len, w, angle, accent, stow, draw(c, J, x, col), tip(J, x)}`

- **`kind`** selects an engine drawer:
  - `staff`: drawn through both fists, `len` = full length.
  - `bottle`, `stool`, `hatchet`, `blade`.
  - `cane`: a blade without a guard.
  - `twin`: a blade in each hand.
  - `chain`: hangs with sway and extends with `w2`.
- **`hand`** chooses which fist holds it: `'L'` lead, `'R'` rear.
- **`len`** is the length in px. **`angle`** is a fixed extra rotation.
- **`draw`** replaces the default drawer. It receives the solved skeleton `J` and must fill the current path with `c.fill()`. The engine sets the colour, because each part is drawn twice: rim pass first, then black.
- **`tip(J, x)`** returns `[x, y]` for the weapon tip in pose space. Give it whenever you supply a custom `draw`, so that `trail:'W'` and the prop check follow your drawer. The default tip comes from `kind`, `len`, `angle` and `w1`.
- **Trails**: `trail:'W'` follows the weapon tip.
- **Prop rule exception**: a cane or staff tip planted on the floor (y within about 5 px) in front of the hip is allowed in neutral poses.
- **`stow`**: `{at:'back'|'belt'|'shoulder', len, draw(c, J, x, col)}`. The weapon is carried on the body: back pocket, front belt or slung across the back. It is in the hand only during moves that use it: `wpn:1`, a projectile with `wpn` or a matching `kind`, or `hands:'grip'`. Brakka's bottle rides in his back pocket and comes out for the swing and the toss.

**Prop rule (all weapons and props).** In neutral (idle, walk, block, hit), nothing held may extend behind or below the hip line. A bottle, blade or chain hanging behind the hip reads as a **tail** in silhouette. Either stow the weapon, or hold it in front with the tip up. The contact sheet checks the IDLE, WALK and WALK_BACK frames: a failing frame gets a red border, a `PROP CHECK FAIL` label and an entry in `window.propFail`.

Body `parts` follow the same rule. Hang towels and sashes from the shoulders or keep them short; never let them dangle from the waist.

### Hands

The engine draws anatomical hands as part of the black silhouette. Each hand rotates with its forearm.

**Shape per hand**, chosen per move with `hands: 'open'` or `hands: {L:'open', R:'fist'}` in the move spec:

| Shape | Look | Default use |
|---|---|---|
| `fist` | Squarish block with a knuckle ridge, the thumb wrapped across the front and a tapered wrist | Strikes and guard |
| `open` | Palm, fingers grouped together, thumb out | Grabs, clinch, throws, reactions, KO |
| `knife` | Flat straight fingers with the thumb tucked | Knife-hand strikes |
| `palm` | Wrist bent back, heel of the palm forward, fingers up | Palm strikes |
| `claw` | Fingers hooked | Tiger claws, rakes |
| `grip` | Fist closed around the weapon handle | Automatic for whichever hand holds the weapon |

**Style per character**, set with `hands` on the def: `'wraps'` (default), `'mma'`, `'bare'` or `'gloves'`. You can also pass an object, e.g. `{style:'wraps', size:1.12, band:'#ff0', bands:2, shape:'knife', guard:'open'}`. `shape` is your default hand shape for everything (Sable: `'knife'`); `guard` is the shape used only outside strikes (Duna and Hask: `'open'` for hand-fighting, fists when they strike).

- `wraps`: colour bands over the knuckles and at the wrist.
- `mma`: fingerless gloves, with a padded back of the hand and a coloured cuff.
- `bare`: no colour at all, only the rim outline.
- `gloves`: boxing gloves.

The fighter colour appears only on the wraps or cuffs and in a thin rim outline around each hand, so a fist still reads when it crosses the body. There are no solid coloured circles. `body.hand` is an extra size multiplier.

Preview all shape and style combinations, plus close-ups of any of your moves, at `test/hands.html?c=<id>&moves=IDLE:0,MOVE:frame`.

### Silhouette (`body`)

**Proportions** (multipliers):

| key | meaning |
|---|---|
| `sc` | Overall height scale. |
| `sh` | Shoulder width. |
| `arm` | Arm thickness. |
| `leg` | Leg thickness. |
| `neck` | Neck thickness. |
| `hips` | Hip width. |
| `gut` | Belly bulge in px. |
| `fore` | Forearm thickness. |
| `rolled` | 1 = rolled-sleeve bulge below the elbow. |

**Built-in features** (set to 1 to enable):

- **Head**:
  - `beard` (1 short, 2 long, 3 thick and bushy)
  - `hair` (extra crown volume in px)
  - `knot` (top-knot)
  - `tail` (high ponytail)
  - `low` (low tied-back hair)
  - `dreads`
  - `mongkol` (headband with tails)
  - `ears` (cauliflower)
- **Clothes**:
  - `singlet` (straps in accent colour)
  - `top` (sports top band)
  - `pants` (0.5 to 1, loose flared trousers)
  - `gi` (open jacket skirt and belt, wide sleeves)
  - `wraps` (ankle wraps)

**`parts`**: `[{layer:'back'|'body'|'head'|'front', accent:bool, draw(c, J, x, col)}]` adds custom shapes such as coats, cloaks, hats, masks or props.

- Draw in local fighter space and call `c.fill()` on your path.
- `accent:true` parts get `col` (`{rim, glove, band}`) on the black pass, so you can set `c.fillStyle = col.glove`. On the rim pass `col` is null.
- `J` holds the joints:

  | joint | point |
  |---|---|
  | `P` | hips |
  | `W` | waist |
  | `N` | neck base |
  | `H` | head centre |
  | `SL`, `SR` | shoulders |
  | `EL`, `ER` | elbows |
  | `FL`, `FR` | fists |
  | `HL`, `HR` | hip joints |
  | `KL`, `KR` | knees |
  | `AL`, `AR` | ankles |

  It also has `J.a1`, `J.a2`, `J.a3` (spine, chest and head angles) and `J.p` (the pose params).
- `x` contains:
  - `f` (fighter state, read-only), `s` (state).
  - `sway:[sx, sy]`: lag from head motion for secondary motion, clamped to ±2.5.
  - `t`: time.
  - `B`: the body spec.
  - `head(hx, hy)`: head-local point, `hx` forward and `hy` up from the head centre.
  - Helpers: `limb`, `tube(c, pts, w0, w1)`, `circ`, `spline`, `add`.
- Props tied to a move can test `MMA.sim.MOVES[x.f.move].n === '<id>.<MOVE>'` (see Brakka's stool and table).

Every part must read in **pure black at a glance**. The rim light comes from the silhouette edge, so shape is what makes a character recognisable.

## Engine behaviour you get for free

- **Meter (0–1000)**: you gain it from dealing hits (3× damage), taking hits (2×) and blocks. Specials can cost meter (`meter`), and the super costs `super.meter`.
- **Physics**:
  - Walking accelerates and decelerates (it doesn't start or stop instantly).
  - Mass-based knockback and pushboxes.
  - Wall bounce on strong hits, and juggles with gravity.
  - One floor bounce, then a hard knockdown.
  - Whiffed heavy moves over-rotate.
  - Weapon clangs.
- **Hit reactions** scale with impulse vs mass and with zone:
  - Legs buckle (HITL).
  - Body folds (HITB, or a stagger if heavy).
  - Head: flinch (HITH), then snap back (HITHH), then stagger (STAG).
  - Balance break knocks down.
- **Eclipse finisher**: see [Eclipse finisher](#eclipse-finisher).
- **Training mode** (`opts.train`): infinite health and meter, the clock is frozen.

## Eclipse finisher

- **Setup.** When the deciding KO or TKO lands on a standing opponent, the loser does not drop. They stay up, dazed (`DAZED`, swaying, hands low), and the winner keeps control (they can walk). The lights drop to a spotlight, the crowd hushes, and the card "ECLIPSE THEM" shows with a countdown bar. The window is `S.ECL_WINDOW` = 240 frames (4 s).
- **Input.** Your `finisher.input`, entered after the first 20 frames, within `finisher.range` of the loser:
  - `range`: `'close'` (110 px, the default), `'mid'` (220 px), `'far'` (anywhere), or a number of px.
  - Out of range, the input is ignored. Walk in and try again.
- **Mercy Bow.** Back + Block during the window. The winner steps back, bows and turns away. The stamp reads "MERCY / THE BOW". It is an engine animation, so no character work is needed.
- **Timeout** (or no input): the loser collapses (`KO`).
- **Cinematic** (render-only, keyed to the sim frame, so rollback-safe):
  - On the input there's a 2-frame cut to black, then letterbox bars. The arena drops to near-black with a low rim of your `color`, and the lights flicker. A heavy boom plays, then silence.
  - `slow: [from, to]`: frames since the input that play at half speed (the key beat). Default `[40, 70]`.
  - `cam`: camera keys `[[frame, {zoom, pan, tilt, shake}], ...]`, in frames since the input, eased between keys.
    - `zoom` is a multiple of the fit zoom (1 = the normal framing, 1.6 = tight).
    - `pan`: 0 frames the midpoint between the fighters, 1 the victim, negative values go behind the winner.
    - `tilt` is in rad (keep within about ±0.05).
    - `shake` is the shake amplitude in px at that key.
    - Without `cam`, a generic push-in is used.
  - No blood and no dismemberment. The victim clip should fall, sink or fade into shadow.
- **Stamp.** After your `move` clip ends, "ECLIPSE" slams in with a sweep of your colour, then your finisher `name`, then "<WINNER> WINS".
- **Stats.** `S.STAT.eclipse` and `S.STAT.mercy` count them per fighter.
- **Clip physics.** `tele` teleports work inside finisher clips, and pushboxes are off during the clip, so you can pass through the victim.
- **Training.** `MMA.game.practiceEclipse()` (or `S.practiceEclipse(state, side)`) puts the dummy straight into the dazed window. It re-opens after every attempt, and the card shows the input and range.
- **Events** for audio and UI: `ko` (with `s.ecl === 1`), `eclipse`, `eclipseStamp`, `eclipseMiss`, `mercy`, `mercyStamp`, `turn`.

## Testing a character

1. Start a local server in `/home/akhil/umbra`, e.g. `python3 -m http.server 8816`. One is often already running on 8816.
2. **Contact sheet**: open `http://127.0.0.1:8816/test/charsheet.html?c=<id>`. It shows every move, 8 frames each, with frame data and the input labels.
   - Optional parameters: `&n=12` for more frames, `&moves=A,B` to pick moves.
   - Screenshot it headless with `test/run.sh "test/charsheet.html?c=<id>" test/chars/<id>/sheet.png "return window.propFail" 1530 <height>`, where height = 240 × number of rows. Sheets taller than 2400 px are captured at device scale 1 automatically. Set `DPR=1` to force that, or page with `&moves=`.
   - Run headless Chrome sequentially and never kill processes by name.
3. **Scripted test**: `node test/chartest.js <id> [opponentId]`. It checks that:
   - every special comes out from its real input sequence and connects (hit, block or throw; projectiles must spawn and connect);
   - every combo chains link by link;
   - the super fires with Grab+Kick and a full meter;
   - a KO opens the Eclipse window, your finisher input succeeds and plays out to END;
   - with no input the finisher does not happen;
   - rollback determinism holds (`selfTest` with save, JSON and load every 7 frames), as P1 and as P2.

   It must print `ALL PASS`.
4. **In game**: `index.html` loads every `js/chars/*.js`. From the browser console:
   - `MMA.game.startCPU(1, {p1:'<id>', p2:'brakka'})`
   - `MMA.game.startTraining('<id>')`

   Iterate on frame data until the move looks and feels right.

Use the spec to design moves that look human: weight shift and anticipation before the strike, hips and shoulders driving it, and a follow-through. Keep frame data in the ranges of the engine moves so balance holds.

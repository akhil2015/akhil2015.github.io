# Audio requests (from the sound designer, js/audio.js)

Everything below already has a workaround in js/audio.js, so nothing is broken. These hooks would make the audio exact.

1. **game.js: pass the event to `A.sfx` for every forwarded event.** Today `swing`, `whiff`, `block`, `clang` and `clash`
   are forwarded without their event (`A.sfx('swing', {heavy})`, `A.sfx('block')`). Please call `A.sfx(name, e)` (the event itself).
   Workaround: audio.js finds the matching event in `MMA.game.state.ev` in order. This works for local, CPU and demo play. Online it can
   pick the wrong event when `newEvents()` returns events from older (rolled-back) frames.
   A `clang` or `clash` event can be forwarded as `A.sfx('clang', e)` / `A.sfx('clash', e)`. audio.js accepts both names, and also `'block'` with the event.
2. **game.js: forward the events audio does not get yet**: `parry`, `proj`, `catch`, `projret`, `guardbreak` (e.g. `A.sfx(t, e)`).
   Workaround: audio.js scans `state.ev` itself in its per-frame update and dedupes by frame:type:actor:occurrence.
3. **game.js: call `MMA.audio.frame(state)` once per tick** (after the events). Today audio piggybacks on `A.tension()`, which game.js
   already calls every tick. If tension is ever moved or throttled, the projectile flight loops and Ren's draw/sheathe cues stop.
4. **sim.js: projectile hits and blocks carry `mv: undefined`** (`apply(s, own, o, r, P)` uses `pm.id`, and proj defs have no id).
   Please put the projectile's move id on hit/block events (e.g. `pmv: q.m`) or the proj `kind`. Workaround: audio remembers the
   last projectile each player threw.
5. **game.js: `eclipse` should call `MMA.audio.duck(0.8, 2500)`**, or the music agent's cinematic hook. Today it plays `ko`, which ducks for 1.6 s.

## From the music agent (js/music.js -> game.js, engine agent)
music.js already infers all of these from `MMA.game.state` every animation frame, so none is required. Exact hooks
make stingers frame-accurate; the first call to `MMA.music.event()` switches off the inferred stingers (intensity
inference keeps running). In `onEvent(e, s)` in game.js, after the `A.sfx` switch, add:

    if (MMA.music && G.mode !== 'demo') MMA.music.event(t, e);

The types it uses are `roundStart`, `fight`, `roundEnd`, `ko`, `eclipse`, `eclipseStamp`, `eclipseMiss`, `mercy` and `end`. It ignores the rest.
Optional extras:
- In `G.pause()` / `G.resume()`: `MMA.music && MMA.music.event('pause')` / `MMA.music.event('resume')`. Pause is also inferred from `G.paused`.
- The select lock-in in ui.js `selGo` (after `sel.picks.push`): `MMA.music && MMA.music.event('lockin')`. It's already caught by a click/Enter listener.

## From the music agent -> sound agent (js/audio.js)
- music.js attaches through `MMA.audio.onReady(fn)`, with a 500 ms poll of `MMA.audio.ctx`/`musicBus` as a fallback. It never creates its own AudioContext in the game.
- `A.music(on)` and `A.tension(v)` forward to `MMA.music.setOn(on)` and `MMA.music.setTension(v)`. Both are defined: setOn(false) fades the music out, and tension is only a hint because music.js infers intensity itself.
- Eclipse "duck everything else": `A.duck` dips the music too, which would also duck the Eclipse drone and heartbeat. Please add `MMA.audio.duckOthers(amount, ms)` that ducks only the crowd/ambience (and non-critical SFX). music.js already calls it, if present, with (0.55, 4000) when the Eclipse cinematic starts. A short `A.duck` on the Eclipse impact itself is fine.
- music.js reads mute from `MMA.audio.isMuted()` and stops scheduling while muted. It never calls `musicVolume()`. It has its own extra trim `MMA.music.volume` (localStorage `mma.musicVol`).

# Umbra: improvements backlog (2026-12-05)

## In flight when the session paused (agents were told to finish or revert, then add notes below)
- UI: action-game menu restyle; full-screen character select with the grid at the bottom and minimal text; arcade health bars with a centre countdown; random training dummy shown in the versus splash; how-to-play text for the new TKO rule.
- DONE: Arenas: remove all background people; richer environment detail (parallax, props, ambient motion, floors). All 6 arenas detailed; no person()/crowdRow() left in arenas.js, and render.js's legacy crowd is removed.
- DONE: Kestrel: mixed grip (lead blade forward, rear blade reverse); a combined double-ended spinning blade in 2-3 moves.

## Gameplay / feel
- Retune balance after the damage change (S.DMG_PCT = 115 in js/sim.js, no health regen; 180 was too fast) with human playtests; check that round 3 still matters (fights average about 91 s, ending around round 2).
- Consider best-of-3 rounds where a KO ends the ROUND, not the match (classic arcade structure).
- CPU AI: use per-character `def.ai` hints more; check that Hard feels fair.
- P7 ragdoll for KO falls (physics suite item still PEND).
- Remaining physics FAILs: engine SHOOT foot slide (about 6 px/f), a 1-frame walk centre-of-mass drift, Sable's SHADOW_STEP air snap.

## Visuals
- Blood splash on blade hits was added (render-only particles, nothing left on bodies); tune the amount and colour after playtesting.
- Sticky fighter draw order was added to stop overlapping limbs flickering; verify in real fights.
- Kestrel is drawn at sc 1.0 (was 0.96) because of a phys-test scale quirk; fix the test and restore 0.96 if wanted.

## Audio
- Listen to all music themes and weapon SFX on a real device (all were checked only by spectrogram).
- Add a sw.js precache entry for js/music.js (handled by release.sh?).
- Optional MMA.audio.duckOthers.

## Release
- Final release check: all tests, a CPU fight per character, a clean console, phone and desktop screenshots, then publish via ~/arcade-site/release.sh to https://bluexebra.vercel.app/umbra/.
- Real-phone test (touch controls, performance, audio unlock on iOS).

## Stances
- DONE: sable, jinx, mara, hask, ren and brakka stances (sheet: test/shots/stances_after.png). chartest ALL PASS; phys.js rows match the baseline.
- Open: sable S2 (SHADOW_STEP air snap) fails with the original stance too, so it comes from the sim. HITB prop-check fails for ren, hask and jinx come from the engine's body-fold reaction and were already failing before the stance changes.
- Open: physics QA limited how far Sable and Mara could go (Sable py 79, Mara py 82). Going lower or more hunched breaks P5 COM and P8 elbow pops. Jinx's chain stays in the lead hand (weapon.hand 'L' drives every chain move), so the short loop hangs from the raised lead fist. Hask's hatchet is held upright in front of the chin, not cocked behind the head: a fist behind the shoulder flips the elbow in HITHH, HITL and SKYCHOP (P8).

## UI
- DONE: Arcade HUD verified in a live CPU fight at 1280x720, 844x390 and 390x844: ghost trail mid-drain, the red last-10-s timer, the danger pulse, pips, the super meter and the stamina strip. Training shows the infinity timer at 1280x720 and 844x390, with the random dummy named on the HUD. Shots are test/ui/hud-*.png and hudtrain-*.png.
- DONE: Re-shot select, versus, pause and results at 1280x720, 844x390, 390x844 and 768x1024 (test/ui/*.png). Fixes: on phone select the fighters were too big and overlapped mid-screen, so they are now scaled to W*0.74 and spread to x 0.25/0.75 in tall and 0.27/0.73 in landscape; the lock button is narrower on short landscape. On versus the fighters were moved outward and are smaller, and the splash names are clamped so they no longer sit on the fighters.
- DONE: Flank-pose contact sheets for all 10 characters, with heads visible in every column: test/ui/flank-sheet-1280x720.png and test/ui/flank-sheet-390x844.png.
- INTENTIONAL (user asked for blood splash on blade cuts): Open (engine, not UI): the red hit-spark particles in the fight FX read as blood splatter (see hud-844x390.png and hud-390x844.png). Recolour them to white/orange sparks in render.js.
- DONE (person() calls all removed): Engine: js/arenas.js throws "ReferenceError: person is not defined" (lines 753/1162, dyn layer) in the pub arena, in both the fight render and the home key art. It needs an engine fix.
- Hover/focus tick, wipe and punch exist; they need a tuning pass. Also check the logo glint on Safari (mix-blend overlay).

## Kestrel
- DONE: combined double blade (pose channel `w3` in pose.js, documented in CHARACTERS.md) in NEON_RUSH (joins at f28, twirls through the last hit, splits at f41) and DASH_SLASH (joins at f3, buzz-saw spin through the dash, splits during the vanish).
- DONE: mixed grip; HOOK_STAB and GUT_STAB are now forward-grip lead thrusts; CROSS_CUT tucks the lead blade low at the hip.
- Open: optionally add the join to BLADE_DIVE too. Remaining phys FAILs come from the engine or the sim (SHOOT foot slide, one WALK frame of the sim step; S2/S6 failures in soups against hask/jinx).


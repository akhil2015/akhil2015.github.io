/* Sable: shadow assassin of the neon alley. Her shadow moves on its own and she can step through it.
   Unarmed: knife-hands, palm strikes and long hooking kicks, plus shadow tricks (teleport, clone feint, orb, sliding snare).
   Home arena: the alley. Character API: see CHARACTERS.md. */
(function () {
  'use strict';
  var MMA = window.MMA || (window.MMA = {});
  if (!MMA.chars) return;   // engine not loaded

  var ID = 'sable';
  var INK = '#050407';
  function mvIs(x, name) { var mv = MMA.sim.MOVES[x.f.move]; return !!mv && mv.n === ID + '.' + name; }
  function mfOf(x) { return (x.f.mq || 0) / 4; }
  function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  // a tapering shadow tendril from the floor point (bx, by) rising h px, curling with phase ph
  function tendril(c, x, bx, by, h, w, ph, lean) {
    var pts = [], n = 6;
    for (var i = 0; i <= n; i++) {
      var u = i / n;
      pts.push([bx + Math.sin(ph + u * 3.2) * 6 * u + lean * u * h * 0.4, by + h * u]);
    }
    x.tube(c, pts, w, 0.6); c.fill();
  }
  // shadow pool on the floor, centred at cx, half-width r
  function pool(c, cx, r, t) {
    if (r <= 0.5) return;
    c.beginPath(); c.ellipse(cx, 1.5, r, Math.max(1.5, r * 0.11), 0, 0, Math.PI * 2); c.fill();
    for (var i = 0; i < 5; i++) {
      var px = cx - r * 0.8 + r * 1.6 * i / 4, hh = r * 0.12 * (0.6 + 0.4 * Math.sin(t * 3 + i * 1.7));
      c.beginPath(); c.moveTo(px - 3, 1); c.quadraticCurveTo(px, 2 + hh * 2.2, px + 3, 1); c.closePath(); c.fill();
    }
  }
  // the opponent's distance in this fighter's local px (render only; falls back for the contact sheet)
  function oppDx(x, fb) {
    var s = x.s, f = x.f;
    if (!s || !s.p || !s.p[1 - f.i]) return fb;
    var FX = MMA.sim.FX || 256;
    return (s.p[1 - f.i].x - f.x) / FX * (f.face || 1) / ((x.B && x.B.sc) || 1);
  }

  MMA.chars.register({
    id: ID,
    name: 'Sable',
    style: 'Shadow assassin',
    homeArena: 'alley',
    color: '#8a5cff',
    backstory: 'Sable was a lookout for the card dens under the alley\'s neon until the night a sign shorted out and her shadow stayed lit when she did not. Since then it has walked a half-step behind her, then a half-step ahead, and lately it opens like a door. The dens pay her to settle debts nobody else can reach, and no one in the alley has seen her face under the hood. She only fights where the light is bad, which in the alley is everywhere.',
    weapon: null,
    hands: { style: 'bare', shape: 'knife' },   // open knife-hands by default; palm strikes use hands:'palm'
    stats: { power: 123, speed: 110, reach: 100, stamina: 102, grapple: 90 },
    physics: { mass: 66, height: 99, accel: 8, walk: 45, balance: 860, stance: 26 },
    // guard: low predatory crouch, weight forward and torso hunched, lead knife-hand reaching out at chin height,
    // rear hand cocked back by the hip ready to strike
    stance: { px: -3, py: 79, sp: 0.18, ch: 0.1, hn: 0.24, tw: 0.28, hw: 0.24, lh: [40, 8], le: -1, rh: [14, -12], re: -1, rp: 0.45 },
    gait: { bob: 1.5, sway: 1.5, lean: 0 },
    trait: { name: 'Shadowborn', desc: 'Her shadow feeds on the fight: +15% meter gain.', mods: { meterGain: 115 } },
    passive: {
      name: 'Living Shadow',
      desc: 'After half a second out of action on the ground, her shadow swallows the next hit completely. Recharges in 15 seconds (a violet wisp at her heel shows it is ready).',
      mods: {}
    },
    hooks: {
      // v[0] = Living Shadow cooldown (frames)
      onFrame: function (c) { if (c.v[0] > 0) c.v[0] = c.v[0] - 1; },
      onHurt: function (c) {
        if (c.v[0] === 0 && c.idle >= 30 && c.air === 0) { c.evade = 1; c.v[0] = 900; }
      }
    },
    ai: {   // hints (data only): keep mid range, zone with the orb, feint out of pressure, step behind blocked strings
      range: 96, zoner: 1, prefer: ['UMBRAL_ORB', 'SHADE_FEINT', 'SHADOW_STEP'], antiAir: 'RISING_PALM', punish: 'DARK_PALM',
      avoid: 'SHADOW_SWEEP and HEEL_DROP are slow: use them as reads, never in neutral'
    },
    body: {
      sc: 0.99, sh: 0.86, arm: 0.86, leg: 0.9, neck: 0.85, hips: 0.92, gut: 0,
      parts: [
        { // long split coat tails, lagging behind motion
          layer: 'back',
          draw: function (c, J, x) {
            var P = J.P, W = J.W, sw = x.sway[0], sy = x.sway[1], t = x.t;
            var kick = Math.max(0, (J.KR[1] - P[1]) * 0.15, (J.KL[1] - P[1]) * 0.15);
            // rear tail: long, swinging out behind
            var a = [W[0] - 9, W[1] + 2], b = [P[0] - 13, P[1] - 2];
            var tipX = P[0] - 26 - sw * 9 + Math.sin(t) * 1.4 - kick, tipY = P[1] - 66 + Math.abs(sw) * 4 + sy * 3 + kick;
            c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]);
            c.quadraticCurveTo(P[0] - 22 - sw * 4, P[1] - 34, tipX, tipY);
            c.lineTo(tipX + 8, tipY + 2);
            c.quadraticCurveTo(P[0] - 6 - sw * 3, P[1] - 30, P[0] + 2, P[1] - 18);
            c.lineTo(P[0] + 4, P[1] + 2); c.closePath(); c.fill();
            // second rear panel (split vent), slightly shorter, swings a beat later
            var t2x = P[0] - 14 - sw * 7 + Math.sin(t + 1.3) * 1.2, t2y = P[1] - 60 + Math.abs(sw) * 3;
            c.beginPath(); c.moveTo(P[0] - 6, P[1] + 2); c.quadraticCurveTo(P[0] - 12, P[1] - 30, t2x, t2y);
            c.lineTo(t2x + 9, t2y + 3); c.quadraticCurveTo(P[0] + 4, P[1] - 26, P[0] + 6, P[1] - 6); c.closePath(); c.fill();
            // front flap over the lead thigh
            var fx = P[0] + 15 - sw * 4, fy = P[1] - 44 + Math.abs(sw) * 2;
            c.beginPath(); c.moveTo(P[0] + 2, P[1] + 4); c.lineTo(P[0] + 12, P[1] + 2);
            c.quadraticCurveTo(P[0] + 16, P[1] - 20, fx, fy); c.lineTo(fx - 9, fy + 1);
            c.quadraticCurveTo(P[0] + 2, P[1] - 20, P[0] - 2, P[1] - 4); c.closePath(); c.fill();
          }
        },
        { // high coat collar standing up behind the neck
          layer: 'body',
          draw: function (c, J, x) {
            var N = J.N, a = J.a2, ct = [Math.sin(a), Math.cos(a)], cn = [Math.cos(a), -Math.sin(a)];
            var p0 = x.add(N, cn, -9, ct, -6), p1 = x.add(N, cn, -12, ct, 10), p2 = x.add(N, cn, -5, ct, 14), p3 = x.add(N, cn, 4, ct, 2), p4 = x.add(N, cn, 8, ct, -8);
            x.spline(c, [p0, p1, p2, p3, p4]); c.fill();
          }
        },
        { // hood with a trailing peak + flat angular mask; accent eye slit on the black pass
          layer: 'head', accent: true,
          draw: function (c, J, x, col) {
            var h = x.head, sw = x.sway[0];
            x.spline(c, [h(13.5, 9), h(9, 16.5), h(0, 18.5), h(-9, 16), h(-17 - sw * 2, 9), h(-21 - sw * 3, 0), h(-15, -10), h(-10, -16), h(-2, -12), h(-5, -2), h(2, 6), h(11, 6.5)]);
            c.fill();
            // mask: a flat plate with a sharp chin line jutting past the face
            c.beginPath(); c.moveTo.apply(c, h(9, 7)); c.lineTo.apply(c, h(13.6, 3)); c.lineTo.apply(c, h(13.2, -6));
            c.lineTo.apply(c, h(10.5, -12.5)); c.lineTo.apply(c, h(4, -10)); c.lineTo.apply(c, h(5, 2)); c.closePath(); c.fill();
            if (col) {
              c.fillStyle = col.glove;
              c.beginPath(); c.moveTo.apply(c, h(6, 2.6)); c.lineTo.apply(c, h(13.4, 1.8)); c.lineTo.apply(c, h(13.3, 0.4)); c.lineTo.apply(c, h(6.4, 1)); c.closePath(); c.fill();
            }
          }
        },
        { // shadow pools and tendrils for the shadow tricks
          layer: 'back',
          draw: function (c, J, x) {
            var mf = mfOf(x), t = x.t;
            if (mvIs(x, 'SHADOW_STEP')) {
              var r = mf < 22 ? 30 * clamp01((mf - 2) / 7) : 30 * clamp01(1 - (mf - 22) / 10);
              pool(c, 0, r, t);
              if (mf > 3 && mf < 10) for (var i = 0; i < 3; i++) tendril(c, x, -12 + i * 12, 0, 30 * clamp01((mf - 3) / 5), 4, t + i, 0);
            } else if (mvIs(x, 'SHADOW_SNARE')) {
              if (mf > 3 && mf < 24) { var rr = 34 * clamp01((mf - 3) / 6) * clamp01((24 - mf) / 6); c.beginPath(); c.ellipse(-20, 1.5, rr * 1.6, 3, 0, 0, Math.PI * 2); c.fill(); }
            } else if (mvIs(x, 'UMBRAL_REQUIEM')) {
              var rq = mf < 6 ? 34 * mf / 6 : mf < 20 ? 34 : 34 * clamp01(1 - (mf - 20) / 30);
              pool(c, 0, rq, t);
              if (mf < 18) for (var j = 0; j < 4; j++) tendril(c, x, -18 + j * 12, 0, 46 * clamp01(mf / 6), 4.5, t * 2 + j, (j - 1.5) * 0.2);
            } else if (mvIs(x, 'FIN')) {
              var vx = oppDx(x, 72);
              var pr = mf < 14 ? 0 : 44 * clamp01((mf - 14) / 24) * clamp01((136 - mf) / 16);
              pool(c, vx, pr, t);
              // tendrils climb the victim, then drag down with them
              var up = clamp01((mf - 30) / 26) * (1 - clamp01((mf - 80) / 30));
              if (up > 0) for (var k = 0; k < 5; k++) tendril(c, x, vx - 24 + k * 12, 0, (70 + (k % 2) * 40) * up, 5, t * 1.5 + k * 1.3, (k - 2) * -0.18);
              // a thread from her palm to their chest
              if (mf > 24 && mf < 84) { x.tube(c, [J.FL, [(J.FL[0] + vx) / 2, J.FL[1] - 6 + Math.sin(t * 4) * 3], [vx - 4, 128 - clamp01((mf - 60) / 24) * 60]], 2.6, 1.2); c.fill(); }
            }
          }
        },
        { // Living Shadow ready: a violet flame licking up from behind the rear heel
          layer: 'back', accent: true,
          draw: function (c, J, x, col) {
            if (!col || !x.f.cv || x.f.cv[0] !== 0 || (x.f.y | 0) > 0) return;
            var A = J.AR, t = x.t;
            c.fillStyle = col.glove; c.globalAlpha = 0.75;
            for (var i = 0; i < 3; i++) {
              var bx = A[0] - 8 + i * 5, h = 10 + 5 * Math.sin(t * 3 + i * 2.1);
              c.beginPath(); c.moveTo(bx - 3, 0); c.quadraticCurveTo(bx - 2 + Math.sin(t * 5 + i), h * 0.6, bx + Math.sin(t * 4 + i) * 2, h); c.quadraticCurveTo(bx + 2, h * 0.5, bx + 3, 0); c.closePath(); c.fill();
            }
            c.globalAlpha = 1;
          }
        },
        { // dark palm burst and the gathering orb
          layer: 'front',
          draw: function (c, J, x) {
            var mf = mfOf(x), t = x.t, i;
            if (mvIs(x, 'DARK_PALM') && mf >= 10 && mf < 20) {
              var F = J.FR, g = clamp01((mf - 10) / 3) * clamp01((20 - mf) / 6);
              for (i = 0; i < 7; i++) {
                var an = -1.2 + i * 0.4, L = (10 + (i % 2) * 9) * g;
                c.beginPath(); c.moveTo(F[0] + 4, F[1] + Math.sin(an) * 4); c.lineTo(F[0] + 8 + Math.cos(an) * L, F[1] + Math.sin(an) * L); c.lineTo(F[0] + 4, F[1] + Math.sin(an) * 4 + 3); c.closePath(); c.fill();
              }
              x.circ(c, F[0] + 6, F[1], 7 * g); c.fill();
            }
            if (mvIs(x, 'UMBRAL_ORB') && mf >= 3 && mf < 15) {
              var mx = (J.FL[0] + J.FR[0]) / 2 + 4, my = (J.FL[1] + J.FR[1]) / 2, rr = 3 + 8 * clamp01((mf - 3) / 10);
              x.circ(c, mx, my, rr); c.fill();
              for (i = 0; i < 4; i++) { var a2 = t * 6 + i * 1.57; x.circ(c, mx + Math.cos(a2) * rr * 1.3, my + Math.sin(a2) * rr * 1.3, 2); c.fill(); }
            }
          }
        },
        { // super afterimages: two shadow copies trailing behind her strikes
          layer: 'back', accent: true,
          draw: function (c, J, x, col) {
            if (!col || !mvIs(x, 'UMBRAL_REQUIEM')) return;
            var mf = mfOf(x); if (mf < 16 || mf > 52) return;
            var fade = clamp01((52 - mf) / 10);
            for (var g = 1; g <= 2; g++) {
              var dx = -18 * g - 4 * Math.sin(mf * 0.5 + g), dy = 2 * g;
              function o(p) { return [p[0] + dx, p[1] + dy]; }
              c.fillStyle = col.glove; c.globalAlpha = (0.42 - g * 0.13) * fade;
              x.tube(c, [o(J.P), o(J.W), o(J.N)], 11, 10); c.fill();
              x.circ(c, J.H[0] + dx, J.H[1] + dy, 11); c.fill();
              x.tube(c, [o(J.SL), o(J.EL), o(J.FL)], 5, 4); c.fill();
              x.tube(c, [o(J.SR), o(J.ER), o(J.FR)], 5, 4); c.fill();
              x.tube(c, [o(J.HL), o(J.KL), o(J.AL)], 7, 4); c.fill();
              x.tube(c, [o(J.HR), o(J.KR), o(J.AR)], 7, 4); c.fill();
            }
            c.globalAlpha = 1;
          }
        }
      ]
    },

    normals: {
      P: 'KNIFE_HAND', FP: 'DARK_PALM', BP: 'SPIN_BACKFIST', DP: 'GUTTER_PALM', UP: 'RISING_PALM',
      K: 'SNAP_KICK', FK: 'HOOK_KICK', BK: 'BACK_KICK', DK: 'SHADOW_SWEEP', UK: 'HEEL_DROP',
      G: 'GRAB', FG: 'GRAB', BG: 'GRAB', DG: null
    },
    combos: [
      { name: 'Lights Out', input: 'P,P,K', moves: ['KNIFE_HAND', 'DARK_PALM', 'HOOK_KICK'], tip: 'Spear-hand, step in with the dark palm, then hook the heel round their head. The kick whiffs if the palm pushed them too far.' },
      { name: 'Moonless Step', input: 'P,D+P,U+P', moves: ['KNIFE_HAND', 'GUTTER_PALM', 'RISING_PALM'], tip: 'High, low, then the rising palm. The last hit beats a duck.' }
    ],
    specials: [
      { name: 'Umbral Orb', input: 'D,F+P', move: 'UMBRAL_ORB', meter: 0, tip: 'Slow shadow orb at head height. It can be ducked; one shadow in flight at a time.' },
      { name: 'Shadow Step', input: 'D,B+K', move: 'SHADOW_STEP', meter: 100, tip: 'Sinks into her shadow and rises behind them with a palm to the skull. Invulnerable while gone; the sink is easy to read.' },
      { name: 'Shade Feint', input: 'D,B+P', move: 'SHADE_FEINT', meter: 0, tip: 'Her shadow lunges forward as a decoy while she slides back. Short range, light hit, drains stamina.' },
      { name: 'Shadow Snare', input: 'D,F+G', move: 'SHADOW_SNARE', meter: 0, tip: 'Low slide into a command grab that heaves them over. Cannot be blocked; badly punishable on a whiff.' }
    ],
    super: { name: 'Umbral Requiem', move: 'UMBRAL_REQUIEM', meter: 1000, tip: 'Grab + Kick with a full meter: vanishes, reappears behind and strikes four times with her shadows.' },
    finisher: { name: 'Undertow', input: 'B,F,B,D+P', move: 'FIN', victim: 'FIN_VICTIM', tip: 'After a standing KO, while they are dazed: her shadow pulls them down through the floor.' },

    moves: {
      // ---------- normals ----------
      KNIFE_HAND: {   // lead spear-hand: slightly longer and higher than a jab, fingertips first
        s: 5, a: 2, r: 12, dmg: 40, z: 0, reach: 90, cost: 22, hv: 0, kb: 2, trail: 'FL',
        keys: [
          [0, null],
          [3, { px: -2, py: 85, sp: 0.1, tw: 0.3, hw: 0.22, lh: [22, 8], hn: 0.2, rp: 0.45 }, 'io'],
          [5, { px: 6, py: 84, sp: 0.3, ch: 0.06, tw: -0.45, hw: -0.1, lh: [78, 15], lu: 1.02, rh: [12, 8], hn: 0.24, rp: 0.55 }, 'l'],
          [7, { px: 7, py: 84, sp: 0.31, ch: 0.06, tw: -0.48, hw: -0.1, lh: [80, 15], lu: 1.02, rh: [12, 8], hn: 0.24, rp: 0.55 }, 'l'],
          [12, { px: 3, py: 85, sp: 0.2, tw: 0.0, lh: [40, 8], rh: [14, 0], hn: 0.22, rp: 0.5 }, 'io'],
          [19, null, 'io']
        ]
      },
      DARK_PALM: { hands: { R: 'palm' }, pl: 2,   // rear palm heel from the hip at close range, shadow bursting off the palm: big push
        s: 10, a: 3, r: 18, dmg: 90, z: 1, reach: 80, cost: 50, step: 7, hv: 2, force: 150, body: 1, bal: 150, trail: 'FR',
        keys: [
          [0, null],
          [5, { px: -6, py: 79, sp: 0.04, ch: -0.04, tw: -0.15, hw: -0.1, rh: [6, -42], lh: [32, 12], hn: 0.24, rp: 0.3, lp: 0 }, 'io'],
          [8, { px: 2, py: 79, sp: 0.2, ch: 0.05, tw: 0.5, hw: 0.5, rh: [34, -30], lh: [18, 12], hn: 0.27, rp: 0.5 }, 'i'],
          [10, { px: 11, py: 79, sp: 0.36, ch: 0.1, tw: 1.1, hw: 1.0, rh: [68, -14], lh: [4, 12], rp: 0.7, lp: 0.1, hn: 0.3 }, 'l'],
          [13, { px: 12, py: 79, sp: 0.38, ch: 0.1, tw: 1.15, hw: 1.05, rh: [70, -15], lh: [4, 12], rp: 0.7, lp: 0.1, hn: 0.3 }, 'l'],
          [22, { px: 5, py: 83, sp: 0.24, tw: 0.5, hw: 0.45, rh: [34, -2], lh: [18, 9], rp: 0.55 }, 'io'],
          [31, null, 'io']
        ]
      },
      SPIN_BACKFIST: { pl: 2,   // turns her back, rear fist whips round knuckles-first at head height
        s: 12, a: 3, r: 19, dmg: 82, z: 0, reach: 96, cost: 55, step: 10, hv: 1, kb: 4, trail: 'FR',
        keys: [
          [0, null],
          [4, { px: 2, py: 84, sp: 0.18, tw: 0.45, hw: 0.4, lh: [26, 10], rh: [18, 6], hn: 0.22, lp: 0.2 }, 'io'],
          [8, { px: -2, py: 83, sp: 0.06, ch: 0.02, tw: -1.2, hw: -1.1, lh: [18, 10], rh: [-18, 16], hn: -0.1, lp: 0.55, rp: 0.35 }, 'io'],
          [10, { px: 3, py: 83, sp: 0.1, ch: 0.03, tw: -0.75, hw: -0.85, lh: [12, 9], rh: [26, 24], hn: 0.05, lp: 0.6, rp: 0.45 }, 'i'],
          [12, { px: 8, py: 83, sp: 0.16, ch: 0.04, tw: -0.25, hw: -0.55, rh: [72, 18], lh: [6, 8], hn: 0.2, lp: 0.6, rp: 0.55 }, 'l'],
          [15, { px: 9, py: 83, sp: 0.18, tw: -0.15, hw: -0.5, rh: [70, 14], lh: [6, 8], hn: 0.22, lp: 0.6, rp: 0.55 }, 'l'],
          [24, { px: 4, py: 85, sp: 0.18, tw: 0.3, hw: 0.3, rh: [44, 4], lh: [28, 8], lp: 0.3, rp: 0.45 }, 'io'],
          [34, null, 'io']
        ]
      },
      GUTTER_PALM: { hands: { L: 'palm' },   // drops under and drives the lead palm into the gut
        s: 7, a: 3, r: 14, dmg: 48, z: 1, reach: 84, cost: 30, hv: 0, kb: 2, sd: 40, trail: 'FL',
        keys: [
          [0, null],
          [4, { px: -3, py: 76, sp: 0.32, tw: 0.35, hw: 0.3, lh: [18, -2], rh: [12, 2], hn: 0.22, rp: 0.45 }, 'io'],
          [7, { px: 9, py: 71, sp: 0.55, ch: 0.1, tw: -0.5, hw: -0.2, lh: [66, -30], rh: [10, 6], hn: 0.3, rp: 0.6, lp: 0.1 }, 'l'],
          [10, { px: 10, py: 70, sp: 0.56, ch: 0.1, tw: -0.52, hw: -0.22, lh: [68, -31], rh: [10, 6], hn: 0.3, rp: 0.6, lp: 0.1 }, 'l'],
          [17, { px: 3, py: 77, sp: 0.32, tw: 0.0, lh: [34, -4], rh: [14, 0], rp: 0.5 }, 'io'],
          [24, null, 'io']
        ]
      },
      RISING_PALM: { hands: { R: 'palm' },   // knees dip, rear palm heel drives up under the chin: anti-air, beats a duck
        s: 8, a: 3, r: 19, dmg: 66, z: 0, reach: 76, cost: 40, hv: 1, kb: 3, up: 1, aa: 1, trail: 'FR',
        keys: [
          [0, null],
          [5, { px: -3, py: 72, sp: 0.36, ch: 0.06, tw: 0.5, hw: 0.25, rh: [16, -24], lh: [26, 8], hn: 0.26, rp: 0.45 }, 'io'],
          [8, { px: 11, py: 89, sp: 0.12, ch: -0.06, tw: 1.0, hw: 1.0, rh: [36, 42], lh: [12, 12], rp: 0.75, hn: -0.05 }, 'l'],
          [11, { px: 11, py: 90, sp: 0.1, ch: -0.08, tw: 1.05, hw: 1.05, rh: [34, 48], lh: [12, 12], rp: 0.75, hn: -0.1 }, 'l'],
          [20, { px: 4, py: 86, sp: 0.14, tw: 0.5, hw: 0.4, rh: [26, 12], rp: 0.55 }, 'io'],
          [30, null, 'io']
        ]
      },
      SNAP_KICK: {   // lead-leg oblique stamp to the knee, heel first, body leaning away
        s: 7, a: 2, r: 14, dmg: 40, z: 2, reach: 98, cost: 25, hv: 0, kb: 2, leg: 70, kick: 1, pl: 2, trail: 'AL',
        keys: [
          [0, null],
          [3, { px: -21, py: 86, sp: 0.06, tw: 0.3, hw: 0.35, lw: 1, lf: [24, 28], rp: 0, lh: [28, 10], rh: [14, 0], hn: 0.2 }, 'io'],
          [7, { px: -25, py: 86, sp: -0.1, ch: -0.04, tw: 0.35, hw: 0.55, lw: 1, lf: [68, 24], rp: 0, lh: [26, 12], rh: [12, 4], hn: 0.24 }, 'io'],
          [9, { px: -24, py: 86, sp: -0.11, ch: -0.04, tw: 0.35, hw: 0.55, lw: 1, lf: [69, 23], rp: 0, lh: [26, 12], rh: [12, 4], hn: 0.24 }, 'l'],
          [15, { px: -24, py: 86, sp: 0.06, tw: 0.25, lw: 1, lf: [34, 22], rp: 0 }, 'io'],
          [23, null, 'io']
        ]
      },
      HOOK_KICK: {   // lead leg chambers high, extends past the head line and the heel rakes back across the jaw
        s: 13, a: 3, r: 20, dmg: 92, z: 0, reach: 112, cost: 55, hv: 1, kb: 4, kick: 1, pl: 2, trail: 'AL',
        keys: [
          [0, null],
          [6, { px: -24, py: 88, sp: -0.06, ch: -0.04, tw: 0.5, hw: 0.7, lw: 1, lf: [26, 70], lt: 0.4, rp: 0, lh: [22, 14], rh: [10, 6], hn: 0.2 }, 'io'],
          [10, { px: -16, py: 90, sp: -0.32, ch: -0.08, tw: 0.6, hw: 0.95, lw: 1, lf: [56, 128], lt: 0.9, rp: 0, lh: [18, 16], rh: [4, 6], hn: 0.28 }, 'io'],
          [13, { px: -18, py: 90, sp: -0.48, ch: -0.1, tw: 0.45, hw: 0.85, lw: 1, lf: [54, 148], lt: 1, rp: 0, lh: [16, 16], rh: [2, 8], hn: 0.3 }, 'io'],
          [16, { px: -18, py: 90, sp: -0.48, ch: -0.1, tw: 0.4, hw: 0.8, lw: 1, lf: [40, 144], lt: 1, rp: 0, lh: [16, 16], rh: [2, 8], hn: 0.3 }, 'l'],
          [26, { px: -24, py: 87, sp: -0.08, tw: 0.3, hw: 0.4, lw: 1, lf: [36, 40], lt: 0.3, rp: 0 }, 'io'],
          [36, null, 'io']
        ]
      },
      BACK_KICK: {   // turns her back, looks over the shoulder, drives the rear heel straight through the body
        s: 14, a: 3, r: 22, dmg: 100, z: 1, reach: 110, cost: 60, hv: 2, force: 130, kick: 1, pl: 2, trail: 'AR',
        keys: [
          [0, null],
          [7, { px: 10, py: 84, sp: 0.3, ch: 0.05, tw: -1.1, hw: -1.2, rw: 1, rf: [0, 44], rt: 0, lp: 0, lh: [18, 14], rh: [8, 12], hn: 0.35 }, 'io'],
          [11, { px: 19, py: 86, sp: -0.15, ch: -0.05, tw: -1.15, hw: -1.3, rw: 1, rf: [50, 60], rt: 0, lp: 0, lh: [12, 16], rh: [2, 13], hn: 0.2 }, 'io'],
          [14, { px: 30, py: 88, sp: -0.6, ch: -0.1, tw: -1.2, hw: -1.4, rw: 1, rf: [106, 66], rt: 0, lp: 0, lh: [8, 18], rh: [-4, 14], hn: 0.1 }, 'io'],
          [17, { px: 30, py: 88, sp: -0.62, ch: -0.1, tw: -1.2, hw: -1.4, rw: 1, rf: [108, 66], rt: 0, lp: 0, lh: [8, 18], rh: [-4, 14], hn: 0.1 }, 'l'],
          [27, { px: 17, py: 86, sp: -0.1, tw: -0.4, hw: -0.4, rw: 1, rf: [21, 30], lp: 0, lh: [22, 10] }, 'io'],
          [39, null, 'io']
        ]
      },
      SHADOW_SWEEP: {   // drops to the floor and the rear leg scythes round at ankle height: knocks down
        s: 12, a: 4, r: 24, dmg: 52, z: 2, reach: 104, cost: 50, hv: 1, kb: 2, kd: 1, kick: 1, pl: 2, trail: 'AR',
        keys: [
          [0, null],
          [3, { px: 11, py: 74, sp: 0.35, ch: 0.06, tw: -0.2, hw: -0.2, lh: [28, -20], rh: [12, -16], lp: 0, rw: 1, rf: [-28, 18], rt: 0.3, hn: 0.15 }, 'io'],
          [6, { px: 4, py: 62, sp: 0.55, ch: 0.1, tw: -0.5, hw: -0.6, lh: [26, -50], rh: [8, -36], lp: 0, rw: 1, rf: [-40, 18], rt: 0.5, hn: 0.15 }, 'io'],
          [9, { px: 6, py: 58, sp: 0.52, ch: 0.09, tw: 0.0, hw: 0.3, lh: [28, -54], rh: [-4, -34], lp: 0, rw: 1, rf: [0, 18], rt: 0.8, hn: 0.12 }, 'io'],
          [12, { px: 6, py: 56, sp: 0.5, ch: 0.08, tw: 0.5, hw: 1.2, lh: [28, -56], rh: [-12, -30], lp: 0, rw: 1, rf: [62, 17], rt: 1, hn: 0.1 }, 'io'],
          [16, { px: 6, py: 56, sp: 0.5, ch: 0.08, tw: 0.6, hw: 1.3, lh: [28, -56], rh: [-14, -30], lp: 0, rw: 1, rf: [86, 18], rt: 1, hn: 0.1 }, 'l'],
          [22, { px: 4, py: 60, sp: 0.45, ch: 0.06, tw: 0.4, hw: 0.8, lh: [28, -40], rh: [0, -20], lp: 0, rw: 1, rf: [40, 22], rt: 0.6, hn: 0.12 }, 'io'],
          [31, { px: 11, py: 80, sp: 0.24, tw: 0.2, hw: 0.3, lh: [34, -2], rh: [14, -8], rw: 1, rf: [-29, 16], rt: -0.6, lp: 0, rp: 0.3 }, 'io'],
          [36, { px: -1, py: 82, sp: 0.2, tw: 0.1, hw: 0.15, lh: [40, 2], rh: [15, -9], rp: 0.35, lp: 0, rt: -0.6 }, 'io'],
          [40, null, 'io']
        ]
      },
      HEEL_DROP: {   // axe kick: straight leg rises above the head, then the heel chops down. Beats a duck.
        s: 15, a: 3, r: 22, dmg: 90, z: 0, reach: 100, cost: 60, hv: 2, kb: 3, up: 1, kick: 1, pl: 2, trail: 'AR',
        keys: [
          [0, null],
          [6, { px: 10, py: 85, sp: 0.08, tw: 0.4, hw: 0.5, rw: 1, rf: [44, 24], rt: 0.3, lp: 0, lh: [26, 12], rh: [10, 6], hn: 0.2 }, 'io'],
          [9, { px: 18, py: 88, sp: -0.15, ch: -0.05, tw: 0.6, hw: 0.8, rw: 1, rf: [84, 96], rt: 0.6, lp: 0, lh: [22, 14], rh: [0, 8], hn: 0.15 }, 'io'],
          [11, { px: 31, py: 90, sp: -0.4, ch: -0.1, tw: 0.8, hw: 1.0, rw: 1, rf: [55, 160], rt: 0.8, lp: 0, lh: [20, 16], rh: [-8, 8], hn: 0.1 }, 'io'],
          [13, { px: 17, py: 88, sp: -0.05, ch: -0.02, tw: 0.8, hw: 0.95, rw: 1, rf: [71, 130], rt: 0.6, lp: 0, lh: [24, 10], rh: [0, 4], hn: 0.2 }, 'io'],
          [15, { px: 14, py: 84, sp: 0.25, ch: 0.06, tw: 0.8, hw: 0.9, rw: 1, rf: [74, 70], rt: 0.2, lp: 0, lh: [24, 6], rh: [2, 0], hn: 0.35 }, 'l'],
          [18, { px: 14, py: 83, sp: 0.27, ch: 0.06, tw: 0.8, hw: 0.9, rw: 1, rf: [76, 56], rt: 0.2, lp: 0, lh: [24, 6], rh: [2, 0], hn: 0.36 }, 'l'],
          [26, { px: 10, py: 83, sp: 0.2, tw: 0.45, hw: 0.4, rw: 1, rf: [34, 20], rt: 0.2, lp: 0 }, 'io'],
          [33, { px: 13, py: 84, sp: 0.18, tw: 0.2, rw: 1, rf: [-29, 16], rt: -0.6, lp: 0, rp: 0.3 }, 'io'],
          [37, { px: 2, py: 84, sp: 0.18, tw: 0.1, rp: 0.35, rt: -0.6 }, 'io'],
          [40, null, 'io']
        ]
      },

      // ---------- specials ----------
      UMBRAL_ORB: {   // gathers darkness between the palms at the hip, pushes it out at head height
        s: 14, a: 1, r: 20, cost: 45,
        proj: {
          at: 14, x: 34, y: 104, vx: 84, life: 90, w: 12, dmg: 58, z: 0, hv: 1, kb: 3, kind: 'orb',
          draw: function (c, p, k) {
            var a = k.age, sp = a * 0.25;
            c.fillStyle = k.col.rim; c.globalAlpha = 0.55;
            c.beginPath(); c.arc(0, 0, 17 + Math.sin(a * 0.6) * 1.5, 0, Math.PI * 2); c.fill();
            c.globalAlpha = 1; c.fillStyle = INK;
            c.beginPath(); c.arc(0, 0, 14, 0, Math.PI * 2); c.fill();
            for (var i = 0; i < 5; i++) {   // trailing wisps curling behind
              var an = sp + i * 1.26, r = 15 + (i % 2) * 4;
              c.beginPath(); c.moveTo(Math.cos(an) * 10, Math.sin(an) * 10);
              c.quadraticCurveTo(Math.cos(an + 0.5) * r - 8, Math.sin(an + 0.5) * r, -20 - i * 4, Math.sin(a * 0.4 + i) * 6);
              c.quadraticCurveTo(Math.cos(an + 0.3) * r - 10, Math.sin(an + 0.3) * r - 3, Math.cos(an + 0.5) * 10, Math.sin(an + 0.5) * 10);
              c.closePath(); c.fill();
            }
            c.fillStyle = k.col.rim; c.globalAlpha = 0.9;
            c.beginPath(); c.arc(4, 2, 2.2, 0, Math.PI * 2); c.fill(); c.globalAlpha = 1;
          }
        },
        keys: [
          [0, null],
          [8, { px: -7, py: 80, sp: 0.02, ch: -0.02, tw: 0.55, hw: 0.4, lh: [18, -34], rh: [12, -36], le: -1, re: -1, hn: 0.3, rp: 0.35, lp: 0 }, 'io'],
          [14, { px: 9, py: 81, sp: 0.32, ch: 0.08, tw: 0.1, hw: 0.2, lh: [62, 14], rh: [56, 8], hn: 0.26, rp: 0.7 }, 'io'],
          [18, { px: 10, py: 81, sp: 0.33, ch: 0.08, tw: 0.1, hw: 0.2, lh: [63, 14], rh: [57, 8], hn: 0.26, rp: 0.7 }, 'l'],
          [26, { px: 4, py: 84, sp: 0.22, tw: 0.15, lh: [36, 10], rh: [24, 2], rp: 0.55 }, 'io'],
          [35, null, 'io']
        ]
      },
      SHADOW_STEP: {   // sinks into her shadow, gone, rises behind them with a palm to the back of the skull
        s: 27, a: 3, r: 16, dmg: 60, z: 0, reach: 80, cost: 60, hv: 1, kb: 3, trail: 'FR',
        inv: [7, 23], vanish: [10, 22], tele: 16, td: 56,
        keys: [
          [0, null],
          [5, { px: -2, py: 74, sp: 0.35, ch: 0.1, tw: 0.3, lh: [16, -10], rh: [10, -12], le: 1, re: 1, hn: 0.45, rp: 0.4 }, 'io'],
          [10, { px: 0, py: 64, sp: 0.5, ch: 0.12, lh: [16, -24], rh: [8, -26], hn: 0.5, rp: 0.5 }, 'i'],
          [22, { px: -4, py: 66, sp: 0.45, ch: 0.08, tw: 0.6, hw: 0.4, rh: [14, -24], lh: [22, 4], hn: 0.3, rp: 0.5 }, 'l'],
          [27, { px: 8, py: 88, sp: 0.1, ch: -0.05, tw: 1.05, hw: 1.0, rh: [50, 30], lh: [10, 12], rp: 1, hn: 0.05 }, 'o'],
          [30, { px: 9, py: 88, sp: 0.1, ch: -0.05, tw: 1.08, hw: 1.0, rh: [51, 31], lh: [10, 12], rp: 1, hn: 0.05 }, 'l'],
          [38, { px: 3, py: 85, sp: 0.15, tw: 0.4, rh: [24, 10], rp: 0.5 }, 'io'],
          [46, null, 'io']
        ]
      },
      SHADE_FEINT: { phys: { offBalance: [9, 26] },   // backward shuffle: COM trails the stepping foot
          // flings her shadow forward as a lunging decoy while she slides back out of range
        s: 9, a: 1, r: 22, cost: 40, motion: [[6, 24, -40]],
        proj: {
          at: 9, x: 22, y: 40, vx: 150, life: 26, w: 14, dmg: 36, z: 1, hv: 0, kb: 2, sd: 80, kind: 'orb',
          draw: function (c, p, k) {   // a lunging hooded silhouette made of shadow, fading as it travels
            var a = k.age, fade = Math.max(0, 1 - a / 28);
            c.save(); c.translate(0, -40);
            c.globalAlpha = 0.5 * fade; c.fillStyle = k.col.rim;
            c.beginPath(); c.ellipse(-8, 75, 34, 48, 0.35, 0, Math.PI * 2); c.fill();
            c.globalAlpha = 0.85 * fade; c.fillStyle = INK;
            c.lineCap = 'round'; c.strokeStyle = INK;
            c.lineWidth = 9; c.beginPath(); c.moveTo(4, 86); c.lineTo(30, 48); c.lineTo(46, 6); c.stroke();      // front leg lunging
            c.beginPath(); c.moveTo(-2, 86); c.lineTo(-30, 50); c.lineTo(-52, 14); c.stroke();                       // rear leg
            c.lineWidth = 7; c.beginPath(); c.moveTo(22, 132); c.lineTo(50, 132); c.lineTo(78, 136); c.stroke();     // reaching arm
            c.beginPath(); c.moveTo(4, 130); c.lineTo(-14, 112); c.lineTo(-4, 100); c.stroke();
            c.beginPath(); c.moveTo(-4, 80); c.quadraticCurveTo(4, 120, 22, 140); c.lineTo(10, 146); c.quadraticCurveTo(-14, 118, -16, 84); c.closePath(); c.fill();  // torso
            c.beginPath(); c.ellipse(30, 156, 12, 13, -0.3, 0, Math.PI * 2); c.fill();                                // hooded head
            c.beginPath(); c.moveTo(22, 160); c.lineTo(4, 170 + Math.sin(a * 0.7) * 3); c.lineTo(26, 166); c.closePath(); c.fill();
            for (var i = 0; i < 4; i++) {   // coat tails / smoke streaming behind
              var y0 = 84 - i * 6;
              c.beginPath(); c.moveTo(-10, y0 + 8); c.quadraticCurveTo(-40 - i * 8, y0 + Math.sin(a * 0.6 + i) * 8, -70 - i * 12, y0 - 18 + i * 4); c.quadraticCurveTo(-40, y0 - 6, -6, y0); c.closePath(); c.fill();
            }
            c.restore(); c.globalAlpha = 1;
          }
        },
        keys: [
          [0, null],
          [5, { px: -2, py: 82, sp: 0.2, tw: 0.55, hw: 0.4, lh: [12, 16], rh: [16, -6], hn: 0.25 }, 'io'],
          [9, { px: 5, py: 80, sp: 0.32, ch: 0.06, tw: -0.5, hw: -0.25, lh: [66, 4], rh: [8, 4], hn: 0.3 }, 'io'],
          [12, { px: -2, py: 84, sp: 0.14, tw: -0.3, hw: -0.1, lh: [56, 2], rh: [10, 4], hn: 0.22 }, 'io'],
          [17, { px: -4, py: 84, sp: 0.1, ch: -0.02, tw: -0.25, lh: [50, 2], rh: [10, 6], hn: 0.2 }, 'l'],
          [22, { px: -3, py: 82, sp: 0.14, tw: -0.1, lh: [46, 4], rh: [14, -4], lp: 0.05, rp: 0.3 }, 'io'],
          [32, null, 'io']
        ]
      },
      SHADOW_SNARE: { phys: { air: [3, 20] },   // glides on her shadow a hand's width above the floor
          // drops into a low slide on her own shadow, hooks them and heaves them over her shoulder
        s: 12, a: 4, r: 28, dmg: 95, reach: 70, cost: 60, throw: 2, pl: 0, motion: [[3, 12, 127]], trail: 'FL',
        keys: [
          [0, null],
          [3, { px: -4, py: 74, sp: 0.45, ch: 0.1, tw: 0.2, lh: [30, -8], rh: [16, -8], hn: 0.3, rp: 0.5, lw: 1, rw: 1, lf: [25, 15], rf: [-29, 18] }, 'io'],
          [8, { px: 2, py: 50, sp: 0.18, ch: 0.06, tw: -0.4, hw: 0.2, lh: [60, -22], rh: [-4, -48], hn: 0.2, lw: 1, rw: 1, lf: [60, 17], rf: [-18, 19] }, 'io'],
          [16, { px: 4, py: 48, sp: 0.18, ch: 0.06, tw: -0.4, hw: 0.2, lh: [64, -20], rh: [-4, -48], hn: 0.2, lw: 1, rw: 1, lf: [60, 17], rf: [-18, 19] }, 'l'],
          [18, { px: 3, py: 58, sp: 0.14, ch: 0.03, tw: -0.1, hw: 0.25, lh: [52, -6], rh: [12, -22], hn: 0.12, lw: 1, rw: 1, lf: [26, 14], rf: [-29, 15], rt: -0.6 }, 'io'],
          [20, { px: 2, py: 66, sp: 0.1, ch: 0.0, tw: 0.2, hw: 0.3, lh: [40, 10], rh: [26, 4], hn: 0.05, lw: 0, rw: 0 }, 'io'],
          [25, { px: 0, py: 80, sp: -0.15, ch: -0.08, tw: 0.6, hw: 0.5, lh: [14, 46], rh: [4, 48], hn: -0.1, rp: 0.4 }, 'io'],
          [32, { px: -5, py: 85, sp: -0.38, ch: -0.1, tw: 0.8, hw: 0.6, lh: [-16, 40], rh: [-24, 36], hn: -0.2, rp: 0.5 }, 'io'],
          [44, null, 'io']
        ]
      },

      // ---------- super ----------
      UMBRAL_REQUIEM: {   // melts into a pool, rises behind them, four strikes with shadow copies trailing each one
        hits: [[18, 3], [25, 3], [32, 3], [42, 4]], r: 22, dmg: 54, z: 0, reach: 86, cost: 0, hv: 1, kb: 2, trail: 'FL',
        inv: [0, 26], vanish: [6, 16], tele: 11, td: 52, motion: [[18, 46, 22]],
        keys: [
          [0, null],
          [5, { px: -2, py: 72, sp: 0.42, ch: 0.1, lh: [6, 4], rh: [2, 6], le: 1, re: 1, hn: 0.5, rp: 0.4 }, 'io'],
          [16, { px: -4, py: 70, sp: 0.45, tw: 0.4, lh: [20, 2], rh: [8, 4], hn: 0.3, rp: 0.4 }, 'l'],
          [18, { px: 8, py: 82, sp: 0.3, tw: -0.5, hw: -0.2, lh: [76, 14], rh: [10, 8], rp: 0.5, hn: 0.24 }, 'o'],
          [21, { px: 4, py: 82, sp: 0.25, tw: 0.4, hw: 0.3, lh: [28, 10], rh: [14, 4], rp: 0.4 }, 'io'],
          [25, { px: 10, py: 79, sp: 0.4, ch: 0.08, tw: 1.1, hw: 1.0, rh: [70, -6], lh: [6, 10], rp: 1 }, 'o'],
          [28, { px: 5, py: 80, sp: 0.3, tw: 0.1, hw: 0.1, lh: [22, 8], rh: [20, 2], rp: 0.5 }, 'io'],
          [32, { px: 8, py: 86, sp: 0.08, ch: -0.04, tw: -0.9, hw: -0.6, lh: [54, 34], le: 1, rh: [10, 8], lp: 1, rp: 0.3, hn: 0.05 }, 'o'],
          [36, { px: -3, py: 77, sp: 0.18, ch: 0.0, tw: 0.4, hw: 0.3, lh: [2, -22], rh: [-6, -24], hn: 0.3, rp: 0.3 }, 'io'],
          [42, { px: 12, py: 79, sp: 0.42, ch: 0.1, tw: 0.5, hw: 0.6, lh: [70, 10], rh: [64, 0], rp: 1, hn: 0.3 }, 'o'],
          [46, { px: 13, py: 79, sp: 0.43, ch: 0.1, tw: 0.5, hw: 0.6, lh: [71, 10], rh: [65, 0], rp: 1, hn: 0.3 }, 'l'],
          [56, { px: 5, py: 84, sp: 0.2, tw: 0.3, lh: [36, 8], rh: [26, 4], rp: 0.5 }, 'io'],
          [68, null, 'io']
        ]
      },

      // ---------- Eclipse finisher ----------
      FIN: {
        type: 'anim', len: 136, motion: [[0, 14, 16]],
        keys: [
          [0, null],
          [14, { px: 4, py: 86, sp: 0.1, ch: 0.0, tw: -0.1, lh: [30, 10], rh: [14, -14], hn: 0.25, rp: 0.2 }, 'io'],
          [26, { px: 8, py: 84, sp: 0.22, tw: -0.5, hw: -0.2, lh: [70, 16], rh: [12, -16], hn: 0.3, rp: 0.4 }, 'o'],
          [44, { px: 8, py: 84, sp: 0.22, tw: -0.5, hw: -0.2, lh: [71, 18], rh: [12, -16], hn: 0.3, rp: 0.4 }, 'l'],
          [60, { px: 2, py: 85, sp: 0.16, tw: -0.3, lh: [46, 44], le: 1, rh: [12, -16], hn: 0.05, rp: 0.3 }, 'io'],
          [78, { px: 5, py: 74, sp: 0.45, ch: 0.1, tw: -0.6, hw: -0.3, lh: [56, -40], rh: [10, -20], hn: 0.5, rp: 0.5 }, 'i'],
          [104, { px: 5, py: 74, sp: 0.46, ch: 0.1, tw: -0.6, hw: -0.3, lh: [54, -44], rh: [10, -20], hn: 0.52, rp: 0.5 }, 'l'],
          [136, { px: -2, py: 86, sp: 0.04, tw: 0.6, hw: 0.5, lh: [10, -8], rh: [12, -12], hn: 0.45, rp: 0.3 }, 'io']
        ]
      },
      FIN_VICTIM: {
        type: 'victim', len: 150,
        // [frame, dx, dy, rot, scale, alpha]: lifted onto the toes by the tendrils, then dragged down through the floor
        path: [[0, 0, 0, 0, 1, 1], [26, 0, 0, 0, 1, 1], [46, -2, 10, -0.08, 1, 1], [62, -2, 16, -0.1, 1, 1], [80, 0, -14, 0, 1, 0.92],
          [104, 0, -46, 0, 0.94, 0.5], [124, 0, -70, 0, 0.9, 0], [150, 0, -70, 0, 0.9, 0]],
        keys: [
          [0, { px: -4, py: 80, sp: 0.25, hn: 0.45, lh: [16, -30], rh: [4, -34] }],
          [30, { px: -2, py: 88, sp: -0.25, ch: -0.1, hn: -0.3, lh: [-20, -10], rh: [-30, -14], lw: 1, rw: 1, lf: [16, 10], rf: [-18, 12], lt: 1, rt: 1 }, 'io'],
          [60, { px: 0, py: 90, sp: -0.35, ch: -0.12, hn: -0.45, lh: [-34, 20], rh: [-40, 14], lw: 1, rw: 1, lf: [10, 14], rf: [-12, 14], lt: 1, rt: 1 }, 'io'],
          [90, { px: 0, py: 78, sp: 0.5, hn: 0.6, lh: [20, -50], rh: [10, -50], lw: 1, rw: 1, lf: [12, 6], rf: [-14, 6] }, 'io'],
          [150, { px: 0, py: 76, sp: 0.55, hn: 0.65, lh: [20, -52], rh: [10, -52], lw: 1, rw: 1, lf: [12, 6], rf: [-14, 6] }, 'io']
        ]
      }
    }
  });
})();

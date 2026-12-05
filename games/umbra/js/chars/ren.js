/* Old Ren: retired monastery swordsman. A cane that hides a blade: sheathed cane pokes and sweeps for normals,
   the blade only leaves the cane for specials. Patient, long-ranged, counter-heavy. Home arena: the monastery. */
(function () {
  'use strict';
  var MMA = window.MMA || (window.MMA = {});
  if (!MMA.chars) return;   // engine not loaded

  var PI = Math.PI, CANE_ANG = -2.6, CANE_LEN = 72, BLADE_LEN = 94;
  // Keys below author the cane with `ca`: its ABSOLUTE angle in degrees in local space (0 = forward, 90 = up, -90 = down,
  // +-180 = straight back). prepCane() converts it to the engine's forearm-relative w1 by solving the arm once at load time.
  // Moves during which the blade is out of the cane: [fromFrame, toFrame). Outside the window the cane is whole.
  var DRAWN = {
    'ren.IAIDO': [8, 30], 'ren.RIPOSTE': [1, 18], 'ren.CRESCENT': [12, 30], 'ren.PETALS': [9, 48], 'ren.FIN': [26, 100]
  };
  function curMove(x) { return x && x.f ? MMA.sim.MOVES[x.f.move] : null; }
  function drawnNow(x) {
    var mv = curMove(x), w = mv && DRAWN[mv.n], mf = (x && x.f && x.f.mq || 0) / 4;
    return !!(w && mf >= w[0] && mf < w[1]);
  }
  function isMove(x, n) { var mv = curMove(x); return !!(mv && mv.n === n); }
  function caneAng(J) { var F = J.FL, E = J.EL; return Math.atan2(F[1] - E[1], F[0] - E[0]) + (J.p.w1 || 0) + CANE_ANG; }

  function crook(c) {
    c.beginPath(); c.moveTo(-6, -2.6); c.quadraticCurveTo(-16, -2, -15, 6); c.quadraticCurveTo(-14, 11, -9.5, 11);
    c.lineTo(-9.5, 8); c.quadraticCurveTo(-11.5, 6, -10.5, 3.2); c.quadraticCurveTo(-9.5, 2.4, -6, 2.6); c.closePath(); c.fill();
  }
  // cane / blade drawer (fills in the colour the engine sets: rim pass, then black)
  function drawCane(c, J, x, col) {
    var F = J.FL, L = CANE_LEN;
    c.save(); c.translate(F[0], F[1]); c.rotate(caneAng(J));
    crook(c);
    if (!drawnNow(x)) {   // whole cane: slim shaft with a ferrule
      c.beginPath(); c.moveTo(-7, -2.5); c.lineTo(L - 3, -2.0); c.lineTo(L, -1.5); c.lineTo(L, 1.5); c.lineTo(L - 3, 2.0); c.lineTo(-7, 2.5); c.closePath(); c.fill();
      c.restore();
      return;
    }
    // drawn: grip, collar, then a long katana-curved blade (1.3x the shaft) with a bright edge and a glint at the tip
    var B = BLADE_LEN, fs = c.fillStyle;
    c.fillRect(-7, -2.8, 12, 5.6);
    c.fillRect(4, -4.2, 2.6, 8.4);
    c.beginPath();
    c.moveTo(6, -2.4); c.quadraticCurveTo(B * 0.55, -6.2, B - 8, -4.4); c.lineTo(B + 2, -1.2);
    c.quadraticCurveTo(B * 0.55, -1.2, 6, 2.2); c.closePath(); c.fill();
    if (col) {
      c.strokeStyle = col.rim; c.lineWidth = 1.6; c.lineCap = 'round';
      c.beginPath(); c.moveTo(9, 1.4); c.quadraticCurveTo(B * 0.55, -1.0, B, -1.4); c.stroke();
      c.fillStyle = '#fffaf0'; c.globalAlpha = 0.95;
      c.beginPath(); c.moveTo(B + 9, -1.2); c.lineTo(B + 2, 0.4); c.lineTo(B + 1, 7); c.lineTo(B, 0.4); c.lineTo(B - 7, -1.2);
      c.lineTo(B, -2.8); c.lineTo(B + 1, -9); c.lineTo(B + 2, -2.8); c.closePath(); c.fill();
      c.globalAlpha = 1; c.fillStyle = fs;
    }
    c.restore();
    // the empty shaft (scabbard) stays in the rear hand, pointing back and down
    var R = J.FR, sa = -2.6 + (J.a1 || 0) * 0.5;
    c.save(); c.translate(R[0], R[1]); c.rotate(sa);
    c.beginPath(); c.moveTo(-5, -2.8); c.lineTo(L - 4, -2.3); c.lineTo(L - 2, 0); c.lineTo(L - 4, 2.3); c.lineTo(-5, 2.8); c.closePath(); c.fill();
    c.restore();
  }
  function caneTip(J, x) {
    var a = caneAng(J), L = drawnNow(x) ? BLADE_LEN + 2 : CANE_LEN;
    return [J.FL[0] + Math.cos(a) * L, J.FL[1] + Math.sin(a) * L];
  }
  // wide crescent slash ribbon along the blade-tip arc (render-only, re-solves past poses).
  // CUTS: per move, the frame spans in which the blade sweeps through a cut; the ribbon covers the whole sweep so far
  // and lingers, fading, for 7 frames after it.
  var CUTS = {
    'ren.IAIDO': [[7, 12]], 'ren.RIPOSTE': [[0, 6]], 'ren.CRESCENT': [[12, 20]],
    'ren.PETALS': [[9, 13], [14, 17], [19, 22], [24, 27], [29, 34]]
  };
  function slashTrail(c, J, x, col) {
    if (!col || !MMA.pose || !MMA.pose.solve) return;
    var f = x.f, mv = curMove(x), cuts = mv && CUTS[mv.n]; if (!cuts) return;
    var mf = (f.mq || 0) / 4, w = null, i;
    for (i = 0; i < cuts.length; i++) if (mf >= cuts[i][0]) w = cuts[i];
    if (!w || mf > w[1] + 7) return;
    var fade = mf > w[1] ? Math.max(0, 1 - (mf - w[1]) / 8) : 1, outer = [], inner = [], k, q;
    var hi = Math.min(f.mq || 0, w[1] * 4), lo = w[0] * 4;
    for (var mq = hi; mq >= lo; mq -= 2) {
      var g = {}; for (k in f) g[k] = f[k];
      g.mq = mq; g.pm = f.move; g.pq = 0; g.bq = 64;
      var Jq = MMA.pose.solve(g, x.s), a = caneAng(Jq);
      outer.push(caneTip(Jq, { f: g }));
      inner.push([Jq.FL[0] + Math.cos(a) * BLADE_LEN * 0.45, Jq.FL[1] + Math.sin(a) * BLADE_LEN * 0.45]);
    }
    if (outer.length < 2) return;
    var fs = c.fillStyle, n = outer.length;
    c.globalAlpha = 0.45 * fade; c.fillStyle = col.rim;
    c.beginPath(); c.moveTo(outer[0][0], outer[0][1]);
    for (q = 1; q < n; q++) c.lineTo(outer[q][0], outer[q][1]);
    for (q = n - 1; q >= 0; q--) c.lineTo(inner[q][0], inner[q][1]);
    c.closePath(); c.fill();
    // bright core hugging the tip arc, thick at the blade and thinning toward the start of the cut
    c.globalAlpha = 0.9 * fade; c.fillStyle = '#fffaf0';
    c.beginPath(); c.moveTo(outer[0][0], outer[0][1]);
    for (q = 1; q < n; q++) c.lineTo(outer[q][0], outer[q][1]);
    for (q = n - 1; q >= 0; q--) { var t = 0.22 * (1 - q / n); c.lineTo(outer[q][0] + (inner[q][0] - outer[q][0]) * t, outer[q][1] + (inner[q][1] - outer[q][1]) * t); }
    c.closePath(); c.fill();
    c.globalAlpha = 1; c.fillStyle = fs;
  }

  // crescent-moon slash wave (custom projectile drawer)
  function drawCrescent(c, p, k) {
    var fl = 0.85 + 0.15 * Math.sin(k.t * 40);
    c.globalAlpha = 0.75; c.fillStyle = k.col.rim;
    c.beginPath(); c.moveTo(-2, 42); c.quadraticCurveTo(36, 0, -2, -42); c.quadraticCurveTo(22 * fl, 0, -2, 42); c.closePath(); c.fill();
    c.globalAlpha = 1; c.fillStyle = '#050407';
    c.beginPath(); c.moveTo(-4, 36); c.quadraticCurveTo(26, 0, -4, -36); c.quadraticCurveTo(12, 0, -4, 36); c.closePath(); c.fill();
    c.globalAlpha = 0.45;
    for (var j = 1; j < 4; j++) { c.beginPath(); c.moveTo(-4 - j * 9, 28 - j * 5); c.quadraticCurveTo(16 - j * 9, 0, -4 - j * 9, -28 + j * 5); c.quadraticCurveTo(4 - j * 9, 0, -4 - j * 9, 28 - j * 5); c.closePath(); c.fill(); }
    c.globalAlpha = 1;
  }

  // ---- convert absolute cane angles (`ca`, degrees) into forearm-relative w1, unwrapped so blends never spin ----
  function prepCane(stance, moves) {
    var POSE = MMA.pose, FX = MMA.sim.FX || 256, ok = !!(POSE && POSE.solve && POSE.ext);
    var f = { i: 0, x: 0, y: 0, vx: 0, face: 1, move: 0, mq: 0, fL: 24 * FX, fR: -27 * FX, stF: 0, stT: 0, stA: 0 };
    function w1For(base, d, prev) {
      var p = POSE.ext(base, d), J = POSE.solve(f, null, p);
      var fa = Math.atan2(J.FL[1] - J.EL[1], J.FL[0] - J.EL[0]);
      var w = d.ca * PI / 180 - fa - CANE_ANG;
      while (w - prev > PI) w -= 2 * PI;
      while (w - prev < -PI) w += 2 * PI;
      return w;
    }
    var sw = 2.6;
    if (ok && stance.ca != null) { try { sw = w1For(POSE.GUARD, stance, 2.6); } catch (e) { sw = 2.6; } }
    stance.w1 = sw; delete stance.ca;
    var base = ok ? POSE.ext(POSE.GUARD, stance) : null;
    for (var n in moves) {
      var ks = moves[n].keys; if (!ks) continue;
      var prev = sw;
      for (var i = 0; i < ks.length; i++) {
        var d = ks[i][1]; if (!d) { prev = sw; continue; }
        if (d.ca != null) {
          if (ok) { try { d.w1 = w1For(base, d, prev); } catch (e) { d.w1 = sw; } }
          delete d.ca;
        }
        if (d.w1 != null) prev = d.w1;
      }
    }
  }

  // guard: calm iaido-ready posture, upright but slightly stooped with soft knees; the cane rests low at the obi line,
  // crook in the lead hand, shaft angled gently forward like a sheathed sword, the rear hand resting by the handle
  var STANCE = { px: -3, py: 84, sp: 0.14, ch: 0.12, hn: 0.06, tw: 0.12, hw: 0.14, lh: [26, -34], le: -1, ca: 14, rh: [14, -32], re: -1, rp: 0.3 };
  var BACKHAND = { rh: [6, -32], re: -1 };   // rear hand stays behind the back in one-handed cane work
  // ground-top base (mounted), matching the engine's GTOP so the cane GNP blends cleanly
  var GTOP = { px: 18, py: 36, sp: 0.32, ch: 0.1, tw: 0.3, hw: 0.2, hn: 0.25, lh: [28, -6], le: -1, rh: [18, -2], re: -1, lw: 1, lf: [-6, 8], rw: 1, rf: [-14, 8], lp: 0.9, rp: 0.9, lt: 0, rt: 0 };
  function gt(d) { var o = {}, k; for (k in GTOP) o[k] = GTOP[k]; for (k in d) o[k] = d[k]; return o; }
  function bh(d) { var o = {}, k; for (k in BACKHAND) o[k] = BACKHAND[k]; for (k in d) o[k] = d[k]; return o; }

  var MOVES = {
    /* ---------------- normals: the cane never leaves its shaft ---------------- */
    CANE_POKE: {   // one-handed fencing jab: the cane drops level and slides out like a spear, other hand behind the back
      s: 6, a: 3, r: 13, dmg: 32, z: 0, reach: 100, cost: 30, step: 6, hv: 0, kb: 2, wpn: 1, trail: 'W',
      keys: [
        [0, null],
        [3, bh({ px: -5, py: 85, sp: 0.26, tw: 0.25, hw: 0.2, lh: [16, -20], ca: 6, hn: -0.02 }), 'io'],
        [6, bh({ px: 5, py: 84, sp: 0.36, ch: 0.1, tw: -0.5, hw: -0.25, lh: [56, -8], ca: 2, lp: 0, rp: 0.6, hn: 0.05 }), 'io'],
        [9, bh({ px: 6, py: 84, sp: 0.37, ch: 0.1, tw: -0.52, hw: -0.27, lh: [57, -9], ca: 1, rp: 0.6, hn: 0.05 }), 'l'],
        [15, bh({ px: 1, py: 85, sp: 0.34, tw: -0.1, lh: [36, -20], ca: 30 }), 'io'],
        [21, null, 'io']
      ]
    },
    CANE_THRUST: {   // two-handed lunge: rear palm drives the crook, the whole body behind the tip
      phys: { offBalance: [18, 26] },   // lunge recovery step after the 12px lunge
      s: 11, a: 3, r: 21, dmg: 56, z: 1, reach: 108, cost: 52, step: 12,   /* balance pass: was dmg 66 reach 112 r18 */ hv: 1, force: 70, sd: 60, wpn: 1, trail: 'W', body: 1,
      keys: [
        [0, null],
        [6, { px: -8, py: 83, sp: 0.18, tw: 0.5, hw: 0.4, lh: [4, -40], rh: [-10, -40], le: -1, re: -1, ca: -4, hn: 0.02, lp: 0.2, rp: 0.2 }, 'io'],
        [11, { px: 6, py: 76, sp: 0.55, ch: 0.12, tw: -0.2, hw: -0.15, lh: [52, -30], rh: [34, -30], re: -1, ca: -12, rp: 1, hn: 0.1 }, 'io'],
        [14, { px: 7, py: 75, sp: 0.57, ch: 0.12, tw: -0.24, hw: -0.18, lh: [54, -30], rh: [36, -30], re: -1, ca: -12, rp: 1, hn: 0.1 }, 'l'],
        [24, { px: 5, py: 82, sp: 0.4, tw: 0.05, lh: [34, -30], rh: [10, -36], re: -1, ca: 20, rp: 0.6 }, 'io'],
        [32, null, 'io']
      ]
    },
    TEMPLE_RAP: {   // overhead rap: cane lifted high over the shoulder, chopped down onto the crown (beats a duck)
      phys: { offBalance: [25, 33] },   // recovery step after the stepping chop
      s: 13, a: 3, r: 18, dmg: 82, z: 0, reach: 98, cost: 52, step: 8, hv: 1, kb: 3, up: 1, bal: 200, wpn: 1, trail: 'W',
      keys: [
        [0, null],
        [8, bh({ px: -6, py: 87, sp: 0.02, ch: -0.04, tw: 0.35, hw: 0.2, lh: [6, 34], le: -1, ca: 125, hn: -0.12, lp: 0.3, rp: 0.1 }), 'io'],
        [13, bh({ px: 10, py: 80, sp: 0.6, ch: 0.15, tw: -0.4, hw: -0.25, lh: [50, -12], le: -1, ca: -28, lp: 0, rp: 0.9, hn: 0.12 }), 'io'],
        [16, bh({ px: 11, py: 79, sp: 0.62, ch: 0.15, tw: -0.45, hw: -0.28, lh: [46, -22], ca: -48, rp: 0.9, hn: 0.14 }), 'l'],
        [26, bh({ px: 4, py: 84, sp: 0.4, tw: -0.1, lh: [34, -30], ca: 10 }), 'io'],
        [34, null, 'io']
      ]
    },
    SHIN_RAP: {   // tip flicked up, then snapped down across the shin
      s: 9, a: 3, r: 15, dmg: 40, z: 2, reach: 104, cost: 36, step: 5, hv: 0, kb: 1, leg: 110, wpn: 1, trail: 'W',
      keys: [
        [0, null],
        [5, bh({ px: -4, py: 84, sp: 0.3, tw: 0.35, hw: 0.25, lh: [18, -20], le: -1, ca: 85, hn: -0.02, rp: 0.3 }), 'io'],
        [9, bh({ px: 6, py: 78, sp: 0.62, ch: 0.12, tw: -0.5, hw: -0.25, lh: [44, -46], ca: -38, lp: 0.1, rp: 0.8, hn: 0.08 }), 'o'],
        [12, bh({ px: 6, py: 78, sp: 0.63, ch: 0.12, tw: -0.6, hw: -0.3, lh: [40, -52], ca: -48, rp: 0.8, hn: 0.08 }), 'l'],
        [19, bh({ px: 2, py: 84, sp: 0.42, tw: -0.1, lh: [32, -36], ca: 10 }), 'io'],
        [24, null, 'io']
      ]
    },
    RISING_CANE: {   // anti-air: tip dipped to the floor, then whipped up in a rising arc as the body straightens
      s: 8, a: 4, r: 18, dmg: 58, z: 0, reach: 88, cost: 40, step: 4, hv: 1, kb: 3, aa: 1, up: 1, wpn: 1, trail: 'W',
      keys: [
        [0, null],
        [4, bh({ px: -4, py: 80, sp: 0.42, tw: 0.3, hw: 0.2, lh: [22, -50], ca: -100, hn: -0.02, rp: 0.3 }), 'io'],
        [8, bh({ px: 9, py: 88, sp: 0.04, ch: -0.06, tw: -0.4, hw: -0.25, lh: [34, 26], le: -1, ca: 72, lp: 0.4, rp: 0.5, hn: -0.05 }), 'io'],
        [12, bh({ px: 9, py: 89, sp: 0.0, ch: -0.07, tw: -0.5, hw: -0.3, lh: [26, 40], ca: 98, lp: 0.5, rp: 0.5, hn: -0.08 }), 'l'],
        [22, bh({ px: 0, py: 86, sp: 0.2, lh: [28, -6], ca: 70 }), 'io'],
        [30, null, 'io']
      ]
    },
    PUSH_KICK: {   // old-man's teep: plants the cane tip for balance, leans back, the sole shoves the belly
      phys: { offBalance: [3, 19] },   // leans on the planted cane while the leg extends (cane = third support point)
      s: 9, a: 3, r: 16, dmg: 44, z: 1, reach: 100, cost: 40, step: 3, hv: 1, force: 150, sd: 50, pl: 2, kick: 1, trail: 'AL',
      keys: [
        [0, null],
        [5, bh({ px: -14, py: 88, sp: 0.04, lw: 1, lf: [22, 40], lk: 1, lh: [28, -54], ca: -86, hn: -0.04, rp: 0.2 }), 'io'],
        [9, bh({ px: -20, py: 89, sp: -0.22, ch: -0.04, lw: 1, lf: [72, 50], lt: -0.1, lh: [34, -60], ca: -98, hn: 0.02 }), 'o'],
        [12, bh({ px: -20, py: 89, sp: -0.23, lw: 1, lf: [73, 50], lh: [34, -60], ca: -98, hn: 0.02 }), 'l'],
        [19, bh({ px: -10, py: 87, sp: 0.1, lw: 1, lf: [19, 7], lh: [30, -50], ca: -80 }), 'io'],
        [28, null, 'io']
      ]
    },
    STAMP_KICK: {   // oblique stamp down onto the lead knee, braced on the planted cane
      phys: { offBalance: [3, 21] },   // braced on the planted cane: the cane tip is a third support point the COM test can't see
      s: 11, a: 3, r: 18, dmg: 52, z: 2, reach: 98, cost: 46, step: 6, hv: 1, kb: 2, leg: 150, pl: 2, kick: 1, trail: 'AL',
      keys: [
        [0, null],
        [6, bh({ px: -14, py: 89, sp: 0.02, tw: 0.3, hw: 0.4, lw: 1, lf: [14, 52], lk: 1, lh: [28, -54], ca: -88, hn: -0.04 }), 'io'],
        [11, bh({ px: -18, py: 84, sp: 0.04, tw: -0.1, hw: -0.2, lw: 1, lf: [64, 22], lt: -0.3, lh: [32, -58], ca: -82, hn: 0.04, rp: 0.5 }), 'o'],
        [14, bh({ px: -18, py: 83, sp: 0.05, lw: 1, lf: [64, 18], lt: -0.3, lh: [32, -58], ca: -82, hn: 0.04, rp: 0.5 }), 'l'],
        [19, bh({ px: -10, py: 85, sp: 0.1, lw: 1, lf: [15, 14], lh: [30, -54], ca: -80 }), 'io'],
        [22, bh({ px: -8, py: 86, sp: 0.15, lw: 1, lf: [15, 7], lh: [30, -48], ca: -70 }), 'io'],
        [32, null, 'io']
      ]
    },
    CANE_KNEE: {   // UK: engine KNEE numbers unchanged; braced on the planted cane, weight back over the rear foot, rear hand pulls the head into the knee
      s: 9, a: 4, r: 17, dmg: 90, z: 1, reach: 74, cost: 60, step: 12, hv: 1, kb: 3, up: 1, sd: 60, pl: 2, kick: 1, trail: 'KL',
      phys: { offBalance: [3, 22] },   // stepping knee: the 12px lunge carries the weight past the rear foot, braced on the cane
      keys: [
        [0, null],
        [5, { px: -12, py: 86, sp: 0.14, lw: 1, lf: [20, 30], lk: 1, lh: [28, -54], ca: -88, rh: [22, -14], re: -1, hn: -0.04 }, 'io'],
        [9, { px: -18, py: 85, sp: 0.02, ch: -0.02, lw: 1, lf: [36, 58], lt: 0.5, lk: 1, lh: [30, -56], ca: -92, rh: [34, -18], re: -1, hn: 0.04 }, 'o'],
        [13, { px: -18, py: 85, sp: 0.03, lw: 1, lf: [36, 58], lt: 0.5, lk: 1, lh: [30, -56], ca: -92, rh: [32, -20], re: -1, hn: 0.04 }, 'l'],
        [18, { px: -12, py: 85, sp: 0.1, lw: 1, lf: [9, 15], lh: [28, -54], ca: -88, rh: [16, -22], re: -1 }, 'io'],
        [21, { px: -10, py: 85, sp: 0.16, lw: 1, lf: [9, 7], lh: [28, -54], ca: -88, rh: [10, -28], re: -1 }, 'io'],
        [30, null, 'io']
      ]
    },
    CANE_WHEEL: {   // big backhand wheel: cane carried back past the ear, unwound with the hips at head height
      phys: { offBalance: [27, 35] },   // over-rotated recovery step after the full wheel
      s: 15, a: 3, r: 22, dmg: 92, z: 0, reach: 114, cost: 66, step: 8, hv: 2, kb: 4, wpn: 1, trail: 'W',
      keys: [
        [0, null],
        [6, bh({ px: -4, py: 86, sp: 0.25, tw: -0.4, hw: -0.3, lh: [20, 10], le: -1, ca: 120, hn: -0.02, lp: 0.2 }), 'io'],
        [11, bh({ px: -9, py: 85, sp: 0.08, tw: -1.0, hw: -0.7, lh: [-14, 26], le: -1, ca: 168, hn: -0.06, lp: 0.6, rp: 0.0 }), 'io'],
        [15, bh({ px: 9, py: 82, sp: 0.4, ch: 0.1, tw: 0.6, hw: 0.5, lh: [52, 4], le: -1, ca: 4, lp: 0, rp: 0.9, hn: 0.08 }), 'io'],
        [18, bh({ px: 11, py: 81, sp: 0.42, tw: 0.9, hw: 0.7, lh: [40, 2], le: -1, ca: -22, rp: 1, hn: 0.1 }), 'l'],
        [30, bh({ px: 3, py: 85, sp: 0.36, tw: 0.3, lh: [32, -30], ca: 20, rp: 0.6 }), 'io'],
        [40, null, 'io']
      ]
    },
    CANE_SWEEP: {   // drops low and reaps the ankles flat along the floor
      s: 14, a: 4, r: 22, dmg: 46, z: 2, reach: 110, cost: 56, step: 6, hv: 1, kb: 2, kd: 1, wpn: 1, pl: 2, trail: 'W',
      keys: [
        [0, null],
        [7, bh({ px: -6, py: 74, sp: 0.4, tw: 0.6, hw: 0.4, lh: [-6, -40], le: -1, ca: -165, hn: -0.02, rp: 0.6 }), 'io'],
        [14, bh({ px: 4, py: 64, sp: 0.62, ch: 0.12, tw: -0.6, hw: -0.4, lh: [44, -62], ca: -8, rp: 1, lp: 0, hn: 0.0 }), 'o'],
        [18, bh({ px: 4, py: 64, sp: 0.64, ch: 0.12, tw: -0.8, hw: -0.5, lh: [36, -64], ca: -4, rp: 1, hn: 0.0 }), 'l'],
        [30, bh({ px: 1, py: 78, sp: 0.4, tw: -0.2, lh: [30, -40], ca: 20, rp: 0.5 }), 'io'],
        [40, null, 'io']
      ]
    },

    /* ---------------- specials: the blade comes out ---------------- */
    IAIDO: {   // the draw: crook brought to the hip, the blade leaves the shaft in the strike itself
      phys: { offBalance: [15, 23] },   // lunge recovery: the sim steps the trailing foot in after the 14px lunge
      s: 9, a: 3, r: 28, dmg: 86, z: 0, reach: 134, cost: 70, step: 14, hv: 2, kb: 4, chip: 12, wpn: 1, trail: 'W',
      keys: [
        [0, null],
        [5, { px: -5, py: 80, sp: 0.4, ch: 0.08, tw: -0.35, hw: -0.15, lh: [4, -52], le: -1, ca: -162, rh: [-4, -54], re: -1, hn: 0.05, lp: 0.1, rp: 0.3 }, 'io'],
        [8, { px: 2, py: 75, sp: 0.42, tw: -0.45, hw: -0.25, lh: [40, -28], ca: -50, rh: [-10, -54], re: -1, hn: 0.05, rp: 0.6 }, 'i'],
        [9, { px: 7, py: 73, sp: 0.44, ch: 0.06, tw: -0.8, hw: -0.5, lh: [58, -8], le: -1, ca: 0, rh: [-24, -48], re: -1, rp: 1, hn: 0.02 }, 'o'],
        [12, { px: 8, py: 73, sp: 0.42, ch: 0.04, tw: -1.0, hw: -0.6, lh: [52, 14], le: -1, ca: 26, rh: [-26, -46], re: -1, rp: 1, hn: 0.0 }, 'l'],
        [14, { px: 8, py: 73, sp: 0.42, ch: 0.04, tw: -1.04, hw: -0.62, lh: [51, 16], le: -1, ca: 30, rh: [-26, -46], re: -1, rp: 1, hn: 0.0 }, 'l'],
        [22, { px: 6, py: 74, sp: 0.42, tw: -0.8, hw: -0.5, lh: [46, -20], ca: -32, rh: [-22, -48], re: -1, rp: 1, hn: 0.02 }, 'io'],
        [30, { px: 1, py: 79, sp: 0.38, tw: -0.4, lh: [6, -50], ca: -162, rh: [-4, -52], re: -1, rp: 0.6, hn: 0.04 }, 'io'],
        [38, null, 'io']
      ]
    },
    CRESCENT: {   // rising diagonal cut from the hip; the cut keeps going as a crescent wave
      s: 14, a: 1, r: 22, cost: 55, trail: 'W',
      proj: { at: 14, x: 44, y: 74, vx: 118, life: 70, w: 14, dmg: 46, z: 0, hv: 1, kb: 3, wpn: 1, kind: 'blade', draw: drawCrescent },
      keys: [
        [0, null],
        [7, { px: -6, py: 78, sp: 0.42, tw: -0.35, hw: -0.2, lh: [2, -54], le: -1, ca: -162, rh: [-6, -54], re: -1, hn: 0.06, rp: 0.3 }, 'io'],
        [10, { px: -2, py: 77, sp: 0.44, tw: -0.3, lh: [22, -48], ca: -140, rh: [-14, -52], re: -1, hn: 0.04, rp: 0.4 }, 'i'],
        [12, { px: 4, py: 80, sp: 0.3, tw: -0.6, hw: -0.35, lh: [38, -28], le: -1, ca: -55, rh: [-20, -48], re: -1, rp: 0.7, hn: 0.02 }, 'i'],
        [14, { px: 8, py: 82, sp: 0.12, ch: -0.04, tw: -0.9, hw: -0.5, lh: [46, 24], le: -1, ca: 52, rh: [-24, -46], re: -1, rp: 0.9, hn: -0.04 }, 'l'],
        [20, { px: 2, py: 85, sp: 0.08, tw: -1.0, hw: -0.55, lh: [36, 40], ca: 82, rh: [-24, -46], re: -1, rp: 0.9, hn: -0.06 }, 'l'],
        [25, { px: 6, py: 83, sp: 0.24, tw: -0.7, hw: -0.4, lh: [34, -8], le: -1, ca: -30, rh: [-14, -50], re: -1, rp: 0.7, hn: 0.0 }, 'io'],
        [30, { px: 4, py: 82, sp: 0.38, tw: -0.4, lh: [4, -50], ca: -162, rh: [-4, -52], re: -1, hn: 0.04 }, 'io'],
        [37, null, 'io']
      ]
    },
    MIRROR_POND: {   // parry stance: crook at the hip, thumb on the collar, weight sunk and perfectly still
      type: 'stance', len: 36, phys: { offBalance: [0, 1] },   // parry stance, not a strike: no weight transfer to measure
      cost: 30, counter: { w: [4, 24], riposte: 'RIPOSTE' },
      keys: [
        [0, null],
        [4, { px: -7, py: 78, sp: 0.3, ch: 0.04, tw: -0.4, hw: -0.25, lh: [6, -46], le: -1, ca: -162, rh: [-4, -52], re: -1, hn: 0.12, lp: 0.1, rp: 0.3 }, 'o'],
        [22, { px: -8, py: 77, sp: 0.31, ch: 0.04, tw: -0.42, hw: -0.26, lh: [7, -46], ca: -162, rh: [-5, -52], re: -1, hn: 0.14, rp: 0.3 }, 'l'],
        [30, { px: -5, py: 82, sp: 0.32, tw: -0.25, lh: [14, -40], ca: -80, rh: [-10, -48], re: -1, hn: 0.04 }, 'io'],
        [36, null, 'io']
      ]
    },
    RIPOSTE: {   // the answer to Mirror Pond: a flat draw-cut straight out of the parry
      s: 3, a: 3, r: 22, dmg: 84, z: 0, reach: 122, cost: 0, hv: 2, kb: 4, wpn: 1, trail: 'W', motion: [[0, 4, 40]],
      keys: [
        [0, { px: -8, py: 77, sp: 0.31, tw: -0.42, hw: -0.26, lh: [7, -46], le: -1, ca: -162, rh: [-5, -52], re: -1, hn: 0.14 }],
        [3, { px: 6, py: 74, sp: 0.44, tw: -0.9, hw: -0.55, lh: [52, -10], le: -1, ca: 6, rh: [-24, -48], re: -1, rp: 1, hn: 0.02 }, 'l'],
        [6, { px: 7, py: 74, sp: 0.42, tw: -1.05, hw: -0.6, lh: [50, 14], ca: 34, rh: [-26, -46], re: -1, rp: 1, hn: 0.0 }, 'l'],
        [8, { px: 7, py: 74, sp: 0.42, tw: -1.08, hw: -0.62, lh: [49, 16], ca: 38, rh: [-26, -46], re: -1, rp: 1, hn: 0.0 }, 'l'],
        [18, { px: 2, py: 79, sp: 0.4, tw: -0.5, lh: [6, -50], ca: -162, rh: [-4, -52], re: -1, rp: 0.6, hn: 0.04 }, 'io'],
        [28, null, 'io']
      ]
    },
    CROOK_TRIP: {   // flips the cane, reaches low with the crook, hooks the ankle and yanks it out
      s: 11, a: 3, r: 24, dmg: 70, reach: 96, cost: 50, throw: 1,
      keys: [
        [0, null],
        [6, bh({ px: -2, py: 82, sp: 0.45, tw: 0.3, lh: [38, -34], le: -1, ca: 120, hn: 0.0, rp: 0.3 }), 'io'],
        [11, bh({ px: 8, py: 72, sp: 0.78, ch: 0.12, tw: -0.2, lh: [54, -60], ca: 128, rp: 0.9, hn: 0.0 }), 'o'],
        [14, bh({ px: 8, py: 72, sp: 0.79, tw: -0.22, lh: [55, -62], ca: 128, rp: 0.9, hn: 0.0 }), 'l'],
        [22, bh({ px: -8, py: 85, sp: 0.0, ch: -0.05, tw: 0.4, hw: 0.3, lh: [10, -16], le: -1, ca: 110, lp: 0.4, hn: -0.05 }), 'o'],
        [38, null, 'io']
      ]
    },

    /* ---------------- super ---------------- */
    PETALS: {   // Hundred Petals: glides in drawing, five cuts alternating rising and falling, then the slow sheathe
      phys: { offBalance: [16, 44] },   // gliding cuts: the trailing foot is stepping (sim step), weight falls onto it
      hits: [[12, 3], [17, 3], [22, 3], [27, 3], [33, 4]], r: 28, dmg: 42, z: 0, reach: 122, cost: 0, hv: 1, kb: 2, wpn: 1, trail: 'W',
      motion: [[6, 34, 44]], inv: [0, 12],
      keys: [
        [0, null],
        [6, { px: -6, py: 76, sp: 0.44, tw: -0.4, hw: -0.2, lh: [4, -52], le: -1, ca: -162, rh: [-4, -54], re: -1, hn: 0.08, rp: 0.4 }, 'io'],
        [9, { px: 4, py: 74, sp: 0.44, tw: -0.6, hw: -0.3, lh: [30, -32], le: -1, ca: -60, rh: [-14, -52], re: -1, rp: 0.7, hn: 0.05 }, 'i'],
        [12, { px: 4, py: 73, sp: 0.44, tw: -0.9, hw: -0.5, lh: [54, -6], le: -1, ca: 4, rh: [-24, -48], re: -1, rp: 1, hn: 0.02 }, 'o'],
        [15, { px: 2, py: 78, sp: 0.3, tw: -0.5, hw: -0.3, lh: [40, 22], le: -1, ca: 100, rh: [-18, -46], re: -1, rp: 0.8, hn: -0.02 }, 'io'],
        [17, { px: 5, py: 75, sp: 0.5, tw: -0.8, hw: -0.4, lh: [50, -14], le: -1, ca: -40, rh: [-20, -46], re: -1, rp: 1, hn: 0.08 }, 'l'],
        [20, { px: 2, py: 76, sp: 0.42, tw: -0.3, hw: -0.1, lh: [30, -26], le: -1, ca: -150, rh: [-16, -46], re: -1, rp: 0.7, hn: 0.06 }, 'io'],
        [22, { px: 5, py: 80, sp: 0.24, tw: -0.8, hw: -0.45, lh: [48, 12], le: -1, ca: 50, rh: [-22, -46], re: -1, rp: 1, hn: -0.02 }, 'l'],
        [25, { px: 2, py: 80, sp: 0.2, tw: -0.4, hw: -0.2, lh: [34, 30], le: -1, ca: 115, rh: [-16, -46], re: -1, rp: 0.8, hn: -0.04 }, 'io'],
        [27, { px: 5, py: 75, sp: 0.5, tw: -0.75, hw: -0.4, lh: [52, -10], le: -1, ca: -22, rh: [-22, -46], re: -1, rp: 1, hn: 0.08 }, 'l'],
        [30, { px: 1, py: 75, sp: 0.44, tw: -0.3, hw: -0.1, lh: [30, -28], le: -1, ca: -150, rh: [-14, -50], re: -1, rp: 0.7, hn: 0.06 }, 'io'],
        [33, { px: 8, py: 72, sp: 0.46, ch: 0.06, tw: -1.0, hw: -0.6, lh: [58, -2], le: -1, ca: 6, rh: [-26, -46], re: -1, rp: 1, hn: 0.02 }, 'io'],
        [37, { px: 9, py: 71, sp: 0.45, tw: -1.1, hw: -0.65, lh: [54, 16], le: -1, ca: 32, rh: [-26, -46], re: -1, rp: 1, hn: 0.0 }, 'l'],
        [48, { px: 4, py: 78, sp: 0.42, tw: -0.5, lh: [4, -50], le: -1, ca: -162, rh: [-4, -52], re: -1, rp: 0.7, hn: 0.04 }, 'io'],
        [61, null, 'io']
      ]
    },

    /* ---------------- ground and clinch: the cane, never the fists ---------------- */
    GNP_CANE: {   // mounted: both hands raise the cane tip-down, then drive the ferrule into the body below
      type: 'anim', len: 24,
      keys: [
        [0, gt({ lh: [26, -4], rh: [18, -2], re: -1, ca: -60 })],
        [5, gt({ py: 44, sp: 0.1, tw: 0.1, hn: 0.15, lh: [14, 30], le: -1, rh: [8, 26], re: -1, ca: -84 }), 'io'],
        [9, gt({ py: 36, sp: 0.7, ch: 0.12, tw: 0.4, hn: 0.4, lh: [40, -44], le: -1, rh: [32, -38], re: -1, ca: -86 }), 'io'],
        [11, gt({ py: 35, sp: 0.72, ch: 0.12, tw: 0.42, hn: 0.42, lh: [41, -48], le: -1, rh: [33, -42], re: -1, ca: -86 }), 'l'],
        [24, gt({ lh: [26, -4], rh: [18, -2], re: -1, ca: -60 }), 'io']
      ]
    },
    CLINCH_CROOK: {   // clinch P: cane reversed, the crook end rammed up into the jaw
      type: 'anim', len: 22,
      keys: [
        [0, null],
        [3, { px: -2, sp: 0.28, tw: 0.3, lh: [6, -10], le: -1, ca: 175, rh: [10, 2], re: -1, hn: 0.0 }, 'io'],
        [7, { px: 3, sp: 0.4, tw: -0.5, hw: -0.3, lh: [30, 8], le: -1, ca: 168, rh: [12, 4], re: -1, hn: 0.1, lp: 0.6 }, 'io'],
        [9, { px: 3, sp: 0.4, tw: -0.52, hw: -0.3, lh: [31, 9], ca: 168, rh: [12, 4], re: -1, hn: 0.1, lp: 0.6 }, 'l'],
        [22, null, 'io']
      ]
    },
    CLINCH_BAR: {   // clinch K: both hands on the shaft, the cane driven across the face like a bar
      type: 'anim', len: 23,
      keys: [
        [0, null],
        [4, { px: -3, sp: 0.2, tw: 0.2, lh: [8, -6], le: -1, ca: -150, rh: [4, -14], re: -1, hn: 0.05 }, 'io'],
        [8, { px: 4, sp: 0.45, ch: 0.1, tw: 0.0, lh: [32, 10], le: -1, ca: -172, rh: [26, 10], re: -1, hn: 0.15, rp: 0.8 }, 'io'],
        [10, { px: 4, sp: 0.46, ch: 0.1, lh: [33, 9], ca: -172, rh: [27, 9], re: -1, hn: 0.15, rp: 0.8 }, 'l'],
        [23, null, 'io']
      ]
    },

    /* ---------------- Eclipse finisher ---------------- */
    FIN: {   // The Moment After: stillness, one unseen draw (only its end is ever visible), the slow sheathe, the click
      type: 'anim', len: 140, vanish: [25, 30],
      keys: [
        [0, null],
        [14, { px: -5, py: 81, sp: 0.38, tw: -0.35, hw: -0.2, lh: [4, -52], le: -1, ca: -162, rh: [-4, -54], re: -1, hn: 0.1, rp: 0.3 }, 'io'],
        [25, { px: -7, py: 76, sp: 0.42, tw: -0.4, hw: -0.22, lh: [4, -50], ca: -162, rh: [-4, -54], re: -1, hn: 0.16, rp: 0.4 }, 'io'],
        [30, { px: 15, py: 70, sp: 0.4, ch: 0.04, tw: -1.1, hw: -0.7, lh: [56, 20], le: -1, ca: 34, rh: [-28, -44], re: -1, lw: 1, lf: [54, 7], rp: 1, hn: -0.02 }, 'l'],
        [60, { px: 15, py: 70, sp: 0.4, tw: -1.1, hw: -0.7, lh: [56, 20], ca: 34, rh: [-28, -44], re: -1, lw: 1, lf: [54, 7], rp: 1, hn: 0.02 }, 'l'],
        [74, { px: 14, py: 72, sp: 0.4, tw: -0.8, hw: -0.5, lh: [46, -20], ca: -34, rh: [-26, -46], re: -1, lw: 1, lf: [54, 7], rp: 1, hn: 0.04 }, 'o'],
        [99, { px: 11, py: 76, sp: 0.4, tw: -0.4, hw: -0.25, lh: [4, -48], ca: -162, rh: [-4, -50], re: -1, lw: 1, lf: [50, 7], rp: 0.8, hn: 0.06 }, 'io'],
        [118, { px: 10, py: 78, sp: 0.38, tw: -0.35, lh: [4, -50], ca: -162, rh: [-4, -52], re: -1, lw: 1, lf: [48, 7], rp: 0.7, hn: 0.04 }, 'io'],
        [140, { px: 4, py: 86, sp: 0.34, ch: 0.1, lh: [28, -52], le: -1, ca: -88, rh: [6, -32], re: -1, lw: 1, lf: [36, 7], hn: 0.12 }, 'io']
      ]
    },
    FIN_VICTIM: {   // frozen upright through the cut and the sheathe; at the click the body lets go
      type: 'victim', len: 170,
      path: [[0, 0, 0, 0, 1, 1], [26, -4, 0, 0, 1, 1], [104, -4, 0, 0, 1, 1], [112, -2, -2, -0.04, 1, 1], [130, 4, 0, -0.2, 1, 1], [146, 10, 0, -1.2, 1, 1], [154, 12, 0, -1.6, 1, 1], [170, 12, 0, -1.55, 1, 1]],
      keys: [
        [0, { px: -2, py: 82, sp: 0.2, hn: 0.35, lh: [18, -26], rh: [6, -30] }],
        [26, { px: -4, py: 85, sp: -0.06, hn: -0.18, lh: [26, -18], rh: [14, -22] }, 'o'],
        [104, { px: -4, py: 85, sp: -0.07, hn: -0.2, lh: [26, -20], rh: [14, -24] }, 'l'],
        [128, { px: 0, py: 62, sp: 0.4, hn: 0.5, lh: [12, -44], rh: [2, -48], lw: 1, rw: 1, lf: [22, 6], rf: [-22, 6] }, 'i'],
        [150, { px: 0, py: 84, sp: 0.1, hn: 0.3, lh: [30, 10], rh: [20, 6], le: -1, re: -1, lw: 1, rw: 1, lf: [6, 4], rf: [-8, 4] }, 'io'],
        [170, { px: 0, py: 86, sp: 0.05, hn: 0.3, lh: [34, 6], rh: [24, 2], le: -1, re: -1, lw: 1, rw: 1, lf: [6, 2], rf: [-8, 2] }, 'io']
      ]
    }
  };
  prepCane(STANCE, MOVES);
  // hand shapes: the rear hand rests open at the small of the back in one-handed cane work and kicks
  ['CANE_POKE', 'TEMPLE_RAP', 'SHIN_RAP', 'RISING_CANE', 'PUSH_KICK', 'STAMP_KICK', 'CANE_WHEEL', 'CANE_SWEEP', 'CROOK_TRIP'].forEach(function (n) { MOVES[n].hands = { R: 'open' }; });
  ['IAIDO', 'CRESCENT', 'MIRROR_POND', 'RIPOSTE', 'PETALS', 'FIN'].forEach(function (n) { MOVES[n].hands = { R: 'grip' }; });
  MOVES.FIN_VICTIM.hands = 'open';

  MMA.chars.register({
    id: 'ren',
    name: 'Old Ren',
    style: 'Cane-sword iaido',
    homeArena: 'monastery',
    color: '#9fd4c8',
    backstory: 'Ren swept the monastery steps for forty winters, and the monks forgot he had ever taught their best swordsmen. When the abbots opened the courtyard to fights for coin, he watched his old students sell the forms he gave them, and that evening the cane he leaned on came out of its own shaft for the first time in a generation. He moves like the bell at dusk: slowly, then all at once, then slowly again. No one at the monastery has ever seen the blade, only the moment after.',
    weapon: { kind: 'cane', name: 'Cane-sword', hand: 'L', len: CANE_LEN, w: 2.4, angle: CANE_ANG, draw: drawCane, tip: caneTip, accent: true },
    hands: 'bare',
    stats: { power: 92, speed: 90, reach: 106, stamina: 92, grapple: 86 },
    physics: { mass: 72, height: 106, accel: 5, walk: 37, balance: 900, stance: 22 },
    stance: STANCE,
    gait: { bob: 1.4, sway: 1.8, lean: 0.02 },
    trait: { name: 'Long Patience', desc: 'Stamina recovers 20% faster and he builds 10% more meter.', mods: { regen: 120, meterGain: 110 } },
    passive: {
      name: 'Stillness', desc: 'After 40 frames without attacking or being hit, his next clean hit (within half a second of committing to a strike) deals +25% damage. Getting hit breaks it.',
      mods: {}
    },
    hooks: {
      // v[0] = charged, v[1] = grace frames once he commits to an attack
      onFrame: function (c) {
        if (c.idle >= 40) { c.v[0] = 1; c.v[1] = 30; }
        else if (c.v[0] && c.idle === 0) { c.v[1] = c.v[1] - 1; if (c.v[1] <= 0) { c.v[0] = 0; c.v[1] = 0; } }
      },
      onHit: function (c) { if (c.v[0]) { c.dmg = (c.dmg * 125 / 100) | 0; c.v[0] = 0; c.v[1] = 0; } },
      onHurt: function (c) { c.v[0] = 0; c.v[1] = 0; }
    },
    // AI hints (descriptive; the shared CPU reads specials/combos/super from the def)
    ai: { range: 118, prefers: ['CANE_POKE', 'CANE_THRUST', 'IAIDO', 'CRESCENT'], note: 'Hold cane range, poke and wait; parry on reads, whiff-punish with the draw, never draw into a guard.' },
    body: {
      sc: 1.06, sh: 0.92, arm: 0.86, leg: 0.88, neck: 0.9, hips: 0.92, beard: 2, low: 1, gi: 1, pants: 0.75,
      parts: [
        { // stooped upper back: a rounded hump behind the shoulders
          layer: 'body',
          draw: function (c, J, x) {
            var a = J.a2 || 0, up = [Math.sin(a), Math.cos(a)], fw = [Math.cos(a), -Math.sin(a)];
            var p = x.add(J.N, up, -9, fw, -6);
            c.beginPath(); c.ellipse(p[0], p[1], 10, 12, -a, 0, PI * 2); c.fill();
          }
        },
        { // tied-back hair: a long tail lying flat down the stooped back (hangs from the head, ends above the waist)
          layer: 'back',
          draw: function (c, J, x) {
            var a = J.a2 || 0, dn = [-Math.sin(a), -Math.cos(a)], bk = [-Math.cos(a), Math.sin(a)], sw = x.sway[0];
            var r = x.head(-10, 1);
            var p1 = x.add(J.N, dn, 2, bk, 13 + sw * 0.6), p2 = x.add(J.N, dn, 18, bk, 14 + sw);
            x.tube(c, [r, p1, p2], 3.6, 1.4); c.fill();
          }
        },
        { layer: 'back', accent: true, draw: slashTrail },   // behind the body: only the arc beyond the silhouette shows
        { // Eclipse: the single cut, a crescent hanging in the air after the unseen draw
          layer: 'front', accent: true,
          draw: function (c, J, x, col) {
            if (!isMove(x, 'ren.FIN')) return;
            var mf = (x.f.mq || 0) / 4; if (mf < 26 || mf > 100) return;
            var al = mf < 30 ? (mf - 26) / 4 : mf > 74 ? Math.max(0, (100 - mf) / 26) : 1;
            c.save(); c.globalAlpha = al;
            c.beginPath(); c.moveTo(40, 92); c.quadraticCurveTo(108, 128, 126, 186); c.quadraticCurveTo(100, 136, 40, 92); c.closePath(); c.fill();
            c.restore();
          }
        }
      ]
    },

    normals: {
      P: 'CANE_POKE', FP: 'CANE_THRUST', BP: 'TEMPLE_RAP', DP: 'SHIN_RAP', UP: 'RISING_CANE',
      K: 'PUSH_KICK', FK: 'STAMP_KICK', BK: 'CANE_WHEEL', DK: 'CANE_SWEEP', UK: 'CANE_KNEE', G: 'GRAB', DG: null
    },
    combos: [
      { name: 'Three Courtesies', input: 'P,D+P,P', moves: ['CANE_POKE', 'SHIN_RAP', 'CANE_THRUST'], tip: 'Head, shin, then the long body thrust (release down before the last press). Ends at cane range.' },
      { name: 'Falling Leaf', input: 'K,U+P,B+P', moves: ['PUSH_KICK', 'RISING_CANE', 'TEMPLE_RAP'], tip: 'Push them off, flick the cane up, bring it down on the crown.' }
    ],
    specials: [
      { name: 'Moonless Draw', input: 'D,F+P', move: 'IAIDO', meter: 0, tip: 'Quick-draw slash with huge reach. Very slow to resheathe: never throw it into a guard.' },
      { name: 'Crescent Moon', input: 'D,B+P', move: 'CRESCENT', meter: 0, tip: 'Rising cut that sends a crescent wave. It flies high: it can be ducked.' },
      { name: 'Mirror Pond', input: 'D,D+P', move: 'MIRROR_POND', meter: 0, tip: 'Parry stance. A strike or projectile into it is answered with a draw-cut. Throws go straight through.' },
      { name: 'Crook Trip', input: 'B,F+G', move: 'CROOK_TRIP', meter: 0, tip: 'Hooks an ankle with the crook from cane range and drops them. Slow to come out.' }
    ],
    super: { name: 'Hundred Petals', move: 'PETALS', meter: 1000, tip: 'Grab + Kick with a full meter: a gliding flurry of five cuts that ends in a resheathing click.' },
    finisher: { name: 'The Moment After', input: 'F,B,F,D+P', move: 'FIN', victim: 'FIN_VICTIM', tip: 'After a standing KO, while they are dazed. One draw nobody sees.' },
    gnp: 'GNP_CANE',
    clinch: { P: 'CLINCH_CROOK', K: 'CLINCH_BAR' },
    moves: MOVES
  });
})();

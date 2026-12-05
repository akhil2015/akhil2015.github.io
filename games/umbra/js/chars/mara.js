/* Mara: staff fighter who holds the pass at Kaldera Peak. Long bo staff, layered cloak with a fur collar,
   long beaded braid. Home arena: the peak. Style: long-reach spacing, spins, sweeps, vault kick, slam shockwave,
   spinning-staff deflect. */
(function () {
  'use strict';
  var MMA = window.MMA || (window.MMA = {});
  if (!MMA.chars) return;   // engine not loaded

  var FIN = 'mara.FIN', VAULT = 'mara.VAULT_KICK';
  var PI = Math.PI;
  var STAFF_LEN = 168;

  function curMove(x) { var mv = MMA.sim.MOVES[x.f.move]; return mv ? mv.n : ''; }

  MMA.chars.register({
    id: 'mara',
    name: 'Mara',
    style: 'Bo staff',
    homeArena: 'peak',
    color: '#6fc3ff',
    backstory: 'Mara grew up driving her father\'s goats over Kaldera Peak and learned the staff from the old wardens who guarded the pass. When the wardens sold the pass to smugglers, she took the oldest staff from their hut and stood in the gap alone through an entire winter. Caravans now pay her toll in bread and news, and fighters climb the switchbacks just to test her. She has never given up the high ground, and she never steps off it to chase anyone.',
    // the staff is drawn through both fists; w2 slides it along the grip (+ = more staff out in front)
    hands: { style: 'wraps' },   // both hands grip the staff automatically (engine integration)
    weapon: {
      kind: 'staff', name: 'Warden\'s bo', hand: 'L', len: STAFF_LEN, w: 2.6, accent: true,
      tip: function (J) {   // leading end of the staff, including the w2 grip slide (engine integration: trails follow it)
        var a = J.FL, b = J.FR, p = J.p, ang = Math.atan2(a[1] - b[1], a[0] - b[0]) + (p.w1 || 0);
        var dx = Math.cos(ang), dy = Math.sin(ang), sl = (p.w2 || 0) * STAFF_LEN * 0.4, h = STAFF_LEN / 2;
        return [(a[0] + b[0]) / 2 + dx * (sl + h), (a[1] + b[1]) / 2 + dy * (sl + h)];
      },
      draw: function (c, J, x, col) {
        var a = J.FL, b = J.FR, p = J.p;
        var ang = Math.atan2(a[1] - b[1], a[0] - b[0]) + (p.w1 || 0);
        var dx = Math.cos(ang), dy = Math.sin(ang), sl = (p.w2 || 0) * STAFF_LEN * 0.4;
        var cx = (a[0] + b[0]) / 2 + dx * sl, cy = (a[1] + b[1]) / 2 + dy * sl, h = STAFF_LEN / 2;
        c.save(); c.translate(cx, cy); c.rotate(ang);
        if (col) c.fillStyle = '#000';
        c.beginPath();
        c.moveTo(-h, -2.9); c.lineTo(h, -2.5); c.arc(h, 0, 2.5, -PI / 2, PI / 2); c.lineTo(-h, 2.9); c.arc(-h, 0, 2.9, PI / 2, PI * 1.5);
        c.closePath(); c.fill();
        // iron-shod ends and a cloth grip wrap in the accent colour
        if (col) c.fillStyle = col.glove;
        c.fillRect(h - 9, -3.4, 6, 6.8); c.fillRect(-h + 3, -3.8, 6, 7.6);
        c.restore();
      }
    },
    stats: { power: 90, speed: 102, reach: 106, stamina: 100, grapple: 86 },
    physics: { mass: 66, height: 98, accel: 7, walk: 43, balance: 960, stance: 27 },
    // warden's bo guard: deep front stance, staff diagonal across the body with the hands well apart, the long end
    // angled up toward the opponent's head line, the short butt end at the rear hip (never below the hip line)
    stance: { px: 0, py: 82, sp: 0.12, ch: 0.05, hn: 0.18, tw: 0.3, hw: 0.3, lh: [40, -4], rh: [10, -24], le: -1, re: -1, rp: 0.3, w2: 0.3 },
    gait: { bob: 2, sway: 2.5, lean: 0.02 },
    trait: { name: 'Thin Air', desc: 'Raised above the treeline: stamina recovers 15% faster.', mods: { regen: 115 } },
    passive: {
      name: 'Hold the Pass',
      desc: 'After holding her ground for 40 frames, her next clean hit within 1.5 s deals +20% damage. Getting hit loses it.',
      mods: {}
    },
    hooks: {
      // v[0] = frames left on the "held ground" window
      onFrame: function (c) {
        if (c.idle >= 40) c.v[0] = 90;
        else if (c.v[0] > 0) c.v[0] = c.v[0] - 1;
      },
      onHit: function (c) {
        if (c.v[0] > 0) { c.dmg = (c.dmg * 120 / 100) | 0; c.v[0] = 0; }
      },
      onHurt: function (c) { c.v[0] = 0; }
    },
    ai: {
      range: 'long', keepAway: 1,
      pokes: ['STAFF_JAB', 'SHIN_RAKE', 'LONG_THRUST'], antiAir: 'RISING_ARC', punish: 'STAFF_SWEEP',
      note: 'Fight at the staff tip (100-140 px). Rising Arc anything that jumps, Whirlwind Guard against projectiles. Avoid the clinch: she is light and a poor wrestler.'
    },
    body: {
      sc: 0.98, sh: 0.92, arm: 0.88, leg: 0.95, neck: 0.85, hips: 1.08, hair: 1.5, wraps: 1, pants: 0.5,
      parts: [
        { // layered travelling cloak, hanging from the shoulders behind her and trailing her motion
          layer: 'back',
          draw: function (c, J, x) {
            var N = J.N, P = J.P, sw = x.sway[0], fl = Math.sin(x.t * 1.7) * 1.4;
            if (curMove(x) === FIN) sw -= 2;   // shadow wind in the finisher
            c.beginPath();
            var pts = [[N[0] + 3, N[1] + 2], [N[0] - 11, N[1] - 1], [N[0] - 18, N[1] - 22],
              [P[0] - 17 - sw * 3, P[1] - 4], [P[0] - 19 - sw * 5, P[1] - 22 + fl], [P[0] - 13 - sw * 4, P[1] - 20 + fl],
              [P[0] - 9 - sw * 3, P[1] - 26 + fl * 0.5], [P[0] - 2 - sw * 2, P[1] - 20], [P[0] + 4, P[1] - 4]];
            x.spline(c, pts); c.fill();
          }
        },
        { // shaggy fur collar ringing the shoulders
          layer: 'body',
          draw: function (c, J, x) {
            var N = J.N, a = J.a2, ca = Math.cos(a), sa = Math.sin(a), pts = [], i, n = 14;
            for (i = 0; i < n; i++) {
              var t = i / n * PI * 2, r = i % 2 ? 1 : 1.4, ex = Math.cos(t) * 15 * r, ey = Math.sin(t) * 7.5 * r;
              // rotate with the chest so the collar sits on the shoulders
              pts.push([N[0] + ex * ca + ey * sa - 1, N[1] - ex * sa + ey * ca - 2]);
            }
            c.beginPath(); c.moveTo(pts[0][0], pts[0][1]);
            for (i = 1; i < n; i++) c.lineTo(pts[i][0], pts[i][1]);
            c.closePath(); c.fill();
          }
        },
        { // long braid from the back of the head, beaded tip in the accent colour
          layer: 'head', accent: true,
          draw: function (c, J, x, col) {
            var sw = x.sway, p0 = x.head(-9, 4), pp = [p0], n = 6, seg = 7.2, i;
            for (i = 1; i <= n; i++) {
              var u = i / n, dx = -0.42 - sw[0] * 0.5 * u + Math.sin(x.t + i * 0.6) * 0.05 * u, dy = -1 - sw[1] * 0.3 * u;
              var l = Math.sqrt(dx * dx + dy * dy) || 1, q = pp[i - 1];
              pp.push([q[0] + dx / l * seg, q[1] + dy / l * seg]);
            }
            if (col) c.fillStyle = '#000';
            for (i = 0; i < pp.length; i++) { x.circ(c, pp[i][0], pp[i][1], 3.6 - i * 0.3); c.fill(); }
            x.tube(c, pp, 2.6, 1.6); c.fill();
            if (col) c.fillStyle = col.glove;
            var e = pp[n]; x.circ(c, e[0], e[1] - 2.5, 2.6); c.fill();
          }
        },
        { // finisher: a crescent of shadow left hanging in the air where the staff passed
          layer: 'front',
          draw: function (c, J, x) {
            if (curMove(x) !== FIN) return;
            var mf = x.f.mq / 4;
            if (mf < 74 || mf > 118) return;
            var k = mf < 84 ? (mf - 74) / 10 : 1 - (mf - 84) / 34;
            c.save(); c.globalAlpha *= Math.max(0, Math.min(1, k));
            c.beginPath(); c.arc(40, 100, 80, 1.95, 0.1, true); c.arc(56, 118, 60, 0.1, 1.95, false); c.closePath(); c.fill();
            c.restore();
          }
        }
      ]
    },

    normals: {
      P: 'STAFF_JAB', FP: 'LONG_THRUST', BP: 'RISING_ARC', DP: 'SHIN_RAKE', UP: 'SKYFALL',
      K: 'SNAP_KICK', FK: 'STEP_ROUNDHOUSE', BK: 'PLANTED_SIDEKICK', DK: 'STAFF_SWEEP', UK: 'KNEE',
      G: 'GRAB', DG: null
    },
    combos: [
      { name: 'Shepherd\'s Count', input: 'P,P,F+K', moves: ['STAFF_JAB', 'BUTT_SWING', 'STEP_ROUNDHOUSE'], tip: 'Tip, butt, then the body kick. The staff flips in her hands on the second hit.' },
      { name: 'Rockslide', input: 'P,F+P,D+K', moves: ['STAFF_JAB', 'LONG_THRUST', 'STAFF_SWEEP'], tip: 'Ends in the knockdown sweep. Very unsafe if the sweep is blocked low.' }
    ],
    specials: [
      { name: 'Cyclone', input: 'D,F+P', move: 'CYCLONE', meter: 0, tip: 'Two wide spinning swings that carry her forward. Long reach, long recovery.' },
      { name: 'Vault Kick', input: 'B,F+K', move: 'VAULT_KICK', meter: 0, tip: 'Plants the staff and vaults into a two-footed kick that knocks down. Hops over low attacks; punishable on landing.' },
      { name: 'Peak Breaker', input: 'D,D+P', move: 'PEAK_BREAKER', meter: 0, tip: 'Overhead slam that sends a shockwave along the ground: block low or jump.' },
      { name: 'Whirlwind Guard', input: 'D,B+P', move: 'WHIRLWIND', meter: 0, tip: 'Spinning staff parries strikes and swallows projectiles, then answers with a spinning crack. Loses to throws.' }
    ],
    super: { name: 'Kaldera Avalanche', move: 'AVALANCHE', meter: 1000, tip: 'Grab + Kick with a full meter: advancing whirl of four staff strikes that pops them up.' },
    finisher: { name: 'Last Light on the Pass', input: 'F,B,F,D+P', move: 'FIN', victim: 'FIN_VICTIM', tip: 'After a standing KO, while they are dazed.' },

    moves: {
      // ---------------- normals ----------------
      STAFF_JAB: {   // quick snap thrust with the lead end: slide the lead hand, rear hand drives
        s: 7, a: 3, r: 13, dmg: 36, z: 0, reach: 108, cost: 30, hv: 0, kb: 2, wpn: 1, trail: 'W',
        keys: [
          [0, null],
          [3, { px: -2, py: 85, sp: 0.1, tw: 0.36, hw: 0.3, lh: [26, -4], rh: [6, -18], hn: 0.2, w2: -0.1 }, 'io'],
          [6, { px: 5, py: 84, sp: 0.24, tw: -0.14, hw: 0.0, lh: [52, 4], rh: [24, -8], lp: 0.3, rp: 0.6, hn: 0.24, w2: 0.25 }, 'o'],
          [9, { px: 5, py: 84, sp: 0.25, tw: -0.16, hw: -0.02, lh: [54, 4], rh: [25, -8], lp: 0.3, rp: 0.6, hn: 0.24, w2: 0.27 }, 'l'],
          [15, { px: 2, py: 85, sp: 0.17, tw: 0.2, lh: [34, 2], rh: [18, -18], w2: 0.08 }, 'io'],
          [21, null, 'io']
        ]
      },
      LONG_THRUST: {   // lunging two-handed spear thrust to the body
        s: 11, a: 3, r: 21, dmg: 68, z: 1, reach: 140, cost: 52, step: 10, hv: 1, force: 90, chip: 6, wpn: 1, trail: 'W', pl: 2,
        keys: [
          [0, null],
          [6, { px: -7, py: 82, sp: 0.02, tw: 0.62, hw: 0.5, lh: [16, -24], rh: [-14, -30], rp: 0.55, hn: 0.22, w2: -0.15 }, 'io'],
          [9, { px: 2, py: 80, sp: 0.2, ch: 0.04, tw: 0.2, hw: 0.18, lh: [44, -24], rh: [14, -26], rp: 0.8, hn: 0.26, w2: 0.15 }, 'i'],
          [11, { px: 12, py: 77, sp: 0.42, ch: 0.1, tw: -0.25, hw: -0.15, lh: [62, -24], rh: [30, -24], lp: 0.2, rp: 1, hn: 0.3, w2: 0.35 }, 'o'],
          [14, { px: 13, py: 76, sp: 0.45, ch: 0.11, tw: -0.28, hw: -0.18, lh: [65, -25], rh: [32, -25], lp: 0.2, rp: 1, hn: 0.3, w2: 0.38 }, 'l'],
          [24, { px: 6, py: 81, sp: 0.3, tw: 0.0, lh: [44, -12], rh: [16, -10], rp: 0.7, w2: 0.2 }, 'io'],
          [35, null, 'io']
        ]
      },
      RISING_ARC: {   // anti-air: dip, then the lead end sweeps up from the shins to over the head
        s: 9, a: 4, r: 18, dmg: 62, z: 0, reach: 98, cost: 42, hv: 1, kb: 3, up: 1, aa: 1, wpn: 1, trail: 'W',
        keys: [
          [0, null],
          [4, { px: -2, py: 77, sp: 0.36, ch: 0.08, tw: 0.5, hw: 0.4, lh: [28, -44], rh: [2, -24], hn: 0.28, rp: 0.5 }, 'io'],
          [7, { px: 2, py: 83, sp: 0.14, ch: 0.0, tw: 0.05, hw: 0.05, lh: [41, 14], rh: [9, -10], hn: 0.08, rp: 0.75 }, 'i'],
          [9, { px: 9, py: 89, sp: -0.04, ch: -0.04, tw: -0.35, hw: -0.25, lh: [36, 42], rh: [10, -4], lp: 0.2, rp: 0.9, hn: -0.05 }, 'o'],
          [13, { px: 9, py: 90, sp: -0.08, ch: -0.04, tw: -0.4, hw: -0.28, lh: [30, 50], rh: [8, 0], lp: 0.2, rp: 0.9, hn: -0.08 }, 'l'],
          [22, { px: 2, py: 86, sp: 0.06, tw: 0.1, lh: [32, 18], rh: [16, -12], rp: 0.5 }, 'io'],
          [31, null, 'io']
        ]
      },
      SHIN_RAKE: {   // low crouched poke at the shins
        s: 8, a: 3, r: 16, dmg: 38, z: 2, reach: 118, cost: 32, hv: 0, kb: 1, leg: 80, wpn: 1, trail: 'W',
        keys: [
          [0, null],
          [4, { px: -3, py: 74, sp: 0.36, tw: 0.4, hw: 0.3, lh: [12, -26], rh: [-14, -22], hn: 0.22, rp: 0.5, w2: -0.1 }, 'io'],
          [6, { px: 2, py: 71, sp: 0.48, ch: 0.04, tw: 0.15, hw: 0.12, lh: [32, -44], rh: [4, -34], hn: 0.17, rp: 0.65 }, 'i'],
          [8, { px: 6, py: 69, sp: 0.6, ch: 0.08, tw: -0.15, hw: -0.05, lh: [52, -64], rh: [22, -48], hn: 0.12, lp: 0.1, rp: 0.8, w2: 0.3 }, 'o'],
          [11, { px: 6, py: 69, sp: 0.61, ch: 0.08, tw: -0.16, lh: [54, -66], rh: [23, -49], hn: 0.12, rp: 0.8, w2: 0.32 }, 'l'],
          [20, { px: 2, py: 79, sp: 0.3, lh: [32, -18], rh: [10, -26], rp: 0.5 }, 'io'],
          [27, null, 'io']
        ]
      },
      SKYFALL: {   // overhead: staff raised behind the head, whole body pulls it down over the top (beats ducking)
        s: 15, a: 3, r: 20, dmg: 92, z: 0, reach: 124, cost: 62, step: 6, hv: 2, kb: 3, up: 1, bal: 170, wpn: 1, trail: 'W',
        keys: [
          [0, null],
          [7, { px: -6, py: 88, sp: -0.22, ch: -0.08, tw: 0.35, hw: 0.25, lh: [-20, 46], rh: [4, 30], hn: -0.05, rp: 0.3 }, 'io'],
          [10, { px: 0, py: 88, sp: -0.05, tw: 0.24, hw: 0.14, lh: [8, 58], rh: [-8, 40], hn: 0.0, rp: 0.45 }, 'i'],
          [12, { px: 4, py: 85, sp: 0.18, ch: 0.04, tw: 0.1, hw: 0.06, lh: [36, 50], rh: [8, 36], hn: 0.12, rp: 0.7 }, 'l'],
          [14, { px: 8, py: 80, sp: 0.44, ch: 0.1, tw: -0.05, hw: -0.02, lh: [56, 14], rh: [24, 16], hn: 0.3, rp: 0.95, w2: 0.1 }, 'l'],
          [15, { px: 10, py: 78, sp: 0.55, ch: 0.14, tw: -0.1, hw: -0.05, lh: [58, -10], rh: [26, 4], lp: 0.1, rp: 1, hn: 0.38, w2: 0.2 }, 'o'],
          [18, { px: 11, py: 77, sp: 0.58, ch: 0.15, tw: -0.12, lh: [58, -16], rh: [26, 0], rp: 1, hn: 0.4, w2: 0.22 }, 'l'],
          [28, { px: 5, py: 82, sp: 0.34, tw: 0.05, lh: [42, -8], rh: [12, -2], rp: 0.7 }, 'io'],
          [38, null, 'io']
        ]
      },
      SNAP_KICK: {   // quick lead-leg front snap kick, staff held back out of the way
        s: 7, a: 3, r: 13, dmg: 42, z: 1, reach: 86, cost: 30, hv: 0, kb: 2, kick: 1, trail: 'AL', pl: 2,
        keys: [
          [0, null],
          [2, { px: -12, py: 86, sp: 0.08, tw: 0.25, lh: [32, 6], rh: [22, -28], rp: 0 }, 'io'],
          [4, { px: -18, py: 87, sp: 0.04, tw: 0.25, lw: 1, lf: [30, 38], lt: 0.3, lh: [30, 6], rh: [20, -28], rp: 0 }, 'io'],
          [7, { px: -24, py: 88, sp: 0.0, ch: -0.04, tw: 0.3, lw: 1, lf: [78, 66], lt: 1, lh: [28, 8], rh: [18, -26], rp: 0, hn: 0.24 }, 'o'],
          [10, { px: -24, py: 88, sp: -0.01, tw: 0.3, lw: 1, lf: [79, 66], lt: 1, lh: [28, 8], rh: [18, -26], rp: 0, hn: 0.24 }, 'l'],
          [15, { px: -18, py: 87, sp: 0.06, lw: 1, rp: 0, lf: [32, 18], lt: 0.2, lh: [32, 6], rh: [22, -28] }, 'io'],
          [18, { px: -10, py: 86, sp: 0.08, lw: 1, rp: 0, lf: [26, 7], lt: 0, lh: [32, 6], rh: [22, -28] }, 'io'],
          [22, null, 'io']
        ]
      },
      STEP_ROUNDHOUSE: {   // rear-leg roundhouse to the ribs, staff swung behind for counterbalance
        s: 11, a: 3, r: 19, dmg: 64, z: 1, reach: 96, cost: 46, step: 6, hv: 1, kb: 3, kick: 1, sd: 50, trail: 'AR', pl: 2,
        keys: [
          [0, null],
          [2, { px: 5, py: 85, sp: 0.12, tw: 0.3, hw: 0.3, rw: 1, rf: [-31, 13], rt: 0.1, lp: 0.05, lh: [28, -4], rh: [14, -26] }, 'io'],
          [5, { px: 10, py: 84, sp: 0.08, tw: 0.35, hw: 0.4, rw: 1, rf: [-16, 18], rt: 0.3, lp: 0.05, lh: [24, -8], rh: [-2, -26] }, 'io'],
          [8, { px: 16, py: 87, sp: -0.1, ch: -0.03, tw: 0.7, hw: 0.85, rw: 1, rf: [24, 54], rt: 0.6, lp: 0.05, lh: [6, -20], rh: [-22, -22], hn: 0.25 }, 'i'],
          [9, { px: 18, py: 88, sp: -0.18, ch: -0.04, tw: 0.82, hw: 1.0, rw: 1, rf: [46, 70], rt: 0.8, lp: 0.05, lh: [-2, -24], rh: [-30, -20], hn: 0.27 }, 'l'],
          [11, { px: 22, py: 89, sp: -0.3, ch: -0.06, tw: 1.0, hw: 1.3, rw: 1, rf: [80, 84], rt: 1, lp: 0.05, lh: [-14, -30], rh: [-40, -16], hn: 0.3 }, 'o'],
          [14, { px: 22, py: 89, sp: -0.32, ch: -0.06, tw: 1.02, hw: 1.32, rw: 1, rf: [82, 84], rt: 1, lp: 0.05, lh: [-15, -30], rh: [-41, -16], hn: 0.3 }, 'l'],
          [22, { px: 16, py: 86, sp: -0.08, tw: 0.6, hw: 0.7, rw: 1, rf: [20, 36], rt: 0.4, lp: 0.05, lh: [12, -14], rh: [-18, -22] }, 'io'],
          [30, { px: 4, py: 85, sp: 0.08, tw: 0.3, rw: 0.5, rf: [-29, 9], lh: [28, -4], rh: [14, -24] }, 'io'],
          [33, null, 'io']
        ]
      },
      PLANTED_SIDEKICK: {   // leans her weight onto the staff planted behind and drives a high side kick
        s: 13, a: 3, r: 21, dmg: 82, z: 0, reach: 104, cost: 56, hv: 1, force: 120, kick: 1, trail: 'AL', pl: 2,
        keys: [
          [0, null],
          [3, { px: -12, py: 84, sp: 0.0, tw: 0.35, hw: 0.45, lh: [14, -22], rh: [2, -30], rp: 0, hn: 0.19, w2: 0.15 }, 'io'],
          [6, { px: -16, py: 84, sp: -0.12, tw: 0.4, hw: 0.6, lw: 1, lf: [26, 52], lk: 1, lt: 0.2, lh: [-4, -24], rh: [-14, -6], rp: 0, hn: 0.2, w2: 0.3 }, 'io'],
          [13, { px: -22, py: 88, sp: -0.45, ch: -0.1, tw: 0.55, hw: 1.0, lw: 1, rp: 0, lf: [84, 126], lt: 1, lh: [-22, -26], rh: [-12, -2], hn: 0.42, w2: 0.45 }, 'o'],
          [16, { px: -22, py: 88, sp: -0.47, ch: -0.1, tw: 0.56, hw: 1.0, lw: 1, rp: 0, lf: [86, 127], lt: 1, lh: [-22, -26], rh: [-12, -2], hn: 0.42, w2: 0.45 }, 'l'],
          [26, { px: -12, py: 86, sp: -0.2, tw: 0.35, hw: 0.5, lw: 1, rp: 0, lf: [34, 40], lt: 0.3, lh: [6, -12], rh: [-6, -4], w2: 0.1 }, 'io'],
          [31, { px: -12, py: 85, sp: -0.05, tw: 0.3, hw: 0.35, lw: 1, rp: 0, lf: [26, 7], lt: 0, lh: [12, -18], rh: [2, -28], w2: 0.05 }, 'io'],
          [37, null, 'io']
        ]
      },
      STAFF_SWEEP: {   // deep-crouch sweep: hips wind back, the staff skims the floor in a wide arc (knocks down)
        s: 17, a: 4, r: 28, dmg: 48, z: 2, reach: 106, cost: 66, hv: 1, kb: 2, kd: 1, leg: 60, wpn: 1, trail: 'W',
        keys: [
          [0, null],
          [9, { px: -4, py: 70, sp: 0.42, ch: 0.05, tw: 0.95, hw: 0.75, lh: [-18, -40], rh: [2, -30], hn: 0.25, rp: 0.6, w2: 0.1 }, 'io'],
          [14, { px: 0, py: 64, sp: 0.55, tw: 0.4, hw: 0.4, lh: [16, -62], rh: [-6, -46], hn: 0.2, rp: 0.8 }, 'i'],
          [17, { px: 4, py: 62, sp: 0.62, ch: 0.08, tw: -0.4, hw: -0.25, lh: [52, -70], rh: [22, -56], hn: 0.15, rp: 1, w2: 0.3 }, 'o'],
          [21, { px: 4, py: 62, sp: 0.62, ch: 0.08, tw: -0.7, hw: -0.4, lh: [48, -76], rh: [24, -58], hn: 0.15, rp: 1, w2: 0.32 }, 'l'],
          [35, { px: 2, py: 74, sp: 0.36, tw: -0.2, lh: [34, -36], rh: [10, -26], rp: 0.7 }, 'io'],
          [49, null, 'io']
        ]
      },
      BUTT_SWING: {   // combo link: the staff flips through her hands and the butt end cracks across the jaw
        s: 8, a: 3, r: 17, dmg: 52, z: 0, reach: 100, cost: 36, hv: 1, kb: 3, wpn: 1, trail: 'W',
        keys: [
          [0, { px: 5, py: 84, sp: 0.25, tw: -0.16, hw: -0.02, lh: [54, 4], rh: [25, -8], lp: 0.3, rp: 0.6, hn: 0.24, w2: 0.27 }],
          [4, { px: -1, py: 85, sp: 0.14, tw: -0.45, hw: -0.3, lh: [30, 16], rh: [12, -6], hn: 0.2, rp: 0.3, w1: -1.5 }, 'io'],
          [8, { px: 7, py: 83, sp: 0.3, ch: 0.08, tw: 0.95, hw: 0.8, lh: [50, 6], rh: [20, 0], lp: 0.6, rp: 1, hn: 0.28, w1: -PI, w2: -0.2 }, 'o'],
          [11, { px: 8, py: 83, sp: 0.32, ch: 0.08, tw: 1.05, hw: 0.88, lh: [48, 0], rh: [20, -4], lp: 0.6, rp: 1, hn: 0.28, w1: -PI - 0.1, w2: -0.22 }, 'l'],
          [19, { px: 3, py: 85, sp: 0.18, tw: 0.5, hw: 0.4, lh: [34, -8], rh: [6, -20], rp: 0.6, w1: -PI }, 'io'],
          [25, { w1: -PI }, 'io']
        ]
      },

      // ---------------- specials ----------------
      CYCLONE: {   // figure-eight: lead end sweeps across, staff flips, butt end follows through on the turn
        hits: [[11, 3], [19, 4]], r: 20, dmg: 48, z: 0, reach: 122, cost: 60, hv: 1, kb: 3, wpn: 1, trail: 'W',
        motion: [[6, 22, 40]], phys: { offBalance: [6, 30] },   // running whirl: the engine steps the feet behind the body
        keys: [
          [0, null],
          [6, { px: -4, py: 83, sp: 0.12, tw: 0.8, hw: 0.65, lh: [2, 4], rh: [-22, -24], hn: 0.22, rp: 0.5 }, 'io'],
          [9, { px: 2, py: 82, sp: 0.28, tw: 0.0, hw: 0.0, lh: [34, 4], rh: [6, -24], hn: 0.25, rp: 0.85, w2: 0.15 }, 'l'],
          [11, { px: 6, py: 82, sp: 0.32, tw: -0.55, hw: -0.4, lh: [56, 10], rh: [26, 2], lp: 0.5, rp: 1, hn: 0.26, w2: 0.3 }, 'o'],
          [14, { px: 6, py: 82, sp: 0.3, tw: -0.8, hw: -0.6, lh: [36, 18], rh: [14, -4], lp: 0.7, rp: 0.8, hn: 0.24, w1: -1.6 }, 'io'],
          [19, { px: 8, py: 81, sp: 0.34, ch: 0.08, tw: 1.0, hw: 0.85, lh: [52, 6], rh: [22, 0], lp: 0.7, rp: 1, hn: 0.28, w1: -PI, w2: -0.3 }, 'o'],
          [23, { px: 8, py: 81, sp: 0.34, tw: 1.1, hw: 0.95, lh: [50, 0], rh: [22, -4], lp: 0.7, rp: 1, hn: 0.28, w1: -PI - 0.12, w2: -0.32 }, 'l'],
          [32, { px: 3, py: 84, sp: 0.2, tw: 0.5, lh: [34, -8], rh: [6, -22], rp: 0.6, w1: -PI }, 'io'],
          [43, { w1: -PI }, 'io']
        ]
      },
      VAULT_KICK: {   // plant the staff, vault off it, both feet forward; staff hidden while airborne then caught
        s: 15, a: 6, r: 24, dmg: 84, z: 0, reach: 96, cost: 64, hv: 2, kb: 4, kd: 1, kick: 1, trail: 'AL', pl: 0,
        jump: [9, 84, 64], phys: { air: [9, 32] },
        keys: [
          [0, null],
          [5, { px: 2, py: 74, sp: 0.4, ch: 0.08, tw: 0.2, lh: [40, -4], rh: [24, 14], hn: 0.3, rp: 0.7, w1: -0.5, w2: 0.5 }, 'io'],
          [9, { px: 6, py: 82, sp: 0.1, tw: 0.1, lh: [26, 26], rh: [14, 36], hn: 0.1, lw: 1, rw: 1, lf: [20, 30], rf: [-6, 36], lk: 1, rk: 1, w1: -0.6, w2: 0.6 }, 'o'],
          [12, { px: 5, py: 88, sp: -0.3, ch: -0.06, tw: 0.25, hw: 0.3, lh: [10, 18], rh: [-8, 18], hn: 0.3, lw: 1, rw: 1, lf: [52, 62], rf: [36, 58], lt: 0.5, rt: 0.5, w1: -0.3, w2: 0.3 }, 'io'],
          [15, { px: 4, py: 92, sp: -0.7, ch: -0.12, tw: 0.4, hw: 0.6, lh: [-6, 10], rh: [-24, 4], hn: 0.45, lw: 1, rw: 1, lf: [78, 96], rf: [66, 82], lt: 1, rt: 1, w1: 0, w2: 0 }, 'o'],
          [21, { px: 4, py: 92, sp: -0.72, ch: -0.12, tw: 0.4, hw: 0.6, lh: [-8, 10], rh: [-26, 4], hn: 0.45, lw: 1, rw: 1, lf: [80, 94], rf: [68, 80], lt: 1, rt: 1 }, 'l'],
          [30, { px: 0, py: 80, sp: 0.2, tw: 0.2, lh: [24, -2], rh: [6, 0], lw: 1, rw: 1, lf: [26, 20], rf: [-20, 14] }, 'io'],
          [45, null, 'io']
        ]
      },
      PEAK_BREAKER: {   // two-handed overhead slam into the rock: a shockwave runs along the ground
        s: 18, a: 1, r: 22, cost: 58, pl: 2,
        proj: { at: 18, x: 74, y: 0, vx: 92, life: 46, w: 14, dmg: 58, z: 2, hv: 1, kb: 3, low: 1, kind: 'wave' },
        keys: [
          [0, null],
          [10, { px: -6, py: 89, sp: -0.25, ch: -0.1, tw: 0.3, hw: 0.2, lh: [-12, 54], rh: [10, 40], hn: -0.1, rp: 0.2 }, 'io'],
          [12, { px: 0, py: 88, sp: 0.0, tw: 0.2, lh: [12, 62], rh: [-4, 44], hn: 0.0, rp: 0.5 }, 'i'],
          [13, { px: 1, py: 87, sp: 0.1, ch: 0.02, tw: 0.16, lh: [28, 58], rh: [4, 40], hn: 0.07, rp: 0.58 }, 'l'],
          [14, { px: 3, py: 84, sp: 0.27, ch: 0.05, tw: 0.11, lh: [43, 42], rh: [13, 32], hn: 0.17, rp: 0.7, w2: 0.05 }, 'l'],
          [15, { px: 5, py: 80, sp: 0.44, ch: 0.09, tw: 0.06, lh: [51, 18], rh: [21, 14], hn: 0.27, rp: 0.85, w2: 0.1 }, 'l'],
          [16, { px: 7, py: 77, sp: 0.57, ch: 0.12, tw: 0.0, lh: [53, -6], rh: [23, -2], hn: 0.34, rp: 0.95, w2: 0.15 }, 'l'],
          [17, { px: 9, py: 72, sp: 0.68, ch: 0.15, tw: -0.03, lh: [53, -32], rh: [24, -20], hn: 0.4, rp: 1, w2: 0.2 }, 'l'],
          [18, { px: 10, py: 70, sp: 0.75, ch: 0.16, tw: -0.05, lh: [52, -50], rh: [24, -32], hn: 0.42, rp: 1, w2: 0.25 }, 'o'],
          [24, { px: 10, py: 70, sp: 0.74, ch: 0.16, lh: [52, -52], rh: [24, -34], hn: 0.42, rp: 1, w2: 0.25 }, 'l'],
          [33, { px: 4, py: 80, sp: 0.34, lh: [36, -20], rh: [12, -14], rp: 0.6 }, 'io'],
          [41, null, 'io']
        ]
      },
      WHIRLWIND: {   // counter stance: staff spun in front of her like a wheel
        type: 'stance', len: 44, cost: 40, counter: { w: [4, 32], riposte: 'WHIRL_RIPOSTE' },
        keys: [
          [0, null],
          [4, { px: -3, py: 82, sp: 0.06, tw: 0.1, lh: [32, 2], rh: [18, -2], hn: 0.24, rp: 0.5, w1: 0.8 }, 'o'],
          [32, { px: -3, py: 82, sp: 0.06, tw: 0.14, lh: [33, 4], rh: [18, 0], hn: 0.24, rp: 0.5, w1: 0.8 + PI * 6 }, 'l'],
          [37, { px: -2, py: 84, sp: 0.1, lh: [30, 4], rh: [16, 2], rp: 0.45, w1: PI * 6 + 1.6 }, 'o'],
          [44, { w1: PI * 6 + PI * 2 }, 'io']
        ]
      },
      WHIRL_RIPOSTE: {   // out of the parry: the spin releases into a cracking side swing
        s: 5, a: 3, r: 18, dmg: 70, z: 0, reach: 116, cost: 0, hv: 2, kb: 4, wpn: 1, trail: 'W',
        keys: [
          [0, { px: -3, py: 82, sp: 0.06, tw: 0.4, lh: [20, 6], rh: [-4, 0], hn: 0.24, rp: 0.5, w1: 0.4 }],
          [5, { px: 8, py: 81, sp: 0.36, ch: 0.08, tw: -0.6, hw: -0.4, lh: [58, 8], rh: [28, 0], lp: 0.5, rp: 1, hn: 0.3, w2: 0.3 }, 'o'],
          [8, { px: 8, py: 81, sp: 0.36, tw: -0.75, hw: -0.5, lh: [56, 2], rh: [28, -4], lp: 0.5, rp: 1, hn: 0.3, w2: 0.3 }, 'l'],
          [18, { px: 3, py: 84, sp: 0.2, tw: -0.1, lh: [32, 4], rh: [12, 2], rp: 0.6 }, 'io'],
          [26, null, 'io']
        ]
      },

      // ---------------- super ----------------
      AVALANCHE: {   // four-strike advancing whirl: sweep, butt, sweep, then an overhead crack
        hits: [[10, 3], [16, 3], [22, 3], [32, 4]], r: 24, dmg: 62, z: 0, reach: 124, cost: 0, hv: 2, kb: 2, launch: 70, wpn: 1, trail: 'W',
        motion: [[4, 10, 52], [10, 22, 30], [22, 28, 16]], inv: [0, 10], phys: { offBalance: [4, 46] },   // running whirl, see CYCLONE
        keys: [
          [0, null],
          [5, { px: -4, py: 80, sp: 0.22, tw: 0.8, hw: 0.65, lh: [2, 4], rh: [-22, -24], hn: 0.25, rp: 0.5 }, 'io'],
          [8, { px: 3, py: 80, sp: 0.32, tw: 0.0, hw: 0.0, lh: [34, 4], rh: [6, -24], hn: 0.27, rp: 0.85, w2: 0.15 }, 'l'],
          [10, { px: 7, py: 80, sp: 0.36, tw: -0.6, hw: -0.45, lh: [56, 6], rh: [26, -2], lp: 0.5, rp: 1, hn: 0.28, w2: 0.3 }, 'o'],
          [13, { px: 6, py: 81, sp: 0.3, tw: -0.8, lh: [36, 18], rh: [14, -4], lp: 0.7, rp: 0.8, w1: -1.6 }, 'io'],
          [16, { px: 8, py: 80, sp: 0.36, tw: 1.0, hw: 0.85, lh: [52, 6], rh: [22, 0], lp: 0.7, rp: 1, w1: -PI, w2: -0.3 }, 'o'],
          [19, { px: 6, py: 77, sp: 0.4, tw: 0.4, hw: 0.35, lh: [30, -10], rh: [2, -24], rp: 0.8, w1: -PI }, 'io'],
          [22, { px: 8, py: 74, sp: 0.5, tw: -0.6, hw: -0.4, lh: [54, -30], rh: [24, -24], lp: 0.5, rp: 1, w1: -PI, w2: 0.3 }, 'o'],
          [24, { px: 4, py: 82, sp: 0.2, ch: 0.0, tw: 0.0, lh: [30, 14], rh: [16, -6], hn: 0.2, rp: 0.7, w1: -PI }, 'io'],
          [26, { px: 2, py: 86, sp: 0.04, ch: -0.02, tw: 0.12, lh: [22, 42], rh: [12, 28], hn: 0.1, rp: 0.55, w1: -PI }, 'l'],
          [28, { px: 0, py: 89, sp: -0.12, ch: -0.05, tw: 0.25, lh: [6, 50], rh: [-8, 36], hn: 0.0, rp: 0.4, w1: -PI }, 'io'],
          [29, { px: 1, py: 88, sp: 0.06, ch: -0.02, tw: 0.2, lh: [22, 50], rh: [2, 36], hn: 0.04, rp: 0.5, w1: -PI }, 'l'],
          [30, { px: 5, py: 84, sp: 0.22, ch: 0.04, tw: 0.1, lh: [42, 36], rh: [13, 26], hn: 0.16, rp: 0.75, w1: -PI, w2: 0.05 }, 'l'],
          [31, { px: 9, py: 80, sp: 0.36, ch: 0.1, tw: -0.05, lh: [54, 14], rh: [22, 14], rp: 0.95, hn: 0.3, w1: -PI, w2: 0.15 }, 'l'],
          [32, { px: 12, py: 76, sp: 0.5, ch: 0.16, tw: -0.1, lh: [58, -8], rh: [27, 4], rp: 1, hn: 0.42, w1: -PI, w2: 0.25 }, 'o'],
          [36, { px: 12, py: 75, sp: 0.52, ch: 0.16, lh: [58, -14], rh: [27, 0], rp: 1, hn: 0.42, w1: -PI, w2: 0.25 }, 'l'],
          [48, { px: 5, py: 82, sp: 0.3, lh: [40, -12], rh: [12, -20], rp: 0.6, w1: -PI }, 'io'],
          [60, { w1: -PI }, 'io']
        ]
      },

      // ---------------- Eclipse finisher ----------------
      FIN: {
        type: 'anim', len: 140,
        keys: [
          [0, null],
          // staff spun overhead like a windmill
          [12, { px: -2, py: 88, sp: -0.05, tw: 0.2, lh: [14, 52], rh: [-6, 50], hn: 0.0, w1: 0 }, 'io'],
          [36, { px: -2, py: 88, sp: -0.05, tw: 0.2, lh: [16, 54], rh: [-6, 50], hn: 0.0, w1: PI * 4 }, 'l'],
          // drops into the lunge: thrust to the sternum
          [44, { px: -6, py: 82, sp: 0.02, tw: 0.62, hw: 0.5, lh: [16, -24], rh: [-14, -30], rp: 0.55, hn: 0.22, w1: PI * 4 }, 'io'],
          [50, { px: 12, py: 76, sp: 0.45, ch: 0.1, tw: -0.28, hw: -0.18, lh: [64, -18], rh: [32, -20], rp: 1, hn: 0.3, w1: PI * 4, w2: 0.35 }, 'o'],
          [60, { px: 11, py: 77, sp: 0.42, tw: -0.25, lh: [62, -18], rh: [30, -20], rp: 1, hn: 0.3, w1: PI * 4, w2: 0.35 }, 'l'],
          // staff raised behind the head ...
          [69, { px: -4, py: 89, sp: -0.22, ch: -0.08, tw: 0.35, lh: [-20, 48], rh: [4, 32], hn: -0.05, rp: 0.3, w1: PI * 4 }, 'io'],
          [72, { px: 0, py: 88, sp: -0.05, tw: 0.24, lh: [8, 58], rh: [-8, 40], hn: 0.0, rp: 0.45, w1: PI * 4 }, 'i'],
          [74, { px: 5, py: 83, sp: 0.28, ch: 0.06, tw: 0.08, lh: [44, 40], rh: [14, 30], hn: 0.2, rp: 0.75, w1: PI * 4 }, 'l'],
          [76, { px: 9, py: 76, sp: 0.56, ch: 0.12, tw: 0.0, lh: [56, -6], rh: [25, -6], hn: 0.36, rp: 1, w1: PI * 4, w2: 0.15 }, 'l'],
          // ... and the Eclipse crack straight down
          [78, { px: 12, py: 72, sp: 0.7, ch: 0.16, lh: [56, -40], rh: [26, -24], rp: 1, hn: 0.42, w1: PI * 4, w2: 0.25 }, 'o'],
          [96, { px: 12, py: 72, sp: 0.68, ch: 0.16, lh: [56, -42], rh: [26, -26], rp: 1, hn: 0.42, w1: PI * 4, w2: 0.25 }, 'l'],
          // rises and plants the staff upright beside her: the warden at the pass
          [118, { px: 0, py: 86, sp: 0.02, ch: 0.0, tw: 0.1, hw: 0.1, lh: [18, 18], rh: [16, -10], hn: 0.1, rp: 0.2, w1: PI * 4, w2: -0.7 }, 'io'],
          [140, { px: 0, py: 86, sp: 0.0, ch: -0.02, tw: 0.05, hw: 0.08, lh: [18, 20], rh: [16, -8], hn: -0.05, rp: 0.15, w1: PI * 4, w2: -0.7 }, 'io']
        ]
      },
      FIN_VICTIM: {
        type: 'victim', len: 160,
        // [frame, dx (+ toward the winner), dy up, rot (+ falls backward), scale, alpha]
        path: [[0, 0, 0, 0, 1, 1], [48, 0, 0, 0, 1, 1], [54, -14, 0, -0.05, 1, 1], [76, -16, 0, 0, 1, 1], [80, -14, -2, 0.1, 1, 1],
          [96, -14, 0, 0.15, 1, 1], [116, -22, 0, 1.4, 1, 1], [124, -24, 0, 1.57, 1, 1], [160, -24, 0, 1.57, 1, 0.9]],
        keys: [
          [0, { px: -4, py: 80, sp: 0.25, hn: 0.45, lh: [16, -30], rh: [4, -34] }],
          [48, { px: -4, py: 82, sp: 0.2, hn: 0.35, lh: [18, -24], rh: [6, -28] }, 'io'],
          // the thrust folds them around the staff
          [54, { px: -6, py: 82, sp: 0.62, ch: 0.12, hn: 0.5, lh: [14, -10], rh: [8, -14], lw: 1, rw: 1, lf: [22, 7], rf: [-26, 9] }, 'o'],
          [72, { px: -6, py: 82, sp: 0.5, ch: 0.1, hn: 0.45, lh: [14, -16], rh: [8, -20], lw: 1, rw: 1, lf: [22, 7], rf: [-26, 9] }, 'io'],
          // the overhead drives them to their knees
          [80, { px: -4, py: 50, sp: 0.3, ch: 0.1, hn: 0.7, lh: [10, -40], rh: [0, -42], lw: 1, rw: 1, lf: [-6, 4], rf: [-30, 4], lk: 1, rk: 1 }, 'o'],
          [100, { px: -4, py: 48, sp: 0.2, ch: 0.08, hn: 0.75, lh: [6, -44], rh: [-2, -46], lw: 1, rw: 1, lf: [-6, 4], rf: [-30, 4] }, 'l'],
          // and they tip over backward into the snow
          [124, { px: 0, py: 86, sp: 0, ch: 0, hn: -0.3, lh: [-20, 10], rh: [-30, 4], lw: 1, rw: 1, lf: [16, 8], rf: [-14, 8] }, 'io'],
          [160, { px: 0, py: 86, sp: 0, ch: 0, hn: -0.45, lh: [-26, 4], rh: [-36, -2], lw: 1, rw: 1, lf: [18, 10], rf: [-12, 6] }, 'io']
        ]
      }
    }
  });
})();

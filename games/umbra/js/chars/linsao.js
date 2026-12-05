/* Lin Sao: Muay Thai striker, home arena: the monastery.
   Tall, lean, long-limbed. Elbows, knees, teeps and a clinch. Unarmed. */
(function () {
  'use strict';
  var MMA = window.MMA || (window.MMA = {});
  if (!MMA.chars) return;   // engine not loaded

  var FIN = 'linsao.FIN';
  // upright Thai guard: tall hips, weight on the rear leg, lead heel floating, long high forearm guard, chin tucked
  var STANCE = { py: 89, sp: 0.04, ch: 0.03, hn: 0.26, tw: 0.1, hw: 0.08, lh: [34, 14], rh: [24, 13], le: -1, re: -1, lp: 0.55, rp: 0.15 };
  // in-between key: blend two key deltas (missing values = guard+stance) at t, then override. Used to route limbs
  // through a straight-arm / extended-leg position so the 2-bone IK never flips the elbow or knee between frames.
  function mid(a, b, t, over) {
    var G = (MMA.pose && MMA.pose.GUARD) || {}, A = {}, B = {}, o = {}, k;
    for (k in G) { A[k] = G[k]; B[k] = G[k]; }
    for (k in STANCE) { A[k] = STANCE[k]; B[k] = STANCE[k]; }
    if (a) for (k in a) A[k] = a[k];
    if (b) for (k in b) B[k] = b[k];
    for (k in B) {
      if (typeof B[k] === 'number' && typeof A[k] === 'number') o[k] = A[k] + (B[k] - A[k]) * t;
      else if (B[k] && B[k].length === 2 && A[k] && A[k].length === 2) o[k] = [A[k][0] + (B[k][0] - A[k][0]) * t, A[k][1] + (B[k][1] - A[k][1]) * t];
    }
    if (over) for (k in over) o[k] = over[k];
    return o;
  }
  function curMove(x) { var mv = MMA.sim.MOVES[x.f.move]; return mv ? mv.n : ''; }

  // pra jiad armband on one upper arm, with two short cloth tails that lag behind the motion
  function prajiad(c, S, E, x, k, col) {
    var bx = S[0] + (E[0] - S[0]) * 0.42, by = S[1] + (E[1] - S[1]) * 0.42;
    var ang = Math.atan2(E[1] - S[1], E[0] - S[0]);
    c.save(); c.translate(bx, by); c.rotate(ang);
    c.beginPath(); c.ellipse(0, 0, 2.2, 7.2 * k, 0, 0, Math.PI * 2); c.fill();
    c.restore();
    if (col) c.fillStyle = '#000';   // tails read as black cloth against the rim light
    var sw = x.sway[0], sy = x.sway[1], t = x.t || 0;
    var w0 = Math.sin(t * 5 + bx * 0.1) * 1.2;
    var a = [bx - 2, by - 1], b = [bx - 6 - sw * 2.2, by - 7 + sy], d = [bx - 9 - sw * 3.6 + w0, by - 14 + sy * 1.5];
    x.tube(c, [a, b, d], 1.9, 0.9); c.fill();
    var b2 = [bx - 3 - sw * 1.8, by - 8 + sy], d2 = [bx - 4 - sw * 3 - w0, by - 15 + sy * 1.4];
    x.tube(c, [a, b2, d2], 1.6, 0.8); c.fill();
  }
  // flared Muay Thai shorts over one thigh (wide, stiff satin legs that stand off the thigh)
  function shortsLeg(c, Hp, K, P) {
    var dx = K[0] - Hp[0], dy = K[1] - Hp[1], l = Math.sqrt(dx * dx + dy * dy) || 1, ux = dx / l, uy = dy / l, nx = -uy, ny = ux;
    var m = 0.42, ex = Hp[0] + dx * m, ey = Hp[1] + dy * m;
    c.beginPath();
    c.moveTo(Hp[0] + nx * 11 - ux * 4, Hp[1] + ny * 11 - uy * 4);
    c.lineTo(ex + nx * 12.5 + ux * 2, ey + ny * 12.5 + uy * 2);
    c.lineTo(ex - nx * 12.5 + ux * 2, ey - ny * 12.5 + uy * 2);
    c.lineTo(Hp[0] - nx * 11 - ux * 4, Hp[1] - ny * 11 - uy * 4);
    c.closePath(); c.fill();
  }

  MMA.chars.register({
    id: 'linsao',
    name: 'Lin Sao',
    style: 'Muay Thai',
    homeArena: 'monastery',
    color: '#e8c23a',
    backstory: 'Lin Sao was raised on the monastery steps, sweeping the courtyard by day and fighting in its lantern-lit coin bouts by night. The monks who ran the circuit kept her winnings and called it tithe, until the night she refused to throw a fight and walked down the mountain with nothing but her armbands. She still bows to the old bell before every bout, because the bell never lied to her. Now she comes back up the steps one opponent at a time, to close the ring for good.',
    weapon: null,
    stats: { power: 96, speed: 108, reach: 112, stamina: 104, grapple: 96 },
    physics: { mass: 70, height: 106, accel: 7, walk: 45, balance: 880, stance: 22 },
    stance: STANCE,
    gait: { bob: 3.2, sway: 1.8, lean: 0.0 },
    trait: {
      name: 'Conditioned Shins', desc: 'Years of kicking banana trees: takes 25% less leg damage, but her lean frame takes 10% more to the head.',
      mods: { legTaken: 75, headTaken: 110 }
    },
    passive: {
      name: 'Ram Muay Rhythm', desc: 'From the third clean hit in a row, strikes deal +15% damage. Standing calmly for a moment restores balance faster.',
      mods: {}
    },
    hooks: {
      onHit: function (c) { if (c.combo >= 2) c.dmg = (c.dmg * 115 / 100) | 0; },
      onFrame: function (c) { if (c.idle > 30 && c.air === 0) c.balGain = 2; }
    },
    // read by nothing in the engine today; documents intent for AI tuning
    ai: { range: 104, poke: 'TEEP', antiAir: 'RISING_KNEE', punish: 'SPIN_ELBOW', note: 'Keep them at teep range, low-kick the legs, knee anything that jumps; clinch when cornered.' },
    body: {
      sc: 1.06, sh: 0.96, arm: 0.86, leg: 0.9, neck: 0.9, hips: 0.88, mongkol: 1, wraps: 1,
      parts: [
        { // long trailing tails of the mongkol: one long cloth strip behind the head
          layer: 'back', accent: true,
          draw: function (c, J, x, col) {
            var sw = x.sway[0], sy = x.sway[1], t = x.t || 0, wv = Math.sin(t * 4) * 1.5;
            var a = x.head(-10, 3), b = x.head(-18 - sw * 3, -3 + sy), d = [b[0] - 8 - sw * 5 + wv, b[1] - 12 + sy * 2], e = [d[0] - 4 - sw * 6 - wv, d[1] - 14];
            if (col) c.fillStyle = col.band;
            x.tube(c, [a, b, d, e], 2.6, 1.2); c.fill();
          }
        },
        { // Muay Thai shorts: flared satin legs and a wide waistband
          layer: 'body',
          draw: function (c, J) {
            shortsLeg(c, J.HL, J.KL, J.P); shortsLeg(c, J.HR, J.KR, J.P);
            c.beginPath(); c.ellipse(J.P[0], J.P[1] + 2, 12.5, 6, 0, 0, Math.PI * 2); c.fill();
          }
        },
        { // pra jiad armbands on both upper arms
          layer: 'front', accent: true,
          draw: function (c, J, x, col) {
            if (col) c.fillStyle = col.glove;
            prajiad(c, J.SL, J.EL, x, 0.62, col); if (col) c.fillStyle = col.glove; prajiad(c, J.SR, J.ER, x, 0.62, col);
          }
        },
        { // Eclipse prop: the old monastery bell's shadow ring blooming behind her at the final knee
          layer: 'back',
          draw: function (c, J, x) {
            if (curMove(x) !== FIN) return;
            var mf = x.f.mq / 4; if (mf < 66 || mf > 112) return;
            var k = Math.min(1, (mf - 66) / 10), r = 30 + 26 * k, cx = J.H[0] - 6, cy = J.H[1] + 6;
            c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2); c.arc(cx + 9 * k, cy + 4 * k, r - 7, 0, Math.PI * 2, true); c.fill('evenodd');
          }
        }
      ]
    },

    normals: {
      P: 'JAB', FP: 'CUT_ELBOW', BP: 'CHOP_ELBOW', DP: 'BODY', UP: 'SPIKE_ELBOW',
      K: 'TEEP', FK: 'BODY_KICK', BK: 'HIGH_KICK', DK: 'LOW_KICK', UK: 'STRAIGHT_KNEE',
      G: 'GRAB', DG: null
    },
    combos: [
      { name: 'Mountain Rain', input: 'P,P,F+K', moves: ['JAB', 'CROSS', 'BODY_KICK'], tip: 'Jab, cross, then the rear body kick on the same side the cross came from.' },
      { name: 'Bell Ringer', input: 'F+P,B+P,U+K', moves: ['CUT_ELBOW', 'CHOP_ELBOW', 'STRAIGHT_KNEE'], tip: 'Point-blank: slash elbow, chopping elbow, then drive the knee as they fold.' }
    ],
    specials: [
      { name: 'Spinning Elbow', input: 'D,B+P', move: 'SPIN_ELBOW', meter: 0, tip: 'Turns her back, then whips the rear elbow round. Huge damage, very unsafe if blocked.' },
      { name: 'Flying Knee', input: 'D,F+K', move: 'FLY_KNEE', meter: 0, tip: 'Leaping knee to the head from mid range. Goes over low attacks; a duck makes it whiff.' },
      { name: 'Rising Knee', input: 'F,D,F+K', move: 'RISING_KNEE', meter: 0, tip: 'Anti-air: invulnerable start, launches jumpers. Long recovery if it misses.' },
      { name: 'Temple Teep', input: 'B,F+K', move: 'TEMPLE_TEEP', meter: 200, tip: 'Skipping push kick that blasts them off their feet and off the wall. Costs a fifth of a bar.' }
    ],
    super: { name: 'Eight Limbs', move: 'EIGHT_LIMBS', meter: 1000, tip: 'Grab + Kick with a full meter: elbow, two clinch knees and a leaping spike elbow.' },
    finisher: { name: 'Ninth Bell', input: 'F,B,F,D+P', move: 'FIN', victim: 'FIN_VICTIM', tip: 'After a standing KO: plum clinch, two knees, then the flying knee under a black bell.' },

    moves: {
      /* ===== normals ===== */
      TEEP: {   // lead-leg push kick: chamber the knee, push the ball of the foot through, lean back, rear arm swings down
        s: 8, a: 3, r: 15, dmg: 40, z: 1, reach: 112, cost: 35, step: 2, hv: 0, force: 95, sd: 40, kick: 1, pl: 2, trail: 'AL',
        keys: (function () {
          var a = { px: -10, py: 86, sp: 0.02, tw: 0.1, lw: 1, lf: [24, 48], lt: 0.2, lh: [26, 12], rh: [14, -6], rp: 0, hn: 0.2 },
              b = { px: -13, py: 87, sp: -0.3, ch: -0.05, tw: 0.0, lw: 1, lf: [74, 58], lt: 0.05, lh: [24, 16], rh: [-36, -50], rp: 0, hn: 0.26 },
              c = { px: -13, py: 87, sp: -0.32, ch: -0.05, tw: 0.0, lw: 1, lf: [76, 58], lt: 0.05, lh: [24, 16], rh: [-37, -51], rp: 0, hn: 0.26 },
              d = { px: -14, py: 86, sp: -0.02, lw: 1, lf: [28, 30], lt: 0.2, rh: [14, -8], rp: 0 };
          var w = { px: -13, py: 87, sp: 0.0, tw: 0.08, lh: [28, 12], rh: [18, 2], rp: 0, lp: 0, hn: 0.22 },
              e = { px: -13, py: 87, sp: 0.0, lh: [30, 12], rh: [18, 4], rp: 0, lp: 0 };
          return [[0, null], [2, w, 'io'], [5, mid(w, b, 0.25, { lw: 1, lf: [22, 46], lt: 0.2, rh: [6, -36] }), 'io'], [6, mid(a, b, 0.5, { rh: [-2, -58] }), 'l'], [8, b, 'io'], [11, c, 'l'],
            [15, mid(c, d, 0.5, { rh: [-2, -58] }), 'io'], [19, d, 'io'], [22, e, 'io'], [26, null, 'io']];
        })()
      },
      LOW_KICK: {   // rear-leg roundhouse through the thigh: step out, turn the hip over, swing the arm down
        s: 10, a: 3, r: 16, dmg: 50, z: 2, reach: 104, cost: 45, step: 4, hv: 0, kb: 1, leg: 170, kick: 1, pl: 2, trail: 'AR',
        keys: (function () {
          var a = { px: 8, py: 84, sp: 0.14, tw: 0.35, hw: 0.4, rp: 0.9, lp: 0, rh: [16, -10], hn: 0.22 },
              b = { px: 12, py: 86, sp: -0.04, tw: 0.9, hw: 1.1, rw: 1, rf: [34, 40], rt: 0.6, rh: [-30, -54], lh: [22, 12], lp: 0 },
              c = { px: 12, py: 86, sp: -0.2, tw: 1.15, hw: 1.4, rw: 1, rf: [80, 40], rt: 1, rh: [-40, -52], lh: [18, 14], lp: 0, hn: 0.24 },
              d = { px: 12, py: 86, sp: -0.22, tw: 1.2, hw: 1.5, rw: 1, rf: [84, 36], rt: 1, rh: [-41, -53], lh: [18, 14], lp: 0, hn: 0.24 },
              e = { px: 10, py: 85, sp: 0.0, tw: 0.7, hw: 0.8, rw: 1, rf: [12, 22], rt: 0.4, rh: [-24, -56], lp: 0 },
              g = { px: 4, py: 86, sp: 0.1, tw: 0.3, hw: 0.3, rw: 1, rf: [-24, 10], rh: [14, -8], lp: 0 };
          return [[0, null], [4, a, 'io'], [6, mid(a, b, 0.5, { rh: [8, -58], rw: 1, rf: [-6, 38], rt: 0.4 }), 'l'], [8, b, 'io'], [10, c, 'l'], [13, d, 'l'], [20, e, 'io'],
            [23, mid(e, g, 0.5, { rh: [6, -58] }), 'l'], [25, g, 'io'], [29, null, 'io']];
        })()
      },
      BODY_KICK: {   // te tad: rise on the lead toe, the whole hip turns over, shin lands on the ribs, rear arm whips back
        s: 12, a: 3, r: 19, dmg: 90, z: 1, reach: 114, cost: 65, step: 5, hv: 1, force: 70, sd: 100, kick: 1, pl: 2, trail: 'AR',
        keys: (function () {
          var a = { px: 7, py: 84, sp: 0.14, tw: 0.38, hw: 0.35, rp: 0.9, lp: 0, rh: [16, -10], hn: 0.22 },
              b = { px: 12, py: 88, sp: -0.16, tw: 0.85, hw: 1.1, rw: 1, rf: [40, 68], rt: 0.7, rh: [-30, -54], lh: [18, 14], lp: 0 },
              c = { px: 15, py: 89, sp: -0.42, ch: -0.06, tw: 1.1, hw: 1.45, rw: 1, rf: [94, 90], rt: 1, rh: [-48, -48], lh: [14, 16], lp: 0, hn: 0.3 },
              d = { px: 15, py: 89, sp: -0.44, ch: -0.06, tw: 1.12, hw: 1.5, rw: 1, rf: [96, 88], rt: 1, rh: [-49, -48], lh: [14, 16], lp: 0, hn: 0.3 },
              e = { px: 11, py: 87, sp: -0.18, tw: 0.7, hw: 0.9, rw: 1, rf: [16, 34], rt: 0.4, rh: [-24, -56], lp: 0 },
              g = { px: 4, py: 86, sp: 0.08, tw: 0.3, hw: 0.3, rw: 1, rf: [-24, 10], rh: [14, -8], lp: 0 };
          return [[0, null], [5, a, 'io'], [7, mid(a, b, 0.5, { rh: [8, -58], rw: 1, rf: [-6, 44], rt: 0.5 }), 'l'], [9, b, 'io'], [12, c, 'l'], [15, d, 'l'], [24, e, 'io'],
            [27, mid(e, g, 0.5, { rh: [6, -58] }), 'l'], [30, g, 'io'], [34, null, 'io']];
        })()
      },
      HIGH_KICK: {   // te kan kor: deep load, pivot fully on the lead ball, the straight leg swings up in an arc to the neck, carry through
        s: 18, a: 4, r: 24, dmg: 145, z: 0, reach: 116, cost: 95, step: 6, hv: 2, force: 80, kick: 1, pl: 2, trail: 'AR',
        keys: (function () {
          var a = { px: 4, py: 81, sp: 0.14, tw: 0.32, hw: 0.25, rp: 0.9, lp: 0, rh: [16, -10], lh: [24, 10], hn: 0.22 },
              b = { px: 13, py: 86, sp: -0.12, tw: 0.8, hw: 1.0, rw: 1, rf: [48, 46], rt: 0.5, rh: [-30, -54], lh: [18, 14], lp: 0 },
              c = { px: 20, py: 90, sp: -0.72, ch: -0.1, tw: 1.05, hw: 1.6, rw: 1, rf: [84, 144], rt: 1, rh: [-54, -34], lh: [12, 18], lp: 0, hn: 0.32 },
              d = { px: 20, py: 90, sp: -0.74, ch: -0.1, tw: 1.08, hw: 1.65, rw: 1, rf: [88, 142], rt: 1, rh: [-55, -34], lh: [12, 18], lp: 0, hn: 0.32 },
              e = { px: 14, py: 87, sp: -0.3, tw: 0.75, hw: 0.9, rw: 1, rf: [60, 50], rt: 0.5, rh: [-24, -56], lp: 0 },
              g = { px: 4, py: 86, sp: 0.06, tw: 0.35, hw: 0.35, rw: 1, rf: [-24, 10], rh: [14, -8], lp: 0 };
          return [[0, null], [7, a, 'io'], [9, mid(a, b, 0.4, { rh: [10, -56], rw: 1, rf: [0, 40], rt: 0.4 }), 'l'], [12, b, 'io'],
            [15, mid(b, c, 0.45, { rf: [104, 98] }), 'l'], [18, c, 'io'], [22, d, 'l'],
            [27, mid(d, e, 0.5, { rf: [106, 96] }), 'io'], [32, e, 'io'], [36, mid(e, g, 0.5, { rh: [6, -58] }), 'l'], [40, g, 'io'], [46, null, 'io']];
        })()
      },
      STRAIGHT_KNEE: {   // khao trong: reach for the collar, pull the head down, hips drive forward, lean back, up on the toe
        s: 9, a: 4, r: 17, dmg: 85, z: 1, reach: 76, cost: 55, step: 12, hv: 1, kb: 3, up: 1, sd: 70, kick: 1, pl: 2, trail: 'KR',
        keys: [
          [0, null],
          [4, { px: 3, py: 84, sp: 0.28, tw: 0.35, hw: 0.2, lh: [46, 10], rh: [42, 8], hn: 0.25, rp: 0.8, lp: 0 }, 'io'],
          [7, mid({ px: 3, py: 84, sp: 0.28, tw: 0.35, hw: 0.2, lh: [46, 10], rh: [42, 8], hn: 0.25, rp: 0.8, lp: 0 }, { px: 13, py: 94, sp: -0.36, ch: 0.02, tw: 0.6, hw: 0.85, rw: 1, rf: [30, 74], rt: 0.9, lh: [38, -8], rh: [34, -10], lp: 0, hn: 0.38 }, 0.55, { rw: 1, rf: [-6, 68], rt: 0.6 }), 'l'],
          [9, { px: 13, py: 94, sp: -0.36, ch: 0.02, tw: 0.6, hw: 0.85, rw: 1, rf: [30, 74], rt: 0.9, lh: [38, -8], rh: [34, -10], lp: 0, hn: 0.38 }, 'io'],
          [13, { px: 13, py: 94, sp: -0.38, ch: 0.02, tw: 0.62, hw: 0.88, rw: 1, rf: [32, 76], rt: 0.9, lh: [37, -9], rh: [33, -11], lp: 0, hn: 0.38 }, 'l'],
          [21, { px: 6, py: 87, sp: 0.04, tw: 0.4, hw: 0.4, rw: 1, rf: [-14, 20], rt: 0.3, lh: [30, 6], rh: [18, 4], lp: 0 }, 'io'],
          [23, { px: 3, py: 87, sp: 0.08, tw: 0.25, hw: 0.2, rp: 0.5, lh: [32, 10], rh: [22, 8], lp: 0 }, 'io'],
          [30, null, 'io']
        ]
      },
      CUT_ELBOW: {   // sok tad: rear hand cocks by the ear, then the rear hip and shoulder fire and the elbow slices across
        s: 8, a: 3, r: 14, dmg: 75, z: 0, reach: 72, cost: 40, step: 12, hv: 1, kb: 3, chip: 6, pl: 2, trail: 'FR',
        keys: [
          [0, null],
          [4, { px: -2, py: 87, sp: 0.08, tw: -0.1, hw: -0.05, rh: [8, 26], re: -1, lh: [30, 14], hn: 0.22, rp: 0.3 }, 'io'],
          [8, { px: 8, py: 84, sp: 0.3, ch: 0.08, tw: 1.3, hw: 0.95, rh: [4, 22], re: -1, lh: [18, 10], rp: 1, hn: 0.3 }, 'o'],
          [11, { px: 9, py: 84, sp: 0.32, ch: 0.08, tw: 1.42, hw: 1.0, rh: [-2, 20], re: -1, lh: [18, 10], rp: 1, hn: 0.32 }, 'l'],
          [18, { px: 4, py: 86, sp: 0.18, tw: 0.6, hw: 0.5, rh: [12, 14], re: -1, rp: 0.5 }, 'io'],
          [25, null, 'io']
        ]
      },
      CHOP_ELBOW: {   // sok sab: rise onto the toes with the lead elbow high, then drop the body weight through it
        s: 13, a: 3, r: 18, dmg: 105, z: 0, reach: 70, cost: 60, step: 10, hv: 2, kb: 3, body: 1, chip: 10, pl: 2, trail: 'FL',
        keys: [
          [0, null],
          [6, { px: -2, py: 92, sp: -0.04, tw: -0.25, hw: -0.1, lh: [4, 40], le: -1, rh: [18, 10], lp: 0.7, rp: 0.8, hn: 0.12 }, 'io'],
          [13, { px: 10, py: 82, sp: 0.36, ch: 0.12, tw: -0.5, hw: -0.35, lh: [10, 16], le: -1, rh: [16, 10], lp: 0.2, rp: 1, hn: 0.4 }, 'i'],
          [16, { px: 11, py: 80, sp: 0.42, ch: 0.14, tw: -0.55, hw: -0.4, lh: [12, 10], le: -1, rh: [16, 10], lp: 0.2, rp: 1, hn: 0.44 }, 'l'],
          [26, { px: 4, py: 85, sp: 0.2, tw: -0.1, lh: [24, 10], le: -1 }, 'io'],
          [34, null, 'io']
        ]
      },
      SPIKE_ELBOW: {   // sok ngad: dip the knees, rear elbow rises straight up the centre line through the chin
        s: 9, a: 3, r: 18, dmg: 80, z: 0, reach: 64, cost: 45, step: 8, hv: 1, kb: 3, up: 1, pl: 2, trail: 'FR',
        keys: [
          [0, null],
          [4, { px: -2, py: 76, sp: 0.32, tw: 0.4, hw: 0.2, rh: [22, 2], re: -1, lh: [26, 8], hn: 0.25, rp: 0.4 }, 'io'],
          [9, { px: 6, py: 91, sp: 0.0, ch: -0.08, tw: 1.0, hw: 0.9, rh: [4, 36], re: -1, lh: [22, 10], rp: 1, hn: 0.05 }, 'o'],
          [12, { px: 7, py: 91, sp: -0.02, ch: -0.08, tw: 1.02, hw: 0.92, rh: [0, 38], re: -1, lh: [22, 10], rp: 1, hn: 0.04 }, 'l'],
          [20, { px: 3, py: 88, sp: 0.08, tw: 0.5, hw: 0.4, rh: [14, 18], re: -1, rp: 0.5 }, 'io'],
          [30, null, 'io']
        ]
      },

      /* ===== specials ===== */
      SPIN_ELBOW: {   // sok klap: lead foot steps across, back turns to them, head snaps round, rear elbow whips round
        s: 15, a: 3, r: 22, dmg: 115, z: 0, reach: 78, cost: 70, step: 16, hv: 2, kb: 4, body: 1, chip: 12, pl: 2, trail: 'FR',
        phys: { offBalance: [16, 34] },   // the spin over-rotates: she is genuinely off balance until the feet catch up (its punish window)
        keys: [
          [0, null],
          [5, { px: 4, py: 84, sp: 0.1, tw: -0.8, hw: -0.6, lh: [20, 10], rh: [6, 30], re: -1, hn: 0.1, lp: 1, rp: 0.6 }, 'io'],
          [10, { px: 7, py: 85, sp: 0.02, tw: -1.5, hw: -1.25, lh: [8, 8], rh: [-16, 24], re: -1, hn: -0.08, lp: 1, rp: 0.3 }, 'io'],
          [15, { px: 12, py: 84, sp: 0.3, ch: 0.1, tw: 1.45, hw: 1.05, lh: [12, 8], rh: [4, 22], re: -1, hn: 0.3, rp: 1, lp: 0.2 }, 'io'],
          [18, { px: 13, py: 84, sp: 0.32, ch: 0.1, tw: 1.6, hw: 1.15, lh: [12, 8], rh: [-4, 20], re: -1, hn: 0.32, rp: 1, lp: 0.2 }, 'l'],
          [28, { px: 7, py: 86, sp: 0.18, tw: 0.8, hw: 0.6, rh: [12, 14], re: -1, rp: 0.5 }, 'io'],
          [40, null, 'io']
        ]
      },
      FLY_KNEE: {   // khao loi: crouch, spring off, rear knee leads at head height, arms reach then pull down
        s: 13, a: 6, r: 13, dmg: 120, z: 0, reach: 82, cost: 80, hv: 2, force: 80, kick: 1, pl: 0, trail: 'KR',
        jump: [7, 76, 66], motion: [[3, 5, 22], [5, 7, 44]],   // run-up ramps into the take-off speed
        phys: { air: [7, 27] },   // genuinely airborne: COM is over no foot by design
        keys: [
          [0, null],
          [5, { px: -3, py: 75, sp: 0.38, tw: 0.3, lh: [32, 0], rh: [28, 2], rp: 0.7, hn: 0.28 }, 'io'],
          [8, { px: 4, py: 92, sp: 0.02, tw: 0.5, hw: 0.6, lw: 1, lf: [8, 18], lt: 0.8, rw: 1, rf: [8, 46], rt: 0.6, lh: [42, 26], rh: [36, 30], hn: 0.15 }, 'o'],
          [13, { px: 8, py: 96, sp: -0.22, ch: 0.04, tw: 0.75, hw: 0.95, lw: 1, lf: [-18, 42], lt: 0.9, lk: 1, rw: 1, rf: [16, 72], rt: 0.9, lh: [40, 2], rh: [34, 0], hn: 0.35 }, 'o'],
          [19, { px: 8, py: 96, sp: -0.24, ch: 0.04, tw: 0.78, hw: 0.98, lw: 1, lf: [-20, 42], lt: 0.9, rw: 1, rf: [18, 72], rt: 0.9, lh: [36, -8], rh: [30, -10], hn: 0.38 }, 'l'],
          [26, { px: 2, py: 81, sp: 0.22, tw: 0.3, lp: 0, rp: 0.2, lh: [28, 8], rh: [16, 4], hn: 0.25 }, 'io'],
          [32, null, 'io']
        ]
      },
      RISING_KNEE: {   // anti-air: drop, then knee and both arms shoot straight up as she springs off the toes
        s: 7, a: 5, r: 24, dmg: 90, z: 0, reach: 74, cost: 60, hv: 2, kb: 2, up: 1, aa: 1, launch: 90, inv: [1, 10], kick: 1, pl: 0, trail: 'KR',
        jump: [5, 60, 10],
        phys: { air: [5, 23] },
        keys: [
          [0, null],
          [2, { px: 0, py: 74, sp: 0.32, tw: 0.3, lh: [24, 14], rh: [14, 10], hn: 0.3, rp: 0.5, lp: 0 }, 'io'],
          [5, mid({ px: 0, py: 74, sp: 0.32, tw: 0.3, lh: [24, 14], rh: [14, 10], hn: 0.3, rp: 0.5 }, { px: 4, py: 96, sp: -0.2, ch: -0.06, tw: 0.6, hw: 0.8, rw: 1, rf: [22, 86], rt: 0.9, lw: 1, lf: [0, 16], lt: 0.9, lh: [38, 30], rh: [18, 28], le: -1, re: -1, hn: 0.12 }, 0.5, { rw: 1, rf: [30, 36], rt: 0.6, lw: 0, lp: 0 }), 'io'],
          [7, { px: 4, py: 96, sp: -0.2, ch: -0.06, tw: 0.6, hw: 0.8, rw: 1, rf: [22, 86], rt: 0.9, lw: 1, lf: [0, 16], lt: 0.9, lh: [38, 30], rh: [18, 28], le: -1, re: -1, hn: 0.12 }, 'io'],
          [12, { px: 4, py: 96, sp: -0.22, ch: -0.06, tw: 0.62, hw: 0.82, rw: 1, rf: [23, 88], rt: 0.9, lw: 1, lf: [-2, 16], lt: 0.9, lh: [38, 32], rh: [17, 30], le: -1, re: -1, hn: 0.1 }, 'l'],
          [16, { px: 3, py: 90, sp: 0.0, ch: -0.02, tw: 0.5, hw: 0.55, rw: 1, rf: [36, 50], rt: 0.6, lw: 1, lf: [6, 12], lt: 0.5, lh: [32, 22], rh: [16, 20], hn: 0.18 }, 'io'],
          [22, { px: 1, py: 80, sp: 0.24, tw: 0.3, lp: 0, rp: 0.2, lh: [26, 10], rh: [14, 6], hn: 0.25 }, 'io'],
          [36, null, 'io']
        ]
      },
      TEMPLE_TEEP: {   // skip in, knee to the chest, then the whole body pushes through the sole: launches them into the wall
        s: 16, a: 4, r: 26, dmg: 70, z: 1, reach: 120, cost: 75, step: 10, hv: 2, force: 190, launch: 36, sd: 60, kick: 1, pl: 1, trail: 'AL',
        phys: { offBalance: [6, 14] },   // skip-teep: the rear foot skips up under her as the lead knee chambers, both feet briefly off the floor
        motion: [[2, 10, 30]],
        keys: (function () {
          var a = { px: 2, py: 90, sp: 0.06, lh: [26, 10], rh: [14, 8], rp: 0.8, lp: 0.3, hn: 0.2 },
              b = { px: -12, py: 87, sp: -0.05, lw: 1, lf: [18, 62], lt: 0.2, lh: [24, 14], rh: [14, -8], rp: 0, hn: 0.22 },
              c = { px: -14, py: 88, sp: -0.46, ch: -0.1, lw: 1, lf: [84, 66], lt: 0.0, lh: [22, 20], rh: [-40, -46], rp: 0, hn: 0.3 },
              d = { px: -14, py: 88, sp: -0.48, ch: -0.1, lw: 1, lf: [86, 66], lt: 0.0, lh: [22, 20], rh: [-41, -47], rp: 0, hn: 0.3 },
              e = { px: -12, py: 86, sp: -0.06, lw: 1, lf: [28, 30], lt: 0.2, rh: [14, -8], rp: 0 };
          var w = { px: 6, py: 88, sp: 0.1, lh: [26, 12], rh: [16, 4], rp: 0.6, lp: 0, hn: 0.2 },   // skip: weight onto the lead foot while the rear foot steps up
              f = { px: -11, py: 87, sp: 0.0, lh: [30, 12], rh: [18, 4], rp: 0, lp: 0 };
          return [[0, null], [4, a, 'io'], [6, w, 'io'], [9, b, 'io'], [12, mid(b, c, 0.45, { rh: [-6, -58] }), 'l'], [16, c, 'io'], [20, d, 'l'],
            [25, mid(d, e, 0.5, { rh: [-6, -58] }), 'io'], [30, e, 'io'], [34, f, 'io'], [42, null, 'io']];
        })()
      },

      /* ===== super ===== */
      EIGHT_LIMBS: {   // cut elbow on the way in, plum clinch, rear knee, lead knee, then a leaping spike elbow down
        hits: [[10, 3], [18, 3], [26, 3], [38, 4]], r: 24, dmg: 62, z: 1, reach: 84, cost: 0, hv: 2, kb: 2, inv: [0, 10], kick: 1, trail: 'FR',
        phys: { offBalance: [4, 22], air: [31, 43] },   // driving lunge + clinch knees while still travelling (feet keep stepping under her); 31-43 leaping elbow
        // leaping spike elbow: she springs off both toes and drops her weight through the elbow
        motion: [[2, 10, 72], [10, 38, 26]],
        keys: [
          [0, null],
          [6, { px: 8, py: 82, sp: 0.32, tw: 0.3, lh: [50, 10], rh: [8, 26], re: -1, hn: 0.25, rp: 0.8 }, 'io'],
          [10, { px: 10, py: 84, sp: 0.3, ch: 0.08, tw: 1.3, hw: 0.95, lh: [44, 6], rh: [4, 22], re: -1, rp: 1, hn: 0.3 }, 'o'],
          [14, { px: 9, py: 85, sp: 0.3, tw: 0.5, hw: 0.3, lh: [42, -2], rh: [38, -4], hn: 0.3, rp: 0.4, lp: 0 }, 'io'],
          [18, { px: 13, py: 92, sp: -0.3, tw: 0.6, hw: 0.85, rw: 1, rf: [26, 62], rt: 0.9, lh: [36, -12], rh: [32, -14], lp: 0, hn: 0.38 }, 'o'],
          [22, { px: 10, py: 85, sp: 0.2, tw: 0.4, rw: 1, rf: [-14, 18], lh: [40, -2], rh: [36, -4], lp: 0, hn: 0.3 }, 'io'],
          [26, { px: 13, py: 92, sp: -0.32, tw: 0.65, hw: 0.9, rw: 1, rf: [28, 64], rt: 0.9, lh: [34, -12], rh: [30, -14], lp: 0, hn: 0.38 }, 'o'],
          [31, { px: 6, py: 80, sp: 0.24, tw: 0.4, lp: 0, rp: 0.3, lh: [30, 14], rh: [10, 18], re: -1, hn: 0.25 }, 'io'],
          [35, { px: 8, py: 95, sp: -0.04, ch: -0.06, tw: 0.9, hw: 0.8, lh: [28, 20], rh: [4, 40], re: -1, rp: 1, lp: 1, hn: 0.12 }, 'io'],
          [38, { px: 14, py: 82, sp: 0.38, ch: 0.12, tw: 1.1, hw: 0.9, lh: [20, 8], rh: [10, 16], re: -1, rp: 1, hn: 0.4 }, 'i'],
          [42, { px: 15, py: 80, sp: 0.44, ch: 0.14, tw: 1.15, hw: 0.9, lh: [20, 8], rh: [12, 10], re: -1, rp: 1, hn: 0.44 }, 'l'],
          [52, { px: 6, py: 85, sp: 0.22, tw: 0.5, rh: [16, 12], re: -1, rp: 0.5 }, 'io'],
          [62, null, 'io']
        ]
      },

      /* ===== Eclipse finisher ===== */
      FIN: {
        type: 'anim', len: 130, motion: [[0, 12, 24]],
        keys: [
          [0, null],
          [12, { px: 10, py: 84, sp: 0.3, tw: 0.5, hw: 0.3, lh: [44, -2], rh: [40, -4], hn: 0.3, rp: 0.4 }, 'io'],
          [18, { px: 8, py: 85, sp: 0.36, tw: 0.4, rw: 1, rf: [-26, 16], rt: 0.3, lh: [42, -4], rh: [38, -6], hn: 0.3 }, 'io'],
          [23, { px: 14, py: 93, sp: -0.32, tw: 0.6, hw: 0.85, rw: 1, rf: [26, 62], rt: 0.9, lh: [36, -14], rh: [32, -16], lp: 1, hn: 0.38 }, 'o'],
          [30, { px: 10, py: 85, sp: 0.3, tw: 0.4, rw: 1, rf: [-24, 12], lh: [42, -4], rh: [38, -6], hn: 0.3 }, 'io'],
          [37, { px: 14, py: 93, sp: -0.32, tw: 0.2, hw: 0.1, lw: 1, lf: [30, 64], lt: 0.9, lh: [34, -14], rh: [30, -16], rp: 1, hn: 0.38 }, 'o'],
          [46, { px: 6, py: 85, sp: 0.2, tw: 0.3, lw: 1, lf: [24, 8], lh: [36, 4], rh: [28, 2], hn: 0.25 }, 'io'],
          [56, { px: -6, py: 84, sp: 0.06, tw: 0.2, lh: [28, 12], rh: [14, 8], hn: 0.2 }, 'io'],
          [64, { px: -4, py: 74, sp: 0.4, tw: 0.3, lh: [32, 0], rh: [18, -4], rp: 0.7, hn: 0.28 }, 'io'],
          [67, mid({ px: -4, py: 74, sp: 0.4, tw: 0.3, lh: [32, 0], rh: [18, -4], rp: 0.7, hn: 0.28 }, { px: 12, py: 96, sp: -0.24, ch: 0.04, tw: 0.75, hw: 0.95, lw: 1, lf: [-14, 30], lt: 0.9, rw: 1, rf: [26, 84], rt: 0.9, lh: [44, 20], rh: [38, 18], lp: 1, hn: 0.35 }, 0.5, { rw: 1, rf: [-6, 46], rt: 0.5, lw: 0.4 }), 'io'],
          [70, { px: 12, py: 96, sp: -0.24, ch: 0.04, tw: 0.75, hw: 0.95, lw: 1, lf: [-14, 30], lt: 0.9, rw: 1, rf: [26, 84], rt: 0.9, lh: [44, 20], rh: [38, 18], lp: 1, hn: 0.35 }, 'io'],
          [80, { px: 13, py: 96, sp: -0.28, ch: 0.04, tw: 0.78, hw: 0.98, lw: 1, lf: [-16, 30], lt: 0.9, rw: 1, rf: [28, 84], rt: 0.9, lh: [40, 8], rh: [34, 6], lp: 1, hn: 0.38 }, 'l'],
          [92, { px: 8, py: 78, sp: 0.3, tw: 0.4, lw: 0.5, lf: [26, 8], rw: 0.5, rf: [-20, 8], lh: [28, 8], rh: [18, 4], hn: 0.3 }, 'io'],
          [108, { px: 0, py: 88, sp: 0.06, ch: 0.0, tw: 0.2, hw: 0.15, lh: [16, -6], rh: [14, -6], le: -1, re: -1, hn: 0.2, lp: 0.2, rp: 0.2 }, 'io'],
          [122, { px: 0, py: 87, sp: 0.32, ch: 0.08, tw: 0.2, hw: 0.15, lh: [18, -2], rh: [16, -2], le: -1, re: -1, hn: 0.6, lp: 0.2, rp: 0.2 }, 'io'],
          [130, { px: 0, py: 87, sp: 0.33, ch: 0.08, tw: 0.2, hw: 0.15, lh: [18, -2], rh: [16, -2], le: -1, re: -1, hn: 0.62, lp: 0.2, rp: 0.2 }, 'l']
        ]
      },
      FIN_VICTIM: {
        type: 'victim', len: 150,
        // [frame, dx (+ toward the winner), dy up, rot (+ falls backward), scale, alpha]
        path: [[0, 0, 0, 0, 1, 1], [20, 2, 0, -0.1, 1, 1], [26, 0, 4, -0.22, 1, 1], [40, 0, 6, -0.3, 1, 1], [56, -4, 0, -0.12, 1, 1],
          [68, -4, 0, -0.18, 1, 1], [74, -14, 26, 0.7, 1, 1], [88, -46, 18, 1.3, 1, 1], [100, -58, 0, 1.57, 1, 1], [150, -58, 0, 1.57, 1, 1]],
        keys: [
          [0, { px: -4, py: 80, sp: 0.25, hn: 0.45, lh: [16, -30], rh: [4, -34] }],
          [24, { px: -2, py: 76, sp: 0.7, ch: 0.2, hn: 0.5, lh: [20, -26], rh: [12, -30], le: -1, re: -1 }, 'o'],
          [32, { px: -3, py: 78, sp: 0.55, ch: 0.15, hn: 0.45, lh: [18, -28], rh: [8, -32] }, 'io'],
          [38, { px: -2, py: 74, sp: 0.8, ch: 0.25, hn: 0.55, lh: [22, -30], rh: [14, -34] }, 'o'],
          [60, { px: -4, py: 78, sp: 0.4, ch: 0.1, hn: 0.4, lh: [14, -32], rh: [4, -36] }, 'io'],
          [66, mid({ px: -4, py: 78, sp: 0.4, ch: 0.1, hn: 0.4, lh: [14, -32], rh: [4, -36] }, { px: 0, py: 88, sp: -0.4, hn: -0.6, lh: [-6, 30], rh: [-20, 26], le: -1, re: -1, lw: 1, rw: 1, lf: [24, 14], rf: [-14, 8] }, 0.45, { lh: [-2, -66], rh: [-12, -64] }), 'i'],
          [74, { px: 0, py: 88, sp: -0.4, hn: -0.6, lh: [-6, 30], rh: [-20, 26], le: -1, re: -1, lw: 1, rw: 1, lf: [24, 14], rf: [-14, 8] }, 'o'],
          [100, { px: 0, py: 88, sp: 0, hn: -0.4, lh: [-30, 4], rh: [-40, -4], lw: 1, rw: 1, lf: [26, 12], rf: [-12, 4] }, 'io'],
          [150, { px: 0, py: 88, sp: 0, hn: -0.5, lh: [-34, 0], rh: [-44, -6], lw: 1, rw: 1, lf: [28, 10], rf: [-10, 4] }, 'io']
        ]
      }
    }
  });
})();

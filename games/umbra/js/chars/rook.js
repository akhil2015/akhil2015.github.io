/* Rook: capoeira busker from the crossing. Unarmed. Long dreadlocks, loose abada trousers with a knotted corda,
   bare torso with a cord necklace. Fights to the rhythm: ginga evasion, crescent and spinning kicks, cartwheels. */
(function () {
  'use strict';
  var MMA = window.MMA || (window.MMA = {});
  if (!MMA.chars) return;   // engine not loaded

  var FIN = 'rook.FIN';
  var PI = Math.PI, TAU = Math.PI * 2;
  var SW = 31;   // physics.stance: half stance width (the sim plants the lead ankle at +SW, the rear at -(SW + 3))

  /* Cartwheel / inverted pose helper (render data only, floats are fine).
     rot: whole-body rotation (- = forward, head over), px/py: hips.
     wl, wr: lead / rear leg WORLD angle measured from straight down, + toward the opponent (ll / lr: leg radius).
     al, ar: lead / rear arm WORLD angle measured from straight up, + toward the opponent.
     The IK is solved before the rotation, so targets are converted back into the unrotated body frame.
     Feet never go below the floor (y 7) in world space. */
  function cw(rot, px, py, wl, wr, al, ar, extra, ll, lr) {
    var AL = 58, hy = py - 3, c = Math.cos(-rot), sn = Math.sin(-rot);
    function foot(w, L) {
      var x = Math.sin(w) * L, y = hy - Math.cos(w) * L;
      if (y < 7) y = 7;
      var dy = y - hy;
      return [px + x * c - dy * sn, hy + x * sn + dy * c];
    }
    var b1 = al + rot, b2 = ar + rot;
    var o = {
      rot: rot, px: px, py: py, sp: 0, ch: 0, hn: 0.05, tw: 0.15, hw: 0.15,
      lw: 1, rw: 1, lf: foot(wl, ll || 88), rf: foot(wr, lr || 88),
      lh: [Math.sin(b1) * AL, Math.cos(b1) * AL], rh: [Math.sin(b2) * AL, Math.cos(b2) * AL], le: 1, re: -1, lt: 0.6, rt: 0.6, lp: 0, rp: 0
    };
    if (extra) for (var k in extra) o[k] = extra[k];
    return o;
  }
  /* cartwheel (au): one full forward revolution over D frames from o+3, sampled in 9 equal segments (~0.7 rad each).
     Limbs are authored in the world frame at take-off/landing and in the body frame ({b:x}) while inverted, so every
     joint moves less than ~40 px per frame. chop = land with the batido heel. */
  function auKeys(o, chop, D) {
    D = D || 18;
    var out = [[o + 3, { px: -3, py: 76, sp: 0.4, hn: 0.05, lh: [18, 40], rh: [8, 40], lp: 0.2, rp: 0.6 }, 'io']];
    // half-way into the first segment: lead foot still on its planted spot (world), rear foot peeling off the floor
    var mx = 0.5, mhy = 79, lx = SW + 3 - mx, ly = 72, rx = -42.4 - mx, ry = mhy - 24.2;
    out.push([o + 3 + D / 18, cw(-TAU / 18, mx, 82, Math.atan2(lx, ly), Math.atan2(rx, ry), 0.91, 0.7, { sp: 0.2, lt: 0, rt: 0.3, rp: 0.3 },
      Math.sqrt(lx * lx + ly * ly), Math.sqrt(rx * rx + ry * ry)), 'io']);
    var PY = [88, 96, 104, 110, 110, 104, 97, 90, 87];
    var WL = [0.354, 0.35, -0.4, -1.25, -2.15].concat(chop ? [-2.95, 2.6, 2.4, 2.2] : [-2.95, 2.4, 1.4, 0.3]);
    var WR = [-0.9, -1.75, -2.45, { b: -0.5 }, { b: -0.5 }, 1.8, 1.0, 0.1, -0.19], RR = [70, 80, 88, 88, 88, 88, 80, 66], LR = [88, 88, 66, 80];
    for (var k = 1; k <= 9; k++) {
      var rot = -TAU * k / 9, f = o + 3 + D * k / 9, r = k === 9 ? 0 : rot;
      var wl = WL[k - 1], wr = WR[k - 1];
      wl = wl.b != null ? wl.b + rot : wl; wr = wr.b != null ? wr.b + rot : wr;
      var al = k === 1 ? 1.4 : 0.35 - rot, ar = k === 1 ? 1.2 : -0.3 - rot;
      out.push([f, cw(r, 4, PY[k - 1], wl, wr, al, ar, k === 9 ? { spin: -1 } : k < 3 ? { lt: 0 } : null, LR[k - 1] || 88, RR[k - 1] || 88), k === 1 ? 'io' : 'l']);
    }
    var e = o + 3 + D;
    if (chop) {
      out.push([e + 2, cw(0, 6, 84, 1.45, -0.19, 1.0, 0.6, { sp: 0.2, hn: 0.2, lt: 0.5, rf: [-12.6, 7] }), 'l']);
      out.push([e + 4, cw(0, 6, 84, 1.3, -0.19, 1.1, 1.0, { sp: 0.22, hn: 0.2, lt: 0.5, rf: [-12.6, 7] }), 'l']);
    } else out.push([e + 3, cw(0, 2, 81, 0.33, -0.36, 0.9, 0.6, { sp: 0.25, hn: 0.2 }), 'io']);
    return out;
  }
  // armada body: turn away, rear leg lifts behind, wheels over the top (keys every 3 frames = 60 deg of arc) and out
  function armKeys(o) {
    return [
      [o + 5, { px: -2, py: 79, sp: 0.3, ch: 0.08, tw: -0.9, hw: -0.7, hn: -0.05, lh: [-12, 18], rh: [30, -6], lp: 0.8, rp: 0.2 }, 'io'],
      [o + 8, { px: 0, py: 82, sp: 0.32, ch: 0.08, tw: -1.2, hw: -1.0, hn: -0.2, lh: [-28, 10], rh: [34, -8], lp: 1, rw: 1, rf: [-60, 30], rt: 0.6 }, 'io'],
      [o + 11, { px: 3, py: 85, sp: 0.2, ch: 0.05, tw: -0.8, hw: -0.4, hn: -0.1, lh: [-26, 12], rh: [26, 2], lp: 1, rw: 1, rf: [-74, 130], rt: 0.8 }, 'l'],
      [o + 14, { px: 6, py: 88, sp: 0.0, tw: 0.2, hw: 0.5, hn: 0.1, lh: [-18, 16], rh: [6, 6], lp: 1, rw: 1, rf: [8, 172], rt: 0.9 }, 'l'],
      [o + 17, { px: 10, py: 90, sp: -0.18, ch: -0.05, tw: 1.1, hw: 1.3, hn: 0.25, lh: [-6, 20], rh: [-24, -10], lp: 1, rw: 1, rf: [80, 144], rt: 1 }, 'l'],
      [o + 20, { px: 12, py: 90, sp: -0.22, ch: -0.05, tw: 1.3, hw: 1.5, hn: 0.3, lh: [0, 20], rh: [-28, -14], lp: 1, rw: 1, rf: [98, 108], rt: 1 }, 'l']
    ];
  }
  function ext(a, b) { var o = {}, k; for (k in a) o[k] = a[k]; for (k in b) o[k] = b[k]; return o; }

  // long locks gathered behind the head: a lagging chain in local space (hangs toward the floor even when inverted)
  function locks(J, x) {
    var sw = x.sway, pts = [x.head(-8, 2)], n = 7, len = 46;
    for (var j = 1; j <= n; j++) {
      var u = j / n, dx = -0.32 - sw[0] * 0.22 * u + Math.sin(x.t + j * 0.6) * 0.05 * u, dy = -1 - sw[1] * 0.2 * u;
      var l = Math.sqrt(dx * dx + dy * dy) || 1, q = pts[j - 1];
      pts.push([q[0] + dx / l * len / n, q[1] + dy / l * len / n]);
    }
    return pts;
  }
  // the corda (capoeira belt cord): knot on the lead hip, two tails that swing with the hips
  function corda(J, x) {
    var P = J.P, a = J.a1, n = [Math.cos(a), -Math.sin(a)], t = [Math.sin(a), Math.cos(a)];
    var k = x.add(P, n, 9, t, 6), sw = x.sway[0];
    var t1 = [[k[0], k[1]], [k[0] + 1 - sw * 2, k[1] - 9], [k[0] - 1 - sw * 4.5, k[1] - 19]];
    var t2 = [[k[0] + 1, k[1]], [k[0] + 5 - sw * 2, k[1] - 7], [k[0] + 6 - sw * 4, k[1] - 15]];
    return { k: k, t1: t1, t2: t2 };
  }


  /* Key smoother (render data only). Expands every authored segment into 1-frame sub-keys that follow the segment's
     easing, but moves hands and feet along ARCS (polar about the shoulder / hip) instead of straight chords, so a limb
     never cuts through its own joint and the IK elbow/knee never flips mid-swing. `spin` is folded into rot. */
  var EZ = {
    l: function (t) { return t; }, o: function (t) { var u = 1 - t; return 1 - u * u * u; }, i: function (t) { return t * t; },
    io: function (t) { return t * t * (3 - 2 * t); }, b: function (t) { var c = 1.9, u = t - 1; return 1 + (c + 1) * u * u * u + c * u * u; }
  };
  function lerpA(a, b, t) { var d = b - a; while (d > PI) d -= TAU; while (d < -PI) d += TAU; return a + d * t; }
  function arcV(A, B, cA, cB, c, t) {
    var a0 = Math.atan2(A[1] - cA[1], A[0] - cA[0]), r0 = Math.hypot(A[0] - cA[0], A[1] - cA[1]);
    var a1 = Math.atan2(B[1] - cB[1], B[0] - cB[0]), r1 = Math.hypot(B[0] - cB[0], B[1] - cB[1]);
    var a = lerpA(a0, a1, t), r = r0 + (r1 - r0) * t;
    return [c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r];
  }
  function mixP(A, B, t) {
    var o = {}, k;
    for (k in B) if (typeof B[k] === 'number') o[k] = (A[k] == null ? B[k] : A[k]) + (B[k] - (A[k] == null ? B[k] : A[k])) * t;
    var SH = [0, -7];
    o.lh = arcV(A.lh, B.lh, SH, SH, SH, t); o.rh = arcV(A.rh, B.rh, SH, SH, SH, t);
    var hA = [A.px, A.py - 3], hB = [B.px, B.py - 3], hc = [o.px, o.py - 3];
    o.lf = arcV(A.lf, B.lf, hA, hB, hc, t); o.rf = arcV(A.rf, B.rf, hA, hB, hc, t);
    return o;
  }
  function sm(keys, base) {
    var out = [], prev = null, turn = 0;
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i], d = k[1] || {}, F = ext(base, d);
      if (d.spin) turn += d.spin * TAU;
      F.rot = (d.rot || 0) + turn; delete F.spin;
      if (prev) {
        var f0 = prev.f, f1 = k[0], ez = EZ[k[2] || 'io'], n = Math.max(1, Math.round(f1 - f0));
        for (var j = 1; j < n; j++) out.push([f0 + (f1 - f0) * j / n, mixP(prev.F, F, ez(j / n)), 'l']);
        out.push([f1, F, 'l']);
      } else out.push([k[0], F]);
      prev = { f: k[0], F: F };
    }
    return out;
  }

  var DEF = {
    id: 'rook',
    name: 'Rook',
    style: 'Capoeira busker',
    homeArena: 'crossing',
    color: '#ffc21a',
    backstory: 'Rook plays the berimbau under the flickering signal at the crossing, and when the light turns red the whole intersection becomes his roda. He learned the game from an old mestre who swept the tram depot, and learned the rest from the bookies who tried to move him off their corner. He never throws the first kick and never stops moving, smiling through the ginga until the other fighter loses the beat. The crossing pays him in coins, and in the ones who go home limping.',
    weapon: null,
    stats: { power: 83, speed: 114, reach: 108, stamina: 106, grapple: 88 },
    physics: { mass: 70, height: 101, accel: 8, walk: 46, balance: 860, stance: SW },
    // ginga-flavoured guard: low and square, lead forearm across the face, rear hand low and loose
    stance: { py: 81, sp: 0.26, ch: 0.06, hn: 0.18, tw: 0.42, hw: 0.36, lh: [20, 22], le: -1, lu: 0.9, rh: [30, -16], re: -1, rp: 0.5 },
    gait: { bob: 3, sway: 2.5, lean: 0.05 },
    // ginga: the weight rocks back and low with the lead forearm across the face, then forward as the rear arm takes over
    idle: { len: 56, keys: [
      [0, null],
      [14, { px: -6, py: 76, sp: 0.34, tw: 0.6, hw: 0.5, hn: 0.22, lh: [10, 28], rh: [30, -18] }, 'io'],
      [28, { px: 2, py: 79, sp: 0.22, tw: 0.15, hw: 0.1, hn: 0.14, lh: [26, 8], rh: [14, 18] }, 'io'],
      [42, { px: -6, py: 76, sp: 0.34, tw: 0.6, hw: 0.5, hn: 0.22, lh: [10, 28], rh: [30, -18] }, 'io'],
      [56, null, 'io']
    ] },
    trait: {
      name: 'Ginga', desc: 'Always swaying: after 40 frames without attacking, the next clean strike or throw slips past him (once every 4 seconds). Light frame: takes 10% more balance damage.',
      mods: { balance: 110 }
    },
    passive: {
      name: 'On the Beat', desc: 'Each consecutive clean hit adds +6% damage (max +18%), and meter builds while the rhythm keeps going.',
      mods: {}
    },
    hooks: {
      // rhythm: ctx.combo counts the clean hits before this one (resets 60 frames after the last hit)
      onHit: function (c) { var b = c.combo > 3 ? 3 : c.combo; if (b > 0) c.dmg = (c.dmg * (100 + 6 * b) / 100) | 0; },
      // ginga evasion: v[0] = frame of the last evade (deterministic, kept in the state)
      onHurt: function (c) {
        if (c.idle >= 40 && c.frame - c.v[0] >= 240) { c.evade = 1; c.v[0] = c.frame; }
      },
      onFrame: function (c) { if (c.combo >= 2) c.mtGain = 1; }
    },
    // hints for the CPU / docs (the current engine AI reads the kit itself; these are informational)
    ai: { range: 112, poke: ['PONTEIRA', 'CHAPA_BAIXA', 'GALOPANTE'], punish: 'ARMADA', antiAir: 'MEIA_LUA_FRENTE', approach: 'AU_BATIDO', note: 'Mid-range kicker. Stay at foot range, wait in neutral for Ginga to charge, punish with Armada.' },
    body: {
      sc: 1.01, sh: 0.9, arm: 0.84, leg: 0.9, neck: 0.9, hips: 0.94, pants: 1, dreads: 1, hair: 1.6,
      parts: [
        { // long gathered locks
          layer: 'back',
          draw: function (c, J, x) { x.tube(c, locks(J, x), 5.2, 3.0); c.fill(); }
        },
        { // the wrap binding the locks
          layer: 'back', accent: true,
          draw: function (c, J, x, col) {
            var p = locks(J, x)[2];
            if (col) c.fillStyle = col.band;
            x.circ(c, p[0], p[1], 4.8); c.fill();
          }
        },
        { // corda tails swinging from the lead hip
          layer: 'body', accent: true,
          draw: function (c, J, x, col) {
            var q = corda(J, x);
            if (col) c.fillStyle = col.band;
            x.tube(c, q.t1, 1.8, 1.4); c.fill();
            x.tube(c, q.t2, 1.6, 1.2); c.fill();
            x.circ(c, q.k[0], q.k[1], 3.4); c.fill();
            x.circ(c, q.t1[2][0], q.t1[2][1], 2.4); c.fill();
            x.circ(c, q.t2[2][0], q.t2[2][1], 2.2); c.fill();
          }
        },
        { // cord necklace with a carved pendant resting on the bare chest
          layer: 'body', accent: true,
          draw: function (c, J, x, col) {
            var N = J.N, a = J.a2, n = [Math.cos(a), -Math.sin(a)], t = [Math.sin(a), Math.cos(a)];
            var p0 = x.add(N, n, 2, t, 2), p1 = x.add(N, n, 8, t, -6), p2 = x.add(N, n, 11.5, t, -13);
            if (col) c.fillStyle = col.band;
            x.tube(c, [p0, p1, p2], 1.1, 1.1); c.fill();
            var d = x.add(N, n, 12.8, t, -16.5);
            c.save(); c.translate(d[0], d[1]); c.rotate(-a);
            c.beginPath(); c.moveTo(0, 3.2); c.lineTo(2.6, -1); c.lineTo(0.6, -5.6); c.lineTo(-1.6, -1); c.closePath(); c.fill();
            c.restore();
          }
        }
      ]
    },

    normals: {
      P: 'GALOPANTE', FP: 'ASFIXIANTE', BP: 'GODEME', DP: 'CABECADA',
      K: 'PONTEIRA', FK: 'BENCAO', BK: 'MEIA_LUA_FRENTE', DK: 'CHAPA_BAIXA', UK: 'MARTELO',
      G: 'GRAB'
    },
    combos: [
      { name: 'Jogo de Dentro', input: 'P,P,K', moves: ['GALOPANTE', 'GODEME', 'BENCAO'], tip: 'Slap, backhand, then the blessing kick shoves them back to kick range.' },
      { name: 'Malandragem', input: 'K,D+K,U+K', moves: ['PONTEIRA', 'CHAPA_BAIXA', 'MARTELO'], tip: 'Toe to the gut, sole to the knee, instep to the jaw: high, low, high.' }
    ],
    specials: [
      { name: 'Armada', input: 'D,B+K', move: 'ARMADA', meter: 0, tip: 'Spinning outside crescent kick. Huge damage and push, but a whiff leaves his back turned.' },
      { name: 'Meia Lua de Compasso', input: 'D,F+K', move: 'COMPASSO', meter: 0, tip: 'Hands to the floor, heel wheels over the top and launches. Very slow; punishable on block.' },
      { name: 'Au Batido', input: 'D,B+P', move: 'AU_BATIDO', meter: 0, tip: 'Cartwheel forward through strikes and projectiles, landing with a chopping heel.' },
      { name: 'Rasteira', input: 'D,D+K', move: 'RASTEIRA', meter: 150, tip: 'Floor sweep that takes the legs out. Block low. Long recovery if it misses.' }
    ],
    super: { name: 'Roda Viva', move: 'RODA_VIVA', meter: 1000, tip: 'Grab + Kick with a full meter: martelo, meia lua and a bencao push kick, all on one leg without touching down.' },
    finisher: { name: 'Volta ao Mundo', input: 'F,B,F,D+K', move: 'FIN', victim: 'FIN_VICTIM', tip: 'After a standing KO: ginga, cartwheel into the dark and an armada that spins them out of the light.' },

    moves: {
      /* ---------- hands ---------- */
      // open-hand slap to the ear, swung from high outside
      GALOPANTE: {
        s: 6, a: 3, r: 11, dmg: 38, z: 0, reach: 96, cost: 24, step: 8, hv: 0, kb: 2, pl: 2, trail: 'FL',
        keys: [[0, null],
          [3, { px: -2, py: 80, sp: 0.16, tw: 0.6, hw: 0.45, lh: [8, 32], le: 1, lu: 0.85, hn: 0.22, rh: [20, -26] }, 'io'],
          [6, { px: 6, py: 79, sp: 0.3, ch: 0.05, tw: -0.4, hw: -0.2, lh: [48, 12], le: 1, hn: 0.26, lp: 0.3, rp: 0.6, rh: [18, -24] }, 'l'],
          [9, { px: 7, py: 79, sp: 0.32, ch: 0.05, tw: -0.5, hw: -0.25, lh: [44, 0], le: 1, hn: 0.26, lp: 0.35, rp: 0.6, rh: [18, -24] }, 'l'],
          [15, { px: 2, py: 80, sp: 0.24, tw: 0.2, lh: [28, 14], le: 1, rh: [20, -30] }, 'io'],
          [20, null, 'io']
        ]
      },
      // rear palm thrust to the face
      ASFIXIANTE: {
        s: 9, a: 3, r: 14, dmg: 64, z: 0, reach: 102, cost: 40, step: 11, hv: 1, kb: 3, pl: 2, trail: 'FR',
        keys: [[0, null],
          [4, { px: -5, py: 80, sp: 0.12, tw: 0.05, hw: 0.05, rh: [8, -6], lh: [22, 22], rp: 0.2, hn: 0.2 }, 'io'],
          [9, { px: 10, py: 78, sp: 0.36, ch: 0.08, tw: 1.05, hw: 0.95, rh: [74, 14], lh: [14, 18], rp: 1, lp: 0.1, hn: 0.3 }, 'l'],
          [12, { px: 11, py: 78, sp: 0.38, ch: 0.08, tw: 1.1, hw: 1.0, rh: [76, 14], lh: [14, 18], rp: 1, lp: 0.1, hn: 0.3 }, 'l'],
          [19, { px: 4, py: 80, sp: 0.28, tw: 0.55, hw: 0.5, rh: [36, -4], lh: [18, 20], rp: 0.6 }, 'io'],
          [26, null, 'io']
        ]
      },
      // lead backhand: shoulders close, then the back of the fist whips out
      GODEME: {
        s: 10, a: 3, r: 15, dmg: 74, z: 0, reach: 94, cost: 42, step: 8, hv: 1, kb: 3, pl: 2, trail: 'FL',
        keys: [[0, null],
          [5, { px: -2, py: 80, sp: 0.22, tw: 0.75, hw: 0.55, lh: [6, 4], lu: 0.8, rh: [20, -20], hn: 0.25, lp: 0 }, 'io'],
          [10, { px: 7, py: 79, sp: 0.26, tw: -0.7, hw: -0.45, lh: [58, 14], hn: 0.22, lp: 0.6, rp: 0.3, rh: [20, -24] }, 'l'],
          [13, { px: 8, py: 79, sp: 0.26, tw: -0.8, hw: -0.5, lh: [56, 10], hn: 0.22, lp: 0.6, rp: 0.3, rh: [20, -24] }, 'l'],
          [21, { px: 3, py: 80, sp: 0.24, tw: 0.0, lh: [30, 14], rh: [22, -30] }, 'io'],
          [28, null, 'io']
        ]
      },
      // diving headbutt to the stomach
      CABECADA: {
        s: 11, a: 3, r: 18, dmg: 62, z: 1, reach: 82, cost: 45, step: 16, hv: 1, kb: 3, body: 1, sd: 70, trail: 'H',
        phys: { offBalance: [6, 30] },   // deliberate diving headbutt: the body is thrown past the lead foot
        keys: [[0, null],
          [5, { px: -5, py: 76, sp: 0.4, hn: -0.1, lh: [18, 2], rh: [12, -24], rp: 0.4 }, 'io'],
          [8, { px: 2, py: 74, sp: 0.7, ch: 0.08, hn: -0.05, lh: [14, -30], rh: [2, -38], rp: 0.8, lw: 1, lf: [38, 16] }, 'io'],
          [11, { px: 12, py: 70, sp: 0.95, ch: 0.12, hn: 0.05, lh: [-14, -36], rh: [-26, -32], lp: 0.3, rp: 1, lw: 1, lf: [42.6, 9] }, 'io'],
          [14, { px: 13, py: 70, sp: 0.97, ch: 0.12, hn: 0.06, lh: [-16, -36], rh: [-28, -32], lp: 0.3, rp: 1, lw: 1, lf: [39.8, 9] }, 'l'],
          [23, { px: 6, py: 76, sp: 0.5, hn: 0.1, lh: [16, 8], rh: [14, -24], rp: 0.6, lw: 1, lf: [38, 16] }, 'io'],
          [32, null, 'io']
        ]
      },

      /* ---------- kicks ---------- */
      // ponteira: rear-leg front snap kick, ball of the foot into the body
      PONTEIRA: {
        s: 8, a: 3, r: 15, dmg: 50, z: 1, reach: 110, cost: 40, step: 4, hv: 0, kb: 2, sd: 50, kick: 1, pl: 2, trail: 'AR',
        keys: [[0, null],
          [3, { px: 10, py: 81, sp: 0.12, tw: 0.3, hw: 0.4, rw: 1, rf: [-12, 30], rt: 0.3, lp: 0.1, lh: [22, 20], rh: [18, -18], hn: 0.2 }, 'io'],
          [5, { px: 14, py: 83, sp: 0.0, tw: 0.4, hw: 0.6, rw: 1, rf: [22, 58], rt: 0.4, lp: 0.1, lh: [22, 20], rh: [12, -16] }, 'l'],
          [8, { px: 19, py: 85, sp: -0.16, ch: -0.04, tw: 0.5, hw: 0.82, rw: 1, rf: [88, 96], rt: 0.55, lp: 0.1, lh: [22, 22], rh: [4, -10], hn: 0.28 }, 'l'],
          [11, { px: 19, py: 85, sp: -0.18, ch: -0.04, tw: 0.5, hw: 0.82, rw: 1, rf: [89, 96], rt: 0.55, lp: 0.1, lh: [22, 22], rh: [4, -10], hn: 0.28 }, 'l'],
          [17, { px: 13, py: 83, sp: 0.06, tw: 0.3, hw: 0.4, rw: 1, rf: [20, 44], rt: 0.3, lp: 0.1, rh: [14, -24] }, 'io'],
          [26, null, 'io']
        ]
      },
      // bencao: the "blessing", a flat-soled push kick to the chest
      BENCAO: {
        s: 12, a: 3, r: 19, dmg: 68, z: 1, reach: 118, cost: 55, step: 3, hv: 1, force: 150, sd: 90, kick: 1, pl: 2, trail: 'AR',
        keys: [[0, null],
          [6, { px: 8, py: 82, sp: 0.04, tw: 0.25, hw: 0.4, rw: 1, rf: [30, 56], rt: 0.0, lp: 0.1, lh: [24, 20], rh: [14, -10], hn: 0.2 }, 'io'],
          [12, { px: 19, py: 86, sp: -0.32, ch: -0.06, tw: 0.4, hw: 0.7, rw: 1, rf: [96, 96], rt: -0.3, lp: 0.1, lh: [22, 22], rh: [-10, -14], hn: 0.3 }, 'l'],
          [15, { px: 19, py: 86, sp: -0.34, ch: -0.06, tw: 0.4, hw: 0.7, rw: 1, rf: [97, 96], rt: -0.3, lp: 0.1, lh: [22, 22], rh: [-12, -14], hn: 0.3 }, 'l'],
          [24, { px: 11, py: 83, sp: -0.04, tw: 0.3, hw: 0.4, rw: 1, rf: [26, 56], rt: 0.1, lp: 0.1, rh: [12, -24] }, 'io'],
          [34, null, 'io']
        ]
      },
      // meia lua de frente: straight leg sweeps up and across in a crescent at head height
      MEIA_LUA_FRENTE: {
        s: 14, a: 4, r: 20, dmg: 96, z: 0, reach: 116, cost: 68, step: 4, hv: 1, kb: 3, aa: 1, kick: 1, pl: 2, trail: 'AR',
        keys: [[0, null],
          [5, { px: 10, py: 80, sp: 0.22, tw: 0.1, hw: 0.05, rp: 0.9, lh: [24, 22], rh: [14, -24], hn: 0.2 }, 'io'],
          [9, { px: 13, py: 84, sp: 0.05, tw: 0.3, hw: 0.45, rw: 1, rf: [40, 40], rt: 0.6, lp: 0.1, lh: [22, 22], rh: [2, -28], hn: 0.24 }, 'io'],
          [12, { px: 19, py: 87, sp: -0.15, tw: 0.5, hw: 0.8, rw: 1, rf: [64, 118], rt: 0.85, lp: 0.1, lh: [20, 22], rh: [-14, -26], hn: 0.28 }, 'l'],
          [14, { px: 24, py: 89, sp: -0.22, ch: -0.06, tw: 0.75, hw: 1.1, rw: 1, rf: [60, 168], rt: 0.9, lp: 0.1, lh: [18, 22], rh: [-24, -22], hn: 0.32 }, 'l'],
          [18, { px: 25, py: 89, sp: -0.24, ch: -0.06, tw: 0.9, hw: 1.25, rw: 1, rf: [94, 140], rt: 0.9, lp: 0.1, lh: [18, 22], rh: [-28, -20], hn: 0.34 }, 'l'],
          [26, { px: 13, py: 84, sp: -0.05, tw: 0.6, hw: 0.7, rw: 1, rf: [62, 40], rt: 0.4, lp: 0.1, rh: [-4, -28] }, 'io'],
          [32, { px: 8, py: 81, sp: 0.18, tw: 0.4, rw: 1, rf: [-22, 26], lp: 0.1, rh: [16, -32] }, 'io'],
          [38, null, 'io']
        ]
      },
      // chapa baixa: lead-leg side stomp to the knee, torso tilts away
      CHAPA_BAIXA: {
        s: 10, a: 3, r: 17, dmg: 44, z: 2, reach: 112, cost: 42, step: 4, hv: 0, kb: 2, leg: 150, kick: 1, pl: 2, trail: 'AL',
        keys: [[0, null],
          [3, { rp: 0, px: -20, py: 80, sp: 0.14, tw: 0.35, hw: 0.4, lh: [20, 20], rh: [18, -26], hn: 0.22 }, 'io'],
          [5, { rp: 0, px: -26, py: 81, sp: 0.12, tw: 0.4, hw: 0.5, lw: 1, lf: [24, 40], lt: 0.1, lh: [20, 20], rh: [16, -24], hn: 0.25 }, 'io'],
          [10, { rp: 0, px: -28, py: 82, sp: -0.18, ch: -0.06, tw: 0.6, hw: 0.8, lw: 1, lf: [80, 28], lt: -0.2, lh: [18, 22], rh: [4, -20], hn: 0.36 }, 'l'],
          [13, { rp: 0, px: -28, py: 82, sp: -0.19, ch: -0.06, tw: 0.6, hw: 0.8, lw: 1, lf: [81, 27], lt: -0.2, lh: [18, 22], rh: [4, -20], hn: 0.36 }, 'l'],
          [20, { rp: 0, px: -27, py: 81, sp: 0.1, tw: 0.4, lw: 1, lf: [36, 24], lt: 0.1, rh: [16, -28] }, 'io'],
          [24, { rp: 0, px: -14, py: 81, sp: 0.14, tw: 0.4, lw: 1, lf: [23, 8], lt: 0, rh: [18, -30] }, 'io'],
          [30, null, 'io']
        ]
      },
      // martelo: rear-leg roundhouse with the instep to the jaw, knee chambers first
      MARTELO: {
        s: 13, a: 3, r: 19, dmg: 86, z: 0, reach: 112, cost: 62, step: 6, hv: 1, kb: 3, kick: 1, pl: 2, trail: 'AR',
        keys: [[0, null],
          [5, { px: 11, py: 79, sp: 0.18, tw: 0.35, hw: 0.3, rp: 0.85, lh: [22, 22], rh: [16, -16] }, 'io'],
          [9, { px: 16, py: 84, sp: -0.05, tw: 0.7, hw: 0.9, rw: 1, rf: [42, 44], rt: 0.5, lp: 0.1, lh: [20, 22], rh: [-6, -30], hn: 0.26 }, 'io'],
          [13, { px: 21, py: 88, sp: -0.42, ch: -0.08, tw: 1.05, hw: 1.45, rw: 1, rf: [86, 140], rt: 1, lp: 0.1, lh: [16, 22], rh: [-28, -28], hn: 0.32 }, 'l'],
          [16, { px: 21, py: 88, sp: -0.44, ch: -0.08, tw: 1.1, hw: 1.5, rw: 1, rf: [88, 138], rt: 1, lp: 0.1, lh: [16, 22], rh: [-30, -28], hn: 0.32 }, 'l'],
          [24, { px: 14, py: 84, sp: -0.1, tw: 0.7, hw: 0.8, rw: 1, rf: [30, 70], rt: 0.5, lp: 0.1, rh: [-4, -32] }, 'io'],
          [35, null, 'io']
        ]
      },

      /* ---------- specials ---------- */
      // armada: turn the back, look over the shoulder, then the rear leg wheels round in a huge outside arc
      ARMADA: {
        s: 16, a: 4, r: 28, dmg: 100, z: 0, reach: 118, cost: 78,   /* balance pass: was dmg 122 reach 124 r24 */ step: 8, hv: 2, kb: 6, kick: 1, pl: 2, trail: 'AR',
        keys: [[0, null],
          [5, { px: 6, py: 79, sp: 0.3, ch: 0.08, tw: -0.9, hw: -0.7, hn: -0.05, lh: [-12, 18], rh: [30, -6], lp: 0.1, rp: 0.2 }, 'io'],
          [8, { px: 8, py: 82, sp: 0.32, ch: 0.08, tw: -1.2, hw: -1.0, hn: -0.2, lh: [-28, 10], rh: [34, -8], lp: 0.1, rw: 1, rf: [-60, 30], rt: 0.6 }, 'io'],
          [11, { px: 11, py: 85, sp: 0.2, ch: 0.05, tw: -0.8, hw: -0.4, hn: -0.1, lh: [-26, 12], rh: [26, 2], lp: 0.1, rw: 1, rf: [-74, 130], rt: 0.8 }, 'l'],
          [14, { px: 14, py: 88, sp: 0.0, tw: 0.2, hw: 0.5, hn: 0.1, lh: [-18, 16], rh: [6, 6], lp: 0.1, rw: 1, rf: [8, 172], rt: 0.9 }, 'l'],
          [17, { px: 18, py: 90, sp: -0.18, ch: -0.05, tw: 1.1, hw: 1.3, hn: 0.25, lh: [-6, 20], rh: [-24, -10], lp: 0.1, rw: 1, rf: [80, 144], rt: 1 }, 'l'],
          [20, { px: 20, py: 90, sp: -0.22, ch: -0.05, tw: 1.3, hw: 1.5, hn: 0.3, lh: [0, 20], rh: [-28, -14], lp: 0.1, rw: 1, rf: [98, 108], rt: 1 }, 'l'],
          [29, { px: 15, py: 84, sp: 0.1, tw: 1.0, hw: 1.0, lh: [16, 22], rh: [-12, -24], lp: 0.1, rw: 1, rf: [58, 40], rt: 0.4 }, 'io'],
          [38, { px: 10, py: 81, sp: 0.22, tw: 0.5, hw: 0.45, rw: 1, rf: [-22, 26], lp: 0.1, rh: [16, -32] }, 'io'],
          [48, null, 'io']
        ]
      },
      // meia lua de compasso: hands drop to the floor, torso folds, the heel wheels over the top and crashes down
      COMPASSO: {
        s: 19, a: 4, r: 24, dmg: 108, z: 1, reach: 118, cost: 85, step: 6, hv: 2, kb: 3, launch: 95, kick: 1, pl: 2, trail: 'AR',
        phys: { offBalance: [8, 36] },   // both hands on the floor carry the folded torso
        keys: [[0, null],
          [5, { px: -3, py: 76, sp: 0.6, ch: 0.1, tw: -0.4, hw: -0.3, hn: 0.0, lh: [24, -14], rh: [18, -34], rp: 0.5 }, 'io'],
          [9, { px: -6, py: 80, sp: 1.3, ch: 0.5, hn: -0.6, tw: -0.6, hw: -0.2, lh: [0, -58], rh: [-12, -60], lp: 0.2, rw: 1, rf: [-50, 22], rt: 0.6 }, 'io'],
          [12, { px: -8, py: 80, sp: 1.45, ch: 0.6, hn: -0.8, tw: -0.5, hw: 0.0, lh: [-2, -62], rh: [-14, -62], lp: 0.3, rw: 1, rf: [-102, 78], rt: 0.8 }, 'l'],
          [15, { px: -8, py: 82, sp: 1.45, ch: 0.62, hn: -0.85, tw: -0.3, hw: 0.3, lh: [-2, -62], rh: [-14, -62], lp: 0.3, rw: 1, rf: [-68, 148], rt: 1 }, 'l'],
          [17, { px: -7, py: 83, sp: 1.42, ch: 0.6, hn: -0.85, tw: 0.0, hw: 0.7, lh: [-2, -62], rh: [-14, -62], lp: 0.4, rw: 1, rf: [-18, 168], rt: 1 }, 'l'],
          [19, { px: -6, py: 83, sp: 1.4, ch: 0.58, hn: -0.8, tw: 0.3, hw: 1.0, lh: [-2, -62], rh: [-14, -62], lp: 0.4, rw: 1, rf: [34, 156], rt: 1 }, 'l'],
          [21, { px: -5, py: 82, sp: 1.35, ch: 0.55, hn: -0.75, tw: 0.4, hw: 1.2, lh: [-2, -60], rh: [-14, -60], lp: 0.4, rw: 1, rf: [70, 116], rt: 1 }, 'l'],
          [23, { px: -5, py: 82, sp: 1.32, ch: 0.55, hn: -0.75, tw: 0.4, hw: 1.2, lh: [-2, -60], rh: [-14, -60], lp: 0.4, rw: 1, rf: [74, 106], rt: 1 }, 'l'],
          [32, { px: 4, py: 78, sp: 0.8, ch: 0.2, hn: -0.2, tw: 0.4, hw: 0.6, lh: [20, -20], rh: [10, -36], rw: 1, rf: [44, 32], rt: 0.4, lp: 0.3 }, 'io'],
          [40, { px: 10, py: 80, sp: 0.3, tw: 0.4, hw: 0.3, rw: 1, rf: [-22, 26], lp: 0.1, rh: [18, -34] }, 'io'],
          [47, null, 'io']
        ]
      },
      // au batido: forward cartwheel through the attack, the trailing heel chops down on landing
      AU_BATIDO: {
        s: 22, a: 3, r: 18, dmg: 68, z: 1, reach: 96, cost: 60, hv: 1, kb: 3, kick: 1, pl: 0, trail: 'AL',
        motion: [[9, 18, 84], [18, 21, 40], [21, 30, 0]], inv: [5, 19], phys: { air: [5, 22], offBalance: [22, 31] },   // airborne cartwheel, then a one-foot landing under the chopping heel
        keys: [[0, null]].concat(auKeys(0, true), [
          [31, { px: 3, py: 80, sp: 0.22, lw: 1, lf: [SW, 7], rw: 1, rf: [-12.6, 7], rp: 0, lh: [24, 18], rh: [18, -24] }, 'io'],
          [34, { px: 3, py: 80, sp: 0.23, lw: 1, lf: [SW, 7], rw: 1, rf: [-15, 15], rt: 0.3, lh: [23, 19], rh: [21, -22] }, 'io'],
          [38, { px: 2, py: 81, sp: 0.24, lw: 1, lf: [SW, 7], rw: 1, rf: [-24, 20], rt: 0.4, lh: [22, 20], rh: [24, -20] }, 'io'],   // rear foot steps back out to the ginga base
          [43, null, 'io']
        ])
      },
      // rasteira: drop to the floor on one hand, the lead leg hooks the ankles out
      RASTEIRA: {
        s: 12, a: 3, r: 28, dmg: 50, z: 2, reach: 114, cost: 55, hv: 1, kb: 2, kd: 1, leg: 120, kick: 1, pl: 2, trail: 'AL',
        phys: { offBalance: [3, 41] },   // floor sweep: rear hand on the floor carries the weight
        keys: [[0, null],
          [6, { px: -8, py: 56, sp: 0.75, ch: 0.1, tw: 0.5, hw: 0.3, hn: 0.1, rh: [-20, -52], lh: [22, 8], rp: 0.4, lw: 1, lf: [30, 16] }, 'io'],
          [12, { px: -12, py: 50, sp: 0.5, ch: 0.05, tw: 0.8, hw: 0.9, hn: 0.25, rh: [-24, -54], lh: [26, 12], rp: 0.2, lw: 1, lf: [96, 14], lt: 0.2 }, 'o'],
          [15, { px: -12, py: 50, sp: 0.48, ch: 0.05, tw: 0.85, hw: 0.95, hn: 0.25, rh: [-24, -54], lh: [26, 12], rp: 0.2, lw: 1, lf: [98, 14], lt: 0.2 }, 'l'],
          [28, { px: -8, py: 56, sp: 0.6, tw: 0.4, hw: 0.4, hn: 0.15, rh: [-18, -50], lh: [22, 10], lw: 1, lf: [60, 13] }, 'io'],
          [36, { px: -4, py: 68, sp: 0.45, tw: 0.4, hw: 0.4, rh: [4, -44], lh: [22, 16], lw: 1, lf: [36, 16] }, 'io'],
          [43, null, 'io']
        ]
      },

      /* ---------- super ---------- */
      // roda viva: martelo, step through into armada, then fold into a compasso heel that launches
      RODA_VIVA: {
        hits: [[10, 3], [24, 3], [38, 4]], r: 20, dmg: 95, z: 0, reach: 122, cost: 0, hv: 2, kb: 2, kick: 1, pl: 2, trail: 'AR',
        inv: [0, 10],
        keys: [[0, null],
          [3, { px: 8, py: 78, sp: 0.2, tw: 0.35, hw: 0.3, rp: 0.85, lh: [22, 22], rh: [16, -16] }, 'io'],
          [4.5, { px: 12, py: 81, sp: 0.1, tw: 0.5, hw: 0.6, rw: 1, rf: [-4, 34], rt: 0.4, lp: 0.1, lh: [21, 22], rh: [4, -24] }, 'io'],
          [6, { px: 16, py: 84, sp: -0.05, tw: 0.7, hw: 0.9, rw: 1, rf: [40, 42], rt: 0.5, lp: 0.1, lh: [20, 22], rh: [-6, -30] }, 'io'],
          [10, { px: 24, py: 88, sp: -0.34, ch: -0.08, tw: 1.05, hw: 1.45, rw: 1, rf: [86, 140], rt: 1, lp: 0.1, lh: [16, 22], rh: [-28, -28], hn: 0.32 }, 'l'],
          [13, { px: 24, py: 88, sp: -0.34, ch: -0.08, tw: 1.1, hw: 1.5, rw: 1, rf: [88, 136], rt: 1, lp: 0.1, lh: [16, 22], rh: [-28, -28], hn: 0.32 }, 'l'],
          [17, { px: 19, py: 85, sp: -0.1, tw: 0.8, hw: 1.0, rw: 1, rf: [36, 82], rt: 0.5, lp: 0.1, lh: [20, 22], rh: [-8, -30], hn: 0.26 }, 'l'],
          [21, { px: 22, py: 89, sp: -0.28, ch: -0.06, tw: 0.75, hw: 1.1, rw: 1, rf: [60, 166], rt: 0.9, lp: 0.1, lh: [18, 22], rh: [-24, -22], hn: 0.32 }, 'l'],
          [24, { px: 24, py: 89, sp: -0.3, ch: -0.06, tw: 0.9, hw: 1.25, rw: 1, rf: [94, 136], rt: 0.9, lp: 0.1, lh: [18, 22], rh: [-28, -20], hn: 0.34 }, 'l'],
          [27, { px: 24, py: 89, sp: -0.3, ch: -0.06, tw: 0.9, hw: 1.25, rw: 1, rf: [96, 128], rt: 0.9, lp: 0.1, lh: [18, 22], rh: [-28, -20], hn: 0.34 }, 'l'],
          [32, { px: 18, py: 84, sp: 0.02, tw: 0.4, hw: 0.6, rw: 1, rf: [32, 74], rt: 0.1, lp: 0.1, lh: [22, 22], rh: [8, -20], hn: 0.22 }, 'l'],
          [38, { px: 24, py: 86, sp: -0.32, ch: -0.06, tw: 0.45, hw: 0.75, rw: 1, rf: [100, 98], rt: -0.3, lp: 0.1, lh: [22, 22], rh: [-10, -16], hn: 0.3 }, 'l'],
          [42, { px: 24, py: 86, sp: -0.34, ch: -0.06, tw: 0.45, hw: 0.75, rw: 1, rf: [101, 98], rt: -0.3, lp: 0.1, lh: [22, 22], rh: [-12, -16], hn: 0.3 }, 'l'],
          [52, { px: 9, py: 82, sp: 0.06, tw: 0.35, hw: 0.4, rw: 1, rf: [32, 34], rt: 0.2, lp: 0.1, rh: [12, -26] }, 'io'],
          [62, null, 'io']
        ]
      },

      /* ---------- Eclipse finisher ---------- */
      FIN: {
        type: 'anim', len: 132, motion: [[51, 67, 45]],
        keys: [[0, null],
          // ginga: weight rocks back and low, the arm sweeps across the face, then the other side
          [12, { px: -8, py: 75, sp: 0.38, ch: 0.08, tw: 0.6, hw: 0.45, hn: 0.18, lh: [8, 30], rh: [26, -34], rp: 0.7 }, 'io'],
          [24, { px: 2, py: 79, sp: 0.2, tw: 0.15, hw: 0.1, hn: 0.12, lh: [26, 8], rh: [18, 18] }, 'io'],
          [36, { px: -8, py: 75, sp: 0.38, ch: 0.08, tw: 0.6, hw: 0.45, hn: 0.18, lh: [8, 30], rh: [26, -34], rp: 0.7 }, 'io']].concat(auKeys(44, false, 22), armKeys(72), [
          // settle into a low cocorinha, one palm on the floor, watching them go
          [106, { px: -2, py: 56, sp: 0.55, ch: 0.1, tw: 0.3, hw: 0.2, hn: -0.1, lh: [26, 22], rh: [-6, -52], rw: 1, rf: [-30, 7], lw: 1, lf: [26, 7], rp: 0.7 }, 'io'],
          [120, { px: -2, py: 56, sp: 0.5, ch: 0.1, tw: 0.3, hw: 0.2, hn: -0.2, lh: [26, 24], rh: [-6, -52], rw: 1, rf: [-30, 7], lw: 1, lf: [26, 7], rp: 0.7 }, 'l'],
          [132, { px: 0, py: 86, sp: 0.04, tw: 0.3, hn: -0.2, lh: [22, 64], rh: [8, -30], rp: 0.3 }, 'io']
        ])
      },
      FIN_VICTIM: {
        type: 'victim', len: 210,
        path: [[0, 0, 0, 0, 1, 1], [88, 4, 0, 0, 1, 1], [92, -10, 14, 0.6, 1, 1], [106, -34, 52, 3.4, 1, 1], [120, -48, 18, 6.2, 1, 0.9], [130, -52, 0, 7.85, 1, 0.8], [210, -54, 0, 7.85, 1, 0.7]],
        keys: [[0, { px: -4, py: 80, sp: 0.25, hn: 0.45, lh: [16, -30], rh: [4, -34] }],
          [40, { px: 2, py: 82, sp: 0.15, hn: 0.3, tw: 0.4, lh: [22, -20], rh: [10, -26] }, 'io'],
          [88, { px: -2, py: 80, sp: 0.25, hn: 0.45, lh: [16, -30], rh: [4, -34] }, 'io'],
          [96, { px: 0, py: 88, sp: -0.4, hn: -0.6, tw: 0.8, lh: [30, 30], rh: [-20, 20], lw: 1, rw: 1, lf: [30, 20], rf: [-20, 10] }, 'io'],
          [116, { px: 0, py: 88, sp: -0.2, hn: -0.4, lh: [-10, 50], rh: [-40, 20], lw: 1, rw: 1, lf: [40, 30], rf: [-24, 20] }, 'io'],
          [132, { px: 0, py: 88, sp: 0, hn: -0.4, lh: [-30, 4], rh: [-40, -4], lw: 1, rw: 1, lf: [24, 12], rf: [-14, 4] }, 'io'],
          [210, { px: 0, py: 88, sp: 0, hn: -0.5, lh: [-34, 0], rh: [-44, -6], lw: 1, rw: 1, lf: [26, 10], rf: [-12, 4] }, 'io']
        ]
      }
    }
  };
  var BASE = ext(MMA.pose && MMA.pose.GUARD || {}, DEF.stance);
  if (MMA.pose && MMA.pose.GUARD) for (var mn in DEF.moves) if (DEF.moves[mn].keys) DEF.moves[mn].keys = sm(DEF.moves[mn].keys, BASE);
  MMA.chars.register(DEF);
})();

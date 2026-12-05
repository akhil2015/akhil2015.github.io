/* Rook: capoeira busker from the crossing. Unarmed. Long dreadlocks, loose abada trousers with a knotted corda,
   bare torso with a cord necklace. Fights to the rhythm: ginga evasion, crescent and spinning kicks, cartwheels. */
(function () {
  'use strict';
  var MMA = window.MMA || (window.MMA = {});
  if (!MMA.chars) return;   // engine not loaded

  var FIN = 'rook.FIN';
  var PI = Math.PI, TAU = Math.PI * 2;

  /* Cartwheel / inverted pose helper (render data only, floats are fine).
     rot: whole-body rotation (- = forward, head over), px/py: hips.
     wl, wr: lead / rear leg WORLD angle measured from straight down, + toward the opponent.
     al, ar: lead / rear arm WORLD angle measured from straight up, + toward the opponent.
     The IK is solved before the rotation, so targets are converted back into the unrotated body frame. */
  function cw(rot, px, py, wl, wr, al, ar, extra) {
    var LL = 88, AL = 58, hy = py - 3;
    var a1 = wl - rot, a2 = wr - rot, b1 = al + rot, b2 = ar + rot;
    var o = {
      rot: rot, px: px, py: py, sp: 0, ch: 0, hn: 0.05, tw: 0.15, hw: 0.15,
      lw: 1, rw: 1, lf: [px + Math.sin(a1) * LL, hy - Math.cos(a1) * LL], rf: [px + Math.sin(a2) * LL, hy - Math.cos(a2) * LL],
      lh: [Math.sin(b1) * AL, Math.cos(b1) * AL], rh: [Math.sin(b2) * AL, Math.cos(b2) * AL], le: 1, re: 1, lt: 0.6, rt: 0.6, lp: 0, rp: 0
    };
    if (extra) for (var k in extra) o[k] = extra[k];
    return o;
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

  MMA.chars.register({
    id: 'rook',
    name: 'Rook',
    style: 'Capoeira busker',
    homeArena: 'crossing',
    color: '#ffc21a',
    backstory: 'Rook plays the berimbau under the flickering signal at the crossing, and when the light turns red the whole intersection becomes his roda. He learned the game from an old mestre who swept the tram depot, and learned the rest from the bookies who tried to move him off their corner. He never throws the first kick and never stops moving, smiling through the ginga until the other fighter loses the beat. The crossing pays him in coins, and in the ones who go home limping.',
    weapon: null,
    stats: { power: 94, speed: 114, reach: 108, stamina: 106, grapple: 88 },
    physics: { mass: 70, height: 101, accel: 8, walk: 46, balance: 860, stance: 27 },
    // ginga-flavoured guard: low and square, lead forearm across the face, rear hand low and loose
    stance: { py: 81, sp: 0.26, ch: 0.06, hn: 0.18, tw: 0.42, hw: 0.36, lh: [20, 22], le: 1, lu: 0.9, rh: [14, -22], re: -1, rp: 0.5 },
    gait: { bob: 3.6, sway: 5, lean: 0.06 },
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
    super: { name: 'Roda Viva', move: 'RODA_VIVA', meter: 1000, tip: 'Grab + Kick with a full meter: martelo, armada and a crashing compasso heel in one spinning roda.' },
    finisher: { name: 'Volta ao Mundo', input: 'F,B,F,D+K', move: 'FIN', victim: 'FIN_VICTIM', tip: 'After a standing KO: ginga, cartwheel into the dark and an armada that spins them out of the light.' },

    moves: {
      /* ---------- hands ---------- */
      // open-hand slap to the ear, swung from high outside
      GALOPANTE: {
        s: 6, a: 3, r: 11, dmg: 38, z: 0, reach: 96, cost: 24, step: 8, hv: 0, kb: 2, trail: 'FL',
        keys: [
          [0, null],
          [3, { px: -2, py: 84, sp: 0.1, tw: 0.4, hw: 0.3, lh: [10, 30], le: 1, lu: 0.85, hn: 0.2, rh: [16, 8] }, 'io'],
          [6, { px: 6, py: 83, sp: 0.24, ch: 0.05, tw: -0.45, hw: -0.25, lh: [50, 10], le: 1, hn: 0.24, lp: 0.3, rp: 0.5, rh: [12, 8] }, 'o'],
          [9, { px: 7, py: 83, sp: 0.26, ch: 0.05, tw: -0.55, hw: -0.3, lh: [44, -2], le: 1, hn: 0.24, lp: 0.35, rp: 0.5, rh: [12, 8] }, 'l'],
          [15, { px: 2, py: 85, sp: 0.18, tw: 0.0, lh: [30, 6], le: 1, rh: [14, 6] }, 'io'],
          [20, null, 'io']
        ]
      },
      // rear palm thrust to the face
      ASFIXIANTE: {
        s: 9, a: 3, r: 14, dmg: 64, z: 0, reach: 102, cost: 40, step: 11, hv: 1, kb: 3, trail: 'FR',
        keys: [
          [0, null],
          [4, { px: -5, py: 83, sp: 0.04, tw: 0.0, hw: 0.0, rh: [4, 8], lh: [26, 12], rp: 0.2, hn: 0.2 }, 'io'],
          [9, { px: 9, py: 82, sp: 0.32, ch: 0.08, tw: 1.05, hw: 0.95, rh: [74, 14], lh: [12, 12], rp: 1, lp: 0.1, hn: 0.3 }, 'o'],
          [12, { px: 10, py: 82, sp: 0.34, ch: 0.08, tw: 1.1, hw: 1.0, rh: [76, 14], lh: [12, 12], rp: 1, lp: 0.1, hn: 0.3 }, 'l'],
          [19, { px: 3, py: 84, sp: 0.2, tw: 0.5, hw: 0.45, rh: [34, 8], lh: [20, 10], rp: 0.6 }, 'io'],
          [26, null, 'io']
        ]
      },
      // lead backhand: shoulders close, then the back of the fist whips out
      GODEME: {
        s: 10, a: 3, r: 15, dmg: 74, z: 0, reach: 94, cost: 42, step: 8, hv: 1, kb: 3, trail: 'FL',
        keys: [
          [0, null],
          [5, { px: -2, py: 83, sp: 0.18, tw: 0.75, hw: 0.55, lh: [6, 2], le: -1, lu: 0.8, rh: [16, 10], hn: 0.25, lp: 0 }, 'io'],
          [10, { px: 7, py: 83, sp: 0.2, tw: -0.7, hw: -0.45, lh: [58, 14], le: 1, hn: 0.22, lp: 0.6, rp: 0.3, rh: [14, 8] }, 'o'],
          [13, { px: 8, py: 83, sp: 0.2, tw: -0.8, hw: -0.5, lh: [56, 10], le: 1, hn: 0.22, lp: 0.6, rp: 0.3, rh: [14, 8] }, 'l'],
          [21, { px: 3, py: 85, sp: 0.16, tw: -0.1, lh: [30, 8], le: 1 }, 'io'],
          [28, null, 'io']
        ]
      },
      // diving headbutt to the stomach
      CABECADA: {
        s: 11, a: 3, r: 18, dmg: 62, z: 1, reach: 82, cost: 45, step: 16, hv: 1, kb: 3, body: 1, sd: 70, trail: 'H',
        keys: [
          [0, null],
          [5, { px: -5, py: 78, sp: 0.35, hn: -0.15, lh: [18, -6], rh: [8, -10], rp: 0.4 }, 'io'],
          [11, { px: 16, py: 70, sp: 1.05, ch: 0.12, hn: 0.05, lh: [-22, -26], rh: [-32, -22], le: -1, re: -1, lp: 0.5, rp: 1 }, 'o'],
          [14, { px: 17, py: 70, sp: 1.08, ch: 0.12, hn: 0.06, lh: [-24, -26], rh: [-34, -22], lp: 0.5, rp: 1 }, 'l'],
          [23, { px: 6, py: 78, sp: 0.5, hn: 0.1, lh: [20, 0], rh: [8, -4], rp: 0.6 }, 'io'],
          [32, null, 'io']
        ]
      },

      /* ---------- kicks ---------- */
      // ponteira: rear-leg front snap kick, ball of the foot into the body
      PONTEIRA: {
        s: 8, a: 3, r: 15, dmg: 50, z: 1, reach: 110, cost: 40, step: 4, hv: 0, kb: 2, sd: 50, kick: 1, pl: 2, trail: 'AR',
        keys: [
          [0, null],
          [4, { px: 2, py: 85, sp: 0.06, tw: 0.3, hw: 0.4, rw: 1, rf: [6, 44], rt: 0.3, lp: 0.3, lh: [24, 14], rh: [14, 18], hn: 0.2 }, 'io'],
          [8, { px: 4, py: 87, sp: -0.2, ch: -0.04, tw: 0.5, hw: 0.8, rw: 1, rf: [84, 96], rt: 0.55, lp: 0.5, lh: [22, 18], rh: [6, 20], hn: 0.28 }, 'o'],
          [11, { px: 4, py: 87, sp: -0.22, ch: -0.04, tw: 0.5, hw: 0.82, rw: 1, rf: [86, 96], rt: 0.55, lp: 0.5, lh: [22, 18], rh: [6, 20], hn: 0.28 }, 'l'],
          [17, { px: 2, py: 86, sp: 0.02, tw: 0.3, hw: 0.4, rw: 1, rf: [20, 42], rt: 0.3, lp: 0.3 }, 'io'],
          [26, null, 'io']
        ]
      },
      // bencao: the "blessing", a flat-soled push kick to the chest
      BENCAO: {
        s: 12, a: 3, r: 19, dmg: 68, z: 1, reach: 118, cost: 55, step: 3, hv: 1, force: 150, sd: 90, kick: 1, pl: 2, trail: 'AR',
        keys: [
          [0, null],
          [6, { px: -1, py: 86, sp: 0.0, tw: 0.25, hw: 0.4, rw: 1, rf: [16, 76], rt: 0.0, lp: 0.2, lh: [24, 16], rh: [12, 20], hn: 0.2 }, 'io'],
          [12, { px: 6, py: 88, sp: -0.42, ch: -0.06, tw: 0.4, hw: 0.7, rw: 1, rf: [92, 96], rt: -0.3, lp: 0.4, lh: [20, 20], rh: [-16, 6], hn: 0.32 }, 'o'],
          [15, { px: 6, py: 88, sp: -0.44, ch: -0.06, tw: 0.4, hw: 0.7, rw: 1, rf: [94, 96], rt: -0.3, lp: 0.4, lh: [20, 20], rh: [-18, 4], hn: 0.32 }, 'l'],
          [24, { px: 3, py: 86, sp: -0.1, tw: 0.3, hw: 0.4, rw: 1, rf: [24, 56], rt: 0.1, lp: 0.2 }, 'io'],
          [34, null, 'io']
        ]
      },
      // meia lua de frente: straight leg sweeps up and across in a crescent at head height
      MEIA_LUA_FRENTE: {
        s: 14, a: 4, r: 20, dmg: 96, z: 0, reach: 116, cost: 68, step: 4, hv: 1, kb: 3, aa: 1, kick: 1, pl: 2, trail: 'AR',
        keys: [
          [0, null],
          [5, { px: 2, py: 83, sp: 0.2, tw: 0.05, hw: 0.0, rp: 0.9, lh: [26, 14], rh: [8, 12], hn: 0.2 }, 'io'],
          [10, { px: 3, py: 87, sp: 0.0, tw: 0.35, hw: 0.55, rw: 1, rf: [6, 104], rt: 0.8, lp: 0.6, lh: [22, 18], rh: [-10, 0], hn: 0.25 }, 'i'],
          [14, { px: 4, py: 90, sp: -0.36, ch: -0.08, tw: 0.75, hw: 1.1, rw: 1, rf: [48, 168], rt: 0.9, lp: 0.9, lh: [18, 20], rh: [-30, -12], hn: 0.32 }, 'o'],
          [18, { px: 5, py: 90, sp: -0.42, ch: -0.08, tw: 0.9, hw: 1.25, rw: 1, rf: [86, 142], rt: 0.9, lp: 0.95, lh: [18, 20], rh: [-34, -14], hn: 0.34 }, 'l'],
          [26, { px: 4, py: 87, sp: -0.12, tw: 0.6, hw: 0.7, rw: 1, rf: [62, 44], rt: 0.4, lp: 0.5, rh: [-6, 0] }, 'io'],
          [32, { px: 1, py: 85, sp: 0.08, tw: 0.3, rw: 0.6, rf: [-12, 14], lp: 0.2 }, 'io'],
          [38, null, 'io']
        ]
      },
      // chapa baixa: lead-leg side stomp to the knee, torso tilts away
      CHAPA_BAIXA: {
        s: 10, a: 3, r: 17, dmg: 44, z: 2, reach: 112, cost: 42, step: 4, hv: 0, kb: 2, leg: 150, kick: 1, pl: 2, trail: 'AL',
        keys: [
          [0, null],
          [5, { px: -5, py: 84, sp: 0.05, tw: 0.4, hw: 0.5, lw: 1, lf: [26, 44], lt: 0.1, rp: 0.3, lh: [20, 14], rh: [10, 10], hn: 0.25 }, 'io'],
          [10, { px: -9, py: 84, sp: -0.32, ch: -0.06, tw: 0.6, hw: 0.8, lw: 1, lf: [92, 26], lt: -0.2, rp: 0.0, lh: [18, 18], rh: [-6, 10], hn: 0.4 }, 'o'],
          [13, { px: -9, py: 84, sp: -0.33, ch: -0.06, tw: 0.6, hw: 0.8, lw: 1, lf: [93, 25], lt: -0.2, rp: 0.0, lh: [18, 18], rh: [-6, 10], hn: 0.4 }, 'l'],
          [21, { px: -3, py: 85, sp: 0.02, tw: 0.3, lw: 1, lf: [34, 30], lt: 0.1 }, 'io'],
          [30, null, 'io']
        ]
      },
      // martelo: rear-leg roundhouse with the instep to the jaw, knee chambers first
      MARTELO: {
        s: 13, a: 3, r: 19, dmg: 86, z: 0, reach: 112, cost: 62, step: 6, hv: 1, kb: 3, kick: 1, pl: 2, trail: 'AR',
        keys: [
          [0, null],
          [5, { px: 1, py: 82, sp: 0.12, tw: 0.35, hw: 0.3, rp: 0.85, lh: [24, 12], rh: [12, 6] }, 'io'],
          [10, { px: 5, py: 87, sp: -0.15, tw: 0.8, hw: 1.0, rw: 1, rf: [30, 104], rt: 0.6, lp: 0.8, lh: [18, 16], rh: [-20, -20], hn: 0.28 }, 'o'],
          [13, { px: 6, py: 90, sp: -0.55, ch: -0.1, tw: 1.05, hw: 1.45, rw: 1, rf: [80, 140], rt: 1, lp: 1, lh: [14, 18], rh: [-40, -24], hn: 0.34 }, 'o'],
          [16, { px: 6, py: 90, sp: -0.57, ch: -0.1, tw: 1.1, hw: 1.5, rw: 1, rf: [82, 138], rt: 1, lp: 1, lh: [14, 18], rh: [-41, -24], hn: 0.34 }, 'l'],
          [24, { px: 4, py: 87, sp: -0.2, tw: 0.7, hw: 0.8, rw: 1, rf: [30, 76], rt: 0.5, lp: 0.6, rh: [-12, -16] }, 'io'],
          [35, null, 'io']
        ]
      },

      /* ---------- specials ---------- */
      // armada: turn the back, look over the shoulder, then the rear leg wheels round in a huge outside arc
      ARMADA: {
        s: 16, a: 4, r: 24, dmg: 122, z: 0, reach: 124, cost: 72, step: 8, hv: 2, kb: 6, kick: 1, pl: 2, trail: 'AR',
        keys: [
          [0, null],
          [6, { px: -2, py: 82, sp: 0.3, ch: 0.08, tw: -0.9, hw: -0.7, hn: -0.05, lh: [-18, 8], rh: [30, 10], le: 1, re: -1, lp: 0.8, rp: 0.2 }, 'io'],
          [11, { px: 2, py: 85, sp: 0.35, ch: 0.1, tw: -1.25, hw: -1.0, hn: -0.2, lh: [-30, 4], rh: [34, 2], lp: 1, rw: 1, rf: [-72, 44], rt: 0.7 }, 'i'],
          [14, { px: 3, py: 88, sp: 0.2, ch: 0.05, tw: -0.2, hw: 0.3, hn: 0.0, lh: [-24, 10], rh: [10, 30], lp: 1, rw: 1, rf: [-58, 148], rt: 0.9 }, 'i'],
          [17, { px: 4, py: 90, sp: -0.15, ch: -0.05, tw: 1.1, hw: 1.3, hn: 0.25, lh: [-6, 14], rh: [-30, 10], lp: 1, rw: 1, rf: [74, 150], rt: 1 }, 'o'],
          [20, { px: 4, py: 90, sp: -0.2, ch: -0.05, tw: 1.3, hw: 1.5, hn: 0.3, lh: [0, 14], rh: [-36, 4], lp: 1, rw: 1, rf: [92, 120], rt: 1 }, 'l'],
          [28, { px: 3, py: 86, sp: 0.15, tw: 1.0, hw: 1.0, lh: [16, 12], rh: [-20, 0], lp: 0.6, rw: 1, rf: [58, 30], rt: 0.4 }, 'io'],
          [36, { px: 1, py: 85, sp: 0.15, tw: 0.4, hw: 0.4, rw: 0.6, rf: [-14, 10], lp: 0.2 }, 'io'],
          [44, null, 'io']
        ]
      },
      // meia lua de compasso: hands drop to the floor, torso folds, the heel wheels over the top and crashes down
      COMPASSO: {
        s: 19, a: 4, r: 24, dmg: 108, z: 1, reach: 118, cost: 85, step: 6, hv: 2, kb: 3, launch: 95, kick: 1, pl: 2, trail: 'AR',
        keys: [
          [0, null],
          [6, { px: -3, py: 74, sp: 0.6, ch: 0.1, tw: -0.4, hw: -0.3, hn: 0.0, lh: [22, -24], rh: [12, -30], rp: 0.5 }, 'io'],
          [11, { px: -8, py: 86, sp: 2.2, ch: 0.2, hn: -0.9, tw: -0.6, hw: -0.2, lh: [12, -36], rh: [-6, -40], le: 1, re: 1, lp: 0.2, rw: 1, rf: [-70, 50], rt: 0.8 }, 'io'],
          [15, { px: -8, py: 90, sp: 2.35, ch: 0.2, hn: -1.0, tw: -0.4, hw: 0.2, lh: [12, -38], rh: [-6, -42], le: 1, re: 1, lp: 0.3, rw: 1, rf: [-40, 160], rt: 1 }, 'i'],
          [19, { px: -6, py: 90, sp: 2.2, ch: 0.2, hn: -0.9, tw: 0.2, hw: 1.0, lh: [12, -38], rh: [-6, -42], le: 1, re: 1, lp: 0.4, rw: 1, rf: [54, 162], rt: 1 }, 'i'],
          [21, { px: -4, py: 88, sp: 2.0, ch: 0.18, hn: -0.8, tw: 0.4, hw: 1.2, lh: [12, -36], rh: [-6, -40], le: 1, re: 1, lp: 0.4, rw: 1, rf: [88, 118], rt: 1 }, 'o'],
          [23, { px: -4, py: 88, sp: 1.95, ch: 0.18, hn: -0.8, tw: 0.4, hw: 1.2, lh: [12, -36], rh: [-6, -40], le: 1, re: 1, lp: 0.4, rw: 1, rf: [90, 110], rt: 1 }, 'l'],
          [32, { px: -2, py: 80, sp: 1.0, ch: 0.1, hn: -0.2, tw: 0.4, hw: 0.6, lh: [22, -20], rh: [6, -24], rw: 1, rf: [44, 20], rt: 0.4, lp: 0.3 }, 'io'],
          [40, { px: 0, py: 83, sp: 0.4, tw: 0.25, hw: 0.2, rw: 0.5, rf: [-16, 10], lp: 0.1 }, 'io'],
          [47, null, 'io']
        ]
      },
      // au batido: forward cartwheel through the attack, the trailing heel chops down on landing
      AU_BATIDO: {
        s: 22, a: 3, r: 18, dmg: 68, z: 1, reach: 96, cost: 60, hv: 1, kb: 3, kick: 1, pl: 0, trail: 'AL',
        motion: [[5, 21, 60]], inv: [5, 19],
        keys: [
          [0, null],
          [4, { px: -3, py: 78, sp: 0.3, hn: 0.05, lh: [16, 40], rh: [4, 42], le: 1, re: 1, rp: 0.6, lp: 0.2 }, 'io'],
          [8, cw(-0.75, 6, 92, 0.15, -0.7, 2.3, 1.9), 'io'],
          [12, cw(-1.75, 6, 102, 0.1, -1.9, 3.05, 2.6), 'l'],
          [15.5, cw(-PI, 4, 110, -1.3, 3.6, 2.7, 3.45), 'l'],
          [19, cw(-4.4, 2, 98, -2.7, 1.6, 1.6, 2.2), 'l'],
          [21, cw(-5.7, 2, 88, 2.4, -0.4, 0.3, 0.9, { lt: 0.9 }), 'o'],
          [21.25, cw(-5.7 + TAU, 2, 88, 2.4, -0.4, 0.3, 0.9, { lt: 0.9 }), 'l'],
          [23, cw(0, 4, 84, 1.45, -0.35, 1.3, 2.3, { sp: 0.25, hn: 0.25, lt: 0.5 }), 'o'],
          [25, cw(0, 4, 84, 1.35, -0.35, 1.2, 2.4, { sp: 0.25, hn: 0.25, lt: 0.5 }), 'l'],
          [33, { px: 3, py: 82, sp: 0.2, lw: 1, lf: [36, 14], rw: 0.6, lh: [24, 12], rh: [10, 10], le: -1, re: -1 }, 'io'],
          [43, null, 'io']
        ]
      },
      // rasteira: drop to the floor on one hand, the lead leg hooks the ankles out
      RASTEIRA: {
        s: 12, a: 3, r: 28, dmg: 50, z: 2, reach: 114, cost: 55, hv: 1, kb: 2, kd: 1, leg: 120, kick: 1, pl: 2, trail: 'AL',
        keys: [
          [0, null],
          [6, { px: -8, py: 56, sp: 0.75, ch: 0.1, tw: 0.5, hw: 0.3, hn: 0.1, rh: [-26, -46], re: 1, lh: [22, 4], rp: 0.4, lw: 1, lf: [30, 12] }, 'io'],
          [12, { px: -12, py: 50, sp: 0.5, ch: 0.05, tw: 0.8, hw: 0.9, hn: 0.25, rh: [-28, -50], re: 1, lh: [26, 10], rp: 0.2, lw: 1, lf: [96, 7], lt: 0.2 }, 'o'],
          [15, { px: -12, py: 50, sp: 0.48, ch: 0.05, tw: 0.85, hw: 0.95, hn: 0.25, rh: [-28, -50], re: 1, lh: [26, 10], rp: 0.2, lw: 1, lf: [98, 8], lt: 0.2 }, 'l'],
          [28, { px: -8, py: 56, sp: 0.6, tw: 0.4, hw: 0.4, hn: 0.15, rh: [-22, -46], re: 1, lh: [22, 6], lw: 1, lf: [60, 7] }, 'io'],
          [43, null, 'io']
        ]
      },

      /* ---------- super ---------- */
      // roda viva: martelo, step through into armada, then fold into a compasso heel that launches
      RODA_VIVA: {
        hits: [[10, 3], [24, 3], [38, 4]], r: 20, dmg: 95, z: 0, reach: 122, cost: 0, hv: 2, kb: 2, kick: 1, pl: 2, trail: 'AR',
        motion: [[2, 40, 30]], inv: [0, 10],
        keys: [
          [0, null],
          [4, { px: 1, py: 82, sp: 0.12, tw: 0.35, hw: 0.3, rp: 0.85, lh: [24, 14], rh: [10, 6] }, 'io'],
          [7, { px: 5, py: 87, sp: -0.15, tw: 0.8, hw: 1.0, rw: 1, rf: [30, 104], rt: 0.6, lp: 0.8, lh: [18, 16], rh: [-20, -20] }, 'o'],
          [10, { px: 6, py: 90, sp: -0.55, ch: -0.1, tw: 1.1, hw: 1.5, rw: 1, rf: [82, 140], rt: 1, lp: 1, lh: [14, 18], rh: [-40, -24], hn: 0.34 }, 'o'],
          [13, { px: 6, py: 90, sp: -0.55, ch: -0.1, tw: 1.1, hw: 1.5, rw: 1, rf: [84, 136], rt: 1, lp: 1, lh: [14, 18], rh: [-40, -24], hn: 0.34 }, 'l'],
          [17, { px: 2, py: 83, sp: 0.3, ch: 0.08, tw: -1.0, hw: -0.8, hn: -0.1, lh: [-24, 6], rh: [30, 8], lp: 1, rw: 1, rf: [-72, 44], rt: 0.6 }, 'io'],
          [21, { px: 3, py: 88, sp: 0.2, tw: -0.2, hw: 0.3, lh: [-24, 10], rh: [10, 30], lp: 1, rw: 1, rf: [-58, 148], rt: 0.9 }, 'i'],
          [24, { px: 4, py: 90, sp: -0.18, ch: -0.05, tw: 1.2, hw: 1.4, hn: 0.28, lh: [-4, 14], rh: [-32, 8], lp: 1, rw: 1, rf: [80, 146], rt: 1 }, 'o'],
          [27, { px: 4, py: 90, sp: -0.2, tw: 1.3, hw: 1.5, hn: 0.3, lh: [0, 14], rh: [-36, 4], lp: 1, rw: 1, rf: [92, 120], rt: 1 }, 'l'],
          [31, { px: -6, py: 86, sp: 2.2, ch: 0.2, hn: -0.9, tw: -0.4, hw: -0.1, lh: [12, -36], rh: [-6, -40], le: 1, re: 1, lp: 0.3, rw: 1, rf: [-66, 70], rt: 0.8 }, 'io'],
          [35, { px: -6, py: 90, sp: 2.3, ch: 0.2, hn: -1.0, tw: 0.0, hw: 0.6, lh: [12, -38], rh: [-6, -42], le: 1, re: 1, lp: 0.4, rw: 1, rf: [0, 172], rt: 1 }, 'i'],
          [38, { px: -4, py: 88, sp: 2.05, ch: 0.18, hn: -0.8, tw: 0.4, hw: 1.2, lh: [12, -36], rh: [-6, -40], le: 1, re: 1, lp: 0.4, rw: 1, rf: [88, 120], rt: 1 }, 'o'],
          [42, { px: -4, py: 88, sp: 2.0, ch: 0.18, hn: -0.8, tw: 0.4, hw: 1.2, lh: [12, -36], rh: [-6, -40], le: 1, re: 1, lp: 0.4, rw: 1, rf: [90, 104], rt: 1 }, 'l'],
          [52, { px: -2, py: 80, sp: 0.9, ch: 0.1, hn: -0.2, tw: 0.4, hw: 0.6, lh: [22, -18], rh: [6, -22], rw: 1, rf: [40, 16], rt: 0.4, lp: 0.3 }, 'io'],
          [60, null, 'io']
        ]
      },

      /* ---------- Eclipse finisher ---------- */
      FIN: {
        type: 'anim', len: 132, motion: [[48, 64, 40]],
        keys: [
          [0, null],
          // ginga: rear foot steps back, the arm sweeps across the face, weight rocks side to side
          [12, { px: -8, py: 76, sp: 0.35, ch: 0.08, tw: 0.6, hw: 0.4, hn: 0.15, lh: [-6, 30], le: 1, rh: [24, -16], rw: 1, rf: [-46, 7], rp: 0.7 }, 'io'],
          [24, { px: 2, py: 80, sp: 0.15, tw: 0.1, hn: 0.1, lh: [24, 14], rh: [16, 30], re: 1 }, 'io'],
          [36, { px: -8, py: 76, sp: 0.35, ch: 0.08, tw: 0.6, hw: 0.4, hn: 0.15, lh: [-6, 30], le: 1, rh: [24, -16], rw: 1, rf: [-46, 7], rp: 0.7 }, 'io'],
          [46, { px: -3, py: 76, sp: 0.3, hn: 0.05, lh: [16, 40], rh: [4, 42], le: 1, re: 1, rp: 0.6 }, 'io'],
          // cartwheel into the dark
          [50, cw(-0.75, 6, 92, 0.15, -0.7, 2.3, 1.9), 'io'],
          [54, cw(-1.75, 6, 102, 0.1, -1.9, 3.05, 2.6), 'l'],
          [57.5, cw(-PI, 4, 110, -1.3, 3.6, 2.7, 3.45), 'l'],
          [61, cw(-4.4, 2, 98, -2.7, 1.6, 1.6, 2.2), 'l'],
          [64, cw(-5.9, 2, 88, 0.6, -0.5, 0.3, 0.9), 'io'],
          [64.25, cw(-5.9 + TAU, 2, 88, 0.6, -0.5, 0.3, 0.9), 'l'],
          // land facing away, look over the shoulder... armada
          [72, { px: -2, py: 82, sp: 0.32, ch: 0.08, tw: -1.2, hw: -0.9, hn: -0.15, lh: [-28, 6], rh: [32, 4], lp: 1, rp: 0.2 }, 'io'],
          [78, { px: 3, py: 88, sp: 0.2, tw: -0.2, hw: 0.3, lh: [-24, 10], rh: [10, 30], lp: 1, rw: 1, rf: [-58, 148], rt: 0.9 }, 'i'],
          [84, { px: 4, py: 90, sp: -0.2, ch: -0.05, tw: 1.2, hw: 1.45, hn: 0.3, lh: [-2, 14], rh: [-34, 6], lp: 1, rw: 1, rf: [84, 140], rt: 1 }, 'o'],
          [92, { px: 4, py: 90, sp: -0.25, tw: 1.35, hw: 1.6, hn: 0.32, lh: [2, 14], rh: [-38, 2], lp: 1, rw: 1, rf: [96, 100], rt: 1 }, 'l'],
          // settle into a low cocorinha, one palm on the floor, watching them go
          [106, { px: -4, py: 52, sp: 0.55, ch: 0.1, tw: 0.3, hw: 0.2, hn: -0.1, lh: [26, 20], le: 1, rh: [-14, -50], re: 1, rw: 1, rf: [-30, 7], lw: 1, lf: [26, 7], rp: 0.7 }, 'io'],
          [118, { px: -4, py: 52, sp: 0.5, ch: 0.1, tw: 0.3, hw: 0.2, hn: -0.2, lh: [26, 22], le: 1, rh: [-14, -50], re: 1, rw: 1, rf: [-30, 7], lw: 1, lf: [26, 7], rp: 0.7 }, 'l'],
          [132, { px: 0, py: 88, sp: 0.0, tw: 0.3, hn: -0.2, lh: [26, 66], le: -1, rh: [-6, 20], rp: 0.3 }, 'io']
        ]
      },
      FIN_VICTIM: {
        type: 'victim', len: 210,
        path: [[0, 0, 0, 0, 1, 1], [82, 4, 0, 0, 1, 1], [86, -10, 14, 0.6, 1, 1], [100, -34, 52, 3.4, 1, 1], [114, -48, 18, 6.2, 1, 0.9], [124, -52, 0, 7.85, 1, 0.8], [210, -54, 0, 7.85, 1, 0.7]],
        keys: [
          [0, { px: -4, py: 80, sp: 0.25, hn: 0.45, lh: [16, -30], rh: [4, -34] }],
          [40, { px: 2, py: 82, sp: 0.15, hn: 0.3, tw: 0.4, lh: [22, -20], rh: [10, -26] }, 'io'],
          [82, { px: -2, py: 80, sp: 0.25, hn: 0.45, lh: [16, -30], rh: [4, -34] }, 'io'],
          [88, { px: 0, py: 88, sp: -0.4, hn: -0.6, tw: 0.8, lh: [30, 30], rh: [-30, 40], le: 1, re: 1, lw: 1, rw: 1, lf: [30, 20], rf: [-20, 10] }, 'o'],
          [110, { px: 0, py: 88, sp: -0.2, hn: -0.4, lh: [-10, 50], rh: [-40, 20], le: 1, re: 1, lw: 1, rw: 1, lf: [40, 30], rf: [-24, 20] }, 'io'],
          [126, { px: 0, py: 88, sp: 0, hn: -0.4, lh: [-30, 4], rh: [-40, -4], lw: 1, rw: 1, lf: [24, 12], rf: [-14, 4] }, 'o'],
          [210, { px: 0, py: 88, sp: 0, hn: -0.5, lh: [-34, 0], rh: [-44, -6], lw: 1, rw: 1, lf: [26, 10], rf: [-12, 4] }, 'io']
        ]
      }
    }
  });
})();

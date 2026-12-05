/* Jinx: wiry street fighter and bookie's enforcer at the crossing. Chain whip wrapped around the lead forearm.
   Mid-range lashes, a chain pull that drags you in, a whirl anti-air, a chain sweep, and dirty boxing up close. */
(function () {
  'use strict';
  var MMA = window.MMA || (window.MMA = {});
  if (!MMA.chars) return;   // engine not loaded

  var FIN = 'jinx.FIN';
  // chain polyline from the lead fist: w1 = absolute angle (0 forward, + up), w2 = tension; slack chain is wound round the fist
  function chainPts(J, x) {
    var F = J.FL, p = J.p, t = p.w2 || 0, a = p.w1 || 0, L = 112 * (0.12 + 0.88 * t), n = 10;
    var dx = Math.cos(a), dy = Math.sin(a), sw = x && x.sway ? x.sway[0] : 0, pts = [[F[0], F[1]]];
    for (var i = 1; i <= n; i++) {
      var u = i / n, g = (1 - t) * (0.5 + 1.6 * u);
      var vx = dx * (t + 0.12) - sw * 0.25 * (1 - t) * u, vy = dy * (t + 0.12) - g;
      var l = Math.sqrt(vx * vx + vy * vy) || 1, q = pts[i - 1];
      pts.push([q[0] + vx / l * L / n, q[1] + vy / l * L / n]);
    }
    return pts;
  }
  function curMove(x) { var mv = MMA.sim.MOVES[x.f.move]; return mv ? mv.n : ''; }

  MMA.chars.register({
    id: 'jinx',
    name: 'Jinx',
    style: 'Chain-whip street fighter',
    homeArena: 'crossing',
    color: '#c8ff2e',
    backstory: 'Jinx runs the book under the flickering signal box at the crossing, where five roads meet and every debt eventually walks past. He took the chain off the level-crossing gate the night the barrier failed and a man he owed money to went under the midnight freight; he has not lost a bet since, and he has not taken the chain off either. Gamblers say the signal turns red whenever he collects. He fights the way he keeps the ledger: from just out of reach, until he decides you are close enough to pay.',
    // custom drawer: w1 is the chain's ABSOLUTE angle in fighter space (0 = straight forward, + = up), w2 its tension.
    // Slack chain (w2 -> 0) hangs from the fist under gravity, so the idle reads as a dangling chain, not a stick.
    weapon: {
      kind: 'chain', name: 'Gate chain', hand: 'L', len: 112, w: 3,
      draw: function (c, J, x) {
        var pts = chainPts(J, x), t = J.p.w2 || 0, e = pts[pts.length - 1];
        x.tube(c, pts, 1.8, 1.5); c.fill();
        c.beginPath(); c.arc(e[0], e[1], 2.6 + 1.4 * t, 0, Math.PI * 2); c.fill();   // padlock weight on the end
        return e;
      },
      tip: function (J, x) { var pts = chainPts(J, x); return pts[pts.length - 1]; }   // keeps trail:'W' on the drawn chain
    },
    hands: 'mma',
    gnp: 'GNP_CHAIN',
    clinch: { P: 'CLINCH_FOREARM', K: 'CLINCH_KNEE' },   // fingerless gloves
    stats: { power: 124, speed: 110, reach: 104, stamina: 102, grapple: 90 },
    physics: { mass: 72, height: 98, accel: 7, walk: 45, balance: 880, stance: 22 },
    // scrappy street guard: chain fist up at cheek level out in front of the face with a short loop of chain hanging
    // from it, rear fist tucked under the chin, chin down, shoulders bladed, bouncing on the knees
    stance: { py: 83, sp: 0.22, ch: 0.06, hn: 0.34, tw: 0.3, hw: 0.28, lh: [36, 6], le: -1, lr: 0.96, rh: [16, 8], re: -1, rp: 0.5, w1: -1.2, w2: 0.18 },
    idle: { len: 24, keys: [[0, { py: 83.5 }], [12, { py: 80.5, rp: 0.6 }, 'io'], [24, { py: 83.5 }, 'io']] },   // springy knee bounce
    gait: { bob: 2.8, sway: 2, lean: 0.05 },
    trait: {
      name: 'Live Wire', desc: 'Chain strikes chip 30% harder through a guard.',
      mods: { chip: 130 }
    },
    passive: {
      name: 'Compound Interest', desc: 'From the third clean hit in a row, every hit deals +15% damage and pays out extra meter.',
      mods: {}
    },
    hooks: {
      onHit: function (c) {
        if (c.combo >= 2) { c.dmg = (c.dmg * 115 / 100) | 0; c.v[0] = 20; }   // v[0]: frames of meter payout left
      },
      onFrame: function (c) {
        if (c.v[0] > 0) { c.mtGain = 2; c.v[0] = c.v[0] - 1; }
      }
    },
    // AI hints (descriptive; the shared CPU reads specials/combos by range): he wants to sit at chain range and drag you in.
    ai: { range: 140, poke: 'CHAIN_LASH', antiAir: 'HALO_WHIRL', punish: 'CHAIN_PULL', close: 'Dirty Boxing' },
    body: {
      sc: 0.98, sh: 0.9, arm: 0.82, leg: 0.86, neck: 0.88, hips: 0.88, gut: 0,
      parts: [
        { // sleeveless vest: popped collar behind the neck and a back hem that flaps with momentum
          layer: 'back',
          draw: function (c, J, x) {
            var N = J.N, Wst = J.W, P = J.P, a = J.a2, sw = x.sway[0];
            var ux = Math.sin(a), uy = Math.cos(a), nx = Math.cos(a), ny = -Math.sin(a);   // up / forward along the chest
            c.beginPath();   // collar
            c.moveTo(N[0] - nx * 9 - ux * 4, N[1] - ny * 9 - uy * 4);
            c.lineTo(N[0] - nx * 12 + ux * 9, N[1] - ny * 12 + uy * 9);
            c.lineTo(N[0] - nx * 4 + ux * 6, N[1] - ny * 4 + uy * 6);
            c.lineTo(N[0] + nx * 2 + ux * 1, N[1] + ny * 2 + uy * 1);
            c.closePath(); c.fill();
            var a1 = J.a1, u1 = [Math.sin(a1), Math.cos(a1)], n1 = [Math.cos(a1), -Math.sin(a1)];
            var b0 = [Wst[0] - n1[0] * 10 + u1[0] * 6, Wst[1] - n1[1] * 10 + u1[1] * 6];
            var b1 = [P[0] - n1[0] * (15 + sw * 2) - u1[0] * (6 - Math.abs(sw)), P[1] - n1[1] * (15 + sw * 2) - u1[1] * (6 - Math.abs(sw))];
            var b2 = [P[0] - n1[0] * 8 - u1[0] * 9, P[1] - n1[1] * 8 - u1[1] * 9];
            var b3 = [P[0] + n1[0] * 13 - u1[0] * 5, P[1] + n1[1] * 13 - u1[1] * 5];
            var b4 = [Wst[0] + n1[0] * 12, Wst[1] + n1[1] * 12];
            c.beginPath(); c.moveTo(b0[0], b0[1]); c.lineTo(b1[0], b1[1]); c.lineTo(b2[0], b2[1]); c.lineTo(b3[0], b3[1]); c.lineTo(b4[0], b4[1]); c.closePath(); c.fill();
          }
        },
        { // mohawk: a ridge of spikes from brow to nape, tips lagging behind head motion
          layer: 'head',
          draw: function (c, J, x) {
            var sw = x.sway[0], sy = x.sway[1];
            var base = [[7, 9], [4, 11.6], [0, 12.6], [-4, 11.8], [-8, 9], [-10.5, 4]];
            var tips = [[7, 17], [2.5, 21.5], [-2.5, 22.5], [-7.5, 20], [-12, 14.5], [-15, 7]];
            var pts = [base[0]];
            for (var i = 0; i < tips.length; i++) {
              var tp = tips[i], k = 0.6 + i * 0.12;
              pts.push(x.head(tp[0] - sw * k * 1.6, tp[1] - sy * k));
              if (i + 1 < base.length) pts.push(x.head((base[i][0] + base[i + 1][0]) / 2, (base[i][1] + base[i + 1][1]) / 2 + 1.5));
            }
            pts.push(x.head(base[5][0], base[5][1]));
            var b0 = x.head(base[0][0], base[0][1]);
            c.beginPath(); c.moveTo(b0[0], b0[1]);
            for (var j = 1; j < pts.length; j++) c.lineTo(pts[j][0], pts[j][1]);
            for (var q = base.length - 1; q >= 0; q--) { var bb = x.head(base[q][0], base[q][1] - 3); c.lineTo(bb[0], bb[1]); }
            c.closePath(); c.fill();
          }
        },
        { // chain coiled around the lead forearm (accent: catches the light) + finisher coin
          layer: 'front', accent: true,
          draw: function (c, J, x, col) {
            var E = J.EL, F = J.FL, dx = F[0] - E[0], dy = F[1] - E[1], l = Math.sqrt(dx * dx + dy * dy) || 1;
            var nx = -dy / l, ny = dx / l;
            if (col) c.fillStyle = '#000';
            c.beginPath();
            for (var i = 0; i < 4; i++) {
              var u = 0.3 + i * 0.15, cx = E[0] + dx * u, cy = E[1] + dy * u;
              c.moveTo(cx + nx * 6.2 + dx / l * 1.8, cy + ny * 6.2 + dy / l * 1.8);
              c.lineTo(cx - nx * 6.2 + dx / l * 3.4, cy - ny * 6.2 + dy / l * 3.4);
              c.lineTo(cx - nx * 6.2 + dx / l * 0.6, cy - ny * 6.2 + dy / l * 0.6);
              c.lineTo(cx + nx * 6.2 - dx / l * 1.0, cy + ny * 6.2 - dy / l * 1.0);
              c.closePath();
            }
            c.fill();
            if (curMove(x) === FIN) {   // the coin he flips after collecting
              var mf = x.f.mq / 4;
              if (mf >= 112) {
                var t = Math.min(1, (mf - 112) / 20), h = 64 * t * (1 - t) * 4;
                var R = J.FR, ph = Math.abs(Math.cos(mf * 0.9));
                if (col) c.fillStyle = col.glove;
                c.beginPath(); c.ellipse(R[0] + 2, R[1] + 8 + h, 4.2, 4.2 * (0.25 + 0.75 * ph), 0, 0, Math.PI * 2); c.fill();
              }
            }
          }
        }
      ]
    },

    normals: {
      P: 'SNAP_JAB', FP: 'CHAIN_LASH', BP: 'DIRTY_ELBOW', DP: 'LIVER_DIG', UP: 'OVERHEAD_CRACK',
      K: 'SHIN_KICK', FK: 'GUT_KICK', BK: 'KNEE_STAMP', UK: 'KNEE', G: 'GRAB', DG: 'SHOOT'
    },
    combos: [
      { name: 'Dirty Boxing', input: 'P,B+P,D+P', moves: ['SNAP_JAB', 'DIRTY_ELBOW', 'LIVER_DIG'], tip: 'Jab, rear elbow, then dig the liver. Stay in their face.' },
      { name: 'Paid In Full', input: 'K,P,U+P', moves: ['SHIN_KICK', 'SNAP_JAB', 'OVERHEAD_CRACK'], tip: 'Shin kick, jab, then crack the chain down from overhead.' }
    ],
    specials: [
      { name: 'Hook & Haul', input: 'B,F+P', move: 'CHAIN_PULL', meter: 0, tip: 'Long chain cast that drags the opponent into elbow range on hit. Slow and very unsafe if it whiffs.' },
      { name: 'Halo Whirl', input: 'F,D,F+P', move: 'HALO_WHIRL', meter: 0, tip: 'Overhead chain whirl. Anti-air with brief upper-body invincibility; weak on the ground.' },
      { name: 'Ankle Snare', input: 'D,B+K', move: 'ANKLE_SNARE', meter: 0, tip: 'Chain sweep along the floor that trips. Block low or jump it, then punish the long recovery.' },
      { name: 'Debt Collector', input: 'D,F+P', move: 'COLLECTOR', meter: 250, tip: 'Slides in with a liver shot into a rising uppercut that launches. Costs a quarter bar.' }
    ],
    super: { name: 'Signal Red', move: 'SIGNAL_RED', meter: 1000, tip: 'Grab + Kick with a full meter: a figure-eight chain storm that ends in a launching downward crack.' },
    finisher: { name: 'Last Bet', input: 'F,B,F,D+P', move: 'FIN', victim: 'FIN_VICTIM', tip: 'After a standing KO, while they are dazed.' },

    moves: {
      /* ---------- normals ---------- */
      SNAP_JAB: {   // flicking lead jab, chain hand: fast, short, low reward
        s: 5, a: 2, r: 10, dmg: 32, z: 0, reach: 88, cost: 22, step: 8, hv: 0, kb: 2, trail: 'FL',
        keys: [
          [0, null],
          [2, { px: -1, py: 85, tw: 0.3, hw: 0.25, lh: [20, 9], hn: 0.22 }, 'io'],
          [5, { px: 5, py: 84, sp: 0.22, tw: -0.25, hw: -0.05, lh: [56, 9], lr: 1, hn: 0.3, rh: [12, 7], lp: 0.1, rp: 0.5 }, 'l'],
          [7, { px: 5, py: 84, sp: 0.23, tw: -0.3, hw: -0.06, lh: [57, 8], hn: 0.3, rh: [12, 7], rp: 0.5 }, 'l'],
          [12, { px: 1, py: 85, sp: 0.16, tw: 0.1, lh: [30, 8] }, 'io'],
          [17, null, 'io']
        ]
      },
      CHAIN_LASH: {   // sidearm lash: chain trails behind, whips flat out at head height
        s: 11, a: 3, r: 20, dmg: 60, z: 0, reach: 150, cost: 45, step: 2, hv: 1, kb: 3, chip: 10, wpn: 1, trail: 'W',
        keys: [
          [0, null],
          [6, { px: -7, py: 84, sp: 0.02, ch: 0.0, tw: 0.75, hw: 0.45, lh: [-14, 12], le: -1, lu: 0.85, w1: 2.8, w2: 0.35, hn: 0.24, lp: 0.15, rp: 0 }, 'io'],
          [9, { px: -2, py: 83, sp: 0.12, tw: 0.35, hw: 0.05, lh: [14, 14], le: -1, w1: 1.9, w2: 0.6, hn: 0.28, lp: 0, rp: 0.4 }, 'l'],
          [11, { px: 7, py: 82, sp: 0.3, ch: 0.08, tw: -0.7, hw: -0.5, lh: [56, 4], le: -1, w1: 0.05, w2: 1, hn: 0.32, rh: [10, 8], rp: 0.9 }, 'l'],
          [14, { px: 8, py: 82, sp: 0.31, ch: 0.08, tw: -0.8, hw: -0.55, lh: [57, 0], le: -1, w1: -0.05, w2: 1, hn: 0.32, rh: [10, 8], rp: 0.9 }, 'l'],
          [22, { px: 5, py: 83, sp: 0.24, tw: -0.95, hw: -0.6, lh: [30, -14], le: -1, w1: -0.9, w2: 0.55, rh: [12, 7], rp: 0.7 }, 'io'],
          [34, null, 'io']
        ]
      },
      DIRTY_ELBOW: {   // rear elbow up close, shoulder rolls through
        s: 7, a: 3, r: 14, dmg: 62, z: 0, reach: 64, cost: 38, step: 9, hv: 1, kb: 3, trail: 'FR',
        keys: [
          [0, null],
          [4, { px: -3, py: 84, sp: 0.1, tw: -0.15, hw: -0.1, rh: [6, 16], re: -1, ru: 0.9, lh: [26, 10], hn: 0.26, rp: 0.3 }, 'io'],
          [7, { px: 7, py: 82, sp: 0.34, ch: 0.12, tw: 1.15, hw: 0.85, rh: [10, 10], re: -1, ru: 1, rr: 0.76, lh: [10, 10], hn: 0.34, rp: 1 }, 'l'],
          [10, { px: 8, py: 82, sp: 0.36, ch: 0.12, tw: 1.25, hw: 0.9, rh: [4, 8], re: -1, rr: 0.76, lh: [8, 10], hn: 0.34, rp: 1 }, 'l'],
          [16, { px: 4, py: 84, sp: 0.22, tw: 0.6, hw: 0.45, rh: [12, 6], lh: [22, 8], rp: 0.6 }, 'io'],
          [24, null, 'io']
        ]
      },
      LIVER_DIG: {   // lead hook to the body: drop the level, rip it up under the ribs
        s: 7, a: 3, r: 13, dmg: 55, z: 1, reach: 74, cost: 40, step: 8, hv: 1, kb: 2, sd: 70, trail: 'FL',
        keys: [
          [0, null],
          [4, { px: -2, py: 80, sp: 0.3, tw: 0.45, hw: 0.4, lh: [16, -10], le: -1, hn: 0.28, rh: [14, 8], lp: 0.1 }, 'io'],
          [7, { px: 6, py: 78, sp: 0.42, ch: 0.08, tw: -0.75, hw: -0.65, lh: [38, -24], le: -1, lu: 0.8, hn: 0.3, rh: [14, 10], lp: 0.6, rp: 0.2 }, 'l'],
          [10, { px: 6, py: 78, sp: 0.43, tw: -0.85, hw: -0.7, lh: [36, -26], le: -1, lu: 0.8, hn: 0.3, rh: [14, 10], lp: 0.6 }, 'l'],
          [16, { px: 2, py: 82, sp: 0.26, tw: -0.2, lh: [28, 0], rh: [14, 6] }, 'io'],
          [23, null, 'io']
        ]
      },
      OVERHEAD_CRACK: {   // chain whirled up behind, cracked straight down at the head
        s: 14, a: 3, r: 20, dmg: 82, z: 0, reach: 128, cost: 55, step: 3, hv: 1, kb: 3, chip: 12, wpn: 1, trail: 'W',
        keys: [
          [0, null],
          [6, { px: -6, py: 85, sp: -0.12, ch: -0.06, tw: 0.4, hw: 0.3, lh: [4, 44], le: -1, w1: 2.0, w2: 0.5, hn: 0.05, rh: [12, 8], lp: 0.2, rp: 0.1 }, 'io'],
          [10, { px: -4, py: 86, sp: -0.18, ch: -0.08, tw: 0.35, lh: [-6, 50], le: -1, w1: 2.9, w2: 0.85, hn: 0.0, rh: [12, 8], lp: 0.25 }, 'io'],
          [12, { px: 2, py: 84, sp: 0.1, ch: 0.02, tw: -0.05, hw: -0.05, lh: [30, 44], le: -1, w1: 1.2, w2: 0.95, hn: 0.15, rh: [12, 8], rp: 0.5 }, 'l'],
          [14, { px: 8, py: 80, sp: 0.42, ch: 0.12, tw: -0.4, hw: -0.3, lh: [48, 10], le: -1, w1: -0.3, w2: 1, hn: 0.36, rh: [10, 8], rp: 0.9 }, 'l'],
          [17, { px: 9, py: 79, sp: 0.45, ch: 0.12, tw: -0.45, hw: -0.32, lh: [48, 2], le: -1, w1: -0.4, w2: 1, hn: 0.36, rh: [10, 8], rp: 0.9 }, 'l'],
          [26, { px: 4, py: 82, sp: 0.28, tw: -0.2, lh: [32, -16], w1: -1.3, w2: 0.4, rp: 0.6 }, 'io'],
          [37, null, 'io']
        ]
      },
      SHIN_KICK: {   // quick lead-leg kick to the calf
        s: 7, a: 3, r: 14, dmg: 40, z: 2, reach: 94, cost: 35, step: 4, hv: 0, kb: 1, leg: 110, kick: 1, trail: 'AL', pl: 2,
        keys: [
          [0, null],
          [3, { px: -13, py: 85, sp: 0.02, tw: 0.3, hw: 0.3, lw: 1, lf: [14, 20], lk: 1, lh: [22, 10], rh: [14, 8], rp: 0.1 }, 'io'],
          [7, { px: -19, py: 84, sp: -0.1, tw: -0.4, hw: -0.75, lw: 1, lf: [62, 22], lt: 0.6, lh: [12, 6], rh: [20, 10], rp: 0.4 }, 'l'],
          [10, { px: -19, py: 84, sp: -0.11, tw: -0.45, hw: -0.8, lw: 1, lf: [63, 18], lt: 0.6, lh: [12, 6], rh: [20, 10], rp: 0.4 }, 'l'],
          [15, { px: -12, py: 85, sp: 0.04, lw: 1, lf: [23, 12], lt: 0.1 }, 'io'],
          [24, null, 'io']
        ]
      },
      GUT_KICK: {   // rear-leg front kick into the stomach: chamber high, drive the ball of the foot
        s: 10, a: 3, r: 18, dmg: 62, z: 1, reach: 106, cost: 50, step: 5, hv: 1, force: 100, kick: 1, sd: 80, trail: 'AR', pl: 2,
        keys: [
          [0, null],
          [5, { px: 2, py: 86, sp: 0.02, tw: 0.3, hw: 0.4, rw: 1, rf: [4, 52], rk: 1, rp: 0, lh: [24, 12], rh: [6, 10], hn: 0.2 }, 'io'],
          [10, { px: 4, py: 87, sp: -0.22, ch: -0.06, tw: 0.2, hw: 0.55, rw: 1, rf: [74, 56], rt: 0.5, lh: [18, 14], rh: [-6, 8], re: -1, hn: 0.22 }, 'l'],
          [13, { px: 4, py: 87, sp: -0.24, ch: -0.06, tw: 0.2, hw: 0.55, rw: 1, rf: [75, 55], rt: 0.5, lh: [18, 14], rh: [-6, 8], hn: 0.22 }, 'l'],
          [20, { px: 3, py: 86, sp: 0.02, rw: 1, rf: [14, 40], rk: 1 }, 'io'],
          [31, null, 'io']
        ]
      },
      KNEE_STAMP: {   // oblique stamp at the lead knee: hurts walking, slow to recover
        s: 9, a: 3, r: 18, dmg: 52, z: 2, reach: 92, cost: 45, step: 4, hv: 1, kb: 1, leg: 190, kick: 1, trail: 'AL', pl: 2,
        keys: [
          [0, null],
          [5, { px: -13, py: 87, sp: -0.08, tw: 0.25, hw: 0.2, lw: 1, lf: [18, 50], lk: 1, lh: [22, 14], rh: [12, 10], rp: 0.1 }, 'io'],
          [9, { px: -20, py: 86, sp: -0.2, ch: -0.06, tw: 0.1, hw: 0.0, lw: 1, lf: [66, 26], lt: -0.3, lh: [20, 14], rh: [8, 10], hn: 0.26 }, 'l'],
          [12, { px: -20, py: 86, sp: -0.21, lw: 1, lf: [67, 24], lt: -0.3, lh: [20, 14], rh: [8, 10], hn: 0.26 }, 'l'],
          [19, { px: -13, py: 86, sp: 0.0, lw: 1, lf: [23, 12] }, 'io'],
          [30, null, 'io']
        ]
      },

      /* ---------- specials ---------- */
      CHAIN_PULL: {   // cast the chain low-to-high, snag, and haul them in with the whole body
        s: 15, a: 3, r: 16, dmg: 48, z: 1, reach: 172, cost: 40, hv: 1, pull: 6, wpn: 1, trail: 'W', pl: 2,
        keys: [
          [0, null],
          [3, { lh: [22, -24], le: -1 }, 'io'],   // the guard fist drops before the backswing (keeps the elbow from flipping)
          [7, { px: -8, py: 83, sp: 0.0, tw: 0.8, hw: 0.5, lh: [-26, -14], le: -1, w1: -2.6, w2: 0.4, hn: 0.24, rh: [14, 10], lp: 0.1, rp: 0 }, 'io'],
          [10, { px: -6, py: 82, sp: 0.06, tw: 0.6, hw: 0.35, lh: [-14, -36], le: -1, w1: -1.9, w2: 0.5, hn: 0.25, rh: [14, 10] }, 'l'],
          [12, { px: -3, py: 82, sp: 0.12, tw: 0.4, hw: 0.2, lh: [18, -24], le: -1, w1: -1.2, w2: 0.6, hn: 0.26, rh: [14, 10] }, 'l'],
          [15, { px: 8, py: 81, sp: 0.36, ch: 0.08, tw: -0.75, hw: -0.55, lh: [60, 4], le: -1, w1: 0.1, w2: 1, hn: 0.32, rh: [12, 10], rp: 0.9 }, 'l'],
          [18, { px: 8, py: 81, sp: 0.36, tw: -0.8, hw: -0.55, lh: [60, 2], w1: 0.05, w2: 1, hn: 0.32, rh: [12, 10], rp: 0.9 }, 'l'],
          [25, { px: -10, py: 84, sp: -0.25, ch: -0.08, tw: 0.7, hw: 0.4, lh: [-6, 8], le: -1, w1: -0.2, w2: 0.75, hn: 0.14, rh: [8, 12], lp: 0.3, rp: 0 }, 'io'],
          [34, null, 'io']
        ]
      },
      HALO_WHIRL: {   // arm up, chain spun in a halo over the head: three hits, beats jumps
        hits: [[7, 3], [13, 3], [19, 4]], r: 22, dmg: 34, z: 0, reach: 112, cost: 55, hv: 1, kb: 2, aa: 1, up: 1, wpn: 1, inv: [2, 9], trail: 'FL', pl: 2,
        keys: [
          [0, null],
          [4, { px: -3, py: 82, sp: 0.05, tw: 0.4, hw: 0.3, lh: [6, 16], le: -1, w1: -2.0, w2: 0.5, hn: 0.2, rh: [14, 6], lp: 0.2 }, 'io'],
          [7, { px: 0, py: 87, sp: -0.08, ch: -0.05, tw: 0.1, lh: [14, 52], le: -1, w1: 0.6, w2: 1, hn: 0.0, rh: [10, 6], rp: 0.4 }, 'l'],
          [10, { px: 0, py: 88, sp: -0.1, tw: -0.2, lh: [12, 54], le: -1, w1: 2.2, w2: 1, hn: -0.05, rh: [10, 6] }, 'l'],
          [13, { px: 1, py: 88, sp: -0.1, tw: 0.2, lh: [16, 54], le: -1, w1: 3.8, w2: 1, hn: -0.05, rh: [10, 6] }, 'l'],
          [16, { px: 1, py: 88, sp: -0.1, tw: -0.2, lh: [12, 54], le: -1, w1: 5.4, w2: 1, hn: -0.05, rh: [10, 6] }, 'l'],
          [19, { px: 2, py: 88, sp: -0.08, tw: 0.2, lh: [16, 54], le: -1, w1: 7.0, w2: 1, hn: -0.05, rh: [10, 6] }, 'l'],
          [23, { px: 4, py: 85, sp: 0.1, tw: -0.3, lh: [30, 40], le: -1, w1: 8.2, w2: 1, hn: 0.15, rh: [10, 6] }, 'l'],
          [32, { px: 1, py: 85, sp: 0.15, lh: [28, 12], w1: 7.9, w2: 0.3 }, 'io'],
          [45, null, 'io']
        ]
      },
      ANKLE_SNARE: {   // drop low, whip the chain along the floor at the ankles
        s: 12, a: 3, r: 26, dmg: 48, z: 2, reach: 150, cost: 50, hv: 1, kd: 1, wpn: 1, trail: 'W', pl: 2,
        keys: [
          [0, null],
          [3, { lh: [22, -24], le: -1 }, 'io'],   // the guard fist drops before the backswing (keeps the elbow from flipping)
          [6, { px: -6, py: 76, sp: 0.35, tw: 0.75, hw: 0.4, lh: [-24, -16], le: -1, w1: -2.9, w2: 0.4, hn: 0.15, rh: [14, 10], lp: 0.1, rp: 0.2 }, 'io'],
          [10, { px: -2, py: 68, sp: 0.6, ch: 0.1, tw: 0.3, lh: [12, -28], le: -1, w1: -1.9, w2: 0.7, hn: 0.05, rh: [16, 8], rp: 0.6 }, 'l'],
          [12, { px: 4, py: 64, sp: 0.75, ch: 0.12, tw: -0.6, hw: -0.4, lh: [48, -52], le: -1, w1: -0.35, w2: 1, hn: 0.0, rh: [14, 6], rp: 0.9 }, 'l'],
          [15, { px: 4, py: 64, sp: 0.76, tw: -0.75, hw: -0.45, lh: [48, -56], w1: -0.3, w2: 1, rh: [14, 6], rp: 0.9 }, 'l'],
          [26, { px: 2, py: 70, sp: 0.6, tw: -0.9, hw: -0.5, lh: [26, -46], w1: -0.6, w2: 0.5, rh: [14, 8], rp: 0.7 }, 'io'],
          [41, null, 'io']
        ]
      },
      COLLECTOR: {   // slide in, dig the liver, come up with the rear uppercut
        hits: [[9, 3], [17, 3]], r: 20, dmg: 52, z: 1, reach: 74, cost: 60, hv: 1, kb: 2, launch: 90, up: 1, trail: 'FR',
        phys: { offBalance: [7, 16] },   // sliding lunge: body travels ahead of the feet on purpose
        motion: [[2, 10, 72]],
        keys: [
          [0, null],
          [4, { px: -2, py: 78, sp: 0.38, tw: 0.4, hw: 0.35, lh: [16, -6], le: -1, rh: [10, 6], hn: 0.3, lp: 0.2 }, 'io'],
          [9, { px: 6, py: 74, sp: 0.5, ch: 0.08, tw: -0.8, hw: -0.65, lh: [38, -24], le: -1, lu: 0.8, rh: [10, 4], hn: 0.3, lp: 0.6 }, 'l'],
          [12, { px: 6, py: 74, sp: 0.5, tw: -0.85, hw: -0.7, lh: [36, -26], le: -1, lu: 0.8, rh: [8, -6], hn: 0.3, lp: 0.6 }, 'l'],
          [15, { px: 2, py: 72, sp: 0.42, tw: 0.2, hw: 0.1, lh: [20, 8], rh: [4, -24], re: -1, hn: 0.28, rp: 0.3 }, 'io'],
          [17, { px: 8, py: 88, sp: 0.02, ch: -0.06, tw: 1.0, hw: 0.8, lh: [12, 8], rh: [30, 12], re: -1, rr: 0.9, hn: 0.05, rp: 1 }, 'l'],
          [20, { px: 9, py: 89, sp: -0.05, tw: 1.05, hw: 0.85, lh: [12, 8], rh: [28, 20], re: -1, rr: 0.9, hn: 0.0, rp: 1 }, 'l'],
          [30, { px: 4, py: 86, sp: 0.1, tw: 0.4, rh: [18, 12], rp: 0.6 }, 'io'],
          [40, null, 'io']
        ]
      },

      /* ---------- super ---------- */
      SIGNAL_RED: {   // figure-eight chain storm while stepping in, finished by a full-body overhead crack
        hits: [[12, 3], [18, 3], [24, 3], [34, 4]], r: 24, dmg: 52, z: 0, reach: 140, cost: 0, hv: 2, kb: 3, launch: 110, wpn: 1, inv: [0, 12], trail: 'FL', pl: 1,
        motion: [[10, 28, 24]],
        phys: { offBalance: [29, 37] },   // full-body overhead lunge on the last crack
        keys: [
          [0, null],
          [6, { px: -8, py: 80, sp: -0.05, tw: 0.8, hw: 0.5, lh: [-16, 18], le: -1, w1: 2.8, w2: 0.5, hn: 0.25, rh: [12, 8], lp: 0.2, rp: 0 }, 'io'],
          [12, { px: 6, py: 82, sp: 0.3, tw: -0.7, hw: -0.5, lh: [56, 8], le: -1, w1: 0.1, w2: 1, hn: 0.32, rh: [10, 8], rp: 0.9 }, 'l'],
          [15, { px: 2, py: 82, sp: 0.2, tw: 0.2, lh: [26, 30], le: -1, w1: 2.0, w2: 0.8, hn: 0.24, rh: [10, 8], rp: 0.4 }, 'io'],
          [18, { px: 6, py: 81, sp: 0.32, tw: -0.6, hw: -0.4, lh: [54, -10], le: -1, w1: -0.35, w2: 1, hn: 0.32, rh: [10, 8], rp: 0.9 }, 'l'],
          [21, { px: 2, py: 82, sp: 0.2, tw: 0.3, lh: [24, 30], le: -1, w1: 2.2, w2: 0.8, rh: [10, 8], rp: 0.4 }, 'io'],
          [24, { px: 6, py: 82, sp: 0.3, tw: -0.7, hw: -0.5, lh: [56, 10], le: -1, w1: 0.15, w2: 1, hn: 0.32, rh: [10, 8], rp: 0.9 }, 'l'],
          [29, { px: -6, py: 88, sp: -0.25, ch: -0.1, tw: 0.4, hw: 0.3, lh: [-4, 56], le: -1, w1: 2.2, w2: 1, hn: -0.05, rh: [8, 12], lp: 0.3, rp: 0 }, 'io'],
          [31, { px: 2, py: 84, sp: 0.1, ch: 0.02, tw: 0.1, hw: 0.0, lh: [16, 54], le: -1, w1: 1.6, w2: 1, hn: 0.15, rh: [8, 10], rp: 0.6 }, 'l'],
          [32, { px: 5, py: 81, sp: 0.24, ch: 0.06, tw: -0.12, hw: -0.1, lh: [36, 40], le: -1, w1: 1.0, w2: 1, hn: 0.25, rh: [8, 10], rp: 0.7 }, 'l'],
          [33, { px: 9, py: 79, sp: 0.42, ch: 0.11, tw: -0.33, hw: -0.26, lh: [46, 22], le: -1, w1: -0.1, w2: 1, hn: 0.3, rh: [7, 9], rp: 0.8 }, 'l'],
          [34, { px: 12, py: 76, sp: 0.6, ch: 0.16, tw: -0.5, hw: -0.4, lh: [50, -4], le: -1, w1: -0.45, w2: 1, hn: 0.42, rh: [6, 8], rp: 1 }, 'l'],
          [38, { px: 12, py: 75, sp: 0.62, tw: -0.55, lh: [48, -10], w1: -0.5, w2: 1, hn: 0.42, rh: [6, 8], rp: 1 }, 'l'],
          [50, { px: 5, py: 82, sp: 0.3, tw: -0.2, lh: [32, -14], w1: -1.3, w2: 0.4, rp: 0.5 }, 'io'],
          [62, null, 'io']
        ]
      },


      /* ---------- ground and clinch: the chain, not the fists ---------- */
      GNP_CHAIN: {   // mounted: chain hand winds up over the head, the short wrapped end is whipped down into the body
        type: 'anim', len: 24, trail: 'W',
        base: { px: 18, py: 36, sp: 0.32, ch: 0.1, tw: 0.3, hw: 0.2, hn: 0.25, lh: [28, -6], le: -1, rh: [18, -2], re: -1, lw: 1, lf: [-6, 8], rw: 1, rf: [-14, 8], lp: 0.9, rp: 0.9, lt: 0, rt: 0, w1: -1.2, w2: 0 },
        keys: [
          [0, null],
          [5, { py: 44, sp: 0.1, tw: 0.45, hw: 0.3, lh: [-4, 44], w1: 2.2, w2: 0.45, rh: [22, -10], hn: 0.1 }, 'io'],
          [7, { py: 41, sp: 0.4, ch: 0.06, tw: 0.0, hw: 0.0, lh: [28, 30], w1: 1.0, w2: 0.55, rh: [22, -16], hn: 0.25 }, 'l'],
          [9, { py: 36, sp: 0.72, ch: 0.12, tw: -0.45, hw: -0.25, lh: [44, -44], w1: -1.3, w2: 0.6, rh: [22, -22], hn: 0.4 }, 'l'],
          [11, { py: 35, sp: 0.74, ch: 0.12, tw: -0.5, hw: -0.28, lh: [45, -48], w1: -1.4, w2: 0.6, rh: [22, -22], hn: 0.42 }, 'l'],
          [24, null, 'io']
        ]
      },
      CLINCH_FOREARM: {   // clinch P: the chain-wrapped lead forearm smashed across the jaw
        type: 'anim', len: 22,
        base: { px: 6, py: 84, sp: 0.3, ch: 0.1, tw: 0.5, hw: 0.3, hn: 0.3, lh: [41, -3], le: -1, rh: [38, -5], re: -1, rp: 0.4, w1: -1.2, w2: 0 },
        keys: [
          [0, null],
          [3, { sp: 0.22, tw: 0.75, hw: 0.45, lh: [14, 16], rh: [36, -6], hn: 0.2, lp: 0.1 }, 'io'],
          [6, { px: 9, sp: 0.4, tw: -0.4, hw: -0.25, lh: [38, 14], rh: [30, -8], hn: 0.36, lp: 0.6 }, 'io'],
          [9, { px: 9, sp: 0.41, tw: -0.45, hw: -0.27, lh: [39, 13], rh: [30, -8], hn: 0.36, lp: 0.6 }, 'l'],
          [22, null, 'io']
        ]
      },
      CLINCH_KNEE: {   // clinch K: chain hand drags the head down onto a rear knee
        type: 'anim', len: 23,
        base: { px: 6, py: 84, sp: 0.3, ch: 0.1, tw: 0.5, hw: 0.3, hn: 0.3, lh: [41, -3], le: -1, rh: [38, -5], re: -1, rp: 0.4, w1: -1.2, w2: 0 },
        keys: [
          [0, null],
          [4, { px: 4, sp: 0.36, rw: 1, rf: [-24, 18], rt: 0.3, lh: [36, -10] }, 'io'],
          [8, { px: 10, py: 88, sp: 0.1, hw: 0.8, rw: 1, rf: [16, 52], rt: 0.8, lp: 0.6, lh: [38, -22], rh: [32, -18] }, 'io'],
          [10, { px: 10, py: 88, sp: 0.09, hw: 0.8, rw: 1, rf: [17, 53], rt: 0.8, lp: 0.6, lh: [38, -23], rh: [32, -19] }, 'l'],
          [17, { rw: 1, rf: [-16, 18], rt: 0.3 }, 'io'],
          [23, null, 'io']
        ]
      },

      /* ---------- Eclipse finisher: Last Bet ---------- */
      FIN: {   // whirl, snare the ankles, haul them off their feet into the dark, then flip the coin
        type: 'anim', len: 140,
        keys: [
          [0, null],
          [12, { px: -4, py: 84, sp: 0.0, tw: 0.4, lh: [12, 50], le: -1, w1: 1.57, w2: 1, hn: 0.05, rh: [12, 6], lp: 0.2 }, 'io'],
          [20, { px: -4, py: 85, sp: -0.05, tw: -0.1, lh: [10, 54], le: -1, w1: 4.7, w2: 1, hn: 0.0, rh: [12, 6] }, 'l'],
          [28, { px: -4, py: 85, sp: -0.05, tw: 0.3, lh: [14, 54], le: -1, w1: 7.85, w2: 1, hn: 0.0, rh: [12, 6] }, 'l'],
          [36, { px: -6, py: 80, sp: 0.1, tw: 0.7, hw: 0.4, lh: [-12, 20], le: -1, w1: 9.5, w2: 0.6, hn: 0.2, rh: [12, 6] }, 'io'],
          [42, { px: 4, py: 66, sp: 0.75, ch: 0.12, tw: -0.6, hw: -0.4, lh: [48, -52], le: -1, w1: 12.2, w2: 1, hn: 0.05, rh: [14, 6], rp: 0.9 }, 'o'],
          [52, { px: 4, py: 66, sp: 0.75, tw: -0.7, lh: [46, -54], le: -1, w1: 12.2, w2: 1, rh: [14, 6], rp: 0.9 }, 'l'],
          [62, { px: -14, py: 84, sp: -0.45, ch: -0.12, tw: 0.9, hw: 0.6, lh: [-8, 18], rh: [-6, 14], le: -1, re: -1, w1: 12.4, w2: 1, hn: -0.05, lp: 0.4, rp: 0 }, 'o'],
          [80, { px: -12, py: 84, sp: -0.4, tw: 0.8, hw: 0.5, lh: [-4, 16], rh: [-4, 12], w1: 12.4, w2: 0.9, hn: 0.0, lp: 0.3, rp: 0 }, 'l'],
          [100, { px: 0, py: 87, sp: 0.05, tw: 0.2, lh: [20, -10], le: -1, w1: 12.4, w2: 0.2, rh: [16, -6], hn: 0.1 }, 'io'],
          [112, { px: 0, py: 88, sp: 0.0, tw: 0.25, lh: [18, -12], w1: 12.4, w2: 0.1, rh: [20, 12], re: -1, hn: 0.0 }, 'io'],
          [118, { px: 0, py: 88, sp: -0.02, tw: 0.25, lh: [18, -12], w1: 12.4, w2: 0.1, rh: [22, 18], re: -1, hn: -0.2 }, 'o'],
          [140, { px: 0, py: 88, sp: 0.0, tw: 0.2, lh: [18, -12], w1: 12.4, w2: 0.1, rh: [20, 12], re: -1, hn: 0.05 }, 'io']
        ]
      },
      FIN_VICTIM: {
        type: 'victim', len: 160,
        // [frame, dx (+ toward the winner), dy up, rot (+ falls backward), scale, alpha]
        path: [[0, 0, 0, 0, 1, 1], [42, 0, 0, 0, 1, 1], [52, 4, 4, 0.3, 1, 1], [62, 40, 26, 1.45, 1, 1], [70, 46, 4, 1.57, 1, 1], [80, 52, 0, 1.57, 1, 1],
          [120, 52, 0, 1.57, 1, 0.9], [160, 52, -6, 1.57, 1, 0.45]],
        keys: [
          [0, { px: -4, py: 80, sp: 0.25, hn: 0.45, lh: [16, -30], rh: [4, -34] }],
          [40, { px: -4, py: 82, sp: 0.2, hn: 0.35, lh: [18, -24], rh: [8, -28] }, 'io'],
          [52, { px: 0, py: 86, sp: -0.1, hn: -0.2, lh: [-4, 20], rh: [-16, 16], le: 1, re: 1, lw: 1, rw: 1, lf: [36, 10], rf: [-10, 7] }, 'o'],
          [62, { px: 0, py: 88, sp: -0.1, hn: -0.4, lh: [-30, 10], rh: [-40, 2], lw: 1, rw: 1, lf: [40, 14], rf: [30, 10] }, 'io'],
          [80, { px: 0, py: 88, sp: 0, hn: -0.45, lh: [-34, 0], rh: [-44, -6], lw: 1, rw: 1, lf: [32, 8], rf: [24, 6] }, 'io'],
          [160, { px: 0, py: 88, sp: 0, hn: -0.5, lh: [-34, 0], rh: [-44, -6], lw: 1, rw: 1, lf: [30, 8], rf: [22, 6] }, 'io']
        ]
      }
    }
  });
})();

/* Hask: mountain hermit giant, woodcutter of Kaldera Peak. Tethered hatchet in the rear hand. Home arena: the peak.
   Slow, enormous chops; a hatchet throw that he yanks back on its cord; a ground-splitting stomp; a bear hug;
   and an armoured advance (implemented as a moving counter window, see TIMBERLINE). */
(function () {
  'use strict';
  var MMA = window.MMA || (window.MMA = {});
  if (!MMA.chars) return;   // engine not loaded

  var THROW = 'hask.HATCHET_THROW', FIN = 'hask.FIN';
  function curMove(x) { var mv = MMA.sim.MOVES[x.f.move]; return mv ? mv.n : ''; }
  function myProj(x) {
    var s = x.s, pj = s && s.pj; if (!pj) return null;
    for (var i = 0; i < pj.length; i++) if (pj[i].o === x.f.i && pj[i].life > 0) return pj[i];
    return null;
  }
  // woodsman's hatchet: long haft, bearded head with the edge on the -y side (leads on a downward chop)
  function hatchet(c, gx, gy, ang, L) {
    c.save(); c.translate(gx, gy); c.rotate(ang);
    c.beginPath();
    c.moveTo(-9, -2.6); c.lineTo(L - 4, -2.2); c.lineTo(L - 4, 2.2); c.lineTo(-9, 3); c.closePath(); c.fill();
    c.beginPath();                               // head: poll on +y, bearded bit on -y
    c.moveTo(L - 11, 5.5); c.lineTo(L + 1, 5.5); c.lineTo(L + 2, -3);
    c.lineTo(L + 6, -17); c.quadraticCurveTo(L - 3, -19, L - 13, -15);
    c.quadraticCurveTo(L - 8, -10, L - 10, -3); c.closePath(); c.fill();
    c.restore();
  }

  MMA.chars.register({
    id: 'hask',
    name: 'Hask',
    style: 'Hermit woodcutter',
    homeArena: 'peak',
    color: '#c8a24a',
    backstory: 'Hask has lived above the treeline on Kaldera Peak for longer than the pass has had a name, splitting the storm-felled pines that nobody else can reach. Travellers who shelter in his woodshed say he speaks maybe ten words a winter, and that the hatchet on its braided cord has never once failed to come back to his hand. When fighters began climbing the mountain to test themselves against the shepherds who guard the pass, he started meeting them at the summit cairn instead. He does not fight for coin or glory; he fights the way he cuts wood, one unhurried, final swing at a time.',
    hands: { style: 'bare', guard: 'open' },   // open lead hand in guard; the hatchet hand grips (engine integration)
    weapon: {
      kind: 'hatchet', name: 'Tethered hatchet', hand: 'R', len: 40, w: 3,
      draw: function (c, J, x) {
        var E = J.ER, F = J.FR, ang = Math.atan2(F[1] - E[1], F[0] - E[0]) + (J.p.w1 || 0);
        hatchet(c, F[0], F[1], ang, 40);
      }
    },
    stats: { power: 100, speed: 86, reach: 108, stamina: 92, grapple: 110 },
    physics: { mass: 138, height: 112, accel: 4, walk: 34, balance: 1400, stance: 34 },
    // woodsman's ready stance: wide base, leaning in, open lead paw reaching forward as a guard and grab threat,
    // hatchet gripped at chin height out in front of the face, head up and ready to chop down
    stance: { px: 1, py: 82, sp: 0.26, ch: 0.06, hn: 0.12, tw: 0.08, hw: 0.14, lh: [40, -6], le: -1, rh: [22, -4], re: -1, w1: 0.4, rp: 0.35 },
    gait: { bob: 3.6, sway: 4.5, lean: 0.06 },
    trait: { name: 'Deep Roots', desc: 'Furs and old scar tissue: takes 8% less damage and 25% less balance damage, and is 25% harder to knock down.', mods: { dmgTaken: 92, balance: 75, kdResist: 75 } },
    passive: {
      name: 'Measure Twice', desc: 'After 1.5 s without attacking or being hit, his next weapon hit deals +25% damage.',
      mods: {}
    },
    hooks: {
      // v[0]: 1 = the measured swing is primed
      onFrame: function (c) { if (c.idle >= 90 && c.v[0] === 0) c.v[0] = 1; },
      onHit: function (c) {
        if (c.v[0] === 1 && c.weapon) { c.dmg = (c.dmg * 125 / 100) | 0; c.v[0] = 0; }
        else if (c.v[0] === 1) c.v[0] = 0;   // an unarmed hit spends the patience too
      },
      onHurt: function (c) { c.v[0] = 0; }
    },
    ai: { range: 112, poke: ['CHOP', 'BOOT_SHOVE'], antiAir: 'SKYCHOP', zoning: ['HATCHET_THROW', 'AVALANCHE_STOMP'], closeUp: 'BEAR_HUG',
      note: 'Hold mid range with the chop and the push kick; advance behind Timberline into strikers; bear hug blockers.' },
    body: {
      sc: 1.12, sh: 1.26, arm: 1.22, fore: 1.25, leg: 1.2, neck: 1.45, hips: 1.08, gut: 3, beard: 3, hair: 3,
      parts: [
        { // pelt cape hanging from the shoulders down the back, ragged hem, swings with momentum
          layer: 'back',
          draw: function (c, J, x) {
            var N = J.N, P = J.P, sw = x.sway[0], sy = x.sway[1];
            var bx = -Math.sin(J.a1), by = -Math.cos(J.a1);      // down the spine
            var top = [N[0] - 6, N[1] + 2], sh = [N[0] - 16, N[1] - 4];
            var Wj = J.W, hemY = Wj[1] + 2 - sy * 2, hemX = Wj[0] - 17 - sw * 3;
            c.beginPath();
            c.moveTo(N[0] + 6, N[1] + 3);
            c.quadraticCurveTo(top[0], top[1] + 8, sh[0], sh[1]);
            c.quadraticCurveTo(hemX - 6, (sh[1] + hemY) / 2, hemX - 2, hemY);
            // ragged hem: fur tufts
            var n = 6, x0 = hemX - 2, x1 = Wj[0] - 1 + bx * 2;
            for (var i = 1; i <= n; i++) {
              var u = i / n, tx = x0 + (x1 - x0) * u, ty = hemY + (by * 4) * u + 2;
              c.lineTo(tx - 3, ty - ((i % 2) ? 7 : 3));
              c.lineTo(tx, ty + ((i % 2) ? 0 : -4));
            }
            c.lineTo(Wj[0] + 4, Wj[1] + 10); void P;
            c.closePath(); c.fill();
          }
        },
        { // shaggy fur collar over the shoulders: the hump that makes him read as a giant
          layer: 'body',
          draw: function (c, J) {
            var N = J.N, SL = J.SL, SR = J.SR;
            var cx = (SL[0] + SR[0]) / 2 - 4, cy = (SL[1] + SR[1]) / 2 + 2, rx = 22, ry = 13;
            c.beginPath();
            for (var i = 0; i <= 20; i++) {
              var a = i / 20 * Math.PI * 2, r = (i % 2) ? 1 : 1.22;
              var px = cx + Math.cos(a) * rx * r, py = cy + Math.sin(a) * ry * (a > Math.PI ? 1.35 * r : 0.9);
              if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
            }
            c.closePath(); c.fill();
            c.beginPath(); c.ellipse(N[0] - 1, N[1] + 2, 9, 7, 0, 0, Math.PI * 2); c.fill();
          }
        },
        { // fur loin wrap with a ragged hem, tied with a hide belt (accent)
          layer: 'body', accent: true,
          draw: function (c, J, x, col) {
            var W = J.W, P = J.P, KL = J.KL, KR = J.KR, HL = J.HL, HR = J.HR;
            var mL = [HL[0] + (KL[0] - HL[0]) * 0.5, HL[1] + (KL[1] - HL[1]) * 0.5];
            var mR = [HR[0] + (KR[0] - HR[0]) * 0.5, HR[1] + (KR[1] - HR[1]) * 0.5];
            var fr = Math.max(mL[0], mR[0]) + 8, bk = Math.min(mL[0], mR[0]) - 9, lo = Math.min(mL[1], mR[1]) - 2;
            if (col) c.fillStyle = '#000';
            c.beginPath();
            c.moveTo(P[0] + 14, P[1] + 8); c.lineTo(fr, lo + 6);
            var n = 7;
            for (var i = 1; i <= n; i++) { var u = i / n, tx = fr + (bk - fr) * u; c.lineTo(tx + 3, lo - ((i % 2) ? 5 : 0)); c.lineTo(tx, lo + ((i % 2) ? 1 : -3)); }
            c.lineTo(P[0] - 15, P[1] + 8); c.closePath(); c.fill();
            if (col) {   // hide belt
              c.strokeStyle = col.band; c.lineWidth = 3.4; c.lineCap = 'round';
              c.beginPath(); c.moveTo(P[0] + 13, P[1] + 7); c.lineTo(P[0] - 14, P[1] + 7); c.stroke();
            }
            void W;
          }
        },
        { // heavy fur-cuffed boots
          layer: 'body',
          draw: function (c, J) {
            [[J.KL, J.AL], [J.KR, J.AR]].forEach(function (q) {
              var K = q[0], A = q[1], dx = K[0] - A[0], dy = K[1] - A[1], l = Math.sqrt(dx * dx + dy * dy) || 1;
              var up = [A[0] + dx / l * 15, A[1] + dy / l * 15];
              c.beginPath(); c.moveTo(A[0] - 7, A[1] - 6); c.lineTo(A[0] + 13, A[1] - 6); c.quadraticCurveTo(A[0] + 14, A[1] + 2, A[0] + 4, A[1] + 4);
              c.lineTo(up[0] + 7, up[1]); c.lineTo(up[0] - 8, up[1]); c.closePath(); c.fill();
              c.beginPath(); c.ellipse(up[0], up[1], 9.5, 4.5, Math.atan2(dy, dx) + Math.PI / 2, 0, Math.PI * 2); c.fill();
            });
          }
        },
        { // the hatchet's braided tether: drawn to the thrown hatchet, and the hatchet back in hand once yanked home
          layer: 'front',
          draw: function (c, J, x) {
            if (curMove(x) !== THROW) return;
            var mf = (x.f.mq || 0) / 4, F = J.FR, pj = myProj(x), sc = (x.B && x.B.sc) || 1;
            if (pj && mf >= 12) {
              var tx = (pj.x - x.f.x) / MMA.sim.FX * x.f.face / sc, ty = pj.y / sc;
              var mx = (F[0] + tx) / 2, my = (F[1] + ty) / 2 - 10;
              c.beginPath(); c.moveTo(F[0], F[1]); c.quadraticCurveTo(mx, my, tx - 6, ty);
              c.lineWidth = 1.6; c.strokeStyle = c.fillStyle; c.stroke();
            } else if (mf >= 13 && mf < 46) {   // hatchet is back: show it in the fist through the catch
              var E = J.ER, ang = Math.atan2(F[1] - E[1], F[0] - E[0]) + (J.p.w1 || 0);
              hatchet(c, F[0], F[1], ang, 40);
            }
          }
        },
        { // finisher: a felled-tree stump and wood chips where he stands
          layer: 'back',
          draw: function (c, J, x) {
            if (curMove(x) !== FIN) return;
            var mf = (x.f.mq || 0) / 4; if (mf < 50) return;
            for (var i = 0; i < 5; i++) {
              var t = Math.min(1, (mf - 50) / 30), px = 60 + i * 9 - 18 + t * (i - 2) * 14, py = 30 - i * 4 + t * 40 - t * t * 70;
              if (py < 2) py = 2;
              c.save(); c.translate(px, py); c.rotate(i + mf * 0.2 * (1 - t)); c.fillRect(-3, -1.5, 6, 3); c.restore();
            }
          }
        }
      ]
    },

    normals: {
      P: 'PAW', FP: 'CHOP', BP: 'HEW', DP: 'HAFT_RAM', UP: 'SKYCHOP',
      K: 'BOOT_SHOVE', FK: 'TRUNK_KICK', BK: 'AXE_KICK', DK: 'SHIN_STOMP', UK: 'BEAR_KNEE',
      G: 'GRAB', DG: null
    },
    combos: [
      { name: 'Woodsplitter', input: 'P,P,K', moves: ['PAW', 'CHOP', 'BOOT_SHOVE'], tip: 'Shove them into range, chop, then boot them off the hatchet.' },
      { name: 'Clearcut', input: 'P,D+P,U+P', moves: ['PAW', 'HAFT_RAM', 'SKYCHOP'], tip: 'The haft to the gut folds them; the rising chop catches the head on the way up.' }
    ],
    specials: [
      { name: 'Tethered Hatchet', input: 'D,F+P', move: 'HATCHET_THROW', meter: 0, tip: 'Spinning throw at head height; he yanks it back on its cord. Duckable, long recovery.' },
      { name: 'Avalanche Stomp', input: 'D,B+K', move: 'AVALANCHE_STOMP', meter: 0, tip: 'Very slow, very heavy floor wave. Block low or jump it.' },
      { name: 'Bear Hug', input: 'B,F+G', move: 'BEAR_HUG', meter: 200, tip: 'Short-range command grab: crush, lift and heave. Slow to start and whiffs at range.' },
      { name: 'Timberline', input: 'D,F+K', move: 'TIMBERLINE', meter: 200, tip: 'Armoured advance: strikes that land on his shell are shrugged off and answered with a felling chop. Throws beat it.' }
    ],
    super: { name: 'Widowmaker', move: 'WIDOWMAKER', meter: 1000, tip: 'Grab + Kick with a full meter: two-handed overhead chop with his whole weight. Knocks down.' },
    finisher: { name: 'Timber', input: 'P+K', move: 'FIN', victim: 'FIN_VICTIM', tip: 'P+K after a standing KO: one low felling cut, and they go down like a pine.' },

    moves: {
      // ---------- normals ----------
      PAW: {   // open-hand lead shove-jab: long arm, heavy palm
        s: 6, a: 2, r: 13, dmg: 40, z: 0, reach: 86, cost: 28, hv: 0, kb: 2, trail: 'FL', hands: { L: 'palm' },
        keys: [
          [0, null],
          [3, { px: -2, py: 84, sp: 0.14, tw: 0.28, hw: 0.22, lh: [28, 2], hn: 0.22, rp: 0.35 }, 'io'],
          [6, { px: 6, py: 84, sp: 0.24, tw: -0.35, hw: -0.15, lh: [58, 10], lu: 1.05, hn: 0.28, rp: 0.55 }, 'o'],
          [8, { px: 7, py: 84, sp: 0.25, tw: -0.38, hw: -0.16, lh: [58, 9], hn: 0.28, rp: 0.55 }, 'l'],
          [15, { px: 2, py: 85, sp: 0.18, tw: 0.0, lh: [40, 4], rp: 0.4 }, 'io'],
          [21, null, 'io']
        ]
      },
      CHOP: {   // diagonal overhead hatchet chop: rear shoulder cocks back, hips drive it down through the target
        s: 13, a: 3, r: 22, dmg: 70, z: 0, reach: 106, cost: 60, step: 6, hv: 1, kb: 3, chip: 8, wpn: 1, trail: 'W',   // balance pass: was dmg 90 reach 112 r19
        keys: [
          [0, null],
          [4, { px: -3, py: 85, sp: 0.08, tw: -0.2, hw: -0.1, rh: [4, 30], w1: 0.5, lh: [34, 8], hn: 0.12, rp: 0.2 }, 'io'],
          [8, { px: -6, py: 86, sp: -0.06, ch: -0.06, tw: -0.6, hw: -0.38, rh: [-10, 44], ru: 0.9, w1: 1.2, lh: [36, 14], hn: 0.04, lp: 0, rp: 0.05 }, 'io'],
          [10, { px: -3, py: 85, sp: 0.04, ch: -0.02, tw: -0.25, hw: -0.15, rh: [8, 50], w1: 0.95, lh: [30, 10], hn: 0.1, rp: 0.2 }, 'i'],
          [12, { px: 4, py: 82, sp: 0.28, ch: 0.06, tw: 0.45, hw: 0.4, rh: [46, 24], w1: 0.2, lh: [16, 4], hn: 0.26, rp: 0.5 }, 'l'],
          [13, { px: 9, py: 80, sp: 0.42, ch: 0.1, tw: 0.9, hw: 0.75, rh: [56, 6], w1: -0.2, lh: [12, 2], hn: 0.32, rp: 0.6, lp: 0 }, 'l'],
          [16, { px: 11, py: 78, sp: 0.5, ch: 0.12, tw: 1.05, hw: 0.85, rh: [46, -24], w1: -0.45, lh: [10, 0], hn: 0.36, rp: 0.7 }, 'o'],
          [28, { px: 5, py: 82, sp: 0.32, tw: 0.5, hw: 0.4, rh: [34, -30], w1: -0.3, lh: [22, 4], rp: 0.5 }, 'io'],
          [38, null, 'io']
        ]
      },
      HEW: {   // flat horizontal swing at waist height, the whole trunk unwinding behind it
        s: 17, a: 4, r: 22, dmg: 120, z: 1, reach: 116, cost: 75, step: 4, hv: 2, kb: 4, body: 1, chip: 14, wpn: 1, trail: 'W',
        keys: [
          [0, null],
          [6, { px: -3, py: 84, sp: 0.1, tw: -0.4, hw: -0.25, rh: [-6, 20], w1: 0.6, lh: [32, 2], hn: 0.14, rp: 0.2 }, 'io'],
          [11, { px: -7, py: 83, sp: 0.02, ch: -0.04, tw: -0.95, hw: -0.6, rh: [-30, 6], w1: 0.95, lh: [30, 0], hn: 0.12, rp: 0, lp: 0 }, 'io'],
          [12, { px: -8, py: 82, sp: 0.0, tw: -1.0, hw: -0.65, rh: [-33, 4], w1: 1.05, lh: [31, -1], hn: 0.1, rp: 0 }, 'io'],
          [14, { px: -3, py: 82, sp: 0.08, ch: 0.02, tw: -0.4, hw: -0.2, rh: [-10, 6], w1: 0.7, lh: [22, 0], hn: 0.15, rp: 0.2 }, 'i'],
          [16, { px: 4, py: 80, sp: 0.22, ch: 0.06, tw: 0.55, hw: 0.55, rh: [36, -4], w1: -0.2, lh: [8, 0], hn: 0.2, rp: 0.5 }, 'l'],
          [17, { px: 8, py: 79, sp: 0.3, ch: 0.08, tw: 1.0, hw: 0.9, rh: [60, -14], w1: -0.9, lh: [2, 0], hn: 0.25, rp: 0.65 }, 'l'],
          [21, { px: 10, py: 78, sp: 0.34, ch: 0.1, tw: 1.35, hw: 1.05, rh: [30, -22], w1: -0.4, lh: [-4, -2], hn: 0.26, rp: 0.75 }, 'o'],
          [32, { px: 4, py: 82, sp: 0.22, tw: 0.6, hw: 0.4, rh: [20, -8], w1: 0.6, lh: [16, 4], rp: 0.5 }, 'io'],
          [43, null, 'io']
        ]
      },
      HAFT_RAM: {   // both fists on the haft, butt-end driven into the gut
        s: 8, a: 3, r: 14, dmg: 55, z: 1, reach: 78, cost: 32, hv: 1, kb: 2, sd: 40, trail: 'FR',
        keys: [
          [0, null],
          [4, { px: -5, py: 81, sp: 0.18, tw: -0.25, hw: -0.15, rh: [10, -24], lh: [22, -20], w1: 2.9, hn: 0.3, rp: 0.25 }, 'io'],
          [6, { px: 0, py: 80, sp: 0.28, ch: 0.04, tw: 0.05, hw: 0.05, rh: [24, -24], lh: [36, -21], w1: 2.95, hn: 0.32, rp: 0.4 }, 'i'],
          [8, { px: 8, py: 79, sp: 0.42, ch: 0.08, tw: 0.35, hw: 0.3, rh: [40, -22], lh: [50, -20], w1: 3.0, hn: 0.34, rp: 0.55 }, 'o'],
          [11, { px: 9, py: 79, sp: 0.44, tw: 0.38, hw: 0.32, rh: [41, -22], lh: [51, -20], w1: 3.0, hn: 0.34, rp: 0.55 }, 'l'],
          [19, { px: 3, py: 83, sp: 0.24, tw: 0.2, rh: [24, -6], lh: [32, -4], w1: 1.2, rp: 0.4 }, 'io'],
          [25, null, 'io']
        ]
      },
      SKYCHOP: {   // underhand rising chop: sinks, then drives up off both legs; anti-air
        s: 11, a: 4, r: 20, dmg: 80, z: 0, reach: 92, cost: 50, hv: 1, kb: 3, up: 1, aa: 1, wpn: 1, trail: 'W',
        keys: [
          [0, null],
          [6, { px: -4, py: 75, sp: 0.38, ch: 0.06, tw: -0.55, hw: -0.38, rh: [-6, -40], w1: -0.6, lh: [24, 4], hn: 0.25, rp: 0.2 }, 'io'],
          [8, { px: -2, py: 77, sp: 0.3, tw: -0.3, hw: -0.2, rh: [4, -34], w1: -0.4, lh: [22, 4], hn: 0.2, rp: 0.28 }, 'io'],
          [11, { px: 8, py: 89, sp: 0.05, ch: 0.0, tw: 0.8, hw: 0.6, rh: [42, 30], w1: 0.9, lh: [14, 0], hn: -0.05, rp: 0.5, lp: 0.2 }, 'l'],
          [15, { px: 9, py: 90, sp: 0.0, ch: -0.04, tw: 0.95, hw: 0.7, rh: [32, 50], w1: 1.3, lh: [12, 0], hn: -0.12, rp: 0.55, lp: 0.2 }, 'o'],
          [26, { px: 3, py: 85, sp: 0.12, tw: 0.4, rh: [20, 14], w1: 0.4, lh: [24, 4], rp: 0.4 }, 'io'],
          [35, null, 'io']
        ]
      },
      BOOT_SHOVE: {   // heavy-booted front push kick to the chest, leaning back over the standing leg
        s: 10, a: 3, r: 16, dmg: 50, z: 1, reach: 106, cost: 40, hv: 1, force: 150, kick: 1, trail: 'AL', pl: 2,
        keys: [
          [0, null],
          [4, { px: -18, py: 86, sp: -0.04, rp: 0, lp: 0, lh: [26, 6], rh: [12, 8], hn: 0.15 }, 'io'],
          [5, { px: -19, py: 86, sp: -0.06, lw: 0, rp: 0, lh: [24, 8], rh: [12, 8], hn: 0.15 }, 'l'],
          [8, { px: -21, py: 87, sp: -0.18, lw: 1, lf: [36, 60], rp: 0, lh: [20, 11], rh: [8, 9], hn: 0.18 }, 'io'],
          [10, { px: -22, py: 88, sp: -0.32, ch: -0.06, lw: 1, lf: [68, 72], rp: 0, lh: [16, 14], rh: [4, 10], hn: 0.3 }, 'io'],
          [13, { px: -22, py: 88, sp: -0.33, lw: 1, lf: [68, 70], rp: 0, lh: [16, 14], rh: [4, 10], hn: 0.3 }, 'l'],
          [19, { px: -20, py: 87, sp: -0.12, lw: 1, lf: [40, 34], rp: 0 }, 'io'],
          [23, { px: -18, py: 86, sp: -0.02, lw: 0, rp: 0 }, 'io'],
          [29, null, 'io']
        ]
      },
      TRUNK_KICK: {   // side kick: hips turn over, heel leads, torso counter-leans away
        s: 13, a: 3, r: 19, dmg: 80, z: 1, reach: 114, cost: 60, step: 4, hv: 2, force: 180, kick: 1, trail: 'AL', pl: 2,
        keys: [
          [0, null],
          [5, { px: -18, py: 86, sp: 0.0, tw: 0.3, hw: 0.4, rp: 0, lp: 0, lh: [24, 8], rh: [10, 8], hn: 0.18 }, 'io'],
          [6, { px: -19, py: 86, sp: -0.04, tw: 0.35, hw: 0.45, lw: 0, rp: 0, lh: [22, 9], rh: [9, 8], hn: 0.2 }, 'l'],
          [9, { px: -21, py: 86, sp: -0.22, tw: 0.5, hw: 0.7, lw: 1, lf: [20, 64], rp: 0, lh: [18, 12], rh: [6, 10], hn: 0.25 }, 'io'],
          [13, { px: -24, py: 88, sp: -0.6, ch: -0.1, tw: 0.7, hw: 0.95, lw: 1, lf: [74, 76], rp: 0, lh: [6, 16], rh: [-10, 6], hn: 0.45 }, 'io'],
          [16, { px: -24, py: 88, sp: -0.61, tw: 0.72, hw: 0.95, lw: 1, lf: [74, 74], rp: 0, lh: [6, 16], rh: [-10, 6], hn: 0.45 }, 'l'],
          [24, { px: -21, py: 86, sp: -0.22, tw: 0.4, hw: 0.4, lw: 1, lf: [36, 40], rp: 0 }, 'io'],
          [29, { px: -18, py: 86, sp: -0.02, tw: 0.25, lw: 0, rp: 0 }, 'io'],
          [35, null, 'io']
        ]
      },
      AXE_KICK: {   // straight-leg axe kick: the heel rises above his head and drops on the collarbone
        s: 17, a: 3, r: 20, dmg: 100, z: 0, reach: 100, cost: 65, step: 6, hv: 2, kb: 3, kick: 1, trail: 'AL', pl: 2,
        keys: [
          [0, null],
          [5, { px: -18, py: 86, sp: 0.0, rp: 0, lp: 0, lh: [26, 8], rh: [12, 8], hn: 0.12 }, 'io'],
          [6, { px: -19, py: 86, sp: -0.02, lw: 0, rp: 0, lh: [27, 8], rh: [10, 8], hn: 0.1 }, 'l'],
          [10, { px: -21, py: 88, sp: -0.15, lw: 1, lf: [30, 80], rp: 0, lh: [30, 6], rh: [0, 8], hn: 0.0 }, 'io'],
          [14, { px: -24, py: 89, sp: -0.3, ch: -0.06, lw: 1, lf: [30, 150], lt: 0.4, lh: [32, 4], rh: [-6, 8], hn: -0.05, rp: 0 }, 'io'],
          [17, { px: -24, py: 86, sp: -0.08, lw: 1, lf: [52, 104], lt: 0.2, lh: [28, 2], rh: [2, 6], hn: 0.3, rp: 0 }, 'i'],
          [20, { px: -27, py: 85, sp: -0.06, lw: 1, lf: [48, 56], lh: [26, 2], rh: [6, 6], hn: 0.35, rp: 0 }, 'l'],
          [26, { px: -24, py: 85, sp: -0.02, lw: 0, rp: 0 }, 'io'],
          [40, null, 'io']
        ]
      },
      BEAR_KNEE: {   // same frame data as the engine KNEE: paws the head down, rear knee drives up through the hips
        s: 9, a: 4, r: 17, dmg: 90, z: 1, reach: 74, cost: 60, step: 12, hv: 1, kb: 3, up: 1, sd: 60, kick: 1, trail: 'KR', pl: 2,
        keys: [
          [0, null],
          [3, { px: 7, py: 85, sp: 0.2, tw: 0.3, hw: 0.25, lh: [42, 8], rh: [36, 6], w1: 0.3, hn: 0.24, rp: 0.5, lp: 0 }, 'io'],
          [5, { px: 10, py: 86, sp: 0.12, tw: 0.45, hw: 0.45, rw: 1, rf: [-31, 22], lh: [42, 4], rh: [38, 2], w1: 0.4, hn: 0.26, lp: 0 }, 'io'],
          [9, { px: 11, py: 90, sp: -0.14, ch: 0.04, tw: 0.7, hw: 0.8, rw: 1, rf: [22, 64], rt: 0.8, lh: [34, -8], rh: [31, -10], w1: 0.6, lp: 0, hn: 0.3 }, 'io'],
          [13, { px: 12, py: 91, sp: -0.16, ch: 0.04, tw: 0.72, hw: 0.85, rw: 1, rf: [24, 66], rt: 0.8, lh: [33, -10], rh: [30, -12], w1: 0.6, lp: 0, hn: 0.3 }, 'l'],
          [21, { px: 6, py: 86, sp: 0.06, tw: 0.4, hw: 0.4, rw: 1, rf: [2, 32], rt: 0.3, lh: [30, 4], rh: [18, 6], lp: 0 }, 'io'],
          [26, { px: 2, py: 85, sp: 0.12, tw: 0.25, rw: 1, rf: [-31, 16], lp: 0 }, 'io'],
          [30, null, 'io']
        ]
      },
      SHIN_STOMP: {   // knee lifts, boot drops onto the lead shin
        s: 11, a: 3, r: 16, dmg: 55, z: 2, reach: 96, cost: 40, hv: 1, kb: 1, leg: 50, kick: 1, trail: 'AL', pl: 2,
        keys: [
          [0, null],
          [4, { px: -18, py: 86, sp: 0.04, rp: 0, lp: 0, lh: [26, 8], rh: [12, 8], hn: 0.25 }, 'io'],
          [5, { px: -19, py: 86, sp: 0.03, lw: 0, rp: 0, lh: [25, 9], rh: [11, 8], hn: 0.26 }, 'l'],
          [8, { px: -22, py: 89, sp: -0.04, lw: 1, lf: [24, 56], rp: 0, lh: [24, 10], rh: [10, 8], hn: 0.3 }, 'io'],
          [11, { px: -24, py: 84, sp: 0.06, lw: 1, lf: [52, 14], lh: [22, 4], rh: [8, 6], hn: 0.45, rp: 0 }, 'io'],
          [14, { px: -24, py: 84, sp: 0.07, lw: 1, lf: [52, 13], lh: [22, 4], rh: [8, 6], hn: 0.45, rp: 0 }, 'l'],
          [20, { px: -22, py: 85, sp: 0.04, lw: 1, lf: [40, 24], rp: 0 }, 'io'],
          [24, { px: -18, py: 85, sp: 0.06, lw: 0, rp: 0 }, 'io'],
          [30, null, 'io']
        ]
      },

      // ---------- specials ----------
      HATCHET_THROW: {   // overhand throw; the cord is yanked and the hatchet caught on the way back
        s: 12, a: 1, r: 30, cost: 45, nowpn: [13, 46],
        proj: {
          at: 12, x: 40, y: 118, vx: 120, life: 34, w: 11, dmg: 65, z: 0, hv: 1, kb: 3, wpn: 1, kind: 'blade',
          draw: function (c, p, k) {
            c.rotate(-k.age * 0.55);
            c.fillStyle = k.col.rim; c.globalAlpha = 0.7;
            c.beginPath(); c.arc(0, 0, 19, 0, Math.PI * 2); c.fill();
            c.globalAlpha = 1; c.fillStyle = '#050407';
            hatchet(c, -20, 0, 0, 30);
          }
        },
        keys: [
          [0, null],
          [4, { px: -4, py: 85, sp: 0.02, tw: -0.3, hw: -0.2, rh: [0, 30], w1: 0.6, lh: [40, 10], hn: 0.12, rp: 0.15 }, 'io'],
          [7, { px: -7, py: 85, sp: -0.12, ch: -0.06, tw: -0.7, hw: -0.45, rh: [-18, 40], w1: 1.2, lh: [48, 16], hn: 0.08, rp: 0, lp: 0 }, 'io'],
          [9, { px: -3, py: 85, sp: 0.02, tw: -0.25, hw: -0.15, rh: [4, 48], w1: 0.9, lh: [36, 12], hn: 0.12, rp: 0.2 }, 'i'],
          [11, { px: 4, py: 83, sp: 0.26, ch: 0.06, tw: 0.5, hw: 0.45, rh: [46, 30], w1: 0.25, lh: [16, 5], hn: 0.26, rp: 0.5 }, 'l'],
          [12, { px: 8, py: 82, sp: 0.4, ch: 0.1, tw: 1.0, hw: 0.8, rh: [58, 16], w1: 0, lh: [10, 2], hn: 0.3, rp: 0.6 }, 'l'],
          [18, { px: 9, py: 81, sp: 0.42, tw: 1.1, hw: 0.85, rh: [40, -20], lh: [10, 0], hn: 0.32, rp: 0.7 }, 'o'],
          [30, { px: -6, py: 85, sp: -0.12, tw: -0.4, hw: -0.2, rh: [4, 8], lh: [30, 8], hn: 0.05, rp: 0.2 }, 'io'],
          [36, { px: -4, py: 85, sp: 0.0, tw: -0.2, rh: [12, 18], w1: 0.4, lh: [26, 8], hn: 0.1 }, 'o'],
          [43, null, 'io']
        ]
      },
      AVALANCHE_STOMP: {   // lifts the whole leg with the hatchet overhead, then drives boot and body into the rock
        s: 20, a: 1, r: 22, cost: 65, pl: 2,
        proj: { at: 20, x: 44, y: 0, vx: 96, life: 40, w: 18, dmg: 70, z: 2, hv: 2, kb: 3, low: 1, kind: 'wave' },
        keys: [
          [0, null],
          [5, { px: -18, py: 86, sp: 0.02, rp: 0, lp: 0, lh: [28, 14], rh: [8, 24], w1: 0.5, hn: 0.15 }, 'io'],
          [6, { px: -19, py: 86, sp: 0.0, lw: 0, rp: 0, lh: [28, 16], rh: [7, 26], w1: 0.55, hn: 0.14 }, 'l'],
          [11, { px: -21, py: 90, sp: -0.12, lw: 1, lf: [26, 60], rp: 0, lh: [26, 34], rh: [0, 44], w1: 1.0, hn: 0.0 }, 'io'],
          [14, { px: -22, py: 92, sp: -0.2, ch: -0.06, lw: 1, lf: [30, 84], rp: 0, lh: [24, 44], rh: [-4, 52], w1: 1.2, hn: -0.1 }, 'io'],
          [17, { px: -12, py: 87, sp: 0.06, lw: 0.75, lf: [30, 52], rp: 0, lh: [30, 24], rh: [12, 32], w1: 0.7, hn: 0.12 }, 'i'],
          [20, { px: 2, py: 74, sp: 0.45, ch: 0.1, lw: 0, rp: 0.2, lh: [36, -20], rh: [30, -28], w1: -0.4, hn: 0.4 }, 'l'],
          [26, { px: 2, py: 75, sp: 0.44, rp: 0.2, lh: [36, -18], rh: [30, -26], w1: -0.4, hn: 0.4 }, 'l'],
          [34, { px: 1, py: 82, sp: 0.25, rh: [18, 0] }, 'io'],
          [43, null, 'io']
        ]
      },
      BEAR_HUG: {   // arms open wide, close round the trunk, lift, crush, heave over
        s: 10, a: 3, r: 28, dmg: 140, reach: 70, cost: 70, throw: 2, step: 6,
        keys: [
          [0, null],
          [6, { px: -2, py: 82, sp: 0.2, lh: [36, 34], rh: [26, 38], w1: 0.8, hn: 0.25, rp: 0.35 }, 'io'],
          [10, { px: 8, py: 80, sp: 0.38, lh: [44, -2], rh: [40, -4], w1: 1.6, hn: 0.4, rp: 0.55 }, 'o'],
          [13, { px: 9, py: 80, sp: 0.36, lh: [42, -4], rh: [38, -6], w1: 1.6, hn: 0.4, rp: 0.55 }, 'l'],
          [20, { px: 0, py: 90, sp: -0.32, ch: -0.08, lh: [32, 4], rh: [26, 2], w1: 1.6, hn: -0.1, rp: 0.3 }, 'io'],
          [26, { px: -2, py: 91, sp: -0.4, ch: -0.1, lh: [30, 2], rh: [24, 0], w1: 1.6, hn: -0.15 }, 'l'],
          [31, { px: -6, py: 88, sp: -0.55, ch: -0.14, tw: 0.6, hw: 0.4, lh: [0, 42], rh: [-10, 38], w1: 1.0, hn: -0.25 }, 'o'],
          [41, null, 'io']
        ]
      },
      TIMBERLINE: {   // armoured advance: forearms up, head down, slow unstoppable steps, ends in a shoulder barge.
        // "armour" = a moving counter window: a strike landing on the shell staggers the attacker and triggers FELLING_CHOP.
        s: 26, a: 4, r: 18, dmg: 70, z: 1, reach: 80, cost: 80, hv: 2, force: 220, body: 1, pl: 1,
        motion: [[3, 26, 40], [26, 30, 60]],
        counter: { w: [2, 26], riposte: 'FELLING_CHOP' },
        phys: { offBalance: [3, 42] },   // the sim walks his feet under the advance + barge: single-support steps with the body falling into each stride
        keys: [
          [0, null],
          [4, { px: 0, py: 82, sp: 0.28, ch: 0.08, tw: -0.1, lh: [26, 22], rh: [22, 20], lu: 0.8, ru: 0.8, w1: 0.3, hn: 0.45, rp: 0.4 }, 'o'],
          [14, { px: 1, py: 81, sp: 0.3, ch: 0.08, tw: -0.05, lh: [27, 21], rh: [22, 19], lu: 0.8, ru: 0.8, w1: 0.3, hn: 0.48, rp: 0.45 }, 'io'],
          [22, { px: 0, py: 82, sp: 0.28, tw: -0.15, lh: [26, 22], rh: [22, 20], lu: 0.8, ru: 0.8, w1: 0.3, hn: 0.45, rp: 0.4 }, 'io'],
          [26, { px: 7, py: 80, sp: 0.36, ch: 0.1, tw: -0.6, hw: -0.4, lh: [20, 6], rh: [10, 10], lu: 0.9, w1: 0.3, hn: 0.5, rp: 0.6 }, 'o'],
          [30, { px: 8, py: 80, sp: 0.38, tw: -0.62, hw: -0.42, lh: [20, 6], rh: [10, 10], w1: 0.3, hn: 0.5, rp: 0.6 }, 'l'],
          [40, { px: 3, py: 84, sp: 0.22, tw: -0.1, lh: [26, 8], rp: 0.4 }, 'io'],
          [48, null, 'io']
        ]
      },
      FELLING_CHOP: {   // Timberline's answer: a short, brutal overhead chop off the absorbed hit
        s: 7, a: 3, r: 20, dmg: 105, z: 0, reach: 100, cost: 0, hv: 2, kb: 4, wpn: 1, trail: 'W',
        keys: [
          [0, { px: 0, py: 82, sp: 0.3, lh: [26, 22], rh: [22, 20], lu: 0.8, ru: 0.8, w1: 0.3, hn: 0.45 }],
          [3, { px: -4, py: 86, sp: -0.06, tw: -0.5, hw: -0.3, rh: [-6, 44], w1: 1.3, lh: [32, 14], hn: 0.05, rp: 0.1 }, 'o'],
          [5, { px: 1, py: 84, sp: 0.16, tw: 0.15, hw: 0.15, rh: [22, 44], w1: 0.7, lh: [24, 8], hn: 0.18, rp: 0.35 }, 'i'],
          [7, { px: 10, py: 79, sp: 0.48, ch: 0.12, tw: 0.95, hw: 0.8, rh: [54, 2], w1: -0.25, lh: [10, 2], hn: 0.35, rp: 0.6 }, 'l'],
          [10, { px: 11, py: 78, sp: 0.52, tw: 1.05, hw: 0.85, rh: [44, -26], w1: -0.5, lh: [10, 0], hn: 0.36, rp: 0.7 }, 'o'],
          [20, { px: 5, py: 82, sp: 0.28, tw: 0.5, rh: [26, -10], w1: -0.2, rp: 0.5 }, 'io'],
          [30, null, 'io']
        ]
      },

      // ---------- super ----------
      WIDOWMAKER: {   // both hands on the haft, rises to full height, drops his whole weight through the chop
        s: 18, a: 4, r: 28, dmg: 220, z: 0, reach: 118, cost: 0, hv: 2, kb: 5, kd: 1, wpn: 1, body: 1, trail: 'W',
        motion: [[10, 18, 52]], inv: [0, 14],
        phys: { offBalance: [15, 36] },   // whole-body drop through the chop: deliberately falls past the lead foot
        keys: [
          [0, null],
          [6, { px: -3, py: 84, sp: 0.2, tw: 0.1, rh: [20, -14], lh: [28, -12], w1: 0.4, hn: 0.3, rp: 0.3 }, 'io'],
          [8, { px: -5, py: 89, sp: -0.08, ch: -0.05, tw: 0.05, rh: [6, 26], lh: [14, 28], w1: 1.1, hn: 0.05, rp: 0.42, lp: 0.15 }, 'io'],
          [10, { px: -7, py: 94, sp: -0.34, ch: -0.13, tw: 0.0, rh: [-8, 56], lh: [0, 58], w1: 1.85, hn: -0.22, rp: 0.5, lp: 0.25 }, 'l'],
          [12, { px: -4, py: 93, sp: -0.18, ch: -0.08, tw: 0.08, rh: [6, 60], lh: [14, 60], w1: 1.5, hn: -0.1, rp: 0.54, lp: 0.22 }, 'i'],
          [14, { px: 0, py: 90, sp: 0.04, ch: 0.0, tw: 0.16, rh: [22, 52], lh: [30, 52], w1: 1.05, hn: 0.06, rp: 0.58, lp: 0.18 }, 'l'],
          [16, { px: 5, py: 85, sp: 0.28, ch: 0.07, tw: 0.26, rh: [38, 38], lh: [46, 37], w1: 0.6, hn: 0.2, rp: 0.63, lp: 0.14 }, 'l'],
          [18, { px: 11, py: 76, sp: 0.62, ch: 0.14, tw: 0.4, rh: [58, 2], lh: [66, 0], w1: -0.15, hn: 0.4, rp: 0.7, lp: 0.1 }, 'l'],
          [22, { px: 13, py: 72, sp: 0.78, ch: 0.18, tw: 0.42, rh: [50, -34], lh: [58, -36], w1: -0.35, hn: 0.46, rp: 0.75 }, 'o'],
          [34, { px: 7, py: 77, sp: 0.52, rh: [46, -40], lh: [54, -42], w1: -0.4, hn: 0.4, rp: 0.6 }, 'io'],
          [50, null, 'io']
        ]
      },

      // ---------- Eclipse finisher ----------
      FIN: {   // "Timber": one low felling cut at the ankles, then he shoulders the hatchet and watches them fall
        type: 'anim', len: 130,
        keys: [
          [0, null],
          [18, { px: -2, py: 84, sp: 0.1, tw: -0.2, rh: [18, 10], lh: [26, 6], w1: 0.5, hn: 0.2 }, 'io'],
          [36, { px: -6, py: 82, sp: 0.05, ch: -0.04, tw: -1.05, hw: -0.7, rh: [-30, 6], lh: [-20, 4], w1: 1.0, hn: 0.2, rp: 0, lp: 0 }, 'io'],
          [46, { px: -7, py: 81, sp: 0.04, tw: -1.15, hw: -0.75, rh: [-32, 4], lh: [-22, 2], w1: 1.1, hn: 0.22, rp: 0 }, 'l'],
          [52, { px: 9, py: 70, sp: 0.6, ch: 0.12, tw: 1.2, hw: 0.95, rh: [62, -42], lh: [54, -40], w1: 0.2, hn: 0.45, rp: 1 }, 'o'],
          [62, { px: 11, py: 70, sp: 0.64, tw: 1.4, hw: 1.05, rh: [22, -48], lh: [14, -46], w1: 0.6, hn: 0.45, rp: 1 }, 'io'],
          [92, { px: 2, py: 87, sp: -0.04, ch: -0.04, tw: 0.3, rh: [6, 16], lh: [28, -14], w1: 1.0, hn: -0.18, rp: 0.3 }, 'io'],
          [130, { px: 1, py: 87, sp: -0.06, ch: -0.04, tw: 0.3, rh: [6, 16], lh: [26, -16], w1: 1.0, hn: -0.08, rp: 0.3 }, 'io']
        ]
      },
      FIN_VICTIM: {   // goes rigid at the cut and topples backward from the boots like a felled pine
        type: 'victim', len: 150,
        path: [[0, 0, 0, 0, 1, 1], [52, 0, 0, 0, 1, 1], [56, -2, 0, -0.04, 1, 1], [64, 0, 0, 0.04, 1, 1], [76, 0, 0, 0.16, 1, 1], [86, 0, 0, 0.38, 1, 1],
          [94, 0, 0, 0.72, 1, 1], [100, 0, 0, 1.12, 1, 1], [104, 0, 0, 1.52, 1, 1], [108, 0, 4, 1.42, 1, 1], [113, 0, 0, 1.56, 1, 1], [150, 0, 0, 1.57, 1, 1]],
        keys: [
          [0, { px: -4, py: 80, sp: 0.25, hn: 0.45, lh: [16, -30], rh: [4, -34] }],
          [50, { px: -3, py: 81, sp: 0.2, hn: 0.4, lh: [18, -28], rh: [6, -32] }, 'io'],
          [56, { px: 0, py: 84, sp: -0.05, hn: -0.2, lh: [10, -10], rh: [-6, -12], lw: 1, rw: 1, lf: [8, 9], rf: [-8, 7] }, 'o'],
          [70, { px: 0, py: 90, sp: 0, ch: 0, hn: -0.05, tw: 0, hw: 0, lh: [6, -46], rh: [-4, -48], lw: 1, rw: 1, lf: [5, 7], rf: [-5, 7], rp: 0 }, 'io'],
          [104, { px: 0, py: 90, sp: 0, ch: 0, hn: -0.05, tw: 0, hw: 0, lh: [6, -46], rh: [-4, -48], lw: 1, rw: 1, lf: [5, 7], rf: [-5, 7], rp: 0 }, 'l'],
          [112, { px: 0, py: 90, sp: 0, hn: -0.4, tw: 0, hw: 0, lh: [-10, -30], rh: [-20, -36], lw: 1, rw: 1, lf: [8, 9], rf: [-4, 12], rp: 0 }, 'o'],
          [150, { px: 0, py: 90, sp: 0, hn: -0.5, tw: 0, hw: 0, lh: [-12, -28], rh: [-22, -34], lw: 1, rw: 1, lf: [10, 10], rf: [-2, 14], rp: 0 }, 'io']
        ]
      }
    }
  });
})();

/* Duna Vol: former national wrestler, champion of the cellar club. Low, compact grappler.
   Unarmed. Command throws, a sprawl counter and an armoured shoulder charge. Home arena: the cellar. */
(function () {
  'use strict';
  var MMA = window.MMA || (window.MMA = {});
  if (!MMA.chars) return;   // engine not loaded

  var FIN = 'duna.FIN', SPIN = 'duna.CELLAR_CAROUSEL';
  function cur(x) { var mv = MMA.sim.MOVES[x.f.move]; return mv ? mv.n : ''; }

  MMA.chars.register({
    id: 'duna',
    name: 'Duna Vol',
    style: 'Cellar wrestler',
    homeArena: 'cellar',
    color: '#3b8cff',
    backstory: 'Duna Vol wrestled for the national team until a judge\'s bad call and a worse temper ended it on live television. He found the club under the old brewery cellar the same winter, where the mat is a tarp over flagstones and nobody stops the bout for a bloody ear. Six years on he has never been thrown on those stones, and the regulars swear the cellar lamps dim when he locks his hands. He fights to drag every opponent down to where he lives: low, close and in the dark.',
    weapon: null,
    hands: { style: 'wraps', guard: 'open' },   // open hands for hand-fighting; fists only when striking (engine integration)
    stats: { power: 108, speed: 90, reach: 94, stamina: 110, grapple: 120 },
    physics: { mass: 110, height: 93, accel: 5, walk: 35, balance: 1400, stance: 30 },
    // wrestler's stance: hips sunk and back, chest over the knees, both hands low and open for hand-fighting
    stance: { px: -2, py: 79, sp: 0.36, ch: 0.1, hn: 0.3, tw: 0.08, hw: 0.14, lh: [42, -20], rh: [33, -26], le: -1, re: -1, rp: 0.45 },
    gait: { bob: 1.4, sway: 3.2, lean: 0.05 },
    trait: { name: 'Low Centre', desc: 'Takes 30% less balance damage and is 25% harder to knock down.', mods: { balance: 70, kdResist: 75 } },
    passive: {
      name: 'Grinding Pace',
      desc: 'While his stamina leads the opponent\'s by 200 or more: +12% damage and faster stamina recovery when neutral.',
      mods: {}
    },
    hooks: {
      onHit: function (c) { if (c.sta - c.osta >= 200) c.dmg = (c.dmg * 112 / 100) | 0; },
      onFrame: function (c) { if (c.sta - c.osta >= 200 && c.idle > 20) c.staGain = 1; }
    },
    ai: {   // hints (not read by the engine CPU): stay close, fish for the collar snatch into the suplex
      range: 70, style: 'grappler',
      notes: 'Walk forward behind block, Collar Snatch at ~95px, Cellar Suplex when adjacent or after any stagger. Sprawl Guard against predictable strings. Ram Charge to punish projectiles and slow startups from mid range.'
    },
    body: {
      sc: 0.93, sh: 1.2, arm: 1.22, fore: 1.15, leg: 1.22, neck: 1.9, hips: 1.12, gut: 2, hair: 1.5, ears: 1, singlet: 1,
      parts: [
        { // trapezius slab: shoulders run straight up into the jaw, no visible neck
          layer: 'body',
          draw: function (c, J) {
            var N = J.N, H = J.H, SL = J.SL, SR = J.SR;
            c.beginPath();
            c.moveTo(SR[0], SR[1] + 3);
            c.quadraticCurveTo((SR[0] + H[0]) / 2 - 2, (SR[1] + H[1]) / 2 + 4, H[0] - 4, H[1] - 5);
            c.lineTo(H[0] + 3, H[1] - 7);
            c.quadraticCurveTo((SL[0] + H[0]) / 2 + 2, (SL[1] + H[1]) / 2 + 2, SL[0], SL[1] + 3);
            c.lineTo(N[0], N[1] - 6);
            c.closePath(); c.fill();
          }
        },
        { // wrestling boots: high laced cuffs over both ankles
          layer: 'body',
          draw: function (c, J, x) {
            [[J.KL, J.AL], [J.KR, J.AR]].forEach(function (q) {
              var K = q[0], A = q[1], t = [A[0] + (K[0] - A[0]) * 0.36, A[1] + (K[1] - A[1]) * 0.36];
              x.tube(c, [[A[0], A[1] - 1], t], 7.6, 7.2); c.fill();
            });
          }
        },
        { // single knee pad on the lead knee
          layer: 'front', accent: true,
          draw: function (c, J, x, col) {
            var K = J.KL, H = J.HL, A = J.AL;
            var dx = (K[0] - H[0]) + (K[0] - A[0]), dy = (K[1] - H[1]) + (K[1] - A[1]), l = Math.sqrt(dx * dx + dy * dy) || 1;
            if (col) c.fillStyle = col.band;
            x.circ(c, K[0] + dx / l * 2.5, K[1] + dy / l * 2.5, 7.4); c.fill();
          }
        },
        { // Eclipse prop: the cellar trapdoor of shadow that opens under the slam
          layer: 'back',
          draw: function (c, J, x) {
            if (cur(x) !== FIN) return;
            var mf = x.f.mq / 4; if (mf < 58) return;
            var w = Math.min(1, (mf - 58) / 14) * 72, cx = 100;
            c.beginPath(); c.ellipse(cx, 1, w, 5 + w * 0.06, 0, 0, Math.PI * 2); c.fill();
            for (var i = 0; i < 4; i++) {   // reaching tendrils
              var a = (i - 1.5) * 0.55, h = Math.min(1, (mf - 64) / 20) * (18 + i % 2 * 12);
              if (h <= 0) continue;
              var bx = cx + (i - 1.5) * w * 0.42;
              x.tube(c, [[bx, 0], [bx + Math.sin(a + x.t * 2) * 5, h * 0.6], [bx + a * 10, h]], 3.4, 0.8); c.fill();
            }
          }
        },
        { // carousel blur: a ring of motion around the hips while he spins in the super
          layer: 'back',
          draw: function (c, J, x) {
            if (cur(x) !== SPIN) return;
            var mf = x.f.mq / 4; if (mf < 14 || mf > 34) return;
            var P = J.P, k = Math.sin((mf - 14) / 20 * Math.PI);
            c.beginPath(); c.ellipse(P[0], P[1] + 6, 30 + 18 * k, 4 + 3 * k, 0, 0, Math.PI * 2); c.fill();
          }
        }
      ]
    },

    normals: {
      P: 'SNAP_JAB', FP: 'FOREARM', BP: 'HAMMER', DP: 'SHOULDER_BUMP', UP: 'MAT_UPPER',
      K: 'LOW_STOMP', FK: 'BIG_BOOT', BK: 'LEG_REAP', DK: 'LKICK', UK: 'KNEE',
      G: 'GRAB', DG: 'SHOOT'
    },
    combos: [
      { name: 'Hand Fight', input: 'P,P,K', moves: ['SNAP_JAB', 'FOREARM', 'LOW_STOMP'], tip: 'Jab, clubbing forearm, then stomp the shin while they cover up high.' },
      { name: 'Mat Wrecker', input: 'K,P,B+P', moves: ['LOW_STOMP', 'FOREARM', 'HAMMER'], tip: 'Stomp, forearm, double axe-handle. The hammer beats a duck but is slow if blocked.' }
    ],
    specials: [
      { name: 'Cellar Suplex', input: 'D,F+G', move: 'CELLAR_SUPLEX', meter: 0, tip: 'Command throw: unblockable, very short range. Whiffs on jumpers and is slow to recover.' },
      { name: 'Collar Snatch', input: 'D,B+P', move: 'COLLAR_SNATCH', meter: 0, tip: 'Long lead-hand snatch that yanks them in and staggers them. Follow with Cellar Suplex. Can be ducked.' },
      { name: 'Ram Charge', input: 'B,F+K', move: 'RAM_CHARGE', meter: 0, tip: 'Armoured shoulder charge: untouchable through the run-up, then very unsafe if blocked.' },
      { name: 'Sprawl Guard', input: 'D,D+G', move: 'SPRAWL_GUARD', meter: 0, tip: 'Counter stance. A strike into it is snapped down into the ground game. Loses to throws.' }
    ],
    super: { name: 'Cellar Carousel', move: 'CELLAR_CAROUSEL', meter: 1000, tip: 'Grab + Kick with full meter: invulnerable lunge, lift, full spin and hurl. A throw: cannot be blocked, misses airborne targets.' },
    finisher: { name: 'Undertow', input: 'F,B,D,F+G', move: 'FIN', victim: 'FIN_VICTIM', tip: 'After a standing KO: lift them overhead and sit out into the shadow below the cellar floor.' },

    moves: {
      /* ---------------- normals ---------------- */
      SNAP_JAB: {   // short stiff wrestler's jab, mostly to measure
        s: 5, a: 2, r: 10, dmg: 32, z: 0, reach: 92, step: 8, cost: 22, hv: 0, kb: 2, trail: 'FL', pl: 2,
        keys: [
          [0, null],
          [3, { px: -1, py: 79, sp: 0.3, tw: 0.32, hw: 0.26, lh: [22, 4], rh: [20, -4], hn: 0.26, rp: 0.45 }, 'io'],
          [5, { px: 5, py: 78, sp: 0.4, tw: -0.36, hw: -0.08, lh: [56, 2], rh: [16, -2], lp: 0.1, rp: 0.5, hn: 0.3 }, 'o'],
          [7, { px: 5, py: 78, sp: 0.41, tw: -0.38, hw: -0.1, lh: [57, 1], rh: [16, -2], lp: 0.1, rp: 0.5, hn: 0.3 }, 'l'],
          [12, { px: 1, py: 79, sp: 0.36, tw: 0.05, lh: [36, -10], rh: [26, -14] }, 'io'],
          [17, null, 'io']
        ]
      },
      FOREARM: {    // clubbing rear forearm, elbow high, swung flat through the jaw
        s: 11, a: 3, r: 16, dmg: 70, z: 0, reach: 86, cost: 42, step: 10, hv: 1, kb: 3, body: 1, trail: 'FR', pl: 2,
        keys: [
          [0, null],
          [4, { px: -3, py: 81, sp: 0.2, tw: -0.12, hw: -0.06, rh: [2, 10], lh: [32, -6], hn: 0.26, rp: 0.3 }, 'io'],
          [7, { px: -4, py: 81, sp: 0.14, tw: -0.3, hw: -0.18, rh: [-8, 18], ru: 0.85, lh: [26, 6], hn: 0.24, rp: 0.2 }, 'io'],
          [9, { px: 0, py: 81, sp: 0.24, tw: 0.3, hw: 0.28, rh: [16, 22], ru: 0.75, lh: [18, 4], hn: 0.28, rp: 0.6 }, 'i'],
          [11, { px: 6, py: 80, sp: 0.38, ch: 0.08, tw: 1.0, hw: 0.85, rh: [46, 14], ru: 0.7, lh: [10, 4], rp: 0.8, lp: 0.2, hn: 0.32 }, 'l'],
          [14, { px: 7, py: 79, sp: 0.42, ch: 0.1, tw: 1.2, hw: 0.95, rh: [40, 6], ru: 0.66, lh: [8, 4], rp: 0.8, lp: 0.2, hn: 0.34 }, 'o'],
          [22, { px: 2, py: 81, sp: 0.3, tw: 0.55, hw: 0.4, rh: [28, -2], ru: 0.85, rp: 0.6 }, 'io'],
          [30, null, 'io']
        ]
      },
      HAMMER: {     // double axe-handle: hands clasped overhead, chopped down on the head. Beats a duck, slow.
        s: 15, a: 3, r: 20, dmg: 100, z: 0, up: 1, reach: 88, cost: 62, step: 8, hv: 2, kb: 3, body: 1, trail: 'FL', pl: 2,
        keys: [
          [0, null],
          [5, { px: -2, py: 82, sp: 0.16, lh: [26, 18], rh: [20, 16], hn: 0.22 }, 'io'],
          [10, { px: -6, py: 86, sp: -0.2, ch: -0.1, hn: -0.08, lh: [14, 50], rh: [8, 48], lp: 0, rp: 0.2 }, 'io'],
          [12, { px: -2, py: 84, sp: 0.04, ch: -0.02, hn: 0.05, lh: [32, 46], rh: [26, 44], lp: 0.05, rp: 0.35 }, 'i'],
          [14, { px: 4, py: 81, sp: 0.36, ch: 0.12, hn: 0.3, lh: [48, 18], rh: [42, 16], lp: 0.15, rp: 0.6 }, 'l'],
          [15, { px: 8, py: 78, sp: 0.56, ch: 0.18, hn: 0.4, lh: [46, -8], rh: [40, -10], lp: 0.2, rp: 0.8 }, 'l'],
          [18, { px: 9, py: 77, sp: 0.6, ch: 0.2, hn: 0.44, lh: [44, -16], rh: [38, -18], lp: 0.2, rp: 0.85 }, 'l'],
          [29, { px: 2, py: 81, sp: 0.36, hn: 0.28, lh: [36, -10], rh: [28, -14], rp: 0.5 }, 'io'],
          [38, null, 'io']
        ]
      },
      SHOULDER_BUMP: {   // short drop-step lead shoulder into the chest: shoves them off
        s: 8, a: 3, r: 15, dmg: 45, z: 1, reach: 76, cost: 32, step: 10, hv: 1, force: 160, body: 1, sd: 40, trail: 'H', pl: 2,
        keys: [
          [0, null],
          [4, { px: -4, py: 80, sp: 0.32, tw: 0.42, hw: 0.3, lh: [20, 10], rh: [10, 6], hn: 0.32, rp: 0.5 }, 'io'],
          [8, { px: 16, py: 77, sp: 0.62, ch: 0.12, tw: -0.8, hw: -0.45, lh: [10, -10], rh: [16, 4], hn: 0.55, lp: 0.3, rp: 1 }, 'o'],
          [11, { px: 17, py: 77, sp: 0.64, ch: 0.12, tw: -0.85, hw: -0.48, lh: [9, -11], rh: [15, 3], hn: 0.56, lp: 0.3, rp: 1 }, 'l'],
          [18, { px: 4, py: 81, sp: 0.4, tw: -0.2, rp: 0.6 }, 'io'],
          [26, null, 'io']
        ]
      },
      MAT_UPPER: {  // rising forearm from a crouch: anti-air, beats a duck
        s: 9, a: 4, r: 18, dmg: 70, z: 0, up: 1, aa: 1, reach: 78, step: 6, cost: 40, hv: 1, kb: 3, trail: 'FR', pl: 2,
        keys: [
          [0, null],
          [5, { px: -2, py: 75, sp: 0.46, ch: 0.08, tw: 0.3, hw: 0.2, rh: [10, -8], lh: [24, 8], hn: 0.32, rp: 0.4 }, 'io'],
          [9, { px: 12, py: 88, sp: 0.08, tw: 0.95, hw: 0.65, rh: [42, 12], re: -1, ru: 0.85, lh: [14, 4], hn: 0.05, rp: 1, lp: 0.3 }, 'o'],
          [13, { px: 12, py: 89, sp: 0.04, tw: 1.0, hw: 0.68, rh: [40, 18], re: -1, ru: 0.85, lh: [14, 4], hn: 0.0, rp: 1, lp: 0.3 }, 'l'],
          [22, { px: 2, py: 86, sp: 0.12, tw: 0.45, rh: [18, 14], rp: 0.6 }, 'io'],
          [31, null, 'io']
        ]
      },
      LOW_STOMP: {  // knee up, drive the boot down onto their lead shin
        s: 8, a: 3, r: 13, dmg: 40, z: 2, reach: 92, step: 4, cost: 28, hv: 0, kb: 1, leg: 70, kick: 1, trail: 'AL', pl: 2,
        keys: [
          [0, null],
          [2, { px: -14, py: 80, sp: 0.22, lh: [32, -8], rh: [22, -14], rp: 0, hn: 0.26 }, 'io'],
          [3, { px: -22, py: 80, sp: 0.1, lw: 1, lf: [24, 22], lh: [26, -2], rh: [16, -8], rp: 0, hn: 0.24 }, 'io'],
          [5, { px: -24, py: 81, sp: 0.06, lw: 1, lf: [24, 34], lh: [24, 0], rh: [14, -6], rp: 0, hn: 0.24 }, 'io'],
          [7, { px: -16, py: 79, sp: 0.24, ch: 0.03, lw: 1, lf: [30, 16], lt: 0, lh: [28, -6], rh: [16, -10], rp: 0.1, hn: 0.3 }, 'i'],
          [8, { px: -10, py: 78, sp: 0.34, ch: 0.06, lw: 1, lf: [31, 7], lt: 0, lh: [28, -8], rh: [16, -12], rp: 0.2, hn: 0.32 }, 'o'],
          [13, { px: -6, py: 78, sp: 0.36, ch: 0.06, lw: 1, lf: [30, 7], lh: [28, -8], rh: [16, -12], rp: 0.2, hn: 0.32 }, 'l'],
          [24, null, 'io']
        ]
      },
      BIG_BOOT: {   // chambered sole to the face, leaning back for range
        s: 12, a: 3, r: 17, dmg: 82, z: 0, reach: 104, cost: 48, hv: 1, force: 130, kick: 1, trail: 'AL', pl: 2,
        keys: [
          [0, null],
          [3, { px: 8, py: 79, sp: 0.3, rw: 1, rf: [-30, 22], rt: 0, lh: [32, -6], rh: [22, -10], rp: 0, lp: 0, hn: 0.26 }, 'io'],
          [5, { px: 6, py: 80, sp: 0.26, rw: 1, rf: [-18, 18], rt: 0, lh: [30, -2], rh: [20, -6], rp: 0, lp: 0, hn: 0.24 }, 'io'],
          [6, { px: 0, py: 81, sp: 0.22, rw: 1, rf: [-16, 7], rt: 0, lh: [29, 2], rh: [18, -2], rp: 0, lp: 0, hn: 0.23 }, 'io'],
          [8, { px: -10, py: 84, sp: 0.04, rw: 1, rf: [-16, 7], lw: 1, lf: [24, 40], lh: [26, 10], rh: [14, 6], rp: 0, hn: 0.2 }, 'io'],
          [10, { px: -14, py: 86, sp: -0.16, ch: -0.06, hn: 0.15, hw: -0.15, rw: 1, rf: [-16, 7], lw: 1, lf: [46, 80], lt: -0.15, lh: [20, 14], rh: [8, 8], rp: 0 }, 'io'],
          [12, { px: -16, py: 87, sp: -0.28, ch: -0.1, hn: 0.12, hw: -0.25, rw: 1, rf: [-16, 7], lw: 1, lf: [64, 104], lt: -0.3, lh: [16, 16], rh: [4, 10], rp: 0 }, 'o'],
          [15, { px: -16, py: 87, sp: -0.3, ch: -0.1, hn: 0.12, hw: -0.27, rw: 1, rf: [-16, 7], lw: 1, lf: [66, 102], lt: -0.3, lh: [16, 16], rh: [4, 10], rp: 0 }, 'l'],
          [21, { px: -12, py: 84, sp: 0.06, rw: 1, rf: [-16, 7], lw: 1, lf: [26, 34], rp: 0 }, 'io'],
          [24, { px: -2, py: 81, sp: 0.24, rw: 1, rf: [-16, 7], lw: 1, lf: [32, 7], rp: 0, lp: 0 }, 'io'],
          [26, { px: 8, py: 80, sp: 0.3, rw: 1, rf: [-16, 7], lw: 1, lf: [32, 7], rp: 0, lp: 0 }, 'io'],
          [28, { px: 10, py: 80, sp: 0.32, rw: 1, rf: [-24, 22], rt: 0, lw: 1, lf: [32, 7], rp: 0, lp: 0 }, 'io'],
          [30, { px: 4, py: 80, sp: 0.34, rw: 1, rf: [-33, 16], rt: 0, lw: 1, lf: [32, 7], rp: 0, lp: 0 }, 'io'],
          [32, null, 'io']
        ]
      },
      LEG_REAP: {   // collar grip, step in, rear leg reaps through their ankles: trips on a clean hit
        s: 15, a: 3, r: 22, dmg: 55, z: 2, reach: 88, cost: 52, step: 10, hv: 1, kb: 2, kd: 1, kick: 1, trail: 'AR', pl: 2,
        keys: [
          [0, null],
          [4, { px: 10, py: 80, sp: 0.4, tw: 0.2, hw: 0.2, lh: [48, -4], rh: [42, -8], lp: 0.2, rp: 0.5, hn: 0.3 }, 'io'],
          [6, { px: 15, py: 81, sp: 0.4, tw: 0.3, hw: 0.3, lh: [47, 0], rh: [41, -4], rw: 1, rf: [-40, 16], rt: 0.2, lp: 0, hn: 0.3 }, 'io'],
          [8, { px: 18, py: 82, sp: 0.38, tw: 0.35, hw: 0.35, lh: [46, 4], rh: [40, 0], rw: 1, rf: [-14, 22], rt: 0.3, lp: 0, hn: 0.3 }, 'io'],
          [12, { px: 20, py: 85, sp: 0.2, tw: 0.75, hw: 1.0, lh: [40, 0], rh: [34, -4], rw: 1, rf: [36, 26], rt: 0.6, lp: 0.5, hn: 0.3 }, 'o'],
          [15, { px: 20, py: 86, sp: 0.06, ch: 0, tw: 1.0, hw: 1.25, lh: [30, -14], rh: [24, -18], rw: 1, rf: [78, 18], rt: 1, lp: 0.6, hn: 0.34 }, 'o'],
          [18, { px: 20, py: 86, sp: 0.04, ch: 0, tw: 1.05, hw: 1.3, lh: [28, -18], rh: [22, -22], rw: 1, rf: [82, 16], rt: 1, lp: 0.6, hn: 0.36 }, 'l'],
          [26, { px: 14, py: 84, sp: 0.24, tw: 0.5, hw: 0.6, rw: 1, rf: [10, 24], rt: 0.4, lp: 0 }, 'io'],
          [31, { px: 6, py: 80, sp: 0.36, tw: 0.2, hw: 0.2, rw: 1, rf: [-30, 24], rt: 0, rp: 0, lp: 0 }, 'io'],
          [34, { px: 3, py: 79, sp: 0.36, rw: 1, rf: [-48, 22], rt: 0, rp: 0 }, 'io'],
          [37, { px: -3, py: 78, sp: 0.36, rw: 1, rf: [-47, 7], rt: 0, rp: 0.2 }, 'io'],
          [40, null, 'io']
        ]
      },

      /* ---------------- specials ---------------- */
      CELLAR_SUPLEX: {   // level change, lock the waist, pop the hips and bridge them over the back
        s: 6, a: 3, r: 31, dmg: 105, reach: 72, cost: 60, throw: 3, pl: 2, motion: [[1, 6, 32]], phys: { offBalance: [14, 26] },
        keys: [
          [0, null],
          [4, { px: 4, py: 78, sp: 0.5, ch: 0.1, hn: 0.36, lh: [44, -4], rh: [40, -8], lp: 0.4, rp: 0.6 }, 'io'],
          [7, { px: 8, py: 75, sp: 0.56, ch: 0.12, hn: 0.42, lh: [36, -14], rh: [32, -16], lp: 0.5, rp: 0.7 }, 'o'],
          [10, { px: 6, py: 74, sp: 0.46, ch: 0.1, hn: 0.4, lh: [28, -12], rh: [24, -14], lp: 0.5, rp: 0.6 }, 'l'],
          [14, { px: 0, py: 84, sp: 0.0, ch: -0.04, hn: 0.0, lh: [24, 20], rh: [18, 18], lp: 0.3, rp: 0.3 }, 'io'],
          [19, { px: -8, py: 90, sp: -0.5, ch: -0.2, hn: -0.4, lh: [8, 46], rh: [2, 44], lp: 0.1, rp: 0.1 }, 'o'],
          [23, { px: -10, py: 88, sp: -0.62, ch: -0.26, hn: -0.55, lh: [-10, 44], rh: [-16, 40], lp: 0.1, rp: 0.1 }, 'l'],
          [30, { px: -6, py: 80, sp: -0.05, ch: 0, hn: 0.1, lh: [26, 14], rh: [18, 10], lp: 0.2, rp: 0.3 }, 'io'],
          [36, { px: -2, py: 79, sp: 0.3, lh: [38, -12], rh: [30, -18], rp: 0.4 }, 'io'],
          [40, null, 'io']
        ]
      },
      COLLAR_SNATCH: {   // lunging lead hand to the collar, then a hard yank back across the body
        s: 9, a: 2, r: 25, dmg: 26, z: 0, reach: 104, step: 4, cost: 40, hv: 1, kb: 1, pull: 4, mg: 40, trail: 'FL', pl: 2,
        keys: [
          [0, null],
          [5, { px: -3, py: 80, sp: 0.24, tw: 0.42, hw: 0.3, lh: [18, 8], hn: 0.24, rp: 0.5 }, 'io'],
          [7, { px: 2, py: 80, sp: 0.3, tw: -0.05, hw: -0.02, lh: [40, 14], le: -1, rh: [12, 6], lp: 0.3, rp: 0.6, hn: 0.26 }, 'i'],
          [9, { px: 8, py: 79, sp: 0.42, tw: -0.55, hw: -0.32, lh: [66, 8], le: -1, rh: [12, 6], lp: 0.6, rp: 0.7, hn: 0.3 }, 'o'],
          [12, { px: 8, py: 79, sp: 0.42, tw: -0.58, hw: -0.34, lh: [66, 6], le: -1, rh: [12, 6], lp: 0.6, rp: 0.7, hn: 0.3 }, 'l'],
          [19, { px: -6, py: 81, sp: 0.04, ch: -0.04, tw: 0.55, hw: 0.32, lh: [6, 12], le: -1, rh: [14, 8], lp: 0, rp: 0.3, hn: 0.12 }, 'o'],
          [27, { px: -2, py: 80, sp: 0.26, tw: 0.3, lh: [28, -6] }, 'io'],
          [36, null, 'io']
        ]
      },
      RAM_CHARGE: {   // armoured lead-shoulder charge: shrugs off two hits through the run-up
        s: 14, a: 4, r: 24, dmg: 80, z: 1, reach: 80, cost: 70, hv: 2, force: 210, body: 1, bal: 170, trail: 'H',
        motion: [[5, 18, 96]], armor: [3, 14, 2], phys: { offBalance: [6, 28] },
        keys: [
          [0, null],
          [5, { px: -6, py: 80, sp: 0.32, tw: 0.5, hw: 0.32, hn: 0.3, lh: [22, 8], rh: [10, 6], lp: 0, rp: 0.6 }, 'io'],
          [11, { px: 2, py: 78, sp: 0.56, ch: 0.1, tw: -0.6, hw: -0.32, hn: 0.46, lh: [16, -2], rh: [12, 2], lp: 0.5, rp: 0.9 }, 'i'],
          [14, { px: 6, py: 79, sp: 0.6, ch: 0.12, tw: -1.0, hw: -0.6, hn: 0.5, lh: [14, -6], rh: [8, 0], lp: 0.6, rp: 0.9 }, 'o'],
          [18, { px: 6, py: 79, sp: 0.6, ch: 0.12, tw: -1.05, hw: -0.62, hn: 0.52, lh: [14, -7], rh: [8, 0], lp: 0.6, rp: 0.9 }, 'l'],
          [30, { px: 14, py: 79, sp: 0.42, tw: -0.3, hw: -0.2, hn: 0.3, rp: 0.6 }, 'io'],
          [42, null, 'io']
        ]
      },
      SPRAWL_GUARD: {   // hips thrown back, chest heavy, hands low: anything that touches him gets snapped down
        type: 'stance', s: 3, a: 22, r: 14, cost: 30, pl: 2,
        counter: { w: [3, 25], riposte: 'SNAPDOWN' },
        keys: [
          [0, null],
          [2, { px: -8, py: 72, sp: 0.6, ch: 0.1, tw: 0.04, hw: 0.06, hn: 0.4, lh: [40, -20], rh: [33, -24], rw: 1, rf: [-44, 26], rt: 0.4, lp: 0, rp: 0.8 }, 'io'],
          [3, { px: -12, py: 68, sp: 0.78, ch: 0.12, tw: 0, hw: 0, hn: 0.43, lh: [39, -21], rh: [32, -25], rw: 1, rf: [-60, 16], rt: 0.5, lp: 0, rp: 1 }, 'io'],
          [4, { px: -14, py: 66, sp: 0.86, ch: 0.14, tw: 0, hw: 0, hn: 0.45, lh: [38, -22], rh: [32, -26], rw: 1, rf: [-62, 8], rt: 0.6, lp: 0.2, rp: 1 }, 'o'],
          [25, { px: -15, py: 65, sp: 0.88, ch: 0.14, tw: 0, hw: 0, hn: 0.46, lh: [38, -24], rh: [32, -28], rw: 1, rf: [-62, 8], rt: 0.6, lp: 0.2, rp: 1 }, 'l'],
          [27, { px: 4, py: 70, sp: 0.7, ch: 0.12, hn: 0.42, lh: [40, -22], rh: [33, -26], rw: 1, rf: [-62, 8], rt: 0.4, lp: 0, rp: 1 }, 'io'],
          [29, { px: 10, py: 76, sp: 0.5, ch: 0.1, hn: 0.36, lh: [42, -20], rh: [34, -24], rw: 1, rf: [-50, 28], rt: 0, lp: 0, rp: 0 }, 'io'],
          [32, { px: 8, py: 78, sp: 0.42, hn: 0.32, rw: 1, rf: [-34, 24], rt: 0, lp: 0, rp: 0 }, 'io'],
          [35, { px: -2, py: 79, sp: 0.36, hn: 0.3, rw: 1, rf: [-33, 7], rt: 0, rp: 0.2 }, 'io'],
          [36, { px: -2, py: 79, sp: 0.36, hn: 0.3, rw: 1, rf: [-33, 7], rt: 0, rp: 0.3 }, 'l'],
          [39, null, 'io']
        ]
      },
      SNAPDOWN: {   // riposte: front headlock snap straight into top position
        s: 4, a: 4, r: 18, dmg: 70, reach: 96, cost: 0, throw: 1, pl: 2,
        keys: [
          [0, { px: -14, py: 66, sp: 0.86, ch: 0.14, hn: 0.45, lh: [38, -22], rh: [32, -28], rw: 1, rf: [-62, 8] }],
          [4, { px: 6, py: 74, sp: 0.7, ch: 0.12, hn: 0.38, lh: [50, 2], rh: [46, -2], lp: 0.5, rp: 0.8, rw: 0.5, rf: [-40, 8] }, 'o'],
          [8, { px: 10, py: 72, sp: 0.82, ch: 0.16, hn: 0.45, lh: [38, -22], rh: [32, -24], lp: 0.6, rp: 0.9 }, 'o'],
          [26, null, 'io']
        ]
      },

      /* ---------------- super ---------------- */
      CELLAR_CAROUSEL: {   // invulnerable lunge, lock, lift, a full pivot on the lead foot, hurl
        s: 8, a: 3, r: 46, dmg: 210, reach: 82, cost: 0, throw: 2, inv: [0, 11], motion: [[2, 8, 64]], pl: 2, phys: { offBalance: [12, 26] },
        keys: [
          [0, null],
          [5, { px: 6, py: 78, sp: 0.55, ch: 0.12, hn: 0.38, lh: [46, -2], rh: [42, -6], lp: 0.5, rp: 0.8 }, 'io'],
          [9, { px: 8, py: 75, sp: 0.55, ch: 0.1, hn: 0.4, lh: [30, -12], rh: [26, -14], lp: 0.6, rp: 0.8 }, 'o'],
          [12, { px: 4, py: 84, sp: 0.15, ch: -0.02, hn: 0.15, lh: [30, 20], rh: [24, 18], lp: 0.4, rp: 0.5 }, 'io'],
          [15, { px: -4, py: 86, sp: -0.2, ch: -0.1, hn: -0.05, lh: [22, 50], rh: [16, 48], lp: 0.2, rp: 0.3 }, 'o'],
          [21, { px: -6, py: 86, sp: -0.15, tw: 1.4, hw: 1.2, hn: 0, lh: [-6, 50], rh: [-14, 46], lp: 0.5, rp: 0.2 }, 'io'],
          [27, { px: -2, py: 86, sp: -0.15, tw: -1.3, hw: -1.1, lh: [28, 52], rh: [20, 48], lp: 0.2, rp: 0.5 }, 'io'],
          [31, { px: 4, py: 84, sp: 0.3, ch: 0.08, hn: 0.25, tw: -0.4, hw: -0.3, lh: [46, 26], rh: [40, 22], lp: 0.3, rp: 0.9 }, 'i'],
          [34, { px: 8, py: 76, sp: 0.68, ch: 0.18, hn: 0.46, tw: 0.2, hw: 0.1, lh: [52, -10], rh: [46, -14], lp: 0.4, rp: 0.9 }, 'l'],
          [40, { px: 8, py: 75, sp: 0.7, ch: 0.2, hn: 0.48, lh: [50, -16], rh: [44, -20], lp: 0.4, rp: 1 }, 'l'],
          [50, { px: 2, py: 80, sp: 0.4, lh: [38, -10], rh: [30, -14], rp: 0.5 }, 'io'],
          [57, null, 'io']
        ]
      },

      /* ---------------- Eclipse ---------------- */
      FIN: {
        type: 'anim', len: 150, motion: [[0, 14, 24]],
        keys: [
          [0, null],
          [16, { px: 8, py: 76, sp: 0.58, ch: 0.12, hn: 0.42, lh: [40, -6], rh: [36, -10], lp: 0.5, rp: 0.8 }, 'io'],
          [26, { px: 8, py: 74, sp: 0.5, hn: 0.4, lh: [30, -12], rh: [26, -14], lp: 0.5, rp: 0.8 }, 'l'],
          [42, { px: 2, py: 92, sp: -0.12, ch: -0.06, hn: -0.2, lh: [16, 58], rh: [8, 56], le: 1, re: 1, lp: 0.2, rp: 0.3 }, 'io'],
          [54, { px: 2, py: 93, sp: -0.15, ch: -0.06, hn: -0.24, lh: [18, 60], rh: [10, 58], le: 1, re: 1, lp: 0.2, rp: 0.3 }, 'l'],
          [64, { px: -4, py: 44, sp: 0.15, ch: 0.1, hn: 0.3, lh: [44, -4], rh: [38, -8], le: -1, re: -1, lw: 1, rw: 1, lf: [40, 8], rf: [-30, 7], lk: 1, rk: 1 }, 'i'],
          [100, { px: -4, py: 44, sp: 0.2, ch: 0.1, hn: 0.35, lh: [42, -10], rh: [36, -12], lw: 1, rw: 1, lf: [40, 8], rf: [-30, 7] }, 'l'],
          [126, { px: 0, py: 86, sp: 0.0, hn: 0.3, tw: 0.2, lh: [22, 2], rh: [10, 0] }, 'io'],
          [150, { px: 0, py: 88, sp: -0.06, hn: 0.5, tw: 0.1, lh: [20, -4], rh: [6, -8] }, 'io']
        ]
      },
      FIN_VICTIM: {
        type: 'victim', len: 160,
        // [frame, dx (+ toward the winner), dy (up), rot (+ falls backward), scale, alpha]
        path: [[0, 0, 0, 0, 1, 1], [16, 8, 0, -0.2, 1, 1], [26, 10, 4, -0.25, 1, 1], [34, 70, 120, 0.9, 1, 1], [42, 136, 172, 1.52, 1, 1], [54, 138, 180, 1.6, 1, 1],
          [64, 34, 6, 1.6, 1, 1], [68, 34, 0, 1.57, 1, 1], [96, 34, -2, 1.57, 1, 0.95], [140, 34, -26, 1.57, 1, 0], [160, 34, -26, 1.57, 1, 0]],
        keys: [
          [0, { px: -4, py: 80, sp: 0.25, hn: 0.45, lh: [16, -30], rh: [4, -34] }],
          [16, { px: -2, py: 82, sp: 0.55, hn: 0.5, lh: [20, -20], rh: [10, -24] }, 'io'],
          [42, { px: 0, py: 88, sp: 0.1, hn: -0.2, lh: [-10, 30], rh: [-24, 24], le: -1, re: 1, lw: 1, rw: 1, lf: [20, 10], rf: [-18, 14] }, 'io'],
          [64, { px: 0, py: 88, sp: 0, hn: -0.4, lh: [-30, 6], rh: [-40, -2], lw: 1, rw: 1, lf: [24, 12], rf: [-14, 4] }, 'o'],
          [160, { px: 0, py: 88, sp: 0, hn: -0.5, lh: [-34, 0], rh: [-44, -6], lw: 1, rw: 1, lf: [26, 10], rf: [-12, 4] }, 'io']
        ]
      }
    }
  });
})();

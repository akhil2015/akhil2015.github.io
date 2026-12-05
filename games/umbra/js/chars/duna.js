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
    stats: { power: 106, speed: 90, reach: 94, stamina: 110, grapple: 120 },
    physics: { mass: 110, height: 93, accel: 5, walk: 35, balance: 1400, stance: 30 },
    // wrestler's stance: hips sunk and back, chest over the knees, both hands low and open for hand-fighting
    stance: { px: -2, py: 79, sp: 0.36, ch: 0.1, hn: 0.3, tw: 0.08, hw: 0.14, lh: [42, -20], rh: [33, -26], le: -1, re: -1, lp: 0.1, rp: 0.45 },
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
        s: 5, a: 2, r: 10, dmg: 32, z: 0, reach: 92, step: 8, cost: 22, hv: 0, kb: 2, trail: 'FL',
        keys: [
          [0, null],
          [3, { px: -1, py: 84, sp: 0.16, tw: 0.32, hw: 0.26, lh: [20, 10], hn: 0.22, rp: 0.45 }, 'io'],
          [5, { px: 4, py: 84, sp: 0.26, tw: -0.36, hw: -0.08, lh: [54, 9], rh: [12, 6], lp: 0.25, rp: 0.6, hn: 0.26 }, 'o'],
          [7, { px: 4, py: 84, sp: 0.27, tw: -0.38, hw: -0.1, lh: [55, 8], rh: [12, 6], lp: 0.25, rp: 0.6, hn: 0.26 }, 'l'],
          [12, { px: 1, py: 85, sp: 0.18, tw: 0.05, lh: [30, 7] }, 'io'],
          [17, null, 'io']
        ]
      },
      FOREARM: {    // clubbing rear forearm, elbow high, swung flat through the jaw
        s: 11, a: 3, r: 16, dmg: 70, z: 0, reach: 86, cost: 42, step: 10, hv: 1, kb: 3, body: 1, trail: 'FR',
        keys: [
          [0, null],
          [6, { px: -5, py: 83, sp: 0.06, tw: -0.25, hw: -0.15, rh: [-8, 20], re: 1, ru: 0.9, lh: [26, 10], hn: 0.22, rp: 0.2 }, 'io'],
          [11, { px: 8, py: 81, sp: 0.36, ch: 0.08, tw: 1.0, hw: 0.85, rh: [46, 16], re: 1, lh: [10, 4], rp: 1, lp: 0.2, hn: 0.32 }, 'o'],
          [14, { px: 9, py: 80, sp: 0.4, ch: 0.1, tw: 1.22, hw: 0.95, rh: [40, 6], re: 1, lh: [8, 4], rp: 1, lp: 0.25, hn: 0.34 }, 'l'],
          [22, { px: 4, py: 83, sp: 0.24, tw: 0.55, hw: 0.4, rh: [24, 6], rp: 0.6 }, 'io'],
          [30, null, 'io']
        ]
      },
      HAMMER: {     // double axe-handle: hands clasped overhead, chopped down on the head. Beats a duck, slow.
        s: 15, a: 3, r: 20, dmg: 100, z: 0, up: 1, reach: 88, cost: 62, step: 8, hv: 2, kb: 3, body: 1, trail: 'FL',
        keys: [
          [0, null],
          [5, { px: -2, py: 84, sp: 0.1, lh: [22, 22], rh: [16, 20], hn: 0.2 }, 'io'],
          [10, { px: -6, py: 88, sp: -0.28, ch: -0.12, hn: -0.12, lh: [6, 54], rh: [0, 52], le: 1, re: 1, lp: 0, rp: 0.2 }, 'io'],
          [15, { px: 10, py: 77, sp: 0.62, ch: 0.2, hn: 0.42, lh: [44, -12], rh: [40, -14], le: -1, re: -1, lp: 0.2, rp: 0.85 }, 'i'],
          [18, { px: 11, py: 76, sp: 0.66, ch: 0.22, hn: 0.45, lh: [42, -20], rh: [38, -22], le: -1, re: -1, lp: 0.2, rp: 0.9 }, 'l'],
          [29, { px: 4, py: 82, sp: 0.3, hn: 0.25, lh: [30, 2], rh: [20, 0], rp: 0.5 }, 'io'],
          [38, null, 'io']
        ]
      },
      SHOULDER_BUMP: {   // short drop-step lead shoulder into the chest: shoves them off
        s: 8, a: 3, r: 15, dmg: 45, z: 1, reach: 76, cost: 32, step: 10, hv: 1, force: 160, body: 1, sd: 40, trail: 'H',
        keys: [
          [0, null],
          [4, { px: -4, py: 80, sp: 0.32, tw: 0.42, hw: 0.3, lh: [20, 10], rh: [10, 6], hn: 0.32, rp: 0.5 }, 'io'],
          [8, { px: 16, py: 77, sp: 0.62, ch: 0.12, tw: -0.8, hw: -0.45, lh: [10, -10], rh: [16, 4], hn: 0.55, lp: 0.3, rp: 1 }, 'o'],
          [11, { px: 17, py: 77, sp: 0.64, ch: 0.12, tw: -0.85, hw: -0.48, lh: [9, -11], rh: [15, 3], hn: 0.56, lp: 0.3, rp: 1 }, 'l'],
          [18, { px: 5, py: 84, sp: 0.25, tw: -0.2, rp: 0.6 }, 'io'],
          [26, null, 'io']
        ]
      },
      MAT_UPPER: {  // rising forearm from a crouch: anti-air, beats a duck
        s: 9, a: 4, r: 18, dmg: 70, z: 0, up: 1, aa: 1, reach: 78, step: 6, cost: 40, hv: 1, kb: 3, trail: 'FR',
        keys: [
          [0, null],
          [5, { px: -2, py: 75, sp: 0.46, ch: 0.08, tw: 0.3, hw: 0.2, rh: [10, -8], lh: [24, 8], hn: 0.32, rp: 0.4 }, 'io'],
          [9, { px: 7, py: 90, sp: 0.02, tw: 0.95, hw: 0.65, rh: [42, 12], re: -1, ru: 0.85, lh: [14, 4], hn: 0.05, rp: 1, lp: 0.3 }, 'o'],
          [13, { px: 7, py: 91, sp: -0.04, tw: 1.0, hw: 0.68, rh: [40, 18], re: -1, ru: 0.85, lh: [14, 4], hn: 0.0, rp: 1, lp: 0.3 }, 'l'],
          [22, { px: 2, py: 86, sp: 0.12, tw: 0.45, rh: [18, 14], rp: 0.6 }, 'io'],
          [31, null, 'io']
        ]
      },
      LOW_STOMP: {  // knee up, drive the boot down onto their lead shin
        s: 8, a: 3, r: 13, dmg: 40, z: 2, reach: 92, step: 4, cost: 28, hv: 0, kb: 1, leg: 70, kick: 1, trail: 'AL', pl: 2,
        keys: [
          [0, null],
          [4, { px: -3, py: 87, sp: 0.04, lw: 1, lf: [26, 36], lh: [26, 12], rh: [14, 7], rp: 0.3, hn: 0.18 }, 'io'],
          [8, { px: 3, py: 82, sp: 0.28, ch: 0.06, lw: 1, lf: [58, 6], lt: 0, lh: [24, 4], rh: [12, 4], rp: 0.6, hn: 0.3 }, 'o'],
          [11, { px: 3, py: 81, sp: 0.3, ch: 0.06, lw: 1, lf: [59, 5], lh: [24, 4], rh: [12, 4], rp: 0.6, hn: 0.3 }, 'l'],
          [17, { px: 1, py: 85, sp: 0.16, lw: 1, lf: [34, 8] }, 'io'],
          [24, null, 'io']
        ]
      },
      BIG_BOOT: {   // chambered sole to the face, leaning back for range
        s: 12, a: 3, r: 17, dmg: 82, z: 0, reach: 104, cost: 48, hv: 1, force: 130, kick: 1, trail: 'AL', pl: 2,
        keys: [
          [0, null],
          [6, { px: -3, py: 87, sp: -0.04, lw: 1, lf: [22, 56], lh: [24, 12], rh: [12, 8], rp: 0.3, hn: 0.2 }, 'io'],
          [12, { px: -8, py: 89, sp: -0.38, ch: -0.1, hn: 0.12, hw: -0.25, lw: 1, lf: [74, 108], lt: -0.3, lh: [14, 16], rh: [2, 10], rp: 0.7 }, 'o'],
          [15, { px: -8, py: 89, sp: -0.4, ch: -0.1, hn: 0.12, hw: -0.27, lw: 1, lf: [76, 106], lt: -0.3, lh: [14, 16], rh: [2, 10], rp: 0.7 }, 'l'],
          [24, { px: -2, py: 86, sp: -0.04, lw: 1, lf: [36, 30], rp: 0.4 }, 'io'],
          [32, null, 'io']
        ]
      },
      LEG_REAP: {   // collar grip, step in, rear leg reaps through their ankles: trips on a clean hit
        s: 15, a: 3, r: 22, dmg: 55, z: 2, reach: 88, cost: 52, step: 10, hv: 1, kb: 2, kd: 1, kick: 1, trail: 'AR',
        keys: [
          [0, null],
          [7, { px: 5, py: 82, sp: 0.36, tw: 0.3, hw: 0.3, lh: [46, 8], rh: [40, 4], rw: 1, rf: [-24, 18], rt: 0.3, lp: 0.4, hn: 0.3 }, 'io'],
          [12, { px: 6, py: 85, sp: 0.18, tw: 0.75, hw: 1.0, lh: [40, 0], rh: [34, -4], rw: 1, rf: [30, 26], rt: 0.6, lp: 0.65, hn: 0.3 }, 'o'],
          [15, { px: 6, py: 86, sp: 0.04, ch: 0, tw: 1.0, hw: 1.25, lh: [30, -14], rh: [24, -18], rw: 1, rf: [74, 18], rt: 1, lp: 0.8, hn: 0.34 }, 'o'],
          [18, { px: 6, py: 86, sp: 0.02, ch: 0, tw: 1.05, hw: 1.3, lh: [28, -18], rh: [22, -22], rw: 1, rf: [78, 16], rt: 1, lp: 0.8, hn: 0.36 }, 'l'],
          [27, { px: 4, py: 84, sp: 0.2, tw: 0.5, hw: 0.6, rw: 1, rf: [14, 22], rt: 0.4, lp: 0.45 }, 'io'],
          [40, null, 'io']
        ]
      },

      /* ---------------- specials ---------------- */
      CELLAR_SUPLEX: {   // level change, lock the waist, pop the hips and heave them overhead
        s: 6, a: 3, r: 31, dmg: 105, reach: 72, cost: 60, throw: 2, pl: 1, motion: [[1, 6, 32]],
        keys: [
          [0, null],
          [4, { px: 4, py: 78, sp: 0.5, ch: 0.1, hn: 0.36, lh: [44, -4], rh: [40, -8], lp: 0.4, rp: 0.6 }, 'io'],
          [7, { px: 10, py: 75, sp: 0.56, ch: 0.12, hn: 0.42, lh: [36, -14], rh: [32, -16], lp: 0.6, rp: 0.7 }, 'o'],
          [10, { px: 10, py: 74, sp: 0.5, ch: 0.1, hn: 0.4, lh: [28, -10], rh: [24, -12], lp: 0.6, rp: 0.7 }, 'l'],
          [17, { px: 2, py: 93, sp: -0.36, ch: -0.16, hn: -0.12, lh: [28, 42], rh: [22, 40], lp: 0.3, rp: 0.2 }, 'o'],
          [24, { px: 6, py: 90, sp: -0.05, ch: 0, hn: 0.1, lh: [50, 46], rh: [44, 42], lp: 0.2, rp: 0.5 }, 'io'],
          [32, { px: 4, py: 84, sp: 0.2, lh: [34, 10], rh: [22, 6], rp: 0.4 }, 'io'],
          [40, null, 'io']
        ]
      },
      COLLAR_SNATCH: {   // lunging lead hand to the collar, then a hard yank back across the body
        s: 9, a: 2, r: 25, dmg: 26, z: 0, reach: 104, step: 4, cost: 40, hv: 1, kb: 1, pull: 4, mg: 40, trail: 'FL',
        keys: [
          [0, null],
          [5, { px: -3, py: 84, sp: 0.1, tw: 0.42, hw: 0.3, lh: [16, 14], hn: 0.22, rp: 0.5 }, 'io'],
          [9, { px: 8, py: 82, sp: 0.38, tw: -0.55, hw: -0.32, lh: [68, 12], le: -1, rh: [12, 6], lp: 0.6, rp: 0.7, hn: 0.3 }, 'o'],
          [12, { px: 8, py: 82, sp: 0.38, tw: -0.58, hw: -0.34, lh: [66, 10], le: -1, rh: [12, 6], lp: 0.6, rp: 0.7, hn: 0.3 }, 'l'],
          [19, { px: -6, py: 84, sp: -0.06, ch: -0.04, tw: 0.55, hw: 0.32, lh: [6, 12], le: -1, rh: [14, 8], lp: 0, rp: 0.3, hn: 0.12 }, 'o'],
          [27, { px: -2, py: 85, sp: 0.1, tw: 0.3, lh: [20, 8] }, 'io'],
          [36, null, 'io']
        ]
      },
      RAM_CHARGE: {   // armoured lead-shoulder charge (untouchable through the run-up)
        s: 14, a: 4, r: 24, dmg: 80, z: 1, reach: 80, cost: 70, hv: 2, force: 210, body: 1, bal: 170, trail: 'H',
        motion: [[5, 18, 96]], inv: [3, 14],
        keys: [
          [0, null],
          [5, { px: -6, py: 80, sp: 0.32, tw: 0.5, hw: 0.32, hn: 0.3, lh: [22, 8], rh: [10, 6], lp: 0, rp: 0.6 }, 'io'],
          [11, { px: 8, py: 78, sp: 0.6, ch: 0.1, tw: -0.6, hw: -0.32, hn: 0.46, lh: [16, -2], rh: [12, 2], lp: 0.6, rp: 1 }, 'i'],
          [14, { px: 14, py: 79, sp: 0.64, ch: 0.12, tw: -1.0, hw: -0.6, hn: 0.5, lh: [14, -6], rh: [8, 0], lp: 0.8, rp: 1 }, 'o'],
          [18, { px: 15, py: 79, sp: 0.66, ch: 0.12, tw: -1.05, hw: -0.62, hn: 0.52, lh: [14, -7], rh: [8, 0], lp: 0.8, rp: 1 }, 'l'],
          [30, { px: 6, py: 82, sp: 0.36, tw: -0.3, hw: -0.2, hn: 0.3, rp: 0.6 }, 'io'],
          [42, null, 'io']
        ]
      },
      SPRAWL_GUARD: {   // hips thrown back, chest heavy, hands low: anything that touches him gets snapped down
        type: 'stance', s: 3, a: 22, r: 14, cost: 30, pl: 2,
        counter: { w: [3, 25], riposte: 'SNAPDOWN' },
        keys: [
          [0, null],
          [4, { px: -14, py: 66, sp: 0.86, ch: 0.14, tw: 0, hw: 0, hn: 0.45, lh: [38, -22], rh: [32, -26], rw: 1, rf: [-62, 8], rt: 0.6, lp: 0.3, rp: 1 }, 'o'],
          [25, { px: -15, py: 65, sp: 0.88, ch: 0.14, tw: 0, hw: 0, hn: 0.46, lh: [38, -24], rh: [32, -28], rw: 1, rf: [-63, 8], rt: 0.6, lp: 0.3, rp: 1 }, 'l'],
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
        s: 8, a: 3, r: 46, dmg: 210, reach: 82, cost: 0, throw: 2, inv: [0, 11], motion: [[2, 8, 64]], pl: 2,
        keys: [
          [0, null],
          [5, { px: 6, py: 78, sp: 0.55, ch: 0.12, hn: 0.38, lh: [46, -2], rh: [42, -6], lp: 0.5, rp: 0.8 }, 'io'],
          [9, { px: 10, py: 75, sp: 0.55, ch: 0.1, hn: 0.4, lh: [30, -12], rh: [26, -14], lp: 0.6, rp: 0.8 }, 'o'],
          [15, { px: 2, py: 92, sp: -0.25, ch: -0.12, hn: -0.05, lh: [20, 52], rh: [14, 50], le: 1, re: 1, lp: 0.2, rp: 0.3 }, 'o'],
          [21, { px: -2, py: 90, sp: -0.15, tw: 1.4, hw: 1.2, hn: 0, lh: [-10, 50], rh: [-18, 46], le: 1, re: 1, lp: 1, rp: 0.2 }, 'io'],
          [27, { px: -2, py: 90, sp: -0.15, tw: -1.3, hw: -1.1, lh: [30, 54], rh: [22, 50], le: 1, re: 1, lp: 0.2, rp: 1 }, 'io'],
          [34, { px: 12, py: 74, sp: 0.75, ch: 0.2, hn: 0.48, tw: 0.2, hw: 0.1, lh: [52, -14], rh: [46, -18], le: -1, re: -1, lp: 0.4, rp: 1 }, 'i'],
          [40, { px: 12, py: 73, sp: 0.76, ch: 0.2, hn: 0.5, lh: [50, -20], rh: [44, -24], lp: 0.4, rp: 1 }, 'l'],
          [50, { px: 4, py: 82, sp: 0.3, lh: [34, 4], rh: [24, 2], rp: 0.5 }, 'io'],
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

/* Brakka: REFERENCE character for the Umbra character API (see CHARACTERS.md).
   Heavyweight pub brawler. Broken bottle in the lead hand, bar stool for the super, home arena: the pub. */
(function () {
  'use strict';
  var MMA = window.MMA || (window.MMA = {});
  if (!MMA.chars) return;   // engine not loaded

  // pose shorthand (all poses are deltas over GUARD; unspecified keys fall back to GUARD)
  var STOOL = 'brakka.BAR_BRAWL', FIN = 'brakka.FIN';

  MMA.chars.register({
    id: 'brakka',
    name: 'Brakka',
    style: 'Pub brawler',
    homeArena: 'pub',
    color: '#ff6a2c',
    backstory: 'Brakka kept the peace at the Copper Kettle for twenty years, mostly by ending it. When a syndicate bought the street and started leaning on the landlord, he stopped wiping glasses and started breaking them. He fights like last orders were called ten minutes ago: forward, loud and with whatever is on the bar. Nobody has ever thrown him out of anywhere.',
    weapon: { kind: 'bottle', name: 'Broken bottle', hand: 'R', len: 30, w: 3, angle: 0.25, stow: { at: 'back', len: 20 } },   // lives in his back pocket; drawn for bottle moves
    hands: { style: 'wraps', size: 1.12 },
    stats: { power: 108, speed: 90, reach: 98, stamina: 94, grapple: 106 },
    physics: { mass: 128, height: 105, accel: 4, walk: 36, balance: 1300, stance: 34 },
    // guard: heavy, wide, lead fist out front and the rear fist at the chin; the bottle rides in his back pocket until he needs it
    stance: { py: 83, sp: 0.2, ch: 0.08, hn: 0.22, lh: [30, 14], le: -1, tw: 0.25, hw: 0.25, rp: 0.3 },
    gait: { bob: 3, sway: 4, lean: 0.05 },
    trait: { name: 'Iron Jaw', desc: 'Takes 20% less damage to the head.', mods: { headTaken: 80 } },
    passive: {
      name: 'Liquid Courage', desc: 'Below 30% health: +15% damage and faster stamina recovery.',
      mods: {}
    },
    hooks: {
      onHit: function (c) { if (c.hp < 300) c.dmg = (c.dmg * 115 / 100) | 0; },
      onFrame: function (c) { if (c.hp < 300 && c.idle > 20) c.staGain = 2; }
    },
    body: {
      sc: 1.05, sh: 1.28, arm: 1.3, fore: 1.15, rolled: 1, leg: 1.22, hips: 1.12, neck: 1.75, gut: 11, beard: 3,
      parts: [
        { // bar towel slung over the rear shoulder (kept above the hip line so it never reads as a tail)
          layer: 'back',
          draw: function (c, J, x) {
            var S = J.SR, N = J.N, sw = x.sway[0];
            var a = [N[0] - 2, N[1] + 2], b = [S[0] - 6, S[1] + 3], d = [S[0] - 11 - sw * 2, S[1] - 14], e = [S[0] - 12 - sw * 3, S[1] - 26];
            x.tube(c, [a, b, d, e], 4.2, 5.6); c.fill();
          }
        },
        { // the bar stool appears in both hands during the super
          layer: 'front',
          draw: function (c, J, x) {
            var mv = MMA.sim.MOVES[x.f.move]; if (!mv || mv.n !== STOOL) return;
            var a = J.FL, b = J.FR, mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
            var ang = Math.atan2(J.FL[1] - J.EL[1], J.FL[0] - J.EL[0]);
            c.save(); c.translate(mx, my); c.rotate(ang);
            c.fillRect(-4, -4, 36, 8);                        // legs, gripped
            c.fillRect(32, -18, 8, 36);                       // seat
            c.fillRect(10, -10, 4, 20); c.fillRect(22, -12, 4, 24);
            c.restore();
          }
        },
        { // finisher prop: the pub table he puts them through
          layer: 'back',
          draw: function (c, J, x) {
            var mv = MMA.sim.MOVES[x.f.move]; if (!mv || mv.n !== FIN) return;
            var mf = x.f.mq / 4, tx = 70;
            if (mf < 56) { c.fillRect(tx - 26, 34, 52, 6); c.fillRect(tx - 22, 0, 5, 34); c.fillRect(tx + 17, 0, 5, 34); }
            else {   // smashed
              c.save(); c.translate(tx - 18, 8); c.rotate(0.5); c.fillRect(-12, -3, 26, 5); c.restore();
              c.save(); c.translate(tx + 16, 6); c.rotate(-0.6); c.fillRect(-12, -3, 24, 5); c.restore();
              c.fillRect(tx - 30, 0, 5, 14); c.fillRect(tx + 24, 0, 5, 10);
            }
          }
        }
      ]
    },

    // input -> move. Keys: P K G and their F/B/D/U-prefixed versions. Engine moves (JAB, LKICK, GRAB, ...) can be reused by name.
    normals: { P: 'JAB', FP: 'BOTTLE_SWING', BP: 'HAYMAKER', DP: 'BODY', UP: 'HEADBUTT', K: 'LKICK', FK: 'STOMP_KICK', BK: 'BKICK', DK: 'LKICK', UK: 'KNEE', G: 'GRAB', DG: 'SHOOT' },
    combos: [
      { name: 'Closing Time', input: 'P,P,K', moves: ['JAB', 'BOTTLE_SWING', 'STOMP_KICK'], tip: 'Press each button as the previous strike lands.' },
      { name: 'Bar Fight', input: 'P,B+P,U+P', moves: ['JAB', 'HAYMAKER', 'HEADBUTT'], tip: 'The headbutt only comes out if the haymaker connects or is blocked.' }
    ],
    specials: [
      { name: 'Bottle Toss', input: 'D,F+P', move: 'BOTTLE_TOSS', meter: 0, tip: 'Projectile. Lob it from mid range; one bottle in flight at a time.' },
      { name: 'Barroom Blitz', input: 'B,F+P', move: 'BLITZ', meter: 0, tip: 'Three-hit rush that carries him forward. Unsafe if blocked.' },
      { name: 'Cellar Stomp', input: 'D,D+K', move: 'STOMP', meter: 0, tip: 'Floor shockwave along the ground: block low or be in the air.' },
      { name: 'Bouncer Toss', input: 'B,F+G', move: 'BOUNCER', meter: 250, tip: 'Command throw at arm length. Costs a quarter bar.' }
    ],
    super: { name: 'Bar Brawl', move: 'BAR_BRAWL', meter: 1000, tip: 'Grab + Kick with a full meter: lunging bar-stool smash that launches.' },
    finisher: {
      name: 'Last Call', input: 'F,B,F,D+P', move: 'FIN', victim: 'FIN_VICTIM', range: 'close', tip: 'After the deciding KO, while they are dazed. Close range.',
      slow: [46, 84],   // the lift and the slam through the table play at half speed
      // cinematic camera, in frames since the input: zoom (x fit), pan (0 = between them, 1 = on the victim), tilt (rad), shake (px)
      cam: [[0, { zoom: 1.15, pan: 0 }], [16, { zoom: 1.35, pan: 0.25 }], [46, { zoom: 1.45, pan: 0.1, tilt: -0.035 }], [70, { zoom: 1.6, pan: 0.45, tilt: 0.02, shake: 12 }],
        [96, { zoom: 1.4, pan: 0.3, tilt: 0 }], [140, { zoom: 1.15, pan: 0 }]]
    },

    moves: {
      BOTTLE_SWING: {
        s: 12, a: 4, r: 20, dmg: 60, z: 0, reach: 94, cost: 55, step: 4, hv: 1, kb: 3, chip: 8, wpn: 1, trail: 'W',
        keys: [
          [0, null],
          [6, { px: -4, py: 82, sp: 0.05, tw: -0.25, hw: -0.2, rh: [-20, 20], re: -1, ru: 0.8, w1: 0.9, lh: [24, 10], hn: 0.25, rp: 0.1 }, 'io'],   // wind the bottle back
          [10, { px: 7, py: 80, sp: 0.32, tw: 0.9, hw: 0.85, rh: [56, 8], re: -1, w1: 0, lh: [10, 10], rp: 1, hn: 0.3 }, 'io'],                     // hips + shoulder whip it round
          [14, { px: 8, py: 80, sp: 0.34, tw: 1.15, hw: 1.0, rh: [40, -6], re: -1, w1: -0.5, lh: [8, 10], rp: 1 }, 'l'],                            // follow-through across
          [22, { px: 4, py: 84, sp: 0.22, tw: 0.5, rh: [26, -14] }, 'io'],
          [30, null, 'io']
        ]
      },
      HAYMAKER: {
        s: 13, a: 3, r: 18, dmg: 110, z: 0, reach: 92, cost: 70, step: 10, hv: 2, kb: 4, body: 1, trail: 'FL',
        phys: { offBalance: [13, 24] },   // a looping all-in overhand: he falls into it on purpose
        keys: [
          [0, null],
          [7, { px: -6, py: 80, sp: 0.0, tw: 0.6, hw: 0.4, lh: [-14, 26], le: 1, lu: 0.85, hn: 0.2 }, 'io'],                                        // lead fist loads high and back
          [13, { px: 8, py: 78, sp: 0.46, ch: 0.12, tw: -0.7, hw: -0.6, lh: [70, -2], le: 1, lp: 1, hn: 0.35 }, 'io'],                               // looping overhand, full body weight
          [16, { px: 6, py: 78, sp: 0.42, ch: 0.12, tw: -0.8, hw: -0.65, lh: [62, -14], le: 1, lp: 1, hn: 0.38 }, 'l'],
          [26, { px: 4, py: 83, sp: 0.25, tw: -0.2, lh: [30, 2] }, 'io'],
          [34, null, 'io']
        ]
      },
      HEADBUTT: {
        s: 8, a: 3, r: 16, dmg: 70, z: 0, reach: 66, cost: 35, step: 8, hv: 1, kb: 3, body: 1, trail: 'H',
        keys: [
          [0, null],
          [5, { px: -4, py: 84, sp: -0.15, hn: -0.3, lh: [30, 10], rh: [26, 8] }, 'io'],
          [9, { px: 10, py: 84, sp: 0.45, ch: 0.15, hn: 0.5, lh: [36, 2], rh: [32, 0] }, 'io'],
          [11, { px: 10, py: 84, sp: 0.46, ch: 0.15, hn: 0.52, lh: [36, 2], rh: [32, 0] }, 'l'],
          [20, { px: 3, py: 85, sp: 0.2, hn: 0.2 }, 'io'],
          [27, null, 'io']
        ]
      },
      STOMP_KICK: {
        s: 10, a: 3, r: 17, dmg: 60, z: 1, reach: 108, cost: 45, step: 3, hv: 1, force: 110, kick: 1, sd: 60, trail: 'AL', pl: 2,
        keys: [
          [0, null],
          [5, { px: -12, py: 86, sp: -0.08, lw: 1, lf: [30, 40], lh: [24, 10], rh: [14, 6], rp: 0.2 }, 'io'],   // weight settles onto the rear foot
          [10, { px: -20, py: 88, sp: -0.3, ch: -0.05, lw: 1, lf: [80, 46], lt: -0.2, lh: [18, 12], rh: [8, 8] }, 'io'],
          [13, { px: -20, py: 88, sp: -0.31, lw: 1, lf: [82, 46], lh: [18, 12], rh: [8, 8] }, 'l'],
          [20, { px: -10, py: 86, sp: -0.05, lw: 1, lf: [36, 24] }, 'io'],
          [30, null, 'io']
        ]
      },
      BOTTLE_TOSS: {
        s: 10, a: 1, r: 22, cost: 40, nowpn: [11, 33],
        proj: { at: 10, x: 30, y: 118, vx: 104, life: 80, w: 10, dmg: 60, z: 0, hv: 1, kb: 3, wpn: 1, kind: 'bottle' },
        keys: [
          [0, null],
          [5, { px: -6, py: 84, sp: -0.1, tw: -0.4, rh: [-24, 40], re: -1, w1: 1.0, hn: 0.2 }, 'io'],
          [7, { px: -4, py: 84, sp: 0, tw: -0.1, rh: [-6, 90], re: -1, w1: 0.6, hn: 0.15 }, 'io'],      // arm passes straight overhead, so the elbow can switch sides without a pop
          [8, { px: 0, py: 84, sp: 0.16, tw: 0.4, rh: [28, 74], re: -1, w1: 0.1 }, 'io'],
          [10, { px: 6, py: 84, sp: 0.35, tw: 1.0, hw: 0.8, rh: [56, 22], re: -1, w1: -0.4, rp: 1 }, 'io'],
          [18, { px: 4, py: 85, sp: 0.25, tw: 0.6, rh: [34, 0] }, 'io'],
          [33, null, 'io']
        ]
      },
      BLITZ: {
        hits: [[10, 3], [16, 3], [22, 4]], r: 26, dmg: 34, z: 0, reach: 78, cost: 110, hv: 1, kb: 2, trail: 'FR',
        motion: [[4, 20, 56]],
        phys: { offBalance: [18, 34] },   // the last haymaker is a deliberate over-committed lunge
        keys: [
          [0, null],
          [6, { px: -4, py: 80, sp: 0.3, lh: [20, 10], rh: [10, 6] }, 'io'],
          [11, { px: 8, py: 79, sp: 0.4, tw: -0.4, lh: [66, 8], rh: [10, 8], lp: 0.4 }, 'io'],
          [14, { px: 4, py: 80, sp: 0.35, tw: 0.5, lh: [22, 10], rh: [18, 4] }, 'io'],
          [17, { px: 9, py: 79, sp: 0.42, tw: 1.0, hw: 0.9, rh: [70, 6], lh: [8, 10], rp: 1 }, 'io'],
          [20, { px: 4, py: 80, sp: 0.35, tw: 0.2, lh: [24, 6], rh: [16, 4] }, 'io'],
          [24, { px: 12, py: 76, sp: 0.55, tw: 1.0, hw: 0.9, rh: [56, -4], re: -1, w1: -0.5, rp: 1 }, 'io'],
          [30, { px: 6, py: 82, sp: 0.3 }, 'io'],
          [42, null, 'io']
        ]
      },
      STOMP: {
        s: 16, a: 1, r: 22, cost: 60, pl: 2,
        proj: { at: 16, x: 40, y: 0, vx: 112, life: 36, w: 14, dmg: 55, z: 2, hv: 1, kb: 2, low: 1, kind: 'wave' },
        keys: [
          [0, null],
          [8, { px: -16, py: 90, sp: -0.06, lw: 1, lf: [20, 62], lh: [30, 26], rh: [0, 24], le: -1, re: -1, hn: 0.1 }, 'io'],   // knee up, balanced on the rear foot
          [16, { px: 4, py: 76, sp: 0.4, lw: 1, lf: [30, 7], lh: [30, -20], rh: [18, -24], hn: 0.35 }, 'i'],
          [22, { px: 4, py: 77, sp: 0.38, lw: 1, lf: [30, 7], lh: [30, -18], rh: [18, -22] }, 'l'],
          [32, { px: 2, py: 83, sp: 0.2, lw: 0.5, lf: [26, 7] }, 'io'],
          [39, null, 'io']
        ]
      },
      BOUNCER: {
        s: 7, a: 3, r: 26, dmg: 120, reach: 74, cost: 60, throw: 2,
        keys: [
          [0, null],
          [5, { px: 6, py: 82, sp: 0.3, lh: [52, 8], rh: [48, 4] }, 'o'],
          [10, { px: 8, py: 80, sp: 0.35, lh: [50, 6], rh: [46, 4] }, 'l'],
          [20, { px: -6, py: 88, sp: -0.45, ch: -0.1, tw: 0.6, lh: [-10, 40], rh: [-20, 36], le: -1, re: -1 }, 'io'],
          [36, null, 'io']
        ]
      },
      BAR_BRAWL: {
        s: 16, a: 4, r: 26, dmg: 200, z: 0, reach: 120, cost: 0, hv: 2, kb: 4, launch: 120, wpn: 1, body: 1, trail: 'FR',
        motion: [[6, 16, 48]], nowpn: [0, 46], inv: [0, 12],
        phys: { offBalance: [6, 30] },   // the super throws his whole weight over the table: a deliberate over-committed lunge
        keys: [
          [0, null],
          [8, { px: -6, py: 84, sp: -0.35, ch: -0.1, lh: [0, 50], rh: [-14, 52], le: -1, re: -1, hn: -0.1, lp: 0.2 }, 'io'],
          [16, { px: 14, py: 74, sp: 0.75, ch: 0.2, lh: [60, -10], rh: [52, -14], hn: 0.45, rp: 1 }, 'io'],
          [20, { px: 15, py: 72, sp: 0.8, ch: 0.22, lh: [58, -24], rh: [50, -28], rp: 1 }, 'l'],
          [34, { px: 6, py: 80, sp: 0.4, lh: [40, -8], rh: [30, -10] }, 'io'],
          [46, null, 'io']
        ]
      },
      FIN: {
        type: 'anim', len: 120, nowpn: [0, 999], motion: [[0, 12, 16]],
        keys: [
          [0, null],
          [15, { px: 8, py: 80, sp: 0.3, lh: [50, 8], rh: [46, 4] }, 'o'],
          [40, { px: 0, py: 90, sp: -0.2, lh: [10, 60], rh: [0, 62], le: -1, re: -1, hn: -0.2 }, 'io'],
          [56, { px: 14, py: 70, sp: 0.8, ch: 0.2, lh: [60, -30], rh: [52, -34], hn: 0.5, rp: 1 }, 'i'],
          [90, { px: 12, py: 72, sp: 0.7, lh: [50, -30], rh: [44, -30] }, 'l'],
          [120, { px: 0, py: 88, sp: -0.05, tw: 0.4, hn: -0.25, lh: [22, 62], rh: [-8, 64], le: -1, re: 1 }, 'io']
        ]
      },
      FIN_VICTIM: {
        type: 'victim', len: 150,
        // render-only transform: [frame, dx (px, + = toward where the victim faces, i.e. toward the winner), dy (px up), rotation (rad, + = falls backward), scale, alpha]
        path: [[0, 0, 0, 0, 1, 1], [15, 8, 0, 0, 1, 1], [40, 52, 66, 1.5, 1, 1], [56, 2, 6, 1.62, 1, 1], [100, 0, 0, 1.57, 1, 1], [150, 0, 0, 1.57, 1, 1]],
        keys: [
          [0, { px: -4, py: 80, sp: 0.25, hn: 0.45, lh: [16, -30], rh: [4, -34] }],
          [20, { px: -4, py: 84, sp: 0.1, hn: 0.2, lh: [26, -10], rh: [20, -14] }, 'io'],
          [40, { px: 0, py: 88, sp: 0, hn: -0.3, lh: [-10, 30], rh: [-24, 24], le: -1, re: 1, lw: 1, rw: 1, lf: [20, 6], rf: [-20, 8] }, 'io'],
          [60, { px: 0, py: 88, sp: 0, hn: -0.4, lh: [-30, 4], rh: [-40, -4], lw: 1, rw: 1, lf: [24, 12], rf: [-14, 4] }, 'o'],
          [150, { px: 0, py: 88, sp: 0, hn: -0.5, lh: [-34, 0], rh: [-44, -6], lw: 1, rw: 1, lf: [26, 10], rf: [-12, 4] }, 'io']
        ]
      }
    }
  });
})();

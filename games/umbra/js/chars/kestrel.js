/* Kestrel: rooftop courier from above the neon alley. Twin reverse-grip tanto, fast strings, aerial crossups.
   Home arena: the alley. See CHARACTERS.md for the API. */
(function () {
  'use strict';
  var MMA = window.MMA || (window.MMA = {});
  if (!MMA.chars) return;   // engine not loaded

  var THROW = 'kestrel.BLADE_THROW', FIN = 'kestrel.FIN';
  var GRIP = Math.PI + 0.6;     // reverse grip: blade leaves the pinky side and angles out below the forearm

  // twin reverse-grip blades. w1 offsets the lead blade, w2 the rear blade (both in rad).
  function drawBlades(c, J, x, col) {
    var f = x.f || {}, mv = MMA.sim.MOVES[f.move], mf = (f.mq || 0) / 4, hideLead = false;
    if (mv && mv.n === THROW && mf >= 11) hideLead = true;
    var s = x.s, pj = s && s.pj;
    if (pj) for (var i = 0; i < pj.length; i++) if (pj[i].o === f.i) hideLead = true;
    var fill = c.fillStyle;
    ['L', 'R'].forEach(function (h) {
      if (h === 'L' && hideLead) return;
      var E = J['E' + h], F = J['F' + h];
      var a = Math.atan2(F[1] - E[1], F[0] - E[0]) + GRIP + (h === 'L' ? (J.p.w1 || 0) : (J.p.w2 || 0));
      c.save(); c.translate(F[0], F[1]); c.rotate(a);
      c.fillStyle = fill;
      c.fillRect(-7, -2.2, 10, 4.4);                         // grip + pommel poking out of the thumb side
      c.beginPath(); c.moveTo(3, -2.8); c.lineTo(26, -2.4); c.lineTo(32, 0.8); c.lineTo(25, 2.6); c.lineTo(3, 2.6); c.closePath(); c.fill();
      if (col) {   // thin neon edge on the black pass
        c.fillStyle = col.glove; c.beginPath(); c.moveTo(5, 2.6); c.lineTo(25, 2.6); c.lineTo(31, 1.2); c.lineTo(25, 1.4); c.lineTo(5, 1.4); c.closePath(); c.fill();
      }
      c.restore();
    });
  }
  // lead blade tip, for trail:'W' and the prop check
  function bladeTip(J) {
    var E = J.EL, F = J.FL, a = Math.atan2(F[1] - E[1], F[0] - E[0]) + GRIP + (J.p.w1 || 0);
    return [F[0] + Math.cos(a) * 32, F[1] + Math.sin(a) * 32];
  }

  MMA.chars.register({
    id: 'kestrel',
    name: 'Kestrel',
    style: 'Rooftop blade runner',
    homeArena: 'alley',
    color: '#2ee6c8',
    backstory: 'By day Kestrel runs sealed parcels across the rooftops above the neon alley, never once touching the street. One night a parcel ticked, and the client who paid for it was waiting below to collect whatever was left of her. She dropped off the gutter with the two short blades her mother used to gut fish in the alley markets, and the client stopped paying anyone. Now the signs stay lit over the alley because someone up there is still on her route.',
    weapon: { kind: 'twin', name: 'Twin tanto', hand: 'L', len: 30, w: 2.6, angle: GRIP, accent: true, draw: drawBlades, tip: bladeTip },
    hands: { style: 'mma', size: 0.92 },
    stats: { power: 96, speed: 116, reach: 98, stamina: 106, grapple: 86 },
    physics: { mass: 64, height: 96, accel: 8, walk: 48, balance: 940, stance: 22 },
    // light, bladed guard on the balls of the feet: both fists high by the face, blades lying down the forearms
    stance: { py: 84, sp: 0.12, ch: 0.05, hn: 0.2, tw: 0.24, hw: 0.22, lh: [27, 8], le: -1, rh: [13, 5], re: -1, lp: 0.12, rp: 0.5 },
    gait: { bob: 2.8, sway: 2, lean: 0.05 },
    trait: { name: 'Light Feet', desc: 'Walks 8% faster and attacks cost 8% less stamina, but she takes 4% more damage.', mods: { walk: 108, cost: 92, dmgTaken: 104 } },
    passive: {
      name: 'Slipstream', desc: 'Each consecutive clean hit adds 5% damage (up to +15%). From the third hit in a string she builds meter while it lasts.',
      mods: {}
    },
    hooks: {
      onHit: function (c) { if (c.combo > 0) { var n = c.combo > 3 ? 3 : c.combo; c.dmg = (c.dmg * (100 + 5 * n) / 100) | 0; } },
      onFrame: function (c) { if (c.combo >= 3) c.mtGain = 1; }
    },
    ai: { range: 92, style: 'rushdown', open: ['FLICK', 'SNAP_KICK'], antiAir: 'SKY_CUT', zoning: 'BLADE_THROW', note: 'Pressure with fast strings, throw the blade at range, Swallow Guard against heavy swings.' },
    body: {
      sc: 0.96, sh: 0.86, arm: 0.82, leg: 0.94, neck: 0.82, hips: 1.06, tail: 1, hair: 1.2,
      parts: [
        { // hood bunched at the back of the neck
          layer: 'body',
          draw: function (c, J, x) {
            var N = J.N, a = J.a2, ca = Math.cos(a), sa = Math.sin(a), sw = x.sway[0];
            c.save(); c.translate(N[0] - ca * 5 - sw * 0.6, N[1] + sa * 5 + 4); c.rotate(-a);
            c.beginPath(); c.ellipse(0, 0, 5.5, 3.8, 0.6, 0, Math.PI * 2); c.fill();
            c.restore();
          }
        },
        { // cropped jacket: open front flap and a back hem that lags her movement
          layer: 'body',
          draw: function (c, J, x) {
            var W = J.W, N = J.N, a1 = J.a1, a2 = J.a2, sw = x.sway[0], sy = x.sway[1];
            var n1 = [Math.cos(a1), -Math.sin(a1)], t1 = [Math.sin(a1), Math.cos(a1)];
            var n2 = [Math.cos(a2), -Math.sin(a2)], t2 = [Math.sin(a2), Math.cos(a2)];
            var p = x.add;
            var pts = [
              p(N, n2, 11, t2, -6), p(N, n2, 13, t2, -18), p(W, n1, 14, t1, 4), p(W, n1, 15.5, t1, -6),
              p(W, n1, 9, t1, -3), p(W, n1, -8, t1, -4),
              p(W, n1, -15 - sw * 3, t1, -8 + sy * 2 - Math.abs(sw)), p(W, n1, -11, t1, 4), p(N, n2, -10, t2, -16), p(N, n2, -8, t2, -2)
            ];
            x.spline(c, pts); c.fill();
          }
        },
        { // jacket sleeves pushed up to the elbow
          layer: 'front',
          draw: function (c, J, x) {
            x.limb(c, J.SL, J.EL, 8.4, 7.2, 1.2, 1.6, 0.5); c.fill(); x.circ(c, J.EL[0], J.EL[1], 6.4); c.fill();
            x.limb(c, J.SR, J.ER, 8.4, 7.2, 1.2, 1.6, 0.5); c.fill(); x.circ(c, J.ER[0], J.ER[1], 6.4); c.fill();
          }
        },
        { // courier satchel worn flush on the lead hip (no tail-like shape behind her)
          layer: 'front', accent: true,
          draw: function (c, J, x, col) {
            var P = J.P, a = J.a1, sw = x.sway[0];
            var bx = P[0] + Math.cos(a) * 3 + Math.sin(a) * -2, by = P[1] - Math.sin(a) * 3 - 3;
            c.save(); c.translate(bx, by); c.rotate(-a + sw * 0.04);
            if (col) c.fillStyle = '#000';
            c.beginPath(); c.moveTo(-8, 5); c.lineTo(9, 5); c.lineTo(10, -8); c.quadraticCurveTo(1, -12, -8, -8); c.closePath(); c.fill();
            if (col) { c.fillStyle = col.glove; c.fillRect(-7, 1.5, 15, 2.2); }
            c.restore();
          }
        }
      ]
    },

    normals: { P: 'FLICK', FP: 'CROSS_CUT', BP: 'HOOK_STAB', DP: 'GUT_STAB', UP: 'SKY_CUT', K: 'SNAP_KICK', FK: 'HOP_KICK', BK: 'CRESCENT', DK: 'SLIDE_KICK', UK: 'VAULT_KICK', G: 'GRAB', DG: 'SHOOT' },
    combos: [
      { name: 'Rooftop Run', input: 'P,P,K', moves: ['FLICK', 'CROSS_CUT', 'CRESCENT'], tip: 'Flick, cross cut, then the spinning heel. The heel is slow: only finish when the cut connects.' },
      { name: 'Signed For', input: 'P,D+P,U+P', moves: ['FLICK', 'GUT_STAB', 'SKY_CUT'], tip: 'High, low-body, then a rising X-cut that pops them up for a juggle.' }
    ],
    specials: [
      { name: 'Tanto Throw', input: 'D,F+P', move: 'BLADE_THROW', meter: 0, tip: 'Fast, flat projectile at head height. Duckable, and she fights one-bladed until it lands.' },
      { name: 'Kestrel Dive', input: 'D,B+K', move: 'BLADE_DIVE', meter: 0, tip: 'Somersault over them and drive both blades down from behind. Long and very punishable if read.' },
      { name: 'Courier Cut', input: 'B,F+P', move: 'DASH_SLASH', meter: 0, tip: 'Blurring dash that cuts the body and ends up behind them. Unsafe on block.' },
      { name: 'Swallow Guard', input: 'D,D+P', move: 'SWALLOW_GUARD', meter: 150, tip: 'Crossed-blade counter stance: catch a strike and spin-cut back. Loses to throws.' }
    ],
    super: { name: 'Neon Rush', move: 'NEON_RUSH', meter: 1000, tip: 'Grab + Kick with a full meter: five-cut running flurry that ends in a rising X.' },
    finisher: { name: 'Last Delivery', input: 'F,B,F,D+P', move: 'FIN', victim: 'FIN_VICTIM', tip: 'After a standing KO: rising X-cut, then she turns her back before they fall.' },

    moves: {
      // ---------------- normals ----------------
      FLICK: {   // lead-hand backhand cut, fast poke
        s: 5, a: 2, r: 10, dmg: 38, z: 0, reach: 100, step: 8, cost: 22, hv: 0, kb: 1, wpn: 1, trail: 'W',
        keys: [
          [0, null],
          [2, { px: -1, py: 85, tw: 0.38, hw: 0.25, lh: [18, 12], le: 1, lu: 0.85, w1: 0.4, lp: 0 }, 'io'],
          [5, { px: 5, py: 84, sp: 0.24, ch: 0.08, tw: -0.35, hw: -0.1, lh: [50, 9], le: 1, w1: 0.75, lp: 0.3, rp: 0.5, hn: 0.24 }, 'o'],
          [7, { px: 6, py: 84, sp: 0.26, ch: 0.08, tw: -0.45, hw: -0.15, lh: [50, 2], le: 1, w1: 0.63, lp: 0.3, rp: 0.5, hn: 0.24 }, 'l'],
          [12, { px: 2, py: 85, sp: 0.18, tw: 0.05, lh: [32, 6], w1: 0.81 }, 'io'],
          [17, null, 'io']
        ]
      },
      CROSS_CUT: {   // rear-hand horizontal slash driven by the hips
        s: 8, a: 3, r: 15, dmg: 66, z: 0, reach: 106, cost: 40, step: 10, hv: 1, kb: 2, chip: 6, wpn: 1, trail: 'FR',
        keys: [
          [0, null],
          [4, { px: -3, py: 84, sp: 0.1, tw: -0.05, hw: 0.0, rh: [-4, 16], re: 1, lh: [24, 10], w2: 0.3, rp: 0.2, hn: 0.22 }, 'io'],
          [8, { px: 7, py: 82, sp: 0.32, ch: 0.1, tw: 1.0, hw: 0.85, rh: [56, 8], re: 1, lh: [10, 8], rp: 1, w2: 0.72, hn: 0.26 }, 'o'],
          [11, { px: 8, py: 82, sp: 0.34, ch: 0.1, tw: 1.15, hw: 0.95, rh: [50, -4], re: 1, lh: [10, 8], rp: 1, w2: 0.6, hn: 0.26 }, 'l'],
          [18, { px: 4, py: 85, sp: 0.22, tw: 0.5, rh: [24, 4], rp: 0.6 }, 'io'],
          [26, null, 'io']
        ]
      },
      HOOK_STAB: {   // rises onto the toes, then hammers the lead blade down into the collarbone
        s: 12, a: 3, r: 18, dmg: 84, z: 0, reach: 94, cost: 50, step: 10, hv: 1, kb: 3, chip: 8, wpn: 1, trail: 'W',
        keys: [
          [0, null],
          [7, { px: -4, py: 89, sp: -0.02, ch: -0.06, tw: 0.45, hw: 0.25, lh: [8, 42], le: -1, rh: [16, 8], hn: 0.05, lp: 0.4, rp: 0.3 }, 'io'],
          [12, { px: 9, py: 80, sp: 0.45, ch: 0.12, tw: -0.4, hw: -0.3, lh: [46, 4], le: -1, rh: [10, 2], hn: 0.36, lp: 0.1, rp: 0.9 }, 'i'],
          [15, { px: 10, py: 79, sp: 0.48, ch: 0.12, tw: -0.45, hw: -0.32, lh: [44, -4], le: -1, rh: [10, 2], hn: 0.38, rp: 0.9 }, 'l'],
          [24, { px: 4, py: 84, sp: 0.25, tw: 0, lh: [30, 6], rp: 0.5 }, 'io'],
          [33, null, 'io']
        ]
      },
      GUT_STAB: {   // dips the level and hooks the rear blade into the ribs
        s: 7, a: 3, r: 13, dmg: 58, z: 1, reach: 92, cost: 38, step: 10, sd: 70, hv: 1, kb: 2, wpn: 1, trail: 'FR',
        keys: [
          [0, null],
          [4, { px: -2, py: 80, sp: 0.26, tw: -0.12, hw: -0.05, rh: [4, -8], re: 1, lh: [22, 10], hn: 0.3 }, 'io'],
          [7, { px: 6, py: 76, sp: 0.42, ch: 0.1, tw: 0.9, hw: 0.8, rh: [44, -34], re: 1, lh: [14, 10], rp: 1, w2: 0.5, hn: 0.34 }, 'o'],
          [10, { px: 7, py: 76, sp: 0.43, ch: 0.1, tw: 0.95, hw: 0.82, rh: [42, -36], re: 1, lh: [14, 10], rp: 1, w2: 0.6, hn: 0.34 }, 'l'],
          [16, { px: 2, py: 82, sp: 0.24, tw: 0.4, rh: [20, 0], rp: 0.6 }, 'io'],
          [23, null, 'io']
        ]
      },
      SKY_CUT: {   // crouch, then a rising X-cut with both blades: anti-air and juggle starter
        s: 9, a: 4, r: 20, dmg: 80, z: 0, reach: 84, cost: 48, step: 6, up: 1, aa: 1, launch: 60, hv: 1, kb: 2, wpn: 1, trail: 'W',
        keys: [
          [0, null],
          [4, { px: -2, py: 74, sp: 0.36, ch: 0.1, tw: 0.1, lh: [20, -16], rh: [10, -20], le: 1, re: 1, hn: 0.32, rp: 0.5 }, 'io'],
          [9, { px: 5, py: 92, sp: -0.1, ch: -0.1, tw: -0.2, lh: [34, 44], rh: [28, 40], le: 1, re: 1, hn: -0.22, lp: 0.6, rp: 1, w1: 0.6, w2: 0.6 }, 'o'],
          [13, { px: 5, py: 92, sp: -0.12, ch: -0.1, tw: -0.22, lh: [30, 50], rh: [24, 46], le: 1, re: 1, hn: -0.25, lp: 0.6, rp: 1, w1: 0.7, w2: 0.7 }, 'l'],
          [22, { px: 2, py: 86, sp: 0.1, lh: [28, 16], rh: [16, 12], rp: 0.5 }, 'io'],
          [33, null, 'io']
        ]
      },
      SNAP_KICK: {   // quick lead-leg oblique kick to the knee
        s: 7, a: 3, r: 10, dmg: 44, z: 2, reach: 104, cost: 32, step: 4, leg: 110, hv: 0, kb: 1, trail: 'AL', pl: 2,
        keys: [
          [0, null],
          [3, { px: -3, py: 87, sp: 0.06, lw: 1, lf: [22, 26], lh: [24, 11], rh: [12, 7], rp: 0.3 }, 'io'],
          [7, { px: -5, py: 86, sp: -0.1, hw: 0.45, lw: 1, lf: [68, 24], lt: 0.5, lh: [20, 13], rh: [10, 8], rp: 0.4 }, 'o'],
          [10, { px: -5, py: 86, sp: -0.1, hw: 0.45, lw: 1, lf: [69, 21], lt: 0.5, lh: [20, 13], rh: [10, 8], rp: 0.4 }, 'l'],
          [15, { px: -1, py: 86, lw: 1, lf: [34, 16] }, 'io'],
          [20, null, 'io']
        ]
      },
      HOP_KICK: {   // skip step into a lead side kick to the body
        s: 12, a: 3, r: 16, dmg: 74, z: 1, reach: 118, cost: 50, step: 16, sd: 80, hv: 1, force: 100, trail: 'AL', pl: 2,
        keys: [
          [0, null],
          [5, { px: -2, py: 90, sp: -0.05, hw: 0.5, rw: 1, rf: [-12, 8], lw: 1, lf: [14, 40], lh: [22, 14], rh: [10, 10], rp: 0.4, hn: 0.22 }, 'io'],
          [12, { px: -8, py: 88, sp: -0.36, ch: -0.1, tw: 0.4, hw: 0.7, lw: 1, lf: [84, 92], lt: 0.1, rw: 1, rf: [-14, 7], rp: 0.6, lh: [14, 20], rh: [-2, 14], hn: 0.34 }, 'o'],
          [15, { px: -8, py: 88, sp: -0.38, ch: -0.1, tw: 0.42, hw: 0.72, lw: 1, lf: [86, 90], lt: 0.1, rw: 1, rf: [-14, 7], rp: 0.6, lh: [14, 20], rh: [-2, 14], hn: 0.34 }, 'l'],
          [22, { px: -3, py: 87, sp: -0.05, hw: 0.4, lw: 1, lf: [38, 34], rw: 1, rf: [-24, 7] }, 'io'],
          [31, null, 'io']
        ]
      },
      CRESCENT: {   // turns her back, then whips a spinning heel through head height
        s: 15, a: 3, r: 22, dmg: 125, z: 0, reach: 116, cost: 85, step: 6, hv: 2, kb: 4, trail: 'AR', pl: 2,
        keys: [
          [0, null],
          [6, { px: 2, py: 84, sp: 0.12, tw: -0.7, hw: -0.8, lh: [18, 4], rh: [4, 2], hn: 0.3, lp: 0.8, rp: 0.1 }, 'io'],
          [11, { px: -2, py: 86, sp: -0.25, tw: -0.75, hw: -0.9, rw: 1, rf: [6, 64], lp: 1, lh: [16, 2], rh: [-16, 6], hn: 0.12 }, 'i'],
          [15, { px: -8, py: 88, sp: -0.45, ch: -0.12, tw: -0.7, hw: -1.0, rw: 1, rf: [60, 150], rt: 0.5, lp: 1, lh: [18, -8], rh: [-30, -6], hn: 0.05 }, 'o'],
          [18, { px: -8, py: 88, sp: -0.42, ch: -0.12, tw: -0.75, hw: -1.05, rw: 1, rf: [48, 150], rt: 0.5, lp: 1, lh: [18, -10], rh: [-30, -8], hn: 0.05 }, 'l'],
          [27, { px: -2, py: 85, sp: -0.05, tw: -0.5, hw: -0.4, rw: 1, rf: [4, 36], lp: 0.4 }, 'io'],
          [40, null, 'io']
        ]
      },
      SLIDE_KICK: {   // baseball slide under high strikes, lead heel to the shin
        s: 9, a: 5, r: 18, dmg: 55, z: 2, reach: 104, cost: 45, leg: 120, hv: 1, kb: 2, trail: 'AL', pl: 0,
        motion: [[4, 14, 72]],
        keys: [
          [0, null],
          [4, { px: -2, py: 74, sp: 0.32, lh: [20, 0], rh: [8, -4], hn: 0.3, rp: 0.6 }, 'io'],
          [9, { px: 0, py: 44, sp: -0.5, ch: -0.1, lw: 1, lf: [80, 8], lt: 0.8, rw: 1, rf: [8, 8], rk: 1, lh: [22, 8], rh: [-30, -48], hn: 0.42 }, 'o'],
          [14, { px: 0, py: 44, sp: -0.5, ch: -0.1, lw: 1, lf: [80, 8], lt: 0.8, rw: 1, rf: [8, 8], rk: 1, lh: [22, 8], rh: [-30, -48], hn: 0.42 }, 'l'],
          [22, { px: 0, py: 70, sp: 0.25, lw: 1, lf: [40, 7], rw: 1, rf: [-20, 7], lh: [24, 6], hn: 0.3 }, 'io'],
          [32, null, 'io']
        ]
      },
      VAULT_KICK: {   // springing axe kick: chamber high in the air, heel drops on the head
        s: 17, a: 4, r: 13, dmg: 80, z: 0, reach: 96, cost: 50, hv: 1, kb: 3, trail: 'AL', pl: 0,
        jump: [6, 96, 36],
        keys: [
          [0, null],
          [5, { px: -2, py: 72, sp: 0.36, lh: [22, -6], rh: [6, -10], hn: 0.3, lp: 0.4, rp: 0.6 }, 'io'],
          [8, { px: 2, py: 96, sp: 0.1, lw: 1, rw: 1, lf: [16, 34], rf: [-16, 22], lt: 0.6, rt: 0.6, lh: [26, 22], rh: [10, 18] }, 'o'],
          [14, { px: 0, py: 98, sp: -0.28, ch: -0.06, lw: 1, rw: 1, lf: [42, 172], lt: 0.4, rf: [-18, 44], lh: [30, 26], rh: [-12, 28], hn: 0.25 }, 'io'],
          [17, { px: 4, py: 96, sp: 0.32, lw: 1, rw: 1, lf: [68, 104], lt: 0.6, rf: [-16, 44], lh: [24, 4], rh: [-6, 12], hn: 0.35 }, 'i'],
          [21, { px: 4, py: 95, sp: 0.36, lw: 1, rw: 1, lf: [62, 84], lt: 0.6, rf: [-16, 42], lh: [24, 2], rh: [-6, 10], hn: 0.35 }, 'l'],
          [28, { px: 2, py: 90, sp: 0.2, lw: 1, rw: 1, lf: [32, 32], rf: [-22, 28] }, 'io'],
          [34, { px: 0, py: 80, sp: 0.26, lw: 1, rw: 1, lf: [25, 7], rf: [-27, 7], hn: 0.25 }, 'io']
        ]
      },

      // ---------------- specials ----------------
      BLADE_THROW: {   // cross-body load, sidearm release of the lead tanto
        s: 11, a: 1, r: 20, cost: 35,
        proj: { at: 11, x: 30, y: 112, vx: 150, life: 60, w: 10, dmg: 60, z: 0, hv: 1, kb: 2, wpn: 1, kind: 'blade' },
        keys: [
          [0, null],
          [6, { px: -4, py: 84, sp: 0.04, tw: 0.75, hw: 0.45, lh: [-6, 14], le: 1, lu: 0.85, w1: 0.5, rh: [16, 8], hn: 0.26, lp: 0.2, rp: 0.2 }, 'io'],
          [11, { px: 6, py: 83, sp: 0.3, ch: 0.08, tw: -0.6, hw: -0.4, lh: [54, 10], le: -1, rh: [12, 4], lp: 0.8, rp: 0.6, hn: 0.3 }, 'o'],
          [16, { px: 7, py: 83, sp: 0.32, ch: 0.08, tw: -0.7, hw: -0.45, lh: [50, 0], le: -1, rh: [12, 4], lp: 0.8, rp: 0.6, hn: 0.3 }, 'l'],
          [24, { px: 3, py: 85, sp: 0.2, tw: -0.1, lh: [30, 6] }, 'io'],
          [32, null, 'io']
        ]
      },
      BLADE_DIVE: {   // springs into a front somersault, re-appears over their back and drives both blades down
        hits: [[20, 5]], r: 14, dmg: 95, z: 0, reach: 84, cost: 60, hv: 2, kb: 3, wpn: 1, trail: 'W', pl: 0,
        jump: [5, 112, 40], tele: 14, td: 44, vanish: [13, 15],
        keys: [
          [0, null],
          [5, { px: -3, py: 70, sp: 0.42, ch: 0.1, lh: [20, -8], rh: [6, -14], hn: 0.32, lp: 0.5, rp: 0.7 }, 'io'],
          [8, { px: 0, py: 96, sp: 0.2, lw: 1, rw: 1, lf: [14, 30], rf: [-12, 26], lt: 0.7, rt: 0.7, lh: [30, 30], rh: [20, 28], hn: 0.1 }, 'o'],
          [13, { px: 0, py: 110, sp: 0.5, ch: 0.2, rot: -3.0, lw: 1, rw: 1, lf: [26, 64], rf: [14, 60], lh: [24, -10], rh: [16, -14], le: 1, re: 1, hn: 0.5 }, 'l'],
          [14, { px: 0, py: 110, sp: 0.5, ch: 0.2, rot: 3.2, lw: 1, rw: 1, lf: [26, 64], rf: [14, 60], lh: [24, -10], rh: [16, -14], le: 1, re: 1, hn: 0.5 }, 'l'],
          [18, { px: 0, py: 100, sp: 0.15, rot: 0.6, lw: 1, rw: 1, lf: [24, 46], rf: [-10, 40], lh: [26, 40], rh: [18, 38], le: -1, re: -1, w1: 0.1, w2: 0.1, hn: 0.2 }, 'o'],
          [21, { px: 4, py: 94, sp: 0.45, ch: 0.12, rot: 0, lw: 1, rw: 1, lf: [26, 40], rf: [-14, 30], lh: [40, -16], rh: [32, -20], le: -1, re: -1, hn: 0.4 }, 'i'],
          [25, { px: 4, py: 92, sp: 0.48, ch: 0.12, lw: 1, rw: 1, lf: [26, 34], rf: [-16, 26], lh: [40, -24], rh: [32, -26], le: -1, re: -1, hn: 0.4 }, 'l'],
          [32, { px: 0, py: 70, sp: 0.5, lw: 1, rw: 1, lf: [28, 7], rf: [-26, 7], lh: [36, -30], rh: [24, -34], hn: 0.35 }, 'o'],
          [39, { px: 0, py: 80, sp: 0.3, lw: 1, rw: 1, lf: [25, 7], rf: [-27, 7], lh: [26, 2], rh: [14, 0] }, 'io']
        ]
      },
      DASH_SLASH: {   // blurring dash, body cut on the way through, reappears behind them
        s: 9, a: 3, r: 20, dmg: 76, z: 1, reach: 96, cost: 50, hv: 1, kb: 2, sd: 30, wpn: 1, trail: 'W',
        motion: [[3, 12, 110]], tele: 13, td: 60, vanish: [12, 15],
        keys: [
          [0, null],
          [3, { px: -2, py: 78, sp: 0.46, ch: 0.1, tw: 0.6, hw: 0.4, lh: [4, 6], le: 1, rh: [2, -6], hn: 0.36, lp: 0.3, rp: 0.8 }, 'io'],
          [9, { px: 8, py: 76, sp: 0.56, ch: 0.1, tw: -0.7, hw: -0.4, lh: [56, -10], le: 1, w1: 0.72, rh: [-18, -10], lp: 0.6, rp: 1, hn: 0.4 }, 'o'],
          [12, { px: 10, py: 74, sp: 0.6, ch: 0.1, tw: -0.9, hw: -0.5, lh: [50, -18], le: 1, w1: 0.6, rh: [-24, -12], lp: 0.6, rp: 1, hn: 0.4 }, 'l'],
          [15, { px: -2, py: 70, sp: 0.42, tw: -0.8, hw: -0.4, lh: [44, -12], le: 1, w1: 0.66, rh: [-20, -6], rp: 0.6, hn: 0.3 }, 'io'],
          [24, { px: 0, py: 80, sp: 0.25, tw: -0.2, lh: [30, 4], rp: 0.4 }, 'io'],
          [32, null, 'io']
        ]
      },
      SWALLOW_GUARD: {   // crossed blades, weight on the back leg
        type: 'stance', len: 34, cost: 20, counter: { w: [3, 24], riposte: 'SWALLOW_CUT' },
        keys: [
          [0, null],
          [4, { px: -6, py: 80, sp: 0.0, ch: -0.04, tw: 0.05, hw: 0.1, lh: [22, 16], rh: [22, 4], le: 1, re: -1, w1: 0.4, w2: 0.78, hn: 0.3, lp: 0.6, rp: 0.1 }, 'o'],
          [24, { px: -7, py: 79, sp: 0.02, ch: -0.04, tw: 0.05, hw: 0.1, lh: [21, 17], rh: [21, 5], le: 1, re: -1, w1: 0.45, w2: 0.77, hn: 0.32, lp: 0.6, rp: 0.1 }, 'l'],
          [34, null, 'io']
        ]
      },
      SWALLOW_CUT: {   // riposte: unwinds the crossed blades in a spinning double cut
        s: 4, a: 3, r: 16, dmg: 100, z: 0, reach: 100, cost: 0, hv: 2, kb: 3, wpn: 1, trail: 'W',
        keys: [
          [0, null],
          [2, { px: -3, py: 80, sp: 0.1, tw: 0.8, hw: 0.6, lh: [2, 12], rh: [-8, 8], le: 1, re: 1, hn: 0.3 }, 'io'],
          [5, { px: 10, py: 78, sp: 0.42, ch: 0.1, tw: -0.8, hw: -0.6, lh: [54, 10], le: 1, rh: [30, -10], re: 1, w1: 0.66, w2: 0.75, lp: 0.8, rp: 1, hn: 0.32 }, 'o'],
          [7, { px: 11, py: 78, sp: 0.44, ch: 0.1, tw: -0.95, hw: -0.7, lh: [50, 2], le: 1, rh: [32, -14], re: 1, w1: 0.57, w2: 0.69, lp: 0.8, rp: 1, hn: 0.32 }, 'l'],
          [15, { px: 4, py: 84, sp: 0.2, tw: -0.2, lh: [34, 8], rh: [16, 4], rp: 0.5 }, 'io'],
          [23, null, 'io']
        ]
      },

      // ---------------- super ----------------
      NEON_RUSH: {
        hits: [[10, 2], [15, 2], [20, 2], [25, 2], [31, 4]], r: 22, dmg: 50, z: 0, reach: 100, cost: 0, hv: 1, kb: 1, sd: 30, wpn: 1, trail: 'W',
        motion: [[4, 30, 56]], inv: [0, 10],
        keys: [
          [0, null],
          [6, { px: -6, py: 76, sp: 0.42, ch: 0.1, tw: 0.5, lh: [6, 10], rh: [0, 6], le: 1, re: 1, hn: 0.36, rp: 0.8 }, 'io'],
          [10, { px: 8, py: 78, sp: 0.5, tw: -0.7, hw: -0.4, lh: [54, 4], le: 1, rh: [0, -4], w1: 0.72, lp: 0.6, rp: 1, hn: 0.35 }, 'o'],
          [13, { px: 6, py: 80, sp: 0.45, tw: 0.3, lh: [20, 8], rh: [10, 6], hn: 0.3 }, 'io'],
          [15, { px: 8, py: 78, sp: 0.5, tw: 1.0, hw: 0.8, rh: [54, 0], re: 1, lh: [6, 6], w2: 0.72, rp: 1, hn: 0.35 }, 'o'],
          [18, { px: 6, py: 80, sp: 0.4, tw: 0.0, lh: [16, 14], rh: [8, 10], hn: 0.3 }, 'io'],
          [20, { px: 8, py: 76, sp: 0.55, tw: -0.8, hw: -0.5, lh: [50, -20], le: 1, rh: [-6, 0], w1: 0.66, lp: 0.6, rp: 1, hn: 0.38 }, 'o'],
          [23, { px: 6, py: 80, sp: 0.4, tw: 0.2, lh: [20, 10], rh: [10, 8], hn: 0.3 }, 'io'],
          [25, { px: 8, py: 78, sp: 0.5, tw: 1.1, hw: 0.9, rh: [52, 20], re: 1, lh: [4, 4], w2: 0.75, rp: 1, hn: 0.3 }, 'o'],
          [29, { px: -2, py: 72, sp: 0.45, tw: 0.0, lh: [22, -18], rh: [12, -22], le: 1, re: 1, hn: 0.35, rp: 0.6 }, 'io'],
          [31, { px: 6, py: 94, sp: -0.15, ch: -0.08, lh: [34, 46], rh: [26, 42], le: 1, re: 1, w1: 0.6, w2: 0.6, lp: 0.6, rp: 1, hn: -0.25 }, 'o'],
          [35, { px: 6, py: 94, sp: -0.16, ch: -0.08, lh: [30, 52], rh: [22, 48], le: 1, re: 1, w1: 0.7, w2: 0.7, lp: 0.6, rp: 1, hn: -0.28 }, 'l'],
          [47, { px: 2, py: 86, sp: 0.1, lh: [28, 14], rh: [16, 10], rp: 0.5 }, 'io'],
          [57, null, 'io']
        ]
      },

      // ---------------- Eclipse finisher ----------------
      FIN: {
        type: 'anim', len: 130, motion: [[0, 12, 24]],
        keys: [
          [0, null],
          [12, { px: 2, py: 80, sp: 0.25, tw: 0.3, lh: [24, 10], rh: [14, 8], hn: 0.3 }, 'io'],
          [26, { px: -4, py: 66, sp: 0.55, ch: 0.12, tw: 0.5, hw: 0.3, lh: [12, -22], rh: [0, -28], le: 1, re: 1, hn: 0.4, lp: 0.3, rp: 0.8 }, 'io'],
          [32, { px: 8, py: 96, sp: -0.12, ch: -0.08, tw: -0.3, lh: [38, 50], rh: [30, 46], le: 1, re: 1, w1: 0.8, w2: 0.8, hn: -0.3, lp: 1, rp: 1 }, 'o'],
          [46, { px: 8, py: 95, sp: -0.14, ch: -0.08, tw: -0.32, lh: [36, 54], rh: [28, 50], le: 1, re: 1, w1: 0.8, w2: 0.8, hn: -0.32, lp: 1, rp: 1 }, 'l'],
          [62, { px: 0, py: 84, sp: 0.05, tw: -0.8, hw: -0.6, lh: [12, -34], rh: [-30, -36], le: -1, re: -1, w1: 0.78, w2: 0.78, hn: 0.1, lp: 0.2, rp: 0.2 }, 'io'],
          [84, { px: -2, py: 88, sp: 0.02, ch: 0.0, tw: -0.6, hw: -0.5, lh: [16, -44], rh: [-8, -44], le: -1, re: -1, w1: 0.6, w2: 0.6, hn: 0.3, lp: 0, rp: 0.1 }, 'io'],
          [130, { px: -2, py: 88, sp: 0.02, ch: 0.0, tw: -0.6, hw: -0.5, lh: [16, -45], rh: [-8, -45], le: -1, re: -1, w1: 0.6, w2: 0.6, hn: 0.34, lp: 0, rp: 0.1 }, 'l']
        ]
      },
      FIN_VICTIM: {
        type: 'victim', len: 150,
        path: [[0, 0, 0, 0, 1, 1], [32, -6, 0, 0.1, 1, 1], [80, -6, 0, 0.08, 1, 1], [100, -2, 0, -0.1, 1, 1], [128, 14, 0, -1.45, 1, 1], [150, 14, 0, -1.5, 1, 1]],
        keys: [
          [0, { px: -4, py: 82, sp: 0.25, hn: 0.45, lh: [16, -30], rh: [4, -34] }],
          [32, { px: -4, py: 84, sp: 0.2, hn: 0.4, lh: [16, -30], rh: [4, -34] }, 'io'],
          [36, { px: -6, py: 86, sp: -0.25, ch: -0.1, hn: -0.4, lh: [26, 20], rh: [-6, 24], le: 1, re: 1 }, 'o'],
          [80, { px: -6, py: 86, sp: -0.2, ch: -0.1, hn: -0.3, lh: [20, 6], rh: [-2, 4], le: 1, re: 1 }, 'l'],
          [100, { px: 0, py: 60, sp: 0.5, hn: 0.5, lh: [16, -40], rh: [6, -44], lw: 1, rw: 1, lf: [26, 8], rf: [-24, 8] }, 'io'],
          [128, { px: 0, py: 62, sp: 0.7, hn: 0.6, lh: [30, -20], rh: [20, -26], lw: 1, rw: 1, lf: [24, 8], rf: [-26, 8] }, 'io'],
          [150, { px: 0, py: 62, sp: 0.7, hn: 0.6, lh: [30, -20], rh: [20, -26], lw: 1, rw: 1, lf: [24, 8], rf: [-26, 8] }, 'l']
        ]
      }
    }
  });
})();

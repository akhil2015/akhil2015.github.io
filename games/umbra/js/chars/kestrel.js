/* Kestrel: rooftop courier from above the neon alley. Twin tanto in a mixed grip (lead forward, rear reverse), fast strings, aerial crossups.
   Home arena: the alley. See CHARACTERS.md for the API. */
(function () {
  'use strict';
  var MMA = window.MMA || (window.MMA = {});
  if (!MMA.chars) return;   // engine not loaded

  var THROW = 'kestrel.BLADE_THROW', FIN = 'kestrel.FIN';
  var GRIP = Math.PI + 0.15;    // rear hand, reverse grip: blade leaves the pinky side and lies back along the forearm, edge out
  var GRIP_F = -0.3;            // lead hand, forward grip: blade leaves the thumb side, point up and toward the opponent

  var BL = 46;                  // blade length (tip to grip), px
  var JG = 9;                   // joined double blade: half-grip length from the centre to each guard
  function joinC(J) { return [(J.FL[0] + J.FR[0]) / 2, (J.FL[1] + J.FR[1]) / 2]; }   // both fists hold the joined grip
  function bladeAng(J, h) {
    var E = J['E' + h], F = J['F' + h];
    return Math.atan2(F[1] - E[1], F[0] - E[0]) + (h === 'L' ? GRIP_F : GRIP) + (h === 'L' ? (J.p.w1 || 0) : (J.p.w2 || 0));
  }
  // twin tanto, mixed grip: lead forward (thrusts), rear reverse (slashes). w1 turns the lead blade, w2 the rear blade (rad).
  function drawBlades(c, J, x, col) {
    var f = x.f || {}, mv = MMA.sim.MOVES[f.move], mf = (f.mq || 0) / 4, hideLead = false;
    if (mv && mv.n === THROW && mf >= 11) hideLead = true;
    var s = x.s, pj = s && s.pj;
    if (pj) for (var i = 0; i < pj.length; i++) if (pj[i].o === f.i) hideLead = true;
    var fill = c.fillStyle;
    if ((J.p.w3 || 0) >= 0.5) {   // joined: both tanto locked pommel to pommel, one double blade spun from the hands
      var C = joinC(J);
      c.save(); c.translate(C[0], C[1]); c.rotate(J.p.w2 || 0);
      [0, Math.PI].forEach(function (r) {
        c.save(); c.rotate(r);
        c.fillStyle = fill;
        c.fillRect(0, -2.6, JG, 5.2);                                 // half of the joined grip
        c.fillRect(JG - 1, -4.6, 2.8, 9.2);                           // guard
        c.beginPath(); c.moveTo(JG + 2, -3.6); c.lineTo(JG + BL - 12, -3.8); c.lineTo(JG + BL, 0.2); c.lineTo(JG + BL - 9, 3.4); c.lineTo(JG + 2, 3.4); c.closePath(); c.fill();
        if (col) {
          c.fillStyle = col.glove;
          c.beginPath(); c.moveTo(JG + 3, 3.4); c.lineTo(JG + BL - 9, 3.4); c.lineTo(JG + BL - 0.5, 0.4); c.lineTo(JG + BL - 10, 1.4); c.lineTo(JG + 3, 1.4); c.closePath(); c.fill();
          c.fillStyle = 'rgba(255,255,255,0.55)'; c.fillRect(JG + 5, 2.6, BL - 20, 0.8);
        }
        c.restore();
      });
      if (col) { c.fillStyle = col.glove; c.fillRect(-1.2, -3.2, 2.4, 6.4); }   // neon locking collar at the join
      c.restore();
      return;
    }
    ['L', 'R'].forEach(function (h) {
      if (h === 'L' && hideLead) return;
      var F = J['F' + h];
      c.save(); c.translate(F[0], F[1]); c.rotate(bladeAng(J, h));
      c.fillStyle = fill;
      c.fillRect(-9, -2.5, 12, 5);                                  // wrapped grip, pommel out of the thumb side
      c.fillRect(2.5, -4.4, 2.6, 8.8);                              // small guard
      c.beginPath(); c.moveTo(5, -3.6); c.lineTo(BL - 12, -3.8); c.lineTo(BL, 0.2); c.lineTo(BL - 9, 3.4); c.lineTo(5, 3.4); c.closePath(); c.fill();
      if (col) {   // bright neon cutting edge on the black pass
        c.fillStyle = col.glove;
        c.beginPath(); c.moveTo(6, 3.4); c.lineTo(BL - 9, 3.4); c.lineTo(BL - 0.5, 0.4); c.lineTo(BL - 10, 1.4); c.lineTo(6, 1.4); c.closePath(); c.fill();
        c.fillStyle = 'rgba(255,255,255,0.55)'; c.fillRect(8, 2.6, BL - 20, 0.8);
      }
      c.restore();
    });
  }
  // weapon tip for trail:'W' and the prop check: whichever blade reaches further forward (the cutting one)
  function bladeTip(J) {
    if ((J.p.w3 || 0) >= 0.5) {   // joined double blade: follow one end so the trail draws the full spin circle
      var C = joinC(J), a = J.p.w2 || 0;
      return [C[0] + Math.cos(a) * (JG + BL), C[1] + Math.sin(a) * (JG + BL)];
    }
    var best = null;
    ['L', 'R'].forEach(function (h) {
      var F = J['F' + h], a = bladeAng(J, h), t = [F[0] + Math.cos(a) * BL, F[1] + Math.sin(a) * BL];
      if (!best || t[0] > best[0]) best = t;
    });
    return best;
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
    stats: { power: 98, speed: 116, reach: 98, stamina: 106, grapple: 86 },
    physics: { mass: 64, height: 96, accel: 8, walk: 48, balance: 940, stance: 26 },
    // light, bladed guard on the balls of the feet: both fists high by the face, blades lying down the forearms
    stance: { py: 84, sp: 0.12, ch: 0.05, hn: 0.2, tw: 0.24, hw: 0.22, lh: [36, -2], le: -1, rh: [14, 6], re: -1, lp: 0, rp: 0.15 },
    gait: { bob: 2.8, sway: 1.5, lean: 0.03 },
    trait: { name: 'Light Feet', desc: 'Walks 8% faster and attacks cost 8% less stamina, but she takes 4% more damage.', mods: { walk: 108, cost: 92, dmgTaken: 104 } },
    passive: {
      name: 'Slipstream', desc: 'Each consecutive clean hit adds 5% damage (up to +15%). From the third hit in a string she builds meter while it lasts.',
      mods: {}
    },
    hooks: {
      onHit: function (c) { if (c.combo > 0) { var n = c.combo > 3 ? 3 : c.combo; c.dmg = (c.dmg * (100 + 5 * n) / 100) | 0; } },
      onFrame: function (c) { if (c.combo >= 3) c.mtGain = 1; }
    },
    gnp: 'GNP_STAB', clinch: { P: 'CLINCH_STAB', K: 'CLINCH_KNEE' },
    ai: { range: 92, style: 'rushdown', open: ['FLICK', 'SNAP_KICK'], poke: ['FLICK', 'CROSS_CUT'], close: 'GUT_STAB', punish: 'CROSS_CUT', approach: 'HOP_KICK', antiAir: 'SKY_CUT', zoning: 'BLADE_THROW', note: 'Pressure with fast strings, throw the blade at range, Swallow Guard against heavy swings.' },
    body: {
      sc: 1.0, sh: 0.86, arm: 0.82, leg: 0.94, neck: 0.82, hips: 1.06, tail: 1, hair: 1.2,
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
    finisher: { name: 'Last Delivery', input: 'P+K', move: 'FIN', victim: 'FIN_VICTIM', tip: 'P+K after a standing KO: rising X-cut, then she turns her back before they fall.' },

    moves: {
      // ---------------- normals ----------------
      FLICK: {   // lead blade: chamber over the rear shoulder, then a fast forward-grip cut through head height
        s: 5, a: 2, r: 10, dmg: 38, z: 0, reach: 100, step: 8, cost: 22, hv: 0, kb: 1, wpn: 1, trail: 'W', hands: 'grip', pl: 2,
        keys: [
          [0, null],
          [2, { px: -2, py: 85, sp: 0.1, tw: 0.55, hw: 0.3, lh: [-2, 16], lu: 0.85, hn: 0.24, bA: 150, w1: 0.59 }, 'io'],
          [5, { px: 6, py: 84, sp: 0.26, ch: 0.08, tw: -0.4, hw: -0.15, lh: [52, 14], lp: 0.15, rp: 0.15, hn: 0.24, bA: -2, w1: -0.81 }, 'io'],
          [7, { px: 7, py: 84, sp: 0.3, ch: 0.08, tw: -0.6, hw: -0.22, lh: [46, -8], lp: 0.15, rp: 0.15, hn: 0.26, bA: -55, w1: -1.58 }, 'l'],
          [12, { px: 2, py: 85, sp: 0.16, tw: -0.1, lh: [30, 0], bA: -75, w1: -2.28 }, 'io'],
          [17, null, 'io']
        ]
      },
      CROSS_CUT: {   // rear reverse blade: loads high behind the head, lead blade tucked low at the hip, diagonal cut down through the target, hips driving
        s: 8, a: 3, r: 15, dmg: 66, z: 0, reach: 106, cost: 40, step: 10, hv: 1, kb: 2, chip: 6, wpn: 1, trail: 'W', hands: 'grip', pl: 2,
        keys: [
          [0, null],
          [4, { px: -4, py: 85, sp: 0.04, ch: -0.04, tw: -0.2, hw: -0.1, rh: [-14, 30], lh: [20, 4], rp: 0.15, hn: 0.2, bA: -10, w1: -1.60, bB: 120, w2: 2.49 }, 'io'],
          [8, { px: 8, py: 82, sp: 0.34, ch: 0.1, tw: 1.0, hw: 0.85, rh: [58, 16], lh: [10, -14], rp: 0.15, hn: 0.28, bA: -40, w1: -0.89, bB: -8, w2: 1.98 }, 'io'],
          [11, { px: 9, py: 81, sp: 0.4, ch: 0.12, tw: 1.15, hw: 0.95, rh: [46, -28], lh: [10, -14], rp: 0.15, hn: 0.3, bA: -40, w1: -0.84, bB: -65, w2: 1.46 }, 'l'],
          [18, { px: 4, py: 84, sp: 0.22, tw: 0.6, rh: [22, -16], lh: [22, 0], rp: 0.15, bA: 20, w1: -0.52, bB: -75, w2: 1.01 }, 'io'],
          [26, null, 'io']
        ]
      },
      HOOK_STAB: {   // forward grip: lead blade cocked by the ear, then a hooking point-first thrust into the collarbone
        s: 12, a: 3, r: 18, dmg: 84, z: 0, reach: 94, cost: 50, step: 10, hv: 1, kb: 3, chip: 8, wpn: 1, trail: 'W', hands: 'grip', pl: 2,
        keys: [
          [0, null],
          [7, { px: -4, py: 87, sp: 0.02, ch: -0.04, tw: 0.4, hw: 0.25, lh: [6, 22], rh: [16, 8], hn: 0.1, lp: 0.15, rp: 0.15, bA: 5, w1: -1.92 }, 'io'],
          [12, { px: 10, py: 80, sp: 0.45, ch: 0.12, tw: -0.4, hw: -0.3, lh: [46, 30], rh: [12, 4], hn: 0.36, lp: 0.1, rp: 0.15, bA: -15, w1: -1.15 }, 'i'],
          [15, { px: 11, py: 79, sp: 0.5, ch: 0.12, tw: -0.45, hw: -0.32, lh: [50, 26], rh: [12, 4], hn: 0.4, rp: 0.15, bA: -22, w1: -1.16 }, 'l'],
          [24, { px: 4, py: 84, sp: 0.25, tw: 0, lh: [32, 10], rp: 0.15, bA: 30, w1: -0.60 }, 'io'],
          [33, null, 'io']
        ]
      },
      GUT_STAB: {   // forward grip: dips and drives the lead blade point-first up under the ribs
        s: 7, a: 3, r: 13, dmg: 58, z: 1, reach: 92, cost: 38, step: 10, sd: 70, hv: 1, kb: 2, wpn: 1, trail: 'W', hands: 'grip', pl: 2,
        keys: [
          [0, null],
          [4, { px: -2, py: 80, sp: 0.26, tw: 0.3, hw: 0.2, lh: [10, -6], rh: [14, 8], hn: 0.3, bA: 15, w1: -0.47 }, 'io'],
          [7, { px: 6, py: 76, sp: 0.42, ch: 0.1, tw: -0.5, hw: -0.4, lh: [48, -24], rh: [12, 6], rp: 0.15, hn: 0.34, bA: 12, w1: 0.07 }, 'io'],
          [10, { px: 7, py: 76, sp: 0.43, ch: 0.1, tw: -0.52, hw: -0.42, lh: [52, -20], rh: [12, 6], rp: 0.15, hn: 0.34, bA: 14, w1: 0.05 }, 'l'],
          [16, { px: 2, py: 82, sp: 0.24, tw: -0.1, lh: [28, 0], rp: 0.15, bA: 45, w1: -0.22 }, 'io'],
          [23, null, 'io']
        ]
      },
      SKY_CUT: {   // crouch with both blades low and forward, then a rising X-cut: anti-air and juggle starter
        s: 9, a: 4, r: 20, dmg: 80, z: 0, reach: 84, cost: 48, step: 6, up: 1, aa: 1, launch: 60, hv: 1, kb: 2, wpn: 1, trail: 'W', hands: 'grip', pl: 2,
        keys: [
          [0, null],
          [4, { px: -2, py: 74, sp: 0.36, ch: 0.1, tw: 0.1, lh: [26, -30], rh: [16, -34], hn: 0.32, rp: 0.15, bA: -35, w1: -0.48, bB: -40, w2: 2.34 }, 'io'],
          [9, { px: 13, py: 92, sp: 0.02, ch: -0.06, tw: -0.2, lh: [42, 22], rh: [34, 18], hn: -0.22, lp: 0.15, rp: 0.15, bA: 38, w1: -0.44, bB: 32, w2: 2.35 }, 'io'],
          [13, { px: 12, py: 92, sp: -0.02, ch: -0.08, tw: -0.22, lh: [32, 44], rh: [26, 40], hn: -0.25, lp: 0.15, rp: 0.15, bA: 80, w1: 0.09, bB: 76, w2: 2.97 }, 'l'],
          [22, { px: 5, py: 86, sp: 0.1, lh: [28, 16], rh: [16, 12], rp: 0.15, bA: -55, w1: -2.22, bB: -45, w2: 0.40 }, 'io'],
          [33, null, 'io']
        ]
      },
      SNAP_KICK: {   // quick lead-leg oblique kick to the knee
        s: 7, a: 3, r: 10, dmg: 44, z: 2, reach: 104, cost: 32, step: 4, leg: 110, hv: 0, kb: 1, trail: 'AL', pl: 2,
        keys: [
          [0, null],
          [2, { px: -14, py: 85, sp: 0.04, lh: [25, 10], rh: [12, 6], rp: 0.1 }, 'io'],
          [4, { px: -22, py: 87, sp: -0.04, lw: 1, lf: [26, 26], lh: [24, 11], rh: [12, 7], rp: 0.1 }, 'io'],
          [7, { px: -24, py: 86, sp: -0.12, hw: 0.45, lw: 1, lf: [68, 24], lt: 0.5, lh: [20, 13], rh: [10, 8], rp: 0.1 }, 'io'],
          [10, { px: -24, py: 86, sp: -0.12, hw: 0.45, lw: 1, lf: [69, 21], lt: 0.5, lh: [20, 13], rh: [10, 8], rp: 0.1 }, 'l'],
          [13, { px: -18, py: 86, lw: 1, lf: [26, 14], rp: 0.1 }, 'io'],
          [15, { px: -10, py: 85, lw: 1, lf: [20, 7], rp: 0.15 }, 'io'],
          [20, null, 'io']
        ]
      },
      HOP_KICK: {   // skip step into a lead side kick to the body
        s: 12, a: 3, r: 16, dmg: 74, z: 1, reach: 118, cost: 50, step: 16, sd: 80, hv: 1, force: 100, trail: 'AL', pl: 2, phys: { air: [2, 11] },   // skip step: hops off the rear foot into the kick, lands on it at 11
        keys: [
          [0, null],
          [3, { px: -2, py: 87, sp: 0.0, rw: 1, rf: [-26, 16], lh: [24, 12], rh: [12, 8], rp: 0.1 }, 'io'],
          [5, { px: -2, py: 90, sp: -0.05, hw: 0.5, rw: 1, rf: [-14, 22], lw: 1, lf: [14, 40], lh: [22, 14], rh: [10, 10], rp: 0.1, hn: 0.22 }, 'io'],
          [10, { px: -7, py: 89, sp: -0.3, ch: -0.1, tw: 0.4, hw: 0.7, lw: 1, lf: [72, 80], lt: 0.1, rw: 1, rf: [-14, 16], rp: 0.5, lh: [14, 20], rh: [-2, 14], hn: 0.34 }, 'io'],
          [12, { px: -8, py: 88, sp: -0.36, ch: -0.1, tw: 0.4, hw: 0.7, lw: 1, lf: [84, 92], lt: 0.1, rw: 1, rf: [-14, 7], rp: 0.5, lh: [14, 20], rh: [-2, 14], hn: 0.34 }, 'io'],
          [15, { px: -8, py: 88, sp: -0.38, ch: -0.1, tw: 0.42, hw: 0.72, lw: 1, lf: [86, 90], lt: 0.1, rw: 1, rf: [-17, 7], rp: 0.5, lh: [14, 20], rh: [-2, 14], hn: 0.34 }, 'l'],
          [19, { px: -3, py: 87, sp: -0.05, hw: 0.4, lw: 1, lf: [36, 10], rw: 1, rf: [-19, 7], rp: 0.5 }, 'io'],
          [24, { px: 0, py: 86, sp: 0.05, lw: 1, lf: [24, 7], rw: 1, rf: [-20, 7], rp: 0.5 }, 'io'],
          [31, { px: 0, py: 85, lw: 1, lf: [23, 7], rw: 1, rf: [-21, 7], rp: 0.5 }, 'io']
        ]
      },
      CRESCENT: {   // turns her back, then whips a spinning heel through head height
        s: 15, a: 3, r: 22, dmg: 125, z: 0, reach: 116, cost: 85, step: 6, hv: 2, kb: 4, trail: 'AR', pl: 2,
        keys: [
          [0, null],
          [6, { px: 22, py: 84, sp: 0.12, tw: -0.7, hw: -0.8, lh: [18, 4], rh: [4, 2], hn: 0.3, lp: 0.15, rp: 0.1 }, 'io'],
          [10, { px: 34, py: 86, sp: -0.08, tw: -0.75, hw: -0.9, rw: 1, rf: [-36, 40], rt: 0.4, lp: 0.15, lh: [18, 0], rh: [-12, 6], hn: 0.15 }, 'io'],
          [13, { px: 38, py: 87, sp: -0.3, ch: -0.08, tw: -0.72, hw: -0.95, rw: 1, rf: [-10, 140], rt: 0.5, lp: 0.15, lh: [18, -4], rh: [-24, -2], hn: 0.1 }, 'l'],
          [15, { px: 36, py: 88, sp: -0.4, ch: -0.12, tw: -0.7, hw: -1.0, rw: 1, rf: [60, 150], rt: 0.5, lp: 0.15, lh: [18, -8], rh: [-30, -6], hn: 0.05 }, 'l'],
          [18, { px: 36, py: 88, sp: -0.38, ch: -0.12, tw: -0.75, hw: -1.05, rw: 1, rf: [70, 128], rt: 0.5, lp: 0.15, lh: [18, -10], rh: [-30, -8], hn: 0.05 }, 'l'],
          [22, { px: 32, py: 87, sp: -0.25, ch: -0.08, tw: -0.65, hw: -0.8, rw: 1, rf: [66, 84], rt: 0.4, lp: 0.15, lh: [18, -4], rh: [-20, -2], hn: 0.1 }, 'io'],
          [27, { px: 22, py: 85, sp: -0.05, tw: -0.5, hw: -0.4, rw: 1, rf: [40, 36], lp: 0.15 }, 'io'],
          [33, { px: 12, py: 84, sp: 0.05, tw: -0.2, hw: -0.15, rw: 1, rf: [-30, 14], lp: 0.15 }, 'io'],
          [36, { px: 8, py: 84, sp: 0.08, tw: 0.0, hw: 0.0, rw: 1, rf: [-36, 7], lp: 0.15 }, 'io'],
          [40, null, 'io']
        ]
      },
      SLIDE_KICK: {   // baseball slide under high strikes, lead heel to the shin
        s: 9, a: 5, r: 18, dmg: 55, z: 2, reach: 104, cost: 45, leg: 120, hv: 1, kb: 2, trail: 'AL', pl: 0,
        motion: [[4, 14, 72]], phys: { air: [5, 21], offBalance: [4, 22] },   // baseball slide: down on the hip, feet off the floor, then springs up
        keys: [
          [0, null],
          [4, { px: -2, py: 74, sp: 0.32, lw: 1, lf: [26, 11], rw: 1, rf: [-28, 9], lh: [20, 0], rh: [8, -4], hn: 0.3, rp: 0.6 }, 'io'],
          [6, { px: -1, py: 62, sp: 0.0, lw: 1, lf: [44, 18], lt: 0.5, rw: 1, rf: [-8, 18], lh: [21, 4], rh: [2, -16], hn: 0.36 }, 'io'],
          [9, { px: 0, py: 44, sp: -0.5, ch: -0.1, lw: 1, lf: [80, 18], lt: 0.8, rw: 1, rf: [8, 20], rk: 1, lh: [22, 8], rh: [-24, -40], hn: 0.42 }, 'io'],
          [14, { px: 0, py: 44, sp: -0.5, ch: -0.1, lw: 1, lf: [80, 18], lt: 0.8, rw: 1, rf: [8, 20], rk: 1, lh: [22, 8], rh: [-24, -40], hn: 0.42 }, 'l'],
          [18, { px: 0, py: 58, sp: -0.1, lw: 1, lf: [30, 16], lt: 0.4, rw: 1, rf: [-26, 18], rp: 0, lp: 0, lh: [24, 8], rh: [10, -30], hn: 0.36 }, 'io'],
          [22, { px: 0, py: 70, sp: 0.25, lw: 1, lf: [27, 7], rw: 1, rf: [-28, 7], rp: 0, lp: 0, lh: [24, 6], hn: 0.3 }, 'io'],
          [32, null, 'io']
        ]
      },
      VAULT_KICK: {   // springing axe kick: chamber high in the air, heel drops on the head
        s: 17, a: 4, r: 13, dmg: 80, z: 0, reach: 96, cost: 50, hv: 1, kb: 3, trail: 'AL', pl: 0,
        jump: [6, 96, 36], motion: [[3, 6, 18]], phys: { air: [6, 34] },
        keys: [
          [0, null],
          [5, { px: -2, py: 72, sp: 0.36, lh: [22, -6], rh: [6, -10], hn: 0.3, lp: 0.15, rp: 0.15 }, 'io'],
          [8, { px: 2, py: 96, sp: 0.1, lw: 1, rw: 1, lf: [16, 34], rf: [-16, 22], lt: 0.6, rt: 0.6, lh: [26, 22], rh: [10, 18] }, 'io'],
          [14, { px: 0, py: 98, sp: -0.28, ch: -0.06, lw: 1, rw: 1, lf: [42, 172], lt: 0.4, rf: [-18, 44], lh: [30, 26], rh: [-12, 28], hn: 0.25 }, 'io'],
          [17, { px: 4, py: 96, sp: 0.32, lw: 1, rw: 1, lf: [68, 104], lt: 0.6, rf: [-16, 44], lh: [24, 4], rh: [-6, 12], hn: 0.35 }, 'io'],
          [21, { px: 4, py: 95, sp: 0.36, lw: 1, rw: 1, lf: [62, 84], lt: 0.6, rf: [-16, 42], lh: [24, 2], rh: [-6, 10], hn: 0.35 }, 'l'],
          [28, { px: 2, py: 90, sp: 0.2, lw: 1, rw: 1, lf: [32, 32], rf: [-22, 28] }, 'io'],
          [34, { px: 0, py: 80, sp: 0.26, lw: 1, rw: 1, lf: [25, 7], rf: [-27, 7], hn: 0.25 }, 'io']
        ]
      },

      // ---------------- specials ----------------
      BLADE_THROW: {   // flips the lead tanto to a pinch grip behind the ear, sidearm release
        s: 11, a: 1, r: 20, cost: 35, hands: { L: 'open' },
        proj: { at: 11, x: 30, y: 112, vx: 150, life: 60, w: 10, dmg: 60, z: 0, hv: 1, kb: 2, wpn: 1, kind: 'blade' },
        keys: [
          [0, null],
          [6, { px: -4, py: 84, sp: 0.04, tw: 0.75, hw: 0.45, lh: [-8, 18], lu: 0.85, rh: [16, 8], hn: 0.26, lp: 0.15, rp: 0.15, bA: 175, w1: 0.86 }, 'io'],
          [11, { px: 6, py: 83, sp: 0.3, ch: 0.08, tw: -0.6, hw: -0.4, lh: [54, 10], rh: [12, 4], lp: 0.15, rp: 0.15, hn: 0.3 }, 'io'],
          [16, { px: 7, py: 83, sp: 0.32, ch: 0.08, tw: -0.7, hw: -0.45, lh: [50, 0], rh: [12, 4], lp: 0.15, rp: 0.15, hn: 0.3 }, 'l'],
          [24, { px: 3, py: 85, sp: 0.2, tw: -0.1, lh: [30, 6] }, 'io'],
          [32, null, 'io']
        ]
      },
      BLADE_DIVE: {   // springs into a front somersault, re-appears over their back and drives both blades down
        hits: [[20, 5]], r: 14, dmg: 95, z: 0, reach: 84, cost: 60, hv: 2, kb: 3, wpn: 1, trail: 'W', pl: 0, hands: 'grip',
        jump: [5, 112, 40], tele: 14, td: 44, vanish: [13, 15], motion: [[2, 5, 20]], phys: { air: [5, 39], offBalance: [8, 22] },
        keys: [
          [0, null],
          [5, { px: -3, py: 72, sp: 0.42, ch: 0.1, lh: [20, -8], rh: [6, -14], hn: 0.32, lp: 0.15, rp: 0.15 }, 'io'],
          [8, { px: 0, py: 94, sp: 0.3, rot: -0.5, lw: 1, rw: 1, lf: [16, 36], rf: [-8, 32], lt: 0.7, rt: 0.7, lh: [30, 20], rh: [20, 18], hn: 0.2 }, 'io'],
          [13, { px: 0, py: 108, sp: 0.5, ch: 0.2, rot: -2.8, lw: 1, rw: 1, lf: [24, 62], rf: [12, 58], lh: [24, -10], rh: [16, -14], hn: 0.5 }, 'l'],
          [14, { px: 0, py: 108, sp: 0.5, ch: 0.2, rot: -3.3, lw: 1, rw: 1, lf: [24, 62], rf: [12, 58], lh: [24, -10], rh: [16, -14], hn: 0.5 }, 'l'],
          [18, { px: 0, py: 100, sp: 0.25, rot: -5.3, lw: 1, rw: 1, lf: [24, 48], rf: [-6, 42], lh: [28, 30], rh: [20, 28], hn: 0.3, bA: -60, w1: -3.33, bB: -65, w2: -0.89 }, 'l'],
          [21, { px: 4, py: 94, sp: 0.45, ch: 0.12, rot: 0, spin: -1, lw: 1, rw: 1, lf: [26, 40], rf: [-14, 30], lh: [40, -16], rh: [32, -20], hn: 0.4, bA: -75, w1: -1.52, bB: -80, w2: 1.16 }, 'io'],
          [25, { px: 4, py: 92, sp: 0.48, ch: 0.12, lw: 1, rw: 1, lf: [26, 34], rf: [-16, 26], lh: [40, -24], rh: [32, -26], hn: 0.4, bA: -85, w1: -1.47, bB: -88, w2: 1.20 }, 'l'],
          [32, { px: 0, py: 72, sp: 0.5, lw: 1, rw: 1, lf: [28, 7], rf: [-26, 7], lh: [36, -30], rh: [24, -34], hn: 0.35 }, 'io'],
          [39, { px: 0, py: 80, sp: 0.3, lw: 1, rw: 1, lf: [25, 7], rf: [-27, 7], lh: [26, 2], rh: [14, 0] }, 'io']
        ]
      },
      DASH_SLASH: {   // joins the tanto into a double blade, buzz-saw spins it through them on the dash, splits them as she reappears behind
        s: 9, a: 3, r: 20, dmg: 76, z: 1, reach: 96, cost: 50, hv: 1, kb: 2, sd: 30, wpn: 1, trail: 'W', hands: 'grip',
        motion: [[3, 12, 110]], tele: 13, td: 60, vanish: [12, 15],
        keys: [
          [0, null],
          [3, { px: -2, py: 78, sp: 0.46, ch: 0.1, tw: 0.3, hw: 0.3, lh: [18, 8], rh: [14, 6], hn: 0.36, lp: 0.15, rp: 0.15, w3: 1, w2: 1.2 }, 'io'],   // locks the tanto pommel to pommel
          [6, { px: 4, py: 77, sp: 0.5, ch: 0.1, tw: 0.0, hw: 0.0, lh: [30, 4], rh: [24, 2], hn: 0.38, lp: 0.15, rp: 0.15, w3: 1, w2: -1.2 }, 'l'],   // spins the double blade on the run
          [9, { px: 8, py: 76, sp: 0.56, ch: 0.1, tw: -0.4, hw: -0.3, lh: [46, -2], rh: [40, -4], lp: 0.15, rp: 0.15, hn: 0.4, w3: 1, w2: -4.0 }, 'l'],
          [12, { px: 10, py: 74, sp: 0.6, ch: 0.1, tw: -0.6, hw: -0.4, lh: [42, -10], rh: [36, -12], lp: 0.15, rp: 0.15, hn: 0.4, w3: 1, w2: -6.6 }, 'l'],
          [15, { px: -2, py: 70, sp: 0.42, tw: -0.8, hw: -0.4, lh: [44, -14], rh: [-20, -6], rp: 0.15, hn: 0.3, bB: -60, w2: 2.81, bA: -30, w1: -1.08 }, 'io'],
          [24, { px: 0, py: 80, sp: 0.25, tw: -0.2, lh: [30, 4], rp: 0.15, bA: -65, w1: -2.26 }, 'io'],
          [32, null, 'io']
        ]
      },
      SWALLOW_GUARD: {   // crossed blades in front of the chest, weight on the back leg
        type: 'stance', len: 34, cost: 20, counter: { w: [3, 24], riposte: 'SWALLOW_CUT' }, hands: 'grip',
        keys: [
          [0, null],
          [4, { px: -6, py: 80, sp: 0.0, ch: -0.04, tw: 0.05, hw: 0.1, lh: [28, 10], rh: [14, 12], hn: 0.3, lp: 0.15, rp: 0.1, bA: 125, w1: 0.93, bB: 58, w2: 2.17 }, 'o'],
          [24, { px: -7, py: 79, sp: 0.02, ch: -0.04, tw: 0.05, hw: 0.1, lh: [27, 11], rh: [13, 13], hn: 0.32, lp: 0.15, rp: 0.1, bA: 127, w1: 0.91, bB: 60, w2: 2.16 }, 'l'],
          [34, null, 'io']
        ]
      },
      SWALLOW_CUT: {   // riposte: the crossed blades unwind into a double cut, lead high, rear low
        s: 4, a: 3, r: 16, dmg: 100, z: 0, reach: 100, cost: 0, hv: 2, kb: 3, wpn: 1, trail: 'W', hands: 'grip',
        keys: [
          [0, null],
          [2, { px: -3, py: 80, sp: 0.1, tw: 0.8, hw: 0.6, lh: [-2, 14], rh: [-8, 8], hn: 0.3, bA: 150, w1: 0.55, bB: 140, w2: 2.09 }, 'io'],
          [5, { px: 10, py: 78, sp: 0.42, ch: 0.1, tw: -0.8, hw: -0.6, lh: [56, 12], rh: [34, -12], lp: 0.15, rp: 0.15, hn: 0.32, bA: -2, w1: -0.78, bB: -20, w2: 2.39 }, 'io'],
          [7, { px: 11, py: 78, sp: 0.44, ch: 0.1, tw: -0.95, hw: -0.7, lh: [48, -8], rh: [36, -18], lp: 0.15, rp: 0.15, hn: 0.32, bA: -50, w1: -1.58, bB: -55, w2: 2.08 }, 'l'],
          [15, { px: 4, py: 84, sp: 0.2, tw: -0.2, lh: [34, 8], rh: [16, 4], rp: 0.15, bA: -65, w1: -2.25, bB: -50, w2: 0.78 }, 'io'],
          [23, null, 'io']
        ]
      },

      // ---------------- super ----------------
      NEON_RUSH: {   // four alternating cuts on the run, then joins the tanto into a double blade and twirls it through the last hit
        hits: [[10, 2], [15, 2], [20, 2], [25, 2], [31, 4]], r: 22, dmg: 50, z: 0, reach: 100, cost: 0, hv: 1, kb: 1, sd: 30, wpn: 1, trail: 'W', hands: 'grip',
        motion: [[4, 30, 56]], inv: [0, 10], phys: { offBalance: [4, 33] },   // running dash: falling forward onto each stride
        keys: [
          [0, null],
          [6, { px: -6, py: 76, sp: 0.42, ch: 0.1, tw: 0.5, lh: [-2, 14], rh: [0, 4], hn: 0.36, rp: 0.15, bA: 150, w1: 0.44 }, 'io'],
          [10, { px: 8, py: 78, sp: 0.5, tw: -0.7, hw: -0.4, lh: [54, 10], rh: [0, -4], lp: 0.15, rp: 0.15, hn: 0.35, bA: -4, w1: -0.82 }, 'io'],
          [13, { px: 6, py: 80, sp: 0.45, tw: 0.1, lh: [22, 4], rh: [-10, 24], hn: 0.3, bA: -60, w1: -2.21, bB: 120, w2: 2.41 }, 'l'],
          [15, { px: 8, py: 78, sp: 0.5, tw: 1.0, hw: 0.8, rh: [56, 12], lh: [6, 6], rp: 0.15, hn: 0.35, bA: -70, w1: -2.36, bB: -6, w2: 1.99 }, 'io'],
          [18, { px: 6, py: 80, sp: 0.4, tw: 0.3, lh: [-2, 18], rh: [16, -12], hn: 0.3, bA: 150, w1: 0.33, bB: -70, w2: 1.00 }, 'io'],
          [20, { px: 8, py: 76, sp: 0.55, tw: -0.8, hw: -0.5, lh: [52, -16], rh: [-6, 0], lp: 0.15, rp: 0.15, hn: 0.38, bA: -25, w1: -0.83 }, 'io'],
          [23, { px: 6, py: 80, sp: 0.4, tw: 0.2, lh: [20, 6], rh: [-10, 28], hn: 0.3, bA: -65, w1: -2.38, bB: 130, w2: 2.62 }, 'io'],
          [25, { px: 8, py: 78, sp: 0.5, tw: 1.1, hw: 0.9, rh: [54, 24], lh: [4, 4], rp: 0.15, hn: 0.3, bB: 12, w2: 2.22 }, 'io'],
          [28, { px: -2, py: 76, sp: 0.4, tw: 0.0, lh: [22, 8], rh: [18, 6], hn: 0.32, rp: 0.15, w3: 1, w2: 0.4 }, 'io'],   // snaps the tanto together at the pommels
          [30, { px: 3, py: 84, sp: 0.15, ch: 0, lh: [28, 16], rh: [22, 12], lp: 0.15, rp: 0.15, hn: 0.1, w3: 1, w2: 2.0 }, 'io'],
          [31, { px: 6, py: 92, sp: -0.12, ch: -0.06, lw: 1, lf: [34, 18], lh: [34, 30], rh: [28, 26], lp: 0.6, rp: 0.15, hn: -0.2, w3: 1, w2: 3.8 }, 'l'],   // twirling double blade
          [35, { px: 6, py: 92, sp: -0.14, ch: -0.08, lw: 1, lf: [28, 7], lh: [30, 40], rh: [26, 34], lp: 0.3, rp: 0.15, hn: -0.25, w3: 1, w2: 6.9 }, 'o'],
          [40, { px: 5, py: 89, sp: -0.02, lw: 1, lf: [28, 7], lh: [28, 30], rh: [26, 22], rp: 0.15, hn: 0.0, w3: 1, w2: 7.85 }, 'io'],
          [41, { px: 5, py: 88, sp: 0.02, lw: 1, lf: [28, 7], lh: [32, 24], rh: [20, 18], rp: 0.15, hn: 0.05, bA: 70, w1: 0.00, bB: -70, w2: -0.01 }, 'io'],   // splits them back
          [47, { px: 4, py: 86, sp: 0.1, lw: 1, lf: [28, 7], lh: [28, 14], rh: [16, 10], rp: 0.15, bA: -60, w1: -2.28, bB: -45, w2: 0.44 }, 'io'],
          [57, null, 'io']
        ]
      },

      // ---------------- ground and clinch overrides (engine timing, blade animation) ----------------
      GNP_STAB: {   // mounted: lead blade raised point-down, driven down two-handed weight
        type: 'anim', len: 24, hands: 'grip',
        base: { px: 18, py: 36, sp: 0.32, ch: 0.1, tw: 0.3, hw: 0.2, hn: 0.25, lh: [28, -6], rh: [18, -2], lw: 1, lf: [-6, 8], rw: 1, rf: [-14, 8], lp: 0.9, rp: 0.9, lt: 0, rt: 0 },
        keys: [
          [0, null],
          [5, { py: 44, sp: 0.05, tw: 0.3, lh: [-4, 48], lu: 0.8, rh: [20, -10], hn: 0.1, bA: -95, w1: -3.30 }, 'io'],
          [9, { py: 36, sp: 0.75, ch: 0.12, tw: -0.5, hw: -0.3, lh: [44, -46], rh: [22, -22], hn: 0.4, bA: -80, w1: -0.94 }, 'io'],
          [11, { py: 35, sp: 0.78, ch: 0.12, tw: -0.55, hw: -0.3, lh: [45, -50], rh: [22, -22], hn: 0.4, bA: -86, w1: -0.92 }, 'l'],
          [24, null, 'io']
        ]
      },
      CLINCH_STAB: {   // clinch: rear blade hooks over and stabs down behind the collarbone
        type: 'anim', len: 22, hands: 'grip',
        base: { px: 6, py: 84, sp: 0.3, ch: 0.1, tw: 0.5, hw: 0.3, hn: 0.3, lh: [41, -3], rh: [38, -5], rp: 0.4 },
        keys: [
          [0, null],
          [3, { tw: -0.1, hw: 0.1, rh: [-8, 38], ru: 0.9, sp: 0.18, hn: 0.15, bB: -40, w2: 0.05 }, 'io'],
          [7, { tw: 1.1, hw: 0.7, rh: [40, 2], sp: 0.45, px: 10, rp: 0.15, hn: 0.4, bB: -75, w2: 0.42 }, 'io'],
          [9, { tw: 1.15, hw: 0.7, rh: [42, -4], sp: 0.47, px: 10, rp: 0.15, hn: 0.42, bB: -82, w2: 0.45 }, 'l'],
          [22, null, 'io']
        ]
      },
      CLINCH_KNEE: {   // clinch: knee to the body while the lead blade digs into the ribs
        type: 'anim', len: 23, hands: 'grip',
        base: { px: 6, py: 84, sp: 0.3, ch: 0.1, tw: 0.5, hw: 0.3, hn: 0.3, lh: [41, -3], rh: [38, -5], rp: 0.4 },
        keys: [
          [0, null],
          [4, { px: 4, sp: 0.36, rw: 1, rf: [-24, 18], rt: 0.3, lh: [30, 8], bA: -40, w1: -1.60 }, 'io'],
          [8, { px: 12, py: 89, sp: 0.05, hw: 0.9, rw: 1, rf: [18, 54], rt: 0.8, lp: 0.15, lh: [40, -18], rh: [34, -17], bA: 10, w1: 0.03 }, 'o'],
          [10, { px: 13, py: 89, sp: 0.04, hw: 0.9, rw: 1, rf: [20, 56], rt: 0.8, lp: 0.15, lh: [41, -20], rh: [34, -18], bA: 18, w1: 0.23 }, 'l'],
          [17, { rw: 1, rf: [-14, 20], rt: 0.3 }, 'io'],
          [23, null, 'io']
        ]
      },

      // ---------------- Eclipse finisher ----------------
      FIN: {
        type: 'anim', len: 130, motion: [[0, 12, 24]],
        keys: [
          [0, null],
          [12, { px: 2, py: 80, sp: 0.25, tw: 0.3, lh: [24, 10], rh: [14, 8], hn: 0.3 }, 'io'],
          [26, { px: -4, py: 66, sp: 0.55, ch: 0.12, tw: 0.5, hw: 0.3, lh: [12, -22], rh: [0, -28], hn: 0.4, lp: 0.15, rp: 0.15 }, 'io'],
          [32, { px: 8, py: 96, sp: -0.12, ch: -0.08, tw: -0.3, lh: [38, 50], rh: [30, 46], bA: 78, w1: 0.32, bB: 72, w2: 3.25, hn: -0.3, lp: 0.15, rp: 0.15 }, 'io'],
          [46, { px: 8, py: 95, sp: -0.14, ch: -0.08, tw: -0.32, lh: [36, 54], rh: [28, 50], bA: 78, w1: 0.48, bB: 72, w2: 3.19, hn: -0.32, lp: 0.15, rp: 0.15 }, 'l'],
          [62, { px: 0, py: 84, sp: 0.05, tw: -0.8, hw: -0.6, lh: [12, -34], rh: [-30, -36], bA: -92, w1: -0.68, bB: -95, w2: 2.36, hn: 0.1, lp: 0.15, rp: 0.15 }, 'io'],
          [84, { px: -2, py: 88, sp: 0.02, ch: 0.0, tw: -0.6, hw: -0.5, lh: [16, -44], rh: [-8, -44], bA: -92, w1: -0.70, bB: -95, w2: 1.88, hn: 0.3, lp: 0, rp: 0.1 }, 'io'],
          [130, { px: -2, py: 88, sp: 0.02, ch: 0.0, tw: -0.6, hw: -0.5, lh: [16, -45], rh: [-8, -45], bA: -92, w1: -0.68, bB: -95, w2: 1.91, hn: 0.34, lp: 0, rp: 0.1 }, 'l']
        ]
      },
      FIN_VICTIM: {
        type: 'victim', len: 150,
        path: [[0, 0, 0, 0, 1, 1], [32, -6, 0, 0.1, 1, 1], [80, -6, 0, 0.08, 1, 1], [100, -2, 0, -0.1, 1, 1], [128, 14, 0, -1.45, 1, 1], [150, 14, 0, -1.5, 1, 1]],
        keys: [
          [0, { px: -4, py: 82, sp: 0.25, hn: 0.45, lh: [16, -30], rh: [4, -34] }],
          [32, { px: -4, py: 84, sp: 0.2, hn: 0.4, lh: [16, -30], rh: [4, -34] }, 'io'],
          [36, { px: -6, py: 86, sp: -0.25, ch: -0.1, hn: -0.4, lh: [26, 20], rh: [-6, 24] }, 'io'],
          [80, { px: -6, py: 86, sp: -0.2, ch: -0.1, hn: -0.3, lh: [20, 6], rh: [-2, 4] }, 'l'],
          [100, { px: 0, py: 60, sp: 0.5, hn: 0.5, lh: [16, -40], rh: [6, -44], lw: 1, rw: 1, lf: [26, 8], rf: [-24, 8] }, 'io'],
          [128, { px: 0, py: 62, sp: 0.7, hn: 0.6, lh: [30, -20], rh: [20, -26], lw: 1, rw: 1, lf: [24, 8], rf: [-26, 8] }, 'io'],
          [150, { px: 0, py: 62, sp: 0.7, hn: 0.6, lh: [30, -20], rh: [20, -26], lw: 1, rw: 1, lf: [24, 8], rf: [-26, 8] }, 'l']
        ]
      }
    }
  });
})();

/* Umbra: hand-authored keyframe poses + skeleton solve (2-bone IK). Pure function of sim state.
   Local space: facing +x, y up, origin on the floor under the fighter's sim x. */
(function () {
  'use strict';
  var MMA = window.MMA = window.MMA || {};
  var P = MMA.pose = {};
  var SIM = MMA.sim, M = SIM.M, FX = SIM.FX;

  // bone lengths (px)
  var L = P.L = { waist: 25, chest: 30, neck: 8, head: 12, ua: 30, fa: 28, hand: 6, th: 47, sh: 45, ank: 7 };

  // base guard (orthodox, facing right)
  var G = P.GUARD = {
    px: 0, py: 86, sp: 0.14, ch: 0.06, tw: 0.18, hw: 0.2, hn: 0.16,
    lh: [27, 6], rh: [14, 4], le: -1, re: -1, lr: 1, rr: 1, lu: 1, ru: 1,
    lf: [25, 7], rf: [-27, 7], lw: 0, rw: 0, lp: 0, rp: 0.35, lt: 0, rt: 0, lk: 1, rk: 1, w1: 0, w2: 0, w3: 0, rot: 0
  };
  var NUM = ['px', 'py', 'sp', 'ch', 'tw', 'hw', 'hn', 'le', 're', 'lr', 'rr', 'lu', 'ru', 'lw', 'rw', 'lp', 'rp', 'lt', 'rt', 'lk', 'rk', 'w1', 'w2', 'w3', 'rot'];
  var VEC = ['lh', 'rh', 'lf', 'rf'];

  function ext(base, d) {
    var o = {}, k;
    for (k in base) o[k] = base[k];
    if (d) for (k in d) o[k] = d[k];
    return o;
  }
  // ---------- easing ----------
  var EASE = {
    l: function (t) { return t; },
    o: function (t) { var u = 1 - t; return 1 - u * u * u; },
    i: function (t) { return t * t; },
    io: function (t) { return t * t * (3 - 2 * t); },
    b: function (t) { var c = 1.9, u = t - 1; return 1 + (c + 1) * u * u * u + c * u * u; }
  };
  P.EASE = EASE;
  function lerpPose(a, b, t, out) {
    out = out || {};
    var i, k;
    for (i = 0; i < NUM.length; i++) { k = NUM[i]; out[k] = (a[k] || 0) + ((b[k] || 0) - (a[k] || 0)) * t; }
    for (i = 0; i < VEC.length; i++) { k = VEC[i]; out[k] = [a[k][0] + (b[k][0] - a[k][0]) * t, a[k][1] + (b[k][1] - a[k][1]) * t]; }
    return out;
  }
  P.lerpPose = lerpPose;

  // ---------- keyframes ----------
  // K[moveName] = { base, keys: [[frame, delta, ease]], loop }
  var K = P.K = {};
  // a key may carry `spin: n` (signed full turns): its rot gets 2*PI*n added and every later key keeps that offset, so a spin never unwinds
  function def(name, base, keys, opt) {
    var b = base || G, ks = [], turn = 0;
    for (var i = 0; i < keys.length; i++) {
      var d = keys[i][1];
      if (d && d.spin) turn += d.spin * Math.PI * 2;
      var p = ext(b, d);
      if (turn) p.rot = (p.rot || 0) + turn;
      ks.push({ f: keys[i][0], p: p, e: EASE[keys[i][2] || 'io'] });
    }
    K[name] = { base: b, keys: ks, opt: opt || {} };
  }
  P.def = def; P.ext = ext;
  function sample(k, mf) {
    var ks = k.keys;
    if (mf <= ks[0].f) return ks[0].p;
    for (var i = 1; i < ks.length; i++) {
      if (mf <= ks[i].f) {
        var a = ks[i - 1], b = ks[i], t = (mf - a.f) / (b.f - a.f || 1);
        return lerpPose(a.p, b.p, b.e(t));
      }
    }
    return ks[ks.length - 1].p;
  }
  P.sample = function (name, mf) { return sample(K[name], mf); };

  /* ===== standing defence ===== */
  var BLK = ext(G, { px: -2, py: 83, sp: 0.2, ch: 0.08, tw: 0.12, hn: 0.4, lh: [18, 11], rh: [10, 9], lr: 0.9, rr: 0.9, rp: 0.4 });
  def('BLOCK', G, [[0, null], [3, BLK, 'o']]);
  var BLO = ext(G, { px: -4, py: 87, sp: 0.06, ch: 0.04, lw: 1, lf: [24, 38], lt: 0.25, lp: 0, lh: [22, 8], rh: [11, 6], hn: 0.22, rp: 0.2 });
  def('BLOCKLO', G, [[0, null], [4, BLO, 'o']]);
  def('BSTUN', BLK, [[0, null], [2, { px: -7, sp: 0.1, hn: 0.15, lh: [13, 15], rh: [6, 13] }, 'o'], [10, null]]);
  def('BSTUNLO', BLO, [[0, null], [2, { px: -6, lf: [18, 30] }, 'o'], [10, null]]);
  def('SLIP', G, [[0, null], [4, { px: -13, py: 82, sp: -0.26, ch: -0.12, hn: 0.25, lh: [18, 6], rh: [8, 4], lp: 0.45, rp: 0 }, 'o'],
    [14, { px: -12, py: 82, sp: -0.22, ch: -0.1, hn: 0.22, lh: [18, 6], rh: [8, 4], lp: 0.4, rp: 0 }], [22, null]]);
  def('DUCK', G, [[0, null], [3, { px: -1, py: 66, sp: 0.38, ch: 0.08, hn: 0.12, lh: [24, 8], rh: [14, 6] }, 'o'],
    [7, { px: -2, py: 63, sp: 0.46, ch: 0.1, hn: 0.1, lh: [23, 9], rh: [13, 7], rp: 0.5 }, 'o'], [12, { px: -2, py: 64, sp: 0.44, ch: 0.1, hn: 0.1, lh: [23, 9], rh: [13, 7] }], [18, null]]);

  /* ===== punches ===== */
  def('JAB', G, [
    [0, null],
    [3, { px: -2, py: 84, sp: 0.12, tw: 0.26, lh: [21, 3], hn: 0.2 }, 'io'],                                    // load: drop weight, cock
    [6, { px: 6, py: 84, sp: 0.27, ch: 0.06, tw: -0.4, hw: -0.05, lh: [74, 11], rh: [11, 7], hn: 0.24, rp: 0.5 }, 'io'], // snap out, lead shoulder in
    [8, { px: 7, py: 84, sp: 0.28, ch: 0.06, tw: -0.44, hw: -0.05, lh: [77, 11], rh: [11, 7], hn: 0.24, rp: 0.5 }, 'l'],
    [13, { px: 3, py: 85, sp: 0.2, tw: 0.02, lh: [40, 8], rh: [12, 6], hn: 0.2 }, 'io'],                       // retract along the line
    [18, null, 'io']
  ]);
  def('CROSS', G, [
    [0, null],
    [4, { px: -5, py: 83, sp: 0.06, tw: 0.02, hw: 0.0, rh: [9, 1], lh: [25, 9], rp: 0.25, hn: 0.2 }, 'io'],      // load rear hip
    [9, { px: 8, py: 82, sp: 0.33, ch: 0.08, tw: 1.0, hw: 0.95, rh: [80, 9], lh: [9, 11], rp: 1, lp: 0.1, hn: 0.32 }, 'o'], // pivot rear foot, hip & shoulder through
    [11, { px: 9, py: 82, sp: 0.35, ch: 0.08, tw: 1.06, hw: 1.0, rh: [83, 9], lh: [9, 11], rp: 1, lp: 0.1, hn: 0.32 }, 'l'],
    [18, { px: 3, py: 84, sp: 0.22, tw: 0.5, hw: 0.45, rh: [36, 5], lh: [20, 9], rp: 0.6 }, 'io'],
    [25, null, 'io']
  ]);
  // lead hook: weight loads onto the lead side, elbow lifts to shoulder height (upper arm points at the camera, so it
  // foreshortens), forearm horizontal at ~90 degrees, fist sweeps around in an arc; shoulder rolls, hips + lead heel pivot hard
  def('HOOK', G, [
    [0, null],
    [5, { px: 2, py: 80, sp: 0.2, ch: 0.04, tw: 0.5, hw: 0.45, lh: [12, 12], le: 1, lu: 0.75, hn: 0.3, rh: [12, 6], lp: 0 }, 'io'],          // load: dip, pull the fist wide by the ear
    [9, { px: 4, py: 80, sp: 0.22, ch: 0.04, tw: 0.1, hw: 0.1, lh: [22, 8], le: 1, lu: 0.7, hn: 0.32, rh: [11, 7], lp: 0.45 }, 'i'],          // elbow up, fist starts round
    [12, { px: 8, py: 80, sp: 0.26, ch: 0.02, tw: -0.8, hw: -0.7, lh: [40, 2], le: 1, lu: 0.62, hn: 0.36, rh: [10, 8], lp: 1, rp: 0.25 }, 'o'], // impact: forearm flat, heel turned out
    [14, { px: 9, py: 80, sp: 0.27, ch: 0.02, tw: -0.9, hw: -0.78, lh: [37, 0], le: 1, lu: 0.58, hn: 0.37, rh: [10, 8], lp: 1, rp: 0.25 }, 'l'], // follow-through across the centre
    [21, { px: 5, py: 83, sp: 0.2, tw: -0.25, hw: -0.2, lh: [24, 4], le: 1, lu: 0.7, hn: 0.26, lp: 0.35 }, 'io'],
    [28, null, 'io']
  ]);
  def('BODY', G, [
    [0, null],
    [5, { px: -2, py: 74, sp: 0.32, tw: 0.2, rh: [13, -4], lh: [25, 7], hn: 0.22, rp: 0.4 }, 'io'],             // level change
    [10, { px: 9, py: 70, sp: 0.48, ch: 0.1, tw: 1.0, hw: 0.85, rh: [64, -20], lh: [11, 10], rp: 1, hn: 0.32 }, 'o'],
    [12, { px: 10, py: 69, sp: 0.5, ch: 0.1, tw: 1.04, hw: 0.9, rh: [66, -21], lh: [11, 10], rp: 1, hn: 0.32 }, 'l'],
    [19, { px: 3, py: 73, sp: 0.36, tw: 0.5, hw: 0.4, rh: [30, -12], lh: [22, 8], rp: 0.6 }, 'io'],
    [27, null, 'io']
  ]);
  def('UPPER', G, [
    [0, null],
    [5, { px: -3, py: 68, sp: 0.42, ch: 0.06, tw: 0.45, hw: 0.2, rh: [20, -30], lh: [24, 8], hn: 0.28, rp: 0.3 }, 'io'],   // knees dip, rear hand drops, rear hip loads back
    [9, { px: 10, py: 89, sp: 0.08, ch: -0.06, tw: 0.95, hw: 1.0, rh: [38, 6], lh: [10, 11], rp: 1, hn: 0.06 }, 'io'],        // legs + rear hip drive up through the fist
    [11, { px: 11, py: 90, sp: 0.06, ch: -0.06, tw: 1.0, hw: 1.05, rh: [40, 10], lh: [10, 11], rp: 1, hn: 0.04 }, 'l'],
    [19, { px: 3, py: 86, sp: 0.12, tw: 0.5, hw: 0.45, rh: [26, 10], rp: 0.6 }, 'io'],
    [28, null, 'io']
  ]);

  /* ===== kicks (rear leg roundhouse, support foot pivots, torso counter-leans) ===== */
  // kicks: the hips travel forward over the standing (lead) foot so the body balances on it at extension
  def('LKICK', G, [
    [0, null],
    [4, { px: 4, py: 84, sp: 0.1, tw: 0.32, hw: 0.35, rw: 1, rf: [-26, 18], rt: 0.3, lp: 0.35, rh: [6, -8], lh: [23, 9] }, 'io'],
    [8, { px: 16, py: 86, sp: -0.04, tw: 0.8, hw: 1.0, rw: 1, rf: [30, 40], rt: 0.6, rh: [-8, -32], lh: [20, 11], lp: 0.65 }, 'io'],
    [11, { px: 26, py: 87, sp: -0.22, ch: -0.04, tw: 1.0, hw: 1.2, rw: 1, rf: [75, 33], rt: 1, rh: [-26, -44], lh: [15, 13], lp: 0.75, hn: 0.24 }, 'o'],
    [13, { px: 26, py: 87, sp: -0.25, ch: -0.04, tw: 1.0, hw: 1.2, rw: 1, rf: [77, 31], rt: 1, rh: [-27, -44], lh: [15, 13], lp: 0.75, hn: 0.24 }, 'l'],
    [20, { px: 10, py: 85, sp: -0.04, tw: 0.5, hw: 0.6, rw: 1, rf: [16, 28], rt: 0.4, rh: [8, -16], lp: 0.45 }, 'io'],
    [25, { px: 1, py: 85, sp: 0.1, tw: 0.25, hw: 0.3, rw: 0.6, rf: [-22, 9], rh: [10, 0], lp: 0.1 }, 'io'],
    [30, null, 'io']
  ]);
  def('BKICK', G, [
    [0, null],
    [5, { px: 4, py: 84, sp: 0.06, tw: 0.32, hw: 0.35, rw: 1, rf: [-26, 20], rt: 0.3, lp: 0.35, rh: [4, -12] }, 'io'],
    [11, { px: 18, py: 88, sp: -0.2, tw: 0.8, hw: 1.1, rw: 1, rf: [34, 66], rt: 0.6, rh: [-30, -40], lh: [18, 13], lp: 0.75 }, 'o'],
    [14, { px: 30, py: 89, sp: -0.32, ch: -0.06, tw: 1.0, hw: 1.3, rw: 1, rf: [84, 84], rt: 1, rh: [-42, -42], lh: [16, 15], lp: 0.85, hn: 0.3 }, 'o'],
    [16, { px: 30, py: 89, sp: -0.34, ch: -0.06, tw: 1.0, hw: 1.3, rw: 1, rf: [86, 86], rt: 1, rh: [-43, -42], lh: [16, 15], lp: 0.85, hn: 0.3 }, 'l'],
    [24, { px: 10, py: 86, sp: -0.14, tw: 0.6, hw: 0.7, rw: 1, rf: [22, 40], rt: 0.4, rh: [-6, -20], lp: 0.45 }, 'io'],
    [31, { px: 1, py: 85, sp: 0.08, tw: 0.3, hw: 0.3, rw: 0.6, rf: [-22, 10], rh: [10, 0], lp: 0.1 }, 'io'],
    [37, null, 'io']
  ]);
  def('HKICK', G, [
    [0, null],
    [6, { px: 1, py: 81, sp: 0.1, tw: 0.3, hw: 0.2, rp: 0.85, rh: [9, -6], lh: [24, 9] }, 'io'],                         // load
    [12, { px: 6, py: 86, sp: -0.12, tw: 0.75, hw: 0.95, rw: 1, rf: [12, 52], rt: 0.5, rh: [-24, -34], lh: [18, 13], lp: 0.7 }, 'o'],
    [18, { px: 6, py: 91, sp: -0.62, ch: -0.1, tw: 1.0, hw: 1.5, rw: 1, rf: [72, 148], rt: 1, rh: [-46, -28], lh: [13, 17], lp: 1, hn: 0.32 }, 'o'],
    [21, { px: 6, py: 91, sp: -0.66, ch: -0.1, tw: 1.0, hw: 1.5, rw: 1, rf: [74, 150], rt: 1, rh: [-47, -28], lh: [13, 17], lp: 1, hn: 0.32 }, 'l'],
    [31, { px: 5, py: 87, sp: -0.3, tw: 0.7, hw: 0.8, rw: 1, rf: [30, 66], rt: 0.5, rh: [-16, -26], lp: 0.55 }, 'io'],
    [39, { px: 1, py: 85, sp: 0.06, tw: 0.35, hw: 0.35, rw: 0.7, rf: [-18, 14], rh: [8, -2], lp: 0.15 }, 'io'],
    [47, null, 'io']
  ]);
  def('KNEE', G, [
    [0, null],
    [4, { px: 3, py: 84, sp: 0.22, tw: 0.4, hw: 0.3, rw: 1, rf: [-20, 16], lh: [44, 6], rh: [40, 3], hn: 0.25 }, 'io'],     // reach for the head
    [9, { px: 11, py: 90, sp: -0.14, ch: 0.04, tw: 0.7, hw: 0.8, rw: 1, rf: [22, 64], rt: 0.8, lh: [34, -8], rh: [31, -10], lp: 0.8, hn: 0.3 }, 'o'], // pull down, drive hips through
    [13, { px: 12, py: 91, sp: -0.16, ch: 0.04, tw: 0.72, hw: 0.85, rw: 1, rf: [24, 66], rt: 0.8, lh: [33, -10], rh: [30, -12], lp: 0.8, hn: 0.3 }, 'l'],
    [21, { px: 6, py: 86, sp: 0.06, tw: 0.4, hw: 0.4, rw: 1, rf: [-6, 26], rt: 0.3, lh: [28, 6], rh: [17, 3], lp: 0.3 }, 'io'],
    [30, null, 'io']
  ]);

  /* ===== grappling ===== */
  def('GRAB', G, [
    [0, null],
    [4, { px: 5, py: 83, sp: 0.26, tw: 0.4, lh: [50, 6], rh: [45, 3], hn: 0.25 }, 'o'],
    [8, { px: 8, py: 82, sp: 0.3, tw: 0.45, lh: [56, 6], rh: [52, 4], hn: 0.25 }, 'l'],
    [16, { px: -4, py: 84, sp: 0.08, tw: 0.3, lh: [36, 8], rh: [26, 6] }, 'io'],   // recover: hips settle back over the feet after the reach
    [26, null, 'io']
  ]);
  var CL = P.CLINCH = ext(G, { px: 6, py: 84, sp: 0.3, ch: 0.1, tw: 0.5, hw: 0.3, hn: 0.3, lh: [41, -3], rh: [38, -5], rp: 0.4 });
  var CLD = P.CLINCHED = ext(G, { px: -3, py: 78, sp: 0.62, ch: 0.16, tw: 0.4, hw: 0.3, hn: 0.42, lh: [30, -22], rh: [26, -21], rp: 0.5, lp: 0.1 });
  def('CLINCH', CL, [[0, null]]);
  def('CLINCHED', CLD, [[0, null]]);
  function clinchMoves(pre, base) {
    def(pre + 'CKNEE', base, [
      [0, null],
      [4, { px: base.px - 2, sp: base.sp + 0.06, rw: 1, rf: [-24, 18], rt: 0.3 }, 'io'],
      [8, { px: base.px + 6, py: base.py + 5, sp: base.sp - 0.25, hw: 0.9, rw: 1, rf: [18, 54], rt: 0.8, lp: 0.7, lh: [base.lh[0] - 4, base.lh[1] - 12], rh: [base.rh[0] - 4, base.rh[1] - 12] }, 'o'],
      [10, { px: base.px + 7, py: base.py + 5, sp: base.sp - 0.26, hw: 0.9, rw: 1, rf: [20, 56], rt: 0.8, lp: 0.7, lh: [base.lh[0] - 4, base.lh[1] - 13], rh: [base.rh[0] - 4, base.rh[1] - 13] }, 'l'],
      [17, { rw: 1, rf: [-14, 20], rt: 0.3 }, 'io'],
      [23, null, 'io']
    ]);
    def(pre + 'CELBOW', base, [
      [0, null],
      [3, { tw: 0.1, rh: [2, 14], re: 1, rr: 0.8, sp: base.sp - 0.05 }, 'io'],
      [7, { tw: 1.15, hw: 0.7, rh: [24, 13], re: 1, rr: 0.62, sp: base.sp + 0.08, px: base.px + 4, rp: 1 }, 'o'],
      [9, { tw: 1.2, hw: 0.7, rh: [25, 12], re: 1, rr: 0.62, sp: base.sp + 0.08, px: base.px + 4, rp: 1 }, 'l'],
      [22, null, 'io']
    ]);
    def(pre + 'CHIT', base, [
      [0, null],
      [2, { sp: base.sp + 0.22, ch: base.ch + 0.1, hn: base.hn + 0.25, py: base.py - 5, px: base.px - 3 }, 'o'],
      [14, null, 'io']
    ]);
  }
  clinchMoves('A_', CL); clinchMoves('D_', CLD);
  def('CTRIP', CL, [
    [0, null],
    [6, { px: 12, py: 80, sp: 0.36, tw: 1.0, hw: 0.9, rw: 1, rf: [36, 9], rt: 0.3, lh: [38, -10], rh: [44, -14] }, 'o'],
    [12, { px: 14, py: 76, sp: 0.45, tw: 1.2, hw: 1.1, rw: 1, rf: [44, 8], lh: [36, -20], rh: [46, -24] }, 'io']
  ]);
  def('CBREAK', CL, [
    [0, null],
    [5, { px: -4, py: 84, sp: 0.1, tw: 0.3, lh: [46, -2], rh: [42, -4], hn: 0.2 }, 'o'],
    [16, G, 'io']
  ]);
  // the shoot: level change, a penetration step (the lead foot lifts and lands deep), the rear knee drops and the trailing foot is dragged behind
  def('SHOOT', G, [
    [0, null],
    [6, { px: 2, py: 62, sp: 0.46, ch: 0.04, tw: 0.4, lh: [27, -9], rh: [19, -11], hn: -0.1, rp: 0.6 }, 'io'],            // level change
    [9, { px: 8, py: 54, sp: 0.66, ch: 0.04, tw: 0.4, lw: 1, lf: [30, 22], rw: 1, rf: [-40, 8], lh: [34, -26], rh: [28, -24], hn: -0.3, rp: 0.9 }, 'io'],  // lead knee drives, foot in the air
    [12, { px: 16, py: 42, sp: 0.88, ch: 0.04, tw: 0.4, lw: 1, lf: [40, 7], lp: 0, rw: 1, rf: [-48, 6], rp: 1, lh: [42, -42], rh: [36, -38], hn: -0.55 }, 'o'], // penetration step lands
    [22, { px: 22, py: 40, sp: 1.0, ch: 0.04, tw: 0.4, lw: 1, lf: [42, 7], rw: 1, rf: [-58, 6], rp: 1, lh: [48, -46], rh: [43, -42], hn: -0.6 }, 'l'],
    [34, { px: 8, py: 64, sp: 0.5, tw: 0.3, lw: 0.6, lf: [30, 7], rw: 0.6, rf: [-34, 7], lh: [30, -6], rh: [22, -6], hn: -0.1 }, 'io'],
    [48, null, 'io']
  ]);
  var SPR = ext(G, { px: -26, py: 25, sp: 1.28, ch: 0.05, tw: 0.4, hn: -0.35, lw: 1, lf: [-62, 6], rw: 1, rf: [-92, 6], lp: 1, rp: 1, lh: [36, -40], rh: [30, -38], lk: 1, rk: 1 });
  def('SPRAWL', G, [
    [0, null],
    [5, { px: -14, py: 42, sp: 1.0, tw: 0.4, hn: -0.2, lw: 1, lf: [-30, 7], rw: 1, rf: [-70, 7], lp: 0.8, rp: 1, lh: [40, -50], rh: [36, -46] }, 'o'],
    [10, SPR, 'o'],
    [24, SPR],
    [36, null, 'io']
  ]);
  var SHOTP = K.SHOOT.keys[3].p;
  def('STUFFED', SHOTP, [
    [0, null],
    [8, { px: 10, py: 18, sp: 1.38, lw: 1, lf: [-16, 6], rw: 1, rf: [-52, 6], lh: [50, -26], rh: [44, -24], hn: -0.5 }, 'o'],
    [28, { px: 8, py: 18, sp: 1.35, lw: 1, lf: [-14, 6], rw: 1, rf: [-50, 6], lh: [46, -20], rh: [40, -18], hn: -0.4 }],
    [38, { px: 2, py: 60, sp: 0.5, lw: 0.5, lf: [20, 7], rw: 0.5, rf: [-30, 7], lh: [28, -4], rh: [20, -4], hn: 0 }, 'io'],
    [44, G, 'io']
  ]);

  /* ===== ground: top is mounted over the bottom fighter ===== */
  var GT = P.GTOP = ext(G, { px: 18, py: 36, sp: 0.32, ch: 0.1, tw: 0.3, hw: 0.2, hn: 0.25, lh: [28, -6], rh: [18, -2],
    lw: 1, lf: [-6, 8], rw: 1, rf: [-14, 8], lp: 0.9, rp: 0.9, lt: 0, rt: 0 });
  def('GTOP', GT, [[0, null]]);
  def('GNP', GT, [
    [0, null],
    [5, { py: 42, sp: 0.18, tw: 0.15, rh: [8, 32], re: -1, lh: [30, -14], hn: 0.1 }, 'io'],                         // posture up, cock
    [9, { py: 36, sp: 0.78, ch: 0.12, tw: 1.0, hw: 0.5, rh: [40, -60], re: -1, lh: [26, -26], hn: 0.4 }, 'o'],     // drop the weight in
    [11, { py: 35, sp: 0.8, ch: 0.12, tw: 1.02, hw: 0.5, rh: [41, -62], re: -1, lh: [26, -26], hn: 0.4 }, 'l'],
    [24, null, 'io']
  ]);
  // weapon ground strikes: the weapon hand chambers high behind the head and chops down (bottle, pommel, haft)
  def('GNP_WR', GT, [
    [0, null],
    [5, { py: 44, sp: 0.05, tw: -0.2, rh: [-10, 44], re: 1, ru: 0.8, w1: 1.2, lh: [30, -14], hn: 0.1 }, 'io'],
    [9, { py: 36, sp: 0.75, ch: 0.12, tw: 0.9, hw: 0.5, rh: [44, -52], re: -1, w1: 0.2, lh: [26, -26], hn: 0.4 }, 'o'],
    [11, { py: 35, sp: 0.78, ch: 0.12, tw: 0.95, hw: 0.5, rh: [45, -55], re: -1, w1: 0.1, lh: [26, -26], hn: 0.4 }, 'l'],
    [24, null, 'io']
  ]);
  def('GNP_WL', GT, [
    [0, null],
    [5, { py: 44, sp: 0.05, tw: 0.3, lh: [-6, 46], le: 1, lu: 0.8, w1: 1.2, rh: [20, -10], hn: 0.1 }, 'io'],
    [9, { py: 36, sp: 0.75, ch: 0.12, tw: -0.5, hw: -0.3, lh: [46, -52], le: -1, w1: 0.2, rh: [22, -22], hn: 0.4 }, 'o'],
    [11, { py: 35, sp: 0.78, ch: 0.12, tw: -0.55, hw: -0.3, lh: [47, -55], le: -1, w1: 0.1, rh: [22, -22], hn: 0.4 }, 'l'],
    [24, null, 'io']
  ]);
  def('GUPT', GT, [
    [0, null],
    [10, { px: 6, py: 56, sp: 0.4, lw: 1, lf: [16, 7], rw: 1, rf: [-26, 7], lp: 0, rp: 0.5, lh: [30, 0], rh: [20, 0] }, 'io'],
    [20, { px: 0, py: 80, sp: 0.2, lw: 0.4, lf: [22, 7], rw: 0.4, rf: [-26, 7], lh: [27, 6], rh: [14, 4] }, 'io'],
    [28, G, 'io']
  ]);
  // bottom: lying on the back, head away from the top fighter (+x is toward the top fighter)
  var GB = P.GBOT = ext(G, { px: 30, py: 11, sp: -1.5, ch: -0.02, tw: 0.3, hw: 0.5, hn: 0.15, lh: [10, 22], rh: [2, 18], le: 1, re: 1,
    lw: 1, lf: [62, 32], rw: 1, rf: [70, 18], lp: 0, rp: 0, lt: 0.6, rt: 0.6, lk: -1, rk: -1 });
  def('GBOT', GB, [[0, null]]);
  def('GCOVER', GB, [[0, null], [3, { lh: [6, 18], rh: [-2, 16], hn: 0.35, le: 1, re: 1, lr: 0.8, rr: 0.8 }, 'o']]);
  def('GHIT', GB, [[0, null], [2, { hn: -0.25, ch: -0.1, lh: [-6, 26], rh: [-16, 16], lf: [56, 40] }, 'o'], [14, null, 'io']]);
  def('GSCRAM', GB, [[0, null], [6, { px: 26, py: 20, sp: -1.0, ch: 0.1, hn: 0.4, rh: [-30, -26], re: 1, lh: [24, 8], lf: [56, 10], rf: [44, 24] }, 'o'], [14, null, 'io']]);
  def('GSHRIMP', GB, [[0, null], [7, { px: 18, py: 20, sp: -1.3, hw: 0.9, hn: 0.3, lf: [52, 8], rf: [66, 14], lh: [24, 4], rh: [16, 0] }, 'o'], [18, null, 'io']]);
  def('GUPB', GB, [
    [0, null],
    [10, { px: 16, py: 22, sp: -0.45, ch: 0.06, hn: 0.3, rh: [-34, -46], re: 1, lh: [22, 4], le: -1, lf: [44, 8], rf: [30, 14], lk: 1, rk: 1 }, 'io'], // sit up, post
    [22, { px: 4, py: 44, sp: 0.32, hn: 0.2, rh: [-6, -48], lh: [24, 4], le: -1, re: -1, lw: 1, lf: [26, 7], rf: [-26, 7], rw: 1, lk: 1, rk: 1, rp: 0.9 }, 'io'],
    [30, { px: 0, py: 76, sp: 0.22, lw: 0.4, rw: 0.4, lf: [24, 7], rf: [-26, 7], lk: 1, rk: 1, le: -1, re: -1, lh: [24, 6], rh: [12, 4] }, 'io'],
    [36, G, 'io']
  ]);
  // takedowns
  def('TDA', G, [
    [0, SHOTP],
    [8, { px: 24, py: 54, sp: 0.85, tw: 0.4, lw: 1, lf: [36, 7], rw: 1, rf: [-30, 7], rp: 0.8, lh: [44, -48], rh: [40, -44], hn: -0.5 }, 'io'], // lift / drive
    [20, { px: 26, py: 40, sp: 0.75, tw: 0.4, lw: 1, lf: [20, 7], rw: 1, rf: [-24, 7], rp: 1, lp: 0.8, lh: [44, -40], rh: [36, -36], hn: -0.2 }, 'io'],
    [28, ext(GT, { py: 32, sp: 0.5 }), 'o'],
    [34, GT, 'io']
  ]);
  def('TDA_TRIP', CL, [
    [0, K.CTRIP.keys[2].p],
    [10, { px: 20, py: 60, sp: 0.6, tw: 1.0, lw: 1, lf: [30, 7], rw: 1, rf: [-20, 7], lh: [40, -30], rh: [44, -34] }, 'io'],
    [22, ext(GT, { py: 32, sp: 0.5 }), 'io'],
    [34, GT, 'io']
  ]);
  var TDDLAND = ext(GB, { sp: -1.56, hn: 0.4, lh: [-20, 16], rh: [-30, 4], le: 1, re: 1, lf: [56, 44], rf: [64, 30] });
  def('TDD', G, [
    [0, null],
    [6, { px: -4, py: 90, sp: -0.25, ch: -0.1, hn: -0.2, lw: 1, lf: [24, 24], rw: 1, rf: [4, 22], lh: [30, 20], rh: [10, 24], lk: 1, rk: 1 }, 'o'],
    [14, { px: 2, py: 70, sp: -0.75, hn: 0.0, lw: 1, lf: [46, 50], rw: 1, rf: [36, 40], lh: [-4, 30], rh: [-18, 26], le: 1, re: 1 }, 'i'],
    [22, TDDLAND, 'i'],
    [26, ext(TDDLAND, { sp: -1.44, py: 14, hn: 0.55 }), 'o'],
    [34, GB, 'io']
  ]);
  def('TDD_TRIP', CLD, [
    [0, null],
    [8, { px: -6, py: 70, sp: 0.1, hn: 0.0, lw: 1, lf: [10, 20], rw: 1, rf: [-10, 7], lh: [20, 20], rh: [0, 24] }, 'io'],
    [16, { px: 6, py: 44, sp: -0.7, lw: 1, lf: [46, 40], rw: 1, rf: [30, 30], lh: [-4, 30], rh: [-18, 26], le: 1, re: 1 }, 'i'],
    [22, TDDLAND, 'i'],
    [26, ext(TDDLAND, { sp: -1.44, py: 14, hn: 0.55 }), 'o'],
    [34, GB, 'io']
  ]);

  /* ===== hit reactions ===== */
  def('HITH', G, [
    [0, null],
    [2, { px: -6, py: 85, sp: -0.08, ch: -0.16, hn: -0.6, tw: 0.32, lh: [20, 12], rh: [7, 8] }, 'o'],    // head snaps away from impact
    [6, { px: -7, py: 84, sp: -0.02, ch: -0.06, hn: -0.28, tw: 0.25, lh: [22, 9], rh: [9, 6] }, 'io'],
    [15, null, 'io']
  ]);
  def('HITH_UP', G, [
    [0, null],
    [2, { px: -5, py: 88, sp: -0.12, ch: -0.2, hn: -0.85, tw: 0.25, lh: [22, 14], rh: [9, 10] }, 'o'],   // chin driven up
    [6, { px: -6, py: 86, sp: -0.04, hn: -0.4, lh: [22, 10], rh: [9, 6] }, 'io'],
    [15, null, 'io']
  ]);
  def('HITHH', G, [
    [0, null],
    [2, { px: -9, py: 82, sp: -0.24, ch: -0.22, hn: -0.78, tw: 0.5, lh: [26, -4], rh: [-3, -2], rp: 0.7 }, 'o'],
    [8, { px: -11, py: 76, sp: -0.1, ch: -0.06, hn: -0.36, tw: 0.35, lh: [22, 0], rh: [6, -2], rp: 0.4 }, 'io'],      // legs dip
    [16, { px: -6, py: 82, sp: 0.06, hn: 0.05, lh: [24, 4], rh: [12, 2] }, 'io'],
    [23, null, 'io']
  ]);
  def('STAG', G, [
    [0, null],
    [2, { px: -8, py: 80, sp: -0.3, ch: -0.22, hn: -0.85, tw: 0.5, lh: [30, -18], rh: [18, -20], rp: 0.6 }, 'o'],   // rear hand stays in front of the body as it drops (no elbow swing through the shoulder)
    [10, { px: -8, py: 66, sp: -0.08, ch: 0, hn: -0.3, tw: 0.4, lh: [24, -34], rh: [12, -38], lk: 1 }, 'io'],               // knees go
    [18, { px: -4, py: 74, sp: 0.18, hn: 0.35, tw: 0.3, lh: [22, -26], rh: [8, -30] }, 'io'],                              // head drops
    [28, { px: -2, py: 82, sp: 0.12, hn: 0.2, lh: [22, 0], rh: [10, 0] }, 'io'],
    [36, null, 'io']
  ]);
  def('HITB', G, [
    [0, null],
    [2, { px: -4, py: 76, sp: 0.56, ch: 0.26, hn: 0.42, tw: 0.4, lh: [20, -30], rh: [15, -40], rp: 0.5 }, 'o'],          // fold over
    [11, { px: -5, py: 70, sp: 0.62, ch: 0.28, hn: 0.48, tw: 0.4, lh: [18, -32], rh: [14, -42], rp: 0.5 }, 'io'],
    [18, { px: -2, py: 80, sp: 0.36, ch: 0.12, hn: 0.3, lh: [24, -6], rh: [14, -14] }, 'io'],
    [24, null, 'io']
  ]);
  def('HITL', G, [
    [0, null],
    [2, { px: -3, py: 77, sp: 0.2, hn: 0.2, lw: 0.75, lf: [14, 22], lk: 1, lh: [36, 0], rh: [-6, -12], lp: 0 }, 'o'],         // lead leg swept, buckles
    [8, { px: -4, py: 74, sp: 0.22, hn: 0.24, lw: 0.35, lf: [20, 12], lh: [32, 2], rh: [2, -6] }, 'io'],
    [20, null, 'io']
  ]);

  /* ===== knockdowns / KO ===== */
  var LIE = ext(GB, { px: -30, py: 11, sp: -1.53, hn: 0.15, lh: [-18, 8], rh: [-34, -2], le: -1, re: -1, lf: [38, 20], rf: [30, 8], lk: 1, rk: 1, lt: 0.5, rt: 0.6 });
  P.LIE = LIE;
  def('KD', G, [
    [0, null],
    [2, { px: -6, sp: -0.32, ch: -0.2, hn: -0.75, lh: [30, 0], rh: [16, -2] }, 'o'],
    [7, { px: -14, py: 60, sp: -0.38, ch: -0.1, hn: -0.4, lw: 1, lf: [22, 7], rw: 1, rf: [-12, 7], lh: [18, -30], rh: [-6, -34], lp: 0, rp: 0 }, 'i'], // knees buckle
    [14, { px: -26, py: 22, sp: -0.9, hn: -0.15, lw: 1, lf: [22, 24], rw: 1, rf: [8, 13], lh: [-14, 12], rh: [-34, 2], le: -1, re: -1, lt: 0.5, rt: 0.5 }, 'i'], // butt hits
    [22, ext(LIE, { lf: [32, 34], rf: [22, 22], hn: 0.3 }), 'i'],                                                          // back hits
    [26, ext(LIE, { sp: -1.42, py: 13, lf: [34, 26], rf: [26, 16], hn: 0.45 }), 'o'],                                       // bounce
    [34, LIE, 'io'],
    [38, LIE]
  ]);
  def('KD_BODY', G, [
    [0, null],
    [3, { px: -4, py: 72, sp: 0.62, ch: 0.28, hn: 0.45, lh: [18, -32], rh: [12, -42] }, 'o'],
    [12, { px: -6, py: 34, sp: 0.75, ch: 0.25, hn: 0.4, lw: 1, lf: [20, 6], rw: 1, rf: [-30, 6], lp: 1, rp: 1, lh: [22, -40], rh: [14, -44] }, 'i'],  // to the knees
    [20, { px: -16, py: 22, sp: -0.4, hn: 0.2, lw: 1, lf: [26, 18], rw: 1, rf: [14, 10], lh: [6, -12], rh: [-18, -16], le: 1, re: 1 }, 'io'],
    [30, LIE, 'io'], [38, LIE]
  ]);
  def('DOWN', LIE, [[0, null], [40, { sp: -1.5, hn: 0.25, lf: [40, 22] }, 'io'], [80, { px: -26, sp: -1.35, hn: 0.35, lf: [40, 18] }, 'io']]);
  def('KDUP', LIE, [
    [0, ext(LIE, { px: -26, sp: -1.35, hn: 0.35, lf: [40, 18] })],
    [12, { px: -16, py: 22, sp: -0.42, ch: 0.08, hn: 0.3, rh: [-36, -46], re: 1, lh: [22, 2], le: -1, lf: [40, 8], rf: [24, 14] }, 'io'],
    [24, { px: -6, py: 44, sp: 0.34, hn: 0.22, rh: [-8, -50], lh: [26, 2], le: -1, re: -1, lw: 1, lf: [24, 7], rw: 1, rf: [-26, 7], rp: 0.9, lt: 0, rt: 0 }, 'io'],
    [34, { px: -2, py: 78, sp: 0.22, lw: 0.4, rw: 0.4, lf: [24, 7], rf: [-26, 7], le: -1, re: -1, lh: [24, 6], rh: [12, 4], lt: 0, rt: 0 }, 'io'],
    [42, G, 'io']
  ]);
  var KOL = ext(LIE, { px: -36, py: 11, sp: -1.56, hn: 0.25, lh: [-44, 4], rh: [-26, -8], lf: [44, 8], rf: [36, 6], lt: 0.7, rt: 0.7 });
  def('KO', G, [
    [0, null],
    [2, { px: -5, sp: -0.25, ch: -0.25, hn: -0.95, lh: [30, 4], rh: [18, -4] }, 'o'],                                       // lights out
    [6, { px: -6, py: 80, sp: -0.2, hn: -0.6, lh: [16, -48], rh: [8, -50], le: -1, re: -1, lr: 1, rr: 1 }, 'io'],           // arms go limp
    [13, { px: -10, py: 52, sp: -0.32, hn: -0.25, lw: 1, lf: [28, 7], rw: 1, rf: [-4, 7], lp: 0, rp: 0, lh: [6, -50], rh: [-14, -48], le: -1, re: -1 }, 'i'],
    [22, { px: -26, py: 20, sp: -1.0, hn: 0.1, lw: 1, lf: [30, 26], rw: 1, rf: [18, 14], lh: [-16, 22], rh: [-34, 10], le: -1, re: -1, lt: 0.5, rt: 0.5 }, 'i'],
    [28, ext(KOL, { lf: [36, 22], rf: [30, 12], hn: 0.35 }), 'i'],
    [32, ext(KOL, { sp: -1.47, py: 13, hn: 0.6, lf: [38, 16], lh: [-40, 12] }), 'o'],
    [40, KOL, 'io']
  ]);
  def('KO_GROUND', GB, [[0, null], [2, { hn: -0.3 }, 'o'], [10, ext(GB, { hn: 0.5, lh: [-30, 10], rh: [-40, -4], lf: [56, 18], rf: [62, 8], lw: 1, rw: 1 }), 'io']]);
  def('WIN', G, [
    [0, null],
    [10, { px: 0, py: 90, sp: -0.06, ch: -0.06, tw: 0.4, hn: -0.25, lh: [22, 62], rh: [-8, 64], le: -1, re: 1, rp: 0.2 }, 'o'],
    [14, { px: 0, py: 91, sp: -0.08, ch: -0.06, tw: 0.4, hn: -0.3, lh: [24, 64], rh: [-10, 66], le: -1, re: 1, rp: 0.2 }, 'io']
  ]);

  /* ===== engine movement / physics poses ===== */
  // dashes are a low skip: both feet leave the floor while the body travels (no planted foot dragging), then land
  def('DASH', G, [[0, null], [2, { px: 4, py: 86, sp: 0.3, tw: 0.3, lh: [30, 6], rh: [18, 2], lw: 1, lf: [34, 20], rw: 1, rf: [-22, 22], rp: 0.8 }, 'o'], [8, { px: 4, py: 87, sp: 0.32, lw: 1, lf: [30, 20], rw: 1, rf: [-14, 22] }, 'io'], [11, { px: 3, py: 86, sp: 0.3, lw: 1, lf: [25, 20], rw: 1, rf: [-24, 21] }, 'io'], [14, { px: 2, py: 83, sp: 0.25, lw: 0, rw: 0 }, 'o'], [17, null, 'io']]);
  def('BDASH', G, [[0, null], [2, { px: -4, py: 87, sp: -0.1, hn: 0.3, lh: [20, 10], rh: [10, 8], lw: 1, lf: [16, 21], rw: 1, rf: [-28, 22], rp: 0.5 }, 'o'], [9, { px: -3, py: 87, sp: -0.02, lw: 1, lf: [20, 20], rw: 1, rf: [-24, 21] }, 'io'], [12, { px: -3, py: 86, sp: 0, lw: 1, lf: [25, 20], rw: 1, rf: [-24, 21] }, 'io'], [15, { px: -2, py: 84, sp: 0.05, lw: 0, rw: 0 }, 'o'], [18, null, 'io']]);
  var AIRP = { px: -6, py: 90, sp: -0.75, ch: -0.15, hn: -0.4, tw: 0.4, lh: [-6, 36], rh: [-30, 24], le: -1, re: 1, lw: 1, rw: 1, lf: [44, 40], rf: [24, 16], lk: 1, rk: 1, lt: 0.5, rt: 0.5 };
  def('AIRHIT', G, [[0, null], [4, AIRP, 'o'], [30, ext(AIRP, { sp: -1.1, lf: [50, 54], rf: [36, 30] }), 'io']]);
  var DZ = { px: -4, py: 80, sp: 0.25, ch: 0.1, hn: 0.45, tw: 0.4, lh: [16, -30], rh: [4, -34], le: -1, re: -1, lr: 0.95, rr: 0.95, lp: 0.2, rp: 0.1 };
  def('DAZED', G, [[0, null], [12, DZ, 'o'], [40, ext(DZ, { px: 3, sp: 0.18, hn: 0.3, tw: 0.1 }), 'io'], [70, ext(DZ, { px: -6, sp: 0.3, hn: 0.5, tw: 0.55 }), 'io'], [100, ext(DZ, { px: 2, sp: 0.2, hn: 0.35 }), 'io'], [130, DZ, 'io']], { loop: [12, 130] });
  // Mercy Bow: hands to the sides, a deep bow held for a beat, rise; the sim flips facing at frame 62 so the last keys are seen from behind-turned
  var BOW = { px: 2, py: 82, sp: 0.85, ch: 0.25, hn: 0.35, tw: 0, lh: [4, -44], rh: [-2, -46], le: 1, re: 1, lf: [10, 0], rf: [-8, 0], lw: 0, rw: 0, lp: 0, rp: 0 };
  var TALL = { px: 0, py: 91, sp: -0.04, ch: -0.04, hn: -0.08, tw: 0.15, lh: [8, -46], rh: [-6, -47], le: 1, re: 1, lf: [12, 0], rf: [-10, 0], lw: 0, rw: 0, lp: 0, rp: 0 };
  def('MERCY', G, [[0, null], [10, TALL, 'io'], [26, BOW, 'io'], [46, BOW], [58, TALL, 'io'], [62, TALL], [80, ext(TALL, { hn: 0.1, tw: 0.3, lh: [14, -40] }), 'io'], [140, ext(TALL, { hn: 0.12, tw: 0.3, lh: [14, -40] }), 'io']]);
  def('FINV', G, [[0, DZ], [20, ext(DZ, { px: -10, sp: -0.4, hn: -0.4, lh: [-10, 30], rh: [-26, 20] }), 'o'], [60, ext(AIRP, { py: 60 }), 'io'], [150, ext(AIRP, { py: 30, sp: -1.4 }), 'io']]);

  /* ---------- move -> pose ---------- */
  function nm(id) { var m = SIM.MOVES[id]; return m ? m.n : ''; }
  var BL_FAST = { HITH: 3, HITHH: 4, STAG: 5, HITB: 4, HITL: 6, DAZED: 8, KD: 4, KO: 4, BSTUN: 2, BSTUNLO: 2, CHIT: 2, GHIT: 2, TDD: 3, STUFFED: 3, SPRAWL: 2 };
  function keyName(id, f) {
    var n = nm(id);
    // character overrides of engine strikes: def.gnp / def.clinch {P, K}; weapon users swing their weapon in GNP by default
    if ((n === 'GNP' || n === 'CKNEE' || n === 'CELBOW') && f && f.ch != null) {
      var D = defOfF(f), ov = D && (n === 'GNP' ? D.gnp : D.clinch && (n === 'CELBOW' ? D.clinch.P : D.clinch.K));
      if (ov && K[D.id + '.' + ov]) return D.id + '.' + ov;
      if (n === 'GNP' && D && D.weapon) return D.weapon.hand === 'R' || D.weapon.kind === 'staff' ? 'GNP_WR' : 'GNP_WL';
    }
    if (n === 'CKNEE' || n === 'CELBOW' || n === 'CHIT') return (f.ctl ? 'A_' : 'D_') + n;
    if (n === 'HITH' && f.vr === 1) return 'HITH_UP';
    if (n === 'KD' && f.vr === 1) return 'KD_BODY';
    if (n === 'TDA' && f.vr === 1) return 'TDA_TRIP';
    if (n === 'TDD' && f.vr === 1) return 'TDD_TRIP';
    if (n === 'KO' && f.vr === 1) return 'KO_GROUND';
    if (n === 'WALK') return 'IDLE';
    return n;
  }

  // idle guard: bouncing on the balls of the feet, hands pawing, breathing
  function defOfF(f) { return f && f.ch != null && MMA.chars ? MMA.chars.get(f.ch) : null; }
  function idlePose(f, t, moving) {
    var ph = (t + f.i * 17) * (Math.PI * 2 / 40);
    var b = Math.sin(ph), b2 = Math.sin(ph * 0.5 + 1.3);
    var D = defOfF(f), G = D && D._stance || P.GUARD, gt = D && D.gait || {};
    if (D && D.idle && D.idle.keys) {   // custom idle cycle (stance deltas, looped over idle.len frames)
      var kn = 'IDLE@' + D.id;
      if (!K[kn]) def(kn, G, D.idle.keys);
      var il = D.idle.len || K[kn].keys[K[kn].keys.length - 1].f || 40;
      G = sample(K[kn], (t + f.i * 17) % il);
      if (D.idle.breathe === false) { var q = ext(G); if (moving) q.sp += (gt.lean != null ? gt.lean : 0.03) * (moving > 0 ? 1 : -0.6); return q; }
    }
    var o = ext(G);
    o.py = G.py + b * (moving ? 1.2 : 2.2) - (f.sta < 300 ? 3 : 0);
    o.sp = G.sp + b2 * 0.025 + (f.sta < 300 ? 0.08 : 0);
    o.lh = [G.lh[0] + b2 * 3, G.lh[1] - b * 1.5 - (f.sta < 300 ? 8 : 0)];
    o.rh = [G.rh[0] + Math.sin(ph * 0.5) * 1.2, G.rh[1] - b * 1.2 - (f.sta < 300 ? 6 : 0)];
    o.rp = G.rp + b * 0.12;
    o.hn = G.hn + b * 0.02;
    o.tw = G.tw + b2 * 0.04;
    if (moving) {
      o.sp += (gt.lean != null ? gt.lean : 0.03) * (moving > 0 ? 1 : -0.6);
      // gait: during a step the body rises and the hips shift over the planted foot, the shoulders counter-rotate
      if (f.stF) {
        var u = Math.min(1, (f.stT + 0.5) / 8), arc = Math.sin(u * Math.PI);
        o.py += arc * (gt.bob != null ? gt.bob : 2.2) - (1 - arc) * 0.8;
        o.px += (f.stF === 1 ? -1 : 1) * ((gt.sway != null ? gt.sway : 2.5) + 6) * arc;   // over the planted foot (rear when the lead steps), whichever way they walk
        o.tw += (f.stF === 1 ? 0.08 : -0.08) * arc; o.hw += (f.stF === 1 ? -0.1 : 0.1) * arc;
        o.lh = [o.lh[0] + (f.stF === 1 ? 2 : -1) * arc, o.lh[1]]; o.rh = [o.rh[0] + (f.stF === 1 ? -1 : 2) * arc, o.rh[1]];
      } else o.py -= 0.8;
    }
    return o;
  }
  function wobble(o, a, freq, t0, t) {
    if (t <= t0) return;
    var k = Math.exp(-(t - t0) / 6) * Math.sin((t - t0) * freq) * a;
    o.hn += k; o.lh = [o.lh[0], o.lh[1] + k * 18]; o.rh = [o.rh[0] - k * 10, o.rh[1] + k * 12];
  }

  var RET = { BLOCK: 1, BLOCKLO: 1, DUCK: 1, HITH: 1, HITHH: 1, HITB: 1, HITL: 1, STAG: 1, DASH: 1, BDASH: 1, SLIP: 1, WALK: 1 };
  var SIGNK = { le: 1, re: 1, lk: 1, rk: 1, lw: 1, rw: 1 };
  function retarget(o, st) {
    var G0 = P.GUARD, i, k;
    for (i = 0; i < NUM.length; i++) { k = NUM[i]; if (st[k] !== G0[k] && typeof st[k] === 'number') o[k] = SIGNK[k] ? st[k] : (o[k] || 0) + st[k] - (G0[k] || 0); }
    for (i = 0; i < VEC.length; i++) { k = VEC[i]; if (st[k] && G0[k] && o[k] && (st[k][0] !== G0[k][0] || st[k][1] !== G0[k][1])) o[k] = [o[k][0] + st[k][0] - G0[k][0], o[k][1] + st[k][1] - G0[k][1]]; }
    if (o.hn != null) o.hn = Math.max(-1.0, Math.min(0.95, o.hn));   // stance offset + reaction must stay within a human neck range
  }
  function rawPose(id, mqf, f, s) {
    var n = keyName(id, f), mf = mqf / 4;
    var t = s ? s.frame : 0;
    if (n === 'IDLE') return idlePose(f, t, id === M.WALK ? (f.vx * f.face > 0 ? 1 : -1) : 0);
    var k = K[n];
    if (!k) return idlePose(f, t, 0);
    if (k.opt.loop && mf > k.opt.loop[1]) mf = k.opt.loop[0] + (mf - k.opt.loop[0]) % (k.opt.loop[1] - k.opt.loop[0]);
    var o = ext(sample(k, mf));
    // engine guard-family poses (block, hit reactions, dash...) are authored over GUARD: shift them onto the character's own stance
    if (RET[n] && f && f.ch != null) { var Dd = defOfF(f), st = Dd && Dd._stance; if (st) retarget(o, st); }
    if (n === 'CLINCH' || n === 'CLINCHED') {
      var sw = Math.sin((t + f.i * 11) * 0.09);
      o.px += sw * 2; o.sp += sw * 0.03; o.py += Math.sin(t * 0.13) * 1;
    } else if (n === 'GTOP' || n === 'GBOT' || n === 'GCOVER') {
      var br = Math.sin((t + f.i * 9) * 0.1);
      o.sp += br * 0.02; o.py += br * 0.6;
    } else if (n === 'KO') wobble(o, 0.22, 1.25, 28, mf);
    else if (n === 'KD') wobble(o, 0.14, 1.3, 22, mf);
    else if (n === 'DOWN') o.sp += Math.sin(mf * 0.15) * 0.015;
    else if (n === 'WIN' && mf > 14) {
      var w = Math.sin((mf - 14) * 0.12);
      o.lh = [o.lh[0], o.lh[1] + w * 3]; o.rh = [o.rh[0], o.rh[1] - w * 3]; o.py += w * 1;
    }
    return o;
  }

  /* pose params for fighter f in state s (blends from the previous move over a few frames) */
  P.params = function (f, s) {
    var cur = rawPose(f.move, f.mq, f, s);
    var bl = BL_FAST[nm(f.move)] || 4;
    var bt = f.bq / (bl * 4);
    if (bt < 1 && f.pm !== undefined) {
      var prev = rawPose(f.pm, f.pq, f, s);
      var dr = (prev.rot || 0) - (cur.rot || 0);
      if (dr > Math.PI || dr < -Math.PI) { prev = ext(prev); prev.rot = (cur.rot || 0) + (dr - Math.round(dr / (Math.PI * 2)) * Math.PI * 2); }   // blend out of a spin the short way
      cur = lerpPose(prev, cur, EASE.io(bt));
    }
    return cur;
  };

  /* ---------- skeleton solve ---------- */
  function ik(ax, ay, tx, ty, l1, l2, sgn, out) {
    var dx = tx - ax, dy = ty - ay, d = Math.sqrt(dx * dx + dy * dy) || 0.001;
    var dd = Math.max(Math.abs(l1 - l2) + 0.5, Math.min(l1 + l2 - 0.05, d));
    var base = Math.atan2(dy, dx);
    var c = (l1 * l1 + dd * dd - l2 * l2) / (2 * l1 * dd);
    c = c > 1 ? 1 : c < -1 ? -1 : c;
    var A = Math.acos(c), ang = base + sgn * A;
    if (sgn > -1 && sgn < 1) {   // continuous bend side (le/re/lk/rk between keys): the limb straightens as it switches sides, lengths kept
      ang = base + sgn * A;
      out.ex = ax + Math.cos(ang) * l1; out.ey = ay + Math.sin(ang) * l1;
      var hx = tx - out.ex, hy = ty - out.ey, hl = Math.sqrt(hx * hx + hy * hy) || 1;
      out.hx = out.ex + hx / hl * l2; out.hy = out.ey + hy / hl * l2;
      return out;
    }
    out.ex = ax + Math.cos(ang) * l1; out.ey = ay + Math.sin(ang) * l1;
    out.hx = ax + Math.cos(base) * dd; out.hy = ay + Math.sin(base) * dd;
    return out;
  }
  function bend(v) { return !v ? 1 : v > 1 ? 1 : v < -1 ? -1 : v; }   // unset (0) keeps the default +1 side
  P.ik = ik;

  // footwork: planted foot positions (local) from the sim's stepping state
  function footLocal(f, which, s) {
    var FXs = FX, face = f.face;
    var planted = which === 1 ? f.fL : f.fR;
    var Db = defOfF(f), sc = (Db && Db.body && Db.body.sc) || 1;   // the skeleton is drawn scaled by sc: world offsets must be unscaled to stay planted
    var x = (planted - f.x) / FXs * face / sc, lift = 0;
    if (f.stF === which) {
      var sw = f.sw || 24, dL = f.x + face * sw * FXs, dR = f.x - face * (sw + 3) * FXs, ld = f.vx * 8, lm = sw * FXs / 2;
      var tgt = (which === 1 ? dL : dR) + (ld > lm ? lm : ld < -lm ? -lm : ld);
      var t = Math.min(1, (f.stT + 0.5) / 8);
      var e = t * t * (3 - 2 * t);
      var from = (f.stA - f.x) / FXs * face / sc, to = (tgt - f.x) / FXs * face / sc;
      x = from + (to - from) * e;
      lift = Math.sin(t * Math.PI) * 7;
    }
    return [x, lift];
  }

  P.solve = function (f, s, prm) {
    var p = prm || P.params(f, s);
    var J = { p: p };
    var sin = Math.sin, cos = Math.cos;
    // spine
    var a1 = p.sp, a2 = p.sp + p.ch, a3 = a2 + p.hn;
    J.P = [p.px, p.py];
    J.W = [p.px + sin(a1) * L.waist, p.py + cos(a1) * L.waist];
    J.N = [J.W[0] + sin(a2) * L.chest, J.W[1] + cos(a2) * L.chest];
    J.H = [J.N[0] + sin(a3) * (L.neck + L.head), J.N[1] + cos(a3) * (L.neck + L.head)];
    J.a1 = a1; J.a2 = a2; J.a3 = a3;
    // torso frame at chest: forward normal (cos a, -sin a), up tangent (sin a, cos a)
    var nx = cos(a2), ny = -sin(a2), tx = sin(a2), ty = cos(a2);
    var tw = p.tw;
    var sl = 4 - 13 * tw, sr = -5 + 15 * tw;
    J.SL = [J.N[0] + nx * sl - tx * 6, J.N[1] + ny * sl - ty * 6];
    J.SR = [J.N[0] + nx * sr - tx * 7, J.N[1] + ny * sr - ty * 7];
    var pnx = cos(a1 * 0.6), pny = -sin(a1 * 0.6);
    var hl = 4 - 6 * p.hw, hr = -4 + 6 * p.hw;
    J.HL = [p.px + pnx * hl, p.py + pny * hl - 3];
    J.HR = [p.px + pnx * hr, p.py + pny * hr - 3];
    // arms
    var o = {};
    ik(J.SL[0], J.SL[1], J.N[0] + p.lh[0], J.N[1] + p.lh[1], L.ua * p.lr * p.lu, (L.fa + L.hand) * p.lr, bend(p.le), o);
    J.EL = [o.ex, o.ey]; J.FL = [o.hx, o.hy];
    ik(J.SR[0], J.SR[1], J.N[0] + p.rh[0], J.N[1] + p.rh[1], L.ua * p.rr * p.ru, (L.fa + L.hand) * p.rr, bend(p.re), o);
    J.ER = [o.ex, o.ey]; J.FR = [o.hx, o.hy];
    // legs: planted (sim) or authored target, blended by weight
    var pl = footLocal(f, 1, s), pr = footLocal(f, 2, s);
    function footT(which) {
      var w = which === 1 ? p.lw : p.rw, tgt = which === 1 ? p.lf : p.rf, pf = which === 1 ? pl : pr, heel = which === 1 ? p.lp : p.rp;
      // the heel lifts by pivoting about the ball of the foot (the ball stays planted; ankle rises and moves forward)
      var th = -heel * 0.65, cth = Math.cos(th), sth = Math.sin(th);
      var gx = pf[0] + 12.5 - (12.5 * cth + 6.6 * sth);
      var gy = pf[1] + L.ank - 6.6 - 12.5 * sth + 6.6 * cth;
      // a foot leaving (or reaching) the floor goes up before it travels (and travels before it comes down): no skating at contact
      var wy = w >= 0.5 ? 1 : w * 2, wx = w * w * w;
      if (tgt[1] < gy) wy = w;   // authored target below the planted height (kneel, crouch): plain blend
      return [gx + (tgt[0] - gx) * wx, gy + (tgt[1] - gy) * wy, w];
    }
    var tl = footT(1), tr = footT(2);
    ik(J.HL[0], J.HL[1], tl[0], tl[1], L.th, L.sh, bend(p.lk), o);
    J.KL = [o.ex, o.ey]; J.AL = [o.hx, o.hy];
    ik(J.HR[0], J.HR[1], tr[0], tr[1], L.th, L.sh, bend(p.rk), o);
    J.KR = [o.ex, o.ey]; J.AR = [o.hx, o.hy];
    // foot angle: flat/heel-lifted when grounded, follows the shin (pointed) when free
    function footAng(K, A, w, heel, pt) {
      var shin = Math.atan2(A[1] - K[1], A[0] - K[0]);         // knee -> ankle direction
      var flat = -heel * 0.65;
      var free = shin + Math.PI / 2 * (1 - pt) * (shin < -Math.PI / 2 ? -1 : 1);
      if (A[1] > 16 || w > 0.5) {
        var fa = shin + Math.PI / 2 - pt * Math.PI / 2;
        // keep toes pointing forward-ish (local +x)
        if (Math.cos(fa) < -0.2) fa = shin - Math.PI / 2 + pt * Math.PI / 2;
        var k = Math.min(1, Math.max(0, (A[1] - L.ank - 6) / 14));   // the toe only points once the foot has cleared the floor (no ball swing at lift-off)
        return flat + (fa - flat) * k;
      }
      return flat;
    }
    J.fal = footAng(J.KL, J.AL, p.lw, p.lp, p.lt);
    J.far = footAng(J.KR, J.AR, p.rw, p.rp, p.rt);
    if (p.rot) {   // whole-body rotation about the hips (flips, spins, cartwheels): + = counter-clockwise (head goes back)
      var cr = Math.cos(p.rot), sr = Math.sin(p.rot), ox = p.px, oy = p.py;
      ['P', 'W', 'N', 'H', 'SL', 'SR', 'EL', 'ER', 'FL', 'FR', 'HL', 'HR', 'KL', 'KR', 'AL', 'AR'].forEach(function (k) {
        var q = J[k], dx = q[0] - ox, dy = q[1] - oy; J[k] = [ox + dx * cr - dy * sr, oy + dx * sr + dy * cr];
      });
      J.a1 -= p.rot; J.a2 -= p.rot; J.a3 -= p.rot; J.fal += p.rot; J.far += p.rot;
    }
    if (!(f && f.y > 0)) floorClamp(J, L, p);   // grounded bodies only (airborne poses are relative to a raised root)
    return J;
  };
  // the floor is solid: limbs re-solve (same bone lengths) so no hand, elbow, knee or ankle goes below it
  function floorClamp(J, L, p) {
    var o = {}, an = (L.ank || 8) * 0.8;
    function chain(R, M, E, l1, l2, sgn, minE) {
      var r = J[R], e = J[E], m = J[M];
      if (e[1] >= minE && m[1] >= -0.5) return;   // a knee or elbow resting on the floor is fine
      var ty = Math.max(e[1], minE), tx = e[0];
      ik(r[0], r[1], tx, ty, l1, l2, sgn, o);
      for (var it = 0; it < 10 && o.ey < -0.5 && r[1] >= l1 * 0.5; it++) { ty += 3; ik(r[0], r[1], tx, ty, l1, l2, sgn, o); }   // lift the end until the middle joint clears the floor
      if (o.ey < -0.5 && r[1] < l1 * 0.5) {   // the root itself is down at the floor (lying): lay the limb along the floor
        var ln = l1 + l2 - 0.1, dx = tx - r[0] >= 0 ? 1 : -1, ry = Math.max(r[1], 2);
        o.ex = r[0] + dx * l1; o.ey = ry; o.hx = r[0] + dx * ln; o.hy = ry;
      }
      J[M] = [o.ex, o.ey]; J[E] = [o.hx, o.hy];
    }
    // lowest point of the foot outline (heel / ball, as render.js draws it) for an ankle at A with foot angle fa
    function soleDrop(fa) { var c = Math.cos(fa), sn = Math.sin(fa); return Math.min(-6 * sn + -6.8 * c, 12.5 * sn + -6.6 * c); }
    chain('SL', 'EL', 'FL', L.ua * p.lr * p.lu, (L.fa + L.hand) * p.lr, bend(p.le), 3);
    chain('SR', 'ER', 'FR', L.ua * p.rr * p.ru, (L.fa + L.hand) * p.rr, bend(p.re), 3);
    chain('HL', 'KL', 'AL', L.th, L.sh, bend(p.lk), an);
    chain('HR', 'KR', 'AR', L.th, L.sh, bend(p.rk), an);
    var nL = -soleDrop(J.fal) + 0.3, nR = -soleDrop(J.far) + 0.3;
    if (J.AL[1] < nL) chain('HL', 'KL', 'AL', L.th, L.sh, bend(p.lk), nL);
    if (J.AR[1] < nR) chain('HR', 'KR', 'AR', L.th, L.sh, bend(p.rk), nR);
  }

  P.keyName = keyName;
})();

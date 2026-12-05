/* Umbra: canvas 2D renderer - backlit arenas, silhouette fighters with rim light, impact fx, camera. */
(function () {
  'use strict';
  var MMA = window.MMA = window.MMA || {};
  var R = MMA.renderer = {};
  var SIM = MMA.sim, POSE = MMA.pose, M = SIM.M, FX = SIM.FX;
  var PI = Math.PI, sin = Math.sin, cos = Math.cos;

  var cv, ctx, W = 0, H = 0, DPR = 1;
  R.colors = [{ rim: '#ff7a45', glove: '#ff5a2c', band: '#ff6a3a' }, { rim: '#4fe3ff', glove: '#21c6ff', band: '#2fd0ff' }];
  R.youSide = -1;

  R.init = function (canvas) {
    cv = canvas; ctx = cv.getContext('2d');
    R.resize();
    addEventListener('resize', R.resize);
  };
  R.resize = function () {
    DPR = Math.min(2, window.devicePixelRatio || 1);
    W = innerWidth; H = innerHeight;
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
    cv.style.width = W + 'px'; cv.style.height = H + 'px';
    meshPat = null;
  };
  R.size = function () { return { w: W, h: H }; };

  /* ---------------- shape helpers (local fighter space) ---------------- */
  function limb(c, a, b, ra, rb, bf, bb, tm) {
    var dx = b[0] - a[0], dy = b[1] - a[1], len = Math.sqrt(dx * dx + dy * dy) || 0.01;
    var ux = dx / len, uy = dy / len, nx = -uy, ny = ux;
    var mx = a[0] + dx * tm, my = a[1] + dy * tm, rm = ra + (rb - ra) * tm;
    var p0x = a[0] + nx * ra, p0y = a[1] + ny * ra, p2x = b[0] + nx * rb, p2y = b[1] + ny * rb;
    var p1x = mx + nx * (rm + bf), p1y = my + ny * (rm + bf);
    var q0x = b[0] - nx * rb, q0y = b[1] - ny * rb, q2x = a[0] - nx * ra, q2y = a[1] - ny * ra;
    var q1x = mx - nx * (rm + bb), q1y = my - ny * (rm + bb);
    var an = Math.atan2(ny, nx);
    c.beginPath();
    c.moveTo(p0x, p0y);
    c.quadraticCurveTo(2 * p1x - (p0x + p2x) / 2, 2 * p1y - (p0y + p2y) / 2, p2x, p2y);
    c.arc(b[0], b[1], rb, an, an - PI, true);
    c.quadraticCurveTo(2 * q1x - (q0x + q2x) / 2, 2 * q1y - (q0y + q2y) / 2, q2x, q2y);
    c.arc(a[0], a[1], ra, an + PI, an, true);
    c.closePath();
  }
  // closed Catmull-Rom spline through points
  function spline(c, pts) {
    var n = pts.length;
    c.beginPath();
    c.moveTo(pts[0][0], pts[0][1]);
    for (var i = 0; i < n; i++) {
      var p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
      c.bezierCurveTo(p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6, p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6, p2[0], p2[1]);
    }
    c.closePath();
  }
  function circ(c, x, y, r) { c.beginPath(); c.arc(x, y, r, 0, PI * 2); c.closePath(); }
  function add(a, n, k, t, j) { return [a[0] + n[0] * k + t[0] * j, a[1] + n[1] * k + t[1] * j]; }

  /* ---------------- roster body styles (render-only shape params) ---------------- */
  // sc height, sh shoulders, arm/leg/neck thickness, gut, chest, head: beard/hair, lower: shorts|singlet|pants|gi
  var BODY = R.BODY = [
    { sc: 1.03, sh: 1.2, arm: 1.2, leg: 1.12, neck: 1.5, gut: 6, beard: 1 },                                  // Goran: heavy, bald, short beard
    { sc: 1.08, sh: 0.94, arm: 0.88, leg: 0.9, neck: 0.95, knot: 1, mongkol: 1, wraps: 1 },                   // Sakda: lean nak muay
    { sc: 0.92, sh: 1.16, arm: 1.12, leg: 1.28, neck: 1.6, ears: 1, singlet: 1, gut: 2 },                     // Bodhan: compact wrestler
    { sc: 0.98, sh: 0.86, arm: 0.84, leg: 0.96, neck: 0.85, hips: 1.08, tail: 1, top: 1, hair: 1.4 },          // Nyx: ponytail, sports top
    { sc: 1.01, sh: 0.92, arm: 0.86, leg: 0.92, neck: 0.95, pants: 1, dreads: 1, hair: 1 },                   // Tiago: flared pants, dreads
    { sc: 1.06, sh: 1.02, arm: 1.0, leg: 1.0, neck: 1.05, gi: 1, beard: 2, low: 1, hair: 1.2, pants: 0.5 }    // Shiro: open gi, long hair tied back
  ];
  var BODY0 = { sc: 1, sh: 1, arm: 1, leg: 1, neck: 1 };
  R.BODY0 = BODY0;
  R.defOf = function (f) { return f && f.ch != null && MMA.chars ? MMA.chars.get(f.ch) : null; };
  R.bodyOf = function (f) {
    var D = R.defOf(f);
    if (!D) return BODY0;
    if (!D._body) { var b = {}, k; for (k in BODY0) b[k] = BODY0[k]; if (D.body) for (k in D.body) b[k] = D.body[k]; D._body = b; }
    return D._body;
  };
  /* ---------------- weapons (default drawers by kind; a def may supply weapon.draw) ---------------- */
  function gripOf(J, W) {
    var hand = W.hand === 'R' ? 'R' : 'L', E = J['E' + hand], F = J['F' + hand];
    // wAbs: w1 is an absolute pose-space angle (0 = forward), not relative to the forearm
    var ang = W.wAbs ? (J.p.w1 || 0) + (W.angle || 0) : Math.atan2(F[1] - E[1], F[0] - E[0]) + (J.p.w1 || 0) + (W.angle || 0);
    if (W.kind === 'staff') { var a = J.FL, b = J.FR; ang = Math.atan2(a[1] - b[1], a[0] - b[0]) + (J.p.w1 || 0); return { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, a: ang }; }
    return { x: F[0], y: F[1], a: ang };
  }
  var NOOP = function () {}, NULLC = { fillStyle: '', strokeStyle: '', lineWidth: 1, globalAlpha: 1, lineCap: '', lineJoin: '' };
  ['save', 'restore', 'translate', 'rotate', 'scale', 'beginPath', 'closePath', 'moveTo', 'lineTo', 'quadraticCurveTo', 'bezierCurveTo', 'arc', 'ellipse', 'rect', 'fill', 'stroke', 'fillRect', 'strokeRect', 'clip', 'setTransform', 'fillText'].forEach(function (k) { NULLC[k] = NOOP; });
  NULLC.createLinearGradient = NULLC.createRadialGradient = function () { return { addColorStop: NOOP }; };
  var TIPX = { sway: [0, 0], t: 0, tube: function () {}, limb: function () {}, circ: function () {}, spline: function () {}, add: function (P, a, x, b, y) { return [P[0] + a[0] * x + b[0] * y, P[1] + a[1] * x + b[1] * y]; } };
  function weaponTip(J, W, X) {
    if (W.tip) return W.tip(J, X || TIPX);
    if (W.draw && W.draw.length && !W._noRet) {   // a custom drawer may return its tip: run it on a no-op context
      var rt0 = W.draw(NULLC, J, X || TIPX, null);
      if (rt0 && rt0.length === 2) return rt0;
      W._noRet = 1;
    }
    var g = gripOf(J, W), L = W.kind === 'staff' ? (W.len || 150) * 0.55 : (W.kind === 'chain' ? (W.len || 120) * (0.25 + 0.75 * (J.p.w2 || 0)) : (W.len || 40));
    return [g.x + Math.cos(g.a) * L, g.y + Math.sin(g.a) * L];
  }
  R.weaponTip = weaponTip;
  function drawWeapon(c, J, W, x, colr) {
    if (W.draw) { W.draw(c, J, x, colr); return; }
    var g = gripOf(J, W), L = W.len || 40, th = W.w || 2.6;
    c.save(); c.translate(g.x, g.y); c.rotate(g.a);
    var k = W.kind;
    if (k === 'staff') { var h = L / 2; c.beginPath(); c.moveTo(-h, -th); c.lineTo(h, -th * 0.8); c.lineTo(h, th * 0.8); c.lineTo(-h, th); c.closePath(); c.fill(); }
    else if (k === 'bottle') { c.beginPath(); c.moveTo(-3, -2); c.lineTo(8, -2.2); c.lineTo(12, -5.5); c.lineTo(L, -6); c.lineTo(L - 3, -1); c.lineTo(L + 2, 1.5); c.lineTo(L - 1, 4); c.lineTo(L + 1, 6); c.lineTo(12, 5.5); c.lineTo(8, 2.2); c.lineTo(-3, 2); c.closePath(); c.fill(); }
    else if (k === 'stool') { c.fillRect(-2, -3, L, 6); c.fillRect(L - 4, -16, 6, 32); c.fillRect(L * 0.45, -12, 4, 24); }
    else if (k === 'hatchet') { c.fillRect(-6, -2.2, L + 6, 4.4); c.beginPath(); c.moveTo(L - 10, 2); c.lineTo(L + 1, 2); c.lineTo(L + 4, 16); c.quadraticCurveTo(L - 4, 13, L - 12, 15); c.closePath(); c.fill(); }
    else if (k === 'chain') {
      var n = 9, ext = 0.25 + 0.75 * (J.p.w2 || 0), sw = x.sway[0] * 2;
      c.beginPath(); c.moveTo(0, 0);
      for (var i = 1; i <= n; i++) { var u = i / n; c.lineTo(u * L * ext, -sin(u * PI) * (1 - ext) * 18 - u * u * (1 - ext) * 30 + sw * u); }
      c.lineWidth = th; c.strokeStyle = c.fillStyle; c.lineCap = 'round'; c.stroke();
      c.beginPath(); c.arc(L * ext, -(1 - ext) * 30 + sw, 4, 0, PI * 2); c.fill();
    } else { // blade / cane / sword / twin
      c.fillRect(-7, -2.4, 9, 4.8);
      if (k !== 'cane') c.fillRect(1, -5, 2.4, 10);
      c.beginPath(); c.moveTo(3, -th); c.lineTo(L - 6, -th * 0.7); c.lineTo(L, 0); c.lineTo(L - 6, th * 0.5); c.lineTo(3, th); c.closePath(); c.fill();
    }
    c.restore();
    if (k === 'twin' && !W._second) { var W2 = {}; for (var q in W) W2[q] = W[q]; W2.hand = W.hand === 'R' ? 'L' : 'R'; W2._second = 1; W2.kind = 'blade'; drawWeapon(c, J, W2, x, colr); }
  }
  // filled tapered tube through a polyline
  function tube(c, pts, w0, w1) {
    var L = [], Rr = [], n = pts.length, i;
    for (i = 0; i < n; i++) {
      var a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
      var dx = b[0] - a[0], dy = b[1] - a[1], l = Math.sqrt(dx * dx + dy * dy) || 1, w = w0 + (w1 - w0) * i / (n - 1);
      L.push([pts[i][0] - dy / l * w, pts[i][1] + dx / l * w]); Rr.push([pts[i][0] + dy / l * w, pts[i][1] - dx / l * w]);
    }
    c.beginPath(); c.moveTo(L[0][0], L[0][1]);
    for (i = 1; i < n; i++) c.lineTo(L[i][0], L[i][1]);
    c.arc(pts[n - 1][0], pts[n - 1][1], Math.max(0.5, w1), 0, PI * 2);
    c.moveTo(Rr[n - 1][0], Rr[n - 1][1]);
    for (i = n - 1; i >= 0; i--) c.lineTo(Rr[i][0], Rr[i][1]);
    c.lineTo(L[0][0], L[0][1]); c.closePath();
  }
  // secondary motion: head displacement over the last few frames (pure function of state) -> hair/hem lag
  function sway(f, s, J) {
    if (f.mq < 8 || !f.fL && f.fL !== 0) return [Math.max(-2.5, Math.min(2.5, -(f.vx || 0) / 256 * 0.6)), 0];
    var g = { i: f.i, x: f.x, vx: f.vx, face: f.face, move: f.move, pm: f.pm, pq: f.pq, bq: Math.max(0, (f.bq | 0) - 16), vr: f.vr, ctl: f.ctl, sta: f.sta, fL: f.fL, fR: f.fR, stF: f.stF, stT: f.stT, stA: f.stA, mq: f.mq - 16 };
    var J0 = POSE.solve(g, s), H1 = J.H, H0 = J0.H;
    var sx = (H1[0] - H0[0]) * 0.12 + (f.vx || 0) / 256 * f.face * 0.5, sy = (H1[1] - H0[1]) * 0.12;
    return [Math.max(-2.5, Math.min(2.5, sx)), Math.max(-2, Math.min(2, sy))];
  }

  /* ---------------- hands ----------------
     Hand pose per side: 'fist' | 'open' | 'knife' | 'palm' | 'claw' | 'grip'. Comes from the move (mv.hands = 'open' or {L:'open', R:'fist'}),
     engine defaults (grabs / clinch / reactions are open), or 'grip' when that hand holds the weapon.
     Style (def.hands): 'wraps' (default: colour bands over knuckles + wrist), 'mma' (fingerless glove: padded back, colour cuff),
     'bare' (no colour, rim outline only), 'gloves' (boxing gloves). Object form: {style, size, band}. */
  var OPEN_N = { GRAB: 1, CLINCH: 1, CLINCHED: 1, SHOOT: 1, SPRAWL: 1, THROW: 1, KD: 1, KO: 1, AIRHIT: 1, DAZED: 1, FINV: 1, STAG: 1, STAND: 1 };
  function handStyle(D) {
    var h = D && D.hands, o = typeof h === 'string' ? { style: h } : (h || {});
    return { style: o.style || 'wraps', size: o.size || 1, band: o.band || null, bands: o.bands || 3, shape: o.shape || 'fist', guard: o.guard || null };
  }
  function weaponOut(mv, W) {
    if (mv.wpn || mv.proj && (mv.proj.wpn || mv.proj.kind === W.kind) || mv.n === 'GNP') return true;
    if (mv.hands && (mv.hands === 'grip' || mv.hands.L === 'grip' || mv.hands.R === 'grip')) return true;
    return false;
  }
  function handPose(f, side, W, wHand, HS) {
    var mv = SIM.MOVES[f.move] || {}, h = mv.hands;
    if (wHand && wHand.indexOf(side) >= 0) return 'grip';
    if (h) { var v = typeof h === 'string' ? h : h[side]; if (v) return v === 'grip' ? 'fist' : v; }
    var n = mv.n || '', base = n.indexOf('.') >= 0 ? n.slice(n.indexOf('.') + 1) : n;
    if (OPEN_N[base] || mv.throw || mv.t === 2 /* T_RE reaction */) return 'open';
    if (/^HIT|^STAG|^KD|^KO/.test(base)) return 'open';
    if (HS && HS.guard && !(mv.t === 1 && mv.dmg)) return HS.guard;   // neutral / guard / movement hand shape
    return HS && HS.shape || 'fist';
  }
  // shapes in hand space: origin at the hand joint, +x along the forearm, +y = back of the hand
  var HAND = {
    fist: [[-6.2, -3.3], [-6.2, 3.5], [-2.6, 4.9], [5.6, 5.8], [7.4, 5.2], [8.3, 3.4], [8.3, -3.2], [7.2, -5.2], [3.2, -6.1], [-1.2, -5.4], [-4, -4.3]],
    // palm: wrist bent back, fingers up (+y) in a fanned mitten, heel of the hand forward, thumb out from the heel
    palm: [[-6.2, -3.2], [-6.2, 3.4], [-3.8, 5.4], [-2.8, 9.4], [-2.4, 13.6], [-1.6, 16.6], [-0.2, 15.2], [1.2, 17.2], [2.4, 15.4], [3.8, 16.8], [4.8, 15], [5.9, 15.6], [6.4, 12.4], [6.2, 9.2], [8.6, 10.2], [10.2, 9], [9.6, 6.8], [7.4, 3.8], [7.4, 0.6], [6, -2.6], [3.4, -4.6], [-1, -4.8], [-3.6, -4.4]],
    // open: broad palm, four fingers as a slightly fanned mitten with short notches and a relaxed curl, thumb off the palm base
    open: [[-6.2, -3.2], [-6.2, 3.4], [-1, 5], [4.5, 5.4], [9, 5.2], [12.6, 4.4], [14.6, 3.4], [13.3, 2.5], [15.2, 1.4], [13.8, 0.5], [14.9, -0.6], [13.4, -1.2], [13.6, -2.2], [11.4, -2.9], [8.4, -2.6], [6.6, -3.2], [8.4, -5.4], [8.8, -7.4], [7.2, -8.4], [5.2, -7.2], [1.8, -5.4], [-2.6, -4.8]],
    // knife: fingers together and straight (the blade of the hand), blunt rounded tips, thumb tucked along the palm
    knife: [[-6.2, -3.2], [-6.2, 3.4], [-1, 4.8], [4.5, 5], [12.4, 4.6], [14.8, 3.8], [15.7, 1.6], [15, -0.4], [12.6, -1.3], [6.6, -1.7], [5.4, -2.6], [6.2, -3.8], [5, -5.2], [1.6, -5.6], [-0.8, -5], [-3, -4.5]],
    // claw: fingers hooked over toward the palm (grappling hook), tips notched, thumb opposed below
    claw: [[-6.2, -3.2], [-6.2, 3.4], [-1, 5], [4, 5.4], [8.2, 5.1], [11.2, 4.2], [13.2, 2.4], [14, -0.2], [13.6, -2.4], [12.4, -4.2], [11.6, -3.2], [10.8, -4.6], [10, -3.4], [10.4, -1.8], [9.4, -0.6], [7.4, -0.8], [5.4, -2.4], [6.8, -5.4], [6.2, -7.6], [4.2, -8], [2.2, -6], [-0.4, -5], [-3, -4.6]],
    glove: [[-6.4, -4.4], [-6.4, 4.4], [-2, 7], [5, 7.4], [9.6, 5], [10.4, 0], [9, -5], [5, -7.2], [0, -6.6], [-3, -5.4]]
  };
  function handPath(c, pts, sharp) {
    if (sharp) { c.beginPath(); c.moveTo(pts[0][0], pts[0][1]); for (var j = 1; j < pts.length; j++) c.lineTo(pts[j][0], pts[j][1]); c.closePath(); return; }
    c.beginPath(); c.moveTo(pts[0][0], pts[0][1]); for (var i = 1; i < pts.length; i++) { var a = pts[i - 1], b = pts[i]; c.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); } c.closePath(); }
  function drawHand(c, E, F, pose, B, HS, colr) {
    var ang = Math.atan2(F[1] - E[1], F[0] - E[0]), sc = Math.sqrt(B.arm || 1) * HS.size * (B.hand || 1);
    var st = HS.style, shape = st === 'gloves' && (pose === 'fist' || pose === 'grip') ? 'glove' : pose === 'grip' ? 'fist' : HAND[pose] ? pose : 'fist';
    c.save(); c.translate(F[0], F[1]); c.rotate(ang);
    if (Math.cos(ang) < -0.2) c.scale(1, -1);        // keep the back of the hand on top when the forearm points backwards
    c.scale(sc, sc);
    if (st === 'mma' && shape === 'fist') c.scale(1.08, 1.1);
    var pts = HAND[shape], sharp = shape === 'fist';
    c.lineJoin = 'round'; handPath(c, pts, sharp); c.fill();
    if (colr) {
      var band = HS.band || colr.band || colr.glove;
      c.save(); handPath(c, pts, sharp); c.clip();
      if (st === 'wraps') {
        c.fillStyle = band;
        if (shape === 'fist') { c.fillRect(2.2, -8, 1.5, 16); c.fillRect(4.6, -8, 1.1, 16); }   // knuckle wraps
        else c.fillRect(1.5, -8, 1.3, 16);
        if (HS.bands > 2) c.fillRect(-5.8, -8, 1.4, 16);                                            // wrist band
      } else if (st === 'mma') {
        c.fillStyle = band; c.fillRect(-6.4, -8, 3.2, 16);                                          // velcro cuff
        c.fillStyle = 'rgba(255,255,255,0.10)'; c.fillRect(-2, 3, 9, 3);                            // padding on the back of the hand
      } else if (st === 'gloves') {
        c.fillStyle = band; c.fillRect(-6.5, -9, 4.2, 18);
        c.fillStyle = 'rgba(255,255,255,0.18)'; c.beginPath(); c.ellipse(3.5, 3.5, 4.2, 1.8, -0.2, 0, PI * 2); c.fill();
      }
      c.restore();
      // anatomy read on black: thumb across the front of the fist, finger splits, knuckle ridge; then a rim outline so the hand reads over the body
      c.strokeStyle = colr.rim; c.lineCap = 'round';
      if (shape === 'fist') {
        c.globalAlpha = 0.55; c.lineWidth = 0.7 / sc;
        c.beginPath(); c.moveTo(-0.8, -4.6); c.quadraticCurveTo(4.5, -4.4, 7.1, -1.4); c.stroke();             // thumb wrapped across
        c.globalAlpha = 0.3; c.beginPath(); c.moveTo(6.2, 2.6); c.lineTo(8, 2.4); c.moveTo(6.4, 0.2); c.lineTo(8.1, 0); c.stroke();  // finger splits
        c.beginPath(); c.moveTo(3.4, 5.2); c.quadraticCurveTo(6.4, 5.9, 7.6, 4.2); c.stroke();                 // knuckle ridge
      } else if (shape !== 'glove') {   // finger splits running back from the notches; thumb crease
        c.globalAlpha = 0.35; c.lineWidth = 0.6 / sc; c.beginPath();
        if (shape === 'open') { c.moveTo(10, 2.5); c.lineTo(13, 2.5); c.moveTo(10.4, 0.6); c.lineTo(13.5, 0.5); c.moveTo(10, -1.1); c.lineTo(13.1, -1.2); }
        else if (shape === 'knife') { c.moveTo(7.5, 1.5); c.lineTo(14, 1.5); c.moveTo(1.2, -3.4); c.quadraticCurveTo(4, -3.2, 5.4, -4); }
        else if (shape === 'palm') { c.moveTo(0, 12.2); c.lineTo(-0.1, 15); c.moveTo(2.4, 12.4); c.lineTo(2.4, 15.2); c.moveTo(4.6, 12.2); c.lineTo(4.7, 14.8); }
        else if (shape === 'claw') { c.moveTo(7, 2.6); c.quadraticCurveTo(12.2, 2.6, 12.3, -2.6); }
        c.stroke();
      }
      c.globalAlpha = 0.75; c.lineWidth = 0.75 / sc; handPath(c, pts, sharp); c.stroke();
      c.globalAlpha = 1;
    }
    c.restore();
  }
  R.drawHand = drawHand; R.HAND = HAND;
  // a stowed weapon: small shape on the belt / back pocket / across the back (never below the hip line)
  function drawStowed(c, J, W, X, colr) {
    if (W.stow && W.stow.draw) { W.stow.draw(c, J, X, colr); return; }
    var a1 = J.a1, n1 = [cos(a1), -sin(a1)], t1 = [sin(a1), cos(a1)], at = (W.stow && W.stow.at) || 'back';
    var o = at === 'belt' ? [6, 4] : at === 'shoulder' ? [-10, 34] : [-11, 3];   // [forward, up] from the pelvis
    var px = J.P[0] + n1[0] * o[0] + t1[0] * o[1], py = J.P[1] + n1[1] * o[0] + t1[1] * o[1];
    var L = (W.stow && W.stow.len) || Math.min(22, (W.len || 30) * 0.6), up = Math.atan2(t1[1], t1[0]) + (at === 'shoulder' ? -2.3 : at === 'back' ? 0.25 : -0.15);
    c.save(); c.translate(px, py); c.rotate(up);
    if (W.kind === 'bottle') {   // body in the pocket, neck up, glint
      c.beginPath(); c.moveTo(-2, -5); c.lineTo(L * 0.55, -5); c.lineTo(L * 0.72, -2); c.lineTo(L, -1.8); c.lineTo(L, 1.8); c.lineTo(L * 0.72, 2); c.lineTo(L * 0.55, 5); c.lineTo(-2, 5); c.closePath(); c.fill();
      if (colr) { c.strokeStyle = 'rgba(255,240,210,0.55)'; c.lineWidth = 0.8; c.beginPath(); c.moveTo(1, 3); c.lineTo(L * 0.5, 3); c.stroke(); }
    } else { c.fillRect(-2, -2.2, L, 4.4); c.fillRect(L * 0.1, -4, 2, 8); }
    c.restore();
  }

  /* build the ordered list of silhouette parts: each {draw(c), col?} */
  function buildParts(J, f, col, s) {
    var p = J.p, parts = [], B = R.bodyOf(f);
    var sw = B.tail || B.dreads || B.low || B.gi || B.mongkol || B.parts || B.sway || (R.defOf(f) || {}).weapon ? sway(f, s || {}, J) : [0, 0];
    var tt = ((s && s.frame) || 0) * 0.07 + f.i * 2;
    var nearLead = f.face > 0;
    var a1 = J.a1, a2 = J.a2, a3 = J.a3;
    var n1 = [cos(a1), -sin(a1)], t1 = [sin(a1), cos(a1)];
    var n2 = [cos(a2), -sin(a2)], t2 = [sin(a2), cos(a2)];
    var tw = Math.min(1.3, Math.abs(p.tw - 0.15)), cw0 = 1 + 0.22 * tw;

    function arm(S, E, F) {
      return function (c) {
        var am = B.arm;
        circ(c, S[0], S[1], 8.6 * Math.sqrt(B.sh * am)); c.fill();
        limb(c, S, E, 7.6 * am, 5.4 * am, 2.2 * am, 1.6, 0.42); c.fill();
        var wx = E[0] + (F[0] - E[0]) * 0.8, wy = E[1] + (F[1] - E[1]) * 0.8;
        var fm = am * (B.fore || 1);
        limb(c, E, [wx, wy], 5.6 * fm, 3.8 * fm, 1.6 * fm, 2.0, 0.28); c.fill();
        if (B.rolled) { var rx = E[0] + (F[0] - E[0]) * 0.12, ry = E[1] + (F[1] - E[1]) * 0.12; circ(c, rx, ry, 6.8 * am); c.fill(); }
        if (B.gi) { // wide gi sleeve to mid-forearm
          var mx = E[0] + (F[0] - E[0]) * 0.45, my = E[1] + (F[1] - E[1]) * 0.45;
          limb(c, S, E, 9.4, 8, 1.5, 2.5, 0.5); c.fill(); limb(c, E, [mx, my], 8, 9.6, 0.5, 0.5, 0.5); c.fill();
        }
      };
    }
    function glove(E, F, side) {
      return function (c, colr) { drawHand(c, E, F, handPose(f, side, W, wHand, HS), B, HS, colr); };
    }
    function leg(Hp, K, A, fa) {
      return function (c) {
        var lm = B.leg;
        limb(c, Hp, K, 9.8 * lm * (B.hips || 1), 6.6 * lm, 2.2 * lm, 1.8, 0.38); c.fill();
        if (B.pants) { // loose trousers flaring to the ankle
          var fl = 1 + B.pants * 0.6;
          limb(c, Hp, K, 11, 8.6, 1, 1, 0.5); c.fill();
          limb(c, K, A, 8.6, 6.4 * fl, 0.4, 1.2, 0.5); c.fill();
          c.beginPath(); c.moveTo(A[0] - 7 * fl, A[1] - 3); c.lineTo(A[0] + 7.5 * fl, A[1] - 3); c.lineTo(A[0] + 5, A[1] + 9); c.lineTo(A[0] - 5, A[1] + 9); c.closePath(); c.fill();
        } else limb(c, K, A, 6.6 * lm, 3.9 * lm, 0.6, 3.2 * lm, 0.3), c.fill();
        if (B.wraps) { circ(c, A[0], A[1] + 4, 5.2); c.fill(); }
        // foot
        c.save(); c.translate(A[0], A[1]); c.rotate(fa);
        spline(c, [[-5.5, 2.5], [-7, -3.5], [-3, -6.8], [8, -6.8], [15.5, -6], [16.5, -3.6], [9, -1.2], [3, 3.4]]); c.fill();
        c.restore();
      };
    }
    var D = R.defOf(f), W = D && D.weapon, HS = handStyle(D);
    var cmv = SIM.MOVES[f.move] || {}, cmf = (f.mq || 0) / 4;
    if (W && cmv.nowpn && cmf >= cmv.nowpn[0] && cmf < cmv.nowpn[1]) W = null;
    var wStow = W && W.stow && !weaponOut(cmv, W);   // carried on the body in neutral, drawn only for weapon moves
    var wHand = W && !wStow ? (W.kind === 'twin' || W.kind === 'staff' ? 'LR' : W.hand === 'R' ? 'R' : 'L') : '';
    var lead = { arm: arm(J.SL, J.EL, J.FL), glove: glove(J.EL, J.FL, 'L'), leg: leg(J.HL, J.KL, J.AL, J.fal) };
    var rear = { arm: arm(J.SR, J.ER, J.FR), glove: glove(J.ER, J.FR, 'R'), leg: leg(J.HR, J.KR, J.AR, J.far) };
    var near = nearLead ? lead : rear, far = nearLead ? rear : lead;

    function torso(c) {
      var P = J.P, Wst = J.W, N = J.N, cw = cw0 * B.sh, hp = B.hips || 1;
      spline(c, [
        add(P, n1, 12 * hp + (B.gut || 0) * 0.9, t1, -5), add(P, n1, 12.5 * hp + (B.gut || 0) * 1.25, t1, 9), add(Wst, n1, 11.2 + (B.gut || 0) * 0.9, t1, -2), add(N, n2, 12.5 * cw, t2, -18), add(N, n2, 11.5 * cw, t2, -8),
        add(N, n2, 5, t2, 1.5), add(N, n2, -6, t2, 2.5), add(N, n2, -13 * cw, t2, -6), add(N, n2, -12.5 * cw, t2, -19),
        add(Wst, n1, -10 * (B.sh > 1 ? 1.1 : 1), t1, -1), add(P, n1, -13.5 * hp, t1, 0), add(P, n1, -9, t1, -8), add(P, n1, 4, t1, -9)
      ]);
      c.fill();
      // traps into the shoulders
      c.beginPath(); c.moveTo(N[0] - n2[0] * 6, N[1] - n2[1] * 6 + 2);
      c.lineTo(J.SR[0], J.SR[1] + 4); c.lineTo(J.SL[0], J.SL[1] + 4); c.lineTo(N[0] + n2[0] * 4, N[1] + n2[1] * 4 + 2); c.closePath(); c.fill();
    }
    function shorts(c, colr) {
      var P = J.P;
      c.fillStyle = '#000';
      var kl = [J.HL[0] + (J.KL[0] - J.HL[0]) * 0.46, J.HL[1] + (J.KL[1] - J.HL[1]) * 0.46];
      var kr = [J.HR[0] + (J.KR[0] - J.HR[0]) * 0.46, J.HR[1] + (J.KR[1] - J.HR[1]) * 0.46];
      var lm = B.leg, hp = B.hips || 1;
      if (B.singlet) { kl = [J.HL[0] + (J.KL[0] - J.HL[0]) * 0.3, J.HL[1] + (J.KL[1] - J.HL[1]) * 0.3]; kr = [J.HR[0] + (J.KR[0] - J.HR[0]) * 0.3, J.HR[1] + (J.KR[1] - J.HR[1]) * 0.3]; }
      if (!B.pants) { limb(c, J.HL, kl, 12 * lm * hp, 10.8 * lm, 0.5, 0.5, 0.5); c.fill(); limb(c, J.HR, kr, 12 * lm * hp, 10.8 * lm, 0.5, 0.5, 0.5); c.fill(); }
      circ(c, P[0] - n1[0] * 1, P[1] - n1[1] * 1, 13.5 * hp); c.fill();
      if (B.gi) { // open jacket: skirt below the belt, hem lagging behind motion
        var hx = -sw[0] * 3, hy = sin(tt) * 0.8 - Math.abs(sw[0]) * 0.6;
        c.beginPath();
        var w0 = add(J.W, n1, 13.5, t1, 0), w1 = add(J.W, n1, -12.5, t1, 0);
        var h0 = add(P, n1, 16 + hx * 0.5, t1, -21 + hy), h1 = add(P, n1, -18 + hx, t1, -19 + hy * 1.5);
        c.moveTo(w0[0], w0[1]); c.lineTo(h0[0], h0[1]);
        c.quadraticCurveTo((h0[0] + h1[0]) / 2, (h0[1] + h1[1]) / 2 + 3, h1[0], h1[1]);
        c.lineTo(w1[0], w1[1]); c.closePath(); c.fill();
      }
      if (colr && B.singlet) { // singlet straps over the shoulders
        c.strokeStyle = colr.band; c.lineWidth = 3.4; c.lineCap = 'round';
        var sa = add(P, n1, 9, t1, 4), sb = add(P, n1, -8, t1, 4);
        c.beginPath(); c.moveTo(sa[0], sa[1]); c.lineTo(J.N[0] + n2[0] * 7, J.N[1] + n2[1] * 7 - 2);
        c.moveTo(sb[0], sb[1]); c.lineTo(J.N[0] - n2[0] * 6, J.N[1] - n2[1] * 6 - 2); c.stroke();
      }
      if (colr && B.top) { // sports top band across the chest
        c.strokeStyle = colr.band; c.lineWidth = 6.5; c.lineCap = 'round';
        var ta = add(J.N, n2, 11 * B.sh, [sin(a2), cos(a2)], -16), tb = add(J.N, n2, -11 * B.sh, [sin(a2), cos(a2)], -15);
        c.beginPath(); c.moveTo(ta[0], ta[1]); c.lineTo(tb[0], tb[1]); c.stroke();
      }
      if (colr && B.gi) { // belt
        var g0 = add(J.W, n1, 12.5, t1, -1), g1 = add(J.W, n1, -11.5, t1, -1), g2 = add(J.W, n1, -16 - sw[0] * 2, t1, -10);
        c.strokeStyle = colr.band; c.lineWidth = 3.6; c.lineCap = 'round';
        c.beginPath(); c.moveTo(g0[0], g0[1]); c.lineTo(g1[0], g1[1]); c.lineTo(g2[0], g2[1]); c.stroke();
        return;
      }
      if (colr && !B.singlet) {
        // waistband
        var b0 = add(P, n1, 13.6, t1, 7), b1 = add(P, n1, -14.6, t1, 7);
        c.strokeStyle = colr.band; c.lineWidth = 4.2; c.lineCap = 'round';
        c.beginPath(); c.moveTo(b0[0], b0[1]); c.lineTo(b1[0], b1[1]); c.stroke();
      }
    }
    function headNeck(c) {
      var N = J.N, Hh = J.H;
      var ht = [sin(a3), cos(a3)], hn = [cos(a3), -sin(a3)];
      var nb = add(Hh, hn, -2, ht, -9);
      limb(c, [N[0] + n2[0] * 0.5, N[1] + n2[1] * 0.5], nb, 7 * B.neck, 5.8 * B.neck, 0.5, 0.5, 0.5); c.fill();
      var hr = B.hair || 0;
      var pts = [[0, 12.6 + hr], [7, 10.6 + hr * 0.6], [10, 5.2], [10.1, 2.8], [12.3, -0.4], [10.2, -2.4], [10.6, -5.2], [9.6, -8.6], [6, -11.2], [-1, -9.4], [-4.2, -6.4], [-9.6 - hr * 0.6, -1], [-10.2 - hr, 5.2], [-6 - hr * 0.5, 10.8 + hr]];
      if (B.beard === 1) pts.splice(7, 2, [10.6, -8.4], [9.4, -13.6], [3, -14.4]);
      if (B.beard === 2) pts.splice(7, 2, [10.4, -8.6], [8.6, -16], [6.6, -21], [2.4, -15]);
      if (B.beard === 3) pts.splice(7, 3, [11.6, -7.6], [12.4, -13], [9.6, -19.5], [3, -21], [-3, -15.5], [-4.8, -9]);
      var w = [], i;
      function hl(x, y) { return add(Hh, hn, x, ht, y); }
      for (i = 0; i < pts.length; i++) w.push(hl(pts[i][0], pts[i][1]));
      spline(c, w); c.fill();
      if (B.ears) { var e = hl(-1.5, 1.5); circ(c, e[0], e[1], 4.6); c.fill(); e = hl(-4, 0); circ(c, e[0], e[1], 4); c.fill(); }
      if (B.knot) { var k1 = hl(-3, 14.5); circ(c, k1[0], k1[1], 4.6); c.fill(); }
      // hanging hair: chain from an anchor, lagging the head's motion
      function chain(ax, ay, len, n, bx, by, w0, w1, gain) {
        var pp = [hl(ax, ay)], dx = bx, dy = by;
        for (var j = 1; j <= n; j++) {
          var u = j / n, sx = dx - sw[0] * gain * u + sin(tt + j * 0.5) * 0.06 * u, sy = dy - sw[1] * gain * 0.6 * u;
          var l = Math.sqrt(sx * sx + sy * sy) || 1, q = pp[j - 1];
          pp.push([q[0] + sx / l * len / n, q[1] + sy / l * len / n]);
        }
        tube(c, pp, w0, w1); c.fill();
      }
      // world-space directions in local fighter coords: x forward, y up
      if (B.tail) chain(-7, 9, 28, 6, -0.75, -0.5, 3.4, 1.6, 0.9);
      if (B.low) chain(-10, 3, 24, 5, -0.35, -1, 3.2, 2, 0.6);
      if (B.mongkol) { var m0 = hl(-10.5, 4.5); c.beginPath(); c.ellipse(Hh[0] + hn[0] * 0.5 + ht[0] * 5, Hh[1] + hn[1] * 0.5 + ht[1] * 5, 12.2, 3.6, -a3, 0, PI * 2); c.fill(); chain(-10.5, 4.5, 11, 3, -1, 0.15, 2.2, 1.2, 0.5); chain(-10, 3.5, 9, 3, -1, -0.4, 1.8, 1, 0.5); void m0; }
      if (B.dreads) {
        chain(-8, 8, 22, 5, -0.6, -1, 2.4, 1.6, 0.8); chain(-10, 3, 20, 5, -0.45, -1, 2.4, 1.6, 0.7);
        chain(-4, 11, 24, 5, -0.8, -0.8, 2.2, 1.5, 0.9); chain(-11, -2, 15, 4, -0.3, -1, 2.2, 1.6, 0.6); chain(1, 12, 14, 4, -0.7, -0.6, 2, 1.4, 0.7);
      }
    }
    var X = { f: f, s: s, sway: sw, t: tt, B: B, J: J, limb: limb, tube: tube, circ: circ, spline: spline, add: add,
      head: function (hx, hy) { var ht = [sin(a3), cos(a3)], hn = [cos(a3), -sin(a3)]; return add(J.H, hn, hx, ht, hy); } };
    var extra = (B.parts || []), lay = { back: [], body: [], head: [], front: [] };
    extra.forEach(function (e) { (lay[e.layer] || lay.front).push({ d: function (c, colr) { e.draw(c, J, X, colr); }, g: e.accent ? 1 : 0 }); });
    var wp = W && !wStow ? { d: function (c, colr) { drawWeapon(c, J, W, X, colr); }, g: W.accent ? 1 : 0 } : null;
    if (wStow) lay.body.unshift({ d: function (c, colr) { drawStowed(c, J, W, X, colr); }, g: W.accent ? 1 : 0 });
    var wNear = W && W.hand !== 'R' ? nearLead : !nearLead;
    parts.push.apply(parts, lay.back);
    parts.push({ d: far.arm }, { d: far.glove, g: 1 });
    if (wp && !wNear) parts.push(wp);
    parts.push({ d: far.leg }, { d: near.leg }, { d: torso }, { d: shorts, g: 1 });
    parts.push.apply(parts, lay.body);
    parts.push({ d: headNeck });
    parts.push.apply(parts, lay.head);
    parts.push({ d: near.arm }, { d: near.glove, g: 1 });
    if (wp && wNear) parts.push(wp);
    parts.push.apply(parts, lay.front);
    return parts;
  }

  /* draw a fighter: root at screen (X,Y), scale k */
  // motion arc: sample the same move a few frames back (pure function of state) and smear the striking limb's path
  var TRAIL = {};
  TRAIL[M.HOOK] = 'FL'; TRAIL[M.JAB] = 'FL'; TRAIL[M.CROSS] = 'FR'; TRAIL[M.UPPER] = 'FR'; TRAIL[M.BODY] = 'FR';
  TRAIL[M.LKICK] = 'AR'; TRAIL[M.BKICK] = 'AR'; TRAIL[M.HKICK] = 'AR'; TRAIL[M.KNEE] = 'KR'; TRAIL[M.GNP] = 'FR';
  function trail(c, f, s, X, Y, k, colr) {
    var mv = SIM.MOVES[f.move], key = mv.trail || TRAIL[f.move]; if (!key || !mv.s) return;
    var mf = f.mq / 4;
    if (mf < mv.s - 3 || mf > mv.s + mv.a + 2) return;
    var D = R.defOf(f), W = D && D.weapon;
    if (key === 'W' && !W) return;
    var pts = [], g = { i: f.i, x: f.x, vx: f.vx, face: f.face, move: f.move, pm: f.move, pq: 0, bq: 64, vr: f.vr, ctl: f.ctl, sta: f.sta, fL: f.fL, fR: f.fR, stF: 0, stT: 0, stA: 0 };
    for (var q = 0; q <= 6; q++) {
      g.mq = Math.max(0, f.mq - q * 3);
      var Jq = POSE.solve(g, s); pts.push(key === 'W' ? weaponTip(Jq, W) : Jq[key]);
    }
    var fade = mf > mv.s + mv.a ? Math.max(0, 1 - (mf - mv.s - mv.a) / 3) : 1;
    c.save(); c.translate(X, Y); c.scale(f.face * k, -k);
    c.lineCap = 'round'; c.strokeStyle = '#fff6e8';
    for (var i = 0; i < pts.length - 1; i++) {
      c.globalAlpha = 0.5 * (1 - i / pts.length) * fade;
      c.lineWidth = (key === 'AR' || key === 'KR' || key === 'AL' || key === 'KL' ? 11 : key === 'W' ? 7 : 9) * (1 - i / pts.length);
      c.beginPath(); c.moveTo(pts[i][0], pts[i][1]); c.lineTo(pts[i + 1][0], pts[i + 1][1]); c.stroke();
    }
    c.restore();
  }

  function lerpPath(path, mf) {
    if (mf <= path[0][0]) return path[0];
    for (var i = 1; i < path.length; i++) if (mf <= path[i][0]) {
      var a = path[i - 1], b = path[i], t = (mf - a[0]) / (b[0] - a[0] || 1), o = [];
      t = t * t * (3 - 2 * t);
      for (var j = 0; j < a.length; j++) o.push(a[j] + ((b[j] == null ? a[j] : b[j]) - a[j]) * t);
      return o;
    }
    return path[path.length - 1];
  }
  function drawFighter(c, f, s, X, Y, k, colr, rimDir, J) {
    var mv = SIM.MOVES[f.move] || {}, mf = (f.mq || 0) / 4;
    if (mv.vanish && mf >= mv.vanish[0] && mf < mv.vanish[1]) return J;     // teleport: gone
    J = J || POSE.solve(f, s);
    Y -= (f.y || 0) / FX * k;
    var alpha = 1;
    if (mv.path) {   // finisher victim: render-only transform keyed to the move frame [frame, dx, dy, rot, scale, alpha]
      var pp = lerpPath(mv.path, mf);
      X += (pp[1] || 0) * k * f.face; Y -= (pp[2] || 0) * k;
      if (pp[5] != null) alpha = Math.max(0, Math.min(1, pp[5]));
      if (alpha <= 0.01) return J;
      c.save(); c.globalAlpha = alpha; c.translate(X, Y); c.rotate(-(pp[3] || 0) * f.face); var sc2 = pp[4] == null ? 1 : pp[4]; c.scale(sc2, sc2); c.translate(-X, -Y);
      mv = null;
      drawFighterBody(c, f, s, X, Y, k, colr, rimDir, J);
      c.restore();
      return J;
    }
    return drawFighterBody(c, f, s, X, Y, k, colr, rimDir, J);
  }
  function drawFighterBody(c, f, s, X, Y, k, colr, rimDir, J) {
    k *= R.bodyOf(f).sc || 1;
    var spg = R._spring;
    if (spg && (Math.abs(spg.x) > 0.05 || Math.abs(spg.y) > 0.05)) {   // procedural hit reaction layered on the keyframes: upper body recoils on a damped spring
      // rigid rotations (bone lengths preserved): the trunk pivots at the hips, the head nods at the neck
      var J2 = {}, kk; for (kk in J) J2[kk] = J[kk];
      var th = Math.max(-0.35, Math.min(0.35, -spg.x * 0.011)), nd = Math.max(-0.3, Math.min(0.3, spg.y * 0.008));
      var rotAbout = function (o, P, a) { var dx = P[0] - o[0], dy = P[1] - o[1], ca = cos(a), sa = sin(a); return [o[0] + dx * ca - dy * sa, o[1] + dx * sa + dy * ca]; };
      var UP = ['W', 'N', 'H', 'SL', 'SR', 'EL', 'ER', 'FL', 'FR'];
      for (var ui = 0; ui < UP.length; ui++) if (J[UP[ui]]) J2[UP[ui]] = rotAbout(J.P, J[UP[ui]], th);
      if (J2.H && J2.N) J2.H = rotAbout(J2.N, J2.H, nd);
      J2.a1 = J.a1 - th; J2.a2 = J.a2 - th; J2.a3 = J.a3 - th - nd;
      J = J2;
    }
    trail(c, f, s, X, Y, k, colr);
    var parts = buildParts(J, f, colr, s);
    var i;
    // rim passes (offset silhouette in rim colour), then the black body on top
    var rims = [[rimDir * 2.1, -1.2, colr.rim, 0.95], [-rimDir * 1.1, -1.9, colr.rim, 0.45]];
    for (var r = 0; r < rims.length; r++) {
      c.save();
      c.translate(X + rims[r][0], Y + rims[r][1]); c.scale(f.face * k, -k);
      c.fillStyle = rims[r][2]; c.globalAlpha = rims[r][3];
      for (i = 0; i < parts.length; i++) { c.fillStyle = rims[r][2]; parts[i].d(c, null); }
      c.restore();
    }
    c.save();
    c.translate(X, Y); c.scale(f.face * k, -k);
    for (i = 0; i < parts.length; i++) {
      c.fillStyle = '#050407';
      parts[i].d(c, parts[i].g ? colr : null);
    }
    c.restore();
    return J;
  }
  R.drawFighter = drawFighter;

  /* ---------------- projectiles ---------------- */
  function drawProj(c, p, s, X, Y, k, t) {
    var mv = SIM.MOVES[p.m], P = mv && mv.proj; if (!P) return;
    var dir = p.vx >= 0 ? 1 : -1, age = ((P.life | 0) - p.life), col = R.colors[p.o] || R.colors[0];
    if (P.draw) { c.save(); c.translate(X, Y); c.scale(dir * k, -k); c.fillStyle = '#050407'; P.draw(c, p, { t: t, age: age, col: col }); c.restore(); return; }
    c.save(); c.translate(X, Y); c.scale(dir * k, -k);
    var kind = P.kind || 'orb';
    if (kind === 'bottle' || kind === 'blade') {
      c.rotate(-age * (kind === 'bottle' ? 0.45 : 0.9));
      c.fillStyle = col.rim; c.globalAlpha = 0.8;
      c.beginPath(); c.ellipse(0, 0, kind === 'bottle' ? 15 : 13, kind === 'bottle' ? 6.5 : 3.5, 0, 0, PI * 2); c.fill();
      c.globalAlpha = 1; c.fillStyle = '#050407';
      if (kind === 'bottle') { c.fillRect(-12, -5, 16, 10); c.fillRect(4, -2.5, 9, 5); }
      else { c.beginPath(); c.moveTo(-12, 0); c.lineTo(10, -2.6); c.lineTo(13, 0); c.lineTo(10, 2.6); c.closePath(); c.fill(); }
    } else if (kind === 'wave') {
      for (var j = 0; j < 3; j++) {
        var hh = (22 - j * 6) * (0.8 + 0.2 * sin(t * 30 + j));
        c.fillStyle = j ? 'rgba(10,8,12,0.85)' : col.rim; c.globalAlpha = j ? 1 : 0.7;
        c.beginPath(); c.moveTo(-26 + j * 6, 0); c.quadraticCurveTo(-6 + j * 4, hh * 1.6, 10 - j * 3, 0); c.closePath(); c.fill();
      }
      c.globalAlpha = 0.5; c.fillStyle = 'rgba(80,60,50,1)';
      for (j = 0; j < 5; j++) { circ(c, -30 - j * 7, 3 + (j % 2) * 3, 3.5 - j * 0.5); c.fill(); }
    } else { // orb / default: dark core with a rim-coloured corona
      var g = c.createRadialGradient(0, 0, 2, 0, 0, 22);
      g.addColorStop(0, '#000'); g.addColorStop(0.45, '#050407'); g.addColorStop(0.62, col.rim); g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g; circ(c, 0, 0, 22); c.fill();
      c.fillStyle = '#050407'; for (j = 0; j < 4; j++) { circ(c, -14 - j * 7, sin(t * 20 + j) * 3, 6 - j * 1.3); c.fill(); }
    }
    c.restore();
  }

  /* ---------------- arenas ---------------- */
  var ARENAS = R.ARENAS = [
    { name: 'Rooftop Dusk', sky: ['#1b0c33', '#5a1d5e', '#d0436a', '#ff9a4a', '#ffe0a0'], glow: 'rgba(255,214,150,', far: '#3b1740', crowd: '#24102a', fence: '#1a0b1e', floor: ['#3a1830', '#14070f'], haze: 'rgba(255,150,110,', beam: 'rgba(255,220,170,', kind: 0 },
    { name: 'Sodium Warehouse', sky: ['#140904', '#3b1a08', '#9a4410', '#f08a20', '#ffd27a'], glow: 'rgba(255,190,90,', far: '#2a1206', crowd: '#1c0c05', fence: '#140803', floor: ['#3a2210', '#120804'], haze: 'rgba(255,160,60,', beam: 'rgba(255,200,110,', kind: 1 },
    { name: 'Neon Arena', sky: ['#020d16', '#06283a', '#0b6c80', '#22d2c8', '#c8fff2'], glow: 'rgba(170,255,240,', far: '#082430', crowd: '#04141c', fence: '#03101a', floor: ['#0c2a34', '#02090d'], haze: 'rgba(80,240,220,', beam: 'rgba(190,255,245,', kind: 2 }
  ];
  var meshPat = null, meshKey = '';
  function mesh(c, col) {
    if (meshPat && meshKey === col) return meshPat;
    var m = document.createElement('canvas'); m.width = m.height = 14;
    var g = m.getContext('2d');
    g.strokeStyle = col; g.lineWidth = 1.3;
    g.beginPath(); g.moveTo(0, 0); g.lineTo(14, 14); g.moveTo(14, 0); g.lineTo(0, 14); g.stroke();
    meshPat = c.createPattern(m, 'repeat'); meshKey = col;
    return meshPat;
  }
  function hash(i) { var x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }

  function drawArena(c, cam, t, ai) {
    var A = ARENAS[ai] || ARENAS[0], k = cam.k, fy = cam.fy, i, x, y;
    var hz = fy - 150 * k;                       // horizon line (behind the cage)
    // sky / back wall
    var g = c.createLinearGradient(0, 0, 0, fy);
    g.addColorStop(0, A.sky[0]); g.addColorStop(0.35, A.sky[1]); g.addColorStop(0.62, A.sky[2]); g.addColorStop(0.84, A.sky[3]); g.addColorStop(1, A.sky[4]);
    c.fillStyle = g; c.fillRect(0, 0, W, fy + 2);
    var cx = W / 2 - cam.x * k * 0.06;
    // big backlight behind the fighters
    var rg = c.createRadialGradient(cx, fy - 70 * k, 10, cx, fy - 70 * k, Math.max(W, H) * 0.75);
    rg.addColorStop(0, A.glow + '0.95)'); rg.addColorStop(0.18, A.glow + '0.55)'); rg.addColorStop(0.5, A.glow + '0.12)'); rg.addColorStop(1, A.glow + '0)');
    c.fillStyle = rg; c.fillRect(0, 0, W, fy + 2);

    var px = function (wx, pf) { return W / 2 + (wx - cam.x * pf) * k * (0.55 + 0.45 * pf); };
    c.fillStyle = A.far;
    if (A.kind === 0) {
      // sun + skyline
      var sg = c.createRadialGradient(cx, hz - 10 * k, 0, cx, hz - 10 * k, 120 * k);
      sg.addColorStop(0, 'rgba(255,245,210,1)'); sg.addColorStop(0.35, 'rgba(255,200,130,0.85)'); sg.addColorStop(1, 'rgba(255,140,90,0)');
      c.fillStyle = sg; c.fillRect(cx - 130 * k, hz - 140 * k, 260 * k, 260 * k);
      c.fillStyle = A.far;
      for (i = -14; i < 15; i++) {
        var bw = (40 + hash(i) * 60), bh = 30 + hash(i + 50) * 110 * (Math.abs(i) < 3 ? 0.5 : 1);
        x = px(i * 90 - 20, 0.15); y = hz + 30 * k;
        c.fillRect(x, y - bh * k, bw * k, bh * k + 2);
        if (hash(i + 9) > 0.55) c.fillRect(x + bw * k * 0.45, y - (bh + 30) * k, 2.2 * k, 30 * k);
      }
      var hz2 = c.createLinearGradient(0, hz - 140 * k, 0, hz + 40 * k);
      hz2.addColorStop(0, 'rgba(255,150,120,0)'); hz2.addColorStop(1, 'rgba(255,170,120,0.55)');
      c.fillStyle = hz2; c.fillRect(0, hz - 140 * k, W, 180 * k);
      c.fillStyle = 'rgba(255,200,120,0.5)';
      for (i = -14; i < 15; i++) for (var j = 0; j < 3; j++) if (hash(i * 7 + j) > 0.72) {
        x = px(i * 90 - 20 + 10 + (j % 2) * 18, 0.15); y = hz + 30 * k - (20 + j * 22) * k;
        c.fillRect(x, y, 4 * k, 5 * k);
      }
    } else if (A.kind === 1) {
      // brick wall with tall backlit windows, light shafts
      for (i = -6; i < 7; i++) {
        x = px(i * 230, 0.3); var ww = 90 * k * 0.7, wy = fy - 470 * k * 0.75, wh = 300 * k * 0.75;
        var wg = c.createLinearGradient(0, wy, 0, wy + wh);
        wg.addColorStop(0, 'rgba(255,230,160,0.95)'); wg.addColorStop(1, 'rgba(255,160,60,0.6)');
        c.fillStyle = wg; c.fillRect(x - ww / 2, wy, ww, wh);
        c.fillStyle = A.far; c.fillRect(x - 2 * k, wy, 4 * k, wh); c.fillRect(x - ww / 2, wy + wh * 0.33, ww, 3 * k); c.fillRect(x - ww / 2, wy + wh * 0.66, ww, 3 * k);
      }
      c.save(); c.globalCompositeOperation = 'lighter';
      for (i = -6; i < 7; i++) {
        x = px(i * 230, 0.3); var top = fy - 470 * k * 0.75;
        var lg = c.createLinearGradient(x, top, x + 160 * k, fy);
        lg.addColorStop(0, A.beam + '0.22)'); lg.addColorStop(1, A.beam + '0)');
        c.fillStyle = lg; c.beginPath();
        c.moveTo(x - 32 * k, top); c.lineTo(x + 32 * k, top); c.lineTo(x + 230 * k, fy); c.lineTo(x + 90 * k, fy); c.closePath(); c.fill();
      }
      c.restore();
      // hanging sodium lamps
      for (i = -5; i < 6; i++) {
        x = px(i * 260 + 130, 0.55); y = fy - 330 * k;
        c.fillStyle = A.far; c.fillRect(x - 1, 0, 2, y); c.beginPath(); c.moveTo(x - 14 * k, y + 8 * k); c.lineTo(x + 14 * k, y + 8 * k); c.lineTo(x + 6 * k, y); c.lineTo(x - 6 * k, y); c.fill();
        c.save(); c.globalCompositeOperation = 'lighter';
        var cg = c.createLinearGradient(0, y, 0, fy);
        cg.addColorStop(0, A.beam + '0.35)'); cg.addColorStop(1, A.beam + '0)');
        c.fillStyle = cg; c.beginPath(); c.moveTo(x - 10 * k, y + 8 * k); c.lineTo(x + 10 * k, y + 8 * k); c.lineTo(x + 110 * k, fy); c.lineTo(x - 110 * k, fy); c.fill();
        var bg = c.createRadialGradient(x, y + 10 * k, 0, x, y + 10 * k, 26 * k);
        bg.addColorStop(0, 'rgba(255,240,200,1)'); bg.addColorStop(1, 'rgba(255,170,60,0)');
        c.fillStyle = bg; c.fillRect(x - 26 * k, y - 16 * k, 52 * k, 52 * k);
        c.restore();
      }
    } else {
      // arena tiers + rig with sweeping beams
      for (var tier = 0; tier < 3; tier++) {
        c.fillStyle = tier === 0 ? '#06303c' : tier === 1 ? '#052430' : '#041a24';
        y = fy - (420 - tier * 90) * k * 0.8;
        c.fillRect(0, y, W, 6 * k);
        c.fillStyle = 'rgba(120,255,240,0.25)';
        for (i = -20; i < 21; i++) { if (hash(i + tier * 40) > 0.6) { x = px(i * 70, 0.2 + tier * 0.1); c.fillRect(x, y - 3 * k, 3 * k, 2 * k); } }
      }
      c.fillStyle = A.far; c.fillRect(0, fy - 520 * k, W, 10 * k);
      c.save(); c.globalCompositeOperation = 'lighter';
      for (i = 0; i < 6; i++) {
        x = W * (0.1 + i * 0.16); y = fy - 515 * k;
        var sw = sin(t * 0.5 + i * 1.7) * 0.35 + (i % 2 ? 0.2 : -0.2);
        var ex = x + sin(sw) * 520 * k, ey = y + cos(sw) * 520 * k;
        var bgr = c.createLinearGradient(x, y, ex, ey);
        var colb = i % 3 === 1 ? 'rgba(255,80,200,' : A.beam;
        bgr.addColorStop(0, colb + '0.4)'); bgr.addColorStop(1, colb + '0)');
        c.fillStyle = bgr; c.beginPath();
        var pxn = cos(sw) * 8 * k, pyn = -sin(sw) * 8 * k, pxw = cos(sw) * 70 * k, pyw = -sin(sw) * 70 * k;
        c.moveTo(x - pxn, y - pyn); c.lineTo(x + pxn, y + pyn); c.lineTo(ex + pxw, ey + pyw); c.lineTo(ex - pxw, ey - pyw); c.closePath(); c.fill();
        c.fillStyle = 'rgba(220,255,250,0.9)'; circ(c, x, y + 4 * k, 5 * k); c.fill();
      }
      c.restore();
    }

    // haze over the crowd
    var hg = c.createLinearGradient(0, fy - 200 * k, 0, fy);
    hg.addColorStop(0, A.haze + '0)'); hg.addColorStop(0.6, A.haze + '0.22)'); hg.addColorStop(1, A.haze + '0.38)');
    c.fillStyle = hg; c.fillRect(0, fy - 200 * k, W, 200 * k);

    // cage: back fence with posts and mesh
    var fenceTop = fy - 120 * k, fenceBot = fy - 24 * k;
    c.save();
    c.globalAlpha = 0.32;
    c.fillStyle = mesh(c, A.fence);
    c.translate(-(cam.x * 0.8 * k) % 14, 0);
    c.fillRect(-14, fenceTop, W + 28, fenceBot - fenceTop);
    c.restore();
    c.fillStyle = A.fence;
    c.fillRect(0, fenceTop - 4 * k, W, 5 * k);                // top rail
    c.fillRect(0, fenceBot - 2 * k, W, 26 * k + 2);            // padded apron
    var spacing = 300;
    for (var pw = Math.floor((cam.x * 0.8 - W / k) / spacing) * spacing; pw < cam.x * 0.8 + W / k; pw += spacing) {
      x = W / 2 + (pw - cam.x * 0.8) * k;
      c.fillRect(x - 5 * k, fenceTop - 14 * k, 10 * k, fenceBot - fenceTop + 40 * k);
      c.beginPath(); c.arc(x, fenceTop - 14 * k, 6 * k, 0, PI * 2); c.fill();
    }
    // floor
    var fg = c.createLinearGradient(0, fy, 0, H);
    fg.addColorStop(0, A.floor[0]); fg.addColorStop(1, A.floor[1]);
    c.fillStyle = fg; c.fillRect(0, fenceBot + 24 * k - 2, W, H);
    var fl = c.createRadialGradient(cx, fy, 0, cx, fy, W * 0.7);
    fl.addColorStop(0, A.glow + '0.35)'); fl.addColorStop(1, A.glow + '0)');
    c.fillStyle = fl; c.fillRect(0, fy - 24 * k, W, H);
    // mat logo ring
    c.strokeStyle = 'rgba(255,255,255,0.06)'; c.lineWidth = 3 * k;
    c.beginPath(); c.ellipse(W / 2 - cam.x * k, fy + 14 * k, 180 * k, 16 * k, 0, 0, PI * 2); c.stroke();
    // edge of the cage at the walls
    for (var sd = -1; sd <= 1; sd += 2) {
      x = W / 2 + (sd * (SIM.WALL + 40) - cam.x) * k;
      c.fillStyle = A.fence; c.globalAlpha = 0.85;
      c.fillRect(x - 6 * k, fy - 300 * k, 12 * k, 320 * k);
      c.globalAlpha = 0.35; c.fillStyle = mesh(c, A.fence);
      c.fillRect(sd < 0 ? 0 : x, fy - 300 * k, sd < 0 ? Math.max(0, x) : W, 300 * k);
      c.globalAlpha = 1;
    }
  }

  /* ---------------- fx (render-side, rollback-safe: driven by deduped events) ---------------- */
  var zFront = 1, zFrame = 0, zMv = [-1, -1];   // fighter draw order memory (render-only)
  var parts = [], flashes = [], shake = 0, shakeT = 0, zoomKick = 0, crowdEx = 0, lastT = 0, rt = 0;
  var camS = null;
  R.fx = function (e, s) {
    if (!s) return;
    var f, o;
    if (e.t === 'hit' || e.t === 'block' || e.t === 'kd' || e.t === 'ko') {
      f = s.p[e.p]; o = s.p[1 - e.p];
      if (!f || !o) return;
      var J = POSE.solve(o, s);
      var loc = e.t === 'block' ? J.FL : e.z === 2 ? J.KL : e.z === 1 ? [J.W[0] + 6, J.W[1] + 6] : J.H;
      var osc = R.bodyOf(o).sc || 1, wx = o.x / FX + loc[0] * o.face * osc, wy = loc[1] * osc + (o.y || 0) / FX;
      // weapon hits: the spark sits where the blade / stick actually meets the body (tip clamped onto the victim)
      var Df = R.defOf(f), mvA = SIM.MOVES[e.mv != null ? e.mv : f.move] || SIM.MOVES[f.move];
      if ((e.t === 'hit' || e.t === 'block') && !e.proj && Df && Df.weapon && (e.wpn || (mvA && mvA.trail === 'W'))) {
        try {
          var JA = POSE.solve(f, s), tp = weaponTip(JA, Df.weapon), fsc = R.bodyOf(f).sc || 1;
          var tx = f.x / FX + tp[0] * f.face * fsc, ty = tp[1] * fsc + (f.y || 0) / FX, ox = o.x / FX, top = (J.H[1] + 10) * osc + (o.y || 0) / FX;
          wx = Math.max(ox - 24 * osc, Math.min(ox + 24 * osc, tx)); wy = Math.max(8 + (o.y || 0) / FX, Math.min(top, ty));
        } catch (err) {}
      }
      if (e.t === 'hit') {
        var hv = e.hv || 0;
        if (flashes.length > 2) flashes.splice(0, flashes.length - 2);
        if (parts.length > 120) parts.splice(0, parts.length - 120);
        flashes.push({ x: wx, y: wy, t: 0, life: 0.14 + hv * 0.04, r: 18 + hv * 9, dir: f.face, block: 0 });
        var n = 6 + hv * 8;
        for (var i = 0; i < n; i++) {
          var a = (Math.random() - 0.5) * 1.6 + (f.face > 0 ? 0 : PI) + (e.z === 0 ? 0.25 : 0) * f.face;
          var sp = 90 + Math.random() * 260 * (1 + hv * 0.4);
          parts.push({ x: wx, y: wy, vx: cos(a) * sp, vy: sin(a) * sp * 0.6 + 60 + Math.random() * 120, life: 0.4 + Math.random() * 0.5, t: 0, r: 1 + Math.random() * 2.2, kind: 0 });
        }
        // blade cuts / slices: a short blood splash that flies off and fades (never marks the body or floor)
        var bk = Df && Df.weapon && Df.weapon.kind, bmn = e.mv != null && SIM.moveName ? String(SIM.moveName(e.mv)) : '';
        var blade = e.proj ? e.pk === 'blade' : (e.wpn || (mvA && mvA.trail === 'W')) && (bk === 'twin' || bk === 'hatchet' || (bk === 'cane' && /IAIDO|RIPOSTE|CRESCENT|PETALS|FIN/.test(bmn)));
        if (blade && R.blood !== false) {
          var bn = 10 + hv * 9 + (e.ctr ? 6 : 0), bdir = f.face > 0 ? 0 : PI;
          for (var bi = 0; bi < bn; bi++) {
            var ba = bdir + (Math.random() - 0.35) * 1.5 * f.face, bsp = 140 + Math.random() * 320 * (1 + hv * 0.35);
            parts.push({ x: wx, y: wy, vx: cos(ba) * bsp, vy: Math.abs(sin(ba)) * bsp * 0.5 + 80 + Math.random() * 200, life: 0.35 + Math.random() * 0.45, t: 0, r: 1.3 + Math.random() * 2.4, kind: 2 });
          }
          for (bi = 0; bi < 3 + hv * 2; bi++) parts.push({ x: wx, y: wy, vx: f.face * (40 + Math.random() * 90), vy: 40 + Math.random() * 90, life: 0.18 + Math.random() * 0.12, t: 0, r: 5 + Math.random() * 5, kind: 2, mist: 1 });
        }
        var spr = springs[o.i]; spr.vx -= (40 + (e.dv || 40) * 2.2) * (e.z === 1 ? 0.6 : 1); spr.vy += e.z === 0 ? 30 : -50;
        shake = Math.max(shake, (hv >= 2 ? 11 : hv === 1 ? 6 : 2.5) * Math.min(1.6, 0.6 + (e.dv || 50) / 90)); shakeT = 0;
        if (hv >= 2 || e.ctr) zoomKick = Math.max(zoomKick, 0.05 + hv * 0.015);
      } else if (e.t === 'block') {
        flashes.push({ x: wx, y: wy, t: 0, life: 0.1, r: 14, dir: f.face, block: 1 });
        shake = Math.max(shake, 1.5);
      } else if (e.t === 'kd' || e.t === 'ko') {
        shake = Math.max(shake, 14); zoomKick = Math.max(zoomKick, 0.1); crowdEx = 1;
      }
    } else if (e.t === 'slam' || e.t === 'td') {
      f = s.p[e.p];
      if (e.t === 'slam') { shake = Math.max(shake, 7); dust(f.x / FX + f.face * 50, 20); crowdEx = Math.max(crowdEx, 0.6); }
    } else if (e.t === 'sprawl') crowdEx = Math.max(crowdEx, 0.4);
    else if (e.t === 'land' || e.t === 'bounce' || e.t === 'wallbounce') {
      f = s.p[e.p]; dust(f.x / FX, e.t === 'land' && !e.hard ? 6 : 16); shake = Math.max(shake, e.hard || e.t !== 'land' ? 8 : 3);
    } else if (e.t === 'step') {
      for (var q = 0; q < 2; q++) { f = s.p[q]; if ((f.ms || 85) >= 110 && f.move === SIM.M.WALK) { dust(f.x / FX, 3); shake = Math.max(shake, 1.2); } }
    } else if (e.t === 'clash' || e.t === 'clang' || e.t === 'parry') {
      var cx = e.x != null ? e.x / FX : s.p[e.p >= 0 ? e.p : 0].x / FX, cy = e.y != null ? e.y : 110;
      flashes.push({ x: cx, y: cy, t: 0, life: 0.22, r: 34, dir: 1, block: 1 }); shake = Math.max(shake, 6);
      for (var ci = 0; ci < 14; ci++) { var ca = Math.random() * PI * 2, cs = 120 + Math.random() * 240; parts.push({ x: cx, y: cy, vx: cos(ca) * cs, vy: sin(ca) * cs, life: 0.3 + Math.random() * 0.3, t: 0, r: 1.2 + Math.random() * 1.5, kind: 0 }); }
    } else if (e.t === 'eclipseHit') {   // Finisher Combo blows: a blade's main blow throws a bigger splash (flies off, never marks), others a dust burst
      f = s.p[e.p]; var vo = s.p[1 - e.p], Dw2 = R.defOf(f), wk = Dw2 && Dw2.weapon && Dw2.weapon.kind, fmv = Dw2 && Dw2._fin && SIM.MOVES[Dw2._fin.move];
      var bl2 = (wk === 'twin' || wk === 'hatchet' || wk === 'cane') && !(fmv && fmv.nowpn), vx0 = vo.x / FX, dir2 = f.face;
      flashes.push({ x: vx0, y: 100, t: 0, life: e.main ? 0.3 : 0.16, r: e.main ? 60 : 28, dir: dir2, block: 0 });
      if (bl2 && e.main && R.blood !== false) {
        for (var b2 = 0; b2 < 64; b2++) { var a2 = (dir2 > 0 ? 0 : PI) + (Math.random() - 0.4) * 2.2 * dir2, v2 = 160 + Math.random() * 520; parts.push({ x: vx0 + cos(a2) * v2 * 0.04, y: 80 + Math.random() * 50 + Math.abs(sin(a2)) * v2 * 0.02, vx: cos(a2) * v2, vy: Math.abs(sin(a2)) * v2 * 0.6 + 100 + Math.random() * 260, life: 0.45 + Math.random() * 0.55, t: 0, r: 1.5 + Math.random() * 3, kind: 2 }); }
        for (b2 = 0; b2 < 10; b2++) parts.push({ x: vx0, y: 100, vx: dir2 * (40 + Math.random() * 140), vy: 30 + Math.random() * 120, life: 0.25 + Math.random() * 0.2, t: 0, r: 7 + Math.random() * 7, kind: 2, mist: 1 });
      } else if (e.main) { dust(vx0, 26); smoke(vx0, 60, 14); }
      else if (bl2 && R.blood !== false && !eclAfterMain(s, e)) { for (var b3 = 0; b3 < 14; b3++) { var a3 = (dir2 > 0 ? 0 : PI) + (Math.random() - 0.4) * 1.4 * dir2, v3 = 140 + Math.random() * 300; parts.push({ x: vx0, y: 100, vx: cos(a3) * v3, vy: Math.abs(sin(a3)) * v3 * 0.5 + 80, life: 0.35 + Math.random() * 0.4, t: 0, r: 1.3 + Math.random() * 2.2, kind: 2 }); } }
      else dust(vx0, 8);
    } else if (e.t === 'teleport' || e.t === 'eclipse') {
      f = s.p[e.p]; smoke(f.x / FX, 90, e.t === 'eclipse' ? 30 : 16);
      if (e.t === 'eclipse') { flashAmt = 1; zoomKick = Math.max(zoomKick, 0.12); crowdEx = 1; }
    } else if (e.t === 'guardbreak' || e.t === 'offbalance') { shake = Math.max(shake, 8); zoomKick = Math.max(zoomKick, 0.06); }
  };
  /* ---------------- Eclipse: setup card, cinematic camera, stamp (all keyed to s.ecl / s.eclT: rollback re-renders it) ---------------- */
  function hashN(n) { var x = Math.sin(n * 12.9898) * 43758.5453; return x - Math.floor(x); }
  function sm(t) { t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); }
  var CAM0 = [[0, { zoom: 1.12, pan: 0 }], [6, { zoom: 1.14, pan: 0 }], [42, { zoom: 1.62, pan: 0.25, tilt: -0.03 }], [70, { zoom: 1.78, pan: 0.45, tilt: 0.03, shake: 5 }], [100, { zoom: 1.48, pan: 0.2, tilt: -0.01 }], [150, { zoom: 1.3, pan: 0 }]];
  // finisher cam keys: [[frame, {zoom, pan, tilt, shake}], ...]; zoom x fit, pan = fraction of the way toward the victim (negative = behind the winner), tilt rad, shake px
  function camAt(keys, T) {
    var o = { zoom: 1, pan: 0, tilt: 0, shake: 0 }, i, a, b;
    if (!keys || !keys.length) keys = CAM0;
    if (T <= keys[0][0]) a = b = keys[0]; else { a = keys[keys.length - 1]; b = a; for (i = 1; i < keys.length; i++) if (T <= keys[i][0]) { a = keys[i - 1]; b = keys[i]; break; } }
    var u = b === a ? 0 : sm((T - a[0]) / (b[0] - a[0]));
    ['zoom', 'pan', 'tilt', 'shake'].forEach(function (k) { var va = a[1][k] != null ? a[1][k] : (k === 'zoom' ? 1 : 0), vb = b[1][k] != null ? b[1][k] : va; o[k] = va + (vb - va) * (k === 'shake' ? (u < 0.5 ? 1 : 1 - u) : u); });
    return o;
  }
  R.eclipseCamAt = camAt;
  // the latest Finisher Combo impact beat at or before eclT, with its age in rendered frames (the main blow's freeze counts down s.hs,
  // so the flash and shockwave keep moving while the sim stands still). Pure function of the state: rollback re-renders it.
  function eclImpact(s, ET) {
    var H = SIM.eclHits ? SIM.eclHits(s) : [], h = null, i;
    for (i = 0; i < H.length; i++) if (H[i].T <= ET) h = H[i];
    if (!h) return null;
    var fz = SIM.ECL_FREEZE || 5, age = h.main ? (ET === h.T ? fz - Math.max(0, s.hs | 0) : ET - h.T + fz) : ET - h.T;
    return { h: h, age: age, main: h.main };
  }
  R.eclImpact = eclImpact;
  function eclAfterMain(s, e) { var H = SIM.eclHits ? SIM.eclHits(s) : [], m = -1; for (var i = 0; i < H.length; i++) if (H[i].main) m = H[i].n; return m >= 0 && e.n > m; }   // a beat after the main blow is the body landing, not a cut
  // black sun: a black disc with a corona in the winner's colour, rising behind the victim as the stamp lands
  function blackSun(c, x, y, r, col, u, T) {
    if (u <= 0) return;
    c.save(); c.globalAlpha = Math.min(1, u);
    var g = c.createRadialGradient(x, y, r * 0.9, x, y, r * 2.6);
    g.addColorStop(0, col); g.addColorStop(0.18, 'rgba(255,243,224,0.55)'); g.addColorStop(0.45, 'rgba(0,0,0,0)');
    c.globalCompositeOperation = 'lighter'; c.fillStyle = g; c.fillRect(x - r * 2.7, y - r * 2.7, r * 5.4, r * 5.4);
    c.strokeStyle = col; c.lineWidth = Math.max(1, r * 0.025);
    for (var i = 0; i < 14; i++) {   // slow corona rays
      var a = i / 14 * PI * 2 + T * 0.004, l = r * (1.25 + 0.55 * hashN(i * 3.7 + 1));
      c.globalAlpha = Math.min(1, u) * (0.25 + 0.3 * hashN(i * 9.1 + ((T >> 3) % 5)));
      c.beginPath(); c.moveTo(x + cos(a) * r * 1.04, y + sin(a) * r * 1.04); c.lineTo(x + cos(a) * l, y + sin(a) * l); c.stroke();
    }
    c.globalCompositeOperation = 'source-over'; c.globalAlpha = Math.min(1, u);
    c.fillStyle = '#000'; c.beginPath(); c.arc(x, y, r, 0, PI * 2); c.fill();
    c.strokeStyle = 'rgba(255,243,224,0.85)'; c.lineWidth = Math.max(1, r * 0.02); c.beginPath(); c.arc(x, y, r, 0, PI * 2); c.stroke();
    c.restore();
  }
  // shockwave ring + screen crack lines from the main blow (seeded by the beat frame: same on every machine)
  function shockAndCracks(c, x, y, k, I, col) {
    var age = I.age, seed = I.h.T * 13.7 + 1;
    if (age < 36) {
      var u = age / 36, e = 1 - Math.pow(1 - u, 3), rr = k * (18 + (I.main ? 460 : 160) * e);
      c.save(); c.globalCompositeOperation = 'lighter';
      c.strokeStyle = 'rgba(255,243,224,' + (1 - u) * (I.main ? 0.95 : 0.5) + ')'; c.lineWidth = k * ((I.main ? 16 : 6) * (1 - u) + 1);
      c.beginPath(); c.ellipse(x, y, rr, rr * 0.82, 0, 0, PI * 2); c.stroke();
      if (I.main && age > 3) { var r2 = k * (14 + 300 * (1 - Math.pow(1 - Math.max(0, (age - 3) / 33), 3))); c.strokeStyle = col; c.globalAlpha = (1 - u) * 0.8; c.lineWidth = k * 5 * (1 - u) + 1; c.beginPath(); c.ellipse(x, y, r2, r2 * 0.82, 0, 0, PI * 2); c.stroke(); }
      c.restore();
    }
    if (!I.main || age >= 64) return;
    var grow = Math.min(1, (age + 1) / 3), fade = age < 40 ? 1 : 1 - (age - 40) / 24, L = Math.max(W, H) * 0.75;
    c.save(); c.lineJoin = 'miter'; c.lineCap = 'butt';
    for (var pass = 0; pass < 2; pass++) {
      c.strokeStyle = pass ? 'rgba(255,248,236,' + 0.9 * fade + ')' : 'rgba(0,0,0,' + 0.7 * fade + ')'; c.lineWidth = pass ? 1.3 : 3.4;
      c.beginPath();
      for (var i = 0; i < 9; i++) {
        var a = i / 9 * PI * 2 + (hashN(seed + i) - 0.5) * 0.5, px = x, py = y, segs = 6;
        c.moveTo(px, py);
        for (var j = 1; j <= segs; j++) {
          var d = L * grow * j / segs * (0.55 + 0.45 * hashN(seed + i * 7 + 3)), aj = a + (hashN(seed + i * 31 + j) - 0.5) * 0.55;
          var nx = x + cos(aj) * d, ny = y + sin(aj) * d;
          c.lineTo(nx, ny);
          if (j === 2 && hashN(seed + i * 5) > 0.4) { var ab = aj + (hashN(seed + i * 11) > 0.5 ? 0.7 : -0.7); c.lineTo(nx + cos(ab) * L * 0.12 * grow, ny + sin(ab) * L * 0.12 * grow); c.moveTo(nx, ny); }
          px = nx; py = ny;
        }
      }
      c.stroke();
    }
    c.restore();
  }
  // the stamp and setup card use the display font: make sure the canvas has it even if no DOM text used that weight yet
  // (the stylesheet loads async, so keep asking until the face is ready)
  var fontOk = false, fontAsk = -9;
  function ensureFonts(t) {
    if (fontOk || !document.fonts || !document.fonts.load) return;
    try {
      fontOk = document.fonts.check('800 40px "Barlow Condensed"') && document.fonts.check('600 20px "Barlow"');
      if (!fontOk && t - fontAsk > 0.5) { fontAsk = t; ['800 40px "Barlow Condensed"', '700 40px "Barlow Condensed"', '600 20px "Barlow"'].forEach(function (f) { document.fonts.load(f); }); }
    } catch (e) { fontOk = true; }
  }
  ensureFonts(0);
  function eclState(s) { return (s.ph === SIM.PHASE.KO || s.ph === SIM.PHASE.END) && s.winner >= 0 ? s.ecl | 0 : 0; }
  function accent(D, fb) { return (D && D.color) || fb || '#ff6a2c'; }
  function stamp(c, T, title, sub1, sub2, col) {
    if (T < 0) return;
    var u = sm(T / 8), big = Math.round(Math.min(W * 0.16, H * 0.2)), cx = W / 2, cy = H * 0.42;
    c.save(); c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = '800 ' + big + 'px "Barlow Condensed", sans-serif';
    var tw = c.measureText(title).width;
    if (tw > W * 0.88) { big = Math.floor(big * W * 0.88 / tw); c.font = '800 ' + big + 'px "Barlow Condensed", sans-serif'; tw = c.measureText(title).width; }
    // the name card is cut in by a slash: a bright diagonal sweeps across and the title exists only behind it
    var sx = -W * 0.25 + W * 1.5 * sm(T / 7), sk = H * 0.35;
    if (T < 12) {
      c.save(); c.globalAlpha = T < 7 ? 1 : 1 - (T - 7) / 5; c.globalCompositeOperation = 'lighter';
      c.fillStyle = '#fff3e0'; c.beginPath(); c.moveTo(sx - 3 + sk, cy - big); c.lineTo(sx + 5 + sk, cy - big); c.lineTo(sx + 5 - sk, cy + big); c.lineTo(sx - 3 - sk, cy + big); c.fill();
      c.fillStyle = col; c.globalAlpha *= 0.5; c.fillRect(-10, cy - 2, Math.max(0, sx + 10), 4);
      c.restore();
    }
    // settles from a slight overscale after the cut
    var scl = T < 8 ? 1.12 - 0.12 * u : 1 + Math.max(0, 0.04 - (T - 8) * 0.01);
    c.save();
    if (T < 7) { c.beginPath(); c.moveTo(-10, cy - big * 1.2); c.lineTo(sx + sk * 1.2, cy - big * 1.2); c.lineTo(sx - sk * 1.2, cy + big * 1.2); c.lineTo(-10, cy + big * 1.2); c.closePath(); c.clip(); }
    c.translate(cx, cy); c.scale(scl, scl);
    c.fillStyle = 'rgba(0,0,0,0.6)'; c.fillText(title, 4, 6);
    var sw = (T * 0.035) % 1.6 - 0.3;   // colour sweep across the letters
    var g = c.createLinearGradient(-tw / 2, 0, tw / 2, 0);
    g.addColorStop(0, '#fff3e0'); g.addColorStop(Math.max(0, Math.min(1, sw - 0.15)), '#fff3e0'); g.addColorStop(Math.max(0, Math.min(1, sw)), col); g.addColorStop(Math.max(0, Math.min(1, sw + 0.15)), '#fff3e0'); g.addColorStop(1, '#fff3e0');
    c.globalAlpha = Math.min(1, T / 4); c.fillStyle = g; c.fillText(title, 0, 0);
    c.lineWidth = 2; c.strokeStyle = col; c.globalAlpha *= 0.7; c.strokeText(title, 0, 0);
    c.restore();
    if (T > 18 && sub1) { c.globalAlpha = sm((T - 18) / 12); c.fillStyle = col; c.font = '700 ' + Math.round(Math.max(big * 0.32, Math.min(W, H) * 0.045)) + 'px "Barlow Condensed", sans-serif'; c.fillText(sub1, cx, cy + big * 0.62 + Math.min(W, H) * 0.01); }
    if (T > 34 && sub2) { var su = sm((T - 34) / 10); c.globalAlpha = su; c.fillStyle = '#fff3e0'; c.font = '600 ' + Math.round(Math.max(big * 0.2, Math.min(W, H) * 0.03)) + 'px "Barlow", sans-serif'; c.fillText(sub2, cx + (1 - su) * W * 0.35, cy + Math.max(big * 0.98, big * 0.62 + Math.min(W, H) * 0.06)); }
    c.restore();
  }
  function letterbox(c, u) { var bar = H * 0.11 * u; c.fillStyle = '#000'; c.fillRect(-20, -20, W + 40, bar + 20); c.fillRect(-20, H - bar, W + 40, bar + 20); }
  function drawEclipse(c, s, cam, k, toX, toY, t, ecl) {
    var w = s.p[s.winner], l = s.p[1 - s.winner]; if (!w || !l) return;
    ensureFonts(t);
    var T = s.eclT | 0, Dw = R.defOf(w), Dl = R.defOf(l), col = accent(Dw, R.colors[s.winner] && R.colors[s.winner].rim);
    var wn = ((Dw && Dw.name) || 'Winner').toUpperCase(), ln = ((Dl && Dl.name) || '').toUpperCase();
    if (ecl === 1) {
      // spotlight on both fighters, lights down
      var mx = (toX(w.x / FX) + toX(l.x / FX)) / 2, rr = Math.abs(toX(w.x / FX) - toX(l.x / FX)) / 2 + 90 * k, dim = sm(T / 30) * 0.82;
      var g = c.createRadialGradient(mx, toY(80), rr * 0.6, mx, toY(80), rr * 2.2);
      g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,' + dim + ')');
      c.fillStyle = g; c.fillRect(-20, -20, W + 40, H + 40);
      if (R.eclipseCard !== false && T > 6) {
        var a = sm((T - 6) / 10), cy = H * 0.2, fs = Math.round(Math.min(W * 0.085, H * 0.11));
        c.save(); c.globalAlpha = a; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.font = '800 ' + fs + 'px "Barlow Condensed", sans-serif';
        var ptw = c.measureText('FINISHER COMBO!').width, pf = ptw > W * 0.9 ? W * 0.9 / ptw : 1;
        var pulse = (1 + 0.03 * sin(T * 0.25)) * pf; c.translate(W / 2, cy); c.scale(pulse, pulse);
        c.fillStyle = 'rgba(0,0,0,0.55)'; c.fillText('FINISHER COMBO!', 3, 4);
        c.fillStyle = '#fff3e0'; c.fillText('FINISHER COMBO!', 0, 0);
        c.restore();
        // countdown bar
        var left = Math.max(0, 1 - T / SIM.ECL_WINDOW), bw = Math.min(W * 0.4, 420), bh = Math.max(5, H * 0.012);
        c.save(); c.globalAlpha = a; c.fillStyle = 'rgba(255,255,255,0.15)'; c.fillRect(W / 2 - bw / 2, cy + fs * 0.62, bw, bh);
        c.fillStyle = left < 0.25 && (T >> 3) % 2 ? '#fff' : col; c.fillRect(W / 2 - bw / 2, cy + fs * 0.62, bw * left, bh);
        if (Dw && Dw.finisher && (R.eclipseHint || s.train)) { c.font = '600 ' + Math.round(fs * 0.24) + 'px "Barlow", sans-serif'; c.fillStyle = 'rgba(255,243,224,0.8)'; c.textAlign = 'center'; c.fillText(Dw.finisher.input + '  ·  ' + (Dw.finisher.range || 'close') + ' range  ·  B + Block: Mercy', W / 2, cy + fs * 0.62 + bh + fs * 0.3); }
        c.restore();
      }
      return;
    }
    if (ecl === 2 || ecl === 4) {
      var fl = SIM.eclLen ? SIM.eclLen(s) : 120, TT = ecl === 4 ? fl + SIM.ECL_STAMP : T;
      var I = ecl === 2 ? eclImpact(s, T) : null;
      if (I) {
        shockAndCracks(c, toX(l.x / FX), toY(100), k, I, col);
        if (I.main && I.age < 2) { c.save(); c.globalCompositeOperation = 'difference'; c.fillStyle = '#fff'; c.fillRect(-20, -20, W + 40, H + 40); c.restore(); }   // inverted silhouette frame
        else if (I.main && I.age < 6) { c.fillStyle = 'rgba(255,248,236,' + (0.65 * (6 - I.age) / 4) + ')'; c.fillRect(-20, -20, W + 40, H + 40); }
        else if (!I.main && I.age < 2) { c.fillStyle = 'rgba(255,248,236,' + (I.age ? 0.12 : 0.3) + ')'; c.fillRect(-20, -20, W + 40, H + 40); }
      }
      letterbox(c, TT < 4 ? 1.18 * sm(TT / 4) : 1 + 0.18 * Math.max(0, 1 - (TT - 4) / 4));   // slams in, overshoots, settles
      if (TT >= fl + 8) stamp(c, TT - fl - 8, 'FINISHER COMBO', ((Dw && Dw.finisher && Dw.finisher.name) || '').toUpperCase(), wn + ' WINS', col);
      return;
    }
    if (ecl === 5 || ecl === 6) {
      var mx2 = toX(w.x / FX), g2 = c.createRadialGradient(mx2, toY(90), 60 * k, mx2, toY(90), 360 * k);
      g2.addColorStop(0, 'rgba(0,0,0,0)'); g2.addColorStop(1, 'rgba(0,0,0,' + (0.7 * sm(T / 30)) + ')');
      c.fillStyle = g2; c.fillRect(-20, -20, W + 40, H + 40);
      letterbox(c, sm(T / 20) * 0.7);
      var TM = ecl === 6 ? 120 : T - 70;
      if (TM >= 0) stamp(c, TM, 'MERCY', 'THE BOW', wn + ' WINS · ' + ln + ' IS SPARED', '#e8f2ff');
    }
  }

  var springs = [{ x: 0, y: 0, vx: 0, vy: 0 }, { x: 0, y: 0, vx: 0, vy: 0 }], flashAmt = 0;
  R.gore = false;   // blood and cuts removed; kept only so old callers don't break
  function smoke(x, y, n) {
    for (var i = 0; i < n && parts.length < 170; i++) parts.push({ x: x + (Math.random() - 0.5) * 50, y: y + (Math.random() - 0.5) * 120, vx: (Math.random() - 0.5) * 90, vy: 20 + Math.random() * 60, life: 0.7 + Math.random() * 0.6, t: 0, r: 8 + Math.random() * 12, kind: 3 });
  }
  function dust(x, n) {
    for (var i = 0; i < n; i++) parts.push({ x: x + (Math.random() - 0.5) * 60, y: 2, vx: (Math.random() - 0.5) * 160, vy: 20 + Math.random() * 60, life: 0.6 + Math.random() * 0.6, t: 0, r: 4 + Math.random() * 7, kind: 1 });
  }
  R.landDust = dust;
  R.clearFx = function () { parts.length = 0; flashes.length = 0; shake = 0; zoomKick = 0; flashAmt = 0; };

  /* ---------------- frame ---------------- */
  R.render = function (s, opts) {
    if (!ctx) return;
    opts = opts || {};
    var now = performance.now() / 1000, dt = lastT ? Math.min(0.05, now - lastT) : 1 / 60;
    if (opts.dt !== undefined) dt = opts.dt;
    lastT = now; rt += dt;
    var slow = s ? s.ts / 4 : 1, fdt = dt * slow * (s && s.hs > 0 ? 0.25 : 1);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    if (!s) { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); return; }
    var a = s.p[0], b = s.p[1];
    var ax = a.x / FX, bx = b.x / FX;
    // camera
    var portrait = H > W * 1.1;
    var mid = (ax + bx) / 2, span = Math.abs(ax - bx);
    var fy = portrait ? H * 0.6 : H * 0.83;
    var kFit = Math.min((portrait ? H * 0.27 : H * 0.44) / 190, W / (span + (portrait ? 220 : 380)));
    var ko = s.ph === SIM.PHASE.KO;
    var koZ = portrait ? 0.12 : 0.3;
    var ecl = ko ? s.ecl | 0 : 0;
    var tgtZ = 1 + zoomKick + (ko ? Math.min(koZ, s.phT / 120 * koZ) : 0) + (ecl === 2 ? (portrait ? 0.15 : 0.32) : 0);
    tgtZ = Math.min(1.27, tgtZ);   // arena layer caches rebuild outside 0.8-1.3x of their build zoom: stay inside to avoid a hitch on phones
    var focus = mid;
    if (ko && s.winner >= 0 && ecl !== 2) focus = mid + ((s.p[1 - s.winner].x / FX) - mid) * Math.min(1, s.phT / 80) * (portrait ? 0.2 : 0.45);
    if (!camS || opts.snap) camS = { x: focus, z: tgtZ, k: kFit };
    var lerp = 1 - Math.pow(0.0015, dt);
    camS.x += (focus - camS.x) * lerp; camS.z += (tgtZ - camS.z) * Math.min(1, lerp * 1.6); camS.k += (kFit - camS.k) * lerp;
    zoomKick *= Math.pow(0.02, dt);
    crowdEx *= Math.pow(0.35, dt);
    var k = camS.k * camS.z;
    var maxX = SIM.WALL + 60 - W / 2 / k;
    var cxw = maxX > 0 ? Math.max(-maxX, Math.min(maxX, camS.x)) : 0;
    shakeT += dt; shake *= Math.pow(0.004, dt);
    var shx = shake > 0.2 ? (Math.random() - 0.5) * shake : 0, shy = shake > 0.2 ? (Math.random() - 0.5) * shake : 0;
    var cam = { x: cxw, k: k, fy: fy + (camS.z - 1) * H * 0.12, crowd: Math.min(1, crowdEx + (ko ? 0.8 : 0)) };
    var E = eclState(s), cine = E === 2 || E === 4, ET = s.eclT | 0, tilt = 0;
    if (E === 1 || cine) cam.crowd = 0;   // the crowd hushes
    if (E && !ko) ecl = E;                 // the stamp carries on into the END phase
    if (cine) {   // cinematic camera: keyed to the sim frame, no smoothing (deterministic, rollback-safe)
      var wF = s.p[s.winner], lF = s.p[1 - s.winner], Dc = R.defOf(wF), fl0 = SIM.eclLen ? SIM.eclLen(s) : 120;
      var ck = camAt(Dc && Dc.finisher && Dc.finisher.cam, E === 4 ? fl0 + SIM.ECL_STAMP : ET);
      var wx0 = wF.x / FX, lx0 = lF.x / FX, cm = (wx0 + lx0) / 2;
      var I0 = E === 2 ? eclImpact(s, ET) : null, dec = I0 ? Math.exp(-I0.age / 7) : 0;
      if (I0) { ck.zoom *= 1 + (I0.main ? 0.14 : 0.06) * dec; ck.shake = (ck.shake || 0) + (I0.main ? 18 : 7) * dec; ck.tilt = (ck.tilt || 0) + (I0.main ? 0.06 : 0.025) * dec * (I0.h.n % 2 ? -1 : 1); }   // zoom punch, shake, dutch tilt
      k = kFit * ck.zoom; cxw = cm + (lx0 - cm) * ck.pan;
      cam = { x: cxw, k: k, fy: Math.max(fy, H * (portrait ? 0.44 : 0.5) + 88 * k), crowd: 0 };   // keep the fighters' middle (about 88px up) near screen centre
      shx = ck.shake ? (hashN(ET * 3.1) - 0.5) * ck.shake * 2 : 0; shy = ck.shake ? (hashN(ET * 7.7) - 0.5) * ck.shake * 2 : 0;
      tilt = ck.tilt || 0;
      camS = { x: cxw, z: 1.27, k: kFit };   // hand back smoothly when the cinematic ends
    }
    ctx.save();
    ctx.translate(shx, shy);
    if (tilt) { ctx.translate(W / 2, H / 2); ctx.rotate(tilt); ctx.translate(-W / 2, -H / 2); }
    var AR = MMA.arenas, arOk = false;
    if (cine && ET < 4 && E === 2) { ctx.fillStyle = '#000'; ctx.fillRect(-40, -40, W + 80, H + 80); ctx.restore(); R.cam = cam; return; }   // hard cut to black
    if (cine) {   // the world drops away: near-black backdrop, the winner's colour as a low rim of light, light flicker
      var acc = accent(R.defOf(s.p[s.winner]), R.colors[s.winner] && R.colors[s.winner].rim), flick = 0.75 + 0.25 * (hashN((ET >> 2) * 5.3) > 0.82 ? 0.2 : 1);
      ctx.fillStyle = '#060509'; ctx.fillRect(-40, -40, W + 80, H + 80);
      var bg = ctx.createRadialGradient(W / 2 + (s.p[s.winner].x / FX - cam.x) * k, cam.fy, 0, W / 2 + (s.p[s.winner].x / FX - cam.x) * k, cam.fy, Math.max(W, H) * 0.7);
      bg.addColorStop(0, acc); bg.addColorStop(0.45, 'rgba(0,0,0,0)');
      var rimU = E === 4 ? 1 : sm((ET - 4) / 26);   // only the rim lights come back out of the black
      ctx.globalAlpha = 0.35 * flick * rimU; ctx.fillStyle = bg; ctx.fillRect(-40, -40, W + 80, H + 80); ctx.globalAlpha = 1;
      ctx.fillStyle = 'rgba(255,255,255,' + 0.05 * rimU + ')'; ctx.fillRect(-40, cam.fy, W + 80, 2);
      var TTs = E === 4 ? fl0 + SIM.ECL_STAMP : ET, sunU = sm((TTs - fl0 + 6) / 22);
      if (sunU > 0) { var lsx = W / 2 + (lF.x / FX - cam.x) * k, rise = 40 + 120 * sm((TTs - fl0 + 6) / 30); blackSun(ctx, lsx, cam.fy - rise * k, Math.min(W, H) * 0.16, acc, sunU, TTs); }
      arOk = true;
    } else if (AR && AR.length) { try { AR[((s.arena | 0) % AR.length + AR.length) % AR.length].draw(ctx, cam, rt, W, H, { flash: flashAmt, ko: ko ? 1 : 0, shake: shake }); arOk = true; } catch (err) { if (!R._arErr) { R._arErr = 1; console.warn('arena draw failed', err); } } }
    if (!arOk) drawArena(ctx, cam, rt, (s.arena | 0) % 3);
    var toX = function (wx) { return W / 2 + (wx - cam.x) * k; };
    var toY = function (wy) { return cam.fy - wy * k; };
    // shadows
    for (var i = 0; i < 2; i++) {
      var f = s.p[i], sxp = toX(f.x / FX), air = Math.max(0.25, 1 - (f.y || 0) / FX / 160);
      var sg = ctx.createRadialGradient(sxp, cam.fy, 0, sxp, cam.fy, 70 * k * air);
      sg.addColorStop(0, 'rgba(0,0,0,' + (0.55 * air) + ')'); sg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = sg; ctx.beginPath(); ctx.ellipse(sxp, cam.fy + 3 * k, 70 * k, 9 * k, 0, 0, PI * 2); ctx.fill();
    }
    // fighters: the one on the ground / being hit goes behind
    // sticky front fighter: only changes when the other one STARTS an attack (or someone is down), so overlapping
    // limbs never flicker in front / behind frame to frame
    var t0 = SIM.MOVES[a.move].t, t1 = SIM.MOVES[b.move].t;
    if (s.frame < zFrame || s.frame - zFrame > 30) { zFront = 1; zMv[0] = zMv[1] = -1; }
    zFrame = s.frame;
    var down0 = t0 === 6 || a.move === M.GBOT || a.move === M.GCOVER || a.move === M.GHIT || a.move === M.TDD;
    var down1 = t1 === 6 || b.move === M.GBOT || b.move === M.GCOVER || b.move === M.GHIT || b.move === M.TDD;
    if (down1 && !down0) zFront = 0;
    else if (down0 && !down1) zFront = 1;
    else {
      var st0 = t0 === 1 && (a.move !== zMv[0] || a.mq < 8), st1 = t1 === 1 && (b.move !== zMv[1] || b.mq < 8);
      if (st0 && !st1) zFront = 0; else if (st1 && !st0) zFront = 1;
    }
    zMv[0] = t0 === 1 ? a.move : -1; zMv[1] = t1 === 1 ? b.move : -1;
    var order = zFront === 0 ? [1, 0] : [0, 1];
    for (var oi = 0; oi < 2; oi++) {
      var fi = order[oi], ff = s.p[fi];
      var X = toX(ff.x / FX), Y = cam.fy;
      if (s.hs > 0 && ff.hz >= 0 && SIM.MOVES[ff.move].t === 2) X += (s.hs % 2 ? 1 : -1) * 1.6;
      var rimDir = (W / 2 - X) >= 0 ? 1 : -1;
      var sp1 = springs[fi]; sp1.vx += (-sp1.x * 160 - sp1.vx * 14) * dt; sp1.vy += (-sp1.y * 160 - sp1.vy * 14) * dt; sp1.x += sp1.vx * dt; sp1.y += sp1.vy * dt;
      R._spring = sp1;
      drawFighter(ctx, ff, s, X, Y, k, R.colors[fi], rimDir);
      R._spring = null;
    }
    // projectiles
    for (i = 0; s.pj && i < s.pj.length; i++) drawProj(ctx, s.pj[i], s, toX(s.pj[i].x / FX), toY(s.pj[i].y), k, rt);
    // impact flashes
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (i = flashes.length - 1; i >= 0; i--) {
      var fl = flashes[i]; fl.t += fdt;
      if (fl.t > fl.life) { flashes.splice(i, 1); continue; }
      var u = fl.t / fl.life, fx = toX(fl.x), fyy = toY(fl.y), rr = fl.r * k * (0.6 + u * 0.9);
      var g = ctx.createRadialGradient(fx, fyy, 0, fx, fyy, rr);
      g.addColorStop(0, 'rgba(255,255,240,' + (1 - u) + ')'); g.addColorStop(0.4, (fl.block ? 'rgba(150,220,255,' : 'rgba(255,200,140,') + (0.6 * (1 - u)) + ')'); g.addColorStop(1, 'rgba(255,120,60,0)');
      ctx.fillStyle = g; ctx.fillRect(fx - rr, fyy - rr, rr * 2, rr * 2);
      if (!fl.block) {
        ctx.strokeStyle = 'rgba(255,250,230,' + (1 - u) + ')'; ctx.lineWidth = 2 * k;
        ctx.beginPath();
        for (var r = 0; r < 7; r++) {
          var ang = r / 7 * PI * 2 + fl.x;
          ctx.moveTo(fx + cos(ang) * rr * 0.35, fyy + sin(ang) * rr * 0.35);
          ctx.lineTo(fx + cos(ang) * rr * (0.9 + 0.4 * (r % 2)), fyy + sin(ang) * rr * (0.9 + 0.4 * (r % 2)));
        }
        ctx.stroke();
      }
    }
    ctx.restore();
    // particles
    for (i = parts.length - 1; i >= 0; i--) {
      var p = parts[i]; p.t += fdt;
      if (p.t > p.life) { parts.splice(i, 1); continue; }
      p.x += p.vx * fdt / 1; p.y += p.vy * fdt; p.vy -= (p.kind === 2 ? 900 : p.kind ? 20 : 600) * fdt; p.vx *= Math.pow(p.kind === 2 ? 0.7 : p.kind ? 0.3 : 0.6, fdt);
      if (p.y < 0) { if (p.kind === 2) { parts.splice(i, 1); continue; } p.y = 0; p.vy *= -0.2; }   // blood droplets vanish on the floor: no stains
      var al = 1 - p.t / p.life;
      if (p.kind === 2) {   // blood droplet: dark red streak along its velocity; mist puff for the first spray
        if (p.mist) { ctx.fillStyle = 'rgba(120,6,10,' + al * 0.35 + ')'; circ(ctx, toX(p.x), toY(p.y), p.r * k * (1 + p.t * 4)); ctx.fill(); }
        else {
          var bl = Math.min(0.045, 0.012 + Math.hypot(p.vx, p.vy) / 12000);
          ctx.strokeStyle = 'rgba(150,8,14,' + Math.min(1, al * 1.4) + ')'; ctx.lineWidth = p.r * k; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(toX(p.x), toY(p.y)); ctx.lineTo(toX(p.x - p.vx * bl), toY(p.y - p.vy * bl)); ctx.stroke();
        }
      }
      else if (p.kind === 3) { ctx.fillStyle = 'rgba(8,6,12,' + al * 0.55 + ')'; circ(ctx, toX(p.x), toY(p.y), p.r * k * (1 + p.t * 1.5)); ctx.fill(); }
      else if (p.kind) { ctx.fillStyle = 'rgba(200,180,170,' + al * 0.18 + ')'; circ(ctx, toX(p.x), toY(p.y), p.r * k * (1 + p.t)); ctx.fill(); }
      else { ctx.fillStyle = 'rgba(255,250,235,' + al * 0.9 + ')'; circ(ctx, toX(p.x), toY(p.y), p.r * k * 0.8); ctx.fill(); }
    }
    // foreground haze + vignette
    var vg = ctx.createRadialGradient(W / 2, H * 0.55, Math.min(W, H) * 0.3, W / 2, H * 0.55, Math.max(W, H) * 0.8);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.55)');
    ctx.fillStyle = vg; ctx.fillRect(-20, -20, W + 40, H + 40);
    if (ko && !cine) { ctx.fillStyle = 'rgba(0,0,0,' + Math.min(0.25, s.phT / 300) + ')'; ctx.fillRect(-20, -20, W + 40, H + 40); }
    if (tilt) ctx.restore(), ctx.save();
    if (ecl) drawEclipse(ctx, s, cam, k, toX, toY, rt, ecl);
    flashAmt *= Math.pow(0.08, dt);
    ctx.restore();
    R.cam = cam;
  };
})();

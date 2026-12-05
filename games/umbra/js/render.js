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

  /* build the ordered list of silhouette parts: each {draw(c), col?} */
  function buildParts(J, f, col) {
    var p = J.p, parts = [];
    var nearLead = f.face > 0;
    var a1 = J.a1, a2 = J.a2, a3 = J.a3;
    var n1 = [cos(a1), -sin(a1)], t1 = [sin(a1), cos(a1)];
    var n2 = [cos(a2), -sin(a2)], t2 = [sin(a2), cos(a2)];
    var tw = Math.min(1.3, Math.abs(p.tw - 0.15)), cw = 1 + 0.22 * tw;

    function arm(S, E, F) {
      return function (c) {
        circ(c, S[0], S[1], 8.6); c.fill();
        limb(c, S, E, 7.6, 5.4, 2.2, 1.6, 0.42); c.fill();
        var wx = E[0] + (F[0] - E[0]) * 0.8, wy = E[1] + (F[1] - E[1]) * 0.8;
        limb(c, E, [wx, wy], 5.6, 3.8, 1.6, 2.0, 0.28); c.fill();
      };
    }
    function glove(E, F) {
      return function (c, colr) {
        var ang = Math.atan2(F[1] - E[1], F[0] - E[0]);
        c.save(); c.translate(F[0], F[1]); c.rotate(ang);
        c.fillStyle = colr ? colr.glove : '#000';
        c.beginPath(); c.ellipse(1, 0, 7.6, 6.6, 0, 0, PI * 2); c.fill();
        if (colr) {
          c.fillStyle = 'rgba(255,255,255,0.28)';
          c.beginPath(); c.ellipse(2.5, 2.6, 4.2, 2.0, 0, 0, PI * 2); c.fill();
          c.fillStyle = 'rgba(0,0,0,0.45)';
          c.fillRect(-6.4, -4.6, 2.6, 9.2);
        }
        c.restore();
      };
    }
    function leg(Hp, K, A, fa) {
      return function (c) {
        limb(c, Hp, K, 9.8, 6.6, 2.2, 1.8, 0.38); c.fill();
        limb(c, K, A, 6.6, 3.9, 0.6, 3.2, 0.3); c.fill();
        // foot
        c.save(); c.translate(A[0], A[1]); c.rotate(fa);
        spline(c, [[-5.5, 2.5], [-7, -3.5], [-3, -6.8], [8, -6.8], [15.5, -6], [16.5, -3.6], [9, -1.2], [3, 3.4]]); c.fill();
        c.restore();
      };
    }
    var lead = { arm: arm(J.SL, J.EL, J.FL), glove: glove(J.EL, J.FL), leg: leg(J.HL, J.KL, J.AL, J.fal) };
    var rear = { arm: arm(J.SR, J.ER, J.FR), glove: glove(J.ER, J.FR), leg: leg(J.HR, J.KR, J.AR, J.far) };
    var near = nearLead ? lead : rear, far = nearLead ? rear : lead;

    function torso(c) {
      var P = J.P, Wst = J.W, N = J.N;
      spline(c, [
        add(P, n1, 12, t1, -5), add(Wst, n1, 11.2, t1, -2), add(N, n2, 12.5 * cw, t2, -18), add(N, n2, 11.5 * cw, t2, -8),
        add(N, n2, 5, t2, 1.5), add(N, n2, -6, t2, 2.5), add(N, n2, -13 * cw, t2, -6), add(N, n2, -12.5 * cw, t2, -19),
        add(Wst, n1, -10, t1, -1), add(P, n1, -13.5, t1, 0), add(P, n1, -9, t1, -8), add(P, n1, 4, t1, -9)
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
      limb(c, J.HL, kl, 12, 10.8, 0.5, 0.5, 0.5); c.fill();
      limb(c, J.HR, kr, 12, 10.8, 0.5, 0.5, 0.5); c.fill();
      circ(c, P[0] - n1[0] * 1, P[1] - n1[1] * 1, 13.5); c.fill();
      if (colr) {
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
      limb(c, [N[0] + n2[0] * 0.5, N[1] + n2[1] * 0.5], nb, 7, 5.8, 0.5, 0.5, 0.5); c.fill();
      var pts = [[0, 12.6], [7, 10.6], [10, 5.2], [10.1, 2.8], [12.3, -0.4], [10.2, -2.4], [10.6, -5.2], [9.6, -8.6], [6, -11.2], [-1, -9.4], [-4.2, -6.4], [-9.6, -1], [-10.2, 5.2], [-6, 10.8]];
      var w = [];
      for (var i = 0; i < pts.length; i++) w.push(add(Hh, hn, pts[i][0], ht, pts[i][1]));
      spline(c, w); c.fill();
    }
    parts.push({ d: far.arm }, { d: far.glove, g: 1 }, { d: far.leg }, { d: near.leg }, { d: torso }, { d: shorts, g: 1 }, { d: headNeck }, { d: near.arm }, { d: near.glove, g: 1 });
    return parts;
  }

  /* draw a fighter: root at screen (X,Y), scale k */
  // motion arc: sample the same move a few frames back (pure function of state) and smear the striking limb's path
  var TRAIL = {};
  TRAIL[M.HOOK] = 'FL'; TRAIL[M.JAB] = 'FL'; TRAIL[M.CROSS] = 'FR'; TRAIL[M.UPPER] = 'FR'; TRAIL[M.BODY] = 'FR';
  TRAIL[M.LKICK] = 'AR'; TRAIL[M.BKICK] = 'AR'; TRAIL[M.HKICK] = 'AR'; TRAIL[M.KNEE] = 'KR'; TRAIL[M.GNP] = 'FR';
  function trail(c, f, s, X, Y, k, colr) {
    var key = TRAIL[f.move]; if (!key) return;
    var mv = SIM.MOVES[f.move], mf = f.mq / 4;
    if (mf < mv.s - 3 || mf > mv.s + mv.a + 2) return;
    var pts = [], g = { i: f.i, x: f.x, vx: f.vx, face: f.face, move: f.move, pm: f.move, pq: 0, bq: 64, vr: f.vr, ctl: f.ctl, sta: f.sta, fL: f.fL, fR: f.fR, stF: 0, stT: 0, stA: 0 };
    for (var q = 0; q <= 6; q++) {
      g.mq = Math.max(0, f.mq - q * 3);
      var Jq = POSE.solve(g, s); pts.push(Jq[key]);
    }
    var fade = mf > mv.s + mv.a ? Math.max(0, 1 - (mf - mv.s - mv.a) / 3) : 1;
    c.save(); c.translate(X, Y); c.scale(f.face * k, -k);
    c.lineCap = 'round'; c.strokeStyle = '#fff6e8';
    for (var i = 0; i < pts.length - 1; i++) {
      c.globalAlpha = 0.5 * (1 - i / pts.length) * fade;
      c.lineWidth = (key === 'AR' || key === 'KR' ? 11 : 9) * (1 - i / pts.length);
      c.beginPath(); c.moveTo(pts[i][0], pts[i][1]); c.lineTo(pts[i + 1][0], pts[i + 1][1]); c.stroke();
    }
    c.restore();
  }

  function drawFighter(c, f, s, X, Y, k, colr, rimDir, J) {
    J = J || POSE.solve(f, s);
    trail(c, f, s, X, Y, k, colr);
    var parts = buildParts(J, f, colr);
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

    // crowd (two rows), bobbing
    var excite = cam.crowd || 0;
    for (var row = 0; row < 2; row++) {
      var pf = 0.45 + row * 0.15, baseY = fy - (row ? 62 : 92) * k, sc = k * (0.5 + row * 0.1);
      c.fillStyle = row ? A.crowd : A.far;
      var x0 = cam.x * pf - (W / 2) / (k * (0.55 + 0.45 * pf)) - 60, x1 = x0 + W / (k * (0.55 + 0.45 * pf)) + 120;
      var step = 34;
      for (var wx = Math.floor(x0 / step) * step; wx < x1; wx += step) {
        var id = Math.round(wx / step) + row * 1000, hsh = hash(id);
        var bob = sin(t * (2 + hsh * 2) * (1 + excite * 1.5) + hsh * 9) * (1.5 + excite * 5) * sc;
        var sx = px(wx + hsh * 12, pf), sy = baseY - bob - hsh * 8 * sc;
        var hr = (7 + hsh * 2) * sc;
        c.beginPath();
        c.arc(sx, sy - 27 * sc, hr * 0.85, 0, PI * 2); c.fill();
        c.beginPath();
        c.moveTo(sx - 4 * sc, sy - 20 * sc); c.lineTo(sx + 4 * sc, sy - 20 * sc); c.lineTo(sx + 5 * sc, sy - 14 * sc);
        c.quadraticCurveTo(sx + 17 * sc, sy - 13 * sc, sx + 18 * sc, sy - 4 * sc); c.lineTo(sx + 19 * sc, sy + 40 * sc); c.lineTo(sx - 19 * sc, sy + 40 * sc);
        c.lineTo(sx - 18 * sc, sy - 4 * sc); c.quadraticCurveTo(sx - 17 * sc, sy - 13 * sc, sx - 5 * sc, sy - 14 * sc); c.closePath();
        c.fill();
        if (excite > 0.3 && hsh > 0.6) { // raised arms
          c.fillRect(sx + 9 * sc, sy - 40 * sc - bob, 4 * sc, 32 * sc);
        }
      }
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
      var wx = o.x / FX + loc[0] * o.face, wy = loc[1];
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
        shake = Math.max(shake, hv >= 2 ? 11 : hv === 1 ? 6 : 2.5); shakeT = 0;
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
  };
  function dust(x, n) {
    for (var i = 0; i < n; i++) parts.push({ x: x + (Math.random() - 0.5) * 60, y: 2, vx: (Math.random() - 0.5) * 160, vy: 20 + Math.random() * 60, life: 0.6 + Math.random() * 0.6, t: 0, r: 4 + Math.random() * 7, kind: 1 });
  }
  R.landDust = dust;
  R.clearFx = function () { parts.length = 0; flashes.length = 0; shake = 0; zoomKick = 0; };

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
    var tgtZ = 1 + zoomKick + (ko ? Math.min(koZ, s.phT / 120 * koZ) : 0);
    var focus = mid;
    if (ko && s.winner >= 0) focus = mid + ((s.p[1 - s.winner].x / FX) - mid) * Math.min(1, s.phT / 80) * (portrait ? 0.2 : 0.45);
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
    ctx.save();
    ctx.translate(shx, shy);
    drawArena(ctx, cam, rt, s.arena);
    var toX = function (wx) { return W / 2 + (wx - cam.x) * k; };
    var toY = function (wy) { return cam.fy - wy * k; };
    // shadows
    for (var i = 0; i < 2; i++) {
      var f = s.p[i], sxp = toX(f.x / FX);
      var sg = ctx.createRadialGradient(sxp, cam.fy, 0, sxp, cam.fy, 70 * k);
      sg.addColorStop(0, 'rgba(0,0,0,0.55)'); sg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = sg; ctx.beginPath(); ctx.ellipse(sxp, cam.fy + 3 * k, 70 * k, 9 * k, 0, 0, PI * 2); ctx.fill();
    }
    // fighters: the one on the ground / being hit goes behind
    var order = [0, 1];
    var t0 = SIM.MOVES[a.move].t, t1 = SIM.MOVES[b.move].t;
    if (t1 === 6 || b.move === M.GBOT || b.move === M.GCOVER || b.move === M.GHIT || b.move === M.TDD || (t0 === 1 && t1 !== 1)) order = [1, 0];
    for (var oi = 0; oi < 2; oi++) {
      var fi = order[oi], ff = s.p[fi];
      var X = toX(ff.x / FX), Y = cam.fy;
      if (s.hs > 0 && ff.hz >= 0 && SIM.MOVES[ff.move].t === 2) X += (s.hs % 2 ? 1 : -1) * 1.6;
      var rimDir = (W / 2 - X) >= 0 ? 1 : -1;
      drawFighter(ctx, ff, s, X, Y, k, R.colors[fi], rimDir);
    }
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
      p.x += p.vx * fdt / 1; p.y += p.vy * fdt; p.vy -= (p.kind ? 20 : 600) * fdt; p.vx *= Math.pow(p.kind ? 0.3 : 0.6, fdt);
      if (p.y < 0) { p.y = 0; p.vy *= -0.2; }
      var al = 1 - p.t / p.life;
      if (p.kind) { ctx.fillStyle = 'rgba(200,180,170,' + al * 0.18 + ')'; circ(ctx, toX(p.x), toY(p.y), p.r * k * (1 + p.t)); ctx.fill(); }
      else { ctx.fillStyle = 'rgba(255,250,235,' + al * 0.9 + ')'; circ(ctx, toX(p.x), toY(p.y), p.r * k * 0.8); ctx.fill(); }
    }
    // foreground haze + vignette
    var vg = ctx.createRadialGradient(W / 2, H * 0.55, Math.min(W, H) * 0.3, W / 2, H * 0.55, Math.max(W, H) * 0.8);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.55)');
    ctx.fillStyle = vg; ctx.fillRect(-20, -20, W + 40, H + 40);
    if (ko) { ctx.fillStyle = 'rgba(0,0,0,' + Math.min(0.25, s.phT / 300) + ')'; ctx.fillRect(-20, -20, W + 40, H + 40); }
    ctx.restore();
    R.cam = cam;
  };
})();

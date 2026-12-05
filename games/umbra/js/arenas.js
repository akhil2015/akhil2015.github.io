/* Umbra arenas: six backlit stages (mountain / street / pub) painted behind the silhouette fighters.
   MMA.arenas[i].draw(c, cam, t, W, H, fx)
   - c: 2D context already scaled so 1 unit = 1 css px; cam = { x, k, fy }; t seconds; fx = { flash, ko } optional.
   Static scenery is baked into offscreen layer canvases (one per parallax plane), keyed by viewport + zoom bucket,
   and blitted every frame; only small animated details (flags, rain, lamps, neon, steam, smoke) are drawn live. No people anywhere.
   World units: x = world px (fight area about +-660), y = up negative from the floor line (fighter ~190 tall). */
(function () {
  'use strict';
  var MMA = window.MMA = window.MMA || {};
  var PI = Math.PI, TAU = PI * 2, sin = Math.sin, cos = Math.cos, abs = Math.abs, mx = Math.max, mn = Math.min, flr = Math.floor, sqrt = Math.sqrt;
  var CAMX = 720;      // generous bound on |cam.x| + half view (sim walls at +-600, camera clamps to +-660 edge)
  var PS = 0.0024;     // floor perspective: screen spread per world unit of depth below the floor line

  /* ---------------- tiny utils ---------------- */
  function hash(i) { var x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
  function hs(i, s) { return hash(i * 1.618 + s * 97.13 + 0.37); }
  function vn(x, s) { var i = flr(x), f = x - i; f = f * f * (3 - 2 * f); return hs(i, s) * (1 - f) + hs(i + 1, s) * f; }
  function fbm(x, s) { return vn(x, s) * 0.55 + vn(x * 2.13, s + 3) * 0.28 + vn(x * 4.37, s + 7) * 0.17; }
  function smooth(e0, e1, x) { var q = mn(1, mx(0, (x - e0) / (e1 - e0))); return q * q * (3 - 2 * q); }
  function mod(a, n) { return ((a % n) + n) % n; }
  function canvas(w, h) { var cv = document.createElement('canvas'); cv.width = mx(1, Math.ceil(w)); cv.height = mx(1, Math.ceil(h)); return cv; }
  function grad(g, x0, y0, x1, y1, st) { var gr = g.createLinearGradient(x0, y0, x1, y1); for (var i = 0; i < st.length; i += 2) gr.addColorStop(st[i], st[i + 1]); return gr; }
  function rgrad(g, x, y, r0, r1, st) { var gr = g.createRadialGradient(x, y, r0, x, y, r1); for (var i = 0; i < st.length; i += 2) gr.addColorStop(st[i], st[i + 1]); return gr; }
  function rgba(rgb, a) { return 'rgba(' + rgb + ',' + a + ')'; }

  // soft radial glow sprite per colour (also used as mist / steam / cloud puffs)
  var SPR = {};
  function glowSpr(rgb) {
    if (SPR[rgb]) return SPR[rgb];
    var cv = canvas(128, 128), g = cv.getContext('2d');
    g.fillStyle = rgrad(g, 64, 64, 0, 64, [0, rgba(rgb, 1), 0.2, rgba(rgb, 0.62), 0.45, rgba(rgb, 0.24), 0.72, rgba(rgb, 0.07), 1, rgba(rgb, 0)]);
    g.fillRect(0, 0, 128, 128);
    return (SPR[rgb] = cv);
  }
  function glow(c, x, y, rx, ry, rgb, a, add) {
    if (a <= 0.004 || rx < 0.5 || ry < 0.5) return;
    var o = c.globalAlpha, op = c.globalCompositeOperation;
    c.globalAlpha = mn(1, a); if (add) c.globalCompositeOperation = 'lighter';
    c.drawImage(glowSpr(rgb), x - rx, y - ry, rx * 2, ry * 2);
    c.globalAlpha = o; c.globalCompositeOperation = op;
  }
  // downward light cone sprite (lamp beams), drawn rotated per frame
  var CONE = {};
  function coneSpr(rgb) {
    if (CONE[rgb]) return CONE[rgb];
    var cv = canvas(128, 256), g = cv.getContext('2d');
    g.fillStyle = grad(g, 0, 0, 0, 256, [0, rgba(rgb, 0.85), 0.35, rgba(rgb, 0.32), 1, rgba(rgb, 0)]);
    g.beginPath(); g.moveTo(54, 0); g.lineTo(74, 0); g.lineTo(128, 256); g.lineTo(0, 256); g.closePath(); g.fill();
    // soften edges
    g.globalCompositeOperation = 'destination-out';
    g.fillStyle = grad(g, 0, 0, 128, 0, [0, 'rgba(0,0,0,1)', 0.3, 'rgba(0,0,0,0)', 0.7, 'rgba(0,0,0,0)', 1, 'rgba(0,0,0,1)']);
    g.fillRect(0, 0, 128, 256);
    return (CONE[rgb] = cv);
  }
  function cone(c, x, y, ang, len, wid, rgb, a) {
    if (a <= 0.004) return;
    c.save(); c.globalAlpha = mn(1, a); c.globalCompositeOperation = 'lighter';
    c.translate(x, y); c.rotate(ang); c.drawImage(coneSpr(rgb), -wid / 2, 0, wid, len); c.restore();
  }
  var VIG = null;
  function vignette() {
    if (VIG) return VIG;
    var cv = canvas(96, 96), g = cv.getContext('2d');
    g.fillStyle = rgrad(g, 48, 40, 18, 74, [0, 'rgba(0,0,0,0)', 0.55, 'rgba(0,0,0,0.25)', 1, 'rgba(0,0,0,0.85)']);
    g.fillRect(0, 0, 96, 96);
    return (VIG = cv);
  }

  /* ---------------- shared detail helpers ---------------- */
  // warm/cool pool of light on the floor right under the fight (keeps the fighters' feet readable)
  function pool(c, P, rgb, a) { glow(c, P.W / 2, P.fy + 7 * P.k, mn(P.W * 0.42, 300 * P.k), 22 * P.k, rgb, a, true); }
  // baked floor scuffs: short arcs and smears around the fight zone, densest in the middle
  function scuffs(g, n, seed, col, spread) {
    g.strokeStyle = col; g.lineCap = 'round';
    for (var i = 0; i < n; i++) {
      var x = (hs(i, seed) - 0.5) * 2 * (spread || 420) * (0.4 + 0.6 * hs(i, seed + 1)), d = 4 + hs(i, seed + 2) * 40, l = 10 + hs(i, seed + 3) * 34;
      g.lineWidth = 0.8 + hs(i, seed + 4) * 1.8;
      g.beginPath(); g.moveTo(x, d); g.quadraticCurveTo(x + l * 0.5, d + (hs(i, seed + 5) - 0.5) * 6, x + l, d + (hs(i, seed + 6) - 0.5) * 8); g.stroke();
    }
  }
  // baked puddles: dark flat ellipses with a faint sheen edge
  function puddles(g, x0, x1, y1, seed, sheen, dark, n) {
    for (var i = 0; i < n; i++) {
      var x = x0 + (x1 - x0) * hs(i, seed), d = 8 + hs(i, seed + 1) * mn(y1 - 10, 260), r = 24 + hs(i, seed + 2) * 70;
      g.fillStyle = dark; g.beginPath(); ellipse(g, x, d, r, r * 0.1 + 2); g.fill();
      g.strokeStyle = sheen; g.lineWidth = 1; g.beginPath(); g.ellipse(x, d, r, r * 0.1 + 2, 0, PI * 1.05, PI * 1.95); g.stroke();
    }
  }
  // sagging cable baked into a layer
  function cable(g, ax, ay, bx, by, sag, col, lw) {
    g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); g.moveTo(ax, ay); g.quadraticCurveTo((ax + bx) / 2, (ay + by) / 2 + sag * 2, bx, by); g.stroke();
  }
  function qpt(ax, ay, bx, by, sag, u) { var cx = (ax + bx) / 2, cy = (ay + by) / 2 + sag * 2, v = 1 - u; return [v * v * ax + 2 * v * u * cx + u * u * bx, v * v * ay + 2 * v * u * cy + u * u * by]; }
  // falling drips from fixed world points (AC units, pipes)
  function drips(c, P, pts, f, ds, len, rgb) {
    c.beginPath();
    for (var i = 0; i < pts.length; i += 2) for (var q = 0; q < 2; q++) {
      var ph = mod(P.t * 0.9 + hs(i + q * 7, 880), 1), x = P.X(pts[i], f, ds), y0 = P.Y(pts[i + 1], ds), y = y0 + ph * ph * len * P.k;
      c.moveTo(x, y); c.lineTo(x, y + 4 * P.k);
    }
    c.strokeStyle = rgba(rgb, 0.6); c.lineWidth = mx(1, 1.2 * P.k); c.stroke();
  }
  // perspective floor lines running toward the viewer (planks, joints, lanes)
  function floorLines(c, P, spacing, off, col, lw) {
    var d1 = (P.H - P.fy) / P.k + 4, half = P.W / 2 / P.k + spacing;
    var a = flr((P.cx - half - off) / spacing), b = flr((P.cx + half - off) / spacing) + 1;
    c.beginPath();
    for (var j = a; j <= b; j++) { var xw = j * spacing + off; c.moveTo(P.FX(xw, 0), P.fy); c.lineTo(P.FX(xw, d1), P.FY(d1)); }
    c.strokeStyle = col; c.lineWidth = lw; c.stroke();
  }
  function ellipse(g, x, y, rx, ry) { g.moveTo(x + rx, y); g.ellipse(x, y, rx, ry, 0, 0, TAU); }

  /* ---------------- layer engine ---------------- */
  function Arena(id, name, kind, spec) {
    var C = null;
    function build(W, H, k, fy, dpr) {
      C = { W: W, H: H, k: k, fy: fy, dpr: dpr, layers: [], sky: null, x: {} };
      // sky / back wall: smooth, so bake at low resolution and stretch
      var sr = 0.35, sx0 = -0.12 * W, sy0 = -0.25 * H, sw = W * 1.24, sh = H * 1.4;
      var scv = canvas(sw * sr, sh * sr), sg = scv.getContext('2d');
      sg.setTransform(sr, 0, 0, sr, -sx0 * sr, -sy0 * sr);
      spec.sky(sg, W, H, fy, k);
      C.sky = { cv: scv, x0: sx0, y0: sy0, w: sw, h: sh };
      for (var i = 0; i < spec.layers.length; i++) {
        var L = spec.layers[i];
        C.layers.push(L.paint ? bakeLayer(L, W, H, k, fy, dpr) : null);
      }
      if (spec.prep) spec.prep(C, k, dpr);
    }
    function bakeLayer(L, W, H, k, fy, dpr) {
      var ds = L.ds || 1, f = L.f, kk = k * ds;
      var camMax = mx(0, CAMX - W / 2 / (k * 1.35));
      var hw = camMax * f + W / 2 / (kk * 0.74) + 30;
      var x0 = -hw, x1 = hw, y0 = -(fy + 60) / (kk * 0.74), y1 = (H - fy + 60) / (kk * 0.74);
      if (L.x0 !== undefined) x0 = mx(x0, L.x0);
      if (L.x1 !== undefined) x1 = mn(x1, L.x1);
      if (L.y0 !== undefined) y0 = mx(y0, L.y0);
      if (L.y1 !== undefined) y1 = mn(y1, L.y1);
      if (x1 <= x0 || y1 <= y0) return null;
      var sc = kk * dpr * (L.res || 1), pw = (x1 - x0) * sc, ph = (y1 - y0) * sc, cap = L.cap || 4.2e6;
      if (pw * ph > cap) { var r = sqrt(cap / (pw * ph)); sc *= r; pw *= r; ph *= r; }
      var cv = canvas(pw, ph), g = cv.getContext('2d');
      g.setTransform(sc, 0, 0, sc, -x0 * sc, -y0 * sc);
      g.lineJoin = 'round'; g.lineCap = 'round';
      L.paint(g, x0, x1, y0, y1, { W: W, H: H, k: k, fy: fy, kk: kk });
      return { cv: cv, x0: x0, y0: y0, ww: cv.width / sc, wh: cv.height / sc };
    }
    function draw(c, cam, t, W, H, fx) {
      var k = cam.k || 1, fy = cam.fy === undefined ? H * 0.8 : cam.fy, cx = cam.x || 0;
      var m = c.getTransform ? c.getTransform() : null, dpr = m ? mn(2, mx(1, sqrt(m.a * m.a + m.b * m.b))) : 1;
      var kr = C ? k / C.k : 0;
      if (!C || C.W !== W || C.H !== H || C.dpr !== dpr || kr < 0.8 || kr > 1.3 || abs(fy - C.fy) > H * 0.14) build(W, H, k, fy, dpr);
      fx = fx || {};
      var P = {
        c: c, W: W, H: H, k: k, fy: fy, cx: cx, t: t, C: C,
        flash: fx.flash || 0, ko: fx.ko || 0, ex: mn(1, mx(fx.ko || 0, cam.crowd || 0, (fx.flash || 0) * 0.5)),
        X: function (wx, f, ds) { return W / 2 + (wx - cx * f) * k * (ds || 1); },
        Y: function (wy, ds) { return fy + wy * k * (ds || 1); },
        FX: function (xw, d) { return W / 2 + (xw - cx) * k * (1 + d * PS); },
        FY: function (d) { return fy + d * k; }
      };
      var S = C.sky;
      c.drawImage(S.cv, S.x0 - mx(-0.1 * W, mn(0.1 * W, cx * k * 0.03)), S.y0 + (fy - C.fy), S.w, S.h);
      for (var i = 0; i < spec.layers.length; i++) {
        var L = spec.layers[i];
        if (!L.paint) { L.dyn(c, P); continue; }
        var B = C.layers[i]; if (!B) continue;
        var ds = L.ds || 1, s = k * ds;
        var X = W / 2 + (B.x0 - cx * L.f) * s, Y = fy + B.y0 * s, w = B.ww * s, h = B.wh * s;
        if (X > W || Y > H || X + w < 0 || Y + h < 0) continue;
        var al = L.alpha ? L.alpha(P) : 1;
        if (al <= 0.003) continue;
        if (al < 1) c.globalAlpha = al;
        if (L.blend) c.globalCompositeOperation = L.blend;
        c.drawImage(B.cv, X, Y, w, h);
        if (L.blend) c.globalCompositeOperation = 'source-over';
        if (al < 1) c.globalAlpha = 1;
      }
      // finish: vignette (deepens on KO), impact flash bloom behind the fight
      c.globalAlpha = mn(1, (spec.vig || 0.4) + P.ko * 0.35);
      c.drawImage(vignette(), -W * 0.05, -H * 0.05, W * 1.1, H * 1.1);
      c.globalAlpha = 1;
      if (P.flash > 0.01) glow(c, W / 2, fy - 120 * k, W * 0.55, mn(H * 0.5, 320 * k), spec.flashRGB || '255,240,210', P.flash * 0.45, true);
    }
    return { id: id, name: name, kind: kind, draw: draw, _spec: spec };
  }

  /* ---------------- shared painters ---------------- */
  // jagged (or rounded karst) mountain ridge layer
  function ridgeFn(o) {
    var reach = o.round ? o.wMax * 3.2 : o.hMax * 1.5;
    return function (x) {
      var best = 0, sp = o.sp, j0 = flr((x - reach) / sp) - 1, j1 = flr((x + reach) / sp) + 1;
      for (var j = j0; j <= j1; j++) {
        var px = (j + 0.5 + (hs(j, o.seed) - 0.5) * 0.8) * sp;
        var ph = o.hMin + (o.hMax - o.hMin) * Math.pow(hs(j, o.seed + 1), 1.25);
        if (o.notch) ph *= 1 - o.notch * (1 - smooth(o.notchW * 0.25, o.notchW, abs(px - (o.nx || 0))));
        var d = x - px, v;
        if (o.round) { var w = o.wMin + (o.wMax - o.wMin) * hs(j, o.seed + 2); v = ph * Math.exp(-Math.pow(abs(d) / w, 2.6)); }
        else { var sl = d < 0 ? 0.75 + hs(j, o.seed + 2) * 1.3 : 0.75 + hs(j, o.seed + 3) * 1.3; v = ph - abs(d) * sl; }
        if (v > best) best = v;
      }
      if (best > 2 && o.jag) best += (fbm(x / 11, o.seed + 5) - 0.5) * o.jag * mn(1, best / 60);
      return o.base - best;
    };
  }
  function ridgeLayer(o) {
    return {
      f: o.f, ds: o.ds, y1: o.y1 !== undefined ? o.y1 : 260, res: o.res,
      paint: function (g, x0, x1, y0, y1) {
        var rf = ridgeFn(o), step = o.step || 4, pts = [], x;
        for (x = x0; x <= x1 + step; x += step) pts.push(x, rf(x));
        g.beginPath(); g.moveTo(x0, y1);
        for (var i = 0; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
        g.lineTo(x1 + step, y1); g.closePath();
        g.fillStyle = grad(g, 0, o.base - o.hMax, 0, o.base + 20, [0, o.top, 1, o.bot]);
        g.fill();
        if (o.snow) {
          g.save(); g.clip();
          g.beginPath(); g.moveTo(x0, y0);
          for (x = x0; x <= x1 + 6; x += 6) {
            var fing = vn(x / 7, o.seed + 11), sy = o.snowY + (fbm(x / 60, o.seed + 9) - 0.5) * 80 + (fing > 0.6 ? (fing - 0.6) * 110 : 0);
            g.lineTo(x, sy);
          }
          g.lineTo(x1 + 6, y0); g.closePath();
          g.fillStyle = grad(g, 0, o.base - o.hMax, 0, o.snowY + 60, [0, o.snow, 1, o.snow2 || o.snow]);
          g.fill();
          // shaded couloirs
          g.strokeStyle = o.crack || 'rgba(40,20,50,0.14)'; g.lineWidth = 2;
          for (var j = flr(x0 / 37); j < x1 / 37; j++) {
            if (hs(j, o.seed + 13) < 0.5) continue;
            var cxp = j * 37, cyp = rf(cxp);
            g.beginPath(); g.moveTo(cxp, cyp + 4); g.lineTo(cxp + (hs(j, o.seed + 14) - 0.5) * 30, cyp + 25 + hs(j, o.seed + 15) * 45); g.stroke();
          }
          g.restore();
        }
        if (o.mist) {
          g.fillStyle = grad(g, 0, o.base - o.mistH, 0, o.base + 10, [0, rgba(o.mist, 0), 1, rgba(o.mist, o.mistA || 0.7)]);
          g.fillRect(x0, o.base - o.mistH, x1 - x0 + step, y1 - o.base + o.mistH);
        }
        if (o.rim) {
          g.beginPath(); g.moveTo(pts[0], pts[1]);
          for (i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
          var rw = o.rimW || 900;
          g.strokeStyle = grad(g, -rw, 0, rw, 0, [0, rgba(o.rim, 0.05), 0.5, rgba(o.rim, o.rimA || 0.9), 1, rgba(o.rim, 0.05)]);
          g.lineWidth = o.rimLW || 2.2; g.stroke();
        }
        if (o.extra) o.extra(g, rf, x0, x1, y0, y1);
      }
    };
  }
  function sunLayer(o) {
    return {
      f: o.f || 0.02, ds: 1, x0: -o.r * 7, x1: o.r * 7, y0: o.y - o.r * 7, y1: o.y + o.r * 7,
      paint: function (g) {
        g.fillStyle = rgrad(g, 0, o.y, o.r * 0.9, o.r * 7, [0, rgba(o.halo, 0.7), 0.18, rgba(o.halo, 0.32), 0.5, rgba(o.halo, 0.08), 1, rgba(o.halo, 0)]);
        g.fillRect(-o.r * 7, o.y - o.r * 7, o.r * 14, o.r * 14);
        g.fillStyle = rgrad(g, 0, o.y, 0, o.r, [0, '#ffffff', 0.7, o.core, 1, o.edge]);
        g.beginPath(); g.arc(0, o.y, o.r, 0, TAU); g.fill();
        if (o.streak) { g.fillStyle = rgrad(g, 0, 0, 0, 1, [0, rgba(o.halo, 0.55), 1, rgba(o.halo, 0)]); g.save(); g.translate(0, o.y + o.r * 0.3); g.scale(o.r * 6, o.r * 0.25); g.beginPath(); g.arc(0, 0, 1, 0, TAU); g.fill(); g.restore(); }
      }
    };
  }
  function skyFn(stops, topW, botW, below, glowRGB, glowY, glowA, glowR) {
    return function (g, W, H, fy, k) {
      var top = fy - topW * k, hz = fy - botW * k;
      g.fillStyle = grad(g, 0, top, 0, hz, stops);
      g.fillRect(-W, -H, W * 3, hz + H + 1);
      g.fillStyle = grad(g, 0, hz, 0, fy + 260 * k, below);
      g.fillRect(-W, hz, W * 3, H * 2);
      var R = mx(W, H) * (glowR || 0.8), cy = fy - glowY * k;
      g.fillStyle = rgrad(g, W / 2, cy, 0, R, [0, rgba(glowRGB, glowA), 0.1, rgba(glowRGB, glowA * 0.72), 0.3, rgba(glowRGB, glowA * 0.3), 0.6, rgba(glowRGB, glowA * 0.08), 1, rgba(glowRGB, 0)]);
      g.fillRect(-W, -H, W * 3, H * 3);
    };
  }
  function birds(c, P, n, f, seed, col) {
    c.beginPath();
    for (var i = 0; i < n; i++) {
      var sp = 16 + hs(i, seed) * 14, span = 2200, wx = mod(hs(i, seed + 1) * span + P.t * sp, span) - span / 2;
      var wy = -260 - hs(i, seed + 2) * 260 + sin(P.t * 0.4 + i) * 12, x = P.X(wx, f, 0.8), y = P.Y(wy, 0.8);
      var s = (3 + hs(i, seed + 3) * 2.5) * P.k, fl = sin(P.t * (7 + hs(i, seed + 4) * 3) + i * 2) * 0.8;
      c.moveTo(x - s * 1.4, y - s * fl); c.quadraticCurveTo(x - s * 0.6, y - s * 0.2 - s * fl * 0.5, x, y + s * 0.25);
      c.quadraticCurveTo(x + s * 0.6, y - s * 0.2 - s * fl * 0.5, x + s * 1.4, y - s * fl);
    }
    c.strokeStyle = col; c.lineWidth = mx(1, 1.3 * P.k); c.stroke();
  }
  function drifting(c, P, n, seed, f, ds, yA, yB, rgb, a, rx, ry, sp) {
    for (var i = 0; i < n; i++) {
      var span = 2600, wx = mod(hs(i, seed) * span + P.t * sp * (0.6 + hs(i, seed + 1) * 0.8), span) - span / 2;
      var wy = yA + (yB - yA) * hs(i, seed + 2);
      glow(c, P.X(wx, f, ds), P.Y(wy, ds), rx * P.k * (0.7 + hs(i, seed + 3) * 0.6), ry * P.k, rgb, a * (0.6 + 0.4 * sin(P.t * 0.3 + i)));
    }
  }

  /* =====================================================================
     1. KALDERA PEAK - mountain summit at sunrise
     ===================================================================== */
  var FLAGC = ['#3b7ae0', '#f4efe6', '#e0444a', '#36a865', '#f5c537'];
  function flagLine(c, P, ax, ay, bx, by, sag, n, wind) {
    var k = P.k, i, pts = [];
    for (i = 0; i <= n; i++) { var u = i / n; pts.push(P.X(ax + (bx - ax) * u, 1), P.Y(ay + (by - ay) * u + sag * 4 * u * (1 - u))); }
    c.beginPath(); c.moveTo(pts[0], pts[1]);
    for (i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
    c.strokeStyle = 'rgba(30,14,30,0.85)'; c.lineWidth = mx(1, 1.1 * k); c.stroke();
    for (var col = 0; col < 5; col++) {
      c.beginPath();
      for (i = col; i < n; i += 5) {
        var x0 = pts[i * 2], y0 = pts[i * 2 + 1], x1 = x0 + (pts[i * 2 + 2] - x0) * 0.78, y1 = y0 + (pts[i * 2 + 3] - y0) * 0.78;
        var fl = sin(P.t * 7.5 + i * 1.3) * 0.5 + sin(P.t * 13 + i * 2.1) * 0.25, dx = (wind + fl * 6) * k, dy = 22 * k - abs(dx) * 0.35;
        c.moveTo(x0, y0); c.lineTo(x1, y1); c.lineTo(x1 + dx, y1 + dy + fl * 2 * k); c.lineTo(x0 + dx * 0.9, y0 + dy - fl * 2 * k); c.closePath();
      }
      c.fillStyle = FLAGC[col]; c.globalAlpha = 0.92; c.fill(); c.globalAlpha = 1;
    }
  }
  var peak = Arena('peak', 'Kaldera Peak', 'mountain', {
    vig: 0.38, flashRGB: '255,236,210',
    sky: skyFn([0, '#0f0c2a', 0.28, '#2c2258', 0.52, '#76407a', 0.72, '#d8697c', 0.87, '#ffa56c', 1, '#ffe4ac'], 760, 70,
      [0, '#ffe4ac', 0.4, '#f6b494', 1, '#a8607e'], '255,240,205', 175, 0.95, 0.85),
    layers: [
      sunLayer({ y: -185, r: 44, core: '#fff6dc', edge: '#ffe2a8', halo: '255,236,190', streak: true }),
      // the farthest, palest range
      ridgeLayer({ f: 0.015, ds: 0.7, seed: 7, sp: 250, hMin: 320, hMax: 780, notch: 0.72, notchW: 520, base: -60, jag: 7,
        top: '#b58cb4', bot: '#f6c6b6', snow: '#f6e6f2', snow2: '#e6cce0', snowY: -560, rim: '255,246,226', rimA: 0.75, rimW: 800, mist: '255,224,200', mistH: 170, mistA: 0.85, res: 0.55 }),
      ridgeLayer({ f: 0.03, ds: 0.78, seed: 1, sp: 210, hMin: 240, hMax: 640, notch: 0.62, notchW: 420, base: -30, jag: 10,
        top: '#9a6a9e', bot: '#f0b0a4', snow: '#efd6ea', snow2: '#d8b4cf', snowY: -380, rim: '255,240,205', rimA: 0.95, rimW: 700, mist: '255,214,180', mistH: 120, mistA: 0.75, res: 0.7 }),
      { dyn: function (c, P) { birds(c, P, 5, 0.05, 3, 'rgba(60,30,70,0.7)'); } },
      ridgeLayer({ f: 0.09, ds: 0.86, seed: 2, sp: 175, hMin: 150, hMax: 430, notch: 0.58, notchW: 360, base: 0, jag: 9,
        top: '#6c3d74', bot: '#c57790', snow: '#c4a2cc', snow2: '#a985b6', snowY: -260, rim: '255,226,190', rimA: 0.85, rimW: 600, mist: '246,168,160', mistH: 110, mistA: 0.7, res: 0.8 }),
      { dyn: function (c, P) { drifting(c, P, 6, 21, 0.13, 0.9, -110, -330, '255,196,186', 0.38, 260, 20, 9); drifting(c, P, 5, 27, 0.06, 0.85, -480, -820, '230,170,200', 0.3, 380, 26, 5); } },
      ridgeLayer({ f: 0.2, ds: 0.94, seed: 3, sp: 150, hMin: 90, hMax: 300, notch: 0.62, notchW: 330, base: 20, jag: 8,
        top: '#3d2048', bot: '#7d4462', snow: '#9a7bb0', snow2: '#7a5c92', snowY: -175, rim: '255,200,170', rimA: 0.75, rimW: 520, mist: '214,124,140', mistH: 90, mistA: 0.6 }),
      // sea of clouds far below the ledge
      { f: 0.12, ds: 0.92, y0: -10, paint: function (g, x0, x1, y0, y1) {
        g.fillStyle = grad(g, 0, 0, 0, 520, [0, '#f8c6a8', 0.25, '#de8f96', 0.6, '#8c4e7e', 1, '#3a1e44']);
        g.fillRect(x0, -10, x1 - x0, y1 + 10);
        for (var row = 0; row < 7; row++) {
          var yy = 20 + row * row * 14, sc = 1 + row * 0.5;
          for (var j = flr(x0 / (90 * sc)) - 1; j < x1 / (90 * sc) + 1; j++) {
            var xx = j * 90 * sc + hs(j, row) * 50 * sc, rr = (40 + hs(j, row + 9) * 50) * sc;
            g.fillStyle = 'rgba(70,30,70,' + (0.18 + row * 0.03) + ')'; g.beginPath(); ellipse(g, xx, yy + rr * 0.32, rr, rr * 0.38); g.fill();
            g.fillStyle = 'rgba(255,214,196,' + (0.5 - row * 0.05) + ')'; g.beginPath(); ellipse(g, xx, yy, rr * 0.9, rr * 0.3); g.fill();
          }
        }
        // distant pinnacles poking through
        g.fillStyle = '#4a2650';
        for (j = -6; j <= 6; j++) {
          var px = j * 230 + hs(j, 40) * 90, by = 70 + hs(j, 42) * 120, hgt = mn(by - 12, 30 + hs(j, 41) * 90);
          g.beginPath(); g.moveTo(px - 40, by); g.lineTo(px - 6, by - hgt); g.lineTo(px + 4, by - hgt * 0.92); g.lineTo(px + 46, by); g.fill();
        }
      } },
      { dyn: function (c, P) { drifting(c, P, 6, 61, 0.12, 0.92, 50, 260, '255,214,206', 0.4, 220, 26, 6); } },
      ridgeLayer({ f: 0.42, ds: 1, seed: 4, sp: 130, hMin: 40, hMax: 210, notch: 0.9, notchW: 440, base: 26, jag: 10, y1: 60,
        top: '#200f28', bot: '#3c1c36', snow: '#4e3a66', snow2: '#3a2a52', snowY: -130, rim: '255,190,160', rimA: 0.7, rimW: 600, rimLW: 1.6 }),
      // the summit ledge + overhanging cliff face
      { f: 1, ds: 1, y0: -70, paint: function (g, x0, x1, y0, y1) {
        var lip = function (x) { return 40 + fbm(x / 26, 11) * 22; };
        var xl = function (y) { return -690 + (y - 50) * 2.1 + (fbm(y / 22, 12) - 0.5) * 50; };
        var xr = function (y) { return 700 - (y - 50) * 2.25 + (fbm(y / 20, 13) - 0.5) * 50; };
        var y, x;
        // cliff face (drawn first, under the lip)
        g.beginPath(); g.moveTo(xl(50), 50);
        for (y = 50; y < 360; y += 8) g.lineTo(xl(y), y);
        for (y = 360; y >= 50; y -= 8) g.lineTo(xr(y), y);
        g.closePath();
        g.fillStyle = grad(g, 0, 40, 0, 520, [0, '#2a1426', 0.5, '#170a17', 1, '#07030a']); g.fill();
        g.save(); g.clip();
        g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 3;
        for (var j = 0; j < 26; j++) { var sx = -600 + j * 50 + hs(j, 14) * 30, sy = 60 + hs(j, 15) * 380; g.beginPath(); g.moveTo(sx, sy); g.lineTo(sx + 30 + hs(j, 16) * 60, sy + 40 + hs(j, 17) * 80); g.stroke(); }
        g.strokeStyle = 'rgba(255,170,160,0.08)'; g.lineWidth = 2;
        for (j = 0; j < 14; j++) { sy = 80 + j * 34; g.beginPath(); g.moveTo(-700, sy); g.lineTo(700, sy + 30); g.stroke(); }
        g.restore();
        g.beginPath(); for (y = 50; y < 360; y += 8) g.lineTo(xl(y), y); g.strokeStyle = 'rgba(255,168,150,0.35)'; g.lineWidth = 2.2; g.stroke();
        g.beginPath(); for (y = 50; y < 360; y += 8) g.lineTo(xr(y), y); g.stroke();
        // ledge surface
        g.beginPath(); g.moveTo(x0, 0); g.lineTo(x1, 0);
        for (x = x1; x >= x0; x -= 8) g.lineTo(x, lip(x));
        g.closePath();
        g.fillStyle = grad(g, 0, 0, 0, 60, [0, '#8a5468', 0.12, '#5e3650', 1, '#2a1426']); g.fill();
        // snow drifts + cracks
        for (j = flr(x0 / 60); j < x1 / 60; j++) {
          var ex = j * 60 + hs(j, 18) * 40, ey = 8 + hs(j, 19) * 24, er = 18 + hs(j, 20) * 50;
          if (hs(j, 21) > 0.45) { g.fillStyle = 'rgba(214,190,226,0.55)'; g.beginPath(); ellipse(g, ex, ey, er, 2.5 + hs(j, 22) * 4); g.fill(); }
          if (hs(j, 23) > 0.6) { g.strokeStyle = 'rgba(20,6,20,0.5)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(ex, ey); g.lineTo(ex + 20, ey + 10); g.lineTo(ex + 34, ey + 12); g.stroke(); }
        }
        // boulders at the far ends
        g.fillStyle = '#2a1428';
        [[-660, 70, 46], [-610, 40, 24], [655, 64, 50], [600, 30, 18]].forEach(function (b) {
          g.beginPath(); g.moveTo(b[0] - b[1] * 0.6, 14); g.lineTo(b[0] - b[1] * 0.5, -b[2] * 0.6); g.lineTo(b[0] - b[1] * 0.1, -b[2]); g.lineTo(b[0] + b[1] * 0.4, -b[2] * 0.8); g.lineTo(b[0] + b[1] * 0.6, 14); g.closePath(); g.fill();
          g.strokeStyle = 'rgba(255,200,170,0.45)'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(b[0] - b[1] * 0.5, -b[2] * 0.6); g.lineTo(b[0] - b[1] * 0.1, -b[2]); g.lineTo(b[0] + b[1] * 0.4, -b[2] * 0.8); g.stroke();
        });
        // trampled snow + boot scuffs in the fight zone
        scuffs(g, 46, 900, 'rgba(40,14,40,0.28)', 380);
        g.fillStyle = 'rgba(30,10,30,0.18)';
        for (j = 0; j < 40; j++) { g.beginPath(); ellipse(g, (hs(j, 905) - 0.5) * 700, 6 + hs(j, 906) * 30, 3 + hs(j, 907) * 3, 1.2); g.fill(); }
        // snow cornices along the far lip
        g.fillStyle = 'rgba(236,214,240,0.75)';
        for (j = flr(x0 / 90); j < x1 / 90; j++) { if (hs(j, 908) < 0.5) continue; var cxn = j * 90 + hs(j, 909) * 50, cw = 26 + hs(j, 910) * 46; g.beginPath(); g.moveTo(cxn - cw, 1); g.quadraticCurveTo(cxn, -6 - hs(j, 911) * 5, cxn + cw, 1); g.closePath(); g.fill(); }
        var dk = '#22101e', rimw = 'rgba(255,214,180,0.7)';
        // chorten (stupa shrine), left
        var cx = -480;
        g.fillStyle = dk; g.fillRect(cx - 50, -16, 100, 18); g.fillRect(cx - 40, -30, 80, 15); g.fillRect(cx - 31, -42, 62, 13);
        g.beginPath(); g.moveTo(cx - 28, -42); g.lineTo(cx - 28, -58); g.arc(cx, -58, 28, PI, 0); g.lineTo(cx + 28, -42); g.closePath(); g.fill();
        g.fillRect(cx - 13, -100, 26, 16);
        g.beginPath(); g.moveTo(cx - 10, -100); g.lineTo(cx - 4, -156); g.lineTo(cx + 4, -156); g.lineTo(cx + 10, -100); g.closePath(); g.fill();
        g.beginPath(); ellipse(g, cx, -158, 13, 3.5); g.fill(); g.beginPath(); g.arc(cx, -166, 4, 0, TAU); g.fill();
        g.strokeStyle = 'rgba(255,214,180,0.25)'; g.lineWidth = 1; g.beginPath(); for (j = 0; j < 9; j++) { g.moveTo(cx - 9 + j * 0.65, -106 - j * 5.6); g.lineTo(cx + 9 - j * 0.65, -106 - j * 5.6); } g.stroke();
        g.strokeStyle = rimw; g.lineWidth = 1.5; g.beginPath(); g.arc(cx, -58, 28, -PI * 0.5, 0); g.moveTo(cx + 50, -16); g.lineTo(cx + 50, 0); g.moveTo(cx + 4, -156); g.lineTo(cx + 10, -100); g.stroke();
        g.fillStyle = 'rgba(236,214,240,0.8)'; g.fillRect(cx - 50, -17, 100, 2.5); g.fillRect(cx - 40, -31, 80, 2); g.beginPath(); g.arc(cx, -58, 28, PI * 1.1, PI * 1.6); g.lineTo(cx, -58); g.fill();
        // cairn of stacked stones, right
        var st = [[505, -4, 30, 9], [500, -20, 25, 8], [508, -34, 20, 7], [503, -46, 15, 6], [506, -56, 10, 5], [504, -64, 6, 4]];
        st.forEach(function (q) { g.fillStyle = dk; g.beginPath(); ellipse(g, q[0], q[1], q[2], q[3]); g.fill(); g.strokeStyle = rimw; g.lineWidth = 1.2; g.beginPath(); g.ellipse(q[0], q[1], q[2], q[3], 0, PI * 1.2, PI * 1.9); g.stroke(); });
        // ice axe in a snow mound + rope coil
        g.fillStyle = 'rgba(226,204,232,0.85)'; g.beginPath(); ellipse(g, 420, 4, 30, 7); g.fill();
        g.strokeStyle = dk; g.lineWidth = 3.4; g.beginPath(); g.moveTo(418, 0); g.lineTo(430, -66); g.stroke();
        g.lineWidth = 3; g.beginPath(); g.moveTo(414, -64); g.quadraticCurveTo(430, -72, 450, -62); g.moveTo(430, -68); g.lineTo(424, -76); g.stroke();
        g.strokeStyle = rimw; g.lineWidth = 1; g.beginPath(); g.moveTo(431, -64); g.lineTo(420, 0); g.stroke();
        g.strokeStyle = '#3a1830'; g.lineWidth = 2.6; for (j = 0; j < 4; j++) { g.beginPath(); g.ellipse(-370, 8 - j * 2.4, 22 - j * 2, 5.5 - j * 0.6, 0, 0, TAU); g.stroke(); }
        // bright rim on the far edge of the ledge = crisp floor line
        g.fillStyle = grad(g, -700, 0, 700, 0, [0, 'rgba(255,200,170,0.25)', 0.5, 'rgba(255,236,200,0.95)', 1, 'rgba(255,200,170,0.25)']);
        g.fillRect(x0, -1.2, x1 - x0, 2.6);
      } },
      { dyn: function (c, P) {
        var k = P.k;
        glow(c, P.X(0, 0.05), P.fy + 4 * k, P.W * 0.55, 34 * k, '255,226,190', 0.45, true);
        // prayer-flag poles + lines
        var poles = [[-575, -370], [590, -335]];
        c.fillStyle = '#1a0a1a';
        for (var i = 0; i < 2; i++) { var px = P.X(poles[i][0], 1); c.fillRect(px - 2.5 * k, P.Y(poles[i][1]), 5 * k, -poles[i][1] * k); c.beginPath(); c.arc(px, P.Y(poles[i][1]), 4 * k, 0, TAU); c.fill(); }
        var wind = 7 + sin(P.t * 0.7) * 4 + sin(P.t * 2.3) * 2;
        flagLine(c, P, -575, -366, 590, -331, 95, 40, wind);
        flagLine(c, P, -575, -320, 590, -290, 60, 40, wind * 0.9);
        flagLine(c, P, -575, -366, -820, 0, 30, 14, wind);
        flagLine(c, P, 590, -331, 840, 0, 30, 14, wind);
        flagLine(c, P, -480, -160, -650, -4, 14, 9, wind * 0.8);
        flagLine(c, P, -480, -160, -320, -4, 10, 8, wind * 0.8);
        pool(c, P, '255,226,196', 0.3);
      } },
      { dyn: function (c, P) { // wind-blown snow
        var W = P.W, H = P.H, k = P.k, i, span = W + 240, sk = mn(1.6, k);
        for (var tier = 0; tier < 2; tier++) {
          c.beginPath();
          for (i = tier; i < 120; i += 2) {
            var z = hash(i * 1.3), f = 0.3 + z * 1.1, vx = (70 + z * 220) * (1 + 0.3 * sin(P.t * 0.6)), vy = 18 + z * 40;
            var x = mod(hash(i * 3.1) * span + P.t * vx - P.cx * k * f, span) - 120;
            var y = mod(hash(i * 7.7) * (H + 40) + P.t * vy + sin(P.t * 1.7 + i) * 14, H + 40) - 20;
            var s = (0.9 + z * 2.2) * sk;
            c.rect(x, y, s * 1.8, s);
          }
          c.fillStyle = tier ? 'rgba(255,246,250,0.85)' : 'rgba(255,236,246,0.5)'; c.fill();
        }
        // spindrift skimming the ledge surface
        c.beginPath();
        var sw = W / k + 500;
        for (i = 0; i < 18; i++) {
          var d = 3 + hash(i * 5.3) * 34, spd = 140 + hash(i * 2.9) * 200, wx = P.cx - W / 2 / k - 250 + mod(hash(i * 8.1) * sw + P.t * spd, sw), L = 30 + hash(i * 1.7) * 70;
          c.moveTo(P.FX(wx, d), P.FY(d)); c.quadraticCurveTo(P.FX(wx + L * 0.5, d), P.FY(d) - 2 * k, P.FX(wx + L, d - 1), P.FY(d - 1));
        }
        c.strokeStyle = 'rgba(255,240,250,0.32)'; c.lineWidth = mx(1, 1.4 * k); c.stroke();
      } }
    ]
  });

  /* =====================================================================
     2. TEMPLE OF THE HOLLOW BELL - misty mountain monastery, golden hour
     ===================================================================== */
  function curvedRoof(g, cx, y, hw, h, lift, col, rim) {
    // sweeping eave roof: base line at y, eave tips lifted, ridge at y-h
    g.beginPath();
    g.moveTo(cx - hw - 14, y - lift);
    g.quadraticCurveTo(cx - hw + 10, y + 2, cx - hw * 0.75, y);
    g.lineTo(cx + hw * 0.75, y);
    g.quadraticCurveTo(cx + hw - 10, y + 2, cx + hw + 14, y - lift);
    g.quadraticCurveTo(cx + hw * 0.7, y - h * 0.35, cx + hw * 0.42, y - h);
    g.lineTo(cx - hw * 0.42, y - h);
    g.quadraticCurveTo(cx - hw * 0.7, y - h * 0.35, cx - hw - 14, y - lift);
    g.closePath(); g.fillStyle = col; g.fill();
    if (rim) {
      g.strokeStyle = rim; g.lineWidth = 1.6;
      g.beginPath(); g.moveTo(cx - hw - 14, y - lift); g.quadraticCurveTo(cx - hw * 0.7, y - h * 0.35, cx - hw * 0.42, y - h); g.lineTo(cx + hw * 0.42, y - h); g.quadraticCurveTo(cx + hw * 0.7, y - h * 0.35, cx + hw + 14, y - lift); g.stroke();
    }
    // ridge ornaments
    g.fillStyle = col;
    g.beginPath(); g.moveTo(cx - hw * 0.42 - 4, y - h); g.quadraticCurveTo(cx - hw * 0.46, y - h - 10, cx - hw * 0.5 - 6, y - h - 14); g.lineTo(cx - hw * 0.42 + 6, y - h); g.fill();
    g.beginPath(); g.moveTo(cx + hw * 0.42 + 4, y - h); g.quadraticCurveTo(cx + hw * 0.46, y - h - 10, cx + hw * 0.5 + 6, y - h - 14); g.lineTo(cx + hw * 0.42 - 6, y - h); g.fill();
  }
  function pagoda(g, cx, by, w, tiers, col, rim, win) {
    var y = by, hw = w / 2;
    for (var i = 0; i < tiers; i++) {
      var bh = 26 - i * 2;
      g.fillStyle = col; g.fillRect(cx - hw * 0.62, y - bh, hw * 1.24, bh);
      if (win) { g.fillStyle = win; g.fillRect(cx - hw * 0.2, y - bh * 0.8, hw * 0.4, bh * 0.6); }
      y -= bh;
      curvedRoof(g, cx, y + 4, hw, 16, 10, col, rim);
      y -= 14; hw *= 0.84;
    }
    g.fillStyle = col; g.fillRect(cx - 1.5, y - 40, 3, 42);
    for (i = 0; i < 5; i++) { g.beginPath(); ellipse(g, cx, y - 8 - i * 6, 5 - i * 0.6, 1.6); g.fill(); }
  }
  function pine(g, bx, by, hgt, lean, col, rim, seed) {
    // twisted trunk + flat foliage pads
    g.fillStyle = col; g.beginPath();
    g.moveTo(bx - 16, by); g.quadraticCurveTo(bx - 10 + lean * 0.3, by - hgt * 0.5, bx + lean - 5, by - hgt);
    g.lineTo(bx + lean + 5, by - hgt); g.quadraticCurveTo(bx + 12 + lean * 0.3, by - hgt * 0.5, bx + 16, by); g.fill();
    for (var i = 0; i < 7; i++) {
      var u = 0.35 + i * 0.1, py = by - hgt * u, px = bx + lean * u * u;
      var dir = (i % 2 ? 1 : -1) * (hs(i, seed) > 0.3 ? 1 : -1), len = 50 + hs(i, seed + 1) * 90 * (1.1 - u * 0.6);
      var ex = px + dir * len, ey = py - 10 - hs(i, seed + 2) * 30;
      g.strokeStyle = col; g.lineWidth = 6 - i * 0.5; g.beginPath(); g.moveTo(px, py); g.quadraticCurveTo(px + dir * len * 0.5, py + 6, ex, ey); g.stroke();
      var pw = 36 + len * 0.45, ph = 14 + hs(i, seed + 3) * 8;
      for (var p = 0; p < 3; p++) {
        var qx = ex - dir * p * pw * 0.42, qy = ey - p * 3 + (p === 1 ? -ph * 0.6 : 0), qw = pw * (1 - p * 0.18);
        g.fillStyle = col; g.beginPath(); g.moveTo(qx - qw, qy + 3); g.quadraticCurveTo(qx - qw * 0.8, qy - ph, qx, qy - ph * 1.1); g.quadraticCurveTo(qx + qw * 0.8, qy - ph, qx + qw, qy + 3); g.closePath(); g.fill();
        if (rim) { g.strokeStyle = rim; g.lineWidth = 1.4; g.beginPath(); g.moveTo(qx - qw * 0.85, qy - ph * 0.5); g.quadraticCurveTo(qx - qw * 0.5, qy - ph * 1.05, qx, qy - ph * 1.1); g.quadraticCurveTo(qx + qw * 0.5, qy - ph * 1.05, qx + qw * 0.85, qy - ph * 0.5); g.stroke(); }
      }
    }
  }
  function lantern(c, x, y, r, a, lit) {
    var k = r / 12;
    c.save(); c.translate(x, y); c.rotate(a);
    c.strokeStyle = '#1a0806'; c.lineWidth = mx(1, k); c.beginPath(); c.moveTo(0, -r * 2.2); c.lineTo(0, -r * 0.9); c.stroke();
    c.fillStyle = grad(c, -r, 0, r, 0, [0, '#8a1a10', 0.5, lit > 0.5 ? '#ff7a3a' : '#c0401c', 1, '#8a1a10']);
    c.beginPath(); c.ellipse(0, 0, r * 0.85, r, 0, 0, TAU); c.fill();
    c.fillStyle = '#1a0806'; c.fillRect(-r * 0.5, -r * 1.05, r, r * 0.22); c.fillRect(-r * 0.5, r * 0.85, r, r * 0.22);
    c.fillRect(-r * 0.08, r * 1.05, r * 0.16, r * 0.7);
    c.restore();
  }
  var monastery = Arena('monastery', 'Temple of the Hollow Bell', 'mountain', {
    vig: 0.36, flashRGB: '255,236,190',
    sky: skyFn([0, '#170f2c', 0.3, '#47294a', 0.55, '#a5503f', 0.74, '#ea8c38', 0.88, '#ffc764', 1, '#fff0c2'], 740, 50,
      [0, '#fff0c2', 0.5, '#f4c17e', 1, '#b07050'], '255,232,170', 160, 0.95, 0.85),
    layers: [
      { f: 0.02, ds: 1, x0: -900, x1: 900, y0: -900, y1: 0, res: 0.5, blend: 'lighter', alpha: function (P) { return 0.75 + 0.25 * sin(P.t * 0.5); }, paint: function (g) {
        for (var i = 0; i < 18; i++) { // god rays
          var a = -PI + (i + 0.5) * PI / 18 + (hs(i, 60) - 0.5) * 0.12, w = 0.025 + hs(i, 61) * 0.05;
          if (hs(i, 62) < 0.35) continue;
          g.fillStyle = rgrad(g, 0, -165, 40, 900, [0, 'rgba(255,226,160,0.22)', 1, 'rgba(255,200,120,0)']);
          g.beginPath(); g.moveTo(0, -165); g.lineTo(cos(a - w) * 1200, -165 + sin(a - w) * 1200); g.lineTo(cos(a + w) * 1200, -165 + sin(a + w) * 1200); g.closePath(); g.fill();
        }
      } },
      sunLayer({ y: -165, r: 50, core: '#fff3d0', edge: '#ffd98a', halo: '255,226,160' }),
      ridgeLayer({ f: 0.03, ds: 0.8, seed: 31, sp: 120, round: true, wMin: 40, wMax: 78, hMin: 230, hMax: 600, notch: 0.65, notchW: 320, base: -20, jag: 4,
        top: '#b07380', bot: '#f6c08c', rim: '255,240,200', rimA: 0.8, rimW: 600, mist: '255,224,172', mistH: 140, mistA: 0.85, res: 0.7 }),
      { dyn: function (c, P) { drifting(c, P, 5, 41, 0.05, 0.85, -60, -260, '255,228,186', 0.55, 330, 26, 7); birds(c, P, 6, 0.07, 9, 'rgba(70,30,40,0.65)'); } },
      ridgeLayer({ f: 0.08, ds: 0.86, seed: 32, sp: 110, round: true, wMin: 34, wMax: 66, hMin: 150, hMax: 400, notch: 0.55, notchW: 300, base: 0, jag: 4,
        top: '#865066', bot: '#df9c78', rim: '255,226,176', rimA: 0.75, rimW: 560, mist: '255,212,160', mistH: 120, mistA: 0.8, res: 0.8 }),
      { dyn: function (c, P) { drifting(c, P, 5, 43, 0.12, 0.9, -40, -200, '255,220,180', 0.5, 300, 22, 10); } },
      ridgeLayer({ f: 0.17, ds: 0.92, seed: 33, sp: 135, round: true, wMin: 40, wMax: 72, hMin: 120, hMax: 320, notch: 0.6, notchW: 260, nx: -60, base: 10, jag: 5,
        top: '#552e46', bot: '#a6685c', rim: '255,206,150', rimA: 0.75, rimW: 520, mist: '250,196,150', mistH: 100, mistA: 0.7,
        extra: function (g, rf, x0, x1) {
          var by = rf(330);
          pagoda(g, 330, by + 6, 74, 5, '#4a243c', 'rgba(255,206,150,0.8)', 'rgba(255,190,110,0.7)');
          g.fillStyle = '#4a243c';
          for (var x = flr(x0 / 26) * 26; x < x1; x += 26) { // little pines on the ridges
            if (hs(x, 70) > 0.35 || abs(x - 330) < 60) continue;
            var yy = rf(x); if (yy > -60) continue;
            g.beginPath(); g.moveTo(x - 7, yy + 2); g.lineTo(x, yy - 14 - hs(x, 71) * 8); g.lineTo(x + 7, yy + 2); g.fill();
          }
        } }),
      { dyn: function (c, P) { drifting(c, P, 4, 47, 0.25, 0.95, -30, -150, '255,214,170', 0.45, 260, 18, 12); } },
      // temple hall (left) + bell pavilion (right) + courtyard wall
      { f: 0.42, ds: 1, paint: function (g, x0, x1) {
        var col = '#2c1520', rim = 'rgba(255,200,130,0.75)';
        // courtyard wall
        g.fillStyle = '#3a1e26'; g.fillRect(x0, -46, x1 - x0, 46);
        g.fillStyle = '#2a141c'; g.fillRect(x0, -52, x1 - x0, 8);
        g.fillStyle = rim; g.fillRect(x0, -52, x1 - x0, 1.4);
        for (var x = flr(x0 / 60) * 60; x < x1; x += 60) { g.fillStyle = '#2a141c'; g.fillRect(x - 5, -58, 10, 58); g.fillStyle = 'rgba(255,190,120,0.18)'; g.fillRect(x - 30, -38, 50, 3); }
        [[-300, -140], [150, 210]].forEach(function (rg) { // prayer-wheel niches
          g.fillStyle = '#1a0a10'; g.fillRect(rg[0] - 6, -44, rg[1] - rg[0] + 12, 38);
          for (var wx2 = rg[0]; wx2 < rg[1]; wx2 += 17) {
            g.fillStyle = '#6a3a22'; g.fillRect(wx2, -38, 12, 26); g.fillStyle = 'rgba(255,206,130,0.55)'; g.fillRect(wx2, -34, 12, 2); g.fillRect(wx2, -18, 12, 2); g.fillRect(wx2 + 9, -38, 1.4, 26);
            g.fillStyle = '#1a0a10'; g.fillRect(wx2 + 5, -42, 2, 34);
          }
        });
        // main hall
        var hx = -470;
        g.fillStyle = '#24101a'; g.fillRect(hx - 220, -40, 440, 40);
        g.fillStyle = '#2e1620'; g.fillRect(hx - 200, -190, 400, 152);
        for (var i = 0; i < 6; i++) {
          var wx = hx - 170 + i * 68;
          g.fillStyle = grad(g, 0, -170, 0, -60, [0, '#ffcf78', 1, '#e0782c']); g.fillRect(wx, -168, 44, 110);
          g.strokeStyle = 'rgba(40,14,20,0.85)'; g.lineWidth = 2;
          g.beginPath(); for (var l = 1; l < 4; l++) { g.moveTo(wx + l * 11, -168); g.lineTo(wx + l * 11, -58); } for (l = 1; l < 7; l++) { g.moveTo(wx, -168 + l * 15.7); g.lineTo(wx + 44, -168 + l * 15.7); } g.stroke();
          g.fillStyle = col; g.fillRect(wx - 14, -196, 10, 158);
        }
        g.fillStyle = col; g.fillRect(hx + 196, -196, 10, 158);
        curvedRoof(g, hx, -186, 250, 70, 26, col, rim);
        g.fillStyle = col; g.fillRect(hx - 130, -270, 260, 20);
        curvedRoof(g, hx, -262, 170, 60, 20, col, rim);
        // bell pavilion
        var bx = 330;
        g.fillStyle = '#24101a'; g.fillRect(bx - 110, -64, 220, 18);
        g.fillStyle = col; g.fillRect(bx - 92, -232, 12, 170); g.fillRect(bx + 80, -232, 12, 170);
        g.fillStyle = 'rgba(40,16,26,0.7)'; g.fillRect(bx - 62, -228, 8, 166); g.fillRect(bx + 54, -228, 8, 166);
        g.fillStyle = col; g.fillRect(bx - 100, -238, 200, 12);
        curvedRoof(g, bx, -236, 130, 54, 22, col, rim);
        g.fillStyle = rim; g.fillRect(bx - 80, -232, 1.5, 170);
      } },
      // gateway framing the sun
      { f: 0.62, ds: 1, x0: -320, x1: 320, y0: -420, y1: 10, paint: function (g) {
        var col = '#240c10', rim = 'rgba(255,206,140,0.85)';
        for (var s = -1; s <= 1; s += 2) {
          var px = s * 178;
          g.fillStyle = col; g.fillRect(px - 13, -300, 26, 300);
          g.fillRect(px - 22, -20, 44, 20);
          g.fillStyle = rim; g.fillRect(px - s * 13 - (s > 0 ? 0 : 1.6), -300, 1.6, 280);
        }
        g.fillStyle = col; g.fillRect(-214, -256, 428, 14);
        g.fillRect(-28, -292, 56, 40);
        g.fillStyle = 'rgba(255,200,120,0.75)';
        g.fillRect(-18, -284, 4, 24); g.fillRect(-8, -286, 16, 3); g.fillRect(-6, -276, 12, 3); g.fillRect(4, -284, 4, 26); g.fillRect(-10, -266, 20, 3);
        g.fillStyle = col;
        g.beginPath(); g.moveTo(-262, -310); g.quadraticCurveTo(-200, -300, -150, -302); g.lineTo(150, -302); g.quadraticCurveTo(200, -300, 262, -310);
        g.lineTo(258, -322); g.quadraticCurveTo(200, -318, 150, -320); g.lineTo(-150, -320); g.quadraticCurveTo(-200, -318, -258, -322); g.closePath(); g.fill();
        curvedRoof(g, 0, -320, 230, 26, 14, col, rim);
      } },
      { dyn: function (c, P) { // gate lanterns + hall eave lanterns + temple bell
        var k = P.k, t = P.t;
        for (var i = 0; i < 2; i++) {
          var lx = P.X(i ? 100 : -100, 0.62), ly = P.Y(-242), sw = sin(t * 1.3 + i * 2) * 0.06;
          glow(c, lx + sin(sw) * 40 * k, ly + 42 * k, 46 * k, 46 * k, '255,120,50', 0.55, true);
          lantern(c, lx, ly + 42 * k, 13 * k, sw, 1);
        }
        for (i = 0; i < 4; i++) {
          var ex = P.X(-640 + i * 110, 0.42), ey = P.Y(-176), s2 = sin(t * 1.1 + i) * 0.05;
          glow(c, ex, ey + 24 * k, 30 * k, 30 * k, '255,120,50', 0.5, true);
          lantern(c, ex, ey + 24 * k, 9 * k, s2, 1);
        }
        // bell
        var bx = P.X(330, 0.42), by = P.Y(-226), ba = sin(t * 0.9) * 0.05 + P.flash * 0.08 * sin(t * 25);
        c.save(); c.translate(bx, by); c.rotate(ba);
        c.fillStyle = '#1a0a0e'; c.fillRect(-2 * k, 0, 4 * k, 16 * k);
        c.beginPath(); c.moveTo(-20 * k, 16 * k); c.quadraticCurveTo(-24 * k, 70 * k, -34 * k, 104 * k); c.lineTo(34 * k, 104 * k); c.quadraticCurveTo(24 * k, 70 * k, 20 * k, 16 * k); c.closePath(); c.fill();
        c.strokeStyle = 'rgba(255,196,120,0.75)'; c.lineWidth = 1.5 * k;
        c.beginPath(); c.moveTo(-20 * k, 16 * k); c.quadraticCurveTo(-24 * k, 70 * k, -34 * k, 104 * k); c.stroke();
        c.strokeStyle = 'rgba(255,196,120,0.25)'; c.beginPath(); c.moveTo(-28 * k, 74 * k); c.lineTo(28 * k, 74 * k); c.moveTo(-31 * k, 90 * k); c.lineTo(31 * k, 90 * k); c.stroke();
        c.restore();
        // striker log
        c.fillStyle = '#1a0a0e'; c.fillRect(bx + 44 * k, by + 60 * k + sin(t * 0.9 + 1) * 2 * k, 46 * k, 7 * k);
        // small wind bells at the eave tips
        var tips = [[186, -258], [474, -258], [-206, -212]];
        for (i = 0; i < tips.length; i++) {
          var wx = P.X(tips[i][0], 0.42), wy = P.Y(tips[i][1]), wa = sin(t * 2.2 + i * 1.7) * 0.18;
          c.save(); c.translate(wx, wy); c.rotate(wa);
          c.strokeStyle = '#1a0a0e'; c.lineWidth = mx(1, k); c.beginPath(); c.moveTo(0, 0); c.lineTo(0, 10 * k); c.stroke();
          c.fillStyle = '#1a0a0e'; c.beginPath(); c.moveTo(-3 * k, 10 * k); c.lineTo(3 * k, 10 * k); c.lineTo(6 * k, 22 * k); c.lineTo(-6 * k, 22 * k); c.closePath(); c.fill();
          c.fillRect(-1 * k, 22 * k, 2 * k, 8 * k); c.fillStyle = 'rgba(255,200,120,0.8)'; c.fillRect(-4 * k, 30 * k, 8 * k, 4 * k);
          c.restore();
        }
      } },
      // stone lanterns + pines framing the courtyard
      { f: 0.86, ds: 1, paint: function (g, x0, x1) {
        var col = '#160a0e', rim = 'rgba(255,200,130,0.55)';
        [-330, 340].forEach(function (sx) {
          g.fillStyle = col;
          g.fillRect(sx - 26, -14, 52, 14); g.fillRect(sx - 9, -86, 18, 72); g.fillRect(sx - 24, -96, 48, 10);
          g.fillRect(sx - 18, -132, 36, 36);
          g.fillStyle = 'rgba(255,190,100,0.95)'; g.fillRect(sx - 9, -124, 18, 20);
          g.fillStyle = col;
          g.beginPath(); g.moveTo(sx - 38, -130); g.quadraticCurveTo(sx - 10, -142, sx, -160); g.quadraticCurveTo(sx + 10, -142, sx + 38, -130); g.closePath(); g.fill();
          g.fillRect(sx - 4, -172, 8, 14);
          g.fillStyle = rim; g.fillRect(sx - 9, -86, 1.4, 72);
        });
        // bronze censer (incense burner) on a stone step
        var ix = -250;
        g.fillStyle = col; g.fillRect(ix - 34, -10, 68, 10);
        g.fillRect(ix - 24, -30, 5, 22); g.fillRect(ix + 19, -30, 5, 22); g.fillRect(ix - 2, -30, 4, 20);
        g.beginPath(); g.moveTo(ix - 32, -58); g.quadraticCurveTo(ix - 30, -26, ix, -26); g.quadraticCurveTo(ix + 30, -26, ix + 32, -58); g.closePath(); g.fill();
        g.fillRect(ix - 36, -62, 72, 6); g.fillRect(ix - 40, -76, 8, 18); g.fillRect(ix + 32, -76, 8, 18);
        g.beginPath(); g.moveTo(ix - 22, -62); g.quadraticCurveTo(ix, -86, ix + 22, -62); g.closePath(); g.fill();
        g.beginPath(); g.arc(ix, -86, 4, 0, TAU); g.fill();
        g.strokeStyle = rim; g.lineWidth = 1.4; g.beginPath(); g.moveTo(ix + 32, -58); g.quadraticCurveTo(ix + 30, -26, ix, -26); g.moveTo(ix + 22, -62); g.quadraticCurveTo(ix + 11, -76, ix + 2, -80); g.stroke();
        g.fillStyle = 'rgba(255,180,90,0.5)'; for (var vs = 0; vs < 4; vs++) g.fillRect(ix - 14 + vs * 8, -70, 3, 5);
        // banner poles (cloth drawn live)
        [-440, 450].forEach(function (bx3) { g.fillStyle = col; g.fillRect(bx3 - 3, -410, 6, 410); g.fillRect(bx3 - 22, -392, 44, 5); g.beginPath(); g.moveTo(bx3 - 6, -410); g.lineTo(bx3, -428); g.lineTo(bx3 + 6, -410); g.fill(); g.fillRect(bx3 - 10, -10, 20, 10); g.fillStyle = rim; g.fillRect(bx3 + 2, -390, 1.2, 380); });
        pine(g, -520, 10, 470, 120, col, rim, 81);
        pine(g, 540, 10, 430, -110, col, rim, 82);
      } },
      { dyn: function (c, P) { // stone-lantern flames, incense smoke, banners
        var k = P.k, t = P.t, i;
        for (i = 0; i < 2; i++) { var fl = 0.8 + 0.2 * sin(t * 9 + i * 3) * sin(t * 5.3 + i); glow(c, P.X(i ? 340 : -330, 0.86), P.Y(-114), 34 * k, 30 * k, '255,170,80', 0.55 * fl, true); }
        var ix = P.X(-250, 0.86), iy = P.Y(-84);
        glow(c, ix, iy + 14 * k, 30 * k, 12 * k, '255,150,70', 0.4 + 0.1 * sin(t * 7), true);
        // smoke: two thin curling ribbons + soft puffs
        for (var r = 0; r < 2; r++) {
          c.beginPath(); c.moveTo(ix + (r ? 6 : -6) * k, iy);
          for (var q = 1; q <= 14; q++) { var u = q / 14; c.lineTo(ix + ((r ? 6 : -6) + sin(u * 5 + t * (0.9 + r * 0.3) + r * 2) * 16 * u + u * 40) * k, iy - u * 330 * k); }
          c.strokeStyle = 'rgba(235,225,215,' + (0.16 - r * 0.04) + ')'; c.lineWidth = (2.4 - r * 0.6) * k; c.stroke();
        }
        for (i = 0; i < 8; i++) { var a = mod(t * 0.1 + i / 8, 1); glow(c, ix + (sin(a * 6 + t * 0.6 + i) * 18 * a + a * 50) * k, iy - a * 360 * k, (8 + a * 34) * k, (8 + a * 26) * k, '236,226,216', (1 - a) * sin(a * PI + 0.2) * 0.16); }
        // hanging banners flutter
        for (i = 0; i < 2; i++) {
          var bx = P.X(i ? 450 : -440, 0.86), top = P.Y(-388), bot = P.Y(-160), w2 = 17 * k;
          c.beginPath(); c.moveTo(bx - w2, top); c.lineTo(bx + w2, top);
          for (q = 1; q <= 6; q++) { var v = q / 6, sway = sin(t * 1.6 + v * 3 + i * 2) * 6 * v * k; c.lineTo(bx + w2 + sway, top + (bot - top) * v); }
          c.lineTo(bx + sin(t * 1.6 + 3 + i * 2) * 6 * k, bot + 12 * k);
          for (q = 6; q >= 1; q--) { v = q / 6; c.lineTo(bx - w2 + sin(t * 1.6 + v * 3 + i * 2) * 6 * v * k, top + (bot - top) * v); }
          c.closePath(); c.fillStyle = '#5a1418'; c.fill();
          c.strokeStyle = 'rgba(255,200,120,0.7)'; c.lineWidth = mx(1, 1.3 * k); c.stroke();
          c.fillStyle = 'rgba(255,200,120,0.75)';
          for (q = 0; q < 3; q++) { var gy = top + (bot - top) * (0.18 + q * 0.27), gs = sin(t * 1.6 + (0.18 + q * 0.27) * 3 + i * 2) * 6 * (0.18 + q * 0.27) * k * 0.5; c.fillRect(bx - 7 * k + gs, gy, 14 * k, 2.4 * k); c.fillRect(bx - 1.2 * k + gs, gy - 8 * k, 2.4 * k, 18 * k); c.fillRect(bx - 6 * k + gs, gy + 8 * k, 12 * k, 2 * k); }
        }
      } },
      // flagstone courtyard
      { f: 1, ds: 1, y0: -4, paint: function (g, x0, x1, y0, y1) {
        g.fillStyle = grad(g, 0, 0, 0, 380, [0, '#9a705c', 0.08, '#6e4a44', 0.4, '#3e2628', 1, '#1a0e12']);
        g.fillRect(x0, 0, x1 - x0, y1);
        g.fillStyle = 'rgba(255,214,160,0.9)'; g.fillRect(x0, -1, x1 - x0, 2);
        var d = 6, dd = 10;
        g.strokeStyle = 'rgba(30,12,16,0.55)'; g.lineWidth = 1.4;
        while (d < y1) { g.beginPath(); g.moveTo(x0, d); g.lineTo(x1, d); g.stroke(); d += dd; dd *= 1.35; }
        for (var j = flr(x0 / 30); j < x1 / 30; j++) { if (hs(j, 90) > 0.5) continue; g.fillStyle = 'rgba(255,220,180,0.06)'; g.beginPath(); ellipse(g, j * 30, 10 + hs(j, 91) * 160, 20 + hs(j, 92) * 30, 2 + hs(j, 93) * 5); g.fill(); }
        // moss in the seams, worn hollow in the middle, scuffs, fallen leaves
        d = 6; dd = 10; g.strokeStyle = 'rgba(70,80,40,0.25)'; g.lineWidth = 2.2;
        while (d < y1) { g.beginPath(); for (var mx2 = flr(x0 / 40) * 40; mx2 < x1; mx2 += 40) if (hs(mx2 + d, 94) > 0.6) { g.moveTo(mx2, d + 1); g.lineTo(mx2 + 14 + hs(mx2, 95) * 20, d + 1); } g.stroke(); d += dd; dd *= 1.35; }
        g.fillStyle = 'rgba(255,214,170,0.08)'; g.beginPath(); ellipse(g, 0, 26, 300, 14); g.fill();
        scuffs(g, 40, 920, 'rgba(40,18,20,0.3)', 360);
        var LC = ['rgba(176,80,36,0.8)', 'rgba(200,120,48,0.75)', 'rgba(120,50,30,0.8)'];
        for (j = 0; j < 90; j++) {
          var lx = x0 + (x1 - x0) * hs(j, 930), ld = 3 + hs(j, 931) * mn(240, y1 - 4); if (abs(lx) < 200 && ld < 40 && hs(j, 932) > 0.3) continue;
          g.save(); g.translate(lx, ld); g.rotate(hs(j, 933) * PI); g.fillStyle = LC[j % 3]; g.beginPath(); g.ellipse(0, 0, 4 + hs(j, 934) * 3, 1.6 + (ld / 120), 0, 0, TAU); g.fill(); g.restore();
        }
      } },
      { dyn: function (c, P) {
        var k = P.k, d = 6, dd = 10, row = 0, d1 = (P.H - P.fy) / k + 4;
        c.beginPath();
        while (d < d1) {
          var nd = d + dd, sp = 120, off = (row % 2) * 60, half = P.W / 2 / k + 200;
          for (var x = flr((P.cx - half) / sp) * sp + off; x < P.cx + half; x += sp) { c.moveTo(P.FX(x, d), P.FY(d)); c.lineTo(P.FX(x, nd), P.FY(nd)); }
          d = nd; dd *= 1.35; row++;
        }
        c.strokeStyle = 'rgba(30,12,16,0.5)'; c.lineWidth = mx(1, 1.3 * k); c.stroke();
        glow(c, P.X(0, 0.05), P.fy + 10 * k, P.W * 0.5, 50 * k, '255,214,150', 0.4, true);
        pool(c, P, '255,220,160', 0.28);
        // a few leaves skittering across the stones
        c.fillStyle = 'rgba(190,100,44,0.85)';
        for (var i = 0; i < 5; i++) { var sw = P.W / k + 400, lx = P.cx - P.W / 2 / k - 200 + mod(hash(i * 3.7) * sw + P.t * (40 + hash(i) * 50), sw), ld = 4 + hash(i * 9.1) * 40, hop = abs(sin(P.t * 3 + i)) * 4 * k; c.save(); c.translate(P.FX(lx, ld), P.FY(ld) - hop); c.rotate(P.t * 4 + i); c.fillRect(-4 * k, -1.5 * k, 8 * k, 3 * k); c.restore(); }
      } }
    ]
  });

  /* =====================================================================
     3. GUTTERLIGHT ALLEY - rainy neon backstreet at night
     ===================================================================== */
  function makeSign(text, vert, rgb, size, scale, font) {
    var fpx = size * scale, pad = fpx * 0.55, n = text.length;
    var w = vert ? fpx * 1.25 + pad * 2 : fpx * 0.72 * n + pad * 2, h = vert ? fpx * 1.02 * n + pad * 2 : fpx * 1.2 + pad * 2;
    function mk(on) {
      var cv = canvas(w, h), g = cv.getContext('2d');
      g.fillStyle = 'rgba(8,4,12,0.85)'; g.strokeStyle = 'rgba(' + rgb + ',0.25)'; g.lineWidth = mx(1, fpx * 0.05);
      g.fillRect(pad * 0.45, pad * 0.45, w - pad * 0.9, h - pad * 0.9); g.strokeRect(pad * 0.45, pad * 0.45, w - pad * 0.9, h - pad * 0.9);
      g.font = (font || '900 ') + fpx + 'px "Arial Black", Impact, Helvetica, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      for (var pass = 0; pass < (on ? 2 : 1); pass++) {
        if (on && pass === 0) { g.shadowColor = rgba(rgb, 1); g.shadowBlur = fpx * 0.5; g.fillStyle = rgba(rgb, 1); }
        else if (on) { g.shadowBlur = 0; g.fillStyle = 'rgba(255,255,255,0.75)'; }
        else g.fillStyle = rgba(rgb, 0.22);
        if (pass === 1) { g.globalAlpha = 0.6; }
        if (vert) for (var i = 0; i < n; i++) g.fillText(text[i], w / 2, pad + fpx * 0.55 + i * fpx * 1.02);
        else g.fillText(text, w / 2, h / 2 + fpx * 0.04);
        g.globalAlpha = 1;
      }
      if (on) { g.strokeStyle = rgba(rgb, 0.9); g.shadowColor = rgba(rgb, 1); g.shadowBlur = fpx * 0.3; g.lineWidth = mx(1, fpx * 0.06); g.strokeRect(pad * 0.45, pad * 0.45, w - pad * 0.9, h - pad * 0.9); }
      return cv;
    }
    return { on: mk(true), off: mk(false), w: w / scale, h: h / scale };
  }
  function flick(t, seed, rate) {
    var q = flr(t * (rate || 9)), on = hs(q, seed) > 0.08 ? 1 : 0.1;
    if (hs(flr(t * 0.35), seed + 5) > 0.82) on *= hs(q, seed + 2) > 0.45 ? 1 : 0.15; // stuttering spell
    return on * (0.92 + 0.08 * sin(t * 50 + seed));
  }
  var ALLEY_SIGNS = [
    { x: -262, y: -270, txt: 'KIZU', v: 1, rgb: '255,70,190', s: 34 },
    { x: 318, y: -262, txt: 'VELTA', v: 0, rgb: '70,230,255', s: 30 },
    { x: -378, y: -186, txt: 'RAMO', v: 0, rgb: '255,120,60', s: 18 },
    { x: 262, y: -520, txt: 'ORBO', v: 1, rgb: '255,200,70', s: 40 },
    { x: -330, y: -640, txt: 'HOTEL', v: 0, rgb: '140,120,255', s: 32 }
  ];
  var alley = Arena('alley', 'Gutterlight Alley', 'street', {
    vig: 0.5, flashRGB: '255,210,240',
    sky: function (g, W, H, fy, k) {
      skyFn([0, '#030208', 0.4, '#0e0820', 0.68, '#2c0e42', 0.86, '#86246e', 1, '#ff6ab0'], 760, 70,
        [0, '#ff6ab0', 0.35, '#6a1a52', 1, '#14061a'], '255,150,215', 130, 0.9, 0.7)(g, W, H, fy, k);
      g.fillStyle = rgrad(g, W / 2, fy - 110 * k, 0, 260 * k, [0, 'rgba(210,248,255,0.85)', 0.4, 'rgba(160,220,255,0.3)', 1, 'rgba(120,200,255,0)']);
      g.fillRect(-W, -H, W * 3, H * 3);
    },
    prep: function (C, k, dpr) { C.x.signs = ALLEY_SIGNS.map(function (s) { return makeSign(s.txt, s.v, s.rgb, s.s, k * dpr); }); },
    layers: [
      { f: 0.05, ds: 0.8, res: 0.8, paint: function (g, x0, x1, y0) { // far towers
        for (var j = flr(x0 / 70) - 1; j < x1 / 70 + 1; j++) {
          var bx = j * 70 + hs(j, 100) * 30, bw = 40 + hs(j, 101) * 60, bh = (220 + hs(j, 102) * 520) * (0.35 + 0.65 * smooth(60, 300, abs(bx)));
          g.fillStyle = hs(j, 103) > 0.5 ? '#1a0c2a' : '#220f32'; g.fillRect(bx, -bh, bw, bh + 20);
          g.fillStyle = 'rgba(255,140,220,0.35)'; g.fillRect(bx + (bx < 0 ? bw - 1.5 : 0), -bh, 1.5, bh);
          for (var wy = -bh + 10; wy < -20; wy += 14) for (var wx = bx + 6; wx < bx + bw - 8; wx += 10) {
            var hh = hs(wx * 3.1 + wy, 104); if (hh < 0.8) continue;
            g.fillStyle = hh > 0.95 ? 'rgba(120,230,255,0.8)' : hh > 0.9 ? 'rgba(255,140,220,0.7)' : 'rgba(255,210,130,0.7)'; g.fillRect(wx, wy, 4, 6);
          }
          if (hs(j, 105) > 0.7) { g.fillStyle = '#1a0c2a'; g.fillRect(bx + bw * 0.5, -bh - 40, 2, 40); }
        }
        g.fillStyle = grad(g, 0, -160, 0, 0, [0, 'rgba(255,110,190,0)', 1, 'rgba(255,130,200,0.6)']); g.fillRect(x0, -160, x1 - x0, 200);
      } },
      { f: 0.16, ds: 0.88, x0: -700, x1: 700, paint: function (g, x0, x1, y0) { // the bright cross-street at the alley mouth
        g.fillStyle = '#1e0a28'; g.fillRect(x0, y0, x1 - x0, -y0 - 140);
        for (var j = -8; j < 8; j++) {
          var bx = j * 90; g.fillStyle = j % 2 ? '#24102e' : '#1a0822'; g.fillRect(bx, -520 - hs(j, 110) * 200, 90, 400 + hs(j, 110) * 200);
          for (var wy = -480; wy < -170; wy += 30) if (hs(j * 13 + wy, 111) > 0.55) { g.fillStyle = hs(j + wy, 112) > 0.5 ? 'rgba(255,200,140,0.6)' : 'rgba(150,220,255,0.5)'; g.fillRect(bx + 14 + (hs(wy, j) > 0.5 ? 40 : 0), wy, 24, 16); }
        }
        g.fillStyle = grad(g, 0, -150, 0, 0, [0, '#ffd6f0', 0.5, '#ff9ed4', 1, '#c04a9a']); g.fillRect(x0, -150, x1 - x0, 150);
        g.fillStyle = '#2a0c30';
        for (j = -8; j < 8; j++) { g.fillRect(j * 90 - 6, -150, 12, 150); g.fillRect(j * 90 - 45, -150, 90, 16); }
        for (j = -8; j < 8; j++) if (hs(j, 113) > 0.4) { g.fillStyle = hs(j, 114) > 0.5 ? 'rgba(80,220,255,0.9)' : 'rgba(255,80,160,0.9)'; g.fillRect(j * 90 - 30, -146, 60, 6); }
        g.fillStyle = 'rgba(255,190,230,0.45)'; g.fillRect(x0, -20, x1 - x0, 20);
      } },
      { dyn: function (c, P) { // traffic sliding past the alley mouth: low car silhouettes, headlights and tail-lights
        var k = P.k * 0.88;
        for (var i = 0; i < 2; i++) {
          var per = 6 + i * 3.4, ph = mod(P.t + i * 2.7, per) / per, dir = i ? 1 : -1, wx = dir * (-900 + ph * 1800);
          var x = P.X(wx, 0.16, 0.88), y = P.Y(-6, 0.88);
          if (x < -200 || x > P.W + 200) continue;
          c.fillStyle = 'rgba(34,8,36,0.95)'; c.beginPath();
          c.moveTo(x - 62 * k, y); c.lineTo(x - 62 * k, y - 16 * k); c.lineTo(x - 36 * k, y - 21 * k); c.lineTo(x - 20 * k, y - 35 * k); c.lineTo(x + 22 * k, y - 35 * k); c.lineTo(x + 40 * k, y - 21 * k); c.lineTo(x + 62 * k, y - 17 * k); c.lineTo(x + 62 * k, y); c.closePath(); c.fill();
          c.fillStyle = 'rgba(255,200,240,0.35)'; c.fillRect(x - 16 * k, y - 32 * k, 34 * k, 10 * k);
          glow(c, x + dir * 66 * k, y - 12 * k, 80 * k, 16 * k, '255,250,230', 0.6, true);
          glow(c, x - dir * 62 * k, y - 13 * k, 14 * k, 8 * k, '255,40,70', 0.85, true);
        }
        glow(c, P.X(0, 0.16), P.Y(-60, 0.88), P.W * 0.4, 110 * P.k, '255,190,230', 0.35, true);
      } },
      { f: 0.45, ds: 1, paint: function (g, x0, x1, y0) { // alley walls, fire escapes, windows, dumpster
        var top = y0;
        for (var s = -1; s <= 1; s += 2) {
          var inner = s * 180, outer = s < 0 ? x0 : x1;
          g.fillStyle = grad(g, inner, 0, inner + s * 420, 0, [0, s < 0 ? '#3c1640' : '#16263e', 0.25, '#1c0e24', 1, '#0d0712']);
          g.fillRect(mn(inner, outer), top, abs(outer - inner), -top);
          // bricks
          g.strokeStyle = 'rgba(0,0,0,0.32)'; g.lineWidth = 0.9; g.beginPath();
          for (var by = 0, r = 0; by > top; by -= 10, r++) {
            g.moveTo(mn(inner, outer), by); g.lineTo(mx(inner, outer), by);
            for (var bx = mn(inner, outer) + (r % 2) * 13; bx < mx(inner, outer); bx += 26) { g.moveTo(bx, by); g.lineTo(bx, by - 10); }
          }
          g.stroke();
          // receding side face + rim
          g.fillStyle = '#07040b'; g.beginPath(); g.moveTo(inner, top); g.lineTo(inner - s * 26, top * 0.92); g.lineTo(inner - s * 26, -6); g.lineTo(inner, 0); g.closePath(); g.fill();
          g.fillStyle = s < 0 ? 'rgba(255,110,210,0.9)' : 'rgba(110,220,255,0.9)'; g.fillRect(inner - s * 26 - 1, top, 2, -top - 6);
          // windows
          for (var wxi = 0; wxi < 4; wxi++) for (var wyi = 0; wyi < 7; wyi++) {
            var wx = inner + s * (90 + wxi * 125), wy = -300 - wyi * 165; if (s < 0 && wxi < 2 && wyi < 2) continue;
            var lit = hs(wxi * 7 + wyi + s * 50, 130);
            g.fillStyle = '#05030a'; g.fillRect(wx - 30, wy - 44, 60, 88);
            if (lit > 0.55) { g.fillStyle = grad(g, 0, wy - 40, 0, wy + 40, [0, lit > 0.8 ? '#7ad8ff' : '#ffb466', 1, lit > 0.8 ? '#205a8a' : '#a04a1c']); g.fillRect(wx - 26, wy - 40, 52, 80); g.fillStyle = 'rgba(0,0,0,0.35)'; for (var bl = 0; bl < 6; bl++) g.fillRect(wx - 26, wy - 40 + bl * 13, 52, 4); }
            g.fillStyle = '#0a0610'; g.fillRect(wx - 34, wy + 44, 68, 5);
          }
        }
        // fire escape (left)
        var fe = '#040208', rimc = 'rgba(255,110,210,0.7)';
        for (var lv = 0; lv < 4; lv++) {
          var py = -240 - lv * 200, pl = -560, pr = -260;
          g.fillStyle = fe; g.fillRect(pl, py, pr - pl, 6);
          g.fillStyle = rimc; g.fillRect(pl, py, pr - pl, 1.2);
          g.strokeStyle = fe; g.lineWidth = 2; g.beginPath(); g.moveTo(pl, py - 42); g.lineTo(pr, py - 42);
          for (var bx2 = pl; bx2 <= pr; bx2 += 10) { g.moveTo(bx2, py); g.lineTo(bx2, py - 42); } g.stroke();
          if (lv < 3) { // stairs to next level
            g.lineWidth = 3; g.beginPath(); g.moveTo(pl + 30, py - 4); g.lineTo(pr - 50, py - 196); g.moveTo(pl + 50, py - 4); g.lineTo(pr - 30, py - 196); g.stroke();
            g.lineWidth = 2; g.beginPath(); for (var st = 0; st < 12; st++) { var u = st / 12, sx = pl + 30 + (pr - 80 - pl - 30 + 50) * u * 0.92, sy = py - 4 - 192 * u; g.moveTo(sx, sy); g.lineTo(sx + 20, sy); } g.stroke();
          }
        }
        g.strokeStyle = fe; g.lineWidth = 2.5; g.beginPath(); g.moveTo(-300, -240); g.lineTo(-300, -90); g.moveTo(-276, -240); g.lineTo(-276, -90); for (var lr = -100; lr > -240; lr -= 14) { g.moveTo(-300, lr); g.lineTo(-276, lr); } g.stroke();
        // awning (left) over the vending corner
        g.fillStyle = '#14060e'; g.beginPath(); g.moveTo(-500, -168); g.lineTo(-250, -168); g.lineTo(-236, -134); g.lineTo(-514, -134); g.closePath(); g.fill();
        g.fillStyle = 'rgba(160,30,60,0.75)'; for (var a = -500; a < -250; a += 28) { g.beginPath(); g.moveTo(a, -168); g.lineTo(a + 14, -168); g.lineTo(a + 14 + 1.5, -134); g.lineTo(a + 1.5 - 0, -134); g.closePath(); g.fill(); }
        g.fillStyle = 'rgba(255,140,200,0.6)'; g.fillRect(-514, -135, 278, 1.5);
        // door + pipes + dumpster (right)
        g.fillStyle = '#05030a'; g.fillRect(300, -170, 90, 170); g.fillStyle = 'rgba(110,220,255,0.35)'; g.fillRect(300, -170, 90, 1.5); g.fillRect(388, -170, 1.5, 170);
        g.fillStyle = '#0a0612'; g.fillRect(212, top, 10, -top); g.fillRect(236, top, 6, -top);
        g.fillStyle = 'rgba(110,220,255,0.55)'; g.fillRect(212, top, 1.6, -top); g.fillRect(236, top, 1.2, -top);
        for (var ac = 0; ac < 3; ac++) { var ay = -380 - ac * 230, ax = 470 + (ac % 2) * 60; g.fillStyle = '#0a0612'; g.fillRect(ax, ay, 64, 44); g.strokeStyle = 'rgba(110,220,255,0.25)'; g.lineWidth = 1; for (var gl = 0; gl < 5; gl++) { g.beginPath(); g.moveTo(ax + 6, ay + 8 + gl * 7); g.lineTo(ax + 58, ay + 8 + gl * 7); g.stroke(); } }
        g.fillStyle = '#0c0814'; g.fillRect(430, -84, 190, 84); g.fillStyle = '#07040c'; g.beginPath(); g.moveTo(424, -84); g.lineTo(626, -84); g.lineTo(614, -98); g.lineTo(436, -98); g.closePath(); g.fill();
        g.fillStyle = 'rgba(110,220,255,0.45)'; g.fillRect(436, -98, 178, 1.4);
        g.fillStyle = '#07040c'; for (var tb = 0; tb < 3; tb++) { g.beginPath(); ellipse(g, -560 + tb * 34, -14, 22, 16); g.fill(); }
        g.beginPath(); ellipse(g, 640, -16, 26, 18); g.fill();
        // vending machine under the awning (panel glow is live)
        g.fillStyle = '#0a0612'; g.fillRect(-488, -150, 70, 150);
        g.fillStyle = '#16304a'; g.fillRect(-482, -142, 44, 84);
        for (var vr = 0; vr < 4; vr++) for (var vc = 0; vc < 4; vc++) { g.fillStyle = ['#ff5a8a', '#5ad8ff', '#ffd25a', '#8aff9a'][(vr + vc) % 4]; g.fillRect(-478 + vc * 10, -136 + vr * 20, 6, 12); }
        g.fillStyle = '#05030a'; g.fillRect(-434, -128, 10, 40); g.fillRect(-480, -40, 50, 16);
        g.fillStyle = 'rgba(110,220,255,0.6)'; g.fillRect(-488, -150, 70, 1.4); g.fillRect(-419, -150, 1.4, 150);
        // stacked crates
        [[-392, -36, 46, 36], [-344, -36, 44, 36], [-372, -70, 44, 34]].forEach(function (cr) {
          g.fillStyle = '#0c0712'; g.fillRect(cr[0], cr[1], cr[2], cr[3]);
          g.strokeStyle = 'rgba(255,120,210,0.3)'; g.lineWidth = 1.2; g.strokeRect(cr[0] + 2, cr[1] + 2, cr[2] - 4, cr[3] - 4);
          g.beginPath(); g.moveTo(cr[0] + 3, cr[1] + 3); g.lineTo(cr[0] + cr[2] - 3, cr[1] + cr[3] - 3); g.stroke();
        });
        // bicycle leaning on the wall
        g.strokeStyle = '#06030a'; g.lineWidth = 3;
        g.beginPath(); g.arc(-265, -24, 22, 0, TAU); g.moveTo(-183, -24); g.arc(-205, -24, 22, 0, TAU); g.stroke();
        g.lineWidth = 3.2; g.beginPath(); g.moveTo(-265, -24); g.lineTo(-247, -58); g.lineTo(-215, -58); g.lineTo(-205, -24); g.moveTo(-265, -24); g.lineTo(-235, -24); g.lineTo(-247, -58); g.moveTo(-235, -24); g.lineTo(-215, -58); g.moveTo(-249, -58); g.lineTo(-253, -68); g.moveTo(-259, -68); g.lineTo(-245, -68); g.moveTo(-215, -58); g.lineTo(-219, -74); g.lineTo(-209, -76); g.stroke();
        g.strokeStyle = 'rgba(255,110,210,0.55)'; g.lineWidth = 1; g.beginPath(); g.arc(-265, -24, 22, -PI * 0.5, 0); g.moveTo(-205, -46); g.arc(-205, -24, 22, -PI * 0.5, 0); g.stroke();
        // bins + bags (right)
        [[252, 40], [292, 36]].forEach(function (b) { g.fillStyle = '#0a0612'; g.beginPath(); g.moveTo(b[0] - b[1] / 2, -66); g.lineTo(b[0] + b[1] / 2, -66); g.lineTo(b[0] + b[1] / 2 - 3, 0); g.lineTo(b[0] - b[1] / 2 + 3, 0); g.closePath(); g.fill(); g.fillRect(b[0] - b[1] / 2 - 3, -72, b[1] + 6, 7); g.fillStyle = 'rgba(110,220,255,0.4)'; g.fillRect(b[0] + b[1] / 2 - 1, -66, 1.2, 64); g.fillRect(b[0] - b[1] / 2 - 3, -72, b[1] + 6, 1.2); });
        g.fillStyle = '#06030a'; g.beginPath(); ellipse(g, 330, -12, 22, 13); g.fill();
        // exhaust-fan housing (blades are live) + overhead wires
        g.fillStyle = '#0a0612'; g.fillRect(268, -372, 64, 64); g.fillStyle = '#04020a'; g.beginPath(); g.arc(300, -340, 26, 0, TAU); g.fill();
        g.strokeStyle = 'rgba(110,220,255,0.45)'; g.lineWidth = 1.2; g.beginPath(); g.arc(300, -340, 26, -PI * 0.9, -PI * 0.1); g.stroke();
        cable(g, -180, -430, 180, -470, 30, '#05030a', 2.2); cable(g, -180, -560, 180, -520, 26, '#05030a', 1.8); cable(g, -180, -640, 180, -690, 18, '#05030a', 1.4);
        cable(g, -560, -300, -180, -330, 14, '#05030a', 1.6); cable(g, 180, -300, 600, -330, 16, '#05030a', 1.6);
        g.fillStyle = '#0a0612'; [[-180, -430], [180, -470], [-180, -560], [180, -520]].forEach(function (q) { g.fillRect(q[0] - 5, q[1] - 4, 10, 8); });
      } },
      { dyn: function (c, P) { // neon signs (flicker) + door bulb
        var S = P.C.x.signs, k = P.k;
        for (var i = 0; i < ALLEY_SIGNS.length; i++) {
          var d = ALLEY_SIGNS[i], sg = S[i], x = P.X(d.x, 0.45), y = P.Y(d.y), w = sg.w * k, h = sg.h * k;
          if (x + w < -40 || x - w > P.W + 40 || y + h < -40 || y - h > P.H) continue;
          var on = flick(P.t, i * 7 + 1, 8 + i) * (1 - P.ko * 0.3);
          c.drawImage(sg.off, x - w / 2, y - h / 2, w, h);
          if (on > 0.05) { c.globalAlpha = on; c.drawImage(sg.on, x - w / 2, y - h / 2, w, h); c.globalAlpha = 1; }
          glow(c, x, y, w * 1.3, h * 1.1, d.rgb, 0.3 * on, true);
          d.on = on;
        }
        var bf = flick(P.t + 3, 77, 6);
        glow(c, P.X(345, 0.45), P.Y(-186), 50 * k, 50 * k, '255,220,160', 0.6 * bf, true);
        c.fillStyle = 'rgba(255,240,210,' + (0.3 + 0.7 * bf) + ')'; c.beginPath(); c.arc(P.X(345, 0.45), P.Y(-184), 3 * k, 0, TAU); c.fill();
      } },
      { dyn: function (c, P) { // string lights, exhaust fan, vending glow, AC drips
        var k = P.k, t = P.t, i;
        for (i = 1; i < 10; i++) { // bulbs hanging on the lowest wire across the alley
          var q = qpt(-180, -430, 180, -470, 30, i / 10), sw = sin(t * 1.3 + i) * 2;
          var x = P.X(q[0] + sw, 0.45), y = P.Y(q[1] + 10), on = flick(t + i * 0.37, 300 + i, 4) > 0.5 ? 1 : 0.3;
          c.strokeStyle = '#05030a'; c.lineWidth = mx(1, k); c.beginPath(); c.moveTo(P.X(q[0], 0.45), P.Y(q[1])); c.lineTo(x, y); c.stroke();
          glow(c, x, y + 3 * k, 18 * k, 18 * k, i % 3 ? '255,200,140' : '255,120,190', 0.6 * on, true);
          c.fillStyle = i % 3 ? 'rgba(255,230,190,' + on + ')' : 'rgba(255,170,220,' + on + ')'; c.beginPath(); c.arc(x, y + 3 * k, 2.6 * k, 0, TAU); c.fill();
        }
        var fx0 = P.X(300, 0.45), fy0 = P.Y(-340), fa = t * 7;
        c.fillStyle = '#0c0816'; c.beginPath();
        for (i = 0; i < 4; i++) { var a = fa + i * PI / 2; c.moveTo(fx0, fy0); c.arc(fx0, fy0, 22 * k, a, a + 0.55); c.closePath(); }
        c.fill(); c.strokeStyle = 'rgba(110,220,255,0.25)'; c.lineWidth = mx(1, 0.8 * k); c.beginPath(); for (i = -2; i <= 2; i++) { c.moveTo(fx0 - 24 * k, fy0 + i * 8 * k); c.lineTo(fx0 + 24 * k, fy0 + i * 8 * k); } c.stroke();
        glow(c, P.X(-460, 0.45), P.Y(-100), 70 * k, 80 * k, '120,210,255', 0.28 + 0.04 * sin(t * 30), true);
        drips(c, P, [502, -336, 562, -566, 300, -312], 0.45, 1, 330, '200,220,255');
      } },
      { f: 1, ds: 1, y0: -4, paint: function (g, x0, x1, y0, y1) { // wet asphalt
        g.fillStyle = grad(g, 0, 0, 0, 360, [0, '#2a1434', 0.1, '#170c20', 0.5, '#0b0712', 1, '#050308']); g.fillRect(x0, 0, x1 - x0, y1);
        for (var j = flr(x0 / 80); j < x1 / 80; j++) {
          var px = j * 80 + hs(j, 140) * 60, py = 14 + hs(j, 141) * 260, pr = 30 + hs(j, 142) * 90;
          g.fillStyle = 'rgba(120,60,150,0.13)'; g.beginPath(); ellipse(g, px, py, pr, pr * 0.12 + 2); g.fill();
        }
        g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 2; g.beginPath(); g.moveTo(x0, 4); g.lineTo(x1, 4); g.stroke();
        scuffs(g, 40, 940, 'rgba(0,0,0,0.35)', 400);
        for (j = 0; j < 8; j++) { g.fillStyle = 'rgba(80,40,120,0.18)'; g.beginPath(); ellipse(g, (hs(j, 945) - 0.5) * 1200, 20 + hs(j, 946) * 120, 14 + hs(j, 947) * 20, 3 + hs(j, 948) * 3); g.fill(); }
        g.fillStyle = '#07040c'; g.beginPath(); ellipse(g, -360, 46, 50, 7); g.fill(); g.strokeStyle = 'rgba(255,140,220,0.25)'; g.lineWidth = 1.2; g.beginPath(); g.ellipse(-360, 46, 50, 7, 0, 0, TAU); g.ellipse(-360, 46, 36, 5, 0, 0, TAU); g.stroke();
        g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 3; g.beginPath(); g.moveTo(x0, 60); g.lineTo(x1, 60); g.stroke();
        // vent grate
        g.fillStyle = '#05030a'; g.fillRect(380, 16, 90, 14); g.strokeStyle = 'rgba(110,220,255,0.3)'; g.lineWidth = 1; for (var gx = 384; gx < 470; gx += 8) { g.beginPath(); g.moveTo(gx, 17); g.lineTo(gx, 29); g.stroke(); }
        g.fillStyle = 'rgba(255,170,230,0.85)'; g.fillRect(x0, -1, x1 - x0, 1.8);
      } },
      { dyn: function (c, P) { // reflections, steam, rain, splashes
        var k = P.k, t = P.t, W = P.W, H = P.H, fy = P.fy, i, rh = (H - fy) * 0.95;
        glow(c, P.X(0, 0.16), fy + rh * 0.35, 120 * k, rh * 0.5, '255,150,215', 0.45, true);
        glow(c, P.X(0, 0.16), fy + 8 * k, W * 0.45, 26 * k, '255,190,230', 0.4, true);
        pool(c, P, '255,170,230', 0.25);
        glow(c, P.FX(-460, 30), P.FY(30) + 20 * k, 40 * k, 60 * k, '120,210,255', 0.18, true);
        for (i = 0; i < ALLEY_SIGNS.length; i++) {
          var d = ALLEY_SIGNS[i]; if (d.on === undefined || d.y < -450) continue;
          var x = P.X(d.x, 0.45) + sin(t * 2 + i) * 2 * k;
          glow(c, x, fy + rh * 0.3, 26 * k, rh * 0.45, d.rgb, 0.3 * d.on, true);
        }
        // steam from the grate
        for (i = 0; i < 7; i++) {
          var a = mod(t * 0.28 + i / 7, 1), sx = P.FX(425 + a * 70 + sin(t + i * 2) * 10, 22), sy = P.FY(22) - a * 260 * k;
          glow(c, sx, sy, (24 + a * 80) * k, (18 + a * 50) * k, '210,190,235', sin(a * PI) * 0.3);
        }
        // rain
        var span = W + 200, len = 22 * mn(1.5, k);
        for (var tier = 0; tier < 2; tier++) {
          c.beginPath();
          for (i = tier; i < 160; i += 2) {
            var z = hash(i * 2.3), v = (900 + z * 700), ll = len * (0.6 + z * 0.8);
            var rx = mod(hash(i * 5.1) * span - P.cx * k * (0.4 + z * 0.8) + t * v * 0.18, span) - 100;
            var ry = mod(hash(i * 9.7) * (H + 100) + t * v, H + 100) - 50;
            c.moveTo(rx, ry); c.lineTo(rx - ll * 0.22, ry - ll);
          }
          c.strokeStyle = tier ? 'rgba(220,210,255,0.36)' : 'rgba(255,190,240,0.2)'; c.lineWidth = tier ? 1.2 : 0.8; c.stroke();
        }
        c.beginPath();
        for (i = 0; i < 26; i++) {
          var ph = t * 1.8 + hash(i * 3.3), cyc = flr(ph), p = ph - cyc, dz = 2 + hs(i * 31 + cyc, 150) * ((H - fy) / k - 4);
          var sx2 = P.FX(P.cx + (hs(i * 17 + cyc, 151) - 0.5) * W / k * 1.1, dz), sy2 = P.FY(dz), r = (2 + p * 7) * k * (1 + dz * PS);
          c.moveTo(sx2 + r, sy2); c.ellipse(sx2, sy2, r, r * 0.3, 0, 0, TAU);
        }
        c.strokeStyle = 'rgba(230,220,255,0.3)'; c.lineWidth = 1; c.stroke();
      } }
    ]
  });

  /* =====================================================================
     4. MERIDIAN CROSSING - downtown intersection at dusk
     ===================================================================== */
  function car(g, cx, type, col, glass, rim) {
    var L = type === 1 ? 110 : 98, rf = type === 1 ? -82 : -64;
    g.fillStyle = col; g.beginPath();
    g.moveTo(cx - L, -14); g.lineTo(cx - L, -34); g.quadraticCurveTo(cx - L + 4, -42, cx - L + 20, -44);
    if (type === 1) { g.lineTo(cx - L + 28, rf); g.lineTo(cx + L - 40, rf); g.quadraticCurveTo(cx + L - 20, rf + 2, cx + L - 10, -46); }
    else { g.lineTo(cx - 52, -46); g.quadraticCurveTo(cx - 36, rf, cx - 22, rf); g.lineTo(cx + 26, rf); g.quadraticCurveTo(cx + 44, rf, cx + 58, -46); }
    g.quadraticCurveTo(cx + L - 2, -44, cx + L, -32); g.lineTo(cx + L, -14); g.closePath(); g.fill();
    g.fillStyle = glass;
    if (type === 1) { g.fillRect(cx - L + 34, rf + 6, 50, 24); g.fillRect(cx - L + 92, rf + 6, 50, 24); g.fillRect(cx - L + 150, rf + 6, 32, 24); }
    else { g.beginPath(); g.moveTo(cx - 44, -48); g.quadraticCurveTo(cx - 32, rf + 5, cx - 20, rf + 5); g.lineTo(cx - 2, rf + 5); g.lineTo(cx - 2, -48); g.closePath(); g.fill(); g.beginPath(); g.moveTo(cx + 4, -48); g.lineTo(cx + 4, rf + 5); g.lineTo(cx + 24, rf + 5); g.quadraticCurveTo(cx + 38, rf + 5, cx + 50, -48); g.closePath(); g.fill(); }
    g.fillStyle = '#05030a';
    g.beginPath(); g.arc(cx - L + 26, -15, 15, 0, TAU); g.arc(cx + L - 26, -15, 15, 0, TAU); g.fill();
    g.strokeStyle = rim; g.lineWidth = 1.6; g.beginPath();
    if (type === 1) { g.moveTo(cx - L + 28, rf); g.lineTo(cx + L - 40, rf); } else { g.moveTo(cx - 36, rf + 2); g.lineTo(cx + 34, rf + 1); }
    g.stroke();
    g.fillStyle = 'rgba(255,60,40,0.85)'; g.fillRect(cx - L, -38, 4, 8);
  }
  var crossing = Arena('crossing', 'Meridian Crossing', 'street', {
    vig: 0.42, flashRGB: '255,226,190',
    sky: skyFn([0, '#0a0f2e', 0.3, '#242860', 0.52, '#74468a', 0.7, '#de6658', 0.84, '#ffa458', 1, '#ffe0a4'], 760, 60,
      [0, '#ffe0a4', 0.5, '#f0a070', 1, '#7a3a5a'], '255,222,168', 140, 0.95, 0.85),
    layers: [
      sunLayer({ y: -150, r: 58, core: '#fff0c8', edge: '#ffc070', halo: '255,214,150' }),
      { f: 0.06, ds: 0.8, res: 0.75, paint: function (g, x0, x1) { // far skyline with sun corridor
        for (var j = flr(x0 / 64) - 1; j < x1 / 64 + 1; j++) {
          var bx = j * 64 + hs(j, 200) * 26, bw = 44 + hs(j, 201) * 56, cxb = bx + bw / 2;
          if (abs(cxb) < 120) continue;
          var bh = (240 + hs(j, 202) * 640) * smooth(110, 420, abs(cxb));
          if (bh < 40) continue;
          g.fillStyle = hs(j, 203) > 0.5 ? '#5c3f78' : '#4e3670'; g.fillRect(bx, -bh, bw, bh + 10);
          if (hs(j, 204) > 0.6) { g.fillRect(bx + bw * 0.3, -bh - 26, bw * 0.4, 26); g.fillRect(bx + bw * 0.48, -bh - 70, 2, 46); }
          g.fillStyle = 'rgba(255,200,150,0.55)'; g.fillRect(cxb < 0 ? bx + bw - 1.5 : bx, -bh, 1.5, bh);
          for (var wy = -bh + 12; wy < -10; wy += 16) for (var wx = bx + 5; wx < bx + bw - 6; wx += 9) if (hs(wx * 1.7 + wy * 3.1, 205) > 0.86) { g.fillStyle = 'rgba(255,214,140,0.6)'; g.fillRect(wx, wy, 4, 7); }
        }
        g.fillStyle = grad(g, 0, -200, 0, 10, [0, 'rgba(255,190,150,0)', 1, 'rgba(255,186,140,0.75)']); g.fillRect(x0, -200, x1 - x0, 210);
      } },
      { f: 0.11, ds: 0.84, paint: function (g, x0, x1) { // elevated rail viaduct crossing above the sun
        var col = '#3a2a52';
        g.fillStyle = col; g.fillRect(x0, -232, x1 - x0, 12);
        g.fillStyle = 'rgba(255,200,150,0.7)'; g.fillRect(x0, -232, x1 - x0, 1.3);
        g.strokeStyle = col; g.lineWidth = 1.4; g.beginPath();
        for (var x = flr(x0 / 24) * 24; x < x1; x += 24) { g.moveTo(x, -220); g.lineTo(x + 12, -210); g.lineTo(x + 24, -220); }
        g.moveTo(x0, -210); g.lineTo(x1, -210); g.stroke();
        for (x = flr(x0 / 170) * 170; x < x1; x += 170) { if (abs(x) < 90) continue; g.fillStyle = col; g.fillRect(x - 5, -210, 10, 220); g.fillRect(x - 12, -214, 24, 6); }
        g.strokeStyle = 'rgba(58,42,82,0.8)'; g.lineWidth = 0.8; g.beginPath(); for (x = flr(x0 / 40) * 40; x < x1; x += 40) { g.moveTo(x, -232); g.lineTo(x, -252); } g.moveTo(x0, -250); g.lineTo(x1, -250); g.stroke();
      } },
      { dyn: function (c, P) { // a commuter train crossing the viaduct + far traffic on the receding street
        var k = P.k * 0.84, per = 22, ph = mod(P.t + 6, per), i;
        if (ph < 10) {
          var head = -1300 + ph * 260;
          c.fillStyle = '#2a1c3e';
          for (i = 0; i < 6; i++) {
            var cx = head - i * 96, x = P.X(cx, 0.11, 0.84), y = P.Y(-234, 0.84);
            if (x < -120 || x - 90 * k > P.W + 20) continue;
            c.fillRect(x - 90 * k, y - 22 * k, 88 * k, 20 * k);
            c.fillStyle = 'rgba(255,230,170,0.85)'; for (var w = 0; w < 6; w++) c.fillRect(x - 84 * k + w * 14 * k, y - 18 * k, 9 * k, 6 * k);
            c.fillStyle = '#2a1c3e';
          }
          glow(c, P.X(head + 4, 0.11, 0.84), P.Y(-244, 0.84), 34 * k, 10 * k, '255,250,220', 0.8, true);
        }
        var kk = P.k * 0.88;
        for (i = 0; i < 6; i++) {
          var u = mod(P.t * 0.05 + i / 6, 1), toward = i % 2 === 0, uu = toward ? u : 1 - u;
          var wy = -122 + uu * uu * 112, wx = (toward ? -1 : 1) * (5 + uu * uu * 70), sz = (0.8 + uu * 3) * kk;
          var x2 = P.X(wx, 0.2, 0.88), y2 = P.Y(wy, 0.88);
          c.fillStyle = toward ? 'rgba(255,248,220,0.95)' : 'rgba(255,60,50,0.95)';
          c.fillRect(x2 - sz * 2.2, y2 - sz, sz * 1.2, sz); c.fillRect(x2 + sz, y2 - sz, sz * 1.2, sz);
          if (toward) glow(c, x2, y2, sz * 9, sz * 3, '255,240,200', 0.35, true);
        }
      } },
      { f: 0.2, ds: 0.88, paint: function (g, x0, x1, y0) { // mid buildings + receding cross-street
        // the cross street heading to the sun
        g.fillStyle = grad(g, 0, -120, 0, 0, [0, '#c07a7a', 1, '#3a2840']);
        g.beginPath(); g.moveTo(-14, -122); g.lineTo(14, -122); g.lineTo(260, 0); g.lineTo(-260, 0); g.closePath(); g.fill();
        g.strokeStyle = 'rgba(255,220,150,0.7)'; g.lineWidth = 2; g.setLineDash([10, 12]); g.beginPath(); g.moveTo(0, -120); g.lineTo(0, 0); g.stroke(); g.setLineDash([]);
        for (var tl = 0; tl < 8; tl++) { var u = hs(tl, 210), yy = -122 + u * 110, wx = (hs(tl, 211) > 0.5 ? 1 : -1) * (6 + 120 * u * u) * 0.7; g.fillStyle = tl % 2 ? 'rgba(255,60,40,0.9)' : 'rgba(255,240,200,0.9)'; g.fillRect(wx - 3 * (0.3 + u), yy, 2 * (0.3 + u), 1.5 + u); g.fillRect(wx + 1 * (0.3 + u), yy, 2 * (0.3 + u), 1.5 + u); }
        for (var s = -1; s <= 1; s += 2) {
          var x = s * 170;
          for (var b = 0; b < 8; b++) {
            var bw = 120 + hs(b * s, 212) * 110, bh = 280 + hs(b * s, 213) * 520, bx = s < 0 ? x - bw : x;
            g.fillStyle = b % 2 ? '#2a2044' : '#231a3c'; g.fillRect(bx, -bh, bw, bh + 4);
            g.fillStyle = 'rgba(0,0,0,0.25)'; for (var ly = -bh + 30; ly < 0; ly += 60) g.fillRect(bx, ly, bw, 3);
            if (hs(b, 214 + s) > 0.5) { g.fillStyle = '#231a3c'; g.fillRect(bx + 20, -bh - 30, 34, 24); g.fillRect(bx + 22, -bh - 6, 3, 6); g.fillRect(bx + 49, -bh - 6, 3, 6); g.beginPath(); g.moveTo(bx + 18, -bh - 30); g.lineTo(bx + 37, -bh - 44); g.lineTo(bx + 56, -bh - 30); g.fill(); }
            for (var wy = -bh + 16; wy < -24; wy += 26) for (var wx = bx + 10; wx < bx + bw - 14; wx += 20) {
              var hh = hs(wx * 0.37 + wy * 1.3, 215 + s);
              g.fillStyle = hh > 0.72 ? (hh > 0.93 ? 'rgba(170,210,255,0.7)' : 'rgba(255,200,120,0.75)') : 'rgba(10,6,20,0.55)'; g.fillRect(wx, wy, 11, 15);
            }
            if (b === 0) { g.fillStyle = 'rgba(255,170,110,0.85)'; g.fillRect(s < 0 ? bx + bw - 2 : bx, -bh, 2, bh); }
            x += s * bw;
            if ((s < 0 && x < x0) || (s > 0 && x > x1)) break;
          }
        }
      } },
      { dyn: function (c, P) { glow(c, P.X(0, 0.1), P.Y(-60, 0.9), P.W * 0.5, 90 * P.k, '255,200,150', 0.35, true); } },
      { f: 0.5, ds: 1, paint: function (g, x0, x1, y0) { // corner buildings with shopfronts
        var names = ['PELLA CAFE', 'NORI & CO', 'OMNI BOOKS', 'BAKERY 9', 'LUMA', 'TEN TAILORS'];
        for (var s = -1; s <= 1; s += 2) {
          var inner = s * 250, outer = s < 0 ? x0 : x1, lo = mn(inner, outer), hi = mx(inner, outer);
          g.fillStyle = '#1a1226'; g.fillRect(lo, y0, hi - lo, -y0);
          g.fillStyle = 'rgba(0,0,0,0.22)'; for (var by = -180; by > y0; by -= 9) g.fillRect(lo, by, hi - lo, 1);
          // upper windows
          for (var wy = -230; wy > y0 + 40; wy -= 110) for (var wx = inner + s * 40; s < 0 ? wx > outer : wx < outer; wx += s * 90) {
            var hh = hs(wx + wy * 7, 220); g.fillStyle = hh > 0.6 ? 'rgba(255,190,110,0.8)' : '#0c0814'; g.fillRect(wx - 22, wy - 60, 44, 66);
            if (hh > 0.6) { g.fillStyle = 'rgba(0,0,0,0.4)'; g.fillRect(wx - 1.5, wy - 60, 3, 66); }
            g.fillStyle = '#100a18'; g.fillRect(wx - 26, wy + 6, 52, 5);
          }
          // shopfronts
          var shop = 0;
          for (var sx = inner + s * 14; s < 0 ? sx > outer : sx < outer; sx += s * 190, shop++) {
            var a = s < 0 ? sx - 176 : sx, nm = names[(shop + (s > 0 ? 3 : 0)) % names.length];
            g.fillStyle = grad(g, 0, -150, 0, -24, [0, '#ffe4b0', 1, '#ffb066']); g.fillRect(a + 8, -146, 160, 118);
            g.fillStyle = 'rgba(60,30,20,0.6)'; for (var sh = 0; sh < 3; sh++) g.fillRect(a + 8, -110 + sh * 32, 160, 3);
            g.fillStyle = 'rgba(40,20,20,0.45)'; for (var it = 0; it < 6; it++) if (hs(it + shop * 9, 221 + s) > 0.4) g.fillRect(a + 16 + it * 25, -128 + (it % 3) * 32 - 10, 14, 18);
            g.fillStyle = '#120a18'; g.fillRect(a + 84, -146, 4, 118);
            g.fillStyle = '#0d0812'; g.fillRect(a, -184, 176, 32);
            g.fillStyle = 'rgba(255,226,180,0.92)'; g.font = '700 15px Helvetica, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(nm, a + 88, -168);
            g.fillStyle = shop % 2 ? '#3a1420' : '#142a30'; g.beginPath(); g.moveTo(a + 2, -150); g.lineTo(a + 174, -150); g.lineTo(a + 182, -126); g.lineTo(a - 6, -126); g.closePath(); g.fill();
          }
          g.fillStyle = 'rgba(255,170,110,0.9)'; g.fillRect(inner - (s < 0 ? 2 : 0), y0, 2, -y0 - 20);
        }
        g.fillStyle = '#3a2a3e'; g.fillRect(x0, -26, x1 - x0, 26); g.fillStyle = 'rgba(255,214,170,0.6)'; g.fillRect(x0, -26, x1 - x0, 1.5);
        g.fillStyle = '#20162a'; g.fillRect(x0, -8, x1 - x0, 8);
      } },
      { f: 0.6, ds: 1, paint: function (g) { // street lamps (poles)
        [-440, 460].forEach(function (lx) {
          var s = lx < 0 ? 1 : -1;
          g.fillStyle = '#0d0812'; g.fillRect(lx - 4, -360, 8, 360); g.fillRect(lx - 9, -24, 18, 24);
          g.strokeStyle = '#0d0812'; g.lineWidth = 6; g.beginPath(); g.moveTo(lx, -356); g.quadraticCurveTo(lx, -380, lx + s * 40, -378); g.stroke();
          g.fillStyle = '#0d0812'; g.beginPath(); g.moveTo(lx + s * 24, -384); g.lineTo(lx + s * 64, -384); g.lineTo(lx + s * 58, -370); g.lineTo(lx + s * 30, -370); g.closePath(); g.fill();
          g.fillStyle = 'rgba(255,190,130,0.6)'; g.fillRect(lx + (s < 0 ? 3 : -4), -356, 1.4, 330);
        });
      } },
      { dyn: function (c, P) {
        for (var i = 0; i < 2; i++) {
          var lx = i ? 460 : -440, s = i ? -1 : 1, on = i ? flick(P.t, 230, 3) : 1;
          var x = P.X(lx + s * 44, 0.6), y = P.Y(-370);
          glow(c, x, y + 4 * P.k, 60 * P.k, 46 * P.k, '255,200,120', 0.8 * on, true);
          cone(c, x, y, 0, 370 * P.k, 300 * P.k, '255,200,130', 0.18 * on);
          c.fillStyle = 'rgba(255,236,190,' + (0.3 + 0.7 * on) + ')'; c.fillRect(x - 13 * P.k, y - 1, 26 * P.k, 3 * P.k);
        }
      } },
      { f: 0.7, ds: 1, paint: function (g) { // parked cars
        var rim = 'rgba(255,190,140,0.8)', glass = 'rgba(255,170,130,0.32)';
        car(g, -560, 0, '#0c0812', glass, rim); car(g, -340, 1, '#100a16', glass, rim);
        car(g, 360, 0, '#0e0814', glass, rim); car(g, 580, 0, '#0c0812', glass, rim);
      } },
      { f: 0.76, ds: 1, y0: -460, y1: 4, paint: function (g, x0, x1) { // traffic light poles, street signs, overhead tram wires
        // tram catenary: messenger + contact wire with droppers, span wires to the poles
        g.strokeStyle = '#0a0610'; g.lineWidth = 1.6; g.beginPath();
        for (var x = flr(x0 / 240) * 240; x < x1; x += 240) { g.moveTo(x, -392); g.quadraticCurveTo(x + 120, -372, x + 240, -392); }
        g.moveTo(x0, -360); g.lineTo(x1, -360); g.stroke();
        g.lineWidth = 0.9; g.beginPath(); for (x = flr(x0 / 40) * 40; x < x1; x += 40) { var m = mod(x, 240) / 240; g.moveTo(x, -392 + 20 * 4 * m * (1 - m) * 0.5); g.lineTo(x, -360); } g.stroke();
        g.strokeStyle = 'rgba(255,200,150,0.45)'; g.lineWidth = 0.8; g.beginPath(); g.moveTo(x0, -361); g.lineTo(x1, -361); g.stroke();
        cable(g, -262, -330, -700, -350, 6, '#0a0610', 1.3); cable(g, 270, -330, 700, -350, 6, '#0a0610', 1.3);
        cable(g, -262, -330, 270, -330, 14, 'rgba(10,6,16,0.8)', 1.1);
        [-262, 270].forEach(function (px) {
          g.fillStyle = '#0a0610'; g.fillRect(px - 4, -340, 8, 340); g.fillRect(px - 8, -14, 16, 14);
          g.fillRect(px - 15, -318, 30, 86); g.fillRect(px - 12, -192, 24, 40);
          g.fillStyle = 'rgba(255,190,140,0.7)'; g.fillRect(px + (px < 0 ? 4 : -5), -230, 1.4, 216);
          g.fillStyle = '#1e1420'; for (var l = 0; l < 3; l++) { g.beginPath(); g.arc(px, -304 + l * 26, 9, 0, TAU); g.fill(); }
          // street-name blade pointing away from the fight
          var sd = px < 0 ? -1 : 1, nm = px < 0 ? 'MERIDIAN AV' : 'OLD MINT ST';
          g.fillStyle = '#0e3a2a'; g.fillRect(sd < 0 ? px - 104 : px + 4, -346, 100, 18);
          g.strokeStyle = 'rgba(230,240,230,0.7)'; g.lineWidth = 1; g.strokeRect((sd < 0 ? px - 104 : px + 4) + 2, -344, 96, 14);
          g.fillStyle = 'rgba(235,245,235,0.95)'; g.font = '700 10px Helvetica, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(nm, sd < 0 ? px - 54 : px + 54, -336.5);
          g.fillStyle = '#0a0610'; g.fillRect(px - 10, -94, 20, 30); g.fillStyle = 'rgba(255,200,150,0.35)'; g.fillRect(px - 6, -90, 12, 1.5); // push-button box
        });
      } },
      { dyn: function (c, P) { // signals cycling
        var k = P.k, cyc = mod(P.t, 14), cols = ['255,50,40', '255,190,40', '60,255,140'];
        for (var i = 0; i < 2; i++) {
          var ph = mod(cyc + i * 7, 14), st = ph < 6 ? 2 : ph < 7.5 ? 1 : 0, px = P.X(i ? 270 : -262, 0.76);
          var y = P.Y(-304 + st * 26);
          glow(c, px, y, 26 * k, 26 * k, cols[st], 0.8, true);
          c.fillStyle = 'rgb(' + cols[st] + ')'; c.beginPath(); c.arc(px, y, 7.5 * k, 0, TAU); c.fill();
          var walk = st === 0, blink = walk || (st === 1 && sin(P.t * 12) > 0);
          var pcol = walk ? '220,255,240' : '255,120,60';
          if (blink || !walk) { c.fillStyle = 'rgba(' + pcol + ',0.95)'; c.fillRect(px - 6 * k, P.Y(-182), 12 * k, 18 * k); glow(c, px, P.Y(-172), 20 * k, 20 * k, pcol, 0.4, true); }
        }
      } },
      { f: 0.84, ds: 1, paint: function (g) { // kerbside props: hydrant, bollards, news boxes, bin, bus-stop post
        var col = '#0b0710', rim = 'rgba(255,190,140,0.75)';
        var hx = -330; g.fillStyle = col; g.fillRect(hx - 9, -34, 18, 32); g.beginPath(); g.arc(hx, -34, 10, PI, 0); g.fill(); g.fillRect(hx - 15, -26, 30, 7); g.fillRect(hx - 12, -4, 24, 4); g.fillRect(hx - 2, -48, 4, 6);
        g.fillStyle = rim; g.fillRect(hx + 8, -34, 1.2, 30);
        for (var b = 0; b < 4; b++) { var bx = 300 + b * 46; g.fillStyle = col; g.fillRect(bx - 5, -30, 10, 30); g.beginPath(); g.arc(bx, -30, 5, PI, 0); g.fill(); g.fillStyle = 'rgba(255,200,80,0.6)'; g.fillRect(bx - 5, -24, 10, 2.5); }
        [[-420, '#1a2a4a'], [-388, '#4a1a1a']].forEach(function (nb) { g.fillStyle = nb[1]; g.fillRect(nb[0] - 14, -54, 28, 40); g.fillStyle = col; g.fillRect(nb[0] - 12, -14, 4, 14); g.fillRect(nb[0] + 8, -14, 4, 14); g.fillStyle = 'rgba(255,230,190,0.5)'; g.fillRect(nb[0] - 10, -48, 20, 12); g.fillStyle = rim; g.fillRect(nb[0] - 14, -54, 28, 1.2); });
        g.fillStyle = col; g.beginPath(); g.moveTo(-488, -46); g.lineTo(-456, -46); g.lineTo(-460, 0); g.lineTo(-484, 0); g.closePath(); g.fill(); g.fillRect(-492, -50, 40, 5);
        g.fillStyle = col; g.fillRect(498, -250, 5, 250); g.fillStyle = '#1a3a5a'; g.fillRect(482, -296, 38, 48); g.fillStyle = 'rgba(235,245,255,0.95)'; g.font = '700 11px Helvetica, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('LINE', 501, -282); g.font = '900 16px Helvetica, Arial, sans-serif'; g.fillText('7', 501, -264);
      } },
      { dyn: function (c, P) { // haze behind the fight + manhole steam
        glow(c, P.X(0, 0.1), P.Y(-50), P.W * 0.5, 80 * P.k, '255,196,150', 0.4, true);
        var k = P.k;
        for (var i = 0; i < 6; i++) { var a = mod(P.t * 0.22 + i / 6, 1); glow(c, P.FX(-170 + a * 40 + sin(P.t + i) * 8, 34), P.FY(34) - a * 200 * k, (20 + a * 60) * k, (14 + a * 40) * k, '235,215,205', sin(a * PI) * 0.22); }
      } },
      { f: 1, ds: 1, y0: -4, paint: function (g, x0, x1, y0, y1) { // asphalt
        g.fillStyle = grad(g, 0, 0, 0, 360, [0, '#5a3c48', 0.08, '#3a2834', 0.45, '#1c1420', 1, '#0a070c']); g.fillRect(x0, 0, x1 - x0, y1);
        for (var j = flr(x0 / 6); j < x1 / 6; j++) { var hh = hs(j, 260); g.fillStyle = hh > 0.5 ? 'rgba(255,220,200,0.05)' : 'rgba(0,0,0,0.12)'; g.fillRect(j * 6, 4 + hs(j, 261) * mn(y1, 600), 3, 1.5); }
        g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(-520, 70, 300, 46); g.fillRect(260, 100, 220, 60);
        g.strokeStyle = 'rgba(0,0,0,0.3)'; g.lineWidth = 5; g.beginPath(); g.moveTo(x0, 130); g.quadraticCurveTo(0, 118, x1, 140); g.moveTo(x0, 150); g.quadraticCurveTo(0, 140, x1, 160); g.stroke();
        puddles(g, x0, x1, y1, 950, 'rgba(255,214,180,0.35)', 'rgba(20,12,26,0.6)', 7);
        g.fillStyle = '#120c16'; g.beginPath(); ellipse(g, -170, 34, 42, 6); g.fill(); g.strokeStyle = 'rgba(255,210,170,0.35)'; g.lineWidth = 1.2; g.beginPath(); g.ellipse(-170, 34, 42, 6, 0, 0, TAU); g.ellipse(-170, 34, 30, 4, 0, 0, TAU); g.stroke();
        scuffs(g, 30, 960, 'rgba(0,0,0,0.28)', 380);
        g.fillStyle = 'rgba(255,214,170,0.85)'; g.fillRect(x0, -1, x1 - x0, 1.8);
      } },
      { dyn: function (c, P) { // zebra crossing, lane lines, sun glare on asphalt
        var k = P.k, i, d0 = 10, d1 = 64, half = P.W / 2 / k + 80;
        c.beginPath();
        for (var x = flr((P.cx - half) / 64) * 64; x < P.cx + half; x += 64) {
          c.moveTo(P.FX(x, d0), P.FY(d0)); c.lineTo(P.FX(x + 34, d0), P.FY(d0)); c.lineTo(P.FX(x + 34, d1), P.FY(d1)); c.lineTo(P.FX(x, d1), P.FY(d1)); c.closePath();
        }
        c.fillStyle = 'rgba(240,226,214,0.42)'; c.fill();
        var dl = 90; c.fillStyle = 'rgba(240,226,214,0.4)'; c.fillRect(0, P.FY(dl), P.W, 3 * k);
        var dm = 200; c.beginPath();
        for (x = flr((P.cx - half * 1.6) / 120) * 120; x < P.cx + half * 1.6; x += 120) { c.moveTo(P.FX(x, dm), P.FY(dm)); c.lineTo(P.FX(x + 60, dm), P.FY(dm)); c.lineTo(P.FX(x + 60, dm + 6), P.FY(dm + 6)); c.lineTo(P.FX(x, dm + 6), P.FY(dm + 6)); c.closePath(); }
        c.fillStyle = 'rgba(255,200,80,0.45)'; c.fill();
        glow(c, P.X(0, 0.05), P.fy + (P.H - P.fy) * 0.3, 140 * k, (P.H - P.fy) * 0.45, '255,190,130', 0.3, true);
        glow(c, P.X(0, 0.05), P.fy + 6 * k, P.W * 0.5, 30 * k, '255,220,170', 0.45, true);
        for (i = 0; i < 2; i++) glow(c, P.X(i ? 504 : -396, 0.6), P.fy + 18 * k, 130 * k, 22 * k, '255,190,120', 0.3, true);
        var cyc = mod(P.t, 14), cols = ['255,50,40', '255,190,40', '60,255,140'];
        for (i = 0; i < 2; i++) { var ph = mod(cyc + i * 7, 14), st = ph < 6 ? 2 : ph < 7.5 ? 1 : 0; glow(c, P.FX(i ? 270 : -262, 24), P.FY(24) + 30 * k, 14 * k, 50 * k, cols[st], 0.3, true); }
        pool(c, P, '255,214,170', 0.25);
      } }
    ]
  });

  /* =====================================================================
     5. THE CROOKED PINT - pub interior
     ===================================================================== */
  function bottle(g, x, by, type, h, w, col) {
    g.fillStyle = col; g.beginPath();
    if (type === 0) { g.moveTo(x - w / 2, by); g.lineTo(x - w / 2, by - h * 0.62); g.quadraticCurveTo(x - w / 2, by - h * 0.76, x - w * 0.18, by - h * 0.8); g.lineTo(x - w * 0.16, by - h); g.lineTo(x + w * 0.16, by - h); g.lineTo(x + w * 0.18, by - h * 0.8); g.quadraticCurveTo(x + w / 2, by - h * 0.76, x + w / 2, by - h * 0.62); g.lineTo(x + w / 2, by); }
    else if (type === 1) { g.moveTo(x - w / 2, by); g.lineTo(x - w / 2, by - h * 0.72); g.lineTo(x - w * 0.2, by - h * 0.78); g.lineTo(x - w * 0.2, by - h); g.lineTo(x + w * 0.2, by - h); g.lineTo(x + w * 0.2, by - h * 0.78); g.lineTo(x + w / 2, by - h * 0.72); g.lineTo(x + w / 2, by); }
    else if (type === 2) { g.moveTo(x - w / 2, by); g.quadraticCurveTo(x - w * 0.7, by - h * 0.5, x - w * 0.15, by - h * 0.72); g.lineTo(x - w * 0.12, by - h); g.lineTo(x + w * 0.12, by - h); g.lineTo(x + w * 0.15, by - h * 0.72); g.quadraticCurveTo(x + w * 0.7, by - h * 0.5, x + w / 2, by); }
    else { g.moveTo(x - w / 2, by); g.lineTo(x - w / 2, by - h * 0.55); g.lineTo(x - w * 0.3, by - h * 0.62); g.lineTo(x - w * 0.15, by - h * 0.9); g.lineTo(x - w * 0.15, by - h); g.lineTo(x + w * 0.15, by - h); g.lineTo(x + w * 0.15, by - h * 0.9); g.lineTo(x + w * 0.3, by - h * 0.62); g.lineTo(x + w / 2, by - h * 0.55); g.lineTo(x + w / 2, by); }
    g.closePath(); g.fill();
  }
  function frame(g, x, y, w, h, inner, art) {
    g.fillStyle = '#120804'; g.fillRect(x - w / 2 - 6, y - h / 2 - 6, w + 12, h + 12);
    g.strokeStyle = 'rgba(220,160,80,0.55)'; g.lineWidth = 1.2; g.strokeRect(x - w / 2 - 5, y - h / 2 - 5, w + 10, h + 10);
    g.fillStyle = inner; g.fillRect(x - w / 2, y - h / 2, w, h);
    g.fillStyle = 'rgba(40,20,10,0.75)'; art(g, x, y, w, h);
  }
  var pub = Arena('pub', 'The Crooked Pint', 'pub', {
    vig: 0.5, flashRGB: '255,220,170',
    sky: function (g, W, H, fy, k) {
      g.fillStyle = grad(g, 0, fy - 700 * k, 0, fy, [0, '#0a0503', 0.5, '#1c0e07', 1, '#2e180c']); g.fillRect(-W, -H, W * 3, H * 3);
      g.fillStyle = rgrad(g, W / 2, fy - 200 * k, 0, mx(W, H) * 0.7, [0, 'rgba(255,190,100,0.7)', 0.25, 'rgba(230,130,60,0.3)', 1, 'rgba(200,90,40,0)']); g.fillRect(-W, -H, W * 3, H * 3);
    },
    layers: [
      { f: 0.45, ds: 0.78, paint: function (g, x0, x1, y0) { // back wall, back-bar, decor, ceiling
        // panelling
        g.fillStyle = grad(g, 0, -560, 0, 0, [0, '#1e0f07', 0.6, '#2e1a0e', 1, '#22120a']); g.fillRect(x0, y0, x1 - x0, -y0 + 10);
        g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 1.5; g.beginPath();
        for (var x = flr(x0 / 28) * 28; x < x1; x += 28) { g.moveTo(x, -560); g.lineTo(x, -130); } g.stroke();
        g.strokeStyle = 'rgba(255,190,120,0.05)'; g.beginPath(); for (x = flr(x0 / 28) * 28 + 2; x < x1; x += 28) { g.moveTo(x, -560); g.lineTo(x, -130); } g.stroke();
        g.fillStyle = '#160a05'; g.fillRect(x0, -136, x1 - x0, 12); g.fillRect(x0, -440, x1 - x0, 8);
        g.fillStyle = 'rgba(255,190,120,0.25)'; g.fillRect(x0, -136, x1 - x0, 1.5);
        for (x = flr(x0 / 110) * 110; x < x1; x += 110) { g.strokeStyle = 'rgba(0,0,0,0.4)'; g.lineWidth = 3; g.strokeRect(x + 10, -116, 90, 100); g.strokeStyle = 'rgba(255,190,120,0.08)'; g.lineWidth = 1; g.strokeRect(x + 13, -113, 84, 94); }
        // ceiling + beams
        g.fillStyle = '#0a0503'; g.fillRect(x0, y0, x1 - x0, -560 - y0);
        g.fillStyle = '#1a0d06'; g.fillRect(x0, -600, x1 - x0, 44); g.fillStyle = 'rgba(255,170,90,0.2)'; g.fillRect(x0, -558, x1 - x0, 2);
        g.strokeStyle = '#2a2410'; g.lineWidth = 2; g.beginPath(); // hops garland swagged along the beam
        for (var hx2 = flr(x0 / 120) * 120; hx2 < x1; hx2 += 120) { g.moveTo(hx2, -556); g.quadraticCurveTo(hx2 + 60, -530, hx2 + 120, -556); } g.stroke();
        for (hx2 = flr(x0 / 15) * 15; hx2 < x1; hx2 += 15) { var hm = mod(hx2, 120) / 120, hy2 = -556 + 13 * 4 * hm * (1 - hm) * 0.98; g.fillStyle = hs(hx2, 340) > 0.5 ? '#4a4a1c' : '#3a3a16'; g.beginPath(); ellipse(g, hx2, hy2 + 4, 5, 6.5); g.fill(); if (hs(hx2, 341) > 0.6) { g.beginPath(); ellipse(g, hx2 + 4, hy2 + 13, 3.5, 5); g.fill(); } }
        for (x = flr(x0 / 150) * 150; x < x1; x += 150) { g.fillStyle = '#140a05'; g.fillRect(x - 18, y0, 36, -600 - y0); g.fillStyle = 'rgba(255,170,90,0.12)'; g.fillRect(x + 16, y0, 2, -600 - y0); }
        // back-bar glowing shelves
        var L = -330, R = 330, T = -360, B = -96;
        g.fillStyle = rgrad(g, 0, -230, 20, 420, [0, '#ffe8b0', 0.35, '#ffbe62', 0.75, '#d67a2a', 1, '#8a4416']); g.fillRect(L, T, R - L, B - T);
        g.fillStyle = 'rgba(255,255,255,0.06)'; for (var m = 0; m < 6; m++) { g.beginPath(); g.moveTo(L + 40 + m * 110, T); g.lineTo(L + 90 + m * 110, T); g.lineTo(L + 10 + m * 110, B); g.lineTo(L - 40 + m * 110, B); g.closePath(); g.fill(); }
        var shelves = [-150, -222, -294];
        for (var si = 0; si < shelves.length; si++) {
          var sy = shelves[si], bx = L + 14;
          while (bx < R - 20) {
            var hh = hs(bx * 1.3 + si * 100, 300), type = flr(hh * 4), h = 40 + hs(bx, 301 + si) * 22, w = type === 2 ? 18 : 13 + hs(bx, 302) * 6;
            var tint = hs(bx + si * 7, 303), col = tint > 0.78 ? 'rgba(120,70,10,0.72)' : tint > 0.62 ? 'rgba(30,80,30,0.72)' : tint > 0.5 ? 'rgba(130,30,20,0.72)' : '#2a1206';
            bottle(g, bx + w / 2, sy, type, h, w, col);
            if (tint > 0.5) { g.fillStyle = 'rgba(255,240,200,0.5)'; g.fillRect(bx + w * 0.2, sy - h * 0.55, 1.5, h * 0.45); }
            bx += w + 3 + hs(bx, 304) * 6;
          }
          g.fillStyle = '#1a0b05'; g.fillRect(L, sy, R - L, 7); g.fillStyle = 'rgba(255,220,150,0.6)'; g.fillRect(L, sy, R - L, 1.3);
        }
        // carved frame + crooked sign
        g.fillStyle = '#1b0c05';
        for (var px = -1; px <= 1; px++) { var cx2 = px * 170; if (px === 0) continue; g.fillRect(cx2 - 9, T, 18, B - T); }
        g.fillRect(L - 28, T, 30, B - T + 10); g.fillRect(R - 2, T, 30, B - T + 10);
        g.fillRect(L - 40, T - 30, R - L + 80, 32); g.fillRect(L - 50, T - 40, R - L + 100, 12);
        g.fillStyle = 'rgba(255,200,120,0.35)'; g.fillRect(L - 50, T - 28, R - L + 100, 1.4); g.fillRect(L + 1, T, 1.2, B - T); g.fillRect(R - 2, T, 1.2, B - T);
        g.save(); g.translate(0, T - 74); g.rotate(-0.035);
        g.fillStyle = '#140802'; g.fillRect(-170, -26, 340, 52); g.strokeStyle = 'rgba(232,184,96,0.8)'; g.lineWidth = 2; g.strokeRect(-164, -20, 328, 40);
        g.fillStyle = '#e8b860'; g.font = 'italic 700 26px Georgia, "Times New Roman", serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('The Crooked Pint', 0, 1);
        g.restore();
        g.strokeStyle = '#140802'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(-120, T - 100); g.lineTo(-90, T - 128); g.moveTo(120, T - 92); g.lineTo(90, T - 128); g.stroke();
        // dartboard + chalkboard (left)
        var dx = -470, dy = -270;
        g.fillStyle = '#0e0703'; g.beginPath(); g.arc(dx, dy, 46, 0, TAU); g.fill();
        for (var sg = 0; sg < 20; sg++) { g.fillStyle = sg % 2 ? '#a89670' : '#1a100a'; g.beginPath(); g.moveTo(dx, dy); g.arc(dx, dy, 36, sg * TAU / 20 - PI / 20, (sg + 1) * TAU / 20 - PI / 20); g.closePath(); g.fill(); }
        g.strokeStyle = '#6a1a12'; g.lineWidth = 3.5; g.beginPath(); g.arc(dx, dy, 34, 0, TAU); g.stroke(); g.strokeStyle = '#1a4a24'; g.beginPath(); g.arc(dx, dy, 21, 0, TAU); g.stroke();
        g.fillStyle = '#6a1a12'; g.beginPath(); g.arc(dx, dy, 4, 0, TAU); g.fill();
        g.strokeStyle = '#120804'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(dx + 8, dy - 6); g.lineTo(dx + 24, dy - 20); g.moveTo(dx - 12, dy + 4); g.lineTo(dx - 26, dy - 8); g.stroke();
        g.fillStyle = '#121a12'; g.fillRect(dx - 40, dy + 66, 80, 70); g.strokeStyle = '#2a1408'; g.lineWidth = 4; g.strokeRect(dx - 40, dy + 66, 80, 70);
        g.strokeStyle = 'rgba(230,230,210,0.45)'; g.lineWidth = 1.3; g.beginPath(); g.moveTo(dx, dy + 72); g.lineTo(dx, dy + 130);
        for (var cl = 0; cl < 4; cl++) { g.moveTo(dx - 32, dy + 82 + cl * 12); g.lineTo(dx - 12, dy + 80 + cl * 12); g.moveTo(dx + 10, dy + 82 + cl * 12); g.lineTo(dx + 22 + hs(cl, 305) * 10, dy + 82 + cl * 12); } g.stroke();
        frame(g, -470, -420, 70, 46, '#5a3a20', function (g2, x2, y2) { g2.beginPath(); g2.ellipse(x2, y2 + 6, 22, 9, 0, 0, TAU); g2.fill(); g2.beginPath(); g2.arc(x2 + 14, y2 - 6, 6, 0, TAU); g2.fill(); });
        frame(g, 470, -260, 70, 92, '#6a4626', function (g2, x2, y2) { g2.beginPath(); g2.moveTo(x2 - 24, y2 + 26); g2.lineTo(x2 + 24, y2 + 26); g2.lineTo(x2 + 18, y2 + 36); g2.lineTo(x2 - 18, y2 + 36); g2.fill(); g2.fillRect(x2 - 1, y2 - 34, 2, 60); g2.beginPath(); g2.moveTo(x2 + 2, y2 - 30); g2.lineTo(x2 + 22, y2 + 20); g2.lineTo(x2 + 2, y2 + 20); g2.fill(); });
        frame(g, 470, -410, 96, 60, '#4a3a2a', function (g2, x2, y2) { g2.beginPath(); g2.moveTo(x2 - 48, y2 + 30); g2.lineTo(x2 - 20, y2 - 4); g2.lineTo(x2, y2 + 10); g2.lineTo(x2 + 24, y2 - 14); g2.lineTo(x2 + 48, y2 + 30); g2.fill(); });
        frame(g, -600, -360, 54, 70, '#5a3a20', function (g2, x2, y2) { g2.beginPath(); g2.arc(x2, y2 - 8, 11, 0, TAU); g2.fill(); g2.fillRect(x2 - 18, y2 + 6, 36, 30); });
        // wall sconces
        [[-390, -330], [390, -340], [-600, -240], [600, -250]].forEach(function (sc) {
          g.fillStyle = rgrad(g, sc[0], sc[1], 0, 70, [0, 'rgba(255,200,120,0.55)', 1, 'rgba(255,160,80,0)']); g.fillRect(sc[0] - 70, sc[1] - 70, 140, 140);
          g.fillStyle = '#1a0c05'; g.fillRect(sc[0] - 3, sc[1], 6, 20); g.fillStyle = '#ffe2a8'; g.beginPath(); g.moveTo(sc[0] - 9, sc[1]); g.lineTo(sc[0] + 9, sc[1]); g.lineTo(sc[0] + 6, sc[1] - 14); g.lineTo(sc[0] - 6, sc[1] - 14); g.closePath(); g.fill();
        });
      } },
      { f: 0.6, ds: 0.88, paint: function (g, x0, x1) { // bar counter, taps, stools
        var L = -500, R = 500;
        g.fillStyle = grad(g, 0, -92, 0, 0, [0, '#5e3216', 0.5, '#3e200e', 1, '#1e0e06']); g.fillRect(L, -92, R - L, 92);
        for (var x = L + 10; x < R - 60; x += 100) { g.strokeStyle = 'rgba(0,0,0,0.4)'; g.lineWidth = 3; g.strokeRect(x, -76, 86, 56); g.strokeStyle = 'rgba(255,190,120,0.12)'; g.lineWidth = 1; g.strokeRect(x + 4, -72, 78, 48); }
        g.fillStyle = '#2a1408'; g.fillRect(L - 14, -104, R - L + 28, 14); g.fillStyle = 'rgba(255,214,150,0.85)'; g.fillRect(L - 14, -104, R - L + 28, 1.6);
        g.fillStyle = 'rgba(210,150,60,0.75)'; g.fillRect(L, -18, R - L, 3);
        // taps
        g.fillStyle = '#1a0a04'; g.fillRect(-200, -132, 120, 30);
        for (var tp = 0; tp < 5; tp++) { var tx = -190 + tp * 25; g.fillRect(tx, -170 - (tp % 2) * 6, 7, 40); g.beginPath(); g.ellipse(tx + 3.5, -172 - (tp % 2) * 6, 5, 3, 0, 0, TAU); g.fill(); }
        // glasses on the counter
        for (var gl = 0; gl < 7; gl++) { var gx = -430 + gl * 140 + hs(gl, 310) * 40; if (abs(gx) < 60) continue; g.fillStyle = 'rgba(200,120,30,0.75)'; g.fillRect(gx - 6, -128, 12, 24); g.fillStyle = 'rgba(255,240,210,0.7)'; g.fillRect(gx - 6, -128, 12, 4); }
        // stools
        // keg stack (left)
        [[-330, -22, 24], [-282, -22, 24], [-306, -64, 22]].forEach(function (kg) { g.fillStyle = '#1a0c05'; g.beginPath(); g.arc(kg[0], kg[1], kg[2], 0, TAU); g.fill(); g.strokeStyle = 'rgba(200,170,130,0.45)'; g.lineWidth = 2; g.beginPath(); g.arc(kg[0], kg[1], kg[2] - 3, 0, TAU); g.stroke(); g.fillStyle = 'rgba(220,190,140,0.5)'; g.fillRect(kg[0] - 3, kg[1] - 3, 6, 6); g.strokeStyle = 'rgba(255,200,130,0.5)'; g.lineWidth = 1.2; g.beginPath(); g.arc(kg[0], kg[1], kg[2], PI * 1.1, PI * 1.7); g.stroke(); });
        // jukebox (right): arched cabinet, glowing dome, grille (bubble lights live)
        var jx = 318;
        g.fillStyle = '#1e0c06'; g.beginPath(); g.moveTo(jx - 42, 0); g.lineTo(jx - 42, -96); g.arc(jx, -96, 42, PI, 0); g.lineTo(jx + 42, 0); g.closePath(); g.fill();
        g.fillStyle = grad(g, 0, -134, 0, -70, [0, '#ffd2a0', 0.5, '#ff8a6a', 1, '#c04a7a']); g.beginPath(); g.moveTo(jx - 30, -76); g.lineTo(jx - 30, -96); g.arc(jx, -96, 30, PI, 0); g.lineTo(jx + 30, -76); g.closePath(); g.fill();
        g.fillStyle = '#2a1208'; g.fillRect(jx - 30, -70, 60, 50);
        g.strokeStyle = 'rgba(255,200,140,0.35)'; g.lineWidth = 1; g.beginPath(); for (var jg = 0; jg < 6; jg++) { g.moveTo(jx - 26, -64 + jg * 8); g.lineTo(jx + 26, -64 + jg * 8); } g.stroke();
        g.strokeStyle = 'rgba(230,210,180,0.8)'; g.lineWidth = 2; g.beginPath(); g.moveTo(jx - 42, -96); g.arc(jx, -96, 42, PI, 0); g.stroke();
        g.fillStyle = '#120804'; g.fillRect(jx - 46, -6, 92, 6);
        // hanging glass racks either side of the sign (stemware upside down)
        [[-300, -150], [150, 300]].forEach(function (rk) {
          g.fillStyle = '#1a0b05'; g.fillRect(rk[0], -392, rk[1] - rk[0], 7);
          for (var gx2 = rk[0] + 8; gx2 < rk[1] - 4; gx2 += 13) { g.strokeStyle = 'rgba(255,230,190,0.55)'; g.lineWidth = 1; g.beginPath(); g.moveTo(gx2 - 4, -385); g.lineTo(gx2 + 4, -385); g.moveTo(gx2, -385); g.lineTo(gx2, -375); g.moveTo(gx2 - 1, -375); g.lineTo(gx2 - 5, -362); g.lineTo(gx2 + 5, -362); g.lineTo(gx2 + 1, -375); g.stroke(); }
        });
        [-500, -430, 430, 500].forEach(function (sx) { g.fillStyle = '#120804'; g.beginPath(); g.ellipse(sx, -62, 22, 6, 0, 0, TAU); g.fill(); g.fillRect(sx - 3, -62, 6, 62); g.fillRect(sx - 16, -2, 32, 3); g.strokeStyle = '#120804'; g.lineWidth = 3; g.beginPath(); g.moveTo(sx - 16, -24); g.lineTo(sx + 16, -24); g.stroke(); });
      } },
      { dyn: function (c, P) { // jukebox bubble tubes + glow
        var k = P.k * 0.88, jx = P.X(318, 0.6, 0.88), t = P.t;
        glow(c, jx, P.Y(-100, 0.88), 70 * k, 60 * k, '255,140,120', 0.3 + 0.06 * sin(t * 3), true);
        for (var s2 = -1; s2 <= 1; s2 += 2) {
          var tx = jx + s2 * 36 * k, ty0 = P.Y(-20, 0.88), ty1 = P.Y(-96, 0.88);
          c.fillStyle = 'rgba(255,' + (120 + 60 * (s2 > 0)) + ',160,0.5)'; c.fillRect(tx - 2 * k, ty1, 4 * k, ty0 - ty1);
          c.fillStyle = 'rgba(255,240,220,0.9)';
          for (var b = 0; b < 4; b++) { var u = mod(t * 0.4 + b / 4 + (s2 > 0 ? 0.12 : 0), 1); c.fillRect(tx - 1.2 * k, ty0 - (ty0 - ty1) * u, 2.4 * k, 2.4 * k); }
        }
      } },
      { dyn: function (c, P) { // pendant lamps
        var k = P.k, t = P.t, dim = (1 - P.ko * 0.45) * (P.ko > 0.1 ? 0.75 + 0.25 * flick(t, 400, 14) : 1);
        for (var i = 0; i < 3; i++) {
          var wx = (i - 1) * 270, px = P.X(wx, 0.72), top = mn(0, P.Y(-700)), ly = P.Y(-340);
          var a = sin(t * 1.15 + i * 1.7) * 0.035 + P.flash * 0.05 * sin(t * 18 + i);
          var len = ly - top, lx = px + sin(a) * len, lyy = top + cos(a) * len;
          c.strokeStyle = '#0a0402'; c.lineWidth = mx(1, 1.4 * k); c.beginPath(); c.moveTo(px, top); c.lineTo(lx, lyy); c.stroke();
          cone(c, lx, lyy + 14 * k, -a, 380 * k, 330 * k, '255,200,130', 0.2 * dim);
          c.save(); c.translate(lx, lyy); c.rotate(-a);
          c.fillStyle = '#16200f'; c.beginPath(); c.moveTo(-6 * k, 0); c.lineTo(6 * k, 0); c.lineTo(30 * k, 22 * k); c.lineTo(-30 * k, 22 * k); c.closePath(); c.fill();
          c.fillStyle = 'rgba(255,220,150,0.6)'; c.fillRect(-30 * k, 21 * k, 60 * k, 1.5 * k);
          c.fillStyle = 'rgba(255,246,220,' + dim + ')'; c.beginPath(); c.ellipse(0, 22 * k, 26 * k, 5 * k, 0, 0, TAU); c.fill();
          c.restore();
          glow(c, lx, lyy + 24 * k, 80 * k, 50 * k, '255,200,120', 0.55 * dim, true);
          glow(c, P.FX(wx * 0.9 + sin(a) * 200, 20), P.FY(20), 140 * k, 22 * k, '255,190,110', 0.3 * dim, true);
        }
      } },
      { f: 0.92, ds: 1, paint: function (g) { // tables pushed aside, chairs up
        var col = '#0c0603';
        [-600, 610].forEach(function (tx, n) {
          g.fillStyle = col; g.fillRect(tx - 70, -82, 140, 9); g.fillRect(tx - 5, -74, 10, 74); g.fillRect(tx - 32, -4, 64, 4);
          g.fillStyle = 'rgba(255,190,120,0.5)'; g.fillRect(tx - 70, -82, 140, 1.4);
          for (var ch = 0; ch < 2; ch++) { // upturned chairs
            var cx = tx + (ch ? 34 : -34) * (n ? -1 : 1);
            g.fillStyle = col; g.fillRect(cx - 22, -94, 44, 7);
            g.fillRect(cx - 20, -150, 4, 56); g.fillRect(cx + 16, -150, 4, 56);
            g.fillRect(cx - 22, -88, 4, 40); g.fillRect(cx + 18, -88, 4, 40); g.fillRect(cx - 22, -60, 44, 4);
          }
          g.fillStyle = 'rgba(200,120,40,0.8)'; g.fillRect(tx + (n ? -60 : 40), -98, 10, 16);
        });
        // fallen chair and a stool, foreground left/right
        g.fillStyle = col; g.save(); g.translate(-470, -6); g.rotate(-1.2); g.fillRect(-20, -60, 4, 60); g.fillRect(16, -60, 4, 60); g.fillRect(-20, -34, 40, 6); g.fillRect(-20, -60, 40, 4); g.restore();
      } },
      { f: 1, ds: 1, y0: -4, paint: function (g, x0, x1, y0, y1) { // plank floor
        g.fillStyle = grad(g, 0, 0, 0, 380, [0, '#7a4824', 0.07, '#5a3218', 0.4, '#2c160a', 1, '#100703']); g.fillRect(x0, 0, x1 - x0, y1);
        for (var j = flr(x0 / 12); j < x1 / 12; j++) { if (hs(j, 320) < 0.7) continue; g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(j * 12, 6 + hs(j, 321) * mn(500, y1), 8 + hs(j, 322) * 30, 1.5); }
        for (j = 0; j < 40; j++) { g.fillStyle = 'rgba(20,8,2,0.45)'; g.beginPath(); ellipse(g, x0 + (x1 - x0) * hs(j, 350), 10 + hs(j, 351) * mn(300, y1), 3, 1.4); g.fill(); }
        scuffs(g, 44, 360, 'rgba(20,8,2,0.35)', 400);
        g.fillStyle = 'rgba(150,90,30,0.4)'; g.beginPath(); ellipse(g, 250, 34, 46, 5); g.fill(); g.fillStyle = 'rgba(255,210,140,0.3)'; g.beginPath(); ellipse(g, 244, 33, 26, 2); g.fill();
        g.fillStyle = 'rgba(255,200,130,0.85)'; g.fillRect(x0, -1, x1 - x0, 1.8);
        g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(x0, 1, x1 - x0, 3);
      } },
      { dyn: function (c, P) {
        floorLines(c, P, 34, 0, 'rgba(20,8,2,0.55)', mx(1, 1.4 * P.k));
        var k = P.k, d1 = (P.H - P.fy) / k, half = P.W / 2 / k + 40;
        c.beginPath();
        for (var x = flr((P.cx - half) / 34) * 34; x < P.cx + half; x += 34) {
          var j = Math.round(x / 34), d = 10 + hs(j, 330) * 120; while (d < d1) { c.moveTo(P.FX(x, d), P.FY(d)); c.lineTo(P.FX(x + 34, d), P.FY(d)); d += 90 + hs(j + d, 331) * 120; }
        }
        c.strokeStyle = 'rgba(20,8,2,0.45)'; c.lineWidth = mx(1, k); c.stroke();
        glow(c, P.X(0, 0.45), P.fy + 10 * k, P.W * 0.45, 40 * k, '255,200,120', 0.45, true);
        glow(c, P.X(0, 0.5), P.Y(-160), P.W * 0.42, 160 * k, '255,190,110', 0.12, true); // haze
        pool(c, P, '255,200,130', 0.25);
        glow(c, P.FX(250, 34), P.FY(34), 34 * k, 4 * k, '255,230,170', 0.35 + 0.15 * sin(P.t * 1.7), true); // glint on the spilled beer
      } }
    ]
  });

  /* =====================================================================
     6. THE UNDERCROFT - cellar fight club
     ===================================================================== */
  var STAIR = { n: 12, y0: -24, rise: 26, hw0: 178, dhw: 8.6 };
  var cellar = Arena('cellar', 'The Undercroft', 'pub', {
    vig: 0.62, flashRGB: '255,236,200',
    sky: function (g, W, H, fy, k) {
      g.fillStyle = grad(g, 0, fy - 700 * k, 0, fy, [0, '#070302', 1, '#1a0c06']); g.fillRect(-W, -H, W * 3, H * 3);
      g.fillStyle = rgrad(g, W / 2, fy - 300 * k, 0, mx(W, H) * 0.65, [0, 'rgba(255,226,170,0.6)', 0.3, 'rgba(220,150,80,0.22)', 1, 'rgba(160,80,30,0)']); g.fillRect(-W, -H, W * 3, H * 3);
    },
    layers: [
      { f: 0.22, ds: 0.85, x0: -360, x1: 360, paint: function (g, x0, x1, y0) { // stairwell + blazing door
        g.fillStyle = '#140804'; g.fillRect(x0, y0, x1 - x0, -y0 + 10);
        var S = STAIR, topY = S.y0 - S.n * S.rise;
        g.fillStyle = grad(g, 0, topY - 160, 0, 0, [0, '#5a2e16', 1, '#2a1208']); g.beginPath(); g.moveTo(-S.hw0 - 30, 0); g.lineTo(-S.hw0 + S.n * S.dhw - 10, topY - 150); g.lineTo(S.hw0 - S.n * S.dhw + 10, topY - 150); g.lineTo(S.hw0 + 30, 0); g.closePath(); g.fill();
        // door glow
        var dw = 56, dtop = topY - 150;
        g.fillStyle = rgrad(g, 0, topY - 70, 10, 360, [0, 'rgba(255,240,200,0.95)', 0.3, 'rgba(255,200,130,0.4)', 1, 'rgba(255,160,80,0)']); g.fillRect(-360, topY - 430, 720, 600);
        g.fillStyle = '#fff6de'; g.fillRect(-dw, dtop, dw * 2, 150);
        g.fillStyle = '#0c0503'; g.fillRect(-dw - 8, dtop - 8, 8, 158); g.fillRect(dw, dtop - 8, 8, 158); g.fillRect(-dw - 8, dtop - 8, dw * 2 + 16, 8);
        g.fillStyle = '#1a0c06'; g.beginPath(); g.moveTo(dw, dtop); g.lineTo(dw + 44, dtop + 18); g.lineTo(dw + 44, dtop + 140); g.lineTo(dw, dtop + 150); g.closePath(); g.fill();
        g.fillStyle = 'rgba(255,220,160,0.5)'; g.fillRect(dw + 43, dtop + 18, 1.5, 122);
        // steps
        for (var i = S.n - 1; i >= 0; i--) {
          var y = S.y0 - i * S.rise, hw = S.hw0 - i * S.dhw, li = 0.35 + 0.65 * (i / S.n);
          g.fillStyle = '#1e0d06'; g.fillRect(-hw, y - S.rise, hw * 2, S.rise);
          g.fillStyle = 'rgba(255,' + flr(170 + 60 * li) + ',' + flr(110 + 60 * li) + ',' + (0.35 + 0.5 * li) + ')'; g.fillRect(-hw, y - S.rise, hw * 2, 4);
        }
        g.strokeStyle = '#0a0402'; g.lineWidth = 4; g.beginPath(); g.moveTo(-S.hw0 + 10, -60); g.lineTo(-S.hw0 + S.n * S.dhw + 6, topY - 50); g.moveTo(S.hw0 - 10, -60); g.lineTo(S.hw0 - S.n * S.dhw - 6, topY - 50); g.stroke();
      } },
      { f: 0.22, ds: 0.85, blend: 'lighter', res: 0.5, x0: -800, x1: 800, alpha: function (P) { return 0.7 + 0.2 * sin(P.t * 0.7) + 0.1 * sin(P.t * 2.3); }, paint: function (g) { // dusty light shafts
        var src = STAIR.y0 - STAIR.n * STAIR.rise - 80;
        var beams = [[-40, -20, -360, -190, 0.2], [-14, 14, -120, 130, 0.26], [20, 44, 190, 380, 0.2]];
        beams.forEach(function (b) {
          g.fillStyle = grad(g, 0, src, 0, 40, [0, 'rgba(255,226,170,' + b[4] + ')', 1, 'rgba(255,200,130,0)']);
          g.beginPath(); g.moveTo(b[0], src); g.lineTo(b[1], src); g.lineTo(b[3], 40); g.lineTo(b[2], 40); g.closePath(); g.fill();
        });
      } },
      { f: 0.42, ds: 0.95, paint: function (g, x0, x1, y0) { // brick wall with arches + alcoves of barrels
        var AR = 212, SPR = -330;
        g.save();
        g.beginPath(); g.rect(x0, y0, x1 - x0, -y0 + 4);
        g.moveTo(-AR, 4); g.lineTo(-AR, SPR); g.arc(0, SPR, AR, PI, 0); g.lineTo(AR, 4); g.closePath();
        g.clip('evenodd');
        g.fillStyle = rgrad(g, 0, -250, 60, 760, [0, '#7a4026', 0.35, '#4a2414', 0.7, '#26100a', 1, '#140806']); g.fillRect(x0, y0, x1 - x0, -y0 + 4);
        for (var r = 0, by = 0; by > y0; by -= 13, r++) {
          for (var bx = flr(x0 / 28) * 28 + (r % 2) * 14; bx < x1; bx += 28) {
            var hh = hs(bx * 0.7 + r * 13.1, 600);
            g.fillStyle = hh > 0.7 ? 'rgba(0,0,0,0.22)' : hh < 0.15 ? 'rgba(255,170,110,0.07)' : 'rgba(0,0,0,0)'; if (hh > 0.7 || hh < 0.15) g.fillRect(bx + 1, by - 12, 26, 11);
          }
        }
        g.strokeStyle = 'rgba(0,0,0,0.45)'; g.lineWidth = 1.4; g.beginPath();
        for (r = 0, by = 0; by > y0; by -= 13, r++) { g.moveTo(x0, by); g.lineTo(x1, by); for (bx = flr(x0 / 28) * 28 + (r % 2) * 14; bx < x1; bx += 28) { g.moveTo(bx, by); g.lineTo(bx, by - 13); } }
        g.stroke();
        g.restore();
        // voussoirs around the main arch
        g.fillStyle = '#2a120a'; g.beginPath(); g.arc(0, SPR, AR + 30, PI, 0); g.lineTo(AR, SPR); g.arc(0, SPR, AR, 0, PI, true); g.closePath(); g.fill();
        g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 1.5; g.beginPath();
        for (var v = 0; v <= 22; v++) { var a = PI + v * PI / 22; g.moveTo(cos(a) * AR, SPR + sin(a) * AR); g.lineTo(cos(a) * (AR + 30), SPR + sin(a) * (AR + 30)); } g.stroke();
        g.strokeStyle = 'rgba(255,206,140,0.8)'; g.lineWidth = 2; g.beginPath(); g.arc(0, SPR, AR, PI, 0); g.lineTo(AR, 0); g.moveTo(-AR, SPR); g.lineTo(-AR, 0); g.stroke();
        // side alcoves with barrels
        [-470, 470].forEach(function (ax) {
          var ar = 110, sp = -190;
          g.fillStyle = '#0a0402'; g.beginPath(); g.moveTo(ax - ar, 0); g.lineTo(ax - ar, sp); g.arc(ax, sp, ar, PI, 0); g.lineTo(ax + ar, 0); g.closePath(); g.fill();
          g.strokeStyle = 'rgba(255,170,100,0.35)'; g.lineWidth = 1.6; g.stroke();
          var pos = [[-62, -36], [0, -36], [62, -36], [-31, -100], [31, -100], [0, -164]];
          pos.forEach(function (p, n) {
            if (n === 5 && ax > 0) return;
            var bx2 = ax + p[0], by2 = p[1];
            g.fillStyle = '#2a140a'; g.beginPath(); g.arc(bx2, by2, 31, 0, TAU); g.fill();
            g.strokeStyle = '#120804'; g.lineWidth = 3; g.beginPath(); g.arc(bx2, by2, 26, 0, TAU); g.stroke();
            g.lineWidth = 1; g.beginPath(); for (var st = -2; st <= 2; st++) { g.moveTo(bx2 + st * 9, by2 - 24); g.lineTo(bx2 + st * 9, by2 + 24); } g.stroke();
            g.strokeStyle = 'rgba(255,190,120,0.35)'; g.lineWidth = 1.4; g.beginPath(); g.arc(bx2, by2, 31, PI * 1.05, PI * 1.6); g.stroke();
          });
        });
        // pipes
        g.fillStyle = '#120804'; g.fillRect(x0, -620, x1 - x0, 12); g.fillRect(x0, -590, x1 - x0, 6);
        g.fillStyle = 'rgba(255,190,120,0.2)'; g.fillRect(x0, -620, x1 - x0, 1.5);
        for (var cl = flr(x0 / 180) * 180; cl < x1; cl += 180) { g.fillStyle = '#0a0402'; g.fillRect(cl, -624, 8, 22); }
        g.fillStyle = '#100604'; g.fillRect(250, -300, 50, 70); g.strokeStyle = 'rgba(255,190,120,0.3)'; g.lineWidth = 1; g.strokeRect(254, -296, 42, 62); g.fillRect(268, -230, 6, 230);
      } },
      { f: 0.62, ds: 0.9, paint: function (g, x0, x1, y0) { // boiler (right), wine rack (left), pipework
        var col = '#120704', rim = 'rgba(255,190,120,0.55)', bx = 340;
        g.fillStyle = col; g.fillRect(bx - 58, -260, 116, 250); g.beginPath(); ellipse(g, bx, -260, 58, 16); g.fill();
        g.fillStyle = 'rgba(255,170,100,0.12)'; for (var bd = 0; bd < 5; bd++) g.fillRect(bx - 58, -236 + bd * 46, 116, 4);
        g.fillStyle = 'rgba(255,200,140,0.35)'; for (bd = 0; bd < 5; bd++) for (var rv = 0; rv < 8; rv++) g.fillRect(bx - 52 + rv * 15, -235 + bd * 46, 1.6, 1.6);
        g.fillRect(bx + 57, -260, 1.5, 250);
        g.fillStyle = col; g.fillRect(bx - 48, -10, 14, 10); g.fillRect(bx + 34, -10, 14, 10);
        g.fillStyle = '#1e0c06'; g.fillRect(bx - 30, -70, 60, 44); g.strokeStyle = 'rgba(255,190,120,0.4)'; g.lineWidth = 1.5; g.strokeRect(bx - 30, -70, 60, 44);
        g.fillStyle = '#e0d6c0'; g.beginPath(); g.arc(bx + 30, -170, 11, 0, TAU); g.fill(); g.strokeStyle = col; g.lineWidth = 2; g.beginPath(); g.moveTo(bx + 30, -170); g.lineTo(bx + 36, -177); g.stroke(); g.beginPath(); g.arc(bx + 30, -170, 11, 0, TAU); g.stroke();
        g.fillStyle = col; g.fillRect(bx - 12, y0, 22, -y0 - 270); g.fillRect(bx + 24, -300, 120, 12); g.fillRect(bx - 50, -320, 12, 60); g.fillRect(bx - 160, -330, 122, 12);
        g.fillStyle = rim; g.fillRect(bx + 9, y0, 1.4, -y0 - 270); g.fillRect(bx - 160, -330, 122, 1.4);
        g.fillStyle = '#2a1208'; g.beginPath(); g.arc(bx - 44, -324, 9, 0, TAU); g.fill(); g.fillStyle = col; g.fillRect(bx - 46, -340, 4, 12); g.fillRect(bx - 54, -342, 20, 4); // valve wheel
        // wine rack: diamond lattice with bottle ends
        var rx = -340, rw = 130, rt = -200;
        g.fillStyle = '#1a0a05'; g.fillRect(rx - rw / 2, rt, rw, -rt);
        g.strokeStyle = '#2e160a'; g.lineWidth = 3; g.beginPath();
        for (var dg = -rw; dg < rw + 200; dg += 26) { g.moveTo(rx - rw / 2 + dg, rt); g.lineTo(rx - rw / 2 + dg - 200, 0); g.moveTo(rx - rw / 2 + dg - 200, rt); g.lineTo(rx - rw / 2 + dg, 0); }
        g.save(); g.beginPath(); g.rect(rx - rw / 2, rt, rw, -rt); g.clip(); g.stroke();
        for (var by2 = rt + 13; by2 < 0; by2 += 26) for (var bx2 = rx - rw / 2 + 13; bx2 < rx + rw / 2; bx2 += 26) { if (hs(bx2 + by2, 610) < 0.25) continue; g.fillStyle = hs(bx2 * by2, 611) > 0.5 ? '#2a3a18' : '#3a1410'; g.beginPath(); g.arc(bx2, by2, 6, 0, TAU); g.fill(); g.fillStyle = 'rgba(255,220,170,0.35)'; g.fillRect(bx2 - 3, by2 - 4, 2, 2); }
        g.restore();
        g.strokeStyle = rim; g.lineWidth = 1.5; g.strokeRect(rx - rw / 2, rt, rw, -rt);
      } },
      { dyn: function (c, P) { // furnace glow, chains, drips, valve steam
        var k = P.k, t = P.t, i, kd = k * 0.9;
        var fl = 0.75 + 0.25 * sin(t * 11) * sin(t * 6.3 + 1) * (1 - P.ko * 0.4);
        var fx0 = P.X(340, 0.62, 0.9), fy0 = P.Y(-48, 0.9);
        c.fillStyle = 'rgba(255,' + flr(120 + 60 * fl) + ',40,' + (0.75 * fl + 0.2) + ')';
        for (i = 0; i < 5; i++) c.fillRect(fx0 - 24 * kd + i * 10 * kd, fy0 - 8 * kd, 6 * kd, 18 * kd);
        glow(c, fx0, fy0, 80 * kd, 50 * kd, '255,120,40', 0.5 * fl, true);
        glow(c, P.FX(340 * 0.62, 26), P.FY(26), 120 * k, 14 * k, '255,120,40', 0.25 * fl, true);
        // chains hanging from the vault, gently swinging
        c.beginPath();
        for (var ch = 0; ch < 2; ch++) {
          var cx0 = P.X(ch ? 230 : -230, 0.7), top = mn(0, P.Y(-800)), bot = P.Y(-330), sw = sin(t * 0.9 + ch * 2) * 0.03, len = bot - top;
          for (var l = 0; l < len; l += 9 * k) { var x = cx0 + sin(sw) * l, y = top + l; if (y < -10) continue; var r = 3.4 * k; if ((l / (9 * k) | 0) % 2) { c.moveTo(x + 1.2 * k, y); c.ellipse(x, y, 1.2 * k, r, sw, 0, TAU); } else { c.moveTo(x + r, y); c.ellipse(x, y, r, 1.4 * k, sw, 0, TAU); } }
          var hx = cx0 + sin(sw) * len, hy = top + len; c.moveTo(hx, hy); c.quadraticCurveTo(hx + 10 * k, hy + 14 * k, hx, hy + 18 * k); c.quadraticCurveTo(hx - 8 * k, hy + 16 * k, hx - 6 * k, hy + 8 * k);
        }
        c.strokeStyle = '#140805'; c.lineWidth = mx(1, 1.6 * k); c.stroke();
        drips(c, P, [-140, -328, 470, -300], 0.62, 0.9, 340, '255,220,180');
        for (i = 0; i < 4; i++) { var a = mod(t * 0.4 + i / 4, 1); glow(c, P.X(296 + a * 40, 0.62, 0.9), P.Y(-340 - a * 120, 0.9), (8 + a * 30) * k, (6 + a * 22) * k, '230,215,200', sin(a * PI) * 0.2); }
      } },
      { f: 0.95, ds: 1, paint: function (g) { // foreground barrels + crate
        var col = '#100603', rim = 'rgba(255,190,120,0.45)';
        function sb(x, h, w) { // standing barrel (side view)
          g.fillStyle = col; g.beginPath(); g.moveTo(x - w * 0.42, 0); g.quadraticCurveTo(x - w * 0.56, -h / 2, x - w * 0.42, -h); g.lineTo(x + w * 0.42, -h); g.quadraticCurveTo(x + w * 0.56, -h / 2, x + w * 0.42, 0); g.closePath(); g.fill();
          g.strokeStyle = 'rgba(255,170,100,0.18)'; g.lineWidth = 2; g.beginPath(); [0.18, 0.4, 0.6, 0.82].forEach(function (u) { g.moveTo(x - w * 0.5, -h * u); g.lineTo(x + w * 0.5, -h * u); }); g.stroke();
          g.strokeStyle = rim; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x + w * 0.42, -h); g.quadraticCurveTo(x + w * 0.56, -h / 2, x + w * 0.42, 0); g.stroke();
        }
        sb(-640, 96, 74); sb(-570, 84, 64); sb(-610, 160, 0.01);
        g.fillStyle = col; g.fillRect(-668, -150, 96, 54); g.strokeStyle = rim; g.lineWidth = 1.2; g.strokeRect(-666, -148, 92, 50); g.beginPath(); g.moveTo(-666, -148); g.lineTo(-574, -98); g.stroke();
        sb(620, 104, 80); sb(548, 76, 58);
      } },
      { f: 1, ds: 1, y0: -4, paint: function (g, x0, x1, y0, y1) { // stone floor
        g.fillStyle = grad(g, 0, 0, 0, 380, [0, '#5a3c2a', 0.08, '#3a2618', 0.45, '#1a0e08', 1, '#080402']); g.fillRect(x0, 0, x1 - x0, y1);
        for (var j = flr(x0 / 5); j < x1 / 5; j++) { if (hs(j, 620) < 0.6) continue; g.fillStyle = hs(j, 621) > 0.5 ? 'rgba(255,210,150,0.1)' : 'rgba(0,0,0,0.2)'; g.fillRect(j * 5, 3 + hs(j, 622) * mn(y1, 600), 2, 1.2); }
        var d = 8, dd = 12; g.strokeStyle = 'rgba(0,0,0,0.4)'; g.lineWidth = 1.5;
        while (d < y1) { g.beginPath(); g.moveTo(x0, d); g.lineTo(x1, d); g.stroke(); d += dd; dd *= 1.4; }
        scuffs(g, 46, 640, 'rgba(0,0,0,0.35)', 420);
        g.fillStyle = 'rgba(10,5,3,0.7)'; g.beginPath(); ellipse(g, -190, 44, 70, 7); g.fill(); g.strokeStyle = 'rgba(255,220,170,0.3)'; g.lineWidth = 1; g.beginPath(); g.ellipse(-190, 44, 70, 7, 0, PI * 1.05, PI * 1.95); g.stroke();
        g.fillStyle = '#0a0402'; g.fillRect(250, 18, 56, 12); g.strokeStyle = 'rgba(255,200,140,0.3)'; g.lineWidth = 1; g.beginPath(); for (var gx = 254; gx < 306; gx += 6) { g.moveTo(gx, 19); g.lineTo(gx, 29); } g.stroke();
        g.fillStyle = 'rgba(255,214,160,0.75)'; g.fillRect(x0, -1, x1 - x0, 1.6);
      } },
      { dyn: function (c, P) { // chalk ring, floor glow, bare bulb, dust
        var k = P.k, t = P.t;
        floorLines(c, P, 90, 45, 'rgba(0,0,0,0.3)', mx(1, 1.2 * k));
        var d = 34, sx = P.FX(0, d), sy = P.FY(d);
        c.strokeStyle = 'rgba(240,226,200,0.28)'; c.lineWidth = 3 * k; c.beginPath(); c.ellipse(sx, sy, 440 * k * (1 + d * PS), 26 * k, 0, 0, TAU); c.stroke();
        glow(c, P.X(0, 0.22), P.fy + 8 * k, P.W * 0.45, 46 * k, '255,214,150', 0.5, true);
        pool(c, P, '255,220,170', 0.22);
        glow(c, P.FX(-190, 44), P.FY(44), 50 * k, 5 * k, '255,236,200', 0.3 + 0.1 * sin(t * 2.3), true); // door light in the puddle
        // bare bulb
        var dim = 1 - P.ko * 0.5 + (P.ko > 0.1 ? (flick(t, 700, 16) - 1) * 0.5 : 0);
        var px = P.X(70, 0.8), top = mn(0, P.Y(-760)), by = P.Y(-310), a = sin(t * 1.3) * 0.06 + P.flash * 0.1 * sin(t * 20);
        var len = by - top, bx = px + sin(a) * len, byy = top + cos(a) * len;
        c.strokeStyle = '#050201'; c.lineWidth = mx(1, 1.3 * k); c.beginPath(); c.moveTo(px, top); c.lineTo(bx, byy); c.stroke();
        cone(c, bx, byy + 8 * k, -a, 360 * k, 420 * k, '255,226,170', 0.13 * dim);
        glow(c, bx, byy + 8 * k, 150 * k, 130 * k, '255,214,150', 0.45 * dim, true);
        glow(c, bx, byy + 8 * k, 26 * k, 26 * k, '255,250,230', 0.9 * dim, true);
        c.fillStyle = '#0a0402'; c.fillRect(bx - 4 * k, byy - 6 * k, 8 * k, 8 * k);
        c.fillStyle = 'rgba(255,248,226,' + mn(1, 0.4 + 0.6 * dim) + ')'; c.beginPath(); c.arc(bx, byy + 8 * k, 6.5 * k, 0, TAU); c.fill();
        glow(c, P.FX(70 + sin(a) * 300, 30), P.FY(30), 220 * k, 34 * k, '255,214,150', 0.25 * dim, true);
        // dust motes in the light
        c.beginPath();
        for (var i = 0; i < 70; i++) {
          var hx = hash(i * 1.9), hy = hash(i * 4.3), wx = (hx - 0.5) * 760 + sin(t * 0.3 + i) * 30, wy = -mod(hy * 460 + t * (6 + hash(i) * 8), 460);
          var x = P.X(wx, 0.4), y = P.Y(wy), tw = 0.5 + 0.5 * sin(t * 2 + i * 3), s = (0.8 + hash(i * 7.1) * 1.4) * mn(1.5, k);
          if (tw > 0.35) c.rect(x, y, s, s);
        }
        c.fillStyle = 'rgba(255,230,190,0.55)'; c.fill();
      } }
    ]
  });

  MMA.arenas = [peak, monastery, alley, crossing, pub, cellar];
  MMA.arenaById = function (id) { for (var i = 0; i < MMA.arenas.length; i++) if (MMA.arenas[i].id === id) return MMA.arenas[i]; return MMA.arenas[0]; };
})();

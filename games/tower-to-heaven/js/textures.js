/* Tower to Heaven: procedural canvas textures and per-build material kits. */
(function (S) {
  'use strict';
  var T = S.tex = {};
  var canv = {}, kits = {};
  var glowT = null, cloudT = null;
  var SW = 512, SH = 128, TS = 256; // side texture = 2 units x 1 floor; top = 3x3 units

  function cv(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function grey(v, a) { v = Math.max(0, Math.min(255, v | 0)); return a == null ? 'rgb(' + v + ',' + v + ',' + v + ')' : 'rgba(' + v + ',' + v + ',' + v + ',' + a + ')'; }
  function speckle(g, w, h, r, n, lo, hi, a) {
    for (var i = 0; i < n; i++) { g.fillStyle = grey(lo + r() * (hi - lo), a); var s = 1 + r() * 2; g.fillRect(r() * w, r() * h, s, s); }
  }
  function seams(g, w, h) {
    g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(0, 0, w, 3); g.fillRect(0, h - 3, w, 3);
    g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(0, 3, w, 2);
  }
  function parts(r, n, total, jit) {
    var ws = [], s = 0, i;
    for (i = 0; i < n; i++) { var v = 1 + (r() - 0.5) * jit; ws.push(v); s += v; }
    return ws.map(function (v) { return v / s * total; });
  }
  function shade(g, x, y, w, h, top, bot) {
    var gr = g.createLinearGradient(0, y, 0, y + h);
    gr.addColorStop(0, 'rgba(255,255,255,' + top + ')'); gr.addColorStop(0.3, 'rgba(255,255,255,0)');
    gr.addColorStop(0.75, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,' + bot + ')');
    g.fillStyle = gr; g.fillRect(x, y, w, h);
  }
  function wavyLine(g, x0, x1, y, amp, fr, ph, w) {
    g.beginPath();
    for (var x = x0; x <= x1; x += 8) { var yy = y + Math.sin(x / w * Math.PI * 2 * fr + ph) * amp; if (x === x0) g.moveTo(x, yy); else g.lineTo(x, yy); }
    g.stroke();
  }

  /* ---------- stone ---------- */
  /* one dressed block: bevelled edges, fine grain, a few chips and the odd hairline crack */
  function ashlar(g, x, y, w, h, v, r, bev) {
    g.fillStyle = grey(v); g.fillRect(x, y, w, h);
    // soft tonal drift across the face
    var gr = g.createLinearGradient(x, y, x + w, y + h);
    gr.addColorStop(0, grey(255, 0.06 + r() * 0.06)); gr.addColorStop(0.5, grey(0, 0)); gr.addColorStop(1, grey(0, 0.05 + r() * 0.06));
    g.fillStyle = gr; g.fillRect(x, y, w, h);
    // fine grain
    for (var i = 0; i < w * h / 26; i++) { g.fillStyle = grey(r() < 0.5 ? 255 : 40, 0.05 + r() * 0.06); g.fillRect(x + r() * w, y + r() * h, 1 + r(), 1); }
    // faint sedimentary bands
    g.strokeStyle = grey(60, 0.06); g.lineWidth = 1;
    for (var k = 0; k < 3; k++) wavyLine(g, x + 2, x + w - 2, y + 6 + r() * (h - 12), 0.8, 1 + r() * 2, r() * 6, w);
    // bevel: lit top and left, shaded bottom and right
    g.fillStyle = grey(255, 0.32); g.fillRect(x, y, w, bev); g.fillStyle = grey(255, 0.14); g.fillRect(x, y, bev, h);
    g.fillStyle = grey(0, 0.30); g.fillRect(x, y + h - bev, w, bev); g.fillStyle = grey(0, 0.18); g.fillRect(x + w - bev, y, bev, h);
    g.fillStyle = grey(255, 0.5); g.fillRect(x + bev, y + bev, w - 2 * bev, 1);
    // chipped corners
    for (var c = 0; c < 2; c++) {
      var cx = r() < 0.5 ? x : x + w, cy = r() < 0.5 ? y : y + h, cs = 3 + r() * 5;
      g.fillStyle = grey(v - 70, 0.55); g.beginPath();
      g.moveTo(cx, cy); g.lineTo(cx + (cx === x ? cs : -cs), cy); g.lineTo(cx, cy + (cy === y ? cs : -cs)); g.fill();
    }
    // hairline crack
    if (r() < 0.45) {
      g.strokeStyle = grey(50, 0.35); g.lineWidth = 1; g.beginPath();
      var px = x + w * (0.2 + r() * 0.6), py = y + bev;
      g.moveTo(px, py);
      for (var j = 0; j < 4; j++) { px += (r() - 0.5) * 14; py += (h - 2 * bev) / 4 * (0.6 + r() * 0.5); g.lineTo(px, Math.min(py, y + h - bev)); }
      g.stroke();
    }
  }
  function stoneSide(g, w, h, r) {
    var cap = 16, gap = 4;
    g.fillStyle = grey(92); g.fillRect(0, 0, w, h);            // mortar
    // capstone ledge along the top of every floor
    g.fillStyle = grey(232); g.fillRect(0, 0, w, cap);
    var cg = g.createLinearGradient(0, 0, 0, cap);
    cg.addColorStop(0, grey(255, 0.35)); cg.addColorStop(0.35, grey(255, 0)); cg.addColorStop(1, grey(0, 0.22));
    g.fillStyle = cg; g.fillRect(0, 0, w, cap);
    for (var i = 0; i < 700; i++) { g.fillStyle = grey(r() < 0.5 ? 255 : 60, 0.06); g.fillRect(r() * w, r() * cap, 1, 1); }
    g.fillStyle = grey(0, 0.45); g.fillRect(0, cap, w, 3);    // shadow cast by the ledge
    g.fillStyle = grey(0, 0.18); g.fillRect(0, cap + 3, w, 4);
    // a course of long dressed blocks
    var x = 0, y0 = cap + gap - 1, bh = h - y0 - gap - 2;
    parts(r, 3, w, 0.55).forEach(function (bw) {
      ashlar(g, x + gap / 2, y0, bw - gap, bh, 200 + r() * 40, r, 4);
      x += bw;
    });
    // weathering: soft drip streaks under the ledge
    for (var k = 0; k < 7; k++) {
      var sx = r() * w, sl = 20 + r() * 50, sg = g.createLinearGradient(0, cap + 3, 0, cap + 3 + sl);
      sg.addColorStop(0, grey(30, 0.16)); sg.addColorStop(1, grey(30, 0));
      g.fillStyle = sg; g.fillRect(sx, cap + 3, 2 + r() * 4, sl);
    }
    g.fillStyle = grey(0, 0.5); g.fillRect(0, h - 3, w, 3);
  }
  function stoneTop(g, w, h, r) {
    g.fillStyle = grey(96); g.fillRect(0, 0, w, h);
    var rh = h / 3;
    for (var j = 0; j < 3; j++) {
      var x = 0;
      parts(r, 2 + ((r() * 2) | 0), w, 0.5).forEach(function (bw) {
        ashlar(g, x + 2, j * rh + 2, bw - 4, rh - 4, 196 + r() * 40, r, 4);
        x += bw;
      });
    }
  }

  /* ---------- timber ---------- */
  function timberSide(g, w, h, r) {
    g.fillStyle = grey(200); g.fillRect(0, 0, w, h);
    var rows = 3, top = 12, rh = (h - top - 3) / rows, j, k;
    for (j = 0; j < rows; j++) {
      var y0 = top + j * rh;
      g.fillStyle = grey(185 + r() * 45); g.fillRect(0, y0, w, rh);
      for (k = 0; k < 9; k++) {
        g.strokeStyle = 'rgba(70,40,20,' + (0.08 + r() * 0.16) + ')'; g.lineWidth = 1 + r() * 1.6;
        wavyLine(g, 0, w, y0 + 3 + r() * (rh - 6), 1 + r() * 2.5, 1 + ((r() * 3) | 0), r() * 6, w);
      }
      g.fillStyle = 'rgba(40,20,10,.45)'; g.fillRect(0, y0 + rh - 2, w, 2);
    }
    function post(px) {
      g.fillStyle = grey(118); g.fillRect(px - 10, 0, 20, h);
      g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(px - 10, 0, 3, h);
      g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(px + 7, 0, 3, h);
    }
    post(0); post(w); post(w / 2);
    // lacquered eave beam with round rafter ends and a gilt fillet
    var eb = 20;
    g.fillStyle = grey(58); g.fillRect(0, 0, w, eb);
    g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(0, 1, w, 2);
    for (var q = 0; q < 16; q++) {
      var rx = q * 32 + 16;
      g.fillStyle = grey(205); g.beginPath(); g.arc(rx, eb / 2, 6.5, 0, 6.283); g.fill();
      g.strokeStyle = 'rgba(30,15,5,.55)'; g.lineWidth = 1.5; g.beginPath(); g.arc(rx, eb / 2, 4, 0, 6.283); g.stroke();
      g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(rx - 3, eb / 2 - 5, 3, 2);
    }
    g.fillStyle = '#d8a850'; g.fillRect(0, eb, w, 3);
    g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(0, eb + 3, w, 3);
    // low balustrade rail along the floor line
    g.fillStyle = grey(70); g.fillRect(0, h - 16, w, 5);
    for (var b2 = 0; b2 < 32; b2++) { g.fillStyle = grey(90); g.fillRect(b2 * 16 + 6, h - 26, 4, 10); }
    g.fillStyle = 'rgba(255,255,255,.2)'; g.fillRect(0, h - 16, w, 1);
    speckle(g, w, h, r, 500, 40, 120, 0.12);
    seams(g, w, h);
  }
  function timberTop(g, w, h, r) {
    g.fillStyle = grey(190); g.fillRect(0, 0, w, h);
    var n = 8, ph = h / n;
    for (var j = 0; j < n; j++) {
      g.fillStyle = grey(170 + r() * 55); g.fillRect(0, j * ph, w, ph - 2);
      for (var k = 0; k < 5; k++) {
        g.strokeStyle = 'rgba(70,40,20,' + (0.08 + r() * 0.14) + ')'; g.lineWidth = 1 + r();
        wavyLine(g, 0, w, j * ph + 3 + r() * (ph - 6), 1.2, 1 + ((r() * 2) | 0), r() * 6, w);
      }
      g.fillStyle = 'rgba(30,15,5,.5)'; g.fillRect(0, j * ph + ph - 2, w, 2);
      var jx = r() * w; g.fillRect(jx, j * ph, 2, ph - 2);
    }
  }

  /* ---------- brick ---------- */
  function brickSide(g, w, h, r, ge) {
    g.fillStyle = grey(222); g.fillRect(0, 0, w, h);
    var rows = 4, top = 7, rh = (h - top - 3) / rows, bw = w / 8, j, i;
    for (j = 0; j < rows; j++) {
      var cols = []; for (i = 0; i < 8; i++) cols.push(125 + r() * 70);
      var off = (j % 2) * bw / 2;
      for (i = -1; i < 9; i++) {
        var x = i * bw + off, v = cols[(i + 8) % 8], y = top + j * rh;
        g.fillStyle = grey(v); g.fillRect(x + 2, y + 2, bw - 4, rh - 4);
        shade(g, x + 2, y + 2, bw - 4, rh - 4, 0.12, 0.2);
      }
    }
    var gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(20,10,10,.25)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = grey(70); g.fillRect(0, 0, w, top);
    g.fillStyle = 'rgba(255,255,255,.2)'; g.fillRect(0, 1, w, 1);
    for (i = 0; i < 4; i++) { g.fillStyle = grey(140); g.beginPath(); g.arc(w / 8 + i * w / 4, top / 2, 2, 0, 6.283); g.fill(); }
    speckle(g, w, h, r, 1200, 40, 255, 0.14);
    if (ge) { ge.fillStyle = '#000'; ge.fillRect(0, 0, w, h); }
    // tall arched mill windows: stone voussoirs, iron glazing bars, warm light after dark
    [w / 4, w * 3 / 4].forEach(function (cx) {
      var ww = 42, y0 = top + 30, y1 = h - 16, rad = ww / 2;
      function arch(c, pad) { c.beginPath(); c.moveTo(cx - rad + pad, y1); c.lineTo(cx - rad + pad, y0); c.arc(cx, y0, rad - pad, Math.PI, 0); c.lineTo(cx + rad - pad, y1); c.closePath(); }
      g.fillStyle = grey(236); arch(g, -6); g.fill();                     // stone surround
      g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 1;
      for (var v = 0; v <= 6; v++) { var a = Math.PI + v / 6 * Math.PI; g.beginPath(); g.moveTo(cx + Math.cos(a) * rad, y0 + Math.sin(a) * rad); g.lineTo(cx + Math.cos(a) * (rad + 6), y0 + Math.sin(a) * (rad + 6)); g.stroke(); }
      var gl = g.createLinearGradient(0, y0 - rad, 0, y1); gl.addColorStop(0, '#3a3a44'); gl.addColorStop(1, '#14141a');
      g.fillStyle = gl; arch(g, 0); g.fill();
      g.fillStyle = grey(230); g.fillRect(cx - rad - 8, y1, ww + 16, 6);   // sill
      g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(cx - rad - 8, y1 + 6, ww + 16, 2);
      if (ge) {
        var lit = r() < 0.75, eg = ge.createLinearGradient(0, y0 - rad, 0, y1);
        eg.addColorStop(0, lit ? '#ffd890' : '#40281a'); eg.addColorStop(1, lit ? '#ff8a3a' : '#201008');
        ge.fillStyle = eg; arch(ge, 0); ge.fill();
      }
      [g, ge].forEach(function (c) {
        if (!c) return;
        c.fillStyle = c === g ? 'rgba(20,18,20,.9)' : '#000';
        c.fillRect(cx - 1.5, y0 - rad, 3, y1 - y0 + rad);
        for (var k2 = 0; k2 < 3; k2++) c.fillRect(cx - rad, y0 + k2 * (y1 - y0) / 3, ww, 2.5);
      });
    });
    seams(g, w, h);
  }
  function brickTop(g, w, h, r) {
    g.fillStyle = grey(215); g.fillRect(0, 0, w, h);
    var n = 6, cs = w / n;
    for (var a = 0; a < n; a++) for (var b = 0; b < n; b++) {
      var x = a * cs, y = b * cs, hor = (a + b) % 2 === 0;
      for (var k = 0; k < 2; k++) {
        g.fillStyle = grey(125 + r() * 70);
        if (hor) g.fillRect(x + 2, y + 2 + k * cs / 2, cs - 4, cs / 2 - 4); else g.fillRect(x + 2 + k * cs / 2, y + 2, cs / 2 - 4, cs - 4);
      }
    }
    speckle(g, w, h, r, 900, 40, 255, 0.14);
  }

  /* ---------- marble ---------- */
  function veins(g, w, h, r, n, lw, col) {
    for (var k = 0; k < n; k++) {
      var pts = [], x = r() * w, y = r() * h, a = r() * 6.283;
      for (var s = 0; s < 40; s++) { pts.push(x, y); a += (r() - 0.5) * 0.9; x += Math.cos(a) * 9; y += Math.sin(a) * 4; }
      g.strokeStyle = col; g.lineWidth = lw * (0.5 + r());
      for (var o = -1; o <= 1; o++) {
        g.beginPath();
        for (var q = 0; q < pts.length; q += 2) { if (q === 0) g.moveTo(pts[q] + o * w, pts[q + 1]); else g.lineTo(pts[q] + o * w, pts[q + 1]); }
        g.stroke();
      }
    }
  }
  function marbleSide(g, w, h, r) {
    g.fillStyle = grey(244); g.fillRect(0, 0, w, h);
    for (var k = 0; k < 26; k++) {
      var x = r() * w, y = r() * h, rad = 20 + r() * 50;
      for (var o = -1; o <= 1; o++) {
        var gr = g.createRadialGradient(x + o * w, y, 0, x + o * w, y, rad);
        gr.addColorStop(0, grey(205, 0.25)); gr.addColorStop(1, grey(205, 0));
        g.fillStyle = gr; g.fillRect(x + o * w - rad, y - rad, rad * 2, rad * 2);
      }
    }
    veins(g, w, h, r, 5, 1.6, 'rgba(110,110,125,.45)');
    veins(g, w, h, r, 8, 0.8, 'rgba(150,150,165,.35)');
    // fluted pilasters with simple capitals (one at the seam, one mid-face)
    [0, w / 2, w].forEach(function (cx) {
      var pw = 40, x0 = cx - pw / 2;
      g.fillStyle = grey(250); g.fillRect(x0, 9, pw, h - 14);
      for (var f = 0; f < 6; f++) {
        var fx = x0 + 4 + f * 5.6, fg = g.createLinearGradient(fx, 0, fx + 4.6, 0);
        fg.addColorStop(0, grey(150, 0.55)); fg.addColorStop(0.5, grey(215, 0.25)); fg.addColorStop(1, grey(255, 0.6));
        g.fillStyle = fg; g.fillRect(fx, 24, 4.6, h - 46);
      }
      g.fillStyle = grey(236); g.fillRect(x0 - 5, 9, pw + 10, 12); g.fillRect(x0 - 5, h - 22, pw + 10, 12);
      g.fillStyle = grey(0, 0.18); g.fillRect(x0 - 5, 21, pw + 10, 2); g.fillRect(x0 - 5, h - 10, pw + 10, 2);
      g.fillStyle = grey(255, 0.7); g.fillRect(x0 - 5, 9, pw + 10, 2); g.fillRect(x0 - 5, h - 22, pw + 10, 2);
      g.fillStyle = grey(0, 0.12); g.fillRect(x0 + pw, 23, 3, h - 45);
    });
    g.fillStyle = '#c9a052'; g.fillRect(0, 0, w, 9);
    g.fillStyle = '#f3d48a'; g.fillRect(0, 2, w, 2);
    g.fillStyle = '#a88440'; g.fillRect(0, h - 5, w, 5);
    g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(0, 9, w, 1);
  }
  function marbleTop(g, w, h, r) {
    g.fillStyle = grey(240); g.fillRect(0, 0, w, h);
    veins(g, w, h, r, 6, 1.5, 'rgba(110,110,125,.4)');
    veins(g, w, h, r, 10, 0.7, 'rgba(150,150,165,.3)');
  }

  /* ---------- glass (with emissive window map) ---------- */
  function glassSide(g, w, h, r, ge) {
    g.fillStyle = '#26303a'; g.fillRect(0, 0, w, h);
    ge.fillStyle = '#000'; ge.fillRect(0, 0, w, h);
    var cols = 8, pw = w / cols, m = 5, top = 6, bot = 12;
    for (var i = 0; i < cols; i++) {
      var x = i * pw, ph = h - top - bot - m;
      var gr = g.createLinearGradient(x, top, x + pw, top + ph);
      gr.addColorStop(0, '#cfe6f4'); gr.addColorStop(0.45, '#7fa9c6'); gr.addColorStop(1, '#3b5f7c');
      g.fillStyle = gr; g.fillRect(x + m, top + m, pw - 2 * m, ph);
      g.fillStyle = 'rgba(255,255,255,.2)';
      g.beginPath(); g.moveTo(x + m + pw * 0.15, top + m); g.lineTo(x + m + pw * 0.35, top + m); g.lineTo(x + m + pw * 0.1, top + m + ph); g.lineTo(x + m, top + m + ph); g.lineTo(x + m, top + m + ph * 0.6); g.closePath(); g.fill();
      if (r() < 0.5) {
        ge.globalAlpha = 0.55 + r() * 0.45;
        var e = ge.createLinearGradient(0, top, 0, top + ph);
        e.addColorStop(0, '#ffe8b0'); e.addColorStop(1, '#ff9a48');
        ge.fillStyle = e; ge.fillRect(x + m, top + m, pw - 2 * m, ph);
        ge.globalAlpha = 1;
      }
    }
    g.fillStyle = '#8a98a4'; g.fillRect(0, h - bot, w, bot - 3);
    g.fillStyle = 'rgba(255,255,255,.4)'; g.fillRect(0, h - bot, w, 2);
    // transom line and a horizon reflection that runs across every pane
    g.fillStyle = 'rgba(20,30,40,.7)'; g.fillRect(0, top + m + 26, w, 3);
    var hz = g.createLinearGradient(0, top + 60, 0, top + 80);
    hz.addColorStop(0, 'rgba(255,220,180,0)'); hz.addColorStop(0.5, 'rgba(255,220,180,.18)'); hz.addColorStop(1, 'rgba(255,220,180,0)');
    g.fillStyle = hz; g.fillRect(0, top + 60, w, 20);
    seams(g, w, h);
  }
  function glassTop(g, w, h, r, ge) {
    g.fillStyle = '#3c4650'; g.fillRect(0, 0, w, h);
    ge.fillStyle = '#000'; ge.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(255,255,255,.12)'; g.lineWidth = 2;
    for (var i = 0; i <= 8; i++) { g.beginPath(); g.moveTo(i * w / 8, 0); g.lineTo(i * w / 8, h); g.stroke(); g.beginPath(); g.moveTo(0, i * h / 8); g.lineTo(w, i * h / 8); g.stroke(); }
    for (var k = 0; k < 6; k++) { g.fillStyle = grey(90 + r() * 40); g.fillRect(r() * (w - 40), r() * (h - 40), 20 + r() * 30, 20 + r() * 30); }
    speckle(g, w, h, r, 600, 40, 200, 0.15);
  }

  /* ---------- neon (with emissive line map) ---------- */
  function neonSide(g, w, h, r, ge) {
    var gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#2e2448'); gr.addColorStop(1, '#120e22');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(255,255,255,.05)'; g.lineWidth = 2;
    for (var i = -4; i < 12; i++) { g.beginPath(); g.moveTo(i * 64, 0); g.lineTo(i * 64 + 90, h); g.stroke(); }
    ge.fillStyle = '#000'; ge.fillRect(0, 0, w, h);
    [[ge, '#fff'], [g, 'rgba(255,255,255,.35)']].forEach(function (p) {
      var c = p[0]; c.fillStyle = p[1]; c.strokeStyle = p[1];
      c.fillRect(0, 4, w, 4); c.fillRect(0, h - 9, w, 3);
      for (var k = 0; k <= 4; k++) c.fillRect(k * w / 4 - 1.5, 8, 3, h - 17);
      c.lineWidth = 2.5;
      for (var d = 0; d < 4; d++) {
        var cx = d * w / 4 + w / 8, cy = h / 2;
        c.beginPath(); c.moveTo(cx, cy - 16); c.lineTo(cx + 16, cy); c.lineTo(cx, cy + 16); c.lineTo(cx - 16, cy); c.closePath(); c.stroke();
      }
    });
  }
  function neonTop(g, w, h, r, ge) {
    g.fillStyle = '#1a1430'; g.fillRect(0, 0, w, h);
    ge.fillStyle = '#000'; ge.fillRect(0, 0, w, h);
    [[ge, 'rgba(255,255,255,.8)'], [g, 'rgba(255,255,255,.22)']].forEach(function (p) {
      var c = p[0]; c.strokeStyle = p[1]; c.lineWidth = 2;
      for (var i = 0; i <= 6; i++) { c.beginPath(); c.moveTo(i * w / 6, 0); c.lineTo(i * w / 6, h); c.stroke(); c.beginPath(); c.moveTo(0, i * h / 6); c.lineTo(w, i * h / 6); c.stroke(); }
    });
  }

  /* ---------- shared helpers for the newer builds ---------- */
  function rgba(r, g, b, a) { return 'rgba(' + (r | 0) + ',' + (g | 0) + ',' + (b | 0) + ',' + (a == null ? 1 : a) + ')'; }
  function speck(g, w, h, r, n, col) { for (var i = 0; i < n; i++) { g.fillStyle = col(r()); var s = 1 + r() * 2; g.fillRect(r() * w, r() * h, s, s); } }
  function crack(g, x, y, len, ang, r, depth) {
    g.beginPath(); g.moveTo(x, y);
    for (var i = 0; i < len; i++) { ang += (r() - 0.5) * 0.9; x += Math.cos(ang) * 9; y += Math.sin(ang) * 9; g.lineTo(x, y); }
    g.stroke();
    if (depth > 0 && r() < 0.6) crack(g, x, y, (len * 0.6) | 0, ang + (r() < 0.5 ? 0.9 : -0.9), r, depth - 1);
  }
  function blob(g, x, y, rad, col) {
    var gr = g.createRadialGradient(x, y, 0, x, y, rad);
    gr.addColorStop(0, col); gr.addColorStop(1, col.replace(/[\d.]+\)$/, '0)'));
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, rad, 0, 6.283); g.fill();
  }
  /* the same crack drawn on albedo and emissive canvases (seeded so both match) */
  function twinCrack(g, ge, x, y, len, ang, seed, gStyle, eLayers) {
    if (g) { g.strokeStyle = gStyle[0]; g.lineWidth = gStyle[1]; crack(g, x, y, len, ang, S.rng(seed), 2); }
    eLayers.forEach(function (L) {
      ge.strokeStyle = L[0]; ge.lineWidth = L[1]; ge.shadowColor = L[2] || 'transparent'; ge.shadowBlur = L[3] || 0;
      crack(ge, x, y, len, ang, S.rng(seed), 2);
    });
    ge.shadowBlur = 0;
  }

  /* ---------- frost: ice blocks with glowing fractures ---------- */
  function frostSide(g, w, h, r, ge) {
    g.fillStyle = '#5f8eb8'; g.fillRect(0, 0, w, h);
    ge.fillStyle = '#000'; ge.fillRect(0, 0, w, h);
    var x = 0, m = 3;
    parts(r, 4, w, 0.8).forEach(function (bw) {
      var gr = g.createLinearGradient(x, 0, x + bw, h);
      gr.addColorStop(0, '#eef9ff'); gr.addColorStop(0.5, '#a3d0f0'); gr.addColorStop(1, '#cfe9fb');
      g.fillStyle = gr; g.fillRect(x + m, m + 3, bw - 2 * m, h - 2 * m - 6);
      g.fillStyle = 'rgba(255,255,255,.6)'; g.fillRect(x + m, m + 3, bw - 2 * m, 4);
      g.fillStyle = 'rgba(30,70,110,.25)'; g.fillRect(x + bw - m - 4, m + 3, 4, h - 2 * m - 6);
      g.fillStyle = 'rgba(255,255,255,.28)';
      g.beginPath(); g.moveTo(x + m + bw * 0.15, h - 8); g.lineTo(x + m + bw * 0.35, 8); g.lineTo(x + m + bw * 0.45, 8); g.lineTo(x + m + bw * 0.25, h - 8); g.fill();
      x += bw;
    });
    for (var i = 0; i < 5; i++) {
      var sx = r() * w, sy = 14 + r() * (h - 28);
      twinCrack(g, ge, sx, sy, 5 + (r() * 5 | 0), r() * 6.28, (sx * 997) | 0, ['rgba(255,255,255,.75)', 1.2], [['#7fe8ff', 2, '#5fd0ff', 8]]);
    }
    speck(g, w, h, r, 900, function (v) { return 'rgba(255,255,255,' + (v * 0.5) + ')'; });
    for (var k = 0; k < 60; k++) blob(g, r() * w, 6 + r() * 6, 5 + r() * 8, 'rgba(255,255,255,.6)');   // rime along the lip
    // icicles under the lip
    for (var q = 0; q < 22; q++) {
      var ix = r() * w, il = 6 + r() * 16;
      g.fillStyle = 'rgba(240,250,255,.8)'; g.beginPath(); g.moveTo(ix - 3, 10); g.lineTo(ix + 3, 10); g.lineTo(ix, 10 + il); g.fill();
    }
    seams(g, w, h);
  }
  function frostTop(g, w, h, r, ge) {
    var gr = g.createLinearGradient(0, 0, w, h);
    gr.addColorStop(0, '#f4fbff'); gr.addColorStop(1, '#bfe0f6');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    ge.fillStyle = '#000'; ge.fillRect(0, 0, w, h);
    for (var i = 0; i < 5; i++) {
      var sx = r() * w, sy = r() * h;
      twinCrack(g, ge, sx, sy, 8, r() * 6.28, (sx * 31 + sy) | 0, ['rgba(120,180,220,.5)', 1.5], [['#7fe8ff', 1.5, '#5fd0ff', 6]]);
    }
    for (var k = 0; k < 40; k++) blob(g, r() * w, r() * h, 6 + r() * 14, 'rgba(255,255,255,.35)');
  }

  /* ---------- obsidian: basalt columns split by magma ---------- */
  function lavaSide(g, w, h, r, ge) {
    g.fillStyle = '#100c12'; g.fillRect(0, 0, w, h);
    ge.fillStyle = '#000'; ge.fillRect(0, 0, w, h);
    var x = 0;
    parts(r, 6, w, 0.9).forEach(function (bw) {
      var v = 34 + r() * 34;
      var gr = g.createLinearGradient(x, 0, x + bw, 0);
      gr.addColorStop(0, rgba(v + 18, v * 0.9 + 14, v + 22)); gr.addColorStop(0.35, rgba(v, v * 0.85, v * 0.95)); gr.addColorStop(1, rgba(v * 0.6, v * 0.5, v * 0.6));
      g.fillStyle = gr; g.fillRect(x + 2, 4, bw - 4, h - 8);
      g.fillStyle = 'rgba(190,170,230,.16)'; g.fillRect(x + bw * 0.3, 6, 2, h - 12);   // glassy sheen
      x += bw;
    });
    ge.lineCap = 'round';
    for (var i = 0; i < 5; i++) {
      var sx = r() * w, sy = r() * h;
      twinCrack(g, ge, sx, sy, 5 + (r() * 5 | 0), r() * 6.28, (sx * 13 + sy * 7) | 0, ['#3a1408', 3], [['#ff5a12', 5, '#ff3a00', 14], ['#ffd060', 1.6]]);
    }
    // ember glow seeping from the bed joint
    var eg = ge.createLinearGradient(0, h - 18, 0, h);
    eg.addColorStop(0, 'rgba(255,80,10,0)'); eg.addColorStop(1, 'rgba(255,100,20,.9)');
    ge.fillStyle = eg; ge.fillRect(0, h - 18, w, 18);
    g.fillStyle = 'rgba(120,40,10,.6)'; g.fillRect(0, h - 5, w, 2);
    seams(g, w, h);
  }
  function lavaTop(g, w, h, r, ge) {
    g.fillStyle = '#1c171f'; g.fillRect(0, 0, w, h);
    ge.fillStyle = '#000'; ge.fillRect(0, 0, w, h);
    for (var i = 0; i < 30; i++) blob(g, r() * w, r() * h, 8 + r() * 20, 'rgba(70,60,80,.4)');
    ge.lineCap = 'round';
    for (var k = 0; k < 5; k++) {
      var sx = r() * w, sy = r() * h;
      twinCrack(g, ge, sx, sy, 9, r() * 6.28, (sx * 19 + sy) | 0, ['#401808', 4], [['#ff5a12', 5, '#ff3a00', 12], ['#ffe080', 1.5]]);
    }
  }

  /* ---------- mainframe: rack units, drive bays and status lights ---------- */
  function circuitSide(g, w, h, r, ge) {
    g.fillStyle = '#10161a'; g.fillRect(0, 0, w, h);
    ge.fillStyle = '#000'; ge.fillRect(0, 0, w, h);
    // upper unit: a row of hot-swap drive bays
    var bayW = 32, y0 = 10, bh = 50;
    for (var b = 0; b < w / bayW; b++) {
      var bx = b * bayW;
      g.fillStyle = '#26323a'; g.fillRect(bx + 2, y0, bayW - 4, bh);
      g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(bx + 2, y0, bayW - 4, 2);
      g.fillStyle = '#0a0e10'; for (var s2 = 0; s2 < 5; s2++) g.fillRect(bx + 6, y0 + 8 + s2 * 6, bayW - 12, 2);
      g.fillStyle = '#4a5a64'; g.fillRect(bx + 8, y0 + bh - 12, bayW - 16, 5);   // pull handle
      var on = r(), col = on < 0.65 ? '#ffffff' : on < 0.85 ? '#ffd040' : '#000';
      if (col !== '#000') { ge.fillStyle = col; ge.fillRect(bx + 6, y0 + 3, 4, 3); }
      if (r() < 0.5) { ge.fillStyle = '#ffffff'; ge.fillRect(bx + 13, y0 + 3, 4, 3); }
      g.fillStyle = '#5a6a70'; g.fillRect(bx + 6, y0 + 3, 4, 3);
    }
    // lower unit: vent grille + a glowing status bar
    var y1 = 66;
    g.fillStyle = '#1c252b'; g.fillRect(0, y1, w, 44);
    g.fillStyle = 'rgba(255,255,255,.1)'; g.fillRect(0, y1, w, 2);
    for (var vx = 0; vx < w; vx += 8) for (var vy = y1 + 8; vy < y1 + 38; vy += 7) { g.fillStyle = '#05080a'; g.fillRect(vx + 2, vy, 4, 3); }
    for (var p = 0; p < 2; p++) {
      var px = 40 + p * 256 + r() * 60, pw = 90 + r() * 60;
      g.fillStyle = '#0a0f12'; g.fillRect(px - 4, y1 + 14, pw + 8, 14);
      ge.fillStyle = '#ffffff'; ge.shadowColor = '#ffffff'; ge.shadowBlur = 6;
      for (var seg = 0; seg < pw; seg += 9) if (r() < 0.8) ge.fillRect(px + seg, y1 + 18, 6, 6);
      ge.shadowBlur = 0;
    }
    // bus line along the floor joint
    g.fillStyle = '#2a3a40'; g.fillRect(0, h - 12, w, 6);
    ge.fillStyle = '#ffffff'; ge.shadowColor = '#ffffff'; ge.shadowBlur = 8; ge.fillRect(0, h - 10, w, 2); ge.shadowBlur = 0;
    for (var d = 0; d < 6; d++) { var dx = r() * w; ge.fillRect(dx, h - 12, 10, 6); }
    seams(g, w, h);
  }
  function circuitTop(g, w, h, r, ge) {
    g.fillStyle = '#0e1a1c'; g.fillRect(0, 0, w, h);
    ge.fillStyle = '#000'; ge.fillRect(0, 0, w, h);
    g.strokeStyle = '#24383a'; g.lineWidth = 2;
    ge.strokeStyle = '#ffffff'; ge.lineWidth = 1.5; ge.shadowColor = '#fff'; ge.shadowBlur = 5;
    for (var i = 0; i < 14; i++) {
      var x = (r() * 16 | 0) * 16, y = (r() * 16 | 0) * 16, lit = r() < 0.5;
      [g, lit ? ge : null].forEach(function (c) {
        if (!c) return;
        var xx = x, yy = y; c.beginPath(); c.moveTo(xx, yy);
        var rr = S.rng(i * 77 + 5);
        for (var k = 0; k < 4; k++) { if (rr() < 0.5) xx += (rr() < 0.5 ? -1 : 1) * 32; else yy += (rr() < 0.5 ? -1 : 1) * 32; c.lineTo(xx, yy); }
        c.stroke();
      });
    }
    ge.shadowBlur = 0;
    g.fillStyle = '#05080a'; g.fillRect(w / 2 - 40, h / 2 - 40, 80, 80);
    ge.globalAlpha = 0.9; ge.strokeStyle = '#ffffff'; ge.lineWidth = 2; ge.strokeRect(w / 2 - 34, h / 2 - 34, 68, 68); ge.globalAlpha = 1;
  }

  /* ---------- jade: carved jade with gold bands ---------- */
  function goldBand(g, y, w, bh) {
    var gr = g.createLinearGradient(0, y, 0, y + bh);
    gr.addColorStop(0, '#fff0b0'); gr.addColorStop(0.45, '#e2b04a'); gr.addColorStop(1, '#8a5a1a');
    g.fillStyle = gr; g.fillRect(0, y, w, bh);
  }
  function jadeSide(g, w, h, r) {
    var gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#5fc08e'); gr.addColorStop(1, '#1f6e4c');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for (var i = 0; i < 40; i++) blob(g, r() * w, r() * h, 10 + r() * 30, r() < 0.5 ? 'rgba(190,255,215,.25)' : 'rgba(10,60,35,.28)');
    goldBand(g, 0, w, 14); goldBand(g, h - 14, w, 14);
    var pw = w / 4;
    for (var p = 0; p < 4; p++) {
      var x0 = p * pw + 12, y0 = 24, x1 = (p + 1) * pw - 12, y1 = h - 24;
      g.strokeStyle = 'rgba(5,40,25,.55)'; g.lineWidth = 3; g.strokeRect(x0, y0, x1 - x0, y1 - y0);
      g.strokeStyle = 'rgba(200,255,225,.35)'; g.lineWidth = 1.5; g.strokeRect(x0 + 2, y0 + 2, x1 - x0, y1 - y0);
      g.strokeStyle = 'rgba(240,200,110,.85)'; g.lineWidth = 2.5; g.beginPath();
      var cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, s = 14;
      g.moveTo(cx - s * 2, cy + s); g.lineTo(cx - s * 2, cy - s); g.lineTo(cx, cy - s); g.lineTo(cx, cy + s * 0.3);
      g.lineTo(cx - s, cy + s * 0.3); g.lineTo(cx - s, cy - s * 0.3);
      g.moveTo(cx + s * 2, cy - s); g.lineTo(cx + s * 2, cy + s); g.lineTo(cx, cy + s);
      g.stroke();
    }
    shade(g, 0, 0, w, h, 0.15, 0.25);
  }
  function jadeTop(g, w, h, r) {
    g.fillStyle = '#3f9e72'; g.fillRect(0, 0, w, h);
    for (var i = 0; i < 30; i++) blob(g, r() * w, r() * h, 12 + r() * 30, r() < 0.5 ? 'rgba(190,255,215,.25)' : 'rgba(10,60,35,.3)');
    g.strokeStyle = '#e2b04a'; g.lineWidth = 6; g.strokeRect(10, 10, w - 20, h - 20);
    g.strokeStyle = 'rgba(240,200,110,.6)'; g.lineWidth = 2; g.beginPath(); g.arc(w / 2, h / 2, w * 0.28, 0, 6.283); g.stroke();
    g.beginPath(); g.arc(w / 2, h / 2, w * 0.12, 0, 6.283); g.stroke();
  }

  /* ---------- sakura: plaster, vermilion posts, tiled eave, blossom ---------- */
  function petals(g, w, h, r, n) {
    for (var i = 0; i < n; i++) {
      g.save(); g.translate(r() * w, r() * h); g.rotate(r() * 6.28);
      g.fillStyle = r() < 0.5 ? '#ffb7cf' : '#ffd3e2';
      g.beginPath(); g.ellipse(0, 0, 4 + r() * 2, 2.4, 0, 0, 6.283); g.fill(); g.restore();
    }
  }
  function sakuraSide(g, w, h, r) {
    g.fillStyle = '#fbf6ee'; g.fillRect(0, 0, w, h);
    speck(g, w, h, r, 700, function (v) { return 'rgba(140,110,90,' + v * 0.12 + ')'; });
    // charcoal tiled eave with round tile ends
    g.fillStyle = '#2e3236'; g.fillRect(0, 0, w, 18);
    for (var t = 0; t < 32; t++) {
      g.fillStyle = '#4a5056'; g.beginPath(); g.arc(t * 16 + 8, 16, 6, 0, 6.283); g.fill();
      g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(t * 16 + 4, 11, 5, 2);
    }
    g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, 22, w, 4);
    g.fillStyle = '#b5302a'; g.fillRect(0, 24, w, 8);                        // vermilion lintel
    g.fillStyle = '#b5302a'; g.fillRect(0, h - 12, w, 9);                    // sill beam
    g.fillStyle = 'rgba(255,255,255,.22)'; g.fillRect(0, 24, w, 2); g.fillRect(0, h - 12, w, 2);
    [0, w / 2, w].forEach(function (px) {
      g.fillStyle = '#a82a24'; g.fillRect(px - 9, 24, 18, h - 27);
      g.fillStyle = 'rgba(255,255,255,.2)'; g.fillRect(px - 9, 24, 3, h - 27);
      g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(px + 6, 24, 3, h - 27);
    });
    // one round moon window and one lattice screen per pair of bays
    var mx = w / 4, my = 72;
    g.fillStyle = '#5a1e18'; g.beginPath(); g.arc(mx, my, 28, 0, 6.283); g.fill();
    g.fillStyle = '#f0e0c0'; g.beginPath(); g.arc(mx, my, 24, 0, 6.283); g.fill();
    g.strokeStyle = '#5a1e18'; g.lineWidth = 2;
    for (var k = -2; k <= 2; k++) { g.beginPath(); g.moveTo(mx + k * 9, my - 24); g.lineTo(mx + k * 9, my + 24); g.stroke(); g.beginPath(); g.moveTo(mx - 24, my + k * 9); g.lineTo(mx + 24, my + k * 9); g.stroke(); }
    var lx = w * 3 / 4;
    g.fillStyle = '#f0e0c0'; g.fillRect(lx - 40, 44, 80, 62);
    g.strokeStyle = '#5a1e18'; g.lineWidth = 2.5; g.strokeRect(lx - 40, 44, 80, 62);
    g.lineWidth = 1.6;
    for (var q = 1; q < 6; q++) { g.beginPath(); g.moveTo(lx - 40 + q * 13.3, 44); g.lineTo(lx - 40 + q * 13.3, 106); g.stroke(); }
    for (var q2 = 1; q2 < 4; q2++) { g.beginPath(); g.moveTo(lx - 40, 44 + q2 * 15.5); g.lineTo(lx + 40, 44 + q2 * 15.5); g.stroke(); }
    // blossom sprays hanging from the eave
    for (var b = 0; b < 30; b++) {
      var bx = r() * w, bd = bx % (w / 2); if (bd < 12 || bd > w / 2 - 12) continue;
      blob(g, bx, 26 + r() * 10, 6 + r() * 8, 'rgba(255,160,195,.85)');
    }
    petals(g, w, h, r, 30);
  }
  function sakuraTop(g, w, h, r) {
    g.fillStyle = '#d8c290'; g.fillRect(0, 0, w, h);
    for (var j = 0; j < 4; j++) {
      g.fillStyle = j % 2 ? '#cfb680' : '#dcc898'; g.fillRect(0, j * h / 4, w, h / 4);
      g.fillStyle = 'rgba(80,50,20,.35)'; g.fillRect(0, j * h / 4, w, 2);
      for (var k = 0; k < 40; k++) { g.fillStyle = 'rgba(120,90,40,.15)'; g.fillRect(0, j * h / 4 + 3 + k * 1.5, w, 0.6); }
    }
    g.strokeStyle = '#7a2a22'; g.lineWidth = 8; g.strokeRect(4, 4, w - 8, h - 8);
    petals(g, w, h, r, 70);
  }

  /* ---------- gilded vault: stacked bullion ---------- */
  function goldSide(g, w, h, r) {
    g.fillStyle = '#3a2408'; g.fillRect(0, 0, w, h);
    var rows = 2, rh = (h - 8) / rows;
    for (var j = 0; j < rows; j++) {
      var bw = 86, x = j ? -bw / 2 : 0;
      while (x < w) {
        var y = 4 + j * rh, ins = 10;
        var gr = g.createLinearGradient(0, y, 0, y + rh);
        gr.addColorStop(0, '#fffbe0'); gr.addColorStop(0.22, '#ffd870'); gr.addColorStop(0.65, '#e0a838'); gr.addColorStop(1, '#9a6618');
        g.fillStyle = gr; g.beginPath();
        g.moveTo(x + 3, y + rh - 3); g.lineTo(x + ins, y + 4); g.lineTo(x + bw - ins, y + 4); g.lineTo(x + bw - 3, y + rh - 3); g.fill();
        g.fillStyle = 'rgba(255,255,240,.75)'; g.fillRect(x + ins + 3, y + 6, bw - 2 * ins - 6, 3);
        // stamped cartouche
        g.strokeStyle = 'rgba(110,65,10,.6)'; g.lineWidth = 1.5; g.strokeRect(x + bw / 2 - 18, y + rh * 0.36, 36, rh * 0.34);
        g.fillStyle = 'rgba(110,65,10,.5)'; g.fillRect(x + bw / 2 - 12, y + rh * 0.46, 24, 2.5); g.fillRect(x + bw / 2 - 8, y + rh * 0.56, 16, 2);
        x += bw;
      }
    }
    speck(g, w, h, r, 500, function (v) { return 'rgba(255,255,230,' + v * 0.35 + ')'; });
    // a few hard glints
    for (var k = 0; k < 8; k++) {
      var gx = r() * w, gy = 8 + r() * (h - 16);
      g.fillStyle = 'rgba(255,255,255,.9)'; g.fillRect(gx - 5, gy - 0.5, 10, 1); g.fillRect(gx - 0.5, gy - 5, 1, 10);
    }
    seams(g, w, h);
  }
  function goldTop(g, w, h, r) {
    var gr = g.createLinearGradient(0, 0, w, h);
    gr.addColorStop(0, '#ffe9a0'); gr.addColorStop(0.5, '#e6b448'); gr.addColorStop(1, '#b98428');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for (var j = 0; j < 4; j++) {
      g.fillStyle = 'rgba(110,70,15,.45)'; g.fillRect(0, j * h / 4, w, 3);
      g.fillStyle = 'rgba(255,250,220,.5)'; g.fillRect(0, j * h / 4 + 3, w, 2);
    }
    speck(g, w, h, r, 400, function (v) { return 'rgba(255,255,230,' + v * 0.4 + ')'; });
  }

  /* ---------- sugar rush: layered cake with drip icing ---------- */
  var SPRINK = ['#ff4f8a', '#4fc8ff', '#ffd23f', '#6be06b', '#a06bff', '#ff8f3f'];
  function candySide(g, w, h, r) {
    g.fillStyle = '#f2d6a8'; g.fillRect(0, 0, w, h);
    speck(g, w, h, r, 900, function (v) { return 'rgba(150,100,50,' + (0.15 + v * 0.2) + ')'; });
    g.fillStyle = '#fffaf2'; g.fillRect(0, h * 0.6, w, 12);
    g.fillStyle = 'rgba(200,60,90,.85)'; g.fillRect(0, h * 0.6 + 12, w, 5);
    g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(0, 0); g.lineTo(w, 0); g.lineTo(w, 30);
    for (var x = w; x >= 0; x -= 16) {
      var dl = r() < 0.35 ? 18 + r() * 30 : 4 + r() * 6;
      g.lineTo(x, 30); g.quadraticCurveTo(x - 3, 30 + dl, x - 8, 30 + dl); g.quadraticCurveTo(x - 13, 30 + dl, x - 16, 30);
    }
    g.closePath(); g.fill();
    g.fillStyle = 'rgba(255,255,255,.9)'; g.fillRect(0, 4, w, 4);
    for (var i = 0; i < 110; i++) {
      g.save(); g.translate(r() * w, 6 + r() * 24); g.rotate(r() * 6.28);
      g.fillStyle = SPRINK[(r() * SPRINK.length) | 0]; g.fillRect(-4, -1.3, 8, 2.6); g.restore();
    }
    shade(g, 0, 0, w, h, 0.1, 0.22);
  }
  function candyTop(g, w, h, r) {
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h);
    for (var i = 0; i < 26; i++) blob(g, r() * w, r() * h, 12 + r() * 20, 'rgba(230,220,230,.6)');
    for (var k = 0; k < 260; k++) {
      g.save(); g.translate(r() * w, r() * h); g.rotate(r() * 6.28);
      g.fillStyle = SPRINK[(r() * SPRINK.length) | 0]; g.fillRect(-4, -1.3, 8, 2.6); g.restore();
    }
  }

  /* ---------- clockwork: brass plate, iron girders, gears ---------- */
  function gear(g, cx, cy, rad, teeth, col, hi) {
    g.save(); g.translate(cx, cy);
    g.fillStyle = col; g.beginPath();
    for (var i = 0; i < teeth * 2; i++) {
      var a = i / (teeth * 2) * 6.283, rr = i % 2 ? rad : rad * 0.82, a2 = (i + 1) / (teeth * 2) * 6.283;
      g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); g.lineTo(Math.cos(a2) * rr, Math.sin(a2) * rr);
    }
    g.closePath(); g.fill();
    g.strokeStyle = hi; g.lineWidth = 2; g.beginPath(); g.arc(0, 0, rad * 0.6, 0, 6.283); g.stroke();
    g.fillStyle = 'rgba(40,25,10,.8)'; g.beginPath(); g.arc(0, 0, rad * 0.18, 0, 6.283); g.fill();
    for (var s = 0; s < 4; s++) { g.rotate(1.5708); g.fillStyle = 'rgba(40,25,10,.45)'; g.fillRect(rad * 0.22, -3, rad * 0.34, 6); }
    g.restore();
  }
  function rivet(g, x, y, rr) {
    g.fillStyle = '#3a2a14'; g.beginPath(); g.arc(x, y, rr, 0, 6.283); g.fill();
    g.fillStyle = 'rgba(255,240,200,.8)'; g.beginPath(); g.arc(x - rr * 0.3, y - rr * 0.3, rr * 0.4, 0, 6.283); g.fill();
  }
  function brassSide(g, w, h, r) {
    var gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#fff0c0'); gr.addColorStop(0.5, '#e8c078'); gr.addColorStop(1, '#b88a48');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    // recessed dark windows with big turning gears behind them
    [w / 4, w * 3 / 4].forEach(function (cx, i) {
      g.fillStyle = '#2a1c10'; g.beginPath(); g.arc(cx, 66, 40, 0, 6.283); g.fill();
      gear(g, cx - 8, 70, 34, 12, '#8a5a24', 'rgba(255,220,150,.6)');
      gear(g, cx + 22, 48, 16, 8, '#a8743a', 'rgba(255,220,150,.6)');
      g.strokeStyle = '#6a4818'; g.lineWidth = 6; g.beginPath(); g.arc(cx, 66, 41, 0, 6.283); g.stroke();
      g.strokeStyle = 'rgba(255,240,200,.6)'; g.lineWidth = 1.5; g.beginPath(); g.arc(cx, 66, 44, Math.PI * 1.1, Math.PI * 1.9); g.stroke();
      for (var k = 0; k < 8; k++) { var a = k / 8 * 6.283; rivet(g, cx + Math.cos(a) * 41, 66 + Math.sin(a) * 41, 2.6); }
    });
    // iron girder posts between bays
    [0, w / 2, w].forEach(function (px) {
      g.fillStyle = '#3c3a38'; g.fillRect(px - 10, 0, 20, h);
      g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(px - 10, 0, 2, h);
      for (var k = 0; k < 5; k++) rivet(g, px, 14 + k * 24, 2.4);
    });
    // iron cornice band and copper steam pipe
    g.fillStyle = '#3c3a38'; g.fillRect(0, 0, w, 12); g.fillStyle = 'rgba(255,255,255,.2)'; g.fillRect(0, 1, w, 1.5);
    for (var q = 0; q < 20; q++) rivet(g, q * 26 + 13, 6, 2.2);
    g.fillStyle = '#b8643a'; g.fillRect(0, h - 14, w, 8); g.fillStyle = 'rgba(255,200,160,.6)'; g.fillRect(0, h - 14, w, 2);
    g.fillStyle = 'rgba(60,25,10,.5)'; g.fillRect(0, h - 8, w, 2);
    for (var c = 0; c < 4; c++) { g.fillStyle = '#8a4a28'; g.fillRect(c * 128 + 60, h - 16, 10, 12); }
    speck(g, w, h, r, 600, function (v) { return 'rgba(60,40,10,' + v * 0.22 + ')'; });
    seams(g, w, h);
  }
  function brassTop(g, w, h, r) {
    var gr = g.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w * 0.7);
    gr.addColorStop(0, '#f0d498'); gr.addColorStop(1, '#a87a3a');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    gear(g, w / 2, h / 2, w * 0.36, 16, 'rgba(120,80,30,.45)', 'rgba(255,230,170,.55)');
    gear(g, w * 0.15, h * 0.15, 28, 9, 'rgba(150,95,40,.5)', 'rgba(255,230,170,.5)');
    gear(g, w * 0.85, h * 0.82, 32, 10, 'rgba(150,95,40,.5)', 'rgba(255,230,170,.5)');
  }

  /* ---------- overgrown ruin: old stone, moss and ivy ---------- */
  function ruinSide(g, w, h, r) {
    g.fillStyle = '#4c524a'; g.fillRect(0, 0, w, h);
    var x = 0, m = 3;
    parts(r, 5, w, 0.8).forEach(function (bw) {
      var v = 120 + r() * 40;
      g.fillStyle = rgba(v, v * 1.02, v * 0.94); g.fillRect(x + m, m + 3, bw - 2 * m, h - 2 * m - 6);
      shade(g, x + m, m + 3, bw - 2 * m, h - 2 * m - 6, 0.12, 0.3);
      if (r() < 0.5) { g.fillStyle = 'rgba(30,30,28,.5)'; g.beginPath(); g.moveTo(x + bw - 6, 6); g.lineTo(x + bw - 22, 6); g.lineTo(x + bw - 6, 30); g.fill(); }
      x += bw;
    });
    speck(g, w, h, r, 1600, function (v) { return 'rgba(' + (40 + v * 160 | 0) + ',' + (40 + v * 160 | 0) + ',' + (40 + v * 150 | 0) + ',.18)'; });
    for (var i = 0; i < 70; i++) blob(g, r() * w, 4 + r() * 14, 6 + r() * 12, r() < 0.5 ? 'rgba(92,150,48,.85)' : 'rgba(60,112,40,.8)');
    for (var v2 = 0; v2 < 5; v2++) {
      var vx = r() * w, vy = 8, len = 40 + r() * 70;
      g.strokeStyle = 'rgba(50,80,30,.9)'; g.lineWidth = 2; g.beginPath(); g.moveTo(vx, vy);
      for (var s = 0; s < len; s += 6) { vx += (r() - 0.5) * 5; g.lineTo(vx, vy + s); }
      g.stroke();
      for (var lf = 0; lf < len; lf += 9) {
        g.fillStyle = r() < 0.5 ? '#5f9a38' : '#3f7a2c';
        g.beginPath(); g.ellipse(vx + (r() - 0.5) * 10, vy + lf, 4, 3, r() * 3, 0, 6.283); g.fill();
      }
    }
    // a few tiny wildflowers in the moss
    for (var f = 0; f < 14; f++) { g.fillStyle = r() < 0.5 ? '#fff4c0' : '#f0b0d0'; g.beginPath(); g.arc(r() * w, 6 + r() * 10, 1.8, 0, 6.283); g.fill(); }
    seams(g, w, h);
  }
  function ruinTop(g, w, h, r) {
    g.fillStyle = '#5a6056'; g.fillRect(0, 0, w, h);
    var rh = h / 3;
    for (var j = 0; j < 3; j++) {
      var x = 0;
      parts(r, 2 + ((r() * 2) | 0), w, 0.6).forEach(function (bw) {
        var v = 120 + r() * 40; g.fillStyle = rgba(v, v * 1.02, v * 0.94); g.fillRect(x + 3, j * rh + 3, bw - 6, rh - 6); x += bw;
      });
    }
    for (var i = 0; i < 60; i++) blob(g, r() * w, r() * h, 8 + r() * 20, r() < 0.5 ? 'rgba(92,150,48,.7)' : 'rgba(60,112,40,.65)');
  }

  var DRAW = {
    stone: [stoneSide, stoneTop], timber: [timberSide, timberTop], brick: [brickSide, brickTop],
    marble: [marbleSide, marbleTop], glass: [glassSide, glassTop], neon: [neonSide, neonTop],
    frost: [frostSide, frostTop], lava: [lavaSide, lavaTop], circuit: [circuitSide, circuitTop],
    jade: [jadeSide, jadeTop], sakura: [sakuraSide, sakuraTop], gold: [goldSide, goldTop],
    candy: [candySide, candyTop], brass: [brassSide, brassTop], ruins: [ruinSide, ruinTop]
  };

  T.canvases = function (th) {
    if (canv[th.id]) return canv[th.id];
    var r = S.rng(S.hash(th.id));
    var side = cv(SW, SH), top = cv(TS, TS), emis = !!th.glow;
    var sideE = emis ? cv(SW, SH) : null, topE = emis ? cv(TS, TS) : null;
    var d = DRAW[th.kind] || DRAW.stone;
    d[0](side.getContext('2d'), SW, SH, r, sideE && sideE.getContext('2d'));
    d[1](top.getContext('2d'), TS, TS, r, topE && topE.getContext('2d'));
    canv[th.id] = { side: side, top: top, sideE: sideE, topE: topE, url: null };
    return canv[th.id];
  };

  /* data URL of a side texture for the build cards (emissive composited on top) */
  T.preview = function (th) {
    var c = T.canvases(th);
    if (c.url !== null) return c.url;
    try {
      var p = cv(256, 64), g = p.getContext('2d');
      g.drawImage(c.side, 0, 0, 256, 64);
      if (c.sideE) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = th.glow.preview || 0.5; g.drawImage(c.sideE, 0, 0, 256, 64); }
      c.url = p.toDataURL('image/png');
    } catch (e) { c.url = ''; }
    return c.url;
  };

  function mkTex(c) {
    var t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = (S.world && S.world.maxAniso) || 1;
    return t;
  }

  /* th.glow: { col: colour | 'palette', top: also light the top face, mode: 'night' | 'pulse' | 'always',
                base / night / amp / freq for 'always', preview: card blend } */
  T.kit = function (th) {
    if (kits[th.id]) return kits[th.id];
    var c = T.canvases(th);
    var sT = mkTex(c.side), tT = mkTex(c.top);
    var sE = c.sideE ? mkTex(c.sideE) : null, tE = c.topE ? mkTex(c.topE) : null;
    var neon = th.kind === 'neon', glass = th.kind === 'glass', gl = th.glow || null;
    var emis = [], all = [];
    var mats = th.palette.map(function (col) {
      var base = { color: new THREE.Color(neon ? '#ffffff' : col), roughness: th.rough, metalness: th.metal };
      var side = new THREE.MeshStandardMaterial(Object.assign({ map: sT }, base));
      var top = new THREE.MeshStandardMaterial(Object.assign({ map: tT }, base));
      if (sE) {
        var ec = gl.col === 'palette' ? col : gl.col;
        side.emissiveMap = sE; top.emissiveMap = tE;
        side.emissive.set(ec); top.emissive.set(gl.top ? ec : '#000000');
        side.emissiveIntensity = top.emissiveIntensity = 0.2;
        emis.push(side); if (gl.top) emis.push(top);
      }
      all.push(side, top);
      return [side, top];
    });
    var lantern = new THREE.SpriteMaterial({
      map: T.glow(), color: new THREE.Color(th.lantern), blending: THREE.AdditiveBlending,
      transparent: true, depthWrite: false, opacity: 0
    });
    /* emissive strength for this build at time t (night 0..1) */
    var glowAt = function (t, night, menu) {
      if (!gl) return 0;
      if (gl.mode === 'pulse') return 1.05 + 0.25 * Math.sin(t * 2.2);
      if (gl.mode === 'always') return gl.base + night * (gl.night || 0) + (gl.amp || 0) * Math.sin(t * (gl.freq || 1.5)) * (0.7 + 0.3 * Math.sin(t * 3.7)) + (menu ? 0.2 : 0);
      return 0.12 + night * 1.15 + (menu ? 0.4 : 0);
    };
    kits[th.id] = { theme: th, mats: mats, emissive: emis, glass: glass, neon: neon, lantern: lantern, all: all, glowAt: glowAt };
    return kits[th.id];
  };
  T.allKits = function () { return Object.keys(kits).map(function (k) { return kits[k]; }); };

  /* Box with world-scaled UVs so cut slabs do not stretch their texture.
     Face order: px, nx, py, ny, pz, nz (4 verts each). Material slots: 0 = sides, 1 = top/bottom. */
  T.boxGeo = function (w, h, d, uoff) {
    var g = new THREE.BoxGeometry(w, h, d);
    var uv = g.attributes.uv;
    for (var i = 0; i < uv.count; i++) {
      var f = i >> 2, u = uv.getX(i), v = uv.getY(i);
      if (f === 2 || f === 3) { u = u * w / 3 + uoff; v = v * d / 3 + uoff * 0.7; }
      else { u = u * (f < 2 ? d : w) / 2 + uoff; }
      uv.setXY(i, u, v);
    }
    uv.needsUpdate = true;
    // regroup faces so the four sides share one draw call and top+bottom share another
    var src = g.index.array, ni = [];
    [0, 1, 4, 5, 2, 3].forEach(function (f) { for (var j = 0; j < 6; j++) ni.push(src[f * 6 + j]); });
    g.setIndex(ni); g.clearGroups(); g.addGroup(0, 24, 0); g.addGroup(24, 12, 1);
    return g;
  };

  /* Soft white sprites are built from pure math into a DataTexture (RGB fixed at white, only alpha varies).
     Canvas-made textures pick up per-pixel RGB noise on privacy-hardened mobile browsers (Safari private,
     Brave, Samsung), which showed as coloured dots drifting with the clouds. */
  function alphaTex(w, h, alphaAt) {
    var d = new Uint8Array(w * h * 4);
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
      var i = ((h - 1 - y) * w + x) * 4; // row 0 of data = bottom of the image (no flipY)
      d[i] = d[i + 1] = d[i + 2] = 255;
      d[i + 3] = Math.round(Math.max(0, Math.min(1, alphaAt(x + 0.5, y + 0.5))) * 255);
    }
    var t = new THREE.DataTexture(d, w, h, THREE.RGBAFormat);
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
    t.needsUpdate = true;
    return t;
  }
  function stops(t, st) { // piecewise-linear alpha over [[pos, a], ...]
    if (t <= st[0][0]) return st[0][1];
    for (var k = 1; k < st.length; k++) if (t <= st[k][0]) {
      var u = (t - st[k - 1][0]) / (st[k][0] - st[k - 1][0]); return st[k - 1][1] + (st[k][1] - st[k - 1][1]) * u;
    }
    return st[st.length - 1][1];
  }

  T.glow = function () {
    if (glowT) return glowT;
    var GS = [[0, 1], [0.25, 0.55], [0.6, 0.12], [1, 0]];
    glowT = alphaTex(64, 64, function (x, y) { return stops(Math.hypot(x - 32, y - 32) / 32, GS); });
    return glowT;
  };

  T.cloud = function () {
    if (cloudT) return cloudT;
    var r = S.rng(77), puffs = [], CS = [[0, 0.55], [0.6, 0.25], [1, 0]];
    for (var i = 0; i < 22; i++) {
      var x = 40 + r() * 176, y = 70 - Math.sin((x - 40) / 176 * Math.PI) * (18 + r() * 22) + r() * 10, rad = 18 + r() * 26;
      puffs.push([x, y, rad]);
    }
    cloudT = alphaTex(256, 128, function (px, py) {
      var a = 0;
      for (var k = 0; k < puffs.length; k++) { // source-over compositing of each puff
        var p = puffs[k], dd = Math.hypot(px - p[0], py - p[1]) / p[2];
        if (dd < 1) { var s = stops(dd, CS); a = s + a * (1 - s); }
      }
      if (py > 70) a *= 1 - Math.min(1, (py - 70) / 58); // fade the underside
      return a;
    });
    return cloudT;
  };
})(SS);

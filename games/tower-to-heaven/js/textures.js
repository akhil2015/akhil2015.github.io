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
    g.fillStyle = grey(92); g.fillRect(0, 0, w, top);
    g.fillStyle = 'rgba(255,255,255,.16)'; g.fillRect(0, top - 2, w, 2);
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
  function brickSide(g, w, h, r) {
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
      gr.addColorStop(0, '#9cc8e0'); gr.addColorStop(0.5, '#4f7e9c'); gr.addColorStop(1, '#2c4c64');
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
    g.fillStyle = '#6a7884'; g.fillRect(0, h - bot, w, bot - 3);
    g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(0, h - bot, w, 2);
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

  var DRAW = {
    stone: [stoneSide, stoneTop], timber: [timberSide, timberTop], brick: [brickSide, brickTop],
    marble: [marbleSide, marbleTop], glass: [glassSide, glassTop], neon: [neonSide, neonTop]
  };

  T.canvases = function (th) {
    if (canv[th.id]) return canv[th.id];
    var r = S.rng(S.hash(th.id));
    var side = cv(SW, SH), top = cv(TS, TS), emis = th.kind === 'glass' || th.kind === 'neon';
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
      if (c.sideE) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = th.kind === 'glass' ? 0.6 : 0.5; g.drawImage(c.sideE, 0, 0, 256, 64); }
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

  T.kit = function (th) {
    if (kits[th.id]) return kits[th.id];
    var c = T.canvases(th);
    var sT = mkTex(c.side), tT = mkTex(c.top);
    var sE = c.sideE ? mkTex(c.sideE) : null, tE = c.topE ? mkTex(c.topE) : null;
    var neon = th.kind === 'neon', glass = th.kind === 'glass';
    var emis = [], all = [];
    var mats = th.palette.map(function (col) {
      var base = { color: new THREE.Color(neon ? '#ffffff' : col), roughness: th.rough, metalness: th.metal };
      var side = new THREE.MeshStandardMaterial(Object.assign({ map: sT }, base));
      var top = new THREE.MeshStandardMaterial(Object.assign({ map: tT }, base));
      if (sE) {
        side.emissiveMap = sE; top.emissiveMap = tE;
        side.emissive.set(neon ? col : '#ffffff'); top.emissive.set(neon ? col : '#000000');
        side.emissiveIntensity = top.emissiveIntensity = neon ? 1.2 : 0.2;
        emis.push(side); if (neon) emis.push(top);
      }
      all.push(side, top);
      return [side, top];
    });
    var lantern = new THREE.SpriteMaterial({
      map: T.glow(), color: new THREE.Color(th.lantern), blending: THREE.AdditiveBlending,
      transparent: true, depthWrite: false, opacity: 0
    });
    kits[th.id] = { theme: th, mats: mats, emissive: emis, glass: glass, neon: neon, lantern: lantern, all: all };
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

  T.glow = function () {
    if (glowT) return glowT;
    var c = cv(64, 64), g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,255,255,.55)');
    r.addColorStop(0.6, 'rgba(255,255,255,.12)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, 64, 64);
    glowT = new THREE.CanvasTexture(c);
    return glowT;
  };

  T.cloud = function () {
    if (cloudT) return cloudT;
    var c = cv(256, 128), g = c.getContext('2d'), r = S.rng(77);
    for (var i = 0; i < 22; i++) {
      var x = 40 + r() * 176, y = 70 - Math.sin((x - 40) / 176 * Math.PI) * (18 + r() * 22) + r() * 10, rad = 18 + r() * 26;
      var gr = g.createRadialGradient(x, y, 0, x, y, rad);
      gr.addColorStop(0, 'rgba(255,255,255,.55)'); gr.addColorStop(0.6, 'rgba(255,255,255,.25)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
    var fade = g.createLinearGradient(0, 70, 0, 128);
    g.globalCompositeOperation = 'destination-out';
    fade.addColorStop(0, 'rgba(0,0,0,0)'); fade.addColorStop(1, 'rgba(0,0,0,1)');
    g.fillStyle = fade; g.fillRect(0, 70, 256, 58);
    cloudT = new THREE.CanvasTexture(c);
    return cloudT;
  };
})(SS);

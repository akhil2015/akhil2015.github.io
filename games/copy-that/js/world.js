/* Heat Trail — world: procedural textures, materials, buildings, props, rain, city maps */
(function (HT) {
  const W = HT.world = {};
  const rand = HT.rand;

  function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t; }

  /* soft white sprites built from maths (RGB fixed white, only alpha varies): canvas-made versions pick up
     per-pixel colour noise on privacy-hardened phone browsers, which showed as RGB dots in fog/steam/glows */
  W.alphaTex = function (w, h, alphaAt) {
    const d = new Uint8Array(w * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = ((h - 1 - y) * w + x) * 4; d[i] = d[i + 1] = d[i + 2] = 255; d[i + 3] = Math.round(Math.max(0, Math.min(1, alphaAt(x + .5, y + .5))) * 255); }
    const t = new THREE.DataTexture(d, w, h, THREE.RGBAFormat); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
  };
  W.ramp = (t, st) => { if (t <= st[0][0]) return st[0][1]; for (let k = 1; k < st.length; k++) if (t <= st[k][0]) { const u = (t - st[k - 1][0]) / (st[k][0] - st[k - 1][0]); return st[k - 1][1] + (st[k][1] - st[k - 1][1]) * u; } return st[st.length - 1][1]; };
  W.glowTex = W.alphaTex(64, 64, (x, y) => W.ramp(Math.hypot(x - 32, y - 32) / 32, [[0, 1], [.3, .4], [1, 0]]));
  W.poolTex = W.alphaTex(64, 64, (x, y) => W.ramp(Math.hypot(x - 32, y - 32) / 32, [[0, .9], [.5, .35], [1, 0]]));
  W.asphaltTex = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#242833'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) { const v = 30 + Math.random() * 26 | 0; g.fillStyle = 'rgb(' + v + ',' + (v + 2) + ',' + (v + 8) + ')'; g.fillRect(Math.random() * w, Math.random() * h, 1.5, 1.5); }
    for (let i = 0; i < 8; i++) { g.fillStyle = 'rgba(40,60,90,.18)'; g.beginPath(); g.ellipse(Math.random() * w, Math.random() * h, 10 + Math.random() * 26, 6 + Math.random() * 14, Math.random() * 3, 0, 7); g.fill(); }
  });
  W.asphaltTex.wrapS = W.asphaltTex.wrapT = THREE.RepeatWrapping;
  W.walkTex = canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#262b38'; g.fillRect(0, 0, w, h); g.strokeStyle = '#22262f'; g.lineWidth = 1.5;
    for (let i = 0; i <= w; i += 64) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, h); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(w, i); g.stroke(); }
  });
  W.walkTex.wrapS = W.walkTex.wrapT = THREE.RepeatWrapping;
  W.crossTex = canvasTex(64, 64, (g) => { g.clearRect(0, 0, 64, 64); g.fillStyle = 'rgba(235,235,225,.75)'; for (let x = 4; x < 64; x += 12) g.fillRect(x, 0, 6, 64); });

  function winTex(style) {
    return canvasTex(128, 256, (g, w, h) => {
      const base = ['#141a28', '#1a1622', '#121c22', '#1c1a1a'][style % 4];
      g.fillStyle = base; g.fillRect(0, 0, w, h);
      const cols = style % 2 ? 6 : 5, rows = 13, cw = w / cols, rh = h / rows;
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        const lit = Math.random(), x = c * cw + cw * .18, y = r * rh + rh * .2, ww = cw * .64, hh = rh * .55;
        g.fillStyle = lit < .3 ? (Math.random() < .7 ? '#ffd27a' : (Math.random() < .5 ? '#9fe3ff' : '#ffb0d0')) : (lit < .38 ? '#3a4058' : '#07090f');
        g.fillRect(x, y, ww, hh);
        if (lit < .3 && Math.random() < .3) { g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(x, y, ww * .5, hh); }
      }
      g.fillStyle = 'rgba(255,255,255,.04)'; for (let c = 0; c <= cols; c++) g.fillRect(c * cw - 1, 0, 2, h);
    });
  }
  W.sideMats = [0, 1, 2, 3, 4, 5].map(s => { const t = winTex(s); return new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: '#ffffff', emissiveIntensity: .95, roughness: .75, metalness: .1 }); });
  W.roofMats = ['#2a2f3d', '#3a2f2c', '#2c3530', '#34303e', '#1f2633'].map(c => { const t = canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = c; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) { g.fillStyle = 'rgba(255,255,255,' + (Math.random() * .06) + ')'; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
    g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = 8; g.strokeRect(4, 4, w - 8, h - 8);
    g.strokeStyle = 'rgba(255,255,255,.10)'; g.lineWidth = 2; g.strokeRect(10, 10, w - 20, h - 20);
    if (Math.random() < .6) { g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(w * .55, h * .2, w * .25, h * .18); g.fillRect(w * .2, h * .6, w * .18, h * .2); }
  }); return new THREE.MeshStandardMaterial({ map: t, roughness: .85 }); });
  W.roofMat = W.roofMats[0];
  W.capMat = new THREE.MeshStandardMaterial({ color: '#2a3042', roughness: .7 });
  W.unitMat = new THREE.MeshStandardMaterial({ color: '#3a4152', roughness: .6, metalness: .4 });
  W.tankMat = new THREE.MeshStandardMaterial({ color: '#4a3a2c', roughness: .8 });
  W.walkMat = new THREE.MeshStandardMaterial({ map: W.walkTex, roughness: .9 });
  W.curbMat = new THREE.MeshStandardMaterial({ color: '#3b4152', roughness: .8 });
  W.parkMat = new THREE.MeshStandardMaterial({ color: '#13301f', roughness: 1 });
  W.treeMat = new THREE.MeshStandardMaterial({ color: '#1f6a3c', roughness: .9 });
  W.trunkMat = new THREE.MeshStandardMaterial({ color: '#3a2a1c', roughness: 1 });
  W.poleMat = new THREE.MeshStandardMaterial({ color: '#2b2f3a', roughness: .5, metalness: .6 });
  W.boxG = new THREE.BoxGeometry(1, 1, 1);
  W.cylG = new THREE.CylinderGeometry(.5, .5, 1, 10);
  W.coneG = new THREE.ConeGeometry(.5, 1, 8);
  W.planeG = new THREE.PlaneGeometry(1, 1);

  const SIGNS = ['MOTEL', '24/7', 'BAR', 'PAWN', 'DINER', 'HOTEL', 'ARCADE', 'NOODLES', 'KARAOKE', 'LAUNDRY', 'TATTOO', 'CAFE', 'PIZZA', 'CINEMA'];
  const NEON = ['#ff3d8b', '#3df0ff', '#ffcf3d', '#7dff6a', '#b06bff', '#ff6a3d'];
  W.signMats = SIGNS.map((word, i) => {
    const col = NEON[i % NEON.length];
    const t = canvasTex(256, 80, (g, w, h) => {
      g.clearRect(0, 0, w, h); g.fillStyle = 'rgba(10,8,20,.85)'; g.fillRect(4, 8, w - 8, h - 16);
      g.strokeStyle = col; g.lineWidth = 4; g.shadowColor = col; g.shadowBlur = 14; g.strokeRect(8, 12, w - 16, h - 24);
      g.font = '800 44px Arial Black, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.shadowBlur = 18; g.fillText(word, w / 2, h / 2 + 2);
      g.fillStyle = col; g.shadowBlur = 0; g.globalAlpha = .55; g.fillText(word, w / 2, h / 2 + 2);
    });
    return new THREE.MeshBasicMaterial({ map: t, transparent: true, color: '#ffffff', side: THREE.DoubleSide });
  });

  W.glow = function (color, s, op) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: W.glowTex, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: op == null ? 1 : op }));
    sp.scale.set(s, s, 1); return sp;
  };
  W.pool = function (color, s, op) {
    const m = new THREE.Mesh(W.planeG, new THREE.MeshBasicMaterial({ map: W.poolTex, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: op == null ? .5 : op }));
    m.rotation.x = -Math.PI / 2; m.scale.set(s, s, 1); return m;
  };
  const lampHeadMat = new THREE.SpriteMaterial({ map: W.glowTex, color: '#ffb45a', blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: .8 });
  const lampPoolMat = new THREE.MeshBasicMaterial({ map: W.poolTex, color: '#ff9a3a', blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: .42 });
  const redBlink = new THREE.SpriteMaterial({ map: W.glowTex, color: '#ff2a2a', blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: .9 });
  W.blinkers = [redBlink];

  /* a lamp post at (x,z) with height h, arm pointing (ax,az) */
  W.lamp = function (parent, x, z, h, ax, az, poolSize, mats) {
    const p = new THREE.Mesh(W.cylG, W.poleMat); p.scale.set(.04, h, .04); p.position.set(x, h / 2, z); parent.add(p);
    const hd = new THREE.Sprite(mats ? mats.head : lampHeadMat); hd.scale.set(h * .9, h * .9, 1); hd.position.set(x + ax * .18, h, z + az * .18); parent.add(hd);
    const pl = new THREE.Mesh(W.planeG, mats ? mats.pool : lampPoolMat); pl.rotation.x = -Math.PI / 2; pl.scale.set(poolSize, poolSize, 1); pl.position.set(x + ax * .5, .02, z + az * .5); parent.add(pl);
  };

  /* building: footprint w×d at (x,z), height h. signs face +z / ±x when sides given */
  W.building = function (parent, x, z, w, d, h, rng, opt) {
    opt = opt || {}; rng = rng || Math.random;
    const mi = Math.floor(rng() * W.sideMats.length), m = opt.mat || W.sideMats[mi];
    const rm = W.roofMats[Math.floor(rng() * W.roofMats.length)];
    const b = new THREE.Mesh(W.boxG, [m, m, rm, rm, m, m]);
    b.scale.set(w, h, d); b.position.set(x, (opt.y || 0) + h / 2, z); b.castShadow = !!opt.shadow; b.receiveShadow = !!opt.shadow; parent.add(b);
    const top = (opt.y || 0) + h;
    const cap = new THREE.Mesh(W.boxG, W.capMat); cap.scale.set(w + .04, .03, d + .04); cap.position.set(x, top - .02, z); parent.add(cap);
    const r = opt.bare ? 1 : rng();
    if (r < .35) { const u = new THREE.Mesh(W.boxG, W.unitMat); u.scale.set(w * .3, h * .08 + .05, d * .3); u.position.set(x + (rng() - .5) * w * .4, top + h * .04 + .03, z + (rng() - .5) * d * .4); u.castShadow = !!opt.shadow; parent.add(u); }
    else if (r < .5) { const s = Math.min(w, d) * .28; const tk = new THREE.Mesh(W.cylG, W.tankMat); tk.scale.set(s, s * 1.1, s); tk.position.set(x + w * .2, top + s * .55 + s * .4, z - d * .15); parent.add(tk); const cn = new THREE.Mesh(W.coneG, W.tankMat); cn.scale.set(s * 1.1, s * .5, s * 1.1); cn.position.set(x + w * .2, top + s * 1.35 + s * .4, z - d * .15); parent.add(cn); }
    if (opt.antenna || (h > (opt.tall || 99))) { const a = new THREE.Mesh(W.cylG, W.poleMat); a.scale.set(.02, h * .35, .02); a.position.set(x, top + h * .175, z); parent.add(a); const bl = new THREE.Sprite(redBlink); bl.scale.set(.5, .5, 1); bl.position.set(x, top + h * .35, z); parent.add(bl); }
    if (opt.signs && rng() < opt.signs) {
      const sm = W.signMats[Math.floor(rng() * W.signMats.length)], sw = Math.min(w * .8, .9 * (opt.signScale || 1)), sh = sw * .31;
      const s = new THREE.Mesh(W.planeG, sm); s.scale.set(sw, sh, 1);
      const face = opt.face || 'z';
      const yy = (opt.y || 0) + Math.min(h * .55, (opt.signY || .4) + rng() * h * .2);
      if (face === 'z') s.position.set(x, yy, z + d / 2 + .02);
      else if (face === '-z') { s.position.set(x, yy, z - d / 2 - .02); s.rotation.y = Math.PI; }
      else if (face === 'x') { s.position.set(x + w / 2 + .02, yy, z); s.rotation.y = Math.PI / 2; }
      else { s.position.set(x - w / 2 - .02, yy, z); s.rotation.y = -Math.PI / 2; }
      parent.add(s);
      if (opt.signGlow !== false) { const gl = W.glow(sm.map.image ? '#ffffff' : '#ffffff', sw * 1.4, .12); gl.position.copy(s.position); parent.add(gl); }
    }
    return b;
  };

  /* ---------- rain ---------- */
  W.makeRain = function (count, area, height) {
    const pos = new Float32Array(count * 6), vel = new Float32Array(count);
    for (let i = 0; i < count; i++) { const x = rand(-area, area), y = rand(0, height), z = rand(-area, area); pos.set([x, y, z, x - .02, y + .35, z + .02], i * 6); vel[i] = rand(14, 20); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const ls = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#9fb6e0', transparent: true, opacity: .32, depthWrite: false }));
    ls.frustumCulled = false; ls.userData = { vel, area, height, count };
    ls.tick = function (dt, cx, cz) {
      const p = g.attributes.position.array, u = ls.userData;
      for (let i = 0; i < u.count; i++) {
        const k = i * 6; let y = p[k + 1] - u.vel[i] * dt;
        if (y < 0) { y = u.height; const x = cx + rand(-u.area, u.area), z = cz + rand(-u.area, u.area); p[k] = x; p[k + 2] = z; p[k + 3] = x - .02; p[k + 5] = z + .02; }
        p[k + 1] = y; p[k + 4] = y + .35;
      }
      g.attributes.position.needsUpdate = true;
    };
    return ls;
  };

  /* ---------- city map for gameplay ---------- */
  const DIRS = W.DIRS = [{ x: 1, z: 0 }, { x: -1, z: 0 }, { x: 0, z: 1 }, { x: 0, z: -1 }];
  const S = W.S = 2.4;
  const M = W.map = { NX: 5, NZ: 8, OX: 0, OZ: 0, closed: new Set(), start: null, patrols: [], river: -1 };
  /* street lines are irregularly spaced: M.xs / M.zs hold each node line's coordinate.
     Outside the map they continue at the base spacing S. fx / fz invert them (fractional index). */
  const lineAt = (a, k) => { const n = a.length - 1; return k <= 0 ? a[0] + k * S : k >= n ? a[n] + (k - n) * S : (Number.isInteger(k) ? a[k] : a[Math.floor(k)] + (a[Math.floor(k) + 1] - a[Math.floor(k)]) * (k - Math.floor(k))); };
  const idxAt = (a, v) => { const n = a.length - 1; if (v <= a[0]) return (v - a[0]) / S; if (v >= a[n]) return n + (v - a[n]) / S; let k = 0; while (k < n - 1 && v > a[k + 1]) k++; return k + (v - a[k]) / (a[k + 1] - a[k]); };
  W.gx = i => M.xs ? lineAt(M.xs, i) : M.OX + i * S; W.gz = j => M.zs ? lineAt(M.zs, j) : M.OZ + j * S;
  W.fx = x => M.xs ? idxAt(M.xs, x) : (x - M.OX) / S; W.fz = z => M.zs ? idxAt(M.zs, z) : (z - M.OZ) / S;
  /* spacing of n blocks totalling n*S: varied, every block at least min wide */
  W.spacing = function (n, rng, min) {
    let w = []; for (let k = 0; k < n; k++) { const r = rng(); w.push(S * (r < .2 ? .74 : r < .75 ? .88 + rng() * .3 : 1.28 + rng() * .3)); }
    for (let it = 0; it < 6; it++) { const sum = w.reduce((a, b) => a + b, 0); w = w.map(v => Math.max(min, v * n * S / sum)); }
    const sum = w.reduce((a, b) => a + b, 0), xs = [-sum / 2]; for (const v of w) xs.push(xs[xs.length - 1] + v); return xs;
  };
  W.eKey = (i, j, d) => d.x === 1 ? 'h' + i + ',' + j : d.x === -1 ? 'h' + (i - 1) + ',' + j : d.z === 1 ? 'v' + i + ',' + j : 'v' + i + ',' + (j - 1);
  W.inB = (i, j) => i >= 0 && i <= M.NX && j >= 0 && j <= M.NZ;
  W.valid = (i, j, d) => W.inB(i + d.x, j + d.z) && !M.closed.has(W.eKey(i, j, d));
  function connected() {
    const seen = new Set(['0,0']), q = [[0, 0]];
    while (q.length) { const [i, j] = q.pop(); for (const d of DIRS) if (W.valid(i, j, d)) { const k = (i + d.x) + ',' + (j + d.z); if (!seen.has(k)) { seen.add(k); q.push([i + d.x, j + d.z]); } } }
    return seen.size === (M.NX + 1) * (M.NZ + 1);
  }
  const pick = (a, r) => a[Math.floor((r || Math.random)() * a.length)];
  function shuffle(a, r) { for (let k = a.length - 1; k > 0; k--) { const q = Math.floor(r() * (k + 1)); [a[k], a[q]] = [a[q], a[k]]; } return a; }

  /* ---------- district textures ---------- */
  function sideTex(o) {
    return canvasTex(128, 256, (g, w, h) => {
      g.fillStyle = o.base; g.fillRect(0, 0, w, h);
      if (o.brick) { g.fillStyle = 'rgba(0,0,0,.3)'; for (let y = 0; y < h; y += 6) { g.fillRect(0, y, w, 1); for (let x = (y / 6) % 2 ? 0 : 6; x < w; x += 12) g.fillRect(x, y, 1, 6); } }
      if (o.ribs) for (let x = 0; x < w; x += 4) { g.fillStyle = (x / 4) % 2 ? 'rgba(255,255,255,.06)' : 'rgba(0,0,0,.28)'; g.fillRect(x, 0, 2, h); }
      const cols = o.cols, rows = o.rows, cw = w / cols, rh = h / rows;
      for (let r = 0; r < rows; r++) {
        if (o.strip) {
          const y = r * rh + rh * .14, hh = rh * .64;
          g.fillStyle = o.dark; g.fillRect(0, y, w, hh);
          for (let c = 0; c < cols; c++) if (Math.random() < o.lit) { g.globalAlpha = .5 + Math.random() * .5; g.fillStyle = pick(o.colors); g.fillRect(c * cw + 1, y + 1, cw - 2, hh - 2); g.globalAlpha = 1; }
          continue;
        }
        if (o.ribs && r < rows - 1 && r % 2) continue;
        for (let c = 0; c < cols; c++) {
          const x = c * cw + cw * .2, y = r * rh + rh * .22, ww = cw * .6, hh = rh * .52;
          if (o.frame) { g.fillStyle = o.frame; g.fillRect(x - 2, y - 2, ww + 4, hh + 4); }
          const l = Math.random();
          g.fillStyle = l < o.lit ? pick(o.colors) : (l < o.lit + .07 ? '#2a3044' : o.dark); g.fillRect(x, y, ww, hh);
          if (l < o.lit && Math.random() < .35) { g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(x, y, ww * .5, hh); }
          if (o.balcony && r % 2 === 0) { g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(x - 3, y + hh + 2, ww + 6, 2); }
        }
      }
      if (o.strip) {
        g.fillStyle = 'rgba(180,220,255,.09)'; for (let c = 0; c <= cols; c++) g.fillRect(c * cw - 1, 0, 2, h);
        const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, 'rgba(170,210,255,.14)'); gr.addColorStop(.5, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(170,210,255,.08)'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
      }
      if (o.door) { g.fillStyle = 'rgba(0,0,0,.65)'; g.fillRect(w * .28, h - 34, w * .44, 34); g.fillStyle = o.door; g.fillRect(w * .28, h - 36, w * .44, 3); }
    });
  }
  const STYLES = {
    brick: { base: '#3b241d', brick: 1, cols: 4, rows: 9, lit: .34, colors: ['#ffc26a', '#ffd890', '#ff9a50'], dark: '#0a0706', frame: '#5a4232' },
    glass: { base: '#0b1422', strip: 1, cols: 9, rows: 18, lit: .5, colors: ['#9fe3ff', '#cfeaff', '#ffffff', '#7fb8ff'], dark: '#0e1a2c' },
    gold: { base: '#160d08', strip: 1, cols: 9, rows: 18, lit: .5, colors: ['#ffd27a', '#ffe9b0', '#ffb050', '#ff7050'], dark: '#1c120a' },
    concrete: { base: '#272b2e', cols: 7, rows: 15, lit: .28, colors: ['#d8f0c0', '#fff3c0', '#a8e0ff'], dark: '#0a0c0d', frame: '#353b40', balcony: 1 },
    warehouse: { base: '#2c323a', ribs: 1, cols: 4, rows: 6, lit: .45, colors: ['#ffb050', '#ffd080'], dark: '#0b0d10', door: '#ffb050' },
    market: { base: '#2a1620', cols: 5, rows: 10, lit: .5, colors: ['#ff9ad0', '#ffd27a', '#ff6a6a', '#9fe3ff'], dark: '#0a0609', frame: '#3e2430' }
  };
  function styleMats(name) {
    return [0, 1, 2].map(() => { const t = sideTex(STYLES[name]); return new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: '#ffffff', emissiveIntensity: .95, roughness: name === 'glass' || name === 'gold' ? .3 : .75, metalness: name === 'glass' || name === 'gold' ? .5 : .1 }); });
  }
  const stripeTex = canvasTex(64, 16, (g, w, h) => { g.fillStyle = '#f2f2ea'; g.fillRect(0, 0, w, h); g.fillStyle = '#ff6a10'; for (let x = -16; x < w + 16; x += 16) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 8, 0); g.lineTo(x + 8 - h, h); g.lineTo(x - h, h); g.fill(); } });
  const fenceTex = canvasTex(64, 64, (g, w, h) => { g.clearRect(0, 0, w, h); g.strokeStyle = 'rgba(190,200,210,.85)'; g.lineWidth = 1.5; for (let k = -w; k < w * 2; k += 8) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k + h, h); g.stroke(); g.beginPath(); g.moveTo(k, h); g.lineTo(k + h, 0); g.stroke(); } });
  fenceTex.wrapS = fenceTex.wrapT = THREE.RepeatWrapping; fenceTex.repeat.set(3, 1);
  const ribTex = canvasTex(64, 32, (g, w, h) => { g.fillStyle = '#d0d0d0'; g.fillRect(0, 0, w, h); for (let x = 0; x < w; x += 4) { g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(x, 0, 1.5, h); } g.strokeStyle = 'rgba(0,0,0,.5)'; g.lineWidth = 3; g.strokeRect(0, 0, w, h); });
  const beamTex = W.alphaTex(8, 64, (x, y) => W.ramp(1 - y / 64, [[0, .9], [.6, .25], [1, 0]]));
  function waterTex(tint) {
    const t = canvasTex(128, 128, (g, w, h) => { g.fillStyle = tint; g.fillRect(0, 0, w, h); for (let i = 0; i < 170; i++) { g.fillStyle = 'rgba(130,175,235,' + (.04 + Math.random() * .13) + ')'; g.fillRect(Math.random() * w, Math.random() * h, 4 + Math.random() * 16, 1); } });
    t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
  }
  function textTex(word, col) {
    return canvasTex(512, 128, (g, w, h) => {
      g.fillStyle = 'rgba(8,6,16,.9)'; g.fillRect(6, 10, w - 12, h - 20);
      g.strokeStyle = col; g.lineWidth = 5; g.shadowColor = col; g.shadowBlur = 18; g.strokeRect(14, 18, w - 28, h - 36);
      g.font = '900 62px Arial Black, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      const s = Math.min(1, (w - 70) / g.measureText(word).width); g.save(); g.translate(w / 2, h / 2 + 3); g.scale(s, 1);
      g.fillStyle = '#fff'; g.shadowBlur = 22; g.fillText(word, 0, 0); g.globalAlpha = .5; g.fillStyle = col; g.shadowBlur = 0; g.fillText(word, 0, 0); g.restore();
    });
  }
  /* flat plane geometry lying on the ground, and a prism (pitched roof: ridge along x) */
  W.flatG = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  W.prismG = (function () {
    const v = [-.5, 0, -.5, .5, 0, -.5, .5, 1, 0, -.5, 0, -.5, .5, 1, 0, -.5, 1, 0, .5, 0, .5, -.5, 0, .5, -.5, 1, 0, .5, 0, .5, -.5, 1, 0, .5, 1, 0, -.5, 0, .5, -.5, 0, -.5, -.5, 1, 0, .5, 0, -.5, .5, 0, .5, .5, 1, 0];
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); return g;
  })();

  /* instanced batches: one draw call for many props */
  function Batch(geo, mat) { this.geo = geo; this.mat = mat; this.items = []; }
  Batch.prototype.add = function (x, y, z, ry, sx, sy, sz, col) { this.items.push([x, y, z, ry, sx, sy, sz, col]); };
  Batch.prototype.done = function (parent, shadow) {
    const n = this.items.length; if (!n) return null;
    const im = new THREE.InstancedMesh(this.geo, this.mat, n), o = new THREE.Object3D(), c = new THREE.Color(), any = this.items.some(i => i[7] != null);
    this.items.forEach((it, k) => { o.position.set(it[0], it[1], it[2]); o.rotation.set(0, it[3] || 0, 0); o.scale.set(it[4], it[5], it[6]); o.updateMatrix(); im.setMatrixAt(k, o.matrix); if (any) { c.set(it[7] || '#ffffff'); im.setColorAt(k, c); } });
    im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
    im.frustumCulled = false; im.castShadow = !!shadow; im.receiveShadow = !!shadow; parent.add(im); return im;
  };

  /* =====================================================================
     City kit: merged geometry, glow points, facade / sign atlases.
     Everything static in a level is folded into a handful of draw calls:
     one merged mesh per material, instanced props, and two glow-point clouds.
     ===================================================================== */
  const WHITE = new THREE.Color('#ffffff'), tmpC = new THREE.Color();
  function Merger() { this.groups = new Map(); }
  Merger.prototype.grp = function (mat) { let g = this.groups.get(mat); if (!g) { g = { p: [], n: [], uv: [], c: [], i: [] }; this.groups.set(mat, g); } return g; };
  /* quad: corners a,b,c,d counter-clockwise seen from the front, uv = [u0,v0,u1,v1] */
  Merger.prototype.quad = function (mat, a, b, c, d, nx, ny, nz, uv, col) {
    const g = this.grp(mat), k = g.p.length / 3, cc = col ? tmpC.set(col) : WHITE;
    g.p.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], d[0], d[1], d[2]);
    for (let q = 0; q < 4; q++) { g.n.push(nx, ny, nz); g.c.push(cc.r, cc.g, cc.b); }
    g.uv.push(uv[0], uv[1], uv[2], uv[1], uv[2], uv[3], uv[0], uv[3]);
    g.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
  };
  /* axis-aligned box. o: x,z centre, y base, w,d,h, side/top materials, tw/th side tile size (world),
     tt top tile size, u0/v0 texture offsets, vref (texture ground line), col/topCol vertex colours, open: skip faces */
  Merger.prototype.box = function (o) {
    const x0 = o.x - o.w / 2, x1 = o.x + o.w / 2, z0 = o.z - o.d / 2, z1 = o.z + o.d / 2, y0 = o.y || 0, y1 = y0 + o.h;
    const tw = o.tw || 1, th = o.th || 1, u0 = o.u0 || 0, v0 = o.v0 || 0, vr = o.vref == null ? y0 : o.vref;
    const va = (y0 - vr) / th + v0, vb = (y1 - vr) / th + v0, side = o.side, col = o.col, sk = o.open || '';
    if (side) {
      if (sk.indexOf('s') < 0) this.quad(side, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], 0, 0, 1, [u0, va, u0 + o.w / tw, vb], col);
      if (sk.indexOf('n') < 0) this.quad(side, [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], 0, 0, -1, [u0 + .5, va, u0 + .5 + o.w / tw, vb], col);
      if (sk.indexOf('e') < 0) this.quad(side, [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], 1, 0, 0, [u0 + .25, va, u0 + .25 + o.d / tw, vb], col);
      if (sk.indexOf('w') < 0) this.quad(side, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], -1, 0, 0, [u0 + .75, va, u0 + .75 + o.d / tw, vb], col);
    }
    if (o.top !== null) { const tm = o.top || side, tt = o.tt || 1; this.quad(tm, [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], 0, 1, 0, [x0 / tt, -z1 / tt, x1 / tt, -z0 / tt], o.topCol || col); }
  };
  /* flat quad lying on the ground (or a roof) */
  Merger.prototype.flat = function (mat, x, y, z, w, d, col, tt) { tt = tt || 1; this.quad(mat, [x - w / 2, y, z + d / 2], [x + w / 2, y, z + d / 2], [x + w / 2, y, z - d / 2], [x - w / 2, y, z - d / 2], 0, 1, 0, [(x - w / 2) / tt, -(z + d / 2) / tt, (x + w / 2) / tt, -(z - d / 2) / tt], col); };
  /* vertical quad facing +z (toward the camera) or +x, with explicit uv rect */
  Merger.prototype.wall = function (mat, x, y, z, w, h, facing, uv, col) {
    if (facing === 'z') this.quad(mat, [x - w / 2, y, z], [x + w / 2, y, z], [x + w / 2, y + h, z], [x - w / 2, y + h, z], 0, 0, 1, uv, col);
    else if (facing === '-z') this.quad(mat, [x + w / 2, y, z], [x - w / 2, y, z], [x - w / 2, y + h, z], [x + w / 2, y + h, z], 0, 0, -1, uv, col);
    else if (facing === 'x') this.quad(mat, [x, y, z + w / 2], [x, y, z - w / 2], [x, y + h, z - w / 2], [x, y + h, z + w / 2], 1, 0, 0, uv, col);
    else this.quad(mat, [x, y, z - w / 2], [x, y, z + w / 2], [x, y + h, z + w / 2], [x, y + h, z - w / 2], -1, 0, 0, uv, col);
  };
  Merger.prototype.done = function (parent, shadows) {
    const out = [];
    this.groups.forEach((g, mat) => {
      if (!g.i.length) return;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(g.p, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(g.n, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(g.uv, 2));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(g.c, 3));
      geo.setIndex(g.i); geo.computeBoundingSphere();
      const m = new THREE.Mesh(geo, mat); m.matrixAutoUpdate = false;
      m.castShadow = !!(shadows && mat.userData.cast); m.receiveShadow = !!(shadows && mat.userData.recv);
      if (mat.userData.order) m.renderOrder = mat.userData.order;
      parent.add(m); out.push(m);
    });
    return out;
  };

  /* any BufferGeometry, transformed by m4 and folded into the merged mesh of mat.
     colFn(worldPos, worldNormal, outColor) bakes a per-vertex colour (floodlit shading for landmarks). */
  const _gv = new THREE.Vector3(), _gn = new THREE.Vector3(), _gc = new THREE.Color(), _nm = new THREE.Matrix3();
  Merger.prototype.geo = function (mat, geo, m4, colFn) {
    const g = this.grp(mat), k0 = g.p.length / 3, pos = geo.attributes.position, nor = geo.attributes.normal, uv = geo.attributes.uv;
    _nm.getNormalMatrix(m4);
    for (let q = 0; q < pos.count; q++) {
      _gv.fromBufferAttribute(pos, q).applyMatrix4(m4); _gn.fromBufferAttribute(nor, q).applyMatrix3(_nm).normalize();
      g.p.push(_gv.x, _gv.y, _gv.z); g.n.push(_gn.x, _gn.y, _gn.z); g.uv.push(uv ? uv.getX(q) : 0, uv ? uv.getY(q) : 0);
      const c = colFn(_gv, _gn, _gc); g.c.push(c.r, c.g, c.b);
    }
    if (geo.index) for (let q = 0; q < geo.index.count; q++) g.i.push(k0 + geo.index.getX(q));
    else for (let q = 0; q < pos.count; q++) g.i.push(k0 + q);
  };

  /* glow points: thousands of additive light halos in one draw call (size in world units, like a Sprite) */
  const GLOW_VS = 'attribute float size; attribute vec3 color; varying vec3 vC; uniform float vh;\n' +
    'void main(){ vC = color; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv;\n' +
    ' gl_PointSize = clamp(size * projectionMatrix[1][1] * vh * .5 / max(.1, -mv.z), 1.0, 900.0); }';
  const GLOW_FS = 'uniform sampler2D map; uniform float op; varying vec3 vC;\n' +
    'void main(){ float a = texture2D(map, gl_PointCoord).a; gl_FragColor = vec4(vC, a * op); }';
  const _v2 = new THREE.Vector2();
  function GlowPts() { this.p = []; this.c = []; this.s = []; }
  GlowPts.prototype.add = function (x, y, z, col, size, op) { tmpC.set(col).multiplyScalar(op == null ? 1 : op); this.p.push(x, y, z); this.c.push(tmpC.r, tmpC.g, tmpC.b); this.s.push(size); };
  GlowPts.prototype.done = function (parent, depthTest) {
    if (!this.s.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('size', new THREE.Float32BufferAttribute(this.s, 1));
    const m = new THREE.ShaderMaterial({ uniforms: { map: { value: W.glowTex }, vh: { value: 800 }, op: { value: 1 } }, vertexShader: GLOW_VS, fragmentShader: GLOW_FS, transparent: true, depthWrite: false, depthTest: depthTest !== false, blending: THREE.AdditiveBlending });
    const pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.renderOrder = 3;
    pts.onBeforeRender = r => { r.getDrawingBufferSize(_v2); m.uniforms.vh.value = _v2.y; };
    parent.add(pts); return pts;
  };
  W.Merger = Merger; W.GlowPts = GlowPts;

  /* ---------- facade textures: tiled in world units so windows keep one scale on every building ---------- */
  const FACADES = {
    office: { base: '#151b2a', cols: 8, rows: 8, cw: .12, fh: .125, lit: .34, colors: ['#ffd27a', '#ffd27a', '#ffe7b0', '#9fe3ff', '#ffb0d0'], dark: '#06080e', mull: 1, trim: '#2a3246' },
    tower: { base: '#101626', cols: 8, rows: 8, cw: .11, fh: .11, lit: .42, colors: ['#cfe6ff', '#ffffff', '#9fd0ff', '#ffe0a0'], dark: '#0a1222', strip: 1, trim: '#3a4a66' },
    glass: { base: '#0b1422', strip: 1, cols: 8, rows: 8, cw: .1, fh: .105, lit: .5, colors: ['#9fe3ff', '#cfeaff', '#ffffff', '#7fb8ff'], dark: '#0e1a2c', trim: '#4a6a8a' },
    gold: { base: '#160d08', strip: 1, cols: 8, rows: 8, cw: .1, fh: .105, lit: .5, colors: ['#ffd27a', '#ffe9b0', '#ffb050', '#ff7050'], dark: '#1c120a', trim: '#6a5020' },
    brick: { base: '#3b241d', brick: 1, cols: 4, rows: 4, cw: .17, fh: .15, lit: .38, colors: ['#ffc26a', '#ffd890', '#ff9a50'], dark: '#0a0706', frame: '#5a4232', trim: '#4a3026' },
    brown: { base: '#2c2420', brick: 1, cols: 4, rows: 4, cw: .15, fh: .14, lit: .34, colors: ['#ffe0a0', '#ffc070', '#a0d8ff'], dark: '#080605', frame: '#3e342c', trim: '#3a2e28' },
    concrete: { base: '#272b2e', cols: 8, rows: 8, cw: .13, fh: .12, lit: .3, colors: ['#d8f0c0', '#fff3c0', '#a8e0ff'], dark: '#0a0c0d', frame: '#353b40', balcony: 1, trim: '#3a4044' },
    warehouse: { base: '#2c323a', ribs: 1, cols: 4, rows: 2, cw: .3, fh: .22, lit: .45, colors: ['#ffb050', '#ffd080'], dark: '#0b0d10', trim: '#3a424c' },
    rust: { base: '#3a2a22', ribs: 1, cols: 4, rows: 2, cw: .3, fh: .22, lit: .4, colors: ['#ffb050', '#ffe0a0'], dark: '#0d0a08', trim: '#4a3428' },
    market: { base: '#2a1620', cols: 4, rows: 4, cw: .16, fh: .14, lit: .52, colors: ['#ff9ad0', '#ffd27a', '#ff6a6a', '#9fe3ff'], dark: '#0a0609', frame: '#3e2430', trim: '#4a2a3a' },
    teal: { base: '#10221f', cols: 8, rows: 8, cw: .12, fh: .12, lit: .36, colors: ['#7dffd8', '#d0fff0', '#ffd27a'], dark: '#06100e', frame: '#183a33', trim: '#1f4a44' },
    haussmann: { base: '#5e5444', cols: 4, rows: 4, cw: .14, fh: .16, lit: .46, colors: ['#ffd890', '#ffe7b8', '#ffc070'], dark: '#141008', frame: '#7a6e58', balcony: 1, trim: '#4a505a' },
    deco: { base: '#241c30', cols: 4, rows: 8, cw: .14, fh: .12, lit: .4, colors: ['#ffb0e0', '#c0b0ff', '#ffd27a'], dark: '#0a0810', frame: '#3a2a48', mull: 1, trim: '#4a3a5e' },
    /* San Francisco painted ladies: pastel clapboard, white window frames (each variant picks its own pastel) */
    victorian: { base: ['#6a4a7a', '#3e6a8a', '#8a5048', '#4a7a5a', '#8a7a3e', '#7a3e5a'], clap: 1, cols: 3, rows: 3, cw: .15, fh: .15, lit: .55, colors: ['#ffd890', '#ffe7b8', '#ffc070'], dark: '#120c10', frame: '#e8e0d0', trim: '#d8d0c0' },
    /* Rome: ochre / terracotta plaster with green shutters */
    ochre: { base: ['#8a5428', '#9a6232', '#7a4422', '#94582a'], cols: 4, rows: 4, cw: .15, fh: .15, lit: .45, colors: ['#ffd27a', '#ffc070', '#ffe0a8'], dark: '#140a05', shutter: '#3e5a3a', trim: '#b07a48' }
  };
  function facadeTex(o) {
    const t = canvasTex(256, 256, (g, w, h) => {
      g.fillStyle = Array.isArray(o.base) ? pick(o.base) : o.base; g.fillRect(0, 0, w, h);
      if (o.clap) { g.fillStyle = 'rgba(0,0,0,.22)'; for (let y = 0; y < h; y += 5) g.fillRect(0, y, w, 1); g.fillStyle = 'rgba(255,255,255,.08)'; for (let y = 2; y < h; y += 5) g.fillRect(0, y, w, 1); }
      for (let i = 0; i < 500; i++) { g.fillStyle = 'rgba(255,255,255,' + (Math.random() * .035) + ')'; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
      if (o.brick) { g.fillStyle = 'rgba(0,0,0,.28)'; for (let y = 0; y < h; y += 6) { g.fillRect(0, y, w, 1); for (let x = (y / 6) % 2 ? 0 : 6; x < w; x += 12) g.fillRect(x, y, 1, 6); } }
      if (o.ribs) for (let x = 0; x < w; x += 6) { g.fillStyle = (x / 6) % 2 ? 'rgba(255,255,255,.07)' : 'rgba(0,0,0,.3)'; g.fillRect(x, 0, 3, h); }
      const cols = o.cols, rows = o.rows, cw = w / cols, rh = h / rows;
      for (let r = 0; r < rows; r++) {
        const rowLit = Math.random() < .14, rowCol = pick(o.colors);
        if (o.strip) {
          const y = r * rh + rh * .16, hh = rh * .66;
          g.fillStyle = o.dark; g.fillRect(0, y, w, hh);
          for (let c = 0; c < cols; c++) if (rowLit || Math.random() < o.lit) { g.globalAlpha = .55 + Math.random() * .45; g.fillStyle = rowLit ? rowCol : pick(o.colors); g.fillRect(c * cw + 1, y + 1, cw - 2, hh - 2); g.globalAlpha = 1; }
          g.fillStyle = 'rgba(180,220,255,.12)'; g.fillRect(0, y + hh, w, 2);
          continue;
        }
        if (o.ribs && r === 0) continue;
        for (let c = 0; c < cols; c++) {
          const x = c * cw + cw * .2, y = r * rh + rh * .2, ww = cw * .6, hh = rh * .56;
          if (o.frame) { g.fillStyle = o.frame; g.fillRect(x - 2, y - 2, ww + 4, hh + 4); }
          const l = Math.random(), on = rowLit || l < o.lit;
          g.fillStyle = on ? (rowLit ? rowCol : pick(o.colors)) : (l < o.lit + .08 ? '#2a3044' : o.dark); g.fillRect(x, y, ww, hh);
          if (on && Math.random() < .35) { g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(x, y, ww * (.3 + Math.random() * .4), hh); }
          if (on) { g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(x, y + hh - 2, ww, 2); }
          if (o.shutter) { g.fillStyle = o.shutter; g.fillRect(x - ww * .34, y, ww * .3, hh); g.fillRect(x + ww * 1.04, y, ww * .3, hh); }
          if (o.balcony) { g.fillStyle = 'rgba(255,255,255,.14)'; g.fillRect(x - 3, y + hh + 2, ww + 6, 2); }
        }
        if (o.mull) { g.fillStyle = 'rgba(255,255,255,.05)'; g.fillRect(0, r * rh, w, 1); }
      }
      if (o.mull || o.strip) { g.fillStyle = 'rgba(160,200,255,.07)'; for (let c = 0; c <= cols; c++) g.fillRect(c * cw - 1, 0, 2, h); }
    });
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  }
  const facadeCache = {};
  /* a facade "skin": material + its world tile size; 3 random variants per style */
  W.facade = function (style, variant) {
    const key = style + (variant % 3);
    if (facadeCache[key]) return facadeCache[key];
    const o = FACADES[style] || FACADES.office, t = facadeTex(o);
    const glassy = !!o.strip;
    const m = new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: '#ffffff', emissiveIntensity: 1, roughness: glassy ? .35 : .8, metalness: glassy ? .45 : .1 });
    m.userData.cast = true; m.userData.recv = false;
    return (facadeCache[key] = { mat: m, tw: o.cols * o.cw, th: o.rows * o.fh, trim: o.trim, cols: o.cols, rows: o.rows, glassy });
  };
  function lazy(fn) { let v; return () => v || (v = fn()); }
  const K = W.kit = {};
  K.roofs = lazy(() => ['#262a33', '#2d2b2e', '#222a2b', '#2b2733'].map(c => {
    const t = canvasTex(128, 128, (g, w, h) => {
      g.fillStyle = c; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 1100; i++) { g.fillStyle = 'rgba(' + (Math.random() < .5 ? '255,255,255,' : '0,0,0,') + (Math.random() * .08) + ')'; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
      g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 2; for (let k = 0; k <= w; k += 32) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k, h); g.stroke(); }
      for (let k = 0; k < 4; k++) { g.fillStyle = 'rgba(0,0,0,.22)'; g.beginPath(); g.ellipse(Math.random() * w, Math.random() * h, 6 + Math.random() * 18, 4 + Math.random() * 10, 0, 0, 7); g.fill(); }
    });
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    const m = new THREE.MeshStandardMaterial({ map: t, roughness: .9 }); m.userData.cast = true; m.userData.recv = true; return m;
  }));
  K.paint = lazy(() => { const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .75, metalness: .15 }); m.userData.cast = true; m.userData.recv = true; return m; });
  K.flatPaint = lazy(() => { const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .55, metalness: .2, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }); m.userData.recv = true; return m; });
  K.neon = lazy(() => new THREE.MeshBasicMaterial({ vertexColors: true }));
  K.mark = lazy(() => { const m = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: .62, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); m.userData.order = 1; return m; });
  K.walk = lazy(() => { const m = new THREE.MeshStandardMaterial({ map: W.walkTex, roughness: .7, metalness: .1 }); m.userData.recv = true; return m; });
  K.store = lazy(() => {
    const t = canvasTex(256, 64, (g, w, h) => {
      g.fillStyle = '#0c0a10'; g.fillRect(0, 0, w, h);
      const pal = ['#ffd890', '#ffb070', '#9fe3ff', '#ff9ad0', '#c8ffb0', '#fff0d0'];
      for (let k = 0; k < 4; k++) {
        const x = k * 64, c = pick(pal), lit = Math.random() < .8, gr = g.createLinearGradient(0, 10, 0, h);
        gr.addColorStop(0, lit ? c : '#1a1c24'); gr.addColorStop(1, lit ? 'rgba(255,255,255,.9)' : '#22242c');
        g.fillStyle = gr; g.fillRect(x + 4, 12, 56, h - 14);
        g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(x + 4 + Math.random() * 30, 30, 10 + Math.random() * 10, h - 32);
        g.fillStyle = '#16141c'; g.fillRect(x + 40, 18, 14, h - 18);
        g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(x + 4, 12, 56, 2);
      }
    });
    t.wrapS = THREE.RepeatWrapping;
    return new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: '#ffffff', emissiveIntensity: 1, roughness: .4 });
  });
  K.pad = lazy(() => new THREE.MeshBasicMaterial({ map: canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#1c2026'; g.beginPath(); g.arc(64, 64, 62, 0, 7); g.fill();
    g.strokeStyle = '#e8c040'; g.lineWidth = 5; g.beginPath(); g.arc(64, 64, 50, 0, 7); g.stroke();
    g.fillStyle = '#f0f0e8'; g.fillRect(44, 36, 10, 56); g.fillRect(74, 36, 10, 56); g.fillRect(44, 59, 40, 10);
  }), transparent: true, polygonOffset: true, polygonOffsetFactor: -1 }));
  K.pool = lazy(() => new THREE.MeshBasicMaterial({ map: W.poolTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  /* light streak on wet asphalt: long soft vertical smear */
  K.streakTex = lazy(() => W.alphaTex(32, 128, (x, y) => W.ramp(Math.hypot((x - 16) * 4, y - 64) / 64, [[0, .9], [.35, .35], [1, 0]])));
  K.streak = lazy(() => new THREE.MeshBasicMaterial({ map: K.streakTex(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  K.prism = lazy(() => new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .8 }));

  /* sign atlas: every shop sign, blade sign and billboard lives in one texture → one material.
     Each city's signs name its real, well-known public places (streets, markets, neighbourhoods,
     squares) mixed with generic local shop types - never real businesses or brands. 16 words, 16 blades, 8 ads.
     A '|' in a word forces a two-line sign; long multi-word names wrap to two lines automatically. */
  const GEN_ADS = [['KAIJU COLA', '#ff3d8b'], ['NIGHT OWL', '#3df0ff'], ['VOLT', '#ffcf3d'], ['LUCKY 8', '#ff6a3d'], ['ORBIT', '#b06bff'], ['ZERO GRAV', '#3df0ff'], ['COPY THAT', '#ff3d8b'], ['NEO SUSHI', '#7dff6a']];
  const SIGN_SETS = {
    downtown: { words: ['TIMES SQUARE', 'BROADWAY', 'SOHO', 'CANAL ST', 'HARLEM', 'BROOKLYN', 'WALL ST', 'CHELSEA', 'LITTLE ITALY', 'BLEECKER ST', 'BOWERY DELI', 'DELI', 'BAGELS', 'PIZZA', 'BODEGA', 'DINER'],
      blades: ['SOHO', 'NOHO', 'DELI', 'BAR', 'PIZZA', 'HOTEL', 'TRIBECA', 'BRONX', 'QUEENS', 'BAGEL', 'DUMBO', 'DINER', 'JAZZ', 'OPEN', 'HARLEM', 'TAXI'],
      ads: [['BIG APPLE', '#ff3d3d'], ['BROADWAY', '#ffcf3d'], ['5TH AVENUE', '#3df0ff'], ['CENTRAL PARK', '#7dff6a'], ['CONEY ISLAND', '#ff6a3d'], ['LOWER EAST SIDE', '#ff3d8b'], ['MIDTOWN', '#b06bff'], ['QUEENSBORO', '#3df0ff']] },
    harbor: { words: ['CRAWFORD MARKET', 'COLABA CAUSEWAY', 'DADAR', 'CHOWPATTY', 'BANDRA', 'JUHU', 'MARINE DRIVE', 'LINKING ROAD', 'ZAVERI BAZAAR', 'CHOR BAZAAR', 'FORT', 'VADA PAV', 'CUTTING CHAI', 'PAV BHAJI', 'IRANI CAFE', 'JUICE CENTRE'],
      blades: ['CHAI', 'DADAR', 'JUHU', 'WORLI', 'VADA', 'BHEL', 'FORT', 'PAAN', 'LODGE', 'SION', 'KURLA', 'JUICE', 'HOTEL', 'POWAI', 'DOSA', 'TAXI'],
      ads: [['GATEWAY', '#ffcf3d'], ['MARINE DRIVE', '#3df0ff'], ['BANDSTAND', '#ff3d8b'], ['HAJI ALI', '#7dff6a'], ['GIRGAON', '#ff6a3d'], ['COLABA', '#b06bff'], ['ANDHERI', '#3df0ff'], ['MAHIM', '#ffcf3d']] },
    oldtown: { words: ['MONTMARTRE', 'LE MARAIS', 'PIGALLE', 'BASTILLE', 'RUE DE RIVOLI', 'SAINT-GERMAIN', 'QUARTIER LATIN', 'CHAMPS-ÉLYSÉES', 'BELLEVILLE', 'OPÉRA', 'BOULANGERIE', 'BRASSERIE', 'TABAC', 'CAFÉ', 'CRÊPERIE', 'PÂTISSERIE'],
      blades: ['TABAC', 'CAFÉ', 'MÉTRO', 'PIGALLE', 'HÔTEL', 'BISTRO', 'OPÉRA', 'VINS', 'PAIN', 'MARAIS', 'CRÊPES', 'JAZZ', 'BAR', 'LOUVRE', 'FLEURS', 'CAVE'],
      ads: [['PARIS SOIR', '#ffcf3d'], ['MONTPARNASSE', '#3df0ff'], ['CANAL ST-MARTIN', '#7dff6a'], ['SAINT-MICHEL', '#ff3d8b'], ['LES HALLES', '#b06bff'], ['RÉPUBLIQUE', '#ff6a3d'], ['TROCADÉRO', '#ffcf3d'], ['LA NUIT', '#ff3d8b']] },
    market: { words: ['CHANDNI CHOWK', 'KHAN MARKET', 'SAROJINI NAGAR', 'PAHARGANJ', 'HAUZ KHAS', 'CONNAUGHT PLACE', 'KAROL BAGH', 'LAJPAT NAGAR', 'DILLI HAAT', 'JANPATH', 'CHAWRI BAZAAR', 'PARATHA', 'CHAAT', 'LASSI', 'JALEBI', 'KEBABS'],
      blades: ['CHAI', 'PAAN', 'LASSI', 'DHABA', 'CHAAT', 'KULFI', 'SAKET', 'DWARKA', 'HOTEL', 'NAAN', 'TIKKA', 'SAREE', 'ROHINI', 'MEHRAULI', 'ATTAR', 'STD'],
      ads: [['DILLI NIGHTS', '#ff3d8b'], ['CONNAUGHT PL', '#ffcf3d'], ['PURANI DILLI', '#ff6a3d'], ['LODHI GARDEN', '#7dff6a'], ['RED FORT', '#ff3d3d'], ['KARTAVYA PATH', '#3df0ff'], ['NIZAMUDDIN', '#b06bff'], ['MAJNU KA TILLA', '#ffcf3d']] },
    uptown: { words: ['CARNABY ST', 'SOHO', 'CAMDEN', 'BRICK LANE', 'PICCADILLY', 'COVENT GARDEN', 'OXFORD ST', 'SHOREDITCH', 'BOROUGH MARKET', 'NOTTING HILL', 'PORTOBELLO RD', 'FISH & CHIPS', 'PUB', 'NEWSAGENT', 'CURRY HOUSE', 'PIE & MASH'],
      blades: ['PUB', 'INN', 'SOHO', 'CHIPS', 'CAMDEN', 'BAR', 'TEA', 'GIN', 'STRAND', 'HOTEL', 'BRIXTON', 'HACKNEY', 'MAYFAIR', 'KEBAB', 'ALE', 'PIES'],
      ads: [['WEST END', '#ffcf3d'], ['SOHO NIGHTS', '#ff3d8b'], ['LEICESTER SQ', '#3df0ff'], ['TRAFALGAR SQ', '#9fe3ff'], ['KINGS CROSS', '#ff3d3d'], ['SOUTH BANK', '#7dff6a'], ['BAKER ST', '#b06bff'], ['ABBEY ROAD', '#ff6a3d']] },
    docks: { words: ['PARK STREET', 'COLLEGE STREET', 'NEW MARKET', 'GARIAHAT', 'SALT LAKE', 'ESPLANADE', 'BURRABAZAR', 'SHYAMBAZAR', 'KUMARTULI', 'DHARMATALA', 'HATIBAGAN', 'KATHI ROLL', 'PHUCHKA', 'MISHTI DOI', 'ROSOGOLLA', 'TEA STALL'],
      blades: ['CHA', 'ROLL', 'MISHTI', 'CABIN', 'BOWBAZAR', 'LODGE', 'PAAN', 'BOOKS', 'HOWRAH', 'SEALDAH', 'TOLLY', 'BEHALA', 'DUM DUM', 'JADAVPUR', 'FISH', 'CHAI'],
      ads: [['CHOWRINGHEE', '#ffcf3d'], ['MAIDAN', '#7dff6a'], ['PRINSEP GHAT', '#3df0ff'], ['BALLYGUNGE', '#ff3d8b'], ['SOVABAZAR', '#ff9a30'], ['TRAM 24', '#3df0ff'], ['HOOGHLY', '#ff9a30'], ['ADDA NIGHTS', '#b06bff']] },
    projects: { words: ['KREUZBERG', 'ALEXANDER-|PLATZ', "KU'DAMM", 'MITTE', 'FRIEDRICHS-|HAIN', 'PRENZLAUER|BERG', 'NEUKÖLLN', 'WARSCHAUER|STRASSE', 'HACKESCHER|MARKT', 'SCHÖNEBERG', 'SPÄTI', 'CURRYWURST', 'DÖNER', 'IMBISS', 'BÄCKEREI', 'KNEIPE'],
      blades: ['SPÄTI', 'BIER', 'KIOSK', 'CLUB', 'MITTE', 'IMBISS', 'DÖNER', 'WEDDING', 'HOTEL', 'KINO', 'TECHNO', 'LOTTO', 'PANKOW', 'RAVE', 'MOABIT', 'APOTHEKE'],
      ads: [['BERLIN NACHT', '#ff3d8b'], ['TEMPELHOF', '#3df0ff'], ['SPREE', '#9fe3ff'], ['TIERGARTEN', '#7dff6a'], ['OBERBAUM', '#ff6a3d'], ['GÖRLITZER PARK', '#a6f03f'], ['KOTTI', '#b06bff'], ['OST WEST', '#ffcf3d']] },
    financial: { words: ['SHIBUYA', 'SHINJUKU', 'AKIHABARA', 'GINZA', 'HARAJUKU', 'ROPPONGI', 'ASAKUSA', 'IKEBUKURO', 'UENO', 'KABUKICHO', 'GOLDEN GAI', 'RAMEN', 'IZAKAYA', 'KARAOKE', 'SUSHI', 'YAKITORI'],
      blades: ['RAMEN', 'SUSHI', 'SAKE', 'UDON', 'SOBA', 'GINZA', 'UENO', 'HOTEL', 'SHIBUYA', 'MANGA', 'GAME', 'ODAIBA', 'NAKANO', 'GYOZA', 'KTV', 'BENTO'],
      ads: [['NEON TOKYO', '#ff3d8b'], ['SHIBUYA NITE', '#3df0ff'], ['OMOTESANDO', '#ffcf3d'], ['TSUKIJI', '#ff6a3d'], ['SHIMOKITA', '#b06bff'], ['ODAIBA', '#3df0ff'], ['KAIJU COLA', '#ffcf3d'], ['YANAKA', '#7dff6a']] },
    bridges: { words: ['MISSION', 'CHINATOWN', 'CASTRO', 'HAIGHT ST', 'NOB HILL', "FISHERMAN'S|WHARF", 'NORTH BEACH', 'UNION SQUARE', 'LOMBARD ST', 'EMBARCADERO', 'SOMA', 'TAQUERIA', 'SOURDOUGH', 'DIM SUM', 'BURRITOS', 'CHOWDER'],
      blades: ['TACOS', 'CRAB', 'SOMA', 'MISSION', 'CASTRO', 'HOTEL', 'BOOKS', 'DIM SUM', 'JAZZ', 'MARINA', 'BREW', 'PHO', 'SUNSET', 'RICHMOND', 'COFFEE', 'FOG'],
      ads: [['FOG CITY', '#9fd0ff'], ['GOLDEN GATE', '#ff6a3d'], ['HAIGHT ASHBURY', '#b06bff'], ['TWIN PEAKS', '#7dff6a'], ['ALCATRAZ', '#ffcf3d'], ['CABLE CAR', '#ff3d3d'], ['DOLORES PARK', '#3df0ff'], ['BAY NIGHTS', '#ff3d8b']] },
    kingpin: { words: ['TRASTEVERE', 'MONTI', 'TESTACCIO', 'VIA DEL CORSO', "CAMPO DE' FIORI", 'TERMINI', 'PIAZZA NAVONA', 'VIA VENETO', 'SAN LORENZO', 'PIGNETO', 'TRATTORIA', 'GELATERIA', 'PIZZERIA', 'OSTERIA', 'FORNO', 'TABACCHI'],
      blades: ['BAR', 'VINI', 'GELATO', 'PIZZA', 'CAFFÈ', 'MONTI', 'FORNO', 'PRATI', 'APERTO', 'PASTA', 'OSTERIA', 'SPQR', 'ROMA', 'PARIOLI', 'BIRRA', 'OSTIENSE'],
      ads: [['ROMA NOTTE', '#ff3d3d'], ['DOLCE VITA', '#ffd070'], ['FONTANA DI TREVI', '#3df0ff'], ['PIAZZA DI SPAGNA', '#ff3d8b'], ['APPIA ANTICA', '#e0b040'], ['AVENTINO', '#7dff6a'], ['FORO ROMANO', '#ff6a3d'], ['SPQR', '#e0b040']] }
  };
  let SIGN_CUR = SIGN_SETS.downtown, ADS = SIGN_CUR.ads.concat(GEN_ADS).slice(0, 8);
  W.SIGN = { words: 16, blades: 16, ads: 8, NEON };
  W.SIGN_SETS = SIGN_SETS;
  /* split a sign word into one or two lines: '|' forces a break; a long multi-word name breaks at the space nearest its middle */
  function signLines(g, word, font, maxW) {
    if (word.indexOf('|') >= 0) return word.split('|');
    g.font = font; if (g.measureText(word).width <= maxW * 1.12 || word.indexOf(' ') < 0) return [word];
    let best = -1; for (let k = 0; k < word.length; k++) if (word[k] === ' ' && (best < 0 || Math.abs(k - word.length / 2) < Math.abs(best - word.length / 2))) best = k;
    return [word.slice(0, best), word.slice(best + 1)];
  }
  function signAtlas(set) {
    const SIGN_WORDS = set.words, BLADES = set.blades, ADS = set.ads.concat(GEN_ADS).slice(0, 8);
    const A = 1024, t = canvasTex(A, A, (g) => {
      g.clearRect(0, 0, A, A);
      g.textAlign = 'center'; g.textBaseline = 'middle';
      SIGN_WORDS.forEach((word, i) => {      // 4×4 grid of 256×80 shop signs at y 0..320
        const col = NEON[i % NEON.length], x = (i % 4) * 256, y = Math.floor(i / 4) * 80;
        g.save(); g.translate(x, y);
        g.fillStyle = 'rgba(10,8,20,.9)'; g.fillRect(6, 8, 244, 64);
        g.strokeStyle = col; g.lineWidth = 4; g.shadowColor = col; g.shadowBlur = 14; g.strokeRect(10, 12, 236, 56);
        const L = signLines(g, word, '800 42px Arial Black, Arial, sans-serif', 222), two = L.length > 1;
        g.font = two ? '800 25px Arial Black, Arial, sans-serif' : '800 42px Arial Black, Arial, sans-serif';
        L.forEach((ln, q) => {
          const s = Math.min(two ? 1.15 : 1, (two ? 222 : 214) / g.measureText(ln).width);
          g.save(); g.translate(128, two ? 28 + q * 27 : 42); g.scale(s, two ? 1.06 : 1); g.fillStyle = '#fff'; g.shadowBlur = 18; g.fillText(ln, 0, 0); g.fillStyle = col; g.shadowBlur = 0; g.globalAlpha = .55; g.fillText(ln, 0, 0); g.restore();
        });
        g.restore();
      });
      BLADES.forEach((word, i) => {          // 16 vertical blade signs 64×256 at y 320..576
        const col = NEON[(i + 2) % NEON.length], x = i * 64, y = 320;
        g.save(); g.translate(x, y);
        g.fillStyle = 'rgba(8,6,16,.92)'; g.fillRect(6, 6, 52, 244);
        g.strokeStyle = col; g.lineWidth = 3; g.shadowColor = col; g.shadowBlur = 12; g.strokeRect(9, 9, 46, 238);
        const n = word.length, step = Math.min(44, 220 / n); g.font = '900 ' + Math.round(Math.min(34, step * 1.05)) + 'px Arial Black, Arial, sans-serif';
        for (let k = 0; k < n; k++) { g.fillStyle = '#fff'; g.shadowBlur = 14; g.fillText(word[k], 32, 128 + (k - (n - 1) / 2) * step); }
        g.globalAlpha = .5; g.fillStyle = col; g.shadowBlur = 0; for (let k = 0; k < n; k++) g.fillText(word[k], 32, 128 + (k - (n - 1) / 2) * step);
        g.restore();
      });
      ADS.forEach(([word, col], i) => {      // 2×4 billboards 512×112 at y 576..1024
        const x = (i % 2) * 512, y = 576 + Math.floor(i / 2) * 112;
        g.save(); g.translate(x, y);
        const gr = g.createLinearGradient(0, 0, 512, 112); gr.addColorStop(0, 'rgba(14,10,30,.95)'); gr.addColorStop(1, 'rgba(30,10,30,.95)'); g.fillStyle = gr; g.fillRect(6, 6, 500, 100);
        g.strokeStyle = col; g.lineWidth = 6; g.shadowColor = col; g.shadowBlur = 20; g.strokeRect(12, 12, 488, 88);
        g.font = '900 60px Arial Black, Arial, sans-serif'; const s = Math.min(1, 460 / g.measureText(word).width), sy = s < .75 ? Math.min(1, s * 1.35) : 1;
        g.translate(256, 58); g.scale(s, sy); g.fillStyle = col; g.shadowBlur = 26; g.fillText(word, 0, 0); g.fillStyle = '#fff'; g.shadowBlur = 8; g.globalAlpha = .85; g.fillText(word, 0, 0);
        g.restore();
      });
    });
    t.anisotropy = 4;
    const m = new THREE.MeshBasicMaterial({ map: t, transparent: true, alphaTest: .05, side: THREE.DoubleSide }); m.userData.order = 0; return m;
  }
  const signCache = {};
  /* K.signs(key): the sign atlas material for a city (cached; also selects the city's ad colours) */
  K.signs = (key) => {
    const set = SIGN_SETS[key] || SIGN_SETS.downtown;
    SIGN_CUR = set; ADS = set.ads.concat(GEN_ADS).slice(0, 8);
    return signCache[key] || (signCache[key] = signAtlas(set));
  };
  const A1 = 1 / 1024;
  W.signUV = i => { const x = (i % 4) * 256, y = Math.floor(i / 4) * 80; return [(x + 4) * A1, 1 - (y + 76) * A1, (x + 252) * A1, 1 - (y + 4) * A1]; };
  W.bladeUV = i => { const x = i * 64; return [(x + 3) * A1, 1 - (320 + 253) * A1, (x + 61) * A1, 1 - (320 + 3) * A1]; };
  W.adUV = i => { const x = (i % 2) * 512, y = 576 + Math.floor(i / 2) * 112; return [(x + 3) * A1, 1 - (y + 109) * A1, (x + 509) * A1, 1 - (y + 3) * A1]; };
  W.signColor = i => NEON[i % NEON.length]; W.bladeColor = i => NEON[(i + 2) % NEON.length]; W.adColor = i => ADS[i][1];
  /* ---------- districts ---------- */
  const GREENS = ['#1f6a3c', '#2a7a45', '#1a5a3a', '#2f6a2c', '#3a7a3a'];
  const BOX_COLS = ['#c0392b', '#2e86c1', '#d4ac0d', '#1e8449', '#ca6f1e', '#7d3c98', '#5d6d7e', '#a93226'];
  W.THEMES = {
    downtown: { env: { bg: '#070a12', hemi: '#7f95d6', hi: .34, moon: '#a9bcff', mi: .42, ground: '#0c0f16' }, lamp: '#ffb45a', pool: '#ff9a3a', sides: ['default'], h: [.35, 1.15], split: .6, park: .12, signs: .4, rim: [.7, 2.4], closed: 'building', puddle: ['#3df0ff', '#ff3d8b', '#ffb45a'], search: 2, steam: 4, cross: 1, accent: '#ffc23d', bill: '#ffc23d' },
    harbor: { env: { bg: '#060b13', hemi: '#6f9fd0', hi: .34, moon: '#9fd0ff', mi: .46, ground: '#0a0f15' }, lamp: '#ffc070', pool: '#ffa040', sides: ['default', 'brick'], h: [.3, .95], split: .6, park: .1, signs: .25, rim: [.6, 1.6], closed: 'roadworks', water: -1, cranes: 2, boats: 4, puddle: ['#ffc070', '#3df0ff'], steam: 1, cross: 1, accent: '#3df0ff', bill: '#3df0ff' },
    oldtown: { env: { bg: '#0b0908', hemi: '#c09a80', hi: .3, moon: '#ffd8b0', mi: .36, ground: '#100c0a' }, lamp: '#ffcf80', pool: '#ffb050', sides: ['brick'], roofs: .7, h: [.3, .75], split: .75, park: .22, signs: .22, rim: [.5, 1.2], closed: 'building', road: '#c8b8a8', puddle: ['#ffcf80', '#ff9a50'], cross: .5, accent: '#ffb050', bill: '#ffb050' },
    market: { env: { bg: '#0d0710', hemi: '#d080b0', hi: .3, moon: '#ffb0d0', mi: .3, ground: '#120a10' }, lamp: '#ff8a5a', pool: '#ff6a4a', sides: ['market', 'brick'], h: [.3, .7], split: .7, park: .05, signs: .8, rim: [.5, 1.5], closed: 'stalls', lanterns: .7, puddle: ['#ff3d8b', '#ffcf3d', '#3df0ff'], steam: 3, cross: .6, accent: '#ff3d8b', bill: '#ff3d8b' },
    uptown: { env: { bg: '#060a10', hemi: '#90b0e0', hi: .36, moon: '#c0d8ff', mi: .46, ground: '#0b1016' }, lamp: '#fff0c8', pool: '#ffe0a0', sides: ['glass', 'default'], h: [.5, 1.25], split: .5, park: .2, parkType: 'garden', signs: .2, gardens: .45, rim: [1.2, 3], search: 1, closed: 'building', puddle: ['#fff0c8', '#9fe3ff'], cross: 1, accent: '#9fe3ff', bill: '#9fe3ff' },
    docks: { env: { bg: '#080a0c', hemi: '#a09070', hi: .32, moon: '#ffcf90', mi: .42, ground: '#0e0d0b' }, lamp: '#ff9a30', pool: '#ff8a20', sides: ['warehouse'], h: [.3, .6], split: .2, park: 0, yards: .4, signs: .1, rim: [.5, 1], closed: 'containers', water: 1, cranes: 3, ship: 1, boats: 1, puddle: ['#ff9a30'], cross: 0, accent: '#ff9a30', bill: '#ff9a30' },
    projects: { env: { bg: '#07090a', hemi: '#7fa090', hi: .28, moon: '#b0d0c0', mi: .36, ground: '#0b0d0d' }, lamp: '#d8e890', pool: '#c0d870', sides: ['concrete'], h: [.6, 1.1], split: .25, park: .1, parkType: 'court', signs: .08, rim: [1, 2], closed: 'fence', barrels: 5, steam: 4, puddle: ['#d8e890'], cross: .3, accent: '#a6f03f', bill: '#a6f03f' },
    financial: { env: { bg: '#050810', hemi: '#80a8ff', hi: .38, moon: '#c8dcff', mi: .5, ground: '#090c14' }, lamp: '#e8f4ff', pool: '#b0d0ff', sides: ['glass'], h: [.6, 1.3], split: .4, park: .14, parkType: 'plaza', signs: .1, rim: [2, 4.5], antenna: 1, search: 3, closed: 'building', puddle: ['#9fe3ff', '#ffffff'], cross: 1, accent: '#7fb8ff', bill: '#7fb8ff' },
    bridges: { env: { bg: '#050912', hemi: '#7090c0', hi: .32, moon: '#a8c8ff', mi: .46, ground: '#0a0e16' }, lamp: '#ffc070', pool: '#ffa040', sides: ['default', 'brick'], h: [.35, .95], split: .6, park: .12, signs: .3, rim: [.6, 1.8], closed: 'roadworks', river: 3, boats: 3, puddle: ['#ffc070', '#3df0ff'], cross: 1, accent: '#9fd0ff', bill: '#9fd0ff' },
    kingpin: { env: { bg: '#0c0608', hemi: '#c07070', hi: .32, moon: '#ffb0a0', mi: .42, ground: '#100a0a' }, lamp: '#ffd070', pool: '#ffb040', sides: ['gold', 'glass'], h: [.5, 1.3], split: .5, park: .08, parkType: 'plaza', signs: .35, rim: [1.5, 4], antenna: 1, search: 4, searchCol: ['#ff3030', '#ffd070'], river: 4, boats: 2, closed: 'building', puddle: ['#ff3d3d', '#ffd070'], steam: 3, cross: 1, accent: '#e0b040', bill: '#e0b040' }
  };
  W.THEME_KEYS = Object.keys(W.THEMES);
  /* per-district look + street plan: facade styles, height mix, how many wide avenues (N-S, E-W), how many thin alleys */
  const THEME_X = {
    downtown: { styles: ['office', 'brick', 'deco', 'tower'], towerP: .18, shopP: .3, aves: [1, 1], alleys: .16, billP: .35, crown: ['#ffc23d', '#3df0ff', '#ff3d8b'] },
    harbor: { styles: ['brick', 'office', 'rust', 'teal'], towerP: .06, shopP: .35, aves: [1, 1], alleys: .3, billP: .2, crown: ['#3df0ff', '#ffc070'] },
    oldtown: { styles: ['haussmann', 'haussmann', 'brown'], towerP: 0, shopP: .5, aves: [0, 1], alleys: .5, billP: .1, crown: ['#ffb050'] },
    market: { styles: ['market', 'brick', 'deco'], towerP: .04, shopP: .6, aves: [1, 0], alleys: .45, billP: .45, crown: ['#ff3d8b', '#ffcf3d'] },
    uptown: { styles: ['glass', 'deco', 'office', 'tower'], towerP: .3, shopP: .15, aves: [2, 1], alleys: .08, billP: .15, crown: ['#9fe3ff', '#ffffff', '#b06bff'] },
    docks: { styles: ['warehouse', 'rust', 'warehouse'], towerP: 0, shopP: .1, aves: [1, 1], alleys: .22, billP: .12, ware: .7, crown: ['#ff9a30'] },
    projects: { styles: ['concrete', 'concrete', 'brown', 'teal'], towerP: .12, shopP: .2, aves: [1, 1], alleys: .32, billP: .08, slab: .45, crown: ['#a6f03f'] },
    financial: { styles: ['glass', 'tower', 'glass', 'office'], towerP: .45, shopP: .18, aves: [2, 2], alleys: .06, billP: .35, signs: .5, crown: ['#7fb8ff', '#ffffff', '#3df0ff'] },
    bridges: { styles: ['victorian', 'victorian', 'brick', 'office', 'teal', 'deco'], roofs: .45, towerP: .1, shopP: .3, aves: [1, 1], alleys: .3, billP: .25, crown: ['#9fd0ff', '#ffc070'] },
    kingpin: { styles: ['ochre', 'ochre', 'ochre', 'gold', 'glass', 'tower'], roofs: .3, towerP: .35, shopP: .2, aves: [2, 1], alleys: .2, billP: .3, crown: ['#ffd070', '#ff3d3d'] }
  };
  /* city flavour: which city each district is, parked-car palettes (taxi colours), roof slates */
  const CITY_X = {
    downtown: { city: 'New York', cars: ['#f2c200', '#f2c200', '#f2c200', '#d8d8d8', '#1b1b1f', '#c0392b', '#2e86c1'] },
    harbor: { city: 'Mumbai', cars: ['#161616', '#f2c200', '#161616', '#f2c200', '#d8d8d8', '#2e86c1', '#e8e8e0'] },
    oldtown: { city: 'Paris', cars: ['#d8d8d8', '#2e4a7a', '#1b1b1f', '#8a8a8a', '#c0392b', '#e8e8e0'], roofCols: ['#4a5058', '#3e444c', '#555b64'] },
    market: { city: 'Delhi', cars: ['#2a7a3a', '#f2c200', '#d8d8d8', '#1b1b1f', '#2a7a3a', '#c0392b'] },
    uptown: { city: 'London', cars: ['#1b1b1f', '#1b1b1f', '#c8102e', '#d8d8d8', '#2a3a5a', '#1b1b1f'] },
    docks: { city: 'Kolkata', cars: ['#f2c200', '#f2c200', '#f2c200', '#d8d8d8', '#1b1b1f', '#f2c200'] },
    projects: { city: 'Berlin', cars: ['#e8dcc0', '#e8dcc0', '#d8d8d8', '#1b1b1f', '#2a3a5a', '#5d6d7e'] },
    financial: { city: 'Tokyo', cars: ['#d8d8d8', '#1b1b1f', '#2a6a4a', '#e8e8e0', '#c0392b', '#f2c200'] },
    bridges: { city: 'San Francisco', cars: ['#8a1c1c', '#e8dcc0', '#2e5a8a', '#d8d8d8', '#1b1b1f', '#f2c200'], roofCols: ['#3a3e48', '#4a3a3a', '#2e3a44'] },
    kingpin: { city: 'Rome', cars: ['#e8e8e0', '#e8e8e0', '#d8d8d8', '#1b1b1f', '#c0392b', '#2e86c1'], roofCols: ['#a04a28', '#b0582e', '#8a3e22'] }
  };
  for (const k in THEME_X) Object.assign(W.THEMES[k], THEME_X[k], CITY_X[k]);

  const UQUAD = (() => { const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).toNonIndexed(); g.computeVertexNormals(); return g; })();
  const UBOX = (() => { const g = new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0).toNonIndexed(); g.computeVertexNormals(); return g; })();
  /* Colosseum arcade: one lit arch per texture tile, tiled round the ellipse */
  K.arch = lazy(() => {
    const t = canvasTex(64, 64, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#d0a466'); gr.addColorStop(1, '#a87a44'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
      g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(0, 0, w, 5); g.fillRect(0, h - 3, w, 3);
      g.fillStyle = 'rgba(255,230,180,.3)'; g.fillRect(0, 5, w, 2);
      g.fillStyle = 'rgba(0,0,0,.16)'; g.fillRect(0, 8, 5, h - 11); g.fillRect(w - 5, 8, 5, h - 11);
      g.beginPath(); g.moveTo(14, h - 3); g.lineTo(14, 30); g.arc(32, 30, 18, Math.PI, 0, false); g.lineTo(50, h - 3); g.closePath();
      const ag = g.createLinearGradient(0, 12, 0, h); ag.addColorStop(0, '#3a1e0c'); ag.addColorStop(.55, '#b85e20'); ag.addColorStop(1, '#ffc060'); g.fillStyle = ag; g.fill();
    });
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return new THREE.MeshBasicMaterial({ map: t, vertexColors: true, side: THREE.DoubleSide });
  });
  /* =====================================================================
     City landmarks: stylised low-poly monuments built from primitives.
     Everything is baked (floodlit vertex colours) into the city's merged neon mesh,
     so a landmark costs no extra draw calls; lights go into the glow-point cloud.
     Each builder gets the kit A (see buildCity) and places itself just past the
     north edge of the playable grid (or on the water), never on a road.
     ===================================================================== */
  const PI = Math.PI;
  /* an arched opening shape (rect + semicircle top) as a Path, for holes */
  function archPath(P, cx, y0, hw, ySpring) { P.moveTo(cx - hw, y0); P.lineTo(cx + hw, y0); P.lineTo(cx + hw, ySpring); P.absarc(cx, ySpring, hw, 0, PI, false); P.lineTo(cx - hw, y0); return P; }
  /* facade outline with one big arch cut up from the ground: width 2*hw, height h, arch half-width aw springing at ys */
  function archFacade(hw, h, aw, ys, holes) {
    const s = new THREE.Shape(); s.moveTo(-hw, 0); s.lineTo(-aw, 0); s.lineTo(-aw, ys); s.absarc(0, ys, aw, PI, 0, true); s.lineTo(aw, 0); s.lineTo(hw, 0); s.lineTo(hw, h); s.lineTo(-hw, h); s.lineTo(-hw, 0);
    for (const [cx, y0, w2, sp] of holes || []) s.holes.push(archPath(new THREE.Path(), cx, y0, w2, sp));
    return s;
  }
  /* square lattice tower section: four legs following prof [[y, halfWidth], ...] with X bracing and rings */
  function lattice(F, prof, colAt, t, opt) {
    opt = opt || {};
    const C = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    for (let k = 0; k < prof.length - 1; k++) {
      const [y0, h0] = prof[k], [y1, h1] = prof[k + 1], col = colAt((y0 + y1) / 2), lt = t * (.45 + h0 * .7);
      for (const [a, b] of C) F.beam([a * h0, y0, b * h0], [a * h1, y1, b * h1], lt, col);
      for (let q = 0; q < 4; q++) {
        const [a0, b0] = C[q], [a1, b1] = C[(q + 1) % 4];
        if (!opt.noX) { F.beam([a0 * h0, y0, b0 * h0], [a1 * h1, y1, b1 * h1], lt * .45, col); F.beam([a1 * h0, y0, b1 * h0], [a0 * h1, y1, b0 * h1], lt * .45, col); }
        F.beam([a0 * h1, y1, b0 * h1], [a1 * h1, y1, b1 * h1], lt * .55, col);
      }
    }
  }
  /* fluted cylinder (Qutub Minar style): radius alternates every other segment */
  function fluted(rb, rt, h, n, depth) {
    const g = new THREE.CylinderGeometry(rt, rb, h, n * 2, 1).translate(0, h / 2, 0), p = g.attributes.position, st = 2 * PI / (n * 2);
    for (let q = 0; q < p.count; q++) {
      const x = p.getX(q), z = p.getZ(q), r = Math.hypot(x, z); if (r < 1e-4) continue;
      const j = Math.round(((Math.atan2(x, z) + 2 * PI) % (2 * PI)) / st);
      if (j % 2) { p.setX(q, x * depth); p.setZ(q, z * depth); }
    }
    return g;
  }
  const CITY_LM = {
    /* ---------------- New York: Statue of Liberty in the harbour + Empire State ---------------- */
    downtown(A) {
      const N = -A.HZ;
      A.bay(-80, -.4, N - 1.4);
      /* Liberty Island */
      { const s = 1.45, x = -2.9, z = N - 3.7, F = A.frame(x, z, s, -.25);
        A.zone(x, z, 1.9, 1.9); A.flood(0, 3.6);
        F.cyl(0, 0, 0, 1.25, 1.18, .06, '#1f3a28', 20);
        const st = new THREE.Shape(); for (let k = 0; k <= 22; k++) { const a = k / 22 * 2 * PI, r = k % 2 ? .66 : .92; if (k) st.lineTo(Math.sin(a) * r, Math.cos(a) * r); else st.moveTo(Math.sin(a) * r, Math.cos(a) * r); }
        F.shape(st, .1, 0, .06, 0, '#8a8272', { rx: -PI / 2 });
        F.box(0, .16, 0, .74, .12, .74, '#a89a80'); F.box(0, .28, 0, .56, .5, .56, '#c4b494'); F.box(0, .78, 0, .64, .06, .64, '#b0a080');
        for (const [a, b] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) F.box(a * .2, .4, b * .2, a ? .3 : .3, .26, b ? .3 : .3, '#d2c2a0');
        const y = .84, CU = '#62c2a6';
        F.put(fluted(.22, .14, .78, 9, .84), 0, y, 0, CU, {});        // robe with folds
        F.cyl(0, y, 0, .235, .2, .08, '#4aa88c', 12);                // robe hem
        F.cyl(0, y + .62, 0, .15, .12, .32, CU, 9);                // torso
        F.cyl(0, y + .94, 0, .045, .045, .05, CU, 6);              // neck
        F.sph(0, y + 1.04, 0, .075, CU, { ws: 8, hs: 6 });          // head
        for (let k = 0; k < 7; k++) { const a = (k / 6 - .5) * PI * .95; F.beam([0, y + 1.07, 0], [Math.sin(a) * .17, y + 1.15 + Math.cos(a) * .07, .05 + Math.cos(a) * .09], .018, '#7ad8ba'); }
        F.beam([.1, y + .86, 0], [.16, y + 1.42, .02], .055, CU);   // raised arm
        F.cyl(.16, y + 1.38, .02, .03, .04, .08, '#c8a040', 6); F.cyl(.16, y + 1.46, .02, .03, .07, .06, '#e8c050', 8);
        F.cone(.16, y + 1.52, .02, .055, .13, '#ffd24a', 6, { flat: 1 });   // flame
        F.beam([-.11, y + .84, 0], [-.17, y + .62, .07], .05, CU);   // tablet arm
        F.box(-.17, y + .5, .09, .08, .2, .05, '#58b498', { rz: .25 });
        A.flame(F.wp(.16, y + 1.6, .02), .9 * s, '#ffc040');
        F.glow('#7dffd8', 1.9, .16, 0, y + .7, .1); F.glow('#ffe2a8', 1.2, .14, 0, .5, .4);
        for (let k = 0; k < 8; k++) { const a = k / 8 * 2 * PI; F.glow('#d8fff0', .22, .5, Math.sin(a) * .62, .2, Math.cos(a) * .62); }
        F.pool('#7dffd8', 2.6, .18, 0, 0);
      }
      /* Empire State: stepped art-deco shaft, lit crown, mast */
      
    },
    /* ---------------- Mumbai: Gateway of India on the bunder, Marine Drive necklace, CST dome ---------------- */
    harbor(A) {
      const N = -A.HZ, cz = N - 2.6;
      A.bay(-A.HX - 1.5, .6, cz, true);
      A.zoneR(-40, .6, N - 60, N - 1.2);
      /* Gateway of India */
      
      /* Marine Drive: the Queen's Necklace curving round the bay, art-deco frontage behind it */
      { const cx = -3.4, R = 6.6, a0 = 1.08 * PI, a1 = 1.68 * PI, n = 26, F = A.frame(0, 0, 1, 0);
        for (let k = 0; k < n; k++) {
          const a = a0 + (a1 - a0) * (k + .5) / n, ca = Math.cos(a), sa = Math.sin(a), ry = Math.atan2(-ca, -sa), seg = R * (a1 - a0) / n * 1.12;
          F.box(cx + ca * (R + 1.3), 0, cz + sa * (R + 1.3), seg * 1.6, .03, 2.4, A.TH.env.ground, { ry, flat: 1 });
          F.box(cx + ca * (R + .2), 0, cz + sa * (R + .2), seg, .04, .38, '#2c303a', { ry });
          F.box(cx + ca * R, 0, cz + sa * R, seg, .07, .06, '#6a6e78', { ry });
          A.glowAt('#ffe2a0', .5, .9, cx + ca * (R + .08), .3, cz + sa * (R + .08)); A.glowAt('#ffcf70', .9, .18, cx + ca * (R - .3), .02, cz + sa * (R - .3));
          if (k % 2 === 0) A.edifice(cx + ca * (R + 1.2), cz + sa * (R + 1.2), .62, .62, 'z', { y: 0, kind: 'mid', h: .45 + A.rng() * .55, style: 'deco' });
        }
      }
      /* CST: gothic terminus with its big ribbed dome */
      { const x = 3.2, z = N - 3.0, F = A.frame(x, z, 1.15, 0), ST = '#c9a97c'; A.zone(x, z, 1.7, 1.0); A.flood(0, 2.4);
        F.box(0, 0, 0, 2.6, .85, .9, ST); F.box(0, .85, 0, 2.66, .05, .96, '#a88a60');
        for (const r of [.2, .5]) for (let k = -5; k <= 5; k++) if (k) F.box(k * .22, r, .45, .1, .18, .02, '#ffd88a', { flat: 1 });
        for (const a of [-.75, .75]) F.shape(new THREE.Shape([new THREE.Vector2(-.28, 0), new THREE.Vector2(.28, 0), new THREE.Vector2(0, .34)]), .06, a, .9, .4, ST);
        for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { F.cyl(a * 1.24, .9, b * .4, .08, .08, .26, ST, 8); F.cone(a * 1.24, 1.16, b * .4, .1, .28, '#8a7c62', 8); }
        F.box(0, .9, 0, .72, .55, .72, ST);
        F.cyl(0, 1.45, 0, .34, .32, .26, '#b8986c', 8);
        F.sph(0, 1.7, 0, .34, '#c0a878', { half: 1, ws: 8, hs: 5, sy: 1.35 });
        F.cyl(0, 2.14, 0, .05, .02, .26, '#e8d090', 6);
        F.glow('#ffe0a0', 1.2, .55, 0, 2.38, 0); F.glow('#ffcf80', 3, .2, 0, .8, .5);
        for (let k = 0; k < 6; k++) F.glow('#ffd890', .45, .7, -1.1 + k * .44, .05, .55);
      }
    },
    /* ---------------- Paris: Eiffel Tower and the Arc de Triomphe ---------------- */
    oldtown(A) {
      const N = -A.HZ;
      
      { const s = 1.05, x = 3.1, z = N - 2.7, F = A.frame(x, z, s, 0), ST = '#d8c6a0'; A.zone(x, z, 1.1, .8); A.flood(0, 1.6);
        F.box(0, 0, 0, 1.5, .06, .7, '#8a7a62');
        F.shape(archFacade(.66, 1.2, .2, .62, [[-.48, .14, .08, .42], [.48, .14, .08, .42]]), .5, 0, .06, -.25, ST);
        F.box(0, 1.26, 0, 1.42, .06, .58, '#c0ae88'); F.box(0, 1.32, 0, 1.36, .22, .54, ST); F.box(0, 1.54, 0, 1.4, .04, .56, '#c0ae88');
        for (const a of [-1, 1]) F.box(a * .45, .5, .26, .3, .34, .02, '#b8a480');
        F.glow('#ffe0a8', 2.2, .12, 0, .8, .4); for (let k = 0; k < 5; k++) F.glow('#fff0c8', .3, .45, -.6 + k * .3, .08, .5);
        F.pool('#ffe0a8', 2.4, .25, 0, .5);
        A.flame(F.wp(0, .12, 0), .5, '#ffa040');
      }
    },
    /* ---------------- Delhi: India Gate with the eternal flame, Qutub Minar ---------------- */
    market(A) {
      const N = -A.HZ;
      
      { const s = 1.0, x = 3.1, z = N - 3.3, F = A.frame(x, z, s, 0); A.zone(x, z, .9, .9); A.flood(0, 4.4);
        F.cyl(0, 0, 0, .6, .58, .08, '#6a5040', 12);
        const T = [[1.15, .44, .36, '#bb5c3c', 12], [.9, .34, .29, '#c26440', 14], [.75, .28, .23, '#bb5c3c', 16], [.55, .225, .19, '#ddcab0', 16], [.5, .185, .15, '#c87050', 16]];
        let y = .08;
        T.forEach(([h, rb, rt, c, n], i) => {
          F.put(fluted(rb, rt, h, n, i === 3 ? .95 : .84), 0, y, 0, c, {});
          y += h; F.cyl(0, y, 0, rt + .03, rt + .085, .06, '#8a4a30', 16); F.cyl(0, y + .06, 0, rt + .085, rt + .085, .02, '#b87850', 16, { flat: 1 });
          for (let k = 0; k < 6; k++) { const a = k / 6 * 2 * PI; F.glow('#ffc880', .16, .4, Math.sin(a) * (rt + .09), y + .07, Math.cos(a) * (rt + .09)); }
          y += .085;
        });
        F.cyl(0, y, 0, .1, .1, .14, '#d8c8b0', 8); F.sph(0, y + .14, 0, .11, '#e0d0b8', { half: 1, ws: 8, hs: 4 }); F.cone(0, y + .24, 0, .025, .12, '#e0d0b8', 6);
        F.glow('#ff9a60', 2.6, .22, 0, 1.4, 0); F.pool('#ff9a60', 2.4, .32, 0, 0);
      }
    },
    /* ---------------- London: Elizabeth Tower + Parliament, phone boxes, double-deckers ---------------- */
    uptown(A) {
      const N = -A.HZ;
      { const x = -1.5, z = N - 2.7, F = A.frame(x, z, 1.05, 0), ST = '#c8a868', RIB = '#a8884c'; A.zone(x - 2.2, z, 2.4, 1.0); A.flood(0, 2.4);
        /* Palace of Westminster: long gothic wing with pinnacles, Victoria Tower at the far end */
        F.box(-1.95, 0, .05, 2.7, .95, .8, ST); F.box(-1.95, .95, .05, 2.6, .14, .58, '#4a4e5a');
        for (let k = 0; k < 17; k++) { const px = -3.2 + k * .16; F.box(px, 0, .46, .035, .95, .03, RIB); if (k % 2 === 0) F.cone(px, .95, .44, .035, .22, RIB, 4); if (k < 16) for (const yy of [.2, .56]) F.box(px + .08, yy, .455, .07, .2, .01, '#ffcf80', { flat: 1 }); }
        F.box(-3.6, 0, 0, .74, 2.2, .74, ST); for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) F.cone(-3.6 + a * .33, 2.2, b * .33, .05, .4, RIB, 6);
        for (let k = 0; k < 4; k++) F.box(-3.6 + (k - 1.5) * .16, .3, .375, .06, 1.6, .01, '#ffd890', { flat: 1 });
        F.glow('#ffd890', 3.6, .2, 0, 2.4, .4); F.glow('#ffd890', 3, .18, -2, .6, .5); F.pool('#ffd080', 3.2, .3, -.8, .6);
      }
      /* red phone boxes on street corners, red double-deckers parked outside the barricade */
      const keys = Object.keys(A.blockR); for (let k = 0; k < keys.length; k += 3) {
        const R = A.blockR[keys[k]], x = R.x0 + .2, z = R.z1 - .14, F = A.frame(x, z, 1, 0);
        F.box(0, .08, 0, .1, .22, .1, '#c8102e'); F.box(0, .3, 0, .11, .03, .11, '#a00c24'); F.box(0, .12, .051, .07, .13, .005, '#ffe6a0', { flat: 1 });
        A.glowAt('#ff6060', .3, .35, x, .22, z + .06);
      }
      for (const bx of [1.6, 3.8, 5.8]) { if (bx > A.HX + .5) continue; const F = A.frame(bx, N - 1.02, 1, 0);
        F.box(0, .03, 0, .74, .36, .24, '#d0182e'); F.box(0, .39, 0, .72, .012, .22, '#a01024');
        for (const yy of [.12, .25]) for (let k = 0; k < 5; k++) F.box(-.28 + k * .14, yy, .121, .1, .07, .005, '#e8c070', { flat: 1 });
        for (const wx of [-.24, .24]) F.cyl(wx, 0, .1, .045, .045, .05, '#111111', 8, { rx: PI / 2 });
        A.glowAt('#ffe0a0', .6, .18, bx, .2, N - .9); }
    },
    /* ---------------- Kolkata: Victoria Memorial + Howrah-style cantilever bridge over the river ---------------- */
    docks(A) {
      const N = -A.HZ;
      A.bay(-.2, A.HX + 1.5, N - 1.4);
      
      /* the bridge: two great lattice towers, cantilever arms, a suspended span in the middle */
      { const z = N - 3.4, F = A.frame(0, z, 1, 0), SC = '#9aa8b4';
        const X = [-1.0, .7, 2.4, 4.1, 5.8, 7.5], Y = [.95, 2.7, 1.35, 1.35, 2.7, .95], top = x => { for (let k = 0; k < 5; k++) if (x <= X[k + 1]) return Y[k] + (Y[k + 1] - Y[k]) * (x - X[k]) / (X[k + 1] - X[k]); return Y[5]; };
        A.zone(3.2, z, 4.6, .6); A.flood(0, 3);
        F.box(3.25, .36, 0, 8.6, .07, .62, '#3a3e46');
        for (const zz of [-.32, .32]) {
          for (let k = 0; k < 5; k++) F.beam([X[k], Y[k], zz], [X[k + 1], Y[k + 1], zz], .06, SC);
          F.beam([X[0], .44, zz], [X[5], .44, zz], .06, SC);
          for (let x = X[0], q = 0; x < X[5] - .01; x += .35, q++) {
            const x1 = Math.min(X[5], x + .35); F.beam([x, .44, zz], [x, top(x), zz], .025, SC);
            if (q % 2) F.beam([x, .44, zz], [x1, top(x1), zz], .022, SC); else F.beam([x, top(x), zz], [x1, .44, zz], .022, SC);
          }
          for (const tx of [X[1], X[4]]) { F.beam([tx - .25, 0, zz], [tx, Y[1] + .1, zz], .09, SC); F.beam([tx + .25, 0, zz], [tx, Y[1] + .1, zz], .09, SC); }
        }
        for (let x = X[0] + .2; x < X[5]; x += .7) F.beam([x, top(x), -.32], [x, top(x), .32], .03, SC);
        for (const tx of [X[1], X[4]]) { F.box(tx, 0, 0, .6, .4, .9, '#4a4e56'); A.blink(tx, Y[1] + .16, z, .45); F.glow('#bcd8ff', 2.2, .2, tx, 1.4, .4); }
        for (let x = X[0]; x <= X[5] + .01; x += .22) { F.glow('#fff2d0', .2, .85, x, top(x) + .03, .33); F.glow('#ffd890', .26, .6, x, .5, .33); }
        for (let x = X[0] + .3; x < X[5]; x += .9) A.streakAt(x, z + .9, '#ffd890', .12, 1.6, .25);
      }
    },
    /* ---------------- Berlin: Brandenburg Gate + Fernsehturm ---------------- */
    projects(A) {
      const N = -A.HZ;
      
      { const x = 3.2, z = N - 3.4, F = A.frame(x, z, 1, 0); A.zone(x, z, .8, .8); A.flood(0, 5.2);
        F.box(0, 0, 0, 1.0, .2, .8, '#5a6068');
        F.cyl(0, .2, 0, .17, .095, 3.25, '#c4c8cc', 12);
        F.sph(0, 3.62, 0, .42, '#a4aeba', { ws: 16, hs: 10 });
        F.cyl(0, 3.5, 0, .432, .432, .07, '#ffe2b0', 20, { flat: 1 });
        F.cyl(0, 4.0, 0, .065, .055, .36, '#c4c8cc', 8);
        for (let k = 0; k < 6; k++) F.cyl(0, 4.36 + k * .14, 0, .045 - k * .004, .042 - k * .004, .14, k % 2 ? '#ffffff' : '#e02020', 6);
        A.blink(x, 5.25, z, .55);
        for (let k = 0; k < 14; k++) { const a = k / 14 * 2 * PI; F.glow('#ffe2b0', .16, .6, Math.sin(a) * .45, 3.54, Math.cos(a) * .45); }
        F.glow('#cfe0ff', 1.6, .25, 0, 3.7, .2); F.glow('#cfe0ff', 1.8, .15, 0, 1.4, .2);
      }
    },
    /* ---------------- Tokyo: Tokyo Tower ---------------- */
    financial(A) {
      const N = -A.HZ;
      /* Tokyo Skytree on the skyline (Tokyo Tower stands inside the map) */
      { const x = -2.4, z = N - 3.8, F = A.frame(x, z, 1, 0), WH = () => '#d8e4f0'; A.zone(x, z, .8, .8); A.flood(0, 6.4);
        F.cyl(0, 0, 0, .62, .62, .14, '#2a2e38', 3);
        lattice(F, [[.14, .4], [1.2, .3], [2.2, .21], [3.0, .16]], WH, .05);
        F.cyl(0, 3.0, 0, .3, .26, .2, '#9fb8d0', 16); F.cyl(0, 3.2, 0, .31, .31, .05, '#cfe8ff', 16, { flat: 1 }); F.cyl(0, 3.25, 0, .24, .2, .1, '#9fb8d0', 16);
        F.cyl(0, 3.35, 0, .14, .11, .85, '#d8e4f0', 10);
        F.cyl(0, 4.2, 0, .19, .16, .1, '#9fb8d0', 12); F.cyl(0, 4.3, 0, .2, .2, .03, '#cfe8ff', 12, { flat: 1 });
        F.cyl(0, 4.33, 0, .07, .025, 1.15, '#e8eef4', 8); F.blink(0, 5.5, 0, .55);
        for (let k = 0; k < 40; k++) { const y = .2 + k * .07, hw = .4 - y * .08; F.glow(k % 3 ? '#7fb8ff' : '#b090ff', .16, .8, (k % 2 ? 1 : -1) * hw, y, hw); }
        for (let k = 0; k < 12; k++) { const a = k / 12 * 2 * PI; F.glow('#cfe8ff', .14, .9, Math.sin(a) * .32, 3.22, Math.cos(a) * .32); }
        F.glow('#7fb8ff', 2.6, .16, 0, 2.2, .2); F.glow('#ffffff', .9, .5, 0, 3.2, 0); F.pool('#7fb8ff', 2.6, .3, 0, 0);
      }
    },
    /* ---------------- San Francisco: Golden Gate across the bay + Transamerica pyramid ---------------- */
    bridges(A) {
      const N = -A.HZ, z = N - 4.4, OR = '#c8402e';
      A.bay(-80, 2.3, N - 1.4);
      { const F = A.frame(0, z, 1, 0), T = [-4.3, .9], HT0 = 3.3, D = .55, xa = 3.0, xw = -11; A.zone(-4, z, 7.2, .5); A.flood(0, 3.6);
        F.box((xw + xa) / 2, D - .1, 0, xa - xw, .1, .5, OR); F.box((xw + xa) / 2, D - .2, 0, xa - xw, .1, .4, '#8a2a20');
        F.box(xa + .3, 0, 0, .7, .65, .8, '#6a6258');
        for (const tx of T) {
          F.box(tx, 0, 0, .5, .3, .8, '#5a5a60');
          for (const zz of [-.25, .25]) { F.box(tx, .3, zz, .15, HT0 - .3, .15, OR); F.box(tx, HT0 - .4, zz, .17, .4, .17, OR); }
          for (const yy of [1.0, 1.85, 2.6, HT0 - .12]) F.box(tx, yy, 0, .12, .16, .5, OR);
          F.glow('#ff8060', 2.2, .22, tx, 1.6, .3); A.blink(tx, HT0 + .08, z - .25, .45); A.blink(tx, HT0 + .08, z + .25, .45);
          F.glow('#ffd0a0', .7, .5, tx, .4, .4);
        }
        const cab = (x0, y0, x1, y1, sag, n) => { const pts = []; for (let k = 0; k <= n; k++) { const u = k / n, x = x0 + (x1 - x0) * u, y = y0 + (y1 - y0) * u - sag * 4 * u * (1 - u); pts.push([x, y]); } return pts; };
        const spans = [cab(T[0], HT0, T[1], HT0, HT0 - D - .12, 18), cab(xw, D + .05, T[0], HT0, .5, 10), cab(T[1], HT0, xa, D + .1, .3, 5)];
        for (const zz of [-.25, .25]) for (const P of spans) for (let k = 0; k < P.length - 1; k++) {
          F.beam([P[k][0], P[k][1], zz], [P[k + 1][0], P[k + 1][1], zz], .04, OR);
          if (P[k][1] > D + .15) F.beam([P[k][0], D, zz], [P[k][0], P[k][1], zz], .014, '#d86050');
        }
        for (let x = xw; x < xa; x += .38) { F.glow('#ffc070', .3, .9, x, D + .07, .27); F.glow('#ffc070', .3, .7, x, D + .07, -.27); }
        for (let x = xw + .5; x < xa; x += 1.1) A.streakAt(x, z + .4, '#ffb060', .14, 1.8, .25);
      }
      
    },
    /* ---------------- Rome: the Colosseum + St Peter's dome ---------------- */
    kingpin(A) {
      const N = -A.HZ;
      
      { const s = 1.2, x = 3.2, z = N - 3.5, F = A.frame(x, z, s, 0), TV = '#dccfb2'; A.zone(x, z, 1.4, 1.2); A.flood(0, 3);
        F.box(0, 0, .5, 2.0, .86, .46, TV); F.box(0, .86, .5, 2.04, .14, .5, '#c8bc9e');
        for (let k = 0; k < 8; k++) F.cyl(-.7 + k * .2, 0, .76, .045, .045, .78, '#f0e6d0', 8);
        F.shape(new THREE.Shape([new THREE.Vector2(-.42, 0), new THREE.Vector2(.42, 0), new THREE.Vector2(0, .22)]), .05, 0, .86, .7, TV);
        for (let k = 0; k < 11; k++) F.cone(-.9 + k * .18, 1.0, .7, .025, .1, '#f0e6d0', 4);
        for (const r of [.18, .5]) for (let k = 0; k < 7; k++) F.box(-.6 + k * .2, r, .735, .07, .16, .01, '#ffd890', { flat: 1 });
        F.box(0, 0, -.35, 1.3, .9, 1.2, '#cdbf9e');
        F.cyl(0, .9, -.35, .54, .52, .44, TV, 16);
        for (let k = 0; k < 16; k++) { const a = k / 16 * 2 * PI; F.box(Math.sin(a) * .55, .9, -.35 + Math.cos(a) * .55, .05, .44, .05, '#f0e6d0'); F.glow('#ffd890', .14, .8, Math.sin(a) * .56, 1.1, -.35 + Math.cos(a) * .56); }
        F.sph(0, 1.34, -.35, .56, '#c4cad0', { half: 1, ws: 16, hs: 6, sy: 1.25 });
        for (let k = 0; k < 8; k++) { const a = k / 8 * 2 * PI; let p = null; for (let q = 0; q <= 4; q++) { const ph = q / 4 * PI / 2, P = [Math.sin(a) * Math.cos(ph) * .565, 1.34 + Math.sin(ph) * .56 * 1.25, -.35 + Math.cos(a) * Math.cos(ph) * .565]; if (p) F.beam(p, P, .028, '#ece4d4'); p = P; } }
        F.cyl(0, 2.04, -.35, .1, .09, .22, '#e8e0d0', 8); F.cone(0, 2.26, -.35, .1, .18, '#c4cad0', 8); F.beam([0, 2.42, -.35], [0, 2.62, -.35], .025, '#ffe8a0', { flat: 1 }); F.box(0, 2.54, -.35, .1, .022, .022, '#ffe8a0', { flat: 1 });
        for (const a of [-1, 1]) F.sph(a * .82, .9, -.3, .18, '#c4cad0', { half: 1, ws: 8, hs: 4, sy: 1.3 });
        F.glow('#e8eeff', 2.8, .24, 0, 1.8, -.1); F.glow('#ffd890', 3, .2, 0, .5, .8); F.pool('#ffd890', 3.4, .3, 0, .8);
      }
    }
  };

  /* each city's in-map monument: built on one city block (a lit plaza) inside the playable grid.
     hw/hd: local half footprint at scale 1; s: preferred scale (shrunk to fit the block). */
  const CITY_IN = {
    downtown: { name: 'EMPIRE STATE', hw: .7, hd: .56, s: .85, build(A, x, z, s) { const F = A.frame(x, z, s, 0);
        A.shell('deco', x, z, 1.3 * s, 1.0 * s, 0, .7 * s); A.shell('office', x, z, .92 * s, .72 * s, .7 * s, 2.5 * s, 0); A.shell('office', x, z, .7 * s, .56 * s, 3.2 * s, .4 * s, 0); A.shell('deco', x, z, .52 * s, .44 * s, 3.6 * s, .3 * s, 0);
        A.flood(0, 4.6);
        for (const [w, d, y] of [[1.32, 1.02, .7], [.94, .74, 3.2], [.72, .58, 3.6]]) F.box(0, y - .03, 0, w, .03, d, '#ffd27a', { flat: 1 });
        const T = [['#ffe9b0', .4, 3.9], ['#ffd27a', .33, 4.02], ['#ffe9b0', .26, 4.14], ['#ffd27a', .19, 4.26]];
        for (const [c, w, y] of T) F.box(0, y, 0, w, .12, w * .85, c, { flat: 1 });
        F.cyl(0, 4.38, 0, .08, .05, .36, '#c8c8d8', 8); F.beam([0, 4.74, 0], [0, 5.3, 0], .022, '#c8c8d8'); F.blink(0, 5.32, 0, .6);
        F.glow('#ffd27a', 2.0, .35, 0, 4.1, .1); F.glow('#ffffff', .7, .5, 0, 4.55, 0);
      } },
    harbor: { name: 'GATEWAY OF INDIA', hw: 1.25, hd: 0.62, s: 1.3, build(A, x, z, s) { const F = A.frame(x, z, s, 0), BAS = '#d9b274';
        A.flood(0, 2.2);
        F.box(0, 0, 0, 2.4, .08, 1.0, '#8a7a62');
        F.shape(archFacade(1, 1.25, .26, .78, [[-.63, .12, .12, .5], [.63, .12, .12, .5], [-.63, .78, .08, .95], [.63, .78, .08, .95]]), .7, 0, .08, -.35, BAS);
        F.box(0, 1.33, 0, 2.1, .06, .8, '#c49c60'); F.box(0, 1.39, 0, 1.98, .14, .7, BAS);
        F.box(0, 1.53, .1, .9, .1, .3, '#e0bc80');
        /* carved jali screens either side of the great arch, and the central dome behind the parapet */
        for (const a of [-1, 1]) for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) F.box(a * (.38 + c * .07), .95 + r * .09, .352, .045, .06, .006, '#ffe2a0', { flat: 1 });
        for (const a of [-1, 1]) for (let r = 0; r < 2; r++) F.box(a * .63, .62 + r * .3, .352, .14, .025, .006, '#a88450');
        F.sph(0, 1.55, -.12, .24, '#e0bc80', { half: 1, ws: 12, hs: 4, sy: .8 }); F.cone(0, 1.74, -.12, .03, .12, '#e8c88a', 6);
        for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { F.cyl(a * .8, 1.39, b * .24, .1, .09, .34, BAS, 8); F.sph(a * .8, 1.73, b * .24, .1, '#e8c88a', { half: 1, ws: 8, hs: 4 }); F.cone(a * .8, 1.82, b * .24, .025, .1, '#e8c88a', 6); }
        for (let k = 0; k < 7; k++) F.glow('#ffd890', .4, .45, -1.05 + k * .35, .12, .58);
        F.glow('#ffcf80', 3.4, .12, 0, .9, .4); F.pool('#ffcf80', 3, .3, 0, .9);
      } },
    oldtown: { name: 'EIFFEL TOWER', hw: 1.15, hd: 1.15, s: 1.12, build(A, x, z, s) { const F = A.frame(x, z, s, 0), G = '#d0963a', gold = () => G; A.flood(0, 5.4);
        for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {       /* four splayed piers */
          const P0 = [a * .95, 0, b * .95], P1 = [a * .6, 1.0, b * .6];
          for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) F.beam([P0[0] + u * .17, 0, P0[2] + v * .17], [P1[0] + u * .11, 1.0, P1[2] + v * .11], .04, G);
          for (const y of [.33, .66]) { const k = y, cxp = P0[0] + (P1[0] - P0[0]) * k, czp = P0[2] + (P1[2] - P0[2]) * k, hw = .17 - .06 * k; F.box(cxp, y, czp, hw * 2, .03, hw * 2, G); }
          F.cyl(P0[0], 0, P0[2], .26, .24, .06, '#6a5a40', 4, { ry: PI / 4 });
        }
        for (const [px, pz, ry] of [[0, .78, 0], [0, -.78, 0], [.78, 0, PI / 2], [-.78, 0, PI / 2]]) F.put(new THREE.TorusGeometry(.52, .035, 4, 14, PI), px, .42, pz, G, { ry });
        F.box(0, .98, 0, 1.5, .1, 1.5, '#b07a2a'); for (const b of [1, -1]) F.box(0, 1.06, b * .7, 1.44, .03, .02, '#ffcf70', { flat: 1 }); for (const a of [1, -1]) F.box(a * .7, 1.06, 0, .02, .03, 1.44, '#ffcf70', { flat: 1 });
        lattice(F, [[1.11, .52], [1.6, .41], [2.1, .32]], gold, .07);
        F.box(0, 2.1, 0, .78, .07, .78, '#b07a2a');
        lattice(F, [[2.17, .3], [2.7, .2], [3.3, .125], [3.9, .075], [4.4, .045]], gold, .06);
        F.box(0, 4.4, 0, .14, .14, .14, '#ffd27a', { flat: 1 }); F.cyl(0, 4.54, 0, .03, .015, .5, G, 6);
        for (let k = 0; k < 70; k++) { const y = A.rng() * 4.4, hw = y < 1 ? .95 - y * .35 : y < 2.1 ? .52 - (y - 1.1) * .2 : .3 - (y - 2.17) * .115; const sd = A.rng() * 4 | 0, u = (A.rng() * 2 - 1) * hw; F.glow(A.rng() < .25 ? '#ffffff' : '#ffc860', .14, .9, sd < 2 ? u : (sd === 2 ? hw : -hw), y, sd < 2 ? (sd ? hw : -hw) : u); }
        F.glow('#ffb040', 4.2, .1, 0, 2.2, 0); F.glow('#fff2c0', .9, .8, 0, 4.6, 0);
        F.pool('#ffb040', 3.6, .3, 0, 0);
      } },
    market: { name: 'INDIA GATE', hw: 0.82, hd: 1.08, s: 1.25, build(A, x, z, s) { const F = A.frame(x, z, s, 0), ST = '#cc9c6c'; A.flood(0, 3.2);
        F.box(0, 0, 0, 1.6, .06, .7, '#7a6450');
        F.shape(archFacade(.65, 1.95, .24, .95), .46, 0, .06, -.23, ST);
        F.box(0, 2.01, 0, 1.42, .08, .56, '#b88a5c'); F.box(0, 2.09, 0, 1.06, .3, .44, ST); F.box(0, 2.39, 0, .74, .08, .34, '#b88a5c');
        F.cyl(0, 2.47, 0, .22, .2, .07, ST, 10); F.sph(0, 2.54, 0, .19, '#d8ac7c', { half: 1, ws: 10, hs: 4, sy: .55 });
        F.box(0, 1.55, .235, .5, .1, .02, '#ffe0a0', { flat: 1 });
        F.box(0, .06, .75, .3, .12, .3, '#2a2420');
        A.flame(F.wp(0, .28, .75), .9, '#ff9a30'); for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) F.glow('#ffb050', .35, .9, a * .3, .2, .75 + b * .3);
        F.glow('#ffcf90', 3.2, .22, 0, 1.2, .3); F.pool('#ffb060', 3, .32, 0, .6);
      } },
    docks: { name: 'VICTORIA MEMORIAL', hw: 1.47, hd: 1.0, s: 1.1, build(A, x, z, s) { const F = A.frame(x, z, s, 0), WM = '#c8cad0'; A.flood(0, 2.4);
        F.box(0, 0, 0, 2.9, .2, 1.4, '#c8c4ba'); F.box(0, .2, 0, 2.4, .55, 1.05, WM); F.box(0, .75, 0, 2.46, .05, 1.1, '#d0ccc4');
        F.box(0, .2, .55, .86, .62, .2, WM); for (let k = 0; k < 4; k++) F.cyl(-.3 + k * .2, .2, .68, .04, .04, .55, '#e0e0e4', 8);
        F.shape(new THREE.Shape([new THREE.Vector2(-.46, 0), new THREE.Vector2(.46, 0), new THREE.Vector2(0, .2)]), .06, 0, .82, .6, WM);
        for (const r of [.32, .55]) for (let k = -4; k <= 4; k++) if (Math.abs(k) > 1) F.box(k * .26, r, .53, .08, .14, .01, '#fff0c8', { flat: 1 });
        for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { F.cyl(a * 1.05, .8, b * .38, .15, .15, .2, WM, 8); F.sph(a * 1.05, 1.0, b * .38, .16, '#d4d6dc', { half: 1, ws: 8, hs: 4, sy: 1.25 }); F.cone(a * 1.05, 1.18, b * .38, .025, .1, '#f4f2ee', 6); }
        F.cyl(0, .8, 0, .44, .42, .32, WM, 16);
        for (let k = 0; k < 16; k++) { const a = k / 16 * 2 * PI; F.box(Math.sin(a) * .445, .82, Math.cos(a) * .445, .04, .28, .04, '#dcdce0'); }
        F.sph(0, 1.12, 0, .46, '#d4d6dc', { half: 1, ws: 16, hs: 6, sy: 1.15 });
        F.cyl(0, 1.64, 0, .1, .08, .18, WM, 8); F.sph(0, 1.82, 0, .09, '#f4f2ee', { half: 1, ws: 8, hs: 3 });
        F.beam([0, 1.88, 0], [0, 2.1, 0], .05, '#2a2a2a'); F.beam([0, 2.04, 0], [-.11, 2.14, -.03], .025, '#2a2a2a'); F.beam([0, 2.04, 0], [.11, 2.14, -.03], .025, '#2a2a2a');
        F.box(0, .0, 1.15, 1.5, .02, .45, '#153a5a', { flat: 1 }); F.glow('#9fd0ff', 1.6, .25, 0, .05, 1.15);
        F.glow('#dce8ff', 3.2, .1, 0, 1.1, .4); F.pool('#dce8ff', 3.2, .2, 0, .6);
        for (let k = 0; k < 7; k++) F.glow('#e8f0ff', .35, .45, -1.2 + k * .4, .12, .78);
      } },
    projects: { name: 'BRANDENBURG GATE', hw: 1.32, hd: 0.5, s: 1.2, build(A, x, z, s) { const F = A.frame(x, z, s, 0), ST = '#dccca4'; A.flood(0, 1.6);
        F.box(0, 0, 0, 2.6, .06, .76, '#8a826e');
        const XS = [-1.05, -.63, -.21, .21, .63, 1.05];
        for (const cx of XS) { for (const cz of [-.24, .24]) F.cyl(cx, .06, cz, .07, .062, .8, ST, 10); F.box(cx, .06, 0, .1, .78, .4, '#c8b890'); }
        F.box(0, .86, 0, 2.5, .15, .66, ST); F.box(0, .93, .335, 2.4, .03, .01, '#fff0c0', { flat: 1 });
        F.box(0, 1.01, 0, 1.3, .2, .52, ST); F.box(0, 1.21, 0, .92, .06, .44, '#c8b890');
        const Q = '#4a6e5e'; F.box(0, 1.27, -.02, .16, .12, .12, Q);
        for (let k = 0; k < 4; k++) { const hx = (k - 1.5) * .08; F.box(hx, 1.27, .12, .045, .08, .2, Q); F.box(hx, 1.33, .22, .04, .06, .06, Q, { rx: -.5 }); }
        F.beam([0, 1.33, -.02], [0, 1.55, -.02], .04, Q); F.beam([.04, 1.4, -.02], [.06, 1.68, -.02], .015, Q); F.box(.06, 1.68, -.02, .07, .05, .02, Q);
        F.glow('#ffe6b0', 3.4, .14, 0, .7, .45); for (let k = 0; k < 6; k++) F.glow('#fff0c8', .34, .5, XS[k], .08, .52); F.pool('#ffe6b0', 3.4, .3, 0, .6);
      } },
    financial: { name: 'TOKYO TOWER', hw: 0.86, hd: 0.86, s: 1.12, build(A, x, z, s) { const F = A.frame(x, z, s, 0); A.flood(0, 5);
        const band = y => Math.floor(y / .42) % 2 ? '#f4eee6' : '#ff5a16';
        F.box(0, 0, 0, 1.7, .3, 1.7, '#2a2e38'); for (const [ry, px, pz] of [[0, 0, .86], [PI / 2, .86, 0]]) F.box(px, .06, pz, ry ? .01 : 1.5, .16, ry ? 1.5 : .01, '#9fe3ff', { flat: 1 });
        lattice(F, [[.3, .82], [.8, .64], [1.3, .5], [1.8, .38]], band, .08);
        F.box(0, 1.8, 0, .9, .26, .9, '#c8c4bc'); F.box(0, 1.87, 0, .92, .08, .92, '#e8c890', { flat: 1 });
        lattice(F, [[2.06, .33], [2.6, .23], [3.1, .15]], band, .065);
        F.box(0, 3.1, 0, .34, .12, .34, '#e8c890', { flat: 1 });
        lattice(F, [[3.22, .13], [3.7, .065]], band, .05, { noX: 1 });
        for (let k = 0; k < 5; k++) F.cyl(0, 3.7 + k * .18, 0, .045 - k * .006, .04 - k * .006, .18, k % 2 ? '#f4eee6' : '#ff5a16', 6);
        F.blink(0, 4.62, 0, .55);
        for (let k = 0; k < 60; k++) { const y = .3 + A.rng() * 3.3, hw = y < 1.8 ? .82 - (y - .3) * .29 : .33 - (y - 2.06) * .17; const sd = A.rng() * 4 | 0, u = (A.rng() * 2 - 1) * hw; F.glow('#ffa050', .16, .9, sd < 2 ? u : (sd === 2 ? hw : -hw), y, sd < 2 ? (sd ? hw : -hw) : u); }
        F.glow('#ff7a30', 4, .16, 0, 1.9, 0); F.glow('#fff2d0', 1.0, .25, 0, 1.92, .5); F.pool('#ff7a30', 3.4, .32, 0, 0);
      } },
    bridges: { name: 'TRANSAMERICA', hw: 0.72, hd: 0.72, s: 1.25, build(A, x, z, s) { const F = A.frame(x, z, s, 0); A.flood(0, 4.4);
        F.box(0, 0, 0, 1.4, .08, 1.4, '#3a3e46');
        F.cone(0, .08, 0, .76, 4.3, '#a8aaa8', 4, { ry: PI / 4 });
        for (const a of [-1, 1]) F.box(a * .2, 2.55, 0, .12, .9, .26, '#d0cec6');
        for (let k = 0; k < 9; k++) { const y = .35 + k * .38, hw = .54 * (1 - (y - .08) / 4.3); F.box(0, y, hw + .005, hw * 1.7, .03, .01, '#fff0c8', { flat: 1 }); }
        A.blink(x, 4.42, z, .5); F.glow('#ffffff', 1.2, .2, 0, 3.9, 0); F.glow('#dce8ff', 2.4, .1, 0, 1.4, .3);
      } },
    kingpin: { name: 'COLOSSEUM', hw: 1.76, hd: 1.36, s: 1.1, build(A, x, z, s) { const F = A.frame(x, z, s, 0), rx = 1.55, rz = 1.2, RH = .36; A.flood(0, 2);
        const AM = A.archMat();
        const wall = (t0, t1, rows, kx, kz) => { const n = Math.max(2, Math.round(40 * (t1 - t0) / (2 * PI))), g = new THREE.CylinderGeometry(1, 1, rows * RH, n, 1, true, t0, t1 - t0).translate(0, rows * RH / 2, 0), uv = g.attributes.uv; for (let q = 0; q < uv.count; q++) uv.setXY(q, uv.getX(q) * n, uv.getY(q) * rows); F.put(g, 0, .06, 0, '#ffffff', { sx: kx, sz: kz, mat: AM, smooth: 1 }); };
        F.cyl(0, 0, 0, 1, 1, .06, '#5a4a38', 32, { sx: rx * 1.12, sz: rz * 1.12 });
        wall(.62 * PI, 1.38 * PI, 4, rx, rz); wall(.5 * PI, .62 * PI, 3, rx, rz); wall(1.38 * PI, 1.5 * PI, 3, rx, rz); wall(-.5 * PI, .5 * PI, 2, rx, rz);
        wall(0, 2 * PI, 3, rx * .82, rz * .8);
        const ring = (y, r0, r1, c) => F.put(new THREE.RingGeometry(r0, r1, 32).rotateX(-PI / 2), 0, y, 0, c, { sx: rx, sz: rz });
        ring(1.14, .7, .82, '#8a6a48'); ring(.86, .58, .7, '#6a5038'); ring(.58, .47, .58, '#5a4430'); ring(.07, 0, .47, '#7a6040');
        for (let k = 0; k < 18; k++) { const a = -.5 * PI + k / 17 * PI; F.glow('#ffb050', .9, .45, Math.sin(a) * rx * 1.08, .12, Math.cos(a) * rz * 1.08); }
        F.glow('#ffc070', 4, .2, 0, .8, 0); F.pool('#ffb050', 4.4, .3, 0, .4);
      } },
    uptown: { name: 'BIG BEN', hw: .48, hd: .48, s: 1.15, build(A, x, z, s) { const F = A.frame(x, z, s, 0), ST = '#c8a868', RIB = '#a8884c'; A.flood(0, 5);
        F.box(0, 0, 0, .64, 2.9, .64, ST);
        for (const k of [-.2, 0, .2]) { F.box(k, 0, .33, .035, 2.86, .03, RIB); F.box(.33, 0, k, .03, 2.86, .035, RIB); }
        for (let r = 0; r < 6; r++) F.box(0, .5 + r * .4, .325, .26, .04, .015, '#ffd890', { flat: 1 });
        F.box(0, 2.9, 0, .8, .8, .8, ST); F.box(0, 3.7, 0, .86, .06, .86, RIB);
        for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { F.box(a * .4, 2.9, b * .4, .07, .8, .07, RIB); F.cone(a * .4, 3.76, b * .4, .04, .32, RIB, 4); }
        for (const [ry, px, pz] of [[0, 0, .412], [PI / 2, .412, 0]]) for (let k = 0; k < 12; k++) { const a = k / 12 * 2 * PI, ox = Math.sin(a) * .25, oy = Math.cos(a) * .25; F.box(ry ? px + .003 : ox, 3.29 + oy, ry ? ox : pz + .003, ry ? .006 : .025, .025, ry ? .025 : .006, '#3a2a10', { flat: 1 }); }
        for (const [ry, px, pz] of [[0, 0, .405], [PI / 2, .405, 0], [PI, 0, -.405], [-PI / 2, -.405, 0]]) {
          F.disc(px, 3.3, pz, .3, '#e8d8a8', { ry, flat: 1, seg: 20 }); F.put(new THREE.RingGeometry(.3, .345, 20), px, 3.3, pz, '#e8b84a', { ry, flat: 1 });
        }
        F.beam([0, 3.3, .412], [.0, 3.51, .412], .022, '#151515', { flat: 1 }); F.beam([0, 3.3, .412], [.14, 3.24, .412], .026, '#151515', { flat: 1 });
        F.glow('#fff0c0', 1.0, .22, 0, 3.3, .45); F.glow('#fff0c0', .8, .15, .45, 3.3, 0);
        F.box(0, 3.76, 0, .62, .42, .62, '#bca060'); for (const k of [-.15, .15]) F.box(k, 3.84, .315, .1, .24, .01, '#ffe8a8', { flat: 1 });
        F.cone(0, 4.18, 0, .46, 1.0, '#4a4e5a', 4, { ry: PI / 4 });
        for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) F.cone(a * .31, 4.18, b * .31, .05, .32, '#d8b050', 6);
        F.beam([0, 5.1, 0], [0, 5.5, 0], .03, '#e8c060'); F.glow('#ffffff', .6, .7, 0, 4.1, 0);
    } }
  };

  W.buildCity = function (scene, L, seed, shadows) {
    M.NX = L.nx; M.NZ = L.nz; M.OX = -M.NX * S / 2; M.OZ = -M.NZ * S / 2; M.closed = new Set();
    { const sr = HT.mulberry((seed ^ 0x9e3779b9) >>> 0); M.xs = W.spacing(M.NX, sr, 1.85); M.zs = W.spacing(M.NZ, sr, 1.85); }
    const rng = HT.mulberry(seed), gx = W.gx, gz = W.gz, NX = M.NX, NZ = M.NZ;
    const TK = W.THEMES[L.theme] ? L.theme : pick(W.THEME_KEYS, HT.mulberry((seed ^ 0x5bd1e995) >>> 0)), TH = W.THEMES[TK];
    M.start = { i: Math.floor(NX / 2), j: NZ };
    const RB = M.river = TH.river ? Math.floor(NZ / 2) - 1 : -1;
    const inRiver = e => RB >= 0 && e[0] === 'v' && +e.split(',')[1] === RB;
    let cut = 0;
    if (RB >= 0) {   /* a river splits the city: only a few bridges cross it */
      const vs = []; for (let i = 0; i <= NX; i++) vs.push('v' + i + ',' + RB);
      let open = vs.length;
      for (const e of shuffle(vs, rng)) { if (open <= TH.river) break; M.closed.add(e); if (connected()) { cut++; open--; } else M.closed.delete(e); }
    }
    const edges = [];
    for (let i = 0; i < NX; i++) for (let j = 0; j <= NZ; j++) edges.push('h' + i + ',' + j);
    for (let i = 0; i <= NX; i++) for (let j = 0; j < NZ; j++) edges.push('v' + i + ',' + j);
    shuffle(edges, rng);
    for (const e of edges) {
      if (cut >= L.cut) break;
      if (inRiver(e)) continue;
      const [a, b] = e.slice(1).split(',').map(Number);
      if (Math.abs(a - M.start.i) <= 1 && b >= NZ - 1) continue;
      M.closed.add(e); if (connected()) cut++; else M.closed.delete(e);
    }
    M.patrols = [];
    for (let p = 0, tries = 0; p < L.pat && tries < 300; tries++) {
      const i = Math.floor(rng() * (NX + 1)), j = Math.floor(rng() * (NZ + 1)), d = DIRS[Math.floor(rng() * 4)], len = 2 + Math.floor(rng() * 3);
      let ok = true, ci = i, cj = j; for (let s = 0; s < len; s++) { if (!W.valid(ci, cj, d)) { ok = false; break; } ci += d.x; cj += d.z; }
      if (!ok) continue;
      if (Math.min(Math.hypot(i - M.start.i, j - M.start.j), Math.hypot(ci - M.start.i, cj - M.start.j)) < 3.5 || Math.max(j, cj) >= NZ - 1) continue;
      M.patrols.push({ i, j, ei: ci, ej: cj }); p++;
    }

    /* ---------- meshes ---------- */
    const city = new THREE.Group(), ticks = [];
    const HX = NX * S / 2, HZ = NZ * S / 2;
    const MG = new Merger(), GP = new GlowPts(), BP = new GlowPts();
    /* 2D footprint record for the HUD mini-map */
    const MINI = W.map.mini = { b: [], g: [], lot: [], tree: [], water: null, ground: TH.env.ground, accent: TH.accent || '#3df0ff', lamp: TH.lamp };
    const std = (c, o) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: .8 }, o || {}));
    const PAINT = K.paint(), FLAT = K.flatPaint(), NEONM = K.neon(), MARK = K.mark(), WALK = K.walk(), STORE = K.store(), SIGNM = K.signs(TK), ROOFS = K.roofs();
    /* centre-y boxes, like the old addBox, but merged and vertex-coloured */
    const box = (col, x, y, z, sx, sy, sz) => (col === '#13301f' && y < .2 && MINI.g.push([x, z, sx, sz]), MG.box({ x, z, y: y - sy / 2, w: sx, h: sy, d: sz, side: PAINT, top: PAINT, col }));
    const neonBox = (col, x, y, z, sx, sy, sz) => MG.box({ x, z, y: y - sy / 2, w: sx, h: sy, d: sz, side: NEONM, top: NEONM, col });
    const glowAt = (col, s, op, x, y, z) => GP.add(x, y, z, col, s, op);
    const dynGlow = (col, s, op, x, y, z) => { const g = W.glow(col, s, op); g.position.set(x, y, z); city.add(g); return g; };
    const dynPool = (col, s, op, x, z) => { const p = W.pool(col, s, op); p.position.set(x, .02, z); city.add(p); return p; };
    const hex = (col, k) => '#' + tmpC.set(col).multiplyScalar(k).getHexString();
    const poolB = new Batch(W.flatG, K.pool()), streakB = new Batch(W.flatG, K.streak());
    const poolAt = (col, s, op, x, z, sz) => poolB.add(x, .02, z, 0, s, 1, sz || s, hex(col, op));
    /* wet-asphalt reflection: a soft smear stretched toward the camera (+z) */
    const streakAt = (x, z, col, op, len, wid) => streakB.add(x, .016, z + len * .3, 0, wid || .3, 1, len || 1.2, hex(col, op));
    const blinkAt = (x, y, z, s) => BP.add(x, y, z, '#ff2a2a', s || .45, .95);

    const roadMat = new THREE.MeshStandardMaterial({ map: W.asphaltTex.clone(), color: TH.road || '#ffffff', roughness: .5, metalness: .18 });
    roadMat.map.needsUpdate = true; roadMat.map.repeat.set(NX * 1.5, NZ * 1.5);
    const road = new THREE.Mesh(W.planeG, roadMat); road.rotation.x = -Math.PI / 2; road.scale.set(NX * S + 3, NZ * S + 3, 1); road.receiveShadow = !!shadows; city.add(road);

    const treeB = new Batch(W.coneG, std('#ffffff', { roughness: .9 })), trunkB = new Batch(W.cylG, W.trunkMat);
    const tree = (x, z, s, y0) => { y0 = y0 || .1; if (y0 < .2) MINI.tree.push([x, z, s]); treeB.add(x, y0 + s * 1.3 + .1, z, 0, s * 1.6, s * 2.6, s * 1.6, pick(GREENS, rng)); trunkB.add(x, y0 + .07, z, 0, .05, .14, .05); };
    const contMat = new THREE.MeshStandardMaterial({ map: ribTex, color: '#ffffff', roughness: .7, metalness: .3 }), contB = new Batch(W.boxG, contMat);
    const container = (x, y, z, along, len, col) => contB.add(x, y + .13, z, along ? 0 : Math.PI / 2, len, .26, .3, col);
    const stripeMat = new THREE.MeshStandardMaterial({ map: stripeTex, emissiveMap: stripeTex, emissive: '#ffffff', emissiveIntensity: .35, roughness: .6 });
    stripeTex.wrapS = THREE.RepeatWrapping;
    const coneMat = std('#ff6a10', { emissive: '#ff5a00', emissiveIntensity: .35 }), coneB = new Batch(W.coneG, coneMat);
    const amber = (x, y, z) => BP.add(x, y, z, '#ffae2a', .38, .9);
    const poleB = new Batch(W.cylG, W.poleMat), acB = new Batch(W.boxG, W.unitMat), tankB = new Batch(W.cylG, W.tankMat), tankTopB = new Batch(W.coneG, W.tankMat);
    const prismB = new Batch(W.prismG, K.prism()), padB = new Batch(W.flatG, K.pad());

    const fw = S - .8;
    /* ---------- street hierarchy (visual only: cars still drive the grid centre lines) ----------
       avenues: wide multi-lane roads (double yellow, lane dashes, boulevard lamps and trees);
       alleys: thin dark lanes with no markings; per district counts come from the theme. */
    const MERGE = TH.closed === 'building';
    const lineCut = (v, k) => { let n = 0; if (v) { for (let j = 0; j < NZ; j++) if (M.closed.has('v' + k + ',' + j)) n++; } else { for (let i = 0; i < NX; i++) if (M.closed.has('h' + i + ',' + k)) n++; } return n; };
    const bestLine = (v, lo, hi, avoid) => { let best = -1, bs = 1e9; for (let k = lo; k <= hi; k++) { if (avoid(k)) continue; const sc = lineCut(v, k) * 10 + rng(); if (sc < bs) { bs = sc; best = k; } } return best; };
    const pickLines = (v, n, lo, hi, avoid) => { const out = []; for (let q = 0; q < n; q++) { const k = bestLine(v, lo, hi, kk => avoid(kk) || out.some(o => Math.abs(o - kk) < 2)); if (k >= 0) out.push(k); } return out; };
    const AV = TH.aves || [1, 1];
    const aveI = NX >= 3 ? pickLines(true, AV[0], 1, NX - 1, () => false) : [];
    const aveJ = NZ >= 4 ? pickLines(false, AV[1], 2, NZ - 2, k => RB >= 0 && (k === RB || k === RB + 1)) : [];
    const AVI = aveI.length ? aveI[0] : -1, AVJ = aveJ.length ? aveJ[0] : -1;
    const isAveI = i => aveI.indexOf(i) >= 0, isAveJ = j => aveJ.indexOf(j) >= 0;
    const isAve = e => (e[0] === 'v' && isAveI(+e.slice(1).split(',')[0])) || (e[0] === 'h' && isAveJ(+e.split(',')[1]));
    const alley = new Set(), AP = TH.alleys == null ? .22 : TH.alleys;
    for (let i = 0; i < NX; i++) for (let j = 1; j < NZ; j++) { const e = 'h' + i + ',' + j; if (!M.closed.has(e) && !isAve(e) && j !== RB && j !== RB + 1 && rng() < AP) alley.add(e); }
    for (let i = 1; i < NX; i++) for (let j = 0; j < NZ; j++) { const e = 'v' + i + ',' + j; if (!M.closed.has(e) && !isAve(e) && j !== RB && rng() < AP) alley.add(e); }
    const merged = e => MERGE && M.closed.has(e) && !inRiver(e);
    const AVW = .3, ALW = .14;
    /* how far a block reaches past its normal edge toward street e (negative = wider road) */
    const ext = e => isAve(e) ? -AVW : alley.has(e) ? ALW : 0;
    /* half width of the drawn road along a street edge */
    const halfW = e => .4 - ext(e);
    W.map.avenues = { i: AVI, j: AVJ, is: aveI, js: aveJ, alleys: alley.size, alleySet: alley };

    function parking(x, z, w, d) {
      MINI.lot.push([x, z, w, d]);
      MG.flat(FLAT, x, .085, z, w, d, '#1b1d22');
      const along = w >= d, n = Math.max(2, Math.floor((along ? w : d) / .24));
      for (let k = 0; k <= n; k++) {
        const u = -.5 + k / n;
        if (along) { MG.flat(MARK, x + u * w * .9, .09, z - d * .265, .014, d * .37, '#c8c8c0'); MG.flat(MARK, x + u * w * .9, .09, z + d * .265, .014, d * .37, '#c8c8c0'); }
        else { MG.flat(MARK, x - w * .265, .09, z + u * d * .9, w * .37, .014, '#c8c8c0'); MG.flat(MARK, x + w * .265, .09, z + u * d * .9, w * .37, .014, '#c8c8c0'); }
      }
      for (let k = 0; k < n; k++) for (const side of [-1, 1]) {
        if (rng() < .38) continue;
        const u = -.5 + (k + .5) / n, cx2 = along ? x + u * w * .9 : x + side * w * .27, cz2 = along ? z + side * d * .27 : z + u * d * .9;
        parkedB.add(cx2, .14, cz2, along ? 0 : Math.PI / 2, .14, .07, .26, pick(CARCOL, rng));
        cabB.add(cx2, .19, cz2, along ? 0 : Math.PI / 2, .12, .045, .13);
      }
      if (rng() < .7) { const lx = x + (rng() - .5) * w * .6, lz = z + (rng() - .5) * d * .6; poleB.add(lx, .25, lz, 0, .03, .5, .03); glowAt(TH.lamp, .6, .6, lx, .5, lz); poolAt(TH.pool, 1.1, .3, lx, lz); }
    }
    const parkedB = new Batch(W.boxG, std('#ffffff', { roughness: .4, metalness: .4 })), cabB = new Batch(W.boxG, std('#0c1018', { roughness: .2, metalness: .6, emissive: '#1a2a44', emissiveIntensity: .25 }));
    const CARCOL = TH.cars || ['#c0392b', '#d8d8d8', '#2e86c1', '#1b1b1f', '#d4ac0d', '#5d6d7e', '#7d3c98', '#e8e8e0'];
    const FRONTS = [], BLDS = [], TOPS = [];   /* recorded for the detail/dressing pass */
    const faceOf = (dx, dz) => Math.abs(dz) >= Math.abs(dx) ? (dz >= 0 ? 'z' : '-z') : (dx > 0 ? 'x' : '-x');

    /* ---------- buildings ---------- */
    const styleOf = () => pick(TH.styles || ['office'], rng);
    const skinOf = st => W.facade(st, Math.floor(rng() * 3));
    function shell(F, x, z, w, d, y0, h, o) {
      o = o || {};
      const roof = o.roof || pick(ROOFS, rng), cu = Math.floor(rng() * 4) / 4, rv = F.rows > 2 ? Math.floor(rng() * F.rows) / F.rows : 0;
      MG.box({ x, z, y: y0, w, d, h, side: F.mat, top: o.noTop ? null : roof, tw: F.tw, th: F.th, u0: cu, v0: rv, vref: o.vref == null ? y0 : o.vref, tt: .8 });
      if (o.parapet !== false && w > .3 && d > .3) {
        const t = .025, ph = .035, y = y0 + h, c = F.trim;
        box(c, x, y + ph / 2, z + d / 2 - t / 2, w, ph, t); box(c, x, y + ph / 2, z - d / 2 + t / 2, w, ph, t);
        box(c, x + w / 2 - t / 2, y + ph / 2, z, t, ph, d - 2 * t); box(c, x - w / 2 + t / 2, y + ph / 2, z, t, ph, d - 2 * t);
      }
    }
    const neonCol = () => pick(TH.puddle && rng() < .4 ? TH.puddle : NEON, rng);
    /* ground-floor shop windows + neon awning on the street face */
    function storefront(x, z, w, d, y0, face) {
      const col = neonCol(), fl = (face === 'x' || face === '-x' ? d : w) * .9, u0 = Math.floor(rng() * 4) / 4;
      const sx = face === 'x' ? 1 : face === '-x' ? -1 : 0, sz = face === 'z' ? 1 : face === '-z' ? -1 : 0;
      const fx = x + sx * (w / 2 + .004), fz = z + sz * (d / 2 + .004);
      MG.wall(STORE, fx, y0, fz, fl, .12, face, [u0, 0, u0 + fl, 1]);
      FRONTS.push({ x, z, w, d, y0, face, col, fl });
      if (sz) neonBox(hex(col, .8), x, y0 + .135, fz + sz * .03, fl, .014, .06); else neonBox(hex(col, .8), fx + sx * .03, y0 + .135, z, .06, .014, fl);
      const px = x + sx * (w / 2 + .3), pz = z + sz * (d / 2 + .3);
      poolAt(col, .9, .22, px, pz, sz ? .6 : 1.1);
      if (sz >= 0) streakAt(px, pz, col, .16, sx ? 1 : .8, .4);
    }
    function sign(x, z, w, d, y0, h, face) {
      if (face === 'z' && w > .3 && rng() < .55) {      // fascia sign above the shop front, facing the camera
        const i = Math.floor(rng() * W.SIGN.words), col = W.signColor(i), sw = Math.min(w * .78, .6), sh = sw * .31, y = y0 + Math.min(h - sh - .02, .16 + rng() * .1);
        if (y < y0 + .13) return;
        MG.wall(SIGNM, x, y, z + d / 2 + .012, sw, sh, 'z', W.signUV(i));
        glowAt(col, sw * 1.6, .22, x, y + sh / 2, z + d / 2 + .1); streakAt(x, z + d / 2 + .45, col, .2, 1.1, .35);
      } else {                                            // vertical blade sign sticking out of a side wall
        const sx = face === 'x' ? 1 : face === '-x' ? -1 : (rng() < .5 ? 1 : -1), i = Math.floor(rng() * W.SIGN.blades), col = W.bladeColor(i);
        const bh = Math.min(.42, Math.max(.22, h * .7)), bw = bh * .25, bx = x + sx * (w / 2 + .06), bz = z + d / 2 - .1, y = y0 + .14;
        MG.wall(SIGNM, bx, y, bz, bw, bh, 'z', W.bladeUV(i));
        box('#2b2f3a', x + sx * (w / 2 + .025), y + bh * .85, bz, .05, .012, .012);
        glowAt(col, bh * 1.3, .26, bx, y + bh / 2, bz + .05); streakAt(bx, bz + .3, col, .22, 1.2, .3);
      }
    }
    function roofProps(x, z, w, d, top, rich) {
      const r = rng();
      if (r < .5) { const n = 1 + Math.floor(rng() * (rich ? 4 : 2)); for (let k = 0; k < n; k++) acB.add(x + (rng() - .5) * w * .6, top + .045, z + (rng() - .5) * d * .6, 0, .1 + rng() * .08, .07, .08 + rng() * .06); }
      if (r > .35 && r < .75 && Math.min(w, d) > .35) { const s = Math.min(w, d) * (.18 + rng() * .08), tx = x + (rng() - .5) * w * .4, tz = z + (rng() - .5) * d * .4; tankB.add(tx, top + s * .55 + .06, tz, 0, s, s * 1.1, s); tankTopB.add(tx, top + s * 1.35 + .06, tz, 0, s * 1.1, s * .45, s * 1.1); poleB.add(tx, top + .03, tz, 0, s * .8, .06, s * .8); }
    }
    function billboard(x, z, w, d, top) {
      const i = Math.floor(rng() * W.SIGN.ads), col = W.adColor(i), bw = Math.min(w * .92, .95), bh = bw * .22, y = top + .1, bz = z + d / 2 - .06;
      for (const s of [-1, 1]) box('#22262e', x + s * bw * .38, top + .05, bz - .02, .025, .1 + .02, .025);
      box('#14161c', x, y + bh / 2, bz - .015, bw + .03, bh + .03, .015);
      MG.wall(SIGNM, x, y, bz, bw, bh, 'z', W.adUV(i));
      glowAt(col, bw * 1.2, .3, x, y + bh / 2, bz + .12);
    }
    function crown(x, z, w, d, y, col) {
      const t = .016, c = hex(col, .9);
      neonBox(c, x, y - .03, z + d / 2 + .004, w + .01, .02, t); neonBox(c, x, y - .03, z - d / 2 - .004, w + .01, .02, t);
      neonBox(c, x + w / 2 + .004, y - .03, z, t, .02, d); neonBox(c, x - w / 2 - .004, y - .03, z, t, .02, d);
      for (const [a, b] of [[-1, 1], [1, 1]]) glowAt(col, .4, .45, x + a * w / 2, y - .03, z + b * d / 2);
    }
    function tower(x, z, w, d, h, face, y0, F) {
      const P = rng() < .5 ? F : skinOf(styleOf()), ph = .16 + rng() * .1;
      shell(P, x, z, w, d, y0, ph);
      storefront(x, z, w, d, y0, face === '-z' ? 'z' : face);
      const sw = w * (.55 + rng() * .25), sd = d * (.55 + rng() * .25), sx = x + (rng() - .5) * (w - sw) * .7, sz = z + (rng() - .5) * (d - sd) * .7;
      const setback = rng() < .55, h1 = (h - ph) * (setback ? .72 : 1);
      shell(F, sx, sz, sw, sd, y0 + ph, h1, { vref: y0 });
      let tw = sw, td = sd, top = y0 + ph + h1;
      if (setback) { tw = sw * (.6 + rng() * .2); td = sd * (.6 + rng() * .2); const h2 = (h - ph) * .28; shell(F, sx, sz, tw, td, top, h2, { vref: y0 }); top += h2; }
      TOPS.push({ x: sx, z: sz, w: tw, d: td, top });
      if (rng() < .75) crown(sx, sz, tw, td, top + .035, pick(TH.crown || ['#9fe3ff'], rng));
      if (tw > .45 && td > .45 && rng() < .4) {
        const s = Math.min(tw, td) * .82; padB.add(sx, top + .042, sz, 0, s, 1, s);
        for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) glowAt('#7dff6a', .22, .8, sx + a * s * .42, top + .06, sz + b * s * .42);
      } else {
        const al = .15 + h * .25; poleB.add(sx + tw * .2, top + al / 2, sz - td * .2, 0, .02, al, .02); blinkAt(sx + tw * .2, top + al, sz - td * .2);
        roofProps(sx, sz, tw, td, top, true);
      }
      if (TH.signs && rng() < TH.signs * .6) sign(x, z, w, d, y0, ph + .2, face);
    }
    function pickKH(w, d) {
      const r = rng(), big = w > .55 && d > .55;
      if (TH.ware && rng() < TH.ware) return ['ware', .26 + rng() * .18];
      if (r < (TH.shopP || .25)) return ['shop', .2 + rng() * .14];
      if (big && r < (TH.shopP || .25) + (TH.towerP || 0)) return ['tower', Math.max(1, TH.h[1] * (.85 + rng() * .45))];
      if (TH.roofs && rng() < TH.roofs) return ['house', .26 + rng() * .3];
      if (TH.slab && rng() < TH.slab) return ['slab', .55 + rng() * .35];
      return ['mid', TH.h[0] + rng() * (Math.min(.92, TH.h[1]) - TH.h[0])];
    }
    function edifice(x, z, w, d, face, o) {
      o = o || {};
      if (w < .18 || d < .18) return;
      const y0 = o.y == null ? .08 : o.y, kh = o.kind ? [o.kind, o.h] : pickKH(w, d), kind = kh[0], h = kh[1];
      if (y0 < .2) MINI.b.push([x, z, w, d, h, kind]);
      const st = o.style || (kind === 'ware' ? (rng() < .6 ? 'warehouse' : 'rust') : kind === 'slab' ? 'concrete' : styleOf()), F = skinOf(st);
      if (y0 < .2) BLDS.push({ x, z, w, d, y0, h, kind, st, face, F });
      if (kind === 'tower') return tower(x, z, w, d, h, face, y0, F);
      if (kind === 'ware') {
        shell(F, x, z, w, d, y0, h, { parapet: false });
        const long = w >= d, L = long ? w : d, n = Math.max(1, Math.round(L / .42)), seg = L / n, rc = pick(['#4a5260', '#5a4a3e', '#3e4a52'], rng);
        for (let k = 0; k < n; k++) { const u = -L / 2 + seg * (k + .5); if (long) prismB.add(x + u, y0 + h, z, Math.PI / 2, d, .13, seg, rc); else prismB.add(x, y0 + h, z + u, 0, w, .13, seg, rc); }
        const doors = Math.max(1, Math.floor((face === 'x' || face === '-x' ? d : w) / .35));
        for (let k = 0; k < doors; k++) {
          const u = (k + .5) / doors - .5;
          if (face === 'z' || face === '-z') { const s = face === 'z' ? 1 : -1; box('#14161a', x + u * w, y0 + .09, z + s * (d / 2 + .003), .2, .18, .006); neonBox('#a86a20', x + u * w, y0 + .19, z + s * (d / 2 + .01), .22, .012, .02); if (s > 0) poolAt('#ffa040', .7, .25, x + u * w, z + d / 2 + .25); }
          else { const s = face === 'x' ? 1 : -1; box('#14161a', x + s * (w / 2 + .003), y0 + .09, z + u * d, .006, .18, .2); neonBox('#a86a20', x + s * (w / 2 + .01), y0 + .19, z + u * d, .02, .012, .22); poolAt('#ffa040', .7, .25, x + s * (w / 2 + .25), z + u * d); }
        }
        glowAt(TH.lamp, .55, .7, x + w / 2 - .05, y0 + h + .04, z + d / 2 - .05);
        if (TH.signs && rng() < TH.signs) sign(x, z, w, d, y0, h, face);
        return;
      }
      if (kind === 'house') {
        shell(F, x, z, w, d, y0, h, { parapet: false, noTop: true });
        const rc = pick(TH.roofCols || ['#6a3226', '#3a4250', '#5a2a30', '#4a3a2a'], rng), rh = Math.min(.3, Math.min(w, d) * .45);
        if (w >= d) prismB.add(x, y0 + h, z, 0, w + .06, rh, d + .06, rc); else prismB.add(x, y0 + h, z, Math.PI / 2, d + .06, rh, w + .06, rc);
        if (rng() < .5) storefront(x, z, w, d, y0, face);
        if (TH.signs && rng() < TH.signs) sign(x, z, w, d, y0, h, face);
        return;
      }
      shell(F, x, z, w, d, y0, h);
      const top = y0 + h + .0;
      if (kind === 'shop') {
        storefront(x, z, w, d, y0, face);
        if (TH.signs && rng() < TH.signs + .2) sign(x, z, w, d, y0, h + .12, face);
        if (rng() < (TH.billP || .2) && w > .35) billboard(x, z, w, d, top); else roofProps(x, z, w, d, top, false);
        return;
      }
      if (kind === 'slab') { roofProps(x, z, w, d, top, true); if (rng() < .5) roofProps(x, z, w, d, top, false); }
      else {
        if (rng() < .45) storefront(x, z, w, d, y0, face);
        if (TH.signs && rng() < TH.signs) sign(x, z, w, d, y0, h, face);
        if (rng() < (TH.billP || .2) * .6 && w > .4) billboard(x, z, w, d, top); else roofProps(x, z, w, d, top, false);
        if (TH.gardens && rng() < TH.gardens) {
          if (rng() < .3) { neonBox('#1e6a8a', x, top + .012, z, w * .55, .02, d * .4); glowAt('#5fd8ff', Math.min(w, d) * 1.2, .35, x, top + .06, z); }
          else { box('#13301f', x, top + .015, z, w * .8, .03, d * .8); tree(x - w * .2, z - d * .15, .12, top); tree(x + w * .22, z + d * .1, .1, top); }
        }
        if (h > .7 && rng() < .35) crown(x, z, w, d, top + .035, pick(TH.crown || ['#9fe3ff'], rng));
      }
    }
    const bld = (x, z, w, d, bx, bz, o) => edifice(x, z, w, d, faceOf(x - bx, z - bz), o);
    /* lay buildings out over a rectangle in one of several plans */
    function layout(cx, cz, W0, D0, bx, bz) {
      const g = .1, r = rng(), long = W0 >= D0;
      const pFour = .14 + TH.split * .32, pTwo = pFour + .22, pOne = pTwo + .14 + (1 - TH.split) * .1, pL = pOne + .12, pCourt = pL + (W0 > 1.35 && D0 > 1.35 ? .08 : 0);
      if (r < pFour) {   /* four lots around an off-centre split */
        const sx = (rng() - .5) * .35 * W0, sz = (rng() - .5) * .35 * D0;
        const xs = [[cx - W0 / 2, cx + sx - g / 2], [cx + sx + g / 2, cx + W0 / 2]], zs = [[cz - D0 / 2, cz + sz - g / 2], [cz + sz + g / 2, cz + D0 / 2]];
        for (const [x0, x1] of xs) for (const [z0, z1] of zs) {
          if (rng() < .12) { tree((x0 + x1) / 2, (z0 + z1) / 2, .2, .08); continue; }
          bld((x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0, bx, bz);
        }
      } else if (r < pTwo) {   /* two slabs split along the long side */
        const t = .38 + rng() * .24;
        if (long) { const xm = cx - W0 / 2 + W0 * t; bld((cx - W0 / 2 + xm - g / 2) / 2, cz, xm - g / 2 - (cx - W0 / 2), D0, bx, bz); bld((xm + g / 2 + cx + W0 / 2) / 2, cz, cx + W0 / 2 - xm - g / 2, D0, bx, bz); }
        else { const zm = cz - D0 / 2 + D0 * t; bld(cx, (cz - D0 / 2 + zm - g / 2) / 2, W0, zm - g / 2 - (cz - D0 / 2), bx, bz); bld(cx, (zm + g / 2 + cz + D0 / 2) / 2, W0, cz + D0 / 2 - zm - g / 2, bx, bz); }
      } else if (r < pOne) {   /* one big footprint: a landmark tower when the district has them */
        if (!TH.ware && TH.towerP && rng() < .25 + TH.towerP) bld(cx, cz, W0, D0, bx, bz, { kind: 'tower', h: Math.max(1.05, TH.h[1] * (.95 + rng() * .5)) });
        else bld(cx, cz, W0, D0, bx, bz);
      } else if (r < pL) {   /* L-shape: a long wing plus a short tall wing */
        const sx = rng() < .5 ? -1 : 1, sz = rng() < .5 ? -1 : 1, a = .42 + rng() * .1;
        bld(cx, cz + sz * D0 * (1 - a) / 2, W0, D0 * a, bx, bz);
        const w2 = W0 * (.38 + rng() * .12); bld(cx + sx * (W0 - w2) / 2, cz - sz * D0 * a / 2, w2, D0 * (1 - a) - g, bx, bz, { kind: 'mid', h: Math.min(1, TH.h[1]) * (.7 + rng() * .3) });
        tree(cx - sx * W0 * .22, cz - sz * D0 * .25, .16, .08);
      } else if (r < pCourt) {   /* courtyard: four wings around a garden */
        const t = .34, h = (TH.h[0] + rng() * (TH.h[1] - TH.h[0])) * .7, o = { kind: TH.roofs ? 'house' : 'mid', h };
        bld(cx, cz - D0 / 2 + t / 2, W0, t, cx, cz, o); bld(cx, cz + D0 / 2 - t / 2, W0, t, cx, cz, o);
        bld(cx - W0 / 2 + t / 2, cz, t, D0 - 2 * t - .04, cx, cz, o); bld(cx + W0 / 2 - t / 2, cz, t, D0 - 2 * t - .04, cx, cz, o);
        box('#13301f', cx, .09, cz, W0 - 2 * t - .04, .02, D0 - 2 * t - .04); tree(cx, cz, .14, .1);
      } else {   /* surface parking beside a building */
        const t = .45 + rng() * .15;
        if (long) { const xm = cx - W0 / 2 + W0 * t; parking((cx - W0 / 2 + xm) / 2, cz, xm - (cx - W0 / 2) - .04, D0); bld((xm + g / 2 + cx + W0 / 2) / 2, cz, cx + W0 / 2 - xm - g / 2, D0, bx, bz); }
        else { const zm = cz - D0 / 2 + D0 * t; parking(cx, (cz - D0 / 2 + zm) / 2, W0, zm - (cz - D0 / 2) - .04); bld(cx, (zm + g / 2 + cz + D0 / 2) / 2, W0, cz + D0 / 2 - zm - g / 2, bx, bz); }
      }
    }

    /* ---------- in-map monument: one city block, lower-middle of the map, away from the start, open streets ---------- */
    const LMIN = CITY_IN[TK];
    let LMK = null;
    if (LMIN) {
      let best = -1e9;
      for (let i = 0; i < NX; i++) for (let j = Math.floor(NZ * .3); j <= NZ - 3; j++) {
        if (j === RB) continue;
        const bw = gx(i + 1) - gx(i) - .8, bd = gz(j + 1) - gz(j) - .8;
        const cl = ['h' + i + ',' + j, 'h' + i + ',' + (j + 1), 'v' + i + ',' + j, 'v' + (i + 1) + ',' + j].filter(e => M.closed.has(e)).length;
        const fit = Math.min(bw / (2 * LMIN.hw), bd / (2 * LMIN.hd), LMIN.s);
        const sc = -cl * 3 + fit * 8 - Math.abs(j - NZ * .6) * .6 - Math.abs(i + .5 - NX / 2) * .35;
        if (sc > best) { best = sc; LMK = i + ',' + j; }
      }
    }
    /* the plaza under the monument: paving, lawn beds, bollards along the kerb, corner floodlights */
    function plaza(cx, cz, bw, bd) {
      box('#3a3a40', cx, .05, cz, bw - .08, .1, bd - .08);
      box('#4a4850', cx, .055, cz, bw - .3, .1, bd - .3);
      for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        box('#13301f', cx + a * (bw / 2 - .2), .11, cz + b * (bd / 2 - .2), .26, .03, .26);
        tree(cx + a * (bw / 2 - .2), cz + b * (bd / 2 - .2), .13, .12);
        poleB.add(cx + a * (bw / 2 - .07), .2, cz + b * (bd / 2 - .07), 0, .025, .4, .025); glowAt('#fff0d0', .5, .8, cx + a * (bw / 2 - .07), .41, cz + b * (bd / 2 - .07));
      }
      for (const [ax, n, len] of [['x', 0, bw], ['z', 0, bd]]) {
        const cnt = Math.max(3, Math.round(len / .22));
        for (let k = 1; k < cnt; k++) { const u = -len / 2 + len * k / cnt; if (Math.abs(u) < .25) continue;
          for (const sg of [-1, 1]) { const x = ax === 'x' ? cx + u : cx + sg * (bw / 2 - .05), z = ax === 'x' ? cz + sg * (bd / 2 - .05) : cz + u;
            box('#8a8a90', x, .14, z, .03, .08, .03); if (k % 2 === 0) glowAt('#ffe0b0', .16, .7, x, .19, z); } }
      }
      poolAt('#ffd8a0', Math.min(bw, bd) * 1.2, .3, cx, cz);
    }

    /* ---------- blocks ---------- */
    const blockR = {};
    const kerb = (cx, cz, bw, bd) => { box('#3b4152', cx, .035, cz, bw + .06, .07, bd + .06); MG.box({ x: cx, z: cz, y: 0, w: bw - .04, h: .08, d: bd - .04, side: null, top: WALK, tt: .5 }); };
    for (let i = 0; i < NX; i++) for (let j = 0; j < NZ; j++) {
      if (j === RB) continue;
      const x0 = gx(i) + .4 - ext('v' + i + ',' + j), x1 = gx(i + 1) - .4 + ext('v' + (i + 1) + ',' + j);
      const z0 = gz(j) + .4 - ext('h' + i + ',' + j), z1 = gz(j + 1) - .4 + ext('h' + i + ',' + (j + 1));
      const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, bw = x1 - x0, bd = z1 - z0;
      blockR[i + ',' + j] = { x0, x1, z0, z1 };
      kerb(cx, cz, bw, bd);
      if (i + ',' + j === LMK) { plaza(cx, cz, bw, bd); continue; }
      const r = rng();
      if (r < TH.park) {
        const pt = TH.parkType || 'trees';
        if (pt === 'plaza') {
          box('#2c3038', cx, .05, cz, bw - .2, .1, bd - .2);
          box('#3a404c', cx, .12, cz, .7, .06, .7);
          const wat = new THREE.Mesh(W.boxG, new THREE.MeshStandardMaterial({ color: '#103850', emissive: '#3fb8ff', emissiveIntensity: .55, roughness: .1 })); wat.scale.set(.58, .03, .58); wat.position.set(cx, .14, cz); city.add(wat);
          const fg = dynGlow('#7fe0ff', 1.1, .45, cx, .3, cz), sp = dynGlow('#e0f6ff', .35, .8, cx, .32, cz);
          ticks.push((dt, t) => { fg.material.opacity = .38 + .1 * Math.sin(t * 3); sp.position.y = .3 + .04 * Math.sin(t * 7); wat.material.emissiveIntensity = .5 + .1 * Math.sin(t * 2); });
          for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) tree(cx + a * (bw / 2 - .25), cz + b * (bd / 2 - .25), .2, .1);
        } else if (pt === 'court') {
          box('#22364a', cx, .05, cz, bw - .2, .1, bd - .2);
          const cw = .95, cl = 1.25, lw = .014;
          MG.flat(MARK, cx, .102, cz - cl / 2, cw, lw, '#e8e8e0'); MG.flat(MARK, cx, .102, cz + cl / 2, cw, lw, '#e8e8e0'); MG.flat(MARK, cx - cw / 2, .102, cz, lw, cl, '#e8e8e0'); MG.flat(MARK, cx + cw / 2, .102, cz, lw, cl, '#e8e8e0'); MG.flat(MARK, cx, .102, cz, cw, lw, '#e8e8e0');
          for (const s of [-1, 1]) { box('#2b2f3a', cx, .22, cz + s * .66, .03, .24, .03); box('#e0e0e0', cx, .34, cz + s * .62, .16, .1, .02); }
          poleB.add(cx + bw / 2 - .18, .35, cz, 0, .035, .7, .035); glowAt(TH.lamp, .63, .85, cx + bw / 2 - .36, .69, cz); poolAt(TH.pool, 1.4, .42, cx + bw / 2 - .68, cz);
        } else {
          box('#13301f', cx, .05, cz, bw - .2, .1, bd - .2);
          if (pt === 'garden') box('#3a3a34', cx, .102, cz, .14, .005, bd - .3);
          const n = pt === 'garden' ? 7 : 5;
          for (let k = 0; k < n; k++) tree(cx + (rng() - .5) * (bw - .5), cz + (rng() - .5) * (bd - .5), .2 + rng() * .12);
          if (rng() < .7) { const lx = cx + (rng() - .5) * .8, lz = cz + (rng() - .5) * .8; glowAt(TH.lamp, .5, .6, lx, .25, lz); poolAt(TH.pool, .9, .3, lx, lz); }
        }
        continue;
      }
      if (TH.yards && r < TH.park + TH.yards) {   /* container yard */
        MG.flat(FLAT, cx, .085, cz, bw - .12, bd - .12, '#25282b');
        for (const zz of [-.48, 0, .48]) for (const xx of [-.38, .38]) {
          const n = 1 + Math.floor(rng() * 3); for (let k = 0; k < n; k++) container(cx + xx * bw / fw, .09 + k * .26, cz + zz * bd / fw, true, .7, pick(BOX_COLS, rng));
        }
        poleB.add(cx + bw / 2 - .1, .47, cz - bd / 2 + .1, 0, .03, .94, .03); glowAt(TH.lamp, .7, .8, cx + bw / 2 - .1, .95, cz - bd / 2 + .1); poolAt(TH.pool, 1.6, .35, cx + bw / 2 - .4, cz - bd / 2 + .4);
        continue;
      }
      layout(cx, cz, bw - .22, bd - .22, cx, cz);
    }

    /* superblocks: build over closed streets between two blocks */
    /* every closed street (all cities) is built over by a full-height building bridging the two blocks.
       It stops .74 short of each junction so the striped barrier + no-entry sign at each mouth stay in front of it. */
    for (const e of M.closed) {
      if (inRiver(e)) continue;
      const [a, b] = e.slice(1).split(',').map(Number), hz = e[0] === 'h';
      const A = hz ? blockR[a + ',' + (b - 1)] : blockR[(a - 1) + ',' + b], B = blockR[a + ',' + b];
      const u0 = (hz ? gx(a) : gz(b)) + .74, u1 = (hz ? gx(a + 1) : gz(b + 1)) - .74, c = hz ? gz(b) : gx(a);
      if (u1 - u0 < .2) continue;
      /* across the street: from block A's far kerb to block B's (or just the road strip at the map edge / river) */
      const c0 = A && B ? (hz ? A.z1 - .08 : A.x1 - .08) : c - .48, c1 = A && B ? (hz ? B.z0 + .08 : B.x0 + .08) : c + .48;
      const cx = hz ? (u0 + u1) / 2 : (c0 + c1) / 2, cz = hz ? (c0 + c1) / 2 : (u0 + u1) / 2, w = hz ? u1 - u0 : c1 - c0, d = hz ? c1 - c0 : u1 - u0;
      kerb(cx, cz, w + .1, d + .1);
      const h = Math.max(.48, TH.h[0] + rng() * (Math.min(1.05, TH.h[1]) - TH.h[0]) * 1.1);
      if (rng() < .1 && w > .5 && d > .5) { box('#13301f', cx, .05, cz, w - .06, .1, d - .06); for (let k = 0; k < 3; k++) tree(cx + (hz ? (k - 1) * w * .3 : 0), cz + (hz ? 0 : (k - 1) * d * .3), .2, .1); }
      else bld(cx, cz, w, d, cx, cz, { kind: TH.ware && rng() < .5 ? 'ware' : 'mid', h: TH.ware ? Math.max(.42, h * .8) : h });
    }

    /* closed streets: themed blockers */
    let fenceMat = null;
    for (const e of M.closed) {
      const [a, b] = e.slice(1).split(',').map(Number), hz = e[0] === 'h';
      const SL = hz ? gx(a + 1) - gx(a) : gz(b + 1) - gz(b), cx = hz ? (gx(a) + gx(a + 1)) / 2 : gx(a), cz = hz ? gz(b) : (gz(b) + gz(b + 1)) / 2;
      const along = (d, k) => hz ? [cx + d, cz + (k || 0)] : [cx + (k || 0), cz + d];
      if (inRiver(e)) {   /* bridge out: stubs + barriers on both banks */
        for (const s of [-1, 1]) {
          const [x, z] = along(s * (SL / 2 - .55)); box('#2a2e38', x, .006, z, .8, .012, .3);
          const [bx, bz] = along(s * (SL / 2 - .42)); MG.box({ x: bx, z: bz, y: .05, w: .72, h: .12, d: .05, side: stripeMat, top: PAINT, tw: .25, th: .12 }); amber(bx - .3, .2, bz); amber(bx + .3, .2, bz);
        }
        continue;
      }
      const type = TH.closed;
      if (type) continue;   /* built over in every city: see superblocks above (old themed blockers kept below, unused) */
      if (type === 'roadworks') {
        box('#2f2923', cx, .03, cz, hz ? SL - .8 : .78, .06, hz ? .78 : SL - .8);
        for (const s of [-1, 1]) {
          const [x, z] = along(s * .74);
          MG.box({ x, z, y: .07, w: hz ? .06 : .74, h: .1, d: hz ? .74 : .06, side: stripeMat, top: PAINT, tw: .25, th: .1 });
          for (const k of [-.3, .3]) { const [lx, lz] = along(s * .74, k); box('#2b2f3a', lx, .04, lz, .03, .08, .03); }
          const [ax1, az1] = along(s * .74, -.34), [ax2, az2] = along(s * .74, .34); amber(ax1, .2, az1); amber(ax2, .2, az2);
        }
        const [px, pz] = along((rng() - .5) * .3); box('#07070a', px, .061, pz, hz ? .5 : .42, .004, hz ? .42 : .5);
        const [dx, dz] = along(.35, .18); prismB.add(dx, .06, dz, 0, .32, .14, .32, '#4a3a2a');
        for (let k = 0; k < 4; k++) { const [x, z] = along((rng() - .5) * 1.1, (rng() - .5) * .55); coneB.add(x, .12, z, 0, .09, .12, .09); }
      } else if (type === 'fence') {
        box('#262b38', cx, .04, cz, hz ? SL - .8 : 1.1, .08, hz ? 1.1 : SL - .8);
        if (!fenceMat) fenceMat = new THREE.MeshStandardMaterial({ map: fenceTex, transparent: true, alphaTest: .3, side: THREE.DoubleSide, roughness: .6, metalness: .5 });
        for (const s of [-1, 1]) {
          const [x, z] = along(s * .66);
          MG.wall(fenceMat, x, .08, z, .86, .32, hz ? 'x' : 'z', [0, 0, 3, 1]);
          box('#2b2f3a', x, .4, z, hz ? .02 : .86, .02, hz ? .86 : .02);
          { const [jx, jz] = along(s * .5); box('#6a6e74', jx, .14, jz, hz ? .14 : .8, .12, hz ? .8 : .14); }
        }
        { const [qx, qz] = along(-.1, .2); box('#1f3a2c', qx, .18, qz, hz ? .42 : .26, .2, hz ? .26 : .42); }
        if (rng() < .6) fireBarrel(...along(.2, -.22));
      } else if (type === 'stalls') {
        box('#3a2228', cx, .04, cz, hz ? SL - .8 : 1.1, .08, hz ? 1.1 : SL - .8);
        for (const k of [-.5, 0, .5]) {
          const [x, z] = along(k), col = pick(['#ff3d6b', '#ffcf3d', '#3dd0ff', '#7dff6a', '#ff8a3d'], rng);
          box('#5a3a2a', x, .15, z, hz ? .38 : .3, .14, hz ? .3 : .38);
          neonBox(hex(col, .75), x, .36, z, hz ? .44 : .38, .025, hz ? .38 : .44);
          { const [ox, oz] = along(k - .19, .17); box('#2b2f3a', ox, .23, oz, .03, .3, .03); }
          glowAt(col, .45, .7, x, .46, z);
        }
        poolAt('#ff9a5a', 1.6, .3, cx, cz);
      } else if (type === 'containers') {
        box('#2a2d30', cx, .04, cz, hz ? SL - .8 : 1.1, .08, hz ? 1.1 : SL - .8);
        for (const k of [-.38, .38]) { const [x, z] = along(k), n = 1 + Math.floor(rng() * 2); for (let q = 0; q < n; q++) container(x, .08 + q * .26, z, hz, .72, pick(BOX_COLS, rng)); }
      } else {
        kerb(cx, cz, hz ? SL - .8 : 1.0, hz ? 1.0 : SL - .8);
        edifice(cx, cz, hz ? SL - 1 : .95, hz ? .95 : SL - 1, 'z');
      }
    }
    function fireBarrel(x, z) {
      box('#3a2a22', x, .15, z, .1, .14, .1);
      const g = dynGlow('#ff7a20', .55, .8, x, .28, z), p = dynPool('#ff6a10', 1.3, .4, x, z), ph = rng() * 10;
      ticks.push((dt, t) => { const f = .75 + .25 * Math.sin(t * 13 + ph) * Math.sin(t * 7.3 + ph * 2); g.material.opacity = f; p.material.opacity = .3 * f + .1; });
    }

    /* ---------- road surfaces + markings ---------- */
    const MY = .012, dashLine = (x0, z0, x1, z1, w, col, dl, gl) => {
      const L = Math.hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / L, uz = (z1 - z0) / L;
      for (let s = 0; s + dl <= L; s += dl + gl) { const mx = x0 + ux * (s + dl / 2), mz = z0 + uz * (s + dl / 2); MG.flat(MARK, mx, MY, mz, ux ? dl : w, ux ? w : dl, col); }
    };
    const solid = (x0, z0, x1, z1, w, col) => { const hzz = z0 === z1; MG.flat(MARK, (x0 + x1) / 2, MY, (z0 + z1) / 2, hzz ? Math.abs(x1 - x0) : w, hzz ? w : Math.abs(z1 - z0), col); };
    for (let i = 0; i <= NX; i++) for (let j = 0; j <= NZ; j++) {
      for (const hzE of [true, false]) {
        if (hzE ? i >= NX : j >= NZ) continue;
        const e = hzE ? 'h' + i + ',' + j : 'v' + i + ',' + j;
        if (M.closed.has(e)) continue;
        if (inRiver(e)) continue;
        // start/end of this street segment, trimmed to the crossing roads' widths
        const a0 = hzE ? gx(i) : gz(j), a1 = hzE ? gx(i + 1) : gz(j + 1), c = hzE ? gz(j) : gx(i);
        const crossA = hzE ? halfW('v' + i + ',' + Math.min(j, NZ - 1)) : halfW('h' + Math.min(i, NX - 1) + ',' + j), crossB = hzE ? halfW('v' + (i + 1) + ',' + Math.min(j, NZ - 1)) : halfW('h' + Math.min(i, NX - 1) + ',' + (j + 1));
        const s0 = a0 + crossA + .12, s1 = a1 - crossB - .12;
        if (s1 <= s0) continue;
        const P = (u, off) => hzE ? [u, c + off] : [c + off, u];
        if (alley.has(e)) {   /* thin dark lane: no paint */
          const [mx, mz] = P((a0 + a1) / 2, 0), len = a1 - a0 - .8;
          MG.flat(FLAT, mx, .006, mz, hzE ? len : .52, hzE ? .52 : len, '#262a34');
          for (const off of [-.2, .2]) { const [x0, z0] = P(s0 + .05, off), [x1, z1] = P(s1 - .05, off); solid(x0, z0, x1, z1, .012, '#6a6e78'); }
          continue;
        }
        if (isAve(e)) {       /* boulevard: double yellow, lane dashes, edge lines */
          for (const off of [-.035, .035]) { const [x0, z0] = P(s0, off), [x1, z1] = P(s1, off); solid(x0, z0, x1, z1, .022, '#f0b830'); }
          for (const off of [-.36, .36]) { const [x0, z0] = P(s0, off), [x1, z1] = P(s1, off); dashLine(x0, z0, x1, z1, .02, '#e8e8e0', .2, .2); }
          for (const off of [-.64, .64]) { const [x0, z0] = P(s0 - .1, off), [x1, z1] = P(s1 + .1, off); solid(x0, z0, x1, z1, .016, '#c8c8c0'); }
          for (const [u, sg] of [[s0, 1], [s1, -1]]) { const [x0, z0] = P(u - sg * .02, sg * .35), [x1, z1] = P(u + sg * .02, sg * .35); MG.flat(MARK, (x0 + x1) / 2, MY, (z0 + z1) / 2, hzE ? .04 : .62, hzE ? .62 : .04, '#e8e8e0'); }
        } else {
          const [x0, z0] = P(s0 + .05, 0), [x1, z1] = P(s1 - .05, 0); dashLine(x0, z0, x1, z1, .022, '#d8c890', .16, .24);
        }
      }
    }
    const crossB = new Batch(W.flatG, new THREE.MeshBasicMaterial({ map: W.crossTex, transparent: true, opacity: .55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }));
    const openEdges = [];
    for (let i = 0; i <= NX; i++) for (let j = 0; j <= NZ; j++) for (const d of DIRS) {
      if (!W.valid(i, j, d)) continue;
      const e = W.eKey(i, j, d), hzE = !!d.x;
      // crossing road at this junction is perpendicular to d
      const crossHalf = hzE ? halfW('v' + i + ',' + Math.min(j, NZ - 1)) : halfW('h' + Math.min(i, NX - 1) + ',' + j);
      if (TH.cross && !alley.has(e) && (isAveI(i) || isAveJ(j)) && rng() < Math.min(1, TH.cross + .3) && !(RB >= 0 && d.z && (d.z > 0 ? j === RB : j === RB + 1))) {
        const off = crossHalf + .05, wid = halfW(e) * 2 - .06;
        crossB.add(gx(i) + d.x * off, .012, gz(j) + d.z * off, d.x ? Math.PI / 2 : 0, wid, 1, .18);
      }
      if (d.x > 0 || d.z > 0) openEdges.push({ x: (gx(i) + gx(i + d.x)) / 2, z: (gz(j) + gz(j + d.z)) / 2, hz: hzE, river: RB >= 0 && d.z > 0 && j === RB, alley: alley.has(e), ave: isAve(e), i, j });
    }
    for (const e of openEdges) {
      if (e.river || rng() > .45) continue;
      const o = (rng() - .5) * 1.2, c = pick(TH.puddle, rng), s = .6 + rng() * .5;
      poolAt(c, .3 + rng() * .35, .22 * s, e.x + (e.hz ? o : (rng() - .5) * .3), e.z + (e.hz ? (rng() - .5) * .3 : o), .7 + rng() * .7);
    }
    /* alleys: dim wall sconces, dumpsters */
    for (const e of openEdges) {
      if (!e.alley || e.river) continue;
      const s = rng() < .5 ? -1 : 1, o = (rng() - .5) * .8, x = e.hz ? e.x + o : e.x + s * .27, z = e.hz ? e.z + s * .27 : e.z + o;
      /* two staggered lamps per alley block (one each side) so lanes read clearly at night */
      for (const [sg, oo] of [[s, o * .5 - .35], [-s, o * .5 + .35]]) {
        const lx = e.hz ? e.x + oo : e.x + sg * .27, lz = e.hz ? e.z + sg * .27 : e.z + oo;
        glowAt('#ffb070', .42, .8, lx, .32, lz); poolAt('#ffa860', 1.35, .55, lx - (e.hz ? 0 : sg * .17), lz - (e.hz ? sg * .17 : 0));
      }
      if (rng() < .4) { const nc = pick(['#3df0ff', '#ff3d8b', '#b06bff'], rng); poolAt(nc, .9, .35, e.x, e.z); glowAt(nc, .3, .5, x, .45, z); }
      if (rng() < .5) { const dx = e.hz ? e.x - o * .6 : e.x + s * .22, dz = e.hz ? e.z + s * .22 : e.z - o * .6; box(pick(['#1f4a2a', '#2a3a5a', '#4a2a22'], rng), dx, .06, dz, e.hz ? .16 : .08, .08, e.hz ? .08 : .16); }
    }
    /* steam vents */
    const steamable = openEdges.filter(e => !e.river);
    for (let k = 0; k < (TH.steam || 0) && steamable.length; k++) {
      const e = steamable.splice(Math.floor(rng() * steamable.length), 1)[0], x = e.x + (e.hz ? .5 : .15), z = e.z + (e.hz ? .15 : .5);
      box('#15171c', x, .006, z, .18, .01, .18);
      const puffs = [];
      for (let q = 0; q < 5; q++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: W.glowTex, color: '#8a97ad', transparent: true, depthWrite: false, opacity: 0 })); sp.position.set(x, 0, z); city.add(sp); puffs.push({ sp, ph: q / 5 }); }
      ticks.push((dt, t) => { for (const p of puffs) { const u = (t * .35 + p.ph) % 1; p.sp.position.y = .05 + u * 1.1; p.sp.position.x = x + Math.sin(u * 4 + p.ph * 9) * .08 + u * .15; const s = .25 + u * .7; p.sp.scale.set(s, s, 1); p.sp.material.opacity = .22 * Math.sin(u * Math.PI); } });
    }
    for (let k = 0; k < (TH.barrels || 0); k++) { const bi = Math.floor(rng() * NX), bj = Math.floor(rng() * NZ); if (bj === RB) continue; fireBarrel((gx(bi) + gx(bi + 1)) / 2 + (rng() < .5 ? -.62 : .62), (gz(bj) + gz(bj + 1)) / 2 + (rng() < .5 ? -.62 : .62)); }
    /* lantern strings across market streets */
    if (TH.lanterns) {
      const pos = [], col = [], wire = [], c = new THREE.Color(), pal = ['#ff3d6b', '#ffcf3d', '#ff8a3d', '#ff9ad0', '#3dd0ff'];
      for (const e of openEdges) {
        if (e.river || rng() > TH.lanterns) continue;
        const hw = e.ave ? .78 : e.alley ? .34 : .48;
        const off = (rng() - .5) * .8, ax = e.hz ? e.x + off : e.x - hw, az = e.hz ? e.z - hw : e.z + off, bx = e.hz ? e.x + off : e.x + hw, bz = e.hz ? e.z + hw : e.z + off;
        let px = ax, pz = az, py = .62;
        for (let q = 0; q <= 8; q++) {
          const u = q / 8, x = ax + (bx - ax) * u, z = az + (bz - az) * u, y = .62 - .14 * (1 - (2 * u - 1) * (2 * u - 1));
          if (q) wire.push(px, py, pz, x, y, z); px = x; py = y; pz = z;
          if (q && q < 8) { pos.push(x, y - .02, z); c.set(pick(pal, rng)); col.push(c.r, c.g, c.b); }
        }
        poleB.add(ax, .31, az, 0, .025, .62, .025); poleB.add(bx, .31, bz, 0, .025, .62, .025);
        poolAt('#ff9a5a', 1.2, .18, e.x, e.z);
      }
      const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); pg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      const pts = new THREE.Points(pg, new THREE.PointsMaterial({ size: .26, map: W.glowTex, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); city.add(pts);
      const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wire, 3)); city.add(new THREE.LineSegments(wg, new THREE.LineBasicMaterial({ color: '#1a1418' })));
      ticks.push((dt, t) => { pts.material.opacity = .85 + .15 * Math.sin(t * 2.3); });
    }
    /* street lamps: corners of every block (alternating), dense pairs along avenues */
    function lamp(x, z, h, ax, az, size, k) {
      k = k == null ? 1 : k;
      poleB.add(x, h / 2, z, 0, .035, h, .035);
      box('#2b2f3a', x + ax * .09, h - .01, z + az * .09, Math.abs(ax) * .18 + .03, .02, Math.abs(az) * .18 + .03);
      glowAt(TH.lamp, h * .8, .55 * k, x + ax * .18, h - .03, z + az * .18);
      poolAt(TH.pool, size * .85, .28 * k, x + ax * .5, z + az * .5);
      streakAt(x + ax * .5, z + az * .5, TH.lamp, .14 * k, 1.2, .3);
    }
    for (const key in blockR) {
      const [i, j] = key.split(',').map(Number), R = blockR[key];
      const corners = [[R.x0 + .07, R.z0 + .07, -.7, -.7], [R.x1 - .07, R.z1 - .07, .7, .7], [R.x1 - .07, R.z0 + .07, .7, -.7], [R.x0 + .07, R.z1 - .07, -.7, .7]];
      const pickC = (i + j) % 2 ? [corners[2], corners[3]] : [corners[0], corners[1]];
      for (const [x, z, ax, az] of pickC) { const k = rng() < .2 ? .55 : 1; lamp(x, z, .55, ax, az, 1.6, k); }
      /* boulevard trim: trees + extra lamps lining the avenues */
      const sides = [];
      if (isAveI(i)) sides.push(['x', R.x0 + .1, R.z0, R.z1, -1]); if (isAveI(i + 1)) sides.push(['x', R.x1 - .1, R.z0, R.z1, 1]);
      if (isAveJ(j)) sides.push(['z', R.z0 + .1, R.x0, R.x1, -1]); if (isAveJ(j + 1)) sides.push(['z', R.z1 - .1, R.x0, R.x1, 1]);
      for (const [ax, c, lo, hi, sg] of sides) {
        const n = Math.max(2, Math.round((hi - lo) / .5));
        for (let k = 0; k < n; k++) { const u = lo + .22 + (hi - lo - .44) * (k / (n - 1)); if (k % 2) continue; const tx = ax === 'x' ? c : u, tz = ax === 'x' ? u : c; tree(tx, tz, .11, .08); box('#5a5a62', tx, .1, tz, .12, .04, .12); box('#1a2a18', tx, .121, tz, .1, .004, .1); }
        const m = (lo + hi) / 2; if (ax === 'x') lamp(c, m, .6, sg, 0, 1.8); else lamp(m, c, .6, 0, sg, 1.8);
      }
    }

    /* ---------- water: river band and/or a harbour side ---------- */
    const wTex = waterTex('#061322'), waterMat = new THREE.MeshStandardMaterial({ map: wTex, emissiveMap: wTex, emissive: '#ffffff', emissiveIntensity: .55, roughness: .2, metalness: .5 });
    ticks.push(dt => { wTex.offset.x += dt * .015; wTex.offset.y += dt * .006; });
    const boats = [], lines = [];
    const streak = (x, z, col) => streakAt(x, z - .5, col, .3, 1.6, .25);
    function boat(x, z, len, rot, range) {
      const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = rot;
      const hull = new THREE.Mesh(W.boxG, std(pick(['#d8d8d0', '#2a3a5a', '#7a2a2a'], rng), { roughness: .5 })); hull.scale.set(len * .32, .1, len); hull.position.y = .05; g.add(hull);
      const cab = new THREE.Mesh(W.boxG, std('#e8e8e0', { emissive: '#ffd890', emissiveIntensity: .25 })); cab.scale.set(len * .22, .1, len * .3); cab.position.set(0, .15, -len * .12); g.add(cab);
      const l1 = W.glow('#ff3030', .25, .9); l1.position.set(-len * .16, .14, len * .3); g.add(l1); const l2 = W.glow('#30ff60', .25, .9); l2.position.set(len * .16, .14, len * .3); g.add(l2);
      const wk = W.pool('#9fc8ff', 1, .18); wk.scale.set(len * .35, len * 1.4, 1); wk.position.set(0, .01, len * .7); g.add(wk);
      city.add(g); boats.push({ g, x, z, rot, range, sp: .15 + rng() * .2, ph: rng() * 9 });
    }
    ticks.push((dt, t) => { for (const b of boats) { b.g.position.y = .01 * Math.sin(t * 1.7 + b.ph); b.g.rotation.z = .03 * Math.sin(t * 1.3 + b.ph); if (b.range) { const u = Math.sin(t * b.sp * .2 + b.ph); b.g.position.x = b.x + u * b.range; b.g.rotation.y = Math.cos(t * b.sp * .2 + b.ph) >= 0 ? Math.PI / 2 : -Math.PI / 2; } } });
    let riverZ0 = 0, riverZ1 = 0;
    if (RB >= 0) {
      const z0 = riverZ0 = gz(RB) + .42, z1 = riverZ1 = gz(RB + 1) - .42, zc = (z0 + z1) / 2;
      const wm = new THREE.Mesh(W.flatG, waterMat); wm.scale.set(160, 1, z1 - z0); wm.position.set(0, .004, zc); city.add(wm);
      const segs = [[-80, gx(0) - .42]]; for (let i = 0; i < NX; i++) segs.push([gx(i) + .42, gx(i + 1) - .42]); segs.push([gx(NX) + .42, 80]);
      for (const [x0, x1] of segs) for (const z of [z0, z1]) box('#4a4f5a', (x0 + x1) / 2, .03, z, x1 - x0, .06, .06);
      for (let i = 0; i < NX; i++) for (const s of [-1, 1]) { const x = (gx(i) + gx(i + 1)) / 2 + s * .5, z = s < 0 ? z0 + .02 : z1 - .02; glowAt(TH.lamp, .45, .8, x, .3, z); poleB.add(x, .15, z, 0, .025, .3, .025); streak(x, zc + (s < 0 ? -.2 : .2), TH.lamp); }
      for (let i = 0; i <= NX; i++) {
        if (M.closed.has('v' + i + ',' + RB)) continue;
        const x = gx(i), len = z1 - z0 + .12, bw = (isAveI(i) ? 1.4 : .8);
        box('#2a2e38', x, .006, zc, bw, .012, len);
        dashLine(x, zc - len / 2 + .1, x, zc + len / 2 - .1, .022, '#d8c890', .16, .24);
        for (const s of [-1, 1]) {
          const sx = x + s * (bw / 2 + .03);
          box('#6a7080', sx, .05, zc, .04, .07, len);
          for (const e of [-1, 1]) { box('#7a8090', sx, .22, zc + e * len * .5, .06, .44, .06); glowAt(TH.accent, .4, .9, sx, .46, zc + e * len * .5); }
          lines.push(sx, .44, zc - len * .5, sx, .12, zc, sx, .12, zc, sx, .44, zc + len * .5);
        }
      }
      for (let k = 0; k < (TH.boats || 0); k++) boat(gx(0) + rng() * NX * S, zc + (rng() - .5) * .3, .55, Math.PI / 2, 1.5 + rng() * 2);
    }
    const WS = TH.water || 0, shore = WS * (HX + 1.5);
    if (WS) MINI.water = { side: WS, shore };
    if (WS) {
      const wm = new THREE.Mesh(W.flatG, waterMat); wm.scale.set(60, 1, 160); wm.position.set(shore + WS * 30, .004, 0); city.add(wm);
      box('#4a4f5a', shore, .04, 0, .14, .08, NZ * S + 3);
      for (let z = -HZ - 1; z <= HZ + 1; z += 1.2) box('#22252c', shore - WS * .12, .1, z, .06, .08, .06);
      for (let k = 0; k < NZ + 1; k++) { const z = gz(k) - S / 2 + .2; if (z < -HZ - 1) continue; lamp(shore - WS * .2, z, .6, WS, 0, 1.2); streak(shore + WS * 1.1, z + .5, TH.lamp); }
      for (let k = 0; k < (TH.cranes || 0); k++) {
        const z = -HZ + (k + .5) * (NZ * S / TH.cranes), x = shore + WS * .35, col = k % 2 ? '#c8402a' : '#d8a020';
        for (const dz of [-.3, .3]) for (const dx of [-.2, .2]) box(col, x + dx, 1.1, z + dz, .06, 2.2, .06);
        box(col, x, 2.2, z, .5, .1, .7); box(col, x + WS * 1.6, 2.3, z, 4, .08, .14); box('#3a3a3a', x - WS * .6, 2.25, z, .4, .25, .4);
        neonBox('#a08850', x + WS * .1, 2.0, z, .2, .16, .2);
        blinkAt(x + WS * 3.5, 2.38, z, .5);
        lines.push(x + WS * 2.4, 2.25, z, x + WS * 2.4, 1.0, z);
      }
      if (TH.ship) {
        const sx = shore + WS * 1.5, sz = 0, len = Math.min(NZ * S * .7, 12);
        box('#3a1e1e', sx, .15, sz, 1.3, .3, len);
        neonBox('#c8c0a8', sx, .5, sz + len * .42, 1.1, .45, .8);
        for (let q = -len / 2 + .6; q < len * .32; q += .74) for (const xx of [-.33, 0, .33]) { const n = 1 + Math.floor(rng() * 3); for (let s = 0; s < n; s++) contB.add(sx + xx, .3 + s * .26 + .13, sz + q, 0, .3, .26, .7, pick(BOX_COLS, rng)); }
        glowAt('#ffffff', .4, .9, sx, .8, sz + len * .42);
      }
      for (let k = 0; k < (TH.boats || 0); k++) boat(shore + WS * (2.6 + rng() * 2.5), -HZ + rng() * NZ * S, .6 + rng() * .3, rng() * .4 - .2, 0);
    }
    if (lines.length) { const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3)); city.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: TH.accent, transparent: true, opacity: .6 }))); }

    /* ---------- no-way markers: striped barriers + no-entry signs at both mouths of every closed street,
       and a continuous barricade around the playable border ---------- */
    const redL = (x, y, z) => BP.add(x, y, z, '#ff2a2a', .42, .95);
    const barrier = (x, z, acrossX, len) => {   /* acrossX: barrier runs along x */
      MG.box({ x, z, y: .02, w: acrossX ? len : .07, h: .15, d: acrossX ? .07 : len, side: stripeMat, top: PAINT, tw: .25, th: .15 });
      for (const k of [-.42, .42]) redL(x + (acrossX ? k * len : 0), .22, z + (acrossX ? 0 : k * len));
    };
    const noEntry = (x, z, faceX) => {           /* faceX: sign plane faces along x */
      box('#2b2f3a', x, .3, z, .025, .6, .025);
      neonBox('#ff1e32', x, .74, z, faceX ? .03 : .26, .26, faceX ? .26 : .03);
      neonBox('#ffffff', x + (faceX ? .02 : 0), .65, z + (faceX ? 0 : .02), faceX ? .03 : .17, .05, faceX ? .17 : .03);
      glowAt('#ff2a3a', .7, .55, x, .7, z);
    };
    for (const e of M.closed) {
      if (inRiver(e)) continue;
      const [a, b] = e.slice(1).split(',').map(Number), hz = e[0] === 'h';
      const A = hz ? gx(a) : gz(b), B = hz ? gx(a + 1) : gz(b + 1), c = hz ? gz(b) : gx(a);
      for (const [u, sg] of [[A, 1], [B, -1]]) {
        const p = u + sg * .66, x = hz ? p : c, z = hz ? c : p;
        barrier(x, z, !hz, .86);
        noEntry(hz ? x : x + .5, hz ? z + .5 : z, hz);
        poolAt('#ff2030', .9, .3, x, z);
      }
    }
    {
      const o = .62, X0 = gx(0) - o, X1 = gx(NX) + o, Z0 = gz(0) - o, Z1 = gz(NZ) + o;
      const wall = (x0, z0, x1, z1) => {
        const alongX = z0 === z1, len = alongX ? x1 - x0 : z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
        MG.box({ x: cx, z: cz, y: 0, w: alongX ? len : .12, h: .18, d: alongX ? .12 : len, side: stripeMat, top: PAINT, tw: .25, th: .18 });
        const n = Math.max(2, Math.round(len / 1.2));
        for (let k = 0; k <= n; k++) { const t = k / n; redL(alongX ? x0 + len * t : cx, .26, alongX ? cz : z0 + len * t); }
      };
      wall(X0, Z0, X1, Z0); wall(X0, Z1, X1, Z1); wall(X0, Z0, X0, Z1); wall(X1, Z0, X1, Z1);
      /* the street stubs that run off the map get a sign at the wall */
      for (let i = 0; i <= NX; i++) { noEntry(gx(i) + .45, Z0 - .12, false); noEntry(gx(i) - .45, Z1 + .12, false); }
      for (let j = 0; j <= NZ; j++) { noEntry(X0 - .12, gz(j) - .45, true); noEntry(X1 + .12, gz(j) + .45, true); }
    }

    /* ---------- landmark kit (see CITY_LM): primitives baked into the merged neon mesh ---------- */
    const zones = [], LDIR = new THREE.Vector3(-.3, .55, .78).normalize(), UPV = new THREE.Vector3(0, 1, 0);
    let shY0 = 0, shH = 4;
    const baked = (col, flat) => { const b = new THREE.Color(col); return flat ? (v, n, o) => o.copy(b) : (v, n, o) => { const dd = Math.max(0, n.dot(LDIR)), u = Math.min(1, Math.max(0, (v.y - shY0) / shH)); return o.copy(b).multiplyScalar((.3 + .62 * dd + .1 * Math.max(0, n.y)) * (1.12 - .45 * u)); }; };
    const flatG = g => { const n = g.index ? g.toNonIndexed() : g; n.computeVertexNormals(); return n; };
    const _m = new THREE.Matrix4(), _lq = new THREE.Quaternion(), _le = new THREE.Euler(), _lp = new THREE.Vector3(), _ls = new THREE.Vector3(), _ld = new THREE.Vector3();
    function frame(ox, oz, s, ry) {
      const P = new THREE.Matrix4().compose(new THREE.Vector3(ox, 0, oz), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry || 0, 0)), new THREE.Vector3(s, s, s));
      const wp = (x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(P);
      const put = (geo, x, y, z, col, o) => { o = o || {}; _le.set(o.rx || 0, o.ry || 0, o.rz || 0); _lq.setFromEuler(_le); _m.compose(_lp.set(x, y, z), _lq, _ls.set(o.sx || 1, o.sy || 1, o.sz || 1)).premultiply(P); MG.geo(o.mat || NEONM, o.smooth ? geo : flatG(geo), _m, baked(col, o.flat)); };
      return {
        wp, put,
        box: (x, y, z, w, h, d, col, o) => put(UBOX, x, y, z, col, Object.assign({}, o, { sx: w, sy: h, sz: d, smooth: 1 })),
        /* a single 2-triangle panel, lying flat (facing +y) unless rotated with o.rx / o.ry */
        quad: (x, y, z, w, d, col, o) => put(UQUAD, x, y, z, col, Object.assign({}, o, { sx: w, sz: d, smooth: 1 })),
        cyl: (x, y, z, rb, rt, h, col, seg, o) => put(new THREE.CylinderGeometry(rt, rb, h, seg || 12, 1).translate(0, h / 2, 0), x, y, z, col, o),
        cone: (x, y, z, r, h, col, seg, o) => put(new THREE.ConeGeometry(r, h, seg || 8).translate(0, h / 2, 0), x, y, z, col, o),
        sph: (x, y, z, r, col, o) => { o = o || {}; put(new THREE.SphereGeometry(r, o.ws || 12, o.hs || 8, 0, 2 * Math.PI, 0, o.half ? Math.PI / 2 : Math.PI), x, y, z, col, o); },
        disc: (x, y, z, r, col, o) => put(new THREE.CircleGeometry(r, (o && o.seg) || 16), x, y, z, col, o),
        shape: (sh, depth, x, y, z, col, o) => put(new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: false, curveSegments: 8 }), x, y, z, col, o),
        beam: (a, b, t, col, o) => { _ld.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const len = _ld.length(); if (len < 1e-5) return; _lq.setFromUnitVectors(UPV, _ld.multiplyScalar(1 / len)); _m.compose(_lp.set(a[0], a[1], a[2]), _lq, _ls.set(t, len, t)).premultiply(P); MG.geo(NEONM, UBOX, _m, baked(col, o && o.flat)); },
        glow: (col, size, op, x, y, z) => { const p = wp(x, y, z); glowAt(col, size * s, op, p.x, p.y, p.z); },
        pool: (col, size, op, x, z) => { const p = wp(x, 0, z); poolAt(col, size * s, op, p.x, p.z); },
        blink: (x, y, z, size) => { const p = wp(x, y, z); blinkAt(p.x, p.y, p.z, size); }
      };
    }
    const zoneR = (x0, x1, z0, z1) => { if (LMA.inMap) return; zones.push({ x0, x1, z0, z1 }); if (x1 > -HX - .75 && x0 < HX + .75 && z1 > -HZ - .75 && z0 < HZ + .75) MINI.b.push([(x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0, 2, 'tower']); };
    const inZone = (x, z, w, d) => zones.some(Z => x + w / 2 > Z.x0 && x - w / 2 < Z.x1 && z + d / 2 > Z.z0 && z - d / 2 < Z.z1);
    const LMA = {
      HX, HZ, NX, NZ, TH, rng, blockR, frame, edifice, glowAt, streakAt,
      zoneR, zone: (cx, cz, hw, hd) => zoneR(cx - hw, cx + hw, cz - hd, cz + hd),
      flood: (y0, h) => { shY0 = y0; shH = h; },
      blink: (x, y, z, size) => blinkAt(x, y, z, size),
      shell: (style, x, z, w, d, y0, h, v) => shell(W.facade(style, v || 0), x, z, w, d, y0, h, { vref: 0 }),
      archMat: () => K.arch(),
      /* open water north of the grid: x0..x1, from the quay at z1 out to the horizon */
      bay(x0, x1, z1, noZone) {
        const wm = new THREE.Mesh(W.flatG, waterMat); wm.scale.set(x1 - x0, 1, 80); wm.position.set((x0 + x1) / 2, .004, z1 - 40); city.add(wm);
        const qa = Math.max(x0, -HX - 8), qb = Math.min(x1, HX + 8);
        box('#4a4f5a', (qa + qb) / 2, .04, z1 + .05, qb - qa, .08, .12);
        for (const xe of [x0, x1]) if (Math.abs(xe) < 40) box('#4a4f5a', xe, .04, z1 - 15, .12, .08, 30);
        for (let x = qa + .5; x < qb; x += 1.1) { poleB.add(x, .16, z1 + .1, 0, .025, .32, .025); glowAt(TH.lamp, .45, .85, x, .33, z1 + .1); }
        if (!noZone) zoneR(x0, x1, z1 - 80, z1 + .35);
      },
      flame(p, size, col) {
        const g = dynGlow(col, size, .9, p.x, p.y, p.z), c = dynGlow('#fff4d0', size * .4, .9, p.x, p.y, p.z), ph = rng() * 9;
        ticks.push((dt, t) => { const f = .8 + .2 * Math.sin(t * 11 + ph) * Math.sin(t * 6.7 + ph * 2); g.material.opacity = .9 * f; g.scale.set(size * f, size * (f + .1), 1); c.material.opacity = f; });
      },
      beacon(p, col) {
        const g = new THREE.Group(); g.position.copy(p); city.add(g);
        const m = new THREE.MeshBasicMaterial({ map: beamTex, color: col, transparent: true, opacity: .16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
        const geo = new THREE.CylinderGeometry(.03, .45, 9, 10, 1, true).translate(0, 4.5, 0).rotateZ(-Math.PI / 2);
        for (const ry of [0, Math.PI]) { const b = new THREE.Mesh(geo, m); b.rotation.y = ry; g.add(b); }
        ticks.push((dt, t) => { g.rotation.y = t * .7; });
      }
    };
    if (CITY_LM[TK]) CITY_LM[TK](LMA);
    if (LMIN && LMK) {
      const R = blockR[LMK], cx = (R.x0 + R.x1) / 2, cz = (R.z0 + R.z1) / 2, bw = R.x1 - R.x0, bd = R.z1 - R.z0;
      const s = Math.min(LMIN.s, (bw - .36) / (2 * LMIN.hw), (bd - .36) / (2 * LMIN.hd));
      LMA.inMap = true; LMIN.build(LMA, cx, cz, s); LMA.inMap = false;
      MINI.landmark = { x: cx, z: cz, w: bw, d: bd, name: LMIN.name };
      W.map.landmark = MINI.landmark;
    }

    /* =====================================================================
       Detail + city dressing pass. Skipped when HT.settings.quality === 'low' (the one quality switch).
       Ledges, cornices, window sills, balconies, fire escapes, rooftop clutter, shop awnings,
       street furniture, traffic lights, manholes, lane arrows, tram/cable tracks, overhead wires,
       per-city sidewalk props and city vehicles queued outside the border barricade.
       Everything is merged into the existing meshes (vertex coloured / baked) except one wire LineSegments.
       Nothing is placed on a playable road: props sit on sidewalks, roofs, walls or outside the barricade.
       ===================================================================== */
    if (HT.settings.quality !== 'low') {
      LMA.flood(0, 1.6); MARK.side = THREE.DoubleSide;
      const inMap = (x, z) => Math.abs(x) < HX + .3 && Math.abs(z) < HZ + .3;
      const P = (x, z, ry) => frame(x, z, 1, ry || 0);
      const ryOf = f => f === 'z' ? 0 : f === '-z' ? PI : f === 'x' ? PI / 2 : -PI / 2;
      const faceAt = (b, f) => { const sx = f === 'x' ? 1 : f === '-x' ? -1 : 0, sz = f === 'z' ? 1 : f === '-z' ? -1 : 0; return { cx: b.x + sx * b.w / 2, cz: b.z + sz * b.d / 2, len: sz ? b.w : b.d, ry: ryOf(f) }; };
      const RHT = !/^(harbor|market|uptown|docks|financial)$/.test(TK);   /* India, UK, Japan drive on the left */
      const CK = TK, Y = .08;
      const wires = [];
      const sag = (ax, ay, az, bx, by, bz, s, n) => { let px = ax, py = ay, pz = az; for (let q = 1; q <= n; q++) { const u = q / n, x = ax + (bx - ax) * u, y = ay + (by - ay) * u - s * 4 * u * (1 - u), z = az + (bz - az) * u; wires.push(px, py, pz, x, y, z); px = x; py = y; pz = z; } };

      /* ---------- vehicles (local: length along +z, origin on the ground) ---------- */
      const lights = (F, L, hy) => { F.glow('#fff2c8', .14, .7, -.04, hy, L / 2 + .01); F.glow('#fff2c8', .14, .7, .04, hy, L / 2 + .01); F.glow('#ff2a20', .1, .7, -.045, hy, -L / 2 - .01); F.glow('#ff2a20', .1, .7, .045, hy, -L / 2 - .01); };
      const wheels = (F, W2, L, r) => { for (const a of [-1, 1]) for (const b of [-1, 1]) F.box(a * W2 / 2, 0, b * L * .32, .02, r * 2, r * 2, '#0c0c0e'); };
      const car = (F, body, roof, o) => {
        o = o || {}; const L = o.L || .27, Wd = o.W || .13, H = o.H || .05;
        wheels(F, Wd, L, .02);
        F.box(0, .015, 0, Wd, H, L, body); F.box(0, .015 + H, -L * .06, Wd * .88, .038, L * .55, '#1c2632'); F.box(0, .053 + H, -L * .06, Wd * .86, .01, L * .5, roof || body);
        F.box(0, .02, L / 2, Wd * .9, .015, .006, '#c8c8c0', { flat: 1 });
        if (o.sign) F.box(0, .063 + H, -L * .06, .045, .018, .025, o.sign, { flat: 1 });
        lights(F, L, .045);
      };
      const bus = (F, body, band, decks, roof) => {
        const L = .66, Wd = .17, H = decks > 1 ? .3 : .17;
        wheels(F, Wd, L, .025);
        F.box(0, .02, 0, Wd, H, L, body);
        for (let k = 0; k < decks; k++) F.box(0, .075 + k * .13, 0, Wd + .004, .05, L - .06, band, { flat: 1 });
        F.box(0, .02 + H, 0, Wd - .01, .01, L - .02, roof || body);
        F.box(0, .06, L / 2 + .002, Wd - .02, .07, .004, '#ffe8b0', { flat: 1 }); lights(F, L, .05);
        F.glow('#ffd890', .5, .25, 0, H * .6, 0);
      };
      const auto = (F, low, top) => {
        F.box(0, 0, .06, .02, .04, .04, '#0c0c0e'); for (const a of [-1, 1]) F.box(a * .05, 0, -.04, .02, .04, .04, '#0c0c0e');
        F.box(0, .015, 0, .11, .06, .16, low); F.box(0, .075, -.01, .12, .06, .15, top);
        F.box(0, .05, .07, .09, .045, .006, '#1c2632'); F.glow('#fff2c8', .13, .7, 0, .05, .09);
      };
      const rickshaw = F => {   /* Kolkata hand-pulled rickshaw: two tall wheels, seat, hood, shafts */
        for (const a of [-1, 1]) { F.cyl(a * .065, .055, -.01, .05, .05, .01, '#3a2a1a', 10, { rz: a * PI / 2 }); F.cyl(a * .065, .055, -.01, .012, .012, .012, '#8a6a3a', 6, { rz: a * PI / 2 }); }
        F.box(0, .06, -.01, .11, .025, .07, '#8a1c1c'); F.box(0, .085, -.045, .11, .06, .012, '#7a1818'); F.box(0, .14, -.035, .12, .01, .05, '#2a2a2a');
        for (const a of [-1, 1]) F.beam([a * .045, .065, .02], [a * .045, .025, .2], .008, '#6a4a2a');
      };
      const tram = (F, body, band, roof) => {
        const L = .9; wheels(F, .17, L, .02);
        F.box(0, .02, 0, .19, .09, L, body); F.box(0, .11, 0, .192, .06, L - .06, band, { flat: 1 }); F.box(0, .17, 0, .19, .03, L, roof);
        F.beam([0, .2, -.1], [.05, .28, 0], .006, '#2a2a2a'); F.beam([.05, .28, 0], [0, .34, .1], .006, '#2a2a2a');
        lights(F, L, .06); F.glow('#ffd890', .6, .25, 0, .12, 0);
      };
      const cablecar = F => {
        const L = .46; wheels(F, .14, L, .02);
        F.box(0, .02, 0, .16, .07, L, '#a01c18'); F.box(0, .09, 0, .15, .08, L - .08, '#e8dcc0'); F.box(0, .11, 0, .154, .04, L - .12, '#ffd890', { flat: 1 });
        for (const b of [-1, 1]) F.box(0, .09, b * (L / 2 - .03), .15, .08, .06, '#a01c18');
        F.box(0, .17, 0, .19, .015, L + .04, '#4a3a2e'); F.box(0, .185, 0, .06, .02, .1, '#e8dcc0');
        lights(F, L, .06); F.glow('#ffd890', .5, .3, 0, .12, 0);
      };
      const vespa = (F, col, dx, y0) => {
        dx = dx || 0; y0 = y0 || 0;
        F.box(dx, y0, .035, .012, .03, .03, '#0c0c0e'); F.box(dx, y0, -.035, .012, .03, .03, '#0c0c0e');
        F.box(dx, y0 + .02, -.01, .035, .03, .08, col); F.box(dx, y0 + .02, .04, .03, .05, .012, col); F.box(dx, y0 + .05, -.015, .028, .01, .045, '#1a1a1a');
        F.beam([dx - .025, y0 + .075, .04], [dx + .025, y0 + .075, .04], .006, '#c8c8c8');
      };
      const CAB = { cab: (F, r) => car(F, '#f2c200', '#f2c200', { sign: '#fff4b0' }),
        car: (F, r) => { const c = pick(CARCOL.filter(c => c !== '#f2c200') .concat(['#d8d8d8', '#5d6d7e']), r); car(F, c); },
        kaali: F => car(F, '#151515', '#f2c200', { L: .25 }),
        amby: F => car(F, '#f0c020', '#f0c020', { L: .26, H: .058 }),
        black: F => car(F, '#141416', '#141416', { H: .06, sign: '#ffb030' }),
        tokyo: (F, r) => car(F, rng() < .5 ? '#1d3d2a' : '#e8e4d8', null, { sign: '#ffe060', L: .25 }),
        fiat: (F, r) => car(F, pick(['#e8e0c8', '#8ab0c8', '#c84a3a', '#d8c060', '#9ac0a0'], r), null, { L: .19, W: .115, H: .045 }),
        trabi: (F, r) => car(F, pick(['#c8d0b0', '#8ab0c8', '#e0d8c0', '#7a8a6a'], r), '#e8e8e0', { L: .22, W: .12 }),
        auto: F => auto(F, '#1f7a35', '#f2c200'), autoM: F => auto(F, '#151515', '#f2c200'),
        rick: F => rickshaw(F), vespa: (F, r) => { for (const a of [-1, 1]) vespa(F, pick(['#e8e0c8', '#7ab0c8', '#c84a3a', '#b8d8a8'], r), a * .035); },
        mta: F => bus(F, '#e8e8f0', '#2a5ab0', 1), best: F => bus(F, '#b81c1c', '#e8d8a0', rng() < .35 ? 2 : 1), dtc: F => bus(F, '#2a8a3a', '#d8c070', 1),
        london: F => bus(F, '#d0182e', '#e8c070', 2), wbus: F => bus(F, '#e8a020', '#2a4a8a', 1), bvg: F => bus(F, '#f0c000', '#3a3a3a', 2), rbus: F => bus(F, '#d8dcd0', '#2a7a4a', 1),
        tbus: F => bus(F, '#e8e8e0', '#2a8a5a', 1), atac: F => bus(F, '#c8501c', '#e8d8b0', 1), muni: F => bus(F, '#c8c8c0', '#a01c18', 1),
        ktram: F => tram(F, '#e8e4d8', '#d8b060', '#3a6ab0'), btram: F => tram(F, '#f0c000', '#ffe0a0', '#e8e0c0'), cable: F => cablecar(F) };
      const LEN = { mta: .7, best: .7, dtc: .7, london: .7, wbus: .7, bvg: .7, rbus: .7, tbus: .7, atac: .7, muni: .7, ktram: .94, btram: .94, cable: .5, fiat: .21, auto: .18, autoM: .18, rick: .24, vespa: .1 };
      const FLEET = {
        downtown: ['cab', 'cab', 'cab', 'cab', 'car', 'car', 'mta'], harbor: ['kaali', 'kaali', 'kaali', 'best', 'autoM', 'autoM', 'car'],
        oldtown: ['car', 'car', 'fiat', 'car', 'rbus'], market: ['auto', 'auto', 'auto', 'auto', 'car', 'car', 'dtc'],
        uptown: ['black', 'black', 'black', 'london', 'car', 'car'], docks: ['amby', 'amby', 'amby', 'amby', 'rick', 'rick', 'ktram', 'wbus'],
        projects: ['trabi', 'trabi', 'car', 'car', 'car', 'bvg', 'btram'], financial: ['tokyo', 'tokyo', 'tokyo', 'car', 'car', 'tbus'],
        bridges: ['car', 'car', 'car', 'cab', 'cable', 'muni'], kingpin: ['fiat', 'fiat', 'fiat', 'vespa', 'vespa', 'car', 'atac'] }[CK] || ['car'];
      /* queues of city traffic just outside the barricade on every side (never inside the playable grid) */
      {
        const off = .93;
        const lanes = [['x', HX + off, -HZ - .3, HZ + .3, RHT ? PI : 0], ['x', -HX - off, -HZ - .3, HZ + .3, RHT ? 0 : PI], ['z', HZ + off, -HX - .3, HX + .3, RHT ? -PI / 2 : PI / 2], ['z', -HZ - off, -HX - .3, HX + .3, RHT ? PI / 2 : -PI / 2]];
        for (const [ax, c, lo, hi, ry] of lanes) {
          let u = lo + rng() * .4;
          while (u < hi) {
            const kind = pick(FLEET, rng), L = LEN[kind] || .28, m = u + L / 2, x = ax === 'x' ? c : m, z = ax === 'x' ? m : c;
            u += L + .12 + rng() * .5;
            if (m + L / 2 > hi) break;
            if (inZone(x, z, ax === 'x' ? .2 : L, ax === 'x' ? L : .2)) continue;
            if (RB >= 0 && ax === 'x' && z > riverZ0 - .3 && z < riverZ1 + .3) continue;
            if (WS && ax === 'x' && Math.sign(c) === WS) continue;
            CAB[kind](P(x, z, ry), rng);
          }
        }
      }

      /* ---------- buildings: cornice, ledges, sills, door, balconies, fire escapes, roofs ---------- */
      /* window-sill ledge across a +z wall: just a top and a front quad */
      const sill = (x, y, z, w, col) => { const x0 = x - w / 2, x1 = x + w / 2, z1 = z + .014; MG.quad(PAINT, [x0, y, z1], [x1, y, z1], [x1, y, z], [x0, y, z], 0, 1, 0, [0, 0, 1, 1], col); MG.quad(PAINT, [x0, y - .008, z1], [x1, y - .008, z1], [x1, y, z1], [x0, y, z1], 0, 0, 1, [0, 0, 1, 1], col); };
      const BAL = ['#2a8a8a', '#c84a2a', '#e8b830', '#4a6ac8', '#8a3aa8', '#3a9a4a', '#e87a9a'];
      for (const b of BLDS) {
        if (!inMap(b.x, b.z) || b.w < .22 || b.d < .22) continue;
        const top = b.y0 + b.h, F0 = b.F, fh = F0.th / F0.rows, tc = hex(F0.trim, 1.5), fz = b.z + b.d / 2;
        const tall = b.kind !== 'house' && b.kind !== 'ware';
        if (tall) {
          box(tc, b.x, top - .014, b.z, b.w + .032, .028, b.d + .032);
          box(hex(F0.trim, 1.25), b.x, top - .04, b.z, b.w + .016, .012, b.d + .016);
          box(tc, b.x, b.y0 + .145, b.z, b.w + .018, .012, b.d + .018);
          if (!F0.glassy) { const sc = hex(F0.trim, 1.3); for (let y = b.y0 + fh; y < top - fh * .6; y += fh) if (y > b.y0 + .16) sill(b.x, y + fh * .23, fz, b.w * .95, sc); }
          else if (F0.glassy) for (let y = b.y0 + fh * 2; y < top - .05; y += fh * 2) box('#5a7a9a', b.x, y, fz + .003, b.w + .006, .005, .008);
        }
        if (b.face === 'z' && b.kind !== 'shop') {   /* entrance: door, canopy, warm light */
          const dx = b.x + (rng() - .5) * b.w * .4; box('#1a1410', dx, b.y0 + .045, fz + .003, .06, .09, .006); box(tc, dx, b.y0 + .1, fz + .02, .09, .008, .04);
          glowAt('#ffd890', .2, .7, dx, b.y0 + .085, fz + .03); poolAt('#ffc070', .5, .25, dx, fz + .16);
        }
        /* city-specific facade dressing on the camera-facing (+z) wall */
        const F = P(b.x, fz, 0);
        if (CK === 'downtown' && tall && /brick|deco|brown|office/.test(b.st) && b.h > .4 && b.w > .38 && rng() < .7) {   /* NYC fire escape */
          const ex = (rng() < .5 ? -1 : 1) * b.w * .24, n = Math.floor((b.h - .16) / fh);
          for (let k = 1; k <= n; k++) {
            const y = b.y0 + .16 + (k - 1) * fh + .004;
            F.box(ex, y, .03, .2, .006, .06, '#24262c'); F.box(ex, y + .04, .06, .2, .005, .005, '#24262c');
            if (k < n) F.beam([ex - .07, y, .045], [ex + .06, y + fh, .045], .008, '#2c2e34');
          }
        } else if ((CK === 'harbor' || CK === 'market' || CK === 'docks') && tall && b.h > .3 && rng() < .75) {   /* Indian balconies: colourful railings, AC boxes, laundry */
          const nc = Math.max(1, Math.floor(b.w / .16));
          for (let y = b.y0 + .16 + fh * .02; y < top - .1; y += fh) for (let c = 0; c < nc; c++) {
            if (rng() < .6) continue; const bx = -b.w / 2 + (c + .5) * b.w / nc, col = pick(BAL, rng);
            F.box(bx, y, .025, b.w / nc * .8, .006, .05, '#5a5a60'); F.quad(bx, y + .021, .05, b.w / nc * .8, .03, col, { rx: PI / 2 });
            if (rng() < .3) F.box(bx + .03, y + .04, .012, .04, .03, .025, '#c8c8c0');
            if (rng() < .25) F.quad(bx - .02, y + .042, .052, .03, .025, pick(['#e8e8e0', '#c83a5a', '#3a7ad8', '#e8c040'], rng), { flat: 1, rx: PI / 2 });
          }
        } else if (CK === 'oldtown' && tall && b.h > .35) {   /* Haussmann: wrought-iron balconies on the 2nd and top floors */
          for (const y of [b.y0 + .16 + fh, b.y0 + .16 + fh * Math.max(1, Math.floor((b.h - .16) / fh) - 1)]) {
            F.box(0, y, .02, b.w * .98, .008, .04, '#8a7e68'); F.quad(0, y + .019, .04, b.w * .98, .022, '#14161a', { rx: PI / 2 }); F.quad(0, y + .03, .03, b.w * .98, .02, '#2a2c30');
          }
        } else if (CK === 'projects' && b.st === 'concrete' && b.h > .4) {   /* Plattenbau balcony stacks */
          for (const ex of [-b.w * .28, b.w * .28]) for (let y = b.y0 + .16; y < top - .08; y += fh) { F.box(ex, y, .02, .16, .005, .04, '#6a7068'); F.quad(ex, y + .019, .04, .16, .028, rng() < .3 ? '#7a9a6a' : '#8a8e88', { rx: PI / 2 }); }
        } else if (CK === 'bridges' && b.st === 'victorian') {   /* SF bay windows, white trim */
          const n = Math.max(1, Math.floor(b.w / .3));
          for (let c = 0; c < n; c++) { const bx = -b.w / 2 + (c + .5) * b.w / n; for (let y = b.y0 + .16; y < top - .1; y += fh) { F.box(bx, y + .02, .03, .13, .1, .06, hex(F0.trim, .8)); F.quad(bx, y + .07, .061, .1, .06, '#ffd890', { flat: 1, rx: PI / 2 }); } }
          box('#e8e0d0', b.x, top + .01, b.z + b.d / 2 + .01, b.w + .04, .03, .03);
        } else if (CK === 'kingpin' && b.st === 'ochre' && b.h > .3) {   /* Rome: flower boxes under the windows */
          for (let y = b.y0 + .16 + fh * .2; y < top - .08; y += fh) for (let k = -b.w / 2 + .07; k < b.w / 2 - .04; k += .15) if (rng() < .35) { F.box(k, y, .012, .06, .012, .02, '#5a3a2a'); F.quad(k, y + .014, .015, .06, .016, pick(['#3a8a3a', '#d83a5a', '#e8c040'], rng)); }
        }
        if (CK === 'projects' && b.face === 'z' && rng() < .55) {   /* Berlin graffiti on the ground floor */
          for (let k = 0; k < 3; k++) { const gh = .03 + rng() * .05; F.quad((rng() - .5) * b.w * .8, b.y0 + .01 + gh / 2 + rng() * .05, .004, .05 + rng() * .12, gh, pick(['#ff3d8b', '#3df0ff', '#a6f03f', '#ffcf3d', '#b06bff', '#ff6a3d'], rng), { flat: 1, rx: PI / 2 }); }
        }
        if (CK === 'market' && b.h > .3 && rng() < .5) { const hx = b.x + b.w / 2, hy = b.y0 + .2 + rng() * .2; sag(hx, hy, fz, hx + .4 + rng() * .4, hy + .1, fz + .25 + rng() * .3, .05, 4); }
        /* roof clutter */
        if (tall) {
          const R = P(b.x, b.z, 0), hw = b.w / 2 - .06, hd = b.d / 2 - .06, rx = () => (rng() * 2 - 1) * hw * .8, rz = () => (rng() * 2 - 1) * hd * .8;
          /* roof surface: membrane patches, glowing skylights, corner beacons */
          for (let k = 0, n = 1 + Math.floor(rng() * 3); k < n; k++) R.quad(rx() * .6, top + .003 + k * .001, rz() * .6, b.w * (.2 + rng() * .3), b.d * (.2 + rng() * .3), pick(['#2e323c', '#363a44', '#262a30', '#3a3630'], rng), { flat: 1 });
          if (rng() < .55) { const x = rx() * .7, z = rz() * .7, sl = pick(['#ffe0a0', '#cfe8ff', '#ffd27a'], rng); for (let k = 0, n = 1 + Math.floor(rng() * 3); k < n; k++) { R.box(x + k * .07, top, z, .055, .018, .08, '#4a4e58'); R.quad(x + k * .07, top + .02, z, .045, .07, sl, { flat: 1 }); } glowAt(sl, .3, .35, b.x + x, top + .05, b.z + z); }
          if (b.h > .5 && rng() < .5) for (const [a, c] of [[-1, -1], [1, 1]]) glowAt('#ff3030', .16, .8, b.x + a * hw, top + .03, b.z + c * hd);
          if (rng() < .45) { const x = rx(), z = rz(); R.box(x, top, z, .13, .09, .11, '#3a3e48'); R.box(x, top + .005, z + .056, .045, .07, .004, '#1a1c22'); R.box(x, top + .09, z, .15, .01, .13, '#2a2e36'); }
          for (let k = 0, n = 1 + Math.floor(rng() * 3); k < n; k++) R.cyl(rx(), top, rz(), .016, .016, .04 + rng() * .04, '#6a6e78', 6);
          if (rng() < .3) { const x = rx(), z = rz(); R.beam([x, top, z], [x, top + .25, z], .008, '#8a8e98'); R.beam([x - .04, top + .2, z], [x + .04, top + .2, z], .006, '#8a8e98'); }
          if (rng() < .3) { const x = rx(), z = rz(); R.beam([x, top, z], [x, top + .05, z], .01, '#6a6e78'); R.cyl(x, top + .05, z, .035, .005, .015, '#c8ccd4', 7, { rx: -.6 }); }
          if (CK === 'downtown' && rng() < .55 && b.w > .35) {   /* NYC wooden water tower on legs */
            const x = rx() * .7, z = rz() * .7, hT = .1 + rng() * .04;
            for (const [a, c] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) R.beam([x + a * .045, top, z + c * .045], [x + a * .045, top + .07, z + c * .045], .01, '#2a2a2e');
            R.box(x, top + .07, z, .12, .008, .12, '#2a2a2e'); R.cyl(x, top + .078, z, .065, .062, hT, '#6a4a2e', 8);
            R.cyl(x, top + .078 + hT * .5, z, .067, .067, .006, '#2a2a2e', 8);
            R.cone(x, top + .078 + hT, z, .072, .06, '#3a2a20', 8);
          } else if ((CK === 'harbor' || CK === 'market' || CK === 'docks') && rng() < .8) {   /* black plastic water tanks + dish */
            for (let k = 0, n = 1 + Math.floor(rng() * 3); k < n; k++) { const x = rx(), z = rz(); R.cyl(x, top, z, .04, .04, .07, '#141416', 7); }
            if (rng() < .5) { const x = rx(), z = rz(); R.beam([x, top, z], [x, top + .04, z], .008, '#6a6e78'); R.cyl(x, top + .04, z, .03, .004, .012, '#d8d8dc', 7, { rx: -.7 }); }
            if (rng() < .3) { const x = rx(), z = rz(); R.beam([x - .1, top + .07, z], [x + .1, top + .07, z], .004, '#2a2a2a'); for (let k = -2; k <= 2; k++) R.box(x + k * .035, top + .035, z, .025, .035, .003, pick(BAL, rng)); }
          } else if ((CK === 'uptown' || CK === 'oldtown' || CK === 'bridges') && rng() < .75) {   /* chimney stacks with pots */
            for (let k = 0, n = 1 + Math.floor(rng() * 2); k < n; k++) { const x = rx(), z = rz(); R.box(x, top, z, .12, .08, .045, CK === 'oldtown' ? '#8a7e68' : '#6a3a2a'); for (let q = -1; q <= 1; q++) R.cyl(x + q * .035, top + .08, z, .011, .013, .03, '#b0602a', 6); }
          } else if (CK === 'financial' && rng() < .6) {   /* Tokyo rooftop: AC grid + lit rooftop sign frame */
            for (let k = 0; k < 4; k++) R.box(rx(), top, rz(), .06, .04, .05, '#c8ccd0');
            if (rng() < .4) { const x = rx() * .5; R.box(x, top, -hd * .6, .02, .14, .02, '#3a3e48'); R.box(x, top + .1, -hd * .6, .3, .08, .015, pick(['#ff3d8b', '#3df0ff', '#ffcf3d'], rng), { flat: 1 }); glowAt('#ff7ab0', .4, .3, b.x + x, top + .14, b.z - hd * .6); }
          } else if (CK === 'kingpin' && rng() < .55) {   /* Roman roof terrace: pergola, planters, umbrella */
            const x = rx() * .6, z = rz() * .6; R.box(x, top, z, .22, .01, .16, '#8a5a3a');
            for (const [a, c] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) R.box(x + a * .09, top + .015, z + c * .06, .03, .03, .03, '#3a7a3a');
            R.beam([x, top, z], [x, top + .08, z], .006, '#e8e0d0'); R.cone(x, top + .07, z, .07, .03, '#e8e0d0', 8);
          }
        }
      }
      /* tower tops: rooftop plant, aviation masts */
      for (const t of TOPS) if (inMap(t.x, t.z) && t.w > .3) { const R = P(t.x, t.z, 0); R.box(.0, t.top, 0, t.w * .5, .06, t.d * .4, '#3a3e48'); R.box(0, t.top + .06, 0, t.w * .55, .01, t.d * .45, '#4a4e58'); for (let k = 0; k < 3; k++) R.box((k - 1) * t.w * .15, t.top + .07, 0, .05, .05, .05, '#5a5e68'); }

      /* ---------- shop awnings (+ café terraces, lanterns) ---------- */
      const AWN = { downtown: [.55, ['#1a4a2a', '#6a1a1a', '#1a2a5a', '#3a3a3a'], 0], harbor: [.65, ['#2a5ab8', '#c83a2a', '#e8a020', '#2a8a4a'], 1], oldtown: [.85, ['#a8202a', '#1a5a3a', '#1a2a5a'], 1],
        market: [.9, ['#e8302a', '#f0a020', '#2a8ae8', '#e83a8a', '#2aa84a'], 1], uptown: [.55, ['#1a3a2a', '#5a1a2a', '#1a1a3a'], 0], docks: [.7, ['#2a5ab8', '#c83a2a', '#e8a020'], 1],
        projects: [.35, ['#3a3a3a', '#8a2a2a', '#2a4a6a'], 0], financial: [.35, ['#e8e0d0', '#2a2a2a', '#a82a2a'], 0], bridges: [.55, ['#7a1a1a', '#1a4a5a', '#2a5a2a'], 1], kingpin: [.75, ['#2a5a3a', '#a8402a', '#e8c070'], 1] }[CK];
      for (const f of FRONTS) {
        if (!inMap(f.x, f.z)) continue;
        const fa = faceAt(f, f.face), F = P(fa.cx, fa.cz, fa.ry), L = f.fl * .94;
        if (rng() < AWN[0]) {
          const n = Math.max(2, Math.round(L / .06)), sw = L / n, c1 = pick(AWN[1], rng), c2 = AWN[2] && rng() < .7 ? '#e8e0d0' : hex(c1, .7);
          for (let k = 0; k < n; k++) F.quad(-L / 2 + (k + .5) * sw, f.y0 + .128, .05, sw + .001, .1, k % 2 ? c2 : c1, { rx: .42 });
          F.quad(0, f.y0 + .098, .096, L, .022, c1, { rx: PI / 2 });
        }
        if ((CK === 'oldtown' || CK === 'kingpin') && f.face === 'z' && rng() < .6) {   /* café terrace: round tables + chairs */
          for (let k = 0, n = Math.max(1, Math.floor(L / .2)); k < n; k++) { const tx = -L / 2 + (k + .5) * L / n;
            F.box(tx, Y, .17, .008, .045, .008, '#2a2a2e'); F.cyl(tx, Y + .045, .17, .025, .025, .005, '#d8d0c0', 7);
            for (const a of [-1, 1]) F.box(tx + a * .04, Y, .17, .025, .03, .025, '#6a3a22');
            const p = F.wp(tx, Y + .06, .17); glowAt('#ffd890', .14, .6, p.x, p.y, p.z); }
        }
        if (CK === 'financial' && rng() < .7) for (const a of [-1, 1]) { F.cyl(a * (L / 2 - .03), f.y0 + .09, .04, .018, .018, .045, '#e83020', 8); F.cyl(a * (L / 2 - .03), f.y0 + .135, .04, .01, .01, .006, '#1a1a1a', 6); const p = F.wp(a * (L / 2 - .03), f.y0 + .11, .05); glowAt('#ff5030', .2, .8, p.x, p.y, p.z); }
        if (CK === 'financial' && f.face === 'z' && rng() < .4) for (const a of [-1, 1]) { const vx = a * (L / 2 + .06); F.box(vx, Y, .03, .07, .13, .05, pick(['#e8e8e8', '#c82020', '#2a6ad8'], rng)); F.box(vx, Y + .045, .056, .055, .07, .002, '#e8f4ff', { flat: 1 }); const p = F.wp(vx, Y + .08, .08); glowAt('#cfeaff', .28, .55, p.x, p.y, p.z); }
      }

      /* ---------- sidewalk furniture + city props ---------- */
      const bin = F => { F.box(0, Y, 0, .04, .055, .04, '#2a4a32'); F.box(0, Y + .055, 0, .046, .008, .046, '#1a1a1a'); };
      const hydrant = (F, c) => { F.cyl(0, Y, 0, .014, .014, .05, c, 6); F.box(0, Y + .05, 0, .024, .012, .024, c); F.box(0, Y + .022, 0, .045, .012, .012, c); };
      const bench = F => { F.box(0, Y + .022, 0, .13, .008, .036, '#6a4a2a'); F.box(0, Y + .03, -.018, .13, .03, .006, '#6a4a2a'); for (const a of [-1, 1]) F.box(a * .055, Y, 0, .008, .022, .03, '#2a2a2e'); };
      const news = F => { ['#c82a2a', '#2a5ab8', '#e8b830'].forEach((c, k) => F.box((k - 1) * .035, Y, 0, .03, .05, .03, c)); };
      const pillar = F => { F.cyl(0, Y, 0, .022, .022, .08, '#c8102e', 8); F.sph(0, Y + .08, 0, .024, '#a00c24', { half: 1, ws: 8, hs: 2 }); F.box(0, Y + .06, .02, .02, .005, .006, '#111111'); };
      const morris = (F, x, z) => { F.cyl(0, Y, 0, .04, .04, .04, '#1e4a32', 8); F.cyl(0, Y + .04, 0, .043, .043, .14, '#e8d8b0', 8, { flat: 1 }); F.cone(0, Y + .18, 0, .047, .05, '#1e4a32', 8); F.cone(0, Y + .24, 0, .01, .03, '#1e4a32', 6); F.glow('#ffe8c0', .3, .45, 0, Y + .1, .05); };
      const wallace = F => { F.cyl(0, Y, 0, .025, .022, .03, '#1e4a32', 8); for (let k = 0; k < 4; k++) { const a = k / 4 * 2 * PI; F.beam([Math.sin(a) * .012, Y + .03, Math.cos(a) * .012], [Math.sin(a) * .012, Y + .08, Math.cos(a) * .012], .006, '#1e4a32'); } F.cone(0, Y + .08, 0, .026, .04, '#1e4a32', 8); };
      const chai = F => { F.box(0, Y, 0, .12, .06, .07, '#8a5a2a'); F.box(0, Y + .06, 0, .13, .008, .08, '#5a3a1a'); for (const a of [-1, 1]) F.beam([a * .06, Y + .06, -.03], [a * .06, Y + .14, -.03], .006, '#3a3a3a'); F.box(0, Y + .14, .0, .15, .008, .1, pick(['#2a5ab8', '#c83a2a', '#e8a020'], rng), { rx: .2 }); F.cyl(.03, Y + .068, 0, .012, .01, .025, '#c8c8c8', 6); F.glow('#ffb050', .3, .8, 0, Y + .12, .02); };
      const fruit = F => { F.box(0, Y, 0, .14, .05, .08, '#6a4a2a'); for (let k = 0; k < 6; k++) F.box(-.05 + (k % 3) * .05, Y + .05, (k < 3 ? -.018 : .018), .045, .02, .035, pick(['#e87a20', '#3a9a2a', '#d82a2a', '#e8c820', '#8a2a8a'], rng)); F.glow('#ffd070', .3, .7, 0, Y + .12, 0); };
      const books = F => { F.box(0, Y, 0, .16, .05, .07, '#4a3a2a'); for (let k = 0; k < 10; k++) F.box(-.07 + k * .016, Y + .05, 0, .012, .03 + rng() * .02, .05, pick(['#c83a2a', '#2a5ab8', '#e8c040', '#3a8a3a', '#e8e0d0', '#8a3a8a'], rng)); F.glow('#ffd890', .3, .6, 0, Y + .1, .03); };
      const ampel = (F, green) => { F.beam([0, Y, 0], [0, Y + .26, 0], .012, '#2a2a2e'); F.box(0, Y + .16, .008, .03, .07, .018, '#141416'); F.glow(green ? '#3dff6a' : '#ff2a20', .14, .95, 0, Y + (green ? .175 : .21), .02); };
      const ubahn = F => { F.beam([0, Y, 0], [0, Y + .3, 0], .012, '#2a2a2e'); F.box(0, Y + .3, 0, .08, .08, .012, '#1e5ab0', { flat: 1 }); F.box(-.02, Y + .315, .007, .012, .05, .002, '#ffffff', { flat: 1 }); F.box(.02, Y + .315, .007, .012, .05, .002, '#ffffff', { flat: 1 }); F.box(0, Y + .315, .007, .052, .012, .002, '#ffffff', { flat: 1 }); F.glow('#5aa0ff', .35, .5, 0, Y + .34, .03); };
      const subway = F => { F.box(0, Y + .002, 0, .09, .002, .16, '#050505', { flat: 1 }); for (const a of [-1, 1]) { F.box(a * .05, Y, 0, .008, .05, .16, '#1e4a32'); F.beam([a * .05, Y, .08], [a * .05, Y + .14, .08], .008, '#1e4a32'); F.box(a * .05, Y + .13, .08, .03, .03, .03, '#3dff6a', { flat: 1 }); F.glow('#5aff8a', .22, .9, a * .05, Y + .155, .08); } };
      const vend = F => { for (const a of [-1, 1]) { F.box(a * .04, Y, 0, .07, .13, .05, pick(['#e8e8e8', '#c82020', '#2a6ad8'], rng)); F.box(a * .04, Y + .045, .026, .055, .07, .002, '#e8f4ff', { flat: 1 }); } F.glow('#cfeaff', .35, .5, 0, Y + .08, .05); };
      const nasone = F => { F.cyl(0, Y, 0, .014, .016, .07, '#2a2c30', 8); F.beam([0, Y + .055, 0], [0, Y + .05, .025], .006, '#2a2c30'); F.box(0, Y, .02, .04, .006, .03, '#5a5a60'); };
      const cstop = F => { F.beam([0, Y, 0], [0, Y + .25, 0], .01, '#5a3a2a'); F.box(0, Y + .19, 0, .07, .045, .008, '#e8dcc0', { flat: 1 }); F.box(0, Y + .2, .005, .05, .012, .002, '#a01c18', { flat: 1 }); };
      const phone = F => { F.box(0, Y, 0, .06, .2, .06, '#2a8a4a'); F.box(0, Y + .04, .031, .045, .12, .002, '#d8f0e0', { flat: 1 }); F.glow('#b0ffd0', .25, .5, 0, Y + .12, .04); };
      const hydC = { downtown: '#c83020', bridges: '#e8e0c8', uptown: null, projects: '#c83020', financial: '#c83020' }[CK];
      const KIT = {
        downtown: [news, news, bench, bin], harbor: [chai, chai, fruit, bin], oldtown: [morris, wallace, bench, bin], market: [chai, fruit, fruit, bin],
        uptown: [pillar, bench, bin], docks: [books, chai, chai, bin], projects: [ubahn, morris, bench, bin], financial: [vend, vend, phone, bin],
        bridges: [news, cstop, bench, bin], kingpin: [F => { for (const a of [-1, 0, 1]) vespa(F, pick(['#e8e0c8', '#7ab0c8', '#c84a3a', '#b8d8a8'], rng), a * .045, Y); }, nasone, bench, bin]
      }[CK] || [bench, bin];
      for (const key in blockR) {
        if (key === LMK) continue;
        const [bi, bj] = key.split(',').map(Number), R = blockR[key];
        const sides = [['z', R.z1 - .055, R.x0, R.x1, 0, isAveJ(bj + 1)], ['-z', R.z0 + .055, R.x0, R.x1, PI, isAveJ(bj)], ['x', R.x1 - .055, R.z0, R.z1, PI / 2, isAveI(bi + 1)], ['-x', R.x0 + .055, R.z0, R.z1, -PI / 2, isAveI(bi)]];
        for (const [f, c, lo, hi, ry, ave] of sides) {
          const len = hi - lo, n = Math.max(1, Math.floor(len / .8));
          for (let k = 0; k < n; k++) {
            if (rng() < .45 && !(ave && k === 0)) continue;
            const u = lo + len * (.15 + .7 * (k + .2 + rng() * .6) / n), x = f === 'z' || f === '-z' ? u : c, z = f === 'z' || f === '-z' ? c : u;
            const F = P(x, z, ry);
            if (ave && k === 0 && rng() < .7) {   /* bus stop shelter on avenues (NYC: subway entrance) */
              if (CK === 'downtown' && rng() < .6) { subway(P(x, z - (f === 'z' ? .03 : 0), ry)); continue; }
              F.box(0, Y + .15, -.005, .32, .008, .075, '#9ab0c0'); F.box(0, Y, -.04, .32, .15, .004, '#2a3a4a'); for (const a of [-1, 1]) F.box(a * .155, Y, -.005, .006, .15, .07, '#5a6068');
              F.box(.162, Y + .02, -.005, .006, .1, .06, '#e8f4ff', { flat: 1 }); bench(P(x, z, ry)); const p = F.wp(.17, Y + .08, 0); glowAt('#cfeaff', .35, .6, p.x, p.y, p.z);
              continue;
            }
            pick(KIT, rng)(F, x, z);
          }
          if (hydC && rng() < .35) hydrant(P(f === 'z' || f === '-z' ? lo + len * .1 : c, f === 'z' || f === '-z' ? c : lo + len * .1, ry), hydC);
        }
        if (CK === 'uptown' || CK === 'bridges' || CK === 'kingpin' || CK === 'oldtown') { /* a few planted trees in pits along the south pavement */
          if (rng() < .4) { const tx = R.x0 + (R.x1 - R.x0) * (.3 + rng() * .4); if (CK === 'kingpin') { pine(tx, R.z1 - .06); } else { tree(tx, R.z1 - .055, .07, .09); box('#4a4a50', tx, .085, R.z1 - .055, .07, .012, .07); } }
        }
        /* traffic lights on the two corners without a street lamp, where an avenue meets the block */
        const corners = [[R.x0 + .06, R.z0 + .06, -1, -1], [R.x1 - .06, R.z1 - .06, 1, 1], [R.x1 - .06, R.z0 + .06, 1, -1], [R.x0 + .06, R.z1 - .06, -1, 1]];
        const tl = (bi + bj) % 2 ? [corners[0], corners[1]] : [corners[2], corners[3]];
        for (const [x, z, sx, sz] of tl) {
          const aveX = sx > 0 ? isAveI(bi + 1) : isAveI(bi), aveZ = sz > 0 ? isAveJ(bj + 1) : isAveJ(bj);
          if (!aveX && !aveZ) { if (rng() < .5) { MG.flat(FLAT, x - sx * .02, .082, z + sz * .03, .05, .03, '#101114'); } continue; }
          const F = P(x, z, 0), ax = aveZ ? 0 : sx * .28, az = aveZ ? sz * .28 : 0;
          F.beam([0, Y, 0], [0, Y + .5, 0], .016, '#2a2c32'); F.beam([0, Y + .48, 0], [ax, Y + .48, az], .012, '#2a2c32');
          F.box(ax * .85, Y + .37, az * .85, .03, .1, .03, '#141416');
          const ph = (bi * 3 + bj) % 3, lc = ['#ff2a20', '#ffb020', '#3dff6a'][ph], ly = Y + .45 - ph * .032;
          glowAt(lc, .3, .95, x + ax * .85 + (aveZ ? 0 : 0), ly, z + az * .85 + .018);
          F.box(sx * .01, Y + .2, sz * .01 + .0, .025, .045, .02, '#141416'); glowAt(CK === 'projects' ? '#3dff6a' : '#ffffff', CK === 'projects' ? .14 : .1, .85, x, Y + .225, z + .015);
          if (CK === 'projects') ampel(P(x - sx * .02, z + sz * .03, 0), (bi + bj) % 2 === 0);
        }
      }
      function pine(x, z) {   /* Rome umbrella pine / cypress */
        const F = P(x, z, 0);
        if (rng() < .5) { F.beam([0, .08, 0], [.03, .42, 0], .02, '#4a3020'); F.sph(.03, .4, 0, .2, '#1e4a22', { ws: 10, hs: 5, sy: .32 }); MINI.tree.push([x, z, .14]); }
        else { F.cyl(0, .08, 0, .012, .012, .05, '#4a3020', 5); F.cone(0, .12, 0, .045, .42, '#183a1e', 7); MINI.tree.push([x, z, .06]); }
      }
      if (CK === 'kingpin') for (const key in blockR) { if (key === LMK || rng() > .25) continue; const R = blockR[key]; pine(R.x0 + .06, R.z0 + (R.z1 - R.z0) * (.3 + rng() * .4)); }

      /* ---------- road furniture: manholes, kerb drains, lane arrows ---------- */
      for (const e of openEdges) {
        if (e.river) continue;
        const o = (rng() - .5) * 1.0;
        if (!e.alley && rng() < .55) { const mx = e.hz ? e.x + o : e.x + (rng() < .5 ? -.2 : .2), mz = e.hz ? e.z + (rng() < .5 ? -.2 : .2) : e.z + o; MG.flat(FLAT, mx, .008, mz, .1, .1, '#14161a'); MG.flat(MARK, mx, .01, mz, .07, .07, '#3a3e46'); }
        const hw = e.ave ? .7 : .38;
        for (const sg of [-1, 1]) if (rng() < .4) { const dx = e.hz ? e.x + (rng() - .5) * 1.2 : e.x + sg * hw, dz = e.hz ? e.z + sg * hw : e.z + (rng() - .5) * 1.2; MG.flat(FLAT, dx, .008, dz, e.hz ? .12 : .04, e.hz ? .04 : .12, '#0c0d10'); }
        if (e.ave) {   /* lane arrows approaching each junction, on the correct side of the road for the city */
          const a0 = e.hz ? gx(e.i) : gz(e.j), a1 = e.hz ? gx(e.i + 1) : gz(e.j + 1), c = e.hz ? gz(e.j) : gx(e.i);
          for (const dir of [1, -1]) {   /* travelling toward +axis (dir 1) ends near a1 */
            const lane = (RHT ? 1 : -1) * (e.hz ? 1 : -1) * dir * .2, at = dir > 0 ? a1 - 1.25 : a0 + 1.25;
            if ((a1 - a0) < 3) continue;
            const ux = e.hz ? dir : 0, uz = e.hz ? 0 : dir, px = e.hz ? at : c + lane, pz = e.hz ? c - lane : at, wx = e.hz ? 0 : .025, wz = e.hz ? .025 : 0;
            MG.quad(MARK, [px - ux * .14 - wx, .013, pz - uz * .14 - wz], [px - ux * .14 + wx, .013, pz - uz * .14 + wz], [px + wx, .013, pz + wz], [px - wx, .013, pz - wz], 0, 1, 0, [0, 0, 1, 1], '#e8e8e0');
            const hx = px + ux * .09, hz2 = pz + uz * .09, bx2 = e.hz ? 0 : .06, bz2 = e.hz ? .06 : 0;
            MG.quad(MARK, [px - bx2, .013, pz - bz2], [px + bx2, .013, pz + bz2], [hx, .013, hz2], [hx, .013, hz2], 0, 1, 0, [0, 0, 1, 1], '#e8e8e0');
          }
        }
      }
      /* ---------- tram / cable-car tracks along the first avenue (Kolkata trams, SF cable cars, Berlin trams) ---------- */
      if (CK === 'docks' || CK === 'bridges' || CK === 'projects') {
        const rails = CK === 'bridges' ? [-.25, -.15, .15, .25] : [-.27, -.17, .17, .27], slot = CK === 'bridges' ? [-.2, .2] : [];
        for (const e of openEdges) {
          if (!e.ave || e.river) continue;
          const a0 = (e.hz ? gx(e.i) : gz(e.j)) + .45, a1 = (e.hz ? gx(e.i + 1) : gz(e.j + 1)) - .45, c = e.hz ? gz(e.j) : gx(e.i);
          for (const r of rails) { if (e.hz) solid(a0, c + r, a1, c + r, .012, '#8a9098'); else solid(c + r, a0, c + r, a1, .012, '#8a9098'); }
          for (const r of slot) { if (e.hz) solid(a0, c + r, a1, c + r, .008, '#08090b'); else solid(c + r, a0, c + r, a1, .008, '#08090b'); }
        }
      }
      /* ---------- overhead wires: Indian cities and Tokyo back streets ---------- */
      if (CK === 'harbor' || CK === 'market' || CK === 'docks' || CK === 'financial') {
        const pw = { harbor: .45, market: .75, docks: .55, financial: .4 }[CK];
        for (const e of openEdges) {
          if (e.river || e.ave || rng() > pw) continue;
          const hw = e.alley ? .32 : .48, n = 1 + Math.floor(rng() * (CK === 'market' ? 4 : 2));
          for (let q = 0; q < n; q++) {
            const o1 = (rng() - .5) * 1.2, o2 = o1 + (rng() - .5) * .5, h1 = .42 + rng() * .18, h2 = .42 + rng() * .18;
            if (e.hz) sag(e.x + o1, h1, e.z - hw, e.x + o2, h2, e.z + hw, .04 + rng() * .06, 5); else sag(e.x - hw, h1, e.z + o1, e.x + hw, h2, e.z + o2, .04 + rng() * .06, 5);
          }
          if (rng() < .5) { const px = e.hz ? e.x + (rng() - .5) : e.x - hw - .02, pz = e.hz ? e.z - hw - .02 : e.z + (rng() - .5); poleB.add(px, .34, pz, 0, .03, .68, .03); box('#2a2a2e', px, .6, pz, .12, .015, .015); if (CK !== 'financial') box('#3a3e48', px, .5, pz + .02, .05, .07, .04); }
        }
      }
      if (wires.length) { const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wires, 3)); city.add(new THREE.LineSegments(wg, new THREE.LineBasicMaterial({ color: '#07070a' }))); }
    }

    /* ---------- skyline ring, searchlights, landmark ---------- */
    const edgeG = new THREE.Mesh(W.planeG, std(TH.env.ground, { roughness: 1 })); edgeG.rotation.x = -Math.PI / 2; edgeG.scale.set(160, 160, 1); edgeG.position.y = -.02; city.add(edgeG);
    const rimList = [];
    for (const [sx, sz] of [[0, -1], [-1, 0], [1, 0], [0, 1]]) {
      if (sx && sx === WS) continue;
      const n = sx ? 16 : 12;
      for (let k = 0; k < n; k++) {
        const along = (k / (n - 1) - .5) * (sx ? NZ * S + 6 : NX * S + 6), x = sx ? sx * (HX + 1.9 + rng() * .5) : along, z = sz ? sz * (HZ + 1.9 + rng() * .5) : along;
        if (RB >= 0 && sx && Math.abs(z - (riverZ0 + riverZ1) / 2) < (riverZ1 - riverZ0) / 2 + .9) continue;
        const south = sz > 0, w = .9 + rng() * .6, d = .9 + rng() * .6;
        if (inZone(x, z, w, d)) continue;
        const h = south ? .25 + rng() * .3 : TH.rim[0] + rng() * (TH.rim[1] - TH.rim[0]);
        const kind = south ? 'mid' : h > 1.1 && rng() < .6 ? 'tower' : 'mid';
        edifice(x, z, w, d, sz < 0 ? 'z' : sx ? (sx < 0 ? 'x' : '-x') : 'z', { y: 0, kind, h });
        if (!south) rimList.push({ x, z, h });
      }
    }
    /* district billboard on the north skyline */
    {
      const L0 = rimList.filter(r => r.z < -HZ).sort((p, q) => Math.abs(p.x - HX * .45) - Math.abs(q.x - HX * .45))[0];
      if (L0) {
        const bm = new THREE.MeshBasicMaterial({ map: textTex(String((L.theme ? L.name : TH.city) || L.name || 'Endless').toUpperCase(), TH.bill), transparent: true });
        const bb = new THREE.Mesh(W.planeG, bm); bb.scale.set(2.2, .55, 1); bb.position.set(L0.x, L0.h + .45, L0.z + .2); city.add(bb);
        box('#2b2f3a', L0.x - .7, L0.h + .1, L0.z + .15, .04, .3, .04); box('#2b2f3a', L0.x + .7, L0.h + .1, L0.z + .15, .04, .3, .04);
        const bg = dynGlow(TH.bill, 2.6, .18, L0.x, L0.h + .45, L0.z + .3), ph = rng() * 9;
        ticks.push((dt, t) => { const f = Math.sin(t * 17 + ph) > .97 ? .55 : 1; bm.opacity = f; bg.material.opacity = .18 * f; });
      }
    }
    for (let k = 0; k < (TH.search || 0); k++) {
      const x = (k / Math.max(1, TH.search - 1) - .5) * (NX * S + 2) * (TH.search > 1 ? 1 : 0), z = -HZ - 2.8 - (k % 2) * .8;
      if (inZone(x, z, .4, .4)) continue;
      const pivot = new THREE.Group(); pivot.position.set(x, .9, z); city.add(pivot);
      const tilt = new THREE.Group(); pivot.add(tilt);
      const col = TH.searchCol ? TH.searchCol[k % TH.searchCol.length] : '#dce8ff';
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(.06, 1.1, 18, 18, 1, true).translate(0, 9, 0), new THREE.MeshBasicMaterial({ map: beamTex, color: col, transparent: true, opacity: .11, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
      tilt.add(beam); glowAt(col, 1.2, .7, x, .95, z);
      const ph = k * 1.9 + rng();
      ticks.push((dt, t) => { pivot.rotation.y = Math.sin(t * .35 + ph) * .9; tilt.rotation.x = -.42 - .12 * Math.sin(t * .27 + ph * 2); });
    }

    MG.done(city, shadows);
    treeB.done(city, shadows); trunkB.done(city); parkedB.done(city, shadows); cabB.done(city); contB.done(city, shadows); coneB.done(city); crossB.done(city);
    poleB.done(city); acB.done(city, shadows); tankB.done(city, shadows); tankTopB.done(city); prismB.done(city, shadows); padB.done(city);
    const pb = poolB.done(city), sb = streakB.done(city); if (pb) pb.renderOrder = 1; if (sb) sb.renderOrder = 1;
    GP.done(city); const blinkPts = BP.done(city);
    let time = 0;
    city.userData.env = TH.env; city.userData.theme = TH;
    city.userData.tick = function (dt) {
      time += dt;
      if (blinkPts) blinkPts.material.uniforms.op.value = Math.sin(time * 5) > 0 ? 1 : .2;
      for (const f of ticks) f(dt, time);
    };
    scene.add(city);
    return city;
  };
  const PITCH = [new THREE.MeshStandardMaterial({ color: '#6a3226', roughness: .85 }), new THREE.MeshStandardMaterial({ color: '#3a4250', roughness: .8 }), new THREE.MeshStandardMaterial({ color: '#5a2a30', roughness: .85 })];
})(window.HT);

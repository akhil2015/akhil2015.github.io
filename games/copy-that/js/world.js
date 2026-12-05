/* Heat Trail — world: procedural textures, materials, buildings, props, rain, city maps */
(function (HT) {
  const W = HT.world = {};
  const rand = HT.rand;

  function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t; }

  W.glowTex = canvasTex(64, 64, (g) => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.3, 'rgba(255,255,255,.4)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
  W.poolTex = canvasTex(64, 64, (g) => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,.9)'); r.addColorStop(.5, 'rgba(255,255,255,.35)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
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
  const beamTex = canvasTex(8, 64, (g, w, h) => { const r = g.createLinearGradient(0, h, 0, 0); r.addColorStop(0, 'rgba(255,255,255,.9)'); r.addColorStop(.6, 'rgba(255,255,255,.25)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, w, h); });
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
    kingpin: { env: { bg: '#0c0608', hemi: '#c07070', hi: .32, moon: '#ffb0a0', mi: .42, ground: '#100a0a' }, lamp: '#ffd070', pool: '#ffb040', sides: ['gold', 'glass'], h: [.5, 1.3], split: .5, park: .08, parkType: 'plaza', signs: .35, rim: [1.5, 4], antenna: 1, search: 4, searchCol: ['#ff3030', '#ffd070'], landmark: 1, river: 4, boats: 2, closed: 'building', puddle: ['#ff3d3d', '#ffd070'], steam: 3, cross: 1, accent: '#e0b040', bill: '#e0b040' }
  };
  W.THEME_KEYS = Object.keys(W.THEMES);

  W.buildCity = function (scene, L, seed, shadows) {
    M.NX = L.nx; M.NZ = L.nz; M.OX = -M.NX * S / 2; M.OZ = -M.NZ * S / 2; M.closed = new Set();
    { const sr = HT.mulberry((seed ^ 0x9e3779b9) >>> 0); M.xs = W.spacing(M.NX, sr, 1.85); M.zs = W.spacing(M.NZ, sr, 1.85); }
    const rng = HT.mulberry(seed), gx = W.gx, gz = W.gz, NX = M.NX, NZ = M.NZ;
    const TH = W.THEMES[L.theme] || W.THEMES[pick(W.THEME_KEYS, HT.mulberry((seed ^ 0x5bd1e995) >>> 0))];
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
    const city = new THREE.Group(), ticks = [], blinks = [];
    const HX = NX * S / 2, HZ = NZ * S / 2;
    const lampMats = { head: new THREE.SpriteMaterial({ map: W.glowTex, color: TH.lamp, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: .8 }), pool: new THREE.MeshBasicMaterial({ map: W.poolTex, color: TH.pool, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: .42 }) };
    const sideList = [].concat(...TH.sides.map(n => n === 'default' ? W.sideMats : styleMats(n)));
    const std = (c, o) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: .8 }, o || {}));
    const addBox = (mat, x, y, z, sx, sy, sz, ry) => { const b = new THREE.Mesh(W.boxG, mat); b.scale.set(sx, sy, sz); b.position.set(x, y, z); if (ry) b.rotation.y = ry; city.add(b); return b; };
    const add = o => { city.add(o); return o; };
    const glowAt = (col, s, op, x, y, z) => { const g = W.glow(col, s, op); g.position.set(x, y, z); city.add(g); return g; };
    const poolAt = (col, s, op, x, z, sz) => { const p = W.pool(col, s, op); p.position.set(x, .02, z); if (sz) p.scale.y = sz; city.add(p); return p; };

    const roadMat = new THREE.MeshStandardMaterial({ map: W.asphaltTex.clone(), color: TH.road || '#ffffff', roughness: .55, metalness: .15 });
    roadMat.map.needsUpdate = true; roadMat.map.repeat.set(NX * 1.5, NZ * 1.5);
    const road = new THREE.Mesh(W.planeG, roadMat); road.rotation.x = -Math.PI / 2; road.scale.set(NX * S + 3, NZ * S + 3, 1); road.receiveShadow = !!shadows; city.add(road);

    const treeB = new Batch(W.coneG, std('#ffffff', { roughness: .9 })), trunkB = new Batch(W.cylG, W.trunkMat);
    const tree = (x, z, s, y0) => { y0 = y0 || .1; treeB.add(x, y0 + s * 1.3 + .1, z, 0, s * 1.6, s * 2.6, s * 1.6, pick(GREENS, rng)); trunkB.add(x, y0 + .07, z, 0, .05, .14, .05); };
    const contMat = new THREE.MeshStandardMaterial({ map: ribTex, color: '#ffffff', roughness: .7, metalness: .3 }), contB = new Batch(W.boxG, contMat);
    const container = (x, y, z, along, len, col) => contB.add(x, y + .13, z, along ? 0 : Math.PI / 2, len, .26, .3, col);
    const stripeMat = new THREE.MeshStandardMaterial({ map: stripeTex, emissiveMap: stripeTex, emissive: '#ffffff', emissiveIntensity: .35, roughness: .6 });
    const coneMat = std('#ff6a10', { emissive: '#ff5a00', emissiveIntensity: .35 }), coneB = new Batch(W.coneG, coneMat);
    const amber = (x, y, z) => { const g = glowAt('#ffae2a', .38, .9, x, y, z); blinks.push(g); };

    const fw = S - .8;
    /* ---------- street hierarchy (visual only: cars still drive the grid) ----------
       avenues: one N-S and one E-W line drawn wider, tree-lined, with crossings;
       alleys: some side streets drawn narrower; merged: closed streets in 'building'
       districts are built over, so neighbouring blocks fuse into superblocks. */
    const MERGE = TH.closed === 'building';
    const lineCut = (v, k) => { let n = 0; if (v) { for (let j = 0; j < NZ; j++) if (M.closed.has('v' + k + ',' + j)) n++; } else { for (let i = 0; i < NX; i++) if (M.closed.has('h' + i + ',' + k)) n++; } return n; };
    const bestLine = (v, lo, hi, avoid) => { let best = -1, bs = 1e9; for (let k = lo; k <= hi; k++) { if (avoid(k)) continue; const sc = lineCut(v, k) * 10 + rng(); if (sc < bs) { bs = sc; best = k; } } return best; };
    const AVI = NX >= 3 ? bestLine(true, 1, NX - 1, k => false) : -1;
    const AVJ = NZ >= 4 ? bestLine(false, 2, NZ - 2, k => RB >= 0 && (k === RB || k === RB + 1)) : -1;
    const isAve = e => (e[0] === 'v' && +e.slice(1).split(',')[0] === AVI) || (e[0] === 'h' && +e.split(',')[1] === AVJ);
    const alley = new Set();
    for (let i = 0; i < NX; i++) for (let j = 1; j < NZ; j++) { const e = 'h' + i + ',' + j; if (!M.closed.has(e) && !isAve(e) && j !== RB && j !== RB + 1 && rng() < .22) alley.add(e); }
    for (let i = 1; i < NX; i++) for (let j = 0; j < NZ; j++) { const e = 'v' + i + ',' + j; if (!M.closed.has(e) && !isAve(e) && j !== RB && rng() < .22) alley.add(e); }
    const merged = e => MERGE && M.closed.has(e) && !inRiver(e);
    /* how far a block reaches past its normal edge toward street e */
    const ext = e => isAve(e) ? -.17 : alley.has(e) ? .1 : 0;
    W.map.avenues = { i: AVI, j: AVJ }; // for anyone curious (minimap, debug)

    const parkLot = new THREE.MeshStandardMaterial({ color: '#1b1d22', roughness: .9 });
    const lotLineM = new THREE.LineBasicMaterial({ color: '#d8d8d0', transparent: true, opacity: .35 });
    const parkedB = new Batch(W.boxG, std('#ffffff', { roughness: .4, metalness: .4 })), cabB = new Batch(W.boxG, std('#0c1018', { roughness: .2, metalness: .6, emissive: '#1a2a44', emissiveIntensity: .25 }));
    const CARCOL = ['#c0392b', '#d8d8d8', '#2e86c1', '#1b1b1f', '#d4ac0d', '#5d6d7e', '#7d3c98', '#e8e8e0'];
    function parking(x, z, w, d) {
      addBox(parkLot, x, .085, z, w, .01, d);
      const along = w >= d, n = Math.max(2, Math.floor((along ? w : d) / .24)), pts = [];
      for (let k = 0; k <= n; k++) {
        const u = -.5 + k / n;
        if (along) pts.push(new THREE.Vector3(x + u * w * .9, .092, z - d * .45), new THREE.Vector3(x + u * w * .9, .092, z - d * .08), new THREE.Vector3(x + u * w * .9, .092, z + d * .08), new THREE.Vector3(x + u * w * .9, .092, z + d * .45));
        else pts.push(new THREE.Vector3(x - w * .45, .092, z + u * d * .9), new THREE.Vector3(x - w * .08, .092, z + u * d * .9), new THREE.Vector3(x + w * .08, .092, z + u * d * .9), new THREE.Vector3(x + w * .45, .092, z + u * d * .9));
      }
      city.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), lotLineM));
      for (let k = 0; k < n; k++) for (const side of [-1, 1]) {
        if (rng() < .38) continue;
        const u = -.5 + (k + .5) / n, cx2 = along ? x + u * w * .9 : x + side * w * .27, cz2 = along ? z + side * d * .27 : z + u * d * .9;
        parkedB.add(cx2, .14, cz2, along ? 0 : Math.PI / 2, .14, .07, .26, pick(CARCOL, rng));
        cabB.add(cx2, .19, cz2, along ? 0 : Math.PI / 2, .12, .045, .13);
      }
      if (rng() < .6) glowAt(TH.lamp, .6, .45, x + (rng() - .5) * w * .6, .5, z + (rng() - .5) * d * .6);
    }
    const faceOf = (dx, dz) => Math.abs(dz) >= Math.abs(dx) ? (dz >= 0 ? 'z' : '-z') : (dx > 0 ? 'x' : '-x');
    function bld(x, z, w, d, h, bx, bz, extra) {
      if (w < .18 || d < .18) return;
      const roof = TH.roofs && rng() < TH.roofs;
      W.building(city, x, z, w, d, h, rng, Object.assign({ y: .08, shadow: shadows, mat: pick(sideList, rng), bare: roof, signs: TH.signs, face: faceOf(x - bx, z - bz), signScale: .6, signY: .2, tall: TH.h[1] * .97 }, extra || {}));
      const top = .08 + h;
      if (roof) { const pr = new THREE.Mesh(W.prismG, pick(PITCH, rng)); pr.scale.set(w + .06, Math.min(.32, Math.min(w, d) * .45), d + .06); pr.position.set(x, top, z); if (w < d) pr.rotation.y = Math.PI / 2; pr.castShadow = !!shadows; city.add(pr); }
      else if (TH.gardens && rng() < TH.gardens) {
        if (rng() < .3) { addBox(new THREE.MeshStandardMaterial({ color: '#0a3a50', emissive: '#30c8ff', emissiveIntensity: .6, roughness: .1 }), x, top + .01, z, w * .55, .02, d * .4); glowAt('#5fd8ff', Math.min(w, d) * 1.2, .35, x, top + .06, z); }
        else { addBox(W.parkMat, x, top + .015, z, w * .8, .03, d * .8); tree(x - w * .2, z - d * .15, .12, top); tree(x + w * .22, z + d * .1, .1, top); }
      }
    }
    const hgt = () => TH.h[0] + rng() * (TH.h[1] - TH.h[0]) + (rng() < .06 ? .3 : 0);
    /* lay buildings out over a rectangle in one of several plans */
    function layout(cx, cz, W0, D0, bx, bz) {
      const g = .1, r = rng(), long = W0 >= D0;
      const pFour = .14 + TH.split * .32, pTwo = pFour + .22, pOne = pTwo + .14 + (1 - TH.split) * .1, pL = pOne + .12, pCourt = pL + (W0 > 1.35 && D0 > 1.35 ? .08 : 0);
      if (r < pFour) {   /* four lots around an off-centre split */
        const sx = (rng() - .5) * .35 * W0, sz = (rng() - .5) * .35 * D0;
        const xs = [[cx - W0 / 2, cx + sx - g / 2], [cx + sx + g / 2, cx + W0 / 2]], zs = [[cz - D0 / 2, cz + sz - g / 2], [cz + sz + g / 2, cz + D0 / 2]];
        for (const [x0, x1] of xs) for (const [z0, z1] of zs) {
          if (rng() < .12) { tree((x0 + x1) / 2, (z0 + z1) / 2, .2, .08); continue; }
          bld((x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0, hgt(), bx, bz);
        }
      } else if (r < pTwo) {   /* two slabs split along the long side */
        const t = .38 + rng() * .24;
        if (long) { const xm = cx - W0 / 2 + W0 * t; bld((cx - W0 / 2 + xm - g / 2) / 2, cz, xm - g / 2 - (cx - W0 / 2), D0, hgt(), bx, bz); bld((xm + g / 2 + cx + W0 / 2) / 2, cz, cx + W0 / 2 - xm - g / 2, D0, hgt(), bx, bz); }
        else { const zm = cz - D0 / 2 + D0 * t; bld(cx, (cz - D0 / 2 + zm - g / 2) / 2, W0, zm - g / 2 - (cz - D0 / 2), hgt(), bx, bz); bld(cx, (zm + g / 2 + cz + D0 / 2) / 2, W0, cz + D0 / 2 - zm - g / 2, hgt(), bx, bz); }
      } else if (r < pOne) {   /* one big footprint, often a tower on a podium */
        const h = hgt();
        if (rng() < .55) { bld(cx, cz, W0, D0, .18 + rng() * .1, bx, bz, { signs: TH.signs * .5 }); W.building(city, cx + (rng() - .5) * W0 * .2, cz + (rng() - .5) * D0 * .2, W0 * .55, D0 * .55, h * 1.25, rng, { y: .36, shadow: shadows, mat: pick(sideList, rng), tall: TH.h[1] * .97 }); }
        else bld(cx, cz, W0, D0, h * .85, bx, bz);
      } else if (r < pL) {   /* L-shape: a long wing plus a short tall wing */
        const sx = rng() < .5 ? -1 : 1, sz = rng() < .5 ? -1 : 1, a = .42 + rng() * .1;
        bld(cx, cz + sz * D0 * (1 - a) / 2, W0, D0 * a, hgt(), bx, bz);
        const w2 = W0 * (.38 + rng() * .12); bld(cx + sx * (W0 - w2) / 2, cz - sz * D0 * a / 2, w2, D0 * (1 - a) - g, hgt() * 1.15, bx, bz);
        tree(cx - sx * W0 * .22, cz - sz * D0 * .25, .16, .08);
      } else if (r < pCourt) {   /* courtyard: four wings around a garden */
        const t = .34, h = hgt() * .8;
        bld(cx, cz - D0 / 2 + t / 2, W0, t, h, bx, bz); bld(cx, cz + D0 / 2 - t / 2, W0, t, h, bx, bz);
        bld(cx - W0 / 2 + t / 2, cz, t, D0 - 2 * t - .04, h, bx, bz); bld(cx + W0 / 2 - t / 2, cz, t, D0 - 2 * t - .04, h, bx, bz);
        addBox(W.parkMat, cx, .09, cz, W0 - 2 * t - .04, .02, D0 - 2 * t - .04); tree(cx, cz, .14, .1);
      } else {   /* surface parking beside a building */
        const t = .45 + rng() * .15;
        if (long) { const xm = cx - W0 / 2 + W0 * t; parking((cx - W0 / 2 + xm) / 2, cz, xm - (cx - W0 / 2) - .04, D0); bld((xm + g / 2 + cx + W0 / 2) / 2, cz, cx + W0 / 2 - xm - g / 2, D0, hgt(), bx, bz); }
        else { const zm = cz - D0 / 2 + D0 * t; parking(cx, (cz - D0 / 2 + zm) / 2, W0, zm - (cz - D0 / 2) - .04); bld(cx, (zm + g / 2 + cz + D0 / 2) / 2, W0, cz + D0 / 2 - zm - g / 2, hgt(), bx, bz); }
      }
    }

    /* blocks */
    const blockR = {};
    for (let i = 0; i < NX; i++) for (let j = 0; j < NZ; j++) {
      if (j === RB) continue;
      const x0 = gx(i) + .4 - ext('v' + i + ',' + j), x1 = gx(i + 1) - .4 + ext('v' + (i + 1) + ',' + j);
      const z0 = gz(j) + .4 - ext('h' + i + ',' + j), z1 = gz(j + 1) - .4 + ext('h' + i + ',' + (j + 1));
      const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, bw = x1 - x0, bd = z1 - z0;
      blockR[i + ',' + j] = { x0, x1, z0, z1 };
      addBox(W.curbMat, cx, .035, cz, bw + .06, .07, bd + .06);
      const wk = addBox(W.walkMat, cx, .04, cz, bw - .04, .08, bd - .04); wk.receiveShadow = !!shadows;
      const r = rng();
      if (r < TH.park) {
        const pt = TH.parkType || 'trees';
        if (pt === 'plaza') {
          addBox(std('#2c3038'), cx, .05, cz, bw - .2, .1, bd - .2);
          addBox(std('#3a404c'), cx, .12, cz, .7, .06, .7);
          const wat = addBox(new THREE.MeshStandardMaterial({ color: '#103850', emissive: '#3fb8ff', emissiveIntensity: .55, roughness: .1 }), cx, .14, cz, .58, .03, .58);
          const fg = glowAt('#7fe0ff', 1.1, .45, cx, .3, cz), sp = glowAt('#e0f6ff', .35, .8, cx, .32, cz);
          ticks.push((dt, t) => { fg.material.opacity = .38 + .1 * Math.sin(t * 3); sp.position.y = .3 + .04 * Math.sin(t * 7); wat.material.emissiveIntensity = .5 + .1 * Math.sin(t * 2); });
          for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) tree(cx + a * (bw / 2 - .25), cz + b * (bd / 2 - .25), .2, .1);
        } else if (pt === 'court') {
          addBox(std('#22364a'), cx, .05, cz, bw - .2, .1, bd - .2);
          const ln = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry(.95, 1.25).rotateX(-Math.PI / 2)), new THREE.LineBasicMaterial({ color: '#e8e8e0', transparent: true, opacity: .55 }));
          ln.position.set(cx, .105, cz); city.add(ln);
          for (const s of [-1, 1]) { addBox(W.poleMat, cx, .22, cz + s * .66, .03, .24, .03); addBox(std('#e0e0e0'), cx, .34, cz + s * .62, .16, .1, .02); }
          W.lamp(city, cx + bw / 2 - .18, cz, .7, -1, 0, 1.4, lampMats);
        } else {
          addBox(W.parkMat, cx, .05, cz, bw - .2, .1, bd - .2);
          if (pt === 'garden') addBox(std('#3a3a34'), cx, .102, cz, .14, .005, bd - .3);
          const n = pt === 'garden' ? 7 : 5;
          for (let k = 0; k < n; k++) tree(cx + (rng() - .5) * (bw - .5), cz + (rng() - .5) * (bd - .5), .2 + rng() * .12);
          if (rng() < .5) glowAt(TH.lamp, .5, .5, cx + (rng() - .5) * .8, .25, cz + (rng() - .5) * .8);
        }
        continue;
      }
      if (TH.yards && r < TH.park + TH.yards) {   /* container yard */
        addBox(std('#25282b'), cx, .085, cz, bw - .12, .01, bd - .12);
        for (const zz of [-.48, 0, .48]) for (const xx of [-.38, .38]) {
          const n = 1 + Math.floor(rng() * 3); for (let k = 0; k < n; k++) container(cx + xx * bw / fw, .09 + k * .26, cz + zz * bd / fw, true, .7, pick(BOX_COLS, rng));
        }
        glowAt(TH.lamp, .7, .6, cx + bw / 2 - .1, .95, cz - bd / 2 + .1); addBox(W.poleMat, cx + bw / 2 - .1, .47, cz - bd / 2 + .1, .03, .94, .03);
        continue;
      }
      layout(cx, cz, bw - .22, bd - .22, cx, cz);
    }

    /* superblocks: build over closed streets between two blocks */
    if (MERGE) for (const e of M.closed) {
      if (inRiver(e)) continue;
      const [a, b] = e.slice(1).split(',').map(Number), hz = e[0] === 'h';
      // h a,b runs along x between blocks (a,b-1) and (a,b); v a,b runs along z between (a-1,b) and (a,b)
      const A = hz ? blockR[a + ',' + (b - 1)] : blockR[(a - 1) + ',' + b], B = hz ? blockR[a + ',' + b] : blockR[a + ',' + b];
      if (!A || !B) continue;
      const x0 = hz ? Math.max(A.x0, B.x0) : A.x1 - .08, x1 = hz ? Math.min(A.x1, B.x1) : B.x0 + .08;
      const z0 = hz ? A.z1 - .08 : Math.max(A.z0, B.z0), z1 = hz ? B.z0 + .08 : Math.min(A.z1, B.z1);
      const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, w = x1 - x0, d = z1 - z0;
      addBox(W.curbMat, cx, .035, cz, w + (hz ? .06 : 0), .07, d + (hz ? 0 : .06));
      addBox(W.walkMat, cx, .04, cz, w - (hz ? .04 : -.02), .08, d - (hz ? -.02 : .04));
      const r = rng(), iw = hz ? w - .22 : w, id = hz ? d : d - .22;
      if (r < .55) bld(cx, cz, iw, id, hgt(), cx, cz);                     // a building bridging both blocks
      else if (r < .75) { addBox(W.parkMat, cx, .05, cz, iw, .1, id); for (let k = 0; k < 3; k++) tree(cx + (hz ? (k - 1) * iw * .32 : 0), cz + (hz ? 0 : (k - 1) * id * .32), .17, .1); }
      else parking(cx, cz, iw, id);
    }

    /* closed streets: themed blockers */
    for (const e of M.closed) {
      const [a, b] = e.slice(1).split(',').map(Number), hz = e[0] === 'h';
      const SL = hz ? gx(a + 1) - gx(a) : gz(b + 1) - gz(b), cx = hz ? (gx(a) + gx(a + 1)) / 2 : gx(a), cz = hz ? gz(b) : (gz(b) + gz(b + 1)) / 2;
      const along = (d, k) => hz ? [cx + d, cz + (k || 0)] : [cx + (k || 0), cz + d];
      if (inRiver(e)) {   /* bridge out: stubs + barriers on both banks */
        for (const s of [-1, 1]) {
          const [x, z] = along(s * (SL / 2 - .55)); addBox(std('#2a2e38'), x, .006, z, .8, .012, .3);
          const [bx, bz] = along(s * (SL / 2 - .42)); addBox(stripeMat, bx, .1, bz, .72, .12, .05); amber(bx - .3, .2, bz); amber(bx + .3, .2, bz);
        }
        continue;
      }
      const type = TH.closed;
      if (MERGE) continue;   /* built over: see superblocks above */
      if (type === 'roadworks') {
        addBox(std('#2f2923'), cx, .03, cz, hz ? SL - .8 : .78, .06, hz ? .78 : SL - .8);
        for (const s of [-1, 1]) {
          const [x, z] = along(s * .74);
          addBox(stripeMat, x, .12, z, hz ? .06 : .74, .1, hz ? .74 : .06);
          for (const k of [-.3, .3]) { const [lx, lz] = along(s * .74, k); addBox(W.poleMat, lx, .04, lz, .03, .08, .03); }
          const [ax1, az1] = along(s * .74, -.34), [ax2, az2] = along(s * .74, .34); amber(ax1, .2, az1); amber(ax2, .2, az2);
        }
        const [px, pz] = along((rng() - .5) * .3); addBox(std('#07070a'), px, .061, pz, hz ? .5 : .42, .004, hz ? .42 : .5);
        const [dx, dz] = along(.35, .18); const pile = new THREE.Mesh(W.coneG, std('#4a3a2a')); pile.scale.set(.32, .14, .32); pile.position.set(dx, .13, dz); city.add(pile);
        for (let k = 0; k < 4; k++) { const [x, z] = along((rng() - .5) * 1.1, (rng() - .5) * .55); coneB.add(x, .12, z, 0, .09, .12, .09); }
      } else if (type === 'fence') {
        addBox(W.walkMat, cx, .04, cz, hz ? SL - .8 : 1.1, .08, hz ? 1.1 : SL - .8);
        const fm = new THREE.MeshStandardMaterial({ map: fenceTex, transparent: true, alphaTest: .3, side: THREE.DoubleSide, roughness: .6, metalness: .5 });
        for (const s of [-1, 1]) {
          const [x, z] = along(s * .66), f = new THREE.Mesh(W.planeG, fm); f.scale.set(.86, .32, 1); f.position.set(x, .24, z); if (hz) f.rotation.y = Math.PI / 2; city.add(f);
          addBox(W.poleMat, x, .4, z, hz ? .02 : .86, .02, hz ? .86 : .02);
          { const [jx, jz] = along(s * .5); addBox(std('#6a6e74'), jx, .14, jz, hz ? .14 : .8, .12, hz ? .8 : .14); }
        }
        { const [qx, qz] = along(-.1, .2); addBox(std('#1f3a2c', { metalness: .3 }), qx, .18, qz, hz ? .42 : .26, .2, hz ? .26 : .42); }
        if (rng() < .6) fireBarrel(...along(.2, -.22));
      } else if (type === 'stalls') {
        addBox(std('#3a2228'), cx, .04, cz, hz ? SL - .8 : 1.1, .08, hz ? 1.1 : SL - .8);
        for (const k of [-.5, 0, .5]) {
          const [x, z] = along(k), col = pick(['#ff3d6b', '#ffcf3d', '#3dd0ff', '#7dff6a', '#ff8a3d'], rng);
          addBox(std('#5a3a2a'), x, .15, z, hz ? .38 : .3, .14, hz ? .3 : .38);
          const aw = addBox(std(col, { emissive: col, emissiveIntensity: .35 }), x, .36, z, hz ? .44 : .38, .025, hz ? .38 : .44);
          if (hz) aw.rotation.x = .22; else aw.rotation.z = .22;
          { const [ox, oz] = along(k - .19, .17); addBox(W.poleMat, ox, .23, oz, .03, .3, .03); }
          glowAt(col, .45, .7, x, .46, z);
        }
        poolAt('#ff9a5a', 1.6, .3, cx, cz);
      } else if (type === 'containers') {
        addBox(std('#2a2d30'), cx, .04, cz, hz ? SL - .8 : 1.1, .08, hz ? 1.1 : SL - .8);
        for (const k of [-.38, .38]) { const [x, z] = along(k), n = 1 + Math.floor(rng() * 2); for (let q = 0; q < n; q++) container(x, .08 + q * .26, z, hz, .72, pick(BOX_COLS, rng)); }
      } else {
        addBox(W.walkMat, cx, .04, cz, hz ? SL - .8 : 1.1, .08, hz ? 1.1 : SL - .8);
        const roof = TH.roofs && rng() < TH.roofs, h = .35 + rng() * .75, w = hz ? SL - 1 : .95, d = hz ? .95 : SL - 1;
        W.building(city, cx, cz, w, d, h, rng, { y: .08, shadow: shadows, mat: pick(sideList, rng), bare: roof, signs: TH.signs * .7, face: 'z', signScale: .55, signY: .2 });
        if (roof) { const pr = new THREE.Mesh(W.prismG, pick(PITCH, rng)); pr.scale.set(w + .06, .3, d + .06); pr.position.set(cx, .08 + h, cz); if (!hz) pr.rotation.y = Math.PI / 2; city.add(pr); }
      }
    }
    function fireBarrel(x, z) {
      addBox(std('#3a2a22', { metalness: .4 }), x, .15, z, .1, .14, .1).geometry = W.cylG;
      const g = glowAt('#ff7a20', .55, .8, x, .28, z), p = poolAt('#ff6a10', 1.3, .4, x, z), ph = rng() * 10;
      ticks.push((dt, t) => { const f = .75 + .25 * Math.sin(t * 13 + ph) * Math.sin(t * 7.3 + ph * 2); g.material.opacity = f; p.material.opacity = .3 * f + .1; });
    }

    /* road markings */
    const dash = [], aveL = [];
    for (let i = 0; i <= NX; i++) for (let j = 0; j <= NZ; j++) {
      const eh = 'h' + i + ',' + j, ev = 'v' + i + ',' + j;
      if (i < NX && !M.closed.has(eh) && !alley.has(eh)) (isAve(eh) ? aveL : dash).push(...(isAve(eh) ? [gx(i) + .45, .015, gz(j) - .035, gx(i + 1) - .45, .015, gz(j) - .035, gx(i) + .45, .015, gz(j) + .035, gx(i + 1) - .45, .015, gz(j) + .035] : [gx(i) + .55, .015, gz(j), gx(i + 1) - .55, .015, gz(j)]));
      if (j < NZ && !M.closed.has(ev) && !alley.has(ev)) (isAve(ev) ? aveL : dash).push(...(isAve(ev) ? [gx(i) - .035, .015, gz(j) + .45, gx(i) - .035, .015, gz(j + 1) - .45, gx(i) + .035, .015, gz(j) + .45, gx(i) + .035, .015, gz(j + 1) - .45] : [gx(i), .015, gz(j) + .55, gx(i), .015, gz(j + 1) - .55]));
    }
    { const ag = new THREE.BufferGeometry(); ag.setAttribute('position', new THREE.Float32BufferAttribute(aveL, 3)); city.add(new THREE.LineSegments(ag, new THREE.LineBasicMaterial({ color: '#f0c050', transparent: true, opacity: .42 }))); }
    const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.Float32BufferAttribute(dash, 3));
    const dl = new THREE.LineSegments(dg, new THREE.LineDashedMaterial({ color: '#f0d890', dashSize: .18, gapSize: .42, transparent: true, opacity: .3 })); dl.computeLineDistances(); city.add(dl);
    const crossB = new Batch(W.flatG, new THREE.MeshBasicMaterial({ map: W.crossTex, transparent: true, opacity: .5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }));
    const puddleB = new Batch(W.flatG, new THREE.MeshBasicMaterial({ map: W.poolTex, color: '#ffffff', transparent: true, opacity: .22, blending: THREE.AdditiveBlending, depthWrite: false }));
    const openEdges = [];
    for (let i = 0; i <= NX; i++) for (let j = 0; j <= NZ; j++) for (const d of DIRS) {
      if (!W.valid(i, j, d)) continue;
      if (TH.cross && (i === AVI || j === AVJ) && rng() < Math.min(1, TH.cross + .3) && !(RB >= 0 && d.z && (d.z > 0 ? j === RB : j === RB + 1))) crossB.add(gx(i) + d.x * (i === AVI && d.x || j === AVJ && d.z ? .55 : .66), .012, gz(j) + d.z * (i === AVI && d.x || j === AVJ && d.z ? .55 : .66), d.x ? Math.PI / 2 : 0, .72, 1, .2);
      if (d.x > 0 || d.z > 0) openEdges.push({ x: (gx(i) + gx(i + d.x)) / 2, z: (gz(j) + gz(j + d.z)) / 2, hz: !!d.x, river: RB >= 0 && d.z > 0 && j === RB });
    }
    for (const e of openEdges) {
      if (e.river || rng() > .4) continue;
      const o = (rng() - .5) * 1.2, c = new THREE.Color(pick(TH.puddle, rng)).multiplyScalar(.6 + rng() * .5);
      puddleB.add(e.x + (e.hz ? o : (rng() - .5) * .3), .014, e.z + (e.hz ? (rng() - .5) * .3 : o), 0, .3 + rng() * .35, 1, .7 + rng() * .7, '#' + c.getHexString());
    }
    /* steam vents */
    const steamable = openEdges.filter(e => !e.river);
    for (let k = 0; k < (TH.steam || 0) && steamable.length; k++) {
      const e = steamable.splice(Math.floor(rng() * steamable.length), 1)[0], x = e.x + (e.hz ? .5 : .15), z = e.z + (e.hz ? .15 : .5);
      const mh = new THREE.Mesh(W.cylG, std('#15171c', { metalness: .6 })); mh.scale.set(.2, .01, .2); mh.position.set(x, .006, z); city.add(mh);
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
        const off = (rng() - .5) * .8, ax = e.hz ? e.x + off : e.x - .48, az = e.hz ? e.z - .48 : e.z + off, bx = e.hz ? e.x + off : e.x + .48, bz = e.hz ? e.z + .48 : e.z + off;
        let px = ax, pz = az, py = .62;
        for (let q = 0; q <= 8; q++) {
          const u = q / 8, x = ax + (bx - ax) * u, z = az + (bz - az) * u, y = .62 - .14 * (1 - (2 * u - 1) * (2 * u - 1));
          if (q) wire.push(px, py, pz, x, y, z); px = x; py = y; pz = z;
          if (q && q < 8) { pos.push(x, y - .02, z); c.set(pick(pal, rng)); col.push(c.r, c.g, c.b); }
        }
        addBox(W.poleMat, ax, .31, az, .025, .62, .025); addBox(W.poleMat, bx, .31, bz, .025, .62, .025);
      }
      const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); pg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      const pts = new THREE.Points(pg, new THREE.PointsMaterial({ size: .26, map: W.glowTex, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); city.add(pts);
      const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wire, 3)); city.add(new THREE.LineSegments(wg, new THREE.LineBasicMaterial({ color: '#1a1418' })));
      ticks.push((dt, t) => { pts.material.opacity = .85 + .15 * Math.sin(t * 2.3); });
    }
    /* street lamps */
    for (let i = 0; i < NX; i++) for (let j = 0; j < NZ; j++) {
      const R = blockR[i + ',' + j]; if (!R || (i + j) % 2) continue;
      W.lamp(city, R.x0 + .07, R.z0 + .07, .55, -.7, -.7, 1.7, lampMats);
    }
    /* boulevard trim: trees and lamps lining the avenues */
    for (const key in blockR) {
      const [i, j] = key.split(',').map(Number), R = blockR[key];
      const sides = [];
      if (i === AVI) sides.push(['x', R.x0 + .1, R.z0, R.z1]); if (i + 1 === AVI) sides.push(['x', R.x1 - .1, R.z0, R.z1]);
      if (j === AVJ) sides.push(['z', R.z0 + .1, R.x0, R.x1]); if (j + 1 === AVJ) sides.push(['z', R.z1 - .1, R.x0, R.x1]);
      for (const [ax, c, lo, hi] of sides) {
        const n = Math.max(2, Math.round((hi - lo) / .5));
        for (let k = 0; k < n; k++) { const u = lo + .22 + (hi - lo - .44) * (k / (n - 1)); if (ax === 'x') tree(c, u, .12, .08); else tree(u, c, .12, .08); }
        const m = (lo + hi) / 2; if (ax === 'x') glowAt(TH.lamp, .5, .55, c, .5, m); else glowAt(TH.lamp, .5, .55, m, .5, c);
      }
    }

    /* ---------- water: river band and/or a harbour side ---------- */
    const wTex = waterTex('#061322'), waterMat = new THREE.MeshStandardMaterial({ map: wTex, emissiveMap: wTex, emissive: '#ffffff', emissiveIntensity: .55, roughness: .2, metalness: .5 });
    ticks.push(dt => { wTex.offset.x += dt * .015; wTex.offset.y += dt * .006; });
    const quayMat = std('#4a4f5a'), boats = [];
    const streak = (x, z, col) => { const p = poolAt(col, 1, .3, x, z); p.scale.set(.22, 1.5, 1); p.position.y = .01; const ph = rng() * 9; ticks.push((dt, t) => { p.material.opacity = .22 + .08 * Math.sin(t * 2.1 + ph); p.scale.x = .22 + .04 * Math.sin(t * 3.3 + ph); }); };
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
      for (const [x0, x1] of segs) for (const z of [z0, z1]) addBox(quayMat, (x0 + x1) / 2, .03, z, x1 - x0, .06, .06);
      for (let i = 0; i < NX; i++) for (const s of [-1, 1]) { const x = (gx(i) + gx(i + 1)) / 2 + s * .5, z = s < 0 ? z0 + .02 : z1 - .02; glowAt(TH.lamp, .45, .8, x, .3, z); addBox(W.poleMat, x, .15, z, .025, .3, .025); streak(x, zc + (s < 0 ? -.2 : .2), TH.lamp); }
      for (let i = 0; i <= NX; i++) {
        if (M.closed.has('v' + i + ',' + RB)) continue;
        const x = gx(i), len = z1 - z0 + .12;
        addBox(std('#2a2e38', { roughness: .6 }), x, .006, zc, .8, .012, len);
        for (const s of [-1, 1]) {
          addBox(std('#6a7080', { metalness: .5 }), x + s * .43, .05, zc, .04, .07, len);
          for (const e of [-1, 1]) { addBox(std('#7a8090', { metalness: .5 }), x + s * .43, .22, zc + e * len * .5, .06, .44, .06); glowAt(TH.accent, .4, .9, x + s * .43, .46, zc + e * len * .5); }
          const cab = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(x + s * .43, .44, zc - len * .5), new THREE.Vector3(x + s * .43, .12, zc), new THREE.Vector3(x + s * .43, .12, zc), new THREE.Vector3(x + s * .43, .44, zc + len * .5)]), new THREE.LineBasicMaterial({ color: TH.accent, transparent: true, opacity: .6 }));
          city.add(cab);
        }
      }
      for (let k = 0; k < (TH.boats || 0); k++) boat(gx(0) + rng() * NX * S, zc + (rng() - .5) * .3, .55, Math.PI / 2, 1.5 + rng() * 2);
    }
    const WS = TH.water || 0, shore = WS * (HX + 1.5);
    if (WS) {
      const wm = new THREE.Mesh(W.flatG, waterMat); wm.scale.set(60, 1, 160); wm.position.set(shore + WS * 30, .004, 0); city.add(wm);
      addBox(quayMat, shore, .04, 0, .14, .08, NZ * S + 3);
      for (let z = -HZ - 1; z <= HZ + 1; z += 1.2) { addBox(std('#22252c', { metalness: .4 }), shore - WS * .12, .1, z, .06, .08, .06).geometry = W.cylG; }
      for (let k = 0; k < NZ + 1; k++) { const z = gz(k) - S / 2 + .2; if (z < -HZ - 1) continue; W.lamp(city, shore - WS * .2, z, .6, WS, 0, 1.2, lampMats); streak(shore + WS * 1.1, z + .5, TH.lamp); }
      for (let k = 0; k < (TH.cranes || 0); k++) {
        const z = -HZ + (k + .5) * (NZ * S / TH.cranes), x = shore + WS * .35, col = k % 2 ? '#c8402a' : '#d8a020', cm = std(col, { roughness: .6, metalness: .3 });
        for (const dz of [-.3, .3]) for (const dx of [-.2, .2]) addBox(cm, x + dx, 1.1, z + dz, .06, 2.2, .06);
        addBox(cm, x, 2.2, z, .5, .1, .7); addBox(cm, x + WS * 1.6, 2.3, z, 4, .08, .14); addBox(std('#3a3a3a'), x - WS * .6, 2.25, z, .4, .25, .4);
        addBox(std('#202838', { emissive: '#ffd890', emissiveIntensity: .4 }), x + WS * .1, 2.0, z, .2, .16, .2);
        const bl = new THREE.Sprite(W.blinkers[0]); bl.scale.set(.5, .5, 1); bl.position.set(x + WS * 3.5, 2.38, z); city.add(bl);
        const hk = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(x + WS * 2.4, 2.25, z), new THREE.Vector3(x + WS * 2.4, 1.0, z)]), new THREE.LineBasicMaterial({ color: '#888' })); city.add(hk);
      }
      if (TH.ship) {
        const sx = shore + WS * 1.5, sz = 0, len = Math.min(NZ * S * .7, 12);
        addBox(std('#3a1e1e', { roughness: .5 }), sx, .15, sz, 1.3, .3, len);
        addBox(std('#e8e8e0', { emissive: '#ffd890', emissiveIntensity: .3 }), sx, .5, sz + len * .42, 1.1, .45, .8);
        for (let q = -len / 2 + .6; q < len * .32; q += .74) for (const xx of [-.33, 0, .33]) { const n = 1 + Math.floor(rng() * 3); for (let s = 0; s < n; s++) contB.add(sx + xx, .3 + s * .26 + .13, sz + q, 0, .3, .26, .7, pick(BOX_COLS, rng)); }
        glowAt('#ffffff', .4, .9, sx, .8, sz + len * .42);
      }
      for (let k = 0; k < (TH.boats || 0); k++) boat(shore + WS * (2.6 + rng() * 2.5), -HZ + rng() * NZ * S, .6 + rng() * .3, rng() * .4 - .2, 0);
    }

    /* ---------- skyline ring, searchlights, landmark ---------- */
    const edgeG = new THREE.Mesh(W.planeG, std(TH.env.ground, { roughness: 1 })); edgeG.rotation.x = -Math.PI / 2; edgeG.scale.set(160, 160, 1); edgeG.position.y = -.02; city.add(edgeG);
    const rimList = [];
    for (const [sx, sz] of [[0, -1], [-1, 0], [1, 0]]) {
      if (sx && sx === WS) continue;
      for (let k = 0; k < 14; k++) {
        const along = (k / 13 - .5) * (sx ? NZ * S + 6 : NX * S + 6), x = sx ? sx * (HX + 1.8 + rng() * .6) : along, z = sz ? sz * (HZ + 1.8 + rng() * .6) : along;
        if (RB >= 0 && sx && Math.abs(z - (riverZ0 + riverZ1) / 2) < (riverZ1 - riverZ0) / 2 + .9) continue;
        if (TH.landmark && sz && Math.abs(x) < 1.6) continue;
        const h = TH.rim[0] + rng() * (TH.rim[1] - TH.rim[0]);
        W.building(city, x, z, .9 + rng() * .6, .9 + rng() * .6, h, rng, { tall: TH.rim[1] * .8, mat: pick(sideList, rng), antenna: TH.antenna && rng() < .3, signs: sz ? TH.signs * .6 : 0, face: 'z', signScale: 1, signY: .4 });
        rimList.push({ x, z, h });
      }
    }
    /* district billboard on the north skyline */
    {
      const L0 = rimList.filter(r => r.z < -HZ).sort((p, q) => Math.abs(p.x - HX * .45) - Math.abs(q.x - HX * .45))[0];
      if (L0 && !TH.landmark) {
        const bm = new THREE.MeshBasicMaterial({ map: textTex(String(L.name || 'Endless').toUpperCase(), TH.bill), transparent: true });
        const bb = new THREE.Mesh(W.planeG, bm); bb.scale.set(2.2, .55, 1); bb.position.set(L0.x, L0.h + .45, L0.z + .2); city.add(bb);
        addBox(W.poleMat, L0.x - .7, L0.h + .1, L0.z + .15, .04, .3, .04); addBox(W.poleMat, L0.x + .7, L0.h + .1, L0.z + .15, .04, .3, .04);
        const bg = glowAt(TH.bill, 2.6, .18, L0.x, L0.h + .45, L0.z + .3), ph = rng() * 9;
        ticks.push((dt, t) => { const f = Math.sin(t * 17 + ph) > .97 ? .55 : 1; bm.opacity = f; bg.material.opacity = .18 * f; });
      }
    }
    if (TH.landmark) {
      const z = -HZ - 3.2, mat = pick(sideList, rng);
      W.building(city, 0, z, 1.9, 1.6, 5.2, rng, { mat, bare: true });
      W.building(city, 0, z, 1.4, 1.2, 6.2, rng, { mat, bare: true });
      const gm = std('#e0b040', { emissive: '#ffc040', emissiveIntensity: .9, metalness: .8, roughness: .3 });
      for (const [w, y] of [[1.96, 5.2], [1.46, 6.2], [1.0, 6.9]]) { const r = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(w, .06, w * .85)), new THREE.LineBasicMaterial({ color: '#ffd070' })); r.position.set(0, y, z); city.add(r); }
      addBox(gm, 0, 6.5, z, .9, .6, .8); addBox(gm, 0, 7.4, z, .08, 1.2, .08);
      glowAt('#ffc040', 4.5, .35, 0, 6.7, z); const tip = glowAt('#ff3030', .8, 1, 0, 8.05, z); blinks.push(tip);
      const km = new THREE.MeshBasicMaterial({ map: textTex('KINGPIN', '#ffd070'), transparent: true }), ks = new THREE.Mesh(W.planeG, km); ks.scale.set(1.9, .48, 1); ks.position.set(0, 4.4, z + .82); city.add(ks);
    }
    for (let k = 0; k < (TH.search || 0); k++) {
      const x = (k / Math.max(1, TH.search - 1) - .5) * (NX * S + 2) * (TH.search > 1 ? 1 : 0), z = -HZ - 2.8 - (k % 2) * .8;
      const pivot = new THREE.Group(); pivot.position.set(x, .9, z); city.add(pivot);
      const tilt = new THREE.Group(); pivot.add(tilt);
      const col = TH.searchCol ? TH.searchCol[k % TH.searchCol.length] : '#dce8ff';
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(.06, 1.1, 18, 18, 1, true).translate(0, 9, 0), new THREE.MeshBasicMaterial({ map: beamTex, color: col, transparent: true, opacity: .11, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
      tilt.add(beam); glowAt(col, 1.2, .7, x, .95, z);
      const ph = k * 1.9 + rng();
      ticks.push((dt, t) => { pivot.rotation.y = Math.sin(t * .35 + ph) * .9; tilt.rotation.x = -.42 - .12 * Math.sin(t * .27 + ph * 2); });
    }

    treeB.done(city, shadows); trunkB.done(city); parkedB.done(city, shadows); cabB.done(city); contB.done(city, shadows); coneB.done(city); crossB.done(city); puddleB.done(city);
    let time = 0;
    city.userData.env = TH.env; city.userData.theme = TH;
    city.userData.tick = function (dt) {
      time += dt;
      const bo = Math.sin(time * 5) > 0 ? .95 : .25; for (const b of blinks) b.material.opacity = bo;
      for (const f of ticks) f(dt, time);
    };
    scene.add(city);
    return city;
  };
  const PITCH = [new THREE.MeshStandardMaterial({ color: '#6a3226', roughness: .85 }), new THREE.MeshStandardMaterial({ color: '#3a4250', roughness: .8 }), new THREE.MeshStandardMaterial({ color: '#5a2a30', roughness: .85 })];
})(window.HT);

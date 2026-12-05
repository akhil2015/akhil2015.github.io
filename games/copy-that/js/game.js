/* Heat Trail — game: grid driving, route-copying cops, heat, helicopter, camera, juice */
(function (HT) {
  'use strict';
  const W = HT.world;
  const S = W.S, STEP = 1 / 60, MAXSEG = 420;
  const HIT = .56, NEAR = 1.0, NEAR_OUT = 1.15;
  const ELEV = 1.0, FOV = 46, ARC = .55, VIEW_W = 8.2; // tilted 3/4 chase view, fixed north-up so swipes = world directions
  const NITRO_T = 1.1, NITRO_CD = 4.5, NITRO_MUL = 1.75;
  const GRACE = 1.2, GRACE_SPOT = .6, SPOT_TIME = 1.5;
  const COP_COLS = ['#ff3344', '#3d7bff'], PATROL_COL = '#8f9bbf';
  const M = W.map, clamp = HT.clamp, rand = HT.rand, angTo = HT.angTo;
  const DIRS = W.DIRS;

  /* ---------- safe bridges ---------- */
  function ui(name, a, b, c, d, e) { const U = HT.ui; if (U && typeof U[name] === 'function') { try { return U[name](a, b, c, d, e); } catch (err) { console.error(err); } } }
  function au(name, a, b, c, d, e, f) { const A = HT.audio; if (A && typeof A[name] === 'function') { try { return A[name](a, b, c, d, e, f); } catch (err) { /* audio is optional */ } } }
  function buzz(p) { try { HT.buzz(p); } catch (e) { } }
  function view() { const v = HT.view; return v && v.w ? v : { w: window.innerWidth || 800, h: window.innerHeight || 600 }; }
  const high = () => HT.settings.quality === 'high';

  /* ---------- module state ---------- */
  let scene = null, camera = null, hemi, moon, city = null, cityKey = null, rain = null, rainKey = '';
  let carRoot, carTilt, carModel = null, carSkin = -1;
  let loot, ring, jewelG, jewelRing, arrow, exitArrows = [], heliG, heliPool, heliCone, heliLights;
  let sparks, smoke, skid, lines, rings = [];
  let listening = false, ptr = null;
  let lvl = 0, L = HT.LEVELS[0], state = 'idle', paused = false;
  let pl = null, item = null, jewel = null, cops = [], copPool = [], rec;
  let money = 0, shown = 0, heists = 0, streak = 0, bestStreak = 0, closes = 0, segT = 0, lvT = 0, st = 0, rt = 0, acc = 0;
  let timeScale = 1, shake = 0, stateT = 0, introLen = 1.6, waves = 0, waveMul = 1;
  let heat = 0, heatShown = 0, layer = 1, heli = null, heliHinted = false, engT = 0;
  let tut = -1, hintT = 0, tutPauseT = 0, highlightCop = null, crash = null, resultDone = false;
  let fitLook = new THREE.Vector3(), fitDist = 30, amb = null; const la = { x: 0, z: 0 };
  const cam = { lx: 0, ly: 0, lz: 0, dist: 30, elev: ELEV, yaw: 0, fov: FOV };
  const camFrom = Object.assign({}, cam);
  const tmpV = new THREE.Vector3(), tmpV2 = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

  /* ---------- small helpers ---------- */
  const gx = i => W.gx(i), gz = j => W.gz(j);
  const nI = x => Math.round(W.fx(x)), nJ = z => Math.round(W.fz(z));
  const same = (a, b) => a && b && a.x === b.x && a.z === b.z;
  const opp = (a, b) => a && b && a.x === -b.x && a.z === -b.z;
  const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const heatOf = n => Math.min(5, Math.floor(n / 3) + (n ? 1 : 0));
  function hint(text, secs) { ui('hint', text || null); hintT = text && secs ? secs : 0; }
  function screenOf(x, y, z) { tmpV.set(x, y, z).project(camera); const v = view(); return [(tmpV.x + 1) / 2 * v.w, (1 - tmpV.y) / 2 * v.h]; }
  function floatAt(x, z, text, color, size) { if (!camera) return; const p = screenOf(x, .9, z); ui('float', text, color, p[0], p[1], size || 22); }

  /* ---------- particles (pooled Points, per-particle fade via vertex colour) ---------- */
  function makePS(n, size, grav, drag) {
    const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), vel = new Float32Array(n * 3), base = new Float32Array(n * 3), life = new Float32Array(n), max = new Float32Array(n);
    for (let i = 0; i < n; i++) pos[i * 3 + 1] = -99;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const pts = new THREE.Points(g, new THREE.PointsMaterial({ size, map: W.glowTex, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    pts.frustumCulled = false;
    let idx = 0, alive = 0;
    const tc = new THREE.Color();
    return {
      pts,
      emit(x, y, z, vx, vy, vz, color, l) {
        const i = idx = (idx + 1) % n; tc.set(color);
        pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z; vel[i * 3] = vx; vel[i * 3 + 1] = vy; vel[i * 3 + 2] = vz;
        base[i * 3] = tc.r; base[i * 3 + 1] = tc.g; base[i * 3 + 2] = tc.b; life[i] = max[i] = l; alive = n;
      },
      burst(x, z, color, k, sp, up, l) { for (let q = 0; q < k; q++) { const a = rand(0, 6.283), s = rand(.3, 1) * sp; this.emit(x, .3, z, Math.cos(a) * s, rand(1, up || 5), Math.sin(a) * s, color, rand(.4, 1) * (l || 1)); } },
      clear() { for (let i = 0; i < n; i++) { life[i] = 0; pos[i * 3 + 1] = -99; } alive = 0; g.attributes.position.needsUpdate = true; },
      update(dt) {
        if (!alive) return;
        let live = 0; const dr = Math.pow(drag, dt * 60);
        for (let i = 0; i < n; i++) {
          if (life[i] <= 0) continue;
          life[i] -= dt; const k = i * 3;
          if (life[i] <= 0) { pos[k + 1] = -99; col[k] = col[k + 1] = col[k + 2] = 0; continue; }
          live++;
          pos[k] += vel[k] * dt; pos[k + 1] += vel[k + 1] * dt; pos[k + 2] += vel[k + 2] * dt;
          vel[k + 1] -= grav * dt; vel[k] *= dr; vel[k + 2] *= dr; if (grav <= 0) vel[k + 1] *= dr;
          if (pos[k + 1] < .02) { pos[k + 1] = .02; vel[k + 1] *= -.4; }
          const f = life[i] / max[i], ff = grav > 0 ? f : f * f * (3 - 2 * f);
          col[k] = base[k] * ff; col[k + 1] = base[k + 1] * ff; col[k + 2] = base[k + 2] * ff;
        }
        alive = live; g.attributes.position.needsUpdate = true; g.attributes.color.needsUpdate = true;
      }
    };
  }

  /* ---------- tyre skid marks: ring buffer of quads, multiply-blended ---------- */
  function makeSkid(n) {
    const pos = new Float32Array(n * 12), col = new Float32Array(n * 12).fill(1), life = new Float32Array(n), str = new Float32Array(n), idx = [];
    for (let q = 0; q < n; q++) { const b = q * 4; idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(idx);
    const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.MultiplyBlending, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    mesh.frustumCulled = false; mesh.renderOrder = 1;
    let w = 0, alive = 0;
    return {
      mesh,
      add(ax, az, bx, bz, width, s) {
        const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz); if (l < .005 || l > .6) return;
        const nx = -dz / l * width / 2, nz = dx / l * width / 2, q = w = (w + 1) % n, k = q * 12;
        pos.set([ax + nx, .02, az + nz, ax - nx, .02, az - nz, bx + nx, .02, bz + nz, bx - nx, .02, bz - nz], k);
        life[q] = 5; str[q] = s; alive = n; g.attributes.position.needsUpdate = true;
      },
      clear() { pos.fill(0); col.fill(1); life.fill(0); alive = 0; g.attributes.position.needsUpdate = g.attributes.color.needsUpdate = true; },
      update(dt) {
        if (!alive) return; let live = 0;
        for (let q = 0; q < n; q++) {
          if (life[q] <= 0) continue; life[q] -= dt; live++;
          const v = 1 - str[q] * clamp(life[q] / 2.5, 0, 1), k = q * 12;
          for (let m = 0; m < 12; m++) col[k + m] = v;
        }
        alive = live; g.attributes.color.needsUpdate = true;
      }
    };
  }

  /* ---------- speed lines ---------- */
  function makeLines(n) {
    const pos = new Float32Array(n * 6), col = new Float32Array(n * 6), vel = new Float32Array(n * 3), life = new Float32Array(n);
    for (let i = 0; i < n; i++) pos[i * 6 + 1] = pos[i * 6 + 4] = -99;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const ls = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    ls.frustumCulled = false;
    let idx = 0, alive = 0;
    return {
      ls,
      emit(x, y, z, dx, dz, len, sp) {
        const i = idx = (idx + 1) % n, k = i * 6;
        pos.set([x, y, z, x - dx * len, y, z - dz * len], k); vel[i * 3] = -dx * sp; vel[i * 3 + 1] = 0; vel[i * 3 + 2] = -dz * sp; life[i] = .32; alive = n;
      },
      clear() { life.fill(0); for (let i = 0; i < n; i++) pos[i * 6 + 1] = pos[i * 6 + 4] = -99; alive = 0; g.attributes.position.needsUpdate = true; },
      update(dt) {
        if (!alive) return; let live = 0;
        for (let i = 0; i < n; i++) {
          if (life[i] <= 0) continue; life[i] -= dt; const k = i * 6;
          if (life[i] <= 0) { pos[k + 1] = pos[k + 4] = -99; continue; }
          live++;
          for (let e = 0; e < 2; e++) { pos[k + e * 3] += vel[i * 3] * dt; pos[k + e * 3 + 2] += vel[i * 3 + 2] * dt; }
          const f = life[i] / .32; col.set([.55 * f, .95 * f, f, 0, 0, 0], k);
        }
        alive = live; g.attributes.position.needsUpdate = true; g.attributes.color.needsUpdate = true;
      }
    };
  }

  /* ---------- shockwave rings (dispatch, pickups) ---------- */
  const ringG = new THREE.RingGeometry(.86, 1, 48);
  function spawnRing(x, z, color, dur, from, to, op) {
    let r = rings.find(q => q.t >= q.dur);
    if (!r) { const m = new THREE.Mesh(ringG, new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); m.rotation.x = -Math.PI / 2; scene.add(m); r = { m, t: 1, dur: 1 }; rings.push(r); }
    r.m.material.color.set(color); r.m.position.set(x, .05, z); r.t = 0; r.dur = dur; r.from = from; r.to = to; r.op = op || .9; r.m.visible = true;
  }
  function updateRings(dt) {
    for (const r of rings) {
      if (r.t >= r.dur) { r.m.visible = false; continue; }
      r.t += dt; const f = clamp(r.t / r.dur, 0, 1), e = 1 - Math.pow(1 - f, 3);
      r.m.scale.setScalar(r.from + (r.to - r.from) * e); r.m.material.opacity = r.op * (1 - f);
    }
  }

  /* ---------- cars ---------- */
  function fallbackCar(kind) {
    const g = new THREE.Group(), mats = [];
    const mk = (c, sx, sy, sz, y, z) => { const m = new THREE.MeshStandardMaterial({ color: c, roughness: .45, metalness: .3, transparent: true }); mats.push(m); const b = new THREE.Mesh(W.boxG, m); b.scale.set(sx, sy, sz); b.position.set(0, y, z || 0); g.add(b); return b; };
    mk(kind === 'cop' ? '#10141f' : (HT.SKINS[HT.save.skin] || HT.SKINS[0]).body, .46, .16, .86, .14); mk(kind === 'cop' ? '#eef2f8' : '#3a2a10', .4, .14, .44, .29, -.04);
    g.userData.setOpacity = o => mats.forEach(m => { m.opacity = o; });
    g.userData.tick = function () { };
    g.userData.setSkin = i => { mats[0].color.set((HT.SKINS[i] || HT.SKINS[0]).body); };
    return g;
  }
  function makeCar(kind, opts) {
    let g = null;
    try { if (HT.cars && typeof HT.cars.make === 'function') g = HT.cars.make(kind, opts); } catch (e) { console.error(e); }
    if (!g) g = fallbackCar(kind);
    g.userData = g.userData || {};
    return g;
  }
  const carCall = (g, fn, a, b, c) => { const f = g && g.userData && g.userData[fn]; if (typeof f === 'function') { try { f(a, b, c); } catch (e) { } } };
  function setCast(g, on) { g.traverse(o => { if (o.isMesh) o.castShadow = on; }); }

  function ensurePlayerCar() {
    const skin = HT.save.skin | 0;
    if (!carModel) {
      carModel = makeCar('thief', { skin, shadow: high() }); carTilt.add(carModel); carSkin = skin;
      const hl = carModel.userData.headlight;
      if (hl && hl.isLight) {
        if (!hl.parent) carModel.add(hl);
        if (hl.target && !hl.target.parent) { if (hl.target.position.lengthSq() < 1e-6) hl.target.position.set(0, 0, 3); carModel.add(hl.target); }
      }
    } else if (carSkin !== skin) {
      if (typeof carModel.userData.setSkin === 'function') carCall(carModel, 'setSkin', skin);
      carSkin = skin;
    }
    setCast(carModel, high());
  }
  function getCopMesh() {
    const m = copPool.pop() || makeCar('cop', { shadow: high() });
    setCast(m, high()); m.visible = true; scene.add(m); return m;
  }

  /* ---------- init ---------- */
  function init() {
    if (scene) return;
    scene = new THREE.Scene();
    scene.background = new THREE.Color('#070a12');
    scene.fog = new THREE.Fog('#070a12', 30, 70);
    const v = view();
    camera = new THREE.PerspectiveCamera(FOV, v.w / v.h, .1, 160);
    hemi = new THREE.HemisphereLight('#7f95d6', '#0d0b16', .34); scene.add(hemi); amb = new THREE.AmbientLight('#26304c', .45); scene.add(amb);
    moon = new THREE.DirectionalLight('#a9bcff', .42); moon.position.set(-7, 16, 5); scene.add(moon); scene.add(moon.target);
    moon.shadow.mapSize.set(1024, 1024); moon.shadow.bias = -.0015;

    carRoot = new THREE.Group(); carTilt = new THREE.Group(); carRoot.add(carTilt); scene.add(carRoot);

    /* loot: cash stack / badge star / safehouse */
    loot = new THREE.Group();
    const billTex = (() => { const c = document.createElement('canvas'); c.width = 128; c.height = 64; const g = c.getContext('2d');
      g.fillStyle = '#5fd07f'; g.fillRect(0, 0, 128, 64); g.strokeStyle = '#1f7a3e'; g.lineWidth = 6; g.strokeRect(4, 4, 120, 56);
      g.fillStyle = '#2c9a52'; g.beginPath(); g.ellipse(64, 32, 20, 18, 0, 0, 7); g.fill();
      g.fillStyle = '#eaffef'; g.font = '900 30px Arial Black, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('$', 64, 34);
      const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t; })();
    const billSide = new THREE.MeshStandardMaterial({ color: '#4cc26e', emissive: '#1d8a45', emissiveIntensity: .3, roughness: .7 });
    const billTop = new THREE.MeshStandardMaterial({ map: billTex, emissive: '#ffffff', emissiveMap: billTex, emissiveIntensity: .32, roughness: .6 });
    const bandMat = new THREE.MeshStandardMaterial({ color: '#ffe08a', emissive: '#ffb000', emissiveIntensity: .6, roughness: .4 });
    const bundleG = new THREE.BoxGeometry(.42, .07, .21), bandG = new THREE.BoxGeometry(.07, .076, .216);
    const cash = new THREE.Group(); cash.position.y = .22; cash.scale.setScalar(1.45);
    [[0, 0, 0, 0], [.03, .075, .015, .28], [-.02, .15, -.01, -.2]].forEach(([x, y, z, r]) => {
      const b = new THREE.Mesh(bundleG, [billSide, billSide, billTop, billSide, billSide, billSide]); b.position.set(x, y, z); b.rotation.y = r;
      const band = new THREE.Mesh(bandG, bandMat); band.position.x = -.12; b.add(band); cash.add(b);
    });
    loot.add(cash);
    const star = new THREE.Shape();
    for (let k = 0; k < 10; k++) { const r = k % 2 ? .1 : .24, a = k / 10 * Math.PI * 2; k ? star.lineTo(Math.sin(a) * r, Math.cos(a) * r) : star.moveTo(Math.sin(a) * r, Math.cos(a) * r); }
    const starG = new THREE.ExtrudeGeometry(star, { depth: .05, bevelEnabled: true, bevelSize: .015, bevelThickness: .015, bevelSegments: 1 }); starG.translate(0, 0, -.025);
    const badge = new THREE.Mesh(starG, new THREE.MeshStandardMaterial({ color: '#cfe0ff', emissive: '#3d8bff', emissiveIntensity: .7, metalness: .5, roughness: .3 }));
    badge.position.y = .38; loot.add(badge);
    const house = new THREE.Group();
    const hb = new THREE.Mesh(W.boxG, new THREE.MeshStandardMaterial({ color: '#1a3a2c', emissive: '#5ef0a0', emissiveIntensity: .45 })); hb.scale.set(.72, .42, .72); hb.position.y = .21; house.add(hb);
    const hr = new THREE.Mesh(new THREE.ConeGeometry(.6, .32, 4), new THREE.MeshStandardMaterial({ color: '#0f2a1f', emissive: '#5ef0a0', emissiveIntensity: .25 })); hr.rotation.y = Math.PI / 4; hr.position.y = .58; house.add(hr);
    loot.add(house);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(.22, .34, 4, 16, 1, true), new THREE.MeshBasicMaterial({ color: '#ffc23d', transparent: true, opacity: .26, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    beam.position.y = 2; loot.add(beam);
    const lg = W.glow('#ffc23d', 2.4, .9); lg.position.y = .3; lg.material.depthTest = false; lg.renderOrder = 5; loot.add(lg);
    const lp = W.pool('#ffc23d', 1.8, .4); lp.position.y = .03; loot.add(lp);
    loot.userData = { cash, badge, house, beam, lg, lp };
    loot.visible = false; scene.add(loot);
    ring = new THREE.Mesh(new THREE.RingGeometry(.58, .68, 48), new THREE.MeshBasicMaterial({ color: '#ffc23d', transparent: true, side: THREE.DoubleSide, depthWrite: false }));
    ring.rotation.set(-Math.PI / 2, 0, Math.PI / 2); ring.visible = false; scene.add(ring);

    /* jewel big score */
    jewelG = new THREE.Group();
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(.2, 0), new THREE.MeshStandardMaterial({ color: '#bff6ff', emissive: '#4fe0ff', emissiveIntensity: .9, roughness: .15, metalness: .6, flatShading: true }));
    gem.scale.set(1, 1.35, 1); gem.position.y = .36; jewelG.add(gem);
    const jg = W.glow('#7ff0ff', 2.2, .9); jg.position.y = .36; jewelG.add(jg);
    const jb = new THREE.Mesh(beam.geometry, new THREE.MeshBasicMaterial({ color: '#ff6ad5', transparent: true, opacity: .18, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); jb.position.y = 2; jewelG.add(jb);
    jewelG.userData = { gem, jg }; jewelG.visible = false; scene.add(jewelG);
    jewelRing = new THREE.Mesh(new THREE.RingGeometry(.5, .62, 48), new THREE.MeshBasicMaterial({ color: '#ff6ad5', transparent: true, opacity: .9, side: THREE.DoubleSide, depthWrite: false }));
    jewelRing.rotation.set(-Math.PI / 2, 0, Math.PI / 2); jewelRing.visible = false; scene.add(jewelRing);

    /* turn telegraph arrows */
    const sh = new THREE.Shape();
    sh.moveTo(0, .34); sh.lineTo(.26, .06); sh.lineTo(.1, .06); sh.lineTo(.1, -.26); sh.lineTo(-.1, -.26); sh.lineTo(-.1, .06); sh.lineTo(-.26, .06); sh.closePath();
    const shG = new THREE.ShapeGeometry(sh);
    const mkArrow = (c, op) => { const a = new THREE.Mesh(shG, new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: op, depthWrite: false, side: THREE.DoubleSide })); a.rotation.order = 'YXZ'; a.visible = false; scene.add(a); return a; };
    arrow = mkArrow('#f4f1ea', .9);
    for (let k = 0; k < 4; k++) { const a = mkArrow('#9fe3ff', .45); a.scale.setScalar(.7); exitArrows.push(a); }

    /* helicopter searchlight */
    heliG = new THREE.Group(); heliG.visible = false; scene.add(heliG);
    heliPool = W.pool('#dce9ff', 2.8, .42); heliPool.position.y = .04; heliG.add(heliPool);
    heliCone = new THREE.Mesh(new THREE.CylinderGeometry(.1, 1.25, 1, 24, 1, true), new THREE.MeshBasicMaterial({ color: '#cfe0ff', transparent: true, opacity: .07, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    heliG.add(heliCone);
    heliLights = [W.glow('#ff3030', .9, 1), W.glow('#ffffff', .7, 1), W.glow('#cfe0ff', 1.6, .8)];
    heliLights.forEach(s => heliG.add(s));

    sparks = makePS(700, .16, 12, .97); scene.add(sparks.pts);
    smoke = makePS(220, .85, -.6, .93); scene.add(smoke.pts);
    skid = makeSkid(360); scene.add(skid.mesh);
    lines = makeLines(60); scene.add(lines.ls);

    if (HT.onResize) HT.onResize.push((w, h) => { if (!camera) return; camera.aspect = w / Math.max(1, h); camera.updateProjectionMatrix(); if (city) fit(); });
  }

  /* ---------- city / level ---------- */
  function disposeCity(old, fresh) {
    const keepM = new Set([W.roofMat, W.capMat, W.unitMat, W.tankMat, W.walkMat, W.curbMat, W.parkMat, W.treeMat, W.trunkMat, W.poleMat].concat(W.sideMats || [], W.signMats || [], W.blinkers || []));
    const keepG = new Set([W.boxG, W.cylG, W.coneG, W.planeG]);
    const keepT = new Set([W.glowTex, W.poolTex, W.asphaltTex, W.walkTex, W.crossTex]);
    if (fresh) fresh.traverse(o => { if (o.geometry) keepG.add(o.geometry); const ms = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []); ms.forEach(m => { keepM.add(m); if (m.map) keepT.add(m.map); }); });
    const done = new Set();
    old.traverse(o => {
      if (o.geometry && !keepG.has(o.geometry) && !done.has(o.geometry)) { done.add(o.geometry); o.geometry.dispose(); }
      const ms = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []);
      for (const m of ms) {
        if (keepM.has(m) || done.has(m)) continue; done.add(m);
        if (m.map && !keepT.has(m.map) && !done.has(m.map)) { done.add(m.map); m.map.dispose(); }
        m.dispose();
      }
    });
    if (old.parent) old.parent.remove(old);
  }
  function buildLevel(k) {
    const seed = k < 0 ? Math.floor(Math.random() * 1e9) : L.seed;
    const old = city;
    city = W.buildCity(scene, L, seed, high());
    const road = city.children[0]; if (road) road.receiveShadow = true;
    city.traverse(o => { if (o.isMesh && o.material === W.walkMat) o.receiveShadow = true; });
    if (old) disposeCity(old, city);
    cityKey = k;
    setupEnv();
    fit();
  }
  function setupEnv() {
    const hx = M.NX * S / 2, hz = M.NZ * S / 2, wantShadow = high();
    const R = HT.renderer, env = city && city.userData.env;
    if (env) { scene.background.set(env.bg); scene.fog.color.set(env.bg); hemi.color.set(env.hemi); hemi.intensity = env.hi * 1.45; moon.color.set(env.moon); moon.intensity = env.mi * 1.15; }
    if (R && R.shadowMap && R.shadowMap.enabled !== wantShadow) {
      R.shadowMap.enabled = wantShadow; R.shadowMap.type = THREE.PCFSoftShadowMap;
      scene.traverse(o => { const ms = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []); ms.forEach(m => { m.needsUpdate = true; }); });
    }
    moon.castShadow = wantShadow;
    const sc = moon.shadow.camera, e = 11; moon.shadow.mapSize.set(2048, 2048);
    sc.left = -e; sc.right = e; sc.top = e; sc.bottom = -e; sc.near = 1; sc.far = 50; sc.updateProjectionMatrix();
    const key = (high() ? 'h' : 'l') + Math.round(Math.max(hx, hz));
    if (key !== rainKey) {
      if (rain) { scene.remove(rain); rain.geometry.dispose(); rain.material.dispose(); rain = null; }
      if (typeof W.makeRain === 'function') { rain = W.makeRain(900, 9, 10); rain.material.opacity = .2; scene.add(rain); }
      rainKey = key;
    }
  }

  /* follow-camera framing: distance that shows ~VIEW_W world units across at the look point */
  function fit() {
    const v = view(), asp = v.w / Math.max(1, v.h), tv = Math.tan(FOV * Math.PI / 360), th = tv * asp;
    fitDist = (VIEW_W / 2) / Math.min(th, tv * 1.25);
    fitLook.set(0, 0, 0);
    scene.fog.near = fitDist * .95; scene.fog.far = fitDist * 2.4;
    camera.far = fitDist * 5; camera.updateProjectionMatrix();
  }

  /* ---------- reset ---------- */
  const newRec = () => ({ x: new Float32Array(MAXSEG), z: new Float32Array(MAXSEG), n: 0, h: 0 });
  function recPush(x, z) {
    if (rec.n) { const li = rec.n < MAXSEG ? rec.n - 1 : (rec.h + MAXSEG - 1) % MAXSEG; if (Math.abs(rec.x[li] - x) + Math.abs(rec.z[li] - z) < 1e-4) return; }
    if (rec.n < MAXSEG) { rec.x[rec.n] = x; rec.z[rec.n] = z; rec.n++; } else { rec.x[rec.h] = x; rec.z[rec.h] = z; rec.h = (rec.h + 1) % MAXSEG; }
  }
  function reset() {
    removeCops(cops.slice());
    const sn = M.start;
    const d = [{ x: 0, z: -1 }, { x: 1, z: 0 }, { x: -1, z: 0 }].find(q => W.valid(sn.i, sn.j, q)) || { x: 0, z: -1 };
    const hd = Math.atan2(d.x, d.z), x = gx(sn.i), z = gz(sn.j);
    pl = { x, z, d, want: null, stopped: false, last: null, v: 0, nitroT: 0, cd: 0, turn: null, hd, tx: x, tz: z, ox: 0, oz: 0, vx: x, vz: z, pvx: x, pvz: z, vhd: hd, pvhd: hd, acc: 0, yawRate: 0, slip: 0, spin: 0, lastWheel: null };
    money = 0; shown = 0; heists = 0; streak = 0; bestStreak = 0; closes = 0; segT = 0; lvT = 0; st = 0; acc = 0;
    rec = newRec(); jewel = null; waves = 0; waveMul = 1; heat = 0; heatShown = 0; layer = 1; au('setLayer', 1);
    heli = { on: false, x: 0, z: 0, fade: 0, spotT: 0, spotted: false };
    timeScale = 1; shake = 0; crash = null; resultDone = false; highlightCop = null; tutPauseT = 0;
    sparks.clear(); smoke.clear(); skid.clear(); lines.clear(); rings.forEach(r => { r.t = r.dur; r.m.visible = false; });
    jewelG.visible = jewelRing.visible = false;
    carRoot.position.set(x, 0, z); carRoot.rotation.set(0, hd, 0); carRoot.userData.hd = null; carTilt.rotation.set(0, 0, 0); carRoot.visible = true;
    spawnPatrols();
    placeItem('cash');
    tut = (lvl === 0 && !HT.save.tut) ? 0 : -1;
    hint(null);
  }

  /* ---------- cops ---------- */
  const ROUTE_AHEAD = 22; // ribbon segments (~4 units / ~1.7 blocks) shown ahead of each cop
  function ribbon(px, pz, n, width, color, opacity) {
    const P = [];
    const ki = new Int32Array(n);
    for (let i = 0; i < n; i++) { const l = P[P.length - 1]; if (!l || Math.hypot(px[i] - l[0], pz[i] - l[1]) >= .18 || i === n - 1) P.push([px[i], pz[i]]); ki[i] = P.length - 1; }
    if (P.length < 2) P.push([P[0][0] + .01, P[0][1]]);
    const pos = new Float32Array(P.length * 6), idx = [];
    for (let k = 0; k < P.length; k++) {
      const a = P[Math.max(0, k - 1)], b = P[Math.min(P.length - 1, k + 1)];
      let tx = b[0] - a[0], tz = b[1] - a[1]; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
      const nx = -tz * width / 2, nz = tx * width / 2;
      pos.set([P[k][0] + nx, .035, P[k][1] + nz, P[k][0] - nx, .035, P[k][1] - nz], k * 6);
      if (k) { const q = (k - 1) * 2; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    m.renderOrder = 2; m.userData = { ki, segs: P.length - 1 }; scene.add(m); return m;
  }
  function addCop(px, pz, n, opt) {
    const line = ribbon(px, pz, n, opt.patrol ? .07 : .09, opt.color, opt.patrol ? .2 : .3);
    const mesh = getCopMesh();
    const c = { px, pz, n, i: opt.i || 0, d: 1, x: px[opt.i || 0], z: pz[opt.i || 0], ox: 0, oz: 0, born: opt.born, grace: opt.grace || 0, mesh, line, hd: 0, label: opt.label, color: opt.color, near: false, op: -1, baseOp: line.material.opacity };
    c.ox = c.x; c.oz = c.z;
    const j = Math.min(n - 1, c.i + 4); c.hd = Math.atan2(px[j] - c.x, pz[j] - c.z) || 0;
    mesh.position.set(c.x, 0, c.z); mesh.rotation.set(0, c.hd, 0);
    cops.push(c); return c;
  }
  function removeCops(list) {
    for (const c of list) {
      const k = cops.indexOf(c); if (k >= 0) cops.splice(k, 1);
      scene.remove(c.mesh); carCall(c.mesh, 'setOpacity', 1); copPool.push(c.mesh);
      scene.remove(c.line); c.line.geometry.dispose(); c.line.material.dispose();
      if (highlightCop === c) highlightCop = null;
    }
  }
  function linePath(pts, sp) {
    const px = [], pz = [];
    for (let k = 0; k < pts.length - 1; k++) { const [ax, az] = pts[k], [bx, bz] = pts[k + 1], Ln = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(Ln / (sp * STEP))); for (let s = 0; s < n; s++) { px.push(ax + (bx - ax) * s / n); pz.push(az + (bz - az) * s / n); } }
    const e = pts[pts.length - 1]; px.push(e[0]); pz.push(e[1]);
    return [Float32Array.from(px), Float32Array.from(pz)];
  }
  function spawnPatrols() {
    (M.patrols || []).forEach(p => {
      const [px, pz] = linePath([[gx(p.i), gz(p.j)], [gx(p.ei), gz(p.ej)]], 3.4);
      addCop(px, pz, px.length, { born: -9, grace: 0, label: 'a patrol unit', color: PATROL_COL, patrol: true, i: Math.floor(px.length / 2) });
    });
  }
  function spawnRouteCop() {
    if (rec.n <= 6) return null;
    const n = rec.n, px = new Float32Array(n), pz = new Float32Array(n);
    for (let i = 0; i < n; i++) { const j = (rec.h + i) % MAXSEG; px[i] = rec.x[j]; pz[i] = rec.z[j]; }
    const col = COP_COLS[heists % 2 ? 1 : 0], grace = heli.spotted ? GRACE_SPOT : GRACE;
    const c = addCop(px, pz, n, { born: st, grace, label: 'your route from heist ' + heists, color: col });
    spawnRing(px[0], pz[0], heli.spotted ? '#ff3344' : col, grace, .3, 2.6, 1);
    spawnRing(px[0], pz[0], '#ffffff', .5, .2, 1.2, .7);
    sparks.burst(px[0], pz[0], col, 18, 2.2, 4, .8);
    au('radio');
    ui('flash', col === '#3d7bff' ? '61,123,255' : '255,51,68', .1);
    return c;
  }

  /* ---------- items ---------- */
  function randomStreetPoint() {
    for (let g = 0; g < 200; g++) {
      const i = Math.floor(rand(0, M.NX + 1)), j = Math.floor(rand(0, M.NZ + 1));
      if (Math.random() < .4) return { x: gx(i), z: gz(j) };
      const d = DIRS[Math.floor(rand(0, 4))]; if (W.valid(i, j, d)) return { x: (gx(i) + gx(i + d.x)) / 2, z: (gz(j) + gz(j + d.z)) / 2 };
    }
    return { x: gx(0), z: gz(0) };
  }
  function bestSpot(kind, avoid) {
    let bx = 0, bz = 0, bs = -1e9;
    for (let k = 0; k < 60; k++) {
      const p = kind === 'exit' ? { x: gx(Math.floor(rand(0, M.NX + 1))), z: gz(Math.floor(rand(0, M.NZ + 1))) } : randomStreetPoint();
      const dp = Math.hypot(p.x - pl.x, p.z - pl.z);
      let s = Math.min(dp, kind === 'exit' ? 99 : kind === 'jewel' ? 6 : 9); if (dp < 4) s -= 8;
      if (kind === 'jewel' && dp > 9) s -= (dp - 9) * 2;
      for (const c of cops) if (Math.hypot(c.x - p.x, c.z - p.z) < 2.2) s -= 5;
      if (avoid && Math.hypot(avoid.x - p.x, avoid.z - p.z) < 2) s -= 6;
      if (s > bs) { bs = s; bx = p.x; bz = p.z; }
    }
    return { x: bx, z: bz };
  }
  function placeItem(kind) {
    const p = bestSpot(kind, jewel);
    item = { x: p.x, z: p.z, kind, t: 0 };
    const col = kind === 'badge' ? '#3d8bff' : kind === 'exit' ? '#5ef0a0' : '#ffc23d', u = loot.userData;
    u.cash.visible = kind === 'cash'; u.badge.visible = kind === 'badge'; u.house.visible = kind === 'exit';
    u.beam.material.color.set(col); u.lg.material.color.set(col); u.lp.material.color.set(col); ring.material.color.set(col);
    u.beam.scale.set(1, kind === 'exit' ? 1.6 : 1, 1); u.beam.position.y = kind === 'exit' ? 3.2 : 2;
    loot.visible = true; loot.scale.setScalar(.01);
    spawnRing(item.x, item.z, col, .6, .2, 1.4, .8);
  }
  function maybeJewel() {
    if (jewel || heists < 3 || heists >= L.goal || Math.random() > .32) return;
    const p = bestSpot('jewel', item);
    jewel = { x: p.x, z: p.z, t: 0, life: 6 };
    jewelG.visible = jewelRing.visible = true; jewelG.scale.setScalar(.01);
    spawnRing(p.x, p.z, '#ff6ad5', .7, .2, 1.8, 1);
    floatAt(p.x, p.z, 'Big score! 6s', '#ff9ae6', 22);
    au('jewelSpawn');
  }

  /* ---------- input → wanted direction ---------- */
  function onTurned(kind) {
    if (tut === 0) { tut = 1; hint('Grab the cash'); }
    if (kind === 'u') { au('screech', 1); buzz(8); }
    else if (pl.v > 3) au('screech', clamp((pl.v - 3) / 5, .15, .8));
  }
  function setWant(d) {
    if (!pl || !(state === 'play' || state === 'intro' || state === 'tutpause')) return;
    if (same(d, pl.d) && !pl.stopped) { pl.want = null; return; }
    if (!pl.stopped && opp(d, pl.d)) {
      pl.d = d; pl.want = null; pl.turn = null; pl.v *= .5; pl.spin = (Math.random() < .5 ? 1 : -1) * .02;
      if (state === 'play') onTurned('u'); return;
    }
    if (pl.last && !pl.stopped && Math.hypot(pl.x - pl.last.x, pl.z - pl.last.z) < .4 && W.valid(nI(pl.last.x), nJ(pl.last.z), d)) {
      pl.turn = { x: pl.last.x, z: pl.last.z, din: pl.d, dout: d };
      pl.x = pl.last.x; pl.z = pl.last.z; pl.d = d; pl.want = null; pl.last = null; pl.v *= .9;
      au('tone', 300, .04, 'triangle', .03); onTurned('turn'); return;
    }
    pl.want = d;
  }
  function nitro() {
    if (state !== 'play' || !pl || pl.cd > 0) return;
    pl.nitroT = NITRO_T; pl.cd = NITRO_CD;
    au('nitro');
    sparks.burst(pl.x, pl.z, '#5ef0ff', 16, 2, 2);
    spawnRing(pl.x, pl.z, '#5ef0ff', .45, .3, 1.6, .7);
    shake = Math.max(shake, .12); buzz(15); ui('flash', '94,240,255', .1);
    if (tut === 4) { tut = 5; hint(null); }
  }

  /* ---------- driving on the grid ---------- */
  function nextNode() {
    const d = pl.d, cur = d.x ? W.fx(pl.x) : W.fz(pl.z), s = d.x || d.z;
    const nx = pl.stopped ? Math.round(cur) : (s > 0 ? Math.floor(cur + 1e-6) + 1 : Math.ceil(cur - 1e-6) - 1), dist = Math.abs(d.x ? gx(nx) - pl.x : gz(nx) - pl.z);
    return d.x ? { i: nx, j: nJ(pl.z), x: gx(nx), z: pl.z, dist } : { i: nI(pl.x), j: nx, x: pl.x, z: gz(nx), dist };
  }
  function drive(dist) {
    for (let guard = 0; dist > 1e-6 && guard < 8; guard++) {
      if (pl.stopped) {
        const i = nI(pl.x), j = nJ(pl.z);
        if (pl.want && W.valid(i, j, pl.want)) { pl.turn = null; pl.d = pl.want; pl.want = null; pl.stopped = false; onTurned('turn'); } else return;
      }
      const d = pl.d, cur = d.x ? W.fx(pl.x) : W.fz(pl.z), s = d.x || d.z;
      const next = s > 0 ? Math.floor(cur + 1e-6) + 1 : Math.ceil(cur - 1e-6) - 1, to = Math.abs(d.x ? gx(next) - pl.x : gz(next) - pl.z);
      if (to > dist) { if (d.x) pl.x += d.x * dist; else pl.z += d.z * dist; return; }
      if (d.x) pl.x = gx(next); else pl.z = gz(next);
      dist -= to;
      const i = nI(pl.x), j = nJ(pl.z); pl.last = { x: pl.x, z: pl.z };
      if (pl.want && W.valid(i, j, pl.want)) {
        pl.turn = { x: pl.x, z: pl.z, din: pl.d, dout: pl.want };
        pl.d = pl.want; pl.want = null; pl.v *= .9; au('tone', 300, .04, 'triangle', .03); onTurned('turn');
      } else if (!W.valid(i, j, pl.d)) { pl.stopped = true; pl.v = 0; pl.turn = null; return; }
    }
  }
  /* visual target: logical position, arced through corners (logic stays on the grid) */
  function visualTarget() {
    let tx = pl.x, tz = pl.z, hx = pl.d.x, hz = pl.d.z, N = null, din, dout, u = -1;
    if (!pl.stopped && pl.want && !same(pl.want, pl.d) && !opp(pl.want, pl.d)) {
      const n = nextNode();
      if (n.dist < ARC && W.inB(n.i, n.j) && W.valid(n.i, n.j, pl.want)) { N = n; din = pl.d; dout = pl.want; u = (ARC - n.dist) / (2 * ARC); }
    }
    if (u < 0 && pl.turn && same(pl.turn.dout, pl.d)) {
      const since = Math.hypot(pl.x - pl.turn.x, pl.z - pl.turn.z);
      if (since < ARC) { N = pl.turn; din = pl.turn.din; dout = pl.turn.dout; u = .5 + since / (2 * ARC); } else pl.turn = null;
    }
    if (u >= 0) {
      const ax = N.x - din.x * ARC, az = N.z - din.z * ARC, bx = N.x + dout.x * ARC, bz = N.z + dout.z * ARC, a = (1 - u) * (1 - u), b = 2 * u * (1 - u), c = u * u;
      tx = a * ax + b * N.x + c * bx; tz = a * az + b * N.z + c * bz;
      hx = din.x * (1 - u) + dout.x * u; hz = din.z * (1 - u) + dout.z * u;
    }
    return [tx, tz, Math.atan2(hx, hz)];
  }

  /* ---------- simulation step (fixed 60Hz) ---------- */
  function stepPlayer() {
    const base = (L.base + Math.min(cops.length * .06, 1.4)) * waveMul;
    let target = base * (pl.nitroT > 0 ? NITRO_MUL : 1);
    if (!pl.stopped) {
      const n = nextNode();
      const turning = pl.want && W.inB(n.i, n.j) && W.valid(n.i, n.j, pl.want);
      if (!turning && !(W.inB(n.i, n.j) && W.valid(n.i, n.j, pl.d))) target = Math.min(target, Math.sqrt(2 * 16 * n.dist) + .6);
    }
    const v0 = pl.v, k = target > pl.v ? (pl.nitroT > 0 ? 10 : 6) : 5;
    pl.v += (target - pl.v) * (1 - Math.exp(-k * STEP));
    drive(pl.v * STEP);
    pl.acc += ((pl.v - v0) / STEP - pl.acc) * .15;
    recPush(pl.x, pl.z);
    /* visual */
    const [tx, tz, thd] = visualTarget();
    if (Math.hypot(tx - pl.tx, tz - pl.tz) > pl.v * STEP * 2 + .03) { pl.ox += pl.tx - tx; pl.oz += pl.tz - tz; }
    const dec = Math.exp(-STEP * 14); pl.ox *= dec; pl.oz *= dec;
    pl.tx = tx; pl.tz = tz;
    pl.pvx = pl.vx; pl.pvz = pl.vz; pl.pvhd = pl.vhd;
    pl.vx = tx + pl.ox; pl.vz = tz + pl.oz;
    if (!pl.stopped || pl.v > .05) {
      const da = angTo(pl.vhd, thd) + pl.spin; pl.spin = 0;
      pl.vhd += da * Math.min(1, STEP * 16);
    }
  }
  function stepCops(live) {
    for (const c of cops) {
      c.ox = c.x; c.oz = c.z;
      c.i += c.d; if (c.i >= c.n - 1) { c.i = c.n - 1; c.d = -1; } else if (c.i <= 0) { c.i = 0; c.d = 1; }
      c.x = c.px[c.i]; c.z = c.pz[c.i];
      if (!live || st - c.born < c.grace) continue;
      const dd = Math.hypot(c.x - pl.x, c.z - pl.z);
      if (dd < HIT) { bust(c); return; }
      if (dd < NEAR) c.near = true;
      else if (c.near && dd > NEAR_OUT) { c.near = false; closeShave(c); }
    }
  }
  function closeShave(c) {
    closes++; money += 50; shake = Math.max(shake, .08);
    floatAt(pl.x, pl.z, 'Close shave +$50', '#ff8a92', 20);
    au('whoosh', panOf(c.x, c.z) - panOf(pl.x, pl.z)); buzz(12);
    sparks.burst((pl.x + c.x) / 2, (pl.z + c.z) / 2, '#ffd0d4', 10, 2.5, 3, .6);
  }
  function stepHeli() {
    if (heat >= 3) {
      if (!heli.on) {
        heli.on = true; heli.fade = 0; heli.spotT = 0; heli.spotted = false;
        const ex = M.NX * S / 2 + 4; heli.x = pl.x < 0 ? ex : -ex; heli.z = -(M.NZ * S / 2 + 3);
        au('chopperIn');
        if (!heliHinted) { heliHinted = true; if (tut < 0 || tut >= 5) hint('Chopper overhead! Stay in its light 1.5s and new cops go live twice as fast. Outrun it.', 5); }
      }
      heli.fade = Math.min(1, heli.fade + STEP * .8);
      const dx = pl.x - heli.x, dz = pl.z - heli.z, d = Math.hypot(dx, dz), sp = Math.min(d * 1.3, .74 * L.base * waveMul) * STEP;
      if (d > 1e-4) { heli.x += dx / d * Math.min(sp, d); heli.z += dz / d * Math.min(sp, d); }
      const inside = d < 1.05 && heli.fade > .9;
      heli.spotT = inside ? Math.min(SPOT_TIME + .5, heli.spotT + STEP) : Math.max(0, heli.spotT - STEP * 1.5);
      const was = heli.spotted; heli.spotted = heli.spotT >= SPOT_TIME;
      if (heli.spotted && !was) { floatAt(pl.x, pl.z, 'SPOTTED', '#ff6070', 24); au('spotted'); ui('flash', '255,80,90', .14); buzz(20); }
      if (!heli.spotted && was && heli.spotT < SPOT_TIME * .5) { floatAt(pl.x, pl.z, 'Lost them', '#cfe0ff', 18); heli.spotT = 0; }
    } else { heli.on = false; heli.spotT = 0; heli.spotted = false; heli.fade = Math.max(0, heli.fade - STEP); }
  }
  function updateHeat() {
    const h = heatOf(cops.length);
    if (h !== heat) {
      heat = h;
      const ly = heat <= 1 ? 1 : heat === 2 ? 2 : heat === 3 ? 3 : 4;
      if (ly !== layer) { layer = ly; au('setLayer', ly); }
      if (heat > heatShown && heat >= 2 && state === 'play') {
        heatShown = heat;
        ui('banner', 'HEAT ' + '★'.repeat(heat), heat === 3 ? 'Chopper in the air — avoid the searchlight' : heat >= 5 ? 'Every unit in the city' : 'More units on your tail', 1100);
        au('heatUp', heat);
      }
    }
  }
  function step() {
    st += STEP; segT += STEP; lvT += STEP;
    pl.cd = Math.max(0, pl.cd - STEP); pl.nitroT = Math.max(0, pl.nitroT - STEP);
    stepPlayer();
    stepCops(true); if (state !== 'play') return;
    stepHeli();
    if (Math.hypot(item.x - pl.x, item.z - pl.z) < .58) { collect(); if (state !== 'play') return; }
    if (jewel) {
      jewel.t += STEP;
      if (Math.hypot(jewel.x - pl.x, jewel.z - pl.z) < .62) grabJewel();
      else if (jewel.t >= jewel.life) { smoke.burst(jewel.x, jewel.z, '#5a4f6a', 8, 1, 1.5, 1); sparks.burst(jewel.x, jewel.z, '#ff6ad5', 8, 1.2, 2, .5); jewel = null; jewelG.visible = jewelRing.visible = false; au('jewelLost'); }
    }
    if (tut === 3 && cops.length >= 2) { tut = 4; hint(window.matchMedia && window.matchMedia('(pointer:fine)').matches ? 'Tap or press Space for nitro' : 'Tap for nitro'); }
    updateHeat();
  }

  /* ---------- events ---------- */
  function collect() {
    const quick = segT < L.quick, it = item;
    if (it.kind === 'exit') { win(); return; }
    if (it.kind === 'badge') {
      const gone = cops.slice(0, Math.min(3, cops.length));
      for (const c of gone) { sparks.burst(c.x, c.z, '#3d8bff', 26, 3); spawnRing(c.x, c.z, '#3d8bff', .6, .3, 1.8, .8); }
      removeCops(gone);
      money += 150; floatAt(it.x, it.z, 'Off shift! +$150', '#7fb2ff', 24);
      ui('flash', '61,123,255', .22); au('badge'); buzz(25);
      updateHeat();
    } else {
      heists++;
      const nc = spawnRouteCop();
      streak = quick ? Math.min(streak + 1, 5) : 0; bestStreak = Math.max(bestStreak, streak);
      const m = quick ? streak + 1 : 1, v = 100 * m; money += v;
      floatAt(it.x, it.z, (quick ? 'Clean ×' + m + ' ' : '') + '+' + HT.fmt(v), '#ffc23d', quick ? 22 + m * 2 : 22);
      au('cash', streak, quick);
      buzz(quick ? 18 : 10);
      sparks.burst(it.x, it.z, '#ffc23d', 30 + m * 6, 3.5, 6);
      spawnRing(it.x, it.z, '#ffc23d', .5, .3, 1.6 + m * .2, .9);
      ui('flash', '255,194,61', .06 + m * .02); shake = Math.max(shake, .05 + m * .02);
      if (L.goal === Infinity && heists % 8 === 0) {
        waves++; waveMul = Math.pow(1.04, waves);
        ui('banner', 'HEAT WAVE', 'The city runs hotter — speed +' + Math.round((waveMul - 1) * 100) + '%', 1500);
        ui('flash', '255,120,40', .25); au('stinger', 'wave'); buzz(30);
      }
      if (tut === 1 && nc) { tut = 2; state = 'tutpause'; tutPauseT = 0; highlightCop = nc; hint('That route you just drove? A cop drives it now. Forever.'); }
      else if (tut === 1) { tut = 3; }
      maybeJewel();
    }
    rec = newRec(); segT = 0;
    if (heists >= L.goal && it.kind !== 'exit') {
      placeItem('exit'); floatAt(item.x, item.z, 'Safehouse', '#5ef0a0', 22);
      au('safehouse');
      ui('banner', 'Safehouse open!', 'Get there — follow the green beam', 1300);
      if (jewel) { jewel = null; jewelG.visible = jewelRing.visible = false; }
      if (tut >= 0) { tut = 6; hint('Safehouse is open — get there!'); }
      return;
    }
    const badgeEvery = L.goal === Infinity ? 6 : 4;
    placeItem(it.kind === 'cash' && heists % badgeEvery === 0 && cops.length >= 3 ? 'badge' : 'cash');
  }
  function grabJewel() {
    money += 500;
    floatAt(jewel.x, jewel.z, 'BIG SCORE +$500', '#ff9ae6', 28);
    sparks.burst(jewel.x, jewel.z, '#7ff0ff', 40, 4, 7); sparks.burst(jewel.x, jewel.z, '#ff6ad5', 30, 3, 6);
    spawnRing(jewel.x, jewel.z, '#ff6ad5', .7, .3, 2.6, 1);
    au('jewel');
    ui('flash', '255,106,213', .2); buzz([15, 30, 15]); shake = Math.max(shake, .12);
    jewel = null; jewelG.visible = jewelRing.visible = false;
  }
  function saveTut() { if (tut >= 0 && !HT.save.tut) HT.save.tut = true; }
  function bust(c) {
    if (state !== 'play') return;
    state = 'busting'; stateT = 0; timeScale = .25; shake = .55;
    crash = { kind: 'bust', x: (pl.x + c.x) / 2, z: (pl.z + c.z) / 2, cop: c };
    pl.spinRate = (Math.random() < .5 ? -1 : 1) * 9;
    sparks.burst(crash.x, crash.z, '#ff3344', 40, 4); sparks.burst(crash.x, crash.z, '#3d7bff', 40, 4); sparks.burst(crash.x, crash.z, '#ffe0a0', 24, 5, 6, .6);
    smoke.burst(crash.x, crash.z, '#3a3d48', 14, 1.2, 1.5, 1.6);
    spawnRing(crash.x, crash.z, '#ff3344', .8, .3, 3, 1);
    ui('flash', '255,51,68', .45);
    au('engineOff'); au('crash'); au('siren', 2, panOf(c.x, c.z)); au('stinger', 'busted');
    buzz([40, 60, 40, 60, 80]); hint(null);
    if (tut >= 2) saveTut();
    const endless = lvl < 0, nb = endless && money > (HT.save.best || 0);
    if (nb) HT.save.best = money;
    HT.save.cash = (HT.save.cash || 0) + money;
    try { HT.persist(); } catch (e) { }
    if (nb && money > 0) au('stinger', 'record', 1.3);
    crash.stats = { money, heists, goal: L.goal, time: +lvT.toFixed(1), closes, bestStreak, caughtBy: c.label || '', level: lvl, endless, newBest: nb && money > 0, best: HT.save.best || 0 };
  }
  function win() {
    state = 'clearing'; stateT = 0;
    const stars = 1 + (money >= L.cash ? 1 : 0) + (lvT <= L.par ? 1 : 0);
    ui('flash', '94,240,160', .3);
    sparks.burst(pl.x, pl.z, '#5ef0a0', 50, 4, 7); sparks.burst(pl.x, pl.z, '#ffc23d', 40, 4, 7);
    spawnRing(pl.x, pl.z, '#5ef0a0', .9, .3, 3.5, 1);
    au('stinger', 'clear');
    buzz([20, 30, 20, 30, 60]); au('engineOff'); hint(null);
    loot.visible = ring.visible = false;
    jewel = null; jewelG.visible = jewelRing.visible = false;
    for (const c of cops) c.leaving = true;
    saveTut();
    if (lvl >= 0) {
      HT.save.stars[lvl] = Math.max(HT.save.stars[lvl] || 0, stars);
      HT.save.open = Math.max(HT.save.open || 1, Math.min(HT.LEVELS.length, lvl + 2));
    }
    HT.save.cash = (HT.save.cash || 0) + money;
    try { HT.persist(); } catch (e) { }
    crash = { kind: 'clear', x: pl.x, z: pl.z, stats: { money, time: +lvT.toFixed(1), par: L.par, cashTarget: L.cash, stars, level: lvl, name: L.name, last: lvl === HT.LEVELS.length - 1, closes, bestStreak } };
  }

  /* ---------- input wiring ---------- */
  const active = () => HT.mode === 'game' && !paused && (state === 'play' || state === 'intro' || state === 'tutpause');
  function listen() {
    if (listening || !HT.renderer) return; listening = true;
    const el = HT.renderer.domElement;
    el.addEventListener('pointerdown', e => {
      if (!active()) return;
      e.preventDefault();
      ptr = { id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t0: performance.now(), swiped: false, maxD: 0 };
      try { el.setPointerCapture(e.pointerId); } catch (_) { }
    });
    el.addEventListener('pointermove', e => {
      if (!ptr || e.pointerId !== ptr.id) return;
      if (e.pointerType === 'mouse' && !e.buttons) { ptr = null; return; }
      if (!active()) { ptr = null; return; }
      ptr.maxD = Math.max(ptr.maxD, Math.hypot(e.clientX - ptr.sx, e.clientY - ptr.sy));
      const dx = e.clientX - ptr.x, dy = e.clientY - ptr.y;
      if (Math.hypot(dx, dy) > 22) {
        ptr.swiped = true;
        setWant(Math.abs(dx) > Math.abs(dy) ? { x: Math.sign(dx), z: 0 } : { x: 0, z: Math.sign(dy) });
        ptr.x = e.clientX; ptr.y = e.clientY;
      }
    });
    el.addEventListener('pointerup', e => {
      if (!ptr || e.pointerId !== ptr.id) return;
      const tap = !ptr.swiped && performance.now() - ptr.t0 < 250 && ptr.maxD < 12; ptr = null;
      if (!tap || !active()) return;
      if (state === 'intro') stateT = Math.max(stateT, introLen); else nitro();
    });
    el.addEventListener('pointercancel', () => { ptr = null; });
    const KD = { arrowup: { x: 0, z: -1 }, w: { x: 0, z: -1 }, arrowdown: { x: 0, z: 1 }, s: { x: 0, z: 1 }, arrowleft: { x: -1, z: 0 }, a: { x: -1, z: 0 }, arrowright: { x: 1, z: 0 }, d: { x: 1, z: 0 } };
    window.addEventListener('keydown', e => {
      if (!active()) return;
      const k = (e.key || '').toLowerCase();
      if (KD[k]) { e.preventDefault(); setWant(KD[k]); return; }
      if (k === ' ' || k === 'spacebar') { e.preventDefault(); if (e.repeat) return; if (state === 'intro') stateT = Math.max(stateT, introLen); else nitro(); return; }
      if (k === 'escape') { e.preventDefault(); if (HT.ui && typeof HT.ui.pause === 'function') HT.ui.pause(); }
    });
  }

  /* ---------- camera ---------- */
  function playPose(out) {
    const n = cops.length, na = pl ? clamp(pl.nitroT / .25, 0, 1) * (pl.nitroT > 0 ? 1 : 0) : 0;
    const px = pl ? carRoot.position.x : 0, pz = pl ? carRoot.position.z : 0;
    const zoom = 1 + .045 * Math.min(n, 5), v = view(), asp = v.w / Math.max(1, v.h);
    const halfW = VIEW_W * zoom / 2 * Math.max(1, asp), hx = M.NX * S / 2, hz = M.NZ * S / 2;
    const mx = Math.max(0, hx - halfW + 1.0);
    out.lx = clamp(px + la.x, -mx, mx); out.ly = 0; out.lz = clamp(pz + la.z - .5, -hz + 1.5, hz - .5);
    out.dist = fitDist * zoom * (1 - .05 * na); out.elev = ELEV; out.yaw = 0; out.fov = FOV + 7 * na;
    return out;
  }
  const poseT = { lx: 0, ly: 0, lz: 0, dist: 0, elev: 0, yaw: 0, fov: 0 };
  function lerpPose(a, b, t, out) { for (const k of ['lx', 'ly', 'lz', 'dist', 'elev', 'fov']) out[k] = a[k] + (b[k] - a[k]) * t; out.yaw = a.yaw + angTo(a.yaw, b.yaw) * t; return out; }
  function updateCamera(rdt) {
    if (pl && state === 'play') { const k = 1 - Math.exp(-rdt * 1.6), sp = clamp(pl.v / 4, 0, 1.3); la.x += (pl.d.x * 1.5 * sp - la.x) * k; la.z += (pl.d.z * 2.3 * sp - la.z) * k; }
    if (state === 'intro') {
      const t = ease(clamp(stateT / introLen, 0, 1));
      lerpPose(camFrom, playPose(poseT), t, cam);
    } else {
      let target, rate = 3;
      if (crash && crash.kind === 'bust' && (state === 'busting' || state === 'ended')) {
        const t = ease(clamp(stateT / .85, 0, 1));
        target = { lx: crash.x, ly: 0, lz: crash.z, dist: fitDist * .6, elev: 1.0, yaw: .18 * t, fov: FOV - 4 };
        rate = 2 + 4 * t;
      } else if (state === 'clearing' || state === 'ended') {
        const t = clamp(stateT / 1.3, 0, 1);
        target = { lx: crash.x, ly: .2, lz: crash.z, dist: fitDist * .45, elev: .78, yaw: -.6 * t, fov: FOV + 4 };
        rate = 2.2;
      } else if (state === 'tutpause' && highlightCop) {
        playPose(poseT);
        const hx = highlightCop.px[0], hz = highlightCop.pz[0];
        target = Object.assign({}, poseT, { lx: poseT.lx + (hx - poseT.lx) * .25, lz: poseT.lz + (hz - poseT.lz) * .25, dist: poseT.dist * .93 });
        rate = 3;
      } else { target = playPose(poseT); rate = 4; }
      lerpPose(cam, target, 1 - Math.exp(-rdt * rate), cam);
      if (state === 'play') cam.fov += (target.fov - cam.fov) * Math.min(1, rdt * 8);
    }
    const ce = Math.cos(cam.elev);
    camera.position.set(cam.lx + Math.sin(cam.yaw) * ce * cam.dist, cam.ly + Math.sin(cam.elev) * cam.dist, cam.lz + Math.cos(cam.yaw) * ce * cam.dist);
    tmpV2.set(cam.lx, cam.ly, cam.lz);
    if (shake > 0) { const a = shake * shake * 1.6; camera.position.x += rand(-a, a); camera.position.y += rand(-a, a); camera.position.z += rand(-a, a) * .6; tmpV2.x += rand(-a, a) * .3; tmpV2.z += rand(-a, a) * .3; }
    camera.lookAt(tmpV2);
    moon.target.position.set(cam.lx, 0, cam.lz); moon.position.set(cam.lx - 7, 16, cam.lz + 5);
    if (Math.abs(camera.fov - cam.fov) > .01) { camera.fov = cam.fov; camera.updateProjectionMatrix(); }
    shake = Math.max(0, shake - rdt * 1.2);
  }

  /* ---------- per-frame visuals ---------- */
  function updateCar(dt, alpha) {
    if (!pl) return;
    const x = pl.pvx + (pl.vx - pl.pvx) * alpha, z = pl.pvz + (pl.vz - pl.pvz) * alpha;
    let hd = pl.pvhd + angTo(pl.pvhd, pl.vhd) * alpha;
    if (state === 'busting' || (state === 'ended' && crash && crash.cop)) { pl.spinRate = (pl.spinRate || 0) * Math.exp(-dt * 3); pl.crashSpin = (pl.crashSpin || 0) + pl.spinRate * dt; hd += pl.crashSpin; }
    else pl.crashSpin = 0;
    const prevHd = carRoot.userData.hd == null ? hd : carRoot.userData.hd;
    const yr = dt > 0 ? angTo(prevHd, hd) / dt : 0; carRoot.userData.hd = hd;
    pl.yawRate += (clamp(yr, -30, 30) - pl.yawRate) * Math.min(1, dt * 12);
    const slipT = clamp(pl.yawRate * .045, -.42, .42) * clamp(pl.v / 3, 0, 1);
    pl.slip += (slipT - pl.slip) * Math.min(1, dt * 10);
    carRoot.position.set(x, 0, z); carRoot.rotation.y = hd + pl.slip;
    carTilt.rotation.z = clamp(pl.yawRate * .016, -.13, .13);
    carTilt.rotation.x = clamp(-pl.acc * .012, -.07, .07);
    carTilt.position.y = pl.v > .5 ? Math.sin(rt * 31) * .004 : 0;
    carCall(carModel, 'tick', rt, dt, pl.v);
    /* skids + smoke */
    const ar = Math.abs(pl.yawRate), sk = (state === 'play' || state === 'busting') && pl.v > 1.6 && ar > 5.5;
    const ch = Math.cos(carRoot.rotation.y), sh = Math.sin(carRoot.rotation.y);
    const wheels = [[.19, -.3], [-.19, -.3]].map(([lx, lz]) => [x + lx * ch + lz * sh, z - lx * sh + lz * ch]);
    if (sk && pl.lastWheel) {
      const s = clamp((ar - 5.5) / 8, .25, .6);
      for (let q = 0; q < 2; q++) skid.add(pl.lastWheel[q][0], pl.lastWheel[q][1], wheels[q][0], wheels[q][1], .07, s);
      if (ar > 9 && Math.random() < .6) { const w = wheels[Math.random() < .5 ? 0 : 1]; smoke.emit(w[0], .12, w[1], rand(-.4, .4), rand(.3, .8), rand(-.4, .4), '#4a4f5e', rand(.6, 1.1)); }
    }
    pl.lastWheel = sk ? wheels : null;
    /* nitro trail + speed lines */
    if (pl.nitroT > 0 && state === 'play') {
      const fx = Math.sin(hd), fz = Math.cos(hd);
      if (Math.random() < .8) sparks.emit(x - fx * .45 + rand(-.06, .06), .16, z - fz * .45 + rand(-.06, .06), -fx * rand(.5, 1.5), rand(.2, .8), -fz * rand(.5, 1.5), Math.random() < .5 ? '#5ef0ff' : '#b8f8ff', rand(.25, .5));
      for (let q = 0; q < 2; q++) if (Math.random() < .7) { const side = rand(-.9, .9); lines.emit(x + fz * side + fx * rand(-.2, 1.2), rand(.08, .6), z - fx * side + fz * rand(-.2, 1.2), fx, fz, rand(.4, .9), 7); }
    }
  }
  function updateCops(dt, alpha) {
    const live = state === 'play';
    for (const c of cops.slice()) {
      const x = c.ox + (c.x - c.ox) * alpha, z = c.oz + (c.z - c.oz) * alpha;
      c.mesh.position.set(x, 0, z);
      const j = clamp(c.i + c.d * 4, 0, c.n - 1), hx = c.px[j] - c.x, hz = c.pz[j] - c.z;
      if (Math.abs(hx) + Math.abs(hz) > .01) c.hd += angTo(c.hd, Math.atan2(hx, hz)) * Math.min(1, dt * 14);
      c.mesh.rotation.y = c.hd;
      const sp = live || state === 'intro' ? Math.hypot(c.x - c.ox, c.z - c.oz) / STEP : 0;
      carCall(c.mesh, 'tick', rt, dt, sp);
      const spawning = st - c.born < c.grace;
      let op = spawning ? .35 + .25 * Math.sin(rt * 20) : 1, lop = c.baseOp;
      if (spawning) lop = c.baseOp * (.6 + .6 * Math.abs(Math.sin(rt * 8)));
      if (c === highlightCop && state === 'tutpause') { lop = .45 + .35 * Math.abs(Math.sin(rt * 6)); op = 1; }
      if (c.leaving) { c.fade = (c.fade == null ? 1 : c.fade) - dt * 1.6; op = Math.max(0, c.fade); lop = c.baseOp * op; if (c.fade <= 0) { sparks.burst(c.x, c.z, c.color, 8, 1.5, 2, .5); removeCops([c]); continue; } }
      if (Math.abs(op - c.op) > .02 || (op === 1 && c.op !== 1)) { carCall(c.mesh, 'setOpacity', op); c.op = op; }
      c.line.material.opacity = lop;
      const lu = c.line.userData;
      if (c === highlightCop && state === 'tutpause') c.line.geometry.setDrawRange(0, Infinity);
      else { const k = lu.ki[clamp(c.i, 0, c.n - 1)], s0 = c.d > 0 ? Math.max(0, k - 1) : Math.max(0, k - ROUTE_AHEAD), s1 = c.d > 0 ? Math.min(lu.segs, k + ROUTE_AHEAD) : Math.min(lu.segs, k + 1); c.line.geometry.setDrawRange(s0 * 6, Math.max(0, s1 - s0) * 6); }
    }
  }
  function updateItems(dt) {
    if (item && loot.visible) {
      item.t += dt;
      const s = Math.min(1, item.t * 4);
      loot.scale.setScalar(Math.max(.01, s * (1 + .3 * Math.sin(s * Math.PI))));
      loot.position.set(item.x, Math.sin(rt * 3) * .05, item.z);
      loot.userData.cash.rotation.y += dt * 2; loot.userData.badge.rotation.y += dt * 2.4; loot.userData.lg.material.opacity = (item.kind === 'cash' ? .32 : .7) + (item.kind === 'cash' ? .12 : .25) * Math.sin(rt * 5);
      ring.position.set(item.x, .04, item.z);
      if (item.kind === 'cash' && state !== 'intro') {
        const q = Math.max(0, 1 - segT / L.quick); ring.visible = q > 0;
        ring.geometry.setDrawRange(0, Math.ceil(q * 48) * 6); ring.material.opacity = .9; ring.scale.setScalar(1);
      } else if (item.kind === 'exit') {
        ring.visible = true; ring.geometry.setDrawRange(0, Infinity); ring.material.opacity = .55 + .3 * Math.sin(rt * 6); ring.scale.setScalar(1 + .15 * Math.sin(rt * 3));
      } else { ring.visible = item.kind === 'badge'; ring.geometry.setDrawRange(0, Infinity); ring.material.opacity = .5; ring.scale.setScalar(1); }
    }
    if (jewel) {
      const s = Math.min(1, jewel.t * 4); jewelG.scale.setScalar(Math.max(.01, s * (1 + .3 * Math.sin(s * Math.PI))));
      jewelG.position.set(jewel.x, Math.sin(rt * 4) * .06, jewel.z);
      jewelG.userData.gem.rotation.y += dt * 3;
      const left = Math.max(0, 1 - jewel.t / jewel.life), urgent = left < .35;
      jewelRing.position.set(jewel.x, .04, jewel.z);
      jewelRing.geometry.setDrawRange(0, Math.ceil(left * 48) * 6);
      jewelRing.material.opacity = urgent ? .5 + .5 * Math.abs(Math.sin(rt * 12)) : .9;
      jewelG.userData.jg.material.opacity = urgent ? .5 + .5 * Math.abs(Math.sin(rt * 12)) : .9;
    }
  }
  function updateArrows() {
    arrow.visible = false; exitArrows.forEach(a => { a.visible = false; });
    if (!pl || !(state === 'play' || state === 'intro' || state === 'tutpause')) return;
    const place = (a, x, z, d, off, y) => { a.position.set(x + d.x * off, y || .06, z + d.z * off); a.rotation.set(-Math.PI / 2, Math.atan2(-d.x, -d.z), 0); a.visible = true; };
    const n = nextNode();
    if (pl.want) {
      let i = n.i, j = n.j;
      for (let k = 0; k < 14 && W.inB(i, j); k++) {
        if (W.valid(i, j, pl.want)) { place(arrow, gx(i), gz(j), pl.want, .55, .07); arrow.material.opacity = .65 + .3 * Math.sin(rt * 9); arrow.scale.setScalar(1 + .08 * Math.sin(rt * 9)); return; }
        if (pl.stopped || !W.valid(i, j, pl.d)) break;
        i += pl.d.x; j += pl.d.z;
      }
    }
    if (W.inB(n.i, n.j) && !W.valid(n.i, n.j, pl.d) && (pl.stopped || n.dist < S * .9)) {
      let q = 0;
      for (const d of DIRS) if (W.valid(n.i, n.j, d) && (pl.stopped || !opp(d, pl.d))) { const a = exitArrows[q++]; place(a, n.x, n.z, d, .5); a.material.opacity = .3 + .25 * Math.abs(Math.sin(rt * 5)); }
    }
  }
  function updateHeliVisual(dt) {
    const show = heli && heli.fade > 0 && (state === 'play' || state === 'tutpause' || state === 'busting');
    heliG.visible = !!show; if (!show) return;
    const f = heli.fade, hx = heli.x - 1.6, hy = 9, hz = heli.z + 2.6, sw = Math.sin(rt * .7) * .15;
    heliPool.position.set(heli.x + sw, .04, heli.z);
    const spot = clamp(heli.spotT / SPOT_TIME, 0, 1);
    heliPool.material.color.setRGB(.86 + .14 * spot, .91 - .5 * spot, 1 - .55 * spot);
    heliPool.material.opacity = (.32 + .12 * spot + (heli.spotted ? .1 * Math.sin(rt * 14) : 0)) * f;
    const pulse = 2.8 * (1 + .04 * Math.sin(rt * (4 + spot * 10))); heliPool.scale.set(pulse, pulse, 1);
    tmpV.set(hx, hy, hz); tmpV2.set(heli.x + sw, 0, heli.z);
    const len = tmpV.distanceTo(tmpV2);
    heliCone.position.copy(tmpV).add(tmpV2).multiplyScalar(.5); heliCone.scale.set(1, len, 1);
    heliCone.quaternion.setFromUnitVectors(UP, tmpV.sub(tmpV2).normalize());
    heliCone.material.opacity = .07 * f; heliCone.material.color.copy(heliPool.material.color);
    heliLights[0].position.set(hx - .3, hy + .1, hz); heliLights[0].material.opacity = (Math.sin(rt * 6) > .6 ? 1 : .1) * f;
    heliLights[1].position.set(hx + .3, hy, hz); heliLights[1].material.opacity = (Math.sin(rt * 6 + 2) > .8 ? 1 : .05) * f;
    heliLights[2].position.set(hx, hy - .2, hz); heliLights[2].material.opacity = .8 * f;
  }
  function pushHud() {
    if (!pl) return;
    const d = money - shown; shown = Math.abs(d) < 1 ? money : shown + d * Math.min(1, .16) + Math.sign(d);
    if ((d > 0 && shown > money) || (d < 0 && shown < money)) shown = money;
    const exit = item && item.kind === 'exit';
    let goal;
    if (lvl < 0) goal = 'Heists ' + heists + (waves ? ' · Wave ' + (waves + 1) : '');
    else if (exit || state === 'clearing') goal = 'Get to the safehouse!';
    else goal = 'Heists ' + heists + '/' + L.goal + ' · ' + Math.floor(lvT) + 's';
    ui('hud', {
      money: Math.round(shown), heat, goal, goalExit: !!exit, mult: streak ? '×' + (streak + 1) + ' streak' : '',
      nitro: pl.nitroT > 0 ? pl.nitroT / NITRO_T : 1 - pl.cd / NITRO_CD, nitroActive: pl.nitroT > 0,
      label: lvl < 0 ? 'Endless · Record ' + HT.fmt(Math.max(HT.save.best || 0, money)) : 'Level ' + (lvl + 1) + ' · ' + L.name,
      helicopter: !!(heli && heli.on)
    });
  }

  /* ---------- positional audio (siren of nearest live cop, chopper rotor) ---------- */
  const panV = new THREE.Vector3();
  function panOf(x, z) { if (!camera) return 0; panV.set(x, .3, z).project(camera); return clamp(panV.x, -1, 1) || 0; }
  function audioScene() {
    let best = null, bd = 1e9;
    for (const c of cops) { if (c.leaving || st - c.born < c.grace) continue; const d = Math.hypot(c.x - pl.x, c.z - pl.z); if (d < bd) { bd = d; best = c; } }
    au('copNear', best ? bd : null, best ? panOf(best.x, best.z) : 0);
    if (heli && heli.on && heli.fade > 0) { const d = Math.hypot(heli.x - pl.x, heli.z - pl.z); au('chopper', heli.fade * (heli.spotted ? 1 : .45 + .4 * clamp(1 - d / 8, 0, 1)), panOf(heli.x, heli.z)); }
    else au('chopper', 0);
  }

  /* ---------- main update ---------- */
  function update(dt) {
    if (!scene || paused || state === 'idle') return;
    dt = Math.min(dt || 0, 1 / 20);
    rt += dt; stateT += dt;
    const sdt = dt * timeScale;
    if (hintT > 0) { hintT -= dt; if (hintT <= 0) { hintT = 0; ui('hint', null); } }

    if (state === 'intro') {
      if (stateT >= introLen) { state = 'play'; stateT = 0; acc = 0; au('engineOn'); au('go'); if (tut === 0) hint('Swipe to turn at the next junction'); }
    } else if (state === 'tutpause') {
      tutPauseT += dt;
      if (tutPauseT >= 1.2) { state = 'play'; acc = 0; tut = 3; hintT = 3.5; }
    } else if (state === 'play') {
      acc += dt;
      while (acc >= STEP && state === 'play') { step(); acc -= STEP; }
      if (state !== 'play') acc = 0;
    } else if (state === 'busting') {
      if (stateT > .8) timeScale = Math.min(1, timeScale + dt * 2);
      if (stateT > 1.15 && !resultDone) { resultDone = true; state = 'ended'; ui('busted', crash.stats); }
    } else if (state === 'clearing') {
      pl.v *= Math.exp(-dt * 6);
      if (stateT > 1.4 && !resultDone) { resultDone = true; state = 'ended'; ui('cleared', crash.stats); }
    }
    const alpha = state === 'play' ? clamp(acc / STEP, 0, 1) : 1;

    updateCar(sdt, alpha);
    updateCops(sdt, alpha);
    updateItems(sdt);
    updateArrows();
    updateHeliVisual(sdt);
    sparks.update(sdt); smoke.update(sdt); lines.update(sdt); skid.update(sdt); updateRings(sdt);
    if (rain && rain.tick) rain.tick(sdt, cam.lx, cam.lz + 2);
    if (city && city.userData.tick) city.userData.tick(sdt);
    updateCamera(dt);
    if (state === 'play' && (engT += dt) > .05) { engT = 0; au('engineSet', pl.v, pl.nitroT > 0); audioScene(); }
    pushHud();
    drawMinimap(alpha);
  }

  /* ---------- mini-map (bottom-left HUD): streets cached per city, live dots for player, cops, loot ---------- */
  const MM = { el: null, ctx: null, base: null, key: null, w: 0, h: 0, sc: 1, x0: 0, z0: 0, pad: 6, dpr: 1 };
  function mmSetup() {
    if (!MM.el) { MM.el = document.getElementById('mmap'); if (!MM.el) return false; MM.ctx = MM.el.getContext('2d'); }
    if (MM.key === city && MM.base) return true;
    const x0 = gx(0), x1 = gx(M.NX), z0 = gz(0), z1 = gz(M.NZ), ww = x1 - x0, wh = z1 - z0;
    const maxW = 104, maxH = 132, pad = MM.pad, sc = Math.min((maxW - pad * 2) / ww, (maxH - pad * 2) / wh);
    MM.w = Math.round(ww * sc + pad * 2); MM.h = Math.round(wh * sc + pad * 2); MM.sc = sc; MM.x0 = x0; MM.z0 = z0;
    const dpr = MM.dpr = Math.min(window.devicePixelRatio || 1, 3);
    MM.el.width = MM.w * dpr; MM.el.height = MM.h * dpr; MM.el.style.width = MM.w + 'px'; MM.el.style.height = MM.h + 'px';
    const b = MM.base = document.createElement('canvas'); b.width = MM.el.width; b.height = MM.el.height;
    const g = b.getContext('2d'); g.scale(dpr, dpr);
    const P = (x, z) => [pad + (x - x0) * sc, pad + (z - z0) * sc];
    const av = M.avenues || {}, ais = av.is || [], ajs = av.js || [], al = av.alleySet || new Set();
    if (M.river >= 0) {
      const a = P(x0, gz(M.river)), c = P(x1, gz(M.river + 1));
      g.fillStyle = 'rgba(40,120,200,.35)'; g.fillRect(0, a[1] + (c[1] - a[1]) * .3, MM.w, (c[1] - a[1]) * .4);
    }
    g.lineCap = 'round';
    const edge = (e, i1, j1, i2, j2) => {
      if (M.closed.has(e)) return;
      const ave = e[0] === 'v' ? ais.indexOf(i1) >= 0 : ajs.indexOf(j1) >= 0, alley = al.has(e);
      g.strokeStyle = ave ? 'rgba(150,220,255,.75)' : alley ? 'rgba(150,170,200,.28)' : 'rgba(150,180,220,.5)';
      g.lineWidth = ave ? 3 : alley ? 1 : 1.8;
      const a = P(gx(i1), gz(j1)), c = P(gx(i2), gz(j2));
      g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(c[0], c[1]); g.stroke();
    };
    for (let i = 0; i < M.NX; i++) for (let j = 0; j <= M.NZ; j++) edge('h' + i + ',' + j, i, j, i + 1, j);
    for (let i = 0; i <= M.NX; i++) for (let j = 0; j < M.NZ; j++) edge('v' + i + ',' + j, i, j, i, j + 1);
    MM.key = city;
    return true;
  }
  function drawMinimap(alpha) {
    if (!city || !pl || !mmSetup()) return;
    const g = MM.ctx, pad = MM.pad, sc = MM.sc, dpr = MM.dpr;
    const P = (x, z) => [Math.max(3, Math.min(MM.w - 3, pad + (x - MM.x0) * sc)), Math.max(3, Math.min(MM.h - 3, pad + (z - MM.z0) * sc))];
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, MM.el.width, MM.el.height); g.drawImage(MM.base, 0, 0);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const dot = (x, z, r, col, glow) => { const p = P(x, z); g.shadowColor = col; g.shadowBlur = glow || 0; g.fillStyle = col; g.beginPath(); g.arc(p[0], p[1], r, 0, 6.2832); g.fill(); g.shadowBlur = 0; return p; };
    const pulse = .5 + .5 * Math.sin(rt * 6);
    if (item) {
      const col = item.kind === 'badge' ? '#3d8bff' : item.kind === 'exit' ? '#5ef0a0' : '#ffc23d';
      const p = dot(item.x, item.z, item.kind === 'exit' ? 3.6 : 3, col, 8);
      g.strokeStyle = col; g.globalAlpha = 1 - pulse * .8; g.lineWidth = 1.2; g.beginPath(); g.arc(p[0], p[1], 4 + pulse * 4, 0, 6.2832); g.stroke(); g.globalAlpha = 1;
    }
    if (jewel) dot(jewel.x, jewel.z, 3, '#ff6ad5', 8);
    for (const c of cops) {
      const x = c.ox + (c.x - c.ox) * alpha, z = c.oz + (c.z - c.oz) * alpha;
      g.globalAlpha = c.leaving ? Math.max(0, c.fade == null ? 1 : c.fade) : st - c.born < c.grace ? .5 : 1;
      dot(x, z, 2.6, Math.sin(rt * 9 + c.born * 3) > 0 ? '#ff3b4e' : '#3d7bff', 5);
    }
    g.globalAlpha = 1;
    if (heli && heli.on) {
      const p = P(heli.x, heli.z); g.strokeStyle = '#ff3df0'; g.lineWidth = 1.4; g.globalAlpha = .55 + .45 * pulse;
      g.beginPath(); g.arc(p[0], p[1], 5, 0, 6.2832); g.stroke(); g.globalAlpha = 1;
    }
    const px = pl.pvx != null ? pl.pvx + (pl.vx - pl.pvx) * alpha : pl.x, pz = pl.pvz != null ? pl.pvz + (pl.vz - pl.pvz) * alpha : pl.z;
    const hd = pl.vhd != null ? pl.vhd : 0, p = P(px, pz), fx = Math.sin(hd), fz = Math.cos(hd);
    g.save(); g.translate(p[0], p[1]); g.rotate(Math.atan2(fz, fx) - Math.PI / 2);
    g.shadowColor = '#00f0ff'; g.shadowBlur = 8; g.fillStyle = '#e8fdff'; g.strokeStyle = '#00f0ff'; g.lineWidth = 1.2;
    g.beginPath(); g.moveTo(0, 5); g.lineTo(3.6, -3.4); g.lineTo(0, -1.6); g.lineTo(-3.6, -3.4); g.closePath(); g.fill(); g.stroke();
    g.restore();
  }

  /* ---------- lifecycle ---------- */
  function begin(fast) {
    reset();
    la.x = 0; la.z = 0; state = 'intro'; stateT = 0; introLen = fast ? .9 : 1.6; paused = false;
    const f = pl.d, cx = gx(M.start.i), cz = gz(M.start.j);
    Object.assign(camFrom, { lx: cx + f.x * 2.6, ly: .35, lz: cz + f.z * 2.6, dist: fast ? 6 : 3.4, elev: fast ? .55 : .3, yaw: Math.atan2(-f.x, -f.z), fov: 52 });
    Object.assign(cam, camFrom);
    updateCar(0, 1); updateCamera(0);
    const sub = lvl < 0 ? 'No safehouse. How long can you last?' : 'Pull ' + L.goal + ' heists, then reach the safehouse';
    ui('banner', lvl < 0 ? L.name : 'Level ' + (lvl + 1) + ' · ' + L.name, sub, fast ? 1000 : 1800);
    au('setLayer', 1); au('intro', introLen);
    pushHud();
  }
  function start(k) {
    init(); listen();
    if (typeof HT.hideLoading === 'function') HT.hideLoading();
    au('init');
    lvl = k; L = k < 0 ? HT.ENDLESS : HT.LEVELS[clamp(k | 0, 0, HT.LEVELS.length - 1)];
    ensurePlayerCar();
    if (!city || k !== cityKey || k < 0) buildLevel(k); else { setupEnv(); fit(); }
    if (typeof HT.setView === 'function') HT.setView(scene, camera);
    au('startMusic', 'game');
    begin(false);
  }
  function pause() {
    if (paused || state === 'idle') return;
    paused = true; ptr = null; au('engineOff');
  }
  function resume() {
    if (!paused) return;
    paused = false; acc = 0;
    if (state === 'play') au('engineOn');
  }
  function retry() {
    if (!scene || !city) return;
    paused = false; au('engineOff');
    if (lvl < 0) buildLevel(-1);
    if (typeof HT.setView === 'function') HT.setView(scene, camera);
    begin(true);
  }
  function quit() {
    au('engineOff'); hint(null); paused = false; ptr = null;
    if (cops.length) removeCops(cops.slice());
    if (sparks) { sparks.clear(); smoke.clear(); lines.clear(); skid.clear(); }
    if (loot) loot.visible = ring.visible = jewelG.visible = jewelRing.visible = heliG.visible = false;
    jewel = null; item = null; state = 'idle'; timeScale = 1;
    au('setLayer', 1);
  }

  HT.game = { init, start, update, pause, resume, retry, quit, isPaused: () => paused, debug: () => ({ x: pl && pl.x, z: pl && pl.z, stopped: pl && pl.stopped, d: pl && pl.d, money, heists }) };
})(window.HT);

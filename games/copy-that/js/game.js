/* Heat Trail — game: grid driving, route-copying cops, heat, helicopter, camera, juice */
(function (HT) {
  'use strict';
  const W = HT.world;
  const S = W.S, STEP = 1 / 60, MAXSEG = 420;
  const HIT = .56, NEAR = 1.0, NEAR_OUT = 1.15;
  const ELEV = 1.0, FOV = 46, ARC = .68, VIEW_W = 8.2; // tilted 3/4 chase view, fixed north-up so swipes = world directions
  const NITRO_T = 1.1, NITRO_CD = 4.5, NITRO_MUL = 1.75;
  const GRACE = 1.2, GRACE_SPOT = .6, SPOT_TIME = 1.5;
  const BUST_HOLD = 1.85; // busting beat (real seconds) before the result screen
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
  let carRoot, carTilt, carModel = null, carSkin = -1, carMdl = -1;
  let loot, ring, jewelG, jewelRing, arrow, exitArrows = [], heliG, heliPool, heliCone, heliLights;
  let sparks, smoke, skid, lines, rings = [];
  let listening = false, ptr = null;
  let lvl = 0, L = HT.LEVELS[0], state = 'idle', paused = false;
  let pl = null, item = null, jewel = null, cops = [], copPool = {}, rec;
  let money = 0, shown = 0, heists = 0, streak = 0, bestStreak = 0, closes = 0, segT = 0, lvT = 0, st = 0, rt = 0, acc = 0;
  let timeScale = 1, shake = 0, stateT = 0, introLen = 1.6, waves = 0, waveMul = 1;
  let heat = 0, heatShown = 0, layer = 1, heli = null, heliHinted = false, engT = 0;
  let tut = -1, hintT = 0, tutPauseT = 0, highlightCop = null, crash = null, resultDone = false;
  /* power-ups: pooled road pickups + active effects (sim-time timers, ticked in step()) */
  const PU = HT.POWERUPS, PK = HT.PU_KEYS, PU_LIFE = 20, PU_GRAB = .62, EMP_R = 6, MAG_R = 4.8, OD_MUL = 1.32, PU_SLOTS = 3;
  const puSlots = [], fx = { shield: false, ghostT: 0, magnetT: 0, odT: 0, empT: 0, safeT: 0, safeMax: 1 }, puHud = {};
  let puT = 0, lastPu = null, shieldG = null, shieldMat = null, shieldWire = null, magRing = null, ghostGlow = null, carOp = 1, carOpSet = 1;
  let fitLook = new THREE.Vector3(), fitDist = 30, amb = null; const la = { x: 0, z: 0 };
  const cam = { lx: 0, ly: 0, lz: 0, dist: 30, elev: ELEV, yaw: 0, fov: FOV };
  /* shadow light basis (light shines along (7,-16,-5)): right + up axes of its view, for texel snapping */
  const SH_F = new THREE.Vector3(7, -16, -5).normalize(), SH_R = new THREE.Vector3().crossVectors(SH_F, new THREE.Vector3(0, 1, 0)).normalize(), SH_U = new THREE.Vector3().crossVectors(SH_R, SH_F);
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
    const skin = HT.save.skin | 0, mdl = HT.save.model | 0;
    if (!carModel) {
      carModel = makeCar('thief', { skin, model: mdl, shadow: high() }); carTilt.add(carModel); carSkin = skin; carMdl = mdl;
      const hl = carModel.userData.headlight;
      if (hl && hl.isLight) {
        if (!hl.parent) carModel.add(hl);
        if (hl.target && !hl.target.parent) { if (hl.target.position.lengthSq() < 1e-6) hl.target.position.set(0, 0, 3); carModel.add(hl.target); }
      }
    } else {
      if (carMdl !== mdl) { carCall(carModel, 'setModel', mdl); carMdl = mdl; carSkin = -1; }
      if (carSkin !== skin) { carCall(carModel, 'setSkin', skin); carSkin = skin; }
    }
    if (carModel.userData.xray) carModel.userData.xray.visible = true;
    setCast(carModel, high());
  }
  /* police variety by current heat (weighted mix): cruiser, SUV from heat 2, sports unit from 3, riot van at 5 */
  const COP_MIX = [[1, 0, 0, 0], [1, 0, 0, 0], [7, 3, 0, 0], [5, 3, 2, 0], [3.5, 3, 3.5, 0], [3, 2.5, 2.5, 2]];
  function copVariety() {
    const w = COP_MIX[clamp(heat | 0, 0, COP_MIX.length - 1)], kinds = (HT.cars && HT.cars.COPS) || ['cruiser'];
    let r = Math.random() * (w[0] + w[1] + w[2] + w[3]);
    for (let k = 0; k < 4; k++) { r -= w[k]; if (r < 0) return kinds[k] || kinds[0]; }
    return kinds[0];
  }
  function copLivery() {
    let th = L && L.theme;
    if (!th && city && city.userData.theme && W.THEMES) th = (W.THEME_KEYS || Object.keys(W.THEMES)).find(k => W.THEMES[k] === city.userData.theme);
    return HT.cars && HT.cars.liveryFor ? HT.cars.liveryFor(L && L.name, th) : 'bw';
  }
  function getCopMesh() {
    const v = copVariety(), pool = copPool[v] || (copPool[v] = []);
    const m = pool.pop() || makeCar('cop', { shadow: high(), variety: v });
    m.userData.poolKey = v; carCall(m, 'setLivery', copLivery());
    setCast(m, high()); m.visible = true; m.rotation.order = 'YXZ'; m.position.y = 0; scene.add(m); return m;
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
    if (HT.cars && HT.cars.prewarm) try { HT.cars.prewarm(); } catch (e) { console.error(e); }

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
    makeDebris(18);
    buildPowerups();

    if (HT.onResize) HT.onResize.push((w, h) => { if (!camera) return; camera.aspect = w / Math.max(1, h); camera.updateProjectionMatrix(); if (city) fit(); });
  }

  /* ---------- power-up meshes: shared geometry/materials, PU_SLOTS pooled pickups (all icons per slot, one shown) ---------- */
  function buildPowerups() {
    const mat = (c, e, ei, x) => new THREE.MeshStandardMaterial(Object.assign({ color: c, emissive: e, emissiveIntensity: (ei == null ? .75 : ei) * .6, roughness: .35, metalness: .35 }, x || {}));
    const ext = (sh, d) => { const g = new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: true, bevelSize: .014, bevelThickness: .014, bevelSegments: 1 }); g.translate(0, 0, -d / 2); return g; };
    const shape = pts => { const s = new THREE.Shape(); pts.forEach((p, k) => k ? s.lineTo(p[0], p[1]) : s.moveTo(p[0], p[1])); s.closePath(); return s; };
    const white = mat('#ffffff', '#ffffff', .6);
    /* parts: [geometry, material, x, y, z, rx, ry, rz] */
    const P = {};
    { const s = new THREE.Shape(); s.moveTo(-.2, .22); s.lineTo(.2, .22); s.lineTo(.2, .03); s.quadraticCurveTo(.19, -.15, 0, -.27); s.quadraticCurveTo(-.19, -.15, -.2, .03); s.closePath();
      P.shield = [[ext(s, .06), mat('#bfe8ff', '#1f94ff', .8)], [new THREE.BoxGeometry(.06, .4, .1), white, 0, -.02, 0]]; }
    P.emp = [[ext(shape([[.08, .29], [-.15, .0], [-.02, .0], [-.1, -.29], [.15, .05], [.02, .05]]), .06), mat('#f4ebff', '#9a4dff', .9)]];
    { const gm = mat('#f5f7ff', '#8f9fff', .55, { side: THREE.DoubleSide }), eye = new THREE.MeshBasicMaterial({ color: '#141826' }), cone = new THREE.ConeGeometry(.055, .09, 8), eyeG = new THREE.SphereGeometry(.034, 8, 6);
      P.ghost = [[new THREE.SphereGeometry(.18, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), gm, 0, .06, 0], [new THREE.CylinderGeometry(.18, .2, .17, 16, 1, true), gm, 0, -.025, 0],
        [eyeG, eye, -.065, .08, .16], [eyeG, eye, .065, .08, .16]];
      for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + Math.PI / 4; P.ghost.push([cone, gm, Math.sin(a) * .13, -.15, Math.cos(a) * .13, Math.PI, 0, 0]); } }
    { const red = mat('#ff6a7c', '#ff1a3a', .8), steel = mat('#eef2fa', '#9aa6c0', .45), leg = new THREE.BoxGeometry(.1, .15, .1), tip = new THREE.BoxGeometry(.1, .07, .1);
      P.magnet = [[new THREE.TorusGeometry(.14, .05, 8, 20, Math.PI), red, 0, .05, 0], [leg, red, -.14, -.02, 0], [leg, red, .14, -.02, 0], [tip, steel, -.14, -.13, 0], [tip, steel, .14, -.13, 0]]; }
    { const ch = ext(shape([[-.2, -.04], [0, .16], [.2, -.04], [.2, -.15], [0, .05], [-.2, -.15]]), .055), om = mat('#ffd9a8', '#ff7a00', .9);
      P.overdrive = [[ch, om, 0, .1, 0], [ch, om, 0, -.1, 0]]; }
    const baseG = new THREE.TorusGeometry(.36, .022, 6, 40);
    for (let n = 0; n < PU_SLOTS; n++) {
      /* icons face the fixed north-up chase camera (tilted back by its elevation) and wobble rather than spin edge-on */
      const g = new THREE.Group(), tilt = new THREE.Group(), spin = new THREE.Group(), icons = {};
      tilt.position.y = .5; tilt.rotation.x = -ELEV; spin.scale.setScalar(1.15); tilt.add(spin); g.add(tilt);
      for (const k of PK) {
        const ig = new THREE.Group();
        for (const [geo, m, x, y, z, rx, ry, rz] of P[k]) { const me = new THREE.Mesh(geo, m); me.position.set(x || 0, y || 0, z || 0); me.rotation.set(rx || 0, ry || 0, rz || 0); ig.add(me); }
        ig.visible = false; spin.add(ig); icons[k] = ig;
      }
      const glow = W.glow('#ffffff', 1.3, .3); glow.position.y = .48; glow.material.depthTest = false; glow.renderOrder = 5; g.add(glow);
      const base = new THREE.Mesh(baseG, new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: .75, blending: THREE.AdditiveBlending, depthWrite: false }));
      base.rotation.x = -Math.PI / 2; base.position.y = .06; g.add(base);
      g.visible = false; scene.add(g);
      puSlots.push({ g, tilt, spin, icons, glow, base, on: false, type: null, x: 0, z: 0, t: 0, ph: n * 2.1 });
    }
    /* effects on the player car */
    shieldMat = new THREE.MeshBasicMaterial({ color: PU.shield.color, transparent: true, opacity: .16, blending: THREE.AdditiveBlending, depthWrite: false });
    shieldG = new THREE.Group(); shieldG.position.y = .2; shieldG.scale.set(.46, .36, .68);
    shieldG.add(new THREE.Mesh(new THREE.SphereGeometry(1, 24, 14), shieldMat));
    shieldWire = new THREE.Mesh(new THREE.IcosahedronGeometry(1.02, 1), new THREE.MeshBasicMaterial({ color: PU.shield.color, wireframe: true, transparent: true, opacity: .32, blending: THREE.AdditiveBlending, depthWrite: false }));
    shieldG.add(shieldWire); shieldG.visible = false; carRoot.add(shieldG);
    magRing = new THREE.Mesh(new THREE.TorusGeometry(1, .02, 6, 48), new THREE.MeshBasicMaterial({ color: PU.magnet.color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    magRing.rotation.x = -Math.PI / 2; magRing.position.y = .07; magRing.visible = false; carRoot.add(magRing);
    ghostGlow = W.glow('#cfdcff', 1.7, 0); ghostGlow.position.y = .25; ghostGlow.visible = false; carRoot.add(ghostGlow);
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
    pl = { x, z, d, want: null, stopped: false, last: null, v: 0, nitroT: 0, cd: 0, turn: null, hd, tx: x, tz: z, ox: 0, oz: 0, vx: x, vz: z, pvx: x, pvz: z, ovx: 0, ovz: 0, v0: 0, ha: 0, hr: 0, aim: null, vhd: hd, pvhd: hd, acc: 0, yawRate: 0, slip: 0, spin: 0, lastWheel: null, body: newBody(), rb: null };
    money = 0; shown = 0; heists = 0; streak = 0; bestStreak = 0; closes = 0; segT = 0; lvT = 0; st = 0; acc = 0;
    rec = newRec(); jewel = null; waves = 0; waveMul = 1; heat = 0; heatShown = 0; layer = 1; au('setLayer', 1);
    heli = { on: false, x: 0, z: 0, fade: 0, spotT: 0, spotted: false };
    timeScale = 1; shake = 0; crash = null; resultDone = false; highlightCop = null; tutPauseT = 0;
    sparks.clear(); smoke.clear(); skid.clear(); lines.clear(); clearDebris(); rings.forEach(r => { r.t = r.dur; r.m.visible = false; });
    jewelG.visible = jewelRing.visible = false;
    carRoot.position.set(x, 0, z); carRoot.rotation.set(0, hd, 0); carRoot.userData.hd = null; carTilt.rotation.set(0, 0, 0); carTilt.position.set(0, 0, 0); carRoot.visible = true;
    spawnPatrols();
    placeItem('cash');
    tut = (lvl === 0 && !HT.save.tut) ? 0 : -1;
    clearPowerups(); puT = lvl === 0 ? 9 : 6;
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
    const c = { px, pz, n, i: opt.i || 0, d: 1, x: px[opt.i || 0], z: pz[opt.i || 0], ox: 0, oz: 0, born: opt.born, grace: opt.grace || 0, mesh, line, hd: 0, label: opt.label, color: opt.color, near: false, op: -1, baseOp: line.material.opacity, v: -1, acc: 0, yr: 0, phd: null, body: newBody(), rb: null, conv: null, stun: 0, kb: null, bumped: false };
    c.ox = c.x; c.oz = c.z; c.pi = c.i;
    const j = Math.min(n - 1, c.i + 4); c.hd = Math.atan2(px[j] - c.x, pz[j] - c.z) || 0;
    mesh.position.set(c.x, 0, c.z); mesh.rotation.set(0, c.hd, 0);
    cops.push(c); return c;
  }
  function removeCops(list) {
    for (const c of list) {
      const k = cops.indexOf(c); if (k >= 0) cops.splice(k, 1);
      scene.remove(c.mesh); carCall(c.mesh, 'setOpacity', 1); { const pk = c.mesh.userData.poolKey || 'cruiser'; (copPool[pk] || (copPool[pk] = [])).push(c.mesh); }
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

  /* ---------- power-ups: spawn on open road edges, pick up, effects ---------- */
  const puMax = () => lvl < 0 ? 2 : lvl <= 1 ? 1 : lvl <= 5 ? 2 : 3;
  const rgbOf = hex => { const c = new THREE.Color(hex); return Math.round(c.r * 255) + ',' + Math.round(c.g * 255) + ',' + Math.round(c.b * 255); };
  const PU_RGB = {}; PK.forEach(k => { PU_RGB[k] = rgbOf(PU[k].color); });
  function clearPowerups() {
    for (const p of puSlots) { p.on = false; p.g.visible = false; }
    fx.shield = false; fx.ghostT = fx.magnetT = fx.odT = fx.empT = fx.safeT = 0;
    for (const c of cops) { c.stun = 0; c.kb = null; }
    if (shieldG) { shieldG.visible = magRing.visible = ghostGlow.visible = false; }
    carOp = 1; if (carOpSet !== 1) { carCall(carModel, 'setOpacity', 1); carOpSet = 1; }
  }
  function pickPuType() {
    const live = cops.some(c => !c.leaving);
    const w = { shield: 3, emp: live ? 2.6 : 0, ghost: live ? 2.4 : 0, magnet: item && item.kind !== 'exit' ? 2.4 : .4, overdrive: 2.4 };
    if (fx.shield) w.shield = .3;
    for (const p of puSlots) if (p.on) w[p.type] *= .15;
    if (lastPu) w[lastPu] *= .3;   // variety: rarely the same kind twice running
    let sum = 0; for (const k of PK) sum += w[k];
    let r = Math.random() * sum;
    for (const k of PK) { r -= w[k]; if (r < 0) return (lastPu = k); }
    return (lastPu = 'overdrive');
  }
  /* midpoint of a random open edge (closed streets / river are not valid edges), ~1-3 blocks from the car, clear of loot/start/cops */
  function puSpot() {
    let best = null, bs = -1e9;
    const sx = gx(M.start.i), sz = gz(M.start.j);
    for (let k = 0; k < 60; k++) {
      const i = Math.floor(rand(0, M.NX + 1)), j = Math.floor(rand(0, M.NZ + 1)), d = DIRS[Math.floor(rand(0, 4))];
      if (!W.valid(i, j, d)) continue;
      const x = (gx(i) + gx(i + d.x)) / 2, z = (gz(j) + gz(j + d.z)) / 2, dp = Math.hypot(x - pl.x, z - pl.z);
      let s = -Math.abs(dp - 6) + rand(0, 2.5);
      if (dp < 3) s -= 20;
      if (item && Math.hypot(item.x - x, item.z - z) < 1.6) s -= 20;
      if (jewel && Math.hypot(jewel.x - x, jewel.z - z) < 1.6) s -= 20;
      if (Math.hypot(sx - x, sz - z) < 1.5) s -= 10;
      for (const q of puSlots) if (q.on && Math.hypot(q.x - x, q.z - z) < 3) s -= 15;
      for (const c of cops) if (Math.hypot(c.x - x, c.z - z) < 1.6) s -= 6;
      if (s > bs) { bs = s; best = { x, z }; }
    }
    return best;
  }
  function spawnPU(type, at) {
    const p = puSlots.find(q => !q.on); if (!p) return null;
    const pos = at || puSpot(); if (!pos) return null;
    type = type || pickPuType();
    p.on = true; p.type = type; p.x = pos.x; p.z = pos.z; p.t = 0;
    for (const k of PK) p.icons[k].visible = k === type;
    const col = PU[type].color;
    p.glow.material.color.set(col); p.base.material.color.set(col);
    p.g.position.set(p.x, 0, p.z); p.g.scale.setScalar(.01); p.g.visible = true;
    spawnRing(p.x, p.z, col, .6, .2, 1.3, .7);
    return p;
  }
  function knock(c, vx, vz) {
    const K = c.kb || (c.kb = { x: 0, z: 0, vx: 0, vz: 0 });
    K.vx += vx; K.vz += vz;
    if (c.body) { c.body.roll.v += (Math.random() < .5 ? -1 : 1) * 1.4; c.body.heave.v += .2; }
  }
  function fireEMP() {
    const D = PU.emp, col = D.color; let n = 0;
    fx.empT = D.dur;
    for (const c of cops) {
      if (c.leaving || Math.hypot(c.x - pl.x, c.z - pl.z) > EMP_R) continue;
      c.stun = D.dur; c.near = false; n++;
      sparks.burst(c.x, c.z, col, 18, 2.5, 3, .6); sparks.burst(c.x, c.z, '#ffffff', 8, 2, 2.5, .4);
    }
    spawnRing(pl.x, pl.z, col, .75, .4, EMP_R, 1); spawnRing(pl.x, pl.z, '#ffffff', .45, .3, EMP_R * .55, .6);
    shake = Math.max(shake, .16);
    return n;
  }
  function shieldSave(c) {
    const col = PU.shield.color, dx = c.x - pl.x, dz = c.z - pl.z, l = Math.hypot(dx, dz) || 1;
    fx.shield = false; fx.safeT = fx.safeMax = 1.4;
    c.stun = Math.max(c.stun || 0, 2.2); c.near = false;
    knock(c, dx / l * 4.5, dz / l * 4.5);
    pl.body.heave.v += .25; pl.body.roll.v += (Math.random() < .5 ? -1 : 1) * 1.2;
    const mx = (pl.x + c.x) / 2, mz = (pl.z + c.z) / 2;
    sparks.burst(mx, mz, col, 36, 4, 5); sparks.burst(mx, mz, '#ffffff', 14, 3, 4, .5);
    spawnRing(pl.x, pl.z, col, .6, .4, 2.4, 1); spawnRing(pl.x, pl.z, '#ffffff', .35, .3, 1.4, .7);
    floatAt(pl.x, pl.z, 'SHIELD SAVED YOU', '#9fe0ff', 24);
    au('shieldBreak'); ui('flash', PU_RGB.shield, .25); buzz([20, 30, 20]); shake = Math.max(shake, .25);
  }
  function grabPU(p) {
    const k = p.type, D = PU[k], col = D.color;
    p.on = false; p.g.visible = false;
    sparks.burst(p.x, p.z, col, 30, 3.5, 5); sparks.burst(p.x, p.z, '#ffffff', 10, 2.5, 4, .5);
    spawnRing(p.x, p.z, col, .5, .3, 1.8, .9);
    let label = D.name.toUpperCase();
    if (k === 'shield') fx.shield = true;
    else if (k === 'emp') { const n = fireEMP(); if (n) label += ' ×' + n; }
    else if (k === 'ghost') { fx.ghostT = D.dur; fx.safeT = 0; }
    else if (k === 'magnet') fx.magnetT = D.dur;
    else if (k === 'overdrive') { fx.odT = D.dur; pl.cd = 0; pl.body.pitch.v -= 1.2; pl.body.heave.v += .12; }
    floatAt(p.x, p.z, label, col, 26);
    au('powerup', k); buzz(15); ui('flash', PU_RGB[k], .12);
    const seen = HT.save.pu || (HT.save.pu = {});
    if (!seen[k] && (tut < 0 || tut >= 5)) { seen[k] = 1; try { HT.persist(); } catch (e) { } hint(D.hint, 3.4); }   // first pickup of each kind explains it once
    puT = Math.max(puT, 4);
  }
  /* per sim step: effect timers, spawning, pickup, magnet pull */
  function stepPowerups() {
    if (fx.ghostT > 0 && fx.ghostT <= STEP) fx.safeT = fx.safeMax = .9;   // a beat to clear any cop you are inside
    fx.ghostT = puEnd(fx.ghostT); fx.magnetT = puEnd(fx.magnetT); fx.odT = puEnd(fx.odT);
    fx.empT = Math.max(0, fx.empT - STEP); fx.safeT = Math.max(0, fx.safeT - STEP);
    for (const p of puSlots) {
      if (!p.on) continue;
      p.t += STEP;
      if (p.t >= PU_LIFE) { p.on = false; p.g.visible = false; continue; }
      if (Math.hypot(p.x - pl.x, p.z - pl.z) < PU_GRAB) grabPU(p);
    }
    if (fx.magnetT > 0) {
      if (item && item.kind !== 'exit') magnetPull(item);
      if (jewel) magnetPull(jewel);
    }
    if (tut >= 0 && tut < 3) return;   // not during the first-run tutorial's opening steps
    puT -= STEP;
    if (puT <= 0) {
      let n = 0; for (const p of puSlots) if (p.on) n++;
      if (n < puMax()) spawnPU();
      puT = rand(6, 10) + (lvl === 0 ? 3 : 0);
    }
  }
  function puEnd(t) { if (t > 0 && t <= STEP) au('puEnd'); return Math.max(0, t - STEP); }
  function magnetPull(o) {
    const dx = pl.x - o.x, dz = pl.z - o.z, d = Math.hypot(dx, dz);
    o.mag = d < MAG_R && d > 1e-3;
    if (!o.mag) return;
    const sp = Math.min(d, (2.5 + (MAG_R - d) * 2.4) * STEP);
    o.x += dx / d * sp; o.z += dz / d * sp;
  }

  /* ---------- input → wanted direction ---------- */
  function onTurned(kind) {
    if (tut === 0) { tut = 1; hint('Grab the cash'); }
    if (kind === 'u') { au('screech', 1); buzz(8); }
    else if (pl.v > 3) au('screech', clamp((pl.v - 3) / 5, .15, .8));
  }
  /* input can change the logic position/arc mid-step (late swipe snaps back to the node, U-turn, arc starting inside ARC):
     carry the visual car across that change as a spring offset that preserves its position AND velocity */
  function rebase(a) {
    const b = visualTarget();
    pl.ox += a[0] - b[0]; pl.oz += a[1] - b[1]; pl.tx = b[0]; pl.tz = b[1];
    pl.ovx += pl.v0 * a[3] - pl.v * b[3]; pl.ovz += pl.v0 * a[4] - pl.v * b[4];
  }
  function setWant(d) {
    if (!pl || !(state === 'play' || state === 'intro' || state === 'tutpause')) return;
    const a = visualTarget(); pl.v0 = pl.v;
    setWantRaw(d);
    if (state === 'play') rebase(a);
  }
  function setWantRaw(d) {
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
    pl.body.pitch.v -= 1.6; pl.body.heave.v += .18; // squat + nose lift as the boost hits the rear axle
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
    return [tx, tz, Math.atan2(hx, hz), pl.stopped ? 0 : hx, pl.stopped ? 0 : hz]; // [3],[4]: path velocity per unit logic speed
  }

  /* ---------- simulation step (fixed 60Hz) ---------- */
  function stepPlayer() {
    const base = (L.base + Math.min(cops.length * .06, 1.4)) * waveMul;
    let target = base * (pl.nitroT > 0 ? NITRO_MUL : fx.odT > 0 ? OD_MUL : 1);
    if (!pl.stopped) {
      const n = nextNode();
      const turning = pl.want && W.inB(n.i, n.j) && W.valid(n.i, n.j, pl.want);
      if (!turning && !(W.inB(n.i, n.j) && W.valid(n.i, n.j, pl.d))) target = Math.min(target, Math.sqrt(2 * 16 * n.dist) + .6);
    }
    const v0 = pl.v, k = target > pl.v ? (pl.nitroT > 0 || fx.odT > 0 ? 10 : 6) : 5;
    pl.v += (target - pl.v) * (1 - Math.exp(-k * STEP));
    drive(pl.v * STEP);
    pl.acc += ((pl.v - v0) / STEP - pl.acc) * .15;
    recPush(pl.x, pl.z);
    /* visual */
    const [tx, tz, thd, hx, hz] = visualTarget();
    if (Math.hypot(tx - pl.tx, tz - pl.tz) > pl.v * STEP * 2 + .03) { pl.ox += pl.tx - tx; pl.oz += pl.tz - tz; } // safety net for any other logic jump
    /* offset decays as a critically damped spring (no velocity kick, unlike a plain exponential decay) */
    const OW = 9;
    pl.ovx += (-OW * OW * pl.ox - 2 * OW * pl.ovx) * STEP; pl.ovz += (-OW * OW * pl.oz - 2 * OW * pl.ovz) * STEP;
    pl.ox += pl.ovx * STEP; pl.oz += pl.ovz * STEP;
    pl.tx = tx; pl.tz = tz;
    pl.pvx = pl.vx; pl.pvz = pl.vz; pl.pvhd = pl.vhd;
    pl.vx = tx + pl.ox; pl.vz = tz + pl.oz;
    if (!pl.stopped || pl.v > .05) {
      /* nose follows the actual visual path (path tangent + offset motion), so the car never crabs sideways */
      const mvx = pl.v * hx + pl.ovx, mvz = pl.v * hz + pl.ovz, ms = Math.hypot(mvx, mvz);
      const aim = ms > .6 ? thd + clamp(angTo(thd, Math.atan2(mvx, mvz)), -.25, .25) : thd;
      /* heading = exact path tangent (no lag through the arc); sudden aim jumps (late swipe, U-turn) are
         absorbed into an angular offset that springs back critically damped instead of snapping */
      if (pl.aim != null) { const j = angTo(pl.aim, aim); if (Math.abs(j) > .3) pl.ha -= Math.PI - Math.abs(j) < .05 && pl.spin ? Math.sign(pl.spin) * Math.PI : j; }
      pl.spin = 0; pl.aim = aim;
      const HW = 13; pl.hr += (-HW * HW * pl.ha - 2 * HW * pl.hr) * STEP; pl.ha += pl.hr * STEP;
      pl.vhd = aim + pl.ha;
    }
  }
  function stepCops(live) {
    const ghost = fx.ghostT > 0, immune = ghost || fx.safeT > 0;
    for (const c of cops) {
      c.ox = c.x; c.oz = c.z; c.pi = c.i; // pi: previous path index (visual interpolation only)
      if (c.stun > 0) {
        /* stalled (EMP / shield hit): frozen on its route, harmless; touching it just shoves it aside */
        c.stun = Math.max(0, c.stun - STEP); c.v = 0; c.acc = 0; c.near = false;
        const dd = Math.hypot(c.x - pl.x, c.z - pl.z);
        if (c.stun === 0 && dd < 1.1) c.stun = .1;   // never wake up on top of the car
        if (live && dd < HIT && !c.bumped && !ghost) {
          c.bumped = true; const l = dd || 1; knock(c, (c.x - pl.x) / l * 2.6, (c.z - pl.z) / l * 2.6);
          sparks.burst((c.x + pl.x) / 2, (c.z + pl.z) / 2, '#ffd9a0', 10, 2, 3, .5); au('tone', 140, .05, 'square', .04); shake = Math.max(shake, .1); buzz(10);
        } else if (dd > NEAR_OUT) c.bumped = false;
        continue;
      }
      c.i += c.d; if (c.i >= c.n - 1) { c.i = c.n - 1; c.d = -1; } else if (c.i <= 0) { c.i = 0; c.d = 1; }
      c.x = c.px[c.i]; c.z = c.pz[c.i];
      const cv = Math.hypot(c.x - c.ox, c.z - c.oz) / STEP;
      if (c.v < 0) c.v = cv; c.acc += ((cv - c.v) / STEP - c.acc) * .15; c.v = cv;
      if (!live || st - c.born < c.grace) continue;
      const dd = Math.hypot(c.x - pl.x, c.z - pl.z);
      if (ghost) { c.near = false; continue; }    // no close-shave farming through cops while a ghost
      if (dd < HIT) {
        if (immune || fx.safeT > 0) continue;   // safeT re-read: a shield save earlier in this loop covers a 2nd cop too
        if (fx.shield) { shieldSave(c); continue; }
        bust(c); return;
      }
      if (dd < NEAR) c.near = true;
      else if (c.near && dd > NEAR_OUT) { c.near = false; closeShave(c); }
    }
  }
  function closeShave(c) {
    closes++; money += 50; shake = Math.max(shake, .08);
    floatAt(pl.x, pl.z, 'Close shave +$50', '#ff8a92', 20);
    au('whoosh', panOf(c.x, c.z) - panOf(pl.x, pl.z)); buzz(12);
    sparks.burst((pl.x + c.x) / 2, (pl.z + c.z) / 2, '#ffd0d4', 10, 2.5, 3, .6);
    /* air-wake wobble: both bodies lean away from each other, a flick of yaw */
    const h = pl.vhd, side = Math.sign(Math.cos(h) * (c.x - pl.x) - Math.sin(h) * (c.z - pl.z)) || 1; // +1: cop on our local +x
    pl.body.roll.v += side * 1.1; pl.body.slip.v -= side * .9; pl.body.heave.v -= .12;
    if (c.body) { c.body.roll.v -= side * .8; c.body.heave.v -= .08; }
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
    stepPowerups();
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
    state = 'busting'; stateT = 0; timeScale = .25;
    crash = { kind: 'bust', x: (pl.x + c.x) / 2, z: (pl.z + c.z) / 2, cop: c, ct: 0 };
    const vn = impact(c);
    shake = clamp(.36 + vn * .03, .4, .68);
    spawnDebris(crash.x, crash.z, vn, c);
    planConverge(c);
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
    clearPowerups();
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
      /* deliberate swipes only: distance scales with the screen, one axis must clearly dominate,
         a U-turn needs a longer swipe, and one drag turns once unless it clearly changes direction */
      const dx = e.clientX - ptr.x, dy = e.clientY - ptr.y, ax = Math.abs(dx), ay = Math.abs(dy), dist = Math.hypot(dx, dy);
      const T = Math.max(30, Math.min(innerWidth, innerHeight) * .08);
      if (dist > 12) ptr.moved = true;
      if (dist > T && Math.max(ax, ay) > 1.35 * Math.min(ax, ay)) {
        const d = ax > ay ? { x: Math.sign(dx), z: 0 } : { x: 0, z: Math.sign(dy) };
        if (ptr.lastD && same(d, ptr.lastD)) { ptr.x = e.clientX; ptr.y = e.clientY; return; }
        const back = pl && !pl.stopped && opp(d, pl.d);
        if (back && dist < T * 1.9) return;          // wait: U-turn must be clearly intended
        ptr.swiped = true; ptr.lastD = d;
        setWant(d);
        ptr.x = e.clientX; ptr.y = e.clientY;
      }
    });
    el.addEventListener('pointerup', e => {
      if (!ptr || e.pointerId !== ptr.id) return;
      const tap = !ptr.swiped && performance.now() - ptr.t0 < 250 && ptr.maxD < 12; ptr = null;
      if (!tap || !active()) return;
      const now = performance.now(); if (now - (listen.lastTap || 0) < 350) { listen.lastTap = now; return; } listen.lastTap = now;   // rapid double tap: ignore the second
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
    out.lx = softClamp(px + la.x, -mx, mx, 1.4); out.ly = 0; out.lz = softClamp(pz + la.z - .5, -hz + 1.5, hz - .5, 1.4);
    out.dist = fitDist * zoom * (1 - .05 * na); out.elev = ELEV; out.yaw = 0; out.fov = FOV + 7 * na;
    return out;
  }
  /* C1 clamp: identity in the middle, eases into the map edge instead of the camera stopping dead */
  function softClamp(x, lo, hi, k) {
    if (lo > hi) return (lo + hi) / 2;
    k = Math.min(k, (hi - lo) / 2);
    if (x > hi - k) return hi - k + k * Math.tanh((x - hi + k) / k);
    if (x < lo + k) return lo + k - k * Math.tanh((lo + k - x) / k);
    return x;
  }
  /* critically damped follow with velocity feed-forward: no lag on steady motion, no velocity kinks on changes */
  const CK = ['lx', 'ly', 'lz', 'dist', 'elev', 'fov'], camV = {}, camPT = {}; CK.forEach(k => { camV[k] = 0; camPT[k] = null; });
  const laV = { x: 0, z: 0, vx: 0, vz: 0 };
  function camFollow(target, w, dt) {
    const n = Math.min(8, Math.ceil(dt / SUB)), h = dt / n;
    for (const k of CK) {
      const T = target[k], tv = camPT[k] == null ? 0 : clamp((T - camPT[k]) / dt, -14, 14); camPT[k] = T;
      for (let q = 0; q < n; q++) { camV[k] += (w * w * (T - cam[k]) + 2 * w * (tv - camV[k])) * h; cam[k] += camV[k] * h; }
    }
    cam.yaw += angTo(cam.yaw, target.yaw) * (1 - Math.exp(-dt * 4));
  }
  const poseT = { lx: 0, ly: 0, lz: 0, dist: 0, elev: 0, yaw: 0, fov: 0 };
  function lerpPose(a, b, t, out) { for (const k of ['lx', 'ly', 'lz', 'dist', 'elev', 'fov']) out[k] = a[k] + (b[k] - a[k]) * t; out.yaw = a.yaw + angTo(a.yaw, b.yaw) * t; return out; }
  function updateCamera(rdt) {
    if (pl && state === 'play' && rdt > 0) {
      /* look-ahead from the car's smoothed visual velocity (continuous through corners), not the discrete grid direction */
      const vx = (pl.vx - pl.pvx) / STEP, vz = (pl.vz - pl.pvz) / STEP, kv = 1 - Math.exp(-rdt * 6);
      laV.vx += (vx - laV.vx) * kv; laV.vz += (vz - laV.vz) * kv;
      const tx = clamp(laV.vx * .375, -1.95, 1.95), tz = clamp(laV.vz * .575, -3, 3), w = 2.2;
      laV.x += (w * w * (tx - la.x) - 2 * w * laV.x) * rdt; la.x += laV.x * rdt;
      laV.z += (w * w * (tz - la.z) - 2 * w * laV.z) * rdt; la.z += laV.z * rdt;
    }
    const prevCam = state === 'play' || state === 'tutpause' ? null : CK.map(k => cam[k]);
    if (state === 'intro') {
      const t = ease(clamp(stateT / introLen, 0, 1));
      lerpPose(camFrom, playPose(poseT), t, cam);
    } else {
      let target, rate = 3;
      if (crash && crash.kind === 'bust' && (state === 'busting' || state === 'ended')) {
        /* dramatic push-in on the busted car: drop elevation, close in, slow orbit while the units box it in */
        const t = ease(clamp(stateT / 1.5, 0, 1)), px = carRoot.position.x, pz = carRoot.position.z;
        target = { lx: px + (crash.x - px) * .25 * (1 - t), ly: .12 * t, lz: pz + (crash.z - pz) * .25 * (1 - t), dist: fitDist * (.58 - .27 * t), elev: 1.0 - (1.0 - crash.elev) * t, yaw: crash.orbit * (.12 + crash.yaw * t), fov: FOV - 4 - 4 * t };
        rate = 2.5 + 3.5 * t;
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
      if ((state === 'play' || state === 'tutpause') && rdt > 0) { camFollow(target, 4.5, rdt); cam.fov += (target.fov - cam.fov) * Math.min(1, rdt * 8); camV.fov = 0; }
      else lerpPose(cam, target, 1 - Math.exp(-rdt * rate), cam);
    }
    /* outside the follow, keep the spring's velocity in sync so the hand-off (intro → play) is seamless */
    if (prevCam && rdt > 0) CK.forEach((k, q) => { camV[k] = (cam[k] - prevCam[q]) / rdt; camPT[k] = null; });
    const ce = Math.cos(cam.elev);
    camera.position.set(cam.lx + Math.sin(cam.yaw) * ce * cam.dist, cam.ly + Math.sin(cam.elev) * cam.dist, cam.lz + Math.cos(cam.yaw) * ce * cam.dist);
    tmpV2.set(cam.lx, cam.ly, cam.lz);
    if (shake > 0) { // smooth, frame-rate independent shake (summed sines) instead of per-frame white noise
      const a = shake * shake * 1.6, t = rt;
      const n1 = Math.sin(t * 37.3) * .6 + Math.sin(t * 23.1 + 1.3) * .4, n2 = Math.sin(t * 31.7 + 2.1) * .6 + Math.sin(t * 19.3 + .4) * .4, n3 = Math.sin(t * 27.9 + 4.2) * .6 + Math.sin(t * 41.3 + 3.1) * .4;
      camera.position.x += a * n1; camera.position.y += a * n2; camera.position.z += a * n3 * .6; tmpV2.x += a * n2 * .3; tmpV2.z += a * n1 * .3;
    }
    camera.lookAt(tmpV2);
    {   // snap the shadow camera to its texel grid (in light space) so shadows don't shimmer while following
      const tex = 2 * moon.shadow.camera.right / moon.shadow.mapSize.x, a = cam.lx * SH_R.x + cam.lz * SH_R.z, b = cam.lx * SH_U.x + cam.lz * SH_U.z;
      const da = Math.round(a / tex) * tex - a, db = Math.round(b / tex) * tex - b;
      const sx = cam.lx + SH_R.x * da + SH_U.x * db, sy = SH_U.y * db, sz = cam.lz + SH_R.z * da + SH_U.z * db;
      moon.target.position.set(sx, sy, sz); moon.position.set(sx - 7, sy + 16, sz + 5);
    }
    const nearW = Math.min(2, Math.max(.2, cam.dist * .08));
    if (Math.abs(camera.fov - cam.fov) > .01 || Math.abs(camera.near - nearW) > nearW * .04) { camera.fov = cam.fov; camera.near = nearW; camera.updateProjectionMatrix(); }
    shake = Math.max(0, shake - rdt * 1.2);
  }

  /* ---------- visual physics: damped springs, rigid-body crash layer, debris ----------
     The grid position stays authoritative; everything here is a visual offset integrated with dt. */
  const SUB = 1 / 120, MU = 9, MU_W = 16, CAR_I = .085;
  const sv = () => ({ x: 0, v: 0 });
  function newBody() { return { pitch: sv(), roll: sv(), heave: sv(), slip: sv(), hd: null, node: null, wN: [[0, 0], [0, 0], [0, 0], [0, 0]], wL: [[0, 0], [0, 0], [0, 0], [0, 0]], hasW: false }; }
  /* damped spring toward target (w: natural freq rad/s, z: damping ratio); substepped so it is stable 30–120fps */
  function spring(s, target, w, z, dt) {
    if (!(dt > 0)) return s.x;
    const n = Math.min(8, Math.ceil(dt / SUB)), h = dt / n, k = w * w, c = 2 * z * w;
    for (let q = 0; q < n; q++) { s.v += (k * (target - s.x) - c * s.v) * h; s.x += s.v * h; }
    return s.x;
  }
  const expK = (rate, dt) => 1 - Math.exp(-rate * dt);
  const emitN = (rate, dt) => { const f = Math.max(0, rate * dt); let n = Math.floor(f); if (Math.random() < f - n) n++; return n; };
  /* road box around the car: along-road (ax,az) and lateral (-az,ax) travel limits per side; opened up where a street continues */
  function newRB(vx, vz, w, px, pz, ax, az) {
    const i = nI(px), j = nJ(pz), node = Math.hypot(px - gx(i), pz - gz(j)) < .55;
    const open = (dx, dz) => W.valid(i, j, { x: dx, z: dz });
    const lp = node && open(-az, ax) ? .9 : .3, ln = node && open(az, -ax) ? .9 : .3;
    const ap = node && !open(ax, az) ? .3 : 1.0, an = node && !open(-ax, -az) ? .3 : 1.0;
    return { x: 0, z: 0, vx, vz, a: 0, w, ax, az, lp, ln, ap, an };
  }
  /* sliding car body: Coulomb friction + light drag on linear & angular velocity, kept on the road
     (bounces off the curb sideways, soft stop along the road). Returns lateral curb-impact speed. */
  function rbStep(R, dt) {
    if (!(dt > 0)) return 0;
    const s = Math.hypot(R.vx, R.vz);
    if (s > 1e-5) { const f = Math.max(0, s - MU * dt) * Math.exp(-1.2 * dt) / s; R.vx *= f; R.vz *= f; }
    const aw = Math.abs(R.w); R.w = aw > 1e-5 ? Math.sign(R.w) * Math.max(0, aw - MU_W * dt) * Math.exp(-1.5 * dt) : 0;
    R.x += R.vx * dt; R.z += R.vz * dt; R.a += R.w * dt;
    const al = R.x * R.ax + R.z * R.az, la = -R.x * R.az + R.z * R.ax;
    let nal = al, nla = la, hit = 0;
    if (la > R.lp || la < -R.ln) {
      nla = la > 0 ? R.lp : -R.ln;
      const vl = -R.vx * R.az + R.vz * R.ax;
      if (vl * la > 0) { const dv = -1.35 * vl; R.vx += -R.az * dv; R.vz += R.ax * dv; R.w -= vl * 3; hit = vl; }
    }
    if (al > R.ap || al < -R.an) {
      nal = al > 0 ? R.ap : -R.an;
      const va = R.vx * R.ax + R.vz * R.az;
      if (va * al > 0) { R.vx -= R.ax * va; R.vz -= R.az * va; }
    }
    R.x = nal * R.ax - nla * R.az; R.z = nal * R.az + nla * R.ax;
    return hit;
  }
  /* collision impulse between player and cop (equal masses, restitution .35); seeds both rigid bodies */
  function impact(c) {
    const pvx = (pl.vx - pl.pvx) / STEP, pvz = (pl.vz - pl.pvz) / STEP;
    const cvx = (c.x - c.ox) / STEP, cvz = (c.z - c.oz) / STEP;
    let nx = pl.vx - c.x, nz = pl.vz - c.z, nl = Math.hypot(nx, nz);
    if (nl < 1e-3) { nx = -Math.sin(pl.vhd); nz = -Math.cos(pl.vhd); nl = 1; }
    nx /= nl; nz /= nl;
    const vn = clamp(-((pvx - cvx) * nx + (pvz - cvz) * nz), 3.2, 16), J = 1.35 * vn / 2; // floor: route-copying cops usually tail at matched speed
    const off = rand(-.15, .15), mx = (pl.vx + c.x) / 2 - nz * off, mz = (pl.vz + c.z) / 2 + nx * off;
    const spinOf = (rx, rz, fx, fz) => { let w = (rz * fx - rx * fz) / CAR_I; if (Math.abs(w) < 4) w = (Math.sign(w) || (Math.random() < .5 ? -1 : 1)) * rand(4, 6); return clamp(w, -13, 13); };
    const wp = spinOf(mx - pl.vx, mz - pl.vz, J * nx, J * nz), wc = spinOf(mx - c.x, mz - c.z, -J * nx, -J * nz);
    pl.rb = newRB(pvx + J * nx, pvz + J * nz, wp, pl.vx, pl.vz, pl.d.x, pl.d.z);
    const cax = Math.abs(cvx) >= Math.abs(cvz) ? (Math.sign(cvx) || 1) : 0, caz = cax ? 0 : (Math.sign(cvz) || 1);
    c.rb = newRB(cvx - J * nx, cvz - J * nz, wc, c.x, c.z, cax, caz);
    /* impulse in each car's local frame → suspension kick (side hit rolls, frontal hit dives) */
    const kick = (b, hd, fx, fz) => { const lx = fx * Math.cos(hd) - fz * Math.sin(hd), lz = fx * Math.sin(hd) + fz * Math.cos(hd); b.roll.v -= lx * .3; b.pitch.v -= lz * .25; b.heave.v += .35; };
    kick(pl.body, pl.vhd, J * nx, J * nz); kick(c.body, c.hd, -J * nx, -J * nz);
    crash.orbit = Math.sign(wp) || 1;
    /* the camera sits south of the car: on an east-west street the near block would hide a low shot, so stay steeper there */
    crash.elev = pl.d.x ? .96 : .78; crash.yaw = pl.d.x ? .14 : .2;
    return vn;
  }
  /* ---------- crash debris: small tumbling rigid pieces with ground bounce ---------- */
  const debris = []; let debBody = null;
  function makeDebris(n) {
    const g = new THREE.BoxGeometry(1, 1, 1);
    const mats = ['#15181f', '#e8ecf4', null, '#22262f'].map(c => new THREE.MeshStandardMaterial({ color: c || '#ff3344', roughness: .5, metalness: .4 }));
    debBody = mats[2];
    const glass = new THREE.MeshBasicMaterial({ color: '#bfe8ff', transparent: true, opacity: .8 });
    for (let k = 0; k < n; k++) { const m = new THREE.Mesh(g, k % 5 === 4 ? glass : mats[k % 4]); m.visible = false; scene.add(m); debris.push({ m, vx: 0, vy: 0, vz: 0, wx: 0, wz: 0, life: 0, s: 1 }); }
  }
  function clearDebris() { for (const d of debris) { d.m.visible = false; d.life = 0; } }
  function spawnDebris(x, z, vn) {
    const kick = clamp(vn / 6, .6, 1.6), sk = HT.SKINS && (HT.SKINS[HT.save.skin] || HT.SKINS[0]), pc = carModel && carModel.userData.paintCol;
    if (debBody && (pc || (sk && sk.body))) debBody.color.set(pc || sk.body);
    for (const d of debris) {
      const a = rand(0, 6.283), s = rand(.5, 2.4) * kick;
      d.s = rand(.6, 1.2); d.m.scale.set(.07 * d.s, .025 * d.s, .09 * d.s);
      d.m.position.set(x + rand(-.12, .12), rand(.12, .32), z + rand(-.12, .12)); d.m.rotation.set(rand(0, 3), rand(0, 6), rand(0, 3));
      d.vx = Math.cos(a) * s; d.vz = Math.sin(a) * s; d.vy = rand(1.2, 3.2) * kick; d.wx = rand(-15, 15); d.wz = rand(-15, 15);
      d.life = rand(2.6, 4); d.m.visible = true;
    }
  }
  function updateDebris(dt) {
    if (!(dt > 0)) return;
    for (const d of debris) {
      if (!d.m.visible) continue;
      d.life -= dt; if (d.life <= 0) { d.m.visible = false; continue; }
      const p = d.m.position, fl = .0125 * d.s;
      d.vy -= 9.8 * dt; p.x += d.vx * dt; p.y += d.vy * dt; p.z += d.vz * dt;
      d.m.rotation.x += d.wx * dt; d.m.rotation.z += d.wz * dt;
      if (p.y < fl) {
        p.y = fl; if (d.vy < 0) d.vy = d.vy < -.6 ? -d.vy * .32 : 0;
        const f = Math.exp(-7 * dt); d.vx *= f; d.vz *= f; d.wx *= f; d.wz *= f;
        if (d.vy === 0) { d.m.rotation.x += (Math.round(d.m.rotation.x / Math.PI) * Math.PI - d.m.rotation.x) * expK(10, dt); d.m.rotation.z += (Math.round(d.m.rotation.z / Math.PI) * Math.PI - d.m.rotation.z) * expK(10, dt); }
      }
      if (d.life < .6) d.m.scale.setScalar(Math.max(.001, d.life / .6)).multiply(tmpS.set(.07 * d.s, .025 * d.s, .09 * d.s));
    }
  }
  const tmpS = new THREE.Vector3();
  /* ---------- bust: nearby units converge and box the car in ---------- */
  function planConverge(bc) {
    const px = pl.vx + pl.rb.vx * .12, pz = pl.vz + pl.rb.vz * .12, i = nI(px), j = nJ(pz);
    const atNode = Math.hypot(px - gx(i), pz - gz(j)) < .7;
    let dirs = atNode ? DIRS.filter(d => W.valid(i, j, d)) : [];
    if (dirs.length < 2) dirs = [pl.d, { x: -pl.d.x, z: -pl.d.z }];
    const bx = bc.x - px, bz = bc.z - pz;
    let worst = -1, wd = -1e9; dirs.forEach((d, k) => { const s = d.x * bx + d.z * bz; if (s > wd) { wd = s; worst = k; } });
    const bdir = dirs[worst];
    dirs = dirs.filter((_, k) => k !== worst).map(d => ({ d, R: 0 }));
    if (dirs.length < 2 && bdir) dirs.push({ d: bdir, R: 1.15 }); // second unit pulls up behind the one that hit
    const cand = cops.filter(c => c !== bc && !c.leaving && !(c.stun > 0) && st - c.born >= c.grace && Math.hypot(c.x - px, c.z - pz) < 11);
    let k = 0;
    const hx = M.NX * S / 2 + 1, hz = M.NZ * S / 2 + 1;
    for (const sl of dirs.slice(0, 3)) {
      const d = sl.d, R = rand(1.0, 1.2) + sl.R, skew = rand(-.16, .16), sx = px + d.x * R - d.z * skew, sz = pz + d.z * R + d.x * skew;
      let c, bd = 1e9;
      if (cand.length) { let bi = 0; cand.forEach((q, n) => { const dd = Math.hypot(q.x - sx, q.z - sz); if (dd < bd) { bd = dd; bi = n; } }); c = cand.splice(bi, 1)[0]; }
      else {
        /* backup unit screams in along that street from off-screen */
        const bx0 = clamp(px + d.x * 7, -hx, hx), bz0 = clamp(pz + d.z * 7, -hz, hz);
        c = addCop(Float32Array.of(bx0), Float32Array.of(bz0), 1, { born: -9, grace: 0, label: 'backup', color: PATROL_COL, patrol: true });
        c.baseOp = 0; c.line.material.opacity = 0; c.hd = Math.atan2(-d.x, -d.z); c.mesh.rotation.y = c.hd; bd = Math.hypot(bx0 - sx, bz0 - sz);
      }
      const fhd = Math.atan2(px - sx, pz - sz) + rand(.3, .6) * (Math.random() < .5 ? -1 : 1);
      c.conv = { sx: c.mesh.position.x, sz: c.mesh.position.z, shd: c.hd, ax: px + d.x * (R + 1.1), az: pz + d.z * (R + 1.1), ex: sx, ez: sz, hd: fhd, t0: .12 + k * .14, dur: clamp(bd / 7, .65, 1.1), done: false, lsp: 0 };
      k++;
    }
  }

  /* ---------- per-frame visuals ---------- */
  function updateCar(dt, alpha) {
    if (!pl) return;
    const B = pl.body, R = pl.rb;
    const x = pl.pvx + (pl.vx - pl.pvx) * alpha, z = pl.pvz + (pl.vz - pl.pvz) * alpha;
    const hd = pl.pvhd + angTo(pl.pvhd, pl.vhd) * alpha;
    const yr = dt > 0 && B.hd != null ? clamp(angTo(B.hd, hd) / dt, -30, 30) : 0; B.hd = hd;
    pl.yawRate += (yr - pl.yawRate) * expK(12, dt);
    if (state === 'clearing') pl.acc += (-6 * pl.v - pl.acc) * expK(10, dt);
    else if (state !== 'play') pl.acc *= 1 - expK(8, dt);
    const v = R ? 0 : pl.v, lat = v * pl.yawRate; // centripetal acceleration through the corner
    /* junction bump: front axle hits the crosswalk lip, springs ring out */
    if (pl.last !== B.node) { if (pl.last && v > 1.2 && state === 'play') { B.heave.v -= .02 * v; B.pitch.v += .015 * v; } B.node = pl.last; }
    /* weight transfer: drift angle, body roll to the outside, dive/squat — all damped springs */
    const slip = spring(B.slip, R ? 0 : clamp(lat * .0045, -.16, .16) * clamp(v / 3, 0, 1), 16, .9, dt);
    const roll = spring(B.roll, R ? 0 : clamp(lat * .0022, -.1, .1), 14, .7, dt);
    const pitch = spring(B.pitch, R ? 0 : clamp(-pl.acc * .008, -.07, .07), 12, .7, dt);
    const heave = spring(B.heave, 0, 18, .6, dt);
    pl.slip = slip;
    let ox = 0, oz = 0, oa = 0;
    if (R) {
      const hit = rbStep(R, dt); ox = R.x; oz = R.z; oa = R.a;
      if (Math.abs(hit) > .4) { const hs = Math.abs(hit); B.roll.v += Math.sign(hit) * hs * .4; B.heave.v += hs * .05; sparks.burst(x + ox, z + oz, '#ffd9a0', Math.round(6 + hs * 4), 1.5 + hs * .4, 2.5, .5); shake = Math.max(shake, Math.min(.4, .12 + hs * .05)); au('tone', 140, .05, 'square', .04); }
    }
    const cx = x + ox, cz = z + oz, yaw = hd + slip + oa;
    carRoot.position.set(cx, 0, cz); carRoot.rotation.y = yaw;
    carTilt.rotation.z = clamp(roll, -.3, .3); carTilt.rotation.x = clamp(pitch, -.25, .25);
    carTilt.position.y = clamp(heave, -.03, .06) + (v > .5 ? Math.sin(rt * 31) * .003 * clamp(v / 4, 0, 1.5) : 0);
    carCall(carModel, 'tick', rt, dt, R ? Math.hypot(R.vx, R.vz) : pl.v);
    /* skids + tyre smoke, scaled by slip and speed (or by the crash slide) */
    let skA = 0, sm = 0;
    if (R) { const rs = Math.hypot(R.vx, R.vz) + Math.abs(R.w) * .22; skA = rs > .4 ? clamp((rs - .4) / 2.5, .15, .7) : 0; sm = rs > 1 ? 30 * clamp(rs / 4, 0, 1.5) : 0; }
    else if (state === 'play') {
      const ss = Math.abs(slip);
      if (ss > .1 && v > 2) { skA = clamp((ss - .06) * 2.2 * clamp(v / 5, .5, 1.3), .12, .4); sm = ss > .13 && v > 4.5 ? 60 * (ss - .1) * clamp(v / 5, .4, 1.5) : 0; }
      if (pl.acc > 12 && v > .05 && v < 2.2) { skA = Math.max(skA, .3); sm = Math.max(sm, 16); } // launch wheelspin
    }
    const nW = R ? 4 : 2, ch = Math.cos(yaw), sh = Math.sin(yaw);
    for (let q = 0; q < nW; q++) { const lx = q & 1 ? -.19 : .19, lz = q < 2 ? -.3 : .3; B.wN[q][0] = cx + lx * ch + lz * sh; B.wN[q][1] = cz - lx * sh + lz * ch; }
    if (skA > 0) {
      if (B.hasW) for (let q = 0; q < nW; q++) skid.add(B.wL[q][0], B.wL[q][1], B.wN[q][0], B.wN[q][1], .07, skA);
      for (let q = 0, n = emitN(sm, dt); q < n; q++) { const w = B.wN[(Math.random() * nW) | 0]; smoke.emit(w[0], .12, w[1], rand(-.4, .4), rand(.3, .8), rand(-.4, .4), '#4a4f5e', rand(.6, 1.1)); }
      for (let q = 0; q < 4; q++) { B.wL[q][0] = B.wN[q][0]; B.wL[q][1] = B.wN[q][1]; }
    }
    B.hasW = skA > 0;
    /* nitro trail + speed lines (per-second rates) */
    if (pl.nitroT > 0 && state === 'play') {
      const fx = Math.sin(hd), fz = Math.cos(hd);
      for (let q = 0, n = emitN(48, dt); q < n; q++) sparks.emit(x - fx * .45 + rand(-.06, .06), .16, z - fz * .45 + rand(-.06, .06), -fx * rand(.5, 1.5), rand(.2, .8), -fz * rand(.5, 1.5), Math.random() < .5 ? '#5ef0ff' : '#b8f8ff', rand(.25, .5));
      for (let q = 0, n = emitN(84, dt); q < n; q++) { const side = rand(-.9, .9); lines.emit(x + fz * side + fx * rand(-.2, 1.2), rand(.08, .6), z - fx * side + fz * rand(-.2, 1.2), fx, fz, rand(.4, .9), 7); }
    } else if (fx.odT > 0 && state === 'play') {   // overdrive: orange exhaust flames + lighter speed lines
      const fx_ = Math.sin(hd), fz = Math.cos(hd);
      for (let q = 0, n = emitN(30, dt); q < n; q++) sparks.emit(x - fx_ * .45 + rand(-.06, .06), .15, z - fz * .45 + rand(-.06, .06), -fx_ * rand(.4, 1.2), rand(.2, .6), -fz * rand(.4, 1.2), Math.random() < .5 ? '#ff9a2a' : '#ffd27a', rand(.2, .4));
      for (let q = 0, n = emitN(36, dt); q < n; q++) { const side = rand(-.9, .9); lines.emit(x + fz * side + fx_ * rand(-.2, 1.2), rand(.08, .6), z - fx_ * side + fz * rand(-.2, 1.2), fx_, fz, rand(.3, .7), 7); }
    }
    updateCarFx(dt);
  }
  /* active power-up looks on the player car: shield bubble, ghost fade, magnet pulse */
  function updateCarFx(dt) {
    if (!shieldG) return;
    const live = state === 'play' || state === 'tutpause' || state === 'busting';
    shieldG.visible = live && fx.shield;
    if (shieldG.visible) { shieldWire.rotation.y += dt * .9; shieldWire.rotation.x += dt * .35; shieldMat.opacity = .15 + .03 * Math.sin(rt * 3); }
    const gh = live && fx.ghostT > 0;
    const want = gh ? .38 : live && fx.safeT > 0 ? 1 - .55 * clamp(fx.safeT / fx.safeMax, 0, 1) : 1;
    carOp += (want - carOp) * expK(10, dt); if (Math.abs(carOp - want) < .005) carOp = want;
    if (Math.abs(carOp - carOpSet) > .01 || (carOp === 1 && carOpSet !== 1)) { carCall(carModel, 'setOpacity', carOp); carOpSet = carOp; }
    ghostGlow.visible = gh || carOp < .95;
    if (ghostGlow.visible) ghostGlow.material.opacity = .5 * (1 - carOp) / .62;
    magRing.visible = live && fx.magnetT > 0;
    if (magRing.visible) {
      const f = (rt * 1.1) % 1, fade = clamp(fx.magnetT / .6, 0, 1);
      magRing.scale.setScalar(.55 + f * (MAG_R - .55)); magRing.material.opacity = .55 * (1 - f) * fade;
    }
  }
  /* cop paths are grid polylines with hard 90° corners: render them through a short moving average so units
     round corners instead of pivoting (straight runs are unchanged; logic/collision still use the raw path) */
  const CSM = 6, cpA = [0, 0], cpB = [0, 0];
  function pathAt(c, i, out) {
    i = clamp(i, 0, c.n - 1);
    const n1 = c.n - 1; let sx = 0, sz = 0;
    if (n1 < 1) { out[0] = c.px[0]; out[1] = c.pz[0]; return out; }
    /* indices reflect at the path ends, matching the ping-pong motion → units ease into the turnaround instead of bouncing */
    for (let q = -CSM; q <= CSM; q++) { let j = Math.abs(i + q); j = j > n1 ? Math.max(0, 2 * n1 - j) : j; sx += c.px[j]; sz += c.pz[j]; }
    out[0] = sx / (2 * CSM + 1); out[1] = sz / (2 * CSM + 1); return out;
  }
  function updateCops(dt, alpha) {
    const live = state === 'play';
    for (const c of cops.slice()) {
      pathAt(c, c.pi == null ? c.i : c.pi, cpA); pathAt(c, c.i, cpB);
      let x = cpA[0] + (cpB[0] - cpA[0]) * alpha, z = cpA[1] + (cpB[1] - cpA[1]) * alpha;
      pathAt(c, c.i + c.d * 3, cpA); pathAt(c, c.i - c.d * 2, cpB);
      const hx = cpA[0] - cpB[0], hz = cpA[1] - cpB[1];
      let sp = live || state === 'intro' ? Math.hypot(c.x - c.ox, c.z - c.oz) / STEP : 0, acc = live ? c.acc : 0;
      if (c.conv && crash) {
        /* drive in on a curve from where it was, braking (ease-out) into its slot, then swing to its box-in angle */
        const C = c.conv, u0 = clamp((crash.ct - C.t0) / C.dur, 0, 1), om = 1 - u0, u = 1 - om * om * om, m = 1 - u;
        x = m * m * C.sx + 2 * m * u * C.ax + u * u * C.ex; z = m * m * C.sz + 2 * m * u * C.az + u * u * C.ez;
        const dx = 2 * m * (C.ax - C.sx) + 2 * u * (C.ex - C.ax), dz = 2 * m * (C.az - C.sz) + 2 * u * (C.ez - C.az), dl = Math.hypot(dx, dz);
        sp = u0 > 0 && u0 < 1 ? dl * 3 * om * om / C.dur : 0;
        if (dt > 0) { acc = (sp - C.lsp) / dt; C.lsp = sp; } else acc = 0;
        let th = dl > 1e-4 && u0 < 1 ? Math.atan2(dx, dz) : c.hd;
        if (u0 <= 0) th = C.shd;
        const bl = clamp((u0 - .55) / .45, 0, 1);
        c.hd = th + angTo(th, C.hd) * ease(bl);
        if (u0 > 0 && u0 < .9 && sp > 2) for (let q = 0, n = emitN(10, dt); q < n; q++) smoke.emit(x, .1, z, rand(-.3, .3), rand(.2, .5), rand(-.3, .3), '#3e4250', rand(.4, .8));
        if (u0 >= 1 && !C.done) { C.done = true; c.body.pitch.v += 1.4; c.body.heave.v -= .2; smoke.burst(x, z, '#454a58', 5, .8, 1, .8); }
      } else if (Math.abs(hx) + Math.abs(hz) > .01 && !c.rb) {
        /* follow the smoothed path tangent closely; only big swings (turnarounds) are eased */
        const dh = angTo(c.hd, Math.atan2(hx, hz)); c.hd += dh * expK(Math.abs(dh) > .5 ? 9 : 30, dt);
      }
      let hdR = c.hd;
      if (c.kb && dt > 0) {   // shove offset (shield hit / bump): damped spring back onto its route
        const K = c.kb, n = Math.min(8, Math.ceil(dt / SUB)), h = dt / n;
        for (let q = 0; q < n; q++) { K.vx += (-49 * K.x - 8.4 * K.vx) * h; K.vz += (-49 * K.z - 8.4 * K.vz) * h; K.x += K.vx * h; K.z += K.vz * h; }
        x += K.x; z += K.z;
        if (Math.abs(K.x) + Math.abs(K.z) + Math.abs(K.vx) + Math.abs(K.vz) < 2e-3) c.kb = null;
      }
      if (c.rb) {
        rbStep(c.rb, dt); x += c.rb.x; z += c.rb.z; hdR += c.rb.a; sp = Math.hypot(c.rb.vx, c.rb.vz);
        const rs = sp + Math.abs(c.rb.w) * .22;
        if (rs > 1) for (let q = 0, n = emitN(22 * clamp(rs / 4, 0, 1.5), dt); q < n; q++) smoke.emit(x + rand(-.2, .2), .12, z + rand(-.2, .2), rand(-.4, .4), rand(.3, .8), rand(-.4, .4), '#4a4f5e', rand(.6, 1.1));
      }
      const yr = c.phd == null || !(dt > 0) ? 0 : clamp(angTo(c.phd, hdR) / dt, -30, 30); c.phd = hdR;
      c.yr += (yr - c.yr) * expK(10, dt);
      /* lighter suspension for the units: lean into turns, brake dive, squat */
      const crashing = !!c.rb;
      const roll = spring(c.body.roll, crashing ? 0 : clamp(sp * c.yr * .0022, -.09, .09), 14, .5, dt);
      const pitch = spring(c.body.pitch, crashing ? 0 : clamp(-acc * .008, -.07, .07), 12, .5, dt);
      const heave = spring(c.body.heave, 0, 18, .45, dt);
      c.mesh.position.set(x, clamp(heave, -.03, .06), z);
      c.mesh.rotation.set(clamp(pitch, -.25, .25), hdR, clamp(roll, -.3, .3));
      carCall(c.mesh, 'tick', rt, dt, sp);
      if (c.stun > 0) {   // EMP'd: light bar dead, wheels still, a few sparks crawling over the body
        const u = c.mesh.userData;
        if (u.sirR) { u.sirR.material.opacity = 0; u.sirB.material.opacity = 0; }
        if (u.barR) { u.barR.color.setHex(0x3a0a0c); u.barB.color.setHex(0x0a1240); }
        if (u.flashPool) u.flashPool.material.opacity = 0;
        for (let q = 0, n = emitN(high() ? 9 : 4, dt); q < n; q++) sparks.emit(x + rand(-.2, .2), rand(.25, .45), z + rand(-.2, .2), rand(-.5, .5), rand(.6, 1.4), rand(-.5, .5), Math.random() < .6 ? PU.emp.color : '#ffffff', rand(.15, .3));
      }
      const spawning = st - c.born < c.grace;
      let op = spawning ? .35 + .25 * Math.sin(rt * 20) : 1, lop = c.baseOp;
      if (spawning) lop = c.baseOp * (.6 + .6 * Math.abs(Math.sin(rt * 8)));
      if (c === highlightCop && state === 'tutpause') { lop = .45 + .35 * Math.abs(Math.sin(rt * 6)); op = 1; }
      if (c.leaving) { c.fade = (c.fade == null ? 1 : c.fade) - dt * 1.6; op = Math.max(0, c.fade); lop = c.baseOp * op; if (c.fade <= 0) { sparks.burst(c.x, c.z, c.color, 8, 1.5, 2, .5); removeCops([c]); continue; } }
      if (Math.abs(op - c.op) > .02 || (op === 1 && c.op !== 1)) { carCall(c.mesh, 'setOpacity', op); c.op = op; }
      c.line.material.opacity = c.stun > 0 ? lop * .3 : lop;
      const lu = c.line.userData;
      if (c === highlightCop && state === 'tutpause') c.line.geometry.setDrawRange(0, Infinity);
      else { const k = lu.ki[clamp(c.i, 0, c.n - 1)], s0 = c.d > 0 ? Math.max(0, k - 1) : Math.max(0, k - ROUTE_AHEAD), s1 = c.d > 0 ? Math.min(lu.segs, k + ROUTE_AHEAD) : Math.min(lu.segs, k + 1); c.line.geometry.setDrawRange(s0 * 6, Math.max(0, s1 - s0) * 6); }
    }
  }
  function updateItems(dt) {
    updatePickups(dt);
    if (fx.magnetT > 0 && state === 'play') { magTrail(item, dt); magTrail(jewel, dt); }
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
  function magTrail(o, dt) {
    if (!o || !o.mag) return;
    const dx = carRoot.position.x - o.x, dz = carRoot.position.z - o.z, d = Math.hypot(dx, dz) || 1;
    for (let q = 0, n = emitN(26, dt); q < n; q++) sparks.emit(o.x, rand(.2, .45), o.z, dx / d * rand(2, 4), rand(0, .4), dz / d * rand(2, 4), Math.random() < .6 ? PU.magnet.color : '#ffd0d8', rand(.15, .3));
  }
  function updatePickups(dt) {
    for (const p of puSlots) {
      if (!p.on) continue;
      const s = Math.min(1, p.t * 4), pop = s * (1 + .3 * Math.sin(s * Math.PI)), out = clamp(PU_LIFE - p.t, 0, 1);
      p.g.scale.setScalar(Math.max(.01, pop * (out < 1 ? ease(out) : 1)));
      p.spin.rotation.y = Math.sin(rt * 2.4 + p.ph) * .55; p.tilt.position.y = .5 + Math.sin(rt * 3 + p.ph) * .06;
      p.glow.material.opacity = .3 + .06 * Math.sin(rt * 4 + p.ph);
      p.base.rotation.z += dt * 1.4;
      /* last 4 s: the base ring tightens (no blinking) so a pickup about to vanish reads as urgent */
      const late = clamp((PU_LIFE - p.t) / 4, 0, 1); p.base.scale.setScalar(.7 + .3 * late); p.base.material.opacity = .75 - .25 * (1 - late);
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
    puHud.shield = fx.shield ? 1 : 0; puHud.emp = fx.empT / PU.emp.dur; puHud.ghost = fx.ghostT / PU.ghost.dur; puHud.magnet = fx.magnetT / PU.magnet.dur; puHud.overdrive = fx.odT / PU.overdrive.dur;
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
      helicopter: !!(heli && heli.on), pu: puHud
    });
  }

  /* ---------- positional audio (siren of nearest live cop, chopper rotor) ---------- */
  const panV = new THREE.Vector3();
  function panOf(x, z) { if (!camera) return 0; panV.set(x, .3, z).project(camera); return clamp(panV.x, -1, 1) || 0; }
  function audioScene() {
    let best = null, bd = 1e9;
    for (const c of cops) { if (c.leaving || c.stun > 0 || st - c.born < c.grace) continue; const d = Math.hypot(c.x - pl.x, c.z - pl.z); if (d < bd) { bd = d; best = c; } }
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
      if (stateT > .7) timeScale = Math.min(1, timeScale + dt * 2);
      if (stateT > BUST_HOLD && !resultDone) { resultDone = true; state = 'ended'; ui('busted', crash.stats); }
    } else if (state === 'clearing') {
      pl.v *= Math.exp(-dt * 6);
      if (stateT > 1.4 && !resultDone) { resultDone = true; state = 'ended'; ui('cleared', crash.stats); }
    }
    const alpha = state === 'play' ? clamp(acc / STEP, 0, 1) : 1;
    if (crash && crash.kind === 'bust') crash.ct += dt;

    updateCar(sdt, alpha);
    updateCops(sdt, alpha);
    updateItems(sdt);
    updateArrows();
    updateHeliVisual(sdt);
    sparks.update(sdt); smoke.update(sdt); lines.update(sdt); skid.update(sdt); updateDebris(sdt); updateRings(sdt);
    if (rain && rain.tick) rain.tick(sdt, cam.lx, cam.lz + 2);
    if (city && city.userData.tick) city.userData.tick(sdt);
    updateCamera(dt);
    if (state === 'play' && (engT += dt) > .05) { engT = 0; au('engineSet', pl.v, pl.nitroT > 0); audioScene(); }
    pushHud();
    drawMinimap(alpha);
  }

  /* ---------- mini-map (bottom-left HUD): streets cached per city, live dots for player, cops, loot ---------- */
  const MM = { el: null, ctx: null, base: null, key: null, w: 0, h: 0, sc: 1, x0: 0, z0: 0, pad: 6, dpr: 1 };
  addEventListener('resize', () => { MM.key = null; });
  function mmSetup() {
    if (!MM.el) { MM.el = document.getElementById('mmap'); if (!MM.el) return false; MM.ctx = MM.el.getContext('2d'); }
    if (MM.key === city && MM.base) return true;
    const O = .75, x0 = gx(0) - O, x1 = gx(M.NX) + O, z0 = gz(0) - O, z1 = gz(M.NZ) + O, ww = x1 - x0, wh = z1 - z0;
    const maxW = Math.min(190, innerWidth * .32), maxH = Math.min(250, innerHeight * .22), pad = MM.pad = 3, sc = Math.min((maxW - pad * 2) / ww, (maxH - pad * 2) / wh);
    MM.w = Math.round(ww * sc + pad * 2); MM.h = Math.round(wh * sc + pad * 2); MM.sc = sc; MM.x0 = x0; MM.z0 = z0;
    const dpr = MM.dpr = Math.min(window.devicePixelRatio || 1, 3);
    MM.el.width = MM.w * dpr; MM.el.height = MM.h * dpr; MM.el.style.width = MM.w + 'px'; MM.el.style.height = MM.h + 'px';
    const b = MM.base = document.createElement('canvas'); b.width = MM.el.width; b.height = MM.el.height;
    const g = b.getContext('2d'); g.scale(dpr, dpr);
    const X = x => pad + (x - x0) * sc, Z = z => pad + (z - z0) * sc;
    const rect = (cx, cz, w, d, col) => { g.fillStyle = col; g.fillRect(X(cx - w / 2), Z(cz - d / 2), w * sc, d * sc); };
    const mini = M.mini || { b: [], g: [], lot: [], tree: [] }, av = M.avenues || {}, ais = av.is || [], ajs = av.js || [], al = av.alleySet || new Set();
    let r = 1234567; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
    /* ground + pavement slab */
    g.fillStyle = mini.ground || '#0c0f16'; g.fillRect(0, 0, MM.w, MM.h);
    g.fillStyle = '#272c38'; g.fillRect(X(gx(0) - .62), Z(gz(0) - .62), (gx(M.NX) - gx(0) + 1.24) * sc, (gz(M.NZ) - gz(0) + 1.24) * sc);
    if (mini.water) { g.fillStyle = '#0d2a44'; const sx = X(mini.water.shore); if (mini.water.side > 0) g.fillRect(sx, 0, MM.w - sx, MM.h); else g.fillRect(0, 0, sx, MM.h); }
    if (M.river >= 0) { const za = Z(gz(M.river) + .42), zb = Z(gz(M.river + 1) - .42); g.fillStyle = '#0f3554'; g.fillRect(0, za, MM.w, zb - za); g.fillStyle = 'rgba(120,190,255,.25)'; for (let k = 0; k < 14; k++) g.fillRect(rnd() * MM.w, za + rnd() * (zb - za), 4, .8); }
    /* lots, parks, trees */
    for (const [x, z, w, d] of mini.lot) { rect(x, z, w, d, '#1b1d22'); g.fillStyle = 'rgba(220,220,210,.35)'; const n = Math.max(2, Math.floor(Math.max(w, d) / .24)); for (let k = 1; k < n; k++) { if (w >= d) g.fillRect(X(x - w / 2 + w * k / n), Z(z - d / 2), .6, d * sc * .4); else g.fillRect(X(x - w / 2), Z(z - d / 2 + d * k / n), w * sc * .4, .6); } }
    for (const [x, z, w, d] of mini.g) rect(x, z, w, d, '#1f5232');
    /* buildings: shadow, roof shaded by height/kind, rim light, rooftop units */
    const roof = (h, kind) => kind === 'tower' ? [70, 86, 122] : kind === 'ware' ? [78, 68, 58] : kind === 'slab' ? [76, 78, 86] : [44 + h * 22, 50 + h * 24, 70 + h * 26];
    for (const [x, z, w, d, h, kind] of mini.b) {
      const sh = Math.min(3, 1 + h * 1.6);
      g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(X(x - w / 2) + sh * .6, Z(z - d / 2) + sh, w * sc, d * sc);
      const c = roof(h || .6, kind); g.fillStyle = 'rgb(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ')'; g.fillRect(X(x - w / 2), Z(z - d / 2), w * sc, d * sc);
      g.fillStyle = 'rgba(255,255,255,.16)'; g.fillRect(X(x - w / 2), Z(z - d / 2), w * sc, .8); g.fillRect(X(x - w / 2), Z(z - d / 2), .8, d * sc);
      if (kind === 'tower' || h > 1) { g.strokeStyle = mini.accent || '#3df0ff'; g.globalAlpha = .55; g.lineWidth = .8; g.strokeRect(X(x - w / 2) + 1.2, Z(z - d / 2) + 1.2, w * sc - 2.4, d * sc - 2.4); g.globalAlpha = 1; }
      if (w * sc > 6 && d * sc > 6) { g.fillStyle = 'rgba(20,24,32,.7)'; const n = 1 + (rnd() * 2 | 0); for (let k = 0; k < n; k++) g.fillRect(X(x - w / 4 + rnd() * w / 2) - 1, Z(z - d / 4 + rnd() * d / 2) - 1, 2.2, 2.2); }
      if (rnd() < .35) { g.fillStyle = rnd() < .5 ? 'rgba(255,214,120,.85)' : 'rgba(120,230,255,.8)'; g.fillRect(X(x - w / 2 + rnd() * w) - .5, Z(z - d / 2 + rnd() * d) - .5, 1.2, 1.2); }
    }
    for (const [x, z, s] of mini.tree) { g.fillStyle = '#2f8a4c'; g.beginPath(); g.arc(X(x), Z(z), Math.max(1.1, s * sc * .9), 0, 6.2832); g.fill(); g.fillStyle = 'rgba(160,255,170,.25)'; g.beginPath(); g.arc(X(x) - .4, Z(z) - .4, Math.max(.5, s * sc * .4), 0, 6.2832); g.fill(); }
    if (mini.landmark) {   /* the city's monument block: gold plaza with a star */
      const L = mini.landmark, lx = X(L.x - L.w / 2), lz = Z(L.z - L.d / 2), lw = L.w * sc, ld = L.d * sc, cx = X(L.x), cz = Z(L.z), r = Math.min(lw, ld) * .32;
      g.fillStyle = '#3a3220'; g.fillRect(lx, lz, lw, ld); g.strokeStyle = 'rgba(255,208,112,.85)'; g.lineWidth = 1.2; g.strokeRect(lx + .6, lz + .6, lw - 1.2, ld - 1.2);
      g.shadowColor = '#ffd070'; g.shadowBlur = 8; g.fillStyle = '#ffd070'; g.beginPath();
      for (let k = 0; k < 10; k++) { const a = k * Math.PI / 5 - Math.PI / 2, rr = k % 2 ? r * .42 : r; g.lineTo(cx + Math.cos(a) * rr, cz + Math.sin(a) * rr); }
      g.closePath(); g.fill(); g.shadowBlur = 0;
    }
    /* roads: asphalt with square caps so junctions close, then paint */
    const roadOf = e => { const ave = e[0] === 'v' ? ais.indexOf(+e.slice(1).split(',')[0]) >= 0 : ajs.indexOf(+e.split(',')[1]) >= 0; return { ave, alley: al.has(e), hw: ave ? .7 : al.has(e) ? .26 : .4 }; };
    const each = fn => { for (let i = 0; i < M.NX; i++) for (let j = 0; j <= M.NZ; j++) fn('h' + i + ',' + j, i, j, i + 1, j); for (let i = 0; i <= M.NX; i++) for (let j = 0; j < M.NZ; j++) fn('v' + i + ',' + j, i, j, i, j + 1); };
    g.lineCap = 'square';
    each((e, i1, j1, i2, j2) => { if (M.closed.has(e)) return; const R = roadOf(e); g.strokeStyle = R.alley ? '#2a2e38' : '#1a1d25'; g.lineWidth = R.hw * 2 * sc; g.beginPath(); g.moveTo(X(gx(i1)), Z(gz(j1))); g.lineTo(X(gx(i2)), Z(gz(j2))); g.stroke(); });
    g.lineCap = 'butt';
    each((e, i1, j1, i2, j2) => {
      if (M.closed.has(e)) return; const R = roadOf(e); if (R.alley) return;
      const ax = X(gx(i1)), az = Z(gz(j1)), bx = X(gx(i2)), bz = Z(gz(j2)), hz = e[0] === 'h', t = .6 * sc;
      const sx = hz ? ax + t : ax, sz = hz ? az : az + t, ex = hz ? bx - t : bx, ez = hz ? bz : bz - t;
      if (R.ave) { g.strokeStyle = 'rgba(240,184,48,.9)'; g.lineWidth = .8; g.setLineDash([]); for (const o of [-.6, .6]) { g.beginPath(); g.moveTo(sx + (hz ? 0 : o), sz + (hz ? o : 0)); g.lineTo(ex + (hz ? 0 : o), ez + (hz ? o : 0)); g.stroke(); } }
      else { g.strokeStyle = 'rgba(216,200,144,.55)'; g.lineWidth = .7; g.setLineDash([2, 2]); g.beginPath(); g.moveTo(sx, sz); g.lineTo(ex, ez); g.stroke(); g.setLineDash([]); }
    });
    /* closed streets: striped barriers at both mouths */
    const stripes = (x, z, w, d) => { const n = 5; for (let k = 0; k < n; k++) { g.fillStyle = k % 2 ? '#ffffff' : '#ff2a3a'; if (w > d) g.fillRect(x - w / 2 + w * k / n, z - d / 2, w / n, d); else g.fillRect(x - w / 2, z - d / 2 + d * k / n, w, d / n); } };
    for (const e of M.closed) {
      const [a, bb] = e.slice(1).split(',').map(Number), hz = e[0] === 'h', river = M.river >= 0 && !hz && bb === M.river;
      const A = hz ? gx(a) : gz(bb), B = hz ? gx(a + 1) : gz(bb + 1), c = hz ? gz(bb) : gx(a);
      for (const u of [A + .66, B - .66]) { const px = hz ? X(u) : X(c), pz = hz ? Z(c) : Z(u), L = .86 * sc; stripes(px, pz, hz ? 1.6 : L, hz ? L : 1.6); }
      if (!river) { g.strokeStyle = 'rgba(255,42,58,.55)'; g.lineWidth = 1; const mx = hz ? X((A + B) / 2) : X(c), mz = hz ? Z(c) : Z((A + B) / 2), k = 2.2; g.beginPath(); g.moveTo(mx - k, mz - k); g.lineTo(mx + k, mz + k); g.moveTo(mx + k, mz - k); g.lineTo(mx - k, mz + k); g.stroke(); }
    }
    /* border barricade */
    g.lineWidth = 1.6; g.setLineDash([3, 3]);
    const bx0 = X(gx(0) - .62), bz0 = Z(gz(0) - .62), bw = (gx(M.NX) - gx(0) + 1.24) * sc, bh = (gz(M.NZ) - gz(0) + 1.24) * sc;
    g.strokeStyle = '#ff2a3a'; g.strokeRect(bx0, bz0, bw, bh); g.lineDashOffset = 3; g.strokeStyle = '#ffffff'; g.strokeRect(bx0, bz0, bw, bh); g.setLineDash([]); g.lineDashOffset = 0;
    MM.key = city; MM.trail = [];
    return true;
  }
  /* tiny top-down car: body, cabin, lights; heading (fx, fz) in map space */
  function mmCar(g, px, pz, hd, body, roofCol, glow, bar) {
    g.save(); g.translate(px, pz); g.rotate(Math.atan2(Math.cos(hd), Math.sin(hd)) - Math.PI / 2);
    const W = 4.4, L = 8;
    if (glow) { g.shadowColor = glow; g.shadowBlur = 7; }
    g.fillStyle = body; g.fillRect(-W / 2, -L / 2, W, L); g.shadowBlur = 0;
    g.fillStyle = roofCol; g.fillRect(-W / 2 + .8, -L / 2 + 2.2, W - 1.6, L - 4);
    g.fillStyle = 'rgba(160,220,255,.9)'; g.fillRect(-W / 2 + .9, L / 2 - 2.4, W - 1.8, 1);  // windshield (front = +y)
    g.fillStyle = '#fff6c0'; g.fillRect(-W / 2 + .3, L / 2 - .7, 1.1, .7); g.fillRect(W / 2 - 1.4, L / 2 - .7, 1.1, .7);
    g.fillStyle = '#ff3040'; g.fillRect(-W / 2 + .3, -L / 2, 1.1, .6); g.fillRect(W / 2 - 1.4, -L / 2, 1.1, .6);
    if (bar) { g.shadowColor = bar[0]; g.shadowBlur = 6; g.fillStyle = bar[0]; g.fillRect(-W / 2 + .6, -.5, W / 2 - .6, 1.2); g.shadowColor = bar[1]; g.fillStyle = bar[1]; g.fillRect(0, -.5, W / 2 - .6, 1.2); g.shadowBlur = 0; }
    g.restore();
  }
  function drawMinimap(alpha) {
    if (!city || !pl || !mmSetup()) return;
    const g = MM.ctx, pad = MM.pad, sc = MM.sc, dpr = MM.dpr;
    const P = (x, z) => [Math.max(3, Math.min(MM.w - 3, pad + (x - MM.x0) * sc)), Math.max(3, Math.min(MM.h - 3, pad + (z - MM.z0) * sc))];
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, MM.el.width, MM.el.height); g.drawImage(MM.base, 0, 0);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const pulse = .5 + .5 * Math.sin(rt * 6);
    /* cop routes ahead */
    g.lineWidth = 1.2; g.strokeStyle = 'rgba(255,70,90,.4)'; g.setLineDash([2, 2]);
    for (const c of cops) {
      if (!c.px || c.leaving) continue;
      g.beginPath(); let started = false;
      for (let k = 0; k <= 10; k++) { const j = c.i + c.d * k; if (j < 0 || j >= c.n) break; const q = P(c.px[j], c.pz[j]); if (!started) { g.moveTo(q[0], q[1]); started = true; } else g.lineTo(q[0], q[1]); }
      g.stroke();
    }
    g.setLineDash([]);
    /* loot */
    if (item) {
      const p = P(item.x, item.z), col = item.kind === 'badge' ? '#3d8bff' : item.kind === 'exit' ? '#5ef0a0' : '#ffc23d';
      g.strokeStyle = col; g.globalAlpha = 1 - pulse * .8; g.lineWidth = 1.3; g.beginPath(); g.arc(p[0], p[1], 5 + pulse * 5, 0, 6.2832); g.stroke(); g.globalAlpha = 1;
      g.shadowColor = col; g.shadowBlur = 8;
      if (item.kind === 'cash') { g.fillStyle = '#3fbf6a'; g.fillRect(p[0] - 4, p[1] - 2.6, 8, 5.2); g.fillStyle = '#ffe08a'; g.fillRect(p[0] - .8, p[1] - 2.6, 1.6, 5.2); }
      else if (item.kind === 'exit') { g.fillStyle = col; g.beginPath(); g.moveTo(p[0], p[1] - 4.5); g.lineTo(p[0] + 4.5, p[1]); g.lineTo(p[0] + 3, p[1]); g.lineTo(p[0] + 3, p[1] + 3.5); g.lineTo(p[0] - 3, p[1] + 3.5); g.lineTo(p[0] - 3, p[1]); g.lineTo(p[0] - 4.5, p[1]); g.closePath(); g.fill(); }
      else { g.fillStyle = col; g.beginPath(); for (let k = 0; k < 10; k++) { const a = k * Math.PI / 5 - Math.PI / 2, rr = k % 2 ? 1.8 : 4.2; g.lineTo(p[0] + Math.cos(a) * rr, p[1] + Math.sin(a) * rr); } g.closePath(); g.fill(); }
      g.shadowBlur = 0;
    }
    /* power-ups: coloured disc with the kind's initial */
    g.font = '800 6px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const q of puSlots) {
      if (!q.on) continue;
      const p = P(q.x, q.z), D = PU[q.type], r = 3.8 * clamp((PU_LIFE - q.t) / 1, .3, 1);
      g.shadowColor = D.color; g.shadowBlur = 7; g.fillStyle = D.color; g.beginPath(); g.arc(p[0], p[1], r, 0, 6.2832); g.fill(); g.shadowBlur = 0;
      g.strokeStyle = 'rgba(5,7,14,.8)'; g.lineWidth = .8; g.stroke();
      g.fillStyle = '#070a12'; g.fillText(D.name[0], p[0], p[1] + .4);
    }
    g.textBaseline = 'alphabetic';
    if (jewel) { const p = P(jewel.x, jewel.z); g.shadowColor = '#ff6ad5'; g.shadowBlur = 8; g.fillStyle = '#ff9ae6'; g.beginPath(); g.moveTo(p[0], p[1] - 4); g.lineTo(p[0] + 3.5, p[1]); g.lineTo(p[0], p[1] + 4); g.lineTo(p[0] - 3.5, p[1]); g.closePath(); g.fill(); g.shadowBlur = 0; }
    /* cops: black-and-white cruisers with flashing bars */
    for (const c of cops) {
      const x = c.ox + (c.x - c.ox) * alpha, z = c.oz + (c.z - c.oz) * alpha, p = P(x, z), on = Math.sin(rt * 12 + c.born * 3) > 0;
      g.globalAlpha = c.leaving ? Math.max(0, c.fade == null ? 1 : c.fade) : st - c.born < c.grace ? .5 : 1;
      g.fillStyle = on ? 'rgba(255,40,60,.25)' : 'rgba(60,110,255,.25)'; g.beginPath(); g.arc(p[0], p[1], 7, 0, 6.2832); g.fill();
      mmCar(g, p[0], p[1], c.hd || 0, '#f2f4f8', '#15171e', null, on ? ['#ff2a3a', '#3d6bff'] : ['#3d6bff', '#ff2a3a']);
    }
    g.globalAlpha = 1;
    if (heli && heli.on) {
      const p = P(heli.x, heli.z); g.fillStyle = 'rgba(255,240,200,.12)'; g.beginPath(); g.arc(p[0], p[1], 9, 0, 6.2832); g.fill();
      g.strokeStyle = '#ff3df0'; g.lineWidth = 1.2; g.save(); g.translate(p[0], p[1]); g.rotate(rt * 14); g.beginPath(); g.moveTo(-6, 0); g.lineTo(6, 0); g.moveTo(0, -6); g.lineTo(0, 6); g.stroke(); g.restore();
      g.fillStyle = '#2a2f3a'; g.fillRect(p[0] - 2, p[1] - 2, 4, 4);
    }
    /* player */
    MM.trail = MM.trail || []; MM.tt = (MM.tt || 0) + 1;
    if (MM.tt % 4 === 0) { MM.trail.push([pl.vx != null ? pl.vx : pl.x, pl.vz != null ? pl.vz : pl.z]); if (MM.trail.length > 20) MM.trail.shift(); }
    for (let k = 0; k < MM.trail.length; k++) { const q = P(MM.trail[k][0], MM.trail[k][1]); g.fillStyle = 'rgba(0,240,255,' + (k / MM.trail.length * .45).toFixed(3) + ')'; g.fillRect(q[0] - .8, q[1] - .8, 1.6, 1.6); }
    const px = pl.pvx != null ? pl.pvx + (pl.vx - pl.pvx) * alpha : pl.x, pz = pl.pvz != null ? pl.pvz + (pl.vz - pl.pvz) * alpha : pl.z;
    const p = P(px, pz);
    mmCar(g, p[0], p[1], pl.vhd != null ? pl.vhd : 0, '#ffd23d', '#2a2410', '#00f0ff', null);
    g.font = '700 8px monospace'; g.fillStyle = 'rgba(0,240,255,.85)'; g.textAlign = 'center'; g.fillText('N', MM.w / 2, 9);
    const hc = heat >= 4 ? '255,59,78' : heat >= 2 ? '255,194,61' : '0,240,255';
    if (MM.hc !== hc) { MM.hc = hc; MM.el.style.boxShadow = 'inset 0 0 0 1px rgba(' + hc + ',.6),0 0 16px rgba(' + hc + ',.25)'; }
  }

  /* ---------- lifecycle ---------- */
  function begin(fast) {
    reset();
    la.x = 0; la.z = 0; laV.x = laV.z = laV.vx = laV.vz = 0; state = 'intro'; stateT = 0; introLen = fast ? .9 : 1.6; paused = false;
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
    if (sparks) { sparks.clear(); smoke.clear(); lines.clear(); skid.clear(); clearDebris(); }
    if (loot) loot.visible = ring.visible = jewelG.visible = jewelRing.visible = heliG.visible = false;
    clearPowerups();
    jewel = null; item = null; state = 'idle'; timeScale = 1;
    au('setLayer', 1);
  }

  HT.game = { init, start, update, pause, resume, retry, quit, isPaused: () => paused, debug: () => ({ x: pl && pl.x, z: pl && pl.z, stopped: pl && pl.stopped, d: pl && pl.d, money, heists }),
    _probe: () => ({ pl, cops, cam, camera, carRoot, carTilt, state, acc, shake, la, fx, puSlots, item, jewel, heists, money }),
    _pu: { spawn: (type, x, z) => spawnPU(type, x == null ? null : { x, z }), bust: c => bust(c || cops[0]) } };
})(window.HT);

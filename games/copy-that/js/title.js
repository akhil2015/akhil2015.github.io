/* Heat Trail — title backdrop: endless cinematic night chase down a wet neon avenue */
(function (HT) {
  const T = HT.title = {};
  const rand = HT.rand;
  let W, scene, camera, inited = false;

  const LANES = [-.9, -.3, .3, .9];
  const RW = 1.65;            // road half width (4 lanes + parking strips)
  const SEG = 3.2, NSEG = 14, ZMIN = -17;
  const V = 6;                // chase speed (world scroll)
  const NEON = ['#ff3d8b', '#3df0ff', '#ffcf3d', '#7dff6a', '#b06bff', '#ff6a3d'];

  let segs = [], hero, cops = [], traffic = [], heli, rain, sparks;
  let t = 0, screen = 'start', shake = 0;
  const S = {}; // misc state

  function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const tx = new THREE.CanvasTexture(c); tx.anisotropy = 4; return tx; }
  function addMat(color, op, map) { return new THREE.MeshBasicMaterial({ map: map || W.poolTex, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: op }); }
  function flat(parent, mat, x, z, sx, sz, y) { const m = new THREE.Mesh(W.planeG, mat); m.rotation.x = -Math.PI / 2; m.scale.set(sx, sz, 1); m.position.set(x, y == null ? .021 : y, z); m.renderOrder = 1; parent.add(m); return m; }
  function box(parent, mat, sx, sy, sz, x, y, z) { const m = new THREE.Mesh(W.boxG, mat); m.scale.set(sx, sy, sz); m.position.set(x, y, z); parent.add(m); return m; }

  /* ---------- textures & shared materials ---------- */
  function roadTex(cross) {
    return canvasTex(256, 256, (g, w, h) => {
      const a = W.asphaltTex.image;
      for (let x = 0; x < w; x += a.width) for (let y = 0; y < h; y += a.height) g.drawImage(a, x, y);
      const px = u => w / 2 + u / (RW * 2) * w;
      // wet sheen streaks
      for (let i = 0; i < 14; i++) { g.fillStyle = 'rgba(70,90,140,.08)'; g.fillRect(Math.random() * w, 0, 2 + Math.random() * 6, h); }
      if (!cross) {
        g.fillStyle = '#d8b24a'; g.fillRect(px(-.04) - 2, 0, 3, h); g.fillRect(px(.04) - 1, 0, 3, h);
        g.fillStyle = 'rgba(230,230,220,.8)';
        for (const u of [-.6, .6]) g.fillRect(px(u) - 1.5, h * .1, 3, h * .45);
        for (const u of [-1.22, 1.22]) g.fillRect(px(u) - 1, 0, 2, h);
      } else {
        g.fillStyle = 'rgba(235,235,225,.78)';
        for (const v0 of [.02, .84]) for (let u = -RW + .12; u < RW - .1; u += .26) g.fillRect(px(u), h * v0, w * .14 / (RW * 2), h * .13);
        g.fillRect(px(-RW + .1), h * .17, px(0) - px(-RW + .1), 3);
        g.fillRect(px(0), h * .81, px(RW - .1) - px(0), 3);
      }
    });
  }
  function billboardTex() {
    return canvasTex(512, 160, (g, w, h) => {
      g.fillStyle = 'rgba(8,6,18,.92)'; g.fillRect(6, 6, w - 12, h - 12);
      g.strokeStyle = '#ff3d8b'; g.lineWidth = 7; g.shadowColor = '#ff3d8b'; g.shadowBlur = 24; g.strokeRect(14, 14, w - 28, h - 28);
      g.font = '900 76px Arial Black, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.shadowColor = '#3df0ff'; g.shadowBlur = 30; g.fillStyle = '#3df0ff'; g.fillText('COPY THAT', w / 2, h / 2 + 4);
      g.shadowBlur = 10; g.fillStyle = '#ffffff'; g.fillText('COPY THAT', w / 2, h / 2 + 4);
    });
  }

  let M = {};
  function mats() {
    const road = roadTex(false), cross = roadTex(true);
    M.road = new THREE.MeshStandardMaterial({ map: road, roughness: .3, metalness: .35 });
    M.cross = new THREE.MeshStandardMaterial({ map: cross, roughness: .3, metalness: .35 });
    M.side = new THREE.MeshStandardMaterial({ map: W.asphaltTex, roughness: .4, metalness: .3, color: '#9aa0b0' });
    const wt = W.walkTex.clone(); wt.needsUpdate = true; wt.wrapS = wt.wrapT = THREE.RepeatWrapping; wt.repeat.set(1.5, 5);
    M.walk = new THREE.MeshStandardMaterial({ map: wt, roughness: .55, metalness: .1 });
    M.lampStreak = addMat('#ff9a3a', .2);
    M.neonRef = NEON.map(c => addMat(c, .24));
    M.neonWalk = NEON.map(c => addMat(c, .2));
    M.mist = new THREE.SpriteMaterial({ map: W.glowTex, color: '#4a5c9a', blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: .07 });
    M.sigBox = new THREE.MeshStandardMaterial({ color: '#15181f', roughness: .6, metalness: .4 });
    M.sig = ['#ff2a2a', '#ffb02a', '#3dff8a'].map(c => new THREE.SpriteMaterial({ map: W.glowTex, color: c, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: .9 }));
    M.sigLens = ['#ff2a2a', '#ffb02a', '#3dff8a'].map(c => new THREE.MeshBasicMaterial({ color: c }));
    M.sigRef = ['#ff2a2a', '#ffb02a', '#3dff8a'].map(c => addMat(c, .16));
    M.bill = new THREE.MeshBasicMaterial({ map: billboardTex(), transparent: true, side: THREE.DoubleSide });
    M.billRef = addMat('#ff3d8b', .22);
  }

  /* ---------- avenue segments ---------- */
  function signColorsAdded(parent, n0) {
    const out = [];
    for (let k = n0; k < parent.children.length; k++) {
      const c = parent.children[k], i = W.signMats.indexOf(c.material);
      if (i >= 0) out.push({ i: i % NEON.length, z: c.position.z, y: c.position.y });
    }
    return out;
  }
  function makeSegment(k, rng) {
    const g = new THREE.Group(); g.position.z = ZMIN + k * SEG;
    const inter = k % 5 === 2;
    g.userData.inter = inter;
    // road
    const r = new THREE.Mesh(W.planeG, inter ? M.cross : M.road); r.rotation.x = -Math.PI / 2; r.scale.set(RW * 2, SEG, 1); r.position.set(0, 0, SEG / 2); g.add(r);
    for (const s of [-1, 1]) {
      if (inter) {
        const cs = new THREE.Mesh(W.planeG, M.side); cs.rotation.x = -Math.PI / 2; cs.scale.set(9, 1.8, 1); cs.position.set(s * (RW + 4.5), -.002, SEG / 2); g.add(cs);
        for (const [z0, z1] of [[0, .7], [2.5, SEG]]) {
          box(g, M.walk, 1.1, .08, z1 - z0, s * (RW + .55), .04, (z0 + z1) / 2);
          box(g, W.curbMat, .05, .09, z1 - z0, s * (RW + .02), .045, (z0 + z1) / 2);
          W.building(g, s * (RW + 2.2), (z0 + z1) / 2, 2.0, z1 - z0 - .1, 1.6 + rng() * 2.6, rng, { tall: 3.2 });
        }
        continue;
      }
      box(g, M.walk, 1.0, .08, SEG, s * (RW + .5), .04, SEG / 2);
      box(g, W.curbMat, .05, .09, SEG, s * (RW + .02), .045, SEG / 2);
      // front row with neon signs facing the street
      let z = .06;
      while (z < SEG - .5) {
        const d = Math.min(SEG - .06 - z, .9 + rng() * 1.1), dx = 1.2 + rng() * 1.0, h = 1.3 + rng() * 2.6 + (rng() < .12 ? 1.6 : 0);
        const n0 = g.children.length;
        W.building(g, s * (RW + 1.05 + dx / 2), z + d / 2, dx, d - .08, h, rng, { y: .08, signs: .65, face: s < 0 ? 'x' : '-x', tall: 3.4, signY: .55, signScale: Math.min(1, d) });
        for (const sg of signColorsAdded(g, n0)) {
          flat(g, M.neonRef[sg.i], s * 1.22, sg.z, .5, 2.4);
        }
        z += d;
      }
      // back row skyline
      if (rng() < .7) W.building(g, s * (RW + 4.6 + rng()), SEG / 2, 2.2, SEG - .3, 3.5 + rng() * 4, rng, { tall: 4.5, antenna: rng() < .4 });
      // street lamp + wet streak
      const lz = s < 0 ? .8 : 2.4;
      W.lamp(g, s * (RW + .18), lz, 1.15, -s, 0, 1.9);
      flat(g, M.lampStreak, s * .95, lz, .45, 2.3);
    }
    // mist
    const mi = new THREE.Sprite(M.mist); mi.scale.set(6, 2.2, 1); mi.position.set(rand(-1, 1), .7, SEG / 2); g.add(mi);
    if (inter) {
      // overhead traffic light
      const pole = new THREE.Mesh(W.cylG, W.poleMat); pole.scale.set(.05, 1.75, .05); pole.position.set(RW + .25, .875, .45); g.add(pole);
      const arm = new THREE.Mesh(W.boxG, W.poleMat); arm.scale.set(RW + .45, .04, .04); arm.position.set((RW + .25) / 2 - .1, 1.7, .45); g.add(arm);
      g.userData.sig = [];
      for (const x of [.3, .9]) {
        box(g, M.sigBox, .1, .26, .09, x, 1.55, .45);
        for (let j = 0; j < 3; j++) {
          const lens = box(g, M.sigLens[j], .05, .05, .01, x, 1.63 - j * .08, .4);
          const sp = new THREE.Sprite(M.sig[j]); sp.scale.set(.4, .4, 1); sp.position.set(x, 1.63 - j * .08, .38); g.add(sp);
          g.userData.sig.push({ j, lens, sp });
        }
      }
      for (let j = 0; j < 3; j++) flat(g, M.sigRef[j], .6, .9, 1.0, 1.6);
      // COPY THAT billboard on the corner
      const bs = k % 2 ? 1 : -1;
      for (const px of [-.7, .7]) { const p = new THREE.Mesh(W.cylG, W.poleMat); p.scale.set(.04, 1.2, .04); p.position.set(bs * (RW + 1.2) + px * .3, .6, 1.6); g.add(p); }
      const bb = new THREE.Mesh(W.planeG, M.bill); bb.scale.set(2.1, .66, 1); bb.position.set(bs * (RW + 1.2), 1.5, 1.6); bb.rotation.y = bs < 0 ? 2.25 : -2.25; g.add(bb);
      const bg = W.glow('#ff3d8b', 2.6, .22); bg.position.copy(bb.position); g.add(bg);
      flat(g, M.billRef, bs * 1.1, 1.6, .7, 2.8);
    }
    // parked car
    if (!inter && k % 4 === 1) {
      const s = k % 2 ? 1 : -1;
      const pc = HT.cars.make('thief', { color: ['#3a3f4a', '#5a1e1e', '#1e3a5a', '#4a4a3a', '#2a2a2e'][k % 5], spoiler: false, model: ['amby', 'bug', 'pickup', 'hatch', 'gbox'][k % 5] });
      pc.userData.setLights(false); pc.position.set(s * 1.38, 0, 1.6); pc.rotation.y = rng() * .06 - .03; g.add(pc);
    }
    scene.add(g);
    return g;
  }

  /* ---------- helicopter ---------- */
  function makeHeli() {
    const h = { g: new THREE.Group() };
    const dark = new THREE.MeshStandardMaterial({ color: '#1a1e28', roughness: .5, metalness: .5 });
    box(h.g, dark, .5, .35, .9, 0, 0, 0); box(h.g, dark, .08, .08, 1.0, 0, .05, -.9); box(h.g, dark, .02, .25, .15, 0, .15, -1.35);
    h.rotor = new THREE.Group(); h.rotor.position.y = .25; h.g.add(h.rotor);
    box(h.rotor, dark, 2.4, .015, .07, 0, 0, 0); box(h.rotor, dark, .07, .015, 2.4, 0, 0, 0);
    h.red = W.glow('#ff2a2a', .7, .9); h.red.position.set(-.3, -.1, 0); h.g.add(h.red);
    h.grn = W.glow('#2aff6a', .7, .9); h.grn.position.set(.3, -.1, 0); h.g.add(h.grn);
    h.strobe = W.glow('#ffffff', 1.4, 0); h.strobe.position.set(0, -.2, -1.3); h.g.add(h.strobe);
    scene.add(h.g);
    const beamTex = HT.world.alphaTex(4, 128, (x, y) => HT.world.ramp(y / 128, [[0, 1], [.6, .35], [1, .12]]));
    const cg = new THREE.CylinderGeometry(.06, .95, 1, 24, 1, true);
    h.cone = new THREE.Mesh(cg, new THREE.MeshBasicMaterial({ map: beamTex, color: '#bcd4ff', blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: .13, side: THREE.DoubleSide }));
    scene.add(h.cone);
    h.pool = W.pool('#d6e4ff', 2.3, .5); h.pool.position.y = .025; h.pool.renderOrder = 2; scene.add(h.pool);
    h.spot = new THREE.SpotLight('#cfe0ff', 2.6, 16, .17, .5, 1); scene.add(h.spot);
    h.tgt = new THREE.Object3D(); scene.add(h.tgt); h.spot.target = h.tgt;
    return h;
  }

  /* ---------- sparks ---------- */
  function makeSparks(n) {
    const pos = new Float32Array(n * 3), vel = new Float32Array(n * 3), life = new Float32Array(n);
    for (let i = 0; i < n; i++) pos[i * 3 + 1] = -50;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const p = new THREE.Points(g, new THREE.PointsMaterial({ map: W.glowTex, color: '#ffc070', size: .09, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    p.frustumCulled = false; scene.add(p);
    let idx = 0;
    return {
      burst(x, y, z, k) { for (let j = 0; j < k; j++) { const i = idx = (idx + 1) % n; pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z; vel[i * 3] = rand(-1.2, 1.2); vel[i * 3 + 1] = rand(.4, 1.8); vel[i * 3 + 2] = -V * rand(.2, .7); life[i] = rand(.25, .6); } },
      tick(dt) {
        for (let i = 0; i < n; i++) {
          if (life[i] <= 0) continue; life[i] -= dt;
          if (life[i] <= 0) { pos[i * 3 + 1] = -50; continue; }
          vel[i * 3 + 1] -= 6 * dt; pos[i * 3] += vel[i * 3] * dt; pos[i * 3 + 1] = Math.max(.01, pos[i * 3 + 1] + vel[i * 3 + 1] * dt); pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
        }
        g.attributes.position.needsUpdate = true;
      }
    };
  }

  /* ---------- init ---------- */
  T.init = function () {
    if (inited) return; inited = true;
    W = HT.world;
    scene = new THREE.Scene();
    scene.background = new THREE.Color('#060811');
    scene.fog = new THREE.Fog('#060811', 6, 26);
    camera = new THREE.PerspectiveCamera(50, (HT.view ? HT.view.w / HT.view.h : innerWidth / innerHeight), .05, 80);
    fitCam(HT.view ? HT.view.w : innerWidth, HT.view ? HT.view.h : innerHeight);
    scene.add(new THREE.HemisphereLight('#5866a8', '#140a18', .75));
    scene.add(new THREE.AmbientLight('#20283e', .5));
    const moon = new THREE.DirectionalLight('#8796d8', .45); moon.position.set(-3, 6, -4); scene.add(moon);
    mats();
    const rng = HT.mulberry(777);
    const ground = new THREE.Mesh(W.planeG, new THREE.MeshStandardMaterial({ color: '#0a0d15', roughness: 1 })); ground.rotation.x = -Math.PI / 2; ground.scale.set(80, 80, 1); ground.position.set(0, -.01, 5); scene.add(ground);
    for (let k = 0; k < NSEG; k++) segs.push(makeSegment(k, rng));

    hero = HT.cars.make('thief', { skin: HT.save.skin || 0, model: HT.save.model || 0 }); scene.add(hero); dimHero();
    hero.userData.headlight.visible = true;
    S.hx = .3; S.hvx = 0; S.lane = 2; S.laneT = 2; S.hz = .6; S.hist = [];
    for (let i = 0; i < 3; i++) {
      const c = HT.cars.make('cop', {}); scene.add(c);
      const base = [-1.7, -2.9, -3.3][i];
      cops.push({ m: c, x: LANES[[2, 1, 3][i]], vx: 0, z: base - 6, base, off: [0, -.6, .6][i], ph: rand(0, 6) });
    }
    const TC = ['#5d6470', '#7a2a24', '#2a4f7a', '#c9c3b0', '#344034', '#6a5a8a'];
    for (let i = 0; i < 3; i++) {
      const c = HT.cars.make('thief', { color: TC[i * 2 % TC.length], spoiler: false, model: ['amby', 'van', 'hatch'][i] }); scene.add(c);
      traffic.push({ m: c, x: LANES[i], z: 8 + i * 9, v: V * rand(.38, .52), on: true });
    }
    heli = makeHeli();
    rain = W.makeRain(HT.settings.quality === 'high' ? 1400 : 700, 7, 6); scene.add(rain);
    sparks = makeSparks(140);
    S.shot = 0; S.shotT = 0; S.prev = -1; S.blend = 1;
    S.from = { p: new THREE.Vector3(2, 1, 4), l: new THREE.Vector3() };
    S.camP = new THREE.Vector3(2, 1, 4); S.camL = new THREE.Vector3();
    if (HT.onResize) HT.onResize.push((w, h) => fitCam(w, h));
    T.update(0.016);
  };

  function fitCam(w, h) { if (!camera) return; camera.aspect = w / h; camera.fov = camera.aspect < 1 ? 62 : 46; camera.updateProjectionMatrix(); }

  T.enter = function (sc) {
    if (!inited) T.init();
    const prevScreen = screen;
    screen = sc || 'start';
    if (prevScreen !== screen || !S.entered) { S.from.p.copy(camera.position); S.from.l.copy(S.camL); S.blend = S.entered ? 0 : 1; S.shot = 0; S.shotT = 0; S.prev = -1; }
    S.entered = true;
    if (hero.userData.setModel) hero.userData.setModel(HT.save.model || 0); dimHero();
    if (hero.userData.setSkin) hero.userData.setSkin(HT.save.skin || 0);
    fitCam(HT.view ? HT.view.w : innerWidth, HT.view ? HT.view.h : innerHeight);
    HT.mode = 'title';
    HT.setView(scene, camera);
  };
  T.setSkin = function (i) { if (!inited) T.init(); hero.userData.setSkin(i); };
  T.setModel = function (m) { if (!inited) T.init(); if (hero.userData.setModel) hero.userData.setModel(m); dimHero(); };
  /* close menu/garage camera looks straight into the headlights: hide the beam cone and soften the glows */
  function dimHero() { const u = hero && hero.userData; if (!u) return; if (u.beam) u.beam.material.opacity = Math.min(u.beam.material.opacity, .05); (u.heads || []).forEach(sp => { sp.material.opacity = .28; sp.scale.set(.32, .32, 1); }); }

  /* ---------- simulation helpers ---------- */
  function blocked(x, z0, z1, ignore) {
    for (const c of traffic) if (c.on && c !== ignore && Math.abs(c.x - x) < .45 && c.z > z0 && c.z < z1) return c;
    return null;
  }
  function histX(tq) {
    const h = S.hist; for (let i = h.length - 1; i >= 0; i--) if (h[i].t <= tq) return h[i].x;
    return h.length ? h[0].x : S.hx;
  }
  function spring(o, target, dt, k, c) { o.vx += ((target - o.x) * k - o.vx * c) * dt; o.x += o.vx * dt; }

  const _v = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
  const ss = x => x * x * (3 - 2 * x);

  /* camera shots: each returns [pos, look] for local time lt */
  function shotPose(i, lt, H, out) {
    const p = out.p, l = out.l;
    if (i === 0) { const a = .45 + .25 * Math.sin(lt * .28); p.set(H.x + Math.sin(a) * 2.0, .3, H.z + Math.cos(a) * 2.0); l.set(H.x * .6, .24, H.z - 1.5); }
    else if (i === 1) { p.set(H.x - 2.2, .48, H.z + 1.1 - lt * .38); l.set(H.x, .2, H.z - .9 - lt * .12); }
    else if (i === 2) { p.set(H.x * .4 + .9 - lt * .1, 4.6 - lt * .1, H.z - 5.2 + lt * .15); l.set(H.x * .5, 0, H.z + 3.6); }
    else { const c = cops[0]; p.set(c.x * .7 + .25 * Math.sin(lt * .5), .42, c.z - 1.7 + lt * .08); l.set(H.x, .25, H.z + .5); }
  }
  const poseA = { p: new THREE.Vector3(), l: new THREE.Vector3() }, poseB = { p: new THREE.Vector3(), l: new THREE.Vector3() };
  const SHOT_LEN = 6, NSHOTS = 4;

  /* ---------- update ---------- */
  T.update = function (dt) {
    if (!inited) return;
    dt = Math.min(dt || .016, .05);
    t += dt;
    const garage = screen === 'garage', calm = screen === 'levels' || screen === 'settings' || screen === 'ranks';

    // scroll the avenue backwards, recycle segments
    for (const g of segs) {
      g.position.z -= V * dt;
      if (g.position.z + SEG < ZMIN) g.position.z += NSEG * SEG;
    }
    const sigPhase = (t % 9) < 4 ? 2 : (t % 9) < 5.2 ? 1 : 0;
    for (let j = 0; j < 3; j++) { const on = j === sigPhase; M.sig[j].opacity = on ? .95 : .06; M.sigLens[j].color.set(on ? ['#ff2a2a', '#ffb02a', '#3dff8a'][j] : '#1a1a1a'); M.sigRef[j].opacity = on ? .18 : 0; }

    // hero
    S.hz += (((garage ? .2 : .6 + .55 * Math.sin(t * .37))) - S.hz) * Math.min(1, dt * 2);
    S.laneT -= dt;
    if (garage) S.lane = 2;
    else if (S.laneT <= 0 || blocked(LANES[S.lane], S.hz - .7, S.hz + 4.2)) {
      const opts = [0, 1, 2, 3].filter(i => i !== S.lane && Math.abs(i - S.lane) <= 2 && !blocked(LANES[i], S.hz - .9, S.hz + 4.5));
      if (opts.length) { opts.sort((a, b) => Math.abs(a - S.lane) - Math.abs(b - S.lane) + rand(-.8, .8)); S.lane = opts[0]; }
      S.laneT = rand(1.6, 3.6);
    }
    const ho = { x: S.hx, vx: S.hvx };
    spring(ho, LANES[S.lane] + (garage ? 0 : .05 * Math.sin(t * 2.1)), dt, 16, 6.5);
    S.hx = ho.x; S.hvx = ho.vx;
    hero.position.set(S.hx, 0, S.hz);
    hero.rotation.y = Math.atan2(S.hvx, V) * 1.4; hero.rotation.z = -S.hvx * .025;
    hero.userData.tick(t, dt, V);
    S.hist.push({ t, x: S.hx }); while (S.hist.length && S.hist[0].t < t - 3) S.hist.shift();
    const H = hero.position;

    // traffic
    for (const c of traffic) {
      if (garage) { c.on = false; c.m.visible = false; c.z = 40; continue; }
      if (!c.on) { c.on = true; c.m.visible = true; }
      const pz = c.z; c.z -= (V - c.v) * dt;
      if ((pz - S.hz) * (c.z - S.hz) <= 0 && Math.abs(c.x - S.hx) < .8) shake = Math.max(shake, .045);
      if (c.z < ZMIN + 2) { c.z = rand(24, 30); const free = LANES.filter(x => !blocked(x, c.z - 4, c.z + 4, c)); c.x = free.length ? free[Math.floor(Math.random() * free.length)] : LANES[0]; c.v = V * rand(.35, .55); }
      c.m.position.set(c.x, 0, c.z); c.m.userData.tick(t, dt, c.v);
    }

    // cops
    cops.forEach((c, i) => {
      const zt = garage ? -9 - i * 1.6 : c.base + .45 * Math.sin(t * (.5 + i * .17) + c.ph) + (calm ? -.4 : 0);
      c.z += (zt - c.z) * Math.min(1, dt * (garage ? .8 : 1.4));
      let tx = HT.clamp(histX(t - (S.hz - c.z) / V * .9) + c.off, -1.0, 1.0);
      const b = blocked(tx, c.z - .7, c.z + 2.6);
      if (b) tx = HT.clamp(b.x + (tx >= b.x ? .62 : -.62), -1.0, 1.0);
      const b2 = blocked(tx, c.z - .7, c.z + 2.6); if (b2) tx = HT.clamp(b2.x + (tx >= b2.x ? .62 : -.62), -1.0, 1.0);
      spring(c, tx, dt, 11, 5.5);
      // keep apart from each other and the hero
      for (const o of cops) if (o !== c && Math.abs(o.z - c.z) < .95 && Math.abs(o.x - c.x) < .5) c.x += (c.x >= o.x ? 1 : -1) * dt * 1.2;
      c.m.position.set(c.x, 0, c.z);
      c.m.rotation.y = Math.atan2(c.vx, V) * 1.4; c.m.rotation.z = -c.vx * .025;
      c.m.userData.tick(t, dt, V);
      for (const tr of traffic) if (tr.on && Math.abs(tr.z - c.z) < .7 && Math.abs(tr.x - c.x) < .56) { sparks.burst((tr.x + c.x) / 2, .12, (tr.z + c.z) / 2, 3); shake = Math.max(shake, .025); }
    });
    if (!garage && Math.random() < dt * .35) { const c = cops[Math.floor(Math.random() * 3)]; sparks.burst(c.x + (Math.random() < .5 ? -.24 : .24), .05, c.z - .3, 10); }
    sparks.tick(dt);

    // helicopter
    const hx = 1.4 * Math.sin(t * .21), hz = H.z + 3 + 1.6 * Math.sin(t * .13);
    heli.g.position.set(hx, 6.4 + .15 * Math.sin(t * .8), hz);
    heli.g.rotation.set(.12, Math.PI + .3 * Math.sin(t * .21), .05 * Math.sin(t * .4));
    heli.rotor.rotation.y += dt * 28;
    heli.strobe.material.opacity = (t % 1.1) < .06 ? 1 : 0;
    const gx = H.x + .9 * Math.sin(t * .83), gz = H.z - .4 + 1.1 * Math.sin(t * .51);
    heli.tgt.position.set(gx, 0, gz);
    heli.spot.position.set(hx, 6.2, hz);
    heli.pool.position.x = gx; heli.pool.position.z = gz; heli.pool.material.opacity = .42 + .06 * Math.sin(t * 13);
    _v.set(hx - gx, 6.2, hz - gz); const len = _v.length(); _v.multiplyScalar(1 / len);
    heli.cone.quaternion.setFromUnitVectors(_up, _v);
    heli.cone.position.set((hx + gx) / 2, 3.1, (hz + gz) / 2);
    heli.cone.scale.set(1, len, 1);

    rain.tick(dt, camera.position.x * .5 + H.x * .5, (camera.position.z + H.z) / 2 + 2);

    // camera choreography
    if (screen === 'start') {
      S.shotT += dt;
      if (S.shotT > SHOT_LEN) { S.prev = S.shot; S.prevT = S.shotT; S.shot = (S.shot + 1) % NSHOTS; S.shotT = 0; S.blend = 0; S.fromShot = true; }
      shotPose(S.shot, S.shotT, H, poseB);
      if (S.blend < 1) {
        if (S.fromShot && S.prev >= 0) shotPose(S.prev, S.prevT + S.shotT, H, poseA); else { poseA.p.copy(S.from.p); poseA.l.copy(S.from.l); }
      }
    } else {
      S.fromShot = false;
      if (garage) { const a = t * .24, r = 1.6; poseB.p.set(H.x + Math.sin(a) * r, .5 + .12 * Math.sin(t * .31), H.z + Math.cos(a) * r); poseB.l.set(H.x, .17, H.z); }
      else { poseB.p.set(H.x * .3 - .5 + .5 * Math.sin(t * .1), 2.8, H.z - 3.6); poseB.l.set(H.x * .3, .2, H.z + 2.8); }
      if (S.blend < 1) { poseA.p.copy(S.from.p); poseA.l.copy(S.from.l); }
    }
    if (S.blend < 1) {
      S.blend = Math.min(1, S.blend + dt / (screen === 'start' && S.fromShot ? 1.6 : 1.2));
      const k = ss(S.blend);
      S.camP.copy(poseA.p).lerp(poseB.p, k); S.camL.copy(poseA.l).lerp(poseB.l, k);
    } else { S.camP.copy(poseB.p); S.camL.copy(poseB.l); }
    shake *= Math.exp(-dt * 5);
    camera.position.copy(S.camP);
    if (shake > .002) camera.position.add(_v.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).multiplyScalar(shake * (garage ? .3 : 1)));
    camera.lookAt(S.camL);
    /* wide screens: the garage panel sits on the right, so shift the car into the left half */
    const vw = HT.view ? HT.view.w : innerWidth, vh = HT.view ? HT.view.h : innerHeight, off = garage && vw > vh * 1.15 && vh <= 600 ? .22 : 0, vk = off + ':' + vw + 'x' + vh;
    if (vk !== S.vKey) { S.vKey = vk; if (off) camera.setViewOffset(vw, vh, vw * off, 0, vw, vh); else camera.clearViewOffset(); }
  };
})(window.HT);

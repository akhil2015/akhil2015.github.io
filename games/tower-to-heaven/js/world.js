/* Tower to Heaven: renderer, sky, mountains, clouds, birds, lights, particles, rings, wind streaks. */
(function (S) {
  'use strict';
  var W = S.world = {};
  var H = W.H = 0.5, SIZE = W.SIZE = 3, FOV = W.FOV = 50;
  W.fitD = 20; W.night = 0; W.maxAniso = 1;

  var renderer, scene, camera, composer = null, bloom = null, useBloom = false;
  var hemi, key, rim, topLight, skyG, skyMat, starMat, auroraMat, ridgeG, ridgeMats = [], rockMat;
  var clouds = [], birdG, spark, dust, rings = [], ringIdx = 0;
  var wind = { n: 48, acc: 0, idx: 0 };
  var time = 0, cloudCount = 26;

  /* ---------- sky keyframes by tower height (floors) ---------- */
  var KF = [
    { f: 0, top: '#3b78c8', mid: '#7fb0e0', hor: '#d8cfbe', low: '#8fa0b4', fog: '#b4c3d2', sun: '#fff0d0', sunEl: 0.5, moonEl: -0.3,
      key: '#fff2e0', keyI: 0.85, hs: '#dfeaff', hg: '#6a5a50', hI: 0.5, rim: '#ffffff', rimI: 0.25,
      r0: '#a6b6ca', r1: '#8597ae', r2: '#63768e', r3: '#44546c', cloud: '#ffffff', stars: 0, aur: 0, cloudA: 1 },
    { f: 25, top: '#4166b0', mid: '#9a9fcc', hor: '#ffc890', low: '#9a7c78', fog: '#d6ac94', sun: '#ffc070', sunEl: 0.22, moonEl: -0.3,
      key: '#ffd8a8', keyI: 0.85, hs: '#ffe2c4', hg: '#5a4050', hI: 0.5, rim: '#ff9a7a', rimI: 0.35,
      r0: '#bc90a4', r1: '#97748f', r2: '#6e5476', r3: '#4a3858', cloud: '#fff0e0', stars: 0, aur: 0, cloudA: 1 },
    { f: 50, top: '#191540', mid: '#5b3a74', hor: '#f59a58', low: '#2a1834', fog: '#8a4262', sun: '#ff9a5c', sunEl: 0.03, moonEl: -0.1,
      key: '#ffb88a', keyI: 0.9, hs: '#ffd6b8', hg: '#3a2440', hI: 0.5, rim: '#ff7f8e', rimI: 0.5,
      r0: '#94456a', r1: '#7a3a5c', r2: '#4c2850', r3: '#2a1834', cloud: '#f2a8a8', stars: 0.25, aur: 0, cloudA: 0.9 },
    { f: 85, top: '#060a1c', mid: '#141c44', hor: '#33305e', low: '#0a0a1a', fog: '#1e2248', sun: '#6a4a8a', sunEl: -0.25, moonEl: 0.16,
      key: '#b4c4ff', keyI: 0.85, hs: '#7484c4', hg: '#161630', hI: 0.6, rim: '#7a8aff', rimI: 0.45,
      r0: '#30356a', r1: '#262a58', r2: '#1c2044', r3: '#10132c', cloud: '#48508a', stars: 1, aur: 0.15, cloudA: 0.75 },
    { f: 130, top: '#02050e', mid: '#07162c', hor: '#153650', low: '#050810', fog: '#0e2032', sun: '#203040', sunEl: -0.4, moonEl: 0.22,
      key: '#a8dcff', keyI: 0.85, hs: '#64a4c4', hg: '#0c1420', hI: 0.6, rim: '#60ffc0', rimI: 0.4,
      r0: '#1c3a58', r1: '#16304a', r2: '#0f2238', r3: '#081626', cloud: '#2c4a66', stars: 1, aur: 1, cloudA: 0.55 }
  ];
  var CPROPS = ['top', 'mid', 'hor', 'low', 'fog', 'sun', 'key', 'hs', 'hg', 'rim', 'r0', 'r1', 'r2', 'r3', 'cloud'];
  var NPROPS = ['sunEl', 'moonEl', 'keyI', 'hI', 'rimI', 'stars', 'aur', 'cloudA'];
  var SK = {};
  W.sky = SK;

  var SKY_VS = 'varying vec3 vDir;void main(){vDir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}';
  var SKY_FS = [
    'uniform vec3 cTop,cMid,cHor,cLow,cSun,sunDir,moonDir;uniform float moonAmt;varying vec3 vDir;',
    'float hh(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}',
    'void main(){vec3 d=normalize(vDir);float y=d.y;vec3 col;',
    'if(y>=0.0){col=mix(cHor,cMid,smoothstep(0.0,0.25,y));col=mix(col,cTop,smoothstep(0.2,0.9,y));}',
    'else col=mix(cHor,cLow,smoothstep(0.0,0.18,-y));',
    'float sd=max(dot(d,sunDir),0.0);float hz=1.0-smoothstep(0.0,0.5,abs(y));',
    'col+=cSun*(pow(sd,6.0)*0.32*(0.4+0.6*hz)+pow(sd,48.0)*0.45);',
    'col+=cSun*smoothstep(0.9975,0.9985,sd)*step(-0.01,y)*1.3;',
    'float md=dot(d,moonDir);float disc=smoothstep(0.99935,0.9996,md);',
    'float cut=smoothstep(0.99935,0.9996,dot(d,normalize(moonDir+vec3(0.014,0.009,0.0))));',
    'col+=vec3(0.95,0.95,1.0)*moonAmt*(disc*(1.0-0.88*cut)*1.1+pow(max(md,0.0),260.0)*0.22);',
    'col+=(hh(gl_FragCoord.xy)-0.5)/255.0;gl_FragColor=vec4(col,1.0);}'
  ].join('\n');
  var STAR_VS = 'attribute float aS;attribute float aP;uniform float uT,uA,uPR;varying float vA;void main(){vA=uA*(0.55+0.45*sin(uT*1.7+aP));gl_PointSize=aS*uPR;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}';
  var STAR_FS = 'varying float vA;void main(){float d=length(gl_PointCoord-0.5);float a=smoothstep(0.5,0.0,d);gl_FragColor=vec4(vec3(1.0,0.97,0.9),a*vA);}';
  var AUR_VS = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}';
  var AUR_FS = [
    'uniform float uT,uA;varying vec2 vUv;',
    'void main(){float x=vUv.x,v=vUv.y;',
    'float c=0.55+0.45*sin(x*38.0+uT*0.7+sin(x*11.0-uT*0.4)*2.5);c*=0.6+0.4*sin(x*7.0-uT*0.25);',
    'float f=smoothstep(0.0,0.12,v)*(1.0-smoothstep(0.35,1.0,v))*smoothstep(0.0,0.08,x)*(1.0-smoothstep(0.92,1.0,x));',
    'vec3 col=mix(vec3(0.2,1.0,0.6),vec3(0.6,0.3,1.0),smoothstep(0.3,0.9,v));',
    'gl_FragColor=vec4(col*c*f*uA*0.75,1.0);}'
  ].join('\n');
  var PT_VS = 'attribute vec3 pcol;attribute float palpha;attribute float psize;uniform float scale;varying vec3 vC;varying float vA;void main(){vC=pcol;vA=palpha;vec4 mv=modelViewMatrix*vec4(position,1.0);gl_PointSize=psize*scale/max(0.1,-mv.z);gl_Position=projectionMatrix*mv;}';
  var PT_FS = 'uniform sampler2D map;varying vec3 vC;varying float vA;void main(){float a=texture2D(map,gl_PointCoord).a;gl_FragColor=vec4(vC,a*vA);}';

  W.init = function () {
    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    // outputEncoding intentionally left at default (linear) so bloom and direct rendering match
    S.$('stage').appendChild(renderer.domElement);
    W.maxAniso = Math.min(4, renderer.capabilities.getMaxAnisotropy ? renderer.capabilities.getMaxAnisotropy() : 1);
    scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0x8a4262, 40, 260);
    camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 1400);
    W.renderer = renderer; W.scene = scene; W.camera = camera;

    KF.forEach(function (k) { CPROPS.forEach(function (p) { k[p] = new THREE.Color(k[p]); }); });
    CPROPS.forEach(function (p) { SK[p] = new THREE.Color(); });

    initLights(); initSky(); initRidges(); initRock(); initClouds(); initBirds(); initFx();
    W.applyQuality();
    W.setSky(70);
    addEventListener('resize', W.resize);
    addEventListener('orientationchange', function () { setTimeout(W.resize, 200); });
  };

  function initLights() {
    hemi = new THREE.HemisphereLight(0xffd6b8, 0x3a2440, 0.7); scene.add(hemi);
    key = new THREE.DirectionalLight(0xffc792, 1.1);
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.bias = -0.0008;
    key.shadow.normalBias = 0.02;
    var sc = key.shadow.camera; sc.left = -8; sc.right = 8; sc.top = 8; sc.bottom = -8; sc.near = 1; sc.far = 50;
    scene.add(key); scene.add(key.target);
    rim = new THREE.DirectionalLight(0xff7f8e, 0.45); rim.position.set(-10, 4, -9); scene.add(rim);
    topLight = new THREE.PointLight(0xffc890, 0, 14, 2); scene.add(topLight);
  }

  function initSky() {
    skyG = new THREE.Group(); scene.add(skyG);
    skyMat = new THREE.ShaderMaterial({
      uniforms: {
        cTop: { value: new THREE.Color() }, cMid: { value: new THREE.Color() }, cHor: { value: new THREE.Color() },
        cLow: { value: new THREE.Color() }, cSun: { value: new THREE.Color() },
        sunDir: { value: new THREE.Vector3(0, 1, 0) }, moonDir: { value: new THREE.Vector3(0, 1, 0) }, moonAmt: { value: 0 }
      },
      vertexShader: SKY_VS, fragmentShader: SKY_FS, side: THREE.BackSide, depthWrite: false, fog: false
    });
    var dome = new THREE.Mesh(new THREE.SphereGeometry(600, 40, 24), skyMat);
    dome.renderOrder = -10; dome.frustumCulled = false; skyG.add(dome);

    // stars
    var n = 520, pos = new Float32Array(n * 3), sz = new Float32Array(n), ph = new Float32Array(n), r = S.rng(9);
    for (var i = 0; i < n; i++) {
      var a = r() * 6.283, e = 0.02 + Math.pow(r(), 0.8) * 1.5, R = 560;
      pos[i * 3] = Math.cos(a) * Math.cos(e) * R; pos[i * 3 + 1] = Math.sin(e) * R; pos[i * 3 + 2] = Math.sin(a) * Math.cos(e) * R;
      sz[i] = 1 + r() * r() * 3.2; ph[i] = r() * 6.283;
    }
    var sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    sg.setAttribute('aS', new THREE.BufferAttribute(sz, 1));
    sg.setAttribute('aP', new THREE.BufferAttribute(ph, 1));
    starMat = new THREE.ShaderMaterial({
      uniforms: { uT: { value: 0 }, uA: { value: 0 }, uPR: { value: 1 } }, vertexShader: STAR_VS, fragmentShader: STAR_FS,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false
    });
    var stars = new THREE.Points(sg, starMat); stars.renderOrder = -9; stars.frustumCulled = false; skyG.add(stars);

    // aurora ribbons
    auroraMat = new THREE.ShaderMaterial({
      uniforms: { uT: { value: 0 }, uA: { value: 0 } }, vertexShader: AUR_VS, fragmentShader: AUR_FS,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false
    });
    [[-3.3, -1.5, 26, 130, 1], [-2.4, -0.7, 40, 110, 2.6], [-4.4, -3.0, 20, 100, 4.1]].forEach(function (p) {
      var N = 80, R = 540, verts = [], uvs = [], idx = [];
      for (var s = 0; s <= N; s++) {
        var t = s / N, a = p[0] + (p[1] - p[0]) * t, yb = p[2] + 12 * Math.sin(a * 5 + p[4]) + 6 * Math.sin(a * 13 + p[4]);
        var rr = R + 25 * Math.sin(a * 3 + p[4]);
        verts.push(Math.cos(a) * rr, yb, Math.sin(a) * rr, Math.cos(a) * rr, yb + p[3], Math.sin(a) * rr);
        uvs.push(t, 0, t, 1);
        if (s < N) { var b = s * 2; idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
      }
      var g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      g.setIndex(idx);
      var m = new THREE.Mesh(g, auroraMat); m.renderOrder = -8; m.frustumCulled = false; skyG.add(m);
    });
  }

  function initRidges() {
    ridgeG = new THREE.Group(); scene.add(ridgeG);
    var spec = [[330, -24, 52, 0.7], [240, -30, 40, 1.3], [170, -32, 30, 4.1], [110, -34, 20, 2.2]];
    spec.forEach(function (sp, li) {
      var Rr = sp[0], base = sp[1], amp = sp[2], seed = sp[3], N = 200, pos = [], col = [], idx = [];
      for (var s = 0; s <= N; s++) {
        var a = s / N * Math.PI * 2;
        var h = base + amp * (0.55 * Math.abs(Math.sin(a * 3 + seed)) + 0.3 * Math.abs(Math.sin(a * 7 + seed * 2.1)) + 0.15 * Math.sin(a * 23 + seed * 3.7));
        pos.push(Math.cos(a) * Rr, -300, Math.sin(a) * Rr, Math.cos(a) * Rr, h, Math.sin(a) * Rr);
        col.push(0.5, 0.5, 0.5, 1, 1, 1);
        if (s < N) { var b = s * 2; idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
      }
      var g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      g.setIndex(idx);
      var m = new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true, side: THREE.DoubleSide });
      ridgeMats[li] = m;
      var mesh = new THREE.Mesh(g, m); mesh.renderOrder = -5 + li; ridgeG.add(mesh);
    });
  }

  function initRock() {
    rockMat = new THREE.MeshStandardMaterial({ color: 0x4a3a4a, roughness: 1, flatShading: true });
    var g = new THREE.CylinderGeometry(3.4, 9, 40, 9, 4);
    var p = g.attributes.position, r = S.rng(3);
    for (var i = 0; i < p.count; i++) {
      var y = p.getY(i);
      if (y < 19.9) { var k = 1 + (r() - 0.5) * 0.25; p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); }
    }
    g.computeVertexNormals();
    var rock = new THREE.Mesh(g, rockMat);
    rock.position.y = -20.02; rock.receiveShadow = true; scene.add(rock);
    // a few pines clinging to the spur
    var pg = new THREE.ConeGeometry(0.7, 2.2, 6), pm = new THREE.MeshStandardMaterial({ color: 0x2c3a34, roughness: 1, flatShading: true });
    for (var t = 0; t < 7; t++) {
      var a = t / 7 * 6.283 + 0.4, yy = -3 - t * 1.6 - (t % 2) * 2, rr = 3.6 + (-yy) * 0.14 + 0.4;
      var pine = new THREE.Mesh(pg, pm);
      pine.position.set(Math.cos(a) * rr, yy, Math.sin(a) * rr);
      var s = 0.7 + (t % 3) * 0.25; pine.scale.set(s, s, s);
      pine.castShadow = true; scene.add(pine);
    }
  }

  function respawnCloud(c, y) {
    c.a = Math.random() * 6.283; c.r = S.rand(9, 80); c.y = y;
    c.sp = S.rand(0.004, 0.02) * (Math.random() < 0.5 ? -1 : 1);
    var s = S.rand(14, 34) * (0.6 + c.r / 120); c.sprite.scale.set(s, s * 0.5, 1);
    c.base = S.rand(0.45, 0.85);
  }
  function initClouds() {
    var tex = S.tex.cloud();
    for (var i = 0; i < 26; i++) {
      var m = new THREE.SpriteMaterial({ map: tex, color: 0xffffff, transparent: true, depthWrite: false, opacity: 0, fog: true });
      var sp = new THREE.Sprite(m); scene.add(sp);
      var c = { sprite: sp, mat: m }; respawnCloud(c, S.rand(6, 70)); clouds.push(c);
    }
  }

  /* ---------- birds ----------
     One merged, CPU-posed mesh (one draw call). Each bird is 17 triangles: a small body, a fanned tail and two
     2-segment wings whose outer half lags the inner one, so a flap bends through the wrist. Birds alternate
     flapping and gliding, fly in loose V flocks that cross the sky behind the tower at different depths,
     and now and then a single bird swoops past the top or lands on an exposed ledge. Purely cosmetic. */
  var BMAX = 28, BTRI = 17, BV = BTRI * 3;
  var BD = { list: [], flocks: [], pos: null, col: null, geo: null, mesh: null, nextFlock: 1.5, nextLone: 9, lone: null };
  W.birds = BD;
  var bM = new THREE.Matrix4(), bQ = new THREE.Quaternion(), bE = new THREE.Euler(0, 0, 0, 'YXZ'), bP = new THREE.Vector3(), bS = new THREE.Vector3();
  var bBase = new THREE.Color(), bRim = new THREE.Color();
  // vertex slots: body N Bk Bl SL SR Tm TL TR | per wing Rf Rb Ef Eb T Tb
  var BODY = [[0, 0.01, 0.3], [0, 0.055, 0.02], [0, -0.055, 0.03], [-0.065, 0, 0.07], [0.065, 0, 0.07], [0, 0.015, -0.16], [-0.1, 0.02, -0.37], [0.1, 0.02, -0.37]];
  var BODY_TRI = [[0, 4, 1], [0, 1, 3], [1, 4, 5], [1, 5, 3], [0, 2, 4], [0, 3, 2], [2, 5, 4], [2, 3, 5], [5, 7, 6]];
  var BODY_RIM = [0.35, 0.9, 0, 0.2, 0.2, 0.3, 0, 0];
  var WING_TRI = [[0, 2, 3], [0, 3, 1], [2, 4, 3], [3, 4, 5]];
  var WING_RIM = [0.6, 0, 1, 0.15, 1, 0.1];
  var bRimK = new Float32Array(BV);
  var bpts = [];
  for (var bi = 0; bi < 20; bi++) bpts.push([0, 0, 0]);

  function initBirds() {
    birdG = new THREE.Group(); scene.add(birdG);
    BD.pos = new Float32Array(BMAX * BV * 3); BD.col = new Float32Array(BMAX * BV * 3);
    var g = BD.geo = new THREE.BufferGeometry();
    var pa = new THREE.BufferAttribute(BD.pos, 3), ca = new THREE.BufferAttribute(BD.col, 3);
    pa.setUsage(THREE.DynamicDrawUsage); ca.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', pa); g.setAttribute('color', ca); g.setDrawRange(0, 0);
    var m = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: true });
    BD.mesh = new THREE.Mesh(g, m); BD.mesh.frustumCulled = false; BD.mesh.renderOrder = 1;
    birdG.add(BD.mesh);
    // per-vertex rim weight (leading edges and the back catch the low sun)
    var k = 0;
    BODY_TRI.forEach(function (t) { t.forEach(function (v) { bRimK[k++] = BODY_RIM[v]; }); });
    for (var s = 0; s < 2; s++) WING_TRI.forEach(function (t) { t.forEach(function (v) { bRimK[k++] = WING_RIM[v]; }); });
    for (var i = 0; i < BMAX; i++) BD.list.push({ on: false });
  }
  function birdSlot() { for (var i = 0; i < BD.list.length; i++) if (!BD.list[i].on) return BD.list[i]; return null; }
  function newBird(b, s) {
    b.on = true; b.s = s; b.ph = Math.random() * 6.283; b.fr = S.rand(2.6, 3.6) / Math.sqrt(s); b.amp = 0.6; b.fold = 0;
    b.flap = Math.random() < 0.7; b.ft = S.rand(0.6, 2.6); b.alt = 0; b.yaw = 0; b.pitch = 0; b.roll = 0; b.x = b.y = b.z = 0;
    b.ampF = S.rand(0.75, 0.95); b.wob = Math.random() * 6.283; b.flare = 0;
    return b;
  }
  /* flapping / gliding rhythm */
  function birdBeat(b, dt, forceFlap) {
    b.ft -= dt;
    if (b.ft <= 0) { b.flap = !b.flap; b.ft = b.flap ? S.rand(0.8, 2.4) : S.rand(1.2, 3.8); }
    var flap = b.flap || forceFlap, tgt = flap ? b.ampF : 0.05;
    if (b.flare > 0) tgt = 1.15;
    b.amp += (tgt - b.amp) * Math.min(1, dt * 3.5);
    b.ph += dt * 6.283 * b.fr * (flap || b.flare > 0 ? (b.flare > 0 ? 0.7 : 1) : 0.35);
    b.alt += (flap ? 0.22 : -0.12) * dt * b.s; b.alt = S.clamp(b.alt, -0.8, 0.8);
  }
  /* writes the posed bird into the shared buffers at slot k */
  function poseBird(b, k) {
    var i, a = b.amp, ph = b.ph, f = b.fold, dih = 0.1 + (1 - Math.min(1, a)) * 0.12;
    for (i = 0; i < 8; i++) { bpts[i][0] = BODY[i][0]; bpts[i][1] = BODY[i][1]; bpts[i][2] = BODY[i][2]; }
    var bob = -0.05 * a * Math.cos(ph);
    for (var sd = 0; sd < 2; sd++) {
      var sx = sd ? 1 : -1, o = 8 + sd * 6;
      var t1 = dih + a * Math.sin(ph), t2 = t1 + 0.18 + a * 0.6 * Math.sin(ph - 1.1);
      var ex = sx * (0.05 + 0.3 * Math.cos(t1)), ey = 0.01 + 0.3 * Math.sin(t1);
      var tx = ex + sx * 0.4 * Math.cos(t2), ty = ey + 0.4 * Math.sin(t2), ux = ex + sx * 0.28 * Math.cos(t2), uy = ey + 0.28 * Math.sin(t2);
      var P = [[sx * 0.05, 0.01, 0.11], [sx * 0.05, 0.01, -0.09], [ex, ey, 0.09], [ex, ey, -0.13], [tx, ty, -0.12 - 0.04 * a], [ux, uy, -0.25]];
      var F = [[sx * 0.05, 0.01, 0.11], [sx * 0.05, 0.01, -0.09], [sx * 0.07, 0.035, 0.03], [sx * 0.08, 0.03, -0.12], [sx * 0.05, 0.045, -0.31], [sx * 0.075, 0.035, -0.27]];
      for (i = 0; i < 6; i++) for (var c = 0; c < 3; c++) bpts[o + i][c] = P[i][c] + (F[i][c] - P[i][c]) * f;
    }
    for (i = 0; i < 20; i++) bpts[i][1] -= bob;
    bE.set(b.pitch, b.yaw, b.roll); bQ.setFromEuler(bE); bP.set(b.x, b.y, b.z); bS.set(b.s, b.s, b.s);
    bM.compose(bP, bQ, bS);
    var e = bM.elements, pos = BD.pos, col = BD.col, w = k * BV * 3, n = 0;
    function put(p) {
      var x = p[0], y = p[1], z = p[2];
      pos[w] = e[0] * x + e[4] * y + e[8] * z + e[12]; pos[w + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; pos[w + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
      var rk = bRimK[n++] * 0.55;
      col[w] = bBase.r + bRim.r * rk; col[w + 1] = bBase.g + bRim.g * rk; col[w + 2] = bBase.b + bRim.b * rk;
      w += 3;
    }
    BODY_TRI.forEach(function (t) { put(bpts[t[0]]); put(bpts[t[1]]); put(bpts[t[2]]); });
    for (var s2 = 0; s2 < 2; s2++) { var off = 8 + s2 * 6; WING_TRI.forEach(function (t) { put(bpts[off + t[0]]); put(bpts[off + t[1]]); put(bpts[off + t[2]]); }); }
  }
  function headTo(b, dx, dy, dz, dt, rate) {
    var yaw = Math.atan2(dx, dz), d = ((yaw - b.yaw + Math.PI) % 6.283 + 6.283) % 6.283 - Math.PI;
    var turn = d * Math.min(1, dt * (rate || 4));
    b.yaw += turn;
    b.roll += (S.clamp(-turn / Math.max(dt, 1e-3) * 0.35, -0.7, 0.7) - b.roll) * Math.min(1, dt * 3);
    b.pitch += (S.clamp(-Math.atan2(dy, Math.hypot(dx, dz) + 1e-4), -0.6, 0.6) - b.pitch) * Math.min(1, dt * 3);
  }

  /* a flock crossing the view behind the tower */
  function spawnFlock(cp, L) {
    var fx = L.x - cp.x, fz = L.z - cp.z, fl = Math.hypot(fx, fz) || 1; fx /= fl; fz /= fl;
    var rx = -fz, rz = fx;
    var far = Math.random() < 0.55, depth = far ? S.rand(30, 95) : S.rand(7, 22);
    var px = L.x + fx * depth + rx * S.rand(-8, 8), pz = L.z + fz * depth + rz * S.rand(-8, 8);
    var dist = Math.hypot(px - cp.x, pz - cp.z), th = Math.tan(FOV * Math.PI / 360);
    var py = L.y + S.rand(-0.15, 0.5) * dist * th;
    var side = Math.random() < 0.5 ? -1 : 1, ang = S.rand(-0.45, 0.45);
    var hx = (rx * Math.cos(ang) - fx * Math.sin(ang)) * side, hz = (rz * Math.cos(ang) - fz * Math.sin(ang)) * side;
    var span = dist * th * Math.max(0.5, camera.aspect) + 10;
    var n = far ? 4 + ((Math.random() * 4) | 0) : 2 + ((Math.random() * 3) | 0);
    var sz = far ? S.rand(1.0, 1.5) : S.rand(0.45, 0.75), sp = (far ? 3.2 : 2.4) + dist * 0.03;
    var F = { birds: [], x: px - hx * span, y: py, z: pz - hz * span, hx: hx, hz: hz, sp: sp, left: span * 2 / sp, t: Math.random() * 10, gap: sz * S.rand(1.3, 1.8), vee: Math.random() < 0.7 };
    for (var i = 0; i < n; i++) {
      var b = birdSlot(); if (!b) break;
      newBird(b, sz * S.rand(0.85, 1.12));
      var rank = Math.ceil(i / 2), sd = i % 2 ? 1 : -1;
      b.ox = F.vee ? sd * rank * F.gap * 0.95 + S.rand(-0.2, 0.2) * F.gap : S.rand(-2, 2) * F.gap;
      b.oz = F.vee ? -rank * F.gap * 0.8 + S.rand(-0.25, 0.25) * F.gap : S.rand(-2, 1.5) * F.gap;
      b.oy = S.rand(-0.3, 0.3) * F.gap;
      // followers keep roughly the leader's rhythm, a beat behind
      if (i > 0 && F.vee) { var ld = F.birds[0]; b.flap = ld.flap; b.ft = ld.ft + rank * 0.12; b.ph = ld.ph - rank * 0.5; b.fr = ld.fr * S.rand(0.95, 1.05); }
      b.yaw = Math.atan2(hx, hz);
      F.birds.push(b);
    }
    BD.flocks.push(F);
  }
  function updFlock(F, dt, cp, L) {
    F.t += dt; F.left -= dt;
    F.x += F.hx * F.sp * dt; F.z += F.hz * F.sp * dt; F.y += Math.sin(F.t * 0.3) * 0.15 * dt;
    var rx = F.hz, rz = -F.hx; // right of heading
    F.birds.forEach(function (b) {
      birdBeat(b, dt);
      var w1 = Math.sin(F.t * 0.7 + b.wob) * 0.35 * F.gap, w2 = Math.sin(F.t * 0.5 + b.wob * 1.7) * 0.25 * F.gap;
      var nx = F.x + rx * (b.ox + w1) + F.hx * (b.oz + w2), nz = F.z + rz * (b.ox + w1) + F.hz * (b.oz + w2);
      var ny = F.y + b.oy + b.alt + Math.sin(F.t * 0.9 + b.wob) * 0.2 * F.gap;
      if (b.x || b.z) headTo(b, nx - b.x, ny - b.y, nz - b.z, dt, 3);
      b.x = nx; b.y = ny; b.z = nz;
    });
    var th = Math.tan(FOV * Math.PI / 360), dist = Math.hypot(F.x - cp.x, F.z - cp.z);
    var off = Math.abs(F.y - cp.y) > dist * th * 1.6 + 6; // the camera has climbed away from it
    if (F.left <= 0 || off) { F.birds.forEach(function (b) { b.on = false; }); return false; }
    return true;
  }

  /* lone bird: 'pass' arcs behind the top; 'in' -> 'sit' -> 'out' lands on a ledge */
  function spawnLone(o, cp) {
    var b = birdSlot(); if (!b) return;
    var st = o.state, spot = S.game && S.game.perchSpot && (st === 'menu' || Math.random() < 0.6) ? S.game.perchSpot() : null;
    newBird(b, spot ? 0.42 : S.rand(0.5, 0.65));
    var L = { b: b, t: 0, st0: st };
    if (spot) {
      var mp = spot.mesh.position, ox = spot.x, oz = spot.z, ol = Math.hypot(ox, oz);
      if (ol < 0.2) { ox = cp.x - mp.x; oz = cp.z - mp.z; ol = Math.hypot(ox, oz) || 1; }
      // come in from beside / behind the tower rather than straight at the camera
      var ca = Math.atan2(cp.x - mp.x, cp.z - mp.z), oa = Math.atan2(ox, oz), side = (((oa - ca) % 6.283) + 6.283) % 6.283 < Math.PI ? 1 : -1;
      var ia = ca + side * S.rand(1.3, 2.2);
      L.mode = 'in'; L.spot = spot; L.dur = S.rand(4, 5.2); L.sit = st === 'menu' ? 999 : S.rand(6, 11);
      L.ox = Math.sin(oa); L.oz = Math.cos(oa);
      L.ax = Math.sin(ia) * 18; L.az = Math.cos(ia) * 18; L.ay = S.rand(4, 7);
      L.look = oa;
    } else {
      if (st !== 'play') { b.on = false; return; }
      var ca2 = Math.atan2(cp.x - o.lookX, cp.z - o.lookZ), dir = Math.random() < 0.5 ? 1 : -1;
      L.mode = 'pass'; L.r = S.rand(5.2, 7); L.a0 = ca2 + dir * Math.PI * 0.55; L.da = dir * Math.PI * 0.9; L.dur = L.r * Math.abs(L.da) / 3.6;
      L.h = S.rand(2.2, 3.2); b.flap = true; b.ft = S.rand(0.6, 1.2);
    }
    BD.lone = L;
  }
  function bez(a, c, b, t) { var u = 1 - t; return u * u * a + 2 * u * t * c + t * t * b; }
  function updLone(dt, o, cp) {
    var L = BD.lone, b = L.b, px = b.x, py = b.y, pz = b.z;
    L.t += dt;
    if (L.mode === 'pass') {
      var k = Math.min(1, L.t / L.dur), a = L.a0 + L.da * k;
      if (k < 1) {
        birdBeat(b, dt);
        b.x = o.lookX + Math.sin(a) * L.r; b.z = o.lookZ + Math.cos(a) * L.r; b.y = o.topY + L.h + Math.sin(k * Math.PI) * 0.6 + b.alt;
      } else { // leave on the tangent, climbing
        birdBeat(b, dt, true);
        var ta = a + Math.sign(L.da) * Math.PI / 2;
        b.x += Math.sin(ta) * 4 * dt; b.z += Math.cos(ta) * 4 * dt; b.y += 1.2 * dt;
        if (L.t > L.dur + 6) { b.on = false; BD.lone = null; return; }
      }
      if (L.t > dt) headTo(b, b.x - px, b.y - py, b.z - pz, dt, 6);
      return;
    }
    var m = L.spot.mesh, gone = !m.parent || m.userData.fall || (L.st0 === 'menu') !== (o.state === 'menu');
    var tx = m.position.x + L.spot.x, ty = m.position.y + L.spot.y, tz = m.position.z + L.spot.z;
    if (L.mode === 'in') {
      if (gone) { L.mode = 'out'; L.t = 0; L.fx = b.x; L.fy = b.y; L.fz = b.z; return; }
      var u = Math.min(1, L.t / L.dur), e = 1 - Math.pow(1 - u, 2.2);
      var sx = tx + L.ax, sy = ty + L.ay, sz = tz + L.az, cx = tx + L.ox * 3.5, cy = ty + 2.2, cz = tz + L.oz * 3.5;
      b.x = bez(sx, cx, tx, e); b.y = bez(sy, cy, ty, e); b.z = bez(sz, cz, tz, e);
      b.flare = u > 0.8 ? 1 : 0;
      birdBeat(b, dt, u < 0.25);
      if (u > 0.9) b.fold = Math.min(1, b.fold + dt * 3);
      if (L.t > dt) headTo(b, b.x - px, b.y - py, b.z - pz, dt, 5);
      if (b.flare) b.pitch += (-0.5 - b.pitch) * Math.min(1, dt * 6);
      if (u >= 1) { L.mode = 'sit'; L.t = 0; b.flare = 0; L.nextLook = 1; }
    } else if (L.mode === 'sit') {
      b.x = tx; b.y = ty; b.z = tz; b.fold = Math.min(1, b.fold + dt * 4); b.amp += (0 - b.amp) * Math.min(1, dt * 6); b.flare = 0;
      b.roll *= 0.9; b.pitch += (-0.25 - b.pitch) * Math.min(1, dt * 5);
      L.nextLook -= dt;
      if (L.nextLook <= 0) { L.nextLook = S.rand(0.6, 2.2); L.look = Math.atan2(L.ox, L.oz) + S.rand(-1.4, 1.4); if (Math.random() < 0.2) b.fold = 0.55; }
      var d = ((L.look - b.yaw + Math.PI) % 6.283 + 6.283) % 6.283 - Math.PI;
      b.yaw += d * Math.min(1, dt * 10);
      var far = ty < cp.y - 14;
      if (gone || far || L.t > L.sit) { L.mode = 'out'; L.t = 0; L.fx = tx; L.fy = ty; L.fz = tz; b.flap = true; b.ft = 2; }
    } else {
      var v = Math.min(1, L.t / 3.5), ee = v * v;
      b.fold = Math.max(0, b.fold - dt * 5); b.flare = 0;
      birdBeat(b, dt, true);
      b.x = L.fx + L.ox * 18 * ee; b.z = L.fz + L.oz * 18 * ee; b.y = L.fy + 8 * ee + v * 0.6;
      headTo(b, b.x - px + L.ox * 1e-3, b.y - py, b.z - pz + L.oz * 1e-3, dt, 8);
      if (v >= 1) { b.on = false; BD.lone = null; }
    }
  }
  var bL = new THREE.Vector3();
  function updBirds(dt, o) {
    var cp = camera.position, day = W.night < 0.65;
    bL.set(o.lookX, o.lookY, o.lookZ);
    BD.flocks = BD.flocks.filter(function (F) { return updFlock(F, dt, cp, bL); });
    BD.nextFlock -= dt;
    if (BD.nextFlock <= 0) {
      BD.nextFlock = S.rand(3, 9);
      if (day && BD.flocks.length < 3) spawnFlock(cp, bL);
    }
    if (BD.lone) updLone(dt, o, cp);
    else {
      BD.nextLone -= dt;
      if (BD.nextLone <= 0) { BD.nextLone = o.state === 'menu' ? S.rand(6, 12) : S.rand(16, 32); if (day && (o.state === 'play' || o.state === 'menu')) spawnLone(o, cp); }
    }
    // dark silhouettes tinted by the sky, with a warm rim from the sun side
    bBase.copy(SK.r3).multiplyScalar(0.42);
    bRim.copy(SK.rim).lerp(SK.sun, 0.5).multiplyScalar(SK.rimI * 0.9 + 0.08);
    var k = 0;
    for (var i = 0; i < BD.list.length; i++) if (BD.list[i].on) poseBird(BD.list[i], k++);
    BD.geo.setDrawRange(0, k * BV);
    if (k) { BD.geo.attributes.position.needsUpdate = true; BD.geo.attributes.color.needsUpdate = true; }
    birdG.visible = k > 0;
  }

  /* ---------- per-build ambient accents (a few particles around the working top) ---------- */
  var fxAcc = 0;
  var SPR = ['#ff4f8a', '#4fc8ff', '#ffd23f', '#6be06b', '#a06bff', '#ff8f3f'];
  function themeFx(dt, o) {
    var th = o.theme; if (!th || !th.fx || (o.state !== 'play' && o.state !== 'menu' && o.state !== 'paused')) return;
    if (o.state === 'paused') return;
    var rate = { petals: 7, leaves: 2.5, sprinkles: 3, motes: 3, steam: 1.6, snow: 9, glints: 3, embers: 8, data: 7 }[th.fx] || 0;
    var menu = o.state === 'menu', cx = o.lookX, cz = o.lookZ, ty = menu ? o.lookY : o.topY, hw = (o.topW || 3) / 2, hd = (o.topD || 3) / 2;
    var spanY = menu ? 14 : 5;
    fxAcc += dt * rate * (menu ? 1.6 : 1);
    while (fxAcc > 1) {
      fxAcc--;
      var r1 = Math.random(), sx, sz;
      // a point on a random side face of the tower
      if (r1 < 0.5) { sx = cx + (Math.random() < 0.5 ? -hw : hw) * 1.02; sz = cz + S.rand(-hd, hd); } else { sz = cz + (Math.random() < 0.5 ? -hd : hd) * 1.02; sx = cx + S.rand(-hw, hw); }
      var fy = ty - Math.random() * spanY;
      switch (th.fx) {
        case 'petals': dust.emit(cx + S.rand(-6, 6), ty + S.rand(1, 5), cz + S.rand(-6, 6), S.rand(0.3, 0.9), S.rand(-0.5, -0.2), S.rand(-0.3, 0.3), Math.random() < 0.5 ? '#ffb7cf' : '#ffd8e6', S.rand(4, 6), S.rand(0.1, 0.15), 0, 0.03, 0.1); break;
        case 'leaves': dust.emit(sx, fy, sz, S.rand(-0.4, 0.4), S.rand(-0.4, -0.1), S.rand(-0.4, 0.4), Math.random() < 0.6 ? '#6f9a3a' : '#a8a040', S.rand(3.5, 5), S.rand(0.1, 0.15), 0, 0.08, 0.4); break;
        case 'sprinkles': dust.emit(sx, ty + 0.2, sz, S.rand(-0.5, 0.5), S.rand(0.5, 1.4), S.rand(-0.5, 0.5), SPR[(Math.random() * SPR.length) | 0], S.rand(1.2, 2), S.rand(0.07, 0.1), 0, 2.5, 0.2); break;
        case 'motes': spark.emit(cx + S.rand(-4, 4), fy, cz + S.rand(-4, 4), S.rand(-0.2, 0.2), S.rand(0.05, 0.3), S.rand(-0.2, 0.2), '#ffc060', S.rand(2.5, 4), S.rand(0.08, 0.13), 0, -0.02, 0.2); break;
        case 'steam': dust.emit(sx, fy, sz, S.rand(-0.2, 0.2), S.rand(0.5, 0.9), S.rand(-0.2, 0.2), '#efe6dc', S.rand(1.4, 2.2), S.rand(0.25, 0.4), 2.2, -0.2, 1.2); break;
        case 'snow': spark.emit(cx + S.rand(-7, 7), ty + S.rand(2, 7), cz + S.rand(-7, 7), S.rand(-0.2, 0.2), S.rand(-0.7, -0.4), S.rand(-0.2, 0.2), '#e6f8ff', S.rand(5, 7), S.rand(0.05, 0.09), 0, 0, 0.1); break;
        case 'glints': spark.emit(sx, fy, sz, 0, 0.05, 0, '#fff4c0', S.rand(0.25, 0.45), S.rand(0.18, 0.3), -0.8, 0, 0); break;
        case 'embers': spark.emit(sx, fy, sz, S.rand(-0.3, 0.3), S.rand(0.6, 1.4), S.rand(-0.3, 0.3), Math.random() < 0.7 ? '#ff7a2a' : '#ffc050', S.rand(1.4, 2.4), S.rand(0.06, 0.11), 0, -0.4, 0.4); break;
        case 'data': spark.emit(sx, fy, sz, 0, S.rand(1.2, 2.2), 0, th.palette[(Math.random() * th.palette.length) | 0], S.rand(0.8, 1.4), S.rand(0.05, 0.08), 0, 0, 0); break;
      }
    }
  }

  /* ---------- particles (custom point shader with per-point size and alpha) ---------- */
  function PSys(n, additive) {
    var pos = new Float32Array(n * 3), col = new Float32Array(n * 3), al = new Float32Array(n), sz = new Float32Array(n);
    var vel = new Float32Array(n * 3), life = new Float32Array(n), max = new Float32Array(n), s0 = new Float32Array(n);
    var grow = new Float32Array(n), grav = new Float32Array(n), drag = new Float32Array(n);
    for (var i = 0; i < n; i++) pos[i * 3 + 1] = -9999;
    var g = new THREE.BufferGeometry();
    var aPos = new THREE.BufferAttribute(pos, 3), aCol = new THREE.BufferAttribute(col, 3), aAl = new THREE.BufferAttribute(al, 1), aSz = new THREE.BufferAttribute(sz, 1);
    [aPos, aCol, aAl, aSz].forEach(function (a) { a.setUsage(THREE.DynamicDrawUsage); });
    g.setAttribute('position', aPos); g.setAttribute('pcol', aCol); g.setAttribute('palpha', aAl); g.setAttribute('psize', aSz);
    var mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: S.tex.glow() }, scale: { value: 400 } }, vertexShader: PT_VS, fragmentShader: PT_FS,
      transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending
    });
    var pts = new THREE.Points(g, mat); pts.frustumCulled = false; pts.renderOrder = 3; scene.add(pts);
    var idx = 0, live = 0, tc = new THREE.Color();
    return {
      mat: mat,
      emit: function (x, y, z, vx, vy, vz, color, lf, size, gr, gv, dr) {
        var i = idx = (idx + 1) % n;
        pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
        vel[i * 3] = vx; vel[i * 3 + 1] = vy; vel[i * 3 + 2] = vz;
        tc.set(color); col[i * 3] = tc.r; col[i * 3 + 1] = tc.g; col[i * 3 + 2] = tc.b;
        life[i] = max[i] = lf; s0[i] = size; sz[i] = size; grow[i] = gr || 0; grav[i] = gv || 0; drag[i] = dr || 0; al[i] = 1;
        live = n;
      },
      update: function (dt) {
        if (!live) return;
        var any = 0;
        for (var i = 0; i < n; i++) {
          if (life[i] <= 0) continue;
          life[i] -= dt; any = 1;
          if (life[i] <= 0) { pos[i * 3 + 1] = -9999; al[i] = 0; continue; }
          var k = 1 - drag[i] * dt;
          vel[i * 3] *= k; vel[i * 3 + 2] *= k; vel[i * 3 + 1] = vel[i * 3 + 1] * k - grav[i] * dt;
          pos[i * 3] += vel[i * 3] * dt; pos[i * 3 + 1] += vel[i * 3 + 1] * dt; pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
          var t = life[i] / max[i];
          al[i] = Math.min(1, t * 2.2); sz[i] = s0[i] * (1 + grow[i] * (1 - t));
        }
        aPos.needsUpdate = aCol.needsUpdate = aAl.needsUpdate = aSz.needsUpdate = true;
        if (!any) live = 0;
      }
    };
  }

  function initFx() {
    spark = PSys(420, true);
    dust = PSys(260, false);
    var ringGeo = new THREE.RingGeometry(0.86, 1, 4, 1, Math.PI / 4);
    for (var k = 0; k < 5; k++) {
      var m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xffe3a3, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
      m.rotation.x = -Math.PI / 2; m.visible = false; scene.add(m);
      rings.push({ m: m, l: 0, w: 1, d: 1, delay: 0 });
    }
    wind.head = new Float32Array(wind.n * 3); wind.life = new Float32Array(wind.n); wind.arr = new Float32Array(wind.n * 6);
    for (var i = 0; i < wind.n; i++) wind.arr[i * 6 + 1] = wind.arr[i * 6 + 4] = -9999;
    wind.geo = new THREE.BufferGeometry(); wind.geo.setAttribute('position', new THREE.BufferAttribute(wind.arr, 3));
    var wl = new THREE.LineSegments(wind.geo, new THREE.LineBasicMaterial({ color: 0xfff0e0, transparent: true, opacity: 0.55, depthWrite: false }));
    wl.frustumCulled = false; scene.add(wl);
  }

  /* ---------- effects API ---------- */
  W.sparkRing = function (x, y, z, w, d, color) {
    var n = 44;
    for (var k = 0; k < n; k++) {
      var t = k / n * 4, side = Math.floor(t), f = t - side, px, pz, nx = 0, nz = 0;
      if (side === 0) { px = -w / 2 + f * w; pz = -d / 2; nz = -1; } else if (side === 1) { px = w / 2; pz = -d / 2 + f * d; nx = 1; }
      else if (side === 2) { px = w / 2 - f * w; pz = d / 2; nz = 1; } else { px = -w / 2; pz = d / 2 - f * d; nx = -1; }
      var sp = S.rand(1.6, 3.2);
      spark.emit(x + px, y, z + pz, nx * sp, S.rand(0.4, 2.2), nz * sp, color, S.rand(0.5, 0.9), S.rand(0.16, 0.3), -0.5, 3, 2.2);
    }
    for (var j = 0; j < 14; j++) spark.emit(x + S.rand(-w / 3, w / 3), y + 0.1, z + S.rand(-d / 3, d / 3), S.rand(-0.6, 0.6), S.rand(2.5, 4.5), S.rand(-0.6, 0.6), '#ffffff', S.rand(0.5, 0.9), S.rand(0.1, 0.2), 0, 5, 1);
  };
  W.burst = function (x, y, z, color, n, sp, up) {
    for (var k = 0; k < n; k++) {
      var a = Math.random() * 6.283, s = S.rand(0.3, 1) * sp;
      spark.emit(x + S.rand(-0.3, 0.3), y, z + S.rand(-0.3, 0.3), Math.cos(a) * s, S.rand(0.5, 1) * up, Math.sin(a) * s, color, S.rand(0.4, 0.9), S.rand(0.12, 0.24), 0, 9, 1.5);
    }
  };
  /* dust puffs along a cut face; (nx,nz) = outward direction */
  W.dust = function (x, y, z, nx, nz, span, color, n) {
    for (var k = 0; k < n; k++) {
      var o = S.rand(-span / 2, span / 2);
      dust.emit(x + nz * o, y + S.rand(-0.2, 0.2), z + nx * o, nx * S.rand(0.4, 1.6) + S.rand(-0.3, 0.3), S.rand(-0.2, 0.6), nz * S.rand(0.4, 1.6) + S.rand(-0.3, 0.3),
        color, S.rand(0.6, 1.2), S.rand(0.35, 0.7), 1.8, -0.4, 1.8);
    }
  };
  W.ripple = function (x, y, z, w, d, delay, color) {
    var r = rings[ringIdx = (ringIdx + 1) % rings.length];
    r.l = 1; r.w = w; r.d = d; r.delay = delay || 0; r.m.position.set(x, y, z);
    r.m.material.color.set(color || '#ffe3a3');
  };

  /* ---------- sky state ---------- */
  var sunDir = new THREE.Vector3(), moonDir = new THREE.Vector3();
  W.setSky = function (f) {
    var i = 0; while (i < KF.length - 2 && f > KF[i + 1].f) i++;
    var a = KF[i], b = KF[i + 1], t = S.smooth(S.clamp((f - a.f) / (b.f - a.f), 0, 1));
    CPROPS.forEach(function (p) { SK[p].copy(a[p]).lerp(b[p], t); });
    NPROPS.forEach(function (p) { SK[p] = a[p] + (b[p] - a[p]) * t; });
    var u = skyMat.uniforms;
    u.cTop.value.copy(SK.top); u.cMid.value.copy(SK.mid); u.cHor.value.copy(SK.hor); u.cLow.value.copy(SK.low); u.cSun.value.copy(SK.sun);
    var az = -2.25; sunDir.set(Math.cos(SK.sunEl) * Math.cos(az), Math.sin(SK.sunEl), Math.cos(SK.sunEl) * Math.sin(az));
    var maz = -2.62; moonDir.set(Math.cos(SK.moonEl) * Math.cos(maz), Math.sin(SK.moonEl), Math.cos(SK.moonEl) * Math.sin(maz));
    u.sunDir.value.copy(sunDir); u.moonDir.value.copy(moonDir); u.moonAmt.value = S.clamp(SK.moonEl * 8, 0, 1);
    scene.fog.color.copy(SK.fog);
    hemi.color.copy(SK.hs); hemi.groundColor.copy(SK.hg); hemi.intensity = SK.hI;
    key.color.copy(SK.key); key.intensity = SK.keyI;
    rim.color.copy(SK.rim); rim.intensity = SK.rimI;
    ridgeMats[0].color.copy(SK.r0); ridgeMats[1].color.copy(SK.r1); ridgeMats[2].color.copy(SK.r2); ridgeMats[3].color.copy(SK.r3);
    starMat.uniforms.uA.value = SK.stars; auroraMat.uniforms.uA.value = SK.aur;
    W.night = S.clamp((f - 55) / 30, 0, 1);
  };

  /* o: {lookX, lookY, lookZ, topY, windOn, wdx, wdz, windRate, topLightI} */
  W.update = function (dt, rdt, o) {
    time += rdt;
    starMat.uniforms.uT.value = time; auroraMat.uniforms.uT.value = time;
    var cp = camera.position;
    skyG.position.copy(cp);
    // mountains stay centred near the camera (slight parallax) and sink a little as the tower climbs
    ridgeG.position.set(cp.x * 0.9, cp.y - Math.min(60, Math.max(0, cp.y) * 0.18), cp.z * 0.9);

    // clouds: recycle around camera height so the tower rises through them
    for (var i = 0; i < clouds.length; i++) {
      var c = clouds[i], sp = c.sprite;
      if (i >= cloudCount) { sp.visible = false; continue; }
      c.a += c.sp * rdt;
      if (c.y < cp.y - 34) respawnCloud(c, cp.y + S.rand(20, 55));
      else if (c.y > cp.y + 70) respawnCloud(c, Math.max(6, cp.y - S.rand(10, 30)));
      sp.position.set(Math.cos(c.a) * c.r, c.y, Math.sin(c.a) * c.r);
      var band = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(c.y * 0.05 + 1.3), 1.5);
      var alt = S.clamp((c.y - 6) / 10, 0, 1);
      var dc = sp.position.distanceTo(cp), near = S.clamp((dc - 6) / 10, 0, 1);
      c.mat.opacity = c.base * band * alt * near * SK.cloudA;
      c.mat.color.copy(SK.cloud);
      sp.visible = c.mat.opacity > 0.01;
    }

    updBirds(rdt, o);
    themeFx(dt, o);

    spark.update(dt); dust.update(dt);

    for (var k = 0; k < rings.length; k++) {
      var r = rings[k];
      if (r.l <= 0) { r.m.visible = false; continue; }
      if (r.delay > 0) { r.delay -= dt; r.m.visible = false; continue; }
      r.l -= dt * 1.7; var s = 1 + (1 - r.l) * 0.9;
      r.m.visible = true; r.m.scale.set(r.w / 1.414 * s, r.d / 1.414 * s, 1);
      r.m.material.opacity = Math.max(0, r.l) * 0.9;
    }

    // wind streaks
    var wh = wind.head, wlf = wind.life, wa = wind.arr, n = wind.n;
    if (o.windOn) {
      wind.acc += rdt * (o.windRate || 45);
      while (wind.acc > 1) {
        wind.acc--;
        var j = wind.idx = (wind.idx + 1) % n, off = S.rand(-6, 6);
        wh[j * 3] = o.lookX - o.wdx * 10 - o.wdz * off; wh[j * 3 + 1] = o.topY + S.rand(-4, 3); wh[j * 3 + 2] = o.lookZ - o.wdz * 10 + o.wdx * off; wlf[j] = 1.2;
      }
    }
    for (var q = 0; q < n; q++) {
      var m6 = q * 6;
      if (wlf[q] > 0) {
        wlf[q] -= rdt; wh[q * 3] += o.wdx * 18 * rdt; wh[q * 3 + 2] += o.wdz * 18 * rdt;
        wa[m6] = wh[q * 3]; wa[m6 + 1] = wa[m6 + 4] = wh[q * 3 + 1]; wa[m6 + 2] = wh[q * 3 + 2];
        wa[m6 + 3] = wh[q * 3] - o.wdx * 1.8; wa[m6 + 5] = wh[q * 3 + 2] - o.wdz * 1.8;
      } else wa[m6 + 1] = wa[m6 + 4] = -9999;
    }
    wind.geo.attributes.position.needsUpdate = true;

    // key light follows the working area so the 1024 shadow map stays sharp
    key.position.set(o.lookX + 9, o.topY + 13, o.lookZ + 5);
    key.target.position.set(o.lookX, o.topY - 3, o.lookZ);
    topLight.position.set(o.lookX + 2.5, o.topY + 2.2, o.lookZ + 2.5);
    topLight.intensity = o.topLightI || 0;
  };

  W.setFog = function (camDist) {
    scene.fog.near = 22 + camDist * 0.8;
    scene.fog.far = 240 + camDist * 1.6;
  };

  W.applyQuality = function () {
    var hi = S.save.settings.quality !== 'low';
    renderer.setPixelRatio(hi ? Math.min(window.devicePixelRatio || 1, 2) : 1);
    renderer.shadowMap.enabled = hi;
    key.castShadow = hi;
    cloudCount = hi ? 26 : 12;
    var mats = [];
    scene.traverse(function (ob) { if (ob.material) mats = mats.concat(ob.material); });
    S.tex.allKits().forEach(function (k) { mats = mats.concat(k.all); });
    mats.forEach(function (m) { m.needsUpdate = true; });
    useBloom = false;
    if (hi && THREE.EffectComposer && THREE.RenderPass && THREE.UnrealBloomPass) {
      try {
        if (!composer) {
          var rt;
          // MSAA render target on WebGL2 when the screen is low-density, so edges stay smooth with bloom on
          if (renderer.capabilities.isWebGL2 && THREE.WebGLMultisampleRenderTarget && (window.devicePixelRatio || 1) < 1.5) {
            var sz = renderer.getDrawingBufferSize(new THREE.Vector2());
            rt = new THREE.WebGLMultisampleRenderTarget(sz.x, sz.y, { format: THREE.RGBAFormat });
          }
          composer = new THREE.EffectComposer(renderer, rt);
          composer.addPass(new THREE.RenderPass(scene, camera));
          bloom = new THREE.UnrealBloomPass(new THREE.Vector2(256, 256), 0.4, 0.45, 0.9);
          composer.addPass(bloom);
        }
        useBloom = true;
      } catch (e) { composer = null; useBloom = false; }
    }
    W.resize();
  };

  W.resize = function () {
    var w = window.innerWidth || 360, h = window.innerHeight || 640, pr = renderer.getPixelRatio();
    renderer.setSize(w, h);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    // portrait phones: frame tighter (close-up) instead of fitting the full width; landscape/PC unchanged
    var fitW = camera.aspect < 1 ? 3.9 : 4.6;
    W.fitD = Math.max(15, fitW / (Math.tan(FOV * Math.PI / 360) * camera.aspect));
    if (composer) {
      try {
        if (composer.setPixelRatio) composer.setPixelRatio(pr);
        composer.setSize(w, h);
        if (bloom) bloom.setSize(Math.round(w * pr / 2), Math.round(h * pr / 2));
      } catch (e) {}
    }
    var ps = h * pr / (2 * Math.tan(FOV * Math.PI / 360));
    spark.mat.uniforms.scale.value = ps; dust.mat.uniforms.scale.value = ps;
    starMat.uniforms.uPR.value = pr;
  };

  W.render = function () {
    if (useBloom && composer) {
      try { composer.render(); return; } catch (e) { useBloom = false; }
    }
    renderer.render(scene, camera);
  };
})(SS);

/* Brinkfall: Three.js scene. A battle-scarred mesa plateau at dusk above a hazy desert canyon,
   concrete/earth tiles with sandbags and tank traps, mobile missile-launcher trucks, missiles with
   smoke trails, explosions, craters and debris. Purely a view: game.js tells it what to show. */
(function (B) {
  'use strict';
  var W = B.world = {};
  if (!window.THREE) return;
  var N = 7, P = 1.0, TS = 0.9;            // grid size, tile pitch, tile size
  var renderer, scene, camera, composer = null, bloom = null;
  var sun, hemi, time = 0, ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  var tiles = [], figs = {}, hazes = [], missiles = [], debris = [], parts = [];
  var camMode = 'menu', camBlend = 0, shake = 0, view = { w: 1, h: 1 };
  var ghost = null, pathDots = [], reticle = null, meMarker = null, retLabel = null;
  var tagBox = null;
  W.tiles = tiles; W.figs = figs;
  W.MISSILE_T = 0.9;          // launcher -> tile flight time (s)
  W.BARRAGE_T = 1.0;          // off-board barrage flight time (s)

  function wx(x) { return (x - 3) * P; }
  function wz(y) { return (y - 3) * P; }
  W.wx = wx; W.wz = wz;
  var V3 = function (x, y, z) { return new THREE.Vector3(x, y, z); };

  /* ---------- alpha-only textures (RGB fixed at 255: no canvas, so no anti-fingerprint pixel noise) ---------- */
  function alphaTex(w, h, alphaAt, mip) {
    var d = new Uint8Array(w * h * 4);
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
      var i = ((h - 1 - y) * w + x) * 4;
      d[i] = d[i + 1] = d[i + 2] = 255;
      d[i + 3] = Math.round(B.clamp(alphaAt(x + 0.5, y + 0.5), 0, 1) * 255);
    }
    var t = new THREE.DataTexture(d, w, h, THREE.RGBAFormat);
    t.magFilter = THREE.LinearFilter;
    if (mip !== false) { t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; } else t.minFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    return t;
  }
  function stops(t, st) {
    if (t <= st[0][0]) return st[0][1];
    for (var k = 1; k < st.length; k++) if (t <= st[k][0]) {
      var u = (t - st[k - 1][0]) / (st[k][0] - st[k - 1][0]); return st[k - 1][1] + (st[k][1] - st[k - 1][1]) * u;
    }
    return st[st.length - 1][1];
  }
  function rsd(x, y, half, rad) { var qx = Math.abs(x) - half + rad, qy = Math.abs(y) - half + rad; return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - rad; }
  var TX = {};
  function buildTextures() {
    TX.glow = alphaTex(64, 64, function (x, y) { return stops(Math.hypot(x - 32, y - 32) / 32, [[0, 1], [0.25, 0.55], [0.6, 0.12], [1, 0]]); });
    TX.puff = alphaTex(64, 64, function (x, y) {   // soft lumpy smoke puff
      var dx = x - 32, dy = y - 32, r = Math.hypot(dx, dy) / 30, a = Math.atan2(dy, dx);
      r *= 1 + 0.12 * Math.sin(a * 5) + 0.06 * Math.sin(a * 9 + 1);
      return stops(r, [[0, 0.9], [0.5, 0.6], [1, 0]]);
    });
    TX.blob = alphaTex(64, 64, function (x, y) { return stops(Math.hypot(x - 32, y - 32) / 32, [[0, 0.6], [0.55, 0.4], [1, 0]]); });
    var r = B.rng(77), puffsA = [];
    for (var i = 0; i < 22; i++) {
      var px = 40 + r() * 176, py = 70 - Math.sin((px - 40) / 176 * Math.PI) * (12 + r() * 16) + r() * 10;
      puffsA.push([px, py, 18 + r() * 26]);
    }
    TX.haze = alphaTex(256, 128, function (px, py) {
      var a = 0;
      for (var k = 0; k < puffsA.length; k++) {
        var p = puffsA[k], dd = Math.hypot(px - p[0], py - p[1]) / p[2];
        if (dd < 1) { var s = stops(dd, [[0, 0.45], [0.6, 0.2], [1, 0]]); a = s + a * (1 - s); }
      }
      if (py > 70) a *= 1 - Math.min(1, (py - 70) / 58);
      return a;
    });
    TX.hl = alphaTex(128, 128, function (x, y) {
      var d = rsd(x - 64, y - 64, 58, 18);
      if (d > 2) return 0;
      var edge = 1 - B.clamp(Math.abs(d + 4) / 4.5, 0, 1);
      return Math.max(edge, d < 0 ? 0.32 + 0.12 * B.clamp(-d / 40, 0, 1) : 0) * B.clamp(2 - d, 0, 1);
    });
    // hazard stripes (collapse warning)
    TX.stripe = alphaTex(128, 128, function (x, y) {
      var d = rsd(x - 64, y - 64, 60, 12); if (d > 1) return 0;
      var s = ((x + y) % 32) / 32; return (s < 0.5 ? 0.95 : 0.12) * B.clamp(1 - d, 0, 1);
    });
    // painted grid corner ticks
    TX.mark = alphaTex(64, 64, function (x, y) {
      var e = 4, L = 13, w = 2.2, a = 0;
      [[e, e], [64 - e, e], [e, 64 - e], [64 - e, 64 - e]].forEach(function (c) {
        var dx = Math.abs(x - c[0]), dy = Math.abs(y - c[1]);
        if ((dx < w && dy < L) || (dy < w && dx < L)) a = 1;
      });
      return a;
    });
    // strike marker: crosshair ring with ticks
    TX.ret = alphaTex(128, 128, function (x, y) {
      var dx = x - 64, dy = y - 64, rr = Math.hypot(dx, dy), a = 0;
      a = Math.max(a, 1 - B.clamp(Math.abs(rr - 46) / 4.5, 0, 1));
      a = Math.max(a, 0.9 * (1 - B.clamp(Math.abs(rr - 28) / 2.2, 0, 1)) * (Math.abs(Math.atan2(dy, dx)) % (Math.PI / 2) < 0.9 ? 1 : 0));
      if ((Math.abs(dx) < 3 && rr > 34 && rr < 63) || (Math.abs(dy) < 3 && rr > 34 && rr < 63)) a = 1;
      a = Math.max(a, 1 - B.clamp((rr - 6) / 2, 0, 1));
      return a;
    });
    // crater: dark scorched centre, lighter rim, radiating cracks
    var cr = B.rng(1234), segs = [];
    function branch(x, y, ang, len, w, depth) {
      for (var s = 0; s < len; s++) {
        var nx = x + Math.cos(ang) * 8, ny = y + Math.sin(ang) * 8;
        segs.push([x, y, nx, ny, w]);
        x = nx; y = ny; ang += (cr() - 0.5) * 0.8;
        if (depth < 1 && cr() < 0.25) branch(x, y, ang + (cr() < 0.5 ? 1 : -1) * 0.7, 2 + (cr() * 3 | 0), w * 0.6, depth + 1);
      }
    }
    for (var b = 0; b < 6; b++) { var an = b * Math.PI / 3 + cr() * 0.6; branch(64 + Math.cos(an) * 20, 64 + Math.sin(an) * 20, an, 4 + (cr() * 3 | 0), 2.8, 0); }
    TX.crater = alphaTex(128, 128, function (x, y) {
      var rr = Math.hypot(x - 64, y - 64) / 26, a = stops(rr, [[0, 0.95], [0.6, 0.85], [0.9, 0.35], [1.15, 0]]);
      for (var k = 0; k < segs.length; k++) {
        var s = segs[k], vx = s[2] - s[0], vy = s[3] - s[1], l2 = vx * vx + vy * vy;
        var t = B.clamp(((x - s[0]) * vx + (y - s[1]) * vy) / l2, 0, 1);
        var d = Math.hypot(x - s[0] - vx * t, y - s[1] - vy * t);
        a = Math.max(a, B.clamp((s[4] - d) / 1.3 + 0.5, 0, 1) * 0.9);
      }
      return a * (x > 3 && y > 3 && x < 125 && y < 125 ? 1 : 0);
    });
  }

  /* ---------- sky ---------- */
  var SKY_VS = 'varying vec3 vDir;void main(){vDir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}';
  var SKY_FS = [
    'uniform vec3 cTop,cMid,cHor,cLow,cSun,sunDir;varying vec3 vDir;',
    'float hh(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}',
    'void main(){vec3 d=normalize(vDir);float y=d.y;vec3 col;',
    'if(y>=0.0){col=mix(cHor,cMid,smoothstep(0.0,0.2,y));col=mix(col,cTop,smoothstep(0.15,0.75,y));}',
    'else col=mix(cHor,cLow,smoothstep(0.0,0.2,-y));',
    'float sd=max(dot(d,sunDir),0.0);',
    'col+=cSun*(pow(sd,4.0)*0.3+pow(sd,40.0)*0.5);',
    'col+=vec3(1.0,0.9,0.7)*smoothstep(0.9975,0.9988,sd)*0.9;',
    'col+=(hh(gl_FragCoord.xy)-0.5)/255.0;gl_FragColor=vec4(col,1.0);}'
  ].join('\n');

  W.init = function () {
    buildTextures();
    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setClearColor(0xe8a27a);
    B.$('stage').appendChild(renderer.domElement);
    scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0xeaa47c, 34, 120);
    camera = new THREE.PerspectiveCamera(42, 1, 0.1, 600);
    W.renderer = renderer; W.scene = scene; W.camera = camera;
    tagBox = B.$('tags');

    var sunDir = new THREE.Vector3(-0.55, 0.16, -0.8).normalize();
    var sky = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 16), new THREE.ShaderMaterial({
      vertexShader: SKY_VS, fragmentShader: SKY_FS, side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { cTop: { value: new THREE.Color('#33407a') }, cMid: { value: new THREE.Color('#c97a78') }, cHor: { value: new THREE.Color('#ffc58a') },
        cLow: { value: new THREE.Color('#d68a62') }, cSun: { value: new THREE.Color('#ffb066') }, sunDir: { value: sunDir } }
    }));
    sky.renderOrder = -10; scene.add(sky);

    hemi = new THREE.HemisphereLight(0xffd9b8, 0x5a3a30, 0.5); scene.add(hemi);
    scene.add(new THREE.AmbientLight(0xffffff, 0.1));
    sun = new THREE.DirectionalLight(0xffc48a, 0.78);
    sun.position.set(-6, 9, -4); sun.target.position.set(0, -1, 0);
    sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
    var sc = sun.shadow.camera; sc.left = -7; sc.right = 7; sc.top = 7; sc.bottom = -7; sc.near = 1; sc.far = 30;
    sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.02;
    scene.add(sun); scene.add(sun.target);
    var fill = new THREE.DirectionalLight(0x9fb4ff, 0.32); fill.position.set(6, 5, 7); scene.add(fill);

    buildCanyon(); buildBoard(); buildMarkers(); buildPools();

    if (THREE.EffectComposer && THREE.UnrealBloomPass) {
      try {
        composer = new THREE.EffectComposer(renderer);
        composer.addPass(new THREE.RenderPass(scene, camera));
        bloom = new THREE.UnrealBloomPass(new THREE.Vector2(256, 256), 0.25, 0.4, 0.985);
        composer.addPass(bloom);
      } catch (e) { composer = null; }
    }
    W.resize();
    addEventListener('resize', W.resize);
  };

  W.resize = function () {
    var w = innerWidth, h = innerHeight, pr = Math.min(devicePixelRatio || 1, 2);
    view.w = w; view.h = h;
    renderer.setPixelRatio(pr); renderer.setSize(w, h);
    if (composer) { if (composer.setPixelRatio) composer.setPixelRatio(pr); composer.setSize(w, h); }
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };

  /* ---------- canyon below: floor, distant mesas, dust haze ---------- */
  function strataGeo(rt, rb, h, seed) {
    var g = new THREE.CylinderGeometry(rt, rb, h, 8, 6), p = g.attributes.position, r = B.rng(seed), map = {}, cols = [];
    var bands = ['#c9875a', '#b8704a', '#d49a6a', '#a35f40', '#c07b52', '#8f5238'].map(function (c) { return new THREE.Color(c); });
    for (var i = 0; i < p.count; i++) {
      var k = p.getX(i).toFixed(2) + ',' + p.getY(i).toFixed(2) + ',' + p.getZ(i).toFixed(2);
      if (!map[k]) map[k] = [(r() - 0.5) * rt * 0.25, (r() - 0.5) * rt * 0.25];
      var yy = p.getY(i), top = yy > h / 2 - 0.01;
      if (!top) { p.setX(i, p.getX(i) + map[k][0]); p.setZ(i, p.getZ(i) + map[k][1]); }
      var band = bands[Math.floor((yy / h + 0.5) * 5.99) % bands.length];
      var c = top ? new THREE.Color('#b8875e') : band;
      cols.push(c.r, c.g, c.b);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    g.computeVertexNormals();
    return g;
  }
  function buildCanyon() {
    var floor = new THREE.Mesh(new THREE.PlaneGeometry(700, 700), new THREE.MeshLambertMaterial({ color: 0xb36f48 }));
    floor.rotation.x = -Math.PI / 2; floor.position.y = -42; scene.add(floor);
    var mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    var r = B.rng(31);
    var spots = [[-30, -2, -40, 7], [26, 1, -48, 9], [-52, 4, -72, 12], [50, -3, -30, 8], [8, 6, -95, 16], [-70, 0, -20, 10], [72, 3, -80, 14], [-20, -8, -70, 6], [40, -6, 15, 7], [-44, -7, 20, 8]];
    spots.forEach(function (s, i) {
      var top = s[1], h = top + 42, rt = s[3], m = new THREE.Mesh(strataGeo(rt, rt * (1.25 + r() * 0.3), h, 50 + i), mat);
      m.position.set(s[0], top - h / 2, s[2]); m.rotation.y = r() * 6;
      scene.add(m);
    });
    // the plateau column under the board
    var col = new THREE.Mesh(strataGeo(4.6, 2.6, 14, 9), mat); col.position.set(0, -10.2, 0); col.rotation.y = 0.4; scene.add(col);
    W.column = col;
    for (var k = 0; k < 40; k++) {
      var sm = new THREE.SpriteMaterial({ map: TX.haze, color: 0xf6c49c, transparent: true, depthWrite: false, fog: true, opacity: 0.55 + r() * 0.3 });
      var sp = new THREE.Sprite(sm), ang = r() * Math.PI * 2, rad = 6 + r() * 50;
      sp.position.set(Math.cos(ang) * rad, -10 - r() * 22, Math.sin(ang) * rad - 6);
      var sz = 14 + r() * 18; sp.scale.set(sz, sz * 0.45, 1);
      sp.userData = { v: 0.2 + r() * 0.4, base: sp.position.clone() };
      sp.renderOrder = -2; scene.add(sp); hazes.push(sp);
    }
  }

  /* ---------- board ---------- */
  var EARTH = new THREE.Color('#b08d62'), CONC = new THREE.Color('#9c968a'), SCORCH = new THREE.Color('#6a4e3a'), ROCK = new THREE.Color('#9a6446'), ROCK_CR = new THREE.Color('#6f4430');
  function jitterBox(w, h, d, amt, seed) {
    var g = new THREE.BoxGeometry(w, h, d), p = g.attributes.position, r = B.rng(seed), map = {};
    for (var i = 0; i < p.count; i++) {
      var k = p.getX(i).toFixed(3) + ',' + p.getY(i).toFixed(3) + ',' + p.getZ(i).toFixed(3);
      if (!map[k]) map[k] = [(r() - 0.5) * amt, (r() - 0.5) * amt * 0.6, (r() - 0.5) * amt];
      var j = map[k];
      p.setX(i, p.getX(i) + j[0]); p.setZ(i, p.getZ(i) + j[2]);
      if (p.getY(i) < 0) p.setY(i, p.getY(i) + j[1]);
    }
    g.computeVertexNormals();
    return g;
  }
  function rockGeo(rad, h, sides, seed) {
    var g = new THREE.ConeGeometry(rad, h, sides, 2), p = g.attributes.position, r = B.rng(seed), map = {};
    for (var i = 0; i < p.count; i++) {
      var k = p.getX(i).toFixed(3) + ',' + p.getY(i).toFixed(3) + ',' + p.getZ(i).toFixed(3);
      if (!map[k]) map[k] = [(r() - 0.5) * rad * 0.35, (r() - 0.5) * h * 0.12, (r() - 0.5) * rad * 0.35];
      var j = map[k];
      if (p.getY(i) < h / 2 - 0.001) { p.setX(i, p.getX(i) + j[0]); p.setY(i, p.getY(i) + j[1]); p.setZ(i, p.getZ(i) + j[2]); }
    }
    g.rotateX(Math.PI); g.computeVertexNormals();
    return g;
  }
  var PROP = {};
  function propKit() {
    if (PROP.bag) return PROP;
    PROP.bag = new THREE.SphereGeometry(0.07, 8, 6); PROP.bagM = new THREE.MeshLambertMaterial({ color: 0xc8b383, flatShading: true });
    PROP.beam = new THREE.BoxGeometry(0.26, 0.035, 0.035); PROP.beamM = new THREE.MeshLambertMaterial({ color: 0x4b4640, flatShading: true });
    PROP.crate = new THREE.BoxGeometry(0.15, 0.13, 0.15); PROP.crateM = new THREE.MeshLambertMaterial({ color: 0x7b6a3a, flatShading: true });
    PROP.stone = new THREE.DodecahedronGeometry(0.05, 0); PROP.stoneM = new THREE.MeshLambertMaterial({ color: 0x8c6a52, flatShading: true });
    PROP.barrel = new THREE.CylinderGeometry(0.05, 0.05, 0.13, 10); PROP.barrelM = new THREE.MeshLambertMaterial({ color: 0x5e6b3a });
    return PROP;
  }
  function addProp(inner, r) {
    var K = propKit(), g = new THREE.Group(), kind = r();
    var cx = (r() < 0.5 ? -1 : 1) * 0.27, cz = (r() < 0.5 ? -1 : 1) * 0.27;
    if (kind < 0.4) {          // sandbag arc
      for (var i = 0; i < 4; i++) { var b = new THREE.Mesh(K.bag, K.bagM); b.scale.set(1.5, 0.75, 1); b.position.set((i - 1.5) * 0.11, 0.04, 0); b.castShadow = true; g.add(b); }
      for (i = 0; i < 3; i++) { b = new THREE.Mesh(K.bag, K.bagM); b.scale.set(1.5, 0.75, 1); b.position.set((i - 1) * 0.11, 0.1, 0); b.castShadow = true; g.add(b); }
      g.rotation.y = Math.atan2(cx, cz);
    } else if (kind < 0.65) {  // tank trap (czech hedgehog)
      for (var k = 0; k < 3; k++) { var bm = new THREE.Mesh(K.beam, K.beamM); bm.rotation.set(k === 0 ? 0.7 : 0, k === 1 ? 0.9 : 0, k === 2 ? 0.7 : 0); bm.rotation.y += k * 1.05; bm.position.y = 0.09; bm.castShadow = true; g.add(bm); }
      for (k = 0; k < 3; k++) { var bm2 = new THREE.Mesh(K.beam, K.beamM); bm2.rotation.set(0, k * 2.1, 0.8); bm2.position.y = 0.09; g.add(bm2); }
    } else if (kind < 0.82) {  // crate + barrel
      var c = new THREE.Mesh(K.crate, K.crateM); c.position.y = 0.065; c.rotation.y = r(); c.castShadow = true; g.add(c);
      var br = new THREE.Mesh(K.barrel, K.barrelM); br.position.set(0.13, 0.065, 0.04); br.castShadow = true; g.add(br);
    } else {                   // rubble
      for (k = 0; k < 4; k++) { var s = new THREE.Mesh(K.stone, K.stoneM); s.position.set((r() - 0.5) * 0.2, 0.025, (r() - 0.5) * 0.2); s.scale.setScalar(0.6 + r()); g.add(s); }
    }
    g.position.set(cx, 0, cz);
    inner.add(g);
    return g;
  }
  function buildBoard() {
    var board = new THREE.Group(); scene.add(board); W.boardGroup = board;
    var r = B.rng(5);
    var shadowCast = function (m) { m.castShadow = true; m.receiveShadow = true; return m; };
    for (var y = 0; y < N; y++) for (var x = 0; x < N; x++) {
      var g = new THREE.Group(), inner = new THREE.Group(); g.add(inner);
      var seed = 100 + y * 7 + x, tint = (r() - 0.5) * 0.07, conc = r() < 0.3;
      var topBase = (conc ? CONC : EARTH).clone().offsetHSL(0, 0, tint);
      var topMat = new THREE.MeshLambertMaterial({ color: topBase.clone(), flatShading: true });
      var rockMat = new THREE.MeshLambertMaterial({ color: ROCK.clone().offsetHSL(0, 0, tint * 0.6), flatShading: true });
      var cap = shadowCast(new THREE.Mesh(jitterBox(TS, 0.14, TS, 0.03, seed), topMat)); cap.position.y = -0.07;
      var block = shadowCast(new THREE.Mesh(jitterBox(TS * 0.95, 0.44, TS * 0.95, 0.06, seed + 500), rockMat)); block.position.y = -0.35;
      var ringD = Math.min(x, y, 6 - x, 6 - y), depth = 0.5 + ringD * 0.3 + r() * 0.5;
      var rock = shadowCast(new THREE.Mesh(rockGeo(TS * 0.46, depth, 5, seed + 900), rockMat)); rock.position.y = -0.55 - depth / 2; rock.rotation.y = r() * 6;
      inner.add(cap); inner.add(block); inner.add(rock);
      var mark = new THREE.Mesh(new THREE.PlaneGeometry(TS * 0.96, TS * 0.96), new THREE.MeshBasicMaterial({ map: TX.mark, color: 0x3a2a1c, transparent: true, depthWrite: false, opacity: 0.28 }));
      mark.rotation.x = -Math.PI / 2; mark.position.y = 0.003; inner.add(mark);
      var prop = r() < 0.36 ? addProp(inner, r) : null;
      var crack = new THREE.Mesh(new THREE.PlaneGeometry(TS * 0.98, TS * 0.98), new THREE.MeshBasicMaterial({ map: TX.crater, color: 0x24170f, transparent: true, depthWrite: false, opacity: 0.85 }));
      crack.rotation.x = -Math.PI / 2; crack.rotation.z = r() * 6.28; crack.position.y = 0.005; crack.visible = false; inner.add(crack);
      var warn = new THREE.Mesh(new THREE.PlaneGeometry(TS, TS), new THREE.MeshBasicMaterial({ map: TX.stripe, color: 0xff2a1a, transparent: true, depthWrite: false, opacity: 0 }));
      warn.rotation.x = -Math.PI / 2; warn.position.y = 0.008; warn.visible = false; warn.renderOrder = 2; inner.add(warn);
      var hl = new THREE.Mesh(new THREE.PlaneGeometry(TS, TS), new THREE.MeshBasicMaterial({ map: TX.hl, color: 0xffffff, transparent: true, depthWrite: false, opacity: 0 }));
      hl.rotation.x = -Math.PI / 2; hl.position.y = 0.012; hl.visible = false; hl.renderOrder = 3; inner.add(hl);
      g.position.set(wx(x), 0, wz(y));
      board.add(g);
      tiles.push({ x: x, y: y, g: g, inner: inner, top: topMat, rock: rockMat, tBase: topBase, rBase: rockMat.color.clone(), prop: prop,
        crack: crack, warn: warn, hl: hl, hp: 2, st: 'idle', t: 0, vy: 0, spin: new THREE.Vector3(), delay: 0, wob: r() * 6 });
    }
  }
  function T(x, y) { return x >= 0 && y >= 0 && x < N && y < N ? tiles[y * N + x] : null; }
  W.tile = T;

  function paintTile(t) {
    var cr = t.hp === 1;
    t.top.color.copy(t.tBase).lerp(SCORCH, cr ? 0.55 : 0);
    t.rock.color.copy(t.rBase).lerp(ROCK_CR, cr ? 0.5 : 0);
    t.crack.visible = cr;
    if (t.prop) t.prop.visible = !cr;
  }
  W.setBoard = function (hp, opts) {
    opts = opts || {};
    tiles.forEach(function (t, i) {
      var h = hp ? hp[i] : 2;
      t.hp = h; paintTile(t);
      if (h > 0) {
        if (opts.rise) { t.st = 'rising'; t.t = 0; t.delay = (Math.hypot(t.x - 3, t.y - 3) * 0.08) + Math.random() * 0.12; t.g.position.y = -14; t.g.visible = true; }
        else if (t.st !== 'idle') { t.st = 'idle'; t.g.position.y = 0; t.g.visible = true; }
        t.inner.rotation.set(0, 0, 0); t.g.rotation.set(0, 0, 0);
      } else if (t.st !== 'falling') { t.st = 'gone'; t.g.visible = false; }
    });
  };
  /* a missile hit: hp goes down by one (tile breaks apart and falls when it reaches 0) */
  W.hitTile = function (x, y, hp) {
    var t = T(x, y); if (!t) return;
    t.hp = hp; paintTile(t);
    t.kick = 1;
    if (hp <= 0) W.dropTile(x, y, 0.05);
  };
  W.dropTile = function (x, y, delay) {
    var t = T(x, y); if (!t || t.st === 'falling' || t.st === 'gone') return;
    t.hp = 0; t.st = 'falling'; t.t = 0; t.delay = delay || 0; t.vy = 0;
    t.spin.set((Math.random() - 0.5) * 2.2, (Math.random() - 0.5) * 1.5, (Math.random() - 0.5) * 2.2);
    t.dropFx = false;
  };
  function updateTiles(dt) {
    tiles.forEach(function (t) {
      if (t.st === 'idle') {
        var k = t.kick || 0;
        t.inner.rotation.x = k * 0.07 * Math.sin(time * 45); t.inner.rotation.z = k * 0.05 * Math.cos(time * 38);
        t.inner.position.y = -k * 0.12;
        if (k) t.kick = Math.max(0, k - dt * 3);
      } else if (t.st === 'falling') {
        if (t.delay > 0) { t.delay -= dt; t.inner.position.x = Math.sin(time * 60 + t.wob) * 0.03; return; }
        if (!t.dropFx) { t.dropFx = true; burst(t.g.position.x, -0.1, t.g.position.z, 10); dust(t.g.position.x, -0.2, t.g.position.z, 1.4); }
        t.t += dt; t.vy -= 22 * dt;
        t.g.position.y += t.vy * dt;
        t.g.rotation.x += t.spin.x * dt; t.g.rotation.y += t.spin.y * dt; t.g.rotation.z += t.spin.z * dt;
        if (t.g.position.y < -18) { t.st = 'gone'; t.g.visible = false; }
      } else if (t.st === 'rising') {
        if (t.delay > 0) { t.delay -= dt; return; }
        t.t += dt;
        var u = B.clamp(t.t / 0.7, 0, 1), e = 1 + 2.2 * Math.pow(u - 1, 3) + 1.2 * Math.pow(u - 1, 2);
        t.g.position.y = -14 * (1 - e);
        if (u >= 1) { t.st = 'idle'; t.g.position.y = 0; }
      }
    });
  }

  /* ---------- highlights ---------- */
  var HL = { reach: [], strike: [], warn: null };
  W.setHighlights = function (h) { HL = h || { reach: [], strike: [], warn: null }; };
  var WHITE = new THREE.Color(1, 1, 1);
  function updateHighlights() {
    var reach = {}, strike = {};
    (HL.reach || []).forEach(function (p) { reach[p[0] + ',' + p[1]] = 1; });
    (HL.strike || []).forEach(function (p) { strike[p[0] + ',' + p[1]] = 1; });
    var pulse = 0.5 + 0.5 * Math.sin(time * 5), flash = Math.sin(time * 9) > 0 ? 1 : 0.35;
    tiles.forEach(function (t) {
      var k = t.x + ',' + t.y, m = t.hl.material;
      var fa = HL.faint;
      if (reach[k]) { t.hl.visible = true; m.color.set(HL.color || '#ffffff').lerp(WHITE, 0.6); m.opacity = fa ? 0.42 + 0.12 * pulse : 0.65 + 0.3 * pulse; }
      else if (strike[k]) { t.hl.visible = true; m.color.set('#ff2a2a'); m.opacity = fa ? 0.3 + 0.08 * pulse : 0.55 + 0.2 * pulse; }
      else t.hl.visible = false;
      var w = HL.warn, onRing = w && Math.min(t.x, t.y, 6 - t.x, 6 - t.y) === w.ring && t.st === 'idle';
      t.warn.visible = !!onRing;
      if (onRing) t.warn.material.opacity = w.now ? 0.35 + 0.6 * flash : 0.3 + 0.35 * pulse;
    });
  }

  /* ---------- markers: ghost, path, strike marker, my ring ---------- */
  function buildMarkers() {
    reticle = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1), new THREE.MeshBasicMaterial({ map: TX.ret, color: 0xff2020, transparent: true, depthWrite: false, depthTest: false }));
    reticle.rotation.x = -Math.PI / 2; reticle.visible = false; reticle.renderOrder = 10; scene.add(reticle);
    var dotGeo = new THREE.SphereGeometry(0.04, 8, 6);
    for (var i = 0; i < 10; i++) {
      var d = new THREE.Mesh(dotGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthTest: false }));
      d.visible = false; d.renderOrder = 9; scene.add(d); pathDots.push(d);
    }
    meMarker = new THREE.Mesh(new THREE.RingGeometry(0.4, 0.47, 32), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, opacity: 0.9 }));
    meMarker.rotation.x = -Math.PI / 2; meMarker.visible = false; meMarker.renderOrder = 4; scene.add(meMarker);
    retLabel = document.createElement('div'); retLabel.className = 'tlabel'; retLabel.textContent = 'STRIKE'; retLabel.style.display = 'none';
    tagBox.appendChild(retLabel);
  }
  var plan = null;
  W.setPlan = function (p) {
    plan = p;
    if (ghost) { scene.remove(ghost.root); ghost = null; }
    var f = p && p.me && figs[p.me];
    if (f && p.move && (p.move[0] !== f.x || p.move[1] !== f.y)) {
      ghost = makeFigure(f.seat, true);
      ghost.root.position.set(wx(p.move[0]), 0, wz(p.move[1]));
      ghost.root.rotation.y = Math.atan2(p.move[0] - f.x, p.move[1] - f.y);
      scene.add(ghost.root);
    }
    if (f) f.aim = p && p.strike ? [p.strike[0], p.strike[1]] : null;
  };
  function updateMarkers() {
    var f = plan && plan.me && figs[plan.me];
    var showPath = !!(ghost && f);
    pathDots.forEach(function (d, i) {
      d.visible = showPath;
      if (!showPath) return;
      var phase = (((i + 1) / (pathDots.length + 1)) + time * 0.5) % 1, ax = wx(f.x), az = wz(f.y), bx = wx(plan.move[0]), bz = wz(plan.move[1]);
      d.position.set(B.lerp(ax, bx, phase), 0.06, B.lerp(az, bz, phase));
      d.material.opacity = Math.sin(phase * Math.PI) * 0.95;
      d.material.color.set(B.color(f.seat).hex).lerp(WHITE, 0.5);
    });
    if (ghost) ghost.root.position.y = 0.02 + Math.abs(Math.sin(time * 3)) * 0.04;
    var s = plan && plan.strike;
    reticle.visible = !!s;
    if (s) {
      var tl = T(s[0], s[1]);
      reticle.position.set(wx(s[0]), 0.03 + (tl ? tl.inner.position.y : 0), wz(s[1]));
      reticle.rotation.z = time * 1.4; var sc = 0.92 + 0.08 * Math.sin(time * 8); reticle.scale.set(sc, sc, sc);
    }
    meMarker.visible = !!(f && f.alive && f.state === 'idle');
    if (meMarker.visible) {
      meMarker.position.set(f.root.position.x, 0.015, f.root.position.z);
      meMarker.material.color.set(B.color(f.seat).hex).lerp(WHITE, 0.3);
      var ms = 1 + 0.06 * Math.sin(time * 4); meMarker.scale.set(ms, ms, ms);
    }
  }

  /* ---------- missile launcher trucks ---------- */
  var FG = null, treadTex = null;
  function figGeo() {
    if (FG) return FG;
    FG = {
      chassis: new THREE.BoxGeometry(0.4, 0.1, 0.7), wheel: new THREE.CylinderGeometry(0.085, 0.085, 0.07, 14), hub: new THREE.CylinderGeometry(0.04, 0.04, 0.075, 8),
      cab: new THREE.BoxGeometry(0.38, 0.2, 0.2), glass: new THREE.BoxGeometry(0.32, 0.08, 0.02), bed: new THREE.BoxGeometry(0.38, 0.05, 0.44),
      turn: new THREE.CylinderGeometry(0.11, 0.13, 0.06, 12), pod: new THREE.BoxGeometry(0.3, 0.17, 0.44), tube: new THREE.CylinderGeometry(0.034, 0.034, 0.02, 10),
      arm: new THREE.BoxGeometry(0.04, 0.12, 0.08), mast: new THREE.CylinderGeometry(0.007, 0.007, 0.32, 5), flag: new THREE.PlaneGeometry(0.12, 0.075),
      light: new THREE.BoxGeometry(0.06, 0.03, 0.01), shadow: new THREE.PlaneGeometry(0.85, 0.95), stripe: new THREE.BoxGeometry(0.305, 0.03, 0.445)
    };
    return FG;
  }
  function makeFigure(seat, isGhost) {
    var G = figGeo(), c = B.color(seat), root = new THREE.Group(), pivot = new THREE.Group(), body = new THREE.Group();
    root.add(pivot); pivot.add(body);
    var opt = function (col, rough, metal) {
      var m = new THREE.MeshStandardMaterial({ color: col, roughness: rough == null ? 0.55 : rough, metalness: metal || 0 });
      if (isGhost) { m.transparent = true; m.opacity = 0.42; m.depthWrite = false; }
      return m;
    };
    var bodyM = opt(c.hex, 0.5), darkM = opt(c.dark, 0.6), steelM = opt('#3c3f3a', 0.7, 0.2), tyreM = opt('#1f1f22', 0.9), glassM = opt('#22324a', 0.15, 0.3), hubM = opt('#c9c3b5', 0.5, 0.3);
    var add = function (geo, m, x, y, z, parent) { var h = new THREE.Mesh(geo, m); h.position.set(x, y, z); (parent || body).add(h); if (!isGhost) h.castShadow = true; return h; };
    add(G.chassis, steelM, 0, 0.13, 0);
    var wheels = [];
    [-0.24, 0, 0.24].forEach(function (z) {
      [-1, 1].forEach(function (s) {
        var w = add(G.wheel, tyreM, s * 0.215, 0.085, z); w.rotation.z = Math.PI / 2;
        var hb = new THREE.Mesh(G.hub, hubM); hb.rotation.z = Math.PI / 2; hb.position.set(s * 0.216, 0.085, z); body.add(hb);
        wheels.push(w, hb);
      });
    });
    add(G.cab, bodyM, 0, 0.28, 0.24);
    var gl = add(G.glass, glassM, 0, 0.33, 0.342); gl.castShadow = false;
    [-1, 1].forEach(function (s) { var l = add(G.light, opt('#fff1c2', 0.2), s * 0.13, 0.22, 0.342); l.castShadow = false; });
    add(G.bed, darkM, 0, 0.205, -0.1);
    // launcher: turntable (yaw) -> elevation pivot (pitch) -> missile pod
    var yaw = new THREE.Group(); yaw.position.set(0, 0.23, -0.1); body.add(yaw);
    add(G.turn, steelM, 0, 0.03, 0, yaw);
    add(G.arm, steelM, -0.12, 0.1, -0.1, yaw); add(G.arm, steelM, 0.12, 0.1, -0.1, yaw);
    var elev = new THREE.Group(); elev.position.set(0, 0.14, -0.14); yaw.add(elev);
    add(G.pod, bodyM, 0, 0.04, 0.18, elev);
    add(G.stripe, darkM, 0, 0.12, 0.18, elev);
    for (var i = 0; i < 6; i++) {
      var tb = add(G.tube, opt('#15161a', 0.8), (i % 3 - 1) * 0.085, (i < 3 ? 0.08 : 0.005), 0.402, elev);
      tb.rotation.x = Math.PI / 2; tb.castShadow = false;
    }
    // antenna + flag in seat colour
    var mast = add(G.mast, steelM, -0.15, 0.53, 0.18); mast.castShadow = false;
    var flag = new THREE.Mesh(G.flag, new THREE.MeshStandardMaterial({ color: c.hex, side: THREE.DoubleSide, roughness: 0.7, transparent: !!isGhost, opacity: isGhost ? 0.42 : 1 }));
    flag.position.set(-0.15 - 0.06, 0.64, 0.18); body.add(flag);
    var sh = null;
    if (!isGhost) {
      sh = new THREE.Mesh(G.shadow, new THREE.MeshBasicMaterial({ map: TX.blob, color: 0x2a1a10, transparent: true, depthWrite: false, opacity: 0.45 }));
      sh.rotation.x = -Math.PI / 2; sh.position.y = 0.012; root.add(sh);
    }
    return { root: root, pivot: pivot, body: body, shadow: sh, seat: seat, yaw: yaw, elev: elev, wheels: wheels, flag: flag, rackYaw: 0, rackEl: -0.2 };
  }

  W.syncFigures = function (players, me, snap) {
    var seen = {};
    (players || []).forEach(function (p) {
      seen[p.id] = 1;
      var f = figs[p.id];
      if (f && f.seat !== p.seat) { removeFig(p.id); f = null; }
      if (!f) {
        f = makeFigure(p.seat); f.id = p.id; f.state = 'idle'; f.ph = Math.random() * 6; f.alive = true;
        f.x = p.x; f.y = p.y; f.root.position.set(wx(p.x), 0, wz(p.y));
        f.head = Math.atan2(3 - p.x, 3 - p.y); if (p.x === 3 && p.y === 3) f.head = 0;
        scene.add(f.root); figs[p.id] = f;
        f.tag = document.createElement('div'); f.tag.className = 'tag'; tagBox.appendChild(f.tag);
      }
      f.p = p; f.me = p.id === me;
      if (snap || f.state === 'idle' || f.state === 'gone') {
        if (p.alive) {
          if (f.state !== 'idle' || snap || f.x !== p.x || f.y !== p.y) {
            f.state = 'idle'; f.root.visible = true; f.root.position.set(wx(p.x), 0, wz(p.y));
            f.pivot.rotation.set(0, 0, 0); f.pivot.position.set(0, 0, 0); f.root.scale.set(1, 1, 1); f.cheer = false;
            if (snap) { f.head = (p.x === 3 && p.y === 3) ? 0 : Math.atan2(3 - p.x, 3 - p.y); f.aim = null; }
          }
        } else if (f.state !== 'falling') { f.state = 'gone'; f.root.visible = false; }
        f.x = p.x; f.y = p.y;
      }
      f.alive = p.alive;
      var c = B.color(p.seat), html = '<i style="background:' + c.hex + '"></i><span>' + B.esc(f.me ? 'You' : p.name) + '</span>' +
        (p.bot ? '<em class="bot" title="Bot"><svg viewBox="0 0 16 16"><rect x="2.5" y="5" width="11" height="8" rx="2.5"/><circle cx="6" cy="9" r="1.2" fill="#fff"/><circle cx="10" cy="9" r="1.2" fill="#fff"/><rect x="7.3" y="1.8" width="1.4" height="3.2"/></svg></em>' : '') +
        '<b class="chk"><svg viewBox="0 0 16 16"><path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg></b>';
      if (f.tagHtml !== html) { f.tag.innerHTML = html; f.tagHtml = html; f.tagW = 0; }
      f.tag.classList.toggle('me', !!f.me);
      f.tag.classList.toggle('planned', !!p.planned);
    });
    Object.keys(figs).forEach(function (id) { if (!seen[id]) removeFig(id); });
  };
  function removeFig(id) { var f = figs[id]; if (!f) return; scene.remove(f.root); if (f.tag) f.tag.remove(); delete figs[id]; }
  W.clearFigures = function () { Object.keys(figs).forEach(removeFig); };
  W.setTagsVisible = function (b) { tagBox.classList.toggle('hidden', !b); };

  /* drive from -> to over dur seconds; bounced = drive toward the target, clank nose-to-nose, reverse back */
  W.hop = W.drive = function (id, from, to, bounced, dur) {
    var f = figs[id]; if (!f) return;
    f.state = 'drive'; f.t = 0; f.dur = dur || 0.6; f.from = from; f.to = to; f.bounced = !!bounced; f.bonked = false;
    f.x = bounced ? from[0] : to[0]; f.y = bounced ? from[1] : to[1];
    var dx = to[0] - from[0], dy = to[1] - from[1];
    if (dx || dy) { f.head0 = f.head; f.head1 = f.head + angDiff(f.head, Math.atan2(dx, dy)); }
    else { f.head0 = f.head1 = f.head; }
  };
  function angDiff(a, b) { var d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; }
  W.aim = function (id, at) { var f = figs[id]; if (f) f.aim = at ? [at[0], at[1]] : null; };
  W.fall = function (id, delay) {
    var f = figs[id]; if (!f || f.state === 'falling') return;
    f.state = 'falling'; f.t = -(delay || 0); f.vy = 0; f.spin = (Math.random() < 0.5 ? -1 : 1) * (2 + Math.random() * 2); f.boomed = false; f.trail = 0;
    f.alive = false;
  };
  W.flinch = function (id) { var f = figs[id]; if (f) f.flinch = 1; };
  W.celebrate = function (id) { var f = figs[id]; if (f) f.cheer = true; };
  W.figAt = function (x, y) {
    for (var id in figs) { var f = figs[id]; if (f.alive && f.x === x && f.y === y && f.state !== 'falling') return id; }
    return null;
  };
  /* world position of a launcher's pod muzzle */
  var tmpV = new THREE.Vector3();
  W.muzzle = function (id) {
    var f = figs[id]; if (!f) return null;
    f.root.updateMatrixWorld(true);
    return f.elev.localToWorld(tmpV.set(0, 0.04, 0.42)).clone();
  };

  function updateFigs(dt) {
    Object.keys(figs).forEach(function (id) {
      var f = figs[id], r = f.root, spinW = 0;
      if (f.state === 'idle') {
        var tl = T(f.x, f.y);
        r.position.y = tl && tl.st === 'idle' ? tl.inner.position.y : 0;
        f.pivot.position.y = Math.sin(time * 30 + f.ph) * 0.003;        // diesel idle shudder
        f.pivot.rotation.x *= Math.max(0, 1 - dt * 6);
        if (f.cheer) { f.head += dt * 2.5; r.position.y += Math.abs(Math.sin(time * 6)) * 0.12; }
        if (f.flinch) { f.pivot.rotation.z = Math.sin(time * 50) * 0.12 * f.flinch; f.flinch = Math.max(0, f.flinch - dt * 2.5); }
        else f.pivot.rotation.z *= 0.8;
      } else if (f.state === 'drive') {
        f.t += dt;
        var u = B.clamp(f.t / f.dur, 0, 1), ax = wx(f.from[0]), az = wz(f.from[1]), bx = wx(f.to[0]), bz = wz(f.to[1]);
        var turnU = B.smooth(u / 0.25);
        f.head = B.lerp(f.head0, f.head1, turnU);
        var k, mv;
        if (f.bounced) {
          var go = B.clamp((u - 0.2) / 0.35, 0, 1), back = B.clamp((u - 0.6) / 0.4, 0, 1);
          k = B.smooth(go) * 0.42 * (1 - B.smooth(back));
          if (u >= 0.55 && !f.bonked) {
            f.bonked = true; f.kick = 1;
            sparks(r.position.x + Math.sin(f.head) * 0.35, 0.25, r.position.z + Math.cos(f.head) * 0.35);
            B.audio.sfx('clank', r.position.x / 4); B.world.shake(0.08);
          }
          f.pivot.rotation.x = u < 0.55 ? -0.06 * Math.sin(go * Math.PI) : 0.1 * Math.sin(back * Math.PI) + (f.kick || 0) * 0.12;
          mv = 1;
        } else {
          var du = B.clamp((u - 0.15) / 0.85, 0, 1);
          k = B.smooth(du);
          f.pivot.rotation.x = -0.07 * Math.sin(Math.min(du * 2, 1) * Math.PI) + 0.05 * Math.sin(Math.max(0, du * 2 - 1) * Math.PI);   // nose up, then settle
          mv = du > 0 && du < 1 ? 1 : 0;
        }
        r.position.set(B.lerp(ax, bx, k), 0, B.lerp(az, bz, k));
        spinW = mv * 14;
        if (f.kick) f.kick = Math.max(0, f.kick - dt * 3);
        if (mv && Math.random() < dt * 14) dust(r.position.x - Math.sin(f.head) * 0.3, 0.05, r.position.z - Math.cos(f.head) * 0.3, 0.45, 0.6);
        if (u >= 1) { f.state = 'idle'; r.position.y = 0; f.head = f.head1; }
      } else if (f.state === 'falling') {
        f.t += dt;
        if (f.t < 0) return;
        if (f.t < 0.35) { f.pivot.rotation.x = B.lerp(0, 0.9, B.easeIn(f.t / 0.35)); f.pivot.rotation.z = Math.sin(f.t * 50) * 0.08; return; }   // tip over the edge
        if (!f.boomed) { f.boomed = true; explode(r.position.x, r.position.y + 0.25, r.position.z, 0.8); B.audio.sfx('boom', r.position.x / 4); }
        f.vy -= 16 * dt; r.position.y += f.vy * dt;
        f.pivot.rotation.x += f.spin * dt; f.pivot.rotation.z += f.spin * 0.5 * dt;
        f.trail -= dt;
        if (f.trail <= 0) { f.trail = 0.05; smoke(r.position.x, r.position.y + 0.2, r.position.z, 0.7, 1.4, 0x3a3430, 0.6); if (Math.random() < 0.5) fire(r.position.x, r.position.y + 0.2, r.position.z, 0.5, 0.25); }
        if (r.position.y < -16) { f.state = 'gone'; r.visible = false; }
      }
      // heading + launcher aim
      r.rotation.y = f.head || 0;
      var wantYaw = 0, wantEl = -0.18 + Math.sin(time * 0.7 + f.ph) * 0.04;
      if (f.aim && f.state !== 'falling') {
        var dx = wx(f.aim[0]) - r.position.x, dz = wz(f.aim[1]) - r.position.z, dist = Math.hypot(dx, dz);
        wantYaw = dist > 0.05 ? angDiff(0, Math.atan2(dx, dz) - (f.head || 0)) : angDiff(0, Math.PI - (f.head || 0));
        wantEl = -0.55 - Math.min(dist, 3) * 0.08;
      } else if (camMode === 'menu' || !f.me) {
        wantYaw = Math.sin(time * 0.35 + f.ph) * 0.6;
      }
      f.rackYaw += angDiff(f.rackYaw, wantYaw) * Math.min(1, dt * 5);
      f.rackEl += (wantEl - f.rackEl) * Math.min(1, dt * 5);
      f.yaw.rotation.y = f.rackYaw; f.elev.rotation.x = f.rackEl;
      f.flag.rotation.y = Math.sin(time * 5 + f.ph) * 0.4 - 0.2;
      if (spinW) f.wheels.forEach(function (w, i) { if (i % 2 === 0) w.rotation.x += spinW * dt * (f.bounced && f.t / f.dur > 0.6 ? -1 : 1); });
      if (f.shadow) {
        f.shadow.visible = f.state !== 'falling' && f.state !== 'gone';
        f.shadow.position.y = -r.position.y + 0.012;
      }
    });
  }

  /* ---------- particles: fire (additive), smoke/dust (normal), debris, rings, sparks ---------- */
  var debrisGeo, debrisMats, ringPool = [], sparkPool = [];
  function buildPools() {
    debrisGeo = new THREE.IcosahedronGeometry(0.07, 0);
    debrisMats = [0xc9a878, 0x9a6446, 0x6f4430, 0xb8b0a2].map(function (c) { return new THREE.MeshLambertMaterial({ color: c, flatShading: true }); });
    for (var i = 0; i < 110; i++) {
      var m = new THREE.Mesh(debrisGeo, debrisMats[i % 4]); m.visible = false; m.castShadow = true; scene.add(m);
      debris.push({ m: m, v: new THREE.Vector3(), life: 0, rs: new THREE.Vector3() });
    }
    for (i = 0; i < 320; i++) {
      var add = i < 110;
      var s = new THREE.Sprite(new THREE.SpriteMaterial({ map: add ? TX.glow : TX.puff, color: 0xffffff, transparent: true, depthWrite: false, opacity: 0,
        blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, fog: !add }));
      s.visible = false; s.renderOrder = add ? 7 : 6; scene.add(s);
      parts.push({ s: s, add: add, life: 0, max: 1, s0: 1, s1: 1, a0: 1, v: new THREE.Vector3(), rot: 0 });
    }
    for (i = 0; i < 16; i++) {
      var rg = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.52, 40), new THREE.MeshBasicMaterial({ color: 0xffd08a, transparent: true, depthWrite: false, opacity: 0, blending: THREE.AdditiveBlending }));
      rg.rotation.x = -Math.PI / 2; rg.visible = false; rg.renderOrder = 6; scene.add(rg); ringPool.push({ m: rg, life: 0, sc: 1 });
    }
    var sg = new THREE.BoxGeometry(0.02, 0.02, 0.09);
    for (i = 0; i < 24; i++) {
      var sp = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ color: 0xffd060, blending: THREE.AdditiveBlending, transparent: true })); sp.visible = false; scene.add(sp);
      sparkPool.push({ m: sp, life: 0, v: new THREE.Vector3() });
    }
  }
  function part(add, x, y, z, s0, s1, life, color, a0, vx, vy, vz) {
    var best = null;
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i]; if (p.add !== add) continue;
      if (p.life <= 0) { best = p; break; }
      if (!best || p.life < best.life) best = p;      // recycle the oldest when full
    }
    if (!best) return null;
    best.life = best.max = life; best.s0 = s0; best.s1 = s1; best.a0 = a0; best.v.set(vx || 0, vy || 0, vz || 0);
    best.s.visible = true; best.s.position.set(x, y, z); best.s.material.color.set(color); best.s.material.rotation = Math.random() * 6.28;
    best.s.scale.set(s0, s0, s0); best.s.material.opacity = a0;
    return best;
  }
  function fire(x, y, z, size, life) { return part(true, x, y, z, size * 0.4, size, life || 0.4, Math.random() < 0.5 ? 0xffb347 : 0xff7a1f, 1, 0, 0.6, 0); }
  function smoke(x, y, z, s0, life, color, a0, rise) { return part(false, x, y, z, s0 * 0.5, s0 * 1.8, life || 1.6, color || 0x8a7f74, a0 == null ? 0.55 : a0, (Math.random() - 0.5) * 0.3, rise == null ? 0.5 : rise, (Math.random() - 0.5) * 0.3); }
  function dust(x, y, z, size, life) { return part(false, x, y, z, size * 0.5, size * 1.6, life || 0.8, 0xe2c29a, 0.6, (Math.random() - 0.5) * 0.4, 0.4, (Math.random() - 0.5) * 0.4); }
  function burst(x, y, z, n) {
    for (var i = 0, k = 0; i < debris.length && k < n; i++) {
      var d = debris[i]; if (d.life > 0) continue;
      k++; d.life = 1.4 + Math.random() * 0.6; d.m.visible = true;
      d.m.position.set(x + (Math.random() - 0.5) * 0.6, y, z + (Math.random() - 0.5) * 0.6);
      d.v.set((Math.random() - 0.5) * 4, 2.5 + Math.random() * 3.5, (Math.random() - 0.5) * 4);
      d.rs.set(Math.random() * 8, Math.random() * 8, 0);
      var sc = 0.6 + Math.random() * 1.2; d.m.scale.set(sc, sc, sc);
    }
  }
  function ring(x, y, z, sc) {
    for (var i = 0; i < ringPool.length; i++) {
      var r = ringPool[i]; if (r.life > 0) continue;
      r.life = 0.5; r.sc = sc || 1; r.m.visible = true; r.m.position.set(x, y + 0.06, z); return;
    }
  }
  function sparks(x, y, z) {
    for (var i = 0, k = 0; i < sparkPool.length && k < 10; i++) {
      var s = sparkPool[i]; if (s.life > 0) continue;
      k++; s.life = 0.35 + Math.random() * 0.2; s.m.visible = true; s.m.position.set(x, y, z);
      s.v.set((Math.random() - 0.5) * 5, 1 + Math.random() * 3, (Math.random() - 0.5) * 5);
      s.m.lookAt(x + s.v.x, y + s.v.y, z + s.v.z);
    }
  }
  /* explosion: fireball, flash, shockwave, debris, lingering smoke column */
  function explode(x, y, z, sc) {
    sc = sc || 1;
    part(true, x, y + 0.2, z, 0.6 * sc, 3.2 * sc, 0.22, 0xfff0c0, 1);
    for (var i = 0; i < 6; i++) fire(x + (Math.random() - 0.5) * 0.4 * sc, y + 0.15 + Math.random() * 0.4 * sc, z + (Math.random() - 0.5) * 0.4 * sc, (1.1 + Math.random() * 0.7) * sc, 0.4 + Math.random() * 0.25);
    for (i = 0; i < 7; i++) smoke(x + (Math.random() - 0.5) * 0.5, y + 0.3 + i * 0.15, z + (Math.random() - 0.5) * 0.5, (0.8 + Math.random() * 0.5) * sc, 2.2 + Math.random() * 1.2, i < 3 ? 0x3d3530 : 0x6e6258, 0.7, 0.45 + i * 0.12);
    ring(x, y, z, sc);
    burst(x, y + 0.1, z, Math.round(9 * sc));
    shake = Math.max(shake, 0.22 * sc);
  }
  W.explode = explode;

  /* missile: from launcher muzzle (fromId) or a world point, ballistic arc onto tile (x,y); onImpact at landing */
  var missileGeo = null;
  function missileMesh() {
    if (!missileGeo) missileGeo = { body: new THREE.CylinderGeometry(0.035, 0.035, 0.3, 8), nose: new THREE.ConeGeometry(0.035, 0.09, 8), fin: new THREE.BoxGeometry(0.13, 0.005, 0.06),
      mB: new THREE.MeshStandardMaterial({ color: 0xe8e4da, roughness: 0.5 }), mN: new THREE.MeshStandardMaterial({ color: 0xd8322a, roughness: 0.5 }), mF: new THREE.MeshStandardMaterial({ color: 0x4b4f48 }) };
    var g = new THREE.Group(), G = missileGeo;
    var b = new THREE.Mesh(G.body, G.mB); b.rotation.x = Math.PI / 2; g.add(b);
    var n = new THREE.Mesh(G.nose, G.mN); n.rotation.x = Math.PI / 2; n.position.z = 0.195; g.add(n);
    var f1 = new THREE.Mesh(G.fin, G.mF); f1.position.z = -0.12; g.add(f1);
    var f2 = new THREE.Mesh(G.fin, G.mF); f2.position.z = -0.12; f2.rotation.z = Math.PI / 2; g.add(f2);
    var glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: TX.glow, color: 0xffa040, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
    glow.scale.set(0.5, 0.5, 0.5); glow.position.z = -0.2; g.add(glow);
    return g;
  }
  W.missile = function (from, x, y, onImpact, opts) {
    opts = opts || {};
    var p0 = typeof from === 'string' ? W.muzzle(from) : from && from.clone ? from.clone() : V3(from.x, from.y, from.z);
    if (!p0) p0 = V3(wx(x), 6, wz(y) - 12);
    var p1 = V3(wx(x), (T(x, y) && T(x, y).st === 'idle' ? T(x, y).inner.position.y : 0) + 0.02, wz(y));
    var dist = Math.hypot(p1.x - p0.x, p1.z - p0.z), m = missileMesh();
    m.position.copy(p0); scene.add(m);
    var mi = { m: m, p0: p0, p1: p1, h: opts.arc != null ? opts.arc : 2.6 + dist * 0.45, t: 0, dur: opts.dur || W.MISSILE_T, cb: onImpact, trail: 0, rate: opts.rate || 0.022, whistled: false, sx: x, sy: y };
    missiles.push(mi);
    if (typeof from === 'string') {      // launch flash + backblast
      part(true, p0.x, p0.y, p0.z, 0.3, 1.2, 0.18, 0xffe0a0, 1);
      var f = figs[from];
      if (f) { for (var i = 0; i < 4; i++) dust(f.root.position.x - Math.sin(f.head + f.rackYaw) * 0.45, 0.08, f.root.position.z - Math.cos(f.head + f.rackYaw) * 0.45, 0.7, 0.9); f.flinch = 0.5; }
    }
    return mi;
  };
  function mpos(mi, u, out) {
    out.set(B.lerp(mi.p0.x, mi.p1.x, u), B.lerp(mi.p0.y, mi.p1.y, u) + mi.h * 4 * u * (1 - u), B.lerp(mi.p0.z, mi.p1.z, u));
    return out;
  }
  var mA = new THREE.Vector3(), mB2 = new THREE.Vector3();
  function updateMissiles(dt) {
    for (var i = missiles.length - 1; i >= 0; i--) {
      var mi = missiles[i]; mi.t += dt;
      var u = B.clamp(mi.t / mi.dur, 0, 1), ue = u * u * 0.35 + u * 0.65;   // accelerates into the target
      mpos(mi, ue, mA); mpos(mi, Math.min(1, ue + 0.02), mB2);
      mi.m.position.copy(mA);
      if (mB2.distanceToSquared(mA) > 1e-6) mi.m.lookAt(mB2);
      mi.trail -= dt;
      if (mi.trail <= 0) { mi.trail = mi.rate; smoke(mA.x, mA.y, mA.z, 0.32, 1.1, 0xd9d0c4, 0.5, 0.15); }
      if (!mi.whistled && u > 0.55) { mi.whistled = true; if (mi.cb && !mi.quiet) B.audio.sfx('whistle', mA.x / 4); }
      if (u >= 1) {
        scene.remove(mi.m); missiles.splice(i, 1);
        explode(mi.p1.x, mi.p1.y, mi.p1.z, mi.scale || 1);
        if (mi.cb) try { mi.cb(); } catch (e) { if (window.console) console.error(e); }
      }
    }
  }
  W.shake = function (a) { shake = Math.max(shake, a); };
  W.rumble = function (amt) { shake = Math.max(shake, amt || 0.15); };
  /* long-range barrage onto tile (x,y) from off-board */
  W.barrage = function (x, y, onImpact) {
    var a = Math.random() * 0.8 - 0.4, src = V3(Math.sin(a) * 30 - 8, 14 + Math.random() * 4, -34 - Math.random() * 6);
    var mi = W.missile(src, x, y, onImpact, { dur: W.BARRAGE_T, arc: 4, rate: 0.045 });
    mi.quiet = true; mi.scale = 0.75;
    return mi;
  };

  function updateFx(dt) {
    updateMissiles(dt);
    debris.forEach(function (d) {
      if (d.life <= 0) return;
      d.life -= dt; d.v.y -= 14 * dt;
      d.m.position.addScaledVector(d.v, dt); d.m.rotation.x += d.rs.x * dt; d.m.rotation.y += d.rs.y * dt;
      if (d.life <= 0 || d.m.position.y < -16) { d.life = 0; d.m.visible = false; }
    });
    parts.forEach(function (p) {
      if (p.life <= 0) return;
      p.life -= dt; var u = 1 - p.life / p.max;
      var s = B.lerp(p.s0, p.s1, 1 - Math.pow(1 - u, 2)); p.s.scale.set(s, s, s);
      p.s.position.addScaledVector(p.v, dt);
      p.s.material.opacity = p.a0 * (p.add ? (1 - u) * (1 - u) : Math.min(1, u * 6) * (1 - u));
      if (p.life <= 0) { p.s.visible = false; p.life = 0; }
    });
    ringPool.forEach(function (r) {
      if (r.life <= 0) return;
      r.life -= dt; var u = 1 - r.life / 0.5, s = (0.6 + u * 2.6) * r.sc; r.m.scale.set(s, s, s); r.m.material.opacity = (1 - u) * 0.9;
      if (r.life <= 0) { r.m.visible = false; r.life = 0; }
    });
    sparkPool.forEach(function (s) {
      if (s.life <= 0) return;
      s.life -= dt; s.v.y -= 9 * dt; s.m.position.addScaledVector(s.v, dt);
      if (s.life <= 0) { s.m.visible = false; s.life = 0; }
    });
  }

  /* ---------- camera ---------- */
  W.setCam = function (mode) { camMode = mode; };
  function placeCamera(dt) {
    var w = view.w, h = view.h, asp = w / h, portrait = asp < 0.9;
    var target = camMode === 'game' ? 1 : 0;
    camBlend += (target - camBlend) * Math.min(1, dt * 2.5);
    var vfov = portrait ? B.lerp(46, 52, camBlend) : 40; camera.fov = vfov;
    var elev = B.lerp(0.6, 0.74, camBlend);
    var az = B.lerp(Math.sin(time * 0.08) * 0.5 + 0.35, 0, camBlend);
    var halfW = B.lerp(portrait ? 4.35 : 4.6, portrait ? 3.85 : 4.4, camBlend), halfD = B.lerp(4.4, 4.0, camBlend);
    var tv = Math.tan(vfov * Math.PI / 360), th = tv * asp;
    var dist = Math.max(halfW / th, (halfD * Math.sin(elev) + 1.2 * Math.cos(elev)) / tv) + 2.2;
    dist *= B.lerp(portrait ? 1.08 : 1.7, portrait ? 1 : 1.32, camBlend);
    var ty = B.lerp(portrait ? -1.4 : -0.6, -0.2, camBlend), tz = B.lerp(0, portrait ? 0.35 : 0.2, camBlend);
    camera.position.set(Math.sin(az) * Math.cos(elev) * dist, ty + Math.sin(elev) * dist, tz + Math.cos(az) * Math.cos(elev) * dist);
    if (shake > 0) {
      camera.position.x += (Math.random() - 0.5) * shake; camera.position.y += (Math.random() - 0.5) * shake * 0.6;
      shake = Math.max(0, shake - dt * 1.2);
    }
    camera.lookAt(0, ty, tz);
    var off = B.lerp(portrait ? -0.06 : 0.03, portrait ? -0.005 : 0.0, camBlend) * h;
    camera.setViewOffset(w, h, portrait ? 0 : B.lerp(0, 0.06, camBlend) * w, off, w, h);
    camera.updateProjectionMatrix();
  }

  /* ---------- picking ---------- */
  var v2 = new THREE.Vector2(), hit = new THREE.Vector3();
  W.pick = function (cx, cy) {
    v2.set(cx / view.w * 2 - 1, -(cy / view.h) * 2 + 1);
    ray.setFromCamera(v2, camera);
    if (!ray.ray.intersectPlane(plane, hit)) return null;
    var x = Math.round(hit.x / P + 3), y = Math.round(hit.z / P + 3);
    if (x < 0 || y < 0 || x >= N || y >= N) return null;
    if (Math.abs(hit.x / P + 3 - x) > 0.52 || Math.abs(hit.z / P + 3 - y) > 0.52) return null;
    return [x, y];
  };
  var pv = new THREE.Vector3();
  W.screenOf = function (x, y, h) {
    pv.set(wx(x), h || 0, wz(y)).project(camera);
    return { x: (pv.x + 1) / 2 * view.w, y: (1 - pv.y) / 2 * view.h };
  };

  function updateTags() {
    var placed = [];
    Object.keys(figs).sort(function (a, b) { return figs[b].root.position.z - figs[a].root.position.z; }).forEach(function (id) {
      var f = figs[id], show = f.root.visible && f.state !== 'falling' && f.state !== 'gone';
      if (!show) { if (!f.tagHidden) { f.tag.style.display = 'none'; f.tagHidden = true; } return; }
      if (f.tagHidden) { f.tag.style.display = ''; f.tagHidden = false; }
      pv.set(f.root.position.x, f.root.position.y + 0.85, f.root.position.z).project(camera);
      var sx = (pv.x + 1) / 2 * view.w, sy = (1 - pv.y) / 2 * view.h, tw = f.tagW || (f.tagW = f.tag.offsetWidth || 70);
      for (var k = 0; k < placed.length; k++) {
        var q = placed[k];
        if (Math.abs(q.x - sx) < (q.w + tw) / 2 + 2 && Math.abs(q.y - sy) < 21) { sy = q.y - 22; k = -1; }
      }
      placed.push({ x: sx, y: sy, w: tw });
      f.tag.style.transform = 'translate(' + sx.toFixed(1) + 'px,' + sy.toFixed(1) + 'px) translate(-50%,-100%)';
      f.tag.style.zIndex = String(1000 + Math.round(pv.y * -500));
    });
    if (reticle.visible) {
      pv.set(reticle.position.x, 0, reticle.position.z + 0.5).project(camera);
      retLabel.style.display = '';
      retLabel.style.transform = 'translate(' + ((pv.x + 1) / 2 * view.w).toFixed(1) + 'px,' + ((1 - pv.y) / 2 * view.h).toFixed(1) + 'px) translate(-50%,0)';
    } else retLabel.style.display = 'none';
  }

  W.update = function (dt) {
    time += dt;
    hazes.forEach(function (c, i) {
      var u = c.userData; c.position.x = u.base.x + Math.sin(time * 0.05 * u.v + i) * 2.5;
      c.position.z = u.base.z + Math.cos(time * 0.04 * u.v + i) * 1.5;
    });
    updateTiles(dt); updateHighlights(); updateFigs(dt); updateMarkers(); updateFx(dt);
    placeCamera(dt);
  };
  W.render = function () {
    if (composer) composer.render(); else renderer.render(scene, camera);
    updateTags();
  };
  W.time = function () { return time; };
})(BF);

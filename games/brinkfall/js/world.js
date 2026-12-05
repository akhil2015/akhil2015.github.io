/* Brinkfall: Three.js scene. Sky, cloud sea, floating stone tiles with grass tops, player figures,
   highlights, strike bolts, debris. Purely a view: game.js tells it what to show. */
(function (B) {
  'use strict';
  var W = B.world = {};
  if (!window.THREE) return;
  var N = 7, P = 1.0, TS = 0.9;            // grid size, tile pitch, tile size
  var renderer, scene, camera, composer = null, bloom = null;
  var sun, hemi, time = 0, ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  var tiles = [], figs = {}, clouds = [], islets = [], fx = [], debris = [], puffs = [];
  var camMode = 'menu', camBlend = 0, shake = 0, view = { w: 1, h: 1 };
  var ghost = null, pathDots = [], reticle = null, meMarker = null;
  var tagBox = null;
  W.tiles = tiles; W.figs = figs;

  function wx(x) { return (x - 3) * P; }
  function wz(y) { return (y - 3) * P; }
  W.wx = wx; W.wz = wz;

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
  var TX = {};
  function buildTextures() {
    TX.glow = alphaTex(64, 64, function (x, y) { return stops(Math.hypot(x - 32, y - 32) / 32, [[0, 1], [0.25, 0.55], [0.6, 0.12], [1, 0]]); });
    TX.blob = alphaTex(64, 64, function (x, y) { return stops(Math.hypot(x - 32, y - 32) / 32, [[0, 0.55], [0.5, 0.35], [1, 0]]); });
    var r = B.rng(77), puffsA = [];
    for (var i = 0; i < 22; i++) {
      var px = 40 + r() * 176, py = 70 - Math.sin((px - 40) / 176 * Math.PI) * (18 + r() * 22) + r() * 10;
      puffsA.push([px, py, 18 + r() * 26]);
    }
    TX.cloud = alphaTex(256, 128, function (px, py) {
      var a = 0;
      for (var k = 0; k < puffsA.length; k++) {
        var p = puffsA[k], dd = Math.hypot(px - p[0], py - p[1]) / p[2];
        if (dd < 1) { var s = stops(dd, [[0, 0.6], [0.6, 0.28], [1, 0]]); a = s + a * (1 - s); }
      }
      if (py > 70) a *= 1 - Math.min(1, (py - 70) / 58);
      return a;
    });
    // rounded square: soft fill + bright border (tile highlights)
    function rsd(x, y, half, rad) { var qx = Math.abs(x) - half + rad, qy = Math.abs(y) - half + rad; return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - rad; }
    TX.hl = alphaTex(128, 128, function (x, y) {
      var d = rsd(x - 64, y - 64, 58, 18);
      if (d > 2) return 0;
      var edge = 1 - B.clamp(Math.abs(d + 4) / 4.5, 0, 1);
      return Math.max(edge, d < 0 ? 0.32 + 0.12 * B.clamp(-d / 40, 0, 1) : 0) * B.clamp(2 - d, 0, 1);
    });
    TX.fill = alphaTex(128, 128, function (x, y) { var d = rsd(x - 64, y - 64, 60, 16); return d > 1 ? 0 : B.clamp(1 - d, 0, 1); });
    // diagonal hazard stripes (collapse warning)
    TX.stripe = alphaTex(128, 128, function (x, y) {
      var d = rsd(x - 64, y - 64, 60, 16); if (d > 1) return 0;
      var s = ((x + y) % 32) / 32; return (s < 0.5 ? 0.85 : 0.25) * B.clamp(1 - d, 0, 1);
    });
    // reticle ring with four ticks
    TX.ret = alphaTex(128, 128, function (x, y) {
      var dx = x - 64, dy = y - 64, rr = Math.hypot(dx, dy), a = 0;
      a = Math.max(a, 1 - B.clamp(Math.abs(rr - 46) / 5, 0, 1));
      a = Math.max(a, 0.9 * (1 - B.clamp(Math.abs(rr - 30) / 2.4, 0, 1)) * (Math.abs(Math.atan2(dy, dx)) % (Math.PI / 2) < 0.9 ? 1 : 0));
      if ((Math.abs(dx) < 3.2 && rr > 50 && rr < 63) || (Math.abs(dy) < 3.2 && rr > 50 && rr < 63)) a = 1;
      a = Math.max(a, 1 - B.clamp((rr - 7) / 2, 0, 1));
      return a;
    });
    // crack pattern
    var cr = B.rng(1234), segs = [];
    function branch(x, y, ang, len, w, depth) {
      for (var s = 0; s < len; s++) {
        var nx = x + Math.cos(ang) * 9, ny = y + Math.sin(ang) * 9;
        segs.push([x, y, nx, ny, w]);
        x = nx; y = ny; ang += (cr() - 0.5) * 0.9;
        if (depth < 2 && cr() < 0.25) branch(x, y, ang + (cr() < 0.5 ? 1 : -1) * (0.6 + cr() * 0.6), 3 + (cr() * 3 | 0), w * 0.65, depth + 1);
      }
    }
    for (var b = 0; b < 4; b++) branch(64 + (cr() - 0.5) * 10, 64 + (cr() - 0.5) * 10, b * Math.PI / 2 + cr() * 0.8, 6 + (cr() * 3 | 0), 3.4, 0);
    TX.crack = alphaTex(128, 128, function (x, y) {
      var a = 0;
      for (var k = 0; k < segs.length; k++) {
        var s = segs[k], vx = s[2] - s[0], vy = s[3] - s[1], l2 = vx * vx + vy * vy;
        var t = B.clamp(((x - s[0]) * vx + (y - s[1]) * vy) / l2, 0, 1);
        var d = Math.hypot(x - s[0] - vx * t, y - s[1] - vy * t);
        a = Math.max(a, B.clamp((s[4] - d) / 1.4 + 0.5, 0, 1));
      }
      return a * (x > 4 && y > 4 && x < 124 && y < 124 ? 1 : 0);
    });
  }

  /* ---------- sky ---------- */
  var SKY_VS = 'varying vec3 vDir;void main(){vDir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}';
  var SKY_FS = [
    'uniform vec3 cTop,cMid,cHor,cLow,cSun,sunDir;varying vec3 vDir;',
    'float hh(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}',
    'void main(){vec3 d=normalize(vDir);float y=d.y;vec3 col;',
    'if(y>=0.0){col=mix(cHor,cMid,smoothstep(0.0,0.22,y));col=mix(col,cTop,smoothstep(0.18,0.85,y));}',
    'else col=mix(cHor,cLow,smoothstep(0.0,0.25,-y));',
    'float sd=max(dot(d,sunDir),0.0);',
    'col+=cSun*(pow(sd,5.0)*0.22+pow(sd,60.0)*0.35);',
    'col+=vec3(1.0,0.98,0.9)*smoothstep(0.9982,0.999,sd)*0.8;',
    'col+=(hh(gl_FragCoord.xy)-0.5)/255.0;gl_FragColor=vec4(col,1.0);}'
  ].join('\n');

  W.init = function () {
    buildTextures();
    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setClearColor(0x9fd6ff);
    B.$('stage').appendChild(renderer.domElement);
    scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0xd6ecff, 38, 120);
    camera = new THREE.PerspectiveCamera(42, 1, 0.1, 600);
    W.renderer = renderer; W.scene = scene; W.camera = camera;
    tagBox = B.$('tags');

    var sunDir = new THREE.Vector3(-0.5, 0.42, -0.75).normalize();
    var sky = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 16), new THREE.ShaderMaterial({
      vertexShader: SKY_VS, fragmentShader: SKY_FS, side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { cTop: { value: new THREE.Color('#2f7fe0') }, cMid: { value: new THREE.Color('#6db6f2') }, cHor: { value: new THREE.Color('#f4f1e6') },
        cLow: { value: new THREE.Color('#bfe0fa') }, cSun: { value: new THREE.Color('#ffcf8a') }, sunDir: { value: sunDir } }
    }));
    sky.renderOrder = -10; scene.add(sky);

    hemi = new THREE.HemisphereLight(0xe4f3ff, 0xc9a07a, 0.72); scene.add(hemi);
    scene.add(new THREE.AmbientLight(0xffffff, 0.12));
    sun = new THREE.DirectionalLight(0xfff0d6, 0.95);
    sun.position.set(-5, 11, 6); sun.target.position.set(0, -1, 0);
    sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
    var sc = sun.shadow.camera; sc.left = -7; sc.right = 7; sc.top = 7; sc.bottom = -7; sc.near = 1; sc.far = 30;
    sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.02;
    scene.add(sun); scene.add(sun.target);
    var fill = new THREE.DirectionalLight(0xbfe0ff, 0.25); fill.position.set(6, 4, -4); scene.add(fill);

    buildClouds(); buildIslets(); buildBoard(); buildMarkers(); buildPools();

    if (THREE.EffectComposer && THREE.UnrealBloomPass) {
      try {
        composer = new THREE.EffectComposer(renderer);
        composer.addPass(new THREE.RenderPass(scene, camera));
        bloom = new THREE.UnrealBloomPass(new THREE.Vector2(256, 256), 0.22, 0.4, 0.97);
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
    if (composer) { composer.setPixelRatio ? composer.setPixelRatio(pr) : 0; composer.setSize(w, h); }
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };

  /* ---------- clouds + distant islets ---------- */
  function buildClouds() {
    var r = B.rng(9);
    for (var i = 0; i < 46; i++) {
      var m = new THREE.SpriteMaterial({ map: TX.cloud, color: 0xffffff, transparent: true, depthWrite: false, fog: true, opacity: 0.95 });
      var s = new THREE.Sprite(m), low = i < 34;
      var ang = r() * Math.PI * 2, rad = low ? 3 + r() * 34 : 22 + r() * 30;
      s.position.set(Math.cos(ang) * rad, low ? -8 - r() * 8 : -3 + r() * 8, Math.sin(ang) * rad - (low ? 0 : 18));
      var sz = low ? 10 + r() * 12 : 8 + r() * 10;
      s.scale.set(sz, sz * 0.5, 1);
      m.color.setRGB(1, low ? 0.985 : 1, low ? 0.97 : 1).multiplyScalar(low ? 0.985 : 1);
      s.userData = { v: 0.15 + r() * 0.35, base: s.position.clone() };
      s.renderOrder = low ? -2 : -1;
      scene.add(s); clouds.push(s);
    }
  }
  function rockGeo(rad, h, sides, seed) {
    var g = new THREE.ConeGeometry(rad, h, sides, 2), p = g.attributes.position, r = B.rng(seed);
    var map = {};
    for (var i = 0; i < p.count; i++) {
      var k = p.getX(i).toFixed(3) + ',' + p.getY(i).toFixed(3) + ',' + p.getZ(i).toFixed(3);
      if (!map[k]) map[k] = [(r() - 0.5) * rad * 0.35, (r() - 0.5) * h * 0.12, (r() - 0.5) * rad * 0.35];
      var j = map[k];
      if (p.getY(i) < h / 2 - 0.001) { p.setX(i, p.getX(i) + j[0]); p.setY(i, p.getY(i) + j[1]); p.setZ(i, p.getZ(i) + j[2]); }
    }
    g.rotateX(Math.PI); g.computeVertexNormals();
    return g;
  }
  function buildIslets() {
    var r = B.rng(31), spots = [[-17, -3, -22], [16, -1, -26], [-26, 2, -40], [22, 4, -46], [-6, 6, -54], [28, -5, -12], [-28, -6, -14]];
    spots.forEach(function (s, i) {
      var g = new THREE.Group(), rad = 1.2 + r() * 1.6;
      var rock = new THREE.Mesh(rockGeo(rad, rad * 2.2, 7, 50 + i), new THREE.MeshLambertMaterial({ color: 0xa08a78, flatShading: true }));
      rock.position.y = -rad * 1.1 - 0.15;
      var top = new THREE.Mesh(new THREE.CylinderGeometry(rad * 1.02, rad * 0.96, 0.3, 7), new THREE.MeshLambertMaterial({ color: 0x86d35e, flatShading: true }));
      g.add(rock); g.add(top);
      if (r() < 0.8) {
        var tree = new THREE.Mesh(new THREE.ConeGeometry(rad * 0.35, rad * 1.1, 6), new THREE.MeshLambertMaterial({ color: 0x4fae5a, flatShading: true }));
        tree.position.set(rad * 0.2, rad * 0.55 + 0.15, 0); g.add(tree);
      }
      g.position.set(s[0] * 1.6, s[1] - 1, s[2] * 1.5); g.userData = { y: s[1] - 1, ph: r() * 6 };
      scene.add(g); islets.push(g);
    });
  }

  /* ---------- board ---------- */
  var GRASS = new THREE.Color('#6cc444'), GRASS_CR = new THREE.Color('#c8c45e'), STONE = new THREE.Color('#b9a48e'), STONE_CR = new THREE.Color('#9b8775');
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
  function buildBoard() {
    var board = new THREE.Group(); scene.add(board); W.boardGroup = board;
    var r = B.rng(5);
    var tuftGeo = new THREE.ConeGeometry(0.035, 0.13, 4), flowerGeo = new THREE.IcosahedronGeometry(0.035, 0);
    var tuftMat = new THREE.MeshLambertMaterial({ color: 0x5fb243, flatShading: true });
    var flowerMats = [0xffffff, 0xffe066, 0xff9ec7].map(function (c) { return new THREE.MeshLambertMaterial({ color: c }); });
    var shadowCast = function (m) { m.castShadow = true; m.receiveShadow = true; return m; };
    for (var y = 0; y < N; y++) for (var x = 0; x < N; x++) {
      var g = new THREE.Group(), inner = new THREE.Group(); g.add(inner);
      var seed = 100 + y * 7 + x, tint = (r() - 0.5) * 0.06;
      var grassMat = new THREE.MeshLambertMaterial({ color: GRASS.clone().offsetHSL(tint * 0.5, 0, tint), flatShading: true });
      var stoneMat = new THREE.MeshLambertMaterial({ color: STONE.clone().offsetHSL(0, 0, tint), flatShading: true });
      var cap = shadowCast(new THREE.Mesh(jitterBox(TS, 0.14, TS, 0.035, seed), grassMat)); cap.position.y = -0.07;
      var block = shadowCast(new THREE.Mesh(jitterBox(TS * 0.94, 0.42, TS * 0.94, 0.06, seed + 500), stoneMat)); block.position.y = -0.34;
      var ringD = Math.min(x, y, 6 - x, 6 - y), depth = 0.5 + ringD * 0.35 + r() * 0.5;
      var rock = shadowCast(new THREE.Mesh(rockGeo(TS * 0.46, depth, 5, seed + 900), stoneMat)); rock.position.y = -0.55 - depth / 2; rock.rotation.y = r() * 6;
      inner.add(cap); inner.add(block); inner.add(rock);
      var nT = (r() * 4) | 0;
      for (var k = 0; k < nT; k++) {
        var tf = new THREE.Mesh(tuftGeo, tuftMat); tf.position.set((r() - 0.5) * 0.7, 0.06, (r() - 0.5) * 0.7); tf.rotation.z = (r() - 0.5) * 0.5; inner.add(tf);
      }
      if (r() < 0.3) { var fl = new THREE.Mesh(flowerGeo, flowerMats[(r() * 3) | 0]); fl.position.set((r() - 0.5) * 0.7, 0.03, (r() - 0.5) * 0.7); inner.add(fl); }
      var crack = new THREE.Mesh(new THREE.PlaneGeometry(TS * 0.98, TS * 0.98), new THREE.MeshBasicMaterial({ map: TX.crack, color: 0x4a3a2a, transparent: true, depthWrite: false, opacity: 0.85 }));
      crack.rotation.x = -Math.PI / 2; crack.rotation.z = ((r() * 4) | 0) * Math.PI / 2; crack.position.y = 0.004; crack.visible = false; inner.add(crack);
      var warn = new THREE.Mesh(new THREE.PlaneGeometry(TS, TS), new THREE.MeshBasicMaterial({ map: TX.stripe, color: 0xff8a2a, transparent: true, depthWrite: false, opacity: 0 }));
      warn.rotation.x = -Math.PI / 2; warn.position.y = 0.007; warn.visible = false; warn.renderOrder = 2; inner.add(warn);
      var hl = new THREE.Mesh(new THREE.PlaneGeometry(TS, TS), new THREE.MeshBasicMaterial({ map: TX.hl, color: 0xffffff, transparent: true, depthWrite: false, opacity: 0 }));
      hl.rotation.x = -Math.PI / 2; hl.position.y = 0.01; hl.visible = false; hl.renderOrder = 3; inner.add(hl);
      g.position.set(wx(x), 0, wz(y));
      board.add(g);
      tiles.push({ x: x, y: y, g: g, inner: inner, grass: grassMat, stone: stoneMat, gBase: grassMat.color.clone(), sBase: stoneMat.color.clone(),
        crack: crack, warn: warn, hl: hl, hp: 2, st: 'idle', t: 0, vy: 0, spin: new THREE.Vector3(), delay: 0, wob: r() * 6, hlKind: null, hlCol: new THREE.Color() });
    }
  }
  function T(x, y) { return x >= 0 && y >= 0 && x < N && y < N ? tiles[y * N + x] : null; }
  W.tile = T;

  function paintTile(t) {
    var cr = t.hp === 1;
    t.grass.color.copy(t.gBase).lerp(GRASS_CR, cr ? 0.75 : 0);
    t.stone.color.copy(t.sBase).lerp(STONE_CR, cr ? 0.6 : 0);
    t.crack.visible = cr;
  }
  /* show the board as `hp` instantly (opts.rise: tiles fly up from the clouds, e.g. new round) */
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
  /* animate a strike: hp goes down by one (tile falls when it reaches 0) */
  W.hitTile = function (x, y, hp) {
    var t = T(x, y); if (!t) return;
    t.hp = hp; paintTile(t);
    t.st = hp > 0 ? 'idle' : t.st; t.kick = 1;
    burst(wx(x), 0.05, wz(y), hp > 0 ? 8 : 4, t);
    if (hp <= 0) W.dropTile(x, y, 0.08);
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
        var wob = t.hp === 1 ? Math.sin(time * 5 + t.wob) * 0.018 : 0, k = t.kick || 0;
        t.inner.rotation.x = wob + k * 0.06 * Math.sin(time * 40); t.inner.rotation.z = (t.hp === 1 ? Math.cos(time * 4.3 + t.wob) * 0.018 : 0);
        t.inner.position.y = -k * 0.1 + (t.hp === 1 ? Math.sin(time * 3 + t.wob) * 0.008 : 0);
        if (k) t.kick = Math.max(0, k - dt * 3.5);
      } else if (t.st === 'falling') {
        if (t.delay > 0) { t.delay -= dt; t.inner.position.x = Math.sin(time * 60 + t.wob) * 0.03; return; }
        if (!t.dropFx) { t.dropFx = true; burst(t.g.position.x, -0.1, t.g.position.z, 10, t); puff(t.g.position.x, -0.3, t.g.position.z, 1.2, 0.8); }
        t.t += dt; t.vy -= 22 * dt;
        t.g.position.y += t.vy * dt;
        t.g.rotation.x += t.spin.x * dt; t.g.rotation.y += t.spin.y * dt; t.g.rotation.z += t.spin.z * dt;
        if (t.g.position.y < -16) { t.st = 'gone'; t.g.visible = false; }
      } else if (t.st === 'rising') {
        if (t.delay > 0) { t.delay -= dt; return; }
        t.t += dt;
        var u = B.clamp(t.t / 0.7, 0, 1), e = 1 + 2.2 * Math.pow(u - 1, 3) + 1.2 * Math.pow(u - 1, 2);   // ease-out-back
        t.g.position.y = -14 * (1 - e);
        if (u >= 1) { t.st = 'idle'; t.g.position.y = 0; }
      }
    });
  }

  /* ---------- highlights: hl = {reach:[[x,y]], strike:[[x,y]], target:[x,y], color, warn:{ring, now}} ---------- */
  var HL = { reach: [], strike: [], warn: null };
  W.setHighlights = function (h) { HL = h || { reach: [], strike: [], warn: null }; };
  function updateHighlights() {
    var reach = {}, strike = {};
    (HL.reach || []).forEach(function (p) { reach[p[0] + ',' + p[1]] = 1; });
    (HL.strike || []).forEach(function (p) { strike[p[0] + ',' + p[1]] = 1; });
    var pulse = 0.5 + 0.5 * Math.sin(time * 5);
    tiles.forEach(function (t) {
      var k = t.x + ',' + t.y, m = t.hl.material;
      if (reach[k]) { t.hl.visible = true; m.color.set(HL.color || '#ffffff').lerp(new THREE.Color(1, 1, 1), 0.55); m.opacity = 0.6 + 0.35 * pulse; }
      else if (strike[k]) { t.hl.visible = true; m.color.set('#ff2448'); m.opacity = 0.62 + 0.18 * pulse; }
      else t.hl.visible = false;
      var w = HL.warn, onRing = w && Math.min(t.x, t.y, 6 - t.x, 6 - t.y) === w.ring && t.st === 'idle';
      t.warn.visible = !!onRing;
      if (onRing) { t.warn.material.opacity = (w.now ? 0.55 : 0.3) + (w.now ? 0.35 : 0.2) * pulse; t.warn.material.color.set(w.now ? '#ff5a1f' : '#ffa22a'); }
    });
  }

  /* ---------- markers: ghost, path, reticle, my ring ---------- */
  function buildMarkers() {
    reticle = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 1.05), new THREE.MeshBasicMaterial({ map: TX.ret, color: 0xff2d2d, transparent: true, depthWrite: false, depthTest: false }));
    reticle.rotation.x = -Math.PI / 2; reticle.visible = false; reticle.renderOrder = 10; scene.add(reticle);
    var dotGeo = new THREE.SphereGeometry(0.045, 8, 6);
    for (var i = 0; i < 12; i++) {
      var d = new THREE.Mesh(dotGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthTest: false }));
      d.visible = false; d.renderOrder = 9; scene.add(d); pathDots.push(d);
    }
    meMarker = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.42, 32), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, opacity: 0.9 }));
    meMarker.rotation.x = -Math.PI / 2; meMarker.visible = false; meMarker.renderOrder = 4; scene.add(meMarker);
  }
  /* plan preview: {me:id, move:[x,y]|null, strike:[x,y]|null} */
  var plan = null;
  W.setPlan = function (p) {
    plan = p;
    if (ghost) { scene.remove(ghost.root); ghost = null; }
    if (p && p.me && figs[p.me] && p.move) {
      var f = figs[p.me];
      if (p.move[0] !== f.x || p.move[1] !== f.y) {
        ghost = makeFigure(f.seat, true);
        ghost.root.position.set(wx(p.move[0]), 0, wz(p.move[1]));
        scene.add(ghost.root);
      }
    }
  };
  function updateMarkers(dt) {
    var f = plan && plan.me && figs[plan.me];
    // path dots: arc from my tile to the move target
    var showPath = !!(ghost && f);
    pathDots.forEach(function (d, i) {
      d.visible = showPath;
      if (!showPath) return;
      var u = (i + 1) / (pathDots.length + 1), ax = wx(f.x), az = wz(f.y), bx = wx(plan.move[0]), bz = wz(plan.move[1]);
      var phase = ((u + time * 0.6) % 1);
      d.position.set(B.lerp(ax, bx, phase), 0.12 + Math.sin(phase * Math.PI) * 0.9, B.lerp(az, bz, phase));
      d.material.opacity = Math.sin(phase * Math.PI) * 0.95;
      d.material.color.set(B.color(f.seat).hex).lerp(new THREE.Color(1, 1, 1), 0.45);
    });
    if (ghost) {
      ghost.root.position.y = 0.04 + Math.abs(Math.sin(time * 3)) * 0.08;
      ghost.root.rotation.y = Math.sin(time * 1.4) * 0.25;
    }
    var s = plan && plan.strike;
    reticle.visible = !!s;
    if (s) {
      reticle.position.set(wx(s[0]), 0.03 + (T(s[0], s[1]) ? T(s[0], s[1]).inner.position.y : 0), wz(s[1]));
      reticle.rotation.z = time * 1.2; var sc = 0.92 + 0.08 * Math.sin(time * 7); reticle.scale.set(sc, sc, sc);
    }
    meMarker.visible = !!(f && f.alive && f.state === 'idle');
    if (meMarker.visible) {
      meMarker.position.set(f.root.position.x, 0.015, f.root.position.z);
      meMarker.material.color.set(B.color(f.seat).hex).lerp(new THREE.Color(1, 1, 1), 0.3);
      var ms = 1 + 0.06 * Math.sin(time * 4); meMarker.scale.set(ms, ms, ms);
    }
  }

  /* ---------- figures ---------- */
  var FIG_GEO = null;
  function figGeo() {
    if (FIG_GEO) return FIG_GEO;
    FIG_GEO = {
      body: new THREE.SphereGeometry(0.27, 24, 18), eye: new THREE.SphereGeometry(0.072, 14, 10), pupil: new THREE.SphereGeometry(0.04, 10, 8),
      foot: new THREE.SphereGeometry(0.085, 12, 8), ball: new THREE.SphereGeometry(0.06, 12, 8), stem: new THREE.CylinderGeometry(0.014, 0.014, 0.16, 6),
      ear: new THREE.SphereGeometry(0.07, 12, 8), spike: new THREE.ConeGeometry(0.05, 0.12, 6), horn: new THREE.ConeGeometry(0.06, 0.2, 8),
      leaf: new THREE.SphereGeometry(0.09, 12, 8), cheek: new THREE.CircleGeometry(0.035, 12), shadow: new THREE.PlaneGeometry(0.7, 0.7)
    };
    return FIG_GEO;
  }
  function makeFigure(seat, isGhost) {
    var G = figGeo(), c = B.color(seat), root = new THREE.Group(), pivot = new THREE.Group(), body = new THREE.Group();
    root.add(pivot); pivot.add(body);
    var opt = function (col, rough) {
      var m = new THREE.MeshStandardMaterial({ color: col, roughness: rough == null ? 0.5 : rough, metalness: 0 });
      if (isGhost) { m.transparent = true; m.opacity = 0.45; m.depthWrite = false; }
      return m;
    };
    var bodyM = opt(c.hex, 0.45), darkM = opt(c.dark, 0.6), whiteM = opt('#ffffff', 0.3), blackM = opt('#1d1b2a', 0.25);
    var bm = new THREE.Mesh(G.body, bodyM); bm.scale.set(1, 1.1, 0.95); bm.position.y = 0.33; body.add(bm);
    [-1, 1].forEach(function (s) {
      var e = new THREE.Mesh(G.eye, whiteM); e.position.set(s * 0.095, 0.4, 0.2); e.scale.set(1, 1.15, 0.7); body.add(e);
      var pu = new THREE.Mesh(G.pupil, blackM); pu.position.set(s * 0.09, 0.395, 0.248); body.add(pu);
      var ft = new THREE.Mesh(G.foot, darkM); ft.position.set(s * 0.11, 0.05, 0.03); ft.scale.set(1, 0.6, 1.35); body.add(ft);
      if (!isGhost) { var ch = new THREE.Mesh(G.cheek, new THREE.MeshBasicMaterial({ color: 0xff8fa3, transparent: true, opacity: 0.6 })); ch.position.set(s * 0.17, 0.33, 0.215); ch.rotation.y = s * 0.55; body.add(ch); }
    });
    // seat-specific head piece so colours are not the only identity cue
    var add = function (geo, m, x, y, z, rx, rz, sx, sy, sz) { var h = new THREE.Mesh(geo, m); h.position.set(x, y, z); h.rotation.set(rx || 0, 0, rz || 0); if (sx) h.scale.set(sx, sy, sz); body.add(h); return h; };
    switch (seat % 6) {
      case 0: add(G.stem, darkM, 0, 0.7, 0); add(G.ball, bodyM, 0, 0.8, 0); break;
      case 1: add(G.ear, bodyM, -0.15, 0.6, 0, 0, 0.3, 1, 1.2, 0.8); add(G.ear, bodyM, 0.15, 0.6, 0, 0, -0.3, 1, 1.2, 0.8); break;
      case 2: add(G.spike, darkM, -0.09, 0.64, 0, 0, 0.35); add(G.spike, darkM, 0, 0.67, 0); add(G.spike, darkM, 0.09, 0.64, 0, 0, -0.35); break;
      case 3: add(G.stem, darkM, 0, 0.68, 0); add(G.leaf, opt('#59c26a', 0.6), 0.07, 0.77, 0, 0, -0.7, 1.3, 0.45, 0.8); break;
      case 4: add(G.horn, darkM, 0, 0.68, 0.03, 0.25, 0); break;
      case 5: add(G.ear, bodyM, -0.08, 0.66, 0, 0, 0.18, 0.6, 2.0, 0.6); add(G.ear, bodyM, 0.08, 0.66, 0, 0, -0.18, 0.6, 2.0, 0.6); break;
    }
    body.traverse(function (o) { if (o.isMesh && !isGhost) o.castShadow = true; });
    var sh = null;
    if (!isGhost) {
      sh = new THREE.Mesh(G.shadow, new THREE.MeshBasicMaterial({ map: TX.blob, color: 0x2a2440, transparent: true, depthWrite: false, opacity: 0.5 }));
      sh.rotation.x = -Math.PI / 2; sh.position.y = 0.012; root.add(sh);
    }
    return { root: root, pivot: pivot, body: body, shadow: sh, seat: seat };
  }

  /* players: state.players; me: my id. Creates/updates figures and snaps them to their tiles. */
  W.syncFigures = function (players, me, snap) {
    var seen = {};
    (players || []).forEach(function (p) {
      seen[p.id] = 1;
      var f = figs[p.id];
      if (f && f.seat !== p.seat) { removeFig(p.id); f = null; }
      if (!f) {
        f = makeFigure(p.seat); f.id = p.id; f.state = 'idle'; f.ph = Math.random() * 6; f.alive = true;
        f.x = p.x; f.y = p.y; f.root.position.set(wx(p.x), 0, wz(p.y));
        scene.add(f.root); figs[p.id] = f;
        f.tag = document.createElement('div'); f.tag.className = 'tag'; tagBox.appendChild(f.tag);
      }
      f.p = p; f.me = p.id === me;
      if (snap || f.state === 'idle' || f.state === 'gone') {
        if (p.alive) {
          if (f.state !== 'idle' || snap || f.x !== p.x || f.y !== p.y) {
            f.state = 'idle'; f.root.visible = true; f.root.position.set(wx(p.x), 0, wz(p.y));
            f.pivot.rotation.set(0, 0, 0); f.pivot.position.set(0, 0, 0); f.root.scale.set(1, 1, 1); f.cheer = false; f.face = null;
          }
        } else if (f.state !== 'falling') { f.state = 'gone'; f.root.visible = false; }
        f.x = p.x; f.y = p.y;
      }
      f.alive = p.alive;
      var c = B.color(p.seat), html = '<i style="background:' + c.hex + '"></i><span>' + B.esc(p.me || f.me ? 'You' : p.name) + '</span>' +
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

  /* move animation: hop from -> to over dur seconds; bounced = bump toward the target and come back */
  W.hop = function (id, from, to, bounced, dur) {
    var f = figs[id]; if (!f) return;
    f.state = 'hop'; f.t = 0; f.dur = dur || 0.6; f.from = from; f.to = to; f.bounced = !!bounced; f.bonked = false;
    f.x = bounced ? from[0] : to[0]; f.y = bounced ? from[1] : to[1];
    var dx = to[0] - from[0], dy = to[1] - from[1];
    if (dx || dy) f.face = Math.atan2(dx, dy);
  };
  W.fall = function (id, delay) {
    var f = figs[id]; if (!f || f.state === 'falling') return;
    f.state = 'falling'; f.t = -(delay || 0); f.vy = 2.6; f.spin = (Math.random() < 0.5 ? -1 : 1) * (3 + Math.random() * 2); f.puffed = false;
    f.alive = false;
  };
  W.flinch = function (id) { var f = figs[id]; if (f) f.flinch = 1; };
  W.celebrate = function (id) { var f = figs[id]; if (f) f.cheer = true; };
  W.figAt = function (x, y) {
    for (var id in figs) { var f = figs[id]; if (f.alive && f.x === x && f.y === y && f.state !== 'falling') return id; }
    return null;
  };

  function updateFigs(dt) {
    Object.keys(figs).forEach(function (id) {
      var f = figs[id], r = f.root;
      if (f.state === 'idle') {
        var br = Math.sin(time * 3.2 + f.ph);
        f.pivot.scale.set(1 + br * 0.025, 1 - br * 0.03, 1 + br * 0.025);
        var tl = T(f.x, f.y);
        r.position.y = tl && tl.st === 'idle' ? tl.inner.position.y : 0;
        if (f.cheer) { var j = Math.abs(Math.sin(time * 6 + f.ph)); r.position.y += j * 0.45; f.pivot.rotation.y = time * 4; }
        var want = f.face != null ? f.face : 0;
        f.pivot.rotation.y += (want - f.pivot.rotation.y) * Math.min(1, dt * 6);
        if (f.flinch) { f.pivot.rotation.z = Math.sin(time * 50) * 0.15 * f.flinch; f.flinch = Math.max(0, f.flinch - dt * 2.5); }
        if (!f.cheer && f.face != null) f.face *= Math.max(0, 1 - dt * 1.5);
      } else if (f.state === 'hop') {
        f.t += dt;
        var u = B.clamp(f.t / f.dur, 0, 1), ax = wx(f.from[0]), az = wz(f.from[1]), bx = wx(f.to[0]), bz = wz(f.to[1]);
        f.pivot.rotation.y = f.face || 0;
        if (f.bounced) {
          var k = u < 0.5 ? B.smooth(u / 0.5) * 0.5 : 0.5 * (1 - B.easeOut((u - 0.5) / 0.5));
          r.position.set(B.lerp(ax, bx, k), Math.sin(Math.min(u / 0.5, 1) * Math.PI) * 0.5 + (u > 0.5 ? Math.sin((u - 0.5) / 0.5 * Math.PI) * 0.25 : 0), B.lerp(az, bz, k));
          if (u >= 0.5 && !f.bonked) {
            f.bonked = true; f.squash = 1;
            puff(r.position.x, 0.5, r.position.z, 0.5, 0.35); stars(r.position.x, 0.8, r.position.z);
            B.audio.sfx('bonk', (r.position.x) / 4);
          }
        } else {
          var e = B.smooth(u);
          r.position.set(B.lerp(ax, bx, e), Math.sin(u * Math.PI) * (0.55 + 0.15 * Math.hypot(f.to[0] - f.from[0], f.to[1] - f.from[1])), B.lerp(az, bz, e));
        }
        var sq = u < 0.1 ? 1 - u * 2 : u > 0.9 ? 1 - (1 - u) * 2 : 1.08;
        f.pivot.scale.set(2 - sq, sq, 2 - sq);
        if (u >= 1) { f.state = 'idle'; r.position.y = 0; f.pivot.scale.set(1, 1, 1); if (!f.bounced) puff(r.position.x, 0.05, r.position.z, 0.35, 0.3); }
      } else if (f.state === 'falling') {
        f.t += dt;
        if (f.t < 0) return;
        if (f.t < 0.25) { f.pivot.rotation.z = Math.sin(f.t * 60) * 0.25; return; }   // teeter
        f.vy -= 16 * dt; r.position.y += f.vy * dt;
        f.pivot.rotation.x += f.spin * dt; f.pivot.rotation.z += f.spin * 0.6 * dt;
        if (f.shadow) f.shadow.visible = false;
        if (!f.puffed && r.position.y < -8.5) { f.puffed = true; puff(r.position.x, -8.8, r.position.z, 2.2, 1.4); }
        if (r.position.y < -11) { f.state = 'gone'; r.visible = false; }
      }
      if (f.shadow) {
        f.shadow.visible = f.state !== 'falling' && f.state !== 'gone';
        f.shadow.position.y = -r.position.y + 0.012 + ((T(f.x, f.y) || {}).inner || { position: { y: 0 } }).position.y;
        var hs = 1 - B.clamp(r.position.y, 0, 1) * 0.4; f.shadow.scale.set(hs, hs, hs);
      }
      if (f.squash) { var s2 = f.squash; f.pivot.scale.set(1 + s2 * 0.25, 1 - s2 * 0.25, 1 + s2 * 0.25); f.squash = Math.max(0, s2 - dt * 4); }
    });
  }

  /* ---------- fx: bolts, debris, puffs, rings ---------- */
  var debrisGeo, debrisMats, puffPool = [], ringPool = [], starPool = [];
  function buildPools() {
    debrisGeo = new THREE.IcosahedronGeometry(0.07, 0);
    debrisMats = [new THREE.MeshLambertMaterial({ color: 0xa8927c, flatShading: true }), new THREE.MeshLambertMaterial({ color: 0x8b7765, flatShading: true }), new THREE.MeshLambertMaterial({ color: 0x79cc54, flatShading: true })];
    for (var i = 0; i < 90; i++) {
      var m = new THREE.Mesh(debrisGeo, debrisMats[i % 3]); m.visible = false; m.castShadow = true; scene.add(m);
      debris.push({ m: m, v: new THREE.Vector3(), life: 0, rs: new THREE.Vector3() });
    }
    for (i = 0; i < 30; i++) {
      var s = new THREE.Sprite(new THREE.SpriteMaterial({ map: TX.glow, color: 0xffffff, transparent: true, depthWrite: false, opacity: 0 }));
      s.visible = false; s.renderOrder = 5; scene.add(s); puffPool.push({ s: s, life: 0, max: 1, size: 1, v: 0 });
    }
    for (i = 0; i < 8; i++) {
      var rg = new THREE.Mesh(new THREE.RingGeometry(0.4, 0.5, 40), new THREE.MeshBasicMaterial({ color: 0xfff2a8, transparent: true, depthWrite: false, opacity: 0 }));
      rg.rotation.x = -Math.PI / 2; rg.visible = false; rg.renderOrder = 6; scene.add(rg); ringPool.push({ m: rg, life: 0 });
    }
    var starGeo = new THREE.OctahedronGeometry(0.06, 0);
    for (i = 0; i < 18; i++) {
      var st = new THREE.Mesh(starGeo, new THREE.MeshBasicMaterial({ color: 0xffe14d })); st.visible = false; scene.add(st);
      starPool.push({ m: st, life: 0, a: 0, cx: 0, cy: 0, cz: 0 });
    }
  }
  function burst(x, y, z, n, t) {
    for (var i = 0, k = 0; i < debris.length && k < n; i++) {
      var d = debris[i]; if (d.life > 0) continue;
      k++; d.life = 1.4 + Math.random() * 0.6; d.m.visible = true;
      d.m.position.set(x + (Math.random() - 0.5) * 0.7, y, z + (Math.random() - 0.5) * 0.7);
      d.v.set((Math.random() - 0.5) * 3, 2 + Math.random() * 3, (Math.random() - 0.5) * 3);
      d.rs.set(Math.random() * 8, Math.random() * 8, 0);
      var sc = 0.6 + Math.random() * 1.2; d.m.scale.set(sc, sc, sc);
    }
  }
  function puff(x, y, z, size, life) {
    for (var i = 0; i < puffPool.length; i++) {
      var p = puffPool[i]; if (p.life > 0) continue;
      p.life = p.max = life || 0.6; p.size = size || 0.8; p.s.visible = true; p.s.position.set(x, y, z); p.s.material.color.set(0xffffff); p.v = 0.6;
      return p;
    }
    return null;
  }
  function stars(x, y, z) {
    for (var i = 0, k = 0; i < starPool.length && k < 5; i++) {
      var s = starPool[i]; if (s.life > 0) continue;
      k++; s.life = 0.9; s.a = k * 1.256; s.cx = x; s.cy = y; s.cz = z; s.m.visible = true;
    }
  }
  function ring(x, z, col) {
    for (var i = 0; i < ringPool.length; i++) {
      var r = ringPool[i]; if (r.life > 0) continue;
      r.life = 0.5; r.m.visible = true; r.m.position.set(x, 0.06, z); r.m.material.color.set(col || 0xfff2a8); return;
    }
  }
  /* lightning bolt from the sky onto tile (x,y) */
  W.bolt = function (x, y) {
    var px = wx(x), pz = wz(y), pts = [], top = 9, segs = 9;
    for (var i = 0; i <= segs; i++) {
      var u = i / segs;
      pts.push(new THREE.Vector3(px + (i && i < segs ? (Math.random() - 0.5) * 0.7 : 0) + (1 - u) * 1.2, top * (1 - u), pz + (i && i < segs ? (Math.random() - 0.5) * 0.5 : 0) - (1 - u) * 1.5));
    }
    var g = new THREE.Group();
    [[0.08, 0xfff7c2, 1], [0.2, 0xffc93a, 0.4]].forEach(function (L) {
      for (var j = 0; j < segs; j++) {
        var a = pts[j], b = pts[j + 1], len = a.distanceTo(b);
        var m = new THREE.Mesh(new THREE.CylinderGeometry(L[0], L[0], len, 6, 1, true), new THREE.MeshBasicMaterial({ color: L[1], transparent: true, opacity: L[2], blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
        m.position.copy(a).add(b).multiplyScalar(0.5);
        m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
        g.add(m);
      }
    });
    scene.add(g);
    fx.push({ obj: g, life: 0.28, max: 0.28, kind: 'bolt' });
    var p = puff(px, 0.3, pz, 2.4, 0.4); if (p) p.s.material.color.set(0xfff0a0);
    ring(px, pz, 0xffe680);
    W.shake(0.22);
  };
  W.shake = function (a) { shake = Math.max(shake, a); };
  /* rumble the collapse ring before it drops */
  W.rumble = function (amt) { shake = Math.max(shake, amt || 0.15); };

  function updateFx(dt) {
    for (var i = fx.length - 1; i >= 0; i--) {
      var e = fx[i]; e.life -= dt;
      var a = Math.max(0, e.life / e.max);
      e.obj.children.forEach(function (c) { c.material.opacity = (c.material.userData.o || (c.material.userData.o = c.material.opacity)) * a * (0.6 + 0.4 * Math.random()); });
      if (e.life <= 0) { scene.remove(e.obj); e.obj.children.forEach(function (c) { c.geometry.dispose(); c.material.dispose(); }); fx.splice(i, 1); }
    }
    debris.forEach(function (d) {
      if (d.life <= 0) return;
      d.life -= dt; d.v.y -= 14 * dt;
      d.m.position.addScaledVector(d.v, dt); d.m.rotation.x += d.rs.x * dt; d.m.rotation.y += d.rs.y * dt;
      if (d.life <= 0 || d.m.position.y < -14) { d.life = 0; d.m.visible = false; }
    });
    puffPool.forEach(function (p) {
      if (p.life <= 0) return;
      p.life -= dt; var u = 1 - p.life / p.max;
      var s = p.size * (0.5 + u * 0.9); p.s.scale.set(s, s, s); p.s.position.y += p.v * dt;
      p.s.material.opacity = Math.sin(Math.min(1, u * 1.4) * Math.PI) * 0.75;
      if (p.life <= 0) { p.s.visible = false; p.life = 0; }
    });
    ringPool.forEach(function (r) {
      if (r.life <= 0) return;
      r.life -= dt; var u = 1 - r.life / 0.5, s = 0.6 + u * 2.2; r.m.scale.set(s, s, s); r.m.material.opacity = (1 - u) * 0.9;
      if (r.life <= 0) { r.m.visible = false; r.life = 0; }
    });
    starPool.forEach(function (s) {
      if (s.life <= 0) return;
      s.life -= dt; s.a += dt * 6;
      s.m.position.set(s.cx + Math.cos(s.a) * 0.32, s.cy + (0.9 - s.life) * 0.2, s.cz + Math.sin(s.a) * 0.32);
      s.m.rotation.y += dt * 8; var sc = Math.min(1, s.life * 3); s.m.scale.set(sc, sc, sc);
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
    var elev = B.lerp(0.62, 0.74, camBlend);         // radians above horizontal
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
    // shift the board inside the free area between the HUD and the bottom panel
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
  /* screen position of a tile centre (for tutorial pointers) */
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
      pv.set(f.root.position.x, f.root.position.y + 0.95, f.root.position.z).project(camera);
      var sx = (pv.x + 1) / 2 * view.w, sy = (1 - pv.y) / 2 * view.h, tw = f.tagW || (f.tagW = f.tag.offsetWidth || 70);
      for (var k = 0; k < placed.length; k++) {     // nudge overlapping tags upward
        var q = placed[k];
        if (Math.abs(q.x - sx) < (q.w + tw) / 2 + 2 && Math.abs(q.y - sy) < 21) { sy = q.y - 22; k = -1; }
      }
      placed.push({ x: sx, y: sy, w: tw });
      f.tag.style.transform = 'translate(' + sx.toFixed(1) + 'px,' + sy.toFixed(1) + 'px) translate(-50%,-100%)';
      f.tag.style.zIndex = String(1000 + Math.round(pv.y * -500));
    });
  }

  W.update = function (dt) {
    time += dt;
    clouds.forEach(function (c, i) {
      var u = c.userData; c.position.x = u.base.x + Math.sin(time * 0.05 * u.v + i) * 2 + ((time * u.v) % 60) * 0;
      c.position.z = u.base.z + Math.cos(time * 0.04 * u.v + i) * 1.5;
    });
    islets.forEach(function (g) { g.position.y = g.userData.y + Math.sin(time * 0.5 + g.userData.ph) * 0.35; g.rotation.y = time * 0.03; });
    updateTiles(dt); updateHighlights(); updateFigs(dt); updateMarkers(dt); updateFx(dt);
    placeCamera(dt);
  };
  W.render = function () {
    if (composer) composer.render(); else renderer.render(scene, camera);
    updateTags();
  };
  W.time = function () { return time; };
})(BF);

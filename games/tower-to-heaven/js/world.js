/* Tower to Heaven: renderer, sky, mountains, clouds, birds, lights, particles, rings, wind streaks. */
(function (S) {
  'use strict';
  var W = S.world = {};
  var H = W.H = 0.5, SIZE = W.SIZE = 3, FOV = W.FOV = 50;
  W.fitD = 20; W.night = 0; W.maxAniso = 1;

  var renderer, scene, camera, composer = null, bloom = null, useBloom = false;
  var hemi, key, rim, topLight, skyG, skyMat, starMat, auroraMat, ridgeG, ridgeMats = [], rockMat;
  var clouds = [], birds = [], birdG, spark, dust, rings = [], ringIdx = 0;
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

  function initBirds() {
    birdG = new THREE.Group(); scene.add(birdG);
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.12, 0, 0, 0.16, -0.75, 0, -0.08], 3));
    var m = new THREE.MeshBasicMaterial({ color: 0x2a2030, side: THREE.DoubleSide });
    for (var i = 0; i < 7; i++) {
      var b = new THREE.Group(), l = new THREE.Mesh(g, m), r = new THREE.Mesh(g, m);
      r.scale.x = -1; b.add(l); b.add(r); birdG.add(b);
      birds.push({ g: b, l: l, r: r, a: Math.random() * 6.283, rad: S.rand(8, 15), y: S.rand(-3, 5), sp: S.rand(0.18, 0.3), ph: Math.random() * 6.283 });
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

    // birds circle the working height in daylight
    birdG.visible = W.night < 0.7;
    if (birdG.visible) {
      birdG.position.y += ((o.lookY + 2) - birdG.position.y) * Math.min(1, rdt * 0.5);
      for (var b = 0; b < birds.length; b++) {
        var bd = birds[b];
        bd.a += bd.sp * rdt;
        bd.g.position.set(Math.cos(bd.a) * bd.rad, bd.y + Math.sin(time * 0.7 + bd.ph) * 0.6, Math.sin(bd.a) * bd.rad);
        bd.g.rotation.y = -bd.a;
        var fl = Math.sin(time * 9 + bd.ph) * 0.65;
        bd.l.rotation.z = fl; bd.r.rotation.z = -fl;
      }
    }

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
    W.fitD = Math.max(15, 4.6 / (Math.tan(FOV * Math.PI / 360) * camera.aspect));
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

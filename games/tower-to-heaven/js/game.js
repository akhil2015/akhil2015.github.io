/* Tower to Heaven: gameplay (stacking, wind sway, gusts, scoring, camera, run flow). */
(function (S) {
  'use strict';
  var G = S.game = {};
  var W = S.world;
  var H = W.H, SIZE = W.SIZE, FOV = W.FOV;
  var R = 3.8, CLOSE = 0.24, EL = 0.25, AZ0 = Math.PI / 4, MAX_PIECES = 30;
  var TAN = Math.tan(FOV * Math.PI / 360);

  G.state = 'boot'; // menu | play | paused | over
  var stack = [], pieces = [], sl = null, mode = S.MODES.classic, kit = null, theme = null;
  var floors = 0, perfects = 0, streak = 0, maxStreak = 0, widens = 0, gusts = 0, nearMisses = 0;
  var t = 0, swT = 0, swayOn = 0, bx = 0, bz = 0, gust = null, nextGust = -1, wdx = 1, wdz = 0;
  var shake = 0, flash = 0, overT = 0, camAz = AZ0, timeScale = 1, slowT = 0, skyF = 70, menuT = 0, tutLeft = 0;
  var resultsShown = false, lastRun = null, wasNarrow = false;
  var camLook = new THREE.Vector3(0, 12, 0), camPos = new THREE.Vector3(40, 20, 40), tgtLook = new THREE.Vector3(), proj = new THREE.Vector3(), proj2 = new THREE.Vector3();

  var yAt = function (i) { return i * H + H / 2; };
  function kAt(i) {
    var k = G.state === 'menu' ? 0.032 : mode.swayK, st = G.state === 'menu' ? 6 : mode.swayStart;
    return Math.min(1.1, k * Math.max(0, i - st)) * swayOn;
  }
  var offX = function (i) { return kAt(i) * bx; }, offZ = function (i) { return kAt(i) * bz; };
  function speed() { return (2.4 + floors * 0.07 / (1 + floors / 80)) * mode.speed; }
  function matIdx(i) { return Math.floor(i / 4) % kit.mats.length; }

  /* ---------- meshes ---------- */
  function fitLanterns(m, w, d) {
    for (var k = 0; k < m.children.length; k++) {
      var s = m.children[k];
      s.position.set((k & 1 ? 1 : -1) * (w / 2 + 0.07), -0.04, (k & 2 ? 1 : -1) * (d / 2 + 0.07));
    }
  }
  function slabMesh(w, d, i) {
    var m = new THREE.Mesh(S.tex.boxGeo(w, H * 0.94, d, (i * 0.377) % 1), kit.mats[matIdx(i)]);
    m.castShadow = m.receiveShadow = true;
    if (i > 0 && i % 5 === 0) {
      for (var k = 0; k < 4; k++) { var sp = new THREE.Sprite(kit.lantern); sp.scale.set(0.001, 0.001, 1); m.add(sp); }
      fitLanterns(m, w, d);
    }
    W.scene.add(m);
    return m;
  }
  function kill(m) { W.scene.remove(m); m.geometry.dispose(); }
  function addPiece(mesh, vx, vy, vz, ax, ay, az, delay) {
    mesh.children.slice().forEach(function (c) { mesh.remove(c); });
    mesh.userData.fall = 1; // birds perched on it take off
    pieces.push({ mesh: mesh, vx: vx, vy: vy, vz: vz, ax: ax, ay: ay, az: az, delay: delay || 0, life: 0 });
    while (pieces.length > MAX_PIECES) kill(pieces.shift().mesh);
  }
  function clearAll() {
    stack.forEach(function (s) { kill(s.mesh); });
    pieces.forEach(function (p) { kill(p.mesh); });
    if (sl) kill(sl.mesh);
    stack = []; pieces = []; sl = null;
  }
  function pushSlab(x, z, w, d, land) {
    var i = stack.length, s = { x: x, z: z, w: w, d: d, mesh: slabMesh(w, d, i), land: land || 0, lan: 0, hasLan: i > 0 && i % 5 === 0 };
    stack.push(s); return s;
  }

  /* showcase tower for the start screen */
  function buildShowcase(n) {
    clearAll();
    var x = 0, z = 0, w = SIZE, d = SIZE;
    pushSlab(0, 0, w, d);
    for (var i = 1; i < n; i++) {
      var ax = i % 2;
      if (Math.random() < 0.38) {
        var cut = S.rand(0.05, 0.32), c = ax ? z : x, sg = Math.abs(c) > 0.45 ? -Math.sign(c) : (Math.random() < 0.5 ? -1 : 1);
        if (ax) { if (d - cut > 1.5) { d -= cut; z += sg * cut / 2; } } else if (w - cut > 1.5) { w -= cut; x += sg * cut / 2; }
      } else if (Math.random() < 0.14) { w = Math.min(SIZE, w + 0.35); d = Math.min(SIZE, d + 0.35); }
      pushSlab(x, z, w, d);
    }
  }

  G.setTheme = function (id) {
    theme = S.themeById(id); kit = S.tex.kit(theme);
    stack.forEach(function (s, i) {
      s.mesh.material = kit.mats[matIdx(i)];
      s.mesh.children.forEach(function (c) { c.material = kit.lantern; });
    });
    pieces.forEach(function (p, i) { p.mesh.material = kit.mats[i % kit.mats.length]; });
    if (sl) sl.mesh.material = kit.mats[matIdx(sl.i)];
    S.audio.setSemi(theme.semi);
  };

  /* ---------- run flow ---------- */
  function newRun() {
    clearAll();
    floors = perfects = streak = maxStreak = widens = gusts = nearMisses = 0;
    swT = 0; swayOn = 0; gust = null; wasNarrow = false; nextGust = -1; timeScale = 1; slowT = 0; shake = 0; resultsShown = false;
    pushSlab(0, 0, SIZE, SIZE);
    spawn();
    S.meta.startRun();
    tutLeft = S.save.tut ? 0 : 3;
    S.ui.tutorial(tutLeft > 0);
    S.ui.setHud(floors, S.save.best[mode.id] || 0, 0);
    S.audio.setIntensity(0);
  }
  function spawn() {
    var top = stack[stack.length - 1], i = stack.length, s = (i >> 1) % 2 ? 1 : -1;
    sl = { axis: i % 2, pos: s * R, dir: -s, w: top.w, d: top.d, i: i, age: 0, mesh: slabMesh(top.w, top.d, i) };
    updSlider(0);
  }
  function blur() { try { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); } catch (e) {} }

  G.start = function (modeId) {
    if (modeId && S.MODES[modeId]) { mode = S.MODES[modeId]; S.save.mode = modeId; S.persist('mode'); }
    else mode = S.MODES[S.save.mode] || S.MODES.classic;
    blur(); S.audio.unlock();
    S.ui.fade(function () {
      newRun();
      G.state = 'play';
      S.ui.hideScreens(); S.ui.hud(true);
      camAz = AZ0;
      var topY = yAt(0);
      camLook.set(0, topY + 1.6, 0);
      camPos.set(camLook.x + Math.sin(camAz) * Math.cos(EL) * W.fitD * 1.4, camLook.y + 6, camLook.z + Math.cos(camAz) * Math.cos(EL) * W.fitD * 1.4);
      skyF = Math.min(skyF, 20);
      S.audio.setTrack(mode.music); S.audio.duck(false);
      S.audio.sfx('start');
    });
  };
  G.restart = function () { G.start(mode.id); };
  G.home = function () {
    blur();
    S.ui.fade(function () {
      if (!(G.state === 'over' && stack.length >= 25)) buildShowcase(48);
      else { if (sl) { kill(sl.mesh); sl = null; } pieces.forEach(function (p) { kill(p.mesh); }); pieces = []; }
      G.state = 'menu'; menuT = 0; gust = null;
      stack.forEach(function (s) { s.lan = 0; });
      S.ui.hud(false); S.ui.tutorial(false); S.ui.show('home');
      S.audio.setTrack('menu'); S.audio.duck(false);
    });
  };
  G.pause = function () {
    if (G.state !== 'play') return;
    G.state = 'paused'; S.ui.show('pause'); S.audio.duck(true);
  };
  G.resume = function () {
    if (G.state !== 'paused') return;
    G.state = 'play'; S.ui.hideScreens(); S.audio.duck(false); blur();
  };
  /* would dropping right now miss the tower completely? */
  function wouldMiss() {
    if (!sl) return false;
    var top = stack[stack.length - 1], n = stack.length - 1, ax = sl.axis;
    var c0 = ax ? top.z : top.x, s0 = ax ? top.d : top.w, c1 = c0 + sl.pos - (ax ? offZ(n) : offX(n));
    return Math.abs(c1 - c0) >= s0;
  }
  G.tap = function () {
    // a fresh floor still sliding in from the edge: a tap that would throw it away entirely is an accidental
    // double tap (second finger of a quick double tap lands just after the previous drop) - ignore it
    if (G.state === 'play') { if (sl && sl.age < 0.6 && wouldMiss()) return; drop(); }
    else if (G.state === 'over' && !resultsShown && overT > 0.25) overT = 1.1;
    else if (G.state === 'over' && resultsShown && S.ui.current() === 'over') G.restart();
  };
  G.mode = function () { return mode; };
  G.debug = function () { return { sl: sl, stack: stack, floors: floors, gusts: gusts, perfects: perfects, offX: offX, offZ: offZ }; };
  /* somewhere for a bird to land: an exposed ledge a few floors under the working top (never on the
     top itself while playing, so it cannot meet the sliding floor). Returns the slab mesh + local offset. */
  G.perchSpot = function () {
    var n = stack.length;
    if (n < 2) return null;
    if (G.state === 'menu') {
      var tp = stack[n - 1], sx = Math.random() < 0.5 ? -1 : 1;
      return { mesh: tp.mesh, x: sx * tp.w * S.rand(0.1, 0.35), y: H * 0.47, z: tp.d * S.rand(0.1, 0.4) };
    }
    if (G.state !== 'play') return null;
    for (var i = n - 3; i >= Math.max(1, n - 10); i--) {
      var s = stack[i], hit = [];
      // exposed margin on each of the four sides, checking every floor above
      [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (dv) {
        var ax = dv[0] !== 0, sg = dv[0] || dv[1], edge = ax ? s.x + sg * s.w / 2 : s.z + sg * s.d / 2, out = -Infinity;
        for (var j = i + 1; j < n; j++) { var u = stack[j]; out = Math.max(out, ax ? sg * (u.x + sg * u.w / 2) : sg * (u.z + sg * u.d / 2)); }
        var mg = sg * edge - out;
        if (mg > 0.3) hit.push({ ax: ax, sg: sg, mg: mg });
      });
      if (hit.length) {
        var hh = hit[(Math.random() * hit.length) | 0], along = (Math.random() - 0.5) * 0.6;
        return { mesh: s.mesh, y: H * 0.47, x: hh.ax ? hh.sg * (s.w / 2 - hh.mg / 2) : along * s.w, z: hh.ax ? along * s.d : hh.sg * (s.d / 2 - hh.mg / 2) };
      }
    }
    return null;
  };
  G.canRetry = function () { return G.state === 'over' && resultsShown; };

  /* ---------- core mechanic ---------- */
  function updSlider(dt) {
    if (!sl) return;
    sl.pos += sl.dir * speed() * dt; sl.age += dt;
    if (sl.pos > R) { sl.pos = R; sl.dir = -1; } else if (sl.pos < -R) { sl.pos = -R; sl.dir = 1; }
    var top = stack[stack.length - 1], n = stack.length - 1;
    sl.mesh.position.set(sl.axis ? top.x + offX(n) : top.x + sl.pos, yAt(sl.i), sl.axis ? top.z + sl.pos : top.z + offZ(n));
  }

  function drop() {
    if (G.state !== 'play' || !sl) return;
    var top = stack[stack.length - 1], n = stack.length - 1, ax = sl.axis, i = sl.i;
    var c0 = ax ? top.z : top.x, s0 = ax ? top.d : top.w;
    var c1 = c0 + sl.pos - (ax ? offZ(n) : offX(n)); // drop point relative to the visible (swaying) top
    var delta = c1 - c0, ad = Math.abs(delta), sg = Math.sign(delta) || 1;
    if (ad >= s0) {
      addPiece(sl.mesh, ax ? 0 : sl.dir * 2, 1, ax ? sl.dir * 2 : 0, ax ? sl.dir * 2 : 0, 0, ax ? 0 : -sl.dir * 2);
      sl = null; gameOver(); return;
    }
    var perfect = ad < mode.perfect, close = !perfect && ad < CLOSE, kc = c0, ks = s0, wy = yAt(i);
    if (!perfect) {
      ks = s0 - ad; kc = c0 + delta / 2;
      var cc = c0 + sg * (s0 / 2 + ad / 2), m = slabMesh(ax ? sl.w : ad, ax ? ad : sl.d, i);
      m.position.set((ax ? top.x : cc) + offX(n), wy, (ax ? cc : top.z) + offZ(n));
      addPiece(m, ax ? 0 : sg * 1.6, 0.5, ax ? sg * 1.6 : 0, ax ? sg * 2.6 : 0, S.rand(-0.4, 0.4), ax ? 0 : -sg * 2.6);
      var edge = kc + sg * ks / 2; // the freshly cut face
      var fx = (ax ? top.x : edge) + offX(n), fz = (ax ? edge : top.z) + offZ(n);
      W.dust(fx, wy, fz, ax ? 0 : sg, ax ? sg : 0, ax ? sl.w : sl.d, theme.dust, 16);
      S.audio.sfx('cut'); S.buzz(12);
      var ratio = ad / s0;
      if (ratio > 0.3) shake = Math.max(shake, 0.12 + ratio * 0.45);
      var narrow = ks < SIZE * 0.22;
      if (ratio > 0.72 || (narrow && !wasNarrow)) nearMiss(kc, wy, ax);
      wasNarrow = narrow;
    }
    var w = ax ? sl.w : ks, d = ax ? ks : sl.d, x = ax ? top.x : kc, z = ax ? kc : top.z, grew = false;
    var wx = x + offX(n), wz = z + offZ(n);
    if (perfect) {
      streak++; perfects++; maxStreak = Math.max(maxStreak, streak);
      if (streak % 3 === 0 && (w < SIZE || d < SIZE)) { w = Math.min(SIZE, w + 0.35); d = Math.min(SIZE, d + 0.35); grew = true; widens++; }
      W.ripple(wx, wy + H * 0.48, wz, w, d, 0, theme.spark); W.ripple(wx, wy + H * 0.48, wz, w, d, 0.12, theme.spark);
      W.sparkRing(wx, wy + H * 0.45, wz, w, d, theme.spark);
      flash = Math.min(0.5, 0.14 + streak * 0.035);
      S.ui.float(wx, wy + 1, wz, (grew ? 'Wider! ' : 'Perfect ') + 'x' + streak, '#ffe3a3', grew ? 26 : 22 + Math.min(streak, 8));
      S.audio.sfx('perfect', streak); if (grew) S.audio.sfx('widen');
      S.buzz(grew ? [15, 30, 15] : 15);
      S.meta.track('streak', streak); S.meta.track('perfRun', perfects); S.meta.track('perfTotal', 1);
      if (grew) S.meta.track('widen', widens);
    } else {
      streak = 0;
      if (close) S.ui.float(wx, wy + 1, wz, 'Close', '#ffb08a', 19);
    }
    S.audio.sfx('land', floors);
    sl.mesh.geometry.dispose();
    sl.mesh.geometry = S.tex.boxGeo(w, H * 0.94, d, (i * 0.377) % 1);
    if (sl.mesh.children.length) fitLanterns(sl.mesh, w, d);
    stack.push({ x: x, z: z, w: w, d: d, mesh: sl.mesh, land: 1, lan: 0, hasLan: i % 5 === 0 });
    sl = null;
    floors++;
    shake = Math.max(shake, 0.05);

    if (floors % 25 === 0) {
      S.ui.banner(floors, S.milestoneName(floors));
      S.audio.sfx('milestone'); S.buzz([20, 50, 20, 50, 40]);
      W.burst(wx, wy + 0.5, wz, '#fff2c0', 40, 4, 6);
    }
    if (floors === mode.windFrom && mode.windFrom > 1) {
      S.ui.float(wx, wy + 2, wz, 'The wind rises...', '#dcc4d2', 22);
      S.audio.sfx('wind');
      if (!S.save.windTip) { S.save.windTip = 1; S.persist('windTip'); S.ui.toast('The tower sways now', 'Time your drop against the moving top floor.'); }
    }
    if (tutLeft > 0) { tutLeft--; if (!tutLeft) { S.ui.tutorial(false); S.save.tut = 1; S.persist('tut'); } }
    // a build unlocks the moment the tower reaches its height (saved when the run ends)
    S.THEMES.forEach(function (th) {
      if (th.floor === floors && !S.meta.owns(th.id)) { S.ui.toast('New build unlocked', th.name); S.audio.sfx('unlock'); }
    });
    S.meta.track('floor', floors);
    if (mode.id === 'zen') S.meta.track('zenFloor', floors);
    if (mode.id === 'gale') S.meta.track('galeFloor', floors);
    S.audio.setIntensity(floors / 40);
    S.ui.setHud(floors, Math.max(S.save.best[mode.id] || 0, floors), streak);
    spawn();
  }

  function nearMiss(c, y, ax) {
    nearMisses++;
    slowT = 0.75; shake = Math.max(shake, 0.25);
    var top = stack[stack.length - 1];
    S.ui.float(ax ? top.x : c, y + 1.6, ax ? c : top.z, 'Close call!', '#ff9a7a', 26);
    S.ui.slow(true);
    S.audio.sfx('near'); S.buzz([40, 30, 60]);
  }

  function gameOver() {
    G.state = 'over'; overT = 0; shake = 0.5; flash = 0.25; slowT = 0.5; resultsShown = false;
    var dx = bx, dz = bz, l = Math.hypot(dx, dz);
    if (l < 0.2) { var a = Math.random() * 6.283; dx = Math.cos(a); dz = Math.sin(a); } else { dx /= l; dz /= l; }
    var cnt = Math.min(8, stack.length - 1);
    for (var k = 0; k < cnt; k++) {
      var s = stack.pop();
      addPiece(s.mesh, dx * S.rand(1.5, 3.5) + S.rand(-1, 1), S.rand(0, 2), dz * S.rand(1.5, 3.5) + S.rand(-1, 1), S.rand(-2, 2), S.rand(-1, 1), S.rand(-2, 2), k * 0.09);
    }
    S.audio.sfx('over'); S.buzz([30, 40, 90]);
    S.ui.hud(false); S.ui.tutorial(false); S.ui.slow(false);

    // results + persistence
    var sv = S.save, prev = sv.best[mode.id] || 0, isBest = floors > prev && floors > 0;
    if (isBest) sv.best[mode.id] = floors;
    var unlocked = S.meta.checkUnlocks(); // builds this run's height reached
    sv.stats.runs++; sv.stats.floors += floors; sv.stats.perfects += perfects; sv.stats.gusts += gusts;
    S.meta.track('runs', 1); S.meta.track('floorTotal', floors);
    S.persist();
    S.board.run(mode.id, floors, { perfects: perfects, streak: maxStreak, gusts: gusts });
    lastRun = {
      mode: mode, floors: floors, perfects: perfects, maxStreak: maxStreak, gusts: gusts, unlocked: unlocked,
      best: sv.best[mode.id], prev: prev, isBest: isBest, missions: S.meta.runDone.slice()
    };
    S.audio.duck(true);
  }

  /* ---------- per-frame ---------- */
  function updSway(dt) {
    swT += dt;
    var target = G.state === 'menu' ? 0.35 : (floors >= mode.windFrom ? 1 : 0);
    swayOn += (target - swayOn) * Math.min(1, dt * 0.6);
    bx = Math.sin(swT * 1.8); bz = 0.55 * Math.sin(swT * 1.31 + 1.3);
    if (G.state === 'play' && floors >= mode.gustFrom && !gust) {
      if (nextGust < 0) nextGust = swT + S.rand(2, 4);
      else if (swT > nextGust) {
        var a = Math.floor(Math.random() * 4);
        gust = { dx: [1, -1, 0, 0][a], dz: [0, 0, 1, -1][a], t0: swT + 1.1, dur: 1.8, amp: mode.gustAmp + Math.min(0.7, floors * 0.008) };
        S.audio.sfx('gust', gust.dx - gust.dz);
      }
    }
    if (gust) {
      var p = (swT - gust.t0) / gust.dur; wdx = gust.dx; wdz = gust.dz;
      if (p >= 0 && p <= 1) { var g = gust.amp * Math.pow(Math.sin(Math.PI * p), 2); bx += gust.dx * g; bz += gust.dz * g; }
      if (p > 1) {
        gust = null; nextGust = swT + S.rand(mode.gustGap[0], mode.gustGap[1]);
        if (G.state === 'play') {
          gusts++;
          var top = stack[stack.length - 1];
          S.ui.float(top.x, yAt(stack.length - 1) + 1.4, top.z, 'Gust weathered', '#cfe6ff', 18);
          S.audio.sfx('weathered');
          S.meta.track('gusts', gusts);
          S.ui.setHud(floors, Math.max(S.save.best[mode.id] || 0, floors), streak);
        }
      }
    }
  }

  function updStack(dt, rdt) {
    var n = stack.length, play = G.state === 'play' || G.state === 'paused', menu = G.state === 'menu';
    var wave = menuT * 14;
    for (var i = 0; i < n; i++) {
      var s = stack[i], m = s.mesh, vis = !play || i > n - 40;
      m.visible = vis; if (!vis) continue;
      var ox = offX(i), oz = offZ(i);
      m.position.set(s.x + ox, yAt(i), s.z + oz);
      m.rotation.z = -(ox - offX(i - 1)) / H * 0.6; m.rotation.x = (oz - offZ(i - 1)) / H * 0.6;
      if (s.land > 0) { s.land = Math.max(0, s.land - dt * 5); m.scale.set(1 + s.land * 0.05, 1 - s.land * 0.22, 1 + s.land * 0.05); }
      else if (m.scale.y !== 1) m.scale.set(1, 1, 1);
      if (s.hasLan) {
        var tg = menu ? (i < wave ? 1 : 0) : 1;
        s.lan += (tg - s.lan) * Math.min(1, rdt * 5);
        var sc = 0.75 * s.lan * (1 + 0.07 * Math.sin(t * 3 + i));
        for (var k = 0; k < m.children.length; k++) m.children[k].scale.set(sc, sc, 1);
      }
    }
  }

  function updPieces(dt) {
    var cy = W.camera.position.y;
    for (var i = 0; i < pieces.length; i++) {
      var p = pieces[i];
      if (p.delay > 0) { p.delay -= dt; continue; }
      var m = p.mesh; p.vy -= 20 * dt;
      m.position.x += p.vx * dt; m.position.y += p.vy * dt; m.position.z += p.vz * dt;
      m.rotation.x += p.ax * dt; m.rotation.y += p.ay * dt; m.rotation.z += p.az * dt;
      p.life += dt;
      if (m.position.y < Math.min(cy - 50, -10) || p.life > 7) p.dead = true;
    }
    if (pieces.some(function (p) { return p.dead; })) {
      pieces = pieces.filter(function (p) { if (p.dead) kill(p.mesh); return !p.dead; });
    }
  }

  function updCamera(rdt) {
    var n = stack.length, topY = yAt(n - 1), top = stack[n - 1], dist = W.fitD, el = EL, k;
    var hT = topY + H / 2;
    if (G.state === 'menu') {
      dist = Math.max(W.fitD * 1.15, (hT * 0.5 + 2.5) / (TAN * 0.92));
      tgtLook.set(0, hT * 0.5 + 0.6 + Math.sin(t * 0.2) * 0.4, 0);
      el = 0.07; camAz += rdt * 0.11;
      k = 1 - Math.exp(-rdt * 1.6);
    } else if (G.state === 'over') {
      camAz += rdt * 0.16;
      if (overT < 0.55) { tgtLook.set(top ? top.x * 0.5 : 0, topY + 1.2, top ? top.z * 0.5 : 0); dist = W.fitD; k = 1 - Math.exp(-rdt * 2); }
      else {
        var land = W.camera.aspect > 1.15, frac = land ? 0.78 : 0.44;
        dist = Math.max(W.fitD * 0.9, (hT + 2) / (2 * TAN * frac));
        dist = Math.min(dist, 260);
        var lookY = land ? hT * 0.5 : hT * 0.5 - 0.48 * dist * TAN;
        tgtLook.set(0, lookY, 0);
        if (land) { var off = dist * TAN * W.camera.aspect * 0.4; tgtLook.x += Math.cos(camAz) * off; tgtLook.z -= Math.sin(camAz) * off; }
        el = 0.16;
        k = 1 - Math.exp(-rdt * 1.1);
      }
    } else {
      tgtLook.set(top.x * 0.5, topY + 1.6, top.z * 0.5);
      var df = ((AZ0 - camAz + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
      camAz += df * Math.min(1, rdt * 3);
      k = 1 - Math.exp(-rdt * 3);
    }
    camLook.lerp(tgtLook, k);
    proj.set(camLook.x + Math.sin(camAz) * Math.cos(el) * dist, camLook.y + Math.sin(el) * dist, camLook.z + Math.cos(camAz) * Math.cos(el) * dist);
    camPos.lerp(proj, k);
    shake = Math.max(0, shake - rdt * 1.1);
    var sh = shake * shake * 1.4;
    W.camera.position.set(camPos.x + S.rand(-sh, sh), camPos.y + S.rand(-sh, sh), camPos.z + S.rand(-sh, sh));
    W.camera.lookAt(camLook);
    W.setFog(camPos.distanceTo(camLook));
  }

  G.update = function (rdt) {
    // slow motion (near-miss / collapse)
    if (slowT > 0) { slowT -= rdt; timeScale += (0.28 - timeScale) * Math.min(1, rdt * 14); if (slowT <= 0) S.ui.slow(false); }
    else timeScale += (1 - timeScale) * Math.min(1, rdt * 3);
    var dt = G.state === 'paused' ? 0 : rdt * timeScale;
    t += dt;
    if (G.state === 'menu') menuT += rdt;
    if (G.state === 'over') {
      overT += rdt;
      if (!resultsShown && overT > 1.1 && lastRun) { resultsShown = true; S.ui.showResults(lastRun); S.meta.refresh(); }
    }
    updSway(dt);
    if (G.state === 'play') updSlider(dt);
    updStack(dt, rdt);
    updPieces(dt);
    updCamera(G.state === 'paused' ? 0 : rdt);

    // sky progresses with the tower; the start screen sits at dusk
    var skyT = G.state === 'menu' ? 72 : floors;
    skyF += (skyT - skyF) * Math.min(1, rdt * (G.state === 'menu' ? 0.8 : 1.2));
    W.setSky(skyF);
    var night = W.night;
    kit.lantern.opacity = G.state === 'menu' ? 1 : S.clamp(night * 1.3, 0, 1);
    var glowI = kit.glowAt(t, night, G.state === 'menu');
    for (var e = 0; e < kit.emissive.length; e++) kit.emissive[e].emissiveIntensity = glowI;
    var n = stack.length, top = stack[n - 1];
    var lookTop = G.state === 'play' || G.state === 'paused' ? yAt(n - 1) : camLook.y;
    W.update(dt, rdt, {
      lookX: top ? top.x : 0, lookY: camLook.y, lookZ: top ? top.z : 0, topY: lookTop,
      windOn: !!gust && G.state === 'play', wdx: wdx, wdz: wdz, windRate: 45,
      topLightI: G.state === 'menu' ? 0.5 : night * 0.9,
      state: G.state, theme: theme, topW: top ? top.w : SIZE, topD: top ? top.d : SIZE
    });
    W.render();

    // DOM effects
    flash = Math.max(0, flash - rdt * 2.2);
    S.ui.frame(rdt, flash);
    updGustIndicator(top);
  };

  function updGustIndicator(top) {
    var el = S.ui.gustEl;
    if (gust && G.state === 'play' && top) {
      var topY = yAt(stack.length - 1);
      el.style.display = 'flex';
      el.classList.toggle('warn', swT < gust.t0);
      proj.set(top.x, topY, top.z).project(W.camera);
      proj2.set(top.x + wdx * 3, topY, top.z + wdz * 3).project(W.camera);
      var ang = Math.atan2(-(proj2.y - proj.y) * innerHeight, (proj2.x - proj.x) * innerWidth);
      el.firstElementChild.style.transform = 'rotate(' + ang + 'rad)';
    } else el.style.display = 'none';
  }

  G.init = function () {
    theme = S.themeById(S.save.skin); kit = S.tex.kit(theme);
    S.audio.setSemi(theme.semi);
    mode = S.MODES[S.save.mode] || S.MODES.classic;
    buildShowcase(48);
    G.state = 'menu'; menuT = 0;
    var hT = yAt(47);
    camLook.set(0, hT * 0.5, 0);
    camPos.set(60, hT * 0.6, 60);
  };
})(SS);

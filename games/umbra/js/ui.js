/* Umbra UI: screens (home, versus select, arena select, move list, settings, how to play, pause, results),
   HUD, round cards, touch controls, online flows. The Eclipse setup card, letterbox and stamp are drawn by the renderer. */
(function () {
  'use strict';
  var MMA = window.MMA = window.MMA || {};
  var U = MMA.ui = {};
  var SIM = MMA.sim, PH = SIM.PHASE;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var CPU_NAMES = [['Rook', 'Pip', 'Moth'], ['Vesper', 'Kade', 'Halloran'], ['Saint Ivo', 'Mamba', 'Draven']];
  var LEVELS = ['Easy', 'Normal', 'Hard'];
  var P1COL = { rim: '#ff7a45', glove: '#ff5a2c', band: '#ff6a3a' };
  // backlight wash per home arena (rgb)
  var WASH = { peak: '110,160,255', monastery: '255,168,82', alley: '255,70,170', crossing: '255,122,56', pub: '255,178,104', cellar: '255,214,150' };

  function store(k, v) { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { return null; } }
  U.name = function () { var n = (store('arcade.name') || '').trim(); return n || 'Player'; };
  U.level = function () { var l = +(store('mma.level') || 1); return l >= 0 && l <= 2 ? l : 1; };
  U.cpuName = function (lv) { var a = CPU_NAMES[lv] || CPU_NAMES[1]; return a[(Math.random() * a.length) | 0]; };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function sfx(n, o) { if (MMA.audio) { MMA.audio.unlock(); MMA.audio.sfx(n, o); } }
  function click() { sfx('click'); }
  function icon(id) { return '<svg><use href="#i-' + id + '"/></svg>'; }
  function hexRgb(h) { var n = parseInt(String(h || '#ffffff').slice(1), 16); return ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255); }
  function lighten(hex, a) {
    var n = parseInt(String(hex || '#ffffff').slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    return 'rgb(' + Math.round(r + (255 - r) * a) + ',' + Math.round(g + (255 - g) * a) + ',' + Math.round(b + (255 - b) * a) + ')';
  }
  function roster() { return MMA.chars ? MMA.chars.list() : []; }
  function defAt(i) { return MMA.chars && i != null && i >= 0 ? MMA.chars.get(i) : null; }
  function arenaList() { return MMA.arenas || []; }
  function arenaName(id) { var A = arenaList(); for (var i = 0; i < A.length; i++) if (A[i].id === id) return A[i].name; return id || ''; }
  function charCol(D) { return D && D.color || '#e8e0d8'; }
  function colrOf(D) { var c = charCol(D); return { rim: lighten(c, 0.25), glove: c, band: c }; }
  function reduceMotion() { return store('mma.reduceMotion') === '1'; }

  /* ================= screens =================
     Non-modal screens (home, select) are the base; modals stack on top of the base (or of the fight). */
  var stack = [], cur = null, base = null;
  function isModal(id) { var e = document.getElementById(id); return !!(e && e.classList.contains('modal')); }
  function paint() {
    cur = stack.length ? stack[stack.length - 1] : null;
    base = null; for (var i = stack.length - 1; i >= 0; i--) if (!isModal(stack[i])) { base = stack[i]; break; }
    $$('.screen').forEach(function (s) { s.classList.toggle('on', s.id === cur || s.id === base); s.classList.toggle('under', s.id === base && s.id !== cur); });
    var b = document.body.classList;
    b.toggle('home-bg', base === 'home');
    b.toggle('own-bg', base === 'select' || base === 'home');
    layoutHome();
  }
  U.show = function (id) {
    if (!id) stack = [];
    else if (isModal(id)) { if (stack[stack.length - 1] !== id) stack.push(id); }
    else { if (id !== base) U.wipe(); stack = [id]; }
    paint();
    if (id === 'home') refreshHome();
    if (id === 'settings') refreshSettings();
    if (id === 'pause') U.syncPause();
    if (id) setTimeout(function () { focusFirst(id); }, 30);
  };
  U.current = function () { return cur; };
  U.back = function () {
    stack.pop();
    if (stack.length) { paint(); focusFirst(cur); return; }
    var G = MMA.game;
    if (G && G.inFight()) { if (G.paused) G.resume(); else U.show(null); }
    else U.show('home');
  };
  function focusFirst(id) {
    var s = document.getElementById(id); if (!s || !U._kbd) return;
    var f = s.querySelector('[data-focus]') || s.querySelector('.btn.primary:not([hidden]):not([disabled]), button:not([hidden]):not([disabled])');
    if (f && f.offsetParent) f.focus({ preventScroll: true });
  }
  U.toast = function (msg, ms) {
    var t = $('#toast'); t.textContent = msg; t.classList.add('on');
    clearTimeout(U._tt); U._tt = setTimeout(function () { t.classList.remove('on'); }, ms || 2600);
  };
  var flashT = null;
  U.flash = function (txt) {
    if (txt === 'ECLIPSE' || txt === 'FINISHER COMBO') return;   // the renderer stamps the Eclipse itself
    var f = $('#flash'); f.textContent = txt; f.classList.remove('on'); void f.offsetWidth; f.classList.add('on');
    clearTimeout(flashT); flashT = setTimeout(function () { f.classList.remove('on'); }, 900);
  };

  /* ================= home ================= */
  function refreshHome() {
    if (!art.pair) art.pair = pickPair();
    var inp = $('#homeName'); if (document.activeElement !== inp) inp.value = (store('arcade.name') || '').trim();
    var lv = U.level();
    $$('#lvl button').forEach(function (b) { var on = +b.dataset.lv === lv; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); });
    document.body.classList.toggle('muted', !!(MMA.audio && MMA.audio.isMuted()));
    homeCaption();
  }
  function saveName(v) {
    v = String(v || '').replace(/\s+/g, ' ').trim().slice(0, 14);
    store('arcade.name', v || null);
    $('#homeName').value = v; var sn = $('#setName'); if (sn) sn.value = v;
  }
  // P1 keeps the warm rim, P2 the cool one, so overlapping bodies stay readable in a fight
  U.applyColor = function () { if (MMA.renderer) MMA.renderer.colors[0] = { rim: P1COL.rim, glove: P1COL.glove, band: P1COL.band }; };
  function tall() { return innerHeight > innerWidth * 1.1; }   // same rule the fight camera uses for its portrait framing
  function layoutHome() { document.body.classList.toggle('tall', tall()); $('#cv').style.transform = ''; }
  /* key art: two roster fighters close to camera over a home arena, one mid-strike, one squared up,
     with light streaks, embers, a slow camera drift and an orange / cyan split. A slash wipe swaps the pair every 9 s. */
  var art = { t: 0, n: 0, pair: null, swapAt: -1 };
  function pickPair() {
    var L = roster(); if (!L.length) return null;
    var n = art.n++, a = L[(n * 3) % L.length], b = L[(n * 3 + 1 + (n % 3)) % L.length];
    if (a === b) b = L[(L.indexOf(a) + 1) % L.length];
    var A = arenaList(), ai = 0;
    A.forEach(function (ar, j) { if (ar.id === a.homeArena) ai = j; });
    return { a: a, b: b, ai: ai, mv: [SIM.M.CROSS, SIM.M.HKICK, SIM.M.HOOK][n % 3] };
  }
  function homeCaption() {
    var P = art.pair; if (!P) return;
    var A = arenaList()[P.ai];
    $('#nowArena').textContent = A ? A.name : '';
    $('#nowFight').textContent = P.a.name + '  vs  ' + P.b.name;
  }
  var embers = [];
  function fxLayer(x, W, H, t, rgbA, rgbB) {
    // hard warm / cool split, diagonal light streaks, drifting embers, vignette
    var g = x.createLinearGradient(0, 0, W, 0);
    g.addColorStop(0, 'rgba(' + rgbA + ',0.22)'); g.addColorStop(0.5, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(' + rgbB + ',0.22)');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    x.save(); x.globalCompositeOperation = 'lighter';
    for (var i = 0; i < 3; i++) {
      var ph = (t * 0.035 + i * 0.37) % 1, cx = -W * 0.3 + ph * W * 1.6, w = W * (0.05 + i * 0.03);
      var sg = x.createLinearGradient(cx - w, 0, cx + w, 0);
      sg.addColorStop(0, 'rgba(255,190,140,0)'); sg.addColorStop(0.5, 'rgba(255,190,140,' + (0.07 - i * 0.015) + ')'); sg.addColorStop(1, 'rgba(255,190,140,0)');
      x.fillStyle = sg; x.beginPath(); x.moveTo(cx - w, H); x.lineTo(cx + w, H); x.lineTo(cx + w + H * 0.55, 0); x.lineTo(cx - w + H * 0.55, 0); x.closePath(); x.fill();
    }
    if (!reduceMotion()) {
      var want = Math.round(Math.min(60, W * H / 16000));
      while (embers.length < want) embers.push({ x: Math.random(), y: Math.random(), v: 0.02 + Math.random() * 0.05, r: 0.6 + Math.random() * 1.8, ph: Math.random() * 6.3, c: Math.random() < 0.7 ? 0 : 1 });
      embers.length = want;
      embers.forEach(function (e) {
        var yy = ((e.y - t * e.v) % 1 + 1) % 1, xx = e.x + Math.sin(t * 0.7 + e.ph) * 0.01 + (1 - yy) * 0.04;
        var a = Math.min(1, yy * 3) * Math.min(1, (1 - yy) * 4) * (0.5 + 0.5 * Math.sin(t * 3 + e.ph));
        x.fillStyle = e.c ? 'rgba(120,220,255,' + (a * 0.7).toFixed(2) + ')' : 'rgba(255,150,80,' + (a * 0.85).toFixed(2) + ')';
        x.beginPath(); x.arc((xx % 1) * W, yy * H, e.r, 0, 6.283); x.fill();
      });
    }
    x.restore();
    var vg = x.createRadialGradient(W / 2, H * 0.5, Math.min(W, H) * 0.3, W / 2, H * 0.5, Math.max(W, H) * 0.78);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.72)');
    x.fillStyle = vg; x.fillRect(0, 0, W, H);
  }
  U._fx = fxLayer;
  var homeAcc = 0;
  function drawHome(dt) {
    homeAcc += dt; if (!U._manual && homeAcc < 1 / 40) return; homeAcc = 0;
    var cv = $('#homeCv'), c = fitCanvas(cv, 1.5); if (!c) return;
    var x = c.x, W = c.w, H = c.h, t = art.t, P = art.pair; if (!P) return;
    var A = arenaList()[P.ai], drift = reduceMotion() ? 0 : Math.sin(t * 0.25);
    x.fillStyle = '#07040a'; x.fillRect(0, 0, W, H);
    var T = tall(), fy = T ? H * 0.6 : H * 0.99, hh = T ? Math.min(H * 0.4, W * 0.7) : Math.min(H * 0.84, W * 0.4);
    try { if (A) A.draw(x, { x: drift * 30, k: hh / 200 * 0.62, fy: T ? fy : H * 0.9 }, t, W, H, {}); } catch (e) { if (!U._hErr) { U._hErr = 1; console.warn('home arena', e); } }
    x.fillStyle = 'rgba(6,3,9,0.5)'; x.fillRect(0, 0, W, H);
    var xa = T ? W * 0.3 : W * 0.57, xb = T ? W * 0.74 : W * 0.86, dx = drift * W * 0.006;
    // back-light pools
    [[xa, '255,106,61'], [xb, '63,216,255']].forEach(function (q) {
      var g = x.createRadialGradient(q[0] + dx, fy - hh * 0.6, 4, q[0] + dx, fy - hh * 0.6, hh * 0.75);
      g.addColorStop(0, 'rgba(' + q[1] + ',0.32)'); g.addColorStop(1, 'rgba(' + q[1] + ',0)'); x.fillStyle = g; x.fillRect(0, 0, W, H);
    });
    var M = SIM.M, mv = P.mv != null ? P.mv : M.CROSS, md = SIM.MOVES[mv] || {}, hit = (md.s || 8) + Math.max(1, (md.a || 2) * 0.5);
    var fa = fakeF(P.a.index, 1, mv, hit, 0); fa.bq = 64;
    drawF(x, fakeF(P.b.index, -1, M.IDLE, t * 60, 1), t * 60, xb + dx * 1.4, fy, hh / 200, { rim: '#8beaff', glove: '#3fd8ff', band: '#3fd8ff' }, -1);
    drawPose(x, fa, t * 60, xa + dx * 1.6, fy, hh / 200 * 1.04, { rim: '#ffb48a', glove: '#ff5a2c', band: '#ff5a2c' }, 1, 0);
    fxLayer(x, W, H, t, '255,106,61', '63,216,255');
    if (!T) {   // keep the menu side dark enough to read
      var mg = x.createLinearGradient(0, 0, W * 0.55, 0);
      mg.addColorStop(0, 'rgba(5,3,8,0.88)'); mg.addColorStop(0.6, 'rgba(5,3,8,0.45)'); mg.addColorStop(1, 'rgba(5,3,8,0)');
      x.fillStyle = mg; x.fillRect(0, 0, W, H);
    }
  }
  function homeTick(dt) {
    if (!art.pair) { art.pair = pickPair(); homeCaption(); }
    art.t += dt;
    if (art.swapAt < 0 && art.t > 9 && !reduceMotion()) { art.swapAt = art.t + 0.16; U.wipe(); }
    if (art.swapAt > 0 && art.t >= art.swapAt) { art.swapAt = -1; art.t = 0; art.pair = pickPair(); homeCaption(); }
    drawHome(dt);
  }
  // diagonal slash wipe between screens (skipped with reduce motion)
  U.wipe = function () {
    if (reduceMotion()) return;
    var w = $('#wipe'); if (!w) return; w.classList.remove('go'); void w.offsetWidth; w.classList.add('go');
  };
  // confirm: impact flash + small shake
  U.punch = function () {
    if (reduceMotion()) return;
    var b = document.body; b.classList.remove('punch'); void b.offsetWidth; b.classList.add('punch');
    setTimeout(function () { b.classList.remove('punch'); }, 260);
  };

  /* ================= online ================= */
  function net() { return MMA.net && typeof MMA.net.quick === 'function' ? MMA.net : null; }
  var netInit = false;
  function ensureNet(arena) {
    var N = net(); if (!N) return null;
    if (!netInit) {
      netInit = true;
      try { N.init(window.MP_CONFIG); } catch (e) { console.warn(e); }
      N.on('status', function (st) {
        var m = $('#onStatus'); if (m) m.textContent = ({ searching: 'Searching for an opponent…', connecting: 'Connecting…', p2p: 'Connected (direct)', relay: 'Connected (relay)', waiting: 'Waiting for opponent…' })[st] || '';
      });
      N.on('opponentLeft', function (e) { MMA.game.opponentLeft(e && e.reason); });
      N.on('ended', function () { MMA.game.onlineEnded(); });
      N.arenaPick = function (a, b) { return MMA.game.arenaFor(Math.random() < 0.5 ? a : b); };   // host picks one of the two home arenas
      N.on('desync', function (d) { console.warn('desync', d); });
      N.on('rematchRequest', function () { var b = $('#results [data-act=rematch] span'); if (b) b.textContent = 'Accept rematch'; U.toast('Opponent wants a rematch'); });
    }
    var o = { rounds: 3 };
    if (typeof arena === 'number') o.arena = arena;   // otherwise the host's arenaPick chooses one of the two home arenas
    try { N.simOpts = o; } catch (e) {}
    return N;
  }
  function onlineBody(html, title) { $('#onTitle').textContent = title || 'Online'; $('#onBody').innerHTML = html; if (cur !== 'online') U.show('online'); }
  function searching(msg) { onlineBody('<div class="spinner"></div><p class="on-msg" id="onStatus">' + esc(msg) + '</p><div class="actions"><button class="btn" data-act="cancelOnline">Cancel</button></div>'); }
  function onlineFail(err) {
    var m = (err && (err.message || err)) || 'Something went wrong';
    onlineBody('<p class="on-msg">' + esc(m) + '</p><div class="actions"><button class="btn" data-act="cancelOnline">Back</button></div>');
  }
  function comingSoon() { U.toast('Online play is not available right now'); }
  U.quick = function (arena) {
    var N = ensureNet(arena); if (!N) return comingSoon();
    searching('Searching for an opponent…');
    N.quick().then(function (m) { MMA.game.startOnline(m); }, function (e) { if (cur === 'online') onlineFail(e); });
  };
  U.create = function (arena) {
    var N = ensureNet(arena); if (!N) return comingSoon();
    searching('Creating room…');
    N.create().then(function (r) {
      var url = N.roomUrl ? N.roomUrl(r.code) : location.origin + location.pathname + '?room=' + r.code;
      onlineBody('<p class="on-msg">Share this code with your opponent</p><div class="code">' + esc(r.code) + '</div>' +
        '<div class="share"><input readonly value="' + esc(url) + '" id="shareUrl" aria-label="Room link"><button class="btn" data-act="copyLink">' + icon('copy') + '<span>Copy</span></button></div>' +
        '<div class="spinner"></div><p class="on-msg" id="onStatus">Waiting for opponent…</p>', 'Room ' + r.code);
      r.match.then(function (m) { MMA.game.startOnline(m); }, function (e) { if (cur === 'online') onlineFail(e); });
    }, function (e) { if (cur === 'online') onlineFail(e); });
  };
  U.joinPrompt = function (arena) {
    if (!net()) return comingSoon();
    U._joinArena = arena;
    onlineBody('<p class="on-msg">Enter the room code</p><input class="codein" id="codeIn" maxlength="6" autocomplete="off" spellcheck="false" aria-label="Room code">' +
      '<div class="actions"><button class="btn" data-act="cancelOnline">Cancel</button><button class="btn primary" data-act="joinGo">Join</button></div>', 'Join room');
    setTimeout(function () { var i = $('#codeIn'); if (i) i.focus(); }, 50);
  };
  U.join = function (code, arena) {
    var N = ensureNet(arena != null ? arena : U._joinArena); if (!N) return comingSoon();
    code = String(code || '').trim().toUpperCase();
    if (!code) return;
    searching('Joining room ' + code + '…');
    N.join(code).then(function (m) { MMA.game.startOnline(m); }, function (e) { if (cur === 'online') onlineFail(e); });
  };
  U.cancelOnline = function () { var N = net(); if (N) try { N.leave(); } catch (e) {} U.show('home'); };

  /* ================= touch controls ================= */
  var TICON = {
    p: '<svg viewBox="0 0 24 24"><path d="M7 11V7a2 2 0 0 1 4 0v3M11 10V6a2 2 0 0 1 4 0v4M15 10V7a2 2 0 0 1 4 0v6a7 7 0 0 1-7 7h-1a6 6 0 0 1-6-6v-2a2 2 0 0 1 4 0"/></svg>',
    k: '<svg viewBox="0 0 24 24"><path d="M9 3l1 8-4 6h8l6 2v-3l-5-3-2-10"/></svg>',
    g: '<svg viewBox="0 0 24 24"><path d="M6 12V8a2 2 0 0 1 4 0v3M10 11V6a2 2 0 0 1 4 0v5M14 11V7a2 2 0 0 1 4 0v7a6 6 0 0 1-6 6h-1c-3 0-4-2-6-5l-1-2a1.6 1.6 0 0 1 2.6-1.8L8 13"/></svg>',
    b: '<svg viewBox="0 0 24 24"><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/></svg>',
    s: '<svg viewBox="0 0 24 24"><path d="M12 2l2.6 6.6L21 9.3l-5 4.4 1.5 6.8L12 17l-5.5 3.5L8 13.7 3 9.3l6.4-.7z"/></svg>'
  };
  function cluster(pl) {
    return '<div class="cluster c' + pl + '"><div class="pad" data-pad data-player="' + pl + '"><div class="base"><i class="ch u"></i><i class="ch d"></i><i class="ch l"></i><i class="ch r"></i><div class="knob"></div></div></div>' +
      '<div class="btns">' +
      '<div class="tb p" data-btn="16" data-player="' + pl + '">' + TICON.p + '<small>P</small></div>' +
      '<div class="tb k" data-btn="32" data-player="' + pl + '">' + TICON.k + '<small>K</small></div>' +
      '<div class="tb g" data-btn="64" data-player="' + pl + '">' + TICON.g + '<small>G</small></div>' +
      '<div class="tb b" data-btn="128" data-player="' + pl + '">' + TICON.b + '<small>B</small></div>' +
      '<div class="tb s" data-sp="1" data-player="' + pl + '" aria-label="Special">' + TICON.s + '<small>SP</small></div></div></div>';
  }
  U.isTouch = function () { return U._touch || (window.matchMedia && matchMedia('(pointer: coarse)').matches); };
  U.touchControls = function (mode) {
    var t = $('#touch');
    var show = U.isTouch() && (mode === 'cpu' || mode === 'local' || mode === 'online' || mode === 'train');
    t.hidden = !show;
    applyTouchPrefs();
    if (!show) return;
    var two = mode === 'local';
    t.classList.toggle('two', two);
    t.innerHTML = cluster(0) + (two ? cluster(1) : '');
  };
  function applyTouchPrefs() {
    var t = $('#touch');
    t.style.setProperty('--tsz', store('mma.touchSize') || '1');
    t.style.setProperty('--topa', ((+(store('mma.touchOpacity') || 80)) / 100).toFixed(2));
  }

  /* ================= HUD ================= */
  var hudCache = {};
  function setW(el, key, v) { if (hudCache[key] === v) return; hudCache[key] = v; el.style.transform = 'scaleX(' + v + ')'; }
  function setT(el, key, v) { if (hudCache[key] === v) return; hudCache[key] = v; el.textContent = v; }
  U.hudFor = function (info) {
    hudCache = {};
    var h = $('#hud');
    h.hidden = false;
    var s = MMA.game && MMA.game.state;
    $$('.side', h).forEach(function (sd, i) {
      $('.name', sd).textContent = info.names[i];
      sd.classList.toggle('isyou', info.you === i);
      sd.style.setProperty('--acc', charCol(s ? defAt(s.p[i].ch) : null));
    });
    h.classList.toggle('online', !!info.online);
    $('#pauseBtn').hidden = false;
    $('#trainMoves').hidden = !(MMA.game && MMA.game.mode === 'train');
    $('#trainEcl').hidden = !(MMA.game && MMA.game.mode === 'train' && typeof MMA.game.practiceEclipse === 'function');
    var rd = $('.rdots', h); rd.innerHTML = '';
    for (var i = 0; i < (info.rounds || 3); i++) rd.appendChild(document.createElement('span'));
  };
  U.syncPause = function () { var G = MMA.game, b = $('#pEcl'); if (b) b.hidden = !(G && G.mode === 'train' && typeof G.practiceEclipse === 'function'); var r = $('#pause [data-act=restart]'); if (r) r.hidden = G && G.mode === 'online'; };
  U.hideHud = function () { $('#meters').hidden = true; $('#inputs').hidden = true; $('#hud').hidden = true; $('#card').className = ''; card.k = ''; $('#tape').hidden = true; $('#touch').hidden = true; $('#rotate').hidden = true; };
  function fmt(frames) { var s = Math.ceil(frames / 60); return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2); }
  U.fmt = fmt;

  var card = { k: '' };
  function setCard(txt, sub, cls, acc) {
    var key = txt + '|' + sub + '|' + cls + '|' + acc;
    if (card.k === key) return; card.k = key;
    var c = $('#card');
    c.className = txt ? 'on ' + (cls || '') : '';
    if (acc) c.style.setProperty('--acc', acc); else c.style.removeProperty('--acc');
    $('span', c).textContent = txt; $('small', c).textContent = sub || '';
  }
  U.hud = function (s, info) {
    var h = $('#hud');
    if (!s || h.hidden) return;
    var sides = $$('.side', h);
    for (var i = 0; i < 2; i++) {
      var f = s.p[i], sd = sides[i];
      var hv = Math.max(0, f.hp / 1000), hbar = $('.hp', sd), prev = hudCache['hv' + i];
      setW($('.hp i', sd), 'hp' + i, hv.toFixed(3));
      setW($('.hp b', sd), 'hb' + i, hv.toFixed(2));   // ghost trail: CSS holds it ~0.4 s, then slides it down
      if (prev != null && prev - hv > 0.06) { hbar.classList.toggle('hit', false); void hbar.offsetWidth; hbar.classList.toggle('hit', true); }
      hudCache['hv' + i] = hv;
      var dz = hv > 0 && hv < 0.25;
      if (hudCache['dz' + i] !== dz) { hudCache['dz' + i] = dz; hbar.classList.toggle('danger', dz); }
      if (f.mt != null) {
        var mv = Math.max(0, Math.min(1, f.mt / 1000)), spb = $('.sp', sd);
        setW($('.sp i', sd), 'mt' + i, mv.toFixed(3));
        var full = mv >= 1;
        if (hudCache['sf' + i] !== full) { hudCache['sf' + i] = full; spb.classList.toggle('full', full); }
      }
      var wins = 0; (s.cards || []).forEach(function (c) { if (c && c[i] > c[1 - i]) wins++; });
      if (hudCache['pw' + i] !== wins) { hudCache['pw' + i] = wins; $$('.pips span', sd).forEach(function (pp, j) { pp.classList.toggle('on', j < wins); }); }
      setW($('.st i', sd), 'st' + i, Math.max(0, f.sta / 1000).toFixed(3));
      var low = f.sta < 250;
      if (hudCache['lo' + i] !== low) { hudCache['lo' + i] = low; $('.st', sd).classList.toggle('low', low); }
      if (hudCache['kd' + i] !== f.kd) { hudCache['kd' + i] = f.kd; $('.kds', sd).innerHTML = new Array(f.kd + 1).join('<span></span>'); }
    }
    var tm = s.ph === PH.INTRO ? s.roundTime : s.tm;
    setT($('.timer', h), 'tm', s.train ? '∞' : String(Math.max(0, Math.ceil(tm / 60))));
    var lowT = s.ph === PH.FIGHT && s.tm <= 600 && !s.train;
    if (hudCache.lowT !== lowT) { hudCache.lowT = lowT; $('.timer', h).classList.toggle('low', lowT); }
    var dk = s.round + ':' + s.cards.length;
    if (hudCache.dots !== dk) {
      hudCache.dots = dk;
      $$('.rdots span', h).forEach(function (d, j) {
        var c = s.cards[j];
        d.className = c ? (c[0] > c[1] ? 'w0' : c[1] > c[0] ? 'w1' : 'cur') : (j === s.round - 1 ? 'cur' : '');
      });
    }
    if (info && info.online) {
      setT($('.ping', h), 'ping', info.ping != null ? Math.round(info.ping) + ' ms' : '');
      var w = !!info.waiting;
      if (hudCache.wait !== w) { hudCache.wait = w; $('.net', h).classList.toggle('wait', w); }
    }
    // cards (the winner's accent colour on the stoppage cards)
    var names = (info && info.names) || s.names;
    var tape = s.ph === PH.INTRO && s.round === 1 && s.phT < 135;
    if (hudCache.tape !== tape) { hudCache.tape = tape; $('#tape').hidden = !tape; }
    var wAcc = s.winner >= 0 ? charCol(defAt(s.p[s.winner].ch)) : '';
    if (s.ph === PH.INTRO) {
      if (tape) setCard('', '');
      else setCard(s.round === s.rounds ? 'FINAL ROUND' : 'ROUND ' + s.round, s.round === s.rounds ? '' : 'of ' + s.rounds, 'round');
    } else if (s.ph === PH.FIGHT) {
      if (s.roundTime - s.tm < 45 && !s.train) setCard('FIGHT', '', 'go'); else setCard('', '');
    } else if (s.ph === PH.ROUNDEND) {
      setCard(s.phT < 70 ? 'TIME' : 'END OF ROUND ' + s.round, '', 'round');
    } else if ((s.ph === PH.KO || s.ph === PH.END) && s.ecl && s.ecl !== 3) {
      setCard('', '');   // Eclipse / Mercy: the renderer draws the setup card, cinematic and stamp
    } else if (s.ph === PH.KO) {
      setCard(s.method === 2 ? 'TKO' : 'KO', s.phT > 40 && s.winner >= 0 ? names[s.winner] + ' wins' : '', 'big', wAcc);
    } else if (s.ph === PH.END) {
      if (s.method === 3) setCard('DECISION', names[s.winner] + ' wins', 'dec', wAcc);
      else if (s.method === 5) setCard('DRAW', '', 'dec');
      else if (s.method === 4) setCard('WIN', 'by forfeit', 'dec', wAcc);
      else setCard(s.method === 2 ? 'TKO' : 'KO', s.winner >= 0 ? names[s.winner] + ' wins' : '', 'big', wAcc);
    }
  };
  U.tape = function (names, lv) {
    var s = MMA.game && MMA.game.state, d = s ? [defAt(s.p[0].ch), defAt(s.p[1].ch)] : [null, null];
    function v(i, fn, fb) { return d[i] ? esc(fn(d[i])) : fb; }
    function wpn(x) { return x.weapon ? x.weapon.name || x.weapon.kind : 'Unarmed'; }
    function kg(x) { return ((x.physics && x.physics.mass) || 85) + ' kg'; }
    function tr(x) { return x.trait ? x.trait.name : ''; }
    function sty(x) { return x.style || ''; }
    var rows = [['Style', v(0, sty, ''), v(1, sty, '')], ['Weapon', v(0, wpn, ''), v(1, wpn, '')], ['Weight', v(0, kg, ''), v(1, kg, '')], ['Trait', v(0, tr, ''), v(1, tr, '')]];
    var html = '<div class="tt">Tale of the tape</div><table><tr class="names"><td style="color:' + charCol(d[0]) + '">' + esc(names[0]) + '</td><td class="k">vs</td><td style="color:' + charCol(d[1]) + '">' + esc(names[1]) + '</td></tr>';
    rows.forEach(function (r) { html += '<tr><td>' + r[1] + '</td><td class="k">' + r[0] + '</td><td>' + r[2] + '</td></tr>'; });
    $('#tape').innerHTML = html + '</table>';
  };

  /* ================= results ================= */
  var res = { w: -1, ch: [0, 0], t: 0 };
  function playerLabels(info) {
    var m = MMA.game.mode;
    if (m === 'cpu') return [U.name(), 'CPU · ' + (LEVELS[info.lv] || 'Normal')];
    if (m === 'local') return ['Player 1', 'Player 2'];
    if (m === 'online') return info.you === 0 ? [U.name(), 'Opponent'] : ['Opponent', U.name()];
    if (m === 'train') return [U.name(), 'Dummy'];
    return ['CPU', 'CPU'];
  }
  U.results = function (s, info) {
    var names = info.names, w = s.winner, SI = SIM.STAT, lab = playerLabels(info);
    var who = s.method === 5 || w < 0 ? 'Draw' : (info.you === w ? 'You win' : info.you === 1 - w && info.you >= 0 ? 'You lose' : names[w] + ' wins');
    var Dw = w >= 0 ? defAt(s.p[w].ch) : null;
    $('.res-who').textContent = who;
    $('#results .panel').style.setProperty('--acc', w >= 0 ? charCol(Dw) : '#ffffff');
    $('.res-sub').textContent = w >= 0 ? lab[w] + ' as ' + names[w] : '';
    var how = ['', 'KO', 'TKO', 'Decision', 'Forfeit', 'Draw'][s.method] || '';
    if (s.ecl === 4) how = 'Finisher Combo: ' + (Dw && Dw.finisher ? Dw.finisher.name : '');
    else if (s.ecl === 6) how = 'Mercy';
    $('.res-how').textContent = (s.method === 5 ? '' : 'by ' + how + ' · ') + 'Round ' + s.endRound + ' · ' + fmt(s.endTime);
    var a = s.p[0].st, b = s.p[1].st, D0 = defAt(s.p[0].ch), D1 = defAt(s.p[1].ch);
    function acc(x) { return x[SI.thrown] ? Math.round(100 * x[SI.landed] / x[SI.thrown]) + '%' : '-'; }
    function ctl(x) { return fmt(x[SI.ctrl]); }
    var rows = [[a[SI.landed] + '/' + a[SI.thrown], 'Strikes landed', b[SI.landed] + '/' + b[SI.thrown]], [acc(a), 'Accuracy', acc(b)],
      [a[SI.sig], 'Significant', b[SI.sig]], [a[SI.td] + '/' + a[SI.tdAtt], 'Takedowns', b[SI.td] + '/' + b[SI.tdAtt]], [a[SI.kd], 'Knockdowns', b[SI.kd]], [ctl(a), 'Control', ctl(b)]];
    if (SI.eclipse != null) rows.push([a[SI.eclipse] | 0, 'Finisher Combos', b[SI.eclipse] | 0]);
    if (SI.mercy != null && ((a[SI.mercy] | 0) + (b[SI.mercy] | 0)) > 0) rows.push([a[SI.mercy] | 0, 'Mercy bows', b[SI.mercy] | 0]);
    var head = '<tr class="hd"><th style="color:' + charCol(D0) + '">' + esc(names[0]) + '<small>' + esc(lab[0]) + '</small></th><th></th><th style="color:' + charCol(D1) + '">' + esc(names[1]) + '<small>' + esc(lab[1]) + '</small></th></tr>';
    $('.stats').innerHTML = head + rows.map(function (r) { return '<tr><td>' + r[0] + '</td><td class="k">' + r[1] + '</td><td>' + r[2] + '</td></tr>'; }).join('');
    var cards = '';
    if (s.method === 3 || s.method === 5) {
      var t = [0, 0]; s.cards.forEach(function (c) { t[0] += c[0]; t[1] += c[1]; });
      cards = 'Judges: ' + t[0] + '–' + t[1] + ' (' + s.cards.map(function (c) { return c[0] + '-' + c[1]; }).join(', ') + ')';
    }
    $('.res-cards').textContent = cards;
    var rb = $('#results [data-act=rematch] span'); if (rb) rb.textContent = 'Rematch';
    res.w = w; res.ch = [s.p[0].ch, s.p[1].ch]; res.t = 0;
    $('#resCv').hidden = !Dw;
    U.show('results');
  };
  function drawResults(dt) {
    res.t += dt * 60;
    var cv = $('#resCv'); if (cv.hidden) return;
    var c = fitCanvas(cv); if (!c) return;
    var w = c.w, h = c.h, x = c.x;
    x.clearRect(0, 0, w, h);
    var D = defAt(res.ch[res.w]); if (!D) return;
    var rgb = hexRgb(charCol(D));
    var g = x.createRadialGradient(w / 2, h * 0.55, 4, w / 2, h * 0.55, h * 0.7);
    g.addColorStop(0, 'rgba(' + rgb + ',0.55)'); g.addColorStop(1, 'rgba(' + rgb + ',0)');
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    var M = SIM.M, len = (SIM.MOVES[M.WIN] && SIM.MOVES[M.WIN].len) || 90;
    drawPose(x, fakeF(res.ch[res.w], 1, M.IDLE, res.t, 0), res.t, w / 2, h * 0.96, h * 0.84 / 200, colrOf(D), -1, Math.min(1, res.t / 9));
  }

  /* ================= notation + move lists ================= */
  var ARW = { F: '&rarr;', B: '&larr;', U: '&uarr;', D: '&darr;', DF: '&#8600;', FD: '&#8600;', DB: '&#8601;', BD: '&#8601;', UF: '&#8599;', FU: '&#8599;', UB: '&#8598;', BU: '&#8598;' };
  var ARLBL = { F: 'forward', B: 'back', U: 'up', D: 'down', DF: 'down-forward', FD: 'down-forward', DB: 'down-back', BD: 'down-back', UF: 'up-forward', FU: 'up-forward', UB: 'up-back', BU: 'up-back' };
  var BTNLBL = { P: 'punch', K: 'kick', G: 'grab', B: 'block' };
  U.notation = function (str) {
    var t = String(str || '').replace(/\s/g, '').toUpperCase(), out = [], lbl = [];
    if (/^[PKGB](\+[PKGB])+$/.test(t)) {
      t.split('+').forEach(function (b, i) { if (i) out.push('<span class="pl">+</span>'); out.push('<span class="bt ' + b + '">' + b + '</span>'); lbl.push(BTNLBL[b]); });
      return '<span class="nt" role="img" aria-label="' + lbl.join(' and ') + ' together">' + out.join('') + '</span>';
    }
    var plus = t.lastIndexOf('+'), head = plus >= 0 ? t.slice(0, plus) : '', btn = plus >= 0 ? t.slice(plus + 1) : t;
    if (!/^[PKGB]$/.test(btn)) { head = t; btn = ''; }
    if (head) head.split(',').forEach(function (k, i) { if (i) out.push('<span class="pl">,</span>'); out.push('<span class="ar">' + (ARW[k] || esc(k)) + '</span>'); lbl.push(ARLBL[k] || k); });
    if (btn) { if (out.length) out.push('<span class="pl">+</span>'); out.push('<span class="bt ' + btn + '">' + btn + '</span>'); lbl.push(BTNLBL[btn]); }
    return '<span class="nt" role="img" aria-label="' + esc(lbl.join(', ')) + '">' + out.join('') + '</span>';
  };
  function combNotation(inp) { return String(inp).split(',').map(function (x) { return U.notation(x); }).join('<span class="pl sep">›</span>'); }
  function eclRangeLabel(D) {
    var r = D && D.finisher && D.finisher.range;
    if (r === 'far') return 'Any range'; if (r === 'mid') return 'Mid range'; if (r === 'close') return 'Close range';
    var px = SIM.eclRange ? SIM.eclRange(D) : 110;
    return px > 600 ? 'Any range' : px > 140 ? 'Mid range' : 'Close range';
  }
  U.eclRangeLabel = eclRangeLabel;
  U.moveListHTML = function (D) {
    if (!D) return '<p>No fighter selected.</p>';
    var h = '<div class="ml">';
    if (D.finisher) h += '<section class="ml-hero ecl">' + icon('eclipse') + '<div><small>Finisher Combo · ' + esc(eclRangeLabel(D)) + '</small><b>' + esc(D.finisher.name) + '</b><p>' + esc(D.finisher.tip || 'After a standing KO, while the loser is dazed.') + '</p></div><div class="in">' + U.notation('P+K') + '<small class="ecl-tap">or tap SP</small></div></section>' +
      '<section class="ml-hero mercy"><svg viewBox="0 0 24 24"><path d="M12 4a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5zM7 21l2-7-3-3 6-1 6 1-3 3 2 7"/></svg><div><small>Mercy · same window</small><b>Mercy Bow</b><p>Spare them instead: hold back and press Block while FINISHER COMBO! is up.</p></div><div class="in"><span class="nt" role="img" aria-label="Back and Block"><span class="ar">←</span><span class="pl">+</span><span class="bt B">B</span></span></div></section>';
    if (D.super) h += '<section class="ml-hero sup"><svg viewBox="0 0 24 24"><path d="M13 2 4 14h7l-1 8 9-12h-7z"/></svg><div><small>Super · full meter</small><b>' + esc(D.super.name) + '</b><p>' + esc(D.super.tip || '') + '</p></div><div class="in">' + U.notation('G+K') + '</div></section>';
    h += '<h4>Specials</h4><table>';
    (D.specials || []).forEach(function (sp) { h += '<tr><td class="n">' + esc(sp.name) + (sp.meter ? ' <small class="cost">' + Math.round(sp.meter / 10) + '% meter</small>' : '') + '</td><td class="i">' + U.notation(sp.input) + '</td><td class="t">' + esc(sp.tip || '') + '</td></tr>'; });
    h += '</table>';
    if (D.combos && D.combos.length) {
      h += '<h4>Combos</h4><table>';
      D.combos.forEach(function (c) { h += '<tr><td class="n">' + esc(c.name) + '</td><td class="i">' + combNotation(c.input) + '</td><td class="t">' + esc(c.tip || '') + '</td></tr>'; });
      h += '</table>';
    }
    var NL = { P: 'P', FP: 'F+P', BP: 'B+P', DP: 'D+P', UP: 'U+P', K: 'K', FK: 'F+K', BK: 'B+K', DK: 'D+K', UK: 'U+K', G: 'G', DG: 'D+G' };
    h += '<h4>Normals</h4><table>';
    for (var k in NL) {
      var id = D._nm && D._nm[k]; if (id == null || id < 0) continue;
      var full = SIM.moveName(id), gen = full.indexOf(D.id + '.') !== 0;
      var nm = full.replace(D.id + '.', '').replace(/_/g, ' ').toLowerCase();
      h += '<tr' + (gen ? ' class="gen"' : '') + '><td class="n cap">' + esc(nm) + (gen ? ' <small class="gen">(engine default)</small>' : '') + '</td><td class="i">' + U.notation(NL[k]) + '</td><td class="t"></td></tr>';
    }
    var ex = [['Ground strike', D.gnp, 'P', 'on top'], ['Clinch strike', D.clinch && D.clinch.P, 'P', 'in clinch'], ['Clinch knee', D.clinch && D.clinch.K, 'K', 'in clinch']];
    ex.forEach(function (e) { h += '<tr' + (e[1] ? '' : ' class="gen"') + '><td class="n cap">' + esc(e[1] ? e[1].replace(/_/g, ' ').toLowerCase() : e[0].toLowerCase()) + (e[1] ? '' : ' <small class="gen">(engine default' + (D.weapon && e[0] === 'Ground strike' ? ', weapon swing' : '') + ')</small>') + '</td><td class="i">' + U.notation(e[2]) + ' <small class="ctx">' + e[3] + '</small></td><td class="t"></td></tr>'; });
    h += '</table>';
    h += '<h4>Trait and passive</h4><div class="ml-tp">';
    if (D.trait) h += '<div><small>Trait</small><b>' + esc(D.trait.name) + '</b><p>' + esc(D.trait.desc || '') + '</p></div>';
    if (D.passive) h += '<div><small>Passive</small><b>' + esc(D.passive.name) + '</b><p>' + esc(D.passive.desc || '') + '</p></div>';
    h += '</div><p class="ml-tip">Enter sequences as quick rolls, each direction within about a third of a second, then press the button. Dash ' + U.notation('F,F') + ' · backdash ' + U.notation('B,B') + '.</p></div>';
    return h;
  };
  U.moveList = function (D) {
    if (!D) {
      var G = MMA.game, s = G && G.state;
      if (s && G.inFight()) D = defAt(s.p[Math.max(0, G.info && G.info.you >= 0 ? G.info.you : 0)].ch);
      else D = MMA.chars.get(store('mma.char') || 0) || roster()[0];
    }
    $('#mlTitle').textContent = D ? D.name : 'Move list';
    $('#mlSub').textContent = D ? 'Move list · ' + (D.style || '') : '';
    $('#movelist .panel').style.setProperty('--acc', charCol(D));
    $('#mlBody').innerHTML = U.moveListHTML(D);
    $('#mlBody').scrollTop = 0;
    U.show('movelist');
  };
  function showStory(D) {
    if (!D) return;
    $('#stTitle').textContent = D.name;
    $('#story .panel').style.setProperty('--acc', charCol(D));
    $('#stBody').innerHTML = '<p class="st-style">' + esc(D.style || '') + ' · ' + esc(arenaName(D.homeArena)) + '</p><p class="st-text">' + esc(D.backstory || '') + '</p>' +
      (D.trait ? '<p class="st-k"><b>' + esc(D.trait.name) + '.</b> ' + esc(D.trait.desc || '') + '</p>' : '') +
      (D.passive ? '<p class="st-k"><b>' + esc(D.passive.name) + '.</b> ' + esc(D.passive.desc || '') + '</p>' : '');
    U.show('story');
  }

  /* ================= settings ================= */
  function vols() { try { var v = JSON.parse(store('mma.vol') || ''); if (v && v.sfx != null) return v; } catch (e) {} return { sfx: 1, music: 0.7 }; }
  function swSet(name, on) { var b = $('.sw[data-set=' + name + ']'); if (b) { b.classList.toggle('on', !!on); b.setAttribute('aria-checked', on ? 'true' : 'false'); } }
  function applyPrefs() {
    var R = MMA.renderer, rm = reduceMotion();
    document.body.classList.toggle('reduce-motion', rm);
    if (R) { R.reduceMotion = rm; if ('shakeScale' in R) R.shakeScale = store('mma.shake') === '0' ? 0 : 1; }
    var A = MMA.audio;
    if (A && A.setVolume) try { A.setVolume(vols()); } catch (e) {}
    applyTouchPrefs();
  }
  function refreshSettings() {
    var A = MMA.audio, R = MMA.renderer;
    $('#setName').value = (store('arcade.name') || '').trim();
    swSet('sound', !(A && A.isMuted()));
    swSet('shake', store('mma.shake') !== '0');
    swSet('motion', reduceMotion());
    swSet('inputs', store('mma.inputs') !== '0');
    $('#rowShake').hidden = !(R && 'shakeScale' in R);
    var hasVol = !!(A && A.setVolume);
    $$('.srow.vol').forEach(function (r) { r.hidden = !hasVol; });
    if (hasVol) { var v = vols(); $('#volSfx').value = Math.round(v.sfx * 100); $('#volMus').value = Math.round(v.music * 100); }
    var Mu = MMA.music; $('#rowMusic').hidden = !(Mu && 'volume' in Mu) || hasVol;
    if (Mu && 'volume' in Mu) $('#volMusic').value = Math.round((+Mu.volume || 0) * 100);
    var ts = store('mma.touchSize') || '1';
    $$('#tSize button').forEach(function (b) { var on = b.dataset.v === ts; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); });
    $('#tOpa').value = store('mma.touchOpacity') || 80;
  }
  function bindSettings() {
    $('#setBody').addEventListener('click', function (e) {
      var b = e.target.closest('.sw');
      if (b) {
        click();
        var k = b.dataset.set, A = MMA.audio;
        if (k === 'sound' && A) { A.setMuted(!A.isMuted()); document.body.classList.toggle('muted', A.isMuted()); }
        if (k === 'shake') store('mma.shake', store('mma.shake') === '0' ? '1' : '0');
        if (k === 'motion') store('mma.reduceMotion', reduceMotion() ? '0' : '1');
        if (k === 'inputs') store('mma.inputs', store('mma.inputs') === '0' ? '1' : '0');
        applyPrefs(); refreshSettings(); return;
      }
      var t = e.target.closest('#tSize button'); if (t) { click(); store('mma.touchSize', t.dataset.v); applyPrefs(); refreshSettings(); }
    });
    $('#tOpa').addEventListener('input', function () { store('mma.touchOpacity', this.value); applyPrefs(); });
    function vol() { store('mma.vol', JSON.stringify({ sfx: $('#volSfx').value / 100, music: $('#volMus').value / 100 })); applyPrefs(); }
    $('#volMusic').addEventListener('input', function () { if (MMA.music) MMA.music.volume = this.value / 100; });
    $('#volSfx').addEventListener('input', vol); $('#volMus').addEventListener('input', vol);
    $('#setName').addEventListener('change', function () { saveName(this.value); });
    $('#setName').addEventListener('keydown', function (e) { e.stopPropagation(); if (e.key === 'Enter') this.blur(); });
  }

  /* ================= how to play ================= */
  var how = { i: 0 };
  function howGo(i) {
    var pages = $$('#howPages article'); how.i = Math.max(0, Math.min(pages.length - 1, i));
    pages.forEach(function (p, j) { p.hidden = j !== how.i; });
    $$('#howTabs button').forEach(function (b, j) { b.classList.toggle('on', j === how.i); b.setAttribute('aria-selected', j === how.i); });
    $$('#howDots i').forEach(function (d, j) { d.classList.toggle('on', j === how.i); });
    $('[data-act=howPrev]').disabled = how.i === 0;
    $('[data-act=howNext] span').textContent = how.i === pages.length - 1 ? 'Done' : 'Next';
    $('#howPages').scrollTop = 0;
    var tb = $$('#howTabs button')[how.i], tw = $('#howTabs');
    if (tb && tw) tw.scrollLeft = Math.max(0, tb.offsetLeft - (tw.clientWidth - tb.offsetWidth) / 2);
  }
  function bindHow() {
    var pages = $$('#howPages article');
    $('#howTabs').innerHTML = pages.map(function (p, j) { return '<button role="tab" data-pg="' + j + '">' + esc(p.dataset.pg) + '</button>'; }).join('');
    $('#howDots').innerHTML = pages.map(function () { return '<i></i>'; }).join('');
    $('#howTabs').addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) { click(); howGo(+b.dataset.pg); } });
    howGo(0);
  }

  /* ================= silhouettes on menu canvases ================= */
  function fakeF(ch, face, move, frame, i) {
    var M = SIM.M, FX = SIM.FX;
    return { i: i | 0, ch: ch, x: 0, y: 0, vx: 0, face: face, move: move, mq: Math.max(0, Math.round(frame * 4)), pm: move, pq: 0, bq: move === M.IDLE ? 64 : Math.min(64, Math.round(frame * 4)),
      vr: 0, ctl: 0, sta: 1000, hp: 1000, mt: 0, fL: 24 * FX * face, fR: -27 * FX * face, sw: 0, stF: 0, stT: 0, stA: 0 };
  }
  function drawF(c, f, frame, X, Y, k, colr, rimDir) {
    try { MMA.renderer.drawFighter(c, f, { frame: frame | 0, ts: 4 }, X, Y, k, colr, rimDir); } catch (e) { if (!U._dfErr) { U._dfErr = 1; console.warn('menu silhouette', e); } }
  }
  function fitCanvas(cv, maxDpr) {
    var w = cv.clientWidth, h = cv.clientHeight; if (!w || !h) return null;
    var dpr = Math.min(maxDpr || 2, devicePixelRatio || 1);
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    var x = cv.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { x: x, w: w, h: h, dpr: dpr };
  }
  function specialMoves(D) {
    if (!D || !D._res) return [];
    var out = [];
    (D.specials || []).forEach(function (sp) { var m = D._res(sp.move); if (m >= 0 && SIM.MOVES[m]) out.push(m); });
    if (D.super) { var m = D._res(D.super.move); if (m >= 0 && SIM.MOVES[m]) out.push(m); }
    return out;
  }
  // on hover: a beat of stance, then one signature special, then back to stance (no looping showreel)
  function showcase(D, t) {
    var M = SIM.M, sp = specialMoves(D), tt = t - 12;
    if (!sp.length || tt < 0) return { move: M.IDLE, fr: t };
    var m = sp[0], len = SIM.MOVES[m].len || 40;
    return tt < len ? { move: m, fr: tt } : { move: M.IDLE, fr: t };
  }
  // lock-in reaction drawn over the stance: rear fist raised up and back beside the head (clear of the face),
  // lead hand pushed out toward the opponent, chin up. Applied through a one-call override of pose.params (UI-only).
  function drawPose(c, f, frame, X, Y, k, colr, rimDir, taunt) {
    var PO = MMA.pose;
    if (!taunt || !PO || !PO.params) return drawF(c, f, frame, X, Y, k, colr, rimDir);
    var orig = PO.params, e = 1 - Math.pow(1 - taunt, 3);
    PO.params = function (ff, ss) {
      var o = orig.apply(PO, arguments); if (ff !== f) return o;
      var q = {}; for (var kk in o) q[kk] = o[kk];
      function mix(a, b) { return a + (b - a) * e; }
      q.rh = [mix(o.rh[0], -15), mix(o.rh[1], 40)]; q.re = 1;
      q.lh = [mix(o.lh[0], 40), mix(o.lh[1], 10)];
      q.hn = mix(o.hn, 0.02); q.sp = mix(o.sp, 0.02); q.tw = mix(o.tw, 0.3);
      return q;
    };
    try { drawF(c, f, frame, X, Y, k, colr, rimDir); } finally { PO.params = orig; }
  }

  /* ================= character select (versus layout) ================= */
  // fighter web along the bottom: one row in landscape, a 6 + 5 honeycomb in portrait (the last tile is Random)
  var COLS = 6;
  function syncCols() { COLS = tall() ? 6 : nTiles(); }
  var sel = { mode: null, act: null, need: 1, p: [], phase: 'off', vsT: 0, arena: 'home', timer: 0, frame: 0, built: false };
  function nTiles() { return roster().length + 1; }
  function RND() { return roster().length; }
  function tileRC(i) { return i < COLS ? [0, i] : [1, i - COLS]; }
  function charOfTile(i) { var L = roster(); return i < L.length ? L[i].index : -1; }
  function tileOfChar(ci) { var L = roster(); for (var i = 0; i < L.length; i++) if (L[i].index === ci) return i; return 0; }
  function shown(p) {   // roster index shown for player p, or -1 (random / unknown)
    var P = sel.p[p]; if (!P) return -1;
    if (sel.mode === 'train' && p === 1) return sel.p[0].locked && sel.dummy >= 0 ? sel.dummy : -1;   // random sparring partner, revealed on lock
    if (sel.mode === 'online' && p === 1) return -1;
    if (P.locked) return P.pick;
    return charOfTile(P.i);
  }
  function activeP() {   // who a tap, the Lock button and the shared keys drive
    if (sel.need === 1) return sel.p[0] && sel.p[0].locked ? -1 : 0;
    if (!sel.p[0].locked) return 0;
    return sel.p[1].locked ? -1 : 1;
  }
  U.select = function (mode, act) {
    var L = roster();
    if (mode === 'cvc') mode = 'cpu';
    if (!L.length) { launch(mode, act, [0, 0], null); return; }
    sel.mode = mode; sel.act = act; sel.need = mode === 'cpu' || mode === 'local' ? 2 : 1; sel.phase = 'pick'; sel.vsT = 0;
    sel.timer = mode === 'online' ? 20 : 0;
    var saved = MMA.chars.index(store('mma.char') || ''), t0 = saved >= 0 && MMA.chars.get(saved) ? tileOfChar(saved) : 0;
    var t1 = mode === 'local' ? (t0 + 1) % L.length : mode === 'cpu' ? RND() : t0;
    sel.dummy = -1;
    sel.p = [{ i: t0, t: 0, locked: false, pick: -1, lockT: 0, last: -2 }, { i: t1, t: 0, locked: false, pick: -1, lockT: 0, last: -2 }];
    U.hideHud();
    buildSel();
    var scr = document.getElementById('select'); scr.dataset.mode = mode;
    U.show('select');
    $('#selTitle').textContent = mode === 'local' ? 'Choose your fighters' : 'Choose your fighter';
    $('#selMode').textContent = { cpu: 'vs CPU · ' + LEVELS[U.level()], local: 'Local 2P', train: 'Training', online: act === 'create' ? 'Online · Create room' : act === 'join' || (act && act.join) ? 'Online · Join room' : 'Online · Quick match' }[mode] || '';
    $('#selVs').classList.toggle('timed', mode === 'online');
    $('#selTimer').textContent = mode === 'online' ? '20' : '';
    $('#vsSplash').classList.remove('on'); scr.classList.remove('vsing');
    arenaChip();
    renderSel(true);
  };
  function buildSel() {
    syncCols();
    if (sel.built === COLS) return; sel.built = COLS;
    var L = roster(), h = '';
    L.forEach(function (D, i) {
      var rc = tileRC(i);
      h += '<button class="tile r' + rc[0] + '" data-ti="' + i + '" role="option" style="--c:' + charCol(D) + ';--rgb:' + hexRgb(charCol(D)) + '" aria-label="' + esc(D.name + ', ' + (D.style || '')) + '"><canvas></canvas><span class="tn">' + esc(D.name) + '</span><span class="tg t0"></span><span class="tg t1"></span></button>';
    });
    h += '<button class="tile rnd r1" data-ti="' + L.length + '" role="option" aria-label="Random fighter"><b>?</b><span class="tn">Random</span><span class="tg t0"></span><span class="tg t1"></span></button>';
    $('#selGrid').innerHTML = h;
  }
  function ptag(p) { return p === 0 ? (sel.mode === 'local' ? '1P' : 'YOU') : sel.mode === 'cpu' ? 'CPU' : sel.mode === 'local' ? '2P' : sel.mode === 'train' ? 'DUMMY' : 'RIVAL'; }
  function cardHTML(p) {
    var ci = shown(p), D = ci >= 0 ? defAt(ci) : null, P = sel.p[p], a = activeP();
    var state = P.locked ? 'Locked in' : (a === p || (sel.mode === 'local' && !P.locked)) ? 'Choosing' : sel.mode === 'cpu' && p === 1 ? 'Up next' : '';
    if (sel.mode === 'online' && p === 1) state = 'Matched online';
    if (sel.mode === 'train' && p === 1) state = sel.p[0].locked ? 'Sparring partner' : 'Random partner';
    var h = '<div class="ptag-row"><span class="ptag">' + ptag(p) + '</span><span class="pstate">' + state + '</span></div>';
    if (!D) {
      var unk = sel.mode === 'online' && p === 1;
      h += '<h3 class="pname">' + (unk ? 'Opponent' : 'Random') + '</h3><div class="pstyle">' + (unk ? 'Revealed at the bell' : sel.mode === 'cpu' && p === 1 ? 'Lock in for a random opponent' : 'Any of the ten') + '</div>';
      return h;
    }
    h += '<h3 class="pname">' + esc(D.name) + '</h3><div class="pstyle">' + esc(D.style || '') + '</div>';
    h += '<button class="icon-btn sm pml" data-act="selMoves" data-p="' + p + '" aria-label="' + esc(D.name) + ' move list" title="Move list">' + icon('list') + '</button>';
    return h;
  }
  var cardKey = ['', ''];
  function renderSel(force) {
    if (!sel.p.length) return;
    var a = activeP();
    for (var p = 0; p < 2; p++) {
      var ci = shown(p), P = sel.p[p], D = ci >= 0 ? defAt(ci) : null;
      var key = ci + '|' + P.locked + '|' + a + '|' + sel.mode;
      var el = $('#pc' + p);
      if (force || key !== cardKey[p]) {
        cardKey[p] = key; el.innerHTML = cardHTML(p);
        el.style.setProperty('--c', charCol(D)); el.classList.toggle('locked', P.locked); el.classList.toggle('unknown', !D);
        el.classList.toggle('active', a === p || (sel.mode === 'local' && !P.locked));
      }
      if (P.last !== ci) { P.last = ci; P.t = 0; }
    }
    var showP2 = sel.need === 2;
    $$('#selGrid .tile').forEach(function (b) {
      var i = +b.dataset.ti;
      var on0 = sel.p[0].i === i, on1 = showP2 && sel.p[1].i === i;
      b.classList.toggle('c0', on0); b.classList.toggle('c1', on1); b.classList.toggle('both', on0 && on1);
      b.classList.toggle('lk0', on0 && sel.p[0].locked); b.classList.toggle('lk1', on1 && sel.p[1].locked);
      $('.t0', b).textContent = on0 ? ptag(0) : ''; $('.t1', b).textContent = on1 ? ptag(1) : '';
      b.setAttribute('aria-selected', on0 || on1);
    });
    var lk = $('#selLock');
    lk.disabled = a < 0 || sel.phase !== 'pick';
    $('#selLock span').textContent = sel.mode === 'local' ? (a === 1 ? 'Lock in 2P' : 'Lock in 1P') : sel.mode === 'cpu' && a === 1 ? 'Lock CPU fighter' : sel.mode === 'online' ? 'Lock in' : 'Lock in';
    lk.classList.toggle('p2', a === 1);
    $('#selHint').textContent = U.isTouch() ? 'Tap a fighter, then tap again or Lock in' : sel.mode === 'local' ? '1P: WASD, J lock, K back   ·   2P: arrows, Enter lock, Backspace back' : 'Arrows or WASD to move  ·  Enter or J to lock in  ·  Esc or K to go back';
  }
  function moveCur(p, dr, dc) {
    var P = sel.p[p]; if (!P || P.locked || sel.phase !== 'pick') return;
    var rc = tileRC(P.i), n = nTiles(), ni;
    if (dr) {
      var r = rc[0] + dr; if (r < 0 || r > 1 || nTiles() <= COLS) return;
      ni = r === 0 ? Math.min(COLS - 1, rc[1]) : COLS + Math.min(n - COLS - 1, rc[1]);
    } else {
      var rowLen = rc[0] === 0 ? Math.min(COLS, n) : n - COLS;   // one row in landscape: wraps the whole web
      ni = (rc[0] === 0 ? 0 : COLS) + ((rc[1] + dc) % rowLen + rowLen) % rowLen;
    }
    if (ni === P.i) return;
    P.i = ni; click(); renderSel();
  }
  function setCur(p, i) { var P = sel.p[p]; if (!P || P.locked || sel.phase !== 'pick' || P.i === i) return; P.i = i; renderSel(); }
  function lock(p) {
    var P = sel.p[p]; if (!P || P.locked || sel.phase !== 'pick') return;
    var ci = charOfTile(P.i);
    if (ci < 0) { var other = p === 0 ? (sel.p[1].locked ? sel.p[1].pick : -1) : sel.p[0].pick; ci = MMA.game.randomChar(other); }
    P.pick = ci; P.locked = true; P.lockT = 0;
    if (p === 0) store('mma.char', defAt(ci).id);
    if (p === 0 && sel.mode === 'train') sel.dummy = MMA.game.randomChar(ci);
    sfx('block'); sfx('slam');
    if (MMA.music && MMA.music.event) try { MMA.music.event('lockin'); } catch (e) {}
    var tile = $('#selGrid .tile[data-ti="' + P.i + '"]');
    if (tile) { tile.classList.remove('flash'); void tile.offsetWidth; tile.classList.add('flash'); }
    renderSel();
    var cd = $('#pc' + p); cd.classList.remove('stamp'); void cd.offsetWidth; cd.classList.add('stamp');
    if (sel.mode === 'train') { var c1 = $('#pc1'); c1.classList.remove('stamp'); void c1.offsetWidth; c1.classList.add('stamp'); }
    var done = sel.p[0].locked && (sel.need === 1 || sel.p[1].locked);
    if (done) {
      if (sel.mode === 'online') { sel.phase = 'go'; setTimeout(goLaunch, 450); }
      else { sel.phase = 'vs'; sel.vsT = 0; vsSplash(); }
    }
  }
  U._lock = lock;
  function unlock(p) { var P = sel.p[p]; if (!P || !P.locked || sel.phase !== 'pick') return false; P.locked = false; click(); renderSel(); return true; }
  function selBack(p) {
    if (sel.phase !== 'pick') return;
    if (p == null) p = sel.need === 2 && sel.p[1].locked ? 1 : 0;
    if (unlock(p)) return;
    if (sel.mode === 'local' && p === 1) return;
    leaveSelect();
  }
  function leaveSelect() { sel.phase = 'off'; var G = MMA.game; if (G && G.inFight()) G.home(); else U.show('home'); }
  function resolvedArena() {
    var A = arenaList();
    if (sel.arena === 'random') return A.length ? (Math.random() * A.length) | 0 : null;
    if (typeof sel.arena === 'number') return sel.arena;
    return null;
  }
  function vsSplash() {
    var picks = [sel.p[0].pick, sel.mode === 'train' ? sel.dummy : sel.p[1].pick];
    sel.arenaIdx = resolvedArena();
    var ai = sel.arenaIdx != null ? sel.arenaIdx : MMA.game.arenaFor(picks[1]), A = arenaList();
    var sp = $('#vsSplash');
    [0, 1].forEach(function (p) {
      var D = defAt(picks[p]);
      $('.v' + p, sp).innerHTML = '<small class="who">' + esc(ptag(p)) + '</small><b style="color:' + charCol(D) + '">' + esc(D ? D.name : '') + '</b><small>' + esc(D ? D.style || '' : '') + '</small>';
    });
    $('#vsArena').textContent = A[ai] ? A[ai].name : '';
    sp.classList.add('on'); $('#select').classList.add('vsing');
    sfx('roar', { v: 0.5, d: 1 });
  }
  function goLaunch() {
    if (sel.phase === 'off') return;
    var mode = sel.mode, picks = [sel.p[0].pick, mode === 'train' ? sel.dummy : sel.p[1].pick];
    var arena = mode === 'online' ? resolvedArena() : sel.arenaIdx;
    sel.phase = 'off';
    $('#vsSplash').classList.remove('on'); $('#select').classList.remove('vsing');
    launch(mode, sel.act, picks, arena);
  }
  function launch(mode, act, picks, arena) {
    var G = MMA.game, o = { p1: picks[0], p2: picks[1] };
    if (arena != null) o.arena = arena;
    if (mode === 'cpu') G.startCPU(U.level(), o);
    else if (mode === 'local') G.startLocal(o);
    else if (mode === 'train') { var to = { p2: picks[1] }; if (arena != null) to.arena = arena; G.startTraining(picks[0], to); }
    else if (mode === 'online') {
      if (MMA.net) MMA.net.char = picks[0] | 0;
      U.show('home');
      if (act && act.join) U.join(act.join, arena);
      else if (act === 'create') U.create(arena);
      else if (act === 'join') U.joinPrompt(arena);
      else U.quick(arena);
    }
  }
  function arenaChip() {
    var A = arenaList();
    $('#selArena').textContent = sel.arena === 'random' ? 'Random arena' : typeof sel.arena === 'number' && A[sel.arena] ? A[sel.arena].name : 'Home arena';
  }
  // where the two big fighters stand, in css px of the select canvas
  // floor line and height for each flank fighter. Picking: big, either side of centre, feet on the plates' line.
  // Versus splash: pushed out to the edges (landscape) or stacked diagonally (portrait) so the names sit in clear space.
  function selLayout(W, H) {
    var g = $('#selGrid').getBoundingClientRect(), top = 64, vs = sel.phase === 'vs';
    if (tall()) {
      if (vs) return [{ x: W * 0.28, y: H * 0.5, h: Math.min(H * 0.4, W * 0.9) }, { x: W * 0.72, y: H * 0.9, h: Math.min(H * 0.4, W * 0.9) }];
      var y = Math.min($('#pc0').getBoundingClientRect().top, $('#pc1').getBoundingClientRect().top) - 2, hh = Math.min(y - top - 6, W * 0.74);
      return [{ x: W * 0.25, y: y, h: hh }, { x: W * 0.75, y: y, h: hh }];
    }
    var fy = g.top - 6, h2 = Math.min(fy - top + 4, W * 0.42);
    if (vs) return [{ x: W * 0.1, y: H - 6, h: Math.min(H * 0.8, W * 0.3) }, { x: W * 0.9, y: H - 6, h: Math.min(H * 0.8, W * 0.3) }];
    return [{ x: W * 0.27, y: fy, h: h2 }, { x: W * 0.73, y: fy, h: h2 }];
  }
  function drawSel() {
    var cv = $('#selCv'), c = fitCanvas(cv, 1.5); if (!c) return;
    var x = c.x, W = c.w, H = c.h, L = selLayout(W, H), t = sel.frame;
    x.fillStyle = '#09060d'; x.fillRect(0, 0, W, H);
    var vsE = sel.phase === 'vs' && !reduceMotion() ? Math.min(1, sel.vsT / 0.3) : 1, ease = 1 - Math.pow(1 - vsE, 3);
    for (var p = 0; p < 2; p++) {
      var ci = shown(p), D = ci >= 0 ? defAt(ci) : null, lay = L[p], P = sel.p[p];
      var rgb = D ? (WASH[D.homeArena] || hexRgb(charCol(D))) : '120,120,150';
      var cx = lay.x, top = lay.y - lay.h;
      // home arena colour wash, light shaft and floor pool
      var g = x.createRadialGradient(cx, top + lay.h * 0.45, 4, cx, top + lay.h * 0.45, lay.h * 1.05);
      g.addColorStop(0, 'rgba(' + rgb + ',0.5)'); g.addColorStop(0.5, 'rgba(' + rgb + ',0.15)'); g.addColorStop(1, 'rgba(' + rgb + ',0)');
      x.fillStyle = g; x.fillRect(0, 0, W, H);
      var sh = x.createLinearGradient(0, Math.max(0, top - lay.h * 0.4), 0, lay.y);
      sh.addColorStop(0, 'rgba(' + rgb + ',0)'); sh.addColorStop(0.3, 'rgba(' + rgb + ',0.28)'); sh.addColorStop(1, 'rgba(' + rgb + ',0.03)');
      var st0 = Math.max(0, top - lay.h * 0.4);
      x.fillStyle = sh; x.beginPath(); x.moveTo(cx - lay.h * 0.1, st0); x.lineTo(cx + lay.h * 0.1, st0); x.lineTo(cx + lay.h * 0.4, lay.y); x.lineTo(cx - lay.h * 0.4, lay.y); x.closePath(); x.fill();
      var fl = x.createRadialGradient(cx, lay.y, 2, cx, lay.y, lay.h * 0.5);
      fl.addColorStop(0, 'rgba(' + rgb + ',0.5)'); fl.addColorStop(1, 'rgba(' + rgb + ',0)');
      x.save(); x.translate(cx, lay.y); x.scale(1, 0.12); x.translate(-cx, -lay.y); x.fillStyle = fl; x.beginPath(); x.arc(cx, lay.y, lay.h * 0.5, 0, Math.PI * 2); x.fill(); x.restore();
      var slide = (1 - ease) * W * 0.5 * (p === 0 ? -1 : 1);
      if (!D) {
        x.fillStyle = 'rgba(0,0,0,0.7)'; x.font = '800 ' + Math.round(lay.h * 0.55) + 'px "Barlow Condensed", sans-serif'; x.textAlign = 'center'; x.fillText('?', cx + slide, lay.y - lay.h * 0.22); x.textAlign = 'left';
        continue;
      }
      var face = p === 0 ? 1 : -1, M = SIM.M, mv, fr;
      var lockedNow = P.locked || (sel.mode === 'train' && p === 1 && sel.p[0].locked);
      var taunt = 0;
      if (sel.phase === 'vs' || (sel.mode === 'train' && p === 1)) { mv = M.IDLE; fr = t; }
      else if (lockedNow) { mv = M.IDLE; fr = t; taunt = Math.min(1, (sel.mode === 'train' && p === 1 ? sel.p[0].lockT : P.lockT) / 9); }
      else { var sc = showcase(D, P.t); mv = sc.move; fr = sc.fr; }
      x.save();
      // (training partner drawn at full strength: it is a real fighter now)
      drawPose(x, fakeF(ci, face, mv, fr, p), t, cx + slide, lay.y, lay.h / 200, colrOf(D), p === 0 ? 1 : -1, taunt);
      x.restore();
    }
    if (!tall()) {
      var dv = x.createLinearGradient(0, 0, 0, H);
      dv.addColorStop(0, 'rgba(255,240,220,0)'); dv.addColorStop(0.45, 'rgba(255,240,220,0.14)'); dv.addColorStop(1, 'rgba(255,240,220,0)');
      x.fillStyle = dv; x.fillRect(W / 2 - 0.5, 0, 1, H);
    }
    var vg = x.createRadialGradient(W / 2, H * 0.5, Math.min(W, H) * 0.25, W / 2, H * 0.5, Math.max(W, H) * 0.75);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.6)');
    x.fillStyle = vg; x.fillRect(0, 0, W, H);
  }
  var tileT = 0;
  function drawTiles() {
    var L = roster();
    $$('#selGrid .tile canvas').forEach(function (cv, i) {
      var c = fitCanvas(cv, 2); if (!c) return;
      var x = c.x, T = c.w, Hh = c.h, D = L[i]; if (!D) return;
      x.clearRect(0, 0, T, Hh);
      var fr = sel.frame + i * 17, f = fakeF(D.index, 1, SIM.M.IDLE, fr, 2), sc = (MMA.renderer.bodyOf(f).sc) || 1;
      var k = Hh / 74 / sc, hx = 0, hy = 165;
      try { var J = MMA.pose.solve(f, { frame: fr | 0, ts: 4 }); if (J && J.H) { hx = J.H[0]; hy = J.H[1]; } } catch (e) {}
      // centre the head a little above the middle: head-and-shoulders crop
      drawF(x, f, fr, T * 0.5 - hx * k * sc, Hh * 0.36 + hy * k * sc, k, colrOf(D), -1);
    });
  }
  function selTick(dt) {
    sel.frame += dt * 60;
    sel.p.forEach(function (P) { P.t += dt * 60; if (P.locked) P.lockT += dt * 60; });
    if (sel.phase === 'pick' && sel.timer > 0) {
      sel.timer -= dt;
      var r = Math.max(0, sel.timer / 20);
      $('#selVs .ring .t').style.strokeDashoffset = (289 * (1 - r)).toFixed(1);
      $('#selTimer').textContent = Math.ceil(Math.max(0, sel.timer));
      $('#selVs').classList.toggle('hurry', sel.timer < 5);
      if (sel.timer <= 0) lock(0);
    }
    if (sel.phase === 'vs') { sel.vsT += dt; if (sel.vsT > (reduceMotion() ? 0.9 : 1.3)) goLaunch(); }
    if (cur !== 'select') return;
    drawSel();
    tileT += dt; if (tileT > 1 / 24) { tileT = 0; drawTiles(); }
  }
  function bindSelect() {
    var grid = $('#selGrid');
    grid.addEventListener('click', function (e) {
      var b = e.target.closest('.tile'); if (!b) return;
      var i = +b.dataset.ti, a = activeP(); if (a < 0) return;
      if (sel.p[a].i === i) lock(a); else { click(); setCur(a, i); }
    });
    grid.addEventListener('pointerover', function (e) {
      if (e.pointerType !== 'mouse') return;
      var b = e.target.closest('.tile'); if (!b) return;
      var a = activeP(); if (a >= 0) setCur(a, +b.dataset.ti);
    });
    document.addEventListener('keydown', function (e) {
      if (cur !== 'select' || (e.target && /^(INPUT|TEXTAREA)$/.test(e.target.tagName))) return;
      U._kbd = true;
      var k = e.key, c = e.code, two = sel.mode === 'local', a = activeP(), hit = true;
      var p1 = two ? 0 : Math.max(0, a);
      var onBtn = e.target && e.target.closest && e.target.closest('button:not(.tile)');
      if (c === 'KeyA') moveCur(p1, 0, -1); else if (c === 'KeyD') moveCur(p1, 0, 1); else if (c === 'KeyW') moveCur(p1, -1, 0); else if (c === 'KeyS') moveCur(p1, 1, 0);
      else if (c === 'KeyJ') lock(p1);
      else if (!two && (k === 'Enter' || k === ' ')) { if (onBtn) return; lock(p1); }
      else if (c === 'KeyK') selBack(two ? 0 : null);
      else if (k === 'Escape' || (!two && k === 'Backspace')) selBack(null);
      else if (k === 'ArrowLeft') moveCur(two ? 1 : p1, 0, -1); else if (k === 'ArrowRight') moveCur(two ? 1 : p1, 0, 1);
      else if (k === 'ArrowUp') moveCur(two ? 1 : p1, -1, 0); else if (k === 'ArrowDown') moveCur(two ? 1 : p1, 1, 0);
      else if (two && (k === 'Enter' || c === 'Numpad1' || c === 'Comma')) { if (onBtn && k === 'Enter') return; lock(1); }
      else if (two && (k === 'Backspace' || c === 'Numpad2' || c === 'Period')) selBack(1);
      else hit = false;
      if (hit) { e.preventDefault(); e.stopPropagation(); }
    });
    var cv = $('#selCv'), sx = null;
    cv.addEventListener('pointerdown', function (e) { sx = e.clientX; });
    cv.addEventListener('pointerup', function (e) { if (sx == null) return; var d = e.clientX - sx; sx = null; var a = activeP(); if (a >= 0 && Math.abs(d) > 40) moveCur(a, 0, d < 0 ? 1 : -1); });
  }
  U._sel = sel;
  U._selLayout = function () { var c = $('#selCv'); return selLayout(c.clientWidth, c.clientHeight); };

  /* ================= arena select ================= */
  var arT = 0, arTime = 0;
  function openArenas() {
    var A = arenaList(), h = '';
    h += '<button class="atile opt' + (sel.arena === 'home' ? ' on' : '') + '" data-ar="home"><div class="ath home">' + icon('home') + '</div><b>Home arena</b><small>Opponent\'s home ground</small></button>';
    h += '<button class="atile opt' + (sel.arena === 'random' ? ' on' : '') + '" data-ar="random"><div class="ath rnd">' + icon('dice') + '</div><b>Random</b><small>Any of the six</small></button>';
    A.forEach(function (a, i) { h += '<button class="atile' + (sel.arena === i ? ' on' : '') + '" data-ar="' + i + '"><canvas class="ath"></canvas><b>' + esc(a.name) + '</b><small>' + esc(a.kind || '') + '</small></button>'; });
    $('#arenaGrid').innerHTML = h;
    U.show('arenas');
    arT = 1;
  }
  function drawArenas(dt) {
    arTime += dt; arT += dt; if (arT < 1 / 30) return; arT = 0;
    var A = arenaList();
    $$('#arenaGrid canvas.ath').forEach(function (cv, j) {
      var c = fitCanvas(cv, 1.5); if (!c || !A[j]) return;
      try { A[j].draw(c.x, { x: 0, k: c.h / 300, fy: c.h * 0.86 }, arTime, c.w, c.h, {}); } catch (e) { if (!U._arErr) { U._arErr = 1; console.warn('arena thumb', e); } }
    });
  }
  function bindArenas() {
    $('#arenaGrid').addEventListener('click', function (e) {
      var b = e.target.closest('.atile'); if (!b) return;
      click(); var v = b.dataset.ar; sel.arena = v === 'home' || v === 'random' ? v : +v;
      arenaChip(); U.back();
    });
  }

  /* ================= in-fight extras: meters, training input display ================= */
  var ARU = { 6: '&rarr;', 4: '&larr;', 8: '&uarr;', 2: '&darr;', 3: '&#8600;', 1: '&#8601;', 9: '&#8599;', 7: '&#8598;' };
  var inpCache = '', spLog = [];
  U.logSpecial = function (name) { spLog.unshift(name); if (spLog.length > 3) spLog.pop(); inpCache = ''; };
  U.extras = function (s, info) {
    var m = $('#meters');
    var show = !!(s && MMA.game.mode !== 'demo' && s.p[0].mt != null);
    if (m.hidden === show) m.hidden = !show;
    if (show) for (var i = 0; i < 2; i++) {
      var v = Math.max(0, Math.min(1, s.p[i].mt / 1000)), el = $('.m' + i, m);
      setW($('i', el), 'mt' + i, v.toFixed(3));
      var full = v >= 1;
      if (hudCache['mf' + i] !== full) { hudCache['mf' + i] = full; el.classList.toggle('full', full); var sp = $('#touch .c' + i + ' .tb.s'); if (sp) sp.classList.toggle('full', full); }
    }
    var ip = $('#inputs'), tr = MMA.game.mode === 'train' && !!s && store('mma.inputs') !== '0';
    if (ip.hidden === tr) ip.hidden = !tr;
    if (!tr) return;
    var f = s.p[0], key = f.hq.join(',') + '|' + f.ht[0] + '|' + f.pin + '|' + spLog.join(',');
    if (key === inpCache) return; inpCache = key;
    var h = '';
    for (var j = 0; j < 8; j++) if (f.hq[j] && s.frame - f.ht[j] < 90) h = '<div class="row nt"><span class="ar">' + ARU[f.hq[j]] + '</span>' + (j === 0 ? btnChips(f.pin) : '') + '</div>' + h;
    spLog.forEach(function (n) { h += '<div class="row sp">' + esc(n) + '</div>'; });
    ip.innerHTML = h;
  };
  function btnChips(b) { var o = ''; if (b & 16) o += '<span class="bt P">P</span>'; if (b & 32) o += '<span class="bt K">K</span>'; if (b & 64) o += '<span class="bt G">G</span>'; if (b & 128) o += '<span class="bt B">B</span>'; return o; }
  // touch Special button: plays the character's first special (or the super with a full meter) as an input macro
  U.fireSpecial = function (pl) {
    var G = MMA.game, s = G.state; if (!s) return;
    var f = s.p[pl], D = SIM.defOf(f); if (!D) return;
    var str = D.super && f.mt >= (D.super.meter || 1000) ? 'G+K' : D.specials && D.specials[0] ? D.specials[0].input : null;
    if (str) MMA.input.macro(pl, SIM.macro(str, f.face));
  };

  /* ================= menu loop (rAF; U.menuTick(dt) steps it in headless tests) ================= */
  function tick(dt) {
    dt = Math.min(0.1, Math.max(0, dt));
    if (base === 'home' && MMA.game && !MMA.game.inFight()) homeTick(dt);
    if (base === 'select' || sel.phase === 'vs') selTick(dt);
    if (cur === 'arenas') drawArenas(dt);
    if (cur === 'results') drawResults(dt);
    pollPads();
  }
  U.menuTick = function (dt) { U._manual = true; tick(dt == null ? 1 / 60 : dt); };
  var lastT = 0;
  function loop(t) {
    var dt = lastT ? (t - lastT) / 1000 : 1 / 60; lastT = t;
    if (!U._manual) tick(dt);
    requestAnimationFrame(loop);
  }

  /* ================= gamepads in menus ================= */
  var pads = [{}, {}];
  function pollPads() {
    if (!cur || !navigator.getGamepads) return;
    var gp; try { gp = navigator.getGamepads(); } catch (e) { return; }
    if (!gp) return;
    for (var n = 0; n < 2; n++) {
      var g = gp[n]; if (!g) continue;
      var st = pads[n], ax = g.axes || [], bt = g.buttons || [];
      var pr = function (i) { return !!(bt[i] && bt[i].pressed); };
      var dir = pr(14) || ax[0] < -0.5 ? 'l' : pr(15) || ax[0] > 0.5 ? 'r' : pr(12) || ax[1] < -0.5 ? 'u' : pr(13) || ax[1] > 0.5 ? 'd' : '';
      var now = performance.now(), A = pr(0), B = pr(1);
      if (dir && (dir !== st.dir || now - st.t > 200)) { st.t = now + (dir !== st.dir ? 180 : 0); padDir(n, dir); }
      st.dir = dir;
      if (A && !st.A) padA(n);
      if (B && !st.B) padB(n);
      st.A = A; st.B = B;
    }
  }
  function padDir(n, d) {
    U._kbd = true;
    if (cur === 'select') { var p = sel.mode === 'local' ? n : Math.max(0, activeP()); moveCur(p, d === 'u' ? -1 : d === 'd' ? 1 : 0, d === 'l' ? -1 : d === 'r' ? 1 : 0); return; }
    var scr = document.getElementById(cur); if (!scr) return;
    var list = $$('button:not([disabled]):not([hidden]), input', scr).filter(function (b) { return b.offsetParent; });
    if (!list.length) return;
    var i = list.indexOf(document.activeElement), step = d === 'u' || d === 'l' ? -1 : 1;
    list[i < 0 ? 0 : (i + step + list.length) % list.length].focus();
  }
  function padA(n) {
    if (cur === 'select') { lock(sel.mode === 'local' ? n : Math.max(0, activeP())); return; }
    var a = document.activeElement; if (a && a.click && a !== document.body) a.click(); else { U._kbd = true; focusFirst(cur); }
  }
  function padB(n) {
    if (cur === 'select') { selBack(sel.mode === 'local' ? n : null); return; }
    if (cur === 'pause') { MMA.game.resume(); return; }
    if (cur && cur !== 'home' && cur !== 'results') U.back();
  }

  /* ================= wiring ================= */
  U.init = function () {
    // menu hover / focus tick (mouse and keyboard only; taps already click)
    var lastHov = null, lastHovT = 0;
    function hov(el) {
      if (!el || el === lastHov || el.disabled) return; lastHov = el;
      var now = performance.now(); if (now - lastHovT < 50) return; lastHovT = now;
      if (MMA.audio && MMA.audio.sfx) try { MMA.audio.sfx('click', { v: 0.22 }); } catch (e) {}
    }
    document.addEventListener('pointerover', function (e) { if (e.pointerType === 'mouse') hov(e.target.closest && e.target.closest('.btn, .icon-btn, .chip, .seg button')); });
    document.addEventListener('focusin', function (e) { if (U._kbd) hov(e.target.closest && e.target.closest('.btn, .icon-btn, .chip, .seg button, .tile')); });
    try { localStorage.removeItem('mma.gore'); localStorage.removeItem('mma.color'); } catch (e) {}
    // menus that cover the whole screen own the backdrop: skip the fight renderer underneath (UI_REQUESTS.md #1)
    var rf = MMA.renderFrame;
    if (rf && !rf._ui) { MMA.renderFrame = function () { if (document.body.classList.contains('own-bg')) return; return rf.apply(this, arguments); }; MMA.renderFrame._ui = 1; }
    $('#lvl').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      click(); store('mma.level', b.dataset.lv); refreshHome();
    });
    var hn = $('#homeName');
    hn.addEventListener('change', function () { saveName(hn.value); });
    hn.addEventListener('keydown', function (e) { e.stopPropagation(); if (e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); saveName(hn.value); hn.blur(); } });
    document.addEventListener('click', function (e) {
      var b = e.target.closest('[data-act]'); if (!b || b.disabled) return;
      var a = b.dataset.act, G = MMA.game, p = +b.dataset.p || 0;
      click();
      switch (a) {
        case 'cpu': U.punch(); U.select('cpu'); break;
        case 'local': U.punch(); U.select('local'); break;
        case 'train': U.punch(); U.select('train'); break;
        case 'quick': if (!net()) { comingSoon(); break; } U.select('online', 'quick'); break;
        case 'create': if (!net()) { comingSoon(); break; } U.select('online', 'create'); break;
        case 'join': if (!net()) { comingSoon(); break; } U.select('online', 'join'); break;
        case 'selLock': lock(activeP()); break;
        case 'selBack': selBack(null); break;
        case 'selMoves': var c1 = shown(p); U.moveList(c1 >= 0 ? defAt(c1) : null); break;
        case 'selStory': var c2 = shown(p); showStory(c2 >= 0 ? defAt(c2) : null); break;
        case 'arenaPick': openArenas(); break;
        case 'settings': U.show('settings'); break;
        case 'moves': if (G.inFight() && !G.paused && G.mode !== 'online') G.pause(); U.moveList(); break;
        case 'joinGo': U.join(($('#codeIn') || {}).value); break;
        case 'cancelOnline': U.cancelOnline(); break;
        case 'copyLink':
          var inp = $('#shareUrl'), url = inp ? inp.value : '';
          if (navigator.share && U.isTouch()) navigator.share({ title: 'Umbra', text: 'Fight me in Umbra', url: url }).catch(function () {});
          else if (navigator.clipboard) navigator.clipboard.writeText(url).then(function () { U.toast('Link copied'); }, function () { inp.select(); });
          else { inp.select(); U.toast('Select the link and copy it'); }
          break;
        case 'howto': howGo(0); U.show('howto'); break;
        case 'howPrev': howGo(how.i - 1); break;
        case 'howNext': if (how.i >= $$('#howPages article').length - 1) U.back(); else howGo(how.i + 1); break;
        case 'back': U.back(); break;
        case 'mute': MMA.audio.setMuted(!MMA.audio.isMuted()); refreshHome(); break;
        case 'resume': G.resume(); break;
        case 'restart': G.rematch(); break;
        case 'practiceEcl': if (G.practiceEclipse) { if (G.paused) G.resume(); G.practiceEclipse(); } break;
        case 'change': var m = G.mode; G.home(); U.select(m === 'cvc' || m === 'demo' || m === 'none' ? 'cpu' : m, m === 'online' ? 'quick' : undefined); break;
        case 'quit': G.home(); break;
        case 'rematch': G.rematch(); break;
      }
    });
    $('#pauseBtn').addEventListener('click', function () { click(); MMA.game.pause(); });
    // Escape closes the top modal (the pause menu itself is handled by the game)
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Tab' || /^Arrow/.test(e.key)) U._kbd = true;
      if (e.key !== 'Escape' || !cur || cur === 'select') return;
      if (isModal(cur) && cur !== 'pause' && cur !== 'results') { e.stopPropagation(); e.preventDefault(); if (cur === 'online') U.cancelOnline(); else U.back(); }
    });
    addEventListener('pointerdown', function () { U._kbd = false; }, { passive: true, capture: true });
    document.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target && e.target.id === 'codeIn') U.join(e.target.value); });
    $('#rotate button').addEventListener('click', function () { $('#rotate').hidden = true; U._rotDismissed = true; });
    addEventListener('touchstart', function () { U._touch = true; }, { passive: true, capture: true });
    MMA.input.bindTouch($('#touch'));
    $('#touch').addEventListener('pointerdown', function (e) { var b = e.target.closest('[data-sp]'); if (!b) return; e.preventDefault(); U.fireSpecial(+b.dataset.player || 0); b.classList.add('on'); setTimeout(function () { b.classList.remove('on'); }, 150); });
    addEventListener('resize', function () { layoutHome(); if (cur === 'select') { buildSel(); renderSel(true); } });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(layoutHome);
    bindSelect(); bindArenas(); bindSettings(); bindHow();
    applyPrefs();
    U.applyColor();
    refreshHome();
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(loop);
  };
  U.rotateHint = function (inFight) {
    var portrait = innerHeight > innerWidth * 1.1;
    $('#rotate').hidden = !(inFight && portrait && U.isTouch() && !U._rotDismissed);
  };
})();

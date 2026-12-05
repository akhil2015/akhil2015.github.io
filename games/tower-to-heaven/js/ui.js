/* Tower to Heaven: DOM screens, HUD, banners, toasts, floating text. */
(function (S) {
  'use strict';
  var U = S.ui = {};
  var $ = S.$;
  var SCREENS = { name: 'scrName', ranks: 'scrRanks', home: 'scrHome', modes: 'scrModes', builds: 'scrBuilds', missions: 'scrMissions', settings: 'scrSettings', pause: 'scrPause', over: 'scrOver' };
  var cur = null, floats = [], fading = false, hudCache = {}, resetArm = 0, backTo = null;
  var proj = null;

  var ICON = {
    classic: '<svg viewBox="0 0 40 40" aria-hidden="true"><rect x="9" y="28" width="22" height="6" rx="1"/><rect x="11" y="20" width="18" height="6" rx="1"/><rect x="13" y="12" width="15" height="6" rx="1"/><rect x="14" y="4" width="12" height="6" rx="1"/></svg>',
    zen: '<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="13" fill="none" stroke-width="3"/><path d="M8 26h24" stroke-width="3" fill="none"/><circle cx="20" cy="16" r="4"/></svg>',
    gale: '<svg viewBox="0 0 40 40" aria-hidden="true" fill="none" stroke-width="3.2" stroke-linecap="round"><path d="M4 14h20a5 5 0 1 0-5-5"/><path d="M4 22h28a5 5 0 1 1-5 5"/><path d="M4 30h12"/></svg>'
  };
  var COIN = '<i class="coin" aria-hidden="true"></i>';

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function click() { S.audio.unlock(); S.audio.sfx('click'); }

  U.init = function () {
    proj = new THREE.Vector3();
    U.gustEl = $('gust');
    document.querySelectorAll('[data-go]').forEach(function (b) {
      b.addEventListener('click', function () { click(); U.show(b.getAttribute('data-go')); });
    });
    document.querySelectorAll('[data-back]').forEach(function (b) {
      b.addEventListener('click', function () {
        click();
        // screens opened from pause or results return there; otherwise home
        var t = backTo; backTo = null;
        if (t === 'pause' && S.game.state !== 'paused') t = null;
        if (t === 'over' && S.game.state !== 'over') t = null;
        U.show(t || 'home');
      });
    });
    $('pSettings').addEventListener('click', function () { click(); backTo = 'pause'; U.show('settings'); });
    $('btnPlay').addEventListener('click', function () { click(); S.game.start(S.save.mode); });
    $('btnPause').addEventListener('click', function (e) { e.stopPropagation(); click(); S.game.pause(); });
    $('btnResume').addEventListener('click', function () { click(); S.game.resume(); });
    $('btnRestart').addEventListener('click', function () { click(); S.game.restart(); });
    $('btnQuit').addEventListener('click', function () { click(); S.game.home(); });
    $('btnRetry').addEventListener('click', function () { click(); S.game.restart(); });
    $('btnHome').addEventListener('click', function () { click(); S.game.home(); });
    $('oRanks').addEventListener('click', function () { click(); if (resMode) rkMode = resMode; backTo = 'over'; U.show('ranks'); });
    $('oBuilds').addEventListener('click', function () { click(); backTo = 'over'; U.show('builds'); });
    $('oShare').addEventListener('click', function () { click(); shareRun(); });
    $('qMusic').addEventListener('click', function () { toggle('music'); renderQuick(); });
    $('qSfx').addEventListener('click', function () { toggle('sfx'); renderQuick(); });
    $('nameForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var n = S.board.clean($('nameInput').value);
      if (n.length < 2) { $('nameErr').textContent = 'At least 2 characters, please.'; S.audio.sfx('deny'); return; }
      click();
      S.save.name = n; S.persist('name'); S.board.sync();
      $('nameInput').blur();
      U.show(nameBack || 'home'); nameBack = null;
    });
    $('meChip').addEventListener('click', function () { click(); U.askName('home'); });
    $('modePrev').addEventListener('click', function () { cycleMode(-1); });
    $('modeNext').addEventListener('click', function () { cycleMode(1); });
    // tap anywhere on the start screen (outside its buttons) to play; swipe sideways to change mode
    (function () {
      var home = $('scrHome'), x0 = null, y0 = 0, moved = false;
      home.addEventListener('pointerdown', function (e) { if (e.target.closest('button')) { x0 = null; return; } x0 = e.clientX; y0 = e.clientY; moved = false; });
      home.addEventListener('pointerup', function (e) {
        if (x0 == null) return;
        var dx = e.clientX - x0, dy = e.clientY - y0; x0 = null;
        if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) { cycleMode(dx < 0 ? 1 : -1); return; }
        if (Math.abs(dx) < 12 && Math.abs(dy) < 12 && cur === 'home') { click(); S.game.start(S.save.mode); }
      });
    })();
    // tap anywhere on the results backdrop (not a button) retries
    $('scrOver').addEventListener('click', function (e) {
      if (e.target.closest('button') || performance.now() - overAt < 450) return;
      click(); S.game.restart();
    });
    U.show('home');
  };

  /* ---------- screens ---------- */
  U.show = function (name) {
    cur = name;
    Object.keys(SCREENS).forEach(function (k) {
      var el = $(SCREENS[k]), on = k === name;
      el.classList.toggle('on', on);
      el.setAttribute('aria-hidden', on ? 'false' : 'true');
    });
    if (name === 'home') renderHome();
    else if (name === 'modes') renderModes();
    else if (name === 'builds') renderBuilds();
    else if (name === 'missions') renderMissions();
    else if (name === 'settings') renderSettings();
    else if (name === 'pause') renderPause();
    else if (name === 'ranks') renderRanks();
    else if (name === 'name') {
      $('nameInput').value = S.save.name || ''; $('nameErr').textContent = '';
      $('nameTitle').textContent = S.save.name ? 'Change your name' : 'Who is building?';
      setTimeout(function () { try { $('nameInput').focus(); } catch (e) {} }, 320);
    }
    U.coins();
  };
  U.current = function () { return cur; };
  U.hideScreens = function () { U.show(null); };
  U.coins = function () {
    document.querySelectorAll('.js-coins').forEach(function (e) { e.textContent = S.fmt(S.save.coins); });
  };
  U.fade = function (cb) {
    if (fading) return;
    fading = true;
    var f = $('fade'); f.classList.add('on');
    setTimeout(function () {
      try { cb(); } finally {
        setTimeout(function () { f.classList.remove('on'); fading = false; }, 60);
      }
    }, 230);
  };

  /* cheapest build not owned yet, or null when everything is owned */
  U.nextBuild = function () {
    var nb = null;
    S.THEMES.forEach(function (th) { if (S.save.owned.indexOf(th.id) < 0 && (!nb || th.price < nb.price)) nb = th; });
    return nb;
  };
  function bar(el, frac) { el.style.width = Math.round(S.clamp(frac, 0, 1) * 100) + '%'; }

  function cycleMode(dir) {
    var o = S.MODE_ORDER, i = o.indexOf(S.save.mode);
    S.save.mode = o[(i + dir + o.length) % o.length]; S.persist('mode'); click();
    renderHome();
    ['homeBest', 'homeMode'].forEach(function (id) { var e = $(id); e.classList.remove('pop'); void e.offsetWidth; e.classList.add('pop'); });
  }
  U.cycleMode = cycleMode;
  function renderHome() {
    var m = S.MODES[S.save.mode] || S.MODES.classic;
    var sc = $('scrHome'); S.MODE_ORDER.forEach(function (id) { sc.classList.toggle('hm-' + id, id === m.id); });
    $('homeMode').textContent = m.name;
    $('homeBestLbl').textContent = 'Best · ' + m.name;
    $('homeBest').textContent = S.fmt(S.save.best[m.id] || 0);
    $('homeDesc').textContent = m.desc;
    $('meName').textContent = S.save.name || 'Set your name';
    $('meAv').textContent = (S.save.name || '?').charAt(0).toUpperCase();

    var open = S.meta.openCount();
    $('misBadge').textContent = open ? String(open) : '';
    $('misBadge').style.display = open ? '' : 'none';
    // daily mission progress drawn as a ring around the Missions icon
    var dm = S.meta.list()[0], dd = S.missionDef(dm.id), f = dm.done ? 1 : Math.min(1, dm.p / dd.n);
    $('misRing').style.setProperty('--p', Math.round(f * 100));
    $('misRing').classList.toggle('full', dm.done);
    // a build is ready to unlock
    var nb = U.nextBuild();
    $('buildDot').classList.toggle('on', !!nb && S.save.coins >= nb.price);
  }

  function renderModes() {
    var el = $('modeList'); el.innerHTML = '';
    S.MODE_ORDER.forEach(function (id) {
      var m = S.MODES[id], b = document.createElement('button');
      b.className = 'mode-card mode-' + id + (S.save.mode === id ? ' sel' : '');
      b.innerHTML = '<span class="mc-ico">' + ICON[id] + '</span>' +
        '<span class="mc-txt"><span class="mc-name">' + esc(m.name) + ' <span class="chip">' + esc(m.tag) + '</span></span>' +
        '<span class="mc-desc">' + esc(m.desc) + '</span>' +
        '<span class="mc-best">Best <b>' + S.fmt(S.save.best[id] || 0) + '</b></span></span>' +
        '<span class="mc-go gbtn pri">Play</span>';
      b.addEventListener('click', function () { click(); S.game.start(id); });
      el.appendChild(b);
    });
  }

  /* build thumbnail: a mini tower drawn from the theme's own texture (or its palette when no texture is available),
     over a sky tinted by the theme's lantern colour. Works for any theme in S.THEMES. */
  function buildThumb(th) {
    var pal = th.palette && th.palette.length ? th.palette : ['#cfc0a8'], url = '';
    try { url = (S.tex && S.tex.preview) ? S.tex.preview(th) : ''; } catch (e) { url = ''; }
    var glow = th.kind === 'neon' || th.glow, lan = th.lantern || pal[0], slabs = '';
    for (var k = 0; k < 5; k++) {
      var col = pal[(k * 2 + 1) % pal.length], wv = 82 - k * 9 + (k % 2) * 3, off = (k % 2 ? 4 : -3);
      var st = 'width:' + wv + '%;margin-left:' + off + '%;background-color:' + (glow ? '#1c1530' : col) + ';';
      if (url) st += 'background-image:url(' + url + ');' + (glow || th.kind === 'glass' ? 'background-blend-mode:normal;' : '');
      else st += 'background-image:linear-gradient(' + col + ',' + pal[(k * 2) % pal.length] + ');';
      if (glow) st += 'box-shadow:0 0 10px ' + col + ',0 2px 4px rgba(0,0,0,.4);';
      slabs += '<span class="bp-slab" style="' + st + '"></span>';
    }
    var sw = pal.slice(0, 6).map(function (c) { return '<i style="background:' + c + '"></i>'; }).join('');
    return '<span class="bp" aria-hidden="true" style="--lan:' + lan + '"><span class="bp-sky"></span><span class="bp-tower">' + slabs + '</span>' +
      '<span class="bp-sw">' + sw + '</span></span>';
  }
  var LOCK = '<svg class="lk" viewBox="0 0 11 13" aria-hidden="true"><path fill="currentColor" d="M2.5 5.5V4a3 3 0 0 1 6 0v1.5h.7c.4 0 .8.4.8.8v5.9c0 .4-.4.8-.8.8H1.8c-.4 0-.8-.4-.8-.8V6.3c0-.4.4-.8.8-.8zm1.5 0h3V4a1.5 1.5 0 0 0-3 0z"/></svg>';
  function renderBuilds() {
    var el = $('buildList'), scroll = el.scrollTop, nOwned = 0;
    el.innerHTML = '';
    S.THEMES.forEach(function (th) {
      var owned = S.save.owned.indexOf(th.id) >= 0, eq = S.save.skin === th.id, afford = S.save.coins >= th.price;
      if (owned) nOwned++;
      var card = document.createElement('button');
      card.className = 'build-card' + (eq ? ' eq' : '') + (owned ? ' owned' : '') + (!owned && !afford ? ' locked' : '') + (!owned && afford ? ' ready' : '');
      var action = eq ? '<span class="bc-state">Equipped</span>' : owned ? '<span class="bc-state gbtn sec">Equip</span>' :
        '<span class="bc-price gbtn ' + (afford ? 'pri' : 'off') + '">' + COIN + S.fmt(th.price) + (afford ? '' : LOCK) + '</span>';
      var tag = eq ? '<span class="bc-tag eq">&#10003;</span>' : (!owned && afford) ? '<span class="bc-tag new">New</span>' : '';
      card.innerHTML = buildThumb(th) + tag + '<span class="bc-name">' + esc(th.name) + '</span>' +
        '<span class="bc-desc">' + esc(th.desc || '') + '</span>' + action;
      card.setAttribute('aria-label', th.name + (eq ? ', equipped' : owned ? ', owned, tap to equip' : ', costs ' + th.price + ' coins' + (afford ? '' : ', locked')));
      card.addEventListener('click', function () {
        if (owned) {
          if (!eq) { S.save.skin = th.id; S.persist('skin'); S.game.setTheme(th.id); click(); }
        } else if (afford) {
          if (S.meta.buy(th.id)) {
            S.audio.unlock(); S.audio.sfx('unlock'); S.buzz([20, 40, 20]);
            S.game.setTheme(th.id);
            U.toast('Unlocked', th.name, 0);
          }
        } else {
          S.audio.unlock(); S.audio.sfx('deny');
          card.classList.remove('shake'); void card.offsetWidth; card.classList.add('shake');
          return;
        }
        renderBuilds(); U.coins();
      });
      el.appendChild(card);
    });
    el.scrollTop = scroll;
    $('bOwned').textContent = nOwned + '/' + S.THEMES.length;
    bar($('bOwnedBar'), nOwned / Math.max(1, S.THEMES.length));
  }

  function renderMissions() {
    var el = $('misList'); el.innerHTML = '';
    S.meta.list().forEach(function (m) {
      var d = S.missionDef(m.id), pct = Math.round(Math.min(1, m.p / d.n) * 100), rw = S.meta.reward(m);
      var li = document.createElement('li');
      li.className = 'mis' + (m.done ? ' done' : '') + (m.daily ? ' daily' : '');
      li.innerHTML = '<div class="mis-top">' + (m.daily ? '<span class="chip">Daily</span>' : '') +
        '<span class="mis-text">' + esc(d.text) + '</span>' +
        '<span class="mis-rw">' + (m.done ? 'Done' : COIN + rw) + '</span></div>' +
        '<div class="bar"><i style="width:' + pct + '%"></i></div>' +
        '<div class="mis-p">' + (m.done ? (m.daily ? 'New daily mission tomorrow' : 'Complete') : S.fmt(Math.min(m.p, d.n)) + ' / ' + S.fmt(d.n)) + '</div>';
      el.appendChild(li);
    });
    var st = S.save.stats;
    $('misStats').textContent = 'Runs ' + S.fmt(st.runs) + ' · Floors raised ' + S.fmt(st.floors) + ' · Perfects ' + S.fmt(st.perfects);
  }

  function toggle(k) {
    S.save.settings[k] = !S.save.settings[k];
    S.persist('settings'); S.audio.unlock(); S.audio.apply();
    if (k === 'haptics' && S.save.settings.haptics) S.buzz(20);
    S.audio.sfx('click');
  }
  function sw(label, k, sub) {
    var on = !!S.save.settings[k];
    return '<div class="set-row"><span><b>' + label + '</b>' + (sub ? '<small>' + sub + '</small>' : '') + '</span>' +
      '<button class="switch" role="switch" aria-checked="' + on + '" data-k="' + k + '" aria-label="' + label + '"><i></i></button></div>';
  }
  function renderSettings() {
    var el = $('setList');
    el.innerHTML = '<div class="set-row"><span><b>Name</b><small id="setNameV"></small></span><button class="btn gbtn sec sm" id="setName">Change</button></div>' + sw('Music', 'music') + sw('Sound effects', 'sfx') + sw('Haptics', 'haptics', 'Vibration on supported phones') +
      '<div class="set-row"><span><b>Tutorial</b><small>Show the first-run hint again</small></span><button class="btn gbtn sec sm" id="setTut">Show</button></div>' +
      '<div class="set-row"><span><b>Reset progress</b><small>Coins, builds, bests and missions</small></span><button class="btn gbtn danger sm" id="setReset">Reset</button></div>' +
      '<p class="fine">Keys: Space or Enter drops a floor, Esc pauses.</p>';
    el.querySelectorAll('.switch').forEach(function (b) {
      b.addEventListener('click', function () { toggle(b.getAttribute('data-k')); renderSettings(); });
    });
    $('setNameV').textContent = (S.save.name || 'Not set') + ' · shown on the leaderboard';
    $('setName').addEventListener('click', function () { click(); U.askName('settings'); });
    $('setTut').addEventListener('click', function () { S.save.tut = 0; S.save.windTip = 0; S.persist('tut'); S.persist('windTip'); click(); U.toast('Tutorial', 'The hint will show on your next run.', 0); });
    $('setReset').addEventListener('click', function () {
      var b = $('setReset');
      if (Date.now() - resetArm > 3000) { resetArm = Date.now(); b.textContent = 'Sure?'; S.audio.sfx('deny'); return; }
      resetArm = 0;
      S.resetSave(); S.persist(); S.meta.ensure(); S.game.setTheme(S.save.skin); S.audio.apply(); S.world.applyQuality();
      U.toast('Progress reset', 'A fresh start.', 0); renderSettings(); U.coins();
    });
  }

  function renderQuick() {
    $('qMusic').setAttribute('aria-pressed', String(!!S.save.settings.music));
    $('qSfx').setAttribute('aria-pressed', String(!!S.save.settings.sfx));
  }
  function renderPause() {
    var m = S.game.mode();
    $('pauseMode').textContent = m.name + ' · Floor';
    $('pauseFloor').textContent = S.fmt(hudCache.fl || 0);
    var pb = S.save.best[m.id] || 0, pf = hudCache.fl || 0;
    $('pauseInfo').textContent = pf > pb && pb > 0 ? 'New best pace' : 'Best ' + S.fmt(Math.max(pb, pf));
    renderQuick();
  }

  /* ---------- results ---------- */
  /* ---------- name + leaderboard ---------- */
  var nameBack = null, rkMode = null, rkReq = 0;
  U.askName = function (back) { nameBack = back || 'home'; U.show('name'); };
  U.boardState = function () { if (cur === 'ranks') renderRanks(); };
  function renderRanks() {
    rkMode = rkMode || S.save.mode;
    $('rkTabs').innerHTML = S.MODE_ORDER.map(function (id) {
      return '<button role="tab" data-m="' + id + '" aria-pressed="' + (id === rkMode) + '">' + esc(S.MODES[id].name) + '</button>';
    }).join('');
    $('rkTabs').querySelectorAll('button').forEach(function (b) {
      b.addEventListener('click', function () { click(); rkMode = b.getAttribute('data-m'); renderRanks(); });
    });
    var list = $('rkList'), note = $('rkNote'), st = S.board.state, req = ++rkReq, mode = rkMode;
    var you = S.save.name || 'You', myBest = S.save.best[mode] || 0;
    list.innerHTML = '';
    if (st === 'connecting') { note.textContent = 'Connecting to the leaderboard...'; skeleton(list); return; }
    if (st === 'offline') {
      note.textContent = 'The global leaderboard is not reachable from this copy of the game. Your own best is below.';
      list.appendChild(rkRow(1, you, myBest, true, true));
      return;
    }
    note.textContent = st === 'readonly' ? 'You can view the board, but this link does not let you post scores.' : 'Loading the top builders...';
    skeleton(list);
    S.board.top(mode, function (rows, myRank) {
      if (req !== rkReq) return;
      list.innerHTML = '';
      if (!rows) {
        note.textContent = 'The leaderboard can\'t be reached right now.';
        list.appendChild(rkEmpty('Can\'t reach the board', 'Check your connection and try again.', 'Retry', function () { renderRanks(); }));
        return;
      }
      note.textContent = rows.length ? (myRank ? 'You are #' + myRank + ' of ' + rows.length + ' in ' + S.MODES[mode].name + '.' : 'Top builders in ' + S.MODES[mode].name + '.') :
        'No towers yet. Play a run and claim the top spot.';
      var me = S.board.me();
      if (!rows.length) list.appendChild(rkEmpty('No towers yet', 'Be the first name on the ' + S.MODES[mode].name + ' board.', 'Play ' + S.MODES[mode].name, function () { S.game.start(mode); }));
      rows.forEach(function (r, i) { list.appendChild(rkRow(i + 1, r.name, r.floors, r.id === me)); });
      if (!myRank && myBest > 0 && rows.length) list.appendChild(rkRow('–', you, myBest, true));
    });
  }
  function skeleton(list) {
    for (var i = 0; i < 5; i++) { var li = document.createElement('li'); li.className = 'rk sk'; li.style.animationDelay = (i * 0.08) + 's';
      li.innerHTML = '<span class="rk-n"></span><span class="sk-bar" style="width:' + (60 - i * 7) + '%"></span><span class="sk-bar sm"></span>'; list.appendChild(li); }
  }
  function rkEmpty(title, sub, btn, fn) {
    var li = document.createElement('li'); li.className = 'rk-empty';
    li.innerHTML = '<span class="re-ico" aria-hidden="true">' + ICON.classic + '</span><b>' + esc(title) + '</b><span>' + esc(sub) + '</span>' +
      (btn ? '<button class="btn gbtn pri sm">' + esc(btn) + '</button>' : '');
    var b = li.querySelector('button'); if (b) b.addEventListener('click', function () { click(); fn(); });
    return li;
  }
  function rkRow(rank, name, floors, me, solo) {
    var li = document.createElement('li');
    li.className = 'rk' + (me ? ' me' : '') + (rank === 1 && !solo ? ' r1' : rank === 2 ? ' r2' : rank === 3 ? ' r3' : '');
    var a = document.createElement('span'); a.className = 'rk-n'; a.textContent = rank;
    var b = document.createElement('span'); b.className = 'rk-name'; b.textContent = name;
    var c = document.createElement('b'); c.textContent = S.fmt(floors);
    li.appendChild(a); li.appendChild(b); li.appendChild(c);
    return li;
  }

  var overAt = 0, resMode = null, lastRes = null;
  U.showResults = function (r) {
    overAt = performance.now(); resMode = r.mode.id; lastRes = r;
    $('oMode').textContent = r.mode.name;
    $('oFloor').textContent = S.fmt(r.floors);
    $('oFloorLbl').textContent = r.floors === 1 ? 'floor raised' : 'floors raised';
    var first = r.isBest && !r.prev;
    $('oNew').textContent = first ? 'First tower' : 'New best';
    $('oNew').classList.toggle('on', r.isBest);
    $('oTitle').textContent = first ? 'First tower' : r.isBest ? 'New best!' : 'Tower fell';
    $('oTitle').classList.toggle('gold', r.isBest);
    $('results').classList.toggle('best', r.isBest && !first);

    // chase bar: how close this run came to the best (or how far it beat it)
    var ch = $('oChase'), gap = r.best - r.floors;
    ch.style.display = first ? 'none' : '';
    if (r.isBest) {
      $('oChaseTxt').textContent = '+' + S.fmt(r.floors - r.prev) + ' over your old best';
      $('oBest').textContent = S.fmt(r.prev);
      ch.className = 'r-chase won';
    } else {
      $('oChaseTxt').textContent = gap <= 3 ? 'So close! ' + gap + ' short of your best' : S.fmt(gap) + ' floors to your best';
      $('oBest').textContent = 'Best ' + S.fmt(r.best);
      ch.className = 'r-chase' + (gap <= 3 ? ' close' : '');
    }
    var cb = $('oChaseBar'); cb.style.transition = 'none'; cb.style.width = '0%';
    $('oChaseMark').style.left = r.isBest ? Math.round(r.prev / Math.max(1, r.floors) * 100) + '%' : '100%';
    setTimeout(function () { cb.style.transition = ''; bar(cb, r.isBest ? 1 : r.floors / Math.max(1, r.best)); }, 120);
    $('oPerf').textContent = r.perfects; $('oStreak').textContent = r.maxStreak;
    $('oGusts').textContent = r.mode.windFrom === Infinity ? '–' : r.gusts;
    $('oCoinNote').textContent = r.mode.coinMul > 1 ? r.mode.coinMul + 'x ' + r.mode.name : '';
    var ul = $('oMis'); ul.innerHTML = '';
    r.missions.forEach(function (m) {
      var li = document.createElement('li');
      li.innerHTML = '<span class="tick" aria-hidden="true"></span><span>' + esc(m.text) + '</span><b>' + COIN + '+' + m.reward + '</b>';
      ul.appendChild(li);
    });
    ul.style.display = r.missions.length ? '' : 'none';
    renderGoals();
    var nb = U.nextBuild(); $('oBuildDot').classList.toggle('on', !!nb && S.save.coins >= nb.price);
    var rk = $('oRank'); rk.style.display = 'none';
    if (S.board.state === 'online' && r.floors > 0) setTimeout(function () {
      S.board.top(r.mode.id, function (rows, myRank) {
        if (!rows || cur !== 'over') return;
        rk.style.display = '';
        rk.textContent = myRank ? 'Global rank #' + myRank + ' in ' + r.mode.name + '  ›' : 'See the global leaderboard  ›';
        rkMode = r.mode.id;
      });
    }, 1500);
    U.show('over');
    // count the coins up
    var el = $('oCoins'), t0 = performance.now(), dur = Math.min(1200, 300 + r.coins * 12), lastV = -1, lastSnd = 0;
    (function step(now) {
      var k = Math.min(1, (now - t0) / dur), v = Math.round(r.coins * (1 - Math.pow(1 - k, 3)));
      if (v !== lastV) { el.textContent = S.fmt(v); if (v > lastV && now - lastSnd > 80) { S.audio.sfx('coin'); lastSnd = now; } lastV = v; }
      if (k < 1 && cur === 'over') requestAnimationFrame(step); else el.textContent = S.fmt(r.coins);
    })(t0);
    if (r.isBest) S.buzz([20, 40, 20]);
  };

  function shareRun() {
    var r = lastRes; if (!r) return;
    var txt = 'I raised ' + r.floors + (r.floors === 1 ? ' floor' : ' floors') + ' in Tower to Heaven (' + r.mode.name + '). How high can you build?';
    var url = location.href.split('#')[0];
    try {
      if (navigator.share) { navigator.share({ title: 'Tower to Heaven', text: txt, url: url }).catch(function () {}); return; }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(txt + ' ' + url).then(function () { U.toast('Copied', 'Paste it to challenge a friend.', 0); },
          function () { U.toast('Share', txt, 0); });
        return;
      }
    } catch (e) {}
    U.toast('Share', txt, 0);
  }

  /* next goals on the results card: the open mission closest to done, and the next build */
  function renderGoals() {
    var box = $('oGoals'), html = '', best = null, bestF = -1;
    S.meta.list().forEach(function (m) {
      if (m.done) return;
      var d = S.missionDef(m.id), f = m.p / d.n;
      if (f > bestF) { bestF = f; best = m; }
    });
    if (best) {
      var d = S.missionDef(best.id);
      html += '<div class="goal"><span class="g-ico" aria-hidden="true">&#9873;</span><span class="g-mid"><span class="g-t">' + esc(d.text) +
        '</span><span class="bar"><i style="width:' + Math.round(bestF * 100) + '%"></i></span></span><span class="g-r">' + S.fmt(best.p) + '/' + S.fmt(d.n) + '</span></div>';
    }
    var nb = U.nextBuild();
    if (nb) {
      var ready = S.save.coins >= nb.price;
      html += '<div class="goal' + (ready ? ' ready' : '') + '"><span class="g-ico" aria-hidden="true">&#9650;</span><span class="g-mid"><span class="g-t">' +
        (ready ? 'Unlock <b>' + esc(nb.name) + '</b>' : 'Next build: <b>' + esc(nb.name) + '</b>') + '</span><span class="bar"><i style="width:' +
        Math.round(Math.min(1, S.save.coins / nb.price) * 100) + '%"></i></span></span>' +
        (ready ? '<button class="btn gbtn pri sm" id="oUnlock">' + COIN + S.fmt(nb.price) + '</button>' : '<span class="g-r">' + COIN + S.fmt(S.save.coins) + '/' + S.fmt(nb.price) + '</span>') + '</div>';
    }
    box.innerHTML = html;
    box.style.display = html ? '' : 'none';
    var ub = $('oUnlock');
    if (ub) ub.addEventListener('click', function () {
      if (S.meta.buy(nb.id)) {
        S.audio.unlock(); S.audio.sfx('unlock'); S.buzz([20, 40, 20]);
        S.game.setTheme(nb.id); U.toast('Unlocked and equipped', nb.name, 0); U.coins(); renderGoals();
      }
    });
  }

  /* ---------- HUD ---------- */
  U.hud = function (on) { $('hud').classList.toggle('on', on); };
  U.setHud = function (fl, best, streak, coins) {
    if (hudCache.fl !== fl) {
      $('hFloor').textContent = fl;
      if (fl > 0) {
        var e = $('hFloor'), perf = streak > 0 && streak > (hudCache.streak || 0);
        e.classList.remove('pop', 'perf'); void e.offsetWidth; e.classList.add(perf ? 'perf' : 'pop');
      }
    }
    if (hudCache.best !== best) $('hBest').textContent = 'Best ' + S.fmt(best);
    if (hudCache.streak !== streak) {
      var c = $('hCombo');
      c.textContent = streak > 1 ? 'Perfect x' + streak : '';
      c.classList.toggle('hot', streak >= 5);
      if (streak > 1) { c.classList.remove('pop'); void c.offsetWidth; c.classList.add('pop'); }
    }
    if (hudCache.coins !== coins) {
      $('hCoins').textContent = S.fmt(coins);
      if (coins > 0) { var cp = $('hCoins').parentNode; cp.classList.remove('pop'); void cp.offsetWidth; cp.classList.add('pop'); }
    }
    hudCache = { fl: fl, best: best, streak: streak, coins: coins };
  };
  U.tutorial = function (on) { $('tut').classList.toggle('on', !!on); };
  U.slow = function (on) { $('vignette').classList.toggle('slow', !!on); };

  U.banner = function (floor, name, bonus) {
    var b = $('banner');
    $('bnFloor').textContent = 'Floor ' + floor;
    $('bnName').textContent = name;
    $('bnBonus').innerHTML = bonus ? COIN + '+' + bonus : '';
    b.classList.remove('show'); void b.offsetWidth; b.classList.add('show');
  };

  U.toast = function (title, sub, coins) {
    var box = $('toast'), el = document.createElement('div');
    el.className = 'toast-item';
    el.innerHTML = '<b>' + esc(title) + '</b>' + (sub ? '<span>' + esc(sub) + '</span>' : '') + (coins ? '<em>' + COIN + '+' + coins + '</em>' : '');
    box.appendChild(el);
    while (box.children.length > 3) box.removeChild(box.firstChild);
    setTimeout(function () { el.classList.add('out'); }, 2600);
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 3100);
    U.coins();
  };

  U.float = function (x, y, z, txt, color, size) {
    var d = document.createElement('div');
    d.className = 'fl'; d.textContent = txt; d.style.color = color; d.style.fontSize = (size || 20) + 'px';
    $('floats').appendChild(d);
    floats.forEach(function (o) { o.l = Math.min(o.l, 0.3); });
    floats.push({ el: d, x: x, y: y, z: z, l: 1 });
    if (floats.length > 8) { var o = floats.shift(); o.el.remove(); }
  };

  U.frame = function (dt, flash) {
    var cam = S.world.camera, w = innerWidth, h = innerHeight;
    for (var i = 0; i < floats.length; i++) {
      var f = floats[i];
      f.l -= dt * 0.8; f.y += dt * 1.1;
      proj.set(f.x, f.y, f.z).project(cam);
      f.el.style.transform = 'translate(' + ((proj.x + 1) / 2 * w).toFixed(1) + 'px,' + ((1 - proj.y) / 2 * h).toFixed(1) + 'px) translate(-50%,-50%) scale(' + (0.9 + Math.min(0.1, (1 - f.l) * 0.6)).toFixed(3) + ')';
      f.el.style.opacity = Math.min(1, f.l * 1.5);
      if (f.l <= 0) f.el.remove();
    }
    floats = floats.filter(function (f) { return f.l > 0; });
    var fl = $('flash');
    var v = flash.toFixed(3);
    if (fl.style.opacity !== v) fl.style.opacity = v;
  };
})(SS);

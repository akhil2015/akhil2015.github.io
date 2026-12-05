/* Umbra UI: screens, HUD, round cards, touch controls, online flows, results. */
(function () {
  'use strict';
  var MMA = window.MMA = window.MMA || {};
  var U = MMA.ui = {};
  var SIM = MMA.sim, PH = SIM.PHASE;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var SWATCH = ['#ff5a2c', '#ffb020', '#ff3d7f', '#9dff4a', '#b77bff', '#f2f2f2'];
  var CPU_NAMES = [['Rook', 'Pip', 'Moth'], ['Vesper', 'Kade', 'Halloran'], ['Saint Ivo', 'Mamba', 'Draven']];

  function store(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } }
  U.name = function () { var n = (store('arcade.name') || '').trim(); return n || 'Fighter'; };
  U.level = function () { var l = +(store('mma.level') || 1); return l >= 0 && l <= 2 ? l : 1; };
  U.cpuName = function (lv) { var a = CPU_NAMES[lv] || CPU_NAMES[1]; return a[(Math.random() * a.length) | 0]; };
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function click() { if (MMA.audio) { MMA.audio.unlock(); MMA.audio.sfx('click'); } }

  var cur = null, stack = [];
  U.show = function (id) {
    $$('.screen').forEach(function (s) { s.classList.toggle('on', s.id === id); });
    if (id === 'home' || !id) stack = [];
    if (id) stack.push(id);
    cur = id;
    if (id === 'home') refreshHome();
  };
  U.current = function () { return cur; };
  U.back = function () {
    stack.pop();
    var prev = stack[stack.length - 1];
    if (prev) { $$('.screen').forEach(function (s) { s.classList.toggle('on', s.id === prev); }); cur = prev; }
    else U.show(MMA.game && MMA.game.inFight() ? null : 'home');
  };
  U.toast = function (msg, ms) {
    var t = $('#toast'); t.textContent = msg; t.classList.add('on');
    clearTimeout(U._tt); U._tt = setTimeout(function () { t.classList.remove('on'); }, ms || 2600);
  };
  var flashT = null;
  U.flash = function (txt) {
    var f = $('#flash'); f.textContent = txt; f.classList.add('on');
    clearTimeout(flashT); flashT = setTimeout(function () { f.classList.remove('on'); }, 900);
  };

  /* ---------- home ---------- */
  function refreshHome() {
    $('#nameLbl').textContent = U.name();
    var lv = U.level();
    $$('#lvl button').forEach(function (b) { b.classList.toggle('on', +b.dataset.lv === lv); });
    var col = store('mma.color') || SWATCH[0];
    $$('#swatches button').forEach(function (b) { b.classList.toggle('on', b.dataset.c === col); });
    document.body.classList.toggle('muted', MMA.audio && MMA.audio.isMuted());
  }
  U.applyColor = function () {
    var col = store('mma.color') || SWATCH[0];
    MMA.renderer.colors[0] = { rim: shade(col, 0.15), glove: col, band: col };
  };
  function shade(hex, a) {
    var n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    r = Math.round(r + (255 - r) * a); g = Math.round(g + (255 - g) * a); b = Math.round(b + (255 - b) * a);
    return 'rgb(' + r + ',' + g + ',' + b + ')';
  }

  /* ---------- online ---------- */
  function net() { return MMA.net && typeof MMA.net.quick === 'function' ? MMA.net : null; }
  var netInit = false;
  function ensureNet() {
    var N = net(); if (!N) return null;
    if (!netInit) {
      netInit = true;
      try { N.init(window.MP_CONFIG); } catch (e) { console.warn(e); }
      N.on('status', function (st) {
        var m = $('#onStatus'); if (m) m.textContent = ({ searching: 'Searching for an opponent…', connecting: 'Connecting…', p2p: 'Connected (direct)', relay: 'Connected (relay)', waiting: 'Waiting for opponent…' })[st] || '';
      });
      N.on('opponentLeft', function (e) { MMA.game.opponentLeft(e && e.reason); });
      N.on('ended', function () { MMA.game.onlineEnded(); });
      N.on('desync', function (d) { console.warn('desync', d); });
      N.on('rematchRequest', function () { var b = $('#results [data-act=rematch] span'); if (b) b.textContent = 'Accept rematch'; U.toast('Opponent wants a rematch'); });
    }
    try { N.simOpts = { rounds: 3, arena: (Math.random() * 3) | 0 }; } catch (e) {}
    return N;
  }
  function onlineBody(html, title) { $('#onTitle').textContent = title || 'Online'; $('#onBody').innerHTML = html; U.show('online'); }
  function searching(msg) { onlineBody('<div class="spinner"></div><p class="on-msg" id="onStatus">' + esc(msg) + '</p><div class="actions"><button class="btn" data-act="cancelOnline">Cancel</button></div>'); }
  function onlineFail(err) {
    var m = (err && (err.message || err)) || 'Something went wrong';
    onlineBody('<p class="on-msg">' + esc(m) + '</p><div class="actions"><button class="btn" data-act="cancelOnline">Back</button></div>');
  }
  function comingSoon() { U.toast('Online coming soon'); }
  U.quick = function () {
    var N = ensureNet(); if (!N) return comingSoon();
    searching('Searching for an opponent…');
    N.quick().then(function (m) { MMA.game.startOnline(m); }, function (e) { if (cur === 'online') onlineFail(e); });
  };
  U.create = function () {
    var N = ensureNet(); if (!N) return comingSoon();
    searching('Creating room…');
    N.create().then(function (r) {
      var url = N.roomUrl ? N.roomUrl(r.code) : location.origin + location.pathname + '?room=' + r.code;
      onlineBody('<p class="on-msg">Share this code with your opponent</p><div class="code">' + esc(r.code) + '</div>' +
        '<div class="share"><input readonly value="' + esc(url) + '" id="shareUrl"><button class="btn" data-act="copyLink"><svg viewBox="0 0 24 24"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/></svg><span>Copy</span></button></div>' +
        '<div class="spinner"></div><p class="on-msg" id="onStatus">Waiting for opponent…</p>', 'Room ' + r.code);
      r.match.then(function (m) { MMA.game.startOnline(m); }, function (e) { if (cur === 'online') onlineFail(e); });
    }, function (e) { if (cur === 'online') onlineFail(e); });
  };
  U.joinPrompt = function () {
    if (!net()) return comingSoon();
    onlineBody('<p class="on-msg">Enter the 4-6 letter room code</p><input class="codein" id="codeIn" maxlength="6" autocomplete="off" spellcheck="false">' +
      '<div class="actions"><button class="btn" data-act="cancelOnline">Cancel</button><button class="btn primary" data-act="joinGo">Join</button></div>', 'Join room');
    setTimeout(function () { var i = $('#codeIn'); if (i) i.focus(); }, 50);
  };
  U.join = function (code) {
    var N = ensureNet(); if (!N) return comingSoon();
    code = String(code || '').trim().toUpperCase();
    if (!code) return;
    searching('Joining room ' + code + '…');
    N.join(code).then(function (m) { MMA.game.startOnline(m); }, function (e) { if (cur === 'online') onlineFail(e); });
  };
  U.cancelOnline = function () { var N = net(); if (N) try { N.leave(); } catch (e) {} U.show('home'); };

  /* ---------- touch controls ---------- */
  var ICON = {
    p: '<svg viewBox="0 0 24 24"><path d="M7 11V7a2 2 0 0 1 4 0v3M11 10V6a2 2 0 0 1 4 0v4M15 10V7a2 2 0 0 1 4 0v6a7 7 0 0 1-7 7h-1a6 6 0 0 1-6-6v-2a2 2 0 0 1 4 0"/></svg>',
    k: '<svg viewBox="0 0 24 24"><path d="M9 3l1 8-4 6h8l6 2v-3l-5-3-2-10"/></svg>',
    g: '<svg viewBox="0 0 24 24"><path d="M6 12V8a2 2 0 0 1 4 0v3M10 11V6a2 2 0 0 1 4 0v5M14 11V7a2 2 0 0 1 4 0v7a6 6 0 0 1-6 6h-1c-3 0-4-2-6-5l-1-2a1.6 1.6 0 0 1 2.6-1.8L8 13"/></svg>',
    b: '<svg viewBox="0 0 24 24"><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/></svg>'
  };
  function cluster(pl) {
    return '<div class="cluster c' + pl + '"><div class="pad" data-pad data-player="' + pl + '"><div class="base"><div class="knob"></div></div></div>' +
      '<div class="btns">' +
      '<div class="tb p" data-btn="16" data-player="' + pl + '">' + ICON.p + '<small>Punch</small></div>' +
      '<div class="tb k" data-btn="32" data-player="' + pl + '">' + ICON.k + '<small>Kick</small></div>' +
      '<div class="tb g" data-btn="64" data-player="' + pl + '">' + ICON.g + '<small>Grab</small></div>' +
      '<div class="tb b" data-btn="128" data-player="' + pl + '">' + ICON.b + '<small>Block</small></div></div></div>';
  }
  U.isTouch = function () { return U._touch || (window.matchMedia && matchMedia('(pointer: coarse)').matches); };
  U.touchControls = function (mode) {
    var t = $('#touch');
    var show = U.isTouch() && (mode === 'cpu' || mode === 'local' || mode === 'online');
    t.hidden = !show;
    if (!show) return;
    var two = mode === 'local';
    t.classList.toggle('two', two);
    t.innerHTML = cluster(0) + (two ? cluster(1) : '');
  };

  /* ---------- HUD ---------- */
  var hudCache = {};
  function setW(el, key, v) { if (hudCache[key] === v) return; hudCache[key] = v; el.style.transform = 'scaleX(' + v + ')'; }
  function setT(el, key, v) { if (hudCache[key] === v) return; hudCache[key] = v; el.textContent = v; }
  U.hudFor = function (info) {
    hudCache = {};
    var h = $('#hud');
    h.hidden = false;
    $$('.side', h).forEach(function (sd, i) {
      $('.name', sd).textContent = info.names[i];
      sd.classList.toggle('isyou', info.you === i);
    });
    h.classList.toggle('online', !!info.online);
    $('#pauseBtn').hidden = false;
    var rd = $('.rdots', h); rd.innerHTML = '';
    for (var i = 0; i < (info.rounds || 3); i++) rd.appendChild(document.createElement('span'));
  };
  U.hideHud = function () { $('#hud').hidden = true; $('#card').classList.remove('on'); $('#tape').hidden = true; $('#touch').hidden = true; $('#rotate').hidden = true; };
  function fmt(frames) { var s = Math.ceil(frames / 60); return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2); }
  U.fmt = fmt;

  var card = { k: '' };
  function setCard(txt, sub, cls) {
    var key = txt + '|' + sub + '|' + cls;
    if (card.k === key) return; card.k = key;
    var c = $('#card');
    c.className = txt ? 'on ' + (cls || '') : '';
    $('span', c).textContent = txt; $('small', c).textContent = sub || '';
  }
  U.hud = function (s, info) {
    var h = $('#hud');
    if (!s || h.hidden) return;
    var sides = $$('.side', h);
    for (var i = 0; i < 2; i++) {
      var f = s.p[i], sd = sides[i];
      setW($('.hp i', sd), 'hp' + i, Math.max(0, f.hp / 1000).toFixed(3));
      setW($('.hp b', sd), 'hb' + i, Math.max(0, f.hp / 1000).toFixed(2));
      setW($('.st i', sd), 'st' + i, Math.max(0, f.sta / 1000).toFixed(3));
      var low = f.sta < 250;
      if (hudCache['lo' + i] !== low) { hudCache['lo' + i] = low; $('.st', sd).classList.toggle('low', low); }
      if (hudCache['kd' + i] !== f.kd) { hudCache['kd' + i] = f.kd; $('.kds', sd).innerHTML = new Array(f.kd + 1).join('<span></span>'); }
    }
    var tm = s.ph === PH.INTRO ? s.roundTime : s.tm;
    setT($('.timer', h), 'tm', fmt(tm));
    var lowT = s.ph === PH.FIGHT && s.tm < 600;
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
    // cards
    var il = SIM.introLen(s), names = (info && info.names) || s.names;
    var tape = s.ph === PH.INTRO && s.round === 1 && s.phT < 135;
    if (hudCache.tape !== tape) { hudCache.tape = tape; $('#tape').hidden = !tape; }
    if (s.ph === PH.INTRO) {
      if (tape) setCard('', '');
      else setCard(s.round === s.rounds ? 'FINAL ROUND' : 'ROUND ' + s.round, s.round === s.rounds ? '' : 'of ' + s.rounds);
    } else if (s.ph === PH.FIGHT) {
      if (s.roundTime - s.tm < 45) setCard('FIGHT', '', 'go'); else setCard('', '');
    } else if (s.ph === PH.ROUNDEND) {
      setCard(s.phT < 70 ? 'TIME' : 'END OF ROUND ' + s.round, '');
    } else if (s.ph === PH.KO) {
      setCard(s.method === 2 ? 'TKO' : 'KO', s.phT > 40 ? names[s.winner] + ' wins' : '', 'big');
    } else if (s.ph === PH.END) {
      if (s.method === 3) setCard('DECISION', names[s.winner] + ' wins');
      else if (s.method === 5) setCard('DRAW', '');
      else if (s.method === 4) setCard('WIN', 'by forfeit');
      else setCard(s.method === 2 ? 'TKO' : 'KO', names[s.winner] + ' wins', 'big');
    }
  };
  U.tape = function (names, lv) {
    var rows = [['Record', '7-2-0', lv != null ? ['3-4-0', '9-3-0', '14-1-0'][lv] : '6-3-0'], ['Height', '1.83 m', '1.80 m'], ['Reach', '188 cm', '185 cm'], ['Stance', 'Orthodox', 'Orthodox'], ['Style', 'Striker', lv === 2 ? 'Complete' : lv === 0 ? 'Brawler' : 'Wrestler']];
    var html = '<div class="tt">Tale of the tape</div><table><tr class="names"><td>' + esc(names[0]) + '</td><td class="k">vs</td><td>' + esc(names[1]) + '</td></tr>';
    rows.forEach(function (r) { html += '<tr><td>' + r[1] + '</td><td class="k">' + r[0] + '</td><td>' + r[2] + '</td></tr>'; });
    $('#tape').innerHTML = html + '</table>';
  };

  /* ---------- results ---------- */
  U.results = function (s, info) {
    var names = info.names, w = s.winner, SI = SIM.STAT;
    var who = s.method === 5 || w < 0 ? 'Draw' : (info.you === w ? 'You win' : info.you === 1 - w && info.you >= 0 ? 'You lose' : names[w] + ' wins');
    $('.res-who').textContent = who;
    $('.res-who').style.color = w < 0 ? '#fff' : w === 0 ? '#ff8a5c' : '#6fe2ff';
    var how = (w >= 0 ? names[w] + ' by ' : '') + (['', 'KO', 'TKO', 'decision', 'forfeit', 'draw'][s.method] || '') + ' · Round ' + s.endRound + ' · ' + fmt(s.endTime);
    $('.res-how').textContent = how;
    var a = s.p[0].st, b = s.p[1].st;
    function acc(x) { return x[SI.thrown] ? Math.round(100 * x[SI.landed] / x[SI.thrown]) + '%' : '-'; }
    function ctl(x) { return fmt(x[SI.ctrl]); }
    var rows = [[esc(names[0]), '', esc(names[1])], [a[SI.landed] + '/' + a[SI.thrown], 'Strikes landed', b[SI.landed] + '/' + b[SI.thrown]], [acc(a), 'Accuracy', acc(b)],
      [a[SI.sig], 'Significant', b[SI.sig]], [a[SI.td] + '/' + a[SI.tdAtt], 'Takedowns', b[SI.td] + '/' + b[SI.tdAtt]], [a[SI.kd], 'Knockdowns', b[SI.kd]], [ctl(a), 'Control', ctl(b)]];
    $('.stats').innerHTML = rows.map(function (r) { return '<tr><td>' + r[0] + '</td><td class="k">' + r[1] + '</td><td>' + r[2] + '</td></tr>'; }).join('');
    var cards = '';
    if (s.method === 3 || s.method === 5) {
      var t = [0, 0]; s.cards.forEach(function (c) { t[0] += c[0]; t[1] += c[1]; });
      cards = 'Judges: ' + t[0] + '–' + t[1] + ' (' + s.cards.map(function (c) { return c[0] + '-' + c[1]; }).join(', ') + ')';
    }
    $('.res-cards').textContent = cards;
    var rb = $('#results [data-act=rematch] span'); if (rb) rb.textContent = 'Rematch';
    U.show('results');
  };

  /* ---------- wiring ---------- */
  U.init = function () {
    var sw = $('#swatches');
    SWATCH.forEach(function (c) { var b = document.createElement('button'); b.style.background = c; b.dataset.c = c; b.setAttribute('aria-label', 'Glove colour'); sw.appendChild(b); });
    sw.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      click(); store('mma.color', b.dataset.c); U.applyColor(); refreshHome();
    });
    $('#lvl').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      click(); store('mma.level', b.dataset.lv); refreshHome();
    });
    document.addEventListener('click', function (e) {
      var b = e.target.closest('[data-act]'); if (!b) return;
      var a = b.dataset.act, G = MMA.game;
      click();
      switch (a) {
        case 'cpu': G.startCPU(U.level()); break;
        case 'local': G.startLocal(); break;
        case 'quick': U.quick(); break;
        case 'create': U.create(); break;
        case 'join': U.joinPrompt(); break;
        case 'joinGo': U.join(($('#codeIn') || {}).value); break;
        case 'cancelOnline': U.cancelOnline(); break;
        case 'copyLink':
          var inp = $('#shareUrl'), url = inp ? inp.value : '';
          if (navigator.share && U.isTouch()) navigator.share({ title: 'Umbra', text: 'Fight me in Umbra', url: url }).catch(function () {});
          else if (navigator.clipboard) navigator.clipboard.writeText(url).then(function () { U.toast('Link copied'); }, function () { inp.select(); });
          else { inp.select(); document.execCommand && document.execCommand('copy'); U.toast('Link copied'); }
          break;
        case 'howto': U.show('howto'); break;
        case 'back': U.back(); break;
        case 'name': $('#nameIn').value = U.name(); U.show('namebox'); setTimeout(function () { $('#nameIn').focus(); $('#nameIn').select(); }, 50); break;
        case 'saveName':
          var v = $('#nameIn').value.replace(/\s+/g, ' ').trim().slice(0, 14);
          if (v) store('arcade.name', v);
          U.show('home'); break;
        case 'mute': MMA.audio.setMuted(!MMA.audio.isMuted()); refreshHome(); break;
        case 'resume': G.resume(); break;
        case 'quit': G.home(); break;
        case 'rematch': G.rematch(); break;
      }
    });
    $('#pauseBtn').addEventListener('click', function () { click(); MMA.game.pause(); });
    $('#nameIn').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); $('[data-act=saveName]').click(); } });
    document.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target && e.target.id === 'codeIn') U.join(e.target.value); });
    $('#rotate button').addEventListener('click', function () { $('#rotate').hidden = true; U._rotDismissed = true; });
    addEventListener('touchstart', function () { U._touch = true; }, { passive: true, capture: true });
    MMA.input.bindTouch($('#touch'));
    U.applyColor();
    refreshHome();
  };
  U.rotateHint = function (inFight) {
    var portrait = innerHeight > innerWidth * 1.1;
    $('#rotate').hidden = !(inFight && portrait && U.isTouch() && !U._rotDismissed);
  };
})();

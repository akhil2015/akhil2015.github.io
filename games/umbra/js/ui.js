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
      N.arenaPick = function (a, b) { return MMA.game.arenaFor(Math.random() < 0.5 ? a : b); };   // host picks one of the two home arenas
      N.on('desync', function (d) { console.warn('desync', d); });
      N.on('rematchRequest', function () { var b = $('#results [data-act=rematch] span'); if (b) b.textContent = 'Accept rematch'; U.toast('Opponent wants a rematch'); });
    }
    try { N.simOpts = { rounds: 3, arena: MMA.arenas && MMA.arenas.length ? (Math.random() * MMA.arenas.length) | 0 : (Math.random() * 3) | 0 }; } catch (e) {}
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
      '<div class="tb b" data-btn="128" data-player="' + pl + '">' + ICON.b + '<small>Block</small></div>' +
      '<div class="tb s" data-sp="1" data-player="' + pl + '"><b>SP</b></div></div></div>';
  }
  U.isTouch = function () { return U._touch || (window.matchMedia && matchMedia('(pointer: coarse)').matches); };
  U.touchControls = function (mode) {
    var t = $('#touch');
    var show = U.isTouch() && (mode === 'cpu' || mode === 'local' || mode === 'online' || mode === 'train');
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
  U.hideHud = function () { $('#meters').hidden = true; $('#inputs').hidden = true; $('#hud').hidden = true; $('#card').classList.remove('on'); $('#tape').hidden = true; $('#touch').hidden = true; $('#rotate').hidden = true; };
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
    var s = MMA.game && MMA.game.state, d = s ? [MMA.chars.get(s.p[0].ch), MMA.chars.get(s.p[1].ch)] : [null, null];
    function v(i, fn, fb) { return d[i] ? esc(fn(d[i])) : fb; }
    var rows = [['Fighter', v(0, function (x) { return x.name; }, '-'), v(1, function (x) { return x.name; }, '-')],
      ['Style', v(0, function (x) { return x.style || ''; }, ''), v(1, function (x) { return x.style || ''; }, '')],
      ['Weapon', v(0, function (x) { return x.weapon ? x.weapon.name || x.weapon.kind : 'Unarmed'; }, ''), v(1, function (x) { return x.weapon ? x.weapon.name || x.weapon.kind : 'Unarmed'; }, '')],
      ['Weight', v(0, function (x) { return ((x.physics && x.physics.mass) || 85) + ' kg'; }, ''), v(1, function (x) { return ((x.physics && x.physics.mass) || 85) + ' kg'; }, '')],
      ['Trait', v(0, function (x) { return x.trait ? x.trait.name : ''; }, ''), v(1, function (x) { return x.trait ? x.trait.name : ''; }, '')]];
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

  /* ---------- notation + move lists ---------- */
  var ARW = { F: '&rarr;', B: '&larr;', U: '&uarr;', D: '&darr;', DF: '&#8600;', FD: '&#8600;', DB: '&#8601;', BD: '&#8601;', UF: '&#8599;', FU: '&#8599;', UB: '&#8598;', BU: '&#8598;' };
  U.notation = function (str) {
    var t = String(str || '').replace(/\s/g, '').toUpperCase(), out = [];
    if (t === 'G+K') return '<span class="nt"><span class="bt G">G</span><span class="pl">+</span><span class="bt K">K</span></span>';
    var plus = t.lastIndexOf('+'), head = plus >= 0 ? t.slice(0, plus) : '', btn = plus >= 0 ? t.slice(plus + 1) : t;
    if (head) head.split(',').forEach(function (k) { out.push('<span class="ar">' + (ARW[k] || esc(k)) + '</span>'); });
    if (/^[PKGB]$/.test(btn)) { if (out.length) out.push('<span class="pl">+</span>'); out.push('<span class="bt ' + btn + '">' + btn + '</span>'); }
    return '<span class="nt">' + out.join('') + '</span>';
  };
  function combNotation(inp) { return String(inp).split(',').map(function (x) { return U.notation(x); }).join('<span class="pl"> , </span>'); }
  U.moveListHTML = function (D) {
    if (!D) return '<p>No fighter selected.</p>';
    var h = '<div class="ml">';
    h += '<h4>Specials</h4><table>';
    (D.specials || []).forEach(function (sp) { h += '<tr><td class="n">' + esc(sp.name) + (sp.meter ? ' <small>(' + Math.round(sp.meter / 10) + '% meter)</small>' : '') + '</td><td>' + U.notation(sp.input) + '</td><td class="t">' + esc(sp.tip || '') + '</td></tr>'; });
    if (D.super) h += '<tr><td class="n">' + esc(D.super.name) + ' <small>(super)</small></td><td>' + U.notation('G+K') + '</td><td class="t">' + esc(D.super.tip || 'Full meter.') + '</td></tr>';
    h += '</table>';
    if (D.finisher) h += '<h4>Eclipse finisher</h4><table><tr><td class="n">' + esc(D.finisher.name) + '</td><td>' + U.notation(D.finisher.input) + '</td><td class="t">' + esc(D.finisher.tip || 'After a standing KO, while the loser is dazed.') + '</td></tr></table>';
    if (D.combos && D.combos.length) {
      h += '<h4>Combos</h4><table>';
      D.combos.forEach(function (c) { h += '<tr><td class="n">' + esc(c.name) + '</td><td>' + combNotation(c.input) + '</td><td class="t">' + esc(c.tip || '') + '</td></tr>'; });
      h += '</table>';
    }
    var NL = { P: 'P', FP: 'F+P', BP: 'B+P', DP: 'D+P', UP: 'U+P', K: 'K', FK: 'F+K', BK: 'B+K', DK: 'D+K', UK: 'U+K', G: 'G', DG: 'D+G' };
    h += '<h4>Normals</h4><table>';
    for (var k in NL) {
      var id = D._nm && D._nm[k]; if (id == null || id < 0) continue;
      var nm = MMA.sim.moveName(id).replace(D.id + '.', '').replace(/_/g, ' ').toLowerCase();
      h += '<tr><td class="n">' + esc(nm) + '</td><td>' + U.notation(NL[k]) + '</td><td class="t"></td></tr>';
    }
    h += '</table><p class="t" style="margin-top:8px;color:var(--dim)">Practice tip: enter sequences as quick rolls (each direction within a third of a second), then press the button. ' +
      'Dash: ' + U.notation('F,F') + ' &middot; backdash: ' + U.notation('B,B') + '. Training mode shows your inputs on screen.</p></div>';
    return h;
  };
  U.moveList = function (D) {
    D = D || (MMA.game && MMA.game.state ? MMA.chars.get(MMA.game.state.p[Math.max(0, MMA.game.info && MMA.game.info.you >= 0 ? MMA.game.info.you : 0)].ch) : MMA.chars.get(store('mma.char') || 0));
    $('#mlTitle').textContent = D ? D.name + ' · move list' : 'Move list';
    $('#mlBody').innerHTML = U.moveListHTML(D);
    U.show('movelist');
  };

  /* ---------- settings ---------- */
  U.gore = function () { return store('mma.gore') !== '0'; };
  function refreshToggles() {
    $$('.tog[data-act=gore] span').forEach(function (e) { e.textContent = 'Blood & cuts: ' + (U.gore() ? 'On' : 'Off'); });
    $$('.tog[data-act=mute2] span').forEach(function (e) { e.textContent = 'Sound: ' + (MMA.audio && MMA.audio.isMuted() ? 'Off' : 'On'); });
    if (MMA.renderer) MMA.renderer.gore = U.gore();
  }
  U.refreshToggles = refreshToggles;

  /* ---------- character select ---------- */
  var sel = { mode: null, step: 0, idx: 0, picks: [], tab: 'info', act: null, t: 0, raf: 0, rand: false };
  function roster() { return MMA.chars ? MMA.chars.list() : []; }
  U.select = function (mode, act) {
    var L = roster();
    if (!L.length) { launch(mode, act, [0, 0]); return; }
    sel.mode = mode; sel.act = act; sel.step = 0; sel.picks = []; sel.rand = false; sel.t = 0;
    var saved = store('mma.char'), i = 0;
    for (var k = 0; k < L.length; k++) if (L[k].id === saved) i = k;
    sel.idx = i;
    U.show('select'); renderSel(); selLoop();
  };
  function steps() { return sel.mode === 'cpu' || sel.mode === 'local' ? 2 : 1; }
  function curDef() { var L = roster(); return L[((sel.idx % L.length) + L.length) % L.length]; }
  function bar(lbl, v) { var w = Math.max(6, Math.min(100, (v - 80) * 100 / 45)); return '<div class="statbar">' + lbl + '<span><i style="width:' + w.toFixed(0) + '%"></i></span></div>'; }
  function arenaName(id) { var A = MMA.arenas || []; for (var i = 0; i < A.length; i++) if (A[i].id === id) return A[i].name; return id || ''; }
  function renderSel() {
    var D = curDef(), L = roster(); if (!D) return;
    var st = D.stats || {}, ph = D.physics || {};
    $('#selName').textContent = sel.rand ? '?' : D.name;
    $('#selStyle').textContent = sel.rand ? 'Random opponent' : (D.style || '');
    var title = sel.mode === 'local' ? (sel.step ? 'Player 2: choose' : 'Player 1: choose') : sel.step ? 'Choose your opponent' : 'Choose your fighter';
    $('#selTitle').textContent = title;
    $('#selStep').textContent = steps() > 1 ? (sel.step + 1) + ' / ' + steps() : sel.mode === 'train' ? 'Training' : sel.mode === 'online' ? 'Online' : '';
    $('#selGoLbl').textContent = sel.step + 1 < steps() ? 'Next' : sel.mode === 'online' ? 'Find match' : sel.mode === 'train' ? 'Train' : 'Fight';
    $('#selSwatches').style.visibility = sel.step === 0 ? 'visible' : 'hidden';
    $$('.sel-tabs button').forEach(function (b) { b.classList.toggle('on', b.dataset.tab === sel.tab); });
    var h = '';
    if (sel.tab === 'info') {
      h += '<h4>Weapon</h4><p>' + (D.weapon ? esc(D.weapon.name || D.weapon.kind) : 'Unarmed') + '</p>';
      if (D.trait) h += '<h4>Trait: ' + esc(D.trait.name) + '</h4><p>' + esc(D.trait.desc || '') + '</p>';
      if (D.passive) h += '<h4>Passive: ' + esc(D.passive.name) + '</h4><p>' + esc(D.passive.desc || '') + '</p>';
      h += '<h4>Stats</h4>' + bar('Power', st.power || 100) + bar('Speed', st.speed || 100) + bar('Reach', st.reach || 100) + bar('Stamina', st.stamina || 100) + bar('Grapple', st.grapple || 100);
      h += '<p style="color:var(--dim);font-size:12px;margin-top:6px">Weight ' + (ph.mass || 85) + ' kg &middot; Home: ' + esc(arenaName(D.homeArena)) + '</p>';
    } else if (sel.tab === 'story') {
      h += '<h4>' + esc(D.name) + '</h4><p>' + esc(D.backstory || '') + '</p><p style="color:var(--dim);font-size:12px">Home arena: ' + esc(arenaName(D.homeArena)) + '</p>';
    } else h += U.moveListHTML(D);
    $('#selBody').innerHTML = h;
    var r = '';
    L.forEach(function (d, i) { r += '<button data-ci="' + i + '" class="' + (i === ((sel.idx % L.length) + L.length) % L.length && !sel.rand ? 'on' : '') + (sel.picks[0] === d.index && sel.step ? ' p2' : '') + '" style="color:' + (d.color || '#ddd') + '">' + esc(d.name) + '</button>'; });
    $('#selRoster').innerHTML = r;
  }
  function selMove(d) { sel.rand = false; sel.idx += d; sel.t = 0; click(); renderSel(); }
  function selGo() {
    var D = curDef(), L = roster();
    var pick = sel.rand ? L[(Math.random() * L.length) | 0].index : D.index;
    sel.picks.push(pick);
    if (sel.step === 0) store('mma.char', MMA.chars.get(pick).id);
    if (sel.picks.length < steps()) {
      sel.step++; sel.t = 0;
      if (sel.mode === 'cpu') { sel.rand = true; sel.idx = (Math.random() * L.length) | 0; }
      renderSel(); return;
    }
    cancelAnimationFrame(sel.raf); sel.raf = 0;
    launch(sel.mode, sel.act, sel.picks);
  }
  function launch(mode, act, picks) {
    var G = MMA.game;
    if (mode === 'cpu') G.startCPU(U.level(), { p1: picks[0], p2: picks[1] });
    else if (mode === 'local') G.startLocal({ p1: picks[0], p2: picks[1] });
    else if (mode === 'train') G.startTraining(picks[0]);
    else if (mode === 'online') {
      if (MMA.net) MMA.net.char = picks[0] | 0;
      if (act && act.join) U.join(act.join);
      else if (act === 'create') U.create();
      else if (act === 'join') U.joinPrompt();
      else U.quick();
    }
  }
  // stage: the fighter large against a backlight, idling, with a signature move every few seconds
  function selLoop() {
    cancelAnimationFrame(sel.raf);
    var cv = $('#selCv'), last = 0;
    function fr(t) {
      if (cur !== 'select') { sel.raf = 0; return; }
      sel.raf = requestAnimationFrame(fr);
      var dt = last ? Math.min(0.05, (t - last) / 1000) : 0.016; last = t;
      sel.t += dt * 60;
      var w = cv.clientWidth, h = cv.clientHeight, dpr = Math.min(2, devicePixelRatio || 1);
      if (!w || !h) return;
      if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
      var c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0);
      var D = curDef(); if (!D) return;
      var fy = h * 0.84;
      var g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#1b0c22'); g.addColorStop(0.6, '#6a2440'); g.addColorStop(1, '#ffb070');
      c.fillStyle = g; c.fillRect(0, 0, w, h);
      var rg = c.createRadialGradient(w / 2, fy - h * 0.3, 10, w / 2, fy - h * 0.3, Math.max(w, h) * 0.7);
      rg.addColorStop(0, 'rgba(255,236,200,0.95)'); rg.addColorStop(0.25, 'rgba(255,170,110,0.5)'); rg.addColorStop(1, 'rgba(255,120,80,0)');
      c.fillStyle = rg; c.fillRect(0, 0, w, h);
      c.fillStyle = '#1a0a12'; c.fillRect(0, fy, w, h - fy);
      var k = Math.min(h * 0.6 / 200, w / 300);
      var SIM = MMA.sim, FX = SIM.FX, col = sel.step === 0 ? (store('mma.color') || D.color || '#ff6a2c') : (D.color || '#3fd8ff');
      // previous pick (opponent step): small, dimmed, on the left
      if (sel.step && sel.picks.length) {
        var P0 = { i: 0, ch: sel.picks[0], x: 0, y: 0, vx: 0, face: 1, move: SIM.M.IDLE, mq: 0, pm: SIM.M.IDLE, pq: 0, bq: 64, vr: 0, ctl: 0, sta: 1000, fL: 24 * FX, fR: -27 * FX, stF: 0, stT: 0, stA: 0 };
        c.save(); c.globalAlpha = 0.55; MMA.renderer.drawFighter(c, P0, { frame: sel.t | 0 }, w * 0.16, fy, k * 0.6, { rim: '#ffd0a0', glove: store('mma.color') || '#ff6a2c', band: store('mma.color') || '#ff6a2c' }, 1); c.restore();
      }
      if (sel.rand) {
        c.fillStyle = 'rgba(0,0,0,0.85)'; c.font = '800 ' + (h * 0.5 | 0) + 'px "Barlow Condensed", sans-serif'; c.textAlign = 'center'; c.fillText('?', w / 2, fy - h * 0.08); c.textAlign = 'left';
        return;
      }
      // idle 150 frames, then the first special
      var cyc = 150, sp = D.specials && D.specials[0] ? D._res(D.specials[0].move) : -1, spl = sp >= 0 ? SIM.MOVES[sp].len || 40 : 0;
      var tt = sel.t % (cyc + spl), mv = SIM.M.IDLE, mq = 0;
      if (tt > cyc && sp >= 0) { mv = sp; mq = Math.round((tt - cyc) * 4); }
      var f = { i: 0, ch: D.index, x: 0, y: 0, vx: 0, face: sel.step ? -1 : 1, move: mv, mq: mq, pm: SIM.M.IDLE, pq: 0, bq: mv === SIM.M.IDLE ? 64 : Math.min(64, mq), vr: 0, ctl: 0, sta: 1000,
        fL: 24 * FX * (sel.step ? -1 : 1), fR: -27 * FX * (sel.step ? -1 : 1), stF: 0, stT: 0, stA: 0 };
      MMA.renderer.drawFighter(c, f, { frame: sel.t | 0 }, w / 2 - (sel.step ? -1 : 1) * 20 * k, fy, k, { rim: '#fff0d8', glove: col, band: col }, sel.step ? -1 : 1);
    }
    sel.raf = requestAnimationFrame(fr);
  }
  function bindSelect() {
    $('.sel-tabs').addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; click(); sel.tab = b.dataset.tab; renderSel(); });
    $('#selRoster').addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; click(); sel.rand = false; sel.idx = +b.dataset.ci; sel.t = 0; renderSel(); });
    var sw = $('#selSwatches');
    SWATCH.forEach(function (c) { var b = document.createElement('button'); b.style.background = c; b.dataset.c = c; b.setAttribute('aria-label', 'Accent colour'); sw.appendChild(b); });
    sw.addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; click(); store('mma.color', b.dataset.c); U.applyColor(); $$('#selSwatches button').forEach(function (x) { x.classList.toggle('on', x === b); }); });
    var cv = $('#selCv'), sx = null;
    cv.addEventListener('pointerdown', function (e) { sx = e.clientX; });
    cv.addEventListener('pointerup', function (e) { if (sx == null) return; var d = e.clientX - sx; sx = null; if (Math.abs(d) > 40) selMove(d < 0 ? 1 : -1); });
    document.addEventListener('keydown', function (e) {
      if (cur !== 'select' || (e.target && /^(INPUT|TEXTAREA)$/.test(e.target.tagName))) return;
      var k = e.key;
      if (k === 'ArrowLeft' || k === 'a' || k === 'A') { e.preventDefault(); selMove(-1); }
      else if (k === 'ArrowRight' || k === 'd' || k === 'D') { e.preventDefault(); selMove(1); }
      else if (k === 'Enter' || k === 'j' || k === 'J' || k === ' ') { e.preventDefault(); click(); selGo(); }
      else if (k === 'Tab') { e.preventDefault(); sel.tab = sel.tab === 'info' ? 'story' : sel.tab === 'story' ? 'moves' : 'info'; renderSel(); }
    });
  }
  U._sel = sel;

  /* ---------- in-fight extras: meters, training input display ---------- */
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
      var full = v >= 1; if (hudCache['mf' + i] !== full) { hudCache['mf' + i] = full; el.classList.toggle('full', full); }
    }
    var ip = $('#inputs'), tr = MMA.game.mode === 'train' && s;
    if (ip.hidden === !!tr) ip.hidden = !tr;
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
    var f = s.p[pl], D = MMA.sim.defOf(f); if (!D) return;
    var str = D.super && f.mt >= (D.super.meter || 1000) ? 'G+K' : D.specials && D.specials[0] ? D.specials[0].input : null;
    if (str) MMA.input.macro(pl, MMA.sim.macro(str, f.face));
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
        case 'cpu': U.select('cpu'); break;
        case 'local': U.select('local'); break;
        case 'train': U.select('train'); break;
        case 'quick': if (!net()) { U.toast('Online coming soon'); break; } U.select('online', 'quick'); break;
        case 'create': if (!net()) { U.toast('Online coming soon'); break; } U.select('online', 'create'); break;
        case 'join': if (!net()) { U.toast('Online coming soon'); break; } U.select('online', 'join'); break;
        case 'selPrev': selMove(-1); break;
        case 'selNext': selMove(1); break;
        case 'selRandom': sel.rand = true; sel.idx = (Math.random() * roster().length) | 0; renderSel(); break;
        case 'selGo': selGo(); break;
        case 'settings': refreshToggles(); U.show('settings'); break;
        case 'gore': store('mma.gore', U.gore() ? '0' : '1'); refreshToggles(); break;
        case 'mute2': MMA.audio.setMuted(!MMA.audio.isMuted()); refreshToggles(); refreshHome(); break;
        case 'moves': U.moveList(); break;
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
    $('#touch').addEventListener('pointerdown', function (e) { var b = e.target.closest('[data-sp]'); if (!b) return; e.preventDefault(); U.fireSpecial(+b.dataset.player || 0); b.classList.add('on'); setTimeout(function () { b.classList.remove('on'); }, 150); });
    bindSelect(); refreshToggles();
    U.applyColor();
    refreshHome();
  };
  U.rotateHint = function (inFight) {
    var portrait = innerHeight > innerWidth * 1.1;
    $('#rotate').hidden = !(inFight && portrait && U.isTouch() && !U._rotDismissed);
  };
})();

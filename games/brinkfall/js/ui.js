/* Brinkfall: DOM screens, overlays and HUD. */
(function (B) {
  'use strict';
  var U = B.ui = {}, $ = B.$, R = B.rules;
  var cur = null, ov = null, toastT = 0, botsPick = 3, busy = false;
  var SCREENS = { home: 'scrHome', lobby: 'scrLobby', game: 'scrGame' };
  var OVS = { pause: 'ovPause', round: 'ovRound', match: 'ovMatch', how: 'ovHow', join: 'ovJoin', name: 'ovName', practice: 'ovPractice' };

  /* little missile-launcher truck in a seat colour (matches the 3D launchers) */
  U.avatar = function (seat, size) {
    var c = B.color(seat);
    return '<svg class="avatar" viewBox="0 0 40 40" width="' + (size || 32) + '" height="' + (size || 32) + '" aria-hidden="true">' +
      '<path d="M30 9v9" stroke="#3c3f3a" stroke-width="1.4"/><path d="M30 9h6l-1.5 2.2L36 13.5h-6z" fill="' + c.hex + '"/>' +
      '<g transform="rotate(-24 9 22)"><rect x="5" y="15" width="20" height="8" rx="2" fill="' + c.dark + '"/>' +
      '<circle cx="24" cy="17.2" r="1.3" fill="#1d1b1a"/><circle cx="24" cy="20.8" r="1.3" fill="#1d1b1a"/><circle cx="20.5" cy="17.2" r="1.3" fill="#1d1b1a" opacity="0"/></g>' +
      '<rect x="3" y="23" width="25" height="6" rx="1.5" fill="' + c.hex + '"/>' +
      '<path d="M27 18h6.5l3.5 5v6H27z" fill="' + c.hex + '"/><path d="M29 19.6h4l2.2 3.2H29z" fill="#22324a"/>' +
      '<rect x="2" y="28" width="35" height="3" rx="1" fill="#3c3f3a"/>' +
      '<circle cx="8" cy="32" r="4" fill="#1f1f22"/><circle cx="18" cy="32" r="4" fill="#1f1f22"/><circle cx="31" cy="32" r="4" fill="#1f1f22"/>' +
      '<circle cx="8" cy="32" r="1.6" fill="#c9c3b5"/><circle cx="18" cy="32" r="1.6" fill="#c9c3b5"/><circle cx="31" cy="32" r="1.6" fill="#c9c3b5"/></svg>';
  };
  var BOT_IC = '<svg class="bot-ic" viewBox="0 0 16 16" aria-label="Bot"><rect x="2.5" y="5" width="11" height="8" rx="2.5"/><circle cx="6" cy="9" r="1.2" fill="#fff"/><circle cx="10" cy="9" r="1.2" fill="#fff"/><rect x="7.3" y="1.8" width="1.4" height="3.2"/></svg>';
  var CHK = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  U.show = function (name) {
    cur = name;
    if (name === 'home') {
      var o = null; try { o = B.hasNet() && B.net.lastRoom ? B.net.lastRoom() : null; } catch (e) {}
      var rb = $('btnRejoin'); rb.style.display = o && o.code ? '' : 'none'; if (o && o.code) $('rejoinCode').textContent = o.code;
    }
    Object.keys(SCREENS).forEach(function (k) {
      var el = $(SCREENS[k]); el.classList.toggle('on', k === name); el.setAttribute('aria-hidden', k === name ? 'false' : 'true');
    });
    document.body.dataset.screen = name;
    U.connVisible();
  };
  U.current = function () { return cur; };
  U.overlay = function (name) {
    ov = name;
    Object.keys(OVS).forEach(function (k) {
      var el = $(OVS[k]); el.classList.toggle('on', k === name); el.setAttribute('aria-hidden', k === name ? 'false' : 'true');
    });
    if (name === 'join') { var i = $('joinIn'); i.value = ''; $('joinErr').textContent = ''; setTimeout(function () { try { i.focus(); } catch (e) {} }, 60); }
    if (name === 'name') { $('nameIn').value = B.name(); setTimeout(function () { try { $('nameIn').focus(); } catch (e) {} }, 60); }
    if (name === 'pause') {
      var pr = B.game.mode === 'practice';
      $('pauseSub').textContent = pr ? 'Practice is paused.' : 'The match keeps going while this menu is open.';
      $('btnRestart').style.display = pr ? '' : 'none';
      muteLabels();
    }
  };
  U.overlayName = function () { return ov; };

  var ERR = {
    'bf:full': 'That room is full', 'bf:started': 'That match has already started', 'bf:bad_code': 'That code does not look right',
    'bf:not_found': 'No room with that code', 'bf:no_room': 'That room is gone', 'bf:not_host': 'Only the host can do that',
    'bf:need_2': 'You need at least 2 players', 'bf:slow_down': 'Easy there! Try again in a moment', 'bf:bad_move': 'You cannot drive there',
    'bf:bad_strike': 'That tile is out of missile range', 'bf:not_planning': 'Too late for this turn', 'bf:bad_turn': 'Too late for this turn',
    'bf:not_in_room': 'You are not in that room', 'bf:auth': 'Could not verify your seat'
  };
  U.errText = function (e, dflt) {
    var m = String((e && e.message) || e || '');
    if (ERR[m]) return ERR[m];
    var k = Object.keys(ERR).filter(function (c) { return m.indexOf(c) >= 0; })[0];
    if (k) return ERR[k];
    if (/^bf:/.test(m)) return m.slice(3).replace(/_/g, ' ').replace(/^./, function (c) { return c.toUpperCase(); });
    if (/fetch|network|Failed|timeout/i.test(m)) return 'Could not reach the server';
    return m && m.length < 60 && !/^Error/.test(m) ? m : (dflt || 'Something went wrong');
  };

  U.toast = function (msg, ms) {
    var t = $('toast'); t.textContent = msg; t.classList.add('on');
    clearTimeout(toastT); toastT = setTimeout(function () { t.classList.remove('on'); }, ms || 2200);
  };
  U.feed = function (msg, kind) {
    var f = $('feed'), d = document.createElement('div');
    d.className = 'fd ' + (kind || ''); d.textContent = msg; f.appendChild(d);
    while (f.children.length > 3) f.removeChild(f.firstChild);
    setTimeout(function () { d.classList.add('out'); setTimeout(function () { d.remove(); }, 400); }, 2600);
  };
  U.banner = function (text, kind) {
    var b = $('banner');
    if (!text) { b.classList.remove('on'); return; }
    if (b.textContent !== text) b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l10 18H2z" fill="currentColor"/><path d="M12 10v5" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/><circle cx="12" cy="18" r="1.3" fill="#fff"/></svg><span>' + B.esc(text) + '</span>';
    b.className = 'banner on ' + (kind || '');
  };

  /* ---------- connection pill ---------- */
  var connState = 'offline';
  U.conn = function (s) {
    connState = s || 'offline';
    var el = $('conn'); el.dataset.s = connState;
    $('connTxt').textContent = { live: 'Live', polling: 'Polling', offline: 'Offline', connecting: 'Connecting', practice: 'Practice' }[connState] || connState;
    U.connVisible();
  };
  U.connVisible = function () {
    var el = $('conn'), m = B.game && B.game.mode;
    var show = cur === 'lobby' || (cur === 'game' && m === 'online');
    el.classList.toggle('on', !!show);
    el.classList.toggle('ingame', cur === 'game');
  };

  /* ---------- HUD ---------- */
  U.hud = function (s, me, revealing) {
    if (!s) return;
    $('hudRound').textContent = 'Round ' + s.round + ' / ' + R.ROUNDS;
    $('hudTurn').textContent = s.phase === 'between' ? 'Round over' : s.phase === 'done' ? 'Match over' : 'Turn ' + s.turn + ' / ' + R.TURNS;
    var strip = $('strip'), html = '';
    s.players.slice().sort(function (a, b) { return a.seat - b.seat; }).forEach(function (p) {
      var cls = 'pc' + (p.alive && !p.left ? '' : ' out') + (p.id === me ? ' me' : '') + (p.planned && s.phase === 'plan' && !revealing ? ' planned' : '');
      html += '<div class="' + cls + '" style="--c:' + B.color(p.seat).hex + '">' + U.avatar(p.seat, 26) +
        '<span class="pn">' + B.esc(p.id === me ? 'You' : p.name) + (p.left ? ' (left)' : '') + '</span><b class="pp">' + (p.points | 0) + '</b><i class="pk">' + CHK + '</i></div>';
    });
    if (strip._h !== html) { strip.innerHTML = html; strip._h = html; }
  };
  U.phaseTag = function (ph) { document.body.dataset.phase = ph || ''; };
  var CIRC = 2 * Math.PI * 20;
  U.timer = function (left, total) {
    var el = $('timer');
    if (left == null) { el.classList.add('idle'); return; }
    el.classList.remove('idle');
    var u = B.clamp(left / (total || 12), 0, 1);
    $('timerArc').style.strokeDasharray = CIRC.toFixed(1);
    $('timerArc').style.strokeDashoffset = (CIRC * (1 - u)).toFixed(1);
    var sec = Math.ceil(left); if ($('timerTxt').textContent !== String(sec)) $('timerTxt').textContent = sec;
    el.classList.toggle('low', left <= 3.5);
  };

  function tileName(t) { return t ? String.fromCharCode(65 + t[0]) + (t[1] + 1) : ''; }
  function dirName(from, to) {
    if (!to) return 'Stay';
    var dx = to[0] - from[0], dy = to[1] - from[1], s = '';
    var arrows = { '0,-1': '↑', '0,1': '↓', '-1,0': '←', '1,0': '→' };
    var parts = [];
    for (var i = 0; i < Math.abs(dy); i++) parts.push(arrows['0,' + Math.sign(dy)]);
    for (i = 0; i < Math.abs(dx); i++) parts.push(arrows[Math.sign(dx) + ',0']);
    s = parts.join('');
    return s || 'Stay';
  }
  /* bottom plan panel. info null = hidden */
  U.planPanel = function (info) {
    var panel = $('panel'), wait = $('waiting');
    if (!info) { panel.classList.remove('on'); wait.classList.remove('on'); return; }
    if (info.waiting && !info.mode) {
      panel.classList.remove('on'); wait.classList.add('on');
      $('waitTxt').textContent = info.waiting === 'out' ? 'Launcher lost. Watching the others...' : 'Locked in · ' + info.planned + ' / ' + info.total + ' ready';
      wait.classList.toggle('out', info.waiting === 'out');
      return;
    }
    if (info.locked) {
      panel.classList.remove('on'); wait.classList.add('on'); wait.classList.remove('out');
      $('waitTxt').textContent = 'Locked in · ' + info.planned + ' / ' + info.total + ' ready';
      return;
    }
    wait.classList.remove('on'); panel.classList.add('on');
    $('stepMove').classList.toggle('set', !!info.move);
    $('stepStrike').classList.toggle('set', !!info.strike);
    $('stepMoveV').textContent = dirName(info.me, info.move);
    $('stepStrikeV').textContent = info.strike ? (info.strike[0] === info.me[0] && info.strike[1] === info.me[1] ? 'Own tile' : 'Tile ' + tileName(info.strike)) : 'None';
    $('hint').textContent = info.strike ? 'Tap the target again to cancel the missile' : 'Swipe or use the arrows to drive \u00b7 tap a tile to fire';
    var lb = $('btnLock'); lb.disabled = !!info.sending; lb.classList.toggle('busy', !!info.sending);
  };

  /* ---------- results ---------- */
  var nextLeft = 0;
  U.roundResults = function (s, me) {
    var rr = s.round_result || [];
    $('rrKicker').textContent = 'Round ' + s.round + ' of ' + R.ROUNDS;
    var first = rr.filter(function (r) { return r.place === 1; }).map(function (r) { return R.find(s, r.id); }).filter(Boolean);
    $('rrTitle').textContent = !first.length ? 'Round over' : first.length > 1 ? (first.length + ' launchers share the win') :
      (first[0].id === me ? 'Last launcher standing: you!' : first[0].name + ' is the last launcher standing!');
    var html = '';
    rr.forEach(function (r) {
      var p = R.find(s, r.id); if (!p) return;
      html += '<li class="' + (p.id === me ? 'me' : '') + '"><span class="pl pl' + Math.min(r.place, 4) + '">' + r.place + '</span>' + U.avatar(p.seat, 30) +
        '<span class="nm">' + B.esc(p.id === me ? 'You' : p.name) + (p.bot ? BOT_IC : '') + '</span><span class="gain">+' + r.points + '</span><b class="tot">' + p.points + '</b></li>';
    });
    $('rrList').innerHTML = html;
    $('btnNextRound').style.display = B.game.mode === 'practice' ? '' : 'none';
    U.overlay(B.game.paused ? 'pause' : 'round');
  };
  U.roundTick = function (left) {
    var n = Math.ceil(left); if (n === nextLeft) return; nextLeft = n;
    $('rrNext').textContent = 'Next round in ' + n;
  };
  U.matchResults = function (s, me) {
    var ps = s.players.slice().sort(function (a, b) { return (b.id === s.winner) - (a.id === s.winner) || b.points - a.points || b.wins - a.wins; });
    var w = R.find(s, s.winner);
    $('mTitle').textContent = !w ? 'Match over' : w.id === me ? 'You win!' : w.name + ' wins!';
    var order = [1, 0, 2], pod = '';
    order.forEach(function (i) {
      var p = ps[i]; if (!p) return;
      pod += '<div class="pod p' + (i + 1) + (p.id === me ? ' me' : '') + '"><div class="pod-av">' + U.avatar(p.seat, i === 0 ? 64 : 48) + '</div><span class="nm">' + B.esc(p.id === me ? 'You' : p.name) + '</span>' +
        '<div class="pod-col" style="--c:' + B.color(p.seat).hex + '"><b>' + (i + 1) + '</b><small>' + p.points + ' pts</small></div></div>';
    });
    $('podium').innerHTML = pod;
    var html = '';
    ps.forEach(function (p, i) {
      html += '<li class="' + (p.id === me ? 'me' : '') + '"><span class="pl pl' + Math.min(i + 1, 4) + '">' + (i + 1) + '</span>' + U.avatar(p.seat, 30) +
        '<span class="nm">' + B.esc(p.id === me ? 'You' : p.name) + (p.bot ? BOT_IC : '') + '</span><span class="gain">' + p.wins + (p.wins === 1 ? ' win' : ' wins') + '</span><b class="tot">' + p.points + '</b></li>';
    });
    $('mList').innerHTML = html;
    U.overlay(B.game.paused ? 'pause' : 'match');
  };

  /* ---------- lobby ---------- */
  U.lobby = function (s, room, me) {
    room = room || {};
    var code = room.code || s.code || '----', quick = (s.kind || room.kind) === 'quick';
    var hostId = s.host || room.host || (s.players.filter(function (p) { return p.seat === 0; })[0] || {}).id;
    s = Object.assign({}, s, { players: (s.players || []).filter(function (p) { return !p.left; }) });
    var isHost = !!me && hostId === me;
    $('lobbyTitle').textContent = quick ? 'Quick match' : 'Private room';
    $('lobbyCode').textContent = code;
    $('codeCard').classList.toggle('quick', quick);
    $('codeLbl').textContent = quick ? 'Finding players' : 'Room code';
    var html = '';
    var bySeat = {}; s.players.forEach(function (p) { bySeat[p.seat] = p; });
    for (var k = 0; k < 6; k++) {
      var p = bySeat[k];
      if (!p) { html += '<li class="empty"><span class="seat-dot" style="--c:' + B.color(k).hex + '"></span><span class="nm">Open seat</span></li>'; continue; }
      var tags = (p.id === hostId ? '<span class="badge host">Host</span>' : '') + (p.bot ? '<span class="badge bot">' + BOT_IC + 'Bot</span>' : '') +
        (!p.bot && p.id !== hostId ? (p.ready ? '<span class="badge ready">' + CHK + 'Ready</span>' : '<span class="badge wait">Not ready</span>') : '');
      html += '<li class="' + (p.id === me ? 'me' : '') + '" style="--c:' + B.color(p.seat).hex + '">' + U.avatar(p.seat, 36) +
        '<span class="nm">' + B.esc(p.name || 'Player') + (p.id === me ? ' <small>(you)</small>' : '') + '</span>' + tags + '</li>';
    }
    $('lobbyList').innerHTML = html;
    var n = s.players.length, humans = s.players.filter(function (p) { return !p.bot; });
    var allReady = humans.every(function (p) { return p.ready || p.id === hostId; });
    var st = $('lobbyStatus');
    if (quick) {
      var left = null;
      if (s.deadline && B.net && B.net.timeLeft && B.net.state && B.net.state()) left = Math.ceil(B.net.timeLeft() / 1000);
      else { var d = Date.parse(s.deadline || ''); if (!isNaN(d)) left = Math.max(0, Math.ceil((d - Date.now()) / 1000)); }
      st.textContent = left != null ? 'Starting in ' + left + 's · bots fill empty seats' : 'Starting soon · bots fill empty seats';
    } else st.textContent = n < 2 ? 'Share the code or add a bot to start' : isHost ? (allReady ? 'Everyone is ready' : 'Waiting for players to get ready') : 'Waiting for the host to start';
    var mine = me && s.players.filter(function (p) { return p.id === me; })[0];
    $('btnAddBot').style.display = isHost && !quick && n < 6 ? '' : 'none';
    $('btnStart').style.display = isHost && !quick ? '' : 'none';
    $('btnStart').disabled = n < 2;
    $('btnReady').style.display = !isHost && !quick ? '' : 'none';
    $('btnReady').classList.toggle('on', !!(mine && mine.ready));
    $('btnReady').querySelector('span').textContent = mine && mine.ready ? 'Ready!' : 'Ready';
    $('btnShare').style.display = quick ? 'none' : ''; $('btnCopy').style.display = quick ? 'none' : '';
    U.lobbyLink = B.net && B.net.linkUrl ? B.net.linkUrl(code) : location.origin + location.pathname + '?room=' + code;
    if (!quick && code && code !== '----') { try { history.replaceState(null, '', '?room=' + code); } catch (e) {} }
  };

  /* ---------- online entry points ---------- */
  function guard(fn) {
    if (busy) return;
    if (!B.hasNet()) { U.toast('Online play is unavailable right now. Try Practice!', 2800); B.audio.sfx('deny'); return; }
    busy = true; fn().then(function () { busy = false; }, function (e) {
      busy = false; B.audio.sfx('deny');
      U.toast(U.errText(e, 'Could not reach the server'), 2800);
      if (B.game.mode === 'lobby' && !B.game.state) B.game.quit();
      try { if (/[?&]room=/.test(location.search)) history.replaceState(null, '', location.pathname); } catch (er) {}
    });
  }
  U.startOnline = function (what, code) {
    guard(function () {
      U.toast(what === 'quick' ? 'Finding a match...' : what === 'join' ? 'Joining ' + code + '...' : 'Creating a room...', 1600);
      var G = B.game;
      G.joining = what; G.room = { kind: what === 'quick' ? 'quick' : 'private' };
      var p;
      try { p = what === 'quick' ? B.net.quick() : what === 'join' ? B.net.join(code) : B.net.create(); } catch (e) { p = Promise.reject(e); }
      return Promise.resolve(p).then(function (r) {
        if (!G.joining) return;          // cancelled meanwhile
        if (r) G.setRoom({ id: r.room, code: r.code || code });
        if (r && r.state) G.onState(r.state, null);
        if (G.mode === 'menu') {         // no state yet: show the lobby shell until the first state event
          G.mode = 'lobby'; B.world.setCam('menu'); U.show('lobby');
          U.lobby({ players: [], phase: 'lobby' }, G.room, null);
        }
        G.joining = false;
        B.audio.sfx('join');
      }, function (e) { G.joining = false; G.room = null; throw e; });
    });
  };

  function muteLabels() {
    var st = B.save.settings, on = st.music || st.sfx;
    $('btnMute').setAttribute('aria-pressed', on ? 'false' : 'true');
    $('btnMute').setAttribute('aria-label', on ? 'Sound on' : 'Sound off');
    $('btnMute').classList.toggle('muted', !on);
    $('pauseMuteTxt').textContent = on ? 'Sound on' : 'Sound off';
    $('btnPauseMute').classList.toggle('muted', !on);
  }
  function toggleMute() {
    var st = B.save.settings, on = !(st.music || st.sfx);
    st.music = on; st.sfx = on; B.persist('settings'); B.audio.apply(); muteLabels();
    if (on) B.audio.sfx('click');
  }
  function meChip() {
    var n = B.name();
    $('meName').textContent = n || 'Set your name';
    $('meAv').innerHTML = U.avatar(0, 26);
  }

  /* ---------- coach (first practice) ---------- */
  var coachInfo = null;
  U.coach = function (info) {
    coachInfo = info;
    var c = $('coach');
    if (!info) { c.classList.remove('on'); return; }
    c.classList.add('on');
    $('coachStep').textContent = info.step + ' / 3';
    $('coachText').textContent = info.text;
    U.coachPos();
  };
  U.denyPad = function (dx, dy) {
    var k = dx < 0 ? 'left' : dx > 0 ? 'right' : dy < 0 ? 'up' : 'down', b = document.querySelector('#dpad .dp-' + k);
    if (!b) return; b.classList.remove('no'); void b.offsetWidth; b.classList.add('no'); setTimeout(function () { b.classList.remove('no'); }, 320);
  };
  U.coachPos = function () {
    if (!coachInfo) return;
    var dot = $('coachDot');
    if (coachInfo.at) {
      var p = B.world.screenOf(coachInfo.at[0], coachInfo.at[1], 0.05);
      dot.style.display = ''; dot.style.transform = 'translate(' + p.x.toFixed(0) + 'px,' + p.y.toFixed(0) + 'px)';
    } else dot.style.display = 'none';
    $('coach').classList.toggle('low', !!coachInfo.lock);
  };

  function bindTap(id, fn) {
    var el = $(id);
    el.addEventListener('click', function (e) { e.preventDefault(); B.audio.unlock(); fn(e); });
  }

  U.init = function () {
    meChip(); muteLabels();
    bindTap('btnQuick', function () { B.audio.sfx('click'); U.startOnline('quick'); });
    bindTap('btnCreate', function () { B.audio.sfx('click'); U.startOnline('create'); });
    bindTap('btnJoin', function () { B.audio.sfx('click'); U.overlay('join'); });
    bindTap('btnPractice', function () { B.audio.sfx('click'); botsPick = B.save.bots; renderBots(); U.overlay('practice'); });
    bindTap('btnRejoin', function () { B.audio.sfx('click'); var o = B.net.lastRoom && B.net.lastRoom(); if (o && o.code) U.startOnline('join', o.code); });
    bindTap('btnHow', function () { B.audio.sfx('click'); U.overlay('how'); });
    bindTap('btnMute', toggleMute);
    bindTap('btnPauseMute', toggleMute);
    bindTap('meChip', function () { B.audio.sfx('click'); U.overlay('name'); });
    document.querySelectorAll('[data-close]').forEach(function (b) {
      b.addEventListener('click', function () { B.audio.sfx('soft'); U.overlay(null); });
    });
    // join
    var ji = $('joinIn');
    ji.addEventListener('input', function () { ji.value = ji.value.toUpperCase().replace(/[^A-Z]/g, '').replace(/[IO]/g, '').slice(0, 4); $('joinErr').textContent = ''; });
    ji.addEventListener('keydown', function (e) { if (e.key === 'Enter') $('btnJoinGo').click(); });
    bindTap('btnJoinGo', function () {
      var c = ji.value;
      if (!/^[A-HJ-NP-Z]{4}$/.test(c)) { $('joinErr').textContent = 'Codes are 4 letters'; B.audio.sfx('deny'); return; }
      U.overlay(null); U.startOnline('join', c);
    });
    // name
    $('nameIn').addEventListener('keydown', function (e) { if (e.key === 'Enter') $('btnNameGo').click(); });
    bindTap('btnNameGo', function () {
      var n = B.setName($('nameIn').value); meChip(); U.overlay(null); B.audio.sfx('select');
      if (n) U.toast('Hi, ' + n + '!');
    });
    // practice
    bindTap('btnPracticeGo', function () { B.save.bots = botsPick; B.persist('bots'); U.overlay(null); B.practice.start(botsPick); });
    // lobby
    bindTap('lobbyLeave', function () { B.audio.sfx('soft'); B.game.quit(); });
    bindTap('btnAddBot', function () { B.audio.sfx('click'); netCall('addBot'); });
    bindTap('btnStart', function () { B.audio.sfx('click'); netCall('start'); });
    bindTap('btnReady', function () {
      var s = B.game.state, me = B.game.me, p = s && me && s.players.filter(function (q) { return q.id === me; })[0];
      B.audio.sfx('click'); netCall('ready', !(p && p.ready));
    });
    bindTap('btnShare', function () {
      var url = U.lobbyLink || location.href, text = 'Join my Brinkfall battle: ' + $('lobbyCode').textContent;
      if (navigator.share) navigator.share({ title: 'Brinkfall', text: text, url: url }).catch(function () {});
      else copy(url);
    });
    bindTap('btnCopy', function () { copy(U.lobbyLink || location.href); });
    // game
    bindTap('btnPause', function () { B.audio.sfx('soft'); B.game.pause(); });
    bindTap('btnResume', function () { B.audio.sfx('soft'); B.game.resume(); });
    bindTap('btnRestart', function () { B.audio.sfx('click'); B.practice.again(); });
    bindTap('btnLeave', function () { B.audio.sfx('soft'); B.game.quit(); });
    bindTap('btnLock', function () { B.game.lockIn(); });
    document.querySelectorAll('#dpad .dp').forEach(function (b) {
      b.addEventListener('click', function (e) {
        e.preventDefault(); B.audio.unlock();
        var d = b.dataset.d;
        if (d === 'stay') B.game.stay(); else B.game.step(d === 'left' ? -1 : d === 'right' ? 1 : 0, d === 'up' ? -1 : d === 'down' ? 1 : 0);
      });
    });
    bindTap('btnNextRound', function () { B.audio.sfx('click'); B.practice.skip(); });
    bindTap('btnAgain', function () { B.audio.sfx('click'); B.game.again(); });
    bindTap('btnHome', function () { B.audio.sfx('soft'); B.game.quit(); });
    U.show('home');
  };
  function renderBots() {
    var h = '';
    for (var i = 1; i <= 5; i++) h += '<button class="bp' + (i === botsPick ? ' on' : '') + '" data-n="' + i + '" aria-pressed="' + (i === botsPick) + '">' + U.avatar(i, 30) + '<b>' + i + '</b></button>';
    var bp = $('botPick'); bp.innerHTML = h + '<p class="bp-l">' + botsPick + (botsPick === 1 ? ' bot' : ' bots') + ' · ' + (botsPick + 1) + ' players</p>';
    bp.querySelectorAll('.bp').forEach(function (b) { b.addEventListener('click', function () { botsPick = +b.dataset.n; B.audio.sfx('soft'); renderBots(); }); });
  }
  function copy(t) {
    var done = function () { U.toast('Link copied'); B.audio.sfx('select'); };
    try { navigator.clipboard.writeText(t).then(done, function () { U.toast(t, 4000); }); } catch (e) { U.toast(t, 4000); }
  }
  function netCall(fn, arg) {
    if (!B.hasNet() || !B.net[fn]) { U.toast('Not connected'); return; }
    try {
      Promise.resolve(B.net[fn](arg)).then(function (r) { if (r && r.state) B.game.onState(r.state, null); },
        function (e) { U.toast(U.errText(e)); B.audio.sfx('deny'); });
    } catch (e) { U.toast('Something went wrong'); }
  }
})(BF);

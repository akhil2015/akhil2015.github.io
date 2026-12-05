/* Brinkfall: game state machine. Drives the view from a state object in the server's `state` shape,
   whether it came from the network (BF.net) or from the local practice engine (BF.practice). */
(function (B) {
  'use strict';
  var R = B.rules, G = B.game = {};
  G.mode = 'menu';            // 'menu' | 'lobby' | 'online' | 'practice'
  G.state = null; G.room = null; G.me = null; G.paused = false;
  var shown = null;           // state currently reflected by the 3D view
  var animKey = null;         // turn_key of the last `last` we animated (or skipped)
  var anim = null;            // running reveal: {t, dur, ev:[{t, fn, done}]}
  var sel = null;             // local plan: {key, move, strike, mode, locked, sending}
  var lobbyT = 0, lastTick = -1, resultShownKey = null, matchShownKey = null, warnKey = null;

  function now() { return (B.net && typeof B.net.now === 'function') ? B.net.now() : Date.now(); }
  G.timeLeft = function () {
    var s = G.state; if (!s) return 0;
    if (G.mode === 'practice') return B.practice.timeLeft();
    if (B.net && typeof B.net.timeLeft === 'function' && B.net.state && B.net.state() && B.net.state().seq === s.seq) return B.net.timeLeft() / 1000;
    var d = Date.parse(s.deadline || ''); return isNaN(d) ? 0 : Math.max(0, (d - now()) / 1000);
  };
  G.meP = function () { return G.state && G.me ? R.find(G.state, G.me) : null; };
  G.isPlanning = function () {
    var s = G.state, me = G.meP();
    return !!(s && s.phase === 'plan' && !anim && me && me.alive && shown && shown.turn_key === s.turn_key);
  };

  /* enter a match view (online or practice) */
  G.begin = function (mode) {
    G.mode = mode; G.paused = false;
    G.me = mode === 'practice' ? B.practice.ME : (B.net && B.net.me ? (B.net.me() || {}).pid : null);
    shown = null; anim = null; animKey = null; sel = null; resultShownKey = null; matchShownKey = null; warnKey = null;
    if (mode !== 'practice' && B.practice.active()) B.practice.stop();
    B.world.setCam('game'); B.world.setTagsVisible(true); B.world.clearFigures(); B.world.setPlan(null);
    B.ui.show('game'); B.ui.overlay(null);
    B.audio.setTrack('game'); B.audio.engine(true);
  };

  G.setRoom = function (room) {
    if (!room) return;
    var r = G.room ? Object.assign({}, G.room) : {};
    Object.keys(room).forEach(function (k) { if (room[k] != null) r[k] = room[k]; });
    G.room = r;
  };

  /* every new state (practice engine, realtime, poll or RPC reply) lands here */
  G.onState = function (s, room) {
    if (!s || typeof s !== 'object') return;
    if (G.mode === 'menu' && !G.joining) return;   // left the room: ignore stragglers
    if (typeof room === 'string') room = { id: room };
    if (room && G.room && room.id && G.room.id && room.id !== G.room.id) { G.state = null; G.room = null; }   // a different room
    if (G.state && s.seq != null && G.state.seq != null && s.seq < G.state.seq) return;
    G.state = s; G.setRoom(room);
    if (!G.me && G.mode !== 'practice' && B.net && B.net.me) G.me = (B.net.me() || {}).pid || null;
    if (s.phase === 'lobby') {
      if (G.mode !== 'lobby') { G.mode = 'lobby'; B.world.setCam('menu'); B.world.setTagsVisible(false); B.ui.show('lobby'); B.audio.setTrack('menu'); }
      B.ui.lobby(s, G.room, G.me || (B.net && B.net.me ? (B.net.me() || {}).pid : null));
      return;
    }
    if (G.mode === 'lobby' || (G.mode !== 'online' && G.mode !== 'practice')) { G.begin('online'); B.audio.sfx('start'); }
    if (!anim) apply();
    else B.ui.hud(G.state, G.me, true);
  };

  function apply() {
    var s = G.state; if (!s) return;
    var l = s.last;
    if (shown && l && l.turn_key && l.turn_key !== animKey && shown.round === s.round && shown.phase !== 'between') { startReveal(shown, s); return; }
    snap(s);
  }

  function snap(s) {
    var fresh = !shown || shown.round !== s.round || (shown.phase === 'between' && s.phase === 'plan');
    B.world.setBoard(s.board, { rise: fresh && !!shown || (!shown && s.turn === 1 && s.phase === 'plan') });
    B.world.syncFigures(s.players, G.me, true);
    if (fresh && (shown || s.turn === 1)) dropIn(s);
    shown = s;
    if (s.last && s.last.turn_key) animKey = s.last.turn_key;
    if (fresh) { B.audio.sfx('start'); if (s.round > 1) B.ui.feed('Round ' + s.round + ' of ' + R.ROUNDS); }
    phaseUI();
  }
  /* launchers are dropped onto a freshly raised plateau */
  function dropIn(s) {
    s.players.forEach(function (p, i) {
      var f = B.world.figs[p.id]; if (!f || !p.alive) return;
      f.root.position.set(B.world.wx(p.x), 30, B.world.wz(p.y)); f.state = 'drop'; f.t = -0.55 - i * 0.09;
    });
  }

  /* ---------- reveal timeline ---------- */
  function startReveal(prev, s) {
    var l = s.last, ev = [], board = prev.board.slice(), dropAt = {}, t;
    animKey = l.turn_key;
    sel = null; B.world.setPlan(null); B.world.setHighlights({ reach: [], strike: [], warn: null });
    B.ui.planPanel(null); B.ui.banner('');
    B.world.syncFigures(prev.players.map(function (p) {   // keep figures on their old tiles but take the new tags
      var q = R.find(s, p.id) || p; return Object.assign({}, q, { x: p.x, y: p.y, alive: p.alive, planned: false });
    }), G.me, false);
    var moves = (l.moves || []).filter(function (m) { return m.from && m.to && (m.from[0] !== m.to[0] || m.from[1] !== m.to[1]); });
    moves.forEach(function (m) { if (m.end && !m.bounced) m.to = m.end; });   // to = intent, end = actual tile
    moves.forEach(function (m) {
      ev.push({ t: 0.05, fn: function () { B.world.drive(m.id, m.from, m.to, m.bounced, 0.68); B.audio.sfx('drive', (m.from[0] - 3) / 3); } });
    });
    // missile strikes: every launcher swings its rack onto its target, fires, missiles arc over and land
    var FLY = B.world.MISSILE_T, strikes = l.strikes || [], lastImpact = 0;
    strikes.forEach(function (st) { ev.push({ t: 0.05, fn: function () { B.world.aim(st.id, st.at); } }); });
    strikes.forEach(function (st, i) {
      var x = st.at[0], y = st.at[1], k = R.idx(x, y), before = board[k], tl = 0.55 + i * 0.09, ti = tl + FLY;
      board[k] = Math.max(0, before - 1);
      var after = board[k];
      if (before > 0 && after === 0) dropAt[x + ',' + y] = ti + 0.05;
      lastImpact = Math.max(lastImpact, ti);
      ev.push({ t: tl, fn: function () {
        var from = B.world.figs[st.id] && B.world.figs[st.id].root.visible ? st.id : { x: B.world.wx(x) - 4, y: 6, z: B.world.wz(y) - 10 };
        B.world.missile(from, x, y, function () {});
        B.audio.sfx('launch', (x - 3) / 3);
      } });
      ev.push({ t: ti, fn: function () {
        B.audio.sfx('boom', (x - 3) / 3); B.buzz(15);
        if (before > 0) { B.world.hitTile(x, y, after); B.audio.sfx(after > 0 ? 'crack' : 'crumble', (x - 3) / 3); }
        var who = B.world.figAt(x, y); if (who) B.world.flinch(who);
        B.world.aim(st.id, null);
      } });
    });
    t = strikes.length ? lastImpact + 0.15 : (moves.length ? 0.75 : 0.25);
    if (l.collapse && l.collapse.length) {
      var tc = 0.95;
      ev.push({ t: tc - 0.1, fn: function () { B.audio.sfx('siren'); B.ui.feed('Incoming barrage!', 'warn'); } });
      var ring = l.collapse.slice().sort(function (a, b) { return Math.atan2(a[1] - 3, a[0] - 3) - Math.atan2(b[1] - 3, b[0] - 3); });
      var step = Math.min(0.04, 0.85 / ring.length);
      ring.forEach(function (c, i) {
        var tl = tc + i * step, ti = tl + B.world.BARRAGE_T;
        if (!dropAt[c[0] + ',' + c[1]]) dropAt[c[0] + ',' + c[1]] = ti + 0.03;
        ev.push({ t: tl, fn: function () { B.world.barrage(c[0], c[1], function () {}); if (i % 4 === 0) B.audio.sfx('launch', 0, true); } });
        ev.push({ t: ti, fn: function () { B.world.dropTile(c[0], c[1], 0.02); if (i % 3 === 0) B.audio.sfx('boom', (c[0] - 3) / 3); } });
        t = Math.max(t, ti + 0.1);
      });
      ev.push({ t: tc + B.world.BARRAGE_T, fn: function () { B.world.rumble(0.3); B.audio.sfx('rumble'); } });
    }
    var endT = t;
    (l.falls || []).forEach(function (id) {
      var m = (l.moves || []).filter(function (mm) { return mm.id === id; })[0];
      var pos = m ? (m.end || (m.bounced ? m.from : m.to)) : null, p = R.find(prev, id);
      if (!pos && p) pos = [p.x, p.y];
      var at = pos && dropAt[pos[0] + ',' + pos[1]] != null ? dropAt[pos[0] + ',' + pos[1]] + 0.05 : t + 0.1;
      at = Math.max(at, moves.length ? 0.8 : 0.2);
      endT = Math.max(endT, at + 0.9);
      endT = Math.max(endT, at + 0.6);
      var pl = R.find(s, id) || p;
      ev.push({ t: at, fn: function () {
        B.world.fall(id, 0); B.audio.sfx('fall', pos ? (pos[0] - 3) / 3 : 0);
        B.ui.feed((id === G.me ? 'You' : (pl ? pl.name : 'Someone')) + ' went over the edge', id === G.me ? 'bad' : '');
        if (id === G.me) B.buzz([30, 40, 60]);
      } });
    });
    // any tile that ended at 0 but we have not dropped yet (e.g. missed states) drops at the end
    s.board.forEach(function (h, i) {
      var x = i % 7, y = (i / 7) | 0;
      if (h <= 0 && board[i] > 0 && !dropAt[x + ',' + y]) ev.push({ t: t, fn: function () { B.world.dropTile(x, y, 0); } });
    });
    anim = { t: 0, dur: Math.min(3.3, Math.max(2.6, endT + 0.4)), ev: ev };
    B.ui.hud(s, G.me, true);
    B.ui.phaseTag('reveal');
  }
  function updateAnim(dt) {
    if (!anim) return;
    anim.t += dt;
    anim.ev.forEach(function (e) { if (!e.done && anim.t >= e.t) { e.done = true; try { e.fn(); } catch (err) { if (window.console) console.error(err); } } });
    if (anim.t >= anim.dur) { anim = null; snapAfterReveal(); }
  }
  function snapAfterReveal() {
    var s = G.state;
    if (s.round !== shown.round || (s.last && s.last.turn_key !== animKey)) { snap(s); return; }   // missed a turn: just show it
    B.world.setBoard(s.board);
    B.world.syncFigures(s.players, G.me, false);
    shown = s;
    phaseUI();
  }

  /* ---------- phase-driven UI ---------- */
  function phaseUI() {
    var s = G.state; if (!s) return;
    B.ui.hud(s, G.me, false);
    B.ui.phaseTag(s.phase);
    var me = G.meP();
    if (s.phase === 'plan') {
      if (!sel || sel.key !== s.turn_key) {
        sel = { key: s.turn_key, move: null, strike: null, mode: 'move', locked: !!(me && me.planned), sending: false };
        lastTick = -1;
        var w = R.collapseWarn(s.turn);
        if (w && warnKey !== s.turn_key) { warnKey = s.turn_key; B.audio.sfx('siren'); }
        B.audio.setIntensity(B.clamp((s.turn - 1) / 12, 0, 1));
      }
      if (me && me.planned) sel.locked = true;
      B.ui.overlay(G.paused ? 'pause' : null);
      refreshPlan();
      if (G.mode === 'practice' && !B.save.tut && s.round === 1 && s.turn === 1 && me && me.alive && !sel.locked) { B.practice.hold(true); coach(); }
    } else {
      sel = null; B.world.setPlan(null);
      B.world.setHighlights({ reach: [], strike: [], warn: null });
      B.ui.planPanel(null); B.ui.coach(null);
      if (s.phase === 'between' && resultShownKey !== 'r' + s.round) {
        resultShownKey = 'r' + s.round; B.ui.roundResults(s, G.me); B.audio.sfx('round');
      } else if (s.phase === 'done' && matchShownKey !== 'done') {
        matchShownKey = 'done';
        if (s.winner) B.world.celebrate(s.winner);
        B.ui.matchResults(s, G.me);
        B.save.stats.matches++; if (s.winner === G.me) B.save.stats.wins++; B.persist('stats');
        B.audio.sfx(s.winner === G.me ? 'win' : 'lose');
      }
    }
  }

  function strikeRange(me) {
    var out = [];
    for (var y = 0; y < 7; y++) for (var x = 0; x < 7; x++) if (R.dist(me.x, me.y, x, y) <= R.STRIKE) out.push([x, y]);
    return out;
  }
  function refreshPlan() {
    var s = G.state, me = G.meP();
    var warn = s && s.phase === 'plan' ? R.collapseWarn(s.turn) : null;
    B.ui.banner(warn ? (warn.now ? 'Barrage hits the edge this turn!' : 'Barrage incoming next turn') : '', warn && warn.now ? 'hot' : 'warn');
    if (!G.isPlanning() || !sel) {
      B.world.setHighlights({ reach: [], strike: [], warn: warn }); B.world.setPlan(null);
      var alive = s ? s.players.filter(function (p) { return p.alive; }) : [];
      var waiting = s && s.phase === 'plan' && !anim ? (me && !me.alive ? 'out' : (sel && sel.locked ? 'locked' : null)) : null;
      B.ui.planPanel(waiting ? { waiting: waiting, planned: alive.filter(function (p) { return p.planned; }).length, total: alive.length } : null);
      return;
    }
    var col = B.color(me.seat).hex;
    if (sel.locked) B.world.setHighlights({ reach: [], strike: [], warn: warn });
    else B.world.setHighlights({ reach: R.reachable(s, me), strike: strikeRange(me), warn: warn, color: col, faint: true });
    B.world.setPlan({ me: G.me, move: sel.move, strike: sel.strike });
    var alive2 = s.players.filter(function (p) { return p.alive; });
    B.ui.planPanel({ mode: sel.mode, move: sel.move, strike: sel.strike, me: [me.x, me.y], locked: sel.locked, sending: sel.sending,
      planned: alive2.filter(function (p) { return p.planned; }).length, total: alive2.length, waiting: sel.locked ? 'locked' : null });
  }
  G.refresh = refreshPlan;

  /* ---------- input ---------- */
  G.setMode = function () {};   // legacy: drive is buttons, strike is tap
  /* D-pad: shift the planned destination one tile (screen-relative: up = away from camera = -y) */
  G.step = function (dx, dy) {
    if (!G.isPlanning() || !sel || sel.locked || sel.sending) return false;
    var s = G.state, me = G.meP(), cur = sel.move || [me.x, me.y], n = [cur[0] + dx, cur[1] + dy];
    if (!R.inb(n[0], n[1]) || R.dist(me.x, me.y, n[0], n[1]) > R.MOVE || R.hp(s, n[0], n[1]) <= 0) {
      B.audio.sfx('deny'); B.ui.denyPad(dx, dy); return false;
    }
    sel.move = n[0] === me.x && n[1] === me.y ? null : n;
    B.audio.sfx('select'); B.buzz(8);
    refreshPlan(); coach();
    return true;
  };
  G.stay = function () {
    if (!G.isPlanning() || !sel || sel.locked || sel.sending) return false;
    sel.move = null; B.audio.sfx('clear'); refreshPlan(); coach(); return true;
  };
  /* tap / click on the board = missile target only */
  G.tapTile = function (x, y) {
    if (!G.isPlanning() || !sel || sel.locked || sel.sending) return false;
    var me = G.meP();
    if (R.dist(me.x, me.y, x, y) > R.STRIKE) { B.audio.sfx('deny'); B.ui.toast('Out of missile range (3 tiles)', 1200); return false; }
    if (sel.strike && sel.strike[0] === x && sel.strike[1] === y) { sel.strike = null; B.audio.sfx('clear'); }
    else { sel.strike = [x, y]; B.audio.sfx('aim'); B.buzz(8); }
    refreshPlan(); coach();
    return true;
  };
  G.lockIn = function () {
    if (!G.isPlanning() || !sel || sel.locked || sel.sending) return Promise.resolve(false);
    var s = G.state, me = G.meP(), move = sel.move || [me.x, me.y], strike = sel.strike, key = sel.key;
    sel.sending = true; refreshPlan();
    var p;
    try {
      p = G.mode === 'practice' ? B.practice.plan(key, move, strike)
        : (B.net && B.net.plan ? B.net.plan(key, move, strike) : Promise.reject(new Error('Offline')));
    } catch (e) { p = Promise.reject(e); }
    B.audio.sfx('lock'); B.buzz(20);
    if (!B.save.tut && G.mode === 'practice') { B.save.tut = 1; B.persist('tut'); B.practice.hold(false); B.ui.coach(null); }
    return Promise.resolve(p).then(function () {
      if (sel && sel.key === key) { sel.sending = false; sel.locked = true; refreshPlan(); }
      return true;
    }, function (e) {
      if (sel && sel.key === key) { sel.sending = false; refreshPlan(); }
      B.ui.toast(B.ui.errText(e, 'Could not send your plan')); B.audio.sfx('deny');
      return false;
    });
  };
  /* programmatic plan for tests: BF.game.plan([mx,my],[sx,sy]|null) */
  G.plan = function (move, strike) {
    if (!G.isPlanning() || !sel) return Promise.resolve(false);
    var me = G.meP();
    sel.move = move && (move[0] !== me.x || move[1] !== me.y) ? [move[0], move[1]] : null;
    sel.strike = strike ? [strike[0], strike[1]] : null;
    return G.lockIn();
  };
  G.tap = function (cx, cy) {
    var t = B.world.pick(cx, cy);
    if (t) return G.tapTile(t[0], t[1]);
    return false;
  };

  /* tutorial coach (first practice match) */
  function coach() {
    if (B.save.tut || G.mode !== 'practice' || !sel || sel.locked) { B.ui.coach(null); return; }
    var me = G.meP(); if (!me) return;
    if (!sel.move) {
      var r = R.reachable(G.state, me).filter(function (t) { return R.dist(me.x, me.y, t[0], t[1]) === 2 && R.ring(t[0], t[1]) >= 1; })[0] || null;
      B.ui.coach({ step: 1, text: 'Swipe or use the arrows to drive (up to 2 tiles). Centre button = stay.', at: r, pad: true });
    } else if (!sel.strike) {
      var o = G.state.players.filter(function (p) { return p.id !== G.me && p.alive; }).sort(function (a, b) { return R.dist(me.x, me.y, a.x, a.y) - R.dist(me.x, me.y, b.x, b.y); })[0];
      var at = o && R.dist(me.x, me.y, o.x, o.y) <= 3 ? [o.x, o.y] : null;
      B.ui.coach({ step: 2, text: 'Tap a tile to fire a missile at it (red tiles are in range).', at: at });
    } else B.ui.coach({ step: 3, text: 'Lock in before the timer runs out. Everyone fires at once!', lock: true });
  }

  /* ---------- pause / leave ---------- */
  G.pause = function () {
    if (G.mode !== 'online' && G.mode !== 'practice') return;
    G.paused = true;
    if (G.mode === 'practice') B.practice.setPaused(true);
    B.ui.overlay('pause');
  };
  G.resume = function () {
    G.paused = false;
    if (G.mode === 'practice') B.practice.setPaused(false);
    var s = G.state;
    if (s && s.phase === 'between' && resultShownKey === 'r' + s.round) B.ui.overlay('round');
    else if (s && s.phase === 'done') B.ui.overlay('match');
    else B.ui.overlay(null);
  };
  G.quit = function () {
    var wasOnline = G.mode === 'online' || G.mode === 'lobby';
    if (wasOnline && B.net && B.net.leave) { try { var p = B.net.leave(); if (p && p.catch) p.catch(function () {}); } catch (e) {} }
    B.practice.stop();
    G.mode = 'menu'; G.state = null; G.room = null; G.paused = false; G.joining = false; shown = null; anim = null; sel = null;
    B.world.setPlan(null); B.world.setHighlights(null);
    G.menuScene();
    B.ui.overlay(null); B.ui.planPanel(null); B.ui.coach(null); B.ui.show('home');
    B.audio.setTrack('menu'); B.audio.setIntensity(0); B.audio.engine(false);
    try { if (/[?&]room=/.test(location.search)) history.replaceState(null, '', location.pathname); } catch (e) {}
  };
  G.again = function () {
    if (G.mode === 'practice') { B.practice.again(); return; }
    var kind = G.room && G.room.kind;
    if (kind !== 'quick' && B.net && typeof B.net.rematch === 'function' && G.room && G.room.id) {   // private room: back to its lobby
      B.ui.overlay(null);
      Promise.resolve(B.net.rematch()).then(function (r) { if (r && r.state) G.onState(r.state, null); }, function (e) { B.ui.toast(B.ui.errText(e)); });
      return;
    }
    G.quit(true);
    B.ui.startOnline(kind === 'quick' ? 'quick' : 'create');
  };

  /* idle island behind the menus */
  G.menuScene = function () {
    B.world.setCam('menu'); B.world.setTagsVisible(false);
    B.world.setBoard(null);
    var ps = [0, 1, 2, 3].map(function (i) { var sp = R.SPAWNS[i]; return { id: 'deco' + i, name: '', seat: i, x: sp[0] + (i % 2), y: sp[1], alive: true }; });
    B.world.syncFigures(ps, null, true);
  };

  /* ---------- frame ---------- */
  G.update = function (dt) {
    if (G.mode === 'practice') B.practice.update(dt);
    updateAnim(dt);
    // drop-in animation for fresh rounds
    Object.keys(B.world.figs).forEach(function (id) {
      var f = B.world.figs[id];
      if (f.state === 'drop') {
        f.t += dt; if (f.t < 0) { f.root.position.y = 30; return; }
        f.root.position.y = Math.max(0, 6 - 16 * f.t * f.t * 1.2);
        if (f.root.position.y <= 0) { f.state = 'idle'; f.squash = 1; }
      }
    });
    B.world.update(dt);
    var s = G.state;
    if ((G.mode === 'online' || G.mode === 'practice') && s) {
      var left = G.timeLeft(), total = s.phase === 'plan' ? R.PLAN_S : s.phase === 'between' ? R.BETWEEN_S : R.REVEAL_S;
      B.ui.timer(s.phase === 'plan' && !anim ? left : null, total);
      if (s.phase === 'plan' && !anim && sel && !sel.locked && G.isPlanning()) {
        var sec = Math.ceil(left);
        if (sec !== lastTick && sec <= 3 && sec > 0) { lastTick = sec; B.audio.sfx('tick'); }
      }
      if (s.phase === 'between') B.ui.roundTick(left);
    }
    if (G.mode === 'lobby' && G.state) {
      lobbyT -= dt;
      if (lobbyT <= 0) { lobbyT = 0.5; B.ui.lobby(G.state, G.room, G.me); }
    }
  };
  G.animating = function () { return !!anim; };
})(BF);

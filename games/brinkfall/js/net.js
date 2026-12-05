/* Brinkfall online net layer -> BF.net
 * Postgres (Supabase) is authoritative. RPCs via REST, realtime via supabase-js v2 UMD (lazy),
 * REST polling fallback every 1.5 s. Plain ES2017 classic script. */
(function () {
  'use strict';
  var BF = window.BF = window.BF || {};
  var SB_JS = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.min.js';
  var POLL_MS = 1500, SAFETY_POLL_MS = 8000, WAIT_TICK_MS = 2000, DEADLINE_PAD_MS = 150;
  var CODE_RE = /^[A-HJ-NP-Z]{4}$/;
  var UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  var cfg = null;
  var handlers = { state: [], status: [], error: [] };
  var cur = { room: null, code: null, status: null, host: null, state: null, seq: -1 };
  var netStatus = 'offline';
  var clockOff = 0;            // serverNow - Date.now()
  var sbLoad = null, sb = null, chan = null, chanRoom = null, live = false;
  var pollT = null, waitT = null, dlT = null, polling = false;

  function emit(ev, a, b, c) {
    (handlers[ev] || []).slice().forEach(function (fn) {
      try { fn(a, b, c); } catch (e) { setTimeout(function () { throw e; }); }
    });
  }
  function setStatus(s) { if (s !== netStatus) { netStatus = s; emit('status', s); } }

  function store(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} }
  function load(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }

  function randHex(n) {
    var a = new Uint8Array(n); crypto.getRandomValues(a);
    return Array.prototype.map.call(a, function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
  }
  function newUuid() {
    if (crypto.randomUUID) return crypto.randomUUID();
    var h = randHex(16).split('');
    h[12] = '4'; h[16] = '89ab'[parseInt(h[16], 16) & 3];
    h = h.join('');
    return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
  }
  function newTok() {
    var abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    var a = new Uint8Array(32); crypto.getRandomValues(a);
    return Array.prototype.map.call(a, function (b) { return abc[b % 62]; }).join('');
  }
  function ident() {
    var pid = load('bf.pid'), tok = load('bf.tok');
    if (!pid || !UUID_RE.test(pid)) { pid = newUuid(); store('bf.pid', pid); }
    if (!tok || !/^[A-Za-z0-9_-]{16,64}$/.test(tok)) { tok = newTok(); store('bf.tok', tok); }
    return { pid: pid.toLowerCase(), tok: tok };
  }
  function myName() {
    var n = String(load('arcade.name') || '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 16).trim();
    return n || 'Player';
  }

  function headers(json) {
    var h = { apikey: cfg.key, Authorization: 'Bearer ' + cfg.key };
    if (json) h['Content-Type'] = 'application/json';
    return h;
  }

  function rpc(fn, args) {
    if (!cfg) return Promise.reject(new Error('BF.net.init(cfg) first'));
    var t0 = Date.now();
    return fetch(cfg.supabase + '/rest/v1/rpc/' + fn, {
      method: 'POST', headers: headers(true), body: JSON.stringify(args || {}), cache: 'no-store'
    }).then(function (res) {
      return res.text().then(function (txt) {
        var body = null;
        try { body = txt ? JSON.parse(txt) : null; } catch (e) {}
        if (!res.ok) {
          var msg = (body && (body.message || body.error)) || ('HTTP ' + res.status);
          var err = new Error(msg); err.code = msg; err.status = res.status; throw err;
        }
        if (body && body.now) {
          var t1 = Date.now(), srv = Date.parse(body.now);
          if (!isNaN(srv)) clockOff = srv - (t0 + t1) / 2;
        }
        if (netStatus === 'offline' && cur.room) setStatus(live ? 'live' : 'polling');
        return body;
      });
    }, function (e) { setStatus('offline'); throw e; });
  }

  // accept a room envelope/row {room|id, code, status, host, state}
  function ingest(env) {
    if (!env || !env.state) return;
    var room = env.room || env.id;
    if (!room) return;
    if (cur.room && room !== cur.room) return;           // stale reply for a room we left
    var st = env.state, seq = st.seq | 0;
    if (env.code) cur.code = env.code;
    if (env.status) cur.status = env.status;
    if (env.host !== undefined) cur.host = env.host;
    if (seq <= cur.seq) return;
    cur.seq = seq;
    st.deadline_local = st.deadline ? Date.parse(st.deadline) - clockOff : null;   // ms, local clock
    if (st.host === undefined) st.host = cur.host;
    cur.state = st;
    schedule();
    emit('state', st, cur.room, { room: cur.room, code: cur.code, status: cur.status, host: cur.host });
  }

  function enterRoom(env) {
    var room = env && (env.room || env.id);
    if (!room) throw new Error('bf:no_room');
    if (room !== cur.room) { teardown(); cur = { room: room, code: env.code, status: null, host: null, state: null, seq: -1 }; }
    store('bf.room', JSON.stringify({ room: room, code: env.code, t: Date.now() }));
    ingest(env);
    connect();
    return { room: room, code: cur.code, state: cur.state };
  }

  // ---------------------------------------------------------------- realtime + polling
  function loadSb() {
    if (window.supabase && window.supabase.createClient) return Promise.resolve(window.supabase);
    if (sbLoad) return sbLoad;
    sbLoad = new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = SB_JS; s.async = true; s.crossOrigin = 'anonymous';
      s.onload = function () { window.supabase ? resolve(window.supabase) : reject(new Error('supabase-js missing')); };
      s.onerror = function () { sbLoad = null; reject(new Error('supabase-js load failed')); };
      document.head.appendChild(s);
    });
    return sbLoad;
  }

  function connect() {
    if (!cur.room) return;
    if (!live) { setStatus('connecting'); startPoll(); }
    if (chan && chanRoom === cur.room) return;
    var room = cur.room;
    loadSb().then(function (lib) {
      if (room !== cur.room) return;
      if (!sb) sb = lib.createClient(cfg.supabase, cfg.key, { auth: { persistSession: false, autoRefreshToken: false } });
      if (chan) { try { sb.removeChannel(chan); } catch (e) {} }
      chanRoom = room;
      chan = sb.channel('bf-room-' + room)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'bf_rooms', filter: 'id=eq.' + room }, function (pl) {
          if (pl && pl.new && pl.new.id === cur.room) ingest(pl.new);
        })
        .on('system', {}, function (m) {
          // postgres_changes is only active after this ack (it can lag SUBSCRIBED by a second or two)
          if (room === cur.room && m && m.extension === 'postgres_changes' && m.status === 'ok') goLive();
        })
        .subscribe(function (s) {
          if (room !== cur.room) return;
          if (s === 'SUBSCRIBED') setTimeout(function () { if (room === cur.room && chan) goLive(); }, 4000);
          else if (s === 'CHANNEL_ERROR' || s === 'TIMED_OUT' || s === 'CLOSED') {
            live = false; setStatus(navigator.onLine === false ? 'offline' : 'polling'); startPoll();
            if (s !== 'CLOSED') setTimeout(function () { if (room === cur.room && !live) { dropChan(); connect(); } }, 5000);
          }
        });
    }, function () { live = false; setStatus('polling'); startPoll(); });
  }

  function goLive() {
    if (live) return;
    live = true; setStatus('live'); stopPoll(); pollOnce();
  }

  function dropChan() {
    if (chan && sb) { try { sb.removeChannel(chan); } catch (e) {} }
    chan = null; chanRoom = null; live = false;
  }

  function pollOnce() {
    if (!cur.room || polling) return Promise.resolve();
    polling = true;
    var room = cur.room;
    return fetch(cfg.supabase + '/rest/v1/bf_rooms?id=eq.' + room + '&select=id,code,status,host,state', {
      headers: headers(false), cache: 'no-store'
    }).then(function (r) { return r.ok ? r.json() : Promise.reject(new Error('HTTP ' + r.status)); })
      .then(function (rows) {
        polling = false;
        if (!live) setStatus('polling');
        if (rows && rows[0]) ingest(rows[0]);
        else if (room === cur.room && Array.isArray(rows)) emit('error', new Error('bf:no_room'));
      }, function () { polling = false; if (!live) setStatus('offline'); });
  }
  function startPoll() { if (!pollT) pollT = setInterval(function () { if (!live) pollOnce(); }, POLL_MS); }
  function stopPoll() { if (pollT) { clearInterval(pollT); pollT = null; } }
  // slow safety poll even while realtime is live (a missed event can't stall a lobby)
  setInterval(function () { if (live && cur.room && document.visibilityState !== 'hidden') pollOnce(); }, SAFETY_POLL_MS);

  // ---------------------------------------------------------------- ticking
  function waiting() {
    var st = cur.state;
    if (!st || !cur.room) return false;
    if (st.phase === 'lobby') return st.kind === 'quick' && !!st.deadline;
    if (st.phase === 'reveal' || st.phase === 'between') return true;
    if (st.phase === 'plan') {
      var me = ident().pid, p = (st.players || []).filter(function (q) { return q.id === me; })[0];
      return !p || !p.alive || !!p.planned;
    }
    return false;
  }
  function tick() {
    if (!cur.room) return Promise.resolve(null);
    var room = cur.room;
    return rpc('bf_tick', { p_room: room }).then(function (env) { ingest(env); return cur.state; },
      function (e) { if (e && e.code === 'bf:no_room') emit('error', e); return null; });
  }
  function schedule() {
    if (dlT) { clearTimeout(dlT); dlT = null; }
    var st = cur.state;
    if (st && st.deadline_local && st.phase !== 'done') {
      var ms = Math.max(0, st.deadline_local - Date.now() + DEADLINE_PAD_MS);
      dlT = setTimeout(tick, Math.min(ms, 60000));
    }
    if (!waitT) waitT = setInterval(function () { if (waiting()) tick(); }, WAIT_TICK_MS);
  }

  function teardown() {
    stopPoll(); dropChan();
    if (dlT) { clearTimeout(dlT); dlT = null; }
    if (waitT) { clearInterval(waitT); waitT = null; }
  }

  function refresh() {
    if (!cur.room || !cfg) return;
    pollOnce().then(function () { if (waiting() || (cur.state && cur.state.deadline_local && Date.now() > cur.state.deadline_local)) tick(); });
    if (!live) { dropChan(); connect(); }
  }
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') refresh(); });
  window.addEventListener('pageshow', function () { refresh(); });
  window.addEventListener('online', function () { refresh(); });
  window.addEventListener('offline', function () { if (cur.room) setStatus('offline'); });

  // ---------------------------------------------------------------- public API
  function auth() { var i = ident(); return { p_room: cur.room, p_pid: i.pid, p_tok: i.tok }; }
  function need() { if (!cur.room) return Promise.reject(new Error('bf:no_room')); return null; }
  function call(fn, extra) {
    return need() || rpc(fn, Object.assign(auth(), extra || {})).then(function (env) { ingest(env); return { room: cur.room, code: cur.code, state: cur.state }; });
  }

  BF.net = {
    init: function (c) {
      c = c || window.MP_CONFIG;
      if (!c || !c.supabase || !c.key) throw new Error('MP_CONFIG missing');
      cfg = { supabase: String(c.supabase).replace(/\/+$/, ''), key: c.key };
      ident();
      return BF.net;
    },
    configured: function () { return !!cfg; },
    ready: function (b) { return call('bf_ready', { p_ready: b === undefined ? true : !!b }); },
    me: function () { return { pid: ident().pid, name: myName() }; },
    create: function () {
      var i = ident();
      return rpc('bf_create', { p_pid: i.pid, p_tok: i.tok, p_name: myName() }).then(enterRoom);
    },
    join: function (code) {
      var i = ident(), c = String(code || '').trim().toUpperCase();
      if (!CODE_RE.test(c)) return Promise.reject(new Error('bf:bad_code'));
      return rpc('bf_join', { p_code: c, p_pid: i.pid, p_tok: i.tok, p_name: myName() }).then(enterRoom);
    },
    quick: function () {
      var i = ident();
      return rpc('bf_quick', { p_pid: i.pid, p_tok: i.tok, p_name: myName() }).then(enterRoom);
    },
    start: function () { return call('bf_start'); },
    addBot: function () { return call('bf_add_bot'); },
    kick: function (pid) { return call('bf_kick', { p_target: pid }); },
    rematch: function () { return call('bf_reset'); },
    leave: function () {
      var p = cur.room ? rpc('bf_leave', auth()).catch(function () {}) : Promise.resolve();
      teardown();
      cur = { room: null, code: null, status: null, host: null, state: null, seq: -1 };
      store('bf.room', null);
      setStatus('offline');
      return p.then(function () { return null; });
    },
    plan: function (turnKey, mv, st) {
      if (!mv || mv.length !== 2) return Promise.reject(new Error('bf:bad_move'));
      return call('bf_plan', {
        p_turn_key: turnKey, p_mx: mv[0] | 0, p_my: mv[1] | 0,
        p_sx: st ? st[0] | 0 : null, p_sy: st ? st[1] | 0 : null
      });
    },
    tick: tick,
    on: function (ev, fn) {
      (handlers[ev] = handlers[ev] || []).push(fn);
      return function () { var a = handlers[ev], k = a.indexOf(fn); if (k >= 0) a.splice(k, 1); };
    },
    off: function (ev, fn) { var a = handlers[ev] || [], k = a.indexOf(fn); if (k >= 0) a.splice(k, 1); },
    status: function () { return netStatus; },
    state: function () { return cur.state; },
    room: function () { return cur.room ? { room: cur.room, code: cur.code, status: cur.status, host: cur.host } : null; },
    isHost: function () { return !!cur.room && cur.host === ident().pid; },
    now: function () { return Date.now() + clockOff; },                 // server-clock estimate (ms)
    timeLeft: function () {                                                // ms until state.deadline (>= 0)
      var st = cur.state; return st && st.deadline_local ? Math.max(0, st.deadline_local - Date.now()) : 0;
    },
    linkCode: function () {
      try {
        var c = (new URLSearchParams(location.search).get('room') || '').trim().toUpperCase();
        return CODE_RE.test(c) ? c : null;
      } catch (e) { return null; }
    },
    linkUrl: function (code) {
      var u = location.origin + location.pathname;
      return u + '?room=' + encodeURIComponent(code || cur.code || '');
    },
    lastRoom: function () {                                                // last room this browser was in (<2 h)
      try { var o = JSON.parse(load('bf.room') || 'null'); return o && Date.now() - o.t < 7200000 ? o : null; } catch (e) { return null; }
    },
    resume: function () {                                                  // rejoin the last room (reconnect)
      var o = BF.net.lastRoom();
      return o && o.code ? BF.net.join(o.code) : Promise.reject(new Error('bf:no_room'));
    }
  };
})();

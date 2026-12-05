/* Umbra online play: MMA.net
 * Transport: Supabase Realtime broadcast (+ presence for quick match), upgraded to a WebRTC
 * DataChannel (unordered, no retransmits) when ICE succeeds within ~4 s.
 * Netcode: rollback (GGPO-style) over the deterministic MMA.sim API.
 * Classic script, no bundler. Also loadable in Node via vm with a fake `window` (tests).
 */
(function (root) {
  'use strict';
  var MMA = root.MMA = root.MMA || {};
  var SUPABASE_UMD = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.min.js';
  var STUN = [{ urls: 'stun:stun.l.google.com:19302' }];
  var FRAME_MS = 1000 / 60;
  var CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // A-Z without I and O

  // Tunables. Relay (Supabase broadcast) traffic is capped by a token bucket: every packet costs
  // 2 Realtime messages (send + 1 receiver). Free plan: 100 msgs/s per PROJECT, 2M msgs/month.
  var CFG = {
    inputDelay: 2,        // frames of local input delay
    maxRollback: 8,       // max frames we may run ahead of the last confirmed remote input
    ring: 32,             // snapshot ring size (must exceed maxRollback + 2)
    maxSend: 32,          // max inputs carried per packet (unacked window, redundant)
    relayRate: 15,        // average packets/s per peer over broadcast
    relayBurst: 3,        // token bucket burst (lets input changes go out immediately)
    hashEvery: 60,        // confirmed-state hash exchange interval (frames)
    syncLead: 1,          // hold one local frame when we lead the remote by more than this (frames, averaged)
    syncHoldGap: 8,       // ... at most once every N frames
    timeoutMs: 5000,      // no packets for this long -> opponentLeft
    stallTimeoutMs: 12000,// stuck 'waiting' with remote frame not advancing -> opponentLeft
    hiddenForfeitMs: 10000,// our tab hidden this long during a session -> we leave (forfeit)
    startDelayMs: 1200,   // handshake: start this long after the 'start' message
    iceTimeoutMs: 4000,   // give up on WebRTC after this
    handshakeMs: 8000,    // match channel handshake timeout
    inviteMs: 3000        // quick match invite timeout
  };

  function nowMs() { return (root.performance && root.performance.now) ? root.performance.now() : Date.now(); }
  function rand32() {
    var c = root.crypto;
    if (c && c.getRandomValues) { var a = new Uint32Array(1); c.getRandomValues(a); return a[0]; }
    return (Math.random() * 4294967296) >>> 0;
  }
  function randSeed() { return (rand32() & 0x7fffffff) || 1; }
  function randStr(n) { var s = ''; while (s.length < n) s += rand32().toString(36); return s.slice(0, n); }
  function randCode() { var s = ''; for (var i = 0; i < 4; i++) s += CODE_CHARS[rand32() % CODE_CHARS.length]; return s; }
  function safe(fn) { try { var p = fn(); if (p && p.catch) p.catch(function () {}); } catch (e) {} }
  function hex2(v) { return (v < 16 ? '0' : '') + v.toString(16); }
  function log() { if (net.debug && root.console) root.console.log.apply(root.console, ['[net]'].concat([].slice.call(arguments))); }

  // ---------------------------------------------------------------- events
  var handlers = {};
  function on(ev, fn) { (handlers[ev] = handlers[ev] || []).push(fn); return function () { off(ev, fn); }; }
  function off(ev, fn) { var a = handlers[ev]; if (a) { var i = a.indexOf(fn); if (i >= 0) a.splice(i, 1); } }
  function emit(ev, d) {
    var a = (handlers[ev] || []).slice();
    for (var i = 0; i < a.length; i++) { try { a[i](d); } catch (e) { if (root.console) root.console.error(e); } }
  }

  // ================================================================ rollback core
  // o: {sim, side, seed, simOpts, startAt, g, send(pkt), now(), emit(ev, data), cfg, rematch()}
  function Core(o) {
    this.o = o; this.cfg = o.cfg || CFG; this.side = o.side; this.now = o.now || nowMs;
    this.emit = o.emit || function () {};
    this.mode = 'relay'; this.rtt = 0; this.ping = 0; this.status = ''; this.hidden = false;
    this.ended = false; this.endReason = null;
    this.reset(o.seed, o.g || 1, o.startAt == null ? this.now() : o.startAt, o.simOpts);
  }
  var CP = Core.prototype;

  CP.reset = function (seed, g, startAt, simOpts) {
    var c = this.cfg, D = c.inputDelay, k;
    this.seed = seed; this.g = g; this.startAt = startAt; this.simOpts = simOpts || {};
    this.sim = this.o.sim || MMA.sim;
    this.state = this.sim.create(seed, this.simOpts);
    this.stats = { rollbacks: 0, rolledFrames: 0, maxRollback: 0, stalls: 0, holds: 0, sent: 0, recv: 0, sentRelay: 0 };
    this.frame = 0;
    this.local = []; this.remote = []; this.used = [];
    for (k = 0; k < D; k++) { this.local[k] = 0; this.remote[k] = 0; }
    this.remoteKnown = D - 1;   // highest contiguous remote input frame we have
    this.localMax = D - 1;      // highest local input frame recorded
    this.remoteAck = D - 1;     // highest of our inputs the remote confirmed having
    this.sentLocalMax = D - 1;
    this.snaps = new Array(c.ring);
    this.rbFrom = Infinity; this.rollbackFrames = 0;
    this.events = {}; this.reported = {}; this.evDirty = 0;
    this.hashLocal = {}; this.hashRemote = {}; this.hashQ = []; this.nextHash = c.hashEvery;
    this.desynced = false; this.desync = null;
    this.lastRemoteF = -1; this.advLocal = 0; this.advRemote = 0; this.lastHold = 0;
    this.tokens = c.relayBurst; this.tokAt = this.now(); this.lastSentAt = -1e9; this.lastPingAt = -1e9;
    this.pong = null;
    this.lastRecvAt = this.now(); this.remoteProgressAt = this.now();
    this.waiting = false; this.waitSince = 0; this.remoteHidden = false; this.confirmedFrame = 0;
    this.wantRematch = false; this.remoteWantsRematch = false;
    if (!this.ended) this.updateStatus();
  };

  CP.setMode = function (m) { if (this.mode !== m) { this.mode = m; this.updateStatus(); } };
  CP.updateStatus = function () {
    var s = this.ended ? 'ended' : this.now() < this.startAt ? 'connecting' : this.waiting ? 'waiting' : this.mode;
    if (s !== this.status) { this.status = s; this.emit('status', s); }
  };

  // Called by the game exactly once per 60 Hz sim frame. Returns the state to render.
  CP.tick = function (bits) {
    var t = this.now(), c = this.cfg;
    if (this.ended) return this.state;
    this.checkTimeouts(t);
    if (this.ended) return this.state;
    if (t < this.startAt) { this.updateStatus(); this.maybeSend(t); return this.state; }
    this.applyRollback();
    var advance = true;
    if (this.frame + 1 - (this.remoteKnown + 1) > c.maxRollback) {
      advance = false; if (!this.waiting) { this.stats.stalls++; this.waitSince = t; } this.waiting = true;
    } else {
      this.waiting = false;
      var lead = (this.advLocal - this.advRemote) / 2;
      if (lead > c.syncLead && this.frame - this.lastHold >= c.syncHoldGap) {
        advance = false; this.lastHold = this.frame; this.stats.holds++;
      }
    }
    if (advance) {
      this.local[this.frame + c.inputDelay] = bits & 255;
      this.localMax = this.frame + c.inputDelay;
      this.advance();
    }
    this.confirmedFrame = Math.min(this.frame, this.remoteKnown + 1);
    this.checkHash();
    this.maybeSend(t);
    this.updateStatus();
    return this.state;
  };

  CP.advance = function () {
    var f = this.frame, sim = this.sim;
    var r = f <= this.remoteKnown ? this.remote[f] : this.remote[this.remoteKnown];
    this.snaps[f % this.cfg.ring] = sim.save(this.state);
    this.used[f] = r;
    if (this.side === 0) sim.step(this.state, this.local[f], r);
    else sim.step(this.state, r, this.local[f]);
    var ev = sim.events ? sim.events(this.state) : null, out = null;
    if (ev && ev.length) { out = []; for (var i = 0; i < ev.length; i++) out.push(Object.assign({}, ev[i])); }
    this.events[f] = out;
    this.frame = f + 1;
  };

  CP.applyRollback = function () {
    var m = this.rbFrom; this.rbFrom = Infinity;
    if (m >= this.frame) return;
    var end = this.frame;
    if (end - m >= this.cfg.ring) throw new Error('rollback beyond snapshot ring');
    this.state = this.sim.load(this.snaps[m % this.cfg.ring]);
    this.frame = m;
    if (m < this.evDirty) this.evDirty = m;
    while (this.frame < end) this.advance();
    var n = end - m;
    this.rollbackFrames = n; this.stats.rollbacks++; this.stats.rolledFrames += n;
    if (n > this.stats.maxRollback) this.stats.maxRollback = n;
  };

  CP.receive = function (p) {
    var t = this.now();
    this.lastRecvAt = t; this.stats.recv++;
    if (!p || p.g !== this.g || this.ended) return;
    if (p.pe != null) {
      var s = t - p.pe - (p.pd || 0);
      if (s >= 0 && s < 5000) { this.rtt = this.rtt ? this.rtt * 0.8 + s * 0.2 : s; this.ping = Math.round(this.rtt); }
    }
    if (p.pt != null) this.pong = { pt: p.pt, at: t };
    if (p.a > this.remoteAck) this.remoteAck = p.a;
    this.remoteHidden = !!p.hid;
    if (p.i) {
      var n = p.i.length >> 1, k, fr;
      for (k = 0; k < n; k++) {
        fr = p.s + k;
        if (fr > this.remoteKnown && this.remote[fr] === undefined) this.remote[fr] = parseInt(p.i.substr(k * 2, 2), 16);
      }
      while (this.remote[this.remoteKnown + 1] !== undefined) {
        fr = ++this.remoteKnown;
        if (fr < this.frame && this.used[fr] !== this.remote[fr] && fr < this.rbFrom) this.rbFrom = fr;
      }
    }
    if (p.f > this.lastRemoteF) {
      this.lastRemoteF = p.f; this.remoteProgressAt = t;
      if (!p.w && !this.waiting && t >= this.startAt && this.rtt) {
        var sample = this.frame - (p.f + this.rtt / 2 / FRAME_MS);
        this.advLocal = this.advLocal * 0.9 + sample * 0.1;
      }
      if (p.adv != null) this.advRemote = p.adv / 10;
    }
    if (p.h) for (var j = 0; j < p.h.length; j++) { this.hashRemote[p.h[j][0]] = p.h[j][1]; this.compareHash(p.h[j][0]); }
  };

  CP.checkHash = function () {
    var N = this.nextHash, ev = this.cfg.hashEvery, sim = this.sim;
    while (N <= this.frame && N <= this.remoteKnown + 1) {
      var h = N === this.frame ? sim.hash(this.state) : sim.hash(sim.load(this.snaps[N % this.cfg.ring]));
      this.hashLocal[N] = h >>> 0;
      this.hashQ.push([N, h >>> 0]); if (this.hashQ.length > 3) this.hashQ.shift();
      this.compareHash(N);
      if (this.o.onHash) this.o.onHash(N, h >>> 0);
      delete this.hashLocal[N - ev * 20]; delete this.hashRemote[N - ev * 20];
      N += ev;
    }
    this.nextHash = N;
  };
  CP.compareHash = function (N) {
    var a = this.hashLocal[N], b = this.hashRemote[N];
    if (a == null || b == null || a === b || this.desynced) return;
    this.desynced = true; this.desync = { frame: N, local: a, remote: b };
    this.emit('desync', this.desync);
  };

  CP.maybeSend = function (t, force) {
    var c = this.cfg, go;
    if (this.mode === 'p2p') go = true;
    else {
      this.tokens = Math.min(c.relayBurst, this.tokens + c.relayRate * (t - this.tokAt) / 1000); this.tokAt = t;
      var changed = this.localMax > this.sentLocalMax && this.local[this.localMax] !== this.local[this.sentLocalMax];
      go = this.tokens >= 1 && (changed || force || t - this.lastSentAt >= 1000 / c.relayRate);
      if (go) this.tokens -= 1;
    }
    if (go) this.sendPacket(t);
  };
  // Low-rate keepalive from a timer (runs even when the game loop doesn't, e.g. hidden tab / result screen).
  CP.heartbeat = function () {
    var t = this.now();
    if (this.ended) return;
    this.checkTimeouts(t);
    if (!this.ended && t - this.lastSentAt > 400) this.maybeSend(t, true);
    this.updateStatus();
  };

  CP.sendPacket = function (t) {
    var c = this.cfg, from = Math.max(this.remoteAck + 1, this.localMax - c.maxSend + 1), s = '';
    for (var f = from; f <= this.localMax; f++) s += hex2(this.local[f]);
    var p = { g: this.g, f: this.frame, s: from, i: s, a: this.remoteKnown, adv: Math.round(this.advLocal * 10) };
    if (this.waiting || t < this.startAt) p.w = 1;
    if (this.hidden) p.hid = 1;
    if (t - this.lastPingAt >= (this.mode === 'p2p' ? 250 : 500)) { p.pt = Math.round(t * 10) / 10; this.lastPingAt = t; }
    if (this.pong) { p.pe = this.pong.pt; p.pd = Math.round((t - this.pong.at) * 10) / 10; this.pong = null; }
    if (this.hashQ.length) p.h = this.hashQ.slice();
    this.lastSentAt = t; this.sentLocalMax = this.localMax; this.stats.sent++;
    if (this.mode !== 'p2p') this.stats.sentRelay++;
    this.o.send(p);
  };

  CP.checkTimeouts = function (t) {
    var c = this.cfg;
    if (t - this.lastRecvAt > c.timeoutMs) this.end('opponentLeft', 'timeout');
    else if (this.waiting && t - Math.max(this.waitSince, this.remoteProgressAt) > c.stallTimeoutMs) this.end('opponentLeft', 'stalled');
  };
  CP.end = function (ev, reason) {
    if (this.ended) return;
    this.ended = true; this.endReason = reason || ev; this.updateStatus();
    if (ev) this.emit(ev, { reason: this.endReason });
    if (this.o.onEnd) this.o.onEnd(this.endReason);
  };

  // Events for frames not reported yet (re-simulated frames are not re-reported).
  CP.newEvents = function () {
    var out = [], f, ev, i, cnt, key, e;
    for (f = this.evDirty; f < this.frame; f++) {
      ev = this.events[f]; if (!ev) continue; cnt = {};
      for (i = 0; i < ev.length; i++) {
        e = ev[i];
        // Key = frame + type + actor + occurrence. (A sim-global event id counter is history dependent,
        // so it can shift after a rollback and must not be used.)
        var type = e.type != null ? e.type : e.t;
        var who = e.by != null ? e.by : e.side != null ? e.side : e.p != null ? e.p : e.player != null ? e.player : '';
        key = f + ':' + type + ':' + who; cnt[key] = (cnt[key] || 0) + 1; key += '#' + cnt[key];
        if (this.reported[key] === undefined) { this.reported[key] = f; out.push(Object.assign({ frame: f }, e)); }
      }
    }
    this.evDirty = this.frame;
    if ((this.frame & 63) === 0 || out.length) {
      var lim = this.frame - this.cfg.ring * 2;
      for (key in this.reported) if (this.reported[key] < lim) delete this.reported[key];
      for (key in this.events) if (+key < lim) delete this.events[key];
    }
    return out;
  };
  CP.rematch = function () { return this.o.rematch ? this.o.rematch() : Promise.reject(new Error('no rematch')); };

  // ================================================================ transport / matchmaking
  var cfg = null, opts = {}, client = null, clientP = null, me = { id: randStr(10), name: 'Player' };
  var link = null;          // active MatchLink
  var quickCtl = null;      // active quick-match controller
  var roomCtl = null;       // active room host controller

  function getName() {
    if (opts.name) return String(opts.name).slice(0, 20);
    try { var n = root.localStorage && root.localStorage.getItem('arcade.name'); if (n) return n.slice(0, 20); } catch (e) {}
    return 'Player';
  }

  function loadLib() {
    if (opts.supabase) return Promise.resolve(opts.supabase);
    if (root.supabase && root.supabase.createClient) return Promise.resolve(root.supabase);
    return new Promise(function (res, rej) {
      var s = root.document.createElement('script');
      s.src = SUPABASE_UMD; s.async = true; s.crossOrigin = 'anonymous';
      s.onload = function () { root.supabase ? res(root.supabase) : rej(new Error('supabase load failed')); };
      s.onerror = function () { rej(new Error('Could not load network library (offline?)')); };
      root.document.head.appendChild(s);
    });
  }
  function getClient() {
    if (!cfg) cfg = root.MP_CONFIG;
    if (!cfg || !cfg.supabase || !cfg.key) return Promise.reject(new Error('MP_CONFIG missing'));
    if (!clientP) clientP = loadLib().then(function (lib) {
      client = lib.createClient(cfg.supabase, cfg.key, { auth: { persistSession: false, autoRefreshToken: false } });
      return client;
    }).catch(function (e) { clientP = null; throw e; });
    return clientP;
  }
  function openChannel(name, presenceKey) {
    var o = { config: { broadcast: { self: false, ack: false } } };
    if (presenceKey) o.config.presence = { key: presenceKey };
    return client.channel(name, o);
  }
  function subscribe(ch) {
    return new Promise(function (res, rej) {
      var done = false, to = setTimeout(function () { if (!done) { done = true; rej(new Error('Realtime connect timeout')); } }, 10000);
      ch.subscribe(function (st, err) {
        if (done) return;
        if (st === 'SUBSCRIBED') { done = true; clearTimeout(to); res(ch); }
        else if (st === 'CHANNEL_ERROR' || st === 'TIMED_OUT' || st === 'CLOSED') { done = true; clearTimeout(to); rej(err || new Error('Realtime ' + st)); }
      });
    });
  }
  function dropChannel(ch) { if (ch && client) { try { client.removeChannel(ch); } catch (e) {} } }

  // ---------------------------------------------------------------- match channel link
  // One per match: handshake, game packets, control messages, optional WebRTC.
  function MatchLink(chName, isHost, o) {
    this.chName = chName; this.host = isHost; this.o = o || {};
    this.peer = this.o.peerId || null; this.peerName = this.o.peerName || 'Opponent';
    this.core = null; this.pc = null; this.dc = null; this.dcOpen = false; this.lastDc = 0; this.iceQ = [];
    this.closed = false; this.timers = [];
  }
  var LP = MatchLink.prototype;
  LP.ctrl = function (m) {
    if (this.closed && m.k !== 'bye') return;
    m.from = me.id; if (this.peer && !m.to) m.to = this.peer;
    try { this.ch.send({ type: 'broadcast', event: 'c', payload: m }); } catch (e) {}
  };
  LP.every = function (fn, ms) { var id = setInterval(fn, ms); this.timers.push(id); return id; };
  LP.after = function (fn, ms) { var id = setTimeout(fn, ms); this.timers.push(id); return id; };

  // Resolves with the match once the start handshake completes.
  LP.open = function () {
    var self = this;
    this.ch = openChannel(this.chName, this.o.presence ? me.id : null);
    this.ch.on('broadcast', { event: 'c' }, function (m) { self.onCtrl(m.payload || {}); });
    this.ch.on('broadcast', { event: 'g' }, function (m) {
      var p = m.payload; if (self.core && p && p.from === self.peer) self.core.receive(p);
    });
    this.matchP = new Promise(function (res, rej) { self.resolveMatch = res; self.rejectMatch = rej; });
    return subscribe(this.ch).then(function () {
      if (!self.host) {
        var hello = function () { if (!self.core) self.ctrl({ k: 'hello', name: me.name, char: net.char | 0, to: self.o.peerId || undefined }); };
        hello(); self.helloT = self.every(hello, 600);
      }
      if (self.o.handshakeTimeout !== false) self.hsT = self.after(function () {
        if (!self.core) self.fail(new Error(self.host ? 'Opponent did not connect' : 'Room not found'));
      }, CFG.handshakeMs);
      return self;
    });
  };
  LP.fail = function (err) { if (this.core) return; this.close(); this.rejectMatch(err); };

  LP.onCtrl = function (m) {
    var self = this;
    if (m.to && m.to !== me.id) return;
    if (this.host && m.k === 'hello') {
      if (!this.core && !this.pings && (!this.o.peerId || this.o.peerId === m.from)) { this.peer = m.from; this.peerName = m.name || this.peerName; this.peerChar = m.char | 0; this.beginPing(); }
      else if (m.from !== this.peer) { this.ch.send({ type: 'broadcast', event: 'c', payload: { k: 'full', to: m.from, from: me.id } }); }
      else if (this.core && this.startMsg) { // guest missed 'start': resend with remaining delay
        var sm = Object.assign({}, this.startMsg); sm.delay = Math.round(this.core.startAt - nowMs()); this.ctrl(sm);
      }
      return;
    }
    if (m.from && this.peer && m.from !== this.peer) return;
    switch (m.k) {
      case 'ping': if (!this.peer) this.peer = m.from; this.ctrl({ k: 'pong', t: m.t }); break;
      case 'pong': if (this.pings) this.pings.push(nowMs() - m.t); if (this.pings && this.pings.length >= 3) this.sendStart(); break;
      case 'full': if (!this.host) this.fail(new Error('Room is full')); break;
      case 'start':
        if (this.host || this.core) break;
        this.peer = m.from; this.peerName = m.name || 'Opponent';
        var rtt = m.rtt || 0;
        this.startCore(m.seed, 1, nowMs() + m.delay - rtt / 2, m.opts, rtt);
        break;
      case 'sdp': this.onSdp(m.d); break;
      case 'ice': this.onIce(m.c); break;
      case 'nortc': this.closeRtc(); break;
      case 'bye': if (this.core) this.core.end('opponentLeft', m.reason || 'left'); else this.fail(new Error('Opponent left')); break;
      case 'rm':
        if (!this.core) break;
        if (m.g === this.core.g) { if (!this.core.remoteWantsRematch) { this.core.remoteWantsRematch = true; emit('rematchRequest', {}); } this.tryRematch(); }
        else if (m.g < this.core.g && this.host && this.rsMsg) this.ctrl(this.rsMsg); // guest missed 'rs'
        break;
      case 'rs':
        if (this.host || !this.core || m.g <= this.core.g) break;
        this.core.reset(m.seed, m.g, nowMs() + m.delay - (m.rtt || 0) / 2, m.opts);
        this.rematchDone();
        break;
    }
  };

  LP.beginPing = function () {
    var self = this, n = 0;
    this.pings = [];
    var ping = function () { if (self.core || n >= 6) return; n++; self.ctrl({ k: 'ping', t: nowMs() }); };
    ping(); this.pingT = this.every(ping, 150);
    this.after(function () { if (!self.core) self.sendStart(); }, 1500);
  };
  LP.sendStart = function () {
    if (this.core) return;
    var p = (this.pings || []).slice().sort(function (a, b) { return a - b; });
    var rtt = p.length ? Math.round(p[p.length >> 1]) : 0;
    var seed = randSeed(), names = [me.name, this.peerName];
    var simOpts = Object.assign({ p1: { name: names[0], char: net.char | 0 }, p2: { name: names[1], char: this.peerChar | 0 }, arena: typeof net.arenaPick === 'function' ? net.arenaPick(net.char | 0, this.peerChar | 0) | 0 : 0 }, net.simOpts || {});
    this.startMsg = { k: 'start', seed: seed, delay: CFG.startDelayMs, rtt: rtt, name: me.name, opts: simOpts };
    this.ctrl(this.startMsg);
    this.startCore(seed, 0, nowMs() + CFG.startDelayMs, simOpts, rtt);
  };

  LP.startCore = function (seed, side, startAt, simOpts, rtt) {
    var self = this;
    clearInterval(this.helloT); clearInterval(this.pingT); clearTimeout(this.hsT);
    this.core = new Core({
      sim: opts.sim, side: side, seed: seed, simOpts: simOpts, startAt: startAt, g: 1, cfg: CFG,
      send: function (p) { self.sendGame(p); }, emit: emit,
      rematch: function () { return self.rematch(); },
      onEnd: function () { self.onCoreEnd(); }
    });
    if (rtt) { this.core.rtt = rtt; this.core.ping = rtt; }
    this.core.hidden = !!(root.document && root.document.hidden);
    net.session = this.core;
    this.hbT = this.every(function () { self.heartbeat(); }, 500);
    this.match = { side: side, seed: seed, opponent: { name: this.peerName }, channel: this.chName, code: this.o.code || null };
    if (this.host) this.startRtc();
    this.after(function () { if (!self.dcOpen) self.closeRtc(); }, CFG.iceTimeoutMs + CFG.startDelayMs);
    this.resolveMatch(this.match);
    emit('match', this.match);
  };

  LP.sendGame = function (p) {
    p.from = me.id;
    if (this.dcOpen && this.dc && this.dc.readyState === 'open') {
      try { this.dc.send(JSON.stringify(p)); return; } catch (e) {}
    }
    try { this.ch.send({ type: 'broadcast', event: 'g', payload: p }); } catch (e) {}
  };

  LP.heartbeat = function () {
    var c = this.core, t = nowMs(), doc = root.document;
    if (!c || c.ended) return;
    var hidden = !!(doc && doc.hidden);
    if (hidden && !this.hiddenAt) this.hiddenAt = t;
    if (!hidden) this.hiddenAt = 0;
    c.hidden = hidden;
    if (this.hiddenAt && t - this.hiddenAt > CFG.hiddenForfeitMs) { this.ctrl({ k: 'bye', reason: 'hidden' }); c.end('ended', 'hidden'); return; }
    if (this.dcOpen && c.mode === 'p2p' && t - this.lastDc > 1500) c.setMode('relay'); // DC silently dead
    if (c.wantRematch && !c.remoteWantsRematch) this.ctrl({ k: 'rm', g: c.g });
    c.heartbeat();
  };

  LP.rematch = function () {
    var self = this, c = this.core;
    if (!c) return Promise.reject(new Error('no session'));
    if (this.rematchP) return this.rematchP;
    this.rematchP = new Promise(function (res) { self.rematchRes = res; });
    c.wantRematch = true; this.ctrl({ k: 'rm', g: c.g });
    this.tryRematch();
    return this.rematchP;
  };
  LP.tryRematch = function () {
    var c = this.core;
    if (!this.host || !c.wantRematch || !c.remoteWantsRematch) return;
    var seed = randSeed(), g = c.g + 1, rtt = Math.round(c.rtt || 0);
    var simOpts = Object.assign({}, c.simOpts, net.simOpts || {});
    this.rsMsg = { k: 'rs', g: g, seed: seed, delay: CFG.startDelayMs, rtt: rtt, opts: simOpts };
    this.ctrl(this.rsMsg);
    c.reset(seed, g, nowMs() + CFG.startDelayMs, simOpts);
    this.rematchDone();
  };
  LP.rematchDone = function () {
    var c = this.core;
    this.match = Object.assign({}, this.match, { seed: c.seed, rematch: c.g - 1 });
    var r = this.rematchRes; this.rematchP = null; this.rematchRes = null;
    if (r) r(this.match);
    emit('match', this.match);
  };

  // ----- WebRTC (best effort)
  LP.rtcCtor = function () { return opts.RTCPeerConnection || root.RTCPeerConnection || null; };
  LP.makePc = function () {
    var self = this, RTC = this.rtcCtor();
    var pc = this.pc = new RTC({ iceServers: STUN });
    pc.onicecandidate = function (e) {
      if (e.candidate) self.ctrl({ k: 'ice', c: e.candidate.toJSON ? e.candidate.toJSON() : { candidate: e.candidate.candidate, sdpMid: e.candidate.sdpMid, sdpMLineIndex: e.candidate.sdpMLineIndex } });
    };
    pc.ondatachannel = function (e) { self.wireDc(e.channel); };
    return pc;
  };
  LP.startRtc = function () {
    var self = this;
    if (!this.rtcCtor()) return;
    try {
      var pc = this.makePc();
      this.wireDc(pc.createDataChannel('umbra', { ordered: false, maxRetransmits: 0 }));
      pc.createOffer().then(function (o) { return pc.setLocalDescription(o); }).then(function () {
        self.ctrl({ k: 'sdp', d: { type: pc.localDescription.type, sdp: pc.localDescription.sdp } });
      }).catch(function (e) { log('rtc offer', e); self.closeRtc(); });
    } catch (e) { log('rtc', e); this.closeRtc(); }
  };
  LP.onSdp = function (d) {
    var self = this;
    if (this.rtcDead || !d) return;
    if (!this.rtcCtor()) { this.ctrl({ k: 'nortc' }); return; }
    try {
      if (d.type === 'offer') {
        var pc = this.pc || this.makePc();
        pc.setRemoteDescription(d).then(function () { self.flushIce(); return pc.createAnswer(); })
          .then(function (a) { return pc.setLocalDescription(a); })
          .then(function () { self.ctrl({ k: 'sdp', d: { type: pc.localDescription.type, sdp: pc.localDescription.sdp } }); })
          .catch(function (e) { log('rtc answer', e); self.closeRtc(); });
      } else if (this.pc) {
        this.pc.setRemoteDescription(d).then(function () { self.flushIce(); }).catch(function (e) { log('rtc remote', e); self.closeRtc(); });
      }
    } catch (e) { this.closeRtc(); }
  };
  LP.onIce = function (c) {
    if (this.rtcDead || !c) return;
    if (this.pc && this.pc.remoteDescription) { this.pc.addIceCandidate(c).catch(function () {}); }
    else this.iceQ.push(c);
  };
  LP.flushIce = function () { var q = this.iceQ; this.iceQ = []; for (var i = 0; i < q.length; i++) this.onIce(q[i]); };
  LP.wireDc = function (dc) {
    var self = this;
    this.dc = dc;
    dc.onopen = function () { if (self.rtcDead) return; self.dcOpen = true; self.lastDc = nowMs(); if (self.core) self.core.setMode('p2p'); log('p2p open'); };
    dc.onclose = function () { self.dcOpen = false; if (self.core) self.core.setMode('relay'); };
    dc.onerror = function () {};
    dc.onmessage = function (e) {
      self.lastDc = nowMs();
      var p; try { p = JSON.parse(e.data); } catch (x) { return; }
      if (self.core) { if (self.core.mode !== 'p2p' && self.dcOpen) self.core.setMode('p2p'); self.core.receive(p); }
    };
  };
  LP.closeRtc = function () {
    this.rtcDead = true; this.dcOpen = false;
    try { if (this.dc) this.dc.close(); } catch (e) {}
    try { if (this.pc) this.pc.close(); } catch (e) {}
    this.dc = null; this.pc = null;
    if (this.core) this.core.setMode('relay');
  };

  LP.onCoreEnd = function () { var self = this; this.after(function () { self.close(); }, 300); };
  LP.close = function () {
    if (this.closed) return;
    this.closed = true;
    for (var i = 0; i < this.timers.length; i++) { clearInterval(this.timers[i]); clearTimeout(this.timers[i]); }
    this.rtcDead = true;
    try { if (this.dc) this.dc.close(); } catch (e) {}
    try { if (this.pc) this.pc.close(); } catch (e) {}
    dropChannel(this.ch);
    if (link === this) link = null;
  };
  LP.leave = function (reason) {
    if (this.peer) this.ctrl({ k: 'bye', reason: reason || 'left' });
    if (this.core) this.core.end(null, reason || 'left');
    else if (this.rejectMatch) this.rejectMatch(new Error('left'));
    var self = this; setTimeout(function () { self.close(); }, 150); // let 'bye' flush
  };

  // ---------------------------------------------------------------- quick match
  function quick(qo) {
    qo = qo || {};
    return getClient().then(function () {
      leave();
      me.name = getName();
      return new Promise(function (resolve, reject) {
        var lobbyName = qo.lobby || opts.lobby || 'mma-lobby';
        var meta = { id: me.id, name: me.name, t: Date.now() };
        var ch = openChannel(lobbyName, me.id);
        var ctl = quickCtl = { done: false, pending: null, attempt: null, ignore: {}, ch: ch };
        var evalT;
        function send(ev, p) { p.from = me.id; try { ch.send({ type: 'broadcast', event: ev, payload: p }); } catch (e) {} }
        function finish(m) {
          if (ctl.done) return; ctl.done = true; clearInterval(evalT);
          dropChannel(ch); if (quickCtl === ctl) quickCtl = null; resolve(m);
        }
        ctl.cancel = function (err) {
          if (ctl.done) return; ctl.done = true; clearInterval(evalT);
          if (ctl.attempt) ctl.attempt.close();
          dropChannel(ch); if (quickCtl === ctl) quickCtl = null; reject(err || new Error('cancelled'));
        };
        function retry(err) {
          log('quick retry', err && err.message);
          if (ctl.done) return;
          ctl.attempt = null; ctl.pending = null;
          safe(function () { return ch.track(meta); });
          setTimeout(evaluate, 300 + (rand32() % 700));
        }
        function attempt(chName, isHost, peerId, peerName) {
          safe(function () { return ch.untrack(); });
          var l = new MatchLink(chName, isHost, { peerId: peerId, peerName: peerName });
          ctl.attempt = l; link = l;
          l.open().then(function () { return l.matchP; }).then(function (m) { if (ctl.done) { l.leave(); return; } finish(m); }, function (e) { l.close(); if (ctl.attempt === l) retry(e); });
        }
        function evaluate() {
          if (ctl.done || ctl.pending || ctl.attempt) return;
          var st = ch.presenceState(), list = [], t = Date.now(), k, m, i;
          for (k in st) { m = st[k] && st[k][0]; if (m && m.id && !(ctl.ignore[m.id] > t)) list.push(m); }
          list.sort(function (a, b) { return a.t - b.t || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0); });
          for (i = 0; i < list.length; i++) if (list[i].id === me.id) break;
          if (i >= list.length || i % 2 || i + 1 >= list.length) return; // not in view yet / guest / no partner
          var partner = list[i + 1];
          var pend = ctl.pending = { to: partner.id, mch: 'mma-m-' + randStr(10) };
          send('inv', { to: partner.id, mch: pend.mch, name: me.name });
          pend.timer = setTimeout(function () {
            if (ctl.pending !== pend) return;
            ctl.pending = null; ctl.ignore[partner.id] = Date.now() + 8000; evaluate();
          }, CFG.inviteMs);
        }
        ch.on('presence', { event: 'sync' }, evaluate);
        ch.on('broadcast', { event: 'inv' }, function (msg) {
          var p = msg.payload || {};
          if (p.to !== me.id || ctl.done) return;
          if (ctl.pending || ctl.attempt) { send('dec', { to: p.from, mch: p.mch }); return; }
          send('acc', { to: p.from, mch: p.mch, name: me.name });
          attempt(p.mch, false, p.from, p.name);
        });
        ch.on('broadcast', { event: 'acc' }, function (msg) {
          var p = msg.payload || {};
          if (p.to !== me.id) return;
          var pend = ctl.pending;
          if (ctl.done || !pend || pend.mch !== p.mch || pend.to !== p.from) { send('cancel', { to: p.from, mch: p.mch }); return; }
          clearTimeout(pend.timer); ctl.pending = null;
          attempt(p.mch, true, p.from, p.name);
        });
        ch.on('broadcast', { event: 'dec' }, function (msg) {
          var p = msg.payload || {};
          if (p.to !== me.id || !ctl.pending || ctl.pending.mch !== p.mch) return;
          clearTimeout(ctl.pending.timer); ctl.pending = null; ctl.ignore[p.from] = Date.now() + 3000;
          setTimeout(evaluate, 200 + (rand32() % 500));
        });
        ch.on('broadcast', { event: 'cancel' }, function (msg) {
          var p = msg.payload || {};
          if (p.to !== me.id || !ctl.attempt || ctl.attempt.chName !== p.mch || ctl.attempt.core) return;
          ctl.attempt.fail(new Error('cancelled by host'));
        });
        subscribe(ch).then(function () {
          if (ctl.done) return;
          safe(function () { return ch.track(meta); });
          evalT = setInterval(evaluate, 1500);
          emit('status', 'searching');
        }, function (e) { ctl.cancel(e); });
      });
    });
  }

  // ---------------------------------------------------------------- rooms
  function create() {
    return getClient().then(function () {
      leave();
      me.name = getName();
      var tries = 0;
      function tryCode() {
        var code = randCode(), l = new MatchLink('mma-r-' + code, true, { presence: true, handshakeTimeout: false, code: code });
        link = l;
        return l.open().then(function () {
          return l.ch.track({ id: me.id, host: 1, t: Date.now() }).then(function () {
            return new Promise(function (r) { setTimeout(r, 700); });
          });
        }).then(function () {
          var st = l.ch.presenceState(), k, m;
          for (k in st) { m = st[k] && st[k][0]; if (m && m.host && m.id !== me.id) { l.close(); if (++tries > 4) throw new Error('No free room code'); return tryCode(); } }
          roomCtl = l;
          l.matchP.then(function () { roomCtl = null; }, function () {});
          return { code: code, match: l.matchP };
        });
      }
      return tryCode();
    });
  }
  function join(code) {
    code = String(code || '').toUpperCase().replace(/[^A-Z]/g, '');
    if (!/^[A-HJ-NP-Z]{4}$/.test(code)) return Promise.reject(new Error('Invalid room code'));
    return getClient().then(function () {
      leave();
      me.name = getName();
      var l = new MatchLink('mma-r-' + code, false, { code: code });
      link = l;
      return l.open().then(function () { return l.matchP; });
    });
  }
  function linkCode() {
    try {
      var m = /[?&]room=([A-Za-z]{4})\b/.exec(root.location.search || '');
      if (!m) return null;
      var c = m[1].toUpperCase();
      return /^[A-HJ-NP-Z]{4}$/.test(c) ? c : null;
    } catch (e) { return null; }
  }
  function roomUrl(code) {
    var l = root.location; return l.origin + l.pathname + '?room=' + code;
  }

  function leave() {
    if (quickCtl) quickCtl.cancel(new Error('left'));
    if (link) link.leave('left');
    link = null; roomCtl = null;
  }

  // visibility: mark hidden immediately so heartbeats carry the flag; forfeit check runs in heartbeat
  if (root.document && root.document.addEventListener) {
    root.document.addEventListener('visibilitychange', function () {
      if (link && link.core) { link.core.hidden = root.document.hidden; link.heartbeat(); }
    });
    root.addEventListener && root.addEventListener('pagehide', function () { if (link) link.leave('closed'); });
  }

  var net = MMA.net = {
    init: function (c, o) { cfg = c || root.MP_CONFIG; opts = o || {}; if (opts.id) me.id = opts.id; return net; },
    quick: quick, create: create, join: join, leave: leave,
    on: on, off: off, linkCode: linkCode, roomUrl: roomUrl,
    session: null, simOpts: null, debug: false,
    get id() { return me.id; },
    config: CFG, _Core: Core, SUPABASE_UMD: SUPABASE_UMD
  };
})(typeof window !== 'undefined' ? window : globalThis);

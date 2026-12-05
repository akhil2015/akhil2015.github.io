/* Umbra: procedural Web Audio. Weapon foley (swings, cuts, stabs, glass, wood, chain, steel), unarmed impacts,
   projectile flight loops, crowd bed, bell, and per-arena procedural reverb. No sample files: everything is synthesized.

   ---------------- Music integration (for js/music.js, MMA.music) ----------------
   The old drone/heartbeat music bed is gone. Background music lives in js/music.js and plugs in here:
     MMA.audio.ctx        the shared AudioContext (null until the first user gesture creates it).
     MMA.audio.musicBus   a GainNode to connect music into. It runs through the ducker and the master
                          compressor/limiter, and the master mute applies to it. Do not connect to ctx.destination.
     MMA.audio.onReady(fn) calls fn(ctx, musicBus) once the context exists (immediately if it already does).
     MMA.audio.duck(amount, ms)  dips music (and the crowd) by `amount` (0..1) for `ms`, then recovers.
                          Big hits, knockdowns, KOs and Eclipse finishers call it automatically.
     MMA.audio.isMuted() / setMuted(m)  the global mute (key M / Sound toggle).
     MMA.audio.musicVolume(v) sets the music bus level (0..1, default 0.6).
   iOS / mobile unlock is owned here (bindUnlock): music needs nothing extra, just schedule once ctx.state === 'running'.
   game.js calls MMA.audio.music(on) and MMA.audio.tension(v); they are forwarded to MMA.music.setOn(on) / .on(on) and
   MMA.music.setTension(v) / .tension(v) when js/music.js defines them.

   ---------------- Event plumbing ----------------
   game.js forwards some sim events as A.sfx(name, e). Where it passes no event (swing, block, clang/clash, whiff),
   the matching event is looked up in MMA.game.state.ev in order. A.tension() is called every tick by game.js and doubles as
   the per-frame update (projectile loops, Ren's draw / resheathe cues, events game.js does not forward, arena reverb).
   Missing hooks are requested in AUDIO_REQUESTS.md. */
(function () {
  'use strict';
  var MMA = window.MMA = window.MMA || {};
  var A = MMA.audio = {};
  var ac = null, master, comp, limiter, sfxBus, musicBus, duckG, crowdGain, crowdF, noiseBuf, verb, verbIn, verbOut, timer = null;
  var muted = false, musicVol = 0.6;
  try { muted = localStorage.getItem('mma.mute') === '1'; } catch (e) {}
  var tension = 0, offline = false, T0 = null;
  var readyFns = [];
  A.ctx = null; A.musicBus = null;
  A.stats = {};
  function stat(k) { A.stats[k] = (A.stats[k] || 0) + 1; }
  A.resetStats = function () { A.stats = {}; };

  /* ---------- helpers ---------- */
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function vary(v, p) { return v * (1 + (Math.random() * 2 - 1) * (p == null ? 0.06 : p)); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function now() { return T0 != null ? T0 : ac.currentTime; }
  var rr = {};   // round-robin counters per sound family
  function robin(k, n) { rr[k] = ((rr[k] | 0) + 1 + ((Math.random() * (n - 1)) | 0)) % n; return rr[k]; }

  /* ---------- graph ---------- */
  function build(ctx) {
    ac = ctx;
    master = ac.createGain(); master.gain.value = muted && !offline ? 0 : 0.9;
    comp = ac.createDynamicsCompressor();      // glue
    comp.threshold.value = -16; comp.knee.value = 8; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.22;
    limiter = ac.createDynamicsCompressor();   // brickwall-ish safety
    limiter.threshold.value = -3; limiter.knee.value = 0; limiter.ratio.value = 20; limiter.attack.value = 0.001; limiter.release.value = 0.09;
    if (offline && A._raw) master.connect(ac.destination); else { master.connect(comp); comp.connect(limiter); limiter.connect(ac.destination); }
    sfxBus = ac.createGain(); sfxBus.gain.value = 1; sfxBus.connect(master);
    duckG = ac.createGain(); duckG.gain.value = 1; duckG.connect(master);
    musicBus = ac.createGain(); musicBus.gain.value = musicVol; musicBus.connect(duckG);
    verbIn = ac.createGain(); verbIn.gain.value = 1;
    verb = ac.createConvolver(); verb.normalize = false;
    verbOut = ac.createGain(); verbOut.gain.value = 0.25;
    verbIn.connect(verb); verb.connect(verbOut); verbOut.connect(master);
    var len = ac.sampleRate * 2; noiseBuf = ac.createBuffer(1, len, ac.sampleRate);
    var nd = noiseBuf.getChannelData(0); for (var i = 0; i < len; i++) nd[i] = Math.random() * 2 - 1;
    curArena = null; setArena(arenaId || 'pub');
  }
  function init() {
    if (ac) return true;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    try {
      build(new AC());
      // crowd bed: filtered looping noise with a slow murmur (ducked with the music)
      var src = ac.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
      crowdF = ac.createBiquadFilter(); crowdF.type = 'bandpass'; crowdF.frequency.value = 700; crowdF.Q.value = 0.6;
      crowdGain = ac.createGain(); crowdGain.gain.value = 0.0;
      src.connect(crowdF); crowdF.connect(crowdGain); crowdGain.connect(duckG);
      var cs = ac.createGain(); cs.gain.value = 0.3; crowdGain.connect(cs); cs.connect(verbIn);
      src.start();
      timer = setInterval(watchdog, 50);
      A.ctx = ac; A.musicBus = musicBus;
      var fns = readyFns; readyFns = [];
      fns.forEach(function (fn) { try { fn(ac, musicBus); } catch (e) {} });
    } catch (e) { ac = null; return false; }
    return true;
  }
  A.onReady = function (fn) { if (ac && !offline) { try { fn(ac, musicBus); } catch (e) {} } else readyFns.push(fn); };
  A.musicVolume = function (v) { musicVol = clamp(+v || 0, 0, 1); if (ac && musicBus) musicBus.gain.setTargetAtTime(musicVol, ac.currentTime, 0.05); };

  /* ---------- per-arena procedural reverb ---------- */
  // pub: small dark room; cellar: stone room; alley/crossing: street slapback; peak: open air with a far echo; monastery: light hall
  var ROOMS = {
    pub: { len: 0.6, t60: 0.42, er: [6, 9, 13, 17, 22, 29], erg: 0.5, damp: [0.55, 0.12], wet: 0.24 },
    cellar: { len: 1.4, t60: 1.15, er: [11, 17, 23, 31, 43, 57, 71], erg: 0.55, damp: [0.8, 0.25], wet: 0.3 },
    alley: { len: 0.9, t60: 0.28, er: [5, 9], erg: 0.3, damp: [0.7, 0.3], wet: 0.24, taps: [[96, 0.55], [192, 0.24], [290, 0.1]] },
    crossing: { len: 1.0, t60: 0.35, er: [7, 12], erg: 0.3, damp: [0.7, 0.3], wet: 0.2, taps: [[124, 0.45], [251, 0.18], [380, 0.07]] },
    peak: { len: 1.8, t60: 1.2, er: [], erg: 0, damp: [0.5, 0.1], wet: 0.12, diff: 0.35, taps: [[430, 0.22], [910, 0.08]] },
    monastery: { len: 2.2, t60: 1.9, er: [19, 31, 47], erg: 0.25, damp: [0.6, 0.15], wet: 0.17, diff: 0.7 }
  };
  var irCache = {}, curArena = null, arenaId = 'pub';
  function makeIR(id) {
    var P = ROOMS[id] || ROOMS.pub, sr = ac.sampleRate, n = Math.floor(sr * P.len), b = ac.createBuffer(2, n, sr);
    for (var c = 0; c < 2; c++) {
      var d = b.getChannelData(c), y = 0, i, k = -6.9 / (P.t60 * sr), dl = P.diff == null ? 1 : P.diff;
      for (i = 0; i < n; i++) {
        var a = P.damp[0] + (P.damp[1] - P.damp[0]) * (i / n);   // HF absorption grows with time
        y += a * ((Math.random() * 2 - 1) - y);
        var on = i < sr * 0.004 ? i / (sr * 0.004) : 1;
        d[i] = y * Math.exp(k * i) * dl * on;
      }
      P.er.forEach(function (ms, j) { var p = Math.floor((ms + c * 1.7 + j * 0.3) * sr / 1000); if (p < n) d[p] += (j % 2 ? -1 : 1) * P.erg * Math.pow(0.82, j); });
      (P.taps || []).forEach(function (tp) {   // discrete echoes: a short smeared click, darker each bounce
        var p = Math.floor((tp[0] + c * 3) * sr / 1000), w = Math.floor(sr * 0.006);
        for (var q = 0; q < w && p + q < n; q++) d[p + q] += tp[1] * (Math.random() * 2 - 1) * Math.exp(-q / (w * 0.35)) * 1.2;
      });
    }
    // normalise energy so wet levels are comparable between rooms
    var e = 0, L = b.getChannelData(0), Rr = b.getChannelData(1);
    for (var j = 0; j < n; j++) e += L[j] * L[j] + Rr[j] * Rr[j];
    var g = 1 / Math.sqrt(e / 2 + 1e-9);
    for (j = 0; j < n; j++) { L[j] *= g; Rr[j] *= g; }
    return b;
  }
  function setArena(id) {
    if (!ROOMS[id]) id = 'pub';
    arenaId = id;
    if (!ac || curArena === id) return;
    curArena = id;
    var key = id + ':' + ac.sampleRate;
    if (offline || !irCache[key]) { var ir = makeIR(id); if (!offline) irCache[key] = ir; verb.buffer = ir; }
    else verb.buffer = irCache[key];
    verbOut.gain.value = ROOMS[id].wet;
  }
  A.setArena = function (id) { arenaId = ROOMS[id] ? id : 'pub'; if (ac) setArena(arenaId); };
  A.arena = function () { return arenaId; };

  /* ---------- mobile unlock ---------- */
  var silentEl = null;
  function silentURI() {
    var n = 4000, b = [], i;
    function s(x) { for (var k = 0; k < x.length; k++) b.push(x.charCodeAt(k)); }
    function u32(v) { b.push(v & 255, (v >> 8) & 255, (v >> 16) & 255, (v >>> 24) & 255); }
    function u16(v) { b.push(v & 255, (v >> 8) & 255); }
    s('RIFF'); u32(36 + n); s('WAVEfmt '); u32(16); u16(1); u16(1); u32(8000); u32(8000); u16(1); u16(8); s('data'); u32(n);
    for (i = 0; i < n; i++) b.push(128);
    var str = ''; for (i = 0; i < b.length; i++) str += String.fromCharCode(b[i]);
    return 'data:audio/wav;base64,' + btoa(str);
  }
  function silentLoop(on) {
    try {
      if (!on) { if (silentEl && !silentEl.paused) silentEl.pause(); return; }
      if (!silentEl) {
        silentEl = document.createElement('audio');
        silentEl.setAttribute('playsinline', ''); silentEl.setAttribute('webkit-playsinline', '');
        silentEl.setAttribute('x-webkit-airplay', 'deny'); silentEl.preload = 'auto'; silentEl.loop = true;
        silentEl.src = silentURI();
      }
      if (silentEl.paused) { var p = silentEl.play(); if (p && p.catch) p.catch(function () {}); }
    } catch (e) {}
  }
  function wakeAudio(gesture) {
    if (!ac || document.hidden) return;
    try { if (navigator.audioSession && navigator.audioSession.type !== 'playback') navigator.audioSession.type = 'playback'; } catch (e) {}
    if (ac.state !== 'running' && ac.state !== 'closed') {
      try { var p = ac.resume(); if (p && p.catch) p.catch(function () {}); } catch (e) {}
      if (gesture) {
        try { var b = ac.createBufferSource(); b.buffer = ac.createBuffer(1, 1, 22050); b.connect(ac.destination); b.start(0); } catch (e) {}
      }
    }
    if (gesture || silentEl) silentLoop(!muted);
  }
  A.unlock = function () {
    var fresh = !ac;
    if (!init()) return;
    if (fresh) ac.onstatechange = function () { if (ac.state !== 'running' && !document.hidden) wakeAudio(false); };
    wakeAudio(true);
  };
  A.bindUnlock = function () {
    ['pointerdown', 'pointerup', 'touchend', 'mousedown', 'click', 'keydown'].forEach(function (ev) {
      addEventListener(ev, function () { A.unlock(); }, { capture: true, passive: true });
    });
    addEventListener('pageshow', function () { if (!document.hidden) wakeAudio(false); });
    document.addEventListener('visibilitychange', function () { if (document.hidden) A.suspend(); else wakeAudio(false); });
  };
  A.suspend = function () { silentLoop(false); try { if (ac && ac.state === 'running') ac.suspend(); } catch (e) {} };
  A.resume = function () { wakeAudio(false); };
  A.state = function () { return ac ? ac.state : 'none'; };
  A.isMuted = function () { return muted; };
  A.setMuted = function (m) {
    muted = !!m;
    try { localStorage.setItem('mma.mute', muted ? '1' : '0'); } catch (e) {}
    if (ac) master.gain.setTargetAtTime(muted ? 0 : 0.9, ac.currentTime, 0.05);
    if (muted) stopLoops();
    if (silentEl || ac) silentLoop(!muted);
  };

  /* ---------- ducking ---------- */
  A.duck = function (amount, ms) {
    if (!ac || !duckG || offline) return;
    var t = ac.currentTime, g = duckG.gain, lvl = clamp(1 - (amount == null ? 0.5 : amount), 0.05, 1);
    g.cancelScheduledValues(t); g.setValueAtTime(g.value, t);
    g.setTargetAtTime(lvl, t, 0.012);
    g.setTargetAtTime(1, t + (ms == null ? 400 : ms) / 1000, 0.25);
  };

  /* ---------- voice primitives ---------- */
  var cur = null;   // per-sound output: { node, fx }
  var voices = [], MAXV = 22;
  A.voiceLimit = function (n) { if (n != null) MAXV = n | 0; return MAXV; };   // tests: lift the cap when stepping faster than real time
  function begin(dur, prio, pan, fx) {
    var t = now();
    if (!offline) {
      voices = voices.filter(function (e) { return e > t; });
      if (voices.length >= MAXV && (prio | 0) < 2) return false;
      if (voices.length >= MAXV + 10) return false;
      voices.push(t + dur);
    }
    var node = sfxBus;
    if (pan && ac.createStereoPanner) { node = ac.createStereoPanner(); node.pan.value = clamp(pan, -0.8, 0.8); node.connect(sfxBus); }
    cur = { node: node, fx: fx == null ? 0.35 : fx };
    return true;
  }
  function out(g, o) {
    g.connect(o.bus || (cur ? cur.node : sfxBus));
    var fx = o.fx != null ? o.fx : (o.bus ? 0 : cur ? cur.fx : 0);
    if (fx > 0) { var s = ac.createGain(); s.gain.value = fx; g.connect(s); s.connect(verbIn); }
  }
  function env(p, t0, a, v, d, exA) {
    p.value = 0;   // silent before t0: otherwise the default gain of 1 leaks a 1-sample click at a sub-sample start
    p.setValueAtTime(0.0001, t0);
    if (exA) p.exponentialRampToValueAtTime(Math.max(0.0002, v), t0 + a); else p.linearRampToValueAtTime(v, t0 + a);
    p.exponentialRampToValueAtTime(0.0001, t0 + a + d);
  }
  function filt(type, f, q) { var b = ac.createBiquadFilter(); b.type = type; b.frequency.value = f; if (q != null) b.Q.value = q; return b; }
  // noise burst: f/mid/to filter sweep (Hz), q, ft filter type, hp/lp extra, a attack, d decay, v level, ea exponential attack, am {r, d}
  function nz(o) {
    var t0 = now() + (o.t || 0), a = o.a || 0.002, d = o.d, v = o.v;
    var src = ac.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
    if (o.rate) src.playbackRate.value = o.rate;
    var n = src;
    if (o.f) {
      var f = filt(o.ft || 'bandpass', o.f, o.q || 1);
      f.frequency.setValueAtTime(o.f, t0);
      if (o.mid) { f.frequency.exponentialRampToValueAtTime(o.mid, t0 + (o.mt != null ? o.mt : a)); if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t0 + a + d); }
      else if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t0 + (o.tt || a + d));
      n.connect(f); n = f;
    }
    if (o.hp) { var h = filt('highpass', o.hp, 0.7); n.connect(h); n = h; }
    if (o.lp) { var l = filt('lowpass', o.lp, 0.7); n.connect(l); n = l; }
    if (o.am) n = amod(n, t0, o.am, a + d);
    var g = ac.createGain(); env(g.gain, t0, a, v, d, o.ea);
    n.connect(g); out(g, o);
    src.start(t0, Math.random() * 1.8); src.stop(t0 + a + d + 0.05);
    return g;
  }
  // amplitude modulation (rotation whirr / tumble): gain swings between 1-2*depth and 1, rate may glide
  function amod(n, t0, am, dur) {
    var g = ac.createGain(); g.gain.value = 1 - am.d;
    var lfo = ac.createOscillator(); lfo.type = am.type || 'sine';
    lfo.frequency.setValueAtTime(am.r, t0); if (am.to) lfo.frequency.linearRampToValueAtTime(am.to, t0 + dur);
    var lg = ac.createGain(); lg.gain.value = am.d; lfo.connect(lg); lg.connect(g.gain);
    lfo.start(t0); lfo.stop(t0 + dur + 0.06);
    n.connect(g); return g;
  }
  function tn(o) {
    var t0 = now() + (o.t || 0), d = o.d, a = o.a || 0.003, v = o.v;
    var osc = ac.createOscillator(); osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(o.f, t0);
    if (o.mid) { osc.frequency.exponentialRampToValueAtTime(o.mid, t0 + (o.mt || a)); if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t0 + a + d); }
    else if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t0 + (o.tt || a + d));
    var n = osc;
    if (o.lp) { var f = filt('lowpass', o.lp, 0.7); n.connect(f); n = f; }
    var g = ac.createGain(); env(g.gain, t0, a, v, d, o.ea);
    n.connect(g); out(g, o);
    osc.start(t0); osc.stop(t0 + a + d + 0.05);
  }
  // inharmonic ring: partial ratios r[], per-partial decay ds[] (s), amplitudes am[]
  function ring(o) {
    var t0 = now() + (o.t || 0), f0 = o.f;
    for (var i = 0; i < o.r.length; i++) {
      var fr = f0 * o.r[i] * (1 + (Math.random() - 0.5) * 0.012);
      if (fr > 16000) continue;
      var osc = ac.createOscillator(); osc.type = 'sine'; osc.frequency.value = fr;
      var g = ac.createGain(), d = o.ds[i % o.ds.length], v = o.v * (o.am ? o.am[i % o.am.length] : 1);
      g.gain.value = 0; g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(v, t0 + (o.a || 0.0015));
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
      osc.connect(g); out(g, o);
      osc.start(t0); osc.stop(t0 + d + 0.05);
    }
  }
  function click(t, v, hp, d) { nz({ t: t, f: hp || 5000, ft: 'highpass', q: 0.7, a: 0.0008, d: d || 0.012, v: v }); }
  function thud(t, f, v, d, to) { tn({ t: t, f: vary(f, 0.05), to: to || f * 0.45, d: d, a: 0.002, v: v }); }

  // partial sets (round-robin picks one so repeats differ)
  var STEEL = [[1, 2.32, 3.73, 4.97, 6.61], [1, 1.59, 2.71, 3.88, 5.12], [1, 2.04, 2.89, 4.41, 5.93]];
  var BAR = [[1, 2.756, 5.404, 8.933], [1, 2.6, 4.9, 7.6], [1, 2.92, 5.71, 9.2]];
  var GLASS = [[1, 1.73, 2.41, 3.32], [1, 1.52, 2.88, 3.9], [1, 1.81, 2.27, 3.61]];
  var WOOD = [[1, 2.41, 3.88], [1, 2.18, 4.2], [1, 2.63, 3.51]];

  /* ---------- weapon sound design ---------- */
  // speed ~0.7..1.4 scales filter centre and level (faster swing = brighter, louder)
  function swing(kind, o) {
    var sp = o.speed || 1, hv = o.hv | 0, k = Math.sqrt(sp), v = (0.6 + sp * 0.4) * (kind === 'fist' || !kind ? 1 : 1.8);
    switch (kind) {
      case 'twin':   // short, thin and high; the second tanto trails a hair behind
        nz({ f: vary(2400 * k), mid: vary(6800 * k), to: 2600, mt: 0.045, q: 3.2, a: 0.05, d: 0.08 + hv * 0.025, v: 0.075 * v, ea: 1 });
        nz({ t: 0.004, f: 7000, ft: 'highpass', q: 0.7, a: 0.035, d: 0.06, v: 0.03 * v, ea: 1 });
        if (Math.random() < 0.6) nz({ t: rnd(0.022, 0.04), f: vary(3000 * k), mid: vary(7600 * k), to: 3000, mt: 0.035, q: 4, a: 0.035, d: 0.06, v: 0.035 * v, ea: 1 });
        break;
      case 'sword':  // airy draw-swing with a faint blade whistle
        nz({ f: vary(1700 * k), mid: vary(5200 * k), to: 1500, mt: 0.07, q: 2.4, a: 0.07, d: 0.13 + hv * 0.04, v: 0.085 * v, ea: 1 });
        nz({ f: 5200, ft: 'highpass', q: 0.6, a: 0.06, d: 0.15, v: 0.035 * v, ea: 1 });
        tn({ f: vary(2700), mid: vary(3700), to: 2300, mt: 0.07, a: 0.07, d: 0.1, v: 0.006 * v, ea: 1 });
        break;
      case 'cane':   // sheathed cane: slim wooden swish
        nz({ f: vary(700 * k), mid: vary(2300 * k), to: 650, mt: 0.06, q: 2, a: 0.06, d: 0.11 + hv * 0.03, v: 0.065 * v, ea: 1 });
        break;
      case 'staff':  // long, low, rotating "whum"
        nz({ f: vary(280 * k), mid: vary(1150 * k), to: 240, mt: 0.12, q: 2.2, a: 0.12, d: 0.2 + hv * 0.07, v: 0.11 * v, ea: 1, am: { r: 13 + hv * 3, d: 0.28 } });
        nz({ f: 180, mid: 420, to: 160, mt: 0.12, ft: 'lowpass', q: 0.8, a: 0.12, d: 0.18 + hv * 0.06, v: 0.06 * v, ea: 1 });
        break;
      case 'stool':  // heavy, broad, tumbling
        nz({ f: vary(220 * k), mid: vary(720 * k), to: 180, mt: 0.16, q: 1.2, a: 0.16, d: 0.26, v: 0.14 * v, ea: 1, am: { r: 7, d: 0.3 } });
        nz({ f: 380, ft: 'lowpass', q: 0.7, a: 0.15, d: 0.22, v: 0.08 * v, ea: 1 });
        break;
      case 'hatchet':  // heavy head rotating, with a thin edge whistle
        nz({ f: vary(420 * k), mid: vary(1500 * k), to: 340, mt: 0.1, q: 1.8, a: 0.1, d: 0.17 + hv * 0.05, v: 0.11 * v, ea: 1, am: { r: 15, d: 0.33 } });
        nz({ f: vary(3000), mid: 4300, to: 2400, mt: 0.1, q: 6, a: 0.1, d: 0.12, v: 0.022 * v, ea: 1 });
        break;
      case 'chain':  // whistling rope-whirr plus a loose jingle
        nz({ f: vary(1300 * k), mid: vary(2900 * k), to: 1200, mt: 0.13, q: 1.5, a: 0.13, d: 0.2 + hv * 0.05, v: 0.08 * v, ea: 1, am: { r: 26, to: 38, d: 0.42 } });
        tn({ f: vary(1700), mid: vary(2700), to: 1500, mt: 0.13, a: 0.13, d: 0.16, v: 0.01 * v, ea: 1 });
        jingle(0.02, 5, 0.25, 0.012 * v);
        break;
      case 'bottle':  // mid whoosh with the bottle-mouth "whoo"
        nz({ f: vary(600 * k), mid: vary(1900 * k), to: 520, mt: 0.08, q: 1.6, a: 0.08, d: 0.13 + hv * 0.03, v: 0.075 * v, ea: 1 });
        tn({ f: vary(520), mid: vary(690), to: 470, mt: 0.08, a: 0.08, d: 0.1, v: 0.009 * v, ea: 1 });
        break;
      default:       // unarmed
        nz({ f: 500, mid: 1700 + hv * 400, to: 550, mt: 0.06 + hv * 0.03, q: 1.4, a: 0.06 + hv * 0.03, d: 0.1 + hv * 0.07, v: (0.05 + hv * 0.035) * v, ea: 1 });
    }
  }
  function jingle(t, n, span, v) {   // loose chain links: tiny metallic ticks
    for (var i = 0; i < n; i++) {
      var tt = t + Math.pow(Math.random(), 1.4) * span;
      ring({ t: tt, f: rnd(2600, 4200), r: [1, 1.47, 2.31], ds: [0.03, 0.02, 0.015], am: [1, 0.6, 0.4], v: v * rnd(0.6, 1.2), fx: 0.2 });
      nz({ t: tt, f: rnd(4000, 7000), q: 2, a: 0.0008, d: 0.008, v: v * 1.2 });
    }
  }
  function shatter(t, v) {   // glass break: crack, then a falling cascade of shards
    nz({ t: t, f: 1800, ft: 'highpass', q: 0.7, a: 0.001, d: 0.05, v: 0.32 * v });
    nz({ t: t, f: 3500, q: 0.8, a: 0.001, d: 0.12, v: 0.16 * v });
    thud(t, 140, 0.22 * v, 0.1);
    var n = 26;
    for (var i = 0; i < n; i++) {
      var tt = t + 0.004 + Math.pow(i / n, 1.7) * 0.55 + rnd(0, 0.02), lv = v * (1 - i / n * 0.75);
      var GL = GLASS[i % 3];
      ring({ t: tt, f: rnd(2400, 6500), r: GL, ds: [rnd(0.04, 0.12), 0.05, 0.035, 0.025], am: [1, 0.55, 0.4, 0.25], v: 0.035 * lv, fx: 0.4 });
      if (i % 2 === 0) nz({ t: tt, f: rnd(5000, 9000), q: 1.5, a: 0.0006, d: 0.01, v: 0.05 * lv });
    }
  }
  function splinter(t, v) {   // wood crack + splinters
    nz({ t: t, f: vary(1900), q: 1.1, a: 0.0008, d: 0.03, v: 0.36 * v });
    nz({ t: t, f: 900, q: 0.9, a: 0.001, d: 0.07, v: 0.2 * v });
    ring({ t: t, f: vary(290), r: WOOD[robin('wood', 3)], ds: [0.12, 0.07, 0.05], am: [1, 0.6, 0.35], v: 0.12 * v });
    for (var i = 0; i < 12; i++) {
      var tt = t + 0.01 + Math.pow(Math.random(), 1.6) * 0.28;
      nz({ t: tt, f: rnd(1400, 4200), q: rnd(2, 5), a: 0.0006, d: rnd(0.006, 0.02), v: rnd(0.04, 0.1) * v });
    }
  }
  function steelRing(t, f, v, dmul, set) {
    ring({ t: t, f: f, r: set || STEEL[robin('steel', 3)], ds: [0.2 * dmul, 0.16 * dmul, 0.12 * dmul, 0.09 * dmul, 0.07 * dmul], am: [1, 0.7, 0.5, 0.35, 0.25], v: v, fx: 0.5 });
  }

  function hitW(kind, flavor, o) {
    var hv = o.hv | 0, V = 1 + hv * 0.22, body = o.z === 1, t = 0;
    switch (kind) {
      case 'twin': case 'sword':
        if (flavor === 'stab') {   // short, dull, close: click + muffled thud, tiny ring
          click(t, 0.22 * V, 4500, 0.006);
          nz({ t: 0.002, f: vary(1300), to: 380, q: 1.2, a: 0.002, d: 0.07, v: 0.26 * V });
          nz({ t: 0.004, f: 500, ft: 'lowpass', q: 0.8, a: 0.003, d: 0.09 + hv * 0.03, v: 0.28 * V });
          thud(0.002, body ? 120 : 150, 0.32 * V, 0.12 + hv * 0.04);
          steelRing(0, vary(2600, 0.08), 0.012, 0.6);
        } else {                   // slash: bright transient, downward "shhk", swish-through, faint ring
          var draw = flavor === 'draw';
          click(t, 0.3 * V, 6500, 0.01);
          nz({ f: vary(7500, 0.08), to: vary(1600), q: 1.5, a: 0.002, d: 0.1 + hv * 0.03, v: 0.3 * V, tt: 0.09 });
          nz({ t: 0.012, f: vary(4200), to: 1100, q: 1.1, a: 0.02, d: draw ? 0.22 : 0.16, v: 0.1 * V });
          thud(0.001, body ? 110 : 140, 0.26 * V, 0.1 + hv * 0.04);
          if (hv >= 2) tn({ f: 70, to: 32, d: 0.3, v: 0.28, fx: 0.3 });
          steelRing(0.002, vary(kind === 'sword' ? 2900 : 3300, 0.08), draw ? 0.04 : 0.022, draw ? 3.5 : 1);
        }
        break;
      case 'cane':   // sheathed cane: light hollow tock
        click(t, 0.18 * V, 3500, 0.008);
        ring({ f: vary(780), r: WOOD[robin('wood', 3)], ds: [0.07, 0.045, 0.03], am: [1, 0.6, 0.4], v: 0.13 * V });
        thud(0, 160, 0.3 * V, 0.1);
        nz({ f: 1400, q: 1, a: 0.001, d: 0.05, v: 0.16 * V });
        break;
      case 'staff':  // hollow wooden thwack
        click(t, 0.24 * V, 3000, 0.008);
        nz({ f: vary(520), q: 6, a: 0.001, d: 0.09, v: 0.3 * V });
        ring({ f: vary(flavor === 'stab' ? 640 : 430), r: WOOD[robin('wood', 3)], ds: [0.11, 0.07, 0.045], am: [1, 0.55, 0.35], v: 0.16 * V });
        thud(0, body ? 110 : 140, 0.34 * V, 0.13 + hv * 0.04);
        nz({ f: 1600, q: 0.9, a: 0.001, d: 0.04, v: 0.18 * V });
        if (hv >= 2) tn({ f: 70, to: 32, d: 0.3, v: 0.25, fx: 0.3 });
        break;
      case 'stool':  // super: heavy wooden crack and splinter
        tn({ f: 90, to: 34, d: 0.45, v: 0.55, fx: 0.4 });
        thud(0, 160, 0.4, 0.18);
        splinter(0.004, 1.1);
        nz({ f: 300, to: 80, q: 0.6, a: 0.002, d: 0.35, v: 0.22, fx: 0.4 });
        break;
      case 'hatchet':  // heavy woody chop with a metallic edge
        click(t, 0.25 * V, 4000, 0.008);
        tn({ f: vary(120), to: 52, d: 0.18 + hv * 0.06, v: 0.45 * V });
        nz({ f: vary(720), q: 2, a: 0.001, d: 0.07, v: 0.32 * V });
        nz({ f: 2200, to: 900, q: 1.2, a: 0.001, d: 0.06, v: 0.14 * V });
        steelRing(0.001, vary(1750, 0.07), 0.03, 0.7);
        if (hv >= 2) tn({ f: 62, to: 28, d: 0.4, v: 0.3, fx: 0.35 });
        break;
      case 'chain':  // rattling lash; whip-tip hits add a sharp crack
        if (o.tip) {
          nz({ f: 2500, ft: 'highpass', q: 0.7, a: 0.0006, d: 0.018, v: 0.42 * V });
          tn({ f: 1900, to: 500, d: 0.02, a: 0.0006, v: 0.08 * V });
        }
        thud(0.002, body ? 120 : 150, 0.28 * V, 0.11);
        nz({ t: 0.002, f: 1200, q: 1, a: 0.001, d: 0.05, v: 0.15 * V });
        jingle(0.004, 9 + hv * 3, 0.16, 0.05 * V);
        break;
      case 'bottle':  // glassy clonk
        thud(0, 170, 0.4 * V, 0.12);
        nz({ f: vary(2400), q: 1.4, a: 0.001, d: 0.035, v: 0.22 * V });
        ring({ f: vary(1450, 0.08), r: GLASS[robin('glass', 3)], ds: [0.16, 0.1, 0.07, 0.05], am: [1, 0.6, 0.45, 0.3], v: 0.05 * V, fx: 0.4 });
        break;
      case 'bottlesmash':
        shatter(0, 1);
        break;
      default: return false;
    }
    return true;
  }
  function blockW(atk, def, o) {
    var mA = MAT[atk] || 'flesh', mD = MAT[def] || 'flesh', hv = o.hv | 0, V = 0.8 + hv * 0.2;
    if (atk === 'bottlesmash') { shatter(0, 0.85); return; }
    if (mA === 'metal' && mD === 'metal') { clangSnd(V, o.parry); return; }
    if ((mA === 'metal' && mD === 'wood') || (mA === 'wood' && mD === 'metal')) {
      woodClack(0.8 * V); steelRing(0.001, vary(2100, 0.08), 0.03 * V, 0.8);
      nz({ t: 0.005, f: 4200, to: 2400, q: 2, a: 0.004, d: 0.08, v: 0.05 * V }); return;
    }
    if (mA === 'wood' && mD === 'wood') { woodClack(V); return; }
    if (mA === 'chain') { thud(0, 170, 0.22 * V, 0.08); nz({ f: 600, ft: 'lowpass', q: 0.8, a: 0.002, d: 0.06, v: 0.15 * V }); jingle(0.003, 10, 0.18, 0.045 * V); return; }
    if (mA === 'glass') { thud(0, 190, 0.28 * V, 0.08); ring({ f: vary(1500), r: GLASS[robin('glass', 3)], ds: [0.1, 0.07, 0.05, 0.04], am: [1, 0.5, 0.4, 0.3], v: 0.03 * V }); return; }
    if (mA === 'metal') {   // blade on a guarding forearm: dull thud + short scrape
      thud(0, 190, 0.26 * V, 0.08); nz({ f: 480, ft: 'lowpass', q: 0.8, a: 0.002, d: 0.06, v: 0.16 * V });
      nz({ t: 0.004, f: 4800, to: 2600, q: 2.5, a: 0.005, d: 0.07, v: 0.05 * V }); steelRing(0.002, vary(3000), 0.008, 0.5); return;
    }
    if (mA === 'wood') {    // wood on arm
      thud(0, atk === 'stool' ? 110 : 170, 0.32 * V, 0.1); nz({ f: 520, ft: 'lowpass', q: 0.8, a: 0.002, d: 0.07, v: 0.18 * V });
      ring({ f: vary(atk === 'stool' ? 330 : 650), r: WOOD[robin('wood', 3)], ds: [0.06, 0.04, 0.03], am: [1, 0.5, 0.3], v: 0.08 * V });
      if (atk === 'stool') splinter(0.003, 0.6);
      return;
    }
    // fist into a weapon guard
    if (mD === 'metal') { thud(0, 210, 0.2, 0.07); steelRing(0.001, vary(2400), 0.012, 0.6); return; }
    if (mD === 'wood') { thud(0, 210, 0.22, 0.07); ring({ f: vary(700), r: WOOD[0], ds: [0.05, 0.035, 0.025], am: [1, 0.5, 0.3], v: 0.07 }); return; }
    nz({ f: 450, ft: 'lowpass', q: 0.8, a: 0.003, d: 0.07, v: 0.18 }); tn({ f: 210, to: 120, d: 0.08, v: 0.12 });
  }
  var MAT = { twin: 'metal', sword: 'metal', cane: 'wood', staff: 'wood', stool: 'wood', hatchet: 'wood', chain: 'chain', bottle: 'glass', fist: 'flesh' };
  function woodClack(V) {
    click(0, 0.26 * V, 2500, 0.007);
    ring({ f: vary(760), r: WOOD[robin('wood', 3)], ds: [0.07, 0.05, 0.035], am: [1, 0.7, 0.45], v: 0.2 * V });
    nz({ f: vary(1800), q: 3, a: 0.0008, d: 0.03, v: 0.22 * V });
    thud(0, 200, 0.15 * V, 0.06);
  }
  function clangSnd(V, parry) {   // steel on steel: transient, bright bar partials, scrape tail
    click(0, 0.3 * V, 5000, 0.01);
    var f = vary(parry ? 1500 : 1050, 0.08);
    ring({ f: f, r: BAR[robin('bar', 3)], ds: [0.75, 0.45, 0.3, 0.2], am: [1, 0.6, 0.4, 0.25], v: 0.09 * V, fx: 0.7 });
    steelRing(0.001, f * 2.3, 0.05 * V, 1.6);
    nz({ t: 0.004, f: 5200, to: 2600, q: 2.5, a: 0.008, d: parry ? 0.1 : 0.18, v: 0.07 * V });
    thud(0, 240, 0.12 * V, 0.06);
  }
  function drawShing(long) {   // blade leaving the cane: rising scrape into a long ring
    nz({ f: 3200, mid: 8200, to: 6000, mt: 0.09, q: 3, a: 0.06, d: 0.07, v: 0.07, ea: 1 });
    nz({ t: 0.05, f: 9000, ft: 'highpass', q: 0.7, a: 0.003, d: 0.05, v: 0.05 });
    steelRing(0.06, vary(3400, 0.05), 0.03, long ? 4 : 2.5);
  }
  function sheathClick() {   // slide home, then the click of the collar
    nz({ f: 2600, mid: 5200, to: 3800, mt: 0.12, q: 2.5, a: 0.12, d: 0.04, v: 0.035, ea: 1 });
    var t = 0.15;
    nz({ t: t, f: 3600, q: 4, a: 0.0006, d: 0.012, v: 0.25 });
    tn({ t: t, f: 2250, d: 0.025, a: 0.0006, v: 0.05 });
    ring({ t: t + 0.002, f: 640, r: WOOD[1], ds: [0.05, 0.03, 0.02], am: [1, 0.5, 0.3], v: 0.08 });
  }

  /* ---------- unarmed impacts (layered thump + slap) ---------- */
  function hitFist(o) {
    var hv = o.hv | 0, body = o.z === 1, leg = o.z === 2;
    nz({ f: body ? 900 : leg ? 1300 : 1800, q: 0.9, a: 0.002, d: 0.05 + hv * 0.02, v: 0.22 + hv * 0.09 });   // slap
    click(0, 0.08 + hv * 0.03, 3000, 0.006);
    thud(0, (body ? 120 : 160) - hv * 18, 0.35 + hv * 0.15, 0.14 + hv * 0.08, 40);                          // thump
    if (hv >= 1) tn({ f: 70, to: 32, d: 0.3 + hv * 0.1, v: 0.3 + hv * 0.1, fx: 0.25 });
    if (hv >= 2) nz({ f: 300, to: 90, q: 0.7, a: 0.003, d: 0.35, v: 0.2, fx: 0.4 });
  }

  /* ---------- projectile flight loops ---------- */
  var loops = {};
  function startLoop(key, kind, pan) {
    if (!ac || muted || ac.state !== 'running' && !offline) return null;
    var t = now(), L = { kind: kind, nodes: [], g: ac.createGain(), p: null };
    L.g.gain.value = 0.0001;
    var node = L.g;
    if (ac.createStereoPanner) { L.p = ac.createStereoPanner(); L.p.pan.value = clamp(pan || 0, -0.8, 0.8); L.g.connect(L.p); node = L.p; }
    node.connect(sfxBus);
    var vs = ac.createGain(); vs.gain.value = 0.25; node.connect(vs); vs.connect(verbIn);
    function layer(ft, f, q, rate, depth, lvl) {
      var s = ac.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
      var fl = filt(ft, f, q); s.connect(fl);
      var amg = ac.createGain(); amg.gain.value = 1 - depth; fl.connect(amg);
      var lfo = ac.createOscillator(); lfo.frequency.value = rate;
      var lg = ac.createGain(); lg.gain.value = depth; lfo.connect(lg); lg.connect(amg.gain);
      var lv = ac.createGain(); lv.gain.value = lvl; amg.connect(lv); lv.connect(L.g);
      s.start(t, Math.random()); lfo.start(t);
      L.nodes.push(s, lfo); return { f: fl, lfo: lfo };
    }
    var lvl = 0.1;
    switch (kind) {
      case 'tanto': layer('bandpass', 4200, 2.5, 34, 0.45, 1); layer('highpass', 7000, 0.7, 34, 0.3, 0.3); lvl = 0.07; break;
      case 'hatchet': layer('bandpass', 1100, 1.6, 11, 0.48, 1); layer('bandpass', 3300, 5, 11, 0.4, 0.25); lvl = 0.12; break;
      case 'crescent': layer('bandpass', 2600, 1.2, 5, 0.2, 1); layer('highpass', 6000, 0.7, 9, 0.25, 0.5); lvl = 0.06; break;
      case 'bottle': layer('bandpass', 900, 1.4, 6.5, 0.45, 1); lvl = 0.08; break;
      case 'wave': layer('lowpass', 260, 0.8, 18, 0.35, 1); lvl = 0.13; break;
      case 'orb': layer('bandpass', 420, 3, 4, 0.3, 1); lvl = 0.06; break;
      default: layer('bandpass', 1500, 1.2, 8, 0.3, 1); lvl = 0.06;
    }
    lvl *= 1.6;
    L.g.gain.setTargetAtTime(lvl, t, 0.03);
    L.lvl = lvl;
    loops[key] = L; stat('loop:' + kind);
    return L;
  }
  function stopLoop(key) {
    var L = loops[key]; if (!L) return;
    delete loops[key];
    try {
      var t = ac.currentTime; L.g.gain.cancelScheduledValues(t); L.g.gain.setTargetAtTime(0.0001, t, 0.035);
      L.nodes.forEach(function (n) { try { n.stop(t + 0.3); } catch (e) {} });
    } catch (e) {}
  }
  function stopLoops() { for (var k in loops) stopLoop(k); }

  /* ---------- game-state lookups ---------- */
  var DRAWN = { 'ren.IAIDO': [8, 30], 'ren.RIPOSTE': [1, 18], 'ren.CRESCENT': [12, 30], 'ren.PETALS': [9, 48], 'ren.FIN': [26, 100] };
  function SIM() { return MMA.sim; }
  function gstate() { return MMA.game && MMA.game.state; }
  function defOf(s, p) { try { return s && s.p[p] && SIM().defOf ? SIM().defOf(s.p[p]) : null; } catch (e) { return null; } }
  function wkind(s, p) { var D = defOf(s, p); return D && D.weapon ? D.weapon.kind : null; }
  function mvOf(id) { var S = SIM(); return S && id != null && S.MOVES[id] ? S.MOVES[id] : null; }
  var lastProj = [null, null];   // per owner: loop kind of the most recent projectile (for proj hits / clashes)
  function projKind(s, q) {
    var mv = mvOf(q.m), P = mv && mv.proj, k = P && P.kind, wk = wkind(s, q.o);
    if (k === 'bottle') return 'bottle';
    if (k === 'blade') return wk === 'hatchet' ? 'hatchet' : wk === 'cane' ? 'crescent' : 'tanto';
    return k || 'orb';
  }
  // weapon kind an attack sounds like
  function atkKind(s, p, mvId, proj, wpn) {
    if (proj) {
      var pk = lastProj[p], wk0 = wkind(s, p);
      if (pk === 'bottle') return 'bottlesmash';
      if (pk === 'hatchet') return 'hatchet';
      if (pk === 'crescent') return 'sword';
      if (pk === 'tanto') return 'twin';
      if (wpn && wk0) return wk0 === 'bottle' ? 'bottlesmash' : wk0 === 'cane' ? 'sword' : wk0;
      return 'fist';
    }
    var mv = mvOf(mvId), n = mv ? mv.n : '';
    if (n === 'brakka.BAR_BRAWL') return 'stool';
    if (!(wpn || (mv && mv.wpn))) return 'fist';
    var wk = wkind(s, p);
    if (!wk) return 'fist';
    if (wk === 'cane') return DRAWN[n] ? 'sword' : 'cane';
    return wk;
  }
  function flavorOf(kind, mvId) {
    var mv = mvOf(mvId), n = mv ? mv.n : '';
    if (/STAB|THRUST|POKE|JAB|RAM|DIVE/.test(n)) return 'stab';
    if (kind === 'sword' && /IAIDO|RIPOSTE|FIN/.test(n)) return 'draw';
    return 'slash';
  }
  function isTip(mvId) { var mv = mvOf(mvId); return !!(mv && ((mv.reach | 0) >= 120 || /LASH|CRACK|SNARE|SIGNAL/.test(mv.n))); }
  function defKind(s, p) {   // what the defender guards with
    var wk = wkind(s, p), f = s && s.p[p];
    if (!wk || wk === 'bottle') return 'fist';   // Brakka's bottle lives in his pocket
    if (wk === 'cane') { var mv = f && mvOf(f.move); return mv && DRAWN[mv.n] ? 'sword' : 'cane'; }
    return wk;
  }
  function panOf(s, p) {
    try { var S = SIM(), fx = S.FX || 256, mid = (s.p[0].x + s.p[1].x) / 2 / fx; return clamp(((s.p[p].x / fx) - mid) / 300, -0.6, 0.6); } catch (e) { return 0; }
  }
  // find the event game.js is forwarding without its payload: first unconsumed event of the given types in s.ev
  var used = {}, usedEv = null;
  function pull(types, o) {
    if (o && (o.t || o.type)) return o;
    var s = gstate(); if (!s || !s.ev) return null;
    if (usedEv !== s.ev || used._f !== s.frame) { used = { _f: s.frame }; usedEv = s.ev; }
    for (var i = 0; i < s.ev.length; i++) {
      var e = s.ev[i];
      if (types.indexOf(e.t) >= 0 && !used[i]) { used[i] = 1; return e; }
    }
    return null;
  }
  // rollback dedupe for events audio picks up itself: key = frame + type + actor + occurrence (as net.js)
  var seen = {}, seenN = 0;
  function once(key, f) {
    if (seen[key] !== undefined) return false;
    seen[key] = f; seenN++;
    if (seenN > 400) { var lim = f - 600; for (var k in seen) if (seen[k] < lim) { delete seen[k]; seenN--; } }
    return true;
  }

  /* ---------- crowd ---------- */
  // The looping crowd-noise bed was removed (user: it sounded like waves). roar()/crowd() are kept as no-ops.
  var CROWD_BED = false, roarLvl = 0;
  function roar(amount, dur) {
    if (!CROWD_BED || !ac || offline) return;
    var t = ac.currentTime, g = crowdGain.gain, base = 0.05 + tension * 0.03;
    roarLvl = Math.max(roarLvl, amount);
    g.cancelScheduledValues(t); g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(base + amount * 0.32, t + 0.25);
    g.setTargetAtTime(base, t + (dur || 1.5), 0.9);
    crowdF.frequency.cancelScheduledValues(t);
    crowdF.frequency.setValueAtTime(crowdF.frequency.value, t);
    crowdF.frequency.linearRampToValueAtTime(900 + amount * 700, t + 0.3);
    crowdF.frequency.setTargetAtTime(650, t + (dur || 1.5), 1);
  }
  A.crowd = function (on) {
    if (!CROWD_BED || !ac) return;
    crowdGain.gain.setTargetAtTime(on ? 0.05 : 0, ac.currentTime, 0.6);
  };

  function live() { return ac && !muted && (offline || ac.state === 'running'); }

  /* ---------- public: direct weapon voice (preview page, tests) ---------- */
  // A.weapon(kind, phase, o): kind fist|twin|sword|cane|staff|stool|hatchet|chain|bottle|bottlesmash,
  // phase swing|hit|block|whiff|clang|parry|draw|sheath; o: {hv, z, flavor, def, speed, tip, pan}
  A.weapon = function (kind, phase, o) {
    if (!live()) return;
    o = o || {};
    try { play(kind, phase, o); } catch (e) { if (offline) throw e; }
  };
  function play(kind, phase, o) {
    var hv = o.hv | 0;
    switch (phase) {
      case 'swing': if (!begin(0.5, 1, o.pan, 0.25)) return; swing(kind, o); break;
      case 'whiff':
        if (!begin(0.3, 0, o.pan, 0.2)) return;
        if (kind === 'fist') nz({ f: 1400, to: 400, q: 1.1, a: 0.003, d: 0.12, v: 0.03 });
        else nz({ f: kind === 'twin' || kind === 'sword' ? 3200 : 900, to: kind === 'twin' || kind === 'sword' ? 1500 : 300, q: 1.2, a: 0.01, d: 0.12, v: 0.018 });
        break;
      case 'hit':
        if (!begin(0.8, 2, o.pan, 0.3 + hv * 0.08)) return;
        if (kind === 'fist' || !hitW(kind, o.flavor || 'slash', o)) hitFist(o);
        if (o.ctr) tn({ t: 0.01, f: 900, to: 300, d: 0.08, type: 'triangle', v: 0.05 });
        break;
      case 'block': if (!begin(0.6, 2, o.pan, 0.3)) return; blockW(kind, o.def || 'fist', o); break;
      case 'clang': if (!begin(1, 2, o.pan, 0.5)) return; if ((MAT[kind] === 'metal') && (MAT[o.def] === 'metal' || !o.def)) clangSnd(1.5); else blockW(kind, o.def || 'staff', { hv: 1 }); break;
      case 'parry': if (!begin(0.8, 2, o.pan, 0.5)) return; clangSnd(0.9, 1); break;
      case 'draw': if (!begin(1.2, 2, o.pan, 0.45)) return; drawShing(o.long); break;
      case 'sheath': if (!begin(0.4, 2, o.pan, 0.35)) return; sheathClick(); break;
      case 'throw': if (!begin(0.4, 1, o.pan, 0.2)) return; swing(kind === 'bottlesmash' ? 'bottle' : kind, { speed: 1.2, hv: 1 }); break;
      case 'catch': if (!begin(0.3, 1, o.pan, 0.2)) return; thud(0, 200, 0.2, 0.06); steelRing(0.002, vary(1900), 0.015, 0.5); jingle(0, 4, 0.06, 0.02); break;
      default: return;
    }
    stat(phase + ':' + kind + (phase === 'hit' && kind !== 'fist' && o.flavor ? ':' + o.flavor : ''));
  }
  A.loopTest = function (kind, sec) {   // preview: a projectile flight loop for `sec` seconds
    if (!live()) return; var k = 'test' + Math.random(); startLoop(k, kind, 0);
    setTimeout(function () { stopLoop(k); }, (sec || 1.2) * 1000);
  };

  /* ---------- sfx (called by game.js / ui.js) ---------- */
  A.sfx = function (name, o) {
    if (!live()) return;
    o = o || {};
    try {
      var t = now(), hv = o.hv | 0, i, s = gstate(), e, k;
      switch (name) {
        case 'swing':
          e = pull(['swing'], o.t ? o : null);
          if (e && s) {
            var mv = mvOf(e.mv);
            k = atkKind(s, e.p, e.mv, 0, 0);
            var mhv = mv ? mv.hv | 0 : 0;
            var spd = mv ? clamp(((mv.reach || 100) / 100) * (1 + mhv * 0.12) * ((mv.a | 0) <= 3 ? 1.08 : 0.95), 0.7, 1.45) : 1;
            if (mv && mv.proj) return;   // throws: the flight loop takes over at release
            play(k, 'swing', { hv: mhv, speed: spd, pan: panOf(s, e.p) });
          } else play('fist', 'swing', { hv: o.heavy ? 1 : 0 });
          break;
        case 'whiff':
          e = pull(['whiff'], o.t ? o : null);
          if (e && s && s.p[e.p]) { var wf = s.p[e.p], wm = mvOf(wf.move); k = atkKind(s, e.p, wm && wm.t === 1 ? wf.move : wf.pm, 0, 0); } else k = 'fist';
          // the whiff event lands at the end of recovery: weapons already whooshed at the active frame, so only fists get the old air tail
          if (k === 'fist') play(k, 'whiff', { pan: e && s ? panOf(s, e.p) : 0 }); else stat('whiff:' + k + ':silent');
          break;
        case 'hit':
          if (s && o.f != null && !once(o.f + ':hit:' + o.p + ':' + (o.id | 0), o.f)) return;
          k = s && o.p != null ? atkKind(s, o.p, o.mv, o.proj, o.wpn) : (o.wpn ? 'twin' : 'fist');
          play(k, 'hit', { hv: hv, z: o.z, ctr: o.ctr, flavor: k === 'chain' ? 'slash' : flavorOf(k, o.mv), tip: k === 'chain' && isTip(o.mv), pan: s && o.p != null ? panOf(s, 1 - o.p) : 0 });
          if (hv >= 2 || o.ko) A.duck(0.55, 350 + hv * 120);
          roar(0.1 + hv * 0.18, 0.7 + hv * 0.4);
          break;
        case 'parry': case 'proj': case 'catch': case 'projret': case 'guardbreak':
          if (o.t && s) ownEvent(o, s);
          return;
        case 'clang': case 'clash':
        case 'block':   // game.js routes block, clang and clash here without a payload
          e = pull(['block', 'clang', 'clash'], o.t ? o : null);
          if (!e || !s) { play('fist', 'block', {}); break; }
          if (e.t === 'block') {
            k = atkKind(s, e.p, e.mv, e.proj, e.wpn);
            play(k, 'block', { def: defKind(s, 1 - e.p), hv: (mvOf(e.mv) || {}).hv | 0, pan: panOf(s, 1 - e.p) });
          } else if (e.t === 'clang') {
            var k0 = atkKind(s, 0, s.p[0].move, 0, 1), k1 = atkKind(s, 1, s.p[1].move, 0, 1);
            play(k0, 'clang', { def: k1 });
            A.duck(0.3, 250);
          } else {   // projectile clash
            var a0 = lastProj[0], a1 = lastProj[1];
            var metal = function (x) { return x === 'tanto' || x === 'hatchet' || x === 'crescent'; };
            if (a0 === 'bottle' || a1 === 'bottle') { begin(1, 2, 0, 0.4); shatter(0, 0.9); stat('clash:glass'); }
            else if (metal(a0) && metal(a1)) play('twin', 'clang', { def: 'twin' });
            else play('fist', 'block', {});
          }
          break;
        case 'step':
          if (!begin(0.06, 0, 0, 0.1)) return;
          nz({ f: 260, ft: 'lowpass', q: 0.9, a: 0.003, d: 0.04, v: 0.035 });
          break;
        case 'grab':
          if (!begin(0.2, 1, 0, 0.2)) return;
          nz({ f: 600, mid: 900, to: 400, mt: 0.08, q: 0.6, a: 0.003, d: 0.18, v: 0.07 });
          break;
        case 'slam':
          if (!begin(0.6, 2, 0, 0.4)) return;
          tn({ f: 85, to: 30, d: 0.5, v: 0.6, fx: 0.4 });
          nz({ f: 250, to: 70, q: 0.6, ft: 'lowpass', a: 0.003, d: 0.35, v: 0.35 });
          A.duck(0.45, 400); roar(0.55, 1.8);
          break;
        case 'kd':
          if (!begin(0.8, 3, 0, 0.5)) return;
          tn({ f: 75, to: 28, d: 0.7, v: 0.6, fx: 0.5 });
          nz({ f: 260, to: 60, q: 0.6, ft: 'lowpass', a: 0.003, d: 0.5, v: 0.35, fx: 0.3 });
          A.duck(0.6, 700); roar(1, 3.2);
          break;
        case 'ko':
          if (!begin(1.5, 3, 0, 0.7)) return;
          tn({ f: 60, to: 22, d: 1.4, v: 0.75, fx: 0.7 });
          tn({ f: 120, to: 40, d: 0.9, type: 'triangle', v: 0.2, fx: 0.6 });
          nz({ f: 400, to: 60, q: 0.5, a: 0.003, d: 1.2, v: 0.3, fx: 0.6 });
          A.duck(0.75, 1600); roar(1.4, 5);
          break;
        case 'bell':
          var n = o.n || 1;
          if (!begin(1.6, 3, 0, 0.6)) return;
          for (i = 0; i < n; i++) {
            var tb = i * 0.32;
            tn({ t: tb, f: 1150, d: 1.6, v: 0.13, fx: 0.6 }); tn({ t: tb, f: 2690, d: 0.9, v: 0.06, fx: 0.6 });
            tn({ t: tb, f: 3820, d: 0.5, v: 0.03, fx: 0.5 }); nz({ t: tb, d: 0.03, f: 5000, q: 1, v: 0.08 });
          }
          break;
        case 'roar': roar(o.v || 0.8, o.d || 2.5); break;
        case 'click':
          if (!begin(0.06, 3, 0, 0)) return;
          tn({ f: 660, to: 520, d: 0.05, type: 'triangle', v: 0.05 });
          break;
        case 'intro':   // low riser into the fight (the music itself lives in js/music.js)
          if (!begin(2, 1, 0, 0.4)) return;
          nz({ d: 0.8, f: 200, mid: 900, to: 300, mt: 1.2, q: 0.7, v: 0.06, a: 1.2, ea: 1 });
          break;
        default: return;
      }
      if (name !== 'swing' && name !== 'whiff' && name !== 'hit' && name !== 'block') stat(name);
    } catch (err) { if (offline) throw err; }
  };

  /* ---------- per-frame update (driven from A.tension, which game.js calls every tick) ---------- */
  var lastFrame = -1, prevMf = [-1, -1], prevMove = [-1, -1], lastUpd = 0;
  var OWN = { parry: 1, proj: 1, catch: 1, projret: 1, guardbreak: 1 };
  function frameUpdate(s) {
    if (!s || !s.p || !ac || offline) return;
    lastUpd = Date.now();
    if (s.frame === lastFrame) return;
    lastFrame = s.frame;
    var S = SIM(); if (!S) return;
    // arena reverb
    var AR = MMA.arenas, aid = AR && AR[s.arena] ? AR[s.arena].id : 'pub';
    if (aid !== arenaId || curArena !== aid) setArena(aid);
    if (!live()) { stopLoops(); return; }
    // projectile loops
    var alive = {};
    for (var i = 0; i < (s.pj || []).length; i++) {
      var q = s.pj[i], key = q.o + ':' + q.m;
      if (q.life <= 0) continue;
      alive[key] = 1;
      var pk = projKind(s, q); lastProj[q.o] = pk;
      var L = loops[key] || startLoop(key, pk, 0);
      if (L && L.p) {
        var fx = S.FX || 256, mid = (s.p[0].x + s.p[1].x) / 2;
        L.p.pan.setTargetAtTime(clamp((q.x - mid) / fx / 320, -0.8, 0.8), ac.currentTime, 0.03);
      }
    }
    for (var lk in loops) if (!alive[lk] && lk.indexOf('test') !== 0) stopLoop(lk);
    // events game.js does not forward
    for (i = 0; i < s.ev.length; i++) if (OWN[s.ev[i].t]) ownEvent(s.ev[i], s);
    // Ren: blade-draw shing and the resheathe click, from the moves' drawn windows
    for (var p = 0; p < 2; p++) {
      var f = s.p[p], mvp = S.MOVES[f.move], w = mvp && DRAWN[mvp.n], mf = f.mq >> 2;
      if (w) {
        var pm = prevMove[p] === f.move ? prevMf[p] : -1, start = s.frame - mf;
        if (pm < w[0] && mf >= w[0] && once('draw:' + p + ':' + start, s.frame)) play('sword', 'draw', { pan: panOf(s, p), long: /IAIDO|FIN/.test(mvp.n) });
        if (pm < w[1] && mf >= w[1] && once('sheath:' + p + ':' + start, s.frame)) play('sword', 'sheath', { pan: panOf(s, p) });
      }
      prevMove[p] = f.move; prevMf[p] = mf;
    }
  }
  function ownEvent(e, s) {
    if (!once(e.f + ':' + e.t + ':' + (e.by != null ? e.by : e.p) + ':' + e.id, e.f)) return;
    var pan = e.p >= 0 ? panOf(s, e.p) : 0;
    if (e.t === 'parry') { play('sword', 'parry', { pan: pan }); A.duck(0.3, 250); }
    else if (e.t === 'proj') {
      var mv = mvOf(e.mv), P = mv && mv.proj, wk = wkind(s, e.p);
      var tk = P && P.kind === 'bottle' ? 'bottle' : P && P.kind === 'blade' ? (wk === 'cane' ? 'sword' : wk || 'twin') : null;
      if (tk) play(tk, 'throw', { pan: pan });
    }
    else if (e.t === 'catch') play('hatchet', 'catch', { pan: pan });
    else if (e.t === 'projret') { if (begin(0.3, 1, pan, 0.2)) { jingle(0, 6, 0.12, 0.03); stat('projret'); } }
    else if (e.t === 'guardbreak') { if (begin(0.5, 2, pan, 0.4)) { tn({ f: 90, to: 40, d: 0.3, v: 0.4 }); nz({ f: 1500, q: 0.8, a: 0.001, d: 0.06, v: 0.25 }); stat('guardbreak'); A.duck(0.4, 300); } }
  }
  function watchdog() {   // paused / left the fight: no stale flight loops
    if (Object.keys(loops).some(function (k) { return k.indexOf('test') !== 0; }) && Date.now() - lastUpd > 150) {
      for (var k in loops) if (k.indexOf('test') !== 0) stopLoop(k);
    }
  }

  /* ---------- music hand-off (js/music.js) ---------- */
  function mus(names, arg) {
    var Mu = MMA.music; if (!Mu) return;
    for (var i = 0; i < names.length; i++) if (typeof Mu[names[i]] === 'function') { try { Mu[names[i]](arg); } catch (e) {} return; }
  }
  A.music = function (on) { mus(['setOn', 'on', 'play'], !!on); };
  A.tension = function (v) {
    tension = clamp(v, 0, 1);
    mus(['setTension', 'tension'], tension);
    try { frameUpdate(gstate()); } catch (e) {}
  };
  A.frame = function (s) { try { frameUpdate(s || gstate()); } catch (e) {} };

  /* ---------- offline render (tests): A.render([[fn, atSec], ...], durSec, arena) -> Promise<AudioBuffer> ---------- */
  A.render = function (list, dur, arena, sr) {
    var saved = { ac: ac, master: master, comp: comp, limiter: limiter, sfxBus: sfxBus, musicBus: musicBus, duckG: duckG, noiseBuf: noiseBuf, verb: verb, verbIn: verbIn, verbOut: verbOut, curArena: curArena, arenaId: arenaId };
    sr = sr || 48000;
    var oc = new OfflineAudioContext(2, Math.ceil(sr * dur), sr);
    offline = true;
    try {
      build(oc); setArena(arena || 'pub');
      list.forEach(function (it) { T0 = it[1] || 0; it[0](); });
    } finally {
      T0 = null; offline = false;
      ac = saved.ac; master = saved.master; comp = saved.comp; limiter = saved.limiter; sfxBus = saved.sfxBus; musicBus = saved.musicBus; duckG = saved.duckG;
      noiseBuf = saved.noiseBuf; verb = saved.verb; verbIn = saved.verbIn; verbOut = saved.verbOut; curArena = saved.curArena; arenaId = saved.arenaId;
    }
    return oc.startRendering();
  };
  // inside A.render callbacks: play a weapon voice / sfx / loop on the offline graph
  A._off = { nz: function (o) { begin(1, 3, 0, 0); nz(o); }, tn: function (o) { begin(1, 3, 0, 0); tn(o); }, weapon: function (k, ph, o) { play(k, ph, o || {}); }, sfx: function (n, o) { A.sfx(n, o); }, loop: function (kind, sec) {
    var key = 'off' + Math.random(), L = startLoop(key, kind, 0); if (!L) return;
    var t = now() + sec; L.g.gain.setTargetAtTime(0.0001, t, 0.035); L.nodes.forEach(function (n) { n.stop(t + 0.3); }); delete loops[key];
  } };
})();

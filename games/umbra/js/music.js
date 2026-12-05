/* Umbra: procedural score (Web Audio). One theme per arena (mountain: peak, monastery; street: alley, crossing;
   pub: pub, cellar) + a menu theme + an Eclipse drone, each with intro / A / B / breakdown sections and three
   intensity layers (1 calm, 2 full groove, 3 final round / low HP) crossfaded on bar boundaries. Stingers for
   round / fight / KO / round win / match win / defeat / Eclipse / stamp / Mercy Bow / select lock-in.
   Look-ahead scheduler (setInterval 25 ms, ~120 ms ahead), sample-accurate, voice-capped, no ScriptProcessor.
   Self-driving (auto mode) from MMA.game state; optional MMA.music.event(type) hooks from the engine.
   Output goes into MMA.audio.musicBus on MMA.audio.ctx (polled lazily; nothing is created until they exist).
   API: play(id|'menu'), stop(fadeMs), setIntensity(0..2), stinger(name), duck(amount, ms), volume, auto,
        event(type, e), attach(ctx, dest) [tests], render(opts) -> Promise<AudioBuffer> [offline tests]. */
(function () {
  'use strict';
  var MMA = window.MMA = window.MMA || {};

  /* ================= music theory ================= */
  var MODES = {
    aeolian: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10], phrygian: [0, 1, 3, 5, 7, 8, 10],
    harm: [0, 2, 3, 5, 7, 8, 11]
  };
  function mtof(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  // "deg/len deg/len _/len" in 16ths; degrees index the theme's mode (7 = octave), '_' = rest
  function phrase(str) {
    var ev = {}, pos = 0;
    str.replace(/\|/g, ' ').split(/\s+/).forEach(function (tk) {
      if (!tk) return;
      var p = tk.split('/'), len = +p[1] || 4;
      if (p[0] !== '_') ev[pos] = { d: +p[0], len: len };
      pos += len;
    });
    return ev;
  }

  /* ================= themes ================= */
  // sections: [kind, bars, chord degrees (cycled), phrases per 4-bar block]
  function T(o) {
    o.mode = MODES[o.mode];
    var bars = [], loop = 0;
    o.form.forEach(function (sec) {
      if (sec[0] !== 'intro' && !loop && bars.length) loop = bars.length;
      for (var i = 0; i < sec[1]; i++) {
        var ph = sec[3] ? sec[3][Math.floor(i / 4) % sec[3].length] : null;
        bars.push({ sec: sec[0], bib: i, len: sec[1], deg: sec[2][i % sec[2].length], ph: ph ? o.ph[ph] : null, blk: i % 4 });
      }
    });
    o.bars = bars; o.loop = loop;
    return o;
  }
  var THEMES = {
    // Kaldera Peak: heroic, wind-swept. D dorian, shakuhachi-like flute lead, koto ostinato, taiko groove.
    peak: T({ style: 'mountain', flavor: 'peak', key: 50, mode: 'dorian', bpm: 112, swing: 0, lead: 'flute', lead3: 'bell', pluck: 'koto', trim: 0.7,
      ph: {
        a1: phrase('4/6 3/2 4/4 7/4 | 6/8 4/4 3/4 | 2/6 3/2 4/4 2/4 | 0/16'),
        a2: phrase('4/6 3/2 4/4 7/4 | 8/8 7/4 6/4 | 7/6 6/2 4/4 3/4 | 4/12 _/4'),
        b1: phrase('_/4 9/4 8/4 7/4 | 6/12 4/4 | _/4 7/4 6/4 4/4 | 3/8 2/8'),
        b2: phrase('_/4 9/4 8/4 7/4 | 9/8 11/8 | 10/6 9/2 7/8 | 7/16')
      },
      form: [['intro', 4, [0, 0, 6, 6]], ['A', 8, [0, 6, 3, 4], ['a1', 'a2']], ['B', 8, [2, 3, 6, 0], ['b1', 'b2']],
        ['brk', 4, [0, 0, 6, 6]], ['A', 8, [0, 6, 3, 4], ['a1', 'a2']], ['B', 8, [2, 3, 6, 0], ['b1', 'b2']]] }),
    // Temple of the Hollow Bell: austere, ritual. E phrygian, koto lead over temple bells, slower taiko.
    monastery: T({ style: 'mountain', flavor: 'temple', key: 52, mode: 'phrygian', bpm: 100, swing: 0, lead: 'koto', lead3: 'flute', pluck: 'koto', trim: 0.86,
      ph: {
        a1: phrase('0/4 1/4 3/8 | 4/6 5/2 4/8 | 3/4 1/4 0/4 1/4 | 0/16'),
        a2: phrase('7/4 8/4 7/4 5/4 | 4/12 _/4 | 5/4 4/4 3/4 1/4 | 3/8 1/4 0/4'),
        b1: phrase('4/8 5/8 | 7/6 8/2 7/8 | 5/4 4/4 3/8 | 4/16'),
        b2: phrase('8/8 7/4 5/4 | 4/8 3/8 | 1/4 3/4 4/4 5/4 | 4/16')
      },
      form: [['intro', 4, [0, 1, 0, 1]], ['A', 8, [0, 1, 0, 6], ['a1', 'a2']], ['B', 8, [5, 6, 1, 0], ['b1', 'b2']],
        ['brk', 4, [0, 1]], ['A', 8, [0, 1, 0, 6], ['a1', 'a2']], ['B', 8, [5, 6, 1, 0], ['b1', 'b2']]] }),
    // Gutterlight Alley: lo-fi trip-hop. A aeolian 7ths, Rhodes-like FM keys, vinyl crackle, swung boom-bap.
    alley: T({ style: 'street', flavor: 'lofi', key: 57, mode: 'aeolian', bpm: 100, swing: 0.16, lead: 'rhodesLead', lead3: 'square', trim: 0.93,
      ph: {
        a1: phrase('_/2 4/2 6/4 4/2 2/6 | 1/4 2/4 _/8 | _/2 4/2 6/4 7/2 6/2 4/4 | 2/16'),
        a2: phrase('_/2 4/2 6/4 4/2 2/6 | 1/4 2/4 4/8 | 3/4 2/4 1/4 0/4 | -1/8 0/8'),
        b1: phrase('9/6 8/2 7/8 | 6/4 7/4 4/8 | 8/6 7/2 6/4 4/4 | 2/12 _/4'),
        b2: phrase('9/6 8/2 7/8 | 6/4 7/4 9/8 | 11/4 9/4 8/4 7/4 | 7/16')
      },
      form: [['intro', 4, [0, 3, 0, 3]], ['A', 8, [0, 3, 6, 2], ['a1', 'a2']], ['B', 8, [5, 2, 3, 4], ['b1', 'b2']],
        ['brk', 4, [5, 5, 0, 0]], ['A', 8, [0, 3, 6, 2], ['a1', 'a2']], ['B', 8, [5, 2, 3, 4], ['b1', 'b2']]] }),
    // Meridian Crossing: neon synthwave. F# aeolian, saw lead, pluck arps through delay, gated snare.
    crossing: T({ style: 'street', flavor: 'wave', key: 54, mode: 'aeolian', bpm: 124, swing: 0, lead: 'saw', lead3: 'saw', trim: 0.78,
      ph: {
        a1: phrase('7/4 6/2 7/2 4/8 | 2/2 4/2 6/4 4/8 | 5/4 4/2 5/2 7/4 9/4 | 6/16'),
        a2: phrase('7/4 6/2 7/2 4/8 | 2/2 4/2 6/4 9/8 | 8/4 7/4 6/4 4/4 | 7/16'),
        b1: phrase('3/4 4/4 5/4 7/4 | 9/8 7/8 | 5/4 7/4 8/4 9/4 | 8/8 6/8'),
        b2: phrase('10/4 9/4 7/4 5/4 | 7/8 4/8 | 5/4 6/4 7/4 8/4 | 7/16')
      },
      form: [['intro', 4, [0, 5, 0, 5]], ['A', 8, [0, 5, 2, 6], ['a1', 'a2']], ['B', 8, [3, 0, 5, 6], ['b1', 'b2']],
        ['brk', 4, [5, 6, 0, 0]], ['A', 8, [0, 5, 2, 6], ['a1', 'a2']], ['B', 8, [3, 0, 5, 6], ['b1', 'b2']]] }),
    // The Crooked Pint: gypsy swing. G harmonic minor, la pompe guitar, walking upright bass, plucked guitar lead.
    pub: T({ style: 'pub', flavor: 'gypsy', key: 55, mode: 'harm', bpm: 132, swing: 0.33, lead: 'guitar', lead3: 'clarinet', trim: 1.55,
      ph: {
        a1: phrase('4/2 6/2 7/2 9/2 11/4 9/4 | 7/2 4/2 2/2 4/2 7/8 | 3/2 5/2 7/2 10/2 8/4 7/4 | 6/4 4/4 1/8'),
        a2: phrase('4/2 6/2 7/2 9/2 11/4 9/4 | 7/2 4/2 2/2 4/2 7/8 | 5/2 4/2 2/2 4/2 6/4 8/4 | 7/12 _/4'),
        b1: phrase('10/4 9/2 7/2 10/8 | 9/2 7/2 5/2 3/2 2/8 | 0/2 2/2 4/2 7/2 6/4 4/4 | 2/16'),
        b2: phrase('10/4 9/2 7/2 10/8 | 12/4 11/4 10/4 9/4 | 8/2 7/2 6/2 4/2 8/4 6/4 | 7/16')
      },
      form: [['intro', 4, [0, 0, 4, 4]], ['A', 8, [0, 0, 3, 4, 0, 5, 4, 0], ['a1', 'a2']], ['B', 8, [3, 3, 0, 0, 5, 4, 0, 4], ['b1', 'b2']],
        ['brk', 4, [3, 4]], ['A', 8, [0, 0, 3, 4, 0, 5, 4, 0], ['a1', 'a2']], ['B', 8, [3, 3, 0, 0, 5, 4, 0, 4], ['b1', 'b2']]] }),
    // The Undercroft: smoky dark blues shuffle. D harmonic minor, bowed violin lead, brushes, upright bass.
    cellar: T({ style: 'pub', flavor: 'blues', key: 50, mode: 'harm', bpm: 108, swing: 0.33, lead: 'violin', lead3: 'clarinet', trim: 1.4,
      ph: {
        a1: phrase('4/6 5/2 4/4 2/4 | 1/8 0/4 _/4 | 3/6 4/2 5/4 3/4 | 4/16'),
        a2: phrase('4/6 5/2 4/4 2/4 | 1/8 0/4 2/4 | 4/4 7/4 6/4 4/4 | 6/8 _/8'),
        b1: phrase('9/8 8/4 7/4 | 5/6 4/2 2/8 | 8/8 7/4 6/4 | 4/16'),
        b2: phrase('9/8 8/4 10/4 | 9/6 7/2 5/8 | 4/4 6/4 8/4 6/4 | 7/16')
      },
      form: [['intro', 4, [0, 0, 4, 4]], ['A', 8, [0, 3, 0, 4], ['a1', 'a2']], ['B', 8, [5, 4, 0, 0], ['b1', 'b2']],
        ['brk', 4, [0, 3]], ['A', 8, [0, 3, 0, 4], ['a1', 'a2']], ['B', 8, [5, 4, 0, 0], ['b1', 'b2']]] }),
    // menu / select: moody, inviting. E aeolian, FM bell motif, warm pad, soft lo-fi beat.
    menu: T({ style: 'menu', flavor: 'menu', key: 52, mode: 'aeolian', bpm: 88, swing: 0.12, lead: 'bell', lead3: 'rhodesLead', trim: 1.1,
      ph: {
        a1: phrase('7/4 _/2 4/2 6/4 4/4 | 2/8 _/8 | 7/4 _/2 4/2 6/4 8/4 | 7/16'),
        b1: phrase('9/4 _/2 8/2 7/8 | 4/8 _/8 | 6/4 _/2 7/2 9/4 8/4 | 7/16')
      },
      form: [['intro', 2, [0, 5]], ['A', 8, [0, 5, 2, 6], ['a1', 'a1']], ['B', 8, [3, 5, 0, 6], ['b1', 'b1']], ['brk', 4, [5, 6, 0, 0]]] }),
    // Eclipse window / cinematic: low drone + heartbeat (key inherited from the fight theme)
    eclipse: T({ style: 'drone', flavor: 'drone', key: 0, mode: 'phrygian', bpm: 72, swing: 0, trim: 1,
      ph: {}, form: [['A', 4, [0, 0, 1, 0]]] })
  };
  var ORDER = ['peak', 'monastery', 'alley', 'crossing', 'pub', 'cellar', 'menu'];

  /* ================= engine ================= */
  function Engine(ctx, out, clock) {
    var E = this;
    E.ctx = ctx; E.clock = clock || function () { return ctx.currentTime; };
    E.sr = ctx.sampleRate; E.cache = {}; E.vEnd = []; E.cap = 32;
    function G(v, to) { var g = ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; }
    E.G = G;
    // master: mix -> pause lowpass -> duck -> volume -> limiter -> out
    E.outG = G(1); E.outG.connect(out);
    E.lim = ctx.createDynamicsCompressor();
    E.lim.threshold.value = -9; E.lim.knee.value = 4; E.lim.ratio.value = 12; E.lim.attack.value = 0.002; E.lim.release.value = 0.18;
    E.lim.connect(E.outG);
    E.vol = G(1, E.lim);
    E.duckG = G(1, E.vol);
    E.lp = ctx.createBiquadFilter(); E.lp.type = 'lowpass'; E.lp.frequency.value = 20000; E.lp.Q.value = 0.5; E.lp.connect(E.duckG);
    E.mix = G(0.5, E.lp);
    // reverb (procedural impulse, damped)
    E.verb = ctx.createConvolver(); E.verb.normalize = true; E.verb.buffer = E.impulse(2.0);
    E.verbOut = G(0.55, E.mix); E.verb.connect(E.verbOut);
    E.verbIn = G(1, E.verb);
    // stereo ping-pong delay (tempo synced)
    E.dIn = G(1); var hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 280; E.dIn.connect(hp);
    E.dL = ctx.createDelay(2); E.dR = ctx.createDelay(2);
    var fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 3200;
    E.fb = G(0.38); var mg = ctx.createChannelMerger(2);
    hp.connect(E.dL); E.dL.connect(fl); fl.connect(E.fb); E.fb.connect(E.dR); E.dR.connect(E.dL);
    E.dL.connect(mg, 0, 0); E.dR.connect(mg, 0, 1);
    E.dOut = G(0.5, E.mix); mg.connect(E.dOut);
    var dv = G(0.12, E.verbIn); E.dOut.connect(dv);
    // theme fades (dry / reverb send / delay send) - the reverb itself sits after them so tails ring out
    E.fDry = G(1, E.mix); E.fRev = G(1, E.verbIn); E.fDly = G(1, E.dIn);
    E.L = [0, 1, 2].map(function (k) { return E.layer(G(k ? 0 : 1, E.fDry), G(k ? 0 : 1, E.fRev), G(k ? 0 : 1, E.fDly)); });
    E.L[0].sc = G(1, E.L[0].dry);
    // stingers bypass the theme fades
    E.S = E.layer(G(1, E.mix), G(1, E.verbIn), G(1, E.dIn));
    E.noise = E.noiseBuf(1.5, 0); E.hatN = E.noiseBuf(0.6, 2); E.crackle = E.crackleBuf();
    E.theme = null; E.playing = false; E.step = 0; E.nextT = 0; E.inten = 0; E.want = 0;
    E.lv = [1, 0, 0]; E.act = [1, 0, 0]; E.cueSec = null; E.keyRoot = 52; E.keyMode = MODES.aeolian;
  }
  var P = Engine.prototype;

  P.layer = function (dry, rev, dly) {
    var G = this.G;
    return { dry: dry, rv: rev, dl: dly, r: [null, G(0.1, rev), G(0.25, rev), G(0.55, rev)], d: [null, G(0.2, dly), G(0.4, dly)] };
  };
  P.impulse = function (dur) {
    var ctx = this.ctx, sr = ctx.sampleRate, len = Math.floor(sr * dur), b = ctx.createBuffer(2, len, sr), pre = Math.floor(sr * 0.012);
    for (var c = 0; c < 2; c++) {
      var d = b.getChannelData(c), lp = 0, seed = c ? 7 : 3;
      for (var i = pre; i < len; i++) {
        var x = i / len, a = 0.25 + 0.7 * x;        // damping grows with time (darker tail)
        seed = (seed * 16807) % 2147483647; var n = seed / 1073741823.5 - 1;
        lp += (n - lp) * (1 - a);
        d[i] = lp * Math.pow(1 - x, 2.4) * (1 + x);
      }
    }
    return b;
  };
  P.noiseBuf = function (dur, hp) {
    var sr = this.sr, len = Math.floor(sr * dur), b = this.ctx.createBuffer(1, len, sr), d = b.getChannelData(0), p1 = 0, p2 = 0;
    for (var i = 0; i < len; i++) {
      var n = Math.random() * 2 - 1;
      if (hp === 2) { var h = n - p1; p1 = n; var h2 = h - p2; p2 = h; d[i] = h2 * 0.5; } else d[i] = n;
    }
    return b;
  };
  P.crackleBuf = function () {
    var sr = 22050, len = sr * 2, b = this.ctx.createBuffer(2, len, sr);
    for (var c = 0; c < 2; c++) {
      var d = b.getChannelData(c), lp = 0;
      for (var i = 0; i < len; i++) {
        var v = 0;   // clicks/pops only: no sustained hiss (it read as surf)
        if (Math.random() < 0.0009) v += (Math.random() - 0.5) * 1.6;
        if (Math.random() < 0.00015) v += (Math.random() - 0.5) * 3;
        d[i] = v;
      }
    }
    return b;
  };
  // Karplus-Strong string buffer, cached per (note, type). Rendered at a low rate, pitch corrected by playbackRate.
  var KS = {
    koto: { sr: 32000, t60: 2.4, dur: 2.2, bright: 0.72, pick: 0.11 },
    guitar: { sr: 32000, t60: 1.5, dur: 1.5, bright: 0.6, pick: 0.18 },
    bass: { sr: 22050, t60: 1.8, dur: 1.4, bright: 0.25, pick: 0.3 },
    harp: { sr: 32000, t60: 3, dur: 2.6, bright: 0.5, pick: 0.25 }
  };
  P.ks = function (m, type) {
    var key = type + m, c = this.cache[key];
    if (c) return c;
    var K = KS[type], sr = K.sr, f = mtof(m), N = Math.max(4, Math.round(sr / f - 0.5));
    var len = Math.floor(sr * K.dur), b = this.ctx.createBuffer(1, len, sr), d = b.getChannelData(0);
    var g = Math.pow(0.001, 1 / (f * K.t60)), lp = 0, pk = Math.max(1, Math.round(N * K.pick)), i, peak = 0;
    var ex = new Float32Array(N);
    for (i = 0; i < N; i++) { lp += ((Math.random() * 2 - 1) - lp) * K.bright; ex[i] = lp; }
    for (i = 0; i < N; i++) d[i] = ex[i] - (i >= pk ? ex[i - pk] : 0) * 0.9;   // pluck position comb
    for (i = N; i < len; i++) d[i] = g * 0.5 * (d[i - N] + d[i - N - 1 < 0 ? 0 : i - N - 1]);
    for (i = 0; i < len; i++) { var a = d[i] < 0 ? -d[i] : d[i]; if (a > peak) peak = a; }
    var fade = Math.floor(sr * 0.05);
    for (i = 0; i < len; i++) { d[i] /= peak || 1; if (i > len - fade) d[i] *= (len - i) / fade; }
    c = this.cache[key] = { b: b, rate: f / (sr / (N + 0.5)) };
    return c;
  };

  /* ---------- voice bookkeeping ---------- */
  P.room = function (t, end, prio) {
    var v = this.vEnd, now = this.clock(), i;
    for (i = v.length - 1; i >= 0; i--) if (v[i] < now) v.splice(i, 1);
    if (v.length >= this.cap && (prio || 0) < 2 || v.length >= this.cap - 8 && !prio) return false;   // hats/shakers go first
    v.push(end);
    return true;
  };
  P.send = function (node, dest, pan, rv, dl) {
    var n = node;
    if (pan && this.ctx.createStereoPanner) { var p = this.ctx.createStereoPanner(); p.pan.value = pan; node.connect(p); n = p; }
    n.connect(dest.dry);
    if (rv) n.connect(dest.r[rv]);
    if (dl) n.connect(dest.d[dl]);
  };
  P.env = function (param, t, a, v, hold, rel) {   // attack, hold to t+hold, release
    param.setValueAtTime(0.0001, t);
    param.linearRampToValueAtTime(v, t + a);
    if (hold > a) param.setValueAtTime(v, t + hold);
    param.exponentialRampToValueAtTime(0.0001, t + Math.max(hold, a) + rel);
  };
  P.osc = function (type, f, t, end, det) {
    var o = this.ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); if (det) o.detune.value = det;
    o.start(t); o.stop(end); return o;
  };
  P.src = function (buf, t, end, off) {
    var s = this.ctx.createBufferSource(); s.buffer = buf; s.loop = true;
    s.start(t, off == null ? Math.random() * (buf.duration - 0.3) : off); s.stop(end); return s;
  };
  P.filt = function (type, f, q) {
    var b = this.ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; if (q != null) b.Q.value = q;
    // k-rate: coefficients update per 128-frame block instead of per sample when the cutoff is automated (big CPU win)
    try { b.frequency.automationRate = 'k-rate'; b.Q.automationRate = 'k-rate'; b.gain.automationRate = 'k-rate'; } catch (e) {}
    return b;
  };

  /* ---------- drums ---------- */
  P.kick = function (t, v, dest, o) {
    o = o || {}; var d = o.d || 0.42;
    if (!this.room(t, t + d, 2)) return;
    var ctx = this.ctx, os = this.osc('sine', o.f0 || 155, t, t + d + 0.02), g = ctx.createGain();
    os.frequency.exponentialRampToValueAtTime(o.f1 || 46, t + (o.sw || 0.075));
    this.env(g.gain, t, 0.002, v, 0.02, d);
    os.connect(g);
    var s = this.src(this.hatN, t, t + 0.03), cg = ctx.createGain(), cf = this.filt('bandpass', 3200, 0.8);
    this.env(cg.gain, t, 0.0008, v * 0.55, 0, 0.014); s.connect(cf); cf.connect(cg); cg.connect(dest.dry);
    this.send(g, dest, 0, o.rv || 0, 0);
    if (o.sc !== false) this.pump(t);
  };
  P.pump = function (t) {   // sidechain-style duck of the pads on every kick
    var g = this.L[0].sc.gain;
    g.setTargetAtTime(0.4, t, 0.004); g.setTargetAtTime(1, t + 0.05, 0.09);
  };
  P.snare = function (t, v, dest, o) {
    o = o || {}; var d = o.d || 0.2;
    if (!this.room(t, t + d, 1)) return;
    var ctx = this.ctx, os = this.osc('triangle', o.f || 190, t, t + 0.15), g = ctx.createGain(), n = this.src(this.noise, t, t + d + 0.02);
    os.frequency.exponentialRampToValueAtTime((o.f || 190) * 0.82, t + 0.06);
    var tg = ctx.createGain(); this.env(tg.gain, t, 0.001, v * 0.7, 0, 0.1); os.connect(tg); tg.connect(g);
    var f = this.filt('highpass', o.hp || 1300, 0.7), ng = ctx.createGain(); this.env(ng.gain, t, 0.001, v, 0, d);
    n.connect(f); f.connect(ng); ng.connect(g);
    g.gain.value = 1;
    this.send(g, dest, o.pan || 0, o.rv == null ? 2 : o.rv, o.dl || 0);
  };
  P.clap = function (t, v, dest, o) {
    o = o || {};
    if (!this.room(t, t + 0.25, 0)) return;
    var n = this.src(this.noise, t, t + 0.3), f = this.filt('bandpass', 1250, 1.1), g = this.ctx.createGain(), gg = g.gain;
    gg.setValueAtTime(0.0001, t);
    for (var i = 0; i < 3; i++) { gg.linearRampToValueAtTime(v, t + i * 0.011 + 0.001); gg.exponentialRampToValueAtTime(v * 0.25, t + i * 0.011 + 0.009); }
    gg.linearRampToValueAtTime(v * 0.8, t + 0.035); gg.exponentialRampToValueAtTime(0.0001, t + 0.24);
    n.connect(f); f.connect(g);
    this.send(g, dest, o.pan || 0, 2, 0);
  };
  P.hat = function (t, v, dest, open, pan) {
    var d = open ? 0.24 : 0.045;
    if (!this.room(t, t + d, 0)) return;
    var n = this.src(this.hatN, t, t + d + 0.02), g = this.ctx.createGain(), f = this.filt('highpass', open ? 6500 : 7800, 0.6);
    this.env(g.gain, t, 0.001, v * 2.6, 0, d);
    n.connect(f); f.connect(g);
    this.send(g, dest, pan || 0, open ? 1 : 0, 0);
  };
  P.shaker = function (t, v, dest, pan) {
    if (!this.room(t, t + 0.08, 0)) return;
    var n = this.src(this.hatN, t, t + 0.1), g = this.ctx.createGain(), f = this.filt('bandpass', 5200, 1.2);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v * 2.2, t + 0.018); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.075);
    n.connect(f); f.connect(g);
    this.send(g, dest, pan || 0, 0, 0);
  };
  P.taiko = function (t, v, dest, o) {   // low membrane: pitch-dropped sine + inharmonic overtone + skin noise
    o = o || {}; var f = o.f || 72, d = o.d || 1.0;
    if (!this.room(t, t + d, 2)) return;
    var ctx = this.ctx, g = ctx.createGain(), a = this.osc('sine', f * 1.7, t, t + d + 0.05), b = this.osc('sine', f * 1.59 * 1.4, t, t + d * 0.4);
    a.frequency.exponentialRampToValueAtTime(f, t + 0.045);
    b.frequency.exponentialRampToValueAtTime(f * 1.59, t + 0.045);
    var ga = ctx.createGain(), gb = ctx.createGain();
    this.env(ga.gain, t, 0.003, v, 0.03, d); this.env(gb.gain, t, 0.002, v * 0.35, 0, d * 0.3);
    a.connect(ga); b.connect(gb); ga.connect(g); gb.connect(g);
    var n = this.src(this.noise, t, t + 0.12), nf = this.filt('lowpass', o.skin || 900, 0.7), ng = ctx.createGain();
    this.env(ng.gain, t, 0.001, v * 0.6, 0, 0.07); n.connect(nf); nf.connect(ng); ng.connect(g);
    g.gain.value = 1;
    this.send(g, dest, o.pan || 0, o.rv == null ? 2 : o.rv, 0);
  };
  P.shime = function (t, v, dest, pan) {   // small high drum / rim
    if (!this.room(t, t + 0.15, 0)) return;
    var ctx = this.ctx, os = this.osc('triangle', 420, t, t + 0.14), g = ctx.createGain();
    os.frequency.exponentialRampToValueAtTime(330, t + 0.03);
    this.env(g.gain, t, 0.001, v, 0, 0.11); os.connect(g);
    var n = this.src(this.noise, t, t + 0.05), f = this.filt('bandpass', 2400, 1.5), ng = ctx.createGain();
    this.env(ng.gain, t, 0.0005, v * 0.8, 0, 0.03); n.connect(f); f.connect(ng); ng.connect(g);
    this.send(g, dest, pan || 0, 1, 0);
  };
  P.brush = function (t, v, dest, d, pan) {   // brushed snare swish / tap (kept short)
    d = Math.min(d, 0.22);
    if (!this.room(t, t + d, 0)) return;
    var n = this.src(this.noise, t, t + d + 0.05), f = this.filt('bandpass', 2600, 0.9), g = this.ctx.createGain();
    f.frequency.setValueAtTime(2000, t); f.frequency.linearRampToValueAtTime(4200, t + d);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + Math.min(0.04, d * 0.3)); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    n.connect(f); f.connect(g);
    this.send(g, dest, pan || 0, 1, 0);
  };
  P.ride = function (t, v, dest, pan) {   // metallic: inharmonic squares through a band + highpass
    if (!this.room(t, t + 0.7, 0)) return;
    var ctx = this.ctx, g = ctx.createGain(), bp = this.filt('bandpass', 7200, 0.9), hp = this.filt('highpass', 4800, 0.5);
    [512, 1103].forEach(function (f) { var o = this.osc('square', f, t, t + 0.7); o.connect(bp); }, this);
    this.env(g.gain, t, 0.001, v, 0, 0.65);
    bp.connect(hp); hp.connect(g);
    this.send(g, dest, pan || 0.25, 1, 0);
  };
  P.crash = function (t, v, dest, d) {
    d = d || 1.8;
    if (!this.room(t, t + d, 2)) return;
    var ctx = this.ctx, g = ctx.createGain(), hp = this.filt('highpass', 5200, 0.6);
    [205.3, 369.6, 540].forEach(function (f) { var o = this.osc('square', f * 1.7, t, t + d * 0.6); o.connect(hp); }, this);
    var n = this.src(this.noise, t, t + d), nf = this.filt('highpass', 3500, 0.5); n.connect(nf); nf.connect(hp);
    this.env(g.gain, t, 0.002, v, 0.02, d);
    hp.connect(g);
    this.send(g, dest, 0, 2, 0);
  };
  P.riser = function (t, d, v, dest) {
    if (d > 1) { t += d - 1; d = 1; }   // short: no long filtered-noise sweeps (no "waves")
    v *= 0.7;
    if (!this.room(t, t + d, 1)) return;
    var ctx = this.ctx, n = this.src(this.noise, t, t + d), f = this.filt('bandpass', 400, 2.2), g = ctx.createGain();
    f.frequency.setValueAtTime(350, t); f.frequency.exponentialRampToValueAtTime(7000, t + d);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v * 0.4, t + d * 0.97); g.gain.linearRampToValueAtTime(0.0001, t + d);
    n.connect(f); f.connect(g);
    var o = this.osc('sawtooth', 110, t, t + d), of = this.filt('lowpass', 1200, 3), og = ctx.createGain();
    o.frequency.exponentialRampToValueAtTime(440, t + d);
    of.frequency.setValueAtTime(300, t); of.frequency.exponentialRampToValueAtTime(5000, t + d);
    og.gain.setValueAtTime(0.0001, t); og.gain.exponentialRampToValueAtTime(v * 0.6, t + d * 0.97); og.gain.linearRampToValueAtTime(0.0001, t + d);
    o.connect(of); of.connect(og); og.connect(g);
    this.send(g, dest, 0, 2, 1);
  };
  P.swell = function (t, d, v, dest) {   // short reverse-cymbal swell ending at t+d (max 1 s)
    if (d > 1) { t += d - 1; d = 1; }
    if (!this.room(t, t + d, 2)) return;
    var n = this.src(this.hatN, t, t + d), f = this.filt('highpass', 2500, 0.5), g = this.ctx.createGain();
    f.frequency.setValueAtTime(1500, t); f.frequency.exponentialRampToValueAtTime(6000, t + d);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + d * 0.98); g.gain.linearRampToValueAtTime(0.0001, t + d);
    n.connect(f); f.connect(g);
    this.send(g, dest, 0, 3, 0);
  };
  P.heart = function (t, v, dest) {
    this.kick(t, v, dest, { f0: 70, f1: 38, d: 0.22, sw: 0.05, sc: false });
    this.kick(t + 0.24, v * 0.7, dest, { f0: 62, f1: 36, d: 0.26, sw: 0.05, sc: false });
  };

  /* ---------- tonal voices ---------- */
  P.sub = function (t, m, dur, v, dest) {
    if (!this.room(t, t + dur, 2)) return;
    var ctx = this.ctx, f = mtof(m), g = ctx.createGain(), a = this.osc('sine', f, t, t + dur + 0.15), b = this.osc('triangle', f * 2, t, t + dur + 0.15);
    var bg = ctx.createGain(); bg.gain.value = 0.18; b.connect(bg); bg.connect(g); a.connect(g);
    this.env(g.gain, t, 0.008, v * 0.6, dur, 0.12);
    this.send(g, dest, 0, 0, 0);
  };
  P.drive = function (dest) {
    if (dest.drv) return dest.drv;
    var ws = this.ctx.createWaveShaper(), n = 1024, c = new Float32Array(n);
    for (var i = 0; i < n; i++) { var x = i / (n - 1) * 2 - 1; c[i] = Math.tanh(2.6 * x) / Math.tanh(2.6); }
    ws.curve = c; ws.oversample = 'none';
    var g = this.G(0.7); ws.connect(g); g.connect(dest.dry);
    dest.drv = ws; return ws;
  };
  P.grit = function (t, m, dur, v, dest, o) {   // gritty synth bass: detuned saws + sub square, filter envelope, shared drive
    o = o || {};
    if (!this.room(t, t + dur, 1)) return;
    var ctx = this.ctx, f = mtof(m), end = t + dur + 0.08, g = ctx.createGain(), lp = this.filt('lowpass', 200, o.q || 7);
    [-9, 9].forEach(function (dt) { var s = this.osc('sawtooth', f, t, end, dt); s.connect(lp); }, this);
    var sq = this.osc('square', f / 2, t, end), sg = ctx.createGain(); sg.gain.value = 0.5; sq.connect(sg); sg.connect(lp);
    var top = o.cut || 1400;
    lp.frequency.setValueAtTime(top, t); lp.frequency.exponentialRampToValueAtTime(Math.max(120, top * 0.15), t + Math.min(dur, 0.18));
    this.env(g.gain, t, 0.004, v, dur * 0.85, 0.05);
    lp.connect(g); g.connect(this.drive(dest));
  };
  P.pluckKS = function (t, m, dur, v, dest, o) {   // Karplus-Strong string (koto / guitar / upright bass / harp)
    o = o || {};
    if (!this.room(t, t + Math.min(dur + 0.3, 2.2), o.prio || 1)) return;
    var k = this.ks(m, o.type || 'koto'), s = this.ctx.createBufferSource(), g = this.ctx.createGain();
    s.buffer = k.b;
    var r = k.rate;
    if (o.bend) { s.playbackRate.setValueAtTime(r * Math.pow(2, o.bend / 12), t); s.playbackRate.exponentialRampToValueAtTime(r, t + 0.09); }
    else s.playbackRate.value = r;
    if (o.press) { s.playbackRate.setValueAtTime(r, t + dur * 0.45); s.playbackRate.exponentialRampToValueAtTime(r * Math.pow(2, o.press / 12), t + dur * 0.7); }
    var end = t + Math.min(dur + 0.25, k.b.duration / r);
    g.gain.setValueAtTime(v, t); g.gain.setValueAtTime(v, Math.max(t, end - 0.2)); g.gain.exponentialRampToValueAtTime(0.0001, end);
    s.start(t); s.stop(end + 0.02);
    var n = s;
    if (o.body) { var b = this.filt('peaking', o.body, 1.2); b.gain.value = 5; s.connect(b); n = b; }
    if (o.lp) { var l = this.filt('lowpass', o.lp, 0.7); n.connect(l); n = l; }
    n.connect(g);
    this.send(g, dest, o.pan || 0, o.rv == null ? 2 : o.rv, o.dl || 0);
  };
  P.fm = function (t, m, dur, v, dest, o) {   // 2-op FM: bells (ratio 3.5), Rhodes-ish keys (ratio 1), mallets
    o = o || {};
    var rel = o.rel || 1.2;
    if (!this.room(t, t + dur + rel, o.prio || 1)) return;
    var ctx = this.ctx, f = mtof(m), end = t + dur + rel + 0.05, c = this.osc('sine', f, t, end), md = this.osc('sine', f * (o.ratio || 3.5), t, end);
    var mg = ctx.createGain(), idx = (o.index || 3) * f * (o.ratio || 3.5) * 0.25;
    mg.gain.setValueAtTime(idx, t); mg.gain.exponentialRampToValueAtTime(Math.max(1, idx * 0.12), t + (o.mdec || 0.5));
    md.connect(mg); mg.connect(c.frequency);
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + (o.a || 0.004));
    g.gain.exponentialRampToValueAtTime(v * (o.sus || 0.35), t + Math.max(0.05, dur * 0.6));
    g.gain.setValueAtTime(v * (o.sus || 0.35), t + dur); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + rel);
    c.connect(g);
    this.send(g, dest, o.pan || 0, o.rv == null ? 2 : o.rv, o.dl || 0);
  };
  P.pad = function (t, ms, dur, v, dest, o) {   // detuned saw stack, stereo-split, slow filter swell
    o = o || {};
    if (!this.room(t, t + dur, 2)) return;
    var ctx = this.ctx, end = t + dur + (o.rel || 0.6), mg = ctx.createChannelMerger(2), lp = this.filt('lowpass', 500, 0.8), g = ctx.createGain(), wg = null;
    if (o.wobble) { var wo = this.osc('sine', 0.45, t, end); wg = ctx.createGain(); wg.gain.value = 9; wo.connect(wg); }   // tape wobble
    for (var i = 0; i < ms.length; i++) {
      var f = mtof(ms[i]);
      var a = this.osc(o.wave || 'sawtooth', f, t, end, -8 - i * 2), b = this.osc(o.wave || 'sawtooth', f, t, end, 8 + i * 2);
      if (wg) { wg.connect(a.detune); wg.connect(b.detune); }
      a.connect(mg, 0, 0); b.connect(mg, 0, 1);
    }
    var cut = o.cut || 1400;
    lp.frequency.setValueAtTime(cut * 0.35, t); lp.frequency.linearRampToValueAtTime(cut, t + dur * 0.5); lp.frequency.linearRampToValueAtTime(cut * 0.6, t + dur);
    var a2 = o.a == null ? Math.min(0.6, dur * 0.3) : o.a;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v / Math.sqrt(ms.length), t + a2);
    g.gain.setValueAtTime(v / Math.sqrt(ms.length), t + dur); g.gain.linearRampToValueAtTime(0.0001, end);
    mg.connect(lp); lp.connect(g);
    var dd = { dry: o.noSc ? dest.dry : (dest.sc || dest.dry), r: dest.r, d: dest.d };
    this.send(g, dd, 0, o.rv == null ? 2 : o.rv, 0);
  };
  P.brass = function (t, ms, dur, v, dest) {   // stab: detuned saws, bright filter envelope
    if (!this.room(t, t + dur, 2)) return;
    var ctx = this.ctx, end = t + dur + 0.5, mg = ctx.createChannelMerger(2), lp = this.filt('lowpass', 300, 1.5), g = ctx.createGain();
    ms.forEach(function (m, i) {
      var f = mtof(m), a = this.osc('sawtooth', f, t, end, -12), b = this.osc('sawtooth', f, t, end, 12);
      a.connect(mg, 0, 0); b.connect(mg, 0, 1);
    }, this);
    lp.frequency.setValueAtTime(350, t); lp.frequency.exponentialRampToValueAtTime(3200, t + 0.04); lp.frequency.exponentialRampToValueAtTime(1100, t + dur);
    var lv = v / Math.sqrt(ms.length);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(lv, t + 0.025); g.gain.setTargetAtTime(lv * 0.6, t + 0.05, 0.15);
    g.gain.setValueAtTime(lv * 0.55, t + dur); g.gain.exponentialRampToValueAtTime(0.0001, end);
    mg.connect(lp); lp.connect(g);
    this.send(g, dest, 0, 3, 0);
  };
  P.pluckSyn = function (t, m, dur, v, dest, o) {   // analog pluck for arps
    o = o || {};
    if (!this.room(t, t + 0.4, 0)) return;
    var ctx = this.ctx, f = mtof(m), end = t + 0.45, a = this.osc('sawtooth', f, t, end, -6), b = this.osc('square', f, t, end, 7), lp = this.filt('lowpass', 3000, 4), g = ctx.createGain();
    a.connect(lp); b.connect(lp);
    lp.frequency.setValueAtTime(o.cut || 3600, t); lp.frequency.exponentialRampToValueAtTime(260, t + 0.22);
    this.env(g.gain, t, 0.002, v, 0, 0.35);
    lp.connect(g);
    this.send(g, dest, o.pan || 0, 1, 2);
  };
  P.lead = function (t, m, dur, v, dest, kind, pan) {
    var ctx = this.ctx, f = mtof(m), g, end;
    switch (kind) {
      case 'koto': return this.pluckKS(t, m, dur, v * 1.6, dest, { type: 'koto', bend: dur > 0.3 ? -0.6 : 0, press: dur > 0.8 ? 1 : 0, body: 900, pan: pan, dl: 1 });
      case 'guitar': return this.pluckKS(t, m, dur, v * 1.5, dest, { type: 'guitar', body: 1600, pan: pan, dl: 1, rv: 1 });
      case 'bell': return this.fm(t, m, dur, v * 0.8, dest, { ratio: 3.5, index: 2.2, mdec: 0.6, rel: 1.6, sus: 0.3, pan: pan, dl: 1, rv: 2 });
      case 'rhodesLead': return this.fm(t, m, dur, v, dest, { ratio: 1, index: 1.4, mdec: 0.35, rel: 0.5, sus: 0.45, pan: pan, dl: 2, rv: 1 });
    }
    if (!this.room(t, t + dur + 0.3, 1)) return;
    g = ctx.createGain(); end = t + dur + 0.35;
    var vg = ctx.createGain(), vo = this.osc('sine', 5.2, t, end); vo.connect(vg);   // delayed vibrato
    vg.gain.setValueAtTime(0, t); vg.gain.setValueAtTime(0, t + Math.min(0.25, dur * 0.4)); vg.gain.linearRampToValueAtTime(kind === 'saw' ? 9 : 16, t + Math.min(0.6, dur * 0.7) + 0.05);
    var src = [], out;
    if (kind === 'flute') {   // shakuhachi-like: sine + soft triangle, breath noise, pitch scoop
      var a = this.osc('sine', f, t, end), b = this.osc('triangle', f, t, end), bg = ctx.createGain(); bg.gain.value = 0.35;
      a.detune.setValueAtTime(-70, t); a.detune.linearRampToValueAtTime(0, t + 0.09); b.detune.setValueAtTime(-70, t); b.detune.linearRampToValueAtTime(0, t + 0.09);
      vg.connect(a.detune); vg.connect(b.detune);
      b.connect(bg); bg.connect(g); a.connect(g);
      var n = this.src(this.noise, t, end), nf = this.filt('bandpass', f * 2, 3), ng = ctx.createGain();
      ng.gain.setValueAtTime(0.0001, t); ng.gain.linearRampToValueAtTime(v * 0.9, t + 0.03); ng.gain.exponentialRampToValueAtTime(v * 0.18, t + 0.15);
      ng.gain.setValueAtTime(v * 0.18, t + dur); ng.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.2);
      n.connect(nf); nf.connect(ng); ng.connect(g);
      this.env(g.gain, t, 0.06, v, dur, 0.22);
      out = g;
    } else {
      var lp = this.filt('lowpass', kind === 'saw' ? 2600 : kind === 'violin' ? 3400 : kind === 'clarinet' ? 1700 : 1500, kind === 'saw' ? 2 : 0.8);
      var types = kind === 'saw' ? ['sawtooth', 'sawtooth', 'square'] : kind === 'violin' ? ['sawtooth', 'sawtooth'] : ['square'];
      types.forEach(function (ty, i) {
        var o = this.osc(ty, kind === 'saw' && i === 2 ? f / 2 : f, t, end, i === 0 ? -7 : i === 1 ? 7 : 0);
        vg.connect(o.detune);
        if (kind === 'saw' || kind === 'violin') { o.detune.setValueAtTime(o.detune.value - 40, t); o.detune.linearRampToValueAtTime(o.detune.value, t + 0.05); }
        o.connect(lp);
      }, this);
      var nn = lp;
      if (kind === 'violin') { var pk = this.filt('peaking', 1150, 1.4); pk.gain.value = 6; var hp2 = this.filt('highpass', 220, 0.7); lp.connect(pk); pk.connect(hp2); nn = hp2; }
      if (kind === 'saw') { lp.frequency.setValueAtTime(900, t); lp.frequency.exponentialRampToValueAtTime(3200, t + 0.05); lp.frequency.exponentialRampToValueAtTime(2000, t + 0.4); }
      nn.connect(g);
      var at = kind === 'violin' ? 0.09 : kind === 'clarinet' ? 0.05 : 0.012;
      this.env(g.gain, t, at, v * (kind === 'square' ? 0.6 : 0.75), dur, kind === 'violin' ? 0.3 : 0.15);
      out = g;
    }
    this.send(out, dest, pan || 0, 2, kind === 'violin' ? 1 : 2);
  };

  /* ================= sequencing ================= */
  P.note = function (deg, oct) {   // scale degree -> midi in the current key
    var md = this.keyMode, n = md.length, o = Math.floor(deg / n), i = deg - o * n;
    return this.keyRoot + md[i] + 12 * (o + (oct || 0));
  };
  P.chord = function (deg, oct, n) {
    var r = [];
    for (var i = 0; i < (n || 3); i++) r.push(this.note(deg + i * 2, oct));
    return r;
  };
  P.setTheme = function (id) {
    var th = THEMES[id];
    if (!th) return false;
    if (th.style !== 'drone') { this.keyRoot = th.key; this.keyMode = th.mode; this.keyId = id; }
    this.theme = th; this.themeId = id;
    this.sd = 60 / th.bpm / 4;
    var dt = 60 / th.bpm * 0.75;
    this.dL.delayTime.setValueAtTime(dt, this.clock()); this.dR.delayTime.setValueAtTime(dt, this.clock());
    return true;
  };
  P.start = function (id, t, inten, bar) {
    if (!this.setTheme(id)) return false;
    var th = this.theme;
    this.step = 0; this.barIx = (bar || 0) - 1; this.nextT = t; this.playing = true; this.cueSec = null;
    this.inten = this.want = inten == null ? this.want : inten;
    for (var k = 0; k < 3; k++) {
      var on = k <= this.inten ? 1 : 0;
      this.lv[k] = on; this.act[k] = on;
      this.setLayer(k, on, t, 0.005);
    }
    this.fade(1, t, 0.02);
    this.vol.gain.setTargetAtTime(th.trim, t, 0.01);
    return true;
  };
  P.fade = function (v, t, tau) {
    [this.fDry, this.fRev, this.fDly].forEach(function (g) { g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(v, t, tau); });
  };
  P.setLayer = function (k, v, t, tau) {
    var L = this.L[k];
    [L.dry, L.rv, L.dl].forEach(function (n) { n.gain.cancelScheduledValues(t); n.gain.setTargetAtTime(v, t, tau); });
  };
  P.stopAt = function (t, fadeS) {
    if (!this.playing) return;
    this.playing = false;
    this.fade(0, t, Math.max(0.005, fadeS / 4));
    this.L[0].sc.gain.cancelScheduledValues(t); this.L[0].sc.gain.setValueAtTime(1, t + fadeS);
  };
  P.on = function (k) { return this.act[k] > 0; };
  P.pump_ = function (until) {   // schedule all steps up to `until`
    var n = 0;
    while (this.playing && this.nextT < until && n++ < 512) {
      this.doStep(this.step, this.nextT);
      this.step++; this.nextT += this.sd;
    }
  };
  P.doStep = function (st, t) {
    var th = this.theme, s = st % 16;
    if (s === 0) this.barStart(t);
    var b = this.bar;
    // pub: triplet-swung 8ths (off-8th pushed toward the last triplet); lo-fi/menu: lazy swung 16ths
    var swing = !th.swing ? 0 : th.style === 'pub' ? (s % 4 === 2 ? th.swing * 2 * this.sd : 0) : (s % 2 === 1 ? th.swing * this.sd : 0);
    try { STYLES[th.style].call(this, b, s, t + swing, t); } catch (e) { if (window.console) console.warn('music', e); }
  };
  P.barStart = function (t) {
    var th = this.theme, bars = th.bars;
    this.barIx++;
    if (this.barIx >= bars.length) this.barIx = th.loop;
    if (this.cueSec) {
      for (var i = th.loop; i < bars.length; i++) if (bars[i].sec === this.cueSec && bars[i].bib === 0) { this.barIx = i; break; }
    }
    this.cueSec = null;
    this.bar = bars[this.barIx];
    this.barN = (this.barN || 0) + 1;
    // layer crossfade on the bar line
    var bar = this.sd * 16;
    for (var k = 1; k < 3; k++) {
      var on = this.want >= k ? 1 : 0;
      if (on && this.lv[k] === 0) { this.lv[k] = 1; this.act[k] = 1; this.setLayer(k, 1, t - 0.04, 0.012); }
      else if (!on && this.lv[k] === 1) { this.lv[k] = 0; this.act[k] = 1; this.setLayer(k, 0, t, bar / 6); }
      else if (!on) this.act[k] = 0;
    }
    this.inten = this.want;
  };

  /* ---------- styles ---------- */
  var STYLES = {};
  function lastBar(b) { return b.bib === b.len - 1; }
  // melody for the current block: returns {m, dur} at step s or null
  P.mel = function (b, s) {
    if (!b.ph) return null;
    var e = b.ph[b.blk * 16 + s];
    return e ? { d: e.d, m: this.note(e.d, 1), dur: e.len * this.sd } : null;
  };

  STYLES.mountain = function (b, s, ts, t) {
    var L0 = this.L[0], L1 = this.L[1], L2 = this.L[2], sd = this.sd, bar = sd * 16, temple = this.theme.flavor === 'temple';
    var intro = b.sec === 'intro', brk = b.sec === 'brk', deg = b.deg;
    var ct = this.chord(deg, 0, 4);
    if (s === 0) {
      this.pad(t, this.chord(deg, 0, 3).concat(temple ? [] : [this.note(deg + 7, 0)]), bar, intro ? 0.11 : 0.16, L0, { cut: temple ? 900 : 1300, a: intro && b.bib === 0 ? bar * 0.6 : 0.35, rv: 2 });
      this.sub(t, this.note(deg, -2), bar, 0.3, L0);
      if (temple && b.bib % 2 === 0) this.fm(t, this.note(deg, 1), 0.2, 0.09, L0, { ratio: 3.5, index: 3, mdec: 1.2, rel: 3.2, sus: 0.5, rv: 3, pan: -0.2, prio: 2 });
    }
    // koto ostinato
    var KO = temple ? { 0: 0, 4: 2, 6: 1, 10: 3, 12: 2 } : { 0: 0, 3: 1, 6: 2, 8: 3, 10: 2, 12: 1, 14: 2 };
    if (KO[s] != null && (!intro || b.bib >= 1)) this.pluckKS(ts, ct[KO[s]] + 12, sd * 3, temple ? 0.2 : 0.17, L0, { type: 'koto', body: 900, pan: s % 4 ? 0.35 : -0.25, dl: brk ? 2 : 1, rv: 2, bend: s === 0 ? -0.5 : 0 });
    // calm pulse: big taiko on the downbeats
    if (s === 0 && (intro || b.bib % 2 === 0)) this.taiko(t, intro ? 0.25 + b.bib * 0.08 : 0.32, L0, { f: 62, d: 1.4, rv: 3 });
    if (intro && lastBar(b) && s >= 8 && s % 2 === 0) this.taiko(t, 0.12 + (s - 8) * 0.04, L0, { f: 90, d: 0.5 });
    if (intro) return;

    if (this.on(1)) {
      if (!brk) {
        var TK = temple ? { 0: 1, 7: 0.5, 10: 0.8 } : { 0: 1, 6: 0.6, 10: 0.85, 14: 0.4 };
        if (TK[s]) this.taiko(t, 0.42 * TK[s], L1, { f: 70, d: 0.9, pan: s === 10 ? 0.2 : 0 });
        if (s === 0 || s === 8 || (!temple && s === 11)) this.kick(t, 0.5, L1, {});
        if (s === 4 || s === 12) { this.snare(t, 0.24, L1, { f: 210, d: 0.22, rv: 3 }); this.shime(t, 0.2, L1, 0.3); }
        if (s % 2 === 1) this.shime(t, 0.05 + (s % 4 === 3 ? 0.04 : 0), L1, -0.4);
        // gritty ostinato bass
        var BP = temple ? [0, null, null, 0, null, null, 12, null, 0, null, 7, null, 0, null, 12, null] : [0, null, 0, 12, null, 0, null, 7, 0, null, 0, 12, null, 10, null, 7];
        if (BP[s] != null) this.grit(t, this.note(deg, -1) + BP[s], sd * 1.6, 0.17, L1, { cut: 1500 + (BP[s] ? 600 : 0) });
        var m = this.mel(b, s);
        if (m) this.lead(t, m.m, m.dur, 0.2, L1, this.theme.lead, 0.08);
        if (lastBar(b) && s >= 12) this.taiko(t, 0.25 + (s - 12) * 0.08, L1, { f: 95, d: 0.4, pan: (s % 2 ? 0.3 : -0.3) });
      } else {
        if (s === 0) this.taiko(t, 0.5, L1, { f: 58, d: 1.6, rv: 3 });
        if (s === 0 && b.bib % 2 === 0) this.grit(t, this.note(deg, -1), bar * 0.9, 0.12, L1, { cut: 600, q: 3 });
        if (lastBar(b) && s % 2 === 0) this.taiko(t, 0.15 + s * 0.025, L1, { f: 85, d: 0.4 });
      }
      if (b.bib === 0 && s === 0 && !brk) this.crash(t, 0.1, L1);
    }
    if (this.on(2)) {
      if (!brk) {
        this.hat(ts, s % 4 === 2 ? 0.24 : 0.13, L2, s === 6, s % 2 ? 0.35 : -0.35);
        if (s % 2 === 1) this.shaker(ts, 0.06, L2, -0.5);
        if (s === 7 || s === 13) this.kick(t, 0.3, L2, { sc: false });
        if (s === 14 || s === 15 || s === 3) this.taiko(t, 0.3, L2, { f: 110, d: 0.35, pan: s === 15 ? -0.4 : 0.4 });
        var m3 = this.mel(b, s);
        if (m3) this.lead(t, m3.m + 12, m3.dur, 0.14, L2, this.theme.lead3, -0.15);
      } else if (s % 4 === 0) this.shime(t, 0.1, L2, 0.3);
      if (lastBar(b) && s === 0) this.riser(t, bar, 0.16, L2);
    }
  };

  STYLES.street = function (b, s, ts, t) {
    var L0 = this.L[0], L1 = this.L[1], L2 = this.L[2], sd = this.sd, bar = sd * 16, lofi = this.theme.flavor === 'lofi';
    var intro = b.sec === 'intro', brk = b.sec === 'brk', deg = b.deg;
    var ct = this.chord(deg, 0, 4);
    if (lofi) {
      if (s === 0 && this.room(t, t + bar, 1)) {   // vinyl crackle bed
        var cs = this.src(this.crackle, t, t + bar + 0.02), cg = this.ctx.createGain(); cg.gain.value = 0.07; cs.connect(cg); this.send(cg, L0, 0, 0, 0);
      }
      // Rhodes chords: on 1 and the "and" of 2, laid back
      if (s === 0 || (s === 6 && b.bib % 2 === 1) || s === 10) {
        var vv = s === 0 ? 0.11 : 0.07;
        ct.forEach(function (m, i) { this.fm(ts + i * 0.012, m, s === 0 ? sd * 5 : sd * 3, vv, L0, { ratio: 1, index: 1.1, mdec: 0.4, rel: 0.6, sus: 0.4, pan: (i - 1.5) * 0.25, rv: 2, prio: 1 }); }, this);
      }
      if (s === 0) this.pad(t, this.chord(deg, -1, 4), bar, 0.06, L0, { cut: 900, wobble: true, rv: 1 });
      if (s === 0 || s === 10) this.sub(ts, this.note(deg, -2), sd * (s ? 5 : 9), 0.3, L0);
      if (s % 4 === 2 && !intro) this.hat(ts, 0.035, L0, false, 0.25);
    } else {
      if (s === 0) this.pad(t, this.chord(deg, 0, 3).concat([this.note(deg + 7, -1)]), bar, intro ? 0.1 : 0.14, L0, { cut: 2200, rv: 2 });
      if (s % 2 === 0 && (!intro || b.bib >= 2)) {   // 8th arp through the delay
        var AR = [0, 1, 2, 3, 2, 1, 2, 3];
        this.pluckSyn(t, ct[AR[(s / 2) | 0]] + 12, sd * 2, 0.09, L0, { pan: s % 4 ? 0.4 : -0.4, cut: 2400 + b.bib * 200 });
      }
      if (s === 0) this.sub(t, this.note(deg, -2), bar, 0.3, L0);
      if (intro && s === 0 && b.bib >= 2) this.kick(t, 0.4, L0, {});
    }
    if (intro) { if (lastBar(b) && s === 8) this.riser(t, bar / 2, 0.12, L0); return; }

    if (this.on(1)) {
      if (!brk) {
        if (lofi) {
          var KP = b.bib % 2 ? { 0: 1, 7: 0.6, 10: 0.9 } : { 0: 1, 3: 0.5, 10: 0.9 };
          if (KP[s]) this.kick(ts, 0.62 * KP[s], L1, { d: 0.38 });
          if (s === 4 || s === 12) { this.snare(ts, 0.28, L1, { f: 175, d: 0.24, hp: 1600 }); this.clap(ts + 0.008, 0.12, L1, {}); }
          if (s % 2 === 0) this.hat(ts, s % 4 ? 0.05 : 0.08, L1, s === 14 && b.bib % 2 === 1, -0.25);
          var BL = { 0: 0, 3: 0, 6: 7, 10: 0, 13: 3 };
          if (BL[s] != null) this.grit(ts, this.note(deg, -2) + (BL[s] === 3 ? 12 : BL[s]), sd * 2.5, 0.12, L1, { cut: 700, q: 3 });
        } else {
          if (s % 4 === 0) this.kick(t, 0.66, L1, {});
          if (s === 4 || s === 12) this.snare(t, 0.32, L1, { f: 200, d: 0.3, rv: 3 });
          if (s % 4 === 2) this.hat(t, 0.08, L1, true, 0.2);
          if (s % 2 === 0) this.grit(t, this.note(deg, -1) + (s % 4 ? 12 : 0), sd * 1.7, 0.15, L1, { cut: 1700, q: 5 });
        }
        var m = this.mel(b, s);
        if (m) this.lead(ts, m.m, m.dur, lofi ? 0.2 : 0.17, L1, this.theme.lead, 0.1);
        if (lastBar(b) && s >= 12 && !lofi) this.snare(t, 0.1 + (s - 12) * 0.05, L1, { f: 160 + s * 8, d: 0.12 });
        if (b.bib === 0 && s === 0) this.crash(t, lofi ? 0.05 : 0.1, L1);
      } else {
        if (s === 0) this.kick(t, 0.5, L1, { d: 0.6 });
        if (s === 8 && !lofi) this.snare(t, 0.15, L1, { d: 0.4, rv: 3 });
        if (lastBar(b) && s >= 8 && s % 2 === 0) this.snare(t, 0.06 + (s - 8) * 0.02, L1, { d: 0.1 });
      }
    }
    if (this.on(2)) {
      if (!brk) {
        if (lofi) { this.shaker(ts, s % 2 ? 0.07 : 0.11, L2, 0.4); if (s === 15) this.kick(ts, 0.3, L2, { sc: false }); if (s === 7 || s === 15) this.shime(ts, 0.08, L2, -0.3); }
        else { if (s % 2 === 1) this.hat(t, 0.09, L2, false, -0.3); this.shaker(t, 0.04, L2, 0.45); if (s === 4 || s === 12) this.clap(t, 0.16, L2, {}); if (s === 14 && b.bib % 2) this.kick(t, 0.4, L2, {}); }
        var m3 = this.mel(b, s);
        if (m3) this.lead(ts, m3.m + 12, m3.dur, lofi ? 0.11 : 0.11, L2, this.theme.lead3, -0.2);
      }
      if (lastBar(b) && s === 0) this.riser(t, bar, 0.14, L2);
    }
  };

  STYLES.pub = function (b, s, ts, t) {
    var L0 = this.L[0], L1 = this.L[1], L2 = this.L[2], sd = this.sd, bar = sd * 16, blues = this.theme.flavor === 'blues';
    var intro = b.sec === 'intro', brk = b.sec === 'brk', deg = b.deg;
    var r = this.note(deg, -1), five = this.note(deg + 4, -1);
    // seventh on V (harmonic minor gives the dominant)
    var ct = this.chord(deg, 0, 4);
    // upright bass: two-feel in calm, walking at full
    var walk = this.on(1) && !brk && !intro;
    if (s % 4 === 0 && (walk || s % 8 === 0)) {
      var q = s / 4, nb = this.theme.bars[this.barIx + 1 < this.theme.bars.length ? this.barIx + 1 : this.theme.loop], nx = this.note(nb.deg, -1);
      var line = walk ? [r, this.note(deg + 2, -2), five, nx + (nx > r ? -1 : 1)][q] : (q === 0 ? r : five);
      this.pluckKS(ts, line, sd * (walk ? 3.6 : 7), 0.5, L0, { type: 'bass', lp: 900, rv: 1, prio: 2 });
      this.sub(ts, line - 12, sd * (walk ? 2.5 : 5), 0.14, L0);
    }
    // brushes: a swish across each beat in calm, taps added in groove
    if (s % 4 === 0 && !intro) this.brush(t, 0.05, L0, sd * 3.6, -0.2);
    if (s === 0) this.pad(t, this.chord(deg, 0, 3), bar, blues ? 0.07 : 0.045, L0, { cut: 800, wave: blues ? 'sawtooth' : 'triangle', rv: 2, noSc: true });
    if (intro) {
      if (s === 0 || s === 8) this.pluckKS(ts, this.note(deg + 4, 0), sd * 6, 0.18, L0, { type: 'guitar', body: 1500, pan: 0.3, rv: 2 });
      if (lastBar(b) && s >= 8 && s % 2 === 0) this.brush(t, 0.04 + s * 0.004, L0, sd * 2, 0.2);
      return;
    }
    if (this.on(1)) {
      if (!brk) {
        // la pompe (gypsy) / shuffle comp (blues): chord chops on 2 and 4
        if (!blues) {
          if (s === 4 || s === 12) ct.forEach(function (m, i) { this.pluckKS(t + i * 0.009, m, sd * 1.2, 0.13, L1, { type: 'guitar', body: 1800, pan: 0.3, rv: 1, lp: 4200 }); }, this);
          if (s === 0 || s === 8) this.pluckKS(t, ct[0] - 12, sd * 2, 0.12, L1, { type: 'guitar', body: 1200, pan: 0.3, rv: 1 });
        } else if (s === 4 || s === 12 || s === 10) {
          ct.forEach(function (m, i) { this.fm(ts + i * 0.01, m, sd * (s === 10 ? 1.5 : 2.5), 0.06, L1, { ratio: 1, index: 1.3, mdec: 0.3, rel: 0.3, sus: 0.4, pan: -0.3, rv: 2 }); }, this);
        }
        if (s % 4 === 0) this.kick(t, 0.22, L1, { d: 0.3, f0: 120 });
        if (s === 4 || s === 12) this.brush(t, 0.12, L1, sd * 2, 0.1);
        if (s % 4 === 0 || s % 8 === 6 || (s === 14)) this.ride(ts, s % 4 ? 0.045 : 0.06, L1, 0.35);
        var m = this.mel(b, s);
        if (m) this.lead(ts, m.m, m.dur, blues ? 0.16 : 0.2, L1, this.theme.lead, -0.1);
        if (lastBar(b) && s >= 12) this.snare(ts, 0.06 + (s - 12) * 0.03, L1, { d: 0.12, hp: 2000 });
      } else {
        if (s === 0 || s === 8) ct.forEach(function (m, i) { this.pluckKS(t + i * 0.03, m + 12, sd * 6, 0.1, L1, { type: 'harp', rv: 3, dl: 1, pan: (i - 1.5) * 0.3 }); }, this);
        if (s % 8 === 0) this.ride(t, 0.035, L1, 0.4);
      }
    }
    if (this.on(2)) {
      if (!brk) {
        if (s % 2 === 0 && s % 4 !== 0) this.brush(ts, 0.08, L2, sd * 1.2, -0.4);
        if (s % 4 === 2) this.ride(ts, 0.05, L2, -0.3);
        if (s === 6 || s === 14) this.snare(ts, 0.07, L2, { d: 0.1, hp: 2200 });
        if (s === 0) this.shaker(t, 0.06, L2, 0.5);
        var m3 = this.mel(b, s);
        if (m3) this.lead(ts + 0.01, blues ? m3.m + 12 : this.note(m3.d + 2, 1), m3.dur, 0.1, L2, this.theme.lead3, 0.3);   // clarinet: octave (blues) / third above (gypsy)
      }
      if (lastBar(b) && s === 0) this.riser(t, bar, 0.1, L2);
    }
  };

  STYLES.menu = function (b, s, ts, t) {
    var L0 = this.L[0], L1 = this.L[1], L2 = this.L[2], sd = this.sd, bar = sd * 16, intro = b.sec === 'intro', brk = b.sec === 'brk', deg = b.deg;
    var ct = this.chord(deg, 0, 4);
    if (s === 0) {
      this.pad(t, this.chord(deg, -1, 4), bar * 1.02, 0.13, L0, { cut: 1100, wobble: true, a: intro ? bar * 0.5 : 0.5, rv: 3 });
      this.sub(t, this.note(deg, -2), bar, 0.3, L0);
    }
    if ((s === 0 || s === 6 || s === 10) && !intro) ct.forEach(function (m, i) { if (i < 3) this.fm(ts + i * 0.015, m + 12, sd * 4, 0.05, L0, { ratio: 1, index: 0.9, mdec: 0.5, rel: 0.8, sus: 0.4, pan: (i - 1) * 0.35, rv: 2 }); }, this);
    var m = this.mel(b, s);
    if (m && !brk) this.lead(ts, m.m, m.dur, 0.14, L0, 'bell', 0.15);
    if (brk && s % 2 === 0) this.fm(ts, ct[[0, 2, 1, 3, 2, 1, 3, 2][s / 2]] + 24, sd * 2, 0.04, L0, { ratio: 3.5, index: 1.5, mdec: 0.3, rel: 0.9, pan: s % 4 ? 0.5 : -0.5, dl: 2, rv: 2 });
    if (intro) return;
    if (this.on(1) && !brk) {
      if (s === 0 || s === 10 || (s === 7 && b.bib % 2)) this.kick(ts, 0.4, L1, { d: 0.35, f0: 130 });
      if (s === 4 || s === 12) this.snare(ts, 0.13, L1, { f: 170, d: 0.25, hp: 1800, rv: 2 });
      if (s % 2 === 0) this.hat(ts, s % 4 ? 0.035 : 0.05, L1, false, 0.3);
    }
    if (this.on(2)) {
      if (s % 2 === 1 && !brk) this.shaker(ts, 0.03, L2, -0.4);
      if (s % 4 === 2) this.pluckKS(ts, ct[((s >> 2) + b.bib) % 4] + 24, sd * 3, 0.07, L2, { type: 'harp', rv: 2, dl: 2, pan: 0.4 });
    }
  };

  STYLES.drone = function (b, s, ts, t) {
    var L0 = this.L[0], L1 = this.L[1], sd = this.sd, bar = sd * 16, r = this.keyRoot;
    if (s === 0) {
      this.pad(t, [r - 24, r - 17, r - 12], bar + 0.6, 0.2, L0, { cut: 260, a: 0.6, rel: 0.8, rv: 2, noSc: true });
      if (b.bib % 2 === 0) this.sub(t, r - 24, bar * 1.9, 0.18, L0);
    }
    if (s === 0 || s === 8) this.heart(t, this.on(1) ? 0.55 : 0.32, L0);
    if (this.on(1)) {
      if (s === 0) this.pad(t, [r + 1, r + 2, r + 13], bar + 0.4, 0.05, L1, { cut: 3000, wave: 'triangle', a: bar * 0.5, rv: 3, noSc: true });
      if (s === 4 || s === 12) this.fm(t, r + 25, 0.1, 0.03, L1, { ratio: 2.76, index: 3, rel: 1.5, rv: 3, pan: s === 4 ? -0.6 : 0.6 });
    }
  };

  /* ---------- stingers ---------- */
  P.impact = function (t, v, dest, o) {
    o = o || {};
    this.kick(t, v, dest, { f0: 130, f1: 32, d: 1.3, sw: 0.12, sc: false, rv: 2 });
    this.taiko(t, v * 0.8, dest, { f: 55, d: 1.8, rv: 3 });
    this.crash(t, v * 0.25, dest, 2.4);
    var n = this.src(this.noise, t, t + 1.2), f = this.filt('lowpass', 4000, 0.6), g = this.ctx.createGain();
    f.frequency.setValueAtTime(5000, t); f.frequency.exponentialRampToValueAtTime(150, t + 0.9);
    this.env(g.gain, t, 0.002, v * 0.3, 0, 0.55); n.connect(f); f.connect(g); this.send(g, dest, 0, 3, 0);
    if (o.sub !== false) {
      var so = this.osc('sine', 70, t, t + 2.4), sg = this.ctx.createGain();
      so.frequency.exponentialRampToValueAtTime(28, t + 2.2); this.env(sg.gain, t, 0.01, v * 0.5, 0.1, 2.1); so.connect(sg); this.send(sg, dest, 0, 0, 0);
    }
  };
  P.stinger = function (name, o) {
    o = o || {};
    var t = this.clock() + 0.02, S = this.S, k = this.keyRoot, md = this.keyMode, self = this, i;
    var maj = [k, k + 4, k + 7, k + 12];
    function deg(d, oc) { return self.note(d, oc); }
    switch (name) {
      case 'round':
        this.swell(t, 0.9, 0.16, S);
        this.taiko(t + 0.9, 0.55, S, { f: 60, d: 1.6, rv: 3 });
        this.sub(t + 0.9, k - 24, 0.9, 0.3, S);
        for (i = 0; i < (o.n || 1); i++) this.shime(t + 0.1 + i * 0.16, 0.18, S, (i % 2 ? 0.3 : -0.3));
        break;
      case 'fight':
        this.duck(0.5, 900);
        this.impact(t, 0.75, S);
        this.brass(t, [k - 12, k - 5, k, k + md[2]], 0.55, 0.32, S);
        break;
      case 'ko':
        this.cut(t);
        this.impact(t, 0.95, S);
        this.brass(t, [k - 12, k - 11, k - 5], 0.25, 0.2, S);
        break;
      case 'roundwin':
        this.duck(0.5, 1400);
        this.brass(t, [deg(6, -1), deg(8, -1), deg(10, -1)], 0.18, 0.26, S); this.taiko(t, 0.4, S, { f: 80, d: 0.6 });
        this.brass(t + 0.26, maj, 0.9, 0.3, S); this.taiko(t + 0.26, 0.55, S, { f: 65, d: 1.2, rv: 3 }); this.crash(t + 0.26, 0.12, S, 1.6);
        break;
      case 'matchwin':
        var bVI = [deg(5, -1), deg(5, -1) + 4, deg(5, -1) + 7], bVII = [deg(6, -1), deg(6, -1) + 4, deg(6, -1) + 7], d8 = 0.32;
        this.brass(t, bVI, d8 * 0.9, 0.28, S); this.taiko(t, 0.4, S, { f: 78, d: 0.5 });
        this.brass(t + d8, bVII, d8 * 0.9, 0.3, S); this.taiko(t + d8, 0.45, S, { f: 74, d: 0.5 });
        this.brass(t + d8 * 2, [k - 12].concat(maj), 2.2, 0.36, S); this.impact(t + d8 * 2, 0.6, S, { sub: false });
        for (i = 0; i < 8; i++) this.taiko(t + d8 * 2 + 1.0 + i * 0.07, 0.08 + i * 0.03, S, { f: 70, d: 0.4 });
        this.taiko(t + d8 * 2 + 1.6, 0.6, S, { f: 58, d: 1.6, rv: 3 });
        [0, 4, 7, 12, 16, 19].forEach(function (iv, j) { self.fm(t + d8 * 2 + 0.1 + j * 0.09, k + 12 + iv, 0.4, 0.07, S, { ratio: 3.5, index: 2, rel: 1.8, pan: (j % 2 ? 0.4 : -0.4), rv: 3, prio: 2 }); });
        break;
      case 'defeat':
        this.pad(t, [deg(3, -1), deg(5, -1), deg(7, -1)], 1.1, 0.2, S, { cut: 900, a: 0.2, rel: 0.6, noSc: true });
        this.pad(t + 1.1, [k - 12, k - 12 + md[2], k - 5], 2.2, 0.2, S, { cut: 700, a: 0.3, rel: 1.4, noSc: true });
        this.taiko(t, 0.35, S, { f: 55, d: 1.8, rv: 3 });
        this.fm(t + 1.1, k, 0.3, 0.1, S, { ratio: 3.5, index: 2.5, rel: 2.5, rv: 3, prio: 2 });
        break;
      case 'eclipse':
        this.cut(t);
        this.impact(t, 0.45, S, { sub: true });
        this.ducker(0.55, o.ms || 4000);
        this.start('eclipse', t + 0.3, 1);
        break;
      case 'dazed':   // Eclipse window: the drone and a soft heartbeat creep in
        this.start('eclipse', t + 0.05, 0);
        this.fade(0, t, 0.005); this.fade(1, t + 0.05, 0.6);
        break;
      case 'stamp':
        this.impact(t, 1.0, S);
        this.brass(t, [k - 24, k - 17, k - 12, k - 5], 1.2, 0.34, S);
        this.stopAt(t + 0.05, 1.6);
        break;
      case 'mercy':
        this.stopAt(t, 1.2);
        var IV = [deg(3, -1), deg(3, -1) + 4, deg(3, -1) + 7];
        this.pad(t, IV, 1.4, 0.13, S, { cut: 1300, a: 0.4, rel: 0.8, wave: 'triangle', noSc: true });
        this.pad(t + 1.4, maj, 2.6, 0.14, S, { cut: 1500, a: 0.5, rel: 1.8, wave: 'triangle', noSc: true });
        IV.concat(maj.map(function (m) { return m + 12; })).forEach(function (m, j) {
          self.pluckKS(t + j * 0.2 + (j > 2 ? 0.8 : 0), m + 12, 1.2, 0.16, S, { type: 'harp', rv: 3, dl: 1, pan: (j % 2 ? 0.35 : -0.35), prio: 2 });
        });
        break;
      case 'lockin':
        this.fm(t, k + 19, 0.12, 0.09, S, { ratio: 3.5, index: 1.8, rel: 0.9, pan: -0.2, rv: 2, prio: 2 });
        this.fm(t + 0.09, k + 24, 0.2, 0.1, S, { ratio: 3.5, index: 1.8, rel: 1.4, pan: 0.2, rv: 2, dl: 1, prio: 2 });
        this.taiko(t, 0.2, S, { f: 90, d: 0.4 });
        break;
    }
  };
  P.cut = function (t) {   // music cuts to its reverb tail
    if (!this.playing) return;
    this.playing = false;
    [this.fDry, this.fDly].forEach(function (g) { g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0, t, 0.012); });
    this.fRev.gain.cancelScheduledValues(t); this.fRev.gain.setTargetAtTime(0, t + 0.03, 0.03);
  };
  P.duck = function (amount, ms) {
    var t = this.clock(), g = this.duckG.gain, v = Math.max(0.05, 1 - (amount == null ? 0.5 : amount));
    g.cancelScheduledValues(t); g.setTargetAtTime(v, t, 0.02); g.setTargetAtTime(1, t + (ms || 600) / 1000, 0.25);
  };
  P.ducker = function (amount, ms) {   // ask the sound engine to duck everything that isn't music (crowd / ambience)
    try { if (MMA.audio && typeof MMA.audio.duckOthers === 'function') MMA.audio.duckOthers(amount, ms); } catch (e) {}
  };
  P.muffle = function (on) {
    var t = this.clock();
    this.lp.frequency.cancelScheduledValues(t); this.lp.frequency.setTargetAtTime(on ? 520 : 20000, t, on ? 0.08 : 0.15);
    this.vol.gain.setTargetAtTime(on ? 0.55 * (this.theme ? this.theme.trim : 1) : (this.theme ? this.theme.trim : 1), t, 0.1);
  };

  /* ================= live instance + scheduler ================= */
  var M = MMA.music = { themes: ORDER.slice(), stingers: ['round', 'fight', 'ko', 'roundwin', 'matchwin', 'defeat', 'dazed', 'eclipse', 'stamp', 'mercy', 'lockin'] };
  M.THEMES = THEMES; M.Engine = Engine; M.log = [];
  var eng = null, timer = null, volume = 1, pend = { theme: null, inten: 1 }, hidden = false, autoOn = true;
  try { var sv = localStorage.getItem('mma.musicVol'); if (sv != null && sv !== '' && !isNaN(+sv)) volume = Math.max(0, Math.min(1, +sv)); } catch (e) {}

  function aud() { return MMA.audio; }
  function val(x) { return typeof x === 'function' ? x() : x; }
  function muted() {
    var A = aud();
    try { if (A && A.isMuted && A.isMuted()) return true; } catch (e) {}
    return volume <= 0;
  }
  function ensure() {   // attach lazily to the sound engine's context + music bus
    if (eng) return eng;
    var A = aud(); if (!A) return null;
    var ctx = val(A.ctx), bus = val(A.musicBus);
    if (!ctx || !bus || !bus.connect) return null;
    attach(ctx, bus);
    return eng;
  }
  function attach(ctx, dest) {
    eng = new Engine(ctx, dest || ctx.destination);
    eng.outG.gain.value = volume;
    if (!timer) timer = setInterval(tick, 25);
    if (pend.theme) { var th = pend.theme; pend.theme = null; M.play(th, pend.inten); }
    return eng;
  }
  M.attach = function (ctx, dest) { if (eng && eng.ctx === ctx) return eng; if (eng) try { eng.stopAt(eng.clock(), 0.05); } catch (e) {} return attach(ctx, dest); };
  M.engine = function () { return eng; };

  var LOOK = 0.12;
  function tick() {
    if (!eng) return;
    var ctx = eng.ctx;
    if (ctx.state !== 'running' || hidden || muted()) {   // idle: keep the grid parked just ahead
      if (eng.playing) { eng.nextT = Math.max(eng.nextT, ctx.currentTime + 0.1); eng.parked = true; }
      return;
    }
    var now = ctx.currentTime;
    if (eng.playing && (eng.parked || eng.nextT < now - 0.03)) {   // resume cleanly: restart on the next bar line
      eng.parked = false;
      var rest = 16 - (eng.step % 16);
      eng.step += rest % 16; eng.nextT = now + 0.06;
      eng.fade(0, now, 0.005); eng.fade(1, now + 0.05, 0.12);
    }
    eng.pump_(now + LOOK);
    if (pend.theme) { var th = pend.theme; if (now >= pend.at) { pend.theme = null; startNow(th, pend.inten); } }
  }
  function startNow(id, inten) { eng.start(id, eng.clock() + 0.08, inten); }

  M.play = function (id, inten) {
    if (!THEMES[id]) id = 'menu';
    if (inten != null) M.setIntensity(inten);
    var e = ensure();
    if (!e) { pend.theme = id; pend.inten = inten == null ? pend.inten : inten; return; }
    if (e.playing && e.themeId === id || pend.theme === id) return;
    var now = e.clock(), inn = inten == null ? e.want : inten;
    if (e.playing) { e.stopAt(now, 0.5); pend.theme = id; pend.inten = inn; pend.at = now + 0.55; }
    else { pend.theme = null; e.start(id, now + 0.08, inn); }
  };
  M.stop = function (fadeMs) {
    pend.theme = null;
    if (eng) eng.stopAt(eng.clock(), (fadeMs == null ? 800 : fadeMs) / 1000);
  };
  M.setIntensity = function (n) {
    n = Math.max(0, Math.min(2, Math.round(+n || 0)));
    pend.inten = n;
    if (eng) eng.want = n;
  };
  M.intensity = function () { return eng ? eng.want : pend.inten; };
  M.stinger = function (name, o) { var e = ensure(); if (!e || muted() || hidden) return; e.stinger(name, o); };
  M.duck = function (amount, ms) { if (eng) eng.duck(amount, ms); };
  M.cue = function (sec) { if (eng) eng.cueSec = sec; };
  M.muffle = function (on) { if (eng) eng.muffle(on); };
  Object.defineProperty(M, 'volume', {
    get: function () { return volume; },
    set: function (v) {
      volume = Math.max(0, Math.min(1, +v || 0));
      try { localStorage.setItem('mma.musicVol', String(volume)); } catch (e) {}
      if (eng) eng.outG.gain.setTargetAtTime(volume, eng.clock(), 0.05);
    }
  });
  Object.defineProperty(M, 'auto', { get: function () { return autoOn; }, set: function (v) { autoOn = !!v; } });
  M.state = function () {
    return { attached: !!eng, ctx: eng ? eng.ctx.state : 'none', theme: eng && eng.playing ? eng.themeId : null, intensity: M.intensity(),
      bar: eng && eng.bar ? eng.bar.sec + (eng.bar.bib + 1) : null, voices: eng ? eng.vEnd.length : 0, auto: autoOn, hooked: hooked, dir: dir.where };
  };

  document.addEventListener('visibilitychange', function () {
    hidden = document.hidden;
    if (eng && hidden) { var t = eng.clock(); eng.fade(0, t, 0.02); }
  });

  /* ---------- offline render (tests): opts {theme, seconds, sampleRate, intensity, events:[[t, fn(M-like api)]]} ---------- */
  M.render = function (o) {
    var sr = o.sampleRate || 44100, OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    var ctx = new OAC(2, Math.ceil(sr * o.seconds), sr), vt = 0;
    var e = new Engine(ctx, ctx.destination, function () { return vt; });
    e.outG.gain.value = 1;
    if (o.theme) e.start(o.theme, 0.05, o.intensity || 0, o.bar);
    if (o.key) { e.keyRoot = THEMES[o.key].key; e.keyMode = THEMES[o.key].mode; }
    var evs = (o.events || []).slice().sort(function (a, b) { return a[0] - b[0]; }), k = 0;
    for (vt = 0; vt < o.seconds; vt += 0.05) {
      while (k < evs.length && evs[k][0] <= vt) { evs[k][1](e); k++; }
      e.pump_(vt + LOOK);
    }
    return ctx.startRendering();
  };

  /* ================= director: self-driving from game state ================= */
  var hooked = false, dir = { where: '', s: null, mode: '', ph: -1, round: 0, ecl: 0, stamp: false, endT: 0, lastFrame: 0, fightAt: 0, results: false, paused: false, menuAt: 0, ended: false };
  function themeFor(s) {
    var A = MMA.arenas, a = A && s && A[s.arena];
    if (a && THEMES[a.id]) return a.id;
    var kind = a && a.kind;
    return kind === 'street' ? 'alley' : kind === 'pub' ? 'pub' : 'peak';
  }
  function now() { return (window.performance && performance.now()) || Date.now(); }
  function fire(type, e) {   // game event -> music (from hooks or inferred)
    var s = MMA.game && MMA.game.state, G = MMA.game;
    if (G && G.mode === 'demo') return;
    M.log.push(type + (s ? '@' + s.frame : '')); if (M.log.length > 40) M.log.shift();
    switch (type) {
      case 'roundStart': M.setIntensity(0); M.stinger('round', { n: e && e.round || (s && s.round) || 1 }); break;
      case 'fight':
        M.stinger('fight');
        if (s && s.round > 1) M.cue(s.round === 2 ? 'B' : 'A');
        break;
      case 'roundEnd': M.setIntensity(0); M.stinger('roundwin'); break;
      case 'ko': M.stinger('ko'); break;
      case 'dazed': M.stinger('dazed'); break;
      case 'eclipse': M.stinger('eclipse'); break;
      case 'eclipseStamp': M.stinger('stamp'); break;
      case 'eclipseMiss': M.stop(1500); break;
      case 'mercy': M.stinger('mercy'); break;
      case 'end':
        var you = G && G.info ? G.info.you : -1, w = s ? s.winner : -1;
        if (eng && eng.playing && eng.themeId === 'eclipse') M.stop(400);
        else if (eng && eng.playing) M.stop(300);
        M.stinger(w < 0 || (you >= 0 && w !== you) ? 'defeat' : 'matchwin');
        dir.ended = true; dir.menuAt = now() + 4200;
        break;
      case 'pause': M.muffle(true); break;
      case 'resume': M.muffle(false); break;
      case 'lockin': M.stinger('lockin'); break;
    }
  }
  // hooks: game.js onEvent forwards the match events (the first one switches off the inferred stingers);
  // ui.js sends 'lockin' on the select screen
  // audio.js forwards game.js's A.music(on) / A.tension(v) here; the director infers everything itself
  M.setOn = function (on) { if (!on) M.stop(600); };
  M.setTension = function (v) { M.tensionHint = v; };
  var GAME_EV = { roundStart: 1, fight: 1, roundEnd: 1, ko: 1, eclipse: 1, eclipseStamp: 1, eclipseMiss: 1, mercy: 1, end: 1 };
  M.event = function (type, e) {
    if (GAME_EV[type]) hooked = true;   // UI-only calls (lockin / pause / resume) don't switch off the inferred match stingers
    if (type === 'ko' && MMA.game && MMA.game.state && MMA.game.state.ecl === 1) { fire('ko', e); fire('dazed', e); return; }
    fire(type, e);
  };

  function direct() {
    if (!autoOn) return;
    var G = MMA.game, U = MMA.ui; if (!G) return;
    var scr = U && U.current ? U.current() : null, s = G.state, fight = G.inFight && G.inFight() && G.mode !== 'demo';
    if (!eng && !ensure()) { /* keep the request pending until audio exists */ }
    if (G.paused !== dir.paused) { dir.paused = G.paused; if (eng) M.muffle(G.paused); }
    if (!fight || scr === 'results' || (G.mode === 'online' && !s)) {
      dir.s = null; dir.where = 'menu';
      if (scr === 'results' && dir.ended && now() < dir.menuAt) return;
      var mi = scr === 'results' ? 0 : scr === 'select' ? 2 : 1;
      M.setIntensity(mi); M.play('menu', mi);
      return;
    }
    if (!s) return;
    var th = themeFor(s);
    // a new match: mode change, a new state object (offline), or the frame counter restarting (online rollback swaps objects)
    var fresh = dir.mode !== G.mode || !dir.s || (G.mode === 'online' ? s.frame < dir.lastFrame - 30 : dir.s !== s);
    dir.s = s; dir.mode = G.mode; dir.lastFrame = s.frame;
    if (fresh) {
      dir.where = th; dir.ph = -1; dir.round = 0; dir.ecl = 0; dir.stamp = false; dir.ended = false; dir.fightAt = 0;
      if (eng) { eng.keyRoot = THEMES[th].key; eng.keyMode = THEMES[th].mode; }
      M.setIntensity(0); M.play(th, 0);
    }
    var ph = s.ph, PH = MMA.sim.PHASE;
    // inferred events (skipped when the engine calls MMA.music.event)
    if (!hooked) {
      if (ph === PH.INTRO && (dir.ph !== PH.INTRO || dir.round !== s.round)) fire('roundStart', { round: s.round });
      if (ph === PH.FIGHT && dir.ph === PH.INTRO) fire('fight');
      if (ph === PH.ROUNDEND && dir.ph === PH.FIGHT) fire('roundEnd');
      if (ph === PH.KO && dir.ph !== PH.KO) { fire('ko'); if (s.ecl === 1) fire('dazed'); }
      if (ph === PH.KO && s.ecl !== dir.ecl) {
        if (s.ecl === 2) fire('eclipse');
        else if (s.ecl === 3) fire('eclipseMiss');
        else if (s.ecl === 5) fire('mercy');
      }
      if (ph === PH.KO && s.ecl === 2 && !dir.stamp && MMA.sim.eclLen && s.eclT >= MMA.sim.eclLen(s) + 8) { dir.stamp = true; fire('eclipseStamp'); }
      if (ph === PH.END && dir.ph !== PH.END && dir.ph !== -1) fire('end');
    }
    if (ph === PH.FIGHT && dir.ph !== PH.FIGHT) dir.fightAt = now();
    dir.ph = ph; dir.round = s.round; dir.ecl = s.ecl;
    // intensity
    if (ph === PH.FIGHT) {
      var low = Math.min(s.p[0].hp, s.p[1].hp), started = now() - dir.fightAt > 4000 || low < 1000 || s.round > 1;
      var n = s.train ? 1 : (s.round >= s.rounds || low < 300) ? 2 : started ? 1 : 0;
      if (!(eng && eng.playing) && !dir.ended && eng && !pend.theme) M.play(th, n);
      M.setIntensity(n);
    } else if (ph === PH.INTRO) {
      if (!(eng && eng.playing) && eng && !pend.theme) M.play(th, 0);
      M.setIntensity(0);
    }
  }
  M._direct = direct;   // tests: run one director pass without waiting for rAF
  var rafOn = false;
  function loop() { try { direct(); } catch (e) { if (window.console) console.warn('music director', e); } requestAnimationFrame(loop); }
  function boot() {
    if (rafOn) return; rafOn = true;
    requestAnimationFrame(loop);
    try { if (MMA.audio && MMA.audio.onReady) MMA.audio.onReady(function () { ensure(); }); } catch (e) {}
    setInterval(function () { if (document.hidden) return; try { ensure(); } catch (e) {} }, 500);   // lazy attach poll
  }
  if (window.requestAnimationFrame) boot();
})();

/* Brinkfall: procedural sound effects and music (Web Audio, lookahead scheduler).
   Mobile unlock follows the studio pattern: audioSession 'playback', resume inside gestures,
   1-sample buffer, silent looping <audio>, onstatechange recovery, pageshow resume. */
(function (B) {
  'use strict';
  var A = B.audio = {};
  var ac = null, master, musicBus, sfxBus, trackGain, musicFx, sfxFx, noiseBuf, timer = null;
  var track = null, trackName = 'menu', nextT = 0, step = 0, switchAt = 0, intensity = 0, duck = 1;
  var mtof = function (m) { return 440 * Math.pow(2, (m - 69) / 12); };

  function impulse(dur, decay) {
    var len = Math.floor(ac.sampleRate * dur), b = ac.createBuffer(2, len, ac.sampleRate);
    for (var c = 0; c < 2; c++) { var d = b.getChannelData(c); for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay); }
    return b;
  }

  function init() {
    if (ac) return true;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    try {
      ac = new AC();
      master = ac.createGain(); master.gain.value = 0.9;
      var comp = ac.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = 0.005; comp.release.value = 0.2;
      master.connect(comp); comp.connect(ac.destination);
      musicBus = ac.createGain(); sfxBus = ac.createGain(); musicBus.connect(master); sfxBus.connect(master);
      trackGain = ac.createGain(); trackGain.connect(musicBus);
      var conv = ac.createConvolver(); conv.buffer = impulse(2.2, 2.6);
      var revOut = ac.createGain(); revOut.gain.value = 0.28; conv.connect(revOut); revOut.connect(master);
      var dly = ac.createDelay(1.5); dly.delayTime.value = 0.3;
      var fb = ac.createGain(); fb.gain.value = 0.28;
      var dlp = ac.createBiquadFilter(); dlp.type = 'lowpass'; dlp.frequency.value = 2400;
      dly.connect(dlp); dlp.connect(fb); fb.connect(dly);
      var dOut = ac.createGain(); dOut.gain.value = 0.35; dlp.connect(dOut); dOut.connect(master);
      musicFx = ac.createGain(); sfxFx = ac.createGain();
      musicFx.connect(conv); musicFx.connect(dly); sfxFx.connect(conv);
      var len = ac.sampleRate * 2; noiseBuf = ac.createBuffer(1, len, ac.sampleRate);
      var nd = noiseBuf.getChannelData(0); for (var i = 0; i < len; i++) nd[i] = Math.random() * 2 - 1;
      A.apply();
      timer = setInterval(tick, 25);
    } catch (e) { ac = null; return false; }
    return true;
  }

  /* ---------- mobile unlock ---------- */
  var silentEl = null;
  function silentURI() {
    var n = 4000, b = [], i;   // 0.5 s of 8-bit mono 8 kHz silence
    function s(x) { for (var k = 0; k < x.length; k++) b.push(x.charCodeAt(k)); }
    function u32(v) { b.push(v & 255, (v >> 8) & 255, (v >> 16) & 255, (v >>> 24) & 255); }
    function u16(v) { b.push(v & 255, (v >> 8) & 255); }
    s('RIFF'); u32(36 + n); s('WAVEfmt '); u32(16); u16(1); u16(1); u32(8000); u32(8000); u16(1); u16(8); s('data'); u32(n);
    for (i = 0; i < n; i++) b.push(128);
    var str = ''; for (i = 0; i < b.length; i++) str += String.fromCharCode(b[i]);
    return 'data:audio/wav;base64,' + btoa(str);
  }
  function wantSound() { var st = B.save && B.save.settings; return !st || !!(st.music || st.sfx); }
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
    if (gesture || silentEl) silentLoop(wantSound());
  }

  A.unlock = function () {
    var fresh = !ac;
    if (!init()) return;
    if (fresh) ac.onstatechange = function () { if (ac.state !== 'running' && !document.hidden) wakeAudio(false); };
    wakeAudio(true);
    if (!track && !switchAt) A.setTrack(trackName, true);
    A.engine(engWant);
  };
  A.suspend = function () { silentLoop(false); try { if (ac && ac.state === 'running') ac.suspend(); } catch (e) {} };
  A.resume = function () { wakeAudio(false); };
  A.state = function () { return ac ? ac.state : 'none'; };
  A.apply = function () {
    if (silentEl || ac) silentLoop(wantSound());
    if (!ac) return;
    var st = B.save.settings, t = ac.currentTime;
    musicBus.gain.setTargetAtTime(st.music ? 0.5 : 0, t, 0.05);
    musicFx.gain.setTargetAtTime(st.music ? 1 : 0, t, 0.05);
    sfxBus.gain.setTargetAtTime(st.sfx ? 0.9 : 0, t, 0.02);
    sfxFx.gain.setTargetAtTime(st.sfx ? 1 : 0, t, 0.02);
  };
  A.setIntensity = function (v) { intensity = B.clamp(v, 0, 1); };
  A.duck = function (on) { duck = on ? 0.4 : 1; if (ac && !switchAt) trackGain.gain.setTargetAtTime(duck, ac.currentTime, 0.3); };

  /* diesel engine idle while in a match */
  var engWant = false, eng = null;
  A.engine = function (on) {
    engWant = !!on;
    if (!ac) return;
    try {
      if (engWant && !eng) {
        var o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 36;
        var lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 170;
        var g = ac.createGain(); g.gain.value = 0;
        var am = ac.createGain(); am.gain.value = 0.5;
        var lfo = ac.createOscillator(); lfo.frequency.value = 11; var lg = ac.createGain(); lg.gain.value = 0.5;
        lfo.connect(lg); lg.connect(am.gain);
        o.connect(lp); lp.connect(am); am.connect(g); g.connect(sfxBus);
        o.start(); lfo.start();
        g.gain.setTargetAtTime(0.05, ac.currentTime, 0.6);
        eng = { o: o, lfo: lfo, g: g };
      } else if (!engWant && eng) {
        var e = eng; eng = null;
        e.g.gain.setTargetAtTime(0, ac.currentTime, 0.3);
        setTimeout(function () { try { e.o.stop(); e.lfo.stop(); } catch (x) {} }, 1500);
      }
    } catch (x) {}
  };

  /* ---------- voices ---------- */
  function out(node, bus, fx, pan) {
    var o = node;
    if (pan && ac.createStereoPanner) { var p = ac.createStereoPanner(); p.pan.value = B.clamp(pan, -1, 1); node.connect(p); o = p; }
    o.connect(bus === 'music' ? trackGain : sfxBus);
    if (fx) { var s = ac.createGain(); s.gain.value = fx; o.connect(s); s.connect(bus === 'music' ? musicFx : sfxFx); }
  }
  function tone(o) {
    var t0 = o.t || ac.currentTime, d = o.d, a = o.a || 0.005, v = o.v || 0.1;
    var osc = ac.createOscillator(); osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(o.f, t0);
    if (o.slide) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.slide), t0 + d);
    if (o.detune) osc.detune.value = o.detune;
    var g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(v, t0 + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + Math.max(d, a + 0.02));
    var n = osc;
    if (o.lp) { var f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.lp; f.Q.value = o.q || 0.7; osc.connect(f); n = f; }
    n.connect(g); out(g, o.bus, o.fx, o.pan);
    osc.start(t0); osc.stop(t0 + d + 0.05);
  }
  function noise(o) {
    var t0 = o.t || ac.currentTime, d = o.d, a = o.a || 0.004, v = o.v || 0.1;
    var src = ac.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
    var f = ac.createBiquadFilter(); f.type = o.ft || 'bandpass'; f.Q.value = o.q || 1;
    f.frequency.setValueAtTime(o.f, t0);
    if (o.mid) { f.frequency.exponentialRampToValueAtTime(o.mid, t0 + d * 0.5); f.frequency.exponentialRampToValueAtTime(o.slide || o.f, t0 + d); }
    else if (o.slide) f.frequency.exponentialRampToValueAtTime(o.slide, t0 + d);
    var g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(v, t0 + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + Math.max(d, a + 0.02));
    src.connect(f); f.connect(g); out(g, o.bus, o.fx, o.pan);
    src.start(t0, Math.random() * 1.5); src.stop(t0 + d + 0.05);
  }

  A.sfx = function (name, arg, sub) {
    if (!ac || !B.save.settings.sfx || ac.state !== 'running') return;
    try {
      var t = ac.currentTime, i, pan = typeof arg === 'number' ? B.clamp(arg, -1, 1) * 0.6 : 0;
      switch (name) {
        case 'click': tone({ f: 740, slide: 980, d: 0.06, type: 'triangle', v: 0.05 }); break;
        case 'soft': tone({ f: 520, d: 0.07, type: 'sine', v: 0.05 }); break;
        case 'select':
          tone({ f: 660, d: 0.09, type: 'triangle', v: 0.07 });
          tone({ t: t + 0.06, f: 990, d: 0.14, type: 'triangle', v: 0.06, fx: 0.3 });
          break;
        case 'aim':
          tone({ f: 1250, slide: 900, d: 0.1, type: 'square', v: 0.025, lp: 2600 });
          noise({ d: 0.08, f: 3000, q: 2, v: 0.03 });
          break;
        case 'clear': tone({ f: 600, slide: 380, d: 0.1, type: 'triangle', v: 0.05 }); break;
        case 'lock':
          [0, 4, 7].forEach(function (s, j) { tone({ t: t + j * 0.05, f: 523 * Math.pow(2, s / 12), d: 0.25, type: 'triangle', v: 0.07, fx: 0.4 }); });
          noise({ d: 0.05, f: 2400, q: 1, v: 0.05 });
          break;
        case 'tick': tone({ f: 1500, d: 0.04, type: 'square', v: 0.02, lp: 3200 }); break;
        case 'deny':
          tone({ f: 240, d: 0.08, type: 'square', v: 0.03, lp: 900 }); tone({ t: t + 0.09, f: 200, d: 0.12, type: 'square', v: 0.03, lp: 900 });
          break;
        case 'hop':
          tone({ f: 330, slide: 620, d: 0.14, type: 'sine', v: 0.06, pan: pan });
          noise({ t: t + 0.42, d: 0.06, f: 900, q: 0.8, v: 0.05, pan: pan });
          break;
        case 'bonk':
          tone({ f: 210, slide: 120, d: 0.16, type: 'triangle', v: 0.14, pan: pan });
          tone({ f: 880, slide: 1320, d: 0.12, type: 'sine', v: 0.04, pan: pan, fx: 0.3 });
          noise({ d: 0.05, f: 1400, q: 1, v: 0.07, pan: pan });
          break;
        case 'bolt':
          noise({ d: 0.35, f: 5000, slide: 900, q: 0.6, v: 0.16, ft: 'highpass', pan: pan, fx: 0.4 });
          tone({ f: 1900, slide: 150, d: 0.22, type: 'sawtooth', v: 0.05, lp: 3000, pan: pan });
          tone({ t: t + 0.06, f: 90, slide: 40, d: 0.45, v: 0.24, pan: pan });
          noise({ t: t + 0.06, d: 0.5, f: 260, slide: 80, q: 0.7, v: 0.18, pan: pan });
          break;
        case 'crack':
          for (i = 0; i < 4; i++) noise({ t: t + i * 0.035 + Math.random() * 0.02, d: 0.05, f: 1200 + Math.random() * 1600, q: 2, v: 0.07, pan: pan });
          tone({ f: 140, slide: 90, d: 0.15, type: 'triangle', v: 0.06, pan: pan });
          break;
        case 'crumble':
          noise({ d: 0.9, f: 500, slide: 90, q: 0.6, v: 0.15, pan: pan });
          for (i = 0; i < 6; i++) noise({ t: t + 0.05 + i * 0.09 + Math.random() * 0.05, d: 0.07, f: 500 + Math.random() * 900, q: 1.4, v: 0.06, pan: pan });
          tone({ f: 70, slide: 38, d: 0.7, v: 0.16 });
          break;
        case 'rumble':
          noise({ d: 1.6, f: 140, mid: 300, slide: 60, q: 0.5, v: 0.22, a: 0.2 });
          tone({ f: 48, slide: 34, d: 1.5, v: 0.22, a: 0.15 });
          break;
        case 'warn':
          tone({ f: 587, d: 0.16, type: 'square', v: 0.03, lp: 1600 }); tone({ t: t + 0.18, f: 440, d: 0.22, type: 'square', v: 0.03, lp: 1600 });
          break;
        case 'fall':   // little "woooah" as a figure tumbles into the clouds
          tone({ f: 880, slide: 180, d: 1.1, type: 'triangle', v: 0.08, pan: pan, fx: 0.4 });
          tone({ f: 1320, slide: 260, d: 1.0, type: 'sine', v: 0.03, pan: pan, detune: 20 });
          noise({ t: t + 0.2, d: 1.0, f: 600, slide: 200, q: 0.8, v: 0.05, a: 0.3, pan: pan });
          break;
        case 'round':
          [0, 4, 7, 12].forEach(function (s, j) { tone({ t: t + j * 0.08, f: 523 * Math.pow(2, s / 12), d: 0.6, type: 'triangle', v: 0.07, fx: 0.6 }); });
          break;
        case 'win':
          [0, 4, 7, 12, 16, 19, 24].forEach(function (s, j) { tone({ t: t + j * 0.08, f: 392 * Math.pow(2, s / 12), d: 1.0, type: 'triangle', v: 0.07, fx: 0.7 }); });
          tone({ f: 98, d: 1.6, v: 0.12, a: 0.05 });
          break;
        case 'lose':
          [7, 4, 0, -5].forEach(function (s, j) { tone({ t: t + j * 0.14, f: 392 * Math.pow(2, s / 12), d: 0.45, type: 'triangle', v: 0.06, fx: 0.5 }); });
          break;
        case 'drive':   // diesel rev + tread/gravel crunch
          tone({ f: 55, slide: 85, d: 0.55, type: 'sawtooth', v: 0.07, lp: 320, pan: pan });
          noise({ d: 0.6, f: 900, q: 0.6, v: 0.05, a: 0.08, pan: pan });
          for (i = 0; i < 6; i++) noise({ t: t + 0.08 + i * 0.08, d: 0.04, f: 1800 + Math.random() * 800, q: 2, v: 0.025, pan: pan });
          break;
        case 'clank':
          tone({ f: 620, d: 0.25, type: 'square', v: 0.05, lp: 2400, pan: pan }); tone({ f: 931, d: 0.18, type: 'triangle', v: 0.05, pan: pan });
          noise({ d: 0.08, f: 3000, q: 1.5, v: 0.08, pan: pan });
          tone({ f: 140, slide: 80, d: 0.18, type: 'triangle', v: 0.12, pan: pan });
          break;
        case 'launch':  // whoosh + roar
          if (sub) { noise({ d: 0.5, f: 1400, slide: 400, q: 0.7, v: 0.05, pan: pan }); break; }
          noise({ d: 0.12, f: 600, q: 0.5, v: 0.16, pan: pan });
          noise({ d: 0.9, f: 500, mid: 2600, slide: 700, q: 0.6, v: 0.14, a: 0.03, pan: pan, fx: 0.3 });
          tone({ f: 70, slide: 40, d: 0.35, v: 0.14 });
          break;
        case 'whistle':
          tone({ f: 1900, slide: 520, d: 0.42, type: 'sine', v: 0.035, pan: pan, fx: 0.2 });
          break;
        case 'boom':
          noise({ d: 0.9, f: 1200, slide: 120, q: 0.5, v: 0.24, pan: pan, fx: 0.4 });
          tone({ f: 85, slide: 30, d: 0.7, v: 0.34, pan: pan });
          noise({ t: t + 0.05, d: 1.2, f: 260, slide: 60, q: 0.6, v: 0.16, pan: pan });
          break;
        case 'siren':
          for (i = 0; i < 2; i++) { tone({ t: t + i * 0.9, f: 520, slide: 880, d: 0.45, type: 'sawtooth', v: 0.035, lp: 1800, fx: 0.3 }); tone({ t: t + i * 0.9 + 0.45, f: 880, slide: 520, d: 0.45, type: 'sawtooth', v: 0.035, lp: 1800, fx: 0.3 }); }
          break;
        case 'join': tone({ f: 784, d: 0.12, type: 'triangle', v: 0.06 }); tone({ t: t + 0.08, f: 1175, d: 0.2, type: 'triangle', v: 0.05, fx: 0.4 }); break;
        case 'start':
          tone({ f: 392, slide: 784, d: 0.3, type: 'triangle', v: 0.08, fx: 0.4 });
          noise({ d: 0.5, f: 600, mid: 2400, slide: 900, q: 0.8, v: 0.05, a: 0.2 });
          break;
      }
    } catch (e) {}
  };

  /* ---------- music ---------- */
  var TR = {
    menu: { bpm: 84, root: 45, prog: [[0, 3, 7, 12], [-4, 0, 3, 8], [-2, 2, 5, 10], [-5, -1, 2, 7]], scale: [0, 2, 3, 7, 8],
      pad: 0.03, bass: 0.06, bassPat: [3, 0, 0, 1, 2, 0, 0, 0], pluck: 0.018, pluckP: 0.3, bell: 0.03, bellP: 0.08, hat: 0, kick: 0.07,
      snare: [0, 0, 0, 0, 1, 0, 0, 0.4], tom: [0, 0, 0, 0, 0, 0, 0.5, 0], drum: 0.05 },
    game: { bpm: 108, root: 43, prog: [[0, 3, 7, 12], [0, 3, 7, 12], [-4, 0, 3, 8], [-2, 2, 5, 10]], scale: [0, 2, 3, 7, 8],
      pad: 0.022, bass: 0.08, bassPat: [1, 0, 1, 1, 1, 0, 1, 1], pluck: 0.022, pluckP: 0.45, bell: 0.02, bellP: 0.04, hat: 0.018, kick: 0.1,
      snare: [0, 0.35, 0, 0.35, 1, 0.3, 0.6, 0.45], tom: [0.6, 0, 0, 0, 0, 0, 0, 0.5], drum: 0.06 }
  };

  A.setTrack = function (name, now) {
    if (!TR[name]) return;
    if (name === trackName && track && !now) return;
    trackName = name;
    if (!ac) return;
    var t = ac.currentTime;
    trackGain.gain.cancelScheduledValues(t);
    trackGain.gain.setValueAtTime(trackGain.gain.value, t);
    trackGain.gain.linearRampToValueAtTime(0.0001, t + (track ? 0.6 : 0.02));
    switchAt = t + (track ? 0.65 : 0.05);
  };

  function tick() {
    if (!ac || ac.state !== 'running') return;
    var now = ac.currentTime;
    if (switchAt) {
      if (now < switchAt) return;
      switchAt = 0; track = TR[trackName]; step = 0; nextT = now + 0.05;
      trackGain.gain.cancelScheduledValues(now);
      trackGain.gain.setValueAtTime(0.0001, now);
      trackGain.gain.linearRampToValueAtTime(duck, now + 1.0);
    }
    if (!track || !B.save.settings.music) { nextT = now + 0.05; return; }
    if (nextT < now - 0.2) nextT = now + 0.05;
    while (nextT < now + 0.12) { playStep(step, nextT); nextT += 60 / track.bpm / 2; step++; }
  }

  var MEL = [0, 2, 4, 2, 3, 4, 1, 0];
  function playStep(s, t) {
    var tr = track, sd = 60 / tr.bpm / 2, bar = Math.floor(s / 8), pos = s % 8;
    var ch = tr.prog[bar % tr.prog.length], R = tr.root, I = intensity;
    try {
      if (pos === 0 && tr.pad) {
        ch.forEach(function (n) {
          var f = mtof(R + 12 + n);
          tone({ bus: 'music', t: t, f: f, d: sd * 8 * 1.3, a: sd * 2.5, v: tr.pad, fx: 0.5 });
          tone({ bus: 'music', t: t, f: f, detune: 8, d: sd * 8 * 1.25, a: sd * 3, type: 'triangle', v: tr.pad * 0.4, lp: 1200, fx: 0.5 });
        });
      }
      if (tr.bass && tr.bassPat[pos]) {
        var bn = R + ch[0] - (ch[0] > 4 ? 12 : 0) - 12;
        tone({ bus: 'music', t: t, f: mtof(bn + (pos === 6 ? 7 : 0)), d: sd * tr.bassPat[pos] * 0.9, a: 0.008, type: 'triangle', v: tr.bass, lp: 500 });
      }
      if (tr.pluck && Math.random() < tr.pluckP) {
        var k = MEL[(pos + bar * 3) % 8], note = R + 24 + tr.scale[k % 5] + (Math.random() < 0.15 ? 12 : 0);
        tone({ bus: 'music', t: t, f: mtof(note), d: sd * 1.4, a: 0.003, type: 'triangle', v: tr.pluck, lp: 3200, fx: 0.35 });
      }
      if (tr.bell && Math.random() < tr.bellP) {
        var bf = mtof(R + 36 + tr.scale[Math.floor(Math.random() * 5)]);
        tone({ bus: 'music', t: t, f: bf, d: 1.8, a: 0.003, v: tr.bell, fx: 0.8 });
        tone({ bus: 'music', t: t, f: bf * 2.76, d: 0.7, a: 0.003, v: tr.bell * 0.22, fx: 0.8 });
      }
      if (tr.hat && pos % 2 === 1) noise({ bus: 'music', t: t, d: 0.04, f: 8000, ft: 'highpass', q: 0.7, v: tr.hat * (0.6 + I * 0.6) });
      if (tr.kick && pos % 4 === 0) tone({ bus: 'music', t: t, f: 120, slide: 45, d: 0.22, v: tr.kick });
      if (tr.snare && tr.snare[pos] && Math.random() < 0.5 + tr.snare[pos] * 0.6) {   // field snare
        var sv = tr.drum * tr.snare[pos] * (0.7 + I * 0.5);
        noise({ bus: 'music', t: t, d: 0.12, f: 2400, q: 0.7, v: sv, fx: 0.2 }); tone({ bus: 'music', t: t, f: 190, slide: 150, d: 0.07, type: 'triangle', v: sv * 0.6 });
        if (tr.snare[pos] < 0.5) noise({ bus: 'music', t: t + sd / 2, d: 0.06, f: 2600, q: 0.7, v: sv * 0.6 });
      }
      if (tr.tom && tr.tom[pos]) tone({ bus: 'music', t: t, f: 110, slide: 70, d: 0.3, v: tr.drum * tr.tom[pos] * 1.6 });
      if (I > 0.5 && pos % 2 === 0) tone({ bus: 'music', t: t, f: mtof(R + 12 + ch[1]), d: sd * 0.6, type: 'square', v: 0.012 * I, lp: 1800 });
    } catch (e) {}
  }
})(BF);

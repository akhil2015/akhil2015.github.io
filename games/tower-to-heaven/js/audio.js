/* Tower to Heaven: synthesized sound effects and layered ambient music (WebAudio, lookahead scheduler). */
(function (S) {
  'use strict';
  var A = S.audio = {};
  var ac = null, master, musicBus, sfxBus, trackGain, musicFx, sfxFx, noiseBuf, timer = null;
  var track = null, trackName = 'menu', nextT = 0, step = 0, switchAt = 0, intensity = 0, semi = 0, duck = 1;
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
      // shared reverb + echo, fed by per-bus sends so muting a bus also mutes its tails
      var conv = ac.createConvolver(); conv.buffer = impulse(2.8, 2.4);
      var revOut = ac.createGain(); revOut.gain.value = 0.32; conv.connect(revOut); revOut.connect(master);
      var dly = ac.createDelay(1.5); dly.delayTime.value = 0.375;
      var fb = ac.createGain(); fb.gain.value = 0.33;
      var dlp = ac.createBiquadFilter(); dlp.type = 'lowpass'; dlp.frequency.value = 2200;
      dly.connect(dlp); dlp.connect(fb); fb.connect(dly);
      var dOut = ac.createGain(); dOut.gain.value = 0.4; dlp.connect(dOut); dOut.connect(master); dOut.connect(conv);
      musicFx = ac.createGain(); sfxFx = ac.createGain();
      musicFx.connect(conv); musicFx.connect(dly); sfxFx.connect(conv); sfxFx.connect(dly);
      var len = ac.sampleRate * 2; noiseBuf = ac.createBuffer(1, len, ac.sampleRate);
      var nd = noiseBuf.getChannelData(0); for (var i = 0; i < len; i++) nd[i] = Math.random() * 2 - 1;
      A.apply();
      timer = setInterval(tick, 25);
    } catch (e) { ac = null; return false; }
    return true;
  }

  /* ---------- mobile unlock ----------
     iOS: the context must be resumed inside a trusted gesture (touchend/click, not pointerdown), it can drop
     to 'interrupted' after calls / app switches, and the ringer switch mutes Web Audio unless the page's audio
     session is 'playback'. We set navigator.audioSession where supported and, as a fallback, keep a tiny silent
     looping <audio> element playing (started from a gesture) so Web Audio is routed as media playback. */
  var silentEl = null;
  function silentURI() {
    var n = 4000, b = [], i;   // 0.5 s of 8-bit mono 8 kHz silence (short: no media notification on Android)
    function s(x) { for (var k = 0; k < x.length; k++) b.push(x.charCodeAt(k)); }
    function u32(v) { b.push(v & 255, (v >> 8) & 255, (v >> 16) & 255, (v >>> 24) & 255); }
    function u16(v) { b.push(v & 255, (v >> 8) & 255); }
    s('RIFF'); u32(36 + n); s('WAVEfmt '); u32(16); u16(1); u16(1); u32(8000); u32(8000); u16(1); u16(8); s('data'); u32(n);
    for (i = 0; i < n; i++) b.push(128);
    var str = ''; for (i = 0; i < b.length; i++) str += String.fromCharCode(b[i]);
    return 'data:audio/wav;base64,' + btoa(str);
  }
  function wantSound() { var st = S.save && S.save.settings; return !st || !!(st.music || st.sfx); }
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
  A.silentEl = function () { return silentEl; };
  function wakeAudio(gesture) {
    if (!ac || document.hidden) return;
    try { if (navigator.audioSession && navigator.audioSession.type !== 'playback') navigator.audioSession.type = 'playback'; } catch (e) {}
    if (ac.state !== 'running' && ac.state !== 'closed') {
      try { var p = ac.resume(); if (p && p.catch) p.catch(function () {}); } catch (e) {}
      if (gesture) {   // older iOS also wants a buffer started inside the gesture
        try { var b = ac.createBufferSource(); b.buffer = ac.createBuffer(1, 1, 22050); b.connect(ac.destination); b.start(0); } catch (e) {}
      }
    }
    if (gesture || silentEl) silentLoop(wantSound());   // the element was blessed by an earlier gesture, so replay is allowed
  }

  A.unlock = function () {
    var fresh = !ac;
    if (!init()) return;
    if (fresh) ac.onstatechange = function () { if (ac.state !== 'running' && !document.hidden) wakeAudio(false); };
    wakeAudio(true);
    if (!track && !switchAt) A.setTrack(trackName, true);
  };
  A.suspend = function () { silentLoop(false); try { if (ac && ac.state === 'running') ac.suspend(); } catch (e) {} };
  A.resume = function () { wakeAudio(false); };
  A.state = function () { return ac ? ac.state : 'none'; };
  A.apply = function () {
    if (silentEl || ac) silentLoop(wantSound());
    if (!ac) return;
    var st = S.save.settings, t = ac.currentTime;
    musicBus.gain.setTargetAtTime(st.music ? 0.55 : 0, t, 0.05);
    musicFx.gain.setTargetAtTime(st.music ? 1 : 0, t, 0.05);
    sfxBus.gain.setTargetAtTime(st.sfx ? 0.9 : 0, t, 0.02);
    sfxFx.gain.setTargetAtTime(st.sfx ? 1 : 0, t, 0.02);
  };
  A.setSemi = function (s) { semi = ((s + 5) % 12 + 12) % 12 - 5; };
  A.setIntensity = function (v) { intensity = S.clamp(v, 0, 1); };
  A.duck = function (on) {
    duck = on ? 0.35 : 1;
    if (ac && !switchAt) trackGain.gain.setTargetAtTime(duck, ac.currentTime, 0.3);
  };

  /* ---------- voices ---------- */
  function out(node, bus, fx, pan) {
    var o = node;
    if (pan && ac.createStereoPanner) { var p = ac.createStereoPanner(); p.pan.value = S.clamp(pan, -1, 1); node.connect(p); o = p; }
    o.connect(bus === 'music' ? trackGain : sfxBus);
    if (fx) { var s = ac.createGain(); s.gain.value = fx; o.connect(s); s.connect(bus === 'music' ? musicFx : sfxFx); }
  }
  /* o: {f, t, d, type, v, a, slide, lp, q, bus, fx, pan, detune} */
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
  /* o: {t, d, v, f, q, ft, slide, a, bus, fx, pan, mid} */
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

  var PENT = [0, 2, 4, 7, 9];
  A.sfx = function (name, arg) {
    if (!ac || !S.save.settings.sfx || ac.state !== 'running') return;
    try {
      var t = ac.currentTime, p = Math.pow(2, semi / 12), i, k;
      switch (name) {
        case 'land':
          tone({ f: 170 * p, slide: 70 * p, d: 0.16, v: 0.22 });
          noise({ d: 0.05, f: 1800, q: 0.8, v: 0.05 });
          tone({ f: (300 + Math.min(arg || 0, 40) * 4) * p, d: 0.1, type: 'triangle', v: 0.04 });
          break;
        case 'cut':
          noise({ d: 0.22, f: 2800, slide: 500, q: 1.2, v: 0.13 });
          tone({ f: 120 * p, slide: 55 * p, d: 0.2, type: 'square', v: 0.035, lp: 600 });
          break;
        case 'perfect':
          k = Math.min((arg || 1) - 1, 14);
          var f = 523.25 * p * Math.pow(2, (Math.floor(k / 5) * 12 + PENT[k % 5]) / 12);
          tone({ f: f, d: 0.55, type: 'triangle', v: 0.13, fx: 0.5 });
          tone({ f: f * 2, d: 0.35, v: 0.045, fx: 0.5 });
          tone({ f: f * 3.01, d: 0.18, v: 0.02 });
          break;
        case 'widen':
          [0, 4, 7, 12].forEach(function (s, j) { tone({ t: t + j * 0.06, f: 659 * p * Math.pow(2, s / 12), d: 0.4, type: 'triangle', v: 0.07, fx: 0.6 }); });
          break;
        case 'near':
          tone({ f: 62, slide: 48, d: 0.6, v: 0.3 });
          tone({ t: t + 0.22, f: 58, slide: 44, d: 0.5, v: 0.22 });
          noise({ d: 0.7, f: 300, mid: 900, slide: 200, q: 0.7, v: 0.05, a: 0.2 });
          break;
        case 'over':
          tone({ f: 150, slide: 36, d: 1.2, type: 'sawtooth', v: 0.1, lp: 700 });
          noise({ d: 1.4, f: 420, slide: 70, q: 0.6, v: 0.2, a: 0.02 });
          tone({ t: t + 0.18, f: 92, slide: 42, d: 0.9, type: 'square', v: 0.035, lp: 380 });
          for (i = 0; i < 5; i++) noise({ t: t + 0.25 + i * 0.13 + Math.random() * 0.05, d: 0.12, f: 600 + Math.random() * 600, q: 1.5, v: 0.08 });
          break;
        case 'coin':
          tone({ f: 1318 * p, d: 0.08, type: 'square', v: 0.025, lp: 3200 });
          tone({ t: t + 0.07, f: 1760 * p, d: 0.22, type: 'square', v: 0.025, lp: 3200 });
          break;
        case 'click':
          tone({ f: 880, slide: 660, d: 0.06, type: 'triangle', v: 0.05 });
          break;
        case 'deny':
          tone({ f: 220, d: 0.09, type: 'square', v: 0.03, lp: 900 }); tone({ t: t + 0.1, f: 196, d: 0.14, type: 'square', v: 0.03, lp: 900 });
          break;
        case 'start':
          tone({ f: 523 * p, slide: 784 * p, d: 0.2, type: 'triangle', v: 0.08, fx: 0.4 });
          break;
        case 'milestone':
          [0, 4, 7, 12, 16].forEach(function (s, j) { tone({ t: t + j * 0.09, f: 392 * p * Math.pow(2, s / 12), d: 1.1, type: 'triangle', v: 0.07, fx: 0.7 }); });
          tone({ f: 98 * p, d: 1.6, v: 0.12, a: 0.05 });
          break;
        case 'mission':
          [0, 7, 12, 19].forEach(function (s, j) { tone({ t: t + j * 0.07, f: 784 * p * Math.pow(2, s / 12), d: 0.5, type: 'sine', v: 0.06, fx: 0.6 }); });
          break;
        case 'unlock':
          for (i = 0; i < 7; i++) tone({ t: t + i * 0.06, f: 523 * p * Math.pow(2, (Math.floor(i / 5) * 12 + PENT[i % 5]) / 12), d: 0.6, type: 'triangle', v: 0.06, fx: 0.7 });
          break;
        case 'gust':
          noise({ d: 1.9, f: 260, mid: 1100, slide: 220, q: 0.9, v: 0.16, a: 0.7, pan: (arg || 0) * 0.7, fx: 0.2 });
          noise({ d: 1.6, f: 500, mid: 1800, slide: 400, q: 3, v: 0.04, a: 0.6, pan: (arg || 0) * 0.7 });
          break;
        case 'wind':
          noise({ d: 2.4, f: 200, mid: 700, slide: 180, q: 0.8, v: 0.1, a: 1 });
          tone({ f: 196, slide: 147, d: 1.4, v: 0.05, fx: 0.5 });
          break;
        case 'weathered':
          tone({ f: 587 * p, d: 0.25, type: 'triangle', v: 0.05, fx: 0.4 }); tone({ t: t + 0.08, f: 880 * p, d: 0.35, type: 'triangle', v: 0.05, fx: 0.4 });
          break;
      }
    } catch (e) {}
  };

  /* ---------- music ---------- */
  var TR = {
    menu: { bpm: 64, root: 50, prog: [[0, 4, 7, 11], [5, 9, 12, 16], [9, 12, 16, 19], [7, 11, 14, 17]], scale: [0, 2, 4, 7, 9],
      pad: 0.035, bass: 0.05, bassPat: [3, 0, 0, 0, 0, 0, 0, 0], arp: 0, bell: 0.05, bellP: 0.18, hat: 0, kick: 0 },
    zen: { bpm: 52, root: 48, prog: [[0, 7, 11, 16], [5, 9, 16, 19], [-3, 7, 12, 16], [2, 9, 14, 17]], scale: [0, 2, 4, 7, 9],
      pad: 0.04, bass: 0.04, bassPat: [6, 0, 0, 0, 0, 0, 0, 0], arp: 0, bell: 0.055, bellP: 0.2, hat: 0, kick: 0 },
    classic: { bpm: 80, root: 45, prog: [[0, 3, 7, 12], [-4, 0, 3, 8], [3, 7, 10, 15], [-2, 2, 5, 10]], scale: [0, 3, 5, 7, 10],
      pad: 0.03, bass: 0.07, bassPat: [3, 0, 0, 0, 2, 0, 1, 0], arp: 0.035, arpAt: 0.12, bell: 0.035, bellP: 0.06, hat: 0.025, hatAt: 0.5, kick: 0.08, kickAt: 0.75 },
    gale: { bpm: 100, root: 43, prog: [[0, 3, 7], [-2, 2, 5], [-4, -1, 3], [-2, 2, 5]], scale: [0, 3, 5, 7, 10],
      pad: 0.026, bass: 0.08, bassPat: [1, 1, 1, 1, 1, 1, 1, 1], arp: 0.03, arpAt: 0, bell: 0, bellP: 0, hat: 0.03, hatAt: 0, kick: 0.11, kickAt: 0 }
  };
  var ARP = [0, 2, 4, 1, 3, 5, 2, 4];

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
      trackGain.gain.linearRampToValueAtTime(duck, now + 1.2);
    }
    if (!track || !S.save.settings.music) { nextT = now + 0.05; return; }
    if (nextT < now - 0.2) nextT = now + 0.05;
    while (nextT < now + 0.12) { playStep(step, nextT); nextT += 60 / track.bpm / 2; step++; }
  }

  function playStep(s, t) {
    var tr = track, sd = 60 / tr.bpm / 2, bar = Math.floor(s / 8), pos = s % 8;
    var ch = tr.prog[bar % tr.prog.length], R = tr.root + semi, I = intensity;
    try {
      if (pos === 0 && tr.pad) {
        ch.forEach(function (n) {
          var f = mtof(R + 12 + n);
          tone({ bus: 'music', t: t, f: f, d: sd * 8 * 1.35, a: sd * 3, v: tr.pad, fx: 0.6 });
          tone({ bus: 'music', t: t, f: f, detune: 7, d: sd * 8 * 1.3, a: sd * 3.5, type: 'triangle', v: tr.pad * 0.45, lp: 1000, fx: 0.6 });
        });
      }
      if (tr.bass && tr.bassPat[pos]) {
        var bn = R + ch[0] - (ch[0] > 4 ? 12 : 0);
        tone({ bus: 'music', t: t, f: mtof(bn), d: sd * tr.bassPat[pos] * 0.95, a: 0.01, type: 'triangle', v: tr.bass, lp: 420 });
      }
      if (tr.arp && I >= tr.arpAt) {
        var k = ARP[(pos + bar * 3) % 8], note = R + 24 + tr.scale[k % 5] + (k >= 5 ? 12 : 0);
        tone({ bus: 'music', t: t, f: mtof(note), d: sd * 1.6, a: 0.004, type: 'triangle', v: tr.arp * (0.6 + 0.4 * Math.min(1, I * 2)), lp: 2600, fx: 0.45 });
      }
      if (tr.bell && Math.random() < tr.bellP) {
        var bnote = R + 36 + tr.scale[Math.floor(Math.random() * 5)], bf = mtof(bnote);
        tone({ bus: 'music', t: t, f: bf, d: 2.4, a: 0.004, v: tr.bell, fx: 0.85 });
        tone({ bus: 'music', t: t, f: bf * 2.76, d: 0.9, a: 0.004, v: tr.bell * 0.25, fx: 0.85 });
      }
      if (tr.hat && I >= tr.hatAt && pos % 2 === 1) noise({ bus: 'music', t: t, d: 0.05, f: 7500, ft: 'highpass', q: 0.7, v: tr.hat });
      if (tr.kick && I >= tr.kickAt && pos % 4 === 0) tone({ bus: 'music', t: t, f: 110, slide: 42, d: 0.26, v: tr.kick });
    } catch (e) {}
  }
})(SS);

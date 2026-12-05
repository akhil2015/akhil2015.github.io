/* Umbra: procedural Web Audio - impacts by weight, whooshes, crowd bed + roars, bell, tense music bed.
   Mobile unlock follows the studio pattern (audioSession 'playback', capture-phase gesture resume,
   1-sample buffer, silent looping <audio>, onstatechange recovery, pageshow resume). */
(function () {
  'use strict';
  var MMA = window.MMA = window.MMA || {};
  var A = MMA.audio = {};
  var ac = null, master, sfxBus, musicBus, crowdGain, crowdF, noiseBuf, verb, timer = null;
  var muted = false;
  try { muted = localStorage.getItem('mma.mute') === '1'; } catch (e) {}
  var music = false, nextT = 0, step = 0, tension = 0;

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
      master = ac.createGain(); master.gain.value = muted ? 0 : 0.9;
      var comp = ac.createDynamicsCompressor(); comp.threshold.value = -12; comp.ratio.value = 5; comp.attack.value = 0.003; comp.release.value = 0.25;
      master.connect(comp); comp.connect(ac.destination);
      sfxBus = ac.createGain(); sfxBus.gain.value = 1; sfxBus.connect(master);
      musicBus = ac.createGain(); musicBus.gain.value = 0.5; musicBus.connect(master);
      verb = ac.createConvolver(); verb.buffer = impulse(2.2, 2.6);
      var vo = ac.createGain(); vo.gain.value = 0.28; verb.connect(vo); vo.connect(master);
      var len = ac.sampleRate * 2; noiseBuf = ac.createBuffer(1, len, ac.sampleRate);
      var nd = noiseBuf.getChannelData(0); for (var i = 0; i < len; i++) nd[i] = Math.random() * 2 - 1;
      // crowd bed: filtered looping noise with a slow murmur
      var src = ac.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
      crowdF = ac.createBiquadFilter(); crowdF.type = 'bandpass'; crowdF.frequency.value = 700; crowdF.Q.value = 0.6;
      crowdGain = ac.createGain(); crowdGain.gain.value = 0.0;
      src.connect(crowdF); crowdF.connect(crowdGain); crowdGain.connect(master);
      var cs = ac.createGain(); cs.gain.value = 0.3; crowdGain.connect(cs); cs.connect(verb);
      src.start();
      timer = setInterval(tick, 25);
    } catch (e) { ac = null; return false; }
    return true;
  }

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
    if (silentEl || ac) silentLoop(!muted);
  };

  /* ---------- voices ---------- */
  function tone(o) {
    var t0 = o.t || ac.currentTime, d = o.d, a = o.a || 0.004, v = o.v || 0.1;
    var osc = ac.createOscillator(); osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(o.f, t0);
    if (o.slide) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.slide), t0 + d);
    var g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(v, t0 + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + Math.max(d, a + 0.02));
    var n = osc;
    if (o.lp) { var f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.lp; osc.connect(f); n = f; }
    n.connect(g); g.connect(o.bus || sfxBus);
    if (o.fx) { var s = ac.createGain(); s.gain.value = o.fx; g.connect(s); s.connect(verb); }
    osc.start(t0); osc.stop(t0 + d + 0.05);
  }
  function noise(o) {
    var t0 = o.t || ac.currentTime, d = o.d, a = o.a || 0.003, v = o.v || 0.1;
    var src = ac.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
    var f = ac.createBiquadFilter(); f.type = o.ft || 'bandpass'; f.Q.value = o.q || 1;
    f.frequency.setValueAtTime(o.f, t0);
    if (o.mid) { f.frequency.exponentialRampToValueAtTime(o.mid, t0 + d * 0.45); f.frequency.exponentialRampToValueAtTime(o.slide || o.f, t0 + d); }
    else if (o.slide) f.frequency.exponentialRampToValueAtTime(o.slide, t0 + d);
    var g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(v, t0 + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + Math.max(d, a + 0.02));
    src.connect(f); f.connect(g); g.connect(o.bus || sfxBus);
    if (o.fx) { var s = ac.createGain(); s.gain.value = o.fx; g.connect(s); s.connect(verb); }
    src.start(t0, Math.random() * 1.5); src.stop(t0 + d + 0.05);
  }
  var roarLvl = 0;
  function roar(amount, dur) {
    if (!ac) return;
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
    if (!ac) return;
    crowdGain.gain.setTargetAtTime(on ? 0.05 : 0, ac.currentTime, 0.6);
  };

  A.sfx = function (name, o) {
    if (!ac || muted || ac.state !== 'running') return;
    o = o || {};
    try {
      var t = ac.currentTime, hv = o.hv || 0, i;
      switch (name) {
        case 'swing':
          var heavy = o.heavy ? 1 : 0;
          noise({ d: 0.16 + heavy * 0.1, f: 500, mid: 1800 + heavy * 600, slide: 600, q: 1.4, v: 0.05 + heavy * 0.04 });
          break;
        case 'whiff':
          noise({ d: 0.12, f: 1400, slide: 400, q: 1.1, v: 0.03 });
          break;
        case 'hit':
          // weight: 0 light, 1 medium, 2+ heavy; body shots are deader, head shots snappier
          var body = o.z === 1, leg = o.z === 2;
          noise({ d: 0.05 + hv * 0.02, f: body ? 900 : leg ? 1300 : 1800, q: 0.9, v: 0.22 + hv * 0.09 });     // slap
          tone({ f: (body ? 120 : 160) - hv * 18, slide: 40, d: 0.14 + hv * 0.08, v: 0.35 + hv * 0.15 });     // thud
          if (hv >= 1) tone({ f: 70, slide: 32, d: 0.3 + hv * 0.1, v: 0.3 + hv * 0.1, fx: 0.25 });
          if (hv >= 2) noise({ d: 0.35, f: 300, slide: 90, q: 0.7, v: 0.2, fx: 0.4 });
          if (o.ctr) tone({ t: t + 0.01, f: 900, slide: 300, d: 0.08, type: 'triangle', v: 0.05 });
          roar(0.1 + hv * 0.18, 0.7 + hv * 0.4);
          break;
        case 'block':
          noise({ d: 0.07, f: 450, q: 0.8, v: 0.18, ft: 'lowpass' });
          tone({ f: 210, slide: 120, d: 0.08, v: 0.12 });
          break;
        case 'step':
          noise({ d: 0.04, f: 260, q: 0.9, v: 0.035, ft: 'lowpass' });
          break;
        case 'grab':
          noise({ d: 0.18, f: 600, mid: 900, slide: 400, q: 0.6, v: 0.07 });
          break;
        case 'slam':
          tone({ f: 85, slide: 30, d: 0.5, v: 0.6, fx: 0.4 });
          noise({ d: 0.35, f: 250, slide: 70, q: 0.6, v: 0.35, ft: 'lowpass' });
          roar(0.55, 1.8);
          break;
        case 'kd':
          tone({ f: 75, slide: 28, d: 0.7, v: 0.6, fx: 0.5 });
          noise({ d: 0.5, f: 260, slide: 60, q: 0.6, v: 0.35, ft: 'lowpass', fx: 0.3 });
          roar(1, 3.2);
          break;
        case 'ko':
          tone({ f: 60, slide: 22, d: 1.4, v: 0.75, fx: 0.7 });
          tone({ f: 120, slide: 40, d: 0.9, type: 'triangle', v: 0.2, fx: 0.6 });
          noise({ d: 1.2, f: 400, slide: 60, q: 0.5, v: 0.3, fx: 0.6 });
          roar(1.4, 5);
          break;
        case 'bell':
          var n = o.n || 1;
          for (i = 0; i < n; i++) {
            var tb = t + i * 0.32;
            tone({ t: tb, f: 1150, d: 1.6, v: 0.13, fx: 0.6 }); tone({ t: tb, f: 2690, d: 0.9, v: 0.06, fx: 0.6 });
            tone({ t: tb, f: 3820, d: 0.5, v: 0.03, fx: 0.5 }); noise({ t: tb, d: 0.03, f: 5000, q: 1, v: 0.08 });
          }
          break;
        case 'roar': roar(o.v || 0.8, o.d || 2.5); break;
        case 'click':
          tone({ f: 660, slide: 520, d: 0.05, type: 'triangle', v: 0.05 });
          break;
        case 'intro':
          tone({ f: 55, slide: 50, d: 2.2, type: 'sawtooth', v: 0.08, lp: 300, fx: 0.4 });
          noise({ d: 2, f: 200, mid: 900, slide: 300, q: 0.7, v: 0.06, a: 1.2 });
          break;
      }
    } catch (e) {}
  };

  /* ---------- music: low, tense bed (drone + heartbeat pulse + taiko accents) ---------- */
  A.music = function (on) { music = !!on; if (ac && on) { nextT = ac.currentTime + 0.1; } };
  A.tension = function (v) { tension = Math.max(0, Math.min(1, v)); };
  var BPM = 96;
  function tick() {
    if (!ac || ac.state !== 'running') return;
    var now = ac.currentTime;
    if (!music || muted) { nextT = now + 0.05; return; }
    if (nextT < now - 0.2) nextT = now + 0.05;
    while (nextT < now + 0.15) { playStep(step, nextT); nextT += 60 / BPM / 2; step++; }
  }
  var ROOTS = [38, 38, 41, 36];
  function mtof(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  function playStep(s, t) {
    var sd = 60 / BPM / 2, bar = Math.floor(s / 8), pos = s % 8, root = ROOTS[bar % 4];
    try {
      if (pos === 0) {
        tone({ bus: musicBus, t: t, f: mtof(root), d: sd * 8.5, a: sd * 2, type: 'sawtooth', v: 0.05, lp: 220 });
        tone({ bus: musicBus, t: t, f: mtof(root + 7), d: sd * 8.5, a: sd * 3, type: 'sawtooth', v: 0.025, lp: 300 });
        if (bar % 2 === 1) tone({ bus: musicBus, t: t, f: mtof(root + 15), d: sd * 6, a: sd * 2, type: 'triangle', v: 0.018, lp: 900, fx: 0.5 });
      }
      // heartbeat kick
      if (pos === 0 || pos === 1 && tension > 0.3 || pos === 4) tone({ bus: musicBus, t: t, f: 95, slide: 38, d: 0.22, v: pos === 1 ? 0.12 : 0.2 });
      // taiko-ish accent
      if (pos === 6 && (bar % 2 === 1 || tension > 0.5)) { tone({ bus: musicBus, t: t, f: 140, slide: 70, d: 0.3, v: 0.1 }); noise({ bus: musicBus, t: t, d: 0.08, f: 700, q: 0.8, v: 0.05 }); }
      if (tension > 0.2 && pos % 2 === 1) noise({ bus: musicBus, t: t, d: 0.03, f: 8000, ft: 'highpass', q: 0.7, v: 0.012 + tension * 0.012 });
    } catch (e) {}
  }
})();

/* Heat Trail — core: storage, helpers, audio, music */
window.HT = {};
(function (HT) {
  const store = {
    get(k, d) { try { const v = localStorage.getItem('ht.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('ht.' + k, JSON.stringify(v)); } catch (e) {} }
  };
  HT.store = store;
  HT.rand = (a, b) => a + Math.random() * (b - a);
  HT.clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  HT.fmt = n => '$' + Math.round(n).toLocaleString('en-US');
  HT.mulberry = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  HT.angTo = (a, b) => { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };

  HT.settings = Object.assign({ music: true, sfx: true, haptics: true }, store.get('settings', {}));
  HT.settings.quality = 'high';   // always full graphics: no quality setting
  HT.saveSettings = () => store.set('settings', HT.settings);
  HT.save = Object.assign({ open: 1, stars: [], best: 0, skin: 0, tut: false, cash: 0 }, store.get('save', {}));
  HT.persist = () => store.set('save', HT.save);
  HT.totalStars = () => HT.save.stars.reduce((a, b) => a + (b || 0), 0);
  HT.buzz = ms => { if (!HT.settings.haptics) return; try { navigator.vibrate && navigator.vibrate(ms); } catch (e) {} };

  HT.LEVELS = [
    { name: 'Downtown', theme: 'downtown', blurb: 'Wide streets. Learn the trade.', nx: 5, nz: 8, cut: 0, goal: 5, pat: 0, seed: 11 },
    { name: 'Harbor Row', theme: 'harbor', blurb: 'A few roads closed for repairs.', nx: 5, nz: 8, cut: 5, goal: 6, pat: 1, seed: 23 },
    { name: 'Old Town', theme: 'oldtown', blurb: 'Crooked lanes and dead ends.', nx: 6, nz: 8, cut: 9, goal: 7, pat: 1, seed: 37 },
    { name: 'Night Market', theme: 'market', blurb: 'Tight blocks, two patrols.', nx: 5, nz: 7, cut: 9, goal: 7, pat: 2, seed: 41 },
    { name: 'Uptown', theme: 'uptown', blurb: 'Bigger map, longer runs.', nx: 6, nz: 9, cut: 13, goal: 8, pat: 2, seed: 53 },
    { name: 'The Docks', theme: 'docks', blurb: 'Small and crowded. Fast hands.', nx: 4, nz: 7, cut: 5, goal: 8, pat: 2, seed: 67 },
    { name: 'The Projects', theme: 'projects', blurb: 'A maze of closed streets.', nx: 6, nz: 9, cut: 17, goal: 9, pat: 3, seed: 71 },
    { name: 'Financial District', theme: 'financial', blurb: 'Three patrols from the start.', nx: 5, nz: 8, cut: 14, goal: 10, pat: 3, seed: 83 },
    { name: 'Bridges', theme: 'bridges', blurb: 'Long, narrow and watched.', nx: 6, nz: 10, cut: 20, goal: 10, pat: 3, seed: 97 },
    { name: 'Kingpin', theme: 'kingpin', blurb: 'The last job. Everything at once.', nx: 6, nz: 10, cut: 22, goal: 12, pat: 4, seed: 101 }
  ];
  HT.LEVELS.forEach((L, i) => { L.par = Math.round(L.goal * 3.6 + 10); L.cash = L.goal * 200; L.quick = Math.max(1.8, 2.4 - i * .06); L.base = 3.9 + i * .05; });
  HT.ENDLESS = { name: 'Endless heat', blurb: 'No safehouse. No end.', nx: 5, nz: 8, cut: 6, goal: Infinity, pat: 1, seed: 0, quick: 2.2, base: 3.9 };

  HT.SKINS = [
    { name: 'Sodium Gold', body: '#ffc23d', stars: 0 },
    { name: 'Getaway Red', body: '#e8322f', stars: 3 },
    { name: 'Ice Cyan', body: '#3fd6f0', stars: 6 },
    { name: 'Acid Lime', body: '#a6f03f', stars: 10 },
    { name: 'Midnight Violet', body: '#8a4dff', stars: 14 },
    { name: 'Chrome', body: '#d9dee8', stars: 18, metal: true },
    { name: 'Blackout', body: '#15171c', stars: 24, neon: '#ff3d8b' },
    { name: 'Kingpin Gold', body: '#e0b040', stars: 30, metal: true, neon: '#ffe08a' }
  ];

  /* ---------------- audio ---------------- */
  const A = HT.audio = { ctx: null };
  A.init = function () {
    if (A.ctx) { if (A.ctx.state === 'suspended') A.ctx.resume(); return; }
    try {
      const C = window.AudioContext || window.webkitAudioContext; A.ctx = new C();
      A.master = A.ctx.createGain(); A.master.gain.value = .9; A.master.connect(A.ctx.destination);
      A.sfx = A.ctx.createGain(); A.sfx.connect(A.master);
      A.mus = A.ctx.createGain(); A.mus.connect(A.master);
      const len = A.ctx.sampleRate, buf = A.ctx.createBuffer(1, len, A.ctx.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      A.noise = buf; A.apply();
      if (A.wantMusic) A.startMusic(A.wantMusic);
    } catch (e) { A.ctx = null; }
  };
  A.apply = () => { if (!A.ctx) return; A.sfx.gain.value = HT.settings.sfx ? 1 : 0; A.mus.gain.value = HT.settings.music ? .42 : 0; };
  A.tone = (f, dur, type, vol, slide, delay) => {
    if (!A.ctx || !HT.settings.sfx) return;
    const o = A.ctx.createOscillator(), g = A.ctx.createGain(), t0 = A.ctx.currentTime + (delay || 0);
    o.type = type || 'sine'; o.frequency.setValueAtTime(f, t0); if (slide) o.frequency.exponentialRampToValueAtTime(slide, t0 + dur);
    g.gain.setValueAtTime(vol || .1, t0); g.gain.exponentialRampToValueAtTime(.0001, t0 + dur);
    o.connect(g).connect(A.sfx); o.start(t0); o.stop(t0 + dur + .02);
  };
  A.hit = (dur, vol, freq, ftype, t0, dest) => {
    if (!A.ctx) return;
    const s = A.ctx.createBufferSource(), f = A.ctx.createBiquadFilter(), g = A.ctx.createGain();
    s.buffer = A.noise; f.type = ftype || 'highpass'; f.frequency.value = freq || 6000;
    t0 = t0 || A.ctx.currentTime; g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(.0001, t0 + dur);
    s.connect(f).connect(g).connect(dest || A.sfx); s.start(t0, Math.random() * .5); s.stop(t0 + dur + .02);
  };
  A.voice = (f, t0, dur, type, vol, cutoff, dest) => {
    const o = A.ctx.createOscillator(), g = A.ctx.createGain(), fl = A.ctx.createBiquadFilter();
    o.type = type; o.frequency.value = f; fl.type = 'lowpass'; fl.frequency.value = cutoff || 2000;
    g.gain.setValueAtTime(.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + .01); g.gain.exponentialRampToValueAtTime(.0001, t0 + dur);
    o.connect(fl).connect(g).connect(dest || A.mus); o.start(t0); o.stop(t0 + dur + .02);
  };
  A.siren = (secs) => { if (!A.ctx || !HT.settings.sfx) return; for (let k = 0; k < secs * 4; k++) A.tone(k % 2 ? 640 : 900, .24, 'sawtooth', .05, null, k * .25); };
  A.radio = () => { if (!A.ctx || !HT.settings.sfx) return; A.hit(.18, .12, 1800, 'bandpass'); A.tone(1400, .05, 'square', .04, null, .02); A.tone(1100, .05, 'square', .04, null, .1); };

  /* music: dark synth loop, layers follow heat */
  const ROOTS = [55, 43.65, 65.41, 49];
  A.layer = 1; A.seqTimer = null;
  A.startMusic = function (mode) {
    A.wantMusic = mode; A.mode = mode;
    if (!A.ctx) return;
    if (A.seqTimer) return;
    A.step = 0; A.next = A.ctx.currentTime + .08;
    A.seqTimer = setInterval(A.schedule, 25);
  };
  A.stopMusic = function () { A.wantMusic = null; if (A.seqTimer) { clearInterval(A.seqTimer); A.seqTimer = null; } };
  A.schedule = function () {
    if (!A.ctx) return;
    const spb = 60 / (A.mode === 'title' ? 96 : 108) / 4;
    while (A.next < A.ctx.currentTime + .12) { A.play(A.step, A.next); A.next += spb; A.step = (A.step + 1) % 64; }
  };
  A.play = function (s, t) {
    const lay = A.mode === 'title' ? 3 : A.layer, root = ROOTS[Math.floor(s / 16) % 4];
    if (s % 4 === 0) { const o = A.ctx.createOscillator(), g = A.ctx.createGain(); o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(42, t + .14); g.gain.setValueAtTime(.55, t); g.gain.exponentialRampToValueAtTime(.0001, t + .2); o.connect(g).connect(A.mus); o.start(t); o.stop(t + .22); }
    if (s % 2 === 0) A.voice(root * (s % 8 === 6 ? 2 : 1), t, .16, 'sawtooth', .16, 520);
    if (lay >= 2 && s % 2 === 1) A.hit(.04, .08, 8000, 'highpass', t, A.mus);
    if (lay >= 2 && s % 8 === 4) A.hit(.16, .18, 1600, 'bandpass', t, A.mus);
    if (lay >= 3 && s % 2 === 0) { const ch = [4, 4 * 1.189, 4 * 1.498, 8, 4 * 1.498, 4 * 1.189]; A.voice(root * ch[(s / 2) % 6], t, .12, 'square', .035, 2600); }
    if (lay >= 4 && s % 16 === 0) A.voice(root * 8, t, 1.6, 'triangle', .05, 1800);
  };
  A.setLayer = n => { A.layer = n; };

  /* engine hum */
  A.engineOn = function () {
    if (!A.ctx || A.eng) return;
    const o = A.ctx.createOscillator(), o2 = A.ctx.createOscillator(), f = A.ctx.createBiquadFilter(), g = A.ctx.createGain();
    o.type = 'sawtooth'; o2.type = 'square'; o.frequency.value = 52; o2.frequency.value = 26; f.type = 'lowpass'; f.frequency.value = 380; g.gain.value = 0;
    o.connect(f); o2.connect(f); f.connect(g).connect(A.sfx); o.start(); o2.start();
    g.gain.linearRampToValueAtTime(.05, A.ctx.currentTime + .3);
    A.eng = { o, o2, f, g };
  };
  A.engineSet = function (speed, boost) {
    if (!A.eng) return; const t = A.ctx.currentTime;
    A.eng.o.frequency.setTargetAtTime(40 + speed * 9 + (boost ? 40 : 0), t, .08);
    A.eng.o2.frequency.setTargetAtTime(20 + speed * 4.5 + (boost ? 20 : 0), t, .08);
    A.eng.f.frequency.setTargetAtTime(boost ? 900 : 380, t, .1);
  };
  A.engineOff = function () {
    if (!A.eng) return; const e = A.eng, t = A.ctx.currentTime; A.eng = null;
    e.g.gain.setTargetAtTime(0, t, .08); setTimeout(() => { try { e.o.stop(); e.o2.stop(); } catch (_) {} }, 400);
  };
})(window.HT);

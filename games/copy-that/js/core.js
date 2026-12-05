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
  HT.save = Object.assign({ open: 1, stars: [], best: 0, skin: 0, model: 0, tut: false, cash: 0 }, store.get('save', {}));
  HT.persist = () => store.set('save', HT.save);
  HT.totalStars = () => HT.save.stars.reduce((a, b) => a + (b || 0), 0);
  HT.buzz = ms => { if (!HT.settings.haptics) return; try { navigator.vibrate && navigator.vibrate(ms); } catch (e) {} };

  HT.LEVELS = [
    { name: 'New York', theme: 'downtown', blurb: 'Wide avenues. Learn the trade.', nx: 5, nz: 8, cut: 0, goal: 5, pat: 0, seed: 11 },
    { name: 'Mumbai', theme: 'harbor', blurb: 'Monsoon roadworks by the sea.', nx: 5, nz: 8, cut: 5, goal: 6, pat: 1, seed: 23 },
    { name: 'Paris', theme: 'oldtown', blurb: 'Crooked rues and dead ends.', nx: 6, nz: 8, cut: 9, goal: 7, pat: 1, seed: 37 },
    { name: 'Delhi', theme: 'market', blurb: 'Tight bazaars, two patrols.', nx: 5, nz: 7, cut: 9, goal: 7, pat: 2, seed: 41 },
    { name: 'London', theme: 'uptown', blurb: 'Bigger map, longer runs.', nx: 6, nz: 9, cut: 13, goal: 8, pat: 2, seed: 53 },
    { name: 'Kolkata', theme: 'docks', blurb: 'Small and crowded. Fast hands.', nx: 4, nz: 7, cut: 5, goal: 8, pat: 2, seed: 67 },
    { name: 'Berlin', theme: 'projects', blurb: 'A maze of closed streets.', nx: 6, nz: 9, cut: 17, goal: 9, pat: 3, seed: 71 },
    { name: 'Tokyo', theme: 'financial', blurb: 'Neon maze. Three patrols from the start.', nx: 5, nz: 8, cut: 14, goal: 10, pat: 3, seed: 83 },
    { name: 'San Francisco', theme: 'bridges', blurb: 'Long, narrow, few bridges.', nx: 6, nz: 10, cut: 20, goal: 10, pat: 3, seed: 97 },
    { name: 'Rome', theme: 'kingpin', blurb: 'The last job. All roads lead here.', nx: 6, nz: 10, cut: 22, goal: 12, pat: 4, seed: 101 }
  ];
  HT.LEVELS.forEach((L, i) => { L.par = Math.round(L.goal * 3.6 + 10); L.cash = L.goal * 200; L.quick = Math.max(1.8, 2.4 - i * .06); L.base = 3.9 + i * .05; });
  HT.ENDLESS = { name: 'Endless heat', blurb: 'No safehouse. No end.', nx: 5, nz: 8, cut: 6, goal: Infinity, pat: 1, seed: 0, quick: 2.2, base: 3.9 };
  /* power-ups on the road (dur: effect seconds; 0 = lasts until used) */
  HT.POWERUPS = {
    shield: { name: 'Shield', tag: 'SH', color: '#4cc3ff', dur: 0, hint: 'Shield: shrugs off one cop hit' },
    emp: { name: 'EMP', tag: 'EM', color: '#b77dff', dur: 3.2, hint: 'EMP: nearby cops stall, sirens dead, for 3s' },
    ghost: { name: 'Ghost', tag: 'GH', color: '#dfe7ff', dur: 5, hint: 'Ghost: slip right through cops for 5s' },
    magnet: { name: 'Magnet', tag: 'MG', color: '#ff4d66', dur: 8, hint: 'Magnet: loot nearby flies to you for 8s' },
    overdrive: { name: 'Overdrive', tag: 'OD', color: '#ff9a2a', dur: 4, hint: 'Overdrive: top speed up, nitro refilled' }
  };
  HT.PU_KEYS = Object.keys(HT.POWERUPS);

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
  /* car bodies (built in cars.js by key); paint comes from SKINS unless the model has a fixed livery */
  HT.MODELS = [
    { key: 'muscle', name: "Muscle '69", tag: '60s fastback', stars: 0 },
    { key: 'bug', name: 'Bug', tag: '60s air-cooled beetle', stars: 0 },
    { key: 'taxi', name: 'Kaali-Peeli', tag: 'Bombay cab · fixed livery', stars: 0, fixed: true },
    { key: 'hatch', name: 'Hatch GT', tag: '80s hot hatch', stars: 4 },
    { key: 'amby', name: 'Ambassador', tag: '50s Indian sedan', stars: 7 },
    { key: 'pickup', name: 'Pickup', tag: 'American workhorse', stars: 10 },
    { key: 'van', name: 'Bubble Van', tag: '60s split-screen bus', stars: 13 },
    { key: 'rally', name: 'Rally 4x4', tag: '80s rally box', stars: 16 },
    { key: 'gbox', name: 'G-Box', tag: 'boxy luxury off-roader', stars: 20 },
    { key: 'wedge', name: 'Wedge', tag: '80s wedge supercar', stars: 25 }
  ];
  if (!(HT.save.model >= 0 && HT.save.model < HT.MODELS.length)) HT.save.model = 0;
  HT.save.model |= 0;

  /* ---------------- audio ----------------
     Everything is synthesized with Web Audio — no files.
     Graph:  music groups ─┬─> musLP ─> musDuck ─> mus(toggle) ─┐
                (sends) rev/delay ┘                              ├─> master ─> glue comp ─> limiter ─> soft clip ─> out
             sfx one-shots / loops (+ room reverb) ─> sfx(toggle) ┘
     Public API (all safe to call before init / with audio missing):
       init, apply, tone, hit, voice, siren, radio, startMusic, stopMusic, setLayer, engineOn/Set/Off,
       cash, whoosh, nitro, screech, crash, stinger(name, delay), intro(len), go, heatUp, chopperIn, spotted,
       badge, safehouse, jewelSpawn, jewel, jewelLost, copNear(dist, pan), chopper(level, pan), loopsOff, duck,
       ui('click'|'back'|'select'|'locked'|'hover'|'toggle')                                                      */
  const A = HT.audio = { ctx: null, layer: 1, lv: 1, gSteps: 0, mode: null, mood: null, wantMusic: null, tOff: 0, queued: 0, seqTimer: null };
  const clamp = HT.clamp, mtof = m => 440 * Math.pow(2, (m - 69) / 12);
  const LOOK = .16, TICK = 25;
  A.t = () => A.ctx.currentTime + A.tOff;
  const sfxOn = () => !!A.ctx && HT.settings.sfx;

  /* ---- small node helpers ---- */
  function G(v, dest) { const g = A.ctx.createGain(); g.gain.value = v; if (dest) g.connect(dest); return g; }
  function F(type, f, q, dest) { const n = A.ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; if (q != null) n.Q.value = q; if (dest) n.connect(dest); return n; }
  function P(p, dest) { if (!A.ctx.createStereoPanner) return dest; const n = A.ctx.createStereoPanner(); n.pan.value = clamp(p || 0, -1, 1); n.connect(dest); return n; }
  function O(type, f, t, end, dest) { const o = A.ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.connect(dest); o.start(t); o.stop(end); return o; }
  function Nz(t, end, dest, loop) { const s = A.ctx.createBufferSource(); s.buffer = A.noise; s.loop = !!loop; s.connect(dest); s.start(t, Math.random() * 1.5); if (end) s.stop(end); return s; }
  /* percussive envelope: quick attack, exponential decay */
  function E(g, t, peak, dur, att) { att = att || .004; g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(peak, .0002), t + att); g.gain.exponentialRampToValueAtTime(.0001, t + dur); return t + dur + .03; }
  function impulse(secs, decay) {
    const c = A.ctx, n = Math.floor(c.sampleRate * secs), b = c.createBuffer(2, n, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, decay); }
    return b;
  }

  A.build = function (ctx) {
    A.ctx = ctx; const c = ctx;
    const len = c.sampleRate * 2, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    A.noise = buf;
    /* master: glue compressor -> limiter -> gentle soft clip safety */
    A.master = G(.82);
    const glue = c.createDynamicsCompressor();
    glue.threshold.value = -18; glue.knee.value = 10; glue.ratio.value = 3; glue.attack.value = .006; glue.release.value = .25;
    const lim = c.createDynamicsCompressor();
    lim.threshold.value = -5; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = .001; lim.release.value = .1;
    const clip = c.createWaveShaper(), cv = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) { const x = i / 511.5 - 1, ax = Math.abs(x); cv[i] = ax < .7 ? x : Math.sign(x) * (.7 + .28 * Math.tanh((ax - .7) / .28)); }
    clip.curve = cv;
    A.master.connect(glue); glue.connect(lim); lim.connect(clip); clip.connect(c.destination);
    /* sfx bus + small room */
    A.sfx = G(1, A.master);
    A.room = c.createConvolver(); A.room.buffer = impulse(1.1, 3); A.room.connect(G(.5, A.sfx));
    A.roomIn = G(1, A.room);
    /* music bus */
    A.mus = G(0, A.master);
    A.musDuck = G(1, A.mus);
    A.musLP = F('lowpass', 2400, .5, A.musDuck);
    A.musIn = G(1, A.musLP);
    A.rev = c.createConvolver(); A.rev.buffer = impulse(2.6, 2.6); A.rev.connect(G(.55, A.musIn));
    A.revIn = G(1, A.rev);
    A.dly = c.createDelay(1.5); A.dly.delayTime.value = .4;
    const fb = G(.36), dlp = F('lowpass', 2600, .3);
    A.dly.connect(dlp); dlp.connect(fb); fb.connect(A.dly); dlp.connect(P(.0, G(.5, A.musIn)));
    A.dlyIn = G(1, A.dly);
    A.grp = {};
    ['drums', 'hats', 'bass', 'pad', 'arp', 'lead', 'drone', 'rise', 'str'].forEach(k => { A.grp[k] = G(0, A.musIn); });
    A.pump = G(1, A.grp.pad);           /* pad + bass sidechain "pump" on kicks */
    A.pumpB = G(1, A.grp.bass);
    A.apply(); A.mixTo(true);
  };
  /* ---- mobile unlock ----
     iOS: the context must be resumed inside a trusted gesture (touchend/click, not pointerdown), it can drop
     to 'interrupted' after calls / app switches, and the ringer switch mutes Web Audio unless the page's audio
     session is 'playback'. Set navigator.audioSession where supported and, as a fallback, keep a tiny silent
     looping <audio> element playing (started from a gesture) so Web Audio is routed as media playback. */
  let silentEl = null;
  const silentURI = () => {
    const n = 4000, b = [];   // 0.5 s of 8-bit mono 8 kHz silence (short: no media notification on Android)
    const s = x => { for (const ch of x) b.push(ch.charCodeAt(0)); };
    const u32 = v => b.push(v & 255, (v >> 8) & 255, (v >> 16) & 255, (v >>> 24) & 255), u16 = v => b.push(v & 255, (v >> 8) & 255);
    s('RIFF'); u32(36 + n); s('WAVEfmt '); u32(16); u16(1); u16(1); u32(8000); u32(8000); u16(1); u16(8); s('data'); u32(n);
    for (let i = 0; i < n; i++) b.push(128);
    return 'data:audio/wav;base64,' + btoa(String.fromCharCode.apply(null, b));
  };
  const wantSound = () => !!(HT.settings.music || HT.settings.sfx);
  function silentLoop(on) {
    try {
      if (!on) { if (silentEl && !silentEl.paused) silentEl.pause(); return; }
      if (!silentEl) {
        silentEl = document.createElement('audio');
        silentEl.setAttribute('playsinline', ''); silentEl.setAttribute('webkit-playsinline', '');
        silentEl.setAttribute('x-webkit-airplay', 'deny'); silentEl.preload = 'auto'; silentEl.loop = true;
        silentEl.src = silentURI();
      }
      if (silentEl.paused) { const p = silentEl.play(); if (p && p.catch) p.catch(() => { }); }
    } catch (e) { }
  }
  A.silentEl = () => silentEl;
  function wakeAudio(gesture) {
    const c = A.ctx; if (!c || document.hidden) return;
    try { if (navigator.audioSession && navigator.audioSession.type !== 'playback') navigator.audioSession.type = 'playback'; } catch (e) { }
    if (c.state !== 'running' && c.state !== 'closed') {
      try { const p = c.resume(); if (p && p.catch) p.catch(() => { }); } catch (e) { }
      if (gesture) {   // older iOS also wants a buffer started inside the gesture
        try { const b = c.createBufferSource(); b.buffer = c.createBuffer(1, 1, 22050); b.connect(c.destination); b.start(0); } catch (e) { }
      }
    }
    if (gesture || silentEl) silentLoop(wantSound());   // the element was blessed by an earlier gesture, so replay is allowed
  }
  /* call from every user gesture (see ui.js); cheap once running */
  A.init = function () {
    if (!A.ctx) {
      try {
        const C = window.AudioContext || window.webkitAudioContext;
        A.build(new C({ latencyHint: 'interactive' }));
        A.ctx.onstatechange = () => { if (A.ctx.state !== 'running' && !document.hidden) wakeAudio(false); };
        if (A.wantMusic) A.startMusic(A.wantMusic);
      } catch (e) { A.ctx = null; return; }
    }
    wakeAudio(true);
  };
  A.resume = () => wakeAudio(false);
  A.apply = () => {
    if (silentEl || A.ctx) silentLoop(wantSound());
    if (!A.ctx) return; const t = A.t();
    A.sfx.gain.setTargetAtTime(HT.settings.sfx ? 1 : 0, t, .03);
    A.mus.gain.setTargetAtTime(HT.settings.music ? .42 : 0, t, .08);
  };
  /* pause the whole audio clock while the tab is hidden */
  document.addEventListener('visibilitychange', () => {
    if (!A.ctx) return;
    if (document.hidden) { silentLoop(false); try { A.ctx.suspend(); } catch (e) { } }
    else wakeAudio(false);   // may need the next tap on iOS: the gesture listeners in ui.js retry
  });
  addEventListener('pageshow', () => { if (!document.hidden) wakeAudio(false); });
  /* duck music under a big sfx: dip to `depth`, hold, recover */
  A.duck = function (depth, hold) {
    if (!A.ctx) return; const g = A.musDuck.gain, t = A.t();
    g.cancelScheduledValues(t); g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(depth == null ? .4 : depth, t + .03);
    g.setTargetAtTime(1, t + .03 + (hold == null ? .25 : hold), .3);
  };

  /* ---- legacy one-shot primitives (kept for ui.js / old call sites) ---- */
  A.tone = (f, dur, type, vol, slide, delay) => {
    if (!sfxOn()) return;
    const t0 = A.t() + (delay || 0), g = G(0, A.sfx), end = E(g, t0, vol || .1, dur, .003);
    const o = O(type || 'sine', f, t0, end, g); if (slide) o.frequency.exponentialRampToValueAtTime(slide, t0 + dur);
  };
  A.hit = (dur, vol, freq, ftype, t0, dest) => {
    if (!A.ctx) return;
    t0 = t0 || A.t(); const g = G(0, dest || A.sfx), f = F(ftype || 'highpass', freq || 6000, null, g);
    Nz(t0, E(g, t0, vol, dur, .002), f);
  };
  A.voice = (f, t0, dur, type, vol, cutoff, dest) => {
    if (!A.ctx) return;
    const g = G(0, dest || A.musIn), fl = F('lowpass', cutoff || 2000, null, g);
    O(type, f, t0, E(g, t0, vol, dur, .01), fl);
  };

  /* ================= MUSIC =================
     A-minor heist groove, i–VI–iv–V (Am F Dm E), 8-bar loop of 16ths.
     mode 'title' : 92 bpm, pads + sub + soft arp, drums creep in later in the loop
     mode 'game'  : separate suspense score (see GAME SCORE below), 114..126 bpm by heat layer
     mood 'after' : after busted / clear — drums drop out, just pads + bass   */
  const PROG = [
    { r: 33, ch: [57, 60, 64] },   // Am
    { r: 29, ch: [57, 60, 65] },   // F
    { r: 38, ch: [57, 62, 65] },   // Dm
    { r: 40, ch: [56, 59, 64] }    // E (harmonic minor V)
  ];
  const LEAD = [
    { 0: [76, 2.5], 3: [72, 2.5], 6: [69, 3], 10: [71, 2], 12: [72, 4] },
    { 0: [77, 2.5], 3: [76, 2.5], 6: [72, 3], 10: [69, 2], 12: [72, 4] },
    { 0: [74, 2.5], 3: [77, 2.5], 6: [74, 3], 10: [72, 2], 12: [69, 4] },
    { 0: [68, 2.5], 3: [71, 2.5], 6: [74, 2], 8: [76, 8] }
  ];
  const ARP = [0, 1, 2, 3, 2, 1, 3, 1];
  const MIX = {
    title: { drums: .5, hats: .45, bass: .8, pad: 1, arp: .6, lead: 0, lp: 2600 },
    after: { drums: 0, hats: 0, bass: .7, pad: 1, arp: .25, lead: 0, lp: 1100 },
    /* game layers (suspense score): groups missing here are 0 */
    1: { drums: .8, hats: .6, bass: .9, arp: .75, drone: 1, rise: 0, str: 0, lead: 0, lp: 1700 },
    2: { drums: .9, hats: .75, bass: 1, arp: .85, drone: .9, rise: .6, str: .7, lead: 0, lp: 3200 },
    3: { drums: 1, hats: .85, bass: 1, arp: .85, drone: .8, rise: .85, str: .9, lead: .4, lp: 6500 },
    4: { drums: 1, hats: 1, bass: 1, arp: .9, drone: .75, rise: 1, str: 1, lead: .85, lp: 12000 }
  };
  A.mixKey = () => A.mood === 'after' ? 'after' : A.mode === 'title' ? 'title' : A.layer;
  A.mixTo = function (now) {
    if (!A.ctx) return; const m = MIX[A.mixKey()] || MIX[1], t = A.t(), tc = now ? .01 : .7;
    for (const k in A.grp) A.grp[k].gain.setTargetAtTime(m[k] || 0, t, tc);
    A.musLP.frequency.setTargetAtTime(m.lp, t, now ? .01 : 1.2);
  };

  /* instruments (all scheduled at absolute time t) */
  function kick(t, v) {
    const g = G(0, A.grp.drums), end = E(g, t, v, .42, .002), o = O('sine', 150, t, end, g);
    o.frequency.exponentialRampToValueAtTime(46, t + .13);
    const cg = G(0, A.grp.drums); Nz(t, E(cg, t, v * .18, .012, .001), F('highpass', 2500, null, cg));
    for (const p of [A.pump, A.pumpB]) { p.gain.setValueAtTime(.45, t); p.gain.linearRampToValueAtTime(1, t + .2); }
  }
  function snare(t, v) {
    const g = G(0, A.grp.drums), f = F('highpass', 1300, .7, g), end = E(g, t, v, .2, .002); Nz(t, end, f);
    const bg = G(0, A.grp.drums), bo = O('triangle', 200, t, E(bg, t, v * .7, .1), bg); bo.frequency.exponentialRampToValueAtTime(150, t + .08);
    const s = G(v * .5, A.revIn); f.connect(s);
  }
  function clap(t, v) {
    const g = G(0, A.grp.drums), f = F('bandpass', 1150, 1.4, g);
    g.gain.setValueAtTime(.0001, t);
    [0, .011, .022].forEach(d => { g.gain.setValueAtTime(v, t + d); g.gain.exponentialRampToValueAtTime(v * .2, t + d + .009); });
    g.gain.exponentialRampToValueAtTime(.0001, t + .2); Nz(t, t + .23, f);
    const s = G(v * .6, A.revIn); f.connect(s);
  }
  function rim(t, v) { const g = G(0, A.grp.drums); O('square', 820, t, E(g, t, v, .03, .001), F('bandpass', 1700, 3, g)); }
  function hat(t, v, open, pan) {
    const g = G(0, P(pan || 0, A.grp.hats)), f = F('highpass', open ? 6500 : 8200, .5, g);
    Nz(t, E(g, t, v, open ? .2 : .035, .001), f);
  }
  function cymbal(t, v) { const g = G(0, A.grp.hats), f = F('highpass', 4800, .3, g); Nz(t, E(g, t, v, 1.6, .002), f); const s = G(.6, A.revIn); g.connect(s); }
  function bass(t, m, dur, v, cut) {
    const g = G(0, A.pumpB), f = F('lowpass', cut * 3.2, 5, g), end = t + dur + .05;
    f.frequency.setValueAtTime(cut * 3.2, t); f.frequency.exponentialRampToValueAtTime(cut, t + .14);
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(v, t + .006); g.gain.setTargetAtTime(v * .6, t + .02, .1); g.gain.setTargetAtTime(.0001, t + dur * .85, .025);
    O('sawtooth', mtof(m), t, end, f); O('sawtooth', mtof(m), t, end, f).detune.value = 9;
    const sg = G(v * .9, g); O('sine', mtof(m - 12), t, end, sg);   // sub (post-filter path via g)
  }
  function pad(t, notes, dur, v) {
    const g = G(0, A.pump), f = F('lowpass', A.mode === 'title' ? 900 : 1300, .7, g), att = Math.min(.6, dur * .3);
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(v, t + att); g.gain.setTargetAtTime(.0001, t + dur - .15, .18);
    const end = t + dur + .8;
    f.frequency.setValueAtTime(f.frequency.value * .6, t); f.frequency.linearRampToValueAtTime(f.frequency.value, t + dur * .5);
    notes.forEach(m => { O('sawtooth', mtof(m), t, end, f).detune.value = -8; O('sawtooth', mtof(m), t, end, f).detune.value = 8; });
    const s = G(.8, A.revIn); g.connect(s);
  }
  function arp(t, m, v, cut, type) {
    const g = G(0, A.grp.arp), f = F('lowpass', cut, 3, g);
    O(type || 'square', mtof(m), t, E(g, t, v, .16, .003), f);
    const s = G(.55, A.dlyIn); g.connect(s);
  }
  function lead(t, m, dur, v) {
    const g = G(0, A.grp.lead), f = F('lowpass', 2300, 1.2, g), end = t + dur + .1;
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(v, t + .015); g.gain.setTargetAtTime(v * .7, t + .05, .2); g.gain.setTargetAtTime(.0001, t + dur, .05);
    const vib = G(0); vib.gain.setValueAtTime(0, t); vib.gain.linearRampToValueAtTime(12, t + Math.min(dur, .5));
    const lfo = O('sine', 5.5, t, end, vib);
    [['sawtooth', -6], ['square', 6]].forEach(([ty, dt]) => { const o = O(ty, mtof(m), t, end, f); o.detune.value = dt; vib.connect(o.detune); });
    const s1 = G(.45, A.dlyIn), s2 = G(.4, A.revIn); g.connect(s1); g.connect(s2);
    return lfo;
  }

  /* ================= GAME SCORE: suspense / chase =================
     E phrygian with a harmonic-minor turn (same pitch set as the A-minor menu, so stingers + 'after' still fit).
     8-bar loop, 2 bars per section:  Em | C/E | F (bII) | B dim7 (V tension) -> back to Em.
     Heat layers fade parts in/out over ~1 bar (A.lv glides toward A.layer one step at a time):
       1 calm heist : low drone pad, muffled 8th pulse bass, clock tick-tock, sparse dissonant plucks
       2 noticed    : 16th ostinato, heartbeat sub-kick, minor-2nd / tritone stabs, phrase-end noise riser
       3 chase      : 4-on-floor kick, half-time snare, 3-3-2 staccato string stabs, shepard riser, 16th hats
       4 max heat   : 126 bpm, alarm klaxon motif (m2 + tritone), claps, snare rolls, open hats, denser stabs
     Voices are capped (CAP) — non-essential hits are skipped when the scheduler is already busy. */
  const SEC = [
    { r: 40, dr: [52, 59, 67], st: [64, 67, 71], pl: [71, 72, 76, 79] },   // Em
    { r: 36, dr: [52, 60, 67], st: [64, 67, 72], pl: [72, 71, 76, 79] },   // C/E
    { r: 41, dr: [53, 60, 65], st: [65, 69, 72], pl: [72, 77, 76, 69] },   // F  (phrygian bII)
    { r: 35, dr: [51, 57, 66], st: [63, 66, 69], pl: [75, 74, 78, 69] }    // B dim (D# F# A) -> Em
  ];
  const OST = [0, 0, 12, 0, 0, 0, 1, 0, 0, 0, 12, 0, 0, 1, 0, 0];   // root / octave / minor-2nd flick
  const ACC = [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 1, 0];      // 3-3-2 accents
  const PLK1 = { 6: [0, 0], 11: [1, 0], 22: [2, 0], 23: [2, 1], 29: [3, 0] };   // [chord idx, semitone rub] over 2 bars
  const PLK2 = { 2: [3, 0], 14: [1, 1], 18: [0, 0], 26: [3, 6] };
  const TBG = [0, 114, 118, 122, 126];
  const CAP = 26; let vox = [];
  function room(end, prio) {
    const now = A.t();
    if (vox.length > 10) vox = vox.filter(e => e > now);
    if (vox.length >= CAP && !prio) return false;
    vox.push(end); return true;
  }
  A.voices = () => { const now = A.t(); return vox.filter(e => e > now).length; };

  function drone(t, notes, dur, v) {
    const end = t + dur + 2.6; if (!room(end, 1)) return;
    const g = G(0, A.grp.drone), f = F('lowpass', 520, .9, g);
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 1.4); g.gain.setTargetAtTime(.0001, t + dur, .6);
    O('sine', .09 + Math.random() * .05, t, end, G(170, f.frequency));      // slow breathing filter
    notes.forEach((m, i) => { O(i ? 'triangle' : 'sawtooth', mtof(m), t, end, f).detune.value = (i - 1) * 6; });
    O('sine', mtof(notes[0] - 12), t, end, G(.9, g));
    g.connect(G(.7, A.revIn));
  }
  function pulse(t, m, dur, v, cut) {
    const end = t + dur + .08; if (!room(end, 1)) return;
    const g = G(0, A.pumpB), f = F('lowpass', cut * 2.6, 6, g);
    f.frequency.setValueAtTime(cut * 2.6, t); f.frequency.exponentialRampToValueAtTime(cut, t + .07);
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(v, t + .005); g.gain.setTargetAtTime(.0001, t + dur * .6, .03);
    O('sawtooth', mtof(m), t, end, f);
    O('sine', mtof(m - 12), t, end, G(.8, g));
  }
  function tick(t, v, hi, pan) {
    if (!room(t + .05)) return;
    const g = G(0, P(pan, A.grp.hats)), f = F('bandpass', hi ? 3400 : 2500, 9, g);
    O('square', hi ? 1700 : 1250, t, E(g, t, v, .028, .001), f);
  }
  function pluck(t, m, v, cut, len) {
    len = len || .55; const end = t + len + .05; if (!room(end)) return;
    const g = G(0, A.grp.arp), f = F('lowpass', cut, 4, g);
    f.frequency.setValueAtTime(cut * 2.5, t); f.frequency.exponentialRampToValueAtTime(cut * .5, t + len);
    E(g, t, v, len, .002);
    O('triangle', mtof(m), t, end, f); O('sawtooth', mtof(m), t, end, G(.35, f)).detune.value = 7;
    g.connect(G(.6, A.dlyIn)); g.connect(G(.5, A.revIn));
  }
  function stab(t, notes, dur, v, cut) {
    const end = t + dur + .14; if (!room(end)) return;
    const g = G(0, A.grp.str), f = F('lowpass', cut, 1.5, g);
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(v, t + .008); g.gain.setTargetAtTime(.0001, t + dur, .03);
    notes.forEach((m, i) => { O('sawtooth', mtof(m), t, end, f).detune.value = i & 1 ? 7 : -7; });
    g.connect(G(.35, A.revIn));
  }
  function heart(t, v) {
    if (!room(t + .36, 1)) return;
    const g = G(0, A.grp.drums), end = E(g, t, v, .3, .004), o = O('sine', 78, t, end, g);
    o.frequency.exponentialRampToValueAtTime(38, t + .2);
    const o2 = O('triangle', 150, t, end, G(.22, g)); o2.frequency.exponentialRampToValueAtTime(70, t + .12);   // audible on phone speakers
  }
  function riser(t, dur, v) {
    const end = t + dur + .05; if (!room(end, 1)) return;
    const g = G(0, A.grp.rise), f = F('bandpass', 300, 2.5, g);
    f.frequency.setValueAtTime(300, t); f.frequency.exponentialRampToValueAtTime(6000, t + dur);
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(v, t + dur * .95); g.gain.linearRampToValueAtTime(.0001, t + dur + .03);
    Nz(t, end, f, true);
    g.connect(G(.5, A.revIn));
  }
  /* shepard riser: one voice per bar, each glides 4 octaves over 4 bars under a bell envelope -> endless climb */
  function shep(t, dur, v) {
    const end = t + dur + .05; if (!room(end, 1)) return;
    const g = G(0, A.grp.rise), f0 = mtof(40), o = O('triangle', f0, t, end, g);
    o.frequency.exponentialRampToValueAtTime(f0 * 16, t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + dur * .5); g.gain.linearRampToValueAtTime(0, t + dur);
    g.connect(G(.4, A.revIn));
  }
  function alarm(t, m, dur, v) {
    const end = t + dur + .1; if (!room(end)) return;
    const g = G(0, A.grp.lead), f = F('bandpass', 1500, 2, g);
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(v, t + .012); g.gain.setTargetAtTime(.0001, t + dur * .8, .03);
    const o = O('square', mtof(m - .5), t, end, f); o.frequency.exponentialRampToValueAtTime(mtof(m), t + .06);
    g.connect(G(.3, A.dlyIn));
  }
  function impact(t, v) {
    if (!room(t + 1.3, 1)) return;
    const g = G(0, A.grp.drums), o = O('sine', 90, t, E(g, t, v, 1.2, .003), g); o.frequency.exponentialRampToValueAtTime(30, t + .9);
    const ng = G(0, A.grp.drums); Nz(t, E(ng, t, v * .35, .5, .002), F('lowpass', 900, .5, ng));
    g.connect(G(.5, A.revIn)); ng.connect(G(.5, A.revIn));
  }

  function playGame(s, t, spb) {
    const bar = s >> 4, st = s & 15, sec = (bar >> 1) & 3, S = SEC[sec], L = A.layer;
    if (A.lvSnap) { A.lvSnap = false; A.lv = L; }
    A.lv += clamp(L - A.lv, -1 / 16, 1 / 16);                 // ~1 bar crossfade per layer step
    const on = k => clamp(A.lv - k + 1, 0, 1), o2 = on(2), o3 = on(3), o4 = on(4);
    A.gSteps++;
    if (A.fill && st === 0) { A.fill = false; if (L >= 2) { impact(t, .55); if (L >= 3) cymbal(t, .09); } }
    /* drone pad: one long voice per section, overlapping attack/release crossfade */
    if (st === 0 && !(bar & 1)) drone(t, S.dr, 32 * spb, .06);
    /* pulse ostinato: 8ths at calm, 16ths fade in from layer 2, 3-3-2 accents from layer 3 */
    const cut = 200 + 160 * A.lv, n = S.r + OST[st], acc = ACC[st];
    if (!(st & 1)) pulse(t, n, 1.5 * spb, .2 + .07 * acc * o3, cut);
    else if (o2 > .04) pulse(t, n, .8 * spb, .12 * o2 * (1 + .5 * acc * o3), cut);
    /* clock: tick-tock 8ths, ghost 16ths; real hats from layer 3 */
    if (!(st & 1)) tick(t, (st & 3) ? .03 : .045, !(st & 2), .25);
    else if (o2 > .04) tick(t, .016 * o2, true, -.2);
    if (o3 > .04) hat(t, ((st & 3) === 2 ? .07 : .03) * o3, o4 > .5 && (st === 6 || st === 14), -.15);
    /* sparse dissonant plucks */
    const s32 = st + ((bar & 1) << 4), p1 = PLK1[s32], p2 = PLK2[s32];
    if (p1 && Math.random() < .8) pluck(t, S.pl[p1[0]] + p1[1], .05, 1300 + 500 * A.lv);
    if (p2 && o2 > .04 && Math.random() < .85) pluck(t, S.pl[p2[0]] + p2[1] - 12, .045 * o2, 1500 + 500 * A.lv);
    /* heartbeat: soft thump at calm, lub-dub from layer 2 */
    if (st === 0 && !(bar & 1) && o2 < .5) heart(t, .3);
    if (o2 > .04 && (st === 0 || st === 8)) heart(t, .55 * o2);
    if (o2 > .04 && (st === 3 || st === 11)) heart(t, .34 * o2);
    /* tension stabs: minor-2nd / tritone cluster at the end of each 2-bar section */
    if (o2 > .04 && (bar & 1) && st === 14) stab(t, [S.r + 24, S.r + (sec & 1 ? 30 : 25), S.r + 36], 2 * spb, .05 * o2, 1700);
    if (o2 > .04 && !o3 && (st === 0 || st === 6)) stab(t, S.st, .5 * spb, .03 * o2, 900);
    /* noise riser into each 4-bar phrase (and every 2 bars at max heat) */
    if (o2 > .04 && st === 0 && (bar & 3) === 3) riser(t, 16 * spb, .05 * o2);
    if (o4 > .04 && st === 8 && (bar & 3) === 1) riser(t, 8 * spb, .05 * o4);
    /* driving chase: kick, half-time snare, staccato strings, shepard riser */
    if (o3 > .04) {
      if (!(st & 3)) kick(t, .8 * o3);
      if (st === 8) snare(t, .26 * o3);
      if (acc) stab(t, S.st, .5 * spb, .045 * o3, 900 + 900 * o4);
      if (st === 0) shep(t, 64 * spb, .028 * o3);
    }
    /* max heat: klaxon motif (E-F rub, then E-Bb tritone call), claps, rolls, denser strings */
    if (o4 > .04) {
      if (!(bar & 1) && st < 8 && !(st & 1)) alarm(t, st & 2 ? 77 : 76, 1.7 * spb, .05 * o4);
      if ((bar & 1) && st === 8) alarm(t, 76, 1.8 * spb, .05 * o4);
      if ((bar & 1) && st === 10) alarm(t, 70, 5 * spb, .045 * o4);
      if (st === 4 || st === 12) clap(t, .18 * o4);
      if ((bar & 3) === 3 && st >= 12) snare(t, (.08 + (st - 12) * .05) * o4);
      if (st === 14 && (bar & 1)) kick(t, .5 * o4);
      if (!acc && !(st & 1)) stab(t, S.st, .4 * spb, .03 * o4, 1600);
    }
  }

  A.play = function (s, t, spb) {
    const bar = s >> 4, st = s & 15, C = PROG[bar & 3], md = A.mixKey();
    if (st & 1) t += spb * .1;            // a touch of swing on the off-16ths
    const an = (k, up) => C.ch[ARP[k % 8] % 3] + (ARP[k % 8] === 3 ? 12 : 0) + (up || 12);
    if (md === 'title') {
      if (st === 0) { pad(t, C.ch, 16 * spb, .05); bass(t, C.r, 6 * spb, .3, 240); }
      if (st === 10) bass(t, C.r + 12, 2 * spb, .2, 300);
      if (st === 14) bass(t, C.r, 2 * spb, .2, 260);
      if (!(st & 1)) arp(t, an(s >> 1), .045, 1500, 'triangle');
      if (bar >= 2 && (st === 0 || st === 8)) kick(t, .5);
      if (bar >= 4 && (st & 3) === 2) hat(t, .08, false, .2);
      if (bar >= 4 && st === 12) rim(t, .06);
      return;
    }
    if (md === 'after') {
      if (st === 0) { pad(t, C.ch, 16 * spb, .05); bass(t, C.r, 12 * spb, .28, 200); }
      if ((st & 3) === 0) arp(t, an(s >> 2), .03, 1100, 'triangle');
      return;
    }
    playGame(s, t - (st & 1 ? spb * .1 : 0), spb);   // the heist score is played straight (no swing)
  };

  A.schedule = function (horizon) {
    if (!A.ctx || !A.mode) return;
    const now = A.t();
    if (A.next < now - .1) A.next = now + .04;         // clock stalled (tab throttled / resumed): resync, don't burst
    const until = horizon != null ? horizon : now + LOOK;
    while (A.next < until) {
      const tb = A.mode === 'title' ? 92 : A.mood === 'after' ? 96 : TBG[clamp(A.layer, 1, 4)];
      A.bpm += (tb - A.bpm) * .06;
      const spb = 15 / A.bpm;
      A.dly.delayTime.setTargetAtTime(spb * 3, A.next, .2);  // dotted-8th echo follows tempo
      if (HT.settings.music) { A.play(A.step, A.next, spb); A.queued++; }
      A.next += spb; A.step = (A.step + 1) % 128;
    }
  };
  A.startMusic = function (mode) {
    mode = mode || 'game';
    const changed = mode !== A.mode;
    A.wantMusic = mode; A.mode = mode;
    if (changed) A.mood = null;
    if (!A.ctx) return;
    if (changed || !A.seqTimer) { A.step = 0; A.next = Math.max(A.next || 0, A.t() + .06); }
    if (A.bpm == null) A.bpm = mode === 'title' ? 92 : 114;
    if (changed) A.lvSnap = true;
    A.mixTo(!A.seqTimer);
    if (!A.seqTimer) A.seqTimer = setInterval(() => { try { A.schedule(); } catch (e) { } }, TICK);
  };
  A.stopMusic = function () {
    A.wantMusic = null; A.mode = null;
    if (A.seqTimer) { clearInterval(A.seqTimer); A.seqTimer = null; }
    if (A.ctx) for (const k in A.grp) A.grp[k].gain.setTargetAtTime(0, A.t(), .2);
  };
  A.setLayer = function (n) {
    n = clamp(n | 0 || 1, 1, 4);
    if (n === 1 && A.mood === 'after') { A.mood = null; A.lvSnap = true; }   // a new run starts
    if (n > A.layer && A.mode === 'game') A.fill = true;
    A.layer = n; A.mixTo();
  };

  /* ================= SFX ================= */
  /* engine: detuned saws + sub through a speed-tracking lowpass, cylinder throb (AM),
     road rumble and a turbo hiss that opens on nitro */
  A.engineOn = function () {
    if (!A.ctx || A.eng) return;
    const c = A.ctx, t = A.t(), out = G(0, A.sfx);
    out.gain.setTargetAtTime(.05, t, .15);
    const lp = F('lowpass', 380, 2.2, out), am = G(.7, lp);
    const o1 = O('sawtooth', 44, t, t + 3600, am), o2 = O('sawtooth', 44, t, t + 3600, am); o2.detune.value = 16;
    const sub = O('square', 22, t, t + 3600, G(.45, lp));
    const lfoG = G(.3); lfoG.connect(am.gain); const lfo = O('sine', 11, t, t + 3600, lfoG);
    const nz = c.createBufferSource(); nz.buffer = A.noise; nz.loop = true;
    const road = G(0, A.sfx), hiss = G(0, A.sfx);
    nz.connect(F('lowpass', 170, .7, road)); nz.connect(F('bandpass', 3200, .8, hiss)); nz.start(t);
    A.eng = { out, lp, o1, o2, sub, lfo, nz, road, hiss };
  };
  A.engineSet = function (speed, boost) {
    if (!A.eng) return; const e = A.eng, t = A.t(); speed = Math.max(0, speed || 0);
    const f = 34 + speed * 7.5 + (boost ? 10 : 0);
    e.o1.frequency.setTargetAtTime(f, t, .09); e.o2.frequency.setTargetAtTime(f, t, .09);
    e.sub.frequency.setTargetAtTime(f / 2, t, .09); e.lfo.frequency.setTargetAtTime(f * .25, t, .09);
    e.lp.frequency.setTargetAtTime(260 + speed * 75 + (boost ? 900 : 0), t, .1);
    e.out.gain.setTargetAtTime(clamp(.04 + speed * .004 + (boost ? .02 : 0), 0, .09), t, .1);
    e.road.gain.setTargetAtTime(Math.min(.06, speed * .007), t, .15);
    e.hiss.gain.setTargetAtTime(boost ? .045 : 0, t, boost ? .04 : .25);
  };
  A.engineOff = function () {
    A.loopsOff();
    if (!A.eng) return; const e = A.eng, t = A.t(); A.eng = null;
    e.out.gain.cancelScheduledValues(t); e.out.gain.setTargetAtTime(0, t, .07);
    e.road.gain.setTargetAtTime(0, t, .07); e.hiss.gain.setTargetAtTime(0, t, .07);
    const end = t + .5; [e.o1, e.o2, e.sub, e.lfo, e.nz].forEach(n => { try { n.stop(end); } catch (_) { } });
  };

  /* positional loops: nearest cop siren (wail + doppler + pan) and chopper rotor */
  function sirenLoop() {
    const t = A.t(), out = G(0, A.sfx), pan = P(0, out), f = F('lowpass', 2600, .5, pan);
    const o = O('triangle', 960, t, t + 3600, f), o2 = O('sawtooth', 960, t, t + 3600, G(.12, f));
    const lfoG = G(260); lfoG.connect(o.frequency); lfoG.connect(o2.frequency);
    const lfo = O('sine', .55, t, t + 3600, lfoG);
    return { out, pan: pan === out ? null : pan, o, o2, lfo, d: null, det: 0 };
  }
  A.copNear = function (dist, pan) {
    if (!sfxOn()) return;
    if (dist == null || dist > 7) { if (A.sir) A.sir.out.gain.setTargetAtTime(0, A.t(), .25); if (A.sir) A.sir.d = null; return; }
    const s = A.sir || (A.sir = sirenLoop()), t = A.t();
    const lv = Math.pow(1 - dist / 7, 2) * .045;
    s.out.gain.setTargetAtTime(lv, t, .12);
    if (s.pan) s.pan.pan.setTargetAtTime(clamp(pan || 0, -.85, .85), t, .1);
    /* doppler-ish: closing speed -> detune (approach = sharper) */
    if (s.d != null && s.tl != null && t > s.tl) {
      const vr = (dist - s.d) / (t - s.tl);
      s.det += (clamp(-vr * 35, -110, 110) - s.det) * .3;
      s.o.detune.setTargetAtTime(s.det, t, .08); s.o2.detune.setTargetAtTime(s.det, t, .08);
    }
    s.d = dist; s.tl = t;
  };
  function chopLoop() {
    const t = A.t(), out = G(0, A.sfx), pan = P(0, out);
    const am = G(.5, pan), lfoG = G(.5); lfoG.connect(am.gain);
    const lfo = O('triangle', 10.5, t, t + 3600, lfoG);
    const nz = A.ctx.createBufferSource(); nz.buffer = A.noise; nz.loop = true;
    nz.connect(F('lowpass', 320, 1, am)); nz.connect(F('bandpass', 1100, 2, G(.25, am))); nz.start(t);
    const hum = O('sine', 58, t, t + 3600, G(.35, am));
    return { out, pan: pan === out ? null : pan, lfo, nz, hum };
  }
  A.chopper = function (level, pan) {
    if (!sfxOn()) return;
    if (!level) { if (A.chop) A.chop.out.gain.setTargetAtTime(0, A.t(), .4); return; }
    const h = A.chop || (A.chop = chopLoop()), t = A.t();
    h.out.gain.setTargetAtTime(clamp(level, 0, 1) * .11, t, .2);
    h.lfo.frequency.setTargetAtTime(10 + level * 2.5, t, .5);
    if (h.pan) h.pan.pan.setTargetAtTime(clamp(pan || 0, -.8, .8), t, .2);
  };
  A.loopsOff = function () {
    if (!A.ctx) return; const t = A.t(), end = t + .6;
    if (A.sir) { const s = A.sir; A.sir = null; s.out.gain.setTargetAtTime(0, t, .1); [s.o, s.o2, s.lfo].forEach(n => { try { n.stop(end); } catch (_) { } }); }
    if (A.chop) { const h = A.chop; A.chop = null; h.out.gain.setTargetAtTime(0, t, .15); [h.lfo, h.nz, h.hum].forEach(n => { try { n.stop(end); } catch (_) { } }); }
  };

  /* --- one-shots --- */
  function blip(f, t, dur, vol, type, dest, cut) {
    const g = G(0, dest || A.sfx), d = cut ? F('lowpass', cut, .7, g) : g;
    return O(type || 'triangle', f, t, E(g, t, vol, dur, .003), d);
  }
  function sweep(t, dur, f0, f1, vol, q, pan) {      /* filtered-noise whoosh */
    const g = G(0, P(pan || 0, A.sfx)), f = F('bandpass', f0, q || 1.2, g);
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + dur * .55); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    Nz(t, t + dur + .03, f); return g;
  }
  A.cash = function (streak, quick) {        /* coin pickup: B5→E6, rises a whole tone per streak step */
    if (!sfxOn()) return; const t = A.t(), k = Math.pow(2, Math.min(streak || 0, 5) * 2 / 12);
    blip(988 * k, t, .08, .07, 'square', null, 5000);
    blip(1319 * k, t + .065, .32, .07, 'square', null, 5000);
    blip(2637 * k, t + .07, .25, .02, 'sine');
    if (quick) [1, 1.25, 1.5].forEach((r, i) => blip(1760 * k * r, t + .12 + i * .045, .2, .025, 'triangle', A.roomIn));
    A.hit(.06, .05, 7000, 'highpass', t);
  };
  A.whoosh = function (pan) {                /* close shave: pass-by whoosh that swings across the stereo field */
    if (!sfxOn()) return; const t = A.t(), side = pan == null ? (Math.random() < .5 ? -1 : 1) : Math.sign(pan) || 1;
    const out = G(0, A.sfx), pn = P(-.7 * side, out), f = F('bandpass', 500, 1.4, pn);
    if (pn !== out) pn.pan.linearRampToValueAtTime(.7 * side, t + .4);
    f.frequency.setValueAtTime(500, t); f.frequency.exponentialRampToValueAtTime(2800, t + .2); f.frequency.exponentialRampToValueAtTime(900, t + .42);
    out.gain.setValueAtTime(.0001, t); out.gain.exponentialRampToValueAtTime(.17, t + .19); out.gain.exponentialRampToValueAtTime(.0001, t + .44);
    Nz(t, t + .47, f);
    blip(1480, t + .02, .06, .035, 'square', null, 4000); blip(1976, t + .08, .09, .03, 'square', null, 4000);
  };
  A.nitro = function () {
    if (!sfxOn()) return; const t = A.t();
    sweep(t, .55, 300, 3800, .2, .9);
    const g = G(0, A.sfx), f = F('lowpass', 900, 3, g), o = O('sawtooth', 110, t, E(g, t, .07, .5, .02), f);
    o.frequency.exponentialRampToValueAtTime(420, t + .45); f.frequency.exponentialRampToValueAtTime(2600, t + .4);
    const k = G(0, A.sfx), ko = O('sine', 90, t, E(k, t, .25, .25), k); ko.frequency.exponentialRampToValueAtTime(40, t + .2);
    A.duck(.65, .2);
  };
  A.screech = function (amt, pan) {          /* tyre squeal: resonant noise + wobbling squeal tone */
    if (!sfxOn()) return; amt = clamp(amt == null ? .6 : amt, 0, 1); if (amt < .05) return;
    const t = A.t(), dur = .16 + amt * .3, out = G(0, P(pan || 0, A.sfx));
    out.gain.setValueAtTime(.0001, t); out.gain.exponentialRampToValueAtTime(.05 * amt + .015, t + .03); out.gain.exponentialRampToValueAtTime(.0001, t + dur);
    const f = F('bandpass', 2300, 9, out); Nz(t, t + dur + .03, f);
    const sq = O('sawtooth', 1650 + Math.random() * 300, t, t + dur + .03, F('bandpass', 1900, 6, G(.35, out)));
    sq.frequency.linearRampToValueAtTime(1500, t + dur);
    const w = G(40); w.connect(sq.frequency); O('sine', 23, t, t + dur + .03, w);
  };
  A.crash = function () {                    /* bust impact: thump + crunch + glass */
    if (!sfxOn()) return; const t = A.t();
    const g = G(0, A.sfx), o = O('sine', 120, t, E(g, t, .55, .6, .002), g); o.frequency.exponentialRampToValueAtTime(32, t + .4);
    const n = G(0, A.sfx); Nz(t, E(n, t, .4, .45, .002), F('lowpass', 1200, .8, n));
    [700, 1500, 2600].forEach((fr, i) => { const m = G(0, A.sfx); Nz(t + i * .015, E(m, t + i * .015, .12, .18 + i * .05, .001), F('bandpass', fr * (.8 + Math.random() * .4), 6, m)); });
    for (let i = 0; i < 7; i++) blip(3000 + Math.random() * 3500, t + .05 + Math.random() * .35, .12, .018, 'sine', A.roomIn);
    const rv = G(.25, A.roomIn); n.connect(rv);
    A.duck(.15, .9);
  };
  A.siren = function (secs, pan) {           /* police yelp/wail one-shot (bust) */
    if (!sfxOn()) return; secs = secs || 1.5; const t = A.t() + .15, end = t + secs + .5;
    const out = G(0, P(pan || 0, A.sfx)); out.gain.setValueAtTime(.0001, t); out.gain.exponentialRampToValueAtTime(.06, t + .08);
    out.gain.setValueAtTime(.06, t + secs); out.gain.exponentialRampToValueAtTime(.0001, t + secs + .45);
    const f = F('lowpass', 2800, .6, out), o = O('sawtooth', 900, t, end, F('bandpass', 1100, .8, f)), o2 = O('triangle', 900, t, end, f);
    const lg = G(330); lg.connect(o.frequency); lg.connect(o2.frequency);
    const lfo = O('triangle', 2.6, t, end, lg); lfo.frequency.linearRampToValueAtTime(1.2, t + secs);
  };
  A.radio = function () {                    /* dispatch squelch + chirps */
    if (!sfxOn()) return; const t = A.t();
    const g = G(0, A.sfx), f = F('bandpass', 1800, 1.2, g); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.06, t + .01); g.gain.setValueAtTime(.06, t + .12); g.gain.exponentialRampToValueAtTime(.0001, t + .2); Nz(t, t + .22, f);
    blip(1400, t + .03, .05, .035, 'square', null, 3000); blip(1050, t + .11, .06, .03, 'square', null, 3000);
    const ch = G(0, A.sfx), cf = F('bandpass', 1300, 4, ch); Nz(t + .24, E(ch, t + .24, .04, .09, .002), cf);
  };
  A.intro = function (len) {                 /* pre-start beeps + engine idle */
    if (!sfxOn()) return; const t = A.t(); len = len || 1.6;
    [len - 1.0, len - .5].forEach(d => { if (d >= 0) blip(660, t + d, .12, .05, 'square', null, 2500); });
    A.engineOn();
  };
  A.go = function () {
    if (!sfxOn()) return; const t = A.t();
    blip(1320, t, .25, .055, 'square', null, 3500);
    const g = G(0, A.sfx), f = F('lowpass', 500, 4, g), o = O('sawtooth', 60, t, E(g, t, .09, .6, .03), f);
    o.frequency.exponentialRampToValueAtTime(150, t + .25); o.frequency.exponentialRampToValueAtTime(90, t + .55);
    f.frequency.exponentialRampToValueAtTime(1800, t + .22); f.frequency.exponentialRampToValueAtTime(500, t + .55);
    A.screech(.35);
  };
  A.heatUp = function (lv) {                 /* heat star gained: radio + low brass stab */
    if (!sfxOn()) return; const t = A.t(); A.radio();
    const g = G(0, A.sfx), f = F('lowpass', 700, 2, g);
    [45, 48, 52].forEach(m => O('sawtooth', mtof(m + Math.min(lv || 2, 5) - 2), t + .05, E(g, t + .05, .045, .5, .02), f));
    f.frequency.setValueAtTime(1400, t + .05); f.frequency.exponentialRampToValueAtTime(400, t + .5);
  };
  A.chopperIn = function () {
    if (!sfxOn()) return; const t = A.t();
    sweep(t, 1.6, 150, 900, .12, .8, -.4);
    A.radio();
  };
  A.spotted = function () {
    if (!sfxOn()) return; const t = A.t(); A.radio();
    [0, .14, .28].forEach((d, i) => blip(i % 2 ? 1175 : 1568, t + d, .1, .05, 'square', null, 3200));
  };
  A.badge = function () {
    if (!sfxOn()) return; const t = A.t();
    [659, 880, 1319].forEach((f, i) => blip(f, t + i * .07, .3, .06, 'triangle', null));
    sweep(t, .5, 4000, 900, .06, 1); A.radio();
  };
  A.safehouse = function () {
    if (!sfxOn()) return; const t = A.t();
    [76, 81, 88].forEach((m, i) => { blip(mtof(m), t + i * .1, .5, .06, 'triangle'); blip(mtof(m), t + i * .1, .7, .03, 'sine', A.roomIn); });
  };
  A.jewelSpawn = function () {
    if (!sfxOn()) return; const t = A.t();
    [84, 91, 96].forEach((m, i) => blip(mtof(m), t + i * .06, .25, .035, 'sine', A.roomIn));
    [84, 91].forEach((m, i) => blip(mtof(m), t + i * .06, .1, .04, 'triangle'));
  };
  A.jewel = function () {
    if (!sfxOn()) return; const t = A.t();
    [81, 85, 88, 93, 97, 100].forEach((m, i) => { blip(mtof(m), t + i * .045, .2, .05, 'triangle'); blip(mtof(m + 12), t + i * .045, .4, .015, 'sine', A.roomIn); });
    A.hit(.4, .05, 9000, 'highpass', t + .05); A.duck(.6, .3);
  };
  A.jewelLost = function () { if (!sfxOn()) return; const t = A.t(); const o = blip(520, t, .3, .04, 'triangle'); o.frequency.exponentialRampToValueAtTime(220, t + .3); };
  /* power-ups: shared rising pickup chime + a per-kind signature */
  A.powerup = function (kind) {
    if (!sfxOn()) return; const t = A.t();
    [72, 79, 84].forEach((m, i) => blip(mtof(m), t + i * .05, .16, .045, 'square', null, 3800));
    blip(mtof(91), t + .15, .45, .02, 'sine', A.roomIn);
    if (kind === 'shield') { const g = G(0, A.sfx), f = F('lowpass', 600, 6, g), o = O('sawtooth', 110, t + .05, E(g, t + .05, .06, .5, .03), f); o.frequency.exponentialRampToValueAtTime(220, t + .4); f.frequency.exponentialRampToValueAtTime(2400, t + .35); }
    else if (kind === 'emp') A.emp();
    else if (kind === 'ghost') { const o = blip(880, t + .08, .6, .03, 'sine', A.roomIn); o.frequency.exponentialRampToValueAtTime(440, t + .6); const w = G(14); w.connect(o.frequency); O('sine', 7, t + .08, t + .7, w); }
    else if (kind === 'magnet') { const g = G(0, A.sfx), f = F('bandpass', 400, 3, g), o = O('square', 70, t + .05, E(g, t + .05, .05, .45, .02), f); f.frequency.exponentialRampToValueAtTime(1600, t + .4); o.frequency.linearRampToValueAtTime(90, t + .45); }
    else if (kind === 'overdrive') A.nitro();
  };
  A.emp = function () {                     /* electric discharge: zap sweep down + crackle */
    if (!sfxOn()) return; const t = A.t();
    const g = G(0, A.sfx), f = F('lowpass', 5000, 2, g), o = O('sawtooth', 1800, t, E(g, t, .08, .55, .005), f);
    o.frequency.exponentialRampToValueAtTime(60, t + .5); f.frequency.exponentialRampToValueAtTime(400, t + .5);
    for (let i = 0; i < 6; i++) A.hit(.03, .05, 3000 + Math.random() * 4000, 'bandpass', t + .04 + i * .06 + Math.random() * .03);
    const k = G(0, A.sfx), ko = O('sine', 140, t, E(k, t, .3, .35), k); ko.frequency.exponentialRampToValueAtTime(35, t + .3);
    A.duck(.5, .3);
  };
  A.shieldBreak = function () {             /* shield absorbs a hit: glassy ping + low thud */
    if (!sfxOn()) return; const t = A.t();
    const g = G(0, A.sfx), o = O('sine', 160, t, E(g, t, .4, .35, .002), g); o.frequency.exponentialRampToValueAtTime(50, t + .3);
    [1760, 2637, 3520].forEach((f, i) => blip(f, t + i * .02, .5, .03, 'sine', A.roomIn));
    sweep(t, .35, 3000, 600, .08, 1.5);
    A.duck(.4, .3);
  };
  A.puEnd = function () { if (!sfxOn()) return; const t = A.t(); blip(784, t, .1, .03, 'triangle'); blip(523, t + .08, .16, .03, 'triangle'); };

  /* stingers: musical punctuation, played on the sfx bus (so they follow the SFX toggle) */
  A.stinger = function (name, delay) {
    if (!sfxOn()) return; const t = A.t() + (delay || 0);
    const chord = (ms, at, dur, v, type, cut) => { const g = G(0, A.sfx), f = F('lowpass', cut || 2400, .8, g); g.gain.setValueAtTime(.0001, at); g.gain.exponentialRampToValueAtTime(v, at + .02); g.gain.setTargetAtTime(.0001, at + dur * .4, dur * .25); ms.forEach(m => { O(type || 'sawtooth', mtof(m), at, at + dur + .2, f).detune.value = (Math.random() - .5) * 14; }); const s = G(.7, A.roomIn); g.connect(s); return f; };
    if (name === 'heist') { A.cash(0, true); }
    else if (name === 'clear') {           /* A major resolve + sparkle */
      [69, 73, 76, 81, 85].forEach((m, i) => blip(mtof(m), t + i * .08, .4, .06, 'triangle'));
      chord([57, 61, 64, 69], t + .4, 1.6, .05, 'sawtooth', 2200);
      const k = G(0, A.sfx), ko = O('sine', 110, t + .4, E(k, t + .4, .3, .5), k); ko.frequency.exponentialRampToValueAtTime(45, t + .7);
      for (let i = 0; i < 6; i++) blip(mtof(93 + [0, 4, 7, 12][i % 4]), t + .45 + i * .06, .3, .018, 'sine', A.roomIn);
      A.duck(.2, 1.6); A.mood = 'after'; A.mixTo();
    } else if (name === 'busted') {        /* dark falling minor stab */
      const f = chord([45, 48, 51, 57], t + .05, 1.6, .07, 'sawtooth', 1800);
      f.frequency.setValueAtTime(1800, t + .05); f.frequency.exponentialRampToValueAtTime(220, t + 1.5);
      const g = G(0, A.sfx), o = O('triangle', 110, t + .05, E(g, t + .05, .18, 1.5, .01), g); o.frequency.exponentialRampToValueAtTime(55, t + 1.4);
      A.duck(.12, 1.4); A.mood = 'after'; A.mixTo();
    } else if (name === 'record') {        /* new best fanfare */
      [69, 73, 76, 81, 85, 88, 93].forEach((m, i) => blip(mtof(m), t + i * .055, .3, .055, i % 2 ? 'square' : 'triangle', null, 5000));
      chord([69, 73, 76, 81], t + .4, 1.4, .045, 'square', 3000);
      for (let i = 0; i < 10; i++) blip(2500 + Math.random() * 3000, t + .4 + Math.random() * .8, .15, .015, 'sine', A.roomIn);
      A.duck(.3, 1.2);
    } else if (name === 'wave') {          /* endless heat wave: riser + hit */
      sweep(t, 1.1, 200, 5000, .12, .9);
      const g = G(0, A.sfx), f = F('lowpass', 600, 3, g), o = O('sawtooth', 110, t, E(g, t, .07, 1, .3), f); o.frequency.exponentialRampToValueAtTime(330, t + .9); f.frequency.exponentialRampToValueAtTime(3000, t + .9);
      A.duck(.5, .8); A.fill = true;
    }
  };

  /* UI sounds for menus: HT.audio.ui('click'|'back'|'select'|'locked'|'hover'|'toggle') */
  A.ui = function (kind) {
    if (!A.ctx) A.init();
    if (!sfxOn()) return; const t = A.t();
    switch (kind) {
      case 'hover': blip(2400, t, .025, .012, 'sine'); break;
      case 'back': blip(784, t, .06, .04, 'triangle', null, 3000); blip(523, t + .05, .09, .04, 'triangle', null, 3000); break;
      case 'select': blip(659, t, .06, .045, 'square', null, 3200); blip(988, t + .055, .14, .045, 'square', null, 3200); blip(1976, t + .055, .2, .012, 'sine', A.roomIn); break;
      case 'locked': blip(155, t, .08, .07, 'square', null, 900); blip(147, t + .1, .12, .07, 'square', null, 900); break;
      case 'toggle': blip(1046, t, .04, .035, 'square', null, 3000); blip(1318, t + .035, .05, .03, 'square', null, 3000); break;
      default: { const o = blip(1300, t, .045, .04, 'triangle', null, 4000); o.frequency.exponentialRampToValueAtTime(900, t + .04); A.hit(.015, .02, 6000, 'highpass', t); }
    }
  };
})(window.HT);

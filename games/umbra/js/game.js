/* Umbra game: fixed 60 Hz loop, modes (demo / vs CPU / local 2P / online), events -> audio + fx, results. */
(function () {
  'use strict';
  var MMA = window.MMA = window.MMA || {};
  var G = MMA.game = {};
  var SIM = MMA.sim, PH = SIM.PHASE, M = SIM.M, R = MMA.renderer, UI = MMA.ui, A = MMA.audio;
  var DT = 1 / 60;

  G.mode = 'none'; G.state = null; G.ai = [null, null]; G.inject = [null, null];
  G.paused = false; G.acc = 0; G.info = null;
  var endFrame = -1, endShown = false, match = null, demoEndT = 0, lastFrame = -1;

  function net() { return MMA.net && MMA.net.session ? MMA.net.session : null; }
  G.inFight = function () { return G.mode === 'cpu' || G.mode === 'local' || G.mode === 'online' || G.mode === 'cvc' || G.mode === 'train'; };

  function begin(mode, names, opts) {
    opts = opts || {};
    G.mode = mode; G.paused = false; G.acc = 0; endFrame = -1; endShown = false; lastFrame = -1;
    G.inject = [null, null];
    MMA.input.twoPlayer = mode === 'local';
    MMA.input.clear();
    if (!opts.keepState) {
      var seed = (Math.random() * 2147483647) | 0;
      var ch = opts.chars || [G.charIndex(null), G.charIndex(null)];
      G.state = SIM.create(seed, { rounds: 3, roundTime: 3600, train: opts.train ? 1 : 0,
        arena: opts.arena != null ? opts.arena : G.arenaFor(ch[1]),
        p1: { name: names[0], char: ch[0] }, p2: { name: names[1], char: ch[1] } });
    }
    if (mode === 'online' && G.state) names = [cname(G.state.p[0].ch, names[0]), cname(G.state.p[1].ch, names[1])];
    G.info = { names: names, you: opts.you != null ? opts.you : -1, online: mode === 'online', rounds: 3, lv: opts.lv };
    R.clearFx();
    R.colors[1] = { rim: '#58e4ff', glove: '#1fc4ff', band: '#2fd0ff' };
    UI.applyColor();
    if (mode === 'online' && G.info.you === 1) { var c0 = R.colors[0]; R.colors[0] = { rim: '#58e4ff', glove: '#1fc4ff', band: '#2fd0ff' }; R.colors[1] = c0; }
    if (mode === 'demo') {
      UI.hideHud();
      if (A) { A.music(true); A.crowd(true); A.tension(0); }
      return;
    }
    UI.show(null);
    UI.hudFor(G.info);
    UI.tape(names, opts.lv);
    UI.touchControls(mode);
    UI.rotateHint(true);
    if (A) { A.unlock(); A.music(true); A.crowd(true); A.sfx('intro'); }
  }

  // character helpers: accept an id ('brakka'), an index, or null (= last pick / first registered)
  G.charIndex = function (c) {
    var CH = MMA.chars;
    if (typeof c === 'string') { var i = CH.index(c); if (i >= 0 && CH.get(i)) return i; }
    if (typeof c === 'number' && CH.get(c)) return c;
    var saved = null; try { saved = localStorage.getItem('mma.char'); } catch (e) {}
    if (saved && CH.get(saved)) return CH.index(saved);
    return Math.max(0, CH.first());
  };
  G.randomChar = function (not) {
    var L = MMA.chars.list(); if (!L.length) return 0;
    var pool = L.length > 1 ? L.filter(function (d) { return d.index !== not; }) : L;
    return pool[(Math.random() * pool.length) | 0].index;
  };
  G.arenaFor = function (ci) {
    var A = MMA.arenas, D = MMA.chars.get(ci);
    if (A && A.length) {
      if (D && D.homeArena) for (var i = 0; i < A.length; i++) if (A[i].id === D.homeArena) return i;
      return (Math.random() * A.length) | 0;
    }
    return (Math.random() * 3) | 0;
  };
  function pickChars(o, defP2) {
    o = o || {};
    var a = G.charIndex(o.p1 != null ? o.p1 : null);
    var b = o.p2 != null ? G.charIndex(o.p2) : defP2 != null ? defP2 : G.randomChar(a);
    return [a, b];
  }
  function cname(ci, fb) { var D = MMA.chars.get(ci); return D ? D.name : fb; }
  G.startDemo = function () {
    var a = G.randomChar(-1), b = G.randomChar(a);
    G.ai = [MMA.ai.create(1), MMA.ai.create(1)]; begin('demo', [cname(a, 'Vesper'), cname(b, 'Kade')], { chars: [a, b] });
  };
  // startCPU(level, {p1, p2, arena}) - p1/p2 are character ids or indexes; defaults: last pick vs random
  G.startCPU = function (level, o) {
    level = level == null ? 1 : level; o = o || {};
    var ch = pickChars(o);
    G.ai = [null, MMA.ai.create(level)];
    begin('cpu', [cname(ch[0], UI.name()), cname(ch[1], UI.cpuName(level))], { you: 0, lv: level, chars: ch, arena: o.arena });
  };
  G.startCPUvsCPU = function (level, o) {
    level = level == null ? 1 : level; o = o || {};
    var ch = pickChars(o);
    G.ai = [MMA.ai.create(level), MMA.ai.create(level)];
    begin('cvc', [cname(ch[0], 'CPU'), cname(ch[1], UI.cpuName(level))], { lv: level, chars: ch, arena: o.arena });
  };
  G.startLocal = function (o) {
    o = o || {}; var ch = pickChars(o);
    G.ai = [null, null]; begin('local', [cname(ch[0], UI.name()), cname(ch[1], 'Player 2')], { chars: ch, arena: o.arena });
  };
  // training: vs an idle dummy (or o.dummy = 'block' | 'cpu'), infinite health + meter, input display
  // training: drop the dummy straight into the dazed Eclipse window (repeats until training is restarted)
  G.practiceEclipse = function () {
    if (G.mode !== 'train' || !G.state) return false;
    SIM.practiceEclipse(G.state, 0); return true;
  };
  G.startTraining = function (c, o) {
    o = o || {}; var a = G.charIndex(c), b = o.p2 != null ? G.charIndex(o.p2) : G.randomChar(a);   // dummy: a random other fighter unless one was picked
    G.ai = [null, o.dummy === 'cpu' ? MMA.ai.create(o.level == null ? 1 : o.level) : null];
    G.dummy = o.dummy || 'idle';
    begin('train', [cname(a, UI.name()), cname(b, 'Dummy')], { you: 0, chars: [a, b], train: 1, arena: o.arena });
  };
  G.startOnline = function (m) {
    match = m; G.ai = [null, null];
    var me = UI.name(), opp = (m.opponent && m.opponent.name) || 'Opponent';
    var names = m.side === 0 ? [me, opp] : [opp, me];
    var S = net();
    if (S && S.state) G.state = S.state;
    begin('online', names, { you: m.side, keepState: !!(S && S.state) });
    if (!G.state) G.state = SIM.create(m.seed | 0, { p1: { name: names[0] }, p2: { name: names[1] } });
  };
  G.opponentLeft = function (reason) {
    if (G.mode !== 'online') return;
    var s = G.state;
    if (s && s.ph !== PH.END && match) {
      SIM.forfeit(s, match.side);
      UI.toast(reason === 'timeout' ? 'Opponent disconnected' : 'Opponent left the fight');
    }
    endFrame = s ? s.frame : 0;
    if (!endShown && s) { endShown = true; UI.results(s, G.info); var rb = document.querySelector('#results [data-act=rematch]'); if (rb) rb.hidden = true; }
  };
  G.onlineEnded = function () {
    if (G.mode !== 'online') return;
    UI.toast('You left the match'); G.home();
  };

  G.home = function () {
    if (G.mode === 'online' && MMA.net) try { MMA.net.leave(); } catch (e) {}
    match = null;
    var rb = document.querySelector('#results [data-act=rematch]'); if (rb) rb.hidden = false;
    G.startDemo();
    UI.show('home');
  };
  G.rematch = function () {
    if (G.mode === 'online') {
      var S = net(); if (!S || !S.rematch) return;
      var b = document.querySelector('#results [data-act=rematch] span'); if (b) b.textContent = 'Waiting for opponent…';
      S.rematch().then(function () {
        G.state = S.state; endFrame = -1; endShown = false; lastFrame = -1; R.clearFx();
        UI.show(null); UI.hudFor(G.info);
      }, function () { UI.toast('Rematch unavailable'); });
      return;
    }
    var c0 = G.state ? G.state.p[0].ch : null, c1 = G.state ? G.state.p[1].ch : null;
    if (G.mode === 'cpu') G.startCPU(G.info.lv, { p1: c0, p2: c1 });
    else if (G.mode === 'local') G.startLocal({ p1: c0, p2: c1 });
    else if (G.mode === 'cvc') G.startCPUvsCPU(G.info.lv, { p1: c0, p2: c1 });
    else if (G.mode === 'train') G.startTraining(c0, { p2: c1 });
  };
  G.pause = function () {
    if (!G.inFight() || G.mode === 'online' || endShown) { if (G.mode === 'online' && !endShown) { if (confirm('Leave this online fight?')) G.home(); } return; }
    G.paused = true; UI.show('pause');
  };
  G.resume = function () { G.paused = false; G.acc = 0; UI.show(null); };
  G.setInput = function (player, bits) { G.inject[player] = bits == null ? null : bits & 255; };

  /* ---------- events ---------- */
  var MUSEV = { roundStart: 1, fight: 1, roundEnd: 1, ko: 1, eclipse: 1, eclipseStamp: 1, eclipseMiss: 1, eclipseHit: 1, mercy: 1, end: 1 };
  function onEvent(e, s) {
    var t = e.t || e.type;
    if (R.fx) R.fx(e, s);
    if (!A) return;
    switch (t) {
      case 'swing': A.sfx('swing', e); break;   // audio reads the move from the event (never mutate sim events: rollback)
      case 'hit':
        A.sfx('hit', e);
        if (e.ctr && G.mode !== 'demo') UI.flash('COUNTER');
        if (navigator.vibrate && G.mode !== 'demo' && (G.info.you === 1 - e.p)) try { navigator.vibrate(e.hv >= 2 ? 40 : 15); } catch (x) {}
        break;
      case 'block': A.sfx('block', e); break;
      case 'whiff': A.sfx('whiff', e); break;
      case 'step': A.sfx('step'); break;
      case 'clinch': case 'td': case 'trip': case 'pummel': A.sfx('grab'); if (t === 'td' && G.mode !== 'demo') UI.flash('TAKEDOWN'); break;
      case 'sprawl': A.sfx('grab'); A.sfx('roar', { v: 0.4, d: 1 }); if (G.mode !== 'demo') UI.flash('SPRAWL'); break;
      case 'slam': A.sfx('slam'); break;
      case 'special': case 'super': if (G.mode === 'train' && UI.logSpecial) UI.logSpecial(SIM.moveName(e.mv).split('.').pop().replace(/_/g, ' ')); if (t === 'super') A.sfx('roar', { v: 0.5, d: 1 }); break;
      case 'eclipse': A.sfx('hush'); if (A.duck) (MMA.music && MMA.music.event ? 0 : A.duck(0.8, 2500)); break;   // hard cut to black and silence; the boom lands on the main blow (eclipseHit)
      case 'eclipseHit': if (e.main) { A.sfx('boom'); if (A.duck) A.duck(0.85, 1400); } else A.sfx('slam'); break;   // Finisher Combo blows
      case 'eclipseStamp': A.sfx('stamp'); A.sfx('roar', { v: 1.2, d: 4 }); break;
      case 'eclipseMiss': A.sfx('kd'); break;
      case 'mercy': A.sfx('bow'); break;
      case 'mercyStamp': A.sfx('stamp'); A.sfx('roar', { v: 0.7, d: 4 }); break;
      case 'clang': case 'clash': A.sfx(t, e); break;
      case 'parry': case 'proj': case 'catch': case 'projret': case 'guardbreak': A.sfx(t, e); break;   // audio dedupes these against its own state.ev scan
      case 'kd': A.sfx('kd'); if (G.mode !== 'demo') UI.flash('KNOCKDOWN'); break;
      case 'ko': A.sfx('ko'); if (s && s.ecl === 1) A.sfx('hush'); break;
      case 'fight': A.sfx('bell', { n: 1 }); break;
      case 'roundEnd': A.sfx('bell', { n: 3 }); break;
      case 'decision': case 'end': A.sfx('roar', { v: 1, d: 3 }); break;
      case 'escape': case 'standup': case 'refstand': A.sfx('grab'); break;
    }
    if (MUSEV[t] && MMA.music && MMA.music.event && G.mode !== 'demo') { try { MMA.music.event(t, e); } catch (er) {} }   // frame-accurate stingers (online events arrive deduped from net.newEvents)
  }

  /* ---------- fixed step ---------- */
  function tick() {
    var s = G.state, evs;
    if (G.mode === 'online') {
      var S = net();
      if (!S) return;
      S.tick(MMA.input.read(0));
      G.state = s = S.state;
      evs = S.newEvents ? S.newEvents() : [];
    } else {
      if (!s) return;
      var i0 = G.inject[0] != null ? G.inject[0] : G.ai[0] ? G.ai[0].think(s, 0) : MMA.input.read(0);
      var i1 = G.inject[1] != null ? G.inject[1] : G.ai[1] ? G.ai[1].think(s, 1) : G.mode === 'local' ? MMA.input.read(1) : G.mode === 'train' && G.dummy === 'block' ? 128 : 0;
      SIM.step(s, i0, i1);
      evs = s.ev;
    }
    for (var i = 0; i < evs.length; i++) {
      onEvent(evs[i], s);
      if ((evs[i].t || evs[i].type) === 'end' && endFrame < 0) endFrame = evs[i].frame != null ? evs[i].frame : s.frame;
    }
    if (s && A && A.frame) A.frame(s);   // projectile flight loops, draw/sheathe cues, unforwarded events (deduped in audio.js)
    if (s && A) {
      var lowHp = Math.min(s.p[0].hp, s.p[1].hp);
      A.tension(s.ph === PH.FIGHT ? (s.round - 1) * 0.25 + (1 - lowHp / 1000) * 0.6 + (s.tm < 900 ? 0.2 : 0) : 0.1);
    }
    checkEnd(s);
  }
  function checkEnd(s) {
    if (!s || s.ph !== PH.END) return;
    if (endFrame < 0) endFrame = s.frame;
    if (G.mode === 'demo') { if (s.frame - endFrame > 150) G.startDemo(); return; }
    if (endShown || s.frame - endFrame < 100) return;
    if (G.mode === 'online') { var S = net(); if (S && S.confirmedFrame != null && S.confirmedFrame < endFrame) return; }
    endShown = true;
    UI.results(s, G.info);
  }

  // MMA.game.update(dt) is the manual-stepping hook (headless tests); once used, the rAF loop stops stepping
  G.manual = false;
  G.update = function (dt) { G.manual = true; step(dt); };
  function step(dt) {
    if (G.paused || !G.state && G.mode !== 'online') return;
    G.acc += Math.min(dt, 0.25);
    var n = 0;
    while (G.acc >= DT && n < 8) { tick(); G.acc -= DT; n++; }
    if (n >= 8) G.acc = 0;
  }

  // body class while an Eclipse plays so the HUD can step aside: eclipse-window (dazed, input open), eclipse-cine (cinematic / stamp / mercy)
  function eclClass(s) {
    var e = s && (s.ph === SIM.PHASE.KO || s.ph === SIM.PHASE.END) ? s.ecl | 0 : 0, b = document.body; if (!b) return;
    b.classList.toggle('eclipse-window', e === 1); b.classList.toggle('eclipse-cine', e === 2 || e === 4 || e === 5 || e === 6);
  }
  MMA.renderFrame = function () {
    var s = G.state;
    R.render(s);
    eclClass(s);
    if (s && G.mode !== 'demo') {
      var info = G.info;
      if (G.mode === 'online') { var S = net(); if (S) { info.ping = S.ping; info.waiting = S.status === 'waiting' || S.waiting; } }
      UI.hud(s, info);
      if (UI.extras) UI.extras(s, info);
    }
  };
  MMA.render = function (state) { R.render(state); };

  MMA.debug = function () {
    var s = G.state;
    if (!s) return { mode: G.mode };
    return {
      mode: G.mode, paused: G.paused, screen: UI.current(), frame: s.frame, phase: ['INTRO', 'FIGHT', 'ROUNDEND', 'KO', 'END'][s.ph], phT: s.phT,
      round: s.round, timer: s.tm, hs: s.hs, ts: s.ts, winner: s.winner, method: SIM.METHOD[s.method], hash: SIM.hash(s), endShown: endShown,
      cards: s.cards,
      p: s.p.map(function (f) {
        return { move: SIM.moveName(f.move), mf: f.mq >> 2, pose: MMA.pose.keyName(f.move, f), x: +(f.x / SIM.FX).toFixed(1), face: f.face, hp: f.hp, sta: f.sta, leg: f.leg, kd: f.kd, stats: f.st.slice() };
      })
    };
  };

  /* ---------- boot ---------- */
  var last = 0;
  function frame(t) {
    var dt = last ? (t - last) / 1000 : DT; last = t;
    if (!G.manual) { step(dt); MMA.renderFrame(); }
    requestAnimationFrame(frame);
  }
  function boot() {
    R.init(document.getElementById('cv'));
    UI.init();
    if (A) A.bindUnlock();
    addEventListener('keydown', function (e) {
      if (e.target && /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return;
      if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
        if (G.paused) G.resume();
        else if (G.inFight() && !endShown) G.pause();
        else if (UI.current() && UI.current() !== 'home' && UI.current() !== 'results') UI.back();
      } else if ((e.key === 'm' || e.key === 'M') && A) { A.setMuted(!A.isMuted()); document.body.classList.toggle('muted', A.isMuted()); }
    });
    document.addEventListener('visibilitychange', function () { if (document.hidden && G.inFight() && G.mode !== 'online' && !endShown) G.pause(); });
    addEventListener('resize', function () { UI.rotateHint(G.inFight() && !endShown); });
    MMA.input.active = function () { return G.inFight() && !G.paused; };
    G.startDemo();
    UI.show('home');
    // ?room=CODE share links
    var code = null;
    try { code = MMA.net && MMA.net.linkCode ? MMA.net.linkCode() : new URLSearchParams(location.search).get('room'); } catch (e) {}
    if (code) { if (MMA.net) UI.select('online', { join: code }); else UI.toast('Online coming soon'); }
    requestAnimationFrame(frame);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();

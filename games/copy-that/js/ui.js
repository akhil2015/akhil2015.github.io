/* Heat Trail — UI: screens, HUD, overlays. Implements the HT.ui contract. */
(function (HT) {
  const $ = id => document.getElementById(id);
  const U = HT.ui = {};
  const SCREENS = ['start', 'levels', 'garage', 'settings', 'ranks', 'pause', 'busted', 'cleared'];
  let level = 0, gi = 0, resetArm = 0, lastMoney = -1, bannerT = null;

  function show(id) { SCREENS.forEach(s => $(s).classList.toggle('off', s !== id)); }
  function hud(on) { $('hud').classList.toggle('off', !on); if (!on) { U.hint(null); $('banner').classList.remove('on'); } }
  const starStr = (n, of) => '★'.repeat(n) + '<i>' + '★'.repeat(of - n) + '</i>';
  const endlessOpen = () => HT.save.open > 3;

  /* ---------- navigation ---------- */
  U.go = function (s) {
    show(s); hud(false); HT.mode = 'title';
    if (HT.title && HT.title.enter) HT.title.enter(s);
    if (s === 'start') renderStart();
    if (s === 'levels') renderLevels();
    if (s === 'garage') { gi = HT.save.skin; renderGarage(); }
    if (s === 'settings') renderSettings();
    if (s === 'ranks') renderRanks();
    HT.audio.startMusic('title'); HT.audio.setLayer(3);
    const f = document.querySelector('#' + s + ' .ui button'); if (f && matchMedia('(hover:hover)').matches) f.focus({ preventScroll: true });
  };
  U.play = function (k) {
    level = k; show(null); hud(true); lastMoney = -1;
    if (HT.title && HT.title.setSkin) HT.title.setSkin(HT.save.skin);
    HT.mode = 'game'; HT.game.start(k);
    HT.audio.startMusic('game'); HT.audio.setLayer(1);
  };
  function backToMenu() { if (HT.game.quit) HT.game.quit(); U.go(level < 0 ? 'start' : 'levels'); }

  /* ---------- start ---------- */
  function renderStart() {
    renderWho();
    $('mStars').textContent = HT.totalStars();
    $('mBest').textContent = HT.fmt(HT.save.best || 0);
    const b = $('bEndless'); b.disabled = !endlessOpen(); b.lastChild.textContent = 'Endless'; b.title = endlessOpen() ? '' : 'Clear district 3 to unlock';
  }
  $('bPlay').onclick = () => U.go('levels');
  $('bEndless').onclick = () => { if (endlessOpen()) U.play(-1); };
  $('bGarage').onclick = () => U.go('garage');
  $('bSettings').onclick = () => U.go('settings');
  $('bRanks').onclick = () => U.go('ranks');

  /* ---------- driver name + leaderboard (Google Sheet via window.LB) ---------- */
  const LB = window.LB || { ready: false, name: () => '', setName: () => { }, submit: () => Promise.resolve(null), top: () => Promise.resolve(null), clean: s => s };
  let rkMode = 'endless', rkReq = 0;
  function renderWho() { const n = LB.name(); $('bWho').textContent = n ? 'Driving as ' + n + ' · change' : 'Set your driver name'; }
  U.askName = function () { $('nameIn').value = LB.name(); $('nameErr').textContent = ''; $('name').classList.remove('off'); setTimeout(() => $('nameIn').focus(), 300); };
  $('bWho').onclick = U.askName;
  $('nameForm').onsubmit = e => {
    e.preventDefault();
    const n = LB.clean($('nameIn').value);
    if (n.length < 2) { $('nameErr').textContent = 'At least 2 characters, please.'; return; }
    LB.setName(n); $('nameIn').blur(); $('name').classList.add('off'); renderWho();
  };
  $('rkTabs').onclick = e => { const b = e.target.closest('button'); if (!b) return; rkMode = b.dataset.m; renderRanks(); };
  function rkRow(rank, name, score, me) {
    const li = document.createElement('li'); li.className = 'rk' + (me ? ' me' : '') + (rank <= 3 ? ' r' + rank : '');
    const a = document.createElement('span'); a.className = 'rn'; a.textContent = rank;
    const b = document.createElement('span'); b.className = 'rname'; b.textContent = name + (me ? ' (you)' : '');
    const c = document.createElement('b'); c.textContent = rkMode === 'endless' ? HT.fmt(score) : score + ' ★';
    li.append(a, b, c); return li;
  }
  function renderRanks() {
    $('rkTabs').querySelectorAll('button').forEach(b => b.setAttribute('aria-selected', String(b.dataset.m === rkMode)));
    const list = $('rkList'), note = $('rkNote'), req = ++rkReq; list.innerHTML = '';
    if (!LB.ready) { note.textContent = 'The global leaderboard is not connected in this copy of the game.'; return; }
    note.textContent = 'Loading…';
    LB.top(rkMode, 50).then(rows => {
      if (req !== rkReq) return;
      if (!rows) { note.textContent = 'The leaderboard can\'t be reached right now. Try again in a moment.'; return; }
      const me = rows.findIndex(r => r.me);
      note.textContent = !rows.length ? 'No scores yet. Be the first.' : me >= 0 ? 'You are #' + (me + 1) + ' of ' + rows.length + '.' : 'Top drivers' + (rkMode === 'endless' ? ' in Endless heat.' : ' by stars.');
      rows.forEach((r, i) => list.appendChild(rkRow(i + 1, r.name, r.score, r.me)));
    });
  }
  function postRank(el, mode, score, meta) {
    el.hidden = true;
    if (!LB.ready || !(score > 0)) return;
    LB.submit(mode, score, meta).then(r => {
      if (!r || !r.rank) return;
      el.textContent = 'Global rank #' + r.rank + (mode === 'endless' ? ' in Endless' : ' by stars') + '  ›';
      el.hidden = false; el.onclick = () => { rkMode = mode; if (HT.game.quit) HT.game.quit(); U.go('ranks'); };
    });
  }
  document.querySelectorAll('[data-go]').forEach(b => b.onclick = () => { if (b.closest('#garage') && HT.title.setSkin) HT.title.setSkin(HT.save.skin); U.go(b.dataset.go); });

  /* ---------- levels ---------- */
  function renderLevels() {
    $('lvStars').textContent = '★ ' + HT.totalStars() + '/30';
    const rows = HT.LEVELS.map((L, k) => {
      const lock = k + 1 > HT.save.open, st = HT.save.stars[k] || 0;
      return '<button class="lvl" data-k="' + k + '"' + (lock ? ' disabled' : '') + ' aria-label="District ' + (k + 1) + ', ' + L.name + (lock ? ', locked' : ', ' + st + ' of 3 stars') + '">' +
        '<span class="n"' + (!lock && HT.world && HT.world.THEMES && HT.world.THEMES[L.theme] ? ' style="color:' + HT.world.THEMES[L.theme].accent + '"' : '') + '>' + (k + 1) + '</span><span><span class="t">' + L.name + '</span><br><span class="d">' + (lock ? 'Clear district ' + k + ' to unlock' : L.blurb + ' · ' + L.goal + ' heists') + '</span></span>' +
        '<span class="s">' + (lock ? '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>' : starStr(st, 3)) + '</span></button>';
    });
    rows.push('<button class="lvl end" data-k="-1"' + (endlessOpen() ? '' : ' disabled') + '><span class="n">∞</span><span><span class="t">Endless heat</span><br><span class="d">' + (endlessOpen() ? 'Record ' + HT.fmt(HT.save.best || 0) : 'Clear district 3 to unlock') + '</span></span><span class="s"></span></button>');
    $('lvList').innerHTML = rows.join('');
  }
  $('lvList').onclick = e => { const b = e.target.closest('button'); if (b && !b.disabled) U.play(+b.dataset.k); };

  /* ---------- garage ---------- */
  function renderGarage() {
    const s = HT.SKINS[gi], have = HT.totalStars(), lock = have < s.stars, eq = HT.save.skin === gi;
    $('gName').textContent = s.name;
    $('gStat').textContent = lock ? 'Needs ' + s.stars + ' stars (you have ' + have + ')' : eq ? 'Equipped' : 'Unlocked';
    $('gUse').disabled = lock || eq; $('gUse').textContent = eq ? 'EQUIPPED' : lock ? 'LOCKED' : 'EQUIP';
    $('gDots').innerHTML = HT.SKINS.map((k, i) => '<span class="' + (i === gi ? 'on ' : '') + (have < k.stars ? 'lock' : '') + '" style="background:' + k.body + '"></span>').join('');
    if (HT.title && HT.title.setSkin) HT.title.setSkin(gi);
  }
  $('gPrev').onclick = () => { gi = (gi + HT.SKINS.length - 1) % HT.SKINS.length; renderGarage(); HT.audio.tone(500, .05, 'triangle', .05); };
  $('gNext').onclick = () => { gi = (gi + 1) % HT.SKINS.length; renderGarage(); HT.audio.tone(600, .05, 'triangle', .05); };
  $('gUse').onclick = () => { HT.save.skin = gi; HT.persist(); renderGarage(); HT.audio.tone(880, .1, 'square', .05); HT.audio.tone(1320, .14, 'square', .05, null, .08); HT.buzz(15); };

  /* ---------- settings ---------- */
  function renderSettings() {
    document.querySelectorAll('.tg').forEach(b => {
      const k = b.dataset.k, v = HT.settings[k], on = k === 'quality' ? v === 'high' : !!v;
      b.setAttribute('aria-pressed', on); b.querySelector('.v').textContent = k === 'quality' ? (on ? 'High' : 'Low') : (on ? 'On' : 'Off');
    });
    $('bReset').textContent = 'Reset progress';
  }
  document.querySelectorAll('.tg').forEach(b => b.onclick = () => {
    const k = b.dataset.k;
    HT.settings[k] = k === 'quality' ? (HT.settings.quality === 'high' ? 'low' : 'high') : !HT.settings[k];
    HT.saveSettings(); HT.audio.apply(); if (k === 'quality' && HT.applyQuality) HT.applyQuality(); renderSettings();
  });
  $('bReset').onclick = () => {
    if (Date.now() - resetArm > 3000) { resetArm = Date.now(); $('bReset').textContent = 'Tap again to erase stars, unlocks and record'; return; }
    HT.save = { open: 1, stars: [], best: 0, skin: 0, tut: false, cash: 0 }; HT.persist(); resetArm = 0; renderSettings();
    $('bReset').textContent = 'Progress erased'; if (HT.title.setSkin) HT.title.setSkin(0);
  };

  /* ---------- in-game contract ---------- */
  U.hud = function (o) {
    if (o.money !== lastMoney) { const m = $('money'); m.textContent = HT.fmt(o.money); if (lastMoney >= 0 && o.money > lastMoney) { m.classList.remove('pop'); void m.offsetWidth; m.classList.add('pop'); } lastMoney = o.money; }
    const h = HT.clamp(o.heat | 0, 0, 5); $('heat').innerHTML = '★'.repeat(h) + '<i>' + '★'.repeat(5 - h) + '</i>';
    $('goal').textContent = o.goal || ''; $('goal').className = o.goalExit ? 'exit' : '';
    $('mult').textContent = o.mult || '';
    $('heli').style.display = o.helicopter ? 'inline' : 'none';
    $('label').textContent = o.label || '';
    const nf = $('nfill'); nf.style.width = (HT.clamp(o.nitro == null ? 1 : o.nitro, 0, 1) * 100) + '%';
    nf.className = o.nitroActive ? 'active' : (o.nitro < 1 ? 'charging' : '');
  };
  U.float = function (text, color, x, y, size) {
    const d = document.createElement('div'); d.className = 'fl'; d.textContent = text; d.style.color = color || '#fff'; d.style.fontSize = (size || 24) + 'px';
    d.style.left = x + 'px'; d.style.top = y + 'px'; $('floats').appendChild(d); setTimeout(() => d.remove(), 1150);
  };
  U.banner = function (t, s, ms) {
    $('bnT').textContent = t || ''; $('bnS').textContent = s || ''; $('banner').classList.add('on');
    clearTimeout(bannerT); bannerT = setTimeout(() => $('banner').classList.remove('on'), ms || 1800);
  };
  U.hint = function (t) { const h = $('hint'); if (t) { h.textContent = t; h.classList.add('on'); } else h.classList.remove('on'); };
  U.flash = function (rgb, s) {
    const f = $('flash'); f.style.transition = 'none'; f.style.background = 'rgb(' + (rgb || '255,255,255') + ')'; f.style.opacity = HT.clamp(s == null ? .3 : s, 0, .8);
    void f.offsetWidth; f.style.transition = 'opacity .45s ease-out'; f.style.opacity = 0;
  };
  U.busted = function (st) {
    hud(false);
    $('xWho').textContent = st.caughtBy ? 'Caught by ' + st.caughtBy : '';
    $('xTake').textContent = HT.fmt(st.money || 0);
    $('xNew').hidden = !st.newBest;
    $('xHeists').textContent = st.endless ? st.heists : st.heists + '/' + st.goal;
    $('xTime').textContent = Math.round(st.time || 0) + 's';
    $('xClose').textContent = st.closes || 0;
    $('xSub').textContent = st.endless ? 'Record ' + HT.fmt(st.best || HT.save.best || 0) : (HT.LEVELS[st.level] ? 'District ' + (st.level + 1) + ' · ' + HT.LEVELS[st.level].name : '');
    $('xMenu').textContent = st.endless ? 'Main menu' : 'Districts';
    if (st.endless) postRank($('xRank'), 'endless', st.money || 0, { heists: st.heists, time: Math.round(st.time || 0), closes: st.closes });
    else $('xRank').hidden = true;
    show('busted'); setTimeout(() => $('xRetry').focus({ preventScroll: true }), 50);
  };
  U.cleared = function (st) {
    hud(false);
    $('cName').textContent = 'District ' + (st.level + 1) + ' · ' + (st.name || '');
    $('cStars').innerHTML = starStr(HT.clamp(st.stars | 0, 0, 3), 3);
    $('cTake').textContent = HT.fmt(st.money || 0);
    $('cTime').textContent = (st.time || 0).toFixed(1) + 's'; $('cPar').textContent = 'Par ' + st.par + 's';
    $('cCash').textContent = HT.fmt(st.cashTarget || 0); $('cClose').textContent = st.closes || 0;
    $('cNext').style.display = st.last ? 'none' : '';
    postRank($('cRank'), 'stars', HT.totalStars(), { level: st.level + 1, stars: st.stars, money: st.money, time: st.time });
    show('cleared');
    HT.audio.setLayer(3);
  };
  U.pause = function () {
    if (HT.mode !== 'game' || !HT.game || (HT.game.isPaused && HT.game.isPaused())) return;
    if (HT.game.pause) HT.game.pause(); show('pause');
  };

  $('pauseBtn').onclick = e => { e.stopPropagation(); U.pause(); };
  $('pResume').onclick = () => { show(null); HT.game.resume(); };
  $('pRestart').onclick = () => { show(null); hud(true); lastMoney = -1; HT.game.retry(); HT.audio.setLayer(1); };
  $('pQuit').onclick = backToMenu;
  $('xRetry').onclick = () => { show(null); hud(true); lastMoney = -1; HT.game.retry(); HT.audio.setLayer(1); };
  $('xMenu').onclick = backToMenu;
  $('cRetry').onclick = () => { show(null); hud(true); lastMoney = -1; HT.game.retry(); HT.audio.setLayer(1); };
  $('cNext').onclick = () => U.play(level + 1);
  $('cMenu').onclick = backToMenu;

  if (!LB.name()) setTimeout(U.askName, 900);   // first launch: ask for a driver name

  document.addEventListener('visibilitychange', () => { if (document.hidden && HT.mode === 'game') U.pause(); });
  const unlockAudio = () => { HT.audio.init(); };
  addEventListener('pointerdown', unlockAudio, true); addEventListener('keydown', unlockAudio, true);
  addEventListener('keydown', e => {
    if (HT.mode !== 'title') return;
    if (e.key === 'Escape' && $('start').classList.contains('off') && $('pause').classList.contains('off')) U.go('start');
  });
})(window.HT);

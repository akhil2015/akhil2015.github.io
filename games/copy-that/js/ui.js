/* Heat Trail — UI: screens, HUD, overlays. Implements the HT.ui contract. */
(function (HT) {
  const $ = id => document.getElementById(id);
  const U = HT.ui = {};
  const SCREENS = ['start', 'levels', 'garage', 'settings', 'ranks', 'pause', 'busted', 'cleared'];
  let level = 0, gi = 0, mi = 0, resetArm = 0, lastMoney = -1, bannerT = null;

  /* result/pause screens ignore taps for a moment after appearing, so a finger still on the screen
     from driving can't hit Home/Districts/Retry by accident */
  const shownAt = {}, GUARD = ['pause', 'busted', 'cleared'];
  let lastClick = 0;
  document.addEventListener('click', e => {
    if (e.target.closest && e.target.closest('button') && !e.target.closest('#garage, #lvList')) { const n = performance.now(); if (n - lastClick < 350) { e.preventDefault(); e.stopImmediatePropagation(); return; } lastClick = n; }   // rapid double tap on buttons
    for (const id of GUARD) { const sc = $(id); if (sc && sc.contains(e.target) && performance.now() - (shownAt[id] || 0) < 600) { e.preventDefault(); e.stopImmediatePropagation(); return; } }
  }, true);
  function show(id) { if (id) shownAt[id] = performance.now(); SCREENS.forEach(s => $(s).classList.toggle('off', s !== id)); if (id) { clearTimeout(bannerT); $('banner').classList.remove('on'); } }
  function hud(on) { $('hud').classList.toggle('off', !on); if (!on) { U.hint(null); $('banner').classList.remove('on'); } }
  const uiSfx = k => { try { if (HT.audio && HT.audio.ui) HT.audio.ui(k); } catch (e) { } };
  const endlessOpen = () => HT.save.open > 3;

  /* ---------- navigation ---------- */
  U.go = function (s) {
    show(s); hud(false); HT.mode = 'title';
    if (HT.title && HT.title.enter) HT.title.enter(s);
    if (s === 'start') renderStart();
    if (s === 'levels') renderLevels();
    if (s === 'garage') { gi = HT.save.skin | 0; mi = HT.save.model | 0; renderGarage(); }
    if (s === 'settings') renderSettings();
    if (s === 'ranks') renderRanks();
    HT.audio.startMusic('title'); HT.audio.setLayer(3);
    const f = document.querySelector('#' + s + ' .ui button'); if (f && matchMedia('(hover:hover)').matches) f.focus({ preventScroll: true });
  };
  U.play = function (k) {
    level = k; show(null); hud(true); lastMoney = -1;
    if (HT.title && HT.title.setModel) HT.title.setModel(HT.save.model | 0);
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
  function renderWho() { const n = LB.name(); $('bWho').textContent = n ? 'DRIVER: ' + n + ' [edit]' : 'Set your driver name'; }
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
  document.querySelectorAll('[data-go]').forEach(b => b.onclick = () => { if (b.closest('#garage') && HT.title.setSkin) { if (HT.title.setModel) HT.title.setModel(HT.save.model | 0); HT.title.setSkin(HT.save.skin); } U.go(b.dataset.go); });

  /* ---------- levels ---------- */
  const SVGNS = 'http://www.w3.org/2000/svg';
  const STAR = 'M12 2.6l2.85 5.95 6.5.85-4.75 4.55 1.2 6.45L12 17.3l-5.8 3.1 1.2-6.45L2.65 9.4l6.5-.85z';
  const ICON = {
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    bag: '<path d="M6 8h12l1 12H5z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>',
    cash: '<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="2.6"/>',
    clock: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M10 2h4"/>',
    play: '<path d="M8 5.5v13l10.5-6.5z" fill="currentColor" stroke="none"/>',
    trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 20h8"/>'
  };
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const icon = (k, cls) => { const s = document.createElementNS(SVGNS, 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('class', 'ic ' + (cls || '')); s.innerHTML = ICON[k]; return s; };
  const starRow = (n, cls) => { const w = el('span', cls); for (let i = 0; i < 3; i++) { const s = document.createElementNS(SVGNS, 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('class', i < n ? 'on' : ''); s.innerHTML = '<path d="' + STAR + '"/>'; w.appendChild(s); } return w; };
  const accentOf = L => (HT.world && HT.world.THEMES && HT.world.THEMES[L.theme] && HT.world.THEMES[L.theme].accent) || '#ffc23d';

  /* tiny generated skyline per district (numbers + theme constants only) */
  function skyline(L, k, ac) {
    const r = HT.mulberry(L.seed * 7919 + 3), t = L.theme, id = 'sk' + k, f = n => n.toFixed(1);
    const water = t === 'harbor' || t === 'docks' || t === 'bridges' || t === 'kingpin', base = water ? 66 : 74;
    let o = '<defs><linearGradient id="' + id + 'g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#05070e"/><stop offset=".75" stop-color="' + ac + '" stop-opacity=".38"/><stop offset="1" stop-color="' + ac + '" stop-opacity=".1"/></linearGradient>' +
      '<linearGradient id="' + id + 'b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1a2034"/><stop offset="1" stop-color="#0a0d17"/></linearGradient></defs>' +
      '<rect width="88" height="88" fill="url(#' + id + 'g)"/>';
    // moon + far haze
    o += '<circle cx="' + f(18 + r() * 52) + '" cy="' + f(12 + r() * 8) + '" r="4.5" fill="#fff" opacity=".18"/>';
    if (t === 'kingpin' || t === 'financial' || t === 'downtown') for (let i = 0; i < 2; i++) { const x = 20 + r() * 48, a = (r() - .5) * 40; o += '<path d="M' + f(x) + ' ' + base + 'L' + f(x + a - 6) + ' 0L' + f(x + a + 6) + ' 0Z" fill="' + ac + '" opacity=".12"/>'; }
    // back row
    let x = -2; while (x < 90) { const w = 7 + r() * 9, h = 14 + r() * 26; o += '<rect x="' + f(x) + '" y="' + f(base - h) + '" width="' + f(w) + '" height="' + f(h + 1) + '" fill="#141a2c" opacity=".9"/>'; x += w + .6; }
    // front row
    const tall = { financial: [24, 52], kingpin: [22, 56], uptown: [18, 42], projects: [22, 36], downtown: [14, 40], oldtown: [10, 22], market: [8, 20], harbor: [8, 24], docks: [6, 16], bridges: [8, 26] }[t] || [12, 34];
    x = -3 + r() * 3; let tallest = { h: 0 };
    while (x < 90) {
      const w = (t === 'projects' ? 14 : t === 'docks' ? 13 : 8) + r() * 8, h = tall[0] + r() * (tall[1] - tall[0]), y = base - h;
      o += '<rect x="' + f(x) + '" y="' + f(y) + '" width="' + f(w) + '" height="' + f(h + 2) + '" fill="url(#' + id + 'b)"/>';
      if (t === 'oldtown' || t === 'market') o += '<path d="M' + f(x - .5) + ' ' + f(y) + 'L' + f(x + w / 2) + ' ' + f(y - 5 - r() * 3) + 'L' + f(x + w + .5) + ' ' + f(y) + 'Z" fill="#1a2034"/>';
      if (t === 'docks') o += '<rect x="' + f(x) + '" y="' + f(y) + '" width="' + f(w) + '" height="1.2" fill="' + ac + '" opacity=".5"/>';
      if (h > tallest.h) tallest = { x, w, y, h };
      for (let wy = y + 3; wy < base - 3; wy += 4.2) for (let wx = x + 1.8; wx < x + w - 2; wx += 3.4) if (r() < (t === 'docks' ? .12 : .34)) o += '<rect x="' + f(wx) + '" y="' + f(wy) + '" width="1.5" height="1.9" fill="' + (r() < .82 ? ac : '#fff') + '" opacity="' + f(.55 + r() * .45) + '"/>';
      x += w + 1 + r() * 2;
    }
    if (t === 'financial' || t === 'kingpin') { const c = tallest.x + tallest.w / 2; o += '<path d="M' + f(c) + ' ' + f(tallest.y - (t === 'kingpin' ? 14 : 9)) + 'V' + f(tallest.y) + '" stroke="#2a3350" stroke-width="1.4"/><circle cx="' + f(c) + '" cy="' + f(tallest.y - (t === 'kingpin' ? 14 : 9)) + '" r="1.5" fill="#ff3b4e"/>'; }
    if (t === 'harbor' || t === 'docks') for (let i = 0; i < (t === 'docks' ? 2 : 1); i++) { const cx = 14 + i * 44 + r() * 14; o += '<path d="M' + f(cx) + ' ' + base + 'V' + (base - 44) + 'M' + f(cx - 6) + ' ' + (base - 42) + 'H' + f(cx + 22) + 'M' + f(cx) + ' ' + (base - 50) + 'L' + f(cx + 20) + ' ' + (base - 42) + 'M' + f(cx + 18) + ' ' + (base - 42) + 'V' + (base - 30) + '" stroke="' + ac + '" stroke-width="1.6" fill="none" opacity=".85"/>'; }
    if (t === 'bridges') o += '<path d="M-2 ' + (base - 8) + 'H90" stroke="#2a3350" stroke-width="2.4"/><path d="M8 ' + base + 'V' + (base - 34) + 'M58 ' + base + 'V' + (base - 34) + 'M8 ' + (base - 32) + 'Q33 ' + (base - 4) + ' 58 ' + (base - 32) + 'Q74 ' + (base - 16) + ' 90 ' + (base - 12) + 'M-2 ' + (base - 14) + 'Q4 ' + (base - 22) + ' 8 ' + (base - 32) + '" stroke="' + ac + '" stroke-width="1.4" fill="none"/>';
    if (t === 'market') { o += '<path d="M-2 ' + (base - 20) + 'Q22 ' + (base - 12) + ' 44 ' + (base - 20) + 'T90 ' + (base - 20) + '" stroke="#3a3048" fill="none"/>'; for (let i = 0; i < 9; i++) { const lx = 2 + i * 10, ly = base - 20 + Math.sin(i * 1.57) * 3 + 3; o += '<circle cx="' + lx + '" cy="' + f(ly) + '" r="1.9" fill="' + (i % 2 ? '#ffcf3d' : ac) + '"/>'; } }
    if (t === 'uptown') for (let i = 0; i < 6; i++) { const tx = 4 + i * 15 + r() * 4; o += '<circle cx="' + f(tx) + '" cy="' + (base - 3) + '" r="' + f(3.5 + r() * 2) + '" fill="#123026"/>'; }
    if (t === 'projects') o += '<path d="M-2 ' + (base - 7) + 'H90" stroke="' + ac + '" stroke-dasharray="1 2" opacity=".5"/>';
    if (water) { o += '<rect y="' + base + '" width="88" height="' + (88 - base) + '" fill="#060a14"/>'; for (let i = 0; i < 7; i++) o += '<rect x="' + f(r() * 80) + '" y="' + f(base + 3 + r() * (82 - base)) + '" width="' + f(4 + r() * 10) + '" height="1" fill="' + ac + '" opacity="' + f(.25 + r() * .4) + '"/>'; }
    else o += '<rect y="' + base + '" width="88" height="' + (88 - base) + '" fill="#080b13"/><rect y="' + base + '" width="88" height="1" fill="' + ac + '" opacity=".5"/>';
    const s = document.createElementNS(SVGNS, 'svg'); s.setAttribute('viewBox', '0 0 88 88'); s.setAttribute('preserveAspectRatio', 'xMidYMax slice'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('class', 'sky'); s.innerHTML = o; return s;
  }

  function nextLevel() {
    const open = Math.min(HT.save.open || 1, HT.LEVELS.length), st = HT.save.stars;
    if (!st[open - 1]) return open - 1;                       // newest unlocked, not yet cleared
    for (let k = 0; k < open; k++) if ((st[k] || 0) < 3) return k; // otherwise the first one missing stars
    return -2;
  }

  function chip(ic, txt, title, extra) { const c = el('span', 'chip'); c.appendChild(icon(ic)); const t = el('span', '', txt); if (extra) t.appendChild(el('span', 'lg', extra)); c.appendChild(t); if (title) c.title = title; return c; }

  function renderLevels() {
    const have = HT.totalStars(), max = HT.LEVELS.length * 3, open = Math.min(HT.save.open || 1, HT.LEVELS.length), nx = nextLevel();
    const prog = $('lvStars'); prog.textContent = ''; prog.setAttribute('aria-label', have + ' of ' + max + ' stars');
    const pt = el('span', 'pt'); const one = starRow(1, 'one'); one.removeChild(one.lastChild); one.removeChild(one.lastChild); pt.appendChild(one); pt.appendChild(el('b', '', String(have))); pt.appendChild(el('span', '', '/' + max)); prog.appendChild(pt);
    const bar = el('span', 'bar'); const fill = el('i'); fill.style.width = (have / max * 100).toFixed(1) + '%'; bar.appendChild(fill); prog.appendChild(bar);
    $('lvSub').textContent = open + ' of ' + HT.LEVELS.length + ' unlocked';

    const list = $('lvList'); list.textContent = '';
    HT.LEVELS.forEach((L, k) => {
      const lock = k + 1 > open, st = HT.save.stars[k] || 0, ac = accentOf(L), isNext = k === nx;
      const b = el('button', 'dc' + (lock ? ' lock' : '') + (isNext ? ' next' : '') + (st === 3 ? ' perfect' : st ? ' done' : ''));
      b.type = 'button'; b.dataset.k = k; b.style.setProperty('--ac', ac); b.style.setProperty('--i', k);
      if (lock) b.setAttribute('aria-disabled', 'true');
      b.setAttribute('aria-label', 'District ' + (k + 1) + ', ' + L.name + (lock ? ', locked. Clear ' + HT.LEVELS[k - 1].name + ' to unlock' : ', ' + st + ' of 3 stars. ' + L.goal + ' heists, cash target ' + HT.fmt(L.cash) + ', par ' + L.par + ' seconds'));
      const art = el('span', 'art'); art.appendChild(skyline(L, k, ac));
      art.appendChild(el('span', 'num', String(k + 1).padStart(2, '0')));
      if (lock) art.appendChild(icon('lock', 'lk'));
      b.appendChild(art);
      const body = el('span', 'bd');
      const code = el('span', 'code', 'District ' + String(k + 1).padStart(2, '0') + ' // '); code.appendChild(el('span', 'st', lock ? 'Locked' : st === 3 ? 'Perfect' : st ? 'Cleared' : 'Open')); body.appendChild(code);
      const top = el('span', 'top'); top.appendChild(el('span', 'nm', L.name)); if (!lock) top.appendChild(starRow(st, 'dst')); body.appendChild(top);
      if (lock) {
        const u = el('span', 'unl'); u.appendChild(icon('lock')); u.appendChild(el('span', '', 'Clear ' + HT.LEVELS[k - 1].name + ' to unlock')); body.appendChild(u);
      } else {
        body.appendChild(el('span', 'bl', L.blurb));
        const ch = el('span', 'chips');
        ch.appendChild(chip('bag', String(L.goal), 'Heists to clear', ' heists'));
        ch.appendChild(chip('cash', HT.fmt(L.cash), 'Cash target for a star'));
        ch.appendChild(chip('clock', L.par + 's', 'Par time for a star'));
        body.appendChild(ch);
      }
      b.appendChild(body);
      if (isNext) { art.appendChild(el('span', 'tag', st ? 'GO FOR 3' : 'NEXT JOB')); const g = el('span', 'go'); g.appendChild(icon('play')); b.appendChild(g); }
      list.appendChild(b);
    });

    const eo = endlessOpen();
    list.appendChild(el('div', 'dsep', 'Bonus mode'));
    const e = el('button', 'dc end' + (eo ? '' : ' lock')); e.type = 'button'; e.dataset.k = -1; e.style.setProperty('--ac', '#ff3b4e'); e.style.setProperty('--i', HT.LEVELS.length);
    if (!eo) e.setAttribute('aria-disabled', 'true');
    e.setAttribute('aria-label', 'Endless heat' + (eo ? ', record ' + HT.fmt(HT.save.best || 0) : ', locked. Clear district 3 to unlock'));
    const ea = el('span', 'art'); ea.appendChild(el('span', 'num inf', '∞')); if (!eo) ea.appendChild(icon('lock', 'lk')); e.appendChild(ea);
    const eb = el('span', 'bd'); const ec = el('span', 'code', 'Bonus // '); ec.appendChild(el('span', 'st', eo ? 'Online' : 'Locked')); eb.appendChild(ec); const et = el('span', 'top'); et.appendChild(el('span', 'nm', 'Endless heat')); eb.appendChild(et);
    if (eo) { eb.appendChild(el('span', 'bl', HT.ENDLESS.blurb)); const ch = el('span', 'chips'); ch.appendChild(chip('trophy', 'Record ' + HT.fmt(HT.save.best || 0))); eb.appendChild(ch); }
    else { const u = el('span', 'unl'); u.appendChild(icon('lock')); u.appendChild(el('span', '', 'Clear ' + HT.LEVELS[2].name + ' to unlock')); eb.appendChild(u); }
    e.appendChild(eb); list.appendChild(e);

    // bring the next job into view
    const tgt = list.querySelector('.dc.next');
    list.scrollTop = 0;
    if (tgt) requestAnimationFrame(() => { const y = tgt.offsetTop - list.offsetTop - (list.clientHeight - tgt.offsetHeight) / 2; list.scrollTop = Math.max(0, y); });
  }
  $('lvList').onclick = e => {
    const b = e.target.closest('button.dc'); if (!b) return;
    if (b.getAttribute('aria-disabled') === 'true') {
      b.classList.remove('nope'); void b.offsetWidth; b.classList.add('nope');
      HT.buzz(30); uiSfx('locked');
      return;
    }
    uiSfx('select'); HT.buzz(12);
    U.play(+b.dataset.k);
  };

  /* ---------- garage ---------- */
  /* model + paint are picked separately; EQUIP saves both (only when both are unlocked) */
  function renderGarage() {
    const s = HT.SKINS[gi], md = HT.MODELS[mi], have = HT.totalStars(), lock = have < s.stars, mlock = have < md.stars;
    const eq = HT.save.skin === gi && (HT.save.model | 0) === mi;
    $('gmLab').textContent = 'MODEL ' + String(mi + 1).padStart(2, '0') + '/' + String(HT.MODELS.length).padStart(2, '0');
    $('gmName').textContent = md.name;
    $('gmTag').textContent = mlock ? 'Needs ' + md.stars + ' ★ (you have ' + have + ')' : md.tag;
    $('gmTag').classList.toggle('lk', mlock); $('gmod').classList.toggle('lk', mlock);
    $('gName').textContent = s.name;
    $('gStat').textContent = lock ? 'Needs ' + s.stars + ' ★ (you have ' + have + ')' : md.fixed ? 'Fixed livery · trim only' : HT.save.skin === gi ? 'Equipped' : 'Unlocked';
    $('gStat').classList.toggle('lk', lock);
    $('gUse').disabled = lock || mlock || eq; $('gUse').textContent = eq ? 'EQUIPPED' : (lock || mlock) ? 'LOCKED' : 'EQUIP';
    $('gDots').innerHTML = HT.SKINS.map((k, i) => '<span class="' + (i === gi ? 'on ' : '') + (have < k.stars ? 'lock' : '') + '" style="background:' + k.body + '"></span>').join('');
    $('gmPips').innerHTML = HT.MODELS.map((k, i) => '<span class="' + (i === mi ? 'on ' : '') + (have < k.stars ? 'lock' : '') + '"></span>').join('');
    if (HT.title && HT.title.setModel) HT.title.setModel(mi);
    if (HT.title && HT.title.setSkin) HT.title.setSkin(gi);
  }
  $('gPrev').onclick = () => { gi = (gi + HT.SKINS.length - 1) % HT.SKINS.length; renderGarage(); HT.audio.tone(500, .05, 'triangle', .05); };
  $('gNext').onclick = () => { gi = (gi + 1) % HT.SKINS.length; renderGarage(); HT.audio.tone(600, .05, 'triangle', .05); };
  $('gmPrev').onclick = () => { mi = (mi + HT.MODELS.length - 1) % HT.MODELS.length; renderGarage(); HT.audio.tone(440, .06, 'triangle', .05); };
  $('gmNext').onclick = () => { mi = (mi + 1) % HT.MODELS.length; renderGarage(); HT.audio.tone(540, .06, 'triangle', .05); };
  $('gUse').onclick = () => {
    if (HT.totalStars() < Math.max(HT.SKINS[gi].stars, HT.MODELS[mi].stars)) return;
    HT.save.skin = gi; HT.save.model = mi; HT.persist(); renderGarage(); HT.audio.tone(880, .1, 'square', .05); HT.audio.tone(1320, .14, 'square', .05, null, .08); HT.buzz(15);
  };

  /* ---------- settings ---------- */
  function renderSettings() {
    document.querySelectorAll('.tg').forEach(b => {
      const k = b.dataset.k, v = HT.settings[k], on = k === 'quality' ? v === 'high' : !!v;
      b.setAttribute('aria-pressed', on); b.querySelector('.v').textContent = k === 'quality' ? (on ? 'High' : 'Low') : (on ? 'On' : 'Off');
    });
    $('bReset').lastChild.textContent = 'Reset progress';
  }
  document.querySelectorAll('.tg').forEach(b => b.onclick = () => {
    const k = b.dataset.k;
    HT.settings[k] = k === 'quality' ? (HT.settings.quality === 'high' ? 'low' : 'high') : !HT.settings[k];
    HT.saveSettings(); HT.audio.apply(); if (k === 'quality' && HT.applyQuality) HT.applyQuality(); renderSettings();
  });
  $('bReset').onclick = () => {
    if (Date.now() - resetArm > 3000) { resetArm = Date.now(); $('bReset').lastChild.textContent = 'Tap again to erase all'; uiSfx('locked'); return; }
    HT.save = { open: 1, stars: [], best: 0, skin: 0, model: 0, tut: false, cash: 0 }; HT.persist(); resetArm = 0; renderSettings(); if (HT.title.setModel) HT.title.setModel(0);
    $('bReset').lastChild.textContent = 'Progress erased'; if (HT.title.setSkin) HT.title.setSkin(0);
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
    if (o.pu) puChips(o.pu);
  };
  /* active power-up chips (bottom-right): built once, then only class + bar width change */
  const puEls = {};
  function puChips(p) {
    const box = $('pups'); if (!box || !HT.POWERUPS) return;
    for (const k of HT.PU_KEYS) {
      const D = HT.POWERUPS[k], v = HT.clamp(p[k] || 0, 0, 1);
      let e = puEls[k];
      if (!e) {
        const el = document.createElement('div'); el.className = 'pu'; el.style.setProperty('--c', D.color);
        el.innerHTML = '<b></b><i><s></s></i>'; el.firstChild.textContent = D.dur ? D.name : D.name + ' · 1 hit';
        box.appendChild(el); e = puEls[k] = { el, bar: el.querySelector('s'), on: false, w: -1 };
      }
      const on = v > 0;
      if (on !== e.on) { e.el.classList.toggle('on', on); e.on = on; }
      if (on) { const w = Math.round(v * 100); if (w !== e.w) { e.bar.style.width = w + '%'; e.w = w; } }
    }
  }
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
    $('xMenu').querySelector('.gl').textContent = st.endless ? 'Home' : 'Districts'; $('xMenu').querySelector('use').setAttribute('href', st.endless ? '#i-home' : '#i-pin');
    if (st.endless) postRank($('xRank'), 'endless', st.money || 0, { heists: st.heists, time: Math.round(st.time || 0), closes: st.closes });
    else $('xRank').hidden = true;
    show('busted'); setTimeout(() => $('xRetry').focus({ preventScroll: true }), 50);
  };
  U.cleared = function (st) {
    hud(false);
    $('cName').textContent = 'District ' + (st.level + 1) + ' · ' + (st.name || '');
    const cs = $('cStars'); cs.textContent = ''; cs.setAttribute('aria-label', (st.stars | 0) + ' of 3 stars'); cs.appendChild(starRow(HT.clamp(st.stars | 0, 0, 3), 'bigstars'));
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
    if (HT.game.pause) HT.game.pause();
    $('pQuit').querySelector('.gl').textContent = level < 0 ? 'Home' : 'Districts'; $('pQuit').querySelector('use').setAttribute('href', level < 0 ? '#i-home' : '#i-pin'); $('pQuit').setAttribute('aria-label', level < 0 ? 'Quit to main menu' : 'Quit to districts');
    show('pause');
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

  /* menu click sounds (district cards play their own) */
  document.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || b.disabled || b.closest('#lvList') || /^g(Prev|Next|Use)$/.test(b.id) || b.id === 'pauseBtn' && HT.mode !== 'game') return;
    const back = b.classList.contains('back') && b.dataset.go || /^(pQuit|xMenu|cMenu)$/.test(b.id);
    uiSfx(back ? 'back' : b.classList.contains('tg') ? 'toggle' : /^(bPlay|pResume|xRetry|cNext|cRetry|pRestart|bEndless)$/.test(b.id) ? 'select' : 'click');
  }, true);

  if (!LB.name()) setTimeout(U.askName, 900);   // first launch: ask for a driver name

  document.addEventListener('visibilitychange', () => { if (document.hidden && HT.mode === 'game') U.pause(); });
  const unlockAudio = () => { HT.audio.init(); };
  /* iOS only unlocks audio on touchend/click; capture on window so stopPropagation can't swallow it, keep listening to recover from 'interrupted' */
  ['pointerdown', 'pointerup', 'touchend', 'mousedown', 'click', 'keydown'].forEach(ev => addEventListener(ev, unlockAudio, { capture: true, passive: true }));
  addEventListener('keydown', e => {
    if (HT.mode !== 'title') return;
    if (e.key === 'Escape' && $('start').classList.contains('off') && $('pause').classList.contains('off')) U.go('start');
  });
})(window.HT);

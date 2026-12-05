/* Tower to Heaven: global leaderboard.
   Two backends: the Google Sheet web app (window.LB, when the site is hosted, e.g. GitHub Pages),
   or the Claude artifact database (scores/<viewer id>: { name, classic, zen, gale, t }). */
(function (S) {
  'use strict';
  var B = S.board = { state: 'connecting', SHOW: 10 }; // connecting | online | offline | readonly
  var db = null, uid = null, mine = null, cache = {}, writing = Promise.resolve();

  function withTimeout(p, ms) {
    return Promise.race([p, new Promise(function (res) { setTimeout(function () { res(null); }, ms); })]);
  }
  function set(st) { B.state = st; if (S.ui && S.ui.boardState) S.ui.boardState(); }

  var sheet = !!(window.LB && window.LB.ready);
  B.init = function () {
    if (sheet) {
      // one name across the arcade: adopt the shared name, or share ours
      if (window.LB.name() && !S.save.name) { S.save.name = window.LB.name(); S.persist('name'); }
      else if (S.save.name) window.LB.setName(S.save.name);
      set('online'); return;
    }
    if (!window.claude || typeof window.claude.use !== 'function') { set('offline'); return; }
    withTimeout(Promise.all([window.claude.use('db'), window.claude.use('user')]), 10000).then(function (r) {
      if (!r || !r[0] || !r[1]) { set('offline'); return; }
      db = r[0];
      return r[1].id().then(function (id) {
        if (!id) { set('offline'); return; }
        uid = id;
        return db.doc('scores/' + uid).get().then(function (snap) {
          mine = snap.exists ? Object.assign({}, snap.data()) : null;
          set('online');
          B.sync(); // push any bests set before the board was reachable
        });
      });
    }).catch(function () { set('offline'); });
  };

  function clean(n) { return String(n || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 16); }
  B.clean = clean;

  /* write this player's row when their name or a best changed; one write at a time */
  /* every finished run: logs it to the sheet (which keeps the best), or posts bests to the artifact db */
  B.run = function (mode, floors, meta) {
    if (sheet) { if (floors > 0) window.LB.submit(mode, floors, meta); return; }
    B.sync();
  };
  B.sync = function () {
    if (sheet) { window.LB.setName(S.save.name || ''); return; }
    if (B.state !== 'online' || !uid) return;
    var sv = S.save, name = clean(sv.name) || 'Builder';
    var row = { name: name, classic: sv.best.classic || 0, zen: sv.best.zen || 0, gale: sv.best.gale || 0 };
    if (mine) {
      // never lower a best that the board already holds (another device may be ahead)
      ['classic', 'zen', 'gale'].forEach(function (m) { row[m] = Math.max(row[m], +mine[m] || 0); });
      if (mine.name === row.name && mine.classic === row.classic && mine.zen === row.zen && mine.gale === row.gale) return;
    } else if (!row.classic && !row.zen && !row.gale) return; // nothing worth posting yet
    row.t = Date.now();
    var ref = db.doc('scores/' + uid);
    writing = writing.then(function () {
      return ref.set(row).then(function () { mine = row; cache = {}; }).catch(function (e) {
        if (e && e.code === 'invalid_argument') set('readonly');
      });
    });
  };

  /* top 50 for a mode; cb(rows|null, myRank) */
  B.top = function (mode, cb) {
    if (sheet) {
      Promise.all([window.LB.top(mode, B.SHOW), window.LB.rank(mode)]).then(function (res) {
        var rows = res[0], me = res[1];
        if (!rows) { cb(null); return; }
        var out = rows.map(function (r) { return { id: r.id, name: r.name, floors: r.score }; });
        var rk = 0; rows.forEach(function (r, i) { if (r.me && !rk) rk = i + 1; });
        cb(out, rk || (me && me.rank) || 0, me ? { rank: rk || me.rank, floors: me.score, total: me.total } : null);
      });
      return;
    }
    if (B.state !== 'online' && B.state !== 'readonly') { cb(null); return; }
    if (cache[mode] && Date.now() - cache[mode].at < 15000) { var c = cache[mode].rows, k = rank(c); cb(c.slice(0, B.SHOW), k, k ? { rank: k, floors: c[k - 1].floors, total: 0 } : null); return; }
    withTimeout(db.collection('scores').orderBy(mode, 'desc').limit(50).get(), 10000).then(function (snap) {
      if (!snap) { cb(null); return; }
      var rows = [];
      snap.docs.forEach(function (d) {
        var v = d.data() || {}, f = Math.floor(+v[mode] || 0);
        if (f > 0) rows.push({ id: d.id, name: clean(v.name) || 'Builder', floors: f });
      });
      cache[mode] = { rows: rows, at: Date.now() };
      var rk = rank(rows); cb(rows.slice(0, B.SHOW), rk, rk ? { rank: rk, floors: rows[rk - 1].floors, total: 0 } : null);
    }).catch(function () { cb(null); });
  };
  function rank(rows) { for (var i = 0; i < rows.length; i++) if (rows[i].id === uid) return i + 1; return 0; }
  B.me = function () { return sheet ? window.LB.id() : uid; };
})(SS);

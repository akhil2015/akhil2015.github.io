/* Studio leaderboard client. Backend chosen by lb-config.js:
     { supabase: 'https://<ref>.supabase.co', key: '<anon public key>', game }  -> Supabase (preferred)
     { url: '<Apps Script /exec URL>', game }                                   -> Google Sheet (legacy)
   window.LB = { ready, name(), setName(n), id(), submit(mode, score, meta) -> Promise<{best, rank}|null>,
                 top(mode, limit) -> Promise<rows|null> }
   Posts are text/plain so the browser sends no CORS preflight (Apps Script cannot answer one). */
(function () {
  'use strict';
  var cfg = window.LB_CONFIG || {}, URL = cfg.url || '', GAME = cfg.game || '';
  var SB = (cfg.supabase || '').replace(/\/+$/, ''), KEY = cfg.key || '';
  var sbH = { apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json' };
  function get(k, d) { try { var v = localStorage.getItem('arcade.' + k); return v == null ? d : v; } catch (e) { return d; } }
  function set(k, v) { try { localStorage.setItem('arcade.' + k, v); } catch (e) {} }
  function clean(n) { return String(n || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 16); }
  var pid = get('pid', '');
  if (!/^[a-z0-9]{8,40}$/i.test(pid)) {
    pid = '';
    var a = new Uint8Array(12);
    try { crypto.getRandomValues(a); } catch (e) { for (var i = 0; i < 12; i++) a[i] = Math.random() * 256; }
    for (var j = 0; j < 12; j++) pid += ('0' + a[j].toString(16)).slice(-2);
    set('pid', pid);
  }
  function timeout(p, ms) { return Promise.race([p, new Promise(function (r) { setTimeout(function () { r(null); }, ms); })]); }
  var cache = {};

  window.LB = {
    ready: !!(GAME && ((SB && KEY) || URL)),
    clean: clean,
    id: function () { return pid; },
    name: function () { return clean(get('name', '')); },
    setName: function (n) { set('name', clean(n)); },
    submit: function (mode, score, meta) {
      if (!this.ready || !(score > 0)) return Promise.resolve(null);
      var body = JSON.stringify({ game: GAME, mode: mode, id: pid, name: this.name() || 'Player', score: Math.floor(score), meta: meta || {} });
      cache = {};
      if (SB) {
        var rpc = JSON.stringify({ p_game: GAME, p_mode: mode, p_id: pid, p_name: this.name() || 'Player', p_score: Math.floor(score), p_meta: meta || {} });
        return timeout(fetch(SB + '/rest/v1/rpc/submit_score', { method: 'POST', headers: sbH, body: rpc })
          .then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { return j && j.ok ? j : null; }).catch(function () { return null; }), 12000);
      }
      return timeout(fetch(URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: body })
        .then(function (r) { return r.json(); }).then(function (j) { return j && j.ok ? j : null; }).catch(function () { return null; }), 12000);
    },
    /* this player's real position on the board: { rank, score, total } or null (not on the board / offline) */
    rank: function (mode) {
      if (!this.ready || !SB) return Promise.resolve(null);
      var base = SB + '/rest/v1/scores?game=eq.' + encodeURIComponent(GAME) + '&mode=eq.' + encodeURIComponent(mode);
      var cnt = function (q) {
        return fetch(base + '&select=player_id' + q, { headers: Object.assign({ Prefer: 'count=exact', Range: '0-0' }, sbH) })
          .then(function (r) { var m = /\/(\d+)/.exec(r.headers.get('content-range') || ''); return r.ok && m ? +m[1] : null; });
      };
      return timeout(fetch(base + '&select=best,updated&player_id=eq.' + encodeURIComponent(pid), { headers: sbH })
        .then(function (r) { return r.ok ? r.json() : null; }).then(function (rows) {
          var me = rows && rows[0]; if (!me || !(me.best > 0)) return null;
          var ahead = '&or=' + encodeURIComponent('(best.gt.' + me.best + ',and(best.eq.' + me.best + ',updated.lt."' + me.updated + '"))');
          return Promise.all([cnt(ahead), cnt('&best=gt.0')]).then(function (c) {
            return c[0] == null ? null : { rank: c[0] + 1, score: +me.best, total: c[1] || 0 };
          });
        }).catch(function () { return null; }), 12000);
    },
    top: function (mode, limit) {
      if (!this.ready) return Promise.resolve(null);
      var key = mode + ':' + (limit || 50);
      if (cache[key] && Date.now() - cache[key].at < 15000) return Promise.resolve(cache[key].rows);
      var n = Math.min(100, limit || 50), req;
      if (SB) req = fetch(SB + '/rest/v1/scores?select=id:player_id,name,score:best&game=eq.' + encodeURIComponent(GAME) + '&mode=eq.' + encodeURIComponent(mode) +
        '&best=gt.0&order=best.desc,updated.asc&limit=' + n, { headers: sbH }).then(function (r) { return r.ok ? r.json() : null; }).then(function (rows) { return rows ? { ok: true, rows: rows } : null; });
      else req = fetch(URL + '?action=top&game=' + encodeURIComponent(GAME) + '&mode=' + encodeURIComponent(mode) + '&limit=' + n).then(function (r) { return r.json(); });
      return timeout(req.then(function (j) {
        if (!j || !j.ok) return null;
        var rows = j.rows.map(function (r) { return { id: String(r.id), name: clean(r.name) || 'Player', score: +r.score || 0, me: String(r.id) === pid }; });
        cache[key] = { rows: rows, at: Date.now() };
        return rows;
      }).catch(function () { return null; }), 12000);
    }
  };
})();

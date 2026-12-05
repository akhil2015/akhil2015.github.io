/* Tower to Heaven: core namespace, helpers, storage and save data.
   Classic script: everything hangs off the global SS object. */
var SS = window.SS = window.SS || {};
(function (S) {
  'use strict';
  S.$ = function (id) { return document.getElementById(id); };
  S.rand = function (a, b) { return a + Math.random() * (b - a); };
  S.clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
  S.lerp = function (a, b, t) { return a + (b - a) * t; };
  S.smooth = function (t) { return t * t * (3 - 2 * t); };
  S.rng = function (seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  S.hash = function (s) {
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  };
  S.fmt = function (n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); };

  /* localStorage, namespaced ss.*, never throws */
  S.store = {
    get: function (k, d) {
      try { var v = localStorage.getItem('ss.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; }
    },
    set: function (k, v) { try { localStorage.setItem('ss.' + k, JSON.stringify(v)); } catch (e) {} },
    clear: function () {
      try {
        var ks = [];
        for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (k && k.indexOf('ss.') === 0) ks.push(k); }
        ks.forEach(function (k) { localStorage.removeItem(k); });
      } catch (e) {}
    }
  };


  var KEYS = ['name', 'best', 'owned', 'newBuilds', 'skin', 'mode', 'settings', 'missions', 'tut', 'windTip', 'stats'];
  S.save = {};
  S.loadSave = function () {
    var st = S.store, sv = S.save;
    var nm = st.get('name', ''); sv.name = typeof nm === 'string' ? nm.slice(0, 16) : '';
    var b = st.get('best', {}) || {};
    sv.best = { classic: +b.classic || 0, zen: +b.zen || 0, gale: +b.gale || 0 };
    sv.owned = st.get('owned', ['stone']);
    if (!Array.isArray(sv.owned)) sv.owned = ['stone'];
    if (sv.owned.indexOf('stone') < 0) sv.owned.push('stone');
    // builds unlocked by height that the player has not looked at yet (drives the "new" dot)
    var nbs = st.get('newBuilds', []);
    sv.newBuilds = Array.isArray(nbs) ? nbs.filter(function (id) { return typeof id === 'string'; }) : [];
    sv.skin = st.get('skin', 'stone');
    if (sv.owned.indexOf(sv.skin) < 0) sv.skin = 'stone';
    sv.mode = st.get('mode', 'classic');
    if (!S.MODES[sv.mode]) sv.mode = 'classic';
    var s = st.get('settings', {}) || {};
    sv.settings = {
      music: s.music !== false, sfx: s.sfx !== false, haptics: s.haptics !== false,
      quality: 'high'   // always full graphics: no quality setting
    };
    sv.missions = st.get('missions', null);
    sv.tut = +st.get('tut', 0) || 0;
    sv.windTip = +st.get('windTip', 0) || 0;
    var x = st.get('stats', {}) || {};
    sv.stats = { runs: +x.runs || 0, floors: +x.floors || 0, perfects: +x.perfects || 0, gusts: +x.gusts || 0 };
    S.dropLegacy();
  };
  // the old coin economy is gone: drop its key from saves made before the change
  S.dropLegacy = function () { try { localStorage.removeItem('ss.coins'); } catch (e) {} };
  S.persist = function (k) {
    (k ? [k] : KEYS).forEach(function (key) { S.store.set(key, S.save[key]); });
  };
  S.resetSave = function () { S.store.clear(); S.loadSave(); };

  S.buzz = function (p) {
    if (!S.save.settings || !S.save.settings.haptics) return;
    try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) {}
  };
})(SS);

/* Brinkfall: core namespace, helpers, storage (bf.*), shared player name (arcade.name). */
var BF = window.BF = window.BF || {};
(function (B) {
  'use strict';
  B.$ = function (id) { return document.getElementById(id); };
  B.clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
  B.lerp = function (a, b, t) { return a + (b - a) * t; };
  B.smooth = function (t) { t = B.clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  B.easeOut = function (t) { t = B.clamp(t, 0, 1); return 1 - Math.pow(1 - t, 3); };
  B.easeIn = function (t) { t = B.clamp(t, 0, 1); return t * t * t; };
  B.rng = function (seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  B.hash = function (s) {
    var h = 2166136261; s = String(s);
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  };
  B.esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  };
  B.clone = function (o) { return o == null ? o : JSON.parse(JSON.stringify(o)); };

  /* six seat colours: readable on grass + stone, distinct for colour-blind pairs by lightness too */
  B.COLORS = [
    { name: 'Coral', hex: '#ff5a54', dark: '#c8322f' },
    { name: 'Sky', hex: '#3a86ff', dark: '#2357c4' },
    { name: 'Sun', hex: '#ffc21f', dark: '#cf8f00' },
    { name: 'Mint', hex: '#18c6bd', dark: '#0d8a84' },
    { name: 'Plum', hex: '#9a5cff', dark: '#6a33c9' },
    { name: 'Rose', hex: '#ff6fb8', dark: '#cc3f86' }
  ];
  B.color = function (seat) { return B.COLORS[((seat | 0) % 6 + 6) % 6]; };

  /* localStorage, namespaced bf.*, never throws */
  B.store = {
    get: function (k, d) { try { var v = localStorage.getItem('bf.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem('bf.' + k, JSON.stringify(v)); } catch (e) {} }
  };
  B.save = {};
  B.loadSave = function () {
    var s = B.store.get('settings', {}) || {};
    B.save.settings = { music: s.music !== false, sfx: s.sfx !== false, haptics: s.haptics !== false };
    B.save.tut = +B.store.get('tut', 0) || 0;
    var st = B.store.get('stats', {}) || {};
    B.save.stats = { matches: +st.matches || 0, wins: +st.wins || 0 };
    B.save.bots = B.clamp(+B.store.get('bots', 3) || 3, 1, 5);
  };
  B.persist = function (k) { B.store.set(k, B.save[k]); };

  /* player name is shared across Bluexebra games */
  B.cleanName = function (n) { return String(n || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 16); };
  B.name = function () { try { return B.cleanName(localStorage.getItem('arcade.name')); } catch (e) { return ''; } };
  B.setName = function (n) {
    n = B.cleanName(n);
    try { localStorage.setItem('arcade.name', n); } catch (e) {}
    try { if (B.net && typeof B.net.setName === 'function') B.net.setName(n); } catch (e) {}
    return n;
  };

  B.buzz = function (p) {
    if (!B.save.settings || !B.save.settings.haptics) return;
    try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) {}
  };

  /* net availability: the multiplayer layer is optional (practice still works without it) */
  B.hasNet = function () {
    return !!(B.net && typeof B.net.create === 'function' && typeof B.net.on === 'function' && B.netOk);
  };
})(BF);

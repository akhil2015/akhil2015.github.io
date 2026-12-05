/* Umbra input: keyboard (P1 / P2) + touch (virtual stick + 4 buttons, one or two clusters). read(player) -> 8-bit. */
(function () {
  'use strict';
  var MMA = window.MMA = window.MMA || {};
  var I = MMA.input = {};
  var B = { L: 1, R: 2, U: 4, D: 8, P: 16, K: 32, G: 64, BL: 128 };
  var keys = {};
  I.twoPlayer = false;
  var K1 = { KeyA: B.L, KeyD: B.R, KeyW: B.U, KeyS: B.D, KeyJ: B.P, KeyK: B.K, KeyL: B.G, Space: B.BL, KeyI: B.BL };
  var K2 = { ArrowLeft: B.L, ArrowRight: B.R, ArrowUp: B.U, ArrowDown: B.D, Numpad1: B.P, Numpad2: B.K, Numpad3: B.G, Numpad0: B.BL,
    Comma: B.P, Period: B.K, Slash: B.G, ShiftRight: B.BL };
  var touch = [0, 0];       // touch bits per player
  var stick = [0, 0];

  function typing(e) { return e.target && /^(INPUT|TEXTAREA)$/.test(e.target.tagName); }
  addEventListener('keydown', function (e) {
    if (typing(e)) return;
    if (K1[e.code] || K2[e.code]) { keys[e.code] = true; if (I.active && I.active()) e.preventDefault(); }
  });
  addEventListener('keyup', function (e) { keys[e.code] = false; });
  addEventListener('blur', function () { keys = {}; touch = [0, 0]; stick = [0, 0]; });

  // queued macro frames (touch Special button): played back one per read()
  var macros = [[], []];
  I.macro = function (player, frames) { macros[player] = frames.slice(); };
  I.read = function (player) {
    if (macros[player] && macros[player].length) return macros[player].shift() & 255;
    var bits = 0, k;
    if (player === 0) {
      for (k in K1) if (keys[k]) bits |= K1[k];
      if (!I.twoPlayer) for (k in K2) if (keys[k]) bits |= K2[k];
    } else if (I.twoPlayer) {
      for (k in K2) if (keys[k]) bits |= K2[k];
    }
    bits |= touch[player] | stick[player];
    if ((bits & 3) === 3) bits &= ~3;
    if ((bits & 12) === 12) bits &= ~12;
    return bits & 255;
  };
  I.clear = function () { keys = {}; touch = [0, 0]; stick = [0, 0]; macros = [[], []]; };

  /* ---------- touch ----------
     el: container with [data-pad=player] zones (each holding .knob) and [data-btn=bit][data-player] buttons */
  I.bindTouch = function (root) {
    var pads = {};     // pointerId -> {player, cx, cy, el}
    var btns = {};     // pointerId -> {player, bit, el}
    function padMove(pd, x, y) {
      var dx = x - pd.cx, dy = y - pd.cy, d = Math.sqrt(dx * dx + dy * dy), max = 46;
      var kx = d > max ? dx / d * max : dx, ky = d > max ? dy / d * max : dy;
      if (pd.knob) pd.knob.style.transform = 'translate(' + kx + 'px,' + ky + 'px)';
      var b = 0;
      if (d > 16) {
        if (Math.abs(dx) > Math.abs(dy) * 0.9) b = dx > 0 ? B.R : B.L;
        else b = dy > 0 ? B.D : B.U;
      }
      stick[pd.player] = b;
      pd.el.setAttribute('data-dir', b === B.L ? 'l' : b === B.R ? 'r' : b === B.U ? 'u' : b === B.D ? 'd' : '');
    }
    root.addEventListener('pointerdown', function (e) {
      var t = e.target.closest('[data-pad],[data-btn]');
      if (!t) return;
      e.preventDefault();
      try { t.setPointerCapture(e.pointerId); } catch (x) {}
      var pl = +(t.getAttribute('data-player') || 0);
      if (t.hasAttribute('data-pad')) {
        var r = t.getBoundingClientRect(), base = t.querySelector('.base');
        var pd = { player: pl, cx: e.clientX, cy: e.clientY, el: t, knob: t.querySelector('.knob') };
        if (base) { base.style.left = (e.clientX - r.left) + 'px'; base.style.top = (e.clientY - r.top) + 'px'; t.classList.add('on'); }
        pads[e.pointerId] = pd; padMove(pd, e.clientX, e.clientY);
      } else {
        var bit = +t.getAttribute('data-btn');
        btns[e.pointerId] = { player: pl, bit: bit, el: t };
        touch[pl] |= bit; t.classList.add('on');
        if (navigator.vibrate) try { navigator.vibrate(8); } catch (x) {}
      }
    }, { passive: false });
    root.addEventListener('pointermove', function (e) {
      var pd = pads[e.pointerId];
      if (pd) { e.preventDefault(); padMove(pd, e.clientX, e.clientY); }
    }, { passive: false });
    function up(e) {
      var pd = pads[e.pointerId];
      if (pd) {
        stick[pd.player] = 0; pd.el.classList.remove('on'); pd.el.setAttribute('data-dir', '');
        if (pd.knob) pd.knob.style.transform = '';
        delete pads[e.pointerId];
      }
      var b = btns[e.pointerId];
      if (b) {
        delete btns[e.pointerId];
        var still = 0;
        for (var id in btns) if (btns[id].player === b.player) still |= btns[id].bit;
        touch[b.player] = still;
        b.el.classList.remove('on');
      }
    }
    root.addEventListener('pointerup', up); root.addEventListener('pointercancel', up); root.addEventListener('lostpointercapture', up);
    root.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  };
  I.BITS = B;
})();

/* Brinkfall: boot, net wiring, input and the frame loop. */
(function (B) {
  'use strict';
  var $ = B.$;
  function fail(msg) { var m = $('bootMsg'); if (m) m.textContent = msg; }

  function initNet() {
    B.netOk = false;
    if (!B.net || typeof B.net.init !== 'function' || !window.MP_CONFIG) { B.ui.conn('offline'); return; }
    try {
      B.net.on('status', function (s) { B.ui.conn(s); });
      B.net.on('state', function (s, room, meta) { try { B.game.onState(s, meta ? { id: room, code: meta.code, status: meta.status, host: meta.host } : room); } catch (e) { if (window.console) console.error(e); } });
      B.net.on('error', function (e) {
        var m = String((e && e.message) || e || '');
        if (/bf:no_room/.test(m) && (B.game.mode === 'online' || B.game.mode === 'lobby')) { B.game.quit(); B.ui.toast(B.ui.errText(m), 3000); }
      });
      var r = B.net.init(window.MP_CONFIG);
      if (r && r.catch) r.catch(function () { B.ui.conn('offline'); });
      B.netOk = true;
      B.ui.conn(B.net.status ? B.net.status() : 'offline');
    } catch (e) { B.netOk = false; B.ui.conn('offline'); if (window.console) console.warn('net init failed', e); }
  }

  B.renderFrame = function () { B.world.render(); B.ui.coachPos(); };
  B.debug = function () { return B.clone(B.game.state); };

  function boot() {
    if (!window.THREE) { fail('Could not load the 3D engine. Check your connection and reload.'); return; }
    try {
      B.loadSave();
      B.world.init();
      B.ui.init();
      initNet();
      B.game.menuScene();
      B.ui.connVisible();
    } catch (e) {
      fail('Something went wrong while starting the game.');
      if (window.console) console.error(e);
      return;
    }
    bindInput();
    var m = /[?&]room=([A-Za-z]{4})\b/.exec(location.search), code = B.hasNet() && B.net.linkCode ? B.net.linkCode() : (m && m[1].toUpperCase());
    if (code) setTimeout(function () { B.ui.startOnline('join', code); }, 300);
    else if (m) B.ui.toast('That room link is not valid', 2600);
    var last = performance.now(), first = true;
    function loop(now) {
      var dt = Math.min(Math.max((now - last) / 1000, 0), 1 / 20);
      last = now;
      try { B.game.update(dt); B.renderFrame(); } catch (e) { if (window.console) console.error(e); }
      if (first) { first = false; hideBoot(); }
      requestAnimationFrame(loop);
    }
    requestAnimationFrame(loop);
    setTimeout(hideBoot, 2500);   // never leave the splash up if frames are throttled
  }
  function hideBoot() { var b = $('boot'); if (!b || b.classList.contains('gone')) return; b.classList.add('gone'); setTimeout(function () { b.remove(); }, 700); }
  B.hideBoot = hideBoot;

  function bindInput() {
    var cv = B.world.renderer.domElement, down = null;
    cv.addEventListener('pointerdown', function (e) {
      if (e.button > 0) return;
      down = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId };
      try { cv.setPointerCapture(e.pointerId); } catch (er) {}
    });
    cv.addEventListener('pointerup', function (e) {
      if (!down || e.pointerId !== down.id) return;
      var dx = e.clientX - down.x, dy = e.clientY - down.y, dist = Math.hypot(dx, dy), dt = performance.now() - down.t; down = null;
      B.audio.unlock();
      if (dist < 12 && dt < 350) { B.game.tap(e.clientX, e.clientY); return; }     // tap / click = missile target
      if (dist > 28 && B.game.isPlanning()) {                                       // swipe / drag = drive (screen-relative)
        var sx = 0, sy = 0;
        if (Math.abs(dx) > Math.abs(dy)) sx = dx > 0 ? 1 : -1; else sy = dy > 0 ? 1 : -1;
        var n = dist > 110 ? 2 : 1;
        for (var i = 0; i < n; i++) if (!B.game.step(sx, sy)) break;
      }
    });
    cv.addEventListener('pointercancel', function () { down = null; });
    cv.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    // iOS only counts touchend/click as unlocking gestures: listen in the capture phase on window so a
    // button that stops propagation can't swallow the first tap, and keep listening so 'interrupted' recovers
    ['pointerdown', 'pointerup', 'touchend', 'mousedown', 'click', 'keydown'].forEach(function (ev) {
      addEventListener(ev, function () { B.audio.unlock(); }, { capture: true, passive: true });
    });
    addEventListener('pageshow', function () { if (!document.hidden) B.audio.resume(); });

    addEventListener('keydown', function (e) {
      if (e.repeat || (e.target && /^(INPUT|TEXTAREA)$/.test(e.target.tagName))) return;
      var k = e.key, G = B.game;
      var DIRS = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], w: [0, -1], W: [0, -1], s: [0, 1], S: [0, 1], a: [-1, 0], A: [-1, 0], d: [1, 0], D: [1, 0] };
      if (G.isPlanning() && !B.ui.overlayName()) {
        if (DIRS[k]) { e.preventDefault(); G.step(DIRS[k][0], DIRS[k][1]); return; }
        if (k === 'Backspace' || k === 'Escape') { e.preventDefault(); G.stay(); return; }
      }
      if (k === 'Escape' || k === 'p' || k === 'P') {
        var ov = B.ui.overlayName();
        if (ov === 'pause') G.resume();
        else if (ov && ov !== 'round' && ov !== 'match') B.ui.overlay(null);
        else if (G.mode === 'online' || G.mode === 'practice') G.pause();
      } else if ((k === 'Enter' || k === ' ') && G.isPlanning() && !(e.target && e.target.tagName === 'BUTTON')) {
        e.preventDefault(); G.lockIn();
      } else if (k === 'm' || k === 'M') {
        var st = B.save.settings, on = !(st.music || st.sfx); st.music = on; st.sfx = on; B.persist('settings'); B.audio.apply();
      }
    });
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) { if (B.game.mode === 'practice') B.game.pause(); B.audio.suspend(); } else B.audio.resume();
    });
  }

  boot();
})(BF);

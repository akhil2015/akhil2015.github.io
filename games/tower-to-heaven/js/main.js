/* Tower to Heaven: boot, input and the frame loop. */
(function (S) {
  'use strict';
  var $ = S.$;

  function fail(msg) { var m = $('bootMsg'); if (m) m.textContent = msg; }

  function boot() {
    if (!window.THREE) { fail('Could not load the 3D engine. Check your connection and reload.'); return; }
    try {
      S.loadSave();
      S.meta.ensure();
      S.world.init();
      S.game.init();
      S.ui.init();
      S.board.init();
      if (!S.save.name) S.ui.askName('home');
    } catch (e) {
      fail('Something went wrong while starting the game.');
      if (window.console) console.error(e);
      return;
    }
    bindInput();
    var last = performance.now(), first = true;
    function loop(now) {
      var dt = Math.min(Math.max((now - last) / 1000, 0), 1 / 20);
      last = now;
      try { S.game.update(dt); } catch (e) { if (window.console) console.error(e); }
      if (first) { first = false; var b = $('boot'); b.classList.add('gone'); setTimeout(function () { b.remove(); }, 700); }
      requestAnimationFrame(loop);
    }
    requestAnimationFrame(loop);
  }

  var lastTap = 0;
  function bindInput() {
    var cv = S.world.renderer.domElement;
    cv.addEventListener('pointerdown', function (e) {
      if (e.button > 0) return;
      e.preventDefault();
      S.audio.unlock();
      var now = performance.now(), quick = now - lastTap < 250; lastTap = now;
      if (quick) return;                       // rapid double tap: ignore the second
      S.game.tap();
    });
    cv.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    // iOS only counts touchend/click as audio-unlocking gestures; listen in the capture phase on window so a
    // button that stops propagation can't swallow the first tap, and keep listening so 'interrupted' recovers
    ['pointerdown', 'pointerup', 'touchend', 'mousedown', 'click', 'keydown'].forEach(function (ev) {
      addEventListener(ev, function () { S.audio.unlock(); }, { capture: true, passive: true });
    });
    addEventListener('pageshow', function () { if (!document.hidden) S.audio.resume(); });

    addEventListener('keydown', function (e) {
      if (e.repeat || (e.target && /^(INPUT|TEXTAREA)$/.test(e.target.tagName))) return;
      var k = e.key, st = S.game.state, scr = S.ui.current();
      var isBtn = e.target && e.target.tagName === 'BUTTON';
      if (k === ' ' || k === 'Enter' || k === 'ArrowDown') {
        if (st === 'play') { e.preventDefault(); S.game.tap(); }
        else if (st === 'over' && S.game.canRetry() && !isBtn) { e.preventDefault(); S.game.restart(); }
        else if (st === 'menu' && scr === 'home' && !isBtn) { e.preventDefault(); S.game.start(S.save.mode); }
        else if (st === 'paused' && !isBtn) { e.preventDefault(); S.game.resume(); }
      } else if (k === 'Escape' || k === 'p' || k === 'P') {
        if (st === 'play') S.game.pause();
        else if (st === 'paused') S.game.resume();
        else if (st === 'menu' && scr && scr !== 'home') S.ui.show('home');
      } else if ((k === 'ArrowLeft' || k === 'ArrowRight') && st === 'menu' && scr === 'home') {
        S.ui.cycleMode(k === 'ArrowLeft' ? -1 : 1);
      } else if (k === 'm' || k === 'M') {
        S.save.settings.music = !S.save.settings.music; S.persist('settings'); S.audio.apply();
      }
    });

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) { S.game.pause(); S.audio.suspend(); } else S.audio.resume();
    });
    addEventListener('blur', function () { S.game.pause(); });
  }

  boot();
})(SS);

/* Tower to Heaven: meta progression (missions, shop). */
(function (S) {
  'use strict';
  var M = S.meta = {};
  M.runDone = []; // missions completed during the current run

  function today() { var d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
  function activeIds(list) { return list.filter(Boolean).map(function (m) { return m.id; }); }
  function pick(exclude, r) {
    var pool = S.MISSION_POOL.filter(function (m) { return exclude.indexOf(m.id) < 0; });
    return pool[Math.floor(r() * pool.length)] || S.MISSION_POOL[0];
  }
  function fresh(list, r) { var d = pick(activeIds(list), r || Math.random); return { id: d.id, p: 0, done: false }; }

  /* Slot 0 is the daily mission (rotates each calendar day). Slots 1-2 refresh when completed. */
  M.ensure = function () {
    var ms = S.save.missions, day = today();
    if (!ms || !Array.isArray(ms.list) || ms.list.length !== 3) ms = { day: '', list: [null, null, null] };
    for (var i = 0; i < 3; i++) if (ms.list[i] && !S.missionDef(ms.list[i].id)) ms.list[i] = null;
    if (ms.day !== day || !ms.list[0]) {
      var r = S.rng(S.hash(day));
      var d = pick(activeIds(ms.list.slice(1)), r);
      ms.list[0] = { id: d.id, p: 0, done: false, daily: true };
      ms.day = day;
    }
    for (var j = 1; j < 3; j++) if (!ms.list[j]) ms.list[j] = fresh(ms.list);
    S.save.missions = ms;
    S.persist('missions');
  };
  M.refresh = function () {
    M.ensure();
    var ms = S.save.missions;
    for (var j = 1; j < 3; j++) if (ms.list[j].done) { ms.list[j] = null; ms.list[j] = fresh(ms.list); }
    S.persist('missions');
  };
  M.reward = function (m) { var d = S.missionDef(m.id); return m.daily ? Math.round(d.reward * 1.5 / 5) * 5 : d.reward; };
  M.list = function () { M.ensure(); return S.save.missions.list; };
  M.openCount = function () { return M.list().filter(function (m) { return !m.done; }).length; };

  M.startRun = function () { M.refresh(); M.runDone = []; };

  /* type: mission type; value: run value (or increment for cumulative types) */
  M.track = function (type, value) {
    var ms = S.save.missions; if (!ms) return;
    var changed = false;
    ms.list.forEach(function (m) {
      if (!m || m.done) return;
      var d = S.missionDef(m.id); if (!d || d.type !== type) return;
      var np = d.cum ? m.p + value : Math.max(m.p, value);
      if (np !== m.p) { m.p = np; changed = true; }
      if (m.p >= d.n) {
        m.p = d.n; m.done = true;
        var rw = M.reward(m);
        S.save.coins += rw;
        M.runDone.push({ text: d.text, reward: rw });
        S.persist('coins');
        if (S.ui) S.ui.toast('Mission complete', d.text, rw);
        if (S.audio) S.audio.sfx('mission');
        S.buzz([20, 40, 20]);
      }
    });
    if (changed) S.persist('missions');
  };

  M.buy = function (id) {
    var th = S.themeById(id);
    if (S.save.owned.indexOf(id) >= 0) return true;
    if (S.save.coins < th.price) return false;
    S.save.coins -= th.price;
    S.save.owned.push(id);
    S.save.skin = id;
    S.persist('coins'); S.persist('owned'); S.persist('skin');
    return true;
  };
})(SS);

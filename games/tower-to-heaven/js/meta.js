/* Tower to Heaven: meta progression (missions, builds unlocked by height). */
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
    M.checkUnlocks(); // older saves: unlock whatever their bests already reach
  };
  M.refresh = function () {
    M.ensure();
    var ms = S.save.missions;
    for (var j = 1; j < 3; j++) if (ms.list[j].done) { ms.list[j] = null; ms.list[j] = fresh(ms.list); }
    S.persist('missions');
  };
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
        M.runDone.push({ text: d.text });
        if (S.ui) S.ui.toast('Mission complete', d.text);
        if (S.audio) S.audio.sfx('mission');
        S.buzz([20, 40, 20]);
      }
    });
    if (changed) S.persist('missions');
  };

  /* ---------- builds: each one unlocks when the best floor count (any mode) reaches th.floor ---------- */
  M.bestFloor = function () {
    var b = S.save.best || {}, n = 0;
    Object.keys(b).forEach(function (k) { n = Math.max(n, +b[k] || 0); });
    return n;
  };
  M.owns = function (id) { return S.save.owned.indexOf(id) >= 0; };
  /* the next locked build (lowest floor first), or null when every build is unlocked */
  M.nextBuild = function () {
    for (var i = 0; i < S.THEMES.length; i++) if (!M.owns(S.THEMES[i].id)) return S.THEMES[i];
    return null;
  };
  /* unlock every build the best floor has reached; returns the newly unlocked themes */
  M.checkUnlocks = function () {
    var best = M.bestFloor(), got = [];
    S.THEMES.forEach(function (th) {
      if (!M.owns(th.id) && best >= (th.floor || 0)) {
        S.save.owned.push(th.id);
        if (S.save.newBuilds.indexOf(th.id) < 0) S.save.newBuilds.push(th.id);
        got.push(th);
      }
    });
    if (got.length) { S.persist('owned'); S.persist('newBuilds'); }
    return got;
  };
  M.isNew = function (id) { return S.save.newBuilds.indexOf(id) >= 0; };
  M.hasNew = function () { return S.save.newBuilds.length > 0; };
  M.markSeen = function () { if (S.save.newBuilds.length) { S.save.newBuilds = []; S.persist('newBuilds'); } };
  M.equip = function (id) {
    if (!M.owns(id)) return false;
    S.save.skin = id; S.persist('skin');
    if (S.save.newBuilds.indexOf(id) >= 0) { S.save.newBuilds.splice(S.save.newBuilds.indexOf(id), 1); S.persist('newBuilds'); }
    return true;
  };
})(SS);

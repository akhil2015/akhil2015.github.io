/* Umbra CPU: reads the sim state with a human-like reaction delay and only produces input bits. */
(function () {
  'use strict';
  var MMA = window.MMA = window.MMA || {};
  var SIM = MMA.sim, M = SIM.M, MV = SIM.MOVES, FX = SIM.FX, IN = SIM.IN;
  var LV = [
    { react: 24, def: 0.22, aggro: 0.018, combo: 0.25, sprawl: 0.25, grap: 0.6, mash: 0.08, range: 112 },
    { react: 14, def: 0.55, aggro: 0.028, combo: 0.5, sprawl: 0.5, grap: 1, mash: 0.16, range: 100 },
    { react: 9, def: 0.75, aggro: 0.042, combo: 0.75, sprawl: 0.8, grap: 1.2, mash: 0.3, range: 96 }
  ];
  // own seeded PRNG (outside the sim, so the sim stays deterministic regardless): mulberry32
  function prng(seed) {
    var a = seed >>> 0;
    return function () { a = (a + 0x6D2B79F5) | 0; var t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function CPU(level, seed) {
    this.lv = Math.max(0, Math.min(2, level | 0)); this.c = LV[this.lv];
    this.rand = prng(seed != null ? seed : (Math.random() * 4294967296) >>> 0);
    this.hist = []; this.q = []; this.hold = 0; this.walk = 0; this.walkT = 0; this.reacted = -1; this.rest = 0;
  }
  CPU.prototype.seq = function (list) { this.q = list.slice(); };
  // queue a notation ('D,F+P', 'G+K') as absolute per-frame inputs for the current facing
  CPU.prototype.macro = function (str, f) { this.q = SIM.macro(str, f.face).map(function (b) { return [b, 1]; }); };
  // character kit: specials / super / combos, chosen by range
  CPU.prototype.kit = function (s, f, o, dist, r) {
    var D = SIM.defOf && SIM.defOf(f); if (!D) return false;
    var c = this.c, self = this;
    if (D._super && f.mt >= D._super.meter && dist < (MV[D._super.move].reach || 90) + 20 && r() < 0.5) { this.macro('G+K', f); this.rest = 30; return true; }
    var cands = (D.specials || []).filter(function (sp) {
      var m = MV[D._res(sp.move)]; if (!m || f.mt < (sp.meter | 0)) return false;
      if (m.proj) return dist > 140 && !hasProj(s, f.i);
      if (m.throw) return dist < (m.reach || 70) + 4;
      if (m.counter) return dist < 140 && r() < 0.3;
      var reach = (m.reach || 90) + (m.motion ? 70 : 0) + (m.tele ? 400 : 0) + (m.jump ? 70 : 0) + (m.step || 0);
      return dist < reach;
    });
    if (cands.length && r() < 0.55) { var sp = cands[(r() * cands.length) | 0]; this.macro(sp.input, f); this.rest = 18 + (r() * 20 | 0); return true; }
    var combos = D.combos || [];
    if (combos.length && dist < 105 && r() < c.combo) { this.combo(combos[(r() * combos.length) | 0], f, D); return true; }
    return false;
  };
  CPU.prototype.combo = function (cb, f, D) {
    var ins = String(cb.input).split(','), q = [];
    for (var i = 0; i < ins.length; i++) {
      var mac = SIM.macro(ins[i], f.face), pb = 0;
      for (var j = 0; j < mac.length; j++) if (mac[j] & 240) { pb = mac[j]; break; }
      var mv = MV[D._res(cb.moves[i])] || {};
      q.push([pb & 15, 2], [pb, 2], [pb & 15, Math.max(2, (mv.s || 6) + (mv.a || 2) - 3)]);
    }
    this.q = q; this.rest = 25;
  };
  /* def.ai style hints -> concrete actions. Accepted keys (synonyms in brackets):
     range (number | 'short' | 'mid' | 'long'), poke [pokes, prefer, prefers, open], antiAir, punish, zoning, close [closeUp], approach.
     Each value is a move id from the def, a combo name, or an array of them. */
  var RANGE_W = { short: 80, close: 80, mid: 105, long: 130 };
  function aiOf(D) {
    if (D._ai !== undefined) return D._ai;
    var h = D.ai; if (!h) return (D._ai = null);
    var nmKey = {}; for (var k in D.normals || {}) nmKey[D.normals[k]] = nmKey[D.normals[k]] || k;
    function act(name) {
      if (!name) return null;
      var cb = (D.combos || []).filter(function (x) { return x.name === name; })[0]; if (cb) return { combo: cb, reach: 100 };
      var sp = (D.specials || []).filter(function (x) { return x.move === name || x.name === name; })[0];
      var id = D._ids && D._ids[name], mv = id != null ? MV[id] : null;
      if (sp) return { input: sp.input, meter: sp.meter | 0, mv: MV[D._res(sp.move)] };
      if (mv && nmKey[name]) { var kk = nmKey[name]; return { input: kk.length > 1 ? kk[0] + '+' + kk.slice(1) : kk, mv: mv }; }
      return null;
    }
    function list(v) { return (Array.isArray(v) ? v : v ? [v] : []).map(act).filter(Boolean); }
    var rg = typeof h.range === 'number' ? h.range : RANGE_W[h.range] || 0;
    return (D._ai = { range: rg, poke: list([].concat(h.poke || [], h.pokes || [], h.prefer || [], h.prefers || [], h.open || [])), antiAir: list(h.antiAir),
      punish: list(h.punish), zoning: list(h.zoning), close: list([].concat(h.close || [], h.closeUp || [])), approach: list(h.approach) });
  }
  CPU.prototype.hint = function (L, f, D, dist, r) {
    var ok = L.filter(function (a) { return f.mt >= (a.meter || 0) && (!a.mv || a.mv.proj || a.mv.tele || dist < (a.mv.reach || 90) + (a.mv.step || 0) + (a.mv.motion ? 70 : 0) + 15); });
    if (!ok.length) return false;
    var a = ok[(r() * ok.length) | 0];
    if (a.combo) this.combo(a.combo, f, D); else { this.macro(a.input, f); this.rest = 14 + (r() * 16 | 0); }
    return true;
  };
  function hasProj(s, i) { for (var k = 0; s.pj && k < s.pj.length; k++) if (s.pj[k].o === i) return true; return false; }
  // list items: [bits, frames]; directions given as 'F'/'B' resolved at output time
  CPU.prototype.out = function (f) {
    var it = this.q[0]; if (!it) return 0;
    var b = it[0], fw = f.face > 0 ? IN.RIGHT : IN.LEFT, bk = f.face > 0 ? IN.LEFT : IN.RIGHT;
    var bits = (b & 255) | ((b & 256) ? fw : 0) | ((b & 512) ? bk : 0);
    if (--it[1] <= 0) this.q.shift();
    return bits;
  };
  var F = 256, B = 512, P = IN.PUNCH, K = IN.KICK, G = IN.GRAB, BL = IN.BLOCK, D = IN.DOWN, U = IN.UP;
  function press(bits, n) { return [[bits, n || 3], [bits & (F | B | D | U | BL), 2]]; }

  CPU.prototype.think = function (s, me) {
    var f = s.p[me], o = s.p[1 - me], c = this.c, r = this.rand;
    this.hist.push({ move: o.move, mq: o.mq, x: o.x });
    if (this.hist.length > 40) this.hist.shift();
    // Eclipse: the winning CPU sometimes performs its finisher
    if (s.ph === SIM.PHASE.KO && s.ecl === 1 && s.winner === me) {
      var Df = SIM.defOf && SIM.defOf(f);
      if (this.finT == null) { this.fin = r() < 0.1 ? 'mercy' : 'eclipse'; this.finT = r() < 0.35 + 0.25 * this.lv ? 40 + (r() * 60 | 0) : -1; this.q = []; }
      if (this.q.length) return this.out(f);
      var rg = SIM.eclRange ? SIM.eclRange(Df) : 110, dd = Math.abs(o.x - f.x) / FX;
      if (this.finT > 0 && this.fin === 'eclipse' && dd > rg - 12) return f.face > 0 ? IN.RIGHT : IN.LEFT;   // close the distance first
      if (this.finT > 0 && --this.finT === 0 && Df && Df.finisher) {
        if (this.fin === 'mercy') this.q = [[512, 4], [512 | IN.BLOCK, 3]]; else this.macro(Df.finisher.input, f);
      }
      return this.q.length ? this.out(f) : 0;
    }
    if (s.ph !== SIM.PHASE.KO) this.finT = null;
    if (s.ph !== SIM.PHASE.FIGHT || s.hs > 0 && !this.q.length) { if (s.ph !== SIM.PHASE.FIGHT) this.q = []; return this.q.length ? this.out(f) : 0; }
    for (var ei = 0; s.ev && ei < s.ev.length; ei++) if (s.ev[ei].t === 'pull' && s.ev[ei].p === me) this.pullT = 40;
    if (this.pullT > 0) this.pullT--;
    if (this.q.length) return this.out(f);
    var seen = this.hist[Math.max(0, this.hist.length - 1 - c.react)];
    var om = MV[seen.move], omf = seen.mq >> 2;
    var dist = Math.abs(o.x - f.x) / FX, fm = MV[f.move];
    var Dd = SIM.defOf && SIM.defOf(f), H = Dd ? aiOf(Dd) : null;
    // ---- grappling ----
    if (fm.t === 4) {
      if (f.move !== M.CLINCH && f.move !== M.CLINCHED) return 0;
      if (r() < 0.06 * c.grap) {
        var x = r();
        if (!f.ctl && x < 0.35) this.seq(press(G));
        else if (f.ctl && x < 0.18 && f.sta > 300) this.seq(press(G));
        else if (x < 0.75) this.seq(press(r() < 0.3 ? (F | P) : P));
        else this.seq([[B, 4]]);
      }
      return this.out(f);
    }
    if (fm.t === 5) {
      if (f.ctl) {
        if (f.move !== M.GTOP) return 0;
        if (r() < 0.07 * c.grap) this.seq(r() < 0.94 ? press(P) : press(K));
        return this.out(f);
      }
      // bottom: cover when a punch is coming, otherwise scramble / shrimp
      if (seen.move === M.GNP && r() < c.def + 0.2) return BL;
      if (f.move === M.GCOVER && r() < 0.9) return BL;
      if (r() < c.mash) this.seq(r() < 0.5 ? press(G, 2) : [[B, 3], [0, 2]]);
      return this.out(f);
    }
    if (fm.t !== 0 && f.move !== M.BLOCK && f.move !== M.BLOCKLO && f.move !== M.DUCK) return 0;
    // ---- defence: react to what we saw `react` frames ago ----
    var key = seen.move * 1000 + (seen.mq >> 4);
    if (om.t === 1 && om.s && omf < om.s && dist < (om.reach || 80) + 25 && this.reacted !== key) {
      this.reacted = key;
      if (r() < c.def + (om.z === 2 && this.lv >= 1 ? 0.15 + (om.kd ? 0.1 : 0) : 0)) {
        if (om.shot) return this.seq(r() < c.sprawl ? [[D, 3], [D, 20]] : [[B, 10]]), this.out(f);
        if (om.z === 2) return this.seq([[D | BL, 18 + (om.kd ? 8 : 0)]]), this.out(f);
        if (om.z === 0 && r() < 0.35) return this.seq(r() < 0.5 ? [[B | BL, 3], [0, 6], [P, 3]] : [[D, 10], [0, 2], [P, 3]]), this.out(f);
        return this.seq([[BL, 16 + (r() * 10 | 0)]]), this.out(f);
      }
    }
    // incoming projectile: block it (low for ground waves) or duck high ones
    for (var pi = 0; s.pj && pi < s.pj.length; pi++) {
      var pj = s.pj[pi]; if (pj.o === me) continue;
      var pd = (pj.x - f.x) / FX * f.face, pm = MV[pj.m].proj || {};
      if (pd > 0 && pd < 150 && this.reacted !== 'p' + pj.m + pj.life && r() < c.def) {
        this.reacted = 'p' + pj.m + pj.life;
        return this.seq(pm.low ? [[D | BL, 22]] : pj.y >= 50 && r() < 0.4 ? [[D, 20]] : [[BL, 22]]), this.out(f);
      }
    }
    // anti-air: the opponent is airborne and coming in
    if (H && H.antiAir.length && (o.y | 0) > 6 * FX && dist < 170 && this.reacted !== 'aa' + seen.mq && r() < c.def * 0.5) { this.reacted = 'aa' + seen.mq; if (this.hint(H.antiAir, f, Dd, dist, r)) return this.out(f); }
    // punish recovery
    if (om.t === 1 && om.s && omf >= om.s + om.a && dist < 140 && r() < c.def * 0.25) {
      if (H && H.punish.length && this.hint(H.punish, f, Dd, dist, r)) return this.out(f);
      if (dist < 100) { this.seq(press(F | P)); return this.out(f); }
    }
    if (f.move === M.BLOCK) return 0;
    // pull follow-up: after dragging them in, hit them with the close-range plan as they arrive
    if (this.pullT > 0 && om.t === 2 && dist < 86 && this.reacted !== 'hc' + seen.move + (seen.mq >> 5) && r() < 0.3 + 0.2 * this.lv) {
      this.reacted = 'hc' + seen.move + (seen.mq >> 5);
      if (H && H.close.length && this.hint(H.close, f, Dd, dist, r)) return this.out(f);
      this.seq(press(P, 3).concat([[0, 4]], press(F | P, 3))); return this.out(f);
    }
    // ---- offence / footwork ----
    var tired = f.sta < 250;
    var base = H && H.range ? H.range + (c.range - 100) : c.range;   // character's preferred distance, nudged by level
    var want = tired ? base + 40 : base;
    if (this.rest > 0) this.rest--;
    if (H && this.rest <= 0) {
      if (dist > base + 30 && H.zoning.length && r() < c.aggro * 0.8 && this.hint(H.zoning, f, Dd, dist, r)) return this.out(f);
      if (dist > base + 30 && H.approach.length && r() < c.aggro * 0.4 && this.hint(H.approach, f, Dd, dist, r)) return this.out(f);
      if (dist < 82 && H.close.length && r() < c.aggro * 0.9 && this.hint(H.close, f, Dd, dist, r)) return this.out(f);
      if (dist <= base + 20 && H.poke.length && r() < c.aggro * 0.9 && this.hint(H.poke, f, Dd, dist, r)) return this.out(f);
    }
    if (dist > 150 && this.rest <= 0 && r() < c.aggro * 0.6 && this.kit(s, f, o, dist, r)) return this.out(f);
    if (dist <= Math.max(base, 90) + 8 && this.rest <= 0 && r() < c.aggro * (tired ? 0.4 : 1) * (dist < 85 ? 1.6 : 1)) {
      if (r() < 0.3 + 0.08 * this.lv && this.kit(s, f, o, dist, r)) return this.out(f);
      var x2 = r(), seq;
      if (dist < 72 && x2 < 0.2) seq = r() < 0.5 ? press(G) : press(U | K);
      else if (x2 < 0.28) seq = press(P);
      else if (x2 < 0.28 + 0.25 * c.combo) seq = press(P, 3).concat([[0, 4]], press(F | P, 3), r() < c.combo ? [[0, 6]].concat(press(B | P, 3)) : []);
      else if (x2 < 0.6) seq = press(F | P);
      else if (x2 < 0.68) seq = press(D | P);
      else if (x2 < 0.8) seq = press(K);
      else if (x2 < 0.87) seq = press(F | K);
      else if (x2 < 0.91 + 0.03 * this.lv) seq = press(B | K);
      else if (dist < 105 && f.sta > 300) seq = [[D, 2]].concat(press(D | G, 3));
      else seq = press(P);
      this.seq(seq); this.rest = 10 + (r() * 25 | 0);
      return this.out(f);
    }
    if (this.walkT > 0) { this.walkT--; return this.walk === 1 ? (f.face > 0 ? IN.RIGHT : IN.LEFT) : this.walk === 2 ? (f.face > 0 ? IN.LEFT : IN.RIGHT) : 0; }
    this.walkT = 6 + (r() * 18 | 0);
    if (dist > want + 10) this.walk = r() < 0.85 ? 1 : 0;
    else if (dist < want - 25) this.walk = r() < 0.6 ? 2 : 0;
    else this.walk = r() < 0.3 ? 1 : r() < 0.5 ? 2 : 0;
    return 0;
  };
  MMA.ai = { create: function (level, seed) { return new CPU(level, seed); } };
})();

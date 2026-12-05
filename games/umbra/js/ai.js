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
  function CPU(level) {
    this.lv = Math.max(0, Math.min(2, level | 0)); this.c = LV[this.lv];
    this.hist = []; this.q = []; this.hold = 0; this.walk = 0; this.walkT = 0; this.reacted = -1; this.rest = 0;
  }
  CPU.prototype.seq = function (list) { this.q = list.slice(); };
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
    var f = s.p[me], o = s.p[1 - me], c = this.c, r = Math.random;
    this.hist.push({ move: o.move, mq: o.mq, x: o.x });
    if (this.hist.length > 40) this.hist.shift();
    if (s.ph !== SIM.PHASE.FIGHT || s.hs > 0 && !this.q.length) { if (s.ph !== SIM.PHASE.FIGHT) this.q = []; return this.q.length ? this.out(f) : 0; }
    if (this.q.length) return this.out(f);
    var seen = this.hist[Math.max(0, this.hist.length - 1 - c.react)];
    var om = MV[seen.move], omf = seen.mq >> 2;
    var dist = Math.abs(o.x - f.x) / FX, fm = MV[f.move];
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
      if (r() < c.def) {
        if (om.shot) return this.seq(r() < c.sprawl ? [[D, 3], [D, 20]] : [[B, 10]]), this.out(f);
        if (om.z === 2) return this.seq([[D | BL, 18]]), this.out(f);
        if (om.z === 0 && r() < 0.35) return this.seq(r() < 0.5 ? [[B | BL, 3], [0, 6], [P, 3]] : [[D, 10], [0, 2], [P, 3]]), this.out(f);
        return this.seq([[BL, 16 + (r() * 10 | 0)]]), this.out(f);
      }
    }
    // punish recovery
    if (om.t === 1 && om.s && omf >= om.s + om.a && dist < 100 && r() < c.def * 0.25) { this.seq(press(F | P)); return this.out(f); }
    if (f.move === M.BLOCK) return 0;
    // ---- offence / footwork ----
    var tired = f.sta < 250;
    var want = tired ? c.range + 40 : c.range;
    if (this.rest > 0) this.rest--;
    if (dist <= c.range + 8 && this.rest <= 0 && r() < c.aggro * (tired ? 0.4 : 1) * (dist < 85 ? 1.6 : 1)) {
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
  MMA.ai = { create: function (level) { return new CPU(level); } };
})();

/* Umbra: deterministic fight simulation (MMA.sim).
   Integer-only state (positions in 1/256 px), seeded integer PRNG, no trig / Math.random / Date / dt.
   The renderer derives every pose from (move id, move quarter-frame, fighter fields), so any saved or
   rolled-back state can be drawn. Same snapshot + same inputs => same hash, in every browser. */
(function () {
  'use strict';
  var MMA = window.MMA = window.MMA || {};
  var S = MMA.sim = {};
  S.version = 1;

  var FX = 256;                         // fixed point: 1 px = 256 units
  S.FX = FX;
  var B_L = 1, B_R = 2, B_U = 4, B_D = 8, B_P = 16, B_K = 32, B_G = 64, B_B = 128;
  S.IN = { LEFT: 1, RIGHT: 2, UP: 4, DOWN: 8, PUNCH: 16, KICK: 32, GRAB: 64, BLOCK: 128 };
  var PH = S.PHASE = { INTRO: 0, FIGHT: 1, ROUNDEND: 2, KO: 3, END: 4 };
  S.METHOD = ['', 'KO', 'TKO', 'DECISION', 'FORFEIT', 'DRAW'];
  var MK = 1, MTKO = 2, MDEC = 3, MDRAW = 5;
  S.ZONE = ['head', 'body', 'legs'];
  var WALL = 600 * FX, MINSEP = 58 * FX, START = 120 * FX;
  S.WALL = 600; S.START = 120;

  /* ---------- moves ---------- */
  // t: 0 neutral, 1 attack, 2 reaction, 3 defence, 4 clinch, 5 ground, 6 down, 7 transition, 8 win
  // pl: feet - 0 free (pose decides), 1 planted + may step, 2 planted, no new steps
  var T_NEU = 0, T_ATK = 1, T_RE = 2, T_DEF = 3, T_CL = 4, T_GR = 5, T_DN = 6, T_TR = 7, T_WIN = 8;
  S.T = { NEU: 0, ATK: 1, RE: 2, DEF: 3, CL: 4, GR: 5, DN: 6, TR: 7, WIN: 8 };
  var MV = S.MOVES = [], M = S.M = {};
  function d(n, o) {
    o.id = MV.length; o.n = n;
    if (o.s !== undefined) o.len = o.s + o.a + o.r;
    if (o.len === undefined) o.len = 0;
    if (o.pl === undefined) o.pl = 0;
    MV.push(o); M[n] = o.id;
  }
  d('IDLE', { t: T_NEU, pl: 1 });
  d('WALK', { t: T_NEU, pl: 1 });
  d('BLOCK', { t: T_DEF, pl: 1 });
  d('BLOCKLO', { t: T_DEF, pl: 2 });
  d('SLIP', { t: T_DEF, pl: 2, len: 22 });
  d('DUCK', { t: T_DEF, pl: 2, len: 18 });
  d('JAB', { t: T_ATK, pl: 1, s: 5, a: 3, r: 10, z: 0, dmg: 35, reach: 100, cost: 25, step: 9, hv: 0, kb: 2, punch: 1 });
  d('CROSS', { t: T_ATK, pl: 1, s: 8, a: 3, r: 14, z: 0, dmg: 70, reach: 104, cost: 40, step: 11, hv: 1, kb: 3, punch: 1 });
  d('HOOK', { t: T_ATK, pl: 1, s: 11, a: 3, r: 14, z: 0, dmg: 85, reach: 84, cost: 50, step: 7, hv: 1, kb: 3, punch: 1 });
  d('BODY', { t: T_ATK, pl: 1, s: 9, a: 3, r: 15, z: 1, dmg: 55, reach: 90, cost: 45, step: 11, hv: 0, kb: 2, sd: 80, punch: 1 });
  d('UPPER', { t: T_ATK, pl: 1, s: 8, a: 3, r: 17, z: 0, dmg: 95, reach: 76, cost: 50, step: 8, hv: 1, kb: 3, up: 1, punch: 1 });
  d('LKICK', { t: T_ATK, pl: 2, s: 10, a: 3, r: 17, z: 2, dmg: 45, reach: 102, cost: 50, step: 4, hv: 0, kb: 1, leg: 140 });
  d('BKICK', { t: T_ATK, pl: 2, s: 13, a: 3, r: 21, z: 1, dmg: 80, reach: 110, cost: 70, step: 5, hv: 1, kb: 4, sd: 110 });
  d('HKICK', { t: T_ATK, pl: 2, s: 18, a: 4, r: 25, z: 0, dmg: 150, reach: 114, cost: 100, step: 7, hv: 2, kb: 5 });
  d('KNEE', { t: T_ATK, pl: 2, s: 9, a: 4, r: 17, z: 1, dmg: 90, reach: 74, cost: 60, step: 12, hv: 1, kb: 3, up: 1, sd: 60 });
  d('GRAB', { t: T_ATK, pl: 1, s: 6, a: 4, r: 16, z: -1, reach: 76, cost: 40, step: 9, grab: 1 });
  d('SHOOT', { t: T_ATK, pl: 0, s: 12, a: 10, r: 26, z: -1, reach: 68, cost: 110, step: 0, shot: 1 });
  d('SPRAWL', { t: T_DEF, pl: 0, len: 36 });
  d('STUFFED', { t: T_RE, pl: 0, len: 44 });
  d('CLINCH', { t: T_CL });
  d('CLINCHED', { t: T_CL });
  d('CKNEE', { t: T_CL, s: 7, a: 3, r: 13, z: 1, dmg: 60, cost: 45, hv: 0, sd: 60, kb: 0 });
  d('CELBOW', { t: T_CL, s: 6, a: 3, r: 13, z: 0, dmg: 70, cost: 45, hv: 1, kb: 0 });
  d('CHIT', { t: T_CL, len: 14 });
  d('CTRIP', { t: T_CL, len: 12 });
  d('CBREAK', { t: T_RE, pl: 1, len: 16 });
  d('TDA', { t: T_TR, len: 34 });
  d('TDD', { t: T_TR, len: 34 });
  d('GTOP', { t: T_GR });
  d('GBOT', { t: T_GR });
  d('GNP', { t: T_GR, s: 8, a: 3, r: 13, z: 0, dmg: 45, cost: 30, hv: 0, kb: 0 });
  d('GCOVER', { t: T_GR });
  d('GSCRAM', { t: T_GR, len: 14 });
  d('GSHRIMP', { t: T_GR, len: 18 });
  d('GHIT', { t: T_GR, len: 14 });
  d('GUPT', { t: T_TR, len: 28 });
  d('GUPB', { t: T_TR, len: 36 });
  d('HITH', { t: T_RE, pl: 1, len: 15 });
  d('HITHH', { t: T_RE, pl: 1, len: 23 });
  d('HITB', { t: T_RE, pl: 2, len: 24 });
  d('HITL', { t: T_RE, pl: 2, len: 20 });
  d('STAG', { t: T_RE, pl: 1, len: 36 });
  d('BSTUN', { t: T_DEF, pl: 1, len: 10 });
  d('BSTUNLO', { t: T_DEF, pl: 2, len: 10 });
  d('KD', { t: T_DN, len: 38 });
  d('DOWN', { t: T_DN, len: 80 });
  d('KDUP', { t: T_DN, len: 42 });
  d('KO', { t: T_DN });
  d('WIN', { t: T_WIN });
  var I_IDLE = M.IDLE, I_WALK = M.WALK;
  S.moveName = function (id) { return MV[id] ? MV[id].n : '?'; };

  // stats indices
  var THR = 0, LND = 1, SIG = 2, TDA_ = 3, TD = 4, CTRL = 5, DMG = 6, KDS = 7, NST = 8;
  S.STAT = { thrown: 0, landed: 1, sig: 2, tdAtt: 3, td: 4, ctrl: 5, dmg: 6, kd: 7 };

  /* ---------- PRNG (xorshift32, state in s.rng) ---------- */
  function rnd(s, n) {
    var x = s.rng | 0;
    x ^= x << 13; x ^= x >>> 17; x ^= x << 5;
    s.rng = x | 0;
    return (x >>> 0) % n;
  }
  function mixSeed(seed) {
    var h = (seed | 0) ^ 0x2545F491;
    h = Math.imul(h ^ (h >>> 16), 0x7feb352d); h = Math.imul(h ^ (h >>> 15), 0x846ca68b); h ^= h >>> 16;
    return (h | 0) || 0x1234567;
  }

  /* ---------- state ---------- */
  function mkF(i) {
    var f = {
      i: i, x: 0, vx: 0, face: 1, move: 0, mq: 0, pm: 0, pq: 0, bq: 64, vr: 0,
      hp: 1000, sta: 1000, leg: 0, kd: 0, hd: 0, hz: 0, hpow: 0,
      pin: 0, dir: 0, bb: 0, bd: 0, bt: 0, bk: 0, dnT: 255, slT: 255,
      fL: 0, fR: 0, stF: 0, stT: 0, stA: 0, ctl: 0, esc: 0, gU: 0, gH: 0, grT: 0, idle: 0,
      st: [0, 0, 0, 0, 0, 0, 0, 0], rs: [0, 0, 0, 0, 0, 0, 0, 0]
    };
    return f;
  }
  function place(s, f) {
    f.x = f.i ? START : -START; f.vx = 0; f.face = f.i ? -1 : 1;
    setMove(f, I_IDLE); f.bq = 64;
    f.fL = f.x + f.face * 24 * FX; f.fR = f.x - f.face * 27 * FX; f.stF = 0; f.stT = 0;
    f.ctl = 0; f.esc = 0; f.gU = 0; f.gH = 0; f.grT = 0; f.bb = 0; f.bt = 0; f.bk = 0; f.hd = 0;
  }

  S.create = function (seed, opts) {
    opts = opts || {};
    var s = {
      v: 1, seed: seed | 0, rng: mixSeed(seed), frame: 0,
      rounds: opts.rounds || 3, roundTime: opts.roundTime || 60 * 60, round: 1,
      tm: 0, ph: PH.INTRO, phT: 0, hs: 0, ts: 4,
      winner: -1, method: 0, endRound: 0, endTime: 0,
      arena: (opts.arena | 0) % 3,
      names: [(opts.p1 && opts.p1.name) || 'Player 1', (opts.p2 && opts.p2.name) || 'Player 2'],
      cards: [], evn: 0, ev: [],
      p: [mkF(0), mkF(1)]
    };
    s.tm = s.roundTime;
    place(s, s.p[0]); place(s, s.p[1]);
    return s;
  };
  S.introLen = function (s) { return s.round === 1 ? 210 : 120; };

  function copy(o) {
    if (o === null || typeof o !== 'object') return o;
    if (Array.isArray(o)) { var a = new Array(o.length); for (var i = 0; i < o.length; i++) a[i] = copy(o[i]); return a; }
    var r = {}; for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) r[k] = copy(o[k]);
    return r;
  }
  S.save = function (s) { return copy(s); };
  S.load = function (snap) { return copy(snap); };
  S.events = function (s) { return s.ev; };

  var FK = ['x', 'vx', 'face', 'move', 'mq', 'pm', 'pq', 'bq', 'vr', 'hp', 'sta', 'leg', 'kd', 'hd', 'hz', 'hpow', 'pin', 'dir', 'bb', 'bd', 'bt', 'bk',
    'dnT', 'slT', 'fL', 'fR', 'stF', 'stT', 'stA', 'ctl', 'esc', 'gU', 'gH', 'grT', 'idle'];
  var SK = ['frame', 'rng', 'rounds', 'roundTime', 'round', 'tm', 'ph', 'phT', 'hs', 'ts', 'winner', 'method', 'endRound', 'endTime', 'arena', 'evn'];
  S.hash = function (s) {
    var h = 0x811c9dc5 | 0, i, j;
    function mix(v) { v = v | 0; h = Math.imul(h ^ (v & 0xffff), 16777619); h = Math.imul(h ^ (v >>> 16), 16777619); }
    for (i = 0; i < SK.length; i++) mix(s[SK[i]]);
    for (j = 0; j < 2; j++) {
      var f = s.p[j];
      for (i = 0; i < FK.length; i++) mix(f[FK[i]]);
      for (i = 0; i < NST; i++) { mix(f.st[i]); mix(f.rs[i]); }
    }
    for (i = 0; i < s.cards.length; i++) { mix(s.cards[i][0]); mix(s.cards[i][1]); }
    return h >>> 0;
  };

  function ev(s, t, p, o) {
    var e = o || {};
    e.t = t; e.p = p; e.f = s.frame; e.id = s.evn++;
    s.ev.push(e);
    return e;
  }

  function setMove(f, id, vr) {
    f.pm = f.move; f.pq = f.mq; f.bq = 0;
    f.move = id; f.mq = 0; f.vr = vr | 0; f.hd = 0;
  }
  S._setMove = setMove;
  function mfOf(f) { return f.mq >> 2; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function sgn(v) { return v > 0 ? 1 : v < 0 ? -1 : 0; }
  function absv(v) { return v < 0 ? -v : v; }
  function dist(f, o) { return (o.x - f.x) * f.face; }
  function standing(o) { var t = MV[o.move].t; return t === T_NEU || t === T_ATK || t === T_RE || t === T_DEF; }

  /* ---------- input / decisions ---------- */
  function think(s, f, o, inp, live) {
    var pr = inp & ~f.pin; f.pin = inp;
    var fw = f.face > 0 ? B_R : B_L, bk = f.face > 0 ? B_L : B_R;
    var dir = ((inp & fw) ? 1 : 0) | ((inp & bk) ? 2 : 0) | ((inp & B_U) ? 4 : 0) | ((inp & B_D) ? 8 : 0);
    f.dir = dir;
    if (pr & B_D) f.dnT = 0; else if (f.dnT < 255) f.dnT++;
    if (f.slT < 255) f.slT++;
    var btn = (pr & B_G) ? 3 : (pr & B_K) ? 2 : (pr & B_P) ? 1 : (pr & B_B) ? 4 : 0;
    if (btn) { f.bb = btn; f.bd = dir; f.bt = 8; } else if (f.bt > 0) { f.bt--; if (!f.bt) f.bb = 0; }
    if (pr & bk) f.bk = 8; else if (f.bk > 0) f.bk--;
    if (!live) return;
    var mv = MV[f.move], mf = mfOf(f), id = f.move;

    // clinch
    if (id === M.CLINCH || id === M.CLINCHED) {
      if (f.bb === 1 || f.bb === 2) {
        var el = f.bb === 1 && ((f.bd | dir) & 1);
        startAtk(s, f, el ? M.CELBOW : M.CKNEE); f.bb = 0; return;
      }
      if (f.bb === 3) {
        f.bb = 0; spend(f, 50);
        if (f.ctl) { setMove(f, M.CTRIP); setMove(o, M.CHIT, 1); f.st[TDA_]++; ev(s, 'trip', f.i); }
        else { f.ctl = 1; o.ctl = 0; setMove(f, M.CLINCH); setMove(o, M.CLINCHED); ev(s, 'pummel', f.i); }
        return;
      }
      if (f.bk) { f.bk = 0; breakClinch(s, f, o); return; }
      return;
    }
    // ground
    if (id === M.GTOP) {
      if (f.bb === 1) { f.bb = 0; startAtk(s, f, M.GNP); return; }
      if (f.bb === 2 || f.bk) { f.bb = 0; f.bk = 0; standUp(s, f, o); ev(s, 'standup', f.i); return; }
      return;
    }
    if (id === M.GBOT || id === M.GCOVER) {
      if (f.bb === 3) { f.bb = 0; setMove(f, M.GSCRAM); spend(f, 40); f.esc += 70 + (f.sta >> 4); f.gU = 0; f.gH = 0; return; }
      if (f.bk) { f.bk = 0; setMove(f, M.GSHRIMP); spend(f, 50); f.esc += 95 + (f.sta >> 4); f.gU = 0; f.gH = 0; return; }
      if ((inp & B_B) && id === M.GBOT) { setMove(f, M.GCOVER); return; }
      if (!(inp & B_B) && id === M.GCOVER) { setMove(f, M.GBOT); return; }
      return;
    }

    // standing
    var can = mv.t === T_NEU || id === M.BLOCK || id === M.BLOCKLO || (id === M.DUCK && mf >= 3) || (id === M.SLIP && mf >= 12);
    var chain = 0;
    if (mv.t === T_ATK && f.bb && mf >= mv.s + mv.a - 1 && mf < mv.len - 1) {
      if (id === M.JAB) chain = f.bb === 1 ? M.CROSS : f.bb === 2 ? M.LKICK : 0;
      else if (id === M.CROSS) chain = f.bb === 1 ? M.HOOK : f.bb === 2 ? M.LKICK : 0;
      else if (id === M.HOOK || id === M.BODY) chain = f.bb === 2 ? M.LKICK : f.bb === 1 && id === M.BODY ? M.HOOK : 0;
      if (chain) { f.bb = 0; startAtk(s, f, chain); return; }
    }
    if (!can) return;
    if (f.bb) {
      var a = pick(f, o, f.bb, f.bd | dir);
      if (a >= 0) {
        f.bb = 0;
        if (a === M.SLIP) { setMove(f, M.SLIP); f.slT = 0; spend(f, 20); }
        else startAtk(s, f, a);
        return;
      }
      if (f.bb === 4) f.bb = 0;
    }
    if (inp & B_B) {
      var want = (dir & 8) ? M.BLOCKLO : M.BLOCK;
      if (id !== want) setMove(f, want);
      return;
    }
    if (id === M.BLOCK || id === M.BLOCKLO) { setMove(f, I_IDLE); id = I_IDLE; }
    if (id === M.DUCK || id === M.SLIP) return;
    if (pr & B_D) { setMove(f, M.DUCK); f.slT = 0; return; }
    if (dir & 3) { if (id !== I_WALK) setMove(f, I_WALK); }
    else if (id === I_WALK) setMove(f, I_IDLE);
  }

  function pick(f, o, b, d) {
    var dx = dist(f, o) / FX;
    if (b === 1) {
      if (d & 8) return M.BODY;
      if (f.slT < 30) return M.UPPER;
      if (d & 1) return M.CROSS;
      if (d & 2) return M.HOOK;
      return M.JAB;
    }
    if (b === 2) {
      if (d & 4) return M.KNEE;
      if (d & 1) return dx < 80 ? M.KNEE : M.BKICK;
      if (d & 2) return M.HKICK;
      return M.LKICK;
    }
    if (b === 3) return (d & 8) ? M.SHOOT : M.GRAB;
    if (b === 4) return (d & 2) ? M.SLIP : -1;
    return -1;
  }
  function spend(f, c) { f.sta = f.sta - c < 0 ? 0 : f.sta - c; f.idle = 0; }
  function startAtk(s, f, id) {
    var mv = MV[id];
    setMove(f, id);
    spend(f, mv.cost || 0);
    if (mv.dmg && mv.t === T_ATK) f.st[THR]++;
    else if (mv.dmg) f.st[THR]++;
    if (mv.shot) { f.st[TDA_]++; ev(s, 'shoot', f.i); }
  }
  function breakClinch(s, f, o) {
    setMove(f, M.CBREAK); setMove(o, M.CBREAK); f.ctl = 0; o.ctl = 0;
    f.vx = -f.face * 4 * FX; o.vx = -o.face * 4 * FX;
    ev(s, 'break', f.i);
  }
  function standUp(s, top, bot) {
    setMove(top, M.GUPT); setMove(bot, M.GUPB); top.ctl = 0; bot.ctl = 0; bot.esc = 0;
  }
  function takedown(s, f, o, vr) {
    setMove(f, M.TDA, vr); setMove(o, M.TDD, vr);
    f.ctl = 1; o.ctl = 0; o.face = -f.face; o.esc = 0; o.gU = 0; o.gH = 0; f.grT = 0; o.grT = 0;
    f.st[TD]++;
    ev(s, 'td', f.i, { vr: vr });
  }

  /* ---------- per-frame advance ---------- */
  function walkSpeed(f, back) {
    var v = back ? 560 : 650;                           // 1/256 px per frame (2.2 / 2.55 px)
    v = v - ((v * f.leg) / 2800 | 0);                   // accumulated leg kicks slow you down
    if (f.sta < 200) v = (v * 85 / 100) | 0;
    return v;
  }

  function adv(s, f, o) {
    var id = f.move, mv = MV[id];
    var hold = (id === M.DUCK && mfOf(f) >= 7 && (f.pin & B_D));
    if (!hold) f.mq += 4;
    if (f.bq < 64) f.bq += 4;
    var mf = mfOf(f);
    var set = false;
    if (id === I_WALK) {
      var sp = (f.dir & 1) ? walkSpeed(f, 0) : (f.dir & 2) ? -walkSpeed(f, 1) : 0;
      f.vx = f.face * sp; set = true;
    } else if (mv.t === T_ATK) {
      if (mv.step && mf <= mv.s && dist(f, o) > MINSEP + 6 * FX) { f.vx = f.face * ((mv.step * FX / mv.s) | 0); set = true; }
      if (mv.shot && mf >= 6 && mf < mv.s + mv.a) { f.vx = f.face * (mf < mv.s ? 3 : 6) * FX; set = true; }
    } else if (id === M.STAG && mf < 22) {
      f.vx = -f.face * (mf < 10 ? 2 * FX : FX); set = true;
    } else if (id === M.TDA && mf < 18) {
      f.vx = f.face * 2 * FX; set = true;
    } else if (id === M.SPRAWL && mf < 10) {
      f.vx = -f.face * FX; set = true;
    } else if (id === M.STUFFED && mf > 26 && mf < 38) {
      f.vx = -f.face * FX * 2; set = true;
    } else if (id === M.GUPT && mf > 8 && mf < 24) {
      f.vx = -f.face * 2 * FX; set = true;
    }
    if (!set) f.vx = (f.vx * 13 / 16) | 0;

    // stamina
    if (mv.t === T_NEU || mv.t === T_DEF && id !== M.BLOCK) {
      f.idle++;
      if (f.idle > 20) f.sta += id === I_WALK ? 3 : 5;
    } else if (mv.t === T_GR || mv.t === T_CL) { if (id !== M.GSCRAM && id !== M.GSHRIMP) f.sta += 1; }
    else if (id === M.BLOCK) f.sta += 1;
    if (f.sta > 1000) f.sta = 1000;

    if (mv.t === T_GR || mv.t === T_CL) {
      f.grT++;
      if (f.ctl) f.st[CTRL]++;
    }
    if (mv.len && mf >= mv.len) endMove(s, f, o);
  }

  function endMove(s, f, o) {
    var id = f.move, mv = MV[id], over = s.ph === PH.KO || s.ph === PH.END;
    if (mv.t === T_ATK) {
      if (!f.hd && (mv.dmg || mv.grab)) ev(s, 'whiff', f.i);
      setMove(f, (f.pin & B_B) && !over ? M.BLOCK : I_IDLE); return;
    }
    switch (id) {
      case M.KD: setMove(f, M.DOWN); return;
      case M.DOWN: if (over || s.ph === PH.ROUNDEND && false) { f.mq -= 4; return; } setMove(f, M.KDUP); return;
      case M.KDUP: setMove(f, I_IDLE); return;
      case M.TDA: setMove(f, M.GTOP); f.grT = 0; ev(s, 'slam', f.i); return;
      case M.TDD: setMove(f, M.GBOT); f.grT = 0; return;
      case M.GNP: setMove(f, M.GTOP); return;
      case M.GHIT: case M.GSCRAM: case M.GSHRIMP:
        if (over && id === M.GHIT) { f.mq -= 4; return; }
        setMove(f, M.GBOT); return;
      case M.GUPT: case M.GUPB: setMove(f, I_IDLE); f.ctl = 0; return;
      case M.CKNEE: case M.CELBOW: case M.CHIT:
        if (MV[o.move].t !== T_CL && o.move !== M.TDA && o.move !== M.TDD) { setMove(f, I_IDLE); f.ctl = 0; return; }
        if (MV[o.move].t === T_CL) setMove(f, f.ctl ? M.CLINCH : M.CLINCHED);
        return;
      case M.CTRIP:
        var ok = f.sta >= 150 && rnd(s, 100) < 55 + ((f.sta - o.sta) / 20 | 0) + ((1000 - o.sta) / 40 | 0);
        if (ok) takedown(s, f, o, 1);
        else breakClinch(s, f, o);
        return;
      default:
        setMove(f, (f.pin & B_B) && mv.t !== T_DN && !over ? M.BLOCK : I_IDLE);
    }
  }

  /* ---------- hits ---------- */
  // returns 0 or an outcome code: 1 hit, 2 block, 3 evade, 4 clinch, 5 sprawl, 6 takedown
  function check(s, f, o) {
    var mv = MV[f.move], mf = mfOf(f);
    if (!mv.s || f.hd || mf < mv.s || mf >= mv.s + mv.a) return 0;
    if (mf === mv.s && (mv.dmg || mv.shot)) ev(s, 'swing', f.i, { mv: f.move });
    var om = MV[o.move], omf = mfOf(o), dx = dist(f, o);
    if (f.move === M.GNP) return (o.move === M.GBOT || o.move === M.GCOVER || o.move === M.GHIT || o.move === M.GSCRAM || o.move === M.GSHRIMP) ? (o.move === M.GCOVER ? 2 : 1) : 0;
    if (mv.t === T_CL) return om.t === T_CL || o.move === M.CTRIP ? 1 : 0;
    if (dx <= 0 || dx > mv.reach * FX) return 0;
    if (om.t === T_DN || om.t === T_GR || om.t === T_TR || om.t === T_CL || om.t === T_WIN) return 0;
    if (mv.grab) return o.move === M.SLIP && omf < 14 ? 0 : 4;
    if (mv.shot) {
      if (o.move === M.SPRAWL) return 0;
      var canSprawl = (o.pin & B_D) && o.dnT <= 26 && (om.t === T_NEU || om.t === T_DEF || (om.t === T_ATK && omf >= om.s + om.a));
      if (canSprawl && (o.sta >= 120 || rnd(s, 100) < 40)) return 5;
      return 6;
    }
    if (mv.z === 0) {
      if (o.move === M.SLIP && omf >= 2 && omf < 15) return 3;
      if (o.move === M.DUCK && omf >= 3 && !mv.up) return 3;
      if (o.move === M.SHOOT && omf >= 5 && !mv.up) return 3;
    }
    if ((o.move === M.BLOCK || o.move === M.BSTUN) && mv.z <= 1) return 2;
    if ((o.move === M.BLOCKLO || o.move === M.BSTUNLO) && mv.z >= 1) return 2;
    return 1;
  }

  function apply(s, f, o, r) {
    var mv = MV[f.move], om = MV[o.move], omf = mfOf(o);
    f.hd = 1;
    if (r === 3) { ev(s, 'evade', o.i, { by: f.i, z: mv.z }); return; }
    if (r === 4) {
      setMove(f, M.CLINCH); setMove(o, M.CLINCHED); f.ctl = 1; o.ctl = 0; o.face = -f.face;
      f.grT = 0; o.grT = 0; ev(s, 'clinch', f.i); return;
    }
    if (r === 5) {
      setMove(o, M.SPRAWL); setMove(f, M.STUFFED); spend(f, 80); spend(o, 40);
      ev(s, 'sprawl', o.i); return;
    }
    if (r === 6) { takedown(s, f, o, 0); o.hp -= 25; if (o.hp < 1) o.hp = 1; return; }
    if (r === 2) {
      var chip = (mv.dmg * 6 / 10) | 0;
      spend(o, chip);
      if (f.move === M.GNP) { o.hp -= (mv.dmg / 6) | 0; if (o.hp < 1) o.hp = 1; o.gU = 0; o.gH = 0; }
      else {
        setMove(o, (o.move === M.BLOCKLO || o.move === M.BSTUNLO) ? M.BSTUNLO : M.BSTUN);
        o.vx = f.face * 2 * FX; f.vx = -f.face * FX;
        if (mv.z === 2) f.leg = clamp(f.leg + 70, 0, 1000);     // checked leg kick hurts the kicker
      }
      s.hs = 2;
      ev(s, 'block', f.i, { z: mv.z, dmg: mv.dmg, mv: f.move });
      return;
    }
    // clean hit
    var ctr = (om.t === T_ATK && (omf < om.s || omf >= om.s + om.a)) || o.move === M.SHOOT;
    var z = mv.z, dmg = mv.dmg;
    if (f.move === M.KNEE && (o.move === M.SHOOT || o.move === M.DUCK || o.move === M.HITB)) { z = 0; dmg = dmg * 3 / 2 | 0; ctr = true; }
    dmg = (dmg * (230 + (f.sta * 15 / 100 | 0)) / 1000) | 0;     // x0.38 at full stamina, x0.23 when gassed
    if (ctr) dmg = dmg * 3 / 2 | 0;
    o.hp -= dmg;
    f.st[LND]++; f.st[DMG] += dmg; if (dmg >= 60 || ctr) f.st[SIG]++;
    if (mv.sd) spend(o, mv.sd);
    if (mv.leg) o.leg = clamp(o.leg + mv.leg, 0, 1000);
    o.hz = z; o.hpow = clamp(mv.hv + (ctr ? 1 : 0), 0, 3); o.idle = 0;
    var heavy = mv.hv + (ctr ? 1 : 0);
    s.hs = heavy >= 2 ? 6 : heavy === 1 ? 5 : 3;
    var e = ev(s, 'hit', f.i, { z: z, dmg: dmg, hv: heavy, ctr: ctr ? 1 : 0, mv: f.move });
    if (o.hp <= 0) { o.hp = 0; e.ko = 1; ko(s, f, o, MK); return; }
    if (om.t === T_CL) { setMove(o, M.CHIT, z); return; }
    if (f.move === M.GNP) { setMove(o, M.GHIT); o.gH++; return; }
    o.vx = f.face * (mv.kb || 2) * FX;
    var kdc = -1;
    if (z === 0 && heavy >= 1 && o.hp < 520) kdc = mv.hv * 4 + (ctr ? 7 : 0) + ((520 - o.hp) / 30 | 0) + (o.sta < 200 ? 5 : 0);
    else if (z === 1 && heavy >= 1 && o.sta < 120) kdc = 18;
    else if (z === 2 && o.leg >= 900) kdc = 15;
    if (kdc > 0 && rnd(s, 100) < kdc) { knockdown(s, f, o, z === 0 ? 0 : z === 1 ? 1 : 2); return; }
    if (z === 0) setMove(o, (ctr && mv.hv >= 1) || dmg >= 125 ? M.STAG : heavy >= 1 ? M.HITHH : M.HITH, f.move === M.UPPER ? 1 : f.move === M.HOOK || f.move === M.HKICK ? 2 : 0);
    else if (z === 1) setMove(o, M.HITB);
    else setMove(o, M.HITL);
  }

  function knockdown(s, f, o, vr) {
    setMove(o, M.KD, vr);
    o.kd++; f.st[KDS]++; o.vx = f.face * 3 * FX;
    s.hs = 9;
    ev(s, 'kd', f.i, { n: o.kd });
    if (o.kd >= 3) ko(s, f, o, MTKO);
  }

  function ko(s, f, o, method) {
    var om = MV[o.move];
    if (method === MK) { setMove(o, M.KO, (om.t === T_GR || o.move === M.TDD) ? 1 : 0); o.vx = f.face * 3 * FX; }
    s.ph = PH.KO; s.phT = 0; s.ts = 1; s.hs = method === MK ? 10 : 6;
    s.winner = f.i; s.method = method; s.endRound = s.round; s.endTime = s.roundTime - s.tm;
    ev(s, 'ko', f.i, { method: method });
  }

  /* ---------- positions ---------- */
  function positions(s, scale) {
    var a = s.p[0], b = s.p[1], i, f;
    for (i = 0; i < 2; i++) { f = s.p[i]; f.x += scale === 4 ? f.vx : (f.vx * scale / 4) | 0; }
    var ma = MV[a.move], mb = MV[b.move];
    var top = a.ctl ? a : b, bot = top === a ? b : a;
    if (ma.t === T_CL && mb.t === T_CL || (a.move === M.CTRIP || b.move === M.CTRIP)) {
      var mid = (a.x + b.x) >> 1, ctl = a.ctl ? a : b, oth = ctl === a ? b : a;
      ctl.x = mid - ctl.face * 27 * FX; oth.x = mid + ctl.face * 27 * FX;
    } else if ((top.move === M.TDA || MV[top.move].t === T_GR) && (bot.move === M.TDD || MV[bot.move].t === T_GR) && top.ctl) {
      var tx = top.x + top.face * (top.move === M.TDA ? 40 : 46) * FX;
      bot.x += (tx - bot.x) / 3 | 0;
    } else {
      var dx = b.x - a.x, ad = absv(dx);
      var solid = MV[a.move].t !== T_DN || MV[b.move].t !== T_DN;
      if (ad < MINSEP && solid) {
        var sg = dx === 0 ? (a.face > 0 ? 1 : -1) : sgn(dx), push = ((MINSEP - ad) / 2) | 0;
        a.x -= sg * push; b.x += sg * (MINSEP - ad - push);
      }
    }
    for (i = 0; i < 2; i++) {
      f = s.p[i];
      if (f.x < -WALL) { f.x = -WALL; if (f.vx < 0) f.vx = 0; }
      if (f.x > WALL) { f.x = WALL; if (f.vx > 0) f.vx = 0; }
    }
    // a fighter pinned on the cage pushes the other away
    var dx2 = b.x - a.x;
    if (absv(dx2) < MINSEP && MV[a.move].t !== T_CL && MV[a.move].t !== T_GR && MV[a.move].t !== T_TR && MV[b.move].t !== T_GR && MV[b.move].t !== T_TR) {
      var sg2 = dx2 === 0 ? 1 : sgn(dx2);
      if (absv(a.x) === WALL) b.x = a.x + sg2 * MINSEP; else a.x = b.x - sg2 * MINSEP;
    }
    // facing
    for (i = 0; i < 2; i++) {
      f = s.p[i]; var o = s.p[1 - i], t = MV[f.move].t;
      if ((t === T_NEU || f.move === M.BLOCK) && o.x !== f.x) f.face = o.x > f.x ? 1 : -1;
    }
  }

  /* foot planting: feet stay pinned while the body moves, the farther-off foot steps */
  var STEP = 8;
  function feet(s, f) {
    var mv = MV[f.move];
    var dL = f.x + f.face * 24 * FX, dR = f.x - f.face * 27 * FX;
    if (!mv.pl) { f.fL = dL; f.fR = dR; f.stF = 0; f.stT = 0; return; }
    if (f.stF) {
      f.stT++;
      if (f.stT >= STEP) {
        var tgt = (f.stF === 1 ? dL : dR) + ((f.vx * 3) | 0);
        if (f.stF === 1) f.fL = tgt; else f.fR = tgt;
        f.stF = 0; f.stT = 0;
        if (f.move === I_WALK) s._step = 1;
      }
      return;
    }
    var eL = absv(f.fL - dL), eR = absv(f.fR - dR);
    // the two feet must also stay on their own side of the body
    if ((f.fL - f.x) * f.face < 6 * FX) eL += 40 * FX;
    if ((f.x - f.fR) * f.face < 6 * FX) eR += 40 * FX;
    var thr = (mv.pl === 1 ? 9 : 26) * FX;
    if (eL > thr || eR > thr) {
      if (mv.pl === 2 && eL < 34 * FX && eR < 34 * FX) return;
      var moving = f.vx * f.face;   // + forward
      var pickL = moving > 64 ? eL * 5 / 4 >= eR : moving < -64 ? eL > eR * 5 / 4 : eL >= eR;
      f.stF = pickL ? 1 : 2; f.stT = 0; f.stA = pickL ? f.fL : f.fR;
    }
  }

  /* ---------- rounds / scoring ---------- */
  function scoreRound(s) {
    var pts = [0, 0], kd = [0, 0], i;
    for (i = 0; i < 2; i++) {
      var f = s.p[i], dl = function (k) { return f.st[k] - f.rs[k]; };
      pts[i] = dl(DMG) + dl(SIG) * 15 + dl(TD) * 90 + (dl(CTRL) / 5 | 0) + dl(KDS) * 300;
      kd[i] = dl(KDS);
    }
    var c = [10, 10];
    if (pts[0] !== pts[1]) {
      var w = pts[0] > pts[1] ? 0 : 1, l = 1 - w;
      c[l] = (kd[w] - kd[l] >= 2 || (kd[w] - kd[l] >= 1 && pts[w] - pts[l] > 400)) ? 8 : 9;
    }
    s.cards.push(c);
  }
  function decision(s) {
    var t = [0, 0], i;
    for (i = 0; i < s.cards.length; i++) { t[0] += s.cards[i][0]; t[1] += s.cards[i][1]; }
    if (t[0] === t[1]) { t[0] = s.p[0].st[DMG] + s.p[0].st[KDS] * 300; t[1] = s.p[1].st[DMG] + s.p[1].st[KDS] * 300; }
    s.ph = PH.END; s.phT = 0; s.endRound = s.round; s.endTime = s.roundTime;
    if (t[0] === t[1]) { s.winner = -1; s.method = MDRAW; }
    else {
      s.winner = t[0] > t[1] ? 0 : 1; s.method = MDEC;
      setMove(s.p[s.winner], M.WIN);
    }
    ev(s, 'decision', s.winner);
    ev(s, 'end', s.winner);
  }
  function nextRound(s) {
    s.round++; s.tm = s.roundTime; s.ph = PH.INTRO; s.phT = 0; s.hs = 0; s.ts = 4;
    for (var i = 0; i < 2; i++) {
      var f = s.p[i];
      place(s, f);
      f.hp = f.hp + 150 > 1000 ? 1000 : f.hp + 150; f.sta = 1000; f.leg = f.leg >> 1; f.kd = 0;
      for (var k = 0; k < NST; k++) f.rs[k] = f.st[k];
    }
    ev(s, 'roundStart', -1, { round: s.round });
  }
  function toNeutral(s, f, o) {
    var t = MV[f.move].t;
    if (t === T_CL) { setMove(f, M.CBREAK); f.ctl = 0; }
    if (t === T_GR) { setMove(f, f.ctl ? M.GUPT : M.GUPB); f.ctl = 0; }
  }

  /* ---------- step ---------- */
  S.step = function (s, i0, i1) {
    s.ev = []; s.frame++;
    i0 = i0 & 255; i1 = i1 & 255;
    var a = s.p[0], b = s.p[1], k;
    s._step = 0;

    if (s.ph === PH.KO || s.ph === PH.END) {
      think(s, a, b, i0, false); think(s, b, a, i1, false);
      if (s.hs > 0) { s.hs--; return; }
      s.phT++;
      if (s.ph === PH.KO) s.ts = s.phT < 80 ? 1 : s.phT < 120 ? 2 : 4;
      else s.ts = 4;
      for (k = 0; k < 2; k++) slowAdv(s, s.p[k], s.p[1 - k]);
      positions(s, s.ts);
      feet(s, a); feet(s, b);
      if (s.ph === PH.KO && s.phT >= 210) {
        s.ph = PH.END; s.phT = 0; s.ts = 4;
        var w = s.p[s.winner];
        if (MV[w.move].t !== T_GR) setMove(w, M.WIN);
        ev(s, 'end', s.winner);
      }
      return;
    }
    if (s.ph === PH.INTRO) {
      think(s, a, b, i0, false); think(s, b, a, i1, false);
      if (s.phT === 0 && s.round === 1 && s.frame === 1) ev(s, 'roundStart', -1, { round: 1 });
      s.phT++;
      adv(s, a, b); adv(s, b, a); positions(s, 4); feet(s, a); feet(s, b);
      if (s.phT >= S.introLen(s)) { s.ph = PH.FIGHT; s.phT = 0; ev(s, 'fight', -1, { round: s.round }); }
      return;
    }
    if (s.ph === PH.ROUNDEND) {
      think(s, a, b, 0, false); think(s, b, a, 0, false);
      s.phT++;
      if (s.phT === 1) { toNeutral(s, a, b); toNeutral(s, b, a); }
      adv(s, a, b); adv(s, b, a); positions(s, 4); feet(s, a); feet(s, b);
      if (s.phT >= 150) { if (s.round < s.rounds) nextRound(s); else decision(s); }
      return;
    }
    // FIGHT
    if (s.hs > 0) {
      s.hs--;
      think(s, a, b, i0, false); think(s, b, a, i1, false);
      return;
    }
    think(s, a, b, i0, true); think(s, b, a, i1, true);
    adv(s, a, b); adv(s, b, a);
    if (s.ph !== PH.FIGHT) return;
    var r0 = check(s, a, b), r1 = check(s, b, a);
    if (r0 && r1 && (r0 >= 4 || r1 >= 4)) { if (r0 >= 4 && r1 < 4) r0 = 0; else if (r1 >= 4 && r0 < 4) r1 = 0; else r1 = 0; }
    if (r0) apply(s, a, b, r0);
    if (r1 && s.ph === PH.FIGHT) apply(s, b, a, r1);
    else if (r1) b.hd = 1;
    if (s.ph !== PH.FIGHT) { positions(s, 4); return; }
    // grapple bookkeeping
    for (k = 0; k < 2; k++) {
      var f = s.p[k], o = s.p[1 - k];
      if (f.move === M.CLINCH || f.move === M.CLINCHED) {
        if (f.grT > 260 && f.ctl) { breakClinch(s, f, o); ev(s, 'refbreak', -1); }
      }
      if (!f.ctl && MV[f.move].t === T_GR) {
        var dfd = f.move === M.GCOVER || f.move === M.GSCRAM || f.move === M.GSHRIMP;
        if (dfd) { f.gU = 0; f.gH = 0; } else f.gU++;
        if (f.esc > 0) f.esc -= 2;
        if (f.esc < 0) f.esc = 0;
        var need = 700 + ((o.sta - f.sta) / 3 | 0);
        if (f.esc >= need) { standUp(s, o, f); ev(s, 'escape', f.i); }
        else if (f.gU >= 180 && f.gH >= 3) { ko(s, o, f, MTKO); ev(s, 'stoppage', o.i); }
        else if (f.grT > 600 && o.move === M.GTOP) { standUp(s, o, f); ev(s, 'refstand', -1); }
      }
    }
    positions(s, 4);
    feet(s, a); feet(s, b);
    if (s._step) ev(s, 'step', -1);
    s.tm--;
    if (s.tm <= 0 && s.ph === PH.FIGHT) {
      s.tm = 0; s.ph = PH.ROUNDEND; s.phT = 0;
      scoreRound(s);
      ev(s, 'roundEnd', -1, { round: s.round });
    }
  };

  // KO / end phase: animations play out (optionally slowed), no gameplay
  function slowAdv(s, f, o) {
    var id = f.move, mv = MV[id];
    f.mq += s.ts;
    if (f.bq < 64) f.bq += s.ts;
    f.vx = (f.vx * (s.ts === 4 ? 13 : s.ts === 2 ? 14 : 15) / 16) | 0;
    if (mv.len && (f.mq >> 2) >= mv.len) endMove(s, f, o);
    if (f.move === M.WIN) f.face = o.x > f.x ? 1 : -1;
    if (s.ph === PH.KO && s.phT === 110 && f.i === s.winner && (f.move === M.GTOP || f.move === M.GNP)) setMove(f, M.GUPT);
  }

  S.forfeit = function (s, winner) {
    if (s.ph === PH.END) return;
    s.ph = PH.END; s.phT = 0; s.winner = winner; s.method = 4; s.endRound = s.round; s.endTime = s.roundTime - s.tm;
    setMove(s.p[winner], M.WIN);
    ev(s, 'end', winner);
  };

  /* ---------- determinism self-test ---------- */
  S.selfTest = function (frames) {
    frames = frames || 3000;
    var seed = 12345, inputs = [], r = 99991, i;
    function nr() { r ^= r << 13; r ^= r >>> 17; r ^= r << 5; return r >>> 0; }
    var cur0 = 0, cur1 = 0;
    for (i = 0; i < frames; i++) {
      if (nr() % 6 === 0) cur0 = nr() & 255;
      if (nr() % 6 === 0) cur1 = nr() & 255;
      if (nr() % 3 === 0) cur0 &= ~(B_P | B_K | B_G);
      if (nr() % 3 === 0) cur1 &= ~(B_P | B_K | B_G);
      inputs.push([cur0, cur1]);
    }
    var opts = { roundTime: 1200 };
    var A = S.create(seed, opts), ha = [], evA = 0;
    for (i = 0; i < frames; i++) { S.step(A, inputs[i][0], inputs[i][1]); ha.push(S.hash(A)); evA += A.ev.length; }
    // B: rollback every 7 frames: save, simulate 8 frames with wrong inputs, restore (via JSON) and resimulate
    var B = S.create(seed, opts), mism = -1, rolls = 0;
    for (i = 0; i < frames; i++) {
      if (i % 7 === 0) {
        var snap = S.save(B);
        for (var k = 0; k < 8; k++) S.step(B, (nr() & 255), (nr() & 255));
        B = S.load(JSON.parse(JSON.stringify(snap))); rolls++;
      }
      S.step(B, inputs[i][0], inputs[i][1]);
      if (S.hash(B) !== ha[i] && mism < 0) mism = i;
    }
    var C = S.load(S.save(A));
    return { ok: mism < 0, frames: frames, rollbacks: rolls, hashA: ha[frames - 1], hashB: S.hash(B), mismatchAt: mism,
      phase: A.ph, round: A.round, winner: A.winner, method: S.METHOD[A.method], events: evA,
      hp: [A.p[0].hp, A.p[1].hp], copyHashOk: S.hash(C) === S.hash(A) };
  };
})();

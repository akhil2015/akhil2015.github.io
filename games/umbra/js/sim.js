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
  d('SHOOT', { t: T_ATK, pl: 1, s: 12, a: 10, r: 26, z: -1, reach: 68, cost: 110, step: 0, shot: 1, phys: { offBalance: [5, 26] } });   // the shot is an all-in dive (physics QA exemption; the sim ignores phys)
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
  d('DASH', { t: T_NEU, pl: 0, len: 16 });
  d('BDASH', { t: T_NEU, pl: 0, len: 18 });
  d('AIRHIT', { t: T_RE, pl: 0 });          // launched / juggled: ends on landing
  d('DAZED', { t: T_RE, pl: 1 });           // Eclipse window: loser stands dazed
  d('FINV', { t: T_RE, pl: 0, len: 150 });  // default finisher victim
  d('MERCY', { t: T_WIN, pl: 1 });           // Mercy Bow: the winner bows, then turns their back (held)
  var I_IDLE = M.IDLE, I_WALK = M.WALK;
  S.moveName = function (id) { return MV[id] ? MV[id].n : '?'; };

  // stats indices
  var THR = 0, LND = 1, SIG = 2, TDA_ = 3, TD = 4, CTRL = 5, DMG = 6, KDS = 7, ECLS = 8, MERCY = 9, NST = 10;
  S.STAT = { thrown: 0, landed: 1, sig: 2, tdAtt: 3, td: 4, ctrl: 5, dmg: 6, kd: 7, eclipse: 8, mercy: 9 };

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

  /* ---------- character registry (plugins: js/chars/<id>.js call MMA.chars.register(def)) ---------- */
  // Fixed roster order: a fighter's `ch` (in state + hash) is its index here, independent of load order.
  var ROSTER = S.ROSTER = ['brakka', 'linsao', 'duna', 'kestrel', 'ren', 'mara', 'jinx', 'sable', 'rook', 'hask'];
  var DEFS = {};
  // percent modifiers (100 = neutral), merged from trait.mods and passive.mods, copied into f.md[] at create
  var MODK = S.MODK = ['dmgDealt', 'dmgTaken', 'headTaken', 'bodyTaken', 'legTaken', 'walk', 'reach', 'cost', 'regen', 'meterGain', 'chip', 'grapple', 'balance', 'kdResist'];
  var MD = {}; MODK.forEach(function (k, i) { MD[k] = i; });
  var TOK = { F: 6, B: 4, D: 2, U: 8, DF: 3, FD: 3, DB: 1, BD: 1, UF: 9, FU: 9, UB: 7, BU: 7 };
  var BTN = { P: 1, K: 2, G: 3, B: 4 };
  var DIRB = { F: 1, B: 2, U: 4, D: 8 };
  // 'D,F+P' -> {seq:[2,6], btn:1}; 'F+P' -> {seq:[], dir:1, btn:1}
  function parseIn(str) {
    var t = String(str || '').replace(/\s/g, '').toUpperCase(), plus = t.lastIndexOf('+');
    var btn = BTN[plus >= 0 ? t.slice(plus + 1) : t] || 0, head = plus >= 0 ? t.slice(0, plus) : (btn ? '' : t);
    var seq = [], dir = 0;
    if (head) head.split(',').forEach(function (k) { if (TOK[k]) seq.push(TOK[k]); });
    if (seq.length === 1 && plus >= 0 && head.indexOf(',') < 0) { dir = DIRB[head] || 0; }
    return { seq: seq, btn: btn, dir: dir };
  }
  S.parseInput = parseIn;
  // input macro for a notation string ('D,F+P', 'F,B,F,D+P', 'G+K'): array of 8-bit inputs, one per frame. face: 1 = facing right
  S.macro = function (str, face) {
    var t = String(str).replace(/\s/g, '').toUpperCase(), q = parseIn(str), out = [], fw = face > 0 ? B_R : B_L, bk = face > 0 ? B_L : B_R;
    function bits(tok) { var b = 0; if (tok === 6 || tok === 3 || tok === 9) b |= fw; if (tok === 4 || tok === 1 || tok === 7) b |= bk; if (tok <= 3) b |= B_D; if (tok >= 7) b |= B_U; return b; }
    var prev = 0, last = 0;
    for (var i = 0; i < q.seq.length; i++) {
      if (q.seq[i] === prev) { out.push(0); out.push(0); }
      last = bits(q.seq[i]); out.push(last); out.push(last); prev = q.seq[i];
    }
    if (q.dir && !q.seq.length) last = q.dir === 1 ? fw : q.dir === 2 ? bk : q.dir === 4 ? B_U : B_D;
    var bb = t === 'G+K' ? (B_G | B_K) : t === 'P+K' ? (B_P | B_K) : q.btn === 1 ? B_P : q.btn === 2 ? B_K : q.btn === 3 ? B_G : q.btn === 4 ? B_B : 0;
    out.push(last | bb); out.push(last | bb); out.push(0);
    return out;
  };
  var CH = MMA.chars = S.chars = {
    ROSTER: ROSTER, MODK: MODK,
    register: function (def) { try { return register(def); } catch (e) { if (typeof console !== 'undefined') console.error('[chars] ' + (def && def.id) + ': ' + e.message); return null; } },
    get: function (k) { return typeof k === 'number' ? DEFS[ROSTER[k]] || null : DEFS[k] || null; },
    index: function (id) { return ROSTER.indexOf(id); },
    list: function () { var a = []; for (var i = 0; i < ROSTER.length; i++) if (DEFS[ROSTER[i]]) a.push(DEFS[ROSTER[i]]); return a; },
    first: function () { for (var i = 0; i < ROSTER.length; i++) if (DEFS[ROSTER[i]]) return i; return -1; }
  };
  var DEF_NM = { P: 'JAB', FP: 'CROSS', BP: 'HOOK', DP: 'BODY', UP: 'UPPER', K: 'LKICK', FK: 'BKICK', BK: 'HKICK', DK: 'LKICK', UK: 'KNEE', G: 'GRAB', FG: 'GRAB', BG: 'GRAB', DG: 'SHOOT' };
  var MOVE_INT = ['s', 'a', 'r', 'len', 'dmg', 'z', 'reach', 'cost', 'step', 'hv', 'kb', 'force', 'sd', 'leg', 'chip', 'mg', 'launch', 'pull', 'kd', 'throw', 'wpn', 'up', 'body', 'aa', 'tele', 'bal', 'pl'];
  var stanceBase = null;
  function defMove(name, m) {
    var o = {}, k;
    for (k in m) if (k !== 'keys' && k !== 'base') o[k] = m[k];
    for (var i = 0; i < MOVE_INT.length; i++) { k = MOVE_INT[i]; if (o[k] != null && typeof o[k] !== 'object') o[k] = o[k] | 0; }
    o.t = m.type === 'stance' ? T_ATK : m.type === 'anim' ? T_ATK : m.type === 'victim' ? T_RE : T_ATK;
    if (o.hits) { o.s = o.hits[0][0]; var lw = o.hits[o.hits.length - 1]; o.a = lw[0] + lw[1] - o.s; }
    if (o.s === undefined && m.type !== 'victim') { o.s = 0; o.a = 0; o.r = o.len || 30; }
    if (o.pl === undefined) o.pl = 1;
    if (o.z === undefined) o.z = 0;
    if (o.reach === undefined) o.reach = 90;
    if (o.dmg && !o.punch && !o.kick) o.punch = 1;
    d(name, o);
    var id = M[name];
    if (o.len === 0 && m.len) MV[id].len = m.len | 0;
    // per-window overrides: hits: [[start, len, {launch, kd, force, dmg, z, ...}], ...] (e.g. only a super's last hit launches)
    if (o.hits) {
      var hw = [], any = false;
      for (var wi = 0; wi < o.hits.length; wi++) {
        var ov = o.hits[wi][2];
        if (ov && typeof ov === 'object') {
          var mw = {}, q; for (q in MV[id]) if (q !== '_hw') mw[q] = MV[id][q];
          for (q in ov) mw[q] = MOVE_INT.indexOf(q) >= 0 && typeof ov[q] !== 'object' ? ov[q] | 0 : ov[q];
          hw.push(mw); any = true;
        } else hw.push(null);
      }
      if (any) MV[id]._hw = hw;
    }
    if (MMA.pose && MMA.pose.def && m.keys) { var G0 = stanceBase || MMA.pose.GUARD; MMA.pose.def(name, m.base ? MMA.pose.ext(G0, m.base) : G0, m.keys); }
    return id;
  }
  function register(def) {
    if (!def || !def.id) throw new Error('def.id required');
    if (DEFS[def.id]) return DEFS[def.id];
    var idx = ROSTER.indexOf(def.id);
    if (idx < 0) { ROSTER.push(def.id); idx = ROSTER.length - 1; }
    def.index = idx;
    var mv = def.moves || {}, ids = {}, n;
    stanceBase = def.stance && MMA.pose ? MMA.pose.ext(MMA.pose.GUARD, def.stance) : null;
    if (stanceBase) def._stance = stanceBase;
    for (n in mv) ids[n] = defMove(def.id + '.' + n, mv[n]);
    stanceBase = null;
    function res(x) {
      if (x == null || x === '') return -1;
      if (ids[x] != null) return ids[x];
      if (M[x] != null) return M[x];
      throw new Error('unknown move ' + x);
    }
    for (n in mv) { var cm = MV[ids[n]]; if (cm.counter && cm.counter.riposte) cm.counter.rid = res(cm.counter.riposte); }
    def._ids = ids; def._res = res;
    var nm = {};
    for (n in DEF_NM) nm[n] = res(def.normals && n in def.normals ? def.normals[n] : DEF_NM[n]);
    def._nm = nm;
    def._combos = [];
    (def.combos || []).forEach(function (c) {
      var ins = String(c.input).split(',');
      for (var i = 1; i < c.moves.length; i++) { var q = parseIn(ins[i]); def._combos.push({ from: res(c.moves[i - 1]), btn: q.btn, dir: q.dir, to: res(c.moves[i]) }); }
    });
    def._combos.sort(function (a, b) { return (b.dir ? 1 : 0) - (a.dir ? 1 : 0); });   // direction-specific links win
    def._sp = (def.specials || []).map(function (sp) {
      var q = parseIn(sp.input);
      return { move: res(sp.move), seq: q.seq, btn: q.btn, meter: sp.meter | 0, win: q.seq.length > 2 ? 26 : 18 };
    }).sort(function (a, b) { return b.seq.length - a.seq.length; });
    def._sp.forEach(function (sp) { MV[sp.move].sp = 1; });
    if (def.super) { def._super = { move: res(def.super.move), meter: def.super.meter | 0 || 1000 }; MV[def._super.move].sp = 2; }
    if (def.finisher) { def.finisher.input = 'P+K'; def._fin = { move: res(def.finisher.move), victim: res(def.finisher.victim), seq: [], btn: 7 }; }   // every Eclipse is Punch + Kick together (SP also works)
    var st = def.stats || {}, ph = def.physics || {};
    var md = []; for (var i = 0; i < MODK.length; i++) md.push(100);
    [def.trait, def.passive].forEach(function (t) { if (t && t.mods) for (var k in t.mods) if (MD[k] != null) md[MD[k]] = (md[MD[k]] * (t.mods[k] | 0) / 100) | 0; });
    def._num = {
      pw: st.power | 0 || 100, sp: st.speed | 0 || 100, rc: st.reach | 0 || 100, sm: st.stamina | 0 || 100, gp: st.grapple | 0 || 100,
      ms: ph.mass | 0 || 85, ac: ph.accel | 0 || 6, wv: ph.walk | 0 || 41, bmx: ph.balance | 0 || 1000, sw: ph.stance | 0 || 24, md: md
    };
    def.hooks = def.hooks || {};
    DEFS[def.id] = def;
    return def;
  }
  function defOf(f) { return DEFS[ROSTER[f.ch]] || null; }
  S.defOf = defOf;

  /* ---------- state ---------- */
  function mkF(i, cid) {
    var ci = typeof cid === 'string' ? ROSTER.indexOf(cid) : cid | 0;
    if (!DEFS[ROSTER[ci]]) ci = CH.first();
    var C = DEFS[ROSTER[ci]], N = C ? C._num : { pw: 100, sp: 100, rc: 100, sm: 100, gp: 100, ms: 85, ac: 6, wv: 41, bmx: 1000, sw: 24, md: MODK.map(function () { return 100; }) };
    if (ci < 0) ci = 0;
    var f = {
      i: i, x: 0, vx: 0, face: 1, move: 0, mq: 0, pm: 0, pq: 0, bq: 64, vr: 0,
      hp: 1000, sta: 1000, leg: 0, kd: 0, hd: 0, hz: 0, hpow: 0,
      pin: 0, dir: 0, bb: 0, bd: 0, bt: 0, bk: 0, dnT: 255, slT: 255,
      fL: 0, fR: 0, stF: 0, stT: 0, stA: 0, ctl: 0, esc: 0, gU: 0, gH: 0, grT: 0, idle: 0,
      st: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], rs: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      ch: ci, pw: N.pw, sp: N.sp, rc: N.rc, sm: N.sm, gp: N.gp, ms: N.ms, ac: N.ac, wv: N.wv, bmx: N.bmx, bal: N.bmx, sw: N.sw,
      md: N.md.slice(), mt: 0, np: 5, hq: [0, 0, 0, 0, 0, 0, 0, 0], ht: [0, 0, 0, 0, 0, 0, 0, 0], hw: 0, cb: 0, cbT: 0, rgH: 1000, rgT: 0, cv: [0, 0, 0, 0],
      y: 0, vy: 0, jg: 0, dsh: 0, ah: 0
    };
    return f;
  }
  function place(s, f) {
    f.x = f.i ? START : -START; f.vx = 0; f.face = f.i ? -1 : 1;
    setMove(f, I_IDLE); f.bq = 64;
    f.fL = f.x + f.face * f.sw * FX; f.fR = f.x - f.face * (f.sw + 3) * FX; f.stF = 0; f.stT = 0;
    f.ctl = 0; f.esc = 0; f.gU = 0; f.gH = 0; f.grT = 0; f.bb = 0; f.bt = 0; f.bk = 0; f.hd = 0;
  }

  S.create = function (seed, opts) {
    opts = opts || {};
    var s = {
      v: 1, seed: seed | 0, rng: mixSeed(seed), frame: 0,
      rounds: opts.rounds || 3, roundTime: opts.roundTime || 60 * 60, round: 1,
      tm: 0, ph: PH.INTRO, phT: 0, hs: 0, ts: 4,
      winner: -1, method: 0, endRound: 0, endTime: 0,
      arena: opts.arena | 0, train: opts.train ? 1 : 0, ecl: 0, eclT: 0, ecp: 0, pj: [],
      names: [(opts.p1 && opts.p1.name) || 'Player 1', (opts.p2 && opts.p2.name) || 'Player 2'],
      cards: [], evn: 0, ev: [],
      p: [mkF(0, opts.p1 && opts.p1.char), mkF(1, opts.p2 && opts.p2.char)]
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
    'dnT', 'slT', 'fL', 'fR', 'stF', 'stT', 'stA', 'ctl', 'esc', 'gU', 'gH', 'grT', 'idle', 'ch', 'pw', 'sp', 'rc', 'sm', 'gp',
    'ms', 'ac', 'wv', 'bmx', 'sw', 'bal', 'mt', 'np', 'hw', 'cb', 'cbT', 'y', 'vy', 'jg', 'dsh', 'ah', 'rgH', 'rgT'];
  S.FK = FK;   // hashed fighter fields (physics QA reads this)
  var FA = ['md', 'hq', 'ht', 'cv'], PJK = ['o', 'm', 'x', 'y', 'vx', 'life', 'rt'];
  var SK = ['frame', 'rng', 'rounds', 'roundTime', 'round', 'tm', 'ph', 'phT', 'hs', 'ts', 'winner', 'method', 'endRound', 'endTime', 'arena', 'evn', 'train', 'ecl', 'eclT', 'ecp'];
  S.hash = function (s) {
    var h = 0x811c9dc5 | 0, i, j;
    function mix(v) { v = v | 0; h = Math.imul(h ^ (v & 0xffff), 16777619); h = Math.imul(h ^ (v >>> 16), 16777619); }
    for (i = 0; i < SK.length; i++) mix(s[SK[i]]);
    for (j = 0; j < 2; j++) {
      var f = s.p[j];
      for (i = 0; i < FK.length; i++) mix(f[FK[i]]);
      for (i = 0; i < NST; i++) { mix(f.st[i]); mix(f.rs[i]); }
      for (i = 0; i < FA.length; i++) { var arr = f[FA[i]]; for (var q = 0; q < arr.length; q++) mix(arr[q]); }
    }
    for (i = 0; i < s.pj.length; i++) for (j = 0; j < PJK.length; j++) mix(s.pj[i][PJK[j]]);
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
    if (!(f.mq === 0 && f.bq === 0 && f.pm !== undefined)) { f.pm = f.move; f.pq = f.mq; }   // two move changes in one frame: keep blending from the pose actually on screen
    f.bq = 0;
    f.move = id; f.mq = 0; f.vr = vr | 0; f.hd = 0; f.hw = 0; f.ah = 0;
  }
  S._setMove = setMove;
  function mfOf(f) { return f.mq >> 2; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function sgn(v) { return v > 0 ? 1 : v < 0 ? -1 : 0; }
  function absv(v) { return v < 0 ? -v : v; }
  function toward(v, t, mx) { return t - v > mx ? v + mx : v - t > mx ? v - mx : t; }
  function dist(f, o) { return (o.x - f.x) * f.face; }
  function standing(o) { var t = MV[o.move].t; return t === T_NEU || t === T_ATK || t === T_RE || t === T_DEF; }

  /* ---------- input / decisions ---------- */
  function think(s, f, o, inp, live) {
    var pr = inp & ~f.pin; f.pin = inp;
    var fw = f.face > 0 ? B_R : B_L, bk = f.face > 0 ? B_L : B_R;
    var dir = ((inp & fw) ? 1 : 0) | ((inp & bk) ? 2 : 0) | ((inp & B_U) ? 4 : 0) | ((inp & B_D) ? 8 : 0);
    f.dir = dir;
    // direction history (numpad notation relative to facing) for sequence specials / dashes
    var np = 5 + ((dir & 1) ? 1 : 0) - ((dir & 2) ? 1 : 0) + ((dir & 4) ? 3 : 0) - ((dir & 8) ? 3 : 0);
    if (np !== f.np) {
      f.np = np;
      if (np !== 5) {
        if ((np === 6 || np === 4) && f.hq[0] === np && s.frame - f.ht[0] <= 12) f.dsh = np === 6 ? 1 : 2;
        for (var hi = 7; hi > 0; hi--) { f.hq[hi] = f.hq[hi - 1]; f.ht[hi] = f.ht[hi - 1]; }
        f.hq[0] = np; f.ht[0] = s.frame;
      }
    }
    if (pr & B_D) f.dnT = 0; else if (f.dnT < 255) f.dnT++;
    if (f.slT < 255) f.slT++;
    var btn = (pr & B_G) ? 3 : (pr & B_K) ? 2 : (pr & B_P) ? 1 : (pr & B_B) ? 4 : 0;
    if (((pr & B_G) && (inp & B_K)) || ((pr & B_K) && (inp & B_G))) btn = 6;   // super: Grab + Kick together
    if (s.ecl === 1 && (((pr & B_P) && (inp & B_K)) || ((pr & B_K) && (inp & B_P)))) btn = 7;   // Eclipse: Punch + Kick together
    if (btn) { f.bb = btn; f.bd = dir; f.bt = 8; } else if (f.bt > 0) { f.bt--; if (!f.bt) f.bb = 0; }
    if (pr & bk) f.bk = 8; else if (f.bk > 0) f.bk--;
    if (!live) return;
    var mv = MV[f.move], mf = mfOf(f), id = f.move, dash = f.dsh; f.dsh = 0;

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
    var chain = 0, Dd = defOf(f);
    var cwin = mv.t === T_ATK && f.bb && mf >= mv.s + mv.a - 1 && mf < mv.len - 1;
    // a defined combo link beats a special cancel inside the link window (D+P then F+P must not read as D,F+P)
    if (cwin && Dd) { var cl = Dd._combos; for (var ci = 0; ci < cl.length; ci++) { var cc = cl[ci]; if (cc.from === id && cc.btn === f.bb && (!cc.dir || ((f.bd | dir) & cc.dir))) { chain = cc.to; break; } } }
    if (f.bb && !chain && (can || (cwin && f.hd)) && trySpecial(s, f, o)) return;
    if (cwin) {
      if (Dd) {
      } else if (id === M.JAB) chain = f.bb === 1 ? M.CROSS : f.bb === 2 ? M.LKICK : 0;
      else if (id === M.CROSS) chain = f.bb === 1 ? M.HOOK : f.bb === 2 ? M.LKICK : 0;
      if (chain > 0) { f.bb = 0; startAtk(s, f, chain); ev(s, 'chain', f.i, { mv: chain }); return; }
    }
    if (!can) return;
    if (dash && !f.bb && f.y === 0) { setMove(f, dash === 1 ? M.DASH : M.BDASH); spend(f, 30); ev(s, 'dash', f.i, { b: dash === 2 ? 1 : 0 }); return; }
    if (f.bb === 6) f.bb = 2;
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
    var D = defOf(f);
    if (D) {
      var k = b === 1 ? 'P' : b === 2 ? 'K' : b === 3 ? 'G' : '';
      if (!k) return b === 4 && (d & 2) ? M.SLIP : -1;
      var pre = (d & 8) ? 'D' : (d & 4) ? 'U' : (d & 1) ? 'F' : (d & 2) ? 'B' : '';
      var nm = D._nm, r = pre && nm[pre + k] != null ? nm[pre + k] : nm[k];
      return r == null ? -1 : r;
    }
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
  // does the recent direction history end with `seq` (diagonals in between are forgiven)?
  function seqMatch(s, f, seq, win) {
    if (!seq.length) return true;
    if (s.frame - f.ht[0] > 10) return false;
    var j = seq.length - 1;
    for (var i = 0; i < 8 && j >= 0; i++) {
      var tk = f.hq[i];
      if (!tk || s.frame - f.ht[i] > win) return false;
      if (tk === seq[j]) { j--; continue; }
      if (tk === 1 || tk === 3 || tk === 7 || tk === 9) continue;
      return false;
    }
    return j < 0;
  }
  S.seqMatch = seqMatch;
  function hasProj(s, i) { for (var k = 0; k < s.pj.length; k++) if (s.pj[k].o === i) return true; return false; }
  function trySpecial(s, f, o) {
    var D = defOf(f); if (!D || f.y > 0) return false;
    if (f.bb === 6) {
      if (D._super && (f.mt >= D._super.meter || s.train)) {
        f.bb = 0; if (!s.train) f.mt -= D._super.meter;
        startAtk(s, f, D._super.move); ev(s, 'super', f.i, { mv: D._super.move }); s.hs = 10; return true;
      }
      return false;
    }
    for (var i = 0; i < D._sp.length; i++) {
      var sp = D._sp[i];
      if (sp.btn !== f.bb || f.mt < sp.meter && !s.train) continue;
      if (MV[sp.move].proj && hasProj(s, f.i)) continue;
      if (!seqMatch(s, f, sp.seq, sp.win)) continue;
      f.bb = 0; if (!s.train) f.mt -= sp.meter;
      startAtk(s, f, sp.move); ev(s, 'special', f.i, { mv: sp.move, n: i });
      return true;
    }
    return false;
  }
  function spend(f, c) { f.sta = f.sta - c < 0 ? 0 : f.sta - c; f.idle = 0; }
  function startAtk(s, f, id) {
    var mv = MV[id];
    setMove(f, id);
    spend(f, ((((mv.cost || 0) * 100 / (f.sm || 100)) | 0) * f.md[7] / 100) | 0);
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
    var v = back ? (f.wv * 16 * 86 / 100) | 0 : f.wv * 16;   // physics.walk is in 1/16 px per frame
    v = v - ((v * f.leg) / 2800 | 0);                   // accumulated leg kicks slow you down
    if (f.sta < 200) v = (v * 85 / 100) | 0;
    v = (v * (f.sp || 100) / 100 * f.md[5] / 100) | 0;
    return v;
  }

  /* ---------- physics: gravity, landing, teleports, projectiles ---------- */
  var GRAV = 115;                                   // 0.45 px/frame^2 (about 15 m/s^2 at fighter scale: slightly floaty, game-feel)
  function airborne(f) { return f.y > 6 * FX; }
  function inWin(w, mf) { return !!w && mf >= w[0] && mf < w[1]; }
  function physY(s, f, o, sc) {
    if (f.y <= 0 && f.vy <= 0) { f.y = 0; f.vy = 0; return; }
    f.y += sc === 4 ? f.vy : (f.vy * sc / 4) | 0;
    f.vy -= ((GRAV * sc / 4) | 0);   // same g for every body; mass shows in launch height (impulse / mass), not in g
    if (f.y <= 0) {
      var vy = f.vy; f.y = 0; f.vy = 0;
      if (f.move === M.AIRHIT) {
        if (!(f.vr & 4) && vy < -7 * FX) { f.vr |= 4; f.vy = (-vy / 3) | 0; f.y = 1; ev(s, 'bounce', f.i); return; }
        f.jg = 0; setMove(f, M.KD, 0); f.mq = 8 * 4; ev(s, 'land', f.i, { hard: 1 });
      } else ev(s, 'land', f.i, { hard: 0 });
    }
  }
  function teleport(s, f, o, d) {
    if (s.ecl !== 2 && d * FX < MINSEP + 2 * FX) d = (MINSEP >> 8) + 2;   // reappear clear of their pushbox (no shove); finisher clips may overlap
    var side = o.x >= f.x ? 1 : -1, nx = o.x + side * d * FX;
    if (nx > WALL || nx < -WALL) nx = o.x - side * d * FX;   // no room behind: reappear in front
    f.x = nx; f.face = o.x > f.x ? 1 : -1; f.vx = 0;
    f.fL = f.x + f.face * f.sw * FX; f.fR = f.x - f.face * (f.sw + 3) * FX; f.stF = 0; f.stT = 0;
    ev(s, 'teleport', f.i);
  }
  function spawnProj(s, f, mv) {
    var P = mv.proj; if (hasProj(s, f.i) || s.pj.length >= 4) return;
    s.pj.push({ o: f.i, m: f.move, x: f.x + f.face * (P.x | 0) * FX, y: P.y | 0, vx: f.face * (P.vx | 0) * 16, life: P.life | 0 || 90, rt: 0 });
    ev(s, 'proj', f.i, { mv: f.move });
  }
  function projStep(s) {
    var L = s.pj, i, j, a, b;
    for (i = 0; i < L.length; i++) {
      var q = L[i], Q = MV[q.m].proj;
      if (Q.ret && !q.rt && q.life <= ((Q.life | 0 || 90) >> 1)) { q.rt = 1; q.vx = -q.vx; ev(s, 'projret', q.o); }   // tethered / boomerang: turns back at half life
      q.x += q.vx; q.life--;
      if (q.rt && q.life < 1) q.life = 1;   // a returning projectile lives until it is caught or leaves the arena
      if (q.rt && absv(q.x - s.p[q.o].x) < 24 * FX) { q.life = 0; ev(s, 'catch', q.o); }
      if (q.x > WALL + 40 * FX || q.x < -WALL - 40 * FX) q.life = 0;
    }
    for (i = 0; i < L.length; i++) for (j = i + 1; j < L.length; j++) {
      a = L[i]; b = L[j];
      if (a.o !== b.o && a.life > 0 && b.life > 0 && absv(a.x - b.x) <= ((MV[a.m].proj.w | 0) + (MV[b.m].proj.w | 0)) * FX) { a.life = 0; b.life = 0; ev(s, 'clash', -1, { x: (a.x + b.x) >> 1, y: (a.y + b.y) >> 1 }); }
    }
    for (i = 0; i < L.length && s.ph === PH.FIGHT; i++) {
      var p = L[i]; if (p.life <= 0) continue;
      var P = MV[p.m].proj, own = s.p[p.o], o = s.p[1 - p.o], om = MV[o.move], omf = mfOf(o);
      if (absv(o.x - p.x) > ((P.w | 0) + 16) * FX) continue;
      if (om.t === T_DN || om.t === T_GR || om.t === T_TR || om.t === T_CL || om.t === T_WIN || inWin(om.inv, omf)) continue;
      if (P.low && airborne(o)) continue;
      if (!P.low && p.y >= 50 && o.move === M.DUCK && omf >= 3) continue;
      if (airborne(o) && o.y > (p.y + 40) * FX) continue;
      p.life = 0;
      if (om.counter && inWin(om.counter.w, omf)) { ev(s, 'parry', o.i, { proj: 1, pmv: p.m, pk: P.kind }); continue; }
      var lo = o.move === M.BLOCKLO || o.move === M.BSTUNLO, hi = o.move === M.BLOCK || o.move === M.BSTUN;
      var blk = P.low ? lo : (hi || lo && (P.z | 0) >= 1);
      var sf = own.face; own.face = p.vx >= 0 ? 1 : -1;
      apply(s, own, o, blk ? 2 : 1, P, p.m);
      own.face = sf;
    }
    for (i = L.length - 1; i >= 0; i--) if (L[i].life <= 0) L.splice(i, 1);
  }
  // character hooks: deterministic integer callbacks on a throwaway ctx
  function hook(f, o, s, name, ctx) {
    var D = defOf(f), h = D && D.hooks && D.hooks[name];
    if (!h) return null;
    ctx.frame = s.frame; ctx.hp = f.hp; ctx.sta = f.sta; ctx.mt = f.mt; ctx.bal = f.bal; ctx.ohp = o.hp; ctx.osta = o.sta;
    ctx.combo = f.cb; ctx.air = airborne(f) ? 1 : 0; ctx.idle = f.idle; ctx.v = f.cv.slice();
    // spatial context (px): distance to the wall behind / in front, to the opponent, and own height off the floor
    ctx.wallBack = ((WALL - (-f.face) * f.x) / FX) | 0; ctx.wallFront = ((WALL - f.face * f.x) / FX) | 0;
    ctx.dist = (absv(o.x - f.x) / FX) | 0; ctx.y = (f.y / FX) | 0; ctx.move = MV[f.move].n; ctx.mf = mfOf(f);
    try { h(ctx); } catch (e) { return null; }
    for (var i = 0; i < 4; i++) f.cv[i] = (ctx.v && ctx.v[i]) | 0;
    return ctx;
  }

  function adv(s, f, o) {
    var id = f.move, mv = MV[id];
    var hold = (id === M.DUCK && mfOf(f) >= 7 && (f.pin & B_D));
    if (!hold) f.mq += 4;
    if (f.bq < 64) f.bq += 4;
    var mf = mfOf(f);
    var set = false, v0 = f.vx, x0 = f.x;
    if (id === I_WALK) {
      // momentum: accelerate toward the walk speed, brake a bit harder than you accelerate
      var tgt = (f.dir & 1) ? walkSpeed(f, 0) : (f.dir & 2) ? -walkSpeed(f, 1) : 0;
      var cur = f.vx * f.face, acc = f.ac * 16;
      cur = cur < tgt ? (cur + acc > tgt ? tgt : cur + acc) : (cur - acc * 2 < tgt ? tgt : cur - acc * 2);
      f.vx = f.face * cur; set = true;
    } else if (id === M.DASH || id === M.BDASH) {
      // dash: push off and ramp up (<= 1.9 px/f per frame), cruise, then brake; no instant velocity jumps
      var dv0 = id === M.DASH ? ((f.wv * 16 * 11 / 4) | 0) : -((f.wv * 16 * 5 / 2) | 0), dt0 = mf >= 2 && mf < (id === M.DASH ? 7 : 8) ? dv0 : 0, cv0 = f.vx * f.face, st0 = (FX * 15 / 8) | 0;
      cv0 = cv0 < dt0 ? Math.min(dt0, cv0 + st0) : Math.max(dt0, cv0 - st0);
      f.vx = f.face * cv0; set = true;
    } else if (mv.t === T_ATK) {
      if (mv.step && mf <= mv.s && dist(f, o) > MINSEP + 6 * FX) { f.vx = f.face * ((mv.step * FX / (mv.s || 1)) | 0); set = true; }
      if (mv.shot && mf >= 6 && mf < mv.s + mv.a) { f.vx = f.face * (mf < mv.s ? 3 : 6) * FX; set = true; }
      if (mv.motion) for (var mi = 0; mi < mv.motion.length; mi++) { var sg = mv.motion[mi]; if (mf >= sg[0] && mf < sg[1]) { f.vx = f.face * (sg[2] | 0) * 16; set = true; } }
      if (mv.jump && mf === mv.jump[0]) { f.vy = (mv.jump[1] | 0) * 16; f.y += FX; if (mv.jump[2]) f.vx = f.face * (mv.jump[2] | 0) * 16; set = true; }
      if (mv.tele && mf === mv.tele) teleport(s, f, o, mv.td || 64);
      if (mv.proj && mf === (mv.proj.at | 0)) spawnProj(s, f, mv);
    }
    if (f.y > 0 && !set) set = true;   // airborne: ballistic, horizontal velocity is conserved until landing
    if (id === M.AIRHIT) { set = true; } else if (id === M.STAG && mf < 22) {
      // stagger: momentum from the hit (force / mass) bleeds off with friction; the stumbling steps keep at least a shuffle going
      var sv = (f.vx * 7 / 8) | 0, mn = mf < 10 ? FX : FX >> 1;
      if (sv * f.face <= 0 && -sv * f.face < mn) sv = -f.face * mn;   // (a wall rebound moving them forward is left to bleed off)
      f.vx = sv; set = true;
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
    // feet on the floor can't change body speed by more than ~2 px/f in one frame (self-propelled moves ramp; hit impulses are exempt)
    if (f.y === 0 && f.x === x0 && mv.t !== T_RE && id !== M.KD && id !== M.STAG && id !== M.AIRHIT) f.vx = toward(v0, f.vx, 2 * FX - 64);

    physY(s, f, o, 4);
    if (f.cbT > 0) f.cbT--; else f.cb = 0;
    // stamina + balance
    if (mv.t === T_NEU || mv.t === T_DEF && id !== M.BLOCK) {
      f.idle++;
      if (f.idle > 20) f.sta += ((id === I_WALK ? 3 : 5) * f.md[8] / 100) | 0;
      f.bal += f.idle > 30 ? 6 : f.idle > 10 ? 2 : 0;   // balance only comes back when they get a breather
    } else if (mv.t === T_GR || mv.t === T_CL) { if (id !== M.GSCRAM && id !== M.GSHRIMP) f.sta += 1; }
    else if (id === M.BLOCK) f.sta += 1;
    if (f.sta > 1000) f.sta = 1000;
    if (f.bal > f.bmx) f.bal = f.bmx;
    if (s.ph === PH.FIGHT) {
      var hc = hook(f, o, s, 'onFrame', {});
      if (hc) {
        f.sta = clamp(f.sta + clamp(hc.staGain | 0, -50, 50), 0, 1000);
        f.mt = clamp(f.mt + clamp(hc.mtGain | 0, 0, 20), 0, 1000);
        f.bal = clamp(f.bal + clamp(hc.balGain | 0, -50, 50), 0, f.bmx);
        if (f.hp > 0) f.hp = clamp(f.hp + clamp(hc.hpGain | 0, 0, 5), 1, 1000);
      }
    }

    if (mv.t === T_GR || mv.t === T_CL) {
      f.grT++;
      if (f.ctl) f.st[CTRL]++;
    }
    if (mv.len && mf >= mv.len) endMove(s, f, o);
  }

  function endMove(s, f, o) {
    var id = f.move, mv = MV[id], over = s.ph === PH.KO || s.ph === PH.END;
    if (s.ecl === 2 && f.i === s.winner && id === f.move && mv.n.indexOf('.') > 0 && over) { setMove(f, M.WIN); return; }
    if (s.ecl === 2 && f.i !== s.winner && over) { setMove(f, M.KO, 1); f.mq = 60 * 4; return; }
    if (mv.t === T_ATK) {
      if (!f.hd && (mv.dmg || mv.grab)) { ev(s, 'whiff', f.i); if (mv.hv >= 2 && f.y === 0) f.vx = f.face * 2 * FX; }   // over-rotate on a big whiff
      if (f.y > 0) { f.mq -= 4; return; }      // still in the air: hold the last frame until landing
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
        var ok = f.sta >= 150 && rnd(s, 100) < 55 + ((f.sta - o.sta) / 20 | 0) + ((1000 - o.sta) / 40 | 0) + ((f.gp - o.gp) | 0);
        if (ok) takedown(s, f, o, 1);
        else breakClinch(s, f, o);
        return;
      default:
        setMove(f, (f.pin & B_B) && mv.t !== T_DN && !over ? M.BLOCK : I_IDLE);
    }
  }

  /* ---------- hits ---------- */
  // returns 0 or an outcome code: 1 hit, 2 block, 3 evade, 4 clinch, 5 sprawl, 6 takedown
  function hitWin(mv, mf) {
    if (mv.hits) { for (var i = 0; i < mv.hits.length; i++) if (mf >= mv.hits[i][0] && mf < mv.hits[i][0] + mv.hits[i][1]) return i; return -1; }
    return mv.s && mf >= mv.s && mf < mv.s + mv.a ? 0 : -1;
  }
  function check(s, f, o) {
    var mv = MV[f.move], mf = mfOf(f);
    if (!mv.s && !mv.hits) return 0;
    var w = hitWin(mv, mf);
    if (w < 0 || f.hw > w || (!mv.hits && f.hd)) return 0;
    if (mv._hw && mv._hw[w]) mv = mv._hw[w];
    if (mf === (mv.hits ? mv.hits[w][0] : mv.s) && (mv.dmg || mv.shot || mv.throw)) ev(s, 'swing', f.i, { mv: f.move, w: w });
    if (!mv.dmg && !mv.grab && !mv.shot && !mv.throw && mv.t === T_ATK) return 0;
    var om = MV[o.move], omf = mfOf(o), dx = dist(f, o);
    if (f.move === M.GNP) return (o.move === M.GBOT || o.move === M.GCOVER || o.move === M.GHIT || o.move === M.GSCRAM || o.move === M.GSHRIMP) ? (o.move === M.GCOVER ? 2 : 1) : 0;
    if (mv.t === T_CL) return om.t === T_CL || o.move === M.CTRIP ? 1 : 0;
    if (dx <= 0 || dx > ((mv.reach * (f.rc || 100) / 100 * f.md[6] / 100) | 0) * FX) return 0;
    if (om.t === T_DN || om.t === T_GR || om.t === T_TR || om.t === T_CL || om.t === T_WIN) return 0;
    if (inWin(om.inv, omf)) return 0;
    if (airborne(o) && o.move !== M.AIRHIT && (mv.z === 2 || mv.grab || mv.shot || mv.throw)) return 0;
    if (airborne(f) !== airborne(o) && absv(f.y - o.y) > 90 * FX) return 0;
    if (om.counter && inWin(om.counter.w, omf) && !mv.throw && !mv.grab && !mv.shot) return 8;
    if (mv.throw) return o.move === M.AIRHIT ? 0 : 9;
    if (mv.grab) return o.move === M.SLIP && omf < 14 ? 0 : 4;
    if (mv.shot) {
      if (o.move === M.SPRAWL) return 0;
      var canSprawl = (o.pin & B_D) && o.dnT <= 26 && (om.t === T_NEU || om.t === T_DEF || (om.t === T_ATK && omf >= om.s + om.a));
      if (canSprawl && f.gp > o.gp && rnd(s, 100) < (f.gp - o.gp) * 2) return 6;   // better wrestler drives through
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

  S.DMG_PCT = 115;
  function dmgFor(s, f, o, mv, z, ctr, base) {
    var dmg = (base * (230 + (f.sta * 15 / 100 | 0)) / 1000 * S.DMG_PCT / 100) | 0;   // S.DMG_PCT: global pace (fast arcade rounds)
    dmg = (dmg * (f.pw || 100) / 100 * f.md[0] / 100 * o.md[1] / 100 * o.md[2 + (z > 0 ? z : 0)] / 100) | 0;
    if (ctr) dmg = dmg * 3 / 2 | 0;
    var hc = hook(f, o, s, 'onHit', { dmg: dmg, zone: z, weapon: mv.wpn | 0, ctr: ctr ? 1 : 0 });
    if (hc) dmg = clamp(hc.dmg | 0, 0, dmg * 2 + 10);
    var hd = hook(o, f, s, 'onHurt', { dmg: dmg, zone: z, weapon: mv.wpn | 0, ctr: ctr ? 1 : 0, evade: 0 });
    if (hd) { if (hd.evade) return -1; dmg = clamp(hd.dmg | 0, 0, dmg * 2 + 10); }
    return dmg;
  }
  function gainMeter(f, v) { f.mt = clamp(f.mt + ((v * f.md[9] / 100) | 0), 0, 1000); }
  function apply(s, f, o, r, pm, pmv) {   // pm: projectile def, pmv: the move id that threw it
    var mv = pm || MV[f.move], om = MV[o.move], omf = mfOf(o), mvId = pm ? pm.id : f.move;
    if (!pm) { f.hd = 1; f.hw = hitWin(mv, mfOf(f)) + 1; if (mv._hw && mv._hw[f.hw - 1]) mv = mv._hw[f.hw - 1]; }
    if (r === 3) { ev(s, 'evade', o.i, { by: f.i, z: mv.z }); return; }
    if (r === 8) {   // counter stance: parry + riposte
      var cr = om.counter;
      setMove(f, M.STAG); f.vx = -f.face * 3 * FX; o.face = -f.face;
      if (cr.rid >= 0) startAtk(s, o, cr.rid);
      s.hs = 8; ev(s, 'parry', o.i, { by: f.i, mv: mvId }); return;
    }
    if (r === 9) {   // command throw
      var tdm = dmgFor(s, f, o, mv, 1, false, mv.dmg | 0);
      if (tdm < 0) { ev(s, 'evade', o.i, { by: f.i }); return; }
      o.hp -= tdm; f.st[LND]++; f.st[DMG] += tdm; gainMeter(f, tdm * 3); gainMeter(o, tdm * 2);
      var te = ev(s, 'throw', f.i, { mv: mvId, dmg: tdm });
      if (o.hp <= 0) { if (s.train) o.hp = 1; else { o.hp = 0; te.ko = 1; ko(s, f, o, MK); return; } }
      if (mv.throw === 1) takedown(s, f, o, 0);
      else if (mv.throw === 3) {   // over the back (suplex): lands behind the thrower, flat on the floor
        o.x = clamp(f.x - f.face * (MINSEP + 12 * FX), -WALL, WALL); o.y = 0; o.vy = 0;
        knockdown(s, f, o, 1); o.vx = -f.face * FX; o.face = f.face; ev(s, 'slam', f.i, { back: 1 });
      } else { o.y = FX; o.vy = 7 * FX; o.vx = f.face * 3 * FX; setMove(o, M.AIRHIT); }
      s.hs = 8; return;
    }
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
      if (mv.chip) { o.hp -= ((mv.chip * f.md[10] / 100) | 0); if (o.hp < 1) o.hp = 1; }
      gainMeter(f, 20); gainMeter(o, 15);
      o.bal -= ((((mv.bal || mv.dmg) | 0) * o.md[12] / 100) | 0) >> 1;
      if (o.bal <= 0 && f.move !== M.GNP) {
        o.bal = o.bmx >> 1; setMove(o, M.STAG); o.vx = f.face * 3 * FX; s.hs = 8;
        ev(s, 'guardbreak', f.i, { mv: mvId }); return;
      }
      if (f.move === M.GNP) { o.hp -= (mv.dmg / 6) | 0; if (o.hp < 1) o.hp = 1; o.gU = 0; o.gH = 0; }
      else {
        setMove(o, (o.move === M.BLOCKLO || o.move === M.BSTUNLO) ? M.BSTUNLO : M.BSTUN);
        var bf = ((mv.force || (mv.kb || 2) * 16) * 100 / o.ms) | 0;
        o.vx = f.face * ((bf * 16 * 6 / 10) | 0); if (!pm) f.vx = -f.face * FX;
        if (mv.z === 2) f.leg = clamp(f.leg + 70, 0, 1000);     // checked leg kick hurts the kicker
      }
      s.hs = 2;
      var be = ev(s, 'block', f.i, { z: mv.z, dmg: mv.dmg, mv: mvId, wpn: mv.wpn | 0, proj: pm ? 1 : 0 });
      if (pm) { be.pmv = pmv; be.pk = pm.kind; }   // projectile blocks carry the thrower's move + projectile kind (audio)
      return;
    }
    // clean hit
    var ctr = (om.t === T_ATK && om.s && (omf < om.s || omf >= om.s + om.a)) || o.move === M.SHOOT || (mv.aa && airborne(o));
    var z = mv.z | 0, dmg = mv.dmg | 0;
    if (!pm && f.move === M.KNEE && (o.move === M.SHOOT || o.move === M.DUCK || o.move === M.HITB)) { z = 0; dmg = dmg * 3 / 2 | 0; ctr = true; }
    dmg = dmgFor(s, f, o, mv, z, ctr, dmg);
    if (dmg < 0) { ev(s, 'evade', o.i, { by: f.i, z: z }); return; }
    o.hp -= dmg;
    gainMeter(f, mv.mg ? mv.mg : dmg * 3); gainMeter(o, dmg * 2);
    f.cb = f.cbT > 0 ? f.cb + 1 : 1; f.cbT = 60; o.cb = 0; o.cbT = 0;
    f.st[LND]++; f.st[DMG] += dmg; if (dmg >= 60 || ctr) f.st[SIG]++;
    if (mv.sd) spend(o, mv.sd);
    if (mv.leg) o.leg = clamp(o.leg + mv.leg, 0, 1000);
    o.hz = z; o.hpow = clamp(mv.hv + (ctr ? 1 : 0), 0, 3); o.idle = 0;
    var heavy = mv.hv + (ctr ? 1 : 0);
    s.hs = heavy >= 2 ? 6 : heavy === 1 ? 5 : 3;
    var force = mv.force || (mv.kb || 2) * 16;                    // 1/16 px/frame imparted to a 100 kg body
    if (mv.body && !pm) force = (force * (f.ms + 100) / 185) | 0;
    var dv = (force * 100 / o.ms) | 0;
    var e = ev(s, 'hit', f.i, { z: z, dmg: dmg, hv: heavy, ctr: ctr ? 1 : 0, mv: mvId, wpn: mv.wpn | 0 || (f.move === M.GNP && defOf(f) && defOf(f).weapon ? 1 : 0), proj: pm ? 1 : 0, dv: dv, sp: mv.sp ? 1 : 0 });
    if (pm) { e.pmv = pmv; e.pk = pm.kind; }
    if (o.hp <= 0) { if (s.train) o.hp = 1; else { o.hp = 0; e.ko = 1; ko(s, f, o, MK); return; } }
    if (o.kd >= 3 && o.hp <= S.TKO_HP && s.ph === PH.FIGHT && !s.train && s.winner < 0) { e.ko = 1; ko(s, f, o, MTKO); return; }   // hurt after 3 knockdowns: stoppage
    if (om.t === T_CL) { setMove(o, M.CHIT, z); return; }
    if (!pm && f.move === M.GNP) { setMove(o, M.GHIT); o.gH++; return; }
    // armour: the defender's move absorbs up to N hits inside its armor window [from, to, hits] (damage still lands, no reaction)
    if (om.armor && inWin(om.armor, omf) && o.ah < (om.armor[2] | 0 || 1) && !mv.launch && !mv.kd) {
      o.ah++; o.bal -= ((dmg + dv) * o.md[12] / 100) | 0; s.hs = 6; ev(s, 'armor', o.i, { by: f.i, n: o.ah }); return;
    }
    o.vx = f.face * dv * 16;
    o.bal -= (((mv.bal || (dmg * 2 + dv)) | 0) * o.md[12] / 100) | 0;
    if (mv.launch || o.move === M.AIRHIT || airborne(o)) {         // launch / juggle
      o.jg++;
      var lv = ((mv.launch ? mv.launch * 16 : 5 * FX) * 100 / o.ms * 85 / 100) | 0;
      lv = (lv * (o.jg > 4 ? 0 : 5 - o.jg) / 4) | 0;
      setMove(o, M.AIRHIT, z); o.vy = lv > 2 * FX ? lv : 2 * FX; if (o.y < FX) o.y = FX;
      return;
    }
    if (mv.pull) {   // dragged in: an impulse toward the attacker sized so friction stops them about `pull` px in front (no teleport)
      var pd = ((o.x - f.x) * f.face) - (MINSEP + (mv.pull | 0) * FX);
      setMove(o, M.HITHH); o.vx = pd > 0 ? -f.face * ((pd * 3 / 13) | 0) : 0; ev(s, 'pull', f.i); return;
    }
    if (mv.kd) { knockdown(s, f, o, z === 0 ? 0 : 1, z === 2); return; }
    if (o.bal <= 0) { o.bal = o.bmx >> 1; ev(s, 'offbalance', o.i); knockdown(s, f, o, z === 1 ? 1 : 0); return; }
    var kdc = -1;
    if (z === 0 && heavy >= 1 && o.hp < 520) kdc = mv.hv * 4 + (ctr ? 7 : 0) + ((520 - o.hp) / 30 | 0) + (o.sta < 200 ? 5 : 0);
    else if (z === 1 && heavy >= 1 && o.sta < 120) kdc = 18;
    else if (z === 2 && o.leg >= 900) kdc = 15;
    if (kdc > 0) kdc = (kdc * o.md[13] / 100) | 0;
    if (kdc > 0 && rnd(s, 100) < kdc) { knockdown(s, f, o, z === 0 ? 0 : z === 1 ? 1 : 2, z === 2); return; }
    // reaction scales with impulse vs mass: flinch / snap back / stagger steps
    var lvl = dv < 40 ? 0 : dv < 80 ? 1 : 2;
    if (heavy > lvl && ctr) lvl = heavy > 2 ? 2 : heavy;
    if (z === 0) setMove(o, lvl >= 2 || dmg >= 125 ? M.STAG : lvl === 1 || heavy >= 1 ? M.HITHH : M.HITH, mv.up ? 1 : f.move === M.HOOK || f.move === M.HKICK ? 2 : 0);
    else if (z === 1) setMove(o, lvl >= 2 ? M.STAG : M.HITB);
    else setMove(o, M.HITL);
  }

  // trip = swept / chopped off the feet: a knockdown, but it does not count toward the 3-knockdown TKO
  function knockdown(s, f, o, vr, trip) {
    setMove(o, M.KD, vr);
    if (!trip) o.kd++;
    f.st[KDS]++; o.vx = f.face * 3 * FX;
    s.hs = 9;
    ev(s, 'kd', f.i, { n: o.kd });
    if (!trip) { o.hp -= 30; if (o.hp < 1) o.hp = 1; }   // the fall itself hurts
    tkoCheck(s, f, o);
  }
  // referee stoppage is tied to health: 3 knockdowns only stop the fight once the fighter is hurt (<= S.TKO_HP)
  S.TKO_HP = 400;
  function tkoCheck(s, f, o) {
    if (s.ph === PH.FIGHT && !s.train && s.winner < 0 && o.kd >= 3 && o.hp <= S.TKO_HP) ko(s, f, o, MTKO);
  }

  function ko(s, f, o, method) {
    var om = MV[o.move];
    var fd = defOf(f);
    if ((method === MK || method === MTKO) && fd && fd._fin && (!s.train || s.ecp) && !airborne(o) && (om.t === T_NEU || om.t === T_ATK || om.t === T_RE || om.t === T_DEF)) {
      setMove(o, M.DAZED); o.vx = f.face * 2 * FX; s.ecl = 1; s.eclT = 0;     // Eclipse window: the loser is out on their feet
    } else if (method === MK) { setMove(o, M.KO, (om.t === T_GR || o.move === M.TDD) ? 1 : 0); o.vx = f.face * 3 * FX; }
    s.ph = PH.KO; s.phT = 0; s.ts = 1; s.hs = method === MK ? 10 : 6;
    if (method === MTKO && !s.train) o.hp = 0;   // the stoppage empties the bar
    s.winner = f.i; s.method = method; s.endRound = s.round; s.endTime = s.roundTime - s.tm;
    ev(s, 'ko', f.i, { method: method });
  }

  /* ---------- positions ---------- */
  function positions(s, scale) {
    var a = s.p[0], b = s.p[1], i, f, side0 = b.x >= a.x ? 1 : -1;
    for (i = 0; i < 2; i++) { f = s.p[i]; f.x += scale === 4 ? f.vx : (f.vx * scale / 4) | 0; }
    var ma = MV[a.move], mb = MV[b.move];
    var top = a.ctl ? a : b, bot = top === a ? b : a;
    if (ma.t === T_CL && mb.t === T_CL || (a.move === M.CTRIP || b.move === M.CTRIP)) {
      var mid = (a.x + b.x) >> 1, ctl = a.ctl ? a : b, oth = ctl === a ? b : a;
      ctl.x = toward(ctl.x, mid - ctl.face * 27 * FX, 3 * FX); oth.x = toward(oth.x, mid + ctl.face * 27 * FX, 3 * FX);   // bodies are pulled together, not snapped
    } else if ((top.move === M.TDA || MV[top.move].t === T_GR) && (bot.move === M.TDD || MV[bot.move].t === T_GR) && top.ctl) {
      var tx = top.x + top.face * (top.move === M.TDA ? 40 : 46) * FX;
      bot.x = toward(bot.x, bot.x + ((tx - bot.x) / 3 | 0), 3 * FX);
    } else {
      var dx = b.x - a.x, ad = absv(dx);
      var solid = (MV[a.move].t !== T_DN || MV[b.move].t !== T_DN) && absv(a.y - b.y) < 50 * FX && s.ecl !== 2;   // finisher clips may pass through
      if (ad < MINSEP && solid) {   // pushboxes: the heavier body shoves the lighter one
        var sg = dx === 0 ? (a.face > 0 ? 1 : -1) : sgn(dx), ov = MINSEP - ad;
        if (sg !== side0 && a.y === 0 && b.y === 0 && s.ecl !== 2) { sg = side0; ov = MINSEP + (sgn(dx) === side0 ? -ad : ad); }   // grounded bodies can't tunnel through each other in one frame
        if ((!(standing(a) && standing(b)) || absv(a.y - b.y) > 20 * FX) && ov > 5 * FX) ov = 5 * FX;   // getting up / grounded bodies ease apart instead of popping
        var push = (ov * b.ms / (a.ms + b.ms)) | 0;
        a.x -= sg * push; b.x += sg * (ov - push);
      }
    }
    for (i = 0; i < 2; i++) {
      f = s.p[i];
      // any body driven by a hit (reaction / knockdown / airborne) rebounds off the wall at impact speed > 1.5 px/f, restitution 0.5
      var wb = (MV[f.move].t === T_RE || f.move === M.KD) && absv(f.vx) > (FX * 3 >> 1);
      if (f.x < -WALL) { f.x = -WALL; if (f.vx < 0) { if (wb) { f.vx = (-f.vx / 2) | 0; ev(s, 'wallbounce', f.i); } else f.vx = 0; } }
      if (f.x > WALL) { f.x = WALL; if (f.vx > 0) { if (wb) { f.vx = (-f.vx / 2) | 0; ev(s, 'wallbounce', f.i); } else f.vx = 0; } }
    }
    // a fighter pinned on the cage pushes the other away
    var dx2 = b.x - a.x;
    if (absv(dx2) < MINSEP && absv(a.y - b.y) < 50 * FX && MV[a.move].t !== T_CL && MV[a.move].t !== T_GR && MV[a.move].t !== T_TR && MV[b.move].t !== T_GR && MV[b.move].t !== T_TR) {
      var sg2 = dx2 === 0 ? 1 : sgn(dx2);
      var need = MINSEP - absv(dx2), lim = standing(a) && standing(b) && absv(a.y - b.y) <= 20 * FX ? need : Math.min(need, 5 * FX);   // airborne / reeling bodies ease out, no snap
      if (absv(a.x) === WALL) b.x += sg2 * lim; else if (absv(b.x) === WALL) a.x -= sg2 * lim;
      else { var pa = (lim * b.ms / (a.ms + b.ms)) | 0; a.x -= sg2 * pa; b.x += sg2 * (lim - pa); }   // split by mass
    }
    for (i = 0; i < 2; i++) { f = s.p[i]; if (f.x > WALL) f.x = WALL; else if (f.x < -WALL) f.x = -WALL; }   // nothing ends up outside the cage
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
    var dL = f.x + f.face * f.sw * FX, dR = f.x - f.face * (f.sw + 3) * FX;
    if (!mv.pl) { f.fL = dL; f.fR = dR; f.stF = 0; f.stT = 0; return; }
    if (f.stF) {
      f.stT++;
      if (f.stT >= STEP) {
        var ld = (f.vx * 8) | 0, lm = f.sw * FX >> 1;   // stride lead capped at half the stance so fast walkers don't cross their feet
        var tgt = (f.stF === 1 ? dL : dR) + (ld > lm ? lm : ld < -lm ? -lm : ld);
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
    var thr = (f.move === I_WALK ? 7 : mv.pl === 1 ? 9 : 26) * FX;
    if (eL > thr || eR > thr) {
      var crossed = (f.fL - f.fR) * f.face < 4 * FX;   // lead foot behind the rear foot: always fix
      if (!crossed && mv.pl === 2 && eL < 34 * FX && eR < 34 * FX) return;
      var moving = f.vx * f.face;   // + forward
      // walking: step the foot that trails furthest behind its rest spot (alternates naturally)
      var bL = (dL - f.fL) * f.face * sgn(moving), bR = (dR - f.fR) * f.face * sgn(moving);
      var pickL = !crossed && (moving > 64 || moving < -64) ? bL > bR : eL >= eR;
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
      f.sta = 1000;   // no health regen between rounds (user request) f.leg = f.leg >> 1; f.kd = 0;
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
      if (s.ph === PH.KO && s.ecl) eclipse(s);
      if (s.ph === PH.KO) s.ts = s.ecl === 1 ? (s.eclT < 30 ? 1 : 4) : s.ecl === 2 ? (eclSlow(s) ? 2 : 4) : s.ecl >= 5 ? 4 : s.phT < 80 ? 1 : s.phT < 120 ? 2 : 4;
      else s.ts = 4;
      for (k = 0; k < 2; k++) slowAdv(s, s.p[k], s.p[1 - k]);
      positions(s, s.ts);
      feet(s, a); feet(s, b);
      var koDone = s.ecl === 0 ? s.phT >= 210 : s.ecl === 3 ? s.eclT >= 300 : s.ecl === 4 || s.ecl === 6;
      if (s.ph === PH.KO && koDone && s.ecp) {   // practice: reset and reopen the window
        for (k = 0; k < 2; k++) { var pf = s.p[k]; pf.hp = 1000; pf.y = 0; pf.vy = 0; pf.kd = 0; setMove(pf, I_IDLE); }
        s.ph = PH.FIGHT; s.ecl = 0; s.eclT = 0; s.winner = -1; s.method = 0; s.ts = 4;
        S.practiceEclipse(s, s.ecp - 1); return;
      }
      if (s.ph === PH.KO && koDone) {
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
    projStep(s);
    if (s.ph !== PH.FIGHT) { positions(s, 4); return; }
    var r0 = check(s, a, b), r1 = check(s, b, a);
    if ((r0 === 1 || r0 === 2) && (r1 === 1 || r1 === 2) && MV[a.move].wpn && MV[b.move].wpn) {   // weapon clang: both recoil
      a.hd = 1; b.hd = 1; a.hw = 9; b.hw = 9; a.vx = -a.face * 5 * FX; b.vx = -b.face * 5 * FX; s.hs = 7;
      ev(s, 'clang', -1, { x: (a.x + b.x) >> 1 }); r0 = r1 = 0;
    }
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
        else if (f.gU >= 180 && f.gH >= 3 && f.hp <= 450) { ko(s, o, f, MTKO); ev(s, 'stoppage', o.i); }
        else if (f.grT > 600 && o.move === M.GTOP) { standUp(s, o, f); ev(s, 'refstand', -1); }
      }
    }
    positions(s, 4);
    feet(s, a); feet(s, b);
    if (s._step) ev(s, 'step', -1);
    if (s.train) {   // training: infinite health + meter, frozen clock
      for (k = 0; k < 2; k++) {   // training: damage stays; an emptied bar resets to full after 1.5 s without being hit
        var tf = s.p[k]; tf.mt = 1000;
        if (tf.hp < tf.rgH) tf.rgT = 90; else if (tf.rgT > 0) tf.rgT--;
        if (tf.rgT === 0 && tf.hp <= 1 && MV[tf.move].t === T_NEU) tf.hp = 1000;   // no regen: the bar only resets once emptied
        tf.rgH = tf.hp;
      }
      s.tm++;
    }
    s.tm--;
    if (s.tm <= 0 && s.ph === PH.FIGHT) {
      s.tm = 0; s.ph = PH.ROUNDEND; s.phT = 0;
      scoreRound(s);
      ev(s, 'roundEnd', -1, { round: s.round });
    }
  };

  // Eclipse: after the deciding stoppage the loser stays up, dazed; the winner has S.ECL_WINDOW frames to
  //   - enter their finisher sequence from within the finisher's range  -> ecl 2 (cinematic) -> 4 (done)
  //   - or press Block while holding Back (Mercy Bow)                    -> ecl 5 (bow)       -> 6 (done)
  //   - timeout: the loser collapses                                     -> ecl 3
  S.ECL_WINDOW = 240;
  S.ECL_RANGE = { close: 110, mid: 220, far: 1200 };
  S.ECL_STAMP = 110;   // frames after the finisher animation for the title stamp
  function eclRange(D) { var r = D && D.finisher && D.finisher.range; return S.ECL_RANGE[r] || (typeof r === 'number' ? r : S.ECL_RANGE.close); }
  S.eclRange = eclRange;
  // slow-motion beat of the cinematic, in frames since the input (finisher.slow: [from, to], default [40, 70])
  // Finisher Combo impact beats, in finisher-clip frames: [frame, power] (2 = the main blow: freeze frame, shockwave, slow-mo after it).
  // A character can override with finisher.hits; the numbers below were read off each FIN / FIN_VICTIM clip.
  S.FIN_HITS = {
    brakka: [[15, 1], [58, 2]], hask: [[52, 2], [106, 1]], kestrel: [[31, 2], [126, 1]], linsao: [[23, 1], [37, 1], [70, 2]],
    duna: [[16, 1], [42, 2]], rook: [[90, 2]], mara: [[50, 1], [78, 2]], jinx: [[42, 1], [60, 2]], ren: [[27, 1], [128, 2]], sable: [[26, 1], [104, 2]]
  };
  S.ECL_FREEZE = 5;   // hitstop frames on the main blow (eclT holds still; render runs its flash off s.hs)
  function finHitsClip(D) {
    var h = D && ((D.finisher && D.finisher.hits) || S.FIN_HITS[D.id]);
    if (h && h.length) return h;
    var len = (D && D._fin && MV[D._fin.move] && MV[D._fin.move].len) || 120;
    return [[Math.round(len * 0.45), 2]];
  }
  function finSlow(D) {   // half-speed window in eclT frames: the character's own, else the beat right after the main blow
    if (D && D.finisher && D.finisher.slow) return D.finisher.slow;
    var h = finHitsClip(D), m = h[0][0];
    for (var i = 0; i < h.length; i++) if (h[i][1] >= 2) m = h[i][0];
    return [m - 2, m + 40];
  }
  // impact beats mapped to eclT: [{T, pw, n, last}] (eclT runs 1:1, clip frames at half speed inside the slow window)
  var hitCache = {};
  S.eclHits = function (s) {
    var D = defOf(s.p[s.winner]); if (!D) return [];
    if (hitCache[D.id]) return hitCache[D.id];
    var h = finHitsClip(D), sl = finSlow(D), out = [], mq = 0, T = 0, j = 0;
    for (T = 0; T < 600 && j < h.length; T++) {
      mq += T > sl[0] && T < sl[1] ? 2 : 4;
      while (j < h.length && (mq >> 2) >= h[j][0]) { out.push({ T: T, pw: h[j][1] | 0, n: j }); j++; }
    }
    var main = -1; for (j = 0; j < out.length; j++) if (out[j].pw >= 2) main = j;
    if (main < 0 && out.length) main = out.length - 1;
    for (j = 0; j < out.length; j++) out[j].main = j === main ? 1 : 0;
    return (hitCache[D.id] = out);
  };
  function eclSlow(s) { var sl = finSlow(defOf(s.p[s.winner])); return s.eclT > sl[0] && s.eclT < sl[1]; }
  function eclipse(s) {
    var w = s.p[s.winner], l = s.p[1 - s.winner], D = defOf(w);
    s.eclT++;
    if (s.ecl === 1) {
      var inRange = absv(l.x - w.x) <= eclRange(D) * FX;
      if (s.eclT > 20 && w.bb === 4 && (w.bd & 2)) {   // Mercy Bow
        w.bb = 0; s.ecl = 5; s.eclT = 0; w.face = l.x > w.x ? 1 : -1;
        setMove(w, M.MERCY); w.st[MERCY]++; ev(s, 'mercy', w.i, { ch: w.ch });   // steps back off them, then bows
      } else if (s.eclT > 20 && w.bb && D && D._fin && (w.bb === 7 || w.bb === 6) && inRange) {
        w.bb = 0; s.ecl = 2; s.eclT = 0;
        w.face = l.x > w.x ? 1 : -1; l.face = -w.face; w.y = 0; w.vy = 0;
        setMove(w, D._fin.move); setMove(l, D._fin.victim >= 0 ? D._fin.victim : M.FINV);
        w.st[ECLS]++;
        ev(s, 'eclipse', w.i, { ch: w.ch });
      } else if (s.eclT >= S.ECL_WINDOW) { s.ecl = 3; s.eclT = 0; setMove(l, M.KO, 0); ev(s, 'eclipseMiss', w.i); }
    } else if (s.ecl === 2) {
      var fl = S.eclLen(s), H = S.eclHits(s);
      for (var hi = 0; hi < H.length; hi++) if (H[hi].T === s.eclT) {
        ev(s, 'eclipseHit', w.i, { n: H[hi].n, main: H[hi].main, pw: H[hi].pw, ch: w.ch, x: l.x });
        if (H[hi].main) s.hs = S.ECL_FREEZE;   // the world stops on the blow
      }
      // skip: after 1 s any fresh button press from either player jumps to the stamp
      if (s.eclT >= 60 && s.eclT < fl + 8 && !s.ecp && ((w.bb && w.bt === 8) || (l.bb && l.bt === 8))) {
        w.bb = 0; l.bb = 0; s.eclT = fl + 8; s.hs = 0;
        if (w.move === D._fin.move) setMove(w, M.WIN);
        setMove(l, M.KO, 1); l.mq = 60 * 4; l.vx = 0;
        ev(s, 'eclipseSkip', w.i);
      }
      if (s.eclT === fl + 8) ev(s, 'eclipseStamp', w.i, { ch: w.ch });
      if (s.eclT >= fl + S.ECL_STAMP) s.ecl = 4;
    } else if (s.ecl === 5) {
      if (s.eclT === 70) ev(s, 'mercyStamp', w.i, { ch: w.ch });
      if (s.eclT >= 190) s.ecl = 6;
    }
  }
  // length of the finisher clip in sim frames (its slow-motion beat runs at half speed)
  S.eclLen = function (s) {
    var D = defOf(s.p[s.winner]), F = D && D._fin, len = Math.max((F && MV[F.move] && MV[F.move].len) || 0, 60), sl = finSlow(D);
    var a = Math.max(0, Math.min(len, sl[0])), b = Math.max(a, sl[1]); return len + Math.min((b - a - 1) >> 1, Math.max(0, len - a));
  };
  // training: put the dummy straight into the dazed Eclipse window (repeats after each attempt)
  S.practiceEclipse = function (s, side) {
    var w = s.p[side | 0], l = s.p[1 - (side | 0)];
    s.ecp = (side | 0) + 1; l.hp = 0; w.face = l.x > w.x ? 1 : -1; l.face = -w.face;
    setMove(w, I_IDLE); ko(s, w, l, MK); s.hs = 0;
  };

  // KO / end phase: animations play out (optionally slowed), no gameplay
  function slowAdv(s, f, o) {
    var id = f.move, mv = MV[id];
    if (s.ecl === 1 && f.i === s.winner && (id === I_WALK || id === I_IDLE)) {   // the winner has control: walk into range
      var wt = (f.dir & 1) ? walkSpeed(f, 0) : (f.dir & 2) ? -walkSpeed(f, 1) : 0, wc = f.vx * f.face, wa = f.ac * 16;
      wc = wc < wt ? Math.min(wt, wc + wa) : Math.max(wt, wc - wa * 2); f.vx = f.face * wc;
      if (wt && id !== I_WALK) setMove(f, I_WALK); else if (!wt && !wc && id !== I_IDLE) setMove(f, I_IDLE);
      f.face = o.x > f.x ? 1 : -1; f.mq += s.ts; if (f.bq < 64) f.bq += s.ts; physY(s, f, o, s.ts); return;
    }
    if (id === M.DAZED) { f.mq += s.ts; if (f.bq < 64) f.bq += s.ts; f.vx = (f.vx * 13 / 16) | 0; physY(s, f, o, s.ts); return; }   // bq: blend into the dazed pose
    if (s.ecl === 2 && mv.motion) { var mf2 = f.mq >> 2; for (var mi = 0; mi < mv.motion.length; mi++) { var sg = mv.motion[mi]; if (mf2 >= sg[0] && mf2 < sg[1]) f.vx = f.face * (sg[2] | 0) * 16; } }
    physY(s, f, o, s.ts);
    var mfa = f.mq >> 2;
    f.mq += s.ts;
    if (s.ecl === 2 && mv.tele && mfa < mv.tele && (f.mq >> 2) >= mv.tele) teleport(s, f, o, mv.td || 64);   // teleports work inside finisher clips
    if (f.bq < 64) f.bq += s.ts;
    f.vx = (f.vx * (s.ts === 4 ? 13 : s.ts === 2 ? 14 : 15) / 16) | 0;
    if (mv.len && (f.mq >> 2) >= mv.len) endMove(s, f, o);
    if (f.move === M.WIN) f.face = o.x > f.x ? 1 : -1;
    if (f.move === M.MERCY && (f.mq >> 2) < 12 && absv(o.x - f.x) < 130 * FX) f.vx = -f.face * 4 * FX;   // two steps back off them before the bow
    if (f.move === M.MERCY && (f.mq >> 2) === 62 && f.face === (o.x > f.x ? 1 : -1)) { f.face = -f.face; ev(s, 'turn', f.i); }   // turns away from the spared opponent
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
    var opts = { roundTime: 1200, p1: { char: 0 }, p2: { char: CH.list().length > 1 ? CH.list()[1].index : 0 } };
    if (arguments[1]) opts = arguments[1];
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

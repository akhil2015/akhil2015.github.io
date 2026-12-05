/* Brinkfall: offline practice engine. Produces state objects in exactly the server's `state` jsonb shape
   and hands them to BF.game.onState, so online and practice share one renderer. Time advances only via
   BF.practice.update(dt) (called by BF.game.update), so headless tests can step it manually. */
(function (B) {
  'use strict';
  var R = B.rules, P = B.practice = {};
  var st = null, plans = {}, left = 0, paused = false, nBots = 3, rnd = Math.random, hold = false;
  P.ME = 'me';

  function iso(sec) { return new Date(Date.now() + sec * 1000).toISOString(); }
  function emit() { st.seq++; st.deadline = iso(Math.max(0, left)); B.game.onState(B.clone(st), { id: 'practice', code: '', kind: 'practice', status: st.phase === 'done' ? 'done' : 'playing', host: P.ME }); }

  P.active = function () { return !!st; };
  P.timeLeft = function () { return Math.max(0, left); };
  P.setPaused = function (b) { paused = !!b; };
  P.hold = function (b) { hold = !!b; };       // freeze the plan timer (first-play tutorial)
  P.state = function () { return st; };

  P.start = function (n) {
    nBots = B.clamp(n == null ? B.save.bots || 3 : n | 0, 1, 5);
    var names = R.BOT_NAMES.slice().sort(function () { return Math.random() - 0.5; });
    var ps = [{ id: P.ME, name: B.name() || 'You', seat: 0, bot: false, alive: true, x: 0, y: 0, points: 0, wins: 0, fell_turn: null, ready: true, planned: false, left: false }];
    for (var i = 0; i < nBots; i++) ps.push({ id: 'bot' + (i + 1), name: names[i], seat: i + 1, bot: true, alive: true, x: 0, y: 0, points: 0, wins: 0, fell_turn: null, ready: true, planned: true, left: false });
    st = { v: 1, kind: 'practice', host: P.ME, phase: 'plan', round: 1, turn: 1, turn_key: 'r1t1', deadline: null, players: ps, board: R.newBoard(), last: null, round_result: null, winner: null, seq: 0 };
    R.startRound(st);
    plans = {}; left = R.PLAN_S; paused = false; hold = false;
    B.game.begin('practice');
    emit();
  };
  P.stop = function () { st = null; plans = {}; };

  P.plan = function (turnKey, move, strike) {
    if (!st || st.phase !== 'plan' || turnKey !== st.turn_key) return Promise.reject(new Error('Not planning'));
    var me = R.find(st, P.ME);
    if (!me || !me.alive) return Promise.reject(new Error('Out this round'));
    if (!R.canMove(st, me, move) || !R.canStrike(me, strike)) return Promise.reject(new Error('Invalid plan'));
    plans[P.ME] = { move: [move[0], move[1]], strike: strike ? [strike[0], strike[1]] : null };
    me.planned = true;
    emit();
    return Promise.resolve(B.clone(st));
  };

  function humansDone() {
    return st.players.every(function (p) { return p.bot || !p.alive || p.left || p.planned; });
  }
  function resolve() {
    st.players.forEach(function (p) { if (p.bot && p.alive) plans[p.id] = R.botPlan(st, p, rnd); });
    st.last = R.resolveTurn(st, plans);
    plans = {};
    st.players.forEach(function (p) { p.planned = false; });
    st.phase = 'reveal'; left = R.REVEAL_S;
    emit();
  }
  function afterReveal() {
    if (R.roundOver(st)) {
      st.round_result = R.scoreRound(st);
      if (st.round >= R.ROUNDS) { st.phase = 'done'; st.winner = R.winner(st, rnd); left = 0; st.deadline = null; }
      else { st.phase = 'between'; left = R.BETWEEN_S; }
    } else {
      st.turn++; st.turn_key = 'r' + st.round + 't' + st.turn; st.phase = 'plan'; left = R.PLAN_S;
      st.players.forEach(function (p) { p.planned = !!(p.bot && p.alive); });
    }
    emit();
  }
  function nextRound() {
    st.round++; R.startRound(st); st.phase = 'plan'; left = R.PLAN_S; plans = {};
    emit();
  }
  /* skip the between-rounds wait (practice only) */
  P.skip = function () { if (st && st.phase === 'between') left = Math.min(left, 0.01); };
  P.again = function () { P.start(nBots); };

  P.update = function (dt) {
    if (!st || paused) return;
    if (st.phase === 'plan') {
      if (humansDone()) { resolve(); return; }
      if (!hold) left -= dt;
      if (left <= 0) resolve();
    } else if (st.phase === 'reveal') {
      left -= dt; if (left <= 0) afterReveal();
    } else if (st.phase === 'between') {
      left -= dt; if (left <= 0) nextRound();
    }
  };
})(BF);

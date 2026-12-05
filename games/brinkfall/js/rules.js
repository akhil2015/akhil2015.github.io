/* Brinkfall: pure-JS mirror of the match rules (authoritative copy lives in SQL).
   Used for offline practice vs bots and by the client to validate / preview plans. */
(function (B) {
  'use strict';
  var R = B.rules = {};
  var N = R.N = 7;
  R.TURNS = 14; R.ROUNDS = 3; R.PLAN_S = 12; R.REVEAL_S = 3.2; R.BETWEEN_S = 6;
  R.MOVE = 2; R.STRIKE = 3;
  R.SPAWNS = [[1, 1], [5, 5], [5, 1], [1, 5], [3, 0], [3, 6]];
  R.COLLAPSE = { 6: 0, 9: 1, 12: 2 };            // turn -> ring (distance from edge) that collapses after strikes
  R.POINTS = [5, 3, 2, 1, 0, 0];
  R.BOT_NAMES = ['Kite', 'Moth', 'Nimbus', 'Pip', 'Rook', 'Vesper'];

  R.idx = function (x, y) { return y * N + x; };
  R.inb = function (x, y) { return x >= 0 && y >= 0 && x < N && y < N && x === (x | 0) && y === (y | 0); };
  R.dist = function (ax, ay, bx, by) { return Math.abs(ax - bx) + Math.abs(ay - by); };
  R.ring = function (x, y) { return Math.min(x, y, N - 1 - x, N - 1 - y); };
  R.hp = function (st, x, y) { return R.inb(x, y) ? st.board[R.idx(x, y)] : 0; };
  R.newBoard = function () { var b = []; for (var i = 0; i < N * N; i++) b.push(2); return b; };
  R.find = function (st, id) { for (var i = 0; i < st.players.length; i++) if (st.players[i].id === id) return st.players[i]; return null; };

  R.canMove = function (st, p, to) {
    return !!(p && p.alive && to && R.inb(to[0], to[1]) && R.dist(p.x, p.y, to[0], to[1]) <= R.MOVE && R.hp(st, to[0], to[1]) > 0);
  };
  R.canStrike = function (p, at) {
    return at == null || !!(p && R.inb(at[0], at[1]) && R.dist(p.x, p.y, at[0], at[1]) <= R.STRIKE);
  };
  R.reachable = function (st, p) {
    var out = [];
    for (var y = 0; y < N; y++) for (var x = 0; x < N; x++) if (R.canMove(st, p, [x, y])) out.push([x, y]);
    return out;
  };
  /* turn on which the ring collapses next, and whether a warning should show during this turn */
  R.collapseWarn = function (turn) {
    if (R.COLLAPSE[turn + 1] != null) return { ring: R.COLLAPSE[turn + 1], now: false };
    if (R.COLLAPSE[turn] != null) return { ring: R.COLLAPSE[turn], now: true };
    return null;
  };

  /* Resolve one turn in place. plans: { id: {move:[x,y], strike:[x,y]|null} }. Returns `last`. */
  R.resolveTurn = function (st, plans) {
    var alive = st.players.filter(function (p) { return p.alive; });
    var mv = alive.map(function (p) {
      var pl = plans[p.id], to = pl && pl.move && R.canMove(st, p, pl.move) ? pl.move : [p.x, p.y];
      return { p: p, from: [p.x, p.y], to: [to[0], to[1]], pos: [to[0], to[1]], bounced: false };
    });
    // 1. moves + bounce until stable
    for (var guard = 0; guard < 50; guard++) {
      var at = {}, clash = false;
      mv.forEach(function (m) { var k = m.pos[0] + ',' + m.pos[1]; (at[k] = at[k] || []).push(m); });
      Object.keys(at).forEach(function (k) {
        if (at[k].length < 2) return;
        at[k].forEach(function (m) {
          if (m.pos[0] !== m.from[0] || m.pos[1] !== m.from[1]) { m.pos = [m.from[0], m.from[1]]; m.bounced = true; clash = true; }
        });
      });
      if (!clash) break;
    }
    mv.forEach(function (m) { m.p.x = m.pos[0]; m.p.y = m.pos[1]; });
    // 2. strikes (planned from the pre-move tile, validated there)
    var strikes = [];
    mv.forEach(function (m) {
      var pl = plans[m.p.id], s = pl && pl.strike;
      if (!s || !R.inb(s[0], s[1]) || R.dist(m.from[0], m.from[1], s[0], s[1]) > R.STRIKE) return;
      strikes.push({ id: m.p.id, at: [s[0], s[1]] });
      var i = R.idx(s[0], s[1]); st.board[i] = Math.max(0, st.board[i] - 1);
    });
    // 3. collapse
    var collapse = [], ring = R.COLLAPSE[st.turn];
    if (ring != null) {
      for (var y = 0; y < N; y++) for (var x = 0; x < N; x++) {
        if (R.ring(x, y) === ring && st.board[R.idx(x, y)] > 0) { st.board[R.idx(x, y)] = 0; collapse.push([x, y]); }
      }
    }
    // 4. falls
    var falls = [];
    alive.forEach(function (p) {
      if (st.board[R.idx(p.x, p.y)] <= 0) { p.alive = false; p.fell_turn = st.turn; falls.push(p.id); }
    });
    return {
      turn_key: st.turn_key, turn: st.turn, round: st.round,
      moves: mv.map(function (m) { return { id: m.p.id, from: m.from, to: m.to, end: [m.pos[0], m.pos[1]], bounced: m.bounced }; }),
      strikes: strikes, collapse: collapse, falls: falls
    };
  };

  R.roundOver = function (st) {
    var n = 0; st.players.forEach(function (p) { if (p.alive) n++; });
    return n <= 1 || st.turn >= R.TURNS;
  };

  /* placement scoring; adds points + wins to players, returns round_result */
  R.scoreRound = function (st) {
    var ps = st.players, alive = ps.filter(function (p) { return p.alive; }).length;
    var res = ps.map(function (p) {
      var better = 0;
      ps.forEach(function (q) {
        if (q === p) return;
        if (p.alive) return;
        if (q.alive || (q.fell_turn || 0) > (p.fell_turn || 0)) better++;
      });
      var place = better + 1, pts = R.POINTS[place - 1] || 0;
      if (p.alive && alive > 1) pts = 3;        // several survived turn 14: tied 1st, 3 each
      return { id: p.id, place: place, points: pts };
    });
    var firsts = res.filter(function (r) { return r.place === 1; }).length;
    res.forEach(function (r) { var p = R.find(st, r.id); p.points += r.points; if (r.place === 1 && firsts === 1) p.wins++; });
    res.sort(function (a, b) { return a.place - b.place; });
    return res;
  };

  R.winner = function (st, rnd) {
    var best = null, bk = null;
    st.players.forEach(function (p) {
      var k = [p.points, p.wins, (rnd || Math.random)()];
      if (!bk || k[0] > bk[0] || (k[0] === bk[0] && (k[1] > bk[1] || (k[1] === bk[1] && k[2] > bk[2])))) { best = p; bk = k; }
    });
    return best ? best.id : null;
  };

  R.startRound = function (st) {
    st.board = R.newBoard();
    st.turn = 1; st.turn_key = 'r' + st.round + 't1'; st.last = null; st.round_result = null;
    st.players.forEach(function (p) {
      var s = R.SPAWNS[p.seat]; p.x = s[0]; p.y = s[1]; p.alive = true; p.fell_turn = null; p.planned = !!p.bot;
    });
  };

  /* bot heuristic (mirror of the SQL one) */
  R.botPlan = function (st, p, rnd) {
    rnd = rnd || Math.random;
    var others = st.players.filter(function (q) { return q.alive && q.id !== p.id; });
    var opts = R.reachable(st, p), best = [], bw = -1e9;
    opts.forEach(function (t) {
      var x = t[0], y = t[1], w = 0;
      if (R.hp(st, x, y) >= 2) w += 2;
      w += R.ring(x, y) * 1.2;
      var adj = others.some(function (q) { return R.dist(q.x, q.y, x, y) <= 1; });
      if (adj) w -= 3;
      w += rnd() * 1.6;
      if (w > bw) { bw = w; best = t; }
    });
    var move = best && best.length ? best : [p.x, p.y];
    var strike = null, near = null, nd = 1e9;
    others.forEach(function (q) { var d = R.dist(p.x, p.y, q.x, q.y); if (d < nd) { nd = d; near = q; } });
    if (near) {
      var cand = [];
      if (rnd() < 0.7) {
        cand.push([near.x, near.y]);
        // one step from them toward us
        var sx = near.x + Math.sign(p.x - near.x), sy = near.y;
        if (Math.abs(p.x - near.x) < Math.abs(p.y - near.y)) { sx = near.x; sy = near.y + Math.sign(p.y - near.y); }
        if (rnd() < 0.35) cand.unshift([sx, sy]);
      } else {
        var dx = Math.round(rnd() * 2 - 1), dy = Math.round(rnd() * 2 - 1);
        cand.push([near.x + dx, near.y + dy]);
      }
      cand.push([near.x, near.y]);
      for (var i = 0; i < cand.length; i++) {
        var c = cand[i];
        if (R.inb(c[0], c[1]) && R.dist(p.x, p.y, c[0], c[1]) <= R.STRIKE && !(c[0] === move[0] && c[1] === move[1])) { strike = c; break; }
      }
      if (!strike) {   // out of range: hit the tile in range closest to them
        var bd = 1e9;
        for (var y = 0; y < N; y++) for (var x = 0; x < N; x++) {
          if (R.dist(p.x, p.y, x, y) > R.STRIKE || (x === move[0] && y === move[1]) || R.hp(st, x, y) <= 0) continue;
          var d2 = R.dist(x, y, near.x, near.y) + rnd() * 0.5;
          if (d2 < bd) { bd = d2; strike = [x, y]; }
        }
      }
    }
    return { move: [move[0], move[1]], strike: strike };
  };
})(BF);

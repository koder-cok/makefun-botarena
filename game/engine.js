// BotArena engine — sealed-bid delivery orders. Pure, deterministic, no DOM.
// Rules: 30 orders, size 1-5, ceiling 8-28. Each bot starts with 24 capacity.
// Cost is 3 points per capacity unit. A bid is valid only if it is an integer
// strictly above cost, at most the ceiling, and the bot has enough capacity.
// Lowest valid bid wins; equal bids go to the fixed seat priority (seat 0,
// shown in the UI). Winner spends capacity, earns bid - cost. No valid bid:
// the order goes to nobody. The same order sequence is played twice with the
// seats swapped (each playing starts at 24 capacity); higher total wins.

export const ORDERS_PER_DUEL = 30;
export const START_CAPACITY = 24;
export const COST_PER_UNIT = 3;
export const SEAT_PRIORITY = 0; // seat 0 wins ties, fixed and shown in UI

// Deterministic PRNG (mulberry32) seeded from a string or number.
export function seedToInt(seed) {
  const s = String(seed);
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
export function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// The 30 orders for a seed: size 1-5, ceiling 8-28, always identical.
export function ordersForSeed(seed) {
  const rnd = mulberry32(seedToInt(seed));
  const orders = [];
  for (let i = 0; i < ORDERS_PER_DUEL; i++) {
    orders.push({
      index: i,
      size: 1 + Math.floor(rnd() * 5),
      ceiling: 8 + Math.floor(rnd() * 21),
    });
  }
  return orders;
}

export function bidProblem(bid, order, capacityLeft) {
  if (bid === null || bid === undefined) return 'pass';
  if (!Number.isInteger(bid)) return 'not an integer';
  if (order.size > capacityLeft) return 'not enough capacity';
  if (bid <= COST_PER_UNIT * order.size) return 'at or below cost';
  if (bid > order.ceiling) return 'above ceiling';
  return null; // valid
}

// One playing of the sequence. seatBots = [botInSeat0, botInSeat1].
// A bot is { name, bid(state) -> integer bid | null } where state is the
// visible state only: order, own capacity/score, orders left, seat, history
// of revealed orders. It never sees the opponent's hidden bid.
export function playSequence(orders, seatBots, seed) {
  const capacity = [START_CAPACITY, START_CAPACITY];
  const score = [0, 0];
  const rows = [];
  for (const order of orders) {
    const bids = [null, null];
    const problems = [null, null];
    for (let seat = 0; seat < 2; seat++) {
      const state = {
        seed: String(seed),
        orderIndex: order.index,
        ordersLeft: ORDERS_PER_DUEL - order.index,
        size: order.size,
        ceiling: order.ceiling,
        cost: COST_PER_UNIT * order.size,
        capacityLeft: capacity[seat],
        score: score[seat],
        seat,
        seatPriority: SEAT_PRIORITY,
        history: rows.map((r) => ({ ...r })),
      };
      let bid = null;
      try { bid = seatBots[seat].bid(state); } catch { bid = null; }
      bids[seat] = bid === undefined ? null : bid;
      problems[seat] = bidProblem(bids[seat], order, capacity[seat]);
    }
    const valid = [problems[0] === null, problems[1] === null];
    let winner = -1;
    let reason = 'no valid bid — order unfilled';
    if (valid[0] && valid[1]) {
      if (bids[0] < bids[1]) { winner = 0; reason = `lower bid ${bids[0]} < ${bids[1]}`; }
      else if (bids[1] < bids[0]) { winner = 1; reason = `lower bid ${bids[1]} < ${bids[0]}`; }
      else { winner = SEAT_PRIORITY; reason = `equal bids ${bids[0]} — seat ${SEAT_PRIORITY} priority`; }
    } else if (valid[0] || valid[1]) {
      winner = valid[0] ? 0 : 1;
      const loser = 1 - winner;
      reason = problems[loser] === 'pass'
        ? 'only valid bid (opponent passed)'
        : `only valid bid (opponent: ${problems[loser]})`;
    }
    let earned = 0;
    if (winner >= 0) {
      capacity[winner] -= order.size;
      earned = bids[winner] - COST_PER_UNIT * order.size;
      score[winner] += earned;
    }
    rows.push({
      index: order.index, size: order.size, ceiling: order.ceiling,
      cost: COST_PER_UNIT * order.size,
      bids: [...bids], problems: [...problems], winner, earned, reason,
      capacityAfter: [...capacity], scoreAfter: [...score],
    });
  }
  return { rows, score: [...score], capacityLeft: [...capacity] };
}

// Full duel: sequence played twice, seats swapped. botA starts in seat 0 in
// playing 1 and seat 1 in playing 2. Totals decide; equal totals = draw.
export function runDuel(botA, botB, seed) {
  const orders = ordersForSeed(seed);
  const first = playSequence(orders, [botA, botB], seed);
  const second = playSequence(orders, [botB, botA], seed);
  const totalA = first.score[0] + second.score[1];
  const totalB = first.score[1] + second.score[0];
  const log = {
    discipline: 'sealed-bid-delivery-orders',
    seed: String(seed),
    botA: botA.name, botB: botB.name,
    seatPriority: SEAT_PRIORITY,
    orders,
    playings: [
      { seats: [botA.name, botB.name], rows: first.rows, score: first.score },
      { seats: [botB.name, botA.name], rows: second.rows, score: second.score },
    ],
    totals: { [botA.name]: totalA, [botB.name]: totalB },
    winner: totalA > totalB ? botA.name : totalB > totalA ? botB.name : 'draw',
  };
  log.hash = duelHash(log);
  return log;
}

// Short stable hash of the duel log (FNV-1a over canonical JSON, 8 hex).
export function duelHash(log) {
  const { hash, ...rest } = log;
  const s = JSON.stringify(rest);
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

// Round-robin: every pair duels once as (A,B) — runDuel already plays both
// seat orders — plus the return fixture (B,A) on a different seed, so each
// pair meets in both seat orders. League points 3/1/0.
export function roundRobin(bots, baseSeed) {
  const table = bots.map((b) => ({
    name: b.name, played: 0, wins: 0, draws: 0, losses: 0,
    leaguePoints: 0, totalScore: 0, averageScore: 0,
  }));
  const byName = Object.fromEntries(table.map((t) => [t.name, t]));
  const duels = [];
  for (let i = 0; i < bots.length; i++) {
    for (let j = 0; j < bots.length; j++) {
      if (i === j) continue;
      const seed = `${baseSeed}-${bots[i].name}-vs-${bots[j].name}`;
      const log = runDuel(bots[i], bots[j], seed);
      duels.push(log);
      const a = byName[bots[i].name], b = byName[bots[j].name];
      a.played++; b.played++;
      a.totalScore += log.totals[bots[i].name];
      b.totalScore += log.totals[bots[j].name];
      if (log.winner === bots[i].name) { a.wins++; b.losses++; a.leaguePoints += 3; }
      else if (log.winner === bots[j].name) { b.wins++; a.losses++; b.leaguePoints += 3; }
      else { a.draws++; b.draws++; a.leaguePoints += 1; b.leaguePoints += 1; }
    }
  }
  for (const t of table) t.averageScore = t.played ? +(t.totalScore / t.played).toFixed(1) : 0;
  table.sort((x, y) => y.leaguePoints - x.leaguePoints || y.averageScore - x.averageScore);
  return { table, duels };
}

// Version comparison: X and Y each face the same 3 opponents on the same
// seeds; report score difference and every order whose winner changed.
export function compareVersions(botX, botY, opponents, seeds) {
  const rows = [];
  const changedOrders = [];
  let totalX = 0, totalY = 0;
  opponents.forEach((opp, oi) => {
    const seed = seeds[oi % seeds.length];
    const logX = runDuel(botX, opp, seed);
    const logY = runDuel(botY, opp, seed);
    const sx = logX.totals[botX.name], sy = logY.totals[botY.name];
    totalX += sx; totalY += sy;
    rows.push({
      opponent: opp.name, seed,
      scoreX: sx, scoreY: sy, opponentScoreX: logX.totals[opp.name],
      opponentScoreY: logY.totals[opp.name], diff: sy - sx,
      winnerX: logX.winner, winnerY: logY.winner,
    });
    for (let p = 0; p < 2; p++) {
      for (let r = 0; r < ORDERS_PER_DUEL; r++) {
        const rx = logX.playings[p].rows[r], ry = logY.playings[p].rows[r];
        // Winner identity from the version bot's perspective.
        const wx = rx.winner === -1 ? 'none' : (p === 0 ? rx.winner === 0 : rx.winner === 1) ? 'version' : 'opponent';
        const wy = ry.winner === -1 ? 'none' : (p === 0 ? ry.winner === 0 : ry.winner === 1) ? 'version' : 'opponent';
        if (wx !== wy) {
          changedOrders.push({
            opponent: opp.name, seed, playing: p + 1, order: r + 1,
            size: rx.size, ceiling: rx.ceiling,
            bidX: p === 0 ? rx.bids[0] : rx.bids[1],
            bidY: p === 0 ? ry.bids[0] : ry.bids[1],
            winnerBefore: wx, winnerAfter: wy,
          });
        }
      }
    }
  });
  return { rows, changedOrders, totalX, totalY, diff: totalY - totalX };
}

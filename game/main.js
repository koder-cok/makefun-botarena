import { runDuel, roundRobin, compareVersions, ORDERS_PER_DUEL } from './engine.js';
import { BUILT_INS, ALL_BOTS, botByName } from './bots.js';

const app = document.getElementById('app');
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const botOptions = (sel) => ALL_BOTS.map((b) => `<option ${b.name === sel ? 'selected' : ''}>${b.name}</option>`).join('');

// Flatten a duel log into 60 steps (2 playings x 30 orders) with bot names.
function stepsOf(log) {
  const steps = [];
  log.playings.forEach((p, pi) => p.rows.forEach((r) => steps.push({ playing: pi + 1, seats: p.seats, ...r })));
  return steps;
}
function totalsAt(log, stepIdx) {
  // Running duel totals after stepIdx (inclusive), per bot name.
  const t = { [log.botA]: 0, [log.botB]: 0 };
  stepsOf(log).slice(0, stepIdx + 1).forEach((s) => {
    if (s.winner >= 0) t[s.seats[s.winner]] += s.earned;
  });
  return t;
}

const state = {
  screen: 'arena',
  arena: { a: 'Taktik', b: 'Sprint', seed: 'arena-7', step: 9, playing: false, timer: null },
  replay: { a: 'Taktik', b: 'Marge', seed: 'arena-7', step: 41 },
  league: { seed: 'league-1', result: null },
  compare: { x: 'Taktik', y: 'Taktik v2', result: null },
  imported: null,
};

function duelView(log, stepIdx, opts = {}) {
  const steps = stepsOf(log);
  const s = steps[Math.max(0, Math.min(stepIdx, steps.length - 1))];
  const totals = totalsAt(log, stepIdx);
  const botCard = (seat) => {
    const name = s.seats[seat];
    const bid = s.bids[seat];
    const cap = s.capacityAfter[seat];
    return `<div class="bot ${s.winner === seat ? 'win' : ''}">
      <h2>${seat === 0 ? '🔵' : '🔴'} ${esc(name)}</h2>
      <div class="meta">seat ${seat}${seat === log.seatPriority ? ' · tie priority' : ''}</div>
      <div class="bid">${bid === null ? 'PASS' : bid}</div>
      <div class="meta">${s.problems[seat] ? esc(s.problems[seat]) : 'valid bid'}${s.winner === seat ? ` · <b class="pos">+${s.earned} pts</b>` : ''}</div>
      <div class="meta">capacity left <b>${cap}</b>/24 · duel total <b>${totals[name]}</b></div>
      <div class="bar"><i style="width:${(cap / 24) * 100}%"></i></div></div>`;
  };
  const dots = steps.map((st, i) => {
    const cls = st.winner === -1 ? 'n' : st.seats[st.winner] === log.botA ? 'a' : 'b';
    return `<i class="${cls} ${i === stepIdx ? 'cur' : ''}" title="playing ${st.playing} order ${st.index + 1}">${st.index + 1}</i>`;
  }).join('');
  return `
  <div class="seedhash">seed “${esc(log.seed)}” · log hash ${log.hash}
    <small>${esc(log.botA)} vs ${esc(log.botB)} · same seed + bots always reproduces this exact log</small></div>
  <div class="vs">${botCard(0)}
    <div class="mid"><div class="order">Playing ${s.playing}/2 · Order ${s.index + 1}/${ORDERS_PER_DUEL}</div>
    <div class="big">${s.size} units</div>
    <div class="order">ceiling ${s.ceiling} pts · cost ${s.cost}</div>
    <div class="meta">step ${stepIdx + 1}/60</div></div>
  ${botCard(1)}</div>
  <div class="why">🏁 ${s.winner === -1 ? 'Nobody wins this order' : `<b>${esc(s.seats[s.winner])}</b> wins`} — ${esc(s.reason)}${s.winner >= 0 ? `, earns ${s.bids[s.winner]} − ${s.cost} = <b>${s.earned}</b>` : ''}.</div>
  <div class="dots">${dots}</div>
  ${opts.final ? `<div class="why">🏆 Final totals: <b>${esc(log.botA)} ${log.totals[log.botA]}</b> — <b>${log.totals[log.botB]} ${esc(log.botB)}</b> · ${log.winner === 'draw' ? 'draw' : `<b>${esc(log.winner)}</b> wins the duel`}</div>` : ''}`;
}

function renderArena() {
  const A = state.arena;
  const log = runDuel(botByName(A.a), botByName(A.b), A.seed);
  app.innerHTML = `<div class="card"><div class="row">
    <div><label>Bot A (seat 0 first)</label><select id="a">${botOptions(A.a)}</select></div>
    <div><label>Bot B</label><select id="b">${botOptions(A.b)}</select></div>
    <div><label>Seed</label><input id="seed" value="${esc(A.seed)}"></div>
    <button class="act" id="new">New duel</button>
    <button class="ghost" id="back">⏮ Back</button>
    <button class="ghost" id="play">${A.playing ? '⏸ Pause' : '▶ Play'}</button>
    <button class="ghost" id="fwd">Step ⏭</button>
    <button class="ghost" id="end">Finish ⏩</button></div>
    <p>${ALL_BOTS.map((b) => `<b>${b.name}</b>: ${b.blurb}`).join(' · ')}</p></div>
    <div class="card">${duelView(log, A.step, { final: A.step >= 59 })}</div>`;
  const upd = () => { A.a = app.querySelector('#a').value; A.b = app.querySelector('#b').value; A.seed = app.querySelector('#seed').value || 'arena-7'; };
  app.querySelector('#new').onclick = () => { upd(); A.step = 0; stopPlay(); render(); };
  app.querySelector('#back').onclick = () => { A.step = Math.max(0, A.step - 1); render(); };
  app.querySelector('#fwd').onclick = () => { A.step = Math.min(59, A.step + 1); render(); };
  app.querySelector('#end').onclick = () => { A.step = 59; stopPlay(); render(); };
  app.querySelector('#play').onclick = () => {
    if (A.playing) { stopPlay(); render(); return; }
    A.playing = true;
    A.timer = setInterval(() => {
      if (A.step >= 59) { stopPlay(); } else { A.step++; }
      render();
    }, 750); // brisk enough to watch a full 60-order duel in under a minute
    render();
  };
}
function stopPlay() { state.arena.playing = false; clearInterval(state.arena.timer); }

function renderReplay() {
  const R = state.replay;
  const log = state.imported || runDuel(botByName(R.a), botByName(R.b), R.seed);
  app.innerHTML = `<div class="card"><div class="row">
    <div><label>Bot A</label><select id="a">${botOptions(R.a)}</select></div>
    <div><label>Bot B</label><select id="b">${botOptions(R.b)}</select></div>
    <div><label>Seed of finished duel</label><input id="seed" value="${esc(R.seed)}"></div>
    <button class="act" id="open">Open replay</button>
    <button class="ghost" id="back">⏮</button><button class="ghost" id="fwd">⏭</button></div>
    <label>Step through every order (1–60)</label>
    <input type="range" id="slider" min="0" max="59" value="${R.step}"></div>
    <div class="card">${duelView(log, R.step, { final: R.step >= 59 })}</div>`;
  app.querySelector('#open').onclick = () => {
    R.a = app.querySelector('#a').value; R.b = app.querySelector('#b').value;
    R.seed = app.querySelector('#seed').value || 'arena-7'; state.imported = null; R.step = 0; render();
  };
  app.querySelector('#back').onclick = () => { R.step = Math.max(0, R.step - 1); render(); };
  app.querySelector('#fwd').onclick = () => { R.step = Math.min(59, R.step + 1); render(); };
  app.querySelector('#slider').oninput = (e) => { R.step = +e.target.value; render(); };
}

function renderLeague() {
  const L = state.league;
  if (!L.result) L.result = roundRobin(BUILT_INS, L.seed);
  const rows = L.result.table.map((t, i) => `<tr><td>${i + 1}. <b>${esc(t.name)}</b></td><td>${t.played}</td><td>${t.wins}</td><td>${t.draws}</td><td>${t.losses}</td><td><b>${t.leaguePoints}</b></td><td>${t.averageScore}</td></tr>`).join('');
  app.innerHTML = `<div class="card"><div class="row">
    <div><label>League seed</label><input id="seed" value="${esc(L.seed)}"></div>
    <button class="act" id="run">Run round-robin</button></div>
    <p>Every pair duels in both seat orders (each duel = 30 orders played twice, seats swapped). 3 league points per win, 1 per draw.</p>
    <table><tr><th>Bot</th><th>Played</th><th>W</th><th>D</th><th>L</th><th>League pts</th><th>Avg score</th></tr>${rows}</table></div>`;
  app.querySelector('#run').onclick = () => { L.seed = app.querySelector('#seed').value || 'league-1'; L.result = null; render(); };
}

function renderCompare() {
  const C = state.compare;
  if (!C.result) {
    C.result = compareVersions(botByName(C.x), botByName(C.y),
      [botByName('Sprint'), botByName('Marge'), botByName('Zufall-fix')],
      ['cmp-1', 'cmp-2', 'cmp-3']);
  }
  const r = C.result;
  const rows = r.rows.map((x) => `<tr><td>${esc(x.opponent)} <small>(seed ${esc(x.seed)})</small></td>
    <td>${x.scoreX} <small>vs ${x.opponentScoreX}</small></td><td>${x.scoreY} <small>vs ${x.opponentScoreY}</small></td>
    <td class="${x.diff >= 0 ? 'pos' : 'neg'}"><b>${x.diff >= 0 ? '+' : ''}${x.diff}</b></td></tr>`).join('');
  const changed = r.changedOrders.slice(0, 14).map((c) => `<tr><td>${esc(c.opponent)}</td><td>playing ${c.playing}, order ${c.order}</td>
    <td>${c.size}u / ceil ${c.ceiling}</td><td>${c.bidX ?? 'pass'} → ${c.bidY ?? 'pass'}</td>
    <td>${c.winnerBefore} → <b>${c.winnerAfter}</b></td></tr>`).join('');
  app.innerHTML = `<div class="card"><div class="row">
    <div><label>Version X (old)</label><select id="x">${botOptions(C.x)}</select></div>
    <div><label>Version Y (new)</label><select id="y">${botOptions(C.y)}</select></div>
    <button class="act" id="run">Compare on identical tasks</button></div>
    <p>Both versions face Sprint, Marge and Zufall-fix on the same seeds (cmp-1/2/3).</p>
    <table><tr><th>Opponent</th><th>${esc(C.x)}</th><th>${esc(C.y)}</th><th>Difference</th></tr>${rows}
    <tr><td><b>Total</b></td><td><b>${r.totalX}</b></td><td><b>${r.totalY}</b></td>
    <td class="${r.diff >= 0 ? 'pos' : 'neg'}"><b>${r.diff >= 0 ? '+' : ''}${r.diff}</b></td></tr></table></div>
    <div class="card"><h2>Orders where the result changed (${r.changedOrders.length})</h2>
    <table><tr><th>Opponent</th><th>Order</th><th>Size / ceiling</th><th>Bid X → Y</th><th>Winner</th></tr>${changed}</table></div>`;
  app.querySelector('#run').onclick = () => {
    C.x = app.querySelector('#x').value; C.y = app.querySelector('#y').value; C.result = null; render();
  };
}

function renderDev() {
  const log = runDuel(botByName(state.arena.a), botByName(state.arena.b), state.arena.seed);
  app.innerHTML = `<div class="card"><h2>Bot interface</h2>
  <p>A bot is a JavaScript object with a <code>bid(state)</code> function. It receives only the
  visible state — never the opponent's hidden bid — and returns an integer bid or <code>null</code> to pass.
  A bid is valid only above cost (3 × size), at most the ceiling, within remaining capacity.</p>
  <pre>// game/bots.js — add your bot to ALL_BOTS and it appears everywhere
export const MyBot = {
  name: 'MyBot',
  blurb: 'What it does, in one line.',
  bid(state) {
    // state: { seed, orderIndex, ordersLeft, size, ceiling, cost,
    //          capacityLeft, score, seat, seatPriority, history }
    if (state.size &gt; state.capacityLeft) return null; // pass
    return Math.min(state.ceiling, state.cost + 2);     // bid
  },
};</pre>
  <p>Determinism rule: no <code>Math.random()</code>, no clock. Seed any randomness from
  <code>state.seed</code> (see Zufall-fix) so replays reproduce exactly.</p></div>
  <div class="card"><h2>Duel log JSON — export / import</h2>
  <p>Current arena duel: seed “${esc(log.seed)}”, hash ${log.hash}. Export copies the full log;
  import a log and it opens in Replay, hash included.</p>
  <textarea id="json">${esc(JSON.stringify(log))}</textarea>
  <div class="row" style="margin-top:12px">
    <button class="act" id="dl">⬇ Download duel log</button>
    <button class="ghost" id="imp">Import into Replay</button>
    <span id="msg"></span></div></div>`;
  app.querySelector('#dl').onclick = () => {
    const blob = new Blob([app.querySelector('#json').value], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `botarena-duel-${log.seed}-${log.hash}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  app.querySelector('#imp').onclick = () => {
    try {
      const parsed = JSON.parse(app.querySelector('#json').value);
      if (!parsed.playings || !parsed.seed) throw new Error('not a duel log');
      state.imported = parsed;
      state.replay.step = 0;
      state.screen = 'replay';
      render();
    } catch (e) {
      app.querySelector('#msg').textContent = `Import failed: ${e.message}`;
    }
  };
}

function render() {
  document.querySelectorAll('#tabs button').forEach((b) =>
    b.classList.toggle('on', b.dataset.screen === state.screen));
  ({ arena: renderArena, replay: renderReplay, league: renderLeague, compare: renderCompare, dev: renderDev })[state.screen]();
}
document.querySelectorAll('#tabs button').forEach((b) => {
  b.onclick = () => { stopPlay(); state.screen = b.dataset.screen; render(); };
});

// Screenshot states: ?shot=arena|replay|league|compare
const shot = new URLSearchParams(location.search).get('shot');
if (shot === 'replay') { state.screen = 'replay'; }
if (shot === 'league') { state.screen = 'league'; }
if (shot === 'compare') { state.screen = 'compare'; }
render();

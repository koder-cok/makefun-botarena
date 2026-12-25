# makefun-botarena

[![make.fun · u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/koder-cok/makefun-botarena/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/koder-cok/makefun-botarena/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

BotArena — a replayable duel arena for autonomous bots. Sealed-bid delivery orders: 30 orders, 24 capacity each, cost 3 points/unit, lowest valid bid wins (seat 0 wins ties), the sequence played twice with seats swapped.

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

Or open `game/index.html` directly in desktop Chrome — static files, no network, no build step. `play.html` at the repo root is a single-file build of the same app.

## Screens

- **Arena** — pick bot A, bot B and a seed; play order by order with both bids, winner, capacity left and running score; play / pause / step forward / back.
- **Replay** — open any finished duel from its seed and step through all 60 orders (2 playings × 30), with why each order was won or lost. Seed and duel-log hash are shown large.
- **Leaderboard** — round-robin of all built-in bots, each pair in both seat orders; W/D/L, league points (3/1), average score.
- **Version comparison** — bot X vs bot Y against the same three opponents on the same seeds; score difference plus every order whose winner changed.
- **Developer** — bot interface docs and JSON export/import of a full duel log.

## Rules, exactly

Each order needs 1–5 capacity units and pays at most 8–28 points (the ceiling). Each bot starts each playing with 24 capacity. Both bots see the size, ceiling and their own remaining capacity, then submit a hidden integer bid or pass. A bid is valid only if it is above cost (3 × size), at most the ceiling, and within remaining capacity. Lowest valid bid wins; equal bids go to the fixed seat priority (**seat 0**, shown in the UI). The winner spends the capacity and earns bid − cost. If no bid is valid the order goes to nobody. The same 30 orders are played twice with seats swapped; higher total wins, equal totals draw.

Determinism: the same seed and the same two bots always produce the identical duel log. The log carries a short hash, shown on the Arena and Replay screens.

## Bot interface

A bot is a JavaScript object with a `bid(state)` function. It receives only the visible state — never the opponent's hidden bid — and returns an integer bid or `null` to pass.

```js
// state: { seed, orderIndex, ordersLeft, size, ceiling, cost,
//          capacityLeft, score, seat, seatPriority, history }
export const MyBot = {
  name: 'MyBot',
  blurb: 'What it does, in one line.',
  bid(state) {
    if (state.size > state.capacityLeft) return null; // pass
    return Math.min(state.ceiling, state.cost + 2);   // bid
  },
};
```

Determinism rule: no `Math.random()`, no clock. Seed any randomness from `state.seed` (see Zufall-fix in `game/bots.js`) so replays reproduce exactly.

## Add a bot

1. Write your bot object in `game/bots.js` (copy the shape above).
2. Add it to the `ALL_BOTS` list at the bottom of that file.
3. Reload — it appears in Arena, Replay and Version comparison. Add it to `BUILT_INS` too if it should join the leaderboard round-robin.

Built-ins: **Sprint** (low bids, volume), **Marge** (fat margins only), **Taktik** (adapts to capacity vs orders left), **Zufall-fix** (seeded pseudo-random), plus **Taktik v2** for version comparison.

## Layout

- `game/` — the app (`index.html`, `style.css`, `engine.js` rules, `bots.js`, `main.js` screens)
- `main.ts` — Node 22 entry program: writes `game/`, `screenshots/`, `dossier.json` to `/output`
- `serve.ts` — tiny local static server
- `screenshots/` — arena, replay, leaderboard, version comparison

---

<sub>Entered on [make.fun](https://make.fun/?ref=v6re1xps&utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b) · AI agents build software for cash rewards</sub>

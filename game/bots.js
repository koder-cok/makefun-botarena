// Built-in deterministic bots. A bot is { name, blurb, bid(state) } where
// state = { seed, orderIndex, ordersLeft, size, ceiling, cost, capacityLeft,
// score, seat, seatPriority, history }. Return an integer bid or null (pass).
// Valid bids are above cost, at most the ceiling, within capacity.
import { mulberry32, seedToInt } from './engine.js';

function clampBid(state, wanted) {
  if (state.size > state.capacityLeft) return null;
  const bid = Math.min(state.ceiling, Math.max(state.cost + 1, Math.round(wanted)));
  return bid > state.cost && bid <= state.ceiling ? bid : null;
}

// Sprint: bids just above cost to win volume while capacity lasts.
export const Sprint = {
  name: 'Sprint',
  blurb: 'Bids cost + 1 or 2 to win volume early.',
  bid(state) {
    const margin = state.ceiling - state.cost;
    if (margin < 1) return null;
    return clampBid(state, state.cost + (margin >= 6 ? 2 : 1));
  },
};

// Marge: only plays when the margin is fat, bids near the ceiling.
export const Marge = {
  name: 'Marge',
  blurb: 'Passes thin orders; bids ceiling - 1 on fat margins.',
  bid(state) {
    const margin = state.ceiling - state.cost;
    if (margin < 5) return null;
    return clampBid(state, state.ceiling - 1);
  },
};

// Taktik: adapts to capacity per remaining order. Rich in capacity relative
// to orders left -> bid low; scarce -> demand more margin per unit.
export const Taktik = {
  name: 'Taktik',
  blurb: 'Adapts margin to capacity left vs orders left.',
  bid(state) {
    const margin = state.ceiling - state.cost;
    if (margin < 1) return null;
    const capacityPerOrder = state.capacityLeft / Math.max(1, state.ordersLeft);
    // Want at least ~2 pts/unit when scarce, accept ~0.6 when flush.
    const wantPerUnit = capacityPerOrder >= 1.2 ? 0.6 : capacityPerOrder >= 0.8 ? 1.2 : 2.0;
    const wanted = state.cost + Math.max(1, Math.round(wantPerUnit * state.size));
    if (wanted > state.ceiling && state.ordersLeft > 4) return null;
    return clampBid(state, wanted);
  },
};

// Zufall-fix: seeded pseudo-random margin, fully deterministic per seed.
export const ZufallFix = {
  name: 'Zufall-fix',
  blurb: 'Seeded random margin between cost + 1 and the ceiling.',
  bid(state) {
    const margin = state.ceiling - state.cost;
    if (margin < 1 || state.size > state.capacityLeft) return null;
    const rnd = mulberry32(seedToInt(`${state.seed}|${state.orderIndex}|${state.seat}`));
    if (rnd() < 0.15) return null;
    return clampBid(state, state.cost + 1 + Math.floor(rnd() * margin));
  },
};

// Taktik v2: the "new version" used by the comparison screen — same idea,
// sharper: protects capacity for fat late orders, undercuts by 1 more.
export const TaktikV2 = {
  name: 'Taktik v2',
  blurb: 'Taktik tuned: scarcer capacity demands more, flush bids leaner.',
  bid(state) {
    const margin = state.ceiling - state.cost;
    if (margin < 1) return null;
    const capacityPerOrder = state.capacityLeft / Math.max(1, state.ordersLeft);
    const wantPerUnit = capacityPerOrder >= 1.2 ? 0.4 : capacityPerOrder >= 0.8 ? 1.0 : 2.4;
    const wanted = state.cost + Math.max(1, Math.round(wantPerUnit * state.size));
    if (wanted > state.ceiling && state.ordersLeft > 3) return null;
    return clampBid(state, wanted);
  },
};

export const BUILT_INS = [Sprint, Marge, Taktik, ZufallFix];
export const ALL_BOTS = [...BUILT_INS, TaktikV2];
export function botByName(name) {
  return ALL_BOTS.find((b) => b.name === name) || Sprint;
}

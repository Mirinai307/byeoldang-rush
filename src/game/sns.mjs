// Bunstagram (in-game fake SNS). All numbers are DEMO ASSUMPTIONS.
export const POST_TYPES = {
  photo:   { icon: '📸', cost: 3000, minutes: 10, demand: 0.08, tourist: 0.04, rep: 0 },
  event:   { icon: '🎁', cost: 8000, minutes: 15, demand: 0.18, tourist: 0.02, rep: 0 },
  behind:  { icon: '🎬', cost: 0,    minutes: 25, demand: 0.05, tourist: 0,    rep: 0.05 },
  english: { icon: '🌏', cost: 2000, minutes: 20, demand: 0.04, tourist: 0.15, rep: 0 },
};
export const POST_IDS = Object.keys(POST_TYPES);
export const BOOST_CAP = { demand: 0.5, tourist: 0.4 };

/** posts: [{type, menuId?}] -> {demand, tourist, rep, cost, minutes}. Repeats of one type halve each time. */
export function computeBoost(posts) {
  const seen = {};
  const b = { demand: 0, tourist: 0, rep: 0, cost: 0, minutes: 0, count: 0 };
  for (const p of posts || []) {
    const def = POST_TYPES[p.type];
    if (!def) continue;
    const n = seen[p.type] = (seen[p.type] || 0) + 1;
    const f = 0.5 ** (n - 1);
    b.demand += def.demand * f;
    b.tourist += def.tourist * f;
    b.rep += def.rep * f;
    b.cost += def.cost;
    b.minutes += def.minutes;
    b.count++;
  }
  b.demand = Math.min(b.demand, BOOST_CAP.demand);
  b.tourist = Math.min(b.tourist, BOOST_CAP.tourist);
  return b;
}

export const EMPTY_BOOST = Object.freeze({ demand: 0, tourist: 0, rep: 0, cost: 0, minutes: 0, count: 0 });

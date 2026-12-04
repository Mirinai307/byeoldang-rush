// Shop Agents: four deterministic, rule-based agents. No LLM, no randomness, no network.
// Each decision is appended to run.log as {agent, key, params}; the UI renders the "why" from i18n.
import { MENU, INGREDIENTS, ING_IDS, stageById } from './data.mjs';
import {
  forecast, needsFor, nightPortions, stockOf, totalUnits, buy, hire, setReserve, answerCall, assignOrder, explainOrder,
  logAgent, ACTIVE, queuePost, snsUnlocked, soldOutMenus, setLayout,
} from './engine.mjs';
import { approach, stationDistance, suggestLayout, layoutCost } from './grid.mjs';
import { nextStageId } from './plan.mjs';
import { POST_TYPES, computeBoost } from './sns.mjs';

export const MAX_RESERVE_SHARE = 0.4; // inventory agent never holds back more than 40% of a stock

const steps = (o) => MENU[o.menuId].steps;
const distCache = new Map();
function dist(layout, a, b) {
  const key = `${a}|${b}|${JSON.stringify(layout.stations)}|${JSON.stringify(layout.blocks)}`;
  if (!distCache.has(key)) distCache.set(key, stationDistance(layout, a, b));
  return distCache.get(key);
}

/** Estimated ticks to finish an order from now (work + cook + walking between stations). */
export function orderEffort(run, o) {
  const rest = steps(o).filter((_, i) => i >= o.step);
  let t = 0, prev = null;
  for (const st of rest) {
    t += st.work + Math.ceil((o.qty - 1) / 2) + st.cook;
    if (prev) t += dist(run.layout, prev, st.st);
    prev = st.st;
  }
  return t;
}
export function staffLoad(run, s) {
  let load = 0;
  for (const id of s.queue) { const o = run.orders.find((x) => x.id === id); if (o && ACTIVE.includes(o.state)) load += orderEffort(run, o); }
  if (s.cur) load += s.cur.work || 0;
  return load + s.answers.length * 3;
}
function bestStaff(run, station, limit = null) {
  let best = null, second = null;
  for (const s of run.staff) {
    const qlen = s.queue.filter((id) => { const o = run.orders.find((x) => x.id === id); return o && ACTIVE.includes(o.state); }).length;
    if (limit != null && qlen >= limit) continue;
    const ap = approach(run.layout, [s.x, s.y], station);
    const est = staffLoad(run, s) + (ap ? ap.length : 99);
    const c = { s, est };
    if (!best || est < best.est) { second = best; best = c; } else if (!second || est < second.est) second = c;
  }
  return best ? { staff: best.s, est: best.est, other: second ? second.est : null } : null;
}

/* ---------- Order agent (runs every tick) ---------- */
export function orderAgent(run, p) {
  const o = p.order;
  if (!o.enabled || (run.phase !== 'day' && run.phase !== 'night')) return;
  if (o.answerPhone && run.phase === 'day') {
    for (const c of run.calls.filter((x) => x.state === 'ringing')) {
      const b = bestStaff(run, 'phone');
      if (b && answerCall(run, b.staff.id, c.id)) logAgent(run, 'order', 'order.answer', { staff: b.staff.id + 1, left: c.expires - run.t, est: b.est });
    }
  }
  if (o.explainTourists) {
    for (const ord of run.orders) if (ord.tourist && !ord.explained && ord.channel === 'walk' && ACTIVE.includes(ord.state) && explainOrder(run, ord.id)) {
      logAgent(run, 'order', 'order.explain', { id: ord.id, menuId: ord.menuId });
    }
  }
  const rank = (c) => o.channelPriority.indexOf(c) < 0 ? 9 : o.channelPriority.indexOf(c);
  const pending = run.orders.filter((x) => x.state === 'new').sort((a, b) => {
    const ra = a.channel === 'ghost' ? 0 : rank(a.channel), rb = b.channel === 'ghost' ? 0 : rank(b.channel);
    return ra - rb || dl(run, a) - dl(run, b) || a.id - b.id;
  });
  for (const ord of pending) {
    const b = bestStaff(run, 'fridge', o.maxQueuePerStaff);
    if (!b) break;
    // Insert by deadline so the most urgent order is next in line (queue position is also the pick priority).
    const q = b.staff.queue.map((id) => run.orders.find((x) => x.id === id));
    let idx = q.findIndex((x) => x && x.state === 'queued' && dl(run, x) > dl(run, ord));
    if (idx < 0) idx = null;
    if (assignOrder(run, ord.id, b.staff.id, idx)) logAgent(run, 'order', 'order.route', { id: ord.id, channel: ord.channel, menuId: ord.menuId, staff: b.staff.id + 1, est: b.est, other: b.other, due: dl(run, ord) - run.t });
  }
  if (o.rebalance && run.staff.length > 1) {
    const idle = run.staff.find((s) => !s.cur && !s.answers.length && !s.queue.some((id) => ACTIVE.includes(run.orders.find((x) => x.id === id)?.state)));
    if (idle) {
      for (const s of run.staff) {
        if (s === idle) continue;
        const waiting = s.queue.filter((id) => run.orders.find((x) => x.id === id)?.state === 'queued');
        if (waiting.length >= 2) {
          const id = waiting[waiting.length - 1];
          if (assignOrder(run, id, idle.id)) logAgent(run, 'order', 'order.rebalance', { id, from: s.id + 1, to: idle.id + 1 });
          break;
        }
      }
    }
  }
}
const dl = (run, o) => (o.channel === 'delivery' ? o.riderAt : o.channel === 'phone' ? o.pickupAt : run.t + o.patienceLeft);

/* ---------- Inventory agent: sold-out alerts during the day ---------- */
export function inventoryAgentTick(run, p) {
  if (!p.inventory.enabled || (run.phase !== 'day' && run.phase !== 'night')) return;
  const mem = (run.mem ||= { sold: {} });
  for (const m of soldOutMenus(run)) {
    const k = `${run.shift}:${m}`;
    if (!mem.sold[k]) { mem.sold[k] = true; logAgent(run, 'inventory', 'inv.soldout', { menuId: m }); }
  }
}

export function agentTick(run) {
  const p = run.policy;
  if (!p) return;
  orderAgent(run, p);
  inventoryAgentTick(run, p);
}

/* ---------- Market + Inventory agents (run once when the market opens) ---------- */
export function marketAgents(run) {
  const p = run.policy;
  if (!p || run.phase !== 'market') return;
  const stage = stageById(run.stageId);
  const fc = forecast(stage, run.rep, run.boost);
  const nightNeed = {};
  if (p.inventory.enabled) {
    const n = needsFor(nightPortions(stage));
    for (const k of Object.keys(n)) nightNeed[k] = Math.ceil(n[k] * p.inventory.nightCoverPct / 100);
  }
  if (p.market.enabled && stage.market) {
    logAgent(run, 'market', 'market.forecast', { orders: Math.round(fc.orders), tourist: Math.round(fc.tourist * 100), rep: Math.round(run.rep * 10) / 10 });
    if (stage.hire && p.market.hireAboveOrders > 0 && fc.orders > p.market.hireAboveOrders) {
      hire(run, true);
      logAgent(run, 'market', 'market.hire', { orders: Math.round(fc.orders), limit: p.market.hireAboveOrders });
    }
    if (stage.rearrange && p.market.optimizeLayout) {
      const routes = Object.entries(fc.byMenu).map(([m, v]) => ({ seq: MENU[m].steps.map((s) => s.st), weight: v.orders }));
      routes.push({ seq: ['pack', 'phone'], weight: fc.orders * (stage.day.channels.phone || 0) });
      const before = Math.round(layoutCost(run.layout, routes) / Math.max(1, fc.orders));
      const next = suggestLayout(run.layout, routes);
      const after = Math.round(layoutCost(next, routes) / Math.max(1, fc.orders));
      if (after < before && setLayout(run, next)) logAgent(run, 'market', 'market.layout', { before, after });
    }
    const portions = {};
    for (const [m, v] of Object.entries(fc.byMenu)) portions[m] = v.portions * (1 + p.market.safetyPct / 100);
    const dayNeed = needsFor(portions);
    let budget = Math.floor(run.cash * p.market.budgetPct / 100);
    for (const pass of ['day', 'night']) {
      // Want list for this pass; if it does not fit the budget or storage, scale every ingredient by the same factor.
      const want = {};
      for (const ing of ING_IDS) {
        const target = Math.ceil((dayNeed[ing] || 0) + (pass === 'night' ? nightNeed[ing] || 0 : 0) - 1e-9);
        want[ing] = Math.max(0, target - stockOf(run, ing));
      }
      const cost = ING_IDS.reduce((s, i) => s + want[i] * INGREDIENTS[i].cost, 0);
      const units = ING_IDS.reduce((s, i) => s + want[i], 0);
      let f = 1, why = null;
      if (cost > budget) { f = budget / cost; why = 'budget'; }
      if (stage.cap != null && totalUnits(run) + units * f > stage.cap) { f = Math.min(f, Math.max(0, stage.cap - totalUnits(run)) / units); why = why === 'budget' ? 'budget' : 'cap'; }
      if (why) logAgent(run, 'market', 'market.limit', { why, pass, pct: Math.round(f * 100) });
      for (const ing of ING_IDS) {
        const n = f < 1 ? Math.floor(want[ing] * f) : want[ing];
        if (n > 0 && buy(run, ing, n)) { budget -= n * INGREDIENTS[ing].cost; logAgent(run, 'market', 'market.buy', { ing, qty: n, krw: n * INGREDIENTS[ing].cost, why: pass }); }
      }
    }
  }
  if (p.inventory.enabled) {
    for (const l of run.lots) {
      const left = INGREDIENTS[l.ing].shelf - l.age - 1;
      if (l.age >= 1 && left <= p.inventory.expiryAlertDays) logAgent(run, 'inventory', 'inv.expiring', { ing: l.ing, qty: l.qty, days: left });
    }
    if (run.lots.some((l) => l.age >= 1)) logAgent(run, 'inventory', 'inv.fifo', {});
    for (const [ing, need] of Object.entries(nightNeed)) {
      const r = Math.min(need, Math.floor(stockOf(run, ing) * MAX_RESERVE_SHARE));
      if (r > 0) { setReserve(run, ing, r); logAgent(run, 'inventory', 'inv.reserve', { ing, qty: r, need }); }
    }
  }
}

/* ---------- Promo agent (runs on the report screen; schedules tomorrow's posts) ---------- */
export function promoAgent(campaign, run) {
  const p = run.policy;
  if (!p || !p.promo.enabled || run.promoDone || run.phase !== 'report') return;
  run.promoDone = true;
  if (!snsUnlocked(campaign)) { logAgent(run, 'promo', 'promo.locked', {}); return; }
  const r = run.result;
  if (campaign.cash < p.promo.minCashKrw) { logAgent(run, 'promo', 'promo.skipCash', { cash: Math.round(campaign.cash), min: p.promo.minCashKrw }); return; }
  const stage = stageById(run.stageId);
  const menuId = stage.menu.includes('fishcake-tteokbokki') ? 'fishcake-tteokbokki' : 'original';
  const touristPct = r.served ? Math.round((100 * r.touristServed) / r.served) : 0;
  const plan = [];
  if (r.waste.expiredCost > 0) plan.push(['event', 'promo.reasonWaste', { krw: r.waste.expiredCost }]);
  if (touristPct < p.promo.touristTargetPct) plan.push(['english', 'promo.reasonTourist', { pct: touristPct, target: p.promo.touristTargetPct }]);
  plan.push(['photo', 'promo.reasonDemand', {}]);
  plan.push(['behind', 'promo.reasonFree', {}]);
  let left = p.promo.dailyBudgetKrw, n = 0;
  const taken = new Set();
  const next = stageById(nextStageId(campaign));
  for (const [type, key, params] of plan) {
    if (n >= p.promo.maxPostsPerDay) break;
    if (taken.has(type)) continue;
    const cost = POST_TYPES[type].cost;
    if (cost > left) continue;
    // Capacity guard: do not advertise what the next kitchen cannot serve.
    const expected = forecast(next, campaign.rep, computeBoost([...campaign.snsQueue, { type }])).orders;
    if (expected > next.capacity) { logAgent(run, 'promo', 'promo.skipCapacity', { type, orders: Math.round(expected), cap: next.capacity }); continue; }
    if (queuePost(campaign, type, menuId)) {
      taken.add(type); left -= cost; n++;
      logAgent(run, 'promo', 'promo.post', { type, menuId, cost, why: key, ...params });
    }
  }
  if (!n) logAgent(run, 'promo', 'promo.none', { budget: p.promo.dailyBudgetKrw });
}

export { computeBoost };

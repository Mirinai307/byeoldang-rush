// Pure, deterministic, tick-based game engine. No DOM, no Date, no Math.random.
import {
  DAY_TICKS, NIGHT_TICKS, START_MIN, RING_LIMIT, PHONE_ANSWER_TICKS, PHONE_PROMISE, PICKUP_GRACE, RIDER_LEAD,
  COMMISSION, WAGE_PER_DAY, GHOST_PRICE_MULT, EXPLAIN_BONUS, MENU, INGREDIENTS, STATIONS, GHOSTS, LAYOUTS, STAGES, stageById,
} from './data.mjs';
import { makeRng, hashSeed } from './rng.mjs';
import { approach, cloneLayout, moveStation as gridMove, stationDistance } from './grid.mjs';
import { computeBoost } from './sns.mjs';

export const clone = (o) => JSON.parse(JSON.stringify(o));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const ACTIVE = ['new', 'queued', 'working', 'cooking'];
export const FINAL = ['done', 'left', 'late', 'soldout', 'closed'];

/* ---------- campaign ---------- */
export function newCampaign(seed = 20261204) {
  return {
    v: 1, seed, day: 1, cash: 40000, rep: 3, stock: [], cleared: {}, snsQueue: [], layout: null,
    guideSeen: [], records: {}, attempts: {}, souls: 0,
  };
}
export const isUnlocked = (c, id) => id === 1 || !!c.cleared[id - 1];
export const snsUnlocked = (c) => !!c.cleared[1];
export const agentsUnlocked = (c) => !!c.cleared[2];
export const highestUnlocked = (c) => STAGES.filter((s) => isUnlocked(c, s.id)).length;

export function markGuide(c, id) { if (!c.guideSeen.includes(id)) c.guideSeen.push(id); }

export function queuePost(c, type, menuId = 'original') {
  const total = [...c.snsQueue, { type }].reduce((s, p) => s + computeBoost([p]).cost, 0);
  if (c.snsQueue.length >= 3 || total > c.cash) return false;
  c.snsQueue.push({ type, menuId });
  return true;
}
export function removePost(c, i) { c.snsQueue.splice(i, 1); }

/* ---------- demand ---------- */
export const demandMult = (rep, boost) => clamp(1 + 0.2 * (rep - 3), 0.6, 1.4) * (1 + (boost?.demand || 0));
const touristShare = (stage, boost) => clamp(stage.day.tourist + (boost?.tourist || 0), 0, 0.9);

function normalized(w) { const s = Object.values(w).reduce((a, b) => a + b, 0); const o = {}; for (const k of Object.keys(w)) o[k] = w[k] / s; return o; }

/** Expected demand (no randomness). Agents and Tomorrow's Plan use this. */
export function forecast(stage, rep, boost) {
  const count = stage.day.count * demandMult(rep, boost);
  const ts = touristShare(stage, boost);
  const w = {};
  for (const m of Object.keys(stage.day.menuW)) w[m] = stage.day.menuW[m] * (m === 'fishcake-tteokbokki' ? 1 + 0.5 * ts : 1);
  const nw = normalized(w);
  const byMenu = {};
  for (const m of Object.keys(nw)) {
    const avgQty = m === 'gimmari' ? 2 : 1 + 2 * ts * stage.day.group;
    byMenu[m] = { orders: count * nw[m], portions: count * nw[m] * avgQty };
  }
  return { orders: count, tourist: ts, byMenu };
}

/** Ingredient needs for portions of a menu map {menuId: portions}. */
export function needsFor(portions) {
  const out = {};
  for (const [m, n] of Object.entries(portions)) {
    for (const st of MENU[m].steps) for (const [ing, q] of Object.entries(st.use)) out[ing] = (out[ing] || 0) + q * n;
  }
  return out;
}

export function nightPortions(stage) {
  const nw = normalized(stage.night.menuW);
  const out = {};
  for (const m of Object.keys(nw)) out[m] = nw[m] * stage.night.count * 1.2;
  return out;
}

/* ---------- schedule ---------- */
const gauss = (rng) => (rng.next() + rng.next() + rng.next() - 1.5) * 2;
function dayTime(rng) {
  const r = rng.next();
  const at = r < 0.4 ? 80 + gauss(rng) * 35 : r < 0.75 ? 250 + gauss(rng) * 45 : 20 + rng.next() * 300;
  return clamp(Math.round(at), 2, DAY_TICKS - 35);
}
function qtyFor(menuId, tourist, group, rng) {
  if (menuId === 'gimmari') return 1 + rng.int(3);
  return tourist && rng.chance(group) ? 2 + rng.int(3) : 1;
}

export function makeSchedule(stage, seed, rep, boost) {
  const rng = makeRng(seed);
  const n = Math.round(stage.day.count * demandMult(rep, boost) * (0.92 + 0.16 * rng.next()));
  const ts = touristShare(stage, boost);
  const day = [];
  for (let i = 0; i < n; i++) {
    const at = dayTime(rng);
    const channel = rng.weighted(stage.day.channels);
    const tourist = rng.chance(ts);
    const w = { ...stage.day.menuW };
    if (tourist && w['fishcake-tteokbokki']) w['fishcake-tteokbokki'] *= 1.5;
    const menuId = rng.weighted(w);
    day.push({ at, channel, menuId, tourist, qty: qtyFor(menuId, tourist, stage.day.group, rng), i });
  }
  day.sort((a, b) => a.at - b.at || a.i - b.i);
  const nrng = makeRng(hashSeed(seed, 'night'));
  const night = [];
  for (let i = 0; i < stage.night.count; i++) {
    const at = clamp(Math.round(nrng.next() < 0.5 ? 8 + nrng.next() * (NIGHT_TICKS - 60) : 100 + gauss(nrng) * 20), 3, NIGHT_TICKS - 40);
    const ghost = nrng.weighted(stage.night.ghosts);
    const menuId = nrng.weighted(stage.night.menuW);
    night.push({ at, channel: 'ghost', ghost, menuId, tourist: false, qty: Math.min(GHOSTS[ghost].qty, menuId === 'gimmari' ? 3 : 2), i });
  }
  night.sort((a, b) => a.at - b.at || a.i - b.i);
  return { day, night };
}

/* ---------- run ---------- */
const newBucket = () => ({
  served: 0, revenue: 0, commission: 0, left: 0, soldOut: 0, missedCalls: 0, late: 0, cursed: 0, reviews: [],
  waits: { walk: [], phone: [], delivery: [], ghost: [] }, byChannel: { walk: { n: 0, rev: 0 }, phone: { n: 0, rev: 0 }, delivery: { n: 0, rev: 0 }, ghost: { n: 0, rev: 0 } },
});
const makeStaff = (id, layout) => ({ id, x: layout.start[id][0], y: layout.start[id][1], queue: [], answers: [], cur: null, walked: 0, busy: 0, idle: 0, answered: 0 });

export function createRun(campaign, stageId, opts = {}) {
  const stage = stageById(stageId);
  const seed = hashSeed(campaign.seed, stageId, 'run');
  const layout = cloneLayout(stage.rearrange && campaign.layout ? campaign.layout : LAYOUTS[stage.layout]);
  const boost = computeBoost(campaign.snsQueue);
  let lots = stage.market ? clone(campaign.stock) : [];
  for (const [ing, qty] of Object.entries(stage.startStock)) lots.push({ ing, qty, age: 0, cost: INGREDIENTS[ing].cost });
  const sched = makeSchedule(stage, seed, campaign.rep, boost);
  const stations = {};
  for (const id of Object.keys(STATIONS)) stations[id] = { slots: STATIONS[id].slots, used: 0, busy: 0, ticks: 0, waitSum: 0, pressure: 0 };
  return {
    v: 1, stageId, seed, phase: 'market', shift: 'day', t: 0,
    cash: Math.max(campaign.cash, stage.minCash), startCash: Math.max(campaign.cash, stage.minCash), rep: campaign.rep, boost,
    layout, staff: [makeStaff(0, layout)], hired: false, stations, lots, reserve: {}, bought: {},
    orders: [], calls: [], nextId: 1, nextCall: 1, sched: sched.day, nightSched: sched.night,
    stats: { day: newBucket(), night: newBucket(), cogs: 0, wasteCogs: 0, expiredCost: 0, expired: [], wages: 0, snsCost: 0, explained: 0 },
    log: [], feed: [], policy: opts.policy || null, dayResult: null, result: null, applied: false,
  };
}

const orderById = (run, id) => run.orders.find((o) => o.id === id);
const bucket = (run) => run.stats[run.shift];
const steps = (o) => MENU[o.menuId].steps;
const feed = (run, key, params = {}) => run.feed.push({ t: run.t, shift: run.shift, key, params });
export function logAgent(run, agent, key, params = {}) { run.log.push({ t: run.t, phase: run.phase, shift: run.shift, agent, key, params }); }

/* ---------- inventory ---------- */
export const stockOf = (run, ing) => run.lots.reduce((s, l) => (l.ing === ing ? s + l.qty : s), 0);
export const totalUnits = (run) => run.lots.reduce((s, l) => s + l.qty, 0);

function remainingSteps(o) { return steps(o).filter((_, i) => i > o.paid); }
function committed(run, exceptId = null) {
  const out = {};
  for (const o of run.orders) {
    if (!ACTIVE.includes(o.state) || o.id === exceptId) continue;
    for (const st of remainingSteps(o)) for (const [ing, q] of Object.entries(st.use)) out[ing] = (out[ing] || 0) + q * o.qty;
  }
  return out;
}
export function canMake(run, menuId, qty, exceptId = null) {
  const com = committed(run, exceptId);
  const needs = needsFor({ [menuId]: qty });
  for (const [ing, q] of Object.entries(needs)) {
    const res = run.shift === 'day' ? run.reserve[ing] || 0 : 0;
    if (stockOf(run, ing) - res - (com[ing] || 0) < q) return false;
  }
  return true;
}
export const soldOutMenus = (run) => Object.keys(MENU).filter((m) => stageById(run.stageId).menu.includes(m) && !canMake(run, m, 1));

function consume(run, ing, n) {
  if (stockOf(run, ing) < n) return null;
  const lots = run.lots.filter((l) => l.ing === ing).sort((a, b) => b.age - a.age); // FIFO: oldest first
  let left = n, cost = 0;
  for (const l of lots) {
    const take = Math.min(l.qty, left);
    l.qty -= take; left -= take; cost += take * l.cost;
    if (!left) break;
  }
  run.lots = run.lots.filter((l) => l.qty > 0);
  return cost;
}
function consumeStep(run, o, step) {
  for (const [ing, q] of Object.entries(step.use)) if (stockOf(run, ing) < q * o.qty) return false;
  for (const [ing, q] of Object.entries(step.use)) { const c = consume(run, ing, q * o.qty); run.stats.cogs += c; o.cost += c; }
  return true;
}

/* ---------- market actions ---------- */
export function buy(run, ing, delta) {
  if (run.phase !== 'market' || !INGREDIENTS[ing] || !Number.isInteger(delta) || delta === 0) return false;
  const stage = stageById(run.stageId);
  if (!stage.market) return false;
  const unit = INGREDIENTS[ing].cost;
  if (delta > 0) {
    if (unit * delta > run.cash) return false;
    if (stage.cap != null && totalUnits(run) + delta > stage.cap) return false;
    run.cash -= unit * delta;
    const lot = run.lots.find((l) => l.ing === ing && l.age === 0 && l.cost === unit);
    if (lot) lot.qty += delta; else run.lots.push({ ing, qty: delta, age: 0, cost: unit });
    run.bought[ing] = (run.bought[ing] || 0) + delta;
    return true;
  }
  const n = Math.min(-delta, run.bought[ing] || 0);
  if (!n) return false;
  const lot = run.lots.find((l) => l.ing === ing && l.age === 0 && l.cost === unit);
  if (!lot || lot.qty < n) return false;
  lot.qty -= n; run.lots = run.lots.filter((l) => l.qty > 0);
  run.cash += unit * n; run.bought[ing] -= n;
  return true;
}
export function setReserve(run, ing, qty) {
  if (run.phase !== 'market' || !INGREDIENTS[ing]) return false;
  run.reserve[ing] = Math.max(0, Math.floor(qty));
  return true;
}
export function hire(run, on) {
  const stage = stageById(run.stageId);
  if (run.phase !== 'market' || !stage.hire) return false;
  if (on && !run.hired) { run.staff.push(makeStaff(1, run.layout)); run.hired = true; }
  else if (!on && run.hired) { run.staff.pop(); run.hired = false; }
  return true;
}
export function moveStation(run, id, x, y) {
  if (run.phase !== 'market' || !stageById(run.stageId).rearrange) return false;
  return gridMove(run.layout, id, x, y);
}
export function setLayout(run, layout) {
  if (run.phase !== 'market' || !stageById(run.stageId).rearrange) return false;
  run.layout = cloneLayout(layout);
  return true;
}
export function resetMarket(run) {
  if (run.phase !== 'market') return;
  for (const ing of Object.keys(run.bought)) if (run.bought[ing] > 0) buy(run, ing, -run.bought[ing]);
  run.reserve = {}; run.bought = {};
  hire(run, false);
  run.log = [];
}

export function openShop(run) {
  if (run.phase !== 'market') return false;
  run.phase = 'day'; run.shift = 'day'; run.t = 0;
  run.cash -= run.boost.cost; run.stats.snsCost = run.boost.cost;
  if (run.boost.minutes > 0) run.staff[0].cur = { kind: 'delay', work: run.boost.minutes };
  feed(run, 'open');
  return true;
}

/* ---------- order creation ---------- */
function makeOrder(run, a, extra = {}) {
  const stage = stageById(run.stageId);
  const o = {
    id: run.nextId++, channel: a.channel, menuId: a.menuId, qty: a.qty, tourist: !!a.tourist, ghost: a.ghost || null,
    createdAt: run.t, state: 'new', step: 0, paid: -1, slot: null, cook: 0, staff: null, explained: false, cost: 0,
    patienceMax: 0, patienceLeft: 0, pickupAt: null, riderAt: null, readyAt: null, doneAt: null, waitTicks: null, ...extra,
  };
  if (a.channel === 'walk') o.patienceMax = o.patienceLeft = stage.day.patience;
  if (a.channel === 'ghost') o.patienceMax = o.patienceLeft = GHOSTS[a.ghost].patience;
  if (a.channel === 'delivery') o.riderAt = run.t + RIDER_LEAD + 4 * (a.qty - 1);
  return o;
}

function admit(run, o) {
  if (!canMake(run, o.menuId, o.qty)) {
    o.state = 'soldout'; run.orders.push(o);
    const b = bucket(run);
    if (o.channel === 'ghost') b.cursed++; else { b.soldOut++; addReview(run, o, 2, 'soldout'); }
    feed(run, 'soldout', { id: o.id, menuId: o.menuId });
    return false;
  }
  run.orders.push(o);
  feed(run, 'arrive', { id: o.id, channel: o.channel });
  return true;
}

function spawn(run, a) {
  if (a.channel === 'phone') {
    run.calls.push({ id: run.nextCall++, at: run.t, expires: run.t + RING_LIMIT, state: 'ringing', menuId: a.menuId, qty: a.qty, tourist: a.tourist });
    feed(run, 'ring');
    return;
  }
  admit(run, makeOrder(run, a));
}

/* ---------- reviews & results of an order ---------- */
function addReview(run, o, stars, reason) {
  if (o.channel === 'ghost') return;
  bucket(run).reviews.push({ stars, reason, channel: o.channel, tourist: o.tourist, t: run.t, shift: run.shift });
}
const price = (o) => MENU[o.menuId].priceKrw * o.qty;

function removeFromQueue(run, o) {
  for (const s of run.staff) s.queue = s.queue.filter((id) => id !== o.id);
}
function releaseSlot(run, o) {
  if (o.slot) { run.stations[o.slot].used = Math.max(0, run.stations[o.slot].used - 1); o.slot = null; }
}
function cancelOrder(run, o, state) {
  releaseSlot(run, o);
  for (const s of run.staff) if (s.cur && s.cur.kind === 'step' && s.cur.orderId === o.id) s.cur = null;
  removeFromQueue(run, o);
  if (o.cost > 0 && state !== 'done') run.stats.wasteCogs += o.cost;
  o.state = state; o.doneAt = run.t;
}

function serve(run, o, wait) {
  const b = bucket(run);
  const rev = o.channel === 'ghost' ? Math.floor(price(o) * GHOST_PRICE_MULT) : price(o);
  const commission = o.channel === 'delivery' ? Math.round(rev * COMMISSION) : 0;
  removeFromQueue(run, o); releaseSlot(run, o);
  o.state = 'done'; o.doneAt = run.t; o.waitTicks = wait;
  run.cash += rev - commission;
  b.served++; b.revenue += rev; b.commission += commission;
  b.byChannel[o.channel].n++; b.byChannel[o.channel].rev += rev;
  b.waits[o.channel].push(wait);
  if (o.channel === 'walk') { const r = wait / o.patienceMax; addReview(run, o, r <= 0.4 ? 5 : r <= 0.65 ? 4 : r <= 0.85 ? 3 : 2, r <= 0.65 ? 'fast' : 'slow'); }
  else if (o.channel === 'phone') addReview(run, o, wait <= 0 ? 5 : wait <= 3 ? 4 : wait <= 6 ? 3 : 2, wait <= 0 ? 'ontime' : 'slow');
  else if (o.channel === 'delivery') addReview(run, o, wait >= 5 ? 5 : 4, 'ontime');
  feed(run, o.channel === 'ghost' ? 'saved' : 'served', { id: o.id, rev });
}

function completeOrder(run, o) {
  releaseSlot(run, o);
  if (o.channel === 'walk' || o.channel === 'ghost') return serve(run, o, run.t - o.createdAt);
  o.state = 'ready'; o.readyAt = run.t;
  removeFromQueue(run, o);
  if (o.channel === 'phone' && run.t >= o.pickupAt) serve(run, o, run.t - o.pickupAt);
}

function failSoldOut(run, o) {
  cancelOrder(run, o, 'soldout');
  const b = bucket(run);
  if (o.channel === 'ghost') b.cursed++; else { b.soldOut++; addReview(run, o, 2, 'soldout'); }
  feed(run, 'soldout', { id: o.id, menuId: o.menuId });
}

/* ---------- player/agent actions ---------- */
export function assignOrder(run, orderId, staffId, index = null) {
  if (run.phase !== 'day' && run.phase !== 'night') return false;
  const o = orderById(run, orderId), s = run.staff.find((x) => x.id === staffId);
  if (!o || !s || (o.state !== 'new' && o.state !== 'queued')) return false;
  if (o.state === 'queued' && o.staff === staffId) return false;
  removeFromQueue(run, o);
  if (index == null || index >= s.queue.length) s.queue.push(o.id); else s.queue.splice(index, 0, o.id);
  o.state = 'queued'; o.staff = staffId;
  return true;
}
export function answerCall(run, staffId, callId) {
  const c = run.calls.find((x) => x.id === callId), s = run.staff.find((x) => x.id === staffId);
  if (!c || !s || c.state !== 'ringing' || (run.phase !== 'day')) return false;
  c.state = 'claimed'; s.answers.push(c.id);
  return true;
}
export function explainOrder(run, orderId) {
  const o = orderById(run, orderId);
  if (!o || !o.tourist || o.explained || !ACTIVE.includes(o.state) || o.channel !== 'walk') return false;
  o.explained = true; o.patienceLeft += EXPLAIN_BONUS; o.patienceMax += EXPLAIN_BONUS;
  run.stats.explained++;
  return true;
}

/* ---------- time ---------- */
export function orderDeadline(run, o) {
  if (o.channel === 'delivery') return o.riderAt;
  if (o.channel === 'phone') return o.pickupAt;
  return run.t + o.patienceLeft;
}

function staffAct(run, s) {
  // A ringing phone interrupts a walk that has not started working yet; the order goes back to the queue.
  if (s.cur && s.cur.kind === 'step' && s.cur.phase === 'walk' && s.answers.length) {
    const o = orderById(run, s.cur.orderId);
    if (o && o.state === 'working') { releaseSlot(run, o); o.state = 'queued'; }
    s.cur = null;
  }
  if (!s.cur) pickAction(run, s);
  const c = s.cur;
  if (!c) { s.idle++; return; }
  s.busy++;
  if (c.kind === 'delay') { if (--c.work <= 0) s.cur = null; return; }
  if (c.phase === 'walk') {
    if (c.path.length) { const [nx, ny] = c.path.shift(); s.x = nx; s.y = ny; s.walked++; }
    if (!c.path.length) c.phase = 'work';
    return;
  }
  if (c.kind === 'answer') {
    const call = run.calls.find((x) => x.id === c.callId);
    if (!call || call.state !== 'claimed') { s.cur = null; return; }
    if (--c.work > 0) return;
    call.state = 'done'; s.cur = null; s.answered++;
    const o = makeOrder(run, { channel: 'phone', menuId: call.menuId, qty: call.qty, tourist: call.tourist }, { pickupAt: run.t + PHONE_PROMISE + 2 * (call.qty - 1) });
    admit(run, o);
    return;
  }
  const o = orderById(run, c.orderId);
  if (!o || o.state !== 'working') { s.cur = null; return; }
  const step = steps(o)[o.step];
  if (!c.started) {
    c.started = true;
    if (!consumeStep(run, o, step)) { failSoldOut(run, o); s.cur = null; return; }
    o.paid = o.step;
  }
  if (--c.work > 0) return;
  s.cur = null;
  if (step.cook > 0) { o.state = 'cooking'; o.cook = step.cook; return; }
  releaseSlot(run, o);
  o.step++;
  if (o.step >= steps(o).length) completeOrder(run, o); else o.state = 'queued';
}

function pickAction(run, s) {
  while (s.answers.length) {
    const c = run.calls.find((x) => x.id === s.answers.shift());
    if (!c || c.state !== 'claimed') continue;
    const ap = approach(run.layout, [s.x, s.y], 'phone');
    if (!ap) continue;
    s.cur = { kind: 'answer', callId: c.id, phase: ap.path.length ? 'walk' : 'work', path: ap.path, work: PHONE_ANSWER_TICKS };
    return;
  }
  const pick = { best: null, score: Infinity, rank: 0 };
  for (const oid of s.queue) {
    const o = orderById(run, oid);
    if (!o || o.state !== 'queued') continue;
    const step = steps(o)[o.step], st = run.stations[step.st];
    if (st.used >= st.slots) continue;
    const ap = approach(run.layout, [s.x, s.y], step.st);
    if (!ap) continue;
    const score = ap.length + 3 * pick.rank; // nearest work first, but an older order wins unless another is 3+ tiles closer per place in line
    if (!pick.best || score < pick.score) { pick.best = { o, step, ap }; pick.score = score; }
    pick.rank++;
  }
  if (pick.best) {
    const { o, step, ap } = pick.best;
    run.stations[step.st].used++; o.slot = step.st; o.state = 'working';
    s.cur = { kind: 'step', orderId: o.id, phase: ap.path.length ? 'walk' : 'work', path: ap.path, work: step.work + Math.ceil((o.qty - 1) / 2), started: false };
  }
}

export function tick(run) {
  if (run.phase !== 'day' && run.phase !== 'night') return false;
  run.t++;
  const len = run.phase === 'day' ? DAY_TICKS : NIGHT_TICKS;
  const sched = run.phase === 'day' ? run.sched : run.nightSched;
  while (sched.length && sched[0].at <= run.t) spawn(run, sched.shift());
  // cooking progress
  for (const o of run.orders) {
    if (o.state !== 'cooking') continue;
    if (--o.cook > 0) continue;
    releaseSlot(run, o);
    o.step++;
    if (o.step >= steps(o).length) completeOrder(run, o); else o.state = 'queued';
  }
  // calls
  for (const c of run.calls) {
    if ((c.state === 'ringing' || c.state === 'claimed') && run.t > c.expires) {
      c.state = 'missed'; bucket(run).missedCalls++;
      addReview(run, { channel: 'phone', tourist: c.tourist }, 2, 'missed');
      feed(run, 'missed');
    }
  }
  for (const s of run.staff) staffAct(run, s);
  // deadlines
  for (const o of run.orders) {
    if (o.channel === 'delivery' && ACTIVE.concat('ready').includes(o.state) && run.t >= o.riderAt) {
      if (o.state === 'ready') serve(run, o, o.riderAt - o.readyAt);
      else { cancelOrder(run, o, 'late'); bucket(run).late++; addReview(run, o, 1, 'late'); feed(run, 'late', { id: o.id }); }
    } else if (o.channel === 'phone') {
      if (o.state === 'ready' && run.t >= o.pickupAt) serve(run, o, 0);
      else if (ACTIVE.includes(o.state) && run.t > o.pickupAt + PICKUP_GRACE) {
        cancelOrder(run, o, 'left'); bucket(run).left++; addReview(run, o, 1, 'slow'); feed(run, 'left', { id: o.id });
      }
    }
  }
  // patience
  for (const o of run.orders) {
    if ((o.channel !== 'walk' && o.channel !== 'ghost') || !ACTIVE.includes(o.state)) continue;
    if (--o.patienceLeft > 0) continue;
    cancelOrder(run, o, 'left');
    const b = bucket(run);
    if (o.channel === 'ghost') { b.cursed++; feed(run, 'cursed', { id: o.id }); }
    else { b.left++; addReview(run, o, 1, 'left'); feed(run, 'left', { id: o.id }); }
  }
  // station stats and bottleneck pressure
  for (const id of Object.keys(run.stations)) {
    const st = run.stations[id];
    st.ticks++;
    if (st.used > 0) st.busy++;
    let waiting = 0;
    if (st.used >= st.slots) for (const o of run.orders) if (o.state === 'queued' && steps(o)[o.step].st === id) waiting++;
    st.waitSum += waiting;
    st.pressure = st.pressure * 0.92 + waiting;
  }
  if (run.t >= len) endShift(run);
  return true;
}

export function cursedStation(run) {
  let best = null;
  for (const [id, st] of Object.entries(run.stations)) if (st.pressure >= 4 && (!best || st.pressure > run.stations[best].pressure)) best = id;
  return best;
}
export const dusk = (run) => (run.phase === 'market' ? 0 : run.shift === 'night' ? 1 : run.phase === 'sunset' ? 1 : run.t / DAY_TICKS);
export function clockMinutes(run) { return START_MIN + (run.shift === 'night' ? DAY_TICKS : 0) + run.t; }
export function clockText(run) { const m = clockMinutes(run) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; }

function closeOrders(run) {
  for (const c of run.calls) if (c.state === 'ringing' || c.state === 'claimed') c.state = 'dropped';
  for (const o of run.orders) {
    if (o.state === 'ready') { serve(run, o, 0); continue; }
    if (ACTIVE.includes(o.state)) {
      if (o.channel === 'ghost') bucket(run).cursed++;
      cancelOrder(run, o, 'closed');
    }
  }
  for (const s of run.staff) { s.queue = []; s.answers = []; s.cur = null; }
  for (const st of Object.values(run.stations)) st.used = 0;
  run.calls = [];
}

const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
export function dayRating(run) { const r = run.stats.day.reviews; return r.length ? avg(r.map((x) => x.stars)) : null; }

function endShift(run) {
  if (run.phase === 'day') {
    closeOrders(run);
    const stage = stageById(run.stageId), d = run.stats.day, rating = dayRating(run);
    const ok = { served: d.served >= stage.goal.served, revenue: d.revenue >= stage.goal.revenue, rating: stage.goal.rating <= 0 || (rating ?? 0) >= stage.goal.rating };
    run.dayResult = { cleared: ok.served && ok.revenue && ok.rating, ok, served: d.served, revenue: d.revenue, rating };
    run.phase = 'sunset';
    feed(run, 'sunset', { cleared: run.dayResult.cleared });
  } else if (run.phase === 'night') {
    closeOrders(run);
    finishRun(run);
  }
}

/** Called after the sunset card: go to night when the day goal was met, otherwise to the report. */
export function proceed(run) {
  if (run.phase !== 'sunset') return false;
  if (run.dayResult.cleared) {
    run.phase = 'night'; run.shift = 'night'; run.t = 0;
    run.calls = [];
    feed(run, 'night');
  } else finishRun(run);
  return true;
}

/** Skip remaining time (used by headless runs and "skip" button). */
export function finishRun(run) {
  if (run.phase === 'report') return;
  if (run.phase === 'day' || run.phase === 'night') closeOrders(run);
  const stage = stageById(run.stageId);
  for (const l of run.lots) l.age++;
  const keep = [];
  for (const l of run.lots) {
    if (l.age >= INGREDIENTS[l.ing].shelf) { run.stats.expiredCost += l.qty * l.cost; run.stats.expired.push({ ing: l.ing, qty: l.qty, cost: l.qty * l.cost }); } else keep.push(l);
  }
  run.lots = keep;
  if (run.hired) { run.stats.wages = WAGE_PER_DAY; run.cash -= WAGE_PER_DAY; }
  run.phase = 'report';
  run.result = summarize(run, stage);
}

/* ---------- report ---------- */
function summarize(run, stage) {
  const d = run.stats.day, n = run.stats.night;
  const rating = dayRating(run);
  const nightPlayed = !!run.dayResult?.cleared;
  const nightOk = nightPlayed && n.cursed < stage.night.curseLimit;
  const cleared = !!run.dayResult?.cleared && nightOk;
  const revenue = d.revenue + n.revenue, commission = d.commission + n.commission;
  const wasteCost = run.stats.expiredCost + run.stats.wasteCogs;
  const profit = revenue - commission - run.stats.cogs - run.stats.expiredCost - run.stats.wages - run.stats.snsCost;
  const staff = run.staff.map((s) => ({ id: s.id, walked: s.walked, busyPct: Math.round((100 * s.busy) / Math.max(1, s.busy + s.idle)), idlePct: Math.round((100 * s.idle) / Math.max(1, s.busy + s.idle)), answered: s.answered }));
  const stations = Object.keys(STATIONS).filter((id) => id !== 'fridge').map((id) => {
    const st = run.stations[id];
    return { id, busyPct: Math.round((100 * st.busy) / Math.max(1, st.ticks)), idlePct: 100 - Math.round((100 * st.busy) / Math.max(1, st.ticks)), blocked: st.waitSum };
  });
  const bottleneck = stations.filter((s) => s.id !== 'phone').sort((a, b) => b.blocked - a.blocked || (a.id < b.id ? -1 : 1))[0];
  const repAfter = clamp((rating == null ? run.rep : 0.7 * run.rep + 0.3 * rating) + run.boost.rep, 1, 5);
  const result = {
    stageId: run.stageId, mode: run.policy ? 'agent' : 'manual', cleared, dayCleared: !!run.dayResult?.cleared, nightPlayed, nightOk,
    day: run.dayResult, goal: stage.goal, served: d.served, revenue, commission, left: d.left, soldOut: d.soldOut, missedCalls: d.missedCalls, late: d.late,
    rating, avgWait: { walk: avg(d.waits.walk), phone: avg(d.waits.phone), delivery: avg(d.waits.delivery), ghost: avg(n.waits.ghost) },
    byChannel: d.byChannel, staff, stations, bottleneck: bottleneck && bottleneck.blocked > 0 ? bottleneck.id : null,
    waste: { expiredCost: run.stats.expiredCost, cancelledCost: run.stats.wasteCogs, total: wasteCost, items: run.stats.expired },
    cogs: run.stats.cogs, wages: run.stats.wages, snsCost: run.stats.snsCost, profit, cash: run.cash, cashDelta: run.cash - run.startCash,
    souls: n.served, cursed: n.cursed, curseLimit: stage.night.curseLimit, explained: run.stats.explained,
    repBefore: run.rep, repAfter, reviews: d.reviews.length, touristServed: run.orders.filter((o) => o.tourist && o.state === 'done').length,
    walkTotal: run.staff.reduce((s, x) => s + x.walked, 0), decisions: run.log.length,
  };
  result.lesson = pickLesson(result, stage);
  return result;
}

function pickLesson(r, stage) {
  if (r.dayCleared && !r.nightOk) return { key: 'lesson.reserve', params: { n: r.cursed } };
  if (r.waste.expiredCost > 0 && r.waste.expiredCost >= 0.1 * Math.max(1, r.revenue)) return { key: 'lesson.waste', params: { krw: r.waste.expiredCost } };
  if (r.soldOut >= 2) return { key: 'lesson.soldout', params: { n: r.soldOut } };
  if (r.missedCalls + r.late >= 2) return { key: 'lesson.channels', params: { calls: r.missedCalls, late: r.late } };
  if (r.staff.length > 1 && Math.max(...r.staff.map((s) => s.walked)) >= 1.6 * Math.max(1, Math.min(...r.staff.map((s) => s.walked)))) return { key: 'lesson.balance', params: {} };
  if (stage.rearrange && r.walkTotal > 60 * r.staff.length) return { key: 'lesson.walk', params: { tiles: r.walkTotal } };
  if (r.bottleneck && r.stations.find((s) => s.id === r.bottleneck).blocked >= 20) return { key: 'lesson.bottleneck', params: { station: r.bottleneck } };
  if (r.left >= 3) return { key: 'lesson.patience', params: { n: r.left } };
  return { key: `lesson.stage${stage.id}`, params: {} };
}

/** Commit a finished run to the campaign (cash/reputation/stock carry across stages). */
export function applyResult(campaign, run) {
  if (run.phase !== 'report' || run.applied) return false;
  run.applied = true;
  const r = run.result, stage = stageById(run.stageId);
  campaign.day++;
  campaign.snsQueue = [];
  campaign.attempts[run.stageId] = (campaign.attempts[run.stageId] || 0) + 1;
  if (stage.rearrange) campaign.layout = clone(run.layout);
  const rec = (campaign.records[run.stageId] ||= {});
  rec[r.mode] = { profit: r.profit, served: r.served, revenue: r.revenue, rating: r.rating, waste: r.waste.total, souls: r.souls, cursed: r.cursed, walkTotal: r.walkTotal, cleared: r.cleared, left: r.left, soldOut: r.soldOut };
  if (r.cleared) {
    campaign.cash = run.cash; campaign.rep = r.repAfter; campaign.stock = clone(run.lots);
    campaign.cleared[run.stageId] = true; campaign.souls += r.souls;
  }
  return true;
}

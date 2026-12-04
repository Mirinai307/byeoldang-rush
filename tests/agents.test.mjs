import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  newCampaign, createRun, openShop, tick, assignOrder, stockOf, totalUnits, applyResult, hire, setReserve, snsUnlocked, forecast, ACTIVE,
} from '../src/game/engine.mjs';
import { beginStage, step, playHeadless, shadowCompare, makeDemoCampaign, setRunPolicy } from '../src/game/runner.mjs';
import { marketAgents, promoAgent, orderAgent, MAX_RESERVE_SHARE } from '../src/game/agents.mjs';
import {
  DEFAULT_POLICY, BASELINE_POLICY, POLICY_SCHEMA, validatePolicy, anyAgentOn, policyToJson,
} from '../src/game/policy/schema.mjs';
import { STAGES, INGREDIENTS, MENU, stageById } from '../src/game/data.mjs';
import { routeLength } from '../src/game/grid.mjs';
import { buildPlan, planToText } from '../src/game/plan.mjs';

const clone = (o) => JSON.parse(JSON.stringify(o));
let n = 0;
const inject = (run, channel, menuId = 'original', extra = {}) => run.sched.push({ at: run.t + 1, channel, menuId, qty: 1, tourist: false, i: n++, ...extra });
function stage3Run(policy) {
  const c = newCampaign(); c.cleared = { 1: true, 2: true };
  const run = beginStage(c, 3, policy);
  openShop(run); run.sched = [];
  return run;
}

/* ---------- policy ---------- */
test('policy: defaults validate, schema is plain JSON, round trip is lossless', () => {
  const v = validatePolicy(DEFAULT_POLICY);
  assert.ok(v.ok, v.errors.join('; '));
  assert.deepEqual(v.policy, DEFAULT_POLICY);
  assert.deepEqual(JSON.parse(JSON.stringify(POLICY_SCHEMA)), POLICY_SCHEMA);
  assert.deepEqual(validatePolicy(JSON.parse(policyToJson(BASELINE_POLICY))).policy, BASELINE_POLICY);
  assert.deepEqual(Object.keys(POLICY_SCHEMA.properties), ['version', 'order', 'market', 'inventory', 'promo']);
});

test('policy: bad input is reported, numbers are clamped, missing keys get defaults', () => {
  const p = clone(DEFAULT_POLICY);
  p.market.safetyPct = 500; p.market.budgetPct = -5; p.order.maxQueuePerStaff = 2.6;
  p.order.channelPriority = ['walk', 'walk', 'phone']; p.promo.enabled = 'yes'; p.extra = 1;
  const v = validatePolicy(p);
  assert.equal(v.ok, false);
  assert.ok(v.errors.some((e) => e.includes('channelPriority')));
  assert.ok(v.errors.some((e) => e.includes('promo.enabled')));
  assert.ok(v.errors.some((e) => e.includes('extra: unknown')));
  assert.equal(v.policy.market.safetyPct, 100);
  assert.equal(v.policy.market.budgetPct, 10);
  assert.equal(v.policy.order.maxQueuePerStaff, 3);
  assert.deepEqual(v.policy.order.channelPriority, DEFAULT_POLICY.order.channelPriority);
  const partial = validatePolicy({ version: 1, market: { safetyPct: 30 } });
  assert.equal(partial.policy.market.safetyPct, 30);
  assert.equal(partial.policy.market.budgetPct, DEFAULT_POLICY.market.budgetPct);
  assert.equal(validatePolicy(null).ok, false);
  assert.equal(anyAgentOn(null), false);
  assert.equal(anyAgentOn(DEFAULT_POLICY), true);
  assert.equal(anyAgentOn(JSON.parse(policyToJson({ ...DEFAULT_POLICY, order: { ...DEFAULT_POLICY.order, enabled: false }, market: { ...DEFAULT_POLICY.market, enabled: false }, inventory: { ...DEFAULT_POLICY.inventory, enabled: false }, promo: { ...DEFAULT_POLICY.promo, enabled: false } }))), false);
});

test('policy determinism: same policy, same seed -> identical decision log and result', () => {
  const c = makeDemoCampaign();
  const a = playHeadless(c, 3, DEFAULT_POLICY), b = playHeadless(c, 3, clone(DEFAULT_POLICY));
  assert.deepEqual(a.run.log, b.run.log);
  assert.deepEqual(a.result, b.result);
  assert.ok(a.run.log.length > 20);
  const other = playHeadless(c, 3, { ...DEFAULT_POLICY, market: { ...DEFAULT_POLICY.market, safetyPct: 60 } });
  assert.notDeepEqual(other.run.log, a.run.log);
});

/* ---------- Order agent ---------- */
test('order agent: channel priority decides routing (delivery first vs walk first)', () => {
  for (const [priority, firstChannel] of [[['delivery', 'phone', 'walk'], 'delivery'], [['walk', 'phone', 'delivery'], 'walk']]) {
    const pol = clone(DEFAULT_POLICY);
    pol.order.channelPriority = priority; pol.order.maxQueuePerStaff = 1; pol.market.enabled = false; pol.inventory.enabled = false;
    const run = stage3Run(pol);
    run.lots = [{ ing: 'riceCake', qty: 20, age: 0, cost: 500 }, { ing: 'sauce', qty: 10, age: 0, cost: 300 }, { ing: 'box', qty: 20, age: 0, cost: 100 }];
    inject(run, 'walk'); inject(run, 'delivery');
    step(run); step(run);
    const first = run.orders.find((o) => o.id === run.staff[0].queue[0]);
    assert.equal(first.channel, firstChannel);
    assert.equal(run.staff[0].queue.length, 1, 'maxQueuePerStaff = 1');
    const entry = run.log.find((e) => e.key === 'order.route');
    assert.ok(entry && entry.params.staff === 1 && 'est' in entry.params, 'log explains the routing');
  }
});

test('order agent: answers ringing phone within the time limit; disabled flag leaves it ringing', () => {
  const on = stage3Run(DEFAULT_POLICY);
  inject(on, 'phone');
  step(on); step(on);
  assert.ok(on.calls[0].state === 'claimed' || on.calls[0].state === 'done');
  assert.ok(on.log.some((e) => e.key === 'order.answer'));
  const pol = clone(DEFAULT_POLICY); pol.order.answerPhone = false;
  const off = stage3Run(pol);
  inject(off, 'phone');
  for (let i = 0; i < 20; i++) step(off);
  assert.equal(off.calls[0].state, 'missed');
});

test('order agent: explains tourists, and does nothing when the agent is off', () => {
  const run = stage3Run(DEFAULT_POLICY);
  inject(run, 'walk', 'original', { tourist: true });
  step(run); step(run);
  assert.equal(run.orders[0].explained, true);
  assert.ok(run.log.some((e) => e.key === 'order.explain'));
  const pol = clone(DEFAULT_POLICY); pol.order.enabled = false;
  const off = stage3Run(pol);
  inject(off, 'walk');
  for (let i = 0; i < 5; i++) step(off);
  assert.equal(off.orders[0].state, 'new');
});

test('order agent: rebalance moves a waiting order from a busy cook to an idle cook', () => {
  const c = newCampaign(); c.cleared = { 1: true, 2: true, 3: true };
  const pol = clone(DEFAULT_POLICY); pol.market.enabled = false; pol.inventory.enabled = false;
  const run = beginStage(c, 4, pol);
  hire(run, true);
  run.lots = [{ ing: 'riceCake', qty: 30, age: 0, cost: 500 }, { ing: 'sauce', qty: 15, age: 0, cost: 300 }, { ing: 'box', qty: 30, age: 0, cost: 100 }];
  openShop(run); run.sched = [];
  for (let i = 0; i < 3; i++) inject(run, 'walk');
  tick(run); tick(run); tick(run);
  for (const o of run.orders) assignOrder(run, o.id, 0);
  run.staff[0].cur = { kind: 'delay', work: 50 };
  orderAgent(run, run.policy);
  assert.ok(run.staff[1].queue.length >= 1);
  assert.ok(run.log.some((e) => e.key === 'order.rebalance'));
});

/* ---------- Market agent ---------- */
test('market agent: buys to forecast + safety within the budget share, never above the cap', () => {
  const c = makeDemoCampaign(); c.snsQueue = [];
  const run = beginStage(c, 3, DEFAULT_POLICY);
  const spent = run.startCash - run.cash;
  assert.ok(spent > 0);
  assert.ok(spent <= Math.floor(run.startCash * DEFAULT_POLICY.market.budgetPct / 100));
  assert.ok(totalUnits(run) <= stageById(3).cap);
  const fc = forecast(stageById(3), run.rep, run.boost);
  assert.ok(stockOf(run, 'riceCake') >= Math.floor(fc.byMenu.original.portions * 2), 'covers forecast');
  assert.ok(run.log.some((e) => e.key === 'market.forecast'));
  assert.ok(run.log.filter((e) => e.key === 'market.buy').every((e) => e.params.qty > 0 && e.params.krw > 0));
  const none = beginStage(c, 3, { ...DEFAULT_POLICY, market: { ...DEFAULT_POLICY.market, enabled: false } });
  assert.equal(totalUnits(none), 0, 'disabled market agent buys nothing');
});

test('market agent: safety margin and budget are tunable numbers', () => {
  const c = makeDemoCampaign(); c.snsQueue = [];
  const lo = beginStage(c, 3, { ...DEFAULT_POLICY, market: { ...DEFAULT_POLICY.market, safetyPct: 0 }, inventory: { ...DEFAULT_POLICY.inventory, enabled: false } });
  const hi = beginStage(c, 3, { ...DEFAULT_POLICY, market: { ...DEFAULT_POLICY.market, safetyPct: 50 }, inventory: { ...DEFAULT_POLICY.inventory, enabled: false } });
  assert.ok(stockOf(hi, 'riceCake') > stockOf(lo, 'riceCake'));
  const poor = beginStage(c, 3, { ...DEFAULT_POLICY, market: { ...DEFAULT_POLICY.market, budgetPct: 10 } });
  assert.ok(poor.startCash - poor.cash <= Math.floor(poor.startCash * 0.1));
  assert.ok(poor.log.some((e) => e.key === 'market.limit' && e.params.why === 'budget'));
});

test('market agent: hires above the forecast threshold and rearranges the kitchen to shorten routes (stage 4)', () => {
  const c = newCampaign(); c.cleared = { 1: true, 2: true, 3: true };
  const base = createRun(c, 4);
  const seq = MENU['fishcake-tteokbokki'].steps.map((s) => s.st);
  const before = routeLength(base.layout, seq);
  const run = beginStage(c, 4, DEFAULT_POLICY);
  assert.equal(run.staff.length, 2);
  assert.ok(run.log.some((e) => e.key === 'market.hire'));
  assert.ok(routeLength(run.layout, seq) < before);
  const lay = run.log.find((e) => e.key === 'market.layout');
  assert.ok(lay && lay.params.after < lay.params.before);
  const manual = beginStage(c, 4, { ...DEFAULT_POLICY, market: { ...DEFAULT_POLICY.market, hireAboveOrders: 0, optimizeLayout: false } });
  assert.equal(manual.staff.length, 1);
  assert.deepEqual(manual.layout, base.layout);
});

/* ---------- Inventory agent ---------- */
test('inventory agent: holds a night reserve (never over 40% of stock) that keeps day orders away from it', () => {
  const c = makeDemoCampaign(); c.snsQueue = [];
  const run = beginStage(c, 3, DEFAULT_POLICY);
  const keys = Object.keys(run.reserve);
  assert.ok(keys.length > 0);
  for (const k of keys) assert.ok(run.reserve[k] <= Math.floor(stockOf(run, k) * MAX_RESERVE_SHARE));
  assert.ok(run.log.some((e) => e.key === 'inv.reserve'));
  const noCover = beginStage(c, 3, { ...DEFAULT_POLICY, inventory: { ...DEFAULT_POLICY.inventory, nightCoverPct: 0 } });
  assert.deepEqual(noCover.reserve, {});
  const off = beginStage(c, 3, { ...DEFAULT_POLICY, inventory: { ...DEFAULT_POLICY.inventory, enabled: false } });
  assert.deepEqual(off.reserve, {});
});

test('inventory agent: warns about expiring carried stock and about sold-out menus', () => {
  const c = makeDemoCampaign(); c.snsQueue = [];
  c.stock = [{ ing: 'riceCake', qty: 7, age: 1, cost: 500 }];
  const run = beginStage(c, 3, DEFAULT_POLICY);
  const alert = run.log.find((e) => e.key === 'inv.expiring');
  assert.ok(alert && alert.params.ing === 'riceCake' && alert.params.days === 0);
  assert.ok(run.log.some((e) => e.key === 'inv.fifo'));
  const so = stage3Run(DEFAULT_POLICY);
  so.lots = [];
  step(so);
  assert.ok(so.log.some((e) => e.key === 'inv.soldout'));
});

test('FIFO: carried (older) stock is used before fresh stock during the day', () => {
  const c = makeDemoCampaign(); c.snsQueue = [];
  c.stock = [{ ing: 'riceCake', qty: 4, age: 1, cost: 500 }];
  const pol = clone(DEFAULT_POLICY); pol.market.enabled = false; pol.inventory.enabled = false;
  const run = beginStage(c, 3, pol);
  run.lots.push({ ing: 'riceCake', qty: 10, age: 0, cost: 500 }, { ing: 'sauce', qty: 5, age: 0, cost: 300 }, { ing: 'box', qty: 5, age: 0, cost: 100 });
  openShop(run); run.sched = [];
  inject(run, 'walk');
  for (let i = 0; i < 40; i++) step(run);
  assert.equal(run.lots.find((l) => l.ing === 'riceCake' && l.age === 1).qty, 2);
  assert.equal(run.lots.find((l) => l.ing === 'riceCake' && l.age === 0).qty, 10);
});

/* ---------- Promo agent ---------- */
function reportRun(campaign, mut = () => {}) {
  const out = playHeadless(campaign, 3, DEFAULT_POLICY);
  const run = out.run;
  mut(run);
  return { out, run };
}

test('promo agent: drafts posts by rule within budget and post count; skips when cash is low', () => {
  const c = makeDemoCampaign();
  const { campaign, run } = playHeadless(c, 3, DEFAULT_POLICY);
  assert.ok(snsUnlocked(campaign));
  const posts = campaign.snsQueue;
  assert.ok(posts.length >= 1 && posts.length <= DEFAULT_POLICY.promo.maxPostsPerDay);
  const cost = posts.reduce((s, p) => s + ({ photo: 3000, event: 8000, behind: 0, english: 2000 }[p.type]), 0);
  assert.ok(cost <= DEFAULT_POLICY.promo.dailyBudgetKrw);
  const logged = run.log.filter((e) => e.key === 'promo.post');
  assert.equal(logged.length, posts.length);
  assert.ok(logged.every((e) => e.params.why.startsWith('promo.reason')));

  const tight = clone(DEFAULT_POLICY); tight.promo.dailyBudgetKrw = 0;
  const free = playHeadless(c, 3, tight).campaign.snsQueue;
  assert.ok(free.every((p) => p.type === 'behind'), 'only the free post fits a zero budget');

  const poor = clone(DEFAULT_POLICY); poor.promo.minCashKrw = 10_000_000;
  const o2 = playHeadless(c, 3, poor);
  assert.deepEqual(o2.campaign.snsQueue, []);
  assert.ok(o2.run.log.some((e) => e.key === 'promo.skipCash'));
});

test('promo agent: tourist share below target -> English post; waste -> event post', () => {
  const c = makeDemoCampaign();
  const mk = (served, touristServed, expiredCost) => {
    const camp = clone(c); camp.snsQueue = [];
    const run = { policy: { ...DEFAULT_POLICY, promo: { ...DEFAULT_POLICY.promo, dailyBudgetKrw: 30000, maxPostsPerDay: 3 } }, phase: 'report', t: 0, shift: 'night', log: [], stageId: 3, result: { served, touristServed, waste: { expiredCost } } };
    promoAgent(camp, run);
    return camp.snsQueue.map((p) => p.type);
  };
  assert.ok(mk(10, 1, 0).includes('english'));
  assert.ok(!mk(10, 8, 0).includes('english'));
  assert.equal(mk(10, 8, 0)[0], 'photo');
  assert.equal(mk(10, 5, 4000)[0], 'event');
  const locked = newCampaign();
  const run2 = { policy: DEFAULT_POLICY, phase: 'report', t: 0, shift: 'night', log: [], stageId: 3, result: { served: 1, touristServed: 0, waste: { expiredCost: 0 } } };
  promoAgent(locked, run2);
  assert.deepEqual(locked.snsQueue, []);
});

test('SNS demand effect: the posts the agent scheduled raise the next day\'s customers', () => {
  const c = makeDemoCampaign(); c.snsQueue = [];
  const after = playHeadless(c, 3, DEFAULT_POLICY).campaign;
  assert.ok(after.snsQueue.length > 0);
  const withPosts = createRun(after, 3);
  const noPosts = createRun({ ...clone(after), snsQueue: [] }, 3);
  assert.ok(withPosts.boost.demand > 0 && withPosts.boost.tourist >= 0);
  assert.ok(forecast(stageById(3), withPosts.rep, withPosts.boost).orders > forecast(stageById(3), noPosts.rep, noPosts.boost).orders);
  assert.ok(withPosts.sched.length >= noPosts.sched.length);
});

/* ---------- end to end ---------- */
test('manual vs agent: shadow comparison uses the same seed and returns the other mode', () => {
  const c = makeDemoCampaign();
  const manual = beginStage(c, 3, null);
  openShop(manual);
  for (let i = 0; i < 400 && manual.phase === 'day'; i++) tick(manual);
  const cmp = shadowCompare(manual, DEFAULT_POLICY);
  assert.equal(cmp.mode, 'agent');
  assert.equal(cmp.result.mode, 'agent');
  assert.ok(cmp.result.revenue > 0);
  const agentRun = playHeadless(c, 3, DEFAULT_POLICY).run;
  const cmp2 = shadowCompare(agentRun, DEFAULT_POLICY);
  assert.equal(cmp2.mode, 'baseline');
  assert.equal(cmp2.result.mode, 'agent', 'baseline is still an agent policy, with weak numbers');
  assert.ok(agentRun.result.profit > cmp2.result.profit || agentRun.result.cleared !== cmp2.result.cleared, 'agents beat the baseline policy on the same day');
});

test('agents clear all five stages from a new game; the baseline policy fails somewhere; doing nothing fails stage 1', () => {
  let c = newCampaign();
  for (let s = 1; s <= 5; s++) {
    const out = playHeadless(c, s, DEFAULT_POLICY);
    assert.equal(out.result.cleared, true, `stage ${s} should be clearable by the agents`);
    c = out.campaign;
  }
  assert.equal(Object.keys(c.cleared).length, 5);
  let b = newCampaign(), failed = 0;
  for (let s = 1; s <= 5; s++) { const o = playHeadless(b, s, BASELINE_POLICY); if (!o.result.cleared) failed++; if (o.result.cleared) b = o.campaign; }
  assert.ok(failed >= 1);
  assert.equal(playHeadless(newCampaign(), 1, null).result.cleared, false);
});

test('demo campaign: stage 3 with agents plays day -> night -> report', () => {
  const out = playHeadless(makeDemoCampaign(), 3, DEFAULT_POLICY);
  assert.equal(out.result.dayCleared, true);
  assert.equal(out.result.nightPlayed, true);
  assert.ok(out.result.souls > 0);
  assert.ok(out.run.log.length > 15);
});

test('switching autopilot in the market refunds purchases and resets the log', () => {
  const c = makeDemoCampaign(); c.snsQueue = [];
  const run = beginStage(c, 3, DEFAULT_POLICY);
  assert.ok(run.cash < run.startCash);
  setRunPolicy(run, null);
  assert.equal(run.cash, run.startCash);
  assert.equal(totalUnits(run), 0);
  assert.equal(run.policy, null);
  setRunPolicy(run, DEFAULT_POLICY);
  assert.ok(run.cash < run.startCash);
});

test("Tomorrow's Plan: shopping list, prep, post drafts in both languages, staffing; JSON-safe", () => {
  const c = makeDemoCampaign();
  const out = playHeadless(c, 3, DEFAULT_POLICY);
  const plan = buildPlan(out.campaign, DEFAULT_POLICY);
  assert.equal(plan.kind, 'tomorrows-plan');
  assert.equal(plan.stage, 4);
  assert.ok(plan.shopping.length > 0 && plan.shopping.every((s) => s.buy > 0 && s.estimatedCostKrw > 0));
  assert.ok(plan.prep.length === 3 && plan.prep.every((p) => p.portions > 0));
  assert.ok(plan.bunstagram.length >= 1 && plan.bunstagram.every((p) => p.captionEn && p.captionKo && p.captionKo !== p.captionEn));
  assert.ok(plan.staffing.length >= 1);
  assert.match(plan.disclaimer, /demo assumption/);
  assert.deepEqual(JSON.parse(JSON.stringify(plan)), plan);
  assert.match(planToText(plan, 'en'), /Shopping list/);
  assert.match(planToText(plan, 'ko'), /장보기 목록/);
  assert.ok(!JSON.stringify(plan).match(/phone number|address|@/i), 'no personal data');
  void ACTIVE; void INGREDIENTS; void STAGES; void reportRun; void marketAgents; void setReserve; void applyResult;
});

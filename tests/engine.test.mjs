import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  newCampaign, createRun, openShop, tick, proceed, assignOrder, answerCall, explainOrder, applyResult, isUnlocked, stockOf,
  canMake, buy, hire, moveStation, cursedStation, forecast, demandMult, queuePost, snsUnlocked, agentsUnlocked, clockText, dusk,
} from '../src/game/engine.mjs';
import { playHeadless } from '../src/game/runner.mjs';
import { approach, routeLength } from '../src/game/grid.mjs';
import { DEFAULT_POLICY } from '../src/game/policy/schema.mjs';
import { RING_LIMIT, RIDER_LEAD, STAGES, COMMISSION, DAY_TICKS, NIGHT_TICKS, MENU } from '../src/game/data.mjs';
import { computeBoost, BOOST_CAP } from '../src/game/sns.mjs';

function setup(stageId = 1, campaign = newCampaign()) {
  const run = createRun(campaign, stageId);
  run.sched = []; run.nightSched = [];
  if (run.phase === 'market') openShop(run);
  return run;
}
let seq = 0;
function arrive(run, channel, menuId = 'original', extra = {}) {
  run.sched.push({ at: run.t + 1, channel, menuId, qty: 1, tourist: false, i: seq++, ...extra });
  tick(run);
  return run.orders.at(-1);
}
const runUntil = (run, fn, max = 400) => { for (let i = 0; i < max && !fn(); i++) tick(run); return fn(); };

test('staff walk time equals BFS route length (1 tile per tick)', () => {
  const run = setup();
  const o = arrive(run, 'walk');
  const s = run.staff[0];
  const ap = approach(run.layout, [s.x, s.y], 'fridge');
  assert.ok(ap.length > 0);
  assert.ok(assignOrder(run, o.id, 0));
  for (let i = 1; i < ap.length; i++) { tick(run); assert.notDeepEqual([s.x, s.y], ap.target, `arrived too early at tick ${i}`); }
  tick(run);
  assert.deepEqual([s.x, s.y], ap.target);
  assert.equal(s.walked, ap.length);
});

test('recipe flows fridge -> heat -> pack; cooking holds a slot but frees the staff', () => {
  const run = setup();
  const o = arrive(run, 'walk');
  assignOrder(run, o.id, 0);
  const visited = [];
  let sawFreeStaffWhileCooking = false;
  for (let i = 0; i < 80 && o.state !== 'done'; i++) {
    tick(run);
    const cur = run.staff[0].cur;
    if (cur && cur.kind === 'step' && !visited.includes(cur.orderId + ':' + o.step)) visited.push(cur.orderId + ':' + o.step);
    if (o.state === 'cooking') {
      assert.equal(run.stations.heat.used, 1);
      if (!run.staff[0].cur) sawFreeStaffWhileCooking = true;
    }
  }
  assert.equal(o.state, 'done');
  assert.ok(sawFreeStaffWhileCooking);
  assert.deepEqual(visited, ['1:0', '1:1', '1:2']);
  assert.equal(run.stations.heat.used, 0);
  assert.equal(run.stats.day.served, 1);
  assert.equal(run.stats.day.revenue, 5000);
});

test('multi-station recipe: fishcake tteokbokki uses heat then fryer then pack', () => {
  const c = newCampaign();
  c.cleared = { 1: true, 2: true };
  const run = setup(3, c);
  run.lots = [{ ing: 'riceCake', qty: 4, age: 0, cost: 500 }, { ing: 'sauce', qty: 2, age: 0, cost: 300 }, { ing: 'fishcake', qty: 4, age: 0, cost: 700 }, { ing: 'oil', qty: 2, age: 0, cost: 150 }, { ing: 'box', qty: 2, age: 0, cost: 100 }];
  const o = arrive(run, 'walk', 'fishcake-tteokbokki');
  assignOrder(run, o.id, 0);
  const slots = new Set();
  runUntil(run, () => { for (const id of ['heat', 'fryer', 'pack']) if (run.stations[id].used) slots.add(id); return o.state === 'done'; });
  assert.deepEqual([...slots].sort(), ['fryer', 'heat', 'pack']);
  assert.equal(o.state, 'done');
  assert.equal(stockOf(run, 'riceCake'), 2);
  assert.equal(stockOf(run, 'fishcake'), 2);
  assert.equal(stockOf(run, 'oil'), 1);
  assert.equal(stockOf(run, 'box'), 1);
});

test('inventory is consumed per step, oldest lot first (FIFO)', () => {
  const run = setup();
  run.lots = [
    { ing: 'riceCake', qty: 2, age: 0, cost: 500 },
    { ing: 'riceCake', qty: 2, age: 1, cost: 400 },
    { ing: 'sauce', qty: 5, age: 0, cost: 300 }, { ing: 'box', qty: 5, age: 0, cost: 100 },
  ];
  const o = arrive(run, 'walk');
  assignOrder(run, o.id, 0);
  runUntil(run, () => o.paid >= 1);
  assert.equal(run.lots.find((l) => l.ing === 'riceCake' && l.age === 1), undefined, 'old lot used first');
  assert.equal(run.lots.find((l) => l.ing === 'riceCake' && l.age === 0).qty, 2);
  assert.equal(run.stats.cogs, 2 * 400 + 300);
  assert.equal(stockOf(run, 'box'), 5, 'box is only consumed in the pack step');
  runUntil(run, () => o.state === 'done');
  assert.equal(stockOf(run, 'box'), 4);
});

test('missing ingredient: menu is sold out, walk-in leaves, bad review', () => {
  const run = setup();
  run.lots = [{ ing: 'riceCake', qty: 1, age: 0, cost: 500 }, { ing: 'sauce', qty: 3, age: 0, cost: 300 }, { ing: 'box', qty: 3, age: 0, cost: 100 }];
  assert.equal(canMake(run, 'original', 1), false);
  const o = arrive(run, 'walk');
  assert.equal(o.state, 'soldout');
  assert.equal(run.stats.day.soldOut, 1);
  assert.equal(run.stats.day.reviews.at(-1).stars, 2);
});

test('committed orders reserve stock: second identical order is sold out', () => {
  const run = setup();
  run.lots = [{ ing: 'riceCake', qty: 2, age: 0, cost: 500 }, { ing: 'sauce', qty: 5, age: 0, cost: 300 }, { ing: 'box', qty: 5, age: 0, cost: 100 }];
  const a = arrive(run, 'walk');
  const b = arrive(run, 'walk');
  assert.equal(a.state, 'new');
  assert.equal(b.state, 'soldout');
});

test('night reserve keeps stock from daytime orders', () => {
  const c = newCampaign();
  const run = createRun(c, 1);
  run.reserve = { riceCake: 39 };
  assert.equal(canMake(run, 'original', 1), false);
  run.reserve = { riceCake: 36 };
  assert.equal(canMake(run, 'original', 1), true);
});

test('patience drops each tick and an unserved walk-in leaves angry', () => {
  const run = setup();
  const o = arrive(run, 'walk');
  const p0 = o.patienceLeft;
  tick(run);
  assert.equal(o.patienceLeft, p0 - 1);
  runUntil(run, () => o.state === 'left');
  assert.equal(o.state, 'left');
  assert.equal(run.stats.day.left, 1);
  assert.equal(run.stats.day.reviews.at(-1).stars, 1);
});

test('tourist guide card (explain) adds patience once', () => {
  const run = setup();
  const o = arrive(run, 'walk', 'original', { tourist: true });
  const p = o.patienceLeft;
  assert.ok(explainOrder(run, o.id));
  assert.ok(o.patienceLeft > p);
  assert.equal(explainOrder(run, o.id), false);
});

test('phone: unanswered call is missed after the time limit', () => {
  const c = newCampaign(); c.cleared[1] = true;
  const run = setup(2, c);
  run.sched.push({ at: 1, channel: 'phone', menuId: 'original', qty: 1, tourist: false, i: 0 });
  tick(run);
  assert.equal(run.calls[0].state, 'ringing');
  for (let i = 0; i < RING_LIMIT; i++) tick(run);
  assert.equal(run.calls[0].state, 'ringing');
  tick(run);
  assert.equal(run.calls[0].state, 'missed');
  assert.equal(run.stats.day.missedCalls, 1);
});

test('phone: answered call creates an order with a promised pickup; ready order is served at the promised tick', () => {
  const c = newCampaign(); c.cleared[1] = true;
  const run = createRun(c, 2);
  buy(run, 'riceCake', 10); buy(run, 'sauce', 5); buy(run, 'box', 10);
  openShop(run); run.sched = [];
  run.sched.push({ at: 1, channel: 'phone', menuId: 'original', qty: 1, tourist: false, i: 0 });
  tick(run);
  assert.ok(answerCall(run, 0, run.calls[0].id));
  runUntil(run, () => run.orders.length === 1);
  const o = run.orders[0];
  assert.equal(o.channel, 'phone');
  assert.ok(o.pickupAt > run.t);
  assignOrder(run, o.id, 0);
  runUntil(run, () => o.state === 'ready' || o.state === 'done');
  assert.equal(o.state, 'ready', 'finished early, waits for the promised pickup');
  runUntil(run, () => o.state === 'done');
  assert.equal(run.t, o.pickupAt);
  assert.equal(run.stats.day.reviews.at(-1).stars, 5);
});

test('delivery: ready before the rider -> shipped with commission; not ready -> late, 1 star', () => {
  const c = newCampaign(); c.cleared[1] = true;
  const mk = () => { const r = createRun(c, 2); buy(r, 'riceCake', 10); buy(r, 'sauce', 5); buy(r, 'box', 10); openShop(r); r.sched = []; return r; };
  const run = mk();
  const o = arrive(run, 'delivery');
  assert.equal(o.riderAt, o.createdAt + RIDER_LEAD);
  assignOrder(run, o.id, 0);
  runUntil(run, () => o.state === 'done');
  assert.equal(o.state, 'done');
  assert.equal(run.t, o.riderAt);
  assert.equal(run.stats.day.commission, Math.round(5000 * COMMISSION));
  assert.equal(run.stats.day.revenue, 5000);

  const run2 = mk();
  const late = arrive(run2, 'delivery');
  runUntil(run2, () => late.state === 'late');
  assert.equal(late.state, 'late');
  assert.equal(run2.stats.day.late, 1);
  assert.equal(run2.stats.day.reviews.at(-1).stars, 1);
});

test('stage clear: agents clear stage 1 and it unlocks stage 2; failing does not', () => {
  const c = newCampaign();
  assert.equal(isUnlocked(c, 2), false);
  const fail = playHeadless(c, 1, null);
  assert.equal(fail.result.cleared, false);
  assert.equal(fail.result.dayCleared, false);
  assert.equal(isUnlocked(fail.campaign, 2), false);
  assert.equal(fail.campaign.day, 2, 'a failed day still passes');
  const ok = playHeadless(c, 1, DEFAULT_POLICY);
  assert.equal(ok.result.cleared, true);
  assert.equal(isUnlocked(ok.campaign, 2), true);
  assert.equal(snsUnlocked(ok.campaign), true);
  assert.equal(agentsUnlocked(ok.campaign), false);
  assert.ok(ok.campaign.cash >= 0 && ok.campaign.souls === ok.result.souls);
});

test('night ghost shift: souls saved from leftover stock; cursed when stock is gone', () => {
  const ok = playHeadless(newCampaign(), 1, DEFAULT_POLICY).result;
  assert.ok(ok.nightPlayed);
  assert.ok(ok.souls >= 1);
  assert.equal(ok.souls + ok.cursed <= STAGES[0].night.count, true);

  const c = newCampaign();
  const out = playHeadless(c, 1, DEFAULT_POLICY, (run) => { run.lots = run.lots.map((l) => ({ ...l, qty: l.ing === 'riceCake' ? 14 : l.qty })); run.reserve = {}; });
  assert.ok(out.result.dayCleared);
  assert.equal(out.result.nightOk, false, 'no stock left for ghosts');
  assert.ok(out.result.cursed >= STAGES[0].night.curseLimit);
  assert.equal(out.result.cleared, false);
  assert.equal(out.result.lesson.key, 'lesson.reserve');
});

test('sunset: failed day goal skips the night and goes to the report', () => {
  const c = newCampaign();
  const run = createRun(c, 1);
  openShop(run);
  for (let i = 0; i < DAY_TICKS; i++) tick(run);
  assert.equal(run.phase, 'sunset');
  assert.equal(run.dayResult.cleared, false);
  proceed(run);
  assert.equal(run.phase, 'report');
  assert.ok(run.result.lesson.key);
});

test('night length and clock: day 12:00-18:00, night 18:00-21:00; dusk rises to 1', () => {
  const run = createRun(newCampaign(), 1);
  openShop(run);
  assert.equal(clockText(run), '12:00');
  for (let i = 0; i < DAY_TICKS / 2; i++) tick(run);
  assert.equal(clockText(run), '15:00');
  assert.ok(Math.abs(dusk(run) - 0.5) < 1e-9);
  for (let i = 0; i < DAY_TICKS / 2; i++) tick(run);
  proceed(run);
  if (run.phase === 'night') { assert.equal(clockText(run), '18:00'); for (let i = 0; i < NIGHT_TICKS; i++) tick(run); }
  assert.equal(run.phase, 'report');
});

test('determinism: same seed and policy give identical results; different seed differs', () => {
  const a = playHeadless(newCampaign(1), 2, DEFAULT_POLICY).result;
  const b = playHeadless(newCampaign(1), 2, DEFAULT_POLICY).result;
  assert.deepEqual(a, b);
  const c = playHeadless(newCampaign(2), 2, DEFAULT_POLICY).result;
  assert.notDeepEqual(a.byChannel, c.byChannel);
  const x = createRun(newCampaign(5), 3), y = createRun(newCampaign(5), 3);
  assert.deepEqual(x.sched, y.sched);
});

test('market: buy/refund, cash, storage cap, expiry waste', () => {
  const c = newCampaign(); c.cleared = { 1: true, 2: true };
  const run = createRun(c, 3);
  const cash0 = run.cash;
  assert.ok(buy(run, 'riceCake', 10));
  assert.equal(run.cash, cash0 - 5000);
  assert.ok(buy(run, 'riceCake', -4));
  assert.equal(stockOf(run, 'riceCake'), 6);
  assert.equal(buy(run, 'riceCake', -50), true, 'refund is limited to what was bought today');
  assert.equal(stockOf(run, 'riceCake'), 0);
  assert.equal(buy(run, 'riceCake', STAGES[2].cap + 1), false, 'cap');
  assert.equal(buy(run, 'riceCake', 100000), false, 'cash');
  buy(run, 'riceCake', 10);
  openShop(run);
  assert.equal(buy(run, 'riceCake', 1), false, 'market is closed once open');
  for (let i = 0; i < DAY_TICKS; i++) tick(run);
  proceed(run);
  if (run.phase === 'night') for (let i = 0; i < NIGHT_TICKS; i++) tick(run);
  assert.equal(run.phase, 'report');
  assert.equal(run.result.waste.expiredCost, 0, 'age 1 of shelf 2 survives');
  const next = createRun(applyAndKeep(c, run), 3);
  assert.equal(stockOf(next, 'riceCake') >= 0, true);
});
function applyAndKeep(c, run) { run.result.cleared = true; applyResult(c, run); return c; }

test('expiry: a lot that reaches shelf life is discarded and counted as waste', () => {
  const c = newCampaign(); c.cleared = { 1: true };
  c.stock = [{ ing: 'riceCake', qty: 5, age: 1, cost: 500 }];
  const run = createRun(c, 2);
  openShop(run);
  for (let i = 0; i < DAY_TICKS; i++) tick(run);
  proceed(run);
  if (run.phase === 'night') for (let i = 0; i < NIGHT_TICKS; i++) tick(run);
  assert.equal(run.phase, 'report');
  assert.equal(stockOf(run, 'riceCake'), 0);
  assert.equal(run.result.waste.expiredCost, 2500);
  assert.equal(run.result.lesson.key === 'lesson.waste' || run.result.waste.expiredCost > 0, true);
});

test('hiring and rearranging are only possible in stage 4+ during the market', () => {
  const c = newCampaign();
  const r1 = createRun(c, 1);
  assert.equal(hire(r1, true), false);
  assert.equal(moveStation(r1, 'heat', 2, 2), false);
  const r4 = createRun(c, 4);
  const before = routeLength(r4.layout, MENU['fishcake-tteokbokki'].steps.map((s) => s.st));
  assert.ok(hire(r4, true));
  assert.equal(r4.staff.length, 2);
  assert.ok(moveStation(r4, 'heat', 2, 2));
  openShop(r4);
  assert.equal(moveStation(r4, 'fryer', 3, 2), false);
  assert.ok(before > 20);
});

test('bottleneck: orders waiting on a full fryer make it the cursed station', () => {
  const c = newCampaign(); c.cleared = { 1: true, 2: true, 3: true };
  const run = createRun(c, 4);
  buy(run, 'gimmariRoll', 60); buy(run, 'oil', 30); buy(run, 'box', 30);
  hire(run, true);
  assert.equal(run.staff.length, 2);
  openShop(run); run.sched = [];
  for (let i = 0; i < 8; i++) { const o = arrive(run, 'walk', 'gimmari'); assignOrder(run, o.id, i % 2); }
  let cursed = null;
  for (let i = 0; i < 60; i++) { tick(run); cursed = cursed || cursedStation(run); }
  assert.ok(run.stations.fryer.waitSum > 0);
  assert.equal(cursed, 'fryer');
});

test('SNS: boost raises forecast demand and tourist share, is capped, costs cash and staff time at opening', () => {
  const stage = STAGES[2];
  const none = forecast(stage, 3, computeBoost([]));
  const boost = computeBoost([{ type: 'english' }, { type: 'photo' }]);
  const boosted = forecast(stage, 3, boost);
  assert.ok(boosted.orders > none.orders);
  assert.ok(boosted.tourist > none.tourist);
  const huge = computeBoost(Array(10).fill({ type: 'event' }));
  assert.ok(huge.demand <= BOOST_CAP.demand + 1e-9);
  assert.ok(computeBoost([{ type: 'photo' }, { type: 'photo' }]).demand < 2 * computeBoost([{ type: 'photo' }]).demand);

  const c = newCampaign(); c.cleared = { 1: true }; c.cash = 100000;
  assert.ok(queuePost(c, 'english', 'original'));
  assert.ok(queuePost(c, 'photo', 'original'));
  const withPosts = createRun(c, 2);
  c.snsQueue = [];
  const without = createRun(c, 2);
  assert.ok(withPosts.sched.length > without.sched.length || withPosts.boost.demand > 0);
  const cash0 = withPosts.cash;
  openShop(withPosts);
  assert.equal(withPosts.cash, cash0 - 5000);
  assert.deepEqual(withPosts.staff[0].cur, { kind: 'delay', work: 30 });
  const touristsWith = withPosts.sched.filter((a) => a.tourist).length / withPosts.sched.length;
  const touristsWithout = without.sched.filter((a) => a.tourist).length / without.sched.length;
  assert.ok(touristsWith >= touristsWithout);
});

test('SNS: posting needs cash and at most 3 posts a day', () => {
  const c = newCampaign(); c.cash = 1000;
  assert.equal(queuePost(c, 'event'), false);
  assert.equal(queuePost(c, 'behind'), true);
  c.cash = 100000;
  queuePost(c, 'photo'); queuePost(c, 'english');
  assert.equal(queuePost(c, 'photo'), false);
});

test('reputation scales demand and updates from reviews; cash and reputation carry to the next stage', () => {
  assert.ok(demandMult(4.5, null) > demandMult(3, null));
  assert.ok(demandMult(1.5, null) < demandMult(3, null));
  const out = playHeadless(newCampaign(), 1, DEFAULT_POLICY);
  assert.ok(out.result.cleared);
  assert.notEqual(out.campaign.rep, 3);
  assert.equal(out.campaign.rep, out.result.repAfter);
  const next = createRun(out.campaign, 2);
  assert.equal(next.rep, out.campaign.rep);
  assert.ok(next.cash >= out.campaign.cash);
  assert.ok(next.cash >= 40000);
});

test('end-of-day report has the required fields', () => {
  const r = playHeadless(newCampaign(), 2, DEFAULT_POLICY).result;
  for (const k of ['avgWait', 'staff', 'stations', 'waste', 'profit', 'lesson', 'souls', 'cursed', 'rating', 'walkTotal']) assert.ok(k in r, k);
  assert.ok(r.staff[0].walked > 0);
  assert.equal(r.staff[0].busyPct + r.staff[0].idlePct, 100);
  assert.ok(r.stations.every((s) => s.busyPct + s.idlePct === 100));
  assert.match(r.lesson.key, /^lesson\./);
});

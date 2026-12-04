// Iso fix 1 (.kiro/specs/cozy-ui/iso-fix-1.md): served guests leave, the night queue is ghosts, small room, no cat, tags, menu board, phone fixes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { renderApp, geo, guestOrders, STAGE_SIZE } from '../src/ui/views.mjs';
import { backdrop, SPOTS, WALL, BOX_W, BOX_H, RW, RH } from '../src/ui/scene.mjs';
import { t as tr } from '../src/i18n.mjs';
import { newCampaign, openShop, proceed } from '../src/game/engine.mjs';
import { beginStage, step, makeDemoCampaign } from '../src/game/runner.mjs';
import { DEFAULT_POLICY } from '../src/game/policy/schema.mjs';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const css = read('src/styles.css').replace(/\/\*[\s\S]*?\*\//g, '');
const mkApp = (over = {}) => ({ screen: 'play', lang: 'en', sound: false, reduce: false, campaign: newCampaign(), policy: JSON.parse(JSON.stringify(DEFAULT_POLICY)), run: null, speed: 1, paused: false, modal: null, selStaff: 0, layoutSel: null, toasts: [], shadow: null, policyText: null, policyErrors: [], demo: null, tipsOff: false, confirmReset: false, sel: null, pop: null, coins: [], ...over });
const playTo = (run, n) => { for (let i = 0; i < n && (run.phase === 'day' || run.phase === 'night'); i++) step(run); };
const count = (html, re) => (html.match(re) || []).length;

function dayWithServed(n) {
  const run = beginStage(newCampaign(), 1, null); openShop(run);
  run.sched = [];
  playTo(run, 30);
  run.orders = [];
  for (let i = 0; i < n; i++) run.orders.push({ id: 100 + i, channel: 'walk', menuId: 'original', qty: 1, tourist: false, state: 'done', doneAt: run.t, patienceLeft: 10, step: 0, staff: 0 });
  return run;
}

test('iso fix 1: a served guest cheers once, walks to the door and is gone after a few ticks (landscape and portrait)', () => {
  for (const orient of ['land', 'port']) {
    const run = dayWithServed(2);
    const now = renderApp(mkApp({ run, orient }));
    assert.equal(count(now, /class="leaver cheer"/g), 2, `${orient}: cheering right after serving`);
    assert.match(now, /emote-yes_sw\.png/);
    run.t += 2;
    const walking = renderApp(mkApp({ run, orient }));
    assert.equal(count(walking, /class="leaver out"/g), 2, `${orient}: walking out`);
    assert.doesNotMatch(walking, /emote-yes_/);
    assert.match(walking, /iso\/chars\/[\w-]+\/walk_(nw|sw|ne|se)\.png/);
    run.t += 10;
    assert.equal(count(renderApp(mkApp({ run, orient })), /class="leaver/g), 0, `${orient}: removed from the DOM`);
  }
  assert.match(css, /\.leaver\.out \{ animation: leaveout/);
});

test('iso fix 1: day guests never show at night (the night clock restarts at 0), the night queue is ghost strips seen from behind', () => {
  const demo = makeDemoCampaign();
  const run = beginStage(demo, 3, DEFAULT_POLICY); openShop(run); playTo(run, 400); proceed(run); playTo(run, 60);
  assert.equal(run.shift, 'night');
  // a day order whose doneAt is larger than the restarted night clock must not be drawn as a leaver
  run.orders.push({ id: 900, channel: 'walk', menuId: 'original', qty: 1, tourist: false, state: 'done', doneAt: run.t + 100, patienceLeft: 0, step: 0 });
  for (const orient of ['land', 'port']) {
    const html = renderApp(mkApp({ run, campaign: demo, orient }));
    assert.equal(count(html, /class="leaver/g), 0, `${orient}: no leavers at night`);
    assert.doesNotMatch(html, /class="guest /, `${orient}: no day guests`);
    assert.doesNotMatch(html, /iso\/chars\/(?!male-d|female-c)/, `${orient}: no guest character strips (only the cooks)`);
  }
  const html = renderApp(mkApp({ run, campaign: demo }));
  assert.ok(count(html, /class="gh/g) >= 1, 'ghosts are in the queue');
  for (const m of html.matchAll(/iso\/ghosts\/[\w-]+\/idle_(\w+)\.png/g)) assert.match(m[1], /^n[ew]$/, 'back view toward the counter');
  assert.ok(guestOrders(run).every((o) => o.channel === 'ghost'));
});

test('iso fix 1: the room is a small shop (about 6 x 5), the counter has an end cap on both sides, there is no cat', () => {
  assert.deepEqual([RW, RH], [6, 5]);
  assert.ok(BOX_W <= 1100 && BOX_H <= 720);
  const bd = backdrop(beginStage(newCampaign(), 1, null));
  assert.equal(count(bd, /kitchenBarEnd_/g), 2);
  assert.equal(count(bd, /class="spr wallp"/g), RW + RH, 'one wall piece per tile along both back walls');
  const html = renderApp(mkApp({ run: dayWithServed(0) }));
  assert.equal(count(html, /class="tile/g), RW * RH);
  assert.doesNotMatch(html, /🐱|😴|class="cat obj"/);
  assert.equal(SPOTS.cat, undefined);
});

test('iso fix 1: station tags sit on the sprite, the cook bubble is icon only, the menu board is a flat 13px sign', () => {
  const html = renderApp(mkApp({ run: dayWithServed(0) }));
  assert.equal(count(html, /<span class="art [^"]*"[^>]*>(?:(?!<\/span><span class="art)[\s\S])*?<span class="lb">/g) >= 5, true);
  assert.match(css, /\.floor \.staff \.say \.stx \{ display: none; \}/);
  const board = css.match(/\n\.menuboard \{([^}]*)\}/)[1];
  assert.doesNotMatch(board, /skew/);
  assert.doesNotMatch(css.match(/\.floor \.menuboard \{([^}]*)\}/)[1], /skew/);
  assert.ok(parseFloat(css.match(/\.menuboard li \{[^}]*font-size: (\d+)px/)[1]) * Math.min(1280 / 880, 800 / 540) >= 13);
  // the board hangs on the back wall, left of the stations (it does not sit over them)
  assert.ok(WALL.chalk[0] < SPOTS.poster[0]);
});

test('iso fix 1: phone layout keeps the OPEN sign inside, rider time has a unit', () => {
  assert.match(css, /\.port \.floor \.door \.sign \{[^}]*translateX\(-24%\)/);
  assert.equal(tr('en', 'ticket.rider', { n: 27 }), 'rider in 27 min');
  assert.equal(tr('ko', 'ticket.rider', { n: 27 }), '배달기사 27분 뒤');
  const g = geo({ orient: 'port' });
  const [door] = [SPOTS.door];
  const doorX = (door[0] / BOX_W) * g.fw;
  assert.ok(doorX - 74 * 0.24 >= 0, 'sign left edge on screen');
  assert.ok(g.fw === STAGE_SIZE.port[0]);
});

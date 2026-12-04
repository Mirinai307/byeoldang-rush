// Game-mode UI (owner direction in .kiro/specs/cozy-ui/game-mode.md): one full-viewport stage, tap objects in the scene.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { renderApp, geo, STAGE_SIZE, guestOrders } from '../src/ui/views.mjs';
import { resolveTap, selectedOrder } from '../src/ui/taps.mjs';
import { CREDITS } from '../src/ui/credits.mjs';
import { backdrop, ghostImg, isoPercent, corner, BOX_W, BOX_H, SPOTS } from '../src/ui/scene.mjs';
import { KEYS } from '../src/i18n.mjs';
import { newCampaign, openShop, proceed, assignOrder, buy, hire } from '../src/game/engine.mjs';
import { beginStage, step, makeDemoCampaign, playHeadless, shadowCompare } from '../src/game/runner.mjs';
import { DEFAULT_POLICY } from '../src/game/policy/schema.mjs';
import { INGREDIENTS } from '../src/game/data.mjs';
import { resolveAsset } from '../scripts/serve.mjs';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const clone = (o) => JSON.parse(JSON.stringify(o));
const mkApp = (over = {}) => ({ screen: 'play', lang: 'en', sound: false, reduce: false, campaign: newCampaign(), policy: clone(DEFAULT_POLICY), run: null, speed: 1, paused: false, modal: null, selStaff: 0, layoutSel: null, toasts: [], shadow: null, policyText: null, policyErrors: [], demo: null, tipsOff: false, confirmReset: false, sel: null, pop: null, coins: [], ...over });
const playTo = (run, n) => { for (let i = 0; i < n && (run.phase === 'day' || run.phase === 'night'); i++) step(run); };
const walk = (i, extra = {}) => ({ at: 1, channel: 'walk', menuId: 'original', qty: 1, tourist: false, i, ...extra });
const css = read('src/styles.css');
const cssNoComments = css.replace(/\/\*[\s\S]*?\*\//g, '');

function manualDay(count, extra) {
  const run = beginStage(newCampaign(), 1, null); openShop(run);
  run.sched = Array.from({ length: count }, (_, i) => walk(i, extra));
  playTo(run, 2);
  return run;
}

function everyScreen() {
  const demo = makeDemoCampaign();
  const done = playHeadless(demo, 3, DEFAULT_POLICY);
  const night = beginStage(demo, 3, DEFAULT_POLICY); openShop(night); playTo(night, 400); proceed(night); playTo(night, 30);
  const sunset = beginStage(demo, 3, DEFAULT_POLICY); openShop(sunset); playTo(sunset, 400);
  return [
    ['title', mkApp({ screen: 'title' })],
    ['stages', mkApp({ screen: 'stages' })],
    ['market', mkApp({ screen: 'market', run: beginStage(newCampaign(), 1, null) })],
    ['play day', mkApp({ run: manualDay(3) })],
    ['play night', mkApp({ run: night, campaign: demo })],
    ['sunset', mkApp({ run: sunset, campaign: demo })],
    ['report', mkApp({ screen: 'report', run: done.run, campaign: done.campaign, shadow: shadowCompare(done.run, DEFAULT_POLICY) })],
    ['agents', mkApp({ screen: 'agents', campaign: done.campaign })],
    ['plan', mkApp({ screen: 'plan', campaign: done.campaign })],
    ['guide', mkApp({ screen: 'title', modal: { type: 'guide', id: 'eomuk' } })],
  ];
}

/* ---------- rule 1: one full-viewport stage ---------- */
test('stage: every screen renders exactly one stage and nothing outside it', () => {
  for (const [label, app] of everyScreen()) for (const orient of ['land', 'port']) {
    const html = renderApp({ ...app, orient }).trim();
    const m = html.match(/^<div class="app [^"]*" data-screen="[a-z]+" style="[^"]*">\s*<main id="main" tabindex="-1" class="stage (land|port)" style="--sw:(\d+);--sh:(\d+)"/);
    assert.ok(m, `${label}/${orient}: starts with the stage`);
    assert.equal(m[1], orient);
    assert.deepEqual([Number(m[2]), Number(m[3])], STAGE_SIZE[orient]);
    assert.match(html, /<\/main>\s*<\/div>$/, `${label}/${orient}: nothing after the stage`);
    assert.equal((html.match(/<main /g) || []).length, 1);
    assert.doesNotMatch(html, /<header|<footer|class="topbar"|class="drawer"|class="rail|class="ticketlist"|<details class="about"/, `${label}: no page-style chrome`);
  }
});

test('stage: fixed logical canvas scaled to fit with letterboxing; no page scroll and no visible scrollbars', () => {
  assert.match(cssNoComments, /html, body \{[^}]*height: 100%; overflow: hidden;[^}]*background: #dfe8c4/, 'pistachio letterbox, no page scroll');
  assert.match(cssNoComments, /#app \{ position: fixed; inset: 0; overflow: hidden; \}/);
  const stage = cssNoComments.match(/\n\.stage \{([^}]*)\}/)[1];
  assert.match(stage, /width: calc\(var\(--sw\) \* 1px\); height: calc\(var\(--sh\) \* 1px\)/);
  assert.match(stage, /transform: translate\(-50%, -50%\) scale\(var\(--k, 1\)\)/);
  assert.match(stage, /overflow: hidden/);
  assert.match(stage, /scrollbar-width: none/);
  // only cards and popups may scroll, and only inside themselves
  const allowed = new Set(['.cardbody', '.popbody', '.tablewrap', '.log.scroll', '.overlay .card.sunset']);
  for (const m of cssNoComments.matchAll(/(?:^|\n)([^{}@\n][^{}]*)\{([^}]*overflow(?:-[xy])?: (?:auto|scroll)[^}]*)\}/g)) {
    assert.ok(allowed.has(m[1].trim()), `unexpected scroll container: ${m[1].trim()}`);
  }
  const main = read('src/main.mjs');
  assert.match(main, /setProperty\('--k', String\(Math\.min\(w \/ W, h \/ H\)\)\)/);
  assert.match(main, /const \[W, H\] = STAGE_SIZE\[orient\]/);
  assert.match(main, /window\.addEventListener\('resize'/);
  assert.doesNotMatch(main, /scrollIntoView/, 'the demo scrolls card bodies, never the page');
  // the floor box fits inside the stage in landscape; portrait zooms it and may crop at most 16 native units per side
  for (const orient of ['land', 'port']) {
    const g = geo({ orient });
    assert.ok(g.fy >= 0 && g.fy + g.fh <= g.H + 0.5, orient);
    const crop = orient === 'land' ? 0 : 16 * g.u;
    assert.ok(g.fx >= -crop && g.fx + g.fw <= g.W + crop, `${orient} horizontal`);
  }
});

test('stage: tap targets stay at least 40 px after scaling on a 390x844 phone and a 844x390 landscape phone', () => {
  const k = (w, h, o) => Math.min(w / STAGE_SIZE[o][0], h / STAGE_SIZE[o][1]);
  const px = (re) => { const m = cssNoComments.match(re); assert.ok(m, String(re)); return parseFloat(m[1]); };
  const button = px(/\nbutton \{[^}]*min-height: (\d+)px/);
  const guest = px(/\n\.guest, \.gh \{[^}]*width: (\d+)px/);
  const cell = px(/\n\.floor \.st, \.floor \.blk, \.floor \.staff \{\s*--cw: calc\((\d+) \* var\(--u\)\)/);
  for (const [w, h, o] of [[390, 844, 'port'], [844, 390, 'land'], [1280, 800, 'land']]) {
    const s = k(w, h, o), u = geo({ orient: o }).u;
    assert.ok(button * s >= 40, `buttons ${button * s} at ${w}x${h}`);
    assert.ok(guest * s >= 40, `guests ${guest * s} at ${w}x${h}`);
    assert.ok(cell * u * s >= 40, `stations/cooks ${cell * u * s} at ${w}x${h}`);
  }
});

/* ---------- rule 2: tap objects in the scene ---------- */
test('tap: customer then station dispatches the same assign action the old ticket button sent', () => {
  const run = manualDay(2);
  const o = run.orders.find((x) => x.state === 'new');
  const app = mkApp({ run });
  const html = renderApp(app);
  assert.match(html, new RegExp(`<button data-oid="o${o.id}" class="guest ch-walk st-new[^"]*" style="[^"]*" type="button" data-act="tapOrder" data-id="${o.id}"`));
  // 1) tap the guest: it becomes selected (highlight + bounce)
  let r = resolveTap(app, 'order', o.id);
  assert.deepEqual(r, { type: 'select', sel: { kind: 'order', id: o.id } });
  app.sel = r.sel;
  assert.equal(selectedOrder(app).id, o.id);
  const sel = renderApp(app);
  assert.match(sel, new RegExp(`data-oid="o${o.id}" class="guest[^"]* sel[^"]*"[^>]*aria-pressed="true"`));
  assert.match(sel, /class="selchip" role="status"/);
  assert.match(cssNoComments, /\.guest\.sel, \.gh\.sel \{[^}]*animation: selbounce/);
  // 2) tap a station: the order goes to the selected cook, exactly as data-act="assign" data-id=<order> data-v=<cook>
  r = resolveTap(app, 'station', 'heat');
  assert.deepEqual(r, { type: 'act', act: 'assign', id: o.id, v: 0 });
  assignOrder(run, r.id, r.v);
  assert.notEqual(o.state, 'new');
  // a queued guest can still be re-routed (tap selects it again); a guest whose food is on the stove cannot
  assert.deepEqual(resolveTap({ ...app, sel: null }, 'order', o.id), o.state === 'queued' ? { type: 'select', sel: { kind: 'order', id: o.id } } : { type: 'select', sel: null });
  const cooking = { ...o, state: 'cooking' };
  assert.deepEqual(resolveTap({ ...app, sel: null, run: { ...run, orders: [cooking] } }, 'order', o.id), { type: 'select', sel: null });
  // main.mjs wires it: data-act -> resolveTap -> the existing action handler
  const main = read('src/main.mjs');
  assert.match(main, /tapOrder: \(d\) => applyTap\('order', Number\(d\.id\)\)/);
  assert.match(main, /tapStation: \(d\) => applyTap\('station', d\.id\)/);
  assert.match(main, /tapStaff: \(d\) => applyTap\('staff', Number\(d\.v\)\)/);
  assert.match(main, /if \(r\.type === 'act'\) \{ actions\[r\.act\]\(\{ id: String\(r\.id\), v: String\(r\.v\) \}\)/);
  assert.match(main, /assign: \(d\) => \{ assignOrder\(app\.run, Number\(d\.id\), Number\(d\.v\)\)/);
});

test('tap: cook first, then a guest or a station; phone and fridge open their popups', () => {
  // stage 4 lets the player hire a second cook
  const two = beginStage(Object.assign(newCampaign(), { cleared: { 1: true, 2: true, 3: true } }), 4, null);
  for (const ing of Object.keys(INGREDIENTS)) buy(two, ing, 5);
  hire(two, true); openShop(two);
  two.sched = [walk(0), walk(1)];
  playTo(two, 2);
  assert.equal(two.staff.length, 2);
  const app = mkApp({ run: two });
  let r = resolveTap(app, 'staff', 1);
  assert.deepEqual(r, { type: 'select', sel: { kind: 'staff', id: 1 }, selStaff: 1 });
  app.sel = r.sel; app.selStaff = 1;
  assert.match(renderApp(app), /class="staff[^"]* sel[^"]*" style="--x:\d+;--y:\d+" data-act="tapStaff" data-v="1" aria-pressed="true"/);
  const o = two.orders.find((x) => x.state === 'new');
  assert.deepEqual(resolveTap(app, 'order', o.id), { type: 'act', act: 'assign', id: o.id, v: 1 });
  assert.equal(resolveTap(app, 'station', 'fryer').act, 'assign', 'cook + station sends the most urgent waiting order');
  // order first, then a cook
  const app2 = mkApp({ run: two, sel: { kind: 'order', id: o.id } });
  assert.deepEqual(resolveTap(app2, 'staff', 0), { type: 'act', act: 'assign', id: o.id, v: 0 });
  // phone: popup by default; with a cook selected and a call ringing it answers (the existing answer action)
  assert.deepEqual(resolveTap(mkApp({ run: two }), 'station', 'phone'), { type: 'pop', pop: 'phone' });
  two.calls.push({ id: 99, state: 'ringing', expires: two.t + 5 });
  assert.deepEqual(resolveTap(app, 'station', 'phone'), { type: 'act', act: 'answer', id: 99, v: 1 });
  assert.deepEqual(resolveTap(mkApp({ run: two }), 'station', 'fridge'), { type: 'pop', pop: 'stock' });
  // nothing to do outside a running shift
  assert.deepEqual(resolveTap(mkApp({ run: beginStage(newCampaign(), 1, null) }), 'station', 'heat'), { type: 'none' });
});

test('tap: door opens the shop from the market and leads on at sunset; notice board and poster open popups', () => {
  const main = read('src/main.mjs');
  assert.match(main, /tapDoor: \(\) => \{\s*if \(app\.screen === 'market'\) actions\.openShop\(\);\s*else if \(app\.run && app\.run\.phase === 'sunset'\) actions\.proceed\(\);/);
  const html = renderApp(mkApp({ run: manualDay(1) }));
  for (const [cls, v] of [['notice', 'notice'], ['poster', 'sns']]) assert.match(html, new RegExp(`<button type="button" class="${cls} obj" style="left:[\\d.]+%;top:[\\d.]+%" data-act="pop" data-v="${v}" aria-label="[^"]+"`));
  for (const k of Object.keys(SPOTS)) { const [x, y] = SPOTS[k]; assert.ok(x > 0 && x < BOX_W && y > 0 && y < BOX_H, k); }
});

/* ---------- rule 2/5: popups ---------- */
test('popups: phone, stock, notice, Bunstagram and the gear menu open as small cards anchored in the stage and close by ✕ or tapping outside', () => {
  const demo = makeDemoCampaign();
  const run = beginStage(demo, 3, DEFAULT_POLICY); openShop(run); playTo(run, 40);
  assert.doesNotMatch(renderApp(mkApp({ run, campaign: demo })), /class="pop |class="popshade"/, 'closed by default');
  for (const type of ['phone', 'stock', 'notice', 'sns', 'menu']) for (const orient of ['land', 'port']) {
    const html = renderApp(mkApp({ run, campaign: demo, pop: { type }, orient }));
    assert.match(html, /<button type="button" class="popshade" data-act="closePop" tabindex="-1"/, `${type}: tap outside closes`);
    const m = html.match(new RegExp(`<div class="pop pop-${type}" role="dialog" aria-label="[^"]+" style="left:(\\d+)px;(top|bottom):(\\d+)px;width:(\\d+)px">`));
    assert.ok(m, `${type} popup`);
    const [W, H] = STAGE_SIZE[orient];
    assert.ok(Number(m[1]) >= 0 && Number(m[1]) + Number(m[4]) <= W, `${type}/${orient} fits horizontally`);
    assert.ok(Number(m[3]) >= 0 && Number(m[3]) < H, `${type}/${orient} anchored inside`);
    assert.match(html, /data-act="closePop" class="x" id="pop-first"/);
  }
  const stock = renderApp(mkApp({ run, campaign: demo, pop: { type: 'stock' } }));
  assert.match(stock, /class="stocklist"/);
  const notice = renderApp(mkApp({ run, campaign: demo, pop: { type: 'notice' } }));
  assert.match(notice, /class="staffbar"/);
  assert.match(notice, /<h4>🤖 Agent decisions<\/h4>|<h4>🤖 [^<]+<\/h4>/, 'agent log on the notice board');
  run.calls.push({ id: 7, state: 'ringing', expires: run.t + 6 });
  const phone = renderApp(mkApp({ run, campaign: demo, pop: { type: 'phone' } }));
  assert.match(phone, /data-act="answer" data-id="7" data-v="0"/);
  assert.match(renderApp(mkApp({ run, campaign: demo })), /class="ringbadge">☎️ ⏱ \d+/, 'a ringing phone shows its timer in the scene');
  // cat: a speech bubble with a hint
  const cat = renderApp(mkApp({ run, campaign: demo, pop: { type: 'cat' } }));
  assert.match(cat, /<div class="tipbubble" role="note"[^>]*><span>💡 [^<]+<\/span><button type="button" data-act="closePop"/);
  const main = read('src/main.mjs');
  assert.match(main, /if \(e\.key === 'Escape'\) \{\s*if \(app\.pop\) actions\.closePop\(\);\s*else if \(app\.modal\) actions\.closeModal\(\);\s*else if \(app\.sel\) actions\.clearSel\(\);/);
  assert.match(main, /closePop: \(\) => \{ app\.pop = null;/);
});

/* ---------- rule 3: orders are speech bubbles ---------- */
test('orders: every live order is a guest with a bubble (menu icon, short name, shrinking ring); no order list; HUD counts the waiting ones', () => {
  const run = manualDay(4);
  const live = run.orders.filter((o) => ['new', 'queued', 'working', 'cooking', 'ready'].includes(o.state));
  const html = renderApp(mkApp({ run }));
  assert.equal((html.match(/<span class="obub"><span class="ring" style="--p:\d+">/g) || []).length, live.length);
  assert.doesNotMatch(html, /class="ticket |class="ticketlist"|class="rail/);
  assert.match(html, new RegExp(`class="stat orders">🧾 orders ${live.filter((o) => ['new', 'queued'].includes(o.state)).length}<`));
  assert.match(cssNoComments, /\.obub \.ring \{[^}]*conic-gradient\(var\(--rc\) calc\(var\(--p\) \* 1%\)/);
  // ring shrinks with the timer
  const o = live[0];
  const p = (h) => Number(h.match(new RegExp(`data-oid="o${o.id}"[^>]*><span class="obub"><span class="ring" style="--p:(\\d+)"`))[1]);
  o.patienceLeft = 30;
  const before = p(renderApp(mkApp({ run })));
  o.patienceLeft = 10;
  assert.ok(p(renderApp(mkApp({ run }))) < before);
  // many guests: the most urgent are shown, the rest counted at the door
  const busy = manualDay(30);
  const bh = renderApp(mkApp({ run: busy }));
  const shown = (bh.match(/data-act="tapOrder"/g) || []).length;
  assert.ok(shown >= 5 && shown < guestOrders(busy).length);
  assert.match(bh, new RegExp(`class="moreguests"[^>]*>\\+${guestOrders(busy).length - shown}<`));
});

test('tourists: a selected tourist offers Explain (Bunsik Guide) in the selection chip', () => {
  const run = manualDay(1, { tourist: true });
  const o = run.orders[0];
  const html = renderApp(mkApp({ run, sel: { kind: 'order', id: o.id } }));
  assert.match(html, new RegExp(`<div class="selchip" role="status">[\\s\\S]*data-act="explain" data-id="${o.id}"`));
  assert.match(html, /data-act="clearSel"/);
});

/* ---------- rule 5: other screens are overlays on the same scene ---------- */
test('screens: stage select is a chalkboard, market a stall with tappable items, report a receipt; each over the scene', () => {
  const stages = renderApp(mkApp({ screen: 'stages' }));
  assert.match(stages, /<div class="world"><div class="floorwrap"/, 'the shop is behind the chalkboard');
  assert.match(stages, /<section class="scr chalk stages"[^>]*><div class="cardbody">/);
  assert.match(stages, /data-act="brief" data-v="1"/);
  const market = renderApp(mkApp({ screen: 'market', run: beginStage(makeDemoCampaign(), 3, null), campaign: makeDemoCampaign() }));
  assert.match(market, /<section class="scr stall market"/);
  assert.match(market, /<ul class="stall"><li class="item">\s*<span class="ie" aria-hidden="true">/);
  assert.match(market, /data-act="buy" data-id="[a-z]+" data-v="1"/);
  assert.match(market, /data-act="buy" data-id="[a-z]+" data-v="-1"/);
  assert.match(market, /<div class="cardfoot">[\s\S]*data-act="openShop"/);
  const done = playHeadless(makeDemoCampaign(), 3, DEFAULT_POLICY);
  const report = renderApp(mkApp({ screen: 'report', run: done.run, campaign: done.campaign }));
  assert.match(report, /<section class="scr receipt report"/);
  assert.match(report, /class="lesson"/);
  assert.match(report, /<div class="cardfoot">[\s\S]*data-act="startNext"/);
  assert.match(cssNoComments, /\.scr\.receipt \{[^}]*animation: receiptup/);
  assert.match(cssNoComments, /@keyframes receiptup \{ from \{ opacity: 0; translate: 0 60%; \} \}/, 'receipt slides up');
  for (const html of [stages, market, report]) assert.match(html, /<nav class="navbadges"/);
});

/* ---------- rule 6: feedback ---------- */
test('feedback: tap ripple, selected outline, coin pop on serve, ghost fade-in, steam while cooking; all off under reduced motion', () => {
  const main = read('src/main.mjs');
  assert.match(main, /root\.addEventListener\('pointerdown', \(e\) => \{\s*if \(app\.reduce \|\| !e\.target\.closest\('button'\)\) return;/);
  assert.match(main, /if \(f\.key === 'served' && p\.rev\) coinPop\('\+' \+ p\.rev\);/);
  assert.match(cssNoComments, /\n\.ripple \{[^}]*animation: ripple/);
  assert.match(cssNoComments, /\n\.coinpop \{[^}]*animation: coinup/);
  assert.match(cssNoComments, /\n\.gh \{ animation: ghin/);
  assert.match(cssNoComments, /\.st\.busy \.steam i \{ animation: steam/);
  const run = manualDay(1);
  assert.match(renderApp(mkApp({ run, coins: [{ id: 3, text: '+₩5,000', until: 1 }] })), /<span class="coinpop" data-oid="c3" aria-hidden="true">\+₩5,000<\/span>/);
  assert.match(cssNoComments, /\.reduce \*, \.reduce \*::before, \.reduce \*::after \{ animation: none !important; transition: none !important; \}/);
  assert.match(cssNoComments, /\.reduce \.spooky \.flame, \.reduce \.spooky \.bat \{ animation: none !important; \}/);
  assert.match(cssNoComments, /@media \(prefers-reduced-motion: reduce\) \{[^@]*\.spooky \.flame, \.spooky \.bat \{ animation: none !important; \}/);
});

/* ---------- rule 7: keyboard ---------- */
test('keyboard: every scene object is a focusable button with an aria-label; keys still work', () => {
  const demo = makeDemoCampaign();
  const run = beginStage(demo, 3, DEFAULT_POLICY); openShop(run); playTo(run, 40);
  const html = renderApp(mkApp({ run, campaign: demo }));
  for (const m of html.matchAll(/<(\w+)([^>]*data-act="(?:tapOrder|tapStation|tapStaff|tapDoor|pop)"[^>]*)>/g)) {
    assert.equal(m[1], 'button', m[0].slice(0, 80));
    assert.match(m[2], /aria-label="[^"]+"/, m[0].slice(0, 80));
  }
  const main = read('src/main.mjs');
  for (const k of ["k === 'q'", "k === 'a'", "k === 'm'", "k === 'g'", "k === 'f'"]) assert.ok(main.includes(k), k);
  assert.match(cssNoComments, /:focus-visible \{ outline: 4px solid/);
});

/* ---------- rule 8: keep ---------- */
test('ghosts: cute by default, creepy when cursed or about to time out; data-oid keys kept', () => {
  assert.match(ghostImg(1, false), /class="ghostimg cute"[^>]*><span class="chr gst"[^>]*iso\/ghosts\/[\w-]+\/idle_ne\.png/);
  assert.match(ghostImg(1, true), /class="ghostimg creepy"/);
  const demo = makeDemoCampaign();
  const night = beginStage(demo, 3, DEFAULT_POLICY); openShop(night); playTo(night, 400); proceed(night); playTo(night, 60);
  const ghosts = night.orders.filter((o) => o.channel === 'ghost' && ['new', 'queued', 'working', 'cooking'].includes(o.state));
  assert.ok(ghosts.length > 0);
  for (const g of ghosts) g.patienceLeft = 40;
  let html = renderApp(mkApp({ run: night, campaign: demo }));
  assert.match(html, /class="ghostimg cute"/);
  assert.doesNotMatch(html, /class="ghostimg creepy"/);
  ghosts[0].patienceLeft = 3;
  html = renderApp(mkApp({ run: night, campaign: demo }));
  assert.match(html, new RegExp(`data-oid="g${ghosts[0].id}" class="gh[^"]*"[^>]*>[\\s\\S]*?<span class="ghostimg creepy"`));
  assert.match(html, /class="ghostimg cute"/, 'the other ghosts stay cute');
});

test('lighting and props: no spooky look by day, props and blue light at night', () => {
  const day = beginStage(newCampaign(), 1, null); openShop(day);
  assert.match(backdrop(day), /class="lightfx day"/);
  assert.doesNotMatch(renderApp(mkApp({ run: day })), /catspr|🐱/, 'no cat emoji on stage');
  const demo = makeDemoCampaign();
  const night = beginStage(demo, 3, DEFAULT_POLICY); openShop(night); playTo(night, 400); proceed(night);
  const nh = backdrop(night);
  assert.match(nh, /class="lightfx night"/);
  assert.doesNotMatch(renderApp(mkApp({ run: night, campaign: demo })), /catspr|😴/);
  for (const part of ['food/pumpkin_se.png', 'furniture/lampWall_sw.png']) assert.ok(nh.includes(part), part);
  for (const gone of ['halloween/', 'Candle', 'Bat%20frames']) assert.ok(!nh.includes(gone), `${gone} pixel props are gone from the play scene`);
  assert.match(css, /\.lightfx\.night \{ background: linear-gradient\(rgba\(60, 40, 140/);
  assert.match(css, /\.lightfx\.dusk \{ background: linear-gradient\(rgba\(255, 140, 60/);
});

test('isometric projection: tiles, stations and cooks carry grid coordinates and stay inside the box', () => {
  const html = renderApp(mkApp({ run: manualDay(1) }));
  assert.match(html, /<i class="tile[^"]*" style="--cx:\d+;--cy:\d+"><\/i>/);
  assert.match(html, /class="st st-heat[^"]*" style="--cx:[\d.]+;--cy:[\d.]+"/);
  assert.match(css, /\.tile \{[^}]*iso\/furniture\/floorFull_se\.png/);
  assert.match(css, /image-rendering: auto/);
  assert.doesNotMatch(css, /image-rendering: pixelated/, 'smooth renders, not pixel art');
  assert.match(css, /\.floor \.staff \{ --cx: clamp\(0, calc\(var\(--sc, 0\) \+ \(var\(--x\) - var\(--sc, 0\)\) \* var\(--sk, 1\)\), 10\); --cy: calc\(var\(--y\) \* var\(--ky, 1\)\)/);
  for (const [x, y] of [[0, 0], [5, 0], [0, 4], [5, 4]]) {
    const [px, py] = isoPercent(x, y);
    assert.ok(px > 0 && px < 100 && py > 0 && py < 100, `${x},${y}`);
  }
  assert.equal(BOX_W, 1060);
  assert.ok(corner(5, 4, 'bottom')[1] <= BOX_H);
});

test('assets: every referenced file exists and paths are relative', () => {
  const demo = makeDemoCampaign();
  const night = beginStage(demo, 3, DEFAULT_POLICY); openShop(night); playTo(night, 400); proceed(night); playTo(night, 60);
  const html = renderApp(mkApp({ run: night, campaign: demo })) + renderApp(mkApp({ run: manualDay(1) }));
  const files = new Set([...html.matchAll(/src="\.\/(assets\/[^"]+)"/g)].map((m) => decodeURI(m[1])));
  for (const m of css.matchAll(/url\("\.\.\/(assets\/[^"]+)"\)/g)) files.add(m[1]);
  for (const m of html.matchAll(/url\(\.\/(assets\/[^)]+)\)/g)) files.add(decodeURI(m[1])); // character strips are inline backgrounds
  for (const m of read('src/ui/audio.mjs').matchAll(/'(audio\/[^']+\.(?:mp3|ogg))'/g)) files.add('assets/' + m[1]);
  assert.ok(files.size >= 12, [...files].join());
  for (const f of files) assert.ok(existsSync(new URL('../' + f, import.meta.url)), `missing ${f}`);
  assert.doesNotMatch(html, /src="\//);
  assert.doesNotMatch(css, /url\(["']?\//);
  // npm start serves them (scripts/serve.mjs, not modified here): every scene URL resolves to the same file
  for (const m of new Set([...html.matchAll(/src="\.(\/assets\/[^"]+)"/g)].map((x) => x[1]))) {
    const r = resolveAsset(m);
    assert.ok(r && existsSync(new URL('../' + r[0], import.meta.url)), `served: ${m}`);
  }
});

test('audio: muted by default, uses asset files, falls back to synthesis', async () => {
  assert.match(read('src/main.mjs'), /sound: false/);
  const audio = read('src/ui/audio.mjs');
  assert.match(audio, /lily-paddling-down-the-stream\.ogg/);
  assert.doesNotMatch(audio, /jump_scare/);
  assert.match(audio, /addEventListener\('error', \(\) => synth\(name\)/);
  const { sfx, setMusic } = await import('../src/ui/audio.mjs');
  assert.doesNotThrow(() => { sfx('click', false); setMusic('day'); setMusic('off'); });
});

test('credits: a small Credits sign on the title opens the list of every asset pack; README separates licenses', () => {
  for (const lang of ['en', 'ko']) {
    const title = renderApp(mkApp({ screen: 'title', lang }));
    assert.match(title, /<button type="button" class="creditsign" data-act="modal" data-v="credits">/);
    const modal = renderApp(mkApp({ screen: 'title', lang, modal: { type: 'credits' } }));
    for (const c of CREDITS) assert.ok(modal.includes(c.author) && modal.includes(c.license), c.author);
    assert.match(modal, /assets\/CREDITS\.md/);
  }
  const file = read('assets/CREDITS.md');
  for (const c of CREDITS) assert.ok(file.includes(c.author), `${c.author} in assets/CREDITS.md`);
  assert.match(read('README.md'), /## License & Credits/);
  assert.ok(KEYS.includes('credits.link') && KEYS.includes('obj.cat') && KEYS.includes('title.open'));
});

test('demo mode still runs end to end in the engine (market -> day -> sunset -> night -> report)', () => {
  const demo = makeDemoCampaign();
  const run = beginStage(demo, 3, DEFAULT_POLICY); openShop(run);
  for (let i = 0; i < 2000 && run.phase === 'day'; i++) step(run);
  assert.equal(run.phase, 'sunset');
  assert.match(renderApp(mkApp({ run, campaign: demo, demo: { caption: 'x' } })), /class="demobar"/);
  proceed(run);
  for (let i = 0; i < 2000 && run.phase === 'night'; i++) step(run);
  assert.equal(run.phase, 'report');
  const main = read('src/main.mjs');
  assert.match(main, /if \(params\.get\('demo'\) === '1'\) startDemo\(\);/);
  assert.match(main, /scrollCardTo\('\.lesson'\)/);
  assert.match(main, /scrollCardTo\('table\.cmp'\)/);
});


/* ---------- polish pass 1 (.kiro/specs/cozy-ui/polish-1.md) ---------- */
test('polish 1+2: guest bubbles never overlap and hang below the guests (landscape), even with a full queue and with the demo bar', async () => {
  const { bubbleDrops, BUBBLE_W, BUBBLE_H, BUBBLE_TOP } = await import('../src/ui/views.mjs');
  const cells = [[3, 4], [1.5, 4], [4.5, 4], [2.2, 4.7], [3.8, 4.7], [0.8, 4.7], [5, 4.7], [2.2, 3.9]];
  for (const demo of [null, { caption: 'x' }]) {
    const g = geo({ orient: 'land', demo });
    const drops = bubbleDrops(g, cells);
    const rects = cells.map(([x, y], i) => {
      if (drops[i] == null) return null;
      const [px, py] = isoPercent(x, y);
      const cx = (px * g.fw) / 100, fy = (py * g.fh) / 100;
      return { x0: cx - BUBBLE_W / 2, x1: cx + BUBBLE_W / 2, y0: fy + BUBBLE_TOP + drops[i], y1: fy + BUBBLE_TOP + drops[i] + BUBBLE_H };
    }).filter(Boolean);
    assert.ok(rects.length >= (demo ? 3 : 5), `enough guests fit (${rects.length})`);
    for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) {
      const a = rects[i], b = rects[j];
      assert.ok(a.x1 <= b.x0 || b.x1 <= a.x0 || a.y1 <= b.y0 || b.y1 <= a.y0, `bubbles ${i} and ${j} overlap`);
    }
    assert.ok(rects.every((r) => r.y1 + g.fy <= g.bottom), 'bubbles stay above the bottom edge / demo bar');
  }
  const html = renderApp(mkApp({ run: manualDay(30) }));
  assert.match(html, /--drop:\d+px/);
  // the bubble sits under the feet: avatar first, then timer chip, then bubble (CSS order)
  assert.match(cssNoComments, /\.obub \{ order: 2; \}/);
  assert.match(cssNoComments, /\.guest, \.gh \{\s*--fh: calc\(108 \* var\(--u\)\);[^}]*transform: translate\(-50%, calc\(-1 \* var\(--fh\)\)\)/);
});

test('polish 1: no dining tables on the floor; the doorway and its mat are iso sprites in the left wall and the tap area sits on the doorway', async () => {
  const html = renderApp(mkApp({ run: manualDay(4) }));
  assert.doesNotMatch(html, /🍽️/);
  const { MAT_CELL } = await import('../src/ui/scene.mjs');
  const bd = backdrop(manualDay(1));
  assert.match(bd, new RegExp('wallDoorway_se\\.png[^>]*--cx:-0\\.5;--cy:' + MAT_CELL[1] + ';'), 'doorway piece in the left wall');
  assert.match(bd, new RegExp('rugDoormat_se\\.png[^>]*--cx:' + MAT_CELL[0] + ';--cy:' + MAT_CELL[1] + ';'), 'mat on exactly one floor cell');
  const [mx, my] = corner(-0.5, MAT_CELL[1], 'center');
  const [dx, dy] = SPOTS.door;
  assert.ok(Math.abs(mx - dx) <= 4 && dy < my && my - dy < 120, 'door tap area is on the doorway sprite');
  assert.match(cssNoComments, /\.floor \.door \{[^}]*z-index/);
});

test('polish 1: wall objects follow the wall planes, the phone is a radio on the counter, labels sit above objects', () => {
  const wallAnchorY = (X) => ((X - 470) / 90.5 - 0.5 - 0.5) * 40.5 + 230; // right wall pieces are anchored at (x, -0.5)
  const [px, py] = SPOTS.poster;
  assert.ok(py < wallAnchorY(px) - 20 && py > wallAnchorY(px) - 150, `poster is on the right wall (y ${py}, wall base ${wallAnchorY(px)})`);
  const lb = cssNoComments.match(/\.st \.lb \{([^}]*)\}/)[1];
  assert.match(lb, /top: -\d+px/);
  assert.doesNotMatch(lb, /bottom:/);
  assert.match(cssNoComments, /\.floor \.poster \{[^}]*width: calc\(150 \* var\(--u\)\)[^}]*skewY\(24\.14deg\)/);
  assert.match(cssNoComments, /\.floor \.notice \{[^}]*skewY\(-24\.14deg\)/);
  assert.match(cssNoComments, /\.floor \.poster small \{[^}]*font-size: 10px[^}]*white-space: nowrap/);
  const html = renderApp(mkApp({ run: manualDay(1) }));
  assert.match(html, /<small>Bunstagram<\/small>/);
  assert.match(html, /class="st st-phone[^"]*"[\s\S]*?iso\/furniture\/radio_sw\.png/, 'phone = radio on a counter piece');
  assert.match(html, /<div class="floor"[^>]*>[\s\S]*<div class="menuboard" aria-hidden="true" style="left:[\d.]+%;top:[\d.]+%">[\s\S]*<\/div><i class="tile"/);
  assert.equal((renderApp(mkApp({ run: beginStage(makeDemoCampaign(), 3, null) })).match(/<li><span class="mk">/g) || []).length, 3);
  assert.match(cssNoComments, /\.floor \.spooky \.spr \{[^}]*opacity: var\(--dusk, 0\)/);
});

test('polish 1: no cat on stage; the tutorial tip is a plain bubble at the counter', () => {
  assert.equal(SPOTS.cat, undefined);
  assert.doesNotMatch(cssNoComments, /\.floor \.cat \{|\.catspr/);
  assert.doesNotMatch(renderApp(mkApp({ run: manualDay(1) })), /class="cat obj"|🐱|😴/);
  assert.doesNotMatch(cssNoComments, /assets\/cats\//);
});

test('polish 1: cooks stand on their cell (feet on the cell centre) and stations carry no label under characters', () => {
  assert.match(cssNoComments, /\.floor \.st, \.floor \.blk, \.floor \.staff \{[^}]*transform: translate\(-50%, -75%\)/);
  assert.match(cssNoComments, /\.staff \.cook \{[^}]*left: calc\(50% - 71 \* var\(--u\)\); top: calc\(75% - 108 \* var\(--u\)\)/, 'feet anchor (71, 108) on the cell centre');
  assert.match(cssNoComments, /\.staff \.say \{[^}]*bottom: calc\(100% \+ 22 \* var\(--u\) \+ 20px\)/);
  assert.doesNotMatch(cssNoComments, /\.st \.lb \{[^}]*bottom: -/);
});

test('polish 1: title has no overlaps (door frame on the key art door, tagline at the bottom, ghosts clear of the door and the controls)', async () => {
  const door = (o, s) => ({ x: Math.round((362 * s) - ((800 * s - STAGE_SIZE[o][0]) / 2)), y: Math.round(214 * s), w: Math.round(76 * s), h: Math.round(126 * s) });
  for (const [o, s] of [['land', 1.35], ['port', 844 / 400]]) {
    const d = door(o, s);
    const re = new RegExp(`${o === 'port' ? '\\.port ' : ''}\\.bigdoor \\{[^}]*left: ${d.x}px; top: ${d.y}px; width: ${d.w}px; height: ${d.h}px`);
    assert.match(cssNoComments, re, `${o} door frame`);
  }
  const pitch = cssNoComments.match(/\.titlescr \.pitch1 \{([^}]*)\}/)[1];
  assert.match(pitch, /bottom: 14px/);
  assert.doesNotMatch(pitch, /top:/);
  const art = (await import('../src/ui/art.mjs')).titleArt();
  const ghosts = [...art.matchAll(/translate\((\d+) (\d+)\) scale\(([\d.]+)\)/g)].map((m) => ({ x: +m[1], y: +m[2], s: +m[3] }));
  const g = ghosts.filter((q) => q.s >= 2);
  assert.equal(g.length, 3);
  for (const q of g) {
    const x0 = q.x + 9 * q.s, x1 = q.x + 39 * q.s;
    assert.ok(x0 >= 438 || x1 <= 362, `ghost at ${q.x} stays off the door (362-438)`);
    assert.ok(x1 * 1.35 - 100 <= 810, `ghost at ${q.x} is not cut off by the right-hand controls`);
  }
});

test('polish 1+2: portrait is a 390x844 stage; the scene is zoomed to the width, the HUD stays above it', () => {
  const g = geo({ orient: 'port' });
  assert.deepEqual(STAGE_SIZE.port, [390, 844]);
  assert.ok(g.fw >= STAGE_SIZE.port[0], 'as wide as the stage');
  assert.ok(g.fy >= 60 && g.fy <= 130);
  assert.match(cssNoComments, /\.port \.badge\.tr \{[^}]*flex-direction: row/);
});

/* ---------- polish pass 2 (.kiro/specs/cozy-ui/polish-2.md) ---------- */
test('polish 2: short dish labels are never truncated', () => {
  for (const lang of ['en', 'ko']) for (const id of ['original', 'gimmari', 'fishcake-tteokbokki']) {
    const s = KEYS.includes('menu.short.' + id) && renderApp(mkApp({ run: manualDay(1), lang }));
    assert.ok(s);
  }
  const mn = cssNoComments.match(/\.obub \.mn \{([^}]*)\}/)[1];
  assert.doesNotMatch(mn, /ellipsis|max-width/);
  assert.match(renderApp(mkApp({ run: manualDay(1) })), /<span class="mn">Tteok<\/span>/);
});

test('polish 2: stations are spread visually along the counter; cooks use the same mapping; no small slot dots', async () => {
  const { spreadX } = await import('../src/ui/views.mjs');
  const { LAYOUTS } = await import('../src/game/data.mjs');
  const xs = Object.values(LAYOUTS.A.stations).map((p) => spreadX(LAYOUTS.A, p[0]));
  const raw = Object.values(LAYOUTS.A.stations).map((p) => p[0]);
  assert.ok(Math.max(...xs) - Math.min(...xs) < Math.max(...raw) - Math.min(...raw), 'a small shop: the stations sit closer than in the engine grid');
  assert.ok(xs.every((x) => x >= 0 && x <= 5));
  const html = renderApp(mkApp({ run: manualDay(1) }));
  assert.match(html, /class="floorwrap" style="[^"]*--sc:[\d.]+;--sk:[\d.]+;--ky:[\d.]+"/);
  assert.match(cssNoComments, /\.floor \.staff \{ --cx: clamp\(0, calc\(var\(--sc, 0\) \+ \(var\(--x\) - var\(--sc, 0\)\) \* var\(--sk, 1\)\), 10\)/);
  assert.doesNotMatch(html, /class="occ"/);
  assert.equal((html.match(/<span class="lb">/g) || []).length, 5, 'one tag per station');
  assert.match(cssNoComments, /\.staff \.tag \{[^}]*bottom: calc\(100% \+ 22 \* var\(--u\)\)/, 'tag above the head');
});

test('polish 2: demo bar wraps to two lines, Stop has its own slot, and the landscape floor leaves room for the bar', () => {
  const run = manualDay(1);
  const html = renderApp(mkApp({ run, demo: { caption: 'Day: the Order agent routes walk-in, phone and delivery orders.' } }));
  assert.match(html, /<div class="demobar"><p class="dcap"><b>[^<]+<\/b> <span>[^<]+<\/span><\/p><button type="button" data-act="demoStop" class="dstop">/);
  const dcap = cssNoComments.match(/\.demobar \.dcap \{([^}]*)\}/)[1];
  assert.doesNotMatch(dcap, /line-clamp|ellipsis/, 'the caption wraps, never truncated');
  const g = geo({ orient: 'land', demo: {} });
  assert.ok(g.fy + g.fh <= g.H - 66, 'floor ends above the bar');
  assert.match(html, /class="stage land demo"/);
});

test('polish 2: night start is one compact banner toast for 2.5 s, no big card', () => {
  const main = read('src/main.mjs');
  assert.match(main, /toast\('👻 ' \+ T\('night\.banner'[^;]*'night', 2500\)/);
  assert.match(cssNoComments, /\.toast\.k-night \{/);
  const demo = makeDemoCampaign();
  const night = beginStage(demo, 3, DEFAULT_POLICY); openShop(night); playTo(night, 400); proceed(night); playTo(night, 2);
  assert.doesNotMatch(renderApp(mkApp({ run: night, campaign: demo })), /nightbanner/);
});

test('polish 2: menu chalkboard faces the viewer, at most 3 rows, text at least 13 px at 1280x800', () => {
  const rule = cssNoComments.match(/\n\.menuboard \{([^}]*)\}/)[1];
  assert.doesNotMatch(rule, /skew/);
  const k = Math.min(1280 / 880, 800 / 540);
  const li = parseFloat(cssNoComments.match(/\.menuboard li \{[^}]*font-size: (\d+)px/)[1]);
  assert.ok(li * k >= 13, `${li * k}px`);
  const html = renderApp(mkApp({ run: beginStage(makeDemoCampaign(), 3, null) }));
  assert.ok((html.match(/<li><span class="mk">/g) || []).length <= 3);
});

test('polish 2: portrait queue band holds the guests under the shop; bottom controls stay in one row below it', async () => {
  const { queueSpot, QUEUE_MAX, QUEUE_TOP, QUEUE_ROW, QUEUE_ROWS } = await import('../src/ui/views.mjs');
  const g = geo({ orient: 'port' });
  const diamondBottom = g.fy + corner(5, 4, 'bottom')[1] * g.u;
  assert.ok(QUEUE_TOP > diamondBottom, 'queue starts under the floor');
  const spots = Array.from({ length: QUEUE_MAX }, (_, k) => queueSpot(g, k));
  for (const [x] of spots) assert.ok(x - 48 >= 0 && x + 48 <= g.W, 'bubbles fit horizontally');
  const bandEnd = QUEUE_TOP + QUEUE_ROW * QUEUE_ROWS;
  assert.ok(bandEnd <= g.H - 66 - 62, 'room for the demo bar and the corner buttons');
  const html = renderApp(mkApp({ run: manualDay(4), orient: 'port' }));
  assert.match(html, /class="queueband"/);
  assert.match(html, /<div class="guestlayer" style="left:0px;top:0px;width:390px;height:844px;--u:[\d.]+px"/);
});

/* ---------- polish pass 5 (.kiro/specs/cozy-ui/polish-5.md) ---------- */
test('polish 5: station tags sit at the front-bottom edge, staff name tags only show for the selected/hovered cook', () => {
  assert.match(cssNoComments, /\.floor \.st \.lb \{ left: 50%; top: -24px;/);
  assert.match(renderApp(mkApp({ run: manualDay(1) })), /<span class="art st-heat[^>]*>[\s\S]*?<span class="lb">/, 'the tag is inside the sprite box');
  assert.match(cssNoComments, /\.floor \.staff \.tag \{ display: none; \}/);
  assert.match(cssNoComments, /\.floor \.staff\.sel \.tag, \.floor \.staff:hover \.tag, \.floor \.staff:focus-visible \.tag \{ display: block; \}/);
  // the markup keeps the tag (CSS decides when it shows)
  assert.match(renderApp(mkApp({ run: manualDay(1) })), /<em class="tag">Cook 1<\/em>/);
  // the Bunstagram poster stays clear of the wall phone (phone art spans x 223-253 on the right wall)
  assert.ok(SPOTS.poster[0] - 17 >= 249, `poster left edge ${SPOTS.poster[0] - 17}`);
  assert.match(cssNoComments, /\.port \.floor \.poster small \{ font-size: 6\.5px;/);
});

test('polish 5: ghosts are 1.3x larger, their bubble is compact and sits above their own head; Soul saved uses one slot', () => {
  assert.match(cssNoComments, /\.gh \.ghostimg \{[^}]*width: calc\(98 \* var\(--u\)\)/);
  assert.match(cssNoComments, /\.gh \.obub \{[^}]*position: absolute;[^}]*bottom: calc\(100% \+ 6px\)/);
  assert.match(cssNoComments, /\.gh \.obub \.mn \{ display: none; \}/);
  assert.match(cssNoComments, /\.gh\.sel \.obub \.mn \{ display: block;/);
  const main = read('src/main.mjs');
  assert.match(main, /f\.key === 'saved'\) \{ app\.toasts = app\.toasts\.filter\(\(x\) => x\.kind !== 'ghost'\);/);
});

test('polish 5: no "Served" text toast over the board (screen-reader line only), coin pop sits at the pack counter, no green candle', () => {
  const main = read('src/main.mjs');
  assert.match(main, /f\.key === 'served'\) \{ app\.say = T\('toast\.served', p\)/);
  const run = manualDay(1);
  const html = renderApp(mkApp({ run, say: 'Served #1 +₩5,000' }));
  assert.match(html, /<span class="vh">Served #1 \+₩5,000<\/span>/);
  assert.doesNotMatch(html, /class="toast /);
  const coin = renderApp(mkApp({ run, coins: [{ id: 1, text: '+₩5,000', until: 1 }] }));
  assert.match(coin, /<div class="coinlayer" style="left:\d+px;top:\d+px"/);
  assert.doesNotMatch(backdrop(run), /Candle%20flames\/Green|Candle%20\(3\)/);
});

test('polish 5: portrait queue band is tall enough to hold a three-line delivery bubble', async () => {
  const { QUEUE_TOP, QUEUE_ROW, QUEUE_ROWS, QUEUE_FEET } = await import('../src/ui/views.mjs');
  // feet + timer chip (18) + gaps (4) + bubble with three text lines (44) must end inside the dashed band
  assert.ok(QUEUE_TOP + QUEUE_FEET + 18 + 4 + 44 <= QUEUE_TOP + QUEUE_ROW * QUEUE_ROWS - 3);
});

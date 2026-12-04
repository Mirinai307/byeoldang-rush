import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import http from 'node:http';
import { KEYS, DICT, t, LANGS } from '../src/i18n.mjs';
import { renderApp, planView, makeCtx, esc, logText } from '../src/ui/views.mjs';
import { parseSave, SAVE_KEY } from '../src/ui/store.mjs';
import { newCampaign, openShop, proceed, tick, applyResult, queuePost, assignOrder, markGuide, buy } from '../src/game/engine.mjs';
import { beginStage, step, playHeadless, makeDemoCampaign, shadowCompare } from '../src/game/runner.mjs';
import { DEFAULT_POLICY } from '../src/game/policy/schema.mjs';
import { MENU, INGREDIENTS, STAGES, GUIDE_IDS, GUIDE_SPICE } from '../src/game/data.mjs';
import { buildPlan } from '../src/game/plan.mjs';
import { createAppServer, resolveAsset } from '../scripts/serve.mjs';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const clone = (o) => JSON.parse(JSON.stringify(o));

/* ---------- i18n ---------- */
test('i18n: EN and KO have identical key sets and no empty strings', () => {
  assert.deepEqual(Object.keys(DICT.en).sort(), Object.keys(DICT.ko).sort());
  assert.deepEqual(LANGS, ['en', 'ko']);
  for (const k of KEYS) for (const l of LANGS) assert.ok(DICT[l][k] && DICT[l][k].trim().length > 0, `${l}:${k}`);
});

test('i18n: placeholders match between EN and KO', () => {
  const ph = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');
  for (const k of KEYS) assert.equal(ph(DICT.en[k]), ph(DICT.ko[k]), k);
  assert.equal(t('en', 'nope.key'), '⟦nope.key⟧');
  assert.equal(t('ko', 'hud.pause'), '일시정지');
  assert.equal(t('en', 'stage.needClear', { n: 2 }), 'Clear stage 2 first');
});

test('i18n: every key used by the UI code exists', () => {
  const files = ['src/ui/views.mjs', 'src/main.mjs', 'src/game/plan.mjs'].map(read).join('\n');
  const used = new Set();
  for (const m of files.matchAll(/\bT\('([A-Za-z0-9_.\-]+)'/g)) used.add(m[1]);
  for (const m of files.matchAll(/\btr\((?:app\.lang|lang|'en'), '([A-Za-z0-9_.\-]+)'/g)) used.add(m[1]);
  for (const m of files.matchAll(/\bL\('([A-Za-z0-9_.\-]+)'/g)) used.add(m[1]);
  for (const m of files.matchAll(/\bcap: '(demo\.step\.[a-z]+)'/g)) used.add(m[1]);
  for (const k of used) if (!k.endsWith('.')) assert.ok(KEYS.includes(k), `missing key ${k}`);
  assert.ok(used.size > 100);
});

test('i18n: dynamic keys are all defined', () => {
  const need = [];
  for (const i of Object.keys(INGREDIENTS)) need.push('ing.' + i);
  for (const m of Object.keys(MENU)) need.push('menu.' + m);
  for (const s of ['fridge', 'heat', 'fryer', 'pack', 'phone', 'tablet', 'table']) need.push('st.' + s);
  for (const c of ['walk', 'phone', 'delivery', 'ghost']) need.push('ch.' + c);
  for (const s of ['new', 'queued', 'working', 'cooking', 'ready']) need.push('state.' + s);
  for (const p of ['photo', 'event', 'behind', 'english']) need.push('post.' + p, 'sns.cap.' + p);
  for (const r of ['fast', 'slow', 'ontime', 'soldout', 'left', 'missed', 'late']) need.push('rev.' + r);
  for (const s of STAGES) need.push(`stage.${s.id}.title`, `stage.${s.id}.brief`, `lesson.stage${s.id}`);
  for (const k of ['reserve', 'waste', 'soldout', 'channels', 'balance', 'walk', 'bottleneck', 'patience']) need.push('lesson.' + k);
  for (const g of GUIDE_IDS) for (const f of ['tab', 'title', 'ko', 'what', 'pron', 'eat']) need.push(`guide.${g}.${f}`);
  for (const g of GUIDE_IDS) need.push('guide.spice' + GUIDE_SPICE[g]);
  for (const a of ['order', 'market', 'inventory', 'promo']) need.push(`agent.${a}.name`, `agent.${a}.desc`);
  for (const w of ['day', 'night', 'budget', 'cap']) need.push('why.' + w);
  for (const w of ['Waste', 'Tourist', 'Demand', 'Free']) need.push('promo.reason' + w);
  for (const k of ['served', 'saved', 'cursed', 'left', 'late', 'missed', 'soldout', 'ring', 'night', 'open']) need.push('toast.' + k);
  for (const k of ['market', 'day', 'sunset', 'night', 'report', 'compare', 'plan']) need.push('demo.step.' + k);
  for (const mode of ['manual', 'agent', 'baseline']) need.push('mode.' + mode);
  for (const k of ['space', 'q', 'a', 'num', 'f', 'm', 'g', 'esc']) need.push('help.key.' + k);
  for (const k of ['loop', 'assign', 'phone', 'delivery', 'stock', 'night', 'sns']) need.push('help.' + k);
  // policy labels: every non-enabled field in the schema
  const schema = JSON.parse(JSON.stringify(DEFAULT_POLICY));
  for (const [a, fields] of Object.entries(schema)) if (typeof fields === 'object' && !Array.isArray(fields)) for (const f of Object.keys(fields)) if (f !== 'enabled') need.push(`pol.${a}.${f}`);
  // every log key the agents can write
  const agentSrc = read('src/game/agents.mjs');
  for (const m of agentSrc.matchAll(/logAgent\(run, '[a-z]+', '([a-zA-Z.]+)'/g)) need.push('log.' + m[1]);
  for (const k of need) assert.ok(KEYS.includes(k), `missing ${k}`);
});

/* ---------- views ---------- */
function mkApp(over = {}) {
  return { screen: 'title', lang: 'en', sound: false, reduce: false, campaign: newCampaign(), policy: clone(DEFAULT_POLICY), run: null, speed: 1, paused: false, modal: null, selStaff: 0, layoutSel: null, toasts: [], shadow: null, policyText: null, policyErrors: [], demo: null, tipsOff: false, confirmReset: false, ...over };
}
function assertClean(html, label) {
  assert.ok(html.length > 200, label);
  for (const bad of ['⟦', 'undefined', 'NaN', '[object', 'null</', 'Infinity']) assert.ok(!html.includes(bad), `${label}: contains ${bad} near "${html.slice(Math.max(0, html.indexOf(bad) - 80), html.indexOf(bad) + 60)}"`);
}

function playTo(run, ticks) { for (let i = 0; i < ticks && (run.phase === 'day' || run.phase === 'night'); i++) step(run); }

test('views: every screen renders cleanly in EN and KO (no missing keys, NaN or undefined)', () => {
  const demo = makeDemoCampaign();
  const stage3 = beginStage(demo, 3, DEFAULT_POLICY);
  const stage1 = beginStage(newCampaign(), 1, null);
  const stage4c = newCampaign(); stage4c.cleared = { 1: true, 2: true, 3: true };
  const stage4 = beginStage(stage4c, 4, DEFAULT_POLICY);
  const day = beginStage(demo, 3, DEFAULT_POLICY); openShop(day); playTo(day, 140);
  const dayManual = beginStage(newCampaign(), 1, null); openShop(dayManual); playTo(dayManual, 30);
  const night = beginStage(demo, 3, DEFAULT_POLICY); openShop(night); playTo(night, 400); proceed(night); playTo(night, 60);
  const sunsetOk = beginStage(demo, 3, DEFAULT_POLICY); openShop(sunsetOk); playTo(sunsetOk, 400);
  const sunsetBad = beginStage(newCampaign(), 1, null); openShop(sunsetBad); playTo(sunsetBad, 400);
  const done = playHeadless(demo, 3, DEFAULT_POLICY);
  const failed = playHeadless(newCampaign(), 2, null);
  const shadow = shadowCompare(done.run, DEFAULT_POLICY);
  assert.equal(sunsetOk.phase, 'sunset');
  assert.equal(sunsetBad.phase, 'sunset');
  assert.equal(night.shift, 'night');

  const apps = [
    ['title', mkApp()],
    ['stages fresh', mkApp({ screen: 'stages' })],
    ['stages cleared', mkApp({ screen: 'stages', campaign: done.campaign })],
    ['market1', mkApp({ screen: 'market', run: stage1 })],
    ['market3 agents', mkApp({ screen: 'market', run: stage3, campaign: demo })],
    ['market4 layout', mkApp({ screen: 'market', run: stage4, layoutSel: 'heat', campaign: stage4c })],
    ['play day agents', mkApp({ screen: 'play', run: day, campaign: demo })],
    ['play day manual (tips)', mkApp({ screen: 'play', run: dayManual })],
    ['play night', mkApp({ screen: 'play', run: night, campaign: demo })],
    ['sunset ok', mkApp({ screen: 'play', run: sunsetOk, campaign: demo })],
    ['sunset bad', mkApp({ screen: 'play', run: sunsetBad })],
    ['report cleared', mkApp({ screen: 'report', run: done.run, campaign: done.campaign })],
    ['report compare', mkApp({ screen: 'report', run: done.run, campaign: done.campaign, shadow })],
    ['report failed', mkApp({ screen: 'report', run: failed.run, campaign: failed.campaign })],
    ['agents', mkApp({ screen: 'agents', campaign: done.campaign, run: done.run })],
    ['agents errors', mkApp({ screen: 'agents', campaign: done.campaign, policyErrors: ['x: bad <b>'], policyText: '{bad' })],
    ['plan', mkApp({ screen: 'plan', campaign: done.campaign })],
    ['modal guide', mkApp({ modal: { type: 'guide', id: 'eomuk' } })],
    ['modal help', mkApp({ modal: { type: 'help' } })],
    ['modal settings', mkApp({ modal: { type: 'settings' }, confirmReset: true })],
    ...STAGES.map((s) => [`modal brief ${s.id}`, mkApp({ screen: 'stages', modal: { type: 'brief', id: s.id } })]),
    ['demo bar', mkApp({ demo: { caption: 'x' }, screen: 'market', run: stage3, campaign: demo })],
  ];
  for (const [label, app] of apps) for (const lang of LANGS) assertClean(renderApp({ ...app, lang }), `${label} [${lang}]`);
});

test('views: Korean render uses Korean UI text, English render uses the real Korean menu names with glosses', () => {
  const run = beginStage(newCampaign(), 1, null); openShop(run); run.sched = [{ at: 1, channel: 'walk', menuId: 'original', qty: 1, tourist: true, i: 0 }];
  playTo(run, 5);
  const en = renderApp(mkApp({ screen: 'play', run }));
  const ko = renderApp(mkApp({ screen: 'play', run, lang: 'ko' }));
  assert.match(en, /별당 원조 떡볶이/);
  assert.match(en, /Byeoldang Original Tteokbokki/);
  assert.match(ko, /주문표/);
  assert.doesNotMatch(ko, /class="gloss"/);
});

test('views: horror UI carries function (sun bar, numeric ghost timers + icons, cursed station, souls counter)', () => {
  const demo = makeDemoCampaign();
  const night = beginStage(demo, 3, DEFAULT_POLICY); openShop(night); playTo(night, 400); proceed(night); playTo(night, 90);
  const html = renderApp(mkApp({ screen: 'play', run: night, campaign: demo }));
  assert.match(html, /role="progressbar"/);
  assert.match(html, /theme-night/);
  assert.match(html, /ch-ghost/);
  assert.match(html, /\d+m left/);
  assert.doesNotMatch(html, /T-\d+/);
  assert.match(html, /[👻👺🏮] \d+m left/u);
  assert.match(html, /class="souls[ "]/);
  assert.match(html, /saved/);
  // cursed station: force a pressure value
  const day = beginStage(demo, 3, null); openShop(day);
  day.stations.fryer.pressure = 9;
  const dh = renderApp(mkApp({ screen: 'play', run: day, campaign: demo }));
  assert.match(dh, /st-fryer[^"]*cursed/);
  assert.match(dh, /💀 9/);
  const d0 = renderApp(mkApp({ screen: 'play', run: day, campaign: demo }));
  assert.match(d0, /--dusk:0\.000/);
  playTo(day, 180);
  assert.match(renderApp(mkApp({ screen: 'play', run: day, campaign: demo })), /--dusk:0\.5/);
});

test('views: urgent tickets show a warning sign and number (colour is never the only signal); channel icons differ', () => {
  const c = makeDemoCampaign();
  const run = beginStage(c, 3, DEFAULT_POLICY); openShop(run); run.sched = [];
  run.sched.push({ at: 1, channel: 'delivery', menuId: 'original', qty: 1, tourist: false, i: 0 }, { at: 1, channel: 'walk', menuId: 'original', qty: 1, tourist: true, i: 1 });
  tick(run);
  run.orders.find((o) => o.channel === 'walk').patienceLeft = 4;
  const html = renderApp(mkApp({ screen: 'play', run, campaign: c }));
  assert.match(html, /⚠ ⏳ patience 4/);
  assert.match(html, /🛵 rider in/);
  assert.match(html, /🌏 Tourist/);
  assert.match(html, /aria-label="Send ticket \d+ to cook 1"/);
});

test('views: escaping of text values', () => {
  assert.equal(esc('<img src=x onerror=1>&"\''), '&lt;img src=x onerror=1&gt;&amp;&quot;&#39;');
  const html = renderApp(mkApp({ screen: 'agents', policyErrors: ['<script>alert(1)</script>'], policyText: '</textarea><script>1</script>' }));
  assert.ok(!html.includes('<script>alert'));
  assert.ok(!html.includes('</textarea><script>'));
});

test('views: 390px layout rules exist (no fixed wide widths) and motion/print rules are present', () => {
  const css = read('src/styles.css');
  assert.match(css, /@media \(max-width: 520px\)/);
  assert.match(css, /prefers-reduced-motion: reduce/);
  assert.match(css, /\.reduce \*/);
  assert.match(css, /@media print/);
  assert.match(css, /:focus-visible/);
  assert.ok(!/(?<![-\w])width:\s*\d{4,}px/.test(css));
  assert.doesNotMatch(css, /https?:\/\//, 'no external assets or CDNs');
  const html = read('index.html');
  assert.match(html, /name="viewport"/);
  assert.doesNotMatch(html, /https?:\/\/(?!json-schema)/);
});

test('plan view renders for both languages; printable markup present', () => {
  const c = makeDemoCampaign();
  const plan = buildPlan(c, DEFAULT_POLICY);
  for (const lang of LANGS) {
    const html = planView(makeCtx(mkApp({ lang })), plan);
    assertClean(html, `plan ${lang}`);
    assert.match(html, /class="printable"/);
  }
});

test('log text: every agent decision of a full run renders in both languages', () => {
  const out = playHeadless(makeDemoCampaign(), 3, DEFAULT_POLICY);
  const keys = new Set(out.run.log.map((e) => e.key));
  assert.ok(keys.size >= 6, [...keys].join());
  for (const lang of LANGS) for (const e of out.run.log) {
    const txt = logText(makeCtx(mkApp({ lang })), e);
    assert.ok(!txt.includes('⟦') && !txt.includes('{'), `${lang} ${e.key}: ${txt}`);
  }
});

/* ---------- action wiring ---------- */
test('every button/checkbox action in the views has a handler in main.mjs', () => {
  const views = read('src/ui/views.mjs');
  const main = read('src/main.mjs');
  const acts = new Set();
  for (const m of views.matchAll(/btn\('([A-Za-z]+)'/g)) acts.add(m[1]);
  for (const m of views.matchAll(/data-act="([A-Za-z]+)"/g)) acts.add(m[1]);
  const actionsBlock = main.slice(main.indexOf('const actions = {'), main.indexOf('const changes = {'));
  const handled = new Set([...actionsBlock.matchAll(/^  ([A-Za-z]+): /gm)].map((m) => m[1]));
  for (const a of acts) assert.ok(handled.has(a), `no handler for data-act "${a}"`);
  const changesBlock = main.slice(main.indexOf('const changes = {'), main.indexOf('root.addEventListener'));
  const ch = new Set([...changesBlock.matchAll(/^  ([A-Za-z]+): /gm)].map((m) => m[1]));
  for (const m of views.matchAll(/data-change="([A-Za-z]+)"/g)) assert.ok(ch.has(m[1]) || m[1] === 'policyText', `no change handler for ${m[1]}`);
  assert.ok(acts.size > 30);
});

test('flow with no dead ends: each screen offers a way forward', () => {
  const demo = makeDemoCampaign();
  const done = playHeadless(demo, 3, DEFAULT_POLICY);
  const checks = [
    [renderApp(mkApp()), /data-act="nav" data-v="stages"/],
    [renderApp(mkApp({ screen: 'stages' })), /data-act="brief" data-v="1"/],
    [renderApp(mkApp({ screen: 'stages', modal: { type: 'brief', id: 1 } })), /data-act="startStage" data-v="1"/],
    [renderApp(mkApp({ screen: 'market', run: beginStage(newCampaign(), 1, null) })), /data-act="openShop"/],
    [renderApp(mkApp({ screen: 'report', run: done.run, campaign: done.campaign })), /data-act="startNext"/],
    [renderApp(mkApp({ screen: 'report', run: playHeadless(newCampaign(), 1, null).run })), /data-act="retry"/],
    [renderApp(mkApp({ screen: 'plan' })), /data-act="planDownload"/],
  ];
  for (const [html, re] of checks) assert.match(html, re);
  const sunset = beginStage(demo, 3, DEFAULT_POLICY); openShop(sunset); playTo(sunset, 400);
  assert.match(renderApp(mkApp({ screen: 'play', run: sunset, campaign: demo })), /data-act="proceed"/);
  const locked = renderApp(mkApp({ screen: 'stages' }));
  assert.match(locked, /disabled/);
});

test('stage 1 onboarding tips appear for new players only', () => {
  const run = beginStage(newCampaign(), 1, null); openShop(run);
  assert.match(renderApp(mkApp({ screen: 'play', run })), /role="note"/);
  const cleared = newCampaign(); cleared.cleared[1] = true;
  assert.doesNotMatch(renderApp(mkApp({ screen: 'play', run, campaign: cleared })), /class="tipcard"/);
});

test('guide cards: unlock marks them seen; each card has pronunciation, spice and how to eat', () => {
  const c = newCampaign();
  markGuide(c, 'gimmari'); markGuide(c, 'gimmari');
  assert.deepEqual(c.guideSeen, ['gimmari']);
  for (const g of GUIDE_IDS) {
    const html = renderApp(mkApp({ modal: { type: 'guide', id: g } }));
    assert.match(html, /How to say it/);
    assert.match(html, /Spice level/);
    assert.match(html, /How to eat it/);
  }
  assert.match(t('en', 'guide.tteokbokki.pron'), /tteok-bok-ki/);
  assert.equal(GUIDE_SPICE.tteokbokki > 0, true);
});

/* ---------- polish pass: toasts, environment, staff, night, mobile ---------- */
test('toasts: at most 2 are shown, inline in the HUD on the play screen (never over the board or log)', async () => {
  const { visibleToasts, toastsHtml, MAX_TOASTS } = await import('../src/ui/views.mjs');
  const many = [1, 2, 3, 4, 5].map((n) => ({ text: `served ${n}`, kind: 'good', until: 1 }));
  assert.equal(MAX_TOASTS, 2);
  assert.deepEqual(visibleToasts(many).map((x) => x.text), ['served 4', 'served 5']);
  assert.equal((toastsHtml({ toasts: many }, false).match(/class="toast /g) || []).length, 2);
  const run = beginStage(newCampaign(), 1, null); openShop(run);
  const play = renderApp(mkApp({ screen: 'play', run, toasts: many }));
  assert.equal((play.match(/class="toast /g) || []).length, 2);
  assert.equal((play.match(/class="toasts/g) || []).length, 1, 'only one toast container');
  assert.ok(play.indexOf('class="toasts inline"') > play.indexOf('<header class="hud">') && play.indexOf('class="toasts inline"') < play.indexOf('</header>'));
  const main = read('src/main.mjs');
  assert.match(main, /app\.toasts\.slice\(-2\)/);
  assert.match(main, /ms = 2400/);
  const css = read('src/styles.css');
  assert.match(css, /\.toasts \{ position: fixed; right:/);
  assert.match(css, /\.toasts\.inline \{ position: static;/);
});

test('shop environment: bilingual menu board with real prices, window, door, queue, tables with guests, rider', () => {
  const run = beginStage(makeDemoCampaign(), 3, null);
  // manual run: stage 3 gives no free stock, so shop first; with zero stock walk-ins leave at once and nobody waits at the door
  for (const ing of Object.keys(INGREDIENTS)) assert.ok(buy(run, ing, 2), `buy ${ing}`);
  openShop(run);
  run.sched = [{ at: 1, channel: 'walk', menuId: 'original', qty: 1, tourist: true, i: 0 }, { at: 1, channel: 'walk', menuId: 'original', qty: 1, tourist: false, i: 1 }];
  playTo(run, 3);
  const html = renderApp(mkApp({ screen: 'play', run }));
  assert.match(html, /class="shopfront" aria-hidden="true"/);
  assert.match(html, /class="menuboard"/);
  assert.match(html, /별당 원조 떡볶이/);
  assert.match(html, /class="me">Byeoldang Original Tteokbokki/);
  assert.match(html, /₩5,000/);
  assert.match(html, /class="window"/);
  assert.match(html, /class="door"/);
  assert.match(html, /class="counter"/);
  assert.match(html, /OPEN 영업중/);
  assert.match(html, /class="cust/, 'customers wait at the door');
  const ko = renderApp(mkApp({ screen: 'play', run, lang: 'ko' }));
  assert.match(ko, /class="me">Byeoldang Original/, 'menu board is bilingual in Korean UI too');
  assert.match(ko, /5,000원/);
  // seated guest at a table once cooking
  const o = run.orders.find((x) => x.channel === 'walk');
  o.state = 'cooking';
  assert.match(renderApp(mkApp({ screen: 'play', run })), /class="blk table"[^>]*><span class="top">🍽️<\/span><i class="sit/);
  // rider waits at the door
  const dRun = beginStage(makeDemoCampaign(), 3, DEFAULT_POLICY); openShop(dRun);
  dRun.sched = [{ at: 1, channel: 'delivery', menuId: 'original', qty: 1, tourist: false, i: 0 }];
  playTo(dRun, 2);
  const d = dRun.orders.find((x) => x.channel === 'delivery');
  d.state = 'ready';
  assert.match(renderApp(mkApp({ screen: 'play', run: dRun })), /class="rider"/);
  // window light follows the clock through --dusk
  assert.match(read('src/styles.css'), /\.window::after \{[^}]*opacity: var\(--dusk/);
});

test('staff: carried item, speech bubble, tile transition, and idle text is correct when a task is queued', () => {
  const run = beginStage(newCampaign(), 1, null); openShop(run);
  run.sched = [{ at: 1, channel: 'walk', menuId: 'original', qty: 1, tourist: false, i: 0 }];
  playTo(run, 2);
  const o = run.orders[0];
  const s = run.staff[0];
  s.cur = null; o.state = 'queued'; o.staff = 0; if (!s.queue.includes(o.id)) s.queue.push(o.id);
  let html = renderApp(mkApp({ screen: 'play', run }));
  assert.match(html, new RegExp(`Next: ticket #${o.id}`));
  assert.doesNotMatch(html, /class="status">💤/);
  assert.match(html, /class="staff[^"]*idle/);
  // empty queue: really idle
  s.queue = []; o.state = 'served';
  assert.match(renderApp(mkApp({ screen: 'play', run })), /class="status">💤/);
  // walking with a dish
  o.state = 'working'; o.step = 1; s.cur = { kind: 'order', orderId: o.id, phase: 'walk', path: [[2, 2]], work: 0 };
  html = renderApp(mkApp({ screen: 'play', run }));
  assert.match(html, /class="staff[^"]*walking/);
  assert.match(html, /<i class="carry">🍲<\/i>/);
  assert.match(html, /class="say"><span class="sic">🚶<\/span><span class="stx">/);
  const css = read('src/styles.css');
  assert.match(css, /\.staff \{[^}]*transition: left var\(--tick/);
  assert.match(css, /\.staff\.walking \.cook \{ animation: walkbob/);
  assert.match(html, /--tick:\d+ms/);
});

test('night: floating ghosts with numeric timers, vignette + flicker, stinger sound only when sound is on', async () => {
  const demo = makeDemoCampaign();
  const night = beginStage(demo, 3, DEFAULT_POLICY); openShop(night); playTo(night, 400); proceed(night); playTo(night, 90);
  const html = renderApp(mkApp({ screen: 'play', run: night, campaign: demo }));
  assert.match(html, /class="gh" style="--gx:\d+%;--gy:\d+%"><b class="gt"><span class="gi">[👻👺🏮]<\/span> \d+m left<\/b><svg class="ghostsvg g\d"/u);
  assert.match(html, /AFTER HOURS/);
  const css = read('src/styles.css');
  assert.match(css, /\.theme-night \.dim \{ background: radial-gradient/);
  assert.match(css, /\.theme-night \.dim::after[^}]*animation: lampflick/);
  assert.match(css, /\.reduce \*::after/, 'reduce-motion switch also stops pseudo-element animation');
  assert.match(css, /\.gh \{[^}]*animation: ghin/);
  assert.match(css, /\.st\.cursed \{[^}]*box-shadow/);
  // text colour must come from the theme, not from :root (this made night HUD text unreadable)
  assert.match(css, /\.app \{[^}]*color: var\(--ink\)/);
  const audio = read('src/ui/audio.mjs');
  assert.match(audio, /stinger: \(\) =>/);
  assert.match(read('src/main.mjs'), /night: \['night', 'ghost', 'stinger'\]/);
  const { sfx } = await import('../src/ui/audio.mjs');
  assert.doesNotThrow(() => sfx('stinger', false)); // muted: no AudioContext is touched
});

test('contrast: night palette text/background pairs meet WCAG AA (4.5:1)', () => {
  const lum = (hex) => { const v = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
  const css = read('src/styles.css');
  const night = css.match(/\.app\.theme-night \{([^}]*)\}/)[1];
  const v = (name) => night.match(new RegExp(`--${name}: (#[0-9a-f]{6})`, 'i'))[1];
  assert.ok(ratio(v('ink'), v('card')) >= 4.5);
  assert.ok(ratio(v('muted'), v('card')) >= 4.5);
  assert.ok(ratio(v('ink'), v('paper')) >= 4.5);
  assert.ok(ratio('#ffffff', '#3b2754') >= 4.5, 'station tile at night');
  assert.ok(ratio('#ffffff', '#000000') >= 4.5, 'ghost timer pill');
});

test('tickets: no stray dotted edge or punch-hole handle; channel is still shown by icon and word', () => {
  const css = read('src/styles.css');
  assert.doesNotMatch(css, /\.ticket::after/);
  assert.doesNotMatch(css, /\.ticket\.ch-(phone|delivery)[^}]*(dotted|dashed)/);
  const run = beginStage(makeDemoCampaign(), 3, DEFAULT_POLICY); openShop(run);
  run.sched = [{ at: 1, channel: 'delivery', menuId: 'original', qty: 1, tourist: false, i: 0 }];
  playTo(run, 2);
  const html = renderApp(mkApp({ screen: 'play', run }));
  assert.match(html, /🛵<\/span> <b>#\d+<\/b> <span class="chn">Delivery/);
});

test('labels are larger: station labels, stock counts and log text', () => {
  const css = read('src/styles.css');
  const px = (re) => { const m = css.match(re); return m && parseFloat(m[1]); };
  assert.ok(px(/\.st \.lb \{ font-size: clamp\(([\d.]+)rem/) >= 0.6);
  assert.ok(px(/\.logbox, \.log \{ font-size: ([\d.]+)rem/) >= 1);
  assert.ok(px(/\.stk \{[^}]*font-size: ([\d.]+)rem/) >= 1);
  const run = beginStage(newCampaign(), 1, null); openShop(run);
  const html = renderApp(mkApp({ screen: 'play', run }));
  assert.match(html, /class="stk"[^>]*><span class="se"[^>]*>[^<]+<\/span><span class="sn">[^<]+<\/span><b>\d+<\/b>/);
});

test('390px layout: single column grid with shrinkable items, no horizontal overflow rules missing', () => {
  const css = read('src/styles.css');
  assert.match(css, /\.main \{[^}]*grid-template-columns: minmax\(0, 1fr\)/);
  assert.match(css, /\.main > \* \{ min-width: 0; \}/);
  const mobile = css.slice(css.indexOf('@media (max-width: 520px)'));
  assert.match(mobile, /html, body \{ overflow-x: hidden; \}/);
  assert.match(mobile, /\.shopfront/);
  assert.match(mobile, /\.toasts\.inline \{ flex-basis: 100%/);
  assert.match(css, /@media \(min-width: 900px\) \{ \.main \{ grid-template-columns: minmax\(0, 1\.5fr\) minmax\(320px, 1fr\)/);
});

/* ---------- design pass 2: cozy day shop, haunted night, dusk, HUD, mobile, title ---------- */
const cssRule = (css, sel) => { const i = css.indexOf(sel + ' {'); assert.ok(i >= 0, `css rule ${sel}`); return css.slice(i, css.indexOf('}', i)); };
const lumOf = (hex) => { const v = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
const ratioOf = (a, b) => { const [x, y] = [lumOf(a), lumOf(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };

test('art: stations, people, cooks, rider and ghosts are inline SVG with no external references', async () => {
  const art = await import('../src/ui/art.mjs');
  const parts = [
    ...['heat', 'fryer', 'fridge', 'pack', 'phone', 'tablet'].map((s) => art.stationArt(s)),
    art.stationArt('phone', { ringing: true }), art.crackArt(), art.personArt(3, true), art.personArt(4, false), art.cookArt(0), art.cookArt(1),
    art.riderArt(), art.ghostArt(0), art.ghostArt(1), art.ghostArt(2), art.lampArt(), art.titleArt(),
  ];
  for (const s of parts) {
    assert.match(s, /^<svg /);
    assert.match(s, /aria-hidden="true"/);
    assert.doesNotMatch(s, /https?:|<image|<img|xlink:href|url\((?!#)/);
  }
  assert.match(art.stationArt('heat'), /class="steam"/, 'pot has steam');
  assert.match(art.stationArt('heat'), /#d8381f/, 'pot is red');
  assert.match(art.stationArt('fryer'), /class="bub b1"/, 'fryer has bubbling oil');
  assert.match(art.stationArt('phone', { ringing: true }), /class="art-svg art-phone ringing"/);
  assert.equal(art.stationArt('nope'), '');
  assert.match(art.personArt(1, true), /class="person tour"/);
  assert.match(art.ghostArt(0), /fill-opacity/, 'ghosts are translucent');
  const title = art.titleArt();
  assert.match(title, /preserveAspectRatio="xMidYMax slice"/);
  assert.match(title, /별당 분식/);
  assert.match(title, /clip-path="url\(#tnightclip\)"/, 'half day, half haunted');
  assert.match(title, /符/, 'talismans on the haunted half');
});

test('day scene: drawn stations, big named cooks with an attached task bubble, seated guests, bilingual menu board', () => {
  const run = beginStage(makeDemoCampaign(), 3, null);
  for (const ing of Object.keys(INGREDIENTS)) buy(run, ing, 2);
  openShop(run);
  run.sched = [{ at: 1, channel: 'walk', menuId: 'original', qty: 1, tourist: true, i: 0 }, { at: 1, channel: 'walk', menuId: 'original', qty: 1, tourist: false, i: 1 }];
  playTo(run, 3);
  const html = renderApp(mkApp({ screen: 'play', run }));
  assert.match(html, /class="scene"/);
  for (const st of ['heat', 'fryer', 'fridge', 'pack', 'phone']) assert.match(html, new RegExp(`class="st st-${st}[^"]*"[^>]*>\\s*<span class="art"><svg class="art-svg art-${st}`));
  assert.match(html, /class="cook"><svg class="cooksvg"/);
  assert.match(html, /<em class="tag">Cook 1<\/em>/);
  assert.match(renderApp(mkApp({ screen: 'play', run, lang: 'ko' })), /<em class="tag">직원 1<\/em>/);
  assert.match(html, /<span class="say"><span class="sic">/);
  assert.match(html, /class="cust tour"><svg class="person tour"/, 'tourists queue at the door');
  assert.match(html, /class="awning"/);
  assert.doesNotMatch(html, /class="em"/, 'emoji station icons are gone');
  run.orders.find((o) => o.channel === 'walk').state = 'cooking';
  assert.match(renderApp(mkApp({ screen: 'play', run })), /<i class="sit[^"]*"><svg class="person/, 'guest sits at the table');
  const css = read('src/styles.css');
  assert.ok(parseFloat(cssRule(css, '.scene .menuboard .mk').match(/font-size: ([\d.]+)rem/)[1]) >= 1.1, 'Korean dish names are large');
  assert.ok(parseFloat(cssRule(css, '.scene .menuboard b').match(/font-size: ([\d.]+)rem/)[1]) >= 1.1, 'price is large');
  assert.match(cssRule(css, '.scene .menuboard .me'), /font-size: \.8\d?rem/, 'English line under it');
  // cook sprite is about twice the old 1.7rem emoji: 1.15 floor-cells wide and 1.5x taller than wide
  assert.match(cssRule(css, '.scene .staff .cook'), /width: calc\(var\(--cw\) \* 1\.15\)/);
  assert.match(cssRule(css, '.scene .floor'), /container-type: inline-size/);
  assert.match(cssRule(css, '.scene .floor'), /aspect-ratio: 11 \/ 6\.4/, 'less empty floor than the old 11 / 7');
  assert.match(css, /@keyframes steam/);
  assert.match(css, /@keyframes bub /);
});

test('night scene: ghosts at tables and door with minute timers, cursed station cracks, fog, lamp, talismans, shake on a curse', () => {
  const demo = makeDemoCampaign();
  const night = beginStage(demo, 3, DEFAULT_POLICY); openShop(night); playTo(night, 400); proceed(night); playTo(night, 90);
  night.stations.heat.pressure = 99;
  const html = renderApp(mkApp({ screen: 'play', run: night, campaign: demo }));
  assert.match(html, /class="fogwrap"/);
  assert.equal((html.match(/class="fog f\d"/g) || []).length, 3, 'three fog layers');
  assert.match(html, /class="lamp"><svg class="lampsvg"/);
  assert.match(html, /class="cone"/);
  assert.equal((html.match(/class="talisman t\d">符/g) || []).length, 3);
  assert.match(html, /class="sign after"/);
  assert.match(html, /<svg class="crack"/, 'cursed station is cracked');
  assert.match(html, /st-heat[^"]*cursed/);
  assert.match(html, /class="gh"/);
  assert.doesNotMatch(renderApp(mkApp({ screen: 'play', run: night, campaign: demo, hit: false })), /class="scene hit"/);
  assert.match(renderApp(mkApp({ screen: 'play', run: night, campaign: demo, hit: true })), /class="scene hit"/);
  const day = beginStage(demo, 3, DEFAULT_POLICY); openShop(day);
  assert.doesNotMatch(renderApp(mkApp({ screen: 'play', run: day, campaign: demo })), /class="fogwrap"|class="lamp"|class="talisman/);
  const css = read('src/styles.css');
  assert.match(cssRule(css, '.fog'), /animation: fogdrift/);
  assert.match(cssRule(css, '.lamp .cone'), /animation: lampcone/);
  assert.match(cssRule(css, '.scene.hit .shopfront, .scene.hit .floor, .scene.hit .ghostlayer'), /animation: boardshake/);
  assert.match(cssRule(css, '.theme-night .dim'), /radial-gradient/, 'screen-edge vignette');
  assert.match(cssRule(css, '.scene .st.cursed'), /rgba\(255, 40, 30/, 'red glow');
  // palette is blue-black, not purple, and the demo banner has no bright blue block
  assert.match(css, /\.app\.theme-night \{ --paper: #070b16;/);
  assert.doesNotMatch(cssRule(css, '.demobar'), /#1a73e8/);
  assert.match(css, /\.theme-night \.demobar/);
  // reduce motion switches off fog drift, flicker and shake (blanket rule + explicit fog rule)
  assert.match(css, /\.reduce \*, \.reduce \*::before, \.reduce \*::after \{ animation: none !important/);
  assert.match(css, /\.reduce \.duskfx, \.reduce \.fog \{ animation: none !important; \}/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{ \*, \*::before, \*::after \{ animation: none !important/);
  // the curse feed event drives the shake
  assert.match(read('src/main.mjs'), /if \(f\.key === 'cursed'\) \{ app\.hit = true;/);
});

test('night contrast (AA) for the pass-2 colours', () => {
  assert.ok(ratioOf('#ffffff', '#d93a2a') >= 4.5, 'primary button at night');
  assert.ok(ratioOf('#ff8a70', '#12081c') >= 4.5, 'AFTER HOURS sign');
  assert.ok(ratioOf('#ffe0d8', '#14091a') >= 4.5, 'night banner');
  assert.ok(ratioOf('#e9eeff', '#0f1a3c') >= 4.5, 'ghost ticket');
  assert.ok(ratioOf('#ffffff', '#000000') >= 4.5, 'ghost timer pill');
  assert.ok(ratioOf('#fff4e2', '#3a1410') >= 4.5, 'demo bar by day');
  assert.ok(ratioOf('#e9eeff', '#0a0f22') >= 4.5, 'demo bar by night');
});

test('dusk cinematic: red-to-dark sky, big title (EN/KO), OPEN sign flips, card fades in after it; off under reduced motion', () => {
  const demo = makeDemoCampaign();
  const ok = beginStage(demo, 3, DEFAULT_POLICY); openShop(ok); playTo(ok, 400);
  assert.equal(ok.phase, 'sunset');
  const en = renderApp(mkApp({ screen: 'play', run: ok, campaign: demo }));
  assert.match(en, /class="duskfx" aria-hidden="true"><div class="dsky"><\/div><p class="dtitle">The ghosts are coming…<\/p>/);
  assert.match(renderApp(mkApp({ screen: 'play', run: ok, campaign: demo, lang: 'ko' })), /귀신이 온다…/);
  assert.match(en, /class="sign flip"><span class="f1">OPEN 영업중<\/span><span class="f2">AFTER HOURS<\/span>/);
  assert.match(en, /class="overlay dusk-in"/);
  assert.match(en, /data-act="proceed"/, 'no dead end');
  const bad = beginStage(newCampaign(), 1, null); openShop(bad); playTo(bad, 400);
  assert.match(renderApp(mkApp({ screen: 'play', run: bad })), /The lanterns go out…/);
  const css = read('src/styles.css');
  assert.match(cssRule(css, '.duskfx'), /animation: duskout 3s/);
  assert.match(cssRule(css, '.dsky'), /#ff7a3a/);
  assert.match(cssRule(css, '.overlay.dusk-in'), /animation: cardin \.6s 2\.4s both/);
  assert.match(css, /\.reduce \.duskfx \{ display: none; \}/);
  assert.match(css, /prefers-reduced-motion: reduce\) \{\s*\.duskfx \{ display: none; \}/);
  assert.match(read('src/ui/audio.mjs'), /sunset: \(\) => \{\s*tone\(587/, 'ghost chime');
  assert.match(read('src/main.mjs'), /sfx\('sunset', app\.sound\)/);
  assert.match(read('src/main.mjs'), /cap: 'demo\.step\.sunset', min: 5600/, 'demo lingers long enough to show the cinematic and card');
});

test('HUD: one top bar (stage, clock + sun bar, cash, rating, goal), grouped controls with visible labels, timers read "57m left"', () => {
  const demo = makeDemoCampaign();
  const day = beginStage(demo, 3, DEFAULT_POLICY); openShop(day); playTo(day, 40);
  const html = renderApp(mkApp({ screen: 'play', run: day, campaign: demo }));
  assert.match(html, /<div class="hudrow top">/);
  assert.match(html, /class="stat"[^>]*>💰/);
  assert.match(html, /class="goalp stat"/);
  assert.match(html, /class="gbar"/);
  assert.doesNotMatch(html, /class="souls/, 'souls counter is the night score, not shown by day');
  assert.match(html, /class="hudctl"/);
  assert.equal((html.match(/class="grp" role="group"/g) || []).length, 2, 'two control groups');
  for (const label of ['Pause', 'Sound', 'Help', 'Guide']) assert.match(html, new RegExp(`<span class="bl"> ${label}</span>`));
  assert.match(html, /data-act="guide"[^>]*title="Bunsik Guide"/, 'icon buttons also have tooltips');
  assert.match(renderApp(mkApp({ screen: 'play', run: day, campaign: demo, lang: 'ko' })), /<span class="bl"> 소리<\/span>/);
  const night = beginStage(demo, 3, DEFAULT_POLICY); openShop(night); playTo(night, 400); proceed(night); playTo(night, 90);
  const nh = renderApp(mkApp({ screen: 'play', run: night, campaign: demo }));
  assert.match(nh, /class="souls stat"/);
  assert.doesNotMatch(nh, /class="goalp/);
  assert.match(nh, /class="timer">(?:⚠ )?[👻👺🏮] \d+m left/u);
  assert.match(renderApp(mkApp({ screen: 'play', run: night, campaign: demo, lang: 'ko' })), /\d+분 남음/);
  assert.equal(t('en', 'ticket.minLeft', { n: 57 }), '57m left');
  assert.equal(t('ko', 'ticket.minLeft', { n: 57 }), '57분 남음');
  assert.doesNotMatch(read('src/ui/views.mjs'), /T-\$\{/);
});

test('phones: board first and scaled to width (no swipe), compact ticket grid, bottom bar, collapsible stock/log, 44px targets', () => {
  const css = read('src/styles.css');
  // all phone-width blocks (the layout fix appended another one)
  const mobile = css.split('@media (max-width: 520px)').slice(1).join('\n@media (max-width: 520px)');
  assert.match(mobile, /button, \.topbar button \{ min-height: 44px; \}/);
  assert.match(mobile, /\.hudctl \{ position: fixed; left: 0; right: 0; bottom: 0;/);
  assert.match(mobile, /\.hudctl button, \.hudrow\.controls button \{ min-width: 44px; min-height: 44px;/);
  assert.match(mobile, /\.ticket \.t4 button \{ min-height: 44px; min-width: 44px;/);
  assert.match(mobile, /\.ticketlist \{ display: grid; grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/);
  assert.match(mobile, /\.collapsible:not\(\.open\) \.pbody \{ display: none; \}/);
  assert.match(mobile, /\.staffchip \{ min-height: 44px;/);
  assert.doesNotMatch(mobile, /(?:\.floor|\.scene|\.boardwrap|\.shopfront)[^{}]*\{[^}]*overflow-x: (?:auto|scroll)/, 'the board never scrolls sideways');
  assert.doesNotMatch(css, /\.scene[^{}]*\{[^}]*(?<![-\w])width: \d+(?:px|rem)/, 'board scales with its container, no fixed width');
  // DOM order: board, then calls/tickets, then stock and log
  const run = beginStage(makeDemoCampaign(), 3, DEFAULT_POLICY); openShop(run); playTo(run, 5);
  const html = renderApp(mkApp({ screen: 'play', run, campaign: makeDemoCampaign() }));
  const at = (s) => html.indexOf(s);
  assert.ok(at('class="scene') < at('class="panel tix"') && at('class="panel tix"') < at('class="panel stockp') && at('class="panel stockp') < at('class="panel logp'));
  assert.match(html, /class="panel stockp collapsible"><div class="phead"><h3>📦 Stock/);
  assert.match(html, /data-act="togglePanel" data-v="stock" aria-expanded="false"/);
  assert.match(renderApp(mkApp({ screen: 'play', run, campaign: makeDemoCampaign(), panels: { stock: true } })), /class="panel stockp collapsible open"[\s\S]*aria-expanded="true"/);
  assert.match(read('src/main.mjs'), /togglePanel: \(d\) =>/);
});

test('title key art: logo over a half-day, half-haunted shop front, still has every way forward', () => {
  for (const lang of LANGS) {
    const html = renderApp(mkApp({ lang }));
    assert.match(html, /class="hero"/);
    assert.match(html, /<svg class="keyart"/);
    assert.match(html, /<h1><span class="t1">[^<]+<\/span><span class="vh">: <\/span><span class="t2">[^<]+<\/span><\/h1>/);
    assert.match(html, /data-act="nav" data-v="stages"/);
    assert.match(html, /data-act="demo"/);
    assertClean(html, `title ${lang}`);
  }
  assert.match(renderApp(mkApp()), /<span class="t1">Byeoldang Rush<\/span>[\s\S]*<span class="t2">Haunted Bunsik<\/span>/);
  const css = read('src/styles.css');
  assert.match(cssRule(css, '.title .hero'), /border: 3px solid #ffd166/);
  assert.match(cssRule(css, '.keyart'), /position: absolute; inset: 0/);
});

/* ---------- persistence ---------- */
test('save: round trip, corrupt data and foreign data are rejected, sound is never restored', () => {
  const c = newCampaign(); c.cash = 123456; c.cleared[1] = true;
  const text = JSON.stringify({ campaign: c, policy: DEFAULT_POLICY, settings: { lang: 'ko', sound: true, reduce: true } });
  const s = parseSave(text);
  assert.equal(s.campaign.cash, 123456);
  assert.equal(s.settings.lang, 'ko');
  assert.equal(s.settings.sound, false);
  assert.equal(s.settings.reduce, true);
  assert.deepEqual(s.policy, DEFAULT_POLICY);
  assert.equal(parseSave('{not json'), null);
  assert.equal(parseSave('{"campaign":{"v":2}}'), null);
  assert.equal(parseSave('null'), null);
  const bad = parseSave(JSON.stringify({ campaign: c, policy: { market: { safetyPct: 9999 } } }));
  assert.equal(bad.policy.market.safetyPct, 100);
  assert.equal(SAVE_KEY, 'byeoldang-rush-v1');
  const mid = newCampaign();
  queuePost(mid, 'photo', 'original');
  assert.equal(parseSave(JSON.stringify({ campaign: mid })).campaign.snsQueue.length, 1);
  void applyResult; void assignOrder;
});

/* ---------- privacy and data rules ---------- */
test('no network calls, no external URLs and no randomness or clocks in the engine', () => {
  const walk = (dir) => readdirSync(new URL('../' + dir, import.meta.url), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${dir}/${e.name}`) : [`${dir}/${e.name}`]));
  const src = walk('src').filter((f) => f.endsWith('.mjs'));
  for (const f of src) {
    const code = read(f);
    const bare = code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"])\/\/.*$/gm, '$1');
    assert.doesNotMatch(bare, /\bfetch\(|XMLHttpRequest|WebSocket|navigator\.sendBeacon|import\(\s*['"]https?:/, `${f} must not use the network`);
    assert.doesNotMatch(bare, /https?:\/\/(?!json-schema\.org)/, `${f} must not reference external URLs`);
    if (f.startsWith('src/game/')) assert.doesNotMatch(bare, /Math\.random|Date\.now|new Date\(|performance\.now|document\.|window\./, `${f} must stay pure`);
  }
  assert.ok(src.length > 10);
});

test('data labelled: only 3 real menu items; ingredient prices are not claimed as real', () => {
  const p = JSON.parse(read('data/lunch-rush.json'));
  assert.equal(p.menu.length, 3);
  assert.match(t('en', 'title.data'), /demo assumption/);
  assert.match(t('en', 'stages.demoNote'), /demo assumptions/);
  assert.match(renderApp(mkApp({ screen: 'market', run: beginStage(makeDemoCampaign(), 3, null), campaign: makeDemoCampaign() })), /demo assumption/);
});

/* ---------- static server ---------- */
function raw(port, path, method = 'GET') {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, path, method }, (res) => { res.resume(); res.on('end', () => resolve(res.statusCode)); });
    req.on('error', reject); req.end();
  });
}

test('static server: serves the app files, refuses everything else, binds to loopback', async () => {
  for (const p of ['/', '/index.html', '/src/main.mjs', '/src/styles.css', '/src/i18n.mjs', '/src/ui/views.mjs', '/src/game/engine.mjs', '/src/game/policy/schema.mjs', '/data/lunch-rush.json']) assert.ok(resolveAsset(p), p);
  for (const p of ['/README.md', '/package.json', '/.git/config', '/.kiro/steering/product.md', '/docs/plan-v3.md', '/tests/engine.test.mjs', '/scripts/serve.mjs', '/src/../package.json', '/%2e%2e/package.json', '/src/%2e%2e/package.json', '/src/', '/src', '/src/game/', '/src\\main.mjs', '/src/main.mjs/../../package.json', '/src/.hidden', '/src/x.exe']) assert.equal(resolveAsset(p), null, p);
  const server = createAppServer();
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const { port, address } = server.address();
  try {
    assert.equal(address, '127.0.0.1');
    for (const p of ['/', '/src/main.mjs', '/src/styles.css', '/src/game/engine.mjs', '/data/lunch-rush.json']) assert.equal(await raw(port, p), 200, p);
    for (const p of ['/package.json', '/src/nope.mjs', '/.git/config', '/src/../package.json']) assert.equal(await raw(port, p), 404, p);
    assert.equal(await raw(port, '/', 'POST'), 405);
  } finally { await new Promise((r) => server.close(r)); }
});

test('every module imported by main.mjs is served by the allow-list (so npm start works)', () => {
  const seen = new Set();
  const visit = (file) => {
    if (seen.has(file)) return;
    seen.add(file);
    assert.ok(resolveAsset('/' + file), `${file} not served`);
    const code = read(file);
    for (const m of code.matchAll(/from '(\.[^']+)'/g)) {
      const dir = file.split('/').slice(0, -1);
      const parts = [...dir];
      for (const seg of m[1].split('/')) { if (seg === '..') parts.pop(); else if (seg !== '.') parts.push(seg); }
      visit(parts.join('/'));
    }
  };
  visit('src/main.mjs');
  assert.ok(seen.size >= 14);
});


/* ---------- shop front layout (regression: counter flex-basis 100% in a nowrap row squeezed the menu board) ---------- */
test('CSS: shop front is a compact grid strip, menu board is readable, bottom bar reserves space', () => {
  const css = read('src/styles.css').replace(/\/\*[\s\S]*?\*\//g, '');
  const fix = css.slice(css.lastIndexOf(':root { --bar-h'));
  const fixBody = (re) => { const m = fix.match(re); assert.ok(m, `missing rule in layout fix: ${re}`); return m[1]; };
  // menu board: Korean names never wrap inside a word
  assert.match(fixBody(/(?:^|\n)\.menuboard\s*\{([^}]*)\}/), /word-break:\s*keep-all/);
  // shop front: grid, menu column at least 40%, height capped
  const sf = fixBody(/\.scene \.shopfront\s*\{([^}]*)\}/);
  assert.match(sf, /display:\s*grid/);
  assert.match(sf, /grid-template-columns:[^;]*minmax\(40%,\s*1fr\)/);
  assert.match(sf, /max-height:\s*190px/);
  // counter sits on its own row across all columns and is not a 100%-basis flex item
  const ct = fixBody(/\.scene \.shopfront > \.counter\s*\{([^}]*)\}/);
  assert.match(ct, /grid-column:\s*1 \/ -1/);
  assert.match(ct, /grid-row:\s*2/);
  assert.doesNotMatch(ct, /flex:/);
  // mobile: shorter strip, same menu column rule, bar height reserved as padding
  const mob = fix.slice(fix.indexOf('@media (max-width: 520px)'));
  assert.ok(mob.startsWith('@media (max-width: 520px)'));
  const msf = mob.match(/\.scene \.shopfront\s*\{([^}]*)\}/)[1];
  assert.match(msf, /max-height:\s*150px/);
  assert.match(msf, /minmax\(40%,\s*1fr\)/);
  assert.match(mob.match(/\.play\s*\{([^}]*)\}/)[1], /padding-bottom:\s*calc\(var\(--bar-h\)/);
  assert.match(mob.match(/\.hudctl\s*\{([^}]*)\}/)[1], /height:\s*calc\(var\(--bar-h\)/);
  // desktop: HUD collapses to two rows so the floor stays above the fold
  const desk = fix.slice(fix.indexOf('@media (min-width: 900px)'), fix.indexOf('@media (max-width: 520px)'));
  assert.match(desk, /\.hudrow\.controls\s*\{\s*display:\s*contents/);
});


/* ---------- polish pass 4 ---------- */
test('polish 4: toast row is in the HUD flow on desktop (no absolute overlay), HUD never overlaps a panel', () => {
  const css = read('src/styles.css').replace(/\/\*[\s\S]*?\*\//g, '');
  const desk = css.slice(css.lastIndexOf('@media (min-width: 900px)'), css.indexOf('@media (max-width: 520px)', css.lastIndexOf('@media (min-width: 900px)')));
  const rule = desk.match(/\.hud \.toasts\.inline\s*\{([^}]*)\}/)[1];
  assert.match(rule, /position:\s*static/);
  assert.doesNotMatch(rule, /position:\s*absolute/);
  assert.doesNotMatch(desk, /top:\s*calc\(100% \+/);
});

test('polish 4: station labels fit and cook badges sit beside the head', () => {
  const run = beginStage(newCampaign(), 1, null); openShop(run);
  const html = renderApp(mkApp({ screen: 'play', run }));
  assert.match(html, /st-pack[^>]*title="Pack/);
  assert.match(html, /<span class="lb">Pack<\/span>/);
  assert.match(renderApp(mkApp({ screen: 'play', run, lang: 'ko' })), /<span class="lb">포장<\/span>/);
  const css = read('src/styles.css');
  const p4 = css.slice(css.lastIndexOf('Polish pass 4'));
  assert.match(cssRule(p4, '.scene .st .lb'), /overflow: visible/);
  assert.match(cssRule(p4, '.scene .staff .say'), /left: calc\(50% \+ var\(--cw\) \* \.42\)/);
  assert.match(cssRule(p4, '.scene .staff.idle .say .stx'), /display: none/);
});

test('polish 4: ghosts are pale, glowing and larger; timer pill is white on black', async () => {
  const art = await import('../src/ui/art.mjs');
  const g = art.ghostArt(0);
  assert.doesNotMatch(g, /fill="#06060f"/, 'no dark silhouette body');
  assert.match(g, /fill="#eef8ff"/);
  const css = read('src/styles.css');
  const w = parseFloat(cssRule(css.slice(css.lastIndexOf('Polish pass 4')), '.gh svg').match(/--cw\) \* ([\d.]+)/)[1]);
  assert.ok(w >= 1.3 * 1.5 - 0.01, `ghost width ${w} cells`);
  assert.match(cssRule(css.slice(css.lastIndexOf('Polish pass 4')), '.gh svg'), /drop-shadow\(0 0 14px rgba\(127, 243, 255, \.85\)\)/);
  assert.ok(ratioOf('#ffffff', '#000000') >= 4.5);
  assert.ok(ratioOf('#7fe9ff', '#000000') >= 4.5, 'timer border on black');
});

test('polish 4: colder night UI, stronger vignette, blackout flicker, handprints, wail sound', async () => {
  const css = read('src/styles.css');
  const p4 = css.slice(css.lastIndexOf('Polish pass 4'));
  assert.match(p4, /\.theme-night \.panel, \.theme-night \.hud/);
  assert.match(p4, /\.theme-night \.ticket \{[^}]*background: #0c1630/);
  assert.match(p4, /rgba\(2, 4, 16, \.8\) 100%/, 'vignette is darker at the edges than before (.6)');
  assert.match(p4, /@keyframes blackout/);
  assert.match(p4, /\.theme-night \.dim::after \{ animation: lampflick 7s infinite, blackout 23s infinite/);
  assert.match(css, /\.reduce \*, \.reduce \*::before, \.reduce \*::after \{ animation: none !important/, 'blackout stops with reduce motion');
  // night ticket text stays AA
  assert.ok(ratioOf('#e9eeff', '#0c1630') >= 4.5);
  assert.ok(ratioOf('#e9eeff', '#0d1a38') >= 4.5);
  const demo = makeDemoCampaign();
  const night = beginStage(demo, 3, DEFAULT_POLICY); openShop(night); playTo(night, 400); proceed(night); playTo(night, 30);
  const html = renderApp(mkApp({ screen: 'play', run: night, campaign: demo }));
  assert.equal((html.match(/class="hand h\d"><svg class="handsvg"/g) || []).length, 2);
  assert.equal((html.match(/class="talisman t\d">符/g) || []).length, 3);
  const day = beginStage(demo, 3, DEFAULT_POLICY); openShop(day);
  assert.doesNotMatch(renderApp(mkApp({ screen: 'play', run: day, campaign: demo })), /class="hand /);
  assert.match(read('src/ui/audio.mjs'), /wail: \(\) =>/);
  assert.match(read('src/main.mjs'), /sfx\('wail', app\.sound\)/);
  const { sfx } = await import('../src/ui/audio.mjs');
  assert.doesNotThrow(() => sfx('wail', false));
  assert.match((await import('../src/ui/art.mjs')).handArt(), /^<svg /);
});

test('polish 4: phone HUD (goal bar under text, no clipping, bottom room for the fixed bar)', () => {
  const css = read('src/styles.css');
  const p4 = css.slice(css.lastIndexOf('Polish pass 4'));
  assert.match(cssRule(p4, '.stat.goalp .gbar'), /position: static/);
  assert.match(cssRule(p4, '.stat.goalp'), /flex-direction: column/);
  assert.match(p4, /\.demobar \{ position: static; \}/, 'demo bar does not cover the HUD on phones');
  assert.match(p4, /\.hudrow\.top \{ flex-wrap: wrap; \}/);
  assert.match(p4, /\.app\[data-screen="play"\] \{ padding-bottom: calc\(var\(--bar-h\) \+ env\(safe-area-inset-bottom\)/);
});

test('polish 4: title has one-line pitch, play + demo first, long text folded away; ghosts are big in the key art', async () => {
  for (const lang of LANGS) {
    const html = renderApp(mkApp({ lang }));
    assert.match(html, /class="pitch1"/);
    assert.ok(html.indexOf('data-act="demo"') < html.indexOf('<details class="about">'));
    const before = html.slice(0, html.indexOf('<details class="about">'));
    assert.doesNotMatch(before, /class="pitch"|class="datanote"|class="foot"/);
    assert.match(html, /<details class="about">[\s\S]*class="datanote"[\s\S]*class="foot"/);
  }
  assert.ok(t('en', 'title.line').length < 80);
  const title = (await import('../src/ui/art.mjs')).titleArt();
  const scales = [...title.matchAll(/translate\(\d+ \d+\) scale\(([\d.]+)\)/g)].map((m) => parseFloat(m[1]));
  assert.ok(scales.length >= 3 && Math.min(...scales) >= 2, `ghost scales ${scales}`);
});

/* ---------- fix 5: ghosts render above the night overlays ---------- */
test('fix 5: ghost layer sits above .dim, fog and vignette, outside the floor stacking context; ghosts are light with a cyan outline', async () => {
  const css = read('src/styles.css').replace(/\/\*[\s\S]*?\*\//g, '');
  const rule = (sel) => { const m = css.match(new RegExp('(?:^|\\n)' + sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ' \\{([^}]*)\\}')); assert.ok(m, `top-level css rule ${sel}`); return m[1]; };
  const z = (sel) => { const m = rule(sel).match(/z-index:\s*(-?\d+)/); assert.ok(m, `${sel} has a z-index`); return Number(m[1]); };
  const ghostZ = z('.ghostlayer');
  for (const sel of ['.dim', '.fogwrap', '.lamp', '.talisman']) assert.ok(ghostZ > z(sel), `ghost layer (${ghostZ}) above ${sel}`);
  assert.ok(ghostZ < z('.overlay'), 'dialogs still cover the ghosts');
  const gl = rule('.ghostlayer');
  assert.match(gl, /position: absolute/);
  assert.match(gl, /filter: none/);
  assert.match(gl, /mix-blend-mode: normal/);
  // no ancestor may form a stacking context or darken: .floorwrap and .scene carry no z-index/filter/transform/opacity/blend
  for (const sel of ['.floorwrap', '.scene']) assert.doesNotMatch(rule(sel), /z-index|filter|transform|opacity|mix-blend-mode|isolation/, sel);
  assert.ok(!css.includes('.scene.hit {'), 'the shake does not transform the shared ancestor');
  // the .gh svg (last rule wins) is fully opaque, glows cyan
  const ghSvg = [...css.matchAll(/(?:^|\n)\.gh svg \{([^}]*)\}/g)].pop()[1];
  assert.match(ghSvg, /opacity: 1/);
  assert.match(ghSvg, /drop-shadow\(0 0 14px rgba\(127, 243, 255, \.85\)\)/);

  // markup: ghosts are inside .ghostlayer, never inside .floor
  const demo = makeDemoCampaign();
  const night = beginStage(demo, 3, DEFAULT_POLICY); openShop(night); playTo(night, 400); proceed(night); playTo(night, 90);
  const html = renderApp(mkApp({ screen: 'play', run: night, campaign: demo }));
  const m = html.match(/<div class="floorwrap"><div class="floor"([\s\S]*?)<\/div><div class="ghostlayer" style="--w:\d+;--h:\d+" aria-hidden="true">([\s\S]*?)<\/div><\/div><\/div>/);
  assert.ok(m, 'floor and ghost layer are siblings');
  assert.doesNotMatch(m[1], /class="gh/, 'no ghost inside the floor');
  assert.match(m[2], /<span data-oid="g\d+" class="gh"/);
  assert.match(html, /class="gh" style="--gx:\d+%;--gy:\d+%"><b class="gt"><span class="gi">[👻👺🏮]<\/span> \d+m left<\/b><svg class="ghostsvg g\d"/u);
  const day = beginStage(demo, 3, DEFAULT_POLICY); openShop(day);
  assert.doesNotMatch(renderApp(mkApp({ screen: 'play', run: day, campaign: demo })), /class="ghostlayer"/);

  // art: light body fill, cyan outline, black hair, translucency only at the hem
  const art = await import('../src/ui/art.mjs');
  assert.ok(lumOf(art.GHOST_BODY) > 0.85, `ghost body ${art.GHOST_BODY} is light`);
  assert.equal(art.GHOST_BODY, '#eef8ff');
  assert.equal(art.GHOST_LINE, '#7ff3ff');
  for (const k of [0, 1, 2]) {
    const g = art.ghostArt(k);
    for (const b of g.matchAll(/class="body" d="[^"]+" fill="(#[0-9a-f]{6})" stroke="(#[0-9a-f]{6})"/g)) {
      assert.ok(lumOf(b[1]) > 0.85, `ghost ${k} body fill ${b[1]} is light`);
      assert.equal(b[2], '#7ff3ff');
    }
    assert.equal((g.match(/fill-opacity/g) || []).length, 1, 'only the hem is translucent');
    assert.match(g, /class="hem"[^>]*fill-opacity="\.55"/);
    assert.match(g, /fill="#05050a"/, 'long black hair');
    assert.match(g, /class="eye"[^>]*fill="#05070d"/, 'dark hollow eyes');
  }
  assert.match(art.ghostArt(0, true), /class="ghostsvg g0 cursed"[\s\S]*class="eye"[^>]*fill="#ff2a2a"/, 'cursed ghost is red-eyed');

  // cursed: timer ran out -> the ghost stays briefly with red eyes and a "Cursed!" pill
  // The fixture runs with agents, so the Order agent has already queued or started the ghosts. Take any ghost whose timer is still
  // running (not yet served or cursed), preferring one that is not about to finish cooking, and let its timer run out.
  const pending = night.orders.filter((o) => o.channel === 'ghost' && ['new', 'queued', 'working', 'cooking'].includes(o.state));
  const g = ['new', 'queued', 'cooking', 'working'].map((s) => pending.find((o) => o.state === s)).find(Boolean);
  assert.ok(g, 'a ghost that is still waiting');
  if (g.state === 'cooking') g.cook = 99;
  if (g.state === 'working') for (const s of night.staff) if (s.cur && s.cur.orderId === g.id) s.cur.work = 99;
  g.patienceLeft = 1; tick(night);
  assert.equal(g.state, 'left');
  const ch = renderApp(mkApp({ screen: 'play', run: night, campaign: demo }));
  assert.match(ch, new RegExp(`data-oid="g${g.id}" class="gh cursed"[^>]*><b class="gt"><span class="gi">💀</span> Cursed!</b><svg class="ghostsvg g\\d cursed"`));
  assert.match(renderApp(mkApp({ screen: 'play', run: night, campaign: demo, lang: 'ko' })), /저주!/);
  assert.match(read('src/main.mjs'), /if \(f\.key === 'cursed'\) \{ app\.hit = true;/, 'curse shakes the board');

  // arrival flash: only at night, never with reduced motion
  assert.match(renderApp(mkApp({ screen: 'play', run: night, campaign: demo, flash: true })), /class="ghflash"/);
  assert.doesNotMatch(renderApp(mkApp({ screen: 'play', run: night, campaign: demo, flash: true, reduce: true })), /class="ghflash"/);
  assert.doesNotMatch(renderApp(mkApp({ screen: 'play', run: day, campaign: demo, flash: true })), /class="ghflash"/);
  assert.match(css, /\.reduce \.ghflash \{ display: none; \}/);
  assert.match(css, /prefers-reduced-motion: reduce\) \{ \.ghflash \{ display: none; \} \}/);
  assert.match(read('src/main.mjs'), /app\.flash = true; flashUntil/);
  assert.match(rule('.gh'), /animation: ghin/, 'fade/scale-in on arrival');

  // darker night floor, station labels stay AA on an opaque pill
  assert.match(rule('.theme-night .scene .floor'), /linear-gradient\(#0a1027, #050816\)/);
  assert.match(rule('.theme-night .scene .st .lb'), /background: #0a1028; color: #e9eeff/);
  assert.ok(ratioOf('#e9eeff', '#0a1028') >= 4.5, 'station label AA');
  assert.ok(lumOf('#eef8ff') / Math.max(lumOf('#0a1027'), 1e-6) > 50, 'ghosts pop against the floor');
});

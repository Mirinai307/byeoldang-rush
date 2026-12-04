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
  assert.match(html, /class="gh[ "]/);
  assert.match(html, /\d+m left/);
  assert.doesNotMatch(html, /T-\d+/);
  assert.match(html, /class="gi">[👻👺🏮]<\/span> \d+m left/u);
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

test('views: urgent guests show a warning sign and number (colour is never the only signal); channel avatars differ', () => {
  const c = makeDemoCampaign();
  const run = beginStage(c, 3, DEFAULT_POLICY); openShop(run); run.sched = [];
  run.sched.push({ at: 1, channel: 'delivery', menuId: 'original', qty: 1, tourist: false, i: 0 }, { at: 1, channel: 'walk', menuId: 'original', qty: 1, tourist: true, i: 1 });
  tick(run);
  run.orders.find((o) => o.channel === 'walk').patienceLeft = 4;
  const html = renderApp(mkApp({ screen: 'play', run, campaign: c }));
  assert.match(html, /class="guest ch-walk st-\w+[^"]*urgent[^"]*"/);
  assert.match(html, /<b class="gt">⚠ ⏳ patience 4<\/b>/);
  assert.match(html, /🛵 rider in/);
  assert.match(html, /class="guest ch-delivery[^"]*"[^>]*>[\s\S]*?<span class="chr rider/);
  assert.match(html, /aria-label="Order \d+: [^"]*Tourist guest[^"]*Tap to select\."/);
  assert.match(html, /<i class="tourico" aria-hidden="true">🌏<\/i>/);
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

/* ---------- game-mode scene: toasts, environment, staff, night ---------- */
const cssRule = (css, sel) => { const i = css.indexOf('\n' + sel + ' {'); assert.ok(i >= 0, `css rule ${sel}`); return css.slice(i, css.indexOf('}', i)); };
const lumOf = (hex) => { const v = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
const ratioOf = (a, b) => { const [x, y] = [lumOf(a), lumOf(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };

test('toasts: at most 2 are shown, floating inside the stage (never a page element)', async () => {
  const { visibleToasts, toastsHtml, MAX_TOASTS } = await import('../src/ui/views.mjs');
  const many = [1, 2, 3, 4, 5].map((n) => ({ text: `served ${n}`, kind: 'good', until: 1 }));
  assert.equal(MAX_TOASTS, 2);
  assert.deepEqual(visibleToasts(many).map((x) => x.text), ['served 4', 'served 5']);
  assert.equal((toastsHtml({ toasts: many }, false).match(/class="toast /g) || []).length, 2);
  const run = beginStage(newCampaign(), 1, null); openShop(run);
  const play = renderApp(mkApp({ screen: 'play', run, toasts: many }));
  assert.equal((play.match(/class="toast /g) || []).length, 2);
  assert.equal((play.match(/class="toasts/g) || []).length, 1, 'only one toast container');
  const stage = play.slice(play.indexOf('<main id="main"'), play.lastIndexOf('</main>'));
  assert.ok(stage.includes('class="toasts inline"'), 'toasts live inside the stage');
  const main = read('src/main.mjs');
  assert.match(main, /app\.toasts\.slice\(-2\)/);
  assert.match(main, /ms = 2400/);
  assert.match(cssRule(read('src/styles.css'), '.toasts'), /position: absolute;[^}]*pointer-events: none/);
});

test('scene: chalkboard with the real names and prices, door with the OPEN sign, wall notice board and poster are objects', () => {
  const run = beginStage(makeDemoCampaign(), 3, null);
  for (const ing of Object.keys(INGREDIENTS)) assert.ok(buy(run, ing, 2), `buy ${ing}`);
  openShop(run);
  run.sched = [{ at: 1, channel: 'walk', menuId: 'original', qty: 1, tourist: true, i: 0 }, { at: 1, channel: 'walk', menuId: 'original', qty: 1, tourist: false, i: 1 }];
  playTo(run, 3);
  const html = renderApp(mkApp({ screen: 'play', run }));
  assert.match(html, /class="menuboard" aria-hidden="true"/);
  assert.match(html, /별당 원조 떡볶이/);
  assert.match(html, /<span class="mt">Original Tteok<\/span><\/span><b>₩5,000<\/b>/, 'the chalkboard is one row of "name price" per dish');
  assert.match(html, /₩5,000/);
  assert.match(html, /<span class="door obj"[^>]*aria-hidden="true"><span class="sign"><span class="f1">OPEN 영업중/, 'by day the door is decoration');
  assert.match(html, /<button type="button" class="notice obj"[^>]*data-act="pop" data-v="notice"/);
  assert.match(html, /<button type="button" class="poster obj"[^>]*data-act="pop" data-v="sns"/);
  assert.match(html, /class="guest ch-walk/, 'customers stand in the shop');
  const ko = renderApp(mkApp({ screen: 'play', run, lang: 'ko' }));
  assert.match(ko, /<span class="mt">원조 떡볶이<\/span>/, 'the menu board follows the UI language');
  assert.match(ko, /5,000원/);
  const m = beginStage(newCampaign(), 1, null);
  assert.match(renderApp(mkApp({ screen: 'market', run: m })), /<button type="button" class="door obj"[^>]*data-act="tapDoor"/, 'in the market the door opens the shop');
  assert.match(read('src/styles.css'), /\.floor \.spooky \.spr \{[^}]*opacity: var\(--dusk, 0\)/);
});

test('staff: cooks are tappable, carry items, have a speech bubble, walk tile to tile, and report queued work', () => {
  const run = beginStage(newCampaign(), 1, null); openShop(run);
  run.sched = [{ at: 1, channel: 'walk', menuId: 'original', qty: 1, tourist: false, i: 0 }];
  playTo(run, 2);
  const o = run.orders[0];
  const s = run.staff[0];
  s.cur = null; o.state = 'queued'; o.staff = 0; if (!s.queue.includes(o.id)) s.queue.push(o.id);
  let html = renderApp(mkApp({ screen: 'play', run }));
  assert.match(html, new RegExp(`Next: ticket #${o.id}`));
  assert.match(html, /<button type="button" class="staff[^"]*idle[^"]*" style="--x:\d+;--y:\d+" data-act="tapStaff" data-v="0"/);
  s.queue = []; o.state = 'served';
  assert.match(renderApp(mkApp({ screen: 'play', run })), /aria-label="Cook 1: 💤 [^"]+"/);
  o.state = 'working'; o.step = 1; s.cur = { kind: 'order', orderId: o.id, phase: 'walk', path: [[2, 2]], work: 0 };
  html = renderApp(mkApp({ screen: 'play', run }));
  assert.match(html, /class="staff[^"]*walking/);
  assert.match(html, /<i class="carry">🍲<\/i>/);
  assert.match(html, /class="say"><span class="sic">🚶<\/span><span class="stx">/);
  const css = read('src/styles.css');
  assert.match(cssRule(css, '.floor .staff'), /transition: left var\(--tick/);
  assert.match(css, /\.chr\[data-anim="walk"\] \{ animation-duration/);
  assert.match(html, /--tick:\d+ms/);
});

test('night: ghosts with numeric timers, vignette + flicker, stinger sound only when sound is on', async () => {
  const demo = makeDemoCampaign();
  const night = beginStage(demo, 3, DEFAULT_POLICY); openShop(night); playTo(night, 400); proceed(night); playTo(night, 90);
  const html = renderApp(mkApp({ screen: 'play', run: night, campaign: demo }));
  assert.match(html, /<button data-oid="g\d+" class="gh[^"]*" style="--gx:\d+%;--gy:\d+%;--drop:\d+px;z-index:\d+" type="button" data-act="tapOrder" data-id="\d+"[^>]*><span class="obub">[\s\S]*?<\/span><b class="gt"><span class="gi">[👻👺🏮]<\/span> \d+m left<\/b><span class="ghostimg (?:cute|creepy)"/u);
  assert.match(html, /AFTER HOURS/);
  const css = read('src/styles.css');
  assert.match(css, /\.theme-night \.dim \{ background: radial-gradient/);
  assert.match(css, /\.theme-night \.dim::after[^}]*animation: lampflick/);
  assert.match(css, /\.reduce \*::after/, 'reduce-motion switch also stops pseudo-element animation');
  assert.match(css, /\n\.gh \{ animation: ghin/);
  assert.match(css, /\.st\.cursed \.art \{[^}]*drop-shadow/);
  assert.match(css, /\n\.app \{[^}]*color: var\(--ink\)/, 'text colour comes from the theme');
  const audio = read('src/ui/audio.mjs');
  assert.match(audio, /stinger: \(\) =>/);
  assert.match(read('src/main.mjs'), /night: \['night', 'ghost', 'stinger'\]/);
  const { sfx } = await import('../src/ui/audio.mjs');
  assert.doesNotThrow(() => sfx('stinger', false));
});

test('contrast: night palette text/background pairs meet WCAG AA (4.5:1)', () => {
  const css = read('src/styles.css');
  const night = css.match(/\.app\.theme-night \{([^}]*)\}/)[1];
  const v = (name) => night.match(new RegExp(`--${name}: (#[0-9a-f]{6})`, 'i'))[1];
  assert.ok(ratioOf(v('ink'), v('card')) >= 4.5);
  assert.ok(ratioOf(v('muted'), v('card')) >= 4.5);
  assert.ok(ratioOf(v('ink'), v('paper')) >= 4.5);
  assert.ok(ratioOf('#fff4dc', '#8a4b2a') >= 4.5, 'HUD badge text on wood');
  assert.ok(ratioOf('#3b2418', '#fffaf0') >= 4.5, 'bubble and card text on paper');
  assert.ok(ratioOf('#f6ecd6', '#2f3b33') >= 4.5, 'chalkboard lettering');
  assert.ok(ratioOf('#e9eeff', '#0f1a3c') >= 4.5, 'ghost bubble');
  assert.ok(ratioOf('#ffffff', '#000000') >= 4.5, 'ghost timer pill');
});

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
  assert.match(art.stationArt('fryer'), /class="bub b1"/, 'fryer has bubbling oil');
  assert.match(art.stationArt('phone', { ringing: true }), /class="art-svg art-phone ringing"/);
  assert.equal(art.stationArt('nope'), '');
  const title = art.titleArt();
  assert.match(title, /preserveAspectRatio="xMidYMax slice"/);
  assert.match(title, /별당 분식/);
  assert.match(title, /clip-path="url\(#tnightclip\)"/, 'half day, half haunted');
});

test('day scene: drawn stations are tappable buttons, named cooks with a task bubble, guests with order bubbles', () => {
  const run = beginStage(makeDemoCampaign(), 3, null);
  for (const ing of Object.keys(INGREDIENTS)) buy(run, ing, 2);
  openShop(run);
  run.sched = [{ at: 1, channel: 'walk', menuId: 'original', qty: 1, tourist: true, i: 0 }, { at: 1, channel: 'walk', menuId: 'original', qty: 1, tourist: false, i: 1 }];
  playTo(run, 3);
  const html = renderApp(mkApp({ screen: 'play', run }));
  for (const st of ['heat', 'fryer', 'fridge', 'pack', 'phone']) assert.match(html, new RegExp(`<button type="button" class="st st-${st}[^"]*" style="[^"]*" data-act="tapStation" data-id="${st}"[^>]*><span class="art st-${st}[^"]*" style="[^"]*"><img class="base"`));
  assert.match(html, /class="cook" data-face="(se|sw|ne|nw)"><span class="chr cookchr"/);
  assert.match(html, /<em class="tag">Cook 1<\/em>/);
  assert.match(renderApp(mkApp({ screen: 'play', run, lang: 'ko' })), /<em class="tag">직원 1<\/em>/);
  assert.match(html, /<span class="say"><span class="sic">/);
  assert.match(html, /class="guest ch-walk[^"]*tourist[^"]*"[\s\S]*?<span class="chr tourist"/, 'tourists stand in the shop');
  assert.match(html, /<span class="obub"><span class="ring" style="--p:\d+"><span class="mi"><img src="\.\/assets\/iso\/food\/pot-stew_se\.png" alt="" draggable="false"><\/span><\/span><span class="mn">Tteok<\/span>/);
  const css = read('src/styles.css');
  assert.match(css, /@keyframes steam/);
  assert.match(css, /@keyframes bub /);
  assert.match(css, /\.st\.busy \.steam i \{ animation: steam/, 'steam only while the station is cooking');
});

test('night scene: ghosts, cursed station cracks, fog, lamp, talismans, handprints, shake on a curse', async () => {
  const demo = makeDemoCampaign();
  const night = beginStage(demo, 3, DEFAULT_POLICY); openShop(night); playTo(night, 400); proceed(night); playTo(night, 30);
  night.stations.heat.pressure = 99;
  const html = renderApp(mkApp({ screen: 'play', run: night, campaign: demo }));
  assert.match(html, /class="fogwrap"/);
  assert.equal((html.match(/class="fog f\d"/g) || []).length, 3, 'three fog layers');
  assert.match(html, /class="lamp"><svg class="lampsvg"/);
  assert.match(html, /class="cone"/);
  assert.equal((html.match(/class="talisman t\d">符/g) || []).length, 3);
  assert.equal((html.match(/class="hand h\d"><svg class="handsvg"/g) || []).length, 2);
  assert.match(html, /class="sign after"/);
  assert.match(html, /<svg class="crack"/, 'cursed station is cracked');
  assert.match(html, /st-heat[^"]*cursed/);
  assert.match(html, /class="gh/);
  assert.doesNotMatch(renderApp(mkApp({ screen: 'play', run: night, campaign: demo, hit: false })), /class="floorwrap hit"/);
  assert.match(renderApp(mkApp({ screen: 'play', run: night, campaign: demo, hit: true })), /class="floorwrap hit"/);
  const day = beginStage(demo, 3, DEFAULT_POLICY); openShop(day);
  assert.doesNotMatch(renderApp(mkApp({ screen: 'play', run: day, campaign: demo })), /class="fogwrap"|class="lamp"|class="talisman|class="hand /);
  const css = read('src/styles.css');
  assert.match(cssRule(css, '.fog'), /animation: fogdrift/);
  assert.match(cssRule(css, '.lamp .cone'), /animation: lampcone/);
  assert.match(cssRule(css, '.floorwrap.hit .floor'), /animation: boardshake/);
  assert.match(cssRule(css, '.theme-night .dim'), /radial-gradient/, 'screen-edge vignette');
  assert.match(cssRule(css, '.st.cursed .art'), /rgba\(255, 40, 30/, 'red glow');
  assert.match(css, /\.app\.theme-night \{ --paper: #070b16;/);
  assert.match(css, /\.theme-night \.dim::after \{[^}]*animation: lampflick 7s infinite, blackout 23s infinite/);
  assert.doesNotMatch(cssRule(css, '.demobar'), /#1a73e8/);
  assert.match(css, /\.theme-night \.demobar/);
  assert.match(css, /\.reduce \*, \.reduce \*::before, \.reduce \*::after \{ animation: none !important/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{\s*\*, \*::before, \*::after \{ animation: none !important/);
  assert.match(read('src/main.mjs'), /if \(f\.key === 'cursed'\) \{ app\.hit = true;/);
  assert.match(read('src/ui/audio.mjs'), /wail: \(\) =>/);
  assert.match(read('src/main.mjs'), /sfx\('wail', app\.sound\)/);
  assert.match((await import('../src/ui/art.mjs')).handArt(), /^<svg /);
});

test('night contrast (AA) for the night colours', () => {
  assert.ok(ratioOf('#ffffff', '#d93a2a') >= 4.5, 'primary button at night');
  assert.ok(ratioOf('#ff8a70', '#12081c') >= 4.5, 'AFTER HOURS sign');
  assert.ok(ratioOf('#ffe0d8', '#14091a') >= 4.5, 'night banner');
  assert.ok(ratioOf('#e9eeff', '#141c3a') >= 4.5, 'night HUD badge');
  assert.ok(ratioOf('#e9eeff', '#0c1630') >= 4.5, 'night popup');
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
  assert.match(en, /<button type="button" class="door obj"[^>]*data-act="tapDoor"/, 'at sunset the door leads on');
  assert.match(en, /class="overlay dusk-in"/);
  assert.match(en, /data-act="proceed"/, 'no dead end');
  const bad = beginStage(newCampaign(), 1, null); openShop(bad); playTo(bad, 400);
  assert.match(renderApp(mkApp({ screen: 'play', run: bad })), /The lanterns go out…/);
  const css = read('src/styles.css');
  assert.match(cssRule(css, '.duskfx'), /animation: duskout 3s/);
  assert.match(cssRule(css, '.dsky'), /#ff7a3a/);
  assert.match(cssRule(css, '.overlay.dusk-in'), /animation: cardin \.6s 2\.4s both/);
  assert.match(css, /\.reduce \.duskfx \{ display: none; \}/);
  assert.match(css, /prefers-reduced-motion: reduce\) \{[^@]*\.duskfx \{ display: none; \}/);
  assert.match(read('src/ui/audio.mjs'), /sunset: \(\) => \{\s*tone\(587/, 'ghost chime');
  assert.match(read('src/main.mjs'), /sfx\('sunset', app\.sound\)/);
  assert.match(read('src/main.mjs'), /cap: 'demo\.step\.sunset', min: 5600/, 'demo lingers long enough to show the cinematic and card');
});

test('HUD: corner badges only (clock + sun bar, coins, rating, goal, orders; gear, sound, language), no paragraphs', () => {
  const demo = makeDemoCampaign();
  const day = beginStage(demo, 3, DEFAULT_POLICY); openShop(day); playTo(day, 40);
  const html = renderApp(mkApp({ screen: 'play', run: day, campaign: demo }));
  const hud = html.slice(html.indexOf('<div class="hud">'), html.indexOf('<div class="toasts'));
  assert.match(hud, /<div class="badge tl">/);
  assert.match(hud, /role="progressbar"/);
  assert.match(hud, /<div class="badge tr">/);
  assert.match(hud, /class="stat coins"[^>]*>💰/);
  assert.match(hud, /class="goalp stat"/);
  assert.match(hud, /class="gbar"/);
  assert.match(hud, /class="stat orders">🧾 orders \d+/);
  assert.match(hud, /data-act="pop" data-v="menu"/);
  assert.match(hud, /data-act="toggleSound"[^>]*aria-pressed="false"/);
  assert.match(hud, /data-act="setLang" data-v="ko"/);
  assert.doesNotMatch(hud, /<p[ >]|<header|<nav /, 'no text paragraphs or page header during play');
  assert.doesNotMatch(hud, /class="souls/, 'souls counter is the night score, not shown by day');
  assert.match(renderApp(mkApp({ screen: 'play', run: day, campaign: demo, lang: 'ko' })), /data-act="setLang" data-v="en"/);
  const menu = renderApp(mkApp({ screen: 'play', run: day, campaign: demo, pop: { type: 'menu' } }));
  assert.match(menu, /class="pop pop-menu"/);
  assert.match(menu, /data-act="pause"/);
  assert.equal((menu.match(/data-act="speed"/g) || []).length, 4);
  assert.match(menu, /data-act="modal" data-v="help"/);
  assert.match(menu, /data-act="guide"/);
  const night = beginStage(demo, 3, DEFAULT_POLICY); openShop(night); playTo(night, 400); proceed(night); playTo(night, 90);
  const nh = renderApp(mkApp({ screen: 'play', run: night, campaign: demo }));
  assert.match(nh, /class="souls stat"/);
  assert.doesNotMatch(nh, /class="goalp/);
  assert.match(nh, /class="gt"><span class="gi">[👻👺🏮]<\/span> \d+m left/u, 'ghost timers stay numeric on the ghosts themselves');
  assert.match(renderApp(mkApp({ screen: 'play', run: night, campaign: demo, lang: 'ko' })), /\d+분 남음/);
  assert.equal(t('en', 'ticket.minLeft', { n: 57 }), '57m left');
  assert.equal(t('ko', 'ticket.minLeft', { n: 57 }), '57분 남음');
  assert.doesNotMatch(read('src/ui/views.mjs'), /T-\$\{/);
});

test('title: shop exterior key art with a big "Tap to open" door, signs for demo/guide/help/about, a credits sign', async () => {
  for (const lang of LANGS) {
    const html = renderApp(mkApp({ lang }));
    assert.match(html, /<div class="world titleworld" aria-hidden="true"><svg class="keyart"/);
    assert.match(html, /<h1 class="logo"><span class="t1">[^<]+<\/span><span class="vh">: <\/span><span class="t2">[^<]+<\/span><\/h1>/);
    assert.match(html, /<button type="button" class="bigdoor" data-act="nav" data-v="stages" id="focus-first"/);
    assert.match(html, /data-act="demo"/);
    assert.match(html, /class="pitch1"/);
    assert.match(html, /data-act="modal" data-v="about"/);
    assert.doesNotMatch(html, /class="pitch"|class="datanote"|<details/, 'long text lives in the About card');
    assertClean(html, `title ${lang}`);
  }
  assert.match(renderApp(mkApp()), /Tap to open/);
  assert.match(renderApp(mkApp({ lang: 'ko' })), /눌러서 영업 시작/);
  assert.match(renderApp(mkApp()), /<span class="t1">Byeoldang Rush<\/span>[\s\S]*<span class="t2">Haunted Bunsik<\/span>/);
  assert.match(renderApp(mkApp({ modal: { type: 'about' } })), /class="datanote"[\s\S]*class="foot"/);
  assert.ok(t('en', 'title.line').length < 80);
  assert.match(cssRule(read('src/styles.css'), '.titleworld .keyart'), /position: absolute; inset: 0/);
  const title = (await import('../src/ui/art.mjs')).titleArt();
  const scales = [...title.matchAll(/translate\(\d+ \d+\) scale\(([\d.]+)\)/g)].map((m) => parseFloat(m[1]));
  assert.ok(scales.length >= 3 && Math.min(...scales) >= 2, `ghost scales ${scales}`);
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


/* ---------- ghosts render above the night overlays ---------- */
test('ghost layer sits above .dim, fog and night decor, below popups and cards; ghosts are light with a cyan outline', async () => {
  const css = read('src/styles.css').replace(/\/\*[\s\S]*?\*\//g, '');
  const rule = (sel) => { const m = css.match(new RegExp('(?:^|\\n)' + sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ' \\{([^}]*)\\}')); assert.ok(m, `top-level css rule ${sel}`); return m[1]; };
  const z = (sel) => { const m = rule(sel).match(/z-index:\s*(-?\d+)/); assert.ok(m, `${sel} has a z-index`); return Number(m[1]); };
  const ghostZ = z('.ghostlayer');
  for (const sel of ['.dim', '.fogwrap', '.nightdecor']) assert.ok(ghostZ > z(sel), `ghost layer (${ghostZ}) above ${sel}`);
  for (const sel of ['.pop', '.scr', '.overlay']) assert.ok(ghostZ < z(sel), `${sel} covers the ghosts`);
  const gl = rule('.ghostlayer');
  assert.match(gl, /filter: none/);
  assert.match(gl, /mix-blend-mode: normal/);
  assert.match(rule('.guestlayer'), /position: absolute/);

  const demo = makeDemoCampaign();
  const night = beginStage(demo, 3, DEFAULT_POLICY); openShop(night); playTo(night, 400); proceed(night); playTo(night, 90);
  const html = renderApp(mkApp({ screen: 'play', run: night, campaign: demo }));
  const floor = html.slice(html.indexOf('<div class="floor"'), html.indexOf('<div class="guestlayer'));
  assert.doesNotMatch(floor, /class="gh/, 'no ghost inside the floor');
  assert.match(html, /<div class="guestlayer ghostlayer" style="left:\d+px;top:\d+px;width:\d+px;height:[\d.]+px;--u:[\d.]+px" role="group"[^>]*>[\s\S]*<button data-oid="g\d+" class="gh/);
  const day = beginStage(demo, 3, DEFAULT_POLICY); openShop(day);
  const dh = renderApp(mkApp({ screen: 'play', run: day, campaign: demo }));
  assert.doesNotMatch(dh, /ghostlayer/);
  assert.match(dh, /<div class="guestlayer" /);

  const art = await import('../src/ui/art.mjs');
  assert.ok(lumOf(art.GHOST_BODY) > 0.85, `ghost body ${art.GHOST_BODY} is light`);
  assert.equal(art.GHOST_LINE, '#7ff3ff');
  assert.match(art.ghostArt(0, true), /class="ghostsvg g0 cursed"[\s\S]*class="eye"[^>]*fill="#ff2a2a"/, 'cursed ghost is red-eyed');
  assert.match(rule('.gh .ghostimg'), /drop-shadow\(0 0 6px #9fe8ff\)/);

  // cursed: timer ran out -> the ghost stays briefly with a "Cursed!" pill and can no longer be tapped
  const pending = night.orders.filter((o) => o.channel === 'ghost' && ['new', 'queued', 'working', 'cooking'].includes(o.state));
  const g = ['new', 'queued', 'cooking', 'working'].map((s) => pending.find((o) => o.state === s)).find(Boolean);
  assert.ok(g, 'a ghost that is still waiting');
  if (g.state === 'cooking') g.cook = 99;
  if (g.state === 'working') for (const s of night.staff) if (s.cur && s.cur.orderId === g.id) s.cur.work = 99;
  g.patienceLeft = 1; tick(night);
  assert.equal(g.state, 'left');
  const ch = renderApp(mkApp({ screen: 'play', run: night, campaign: demo }));
  assert.match(ch, new RegExp(`data-oid="g${g.id}" class="gh cursed"[^>]* disabled><span class="obub">[\\s\\S]*?</span><b class="gt"><span class="gi">💀</span> Cursed!</b><span class="ghostimg creepy"`));
  assert.match(renderApp(mkApp({ screen: 'play', run: night, campaign: demo, lang: 'ko' })), /저주!/);

  // arrival flash: only at night, never with reduced motion
  assert.match(renderApp(mkApp({ screen: 'play', run: night, campaign: demo, flash: true })), /class="ghflash"/);
  assert.doesNotMatch(renderApp(mkApp({ screen: 'play', run: night, campaign: demo, flash: true, reduce: true })), /class="ghflash"/);
  assert.doesNotMatch(renderApp(mkApp({ screen: 'play', run: day, campaign: demo, flash: true })), /class="ghflash"/);
  assert.match(css, /\.reduce \.ghflash \{ display: none; \}/);
  assert.match(css, /prefers-reduced-motion: reduce\) \{[^@]*\.ghflash \{ display: none; \}/);
  assert.match(read('src/main.mjs'), /app\.flash = true; flashUntil/);
  assert.match(rule('.theme-night .st .lb'), /background: #0a1028; color: #e9eeff/);
  assert.ok(ratioOf('#e9eeff', '#0a1028') >= 4.5, 'station label AA');
});

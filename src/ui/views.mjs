// Pure HTML-string views. No DOM access, so they can be tested in node.
// Game mode: everything renders inside ONE fixed-size stage (scaled to fit by main.mjs). The player taps objects in the scene;
// other screens are cards laid over the same scene. Long card content scrolls inside the card only.
import { t as tr } from '../i18n.mjs';
import {
  MENU, INGREDIENTS, ING_IDS, STAGES, stageById, GHOSTS, DAY_TICKS, NIGHT_TICKS, GUIDE_IDS, GUIDE_SPICE, WAGE_PER_DAY, COMMISSION, STATIONS, MS_PER_TICK, LAYOUTS,
} from '../game/data.mjs';
import {
  stockOf, totalUnits, soldOutMenus, cursedStation, clockText, dusk, forecast, isUnlocked, snsUnlocked, agentsUnlocked, orderDeadline, dayRating,
  highestUnlocked,
} from '../game/engine.mjs';
import { POST_TYPES, POST_IDS, computeBoost } from '../game/sns.mjs';
import { GRID_W, GRID_H, routeLength } from '../game/grid.mjs';
import { POLICY_SCHEMA, policyToJson, anyAgentOn } from '../game/policy/schema.mjs';
import { buildPlan, nextStageId } from '../game/plan.mjs';
import {
  backdrop, ghostImg, isoPercent, cellVars, BOX_W, BOX_H, atSpot, atXY, spotPercent, WALL, rc, KX, KY, RW, RH, staffFace, staffAnim, guestFace, guestChar, charSprite,
  stationSprite, blockSprite, foodIcon, COOK_IDS, MAT_CELL, faceToward,
} from './scene.mjs';
import { selectedOrder, selectedStaff, isAssignable } from './taps.mjs';
import { CREDITS } from './credits.mjs';
import { crackArt, lampArt, handArt, titleArt } from './art.mjs';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const krw = (lang, n) => (lang === 'ko' ? `${Math.round(n).toLocaleString('en-US')}원` : `₩${Math.round(n).toLocaleString('en-US')}`);
const num = (n, d = 1) => (n == null ? '—' : (Math.round(n * 10 ** d) / 10 ** d).toString());
const CH_ICON = { walk: '🚶', phone: '☎️', delivery: '🛵' };

/* ------------ stage geometry (logical pixels; main.mjs scales the stage to the viewport) ------------ */
export const STAGE_SIZE = { land: [880, 540], port: [390, 844] };
const GEO = {
  land: { W: 880, H: 540, fx: 70, fy: 30, fw: 740 },
  port: { W: 390, H: 844, fx: 0, fy: 78, fw: 390 },
};
/** Landscape: while the demo bar is on, the floor shrinks to leave this many px free at the bottom of the stage. */
export const DEMO_RESERVE = 72;
export function geo(app) {
  const o = app.orient === 'port' ? 'port' : 'land';
  let g = GEO[o], bottom = GEO[o].H;
  if (o === 'land' && app.demo) {
    const fw = Math.min(g.fw, ((g.H - DEMO_RESERVE - g.fy - 8) * BOX_W) / BOX_H);
    g = { ...g, fw, fx: (g.W - fw) / 2 };
    bottom = g.H - DEMO_RESERVE;
  }
  return { ...g, o, bottom, fh: (g.fw * BOX_H) / BOX_W, u: g.fw / BOX_W };
}

/** The room is a small shop: engine cells are drawn squeezed (x * KX, y * KY). Cooks use the same mapping (CSS --sc/--sk/--ky), so they still stand next to their station. */
export function spreadOf() {
  return { c: 0, k: KX };
}
export function spreadX(L, x) {
  return Math.round(x * KX * 100) / 100;
}
const r2 = (n) => Math.round(n * 100) / 100;
/** Percent position inside the floor box -> stage pixels. */
const toStage = (g, px, py) => [g.fx + (px * g.fw) / 100, g.fy + (py * g.fh) / 100];

export function makeCtx(app) {
  const lang = app.lang;
  const T = (k, p) => tr(lang, k, p);
  return { app, lang, T, krw: (n) => krw(lang, n) };
}

const menuName = (id) => esc(MENU[id].name);
const btn = (act, label, extra = '') => `<button type="button" data-act="${act}" ${extra}>${label}</button>`;
const bar = (pct, cls = '') => `<span class="bar ${cls}" aria-hidden="true"><i style="width:${Math.max(0, Math.min(100, pct))}%"></i></span>`;

/* ------------ decorate log params so the log text can name things ------------ */
export function logText(c, e) {
  const p = { ...e.params };
  if (p.ing) p.ing = c.T('ing.' + p.ing);
  if (p.menuId) p.menu = MENU[p.menuId]?.name ?? p.menuId;
  if (p.channel) p.channel = c.T('ch.' + p.channel);
  if (p.type) p.type = c.T('post.' + p.type);
  for (const k of ['krw', 'cost', 'cash', 'min', 'budget']) if (p[k] != null) p[k] = c.krw(p[k]);
  if (p.why && typeof p.why === 'string') { p.whyText = p.why.startsWith('promo.') ? c.T(p.why, p) : c.T('why.' + p.why); }
  if (p.other == null) p.other = '—';
  return c.T('log.' + e.key, p);
}

/* ------------ top-level ------------ */
const SCENE_SCREENS = ['market', 'play', 'report'];

export function renderApp(app) {
  const c = makeCtx(app);
  const g = geo(app);
  let layer = '';
  switch (app.screen) {
    case 'title': layer = title(c); break;
    case 'stages': layer = stages(c); break;
    case 'market': layer = market(c); break;
    case 'play': layer = play(c, g); break;
    case 'report': layer = report(c); break;
    case 'agents': layer = agentsScreen(c); break;
    case 'plan': layer = planScreen(c); break;
    default: layer = title(c);
  }
  const playing = app.screen === 'play' && app.run;
  const night = playing && app.run.shift === 'night';
  const d = playing ? dusk(app.run) : 0;
  const theme = night ? 'night' : app.screen === 'report' && app.run?.result && app.run.result.nightPlayed ? 'dusk' : 'day';
  const tick = Math.round(MS_PER_TICK / (app.speed || 1));
  return `<div class="app theme-${theme}${app.reduce ? ' reduce' : ''}" data-screen="${esc(app.screen)}" style="--dusk:${d.toFixed(3)};--tick:${tick}ms">
    <main id="main" tabindex="-1" class="stage ${g.o}${app.demo ? ' demo' : ''}" style="--sw:${g.W};--sh:${g.H}" aria-label="${c.T('title.name')}">
    ${world(c, g)}
    <div class="dim" aria-hidden="true"></div>
    ${night ? `<div class="fogwrap" aria-hidden="true"><div class="fog f1"></div><div class="fog f2"></div><div class="fog f3"></div></div>${nightDecor()}` : ''}
    ${night && app.flash && !app.reduce ? '<div class="ghflash" aria-hidden="true"></div>' : ''}
    ${playing && g.o === 'port' ? queueBand(c, app.run) : ''}
    ${playing ? guestLayer(c, g, app.run) : ''}
    ${playing ? coinLayer(g, app.run, app.coins) : ''}
    ${layer}
    ${app.screen === 'title' ? cornerButtons(c, false) : app.screen === 'play' ? '' : navBadges(c) + cornerButtons(c, false)}
    ${playing && app.pop ? popup(c, g, app.run) : ''}
    ${app.modal ? modal(c) : ''}
    ${toastsHtml(app, app.screen === 'play')}
    ${app.demo ? demoBar(c) : ''}
    </main>
  </div>`;
}

/** Portrait queue band: as tall as the rows that hold guests (at least 96 px), so the space under it stays free. */
export const QUEUE_MIN_H = 96;
export function queueBandHeight(count) {
  const rows = Math.min(QUEUE_ROWS, Math.ceil(Math.min(count, QUEUE_MAX) / QUEUE_COLS));
  return Math.max(QUEUE_MIN_H, QUEUE_ROW * rows + 6);
}
function queueBand(c, run) {
  const n = guestOrders(run).length;
  return `<div class="queueband" aria-hidden="true" style="top:${QUEUE_TOP - 6}px;height:${queueBandHeight(n)}px">${n ? '' : `<span class="qempty">${c.T('queue.empty')}</span>`}</div>`;
}

/** At most `max` newest toasts are shown. */
export const MAX_TOASTS = 2;
export const visibleToasts = (list, max = MAX_TOASTS) => (list || []).slice(-max);

/** Toasts float at the top centre of the stage. */
export function toastsHtml(app, inline) {
  // `app.say` is a screen-reader-only announcement (e.g. "Served #3"): same live region, nothing drawn on the board
  return `<div class="toasts${inline ? ' inline' : ''}" role="status" aria-live="polite">${visibleToasts(app.toasts).map((x) => `<div class="toast k-${esc(x.kind)}">${esc(x.text)}</div>`).join('')}${app.say ? `<span class="vh">${esc(app.say)}</span>` : ''}</div>`;
}

/** Demo caption: up to two lines of text; the Stop button has its own slot at the end of the bar. */
function demoBar(c) {
  return `<div class="demobar"><p class="dcap"><b>${c.T('demo.badge')}</b> <span>${esc(c.app.demo.caption || '')}</span></p>${btn('demoStop', '⏹ ' + c.T('demo.stop'), 'class="dstop"')}</div>`;
}

/** Small floating badges in the top-left corner on menu screens (instead of a page navigation bar). */
function navBadges(c) {
  const { app, T } = c;
  return `<nav class="navbadges" aria-label="${T('nav.label')}">
    ${btn('nav', '🏮', `data-v="title" class="badge-btn" aria-label="${T('title.short')}" title="${T('title.short')}"`)}
    ${btn('nav', '🗺️', `data-v="stages" class="badge-btn" aria-label="${T('nav.stages')}" title="${T('nav.stages')}"`)}
    ${btn('guide', '📖', `data-v="tteokbokki" class="badge-btn" aria-label="${T('nav.guide')}" title="${T('nav.guide')}"`)}
    ${agentsUnlocked(app.campaign) ? btn('nav', '🤖', `data-v="agents" class="badge-btn" aria-label="${T('nav.agents')}" title="${T('nav.agents')}"`) : ''}
  </nav>`;
}

/** Bottom-right corner buttons: menu gear (play: in-scene menu popup, else settings), sound, language. */
function cornerButtons(c, inPlay) {
  const { app, T } = c;
  const other = app.lang === 'en' ? 'ko' : 'en';
  const gear = inPlay
    ? btn('pop', '⚙️', `data-v="menu" class="badge-btn" aria-label="${T('hud.more')}" title="${T('hud.more')}" aria-expanded="${app.pop?.type === 'menu'}"`)
    : btn('modal', '⚙️', `data-v="settings" class="badge-btn" aria-label="${T('nav.settings')}" title="${T('nav.settings')}"`);
  return `<div class="cornerbtns">${gear}
    ${btn('toggleSound', app.sound ? '🔊' : '🔇', `class="badge-btn" aria-pressed="${app.sound}" aria-label="${T('settings.sound')}" title="${T('settings.sound')}"`)}
    ${btn('setLang', other === 'ko' ? '한' : 'EN', `data-v="${other}" class="badge-btn" aria-label="${T('hud.lang', { l: other === 'ko' ? '한국어' : 'English' })}" title="${T('settings.lang')}"`)}
  </div>`;
}

/* ------------ the scene (always behind everything) ------------ */
function world(c, g) {
  const { app } = c;
  if (app.screen === 'title') return `<div class="world titleworld" aria-hidden="true">${titleArt()}</div>`;
  const run0 = SCENE_SCREENS.includes(app.screen) && app.run ? app.run : null;
  // behind the report card the shop is empty: no cooks or other sprites that could peek out around the card
  const run = run0 && app.screen === 'report' ? { ...run0, staff: [] } : run0;
  const live = app.screen === 'play' && !!run && (run.phase === 'day' || run.phase === 'night' || run.phase === 'sunset');
  return `<div class="world">${room(c, g, run || idleRun(), { live, door: app.screen === 'market' || (live && run.phase === 'sunset') })}</div>`;
}

/** A quiet shop interior for menu screens without a run. */
function idleRun() {
  const L = LAYOUTS.A;
  return {
    idle: true, stageId: 1, layout: L, shift: 'day', phase: 'idle', t: 0, orders: [], calls: [], staff: [],
    stations: Object.fromEntries(Object.keys(L.stations).map((k) => [k, { used: 0, slots: STATIONS[k].slots, pressure: 0 }])),
  };
}

/** A tappable button when live, otherwise inert decoration with the same look. */
const obj = (live, cls, style, attrs, inner) => (live
  ? `<button type="button" class="${cls}" style="${style}" ${attrs}>${inner}</button>`
  : `<span class="${cls}" style="${style}" aria-hidden="true">${inner}</span>`);

function room(c, g, run, { live, door }) {
  const { T, app } = c, L = run.layout;
  const cursed = live ? cursedStation(run) : null;
  const night = run.shift === 'night';
  const pathTiles = new Set();
  for (const s of run.staff) if (s.cur && s.cur.path) for (const [x, y] of s.cur.path) pathTiles.add(y * GRID_W + x);
  let tiles = '';
  for (let y = 0; y < RH; y++) for (let x = 0; x < RW; x++) {
    tiles += `<i class="tile${(x + y) % 2 ? ' alt' : ''}" style="${cellVars(x, y)}"></i>`;
  }
  // walking routes are drawn with the same visual spread as stations and cooks, so the marks line up with what the cooks walk past
  for (const k of pathTiles) tiles += `<i class="pathmark" style="${cellVars(...rc(k % GRID_W, Math.floor(k / GRID_W)))}"></i>`;
  let blocks = '';
  for (const [x, y] of L.blocks) {
    if (x === 0 && y === 0) blocks += `<span class="blk tablet" style="${cellVars(...rc(x, y))}" aria-hidden="true">${blockSprite(true)}</span>`;
    else blocks += `<span class="blk table" style="${cellVars(...rc(x, y))}" aria-hidden="true">${blockSprite(false)}</span>`;
  }
  const ringing = run.calls.filter((x) => x.state === 'ringing');
  let sts = '';
  for (const [id, p] of Object.entries(L.stations)) {
    const st = run.stations[id];
    const label = id === 'phone' ? T('obj.phone') : id === 'fridge' ? T('obj.fridge') : T('obj.station', { st: stationLabel(c, id) });
    const ring = id === 'phone' && ringing.length ? `<span class="ringbadge">☎️ ⏱ ${ringing[0].expires - run.t + 1}</span>` : '';
    const inner = `${stationSprite(id, { ringing: id === 'phone' && ringing.length > 0, dir: p[0] === 0 ? 'se' : 'sw', label: `<span class="lb">${stationShort(c, id)}</span>` })}${cursed === id ? crackArt() : ''}${ring}
      ${cursed === id ? `<span class="curse" role="img" aria-label="${T('st.cursed')}">💀 ${Math.round(st.pressure)}</span>` : ''}`;
    sts += obj(live, `st st-${id}${st.used ? ' busy' : ''}${cursed === id ? ' cursed' : ''}`, cellVars(...rc(p[0], p[1])), `data-act="tapStation" data-id="${id}" aria-label="${esc(label)}" title="${stationLabel(c, id)}"`, inner);
  }
  const sel = selectedStaff(app);
  const staff = run.staff.map((s) => {
    const say = staffSay(c, s, run);
    const name = T('staff.name', { n: s.id + 1 });
    const cls = `staff${sel === s.id ? ' sel' : ''}${app.selStaff === s.id ? ' cur' : ''}${s.cur ? (s.cur.phase === 'walk' ? ' walking' : ' working') : ' idle'}${s.y <= 0 ? ' low' : ''}`;
    const face = staffFace(s, run);
    const inner = `<span class="cook" data-face="${face}">${charSprite(COOK_IDS[s.id % COOK_IDS.length], staffAnim(s), face, 'cookchr')}</span>${say.carry ? `<i class="carry">${say.carry}</i>` : ''}<em class="tag">${name}</em><span class="say"><span class="sic">${say.ic}</span><span class="stx">${esc(say.tx)}</span></span>`;
    return obj(live, cls, `--x:${s.x};--y:${s.y}`, `data-act="tapStaff" data-v="${s.id}" aria-pressed="${sel === s.id}" aria-label="${esc(T('obj.cook', { name, status: staffStatus(c, s, run) }))}"`, inner);
  }).join('');
  const tip = live ? catTip(c, run) : '';
  const signCls = night ? ' after' : run.phase === 'sunset' ? ' flip' : '';
  const things = `
    ${obj(live, 'notice obj', atSpot('notice').slice(7, -1), `data-act="pop" data-v="notice" aria-label="${T('obj.notice')}"`, '<span class="paper">📌</span><span class="paper p2">📝</span>')}
    ${obj(live, 'poster obj', atSpot('poster').slice(7, -1), `data-act="pop" data-v="sns" aria-label="${T('obj.poster')}"`, '<span class="ph">📸</span><small>Bunstagram</small>')}
    ${obj(door, 'door obj', atSpot('door').slice(7, -1), `data-act="tapDoor" aria-label="${T('obj.door')}"`, `<span class="sign${signCls}"><span class="f1">${T('shop.open')}</span><span class="f2">${T('shop.closed')}</span></span><span class="dr" aria-hidden="true"><i>별</i><i>당</i></span>`)}
    ${tip}`;
  const sp = spreadOf();
  return `<div class="floorwrap${app.hit && live ? ' hit' : ''}" style="left:${g.fx}px;top:${g.fy}px;width:${g.fw}px;height:${g.fh}px;--u:${g.u.toFixed(4)}px;--sc:${r2(sp.c)};--sk:${sp.k};--ky:${r2(KY)}"><div class="floor" role="group" aria-label="${T('board.label')}">${backdrop(run)}${menuBoard(c, run.idle ? null : run)}${tiles}${blocks}${sts}${staff}${things}</div></div>`;
}

/** The chalkboard "Today" sign with the real menu items: at most three rows of "name price". Decoration; the same dishes appear in the guests' bubbles. */
function menuBoard(c, run) {
  const ids = (run ? stageById(run.stageId).menu : Object.keys(MENU)).slice(0, 3);
  const items = ids.map((m) => `<li><span class="mk"><i class="mj">${MENU[m].emoji}</i><span class="mt">${esc(c.T('menu.board.' + m))}</span></span><b>${c.krw(MENU[m].priceKrw)}</b></li>`).join('');
  return `<div class="menuboard" aria-hidden="true" ${atXY(...WALL.chalk)}><h4>${c.T('shop.menu')}</h4><ul>${items}</ul></div>`;
}

function nightDecor() {
  return `<div class="nightdecor" aria-hidden="true"><span class="lamp">${lampArt()}<i class="cone"></i></span><span class="talisman t1">符</span><span class="talisman t2">符</span><span class="talisman t3">符</span><span class="hand h1">${handArt()}</span><span class="hand h2">${handArt()}</span></div>`;
}

/* ------------ title: shop exterior with a big door ------------ */
function title(c) {
  const { app, T } = c;
  const started = app.campaign.day > 1 || Object.keys(app.campaign.cleared).length > 0;
  const [t1, t2] = T('title.name').split(/:\s*/);
  return `<section class="titlescr">
    <h1 class="logo"><span class="t1">${t1}</span>${t2 ? `<span class="vh">: </span><span class="t2">${t2}</span>` : ''}</h1>
    <p class="pitch1">${T('title.line')}</p>
    <button type="button" class="bigdoor" data-act="nav" data-v="stages" id="focus-first" aria-label="${started ? T('title.continue') : T('title.play')}"><span class="knob" aria-hidden="true"></span><b>${started ? '▶ ' + T('title.continue') : T('title.open')}</b></button>
    <div class="signs">
      ${btn('demo', '🎬 ' + T('title.demo'), 'class="sign-btn"')}
      ${btn('guide', '📖 ' + T('title.guide'), 'data-v="tteokbokki" class="sign-btn"')}
      ${btn('modal', '❓ ' + T('title.howto'), 'data-v="help" class="sign-btn"')}
      ${btn('modal', 'ℹ️ ' + T('title.about'), 'data-v="about" class="sign-btn"')}
    </div>
    <button type="button" class="creditsign" data-act="modal" data-v="credits">© ${T('credits.link')}</button>
  </section>`;
}

/* ------------ cards over the scene ------------ */
const card = (cls, label, body, foot = '') => `<section class="scr ${cls}" aria-label="${esc(label)}"><div class="cardbody">${body}</div>${foot ? `<div class="cardfoot">${foot}</div>` : ''}</section>`;

/* ------------ stage select: a chalkboard ------------ */
function stages(c) {
  const { app, T } = c, cp = app.campaign;
  const cards = STAGES.map((s) => {
    const open = isUnlocked(cp, s.id), done = !!cp.cleared[s.id];
    const rec = cp.records[s.id];
    const best = rec ? ['manual', 'agent'].filter((m) => rec[m]).map((m) => `${T('mode.' + m)}: ${c.krw(rec[m].profit)} ${rec[m].cleared ? '✔' : '✖'}`).join(' · ') : '';
    const g = s.goal;
    const feats = [
      s.menu.map((m) => MENU[m].emoji).join(' '),
      Object.keys(s.day.channels).map((ch) => CH_ICON[ch]).join(' '),
      s.hire ? '🧑‍🍳🧑‍🍳' : '🧑‍🍳',
      s.rearrange ? '🔧' : '',
    ].join(' ');
    return `<li class="stagecard ${open ? 'open' : 'locked'} ${done ? 'done' : ''}">
      <h3><span class="num">${s.id}</span> ${T('stage.' + s.id + '.title')} ${done ? `<span class="chip ok" title="${T('stage.cleared')}">✔ ${T('stage.cleared')}</span>` : ''}${open ? '' : `<span class="chip">🔒 ${T('stage.locked')}</span>`}</h3>
      <p class="feats" aria-hidden="true">${feats}</p>
      <p class="goal">🎯 ${T('stage.goal', { served: g.served, revenue: c.krw(g.revenue), rating: g.rating > 0 ? `★ ${g.rating}` : '—' })}</p>
      ${best ? `<p class="best">${esc(best)}</p>` : ''}
      ${open ? btn('brief', (done ? '↻ ' + T('stage.replay') : '▶ ' + T('stage.play')), `data-v="${s.id}" class="primary"${s.id === highestUnlocked(cp) ? ' id="focus-first"' : ''}`) : `<button type="button" disabled>${T('stage.needClear', { n: s.id - 1 })}</button>`}
    </li>`;
  }).join('');
  const body = `<h2>${T('stages.title')}</h2>
    <div class="statusrow"><span>💰 ${c.krw(cp.cash)}</span><span>⭐ ${num(cp.rep)}</span><span>👻 ${T('stages.souls', { n: cp.souls })}</span><span>📅 ${T('stages.day', { n: cp.day })}</span></div>
    <p class="note">${T('stages.demoNote')}</p>
    <ol class="stagelist">${cards}</ol>`;
  const foot = `${agentsUnlocked(cp) ? btn('nav', '🤖 ' + T('nav.agents'), 'data-v="agents"') : `<span class="hint">🔒 ${T('stages.agentsLocked')}</span>`}
      ${highestUnlocked(cp) >= 1 ? btn('plan', '🧾 ' + T('nav.plan')) : ''}`;
  return card('chalk stages', T('stages.title'), body, foot);
}

/* ------------ market: a market stall card with tappable items ------------ */
function forecastLine(c, run, stage) {
  const fc = forecast(stage, run.rep, run.boost);
  return c.T('market.forecast', { n: Math.round(fc.orders), pct: Math.round(fc.tourist * 100), rep: num(run.rep) });
}

function market(c) {
  const { app, T } = c, run = app.run, stage = stageById(run.stageId);
  const canShop = stage.market;
  const items = ING_IDS.map((ing) => {
    const have = stockOf(run, ing), bought = run.bought[ing] || 0, res = run.reserve[ing] || 0, I = INGREDIENTS[ing];
    const name = T('ing.' + ing);
    return `<li class="item">
      <span class="ie" aria-hidden="true">${I.emoji}</span>
      <div class="iname"><b>${name}</b><small>${T('market.stock')} ${have} · ${c.krw(I.cost)} · ${I.shelf >= 99 ? '—' : T('market.days', { n: I.shelf })}</small></div>
      ${canShop ? `<span class="stepper" role="group" aria-label="${T('market.buyOf', { ing: name })}">
        ${btn('buy', '−', `data-id="${ing}" data-v="-1" aria-label="${T('market.minus1', { ing: name })}"`)}
        <output>${bought}</output>
        ${btn('buy', '+1', `data-id="${ing}" data-v="1" aria-label="${T('market.plus1', { ing: name })}"`)}
        ${btn('buy', '+5', `data-id="${ing}" data-v="5" aria-label="${T('market.plus5', { ing: name })}"`)}</span>` : ''}
      ${canShop && stage.id >= 2 ? `<span class="stepper res" role="group" aria-label="${T('market.reserveOf', { ing: name })}"><small>🌙 ${T('market.reserve')}</small>
        ${btn('reserve', '−', `data-id="${ing}" data-v="-1" aria-label="${T('market.reserveMinus', { ing: name })}"`)}
        <output>${res}</output>
        ${btn('reserve', '+', `data-id="${ing}" data-v="1" aria-label="${T('market.reservePlus', { ing: name })}"`)}</span>` : ''}
    </li>`;
  }).join('');
  const boost = run.boost;
  const agentsOk = agentsUnlocked(app.campaign) && stage.agents;
  const marketLog = run.policy ? run.log.filter((e) => e.phase === 'market') : [];
  const body = `<h2>🛒 ${T('market.title', { n: stage.id })} <small>${T('stage.' + stage.id + '.title')}</small></h2>
    <div class="statusrow"><span>💰 ${c.krw(run.cash)}</span><span>⭐ ${num(run.rep)}</span><span>🎯 ${T('stage.goal', { served: stage.goal.served, revenue: c.krw(stage.goal.revenue), rating: stage.goal.rating > 0 ? `★ ${stage.goal.rating}` : '—' })}</span></div>
    <p class="hint">🔮 ${forecastLine(c, run, stage)} <em>(${T('demo.assumption')})</em></p>
    ${canShop ? `<p class="hint">👆 ${T('market.tapHint')} · <em>${T('market.caption')} (${T('demo.assumption')})</em></p>` : `<p class="callout">🎁 ${T('market.given')}</p>`}
    ${stage.id === 1 && !app.campaign.cleared[1] ? `<p class="tip">💡 ${T('tip.market1')}</p>` : ''}
    <ul class="stall">${items}</ul>
    <p class="hint">${stage.cap != null ? `📦 ${T('market.cap', { used: totalUnits(run), cap: stage.cap })} ` : ''}${stage.id >= 2 ? T('market.reserveHint') : ''}</p>
    ${stage.hire ? `<p class="row"><label class="check"><input type="checkbox" data-change="hire" ${run.hired ? 'checked' : ''}> 🧑‍🍳 ${T('market.hire', { wage: c.krw(WAGE_PER_DAY) })}</label> <em>(${T('demo.assumption')})</em></p>` : ''}
    ${stage.rearrange ? layoutEditor(c, run) : ''}
    ${boost.count ? `<p class="callout">📸 ${T('market.boost', { n: boost.count, d: Math.round(boost.demand * 100), t: Math.round(boost.tourist * 100), cost: c.krw(boost.cost), min: boost.minutes })}</p>` : ''}
    ${agentsOk ? `<p class="row"><label class="check"><input type="checkbox" data-change="autopilot" ${run.policy ? 'checked' : ''}> 🤖 ${T('market.autopilot')}</label> ${btn('nav', T('market.editPolicy'), 'data-v="agents"')}</p>` :
      `<p class="hint">🔒 ${T('market.autopilotLocked')}</p>`}
    ${marketLog.length ? `<details open class="logbox"><summary>🤖 ${T('market.agentLog')} (${marketLog.length})</summary><ul class="log">${marketLog.map((e) => `<li class="a-${e.agent}">${logText(c, e)}</li>`).join('')}</ul></details>` : ''}`;
  const foot = `${btn('nav', '← ' + T('nav.stages'), 'data-v="stages"')}
      ${btn('openShop', '🔔 ' + T('market.open'), `class="primary" id="focus-first" title="${T('market.openShop')}"`)}`;
  return card('stall market', T('market.title', { n: stage.id }), `<div class="awning" aria-hidden="true"></div>${body}`, foot);
}

function layoutEditor(c, run) {
  const { app, T } = c, L = run.layout, sel = app.layoutSel;
  const at = {};
  for (const [id, p] of Object.entries(L.stations)) at[p[1] * GRID_W + p[0]] = id;
  const block = new Set(L.blocks.map(([x, y]) => y * GRID_W + x));
  const start = new Set(L.start.slice(0, run.staff.length).map(([x, y]) => y * GRID_W + x));
  let cells = '';
  for (let y = 0; y < GRID_H; y++) for (let x = 0; x < GRID_W; x++) {
    const k = y * GRID_W + x, st = at[k];
    if (st) cells += `<button type="button" class="cell st${sel === st ? ' sel' : ''}" data-act="layoutSel" data-id="${st}" aria-pressed="${sel === st}" aria-label="${T('layout.station', { st: T('st.' + st), x: x + 1, y: y + 1 })}">${STATIONS[st].emoji}<small>${T('st.' + st)}</small></button>`;
    else if (block.has(k)) cells += `<span class="cell block" aria-hidden="true">${x === 0 && y === 0 ? '📱' : '▪'}</span>`;
    else cells += `<button type="button" class="cell free${start.has(k) ? ' start' : ''}" data-act="layoutCell" data-x="${x}" data-y="${y}" ${sel ? '' : 'tabindex="-1"'} aria-label="${T('layout.tile', { x: x + 1, y: y + 1 })}">${start.has(k) ? '🧑‍🍳' : ''}</button>`;
  }
  const routes = Object.keys(MENU).filter((m) => stageById(run.stageId).menu.includes(m)).map((m) => {
    const len = routeLength(L, MENU[m].steps.map((s) => s.st));
    return `<li>${MENU[m].emoji} ${menuName(m)}: <b>${len}</b> ${T('layout.tiles')}</li>`;
  }).join('');
  return `<div class="layout"><h3>🔧 ${T('layout.title')}</h3>
    <p class="hint">${T('layout.help')}</p>
    <div class="layoutgrid" style="--w:${GRID_W}" role="group" aria-label="${T('layout.grid')}">${cells}</div>
    <ul class="routes">${routes}</ul>
    <div class="row">${btn('layoutSuggest', '✨ ' + T('layout.suggest'))}${btn('layoutReset', '↺ ' + T('layout.reset'))}</div></div>`;
}

/* ------------ play ------------ */
function stationLabel(c, id) { return c.T('st.' + id); }
/** Short on-board label (the full name stays in the tooltip). */
function stationShort(c, id) { return id === 'pack' ? c.T('st.pack.short') : stationLabel(c, id); }

function nextQueued(run, s) {
  for (const id of s.queue) {
    const o = run.orders.find((x) => x.id === id);
    if (o && ['queued', 'working', 'cooking'].includes(o.state) && !(s.cur && s.cur.orderId === id)) return o;
  }
  return null;
}

function staffStatus(c, s, run) {
  const { T } = c, cur = s.cur;
  if (!cur) { const nx = nextQueued(run, s); return nx ? `⏳ ${T('staff.upNext', { id: nx.id })}` : `💤 ${T('staff.idle')}`; }
  if (cur.kind === 'delay') return `📸 ${T('staff.post', { n: cur.work })}`;
  if (cur.kind === 'answer') return cur.phase === 'walk' ? `🚶 ${T('staff.walkTo', { st: stationLabel(c, 'phone'), n: cur.path.length })}` : `☎️ ${T('staff.answering')}`;
  const o = run.orders.find((x) => x.id === cur.orderId);
  const st = o ? MENU[o.menuId].steps[o.step].st : 'pack';
  return cur.phase === 'walk' ? `🚶 ${T('staff.walkTo', { st: stationLabel(c, st), n: cur.path.length })}` : `🔥 ${T('staff.workAt', { st: stationLabel(c, st), n: cur.work })}`;
}

/** Short speech-bubble text, icon and carried item for a cook. */
function staffSay(c, s, run) {
  const { T } = c, cur = s.cur;
  if (!cur) { const nx = nextQueued(run, s); return nx ? { ic: '⏳', tx: T('staff.upNext', { id: nx.id }), carry: '' } : { ic: '💤', tx: T('staff.idle'), carry: '' }; }
  if (cur.kind === 'delay') return { ic: '📸', tx: T('staff.post', { n: cur.work }), carry: '' };
  if (cur.kind === 'answer') return cur.phase === 'walk' ? { ic: '🚶', tx: stationLabel(c, 'phone'), carry: '' } : { ic: '☎️', tx: T('staff.answering'), carry: '' };
  const o = run.orders.find((x) => x.id === cur.orderId);
  const st = o ? MENU[o.menuId].steps[o.step].st : 'pack';
  const walk = cur.phase === 'walk';
  const carry = o ? (o.step > 0 ? MENU[o.menuId].emoji : (walk ? '🧺' : '')) : '';
  return walk ? { ic: '🚶', tx: stationLabel(c, st), carry } : { ic: '🔥', tx: `${stationLabel(c, st)} ${cur.work}`, carry };
}

const LIVE = ['new', 'queued', 'working', 'cooking', 'ready'];
const CURSED_STATES = ['left', 'soldout'];
const CURSE_SHOW_TICKS = 5;
/** Where guests stand in landscape, in the order they fill up: the front row of the floor (customer side of the counter, in front of every
 *  station), from the door side. Tables are not used, so the way from the door to the counter stays free. */
const FRONT = [[1.2, 3.8], [2.7, 3.8], [4.2, 3.8], [5.6, 3.8], [1.6, 5.0], [3.1, 5.0], [4.4, 4.9], [0.4, 5.0]];
export const GUEST_MAX = FRONT.length;
/** Portrait: guests wait in a queue band under the shop (4 columns x 2 rows), because the floor is too small to hold them. */
export const QUEUE_TOP = 342;
export const QUEUE_ROW = 150; // tall enough for a bubble whose dish name wraps to three lines (delivery cards)
export const QUEUE_ROWS = 2;
export const QUEUE_COLS = 4;
export const QUEUE_MAX = QUEUE_ROWS * QUEUE_COLS;
export const QUEUE_FEET = 76;
/** Stage position of the feet of queue slot k in portrait (row-major, door side first). */
export const queueSpot = (g, k) => [Math.round(((k % QUEUE_COLS) + 0.5) * (g.W / QUEUE_COLS)), QUEUE_TOP + QUEUE_FEET + QUEUE_ROW * Math.floor(k / QUEUE_COLS)];

function guestSlots(run) {
  const L = run.layout;
  const used = [...L.blocks, ...Object.values(L.stations)].map(([x, y]) => rc(x, y));
  return FRONT.filter(([x, y]) => !used.some(([ux, uy]) => Math.abs(ux - x) < 0.6 && Math.abs(uy - y) < 0.6) && Math.hypot(x - MAT_CELL[0], y - MAT_CELL[1]) > 0.9);
}

/** Order bubbles hang BELOW their guest's feet (the area above is the kitchen with its stations and cooks). Two bubbles never overlap:
 *  each one is moved further down (px) until it clears the bubbles placed before it. Returns null for a guest that no longer fits on the stage.
 *  Pure geometry in floor-box pixels. */
export const BUBBLE_W = 96;
export const BUBBLE_H = 36;
export const BUBBLE_TOP = 22; // px from the feet to the top of an undropped bubble (the timer chip sits right under the feet)
export function bubbleDrops(g, cells) {
  const placed = [];
  const limit = (g.bottom ?? g.H) - g.fy - 4; // lowest pixel a bubble may reach, in floor-box coordinates
  return cells.map(([x, y]) => {
    const [px, py] = isoPercent(x, y);
    const cx = (px * g.fw) / 100, fy = (py * g.fh) / 100;
    for (let drop = 0; drop <= 120; drop += 6) {
      const r = { x0: cx - BUBBLE_W / 2, x1: cx + BUBBLE_W / 2, y0: fy + BUBBLE_TOP + drop, y1: fy + BUBBLE_TOP + drop + BUBBLE_H };
      if (r.y1 > limit) break;
      if (!placed.some((q) => r.x0 < q.x1 && q.x0 < r.x1 && r.y0 < q.y1 && q.y0 < r.y1)) { placed.push(r); return drop; }
    }
    return null;
  });
}

function timerText(c, run, o) {
  const T = c.T;
  if (o.channel === 'delivery') { const n = o.riderAt - run.t; return { n, text: `🛵 ${T('ticket.rider', { n })}` }; }
  if (o.channel === 'phone') { const n = o.pickupAt - run.t; return { n, text: `📞 ${n >= 0 ? T('ticket.pickup', { n }) : T('ticket.pickupLate', { n: -n })}` }; }
  if (o.channel === 'ghost') return { n: o.patienceLeft, text: `${GHOSTS[o.ghost].icon} ${T('ticket.minLeft', { n: o.patienceLeft })}` };
  return { n: o.patienceLeft, text: `⏳ ${T('ticket.patience', { n: o.patienceLeft })}` };
}

/** Orders shown as guests in the scene: cursed ghosts first, then orders that wait for a cook (most urgent first), then the rest. */
export function guestOrders(run) {
  const cursedG = (o) => o.channel === 'ghost' && CURSED_STATES.includes(o.state) && run.t - o.doneAt <= CURSE_SHOW_TICKS;
  const night = run.shift === 'night';
  const list = run.orders.filter((o) => (night ? o.channel === 'ghost' : o.channel !== 'ghost') && (LIVE.includes(o.state) || cursedG(o)));
  const rank = (o) => (!LIVE.includes(o.state) ? 0 : isAssignable(o) ? 1 : 2);
  return list.sort((a, b) => rank(a) - rank(b) || (rank(a) === 1 ? orderDeadline(run, a) - orderDeadline(run, b) : 0) || a.id - b.id);
}

/** Every order is a guest (or a ghost) with a speech bubble: menu icon, short name, a shrinking ring timer.
 *  Landscape: guests stand on the front row of the floor with the bubble under their feet (never over the kitchen).
 *  Portrait: guests wait in a queue band under the shop. */
function guestLayer(c, g, run) {
  const { T } = c;
  const night = run.shift === 'night';
  const list = guestOrders(run);
  const spots = [];
  let box, more = '';
  if (g.o === 'port') {
    box = { left: 0, top: 0, width: g.W, height: g.H };
    const shown = list.slice(0, QUEUE_MAX), taken = new Set();
    for (const o of shown) {
      let k = o.id % QUEUE_MAX;
      while (taken.has(k)) k = (k + 1) % QUEUE_MAX;
      taken.add(k);
      const [x, y] = queueSpot(g, k);
      spots.push({ o, gx: Math.round((100 * x) / g.W), gy: Math.round((100 * y) / g.H), drop: 0, z: 10 + k, cell: { x: (k % QUEUE_COLS) * (RW - 1) / (QUEUE_COLS - 1), y: RH } });
    }
    const extra = list.length - shown.length;
    if (extra > 0) more = `<span class="moreguests" style="--gx:${Math.round((100 * (g.W - 30)) / g.W)}%;--gy:${Math.round((100 * (QUEUE_TOP + 8)) / g.H)}%">+${extra}</span>`;
  } else {
    box = { left: g.fx, top: g.fy, width: g.fw, height: g.fh };
    // every slot gets a fixed bubble drop (computed over all slots), so guests never jump when others arrive or leave;
    // slots whose bubble would not fit on the stage are not used
    const all = guestSlots(run);
    const allDrops = bubbleDrops(g, all);
    const slots = all.filter((_, i) => allDrops[i] != null), slotDrop = allDrops.filter((d) => d != null);
    const shown = list.slice(0, slots.length), taken = new Set();
    shown.forEach((o) => {
      let k = o.id % slots.length;
      while (taken.has(k)) k = (k + 1) % slots.length;
      taken.add(k);
      const [x, y] = slots[k];
      const [px, py] = isoPercent(x, y);
      spots.push({ o, gx: Math.round(px), gy: Math.round(py), drop: slotDrop[k], z: 10 + Math.round((x + y) * 2), cell: { x, y } });
    });
    const extra = list.length - shown.length;
    const [dx, dy] = spotPercent('door');
    if (extra > 0) more = `<span class="moreguests" style="--gx:${Math.round(dx)}%;--gy:${Math.round(dy)}%">+${extra}</span>`;
  }
  const items = spots.map((s) => guestHtml(c, run, s)).join('');
  // characters are scaled with the floor (one factor for the whole scene); the phone queue band is not on the floor, so it gets a larger factor
  const u = g.o === 'port' ? g.u * 1.7 : g.u;
  return `<div class="guestlayer${night ? ' ghostlayer' : ''}" style="left:${box.left}px;top:${box.top}px;width:${box.width}px;height:${box.height}px;--u:${u.toFixed(4)}px" role="group" aria-label="${T('tickets.title')}">${items}${leaversHtml(run, g)}${more}</div>`;
}

/** Guests whose order was just served: they cheer once (emote), then walk to the door. Landscape only (portrait has no floor slots). Decoration, not tappable. */
const LEAVE_TICKS = 4;
function leaversHtml(run, g) {
  // only the day shift has leavers; at night t restarts at 0, so a day order's doneAt would look like it lies in the future
  if (run.shift !== 'day') return '';
  const done = run.orders.filter((o) => o.state === 'done' && o.channel !== 'ghost' && o.doneAt != null && run.t - o.doneAt >= 0 && run.t - o.doneAt <= LEAVE_TICKS).slice(-4);
  if (!done.length) return '';
  const slots = guestSlots(run);
  return done.map((o) => {
    const age = run.t - o.doneAt;
    const cheer = age < 1;
    let from, to, x, y;
    if (g.o === 'port') {
      const k = o.id % QUEUE_MAX;
      const [qx, qy] = queueSpot(g, k);
      from = { x: (k % QUEUE_COLS) * (RW - 1) / (QUEUE_COLS - 1), y: RH };
      to = { x: MAT_CELL[0], y: MAT_CELL[1] };
      // portrait: the guest cheers in its queue slot, then slides out to the door side (left edge) and fades
      x = cheer ? qx : -20;
      y = qy;
      return leaverSpan(o, cheer, cheer ? 'sw' : faceToward(from, to, 'nw'), Math.round((1000 * x) / g.W) / 10, Math.round((1000 * y) / g.H) / 10, 8 + k);
    }
    const [sx, sy] = slots.length ? slots[o.id % slots.length] : [3, 4];
    from = { x: sx, y: sy };
    to = { x: MAT_CELL[0], y: MAT_CELL[1] };
    const cell = cheer ? from : to;
    [x, y] = isoPercent(cell.x, cell.y);
    return leaverSpan(o, cheer, cheer ? 'sw' : faceToward(from, to, 'nw'), Math.round(x * 10) / 10, Math.round(y * 10) / 10, 8 + Math.round(sx + sy));
  }).join('');
}
function leaverSpan(o, cheer, face, px, py, z) {
  return `<span data-oid="l${o.id}" class="leaver ${cheer ? 'cheer' : 'out'}" style="--gx:${px}%;--gy:${py}%;z-index:${z}" aria-hidden="true"><span class="av"><span class="body" data-face="${face}">${charSprite(guestChar(o), cheer ? 'emote-yes' : 'walk', face)}</span></span></span>`;
}

function guestHtml(c, run, spot) {
  const { T, app } = c;
  const { o, gx, gy, drop, z, cell } = spot;
  const face = guestFace(run, o, cell, !LIVE.includes(o.state));
  const cursedG = !LIVE.includes(o.state);
  const tm = timerText(c, run, o);
  const can = isAssignable(o);
  const urgent = !cursedG && o.state !== 'ready' && tm.n <= 10;
  const sel = app.sel && app.sel.kind === 'order' && app.sel.id === o.id && can;
  const max = o.channel === 'ghost' ? 60 : 40;
  const pct = Math.round(Math.min(100, (100 * Math.max(0, tm.n)) / max));
  const tag = can ? (o.state === 'new' ? '❗' : `→${(o.staff ?? 0) + 1}`) : o.state === 'ready' ? '✔' : cursedG ? '💀' : '🔥';
  const style = `--gx:${gx}%;--gy:${gy}%;--drop:${drop}px;z-index:${z}`;
  const short = T('menu.short.' + o.menuId);
  const bubble = `<span class="obub"><span class="ring" style="--p:${pct}"><span class="mi">${foodIcon(o.menuId)}</span></span><span class="mn">${esc(short)}${o.qty > 1 ? ` ×${o.qty}` : ''}</span><span class="stt">${tag}</span></span>`;
  const menuAria = c.lang === 'ko' ? MENU[o.menuId].name : `${MENU[o.menuId].name} (${T('menu.' + o.menuId)})`;
  const aria = T('obj.order', { id: o.id, menu: menuAria, qty: o.qty, timer: `${T('ch.' + o.channel)}, ${tm.text}${o.tourist ? ', ' + T('ticket.tourist') : ''}` });
  const common = `type="button" data-act="tapOrder" data-id="${o.id}" aria-pressed="${!!sel}" aria-label="${esc(aria)}"${cursedG ? ' disabled' : ''}`;
  if (o.channel === 'ghost') {
    const label = cursedG ? `<span class="gi">💀</span> ${T('ghost.cursed')}` : `<span class="gi">${GHOSTS[o.ghost].icon}</span> ${T('ticket.minLeft', { n: o.patienceLeft })}`;
    return `<button data-oid="g${o.id}" class="gh${cursedG ? ' cursed' : ''}${sel ? ' sel' : ''}${urgent ? ' urgent' : ''}" style="${style}" ${common}>${bubble}<b class="gt">${label}</b>${ghostImg(o.id, cursedG || o.patienceLeft <= 8, face)}</button>`;
  }
  const av = charSprite(guestChar(o), 'idle', face, o.channel === 'delivery' ? 'rider' : o.tourist ? 'tourist' : '');
  return `<button data-oid="o${o.id}" class="guest ch-${o.channel} st-${o.state}${sel ? ' sel' : ''}${urgent ? ' urgent' : ''}${o.tourist ? ' tourist' : ''}" style="${style}" ${common}>${bubble}<b class="gt">${urgent ? '⚠ ' : ''}${tm.text}</b><span class="av"><span class="body" data-face="${face}">${av}</span>${o.channel === 'phone' ? '<i class="callico">📱</i>' : ''}${o.tourist ? '<i class="tourico" aria-hidden="true">🌏</i>' : ''}</span></button>`;
}

/** Key of the next-action hint for stage 1 (tutorial) or null. */
function tipKey(c, run) {
  const { app } = c;
  if (run.stageId !== 1 || app.campaign.cleared[1] || app.tipsOff || run.phase !== 'day') return null;
  const newO = run.orders.find((o) => o.state === 'new');
  const busy = run.staff.some((s) => s.cur);
  if (run.t < 3) return 'tip.play0';
  if (newO) return 'tip.play1';
  if (busy) return 'tip.play2';
  if (run.stats.day.served >= 1 && run.t < 150) return 'tip.play3';
  return null;
}
function hintKey(run) {
  if (run.phase !== 'day' && run.phase !== 'night') return null;
  if (run.calls.some((x) => x.state === 'ringing')) return 'hint.call';
  if (run.orders.some((o) => o.state === 'new')) return 'hint.order';
  if (run.staff.some((s) => s.cur)) return 'hint.wait';
  return null;
}

/** The cat's speech bubble: the stage 1 tutorial tip on its own, or any hint when the cat is tapped. */
function catTip(c, run) {
  const { app, T } = c;
  const tip = tipKey(c, run);
  const asked = app.pop?.type === 'cat';
  if (!tip && !asked) return '';
  const key = tip || hintKey(run) || 'cat.none';
  const close = tip ? btn('tipsOff', '✕', `aria-label="${T('tip.dismiss')}"`) : btn('closePop', '✕', `aria-label="${T('modal.close')}"`);
  return `<div class="tipbubble${tip ? ' tipcard' : ''}" role="note" ${atSpot('tip')}><span>💡 ${T(key)}</span>${close}</div>`;
}

function hud(c, run, stage) {
  const { T, app } = c;
  const night = run.shift === 'night';
  const len = night ? NIGHT_TICKS : DAY_TICKS;
  const pct = run.phase === 'sunset' ? 100 : (100 * run.t) / len;
  const d = run.stats.day, n = run.stats.night, rating = dayRating(run);
  const goal = stage.goal;
  const gpct = Math.round(50 * (Math.min(1, d.served / goal.served) + Math.min(1, d.revenue / goal.revenue)));
  const phaseIcon = night ? '🌙' : run.phase === 'sunset' ? '🌇' : '☀️';
  const waiting = run.orders.filter((o) => isAssignable(o)).length;
  return `<div class="hud">
    <div class="badge tl"><b class="stagename" title="${T('hud.stage', { n: stage.id })}">🏮${stage.id}</b><span class="clock" aria-label="${T('hud.clock')}">${phaseIcon} ${clockText(run)}</span>
      <span class="sunbar" role="progressbar" aria-valuemin="0" aria-valuemax="${len}" aria-valuenow="${run.t}" aria-label="${night ? T('hud.dawn') : T('hud.sunset')}"><i style="width:${pct}%"></i></span>${app.paused ? `<b class="paused">⏸</b>` : ''}</div>
    <div class="badge tr">
      <span class="stat coins" title="${T('hud.cash')}">💰 ${c.krw(run.cash)}</span>
      <span class="stat" title="${T('hud.rating')}">⭐ ${num(rating)}</span>
      ${night
    ? `<span class="souls stat" title="${T('hud.souls')}">👻 ${T('hud.soulsN', { n: n.served })}</span><span class="curses stat">💀 ${T('hud.cursesN', { n: n.cursed, max: stage.night.curseLimit })}</span>`
    : `<span class="goalp stat" title="${T('hud.goalTitle')}">🎯 ${d.served}/${goal.served}<span class="gbar" aria-hidden="true"><i style="width:${gpct}%"></i></span></span>`}
      <span class="stat orders">🧾 ${T('hud.orders', { n: waiting })}</span>
    </div>
    ${cornerButtons(c, true)}
  </div>`;
}

function coinPops(app) {
  return (app.coins || []).slice(-2).map((x) => `<span class="coinpop" data-oid="c${x.id}" aria-hidden="true">${esc(x.text)}</span>`).join('');
}

/** Reward pops (at most 2) rise from the front of the pack counter, where the order leaves the shop. Kept clear of the HUD badges and the wall menu board. */
function coinLayer(g, run, coins) {
  if (!coins || !coins.length) return '';
  const p = run.layout.stations.pack;
  const [sx, sy] = toStage(g, ...isoPercent(...rc(p[0], p[1])));
  const left = Math.round(Math.max(60, Math.min(g.W - (g.o === 'land' ? 170 : 60), sx)));
  const top = Math.round(Math.max(84, sy + (g.o === 'port' ? 48 : 6) * g.u));
  return `<div class="coinlayer" style="left:${left}px;top:${top}px" aria-hidden="true">${coinPops({ coins })}</div>`;
}

/** A small chip that says what is selected, with Explain (tourists) and Cancel. */
function selChip(c) {
  const { T, app } = c;
  const o = selectedOrder(app);
  const s = selectedStaff(app);
  if (o) {
    const explain = o.tourist && o.channel === 'walk' && !o.explained ? btn('explain', `📖 ${T('ticket.explainShort')}`, `data-id="${o.id}" aria-label="${T('ticket.explain')}"`) : '';
    return `<div class="selchip" role="status"><span>${MENU[o.menuId].emoji} ${T('sel.hint', { id: o.id })}</span>${explain}${btn('clearSel', '✕', `aria-label="${T('sel.clear')}"`)}</div>`;
  }
  if (s != null) return `<div class="selchip" role="status"><span>🧑‍🍳 ${T('staff.name', { n: s + 1 })} ✔</span>${btn('clearSel', '✕', `aria-label="${T('sel.clear')}"`)}</div>`;
  return '';
}

function sunsetCard(c, run, stage) {
  const { T } = c, dr = run.dayResult, g = stage.goal;
  const row = (ok, label) => `<li class="${ok ? 'ok' : 'no'}">${ok ? '✔' : '✖'} ${label}</li>`;
  return `<div class="overlay dusk-in"><div class="card sunset" role="dialog" aria-modal="true" aria-labelledby="sunset-h">
    <h2 id="sunset-h">🌇 ${T('sunset.title')}</h2>
    <ul class="checks">
      ${row(dr.ok.served, T('sunset.served', { n: dr.served, g: g.served }))}
      ${row(dr.ok.revenue, T('sunset.revenue', { n: c.krw(dr.revenue), g: c.krw(g.revenue) }))}
      ${g.rating > 0 ? row(dr.ok.rating, T('sunset.rating', { n: num(dr.rating, 2), g: g.rating })) : ''}
    </ul>
    <p>${dr.cleared ? T('sunset.pass', { max: stage.night.curseLimit, n: stage.night.count }) : T('sunset.fail')}</p>
    ${dr.cleared ? btn('proceed', '🏮 ' + T('sunset.night'), 'class="primary" id="focus-first"') : btn('proceed', '🧾 ' + T('sunset.report'), 'class="primary" id="focus-first"')}
  </div></div>`;
}

function duskfx(c, run) {
  const ok = run.dayResult && run.dayResult.cleared;
  return `<div class="duskfx" aria-hidden="true"><div class="dsky"></div><p class="dtitle">${c.T(ok ? 'dusk.title' : 'dusk.titleFail')}</p></div>`;
}

function play(c) {
  const { app, T } = c, run = app.run, stage = stageById(run.stageId);
  return `${hud(c, run, stage)}
    ${selChip(c)}
    ${run.phase === 'sunset' ? duskfx(c, run) + sunsetCard(c, run, stage) : ''}`;
}

/* ------------ in-scene popups (anchored near the tapped object) ------------ */
function anchorOf(c, g, run, type) {
  const st = (id) => { const p = run.layout.stations[id]; return toStage(g, ...isoPercent(...rc(p[0], p[1]))); };
  if (type === 'phone') return st('phone');
  if (type === 'stock') return st('fridge');
  if (type === 'notice') return toStage(g, ...spotPercent('notice'));
  if (type === 'sns') return toStage(g, ...spotPercent('poster'));
  return [g.W - 40, g.H - 40];
}

function popBody(c, run, type) {
  const { T, app } = c;
  if (type === 'phone') {
    const list = run.calls.filter((x) => x.state === 'ringing' || x.state === 'claimed');
    if (!list.length) return [T('calls.title'), `<p class="empty">${T('pop.nocalls')}</p>`];
    return [T('calls.title'), list.map((x) => {
      const left = x.expires - run.t + 1;
      return `<div class="call ${x.state}${left <= 4 ? ' urgent' : ''}"><span class="ring" aria-hidden="true">☎️</span> <b>${x.state === 'ringing' ? T('calls.ringing') : T('calls.claimed')}</b> <span class="timer">⏱ ${T('calls.left', { n: left })}</span>
      <span class="row">${x.state === 'ringing' ? run.staff.map((s) => `<button type="button" data-act="answer" data-id="${x.id}" data-v="${s.id}" class="${app.selStaff === s.id ? 'prim' : ''}">${T('calls.answer', { n: s.id + 1 })}</button>`).join('') : ''}</span></div>`;
    }).join('')];
  }
  if (type === 'stock') {
    const stage = stageById(run.stageId);
    const sold = soldOutMenus(run);
    const items = ING_IDS.filter((i) => stockOf(run, i) > 0 || stage.menu.some((m) => MENU[m].steps.some((st) => i in st.use))).map((i) => {
      const q = stockOf(run, i), r = run.reserve[i] || 0;
      return `<li class="stk${q === 0 ? ' zero' : ''}" title="${c.T('ing.' + i)}"><span class="se" aria-hidden="true">${INGREDIENTS[i].emoji}</span><span class="sn">${c.T('ing.' + i)}</span><b>${q}</b>${r && run.shift === 'day' ? `<small class="lock" title="${c.T('stock.reservedHint')}">🔒${r}</small>` : ''}</li>`;
    }).join('');
    return [T('stock.title'), `${sold.length ? `<p class="soldout">⛔ ${T('stock.soldout')}: ${sold.map((m) => `${MENU[m].emoji} ${menuName(m)}`).join(', ')}</p>` : ''}${items ? `<ul class="stocklist">${items}</ul>` : `<p class="empty">${T('pop.stockEmpty')}</p>`}`];
  }
  if (type === 'notice') {
    const staff = `<ul class="staffbar">${run.staff.map((s) => {
      const q = s.queue.filter((id) => { const o = run.orders.find((x) => x.id === id); return o && ['queued', 'working', 'cooking'].includes(o.state); }).length;
      return `<li><button type="button" class="staffchip${app.selStaff === s.id ? ' sel' : ''}" data-act="selStaff" data-v="${s.id}" aria-pressed="${app.selStaff === s.id}"><b>🧑‍🍳 ${T('staff.name', { n: s.id + 1 })}</b> <span class="status">${staffStatus(c, s, run)}</span> <small>${T('staff.queue', { q })} · ${T('staff.walked', { n: s.walked })}</small></button></li>`;
    }).join('')}</ul>`;
    const last = run.policy ? run.log.filter((e) => e.phase !== 'market').slice(-6).reverse() : [];
    const log = run.policy ? `<h4>🤖 ${T('log.title')}</h4>${last.length ? `<ul class="log">${last.map((e) => `<li class="a-${e.agent}"><small>${clockAt(run, e)}</small> ${logText(c, e)}</li>`).join('')}</ul>` : `<p class="empty">${T('log.empty')}</p>`}` : '';
    return [T('obj.notice'), staff + log];
  }
  if (type === 'sns') {
    const cp = app.campaign;
    if (!snsUnlocked(cp)) return [T('pop.sns'), `<p class="hint">🔒 ${T('sns.locked')}</p>`];
    const b = run.boost;
    const queued = cp.snsQueue.map((p) => `<li>${POST_TYPES[p.type].icon} ${T('post.' + p.type)}</li>`).join('');
    return [T('pop.sns'), `${b.count ? `<p>📸 ${T('market.boost', { n: b.count, d: Math.round(b.demand * 100), t: Math.round(b.tourist * 100), cost: c.krw(b.cost), min: b.minutes })}</p>` : ''}
      ${queued ? `<h4>${T('sns.scheduled')}</h4><ul class="queued">${queued}</ul>` : `<p class="empty">${T('sns.none')}</p>`}<p class="hint">${T('sns.help')}</p>`];
  }
  if (type === 'menu') {
    return [T('hud.more'), `<div class="row">${btn('pause', `${app.paused ? '▶ ' + T('hud.resume') : '⏸ ' + T('hud.pause')}`, `aria-pressed="${app.paused}" class="${app.paused ? 'prim' : ''}"`)}</div>
      <div class="row" role="group" aria-label="${T('hud.speed')}">${[1, 2, 4, 8].map((s) => btn('speed', `${s}×`, `data-v="${s}" aria-pressed="${app.speed === s}" class="${app.speed === s ? 'prim' : ''}" aria-label="${T('hud.speedBtn', { n: s })}"`)).join('')}</div>
      <div class="row">${btn('modal', `❓ ${T('hud.help')}`, `data-v="help" aria-label="${T('title.howto')}"`)}${btn('guide', `📖 ${T('hud.guide')}`, `data-v="tteokbokki" aria-label="${T('nav.guide')}"`)}${btn('modal', `⚙️ ${T('nav.settings')}`, 'data-v="settings"')}</div>`];
  }
  return ['', ''];
}

function popup(c, g, run) {
  const { T, app } = c, type = app.pop.type;
  if (type === 'cat') return '';
  const [title, body] = popBody(c, run, type);
  const [ax, ay] = anchorOf(c, g, run, type);
  const W = Math.min(320, g.W - 24);
  const left = Math.round(Math.max(12, Math.min(g.W - W - 12, ax - W / 2)));
  const vert = ay > g.H / 2 ? `bottom:${Math.round(Math.max(12, g.H - ay + 36))}px` : `top:${Math.round(ay + 36)}px`;
  return `<button type="button" class="popshade" data-act="closePop" tabindex="-1" aria-label="${T('modal.close')}"></button>
    <div class="pop pop-${esc(type)}" role="dialog" aria-label="${esc(title)}" style="left:${left}px;${vert};width:${W}px">
      <div class="pophead"><b>${esc(title)}</b>${btn('closePop', '✕', `class="x" id="pop-first" aria-label="${T('modal.close')}"`)}</div>
      <div class="popbody">${body}</div>
    </div>`;
}

function clockAt(run, e) {
  const m = (12 * 60 + (e.shift === 'night' ? DAY_TICKS : 0) + e.t) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

/* ------------ report: a receipt sliding up ------------ */
function kv(label, value, cls = '') { return `<div class="kpi ${cls}"><span>${label}</span><b>${value}</b></div>`; }

function composer(c) {
  const { app, T } = c, cp = app.campaign;
  if (!snsUnlocked(cp)) return `<section class="panel"><h3>📸 Bunstagram</h3><p class="hint">🔒 ${T('sns.locked')}</p></section>`;
  const boost = computeBoost(cp.snsQueue);
  const stage = stageById(app.run.stageId);
  const menuId = stage.menu.includes('fishcake-tteokbokki') ? 'fishcake-tteokbokki' : 'original';
  const options = POST_IDS.map((id) => {
    const p = POST_TYPES[id];
    return `<li><button type="button" data-act="post" data-id="${id}" ${cp.snsQueue.length >= 3 ? 'disabled' : ''}>
      <span class="ico">${p.icon}</span> <b>${T('post.' + id)}</b>
      <small>${p.cost ? c.krw(p.cost) : T('sns.free')} · ${T('sns.minutes', { n: p.minutes })} · +${Math.round(p.demand * 100)}% ${T('sns.demand')}${p.tourist ? ` · +${Math.round(p.tourist * 100)}% ${T('sns.tourists')}` : ''}${p.rep ? ` · +${p.rep} ⭐` : ''}</small></button></li>`;
  }).join('');
  const queued = cp.snsQueue.map((p, i) => `<li class="queuedpost"><span class="ico">${POST_TYPES[p.type].icon}</span> <div><b>${T('post.' + p.type)}</b><p class="cap">${esc(T('sns.cap.' + p.type, { menu: MENU[p.menuId]?.name || MENU.original.name }))}</p></div> ${btn('unpost', '✕', `data-v="${i}" aria-label="${T('sns.remove')}"`)}</li>`).join('');
  return `<section class="panel bunsta"><h3>📸 Bunstagram <small>${T('demo.assumption')}</small></h3>
    <p class="hint">${T('sns.help')}</p>
    <ul class="posttypes">${options}</ul>
    ${queued ? `<h4>${T('sns.scheduled')}</h4><ul class="queued">${queued}</ul><p class="callout">${T('sns.total', { d: Math.round(boost.demand * 100), t: Math.round(boost.tourist * 100), cost: c.krw(boost.cost), min: boost.minutes })}</p>` : `<p class="empty">${T('sns.none')} (${T('sns.hint', { menu: MENU[menuId].name })})</p>`}</section>`;
}

function compareCard(c, run, r) {
  const { app, T } = c, s = app.shadow;
  if (!app.campaign) return '';
  if (!s) return `<section class="panel"><h3>⚖️ ${T('compare.title')}</h3><p>${T(run.policy ? 'compare.helpAgent' : 'compare.helpManual')}</p>${btn('compare', '⚖️ ' + T(run.policy ? 'compare.runBaseline' : 'compare.runAgents'))}</section>`;
  const o = s.result;
  const mine = T(run.policy ? 'mode.agent' : 'mode.manual'), other = T('mode.' + s.mode);
  const rowc = (label, a, b, higherBetter = true) => {
    const better = a === b ? '' : (a > b) === higherBetter ? 'a' : 'b';
    return `<tr><th scope="row">${label}</th><td class="${better === 'a' ? 'win' : ''}">${typeof a === 'number' ? (Number.isInteger(a) ? a.toLocaleString('en-US') : num(a, 2)) : a}${better === 'a' ? ' ✔' : ''}</td><td class="${better === 'b' ? 'win' : ''}">${typeof b === 'number' ? (Number.isInteger(b) ? b.toLocaleString('en-US') : num(b, 2)) : b}${better === 'b' ? ' ✔' : ''}</td></tr>`;
  };
  const verdict = o.profit > r.profit ? T('compare.otherWins', { d: c.krw(o.profit - r.profit) }) : o.profit < r.profit ? T('compare.youWin', { d: c.krw(r.profit - o.profit) }) : T('compare.tie');
  return `<section class="panel"><h3>⚖️ ${T('compare.title')}</h3>
    <p class="hint">${T('compare.same')}</p>
    <div class="tablewrap"><table class="cmp"><thead><tr><th></th><th>${mine}</th><th>${other}</th></tr></thead><tbody>
      ${rowc(T('r.result'), r.cleared ? '✔' : '✖', o.cleared ? '✔' : '✖')}
      ${rowc(T('r.served'), r.served, o.served)}
      ${rowc(T('r.revenue'), r.revenue, o.revenue)}
      ${rowc(T('r.profit'), r.profit, o.profit)}
      ${rowc(T('r.rating'), r.rating ?? 0, o.rating ?? 0)}
      ${rowc(T('r.waste'), r.waste.total, o.waste.total, false)}
      ${rowc(T('r.souls'), r.souls, o.souls)}
      ${rowc(T('r.walk'), r.walkTotal, o.walkTotal, false)}
      ${rowc(T('r.lost'), r.left + r.soldOut + r.missedCalls + r.late, o.left + o.soldOut + o.missedCalls + o.late, false)}
    </tbody></table></div><p><b>${verdict}</b></p></section>`;
}

function report(c) {
  const { app, T } = c, run = app.run, r = run.result, stage = stageById(run.stageId);
  const verdict = r.cleared ? T('report.cleared') : r.dayCleared ? T('report.nightFail') : T('report.dayFail');
  const staffRows = r.staff.map((s) => `<li><b>${T('staff.name', { n: s.id + 1 })}</b> ${bar((100 * s.walked) / Math.max(1, ...r.staff.map((x) => x.walked)), 'walk')} <span>${T('report.walkTiles', { n: s.walked })} · ${T('report.busy', { b: s.busyPct, i: s.idlePct })}${s.answered ? ` · ☎️${s.answered}` : ''}</span></li>`).join('');
  const stRows = r.stations.map((s) => `<li class="${r.bottleneck === s.id ? 'bottle' : ''}"><b>${STATIONS[s.id].emoji} ${stationLabel(c, s.id)}</b> ${bar(s.busyPct, r.bottleneck === s.id ? 'curse' : '')} <span>${T('report.busy', { b: s.busyPct, i: s.idlePct })}${r.bottleneck === s.id ? ` · 💀 ${T('report.bottleneck', { n: s.blocked })}` : ''}</span></li>`).join('');
  const w = r.avgWait;
  const waitRows = [
    ['walk', w.walk, T('report.waitWalk')], ['phone', w.phone, T('report.waitPhone')], ['delivery', w.delivery, T('report.waitDelivery')], ['ghost', w.ghost, T('report.waitGhost')],
  ].filter((x) => x[1] != null).map((x) => `<li>${x[2]}: <b>${T('report.min', { n: num(x[1]) })}</b></li>`).join('');
  const wasteItems = r.waste.items.map((i) => `${INGREDIENTS[i.ing].emoji} ${i.qty} ${T('ing.' + i.ing)}`).join(', ');
  const reviews = run.stats.day.reviews.slice(-5).reverse().map((x) => `<li class="rev s${x.stars}"><span class="stars" aria-label="${x.stars}/5">${'★'.repeat(x.stars)}${'☆'.repeat(5 - x.stars)}</span> ${x.tourist ? '🌏' : '🏠'} <span>${esc(T('rev.' + x.reason))}</span></li>`).join('');
  const nextId = r.cleared ? Math.min(5, stage.id + 1) : stage.id;
  const hasNext = r.cleared && stage.id < 5;
  const lessonText = T(r.lesson.key, { ...r.lesson.params, krw: r.lesson.params.krw != null ? c.krw(r.lesson.params.krw) : '', station: r.lesson.params.station ? T('st.' + r.lesson.params.station) : '' });
  const body = `<h2 class="verdict ${r.cleared ? 'ok' : 'no'}">${r.cleared ? '🎉' : '👻'} ${verdict}</h2>
    <p class="sub">${T('report.sub', { n: stage.id })} · ${T('mode.' + r.mode)} · <em>${T('demo.assumption')}</em></p>
    <div class="kpis">
      ${kv(T('r.served'), `${r.served}/${r.goal.served}`, r.served >= r.goal.served ? 'ok' : 'no')}
      ${kv(T('r.revenue'), `${c.krw(r.revenue)}`, '')}
      ${kv(T('r.profit'), c.krw(r.profit), r.profit >= 0 ? 'ok' : 'no')}
      ${kv(T('r.rating'), `★ ${num(r.rating, 2)}`, '')}
      ${kv(T('r.souls'), `👻 ${r.souls}`, 'ok')}
      ${kv(T('r.cursed'), `💀 ${r.cursed}/${r.curseLimit}`, r.nightPlayed && !r.nightOk ? 'no' : '')}
    </div>
    <div class="lesson" role="note"><b>🎓 ${T('report.lesson')}</b><p>${lessonText}</p></div>
    <div class="cols">
      <section class="panel"><h3>⏱ ${T('report.waits')}</h3><ul>${waitRows || `<li>—</li>`}</ul>
        <p class="hint">${T('report.lost', { left: r.left, sold: r.soldOut, missed: r.missedCalls, late: r.late })}</p></section>
      <section class="panel"><h3>🚶 ${T('report.walkTitle')}</h3><ul class="bars">${staffRows}</ul><p class="hint">${T('report.walkHint')}</p></section>
      <section class="panel"><h3>🔥 ${T('report.stationsTitle')}</h3><ul class="bars">${stRows}</ul></section>
      <section class="panel"><h3>🗑 ${T('report.wasteTitle')}</h3>
        <ul><li>${T('report.expired')}: <b>${c.krw(r.waste.expiredCost)}</b>${wasteItems ? ` (${wasteItems})` : ''}</li><li>${T('report.cancelled')}: <b>${c.krw(r.waste.cancelledCost)}</b></li></ul></section>
      <section class="panel"><h3>💴 ${T('report.moneyTitle')}</h3>
        <ul class="money"><li>${T('report.mRevenue')}: ${c.krw(r.revenue)}</li><li>− ${T('report.mCogs')}: ${c.krw(r.cogs)}</li><li>− ${T('report.mCommission', { pct: Math.round(COMMISSION * 100) })}: ${c.krw(r.commission)}</li><li>− ${T('report.mExpired')}: ${c.krw(r.waste.expiredCost)}</li><li>− ${T('report.mWages')}: ${c.krw(r.wages)}</li><li>− ${T('report.mPosts')}: ${c.krw(r.snsCost)}</li><li class="total">= ${T('r.profit')}: <b>${c.krw(r.profit)}</b></li></ul>
        <p class="hint">${T('report.cashNow', { cash: c.krw(r.cash) })}</p></section>
      <section class="panel"><h3>⭐ ${T('report.reviews')}</h3><ul class="reviews">${reviews || '<li>—</li>'}</ul><p class="hint">${T('report.rep', { a: num(r.repBefore, 2), b: num(r.repAfter, 2) })}</p></section>
    </div>
    ${run.policy ? `<section class="panel"><h3>🤖 ${T('log.title')} (${run.log.length})</h3><ul class="log scroll">${run.log.map((e) => `<li class="a-${e.agent}"><small>${e.phase === 'market' ? T('log.morning') : clockAt(run, e)}</small> ${logText(c, e)}</li>`).join('')}</ul></section>` : ''}
    ${compareCard(c, run, r)}
    ${composer(c)}
    ${r.cleared && stage.id === 5 ? `<p class="callout">🏆 ${T('report.finished')}</p>` : ''}`;
  const foot = `${hasNext ? btn('startNext', '▶ ' + T('report.next', { n: nextId }), 'class="primary" id="focus-first"') : ''}
      ${btn('retry', '↻ ' + T('report.retry'), r.cleared ? '' : 'class="primary" id="focus-first"')}
      ${btn('plan', '🧾 ' + T('nav.plan'))}
      ${agentsUnlocked(app.campaign) ? btn('nav', '🤖 ' + T('nav.agents'), 'data-v="agents"') : ''}
      ${btn('nav', '🗺️ ' + T('nav.stages'), 'data-v="stages"')}`;
  return card('receipt report', verdict, body, foot);
}

/* ------------ agents ------------ */
const AGENTS = ['order', 'market', 'inventory', 'promo'];
function field(c, path, schema, value) {
  const label = c.T('pol.' + path);
  if (schema.type === 'boolean') return `<label class="check"><input type="checkbox" data-change="policyBool" data-path="${path}" ${value ? 'checked' : ''}> ${label}</label>`;
  if (schema.type === 'integer') return `<label class="num">${label} <input type="number" inputmode="numeric" data-change="policyNum" data-path="${path}" min="${schema.minimum}" max="${schema.maximum}" value="${value}"> <small>${schema.minimum}–${schema.maximum}</small></label>`;
  if (schema.type === 'array') {
    return `<div class="prio"><span>${label}</span><ol>${value.map((v, i) => `<li><b>${CH_ICON[v]} ${c.T('ch.' + v)}</b>${btn('prio', '▲', `data-v="${i}" data-id="up" ${i === 0 ? 'disabled' : ''} aria-label="${c.T('pol.up', { ch: c.T('ch.' + v) })}"`)}${btn('prio', '▼', `data-v="${i}" data-id="down" ${i === value.length - 1 ? 'disabled' : ''} aria-label="${c.T('pol.down', { ch: c.T('ch.' + v) })}"`)}</li>`).join('')}</ol></div>`;
  }
  return '';
}

function agentsScreen(c) {
  const { app, T } = c, p = app.policy, cp = app.campaign;
  const blocks = AGENTS.map((a) => {
    const props = POLICY_SCHEMA.properties[a].properties;
    const fields = Object.entries(props).filter(([k]) => k !== 'enabled').map(([k, sch]) => `<li>${field(c, `${a}.${k}`, sch, p[a][k])}</li>`).join('');
    return `<section class="panel agent a-${a} ${p[a].enabled ? 'on' : 'off'}">
      <h3><label class="check big"><input type="checkbox" data-change="policyBool" data-path="${a}.enabled" ${p[a].enabled ? 'checked' : ''}> ${T('agent.' + a + '.name')}</label></h3>
      <p>${T('agent.' + a + '.desc')}</p><ul class="fields">${fields}</ul></section>`;
  }).join('');
  const recs = Object.entries(cp.records).filter(([, v]) => v.manual && v.agent);
  const recRows = recs.map(([id, v]) => `<tr><th scope="row">${T('stage.' + id + '.title')}</th><td>${c.krw(v.manual.profit)}${v.manual.cleared ? ' ✔' : ' ✖'}</td><td>${c.krw(v.agent.profit)}${v.agent.cleared ? ' ✔' : ' ✖'}</td></tr>`).join('');
  const last = app.run && app.run.policy ? app.run.log.slice(-8).reverse() : [];
  const body = `<h2>🤖 ${T('agents.title')}</h2>
    <p>${T('agents.intro')}</p>
    <p class="callout">${anyAgentOn(p) ? T('agents.on') : T('agents.allOff')}</p>
    <div class="agentgrid">${blocks}</div>
    <section class="panel"><h3>{ } ${T('agents.json')}</h3>
      <p class="hint">${T('agents.jsonHelp')}</p>
      <textarea id="policy-json" spellcheck="false" rows="12" aria-label="${T('agents.json')}" data-change="policyText">${esc(app.policyText ?? policyToJson(p))}</textarea>
      ${app.policyErrors && app.policyErrors.length ? `<ul class="errors" role="alert">${app.policyErrors.map((e) => `<li>${esc(e)}</li>`).join('')}</ul>` : ''}
      <div class="row">${btn('policyApply', T('agents.apply'))}${btn('policyDefault', T('agents.defaults'))}${btn('policyBaseline', T('agents.baseline'))}${btn('policyDownload', '⬇ ' + T('agents.download'))}</div></section>
    <section class="panel"><h3>⚖️ ${T('agents.compare')}</h3>
      ${recRows ? `<div class="tablewrap"><table class="cmp"><thead><tr><th></th><th>${T('mode.manual')}</th><th>${T('mode.agent')}</th></tr></thead><tbody>${recRows}</tbody></table></div>` : `<p class="empty">${T('agents.noRecords')}</p>`}</section>
    ${last.length ? `<section class="panel"><h3>🤖 ${T('log.title')}</h3><ul class="log">${last.map((e) => `<li class="a-${e.agent}">${logText(c, e)}</li>`).join('')}</ul></section>` : ''}`;
  return card('paper agents', T('agents.title'), body, btn('nav', '🗺️ ' + T('nav.stages'), 'data-v="stages" class="primary"'));
}

/* ------------ plan ------------ */
export function planView(c, plan) {
  const { T } = c;
  return `<article class="printable">
    <h2>🧾 ${T('plan.title')}</h2>
    <p>${T('plan.forStage', { n: plan.stage })} · ${T('plan.expect', { n: plan.forecast.expectedOrders, pct: plan.forecast.touristSharePct })}</p>
    <h3>${T('plan.shopping')}</h3>
    <table class="cmp"><thead><tr><th>${T('market.item')}</th><th>${T('plan.buy')}</th><th>${T('plan.have')}</th><th>${T('plan.cost')}</th></tr></thead><tbody>
    ${plan.shopping.map((s) => `<tr><td>☐ ${INGREDIENTS[s.ingredient].emoji} ${T('ing.' + s.ingredient)}</td><td>${s.buy}</td><td>${s.haveInStock}</td><td>${c.krw(s.estimatedCostKrw)}</td></tr>`).join('') || `<tr><td colspan="4">—</td></tr>`}
    </tbody></table>
    <h3>${T('plan.prep')}</h3>
    <ul>${plan.prep.map((p) => `<li>☐ ${MENU[p.menuId].emoji} ${esc(p.name)} × <b>${p.portions}</b></li>`).join('')}</ul>
    <h3>${T('plan.posts')}</h3>
    <ul>${plan.bunstagram.map((p) => `<li>☐ ${POST_TYPES[p.type].icon} <b>${T('post.' + p.type)}</b> (${p.costKrw ? c.krw(p.costKrw) : T('sns.free')}, ${T('sns.minutes', { n: p.staffMinutes })})<br><span class="cap">${esc(c.lang === 'ko' ? p.captionKo : p.captionEn)}</span></li>`).join('')}</ul>
    <h3>${T('plan.staffing')}</h3>
    <ul>${plan.staffing.map((s) => `<li>☐ ${T('plan.cook', { n: s.slot })}${s.wageKrw ? ` · ${T('plan.wage')} ${c.krw(s.wageKrw)}` : ''}</li>`).join('')}</ul>
    <p class="disclaimer">${T('plan.disclaimer')}</p>
  </article>`;
}

function planScreen(c) {
  const { app, T } = c;
  const plan = buildPlan(app.campaign, app.policy);
  return card('paper plan', T('plan.title'), planView(c, plan),
    `<span class="noprint row">${btn('planDownload', '⬇ ' + T('plan.json'), 'class="primary" id="focus-first"')}${btn('print', '🖨 ' + T('plan.print'))}${btn('nav', '← ' + T('nav.stages'), 'data-v="stages"')}</span>`);
}

/* ------------ modals (cards over the stage; the game pauses while one is open) ------------ */
function guideCard(c, id) {
  const { T } = c;
  const spice = GUIDE_SPICE[id];
  return `<div class="guidecard"><h3>📖 ${T('guide.' + id + '.title')}</h3>
    <p class="hangul" lang="ko">${T('guide.' + id + '.ko')}</p>
    <dl>
      <dt>${T('guide.what')}</dt><dd>${T('guide.' + id + '.what')}</dd>
      <dt>${T('guide.pron')}</dt><dd><b>${T('guide.' + id + '.pron')}</b></dd>
      <dt>${T('guide.spice')}</dt><dd><span aria-label="${spice}/5">${'🌶️'.repeat(spice) || '—'}</span> ${T('guide.spice' + spice)}</dd>
      <dt>${T('guide.eat')}</dt><dd>${T('guide.' + id + '.eat')}</dd>
    </dl></div>`;
}

function modal(c) {
  const { app, T } = c, m = app.modal;
  let inner = '', label = '';
  if (m.type === 'guide') {
    label = T('nav.guide');
    inner = `<div class="tabs" role="tablist">${GUIDE_IDS.map((g) => `<button type="button" role="tab" data-act="guide" data-v="${g}" aria-selected="${m.id === g}" class="${m.id === g ? 'prim' : ''}">${T('guide.' + g + '.tab')}</button>`).join('')}</div>${guideCard(c, m.id)}`;
  } else if (m.type === 'help') {
    label = T('title.howto');
    inner = `<h2>${T('title.howto')}</h2><p>${T('help.intro')}</p><ul class="help">${['loop', 'assign', 'phone', 'delivery', 'stock', 'night', 'sns'].map((k) => `<li>${T('help.' + k)}</li>`).join('')}</ul>
      <h3>⌨ ${T('help.keys')}</h3><ul class="keys">${['space', 'q', 'a', 'num', 'f', 'm', 'g', 'esc'].map((k) => `<li>${T('help.key.' + k)}</li>`).join('')}</ul>`;
  } else if (m.type === 'about') {
    label = T('title.about');
    inner = `<h2>ℹ️ ${T('title.about')}</h2><p class="sub">${T('title.sub')}</p><p class="pitch">${T('title.pitch')}</p><p class="datanote">${T('title.data')}</p><p class="foot">${T('title.foot')}</p>`;
  } else if (m.type === 'credits') {
    label = T('credits.title');
    inner = `<h2>© ${T('credits.title')}</h2><p>${T('credits.intro')}</p>
      <ul class="credits">${CREDITS.map((x) => `<li><b>${esc(x.what)}</b> <small>${esc(x.author)} · ${esc(x.license)} · <code>assets/${esc(x.folder)}/</code></small></li>`).join('')}</ul>
      <p class="hint"><a href="./assets/CREDITS.md" target="_blank" rel="noopener">${T('credits.file')}</a></p>`;
  } else if (m.type === 'settings') {
    label = T('nav.settings');
    inner = `<h2>⚙️ ${T('nav.settings')}</h2>
      <div class="row"><span>${T('settings.lang')}</span>${btn('setLang', 'English', `data-v="en" aria-pressed="${app.lang === 'en'}" class="${app.lang === 'en' ? 'prim' : ''}"`)}${btn('setLang', '한국어', `data-v="ko" aria-pressed="${app.lang === 'ko'}" class="${app.lang === 'ko' ? 'prim' : ''}"`)}</div>
      <div class="row"><span>${T('settings.sound')}</span>${btn('toggleSound', app.sound ? T('settings.on') : T('settings.off'), `aria-pressed="${app.sound}"`)}</div>
      <div class="row"><span>${T('settings.reduce')}</span>${btn('toggleReduce', app.reduce ? T('settings.on') : T('settings.off'), `aria-pressed="${app.reduce}"`)}</div>
      <p class="hint">${T('settings.reduceHint')}</p>
      <div class="row"><span>${T('settings.reset')}</span>${btn('resetProgress', app.confirmReset ? T('settings.resetSure') : T('settings.resetBtn'), app.confirmReset ? 'class="danger"' : '')}</div>`;
  } else if (m.type === 'brief') {
    const s = stageById(m.id);
    label = T('stage.' + s.id + '.title');
    const newGuides = s.guide;
    inner = `<h2>${T('stage.' + s.id + '.title')}</h2><p>${T('stage.' + s.id + '.brief')}</p>
      <p>🎯 ${T('stage.goal', { served: s.goal.served, revenue: c.krw(s.goal.revenue), rating: s.goal.rating > 0 ? `★ ${s.goal.rating}` : '—' })}</p>
      <p>🌙 ${T('stage.night', { n: s.night.count, max: s.night.curseLimit })}</p>
      <p class="hint">${T('demo.assumption')}</p>
      ${newGuides.map((g) => guideCard(c, g)).join('')}`;
    return `<div class="overlay"><div class="card" role="dialog" aria-modal="true" aria-label="${esc(label)}"><div class="cardbody">${inner}</div>
      <div class="cardfoot">${btn('closeModal', T('modal.cancel'))}${btn('startStage', '🛒 ' + T('stage.toMarket'), `data-v="${s.id}" class="primary" id="focus-first"`)}</div></div></div>`;
  }
  return `<div class="overlay"><div class="card" role="dialog" aria-modal="true" aria-label="${esc(label)}"><div class="cardbody">${inner}</div><div class="cardfoot">${btn('closeModal', T('modal.close'), 'class="primary" id="focus-first"')}</div></div></div>`;
}

export { nextStageId };

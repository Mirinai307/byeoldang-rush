// Pure HTML-string views. No DOM access, so they can be tested in node.
import { t as tr } from '../i18n.mjs';
import {
  MENU, INGREDIENTS, ING_IDS, STAGES, stageById, GHOSTS, DAY_TICKS, NIGHT_TICKS, GUIDE_IDS, GUIDE_SPICE, WAGE_PER_DAY, COMMISSION, STATIONS, MS_PER_TICK,
} from '../game/data.mjs';
import {
  stockOf, totalUnits, soldOutMenus, cursedStation, clockText, dusk, forecast, isUnlocked, snsUnlocked, agentsUnlocked, orderDeadline, dayRating,
  highestUnlocked,
} from '../game/engine.mjs';
import { POST_TYPES, POST_IDS, computeBoost } from '../game/sns.mjs';
import { GRID_W, GRID_H, routeLength, MOVABLE } from '../game/grid.mjs';
import { POLICY_SCHEMA, policyToJson, anyAgentOn } from '../game/policy/schema.mjs';
import { buildPlan, nextStageId } from '../game/plan.mjs';
import { stationArt, crackArt, personArt, cookArt, riderArt, ghostArt, lampArt, handArt, titleArt } from './art.mjs';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const krw = (lang, n) => (lang === 'ko' ? `${Math.round(n).toLocaleString('en-US')}원` : `₩${Math.round(n).toLocaleString('en-US')}`);
const num = (n, d = 1) => (n == null ? '—' : (Math.round(n * 10 ** d) / 10 ** d).toString());
const CH_ICON = { walk: '🚶', phone: '☎️', delivery: '🛵' };

export function makeCtx(app) {
  const lang = app.lang;
  const T = (k, p) => tr(lang, k, p);
  return { app, lang, T, krw: (n) => krw(lang, n) };
}

const menuName = (id) => esc(MENU[id].name);
const gloss = (c, id) => (c.lang === 'en' ? `<small class="gloss">${esc(c.T('menu.' + id))}</small>` : '');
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
export function renderApp(app) {
  const c = makeCtx(app);
  let body = '';
  switch (app.screen) {
    case 'title': body = title(c); break;
    case 'stages': body = stages(c); break;
    case 'market': body = market(c); break;
    case 'play': body = play(c); break;
    case 'report': body = report(c); break;
    case 'agents': body = agentsScreen(c); break;
    case 'plan': body = planScreen(c); break;
    default: body = title(c);
  }
  const night = app.screen === 'play' && app.run && app.run.shift === 'night';
  const d = app.screen === 'play' && app.run ? dusk(app.run) : 0;
  const theme = night ? 'night' : app.screen === 'report' && app.run?.result && app.run.result.nightPlayed ? 'dusk' : 'day';
  const tick = Math.round(MS_PER_TICK / (app.speed || 1));
  return `<div class="app theme-${theme}${app.reduce ? ' reduce' : ''}" data-screen="${esc(app.screen)}" style="--dusk:${d.toFixed(3)};--tick:${tick}ms">
    <div class="dim" aria-hidden="true"></div>
    ${night ? '<div class="fogwrap" aria-hidden="true"><div class="fog f1"></div><div class="fog f2"></div><div class="fog f3"></div></div>' : ''}
    ${night && app.flash && !app.reduce ? '<div class="ghflash" aria-hidden="true"></div>' : ''}
    ${app.demo ? demoBar(c) : ''}
    ${app.screen !== 'play' && app.screen !== 'title' ? topbar(c) : ''}
    <main id="main" tabindex="-1">${body}</main>
    ${app.modal ? modal(c) : ''}
    ${app.screen === 'play' ? '' : toastsHtml(app, false)}
  </div>`;
}

/** At most `max` newest toasts are shown. */
export const MAX_TOASTS = 2;
export const visibleToasts = (list, max = MAX_TOASTS) => (list || []).slice(-max);

/** On the play screen toasts sit in the HUD (inline, reserved space) so they never cover the board or the log. Elsewhere: small bottom-right corner. */
export function toastsHtml(app, inline) {
  return `<div class="toasts${inline ? ' inline' : ''}" role="status" aria-live="polite">${visibleToasts(app.toasts).map((x) => `<div class="toast k-${esc(x.kind)}">${esc(x.text)}</div>`).join('')}</div>`;
}

function demoBar(c) {
  return `<div class="demobar"><b>${c.T('demo.badge')}</b> <span>${esc(c.app.demo.caption || '')}</span> ${btn('demoStop', c.T('demo.stop'))}</div>`;
}

function topbar(c) {
  const { app, T } = c;
  return `<nav class="topbar" aria-label="${T('nav.label')}">
    <button type="button" class="brand" data-act="nav" data-v="title">🏮 ${T('title.short')}</button>
    ${btn('nav', '🗺️ ' + T('nav.stages'), 'data-v="stages"')}
    ${btn('guide', '📖 ' + T('nav.guide'), 'data-v="tteokbokki"')}
    ${agentsUnlocked(app.campaign) ? btn('nav', '🤖 ' + T('nav.agents'), 'data-v="agents"') : ''}
    ${btn('modal', '⚙️ ' + T('nav.settings'), 'data-v="settings"')}
  </nav>`;
}

/* ------------ title ------------ */
function title(c) {
  const { app, T } = c;
  const started = app.campaign.day > 1 || Object.keys(app.campaign.cleared).length > 0;
  const [t1, t2] = T('title.name').split(/:\s*/);
  return `<section class="title">
    <div class="hero">
      ${titleArt()}
      <span class="plant l" aria-hidden="true">🏮</span><span class="plant r" aria-hidden="true">🏮</span>
      <div class="herotext">
        <h1><span class="t1">${t1}</span>${t2 ? `<span class="vh">: </span><span class="t2">${t2}</span>` : ''}</h1>
      </div>
    </div>
    <p class="pitch1">${T('title.line')}</p>
    <div class="menu">
      ${btn('nav', (started ? '▶ ' + T('title.continue') : '▶ ' + T('title.play')), 'data-v="stages" class="primary" id="focus-first"')}
      ${btn('demo', '🎬 ' + T('title.demo'))}
      ${btn('guide', '📖 ' + T('title.guide'), 'data-v="tteokbokki"')}
      ${btn('modal', '❓ ' + T('title.howto'), 'data-v="help"')}
      ${btn('modal', '⚙️ ' + T('nav.settings'), 'data-v="settings"')}
    </div>
    <details class="about"><summary>${T('title.about')}</summary>
      <p class="sub">${T('title.sub')}</p>
      <p class="pitch">${T('title.pitch')}</p>
      <p class="datanote">${T('title.data')}</p>
      <p class="foot">${T('title.foot')}</p>
    </details>
  </section>`;
}

/* ------------ stage select ------------ */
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
      <p>${T('stage.' + s.id + '.brief')}</p>
      <p class="feats" aria-hidden="true">${feats}</p>
      <p class="goal">🎯 ${T('stage.goal', { served: g.served, revenue: c.krw(g.revenue), rating: g.rating > 0 ? `★ ${g.rating}` : '—' })}</p>
      ${best ? `<p class="best">${esc(best)}</p>` : ''}
      ${open ? btn('brief', (done ? '↻ ' + T('stage.replay') : '▶ ' + T('stage.play')), `data-v="${s.id}" class="primary"`) : `<button type="button" disabled>${T('stage.needClear', { n: s.id - 1 })}</button>`}
    </li>`;
  }).join('');
  return `<section class="stages">
    <h2>${T('stages.title')}</h2>
    <div class="statusrow"><span>💰 ${c.krw(cp.cash)}</span><span>⭐ ${num(cp.rep)}</span><span>👻 ${T('stages.souls', { n: cp.souls })}</span><span>📅 ${T('stages.day', { n: cp.day })}</span></div>
    <p class="note">${T('stages.demoNote')}</p>
    <ol class="stagelist">${cards}</ol>
    <div class="row">
      ${agentsUnlocked(cp) ? btn('nav', '🤖 ' + T('nav.agents'), 'data-v="agents"') : `<span class="hint">🔒 ${T('stages.agentsLocked')}</span>`}
      ${highestUnlocked(cp) >= 1 ? btn('plan', '🧾 ' + T('nav.plan')) : ''}
    </div>
  </section>`;
}

/* ------------ market ------------ */
function forecastLine(c, run, stage) {
  const fc = forecast(stage, run.rep, run.boost);
  return c.T('market.forecast', { n: Math.round(fc.orders), pct: Math.round(fc.tourist * 100), rep: num(run.rep) });
}

function market(c) {
  const { app, T } = c, run = app.run, stage = stageById(run.stageId);
  const canShop = stage.market;
  const rows = ING_IDS.map((ing) => {
    const have = stockOf(run, ing), bought = run.bought[ing] || 0, res = run.reserve[ing] || 0, I = INGREDIENTS[ing];
    return `<tr>
      <th scope="row">${I.emoji} ${T('ing.' + ing)}</th>
      <td class="n">${have}</td>
      <td class="n">${c.krw(I.cost)}</td>
      <td class="n">${I.shelf >= 99 ? '—' : T('market.days', { n: I.shelf })}</td>
      <td>${canShop ? `<span class="stepper" role="group" aria-label="${T('market.buyOf', { ing: T('ing.' + ing) })}">
        ${btn('buy', '−', `data-id="${ing}" data-v="-1" aria-label="${T('market.minus1', { ing: T('ing.' + ing) })}"`)}
        <output>${bought}</output>
        ${btn('buy', '+1', `data-id="${ing}" data-v="1" aria-label="${T('market.plus1', { ing: T('ing.' + ing) })}"`)}
        ${btn('buy', '+5', `data-id="${ing}" data-v="5" aria-label="${T('market.plus5', { ing: T('ing.' + ing) })}"`)}</span>` : '—'}</td>
      <td>${canShop && stage.id >= 2 ? `<span class="stepper" role="group" aria-label="${T('market.reserveOf', { ing: T('ing.' + ing) })}">
        ${btn('reserve', '−', `data-id="${ing}" data-v="-1" aria-label="${T('market.reserveMinus', { ing: T('ing.' + ing) })}"`)}
        <output>${res}</output>
        ${btn('reserve', '+', `data-id="${ing}" data-v="1" aria-label="${T('market.reservePlus', { ing: T('ing.' + ing) })}"`)}</span>` : '—'}</td>
    </tr>`;
  }).join('');
  const boost = run.boost;
  const agentsOk = agentsUnlocked(app.campaign) && stage.agents;
  const marketLog = run.policy ? run.log.filter((e) => e.phase === 'market') : [];
  return `<section class="market">
    <h2>🛒 ${T('market.title', { n: stage.id })} <small>${T('stage.' + stage.id + '.title')}</small></h2>
    <div class="statusrow"><span>💰 ${c.krw(run.cash)}</span><span>⭐ ${num(run.rep)}</span><span>🎯 ${T('stage.goal', { served: stage.goal.served, revenue: c.krw(stage.goal.revenue), rating: stage.goal.rating > 0 ? `★ ${stage.goal.rating}` : '—' })}</span></div>
    <p class="hint">🔮 ${forecastLine(c, run, stage)} <em>(${T('demo.assumption')})</em></p>
    ${canShop ? '' : `<p class="callout">🎁 ${T('market.given')}</p>`}
    ${stage.id === 1 && !app.campaign.cleared[1] ? `<p class="tip">💡 ${T('tip.market1')}</p>` : ''}
    <div class="tablewrap"><table class="stock">
      <caption>${T('market.caption')} <em>(${T('demo.assumption')})</em></caption>
      <thead><tr><th>${T('market.item')}</th><th>${T('market.stock')}</th><th>${T('market.unit')}</th><th>${T('market.shelf')}</th><th>${T('market.buy')}</th><th>${T('market.reserve')}</th></tr></thead>
      <tbody>${rows}</tbody>
    </table></div>
    <p class="hint">${stage.cap != null ? `📦 ${T('market.cap', { used: totalUnits(run), cap: stage.cap })} ` : ''}${stage.id >= 2 ? T('market.reserveHint') : ''}</p>
    ${stage.hire ? `<p class="row"><label class="check"><input type="checkbox" data-change="hire" ${run.hired ? 'checked' : ''}> 🧑‍🍳 ${T('market.hire', { wage: c.krw(WAGE_PER_DAY) })}</label> <em>(${T('demo.assumption')})</em></p>` : ''}
    ${stage.rearrange ? layoutEditor(c, run) : ''}
    ${boost.count ? `<p class="callout">📸 ${T('market.boost', { n: boost.count, d: Math.round(boost.demand * 100), t: Math.round(boost.tourist * 100), cost: c.krw(boost.cost), min: boost.minutes })}</p>` : ''}
    ${agentsOk ? `<p class="row"><label class="check"><input type="checkbox" data-change="autopilot" ${run.policy ? 'checked' : ''}> 🤖 ${T('market.autopilot')}</label> ${btn('nav', T('market.editPolicy'), 'data-v="agents"')}</p>` :
      `<p class="hint">🔒 ${T('market.autopilotLocked')}</p>`}
    ${marketLog.length ? `<details open class="logbox"><summary>🤖 ${T('market.agentLog')} (${marketLog.length})</summary><ul class="log">${marketLog.map((e) => `<li class="a-${e.agent}">${logText(c, e)}</li>`).join('')}</ul></details>` : ''}
    <div class="row sticky">
      ${btn('nav', '← ' + T('nav.stages'), 'data-v="stages"')}
      ${btn('openShop', '🔔 ' + T('market.open'), 'class="primary" id="focus-first"')}
    </div>
  </section>`;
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

function board(c, run) {
  const { T } = c, L = run.layout, cursed = cursedStation(run);
  const pathTiles = new Set();
  for (const s of run.staff) if (s.cur && s.cur.path) for (const [x, y] of s.cur.path) pathTiles.add(y * GRID_W + x);
  let tiles = '';
  for (let y = 0; y < GRID_H; y++) for (let x = 0; x < GRID_W; x++) {
    tiles += `<i class="tile${pathTiles.has(y * GRID_W + x) ? ' path' : ''}${(x + y) % 2 ? ' alt' : ''}" style="grid-column:${x + 1};grid-row:${y + 1}"></i>`;
  }
  const liveOrders = run.orders.filter((o) => LIVE.includes(o.state));
  const seated = liveOrders.filter((o) => o.channel === 'walk' && o.state !== 'new');
  let blocks = '', ti = 0;
  const tablePos = [];
  for (const [x, y] of L.blocks) {
    if (x === 0 && y === 0) { blocks += `<span class="blk tablet" style="grid-column:${x + 1};grid-row:${y + 1}" title="${T('st.tablet')}">${stationArt('tablet')}</span>`; continue; }
    tablePos.push([x, y]);
    const o = seated[ti++];
    blocks += `<span class="blk table" style="grid-column:${x + 1};grid-row:${y + 1}" title="${T('st.table')}"><span class="top">🍽️</span>${o ? `<i class="sit${o.tourist ? ' tour' : ''}">${personArt(o.id, o.tourist)}</i>` : ''}</span>`;
  }
  const ringing = run.calls.some((x) => x.state === 'ringing');
  let sts = '';
  for (const [id, p] of Object.entries(L.stations)) {
    const st = run.stations[id];
    const dots = Array.from({ length: Math.min(st.slots, 3) }, (_, i) => (i < st.used ? '●' : '○')).join('');
    sts += `<div class="st st-${id}${st.used ? ' busy' : ''}${cursed === id ? ' cursed' : ''}" style="grid-column:${p[0] + 1};grid-row:${p[1] + 1}" title="${stationLabel(c, id)}">
      <span class="art">${stationArt(id, { ringing: id === 'phone' && ringing })}${cursed === id ? crackArt() : ''}</span><span class="lb">${stationShort(c, id)}</span>${id !== 'phone' && id !== 'fridge' ? `<span class="occ" aria-label="${T('st.use', { u: st.used, s: st.slots })}">${dots}</span>` : ''}
      ${cursed === id ? `<span class="curse" role="img" aria-label="${T('st.cursed')}">💀 ${Math.round(st.pressure)}</span>` : ''}</div>`;
  }
  const staff = run.staff.map((s) => {
    const say = staffSay(c, s, run);
    return `<div class="staff${c.app.selStaff === s.id ? ' sel' : ''}${s.cur ? (s.cur.phase === 'walk' ? ' walking' : ' working') : ' idle'}${s.y <= 0 ? ' low' : ''}" style="--x:${s.x};--y:${s.y}" aria-hidden="true"><span class="cook">${cookArt(s.id)}</span>${say.carry ? `<i class="carry">${say.carry}</i>` : ''}<em class="tag">${T('staff.name', { n: s.id + 1 })}</em><span class="say"><span class="sic">${say.ic}</span><span class="stx">${esc(say.tx)}</span></span></div>`;
  }).join('');
  // Ghost customers appear at the free tables first, then queue along the door side. Each keeps its own spot while it lives.
  // A ghost whose timer ran out stays a few minutes with red eyes ("Cursed!") before it vanishes.
  const slots = [...tablePos.map(([x, y]) => [((x + 0.5) / GRID_W) * 100, ((y + 0.75) / GRID_H) * 100]), [93, 30], [93, 58], [93, 86], [80, 86]];
  const taken = new Set();
  const isCursed = (o) => !LIVE.includes(o.state);
  const ghostOrders = run.orders.filter((o) => o.channel === 'ghost' && (LIVE.includes(o.state) || (CURSED_STATES.includes(o.state) && run.t - o.doneAt <= CURSE_SHOW_TICKS)));
  const ghosts = ghostOrders.sort((a, b) => isCursed(b) - isCursed(a) || a.id - b.id).slice(0, slots.length).map((o) => {
    let k = o.id % slots.length;
    while (taken.has(k)) k = (k + 1) % slots.length;
    taken.add(k);
    const cursedG = isCursed(o);
    const label = cursedG ? `<span class="gi">💀</span> ${T('ghost.cursed')}` : `<span class="gi">${GHOSTS[o.ghost].icon}</span> ${T('ticket.minLeft', { n: o.patienceLeft })}`;
    return `<span data-oid="g${o.id}" class="gh${cursedG ? ' cursed' : ''}" style="--gx:${Math.round(slots[k][0])}%;--gy:${Math.round(slots[k][1])}%"><b class="gt">${label}</b>${ghostArt(o.id, cursedG)}</span>`;
  }).join('');
  // Ghosts live in their own layer next to the floor: the floor is a stacking context (container-type), so anything inside it paints under the night overlays.
  const ghostLayer = run.shift === 'night' ? `<div class="ghostlayer" style="--w:${GRID_W};--h:${GRID_H}" aria-hidden="true">${ghosts}</div>` : '';
  return `<div class="scene${c.app.hit ? ' hit' : ''}">${shopfront(c, run, liveOrders)}<div class="floorwrap"><div class="floor" style="--w:${GRID_W};--h:${GRID_H}" role="img" aria-label="${T('board.label')}">${tiles}${blocks}${sts}${staff}</div>${ghostLayer}</div></div>`;
}

const LIVE = ['new', 'queued', 'working', 'cooking', 'ready'];
const CURSED_STATES = ['left', 'soldout'];
const CURSE_SHOW_TICKS = 5;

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

/** CSS/emoji shop front above the floor: wall with bilingual menu board, window (light follows the clock), door with the customer queue, rider, counter. */
function shopfront(c, run, live) {
  const { T } = c, stage = stageById(run.stageId), night = run.shift === 'night';
  const closing = night || run.phase === 'sunset';
  const waiting = live.filter((o) => o.channel === 'walk' && o.state === 'new');
  const queue = waiting.slice(0, 5).map((o) => `<span class="cust${o.tourist ? ' tour' : ''}">${personArt(o.id, o.tourist)}</span>`).join('') + (waiting.length > 5 ? `<span class="more">+${waiting.length - 5}</span>` : '');
  const rider = live.some((o) => o.channel === 'delivery' && (o.state === 'ready' || o.riderAt - run.t <= 6));
  const board = stage.menu.map((m) => `<li><span class="mk">${esc(MENU[m].name)}</span> <span class="me">${esc(tr('en', 'menu.' + m))}</span> <b>${c.krw(MENU[m].priceKrw)}</b></li>`).join('');
  const signCls = night ? ' after' : run.phase === 'sunset' ? ' flip' : '';
  return `<div class="shopfront${closing ? ' closing' : ''}" aria-hidden="true">
    <div class="awning"></div>
    <div class="window"><span class="sky">${night ? '🌙' : '☀️'}</span></div>
    <div class="menuboard"><h4>${T('shop.menu')}</h4><ul>${board}</ul></div>
    <div class="doorarea">
      <div class="queue">${night ? '' : queue}</div>
      ${rider ? `<span class="rider" title="${T('shop.rider')}">${riderArt()}<small>${T('shop.rider')}</small></span>` : ''}
      <div class="door"><span class="sign${signCls}"><span class="f1">${T('shop.open')}</span><span class="f2">${T('shop.closed')}</span></span><span class="dr"><i>별</i><i>당</i><i>분</i></span></div>
    </div>
    <div class="counter"><span>🧾</span><span>🥤</span><span>🍵</span><span>🥢</span></div>
    ${night ? `<span class="lamp">${lampArt()}<i class="cone"></i></span><span class="talisman t1">符</span><span class="talisman t2">符</span><span class="talisman t3">符</span><span class="hand h1">${handArt()}</span><span class="hand h2">${handArt()}</span>` : ''}
  </div>`;
}

function staffBar(c, run) {
  return `<ul class="staffbar">${run.staff.map((s) => {
    const q = s.queue.filter((id) => { const o = run.orders.find((x) => x.id === id); return o && ['queued', 'working', 'cooking'].includes(o.state); }).length;
    return `<li><button type="button" class="chip staffchip${c.app.selStaff === s.id ? ' sel' : ''}" data-act="selStaff" data-v="${s.id}" aria-pressed="${c.app.selStaff === s.id}">
      <b>🧑‍🍳 ${c.T('staff.name', { n: s.id + 1 })}</b> <span class="status">${staffStatus(c, s, run)}</span> <small>${c.T('staff.queue', { q })} · ${c.T('staff.walked', { n: s.walked })}</small></button></li>`;
  }).join('')}</ul>`;
}

function timerText(c, run, o) {
  const T = c.T;
  if (o.channel === 'delivery') { const n = o.riderAt - run.t; return { n, text: `🛵 ${T('ticket.rider', { n })}` }; }
  if (o.channel === 'phone') { const n = o.pickupAt - run.t; return { n, text: `📞 ${n >= 0 ? T('ticket.pickup', { n }) : T('ticket.pickupLate', { n: -n })}` }; }
  if (o.channel === 'ghost') return { n: o.patienceLeft, text: `${GHOSTS[o.ghost].icon} ${T('ticket.minLeft', { n: o.patienceLeft })}` };
  return { n: o.patienceLeft, text: `⏳ ${T('ticket.patience', { n: o.patienceLeft })}` };
}

function tickets(c, run) {
  const { T } = c;
  const live = run.orders.filter((o) => ['new', 'queued', 'working', 'cooking', 'ready'].includes(o.state))
    .sort((a, b) => orderDeadline(run, a) - orderDeadline(run, b) || a.id - b.id);
  const sold = new Set(soldOutMenus(run));
  const items = live.map((o) => {
    const tm = timerText(c, run, o), urgent = o.state !== 'ready' && tm.n <= 10;
    const icon = o.channel === 'ghost' ? GHOSTS[o.ghost].icon : CH_ICON[o.channel];
    const canAssign = o.state === 'new' || o.state === 'queued';
    const assign = canAssign ? run.staff.map((s) => `<button type="button" data-act="assign" data-id="${o.id}" data-v="${s.id}" class="${o.staff === s.id ? 'cur' : ''}${c.app.selStaff === s.id ? ' prim' : ''}" aria-label="${T('ticket.assignTo', { id: o.id, n: s.id + 1 })}">→${s.id + 1}</button>`).join('') : '';
    const explain = o.tourist && o.channel === 'walk' && !o.explained && o.state !== 'ready' ? `<button type="button" data-act="explain" data-id="${o.id}" aria-label="${T('ticket.explain')}">📖 ${T('ticket.explainShort')}</button>` : '';
    return `<li class="ticket ch-${o.channel} st-${o.state}${urgent ? ' urgent' : ''}${o.tourist ? ' tourist' : ''}" data-oid="${o.id}">
      <div class="t1"><span class="ico" aria-hidden="true">${icon}</span> <b>#${o.id}</b> <span class="chn">${T('ch.' + o.channel)}</span> ${o.tourist ? `<span class="chip tour" title="${T('ticket.tourist')}">🌏 ${T('ticket.touristShort')}</span>` : ''}</div>
      <div class="t2">${MENU[o.menuId].emoji} ${menuName(o.menuId)} <b>×${o.qty}</b> ${gloss(c, o.menuId)}</div>
      <div class="t3"><span class="timer">${urgent ? '⚠ ' : ''}${tm.text}</span> <span class="state">${T('state.' + o.state, { n: (o.staff ?? 0) + 1 })}</span></div>
      <div class="t4">${assign}${explain}</div>
    </li>`;
  }).join('');
  return `<section class="panel tix" aria-label="${T('tickets.title')}"><h3>🧾 ${T('tickets.title')} <span class="count">${live.length}</span></h3>
    ${sold.size ? `<p class="soldout">⛔ ${T('stock.soldout')}: ${[...sold].map((m) => `${MENU[m].emoji} ${menuName(m)}`).join(', ')}</p>` : ''}
    ${items ? `<ul class="ticketlist">${items}</ul>` : `<p class="empty">${T('tickets.empty')}</p>`}</section>`;
}

function calls(c, run) {
  const { T } = c;
  const ringing = run.calls.filter((x) => x.state === 'ringing' || x.state === 'claimed');
  if (!ringing.length) return '';
  return `<section class="panel calls" aria-label="${T('calls.title')}">${ringing.map((x) => {
    const left = x.expires - run.t + 1;
    return `<div class="call ${x.state}${left <= 4 ? ' urgent' : ''}"><span class="ring" aria-hidden="true">☎️</span> <b>${x.state === 'ringing' ? T('calls.ringing') : T('calls.claimed')}</b> <span class="timer">⏱ ${T('calls.left', { n: left })}</span>
      ${x.state === 'ringing' ? run.staff.map((s) => `<button type="button" data-act="answer" data-id="${x.id}" data-v="${s.id}" class="${c.app.selStaff === s.id ? 'prim' : ''}">${T('calls.answer', { n: s.id + 1 })}</button>`).join('') : ''}</div>`;
  }).join('')}</section>`;
}

function collapsible(c, key, cls, icon, label, body) {
  const open = !!(c.app.panels && c.app.panels[key]);
  return `<section class="panel ${cls} collapsible${open ? ' open' : ''}"><div class="phead"><h3>${icon} ${label}<span class="chev" aria-hidden="true">▾</span></h3><button type="button" class="ptoggle" data-act="togglePanel" data-v="${key}" aria-expanded="${open}" aria-controls="pb-${key}" aria-label="${esc(label)}"></button></div><div class="pbody" id="pb-${key}">${body}</div></section>`;
}

function stockPanel(c, run) {
  const stage = stageById(run.stageId);
  const items = ING_IDS.filter((i) => stockOf(run, i) > 0 || stage.menu.some((m) => MENU[m].steps.some((st) => i in st.use))).map((i) => {
    const q = stockOf(run, i), r = run.reserve[i] || 0;
    return `<li class="stk${q === 0 ? ' zero' : ''}" title="${c.T('ing.' + i)}"><span class="se" aria-hidden="true">${INGREDIENTS[i].emoji}</span><span class="sn">${c.T('ing.' + i)}</span><b>${q}</b>${r && run.shift === 'day' ? `<small class="lock" title="${c.T('stock.reservedHint')}">🔒${r}</small>` : ''}</li>`;
  }).join('');
  return collapsible(c, 'stock', 'stockp', '📦', c.T('stock.title'), `<ul class="stocklist">${items}</ul>${Object.values(run.reserve).some((v) => v) && run.shift === 'day' ? `<p class="hint">🔒 ${c.T('stock.reservedHint')}</p>` : ''}`);
}

function logPanel(c, run) {
  if (!run.policy) return '';
  const last = run.log.filter((e) => e.phase !== 'market').slice(-6).reverse();
  return collapsible(c, 'log', 'logp', '🤖', c.T('log.title'), last.length ? `<ul class="log">${last.map((e) => `<li class="a-${e.agent}"><small>${clockAt(run, e)}</small> ${logText(c, e)}</li>`).join('')}</ul>` : `<p class="empty">${c.T('log.empty')}</p>`);
}
function clockAt(run, e) {
  const m = (12 * 60 + (e.shift === 'night' ? DAY_TICKS : 0) + e.t) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

function tipFor(c, run) {
  const { app } = c;
  if (run.stageId !== 1 || app.campaign.cleared[1] || app.tipsOff || run.phase !== 'day') return '';
  const newO = run.orders.find((o) => o.state === 'new');
  const busy = run.staff.some((s) => s.cur);
  let key = null;
  if (run.t < 3) key = 'tip.play0';
  else if (newO) key = 'tip.play1';
  else if (busy) key = 'tip.play2';
  else if (run.stats.day.served >= 1 && run.t < 150) key = 'tip.play3';
  if (!key) return '';
  return `<div class="tipcard" role="note">💡 ${c.T(key)} ${btn('tipsOff', '✕', `aria-label="${c.T('tip.dismiss')}"`)}</div>`;
}

function hud(c, run, stage) {
  const { T, app } = c;
  const night = run.shift === 'night';
  const len = night ? NIGHT_TICKS : DAY_TICKS;
  const pct = run.phase === 'sunset' ? 100 : (100 * run.t) / len;
  const left = Math.max(0, len - run.t);
  const d = run.stats.day, n = run.stats.night, rating = dayRating(run);
  const goal = stage.goal;
  const gpct = Math.round(50 * (Math.min(1, d.served / goal.served) + Math.min(1, d.revenue / goal.revenue)));
  const lbl = (k) => `<span class="bl"> ${T(k)}</span>`;
  return `<header class="hud">
    <div class="hudrow top">
      <b class="stagename">${T('hud.stage', { n: stage.id })}</b>
      <span class="clock" aria-label="${T('hud.clock')}">🕒 ${clockText(run)}</span>
      <span class="sunbar" role="progressbar" aria-valuemin="0" aria-valuemax="${len}" aria-valuenow="${run.t}" aria-label="${night ? T('hud.dawn') : T('hud.sunset')}"><i style="width:${pct}%"></i><em style="left:${pct}%">${night ? '🌙' : '☀️'}</em></span>
      <span class="left">${night ? T('hud.dawnIn', { n: left }) : T('hud.sunsetIn', { n: left })}</span>
    </div>
    <div class="hudrow stats">
      <span class="stat" title="${T('hud.cash')}">💰 ${c.krw(run.cash)}</span>
      <span class="stat" title="${T('hud.rating')}">⭐ ${num(rating)}</span>
      ${night
    ? `<span class="souls stat" title="${T('hud.souls')}">👻 ${T('hud.soulsN', { n: n.served })}</span><span class="curses stat">💀 ${T('hud.cursesN', { n: n.cursed, max: stage.night.curseLimit })}</span>`
    : `<span class="goalp stat" title="${T('hud.goalTitle')}">🎯 ${T('hud.goal', { s: d.served, gs: goal.served, r: Math.round(d.revenue / 1000), gr: Math.round(goal.revenue / 1000) })}<span class="gbar" aria-hidden="true"><i style="width:${gpct}%"></i></span></span>`}
    </div>
    <div class="hudrow controls">
      <div class="hudctl">
        <div class="grp" role="group" aria-label="${T('hud.speed')}">
          ${btn('pause', `${app.paused ? '▶' : '⏸'}${lbl(app.paused ? 'hud.resume' : 'hud.pause')}`, `aria-pressed="${app.paused}" title="${app.paused ? T('hud.resume') : T('hud.pause')}"`)}
          ${[1, 2, 4, 8].map((s) => btn('speed', `${s}×`, `data-v="${s}" aria-pressed="${app.speed === s}" class="${app.speed === s ? 'prim' : ''}" title="${T('hud.speed')} ${s}×"`)).join('')}
        </div>
        <div class="grp" role="group" aria-label="${T('hud.more')}">
          ${btn('toggleSound', `${app.sound ? '🔊' : '🔇'}${lbl('hud.sound')}`, `aria-pressed="${app.sound}" aria-label="${T('settings.sound')}" title="${T('settings.sound')}"`)}
          ${btn('modal', `❓${lbl('hud.help')}`, `data-v="help" aria-label="${T('title.howto')}" title="${T('title.howto')}"`)}
          ${btn('guide', `📖${lbl('hud.guide')}`, `data-v="tteokbokki" aria-label="${T('nav.guide')}" title="${T('nav.guide')}"`)}
        </div>
      </div>
      ${toastsHtml(app, true)}
    </div></header>`;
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
  const night = run.shift === 'night';
  return `<section class="play${night ? ' is-night' : ''}${run.phase === 'sunset' ? ' is-dusk' : ''}">
    ${hud(c, run, stage)}
    ${night && run.t < 25 ? `<p class="nightbanner" role="status">👻 ${T('night.banner', { n: stage.night.count, max: stage.night.curseLimit })}</p>` : ''}
    <div class="main">
      <div class="boardwrap">${board(c, run)}${staffBar(c, run)}${tipFor(c, run)}</div>
      <aside class="side">${calls(c, run)}${tickets(c, run)}${stockPanel(c, run)}${logPanel(c, run)}</aside>
    </div>
    ${run.phase === 'sunset' ? duskfx(c, run) + sunsetCard(c, run, stage) : ''}
  </section>`;
}

/* ------------ report ------------ */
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
  return `<section class="report">
    <h2 class="verdict ${r.cleared ? 'ok' : 'no'}">${r.cleared ? '🎉' : '👻'} ${verdict}</h2>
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
    <div class="row sticky">
      ${hasNext ? btn('startNext', '▶ ' + T('report.next', { n: nextId }), 'class="primary" id="focus-first"') : ''}
      ${btn('retry', '↻ ' + T('report.retry'), r.cleared ? '' : 'class="primary" id="focus-first"')}
      ${btn('plan', '🧾 ' + T('nav.plan'))}
      ${agentsUnlocked(app.campaign) ? btn('nav', '🤖 ' + T('nav.agents'), 'data-v="agents"') : ''}
      ${btn('nav', '🗺️ ' + T('nav.stages'), 'data-v="stages"')}
    </div>
    ${r.cleared && stage.id === 5 ? `<p class="callout">🏆 ${T('report.finished')}</p>` : ''}
  </section>`;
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
  return `<section class="agents">
    <h2>🤖 ${T('agents.title')}</h2>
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
    ${last.length ? `<section class="panel"><h3>🤖 ${T('log.title')}</h3><ul class="log">${last.map((e) => `<li class="a-${e.agent}">${logText(c, e)}</li>`).join('')}</ul></section>` : ''}
    <div class="row sticky">${btn('nav', '🗺️ ' + T('nav.stages'), 'data-v="stages" class="primary"')}</div>
  </section>`;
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
  return `<section class="plan"><div class="noprint row">${btn('planDownload', '⬇ ' + T('plan.json'))}${btn('print', '🖨 ' + T('plan.print'))}${btn('nav', '← ' + T('nav.stages'), 'data-v="stages"')}</div>
    ${planView(c, plan)}</section>`;
}

/* ------------ modals ------------ */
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
    return `<div class="overlay"><div class="card" role="dialog" aria-modal="true" aria-label="${esc(label)}">${inner}
      <div class="row">${btn('closeModal', T('modal.cancel'))}${btn('startStage', '🛒 ' + T('stage.toMarket'), `data-v="${s.id}" class="primary" id="focus-first"`)}</div></div></div>`;
  }
  return `<div class="overlay"><div class="card" role="dialog" aria-modal="true" aria-label="${esc(label)}">${inner}<div class="row">${btn('closeModal', T('modal.close'), 'class="primary" id="focus-first"')}</div></div></div>`;
}

export { nextStageId };

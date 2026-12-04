// UI controller: state, events, game loop, persistence, demo mode. Rules live in src/game.
import { renderApp, makeCtx, STAGE_SIZE } from './ui/views.mjs';
import { resolveTap } from './ui/taps.mjs';
import { patch } from './ui/patch.mjs';
import { sfx, setMusic } from './ui/audio.mjs';
import { loadSave, writeSave, clearSave } from './ui/store.mjs';
import {
  newCampaign, openShop, proceed, assignOrder, answerCall, explainOrder, buy, setReserve, hire, moveStation, setLayout, applyResult, markGuide,
  queuePost, removePost, orderDeadline, stockOf,
} from './game/engine.mjs';
import { beginStage, setRunPolicy, step, shadowCompare, makeDemoCampaign } from './game/runner.mjs';
import { promoAgent } from './game/agents.mjs';
import { DEFAULT_POLICY, BASELINE_POLICY, validatePolicy, policyToJson } from './game/policy/schema.mjs';
import { stageById, MENU, LAYOUTS, MS_PER_TICK } from './game/data.mjs';
import { suggestLayout } from './game/grid.mjs';
import { buildPlan } from './game/plan.mjs';
import { t as tr } from './i18n.mjs';
import { preloadFiles } from './ui/scene.mjs';

const root = document.getElementById('app');
const saved = loadSave();
const osReduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const params = new URLSearchParams(location.search);

const app = {
  screen: 'title', lang: saved?.settings.lang || 'en',
  sound: false, reduce: saved?.settings.reduce ?? osReduce,
  campaign: saved?.campaign || newCampaign(), policy: saved?.policy || structuredClone(DEFAULT_POLICY),
  run: null, speed: 1, paused: false, modal: null, selStaff: 0, layoutSel: null, toasts: [], shadow: null,
  policyText: null, policyErrors: [], demo: null, tipsOff: false, confirmReset: false, panels: {}, hit: false, flash: false,
  sel: null, pop: null, coins: [], orient: 'land',
};

let dirty = true, focusNext = true, shownScreen = '', feedIdx = 0, acc = 0, last = performance.now(), hitUntil = 0, flashUntil = 0, ghostSeen = 0, lastWail = 0, coinId = 0;
const T = (k, p) => tr(app.lang, k, p);
const persist = () => { if (!app.demo) writeSave(app); };
const toast = (text, kind = 'info', ms = 2400) => { app.toasts.push({ text, kind, until: performance.now() + ms }); app.toasts = app.toasts.slice(-2); dirty = true; };

/* ---------- rendering ---------- */
function render() {
  const active = document.activeElement;
  const sig = active && active !== document.body && root.contains(active)
    ? { act: active.dataset.act, id: active.dataset.id, v: active.dataset.v, x: active.dataset.x, y: active.dataset.y, path: active.dataset.path, tag: active.tagName, idAttr: active.id }
    : null;
  patch(root, renderApp(app));
  if (shownScreen !== app.screen) { shownScreen = app.screen; for (const b of root.querySelectorAll('.cardbody')) b.scrollTop = 0; }
  document.documentElement.lang = app.lang;
  document.title = tr(app.lang, 'title.name');
  document.body.classList.toggle('reduce', app.reduce);
  if (focusNext) {
    focusNext = false;
    const el = root.querySelector('#pop-first') || root.querySelector('#focus-first') || root.querySelector('main');
    if (el) el.focus({ preventScroll: true });
  } else if (sig && (document.activeElement === document.body || !root.contains(document.activeElement))) {
    let sel = null;
    if (sig.idAttr) sel = `#${sig.idAttr}`;
    else if (sig.act) sel = `[data-act="${sig.act}"]` + (sig.id != null ? `[data-id="${sig.id}"]` : '') + (sig.v != null ? `[data-v="${sig.v}"]` : '') + (sig.x != null ? `[data-x="${sig.x}"][data-y="${sig.y}"]` : '');
    const el = sel && root.querySelector(sel);
    if (el) el.focus({ preventScroll: true });
  }
  if (app.screen === 'market' && app.layoutSel && document.activeElement?.classList?.contains('cell')) {
    const st = root.querySelector(`[data-act="layoutSel"][data-id="${app.layoutSel}"]`);
    if (st && st !== document.activeElement) st.focus({ preventScroll: true });
  }
  dirty = false;
  const mode = !app.sound ? 'off' : app.screen === 'play' && app.run && app.run.shift === 'night' ? 'night' : 'day';
  setMusic(mode);
}

function go(screen) { app.screen = screen; app.modal = null; app.pop = null; app.sel = null; app.toasts = []; app.coins = []; app.say = ''; focusNext = true; dirty = true; window.scrollTo(0, 0); }

/** Scroll a card's own body (never the page or the stage) so `sel` is in view. */
function scrollCardTo(sel) {
  const el = root.querySelector(sel);
  const box = el && el.closest('.cardbody');
  if (!box) return;
  const top = el.getBoundingClientRect().top - box.getBoundingClientRect().top;
  box.scrollTop += top - 40;
}

/* ---------- stage scaling: one fixed logical canvas, letterboxed to fit the viewport ---------- */
function fit() {
  const w = window.innerWidth || 880, h = window.innerHeight || 540;
  const orient = w >= h ? 'land' : 'port';
  const [W, H] = STAGE_SIZE[orient];
  document.documentElement.style.setProperty('--k', String(Math.min(w / W, h / H)));
  if (app.orient !== orient) { app.orient = orient; dirty = true; }
}
window.addEventListener('resize', () => { fit(); if (dirty) render(); });
window.visualViewport?.addEventListener('resize', () => { fit(); if (dirty) render(); });

/* ---------- game flow ---------- */
function startStage(id, { autopilot = false } = {}) {
  const stage = stageById(id);
  app.run = beginStage(app.campaign, id, autopilot ? app.policy : null);
  for (const g of stage.guide) markGuide(app.campaign, g);
  for (const f of preloadFiles(stage)) { const im = new Image(); im.src = f; } // only the strips this stage uses
  app.shadow = null; app.layoutSel = null; app.paused = false; app.speed = app.demo ? 8 : 1; feedIdx = 0; acc = 0; ghostSeen = 0;
  persist();
  go('market');
}

function goReport() {
  const run = app.run;
  applyResult(app.campaign, run);
  if (run.policy) promoAgent(app.campaign, run);
  persist();
  app.shadow = null;
  sfx(run.result.cleared ? 'saved' : 'bad', app.sound);
  go('report');
}

function processFeed() {
  const run = app.run;
  if (!run) return;
  // Ghost wail: once per batch of newly arrived ghost customers, at most every 1.5 s of real time.
  let newGhost = false;
  for (const o of run.orders) if (o.channel === 'ghost' && o.id > ghostSeen) { ghostSeen = o.id; newGhost = true; }
  if (newGhost && performance.now() - lastWail > 1500) {
    lastWail = performance.now(); sfx('wail', app.sound);
    // brief screen flash on arrival (the view skips it under reduced motion)
    app.flash = true; flashUntil = lastWail + 450;
  }
  for (; feedIdx < run.feed.length; feedIdx++) {
    const f = run.feed[feedIdx];
    const p = { ...f.params };
    if (p.menuId) p.menu = MENU[p.menuId].name;
    if (p.rev != null) p.rev = makeCtx(app).krw(p.rev);
    const map = { served: ['served', 'good', 'served'], saved: ['saved', 'ghost', 'saved'], cursed: ['cursed', 'bad', 'cursed'], left: ['left', 'bad', 'bad'], late: ['late', 'bad', 'bad'], missed: ['missed', 'bad', 'bad'], soldout: ['soldout', 'bad', 'bad'], ring: ['ring', 'info', 'ring'], night: ['night', 'ghost', 'stinger'], open: ['open', 'info', 'open'], sunset: [null, 'info', 'sunset'] };
    const m = map[f.key];
    if (f.key === 'cursed') { app.hit = true; hitUntil = performance.now() + 600; }
    if (f.key === 'served' && p.rev) coinPop('+' + p.rev);
    if (f.key === 'saved') coinPop('+👻');
    if (!m) continue;
    if (f.key === 'night') {
      // one compact banner instead of a big card plus a toast; it is announced through the toasts live region and goes away after 2.5 s
      const st = stageById(run.stageId);
      app.toasts = app.toasts.filter((x) => x.kind !== 'night');
      toast('👻 ' + T('night.banner', { n: st.night.count, max: st.night.curseLimit }), 'night', 2500);
    } else if (f.key === 'served') { app.say = T('toast.served', p); dirty = true; } // coin pop at the pack counter + screen-reader line, no text toast over the board
    else if (f.key === 'saved') { app.toasts = app.toasts.filter((x) => x.kind !== 'ghost'); toast(T('toast.saved', p), m[1]); } // one "Soul saved" slot, newest replaces the previous
    else if (m[0]) toast(T('toast.' + m[0], p), m[1]);
    sfx(m[2], app.sound);
  }
}

/* ---------- actions ---------- */
function coinPop(text) { app.coins = [...app.coins, { id: ++coinId, text, until: performance.now() + 750 }].slice(-2); dirty = true; }

/** A tap on a scene object: resolve it to an existing action (assign / answer), a selection or a popup. */
function applyTap(kind, id) {
  const r = resolveTap(app, kind, id);
  if (r.type === 'act') { actions[r.act]({ id: String(r.id), v: String(r.v) }); app.sel = null; }
  else if (r.type === 'select') { app.sel = r.sel; if (r.selStaff != null) app.selStaff = r.selStaff; sfx('click', app.sound); }
  else if (r.type === 'pop') { app.pop = { type: r.pop }; focusNext = true; }
  dirty = true;
}

function quickAssign() {
  const run = app.run;
  if (!run || app.screen !== 'play') return;
  const o = run.orders.filter((x) => x.state === 'new').sort((a, b) => orderDeadline(run, a) - orderDeadline(run, b) || a.id - b.id)[0];
  if (o) { assignOrder(run, o.id, app.selStaff); app.sel = null; sfx('click', app.sound); dirty = true; }
}
function quickAnswer() {
  const run = app.run;
  const c = run?.calls.find((x) => x.state === 'ringing');
  if (c) { answerCall(run, app.selStaff, c.id); sfx('click', app.sound); dirty = true; }
}

function download(name, text) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function setPolicyPath(path, value) {
  const [a, k] = path.split('.');
  const next = structuredClone(app.policy);
  next[a][k] = value;
  const v = validatePolicy(next);
  app.policy = v.policy; app.policyText = null; app.policyErrors = []; persist(); dirty = true;
}

function routesFor(run) {
  const stage = stageById(run.stageId);
  return stage.menu.map((m) => ({ seq: MENU[m].steps.map((s) => s.st), weight: stage.day.menuW[m] }));
}

const actions = {
  nav: (d) => { if (d.v === 'agents' || d.v === 'stages' || d.v === 'title') go(d.v); },
  demo: () => startDemo(),
  demoStop: () => stopDemo(),
  guide: (d) => { app.modal = { type: 'guide', id: d.v }; markGuide(app.campaign, d.v); dirty = true; focusNext = true; },
  modal: (d) => { app.modal = { type: d.v }; app.confirmReset = false; dirty = true; focusNext = true; },
  closeModal: () => { app.modal = null; app.confirmReset = false; dirty = true; },
  setLang: (d) => { app.lang = d.v === 'ko' ? 'ko' : 'en'; persist(); dirty = true; },
  toggleSound: () => { app.sound = !app.sound; sfx('click', app.sound); dirty = true; },
  toggleReduce: () => { app.reduce = !app.reduce; persist(); dirty = true; },
  resetProgress: () => {
    if (!app.confirmReset) { app.confirmReset = true; dirty = true; return; }
    clearSave(); app.campaign = newCampaign(); app.policy = structuredClone(DEFAULT_POLICY); app.run = null; app.confirmReset = false; go('title');
  },
  brief: (d) => { app.modal = { type: 'brief', id: Number(d.v) }; dirty = true; focusNext = true; },
  startStage: (d) => startStage(Number(d.v)),
  buy: (d) => { if (buy(app.run, d.id, Number(d.v))) sfx('click', app.sound); dirty = true; },
  reserve: (d) => { const cur = app.run.reserve[d.id] || 0; setReserve(app.run, d.id, Math.min(stockOf(app.run, d.id), cur + Number(d.v))); dirty = true; },
  layoutSel: (d) => { app.layoutSel = app.layoutSel === d.id ? null : d.id; dirty = true; },
  layoutCell: (d) => { if (app.layoutSel && moveStation(app.run, app.layoutSel, Number(d.x), Number(d.y))) sfx('click', app.sound); dirty = true; },
  layoutSuggest: () => { setLayout(app.run, suggestLayout(app.run.layout, routesFor(app.run))); dirty = true; },
  layoutReset: () => { const c = app.run; setLayout(c, LAYOUTS[stageById(c.stageId).layout]); dirty = true; },
  openShop: () => { if (openShop(app.run)) { app.layoutSel = null; app.paused = false; go('play'); } },
  selStaff: (d) => { app.selStaff = Number(d.v); dirty = true; },
  tapOrder: (d) => applyTap('order', Number(d.id)),
  tapStaff: (d) => applyTap('staff', Number(d.v)),
  tapStation: (d) => applyTap('station', d.id),
  tapDoor: () => {
    if (app.screen === 'market') actions.openShop();
    else if (app.run && app.run.phase === 'sunset') actions.proceed();
  },
  pop: (d) => { app.pop = app.pop?.type === d.v ? null : { type: d.v }; focusNext = d.v !== 'cat'; dirty = true; },
  closePop: () => { app.pop = null; dirty = true; },
  clearSel: () => { app.sel = null; dirty = true; },
  assign: (d) => { assignOrder(app.run, Number(d.id), Number(d.v)); sfx('click', app.sound); dirty = true; },
  answer: (d) => { answerCall(app.run, Number(d.v), Number(d.id)); sfx('click', app.sound); dirty = true; },
  explain: (d) => { if (explainOrder(app.run, Number(d.id))) { const o = app.run.orders.find((x) => x.id === Number(d.id)); app.modal = { type: 'guide', id: MENU[o.menuId].guide }; markGuide(app.campaign, MENU[o.menuId].guide); } app.sel = null; dirty = true; focusNext = true; },
  pause: () => { app.paused = !app.paused; dirty = true; },
  speed: (d) => { app.speed = Number(d.v); dirty = true; },
  tipsOff: () => { app.tipsOff = true; dirty = true; },
  togglePanel: (d) => { app.panels = { ...app.panels, [d.v]: !app.panels[d.v] }; dirty = true; },
  proceed: () => { app.pop = null; app.sel = null; proceed(app.run); if (app.run.phase === 'report') goReport(); else { sfx('night', app.sound); dirty = true; focusNext = true; } },
  startNext: () => startStage(Math.min(5, app.run.stageId + 1), { autopilot: !!app.run.policy }),
  retry: () => startStage(app.run.stageId, { autopilot: !!app.run.policy }),
  post: (d) => {
    const run = app.run, stage = stageById(run.stageId);
    const menuId = stage.menu.includes('fishcake-tteokbokki') ? 'fishcake-tteokbokki' : 'original';
    if (!queuePost(app.campaign, d.id, menuId)) toast(T('sns.none'), 'bad');
    persist(); dirty = true;
  },
  unpost: (d) => { removePost(app.campaign, Number(d.v)); persist(); dirty = true; },
  compare: () => { app.shadow = shadowCompare(app.run, app.policy); dirty = true; },
  plan: () => go('plan'),
  planDownload: () => download('tomorrows-plan.json', JSON.stringify(buildPlan(app.campaign, app.policy), null, 2)),
  print: () => window.print(),
  prio: (d) => {
    const arr = [...app.policy.order.channelPriority], i = Number(d.v), j = d.id === 'up' ? i - 1 : i + 1;
    if (j < 0 || j >= arr.length) return;
    [arr[i], arr[j]] = [arr[j], arr[i]];
    setPolicyPath('order.channelPriority', arr);
  },
  policyApply: () => {
    const text = document.getElementById('policy-json')?.value ?? '';
    app.policyText = text;
    try {
      const v = validatePolicy(JSON.parse(text));
      app.policyErrors = v.errors;
      if (v.ok) { app.policy = v.policy; app.policyText = null; persist(); toast(T('toast.open'), 'info'); } else { app.policy = v.policy; }
    } catch (e) { app.policyErrors = [`JSON: ${e.message}`]; }
    dirty = true;
  },
  policyDefault: () => { app.policy = structuredClone(DEFAULT_POLICY); app.policyText = null; app.policyErrors = []; persist(); dirty = true; },
  policyBaseline: () => { app.policy = structuredClone(BASELINE_POLICY); app.policyText = null; app.policyErrors = []; persist(); dirty = true; },
  policyDownload: () => download('policy.json', policyToJson(app.policy)),
};

const changes = {
  hire: (el) => { hire(app.run, el.checked); dirty = true; },
  autopilot: (el) => { setRunPolicy(app.run, el.checked ? app.policy : null); dirty = true; },
  policyBool: (el) => setPolicyPath(el.dataset.path, el.checked),
  policyNum: (el) => { const n = Number(el.value); if (Number.isFinite(n)) setPolicyPath(el.dataset.path, n); },
};

root.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled || !root.contains(el)) return;
  const fn = actions[el.dataset.act];
  if (fn) { try { fn(el.dataset, e); } catch (err) { console.error(err); toast(String(err.message || err), 'bad'); } }
  if (dirty) render();
});
root.addEventListener('change', (e) => {
  const el = e.target.closest('[data-change]');
  const fn = el && changes[el.dataset.change];
  if (fn) { fn(el); render(); }
});
// Tap ripple at the pointer (a short-lived element outside the patched tree, so re-renders do not cut it off).
root.addEventListener('pointerdown', (e) => {
  if (app.reduce || !e.target.closest('button')) return;
  const r = document.createElement('span');
  r.className = 'ripple';
  r.setAttribute('aria-hidden', 'true');
  r.style.left = `${e.clientX}px`; r.style.top = `${e.clientY}px`;
  document.body.appendChild(r);
  setTimeout(() => r.remove(), 500);
});

/* ---------- keyboard ---------- */
document.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName);
  if (e.key === 'Escape') {
    if (app.pop) actions.closePop();
    else if (app.modal) actions.closeModal();
    else if (app.sel) actions.clearSel();
    render(); return;
  }
  if (typing) return;
  const k = e.key.toLowerCase();
  if (app.modal) return;
  if (app.screen === 'market' && app.layoutSel && ['arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
    const p = app.run.layout.stations[app.layoutSel];
    const d = { arrowup: [0, -1], arrowdown: [0, 1], arrowleft: [-1, 0], arrowright: [1, 0] }[k];
    if (moveStation(app.run, app.layoutSel, p[0] + d[0], p[1] + d[1])) sfx('click', app.sound);
    e.preventDefault(); render(); return;
  }
  if (k === 'm') { actions.toggleSound(); render(); return; }
  if (k === 'g') { actions.guide({ v: 'tteokbokki' }); render(); return; }
  if (app.screen !== 'play') return;
  if (k === ' ' && !e.target.closest('button,a')) { e.preventDefault(); actions.pause(); render(); }
  else if (k === 'q') { quickAssign(); render(); }
  else if (k === 'a') { quickAnswer(); render(); }
  else if (k === '1' || k === '2') { if (app.run.staff[Number(k) - 1]) { app.selStaff = Number(k) - 1; render(); } }
  else if (k === 'f') { const sp = [1, 2, 4, 8]; app.speed = sp[(sp.indexOf(app.speed) + 1) % sp.length]; render(); }
});

/* ---------- demo mode ---------- */
let demoSteps = [];
function startDemo() {
  app.stash = { campaign: app.campaign, policy: app.policy };
  app.campaign = makeDemoCampaign();
  app.policy = structuredClone(DEFAULT_POLICY);
  app.demo = { i: -1, at: 0, caption: '' };
  demoSteps = [
    { cap: 'demo.step.market', min: 5200, enter: () => { startStage(3, { autopilot: true }); }, done: () => true },
    { cap: 'demo.step.day', min: 0, enter: () => { openShop(app.run); app.speed = 8; go('play'); }, done: () => app.run.phase === 'sunset' },
    { cap: 'demo.step.sunset', min: 5600, enter: () => {}, done: () => true },
    { cap: 'demo.step.night', min: 0, enter: () => { proceed(app.run); app.speed = 3; if (app.run.phase === 'report') goReport(); }, done: () => app.run.phase === 'report' },
    { cap: 'demo.step.report', min: 7500, enter: () => { if (app.screen !== 'report') goReport(); setTimeout(() => scrollCardTo('.lesson'), 60); }, done: () => true },
    { cap: 'demo.step.compare', min: 7000, enter: () => { app.shadow = shadowCompare(app.run, app.policy); dirty = true; setTimeout(() => scrollCardTo('table.cmp'), 80); }, done: () => true },
    { cap: 'demo.step.plan', min: 7000, enter: () => go('plan'), done: () => true },
    { cap: 'demo.step.plan', min: 0, enter: () => stopDemo(), done: () => true },
  ];
  advanceDemo();
}
function advanceDemo() {
  const d = app.demo;
  d.i++;
  const s = demoSteps[d.i];
  if (!s) return stopDemo();
  d.caption = T(s.cap); d.at = performance.now();
  s.enter();
  dirty = true;
}
function demoFrame(now) {
  const d = app.demo;
  if (!d) return;
  const s = demoSteps[d.i];
  if (s && now - d.at >= s.min && s.done()) advanceDemo();
  if (app.demo) app.demo.caption = T(demoSteps[app.demo.i]?.cap || 'demo.badge');
}
function stopDemo() {
  if (!app.demo) return;
  app.demo = null; demoSteps = [];
  if (app.stash) { app.campaign = app.stash.campaign; app.policy = app.stash.policy; app.stash = null; }
  app.run = null; app.shadow = null; app.speed = 1; app.paused = false;
  go('title');
}

/* ---------- main loop ---------- */
setInterval(() => {
  const now = performance.now();
  const dt = Math.min(now - last, 250);
  last = now;
  const before = app.toasts.length;
  app.toasts = app.toasts.filter((x) => x.until > now);
  if (app.toasts.length !== before) dirty = true;
  if (app.coins.length && app.coins[0].until <= now) { app.coins = app.coins.filter((x) => x.until > now); dirty = true; }
  if (app.hit && now > hitUntil) { app.hit = false; dirty = true; }
  if (app.flash && now > flashUntil) { app.flash = false; dirty = true; }
  const run = app.run;
  if (run && app.screen === 'play' && (run.phase === 'day' || run.phase === 'night') && !app.paused && !app.modal) {
    acc += dt;
    const per = MS_PER_TICK / app.speed;
    let n = 0;
    while (acc >= per && n < 40 && (run.phase === 'day' || run.phase === 'night')) { acc -= per; step(run); n++; }
    if (n) { dirty = true; processFeed(); }
    if (run.phase === 'report') goReport();
    else if (run.phase === 'sunset') { sfx('sunset', app.sound); focusNext = true; }
  } else acc = 0;
  demoFrame(now);
  if (dirty) render();
}, 40);

if (params.get('demo') === '1') startDemo();
fit();
render();
window.__app = app; // handy for debugging in the console

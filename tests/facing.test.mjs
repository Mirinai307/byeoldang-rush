// Quarter-view facing (.kiro/specs/cozy-ui/polish-3-facing.md, updated for the real iso character strips in iso-sprites.md).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { renderApp } from '../src/ui/views.mjs';
import { faceToward, staffFace, staffAnim, guestFace, charSprite, ghostImg } from '../src/ui/scene.mjs';
import { newCampaign, openShop } from '../src/game/engine.mjs';
import { beginStage, step } from '../src/game/runner.mjs';
import { DEFAULT_POLICY } from '../src/game/policy/schema.mjs';
import { LAYOUTS, GHOSTS } from '../src/game/data.mjs';

const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const clone = (o) => JSON.parse(JSON.stringify(o));
const mkApp = (over = {}) => ({ screen: 'play', lang: 'en', sound: false, reduce: false, campaign: newCampaign(), policy: clone(DEFAULT_POLICY), run: null, speed: 1, paused: false, modal: null, selStaff: 0, layoutSel: null, toasts: [], shadow: null, policyText: null, policyErrors: [], demo: null, tipsOff: false, confirmReset: false, sel: null, pop: null, coins: [], ...over });

function dayRun(count = 3) {
  const run = beginStage(newCampaign(), 1, null); openShop(run);
  run.sched = Array.from({ length: count }, (_, i) => ({ at: 1, channel: 'walk', menuId: 'original', qty: 1, tourist: false, i }));
  for (let i = 0; i < 2; i++) step(run);
  return run;
}

test('faceToward: the four quadrant deltas give the four iso directions', () => {
  const o = { x: 5, y: 5 };
  assert.equal(faceToward(o, { x: 6, y: 5 }), 'se', '+x goes down-right');
  assert.equal(faceToward(o, { x: 5, y: 6 }), 'sw', '+y goes down-left');
  assert.equal(faceToward(o, { x: 4, y: 5 }), 'nw', '-x goes up-left');
  assert.equal(faceToward(o, { x: 5, y: 4 }), 'ne', '-y goes up-right');
  assert.equal(faceToward(o, o, 'nw'), 'nw', 'no movement keeps the fallback');
});

test('queued guests render a back view (ne or nw strip), toward the station that makes their order', () => {
  const run = dayRun(3);
  const html = renderApp(mkApp({ run }));
  const faces = [...html.matchAll(/<span class="body" data-face="(\w\w)"/g)].map((m) => m[1]);
  assert.ok(faces.length >= 3, 'every guest has a facing');
  for (const f of faces) assert.match(f, /^n[ew]$/);
  const o = run.orders[0];
  assert.match(guestFace(run, o, { x: 4, y: 6 }), /^n[ew]$/);
  assert.match(html, /class="guest [^"]*"[^>]*>[\s\S]*?<span class="chr[^"]*" data-anim="idle" style="--n:4;background-image:url\(\.\/assets\/iso\/chars\/[\w-]+\/idle_n[ew]\.png\)"/);
});

test('guests whose order is over walk out facing the door (left side of the floor)', () => {
  const run = dayRun(1);
  assert.equal(guestFace(run, run.orders[0], { x: 8, y: 6 }, true), 'nw');
});

test('cooks: idle = facing the guests; walking = movement direction; cooking at a station = back view toward it', () => {
  const run = dayRun(1);
  const s = run.staff[0], o = run.orders[0];
  s.cur = null;
  assert.equal(staffFace(s, run), 'sw', 'idle cooks look toward the guest side');
  assert.equal(staffAnim(s), 'idle');
  s.x = 5; s.y = 5;
  s.cur = { kind: 'step', orderId: o.id, phase: 'walk', path: [[4, 5], [3, 5]], work: 3, started: false };
  assert.equal(staffFace(s, run), 'nw', 'next tile is up-left');
  assert.equal(staffAnim(s), 'walk');
  s.cur.path = [[5, 6]];
  assert.equal(staffFace(s, run), 'sw', 'next tile is down-left');
  o.step = 0;
  const L = run.layout, st = o.menuId && L.stations.fridge ? 'fridge' : 'heat';
  s.x = L.stations[st][0]; s.y = L.stations[st][1] + 1;
  s.cur = { kind: 'step', orderId: o.id, phase: 'work', path: [], work: 3, started: true };
  assert.match(staffFace(s, run), /^n[ew]$/, 'cooks show their back to the viewer while working');
  assert.equal(staffAnim(s), 'interact-right', 'working at a station plays the interact strip');
  s.cur = { kind: 'answer', callId: 1, phase: 'work', path: [], work: 2 };
  assert.match(staffFace(s, run), /^n[ew]$/, 'answering the phone: back view toward the phone');
  s.cur = { kind: 'delay', phase: 'work', path: [], work: 2 };
  assert.equal(staffFace(s, run), 'sw');
});

test('rendered cooks carry data-face and the matching real strip; name tags and bubbles are outside the wrapper; nothing is mirrored', () => {
  const run = dayRun(2);
  const s = run.staff[0];
  s.cur = { kind: 'step', orderId: run.orders[0].id, phase: 'work', path: [], work: 3, started: true };
  const html = renderApp(mkApp({ run }));
  assert.match(html, /<span class="cook" data-face="n[ew]"><span class="chr cookchr" data-anim="interact-right" style="--n:4;background-image:url\(\.\/assets\/iso\/chars\/male-d\/interact-right_n[ew]\.png\)"/);
  const cook = html.match(/<span class="cook" data-face="\w\w">[\s\S]*?<\/span>/)[0];
  assert.ok(!cook.includes('class="tag"') && !cook.includes('class="say"') && !cook.includes('class="gt"') && !cook.includes('class="obub"'), 'labels stay out of the wrapper');
  assert.ok(!/scaleX\(-1\)/.test(css), 'no sprite is mirrored any more (each direction has its own render)');
  assert.match(css, /\.chr \{[^}]*steps\(var\(--n\)\)/, 'strips are played with steps()');
  assert.match(css, /@keyframes strip \{ to \{ background-position: calc\(var\(--n\) \* var\(--fw\) \* -1 \* var\(--u\)\) 0; \} \}/);
});

test('character strips: every direction has its own strip file, frames match the anim, feet anchor is (71, 108)', () => {
  const a = charSprite('male-d', 'idle', 'se'), b = charSprite('male-d', 'idle', 'ne');
  assert.notEqual(a, b);
  assert.match(a, /chars\/male-d\/idle_se\.png/);
  assert.match(charSprite('female-c', 'walk', 'sw'), /--n:8;background-image:url\(\.\/assets\/iso\/chars\/female-c\/walk_sw\.png\)/);
  assert.match(charSprite('worker', 'emote-yes', 'nw'), /--n:4;background-image:url\(\.\/assets\/iso\/chars\/worker\/emote-yes_nw\.png\)/);
  assert.match(css, /\.staff \.cook \{[^}]*left: calc\(50% - 71 \* var\(--u\)\); top: calc\(75% - 108 \* var\(--u\)\); width: calc\(142 \* var\(--u\)\); height: calc\(135 \* var\(--u\)\)/);
  assert.match(css, /\.guest \.av, \.leaver \.av \{[^}]*width: calc\(142 \* var\(--u\)\); height: calc\(108 \* var\(--u\)\)/);
  assert.match(css, /\.chr\.gst \{ --fw: 98; height: calc\(120 \* var\(--u\)\)/);
});

test('ghosts use the ghost strips with a real direction; the legs fade out and they float; reduced motion keeps the facing', () => {
  const run = dayRun(1);
  const night = beginStage(newCampaign(), 1, null); openShop(night);
  night.shift = 'night'; night.phase = 'night'; night.t = 5;
  night.orders = [{ id: 7, channel: 'ghost', ghost: Object.keys(GHOSTS)[0], menuId: 'original', qty: 1, state: 'queued', step: 0, patienceLeft: 40, staff: 0 }];
  const html = renderApp(mkApp({ run: night }));
  assert.match(html, /class="ghostimg cute" data-face="n[ew]"[^>]*><span class="chr gst" data-anim="idle" style="--n:4;background-image:url\(\.\/assets\/iso\/ghosts\/[\w-]+\/idle_n[ew]\.png\)"/);
  assert.match(ghostImg(3, false, 'se'), /idle_se\.png/);
  assert.match(css, /\.gh \.ghostimg \.chr \{[^}]*mask-image: linear-gradient\(to bottom, #000 82%, transparent 100%\)/);
  assert.match(css, /\.gh \.ghostimg \{[^}]*animation: ghbob 3.6s/);
  assert.match(css, /@keyframes ghbob \{ 50% \{ translate: 0 -6px; \} \}/);
  const reduced = renderApp(mkApp({ run, reduce: true }));
  assert.match(reduced, /<span class="cook" data-face="\w\w">/);
  assert.ok(!/\.reduce[^{]*\[data-face/.test(css) && !/prefers-reduced-motion[^}]*data-face/.test(css));
});

test('layout A stations exist for the facing target lookup', () => {
  assert.ok(LAYOUTS.A.stations.pack && LAYOUTS.A.stations.heat);
});

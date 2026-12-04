import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { renderApp, geo, bubbleDrops } from '../src/ui/views.mjs';
import { isoPercent } from '../src/ui/scene.mjs';
import { newCampaign, openShop } from '../src/game/engine.mjs';
import { beginStage, step } from '../src/game/runner.mjs';
import { DEFAULT_POLICY } from '../src/game/policy/schema.mjs';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const clone = (o) => JSON.parse(JSON.stringify(o));
const mkApp = (over = {}) => ({
  screen: 'play', lang: 'en', sound: false, reduce: false,
  campaign: newCampaign(), policy: clone(DEFAULT_POLICY), run: null,
  speed: 1, paused: false, modal: null, selStaff: 0, layoutSel: null,
  toasts: [], shadow: null, policyText: null, policyErrors: [],
  demo: null, tipsOff: false, confirmReset: false, sel: null, pop: null, coins: [],
  ...over,
});

const css = read('src/styles.css');
const cssNoComments = css.replace(/\/\*[\s\S]*?\*\//g, '');
const mainSrc = read('src/main.mjs');
const viewsSrc = read('src/ui/views.mjs');

test('qa1: FRONT guest slots are well-spaced (>= 55px) and all bubbles fit in normal and demo mode', () => {
  const m = viewsSrc.match(/const FRONT = (\[[\s\S]*?\]);/);
  assert.ok(m, 'FRONT constant exists in views.mjs');
  const front = JSON.parse(m[1]);
  assert.equal(front.length, 8);

  for (const demo of [null, { caption: 'Demo' }]) {
    const g = geo({ orient: 'land', demo });
    const pts = front.map(([x, y]) => {
      const [px, py] = isoPercent(x, y);
      return [g.fx + (px * g.fw) / 100, g.fy + (py * g.fh) / 100];
    });
    for (let i = 0; i < pts.length; i++) {
      for (let j = i + 1; j < pts.length; j++) {
        const d = Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1]);
        assert.ok(d >= 55, `slot ${i} and ${j} too close (${d.toFixed(1)}px) in ${demo ? 'demo' : 'normal'} mode`);
      }
    }
    const drops = bubbleDrops(g, front);
    if (!demo) {
      assert.ok(drops.every((d) => d !== null), 'all 8 bubbles must fit in normal mode');
    } else {
      assert.ok(drops.filter((d) => d !== null).length >= 6, 'at least 6 bubbles fit in demo mode');
    }
  }

  const run = beginStage(newCampaign(), 1, null);
  openShop(run);
  run.sched = Array.from({ length: 8 }, (_, i) => ({ at: 1, channel: 'walk', menuId: 'original', qty: 1, tourist: false, i }));
  for (let i = 0; i < 2; i++) step(run);
  const htmlNorm = renderApp(mkApp({ run, orient: 'land' }));
  assert.equal((htmlNorm.match(/class="guest /g) || []).length, 8, 'all 8 walk guests render on stage in normal mode');
  const htmlDemo = renderApp(mkApp({ run, orient: 'land', demo: { caption: 'Demo' } }));
  assert.ok((htmlDemo.match(/class="guest /g) || []).length >= 6, 'guests fit and render cleanly in demo mode');
});

test('qa1: demo.step.night sets app.speed <= 4 so ghosts remain visible', () => {
  const m = mainSrc.match(/cap:\s*'demo\.step\.night'[^}]*app\.speed\s*=\s*(\d+)/);
  assert.ok(m, 'demo.step.night sets app.speed');
  const speed = Number(m[1]);
  assert.ok(speed >= 1 && speed <= 4, `expected night speed <= 4, got ${speed}`);
});

test('qa1: ghost entrance animation .gh uses ghin with duration <= 0.5s', () => {
  const rules = [...cssNoComments.matchAll(/\n\.gh\s*\{([^}]*)\}/g)];
  assert.ok(rules.length > 0, '.gh rule exists');
  const anim = rules.map((r) => r[1].match(/animation:\s*ghin\s+([\d.]+)(m?s)/)).find(Boolean);
  assert.ok(anim, '.gh uses ghin animation');
  const sec = anim[2] === 'ms' ? Number(anim[1]) / 1000 : Number(anim[1]);
  assert.ok(sec <= 0.5, `expected ghin duration <= 0.5s, got ${sec}s`);
});

test('qa1: landscape toasts sit at top: 10px and portrait toasts sit at top: 84px', () => {
  const land = cssNoComments.match(/\n\.toasts\s*\{([^}]*)\}/);
  assert.ok(land, '.toasts rule exists');
  assert.match(land[1], /top:\s*10px\b/);

  const port = cssNoComments.match(/\n\.port \.toasts,\s*\.port \.toasts\.inline\s*\{([^}]*)\}/);
  assert.ok(port, '.port .toasts rule exists');
  assert.match(port[1], /top:\s*84px\b/);
});

test('qa1: cardbody scrolls inside card with bottom padding, cardfoot is fixed, and page stays overflow: hidden', () => {
  const body = cssNoComments.match(/html,\s*body\s*\{([^}]*)\}/);
  assert.ok(body, 'html, body rule exists');
  assert.match(body[1], /overflow:\s*hidden\b/);

  const cardbody = cssNoComments.match(/\n\.cardbody\s*\{([^}]*)\}/);
  assert.ok(cardbody, '.cardbody rule exists');
  assert.match(cardbody[1], /overflow-y:\s*auto\b/);
  assert.match(cardbody[1], /padding:\s*14px 16px 24px\b/);

  const cardfoot = cssNoComments.match(/\n\.cardfoot\s*\{([^}]*)\}/);
  assert.ok(cardfoot, '.cardfoot rule exists');
  assert.match(cardfoot[1], /flex:\s*0 0 auto\b/);
});

test('qa1: coinPop clears within 800ms and portrait .coinpop uses compact styling', () => {
  const m = mainSrc.match(/function coinPop\([^)]*\)\s*\{[\s\S]*?performance\.now\(\)\s*\+\s*(\d+)/);
  assert.ok(m, 'coinPop sets expiration with performance.now() + ms');
  const ms = Number(m[1]);
  assert.ok(ms <= 800, `expected coinPop duration <= 800ms, got ${ms}ms`);

  const portCoin = cssNoComments.match(/\n\.port \.coinpop\s*\{([^}]*)\}/);
  assert.ok(portCoin, '.port .coinpop rule exists');
  assert.match(portCoin[1], /font-size:\s*11px\b/);
});

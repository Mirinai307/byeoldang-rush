import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  shortestPath, approach, routeLength, layoutValid, canPlace, moveStation, suggestLayout, cloneLayout,
  adjacentTiles, stationDistance,
} from '../src/game/grid.mjs';
import { LAYOUTS, MENU, STAGES, INGREDIENTS } from '../src/game/data.mjs';
import { makeRng } from '../src/game/rng.mjs';

const real = JSON.parse(readFileSync(new URL('../data/lunch-rush.json', import.meta.url), 'utf8'));

test('real menu names and prices match data/lunch-rush.json', () => {
  for (const m of real.menu) {
    assert.equal(MENU[m.id].name, m.name);
    assert.equal(MENU[m.id].priceKrw, m.priceKrw);
  }
  assert.equal(Object.keys(MENU).length, 3);
});

test('rng is deterministic per seed', () => {
  const a = makeRng(7), b = makeRng(7), c = makeRng(8);
  const sa = [a.next(), a.next(), a.next()], sb = [b.next(), b.next(), b.next()];
  assert.deepEqual(sa, sb);
  assert.notDeepEqual(sa, [c.next(), c.next(), c.next()]);
});

test('BFS shortest path: length is Manhattan distance on an open row and avoids blocks', () => {
  const open = { blocks: [], stations: { fridge: [0, 0], heat: [10, 6], fryer: [10, 5], pack: [0, 6], phone: [5, 0] }, start: [[2, 3]] };
  assert.equal(shortestPath(open, [2, 3], [6, 3]).length, 4);
  const wall = { blocks: [[3, 0], [3, 1], [3, 2], [3, 3], [3, 4], [3, 5]], stations: open.stations, start: [[2, 3]] };
  // wall x=3, y=0..5 leaves y=6 open: detour down to row 6 and back
  const p = shortestPath(wall, [2, 3], [4, 3]);
  assert.ok(p.length > 2, 'detour is longer than the straight line');
  assert.deepEqual(p.at(-1), [4, 3]);
  for (const [x, y] of p) assert.ok(!wall.blocks.some(([bx, by]) => bx === x && by === y));
});

test('approach returns path to a tile adjacent to the station; zero length when already adjacent', () => {
  const l = LAYOUTS.A;
  const [hx, hy] = l.stations.heat;
  const a = approach(l, l.start[0], 'heat');
  assert.equal(a.path.length, a.length);
  const [tx, ty] = a.target;
  assert.equal(Math.abs(tx - hx) + Math.abs(ty - hy), 1);
  const stay = approach(l, a.target, 'heat');
  assert.equal(stay.length, 0);
  assert.deepEqual(stay.path, []);
});

test('unreachable target returns null', () => {
  const l = { blocks: [[1, 0], [0, 1], [1, 1]], stations: { fridge: [5, 5], heat: [6, 5], fryer: [7, 5], pack: [8, 5], phone: [9, 5] }, start: [[0, 0]] };
  assert.equal(shortestPath(l, [0, 0], [2, 2]), null);
  assert.equal(approach(l, [0, 0], 'heat'), null);
});

test('both preset layouts are valid; every station has an open neighbour', () => {
  for (const l of Object.values(LAYOUTS)) {
    assert.ok(layoutValid(l));
    for (const id of Object.keys(l.stations)) assert.ok(adjacentTiles(l, id).length > 0);
  }
});

test('layout editing rejects overlaps and blocked tiles, accepts free tiles', () => {
  const l = cloneLayout(LAYOUTS.B);
  assert.equal(canPlace(l, 'heat', ...l.stations.fryer), false);
  assert.equal(canPlace(l, 'heat', 3, 3), false); // block
  assert.equal(canPlace(l, 'heat', 5, 4), false); // staff start
  assert.equal(moveStation(l, 'heat', 2, 2), true);
  assert.deepEqual(l.stations.heat, [2, 2]);
});

test('stage 4 default layout has long routes; suggestion shortens them', () => {
  const seq = ['fridge', 'heat', 'fryer', 'pack'];
  const before = routeLength(LAYOUTS.B, seq);
  const better = suggestLayout(LAYOUTS.B, [{ seq, weight: 1 }]);
  assert.ok(layoutValid(better));
  assert.ok(routeLength(better, seq) < before / 2, `${routeLength(better, seq)} vs ${before}`);
  assert.equal(stationDistance(LAYOUTS.B, 'heat', 'heat'), 0);
});

test('stage data: unlockable chain, menu items exist, ingredients known', () => {
  assert.deepEqual(STAGES.map((s) => s.id), [1, 2, 3, 4, 5]);
  for (const s of STAGES) for (const m of s.menu) {
    assert.ok(MENU[m]);
    for (const st of MENU[m].steps) for (const ing of Object.keys(st.use)) assert.ok(INGREDIENTS[ing]);
  }
});

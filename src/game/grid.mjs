// Tile grid, BFS pathfinding, route metrics and layout validation. Pure.
export const GRID_W = 11;
export const GRID_H = 7;
export const MOVABLE = ['fridge', 'heat', 'fryer', 'pack', 'phone'];

const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];

export const cloneLayout = (l) => JSON.parse(JSON.stringify(l));
const k = (x, y) => y * GRID_W + x;
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < GRID_W && y < GRID_H;

export function blockedKeys(layout, ignoreStation = null) {
  const s = new Set();
  for (const [x, y] of layout.blocks) s.add(k(x, y));
  for (const [id, p] of Object.entries(layout.stations)) if (id !== ignoreStation) s.add(k(p[0], p[1]));
  return s;
}

/** Walkable neighbour tiles of a station. */
export function adjacentTiles(layout, stationId) {
  const [sx, sy] = layout.stations[stationId];
  const blocked = blockedKeys(layout);
  const out = [];
  for (const [dx, dy] of DIRS) {
    const x = sx + dx, y = sy + dy;
    if (inBounds(x, y) && !blocked.has(k(x, y))) out.push([x, y]);
  }
  return out;
}

/** BFS from (x,y). Returns {dist: Map, prev: Map} over walkable tiles. */
export function bfs(layout, from) {
  const blocked = blockedKeys(layout);
  const dist = new Map([[k(from[0], from[1]), 0]]);
  const prev = new Map();
  const q = [from];
  for (let i = 0; i < q.length; i++) {
    const [cx, cy] = q[i];
    const d = dist.get(k(cx, cy));
    for (const [dx, dy] of DIRS) {
      const nx = cx + dx, ny = cy + dy;
      if (!inBounds(nx, ny)) continue;
      const nk = k(nx, ny);
      if (blocked.has(nk) || dist.has(nk)) continue;
      dist.set(nk, d + 1);
      prev.set(nk, [cx, cy]);
      q.push([nx, ny]);
    }
  }
  return { dist, prev };
}

/** Shortest path of tiles (excluding start) between two walkable tiles, or null. */
export function shortestPath(layout, from, to) {
  const { dist, prev } = bfs(layout, from);
  if (!dist.has(k(to[0], to[1]))) return null;
  const path = [];
  let cur = to;
  while (cur[0] !== from[0] || cur[1] !== from[1]) {
    path.push(cur);
    cur = prev.get(k(cur[0], cur[1]));
  }
  return path.reverse();
}

/** Shortest approach to any tile adjacent to the station. Ties: lowest tile key. */
export function approach(layout, from, stationId) {
  const adj = adjacentTiles(layout, stationId);
  const { dist, prev } = bfs(layout, from);
  let best = null;
  for (const t of adj) {
    const d = dist.get(k(t[0], t[1]));
    if (d === undefined) continue;
    if (!best || d < best.d || (d === best.d && k(t[0], t[1]) < k(best.t[0], best.t[1]))) best = { d, t };
  }
  if (!best) return null;
  const path = [];
  let cur = best.t;
  while (cur[0] !== from[0] || cur[1] !== from[1]) {
    path.push(cur);
    cur = prev.get(k(cur[0], cur[1]));
  }
  return { path: path.reverse(), target: best.t, length: best.d };
}

/** Walking distance between two stations (min over adjacent tiles). */
export function stationDistance(layout, a, b) {
  if (a === b) return 0;
  const adjB = adjacentTiles(layout, b);
  let best = Infinity;
  for (const s of adjacentTiles(layout, a)) {
    const { dist } = bfs(layout, s);
    for (const t of adjB) {
      const d = dist.get(k(t[0], t[1]));
      if (d !== undefined && d < best) best = d;
    }
  }
  return best;
}

/** Total route length of a station sequence, e.g. ['fridge','heat','fryer','pack']. */
export function routeLength(layout, seq) {
  let total = 0;
  for (let i = 0; i + 1 < seq.length; i++) {
    const d = stationDistance(layout, seq[i], seq[i + 1]);
    if (!Number.isFinite(d)) return Infinity;
    total += d;
  }
  return total;
}

/** Every station is reachable from every staff start tile. */
export function layoutValid(layout) {
  const seen = new Set();
  for (const [id, p] of Object.entries(layout.stations)) {
    const key = k(p[0], p[1]);
    if (!inBounds(p[0], p[1]) || seen.has(key)) return false;
    seen.add(key);
  }
  for (const [x, y] of layout.blocks) { if (seen.has(k(x, y))) return false; }
  const blocked = blockedKeys(layout);
  for (const [x, y] of layout.start) if (!inBounds(x, y) || blocked.has(k(x, y))) return false;
  const { dist } = bfs(layout, layout.start[0]);
  for (const s of layout.start) if (!dist.has(k(s[0], s[1]))) return false;
  for (const id of Object.keys(layout.stations)) {
    if (!adjacentTiles(layout, id).some((t) => dist.has(k(t[0], t[1])))) return false;
  }
  return true;
}

export function canPlace(layout, stationId, x, y) {
  if (!MOVABLE.includes(stationId) || !inBounds(x, y)) return false;
  const next = cloneLayout(layout);
  next.stations[stationId] = [x, y];
  return layoutValid(next);
}

export function moveStation(layout, stationId, x, y) {
  if (!canPlace(layout, stationId, x, y)) return false;
  layout.stations[stationId] = [x, y];
  return true;
}

/** Weighted route cost of a layout over recipe sequences [{seq, weight}]. */
export function layoutCost(layout, routes) {
  let c = 0;
  for (const r of routes) c += routeLength(layout, r.seq) * r.weight;
  return c;
}

/** Deterministic coordinate-descent suggestion: lowers weighted route length. */
export function suggestLayout(layout, routes) {
  const best = cloneLayout(layout);
  let cost = layoutCost(best, routes);
  for (let pass = 0; pass < 4; pass++) {
    let improved = false;
    for (const id of MOVABLE) {
      const origin = best.stations[id];
      let bestPos = origin, bestCost = cost;
      for (let y = 0; y < GRID_H; y++) for (let x = 0; x < GRID_W; x++) {
        if (x === origin[0] && y === origin[1]) continue;
        const trial = cloneLayout(best);
        trial.stations[id] = [x, y];
        if (!layoutValid(trial)) continue;
        const c = layoutCost(trial, routes) + (id === 'phone' ? 0 : 0);
        if (c < bestCost) { bestCost = c; bestPos = [x, y]; }
      }
      if (bestPos !== origin) { best.stations[id] = bestPos; cost = bestCost; improved = true; }
    }
    if (!improved) break;
  }
  return best;
}

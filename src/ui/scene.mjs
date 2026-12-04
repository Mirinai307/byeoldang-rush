// Isometric diorama pieces for the play screen, built from the real quarter-view renders in assets/iso (Kenney, CC0).
// Pure HTML strings, no DOM access.
// Geometry (render space, see .kiro/specs/cozy-ui/iso-sprites.md): camera azimuth 45 deg, elevation atan(0.5), so a floor tile is a diamond
// 181 x 81 px; one grid step is +-90.5 px in x and +-40.5 px in y. Furniture and food PNGs are crops of a 256 x 256 render; the footprint centre
// of every piece is the render point (128, 185), so its anchor inside the crop is (128 - x0, 185 - y0). Character frames are 142 x 135 with the feet
// at (71, 108); ghost frames are 98 x 120 with the feet at (49, 106). CSS scales everything with one factor (--u px per render px).
import { GRID_W, GRID_H } from '../game/grid.mjs';
import { MENU } from '../game/data.mjs';

export const ASSET = './assets/';
export const asset = (p) => ASSET + encodeURI(p);

export const TILE_W = 181;
export const TILE_H = 81;
export const HX = TILE_W / 2; // 90.5
export const HY = 40.5;
export const WALL_H = 150;
/** The floor box (render px): cell (cx, cy) has its centre at x = (cx - cy) * HX + OX, y = (cx + cy) * HY + OY. */
export const OX = 470;
export const OY = 230;
export const BOX_W = 1060;
export const BOX_H = 700;
/** The visible room is a small shop of RW x RH tiles. Engine cells (11 x 7) are drawn squeezed into it: render cell = (x * KX, y * KY). */
export const RW = 6;
export const RH = 5;
export const KX = 0.5;
export const KY = 2 / 3;
/** Engine cell -> render cell of the room. */
export const rc = (x, y) => [Math.round(x * KX * 100) / 100, Math.round(y * KY * 100) / 100];

/** Diamond corner of cell (cx, cy) in render px of the floor box. */
export function corner(cx, cy, which) {
  const x = (cx - cy) * HX + OX, y = (cx + cy) * HY + OY;
  return { top: [x, y - HY], right: [x + HX, y], bottom: [x, y + HY], left: [x - HX, y], center: [x, y] }[which];
}
/** Cell centre (where a piece's footprint centre or a character's feet stand) as a percentage of the floor box. */
export function isoPercent(cx, cy) {
  const [x, y] = corner(cx, cy, 'center');
  return [(100 * x) / BOX_W, (100 * y) / BOX_H];
}

/** The cell of the entrance mat (the doorway hangs in the left wall right next to it). */
export const MAT_CELL = [0, 4];
/** Row of the customer counter (render cells; guests stand in front of it on the front strip, the kitchen is behind it). */
export const COUNTER_ROW = 3.2;

const at = (x, y) => `style="left:${((100 * x) / BOX_W).toFixed(2)}%;top:${((100 * y) / BOX_H).toFixed(2)}%"`;

/* ------------ sprite table: bbox256 of each crop (from assets/iso/manifest.json) ------------ */
const BB = {
  'furniture/floorFull': [37, 139, 219, 226],
  'furniture/wall': [80, 16, 176, 207],
  'furniture/wallWindow': [80, 16, 176, 207],
  'furniture/wallDoorway': [80, 16, 176, 207],
  'furniture/kitchenBar': [99, 124, 157, 197],
  'furniture/kitchenBarEnd': { se: [119, 131, 142, 187], sw: [119, 133, 142, 190], ne: [114, 131, 137, 187], nw: [114, 133, 137, 190] },
  'furniture/kitchenFridge': { se: [95, 65, 158, 198], sw: [98, 65, 161, 198], ne: [95, 66, 158, 200], nw: [98, 66, 161, 200] },
  'furniture/kitchenStove': { se: [88, 116, 168, 202], sw: [88, 116, 168, 202], ne: [88, 119, 168, 203], nw: [88, 119, 168, 203] },
  'furniture/kitchenStoveElectric': { se: [88, 116, 168, 202], sw: [88, 116, 168, 202], ne: [88, 119, 168, 203], nw: [88, 119, 168, 203] },
  'furniture/radio': [110, 152, 146, 193],
  'furniture/computerScreen': { se: [106, 142, 148, 191], sw: [108, 142, 150, 191], ne: [106, 144, 148, 191], nw: [108, 144, 149, 190] },
  'furniture/lampWall': { se: [111, 167, 138, 188], sw: [118, 167, 145, 188], ne: [111, 170, 139, 192], nw: [118, 170, 145, 192] },
  'furniture/pottedPlant': { se: [115, 106, 141, 190], sw: [115, 107, 141, 190], ne: [115, 107, 141, 190], nw: [115, 106, 141, 190] },
  'furniture/rugDoormat': [100, 171, 156, 198],
  'furniture/cardboardBoxClosed': { se: [108, 148, 148, 194], sw: [108, 148, 148, 194], ne: [108, 149, 148, 194], nw: [108, 149, 148, 194] },
  'food/pumpkin': [53, 76, 203, 198],
  'food/pot-stew': [4, 0, 252, 211],
  'food/fries': { se: [79, 27, 176, 185], sw: [76, 29, 180, 184], ne: [76, 31, 180, 185], nw: [80, 33, 177, 184] },
  'food/bag': [46, 0, 210, 201],
  'food/skewer': { se: [48, 114, 211, 196], sw: [48, 108, 208, 191], ne: [48, 113, 208, 196], nw: [45, 108, 208, 190] },
};
const bbox = (kind, name, dir) => {
  const e = BB[`${kind}/${name}`];
  return Array.isArray(e) ? e : e[dir];
};
const r1 = (n) => Math.round(n * 100) / 100;

/** One furniture / food sprite on the floor, anchored with its footprint centre on cell (cx, cy). `lift` raises it (render px), `scale` shrinks it. */
export function spr({ kind = 'furniture', name, dir = 'se', cx, cy, cls = '', lift = 0, scale = 1 }) {
  const [x0, y0, x1, y1] = bbox(kind, name, dir);
  const w = r1((x1 - x0) * scale), h = r1((y1 - y0) * scale);
  const src = asset(`iso/${kind}/${name}_${dir}.png`);
  return `<img class="spr ${cls}" src="${src}" alt="" width="${Math.round(w)}" height="${Math.round(h)}" draggable="false" style="--cx:${cx};--cy:${cy};--w:${w};--h:${h};--ax:${r1((128 - x0) * scale)};--ay:${r1((185 - y0) * scale)}${lift ? `;--lift:${lift}` : ''}">`;
}

/* ------------ stations: a base piece with the dish on top (the box around it is the tap target, built by the view) ------------ */
/** top: dish sprite on the base. tw = its width as % of the base width, by = % of its own height that is below its footprint centre,
 *  ty = % of the base height where the base's top face centre is. */
const STATION = {
  fridge: { base: 'kitchenFridge' },
  heat: { base: 'kitchenStove', top: { kind: 'food', name: 'pot-stew', tw: 62, by: 88, ty: 21 }, steam: true },
  fryer: { base: 'kitchenStoveElectric', top: { kind: 'food', name: 'fries', tw: 30, by: 100, ty: 21 }, steam: true },
  pack: { base: 'kitchenBar', top: { kind: 'food', name: 'bag', tw: 55, by: 92, ty: 18 } },
  phone: { base: 'kitchenBar', top: { kind: 'furniture', name: 'radio', tw: 62, by: 80, ty: 18 } },
  tablet: { base: 'kitchenBar', top: { kind: 'furniture', name: 'computerScreen', tw: 72, by: 82, ty: 18 } },
};
const artBox = (kind, name, dir) => {
  const [x0, y0, x1, y1] = bbox(kind, name, dir);
  return `--w:${x1 - x0};--h:${y1 - y0};--ax:${128 - x0};--ay:${185 - y0}`;
};
/** The picture of a station: base + dish + steam puffs (the puffs only move while the station is busy). */
export function stationSprite(id, { ringing = false, dir = 'sw', label = '' } = {}) {
  const s = STATION[id];
  if (!s) return '';
  const top = s.top
    ? `<img class="top" src="${asset(`iso/${s.top.kind}/${s.top.name}_${s.top.kind === 'food' ? 'se' : dir}.png`)}" alt="" draggable="false" style="--tw:${s.top.tw}%;--by:${s.top.by}%;--ty:${s.top.ty}%">`
    : '';
  const steam = s.steam ? '<span class="steam" aria-hidden="true"><i></i><i></i><i></i></span>' : '';
  return `<span class="art st-${id}${ringing ? ' ringing' : ''}" style="${artBox('furniture', s.base, dir)}"><img class="base" src="${asset(`iso/furniture/${s.base}_${dir}.png`)}" alt="" draggable="false">${top}${steam}${label}</span>`;
}
/** Blocked cells: the point-of-sale screen at the back corner, supply boxes elsewhere. */
export function blockSprite(tablet) {
  if (tablet) return stationSprite('tablet', { dir: 'se' });
  return `<span class="art" style="${artBox('furniture', 'cardboardBoxClosed', 'sw')}"><img class="base" src="${asset('iso/furniture/cardboardBoxClosed_sw.png')}" alt="" draggable="false"></span>`;
}

/* ------------ food icons for order bubbles ------------ */
export const MENU_FOOD = { original: 'pot-stew', 'fishcake-tteokbokki': 'skewer', gimmari: 'fries' };
export const foodIcon = (menuId) => `<img src="${asset(`iso/food/${MENU_FOOD[menuId] || 'pot-stew'}_se.png`)}" alt="" draggable="false">`;

/* ------------ characters ------------ */
const CHAR_FRAMES = { idle: 4, walk: 8, 'interact-right': 4, 'emote-yes': 4 };
export const COOK_IDS = ['male-d', 'female-c'];
const GUEST_IDS = ['male-a', 'female-a', 'male-b', 'female-b', 'male-e', 'female-d', 'male-c', 'female-e', 'male-f', 'female-f'];
const GHOST_IDS = ['female-b', 'male-c', 'male-e', 'female-e'];
/** Which character a guest is (stable per order). Delivery riders wear the hard hat. */
export const guestChar = (o) => (o.channel === 'delivery' ? 'worker' : GUEST_IDS[(o.id + (o.tourist ? 3 : 0)) % GUEST_IDS.length]);
/** A character strip (frames left to right, played with CSS steps()). Real direction strip for `face` (se | sw | ne | nw), never mirrored. */
export function charSprite(id, anim, face, cls = '') {
  const n = CHAR_FRAMES[anim] || 4;
  return `<span class="chr ${cls}" data-anim="${anim}" style="--n:${n};background-image:url(${asset(`iso/chars/${id}/${anim}_${face}.png`)})"></span>`;
}
/** Ghost portrait: a translucent render (CSS fades the legs and adds the glow); red glow when cursed, angry or about to time out. */
export function ghostImg(id, creepy, face = 'ne') {
  const kind = creepy ? 'creepy' : 'cute';
  const gid = GHOST_IDS[Math.abs(id) % GHOST_IDS.length];
  return `<span class="ghostimg ${kind}" data-face="${face}" aria-hidden="true"><span class="chr gst" data-anim="idle" style="--n:4;background-image:url(${asset(`iso/ghosts/${gid}/idle_${face}.png`)})"></span></span>`;
}
/** Image files worth loading before a stage starts (cooks, the guests of the stage and ghosts). */
export function preloadFiles(stage) {
  const files = [];
  const strips = (id, anims, faces) => { for (const a of anims) for (const f of faces) files.push(asset(`iso/chars/${id}/${a}_${f}.png`)); };
  strips(COOK_IDS[0], ['idle', 'walk', 'interact-right'], ['se', 'sw', 'ne', 'nw']);
  if (stage.hire) strips(COOK_IDS[1], ['idle', 'walk', 'interact-right'], ['se', 'sw', 'ne', 'nw']);
  for (const id of GUEST_IDS.slice(0, stage.day.channels.phone || stage.day.channels.delivery ? 10 : 6)) strips(id, ['idle'], ['ne', 'nw']);
  if (stage.day.channels.delivery) strips('worker', ['idle'], ['ne', 'nw']);
  for (const id of GHOST_IDS) for (const f of ['ne', 'nw']) files.push(asset(`iso/ghosts/${id}/idle_${f}.png`));
  return files;
}

/** Objects that hang on the walls or stand on the counter, as points in the floor box (render px).
 *  Left wall: doorway by the front corner, notice board. Right wall: menu chalkboard, window, poster. The cat sits on the right end of the counter. */
/** Wall mounted objects as points in the floor box (render px). Right wall pieces stand at row -0.5, left wall pieces at column -0.5. */
const wallR = (cx, lift) => [(cx + 0.5) * HX + OX, (cx - 0.5) * HY + OY - lift];
const wallL = (cy, lift) => [(-0.5 - cy) * HX + OX, (cy - 0.5) * HY + OY - lift];
export const SPOTS = {
  tip: [(4.5 - COUNTER_ROW) * HX + OX, (4.5 + COUNTER_ROW) * HY + OY],
  notice: wallL(0.9, 70),
  poster: wallR(4.5, 85),
  door: wallL(MAT_CELL[1], 62),
};
/** Right-wall chalkboard: an upright, front-facing sign (240 x 80 render px) on the back wall, left of the stations. */
export const WALL = { chalk: wallR(1.2, 120) };
/** A spot as a percentage of the floor box. */
export const spotPercent = (name) => [(100 * SPOTS[name][0]) / BOX_W, (100 * SPOTS[name][1]) / BOX_H];
export const atSpot = (name) => at(...SPOTS[name]);
/** Inline left/top (percent of the floor box) for any point in render px. */
export const atXY = (x, y) => at(x, y);

/* ------------ quarter-view facing ------------
 * Four iso directions: se (facing the viewer, down-right), sw (down-left), ne (back view, up-right), nw (back view, up-left).
 * Cell (x, y) projects to screen (x - y, x + y), so a step in +x goes down-right and a step in +y goes down-left. */
const projX = (p) => p.x - p.y;
const projY = (p) => p.x + p.y;
/** Facing from cell `from` to cell `to` ({x, y} cells). `fallback` is returned when both are on the same screen spot. */
export function faceToward(from, to, fallback = 'se') {
  const sx = projX(to) - projX(from), sy = projY(to) - projY(from);
  if (sx === 0 && sy === 0) return fallback;
  return `${sy < 0 ? 'n' : 's'}${sx < 0 ? 'w' : 'e'}`;
}

const cellOf = (p) => { const [x, y] = rc(p[0], p[1]); return { x, y }; };
const stepStation = (o) => (o ? MENU[o.menuId]?.steps[o.step]?.st : null) || 'pack';

/** Facing of a cook. Walking: toward the next tile. Working at a station (or the phone): back view toward the station.
 *  Idle, posting or serving: toward the guests (front, down-left). All compared in room (render) cells. */
export function staffFace(s, run) {
  const cur = s.cur;
  if (!cur || cur.kind === 'delay') return 'sw';
  const me = cellOf([s.x, s.y]);
  if (cur.phase === 'walk' && cur.path && cur.path.length) {
    const [nx, ny] = cur.path[0];
    return faceToward(me, cellOf([nx, ny]), 'sw');
  }
  const id = cur.kind === 'answer' ? 'phone' : stepStation(run.orders.find((x) => x.id === cur.orderId));
  const p = run.layout.stations[id];
  const f = p ? faceToward(me, cellOf(p), 'ne') : 'ne';
  return `n${f[1]}`;
}
/** Animation strip of a cook: walking, working at a station (interact), or standing still. */
export function staffAnim(s) {
  const cur = s.cur;
  if (!cur || cur.kind === 'delay') return 'idle';
  if (cur.phase === 'walk' && cur.path && cur.path.length) return 'walk';
  return 'interact-right';
}

/** Door side of the shop (the entrance mat cell). */
const DOOR = { x: MAT_CELL[0], y: MAT_CELL[1] };
/** Facing of a guest standing on `cell` ({x, y}). Waiting guests turn their back to us and look at the station that makes their order;
 *  guests whose order is over walk out and face the door. */
export function guestFace(run, o, cell, leaving = false) {
  if (leaving) return faceToward(cell, DOOR, 'nw');
  const p = run.layout.stations[stepStation(o)] || run.layout.stations.pack;
  const f = p ? faceToward(cell, cellOf(p), 'ne') : 'ne';
  return `n${f[1]}`;
}

/* ------------ the room ------------ */
/** Back walls, doorway, counter, mat and props. Everything is a sprite; CSS sorts them by depth (cx + cy). */
function roomHtml() {
  let h = '';
  // right back wall runs along +x at the row edge y = -0.5 and shows its inner face down-left (sw); left back wall runs along +y at x = -0.5 (se)
  for (let x = 0; x < RW; x++) h += spr({ name: 'wall', dir: 'sw', cx: x, cy: -0.5, cls: 'wallp' });
  for (let y = 0; y < RH; y++) h += spr({ name: y === MAT_CELL[1] ? 'wallDoorway' : 'wall', dir: 'se', cx: -0.5, cy: y, cls: 'wallp' });
  // customer counter: a row of bar segments with an end cap at BOTH ends, between the guests (front) and the kitchen (back)
  h += spr({ name: 'kitchenBarEnd', dir: 'sw', cx: -0.25, cy: COUNTER_ROW, cls: 'cbar' });
  for (let cx = 0; cx <= RW - 1 + 1e-6; cx += 0.5) h += spr({ name: 'kitchenBar', dir: 'sw', cx, cy: COUNTER_ROW, cls: 'cbar' });
  h += spr({ name: 'kitchenBarEnd', dir: 'sw', cx: RW - 1 + 0.25, cy: COUNTER_ROW, cls: 'cbar' });
  h += spr({ name: 'rugDoormat', dir: 'se', cx: MAT_CELL[0], cy: MAT_CELL[1], cls: 'mat' });
  h += spr({ name: 'pottedPlant', dir: 'sw', cx: RW - 0.55, cy: 3.7, cls: 'plant' });
  return h;
}
/** Halloween dressing: pumpkins by the door and glowing wall lamps (CSS fades them in from dusk, fully lit at night). */
function spookyHtml() {
  return `<div class="spooky" aria-hidden="true">
    ${spr({ kind: 'food', name: 'pumpkin', dir: 'se', cx: 0, cy: MAT_CELL[1] - 1, scale: 0.5, cls: 'pump' })}
    ${spr({ kind: 'food', name: 'pumpkin', dir: 'se', cx: 0.1, cy: 2.6, scale: 0.4, cls: 'pump' })}
    ${spr({ name: 'lampWall', dir: 'sw', cx: 3.2, cy: -0.35, lift: 100, cls: 'lamp' })}
    ${spr({ name: 'lampWall', dir: 'sw', cx: 5, cy: -0.35, lift: 100, cls: 'lamp' })}
    ${spr({ name: 'lampWall', dir: 'se', cx: -0.35, cy: 2.4, lift: 100, cls: 'lamp' })}
  </div>`;
}

/** Everything that sits behind and around the cells inside `.floor`. */
export function backdrop(run) {
  const night = run.shift === 'night';
  const phase = night ? 'night' : run.phase === 'sunset' ? 'dusk' : 'day';
  return `<div class="room" aria-hidden="true">${roomHtml()}${spookyHtml()}</div>
    <div class="lightfx ${phase}" aria-hidden="true"></div>`;
}

/** Place a cell as CSS variables on an element. */
export const cellVars = (x, y) => `--cx:${x};--cy:${y}`;

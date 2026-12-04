// Game data. REAL: the three menu names and printed prices (2026-11-29 printed menu, data/lunch-rush.json).
// Everything else is a DEMO ASSUMPTION (not measured, not from a real shop).
export const DAY_TICKS = 360;      // 12:00 -> 18:00
export const NIGHT_TICKS = 180;    // 18:00 -> 21:00
export const START_MIN = 12 * 60;
export const MS_PER_TICK = 200;    // 1x speed
export const RING_LIMIT = 12;      // demo assumption
export const PHONE_ANSWER_TICKS = 2;
export const PHONE_PROMISE = 30;
export const PICKUP_GRACE = 8;
export const RIDER_LEAD = 40;
export const COMMISSION = 0.15;    // demo assumption
export const WAGE_PER_DAY = 30000; // 2nd staff, demo assumption
export const GHOST_PRICE_MULT = 0.6;
export const EXPLAIN_BONUS = 12;

export const MENU = {
  original: {
    id: 'original', name: '별당 원조 떡볶이', priceKrw: 5000, real: true, emoji: '🍲', guide: 'tteokbokki',
    steps: [
      { st: 'fridge', work: 1, cook: 0, use: {} },
      { st: 'heat', work: 1, cook: 4, use: { riceCake: 2, sauce: 1 } },
      { st: 'pack', work: 2, cook: 0, use: { box: 1 } },
    ],
  },
  'fishcake-tteokbokki': {
    id: 'fishcake-tteokbokki', name: '별당 튀김오뎅 폭탄 떡볶이', priceKrw: 8500, real: true, emoji: '🍢', guide: 'eomuk',
    steps: [
      { st: 'fridge', work: 1, cook: 0, use: {} },
      { st: 'heat', work: 1, cook: 4, use: { riceCake: 2, sauce: 1 } },
      { st: 'fryer', work: 1, cook: 3, use: { fishcake: 2, oil: 1 } },
      { st: 'pack', work: 2, cook: 0, use: { box: 1 } },
    ],
  },
  gimmari: {
    id: 'gimmari', name: '바삭바삭한 김말이', priceKrw: 1000, real: true, emoji: '🍤', guide: 'gimmari',
    steps: [
      { st: 'fridge', work: 1, cook: 0, use: {} },
      { st: 'fryer', work: 1, cook: 3, use: { gimmariRoll: 3, oil: 1 } },
      { st: 'pack', work: 2, cook: 0, use: { box: 1 } },
    ],
  },
};

// DEMO ASSUMPTION prices/shelf life. shelf = days until discard.
export const INGREDIENTS = {
  riceCake: { emoji: '🍡', cost: 500, shelf: 2 },
  sauce: { emoji: '🌶️', cost: 300, shelf: 4 },
  fishcake: { emoji: '🍥', cost: 700, shelf: 2 },
  gimmariRoll: { emoji: '🥢', cost: 100, shelf: 3 },
  oil: { emoji: '🫗', cost: 150, shelf: 6 },
  box: { emoji: '📦', cost: 100, shelf: 99 },
};
export const ING_IDS = Object.keys(INGREDIENTS);

// DEMO ASSUMPTION capacities (slots) per station.
export const STATIONS = {
  fridge: { emoji: '🧊', slots: 9 },
  heat: { emoji: '🍲', slots: 2 },
  fryer: { emoji: '🍟', slots: 1 },
  pack: { emoji: '🛍️', slots: 1 },
  phone: { emoji: '☎️', slots: 1 },
};

export const GHOSTS = {
  wisp: { icon: '👻', patience: 70, qty: 1 },
  grumbler: { icon: '👺', patience: 42, qty: 2 },
  scholar: { icon: '🏮', patience: 56, qty: 1 },
};

export const LAYOUTS = {
  A: {
    blocks: [[0, 0], [4, 4], [5, 4], [6, 4]],
    stations: { fridge: [1, 3], heat: [3, 2], fryer: [5, 2], pack: [4, 0], phone: [7, 0] },
    start: [[5, 3], [6, 3]],
  },
  B: {
    blocks: [[0, 0], [3, 3], [4, 3], [5, 3], [6, 3], [7, 3]],
    stations: { fridge: [0, 6], heat: [1, 1], fryer: [10, 6], pack: [6, 0], phone: [10, 1] },
    start: [[5, 4], [6, 4]],
  },
};

const ALL = { original: 0.5, 'fishcake-tteokbokki': 0.3, gimmari: 0.2 };

export const STAGES = [
  {
    id: 1, capacity: 12, menu: ['original'], layout: 'A', market: false, hire: false, rearrange: false, sns: false, agents: false, cap: null,
    startStock: { riceCake: 40, sauce: 20, box: 24 }, minCash: 0,
    day: { count: 9, channels: { walk: 1 }, tourist: 0.15, group: 0, menuW: { original: 1 }, patience: 64 },
    goal: { served: 6, revenue: 25000, rating: 0 },
    night: { count: 5, curseLimit: 3, ghosts: { wisp: 1 }, menuW: { original: 1 } },
    guide: ['tteokbokki'],
  },
  {
    id: 2, capacity: 16, menu: ['original', 'gimmari'], layout: 'A', market: true, hire: false, rearrange: false, sns: true, agents: false, cap: null,
    startStock: {}, minCash: 40000,
    day: { count: 13, channels: { walk: 0.7, phone: 0.3 }, tourist: 0.25, group: 0, menuW: { original: 0.6, gimmari: 0.4 }, patience: 58 },
    goal: { served: 9, revenue: 35000, rating: 3 },
    night: { count: 6, curseLimit: 3, ghosts: { wisp: 0.7, grumbler: 0.3 }, menuW: { original: 0.6, gimmari: 0.4 } },
    guide: ['gimmari'],
  },
  {
    id: 3, capacity: 13, menu: ['original', 'gimmari', 'fishcake-tteokbokki'], layout: 'A', market: true, hire: false, rearrange: false, sns: true, agents: true, cap: 190,
    startStock: {}, minCash: 60000,
    day: { count: 10, channels: { walk: 0.5, phone: 0.25, delivery: 0.25 }, tourist: 0.35, group: 0.25, menuW: ALL, patience: 62 },
    goal: { served: 6, revenue: 40000, rating: 2.8 },
    night: { count: 8, curseLimit: 3, ghosts: { wisp: 0.6, grumbler: 0.4 }, menuW: ALL },
    guide: ['eomuk'],
  },
  {
    id: 4, capacity: 34, menu: ['original', 'gimmari', 'fishcake-tteokbokki'], layout: 'B', market: true, hire: true, rearrange: true, sns: true, agents: true, cap: 300,
    startStock: {}, minCash: 80000,
    day: { count: 24, channels: { walk: 0.45, phone: 0.25, delivery: 0.3 }, tourist: 0.35, group: 0.3, menuW: ALL, patience: 54 },
    goal: { served: 17, revenue: 90000, rating: 3.2 },
    night: { count: 10, curseLimit: 3, ghosts: { wisp: 0.5, grumbler: 0.3, scholar: 0.2 }, menuW: ALL },
    guide: [],
  },
  {
    id: 5, capacity: 44, menu: ['original', 'gimmari', 'fishcake-tteokbokki'], layout: 'B', market: true, hire: true, rearrange: true, sns: true, agents: true, cap: 420,
    startStock: {}, minCash: 100000,
    day: { count: 32, channels: { walk: 0.35, phone: 0.35, delivery: 0.3 }, tourist: 0.4, group: 0.35, menuW: ALL, patience: 52 },
    goal: { served: 22, revenue: 120000, rating: 3.3 },
    night: { count: 16, curseLimit: 4, ghosts: { wisp: 0.4, grumbler: 0.35, scholar: 0.25 }, menuW: ALL },
    guide: [],
  },
];

export const stageById = (id) => STAGES.find((s) => s.id === id);

// Bunsik Guide (English card content lives in i18n: guide.<id>.*)
export const GUIDE_IDS = ['tteokbokki', 'eomuk', 'gimmari'];
export const GUIDE_SPICE = { tteokbokki: 3, eomuk: 0, gimmari: 0 };

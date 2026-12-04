// Seeded RNG (mulberry32). Deterministic, no Math.random.
export function makeRng(seed) {
  let a = seed >>> 0;
  const rng = {
    next() {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    int(n) { return Math.floor(rng.next() * n); },
    chance(p) { return rng.next() < p; },
    weighted(weights) {
      const keys = Object.keys(weights);
      const total = keys.reduce((s, k) => s + weights[k], 0);
      let r = rng.next() * total;
      for (const k of keys) { r -= weights[k]; if (r < 0) return k; }
      return keys[keys.length - 1];
    },
  };
  return rng;
}

export function hashSeed(...parts) {
  let h = 2166136261;
  for (const p of parts) {
    const s = String(p);
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    h ^= 124; h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

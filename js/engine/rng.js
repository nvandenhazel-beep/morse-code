/**
 * Deterministische seeded PRNG (Mulberry32 + FNV-1a string hash).
 * Compatibel met de Casual Games-suite (Logical LAN-PLAN).
 */

export function hashSeed(seed) {
  if (typeof seed === 'number' && Number.isFinite(seed)) {
    return (seed >>> 0) || 0x9e3779b9;
  }
  const str = String(seed ?? 'morse-code-default');
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) || 0x9e3779b9;
}

export function createRng(seed = 1) {
  let state = hashSeed(seed);

  function next() {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  function int(min, max) {
    const lo = Math.ceil(min);
    const hi = Math.floor(max);
    if (hi < lo) return lo;
    return lo + Math.floor(next() * (hi - lo + 1));
  }

  function pick(list) {
    if (!Array.isArray(list) || list.length === 0) {
      throw new Error('Cannot pick from an empty array');
    }
    return list[Math.floor(next() * list.length)];
  }

  function shuffle(list) {
    const copy = [...list];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(next() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function fork(label) {
    return createRng(`${seed}:${label}:${Math.floor(next() * 0xffffffff)}`);
  }

  return {
    seed,
    next,
    int,
    pick,
    shuffle,
    fork,
  };
}

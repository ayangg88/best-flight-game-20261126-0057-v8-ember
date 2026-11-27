// Seeded random numbers (mulberry32) so the archipelago, the weather and every
// screenshot scene are identical every run for the same seed.

/** A small deterministic PRNG: returns a function yielding [0, 1). */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Deterministic 1-D value noise in [-1, 1] from an integer coordinate and a seed. */
export function hashNoise(seed, x) {
  const s = Math.sin(seed * 12.9898 + x * 78.233) * 43758.5453;
  return (s - Math.floor(s)) * 2 - 1;
}

/** Smooth interpolation between two values. */
export function smoothstep(a, b, t) {
  const x = Math.max(0, Math.min(1, (t - a) / (b - a)));
  return x * x * (3 - 2 * x);
}

/** The game's own chance, so a saved game carries on the same way (mulberry32 and a stateless hash). */
/** mulberry32, state carried by the caller so it can live in saved state */
export function nextRng(state: number): [number, number] {
  const s = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return [((t ^ (t >>> 14)) >>> 0) / 4294967296, s];
}

export function rand(holder: { rng: number }): number {
  const [v, s] = nextRng(holder.rng);
  holder.rng = s;
  return v;
}

/** stateless hash of a seed and a salt, 0..1 */
export function hash01(seed: number, salt: number): number {
  return nextRng((Math.imul(seed | 0, 0x9e3779b1) ^ Math.imul(salt + 1, 0x85ebca6b)) | 0)[0];
}

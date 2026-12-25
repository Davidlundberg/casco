// Seeded random numbers and tileable noise fields.
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const NS = 512;
/** tileable fbm in 0..1 on an NS x NS grid */
export function fbmField(seed: number, baseFreq: number, octaves: number, gain = 0.55): Float32Array {
  const out = new Float32Array(NS * NS);
  const r = rng(seed);
  let amp = 1, total = 0;
  for (let o = 0; o < octaves; o++) {
    const f = baseFreq << o;
    if (f > NS) break;
    const g = new Float32Array(f * f);
    for (let i = 0; i < g.length; i++) g[i] = r();
    for (let y = 0; y < NS; y++) {
      const fy = (y / NS) * f, y0 = fy | 0, y1 = (y0 + 1) % f;
      let ty = fy - y0; ty = ty * ty * (3 - 2 * ty);
      for (let x = 0; x < NS; x++) {
        const fx = (x / NS) * f, x0 = fx | 0, x1 = (x0 + 1) % f;
        let tx = fx - x0; tx = tx * tx * (3 - 2 * tx);
        const a = g[y0 * f + x0] + (g[y0 * f + x1] - g[y0 * f + x0]) * tx;
        const b = g[y1 * f + x0] + (g[y1 * f + x1] - g[y1 * f + x0]) * tx;
        out[y * NS + x] += (a + (b - a) * ty) * amp;
      }
    }
    total += amp;
    amp *= gain;
  }
  // stretch contrast around the mean
  for (let i = 0; i < out.length; i++) out[i] = Math.min(1, Math.max(0, (out[i] / total - 0.5) * 1.5 + 0.5));
  return out;
}
/** sample a field with wrapping uv */
export function at(f: Float32Array, u: number, v: number): number {
  return f[((Math.floor(v * NS) & 511) << 9) | (Math.floor(u * NS) & 511)];
}
export const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

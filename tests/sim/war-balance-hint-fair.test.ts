import { expect } from 'vitest';
import { balance } from './balance';

balance('hint', 'fair', (w, r) => {
  expect(w).toBeGreaterThanOrEqual(0.6);
  expect(w).toBeLessThanOrEqual(0.75);
  const roads = [r.ends.arms!, r.ends.purse!, r.ends.union!].filter((n) => n > 0).sort((a, b) => b - a);
  expect(roads[1]! / (r.wins * r.n)).toBeGreaterThanOrEqual(0.15);
});

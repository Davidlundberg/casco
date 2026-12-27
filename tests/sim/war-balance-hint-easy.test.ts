import { expect } from 'vitest';
import { balance } from './balance';

balance('hint', 'easy', (w, r) => {
  expect(w).toBeGreaterThanOrEqual(0.9);
  const roads = [r.ends.arms!, r.ends.purse!, r.ends.union!].filter((n) => n > 0).sort((a, b) => b - a);
  expect(roads[1]! / (r.wins * r.n)).toBeGreaterThanOrEqual(0.15);
});

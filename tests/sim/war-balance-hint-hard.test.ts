import { expect } from 'vitest';
import { balance } from './balance';

balance('hint', 'hard', (w) => {
  expect(w).toBeGreaterThanOrEqual(0.35);
  expect(w).toBeLessThanOrEqual(0.55);
});

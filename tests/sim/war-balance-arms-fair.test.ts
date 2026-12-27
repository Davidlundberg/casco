import { expect } from 'vitest';
import { balance } from './balance';

balance('arms', 'fair', (w, r) => {
  expect(w).toBeGreaterThanOrEqual(0.4);
  expect(w).toBeLessThanOrEqual(0.7);
  expect(r.winTurn.arms!).toBeGreaterThanOrEqual(34);
});

import { expect } from 'vitest';
import { balance } from './balance';

balance('arms', 'hard', (w) => {
  expect(w).toBeGreaterThanOrEqual(0.1);
  expect(w).toBeLessThanOrEqual(0.66);
});

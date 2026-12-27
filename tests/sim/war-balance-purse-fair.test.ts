import { expect } from 'vitest';
import { balance } from './balance';

balance('purse', 'fair', (w) => {
  expect(w).toBeGreaterThanOrEqual(0.4);
  expect(w).toBeLessThanOrEqual(0.7);
});

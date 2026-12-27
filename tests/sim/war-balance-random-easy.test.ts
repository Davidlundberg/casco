import { expect } from 'vitest';
import { balance } from './balance';

balance('random', 'easy', (w) => {
  expect(w).toBeLessThanOrEqual(0.25);
});

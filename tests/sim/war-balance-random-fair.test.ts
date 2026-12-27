import { expect } from 'vitest';
import { balance } from './balance';

balance('random', 'fair', (w) => {
  expect(w).toBeLessThan(0.1);
});

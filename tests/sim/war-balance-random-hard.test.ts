import { expect } from 'vitest';
import { balance } from './balance';

balance('random', 'hard', (w) => {
  expect(w).toBeLessThan(0.67);
});

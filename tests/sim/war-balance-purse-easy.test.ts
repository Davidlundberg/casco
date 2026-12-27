import { expect } from 'vitest';
import { balance } from './balance';

balance('purse', 'easy', (w) => {
  expect(w).toBeGreaterThanOrEqual(0.6);
});

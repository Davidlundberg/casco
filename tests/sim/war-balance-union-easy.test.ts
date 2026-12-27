import { expect } from 'vitest';
import { balance } from './balance';

balance('union', 'easy', (w) => {
  expect(w).toBeGreaterThanOrEqual(0.6);
});

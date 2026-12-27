import { expect } from 'vitest';
import { balance } from './balance';

balance('arms', 'easy', (w) => {
  expect(w).toBeGreaterThanOrEqual(0.6);
});

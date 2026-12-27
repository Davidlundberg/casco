import { expect } from 'vitest';
import { balance } from './balance';

balance('arms', 'fair', (w, r) => {
  expect(w).toBeGreaterThanOrEqual(0.4);
  // a held siege now wins by itself, so the war road is the surest one on fair
  expect(w).toBeLessThanOrEqual(0.9);
  expect(r.winTurn.arms!).toBeGreaterThanOrEqual(24);
});

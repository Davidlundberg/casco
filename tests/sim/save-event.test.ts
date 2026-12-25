import { expect, it } from 'vitest';
import { load, newTown, save } from '../../src/sim';

it('rejects a save that names an event the game does not know', () => {
  const s = newTown(1);
  s.pendingEvent = 'nope';
  expect(load(save(s))).toBeNull();
  s.pendingEvent = 'quake';
  expect(load(save(s))?.pendingEvent).toBe('quake');
});

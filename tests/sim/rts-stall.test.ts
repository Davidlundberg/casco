import { describe, expect, it } from 'vitest';
import { loseIt, watch } from './rts-stall';

declare const process: { env: Record<string, string | undefined> };

// whole games: the normal run has one in rts-chapters; SLOW=1 plays these before a release
describe.skipIf(!process.env.SLOW)('no chapter step waits for something that never comes', () => {
  it.each([1, 2, 3, 4, 5])('seed %i reaches the end without a step standing still for six minutes', (seed) => {
    const { g, stalls } = watch(seed);
    expect(stalls).toEqual([]);
    expect(g.phase).toBe('won');
  }, 600_000);
});

describe('no defeat leaves the campaign unable to be finished', () => {
  // the short one: lose everything for the first forty minutes
  it.skipIf(!!process.env.SLOW)('an opening with every battle lost goes on', () => {
    const { g, stalls } = watch(1, loseIt, 40 * 60, 600);
    expect(stalls.filter((s) => !s.includes(': play at'))).toEqual([]);
    expect(g.x.war.flags.defeats ?? 0).toBeGreaterThan(0);
  }, 600_000);

  it.skipIf(!process.env.SLOW).each([1, 2, 3, 4, 5])('seed %i: a player who loses every battle still reaches the end', (seed) => {
    // beaten men walk a long way back, so a step is given ten minutes here
    const { g, stalls } = watch(seed, loseIt, 5 * 3600, 600);
    expect(stalls).toEqual([]);
    expect(g.phase).toBe('won');
    expect(g.x.war.flags.defeats ?? 0).toBeGreaterThan(10);
  }, 600_000);
});

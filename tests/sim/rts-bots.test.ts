import { describe, expect, it } from 'vitest';
import { goalBot, play } from './rts-bot';

declare const process: { env: Record<string, string | undefined> };

// whole games: the normal run has one in rts-chapters
describe.skipIf(!process.env.SLOW)('a player who does what the goal says', () => {
  it('gets from 1765 into the war and wins', () => {
    for (const seed of [1, 2, 3]) {
      const r = play(seed, goalBot, 14400);
      const done = Object.keys(r.g.chapters.done);
      console.log(`seed ${seed}: ${r.g.phase} at ${r.minutes.toFixed(1)} min, war at ${r.advancedAt?.toFixed(1)}, done ${done.length}/14, open ${Object.keys(r.g.chapters.open).join()}, raids ${r.g.x.raidLog.filter((q) => q.won).length}/${r.g.x.raidLog.length}`);
      expect(r.g.phase, `seed ${seed}`).toBe('won');
    }
  }, 180_000);
});

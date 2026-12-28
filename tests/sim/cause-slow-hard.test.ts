/** Long balance runs, 300 games a player: SLOW=1 npx vitest run tests/sim/cause-slow */
import { describe, expect, it } from 'vitest';
import type { BotName } from './cause-bots';
import { SLOW, run, tally } from './cause-measure';

describe.skipIf(!SLOW)('Hard', () => {
  const bands: [BotName, number, number][] = [['careful', 35, 55], ['troops', 25, 40], ['talker', 0, 50], ['builder', 0, 50], ['idle', 0, 0]];
  for (const [name, least, most] of bands) {
    it(`${name} wins ${least} to ${most} in 100`, () => {
      const t = tally(run(name, 'hard', 300));
      console.log(name, 'hard', JSON.stringify(t));
      expect(t.wins * 100).toBeGreaterThanOrEqual(least);
      expect(t.wins * 100).toBeLessThanOrEqual(most);
    }, 120000);
  }
});

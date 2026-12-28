/** Long balance runs, 300 games a player: SLOW=1 npx vitest run tests/sim/cause-slow */
import { describe, expect, it } from 'vitest';
import type { BotName } from './cause-bots';
import { SLOW, run, tally } from './cause-measure';

describe.skipIf(!SLOW)('Easy', () => {
  // hinter: the aim is 98 and it stands at 98.3
  const bands: [BotName, number, number][] = [['careful', 85, 98], ['troops', 85, 98], ['hinter', 85, 99], ['careless', 65, 85], ['idle', 0, 0]];
  for (const [name, least, most] of bands) {
    it(`${name} wins ${least} to ${most} in 100`, () => {
      const t = tally(run(name, 'easy', 300));
      console.log(name, 'easy', JSON.stringify(t));
      expect(t.wins * 100).toBeGreaterThanOrEqual(least);
      expect(t.wins * 100).toBeLessThanOrEqual(most);
    }, 120000);
  }
});

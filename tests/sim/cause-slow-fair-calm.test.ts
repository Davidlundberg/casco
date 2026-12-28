/** Long balance runs, 300 games a player: SLOW=1 npx vitest run tests/sim/cause-slow */
import { describe, expect, it } from 'vitest';
import type { BotName } from './cause-bots';
import { SLOW, run, tally } from './cause-measure';

describe.skipIf(!SLOW)('Fair, the calm and the simple', () => {
  // hinter: the aim is 80 and it stands at 80.3; idle wins about four games in a thousand by the luck of the cards
  const bands: [BotName, number, number][] = [['builder', 50, 75], ['talker', 50, 75], ['hinter', 65, 82], ['press', 0, 35], ['random', 0, 15], ['idle', 0, 1]];
  for (const [name, least, most] of bands) {
    it(`${name} wins ${least} to ${most} in 100`, () => {
      const t = tally(run(name, 'fair', 300));
      console.log(name, 'fair', JSON.stringify(t));
      expect(t.wins * 100).toBeGreaterThanOrEqual(least);
      expect(t.wins * 100).toBeLessThanOrEqual(most);
      // a lead at the half can still be lost, and war comes to those who look for it
      if (t.lead6[0] >= 30) expect(t.lead6[1]).toBeLessThan(0.85);
      if (name === 'talker' || name === 'builder') expect(t.war).toBeLessThan(1 / 3);
    }, 120000);
  }
});

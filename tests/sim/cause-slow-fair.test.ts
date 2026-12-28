/** Long balance runs, 300 games a player: SLOW=1 npx vitest run tests/sim/cause-slow */
import { describe, expect, it } from 'vitest';
import type { BotName } from './cause-bots';
import { SLOW, run, tally } from './cause-measure';

describe.skipIf(!SLOW)('Fair, those who fight', () => {
  const bands: [BotName, number, number][] = [['careful', 60, 75], ['troops', 55, 70], ['careless', 30, 50], ['secret', 50, 75], ['mixer', 50, 75]];
  for (const [name, least, most] of bands) {
    it(`${name} wins ${least} to ${most} in 100`, () => {
      const t = tally(run(name, 'fair', 300));
      console.log(name, 'fair', JSON.stringify(t));
      expect(t.wins * 100).toBeGreaterThanOrEqual(least);
      expect(t.wins * 100).toBeLessThanOrEqual(most);
      // a lead at the half can still be lost, and war comes to those who look for it
      if (t.lead6[0] >= 30) expect(t.lead6[1]).toBeLessThan(0.85);
      expect(t.war).toBeGreaterThan(0.6);
      // the Crown comes back once Boston is free, and takes something
      expect(t.after[1]).toBeGreaterThanOrEqual(0.9);
      expect(t.after[2]).toBeGreaterThanOrEqual(0.5);
      expect(t.quiet).toBeLessThan(0.05);
      if (name === 'careless') expect(t.poorer).toBeLessThanOrEqual(0.1);
    }, 120000);
  }
});

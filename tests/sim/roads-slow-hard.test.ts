/** Three hundred games on Hard. Runs with SLOW=1. */
import { describe, expect, it } from 'vitest';
import { HOLDERS, run, SLOW, split } from './roads-measure';

describe.runIf(SLOW)('Three hundred games on Hard', () => {
  it('army', () => { expect(run('army', 'hard', 300).wins).toBeGreaterThanOrEqual(0.15); }, 900_000);
  it('nothing settled at the start decides the game', () => {
    for (const bot of HOLDERS) expect(split(bot, 'hard', 300)).toBeLessThanOrEqual(0.25);
  }, 900_000);
});

/** Three hundred games on Fair. Runs with SLOW=1. */
import { describe, expect, it } from 'vitest';
import { HOLDERS, run, SLOW, split } from './roads-measure';

describe.runIf(SLOW)('Three hundred games on Fair', () => {
  it('army', () => { expect(run('army', 'fair', 300).wins).toBeGreaterThanOrEqual(0.7); }, 900_000);
  it('nothing settled at the start decides the game', () => {
    for (const bot of HOLDERS) expect(split(bot, 'fair', 300)).toBeLessThanOrEqual(0.25);
  }, 900_000);
});

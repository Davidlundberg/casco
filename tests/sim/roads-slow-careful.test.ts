/** The careful player, at length. Runs with SLOW=1. */
import { describe, expect, it } from 'vitest';
import { run, SLOW } from './roads-measure';

describe.runIf(SLOW)('The careful player, at length', () => {
  /* it tries every pair of orders against the forecast and wins every game on Fair, so only floors are held */
  it('sensible', () => {
    expect(run('sensible', 'fair', 300).wins).toBeGreaterThanOrEqual(0.65);
  }, 900_000);
  it('sensible on hard', () => { expect(run('sensible', 'hard', 300).wins).toBeGreaterThanOrEqual(0.45); }, 900_000);
});

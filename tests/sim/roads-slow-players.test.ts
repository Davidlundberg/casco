/** The other test players, at length. Runs with SLOW=1. */
import { describe, expect, it } from 'vitest';
import { LEVELS, run, SLOW } from './roads-measure';

describe.runIf(SLOW)('The other test players, at length', () => {
  it('stand', () => {
    const { wins } = run('stand', 'fair', 1000);
    expect(wins).toBeGreaterThanOrEqual(0.4);
    expect(wins).toBeLessThanOrEqual(0.85);
  }, 900_000);
  it('follow', () => {
    const { wins, great } = run('follow', 'fair', 1000);
    expect(wins).toBeGreaterThanOrEqual(0.65);
    expect(great).toBeLessThanOrEqual(0.1);
  }, 900_000);
  it('deep', () => {
    expect(run('deep', 'fair', 1000).great).toBeGreaterThanOrEqual(0.25);
  }, 900_000);
  it('random', () => {
    expect(run('random', 'fair', 300).wins).toBeLessThanOrEqual(0.2);
  }, 900_000);
  /* the plain player who raises men and marches is the one the levels are set by: a first game on Fair must be winnable */
  it('troops', () => {
    const [easy, fair, hard] = LEVELS.map((level) => run('troops', level, 300).wins) as [number, number, number];
    expect(easy).toBeGreaterThanOrEqual(0.75);
    expect(fair).toBeGreaterThanOrEqual(0.5);
    expect(fair).toBeLessThanOrEqual(0.75);
    expect(hard).toBeGreaterThanOrEqual(0.2);
    expect(easy).toBeGreaterThan(fair);
    expect(fair).toBeGreaterThan(hard);
  }, 900_000);
});

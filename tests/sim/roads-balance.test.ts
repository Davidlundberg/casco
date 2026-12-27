/** How often each test player wins, quickly. The long runs are in roads-slow-*.test.ts: SLOW=1. */
import { describe, expect, it } from 'vitest';
import { HOLDERS, LEVELS, run, split } from './roads-measure';

describe('balance, forty games', () => {
  it('army', () => {
    const { wins, r } = run('army', 'fair', 40);
    expect(wins).toBeGreaterThanOrEqual(0.6);
    expect(r.thin).toBe(0);
  }, 200_000);
  it('stand', () => {
    const { wins } = run('stand', 'fair', 40);
    expect(wins).toBeGreaterThanOrEqual(0.3);
    expect(wins).toBeLessThanOrEqual(0.95);
  }, 200_000);
  it('follow', () => {
    const { wins, great } = run('follow', 'fair', 40);
    expect(wins).toBeGreaterThanOrEqual(0.55);
    expect(great).toBeLessThanOrEqual(0.2);
  }, 200_000);
  it('deep', () => {
    expect(run('deep', 'fair', 40).great).toBeGreaterThanOrEqual(0.15);
  }, 200_000);
  it('sensible', () => {
    expect(run('sensible', 'fair', 40).wins).toBeGreaterThanOrEqual(0.6);
  }, 200_000);
  it('random', () => {
    expect(run('random', 'fair', 40).wins).toBeLessThanOrEqual(0.3);
  }, 200_000);
  it('troops', () => {
    expect(run('troops', 'fair', 40).wins).toBeGreaterThanOrEqual(0.4);
  }, 200_000);
  it('nothing settled at the start decides the game', () => {
    for (const bot of HOLDERS) for (const level of LEVELS) expect(split(bot, level, 60)).toBeLessThanOrEqual(0.4);
  }, 200_000);
});

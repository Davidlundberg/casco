import { describe, expect, it } from 'vitest';
import { playBot, type Level } from './war-bot';

/** games of the bot that only holds the roads: the wars it fought, how many it won in time, and the longest war */
function sieges(level: Level, n: number) {
  let wars = 0, won = 0, longest = 0;
  for (let seed = 1; seed <= n; seed++) {
    let began: number | null = null;
    const { war, trace } = playBot(seed, 'siege', level, undefined, { step: (w) => { if (w.war && began === null) began = w.when.month; } });
    expect(trace.some((k) => k.startsWith('attack|'))).toBe(false);
    if (began === null) continue;
    const months = war.when.month - began + 1;
    longest = Math.max(longest, months);
    wars++;
    if (war.ending!.won && months <= 30) won++;
  }
  return { wars, won, longest };
}

describe('a siege that is only held', () => {
  for (const level of ['easy', 'fair'] as const) {
    it(`wins on ${level} within thirty months of war, in most games that come to war`, () => {
      const r = sieges(level, 60);
      console.log(`siege ${level}: ${r.won} of ${r.wars} wars won in 30 months, longest ${r.longest}`);
      expect(r.wars).toBeGreaterThanOrEqual(20);
      expect(r.won / r.wars).toBeGreaterThanOrEqual(0.6);
      expect(r.longest).toBeLessThanOrEqual(36);
    }, 60_000);
  }
});

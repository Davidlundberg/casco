import { describe, expect, it } from 'vitest';
import { BOTS, playBot, type BotName } from './war-bot';

declare const process: { env: Record<string, string | undefined> };
const N = process.env.SLOW ? 1000 : 120;

function stats(bot: BotName, level: 'easy' | 'fair' | 'hard', n: number) {
  const ends = { free: 0, dear: 0, siege: 0, broken: 0 };
  for (let s = 1; s <= n; s++) ends[playBot(s, bot, level).war.ending!.id]++;
  return { ends, good: (ends.free + ends.dear) / n };
}

describe('balance', () => {
  const fair = Object.fromEntries(BOTS.map((b) => [b, stats(b, 'fair', N)])) as Record<BotName, ReturnType<typeof stats>>;
  console.log(BOTS.map((b) => `${b.padEnd(10)} good ${(fair[b].good * 100).toFixed(0)}% ${JSON.stringify(fair[b].ends)}`).join('\n'));

  it('no single way of playing wins more than two in three, but the hints', () => {
    for (const b of ['rusher', 'builder', 'persuader', 'stormer', 'starver'] as BotName[]) expect(fair[b].good, b).toBeLessThanOrEqual(0.67);
  });
  it('following the hints usually ends well, not always', () => {
    expect(fair.hint.good).toBeGreaterThanOrEqual(0.55);
    expect(fair.hint.good).toBeLessThanOrEqual(0.75);
  });
  it('tapping at random sometimes does', () => {
    expect(fair.random.good).toBeGreaterThanOrEqual(0.1);
    expect(fair.random.good).toBeLessThanOrEqual(0.3);
  });
  it('doing nothing loses', () => expect(fair.idle.good).toBe(0));
  it('all four endings happen', () => {
    for (const id of ['free', 'dear', 'siege', 'broken'] as const) expect(BOTS.reduce((n, b) => n + fair[b].ends[id], 0), id).toBeGreaterThan(0);
  });
});

describe.skipIf(!process.env.SLOW)('every level', () => {
  it('reports', () => {
    for (const l of ['easy', 'hard'] as const) for (const b of BOTS) console.log(l, b, stats(b, l, 500).good.toFixed(2));
  }, 300_000);
});

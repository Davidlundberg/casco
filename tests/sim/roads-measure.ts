/** What the balance tests share: win rates, and how far the start of a game settles it. */
import { sim } from '../../src/roads/sim';
import { hid } from '../../src/roads/sim/lib';
import type { Game } from '../../src/roads/types';
import { line, playGame, report, type BotName } from './roads-bot';

declare const process: { env: Record<string, string | undefined> };
/** the long runs. Each file named roads-slow-* runs beside the others. */
export const SLOW = process.env.SLOW === '1';
export type Level = Game['level'];
export const HOLDERS = ['army', 'stand', 'follow', 'deep'] as const;
export const LEVELS = ['easy', 'fair', 'hard'] as const;

const share = (a: number, n: number): number => a / n;
export const run = (bot: BotName, level: Level, n: number) => {
  const r = report(bot, level, n);
  console.log(line(bot, level, r));
  return { r, wins: share(r.won + r.great, n), great: share(r.great, n) };
};

/**
 * Whatever is settled before the first order: for each such value, a player's win rate with it and
 * without it must not be far apart. Values held by too few games to judge are left out.
 */
export function split(bot: BotName, level: Level, n: number): number {
  const games = Array.from({ length: n }, (_, i) => {
    const hidden = hid(sim.create(i + 1, level)) as unknown as Record<string, unknown>;
    const end = playGame(i + 1, bot, level).ending!.id;
    return { values: Object.entries(hidden).map(([k, v]) => `${k}=${JSON.stringify(v)}`), won: end === 'won' || end === 'great' };
  });
  const rate = (list: typeof games): number => list.filter((g) => g.won).length / list.length;
  let worst = 0;
  for (const value of new Set(games.flatMap((g) => g.values))) {
    const with_ = games.filter((g) => g.values.includes(value));
    const without = games.filter((g) => !g.values.includes(value));
    if (with_.length >= n / 10 && without.length >= n / 10) worst = Math.max(worst, Math.abs(rate(with_) - rate(without)));
  }
  return worst;
}

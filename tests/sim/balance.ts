/** Many games for one bot on one level: what every balance file asserts, and the win table it prints. */
import { expect, it } from 'vitest';
import { sim } from '../../src/war/sim';
import { TOWN_IDS } from '../../src/war/sim/data';
import type { War } from '../../src/war/types';
import type { BotName } from './war-bot';
import { feelLine, report, winLine, type Report } from './report';

declare const process: { env: Record<string, string | undefined> };
export const SLOW = process.env.SLOW === '1';
export const N = 300;

function threeOpen(w: War): boolean {
  let n = sim.abroad(w).filter((c) => !c.blocked).length;
  for (let i = 0; n < 3 && i < TOWN_IDS.length; i++) n += sim.choices(w, TOWN_IDS[i]!).filter((c) => !c.blocked).length;
  return n >= 3;
}

export function balance(bot: BotName, level: War['level'], holds: (wins: number, r: Report) => void): void {
  it.runIf(SLOW)(`${bot} on ${level}: ${N} games`, () => {
    const r = report(bot, level, N, threeOpen);
    console.log(winLine(r));
    if (level === 'fair') console.log(`FEEL ${feelLine(r)}`);
    expect(r.longest).toBeLessThanOrEqual(200);
    expect(r.open).toBeGreaterThanOrEqual(0.95);
    // peace does not drag, turns bring news, and a player has a good deal to do
    expect(r.moving).toBeGreaterThanOrEqual(0.6);
    expect(r.news).toBeGreaterThanOrEqual(0.7);
    if (bot !== 'random') expect(r.peaceOrders).toBeGreaterThanOrEqual(4);
    // money has a use, and the companies have work on every road
    if (bot === 'hint' || bot === 'purse' || bot === 'union') {
      if (level === 'fair') for (const c of r.coin.slice(1)) { expect(c).toBeGreaterThanOrEqual(15); expect(c).toBeLessThanOrEqual(60); }
      if (level === 'fair') expect(r.armyOrders).toBeGreaterThanOrEqual(25);
    }
    if (bot === 'purse' && level === 'fair') expect(r.orders).toBeGreaterThanOrEqual(5);
    if (bot === 'hint' && level === 'fair') { expect(r.fought).toBeGreaterThanOrEqual(0.25); expect(r.fought).toBeLessThanOrEqual(0.6); }
    holds(r.wins, r);
  }, 400_000);
}

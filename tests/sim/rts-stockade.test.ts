/**
 * The stockade must be worth building: the same raids, met by the same unhurried player, with it and without it.
 * `SLOW=1` meets many more of them.
 */
import { describe, expect, it } from 'vitest';
import { sim } from '../../src/rts/sim';
import { schedule } from '../../src/rts/sim/foes';
import { reshape } from '../../src/rts/sim/path';
import { ringPieces } from '../../src/rts/sim/ring';
import type { G } from '../../src/rts/sim/state';
import { answer, follow, goalBot, steward } from './rts-bot';

declare const process: { env: Record<string, string | undefined> };

const FULL = !!process.env.SLOW;

/** moments from a game, a few minutes apart, to set raids upon */
function moments(seed: number, every: number, until: number): string[] {
  const g = sim.create(seed) as G;
  const out: string[] = [];
  let next = every;
  while (g.phase === 'play' && g.time < until) {
    sim.step(g, 2);
    goalBot(g);
    if (g.time >= next && !g.x.fight) { out.push(sim.save(g)); next += every; }
  }
  return out;
}

function raid(save: string, roll: number, stockade: boolean): { lost: boolean; burned: number } {
  const g = sim.load(save) as G;
  g.rng = roll * 7907;
  g.ring = stockade ? { pieces: ringPieces().map((p) => ({ ...p, hp: p.maxHp })), built: 1, waiting: false, hp: 1, maxHp: 1 } : null;
  reshape(g);
  g.attack = null;
  g.x.fight = null;
  g.companies = g.companies.filter((c) => c.side === 'town');
  schedule(g, undefined, 1);
  const had = g.x.raidLog.length, burned = g.stats.burned;
  let r = roll * 48271 + 1;
  const chance = () => (r = (r * 48271) % 2147483647) / 2147483647;
  const from = g.time;
  for (let turn = 0; g.phase === 'play' && g.x.raidLog.length === had && g.time < from + 600; turn++) {
    sim.step(g, 10 + Math.floor(chance() * 11));
    if (!stockade) g.ring = null;
    if (g.event) answer(g);
    else if (turn % 4 === 3) steward(g);
    else if (chance() > 0.25) follow(g);
  }
  return { lost: g.phase === 'lost' || g.x.raidLog.slice(had).some((q) => !q.won), burned: g.stats.burned - burned };
}

describe('the stockade', () => {
  it('saves the town from raids it would otherwise lose', () => {
    const saves = (FULL ? [1, 2, 3, 4] : [1]).flatMap((s) => moments(s, 300, 6000));
    const tally = (stockade: boolean) => {
      let lost = 0, burned = 0, n = 0;
      saves.forEach((save, i) => {
        for (let k = 0; k < (FULL ? 4 : 1); k++) { const q = raid(save, i * 11 + k + 1, stockade); lost += Number(q.lost); burned += q.burned; n++; }
      });
      return { share: Math.round((100 * lost) / n), burned: (burned / n).toFixed(2), n };
    };
    const without = tally(false), with_ = tally(true);
    console.log(`raids lost without the stockade ${without.share}% (${without.burned} buildings burned each), with it ${with_.share}% (${with_.burned}), ${with_.n} raids each`);
    expect(without.share - with_.share).toBeGreaterThanOrEqual(8);
  }, 600_000);
});

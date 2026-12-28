/** The balance in short: enough games to see a level or a player go wrong. The long runs are in cause-slow-*.test.ts. */
import { describe, expect, it } from 'vitest';
import { sim } from '../../src/cause/sim';
import type { Game } from '../../src/cause/types';
import { BOTS, follow, type BotName } from './cause-bots';
import { honesty, play, run, tally, type Played } from './cause-measure';

const seen: Played[] = [];
const wins = (name: BotName, level: Game['level'], games: number): number => {
  const all = run(name, level, games);
  seen.push(...all);
  return tally(all).wins * 100;
};

describe('who wins on Fair', () => {
  // wide bands: so few games can be ten points out either way
  const bands: [BotName, number, number, number][] = [
    ['careful', 20, 40, 90], ['troops', 24, 35, 85], ['careless', 24, 20, 75], ['builder', 30, 35, 85], ['talker', 30, 35, 85], ['mixer', 20, 35, 90],
    ['hinter', 24, 55, 95], ['press', 30, 0, 35], ['random', 30, 0, 17], ['idle', 30, 0, 0],
  ];
  for (const [name, games, least, most] of bands) {
    it(`${name} wins ${least} to ${most} in 100`, () => {
      const won = wins(name, 'fair', games);
      expect(won).toBeGreaterThanOrEqual(least);
      expect(won).toBeLessThanOrEqual(most);
    });
  }
});

describe('the other levels', () => {
  it('Easy is easy for the one who raises men', () => { expect(wins('troops', 'easy', 20)).toBeGreaterThanOrEqual(65); });
  it('Hard is hard, and can be won', () => {
    const won = wins('troops', 'hard', 20);
    expect(won).toBeGreaterThanOrEqual(10);
    expect(won).toBeLessThanOrEqual(60);
  });
});

describe('war, the forecast and the hint', () => {
  it('comes to those who fight and not to those who talk', () => {
    expect(tally(run('troops', 'fair', 6)).war).toBeGreaterThan(0.6);
    for (const name of ['talker', 'builder'] as const) expect(tally(seen.filter((p) => p.name === name)).war, name).toBeLessThan(1 / 3);
  });

  it('tells the truth about a fight', () => {
    for (const [n, said, won] of honesty(seen)) if (n >= 60) expect(Math.abs(said - won), `${n} fights at ${said}`).toBeLessThan(0.2);
    const t = tally(seen);
    // what it will cost is told as a range, and the truth is hardly ever outside it
    for (const share of t.inside) expect(share).toBeGreaterThan(0.85);
    expect(t.quiet).toBeLessThan(0.05);
  });

  it('brings the Crown back once Boston is free', () => {
    const [games, landed, fell] = tally(seen.filter((p) => p.name !== 'random' && p.level === 'fair')).after;
    expect(games).toBeGreaterThan(20);
    expect(landed).toBeGreaterThan(0.9);
    expect(fell).toBeGreaterThan(0.5);
  });

  it('always hints at one thing that can be done, that is short and gives no store away', () => {
    let hints = 0, long = 0;
    const kinds = new Set<string>();
    const watch = (now: Game): void => {
      const g = sim.load(sim.save(now))!;
      for (let i = 0; i < 16; i++) {
        const h = g.goal.hint!;
        hints++;
        if (h.text.length > 80) long++;
        expect(h.text.length, h.text).toBeLessThanOrEqual(95);
        expect(h.text).not.toMatch(/[—–]|\s-\s/);
        // nothing left to do: it tells how the season stands
        if (!h.piece && !/^(Build|Enlarge)|[Ss]eat/.test(h.text)) return;
        const c = g.forces.find((f) => f.id === h.piece);
        if (c && h.places[0] !== c.at) expect(g.intents.some((x) => x.kind === 'march' && x.path.at(-1) === c.at), `${h.text} (from ${c.at})`).toBe(false);
        kinds.add(h.piece && h.piece in g.people ? g.orders.length && h.text.match(/speak|firm|envoy|route|calm|hide|warn|cannon/)?.[0] || 'person' : h.text.split(' ')[0]);
        expect(follow(g), h.text).toBe(true);
      }
      throw new Error('the hint never comes to an end');
    };
    for (const name of ['hinter', 'troops', 'talker'] as const) for (let seed = 1; seed <= 3; seed++) play(name, seed, 'fair', undefined, watch);
    expect(long / hints).toBeLessThan(0.05);
    expect(kinds.size).toBeGreaterThanOrEqual(8);
  });

  it('has a plain player for every name', () => { for (const [name, bot] of Object.entries(BOTS)) expect(bot.name).toBe(name); });
});

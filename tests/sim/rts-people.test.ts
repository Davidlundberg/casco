import { goalBot } from './rts-bot';
import { describe, expect, it } from 'vitest';
import { sim } from '../../src/rts/sim';
import type { G } from '../../src/rts/sim/state';

const run = (g: G, s: number) => { for (let t = 0; t < s; t++) sim.step(g, 1); };

describe('people', () => {
  it('gathers, hunts and fishes from the coast', () => {
    const g = sim.create(1) as G;
    const start = { ...g.stores };
    run(g, 120);
    expect(g.stores.food).toBeGreaterThan(start.food);
    expect(g.stores.timber).toBeGreaterThan(start.timber);
    const deer = g.res.find((r) => r.kind === 'deer')!;
    expect(sim.order(g, { kind: 'villager', id: g.villagers[0].id }, { kind: 'res', id: deer.id })).toBe('Hunt');
  });

  it('mans a wharf with trade and fishing', () => {
    const g = sim.create(1) as G;
    sim.build(g, 'wharf');
    run(g, 60);
    for (let i = 0; i < 3; i++) sim.shift(g, 'coin', 1);
    const coin = g.stores.coin;
    run(g, 90);
    expect(sim.workers(g).coin).toBeGreaterThan(0);
    expect(g.stores.coin).toBeGreaterThan(coin);
  });
});

describe('chapters', () => {
  it('lists the open one with its date, text and, once done, what was won', () => {
    const g = sim.create(1) as G;
    const [first] = sim.chapters(g);
    expect(first).toMatchObject({ id: 'stamp', date: 'August 1765', done: false, open: true, won: null });
    expect(first.body.length).toBeGreaterThan(20);
    expect(first.steps.length).toBeGreaterThanOrEqual(4);
    expect(g.marks).toBeDefined();
    for (let i = 0; i < 400 && !g.chapters.done.stamp; i++) { run(g, 2); goalBot(g); }
    expect(sim.chapters(g).find((c) => c.id === 'stamp')).toMatchObject({ done: true, won: '+100 food, +50 coin' });
  });

  it('keeps finished chapters of earlier ages for the chronicle', () => {
    const g = sim.create(1) as G;
    g.chapters.done.stamp = 10;
    g.age = 4;
    expect(sim.chapters(g).map((c) => c.id)).toContain('stamp');
  });

  it('brings no British attack on the town before April 1775', () => {
    const g = sim.create(1) as G;
    for (let i = 0; i < 15; i++) {
      run(g, 100);
      expect(g.companies.filter((c) => c.side === 'foe' && c.kind === 'regulars' && !c.peace)).toHaveLength(0);
    }
  });

  it('plays on after the win, with only robbers to fear', () => {
    const g = sim.create(1) as G;
    g.age = 4; g.phase = 'won'; g.chapters.done.dorchester = 1;
    sim.carryOn(g);
    expect(g.phase).toBe('play');
    // only small raids by robbers are left to trouble the town
    expect(g.attack?.title).toBe('Robbers at the farms');
  });
});

import { describe, expect, it } from 'vitest';
import { sim } from '../../src/rts/sim';
import type { Game } from '../../src/rts/types';

const run = (g: Game, seconds: number, until?: () => boolean) => {
  for (let t = 0; t < seconds; t++) { sim.step(g, 1); if (until?.()) return t + 1; }
  return Infinity;
};

describe('building', () => {
  it('starts in 1765 with 10 villagers, and the palisade is one tap from the first second', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const g = sim.create(seed);
      expect([g.age, g.startAge, g.villagers.length]).toEqual([3, 3, 10]);
      expect(sim.goal(g)?.id).toBe('build-stockade');
      expect(sim.build(g, 'stockade')).toBe('started');
      expect(g.villagers.filter((v) => v.job.do === 'ring').length).toBeGreaterThanOrEqual(3);
      expect(run(g, 90, () => g.ring!.built >= 1)).toBeLessThan(60);
      expect(g.ring!.hp).toBe(g.ring!.maxHp);
      expect(g.ring!.pieces.filter((p) => p.kind === 'gate')).toHaveLength(6);
    }
  });

  it('finds ground for every building and finishes each great one', () => {
    const g = sim.create(3);
    for (const type of sim.ORDER) if (type !== 'stockade' && sim.canBuild(g, type).ok) expect(sim.suggest(g, type), type).not.toBeNull();
    g.stores = { food: 5000, timber: 5000, coin: 5000, powder: 0 };
    for (const type of ['longwharf', 'market'] as const) {
      expect(sim.build(g, type)).toBe('started');
      const b = g.buildings.at(-1)!;
      expect(run(g, 400, () => b.built >= 1), type).toBeLessThan(400);
    }
  });

  it('stakes what cannot be paid for, and starts it when the stores fill', () => {
    const g = sim.create(1);
    g.stores = { food: 0, timber: 0, coin: 0, powder: 0 };
    expect(sim.build(g, 'house')).toBe('waiting');
    const house = g.buildings.at(-1)!;
    expect(run(g, 300, () => house.built >= 1)).toBeLessThan(300);
  });
});

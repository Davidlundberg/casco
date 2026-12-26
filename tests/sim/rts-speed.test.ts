import { describe, expect, it } from 'vitest';
import { sim } from '../../src/rts/sim';
import type { G } from '../../src/rts/sim/state';
import { newCompany } from '../../src/rts/sim/companies';
import { newVillager, scarcest, setJob } from '../../src/rts/sim/villagers';

describe('speed', () => {
  it('steps under 2 ms on average at age 4 with a full town and a fight', () => {
    const g = sim.create(1) as G;
    g.age = 4;
    for (let i = 0; i < 74; i++) {
      const v = newVillager(g, { x: 105.5 + (i % 8), y: 96.5 + (i % 4) });
      g.villagers.push(v);
      const job = scarcest(g, v);
      if (job) setJob(v, job);
    }
    for (let i = 0; i < 3; i++) g.companies.push(newCompany(g, 'town', 'minutemen', { x: 110.5 + i, y: 97.5 }));
    for (let i = 0; i < 4; i++) g.companies.push(newCompany(g, 'foe', 'regulars', { x: 92.5 + i, y: 94.5 }, 11));
    g.x.fight = { n: 1, t: 0, burned: 0, looted: false, burnLimit: 9 };
    sim.step(g, 1);
    const steps = 1800;
    const from = performance.now();
    for (let i = 0; i < steps; i++) sim.step(g, 0.1);
    const each = (performance.now() - from) / steps;
    console.log(`step ${each.toFixed(3)} ms, save ${(sim.save(g).length / 1000).toFixed(0)} kB`);
    expect(each).toBeLessThan(2);
    expect(sim.save(g).length).toBeLessThan(500_000);
  });
});

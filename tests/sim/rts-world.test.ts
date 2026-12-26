import { describe, expect, it } from 'vitest';
import { sim } from '../../src/rts/sim';
import { APPROACHES, HOME, makeTerrain } from '../../src/rts/sim/world';
import { MAP } from '../../src/rts/types';
import type { G } from '../../src/rts/sim/state';
import { grids } from '../../src/rts/sim/path';

const at = (x: number, y: number) => y * MAP + x;

describe('the world', () => {
  it('is 160 x 160 with three rivers, coast, roads, hills, marsh, forest and deer', () => {
    const g = sim.create(1);
    expect(MAP).toBe(160);
    for (const t of ['grass', 'dirt', 'forest', 'shore', 'water', 'stream', 'bridge', 'ford', 'hill', 'marsh']) expect(g.terrain).toContain(t);
    for (const k of ['pine', 'berries', 'fish', 'deer']) expect(g.res.some((r) => r.kind === k)).toBe(true);
    expect(g.places.length).toBe(16);
    expect(makeTerrain()).toEqual(sim.create(99).terrain);
  });

  it('keeps every place on land and every way in reachable from home', () => {
    for (const seed of [1, 2, 3]) {
      const g = sim.create(seed) as G;
      const { town, home } = grids(g);
      for (const p of g.places) {
        if (p.kind === 'sea') continue;
        const i = town.nearest(Math.floor(p.x), Math.floor(p.y), home, 2);
        expect(i, `${p.id} seed ${seed}`).toBeGreaterThanOrEqual(0);
      }
      for (const a of APPROACHES) expect(town.land(town.nearest(a.at.x, a.at.y, home, 3)), a.name).toBe(home);
      expect(town.land(at(HOME.x, HOME.y + 3))).toBe(home);
    }
  });

  it('walks a company to every place, and nobody gets stuck', () => {
    const fresh = sim.save(sim.create(2));
    for (const p of sim.load(fresh)!.places) {
      if (p.kind === 'sea') continue;
      const g = sim.load(fresh)!;
      expect(sim.placeDo(g, p.id, 'go')).toBe('March');
      const c = g.companies[0];
      for (let t = 0; t < 400 && c.doing === 'march'; t += 2) sim.step(g, 2);
      expect(Math.hypot(c.x - p.x, c.y - p.y), p.id).toBeLessThan(4);
      expect(g.places.find((q) => q.id === p.id)!.known, p.id).toBe(true);
    }
  });
});

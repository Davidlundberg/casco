import { describe, expect, it } from 'vitest';
import { sim } from '../../src/rts/sim';
import type { G } from '../../src/rts/sim/state';
import { band } from '../../src/rts/sim/war';

const run = (g: G, seconds: number) => { for (let t = 0; t < seconds; t += 2) { sim.step(g, 2); if (g.event) sim.choose(g, g.event, 0); } };
const war = () => {
  const g = sim.create(1) as G;
  g.age = 4;
  for (const id of ['stamp', 'liberty', 'pittpacket', 'kingstreet', 'tea', 'salem', 'lexington']) g.chapters.done[id] = 1;
  return g;
};

describe('the war', () => {
  it('lets a company dig in, and only once on a spot', () => {
    const g = sim.create(1) as G;
    const c = g.companies[0];
    expect(sim.dig(g, c.id).ok).toBe(true);
    run(g, 30);
    expect(g.buildings.filter((b) => b.type === 'breastwork')).toHaveLength(1);
    expect(sim.dig(g, c.id).ok).toBe(false);
  });

  it('gives a captain and one choice of training after Lexington', () => {
    const g = war();
    run(g, 4);
    const c = g.companies.find((q) => q.side === 'town')!;
    expect(c.captain).toBeTruthy();
    expect(c.choices).toHaveLength(4);
    expect(sim.skill(g, c.id, 'pioneers')).toBe(true);
    expect(sim.skill(g, c.id, 'marksmen')).toBe(false);
    run(g, 4);
    expect(c.skills).toEqual(['pioneers']);
  });

  it('changes only the foes with the difficulty', () => {
    const men = (d: 'easy' | 'fair' | 'hard') => {
      const g = sim.create(1, 3, d) as G;
      return [band(g, 'regulars', { x: 92, y: 94 }, 10).men, g.companies[0].men];
    };
    expect(men('easy')[0]).toBeLessThan(men('fair')[0]);
    expect(men('hard')[0]).toBeGreaterThan(men('fair')[0]);
    expect(men('hard')[1]).toBe(men('easy')[1]);
  });

  it('takes a post nobody guards, and gives it back to those who march there', () => {
    const g = war();
    for (let t = 0; t < 600 && !g.posts?.some((p) => !p.held); t += 10) run(g, 10);
    const lost = g.posts!.find((p) => !p.held)!;
    expect(lost).toBeDefined();
    run(g, 60);
    g.companies = g.companies.filter((c) => c.side === 'town');
    g.x.war.flags.enemyAt = g.time + 10_000;
    sim.order(g, { kind: 'company', id: g.companies[0].id }, { kind: 'ground', x: lost.x, y: lost.y });
    for (let t = 0; t < 300 && !lost.held; t += 10) { run(g, 10); g.companies = g.companies.filter((c) => c.side === 'town'); }
    expect(lost.held).toBe(true);
  });

  it('carries on the same after a save in the middle of the war', () => {
    const g = war();
    run(g, 300);
    const h = sim.load(sim.save(g)) as G;
    run(g, 120);
    run(h, 120);
    expect(sim.save(h)).toBe(sim.save(g));
  });
});

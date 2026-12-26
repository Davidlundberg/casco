import { describe, expect, it } from 'vitest';
import { sim } from '../../src/rts/sim';
import type { G } from '../../src/rts/sim/state';
import { goalBot } from './rts-bot';

describe('saving', () => {
  it('stays small and carries on exactly as before', () => {
    const g = sim.create(5) as G;
    for (let t = 0; t < 600; t += 2) { sim.step(g, 2); goalBot(g); }
    const raw = sim.save(g);
    expect(raw.length).toBeLessThan(500_000);
    const h = sim.load(raw)!;
    for (let t = 0; t < 300; t += 2) { sim.step(g, 2); goalBot(g); sim.step(h, 2); goalBot(h); }
    expect(sim.save(h)).toBe(sim.save(g));
  }, 30_000);

  it('gives an older save the chapters and places added since', () => {
    const g = sim.create(5);
    const old = JSON.parse(sim.save(g));
    old.places = old.places.filter((p: { id: string }) => p.id !== 'saratoga');
    delete old.startAge;
    const h = sim.load(JSON.stringify(old))!;
    expect(h.places.map((p) => p.id)).toContain('saratoga');
    expect(h.startAge).toBe(3);
    expect(sim.chapters(h).length).toBeGreaterThan(0);
  });

  it('refuses rubbish', () => {
    expect(sim.load('nonsense')).toBeNull();
    expect(sim.load('{"v":1}')).toBeNull();
  });
});

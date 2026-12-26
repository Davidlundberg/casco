import { describe, expect, it } from 'vitest';
import { sim } from '../../src/rts/sim';
import { asG, type G } from '../../src/rts/sim/state';
import { removeRes, resIn } from '../../src/rts/sim/res';

const run = (g: G, s: number) => { for (let t = 0; t < s; t++) sim.step(g, 1); };
function town(): G {
  const g = asG(sim.create(1));
  g.stores = { food: 900, timber: 900, coin: 900, powder: 0 };
  run(g, 1);
  for (const p of g.places) if (p.kind === 'nation') p.known = true;
  return g;
}
const of = (g: G, id: string) => g.nations.find((n) => n.id === id)!;

describe('nations', () => {
  it('have a mood and a want, and can only be dealt with peaceably', () => {
    const g = town();
    for (const n of g.nations) {
      expect(n.wants.length).toBeGreaterThan(10);
      const ids = sim.placeActs(g, n.id).map((a) => a.id);
      expect(ids).toContain('gift');
      expect(ids).not.toContain('attack');
      expect(sim.placeDo(g, n.id, 'attack')).toBeNull();
    }
  });

  it('warm to gifts, send guides, ally and lend men', () => {
    const g = town();
    const unseen = () => Array.from(g.seen).filter((v) => !v).length;
    for (let i = 0; i < 4; i++) { expect(sim.placeDo(g, 'mohican', 'gift')).toBe('The gift is taken.'); g.stores = { food: 900, timber: 900, coin: 900, powder: 0 }; run(g, 121); }
    expect(of(g, 'mohican').standing).toBeGreaterThanOrEqual(50);
    expect(of(g, 'mohican').mood).toBe('friends');
    expect(g.notes.some((n) => n.text.includes('guide'))).toBe(true);
    const before = unseen();
    expect(before).toBeGreaterThan(0);
    expect(sim.placeDo(g, 'mohican', 'ally')).toBe('The Mohican are your allies.');
    expect(sim.placeDo(g, 'mohican', 'ally')).toBe('Their men set out to join you.');
    expect(g.companies.filter((c) => c.kind === 'allies')).toHaveLength(1);
    of(g, 'mohican').standing = 0;
    run(g, 2);
    expect(g.companies.filter((c) => c.kind === 'allies')).toHaveLength(0);
  });

  it('mind what is taken and built by their towns, and can be made peace with', () => {
    const g = town();
    for (const r of resIn(g, 70, 90, 110, 126).filter((r) => Math.hypot(r.x - 92, r.y - 108) <= 7)) removeRes(g, r);
    run(g, 2);
    expect(of(g, 'massachusett').standing).toBeLessThan(5);
    expect(g.notes.some((n) => n.text.includes('taking from their land'))).toBe(true);
    g.buildings.push({ ...g.buildings[0], id: g.next++, type: 'mill', x: 92, y: 104, size: 2 });
    run(g, 2);
    expect(of(g, 'massachusett').standing).toBeLessThanOrEqual(-20);
    expect(sim.placeActs(g, 'massachusett').find((a) => a.id === 'trade')!.can.ok).toBe(false);
    expect(sim.placeDo(g, 'massachusett', 'peace')).toBe('Peace is made.');
    expect(of(g, 'massachusett').standing).toBe(0);
  });
});

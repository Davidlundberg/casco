import { describe, expect, it } from 'vitest';
import { sim } from '../../src/rts/sim';
import { schedule } from '../../src/rts/sim/foes';
import { asG, type G } from '../../src/rts/sim/state';

const run = (g: G, s: number) => { for (let t = 0; t < s; t++) sim.step(g, 1); };
function town(seed: number): G {
  const g = asG(sim.create(seed));
  g.stores = { food: 500, timber: 500, coin: 500, powder: 0 };
  run(g, 1);
  return g;
}
const plan = { kind: 'marines' as const, sizes: [8, 8], burnLimit: 2, title: 'Marines are landing' };

describe('the spy', () => {
  it('says the risk before he goes, and reports what is truly there', () => {
    const g = town(1);
    const act = sim.placeActs(g, 'castle').find((a) => a.id === 'spy-watch')!;
    expect(act.says).toMatch(/1 chance in 10 he is taken/);
    g.attack = null;
    schedule(g, plan, 600);
    g.places.find((p) => p.id === 'castle')!.men = 33;
    expect(sim.placeDo(g, 'castle', 'spy-watch')).toBe('Your spy slips away.');
    expect(g.spy.state).toBe('away');
    const h = asG(sim.load(sim.save(g))!);
    run(g, 60); run(h, 60);
    expect(sim.save(h)).toBe(sim.save(g));
    expect(g.spy.state).toBe('ready');
    expect(g.spy.report).toContain('33 men on the walls');
    expect(g.spy.report).toContain('Next move: Marines are landing, about 16 men');
  }, 30_000);

  it('steals powder, misleads, and is sometimes taken', () => {
    let taken = 0, powder = 0, misled = 0;
    for (let seed = 1; seed <= 24; seed++) {
      const g = town(seed);
      const task = seed % 2 ? 'spy-steal' : 'spy-mislead';
      g.attack = null;
      schedule(g, plan, 400);
      sim.placeDo(g, 'castle', task);
      run(g, 80);
      if (g.spy.state === 'caught') { taken++; run(g, 185); expect(g.spy.state).toBe('ready'); continue; }
      if (task === 'spy-steal') powder += g.stores.powder;
      else { misled++; expect(g.x.plan!.sizes).toEqual([6, 6]); expect(g.attack!.at).toBeGreaterThan(400); }
    }
    expect(taken).toBeGreaterThan(0);
    expect(taken).toBeLessThan(14);
    expect(powder).toBeGreaterThan(100);
    expect(misled).toBeGreaterThan(4);
  }, 30_000);
});

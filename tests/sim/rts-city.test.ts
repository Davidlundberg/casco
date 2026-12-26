import { describe, expect, it } from 'vitest';
import { sim } from '../../src/rts/sim';
import { cityApi } from '../../src/rts/sim/city';
import { oneidaJoin } from '../../src/rts/sim/nations';
import { LEVELS } from '../../src/rts/sim/balance';
import { asG, type G } from '../../src/rts/sim/state';

const run = (g: G, s: number) => { for (let t = 0; t < s; t++) sim.step(g, 1); };
function town(): G {
  const g = asG(sim.create(1));
  g.stores = { food: 9000, timber: 9000, coin: 9000, powder: 100 };
  run(g, 1);
  return g;
}
const upTo = (g: G, limit: number, done: () => boolean) => { let t = 0; while (t < limit && !done()) { run(g, 1); t++; } return t; };

describe('the city', () => {
  it('betters a shabby house twice, with hands on the site, through a save', () => {
    let g = town();
    const house = () => g.buildings.find((b) => b.type === 'house')!;
    const max = sim.pop(g).max;
    expect(cityApi.upgradeInfo(g, house().id)!.level).toBe(1);
    expect(cityApi.upgrade(g, house().id).ok).toBe(true);
    expect(cityApi.upgrade(g, house().id).ok).toBe(false);
    run(g, 8);
    g = asG(sim.load(sim.save(g))!);
    expect(house().upgrading).toBeGreaterThanOrEqual(0);
    expect(upTo(g, 120, () => house().level === 1)).toBeLessThan(120);
    expect(sim.pop(g).max).toBe(max + 3);
    cityApi.upgrade(g, house().id);
    upTo(g, 160, () => house().level === 2);
    expect(house().level).toBe(2);
    expect(cityApi.upgradeInfo(g, house().id)).toBeNull();
  });

  it('builds new houses sound, so only the brick step is left', () => {
    const g = town();
    sim.build(g, 'house');
    const house = g.buildings[g.buildings.length - 1];
    upTo(g, 200, () => house.built >= 1);
    expect(house.level).toBe(1);
    expect(cityApi.upgradeInfo(g, house.id)!.level).toBe(2);
  });

  it('gives a raised wharf more places, and the great works four steps', () => {
    const g = town();
    const wharf = g.buildings.find((b) => b.type === 'wharf')!;
    cityApi.upgrade(g, wharf.id);
    upTo(g, 160, () => wharf.level === 1);
    expect(wharf.level).toBe(1);
    for (const type of ['market', 'longwharf', 'lighthouse'] as const) expect(LEVELS[type]!.length).toBe(4);
    expect(LEVELS.house!.length).toBe(2);
  });

  it('says how the town fares and what it wants most', () => {
    const g = town();
    const f = cityApi.fares(g);
    expect(f.line.length).toBeGreaterThan(5);
    const needs = f.needs.filter((n) => !n.met);
    if (needs.length) expect(f.want!.text.length).toBeGreaterThan(5);
  });

  it('can build the new town buildings, and marks where they suit', () => {
    const g = town();
    for (const type of ['well', 'meetinghouse', 'tavern', 'warehouse', 'ropewalk', 'printshop'] as const) {
      expect(sim.build(g, type), type).toBe('started');
    }
    const tavern = g.buildings.find((b) => b.type === 'tavern')!;
    expect(cityApi.siting(g, 'tavern', tavern.x, tavern.y)).not.toBeNull();
    expect(cityApi.siting(g, 'tavern', 60, 60)!.good).toBe(false);
    expect(cityApi.siting(g, 'field', 60, 60)).toBeNull();
  });

  it('learns from deeds and keeps what was learned', () => {
    let g = town();
    g.places.find((p) => p.id === 'ticonderoga')!.taken = true;
    run(g, 2);
    expect(cityApi.deeds(g).find((d) => d.id === 'fortstores')!.got).toBe(true);
    g = asG(sim.load(sim.save(g))!);
    g.places.find((p) => p.id === 'ticonderoga')!.taken = false;
    expect(cityApi.deeds(g).find((d) => d.id === 'fortstores')!.got).toBe(true);
  });

  it('has the Oneida come over to our side, once', () => {
    const g = town();
    oneidaJoin(g);
    oneidaJoin(g);
    expect(g.nations.find((n) => n.id === 'oneida')!.allied).toBe(true);
    expect(g.notes.filter((n) => n.text.startsWith('The Oneida choose')).length).toBe(1);
  });
});

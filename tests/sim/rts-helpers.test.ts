/** The goal line must never ask for a tap that does nothing, nor sit watching a company that is not coming. */
import { describe, expect, it } from 'vitest';
import { sim } from '../../src/rts/sim';
import { trainCost } from '../../src/rts/sim/ages';
import { BUILDINGS, POP } from '../../src/rts/sim/balance';
import { newCompany } from '../../src/rts/sim/companies';
import { pop, type G } from '../../src/rts/sim/state';
import { march } from '../../src/rts/sim/steps';
import { raiseGoal } from '../../src/rts/sim/warsteps';

/** a town with a working garrison house and food and coin to spare */
function town(): G {
  const g = sim.create(1, 4) as G;
  const centre = g.buildings.find((b) => b.type === 'centre')!;
  g.companies = [];
  g.buildings.push({ ...centre, id: 9001, type: 'garrison', x: centre.x + 6, size: 3, built: 1, queue: [] });
  g.stores.food = g.stores.coin = 500;
  return g;
}

describe('march', () => {
  it('orders a company that stopped short, though its post is on the spot', () => {
    const g = town(), at = { x: 60, y: 60 };
    const c = newCompany(g, 'town', 'minutemen', { x: 80, y: 60 });
    c.doing = 'hold'; c.post = { ...at };
    g.companies.push(c);
    expect(march(g, at, 'Go', 3)?.order?.who.id).toBe(c.id);
    c.doing = 'march';
    expect(march(g, at, 'Go', 3)?.id).toBe('watch');
  });
});

describe('raising a company', () => {
  it('asks for a house when there is no room, not for a tap that does nothing', () => {
    const g = town();
    while (pop(g).now + POP.company <= pop(g).max) g.villagers.push({ ...g.villagers[0], id: 10000 + g.villagers.length });
    expect(trainCost(g, 'company').can.ok).toBe(false);
    expect(raiseGoal(g).id).toBe('build-house');
  });

  it('can still muster when no more houses can be built', () => {
    const g = town();
    const house = g.buildings.find((b) => b.type === 'house')!;
    while (g.buildings.filter((b) => b.type === 'house').length < BUILDINGS.house.max!) g.buildings.push({ ...house, id: 11000 + g.buildings.length });
    while (g.villagers.length < 90) g.villagers.push({ ...g.villagers[0], id: 10000 + g.villagers.length });
    expect(trainCost(g, 'company').can.ok).toBe(true);
    expect(raiseGoal(g).id).toBe('company');
  });
});

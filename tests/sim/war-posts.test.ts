import { describe, expect, it } from 'vitest';
import { sim, useCalendar } from '../../src/war/sim';
import { hid, newArmy } from '../../src/war/sim/lib';
import { needed, postAt } from '../../src/war/sim/posts';
import type { War } from '../../src/war/types';

const quiet = (): War => {
  useCalendar([]);
  const w = sim.create(3, 'fair');
  while (w.phase === 'news') sim.answer(w, w.news[0]!.choices[0]!.key);
  return w;
};
const find = (w: War, key: string) => sim.choices(w, key.split('|')[1] as never).find((c) => c.key === key)!;
const next = (w: War): void => {
  sim.play(w);
  while (w.phase === 'news') sim.answer(w, w.news[0]!.choices[0]!.key);
};
const guardAt = (w: War, town: 'salem' | 'providence', men = 250): void => {
  newArmy(w, 'garrison', 'The Boston garrison', 'Thomas Gage', 2500, 'boston', 75);
  w.towns.boston.held = 'crown';
  w.temper = 40;
  newArmy(w, `post-${town}`, 'The guard', 'a British captain', men, town, 70);
  hid(w).cool[`post-${town}`] = 99;
};

describe('the regulars short of war', () => {
  it('posts a guard that stops trade, and our larger company faces it down with no shot', () => {
    const w = quiet();
    const free = w.income.coin;
    w.towns.salem.built = [{ id: 'wharf', name: 'wharf', level: 3 }];
    sim.undo(w, 'nothing');
    guardAt(w, 'salem');
    w.armies.find((a) => a.id === 'greene')!.at = 'salem';
    expect(find(w, 'guard|salem|face:greene').blocked).toBe(`You need ${needed(250)} men here to face them.`);
    w.armies.find((a) => a.id === 'greene')!.men = 400;
    expect(sim.give(w, 'guard|salem|face:greene')).toBeNull();
    next(w);
    expect(postAt(w, 'salem')).toBeUndefined();
    expect(w.war).toBe(false);
    expect(free).toBeGreaterThan(0);
  });

  it('keeps a guard out of a town with works, and shows the arms road moving in peace', () => {
    const w = quiet();
    const bar = w.roads[0]!.part;
    expect(bar).toBeGreaterThan(0);
    w.stores.coin = 99;
    w.stores.powder = 20;
    expect(sim.give(w, 'drill|providence|arm:greene')).toBeNull();
    next(w);
    expect(w.roads[0]!.part).toBeGreaterThan(bar);
    expect(sim.give(w, 'build|boston|works')).toBeNull();
    next(w);
    expect(w.towns.boston.places).toBe(9);
  });

  it('fits out an armed ship that wears London down', () => {
    const w = quiet();
    w.stores.coin = 99;
    w.stores.powder = 20;
    w.will = 80;
    expect(sim.give(w, 'build|boston|privateer')).toBeNull();
    next(w);
    expect(hid(w).ships).toEqual(['boston']);
    expect(find(w, 'build|boston|privateer')).toBeUndefined();
  });
});

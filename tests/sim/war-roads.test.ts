import { describe, expect, it } from 'vitest';
import { sim } from '../../src/war/sim';
import type { War } from '../../src/war/types';
import { fresh, must, next } from './fixture';

const flags = (w: War) => (w.hidden as { flags: string[] }).flags;

describe('three roads', () => {
  it('wins by the purse when London will not go on', () => {
    const w = fresh();
    w.will = 1;
    must(sim.give(w, 'send|london|franklin:argue'));
    next(w);
    expect(w.ending).toMatchObject({ id: 'purse', won: true });
    expect(w.roads[1]).toMatchObject({ done: true, part: 1 });
  });

  it('wins by union with all thirteen, a Congress and London worn down', () => {
    const w = fresh();
    for (const c of w.colonies) c.lean = 100;
    w.will = 40;
    next(w);
    expect(w.ending).toBeNull();
    flags(w).push('congress');
    for (const c of w.colonies) c.lean = 100;
    next(w);
    expect(w.ending).toMatchObject({ id: 'union', won: true });
  });

  it('wins by arms when the regulars are gone from Boston after war', () => {
    const w = fresh();
    w.temper = 90;
    next(w);
    const g = w.armies.find((a) => a.id === 'garrison')!;
    g.men = 700;
    for (const t of Object.values(w.towns)) t.lean = Math.max(t.lean, 60);
    for (const id of ['adams', 'hancock'] as const) w.people[id].held = false;
    const a = w.armies.find((x) => x.side === 'us')!;
    a.at = 'cambridge';
    a.men = 6000;
    w.will = 16;
    for (let i = 0; i < 8 && w.phase === 'orders'; i++) { w.stores.coin = 90; next(w); }
    expect(w.ending).toMatchObject({ id: 'arms', won: true });
    expect(w.towns.boston.held).toBe('us');
    expect(w.roads[0]).toMatchObject({ done: true, part: 1 });
  });

  it('wins by arms by storming Boston', () => {
    let won = false;
    for (let s = 1; s < 20 && !won; s++) {
      const w = fresh(s, 'easy');
      w.temper = 90;
      next(w);
      if (w.phase !== 'orders') continue;
      const a = w.armies.find((x) => x.side === 'us')!;
      a.at = 'cambridge';
      a.men = 12000;
      a.drill = 70;
      w.stores = { coin: 90, powder: 90, influence: 0 };
      for (const c of w.colonies.slice(0, 8)) { c.lean = 100; c.with = true; }
      const c = sim.choices(w, 'boston').find((x) => x.title === 'Storm Boston')!;
      expect(c.does).toContain('A fair chance');
      must(sim.give(w, c.key));
      next(w);
      won = w.ending?.id === 'arms';
    }
    expect(won).toBe(true);
  });

  it('says how far each road got, in words, after every call', () => {
    const w = fresh();
    for (const r of w.roads) {
      expect(r.need).toMatch(/\.$/);
      expect(r.now).toMatch(/\.$/);
      expect(r.part).toBeGreaterThanOrEqual(0);
      expect(r.part).toBeLessThanOrEqual(1);
    }
  });
});

describe('losing', () => {
  it('is not lost in peace before 1770, except on hard', () => {
    const w = fresh();
    for (const t of Object.values(w.towns)) t.lean = -50;
    next(w);
    expect(w.ending).toBeNull();
  });

  it('breaks with three towns or fewer', () => {
    const w = fresh(1, 'hard');
    for (const t of Object.values(w.towns)) t.lean = -50;
    for (const id of ['boston', 'concord', 'cambridge'] as const) w.towns[id].lean = 90;
    next(w);
    expect(w.ending).toMatchObject({ id: 'broken', won: false });
  });

  it('breaks with Samuel Adams and John Hancock both taken', () => {
    const w = fresh(1, 'hard');
    w.temper = 40;
    w.people.adams.held = true;
    w.people.hancock.held = true;
    next(w);
    expect(w.ending!.id).toBe('broken');
  });

  it('breaks when fighting has begun and the army is gone', () => {
    const w = fresh();
    w.temper = 90;
    next(w);
    for (let i = 0; i < 3 && w.phase === 'orders'; i++) {
      w.armies = w.armies.filter((a) => a.side !== 'us');
      next(w);
    }
    expect(w.ending!.id).toBe('broken');
  });
});

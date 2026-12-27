import { describe, expect, it } from 'vitest';
import { sim, useCalendar } from '../../src/war/sim';
import { COLONY_IDS } from '../../src/war/sim/data';
import { FIXTURE, clear, fresh, must, next } from './fixture';

describe('the start', () => {
  it('is autumn 1765, in peace, with Boston unheld and two small companies', () => {
    const w = fresh();
    expect(w.v).toBe(2);
    expect(w.when).toMatchObject({ n: 0, month: 0, name: 'Autumn', year: 1765, pace: 'season' });
    expect(w.war).toBe(false);
    expect(w.towns.boston.held).toBeNull();
    expect(w.armies.filter((a) => a.side === 'us').map((a) => [a.at, a.men])).toEqual([['cambridge', 300], ['providence', 250]]);
    expect(w.towns.boston.size).toBe(4);
    expect(w.towns.boston.built.length).toBeGreaterThanOrEqual(3);
    expect(w.colonies.map((c) => c.id)).toEqual(COLONY_IDS);
    expect(w.colonies[0]).toMatchObject({ id: 'ma', with: true });
    expect(w.roads.map((r) => r.id)).toEqual(['arms', 'purse', 'union']);
    expect(w.nations.map((n) => n.id)).toEqual(['stockbridge', 'oneida', 'mohawk']);
    expect(Object.keys(w.people)).toHaveLength(11);
  });

  it('steps a season in peace and a month in war', () => {
    const w = fresh();
    next(w);
    expect(w.when).toMatchObject({ n: 1, month: 3, name: 'Winter', year: 1765, pace: 'season' });
    next(w);
    expect(w.when).toMatchObject({ month: 6, name: 'Spring', year: 1766 });
    w.temper = 90;
    next(w);
    expect(w.war).toBe(true);
    expect(w.when).toMatchObject({ month: 7, name: 'April', year: 1766, pace: 'month' });
  });

  it('stops after December 1776', () => {
    const w = fresh();
    for (let i = 0; i < 60 && w.phase === 'orders'; i++) { w.stores.coin = 50; next(w); }
    expect(w.phase).toBe('end');
    expect(w.ending).toMatchObject({ id: 'goes-on', won: false });
    expect(w.ending!.roads).toHaveLength(3);
    // an ending says how far each road got, never what to do next on it
    expect(w.ending!.roads.join(' ')).not.toContain('Next:');
    expect(w.when.month).toBe(135);
    expect(w.when.year).toBe(1776);
    expect(sim.choices(w, 'boston').every((c) => c.blocked)).toBe(true);
    expect(sim.hint(w)).toBeNull();
    expect(sim.play(w)).toEqual([]);
  });

  it('writes a line of the chronicle every turn', () => {
    const w = fresh();
    for (let i = 0; i < 5; i++) { const n = w.chronicle.length; next(w); expect(w.chronicle.length).toBeGreaterThan(n); }
  });
});

describe('news', () => {
  it('turns a due event into a card with its effects in words, then applies them', () => {
    useCalendar(FIXTURE);
    const w = sim.create(1, 'fair');
    expect(w.phase).toBe('news');
    const card = w.news[0]!;
    expect(card).toMatchObject({ id: 'first', real: true, by: 'adams' });
    expect(card.choices[0]).toMatchObject({ key: 'first:a', real: true });
    expect(card.choices[0]!.does).toMatch(/Gain 5 coin\..*London's will falls \d+\..*Virginia warms \d+\..*Boston warms 10\..*trusts you more\./);
    expect(sim.choices(w, 'boston')[0]!.blocked).toBe('Answer the news first.');
    const before = { coin: w.stores.coin, will: w.will, temper: w.temper, va: w.colonies.find((c) => c.id === 'va')!.lean, lean: w.towns.boston.lean };
    expect(sim.answer(w, 'nonsense')).toBeTruthy();
    must(sim.answer(w, 'first:a'));
    expect(w.phase).toBe('orders');
    expect(w.stores.coin).toBe(before.coin + 5);
    expect(w.will).toBeLessThan(before.will);
    expect(w.temper).toBeGreaterThan(before.temper);
    expect(w.colonies.find((c) => c.id === 'va')!.lean).toBeGreaterThan(before.va);
    expect(w.towns.boston.lean).toBe(before.lean + 10);
  });

  it('shows the mirror of the choice when the turn plays', () => {
    useCalendar(FIXTURE);
    const w = clear(sim.create(1, 'fair'));
    sim.play(w);
    expect(w.phase).toBe('mirror');
    expect(w.mirrors.at(-1)).toMatchObject({ id: 'first', title: 'The first', happened: 'A test line.', same: true });
    expect(w.mirrors.at(-1)!.yours).toContain('Do it');
    sim.go(w);
    expect(w.when.n).toBe(1);
  });

  it('marks a choice that is not the real one as different', () => {
    useCalendar(FIXTURE);
    const w = sim.create(1, 'fair');
    must(sim.answer(w, 'first:b'));
    clear(w);
    sim.play(w);
    expect(w.mirrors.at(-1)!.same).toBe(false);
  });

  it('shows an event only when every condition holds', () => {
    useCalendar(FIXTURE);
    const w = clear(sim.create(1, 'fair'));
    const seen: string[] = [];
    for (let i = 0; i < 3; i++) {
      sim.play(w);
      while (w.phase === 'mirror') sim.go(w);
      seen.push(...w.news.map((n) => n.id));
      clear(w);
    }
    expect(seen).toContain('gated');
    expect(seen).not.toContain('never');
  });

  it('holds the Congress card until enough colonies stand with us, and not before September 1774', () => {
    useCalendar(FIXTURE);
    const w = clear(sim.create(1, 'fair'));
    const run = (join: boolean): string[] => {
      const out: string[] = [];
      while (w.phase !== 'end' && w.when.month < 126) {
        if (join) for (const c of w.colonies.slice(0, 8)) c.lean = 100;
        sim.play(w);
        while (w.phase === 'mirror') sim.go(w);
        out.push(...w.news.map((n) => `${n.id}@${w.when.month}`));
        clear(w);
        w.stores.coin = 50;
      }
      return out;
    };
    const got = run(true).filter((s) => s.startsWith('meet@'));
    expect(got).toEqual(['meet@108']);
  });
});

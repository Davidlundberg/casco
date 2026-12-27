import { describe, expect, it } from 'vitest';
import { sim, useCalendar } from '../../src/war/sim';
import { RISKS, trueRisk } from '../../src/war/sim/secret';
import type { War } from '../../src/war/types';
import { clear, fresh, must, next } from './fixture';

const garrison = (w: War) => w.armies.find((a) => a.id === 'garrison');
const hidden = (w: War) => w.hidden as { notices: string[]; column: string | null; calm: number };

/** a turn in which the general means to seize the stores at Concord */
function columnDue(seed: number): War {
  for (let s = seed; s < seed + 60; s++) {
    const w = fresh(s);
    for (let i = 0; i < 12; i++) {
      w.temper = 70;
      w.towns.concord.lean = 90;
      w.towns.concord.built = [{ id: 'powder', name: 'powder mill', level: 2 }];
      sim.play(w);
      while (w.phase === 'mirror') sim.go(w);
      if (w.war) break;
      if (w.news.some((n) => n.id === 'r-column')) return w;
      clear(w);
    }
  }
  throw new Error('no column came');
}

describe('war is your doing', () => {
  it('never comes on a date', () => {
    const w = fresh();
    while (w.phase === 'orders') { w.temper = 20; w.stores.coin = 50; next(w); expect(w.war).toBe(false); }
    expect(w.armies.some((a) => a.id === 'garrison')).toBe(false);
  });

  it('sends regulars to Boston at 35, and takes them away after a long quiet', () => {
    const w = fresh();
    w.temper = 30;
    next(w);
    expect(garrison(w)).toBeUndefined();
    w.temper = 45;
    next(w);
    expect(garrison(w)!.men).toBeGreaterThan(1000);
    expect(w.towns.boston.held).toBe('crown');
    expect(w.war).toBe(false);
    for (let i = 0; i < 12 && garrison(w); i++) { w.temper = 10; w.stores.coin = 50; next(w); }
    expect(garrison(w)).toBeUndefined();
    expect(w.towns.boston.held).toBeNull();
    expect(w.roads[0]!.done).toBe(false);
  });

  it('breaks into war at 85, with the regulars in Boston and the country turning out', () => {
    const w = fresh();
    w.temper = 86;
    next(w);
    expect(w.war).toBe(true);
    expect(garrison(w)).toBeTruthy();
    expect(w.armies.filter((a) => a.side === 'us').reduce((n, a) => n + a.men, 0)).toBeGreaterThan(1000);
    expect(w.roads[0]!.done).toBe(false);
    expect(w.temperSays).toBe('Open war.');
    expect(w.policies.find((p) => p.id === 'muster')!.blocked).toBeTruthy();
  });

  it('breaks into war when we order an attack on regulars, and the choice says so', () => {
    const w = fresh();
    w.armies.find((a) => a.id === 'ward')!.at = 'springfield';
    const c = sim.choices(w, 'ticonderoga').find((x) => x.key === 'attack|ticonderoga|ward')!;
    expect(c.starts).toBe(true);
    expect(w.war).toBe(false);
    must(sim.give(w, c.key));
    sim.play(w);
    expect(w.war).toBe(true);
    expect(w.phase).toBe('battle');
    expect(w.battle!.orders.map((o) => o.id)).toEqual(['volley', 'charge', 'dig', 'back']);
  });

  it('lets a column on the road be hidden from, passed, or met', () => {
    const w = columnDue(1);
    const card = w.news.find((n) => n.id === 'r-column')!;
    expect(card.real).toBe(false);
    expect(card.choices.map((c) => c.key)).toEqual(['r-column:hide', 'r-column:stand', 'r-column:pass']);
    for (const pick of ['hide', 'pass', 'stand'] as const) {
      const t = sim.load(sim.save(w))!;
      while (t.news[0]!.id !== 'r-column') must(sim.answer(t, t.news[0]!.choices[0]!.key));
      must(sim.answer(t, `r-column:${pick}`));
      clear(t);
      t.temper = 70;
      sim.play(t);
      expect(t.war, pick).toBe(pick === 'stand');
      if (pick === 'stand') expect(t.phase).toBe('battle');
    }
  });

  it('gives a rumour, and certainty with eyes in Boston', () => {
    const w = fresh();
    expect(w.rumour).toMatch(/^Word is /);
    w.towns.boston.spy = true;
    next(w);
    expect(w.rumour).toMatch(/^For certain: /);
  });

  it('arrests leaders when the temper is high, unless a ring warns them; influence buys them out', () => {
    let taken: War | null = null;
    for (let s = 1; s < 80 && !taken; s++) {
      const w = fresh(s, 'hard');
      for (let i = 0; i < 6 && !w.war; i++) {
        w.temper = 75;
        sim.play(w);
        while (w.phase === 'mirror') sim.go(w);
        if (w.people.adams.held) { taken = w; break; }
        clear(w);
      }
      const safe = fresh(s, 'hard');
      safe.towns.boston.spy = true;
      for (let i = 0; i < 6 && !safe.war; i++) { safe.temper = 75; next(safe); }
      expect(safe.people.adams.held).toBe(false);
    }
    expect(taken).toBeTruthy();
    const w = taken!;
    expect(w.news.find((n) => n.id === 'r-taken')!.choices[0]!.key).toMatch(/^r-taken:/);
    must(sim.answer(w, w.news.find((n) => n.id === 'r-taken')!.choices.at(-1)!.key));
    w.news = [];
    w.phase = 'orders';
    w.stores = { coin: 40, powder: 0, influence: 20 };
    {
      const c = sim.choices(w, 'boston').find((x) => x.key === 'send|boston|free:adams')!;
      must(sim.give(w, c.key));
      w.temper = 20;
      next(w);
      expect(w.people.adams.held).toBe(false);
    }
  });

  it('makes news of what the player caused', () => {
    const w = fresh();
    hidden(w).notices.push('r-grown:salem');
    sim.play(w);
    while (w.phase === 'mirror') sim.go(w);
    const card = w.news.find((n) => n.id === 'r-grown')!;
    expect(card.real).toBe(false);
    const influence = w.stores.influence;
    w.stores.influence = 1;
    must(sim.answer(w, card.choices[0]!.key));
    expect(w.stores.influence).toBe(3);
    expect(influence).toBeGreaterThan(0);
  });
});

describe('the second pass rules', () => {
  it('lands a garrison of 2,000 to 4,000 by temper, with a warning on anything that could bring it', () => {
    const cool = fresh(), hot = fresh();
    cool.temper = 37;
    hot.temper = 84;
    next(cool);
    next(hot);
    expect(garrison(cool)!.men).toBeGreaterThanOrEqual(2000);
    expect(garrison(hot)!.men).toBeGreaterThan(garrison(cool)!.men);
    expect(garrison(hot)!.men).toBeLessThanOrEqual(4600);
    const w = fresh();
    w.temper = 33;
    expect(sim.choices(w, 'boston').find((c) => c.key === 'send|boston|adams:rouse')!.does).toContain('This may bring regulars to Boston.');
    w.temper = 58;
    expect(sim.choices(w, 'boston').find((c) => c.key === 'send|boston|adams:rouse')!.does).toContain('This may bring arrests.');
    w.temper = 83;
    expect(sim.choices(w, 'boston').find((c) => c.key === 'send|boston|adams:rouse')!.does).toContain('This may bring war.');
  });

  it('keeps the stated risk within ten points of the truth, and equal once the informer is unmasked', () => {
    const w = fresh();
    for (const [stated] of RISKS) {
      expect(Math.abs(trueRisk(w, stated, false) - stated)).toBeLessThanOrEqual(0.1 + 1e-9);
      expect(trueRisk(w, stated, true)).toBe(stated);
    }
    w.people.church.side = 'crown';
    for (const [stated] of RISKS) expect(trueRisk(w, stated, false)).toBe(stated);
  });

  it('never writes a lean of 1 or 2 on an order or a news card', () => {
    for (const level of ['easy', 'fair', 'hard'] as const) {
      useCalendar(null);
      const w = sim.create(4, level);
      const said = [...w.news.flatMap((n) => n.choices.map((c) => c.does)), ...sim.abroad(clear(w)).map((c) => c.does), ...sim.choices(w, 'boston').map((c) => c.does)];
      for (const s of said) expect(s).not.toMatch(/(warms?|cools?) [12]\./);
    }
  });

  it('lists only a few colonies, each letter named and with its writer', () => {
    const w = fresh();
    const letters = sim.abroad(w).filter((c) => c.key.startsWith('send|colony:'));
    expect(letters.length).toBeLessThanOrEqual(15);
    expect(new Set(letters.map((c) => c.title)).size).toBe(letters.length);
    for (const c of letters) expect(c.person).toBeTruthy();
  });
});

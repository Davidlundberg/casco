/** What a stranger's three games turned up. */
import { describe, expect, it } from 'vitest';
import { sim, useCalendar } from '../../src/war/sim';
import { fightRound } from '../../src/war/sim/battle';
import { arrest, hid, newArmy } from '../../src/war/sim/lib';
import type { War } from '../../src/war/types';

const answer = (w: War): void => { while (w.phase === 'news') sim.answer(w, w.news[0]!.choices[0]!.key); };
const quiet = (level: War['level'] = 'fair'): War => {
  useCalendar([]);
  const w = sim.create(3, level);
  answer(w);
  return w;
};
/** run a turn to the next news, falling back from any fight */
const turn = (w: War): void => {
  sim.play(w);
  for (let p = w.phase as War['phase']; p === 'mirror' || p === 'battle'; p = w.phase) {
    if (p === 'battle' && !w.battle!.over) sim.tactic(w, 'back');
    else sim.go(w);
  }
};
const next = (w: War): void => {
  turn(w);
  answer(w);
};
const atWar = (): War => {
  const w = quiet();
  w.temper = 90;
  next(w);
  return w;
};
const all = (w: War) => [...sim.abroad(w), ...Object.keys(w.towns).flatMap((t) => sim.choices(w, t as never))];

describe('the dead and the held', () => {
  it('bring no news and take no orders', () => {
    const w = atWar();
    w.people.warren.alive = false;
    w.people.warren.here = false;
    arrest(w, 'adams');
    for (let i = 0; i < 30 && w.phase === 'orders'; i++) {
      w.stores.coin = 40;
      turn(w);
      for (const n of w.news) {
        expect(n.by).not.toBe('warren');
        if (w.people.adams.held) expect(n.by).not.toBe('adams');
      }
      answer(w);
    }
    expect(all(w).filter((c) => c.person === 'warren')).toEqual([]);
  });

  it('drops an order already given, and gives the price back', () => {
    const w = quiet();
    expect(sim.give(w, 'send|salem|warren:speak')).toBeNull();
    const coin = w.stores.coin;
    w.people.warren.held = true;
    next(w);
    expect(w.people.warren.at).not.toBe('salem');
    expect(w.stores.coin).toBeGreaterThanOrEqual(coin);
  });
});

describe('war says what to do', () => {
  it('states the odds of an attack and the next step by arms', () => {
    const w = atWar();
    const a = w.armies.find((x) => x.side === 'us')!;
    a.at = 'cambridge';
    a.men = 900;
    w.armies.find((x) => x.id === 'garrison')!.men = 7200;
    const c = sim.choices(w, 'boston').find((x) => x.kind === 'attack')!;
    expect(c.risk).toBe('This will likely fail.');
    expect(c.does).toContain('900 against 7,200.');
    expect(c.does).toContain('You need about 10,800 men or 8 guns. You have 900 and 0.');
    sim.undo(w, 'nothing');
    expect(w.roads[0]!.now).toContain('Next: ');
    expect(w.roads[0]!.now).toContain('To storm it you need about');
  });

  it('calls a great advantage good odds, with no warning', () => {
    const w = atWar();
    w.armies.find((x) => x.side === 'us')!.at = 'cambridge';
    w.armies.find((x) => x.side === 'us')!.men = 7600;
    w.armies.find((x) => x.id === 'garrison')!.men = 1200;
    const c = sim.choices(w, 'boston').find((x) => x.kind === 'attack')!;
    expect(c.risk).toBeFalsy();
    expect(c.does).toContain('A fair chance. You are six to one. This should work.');
  });

  it('keeps every next step short', () => {
    const w = atWar();
    for (const r of w.roads) if (r.now.includes('Next: ')) expect(r.now.slice(r.now.indexOf('Next: ')).length).toBeLessThanOrEqual(44);
  });

  it('ends a war after three years at the latest', () => {
    const w = atWar();
    let months = 0;
    for (; w.phase !== 'end' && months < 50; months++) {
      w.towns.concord.lean = 80;
      w.will = 90;
      w.armies.find((x) => x.side === 'us')!.at = 'concord';
      next(w);
    }
    expect(months).toBeLessThanOrEqual(36);
  });

  it('bounds what London can send on fair', () => {
    const w = atWar();
    for (let i = 0; i < 40 && w.phase === 'orders'; i++) { w.stores.coin = 40; next(w); const g = w.armies.find((x) => x.id === 'garrison'); if (g) expect(g.men).toBeLessThanOrEqual(6500); }
  });

  it('says where powder comes from', () => {
    const w = atWar();
    w.stores.powder = 0;
    const short = all(w).find((c) => c.blocked?.startsWith('Needs') && c.blocked.includes('powder'));
    expect(short!.blocked).toContain('Powder comes from powder mills');
  });

  it('can attack a force on the map, or says why not', () => {
    const w = atWar();
    newArmy(w, 'landing', 'The landing force', 'a British colonel', 900, 'plymouth', 75);
    const a = w.armies.find((x) => x.side === 'us')!;
    for (const at of ['cambridge', 'springfield'] as const) {
      a.at = at;
      const c = sim.choices(w, 'plymouth').find((x) => x.kind === 'attack' && x.army === a.id)!;
      expect(c).toBeTruthy();
      if (at === 'springfield') expect(c.blocked).toContain('along the roads in a turn');
    }
  });

  it('fights over three to five rounds, never breaking before the third', () => {
    const rounds: number[] = [];
    for (let seed = 1; seed <= 40; seed++) {
      let force = { men: 900, start: 900, spirit: 65, drill: 40, guns: 0, dug: false, powder: true };
      let them = { ...force };
      for (let n = 1; n <= 5; n++) {
        const r = fightRound(force, them, { cover: 0.2 }, 'volley', 'volley', n, ['Our men', 'The regulars'], () => (seed * n % 7) / 7);
        force = r.att;
        them = r.def;
        if (r.over) { rounds.push(n); break; }
      }
    }
    expect(rounds).toHaveLength(40);
    expect(Math.min(...rounds)).toBeGreaterThanOrEqual(3);
  });
});

describe('fewer orders, and they stand', () => {
  it('keeps a guard until the company is given something else', () => {
    const w = quiet();
    expect(sim.give(w, 'guard|cambridge|ward')).toBeNull();
    next(w);
    expect(w.armies.find((a) => a.id === 'ward')!.guarding).toBe(true);
    expect(w.orders.map((o) => o.key)).toContain('guard|cambridge|ward');
    expect(sim.give(w, 'drill|cambridge|ward')).toBeNull();
    expect(w.orders.map((o) => o.key)).not.toContain('guard|cambridge|ward');
    next(w);
    expect(w.armies.find((a) => a.id === 'ward')!.guarding).toBeUndefined();
    expect(w.orders).toEqual([]);
  });

  it('forecasts what actually arrives', () => {
    const w = quiet();
    for (let i = 0; i < 6; i++) {
      const before = w.stores.coin, shown = w.income.coin;
      sim.play(w);
      expect(w.stores.coin).toBe(Math.max(0, Math.min(99, before + shown)));
      answer(w);
    }
  });

  it('lends only when coin is short, and is repaid', () => {
    const w = quiet();
    const key = 'send|salem|hancock:money';
    expect(sim.give(w, key)).toBe('Only when your coin is under 6.');
    w.stores.coin = 2;
    const plain = w.income.coin;
    expect(sim.give(w, key)).toBeNull();
    next(w);
    expect(hid(w).debt).toBe(5);
    expect(w.income.coin).toBeLessThanOrEqual(plain - 1);
    for (let i = 0; i < 5; i++) next(w);
    expect(hid(w).debt).toBe(0);
  });

  it('does not tell a town that was ours all along that it came over', () => {
    const w = quiet();
    for (let i = 0; i < 6; i++) {
      next(w);
      expect(w.chronicle.join()).not.toContain('Boston came over');
    }
  });

  it('keeps a secret order with the agent who was given it', () => {
    const w = quiet();
    const key = all(w).find((c) => c.kind === 'sabotage' && !c.blocked)!;
    sim.give(w, key.key);
    expect(sim.choices(w, key.town!).find((c) => c.key === key.key)!.person).toBe(key.person);
  });
});

describe('secret work once being caught means the Castle', () => {
  it('says who would be taken, and the hint never risks Adams or Hancock or long odds', () => {
    const w = atWar();
    for (let i = 0; i < 12 && w.phase === 'orders'; i++) {
      const all = Object.keys(w.towns).flatMap((t) => sim.choices(w, t as keyof War['towns']));
      for (const c of all.filter((x) => (x.kind === 'spy' || x.kind === 'sabotage') && x.risk)) expect(c.risk).toContain(`${w.people[c.person!].name} is taken to the Castle`);
      for (let n = 0; n < 9; n++) {
        const h = sim.hint(w);
        if (!h) break;
        const c = (h.town ? sim.choices(w, h.town) : sim.abroad(w)).find((x) => x.key === h.key)!;
        if (c.kind === 'spy' || c.kind === 'sabotage') {
          expect(['adams', 'hancock']).not.toContain(c.person);
          expect(c.risk).toMatch(/in ten|in five|in four|in three/);
        }
        if (sim.give(w, c.key)) break;
      }
      next(w);
    }
  });
});

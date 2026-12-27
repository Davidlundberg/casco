import { describe, expect, it } from 'vitest';
import { sim } from '../../src/war/sim';
import { TOWN_IDS } from '../../src/war/sim/data';
import type { Choice } from '../../src/war/types';
import { fresh, must, next } from './fixture';
import { everything, open } from './war-bot';

const find = (list: Choice[], key: string): Choice => {
  const c = list.find((x) => x.key === key);
  if (!c) throw new Error(`no choice ${key}: ${list.map((x) => x.key).join(' ')}`);
  return c;
};

describe('orders', () => {
  it('has no cap, but each person acts once a turn', () => {
    const w = fresh();
    for (let i = 0; i < 60; i++) { const c = open(w)[0]; if (!c) break; must(sim.give(w, c.key)); }
    expect(w.orders.length).toBeGreaterThan(8);
    const people = everything(w).filter((c) => c.person);
    for (const c of people) expect(c.blocked, c.key).toBeTruthy();
    const q = w.orders.map((o) => o.key);
    expect(new Set(q).size).toBe(q.length);
  });

  it('lets each town start one building a turn, in three levels of rising price', () => {
    const w = fresh();
    const prices: number[] = [];
    for (let level = 1; level <= 3; level++) {
      const c = find(sim.choices(w, 'plymouth'), 'build|plymouth|wharf');
      prices.push(c.cost.coin!);
      must(sim.give(w, c.key));
      expect(find(sim.choices(w, 'plymouth'), 'build|plymouth|fishery').blocked).toBe('One building at a time here.');
      next(w);
      w.stores = { coin: 90, powder: 90, influence: 30 };
      expect(w.towns.plymouth.built).toEqual([{ id: 'wharf', name: 'wharf', level }]);
    }
    expect(prices[1]).toBeGreaterThan(prices[0]!);
    expect(prices[2]).toBeGreaterThan(prices[1]!);
    expect(sim.choices(w, 'plymouth').some((c) => c.key === 'build|plymouth|wharf')).toBe(false);
  });

  it('grows a town with its building, and never shrinks it', () => {
    const w = fresh();
    const size = w.towns.salem.size;
    for (const kind of ['wharf', 'wharf', 'fishery', 'shipyard', 'meeting']) {
      w.towns.salem.lean = 60;
      w.stores = { coin: 90, powder: 90, influence: 30 };
      must(sim.give(w, `build|salem|${kind}`));
      next(w);
    }
    expect(w.towns.salem.size).toBeGreaterThan(size);
    const big = w.towns.salem.size;
    w.towns.salem.built = [];
    next(w);
    expect(w.towns.salem.size).toBe(big);
  });

  it('keeps a town to its building places', () => {
    const w = fresh();
    w.towns.concord.built = ['powder', 'drill', 'storehouse', 'cellars'].map((id) => ({ id, name: id, level: 1 as const }));
    expect(find(sim.choices(w, 'concord'), 'build|concord|smithy').blocked).toBe('Every building place here is taken.');
    expect(find(sim.choices(w, 'concord'), 'build|concord|drill').blocked).toBeNull();
    for (const t of TOWN_IDS) expect(w.towns[t].places).toBeLessThanOrEqual(w.towns.boston.places);
  });

  it('refuses in words and takes nothing when it refuses', () => {
    const w = fresh();
    w.stores = { coin: 0, powder: 0, influence: 0 };
    expect(sim.give(w, 'build|plymouth|wharf')).toBe('Needs 5 coin.');
    expect(sim.give(w, 'build|plymouth|nothing')).toBe('There is no such order.');
    expect(w.orders).toEqual([]);
    for (const c of everything(w)) {
      expect(c.title, c.key).toBeTruthy();
      expect(c.does, c.key).toBeTruthy();
      expect(`${c.title}${c.does}${c.blocked ?? ''}`).not.toContain('—');
    }
  });

  it('gives back everything on undo', () => {
    const w = fresh();
    const before = JSON.stringify([w.stores, w.people, w.armies, w.orders]);
    for (const key of ['build|boston|press', 'raise|worcester|new-arnold', 'send|london|franklin:argue']) must(sim.give(w, key));
    for (const key of ['build|boston|press', 'raise|worcester|new-arnold', 'send|london|franklin:argue']) must(sim.undo(w, key));
    expect(JSON.stringify([w.stores, w.people, w.armies, w.orders])).toBe(before);
    expect(sim.undo(w, 'build|boston|press')).toBe('That order was not given.');
  });

  it('switches a standing choice that takes effect when the turn plays', () => {
    const w = fresh();
    const will = w.will;
    must(sim.policy(w, 'boycott'));
    expect(w.will).toBe(will);
    expect(w.policies.find((p) => p.id === 'boycott')!.on).toBe(true);
    const plain = fresh();
    w.will = plain.will = 60;
    for (let i = 0; i < 4; i++) { next(w); next(plain); }
    expect(w.will).toBeLessThan(plain.will);
    w.war = false;
    const calm = fresh();
    w.policies = calm.policies;
    Object.assign(w, calm);
    const t = w.temper;
    must(sim.policy(w, 'muster'));
    must(sim.policy(w, 'smuggle'));
    next(w);
    expect(w.temper).toBeGreaterThan(t);
  });

  it('nets income into the stores, whole numbers only', () => {
    const w = fresh();
    must(sim.give(w, 'build|plymouth|wharf'));
    next(w);
    for (const n of [...Object.values(w.stores), ...Object.values(w.income), w.temper, w.will, ...w.colonies.map((c) => c.lean)]) expect(Number.isInteger(n)).toBe(true);
    const coin = w.stores.coin, income = w.income.coin;
    next(w);
    expect(w.stores.coin).toBe(Math.min(99, coin + income));
  });
});

describe('people', () => {
  it('has Franklin in London, and his orders abroad', () => {
    const w = fresh();
    expect(w.people.franklin.where).toBe('In London');
    expect(sim.abroad(w).some((c) => c.person === 'franklin')).toBe(true);
    expect(TOWN_IDS.flatMap((t) => sim.choices(w, t)).some((c) => c.person === 'franklin')).toBe(false);
  });

  it('brings Washington only with war and a Congress', () => {
    const w = fresh();
    w.temper = 90;
    next(w);
    expect(w.people.washington.here).toBe(false);
    (w.hidden as { flags: string[] }).flags.push('congress');
    next(w);
    expect(w.people.washington.here).toBe(true);
    expect(sim.abroad(w).some((c) => c.key === 'send|congress|jadams')).toBe(true);
  });

  it('sends envoys to the nations, who answer for themselves and are never targets', () => {
    const w = fresh();
    for (let i = 0; i < 12; i++) {
      w.stores = { coin: 90, powder: 90, influence: 30 };
      for (const key of ['send|worcester|envoy:stockbridge', 'send|springfield|envoy:oneida', 'send|ticonderoga|envoy:mohawk']) sim.give(w, key);
      next(w);
    }
    expect(w.nations.find((n) => n.id === 'stockbridge')!.trade).toBe(true);
    expect(w.nations.find((n) => n.id === 'oneida')!.trade).toBe(true);
    for (const c of everything(w)) if (/Stockbridge|Oneida|Mohawk/.test(c.title)) expect(c.kind).toBe('send');
  });

  it('unmasks Church from a ring in Boston', () => {
    const w = fresh();
    while (w.when.month < 24) next(w);
    w.stores = { coin: 90, powder: 90, influence: 30 };
    expect(find(sim.choices(w, 'boston'), 'spy|boston|unmask').blocked).toMatch(/ring of eyes/);
    for (let i = 0; i < 20 && w.people.church.side === 'us'; i++) {
      w.stores = { coin: 90, powder: 90, influence: 30 };
      w.temper = 0;
      w.towns.boston.spy = true;
      for (const p of Object.values(w.people)) if (p.id === 'revere' || p.id === 'warren') p.held = false;
      sim.give(w, 'spy|boston|unmask');
      next(w);
    }
    expect(w.people.church).toMatchObject({ side: 'crown', held: true });
  });
});

describe('secret work', () => {
  const chance: Record<string, number> = {
    'One chance in ten': 0.1, 'One chance in five': 0.2, 'One chance in four': 0.25, 'One chance in three': 1 / 3, 'Two chances in five': 0.4, 'An even chance': 0.5,
  };

  it('states a chance that matches the real odds, and reports how it went', () => {
    let caught = 0, total = 0, stated = 0;
    for (let seed = 1; seed <= 1200; seed++) {
      const w = fresh(seed);
      w.people.church.side = 'crown';
      const c = find(sim.choices(w, 'salem'), 'sabotage|salem|cargo');
      stated = chance[c.risk!.replace(/ they are caught.*$/, '')]!;
      expect(stated).toBeGreaterThan(0);
      must(sim.give(w, c.key));
      const secret = sim.play(w).find((b) => b.kind === 'secret');
      expect(secret).toBeTruthy();
      total++;
      if (secret!.kind === 'secret' && !secret!.ok) caught++;
    }
    expect(Math.abs(caught / total - stated)).toBeLessThan(0.04);
  });

  it('is safer with a ring of eyes', () => {
    const w = fresh();
    const risk = (): number => chance[find(sim.choices(w, 'salem'), 'sabotage|salem|cargo').risk!.replace(/ they are caught.*$/, '')]!;
    const bare = risk();
    w.towns.salem.spy = true;
    expect(risk()).toBeLessThan(bare);
  });
});

describe('armies', () => {
  it('has at most four of ours, each acting once a turn', () => {
    const w = fresh();
    for (const [town, id] of [['worcester', 'arnold'], ['portsmouth', 'stark']] as const) {
      w.towns[town].lean = 80;
      w.stores = { coin: 90, powder: 90, influence: 30 };
      must(sim.give(w, `raise|${town}|new-${id}`));
      next(w);
    }
    expect(w.armies.filter((a) => a.side === 'us')).toHaveLength(4);
    w.stores = { coin: 90, powder: 90, influence: 30 };
    must(sim.give(w, 'drill|cambridge|ward'));
    expect(w.armies.find((a) => a.id === 'ward')!.spent).toBe(true);
    expect(find(sim.choices(w, 'cambridge'), 'raise|cambridge|ward').blocked).toBe('That army already has orders.');
    expect(sim.choices(w, 'concord').find((c) => c.key === 'march|concord|ward')!.blocked).toBe('That army already has orders.');
  });

  it('marches two roads in a season and one in a month', () => {
    const w = fresh();
    const far = (): boolean => sim.choices(w, 'salem').some((c) => c.key === 'march|salem|ward' && !c.blocked);
    expect(far()).toBe(true);
    w.temper = 90;
    next(w);
    expect(w.when.pace).toBe('month');
    w.armies.find((a) => a.id === 'ward')!.at = 'cambridge';
    expect(far()).toBe(false);
    expect(sim.choices(w, 'salem').find((c) => c.key === 'march|salem|ward')!.blocked).toBe("Too far. Ward's men can go one town along the roads in a turn.");
  });

  it('has companies at the start with useful things to do in peace', () => {
    const w = fresh();
    const kinds = sim.choices(w, 'cambridge').filter((c) => c.army === 'ward' && !c.blocked).map((c) => c.key.split('|')[0]);
    expect(kinds).toEqual(expect.arrayContaining(['guard', 'escort', 'drill', 'dig']));
    expect(sim.choices(w, 'concord').find((c) => c.key === 'march|concord|ward')!.does).toContain('At home they cost little.');
    expect(sim.choices(w, 'boston').find((c) => c.key === 'march|boston|ward')!.does).toContain('temper rises 3');
    const lean = w.towns.cambridge.lean;
    must(sim.give(w, 'guard|cambridge|ward'));
    next(w);
    expect(w.towns.cambridge.lean).toBeGreaterThan(lean);
  });

  it('makes secret work safer with an escort, and says so', () => {
    const w = fresh();
    must(sim.give(w, 'build|plymouth|meeting'));
    w.armies.find((a) => a.id === 'greene')!.at = 'salem';
    const risk = (): string => sim.choices(w, 'salem').find((c) => c.key === 'sabotage|salem|cargo')!.risk!;
    const before = risk();
    must(sim.give(w, 'escort|salem|greene'));
    expect(risk()).not.toBe(before);
  });

  it('sends people only as far as they can go, and says why', () => {
    const w = fresh();
    const c = sim.choices(w, 'portsmouth').find((x) => x.key === 'send|portsmouth|warren:speak')!;
    expect(c.blocked).toContain('Warren can go three towns along the roads');
    expect(sim.choices(w, 'portsmouth').find((x) => x.key === 'send|portsmouth|revere:ride')!.blocked).toBeNull();
    must(sim.give(w, 'send|salem|warren:speak'));
    next(w);
    expect(w.people.warren.at).toBe('salem');
    expect(sim.choices(w, 'portsmouth').find((x) => x.key === 'send|portsmouth|warren:speak')!.blocked).toBeNull();
  });

  it('shrinks an army that cannot be paid', () => {
    const w = fresh();
    const a = w.armies.find((x) => x.id === 'ward')!;
    a.men = 30000;
    w.stores.coin = 0;
    next(w);
    expect(a.men).toBeLessThan(30000);
    expect(w.news.length).toBe(0);
  });
});

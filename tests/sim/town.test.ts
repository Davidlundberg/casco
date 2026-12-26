import { describe, expect, it } from 'vitest';
import type { TownState } from '../../src/types';
import * as sim from '../../src/sim';
import { sim as api } from '../../src/sim';
import { FORCED_TIME } from '../../src/sim/balance';
import { EVENT_SCHEDULE } from '../../src/sim/events';

const rich = (s: TownState) => { s.res = { food: 999, timber: 999, coin: 999 }; return s; };
const finish = (s: TownState) => {
  for (const p of s.plots) if (p.building) p.building.progress = 1;
  s.stockade.progress = 1;
  sim.tickTown(s, 0.001);
};
const put = (s: TownState, plot: string, type: Parameters<typeof sim.build>[2]) => {
  rich(s);
  expect(sim.build(s, plot, type)).toBe(true);
  s.plots.find((p) => p.id === plot)!.building!.progress = 0.999999;
  sim.tickTown(s, 0.01);
};
const run = (s: TownState, seconds: number) => {
  for (let i = 0; i < seconds; i++) {
    if (s.pendingEvent) sim.choose(s, 0);
    sim.tickTown(s, 1);
  }
};

describe('town', () => {
  it('starts with one homestead, one named company and a little timber', () => {
    const s = api.newTown(5);
    expect(s.plots.filter((p) => p.building).map((p) => p.id)).toEqual(['g2']);
    expect(s.companies).toHaveLength(1);
    expect(s.companies[0]!.name).toMatch(/^Captain \w+'s Company$/);
    expect(s.res.timber).toBeGreaterThan(0);
    expect(sim.calendar(s)).toMatchObject({ year: 1754, season: 'spring', label: 'Spring 1754' });
  });
  it('varies captains by seed and keeps them distinct', () => {
    const first = new Set(Array.from({ length: 30 }, (_, i) => sim.newTown(i).companies[0]!.captain));
    expect(first.size).toBeGreaterThan(5);
    const s = sim.newTown(3);
    put(s, 'g1', 'homestead');
    put(s, 'g3', 'homestead');
    expect(new Set(s.companies.map((c) => c.captain)).size).toBe(3);
  });
  it('has something affordable within 20 seconds', () => {
    const s = sim.newTown(1);
    run(s, 20);
    expect(['f1', 'g1', 's1', 'w1'].some((p) => sim.options(s, p).some((o) => o.ok))).toBe(true);
  });
  it('runs 18 seasons to the forced raid in late summer 1758 and no further', () => {
    const s = sim.newTown(1);
    run(s, 2000);
    expect(s.time).toBeCloseTo(FORCED_TIME);
    expect(sim.calendar(s).label).toBe('Summer 1758');
    expect(sim.readiness(s).forced).toBe(true);
    expect(s.seenEvents).toEqual(EVENT_SCHEDULE.map((e) => e.id));
  });
  it('caps storage and shore buildings raise the cap', () => {
    const s = sim.newTown(1);
    const before = sim.capacity(s);
    put(s, 'w1', 'cooperage');
    expect(sim.capacity(s)).toBeGreaterThan(before);
    rich(s);
    sim.tickTown(s, 1);
    expect(s.res.food).toBe(sim.capacity(s));
  });
  it('refuses double builds, wrong plots and over the limit', () => {
    const s = rich(sim.newTown(1));
    expect(sim.build(s, 'g2', 'smithy')).toBe(false);
    expect(sim.build(s, 'f1', 'smithy')).toBe(false);
    expect(sim.build(s, 'nope', 'smithy')).toBe(false);
    put(s, 'g1', 'smithy');
    rich(s);
    expect(sim.build(s, 'g3', 'smithy')).toBe(false);
    expect(sim.options(s, 'g3').find((o) => o.type === 'smithy')!.why).toBe('Already built');
    expect(sim.options(s, 'g1')).toEqual([]);
  });
  it('squeezes the green: five plots, more wishes than room', () => {
    const s = sim.newTown(1);
    for (const [p, t] of [['g1', 'meetinghouse'], ['g3', 'homestead'], ['g4', 'homestead'], ['g5', 'smithy']] as const) put(s, p, t);
    rich(s);
    for (const p of s.plots.filter((x) => x.id.startsWith('g'))) expect(sim.options(s, p.id)).toEqual([]);
    expect(s.companies).toHaveLength(3);
  });
  it('gives no income or effect while in scaffolding', () => {
    const s = rich(sim.newTown(1));
    const before = sim.income(s).food;
    sim.build(s, 'f1', 'corn');
    expect(sim.income(s).food).toBe(before);
    const done = [];
    for (let i = 0; i < 20; i++) done.push(...sim.tickTown(s, 1));
    expect(done).toEqual(['f1']);
    expect(sim.income(s).food).toBeGreaterThan(before);
  });
  it('upgrades once, and the company keeps serving meanwhile', () => {
    const s = rich(sim.newTown(1));
    expect(sim.upgrade(s, 'g2')).toBe(true);
    expect(sim.upgrade(s, 'g2')).toBe(false);
    expect(s.companies).toHaveLength(1);
    const small = sim.newBattle(rich(sim.newTown(1)), {}).companies[0]!.men;
    finish(s);
    expect(sim.newBattle(s, {}).companies[0]!.men).toBeGreaterThan(small);
    expect(sim.upgradeInfo(s, 'g2')).toBeNull();
  });
  it('pulls down for half, but never the last homestead', () => {
    const s = rich(sim.newTown(1));
    expect(sim.pullDown(s, 'g2')).toBe(false);
    put(s, 'g1', 'homestead');
    const kept = s.companies[1]!;
    expect(s.companies).toHaveLength(2);
    s.res.timber = 0;
    expect(sim.pullDown(s, 'g2')).toBe(true);
    expect(s.res.timber).toBeCloseTo(sim.BUILDINGS.homestead.levels[1].cost.timber! / 2);
    expect(s.companies).toEqual([kept]);
    expect(sim.pullDown(s, 'g1')).toBe(false);
    expect(sim.pullDown(s, 'g3')).toBe(false);
  });
  it('raises the stockade in two levels', () => {
    const s = rich(sim.newTown(1));
    expect(sim.raiseStockade(s)).toBe(true);
    expect(sim.raiseStockade(s)).toBe(false);
    finish(s);
    rich(s);
    expect(sim.stockadeInfo(s)!.level).toBe(2);
    expect(sim.raiseStockade(s)).toBe(true);
    finish(s);
    expect(sim.stockadeInfo(s)).toBeNull();
  });
  it('can raise the stockade as the very first thing, and after the meetinghouse too', () => {
    const s = sim.newTown(1);
    expect(sim.orderWork(s, { at: 'stockade', type: null })).toBe('started');
    const t = sim.newTown(1);
    expect(sim.orderWork(t, { at: 'g1', type: 'meetinghouse' })).toBe('started');
    expect(sim.orderWork(t, { at: 'stockade', type: null })).toBe('started');
  });
  it('takes an order it cannot pay for yet and starts it by itself, also after a reload', () => {
    const s = sim.newTown(1);
    s.res = { food: 0, timber: 0, coin: 0 };
    expect(sim.orderWork(s, { at: 'stockade', type: null })).toBe('waiting');
    expect(s.stockade.level).toBe(0);
    const t = sim.load(sim.save(s))!;
    run(t, 150);
    expect(t.stockade.level).toBe(1);
    expect(t.orders).toEqual([]);
  });
  it('drops an order that can no longer be done, and one that is called off', () => {
    const s = sim.newTown(1);
    s.res = { food: 0, timber: 0, coin: 0 };
    sim.orderWork(s, { at: 'g1', type: 'smithy' });
    sim.orderWork(s, { at: 'stockade', type: null });
    expect(s.orders!.map((o) => o.at)).toEqual(['stockade', 'g1']);
    expect(sim.orderWork(s, { at: 'g3', type: 'smithy' })).toBe(false);
    sim.cancelWork(s, 'stockade');
    s.plots.find((p) => p.id === 'g1')!.building = { type: 'muster', level: 1, progress: 1, damaged: false };
    sim.tickTown(s, 1);
    expect(s.orders).toEqual([]);
  });
  it('needs meetinghouse, stockade and two companies to call the muster', () => {
    const s = sim.newTown(1);
    expect(sim.readiness(s).ok).toBe(false);
    put(s, 'g1', 'meetinghouse');
    put(s, 'g3', 'homestead');
    rich(s);
    sim.raiseStockade(s);
    finish(s);
    expect(sim.readiness(s)).toMatchObject({ ok: true, forced: false });
  });
  it('grows the raid with time and shrinks it with a truckhouse', () => {
    const s = sim.newTown(1);
    const early = sim.battleMods(s).raidScale;
    s.seenEvents = Object.keys(sim.EVENTS);
    s.time = 900;
    const late = sim.battleMods(s).raidScale;
    expect(late).toBeGreaterThan(early);
    put(s, 'g1', 'truckhouse');
    expect(sim.battleMods(s).raidScale).toBeLessThan(late);
  });
  it('pauses on an event and applies the stated choice', () => {
    const s = sim.newTown(1);
    for (let i = 0; i < 200 && !s.pendingEvent; i++) sim.tickTown(s, 1);
    expect(s.pendingEvent).toBe('masts');
    const t = s.time, coin = s.res.coin, inc = sim.income(s).timber;
    sim.tickTown(s, 5);
    expect(s.time).toBe(t);
    sim.choose(s, 0);
    expect(s.res.coin).toBeCloseTo(coin + 35);
    expect(sim.income(s).timber).toBe(inc - 1);
    expect(s.pendingEvent).toBeNull();
    sim.choose(s, 1);
    expect(s.seenEvents).toEqual(['masts']);
  });
  it('keeps every event short, plain and two-sided', () => {
    expect(Object.keys(sim.EVENTS).length).toBeGreaterThanOrEqual(6);
    for (const e of Object.values(sim.EVENTS)) {
      expect(e.body.split(/\s+/).length).toBeLessThan(55);
      expect(JSON.stringify(e)).not.toMatch(/—|savage|hostile/i);
      expect(e.choices).toHaveLength(2);
    }
  });
  it('clamps dt spikes and ignores junk dt', () => {
    const s = sim.newTown(1);
    sim.tickTown(s, 1e9);
    expect(s.time).toBeLessThanOrEqual(5);
    const t = s.time;
    sim.tickTown(s, NaN);
    sim.tickTown(s, -3);
    expect(s.time).toBe(t);
  });
  it('is deterministic', () => {
    const go = () => { const s = sim.newTown(9); run(s, 500); return sim.save(s); };
    expect(go()).toBe(go());
  });
});

describe('save', () => {
  it('round trips', () => {
    const s = sim.newTown(4);
    run(s, 300);
    expect(sim.load(sim.save(s))).toEqual(s);
  });
  it('returns null on junk and corrupt data without throwing', () => {
    const good = sim.save(sim.newTown(1));
    const bad = ['', 'x', 'null', '[]', '{}', '42', good.slice(0, 40)];
    const mutate = (f: (d: any) => void) => { const d = JSON.parse(good); f(d); bad.push(JSON.stringify(d)); };
    mutate((d) => { d.version = 2; });
    mutate((d) => { d.res.food = 'lots'; });
    mutate((d) => { d.plots.pop(); });
    mutate((d) => { d.plots[0] = null; });
    mutate((d) => { d.plots[1].building.type = 'castle'; });
    mutate((d) => { d.plots[1].building.type = 'constructor'; });
    mutate((d) => { d.companies = [null]; });
    mutate((d) => { d.flags = { raid: 'x' }; });
    mutate((d) => { d.phase = 'lost'; });
    for (const j of bad) expect(sim.load(j)).toBeNull();
  });
  it('reopens an interrupted raid as a growing town', () => {
    const s = sim.newTown(1);
    sim.newBattle(s, {});
    expect(sim.load(sim.save(s))!.phase).toBe('growing');
  });
});

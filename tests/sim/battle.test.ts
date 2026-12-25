import { describe, expect, it } from 'vitest';
import type { BattleEvent, BattleState, Order } from '../../src/types';
import * as sim from '../../src/sim';
import { judge } from '../../src/sim/battle';
import { clone, defaultPlacement, fight, playTown } from './bots';

const town = () => playTown(3, 'military').s;
const start = () => { const s = clone(town()); return { s, b: sim.newBattle(s, defaultPlacement(s)) }; };
const advance = (b: BattleState, seconds: number) => {
  const seen: BattleEvent[] = [];
  for (let i = 0; i < seconds * 10; i++) { sim.tickBattle(b, 0.1); seen.push(...b.events.splice(0)); }
  return seen;
};

describe('battle', () => {
  it('sends 3 to 6 bands in 3 waves with marines only at the end', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const s = sim.newTown(seed);
      s.time = seed * 50;
      const b = sim.newBattle(s, {});
      const waveOf = (x: unknown) => (x as { wave: number }).wave;
      expect(b.bands.length).toBeGreaterThanOrEqual(3);
      expect(b.bands.length).toBeLessThanOrEqual(6);
      expect(b.waves).toBe(3);
      expect(b.bands.filter((x) => x.kind === 'marine').every((x) => waveOf(x) === 2)).toBe(true);
    }
  });
  it('marks the town as under raid and freezes it', () => {
    const { s } = start();
    const t = s.time;
    sim.tickTown(s, 1);
    expect(s.time).toBe(t);
    expect(sim.options(s, 'f2').every((o) => !o.ok)).toBe(true);
  });
  it('holds fire until the enemy is on top, then releases', () => {
    const { b } = start();
    for (const c of b.companies) expect(sim.order(b, c.id, 'hold')).toBe(true);
    for (let i = 0; i < 4000 && !b.over; i++) {
      sim.tickBattle(b, 0.1);
      for (const e of b.events.splice(0)) {
        if (e.t !== 'fire' || e.side !== 'town') continue;
        const u = b.companies.find((c) => c.id === e.from)!;
        const r = b.bands.find((x) => x.id === e.to)!;
        expect(Math.hypot(u.x - r.x, u.z - r.z)).toBeLessThan(9);
        return;
      }
    }
    throw new Error('never released');
  });
  it('reports a volley quality equal to the real hit rate', () => {
    const { b } = start();
    advance(b, 40);
    const c = b.companies[0]!;
    c.loaded = 1;
    const q = sim.volleyQuality(b, c.id);
    expect(q).toBeGreaterThan(0);
    let shots = 0, hits = 0;
    for (let i = 0; i < 3000; i++) {
      const copy = structuredClone(b);
      copy.rng = i * 7919;
      for (const x of copy.bands) x.men = x.maxMen = 999;
      expect(sim.order(copy, c.id, 'volley')).toBe(true);
      shots += c.men;
      for (const e of copy.events) if (e.t === 'fall') hits += e.count;
    }
    expect(Math.abs(hits / shots - q)).toBeLessThan(0.01);
  });
  it('shoots far better close than far', () => {
    const { b } = start();
    advance(b, 10);
    const c = b.companies[0]!;
    const r = b.bands.find((x) => x.status === 'advancing')!;
    r.x = c.x; r.z = c.z - 30; r.lane = c.lane;
    const far = sim.volleyQuality(b, c.id);
    r.z = c.z - 8;
    expect(sim.volleyQuality(b, c.id)).toBeGreaterThan(far * 4);
  });
  it('wins a charge on a shaken band and loses on a loaded steady one', () => {
    const tryCharge = (resolve: number) => {
      const { b } = start();
      advance(b, 10);
      const c = b.companies[0]!;
      const r = b.bands.find((x) => x.status === 'advancing')!;
      r.lane = c.lane; r.x = c.x; r.z = c.z - 10; r.resolve = resolve; r.loaded = 1;
      (r as { status: string }).status = 'cover';
      (r as unknown as { timer: number }).timer = 99;
      r.z = c.z - 1.5;
      const men = r.men;
      expect(sim.order(b, c.id, 'charge')).toBe(true);
      sim.tickBattle(b, 0.1);
      return { lostBand: men - r.men, company: c.resolve };
    };
    const shaken = tryCharge(40);
    const steady = tryCharge(100);
    expect(shaken.lostBand).toBeGreaterThan(steady.lostBand);
    expect(steady.company).toBeLessThan(shaken.company);
  });
  it('falls back, recovers and advances again', () => {
    const { b } = start();
    const c = b.companies[0]!;
    c.resolve = 40;
    const z = c.z;
    expect(sim.order(b, c.id, 'fallback')).toBe(true);
    expect(sim.order(b, c.id, 'fallback')).toBe(false);
    expect(sim.canOrder(b, c.id, 'volley').ok).toBe(false);
    advance(b, 25);
    expect(c.z).toBeGreaterThan(z);
    expect(c.status).toBe('line');
    expect(c.resolve).toBeGreaterThan(60);
    expect(sim.order(b, c.id, 'advance')).toBe(true);
    advance(b, 25);
    expect(c.z).toBeCloseTo(z);
  });
  it('survives order spam and dt spikes', () => {
    const { b } = start();
    const orders: Order[] = ['hold', 'volley', 'charge', 'fallback', 'advance'];
    for (let i = 0; i < 6000 && !b.over; i++) {
      for (const c of b.companies) sim.order(b, c.id, orders[(i * 7 + c.id.length) % 5]!);
      const before = b.time;
      sim.tickBattle(b, i % 9 === 0 ? 1e6 : 0.1);
      expect(b.time - before).toBeLessThanOrEqual(0.61);
      for (const u of [...b.companies, ...b.bands]) {
        expect(Number.isFinite(u.x + u.z + u.resolve + u.men)).toBe(true);
        expect(u.men).toBeGreaterThanOrEqual(0);
      }
      b.events.length = 0;
    }
    expect(b.over).not.toBeNull();
    expect(sim.order(b, b.companies[0]!.id, 'hold')).toBe(false);
    expect(sim.order(b, 'nobody', 'volley')).toBe(false);
  });
  it('settles ties: fires beat the retreat, the retreat beats broken companies', () => {
    const tie = (burned: number) => {
      const { b } = start();
      for (const c of b.companies) c.status = 'broken';
      for (const r of b.bands) r.status = 'gone';
      b.burned = ['g1', 'g2', 'g3'].slice(0, burned);
      judge(b);
      return b.over!.won;
    };
    expect(tie(3)).toBe(false);
    expect(tie(2)).toBe(true);
  });
  it('is deterministic whatever the frame size', () => {
    const a = fight(clone(town()), 'sensible');
    const b = fight(clone(town()), 'sensible');
    expect(a).toEqual(b);
    const x = start().b, y = start().b;
    for (let i = 0; i < 600; i++) sim.tickBattle(x, 0.1);
    for (let i = 0; i < 1200; i++) sim.tickBattle(y, 0.05);
    expect(y.bands.map((r) => [r.men, r.x])).toEqual(x.bands.map((r) => [r.men, r.x]));
  });
  it('after a win: veterans, victory, town carries on', () => {
    const { s, b } = start();
    for (const r of b.bands) r.status = 'gone';
    judge(b);
    sim.finishBattle(s, b);
    sim.finishBattle(s, b);
    expect(s.phase).toBe('won');
    expect(s.companies.every((c) => c.veteran === 1)).toBe(true);
  });
  it('after a loss: damage stays, a season wait, no bigger raid, repair works', () => {
    const { s, b } = start();
    const hit = s.plots.filter((p) => p.building).slice(0, 3).map((p) => p.id);
    b.burned = hit;
    judge(b);
    expect(b.over!.won).toBe(false);
    const scale = b.mods.raidScale;
    sim.finishBattle(s, b);
    expect(s).toMatchObject({ phase: 'growing', raidsLost: 1 });
    expect(s.plots.filter((p) => p.building?.damaged).map((p) => p.id)).toEqual(hit);
    expect(sim.readiness(s)).toMatchObject({ ok: false, forced: false });
    for (let i = 0; i < 70; i++) { if (s.pendingEvent) sim.choose(s, 0); sim.tickTown(s, 1); }
    s.res = { food: 500, timber: 500, coin: 500 };
    for (const id of hit) expect(sim.repair(s, id)).toBe(true);
    expect(sim.repair(s, hit[0]!)).toBe(false);
    expect(sim.readiness(s).ok).toBe(true);
    expect(sim.battleMods(s).raidScale).toBeLessThanOrEqual(scale);
    expect(s.companies).toHaveLength(b.companies.length);
  });
});

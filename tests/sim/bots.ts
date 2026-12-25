import type { BattleState, BuildingType, Order, Placement, Res, TownState } from '../../src/types';
import * as sim from '../../src/sim';
import { targetOf } from '../../src/sim/battle';
import { hash01 } from '../../src/sim/rng';
import { PLOTS } from '../../src/layout';

export type Strategy = 'economy' | 'military' | 'trade';
export type Skill = 'idle' | 'sensible' | 'expert';

type Step = [BuildingType | 'stockade', 'build' | 'up'];
const b = (t: Step[0]): Step => [t, 'build'];
const u = (t: Step[0]): Step => [t, 'up'];
export const PLANS: Record<Strategy, Step[]> = {
  economy: [b('corn'), b('sawmill'), b('wharf'), b('homestead'), b('meetinghouse'), b('flakes'), u('sawmill'), b('stockade'),
    b('homestead'), u('corn'), b('cattle'), b('smithy'), u('wharf'), u('homestead'), u('flakes'), u('cattle'), u('smithy'), u('stockade'),
    u('homestead'), u('meetinghouse'), u('homestead')],
  military: [b('corn'), b('homestead'), b('sawmill'), b('meetinghouse'), b('muster'), b('stockade'), b('flakes'),
    b('homestead'), b('cattle'), u('muster'), b('wharf'), u('homestead'), u('stockade'), u('homestead'),
    u('sawmill'), u('meetinghouse'), u('corn'), u('homestead'), u('flakes'), u('wharf'), u('cattle')],
  trade: [b('truckhouse'), b('corn'), b('wharf'), b('homestead'), b('sawmill'), b('meetinghouse'), b('cooperage'), b('stockade'),
    u('truckhouse'), b('garrison'), b('cattle'), u('wharf'), u('homestead'), u('cooperage'), u('garrison'), u('sawmill'),
    u('homestead'), u('stockade'), u('corn'), u('meetinghouse')],
};

export interface TownRun {
  s: TownState; decisions: number; firstAt: number; atCap: Record<Res, number>; musterAt: number;
}

function tryStep(s: TownState, [type, kind]: Step, done: Map<string, number>): 'done' | 'skip' | 'wait' {
  if (type === 'stockade') {
    const info = sim.stockadeInfo(s);
    if (!info) return 'skip';
    return sim.raiseStockade(s) ? 'done' : 'wait';
  }
  if (kind === 'build') {
    const plot = s.plots.find((p) => !p.building && PLOTS.find((q) => q.id === p.id)!.kind === sim.BUILDINGS[type].kind);
    if (!plot || s.plots.filter((p) => p.building?.type === type).length >= sim.BUILDINGS[type].max) return 'skip';
    return sim.build(s, plot.id, type) ? 'done' : 'wait';
  }
  const plots = s.plots.filter((p) => p.building?.type === type && p.building.level === 1);
  if (!plots.length) return 'skip';
  done.set(type, 1);
  return sim.upgrade(s, plots[0]!.id) ? 'done' : 'wait';
}

/** plays the town to the muster: called at musterAt (or forced) once ready */
export function playTown(seed: number, strategy: Strategy, callAt?: number): TownRun {
  const s = sim.newTown(seed);
  const plan = [...PLANS[strategy]];
  const atCap = { food: 0, timber: 0, coin: 0 };
  let decisions = 0, firstAt = -1, ticks = 0;
  const musterAt = callAt ?? 780 + Math.floor(hash01(seed, 3) * 270);
  for (let guard = 0; guard < 3000; guard++) {
    const ready = sim.readiness(s);
    if (ready.forced || (ready.ok && s.time >= musterAt)) break;
    if (s.pendingEvent) {
      // trade towns keep the door open; the others choose by the seed
      const n = s.seenEvents.length;
      const c = strategy === 'trade' && (s.pendingEvent === 'penobscot' || s.pendingEvent === 'phips') ? 0
        : hash01(seed, 20 + n) < 0.5 ? 0 : 1;
      sim.choose(s, c);
      continue;
    }
    sim.tickTown(s, 1);
    ticks++;
    while (plan.length) {
      const r = tryStep(s, plan[0]!, new Map());
      if (r === 'wait') break;
      plan.shift();
      if (r === 'done') { decisions++; if (firstAt < 0) firstAt = s.time; }
    }
    const cap = sim.capacity(s);
    for (const k of ['food', 'timber', 'coin'] as const) if (s.res[k] >= cap - 0.01) atCap[k]++;
  }
  for (const k of ['food', 'timber', 'coin'] as const) atCap[k] /= Math.max(1, ticks);
  return { s, decisions, firstAt, atCap, musterAt: s.time };
}

export function defaultPlacement(s: TownState): Placement {
  const lanes = ['road', 'wall', 'woods'] as const;
  return Object.fromEntries(s.companies.map((c, i) => [c.id, lanes[i % 3]!]));
}

export const SKILL = {
  sensible: { react: 1.5, volley: 0.14, charge: 40, fall: 30, back: 75, near: 0 },
  expert: { react: 0.3, volley: 0.1, charge: 40, fall: 30, back: 90, near: 16 },
};

export function act(bs: BattleState, skill: 'sensible' | 'expert'): void {
  const k = SKILL[skill];
  const tryOrder = (id: string, o: Order) => sim.order(bs, id, o);
  for (const c of bs.companies) {
    if (c.status === 'broken' || c.status === 'charging') continue;
    const r = bs.bands.find((x) => x.id === targetOf(bs, c.id));
    if (!c.holding) tryOrder(c.id, 'hold');
    const d = r ? Math.hypot(r.x - c.x, r.z - c.z) : Infinity;
    const q = sim.volleyQuality(bs, c.id);
    // an expert gets a good shot away before pulling back, and fires at a band about to break
    if (skill === 'expert' && r && c.loaded >= 1 && c.status === 'line' && (r.resolve < 45 ? q >= 0.08 : false)) tryOrder(c.id, 'volley');
    if (c.post === 'forward' && c.resolve < k.fall) { tryOrder(c.id, 'fallback'); continue; }
    if (c.post === 'rear' && c.resolve > k.back) { tryOrder(c.id, 'advance'); continue; }
    if (!r || c.status !== 'line') continue;
    const wavering = r.resolve < k.charge;
    const reloading = skill === 'expert' && r.loaded < 0.4 && r.men < c.men * 0.7;
    if ((wavering || reloading) && c.resolve > 45 && d < 22 && r.lane === c.lane && c.loaded < 0.7) { tryOrder(c.id, 'charge'); continue; }
    if (c.loaded >= 1) {
      // a band coming on is worth waiting for
      const coming = skill === 'expert' && (r.status === 'assault' || r.status === 'advancing') && d > k.near && r.lane === c.lane;
      if (!coming && q >= k.volley) tryOrder(c.id, 'volley');
    }
  }
}

export function fight(s: TownState, skill: Skill, placement = defaultPlacement(s)): BattleState {
  const bs = sim.newBattle(s, placement);
  let since = 99;
  const react = skill === 'idle' ? 0 : SKILL[skill].react;
  for (let i = 0; i < 6000 && !bs.over; i++) {
    if (skill !== 'idle' && since >= react) { act(bs, skill); since = 0; }
    sim.tickBattle(bs, 0.1);
    bs.events.length = 0;
    since += 0.1;
  }
  return bs;
}

export const clone = (s: TownState): TownState => sim.load(sim.save(s))!;

const median = (a: number[]) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)] ?? 0;

export function report(seeds: number) {
  const out: Record<string, unknown> = {};
  const wins: Record<string, number> = {};
  const lengths: Record<string, number[]> = { idle: [], sensible: [], expert: [] };
  for (const st of ['economy', 'military', 'trade'] as const) {
    let decisions = 0, first = 0, minutes = 0, scale = 0, comps = 0;
    const cap = { food: 0, timber: 0, coin: 0 };
    for (let seed = 1; seed <= seeds; seed++) {
      const run = playTown(seed, st);
      decisions += run.decisions; first = Math.max(first, run.firstAt); minutes += run.musterAt / 60;
      scale += sim.raidScale(run.s); comps += run.s.companies.length;
      for (const k of ['food', 'timber', 'coin'] as const) cap[k] += run.atCap[k] / seeds;
      for (const skill of ['idle', 'sensible', 'expert'] as const) {
        const bs = fight(clone(run.s), skill);
        lengths[skill]!.push(bs.time);
        if (bs.over?.won) wins[`${st}/${skill}`] = (wins[`${st}/${skill}`] ?? 0) + 1;
      }
    }
    out[st] = {
      secPerDecision: +((minutes * 60) / decisions).toFixed(1), firstAt: first, scale: +(scale / seeds).toFixed(2),
      companies: +(comps / seeds).toFixed(2), atCap: cap,
      idle: (wins[`${st}/idle`] ?? 0) / seeds, sensible: (wins[`${st}/sensible`] ?? 0) / seeds, expert: (wins[`${st}/expert`] ?? 0) / seeds,
    };
  }
  out.medianLength = { idle: median(lengths.idle!), sensible: median(lengths.sensible!), expert: median(lengths.expert!) };
  return out;
}

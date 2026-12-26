// What the village offers, in what order, and what to do next. Pure: no DOM, no world.
import { PLOTS } from '../layout';
import type { BuildingType, Cost, Level, PlotKind, SimApi, TownState } from '../types';
import { RES } from './words';

export type RepairCost = (type: BuildingType, level: Level) => Cost;
export type BuildKey = BuildingType | 'stockade';
/** where a tap leads: a tray with a tile picked, or the muster */
export type Target = { open: 'build' | 'improve'; key?: string } | { open: 'muster' };
export interface Goal { text: string; to: Target }

export interface BuildTile { key: BuildKey; plot: string | null; cost: Cost; affordable: boolean; needed: boolean }
export type Standing = 'burned' | 'upgrade' | 'building' | 'done';
export interface ImproveTile { key: string; type: BuildingType | 'stockade'; level: Level; state: Standing; cost: Cost | null; affordable: boolean; progress: number }

const can = (s: TownState, c: Cost) => RES.every((r) => s.res[r] + 1e-9 >= (c[r] ?? 0));
const count = (s: TownState, t: BuildingType) => s.plots.filter((p) => p.building?.type === t).length;

/** the ground the game builds on: the first free plot of the right kind that nothing is ordered for */
export function freePlot(s: TownState, kind: PlotKind): string | null {
  return s.plots.find((p) => !p.building && !s.orders?.some((o) => o.at === p.id) && PLOTS.find((q) => q.id === p.id)?.kind === kind)?.id ?? null;
}

/** does the muster still wait on something of this kind that has not been started? */
export function needed(s: TownState, key: BuildKey): boolean {
  if (s.phase === 'won') return false;
  if (key === 'stockade') return s.stockade.level === 0;
  if (key === 'meetinghouse') return count(s, key) === 0;
  return key === 'homestead' && count(s, key) < 2;
}
const NEEDS: BuildKey[] = ['meetinghouse', 'stockade', 'homestead'];

/** Everything that can still be raised: what the muster needs, then what can be paid for, then the rest, then what has no ground. */
export function buildTiles(sim: SimApi, s: TownState): BuildTile[] {
  const out: BuildTile[] = [];
  for (const def of Object.values(sim.BUILDINGS)) {
    if (count(s, def.type) >= def.max) continue;
    const plot = s.orders?.find((o) => o.type === def.type)?.at ?? freePlot(s, def.kind);
    const cost = def.levels[1].cost;
    out.push({ key: def.type, plot, cost, affordable: !!plot && can(s, cost), needed: needed(s, def.type) });
  }
  const wall = s.stockade.level === 0 ? sim.stockadeInfo(s) : null;
  if (wall) out.push({ key: 'stockade', plot: 'stockade', cost: wall.cost, affordable: can(s, wall.cost), needed: needed(s, 'stockade') });
  const rank = (t: BuildTile) => (t.needed ? NEEDS.indexOf(t.key) : !t.plot ? 30 : t.affordable ? 10 : 20);
  return out.sort((a, b) => rank(a) - rank(b));
}

/** Everything standing: burned first, then improvements that can be paid for, other improvements, work in hand, and the finished. */
export function improveTiles(sim: SimApi, s: TownState, repairCost?: RepairCost): ImproveTile[] {
  const out: ImproveTile[] = [];
  for (const p of s.plots) {
    const b = p.building;
    if (!b) continue;
    const tile = { key: p.id, type: b.type, level: b.level, progress: b.progress };
    if (b.damaged) {
      const cost = repairCost?.(b.type, b.level) ?? null;
      out.push({ ...tile, state: 'burned', cost, affordable: !cost || can(s, cost) });
    } else if (b.progress < 1) out.push({ ...tile, state: 'building', cost: null, affordable: false });
    else {
      const up = sim.upgradeInfo(s, p.id);
      out.push(up ? { ...tile, state: 'upgrade', cost: up.cost, affordable: can(s, up.cost) } : { ...tile, state: 'done', cost: null, affordable: false });
    }
  }
  const { level, progress } = s.stockade;
  if (level > 0) {
    const tile = { key: 'stockade', type: 'stockade' as const, level: level as Level, progress };
    const up = progress < 1 ? null : sim.stockadeInfo(s);
    out.push(progress < 1 ? { ...tile, state: 'building', cost: null, affordable: false }
      : up ? { ...tile, state: 'upgrade', cost: up.cost, affordable: can(s, up.cost) } : { ...tile, state: 'done', cost: null, affordable: false });
  }
  const rank = (t: ImproveTile) => (t.state === 'burned' ? 0 : t.state === 'upgrade' ? (t.affordable ? 1 : 2) : t.state === 'building' ? 3 : 4);
  return out.sort((a, b) => rank(a) - rank(b));
}

/** how many things on each tray could be done this moment */
export function affordableNow(sim: SimApi, s: TownState, repairCost?: RepairCost) {
  return {
    build: buildTiles(sim, s).filter((t) => t.affordable).length,
    improve: improveTiles(sim, s, repairCost).filter((t) => t.affordable).length,
  };
}

/** "12 more timber and 3 more coin", or nothing */
export function stillShort(s: TownState, cost: Cost): string {
  return RES.filter((r) => (cost[r] ?? 0) > s.res[r] + 1e-6).map((r) => `${Math.ceil(cost[r]! - s.res[r])} more ${r}`).join(' and ');
}

interface Step extends Goal { waiting?: boolean; blocked?: boolean }
const sentence = (s: TownState, text: string, cost: Cost | null) => {
  return cost && stillShort(s, cost) ? `${text} ${stillShort(s, cost)}.` : text;
};

/** the one thing to do about an unmet need of the muster; null if there is nothing to tap */
export function stepFor(sim: SimApi, s: TownState, need: string, repairCost?: RepairCost): Step | null {
  const nameOf = (type: BuildingType, level: Level) => sim.BUILDINGS[type].levels[level].name.toLowerCase();
  const repair = (p: TownState['plots'][number]): Step => {
    const b = p.building!;
    return { text: sentence(s, `Repair the ${nameOf(b.type, b.level)}.`, repairCost?.(b.type, b.level) ?? null), to: { open: 'improve', key: p.id } };
  };
  const raise = (key: BuildKey, text: string): Step => {
    const tile = buildTiles(sim, s).find((t) => t.key === key);
    if (tile?.plot && s.orders?.some((o) => o.at === tile.plot)) return { text: `The ${key === 'homestead' ? 'second homestead' : key} is ordered. ${stillShort(s, tile.cost) || 'It starts next'}${stillShort(s, tile.cost) ? ' to come' : ''}.`, to: { open: 'build', key }, waiting: true };
    if (tile?.plot) return { text: sentence(s, text, tile.cost), to: { open: 'build', key } };
    // no ground left: point at something the village can spare
    const spare = s.plots.find((p) => p.building && !['homestead', 'meetinghouse'].includes(p.building.type)
      && PLOTS.find((q) => q.id === p.id)?.kind === 'green');
    return { text: 'No open ground. Pull something down.', to: { open: 'improve', key: spare?.id }, blocked: true };
  };
  if (need === 'A meetinghouse') {
    const at = s.plots.find((p) => p.building?.type === 'meetinghouse');
    if (!at) return raise('meetinghouse', 'Build the meetinghouse.');
    return at.building!.damaged ? repair(at) : { text: 'The meetinghouse is going up.', to: { open: 'improve', key: at.id }, waiting: true };
  }
  if (need === 'A stockade') {
    if (s.stockade.level === 0) return raise('stockade', 'Build the stockade.');
    return { text: 'The stockade is going up.', to: { open: 'improve', key: 'stockade' }, waiting: true };
  }
  if (need === 'Two companies') {
    if (count(s, 'homestead') < 2) return raise('homestead', 'Build a second homestead.');
    const rising = s.plots.find((p) => p.building?.type === 'homestead' && p.building.progress < 1);
    return { text: 'A second homestead is going up.', to: { open: 'improve', key: rising?.id }, waiting: true };
  }
  const burned = s.plots.find((p) => p.building?.damaged);
  return burned ? repair(burned) : { text: 'Wait a season before the muster.', to: { open: 'improve' }, waiting: true };
}

/** what the ribbon says, and where a tap on it leads */
export function goalFor(sim: SimApi, s: TownState, repairCost?: RepairCost): Goal {
  if (s.phase === 'won') return { text: 'The raid is beaten. Build as you like.', to: { open: 'build' } };
  const steps = sim.readiness(s).needs.filter((n) => !n.done).map((n) => stepFor(sim, s, n.text, repairCost)!);
  // something to build comes before pulling down, and either before waiting
  const step = steps.find((x) => !x.waiting && !x.blocked) ?? steps.find((x) => !x.waiting) ?? steps[0];
  return step ? { text: step.text, to: step.to } : { text: 'Ready. Call the muster.', to: { open: 'muster' } };
}

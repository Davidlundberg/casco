import type { WorkOrder, BattleMods, BuildingType, CompanyRecord, Cost, Level, PlotState, Res, Season, TownState } from '../types';
import { PLOTS } from '../layout';
import {
  BASE_CAP, BASE_INCOME, BUILDINGS, CAPTAINS, FORCED_TIME, MAX_COMPANIES, MAX_TOWN_DT, MODS, RAID,
  REFUND_FRACTION, REPAIR_FRACTION, SEASON_SECONDS, START_RES, STOCKADE_LEVELS, STORAGE,
} from './balance';
import { EVENT_SCHEDULE, applyEvent } from './events';
import { hash01 } from './rng';

const RES: Res[] = ['food', 'timber', 'coin'];
type Check = { ok: boolean; why?: string };
const no = (why: string): Check => ({ ok: false, why });

export function newTown(seed: number): TownState {
  const s: TownState = {
    version: 1,
    seed: Number.isFinite(seed) ? seed | 0 : 1,
    time: 0,
    res: { ...START_RES },
    plots: PLOTS.map((p) => ({
      id: p.id,
      building: p.id === 'g2' ? { type: 'homestead', level: 1, progress: 1, damaged: false } : null,
    })),
    stockade: { level: 0, progress: 1 },
    companies: [],
    pendingEvent: null,
    seenEvents: [],
    flags: {},
    phase: 'growing',
    raidsLost: 0,
  };
  syncCompanies(s);
  return s;
}

function company(seed: number, n: number): CompanyRecord {
  const start = Math.floor(hash01(seed, 7) * CAPTAINS.length);
  const [first, last] = CAPTAINS[(start + (n - 1) * 5) % CAPTAINS.length]!;
  return { id: `c${n}`, name: `Captain ${last}'s Company`, captain: `${first} ${last}`, veteran: 0 };
}

/** one company per finished homestead; flags.home_cN remembers which plot it belongs to */
export function syncCompanies(s: TownState): void {
  const homes = s.plots.map((p, i) => ({ p, i })).filter(({ p }) => p.building?.type === 'homestead');
  s.companies = s.companies.filter((c) => {
    const keep = homes.some((h) => h.i === s.flags[`home_${c.id}`]);
    if (!keep) delete s.flags[`home_${c.id}`];
    return keep;
  });
  for (const { p, i } of homes) {
    const b = p.building!;
    if (b.level === 1 && b.progress < 1) continue;
    if (s.companies.length >= MAX_COMPANIES || s.companies.some((c) => s.flags[`home_${c.id}`] === i)) continue;
    let n = 1;
    while (s.companies.some((c) => c.id === `c${n}`)) n++;
    s.companies.push(company(s.seed, n));
    s.flags[`home_c${n}`] = i;
  }
  s.companies.sort((a, b) => a.id.localeCompare(b.id));
}

/** level that actually works: scaffolding counts as the level below, damage as nothing */
function working(p: PlotState): 0 | Level {
  const b = p.building;
  if (!b || b.damaged) return 0;
  return b.progress >= 1 ? b.level : b.level === 2 ? 1 : 0;
}
export function levelOf(s: TownState, type: BuildingType): 0 | 1 | 2 {
  return s.plots.reduce<0 | 1 | 2>((m, p) => (p.building?.type === type && working(p) > m ? working(p) : m), 0);
}
export function stockadeLevel(s: TownState): 0 | 1 | 2 {
  const { level, progress } = s.stockade;
  return (progress >= 1 ? level : Math.max(0, level - 1)) as 0 | 1 | 2;
}

export function capacity(s: TownState): number {
  let cap = BASE_CAP;
  for (const p of s.plots) {
    const lvl = working(p);
    if (lvl && p.building) cap += STORAGE[p.building.type]?.[lvl - 1] ?? 0;
  }
  return cap;
}

export function income(s: TownState): Record<Res, number> {
  const out = { ...BASE_INCOME };
  for (const p of s.plots) {
    const b = p.building;
    if (!b || b.damaged || b.progress < 1) continue;
    for (const r of RES) out[r] += BUILDINGS[b.type].levels[b.level].income[r] ?? 0;
  }
  out.food = Math.max(0, out.food + (s.flags.incFood ?? 0));
  out.timber = Math.max(0, out.timber + (s.flags.incTimber ?? 0));
  out.coin = Math.max(0, out.coin + (s.flags.incCoin ?? 0));
  return out;
}

function clampRes(s: TownState): void {
  const cap = capacity(s);
  for (const r of RES) s.res[r] = Math.min(cap, Math.max(0, s.res[r]));
}

const SEASONS: Season[] = ['spring', 'summer', 'autumn', 'winter'];
export function calendar(s: TownState): { year: number; season: Season; t: number; label: string } {
  const n = Math.floor(s.time / SEASON_SECONDS);
  const season = SEASONS[n % 4]!;
  const year = 1754 + Math.floor(n / 4);
  return {
    year, season, t: (s.time % SEASON_SECONDS) / SEASON_SECONDS,
    label: `${season[0]!.toUpperCase()}${season.slice(1)} ${year}`,
  };
}

/** the one raid that comes whether called or not */
const forcedPending = (s: TownState) => s.phase === 'growing' && s.raidsLost === 0;

export function tickTown(s: TownState, dt: number): string[] {
  const done: string[] = [];
  if (!(dt > 0) || s.phase === 'raid' || s.pendingEvent) return done;
  let left = Math.min(dt, MAX_TOWN_DT);
  while (left > 1e-9) {
    let step = Math.min(left, 1);
    const due = s.phase === 'growing' ? EVENT_SCHEDULE.find((e) => !s.seenEvents.includes(e.id)) : undefined;
    if (due) step = Math.min(step, Math.max(0, due.at - s.time));
    if (forcedPending(s)) step = Math.min(step, Math.max(0, FORCED_TIME - s.time));
    if (step > 0) {
      const inc = income(s);
      for (const r of RES) s.res[r] += (inc[r] * step) / 60;
      for (const p of s.plots) {
        const b = p.building;
        if (!b || b.progress >= 1) continue;
        b.progress = Math.min(1, b.progress + step / BUILDINGS[b.type].levels[b.level].buildSeconds);
        if (b.progress > 1 - 1e-9) { b.progress = 1; done.push(p.id); }
      }
      const st = s.stockade;
      if (st.level > 0 && st.progress < 1) {
        st.progress = Math.min(1, st.progress + step / STOCKADE_LEVELS[st.level as 1 | 2].buildSeconds);
        if (st.progress > 1 - 1e-9) { st.progress = 1; done.push('stockade'); }
      }
      s.time += step;
      left -= step;
      clampRes(s);
      runOrders(s);
    }
    if (due && s.time >= due.at - 1e-9) { s.pendingEvent = due.id; break; }
    if (step <= 0) break;
  }
  if (done.length) syncCompanies(s);
  return done;
}

export function choose(s: TownState, choice: 0 | 1): void {
  const id = s.pendingEvent;
  if (!id || (choice !== 0 && choice !== 1)) return;
  applyEvent(s, id, choice);
  s.seenEvents.push(id);
  s.pendingEvent = null;
  clampRes(s);
}

const affords = (s: TownState, c: Cost) => RES.every((r) => s.res[r] + 1e-9 >= (c[r] ?? 0));
const shortfall = (s: TownState, c: Cost) =>
  `Not enough ${RES.filter((r) => s.res[r] + 1e-9 < (c[r] ?? 0)).join(' and ')}`;
function pay(s: TownState, c: Cost): void {
  for (const r of RES) s.res[r] = Math.max(0, s.res[r] - (c[r] ?? 0));
}
const plotKind = (id: string) => PLOTS.find((p) => p.id === id)?.kind;

export function options(s: TownState, plotId: string): { type: BuildingType; cost: Cost; ok: boolean; why?: string }[] {
  const plot = s.plots.find((p) => p.id === plotId);
  if (!plot || plot.building) return [];
  const kind = plotKind(plotId);
  return Object.values(BUILDINGS).filter((d) => d.kind === kind).map((d) => {
    const cost = d.levels[1].cost;
    let why: string | undefined;
    if (s.phase === 'raid') why = 'The raid is on';
    else if (s.plots.filter((p) => p.building?.type === d.type).length >= d.max) why = d.max === 1 ? 'Already built' : `No more than ${d.max}`;
    else if (!affords(s, cost)) why = shortfall(s, cost);
    return { type: d.type, cost, ok: !why, why };
  });
}

export function build(s: TownState, plotId: string, type: BuildingType): boolean {
  const opt = options(s, plotId).find((o) => o.type === type);
  if (!opt?.ok) return false;
  pay(s, opt.cost);
  s.plots.find((p) => p.id === plotId)!.building = { type, level: 1, progress: 0, damaged: false };
  return true;
}

export function upgradeInfo(s: TownState, plotId: string): { cost: Cost; ok: boolean; why?: string } | null {
  const b = s.plots.find((p) => p.id === plotId)?.building;
  if (!b || b.level !== 1) return null;
  const cost = BUILDINGS[b.type].levels[2].cost;
  const check: Check = s.phase === 'raid' ? no('The raid is on')
    : b.damaged ? no('Repair it first')
    : b.progress < 1 ? no('Still being built')
    : !affords(s, cost) ? no(shortfall(s, cost)) : { ok: true };
  return { cost, ...check };
}

export function upgrade(s: TownState, plotId: string): boolean {
  const info = upgradeInfo(s, plotId);
  if (!info?.ok) return false;
  pay(s, info.cost);
  const b = s.plots.find((p) => p.id === plotId)!.building!;
  b.level = 2;
  b.progress = 0;
  return true;
}

export function repairCost(type: BuildingType, level: Level): Cost {
  const c = BUILDINGS[type].levels[level].cost;
  const out: Cost = {};
  for (const r of RES) if (c[r]) out[r] = Math.round(c[r]! * REPAIR_FRACTION);
  return out;
}

export function repair(s: TownState, plotId: string): boolean {
  const b = s.plots.find((p) => p.id === plotId)?.building;
  if (!b || !b.damaged || s.phase === 'raid') return false;
  const cost = repairCost(b.type, b.level);
  if (!affords(s, cost)) return false;
  pay(s, cost);
  b.damaged = false;
  return true;
}

export function pullDown(s: TownState, plotId: string): boolean {
  const plot = s.plots.find((p) => p.id === plotId);
  const b = plot?.building;
  if (!plot || !b || s.phase === 'raid') return false;
  // the village always keeps one house with a company in it
  if (b.type === 'homestead' && !s.plots.some((p) => p !== plot && p.building?.type === 'homestead'
    && (p.building.level === 2 || p.building.progress >= 1))) return false;
  const refund = b.damaged ? REFUND_FRACTION / 2 : REFUND_FRACTION;
  for (let l = 1; l <= b.level; l++) {
    const c = BUILDINGS[b.type].levels[l as Level].cost;
    for (const r of RES) s.res[r] += (c[r] ?? 0) * refund;
  }
  plot.building = null;
  syncCompanies(s);
  clampRes(s);
  return true;
}

export function stockadeInfo(s: TownState): { level: 1 | 2; cost: Cost; ok: boolean; why?: string } | null {
  const { level, progress } = s.stockade;
  if (level >= 2) return null;
  const next = (level + 1) as 1 | 2;
  const cost = STOCKADE_LEVELS[next].cost;
  const check: Check = s.phase === 'raid' ? no('The raid is on')
    : progress < 1 ? no('Still being raised')
    : !affords(s, cost) ? no(shortfall(s, cost)) : { ok: true };
  return { level: next, cost, ...check };
}

export function raiseStockade(s: TownState): boolean {
  const info = stockadeInfo(s);
  if (!info?.ok) return false;
  pay(s, info.cost);
  s.stockade = { level: info.level, progress: 0 };
  return true;
}

const costOf = (s: TownState, o: WorkOrder): Cost | null => {
  if (o.at === 'stockade') return stockadeInfo(s)?.cost ?? null;
  if (o.type) return options(s, o.at).find((x) => x.type === o.type)?.cost ?? null;
  return upgradeInfo(s, o.at)?.cost ?? null;
};
const start = (s: TownState, o: WorkOrder) => (o.at === 'stockade' ? raiseStockade(s) : o.type ? build(s, o.at, o.type) : upgrade(s, o.at));
/** the first order on the list is paid for first, so a cheaper one behind it never eats its timber */
function runOrders(s: TownState): void {
  while (s.orders?.length) {
    const o = s.orders[0]!;
    const cost = costOf(s, o);
    if (cost && !start(s, o)) return;
    s.orders.shift();
  }
}
export function orderWork(s: TownState, o: WorkOrder): 'started' | 'waiting' | false {
  const cost = costOf(s, o);
  if (!cost || s.phase === 'raid') return false;
  if (RES.some((r) => (cost[r] ?? 0) > capacity(s))) return false;
  if (o.type && s.plots.filter((p) => p.building?.type === o.type).length
    + (s.orders ?? []).filter((x) => x.type === o.type && x.at !== o.at).length >= BUILDINGS[o.type].max) return false;
  cancelWork(s, o.at);
  if (!s.orders?.length && start(s, o)) return 'started';
  // pressed by hand, so it goes to the front
  s.orders = [o, ...(s.orders ?? [])];
  runOrders(s);
  return s.orders.includes(o) ? 'waiting' : 'started';
}
export function cancelWork(s: TownState, at: string): void {
  if (s.orders) s.orders = s.orders.filter((x) => x.at !== at);
}

export function raidScale(s: TownState): number {
  const grown = Math.min(1, s.time / FORCED_TIME);
  let v = RAID.base + RAID.growth * grown + (s.flags.raid ?? 0) - RAID.truckhouse[levelOf(s, 'truckhouse')]!;
  v = Math.min(RAID.max, Math.max(RAID.min, v));
  return Math.min(v, s.flags.raidCap ?? v);
}

export function readiness(s: TownState): { ok: boolean; needs: { text: string; done: boolean }[]; raid: string; forced: boolean } {
  const needs = [
    { text: 'A meetinghouse', done: levelOf(s, 'meetinghouse') > 0 },
    { text: 'A stockade', done: stockadeLevel(s) > 0 },
    { text: 'Two companies', done: s.companies.length >= 2 },
  ];
  if (s.raidsLost > 0 && s.phase === 'growing') {
    needs.push({ text: 'A season to recover', done: s.time >= (s.flags.nextMuster ?? 0) });
  }
  const scale = raidScale(s);
  return {
    ok: s.phase === 'growing' && needs.every((n) => n.done),
    needs,
    raid: RAID.sizeWords.find(([max]) => scale < max)![1],
    forced: forcedPending(s) && s.time >= FORCED_TIME - 1e-9,
  };
}

export function battleMods(s: TownState): BattleMods {
  const smithy = levelOf(s, 'smithy'), muster = levelOf(s, 'muster'), meet = levelOf(s, 'meetinghouse');
  const garrison = levelOf(s, 'garrison'), stockade = stockadeLevel(s);
  return {
    accuracy: 1 + MODS.smithyAcc[smithy]! + (s.flags.accuracy ?? 0),
    /** multiplier on reload time: smaller is quicker */
    reload: 1 - MODS.smithyReload[smithy]! - MODS.musterReload[muster]!,
    /** divides resolve damage */
    resolve: 1 + MODS.musterResolve[muster]! + MODS.meetResolve[meet]! + (s.flags.resolve ?? 0),
    melee: 1 + MODS.smithyMelee[smithy]! + MODS.musterMelee[muster]! + (s.flags.melee ?? 0),
    rearCover: MODS.rearBase + MODS.rearGarrison[garrison]! + MODS.rearStockade[stockade]!,
    stockade,
    swivel: garrison === 2,
    raidScale: raidScale(s),
  };
}

export function companyMen(s: TownState, companyId: string): number {
  const p = s.plots[s.flags[`home_${companyId}`] ?? -1];
  const lvl = p?.building?.level === 2 && p.building.progress >= 1 && !p.building.damaged ? 2 : 1;
  return MODS.companyMen[lvl]! + (s.flags.men ?? 0);
}

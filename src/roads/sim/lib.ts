/** Small helpers: luck, the roads, who stands where, and the state only the rules read. */
import type { Force, Game, PlaceId } from '../types';
import { CROWN, PLACES, TOWN_IDS } from './data';

export const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));

/** the same generator as the older game, kept in g.rng */
export function rand(g: Game): number {
  const s = (g.rng + 0x6d2b79f5) | 0;
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  g.rng = s;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export const fmt = (n: number): string => Math.round(n).toLocaleString('en-US');
export const nameOf = (p: PlaceId): string => PLACES[p].name;

/** what the Crown has settled on for this turn */
export type Plan =
  | { kind: 'stay' }
  | { kind: 'arrest' }
  | { kind: 'post'; path: PlaceId[]; bySea: boolean; men: number }
  | { kind: 'column'; path: PlaceId[]; bySea: boolean; men: number; april: boolean; officer: string }
  | { kind: 'march'; path: PlaceId[]; home: boolean };

export interface Column { target: PlaceId; home: boolean; bySea: boolean; april: boolean }

export interface Hidden {
  /** where each powder store stands now, or null once destroyed */
  stores: { concord: PlaceId | null; salem: PlaceId | null };
  plan: Plan;
  /** a post that lands in the same month as a column, or nothing */
  second: Plan | null;
  /** a Crown column that is out in the country */
  column: Column | null;
  /** turns each post has sat */
  ages: Record<string, number>;
  posts: number;
  won: number;
  lost: number;
  committees: number;
  april: 'none' | 'won' | 'cut';
}
export const hid = (g: Game): Hidden => g.hidden as Hidden;

export const companies = (g: Game): Force[] => g.forces.filter((f) => f.side === 'us');
export const companiesAt = (g: Game, p: PlaceId): Force[] => g.forces.filter((f) => f.side === 'us' && f.at === p);
export const menAt = (g: Game, p: PlaceId): number => companiesAt(g, p).reduce((n, f) => n + f.men, 0);
/** Crown men standing in a town; the Boston garrison is told apart */
export const crownAt = (g: Game, p: PlaceId, not?: string): Force | undefined => g.forces.find((f) => f.side === 'crown' && f.at === p && f.role !== 'garrison' && f.id !== not);
/** Boston always counts as the Crown's */
export const crownHolds = (g: Game, p: PlaceId, not?: string): boolean =>
  p === 'boston' || g.forces.some((f) => f.side === 'crown' && f.at === p && f.id !== not);
/** all who march in April, the relief included */
export const aprilMen = (level: Game['level']): number => CROWN[level].april[0] + CROWN[level].april[1];
export const force = (g: Game, id: string): Force | undefined => g.forces.find((f) => f.id === id);
export const removeForce = (g: Game, id: string): void => { g.forces = g.forces.filter((f) => f.id !== id); };

/** shortest path from one place to another, the start left out; null when there is none */
export function path(from: PlaceId, to: PlaceId, shut: (p: PlaceId) => boolean = () => false): PlaceId[] | null {
  const back = new Map<PlaceId, PlaceId | null>([[from, null]]);
  const edge: PlaceId[] = [from];
  while (edge.length) {
    const a = edge.shift()!;
    if (a === to) {
      const out: PlaceId[] = [];
      for (let p: PlaceId = a; p !== from; p = back.get(p)!) out.unshift(p);
      return out;
    }
    for (const b of PLACES[a].roads) {
      if (back.has(b) || (b !== to && shut(b))) continue;
      back.set(b, a);
      edge.push(b);
    }
  }
  return null;
}
export const distance = (a: PlaceId, b: PlaceId): number => path(a, b)?.length ?? 99;
export const near = (a: PlaceId, b: PlaceId): boolean => a === b || PLACES[a].roads.includes(b);

/** is there an open road from here to a powder store? */
export function supplied(g: Game, from: PlaceId, moving?: string): boolean {
  const seen = new Set<PlaceId>([from]);
  const edge: PlaceId[] = [from];
  while (edge.length) {
    const a = edge.pop()!;
    if (g.places[a].store) return true;
    for (const b of PLACES[a].roads) {
      if (seen.has(b) || crownHolds(g, b, moving)) continue;
      seen.add(b);
      edge.push(b);
    }
  }
  return false;
}

export const townsWithUs = (g: Game): PlaceId[] => TOWN_IDS.filter((p) => g.places[p].support >= 1);

/** someone has to raise the alarm: a company of ours or Revere, there or one road away */
export function alarm(g: Game, p: PlaceId): boolean {
  const r = g.leaders.revere;
  return (!r.held && near(r.at, p)) || companies(g).some((c) => near(c.at, p));
}
export function minuteMen(g: Game, p: PlaceId): number {
  if (!alarm(g, p)) return 0;
  let n = 0;
  for (const q of [p, ...PLACES[p].roads]) n += Math.max(0, g.places[q].support) * (g.places[q].committee ? 2 : 1);
  return n * 100;
}
/** men who fight for a town with no company in it: only Revere can call them out */
export function alarmAlone(g: Game, p: PlaceId): boolean {
  const r = g.leaders.revere;
  return g.places[p].support >= 2 && !r.held && near(r.at, p);
}

/** keep places and companies in step with the state only the rules read */
export function sync(g: Game): void {
  const s = hid(g).stores;
  for (const p of Object.values(g.places)) p.store = s.concord === p.id || s.salem === p.id;
  for (const f of g.forces) if (f.side === 'us') f.supplied = supplied(g, f.at);
}

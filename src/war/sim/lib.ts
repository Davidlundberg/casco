import type { Army, Beat, PersonId, Town, TownId, War } from '../types';
import { BUILDS, TOWNS, TOWN_IDS, type Build } from './data';

export const LAST = 6;
export const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));

export function rand(w: War): number {
  const s = (w.rng + 0x6d2b79f5) | 0;
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  w.rng = s;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** rules-only state, kept inside War.hidden */
export interface Hidden {
  queue: { key: string; coin: number; powder: number; person: PersonId | null }[];
  stage: number;
  aim: { kind: 'march' | 'seize' | 'break' | 'port' | 'hold'; town: TownId };
  pending: import('../types').Mirror[];
  seen: string[];
  /** season the guns reach Cambridge, or -1 */
  gunsDue: number;
  lost: number;
  adamsNo: number;
  freed: '' | 'guns' | 'storm' | 'hunger';
  freedAt: number;
  warAt: number;
  /** what the news did, shown when the season plays */
  beats: import('../types').Beat[];
  cautious: number;
  gloom: number;
  raids: number;
  /** regulars who sailed from a stormed Boston and will come back */
  returnMen: number;
  /** season the fleet comes back after a storm, or -1 */
  returnAt: number;
  /** what the news set going, to be played this season */
  plan: '' | 'stand' | 'road' | 'hide' | 'hill' | 'hillWarren';
  warned: TownId[];
  moved: string[];
  /** towns that never waver, that trade with us, and that have already given their gift */
  steady: TownId[];
  won: TownId[];
  gunsGone: boolean;
  /** beats already shown this season */
  shown: number;
  fight: null | { attacker: 'us' | 'crown'; from: TownId; kind: 'first' | 'field' | 'storm' | 'heights' | 'hill'; lucky?: boolean; ours: string[]; theirs: string; militia: number };
}
export const hid = (w: War): Hidden => w.hidden as unknown as Hidden;

export const season = (n: number): War['season'] => ({
  n, name: (['Autumn', 'Winter', 'Spring', 'Summer'] as const)[n % 4]!, year: n < 2 ? 1774 : n < 6 ? 1775 : 1776,
});

export const isOurs = (t: Town): boolean => t.lean >= 34 && t.held !== 'crown';
export const ourTowns = (w: War): Town[] => TOWN_IDS.map((id) => w.towns[id]).filter(isOurs);
export const ourArmies = (w: War): Army[] => w.armies.filter((a) => a.side === 'us');
export const armiesAt = (w: War, town: TownId): Army[] => ourArmies(w).filter((a) => a.at === town);
export const ourMen = (w: War): number => ourArmies(w).reduce((n, a) => n + a.men, 0);
export const garrison = (w: War): Army | undefined => w.armies.find((a) => a.id === 'garrison');
export const has = (w: War, town: TownId, b: Build): boolean => w.towns[town].built.includes(BUILDS[b].done);
export const nameOf = (town: TownId): string => TOWNS[town].name;
export const short = (a: Army): string => a.leader.split(' ').pop()!;

export function addLean(w: War, town: TownId, d: number, beats?: Beat[], text?: string): void {
  const t = w.towns[town];
  const from = t.lean;
  t.lean = clamp(Math.round(from + d), -100, 100);
  if (beats && text) beats.push({ kind: 'town', town, from, to: t.lean, text });
}

export function gain(w: War, coin: number, powder: number): void {
  w.stores.coin = clamp(Math.round(w.stores.coin + coin), 0, 60);
  w.stores.powder = clamp(Math.round(w.stores.powder + powder), 0, 60);
}

/** towns within `steps` roads, never passing through one the other side holds */
export function reach(w: War, from: TownId, steps: number, side: 'us' | 'crown'): TownId[] {
  const foe = side === 'us' ? 'crown' : 'us';
  const seen = new Set<TownId>([from]);
  let edge: TownId[] = [from];
  for (let i = 0; i < steps; i++) {
    const next: TownId[] = [];
    for (const a of edge) {
      if (a !== from && w.towns[a].held === foe) continue;
      for (const b of TOWNS[a].roads) if (!seen.has(b)) { seen.add(b); next.push(b); }
    }
    edge = next;
  }
  seen.delete(from);
  return [...seen];
}

export function newArmy(w: War, id: string, name: string, leader: string, leaderId: PersonId | null, men: number, at: TownId, drill: number, spirit = 65): Army {
  const a: Army = { id, side: id === 'garrison' || id === 'column' || id === 'landing' || id === 'fort' ? 'crown' : 'us', name, leader, leaderId, men: Math.round(men), at, to: null, drill, spirit, guns: 0, dug: false, seen: true };
  w.armies.push(a);
  return a;
}

export function removeArmy(w: War, id: string): void {
  w.armies = w.armies.filter((a) => a.id !== id);
}

export function note(w: War, line: string): void {
  w.chronicle.push(`${w.season.name} ${w.season.year}: ${line}`);
}

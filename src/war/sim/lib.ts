/** Small helpers every rule file uses, and the shape of the rules-only state. */
import type { Army, Beat, Mirror, PersonId, TownId, War } from '../types';
import { LEVELS, RIDERS, TOWNS, TOWN_IDS, WALK, type BuildKind, type NationId } from './data';

export const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));

export function rand(w: War): number {
  const s = (w.rng + 0x6d2b79f5) | 0;
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  w.rng = s;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export interface Queued { heat: number; key: string; town: TownId | null; coin: number; powder: number; influence: number; person: PersonId | null; armies: string[] }
export interface Aim { kind: 'watch' | 'garrison' | 'seize' | 'arrest' | 'break' | 'port'; town: TownId }
export interface Fight { attacker: 'us' | 'crown'; from: TownId; kind: 'first' | 'field' | 'storm' | 'heights'; lucky: boolean; ours: string[]; theirs: string; militia: number }

export interface Hidden {
  queue: Queued[];
  /** what happened while answering news, shown when the turn plays */
  beats: Beat[];
  flags: string[];
  /** calendar events and one-time things already dealt with */
  seen: string[];
  pending: Mirror[];
  stage: number;
  aim: Aim;
  fight: Fight | null;
  /** turns in a row of low temper while the regulars are in Boston */
  calm: number;
  /** month the war began, or -1 */
  warMonth: number;
  /** month until which the garrison cannot come back */
  away: number;
  warned: TownId[];
  /** key -> month from which it can be done again */
  cool: Record<string, number>;
  /** a secret order of this turn has already reached the Crown */
  leaked: boolean;
  /** the town a seizure column is bound for before the war, and what the player said */
  column: TownId | null;
  plan: '' | 'stand' | 'hide' | 'pass' | 'face';
  /** rule-made news waiting for the next turn: 'id' or 'id:subject' */
  notices: string[];
  envoys: Partial<Record<NationId, number>>;
  scouts: boolean;
  lost: number;
  raids: number;
  garrisonStart: number;
  /** temper, will and colonies with us when the turn began, for the meters */
  was: [number, number, number];
  /** fractions not yet shown, so every number on screen is whole */
  carry: Record<string, number>;
  /** 0.7 to 1.3: how well the player's work takes in this war */
  mood: number;
  /** how long the chronicle was when the turn opened */
  lines: number;
  /** our side beat the regulars since the last fleet */
  /** a port the general means to post men at, patrols out this turn, and whether London has pushed him yet */
  post: TownId | null;
  patrol: boolean;
  pushed: boolean;
  /** ports with an armed ship of ours at sea */
  ships: TownId[];
  /** regulars London has sent since the war began */
  sent: number;
  /** turns of repayment still owed to the merchants */
  debt: number;
  /** the income shown when the turn was played, which is what arrives */
  shown: { coin: number; powder: number; influence: number; debt: boolean } | null;
  /** guard orders that stand from one turn to the next; kept are those carried into this turn */
  standing: string[];
  kept: string[];
  /** orders given by road in this war, which the hint follows */
  tally: { arms: number; purse: number; union: number };
}
export const hid = (w: War): Hidden => w.hidden as unknown as Hidden;
export const dial = (w: War): (typeof LEVELS)[War['level']] => LEVELS[w.level];
/** this war's own luck: London is firmer in some wars than in others */
export const mood = (w: War): number => hid(w)?.mood ?? 1;
/** a change in how a town or colony leans from the player's work: never too small to matter */
export const amt = (w: War, n: number): number => Math.max(3, Math.round(n * dial(w).warm));
/** a fall in London's will from one piece of work */
export const sting = (w: War, n: number): number => Math.max(1, Math.round(n * dial(w).sting * mood(w)));
/** how much of the country is behind our soldiers: it sets how many enlist */
export const backing = (w: War): number => clamp(0.35 + colonyWith(w) / 10, 0.45, 1.45);
export const spiritCap = (w: War): number => Math.min(90, 46 + 4 * colonyWith(w));
/** how many regulars this temper brings */
export const garrisonSize = (w: War, temper: number): number => Math.max(2000, Math.round((2000 + 2000 * clamp((temper - 35) / 50, 0, 1)) * dial(w).might / 50) * 50);

/** the words for a rise in temper that could cross a line; `queued` is what this turn's orders already add */
export function warns(w: War, rise: number, queued = 0): string {
  if (w.war || rise <= 0) return '';
  const top = w.temper + queued + rise;
  if (top >= 85) return ' This may bring war.';
  if (w.temper < 60 && top >= 60) return ' This may bring arrests.';
  if (w.temper < 35 && top >= 35 && !garrison(w)) return ' This may bring regulars to Boston.';
  return '';
}

export const isOurs = (w: War, id: TownId): boolean => w.towns[id].lean >= 34 && w.towns[id].held !== 'crown';
export const ourTowns = (w: War): TownId[] => TOWN_IDS.filter((id) => isOurs(w, id));
export const ourArmies = (w: War): Army[] => w.armies.filter((a) => a.side === 'us');
export const armiesAt = (w: War, town: TownId): Army[] => ourArmies(w).filter((a) => a.at === town);
export const ourMen = (w: War): number => ourArmies(w).reduce((n, a) => n + a.men, 0);
export const garrison = (w: War): Army | undefined => w.armies.find((a) => a.id === 'garrison');
export const crownAt = (w: War, town: TownId): Army | undefined => w.armies.find((a) => a.side === 'crown' && a.at === town);
export const level = (w: War, town: TownId, kind: BuildKind | 'works'): number => w.towns[town].built.find((b) => b.id === kind)?.level ?? 0;
/** levels of one kind across the towns that are with us (Boston still counts under the regulars) */
export const levels = (w: War, kind: BuildKind): number => TOWN_IDS.filter((id) => isOurs(w, id) || id === 'boston').reduce((n, id) => n + level(w, id, kind), 0);
export const nameOf = (town: TownId): string => TOWNS[town].name;
export const short = (a: Army): string => a.leader.split(' ').pop()!;
export const lastName = (w: War, p: PersonId): string => w.people[p].name.split(' ').pop()!;
export const free = (w: War, p: PersonId): boolean => { const x = w.people[p]; return x.here && x.alive && !x.held && x.side === 'us'; };
export const hasFlag = (w: War, f: string): boolean => hid(w).flags.includes(f);
export const colonyWith = (w: War): number => w.colonies.filter((c) => c.with).length;
export const congressMet = (w: War): boolean => hasFlag(w, 'congress');

export function addLean(w: War, town: TownId, d: number, beats?: Beat[], text?: string): void {
  const t = w.towns[town];
  const from = t.lean;
  t.lean = clamp(Math.round(from + d), -100, 100);
  if (beats && text && from !== t.lean) beats.push({ kind: 'town', town, from, to: t.lean, text });
}

/** add a fraction to a whole number, keeping what is left over for next time */
function carried(w: War, key: string, now: number, d: number, lo: number, hi: number): number {
  const carry = hid(w).carry;
  const v = clamp(now + (carry[key] ?? 0) + d, lo, hi);
  const out = Math.round(v);
  carry[key] = v - out;
  return out;
}

/** how far London's will is to fall, in words that stay true when it is less than one */
export const willFalls = (n: number): string => `London's will falls ${n}.`;

export function addColony(w: War, id: string, d: number): void {
  const c = w.colonies.find((x) => x.id === id);
  if (!c) return;
  c.lean = carried(w, id, c.lean, d, id === 'ma' ? 60 : 0, 100);
  c.with = c.lean >= 60;
}
export const addColonies = (w: War, d: number): void => w.colonies.forEach((c) => c.id !== 'ma' && addColony(w, c.id, d));

export const addTemper = (w: War, d: number): void => { w.temper = carried(w, 'temper', w.temper, d, w.war ? 85 : 0, 100); };
export const addWill = (w: War, d: number): void => { w.will = carried(w, 'will', w.will, d, 0, 100); };

export function gain(w: War, coin = 0, powder = 0, influence = 0): void {
  const s = w.stores;
  s.coin = clamp(Math.round(s.coin + coin), 0, 99);
  s.powder = clamp(Math.round(s.powder + powder), 0, 99);
  s.influence = clamp(Math.round(s.influence + influence), 0, 30);
}

/** towns within `n` roads, never passing through one the other side holds */
export function reach(w: War, from: TownId, n: number, side: 'us' | 'crown'): TownId[] {
  const foe = side === 'us' ? 'crown' : 'us';
  const seen = new Set<TownId>([from]);
  let edge: TownId[] = [from];
  for (let i = 0; i < n; i++) {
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

/** roads between two towns, however they go */
export function distance(a: TownId, b: TownId): number {
  let edge: TownId[] = [a];
  const seen = new Set<TownId>(edge);
  for (let n = 0; edge.length; n++) {
    if (edge.includes(b)) return n;
    edge = edge.flatMap((t) => TOWNS[t].roads).filter((t) => !seen.has(t) && !!seen.add(t));
  }
  return 99;
}
export const reachOf = (p: PersonId): number => RIDERS[p] ?? WALK;
export const canReach = (w: War, p: PersonId, town: TownId): boolean => distance(w.people[p].at ?? 'boston', town) <= reachOf(p);
/** numbers of men carry thousands commas */
export const fmt = (n: number): string => Math.round(n).toLocaleString('en-US');
const NUMBERS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
export const inWords = (n: number): string => NUMBERS[n] ?? `${n}`;
export const tooFar = (w: War, p: PersonId): string => `Too far. ${lastName(w, p)} can go ${inWords(reachOf(p))} towns along the roads in a turn.`;
/** someone who can bring a card: alive, free and here; else another who can, else no one */
export function speaker(w: War, by: PersonId | null): PersonId | null {
  if (!by) return null;
  const can = (p: PersonId): boolean => { const x = w.people[p]; return x.alive && !x.held && x.here; };
  if (can(by)) return by;
  return (['warren', 'adams', 'revere', 'hancock', 'jadams', 'knox'] as PersonId[]).find((p) => can(p) && w.people[p].side === 'us') ?? null;
}
/** how a fight looks, said plainly */
export function oddsSays(ours: number, theirs: number): string {
  if (ours >= theirs * 2) return `You are ${ours >= theirs * 11 ? 'more than ten' : inWords(Math.floor(ours / Math.max(1, theirs)))} to one. This should work.`;
  if (ours >= theirs * 1.3) return 'You have the greater numbers. This should work.';
  if (ours >= theirs * 0.9) return 'The numbers are close. It could go either way.';
  if (ours >= theirs * 0.6) return 'They have more men. This will likely fail.';
  const n = Math.round(theirs / Math.max(1, ours));
  return `They are ${n > 10 ? 'more than ten' : inWords(Math.max(2, n))} to one. This will fail.`;
}

export function newArmy(w: War, id: string, name: string, leader: string, men: number, at: TownId, drill: number, spirit = 65): Army {
  const side = id.startsWith('post-') || id === 'garrison' || id === 'column' || id === 'landing' || id === 'fort' ? 'crown' : 'us';
  const a: Army = { id, side, name, leader, leaderId: null, men: Math.round(men), at, to: null, drill, spirit, guns: 0, dug: false, seen: true, spent: false };
  w.armies.push(a);
  return a;
}
export const removeArmy = (w: War, id: string): void => { w.armies = w.armies.filter((a) => a.id !== id); };

export function note(w: War, line: string): void {
  w.chronicle.push(`${w.when.name} ${w.when.year}: ${line}`);
}

export const word = (beats: Beat[], text: string, town?: TownId): void => { beats.push({ kind: 'word', text, ...(town ? { town } : {}) }); };
export const got = (w: War, beats: Beat[], coin: number, powder: number, influence: number, text: string): void => {
  gain(w, coin, powder, influence);
  beats.push({ kind: 'stores', coin, powder, influence, men: 0, text });
};

export function arrest(w: War, p: PersonId): void {
  const x = w.people[p];
  x.held = true;
  x.where = 'Held in the Castle';
}

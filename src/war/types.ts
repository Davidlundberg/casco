/**
 * The campaign's contract: what the rules (src/war/sim) promise and the screens (src/war/ui) may use.
 * Design: docs/CAMPAIGN.md. The rules are pure and seeded; the same seed and orders give the same war.
 * The screens never work out a rule themselves: every price, effect and refusal comes from here in words.
 */
export type Side = 'us' | 'crown';
/** in order; the first version is seven seasons, 0 = autumn 1774 to 6 = spring 1776 */
export interface Season { n: number; name: 'Autumn' | 'Winter' | 'Spring' | 'Summer'; year: number }

export type TownId = 'boston' | 'charlestown' | 'cambridge' | 'concord' | 'salem' | 'gloucester' | 'newburyport'
  | 'worcester' | 'plymouth' | 'providence' | 'portsmouth' | 'springfield' | 'ticonderoga';
export type PersonId = 'adams' | 'hancock' | 'revere' | 'warren' | 'knox' | 'washington' | 'gage' | 'hutchinson';

export interface Town {
  id: TownId; name: string;
  /** on the painted map, 0 to 1 of its width and height; null = off its edge, shown on the edge towards it */
  at: { x: number; y: number } | null;
  edge?: 'west' | 'north' | 'south';
  roads: TownId[];
  /** -100 the Crown's, 100 ours; ours from 34, the Crown's to -34 */
  lean: number;
  /** whose soldiers stand in it, which can differ from its lean */
  held: Side | null;
  built: string[];
  /** a trade route runs from here to Boston */
  route: boolean;
  /** one line: what the town is good for */
  gives: string;
}
export interface Person {
  id: PersonId; name: string; side: Side; role: string;
  here: boolean; alive: boolean; at: TownId | null;
  /** acts once a season */
  spent: boolean;
  /** 0 to 100: how far they trust you; they remember refusals */
  trust: number;
  skill: string;
}
export interface Army {
  id: string; side: Side; name: string; leader: string; leaderId: PersonId | null;
  men: number; at: TownId; to: TownId | null;
  /** 0 to 100 */
  drill: number; spirit: number;
  guns: number; dug: boolean;
  /** false: last known, from rumour */
  seen: boolean;
}
export interface Stores { powder: number; coin: number }

export type OrderKind = 'build' | 'send' | 'march' | 'raise' | 'drill' | 'dig';
/** one thing that can be ordered now. blocked = why not, in words, and never hidden */
export interface Choice {
  key: string; kind: OrderKind; title: string; does: string; cost: Partial<Stores>;
  town: TownId; person?: PersonId; army?: string; to?: TownId;
  /** what the person says about it */
  says?: string;
  blocked: string | null;
}
export interface Order { key: string; title: string }

/** news at the start of a season, brought by a person; choosing is required before orders */
export interface News {
  id: string; title: string; text: string; by: PersonId | null; real: boolean;
  choices: { key: string; title: string; does: string }[];
}
/** what the player sees when a season plays, in order, about 20 s together */
export type Beat =
  | { kind: 'move'; army: string; from: TownId; to: TownId; text: string }
  | { kind: 'ride'; person: PersonId; to: TownId; text: string }
  | { kind: 'town'; town: TownId; from: number; to: number; text: string }
  | { kind: 'built'; town: TownId; text: string }
  | { kind: 'stores'; powder: number; coin: number; men: number; text: string }
  | { kind: 'word'; text: string; town?: TownId };

export type Tactic = 'volley' | 'charge' | 'dig' | 'back';
/** step 1 battles: up to five rounds, an order each. Step 2 puts the live field here instead */
export interface Battle {
  town: TownId; title: string; ground: string; round: number;
  us: { army: string; leader: string; men: number; start: number; spirit: number; dug: boolean };
  them: { army: string; leader: string; men: number; start: number; spirit: number; dug: boolean };
  orders: { id: Tactic; title: string; does: string; blocked: string | null }[];
  told: string[];
  over: null | { won: boolean; text: string };
}
/** your war beside what happened. happened only ever comes from docs/HISTORY.md */
export interface Mirror { id: string; title: string; yours: string; follows: string; happened: string; same: boolean }
export interface Ending { id: 'free' | 'dear' | 'siege' | 'broken'; title: string; text: string; next: string }

export type Phase = 'news' | 'orders' | 'playing' | 'battle' | 'mirror' | 'end';
export interface War {
  v: 1; seed: number; rng: number; level: 'easy' | 'fair' | 'hard';
  season: Season; phase: Phase;
  stores: Stores;
  towns: Record<TownId, Town>; people: Record<PersonId, Person>; armies: Army[];
  /** true once fighting has begun; until then no order fires on regulars */
  war: boolean;
  orders: Order[]; ordersMax: number;
  news: News[]; battle: Battle | null; mirrors: Mirror[]; ending: Ending | null;
  /** what the British seem to mean to do, as rumour has it */
  rumour: string;
  /** the player's war so far, a line a season or more */
  chronicle: string[];
  /** rules-only state; the screens never read it */
  hidden: Record<string, unknown>;
}

export interface WarSim {
  create(seed: number, level: War['level']): War;
  /** every order open at this town, blocked ones too */
  choices(w: War, town: TownId): Choice[];
  /** one worthwhile suggestion, pointing at a real choice; null when nothing is left */
  hint(w: War): { text: string; town: TownId; key: string } | null;
  /** all of these return null, or why not in words */
  give(w: War, key: string): string | null;
  undo(w: War, key: string): string | null;
  answer(w: War, choice: string): string | null;
  /** end the season: runs until it is over or a battle starts; the beats to show since the last call */
  play(w: War): Beat[];
  tactic(w: War, t: Tactic): string | null;
  /** close the battle, the mirror on top, or go on after them; more beats when the season runs on */
  go(w: War): Beat[];
  save(w: War): string;
  /** null for anything not whole */
  load(s: string): War | null;
}

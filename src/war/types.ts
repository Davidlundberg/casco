/**
 * The campaign's contract: what the rules (src/war/sim) promise and the screens (src/war/ui) may use.
 * Design: docs/CAMPAIGN.md (version 2, "the long road"). The rules are pure and seeded; the same seed and
 * orders give the same war. The screens never work out a rule themselves: every price, effect, chance and
 * refusal comes from here in words.
 */
export type Side = 'us' | 'crown';
/** a season in peace, a month once there is war. n counts turns; month counts months since September 1765 */
export interface Turn { n: number; month: number; name: string; year: number; pace: 'season' | 'month' }

export type TownId = 'boston' | 'charlestown' | 'cambridge' | 'concord' | 'salem' | 'gloucester' | 'newburyport'
  | 'worcester' | 'plymouth' | 'providence' | 'portsmouth' | 'springfield' | 'ticonderoga';
export type PersonId = 'adams' | 'jadams' | 'hancock' | 'revere' | 'warren' | 'knox' | 'franklin' | 'church'
  | 'washington' | 'gage' | 'hutchinson';

export interface Built { id: string; name: string; level: 1 | 2 | 3 }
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
  /** 1 village, 2 town, 3 port town or market town, 4 city; grows with building and trade, never shrinks */
  size: 1 | 2 | 3 | 4;
  sizeName: string;
  built: Built[];
  /** building places in all, so the screens can show the empty ones */
  places: number;
  /** a trade route runs from here */
  route: boolean;
  /** our ring of eyes is set here */
  spy: boolean;
  /** one line: what the town is good for */
  gives: string;
}
export interface Person {
  id: PersonId; name: string; side: Side; role: string;
  /** can be given orders this turn */
  here: boolean; alive: boolean; at: TownId | null;
  /** in words: 'In Boston', 'At the Congress in Philadelphia', 'In London', 'Held in the Castle' */
  where: string;
  /** taken by the Crown */
  held: boolean;
  /** acts once a turn */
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
  /** has acted this turn */
  spent: boolean;
  /** keeps guarding its town, turn after turn, until given something else */
  guarding?: boolean;
}
export interface Stores { coin: number; powder: number; influence: number }

export type OrderKind = 'build' | 'send' | 'spy' | 'sabotage' | 'march' | 'raise' | 'drill' | 'dig' | 'attack';
/** one thing that can be ordered now. blocked = why not, in words, and never hidden */
export interface Choice {
  key: string; kind: OrderKind;
  /** which part of the sheet it belongs in */
  group: 'Build' | 'People' | 'Secret' | 'Army';
  title: string; does: string; cost: Partial<Stores>;
  /** null: not in a town (Congress, London) */
  town: TownId | null; person?: PersonId; army?: string; to?: TownId;
  /** which road it mostly serves, for the mark beside it */
  road?: 'arms' | 'purse' | 'union';
  /** the chance of it going wrong, in words: 'One chance in four they are caught' */
  risk?: string;
  /** giving this begins the war; the screens ask first */
  starts?: boolean;
  /** what the person says about it */
  says?: string;
  blocked: string | null;
}
export interface Order { key: string; title: string }

/** a standing choice, switched at any time; it takes effect when the turn plays */
export interface Policy { id: 'boycott' | 'smuggle' | 'muster'; title: string; does: string; on: boolean; blocked: string | null }

/** one way to win. part is 0 to 1 for the bar; need and now are whole sentences */
export interface Road { id: 'arms' | 'purse' | 'union'; title: string; need: string; now: string; part: number; done: boolean }
export interface Colony { id: string; name: string; /** 0 to 100; with us from 60 */ lean: number; with: boolean }
export interface Nation { id: 'stockbridge' | 'oneida' | 'mohawk'; name: string; stance: string; wants: string; trade: boolean }

/** news at the start of a turn, brought by a person; choosing is required before orders */
export interface News {
  id: string; title: string; text: string; by: PersonId | null;
  /** from the true history, on its true date */
  real: boolean;
  /** real: this answer is what was really done */
  choices: { key: string; title: string; does: string; real?: boolean }[];
}
/** what the player sees when a turn plays, in order, about 20 s together */
export type Beat =
  | { kind: 'move'; army: string; from: TownId; to: TownId; text: string }
  | { kind: 'ride'; person: PersonId; to: TownId; text: string }
  | { kind: 'town'; town: TownId; from: number; to: number; text: string }
  | { kind: 'built'; town: TownId; text: string }
  | { kind: 'grow'; town: TownId; size: 1 | 2 | 3 | 4; text: string }
  | { kind: 'secret'; town: TownId | null; ok: boolean; text: string }
  | { kind: 'meter'; what: 'temper' | 'will' | 'union'; from: number; to: number; text: string }
  | { kind: 'stores'; coin: number; powder: number; influence: number; men: number; text: string }
  | { kind: 'word'; text: string; town?: TownId };

export type Tactic = 'volley' | 'charge' | 'dig' | 'back';
/** plain battles: up to five rounds, an order each. The live field replaces this later */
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
export interface Ending {
  id: 'arms' | 'purse' | 'union' | 'goes-on' | 'broken'; won: boolean;
  title: string; text: string; next: string;
  /** how far each road got, a sentence each */
  roads: string[];
}

export type Phase = 'news' | 'orders' | 'playing' | 'battle' | 'mirror' | 'end';
export interface War {
  v: 2; seed: number; rng: number; level: 'easy' | 'fair' | 'hard';
  when: Turn; phase: Phase;
  stores: Stores;
  /** what the last turn brought in and cost, for the top bar: '+6 coin a turn' */
  income: { coin: number; powder: number; influence: number };
  towns: Record<TownId, Town>; people: Record<PersonId, Person>; armies: Army[];
  /** true once fighting has begun; until then no order fires on regulars */
  war: boolean;
  /** the Crown's temper, 0 to 100, and what it will do at this level, in a sentence */
  temper: number; temperSays: string;
  /** London's will to hold on, 100 down to 0, and what moves it now, in a sentence */
  will: number; willSays: string;
  /** the thirteen, Massachusetts first */
  colonies: Colony[];
  nations: Nation[];
  /** the three ways to win, always in the order arms, purse, union; kept true after every call */
  roads: Road[];
  policies: Policy[];
  /** orders given this turn, in order */
  orders: Order[];
  news: News[]; battle: Battle | null; mirrors: Mirror[]; ending: Ending | null;
  /** what the British seem to mean to do, as rumour has it; begins 'For certain:' when a spy has it */
  rumour: string;
  /** the player's war so far, a line a turn or more */
  chronicle: string[];
  /** rules-only state; the screens never read it */
  hidden: Record<string, unknown>;
}

export interface WarSim {
  create(seed: number, level: War['level']): War;
  /** every order open at this town, blocked ones too */
  choices(w: War, town: TownId): Choice[];
  /** orders that are in no town: Congress, London, the other colonies */
  abroad(w: War): Choice[];
  /** one worthwhile suggestion, pointing at a real choice; null when nothing is left. road says what it serves */
  hint(w: War): { text: string; town: TownId | null; key: string; road: 'arms' | 'purse' | 'union' } | null;
  /** all of these return null, or why not in words */
  give(w: War, key: string): string | null;
  undo(w: War, key: string): string | null;
  /** switch a standing choice */
  policy(w: War, id: Policy['id']): string | null;
  answer(w: War, choice: string): string | null;
  /** end the turn: runs until it is over or a battle starts; the beats to show since the last call */
  play(w: War): Beat[];
  tactic(w: War, t: Tactic): string | null;
  /** close the battle, the mirror on top, or go on after them; more beats when the turn runs on */
  go(w: War): Beat[];
  save(w: War): string;
  /** null for anything not whole */
  load(s: string): War | null;
}

/** Small helpers: luck, the roads, who stands where, steps and London, and the state only the rules read. */
import type { BuildKind, Force, Game, NationId, Order, Person, PersonId, PlaceId } from '../types';
import { BUILDINGS, COMPANY, PLACES } from './data';

export interface March { id: string; path: PlaceId[]; bySea: boolean; guess: number; men: number; why: string; /** a fleet putting its men ashore, to stay */ landing?: boolean }
/** what the governor's friends got in a town they worked on, and who stopped them */
export interface Pressed { took: number; by: 'men' | 'fishery' | 'jadams' | 'meeting' | 'column' | 'quiet' | 'floor' | null }
export interface Fight { place: PlaceId; attacker: 'us' | 'crown'; ours: string[]; theirs: string; militia: number; /** where on its path a column is */ march: number }

export interface Hidden {
  /** how well Franklin calms, in quarter steps a season, and until which turn */
  calm: { weight: number; until: number | null };
  /** quarter steps of patience won so far */
  quarters: number;
  flags: string[];
  /** put up this season, so it can be taken back */
  bought: { place: PlaceId; kind: BuildKind; price: number }[];
  /** the turn in which building costs half */
  half: number | null;
  swapped: boolean;
  /** changes of the table this season, so they can be taken back */
  table: { who: PersonId; out: PersonId | null; order: Order | null; last: { act: string; place: string } | null; drilled: string[]; beats: number }[];
  /** coin paid for orders this season, by piece: it comes back with the order */
  paid: Record<string, number>;
  /** companies armed by the armory of a town */
  arms: Partial<Record<PlaceId, number>>;
  steady: Partial<Record<PlaceId, number>>;
  /** the season in which a town's meeting house last saved it from a step */
  saved: Partial<Record<PlaceId, number>>;
  pressed: PlaceId[];
  press: PlaceId[];
  /** how many steps each of them falls */
  pressSteps: number;
  marches: March[];
  seaSafe: number;
  /** the last season in which no march finds a powder store of ours */
  stash: number;
  weaker: { share: number; from: number; until: number }[];
  /** the last season in which columns are a third smaller */
  letters: number | null;
  /** the last season in which a card stops the governor's friends, and in which it keeps the regulars in camp */
  quiet: number;
  truce: number;
  /** coin that comes in each season until a turn */
  gifts: { text: string; coin: number; until: number }[];
  envoys: Record<NationId, number>;
  /** peoples whose question waits for the next season */
  ask: NationId[];
  asked: NationId | null;
  last: Record<string, { act: string; place: string }>;
  // the season being played out
  /** towns held when it began to move */
  before: PlaceId[];
  queue: Fight[];
  fight: Fight | null;
  marched: Record<string, PlaceId>;
  warned: PlaceId[];
  /** someone watches the garrison: we know what the regulars mean to do */
  watched: boolean;
  /** towns a column marched into this season: they lose no more than it takes */
  raided: PlaceId[];
  pressedBy: Partial<Record<PlaceId, Pressed>>;
  hid: PlaceId[];
  /** what cost a step of London's patience this season */
  bold: string[];
  /** we attacked the regulars, which is war whatever patience is left */
  attacked: boolean;
  /** words spoken this season, which count once the fighting is over */
  speeches: { act: string; place: PlaceId }[];
  calmed: number;
  stores: number;
  columns: string[];
  /** posts of the Crown: the last season each one stays */
  posts: Record<string, number>;
  /** the first season with the port shut, while it is */
  shutSince: number | null;
  /** the season from which London means to shut it, unless its patience is won back */
  shutAt: number | null;
  warSince: number | null;
  /** London lost a step since its last plan: the regulars have a reason to march */
  provoked: boolean;
  /** the regulars have been driven out of Boston: from then on they come by sea */
  evacuated: boolean;
  /** the last season of a siege that would make them sail */
  around: number;
  /** men landing from the sea when the season `lands` ends, and how many fleets there have been */
  fleet: { to: PlaceId; men: number; lands: number } | null;
  fleets: number;
  /** a building raised for nothing in a town the player taps */
  picking: BuildKind | null;
  /** advice given: in how many seasons, and when last */
  hinted: Record<string, { seasons: number; last: number }>;
  fought: { won: number; lost: number };
  // once only
  washington: boolean;
  mohicans: boolean;
  nextId: number;
}
export const hid = (g: Game): Hidden => g.hidden as Hidden;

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
export const plural = (n: number, one: string, many = `${one}s`): string => `${fmt(n)} ${n === 1 ? one : many}`;

const SEASONS = ['summer', 'autumn', 'winter', 'spring'] as const;
export const seasonOf = (turn: number): Game['season'] => SEASONS[turn % 4];
export const yearOf = (turn: number): number => 1773 + Math.floor((turn + 1) / 4);
export const capital = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
/** "Autumn 1774" */
export const whenOf = (turn: number): string => `${capital(seasonOf(turn))} ${yearOf(turn)}`;

const COUNT = ['no', 'one', 'two', 'three', 'four'];
/** a small number in words */
export const count = (n: number): string => COUNT[n] ?? fmt(n);
export const steps = (n: number): string => (n === 1 ? 'a step' : `${count(n)} steps`);

export const listed = (names: string[]): string => (names.length < 3 ? names.join(' and ') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);

export const companies = (g: Game): Force[] => g.forces.filter((f) => f.side === 'us');
export const companiesAt = (g: Game, p: PlaceId): Force[] => g.forces.filter((f) => f.side === 'us' && f.at === p);
export const crownAt = (g: Game, p: PlaceId): Force | undefined => g.forces.find((f) => f.side === 'crown' && f.at === p && f.role !== 'column');
/** the Crown's base: the regulars its columns march from, in Boston or where a fleet put them ashore */
export const garrison = (g: Game): Force | undefined => g.forces.find((f) => f.role === 'garrison');
export const force = (g: Game, id: string): Force | undefined => g.forces.find((f) => f.id === id);
/** the companies that will stand in a place once the marches ordered are done */
export const willBe = (g: Game, p: PlaceId): Force[] =>
  companies(g).filter((c) => (g.orders.find((o) => o.piece === c.id && o.act === 'march')?.place ?? c.at) === p);
export const removeForce = (g: Game, id: string): void => { g.forces = g.forces.filter((f) => f.id !== id); };

export const isHeld = (g: Game, p: Person): boolean => p.heldUntil !== null && g.turn < p.heldUntil;
/** at the table and able to act */
export const atWork = (g: Game, id: PersonId): boolean => { const p = g.people[id]; return p.seated && !p.fallen && !isHeld(g, p); };

export const built = (g: Game, p: PlaceId, k: BuildKind): number => g.places[p].built.find((b) => b.kind === k)?.level ?? 0;
/** the level that is at work: what went up this season does not count yet */
export const working = (g: Game, p: PlaceId, k: BuildKind): number => built(g, p, k) - hid(g).bought.filter((b) => b.place === p && b.kind === k).length;
export const buildName = (k: BuildKind): string => BUILDINGS[k].name;

/** shortest path, the start left out; `shut` closes places on the way (never the goal) */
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

/** the nearest place to `from`, itself included, that passes */
export function nearest(from: PlaceId, ok: (p: PlaceId) => boolean): PlaceId | null {
  const seen = new Set<PlaceId>([from]);
  const edge: PlaceId[] = [from];
  while (edge.length) {
    const a = edge.shift()!;
    if (ok(a)) return a;
    for (const b of PLACES[a].roads) if (!seen.has(b)) { seen.add(b); edge.push(b); }
  }
  return null;
}
/** the held town closest to here that has no powder store yet */
export const cacheAt = (g: Game, near: PlaceId): PlaceId | null => nearest(near, (p) => g.places[p].held && !g.places[p].fort && !g.places[p].store);
/** the company closest to here that has no cannon yet */
export function gunsFor(g: Game, near: PlaceId): Force | undefined {
  const bare = (p: PlaceId): Force | undefined => companiesAt(g, p).find((c) => !c.guns);
  const at = nearest(near, (p) => !!bare(p));
  return at ? bare(at) : undefined;
}
/** where a beaten or pushed out company goes */
export const safeFrom = (g: Game, p: PlaceId): PlaceId => nearest(p, (q) => q !== p && !crownAt(g, q)) ?? 'cambridge';

const NTH = ['', '2nd ', '3rd ', '4th ', '5th '];
/** no two companies have the same name, in full or in short */
export function newCompany(g: Game, at: PlaceId, men: number): Force {
  const h = hid(g), short = NTH.map((n) => n + nameOf(at)).find((n) => !companies(g).some((c) => c.short === n))!;
  const f: Force = {
    id: `c${h.nextId++}`, side: 'us', name: `${short} militia`, short, at, men: Math.min(COMPANY.cap, men), drill: 0, armed: false, guns: false, role: 'company',
  };
  g.forces.push(f);
  return f;
}

export const storesOurs = (g: Game): number => Object.values(g.places).filter((p) => p.store === 'us').length;

export function refreshHeld(g: Game): void {
  for (const p of Object.values(g.places)) p.held = !crownAt(g, p.id) && (p.support >= 2 || companiesAt(g, p.id).length > 0);
}
export const heldIds = (g: Game): PlaceId[] => Object.values(g.places).filter((p) => p.held).map((p) => p.id);

export const word = (g: Game, place: PlaceId | 'london' | 'philadelphia' | NationId | null, good: boolean | null, text: string, gone?: string): void => {
  g.beats.push({ kind: 'word', place, good, text, ...(gone ? { gone } : {}) });
};
export const coinBeat = (g: Game, text: string): void => { g.beats.push({ kind: 'coin', text }); };

/** a town comes toward us, never past `top` */
export function gain(g: Game, p: PlaceId, n: number, why: string, top = 3): void {
  const place = g.places[p];
  const to = Math.min(top, place.support + n);
  if (place.fort || to <= place.support) return;
  g.beats.push({ kind: 'support', place: p, from: place.support, to, text: `${why}: ${place.name} comes ${steps(to - place.support)} to you.` });
  place.support = to;
}

export const steadied = (g: Game, p: PlaceId): boolean => (hid(g).steady[p] ?? -1) >= g.turn;
/** of n steps, how many the meeting house keeps: one a season, and a small one needs a season to recover */
function keeps(g: Game, p: PlaceId, n: number): number {
  const last = hid(g).saved[p] ?? -9, level = working(g, p, 'meeting');
  return n > 0 && level && last < g.turn - (level > 1 ? 0 : 1) ? 1 : 0;
}
/** how many of n steps the Crown would really take as things stand */
export const wouldFall = (g: Game, p: PlaceId, n: number): number =>
  g.places[p].fort || steadied(g, p) ? 0 : Math.min(n - keeps(g, p, n), g.places[p].support + 3);

/** a town falls away, and nothing keeps it: the price of your own answers */
export function fall(g: Game, p: PlaceId, n: number, why: string): void {
  const place = g.places[p], to = Math.max(-3, place.support - n);
  if (place.fort || to >= place.support) return;
  g.beats.push({ kind: 'support', place: p, from: place.support, to, text: `${why}: ${place.name} falls ${steps(place.support - to)}.` });
  place.support = to;
}

/** the Crown takes steps from a town, unless someone or something keeps them; tells who stopped it and how much it took */
export function lose(g: Game, p: PlaceId, n: number, why: string): Pressed {
  const h = hid(g), place = g.places[p], was = place.support;
  if (place.fort) return { took: 0, by: 'floor' };
  if (steadied(g, p)) {
    word(g, p, true, `${why}: ${place.name} loses nothing, because John Adams made it firm.`);
    return { took: 0, by: 'jadams' };
  }
  const kept = keeps(g, p, n);
  if (kept) {
    h.saved[p] = g.turn;
    word(g, p, true, kept === n ? `${why}: the meeting house keeps ${place.name} from falling.` : `${why}: the meeting house saves ${place.name} ${steps(kept)}.`);
  }
  fall(g, p, n - kept, why);
  return { took: was - place.support, by: kept ? 'meeting' : was <= -3 ? 'floor' : null };
}

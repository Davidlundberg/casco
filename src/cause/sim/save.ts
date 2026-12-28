/** Saving and loading. A damaged save would leave a screen with no way out, so it is checked whole and tried on a copy. */
import type { Game } from '../types';
import { fresh } from './create';
import { BUILD_KINDS, LAST_TURN, NATION_IDS, PATIENCE, PERSON_IDS, PLACE_IDS } from './data';
import { refresh } from './goal';
import { copyOf } from './season';

type Obj = Record<string, unknown>;
type Check = (x: unknown) => boolean;
const isObject = (x: unknown): x is Obj => typeof x === 'object' && x !== null && !Array.isArray(x);
const isText: Check = (x) => typeof x === 'string';
const isBool: Check = (x) => typeof x === 'boolean';
const isNumber = (least = -Infinity, most = Infinity): Check => (x) => typeof x === 'number' && Number.isFinite(x) && x >= least && x <= most;
const oneOf = (all: readonly unknown[]): Check => (x) => all.includes(x);
const orNull = (f: Check): Check => (x) => x === null || f(x);
const list = (f: Check, least = 0): Check => (x) => Array.isArray(x) && x.length >= least && x.every(f);
const shape = (parts: Record<string, Check>): Check => (x) => isObject(x) && Object.entries(parts).every(([k, f]) => f(x[k]));

const isPlace = oneOf(PLACE_IDS), isSite = oneOf([...PLACE_IDS, ...NATION_IDS, 'london', 'philadelphia']), isPerson = oneOf(PERSON_IDS);
const isBuilt = shape({ kind: oneOf(BUILD_KINDS), level: oneOf([1, 2, 3]), fresh: isBool });
const isOrder = shape({ key: isText, piece: isText, act: isText, place: isSite, title: isText, again: isBool });
const isForce = shape({ id: isText, side: oneOf(['us', 'crown']), name: isText, short: isText, at: isPlace, men: isNumber(0), drill: isNumber(0, 3), armed: isBool, guns: isBool, role: oneOf(['company', 'garrison', 'column', 'post']) });
const isMarch = shape({ id: isText, path: list(isPlace, 1), bySea: isBool, guess: isNumber(0), men: isNumber(0), why: isText });
const isFight = shape({ place: isPlace, attacker: oneOf(['us', 'crown']), ours: list(isText), theirs: isText, militia: isNumber(0), march: isNumber(0) });
const pair: Check = (x) => list(isNumber(0), 2)(x) && (x as unknown[]).length === 2;
const isWing = shape({ name: isText, ours: isNumber(0), theirs: isNumber(0), oursAtFirst: isNumber(0), theirsAtFirst: isNumber(0), cover: isNumber(0, 1), plan: oneOf(['volley', 'hold', 'charge']), order: oneOf(['volley', 'hold', 'charge']), seen: isBool, broken: oneOf([null, 'us', 'them']), fell: pair });
const isPreview = shape({ place: isPlace, ours: isNumber(0), theirs: isNumber(0), militia: isNumber(0), worth: pair, chance: isNumber(0, 1), verdict: isText, ourLoss: pair, theirLoss: pair, ifWon: isText, ifLost: isText, for: list(isText), against: list(isText) });
const isBattle = shape({ place: isPlace, title: isText, ground: isText, attacker: oneOf(['us', 'crown']), stage: oneOf(['ask', 'fight', 'over']), round: isNumber(0), rounds: isNumber(1), wings: (x) => list(isWing, 3)(x) && (x as unknown[]).length === 3, preview: isPreview, edge: isNumber(0), told: list(isText), over: orNull(shape({ won: isBool, text: isText })), moved: isBool, heart: isNumber(0) });
const isCard = shape({ id: isText, title: isText, by: orNull(isText), from: isText, text: isText, answers: list(shape({ id: isText, title: isText, gains: list(isText), costs: list(isText), blocked: orNull(isText) })), after: orNull(shape({ did: isText, happened: isText })) });
const isPick = shape({ left: isNumber(1), text: isText, places: list(isPlace, 1), chosen: list(isPlace) });
const isEnding = shape({ won: isBool, result: isText, title: isText, text: isText, promises: list(isText), history: isText });
const WHERE: Record<string, Record<string, Check>> = {
  move: { from: isSite, to: isSite, men: isNumber(0) }, fight: { place: isPlace, won: isBool, ourLoss: isNumber(0), theirLoss: isNumber(0) },
  support: { place: isPlace, from: isNumber(-3, 3), to: isNumber(-3, 3) }, secret: { place: isPlace, ok: isBool }, london: { from: isNumber(0), to: isNumber(0) },
  coin: {}, person: { id: isPerson, good: isBool }, word: { place: orNull(isSite), good: orNull(isBool) },
};
const isBeat: Check = (x) => isObject(x) && typeof x.kind === 'string' && !!WHERE[x.kind] && shape({ text: isText, ...WHERE[x.kind] })(x);

/** as much as the sample has, of the same kinds; what is null or an empty object in it may be anything here, and is tried below */
function like(sample: unknown, x: unknown): boolean {
  if (sample === null) return x !== undefined;
  if (Array.isArray(sample)) return Array.isArray(x);
  if (isObject(sample)) return isObject(x) && Object.keys(sample).every((k) => like(sample[k], x[k]));
  return typeof sample === 'number' ? isNumber()(x) : typeof x === typeof sample;
}

const HIDDEN: Record<string, Check> = {
  flags: list(isText), bought: list(shape({ place: isPlace, kind: oneOf(BUILD_KINDS), price: isNumber(0) })), pressed: list(isPlace), press: list(isPlace), pressSteps: isNumber(0, 3),
  marches: list(isMarch), weaker: list(shape({ share: isNumber(0, 1), from: isNumber(), until: isNumber() })), gifts: list(shape({ text: isText, coin: isNumber(), until: isNumber() })),
  queue: list(isFight), fight: orNull(isFight), columns: list(isText), before: list(isPlace), warned: list(isPlace), raided: list(isPlace), hid: list(isPlace), bold: list(isText),
  speeches: list(shape({ act: isText, place: isPlace })), ask: list(oneOf(NATION_IDS)), asked: orNull(oneOf(NATION_IDS)), picking: orNull(oneOf(BUILD_KINDS)),
  letters: orNull(isNumber()), half: orNull(isNumber()), shutSince: orNull(isNumber()), shutAt: orNull(isNumber()), warSince: orNull(isNumber()),
  fleet: orNull(shape({ to: isPlace, men: isNumber(0), lands: isNumber() })),
  table: list(shape({ who: isPerson, out: orNull(isPerson), order: orNull(isOrder), last: orNull(shape({ act: isText, place: isText })), drilled: list(isText), beats: isNumber(0) })),
};

/** a new game to compare with; what may later be null is null in it */
function sample(level: Game['level']): Game {
  const g = fresh(1, level);
  for (const p of Object.values(g.places)) p.store = null;
  return g;
}

function whole(g: unknown): g is Game {
  if (!isObject(g) || !oneOf(['easy', 'fair', 'hard'])(g.level) || !like(sample(g.level as Game['level']), g)) return false;
  const places = Object.values(g.places as Obj) as Obj[], people = Object.values(g.people as Obj) as Obj[];
  if (g.v !== 1 || !isNumber(-1, LAST_TURN)(g.turn) || !isNumber(0)(g.coin) || !isNumber(0, PATIENCE)(g.patience)) return false;
  if (!places.every(shape({ support: isNumber(-3, 3), store: oneOf([null, 'us', 'crown']), roads: list(isPlace, 1), built: list(isBuilt), can: list(oneOf(BUILD_KINDS)) }))) return false;
  if (!people.every(shape({ at: isSite, heldUntil: orNull(isNumber()) })) || !Object.values(g.nations as Obj).every(shape({ promise: oneOf(['none', 'given', 'kept', 'broken']) }))) return false;
  if (!list(isForce)(g.forces) || !list(isOrder)(g.orders) || !list(isBeat)(g.beats) || !list(isText)(g.story) || !shape(HIDDEN)(g.hidden)) return false;
  // whoever fights must be there
  const h = g.hidden as Obj, ids = (g.forces as Obj[]).map((f) => f.id);
  const real = (f: Obj | null): boolean => !f || (ids.includes(f.theirs) && (f.ours as unknown[]).every((id) => ids.includes(id)));
  switch (g.phase) {
    case 'battle': return isBattle(g.battle) && isObject(h.fight) && real(h.fight);
    case 'card': return isCard(g.card);
    case 'pick': return isPick(g.pick);
    case 'end': return isEnding(g.ending);
    default: return g.phase === 'orders' || g.phase === 'news';
  }
}

export const save = (g: Game): string => JSON.stringify(g);

/** null for anything that is not a whole game */
export function load(text: string): Game | null {
  try {
    const g: unknown = JSON.parse(text);
    if (!whole(g)) return null;
    // whatever the checks above missed breaks here, on a copy, and not on the player's screen
    refresh(copyOf(g));
    return g;
  } catch {
    return null;
  }
}

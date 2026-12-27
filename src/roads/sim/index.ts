/** The rules of the 1774 slice. */
import type { Game, PlaceId, Sim } from '../types';
import { cardFor } from './cards';
import { COMPANIES, GARRISON, LEADERS, PLACE_IDS, PLACES, START_TRAINING } from './data';
import { choose } from './crown';
import { goalOf, resultOf } from './goal';
import { sync, type Hidden } from './lib';
import { options, pieces } from './options';
import { preview } from './preview';
import { play, setMonth } from './turn';

function create(seed: number, level: Game['level']): Game {
  const hidden: Hidden = { stores: { concord: 'concord', salem: 'salem' }, plan: { kind: 'stay' }, second: null, column: null, ages: {}, posts: 0, won: 0, lost: 0, committees: 0, april: 'none' };
  const g: Game = {
    v: 1, seed, rng: seed | 0, level, turn: 0, month: '', year: 1774, turnsLeft: 8, phase: 'card', card: null,
    places: Object.fromEntries(PLACE_IDS.map((id) => [id, { id, ...PLACES[id], roads: [...PLACES[id].roads], works: 0 }])) as unknown as Game['places'],
    leaders: Object.fromEntries((['adams', 'warren', 'revere'] as const).map((id) => [id, { id, name: LEADERS[id].name, gift: LEADERS[id].gift, at: 'boston', held: false }])) as unknown as Game['leaders'],
    forces: [
      ...COMPANIES.map((c) => ({ ...c, side: 'us' as const, training: START_TRAINING, tired: false, supplied: true })),
      { id: 'garrison', side: 'crown', name: 'The Boston garrison', leader: 'Gage', at: 'boston', men: GARRISON, training: 0, tired: false, supplied: true, role: 'garrison' },
    ],
    intents: [], orders: [], goal: { title: '', now: '', needs: [], danger: null }, beats: [], story: [], ending: null, hidden,
  };
  setMonth(g);
  sync(g);
  choose(g);
  g.card = cardFor(0, g);
  g.goal = goalOf(g);
  return g;
}

const isObject = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const isPlace = (x: unknown): boolean => PLACE_IDS.includes(x as PlaceId);

/** is this a whole game? A damaged one would leave a screen with no way out. */
function whole(g: unknown): g is Game {
  if (!isObject(g) || g.v !== 1 || !['easy', 'fair', 'hard'].includes(g.level as string)) return false;
  const { places, leaders, forces, goal, hidden, phase } = g;
  if (!isObject(places) || !PLACE_IDS.every((id) => isObject(places[id]))) return false;
  if (!isObject(leaders) || !Object.keys(LEADERS).every((id) => { const l = leaders[id]; return isObject(l) && isPlace(l.at); })) return false;
  if (!Array.isArray(forces) || !forces.every((f) => isObject(f) && isPlace(f.at))) return false;
  if (![g.orders, g.intents, g.beats, g.story].every(Array.isArray)) return false;
  if (!isObject(goal) || !Array.isArray(goal.needs) || !isObject(hidden) || !isObject(hidden.stores) || !isObject(hidden.plan)) return false;
  return phase === 'orders' || (phase === 'card' && isObject(g.card)) || (phase === 'end' && isObject(g.ending));
}

/** null for anything that is not a whole game; fields newer than the save are filled in */
function load(text: string): Game | null {
  try {
    const g: unknown = JSON.parse(text);
    if (!whole(g)) return null;
    g.goal.danger ??= null;
    if (g.ending) g.ending.result ??= resultOf(g.ending.id, g.goal.needs.filter((n) => n.done).length);
    return g;
  } catch {
    return null;
  }
}

/** the danger line follows the orders as they are given and taken back */
const recount = (g: Game): void => { g.goal = goalOf(g); };

export const sim: Sim = {
  create,
  read(g) {
    if (g.phase !== 'card') return;
    g.card = null;
    g.phase = 'orders';
  },
  options,
  give(g, key) {
    if (g.phase === 'end') return 'The story is over.';
    if (g.phase === 'card') return 'Read the news first.';
    const piece = key.split(':')[1] ?? '';
    const o = options(g, piece).find((x) => x.key === key);
    if (!o) return 'That cannot be done from here.';
    if (o.blocked) return o.blocked;
    g.orders = [...g.orders.filter((x) => x.piece !== piece), { key, piece, title: o.title }];
    recount(g);
    return null;
  },
  undo(g, piece) {
    g.orders = g.orders.filter((o) => o.piece !== piece);
    recount(g);
  },
  preview,
  play,
  idle: (g) => (g.phase === 'end' ? [] : pieces(g).filter((p) => !g.orders.some((o) => o.piece === p))),
  save: (g) => JSON.stringify(g),
  load,
};

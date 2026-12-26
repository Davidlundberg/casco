/**
 * Compact, checked text form of the whole game. Terrain comes from the map data and trees from the seed, so only what has
 * changed is written. Anything a later version adds is filled in from a fresh game, so old saves carry over.
 */
import { MAP } from '../types';
import type { Game } from '../types';
import { blank } from './create';
import { asG, centreOf, type G } from './state';
import { schedule } from './foes';

/** runs of equal values as "value*count" */
function pack(seen: ArrayLike<number>): string {
  const out: string[] = [];
  for (let i = 0; i < seen.length;) {
    let j = i + 1;
    while (j < seen.length && seen[j] === seen[i]) j++;
    out.push(`${seen[i]}*${j - i}`);
    i = j;
  }
  return out.join(',');
}
function unpack(s: string): Uint8Array | null {
  const out = new Uint8Array(MAP * MAP);
  let at = 0;
  for (const run of s.split(',')) {
    const [v, n] = run.split('*').map(Number);
    if (!(v >= 0 && v <= 2) || !Number.isInteger(n) || n < 1 || at + n > out.length) return null;
    out.fill(v, at, at + n);
    at += n;
  }
  return at === out.length ? out : null;
}

export function save(game: Game): string {
  const g = asG(game);
  const { terrain: _terrain, res, seen, fx: _fx, ...rest } = g;
  return JSON.stringify({ ...rest, seen: pack(seen), part: res.filter((r) => r.left !== r.full).map((r) => [r.id, r.left]) });
}

const num = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);
const obj = (o: unknown): o is Record<string, unknown> => typeof o === 'object' && o !== null && !Array.isArray(o);

function sound(d: Record<string, unknown>): boolean {
  const list = (k: string) => Array.isArray(d[k]) && (d[k] as unknown[]).every(obj);
  if (d.v !== 1 || !['play', 'won', 'lost'].includes(d.phase as string) || ![1, 2, 3, 4].includes(d.age as number)) return false;
  if (!['seed', 'rng', 'time', 'next', 'met', 'rev'].every((k) => num(d[k]))) return false;
  if (!['buildings', 'villagers', 'companies', 'ships', 'carts', 'notes', 'places', 'nations', 'routes'].every(list)) return false;
  if (typeof d.seen !== 'string' || !Array.isArray(d.part)) return false;
  const s = d.stores, x = d.x;
  if (!obj(s) || !num(s.food) || !num(s.timber) || !num(s.coin)) return false;
  if (!obj(x) || !num(x.acc) || !num(x.tick) || !Array.isArray(x.queue) || !Array.isArray(x.gone)) return false;
  const placed = (o: unknown) => obj(o) && num(o.id) && num(o.x) && num(o.y);
  if (![d.buildings, d.villagers, d.companies, d.ships, d.carts].every((l) => (l as unknown[]).every(placed))) return false;
  if (!(d.buildings as Record<string, unknown>[]).some((b) => b.type === 'centre' && Array.isArray(b.queue))) return false;
  if (!obj(d.chapters) || !obj(d.eventsDone) || !obj(d.stats) || !Array.isArray(d.tech)) return false;
  return (d.villagers as Record<string, unknown>[]).every((v) => obj(v.job) && Array.isArray(v.path));
}

export function load(raw: string): Game | null {
  try {
    const d: unknown = JSON.parse(raw);
    if (!obj(d) || !sound(d)) return null;
    const { part, seen: packed, ...rest } = d as unknown as Omit<G, 'seen'> & { seen: string; part: [number, number][] };
    const seen = unpack(packed);
    if (!seen) return null;
    const base = blank(rest.seed, rest.startAge ?? 3);
    const g: G = {
      ...base, ...rest,
      stores: { ...base.stores, ...rest.stores }, stats: { ...base.stats, ...rest.stats }, x: {
        ...base.x, ...rest.x,
        war: { ...base.x.war, ...rest.x.war },
        trade: { ...base.x.trade, ...rest.x.trade }, nations: { ...base.x.nations, ...rest.x.nations }, spy: { ...base.x.spy, ...rest.x.spy },
        tasks: { ...base.x.tasks, ...rest.x.tasks }, study: { ...base.x.study, ...rest.x.study },
      },
      chapters: { ...base.chapters, ...rest.chapters },
      // places and nations added later appear; the rest keep what happened to them
      places: base.places.map((p) => rest.places.find((q) => q.id === p.id) ?? p),
      nations: base.nations.map((n) => rest.nations.find((q) => q.id === n.id) ?? n),
      terrain: base.terrain, res: base.res, seen, fx: [],
    };
    const gone = new Set(g.x.gone);
    g.res = g.res.filter((r) => !gone.has(r.id));
    const left = new Map(part);
    for (const r of g.res) r.left = left.get(r.id) ?? r.left;
    return g;
  } catch {
    return null;
  }
}

/** remember this moment inside the game */
export function keep(g: G): void {
  g.x.snap = null;
  // without the time still to be simulated, or a retry would run straight on
  g.x.snap = save({ ...g, x: { ...g.x, acc: 0 } } as G);
}

/** seconds of peace after taking a chapter up again */
const RESPITE = 240;

/**
 * Back to the start of the current chapter. Whatever was bearing down on the town then is put off, the companies are
 * whole and the meeting house sound, so that the same end does not follow at once.
 */
export function retry(game: Game): Game | null {
  const snap = asG(game).x.snap;
  if (!snap) return null;
  const loaded = load(snap);
  if (!loaded) return null;
  const g = asG(loaded);
  g.x.snap = snap;
  g.x.war.flags.falls = (asG(game).x.war.flags.falls ?? 0) + 1;
  g.companies = g.companies.filter((c) => c.side === 'town' || c.band);
  for (const c of g.companies) if (c.side === 'town') { c.men = c.maxMen; c.resolve = 100; c.reform = 0; c.doing = 'hold'; c.target = null; c.path = []; }
  const centre = centreOf(g);
  centre.hp = centre.maxHp; centre.fire = 0;
  g.companies = g.companies.filter((c) => c.id !== g.x.war.flags.watch);
  delete g.x.war.flags.watch;
  g.x.fight = null;
  g.attack = null;
  schedule(g, undefined, RESPITE);
  return g;
}

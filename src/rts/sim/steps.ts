/** A chapter is a list of things to do. These are the common ones, and the helpers the others are built from. */
import type { BuildingType, Goal, Mark, P, PlaceAct, PlaceId, Stores } from '../types';
import { BUILDINGS } from './balance';
import { placeActs } from './places';
import { dist, footCompanies, townCompanies, working, type C, type G, type V } from './state';
import type { Age } from '../types';
import type { Scene } from './war';
import { HOME } from './world';

export interface Step {
  text: string;
  /** once, when the step begins */
  enter?(g: G, s: Scene): void;
  tick?(g: G, s: Scene, dt: number): void;
  done(g: G, s: Scene): boolean;
  /** what the goal line should ask; a build lead is turned into "save for it" when it cannot be paid */
  goal(g: G, s: Scene): Goal | null;
  marks?(g: G, s: Scene): Mark[];
  /** ground given up on purpose: nothing here is a defeat */
  yields?: boolean;
}
export interface ChapterDef {
  id: string; age: Age; place: PlaceId | null;
  /** trigger: these are done, and this many seconds of the age have passed */
  after?: string[]; delay?: number;
  steps: Step[];
  reward: Partial<Stores>;
  /** finishing it wins the game */
  wins?: boolean;
}

export const mark = (id: string, at: P, kind: Mark['kind'], text: string, done = false): Mark => ({ id, at: { ...at }, kind, text, done });
export const look = (text: string, at: P): Goal => ({ id: 'watch', text, lead: { open: 'look', at: { x: at.x, y: at.y } } });
export const build = (type: BuildingType, text: string): Goal => ({ id: `build-${type}`, text, lead: { open: 'build', type } });

/**
 * A site already staked waits its turn behind earlier ones: ask for the store that the whole line ahead of it is short
 * of, which need not be one it uses itself.
 */
export function staked(g: G, type: BuildingType): Goal | null {
  const site = type === 'stockade' ? (g.ring?.waiting ? 'ring' : undefined) : g.buildings.find((b) => b.type === type && b.waiting)?.id;
  if (site === undefined) return null;
  const need = { food: 0, timber: 0, coin: 0 };
  for (const id of g.x.queue) {
    const cost = BUILDINGS[id === 'ring' ? 'stockade' : g.buildings.find((b) => b.id === id)!.type].cost;
    for (const k of ['food', 'timber', 'coin'] as const) need[k] += cost[k] ?? 0;
    if (id === site) break;
  }
  const short = (['coin', 'timber', 'food'] as const).find((k) => g.stores[k] < need[k]);
  return short ? { id: 'save', text: `Gather ${short} for what is staked`, lead: { open: 'workers', store: short } } : null;
}
export const ready = (g: G) => footCompanies(g).filter((c) => c.reform <= 0 && c.doing !== 'refill' && c.doing !== 'retreat');
export const nearestCompany = (g: G, at: P, not: C[] = []) => ready(g).filter((c) => !not.includes(c)).sort((a, b) => dist(a, at) - dist(b, at))[0] ?? null;

/** send a company there; once on its way there is only the watching */
export function march(g: G, at: P, text: string, near = 3, not: C[] = []): Goal | null {
  const c = nearestCompany(g, at, not);
  if (!c) return null;
  // watching is only right while it is fighting, on its way, or standing there: a post on the spot proves nothing, since
  // after a fight a company stops wherever it was
  if (c.doing === 'fight' || (c.doing === 'march' ? dist(c.post, at) <= near + 1 : dist(c, at) <= near)) return look(text, at);
  return { id: 'march', text, lead: { open: 'select', id: c.id }, order: { who: { kind: 'company', id: c.id }, to: { kind: 'ground', x: at.x, y: at.y } } };
}
export const atSpot = (g: G, at: P, d: number) => townCompanies(g).some((c) => c.men >= 1 && dist(c, at) <= d);

const walkingTo = (v: V, at: P) => v.job.do === 'go' && dist(v.job.to, at) < 1.5;
/** the townsman to send: whoever is already going, else the nearest one not set on something else */
export function sendVillager(g: G, at: P, text: string, free: (v: V) => boolean = () => true): Goal | null {
  const going = g.villagers.find((v) => walkingTo(v, at));
  if (going) return look(text, at);
  const v = g.villagers.filter((q) => free(q) && q.pose !== 'inside' && q.job.do !== 'go' && q.job.do !== 'ring' && q.job.do !== 'build').sort((a, b) => dist(a, at) - dist(b, at))[0];
  if (!v) return null;
  return { id: 'send', text, lead: { open: 'look', at: { x: at.x, y: at.y } }, order: { who: { kind: 'villager', id: v.id }, to: { kind: 'ground', x: at.x, y: at.y } } };
}

/** some place that offers this act right now */
export function offering(g: G, act: PlaceAct['id'], where?: PlaceId[]): PlaceId | null {
  const places = g.places.filter((p) => !where || where.includes(p.id)).sort((a, b) => dist(a, HOME) - dist(b, HOME));
  return places.find((p) => placeActs(g, p.id).some((a) => a.id === act))?.id ?? null;
}
export const actGoal = (place: PlaceId, act: PlaceAct['id'], text: string): Goal => ({ id: act === 'trade' ? 'routes' : 'place', text, lead: { open: 'place', id: place }, act: { place, act } });

export const answer = (id: string): Step => ({
  text: 'Decide',
  enter: (g) => { if (!g.event) g.event = id; },
  // the card waits its turn if another is showing
  tick: (g) => { if (!g.event && g.eventsDone[id] === undefined) g.event = id; },
  done: (g) => g.eventsDone[id] !== undefined,
  goal: () => ({ id: 'decide', text: 'Decide what to do', lead: null }),
});

export const built = (g: G, type: BuildingType) => g.buildings.filter((b) => b.type === type && working(b)).length;
export const buildStep = (type: BuildingType, text: string, n = 1): Step => ({
  text, done: (g) => built(g, type) >= n, goal: () => build(type, text),
});
/** march a company to a place and see it */
export const reachStep = (place: PlaceId, text: string): Step => ({
  text,
  done: (g) => atSpot(g, g.places.find((p) => p.id === place)!, 7),
  goal: (g) => march(g, g.places.find((p) => p.id === place)!, text, 4),
  marks: (g) => [mark(place, g.places.find((p) => p.id === place)!, 'goal', text)],
});

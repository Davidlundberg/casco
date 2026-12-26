/** What the war parts share: saved scene state, bands of foes, cover, and the attacks that come by themselves. */
import type { Age, P, TroopKind } from '../types';
import { TROOPS, type RaidPlan } from './balance';
import { newCompany } from './companies';
import { hardness } from './hard';
import { openTile } from './path';
import { dist, idx, type C, type G } from './state';

/** what one chapter remembers about its current step */
export interface Scene { t: number; v: Record<string, number> }
export interface WarState {
  scene: Record<string, Scene>;
  /** lasting facts about the town: soldiers quartered, port closed */
  flags: Record<string, number>;
  /** the sea way each vessel is following */
  wake: Record<number, P[]>;
  /** what a villager is carrying for a scene */
  loads: Record<number, number>;
  /** stone walls and earthworks that shelter a company */
  cover: P[];
}
export const newWarState = (): WarState => ({ scene: {}, flags: {}, wake: {}, loads: {}, cover: [] });

/** clubs and boat hooks only: nobody shoots */
export const melee = (kind: TroopKind) => kind === 'pressgang';

/**
 * How much each advantage is worth. Set together, and measured in tests/sim/rts-combat: none of them decides an even
 * fight alone, any two usually do, and they count the same for either side. `mettle` is how far a company may be above
 * or below itself on the day, so that no fight is settled before it begins.
 */
export const EDGE = { high: 0.9, above: 1.065, works: 0.81, flank: 1, flankShock: 1, farVolley: 0.5, volleyShock: 1, closeVolley: 0.85, closeShock: 1, gun: 0.25, gunShock: 1, mettle: 0.3 };

/** a company behind a wall or breastwork takes less harm from shot; height helps */
export function shelter(g: G, from: C, at: C, flank = false): number {
  let k = 1;
  // works face one way: they are no help against fire from the side
  if (!flank && (at.dug || (at.side === 'town' && (g.x.war.cover.some((p) => dist(p, at) <= 1.8)
    || g.buildings.some((b) => b.type === 'breastwork' && b.built >= 1 && !b.ruin && dist({ x: b.x + 0.5, y: b.y + 0.5 }, at) <= 1.8))))) k *= EDGE.works;
  const high = (c: C) => g.terrain[idx(Math.floor(c.x), Math.floor(c.y))] === 'hill';
  if (high(at) && !high(from)) k *= EDGE.high;
  if (high(from) && !high(at)) k *= EDGE.above;
  return k;
}

/** taken from the side or behind while facing somebody else */
export function flanked(from: C, at: C): boolean {
  const dx = from.x - at.x, dy = from.y - at.y, d = Math.hypot(dx, dy) || 1;
  return at.sinceShot < 12 && (at.fx * dx + at.fy * dy) / d < 0.3;
}

/** foes belonging to a scene */
export function band(g: G, kind: TroopKind, at: P, men: number, opts: { march?: P; peace?: boolean; name?: string } = {}): C {
  const spot = openTile(g, Math.floor(at.x), Math.floor(at.y));
  const c = newCompany(g, 'foe', kind, spot, Math.max(3, Math.round(men * (opts.peace ? 1 : hardness(g).men))));
  c.band = true;
  c.peace = opts.peace ?? false;
  c.march = opts.march ? openTile(g, Math.floor(opts.march.x), Math.floor(opts.march.y)) : null;
  // those who break run back the way they came
  c.post = { ...spot };
  c.name = opts.name ?? TROOPS[kind].name;
  // those in a redoubt have works of their own, worth what the town's are
  c.dug = c.name === 'Redoubt';
  g.companies.push(c);
  return c;
}
export const bandAlive = (g: G, id: number): C | null => g.companies.find((c) => c.id === id) ?? null;

interface Raids { first: number; gap: [number, number]; warn: number; plans: RaidPlan[] }
const ROBBERS: RaidPlan = { kind: 'robbers', sizes: [7], burnLimit: 1, title: 'Robbers at the farms' };
/** what comes by itself. Before April 1775 nobody shoots at the King's troops. */
export const RAIDS: Record<Age, Raids> = {
  1: { first: 360, gap: [300, 420], warn: 60, plans: [] },
  2: { first: 360, gap: [240, 420], warn: 60, plans: [{ kind: 'canadians', sizes: [7], burnLimit: 2, title: 'A raiding party on the road' }] },
  3: { first: 420, gap: [300, 420], warn: 45, plans: [ROBBERS] },
  4: {
    first: 420, gap: [420, 600], warn: 60,
    plans: [
      { kind: 'regulars', sizes: [8], burnLimit: 2, title: 'A British sortie' },
      { kind: 'marines', sizes: [7, 7], burnLimit: 3, title: 'Marines are landing' },
      { kind: 'regulars', sizes: [11, 9], burnLimit: 3, title: 'A British sortie in strength' },
    ],
  },
};
/** once the army has sailed only small parties trouble the town */
export const LATE: Raids = { first: 420, gap: [360, 480], warn: 45, plans: [{ kind: 'robbers', sizes: [6], burnLimit: 1, title: 'Raiders on the road' }] };

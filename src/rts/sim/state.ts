/** Internal view of Game: the contract's fields plus the few extras the rules need, all of them saved. */
import { MAP } from '../types';
import type { Building, Company, Fx, Game, Note, P, Stores, Villager } from '../types';
import { POP, type RaidPlan } from './balance';
import type { ModuleState } from './modules';
import type { WarState } from './war';

export interface V extends Villager {
  /** seconds with nothing to do */
  idle: number;
  /** the player sent him here, so wait longer before finding work */
  moved: boolean;
  /** running from foes of his own accord */
  fled: boolean;
  /** what the current path was made for, and a pause before trying a failed one again */
  key: string; wait: number;
  /** seconds still to stand where a scene has called him */
  stay: number;
}
export interface C extends Company {
  post: P;
  key: string; wait: number;
  /** wiped out: seconds until it re-forms */
  reform: number;
  /** foes: seconds spent leaving, buildings burned */
  left: number; burns: number;
  /** part of a chapter's scene rather than an attack on the calendar */
  band?: boolean;
  /** not to be fought: soldiers quartered or searching before the war */
  peace?: boolean;
  /** marching to here rather than raiding */
  march?: P | null;
  /** behind works of their own */
  dug?: boolean;
}
export interface Extra {
  acc: number; tick: number; grid: number;
  /** when the age began */
  ageAt: number;
  /** static trees, bushes and herds used up, by id */
  gone: number[];
  /** attacks met, how each went, and where the last one came from */
  raidsDone: number; raidLog: { n: number; won: boolean }[]; lastFrom: number;
  /** chapters whose own attack has been booked */
  booked: string[];
  /** the order in which things were staked, for the waiting queue */
  queue: (number | 'ring')[];
  /** state of the attack now on the map */
  fight: null | { n: number; t: number; burned: number; looted: boolean; burnLimit: number };
  /** what the attack on the calendar is made of */
  plan: RaidPlan | null;
  snap: string | null;
  noSource: Partial<Stores>;
  war: WarState;
  /** the economy builder's own saved state */
  trade: ModuleState['trade']; nations: ModuleState['nations']; spy: ModuleState['spy']; tasks: ModuleState['tasks']; study: ModuleState['study'];
}
export type G = Omit<Game, 'villagers' | 'companies'> & { villagers: V[]; companies: C[]; x: Extra };
export const asG = (g: Game): G => g as G;

export const idx = (x: number, y: number) => y * MAP + x;
export const inMap = (x: number, y: number) => x >= 0 && y >= 0 && x < MAP && y < MAP;
export const dist = (a: P, b: P) => Math.hypot(a.x - b.x, a.y - b.y);
export const newId = (g: G) => g.next++;

export function note(g: G, text: string, tone: Note['tone'] = 'plain', at?: P): void {
  g.notes.push({ id: newId(g), text, tone, ...(at ? { at: { x: at.x, y: at.y } } : {}) });
  if (g.notes.length > 20) g.notes.splice(0, g.notes.length - 20);
}
export function fx(g: G, f: Fx): void {
  g.fx.push(f);
  if (g.fx.length > 300) g.fx.splice(0, g.fx.length - 300);
}
export const centreOf = (g: G): Building => g.buildings.find((b) => b.type === 'centre')!;
export const mid = (b: Building): P => ({ x: b.x + b.size / 2, y: b.y + b.size / 2 });
/** finished and standing */
export const working = (b: Building) => b.built >= 1 && !b.ruin;
export const has = (g: G, type: Building['type']) => g.buildings.some((b) => b.type === type && working(b));
export const count = (g: G, type: Building['type']) => g.buildings.filter((b) => b.type === type).length;
export const townCompanies = (g: G) => g.companies.filter((c) => c.side === 'town');
/** the town's foot: the gun crews are not one of the four companies, nor sent on errands */
export const footCompanies = (g: G) => g.companies.filter((c) => c.side === 'town' && c.kind !== 'gun' && c.id !== g.x.war.flags.watch);
export const foes = (g: G) => g.companies.filter((c) => c.side === 'foe');
/** foes still meaning harm */
export const threats = (g: G) => g.companies.filter((c) => c.side === 'foe' && c.doing !== 'leave' && !c.peace);

export function afford(g: G, cost: Partial<Stores>): boolean {
  return (Object.keys(cost) as (keyof Stores)[]).every((s) => g.stores[s] >= (cost[s] ?? 0));
}
export function pay(g: G, cost: Partial<Stores>, sign: 1 | -1 = 1): void {
  for (const s of Object.keys(cost) as (keyof Stores)[]) g.stores[s] -= sign * (cost[s] ?? 0);
}
export function pop(g: Game): { now: number; max: number } {
  let now = g.villagers.length;
  for (const b of g.buildings) for (const q of b.queue) now += q.kind === 'villager' ? 1 : POP.company;
  for (const c of g.companies) if (c.side === 'town' && c.kind !== 'gun') now += POP.company;
  // the old clapboard houses the town starts with are small: room for two apiece
  const sound = g.buildings.filter((b) => b.type === 'house' && b.built >= 1 && !b.ruin);
  const old = sound.filter((b) => b.old).length, houses = sound.length - old;
  // soldiers quartered in the houses take their room
  const quartered = (g as G).x.war.flags.quartered ? 4 : 0;
  return { now, max: Math.min(POP.cap, POP.centre + (g.tech.includes('clapboards') ? POP.clapboardHouse : POP.house) * houses + 2 * old) - quartered };
}

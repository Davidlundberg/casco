/** The one set of sums that both the forecast and the fight use. */
import type { Force, Game, PlaceId } from '../types';
import { BASE, DUG_IN, LUCK, MINUTE, PER_DRILL, PER_WORKS, PLACES, REGULAR, RELIEF_R, SHUT_MEN, SHUT_SUPPORT, TIRED, UNSUPPLIED } from './data';
import { alarm, alarmAlone, clamp, companiesAt, distance, hid, menAt, minuteMen, path, supplied } from './lib';

/** the Crown men in a fight, whether they stand there already or are on their way */
export interface Foe { id: string; men: number; dug: boolean; bySea: boolean; april: boolean }

export function foeOf(g: Game, f: Force): Foe {
  const c = hid(g).column;
  const mine = f.role === 'column' ? c : null;
  return { id: f.id, men: f.men, dug: f.role === 'post' && (hid(g).ages[f.id] ?? 0) >= 1, bySea: mine?.bySea ?? false, april: mine?.april ?? false };
}

export interface Sums {
  companies: Force[];
  unsupplied: Force[];
  ourMen: number;
  militia: number;
  ours: number;
  theirs: number;
  r: number;
}

/** `attack` is true when we strike them where they stand */
export function sums(g: Game, place: PlaceId, foe: Foe, attack: boolean): Sums {
  const list = companiesAt(g, place);
  const fought = list.length > 0 || alarmAlone(g, place);
  const militia = fought ? minuteMen(g, place) : 0;
  const unsupplied = list.filter((c) => !supplied(g, c.at, foe.id));
  const works = attack ? 1 : 1 + PER_WORKS * g.places[place].works;
  const ours = list.reduce((n, c) => n + c.men * (BASE + PER_DRILL * c.training) * (c.tired ? TIRED : 1) * (unsupplied.includes(c) ? UNSUPPLIED : 1) * works, 0) + militia * MINUTE;
  const theirs = foe.men * REGULAR * (foe.dug ? DUG_IN : 1);
  return { companies: list, unsupplied, ourMen: list.reduce((n, c) => n + c.men, 0), militia, ours, theirs, r: ours / Math.max(1, theirs) };
}

/** the odds that r times luck comes out above one, worked out exactly */
export function chanceOf(r: number): number {
  if (r >= 2) return 1;
  if (r <= 0.5) return 0;
  return clamp((1 + LUCK - 1 / r) / (2 * LUCK), 0, 1);
}

export function verdictOf(chance: number): string {
  if (chance >= 1) return 'You will win.';
  if (chance >= 0.75) return 'You should win.';
  if (chance >= 0.4) return 'It could go either way.';
  return chance > 0 ? 'You will probably lose.' : 'You will lose.';
}

/** the share of its men the winner loses, given how much it had over the loser */
export const winnerShare = (over: number): number => Math.min(0.3, 0.12 / Math.max(0.01, over));

/** can a road be used by beaten regulars? */
export function shut(g: Game, p: PlaceId): boolean {
  return p !== 'boston' && (menAt(g, p) >= SHUT_MEN || (g.places[p].support >= SHUT_SUPPORT && alarm(g, p)));
}

/** where beaten regulars go: 'sea', 'home', a place, or null when they have to give up */
export function crownRetreat(g: Game, from: PlaceId, foe: Foe, r: number): PlaceId | 'sea' | 'home' | null {
  if (foe.bySea && PLACES[from].port) return 'sea';
  if (foe.april && r < RELIEF_R) return 'home';
  const open = PLACES[from].roads.filter((p) => !shut(g, p));
  if (!open.length) return null;
  const score = (p: PlaceId): number => (p === 'boston' ? 0 : (path(p, 'boston', (q) => shut(g, q))?.length ?? 9 + distance(p, 'boston')) + (menAt(g, p) ? 0.5 : 0));
  return [...open].sort((a, b) => score(a) - score(b))[0]!;
}

/** a beaten post with a column already out does not take to the road as a second one: it slips home */
export function slips(g: Game, f: Force, to: PlaceId): boolean {
  return f.role === 'post' && g.forces.some((x) => x.id === 'column') && !g.forces.some((x) => x.side === 'crown' && x.at === to && x.role !== 'garrison');
}

/** where one of our beaten companies goes, or null when it breaks up */
export function ourRetreat(g: Game, from: PlaceId): PlaceId | null {
  const open = PLACES[from].roads.filter((p) => p !== 'boston' && !g.forces.some((f) => f.side === 'crown' && f.at === p));
  return open.sort((a, b) => g.places[b].support - g.places[a].support)[0] ?? null;
}

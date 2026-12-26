/** What can be done at a place. Step A: go there. Trade, gifts, spying and war are added to this list. */
import type { Can, Game, PlaceAct, PlaceId, SimApi } from '../types';
import { moduleActs, moduleDo } from './modules';
import { halt, openTile } from './path';
import { asG, dist, townCompanies, type C, type G } from './state';

const who = (g: G, x: number, y: number, id?: number): C | null => {
  const free = townCompanies(g).filter((c) => c.reform <= 0 && (c.kind !== 'gun' || c.id === id));
  if (id !== undefined) return free.find((c) => c.id === id) ?? null;
  return free.sort((a, b) => dist(a, { x, y }) - dist(b, { x, y }))[0] ?? null;
};

/** a lost road post cuts the western road */
export const roadCut = (g: G) => !!g.posts?.some((p) => p.kind === 'road' && !p.held);
const west = new Set<PlaceId>(['springfield', 'albany', 'mohican', 'mohawk', 'oneida']);

/** while the port is shut nothing sails */
const shut = (g: G, id: PlaceId, acts: PlaceAct[]): PlaceAct[] =>
  roadCut(g) && west.has(id) ? acts.map((a) => (a.id === 'trade' ? { ...a, can: { ok: false, why: 'The road is cut.' } } : a)) :
  g.x.war.flags.closed && (id === 'banks' || id === 'indies') ? acts.map((a) => (a.id === 'trade' || a.id === 'trade-bold' ? { ...a, can: { ok: false, why: 'The port is closed.' } } : a)) : acts;

export const placeActs: SimApi['placeActs'] = (game, id) => {
  const g = asG(game);
  const p = g.places.find((q) => q.id === id);
  if (!p) return [];
  if (p.kind === 'sea') return shut(g, id, moduleActs(g, id));
  const can: Can = who(g, p.x, p.y) ? { ok: true, why: '' } : { ok: false, why: 'No company to send.' };
  return [{ id: 'go', label: p.known ? 'March there' : 'Scout it', says: 'A company marches there and lifts the map on the way.', cost: {}, can }, ...shut(g, id, moduleActs(g, id))];
};

export function placeDo(game: Game, id: PlaceId, act: PlaceAct['id'], by?: number): string | null {
  const g = asG(game);
  const p = g.places.find((q) => q.id === id);
  if (g.phase !== 'play' || !p) return null;
  if (act === 'trade' && roadCut(g) && west.has(id)) return null;
  if (act !== 'go') return g.x.war.flags.closed && p.kind === 'sea' && (act === 'trade' || act === 'trade-bold') ? null : moduleDo(g, id, act, by);
  if (p.kind === 'sea') return null;
  const c = who(g, p.x, p.y, by);
  if (!c) return null;
  c.post = openTile(g, Math.floor(p.x), Math.floor(p.y) + 1);
  c.goal = { ...c.post }; c.target = null; c.doing = 'march';
  halt(c);
  return 'March';
}

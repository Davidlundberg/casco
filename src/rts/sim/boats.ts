/** The town's boats and the navy's: sailing and orders. The fights the chapters stage at sea are in their steps. */
import { MAP } from '../types';
import type { P, Ship, Target } from '../types';
import { Nav } from './nav';
import { dist, newId, type G } from './state';

const seas = new WeakMap<object, Nav>();
/** open water; the same in every game, so worked out once per game object */
function sea(g: G): Nav {
  let nav = seas.get(g.terrain);
  if (!nav) {
    seas.set(g.terrain, (nav = new Nav()));
    nav.update(Uint8Array.from(g.terrain, (t) => (t === 'water' ? 10 : 0)));
  }
  return nav;
}

/** the nearest open water */
export function afloat(g: G, p: P): P {
  const i = sea(g).nearest(Math.floor(p.x), Math.floor(p.y), -1, 40);
  return i < 0 ? { x: p.x, y: p.y } : { x: (i % MAP) + 0.5, y: Math.floor(i / MAP) + 0.5 };
}

const SPEED: Record<Ship['kind'], number> = { fisher: 1.6, brig: 0.9, boat: 1.25, frigate: 0.7, sloopofwar: 0.8, privateer: 1.1 };

export function launch(g: G, kind: Ship['kind'], side: Ship['side'], at: P, men: number): Ship {
  const p = afloat(g, at);
  const s: Ship = { id: newId(g), kind, side, x: p.x, y: p.y, fx: -1, fy: 0, hp: 60, maxHp: 60, sinceShot: 99, men, to: null };
  g.ships.push(s);
  return s;
}
export const shipById = (g: G, id: number) => g.ships.find((s) => s.id === id) ?? null;
export function sink(g: G, s: Ship): void {
  const i = g.ships.indexOf(s);
  if (i >= 0) g.ships.splice(i, 1);
  delete g.x.war.wake[s.id];
}

export function sail(g: G, s: Ship, to: P | null): void {
  s.to = to ? afloat(g, to) : null;
  delete g.x.war.wake[s.id];
}

function move(g: G, s: Ship, dt: number): void {
  if (!s.to) return;
  let way = g.x.war.wake[s.id];
  if (!way?.length) {
    const x = Math.floor(s.to.x), y = Math.floor(s.to.y);
    way = sea(g).path(Math.floor(s.x), Math.floor(s.y), { x0: x, y0: y, x1: x, y1: y });
    g.x.war.wake[s.id] = way;
    if (!way.length) { s.to = null; return; }
  }
  const p = way[0];
  const d = dist(s, p), step = SPEED[s.kind] * dt;
  if (d > 1e-6) { s.fx = (p.x - s.x) / d; s.fy = (p.y - s.y) / d; }
  if (d <= step) {
    s.x = p.x; s.y = p.y;
    way.shift();
    if (!way.length && dist(s, s.to) < 1) s.to = null;
  } else { s.x += s.fx * step; s.y += s.fy * step; }
}

/** only the war's own vessels; trading ships are moved by the trade rules */
export function stepBoats(g: G, dt: number): void {
  for (const s of g.ships) {
    if (s.side === 'town' && !g.x.war.flags[`ours${s.id}`]) continue;
    s.sinceShot += dt;
    move(g, s, dt);
  }
}

/** an order to one of the town's fishing boats; null if it is not ours to order */
export function boatOrder(g: G, id: number, to: Target): string | null {
  const s = shipById(g, id);
  if (!s || s.kind !== 'fisher' || !g.x.war.flags[`ours${s.id}`]) return null;
  let at: P | null = null;
  if (to.kind === 'ground') at = to;
  else if (to.kind === 'res') { const i = to.id - 1; at = { x: (i % MAP) + 0.5, y: Math.floor(i / MAP) + 0.5 }; }
  else if (to.kind === 'ship') at = shipById(g, to.id);
  else if (to.kind === 'building') { const b = g.buildings.find((q) => q.id === to.id); at = b ? { x: b.x + b.size + 1, y: b.y + 1 } : null; }
  if (!at) return null;
  sail(g, s, at);
  return 'Sail';
}

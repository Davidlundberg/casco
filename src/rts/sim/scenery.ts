/** Things several chapters stage: the harbour, robbers on a road, a wagon or rider going somewhere. */
import type { Cart, Goal, P, Ship } from '../types';
import { afloat, launch, sail, shipById } from './boats';
import { grids, openTile } from './path';
import { dist, mid, newId, note, working, type C, type G } from './state';
import { atSpot, look, march, mark, type Step } from './steps';
import { band, bandAlive, type Scene } from './war';
import { HOME } from './world';

/** open water just off the town's wharf */
export function mouth(g: G): P {
  const w = g.buildings.find((b) => b.type === 'wharf' && working(b)) ?? g.buildings.find((b) => b.type === 'longwharf');
  const c = w ? mid(w) : { x: 122, y: 92 };
  return afloat(g, { x: c.x + 3, y: c.y });
}
/** the boats the player sails himself; the trade rules' own vessels are not among them */
export const fishers = (g: G): Ship[] => g.ships.filter((s) => s.kind === 'fisher' && g.x.war.flags[`ours${s.id}`]);
/** keep at least this many boats of the town's own on the water */
export function boats(g: G, n: number): void {
  const at = mouth(g);
  for (let i = fishers(g).length; i < n; i++) g.x.war.flags[`ours${launch(g, 'fisher', 'town', { x: at.x, y: at.y + i * 1.5 - 1.5 }, 4).id}`] = 1;
}
export const orderShip = (g: G, s: Ship, to: P, text: string): Goal =>
  s.to && dist(s.to, to) < 3 ? look(text, to)
    : { id: 'sail', text, lead: { open: 'look', at: { x: s.x, y: s.y } }, order: { who: { kind: 'ship', id: s.id }, to: { kind: 'ground', x: to.x, y: to.y } } };
export const keepSailing = (g: G, s: Ship, to: P) => { if (!s.to || dist(s.to, to) > 1.5) sail(g, s, to); };

export function cart(g: G, kind: Cart['kind'], at: P, load: string): Cart {
  const c: Cart = { id: newId(g), kind, side: 'town', x: at.x, y: at.y, fx: 1, fy: 0, route: null, path: [], hp: 20, maxHp: 20, load };
  g.carts.push(c);
  return c;
}
export const cartById = (g: G, id: number) => g.carts.find((c) => c.id === id) ?? null;
export const dropCart = (g: G, id: number) => { g.carts = g.carts.filter((c) => c.id !== id); };

/** move a cart or rider on; true once there */
export function roll(g: G, c: Cart, to: P, speed: number, dt: number): boolean {
  if (dist(c, to) < 1.5) return true;
  if (!c.path.length) c.path = grids(g).town.path(Math.floor(c.x), Math.floor(c.y), { x0: Math.floor(to.x) - 1, y0: Math.floor(to.y) - 1, x1: Math.floor(to.x) + 1, y1: Math.floor(to.y) + 1 });
  const p = c.path[0];
  // no way through: it is set down where it was bound, so nothing waits for it
  if (!p) { const at = openTile(g, to.x, to.y); c.x = at.x; c.y = at.y; return true; }
  const d = dist(c, p), step = speed * dt;
  if (d > 1e-6) { c.fx = (p.x - c.x) / d; c.fy = (p.y - c.y) / d; }
  if (d <= step) { c.x = p.x; c.y = p.y; c.path.shift(); } else { c.x += c.fx * step; c.y += c.fy * step; }
  return false;
}

export const spawned = (g: G, s: Scene, key: string): C | null => (s.v[key] ? bandAlive(g, s.v[key]) : null);
const beaten = (c: C) => c.doing === 'leave';

/** robbers strip a wagon and make for the woods: catch them before they get there */
export function robbery(text: string, wagon: P, hideout: P, sizes: number[]): Step {
  return {
    text,
    enter(g, s) {
      const w = cart(g, 'wagon', wagon, 'goods');
      s.v.cart = w.id;
      sizes.forEach((n, i) => { s.v[`r${i}`] = band(g, 'robbers', { x: wagon.x - 1 - i, y: wagon.y - 1 }, n).id; });
      note(g, 'Robbers have stopped a wagon on the road.', 'bad', wagon);
    },
    tick(g, s) {
      sizes.forEach((_, i) => {
        const c = spawned(g, s, `r${i}`);
        if (!c) return;
        // they take their time over the load, then make off
        if (s.t >= 25 && !s.v.off && !beaten(c)) c.march = { ...hideout };
        if (beaten(c)) s.v.caught = 1;
      });
      if (s.t >= 25) s.v.off = 1;
    },
    done(g, s) {
      if (sizes.some((_, i) => { const c = spawned(g, s, `r${i}`); return c && !beaten(c); })) return false;
      dropCart(g, s.v.cart);
      if (s.v.caught) { g.stores.coin += 60; note(g, 'The goods are got back. The carrier pays you 60 coin.', 'good'); }
      else note(g, 'The robbers got away with the load.', 'bad');
      return true;
    },
    goal(g, s) {
      const c = spawned(g, s, 'r0') ?? spawned(g, s, 'r1');
      return c ? march(g, c, text, 2) : null;
    },
    marks: (g, s) => { const c = spawned(g, s, 'r0') ?? spawned(g, s, 'r1'); return c ? [mark('robbers', c, 'danger', text)] : []; },
  };
}

/** a wagon that moves only with a company beside it, through whoever waits on the road */
export function escort(text: string, from: P, to: P, ambush: P, men: number, reward: number, load: string): Step {
  return {
    text,
    enter(g, s) {
      s.v.cart = cart(g, 'wagon', from, load).id;
      s.v.r = band(g, 'robbers', ambush, men).id;
    },
    tick(g, s, dt) {
      const w = cartById(g, s.v.cart);
      if (!w) return;
      const thief = spawned(g, s, 'r');
      const blocked = thief && !beaten(thief) && dist(thief, w) < 7;
      if (!blocked && atSpot(g, w, 6)) roll(g, w, to, 1.1, dt);
    },
    done(g, s) {
      const w = cartById(g, s.v.cart);
      if (w && dist(w, to) >= 2) return false;
      if (w) dropCart(g, w.id);
      const thief = spawned(g, s, 'r');
      if (thief) g.companies.splice(g.companies.indexOf(thief), 1);
      g.stores.food += reward;
      note(g, `The wagons are in: ${reward} food.`, 'good', HOME);
      return true;
    },
    goal(g, s) {
      const thief = spawned(g, s, 'r'), w = cartById(g, s.v.cart);
      if (!w) return null;
      if (thief && !beaten(thief) && dist(thief, w) < 9) return march(g, thief, 'Clear the robbers off the road', 2);
      return march(g, w, text, 4);
    },
    marks: (g, s) => { const w = cartById(g, s.v.cart); return w ? [mark('wagon', w, 'goal', text)] : []; },
  };
}
export const shipsOf = (g: G, s: Scene, keys: string[]) => keys.map((k) => shipById(g, s.v[k])).filter((q): q is Ship => !!q);

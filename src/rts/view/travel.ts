import type { Cart } from '../types';
import { put } from './atlas';
import type { Frame } from './frame';
import { hash, tileAt, wx, wyl as wy } from './math';
import { facing, shadow } from './people';

/** Wagons, ox sledges and riders on the roads. */
export function carts(f: Frame): void {
  for (const c of f.game.carts ?? []) {
    const m = f.motion.at(c.id, c.x, c.y, f.dt);
    if (c.side === 'foe' && (tileAt(f.game.seen, c.x, c.y) ?? 0) < 2) continue;
    const X = wx(m.x, m.y), Y = wy(m.x, m.y);
    if (!f.seen(X - 160, Y - 170, X + 160, Y + 60)) continue;
    const moving = m.moving > 0;
    f.folk.push({ x: X, y: Y });
    if (moving && f.dt > 0 && hash(c.id, Math.floor(f.time * 8)) < 0.4) f.fx.add('dust', X - (c.fx - c.fy) * 30, Y - (c.fx + c.fy) * 15, { life: 1.1, size: 12, grow: 2.4, vy: -8, alpha: 0.3 });
    if (c.kind === 'rider') rider(f, c, X, Y, moving);
    else wagon(f, c, X, Y, moving);
  }
}

/** the sim keeps the drowned gun to itself; read it where it is, or show nothing */
function sunk(f: Frame, c: Cart): boolean {
  const scene = (f.game as { x?: { war?: { scene?: Record<string, { v?: Record<string, number> }> } } }).x?.war?.scene?.guntrain?.v;
  return c.kind === 'sledge' && scene?.sunk === 1 && f.game.carts.find((q) => q.kind === 'sledge')?.id === c.id;
}

/** through the ice: black water, broken floes, the gun half under */
function through(f: Frame, X: number, Y: number): void {
  const s = f.art.get('icegun'), rock = f.still ? 0 : Math.sin(f.time * 1.7) * 1.5;
  f.items.push({ y: Y + 8, draw: () => put(f.g, s, X, Y + rock) });
}

function wagon(f: Frame, c: Cart, X: number, Y: number, moving: boolean): void {
  if (sunk(f, c)) { through(f, X, Y); return; }
  // both teams are painted heading down to the left
  const mirror = c.fx - c.fy > 0, s = f.art.get(c.kind === 'sledge' ? 'sledge' : 'wagon');
  const jolt = moving && !f.still ? Math.abs(Math.sin(f.time * 9 + c.id)) * 2 : 0;
  shadow(f.g, X, Y + 6, 4.2);
  f.items.push({ y: Y + 8, draw: () => put(f.g, s, X, Y - jolt, 1, mirror) });
}

function rider(f: Frame, c: Cart, X: number, Y: number, moving: boolean): void {
  const dir = facing(c.fx, c.fy), col = moving ? [1, 2, 3, 2][Math.floor(f.time * 9 + c.id) % 4]! : 0;
  const s = f.art.get(`rider_${dir.row}_${col}`);
  shadow(f.g, X, Y, 2.2);
  f.items.push({ y: Y, draw: () => put(f.g, s, X, Y, 1, dir.mirror) });
}

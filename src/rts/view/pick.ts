import type { Game, Target } from '../types';
import { box, type Art } from './atlas';
import { footprint, sizeOf, spriteName } from './buildings';
import { RADIUS } from './places';
import type { Camera } from './camera';
import type { Ranks } from './companies';
import { mid, tileAt, wx, wyl as wy } from './math';

const SLACK = 28;

/** Soldiers, then villagers, then buildings, then what can be gathered, then the ground. */
export function pick(game: Game, art: Art | null, cam: Camera, ranks: Ranks, cx: number, cy: number): Target {
  const s = cam.scale, X = (cx - cam.ox) / s, Y = (cy - cam.oy) / s, reach = SLACK / s;
  // distance from the finger to an upright figure standing at (x, y)
  const figure = (x: number, y: number, tall: number) => Math.hypot(wx(x, y) - X, Math.max(0, wy(x, y) - tall - Y, Y - wy(x, y)));
  let best: number = reach, found: Target | null = null;
  const near = (d: number, t: Target) => { if (d <= best) { best = d; found = t; } };

  for (const c of game.companies) {
    if (c.men <= 0 || (c.side === 'foe' && (tileAt(game.seen, c.x, c.y) ?? 0) < 2)) continue;
    const men = ranks.of(c.id);
    for (const m of men.length ? men : [c]) near(figure(m.x, m.y, 50), { kind: 'company', id: c.id });
  }
  if (found) return found;
  for (const v of game.villagers) if (v.pose !== 'inside') near(figure(v.x, v.y, 50), { kind: 'villager', id: v.id });
  if (found) return found;

  for (const c of game.carts ?? []) near(Math.max(0, figure(c.x, c.y, 80) - 60 / s), { kind: 'cart', id: c.id });
  if (found) return found;

  let front = -Infinity;
  for (const b of game.buildings) {
    if (b.type === 'stockade') continue;
    const p = footprint(b), dx = Math.abs(X - p.cx);
    let top = p.cy - p.hh;
    if (art && b.type !== 'field' && !b.waiting) top = Math.min(top, box(art.get(b.ruin ? 'ruin' : spriteName(b.type, game.age, b.id)), p.cx, p.cy, sizeOf(b)).y);
    const low = p.cy + p.hh - Math.min(p.hw, dx) * 0.5;
    const inside = dx <= p.hw * 0.92 && Y <= low && Y >= top + (dx / p.hw) * (p.cy - top) * 0.5;
    if (inside && p.cy > front) { front = p.cy; found = { kind: 'building', id: b.id }; }
  }
  if (found) return found;
  for (const b of game.buildings) {
    if (b.type === 'stockade') continue;
    const p = footprint(b);
    near(Math.max(0, (Math.abs(X - p.cx) / p.hw + Math.abs(Y - p.cy) / p.hh - 1) * p.hh), { kind: 'building', id: b.id });
  }
  if (found) return found;

  // a place is anywhere within its walls
  for (const p of game.places ?? []) {
    if (!p.known) continue;
    const r = (RADIUS[p.id] || 2.5) * 48;
    if (Math.hypot((X - wx(p.x, p.y)) / 1.4, Y - wy(p.x, p.y)) < r * 0.8) return { kind: 'place', id: p.id };
  }
  for (const sh of game.ships) {
    const w = sh.kind === 'sloopofwar' || sh.kind === 'frigate' ? 170 : sh.kind === 'brig' ? 140 : sh.kind === 'boat' ? 70 : 55;
    near(Math.max(0, Math.hypot(wx(sh.x, sh.y) - X, (wy(sh.x, sh.y) - w * 0.5 - Y) * 1.3) - w), { kind: 'ship', id: sh.id });
  }
  for (const r of game.res) if (r.left > 0) near(figure(mid(r.x), mid(r.y), r.kind === 'berries' ? 30 : r.kind === 'fish' ? 0 : r.kind === 'deer' ? 50 : 90), { kind: 'res', id: r.id });
  if (found) return found;
  for (const p of game.ring?.pieces ?? []) near(figure(p.x, p.y, 70), { kind: 'ring' });
  if (found) return found;
  const t = cam.toTile(cx, cy);
  return { kind: 'ground', x: t.x, y: t.y };
}

import type { Game } from '../types';
import type { Tread } from './paint';
import { RADIUS } from './places';
import { dense, filler } from './town';
import { port } from './scenery';

/** Trodden ground: round each building, and the paths people wear between them and the centre. */
export function treads(game: Game): Tread[] {
  const out: Tread[] = [];
  const centre = game.buildings.find((b) => b.type === 'centre');
  const door = centre ? { x: centre.x + centre.size * 0.55, y: centre.y + centre.size + 0.6 } : null;
  const path = (x1: number, y1: number, x2: number, y2: number, r = 0.55, s = 0.95) => {
    // a bend, so that no path is ruled straight
    const mx = (x1 + x2) / 2 + (y2 - y1) * 0.12, my = (y1 + y2) / 2 - (x2 - x1) * 0.12;
    out.push({ x1, y1, x2: mx, y2: my, r, s }, { x1: mx, y1: my, x2, y2, r, s });
  };
  for (const b of game.buildings) {
    if (b.type === 'stockade') continue;
    const cx = b.x + b.size / 2, cy = b.y + b.size / 2;
    if (b.type === 'field') { out.push({ x1: cx, y1: cy, x2: cx, y2: cy, r: b.size * 0.55, s: 0.6 }); continue; }
    out.push({ x1: cx, y1: cy, x2: cx, y2: cy, r: b.size * 0.68, s: b.waiting ? 0.5 : 0.85 });
    out.push({ x1: cx + 0.2, y1: b.y + b.size + 0.2, x2: cx + 0.2, y2: b.y + b.size + 0.2, r: 0.8, s: 0.9 });
    if (b !== centre && !b.waiting && door) path(cx + 0.2, b.y + b.size + 0.3, door.x, door.y);
    if (b.waiting) continue;
    // and the way next door
    let next: typeof b | null = null, far = 9;
    for (const o of game.buildings) {
      const d = Math.hypot(o.x + o.size / 2 - cx, o.y + o.size / 2 - cy);
      if (o !== b && o !== centre && o.id < b.id && !o.waiting && o.type !== 'stockade' && d < far) { far = d; next = o; }
    }
    if (next) path(cx - 0.4, b.y + b.size + 0.3, next.x + next.size / 2 + 0.4, next.y + next.size + 0.3, 0.42, 0.85);
  }
  // the street down to the water
  const { lane } = port(game);
  if (door && lane) path(door.x, door.y, lane.x, lane.y, 0.85, 1);
  // cobbled streets where the houses stand close
  const streets = dense(game);
  for (const b of streets) {
    const cx = b.x + b.size / 2, cy = b.y + b.size / 2;
    out.push({ x1: cx, y1: cy, x2: cx, y2: cy, r: b.size * 0.5 + 1.9, s: 1, c: 1 });
    for (const o of streets) {
      const d = Math.hypot(o.x + o.size / 2 - cx, o.y + o.size / 2 - cy);
      if (o.id > b.id && d < 8) out.push({ x1: cx, y1: cy + b.size / 2, x2: o.x + o.size / 2, y2: o.y + o.size, r: 1.3, s: 1, c: 1 });
    }
  }
  for (const s of filler(game)) out.push({ x1: s.x, y1: s.y, x2: s.x, y2: s.y, r: 1.8, s: 1, c: 1 });
  for (const p of game.places ?? []) {
    const r = RADIUS[p.id];
    if (r) out.push({ x1: p.x, y1: p.y, x2: p.x, y2: p.y, r: r * 0.95, s: p.kind === 'nation' || p.kind === 'town' ? 0.85 : 0.6 });
  }
  for (const p of game.ring?.pieces ?? []) if (door && p.kind === 'gate' && !game.ring!.waiting) path(door.x, door.y, p.x, p.y, 0.7);
  return out;
}
export function worldSig(game: Game): string {
  let s = `${game.seed}|${game.age}|${(game.places ?? []).map((p) => p.holder[0]).join('')}|${game.ring ? (game.ring.waiting ? 1 : 2) : 0}`;
  for (const b of game.buildings) s += `|${b.type}${b.x},${b.y}${b.waiting ? 'w' : ''}`;
  return s;
}

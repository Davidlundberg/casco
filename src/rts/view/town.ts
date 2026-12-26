import type { Building, Game } from '../types';
import { put } from './atlas';
import type { Frame } from './frame';
import { hash, mid, tileAt, wx, wyl as wy } from './math';
import { facing, shadow, WALK } from './people';

/** Buildings that stand close enough together to have streets between them. */
export function dense(game: Game): Building[] {
  if (game.age < 3) return [];
  const list = game.buildings.filter((b) => b.type !== 'field' && b.type !== 'stockade' && b.type !== 'breastwork' && !b.waiting);
  return list.filter((b) => list.filter((o) => o !== b && Math.hypot(o.x + o.size / 2 - b.x - b.size / 2, o.y + o.size / 2 - b.y - b.size / 2) < 7).length >= 2);
}

interface Spot { name: string; x: number; y: number; k: number }
/** what the city grows by itself in the gaps: taverns, the print shop, market stalls, goods */
let kept: { sig: string; spots: Spot[] } = { sig: '', spots: [] };

function free(game: Game, taken: Set<string>, x: number, y: number, n: number): boolean {
  for (let j = -1; j <= n; j++) for (let i = -1; i <= n; i++) {
    const t = tileAt(game.terrain, x + i, y + j);
    if ((t !== 'grass' && t !== 'dirt') || taken.has(x + i + ',' + (y + j))) return false;
  }
  return true;
}

export function filler(game: Game): Spot[] {
  const streets = dense(game);
  const sig = game.seed + ':' + streets.length + ':' + game.buildings.map((b) => b.x + ',' + b.y).join(';');
  if (kept.sig === sig) return kept.spots;
  const taken = new Set<string>(), spots: Spot[] = [];
  const mark = (x: number, y: number, n: number) => { for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) taken.add(x + i + ',' + (y + j)); };
  for (const b of game.buildings) mark(b.x, b.y, b.size || 1);
  for (const r of game.res) if (r.left > 0) mark(Math.floor(r.x), Math.floor(r.y), 1);
  const place = (name: string, around: Building, n: number, k: number, seed: number) => {
    for (let i = 0; i < 24; i++) {
      const a = (hash(seed, i, 1) + i / 24) * 6.3, d = around.size / 2 + 1.5 + hash(seed, i, 2) * 3;
      const x = Math.round(around.x + around.size / 2 + Math.cos(a) * d - n / 2), y = Math.round(around.y + around.size / 2 + Math.sin(a) * d - n / 2);
      if (!free(game, taken, x, y, n)) continue;
      mark(x, y, n);
      spots.push({ name, x: x + n / 2, y: y + n / 2, k });
      return;
    }
  };
  if (streets.length >= 3) {
    for (const b of streets) if (b.type === 'market' || b.type === 'longwharf') { place('stalls', b, 2, 1, b.id); place('stalls', b, 2, 0.85, b.id + 7); }
    const extra = Math.min(6, Math.floor(streets.length / 3));
    for (let i = 0; i < extra; i++) {
      const by = streets[Math.floor(hash(i, 41) * streets.length)]!;
      place(['tavern', 'tavern', 'stalls', 'clapboard', 'tavern', 'centre1'][i]!, by, i === 5 ? 3 : 2, i === 5 ? 0.66 : 0.96, i + 50);
    }
    for (let i = 0; i < streets.length; i++) if (hash(streets[i]!.id, 43) < 0.55) {
      place(['barrels', 'kegs', 'haystack', 'cart', 'logs'][Math.floor(hash(streets[i]!.id, 44) * 5)]!, streets[i]!, 1, 0.85, streets[i]!.id);
    }
  }
  kept = { sig, spots };
  return spots;
}

/** the filler, and people in the streets going from door to door */
export function cityLife(f: Frame): void {
  for (const s of filler(f.game)) {
    const X = wx(s.x, s.y), Y = wy(s.x, s.y);
    if (!f.seen(X - 200, Y - 320, X + 200, Y + 90)) continue;
    const sprite = f.art.get(s.name);
    f.items.push({ y: Y + 6, draw: () => put(f.g, sprite, X, Y, s.k) });
  }
  const streets = dense(f.game);
  if (streets.length < 3 || f.lite) return;
  const door = (b: Building) => ({ x: b.x + b.size * 0.6, y: b.y + b.size + 0.45 });
  const n = Math.min(26, streets.length * 2);
  for (let i = 0; i < n; i++) {
    const a = door(streets[Math.floor(hash(i, 51) * streets.length)]!), b = door(streets[Math.floor(hash(i, 52) * streets.length)]!);
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len < 0.5 || len > 16) continue;
    const t = (hash(i, 53) * 2 + (f.still ? 0 : f.time * 0.55 / len)) % 2, back = t > 1, k = back ? 2 - t : t;
    const x = mid(a.x + (b.x - a.x) * k) - 0.5 + (hash(i, 54) - 0.5), y = mid(a.y + (b.y - a.y) * k) - 0.5 + (hash(i, 55) - 0.5);
    const X = wx(x, y), Y = wy(x, y);
    if (!f.seen(X - 60, Y - 90, X + 60, Y + 20)) continue;
    const dir = facing((b.x - a.x) * (back ? -1 : 1), (b.y - a.y) * (back ? -1 : 1));
    const s = f.art.get(`${hash(i, 56) < 0.5 ? 'woman' : 'man'}_${dir.row}_${WALK[Math.floor(f.time * 6 + i) % 4]!}`);
    shadow(f.g, X, Y);
    f.folk.push({ x: X, y: Y });
    f.items.push({ y: Y, draw: () => put(f.g, s, X, Y, 0.97, dir.mirror) });
  }
}

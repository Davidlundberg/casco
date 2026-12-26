// Country and waterfront that the rules know nothing of: plots, walls, orchards, lone trees, and the clutter of a poor port.
// None of it casts the ring or shadow of a thing to tap, and all of it gives way to a building.
import type { Game } from '../types';
import { put } from './atlas';
import { covers } from './buildings';
import type { Field } from './field';
import type { Frame } from './frame';
import { MAP, hash, mid, tileAt, wx, wy } from './math';
import { facing, WALK } from './people';

export const CELL = 9;
export type PlotKind = 'plough' | 'meadow' | 'orchard' | 'wall';
export interface Plot { kind: PlotKind; x: number; y: number; w: number; d: number }

/** what grows or is laid out in one square of country, if its ground is all grass */
export function plot(field: Field, cx: number, cy: number): Plot | null {
  const h = hash(cx, cy, 201);
  if (h > 0.74) return null;
  const w = 3 + Math.floor(hash(cx, cy, 202) * 3), d = 2 + Math.floor(hash(cx, cy, 203) * 3);
  const x = cx * CELL + 1 + Math.floor(hash(cx, cy, 204) * (CELL - w - 1)), y = cy * CELL + 1 + Math.floor(hash(cx, cy, 205) * (CELL - d - 1));
  if (x < 1 || y < 1 || x + w >= MAP - 1 || y + d >= MAP - 1) return null;
  for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) if (field.at(x + i + 0.5, y + j + 0.5) !== 'grass') return null;
  return { kind: h < 0.24 ? 'plough' : h < 0.46 ? 'meadow' : h < 0.6 ? 'orchard' : 'wall', x, y, w, d };
}

interface Prop { name: string; x: number; y: number; k: number; flip?: boolean; lift?: number }
const at = (f: Frame, p: Prop) => {
  const X = wx(p.x, p.y), Y = wy(p.x, p.y);
  if (!f.seen(X - 160, Y - 220, X + 160, Y + 60)) return;
  const s = f.art.get(p.name);
  f.items.push({ y: Y, draw: () => put(f.g, s, X, Y - (p.lift ?? 0), p.k, p.flip) });
};
const clear = (game: Game, x: number, y: number, pad = 0.3) => !covers(game.buildings, x, y, pad);

/** walls, orchard rows and lone trees of the squares on screen */
export function country(f: Frame, field: Field): void {
  if (f.lite) return;
  const v = f.cam.view(), span = (x: number, y: number) => ({ x: (x / 48 + y / 24) / 2, y: (y / 24 - x / 48) / 2 });
  const pts = [span(v.x0, v.y0), span(v.x1, v.y0), span(v.x0, v.y1), span(v.x1, v.y1)];
  const x0 = Math.floor(Math.min(...pts.map((p) => p.x)) / CELL), x1 = Math.floor(Math.max(...pts.map((p) => p.x)) / CELL);
  const y0 = Math.floor(Math.min(...pts.map((p) => p.y)) / CELL), y1 = Math.floor(Math.max(...pts.map((p) => p.y)) / CELL);
  for (let cy = Math.max(0, y0); cy <= y1; cy++) for (let cx = Math.max(0, x0); cx <= x1; cx++) {
    const p = plot(field, cx, cy);
    if (p && p.kind === 'orchard') {
      for (let j = 0.5; j < p.d; j += 1.25) for (let i = 0.5; i < p.w; i += 1.25) if (clear(f.game, p.x + i, p.y + j)) {
        at(f, { name: 'maple~' + Math.floor(hash(i * 9, j * 9, 3) * 2), x: p.x + i, y: p.y + j, k: 0.36 + hash(i * 7, j * 7, 4) * 0.08 });
      }
    } else if (p && (p.kind === 'wall' || p.kind === 'plough')) {
      // dry stone along the far and left edges, with a gap for the cart
      const wall = (ax: number, ay: number, bx: number, by: number) => {
        const n = Math.ceil(Math.hypot(bx - ax, by - ay) / 0.3);
        for (let i = 0; i <= n; i++) {
          if (i === (n >> 1) || i === (n >> 1) + 1) continue;
          const x = ax + ((bx - ax) * i) / n, y = ay + ((by - ay) * i) / n;
          if (clear(f.game, x, y)) at(f, { name: i % 3 ? 'boulders' : 'granite', x, y, k: 0.17 + hash(x * 13, y * 13, 5) * 0.07, flip: i % 2 === 0 });
        }
      };
      wall(p.x, p.y, p.x + p.w, p.y); wall(p.x, p.y, p.x, p.y + p.d);
      if (p.kind === 'wall') wall(p.x + p.w, p.y, p.x + p.w, p.y + p.d);
    }
    if (p && p.kind === 'meadow' && hash(cx, cy, 209) < 0.55 && clear(f.game, p.x + p.w / 2, p.y + p.d / 2, 1.5)) at(f, { name: 'haycows', x: p.x + p.w / 2, y: p.y + p.d / 2, k: 0.85, flip: hash(cx, cy, 210) < 0.5 });
    for (let i = 0; i < 2; i++) {
      const x = cx * CELL + hash(cx, cy, 211 + i) * CELL, y = cy * CELL + hash(cx, cy, 215 + i) * CELL;
      if (x < 1 || y < 1 || x > MAP - 2 || y > MAP - 2 || hash(cx, cy, 219 + i) > 0.6) continue;
      if (field.at(x, y) !== 'grass' || (p && x > p.x - 1 && x < p.x + p.w + 1 && y > p.y - 1 && y < p.y + p.d + 1) || !clear(f.game, x, y, 1.5)) continue;
      const kind = hash(cx, cy, 223 + i) < 0.55 ? 'maple' : 'pine';
      at(f, { name: kind + '~' + Math.floor(hash(cx, cy, 227 + i) * 4), x, y, k: 0.45 + hash(cx, cy, 231 + i) * 0.22 });
    }
  }
}

/** the harbor islands: rock round the rim, scrub within, and hay and cattle where there is room, as they were farmed */
export function islands(f: Frame, field: Field): void {
  const open = (x: number, y: number) => clear(f.game, x, y, 1) && !(f.game.places ?? []).some((p) => Math.hypot(p.x - x, p.y - y) < 5);
  for (const tiles of field.isles) {
    const [x0, y0] = tiles[0]!, X = wx(x0, y0), Y = wy(x0, y0);
    if (!f.seen(X - 900, Y - 700, X + 900, Y + 700)) continue;
    const mine = new Set(tiles.map(([x, y]) => y * MAP + x));
    const inner: [number, number][] = [];
    for (const [x, y] of tiles) {
      let edge = false;
      for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]] as const) {
        if (mine.has((y + dy) * MAP + x + dx)) continue;
        edge = true;
        if (hash(x, y, dx * 3 + dy + 80) < 0.6) at(f, { name: hash(x, y, dx + 81) < 0.65 ? 'boulders' : 'granite', x: x + 0.5 + dx * 0.45, y: y + 0.5 + dy * 0.45, k: 0.24 + hash(x, y, dy + 82) * 0.2, flip: dx > 0 });
      }
      if (!edge) inner.push([x, y]);
    }
    inner.sort((a, b) => hash(a[0], a[1], 83) - hash(b[0], b[1], 83));
    const crop = ['haycows', 'haystack', 'bush~0', 'bush~1', 'maple~1', 'bush~0', 'haystack'];
    let n = 0;
    const used: [number, number][] = [];
    for (const [x, y] of inner) {
      if (n >= Math.min(crop.length, 2 + inner.length / 3)) break;
      if (!open(x + 0.5, y + 0.5) || used.some(([a, b]) => Math.hypot(a - x, b - y) < 1.6)) continue;
      used.push([x, y]);
      const name = crop[n++]!;
      at(f, { name, x: x + 0.5, y: y + 0.5, k: name === 'haycows' ? 0.72 : name.startsWith('bush') ? 0.55 : name === 'maple~1' ? 0.42 : 0.6, flip: hash(x, y, 84) < 0.5 });
    }
  }
}

export interface Port { props: Prop[]; lane: { x: number; y: number } | null; home: { x: number; y: number } }
let kept: { sig: string; port: Port } | null = null;

/** The poor waterfront and yards round where the town began, laid out from the ground itself. */
export function port(game: Game): Port {
  let sig = `${game.seed}`;
  for (const b of game.buildings) sig += `|${b.x},${b.y}`;
  if (kept?.sig === sig) return kept.port;
  const centre = game.buildings.find((b) => b.type === 'centre');
  const home = centre ? { x: centre.x + centre.size / 2, y: centre.y + centre.size / 2 } : game.home;
  const ground = (x: number, y: number) => tileAt(game.terrain, x, y);
  const taken = new Set<number>();
  for (const r of game.res) if (r.left > 0 && r.kind !== 'deer') taken.add(Math.floor(r.y) * MAP + Math.floor(r.x));
  const props: Prop[] = [], used: { x: number; y: number }[] = [];
  const free = (x: number, y: number, room: number) => {
    const t = ground(x, y);
    return (t === 'grass' || t === 'dirt' || t === 'shore') && !taken.has(Math.floor(y) * MAP + Math.floor(x)) && !covers(game.buildings, x, y, 0.9) && used.every((u) => Math.hypot(u.x - x, u.y - y) > room);
  };
  // the water's edge, nearest first
  const banks: { x: number; y: number; wx: number; wy: number; d: number }[] = [];
  for (let y = Math.max(1, Math.floor(home.y) - 16); y < Math.min(MAP - 1, home.y + 16); y++) for (let x = Math.max(1, Math.floor(home.x) - 16); x < Math.min(MAP - 1, home.x + 18); x++) {
    const t = ground(x, y);
    if (t !== 'shore' && t !== 'grass') continue;
    const sea = ([[1, 0], [0, 1], [-1, 0], [0, -1]] as const).find(([dx, dy]) => ground(x + dx, y + dy) === 'water');
    if (sea) banks.push({ x: x + 0.5, y: y + 0.5, wx: sea[0], wy: sea[1], d: Math.hypot(x - home.x, y - home.y) });
  }
  banks.sort((a, b) => a.d - b.d);
  const shore = ['canoe', 'racks', 'fisher', 'barrels', 'canoes', 'logs', 'fisher', 'racks', 'kegs', 'canoe', 'logA~0', 'barrels'];
  let n = 0;
  for (const b of banks) {
    if (n >= shore.length) break;
    const name = shore[n]!, afloat = name === 'fisher';
    const x = b.x + (afloat ? b.wx * 1.1 : 0), y = b.y + (afloat ? b.wy * 1.1 : 0);
    if (used.some((u) => Math.hypot(u.x - x, u.y - y) < 2.2) || (!afloat && !free(x, y, 1.2))) continue;
    used.push({ x, y });
    props.push({ name, x, y, k: afloat ? 0.62 : name === 'canoe' || name === 'canoes' ? 0.62 : name === 'racks' ? 0.6 : 0.8, flip: hash(n, 3) < 0.5 });
    n++;
  }
  // yards: a wood pile, casks, a cart, a rick, a shed, each with its bits about it
  const YARDS: [string, number][][] = [
    [['logs', 0.85], ['stumps', 0.6]], [['cart', 0.8], ['barrels', 0.75]], [['haystack', 0.8]], [['workshed', 0.55], ['logs', 0.6]],
    [['barrels', 0.8], ['kegs', 0.65]], [['racks', 0.6]], [['haystack', 0.65], ['haystack', 0.5]], [['logC', 0.8], ['logs', 0.65]], [['cart', 0.75], ['logA~0', 0.8]], [['workshed', 0.5], ['barrels', 0.6]],
  ];
  let made = 0;
  for (let i = 0; i < 260 && made < 16; i++) {
    const a = hash(i, 241) * 6.3, d = 4 + hash(i, 242) * 8, x = home.x + Math.cos(a) * d, y = home.y + Math.sin(a) * d;
    if (!free(x, y, 3)) continue;
    used.push({ x, y });
    YARDS[made % YARDS.length]!.forEach(([name, k], j) => props.push({ name, x: x + j * 0.8, y: y + j * 0.25, k, flip: hash(i, j, 243) < 0.5 }));
    made++;
  }
  const lane = banks.find((b) => b.d > 4) ?? null;
  kept = { sig, port: { props, lane, home } };
  return kept.port;
}

/** draws the port, and people going between the town house and the water */
export function waterfront(f: Frame): void {
  const p = port(f.game);
  for (const prop of p.props) at(f, prop);
  if (f.lite) return;
  const doors = [{ x: p.home.x, y: p.home.y + 2.4 }, ...p.props.filter((_, i) => i % 3 === 0)];
  for (let i = 0; i < 9 && doors.length > 1; i++) {
    const a = doors[Math.floor(hash(i, 61) * doors.length)]!, b = i % 2 ? doors[0]! : doors[Math.floor(hash(i, 62) * doors.length)]!;
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len < 1) continue;
    const t = (hash(i, 63) * 2 + (f.still ? 0 : (f.time * 0.5) / len)) % 2, back = t > 1, k = back ? 2 - t : t;
    const x = mid(a.x + (b.x - a.x) * k) - 0.5, y = mid(a.y + (b.y - a.y) * k) - 0.5 + (hash(i, 65) - 0.5);
    const X = wx(x, y), Y = wy(x, y), ground = tileAt(f.game.terrain, x, y);
    if (ground === 'water' || covers(f.game.buildings, x, y) || !f.seen(X - 60, Y - 90, X + 60, Y + 20)) continue;
    const dir = facing((b.x - a.x) * (back ? -1 : 1), (b.y - a.y) * (back ? -1 : 1));
    const s = f.art.get(`${hash(i, 66) < 0.45 ? 'woman' : 'man'}_${dir.row}_${WALK[Math.floor(f.time * 6 + i) % 4]!}`);
    f.items.push({ y: Y, draw: () => put(f.g, s, X, Y, 0.95, dir.mirror) });
  }
}

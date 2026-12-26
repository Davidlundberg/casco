// Hills, ridges and mountains from the painted sheet. The land says where; this says which, how big,
// and how high anything standing on top must be drawn.
import type { Game } from '../types';
import { box, put, type Art } from './atlas';
import type { Field } from './field';
import { MAP, hash, setLift, wx, wy } from './math';

export interface Hill { name: string; x: number; y: number; r: number; flip: boolean; X: number; Y: number; k: number; lift: number; solid: boolean }

/** base width of each painting in art px, and how high its flat top stands as a share of its height */
const BASE: Record<string, [number, number, number]> = {
  hill_broad: [520, 268, 0.66], hill_path: [520, 268, 0.66], knoll: [360, 200, 0.68], ridge: [500, 345, 0.45], mountain: [460, 440, 0.2], outcrop: [340, 214, 0.6],
};
let list: Hill[] = [];

function make(name: string, x: number, y: number, r: number, solid: boolean, flip: boolean): Hill {
  const [w, h, top] = BASE[name]!, across = r * 2 * Math.SQRT2 * 48, k = across / w;
  // the painting sits with its foot on the near edge of the footprint
  const X = wx(x, y), Y = wy(x, y) + across * 0.27;
  return { name, x, y, r, flip, X, Y, k, solid, lift: solid ? Math.max(0, h * k * top - across * 0.25) : 0 };
}

/** lay hills over every patch of hill ground, and a few peaks in the trackless north and west */
export function survey(field: Field, game: Game): void {
  list = [];
  const is = new Uint8Array(MAP * MAP), far = new Float32Array(MAP * MAP);
  for (let i = 0; i < is.length; i++) is[i] = game.terrain[i] === 'hill' ? 1 : 0;
  // how far each hill tile is from the edge of its patch
  for (let i = 0; i < is.length; i++) far[i] = is[i] ? 99 : 0;
  for (const back of [false, true]) for (let n = 0; n < is.length; n++) {
    const i = back ? is.length - 1 - n : n, x = i % MAP, y = Math.floor(i / MAP);
    if (!far[i]) continue;
    for (const [dx, dy, d] of back ? [[1, 0, 1], [0, 1, 1], [1, 1, 1.41], [-1, 1, 1.41]] as const : [[-1, 0, 1], [0, -1, 1], [-1, -1, 1.41], [1, -1, 1.41]] as const) {
      const a = x + dx, b = y + dy;
      far[i] = Math.min(far[i]!, (a < 0 || b < 0 || a >= MAP || b >= MAP ? 0 : far[b * MAP + a]!) + d);
    }
  }
  const covered = new Uint8Array(MAP * MAP);
  const order = [...far.keys()].filter((i) => far[i]! >= 2).sort((a, b) => far[b]! - far[a]!);
  for (const i of order) {
    if (covered[i]) continue;
    const x = (i % MAP) + 0.5, y = Math.floor(i / MAP) + 0.5, r = Math.min(6, far[i]! + 0.6);
    const named = (game.places ?? []).some((p) => (p.id === 'charlestown' || p.id === 'dorchester') && Math.hypot(p.x - x, p.y - y) < 5);
    const name = named ? 'hill_path' : r < 3.2 ? 'knoll' : x + y < 120 && hash(i, 301) < 0.45 ? 'ridge' : 'hill_broad';
    list.push(make(name, x, y, r, true, !named && hash(i, 302) < 0.5));
    for (let j = 0; j < MAP * MAP; j++) if (is[j] && Math.hypot((j % MAP) + 0.5 - x, Math.floor(j / MAP) + 0.5 - y) < r * 1.35) covered[j] = 1;
  }
  const wild = (x: number, y: number, r: number) => {
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (field.at(x + dx, y + dy) !== 'forest') return false;
    return !(game.places ?? []).some((p) => Math.hypot(p.x - x, p.y - y) < 9);
  };
  for (let cy = 0; cy < MAP; cy += 13) for (let cx = 0; cx < MAP; cx += 13) {
    // the wildest spot of the square, if it has one
    let x = -1, y = -1, best = 1;
    for (let j = 2; j < 13; j++) for (let i = 2; i < 13; i++) {
      const h = hash(cx + i, cy + j, 303), a = cx + i, b = cy + j;
      if (h < best && a < MAP - 4 && b < MAP - 4 && (a <= 58 || b <= 44) && wild(a, b, 2)) { best = h; x = a; y = b; }
    }
    if (x < 0 || hash(cx, cy, 304) < 0.25) continue;
    const big = hash(cx, cy, 305) < 0.65;
    list.push(make(big ? 'mountain' : 'outcrop', x + 0.5, y + 0.5, big ? 3.6 : 2.6, false, hash(cx, cy, 306) < 0.5));
  }
  list.sort((a, b) => a.Y - b.Y);
  setLift((x, y) => {
    let up = 0;
    for (const h of list) {
      if (!h.lift) continue;
      const d = Math.hypot(x - h.x, y - h.y) / h.r;
      if (d < 1) up = Math.max(up, h.lift * Math.min(1, (1 - d) / 0.5));
    }
    return up;
  });
}

/** is this spot under a peak, where no tree should be drawn */
export const underPeak = (x: number, y: number): boolean => list.some((h) => !h.solid && (Math.hypot(x - h.x, y - h.y) < h.r * 1.15 || Math.hypot(x - h.x - 2, y - h.y - 2) < h.r));

/** paint into a square of the ground whatever reaches into it */
export function hills(g: CanvasRenderingContext2D, art: Art, x0: number, y0: number, size: number): void {
  for (const h of list) {
    const sprite = art.get(h.name), b = box(sprite, h.X, h.Y, h.k, h.flip);
    if (b.x > x0 + size || b.x + b.w < x0 || b.y > y0 + size || b.y + b.h < y0) continue;
    put(g, sprite, h.X, h.Y, h.k, h.flip);
  }
}

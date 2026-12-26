/** The two walking grids (townsfolk and foes) and how a single person walks them. */
import { MAP } from '../types';
import type { P, Terrain } from '../types';
import { Nav, inRect, type Rect } from './nav';
import { dist, idx, inMap, type G } from './state';
import { HEART, isGate, isTree, onRing } from './world';

export type { Rect } from './nav';
export const tileRect = (x: number, y: number, pad = 0): Rect => ({ x0: x - pad, y0: y - pad, x1: x + pad, y1: y + pad });
/** most fresh searches in one step; the rest wait their turn */
const SEARCHES = 6;

interface Grids { ver: number; town: Nav; foe: Nav; home: number; tick: number; searches: number }
const cache = new WeakMap<G, Grids>();

/** call whenever something starts or stops being in the way */
export const reshape = (g: G) => { g.x.grid++; g.rev++; };

const GROUND: Record<Terrain, number> = { grass: 10, dirt: 9, forest: 14, shore: 11, water: 0, stream: 0, bridge: 9, ford: 20, hill: 12, marsh: 22 };

function weights(g: G): { town: Uint8Array; foe: Uint8Array } {
  const town = new Uint8Array(MAP * MAP);
  for (let i = 0; i < town.length; i++) town[i] = GROUND[g.terrain[i]];
  // woods are passable but slow
  for (const r of g.res) if (isTree(r)) town[idx(r.x, r.y)] = 17;
  for (const b of g.buildings) {
    if (b.type === 'field' || b.type === 'wharf' || b.type === 'longwharf' || b.type === 'breastwork') continue;
    for (let y = b.y; y < b.y + b.size; y++) for (let x = b.x; x < b.x + b.size; x++) town[idx(x, y)] = 0;
  }
  const foe = town.slice();
  if (g.ring && g.ring.built >= 1) {
    for (const p of g.ring.pieces) {
      if (p.hp <= 0) continue;
      const i = idx(Math.floor(p.x), Math.floor(p.y));
      foe[i] = 0;
      if (p.kind !== 'gate') town[i] = 0;
    }
  }
  return { town, foe };
}

export function grids(g: G): Grids {
  let c = cache.get(g);
  if (!c) cache.set(g, (c = { ver: -1, town: new Nav(), foe: new Nav(), home: -1, tick: -1, searches: 0 }));
  if (c.ver !== g.x.grid) {
    const w = weights(g);
    c.town.update(w.town);
    c.foe.update(w.foe);
    c.home = c.town.land(idx(HEART.x, HEART.y));
    c.ver = g.x.grid;
  }
  if (c.tick !== g.x.tick) { c.tick = g.x.tick; c.searches = 0; }
  return c;
}

/** can a townsman stand somewhere in this rectangle? */
export function reachable(g: G, r: Rect): boolean {
  const { town, home } = grids(g);
  for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) if (inMap(x, y) && town.land(idx(x, y)) === home) return true;
  return false;
}

/** the nearest tile townsfolk can stand on */
export function openTile(g: G, x: number, y: number): P {
  const { town, home } = grids(g);
  const i = town.nearest(Math.max(0, Math.min(MAP - 1, x)), Math.max(0, Math.min(MAP - 1, y)), home);
  return i < 0 ? { x: HEART.x + 0.5, y: HEART.y + 0.5 } : { x: (i % MAP) + 0.5, y: ((i / MAP) | 0) + 0.5 };
}

/** would a building here cut nearby ground apart, counting the palisade as if it stood? */
export function seals(g: G, x: number, y: number, size: number): boolean {
  const { town } = grids(g);
  const pad = 10;
  const x0 = Math.max(0, x - pad), y0 = Math.max(0, y - pad), w = Math.min(MAP, x + size + pad) - x0, h = Math.min(MAP, y + size + pad) - y0;
  const open = new Uint8Array(w * h);
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const tx = x0 + i, ty = y0 + j;
      open[j * w + i] = town.weight[idx(tx, ty)] && !(onRing(tx, ty) && !isGate(tx, ty)) ? 1 : 0;
    }
  }
  // the free tiles right round the footprint
  const rim: number[] = [];
  for (let ty = y - 1; ty <= y + size; ty++) {
    for (let tx = x - 1; tx <= x + size; tx++) {
      const own = tx >= x && tx < x + size && ty >= y && ty < y + size;
      const corner = (tx === x - 1 || tx === x + size) && (ty === y - 1 || ty === y + size);
      if (!own && !corner && inMap(tx, ty) && open[(ty - y0) * w + tx - x0]) rim.push((ty - y0) * w + tx - x0);
    }
  }
  const groups = () => {
    const tag = new Int32Array(w * h);
    let n = 0;
    for (const s of rim) {
      if (tag[s] || !open[s]) continue;
      tag[s] = ++n;
      const q = [s];
      while (q.length) {
        const c = q.pop()!;
        const i = c % w;
        for (const d of [i + 1 < w ? c + 1 : -1, i > 0 ? c - 1 : -1, c + w < w * h ? c + w : -1, c - w]) {
          if (d >= 0 && open[d] && !tag[d]) { tag[d] = n; q.push(d); }
        }
      }
    }
    return rim.map((s) => tag[s]);
  };
  const before = groups();
  for (let ty = y; ty < y + size; ty++) for (let tx = x; tx < x + size; tx++) if (inMap(tx, ty)) open[(ty - y0) * w + tx - x0] = 0;
  const after = groups();
  for (let a = 0; a < rim.length; a++) {
    for (let b = a + 1; b < rim.length; b++) if (before[a] === before[b] && after[a] !== after[b]) return true;
  }
  return false;
}

export interface Walker { id: number; x: number; y: number; fx: number; fy: number; path: P[]; key: string; wait: number }

export function toward(u: Walker, p: P, d: number): boolean {
  const dx = p.x - u.x, dy = p.y - u.y;
  const l = Math.hypot(dx, dy);
  if (l > 1e-6) { u.fx = dx / l; u.fy = dy / l; }
  if (l <= d) { u.x = p.x; u.y = p.y; return true; }
  u.x += (dx / l) * d; u.y += (dy / l) * d;
  return false;
}

export function halt(u: Walker): void { u.path = []; u.key = ''; u.wait = 0; }

const tileOf = (v: number) => Math.min(MAP - 1, Math.max(0, Math.floor(v)));

/** walk toward the rectangle; true once there. Never leaves a walker stuck inside something. */
export function goTo(g: G, u: Walker, r: Rect, speed: number, dt: number, foe = false): boolean {
  const gr = grids(g);
  const nav = foe ? gr.foe : gr.town;
  const tx = tileOf(u.x), ty = tileOf(u.y);
  const here = idx(tx, ty);
  if (!nav.weight[here] || (!foe && nav.land(here) !== gr.home)) {
    // built over, or walled into a pocket: step out in a straight line
    const out = nav.nearest(tx, ty, foe ? -1 : gr.home);
    halt(u);
    if (out >= 0) toward(u, { x: (out % MAP) + 0.5, y: ((out / MAP) | 0) + 0.5 }, speed * dt);
    return false;
  }
  const key = `${r.x0},${r.y0},${r.x1},${r.y1}${foe ? `:${g.x.grid}` : ''}`;
  if (u.key !== key) { u.key = key; u.path = []; u.wait = 0; }
  if (!u.path.length) {
    if (inRect(r, tx, ty)) return true;
    if (u.wait > 0) { u.wait -= dt; return false; }
    if (gr.searches >= SEARCHES) return false;
    gr.searches++;
    u.path = nav.path(tx, ty, r);
    if (!u.path.length) { u.wait = 1; return false; }
    // spread people out so they do not stand on one another
    const end = u.path[u.path.length - 1];
    if (inRect(r, Math.floor(end.x), Math.floor(end.y))) {
      end.x += (((u.id * 37) % 11) - 5) * 0.06;
      end.y += (((u.id * 53) % 11) - 5) * 0.06;
    }
  }
  const px = u.x, py = u.y;
  const arrived = toward(u, u.path[0], (speed * dt * 10) / nav.weight[here]);
  if (!nav.weight[idx(tileOf(u.x), tileOf(u.y))]) {
    // the straight line clips something: go by the middle of this tile, or find the way afresh
    u.x = px; u.y = py;
    u.path = Math.abs(px - tx - 0.5) + Math.abs(py - ty - 0.5) > 0.05 ? [{ x: tx + 0.5, y: ty + 0.5 }] : [];
    return false;
  }
  if (arrived) {
    u.path.shift();
    if (!u.path.length && inRect(r, tileOf(u.x), tileOf(u.y))) return true;
  }
  return false;
}

export const near = (a: P, b: P, d: number) => dist(a, b) <= d;

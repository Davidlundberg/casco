/** Finding trees, bushes, fish and deer quickly among some thousands. */
import { MAP } from '../types';
import type { Res } from '../types';
import { ACROSS, SIZE, chunkOf } from './nav';
import type { G } from './state';

interface Index { list: Res[]; byId: Map<number, Res>; cells: Res[][] }
const cache = new WeakMap<G, Index>();

function index(g: G): Index {
  let c = cache.get(g);
  if (!c || c.list !== g.res) {
    c = { list: g.res, byId: new Map(), cells: Array.from({ length: ACROSS * ACROSS }, () => []) };
    for (const r of g.res) { c.byId.set(r.id, r); c.cells[chunkOf(r.x, r.y)].push(r); }
    cache.set(g, c);
  }
  return c;
}

export const resById = (g: G, id: number): Res | null => index(g).byId.get(id) ?? null;

export function removeRes(g: G, r: Res): void {
  const c = index(g);
  c.byId.delete(r.id);
  const cell = c.cells[chunkOf(r.x, r.y)];
  cell.splice(cell.indexOf(r), 1);
  g.res.splice(g.res.indexOf(r), 1);
  g.x.gone.push(r.id);
}

/** all of them in the chunks touching a square */
export function resIn(g: G, x0: number, y0: number, x1: number, y1: number): Res[] {
  const c = index(g);
  const out: Res[] = [];
  const lo = (v: number) => Math.max(0, Math.floor(v / SIZE)), hi = (v: number) => Math.min(ACROSS - 1, Math.floor(Math.min(MAP - 1, v) / SIZE));
  for (let cy = lo(y0); cy <= hi(y1); cy++) for (let cx = lo(x0); cx <= hi(x1); cx++) out.push(...c.cells[cy * ACROSS + cx]);
  return out;
}

/** the one with the lowest score, looking outward from a point as far as `range`; scores are at least half the distance */
export function bestRes(g: G, x: number, y: number, range: number, score: (r: Res) => number | null): Res | null {
  const c = index(g);
  const cx = Math.floor(x / SIZE), cy = Math.floor(y / SIZE);
  let best: Res | null = null, bs = 1e9;
  for (let ring = 0; ring <= Math.ceil(range / SIZE); ring++) {
    if (best && (ring - 1) * SIZE * 0.5 > bs) break;
    for (let j = cy - ring; j <= cy + ring; j++) {
      for (let i = cx - ring; i <= cx + ring; i++) {
        if (Math.max(Math.abs(i - cx), Math.abs(j - cy)) !== ring || i < 0 || j < 0 || i >= ACROSS || j >= ACROSS) continue;
        for (const r of c.cells[j * ACROSS + i]) {
          if (Math.hypot(r.x - x, r.y - y) > range) continue;
          const s = score(r);
          if (s !== null && s < bs) { bs = s; best = r; }
        }
      }
    }
  }
  return best;
}

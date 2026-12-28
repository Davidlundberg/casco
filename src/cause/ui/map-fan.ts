/** Everyone at one place stands in one tight fan beside its dot, companies in front; never far from it.
 *  The Crown's men stand before our people, so that their number is never hidden. */
import type { MapPiece } from './parts';
import type { Box, Pt } from './map-lay';

/** front first */
const RANK: MapPiece['kind'][] = ['company', 'garrison', 'crown', 'person'];
export const frontFirst = (a: MapPiece, b: MapPiece) => RANK.indexOf(a.kind) - RANK.indexOf(b.kind) || (a.id < b.id ? -1 : 1);

/** how far the pieces of one fan may spread */
const SPREAD = 34, STEP = 17, REACH = [26, 32, 38, 44, 49, 54, 58];
/** where there is little room a fan closes up, and after that gets smaller: [how open, size, what that costs] */
const FITS: [number, number, number][] = [[1, 1, 0], [.45, 1, 25], [.45, .84, 70], [.2, .72, 140]];

interface Placer { crowd(x: number, y: number, w: number, h: number): number; reserve(x: number, y: number, w: number, h: number, weight?: number): void }
export interface Fan { at: Pt[]; size: number }

/**
 * Finds room for `n` pieces around `pin`, the front one first. `others` are the other towns' dots: a fan
 * should not look as if it belongs to one of them.
 */
export function fan(space: Placer, bounds: Box, pin: Pt, others: Pt[], n: number): Fan {
  const widest = n > 1 ? Math.min(STEP, SPREAD / (n - 1)) : 0;
  const wide = (step: number, size: number) => (44 + step * (n - 1)) * size;
  let best = { x: pin.x, y: pin.y - 38, step: widest, size: 1, cost: Infinity };
  for (const [open, size, price] of FITS) {
    const step = widest * open, w = wide(step, size), hh = 50 * size;
    for (const r of REACH) {
      for (let k = 0; k < 36; k++) {
        const a = -Math.PI / 2 + (k * Math.PI) / 18;
        const x = pin.x + Math.cos(a) * r, y = pin.y + Math.sin(a) * r;
        if (x - w / 2 < bounds[0] || x + w / 2 > bounds[2] || y - hh / 2 < bounds[1] || y + hh / 2 > bounds[3]) continue;
        const near = Math.min(...others.map((o) => Math.hypot(o.x - x, o.y - y)));
        // hiding a board costs far more than anything else
        const cost = space.crowd(x, y, w, hh) * 3 + r + Math.max(0, r + 8 - near) * 1.5 + price;
        if (cost < best.cost) best = { x, y, step, size, cost };
      }
    }
  }
  const { x, y, step, size } = best;
  space.reserve(x, y, wide(step, size), 50 * size, .5);
  const right = x + (step * (n - 1) * size) / 2;
  return { size, at: Array.from({ length: n }, (_, i) => ({ x: right - i * step * size, y: y + (2 - Math.min(i, 2) * 2) * size })) };
}
